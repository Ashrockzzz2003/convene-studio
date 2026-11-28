import type { AiActionStatus } from "@/lib/ai-actions/types";

export type ApprovalDecision = {
  text: string;
  guidance: string;
};

/** What the chat sends after the human decides a pending AI action. */
export function approvalDecision(action: {
  id: string;
  summary: string;
  status: AiActionStatus;
  executed_status_code?: number | null;
  executed_response_body?: string | null;
}): ApprovalDecision | null {
  const summary = action.summary.trim() || "this action";
  const id = action.id;
  if (action.status === "EXECUTED") {
    return {
      text: "Approved",
      guidance: `The human approved "${summary}" (AI action ${id}). Call get_ai_action for ${id}. It has already executed. Tell them it's done in one or two sentences. If the execution response includes a created or updated record id, link that record. Do not propose the same write again. If their original request still has a later step that needs this record, propose that next write now. Ask any missing form choices first. Do not invent an id. If you propose that next write, stop after its approval link and do not add follow-up prompts. If nothing else was asked, end with exactly two short follow-up prompts for what to do next.`,
    };
  }
  if (action.status === "FAILED") {
    const code = action.executed_status_code ? ` The desk returned HTTP ${action.executed_status_code}.` : "";
    const detail = deskErrorDetail(action.executed_response_body);
    const reason = detail ? ` Desk response: ${detail}` : "";
    return {
      text: "Approved, but it failed",
      guidance: `The human approved "${summary}" (AI action ${id}), but execution failed.${code}${reason} Call get_ai_action for ${id}. Explain what went wrong in plain language and suggest how to fix it. Do not propose the same write again until they agree to the fix. End with exactly two short follow-up prompts.`,
    };
  }
  if (action.status === "REJECTED" || action.status === "CANCELLED") {
    const verb = action.status === "REJECTED" ? "rejected" : "cancelled";
    return {
      text: action.status === "REJECTED" ? "Rejected" : "Cancelled",
      guidance: `The human ${verb} "${summary}" (AI action ${id}). Nothing was executed. Confirm that in one sentence and suggest a different next step. End with exactly two short follow-up prompts.`,
    };
  }
  return null;
}

type SequencedAction = {
  id: string;
  summary: string;
  status: AiActionStatus;
  executed_status_code?: number | null;
  executed_response_body?: string | null;
};

/** Short desk error for the agent. Prefers a message field inside JSON. */
export function deskErrorDetail(body: string | null | undefined): string {
  const raw = body?.trim() ?? "";
  if (!raw) return "";
  let text = raw;
  try {
    text = messageFromBody(JSON.parse(raw) as unknown) || raw;
  } catch {
    text = raw;
  }
  return text.replace(/\s+/g, " ").trim().slice(0, 400);
}

function messageFromBody(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (!value || typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  if (typeof record.message === "string" && record.message.trim()) return record.message.trim();
  if (typeof record.error === "string" && record.error.trim()) return record.error.trim();
  if (record.error && typeof record.error === "object") {
    const nested = messageFromBody(record.error);
    if (nested) return nested;
  }
  if ("data" in record) {
    const nested = messageFromBody(record.data);
    if (nested) return nested;
  }
  return "";
}

/** One continue message for a reply that proposed several writes, once every card has been decided. */
export function sequenceDecision(actions: SequencedAction[]): ApprovalDecision | null {
  const decided = actions.filter((action) => approvalDecision(action));
  if (decided.length === 0) return null;
  if (actions.length === 1) return approvalDecision(actions[0]!);
  const lines = actions.map((action) => {
    const decision = approvalDecision(action);
    const summary = action.summary.trim() || "this action";
    if (!decision) {
      return `"${summary}" (${action.id}) was not completed. Call get_ai_action for ${action.id} before you mention it.`;
    }
    return decision.guidance;
  });
  return {
    text: decided
      .map((action) => approvalDecision(action)?.text ?? "")
      .filter((line) => line.length > 0)
      .join(". "),
    guidance: [
      "The human decided these AI actions in order. Treat them as one sequence.",
      ...lines.map((line) => `- ${line}`),
      "Call get_ai_action for each id before you describe it. Do not propose a write that already executed.",
      "If their original request still has a later step that needs a record id from an executed action in this sequence, propose that next write now. Ask any missing form choices first. Do not invent an id. If you propose it, stop after its approval link and do not add follow-up prompts.",
      "If nothing else was asked, confirm each outcome in one or two sentences, in this order, and end with exactly two short follow-up prompts.",
    ].join("\n"),
  };
}

/** A decided approval whose follow-up turn could not start because a reply was still running. */
let heldDecision: ApprovalDecision | null = null;
const heldListeners = new Set<() => void>();

export function holdApprovalDecision(decision: ApprovalDecision) {
  heldDecision = decision;
  for (const listener of heldListeners) listener();
}

export function peekHeldApprovalDecision() {
  return heldDecision;
}

export function takeHeldApprovalDecision() {
  const decision = heldDecision;
  heldDecision = null;
  for (const listener of heldListeners) listener();
  return decision;
}

export function subscribeHeldApproval(listener: () => void) {
  heldListeners.add(listener);
  return () => {
    heldListeners.delete(listener);
  };
}
