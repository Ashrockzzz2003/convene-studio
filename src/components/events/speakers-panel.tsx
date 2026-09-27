import { cn } from "cn";
import {
  BedDouble,
  CarFront,
  Mail,
  Mic,
  MoreHorizontal,
  Pencil,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SpeakerDialog } from "@/components/events/person-dialogs";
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { useRemoveSpeaker } from "@/lib/events/queries";
import type { ConveneEvent, Speaker } from "@/lib/events/types";

type Tone = "neutral" | "pending" | "done";

const toneClass: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  pending: "bg-[color-mix(in_srgb,var(--brand-yellow)_22%,transparent)] text-foreground/85",
  done: "bg-success text-success-foreground",
};

function cabChip(speaker: Speaker): { label: string; tone: Tone } {
  switch (speaker.transport.status) {
    case "ALLOTTED":
      return { label: "Cab assigned", tone: "done" };
    case "NEW":
      return { label: "Cab requested", tone: "pending" };
    default:
      return { label: "No cab", tone: "neutral" };
  }
}

function stayChip(speaker: Speaker): { label: string; tone: Tone } {
  const stay = speaker.accommodation;
  switch (stay.state) {
    case "ALLOTTED":
      return {
        label: [stay.pool_name, stay.room_number].filter(Boolean).join(" · ") || "Room assigned",
        tone: "done",
      };
    case "REQUESTED":
      return { label: "Stay requested", tone: "pending" };
    default:
      return { label: "No stay", tone: "neutral" };
  }
}

function Chip({ icon: Icon, label, tone }: { icon: typeof CarFront; label: string; tone: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        toneClass[tone],
      )}
    >
      <Icon className="size-3.5" />
      {label}
    </span>
  );
}

function initials(name: string) {
  const parts = name.replace(/^(dr|prof|mr|ms|mrs)\.?\s+/i, "").split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.at(-1)?.[0] ?? "")).toUpperCase();
}

export function SpeakersPanel({ event, writer }: { event: ConveneEvent; writer: boolean }) {
  const [editing, setEditing] = useState<Speaker | "new" | null>(null);
  const [removing, setRemoving] = useState<Speaker | null>(null);
  const remove = useRemoveSpeaker(event);
  const speakers = event.speakers;

  const needsCab = speakers.filter((s) => s.transport.status !== "ALLOTTED").length;
  const needsStay = speakers.filter((s) => s.accommodation.state !== "ALLOTTED").length;

  return (
    <div className="flex flex-col gap-4">
      {speakers.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {needsCab === 0 && needsStay === 0
              ? "Every speaker has a cab and a room."
              : [
                  needsCab ? `${needsCab} still need${needsCab === 1 ? "s" : ""} a cab` : null,
                  needsStay ? `${needsStay} still need${needsStay === 1 ? "s" : ""} a room` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
          </p>
          {writer ? (
            <Button
              variant="outline"
              className="h-9 rounded-full px-4"
              onClick={() => setEditing("new")}
            >
              <UserPlus data-icon="inline-start" />
              Add speaker
            </Button>
          ) : null}
        </div>
      ) : null}

      {speakers.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Mic />
            </EmptyMedia>
            <EmptyTitle>No speakers yet</EmptyTitle>
            <EmptyDescription>
              {writer
                ? "Add speakers here — their cab and stay status will show up as the other desks arrange them."
                : "The hall team hasn't added speakers to this event yet."}
            </EmptyDescription>
          </EmptyHeader>
          {writer ? (
            <EmptyContent>
              <Button className="h-10 rounded-full px-5" onClick={() => setEditing("new")}>
                <UserPlus data-icon="inline-start" />
                Add the first speaker
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {speakers.map((speaker) => {
            const cab = cabChip(speaker);
            const stay = stayChip(speaker);
            return (
              <li key={speaker.id} className="flex gap-4 rounded-2xl border bg-card p-4">
                <Avatar className="size-11">
                  <AvatarFallback className="bg-accent text-sm font-semibold text-accent-foreground">
                    {initials(speaker.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{speaker.name}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {speaker.title || "Speaker"}
                      </p>
                    </div>
                    {writer ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="-mt-1 -mr-1 rounded-full"
                              aria-label={`Actions for ${speaker.name}`}
                            />
                          }
                        >
                          <MoreHorizontal />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem onClick={() => setEditing(speaker)}>
                            <Pencil /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => setRemoving(speaker)}
                          >
                            <Trash2 /> Remove
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Chip icon={CarFront} {...cab} />
                    <Chip icon={BedDouble} {...stay} />
                  </div>
                  <a
                    href={`mailto:${speaker.email}`}
                    className="flex w-fit max-w-full items-center gap-1.5 truncate rounded-sm text-sm text-muted-foreground hover:text-foreground"
                  >
                    <Mail className="size-3.5 shrink-0" />
                    <span className="truncate">{speaker.email}</span>
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <SpeakerDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        event={event}
        speaker={editing === "new" || editing === null ? undefined : editing}
      />

      <AlertDialog
        open={!!removing}
        onOpenChange={(open) => !open && !remove.isPending && setRemoving(null)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They'll come off this event's speaker list. Their Convene account, cab and stay
              bookings aren't touched.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Keep</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={() =>
                removing &&
                remove.mutate(removing.id, {
                  onSuccess: () => {
                    toast.success(`${removing.name} removed`);
                    setRemoving(null);
                  },
                  onError: () => toast.error("Couldn't remove the speaker. Please try again."),
                })
              }
            >
              {remove.isPending ? <Spinner data-icon="inline-start" /> : null}
              Remove speaker
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
