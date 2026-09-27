import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/auth/form-alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldLegend,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { VENUE_KIND, VenueKindTile } from "@/components/venues/venue-kind";
import { ORG_IDS, VENUE_ORGS, type VenueOrg } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useCreateVenue, useUpdateVenue } from "@/lib/venues/queries";
import { type Venue, venueKind } from "@/lib/venues/types";

const NAME_MAX = 200;

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give the venue a name.")
    .max(NAME_MAX, `Keep it under ${NAME_MAX} characters.`),
  kind: z.enum(VENUE_ORGS),
  description: z.string().max(2000, "Keep the description under 2,000 characters."),
  isHidden: z.boolean(),
});

type Values = z.infer<typeof schema>;

interface VenueFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Omit to create a venue. */
  venue?: Venue;
}

export function VenueFormDialog({ open, onOpenChange, venue }: VenueFormDialogProps) {
  // Escape, backdrop clicks and Cancel all go through the form so unsaved edits are guarded.
  const requestClose = useRef<(() => void) | null>(null);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else if (requestClose.current) requestClose.current();
        else onOpenChange(false);
      }}
    >
      {open ? (
        <VenueForm venue={venue} onDone={() => onOpenChange(false)} closeRef={requestClose} />
      ) : null}
    </Dialog>
  );
}

function VenueForm({
  venue,
  onDone,
  closeRef,
}: {
  venue?: Venue;
  onDone: () => void;
  closeRef: RefObject<(() => void) | null>;
}) {
  const editing = !!venue;
  const navigate = useNavigate();
  const create = useCreateVenue();
  const update = useUpdateVenue(venue?.id ?? "");
  const mutation = editing ? update : create;
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: venue?.name ?? "",
      kind: venue ? venueKind(venue) : "hall",
      description: venue?.description ?? "",
      isHidden: venue?.is_hidden ?? false,
    },
    reValidateMode: "onChange",
  });
  const { errors, isDirty } = form.formState;
  const name = useWatch({ control: form.control, name: "name" });

  const onError = () => setAttempt((n) => n + 1);
  const onSubmit = form.handleSubmit((values) => {
    if (venue) {
      update.mutate(
        { name: values.name, description: values.description, isHidden: values.isHidden },
        {
          onError,
          onSuccess: () => {
            toast.success("Changes saved");
            onDone();
          },
        },
      );
    } else {
      create.mutate(
        {
          orgId: ORG_IDS[values.kind],
          name: values.name,
          description: values.description,
          isHidden: values.isHidden,
        },
        {
          onError,
          onSuccess: (created) => {
            toast.success(`${created.name} created`);
            onDone();
            navigate({ to: "/hub/venues/$venueId", params: { venueId: created.id } });
          },
        },
      );
    }
  });

  const requestClose = () => {
    if (mutation.isPending) return;
    if (isDirty) setConfirmDiscard(true);
    else onDone();
  };
  useEffect(() => {
    closeRef.current = requestClose;
  });

  const errorMessage = mutation.error
    ? mutation.error instanceof ApiError && mutation.error.failure === "forbidden"
      ? "Only general admins can create or edit venues."
      : mutation.error instanceof ApiError && mutation.error.serverMessage
        ? mutation.error.serverMessage
        : "We couldn't save the venue. Please try again."
    : null;

  return (
    <>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-lg",
          "max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[92dvh] max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none",
        )}
      >
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle className="font-heading text-xl tracking-tight">
            {editing ? "Edit venue" : "New venue"}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? "Update how this venue appears on the Hub."
              : "Venues are where desks do their work. Pick the desk that owns it — it can't be changed later."}
          </DialogDescription>
        </DialogHeader>

        <form
          id="venue-form"
          noValidate
          onSubmit={onSubmit}
          aria-busy={mutation.isPending}
          className="overflow-y-auto overscroll-contain px-6 pt-1 pb-6"
        >
          <FieldGroup className="gap-6">
            <Field data-invalid={!!errors.name}>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="venue-name">Name</FieldLabel>
                {name.length > NAME_MAX - 40 ? (
                  <span
                    className={cn(
                      "text-xs tabular-nums",
                      name.length > NAME_MAX ? "text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {name.length}/{NAME_MAX}
                  </span>
                ) : null}
              </div>
              <Input
                id="venue-name"
                autoFocus
                autoComplete="off"
                placeholder="e.g. Amriteswari Hall"
                aria-invalid={!!errors.name}
                className="h-11 rounded-xl bg-surface text-base md:text-sm"
                {...form.register("name", { onChange: () => mutation.reset() })}
              />
              <FieldError errors={[errors.name]} />
            </Field>

            {editing ? (
              <Field>
                <FieldTitle>Owned by</FieldTitle>
                <OwnerRow kind={form.getValues("kind")} />
              </Field>
            ) : (
              <Controller
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <FieldSet>
                    <FieldLegend variant="label">Owned by</FieldLegend>
                    <RadioGroup
                      value={field.value}
                      onValueChange={(value) => field.onChange(value as VenueOrg)}
                      className="grid gap-2 sm:grid-cols-2"
                    >
                      {VENUE_ORGS.map((kind) => (
                        <FieldLabel
                          key={kind}
                          htmlFor={`venue-kind-${kind}`}
                          className="rounded-xl sm:last:odd:col-span-2"
                        >
                          <Field orientation="horizontal" className="items-center gap-3">
                            <VenueKindTile kind={kind} size="sm" />
                            <FieldContent className="min-w-0">
                              <FieldTitle>{VENUE_KIND[kind].label}</FieldTitle>
                              <FieldDescription className="text-xs leading-snug">
                                {VENUE_KIND[kind].blurb}
                              </FieldDescription>
                            </FieldContent>
                            <RadioGroupItem value={kind} id={`venue-kind-${kind}`} />
                          </Field>
                        </FieldLabel>
                      ))}
                    </RadioGroup>
                  </FieldSet>
                )}
              />
            )}

            <Field data-invalid={!!errors.description}>
              <FieldLabel htmlFor="venue-description">
                Description <span className="font-normal text-muted-foreground">(optional)</span>
              </FieldLabel>
              <Textarea
                id="venue-description"
                rows={3}
                placeholder="What happens here, capacity, landmarks…"
                aria-invalid={!!errors.description}
                className="min-h-24 rounded-xl bg-surface text-base md:text-sm"
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    onSubmit();
                  }
                }}
                {...form.register("description", { onChange: () => mutation.reset() })}
              />
              <FieldError errors={[errors.description]} />
            </Field>

            <Controller
              control={form.control}
              name="isHidden"
              render={({ field }) => (
                <Field orientation="horizontal" className="items-start rounded-xl border p-3">
                  <FieldContent>
                    <FieldLabel htmlFor="venue-hidden">Hide from desk members</FieldLabel>
                    <FieldDescription className="text-xs">
                      Hidden venues only show up for admins, under “Show hidden”.
                    </FieldDescription>
                  </FieldContent>
                  <Switch
                    id="venue-hidden"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </Field>
              )}
            />

            <FormAlert message={errorMessage} attempt={attempt} />
          </FieldGroup>
        </form>

        <DialogFooter className="m-0 gap-2 border-t bg-muted/40 px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="h-11 rounded-full px-5"
            onClick={requestClose}
            disabled={mutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="venue-form"
            size="lg"
            className="h-11 rounded-full px-6"
            disabled={mutation.isPending}
          >
            {mutation.isPending ? <Spinner data-icon="inline-start" /> : null}
            {mutation.isPending
              ? editing
                ? "Saving…"
                : "Creating…"
              : editing
                ? "Save changes"
                : "Create venue"}
          </Button>
        </DialogFooter>
      </DialogContent>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard changes?</AlertDialogTitle>
            <AlertDialogDescription>
              {editing
                ? "Your edits to this venue won't be saved."
                : "This venue won't be created."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onDone}>
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function OwnerRow({ kind }: { kind: VenueOrg }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed p-3">
      <VenueKindTile kind={kind} size="sm" />
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-medium">{VENUE_KIND[kind].label}</span>
        <span className="text-xs text-muted-foreground">The owning desk can't be changed.</span>
      </div>
    </div>
  );
}
