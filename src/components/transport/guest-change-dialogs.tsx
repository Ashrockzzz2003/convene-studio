import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/auth/form-alert";
import {
  FormDialog,
  FormDialogBody,
  saveErrorMessage,
  useFormDialog,
} from "@/components/form-dialog";
import {
  DateTimeFields,
  LocationChips,
  MapsUrlField,
} from "@/components/transport/schedule-fields";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "cn";
import { useCreateChangeRequest, usePatchSelfTransport } from "@/lib/transport/queries";
import { fromLocalInputs, legTitle, timeChipIso, toLocalInputs } from "@/lib/transport/sections";
import type { TransportLeg, TripLeg } from "@/lib/transport/types";

export function GuestCancelDialog({
  open,
  onOpenChange,
  leg,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leg: TransportLeg;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <CancelForm leg={leg} /> : null}
    </FormDialog>
  );
}

function CancelForm({ leg }: { leg: TransportLeg }) {
  const { done } = useFormDialog();
  const mutation = usePatchSelfTransport();
  const [attempt, setAttempt] = useState(0);
  const schema = z.object({
    reason: z.string().trim().min(1, "Tell the desk why you're cancelling."),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });

  return (
    <FormDialogBody
      title={`Cancel ${legTitle(leg).toLowerCase()}`}
      description="This cancels only this leg. You can book again later."
      onSubmit={form.handleSubmit((values) => {
        mutation.mutate(
          { leg, status: "CANCELLED", cancellationReason: values.reason },
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: () => {
              toast.success(`${legTitle(leg)} cancelled`);
              done();
            },
          },
        );
      })}
      dirty={form.formState.isDirty}
      pending={mutation.isPending}
      submitLabel="Cancel trip"
      pendingLabel="Cancelling…"
      destructive
    >
      <FieldGroup>
        <FormAlert
          message={saveErrorMessage(
            mutation.error,
            "You don't have permission to cancel.",
            "Couldn't cancel the trip.",
          )}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="reason"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Reason</FieldLabel>
              <Textarea {...field} rows={3} placeholder="Plans changed…" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

export function GuestChangeRequestDialog({
  open,
  onOpenChange,
  leg,
  trip,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leg: TransportLeg;
  trip: TripLeg;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <ChangeRequestForm leg={leg} trip={trip} /> : null}
    </FormDialog>
  );
}

function ChangeRequestForm({ leg, trip }: { leg: TransportLeg; trip: TripLeg }) {
  const { done } = useFormDialog();
  const mutation = useCreateChangeRequest();
  const [attempt, setAttempt] = useState(0);
  const defaults = toLocalInputs(trip.expected_at);

  const schema = z
    .object({
      intent: z.enum(["CANCEL", "RESCHEDULE"]),
      message: z.string().trim().min(1, "Add a short note for the desk."),
      location: z.enum(["AIRPORT", "RAILWAY_STATION", "GOOGLE_MAPS_URL", "AB3_FRONT_DESK", "AB2_FRONT_DESK"]),
      mapsUrl: z.string(),
      date: z.string(),
      time: z.string(),
    })
    .superRefine((values, ctx) => {
      if (values.intent !== "RESCHEDULE") return;
      if (!fromLocalInputs(values.date, values.time)) {
        ctx.addIssue({ code: "custom", message: "Pick a new date and time.", path: ["date"] });
      }
      if (values.location === "GOOGLE_MAPS_URL" && !values.mapsUrl.trim().startsWith("http")) {
        ctx.addIssue({
          code: "custom",
          message: "Paste a Google Maps link starting with http.",
          path: ["mapsUrl"],
        });
      }
    });

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      intent: "RESCHEDULE",
      message: "",
      location: trip.location,
      mapsUrl: trip.maps_url ?? "",
      date: defaults.date,
      time: defaults.time,
    },
  });

  const intent = useWatch({ control: form.control, name: "intent" });
  const location = useWatch({ control: form.control, name: "location" });

  return (
    <FormDialogBody
      title="Ask the desk"
      description={`Your ${legTitle(leg).toLowerCase()} already has a driver. The desk will confirm any change.`}
      onSubmit={form.handleSubmit((values) => {
        const at = fromLocalInputs(values.date, values.time);
        mutation.mutate(
          {
            leg,
            intent: values.intent,
            message: values.message,
            proposed:
              values.intent === "RESCHEDULE" && at
                ? {
                    location: values.location,
                    expectedAt: at.toISOString(),
                    mapsUrl: values.mapsUrl,
                  }
                : null,
          },
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: () => {
              toast.success("Request sent to the desk");
              done();
            },
          },
        );
      })}
      dirty={form.formState.isDirty}
      pending={mutation.isPending}
      submitLabel="Send request"
      pendingLabel="Sending…"
      wide
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(
            mutation.error,
            "You don't have permission to request a change.",
            "Couldn't send the request.",
          )}
          attempt={attempt}
        />
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["RESCHEDULE", "Move"],
              ["CANCEL", "Cancel"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => form.setValue("intent", value, { shouldDirty: true })}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm",
                intent === value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:bg-muted",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {intent === "RESCHEDULE" ? (
          <>
            <LocationChips control={form.control} name="location" label="New place" />
            <MapsUrlField
              control={form.control}
              name="mapsUrl"
              visible={location === "GOOGLE_MAPS_URL"}
            />
            <DateTimeFields
              control={form.control}
              dateName="date"
              timeName="time"
              onChip={(kind) => {
                const next = toLocalInputs(timeChipIso(kind));
                form.setValue("date", next.date, { shouldDirty: true });
                form.setValue("time", next.time, { shouldDirty: true });
              }}
            />
          </>
        ) : null}

        <Controller
          control={form.control}
          name="message"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Note for the desk</FieldLabel>
              <Textarea {...field} rows={3} placeholder="Train delayed…" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}
