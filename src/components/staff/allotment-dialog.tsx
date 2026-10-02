import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { ConfirmDialog } from "@/components/desk/kit";
import {
  FormDialog,
  FormDialogBody,
  saveErrorMessage,
  useFormDialog,
} from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useVenueEvents } from "@/lib/events/queries";
import {
  useCreateStaffAllotment,
  useDeleteStaffAllotment,
  useUpdateStaffAllotment,
} from "@/lib/staff-allotment/queries";
import {
  ALLOTMENT_STATUSES,
  type AllotmentStatus,
  type AllotmentTargetType,
  type StaffAllotment,
} from "@/lib/staff-allotment/types";
import type { StaffUser } from "@/lib/staff/types";
import { useSession } from "@/lib/auth/session";
import { labelForPerson } from "@/lib/auth/types";
import { fromLocalInputs, toLocalInputs } from "@/lib/transport/sections";
import { listVenues } from "@/lib/venues/api";
import { venueKeys } from "@/lib/venues/queries";

function coerceStatus(value: string): AllotmentStatus {
  const lower = value.toLowerCase();
  return (ALLOTMENT_STATUSES as readonly string[]).includes(lower)
    ? (lower as AllotmentStatus)
    : "upcoming";
}

function userIdForMember(
  people: StaffUser[],
  orgMemberId: string,
  preferredUserId?: string,
): string {
  if (preferredUserId && people.some((p) => p.id === preferredUserId)) return preferredUserId;
  const match = people.find((p) => p.orgs.some((o) => o.member_id === orgMemberId));
  return match?.id ?? people[0]?.id ?? "";
}

function scheduleParts(iso?: string | null) {
  if (!iso) return { date: "", time: "" };
  try {
    return toLocalInputs(iso);
  } catch {
    return { date: "", time: "" };
  }
}

export function CreateAllotmentDialog({
  open,
  onOpenChange,
  orgId,
  venueId,
  eventId,
  people,
  defaultUserId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  venueId?: string;
  eventId?: string;
  people: StaffUser[];
  defaultUserId?: string;
}) {
  return (
    <AllotmentDialog
      open={open}
      onOpenChange={onOpenChange}
      orgId={orgId}
      venueId={venueId}
      eventId={eventId}
      people={people}
      defaultUserId={defaultUserId}
    />
  );
}

export function EditAllotmentDialog({
  open,
  onOpenChange,
  allotment,
  orgId,
  venueId,
  eventId,
  people,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allotment: StaffAllotment | null;
  orgId: string;
  venueId?: string;
  eventId?: string;
  people: StaffUser[];
}) {
  return (
    <AllotmentDialog
      open={open && !!allotment}
      onOpenChange={onOpenChange}
      orgId={orgId}
      venueId={venueId}
      eventId={eventId}
      people={people}
      allotment={allotment}
    />
  );
}

function AllotmentDialog({
  open,
  onOpenChange,
  orgId,
  venueId,
  eventId,
  people,
  defaultUserId,
  allotment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  venueId?: string;
  eventId?: string;
  people: StaffUser[];
  defaultUserId?: string;
  allotment?: StaffAllotment | null;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <AllotmentForm
          orgId={orgId}
          venueId={venueId}
          eventId={eventId}
          people={people}
          defaultUserId={defaultUserId}
          allotment={allotment ?? null}
        />
      ) : null}
    </FormDialog>
  );
}

function AllotmentForm({
  orgId,
  venueId,
  eventId,
  people,
  defaultUserId,
  allotment,
}: {
  orgId: string;
  venueId?: string;
  eventId?: string;
  people: StaffUser[];
  defaultUserId?: string;
  allotment: StaffAllotment | null;
}) {
  const { done } = useFormDialog();
  const session = useSession();
  const create = useCreateStaffAllotment();
  const update = useUpdateStaffAllotment(allotment?.id ?? "");
  const remove = useDeleteStaffAllotment();
  const editing = !!allotment;
  const placeLocked = !!(venueId || eventId);

  const titleId = useId();
  const descId = useId();
  const personId = useId();
  const statusId = useId();
  const venuePickId = useId();
  const eventPickId = useId();
  const startDateId = useId();
  const startTimeId = useId();
  const endDateId = useId();
  const endTimeId = useId();

  const assignees = people.filter((p) => p.orgs.some((o) => o.org_id === orgId));
  const startParts = scheduleParts(allotment?.start_at);
  const endParts = scheduleParts(allotment?.end_at);

  const [title, setTitle] = useState(allotment?.title ?? "");
  const [description, setDescription] = useState(allotment?.description ?? "");
  const [userId, setUserId] = useState(() => {
    if (allotment) return userIdForMember(assignees, allotment.org_member_id, defaultUserId);
    if (defaultUserId && assignees.some((p) => p.id === defaultUserId)) return defaultUserId;
    return assignees[0]?.id ?? "";
  });
  const [status, setStatus] = useState<AllotmentStatus>(
    allotment ? coerceStatus(allotment.status) : "upcoming",
  );
  const [pickedVenueId, setPickedVenueId] = useState(venueId ?? "");
  const [pickedEventId, setPickedEventId] = useState(eventId ?? "");
  const [startDate, setStartDate] = useState(startParts.date);
  const [startTime, setStartTime] = useState(startParts.time);
  const [endDate, setEndDate] = useState(endParts.date);
  const [endTime, setEndTime] = useState(endParts.time);
  const [attempt, setAttempt] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const venuesQuery = useQuery({
    queryKey: venueKeys.list(orgId, false),
    queryFn: ({ signal }) => listVenues({ orgId, includeHidden: false }, signal),
    enabled: !editing && !placeLocked,
  });
  const effectiveVenueId = venueId || pickedVenueId;
  const eventsQuery = useVenueEvents(effectiveVenueId, !editing && !!effectiveVenueId && !eventId);

  const effectiveEventId = eventId || pickedEventId || "";
  const targetType: AllotmentTargetType = effectiveEventId ? "event" : "venue";
  const targetId = effectiveEventId || effectiveVenueId || allotment?.target_id || "";
  const pending = create.isPending || update.isPending || remove.isPending;
  const saveError = create.error ?? update.error ?? remove.error;

  const parseSchedule = ():
    | { ok: true; startAt: string | null; endAt: string | null }
    | { ok: false; message: string } => {
    let startAt: string | null = null;
    let endAt: string | null = null;
    if (startDate || startTime) {
      if (!startDate || !startTime) {
        return { ok: false, message: "Start needs both a date and time, or leave both blank." };
      }
      const start = fromLocalInputs(startDate, startTime);
      if (!start) return { ok: false, message: "That start date and time look off." };
      startAt = start.toISOString();
    }
    if (endDate || endTime) {
      if (!endDate || !endTime) {
        return { ok: false, message: "End needs both a date and time, or leave both blank." };
      }
      const end = fromLocalInputs(endDate, endTime);
      if (!end) return { ok: false, message: "That end date and time look off." };
      endAt = end.toISOString();
    }
    if (startAt && endAt && new Date(endAt) < new Date(startAt)) {
      return { ok: false, message: "End should be after start." };
    }
    return { ok: true, startAt, endAt };
  };

  const dirty =
    editing
      ? title !== (allotment?.title ?? "") ||
        description !== (allotment?.description ?? "") ||
        status !== coerceStatus(allotment?.status ?? "upcoming") ||
        startDate !== startParts.date ||
        startTime !== startParts.time ||
        endDate !== endParts.date ||
        endTime !== endParts.time ||
        (allotment ? userId !== userIdForMember(assignees, allotment.org_member_id) : false)
      : !!title.trim() ||
        !!description.trim() ||
        !!pickedVenueId ||
        !!pickedEventId ||
        !!(startDate || startTime || endDate || endTime);

  return (
    <>
      <FormDialogBody
        title={editing ? "Edit assignment" : "Assign work"}
        description={
          editing
            ? "Update this work item, change who’s on it, or remove it."
            : "Give someone a staff allotment on a venue or event."
        }
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) {
            setLocalError("Add a short title.");
            return;
          }
          if (!userId) {
            setLocalError("Pick who this is for.");
            return;
          }
          if (!editing && !targetId) {
            setLocalError("Pick a venue for this work.");
            return;
          }

          const schedule = parseSchedule();
          if (!schedule.ok) {
            setLocalError(schedule.message);
            return;
          }

          setLocalError(null);

          if (editing && allotment) {
            update.mutate(
              {
                userId,
                title,
                description: description || null,
                status,
                startAt: schedule.startAt,
                endAt: schedule.endAt,
              },
              {
                onError: () => setAttempt((n) => n + 1),
                onSuccess: () => {
                  toast.success("Assignment updated");
                  done();
                },
              },
            );
            return;
          }

          create.mutate(
            {
              orgId,
              targetType,
              targetId,
              userId,
              venueId: effectiveVenueId || null,
              title,
              description: description || null,
              status,
              startAt: schedule.startAt,
              endAt: schedule.endAt,
            },
            {
              onError: () => setAttempt((n) => n + 1),
              onSuccess: () => {
                toast.success("Work assigned");
                done();
              },
            },
          );
        }}
        dirty={dirty}
        pending={pending}
        submitLabel={editing ? "Save" : "Assign"}
        pendingLabel={editing ? "Saving…" : "Assigning…"}
        wide
      >
        <FieldGroup className="gap-4">
          <FormAlert
            message={
              localError ||
              saveErrorMessage(
                saveError,
                "You don't have permission to change assignments.",
                editing ? "Couldn't update this assignment." : "Couldn't assign this work.",
              )
            }
            attempt={attempt}
          />
          <Field>
            <FieldLabel htmlFor={titleId}>Title</FieldLabel>
            <Input
              id={titleId}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Door captain, usher, runner…"
              className="h-11 rounded-xl"
              autoFocus
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={personId}>Person</FieldLabel>
            <select
              id={personId}
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="flex h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none"
            >
              {assignees.length === 0 ? (
                <option value="">No desk members</option>
              ) : (
                assignees.map((person) => (
                  <option key={person.id} value={person.id}>
                    {labelForPerson(person, session?.email)}
                  </option>
                ))
              )}
            </select>
          </Field>

          {!editing && !placeLocked ? (
            <>
              <Field>
                <FieldLabel htmlFor={venuePickId}>Venue</FieldLabel>
                <select
                  id={venuePickId}
                  value={pickedVenueId}
                  onChange={(e) => {
                    setPickedVenueId(e.target.value);
                    setPickedEventId("");
                  }}
                  className="flex h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none"
                >
                  <option value="">
                    {venuesQuery.isPending ? "Loading venues…" : "Select a venue"}
                  </option>
                  {(venuesQuery.data ?? []).map((venue) => (
                    <option key={venue.id} value={venue.id}>
                      {venue.name}
                    </option>
                  ))}
                </select>
              </Field>
              {effectiveVenueId ? (
                <Field>
                  <FieldLabel htmlFor={eventPickId}>Event (optional)</FieldLabel>
                  <select
                    id={eventPickId}
                    value={pickedEventId}
                    onChange={(e) => setPickedEventId(e.target.value)}
                    className="flex h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none"
                  >
                    <option value="">Whole venue</option>
                    {(eventsQuery.data ?? []).map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}
            </>
          ) : null}

          <Field>
            <FieldLabel htmlFor={statusId}>Status</FieldLabel>
            <select
              id={statusId}
              value={status}
              onChange={(e) => setStatus(e.target.value as AllotmentStatus)}
              className="flex h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none"
            >
              {ALLOTMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </Field>

          <div className="flex flex-col gap-3 rounded-2xl border border-dashed p-3">
            <p className="text-sm font-medium">Schedule (optional)</p>
            <p className="text-xs text-muted-foreground">
              Leave blank if this work has no fixed start or end.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <Label htmlFor={startDateId}>Start date</Label>
                <Input
                  id={startDateId}
                  type="date"
                  className="h-11 rounded-xl"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>
              <Field>
                <Label htmlFor={startTimeId}>Start time</Label>
                <Input
                  id={startTimeId}
                  type="time"
                  className="h-11 rounded-xl"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </Field>
              <Field>
                <Label htmlFor={endDateId}>End date</Label>
                <Input
                  id={endDateId}
                  type="date"
                  className="h-11 rounded-xl"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </Field>
              <Field>
                <Label htmlFor={endTimeId}>End time</Label>
                <Input
                  id={endTimeId}
                  type="time"
                  className="h-11 rounded-xl"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </Field>
            </div>
          </div>

          <Field>
            <FieldLabel htmlFor={descId}>Notes</FieldLabel>
            <Textarea
              id={descId}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional detail"
              rows={3}
              className="rounded-xl"
            />
          </Field>

          {editing ? (
            <Button
              type="button"
              variant="ghost"
              className="w-fit rounded-full text-destructive"
              onClick={() => setDeleteOpen(true)}
              disabled={pending}
            >
              Remove assignment
            </Button>
          ) : null}
        </FieldGroup>
      </FormDialogBody>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Remove this assignment?"
        description="It will disappear from this person’s work list. This can’t be undone from here."
        confirmLabel="Remove"
        pending={remove.isPending}
        onConfirm={() => {
          if (!allotment) return;
          remove.mutate(allotment.id, {
            onSuccess: () => {
              toast.success("Assignment removed");
              setDeleteOpen(false);
              done();
            },
            onError: () => {
              setAttempt((n) => n + 1);
              setDeleteOpen(false);
            },
          });
        }}
      />
    </>
  );
}
