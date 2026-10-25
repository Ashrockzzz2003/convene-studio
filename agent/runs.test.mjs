import { describe, expect, it } from "vitest";
import { beginRun, finishRun, listRuns, noteText, stopRun } from "./runs.mjs";

describe("background runs", () => {
  it("keeps one running turn per chat and drops it when stopped", () => {
    const first = beginRun({ userId: "user-a", threadId: "chat-1", kind: "threads", title: "Pool", userText: "Pool" });
    expect(beginRun({ userId: "user-a", threadId: "chat-1", kind: "threads", title: "Pool", userText: "Again" })).toBeNull();
    noteText(first, "The pool ");
    expect(listRuns("user-a")[0]?.text).toBe("The pool ");
    expect(stopRun("user-a", "chat-1")).toBe(true);
    expect(first?.controller.signal.aborted).toBe(true);
    expect(listRuns("user-a")).toEqual([]);
  });

  it("keeps a finished answer for a returning page", () => {
    const run = beginRun({ userId: "user-b", threadId: "chat-2", kind: "threads", title: "Ready", userText: "Ready" });
    finishRun(run, { id: "bc-1", text: "ready", a2ui: [], followups: [], steps: [] });
    expect(listRuns("user-b")).toMatchObject([{ id: "chat-2", phase: "done", text: "ready", chainId: "bc-1" }]);
    expect(listRuns("user-b", Date.now() + 11 * 60 * 1000)).toEqual([]);
  });
});
