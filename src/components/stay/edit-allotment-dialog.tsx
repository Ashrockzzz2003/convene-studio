import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import {
  FormDialog,
  FormDialogBody,
  saveErrorMessage,
  useFormDialog,
} from "@/components/form-dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useStayPools, useUpdateAllotment } from "@/lib/stay/queries";
import {
  amendmentTypeLabel,
  readClashingAllotments,
  roomCategoryLabel,
  stayWindowLabel,
} from "@/lib/stay/sections";
import {
  AMENDMENT_TYPES,
  type AmendmentType,
  type BedAllotment,
  type Room,
} from "@/lib/stay/types";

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

const selectClass =
  "flex h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none";

export function EditAllotmentDialog({
  open,
  onOpenChange,
  poolId,
  room,
  guest,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  poolId: string;
  room: Room;
  guest: BedAllotment | null;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open && guest ? (
        <EditAllotmentForm poolId={poolId} room={room} guest={guest} />
      ) : null}
    </FormDialog>
  );
}

function EditAllotmentForm({
  poolId,
  room,
  guest,
}: {
  poolId: string;
  room: Room;
  guest: BedAllotment;
}) {
  const { done } = useFormDialog();
  const poolsQuery = useStayPools();
  const update = useUpdateAllotment(poolId, room.id);
  const [checkIn, setCheckIn] = useState(toLocalDateTimeValue(guest.check_in_at));
  const [checkOut, setCheckOut] = useState(toLocalDateTimeValue(guest.check_out_at));
  const [roomId, setRoomId] = useState(room.id);
  const [amendmentType, setAmendmentType] = useState("");
  const [reason, setReason] = useState("");
  const [attempt, setAttempt] = useState(0);

  const pools = poolsQuery.data ?? [];
  const roomChoices = useMemo(() => {
    const groups = pools
      .filter((pool) => pool.rooms.length > 0)
      .map((pool) => ({
        id: pool.id,
        name: pool.name,
        rooms: [...pool.rooms].sort((a, b) =>
          a.number.localeCompare(b.number, undefined, { numeric: true }),
        ),
      }));
    if (!groups.some((group) => group.rooms.some((item) => item.id === room.id))) {
      groups.unshift({ id: room.pool_id, name: "This pool", rooms: [room] });
    }
    return groups;
  }, [pools, room]);

  const destination = roomChoices
    .flatMap((group) => group.rooms)
    .find((item) => item.id === roomId);
  const clashes = readClashingAllotments(update.error);
  const dirty =
    checkIn !== toLocalDateTimeValue(guest.check_in_at) ||
    checkOut !== toLocalDateTimeValue(guest.check_out_at) ||
    roomId !== room.id ||
    amendmentType !== "" ||
    reason.trim() !== "";

  return (
    <FormDialogBody
      title={`Edit ${guest.guest_name}`}
      description="Change the dates or move them to another room. A partner booking keeps its payment."
      dirty={dirty}
      pending={update.isPending}
      submitLabel="Save stay"
      pendingLabel="Saving…"
      onSubmit={(event) => {
        event.preventDefault();
        const checkInAt = fromLocalDateTimeValue(checkIn);
        const checkOutAt = fromLocalDateTimeValue(checkOut);
        if (!checkInAt || !checkOutAt || new Date(checkOutAt) <= new Date(checkInAt)) {
          toast.error("Check-out has to be after check-in.");
          return;
        }
        update.mutate(
          {
            allotmentId: guest.id,
            draft: {
              checkInAt,
              checkOutAt,
              roomId: roomId !== room.id ? roomId : undefined,
              amendmentType: (amendmentType || undefined) as AmendmentType | undefined,
              amendmentReason: reason.trim() || undefined,
            },
          },
          {
            onSuccess: () => {
              const moved =
                destination && destination.id !== room.id
                  ? `Moved to ${destination.number}`
                  : "Stay updated";
              toast.success(moved);
              done();
            },
            onError: () => setAttempt((n) => n + 1),
          },
        );
      }}
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={
            clashes.length > 0
              ? null
              : saveErrorMessage(update.error, "You can't edit this stay.", "Couldn't save the stay.")
          }
          attempt={attempt}
        />
        {clashes.length > 0 ? (
          <div
            role="alert"
            className="space-y-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm"
          >
            <p className="font-medium">That room is full for these dates.</p>
            <ul className="flex flex-col gap-2">
              {clashes.map((clash) => (
                <li key={clash.id}>
                  <p className="font-medium">{clash.guest_name}</p>
                  <p className="text-xs text-muted-foreground">{clash.guest_email}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {stayWindowLabel(clash.check_in_at, clash.check_out_at)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <Field>
          <FieldLabel htmlFor="stay-edit-in">Check-in</FieldLabel>
          <Input
            id="stay-edit-in"
            type="datetime-local"
            value={checkIn}
            onChange={(event) => setCheckIn(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="stay-edit-out">Check-out</FieldLabel>
          <Input
            id="stay-edit-out"
            type="datetime-local"
            value={checkOut}
            onChange={(event) => setCheckOut(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="stay-edit-room">Room</FieldLabel>
          <select
            id="stay-edit-room"
            value={roomId}
            onChange={(event) => setRoomId(event.target.value)}
            className={selectClass}
          >
            {roomChoices.map((group) => (
              <optgroup key={group.id} label={group.name}>
                {group.rooms.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.number} · {roomCategoryLabel(item)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="stay-edit-type">Amendment</FieldLabel>
          <select
            id="stay-edit-type"
            value={amendmentType}
            onChange={(event) => setAmendmentType(event.target.value)}
            className={selectClass}
          >
            <option value="">Auto</option>
            {AMENDMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {amendmentTypeLabel(type)}
              </option>
            ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="stay-edit-reason">Reason</FieldLabel>
          <Textarea
            id="stay-edit-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Optional note"
            rows={3}
          />
        </Field>
      </FieldGroup>
    </FormDialogBody>
  );
}
