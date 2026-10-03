import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { CarFront, ChevronDown, Plus, RotateCw, SearchX, ShieldAlert, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import {
  SearchField,
  type StatTile,
  StatTiles,
} from "@/components/desk/kit";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { ProvisionalPasswordDialog } from "@/components/transport/provisional-password-dialog";
import { GuestQueueCard } from "@/components/transport/queue-cards";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { canTransportRequest, needsTransport } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import {
  categoryLabel,
  conferenceRoleLabel,
  type StaffCategory,
} from "@/lib/staff/sections";
import { CONFERENCE_ROLES, type ConferenceRole } from "@/lib/staff/types";
import { useTransportList } from "@/lib/transport/queries";
import {
  guestLegsForFilters,
  guestMatchesFilters,
  guestQueue,
  isOverdue,
  legStatusFilterLabel,
  legTitle,
  sectionQueue,
  tripClock,
  tripRelative,
} from "@/lib/transport/sections";
import {
  LEG_STATUSES,
  LEGS,
  type LegStatus,
  type TransportLeg,
  type TransportRequest,
} from "@/lib/transport/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useNow } from "@/lib/use-now";
import { cn } from "cn";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  tab: z.enum(["upcoming", "history"]).optional().catch(undefined),
  leg: z.enum(LEGS).optional().catch(undefined),
  status: z.enum(LEG_STATUSES).optional().catch(undefined),
  type: z
    .enum(["faculty", "student", "industry", "other", "college"])
    .optional()
    .catch(undefined)
    .transform((v) => (v === "college" ? "faculty" : v)),
  role: z.enum(CONFERENCE_ROLES).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/transport/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsTransport(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: TransportQueuePage,
});

function TransportQueuePage() {
  useDocumentTitle("Transport");
  const user = useSession();
  return user ? <TransportQueue user={user} /> : null;
}

function TransportQueue({ user }: { user: User }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const now = useNow();
  const canCreate = canTransportRequest(user);
  const { data: requests = [], isPending, isFetching, error, refetch } = useTransportList(true);

  const tab = search.tab ?? "upcoming";
  const legFilter = search.leg as TransportLeg | undefined;
  const statusFilter = search.status as LegStatus | undefined;
  const typeFilter = search.type as StaffCategory | undefined;
  const roleFilter = search.role as ConferenceRole | undefined;
  const deskFilters = {
    leg: legFilter,
    status: statusFilter,
    type: typeFilter,
    role: roleFilter,
  };
  const [query, setQuery] = useState(search.q ?? "");
  const [creating, setCreating] = useState(false);
  const [otp, setOtp] = useState<{ name: string; password: string } | null>(null);
  const guestFilterActive = !!(typeFilter || roleFilter);
  const guestFilterCount = (typeFilter ? 1 : 0) + (roleFilter ? 1 : 0);
  const [guestFiltersOpen, setGuestFiltersOpen] = useState(guestFilterActive);
  const guestFilterSummary = [
    typeFilter ? categoryLabel(typeFilter) : null,
    roleFilter ? conferenceRoleLabel(roleFilter) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/transport")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );

  const sections = useMemo(
    () => sectionQueue(requests, search.q ?? ""),
    [requests, search.q],
  );
  const upcomingGuests = useMemo(() => {
    const list = guestQueue(requests, search.q ?? "", "upcoming", now);
    return list.filter((item) => guestMatchesFilters(item, deskFilters));
  }, [requests, search.q, now, legFilter, statusFilter, typeFilter, roleFilter]);
  const historyGuests = useMemo(() => {
    const list = guestQueue(requests, search.q ?? "", "history", now);
    return list.filter((item) => guestMatchesFilters(item, deskFilters));
  }, [requests, search.q, now, legFilter, statusFilter, typeFilter, roleFilter]);
  const filtering = !!(search.q || legFilter || statusFilter || typeFilter || roleFilter);
  const overdue = sections.needsCab.filter((t) => isOverdue(t.trip, now)).length;
  const nextNeeds = sections.needsCab.find((t) => !isOverdue(t.trip, now));
  const nextAssigned = sections.cabAssigned[0];
  const tiles: StatTile[] = [
    {
      id: "needs",
      label: "Need cab",
      value: sections.needsCab.length,
      tone: overdue > 0 ? "danger" : "attention",
      sub:
        overdue > 0
          ? `${overdue} overdue`
          : nextNeeds
            ? tripRelative(nextNeeds.trip.expected_at, now)
            : "All covered",
    },
    {
      id: "assigned",
      label: "Assigned",
      value: sections.cabAssigned.length,
      tone: "info",
      sub: nextAssigned ? `Next ${tripClock(nextAssigned.trip.expected_at)}` : "—",
    },
    {
      id: "guests",
      label: "Guests",
      value: upcomingGuests.length,
      tone: "success",
      sub: sections.noDrop.length ? `${sections.noDrop.length} need drop` : "Open requests",
    },
  ];

  const forbidden = error instanceof ApiError && error.failure === "forbidden";

  const onCreated = (request: TransportRequest) => {
    if (request.provisional_password) {
      setOtp({ name: request.guest_name, password: request.provisional_password });
    }
    void navigate({ to: "/transport/$requestId", params: { requestId: request.id } });
  };

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="transport" />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 sm:px-6 lg:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <DeskEyebrow accent="transport">Transport</DeskEyebrow>
          <h1 className="font-heading text-3xl tracking-tight">Cab desk</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            onClick={() => refetch()}
            disabled={isFetching}
            aria-label="Refresh"
          >
            {isFetching ? <Spinner /> : <RotateCw />}
          </Button>
          {canCreate ? (
            <Button
              type="button"
              className="hidden rounded-full lg:inline-flex"
              onClick={() => setCreating(true)}
            >
              <Plus data-icon="inline-start" />
              New
            </Button>
          ) : null}
        </div>
      </div>

      {isPending ? (
        <div className="grid grid-cols-3 gap-2">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : !error || requests.length > 0 ? (
        <StatTiles tiles={tiles} />
      ) : null}

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Tabs
            value={tab}
            onValueChange={(value) =>
              navigate({
                search: (s) => ({ ...s, tab: value as "upcoming" | "history" }),
                replace: true,
              })
            }
          >
            <TabsList>
              <TabsTrigger value="upcoming">
                Upcoming
                {!isPending ? (
                  <span className="ml-1.5 tabular-nums text-muted-foreground">
                    {upcomingGuests.length}
                  </span>
                ) : null}
              </TabsTrigger>
              <TabsTrigger value="history">
                History
                {!isPending ? (
                  <span className="ml-1.5 tabular-nums text-muted-foreground">
                    {historyGuests.length}
                  </span>
                ) : null}
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <SearchField
            value={query}
            onChange={(value) => {
              setQuery(value);
              writeQuery(value);
            }}
            placeholder="Guest, driver, plate…"
            label="Search transport"
            className="min-w-0 flex-1"
          />
        </div>

        <FilterRow
          label="Leg"
          options={LEGS.map((leg) => ({
            id: leg,
            label: legTitle(leg),
            activeClass:
              leg === "pickup"
                ? "border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500"
                : "border-violet-600 bg-violet-600 text-white dark:border-violet-500 dark:bg-violet-500",
          }))}
          selected={legFilter}
          onSelect={(id) =>
            navigate({
              search: (s) => ({
                ...s,
                leg: id === legFilter ? undefined : (id as TransportLeg),
              }),
              replace: true,
            })
          }
        />
        <FilterRow
          label="Status"
          options={LEG_STATUSES.map((status) => ({
            id: status,
            label: legStatusFilterLabel(status),
            activeClass:
              status === "SCHEDULED"
                ? "border-amber-600 bg-amber-500 text-amber-950"
                : status === "ALLOTTED"
                  ? "border-sky-600 bg-sky-500 text-white"
                  : status === "DONE"
                    ? "border-emerald-600 bg-emerald-500 text-white"
                    : "border-muted-foreground/50 bg-muted text-foreground",
          }))}
          selected={statusFilter}
          onSelect={(id) =>
            navigate({
              search: (s) => ({
                ...s,
                status: id === statusFilter ? undefined : (id as LegStatus),
              }),
              replace: true,
            })
          }
        />

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-expanded={guestFiltersOpen}
              onClick={() => setGuestFiltersOpen((open) => !open)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                guestFiltersOpen || guestFilterActive
                  ? "border-foreground bg-foreground text-background"
                  : "hover:bg-muted",
              )}
            >
              <Users className="size-3.5" aria-hidden />
              Guest filters
              {guestFilterCount > 0 ? (
                <span className="tabular-nums opacity-80">· {guestFilterCount}</span>
              ) : null}
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform",
                  guestFiltersOpen && "rotate-180",
                )}
                aria-hidden
              />
            </button>
            {!guestFiltersOpen && guestFilterSummary ? (
              <span className="truncate text-xs text-muted-foreground">{guestFilterSummary}</span>
            ) : null}
            {guestFilterActive ? (
              <button
                type="button"
                className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                onClick={() =>
                  navigate({
                    search: (s) => ({ ...s, type: undefined, role: undefined }),
                    replace: true,
                  })
                }
              >
                Clear
              </button>
            ) : null}
          </div>

          {guestFiltersOpen ? (
            <div className="flex flex-col gap-2 rounded-2xl border bg-card/60 px-3 py-3">
              <FilterRow
                label="Category"
                options={[
                  { id: "faculty", label: categoryLabel("faculty") },
                  { id: "student", label: categoryLabel("student") },
                  { id: "industry", label: categoryLabel("industry") },
                  { id: "other", label: categoryLabel("other") },
                ]}
                selected={typeFilter}
                onSelect={(id) =>
                  navigate({
                    search: (s) => ({
                      ...s,
                      type: id === typeFilter ? undefined : (id as StaffCategory),
                    }),
                    replace: true,
                  })
                }
              />
              <FilterRow
                label="Conference role"
                options={CONFERENCE_ROLES.map((role) => ({
                  id: role,
                  label: conferenceRoleLabel(role),
                }))}
                selected={roleFilter}
                onSelect={(id) =>
                  navigate({
                    search: (s) => ({
                      ...s,
                      role: id === roleFilter ? undefined : (id as ConferenceRole),
                    }),
                    replace: true,
                  })
                }
              />
            </div>
          ) : null}
        </div>
      </div>

      {isPending ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      ) : error && requests.length === 0 ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              {forbidden ? <ShieldAlert /> : <CarFront />}
            </EmptyMedia>
            <EmptyTitle>{forbidden ? "No access" : "Couldn't load the queue"}</EmptyTitle>
            <EmptyDescription>
              {forbidden
                ? "You need a transport desk membership to view requests."
                : error instanceof ApiError
                  ? error.message
                  : "Try again in a moment."}
            </EmptyDescription>
          </EmptyHeader>
          {!forbidden ? (
            <EmptyContent>
              <Button type="button" className="rounded-full" onClick={() => refetch()}>
                Try again
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : tab === "upcoming" ? (
        upcomingGuests.length === 0 ? (
          <Empty className="rounded-3xl border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">{filtering ? <SearchX /> : <CarFront />}</EmptyMedia>
              <EmptyTitle>{filtering ? "No matches" : "All clear"}</EmptyTitle>
              <EmptyDescription>
                {filtering
                  ? "Try another search or clear Leg / Status / Guest filters."
                  : "No open trips."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingGuests.map((item) => {
              const view = guestLegsForFilters(item, deskFilters);
              return (
                <GuestQueueCard
                  key={item.request.id}
                  item={item}
                  now={now}
                  legs={view.legs}
                  showNeedsDrop={view.showNeedsDrop}
                />
              );
            })}
          </div>
        )
      ) : historyGuests.length === 0 ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">{filtering ? <SearchX /> : <CarFront />}</EmptyMedia>
            <EmptyTitle>{filtering ? "No matches" : "No history yet"}</EmptyTitle>
            {filtering ? (
              <EmptyDescription>
                Try another search or clear Leg / Status / Guest filters.
              </EmptyDescription>
            ) : null}
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {historyGuests.map((item) => {
            const view = guestLegsForFilters(item, deskFilters);
            return (
              <GuestQueueCard
                key={item.request.id}
                item={item}
                now={now}
                legs={view.legs}
                showNeedsDrop={view.showNeedsDrop}
              />
            );
          })}
        </div>
      )}

      {canCreate ? (
        <>
          <TransportRequestDialog
            open={creating}
            onOpenChange={setCreating}
            mode={{ kind: "desk-create", onCreated }}
          />
          {otp ? (
            <ProvisionalPasswordDialog
              open
              onOpenChange={(next) => {
                if (!next) setOtp(null);
              }}
              guestName={otp.name}
              password={otp.password}
            />
          ) : null}
          <button
            type="button"
            onClick={() => setCreating(true)}
            className={cn(
              "fixed right-4 bottom-[calc(var(--desk-nav-h,env(safe-area-inset-bottom))+1.25rem)] z-20 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg lg:hidden",
              "hover:bg-primary/90",
            )}
            aria-label="New request"
          >
            <Plus className="size-6" />
          </button>
        </>
      ) : null}
      </div>
    </div>
  );
}

function FilterRow({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: Array<{ id: string; label: string; activeClass?: string }>;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="mr-1 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      {options.map((option) => {
        const active = selected === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onSelect(option.id)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              active
                ? (option.activeClass ?? "border-foreground bg-foreground text-background")
                : "hover:bg-muted",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
