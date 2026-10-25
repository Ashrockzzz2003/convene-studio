import { describe, expect, it } from "vitest";
import { transcriptFor, type LiveTurn } from "@/lib/agent/live-runs";

const saved: LiveTurn[] = [
  {
    id: "u1",
    role: "user",
    text: "Earlier",
    images: [],
    a2ui: [],
    files: [],
    steps: [],
    followups: [],
  },
  {
    id: "a1",
    role: "agent",
    text: "Done earlier",
    images: [],
    a2ui: [],
    files: [],
    steps: [],
    followups: [],
  },
];

describe("transcriptFor", () => {
  it("appends the question that is still running", () => {
    const turns = transcriptFor(saved, {
      id: "chat",
      userText: "Pool balance",
      text: "Checking",
      steps: [],
      a2ui: [],
      followups: [],
      phase: "running",
    });
    expect(turns.map((turn) => turn.text)).toEqual(["Earlier", "Done earlier", "Pool balance", "Checking"]);
  });

  it("uses the saved thread once the answer is stored", () => {
    const earlier = saved[0];
    const answered = saved[1];
    if (!earlier || !answered) throw new Error("fixture");
    const stored: LiveTurn[] = [
      earlier,
      answered,
      { ...earlier, id: "u2", text: "Pool balance" },
      { ...answered, id: "a2", text: "The pool has ₹1." },
    ];
    const turns = transcriptFor(stored, {
      id: "chat",
      userText: "Pool balance",
      text: "The pool has ₹1.",
      steps: [],
      a2ui: [],
      followups: [],
      phase: "done",
    });
    expect(turns).toBe(stored);
  });
});