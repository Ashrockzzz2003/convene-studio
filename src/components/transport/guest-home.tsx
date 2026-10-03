import { BedDouble, CarFront, RotateCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SectionLabel, StatusRail, ToneDot, type Tone } from "@/components/desk/kit";
import { RequestStayDialog } from "@/components/stay/dialogs";
import {
  GuestCancelDialog,
  GuestChangeRequestDialog,
} from "@/components/transport/guest-change-dialogs";
import {
  AddLegCard,
  GuestActiveLegCard,
  GuestQuietLegCard,
} from "@/components/transport/guest-trip-card";
import { TransportRequestDialog } from "@/components/transport/request-form-dialog";
import { Button } from "@/components/ui/button";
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
import { canStayRequest } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { displayName, type User } from "@/lib/auth/types";
import { useStaySelf } from "@/lib/stay/queries";
import { selfStateLabel, stayWindowLabel } from "@/lib/stay/sections";
import type { SelfStatus } from "@/lib/stay/types";
import { useDeleteChangeRequest, useSelfTransport } from "@/lib/transport/queries";
import { tripsOf } from "@/lib/transport/sections";
import { isOpenLeg, type TransportLeg } from "@/lib/transport/types";
import { useNow } from "@/lib/use-now";

export function GuestHome({ user }: { user: User }) {
  const now = useNow();
  const { data: request, isPending, isFetching, error, refetch } = useSelfTransport(true);
  const stayQuery = useStaySelf(canStayRequest(user));
  const withdraw = useDeleteChangeRequest();

  const [bookingCab, setBookingCab] = useState(false);
  const [bookingStay, setBookingStay] = useState(false);
  const [editing, setEditing] = useState<TransportLeg | null>(null);
  const [cancelling, setCancelling] = useState<TransportLeg | null>(null);
  const [changing, setChanging] = useState<TransportLeg | null>(null);

  const firstName = (request?.guest_name || displayName(user)).trim().split(/\s+/)[0];
  const stay = stayQuery.data;

  const editingTrip = editing
    ? editing === "pickup"
      ? request?.pickup
      : request?.drop
    : null;
  // Hide schedule/cancel sheets once a driver is assigned (or the leg is gone).
  const showEditing =
    !!editing && (!editingTrip || editingTrip.status === "SCHEDULED" || editingTrip.status === "CANCELLED");
  const showCancelling =
    !!cancelling &&
    (cancelling === "pickup" ? request?.pickup : request?.drop)?.status === "SCHEDULED";
  const changingTrip = changing
    ? changing === "pickup"
      ? request?.pickup
      : request?.drop
    : null;
  const showChanging = !!changing && changingTrip?.status === "ALLOTTED";

  const openTrips = request
    ? tripsOf(request)
        .filter((t) => isOpenLeg(t.trip.status))
        .toSorted(
          (a, b) =>
            new Date(a.trip.expected_at).getTime() - new Date(b.trip.expected_at).getTime(),
        )
    : [];
  const settledTrips = request
    ? tripsOf(request)
        .filter((t) => !isOpenLeg(t.trip.status))
        .toSorted(
          (a, b) =>
            new Date(b.trip.expected_at).getTime() - new Date(a.trip.expected_at).getTime(),
        )
    : [];
  const missingLeg: TransportLeg | null = request
    ? !request.pickup
      ? "pickup"
      : !request.drop
        ? "drop"
        : null
    : null;

  const forbidden = error instanceof ApiError && error.failure === "forbidden";
  const stayNeedsRequest =
    canStayRequest(user) && (!stay || stay.state === "NOT_REQUESTED");
  const showBookActions = !request || stayNeedsRequest;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-6 lg:py-12">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-heading text-3xl tracking-tight">Hi, {firstName}</h1>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="rounded-full"
          onClick={() => {
            void refetch();
            void stayQuery.refetch();
          }}
          disabled={isFetching || stayQuery.isFetching}
          aria-label="Refresh"
        >
          {isFetching || stayQuery.isFetching ? <Spinner /> : <RotateCw />}
        </Button>
      </div>

      {isPending || stayQuery.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-40 rounded-3xl" />
          <Skeleton className="h-24 rounded-3xl" />
        </div>
      ) : error && !request ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CarFront />
            </EmptyMedia>
            <EmptyTitle>{forbidden ? "No access" : "Couldn't load your trip"}</EmptyTitle>
            <EmptyDescription>
              {forbidden
                ? "This account can't book cabs here."
                : error instanceof ApiError
                  ? error.message
                  : "Try again in a moment."}
            </EmptyDescription>
          </EmptyHeader>
          {!forbidden ? (
            <EmptyContent>
              <Button type="button" onClick={() => refetch()} className="rounded-full">
                Try again
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="flex flex-col gap-5">
          {error ? (
            <p className="text-xs text-muted-foreground">Offline — showing last update.</p>
          ) : null}

          {showBookActions ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {!request ? (
                <BookActionCard
                  icon={CarFront}
                  title="Book transport"
                  blurb="Airport or station pickup and drop."
                  action="Book transport"
                  onClick={() => setBookingCab(true)}
                />
              ) : null}
              {stayNeedsRequest ? (
                <BookActionCard
                  icon={BedDouble}
                  title="Book accommodation"
                  blurb="Tell the desk when you need a room."
                  action="Request stay"
                  onClick={() => setBookingStay(true)}
                />
              ) : null}
            </div>
          ) : null}

          {stay && stay.state !== "NOT_REQUESTED" ? <GuestStayCard stay={stay} /> : null}

          {request ? (
            <div className="flex flex-col gap-4">
              {openTrips.map((item, index) => (
                <GuestActiveLegCard
                  key={item.key}
                  leg={item.leg}
                  trip={item.trip}
                  now={now}
                  hero={index === 0}
                  busy={withdraw.isPending}
                  onChange={() => setEditing(item.leg)}
                  onCancel={() => setCancelling(item.leg)}
                  onChangePlans={() => setChanging(item.leg)}
                  onWithdrawChange={() =>
                    withdraw.mutate(item.leg, {
                      onSuccess: () => toast.success("Change request withdrawn"),
                      onError: () => toast.error("Couldn't withdraw the request"),
                    })
                  }
                />
              ))}

              {missingLeg ? (
                <AddLegCard leg={missingLeg} onAdd={() => setEditing(missingLeg)} />
              ) : null}

              {settledTrips.length > 0 ? (
                <div className="flex flex-col gap-2 pt-2">
                  <SectionLabel count={settledTrips.length}>Earlier</SectionLabel>
                  {settledTrips.map((item) => (
                    <GuestQuietLegCard
                      key={item.key}
                      leg={item.leg}
                      trip={item.trip}
                      now={now}
                      onRebook={
                        item.trip.status === "CANCELLED"
                          ? () => setEditing(item.leg)
                          : undefined
                      }
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {!request && !stayNeedsRequest && stay?.state !== "NOT_REQUESTED" ? (
            <Empty className="rounded-3xl border bg-card">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CarFront />
                </EmptyMedia>
                <EmptyTitle>Need a ride?</EmptyTitle>
                <EmptyDescription>Pickup, drop, or both.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button type="button" className="rounded-full" onClick={() => setBookingCab(true)}>
                  Book transport
                </Button>
              </EmptyContent>
            </Empty>
          ) : null}
        </div>
      )}

      <TransportRequestDialog
        open={bookingCab}
        onOpenChange={setBookingCab}
        mode={{
          kind: "guest-book",
          name: displayName(user),
          email: user.email,
          offerStay: stayNeedsRequest,
        }}
      />

      <RequestStayDialog open={bookingStay} onOpenChange={setBookingStay} />

      {showEditing && editing ? (
        <TransportRequestDialog
          open
          onOpenChange={(next) => {
            if (!next) setEditing(null);
          }}
          mode={{
            kind: "guest-schedule",
            leg: editing,
            existing: editingTrip,
          }}
        />
      ) : null}

      {showCancelling && cancelling ? (
        <GuestCancelDialog
          open
          onOpenChange={(next) => {
            if (!next) setCancelling(null);
          }}
          leg={cancelling}
        />
      ) : null}

      {showChanging && changing && changingTrip ? (
        <GuestChangeRequestDialog
          open
          onOpenChange={(next) => {
            if (!next) setChanging(null);
          }}
          leg={changing}
          trip={changingTrip}
        />
      ) : null}
    </div>
  );
}

function BookActionCard({
  icon: Icon,
  title,
  blurb,
  action,
  onClick,
}: {
  icon: typeof CarFront;
  title: string;
  blurb: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col gap-3 rounded-3xl border bg-card p-5 text-left transition-colors hover:bg-muted/40"
    >
      <span className="flex size-10 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{blurb}</p>
      </div>
      <span className="text-sm font-medium text-primary">{action}</span>
    </button>
  );
}

function GuestStayCard({ stay }: { stay: SelfStatus }) {
  const windowLabel = stayWindowLabel(stay.check_in_at, stay.check_out_at);
  const tone: Tone =
    stay.state === "ALLOTTED" ? "success" : stay.state === "REQUESTED" ? "attention" : "muted";

  return (
    <section className="relative overflow-hidden rounded-3xl border bg-card">
      <StatusRail tone={tone} />
      <div className="flex items-start gap-3 px-4 py-4 pl-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <BedDouble className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ToneDot tone={tone} />
              Stay
            </span>
          </div>
          <p className="mt-0.5 font-medium">{selfStateLabel(stay.state)}</p>
          {stay.state === "ALLOTTED" ? (
            <p className="mt-0.5 text-sm text-muted-foreground">
              {[stay.pool_name, stay.room_number].filter(Boolean).join(" · ")}
              {windowLabel ? ` · ${windowLabel}` : ""}
            </p>
          ) : (
            <p className="mt-0.5 text-sm text-muted-foreground">
              Waiting for a room{windowLabel ? ` · ${windowLabel}` : ""}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
