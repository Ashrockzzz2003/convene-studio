/** Shared labels for platform/general admin “global approval” overrides. */

export function isGlobalApprovalReason(reason?: string | null): boolean {
  if (!reason?.trim()) return false;
  const r = reason.toLowerCase();
  return (
    r.includes("global approval") ||
    r.includes("superseded by platform") ||
    r.includes("superseded by general")
  );
}

export function globalApproverKind(reason?: string | null): "platform" | "general" | "global" {
  const r = (reason ?? "").toLowerCase();
  if (r.includes("platform")) return "platform";
  if (r.includes("general")) return "general";
  return "global";
}

export function globalApproverLabel(reason?: string | null): string {
  switch (globalApproverKind(reason)) {
    case "platform":
      return "Platform administrator";
    case "general":
      return "General administrator";
    default:
      return "Global approval";
  }
}

export type GlobalApprovalHit = {
  actor?: string;
  reason?: string | null;
  kind: "platform" | "general" | "global";
};

/**
 * Detect a global override from reviewer rows: an APPROVED decision tagged
 * as global, or remaining stages SKIPPED because of one.
 */
export function findGlobalApproval(
  reviewers: Array<{
    status: string;
    reason?: string | null;
    email?: string | null;
    name?: string | null;
    decided_at?: string | null;
  }>,
  personLabel: (p: { email?: string | null; name?: string | null }) => string,
): GlobalApprovalHit | null {
  const approved = reviewers.find(
    (r) => r.status === "APPROVED" && isGlobalApprovalReason(r.reason),
  );
  if (approved) {
    const actor = personLabel(approved);
    return {
      actor: actor === "Someone" ? undefined : actor,
      reason: approved.reason,
      kind: globalApproverKind(approved.reason),
    };
  }

  const skipped = reviewers.find(
    (r) => r.status === "SKIPPED" && isGlobalApprovalReason(r.reason),
  );
  if (!skipped) return null;

  // The actor who skipped remaining stages is usually the same user_id on the skip,
  // otherwise fall back to the most recent APPROVED mandatory/optional chip.
  const actorFromSkip = personLabel(skipped);
  const recentApproved = reviewers
    .filter((r) => r.status === "APPROVED" && r.decided_at)
    .toSorted(
      (a, b) =>
        new Date(b.decided_at!).getTime() - new Date(a.decided_at!).getTime(),
    )[0];
  const actor =
    actorFromSkip !== "Someone"
      ? actorFromSkip
      : recentApproved
        ? personLabel(recentApproved)
        : undefined;

  return {
    actor: actor === "Someone" ? undefined : actor,
    reason: skipped.reason,
    kind: globalApproverKind(skipped.reason),
  };
}

export function globalApprovalBanner(hit: GlobalApprovalHit): string {
  const who = hit.actor ? `${hit.actor}` : globalApproverLabel(hit.reason);
  const by =
    hit.kind === "platform"
      ? "platform admin"
      : hit.kind === "general"
        ? "general admin"
        : "global admin";
  if (hit.actor) return `Global approval by ${who} — remaining stages skipped`;
  return `Global approval by ${by} — remaining stages skipped`;
}
