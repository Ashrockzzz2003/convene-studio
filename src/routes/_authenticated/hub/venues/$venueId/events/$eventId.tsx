import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import {
  ChevronRight,
  Clock,
  Image,
  Info,
  MapPin,
  Mic,
  MoreHorizontal,
  Pencil,
  ReceiptText,
  RotateCw,
  SearchX,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AttendeesPanel } from "@/components/events/attendees-panel";
import { EventDateTile, PhaseBadge } from "@/components/events/event-bits";
import { EventFormDialog } from "@/components/events/event-form-dialog";
import { SpeakersPanel } from "@/components/events/speakers-panel";
import { StatusLinkButton } from "@/components/status/status-link";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { can, canEventWrite, canRunGate, needsHub, slugForOrgId } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { useDeleteEvent, useEntries, useEvent, useRegistrations } from "@/lib/events/queries";
import { eventPhase, formatEventWindow } from "@/lib/events/timing";
import type { ConveneEvent } from "@/lib/events/types";
import { formatRelative } from "@/lib/format";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useNow } from "@/lib/use-now";

const TABS = ["speakers", "attendees"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_authenticated/hub/venues/$venueId/events/$eventId")({
  validateSearch: z.object({ tab: z.enum(TABS).optional().catch(undefined) }),
  beforeLoad: ({ context }) => {
    if (!needsHub(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: EventPage,
});

function EventPage() {
  const user = useSession();
  const { venueId, eventId } = Route.useParams();
  const event = useEvent(eventId);
  useDocumentTitle(event.data?.name ?? "Event");

  if (!user) return null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground"
      >
        <Link
          to="/hub"
          className="rounded-full px-2 py-1 transition-colors hover:bg-muted hover:text-foreground"
        >
          Hub
        </Link>
        <ChevronRight className="size-3.5 shrink-0" />
        <Link
          to="/hub/venues/$venueId"
          params={{ venueId }}
          className="min-w-0 truncate rounded-full px-2 py-1 transition-colors hover:bg-muted hover:text-foreground"
        >
          {event.data?.venue_name ?? "Venue"}
        </Link>
        <ChevronRight className="size-3.5 shrink-0" />
        <span aria-current="page" className="min-w-0 truncate px-2 py-1 text-foreground">
          {event.data?.name ?? "Event"}
        </span>
      </nav>

      {event.isPending ? (
        <EventSkeleton />
      ) : event.error ? (
        <EventError error={event.error} venueId={venueId} onRetry={() => event.refetch()} />
      ) : (
        <EventView user={user} event={event.data} />
      )}
    </div>
  );
}

function EventView({ user, event }: { user: User; event: ConveneEvent }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const writer = canEventWrite(user, event.org_id);
  const gate = canRunGate(user, event.org_id);
  const now = useNow();
  const phase = eventPhase(event, now);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const remove = useDeleteEvent(event);

  const registrations = useRegistrations(event.id);
  const entries = useEntries(event.id, gate);
  const registered = registrations.data?.length;
  const checkedIn = entries.data?.filter((e) => e.kind === "REGISTERED").length;

  const tab: Tab = search.tab ?? (phase === "live" && gate ? "attendees" : "speakers");
  const setTab = (next: Tab) => navigate({ search: { tab: next }, replace: true });

  return (
    <>
      <header className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <span className="max-sm:hidden">
          <EventDateTile iso={event.start_at} phase={phase} size="lg" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <PhaseBadge event={event} />
          </div>
          <h1 className="font-heading text-3xl leading-tight tracking-tight text-balance sm:text-4xl">
            {event.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5 tabular-nums">
              <Clock className="size-4" />
              {formatEventWindow(event.start_at, event.end_at)}
            </span>
            <Link
              to="/hub/venues/$venueId"
              params={{ venueId: event.venue_id }}
              className="flex items-center gap-1.5 rounded-sm hover:text-foreground"
            >
              <MapPin className="size-4" />
              {event.venue_name}
            </Link>
          </div>
          {event.description ? (
            <p className="mt-1 max-w-2xl text-pretty text-foreground/85 max-sm:line-clamp-3">
              {event.description}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <StatusLinkButton
            user={user}
            orgId={event.org_id}
            targetType="event"
            targetId={event.id}
            title={event.name}
          />
          {can(user, "staff.write", event.org_id) ? (
            <Button
              variant="outline"
              className="h-10 rounded-full px-4"
              render={
                <Link
                  to="/staff/allotments"
                  search={{
                    venueId: event.venue_id,
                    eventId: event.id,
                    ...(slugForOrgId(event.org_id) ? { org: slugForOrgId(event.org_id) } : {}),
                  }}
                />
              }
            >
              <Users data-icon="inline-start" />
              People
            </Button>
          ) : null}
          <Button
            variant="outline"
            className="h-10 rounded-full px-4"
            render={
              <Link
                to="/pr"
                search={{ venueId: event.venue_id, eventId: event.id }}
              />
            }
          >
            <Image data-icon="inline-start" />
            Posters
          </Button>
          <Button
            variant="outline"
            className="h-10 rounded-full px-4"
            render={
              <Link
                to="/finance"
                search={{ venueId: event.venue_id, eventId: event.id }}
              />
            }
          >
            <ReceiptText data-icon="inline-start" />
            Finance
          </Button>
          {writer ? (
            <>
              <Button
                variant="outline"
                className="h-10 rounded-full px-4"
                onClick={() => setEditing(true)}
              >
                <Pencil data-icon="inline-start" />
                Edit
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-10 rounded-full"
                      aria-label="More actions"
                    />
                  }
                >
                  <MoreHorizontal />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
                    <Trash2 /> Delete event
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null}
        </div>
      </header>

      {event.latest_status?.message ? (
        <Link
          to="/status/$targetType/$targetId"
          params={{ targetType: "event", targetId: event.id }}
          search={{ orgId: event.org_id, title: event.name }}
          className="flex items-start gap-3 rounded-2xl border bg-info/60 p-4 text-sm transition-colors hover:bg-info/80"
        >
          <Info className="mt-0.5 size-4 shrink-0 text-info-foreground" />
          <div className="flex-1">
            <p className="text-foreground">{event.latest_status.message}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Latest status · {formatRelative(event.latest_status.created_at)} · View timeline
            </p>
          </div>
        </Link>
      ) : null}

      <div className="grid grid-cols-3 gap-3 max-sm:hidden">
        <Stat
          icon={Mic}
          label="Speakers"
          value={event.speakers.length || event.speaker_count}
          active={tab === "speakers"}
          onClick={() => setTab("speakers")}
        />
        <Stat
          icon={Users}
          label="Registered"
          value={registered}
          active={tab === "attendees"}
          onClick={() => setTab("attendees")}
        />
        {gate ? (
          <Stat
            icon={Users}
            label="Checked in"
            value={checkedIn}
            hint={registered ? `${Math.round(((checkedIn ?? 0) / registered) * 100)}%` : undefined}
            active={tab === "attendees"}
            onClick={() => setTab("attendees")}
          />
        ) : null}
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} className="gap-5">
        <TabsList variant="line" className="w-full justify-start gap-4 border-b pb-px">
          <TabsTrigger value="speakers" className="flex-none px-1 pb-3 text-base">
            Speakers
            <TabCount value={event.speakers.length || event.speaker_count} />
          </TabsTrigger>
          <TabsTrigger value="attendees" className="flex-none px-1 pb-3 text-base">
            {gate ? "Attendees & gate" : "Attendees"}
            <TabCount value={registered} />
          </TabsTrigger>
        </TabsList>
        <TabsContent value="speakers">
          <SpeakersPanel event={event} writer={writer} />
        </TabsContent>
        <TabsContent value="attendees">
          <AttendeesPanel
            event={event}
            canGate={gate}
            canRegister={writer}
            autoFocusSearch={phase === "live" && !search.tab}
          />
        </TabsContent>
      </Tabs>

      <EventFormDialog
        open={editing}
        onOpenChange={setEditing}
        venueId={event.venue_id}
        venueName={event.venue_name}
        event={event}
      />

      <AlertDialog open={deleting} onOpenChange={(open) => !remove.isPending && setDeleting(open)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {event.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the event with its speakers, registrations and gate entries. It can't be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Keep event</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(undefined, {
                  onSuccess: () => {
                    toast.success(`${event.name} deleted`);
                    navigate({
                      to: "/hub/venues/$venueId",
                      params: { venueId: event.venue_id },
                      replace: true,
                    });
                  },
                  onError: () => toast.error("Couldn't delete the event. Please try again."),
                })
              }
            >
              {remove.isPending ? <Spinner data-icon="inline-start" /> : null}
              Delete event
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function TabCount({ value }: { value: number | undefined }) {
  if (value === undefined) return null;
  return (
    <span className="rounded-full bg-muted px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
      {value}
    </span>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  active,
  onClick,
}: {
  icon: typeof Mic;
  label: string;
  value: number | undefined;
  hint?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col gap-1 rounded-2xl border bg-card p-3 text-left transition-colors outline-none hover:border-foreground/15 focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-4",
        active && "border-primary/40 bg-accent/40",
      )}
    >
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
        <Icon className="size-3.5 sm:size-4" />
        {label}
      </span>
      <span className="flex items-baseline gap-1.5">
        <span className="font-heading text-2xl tabular-nums">{value ?? "–"}</span>
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </span>
    </button>
  );
}

function EventSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading event">
      <div className="flex flex-col gap-5 sm:flex-row">
        <Skeleton className="size-16 rounded-xl" />
        <div className="flex flex-1 flex-col gap-3">
          <Skeleton className="h-5 w-32 rounded-full" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-4 w-80" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

function EventError({
  error,
  venueId,
  onRetry,
}: {
  error: Error;
  venueId: string;
  onRetry: () => void;
}) {
  const navigate = useNavigate();
  const failure = error instanceof ApiError ? error.failure : "server";
  const notFound = failure === "not-found" || failure === "invalid";
  const forbidden = failure === "forbidden";
  return (
    <Empty className="rounded-3xl border border-dashed py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          {notFound ? <SearchX /> : forbidden ? <ShieldAlert /> : <RotateCw />}
        </EmptyMedia>
        <EmptyTitle>
          {notFound
            ? "Event not found"
            : forbidden
              ? "You don't have access to this event"
              : "Couldn't load this event"}
        </EmptyTitle>
        <EmptyDescription>
          {notFound
            ? "It may have been deleted, or the link is wrong."
            : forbidden
              ? "Events belong to the hall desk. Ask a hall admin if you need access."
              : error.message}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center gap-2">
        {!notFound && !forbidden ? (
          <Button variant="outline" className="rounded-full" onClick={onRetry}>
            <RotateCw data-icon="inline-start" />
            Try again
          </Button>
        ) : null}
        <Button
          className="rounded-full"
          onClick={() => navigate({ to: "/hub/venues/$venueId", params: { venueId } })}
        >
          Back to venue
        </Button>
      </EmptyContent>
    </Empty>
  );
}
