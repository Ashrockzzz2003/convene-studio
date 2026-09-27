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
  CampusChips,
  DateTimeFields,
  LocationChips,
  MapsUrlField,
} from "@/components/transport/schedule-fields";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "cn";
import {
  useCreateDeskTransport,
  useCreateSelfTransport,
  usePatchSelfTransport,
  usePatchTransport,
} from "@/lib/transport/queries";
import {
  fromLocalInputs,
  legTitle,
  timeChipIso,
  toLocalInputs,
} from "@/lib/transport/sections";
import type {
  CampusLocation,
  LegLocation,
  TransportDraft,
  TransportLeg,
  TransportRequest,
  TripLeg,
} from "@/lib/transport/types";
import { OFF_CAMPUS_LOCATIONS } from "@/lib/transport/types";

const pad = (n: number) => String(n).padStart(2, "0");

function defaultDateTime(iso?: string) {
  if (iso) return toLocalInputs(iso);
  const d = new Date(Date.now() + 3_600_000);
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:00`,
  };
}

const locationSchema = z.enum([
  "AIRPORT",
  "RAILWAY_STATION",
  "GOOGLE_MAPS_URL",
  "AB3_FRONT_DESK",
  "AB2_FRONT_DESK",
]);

type Mode =
  | { kind: "guest-book"; name: string; email: string }
  | { kind: "guest-schedule"; leg: TransportLeg; existing?: TripLeg | null }
  | {
      kind: "desk-create";
      onCreated?: (request: TransportRequest) => void;
    }
  | {
      kind: "desk-schedule";
      requestId: string;
      leg: TransportLeg;
      existing?: TripLeg | null;
    };

export function TransportRequestDialog({
  open,
  onOpenChange,
  mode,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: Mode;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <TransportRequestForm mode={mode} /> : null}
    </FormDialog>
  );
}

function TransportRequestForm({ mode }: { mode: Mode }) {
  const { done } = useFormDialog();
  const createSelf = useCreateSelfTransport();
  const patchSelf = usePatchSelfTransport();
  const createDesk = useCreateDeskTransport();
  const patchDesk = usePatchTransport(mode.kind === "desk-schedule" ? mode.requestId : "");
  const [attempt, setAttempt] = useState(0);

  const isGuestBook = mode.kind === "guest-book";
  const isDeskCreate = mode.kind === "desk-create";
  const scheduleLeg =
    mode.kind === "guest-schedule" || mode.kind === "desk-schedule" ? mode.leg : null;
  const existing =
    mode.kind === "guest-schedule" || mode.kind === "desk-schedule"
      ? mode.existing
      : null;
  const showCampus = mode.kind === "desk-create" || mode.kind === "desk-schedule";
  const showGuestFields = isGuestBook || isDeskCreate;

  const pickupDefault = defaultDateTime(
    scheduleLeg === "pickup" ? existing?.expected_at : undefined,
  );
  const dropDefault = defaultDateTime(
    scheduleLeg === "drop" ? existing?.expected_at : undefined,
  );

  const schema = z
    .object({
      guestName: z.string().trim().min(1, "Name is required."),
      guestEmail: z.string().trim().email("Enter a valid email."),
      notes: z.string(),
      pickupEnabled: z.boolean(),
      dropEnabled: z.boolean(),
      pickupLocation: locationSchema,
      dropLocation: locationSchema,
      pickupCampus: z.enum(["COLLEGE", "AB3_FRONT_DESK", "AB2_FRONT_DESK"]),
      dropCampus: z.enum(["COLLEGE", "AB3_FRONT_DESK", "AB2_FRONT_DESK"]),
      pickupMapsUrl: z.string(),
      dropMapsUrl: z.string(),
      pickupDate: z.string(),
      pickupTime: z.string(),
      dropDate: z.string(),
      dropTime: z.string(),
    })
    .superRefine((values, ctx) => {
      if (!values.pickupEnabled && !values.dropEnabled) {
        ctx.addIssue({
          code: "custom",
          message: "Add a pickup, a drop, or both.",
          path: ["pickupEnabled"],
        });
      }
      for (const side of ["pickup", "drop"] as const) {
        const enabled = side === "pickup" ? values.pickupEnabled : values.dropEnabled;
        if (!enabled) continue;
        const location = side === "pickup" ? values.pickupLocation : values.dropLocation;
        const maps = side === "pickup" ? values.pickupMapsUrl : values.dropMapsUrl;
        const date = side === "pickup" ? values.pickupDate : values.dropDate;
        const time = side === "pickup" ? values.pickupTime : values.dropTime;
        if (!date || !time) {
          ctx.addIssue({
            code: "custom",
            message: "Pick a date and time.",
            path: [side === "pickup" ? "pickupDate" : "dropDate"],
          });
        } else if (!fromLocalInputs(date, time)) {
          ctx.addIssue({
            code: "custom",
            message: "That date and time look off.",
            path: [side === "pickup" ? "pickupDate" : "dropDate"],
          });
        }
        if (location === "GOOGLE_MAPS_URL" && !maps.trim().startsWith("http")) {
          ctx.addIssue({
            code: "custom",
            message: "Paste a Google Maps link starting with http.",
            path: [side === "pickup" ? "pickupMapsUrl" : "dropMapsUrl"],
          });
        }
        if (
          !showCampus &&
          !(OFF_CAMPUS_LOCATIONS as readonly string[]).includes(location)
        ) {
          ctx.addIssue({
            code: "custom",
            message: "Pick an airport, station, or map pin.",
            path: [side === "pickup" ? "pickupLocation" : "dropLocation"],
          });
        }
      }
    });

  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      guestName: isGuestBook ? mode.name : isDeskCreate ? "" : "",
      guestEmail: isGuestBook ? mode.email : "",
      notes: "",
      pickupEnabled: scheduleLeg ? scheduleLeg === "pickup" : true,
      dropEnabled: scheduleLeg ? scheduleLeg === "drop" : false,
      pickupLocation: (existing?.location as LegLocation) ?? "AIRPORT",
      dropLocation: (existing?.location as LegLocation) ?? "AIRPORT",
      pickupCampus: (existing?.campus_location as CampusLocation) ?? "COLLEGE",
      dropCampus: (existing?.campus_location as CampusLocation) ?? "COLLEGE",
      pickupMapsUrl: existing?.maps_url ?? "",
      dropMapsUrl: existing?.maps_url ?? "",
      pickupDate: pickupDefault.date,
      pickupTime: pickupDefault.time,
      dropDate: dropDefault.date,
      dropTime: dropDefault.time,
    },
    reValidateMode: "onChange",
  });

  const pickupEnabled = useWatch({ control: form.control, name: "pickupEnabled" });
  const dropEnabled = useWatch({ control: form.control, name: "dropEnabled" });
  const pickupLocation = useWatch({ control: form.control, name: "pickupLocation" });
  const dropLocation = useWatch({ control: form.control, name: "dropLocation" });

  const pending =
    createSelf.isPending ||
    patchSelf.isPending ||
    createDesk.isPending ||
    patchDesk.isPending;

  const title =
    scheduleLeg != null
      ? existing
        ? `Change ${legTitle(scheduleLeg).toLowerCase()}`
        : `Add ${legTitle(scheduleLeg).toLowerCase()}`
      : isDeskCreate
        ? "New request"
        : "Book a cab";

  const toDraft = (values: Values): TransportDraft => {
    const legDraft = (side: "pickup" | "drop") => {
      const date = side === "pickup" ? values.pickupDate : values.dropDate;
      const time = side === "pickup" ? values.pickupTime : values.dropTime;
      const at = fromLocalInputs(date, time);
      if (!at) return null;
      return {
        location: (side === "pickup" ? values.pickupLocation : values.dropLocation) as LegLocation,
        expectedAt: at.toISOString(),
        mapsUrl: side === "pickup" ? values.pickupMapsUrl : values.dropMapsUrl,
        campusLocation: showCampus
          ? ((side === "pickup" ? values.pickupCampus : values.dropCampus) as CampusLocation)
          : null,
      };
    };
    return {
      guestName: values.guestName,
      guestEmail: values.guestEmail,
      notes: values.notes,
      pickup: values.pickupEnabled ? legDraft("pickup") : null,
      drop: values.dropEnabled ? legDraft("drop") : null,
    };
  };

  const onError = () => setAttempt((n) => n + 1);

  const onSubmit = form.handleSubmit((values) => {
    const draft = toDraft(values);

    if (isGuestBook) {
      createSelf.mutate(draft, {
        onError,
        onSuccess: () => {
          toast.success("Request sent. Driver details will show once assigned.");
          done();
        },
      });
      return;
    }

    if (mode.kind === "guest-schedule" && scheduleLeg) {
      const schedule = scheduleLeg === "pickup" ? draft.pickup : draft.drop;
      if (!schedule) return;
      patchSelf.mutate(
        { leg: scheduleLeg, schedule },
        {
          onError,
          onSuccess: () => {
            toast.success(`${legTitle(scheduleLeg)} updated`);
            done();
          },
        },
      );
      return;
    }

    if (isDeskCreate) {
      createDesk.mutate(draft, {
        onError,
        onSuccess: (request) => {
          toast.success(`${request.guest_name} added`);
          mode.onCreated?.(request);
          done();
        },
      });
      return;
    }

    if (mode.kind === "desk-schedule" && scheduleLeg) {
      const schedule = scheduleLeg === "pickup" ? draft.pickup : draft.drop;
      if (!schedule) return;
      patchDesk.mutate(
        { leg: scheduleLeg, schedule },
        {
          onError,
          onSuccess: () => {
            toast.success(`${legTitle(scheduleLeg)} scheduled`);
            done();
          },
        },
      );
    }
  });

  const error = saveErrorMessage(
    createSelf.error ?? patchSelf.error ?? createDesk.error ?? patchDesk.error,
    "You don't have permission to do that.",
    scheduleLeg ? "Couldn't update the trip." : "Couldn't send the request.",
  );

  const applyChip = (side: "pickup" | "drop", kind: "plus1h" | "plus2h" | "tomorrow10") => {
    const { date, time } = toLocalInputs(timeChipIso(kind));
    if (side === "pickup") {
      form.setValue("pickupDate", date, { shouldDirty: true });
      form.setValue("pickupTime", time, { shouldDirty: true });
    } else {
      form.setValue("dropDate", date, { shouldDirty: true });
      form.setValue("dropTime", time, { shouldDirty: true });
    }
  };

  return (
    <FormDialogBody
      title={title}
      description={
        isGuestBook
          ? "Tell us where to pick you up, drop you off, or both."
          : isDeskCreate
            ? "Create a cab request for a guest."
            : undefined
      }
      onSubmit={onSubmit}
      dirty={form.formState.isDirty}
      pending={pending}
      submitLabel={isGuestBook ? "Request cab" : isDeskCreate ? "Create request" : "Save"}
      pendingLabel={isGuestBook ? "Sending…" : "Saving…"}
      wide
    >
      <FieldGroup className="gap-5">
        <FormAlert message={error} attempt={attempt} />
        {form.formState.errors.pickupEnabled?.message ? (
          <FormAlert message={String(form.formState.errors.pickupEnabled.message)} />
        ) : null}

        {showGuestFields ? (
          <>
            <Controller
              control={form.control}
              name="guestName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel>Guest name</FieldLabel>
                  <Input {...field} autoComplete="name" disabled={isGuestBook} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="guestEmail"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel>Email</FieldLabel>
                  <Input
                    {...field}
                    type="email"
                    autoComplete="email"
                    disabled={isGuestBook}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </>
        ) : null}

        {scheduleLeg == null ? (
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["pickupEnabled", "Pickup", pickupEnabled],
                ["dropEnabled", "Drop", dropEnabled],
              ] as const
            ).map(([name, label, enabled]) => (
              <button
                key={name}
                type="button"
                onClick={() => form.setValue(name, !enabled, { shouldDirty: true })}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm",
                  enabled
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border hover:bg-muted",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {pickupEnabled ? (
          <section className="flex flex-col gap-3 rounded-2xl border p-4">
            <h3 className="font-medium">Pickup</h3>
            <LocationChips
              control={form.control}
              name="pickupLocation"
              label="Pick up from"
              deskCampus={showCampus}
            />
            <MapsUrlField
              control={form.control}
              name="pickupMapsUrl"
              visible={pickupLocation === "GOOGLE_MAPS_URL"}
            />
            {showCampus ? (
              <CampusChips
                control={form.control}
                name="pickupCampus"
                label="Campus drop-off"
              />
            ) : null}
            <DateTimeFields
              control={form.control}
              dateName="pickupDate"
              timeName="pickupTime"
              onChip={(kind) => applyChip("pickup", kind)}
            />
          </section>
        ) : null}

        {dropEnabled ? (
          <section className="flex flex-col gap-3 rounded-2xl border p-4">
            <h3 className="font-medium">Drop</h3>
            <LocationChips
              control={form.control}
              name="dropLocation"
              label="Drop at"
              deskCampus={showCampus}
            />
            <MapsUrlField
              control={form.control}
              name="dropMapsUrl"
              visible={dropLocation === "GOOGLE_MAPS_URL"}
            />
            {showCampus ? (
              <CampusChips control={form.control} name="dropCampus" label="Campus pickup" />
            ) : null}
            <DateTimeFields
              control={form.control}
              dateName="dropDate"
              timeName="dropTime"
              onChip={(kind) => applyChip("drop", kind)}
            />
          </section>
        ) : null}

        {isDeskCreate ? (
          <Controller
            control={form.control}
            name="notes"
            render={({ field }) => (
              <Field>
                <FieldLabel>Notes (optional)</FieldLabel>
                <Textarea {...field} rows={2} placeholder="Flight number, meeting point…" />
              </Field>
            )}
          />
        ) : null}
      </FieldGroup>
    </FormDialogBody>
  );
}
