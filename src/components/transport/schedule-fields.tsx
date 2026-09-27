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
          <div className="flex flex-wrap gap-2">
            {options.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => field.onChange(option)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm transition-colors",
                  field.value === option
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted",
                )}
              >
                {locationLabel(option)}
              </button>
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
          <div className="flex flex-wrap gap-2">
            {CAMPUS_LOCATIONS.map((option: CampusLocation) => (
              <button
                key={option}
                type="button"
                onClick={() => field.onChange(option)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm transition-colors",
                  field.value === option
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted",
                )}
              >
                {campusLabel(option)}
              </button>
            ))}
          </div>
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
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
              className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:bg-muted"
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
              <Input id={field.name} type="date" {...field} />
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
              <Input id={field.name} type="time" {...field} />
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
            placeholder="https://maps.google.com/…"
            autoComplete="off"
          />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}
