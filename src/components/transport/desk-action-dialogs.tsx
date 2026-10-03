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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "cn";
import { useAllotTransport, usePatchTransport } from "@/lib/transport/queries";
import { legTitle } from "@/lib/transport/sections";
import type { CabType, TransportLeg, TripLeg } from "@/lib/transport/types";

export function AllotDialog({
  open,
  onOpenChange,
  requestId,
  leg,
  trip,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requestId: string;
  leg: TransportLeg;
  trip?: TripLeg | null;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <AllotForm requestId={requestId} leg={leg} trip={trip} /> : null}
    </FormDialog>
  );
}

function AllotForm({
  requestId,
  leg,
  trip,
}: {
  requestId: string;
  leg: TransportLeg;
  trip?: TripLeg | null;
}) {
  const { done } = useFormDialog();
  const mutation = useAllotTransport(requestId);
  const [attempt, setAttempt] = useState(0);
  const schema = z.object({
    cabType: z.enum(["COLLEGE", "PRIVATE"]),
    registrationNumber: z.string().trim().min(1, "Registration is required."),
    driverName: z.string().trim().min(1, "Driver name is required."),
    driverContact: z.string().trim().min(5, "Driver phone is required."),
    carModel: z.string().trim().min(1, "Car model is required."),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      cabType: (trip?.cab_type as CabType) ?? "COLLEGE",
      registrationNumber: trip?.fleet?.registration_number ?? "",
      driverName: trip?.fleet?.driver_name ?? "",
      driverContact: trip?.fleet?.driver_contact ?? "",
      carModel: trip?.fleet?.car_model ?? "",
    },
  });
  const cabType = useWatch({ control: form.control, name: "cabType" });

  return (
    <FormDialogBody
      title={trip?.status === "ALLOTTED" ? "Change cab" : "Assign cab"}
      description={`${legTitle(leg)} for this guest`}
      onSubmit={form.handleSubmit((values) => {
        mutation.mutate(
          {
            leg,
            cabType: values.cabType,
            registrationNumber: values.registrationNumber,
            driverName: values.driverName,
            driverContact: values.driverContact,
            carModel: values.carModel,
          },
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: () => {
              toast.success(`${values.driverName} assigned to the ${leg}`);
              done();
            },
          },
        );
      })}
      dirty={form.formState.isDirty}
      pending={mutation.isPending}
      submitLabel="Assign"
      pendingLabel="Assigning…"
      wide
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(
            mutation.error,
            "You don't have permission to allot cabs.",
            "Couldn't assign the cab.",
          )}
          attempt={attempt}
        />
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["COLLEGE", "College cab"],
              ["PRIVATE", "Private cab"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => form.setValue("cabType", value, { shouldDirty: true })}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm",
                cabType === value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:bg-muted",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {(
          [
            ["driverName", "Driver name", "e.g. Ravi Kumar"],
            ["driverContact", "Driver phone", "e.g. +91 98765 43210"],
            ["registrationNumber", "Registration", "e.g. KL-07-AB-4421"],
            ["carModel", "Car model", "e.g. Innova Crysta"],
          ] as const
        ).map(([name, label, placeholder]) => (
          <Controller
            key={name}
            control={form.control}
            name={name}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid || undefined}>
                <FieldLabel>{label}</FieldLabel>
                <Input {...field} autoComplete="off" placeholder={placeholder} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        ))}
      </FieldGroup>
    </FormDialogBody>
  );
}

export function CompleteDialog({
  open,
  onOpenChange,
  requestId,
  leg,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requestId: string;
  leg: TransportLeg;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <CompleteForm requestId={requestId} leg={leg} /> : null}
    </FormDialog>
  );
}

function CompleteForm({ requestId, leg }: { requestId: string; leg: TransportLeg }) {
  const { done } = useFormDialog();
  const mutation = usePatchTransport(requestId);
  const [attempt, setAttempt] = useState(0);
  const schema = z.object({
    distanceKm: z
      .string()
      .trim()
      .refine((v) => Number(v) > 0, "Distance must be more than 0 km."),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { distanceKm: "" },
  });

  return (
    <FormDialogBody
      title={`Complete ${legTitle(leg).toLowerCase()}`}
      onSubmit={form.handleSubmit((values) => {
        mutation.mutate(
          { leg, status: "DONE", distanceKm: Number(values.distanceKm) },
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: () => {
              toast.success(`${legTitle(leg)} completed`);
              done();
            },
          },
        );
      })}
      dirty={form.formState.isDirty}
      pending={mutation.isPending}
      submitLabel="Mark done"
      pendingLabel="Saving…"
    >
      <FieldGroup>
        <FormAlert
          message={saveErrorMessage(
            mutation.error,
            "You don't have permission to complete trips.",
            "Couldn't complete the trip.",
          )}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="distanceKm"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Distance (km)</FieldLabel>
              <Input {...field} type="number" min={0.1} step={0.1} inputMode="decimal" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

export function DeskCancelDialog({
  open,
  onOpenChange,
  requestId,
  leg,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requestId: string;
  leg: TransportLeg;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <DeskCancelForm requestId={requestId} leg={leg} /> : null}
    </FormDialog>
  );
}

function DeskCancelForm({ requestId, leg }: { requestId: string; leg: TransportLeg }) {
  const { done } = useFormDialog();
  const mutation = usePatchTransport(requestId);
  const [attempt, setAttempt] = useState(0);
  const schema = z.object({
    reason: z.string().trim().min(1, "A cancellation reason is required."),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });

  return (
    <FormDialogBody
      title={`Cancel ${legTitle(leg).toLowerCase()}`}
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
            "You don't have permission to cancel trips.",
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
              <Textarea {...field} rows={3} />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}
