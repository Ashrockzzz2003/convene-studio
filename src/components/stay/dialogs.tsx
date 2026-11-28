import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, PenLine } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  useAllotGuest,
  useCreatePool,
  useCreateRoom,
  useMoveRoom,
  useRequestStay,
  useStayAssignCandidates,
  useUpdatePool,
  useUpdateRoom,
} from "@/lib/stay/queries";
import {
  assignCandidateTypeLabel,
  assignCandidateTypes,
  filterAssignCandidates,
  isOrganizerCategory,
  poolDisplayName,
  sortAssignCandidates,
  stayWindowLabel,
  roomGenderLabel,
  roomTypeLabel,
} from "@/lib/stay/sections";
import {
  type AssignCandidate,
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

function TypeFilterMenu({
  types,
  selected,
  onToggle,
  onClear,
}: {
  types: string[];
  selected: string[];
  onToggle: (type: string) => void;
  onClear: () => void;
}) {
  const allSelected = selected.length === 0;
  const value =
    allSelected ? "All" : selected.length === 1 ? selected[0]! : `${selected.length} selected`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-9 w-full items-center gap-1.5 rounded-lg border bg-background px-2.5 text-sm shadow-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted">
        <span className="text-muted-foreground">Type</span>
        <span className="min-w-0 flex-1 truncate text-left">{value}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 min-w-56 p-1">
        <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
          <input
            type="checkbox"
            className="size-4 rounded accent-primary"
            checked={allSelected}
            onChange={() => onClear()}
          />
          All
        </label>
        {types.map((type) => (
          <label
            key={type}
            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
          >
            <input
              type="checkbox"
              className="size-4 rounded accent-primary"
              checked={allSelected || selected.includes(type)}
              onChange={() => onToggle(type)}
            />
            <span className="min-w-0 flex-1 whitespace-normal">{type}</span>
          </label>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  poolId: string;
  roomId: string;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <AssignGuestForm poolId={poolId} roomId={roomId} /> : null}
    </FormDialog>
  );
}

function AssignGuestForm({
  poolId,
  roomId,
}: {
  poolId: string;
  roomId: string;
}) {
  const { done } = useFormDialog();
  const allot = useAllotGuest(poolId, roomId);
  const candidatesQuery = useStayAssignCandidates();
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<"choose" | "preview">("choose");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [manual, setManual] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const fallbackWindow = useMemo(() => defaultStayWindow(), []);
  const [stayWindow, setStayWindow] = useState(fallbackWindow);
  const people = candidatesQuery.data ?? [];
  const types = useMemo(() => assignCandidateTypes(people), [people]);
  const filtered = useMemo(
    () => sortAssignCandidates(filterAssignCandidates(people, query, typeFilter)),
    [people, query, typeFilter],
  );
  const emptyRoster = !candidatesQuery.isPending && people.length === 0;
  const schema = z.object({
    guestName: z.string().trim().min(1, "Add the guest's name.").max(200),
    guestEmail: z.string().trim().email("Use a valid email.").max(320),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      guestName: "",
      guestEmail: "",
    },
  });
  const guestName = form.watch("guestName");
  const guestEmail = form.watch("guestEmail");
  useEffect(() => {
    if (emptyRoster) setManual(true);
  }, [emptyRoster]);

  const showList = !manual && people.length > 0;
  const canContinue = Boolean(selectedEmail) || (manual && guestName.trim() && guestEmail.trim());
  const durationLabel = stayWindowLabel(stayWindow.checkInAt, stayWindow.checkOutAt);
  const selectedPerson = people.find((row) => row.email === selectedEmail) ?? null;
  const previewName = selectedPerson?.name ?? guestName.trim();
  const previewEmail = selectedPerson?.email ?? guestEmail.trim();
  const previewType = selectedPerson
    ? assignCandidateTypeLabel(selectedPerson.category)
    : null;

  const windowFor = (row: AssignCandidate) => {
    const dates = row.complimentary_stay;
    if (dates?.check_in_at && dates.check_out_at) {
      return { checkInAt: dates.check_in_at, checkOutAt: dates.check_out_at };
    }
    return fallbackWindow;
  };

  const applyCandidate = (row: AssignCandidate) => {
    setManual(false);
    setSelectedEmail(row.email);
    form.setValue("guestName", row.name);
    form.setValue("guestEmail", row.email);
    setStayWindow(windowFor(row));
  };

  const sendAllot = (name: string, email: string) => {
    allot.mutate(
      {
        guestName: name,
        guestEmail: email,
        notes: null,
        checkInAt: stayWindow.checkInAt,
        checkOutAt: stayWindow.checkOutAt,
      },
      {
        onError: () => setAttempt((n) => n + 1),
        onSuccess: () => {
          toast.success("Guest assigned");
          done();
        },
      },
    );
  };

  return (
    <FormDialogBody
      title={step === "choose" ? "Choose guest" : "Assign guest"}
      description={
        step === "choose"
          ? showList
            ? "Step 1 of 2 — pick someone without a room. People who already have a room allocated are not shown."
            : "Step 1 of 2 — enter a name and email."
          : "Step 2 of 2 — double-check the guest and stay duration, then assign."
      }
      submitDisabled={!canContinue}
      onSubmit={(event) => {
        event.preventDefault();
        if (step === "choose") {
          if (!canContinue) return;
          if (manual) {
            void form.handleSubmit(() => setStep("preview"))();
            return;
          }
          setStep("preview");
          return;
        }
        if (manual) {
          void form.handleSubmit((values) => sendAllot(values.guestName, values.guestEmail))();
          return;
        }
        if (!selectedPerson) return;
        sendAllot(selectedPerson.name, selectedPerson.email);
      }}
      dirty={form.formState.isDirty || Boolean(selectedEmail) || step === "preview"}
      pending={allot.isPending}
      submitLabel={step === "choose" ? "Continue" : "Assign"}
      pendingLabel="Assigning…"
      onBack={step === "preview" ? () => setStep("choose") : undefined}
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
        {step === "preview" ? (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl border px-3 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{previewName}</p>
                  <p className="truncate text-xs text-muted-foreground">{previewEmail}</p>
                </div>
                {previewType ? (
                  <span
                    className={cn(
                      "inline-flex shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase",
                      isOrganizerCategory(previewType)
                        ? "bg-violet-500/15 text-violet-800 dark:text-violet-200"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {previewType}
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 rounded-full bg-muted px-2 py-0.5 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
                    Manual
                  </span>
                )}
              </div>
            </div>
            {durationLabel ? (
              <div className="rounded-xl border bg-muted/40 px-3 py-2.5">
                <p className="text-[0.65rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
                  Stay duration
                </p>
                <p className="mt-1 text-sm font-medium">{durationLabel}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Double-check these nights. You can't edit them here yet.
                </p>
              </div>
            ) : null}
          </div>
        ) : candidatesQuery.isPending ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
          </div>
        ) : showList ? (
          <div className="flex flex-col gap-3">
            <Field>
              <FieldLabel>People without a room</FieldLabel>
              <p className="text-xs text-muted-foreground">
                Already allocated guests are hidden from this list.
              </p>
              {types.length > 1 ? (
                <TypeFilterMenu
                  types={types}
                  selected={typeFilter}
                  onClear={() => setTypeFilter([])}
                  onToggle={(type) => {
                    setTypeFilter((current) => {
                      if (current.length === 0) return [type];
                      const next = current.includes(type)
                        ? current.filter((item) => item !== type)
                        : [...current, type];
                      if (next.length === 0 || next.length === types.length) return [];
                      return next;
                    });
                  }}
                />
              ) : null}
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name or email"
              />
            </Field>
            <div className="flex max-h-56 flex-col gap-1 overflow-y-auto pr-0.5">
              {filtered.map((row) => {
                const selected = selectedEmail === row.email;
                const organizer = isOrganizerCategory(row.category);
                const chip = assignCandidateTypeLabel(row.category);
                return (
                  <button
                    key={row.email}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => applyCandidate(row)}
                    className={cn(
                      "flex w-full flex-col gap-0.5 rounded-xl border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                      selected
                        ? "border-foreground bg-muted"
                        : "hover:border-foreground/30 hover:bg-muted/60",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-medium">{row.name}</p>
                      <span
                        className={cn(
                          "inline-flex shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase",
                          organizer
                            ? "bg-violet-500/15 text-violet-800 dark:text-violet-200"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {chip}
                      </span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{row.email}</p>
                  </button>
                );
              })}
              {filtered.length === 0 ? (
                <p className="text-sm text-muted-foreground">No matches. Manually enter a name and email instead.</p>
              ) : null}
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full rounded-full"
              onClick={() => {
                setManual(true);
                setSelectedEmail(null);
                form.setValue("guestName", "");
                form.setValue("guestEmail", "");
                setStayWindow(fallbackWindow);
              }}
            >
              <PenLine data-icon="inline-start" />
              Manually enter name and email
            </Button>
          </div>
        ) : null}
        {step === "choose" && manual ? (
          <>
            {people.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full rounded-full"
                onClick={() => {
                  setManual(false);
                  form.setValue("guestName", "");
                  form.setValue("guestEmail", "");
                  setStayWindow(fallbackWindow);
                }}
              >
                Choose from list
              </Button>
            ) : null}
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
                  <Input
                    {...field}
                    type="email"
                    placeholder="ananya@example.com"
                    autoComplete="email"
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </>
        ) : null}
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
