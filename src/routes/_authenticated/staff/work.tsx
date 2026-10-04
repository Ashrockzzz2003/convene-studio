import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ClipboardList, RotateCw, SearchX } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { SearchField, SectionLabel } from "@/components/desk/kit";
import { WorkAllotmentCard } from "@/components/staff/work-allotment-card";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  canStaffWriteAnywhere,
  needsWork,
  ORG_IDS,
  type OrgSlug,
} from "@/lib/access";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { useStaffList } from "@/lib/staff/queries";
import type { StaffUser } from "@/lib/staff/types";
import { useStaffAllotments } from "@/lib/staff-allotment/queries";
import {
  allotmentTone,
  allotmentsForPerson,
  groupAllotmentsByStatus,
  statusLabel,
} from "@/lib/staff-allotment/sections";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useDebouncedCallback } from "@tanstack/react-pacer";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  org: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/staff/work")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsWork(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: MyWorkPage,
});

function MyWorkPage() {
  useDocumentTitle("Work");
  const user = useSession();
  return user ? <MyWorkHome user={user} /> : null;
}

function MyWorkHome({ user }: { user: User }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const orgSlug = search.org as OrgSlug | undefined;
  const orgId = orgSlug ? ORG_IDS[orgSlug] : user.memberships[0]?.org_id;
  const canWrite = canStaffWriteAnywhere(user);

  const [query, setQuery] = useState(search.q ?? "");
  const writeQuery = useDebouncedCallback(
    (value: string) => {
      void navigate({
        search: (s) => ({ ...s, q: value.trim() || undefined }),
        replace: true,
      });
    },
    { wait: 200 },
  );

  const staffQuery = useStaffList(undefined, true);
  const me = useMemo(() => {
    const fromList = (staffQuery.data ?? []).find((p) => p.id === user.id);
    if (fromList) return fromList;
    // Fallback stub so allotmentsForPerson can match memberships once list loads.
    return {
      id: user.id,
      name: user.email,
      email: user.email,
      type: "faculty",
      conference_role: null,
      affiliation: null,
      is_general_admin: user.is_general_admin,
      is_platform_administrator: user.is_platform_administrator,
      demo_password: false,
      orgs: user.memberships.map((m) => ({
        org_id: m.org_id,
        org_slug: m.org_slug,
        role: m.role,
        member_id: undefined,
      })),
    } satisfies StaffUser;
  }, [staffQuery.data, user]);

  const allotmentsQuery = useStaffAllotments(
    { orgId, mine: true },
    !!orgId,
  );

  const mine = useMemo(() => {
    const rows = allotmentsQuery.data ?? [];
    // Prefer member_id match; fall back to full mine list from API.
    const byPerson = allotmentsForPerson(rows, me);
    const list = byPerson.length > 0 ? byPerson : rows;
    const q = (search.q ?? "").trim().toLowerCase();
    if (!q) return list;
    return list.filter((item) =>
      [item.title, item.description, item.status, item.target_type]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q)),
    );
  }, [allotmentsQuery.data, me, search.q]);

  const groups = useMemo(() => groupAllotmentsByStatus(mine), [mine]);

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="staff" />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 lg:py-10">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <DeskEyebrow accent="staff" earlyAccess className="mb-1">
              Work
            </DeskEyebrow>
            <h1 className="font-heading text-3xl tracking-tight">Your work</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Assignments on your desks. Open one to update status or post a note.
            </p>
            {canWrite ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Managing others?{" "}
                <Link to="/staff" className="font-medium text-foreground underline-offset-2 hover:underline">
                  Open People
                </Link>
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            onClick={() => allotmentsQuery.refetch()}
            disabled={allotmentsQuery.isFetching}
            aria-label="Refresh"
          >
            {allotmentsQuery.isFetching ? <Spinner /> : <RotateCw />}
          </Button>
        </header>

        <SearchField
          value={query}
          onChange={(value) => {
            setQuery(value);
            writeQuery(value);
          }}
          placeholder="Search your work…"
          label="Search work"
        />

        {allotmentsQuery.isPending || staffQuery.isPending ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
          </div>
        ) : mine.length === 0 ? (
          <Empty className="rounded-3xl border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {search.q ? <SearchX /> : <ClipboardList />}
              </EmptyMedia>
              <EmptyTitle>{search.q ? "No matches" : "Nothing assigned"}</EmptyTitle>
              <EmptyDescription>
                {search.q
                  ? "Try another title or status."
                  : "When a desk assigns you work, it will show up here."}
              </EmptyDescription>
            </EmptyHeader>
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
                      <WorkAllotmentCard item={item} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
