import { describe, expect, it } from "vitest";
import { approvalDecision, sequenceDecision } from "@/lib/agent/approval-continue";

const action = {
  id: "0198c2d1-0000-7000-8000-0000000000aa",
  summary: "Create venue AB3",
  executed_status_code: null,
};

describe("approvalDecision", () => {
  it("asks the agent to confirm a successful write and offer next steps", () => {
    const decision = approvalDecision({ ...action, status: "EXECUTED", executed_status_code: 201 });
    expect(decision?.text).toBe("Approved");
    expect(decision?.guidance).toContain("get_ai_action");
    expect(decision?.guidance).toContain(action.id);
    expect(decision?.guidance).toContain("two short follow-up prompts");
  });

  it("asks the agent to explain a failed write", () => {
    const decision = approvalDecision({ ...action, status: "FAILED", executed_status_code: 422 });
    expect(decision?.text).toBe("Approved, but it failed");
    expect(decision?.guidance).toContain("HTTP 422");
  });

  it("passes the desk's error text back with a failed write", () => {
    const decision = approvalDecision({
      ...action,
      status: "FAILED",
      executed_status_code: 400,
      executed_response_body: JSON.stringify({ error: { message: "arrival time is in the past" } }),
    });
    expect(decision?.guidance).toContain("HTTP 400");
    expect(decision?.guidance).toContain("arrival time is in the past");
  });

  it("asks for a different next step when the human rejects", () => {
    expect(approvalDecision({ ...action, status: "REJECTED" })?.text).toBe("Rejected");
    expect(approvalDecision({ ...action, status: "CANCELLED" })?.text).toBe("Cancelled");
  });

  it("does not continue while the action is still pending or only expired", () => {
    expect(approvalDecision({ ...action, status: "PENDING" })).toBeNull();
    expect(approvalDecision({ ...action, status: "EXPIRED" })).toBeNull();
  });

  it("keeps a single decided action on the one-step wording", () => {
    const decision = sequenceDecision([{ ...action, status: "EXECUTED", executed_status_code: 201 }]);
    expect(decision?.text).toBe("Approved");
    expect(decision?.guidance).toContain("later step");
  });

  it("waits to describe a sequence until the decided steps are known, in order", () => {
    const decision = sequenceDecision([
      { ...action, status: "EXECUTED", executed_status_code: 201 },
      {
        id: "0198c2d1-0000-7000-8000-0000000000bb",
        summary: "Create the opening session",
        status: "REJECTED",
        executed_status_code: null,
      },
    ]);
    expect(decision?.text).toBe("Approved. Rejected");
    expect(decision?.guidance).toContain("one sequence");
    expect(decision?.guidance.indexOf(action.id)).toBeLessThan(
      decision?.guidance.indexOf("0198c2d1-0000-7000-8000-0000000000bb") ?? -1,
    );
    expect(decision?.guidance).toContain("later step");
  });

  it("does not continue a sequence that never left pending", () => {
    expect(sequenceDecision([{ ...action, status: "PENDING" }])).toBeNull();
    expect(sequenceDecision([{ ...action, status: "EXPIRED" }])).toBeNull();
  });
});
