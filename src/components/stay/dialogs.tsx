import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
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
import {
  useAllotGuest,
  useCreatePool,
  useCreateRoom,
  useRequestStay,
  useUpdatePool,
  useUpdateRoom,
} from "@/lib/stay/queries";
import { roomTypeLabel } from "@/lib/stay/sections";
import {
  defaultStayWindow,
  type Pool,
  ROOM_TYPES,
  type Room,
  type RoomType,
} from "@/lib/stay/types";
import { cn } from "cn";

function toLocalDateTimeValue(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalDateTimeValue(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function CreatePoolDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <PoolForm pool={null} /> : null}
    </FormDialog>
  );
}

export function PoolFormDialog({
  open,
  onOpenChange,
  pool,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pool: Pool | null;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <PoolForm pool={pool} /> : null}
    </FormDialog>
  );
}

function PoolForm({ pool }: { pool: Pool | null }) {
  const { done } = useFormDialog();
  const create = useCreatePool();
  const update = useUpdatePool(pool?.id ?? "");
  const mutation = pool ? update : create;
  const [attempt, setAttempt] = useState(0);
  const schema = z.object({
    name: z.string().trim().min(1, "Name the hostel or guest house.").max(200),
    location: z.string().trim().min(1, "Add a short location.").max(200),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: pool?.name ?? "",
      location: pool?.location ?? "",
    },
  });

  return (
    <FormDialogBody
      title={pool ? "Edit pool" : "New stay pool"}
      description={
        pool ? "Update the name or location." : "A hostel or guest house — add rooms next."
      }
      onSubmit={form.handleSubmit((values) => {
        mutation.mutate(values, {
          onError: () => setAttempt((n) => n + 1),
          onSuccess: () => {
            toast.success(pool ? "Pool updated" : "Pool added");
            done();
          },
        });
      })}
      dirty={form.formState.isDirty}
      pending={mutation.isPending}
      submitLabel={pool ? "Save" : "Create"}
      pendingLabel={pool ? "Saving…" : "Creating…"}
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(
            mutation.error,
            pool
              ? "You don't have permission to edit pools."
              : "You don't have permission to add pools.",
            pool ? "Couldn't save the pool." : "Couldn't create the pool.",
          )}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Name</FieldLabel>
              <Input {...field} placeholder="North Residency" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="location"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Location</FieldLabel>
              <Input {...field} placeholder="North campus · Gate 2" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

export function RequestStayDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <RequestStayForm /> : null}
    </FormDialog>
  );
}

function RequestStayForm() {
  const { done } = useFormDialog();
  const request = useRequestStay();
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<"intent" | "dates">("intent");
  const window = defaultStayWindow();
  const schema = z.object({
    checkIn: z.string().min(1, "Pick a check-in."),
    checkOut: z.string().min(1, "Pick a check-out."),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      checkIn: toLocalDateTimeValue(window.checkInAt),
      checkOut: toLocalDateTimeValue(window.checkOutAt),
    },
  });

  return (
    <FormDialogBody
      title={step === "intent" ? "Need a room?" : "Stay dates"}
      description={
        step === "intent"
          ? "Step 1 of 2 — tell the desk you need accommodation."
          : "Step 2 of 2 — the desk will allot a room for these nights."
      }
      onSubmit={form.handleSubmit((values) => {
        if (step === "intent") {
          setStep("dates");
          return;
        }
        const checkInAt = fromLocalDateTimeValue(values.checkIn);
        const checkOutAt = fromLocalDateTimeValue(values.checkOut);
        if (!checkInAt || !checkOutAt) {
          form.setError("checkIn", { message: "Use a valid date and time." });
          return;
        }
        if (new Date(checkOutAt) <= new Date(checkInAt)) {
          form.setError("checkOut", { message: "Check-out must be after check-in." });
          return;
        }
        request.mutate(
          { checkInAt, checkOutAt },
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: () => {
              toast.success("Stay requested");
              done();
            },
          },
        );
      })}
      dirty={step === "intent" || form.formState.isDirty}
      pending={request.isPending}
      submitLabel={step === "intent" ? "Continue" : "Request stay"}
      pendingLabel="Sending…"
      onBack={step === "dates" ? () => setStep("intent") : undefined}
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(
            request.error,
            "You can't request a stay right now.",
            "Couldn't send the request.",
          )}
          attempt={attempt}
        />
        {step === "intent" ? (
          <p className="rounded-2xl border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            Tell the desk when you need a room. They’ll assign you once your request is in.
          </p>
        ) : (
          <>
            <Controller
              control={form.control}
              name="checkIn"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel>Check-in</FieldLabel>
                  <Input {...field} type="datetime-local" />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="checkOut"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel>Check-out</FieldLabel>
                  <Input {...field} type="datetime-local" />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </>
        )}
      </FieldGroup>
    </FormDialogBody>
  );
}

export function RoomFormDialog({
  open,
  onOpenChange,
  poolId,
  room,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  poolId: string;
  room?: Room | null;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <RoomForm poolId={poolId} room={room ?? null} /> : null}
    </FormDialog>
  );
}

function RoomForm({ poolId, room }: { poolId: string; room: Room | null }) {
  const { done } = useFormDialog();
  const create = useCreateRoom(poolId);
  const update = useUpdateRoom(poolId, room?.id ?? "");
  const mutation = room ? update : create;
  const [attempt, setAttempt] = useState(0);
  const schema = z.object({
    number: z.string().trim().min(1, "Add a room number.").max(40),
    floor: z.string().trim().min(1, "Add a floor.").max(40),
    roomType: z.enum(ROOM_TYPES),
    capacity: z.number().int().min(1, "At least one person.").max(40),
    notes: z.string().max(2000),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      number: room?.number ?? "",
      floor: room?.floor ?? "",
      roomType: room?.room_type ?? "TWIN",
      capacity: room?.capacity ?? 2,
      notes: room?.notes ?? "",
    },
  });

  return (
    <FormDialogBody
      title={room ? "Edit room" : "Add room"}
      description="People is how many guests this room can hold."
      onSubmit={form.handleSubmit((values) => {
        mutation.mutate(
          {
            number: values.number,
            floor: values.floor,
            roomType: values.roomType,
            capacity: values.capacity,
            notes: values.notes.trim() || null,
          },
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: () => {
              toast.success(room ? "Room updated" : "Room added");
              done();
            },
          },
        );
      })}
      dirty={form.formState.isDirty}
      pending={mutation.isPending}
      submitLabel={room ? "Save" : "Add room"}
      pendingLabel={room ? "Saving…" : "Adding…"}
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(
            mutation.error,
            "You don't have permission to edit rooms.",
            "Couldn't save the room.",
          )}
          attempt={attempt}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="number"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid || undefined}>
                <FieldLabel>Number</FieldLabel>
                <Input {...field} placeholder="N-101" />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="floor"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid || undefined}>
                <FieldLabel>Floor</FieldLabel>
                <Input {...field} placeholder="Ground" />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        </div>
        <Controller
          control={form.control}
          name="roomType"
          render={({ field }) => (
            <Field>
              <FieldLabel>Type</FieldLabel>
              <div className="flex flex-wrap gap-1.5">
                {ROOM_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => field.onChange(type)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs transition-colors",
                      field.value === type
                        ? "border-foreground bg-foreground text-background"
                        : "text-muted-foreground hover:border-foreground/30",
                    )}
                  >
                    {roomTypeLabel(type as RoomType)}
                  </button>
                ))}
              </div>
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="capacity"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>People</FieldLabel>
              <Input
                name={field.name}
                ref={field.ref}
                onBlur={field.onBlur}
                value={field.value}
                onChange={(e) => field.onChange(Number(e.target.value) || 0)}
                type="number"
                min={1}
                max={40}
                inputMode="numeric"
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="notes"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Notes (optional)</FieldLabel>
              <Textarea {...field} rows={2} placeholder="Quiet wing, AC…" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}

export function AssignGuestDialog({
  open,
  onOpenChange,
  poolId,
  roomId,
  onProvisioned,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  poolId: string;
  roomId: string;
  onProvisioned?: (guestName: string, password: string) => void;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <AssignGuestForm
          poolId={poolId}
          roomId={roomId}
          onProvisioned={onProvisioned}
        />
      ) : null}
    </FormDialog>
  );
}

function AssignGuestForm({
  poolId,
  roomId,
  onProvisioned,
}: {
  poolId: string;
  roomId: string;
  onProvisioned?: (guestName: string, password: string) => void;
}) {
  const { done } = useFormDialog();
  const allot = useAllotGuest(poolId, roomId);
  const [attempt, setAttempt] = useState(0);
  const window = defaultStayWindow();
  const schema = z.object({
    guestName: z.string().trim().min(1, "Add the guest's name.").max(200),
    guestEmail: z.string().trim().email("Use a valid email.").max(320),
    notes: z.string().max(2000),
    checkIn: z.string().min(1),
    checkOut: z.string().min(1),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      guestName: "",
      guestEmail: "",
      notes: "",
      checkIn: toLocalDateTimeValue(window.checkInAt),
      checkOut: toLocalDateTimeValue(window.checkOutAt),
    },
  });

  return (
    <FormDialogBody
      title="Assign guest"
      description="Fills an open spot in this room. New guests get a temporary password to sign in."
      onSubmit={form.handleSubmit((values) => {
        const checkInAt = fromLocalDateTimeValue(values.checkIn);
        const checkOutAt = fromLocalDateTimeValue(values.checkOut);
        if (!checkInAt || !checkOutAt) {
          form.setError("checkIn", { message: "Use a valid date and time." });
          return;
        }
        if (new Date(checkOutAt) <= new Date(checkInAt)) {
          form.setError("checkOut", { message: "Check-out must be after check-in." });
          return;
        }
        allot.mutate(
          {
            guestName: values.guestName,
            guestEmail: values.guestEmail,
            notes: values.notes.trim() || null,
            checkInAt,
            checkOutAt,
          },
          {
            onError: () => setAttempt((n) => n + 1),
            onSuccess: (allotment) => {
              toast.success("Guest assigned");
              done();
              if (allotment.provisional_password) {
                onProvisioned?.(allotment.guest_name, allotment.provisional_password);
              }
            },
          },
        );
      })}
      dirty={form.formState.isDirty}
      pending={allot.isPending}
      submitLabel="Assign"
      pendingLabel="Assigning…"
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(
            allot.error,
            "You don't have permission to assign guests.",
            "Couldn't assign the guest.",
          )}
          attempt={attempt}
        />
        <Controller
          control={form.control}
          name="guestName"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Name</FieldLabel>
              <Input {...field} placeholder="Ananya Rao" autoComplete="name" />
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
              <Input {...field} type="email" placeholder="ananya@example.com" autoComplete="email" />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="checkIn"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid || undefined}>
                <FieldLabel>Check-in</FieldLabel>
                <Input {...field} type="datetime-local" />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="checkOut"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid || undefined}>
                <FieldLabel>Check-out</FieldLabel>
                <Input {...field} type="datetime-local" />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        </div>
        <Controller
          control={form.control}
          name="notes"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Notes (optional)</FieldLabel>
              <Textarea {...field} rows={2} />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FormDialogBody>
  );
}
