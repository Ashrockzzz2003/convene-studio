import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { labelForPerson } from "@/lib/auth/types";
import {
  useAddRegistration,
  useAddWalkIn,
  useRegistrations,
  useSaveSpeaker,
  useUpdateGateNote,
} from "@/lib/events/queries";
import type { ConveneEvent, Entry, Speaker } from "@/lib/events/types";
import { suggestEmail } from "@/lib/email-suggest";
import type { StaffUser } from "@/lib/staff/types";

const inputClass = "h-11 rounded-xl bg-surface text-base md:text-sm";

const personSchema = z.object({
  name: z.string().trim().min(1, "Add their name."),
  email: z.email("Enter a valid email address.").trim(),
  extra: z.string().max(200),
});
type PersonValues = z.infer<typeof personSchema>;

function EmailHint({ value, onAccept }: { value: string; onAccept: (email: string) => void }) {
  const suggestion = suggestEmail(value);
  if (!suggestion) return null;
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      Did you mean{" "}
      <button
        type="button"
        className="rounded-sm font-medium text-primary underline-offset-4 hover:underline"
        onClick={() => onAccept(suggestion)}
      >
        {suggestion}
      </button>
      ?
    </p>
  );
}

/* Speakers ---------------------------------------------------------------------------------- */

export function SpeakerDialog({
  open,
  onOpenChange,
  event,
  speaker,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: ConveneEvent;
  speaker?: Speaker;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <SpeakerForm event={event} speaker={speaker} /> : null}
    </FormDialog>
  );
}

function SpeakerForm({ event, speaker }: { event: ConveneEvent; speaker?: Speaker }) {
  const { done } = useFormDialog();
  const save = useSaveSpeaker(event, speaker?.id);
  const [attempt, setAttempt] = useState(0);
  const [emailTouched, setEmailTouched] = useState(false);
  const form = useForm<PersonValues>({
    resolver: zodResolver(personSchema),
    defaultValues: {
      name: speaker?.name ?? "",
      email: speaker?.email ?? "",
      extra: speaker?.title ?? "",
    },
    reValidateMode: "onChange",
  });
  const { errors, isDirty } = form.formState;
  const email = useWatch({ control: form.control, name: "email" });

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(values, {
      onError: () => setAttempt((n) => n + 1),
      onSuccess: () => {
        toast.success(speaker ? "Speaker updated" : `${values.name.trim()} added as a speaker`);
        done();
      },
    }),
  );

  return (
    <FormDialogBody
      title={speaker ? "Edit speaker" : "Add a speaker"}
      description={
        speaker
          ? undefined
          : "They'll get a Convene account with this email, so the transport and stay desks can arrange their cab and room."
      }
      onSubmit={onSubmit}
      dirty={isDirty}
      pending={save.isPending}
      submitLabel={speaker ? "Save changes" : "Add speaker"}
      pendingLabel={speaker ? "Saving…" : "Adding…"}
    >
      <FieldGroup className="gap-5">
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="speaker-name">Name</FieldLabel>
          <Input
            id="speaker-name"
            autoFocus
            autoComplete="off"
            placeholder="e.g. Dr. Meera Nair"
            className={inputClass}
            aria-invalid={!!errors.name}
            {...form.register("name", { onChange: () => save.reset() })}
          />
          <FieldError errors={[errors.name]} />
        </Field>
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="speaker-email">Email</FieldLabel>
          <Input
            id="speaker-email"
            type="email"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@example.com"
            className={inputClass}
            aria-invalid={!!errors.email}
            {...form.register("email", {
              onChange: () => save.reset(),
              onBlur: () => setEmailTouched(true),
            })}
          />
          <FieldError errors={[errors.email]} />
          {emailTouched && !errors.email ? (
            <EmailHint
              value={email}
              onAccept={(suggested) => form.setValue("email", suggested, { shouldDirty: true })}
            />
          ) : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="speaker-title">
            Role <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <Input
            id="speaker-title"
            autoComplete="off"
            placeholder="Keynote, Panelist, Chair…"
            className={inputClass}
            {...form.register("extra")}
          />
        </Field>
        <FormAlert
          message={saveErrorMessage(
            save.error,
            "Only hall admins can manage speakers.",
            "We couldn't save the speaker. Please try again.",
          )}
          attempt={attempt}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

/* Registrations ----------------------------------------------------------------------------- */

export function RegistrationDialog({
  open,
  onOpenChange,
  eventId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <RegistrationForm eventId={eventId} /> : null}
    </FormDialog>
  );
}

function RegistrationForm({ eventId }: { eventId: string }) {
  const { done } = useFormDialog();
  const add = useAddRegistration(eventId);
  const registrationsQuery = useRegistrations(eventId);
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<StaffUser | null>(null);
  const [manual, setManual] = useState(false);
  const [another, setAnother] = useState(false);
  const form = useForm<PersonValues>({
    resolver: zodResolver(personSchema),
    defaultValues: { name: "", email: "", extra: "" },
    reValidateMode: "onChange",
  });
  const { errors, isDirty } = form.formState;

  const registeredEmails = useMemo(() => {
    const set = new Set<string>();
    for (const r of registrationsQuery.data ?? []) {
      const email = r.email.trim().toLowerCase();
      if (email) set.add(email);
    }
    return set;
  }, [registrationsQuery.data]);

  const registerGuest = (guest: StaffUser, keepOpen: boolean) => {
    add.mutate(
      {
        name: guest.name.trim() || guest.email,
        email: guest.email.trim(),
        extra: guest.affiliation?.trim() || "",
      },
      {
        onError: () => setAttempt((n) => n + 1),
        onSuccess: () => {
          toast.success(`${labelForPerson(guest)} registered`);
          if (keepOpen) {
            setPicked(null);
          } else {
            done();
          }
        },
      },
    );
  };

  const onManualSubmit = form.handleSubmit((values) =>
    add.mutate(values, {
      onError: () => setAttempt((n) => n + 1),
      onSuccess: () => {
        toast.success(`${values.name.trim()} registered`);
        if (another) {
          form.reset({ name: "", email: "", extra: values.extra });
          form.setFocus("name");
        } else {
          done();
        }
      },
    }),
  );

  if (manual) {
    return (
      <FormDialogBody
        title="Register an attendee"
        description="Enter someone who isn’t in the guest directory yet."
        onSubmit={onManualSubmit}
        dirty={isDirty}
        pending={add.isPending}
        submitLabel={another ? "Register & add another" : "Register"}
        pendingLabel="Registering…"
      >
        <FieldGroup className="gap-5">
          <button
            type="button"
            className="text-left text-sm text-primary underline-offset-4 hover:underline"
            onClick={() => {
              setManual(false);
              add.reset();
            }}
          >
            ← Choose from guests
          </button>
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="reg-name">Name</FieldLabel>
            <Input
              id="reg-name"
              autoFocus
              autoComplete="off"
              className={inputClass}
              aria-invalid={!!errors.name}
              {...form.register("name", { onChange: () => add.reset() })}
            />
            <FieldError errors={[errors.name]} />
          </Field>
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="reg-email">Email</FieldLabel>
            <Input
              id="reg-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className={inputClass}
              aria-invalid={!!errors.email}
              {...form.register("email", { onChange: () => add.reset() })}
            />
            <FieldError errors={[errors.email]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="reg-org">
              Organisation <span className="font-normal text-muted-foreground">(optional)</span>
            </FieldLabel>
            <Input
              id="reg-org"
              autoComplete="off"
              className={inputClass}
              {...form.register("extra")}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="size-4 rounded accent-primary"
              checked={another}
              onChange={(e) => setAnother(e.target.checked)}
            />
            Keep this open to register several people
          </label>
          <FormAlert
            message={saveErrorMessage(
              add.error,
              "Only hall admins can add registrations.",
              "We couldn't register them. Please try again.",
            )}
            attempt={attempt}
          />
        </FieldGroup>
      </FormDialogBody>
    );
  }

  return (
    <FormDialogBody
      title="Register an attendee"
      description="Pick a guest who isn’t already on this event’s roster."
      onSubmit={(event) => {
        event.preventDefault();
        if (!picked) return;
        registerGuest(picked, another);
      }}
      dirty={!!picked}
      pending={add.isPending}
      submitLabel={another ? "Register & add another" : "Register"}
      pendingLabel="Registering…"
    >
      <FieldGroup className="gap-4">
        <GuestDirectoryPicker
          selectedId={picked?.id ?? null}
          excludeEmails={registeredEmails}
          onSelect={(guest) => {
            setPicked(guest);
            add.reset();
          }}
          emptyFiltered="No matching guests left to register."
          emptyAll="Every guest is already registered, or none are in the directory yet."
        />

        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="size-4 rounded accent-primary"
            checked={another}
            onChange={(e) => setAnother(e.target.checked)}
          />
          Keep this open to register several people
        </label>

        <button
          type="button"
          className="text-left text-sm text-primary underline-offset-4 hover:underline"
          onClick={() => {
            setManual(true);
            setPicked(null);
            add.reset();
          }}
        >
          Enter someone manually instead
        </button>

        <FormAlert
          message={saveErrorMessage(
            add.error,
            "Only hall admins can add registrations.",
            "We couldn't register them. Please try again.",
          )}
          attempt={attempt}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

/* Walk-ins ---------------------------------------------------------------------------------- */

const walkInSchema = z.object({
  name: z.string().trim().min(1, "Add their name."),
  email: z.union([z.literal(""), z.email("That email doesn't look right.").trim()]),
  organization: z.string().max(200),
  gateNote: z.string().max(500),
});
type WalkInValues = z.infer<typeof walkInSchema>;

export function WalkInDialog({
  open,
  onOpenChange,
  eventId,
  initialName = "",
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  /** Pre-filled from the gate search when nobody matched. */
  initialName?: string;
  onAdded?: () => void;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <WalkInForm eventId={eventId} initialName={initialName} onAdded={onAdded} /> : null}
    </FormDialog>
  );
}

function WalkInForm({
  eventId,
  initialName,
  onAdded,
}: {
  eventId: string;
  initialName: string;
  onAdded?: () => void;
}) {
  const { done } = useFormDialog();
  const add = useAddWalkIn(eventId);
  const [attempt, setAttempt] = useState(0);
  const form = useForm<WalkInValues>({
    resolver: zodResolver(walkInSchema),
    defaultValues: { name: initialName, email: "", organization: "", gateNote: "" },
    reValidateMode: "onChange",
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    add.mutate(values, {
      onError: () => setAttempt((n) => n + 1),
      onSuccess: () => {
        toast.success(`${values.name.trim()} let in as a walk-in`);
        done();
        onAdded?.();
      },
    }),
  );

  return (
    <FormDialogBody
      title="Let in a walk-in"
      description="For someone who isn't on the roster. Only their name is required."
      onSubmit={onSubmit}
      dirty={isDirty}
      pending={add.isPending}
      submitLabel="Check in walk-in"
      pendingLabel="Checking in…"
    >
      <FieldGroup className="gap-5">
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="walkin-name">Name</FieldLabel>
          <Input
            id="walkin-name"
            autoFocus
            autoComplete="off"
            className={inputClass}
            aria-invalid={!!errors.name}
            {...form.register("name", { onChange: () => add.reset() })}
          />
          <FieldError errors={[errors.name]} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="walkin-email">
              Email <span className="font-normal text-muted-foreground">(optional)</span>
            </FieldLabel>
            <Input
              id="walkin-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className={inputClass}
              aria-invalid={!!errors.email}
              {...form.register("email")}
            />
            <FieldError errors={[errors.email]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="walkin-org">
              Organisation <span className="font-normal text-muted-foreground">(optional)</span>
            </FieldLabel>
            <Input
              id="walkin-org"
              autoComplete="off"
              className={inputClass}
              {...form.register("organization")}
            />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="walkin-note">
            Gate note <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <Input
            id="walkin-note"
            autoComplete="off"
            placeholder="Media pass, VIP guest, volunteer…"
            className={inputClass}
            {...form.register("gateNote")}
          />
        </Field>
        <FormAlert
          message={saveErrorMessage(
            add.error,
            "You're not on the hall desk for this event.",
            "We couldn't check them in. Please try again.",
          )}
          attempt={attempt}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

/* Gate note --------------------------------------------------------------------------------- */

export function GateNoteDialog({
  open,
  onOpenChange,
  eventId,
  entry,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  entry?: Entry;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open && entry ? <GateNoteForm eventId={eventId} entry={entry} /> : null}
    </FormDialog>
  );
}

function GateNoteForm({ eventId, entry }: { eventId: string; entry: Entry }) {
  const { done } = useFormDialog();
  const update = useUpdateGateNote(eventId);
  const form = useForm<{ note: string }>({ defaultValues: { note: entry.gate_note ?? "" } });

  const onSubmit = form.handleSubmit(({ note }) =>
    update.mutate(
      { entryId: entry.id, note },
      {
        onSuccess: () => {
          toast.success("Gate note saved");
          done();
        },
      },
    ),
  );

  return (
    <FormDialogBody
      title="Gate note"
      description={`For ${entry.attendee_name}. Visible to everyone on the gate.`}
      onSubmit={onSubmit}
      dirty={form.formState.isDirty}
      pending={update.isPending}
      submitLabel="Save note"
      pendingLabel="Saving…"
    >
      <Field>
        <FieldLabel htmlFor="gate-note" className="sr-only">
          Gate note
        </FieldLabel>
        <Textarea
          id="gate-note"
          autoFocus
          rows={3}
          placeholder="Needs an accessible seat, arrived late, VIP…"
          className="min-h-24 rounded-xl bg-surface text-base md:text-sm"
          {...form.register("note")}
        />
        <FieldDescription className="text-xs">Leave empty to clear the note.</FieldDescription>
      </Field>
      {update.error ? (
        <p className="mt-3 text-sm text-destructive">
          We couldn't save the note. Please try again.
        </p>
      ) : null}
    </FormDialogBody>
  );
}
