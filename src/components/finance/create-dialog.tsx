import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/auth/form-alert";
import { FormDialog, FormDialogBody, useFormDialog } from "@/components/form-dialog";
import { ApiError } from "@/lib/api/client";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApprovalRoute } from "@/components/finance/bits";
import { VenueEventFields } from "@/components/pr/venue-event-fields";
import { ORG_IDS, skipsVerticalReview } from "@/lib/access";
import { useSession } from "@/lib/auth/session";
import { useCreateProcurement } from "@/lib/finance/queries";
import {
  financeFailureMessage,
  parseRupees,
  SPEND_VERTICALS,
  verticalLabel,
} from "@/lib/finance/sections";
import { cn } from "cn";

export function CreateProcurementDialog({
  open,
  onOpenChange,
  venueId,
  eventId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  venueId?: string | null;
  eventId?: string | null;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <CreateForm venueId={venueId} eventId={eventId} /> : null}
    </FormDialog>
  );
}

function CreateForm({ venueId, eventId }: { venueId?: string | null; eventId?: string | null }) {
  const { done } = useFormDialog();
  const navigate = useNavigate();
  const create = useCreateProcurement();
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
      title: "",
      description: "",
      verticalOrgId: ORG_IDS.hall,
      amount: "",
      venueId: venueId ?? "",
      eventId: eventId ?? "",
    },
  });

  const verticalOrgId = useWatch({ control: form.control, name: "verticalOrgId" });
  const user = useSession();
  const fromHub = !!venueId || !!eventId;
  const lockedHint = fromHub
    ? eventId
      ? "Prefilled from this event — change if you need to."
      : "Prefilled from this venue — change if you need to."
    : null;

  return (
    <FormDialogBody
      title="New spend"
      description="Draft a spend request for approval."
      onSubmit={form.handleSubmit((values) => {
        const amountCents = parseRupees(values.amount);
        if (values.amount.trim() && amountCents == null) {
          form.setError("amount", { message: "Enter an amount like 12500 or 1,250.50" });
          return;
        }
        create.mutate(
          {
            title: values.title,
            description: values.description,
            verticalOrgId: values.verticalOrgId,
            amountCents,
            venueId: values.venueId || null,
            eventId: values.eventId || null,
          },
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: (item) => {
              toast.success("Draft saved");
              done();
              void navigate({
                to: "/finance/procurements/$procurementId",
                params: { procurementId: item.id },
              });
            },
          },
        );
      })}
      dirty={form.formState.isDirty}
      pending={create.isPending}
      submitLabel="Create draft"
      pendingLabel="Creating…"
      wide
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={financeFailureMessage(
            create.error,
            create.error instanceof ApiError && create.error.failure === "forbidden"
              ? "You don't have permission to create spend requests."
              : "Couldn't create the draft.",
          )}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="title"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>What are you buying?</FieldLabel>
              <Input {...field} placeholder="Stage lighting rental" autoFocus />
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
              <FieldDescription>
                Leave this blank to decide later. An amount has to fit what is still available.
              </FieldDescription>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Field>
          <FieldLabel>Charged to</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {SPEND_VERTICALS.map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => form.setValue("verticalOrgId", ORG_IDS[slug], { shouldDirty: true })}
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
        <VenueEventFields control={form.control} setValue={form.setValue} lockedHint={lockedHint} />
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
