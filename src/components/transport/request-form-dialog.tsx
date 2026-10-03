import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState, type FormEvent } from "react";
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
import { GuestDirectoryPicker } from "@/components/people/guest-directory-picker";
import {
  CampusChips,
  DateTimeFields,
  LocationChips,
  MapsUrlField,
  TripTypeCards,
} from "@/components/transport/schedule-fields";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { labelForPerson } from "@/lib/auth/types";
import type { StaffUser } from "@/lib/staff/types";
import {
  useCreateDeskTransport,
  useCreateSelfTransport,
  usePatchSelfTransport,
  usePatchTransport,
} from "@/lib/transport/queries";
import { useRequestStay } from "@/lib/stay/queries";
import { defaultStayWindow } from "@/lib/stay/types";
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
import { cn } from "cn";

const pad = (n: number) => String(n).padStart(2, "0");

function defaultDateTime(iso?: string) {
  if (iso) return toLocalInputs(iso);
  const d = new Date(Date.now() + 3_600_000);
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:00`,
  };
}

function toLocalDateTimeValue(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalDateTimeValue(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

const locationSchema = z.enum([
  "AIRPORT",
  "RAILWAY_STATION",
  "GOOGLE_MAPS_URL",
  "AB3_FRONT_DESK",
  "AB2_FRONT_DESK",
]);

type Mode =
  | { kind: "guest-book"; name: string; email: string; offerStay?: boolean }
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

type CreateStep = "guest" | "trip" | "pickup" | "drop" | "notes" | "stay";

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
  const requestStay = useRequestStay();
  const [attempt, setAttempt] = useState(0);
  const [guestManual, setGuestManual] = useState(false);
  const [pickedGuestId, setPickedGuestId] = useState<string | null>(null);

  const isGuestBook = mode.kind === "guest-book";
  const isDeskCreate = mode.kind === "desk-create";
  const isCreate = isGuestBook || isDeskCreate;
  const offerStay = isGuestBook && !!mode.offerStay;
  const stayDefaults = defaultStayWindow();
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
      guestName: z.string().trim(),
      guestEmail: z.string().trim(),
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
      stayEnabled: z.boolean(),
      stayCheckIn: z.string(),
      stayCheckOut: z.string(),
    })
    .superRefine((values, ctx) => {
      if (showGuestFields) {
        if (!values.guestName.trim()) {
          ctx.addIssue({
            code: "custom",
            message: "Name is required.",
            path: ["guestName"],
          });
        }
        if (!z.email().safeParse(values.guestEmail.trim()).success) {
          ctx.addIssue({
            code: "custom",
            message: "Enter a valid email.",
            path: ["guestEmail"],
          });
        }
      }
      if (!values.pickupEnabled && !values.dropEnabled) {
        ctx.addIssue({
          code: "custom",
          message: "Choose pickup, drop, or round trip.",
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
      if (offerStay && values.stayEnabled) {
        const checkInAt = fromLocalDateTimeValue(values.stayCheckIn);
        const checkOutAt = fromLocalDateTimeValue(values.stayCheckOut);
        if (!checkInAt) {
          ctx.addIssue({
            code: "custom",
            message: "Pick a check-in.",
            path: ["stayCheckIn"],
          });
        }
        if (!checkOutAt) {
          ctx.addIssue({
            code: "custom",
            message: "Pick a check-out.",
            path: ["stayCheckOut"],
          });
        } else if (checkInAt && new Date(checkOutAt) <= new Date(checkInAt)) {
          ctx.addIssue({
            code: "custom",
            message: "Check-out must be after check-in.",
            path: ["stayCheckOut"],
          });
        }
      }
    });

  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      guestName: isGuestBook ? mode.name : "",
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
      stayEnabled: false,
      stayCheckIn: toLocalDateTimeValue(stayDefaults.checkInAt),
      stayCheckOut: toLocalDateTimeValue(stayDefaults.checkOutAt),
    },
    reValidateMode: "onChange",
  });

  const pickupEnabled = useWatch({ control: form.control, name: "pickupEnabled" });
  const dropEnabled = useWatch({ control: form.control, name: "dropEnabled" });
  const pickupLocation = useWatch({ control: form.control, name: "pickupLocation" });
  const dropLocation = useWatch({ control: form.control, name: "dropLocation" });
  const stayEnabled = useWatch({ control: form.control, name: "stayEnabled" });

  const tripValue: "pickup" | "drop" | "both" | null =
    pickupEnabled && dropEnabled
      ? "both"
      : pickupEnabled
        ? "pickup"
        : dropEnabled
          ? "drop"
          : null;

  const createSteps = useMemo((): CreateStep[] => {
    if (!isCreate) return [];
    const steps: CreateStep[] = [];
    if (isDeskCreate) steps.push("guest");
    steps.push("trip");
    if (pickupEnabled) steps.push("pickup");
    if (dropEnabled) steps.push("drop");
    if (isDeskCreate) steps.push("notes");
    if (offerStay) steps.push("stay");
    return steps;
  }, [isCreate, isDeskCreate, pickupEnabled, dropEnabled, offerStay]);

  const [stepIndex, setStepIndex] = useState(0);
  const safeStepIndex = Math.min(stepIndex, Math.max(createSteps.length - 1, 0));
  const currentStep = isCreate ? createSteps[safeStepIndex] : null;
  const isLastCreateStep = isCreate && safeStepIndex >= createSteps.length - 1;

  const pending =
    createSelf.isPending ||
    patchSelf.isPending ||
    createDesk.isPending ||
    patchDesk.isPending ||
    requestStay.isPending;

  const title =
    scheduleLeg != null
      ? existing
        ? `Change ${legTitle(scheduleLeg).toLowerCase()}`
        : `Add ${legTitle(scheduleLeg).toLowerCase()}`
      : currentStep === "guest"
        ? guestManual
          ? "Guest details"
          : "Who is travelling?"
        : currentStep === "trip"
          ? "Trip type"
          : currentStep === "pickup"
            ? "Pickup details"
            : currentStep === "drop"
              ? "Drop details"
              : currentStep === "notes"
                ? "Anything else?"
                : currentStep === "stay"
                  ? "Need a room?"
                  : isDeskCreate
                    ? "New request"
                    : "Book transport";

  const description =
    isCreate && createSteps.length > 1
      ? `Step ${safeStepIndex + 1} of ${createSteps.length}`
      : isGuestBook
        ? "Tell us where to pick you up, drop you off, or both."
        : isDeskCreate
          ? "Create a cab request for a guest."
          : undefined;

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

  const submitCreate = (values: Values) => {
    const draft = toDraft(values);

    if (isGuestBook) {
      createSelf.mutate(draft, {
        onError,
        onSuccess: () => {
          if (offerStay && values.stayEnabled) {
            const checkInAt = fromLocalDateTimeValue(values.stayCheckIn);
            const checkOutAt = fromLocalDateTimeValue(values.stayCheckOut);
            if (checkInAt && checkOutAt) {
              requestStay.mutate(
                { checkInAt, checkOutAt },
                {
                  onError,
                  onSuccess: () => {
                    toast.success("Cab and stay requested");
                    done();
                  },
                },
              );
              return;
            }
          }
          toast.success("Request sent. Driver details will show once assigned.");
          done();
        },
      });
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
    }
  };

  const validateLegSide = (side: "pickup" | "drop"): boolean => {
    const values = form.getValues();
    const location = side === "pickup" ? values.pickupLocation : values.dropLocation;
    const maps = side === "pickup" ? values.pickupMapsUrl : values.dropMapsUrl;
    const date = side === "pickup" ? values.pickupDate : values.dropDate;
    const time = side === "pickup" ? values.pickupTime : values.dropTime;
    const datePath = side === "pickup" ? "pickupDate" : "dropDate";
    const mapsPath = side === "pickup" ? "pickupMapsUrl" : "dropMapsUrl";
    const locationPath = side === "pickup" ? "pickupLocation" : "dropLocation";
    let ok = true;

    form.clearErrors([datePath, mapsPath, locationPath]);

    if (!date || !time) {
      form.setError(datePath, { type: "manual", message: "Pick a date and time." });
      ok = false;
    } else if (!fromLocalInputs(date, time)) {
      form.setError(datePath, {
        type: "manual",
        message: "That date and time look off.",
      });
      ok = false;
    }

    if (location === "GOOGLE_MAPS_URL" && !maps.trim().startsWith("http")) {
      form.setError(mapsPath, {
        type: "manual",
        message: "Paste a Google Maps link starting with http.",
      });
      ok = false;
    }

    if (
      !showCampus &&
      !(OFF_CAMPUS_LOCATIONS as readonly string[]).includes(location)
    ) {
      form.setError(locationPath, {
        type: "manual",
        message: "Pick an airport, station, or map pin.",
      });
      ok = false;
    }

    return ok;
  };

  const validateStep = async (step: CreateStep): Promise<boolean> => {
    if (step === "guest") {
      return form.trigger(["guestName", "guestEmail"]);
    }
    if (step === "trip") {
      const values = form.getValues();
      if (!values.pickupEnabled && !values.dropEnabled) {
        form.setError("pickupEnabled", {
          type: "manual",
          message: "Choose pickup, drop, or round trip.",
        });
        return false;
      }
      form.clearErrors("pickupEnabled");
      return true;
    }
    if (step === "pickup") return validateLegSide("pickup");
    if (step === "drop") return validateLegSide("drop");
    if (step === "stay") {
      const values = form.getValues();
      if (!values.stayEnabled) return true;
      return form.trigger(["stayCheckIn", "stayCheckOut"]);
    }
    return true;
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isCreate && currentStep && !isLastCreateStep) {
      const ok = await validateStep(currentStep);
      if (!ok) return;
      setStepIndex((i) => Math.min(i + 1, createSteps.length - 1));
      return;
    }

    await form.handleSubmit((values) => {
      if (isCreate) {
        submitCreate(values);
        return;
      }

      const draft = toDraft(values);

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
    })(event);
  };

  const error = saveErrorMessage(
    createSelf.error ??
      patchSelf.error ??
      createDesk.error ??
      patchDesk.error ??
      requestStay.error,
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

  const setTripType = (next: "pickup" | "drop" | "both") => {
    form.setValue("pickupEnabled", next === "pickup" || next === "both", {
      shouldDirty: true,
    });
    form.setValue("dropEnabled", next === "drop" || next === "both", {
      shouldDirty: true,
    });
    form.clearErrors("pickupEnabled");
  };

  const pickGuest = (guest: StaffUser) => {
    setPickedGuestId(guest.id);
    form.setValue("guestName", guest.name.trim() || labelForPerson(guest), {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("guestEmail", guest.email.trim(), {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const submitLabel = isCreate
    ? isLastCreateStep
      ? isGuestBook
        ? stayEnabled
          ? "Request cab & stay"
          : "Request cab"
        : "Create request"
      : "Continue"
    : "Save";

  const onBack =
    isCreate && safeStepIndex > 0
      ? () => setStepIndex((i) => Math.max(i - 1, 0))
      : undefined;

  const showPickupSection =
    !isCreate ? pickupEnabled : currentStep === "pickup";
  const showDropSection = !isCreate ? dropEnabled : currentStep === "drop";

  return (
    <FormDialogBody
      title={title}
      description={description}
      onSubmit={onSubmit}
      dirty={form.formState.isDirty}
      pending={pending}
      submitLabel={submitLabel}
      pendingLabel={isGuestBook ? "Sending…" : "Saving…"}
      onBack={onBack}
      wide
    >
      <FieldGroup className="gap-5">
        <FormAlert message={error} attempt={attempt} />
        {form.formState.errors.pickupEnabled?.message && currentStep === "trip" ? (
          <FormAlert message={String(form.formState.errors.pickupEnabled.message)} />
        ) : null}

        {/* Desk create: pick from guest directory or enter name/email. Guest book: locked fields. */}
        {isDeskCreate && currentStep === "guest" ? (
          guestManual ? (
            <>
              <button
                type="button"
                className="text-left text-sm text-primary underline-offset-4 hover:underline"
                onClick={() => setGuestManual(false)}
              >
                ← Choose from guests
              </button>
              <Controller
                control={form.control}
                name="guestName"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel>Guest name</FieldLabel>
                    <Input {...field} className="h-11" autoComplete="name" autoFocus />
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
                    <Input {...field} type="email" className="h-11" autoComplete="email" />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            </>
          ) : (
            <>
              <GuestDirectoryPicker
                selectedId={pickedGuestId}
                onSelect={pickGuest}
                emptyFiltered="No matching guests."
                emptyAll="No guests in the directory yet — enter someone manually."
              />
              {form.formState.errors.guestName || form.formState.errors.guestEmail ? (
                <FormAlert message="Pick a guest, or enter their name and email." />
              ) : null}
              <button
                type="button"
                className="text-left text-sm text-primary underline-offset-4 hover:underline"
                onClick={() => {
                  setGuestManual(true);
                  setPickedGuestId(null);
                }}
              >
                Enter name and email instead
              </button>
            </>
          )
        ) : null}

        {isGuestBook && (!isCreate || currentStep === "guest") ? (
          <>
            <Controller
              control={form.control}
              name="guestName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel>Guest name</FieldLabel>
                  <Input {...field} className="h-11" autoComplete="name" disabled />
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
                  <Input {...field} type="email" className="h-11" autoComplete="email" disabled />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </>
        ) : null}

        {isCreate && currentStep === "trip" ? (
          <TripTypeCards value={tripValue} onChange={setTripType} />
        ) : null}

        {showPickupSection ? (
          <section className="flex flex-col gap-4">
            {!isCreate ? <h3 className="font-medium">Pickup</h3> : null}
            <LocationChips
              control={form.control}
              name="pickupLocation"
              label={isCreate ? "Pick up from" : "Pick up from"}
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

        {showDropSection ? (
          <section className="flex flex-col gap-4">
            {!isCreate ? <h3 className="font-medium">Drop</h3> : null}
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

        {isDeskCreate && currentStep === "notes" ? (
          <Controller
            control={form.control}
            name="notes"
            render={({ field }) => (
              <Field>
                <FieldLabel>Notes (optional)</FieldLabel>
                <Textarea
                  {...field}
                  rows={3}
                  placeholder="Flight number, meeting point…"
                  autoFocus
                />
              </Field>
            )}
          />
        ) : null}

        {offerStay && currentStep === "stay" ? (
          <section className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Tell the desk when you need a room. You can skip this and request stay later.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => form.setValue("stayEnabled", false, { shouldDirty: true })}
                className={cn(
                  "rounded-2xl border px-4 py-3 text-left transition-colors",
                  !stayEnabled
                    ? "border-foreground bg-foreground text-background"
                    : "hover:bg-muted",
                )}
              >
                <p className="text-sm font-medium">Cab only</p>
                <p className={cn("mt-0.5 text-xs", !stayEnabled ? "text-background/80" : "text-muted-foreground")}>
                  Skip accommodation for now
                </p>
              </button>
              <button
                type="button"
                onClick={() => form.setValue("stayEnabled", true, { shouldDirty: true })}
                className={cn(
                  "rounded-2xl border px-4 py-3 text-left transition-colors",
                  stayEnabled
                    ? "border-foreground bg-foreground text-background"
                    : "hover:bg-muted",
                )}
              >
                <p className="text-sm font-medium">Also request stay</p>
                <p className={cn("mt-0.5 text-xs", stayEnabled ? "text-background/80" : "text-muted-foreground")}>
                  Book accommodation for these nights
                </p>
              </button>
            </div>
            {stayEnabled ? (
              <>
                <Controller
                  control={form.control}
                  name="stayCheckIn"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid || undefined}>
                      <FieldLabel>Check-in</FieldLabel>
                      <Input {...field} type="datetime-local" className="h-11" />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
                <Controller
                  control={form.control}
                  name="stayCheckOut"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid || undefined}>
                      <FieldLabel>Check-out</FieldLabel>
                      <Input {...field} type="datetime-local" className="h-11" />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
              </>
            ) : null}
          </section>
        ) : null}
      </FieldGroup>
    </FormDialogBody>
  );
}
