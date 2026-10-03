import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ClipboardList,
  Pencil,
  Plus,
  RotateCw,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { SectionLabel } from "@/components/desk/kit";
import { CreateAllotmentDialog, EditAllotmentDialog } from "@/components/staff/allotment-dialog";
import { DemoPasswordActions } from "@/components/staff/demo-password-actions";
import { StaffMemberDialog } from "@/components/staff/member-dialog";
import { WorkAllotmentCard } from "@/components/staff/work-allotment-card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  canStaffWriteAnywhere,
  ORG_IDS,
  type OrgSlug,
  slugForOrgId,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { emailsMatch, labelForPerson, type User } from "@/lib/auth/types";
import { getStaff } from "@/lib/staff/api";
import { staffKeys, useStaffList } from "@/lib/staff/queries";
import {
  categoryLabel,
  conferenceRoleLabel,
  deskName,
  PLATFORM_ORG_LABEL,
  roleLabel,
  staffCategory,
} from "@/lib/staff/sections";
import type { StaffUser } from "@/lib/staff/types";
import { useStaffAllotments } from "@/lib/staff-allotment/queries";
import {
  allotmentTone,
  allotmentsForPerson,
  groupAllotmentsByStatus,
  statusLabel,
} from "@/lib/staff-allotment/sections";
import type { StaffAllotment } from "@/lib/staff-allotment/types";
import { useDocumentTitle } from "@/lib/use-document-title";

const searchSchema = z.object({
  venueId: z.string().optional().catch(undefined),
  eventId: z.string().optional().catch(undefined),
  org: z.string().optional().catch(undefined),
  tab: z.enum(["profile", "work"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/staff/$userId")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!canStaffWriteAnywhere(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: PersonDetailPage,
});

function PersonDetailPage() {
  const { userId } = Route.useParams();
  const search = Route.useSearch();
  const session = useSession();
  const personQuery = useQuery({
    queryKey: [...staffKeys.all, "detail", userId],
    queryFn: ({ signal }) => getStaff(userId, signal),
  });
  useDocumentTitle(personQuery.data?.name || personQuery.data?.email || "Person");

  if (!session) return null;

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="staff" />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10">
        {personQuery.isPending ? (
          <PersonSkeleton />
        ) : personQuery.error || !personQuery.data ? (
          <Empty className="rounded-3xl border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {personQuery.error instanceof ApiError &&
                personQuery.error.failure === "forbidden" ? (
                  <ShieldAlert />
                ) : (
                  <Users />
                )}
              </EmptyMedia>
              <EmptyTitle>Couldn't load this person</EmptyTitle>
              <EmptyDescription>
                {personQuery.error instanceof ApiError
                  ? personQuery.error.message
                  : "They may have been removed."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button type="button" className="rounded-full" onClick={() => personQuery.refetch()}>
                Try again
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <PersonView
            user={session}
            person={personQuery.data}
            venueId={search.venueId}
            eventId={search.eventId}
            orgSlug={search.org as OrgSlug | undefined}
            tab={search.tab ?? ((search.venueId || search.eventId) ? "work" : "profile")}
            onRefresh={() => personQuery.refetch()}
            refreshing={personQuery.isFetching}
          />
        )}
      </div>
    </div>
  );
}

function PersonView({
  user,
  person,
  venueId,
  eventId,
  orgSlug,
  tab,
  onRefresh,
  refreshing,
}: {
  user: User;
  person: StaffUser;
  venueId?: string;
  eventId?: string;
  orgSlug?: OrgSlug;
  tab: "profile" | "work";
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const navigate = useNavigate({ from: Route.fullPath });
  const canWrite = canStaffWriteAnywhere(user);
  const [editingPerson, setEditingPerson] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editingAllotment, setEditingAllotment] = useState<StaffAllotment | null>(null);
  const category = staffCategory(person);

  const primaryOrgId =
    (orgSlug && ORG_IDS[orgSlug]) ||
    person.orgs.find((o) => o.org_id)?.org_id ||
    person.orgs[0]?.org_id;

  const filters = venueId
    ? { venueId, orgId: primaryOrgId }
    : primaryOrgId
      ? { orgId: primaryOrgId }
      : {};

  const allotmentsQuery = useStaffAllotments(filters, !!primaryOrgId || !!venueId);
  const staffQuery = useStaffList(undefined, !!primaryOrgId);
  const theirAllotments = useMemo(
    () => allotmentsForPerson(allotmentsQuery.data ?? [], person),
    [allotmentsQuery.data, person],
  );
  const groups = useMemo(() => groupAllotmentsByStatus(theirAllotments), [theirAllotments]);

  const peopleBackSearch = {
    venueId,
    eventId,
    org: orgSlug || (primaryOrgId ? slugForOrgId(primaryOrgId) : undefined),
  };
  const fromPlace = !!(venueId || eventId);
  const canAssign = canWrite && !!primaryOrgId;
  const canEdit = canWrite && !!primaryOrgId;
  const isSelf = emailsMatch(user.email, person.email);

  const setTab = (next: "profile" | "work") => {
    void navigate({
      search: (s) => ({ ...s, tab: next }),
      replace: true,
    });
  };

  return (
    <>
      <header className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {fromPlace ? (
              <Link
                to="/staff/allotments"
                search={peopleBackSearch}
                className="-ml-2 mb-2 flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                People
              </Link>
            ) : (
              <Link
                to="/staff"
                search={orgSlug ? { org: orgSlug } : {}}
                className="-ml-2 mb-2 flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                Directory
              </Link>
            )}
            <DeskEyebrow accent="staff" earlyAccess className="mb-1">
              {categoryLabel(category)}
              {person.is_general_admin ? " · General admin" : ""}
              {isSelf ? " · You" : ""}
            </DeskEyebrow>
            <h1 className="font-heading text-3xl tracking-tight text-balance">
              {labelForPerson(person, user.email)}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{person.email}</p>
            {person.affiliation || person.conference_role ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {[
                  person.affiliation,
                  person.conference_role ? conferenceRoleLabel(person.conference_role) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0 rounded-full"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh"
          >
            {refreshing ? <Spinner /> : <RotateCw />}
          </Button>
        </div>

        <Tabs value={tab} onValueChange={(value) => setTab(value as "profile" | "work")}>
          <TabsList>
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="work">
              Work
              {!allotmentsQuery.isPending ? (
                <span className="ml-1.5 tabular-nums text-muted-foreground">
                  {theirAllotments.length}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="mt-5 flex flex-col gap-5">
            {person.demo_password ? (
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                Demo login account
              </p>
            ) : null}

            {person.orgs.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {person.is_general_admin ? (
                  <li className="rounded-full border bg-muted/40 px-3 py-1 text-xs font-medium">
                    {PLATFORM_ORG_LABEL}
                  </li>
                ) : null}
                {person.orgs.map((org) => (
                  <li
                    key={`${org.org_id}-${org.role}`}
                    className="rounded-full border bg-muted/40 px-3 py-1 text-xs font-medium"
                  >
                    {deskName(org.org_slug)} · {roleLabel(org.role)}
                  </li>
                ))}
              </ul>
            ) : person.is_general_admin ? (
              <ul className="flex flex-wrap gap-2">
                <li className="rounded-full border bg-muted/40 px-3 py-1 text-xs font-medium">
                  {PLATFORM_ORG_LABEL}
                </li>
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No desk memberships yet.</p>
            )}

            {canWrite && person.demo_password ? <DemoPasswordActions person={person} /> : null}

            {canWrite ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => setEditingPerson(true)}
                >
                  <Pencil data-icon="inline-start" />
                  Edit person
                </Button>
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="work" className="mt-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionLabel count={theirAllotments.length}>
                {isSelf ? "Your work" : fromPlace ? "Work here" : "Their work"}
              </SectionLabel>
              {canAssign ? (
                <Button
                  type="button"
                  size="sm"
                  className="rounded-full"
                  onClick={() => setCreating(true)}
                >
                  <Plus data-icon="inline-start" />
                  Assign
                </Button>
              ) : null}
            </div>

            {allotmentsQuery.isPending ? (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-20 rounded-2xl" />
                <Skeleton className="h-20 rounded-2xl" />
              </div>
            ) : theirAllotments.length === 0 ? (
              <Empty className="rounded-3xl border bg-card">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ClipboardList />
                  </EmptyMedia>
                  <EmptyTitle>No work yet</EmptyTitle>
                  <EmptyDescription>
                    {fromPlace
                      ? "Nothing assigned on this place yet."
                      : isSelf
                        ? "When you're assigned venue or event work, it shows up here."
                        : "Assign venue or event work to this person."}
                  </EmptyDescription>
                </EmptyHeader>
                {canAssign ? (
                  <EmptyContent>
                    <Button type="button" className="rounded-full" onClick={() => setCreating(true)}>
                      Assign work
                    </Button>
                  </EmptyContent>
                ) : null}
              </Empty>
            ) : (
              <div className="flex flex-col gap-5">
                {groups.map((group) => (
                  <div key={group.status} className="flex flex-col gap-2">
                    <SectionLabel tone={allotmentTone(group.status)} count={group.items.length}>
                      {statusLabel(group.status)}
                    </SectionLabel>
                    <ul className="flex flex-col gap-2">
                      {group.items.map((item) => (
                        <li key={item.id}>
                          <WorkAllotmentCard
                            item={item}
                            canEdit={canEdit}
                            onEdit={() => setEditingAllotment(item)}
                            back={{
                              venueId,
                              eventId,
                              org: peopleBackSearch.org,
                              userId: person.id,
                            }}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </header>

      {canWrite ? (
        <StaffMemberDialog
          open={editingPerson}
          onOpenChange={setEditingPerson}
          editing={person}
          onProvisioned={() => undefined}
        />
      ) : null}

      {canAssign && primaryOrgId ? (
        <CreateAllotmentDialog
          open={creating}
          onOpenChange={setCreating}
          orgId={primaryOrgId}
          venueId={venueId}
          eventId={eventId}
          people={staffQuery.data ?? [person]}
          defaultUserId={person.id}
        />
      ) : null}

      {canEdit && primaryOrgId ? (
        <EditAllotmentDialog
          open={!!editingAllotment}
          onOpenChange={(open) => {
            if (!open) setEditingAllotment(null);
          }}
          allotment={editingAllotment}
          orgId={primaryOrgId}
          venueId={venueId}
          eventId={eventId}
          people={staffQuery.data ?? [person]}
        />
      ) : null}
    </>
  );
}

function PersonSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-24 rounded-2xl" />
    </div>
  );
}
