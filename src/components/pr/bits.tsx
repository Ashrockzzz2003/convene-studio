import { ExternalLink, FileText, Globe2, ImageIcon, Shield } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { Tone } from "@/components/desk/kit";
import { toneBg } from "@/components/desk/kit";
import type { Attachment, Poster, Reviewer } from "@/lib/poster/types";
import {
  audienceTypeLabel,
  findGlobalApproval,
  globalApprovalBanner,
  isGlobalApprovalReason,
  needsPrAdmin,
  personLabel,
  posterTypeLabel,
  primaryArtwork,
  primaryFromAttachments,
  statusLabel,
  workflowTone,
} from "@/lib/poster/sections";
import { cn } from "cn";

export {
  workflowTone,
  statusLabel,
  posterTypeLabel,
  primaryArtwork,
  primaryFromAttachments,
  needsPrAdmin,
};

export function ArtworkStage({
  attachments,
  version,
  isLatest = true,
  className,
  emptyAction,
  onBackToLatest,
}: {
  attachments: Attachment[];
  /** Head or previewed version number. */
  version?: number | null;
  isLatest?: boolean;
  className?: string;
  emptyAction?: ReactNode;
  onBackToLatest?: () => void;
}) {
  const primary = primaryFromAttachments(attachments);

  const versionBadge =
    typeof version === "number" ? (
      <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
        <span className="rounded-full bg-black/65 px-2.5 py-1 font-heading text-xs tabular-nums tracking-wide text-white ring-1 ring-white/20 backdrop-blur-sm">
          v{version}
          {isLatest ? " · latest" : ""}
        </span>
        {!isLatest && onBackToLatest ? (
          <button
            type="button"
            onClick={onBackToLatest}
            className="rounded-full bg-black/65 px-2.5 py-1 text-xs text-teal-200 ring-1 ring-white/20 backdrop-blur-sm hover:bg-black/80"
          >
            Back to latest
          </button>
        ) : null}
      </div>
    ) : null;

  if (!primary) {
    return (
      <div
        className={cn(
          "relative flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-3xl border border-dashed bg-muted/20 px-6 py-12 text-center",
          className,
        )}
      >
        {versionBadge}
        <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <ImageIcon className="size-6" />
        </span>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">No artwork yet</p>
          <p className="max-w-xs text-xs text-pretty text-muted-foreground">
            Upload the poster file being reviewed — images show here; PDFs open in a new tab.
          </p>
        </div>
        {emptyAction}
      </div>
    );
  }

  if (primary.kind === "IMAGE" && primary.download_url) {
    return (
      <div
        className={cn(
          "relative overflow-hidden rounded-3xl border bg-slate-950 shadow-sm",
          className,
        )}
      >
        {versionBadge}
        <img
          src={primary.download_url}
          alt={primary.name || "Artwork"}
          className="mx-auto max-h-[min(70vh,560px)] w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative flex min-h-[180px] flex-col items-center justify-center gap-3 rounded-3xl border bg-card px-6 py-10",
        className,
      )}
    >
      {versionBadge}
      <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <FileText className="size-6" />
      </span>
      <p className="text-sm font-medium">{primary.name}</p>
      {primary.download_url ? (
        <a
          href={primary.download_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm text-teal-800 underline-offset-4 hover:underline dark:text-teal-300"
        >
          Open file
          <ExternalLink className="size-3.5" />
        </a>
      ) : null}
    </div>
  );
}

export function ArtworkThumb({
  poster,
  className,
}: {
  poster: Poster;
  className?: string;
}) {
  const art = primaryArtwork(poster);
  if (art?.kind === "IMAGE" && art.download_url) {
    return (
      <img
        src={art.download_url}
        alt=""
        className={cn("size-12 shrink-0 rounded-xl object-cover ring-1 ring-border", className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground ring-1 ring-border",
        className,
      )}
    >
      {art ? <FileText className="size-5" /> : <ImageIcon className="size-5" />}
    </span>
  );
}

function chipTone(status: Reviewer["status"]): Tone {
  switch (status) {
    case "APPROVED":
      return "success";
    case "REJECTED":
      return "danger";
    case "SKIPPED":
      return "info";
    default:
      return "muted";
  }
}

export function ReviewerChips({
  poster,
  onRemove,
  canRemove,
}: {
  poster: Poster;
  onRemove?: (userId: string) => void;
  canRemove?: boolean;
}) {
  const waiting = needsPrAdmin(poster) && poster.status === "IN_REVIEW";
  const global =
    poster.status === "IN_REVIEW" || poster.status === "APPROVED"
      ? findGlobalApproval(poster.reviewers, personLabel)
      : null;

  return (
    <div className="flex flex-col gap-2">
      {global ? (
        <p className="inline-flex items-center gap-1.5 text-xs text-emerald-800 dark:text-emerald-300">
          <Globe2 className="size-3.5 shrink-0" />
          {globalApprovalBanner(global)}
        </p>
      ) : waiting ? (
        <p className="inline-flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300">
          <Shield className="size-3.5" />
          Needs Design admin approval
        </p>
      ) : null}
      {poster.reviewers.length === 0 && !waiting && !global ? (
        <p className="text-xs text-muted-foreground">No reviewers yet.</p>
      ) : null}
      {poster.reviewers.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {poster.reviewers.map((reviewer) => (
            <li key={`${reviewer.user_id}-${reviewer.kind}`}>
              <ReviewerChip
                reviewer={reviewer}
                onRemove={
                  canRemove &&
                  reviewer.kind === "OPTIONAL" &&
                  reviewer.status === "PENDING" &&
                  onRemove
                    ? () => onRemove(reviewer.user_id)
                    : undefined
                }
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ReviewerChip({
  reviewer,
  onRemove,
}: {
  reviewer: Reviewer;
  onRemove?: () => void;
}) {
  const tone = chipTone(reviewer.status);
  const global = isGlobalApprovalReason(reviewer.reason);
  const statusBit =
    reviewer.status === "SKIPPED"
      ? global
        ? "skipped · global"
        : "skipped"
      : reviewer.status === "APPROVED" && global
        ? "global"
        : reviewer.kind === "PR_ADMIN"
          ? "Design"
          : "opt";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-muted/70 py-1 pr-2 pl-1.5 text-xs",
        reviewer.status === "PENDING" && "ring-1 ring-border",
        global && reviewer.status === "APPROVED" && "ring-1 ring-emerald-500/40",
      )}
    >
      <span className={cn("size-1.5 rounded-full", toneBg[tone])} />
      <span className="max-w-[10rem] truncate font-medium">
        {personLabel(reviewer)}
      </span>
      <span className="text-muted-foreground">{statusBit}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          className="ml-0.5 rounded-full px-1 text-muted-foreground hover:text-foreground"
          aria-label={`Remove ${personLabel(reviewer)}`}
        >
          ×
        </button>
      ) : null}
    </span>
  );
}

export function PosterMetaLine({
  poster,
  showVersion = true,
}: {
  poster: Poster;
  showVersion?: boolean;
}) {
  const bits = [
    posterTypeLabel(poster.poster_type),
    poster.poster_type === "ID_CARD" && poster.audience_type
      ? audienceTypeLabel(poster.audience_type)
      : null,
    poster.venue_name || null,
    poster.event_name || null,
    showVersion ? `v${poster.version}` : null,
  ].filter(Boolean);
  return <span className="text-xs text-muted-foreground">{bits.join(" · ")}</span>;
}

/** Clickable venue / event crumbs for the poster header. */
export function PosterPlaceLinks({ poster }: { poster: Poster }) {
  if (!poster.venue_id && !poster.event_id) {
    return <span className="text-xs text-muted-foreground">Not linked to a venue</span>;
  }

  return (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
      {poster.venue_id ? (
        <Link
          to="/hub/venues/$venueId"
          params={{ venueId: poster.venue_id }}
          className="font-medium text-foreground/80 underline-offset-2 hover:underline"
        >
          {poster.venue_name || "Venue"}
        </Link>
      ) : null}
      {poster.event_id && poster.venue_id ? (
        <>
          <span aria-hidden>·</span>
          <Link
            to="/hub/venues/$venueId/events/$eventId"
            params={{ venueId: poster.venue_id, eventId: poster.event_id }}
            className="font-medium text-foreground/80 underline-offset-2 hover:underline"
          >
            {poster.event_name || "Event"}
          </Link>
        </>
      ) : poster.event_name ? (
        <>
          <span aria-hidden>·</span>
          <span>{poster.event_name}</span>
        </>
      ) : null}
    </span>
  );
}
