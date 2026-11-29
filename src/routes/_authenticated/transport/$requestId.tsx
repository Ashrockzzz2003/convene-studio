import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRightLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Eye,
  Mail,
  MoreHorizontal,
  Plus,
  RotateCcw,
  RotateCw,
  Route as RouteIcon,
  ShieldAlert,
  StickyNote,
  Trash2,
  Truck,
  Undo2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { StatusRail, ToneDot } from "@/components/desk/kit";
import { StatusLinkButton } from "@/components/status/status-link";
import {
  DriverCard,
  Journey,
  LegStepper,
  legTone,
  TimeBlock,
} from "@/components/transport/bits";
import {
  AllotDialog,
  CompleteDialog,
  DeskCancelDialog,
} from "@/components/transport/desk-action-dialogs";
import { TicketNotesPreview } from "@/components/agent/approval-ticket-preview";
import { TransportRequestDialog } from "@/components/transport/request-form-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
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
import {
  canTransportAllot,
  canTransportRequest,
  needsTransport,
  ORG_IDS,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { categoryLabel, conferenceRoleLabel } from "@/lib/staff/sections";
import { usePatchTransport, useTransport } from "@/lib/transport/queries";
import {
  changeIntentLabel,
  derivedStatusLabel,
  legTitle,
  tripClock,
  tripDay,
} from "@/lib/transport/sections";
import type { TransportLeg, TransportRequest, TripLeg } from "@/lib/transport/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useNow } from "@/lib/use-now";
import { cn } from "cn";

export const Route = createFileRoute("/_authenticated/transport/$requestId")({
  beforeLoad: ({ context }) => {
    if (!needsTransport(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: TransportDetailPage,
});

function TransportDetailPage() {
  const { requestId } = Route.useParams();
  const user = useSession();
  const query = useTransport(requestId);
  useDocumentTitle(query.data?.guest_name ?? "Request");

  if (!user) return null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 lg:py-10">
      <nav className="flex items-center gap-1 text-sm text-muted-foreground">
        <Link
          to="/transport"
          className="inline-flex items-center gap-1.5 rounded-sm hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Transport
        </Link>
      </nav>

      {query.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-32 rounded-3xl" />
          <Skeleton className="h-48 rounded-3xl" />
        </div>
      ) : query.error || !query.data ? (
        <DetailError
          error={query.error}
          onRetry={() => query.refetch()}
        />
      ) : (
        <DetailView
          user={user}
          request={query.data}
          refreshing={query.isFetching}
          onRefresh={() => query.refetch()}
        />
      )}
    </div>
  );
}

function DetailError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const forbidden = error instanceof ApiError && error.failure === "forbidden";
  const missing = error instanceof ApiError && error.failure === "not-found";
  return (
    <Empty className="rounded-3xl border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ShieldAlert />
        </EmptyMedia>
        <EmptyTitle>
          {forbidden ? "No access" : missing ? "Request not found" : "Couldn't load request"}
        </EmptyTitle>
        <EmptyDescription>
          {forbidden
            ? "You need transport desk access to view this request."
            : error instanceof ApiError
              ? error.message
              : "Try again in a moment."}
        </EmptyDescription>
      </EmptyHeader>
        <EmptyContent className="flex gap-2">
          <Button variant="outline" className="rounded-full" render={<Link to="/transport" />}>
            Back to queue
          </Button>
        {!forbidden && !missing ? (
          <Button type="button" className="rounded-full" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </EmptyContent>
    </Empty>
  );
}

type Sheet =
  | { kind: "allot"; leg: TransportLeg }
  | { kind: "complete"; leg: TransportLeg }
  | { kind: "cancel"; leg: TransportLeg }
  | { kind: "schedule"; leg: TransportLeg }
  | null;

function DetailView({
  user,
  request,
  refreshing,
  onRefresh,
}: {
  user: User;
  request: TransportRequest;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const canAllot = canTransportAllot(user);
  const canRequest = canTransportRequest(user);
  const canAct = canAllot;
  const [sheet, setSheet] = useState<Sheet>(null);
  const patch = usePatchTransport(request.id);
  const now = useNow();

  const missingLeg: TransportLeg | null = !request.pickup
    ? "pickup"
    : !request.drop
      ? "drop"
      : null;

  const reopen = (leg: TransportLeg) => {
    // Backend: CANCELLED → SCHEDULED, then allot again (don't PATCH straight to ALLOTTED).
    patch.mutate(
      { leg, status: "SCHEDULED" },
      {
        onSuccess: () => toast.success(`${legTitle(leg)} reopened — needs a cab`),
        onError: () => toast.error(`Couldn't reopen the ${leg}`),
      },
    );
  };

  const removeCab = (leg: TransportLeg) => {
    patch.mutate(
      { leg, status: "SCHEDULED" },
      {
        onSuccess: () => toast.success(`Cab removed — ${leg} needs a cab again`),
        onError: () => toast.error("Couldn't remove the cab"),
      },
    );
  };

  const acceptChange = (leg: TransportLeg, trip: TripLeg) => {
    const cr = trip.change_request;
    if (!cr) return;
    if (cr.intent === "CANCEL") {
      setSheet({ kind: "cancel", leg });
      return;
    }
    if (cr.proposed_schedule) {
      patch.mutate(
        {
          leg,
          schedule: {
            location: cr.proposed_schedule.location,
            expectedAt: cr.proposed_schedule.expected_at,
            mapsUrl: cr.proposed_schedule.maps_url,
            campusLocation: cr.proposed_schedule.campus_location ?? trip.campus_location,
          },
        },
        {
          onSuccess: () => toast.success("Moved per guest request"),
          onError: () => toast.error("Couldn't apply the move"),
        },
      );
    } else {
      setSheet({ kind: "schedule", leg });
    }
  };

  const statusTone =
    request.derived_status === "OPEN"
      ? "info"
      : request.derived_status === "COMPLETED"
        ? "success"
        : "muted";

  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted font-heading text-lg">
            {request.guest_name.trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="truncate font-heading text-2xl tracking-tight sm:text-3xl">
              {request.guest_name}
            </h1>
            {request.type || request.conference_role ? (
              <p className="mt-0.5 truncate text-sm text-muted-foreground">
                {[
                  request.type ? categoryLabel(request.type) : null,
                  request.conference_role
                    ? conferenceRoleLabel(request.conference_role)
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ToneDot tone={statusTone} />
              {derivedStatusLabel(request.derived_status)}
              <span aria-hidden>·</span>
              <a
                href={`mailto:${request.guest_email}`}
                className="inline-flex min-w-0 items-center gap-1 truncate hover:text-foreground"
              >
                <Mail className="size-3 shrink-0" />
                <span className="truncate">{request.guest_email}</span>
              </a>
              {!canAct ? (
                <>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Eye className="size-3" />
                    View only
                  </span>
                </>
              ) : null}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <StatusLinkButton
            user={user}
            orgId={request.org_id ?? ORG_IDS.transport}
            targetType="transport_request"
            targetId={request.id}
            title={request.guest_name}
            compact
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh"
          >
            {refreshing ? <Spinner /> : <RotateCw />}
          </Button>
        </div>
      </header>

      {request.notes ? (
        <div className="flex flex-col gap-3">
          <p className="flex gap-2 rounded-2xl bg-muted/50 px-4 py-3 text-sm text-pretty text-muted-foreground">
            <StickyNote className="mt-0.5 size-4 shrink-0" aria-hidden />
            {request.notes}
          </p>
          <TicketNotesPreview notes={request.notes} />
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        {request.pickup ? (
          <LegPanel
            leg="pickup"
            trip={request.pickup}
            now={now}
            canAct={canAct}
            busy={patch.isPending}
            onAllot={() => setSheet({ kind: "allot", leg: "pickup" })}
            onChangeCab={() => setSheet({ kind: "allot", leg: "pickup" })}
            onRemoveCab={() => removeCab("pickup")}
            onSchedule={() => setSheet({ kind: "schedule", leg: "pickup" })}
            onComplete={() => setSheet({ kind: "complete", leg: "pickup" })}
            onCancel={() => setSheet({ kind: "cancel", leg: "pickup" })}
            onReopen={() => reopen("pickup")}
            onAcceptChange={() => acceptChange("pickup", request.pickup!)}
          />
        ) : null}
        {request.drop ? (
          <LegPanel
            leg="drop"
            trip={request.drop}
            now={now}
            canAct={canAct}
            busy={patch.isPending}
            onAllot={() => setSheet({ kind: "allot", leg: "drop" })}
            onChangeCab={() => setSheet({ kind: "allot", leg: "drop" })}
            onRemoveCab={() => removeCab("drop")}
            onSchedule={() => setSheet({ kind: "schedule", leg: "drop" })}
            onComplete={() => setSheet({ kind: "complete", leg: "drop" })}
            onCancel={() => setSheet({ kind: "cancel", leg: "drop" })}
            onReopen={() => reopen("drop")}
            onAcceptChange={() => acceptChange("drop", request.drop!)}
          />
        ) : null}

        {missingLeg && canRequest ? (
          <button
            type="button"
            onClick={() => setSheet({ kind: "schedule", leg: missingLeg })}
            className="flex items-center justify-center gap-2 rounded-3xl border border-dashed px-5 py-5 text-sm text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
          >
            <Plus className="size-4" />
            Add {legTitle(missingLeg).toLowerCase()}
          </button>
        ) : null}
      </div>

      {sheet?.kind === "allot" ? (
        <AllotDialog
          open
          onOpenChange={(next) => {
            if (!next) setSheet(null);
          }}
          requestId={request.id}
          leg={sheet.leg}
          trip={sheet.leg === "pickup" ? request.pickup : request.drop}
        />
      ) : null}
      {sheet?.kind === "complete" ? (
        <CompleteDialog
          open
          onOpenChange={(next) => {
            if (!next) setSheet(null);
          }}
          requestId={request.id}
          leg={sheet.leg}
        />
      ) : null}
      {sheet?.kind === "cancel" ? (
        <DeskCancelDialog
          open
          onOpenChange={(next) => {
            if (!next) setSheet(null);
          }}
          requestId={request.id}
          leg={sheet.leg}
        />
      ) : null}
      {sheet?.kind === "schedule" ? (
        <TransportRequestDialog
          open
          onOpenChange={(next) => {
            if (!next) setSheet(null);
          }}
          mode={{
            kind: "desk-schedule",
            requestId: request.id,
            leg: sheet.leg,
            existing: sheet.leg === "pickup" ? request.pickup : request.drop,
          }}
        />
      ) : null}
    </>
  );
}

function LegPanel({
  leg,
  trip,
  now,
  canAct,
  busy,
  onAllot,
  onChangeCab,
  onRemoveCab,
  onSchedule,
  onComplete,
  onCancel,
  onReopen,
  onAcceptChange,
}: {
  leg: TransportLeg;
  trip: TripLeg;
  now: number;
  canAct: boolean;
  busy: boolean;
  onAllot: () => void;
  onChangeCab: () => void;
  onRemoveCab: () => void;
  onSchedule: () => void;
  onComplete: () => void;
  onCancel: () => void;
  onReopen: () => void;
  onAcceptChange: () => void;
}) {
  const tone = legTone(trip, now);
  const open = trip.status === "SCHEDULED" || trip.status === "ALLOTTED";
  const cr = trip.change_request;
  const legChip =
    leg === "pickup"
      ? "bg-teal-500/15 text-teal-900 dark:text-teal-200"
      : "bg-violet-500/15 text-violet-900 dark:text-violet-200";

  return (
    <section
      className={cn(
        "relative flex flex-col gap-5 overflow-hidden rounded-3xl border bg-card p-5 pl-6",
        !open && "opacity-80",
      )}
    >
      <StatusRail tone={tone} className="inset-y-0 w-1.5 rounded-none" />

      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <span
            className={cn(
              "w-fit rounded px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase",
              legChip,
            )}
          >
            {legTitle(leg)}
          </span>
          <TimeBlock iso={trip.expected_at} now={now} tone={tone} />
        </div>
        {canAct && open ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full"
                  aria-label={`More ${leg} actions`}
                  disabled={busy}
                />
              }
            >
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={onSchedule}>
                <CalendarClock /> Change time or place
              </DropdownMenuItem>
              {trip.status === "ALLOTTED" ? (
                <>
                  <DropdownMenuItem onClick={onChangeCab}>
                    <Truck /> Change cab
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={onRemoveCab}>
                    <Undo2 /> Remove cab
                  </DropdownMenuItem>
                </>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={onCancel}>
                <Trash2 /> Cancel {leg}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </header>

      <Journey trip={trip} leg={leg} />
      <LegStepper trip={trip} leg={leg} />

      {cr ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3.5">
          <p className="flex items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-200">
            <ArrowRightLeft className="size-4 shrink-0" />
            Guest: {changeIntentLabel(cr.intent).toLowerCase()}
            {cr.proposed_schedule ? (
              <span className="font-normal text-muted-foreground">
                → {tripClock(cr.proposed_schedule.expected_at)},{" "}
                {tripDay(cr.proposed_schedule.expected_at, now)}
              </span>
            ) : null}
          </p>
          {cr.message ? (
            <p className="text-sm text-pretty text-muted-foreground">"{cr.message}"</p>
          ) : null}
          {canAct ? (
            <Button
              type="button"
              size="sm"
              className="w-fit rounded-full"
              disabled={busy}
              onClick={onAcceptChange}
            >
              <Check data-icon="inline-start" />
              Accept
            </Button>
          ) : null}
        </div>
      ) : null}

      {trip.fleet && trip.status !== "CANCELLED" ? (
        <DriverCard fleet={trip.fleet} cabType={trip.cab_type} />
      ) : null}

      {trip.distance_km != null || trip.cancellation_reason ? (
        <p className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {trip.distance_km != null ? (
            <span className="inline-flex items-center gap-1">
              <RouteIcon className="size-3.5" />
              {trip.distance_km} km
            </span>
          ) : null}
          {trip.cancellation_reason ? <span>{trip.cancellation_reason}</span> : null}
        </p>
      ) : null}

      {canAct && !cr ? (
        trip.status === "SCHEDULED" ? (
          <Button type="button" className="rounded-full" disabled={busy} onClick={onAllot}>
            <Truck data-icon="inline-start" />
            Assign cab
          </Button>
        ) : trip.status === "ALLOTTED" ? (
          <Button type="button" className="rounded-full" disabled={busy} onClick={onComplete}>
            <CheckCircle2 data-icon="inline-start" />
            Mark done
          </Button>
        ) : trip.status === "CANCELLED" ? (
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            disabled={busy}
            onClick={onReopen}
          >
            <RotateCcw data-icon="inline-start" />
            Reopen
          </Button>
        ) : null
      ) : null}
    </section>
  );
}
