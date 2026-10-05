import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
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
  useMoveRoom,
  useRequestStay,
  useUpdatePool,
  useUpdateRoom,
} from "@/lib/stay/queries";
import { poolDisplayName, roomGenderLabel, roomTypeLabel } from "@/lib/stay/sections";
import {
  defaultStayWindow,
  type Pool,
  ROOM_GENDERS,
  ROOM_TYPES,
  type Room,
  type RoomGender,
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
  pools,
  room,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Fixed pool when editing or adding from a pool page. */
  poolId?: string;
  /** When adding from Stay home, pass pools so the form can pick one. */
  pools?: Pool[];
  room?: Room | null;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <RoomForm
          poolId={poolId ?? room?.pool_id ?? ""}
          pools={pools}
          room={room ?? null}
        />
      ) : null}
    </FormDialog>
  );
}

function ChipToggle({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs transition-colors",
        active
          ? "border-foreground bg-foreground text-background"
          : "text-muted-foreground hover:border-foreground/30",
      )}
    >
      {children}
    </button>
  );
}

function RoomForm({
  poolId: initialPoolId,
  pools,
  room,
}: {
  poolId: string;
  pools?: Pool[];
  room: Room | null;
}) {
  const { done } = useFormDialog();
  const poolChoices = pools ?? [];
  const [selectedPoolId, setSelectedPoolId] = useState(
    () =>
      initialPoolId ||
      (poolChoices.length === 1 ? poolChoices[0]!.id : "") ||
      "",
  );
  const poolId = room ? initialPoolId || room.pool_id : selectedPoolId;
  const create = useCreateRoom(poolId);
  const update = useUpdateRoom(poolId, room?.id ?? "");
  const mutation = room ? update : create;
  const [attempt, setAttempt] = useState(0);
  const schema = z.object({
    number: z.string().trim().min(1, "Add a room number.").max(40),
    floor: z.string().trim().min(1, "Add a floor.").max(40),
    roomType: z.enum(ROOM_TYPES),
    capacity: z.number().int().min(1, "At least one person.").max(40),
    gender: z.enum(ROOM_GENDERS),
    ac: z.boolean(),
    attachedBathroom: z.boolean(),
    notes: z.string().max(2000),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      number: room?.number ?? "",
      floor: room?.floor ?? "",
      roomType: room?.room_type ?? "TWIN",
      capacity: room?.capacity ?? 2,
      gender: room?.gender ?? "MALE",
      ac: room?.ac ?? false,
      attachedBathroom: room?.attached_bathroom ?? true,
      notes: room?.notes ?? "",
    },
  });

  return (
    <FormDialogBody
      title={room ? "Edit room" : "Add room"}
      description="Gender, cooling, and bathroom are required so rooms can be booked correctly."
      onSubmit={form.handleSubmit((values) => {
        if (!poolId) {
          setAttempt((n) => n + 1);
          return;
        }
        mutation.mutate(
          {
            number: values.number,
            floor: values.floor,
            roomType: values.roomType,
            capacity: values.capacity,
            gender: values.gender,
            ac: values.ac,
            attachedBathroom: values.attachedBathroom,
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
      dirty={
        form.formState.isDirty ||
        (!room &&
          !!selectedPoolId &&
          selectedPoolId !==
            (initialPoolId || (poolChoices.length === 1 ? poolChoices[0]!.id : "")))
      }
      pending={mutation.isPending}
      submitLabel={room ? "Save" : "Add room"}
      pendingLabel={room ? "Saving…" : "Adding…"}
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={
            !poolId && attempt > 0
              ? "Choose which pool this room belongs to."
              : saveErrorMessage(
                  mutation.error,
                  "You don't have permission to edit rooms.",
                  "Couldn't save the room.",
                )
          }
          attempt={attempt}
        />
        {!room && poolChoices.length > 1 ? (
          <Field data-invalid={!poolId && attempt > 0 ? true : undefined}>
            <FieldLabel>Pool</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              {poolChoices.map((pool) => (
                <ChipToggle
                  key={pool.id}
                  active={selectedPoolId === pool.id}
                  onClick={() => setSelectedPoolId(pool.id)}
                >
                  {pool.name}
                </ChipToggle>
              ))}
            </div>
            {!poolId && attempt > 0 ? (
              <FieldError errors={[{ message: "Pick a pool." }]} />
            ) : null}
          </Field>
        ) : null}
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
                  <ChipToggle
                    key={type}
                    active={field.value === type}
                    onClick={() => field.onChange(type)}
                  >
                    {roomTypeLabel(type as RoomType)}
                  </ChipToggle>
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
              <p className="text-xs text-muted-foreground">
                More than one person counts as shared for booking.
              </p>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="gender"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Gender</FieldLabel>
              <div className="flex flex-wrap gap-1.5">
                {ROOM_GENDERS.map((gender) => (
                  <ChipToggle
                    key={gender}
                    active={field.value === gender}
                    onClick={() => field.onChange(gender)}
                  >
                    {roomGenderLabel(gender as RoomGender)}
                  </ChipToggle>
                ))}
              </div>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="ac"
            render={({ field }) => (
              <Field>
                <FieldLabel>Cooling</FieldLabel>
                <div className="flex flex-wrap gap-1.5">
                  <ChipToggle active={field.value} onClick={() => field.onChange(true)}>
                    AC
                  </ChipToggle>
                  <ChipToggle active={!field.value} onClick={() => field.onChange(false)}>
                    Non-AC
                  </ChipToggle>
                </div>
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="attachedBathroom"
            render={({ field }) => (
              <Field>
                <FieldLabel>Bathroom</FieldLabel>
                <div className="flex flex-wrap gap-1.5">
                  <ChipToggle active={field.value} onClick={() => field.onChange(true)}>
                    Attached
                  </ChipToggle>
                  <ChipToggle active={!field.value} onClick={() => field.onChange(false)}>
                    Shared
                  </ChipToggle>
                </div>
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
              <Textarea {...field} rows={2} placeholder="Quiet wing…" />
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
      description="Reserves one spot for these check-in and check-out times. Open spots are night-aware — sequential stays can share a room after checkout."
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

export function MoveRoomDialog({
  open,
  onOpenChange,
  sourcePoolId,
  room,
  pools,
  onMoved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourcePoolId: string;
  room: Room | null;
  pools: Pool[];
  onMoved?: (destPoolId: string, room: Room) => void;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open && room ? (
        <MoveRoomForm
          sourcePoolId={sourcePoolId}
          room={room}
          pools={pools}
          onMoved={onMoved}
        />
      ) : null}
    </FormDialog>
  );
}

function MoveRoomForm({
  sourcePoolId,
  room,
  pools,
  onMoved,
}: {
  sourcePoolId: string;
  room: Room;
  pools: Pool[];
  onMoved?: (destPoolId: string, room: Room) => void;
}) {
  const { done } = useFormDialog();
  const move = useMoveRoom(sourcePoolId, room.id);
  const [attempt, setAttempt] = useState(0);
  const destinations = pools.filter((p) => p.id !== sourcePoolId);
  const [destPoolId, setDestPoolId] = useState(
    () => (destinations.length === 1 ? destinations[0]!.id : ""),
  );

  return (
    <FormDialogBody
      title={`Move room ${room.number}?`}
      description="Moves the room to another pool. Guests stay on this room — allotments are not changed."
      onSubmit={(event) => {
        event.preventDefault();
        if (!destPoolId) {
          setAttempt((n) => n + 1);
          return;
        }
        move.mutate(destPoolId, {
          onError: () => setAttempt((n) => n + 1),
          onSuccess: (moved) => {
            toast.success(`Moved to ${poolDisplayName(
              pools.find((p) => p.id === destPoolId)?.name ?? "pool",
            )}`);
            onMoved?.(destPoolId, moved);
            done();
          },
        });
      }}
      dirty={!!destPoolId || destinations.length === 0}
      pending={move.isPending}
      submitLabel="Move room"
      pendingLabel="Moving…"
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={
            destinations.length === 0
              ? "Add another pool before moving this room."
              : !destPoolId && attempt > 0
                ? "Pick a destination pool."
                : saveErrorMessage(
                    move.error,
                    "You don't have permission to move rooms.",
                    "Couldn't move the room — the destination may already have this number.",
                  )
          }
          attempt={attempt || (destinations.length === 0 ? 1 : 0)}
        />
        {destinations.length > 0 ? (
          <Field data-invalid={!destPoolId && attempt > 0 ? true : undefined}>
            <FieldLabel>Destination pool</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              {destinations.map((pool) => (
                <ChipToggle
                  key={pool.id}
                  active={destPoolId === pool.id}
                  onClick={() => setDestPoolId(pool.id)}
                >
                  {poolDisplayName(pool.name)}
                </ChipToggle>
              ))}
            </div>
            {!destPoolId && attempt > 0 ? (
              <FieldError errors={[{ message: "Pick a pool." }]} />
            ) : null}
          </Field>
        ) : null}
      </FieldGroup>
    </FormDialogBody>
  );
}
