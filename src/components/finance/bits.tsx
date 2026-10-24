import { ArrowRight, Check, Globe2, ShieldCheck, X } from "lucide-react";
import { type Step, Stepper, type Tone } from "@/components/desk/kit";
import {
  type ApprovalStep,
  approvalSteps,
  findGlobalApproval,
  formatAmount,
  globalApprovalBanner,
  coverageDetail,
  personLabel,
  settlementDetail,
  settlementLabel,
  verticalSkipped,
} from "@/lib/finance/sections";
import type {
  BillCoverage,
  Reviewer,
  ReviewSummary,
  SpendSettlement,
  WorkflowStatus,
} from "@/lib/finance/types";
import { cn } from "cn";

/**
 * Workflow → desk tone.
 * Amber = action on you · Sky = waiting on review · Emerald = approved ·
 * Red = rejected · Quiet = draft / cancelled.
 */
export function workflowTone(status: WorkflowStatus, needsReview = false): Tone {
  if (needsReview) return "attention";
  switch (status) {
    case "IN_REVIEW":
      return "info";
    case "APPROVED":
      return "success";
    case "REJECTED":
      return "danger";
    case "DRAFT":
    case "CANCELLED":
    default:
      return "muted";
  }
}

/**
 * Money state from the API. Green stays on the income tiles.
 * To dispatch is amber. Dispatched is red. Bills are a separate line.
 */
export function settlementPresentation(item: {
  settlement?: SpendSettlement | null;
  bill_coverage?: BillCoverage | null;
  dispatched_cents?: number | null;
  pending_dispatch_cents?: number | null;
  receipt_total_cents?: number | null;
}): {
  tone: Tone;
  label: string;
  detail: string;
  coverage: string | null;
} | null {
  const label = settlementLabel(item.settlement);
  const detail = settlementDetail(item);
  if (!label || !detail) return null;
  return {
    tone: item.settlement === "dispatched" ? "danger" : "attention",
    label,
    detail,
    coverage: coverageDetail(item),
  };
}

export function Amount({ cents, className }: { cents?: number | null; className?: string }) {
  return <span className={cn("tabular-nums font-medium", className)}>{formatAmount(cents)}</span>;
}

function toStep(step: ApprovalStep): Step {
  const global =
    !!step.reason &&
    (step.reason.toLowerCase().includes("global approval") ||
      step.reason.toLowerCase().includes("superseded by"));
  const hint =
    step.state === "failed"
      ? (step.reason ?? step.actor)
      : step.state === "done"
        ? global
          ? step.actor
            ? `Global · ${step.actor}`
            : "Global approval"
          : step.actor
        : step.state === "skipped"
          ? global
            ? step.actor
              ? `Skipped · global · ${step.actor}`
              : (step.reason ?? "Skipped · global")
            : (step.actor ?? step.reason ?? undefined)
          : undefined;
  return {
    id: step.key,
    label: step.label,
    state: step.state,
    icon:
      step.state === "done" ? (
        <Check strokeWidth={3} />
      ) : step.state === "failed" ? (
        <X strokeWidth={3} />
      ) : undefined,
    hint: hint ?? undefined,
  };
}

/**
 * Vertical desk → Finance. Drafts show the path a submit would take (`preview`);
 * a skipped vertical step gets a one-line reason so the shortcut is explicit.
 */
export function ReviewPipeline({
  item,
  preview,
}: {
  item: {
    status: WorkflowStatus;
    reviewers: Reviewer[];
    review_summary?: ReviewSummary | null;
    vertical_org_id?: string | null;
  };
  preview?: { verticalAdmin: boolean };
}) {
  const steps = approvalSteps(item, preview);
  if (!steps.length) return null;
  const isPreview = item.status === "DRAFT" || !item.reviewers.some((r) => r.kind === "MANDATORY");
  const skipped = verticalSkipped(steps);
  const vertical = steps.find((s) => s.kind === "vertical");
  // Only while the case is still under / finished with that override — not after reopen to draft.
  const global =
    item.status === "IN_REVIEW" || item.status === "APPROVED"
      ? findGlobalApproval(item.reviewers, personLabel)
      : null;

  return (
    <div className="flex flex-col gap-2.5">
      {isPreview ? (
        <p className="text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
          Approval on submit
        </p>
      ) : null}
      <Stepper steps={steps.map(toStep)} label="Approval path" />
      {global ? (
        <p className="flex items-center justify-center gap-1.5 text-xs text-emerald-800 dark:text-emerald-300">
          <Globe2 className="size-3.5 shrink-0" />
          {globalApprovalBanner(global)}
        </p>
      ) : skipped ? (
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          {isPreview
            ? `You hold ${vertical?.label ?? "desk"} admin — only finance needs to approve`
            : `Submitted by a ${vertical?.label ?? "desk"} admin — only finance approves`}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Inline "Hall → Finance" path preview. `verticalAdmin` means the signed-in user
 * holds that desk's org-admin membership (not platform/general privilege alone).
 */
export function ApprovalRoute({
  verticalName,
  verticalAdmin,
}: {
  verticalName: string;
  verticalAdmin: boolean;
}) {
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <span
        className={cn(
          "rounded-full border px-2 py-0.5",
          verticalAdmin && "border-dashed line-through decoration-muted-foreground/50 opacity-60",
        )}
      >
        {verticalName} admin
      </span>
      <ArrowRight className="size-3" aria-hidden />
      <span className="rounded-full border px-2 py-0.5 text-foreground/80">Finance</span>
      {verticalAdmin ? (
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
          You hold {verticalName} admin — finance only
        </span>
      ) : null}
    </p>
  );
}
