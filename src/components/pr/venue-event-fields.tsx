import {
  Controller,
  useWatch,
  type Control,
  type FieldPath,
  type FieldValues,
  type UseFormSetValue,
} from "react-hook-form";
import { Field, FieldLabel } from "@/components/ui/field";
import { useSession } from "@/lib/auth/session";
import { useVenueEvents } from "@/lib/events/queries";
import { useVenues } from "@/lib/venues/queries";
import { cn } from "cn";

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

type LinkFields = {
  venueId: string;
  eventId: string;
};

/**
 * Venue → event cascade for posters / spends. Empty string = not linked.
 * Prefill via form defaultValues from hub deep-links.
 */
export function VenueEventFields<T extends FieldValues & LinkFields>({
  control,
  setValue,
  lockedHint,
}: {
  control: Control<T>;
  setValue: UseFormSetValue<T>;
  /** When opened from a hub door, explain the prefilled link. */
  lockedHint?: string | null;
}) {
  const user = useSession();
  const { venues, isPending: venuesPending } = useVenues(user!, false);
  const venueId = useWatch({ control, name: "venueId" as FieldPath<T> }) as string;
  const { data: events = [], isPending: eventsPending } = useVenueEvents(venueId, !!venueId);

  if (!user) return null;

  return (
    <div className="flex flex-col gap-3">
      <Controller
        control={control}
        name={"venueId" as FieldPath<T>}
        render={({ field }) => (
          <Field>
            <FieldLabel>Venue</FieldLabel>
            <select
              className={cn(selectClass)}
              value={field.value ?? ""}
              disabled={venuesPending}
              onChange={(e) => {
                field.onChange(e.target.value);
                setValue("eventId" as FieldPath<T>, "" as T[FieldPath<T>], { shouldDirty: true });
              }}
            >
              <option value="">Not linked to a venue</option>
              {venues.map((venue) => (
                <option key={venue.id} value={venue.id}>
                  {venue.name}
                </option>
              ))}
            </select>
            {lockedHint ? (
              <p className="mt-1 text-xs text-muted-foreground">{lockedHint}</p>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">
                Optional — ties this to a place in Hub.
              </p>
            )}
          </Field>
        )}
      />
      <Controller
        control={control}
        name={"eventId" as FieldPath<T>}
        render={({ field }) => (
          <Field>
            <FieldLabel>Event</FieldLabel>
            <select
              className={cn(selectClass)}
              value={venueId ? (field.value ?? "") : ""}
              disabled={!venueId || eventsPending}
              onChange={(e) => field.onChange(e.target.value)}
            >
              <option value="">
                {!venueId
                  ? "Pick a venue first"
                  : eventsPending
                    ? "Loading events…"
                    : "Whole venue (no specific event)"}
              </option>
              {venueId
                ? events.map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.name}
                    </option>
                  ))
                : null}
            </select>
          </Field>
        )}
      />
    </div>
  );
}
