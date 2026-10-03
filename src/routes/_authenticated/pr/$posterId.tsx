import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  History,
  MessageSquare,
  Pencil,
  RotateCw,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { DeskAtmosphere } from "@/components/desk/atmosphere";
import {
  ConfirmDialog,
  SectionLabel,
  StatusRail,
  StickyActions,
  ToneDot,
} from "@/components/desk/kit";
import {
  ArtworkStage,
  PosterPlaceLinks,
  ReviewerChips,
  posterTypeLabel,
  statusLabel,
  workflowTone,
} from "@/components/pr/bits";
import { audienceTypeLabel } from "@/lib/poster/sections";
import {
  AddReviewersDialog,
  PosterFormDialog,
  RejectPosterDialog,
  UploadArtworkDialog,
} from "@/components/pr/dialogs";
import { StatusLinkButton } from "@/components/status/status-link";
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
import { Textarea } from "@/components/ui/textarea";
import {
  canActOnPosterReview,
  canPosterComment,
  canPosterWrite,
  canRejectPoster,
  isGeneral,
  isSuper,
  needsPr,
  ORG_IDS,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import {
  useAddPosterComment,
  useApprovePoster,
  useCancelPoster,
  usePoster,
  usePosterVersions,
  useRemoveOptionalReviewer,
  useSubmitPoster,
} from "@/lib/poster/queries";
import { formatRelative } from "@/lib/format";
import { placeSearch } from "@/lib/hub-nav";
import { buildActivityFeed, hasArtwork, versionPreview } from "@/lib/poster/sections";
import {
  canEditPoster,
  canUploadArtwork,
  isTerminal,
  type Poster,
} from "@/lib/poster/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";
import { z } from "zod";

const searchSchema = z.object({
  venueId: z.string().optional().catch(undefined),
  eventId: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/pr/$posterId")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsPr(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: PosterDetailPage,
});

function PosterDetailPage() {
  const { posterId } = Route.useParams();
  const search = Route.useSearch();
  const user = useSession();
  const query = usePoster(posterId);
  useDocumentTitle(query.data?.title ?? "Poster");

  if (!user) return null;

  // Only preserve Hub place filters from the URL — never invent them from the
  // poster's own venue/event (that would trap Back into a scoped list).
  const place = placeSearch({
    venueId: search.venueId,
    eventId: search.eventId,
  });

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="pr" />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 pb-16 sm:px-6 lg:py-10">
        <nav className="flex items-center gap-1 text-sm text-muted-foreground">
          <Link
            to="/pr"
            search={place}
            className="inline-flex items-center gap-1.5 hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Design
          </Link>
        </nav>

        {query.isPending ? (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-56 rounded-3xl" />
            <Skeleton className="h-32 rounded-3xl" />
          </div>
        ) : query.error || !query.data ? (
          <DetailError error={query.error} onRetry={() => query.refetch()} place={place} />
        ) : (
          <DetailView
            user={user}
            poster={query.data}
            refreshing={query.isFetching}
            onRefresh={() => query.refetch()}
          />
        )}
      </div>
    </div>
  );
}

function DetailError({
  error,
  onRetry,
  place,
}: {
  error: unknown;
  onRetry: () => void;
  place: { venueId?: string; eventId?: string };
}) {
  const forbidden = error instanceof ApiError && error.failure === "forbidden";
  const missing = error instanceof ApiError && error.failure === "not-found";
  return (
    <Empty className="rounded-3xl border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ShieldAlert />
        </EmptyMedia>
        <EmptyTitle>
          {missing ? "Poster not found" : forbidden ? "No access" : "Couldn't load poster"}
        </EmptyTitle>
        <EmptyDescription>
          {error instanceof ApiError ? error.message : "Try again in a moment."}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex gap-2">
        <Button
          variant="outline"
          className="rounded-full"
          render={<Link to="/pr" search={place} />}
        >
          Back
        </Button>
        <Button type="button" className="rounded-full" onClick={onRetry}>
          Try again
        </Button>
      </EmptyContent>
    </Empty>
  );
}

function shortWhen(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function DetailView({
  user,
  poster,
  refreshing,
  onRefresh,
}: {
  user: User;
  poster: Poster;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const canWrite = canPosterWrite(user);
  const canComment = canPosterComment(user);
  const canApprove =
    poster.status === "IN_REVIEW" && canActOnPosterReview(user, poster.reviewers);
  const canReject = canRejectPoster(user, poster);
  const approveGlobally = canApprove && (isSuper(user) || isGeneral(user));
  const canUpload = canWrite && canUploadArtwork(poster.status);
  const [comment, setComment] = useState("");
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reviewersOpen, setReviewersOpen] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  /** null = always show head (latest). */
  const [previewVersion, setPreviewVersion] = useState<number | null>(null);

  // After upload/edit bumps the head, snap the stage back to latest.
  useEffect(() => {
    setPreviewVersion(null);
  }, [poster.version]);

  const submit = useSubmitPoster(poster.id);
  const approve = useApprovePoster(poster.id);
  const cancel = useCancelPoster(poster.id);
  const addComment = useAddPosterComment(poster.id);
  const removeReviewer = useRemoveOptionalReviewer(poster.id);
  const versionsQuery = usePosterVersions(poster.id, showVersions || previewVersion != null);

  const feed = useMemo(
    () =>
      buildActivityFeed({
        reviewers: poster.reviewers,
        comments: poster.comments,
        timeline: poster.timeline,
      }),
    [poster],
  );

  const hasArt = hasArtwork(poster);
  const canManageReviewers = canWrite && !isTerminal(poster.status);

  const sortedVersions = useMemo(() => {
    const rows = versionsQuery.data ?? [];
    return rows.slice().sort((a, b) => b.version - a.version);
  }, [versionsQuery.data]);

  const viewing =
    previewVersion != null
      ? (sortedVersions.find((v) => v.version === previewVersion) ?? poster)
      : poster;
  const isLatest = viewing.version === poster.version;
  const stageAttachments = viewing.attachments;

  return (
    <>
      <ArtworkStage
        attachments={stageAttachments}
        version={viewing.version}
        isLatest={isLatest}
        onBackToLatest={() => setPreviewVersion(null)}
        emptyAction={
          canUpload && isLatest ? (
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => setUploading(true)}
            >
              <Upload data-icon="inline-start" />
              Upload artwork
            </Button>
          ) : null
        }
      />

      <header className="relative overflow-hidden rounded-3xl border bg-card/95">
        <StatusRail
          tone={workflowTone(poster.status, canApprove)}
          className="inset-y-0 w-1.5 rounded-none"
        />
        <div className="flex flex-col gap-3 p-5 pl-6 sm:p-6 sm:pl-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <ToneDot tone={workflowTone(poster.status, canApprove)} />
                {statusLabel(poster.status)}
              </p>
              <h1 className="mt-1 font-heading text-2xl tracking-tight text-balance sm:text-3xl">
                {poster.title}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span>{posterTypeLabel(poster.poster_type)}</span>
                {poster.poster_type === "ID_CARD" && poster.audience_type ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>{audienceTypeLabel(poster.audience_type)}</span>
                  </>
                ) : null}
                <span aria-hidden>·</span>
                <PosterPlaceLinks poster={poster} />
                {!isLatest || poster.version > 1 ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>v{poster.version}</span>
                  </>
                ) : null}
              </p>
              {!isLatest ? (
                <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">
                  Previewing v{viewing.version}. Review actions still apply to latest (v
                  {poster.version}).
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <StatusLinkButton
                user={user}
                orgId={ORG_IDS.pr}
                targetType="poster"
                targetId={poster.id}
                title={poster.title}
                compact
              />
              {canWrite && canEditPoster(poster.status) ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="rounded-full"
                  aria-label="Edit poster"
                  onClick={() => setEditing(true)}
                >
                  <Pencil />
                </Button>
              ) : null}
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
          </div>

          {poster.details ? (
            <p className="text-sm text-pretty text-muted-foreground">{poster.details}</p>
          ) : null}

          {poster.rejection_reason ? (
            <p className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              {poster.rejection_reason}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            {canUpload ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setPreviewVersion(null);
                  setUploading(true);
                }}
              >
                <Upload data-icon="inline-start" />
                Upload artwork
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={() => setShowVersions((v) => !v)}
            >
              <History data-icon="inline-start" />
              {showVersions ? "Hide versions" : "Versions"}
            </Button>
          </div>
        </div>
      </header>

      {showVersions ? (
        <section className="flex flex-col gap-2">
          <SectionLabel count={sortedVersions.length || undefined}>Version history</SectionLabel>
          <p className="text-xs text-muted-foreground">
            Tap an older version to preview its artwork.
          </p>
          {versionsQuery.isPending ? (
            <Skeleton className="h-20 rounded-2xl" />
          ) : versionsQuery.error ? (
            <p className="text-sm text-muted-foreground">Couldn't load versions.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {sortedVersions.map((version) => {
                const selected =
                  (previewVersion == null && version.version === poster.version) ||
                  previewVersion === version.version;
                const latest = version.version === poster.version;
                const preview = versionPreview(version);
                return (
                  <li key={`${version.id}-v${version.version}`}>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewVersion(latest ? null : version.version)
                      }
                      className={cn(
                        "flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors hover:bg-muted/40",
                        selected && "border-teal-700/40 bg-teal-950/20",
                      )}
                    >
                      <span className="font-heading text-sm tabular-nums">
                        v{version.version}
                      </span>
                      {latest ? (
                        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
                          Latest
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                        {preview.fileName}
                      </span>
                      {preview.at ? (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatRelative(preview.at)}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <SectionLabel count={poster.reviewers.length}>Reviewers</SectionLabel>
          {canManageReviewers ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={() => setReviewersOpen(true)}
            >
              <UserPlus data-icon="inline-start" />
              Add
            </Button>
          ) : null}
        </div>
        <ReviewerChips
          poster={poster}
          canRemove={canManageReviewers}
          onRemove={(userId) =>
            removeReviewer.mutate(userId, {
              onSuccess: () => toast.success("Reviewer removed"),
              onError: () => toast.error("Couldn't remove reviewer"),
            })
          }
        />
      </section>

      <section className="flex flex-col gap-3">
        <SectionLabel>Activity</SectionLabel>
        {feed.length > 0 ? (
          <ol className="relative ml-3 flex flex-col gap-3 border-l border-border/70 pl-5">
            {feed.map((entry) =>
              entry.kind === "note" ? (
                <li key={entry.id} className="relative">
                  <span className="absolute top-2.5 -left-[1.9rem] flex size-5 items-center justify-center rounded-full bg-background ring-1 ring-border">
                    {entry.body === "Approved" ||
                    entry.body === "Global approval" ||
                    entry.body === "Rejected" ? (
                      <Check className="size-2.5 text-muted-foreground" />
                    ) : (
                      <MessageSquare className="size-2.5 text-muted-foreground" />
                    )}
                  </span>
                  <div className="rounded-2xl rounded-tl-sm bg-muted/60 px-3.5 py-2.5">
                    <p className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                      <span className="truncate font-medium text-foreground/80">
                        {entry.author}
                      </span>
                      <time dateTime={entry.at} className="shrink-0">
                        {shortWhen(entry.at)}
                      </time>
                    </p>
                    <p className="mt-1 text-sm text-pretty">{entry.body}</p>
                    {entry.detail ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">{entry.detail}</p>
                    ) : null}
                  </div>
                </li>
              ) : (
                <li
                  key={entry.id}
                  className="relative flex items-baseline justify-between gap-3 text-sm"
                >
                  <span className="absolute top-1.5 -left-[1.6rem] size-2 rounded-full bg-muted-foreground/40 ring-4 ring-background" />
                  <span className="min-w-0">
                    {entry.author ? (
                      <span className="mb-0.5 block truncate text-xs font-medium text-foreground/80">
                        {entry.author}
                      </span>
                    ) : null}
                    <span className="text-muted-foreground">{entry.body}</span>
                    {entry.detail ? (
                      <span className="block text-xs text-muted-foreground/80">
                        {entry.detail}
                      </span>
                    ) : null}
                  </span>
                  <time
                    dateTime={entry.at}
                    className="shrink-0 text-xs text-muted-foreground/70"
                  >
                    {shortWhen(entry.at)}
                  </time>
                </li>
              ),
            )}
          </ol>
        ) : null}
        {canComment ? (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const body = comment.trim();
              if (!body) return;
              addComment.mutate(body, {
                onSuccess: () => {
                  setComment("");
                  toast.success("Posted");
                },
                onError: () => toast.error("Couldn't post"),
              });
            }}
          >
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={1}
              placeholder="Note…"
              className="min-h-10 flex-1 resize-none"
            />
            <Button
              type="submit"
              size="sm"
              className="shrink-0 self-end rounded-full"
              disabled={addComment.isPending || !comment.trim()}
            >
              Post
            </Button>
          </form>
        ) : null}
      </section>

      <StickyActions>
        {(poster.status === "DRAFT" || poster.status === "REJECTED") && canWrite ? (
          <>
            <Button
              type="button"
              className="rounded-full"
              disabled={submit.isPending || !hasArt}
              onClick={() =>
                submit.mutate(undefined, {
                  onSuccess: () => toast.success("Submitted"),
                  onError: () => toast.error("Couldn't submit"),
                })
              }
            >
              <Send data-icon="inline-start" />
              Send for review
            </Button>
            {!hasArt ? (
              <p className="text-sm text-muted-foreground">Upload artwork first</p>
            ) : null}
          </>
        ) : null}

        {canApprove ? (
          <Button
            type="button"
            className="rounded-full"
            disabled={approve.isPending}
            onClick={() =>
              approve.mutate(undefined, {
                onSuccess: () =>
                  toast.success(approveGlobally ? "Approved globally" : "Approved"),
                onError: () => toast.error("Couldn't approve"),
              })
            }
          >
            <Check data-icon="inline-start" />
            {approveGlobally ? "Approve globally" : "Approve"}
          </Button>
        ) : null}

        {canReject ? (
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={() => setRejectOpen(true)}
          >
            <X data-icon="inline-start" />
            Reject
          </Button>
        ) : null}

        {canWrite && canEditPoster(poster.status) ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            disabled={cancel.isPending}
            aria-label="Cancel poster"
            onClick={() => setCancelOpen(true)}
          >
            <Trash2 />
          </Button>
        ) : null}

      </StickyActions>

      <PosterFormDialog open={editing} onOpenChange={setEditing} poster={poster} />
      <UploadArtworkDialog
        open={uploading}
        onOpenChange={setUploading}
        posterId={poster.id}
      />
      <RejectPosterDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        posterId={poster.id}
      />
      <AddReviewersDialog
        open={reviewersOpen}
        onOpenChange={setReviewersOpen}
        posterId={poster.id}
        excludeIds={poster.reviewers.map((r) => r.user_id)}
      />
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this poster?"
        description="It leaves the review queue. This can't be undone."
        confirmLabel="Cancel poster"
        pending={cancel.isPending}
        onConfirm={() =>
          cancel.mutate(undefined, {
            onSuccess: () => {
              setCancelOpen(false);
              toast.success("Cancelled");
            },
            onError: () => toast.error("Couldn't cancel"),
          })
        }
      />
    </>
  );
}
