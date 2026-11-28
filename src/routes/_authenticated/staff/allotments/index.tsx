import { useDebouncedCallback } from "@tanstack/react-pacer";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  ClipboardList,
  Pencil,
  Plus,
  RotateCw,
  SearchX,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { CreateAllotmentDialog, EditAllotmentDialog } from "@/components/staff/allotment-dialog";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { HubBackLink } from "@/components/desk/hub-back-link";
import {
  SearchField,
  SectionLabel,
  type StatTile,
  StatTiles,
  StatusRail,
  ToneDot,
  toneText,
} from "@/components/desk/kit";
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
import {
  canStaffWriteAnywhere,
  ORG_IDS,
  type OrgSlug,
  slugForOrgId,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { labelForPerson, type User } from "@/lib/auth/types";
import { getEvent } from "@/lib/events/api";
import { eventKeys } from "@/lib/events/queries";
import {
  allotmentTone,
  allotmentWindowLabel,
  deskStats,
  groupPeopleWithAllotments,
  linkedStatusTarget,
  statusLabel,
  targetLabel,
  type PersonAllotmentGroup,
} from "@/lib/staff-allotment/sections";
import type { StaffAllotment } from "@/lib/staff-allotment/types";
import { useStaffAllotments } from "@/lib/staff-allotment/queries";
import { useStaffList } from "@/lib/staff/queries";
import { deskName, roleLabel } from "@/lib/staff/sections";
import type { StaffUser } from "@/lib/staff/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { venueDetailQuery } from "@/lib/venues/queries";
import { cn } from "cn";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  venueId: z.string().optional().catch(undefined),
  eventId: z.string().optional().catch(undefined),
  org: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/staff/allotments/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!canStaffWriteAnywhere(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: AllotmentsPage,
});

function AllotmentsPage() {
  useDocumentTitle("People");
  const user = useSession();
  return user ? <PeoplePlaceHome user={user} /> : null;
}

function PeoplePlaceHome({ user }: { user: User }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const canWrite = canStaffWriteAnywhere(user);

  const venueQuery = useQuery({
    ...venueDetailQuery(search.venueId ?? ""),
    enabled: !!search.venueId,
  });
  const eventQuery = useQuery({
    queryKey: eventKeys.detail(search.eventId ?? ""),
    queryFn: ({ signal }) => getEvent(search.eventId!, signal),
    enabled: !!search.eventId,
  });

  const orgSlug =
    (search.org as OrgSlug | undefined) ||
    (venueQuery.data?.org_id ? slugForOrgId(venueQuery.data.org_id) : undefined);
  const orgId = orgSlug ? ORG_IDS[orgSlug] : venueQuery.data?.org_id;

  const filters = search.eventId
    ? { eventId: search.eventId, venueId: search.venueId, orgId }
    : search.venueId
      ? { venueId: search.venueId, orgId }
      : orgId
        ? { orgId }
        : {};

  const hasScope = !!(search.venueId || search.eventId || orgId);
  const allotmentsQuery = useStaffAllotments(filters, hasScope);
  const staffQuery = useStaffList(undefined, !!orgId);
  const [query, setQuery] = useState(search.q ?? "");
  const [creating, setCreating] = useState(false);
  const [assignUserId, setAssignUserId] = useState<string | undefined>();
  const [editing, setEditing] = useState<StaffAllotment | null>(null);

  const openAssign = (userId?: string) => {
    setAssignUserId(userId);
    setCreating(true);
  };

  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/staff/allotments")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );

  const placeLabel = search.eventId
    ? eventQuery.data?.name || "this event"
    : search.venueId
      ? venueQuery.data?.name || "this venue"
      : orgSlug
        ? deskName(orgSlug)
        : null;

  const deskPeople = useMemo(() => {
    const people = staffQuery.data ?? [];
    if (!orgId) return people;
    return people.filter((p) => p.orgs.some((o) => o.org_id === orgId));
  }, [staffQuery.data, orgId]);

  const grouped = useMemo(
    () =>
      groupPeopleWithAllotments(staffQuery.data ?? [], allotmentsQuery.data ?? [], orgId, {
        query: search.q ?? "",
        includeUnassigned: true,
      }),
    [staffQuery.data, allotmentsQuery.data, orgId, search.q],
  );

  const stats = deskStats(allotmentsQuery.data ?? [], deskPeople.length);
  const canAssign = canWrite && !!orgId && !!(search.venueId || search.eventId);
  const canEdit = canWrite && !!orgId;
  const forbidden =
    allotmentsQuery.error instanceof ApiError && allotmentsQuery.error.failure === "forbidden";
  const needsScope = !hasScope;
  const loading = hasScope && (allotmentsQuery.isPending || staffQuery.isPending);
  const hasRows =
    grouped.withWork.length > 0 ||
    grouped.unassigned.length > 0 ||
    grouped.orphans.length > 0;

  const tiles: StatTile[] = [
    {
      id: "people",
      label: "People",
      value: deskPeople.length,
      tone: "info",
      sub: placeLabel ? `On ${placeLabel}` : "Desk members",
    },
    {
      id: "active",
      label: "Active",
      value: stats.active,
      tone: "attention",
      sub: "On shift now",
    },
    {
      id: "upcoming",
      label: "Upcoming",
      value: stats.upcoming,
      tone: "muted",
      sub: "Scheduled",
    },
  ];

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="staff" />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10">
      <header className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <HubBackLink
              venueId={search.venueId ?? eventQuery.data?.venue_id}
              eventId={search.eventId}
            />
            {!search.venueId && !search.eventId ? (
              <Link
                to="/home"
                className="-ml-2 mb-2 flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                Home
              </Link>
            ) : null}
            <DeskEyebrow accent="staff" earlyAccess>
              People
            </DeskEyebrow>
            <h1 className="font-heading text-3xl tracking-tight">On this place</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {placeLabel
                ? `Desk members and their work on ${placeLabel}.`
                : "Desk members and assigned work in one place."}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="rounded-full"
              onClick={() => {
                void allotmentsQuery.refetch();
                void staffQuery.refetch();
              }}
              disabled={allotmentsQuery.isFetching || staffQuery.isFetching}
              aria-label="Refresh"
            >
              {allotmentsQuery.isFetching || staffQuery.isFetching ? <Spinner /> : <RotateCw />}
            </Button>
            {canAssign ? (
              <Button
                type="button"
                className="hidden rounded-full sm:inline-flex"
                onClick={() => openAssign()}
              >
                <Plus data-icon="inline-start" />
                Assign
              </Button>
            ) : null}
          </div>
        </div>

        {!needsScope && !loading && !forbidden ? <StatTiles tiles={tiles} /> : null}
        {!needsScope ? (
          <SearchField
            value={query}
            onChange={(value) => {
              setQuery(value);
              writeQuery(value);
            }}
            placeholder="Search people or work…"
            label="Search people"
          />
        ) : null}
      </header>

      {needsScope ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>Pick a venue</EmptyTitle>
            <EmptyDescription>
              Open People from a Hub venue to see who is on that desk and what they are working on.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" className="rounded-full" render={<Link to="/hub" />}>
              Go to Hub
            </Button>
          </EmptyContent>
        </Empty>
      ) : loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      ) : allotmentsQuery.error && !allotmentsQuery.data ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">{forbidden ? <ShieldAlert /> : <ClipboardList />}</EmptyMedia>
            <EmptyTitle>{forbidden ? "No access" : "Couldn't load people"}</EmptyTitle>
            <EmptyDescription>
              {forbidden
                ? "You need staff.read on this desk."
                : allotmentsQuery.error instanceof ApiError
                  ? allotmentsQuery.error.message
                  : "Try again in a moment."}
            </EmptyDescription>
          </EmptyHeader>
          {!forbidden ? (
            <EmptyContent>
              <Button type="button" className="rounded-full" onClick={() => allotmentsQuery.refetch()}>
                Try again
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : !hasRows ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">{search.q ? <SearchX /> : <Users />}</EmptyMedia>
            <EmptyTitle>{search.q ? "No matches" : "No one on this desk yet"}</EmptyTitle>
            <EmptyDescription>
              {search.q
                ? "Try another search."
                : canAssign
                  ? "Assign work to a desk member, or add people from the org directory."
                  : "Nobody is listed for this place yet."}
            </EmptyDescription>
          </EmptyHeader>
          {canAssign && !search.q ? (
            <EmptyContent>
              <Button type="button" className="rounded-full" onClick={() => openAssign()}>
                Assign work
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="flex flex-col gap-6">
          {grouped.withWork.length > 0 ? (
            <section className="flex flex-col gap-3">
              <SectionLabel count={grouped.withWork.length}>On assignment</SectionLabel>
              <ul className="flex flex-col gap-3">
                {grouped.withWork.map((group) => (
                  <li key={group.person.id}>
                    <PersonWorkCard
                      group={group}
                      sessionEmail={user.email}
                      orgId={orgId}
                      venueId={search.venueId}
                      eventId={search.eventId}
                      orgSlug={orgSlug}
                      canEdit={canEdit}
                      onEdit={setEditing}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {grouped.unassigned.length > 0 ? (
            <section className="flex flex-col gap-3">
              <SectionLabel tone="muted" count={grouped.unassigned.length}>
                Available on desk
              </SectionLabel>
              <ul className="flex flex-col gap-2">
                {grouped.unassigned.map((group) => (
                  <li key={group.person.id}>
                    <PersonIdleRow
                      person={group.person}
                      sessionEmail={user.email}
                      orgId={orgId}
                      venueId={search.venueId}
                      eventId={search.eventId}
                      orgSlug={orgSlug}
                      canAssign={canAssign}
                      onAssign={() => openAssign(group.person.id)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {grouped.orphans.length > 0 ? (
            <section className="flex flex-col gap-3">
              <SectionLabel tone="muted" count={grouped.orphans.length}>
                Unlinked assignments
              </SectionLabel>
              <ul className="flex flex-col gap-2">
                {grouped.orphans.map((item) => (
                  <li key={item.id}>
                    <AllotmentRow
                      item={item}
                      venueId={search.venueId}
                      eventId={search.eventId}
                      orgSlug={orgSlug}
                      canEdit={canEdit}
                      onEdit={() => setEditing(item)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}

      {canAssign || canEdit ? (
        <>
          {canAssign ? (
            <CreateAllotmentDialog
              open={creating}
              onOpenChange={(open) => {
                setCreating(open);
                if (!open) setAssignUserId(undefined);
              }}
              orgId={orgId!}
              venueId={search.venueId}
              eventId={search.eventId}
              people={staffQuery.data ?? []}
              defaultUserId={assignUserId}
            />
          ) : null}
          {canEdit ? (
            <EditAllotmentDialog
              open={!!editing}
              onOpenChange={(open) => {
                if (!open) setEditing(null);
              }}
              allotment={editing}
              orgId={orgId!}
              venueId={search.venueId}
              eventId={search.eventId}
              people={staffQuery.data ?? []}
            />
          ) : null}
          {canAssign ? (
            <button
              type="button"
              onClick={() => openAssign()}
              className={cn(
                "fixed right-4 bottom-[calc(var(--desk-nav-h,env(safe-area-inset-bottom))+var(--agent-dock-h,0px)+1.25rem)] z-20 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg sm:hidden",
              )}
              aria-label="Assign work"
            >
              <Plus className="size-6" />
            </button>
          ) : null}
        </>
      ) : null}
      </div>
    </div>
  );
}

function PersonWorkCard({
  group,
  sessionEmail,
  orgId,
  venueId,
  eventId,
  orgSlug,
  canEdit,
  onEdit,
}: {
  group: PersonAllotmentGroup;
  sessionEmail: string;
  orgId?: string;
  venueId?: string;
  eventId?: string;
  orgSlug?: OrgSlug;
  canEdit: boolean;
  onEdit: (item: StaffAllotment) => void;
}) {
  const { person, allotments, activeCount, upcomingCount } = group;
  const role = orgId
    ? person.orgs.find((o) => o.org_id === orgId)?.role
    : person.orgs[0]?.role;

  return (
    <article className="overflow-hidden rounded-2xl border bg-card">
      <Link
        to="/staff/$userId"
        params={{ userId: person.id }}
        search={{ venueId, eventId, org: orgSlug, tab: "work" }}
        className="flex items-start justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40"
      >
        <div className="min-w-0">
          <p className="font-medium text-balance">{labelForPerson(person, sessionEmail)}</p>
          <p className="truncate text-sm text-muted-foreground">{person.email}</p>
          {role ? (
            <p className="mt-1 text-xs text-muted-foreground">{roleLabel(role)}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted-foreground">
          {activeCount > 0 ? (
            <span className="inline-flex items-center gap-1.5">
              <ToneDot tone="attention" />
              {activeCount} active
            </span>
          ) : null}
          {upcomingCount > 0 ? (
            <span className="inline-flex items-center gap-1.5">
              <ToneDot tone="info" />
              {upcomingCount} upcoming
            </span>
          ) : null}
        </div>
      </Link>
      <ul className="border-t divide-y">
        {allotments.map((item) => (
          <li key={item.id} className="relative">
            <AllotmentRow
              item={item}
              nested
              venueId={venueId}
              eventId={eventId}
              orgSlug={orgSlug}
              canEdit={canEdit}
              onEdit={() => onEdit(item)}
            />
          </li>
        ))}
      </ul>
    </article>
  );
}

function PersonIdleRow({
  person,
  sessionEmail,
  orgId,
  venueId,
  eventId,
  orgSlug,
  canAssign,
  onAssign,
}: {
  person: StaffUser;
  sessionEmail: string;
  orgId?: string;
  venueId?: string;
  eventId?: string;
  orgSlug?: OrgSlug;
  canAssign: boolean;
  onAssign: () => void;
}) {
  const role = orgId
    ? person.orgs.find((o) => o.org_id === orgId)?.role
    : person.orgs[0]?.role;

  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3">
      <Link
        to="/staff/$userId"
        params={{ userId: person.id }}
        search={{ venueId, eventId, org: orgSlug, tab: "work" }}
        className="min-w-0 flex-1 transition-colors hover:opacity-80"
      >
        <p className="font-medium text-balance">{labelForPerson(person, sessionEmail)}</p>
        <p className="truncate text-sm text-muted-foreground">
          {role ? `${roleLabel(role)} · ` : null}
          {person.email}
        </p>
      </Link>
      {canAssign ? (
        <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={onAssign}>
          Assign
        </Button>
      ) : null}
    </div>
  );
}

function AllotmentRow({
  item,
  nested = false,
  venueId,
  eventId,
  orgSlug,
  canEdit = false,
  onEdit,
}: {
  item: StaffAllotment;
  nested?: boolean;
  venueId?: string;
  eventId?: string;
  orgSlug?: OrgSlug;
  canEdit?: boolean;
  onEdit?: () => void;
}) {
  const windowLabel = allotmentWindowLabel(item.start_at, item.end_at);
  const tone = allotmentTone(item.status);
  const linked = linkedStatusTarget(item);

  return (
    <div
      className={cn(
        "relative",
        nested ? "bg-background/40" : "overflow-hidden rounded-2xl border bg-card",
      )}
    >
      {!nested ? (
        <StatusRail tone={tone} className="inset-y-0 w-1 rounded-none" />
      ) : null}
      <Link
        to="/staff/allotments/$allotmentId"
        params={{ allotmentId: item.id }}
        search={{ venueId, eventId, org: orgSlug }}
        className={cn(
          "flex flex-col gap-1 py-3 pr-4 transition-colors hover:bg-muted/40",
          nested ? "pl-4" : "pl-5",
        )}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className={cn("inline-flex items-center gap-1.5 font-medium", toneText[tone])}>
            <ToneDot tone={tone} />
            {statusLabel(item.status)}
          </span>
          <span className="text-muted-foreground" aria-hidden>
            ·
          </span>
          <span className="text-muted-foreground">{targetLabel(item.target_type)}</span>
          {linked ? (
            <>
              <span className="text-muted-foreground" aria-hidden>
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Activity className="size-3" />
                Status
              </span>
            </>
          ) : null}
        </div>
        <p className="font-medium text-balance">{item.title}</p>
        {item.description ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
        ) : null}
        {windowLabel ? <p className="text-xs text-muted-foreground">{windowLabel}</p> : null}
      </Link>
      {canEdit && onEdit ? (
        <div
          className={cn(
            "flex justify-end border-t border-border/60 py-1.5 pr-3",
            nested ? "pl-4" : "pl-5",
          )}
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 rounded-full"
            onClick={onEdit}
          >
            <Pencil data-icon="inline-start" />
            Edit
          </Button>
        </div>
      ) : null}
    </div>
  );
}
