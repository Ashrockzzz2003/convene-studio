import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { FileText, Upload } from "lucide-react";
import { useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/auth/form-alert";
import {
  FormDialog,
  FormDialogBody,
  saveErrorMessage,
  useFormDialog,
} from "@/components/form-dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  useDispatchProcurement,
  useRejectBill,
  useUndispatchProcurement,
  useRejectProcurement,
  useReplaceBillFile,
  useUpdateBill,
  useUploadBill,
} from "@/lib/finance/queries";
import { financeFailureMessage, formatAmount, parseRupees } from "@/lib/finance/sections";
import { BILL_UPLOAD_MAX_BYTES, type Bill, type Procurement } from "@/lib/finance/types";
import { cn } from "cn";

export function RejectDialog({
  open,
  onOpenChange,
  kind,
  id,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: "procurement" | "bill";
  id: string;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <RejectForm kind={kind} id={id} /> : null}
    </FormDialog>
  );
}

function RejectForm({ kind, id }: { kind: "procurement" | "bill"; id: string }) {
  const { done } = useFormDialog();
  const rejectProcurement = useRejectProcurement(id);
  const rejectBill = useRejectBill(id);
  const mutation = kind === "procurement" ? rejectProcurement : rejectBill;
  const [attempt, setAttempt] = useState(0);
  const schema = z.object({
    reason: z.string().trim().min(1, "Add a short reason.").max(2000),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });

  return (
    <FormDialogBody
      title={kind === "procurement" ? "Reject spend" : "Reject bill"}
      description="They'll see your reason."
      onSubmit={form.handleSubmit((values) => {
        mutation.mutate(values.reason, {
          onError: () => setAttempt((n) => n + 1),
          onSuccess: () => {
            toast.success("Rejected");
            done();
          },
        });
      })}
      dirty={form.formState.isDirty}
      pending={mutation.isPending}
      submitLabel="Reject"
      pendingLabel="Rejecting…"
      destructive
    >
      <FieldGroup>
        <FormAlert
          message={saveErrorMessage(
            mutation.error,
            "You don't have permission to reject.",
            "Couldn't reject.",
          )}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="reason"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Reason</FieldLabel>
              <Textarea {...field} rows={3} placeholder="What needs to change?" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

export function UploadBillDialog({
  open,
  onOpenChange,
  procurementId,
  from = "spend",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  procurementId: string;
  /** Where bill detail Back should return after upload. */
  from?: "spend" | "spendBills";
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <UploadForm procurementId={procurementId} from={from} /> : null}
    </FormDialog>
  );
}

export function ReplaceBillFileDialog({
  open,
  onOpenChange,
  bill,
  onReplaced,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bill: Bill;
  onReplaced?: () => void;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <ReplaceBillFileForm bill={bill} onReplaced={onReplaced} /> : null}
    </FormDialog>
  );
}

function amountInputFromCents(cents: number | null | undefined): string {
  if (cents == null) return "";
  const rupees = cents / 100;
  return Number.isInteger(rupees) ? String(rupees) : rupees.toFixed(2);
}

export function EditBillAmountDialog({
  open,
  onOpenChange,
  bill,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bill: Bill;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <EditBillAmountForm bill={bill} /> : null}
    </FormDialog>
  );
}

function EditBillAmountForm({ bill }: { bill: Bill }) {
  const { done } = useFormDialog();
  const update = useUpdateBill(bill.id);
  const [attempt, setAttempt] = useState(0);
  const reopens = bill.status !== "DRAFT";

  const schema = z.object({
    amount: z
      .string()
      .trim()
      .min(1, "Enter the amount on the bill.")
      .refine((v) => parseRupees(v) != null, "Enter an amount like 1250.50"),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { amount: amountInputFromCents(bill.amount_cents) },
  });

  return (
    <FormDialogBody
      title="Edit amount"
      description={
        reopens
          ? "Saving returns this bill to draft and clears the current review — you'll submit again for a fresh approval."
          : "Update the amount shown on this receipt."
      }
      onSubmit={form.handleSubmit((values) => {
        const amountCents = parseRupees(values.amount);
        if (amountCents == null) {
          form.setError("amount", { message: "Enter an amount like 1250.50" });
          return;
        }
        update.mutate(amountCents, {
          onError: () => setAttempt((n) => n + 1),
          onSuccess: () => {
            toast.success(
              reopens ? "Amount updated — bill is a draft again" : "Amount updated",
            );
            done();
          },
        });
      })}
      dirty={form.formState.isDirty}
      pending={update.isPending}
      submitLabel={reopens ? "Save & reopen" : "Save"}
      pendingLabel="Saving…"
    >
      <FieldGroup>
        <FormAlert
          message={saveErrorMessage(
            update.error,
            "You don't have permission to edit this bill.",
            "Couldn't update the amount.",
          )}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="amount"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Amount on bill (₹)</FieldLabel>
              <Input {...field} inputMode="decimal" placeholder="6,150" autoFocus />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function takeReceiptFile(
  next: File | null | undefined,
  setFile: (file: File | null) => void,
) {
  if (!next) {
    setFile(null);
    return;
  }
  const okType =
    next.type.startsWith("image/") ||
    next.type === "application/pdf" ||
    /\.(pdf|png|jpe?g|gif|webp)$/i.test(next.name);
  if (!okType) {
    toast.error("Use a PDF or image");
    return;
  }
  if (next.size > BILL_UPLOAD_MAX_BYTES) {
    toast.error("File is too large (max 25 MB)");
    return;
  }
  setFile(next);
}

function FileDropzone({
  file,
  dragging,
  setDragging,
  onFile,
  inputId,
}: {
  file: File | null;
  dragging: boolean;
  setDragging: (v: boolean) => void;
  onFile: (file: File | null | undefined) => void;
  inputId: string;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={inputId}>Receipt</FieldLabel>
      <label
        htmlFor={inputId}
        onDragEnter={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          onFile(event.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-8 text-center transition-colors",
          dragging
            ? "border-foreground/40 bg-muted/50"
            : "hover:border-foreground/25 hover:bg-muted/30",
          file && "border-solid border-border bg-muted/20",
        )}
      >
        <span className="flex size-10 items-center justify-center rounded-xl bg-muted">
          {file ? (
            <FileText className="size-5 text-foreground/70" />
          ) : (
            <Upload className="size-5 text-muted-foreground" />
          )}
        </span>
        {file ? (
          <>
            <span className="max-w-full truncate text-sm font-medium">{file.name}</span>
            <span className="text-xs text-muted-foreground">
              {formatFileSize(file.size)} · tap to change
            </span>
          </>
        ) : (
          <>
            <span className="text-sm font-medium">Drop a PDF or image</span>
            <span className="text-xs text-muted-foreground">or tap to browse · max 25 MB</span>
          </>
        )}
      </label>
      <input
        id={inputId}
        type="file"
        accept="image/*,application/pdf"
        className="sr-only"
        onChange={(event) => onFile(event.target.files?.[0])}
      />
    </Field>
  );
}

function ReplaceBillFileForm({
  bill,
  onReplaced,
}: {
  bill: Bill;
  onReplaced?: () => void;
}) {
  const { done } = useFormDialog();
  const replace = useReplaceBillFile(bill.id);
  const fileInputId = useId();
  const [attempt, setAttempt] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const reopens = bill.status !== "DRAFT";

  return (
    <FormDialogBody
      title="Replace file"
      description={
        reopens
          ? "Uploads a new version and returns this bill to draft so it can be reviewed again."
          : "Swap the file for this receipt. Amount stays the same unless you edit it."
      }
      onSubmit={(event) => {
        event.preventDefault();
        if (!file) {
          toast.error("Choose a file first");
          return;
        }
        const reader = new FileReader();
        reader.addEventListener("load", () => {
          const result = String(reader.result ?? "");
          const base64 = result.includes(",") ? result.split(",")[1]! : "";
          replace.mutate(
            {
              fileName: file.name,
              fileType: file.type || "application/octet-stream",
              sizeBytes: file.size,
              bytesBase64: base64,
            },
            {
              onError: () => setAttempt((n) => n + 1),
              onSuccess: () => {
                toast.success(
                  reopens ? "File replaced — bill is a draft again" : "File replaced",
                );
                onReplaced?.();
                done();
              },
            },
          );
        });
        reader.readAsDataURL(file);
      }}
      dirty={!!file}
      pending={replace.isPending}
      submitLabel={reopens ? "Replace & reopen" : "Replace"}
      pendingLabel="Uploading…"
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(
            replace.error,
            "You don't have permission to replace this file.",
            "Couldn't replace the file.",
          )}
          attempt={attempt}
        />
        <FileDropzone
          file={file}
          dragging={dragging}
          setDragging={setDragging}
          onFile={(next) => takeReceiptFile(next, setFile)}
          inputId={fileInputId}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

function UploadForm({
  procurementId,
  from,
}: {
  procurementId: string;
  from: "spend" | "spendBills";
}) {
  const { done } = useFormDialog();
  const navigate = useNavigate();
  const upload = useUploadBill(procurementId);
  const fileInputId = useId();
  const [attempt, setAttempt] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);

  const schema = z.object({
    amount: z
      .string()
      .trim()
      .min(1, "Enter the amount on the bill.")
      .refine((v) => parseRupees(v) != null, "Enter an amount like 1250.50"),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { amount: "" },
  });

  return (
    <FormDialogBody
      title="Upload bill"
      description="Adds a new receipt on this spend. It starts as a draft — send it for desk → finance approvals next."
      onSubmit={form.handleSubmit((values) => {
        if (!file) {
          toast.error("Choose a file first");
          return;
        }
        const amountCents = parseRupees(values.amount);
        if (amountCents == null) {
          form.setError("amount", { message: "Enter an amount like 1250.50" });
          return;
        }
        const reader = new FileReader();
        reader.addEventListener("load", () => {
          const result = String(reader.result ?? "");
          const base64 = result.includes(",") ? result.split(",")[1]! : "";
          upload.mutate(
            {
              fileName: file.name,
              fileType: file.type || "application/octet-stream",
              sizeBytes: file.size,
              amountCents,
              bytesBase64: base64,
            },
            {
              onError: () => setAttempt((n) => n + 1),
              onSuccess: (bill) => {
                toast.success("Uploaded — send for approval when ready");
                done();
                void navigate({
                  to: "/finance/bills/$billId",
                  params: { billId: bill.id },
                  search: { from },
                });
              },
            },
          );
        });
        reader.readAsDataURL(file);
      })}
      dirty={!!file || form.formState.isDirty}
      pending={upload.isPending}
      submitLabel="Upload & continue"
      pendingLabel="Uploading…"
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(
            upload.error,
            "You don't have permission to upload bills.",
            "Couldn't upload the bill.",
          )}
          attempt={attempt}
        />

        <FileDropzone
          file={file}
          dragging={dragging}
          setDragging={setDragging}
          onFile={(next) => takeReceiptFile(next, setFile)}
          inputId={fileInputId}
        />

        <Controller
          control={form.control}
          name="amount"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Amount on bill (₹)</FieldLabel>
              <Input {...field} inputMode="decimal" placeholder="6,150" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

export function DispatchAmountDialog({
  open,
  onOpenChange,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: Procurement;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <DispatchAmountForm item={item} /> : null}
    </FormDialog>
  );
}

function DispatchAmountForm({ item }: { item: Procurement }) {
  const { done } = useFormDialog();
  const dispatch = useDispatchProcurement(item.id);
  const [attempt, setAttempt] = useState(0);
  const marked = item.dispatched_cents ?? 0;
  const left = Math.max(0, (item.amount_cents ?? 0) - marked);
  const schema = z.object({
    amount: z.string().superRefine((value, ctx) => {
      const cents = parseRupees(value);
      if (cents == null || cents <= 0) {
        ctx.addIssue({ code: "custom", message: "Enter an amount." });
        return;
      }
      if (cents > left) {
        ctx.addIssue({ code: "custom", message: `Up to ${formatAmount(left)}.` });
      }
    }),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { amount: amountInputFromCents(left) },
  });

  return (
    <FormDialogBody
      title="Dispatch"
      description="This amount is added to what is already out."
      onSubmit={(event) => {
        event.preventDefault();
        const raw =
          (event.currentTarget.elements.namedItem("amount") as HTMLInputElement | null)?.value ??
          "";
        const cents = parseRupees(raw);
        if (cents == null || cents <= 0) {
          form.setError("amount", { message: "Enter an amount." });
          return;
        }
        if (cents > left) {
          form.setError("amount", { message: `Up to ${formatAmount(left)}.` });
          return;
        }
        form.clearErrors("amount");
        dispatch.mutate(cents, {
          onError: () => setAttempt((n) => n + 1),
          onSuccess: () => {
            toast.success("Dispatched");
            done();
          },
        });
      }}
      dirty={form.formState.isDirty}
      pending={dispatch.isPending}
      submitLabel="Dispatch"
      pendingLabel="Dispatching…"
    >
      <FieldGroup>
        <FormAlert
          message={financeFailureMessage(dispatch.error, "Couldn't dispatch.")}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="amount"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Amount (₹)</FieldLabel>
              <Input
                {...field}
                onValueChange={(value) => field.onChange(value)}
                inputMode="decimal"
                placeholder="5,000"
              />
              <FieldDescription>
                {formatAmount(marked)} already out. {formatAmount(left)} still to go.
              </FieldDescription>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

export function ClearAmountDialog({
  open,
  onOpenChange,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: Procurement;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <ClearAmountForm item={item} /> : null}
    </FormDialog>
  );
}

function ClearAmountForm({ item }: { item: Procurement }) {
  const { done } = useFormDialog();
  const undispatch = useUndispatchProcurement(item.id);
  const [attempt, setAttempt] = useState(0);
  const marked = item.dispatched_cents ?? 0;
  const billsHoldIt = item.bill_coverage === "full";
  const form = useForm<{ amount: string }>({
    defaultValues: { amount: amountInputFromCents(marked) },
  });

  return (
    <FormDialogBody
      title="Clear dispatch"
      description={
        billsHoldIt
          ? "This amount is taken back. Bills still match, so the spend stays dispatched."
          : "This amount is taken back from what is already out."
      }
      onSubmit={(event) => {
        event.preventDefault();
        const raw =
          (event.currentTarget.elements.namedItem("amount") as HTMLInputElement | null)?.value ??
          "";
        const cents = parseRupees(raw);
        if (cents == null || cents <= 0) {
          form.setError("amount", { message: "Enter an amount." });
          return;
        }
        if (cents > marked) {
          form.setError("amount", { message: `Up to ${formatAmount(marked)}.` });
          return;
        }
        form.clearErrors("amount");
        undispatch.mutate(cents, {
          onError: () => setAttempt((n) => n + 1),
          onSuccess: () => {
            toast.success(cents === marked ? "Dispatch cleared" : "Cleared");
            done();
          },
        });
      }}
      dirty={form.formState.isDirty}
      pending={undispatch.isPending}
      submitLabel="Clear"
      pendingLabel="Clearing…"
    >
      <FieldGroup>
        <FormAlert
          message={financeFailureMessage(undispatch.error, "Couldn't clear the dispatch.")}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="amount"
          render={({ field, fieldState }) => {
            const taking = parseRupees(field.value);
            const stays =
              taking != null && taking > 0 && taking <= marked ? marked - taking : null;
            return (
              <Field data-invalid={fieldState.invalid || undefined}>
                <FieldLabel>Amount (₹)</FieldLabel>
                <Input
                  {...field}
                  onValueChange={(value) => field.onChange(value)}
                  inputMode="decimal"
                  placeholder="3,000"
                />
                <FieldDescription>
                  {formatAmount(marked)} is out.
                  {stays === 0
                    ? " This clears the dispatch."
                    : stays != null
                      ? ` ${formatAmount(stays)} stays out.`
                      : ""}
                </FieldDescription>
                <FieldError errors={[fieldState.error]} />
              </Field>
            );
          }}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}
