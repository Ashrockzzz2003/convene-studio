import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/auth/form-alert";
import { FormDialog, FormDialogBody, useFormDialog } from "@/components/form-dialog";
import { ApprovalRoute } from "@/components/finance/bits";
import { VenueEventFields } from "@/components/pr/venue-event-fields";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/client";
import { canChangeSpendDesk, ORG_IDS, skipsVerticalReview } from "@/lib/access";
import { useSession } from "@/lib/auth/session";
import { useUpdateProcurement } from "@/lib/finance/queries";
import { financeFailureMessage, parseRupees, SPEND_VERTICALS, verticalLabel } from "@/lib/finance/sections";
import type { Procurement } from "@/lib/finance/types";
import { cn } from "cn";

export function EditProcurementDialog({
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
      {open ? <EditForm item={item} /> : null}
    </FormDialog>
  );
}

function rupeesInput(cents: number | null | undefined) {
  if (cents == null) return "";
  return (cents / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function editNote(item: Procurement) {
  const dispatched = item.dispatched_cents ?? 0;
  if (item.status === "APPROVED" && dispatched > 0) {
    return "This stays approved. The amount has to cover what is already dispatched.";
  }
  if (item.status === "DRAFT") return "Update this spend before it goes for approval.";
  return "Saving sends this back to a draft. Submit it again after.";
}

function EditForm({ item }: { item: Procurement }) {
  const { done } = useFormDialog();
  const update = useUpdateProcurement(item.id);
  const user = useSession();
  const changeDesk = user ? canChangeSpendDesk(user) : false;
  const [attempt, setAttempt] = useState(0);

  const schema = z.object({
    title: z.string().trim().min(1, "Give it a short title.").max(200),
    description: z.string().max(4000),
    verticalOrgId: z.string().min(1, "Pick which desk this spend belongs to."),
    amount: z.string(),
    venueId: z.string(),
    eventId: z.string(),
  });

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: item.title,
      description: item.description ?? "",
      verticalOrgId: item.vertical_org_id,
      amount: rupeesInput(item.amount_cents),
      venueId: item.venue_id ?? "",
      eventId: item.event_id ?? "",
    },
  });

  const verticalOrgId = useWatch({ control: form.control, name: "verticalOrgId" });

  return (
    <FormDialogBody
      title="Edit spend"
      description={editNote(item)}
      onSubmit={form.handleSubmit((values) => {
        const amountCents = parseRupees(values.amount);
        if (values.amount.trim() && amountCents == null) {
          form.setError("amount", { message: "Enter an amount like 12500 or 1,250.50" });
          return;
        }
        if (!values.amount.trim() && item.amount_cents != null) {
          form.setError("amount", { message: "Enter the new amount." });
          return;
        }
        update.mutate(
          {
            title: values.title,
            description: values.description,
            amountCents,
            venueId: values.venueId || null,
            eventId: values.eventId || null,
            ...(changeDesk ? { verticalOrgId: values.verticalOrgId } : {}),
          },
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: (updated) => {
              const returned =
                item.status !== "DRAFT" && updated.status === "DRAFT";
              toast.success(returned ? "Sent back to draft" : "Spend updated");
              done();
            },
          },
        );
      })}
      dirty={form.formState.isDirty}
      pending={update.isPending}
      submitLabel="Save"
      pendingLabel="Saving…"
      wide
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={financeFailureMessage(
            update.error,
            update.error instanceof ApiError && update.error.failure === "forbidden"
              ? "You don't have permission to edit this spend."
              : "Couldn't save the spend.",
          )}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="title"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>What are you buying?</FieldLabel>
              <Input {...field} autoFocus />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="amount"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Amount (₹)</FieldLabel>
              <Input {...field} inputMode="decimal" placeholder="12,500" />
              <FieldDescription>Leave this blank only when the spend has no amount yet.</FieldDescription>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        {changeDesk ? (
          <Field>
            <FieldLabel>Charged to</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {SPEND_VERTICALS.map((slug) => (
                <button
                  key={slug}
                  type="button"
                  onClick={() =>
                    form.setValue("verticalOrgId", ORG_IDS[slug], { shouldDirty: true })
                  }
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-sm",
                    verticalOrgId === ORG_IDS[slug]
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border hover:bg-muted",
                  )}
                >
                  {verticalLabel(ORG_IDS[slug])}
                </button>
              ))}
            </div>
            {user ? (
              <ApprovalRoute
                verticalName={verticalLabel(verticalOrgId)}
                verticalAdmin={skipsVerticalReview(user, verticalOrgId)}
              />
            ) : null}
          </Field>
        ) : null}
        <VenueEventFields control={form.control} setValue={form.setValue} />
        <Controller
          control={form.control}
          name="description"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Purpose (optional)</FieldLabel>
              <Textarea {...field} rows={3} placeholder="Why this spend, and when you need it." />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}
