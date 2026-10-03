import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  MoreHorizontal,
  Pencil,
  Play,
  RotateCcw,
  RotateCw,
  ShieldAlert,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { SectionLabel, StatusRail, ToneDot, toneText } from "@/components/desk/kit";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { EditAllotmentDialog } from "@/components/staff/allotment-dialog";
import { StatusTimeline } from "@/components/status/status-timeline";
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
  can,
  canStaffWriteAnywhere,
  needsWork,
  slugForOrgId,
  type OrgSlug,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { emailsMatch, labelForPerson, type User } from "@/lib/auth/types";
import {
  useStaffAllotment,
  useStaffAllotments,
  useUpdateStaffAllotment,
} from "@/lib/staff-allotment/queries";
import {
  allotmentTone,
  allotmentWindowLabel,
  indexPeopleByMemberId,
  linkedStatusTarget,
  statusLabel,
  targetLabel,
} from "@/lib/staff-allotment/sections";
import {
  type AllotmentStatus,
  type StaffAllotment,
} from "@/lib/staff-allotment/types";
import { useStaffList } from "@/lib/staff/queries";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

const searchSchema = z.object({
  venueId: z.string().optional().catch(undefined),
  eventId: z.string().optional().catch(undefined),
  org: z.string().optional().catch(undefined),
  /** When opened from a person profile, return there instead of the People list. */
  userId: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/staff/allotments/$allotmentId")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsWork(context.user) && !canStaffWriteAnywhere(context.user)) {
      throw redirect({ to: "/home", replace: true });
    }
  },
  component: AllotmentDetailPage,
});

function AllotmentDetailPage() {
  const { allotmentId } = Route.useParams();
  const search = Route.useSearch();
  const user = useSession();
  const query = useStaffAllotment(allotmentId);
  useDocumentTitle(query.data?.title ?? "Work item");

  if (!user) return null;

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="staff" />
      <div className="relative mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10">
        {query.isPending ? (
          <DetailSkeleton />
        ) : query.error || !query.data ? (
          <Empty className="rounded-3xl border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {query.error instanceof ApiError && query.error.failure === "forbidden" ? (
                  <ShieldAlert />
                ) : (
                  <ClipboardList />
                )}
              </EmptyMedia>
              <EmptyTitle>Couldn't load this work item</EmptyTitle>
              <EmptyDescription>
                {query.error instanceof ApiError
                  ? query.error.message
                  : "It may have been removed."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button type="button" className="rounded-full" onClick={() => query.refetch()}>
                Try again
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <AllotmentDetail
            user={user}
            allotment={query.data}
            back={search}
            onRefresh={() => query.refetch()}
            refreshing={query.isFetching}
          />
        )}
      </div>
    </div>
  );
}

/** One clear next step for the current workflow state. */
function primaryWorkflowAction(
  status: string,
): { next: AllotmentStatus; label: string; icon: typeof Play } | null {
  switch (status.toLowerCase()) {
    case "upcoming":
      return { next: "active", label: "Start", icon: Play };
    case "active":
      return { next: "done", label: "Mark done", icon: CheckCircle2 };
    case "done":
    case "cancelled":
      return { next: "upcoming", label: "Reopen", icon: RotateCcw };
    default:
      return null;
  }
}

function AllotmentDetail({
  user,
  allotment,
  back,
  onRefresh,
  refreshing,
}: {
  user: User;
  allotment: StaffAllotment;
  back: {
    venueId?: string;
    eventId?: string;
    org?: string;
    userId?: string;
  };
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const canWrite = canStaffWriteAnywhere(user) && can(user, "staff.write", allotment.org_id);
  const canNotify = can(user, "notify.read", allotment.org_id);
  const statusTarget = linkedStatusTarget(allotment);
  const canReadStatus = !!statusTarget && can(user, "status.read", statusTarget.orgId);
  const [editing, setEditing] = useState(false);
  const update = useUpdateStaffAllotment(allotment.id);
  const staffQuery = useStaffList(undefined, canWrite);
  const mineQuery = useStaffAllotments(
    { orgId: allotment.org_id, mine: true },
    !!allotment.org_id,
  );
  const peopleByMember = useMemo(
    () => indexPeopleByMemberId(staffQuery.data ?? []),
    [staffQuery.data],
  );
  const assignee = peopleByMember.get(allotment.org_member_id);
  // Members lack staff.write — assignee (or mine list) can still Start / Mark done.
  const isAssignee =
    emailsMatch(assignee?.email, user.email) ||
    assignee?.id === user.id ||
    (mineQuery.data?.some((row) => row.id === allotment.id) ?? false);
  const canUpdateStatus = canWrite || isAssignee;
  const orgSlug = (back.org as OrgSlug | undefined) || slugForOrgId(allotment.org_id);
  const windowLabel = allotmentWindowLabel(allotment.start_at, allotment.end_at);
  const tone = allotmentTone(allotment.status);
  const primary = canUpdateStatus ? primaryWorkflowAction(allotment.status) : null;
  const fromPlace = !!(back.venueId || back.eventId);
  const fromPerson = !!back.userId;
  const showWorkBack = needsWork(user) && !fromPlace && !fromPerson && !canStaffWriteAnywhere(user);
  const placeSearch = {
    venueId: back.venueId,
    eventId: back.eventId,
    org: orgSlug,
  };
  const assigneeLabel = assignee
    ? labelForPerson(assignee, user.email)
    : isAssignee
      ? "You"
      : null;

  const setStatus = (status: AllotmentStatus) => {
    if (status === allotment.status.toLowerCase()) return;
    update.mutate(
      { status },
      {
        onSuccess: () => toast.success(`Marked ${statusLabel(status).toLowerCase()}`),
        onError: (error) =>
          toast.error(error instanceof ApiError ? error.message : "Couldn't update status"),
      },
    );
  };

  return (
    <>
      <header className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {fromPerson ? (
              <Link
                to="/staff/$userId"
                params={{ userId: back.userId! }}
                search={{ ...placeSearch, tab: "work" }}
                className="-ml-2 mb-2 flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                Person
              </Link>
            ) : fromPlace ? (
              <Link
                to="/staff/allotments"
                search={placeSearch}
                className="-ml-2 mb-2 flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                People
              </Link>
            ) : showWorkBack ? (
              <Link
                to="/staff/work"
                className="-ml-2 mb-2 flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                Work
              </Link>
            ) : (
              <Link
                to="/staff"
                search={orgSlug ? { org: orgSlug } : {}}
                className="-ml-2 mb-2 flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                People
              </Link>
            )}
            <DeskEyebrow accent="staff" earlyAccess className="mb-1">
              {showWorkBack ? "Work" : "Assignment"} · {targetLabel(allotment.target_type)}
            </DeskEyebrow>
            <h1 className="font-heading text-3xl tracking-tight text-balance">{allotment.title}</h1>
            {allotment.description ? (
              <p className="mt-2 text-sm text-pretty text-muted-foreground">
                {allotment.description}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1">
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
            {canWrite || canNotify ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="rounded-full"
                      aria-label="More actions"
                    />
                  }
                >
                  <MoreHorizontal />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-44">
                  {canWrite ? (
                    <DropdownMenuItem onClick={() => setEditing(true)}>
                      <Pencil />
                      Edit details
                    </DropdownMenuItem>
                  ) : null}
                  {canWrite && allotment.status.toLowerCase() !== "cancelled" ? (
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={update.isPending}
                      onClick={() => setStatus("cancelled")}
                    >
                      Cancel work
                    </DropdownMenuItem>
                  ) : null}
                  {canWrite && canNotify ? <DropdownMenuSeparator /> : null}
                  {canNotify ? (
                    <DropdownMenuItem disabled>Notify · coming soon</DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border bg-card">
          <StatusRail tone={tone} className="inset-y-0 w-1 rounded-none" />
          <div className="flex flex-col gap-3 py-4 pr-4 pl-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className={cn("inline-flex items-center gap-1.5 font-medium", toneText[tone])}>
                  <ToneDot tone={tone} />
                  {statusLabel(allotment.status)}
                </span>
                <span className="text-muted-foreground">{targetLabel(allotment.target_type)}</span>
              </div>
              {assigneeLabel ? (
                <p className="text-sm text-muted-foreground">
                  Assigned to{" "}
                  {canWrite && assignee ? (
                    <Link
                      to="/staff/$userId"
                      params={{ userId: assignee.id }}
                      search={{ ...placeSearch, tab: "work" }}
                      className="font-medium text-foreground underline-offset-2 hover:underline"
                    >
                      {assigneeLabel}
                    </Link>
                  ) : (
                    <span className="font-medium text-foreground">{assigneeLabel}</span>
                  )}
                </p>
              ) : null}
              {windowLabel ? (
                <p className="text-xs text-muted-foreground">{windowLabel}</p>
              ) : null}
            </div>
            {primary ? (
              <Button
                type="button"
                className="shrink-0 rounded-full"
                disabled={update.isPending}
                onClick={() => setStatus(primary.next)}
              >
                <primary.icon data-icon="inline-start" />
                {primary.label}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <section className="flex flex-col gap-3">
        <div>
          <SectionLabel>Updates</SectionLabel>
          {statusTarget && canReadStatus ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Shared on the linked {targetLabel(statusTarget.type).toLowerCase()}.
            </p>
          ) : null}
        </div>
        {statusTarget && canReadStatus ? (
          <StatusTimeline
            user={user}
            orgId={statusTarget.orgId}
            targetType={statusTarget.type}
            targetId={statusTarget.id}
            compact
          />
        ) : statusTarget && !canReadStatus ? (
          <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            You don&apos;t have permission to read status on this desk.
          </p>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-4 py-10 text-center">
            <Activity className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Status isn&apos;t available for this kind of work yet.
            </p>
          </div>
        )}
      </section>

      {canWrite ? (
        <EditAllotmentDialog
          open={editing}
          onOpenChange={setEditing}
          allotment={allotment}
          orgId={allotment.org_id}
          people={staffQuery.data ?? (assignee ? [assignee] : [])}
        />
      ) : null}
    </>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-40 rounded-2xl" />
    </div>
  );
}
