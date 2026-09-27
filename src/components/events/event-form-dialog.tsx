import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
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
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useCreateEvent, useUpdateEvent } from "@/lib/events/queries";
import { fromLocalInputs, toLocalInputs } from "@/lib/events/timing";
import type { ConveneEvent } from "@/lib/events/types";

const schema = z
  .object({
    name: z.string().trim().min(1, "Give the event a name."),
    description: z.string().max(4000, "Keep the description under 4,000 characters."),
    date: z.string().min(1, "Pick a date."),
    startTime: z.string().min(1, "Pick a start time."),
    endTime: z.string().min(1, "Pick an end time."),
    multiDay: z.boolean(),
    endDate: z.string(),
  })
  .superRefine((values, ctx) => {
    const start = fromLocalInputs(values.date, values.startTime);
    const end = fromLocalInputs(values.multiDay ? values.endDate : values.date, values.endTime);
    if (values.multiDay && !values.endDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "Pick the end date." });
      return;
    }
    if (start && end && end <= start) {
      ctx.addIssue({
        code: "custom",
        path: [values.multiDay ? "endDate" : "endTime"],
        message: values.multiDay
          ? "It has to end after it starts."
          : "End time must be after the start.",
      });
    }
  });

type Values = z.infer<typeof schema>;

function defaults(event?: ConveneEvent): Values {
  if (event) {
    const start = toLocalInputs(event.start_at);
    const end = toLocalInputs(event.end_at);
    return {
      name: event.name,
      description: event.description,
      date: start.date,
      startTime: start.time,
      endTime: end.time,
      multiDay: start.date !== end.date,
      endDate: end.date,
    };
  }
  const next = new Date();
  next.setDate(next.getDate() + 1);
  next.setHours(10, 0, 0, 0);
  const start = toLocalInputs(next.toISOString());
  return {
    name: "",
    description: "",
    date: start.date,
    startTime: "10:00",
    endTime: "11:00",
    multiDay: false,
    endDate: start.date,
  };
}

export function EventFormDialog({
  open,
  onOpenChange,
  venueId,
  venueName,
  event,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  venueId: string;
  venueName: string;
  /** Omit to create. */
  event?: ConveneEvent;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <EventForm venueId={venueId} venueName={venueName} event={event} /> : null}
    </FormDialog>
  );
}

function EventForm({
  venueId,
  venueName,
  event,
}: {
  venueId: string;
  venueName: string;
  event?: ConveneEvent;
}) {
  const editing = !!event;
  const { done } = useFormDialog();
  const navigate = useNavigate();
  const create = useCreateEvent();
  const update = useUpdateEvent(event ?? ({ id: "", venue_id: venueId } as ConveneEvent));
  const mutation = editing ? update : create;
  const [attempt, setAttempt] = useState(0);
  const [openedAt] = useState(Date.now);
  const onError = () => setAttempt((n) => n + 1);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: defaults(event),
    reValidateMode: "onChange",
  });
  const { errors, isDirty } = form.formState;
  const [date, startTime, multiDay] = useWatch({
    control: form.control,
    name: ["date", "startTime", "multiDay"],
  });
  const startsAt = fromLocalInputs(date, startTime);
  const inPast = !editing && !!startsAt && startsAt.getTime() < openedAt;

  const onSubmit = form.handleSubmit((values) => {
    const start = fromLocalInputs(values.date, values.startTime);
    const end = fromLocalInputs(values.multiDay ? values.endDate : values.date, values.endTime);
    if (!start || !end) return;
    const draft = {
      name: values.name,
      description: values.description,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
    };
    if (editing) {
      update.mutate(draft, {
        onError,
        onSuccess: () => {
          toast.success("Event updated");
          done();
        },
      });
    } else {
      create.mutate(
        { ...draft, venueId },
        {
          onError,
          onSuccess: (created) => {
            toast.success(`${created.name} scheduled`);
            done();
            navigate({
              to: "/hub/venues/$venueId/events/$eventId",
              params: { venueId, eventId: created.id },
            });
          },
        },
      );
    }
  });

  const inputClass = "h-11 rounded-xl bg-surface text-base md:text-sm";

  return (
    <FormDialogBody
      title={editing ? "Edit event" : "New event"}
      description={editing ? `At ${venueName}` : `Schedule an event at ${venueName}.`}
      onSubmit={onSubmit}
      dirty={isDirty}
      pending={mutation.isPending}
      submitLabel={editing ? "Save changes" : "Schedule event"}
      pendingLabel={editing ? "Saving…" : "Scheduling…"}
      discardDescription={editing ? "Your edits won't be saved." : "This event won't be scheduled."}
    >
      <FieldGroup className="gap-6">
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="event-name">Name</FieldLabel>
          <Input
            id="event-name"
            autoFocus
            autoComplete="off"
            placeholder="e.g. Opening Keynote"
            aria-invalid={!!errors.name}
            className={inputClass}
            {...form.register("name", { onChange: () => mutation.reset() })}
          />
          <FieldError errors={[errors.name]} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr_1fr]">
          <Field data-invalid={!!errors.date}>
            <FieldLabel htmlFor="event-date">{multiDay ? "Starts on" : "Date"}</FieldLabel>
            <Input
              id="event-date"
              type="date"
              aria-invalid={!!errors.date}
              className={inputClass}
              {...form.register("date")}
            />
            <FieldError errors={[errors.date]} />
          </Field>
          <Field data-invalid={!!errors.startTime}>
            <FieldLabel htmlFor="event-start">Starts</FieldLabel>
            <Input
              id="event-start"
              type="time"
              step={300}
              aria-invalid={!!errors.startTime}
              className={inputClass}
              {...form.register("startTime")}
            />
            <FieldError errors={[errors.startTime]} />
          </Field>
          <Field data-invalid={!!errors.endTime}>
            <FieldLabel htmlFor="event-end">Ends</FieldLabel>
            <Input
              id="event-end"
              type="time"
              step={300}
              aria-invalid={!!errors.endTime}
              className={inputClass}
              {...form.register("endTime")}
            />
          </Field>
        </div>
        {errors.endTime ? <FieldError className="-mt-4" errors={[errors.endTime]} /> : null}
        {inPast ? (
          <p className="-mt-4 text-sm text-muted-foreground" aria-live="polite">
            Heads up — that time has already passed.
          </p>
        ) : null}

        <Controller
          control={form.control}
          name="multiDay"
          render={({ field }) => (
            <Field orientation="horizontal" className="items-center">
              <FieldContent>
                <FieldLabel htmlFor="event-multiday" className="font-normal">
                  Ends on a different day
                </FieldLabel>
              </FieldContent>
              <Switch
                id="event-multiday"
                checked={field.value}
                onCheckedChange={(checked) => {
                  field.onChange(checked);
                  if (checked && !form.getValues("endDate")) form.setValue("endDate", date);
                }}
              />
            </Field>
          )}
        />

        {multiDay ? (
          <Field data-invalid={!!errors.endDate} className="-mt-2 sm:max-w-[calc(58%)]">
            <FieldLabel htmlFor="event-end-date">Ends on</FieldLabel>
            <Input
              id="event-end-date"
              type="date"
              min={date}
              aria-invalid={!!errors.endDate}
              className={inputClass}
              {...form.register("endDate")}
            />
            <FieldError errors={[errors.endDate]} />
          </Field>
        ) : null}

        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="event-description">
            Description <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <Textarea
            id="event-description"
            rows={3}
            placeholder="What it's about, who it's for, anything the gate should know…"
            className="min-h-24 rounded-xl bg-surface text-base md:text-sm"
            aria-invalid={!!errors.description}
            {...form.register("description", { onChange: () => mutation.reset() })}
          />
          <FieldDescription className="text-xs">
            Times are in your local time zone.
          </FieldDescription>
          <FieldError errors={[errors.description]} />
        </Field>

        <FormAlert
          message={saveErrorMessage(
            mutation.error,
            "Only hall admins can schedule or edit events.",
            "We couldn't save the event. Please try again.",
          )}
          attempt={attempt}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}
