import { zodResolver } from "@hookform/resolvers/zod";
import { useDebouncedCallback } from "@tanstack/react-pacer";
import { useNavigate } from "@tanstack/react-router";
import { ImageIcon, Upload } from "lucide-react";
import { useId, useMemo, useState } from "react";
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
import { posterTypeLabel } from "@/components/pr/bits";
import { VenueEventFields } from "@/components/pr/venue-event-fields";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  useAddOptionalReviewers,
  useCreatePoster,
  usePosterPeople,
  useRejectPoster,
  useUpdatePoster,
  useUploadArtwork,
} from "@/lib/poster/queries";
import { audienceTypeLabel } from "@/lib/poster/sections";
import {
  ARTWORK_UPLOAD_MAX_BYTES,
  AUDIENCE_TYPES,
  type AudienceType,
  type Person,
  type Poster,
  POSTER_TYPES,
  type PosterType,
} from "@/lib/poster/types";
import { cn } from "cn";

export function CreatePosterDialog({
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
      {open ? <PosterForm poster={null} venueId={venueId} eventId={eventId} /> : null}
    </FormDialog>
  );
}

export function PosterFormDialog({
  open,
  onOpenChange,
  poster,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  poster: Poster | null;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <PosterForm poster={poster} /> : null}
    </FormDialog>
  );
}

function PosterForm({
  poster,
  venueId,
  eventId,
}: {
  poster: Poster | null;
  venueId?: string | null;
  eventId?: string | null;
}) {
  const { done } = useFormDialog();
  const navigate = useNavigate();
  const create = useCreatePoster();
  const update = useUpdatePoster(poster?.id ?? "");
  const mutation = poster ? update : create;
  const [attempt, setAttempt] = useState(0);
  const schema = z
    .object({
      title: z.string().trim().min(1, "Name the artwork.").max(200),
      details: z.string().max(4000),
      posterType: z.enum(POSTER_TYPES),
      audienceType: z.union([z.enum(AUDIENCE_TYPES), z.literal("")]),
      venueId: z.string(),
      eventId: z.string(),
    })
    .superRefine((value, ctx) => {
      if (value.posterType === "ID_CARD" && !value.audienceType) {
        ctx.addIssue({
          code: "custom",
          path: ["audienceType"],
          message: "Pick who this ID card is for.",
        });
      }
    });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: poster?.title ?? "",
      details: poster?.details ?? "",
      posterType: poster?.poster_type ?? "BANNER",
      audienceType: poster?.audience_type ?? "",
      venueId: poster?.venue_id ?? venueId ?? "",
      eventId: poster?.event_id ?? eventId ?? "",
    },
  });

  const posterType = useWatch({ control: form.control, name: "posterType" });
  const audienceType = useWatch({ control: form.control, name: "audienceType" });

  const fromHub = !poster && (!!venueId || !!eventId);
  const lockedHint = fromHub
    ? eventId
      ? "Prefilled from this event — change if you need to."
      : "Prefilled from this venue — change if you need to."
    : null;

  return (
    <FormDialogBody
      title={poster ? "Edit poster" : "New poster"}
      description={
        poster
          ? "Updates bump a new version and keep prior artwork."
          : "Propose artwork for review — upload the file after creating."
      }
      onSubmit={form.handleSubmit((values) => {
        const draft = {
          title: values.title,
          details: values.details.trim(),
          posterType: values.posterType as PosterType,
          audienceType:
            values.posterType === "ID_CARD"
              ? (values.audienceType as AudienceType)
              : null,
          venueId: values.venueId || null,
          eventId: values.eventId || null,
        };
        mutation.mutate(draft, {
          onError: () => setAttempt((n) => n + 1),
          onSuccess: (result) => {
            toast.success(poster ? "Poster updated" : "Poster created");
            done();
            if (!poster && result?.id) {
              void navigate({ to: "/pr/$posterId", params: { posterId: result.id } });
            }
          },
        });
      })}
      dirty={form.formState.isDirty}
      pending={mutation.isPending}
      submitLabel={poster ? "Save" : "Create"}
      pendingLabel={poster ? "Saving…" : "Creating…"}
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(
            mutation.error,
            poster
              ? "You don't have permission to edit posters."
              : "You don't have permission to create posters.",
            poster ? "Couldn't save the poster." : "Couldn't create the poster.",
          )}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="title"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Title</FieldLabel>
              <Input {...field} placeholder="Main entrance banner" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="posterType"
          render={({ field }) => (
            <Field>
              <FieldLabel>Type</FieldLabel>
              <div className="flex flex-wrap gap-1.5">
                {POSTER_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      field.onChange(type);
                      if (type !== "ID_CARD") {
                        form.setValue("audienceType", "", { shouldDirty: true });
                        form.clearErrors("audienceType");
                      }
                    }}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs ring-1 transition-colors",
                      field.value === type
                        ? "bg-foreground text-background ring-foreground"
                        : "bg-muted/50 text-muted-foreground ring-border hover:bg-muted",
                    )}
                  >
                    {posterTypeLabel(type)}
                  </button>
                ))}
              </div>
            </Field>
          )}
        />
        {posterType === "ID_CARD" ? (
          <Field data-invalid={form.formState.errors.audienceType ? true : undefined}>
            <FieldLabel>Category</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              {AUDIENCE_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() =>
                    form.setValue("audienceType", type, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs ring-1 transition-colors",
                    audienceType === type
                      ? "bg-foreground text-background ring-foreground"
                      : "bg-muted/50 text-muted-foreground ring-border hover:bg-muted",
                  )}
                >
                  {audienceTypeLabel(type)}
                </button>
              ))}
            </div>
            <FieldError errors={[form.formState.errors.audienceType]} />
          </Field>
        ) : null}
        <VenueEventFields
          control={form.control}
          setValue={form.setValue}
          lockedHint={lockedHint}
        />
        <Controller
          control={form.control}
          name="details"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Brief</FieldLabel>
              <Textarea {...field} rows={3} placeholder="Size, copy, placement…" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

export function UploadArtworkDialog({
  open,
  onOpenChange,
  posterId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  posterId: string;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <UploadArtworkForm posterId={posterId} /> : null}
    </FormDialog>
  );
}

function UploadArtworkForm({ posterId }: { posterId: string }) {
  const { done } = useFormDialog();
  const upload = useUploadArtwork(posterId);
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);

  return (
    <FormDialogBody
      title="Upload artwork"
      description="Images preview on the poster; PDFs open in a new tab. This bumps a new version. Uploading to an approved poster sends it back to review."
      onSubmit={(event) => {
        event.preventDefault();
        if (!file) {
          setLocalError("Choose a file.");
          return;
        }
        if (file.size > ARTWORK_UPLOAD_MAX_BYTES) {
          setLocalError("Keep files under 25 MB.");
          return;
        }
        setLocalError(null);
        upload.mutate(
          { file },
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: () => {
              toast.success("Artwork uploaded");
              done();
            },
          },
        );
      }}
      dirty={!!file}
      pending={upload.isPending}
      submitLabel="Upload"
      pendingLabel="Uploading…"
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={
            localError ||
            saveErrorMessage(
              upload.error,
              "You don't have permission to upload.",
              "Couldn't upload the artwork.",
            )
          }
          attempt={attempt}
        />
        <label
          htmlFor={inputId}
          className={cn(
            "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-8 text-center transition-colors hover:border-foreground/25 hover:bg-muted/30",
            file && "border-foreground/30 bg-muted/20",
          )}
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            {file ? <ImageIcon className="size-5" /> : <Upload className="size-5" />}
          </span>
          <span className="text-sm font-medium">
            {file ? file.name : "Choose image or PDF"}
          </span>
          <span className="text-xs text-muted-foreground">Up to 25 MB</span>
          <input
            id={inputId}
            type="file"
            accept="image/*,.pdf,.svg,application/pdf"
            className="sr-only"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setLocalError(null);
            }}
          />
        </label>
      </FieldGroup>
    </FormDialogBody>
  );
}

export function RejectPosterDialog({
  open,
  onOpenChange,
  posterId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  posterId: string;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <RejectPosterForm posterId={posterId} /> : null}
    </FormDialog>
  );
}

function RejectPosterForm({ posterId }: { posterId: string }) {
  const { done } = useFormDialog();
  const reject = useRejectPoster(posterId);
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
      title="Reject artwork"
      description="They'll see your reason and can revise."
      onSubmit={form.handleSubmit((values) => {
        reject.mutate(values.reason, {
          onError: () => setAttempt((n) => n + 1),
          onSuccess: () => {
            toast.success("Rejected");
            done();
          },
        });
      })}
      dirty={form.formState.isDirty}
      pending={reject.isPending}
      submitLabel="Reject"
      pendingLabel="Rejecting…"
      destructive
    >
      <FieldGroup>
        <FormAlert
          message={saveErrorMessage(
            reject.error,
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

export function AddReviewersDialog({
  open,
  onOpenChange,
  posterId,
  excludeIds,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  posterId: string;
  excludeIds?: string[];
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <AddReviewersForm posterId={posterId} excludeIds={excludeIds} /> : null}
    </FormDialog>
  );
}

function AddReviewersForm({
  posterId,
  excludeIds,
}: {
  posterId: string;
  excludeIds?: string[];
}) {
  const { done } = useFormDialog();
  const add = useAddOptionalReviewers(posterId);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Person[]>([]);
  const writeQ = useDebouncedCallback((value: string) => setQ(value.trim()), { wait: 250 });
  const people = usePosterPeople(q, true);
  const taken = useMemo(() => new Set([...(excludeIds ?? []), ...picked.map((p) => p.id)]), [excludeIds, picked]);
  const results = (people.data ?? []).filter((p) => !taken.has(p.id));

  return (
    <FormDialogBody
      title="Add optional reviewers"
      description="They can chip-approve without flipping the poster. Design admin approval is still required."
      onSubmit={(event) => {
        event.preventDefault();
        if (picked.length === 0) return;
        add.mutate(
          picked.map((p) => p.id),
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: () => {
              toast.success(picked.length === 1 ? "Reviewer added" : "Reviewers added");
              done();
            },
          },
        );
      }}
      dirty={picked.length > 0}
      pending={add.isPending}
      submitLabel="Add"
      pendingLabel="Adding…"
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(
            add.error,
            "You don't have permission to add reviewers.",
            "Couldn't add reviewers.",
          )}
          attempt={attempt}
        />
        <Field>
          <FieldLabel>Search people</FieldLabel>
          <Input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              writeQ(event.target.value);
            }}
            placeholder="Name or email"
          />
        </Field>
        {picked.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {picked.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => setPicked((rows) => rows.filter((p) => p.id !== person.id))}
                  className="rounded-full bg-foreground px-2.5 py-1 text-xs text-background"
                >
                  {person.email || person.name} ×
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {people.isPending ? (
          <p className="text-xs text-muted-foreground">Searching…</p>
        ) : results.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {q ? "No matches." : "Type a name or email."}
          </p>
        ) : (
          <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto">
            {results.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => setPicked((rows) => [...rows, person])}
                  className="flex w-full flex-col items-start rounded-2xl px-3 py-2 text-left hover:bg-muted/60"
                >
                  <span className="text-sm font-medium">{person.name || person.email}</span>
                  {person.name && person.email ? (
                    <span className="text-xs text-muted-foreground">{person.email}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </FieldGroup>
    </FormDialogBody>
  );
}
