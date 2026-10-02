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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  useRejectBill,
  useRejectProcurement,
  useUpdateBill,
  useUploadBill,
} from "@/lib/finance/queries";
import { parseRupees } from "@/lib/finance/sections";
import { BILL_UPLOAD_MAX_BYTES, type Bill } from "@/lib/finance/types";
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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  procurementId: string;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <UploadForm procurementId={procurementId} /> : null}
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

function UploadForm({ procurementId }: { procurementId: string }) {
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

  function takeFile(next: File | null | undefined) {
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

  return (
    <FormDialogBody
      title="Upload bill"
      description="Attach the receipt. It starts as a draft — you'll send it for the same desk → finance approvals next."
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

        <Field>
          <FieldLabel htmlFor={fileInputId}>Receipt</FieldLabel>
          <label
            htmlFor={fileInputId}
            onDragEnter={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              takeFile(event.dataTransfer.files?.[0]);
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
                <span className="text-xs text-muted-foreground">{formatFileSize(file.size)} · tap to change</span>
              </>
            ) : (
              <>
                <span className="text-sm font-medium">Drop a PDF or image</span>
                <span className="text-xs text-muted-foreground">or tap to browse · max 25 MB</span>
              </>
            )}
          </label>
          <input
            id={fileInputId}
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            onChange={(event) => takeFile(event.target.files?.[0])}
          />
        </Field>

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
