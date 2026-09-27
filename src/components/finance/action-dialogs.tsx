import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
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
  useUploadBill,
} from "@/lib/finance/queries";
import { parseRupees } from "@/lib/finance/sections";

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

function UploadForm({ procurementId }: { procurementId: string }) {
  const { done } = useFormDialog();
  const upload = useUploadBill(procurementId);
  const [attempt, setAttempt] = useState(0);
  const [file, setFile] = useState<File | null>(null);

  const schema = z.object({
    amount: z.string(),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { amount: "" },
  });

  return (
    <FormDialogBody
      title="Upload bill"
      description="PDF or image · starts as draft."
      onSubmit={form.handleSubmit((values) => {
        if (!file) {
          toast.error("Choose a file first");
          return;
        }
        const amountCents = parseRupees(values.amount);
        if (values.amount.trim() && amountCents == null) {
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
              onSuccess: () => {
                toast.success("Bill uploaded");
                done();
              },
            },
          );
        });
        reader.readAsDataURL(file);
      })}
      dirty={!!file || form.formState.isDirty}
      pending={upload.isPending}
      submitLabel="Upload"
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
          <FieldLabel>File</FieldLabel>
          <Input
            type="file"
            accept="image/*,application/pdf"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          {file ? (
            <p className="text-xs text-muted-foreground">
              {file.name} · {(file.size / 1024).toFixed(0)} KB
            </p>
          ) : null}
        </Field>
        <Controller
          control={form.control}
          name="amount"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Amount on bill (₹, optional)</FieldLabel>
              <Input {...field} inputMode="decimal" placeholder="6,150" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}
