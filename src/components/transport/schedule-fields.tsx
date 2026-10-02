import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CAMPUS_LOCATIONS,
  type CampusLocation,
  type LegLocation,
  OFF_CAMPUS_LOCATIONS,
} from "@/lib/transport/types";
import { campusLabel, locationLabel } from "@/lib/transport/sections";
import { cn } from "cn";

const GUEST_LOCATIONS = OFF_CAMPUS_LOCATIONS;

const LOCATION_HINT: Record<LegLocation, string> = {
  AIRPORT: "Flight arrival or departure",
  RAILWAY_STATION: "Train station",
  GOOGLE_MAPS_URL: "Paste a custom pin",
  AB3_FRONT_DESK: "Academic Block 3",
  AB2_FRONT_DESK: "Academic Block 2",
};

const CAMPUS_HINT: Record<CampusLocation, string> = {
  COLLEGE: "Main campus gate",
  AB3_FRONT_DESK: "Academic Block 3",
  AB2_FRONT_DESK: "Academic Block 2",
};

function ChoiceCard({
  selected,
  title,
  hint,
  onSelect,
}: {
  selected: boolean;
  title: string;
  hint?: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex min-h-14 flex-col items-start gap-0.5 rounded-2xl border px-3.5 py-3 text-left transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected
          ? "border-primary bg-primary/10 text-foreground shadow-[inset_0_0_0_1px] shadow-primary"
          : "border-border bg-background hover:bg-muted/60",
      )}
    >
      <span className="text-sm font-medium leading-tight">{title}</span>
      {hint ? (
        <span
          className={cn(
            "text-xs leading-snug",
            selected ? "text-foreground/70" : "text-muted-foreground",
          )}
        >
          {hint}
        </span>
      ) : null}
    </button>
  );
}

export function LocationChips<T extends FieldValues>({
  control,
  name,
  label,
  deskCampus = false,
}: {
  control: Control<T>;
  name: Path<T>;
  label: string;
  /** When true, include AB3/AB2 as off-campus location options (desk). */
  deskCampus?: boolean;
}) {
  const options: LegLocation[] = deskCampus
    ? [...GUEST_LOCATIONS, "AB3_FRONT_DESK", "AB2_FRONT_DESK"]
    : [...GUEST_LOCATIONS];

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid || undefined}>
          <FieldLabel>{label}</FieldLabel>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {options.map((option) => (
              <ChoiceCard
                key={option}
                selected={field.value === option}
                title={locationLabel(option)}
                hint={LOCATION_HINT[option]}
                onSelect={() => field.onChange(option)}
              />
            ))}
          </div>
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}

export function CampusChips<T extends FieldValues>({
  control,
  name,
  label,
}: {
  control: Control<T>;
  name: Path<T>;
  label: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid || undefined}>
          <FieldLabel>{label}</FieldLabel>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {CAMPUS_LOCATIONS.map((option: CampusLocation) => (
              <ChoiceCard
                key={option}
                selected={field.value === option}
                title={campusLabel(option)}
                hint={CAMPUS_HINT[option]}
                onSelect={() => field.onChange(option)}
              />
            ))}
          </div>
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}

export function TripTypeCards({
  value,
  onChange,
  error,
}: {
  value: "pickup" | "drop" | "both" | null;
  onChange: (next: "pickup" | "drop" | "both") => void;
  error?: string;
}) {
  const options = [
    {
      id: "pickup" as const,
      title: "Pickup",
      hint: "Airport or station → campus",
    },
    {
      id: "drop" as const,
      title: "Drop",
      hint: "Campus → airport or station",
    },
    {
      id: "both" as const,
      title: "Round trip",
      hint: "Pickup and drop",
    },
  ];

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel>What do you need?</FieldLabel>
      <div className="grid grid-cols-1 gap-2">
        {options.map((option) => (
          <ChoiceCard
            key={option.id}
            selected={value === option.id}
            title={option.title}
            hint={option.hint}
            onSelect={() => onChange(option.id)}
          />
        ))}
      </div>
      {error ? <FieldError errors={[{ message: error }]} /> : null}
    </Field>
  );
}

export function DateTimeFields<T extends FieldValues>({
  control,
  dateName,
  timeName,
  onChip,
}: {
  control: Control<T>;
  dateName: Path<T>;
  timeName: Path<T>;
  onChip?: (kind: "plus1h" | "plus2h" | "tomorrow10") => void;
}) {
  return (
    <FieldGroup className="gap-3">
      {onChip ? (
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["plus1h", "+1 hour"],
              ["plus2h", "+2 hours"],
              ["tomorrow10", "Tomorrow 10:00"],
            ] as const
          ).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              onClick={() => onChip(kind)}
              className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted"
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Controller
          control={control}
          name={dateName}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <Label htmlFor={field.name}>Date</Label>
              <Input id={field.name} type="date" className="h-11" {...field} />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={control}
          name={timeName}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <Label htmlFor={field.name}>Time</Label>
              <Input id={field.name} type="time" className="h-11" {...field} />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </div>
    </FieldGroup>
  );
}

export function MapsUrlField<T extends FieldValues>({
  control,
  name,
  visible,
}: {
  control: Control<T>;
  name: Path<T>;
  visible: boolean;
}) {
  if (!visible) return null;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid || undefined}>
          <FieldLabel>Google Maps link</FieldLabel>
          <Input
            {...field}
            type="url"
            inputMode="url"
            className="h-11"
            placeholder="https://maps.google.com/…"
            autoComplete="off"
          />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}
