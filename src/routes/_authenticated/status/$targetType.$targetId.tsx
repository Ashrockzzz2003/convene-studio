import { createFileRoute, redirect } from "@tanstack/react-router";
import { ArrowLeft, RotateCw, ShieldAlert } from "lucide-react";
import { z } from "zod";
import { StatusTimeline } from "@/components/status/status-timeline";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { can } from "@/lib/access";
import { useSession } from "@/lib/auth/session";
import { useStatusUpdates } from "@/lib/status/queries";
import { statusTargetLabel } from "@/lib/status/sections";
import {
  defaultOrgForTarget,
  isStatusTargetType,
  type StatusTargetType,
} from "@/lib/status/types";
import { useDocumentTitle } from "@/lib/use-document-title";

const searchSchema = z.object({
  orgId: z.string().optional().catch(undefined),
  title: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/status/$targetType/$targetId")({
  validateSearch: searchSchema,
  beforeLoad: ({ params }) => {
    if (!isStatusTargetType(params.targetType)) {
      throw redirect({ to: "/home", replace: true });
    }
  },
  component: StatusPage,
});

function StatusPage() {
  const { targetType: rawType, targetId } = Route.useParams();
  const search = Route.useSearch();
  const user = useSession();
  const targetType = rawType as StatusTargetType;
  const orgId = search.orgId || defaultOrgForTarget(targetType);
  const label = search.title?.trim() || statusTargetLabel(targetType);
  const query = useStatusUpdates(targetType, targetId, !!user && can(user, "status.read", orgId));

  useDocumentTitle(`Status · ${label}`);

  if (!user) return null;

  if (!can(user, "status.read", orgId)) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-6">
        <BackLink />
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlert />
            </EmptyMedia>
            <EmptyTitle>No access</EmptyTitle>
            <EmptyDescription>You don&apos;t have permission to read status here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-6 lg:py-10">
      <header className="flex flex-col gap-3">
        <BackLink />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Status · {statusTargetLabel(targetType)}
            </p>
            <h1 className="mt-1 font-heading text-3xl tracking-tight text-balance">{label}</h1>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0 rounded-full"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            aria-label="Refresh"
          >
            {query.isFetching ? <Spinner /> : <RotateCw />}
          </Button>
        </div>
      </header>

      <StatusTimeline user={user} orgId={orgId} targetType={targetType} targetId={targetId} />
    </div>
  );
}

function BackLink() {
  return (
    <button
      type="button"
      onClick={() => window.history.back()}
      className="-ml-2 flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      Back
    </button>
  );
}
