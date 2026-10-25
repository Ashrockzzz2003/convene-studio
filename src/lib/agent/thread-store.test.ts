import { describe, expect, it } from "vitest";
import { loadThread, saveThread } from "@/lib/agent/thread-store";

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

describe("thread store", () => {
  it("restores the same chain and transcript for one person", () => {
    const storage = memory();
    saveThread(
      "user-1",
      {
        chain: { id: "interaction_1", environmentId: "env_1" },
        turns: [
          {
            id: "q",
            role: "user",
            text: "What is the pool balance?",
            a2ui: [],
            steps: [],
            followups: [],
          },
          {
            id: "a",
            role: "agent",
            text: "The pool is ₹169,615.",
            a2ui: [],
            steps: [{ index: 0, title: "Calling procurement_summary", body: "{}", state: "done" }],
            followups: ["Show the spends"],
          },
        ],
      },
      storage,
    );

    expect(loadThread("user-1", storage)).toMatchObject({
      chain: { id: "interaction_1", environmentId: "env_1" },
      turns: [
        { id: "q", text: "What is the pool balance?" },
        { id: "a", text: "The pool is ₹169,615.", followups: ["Show the spends"] },
      ],
    });
    expect(loadThread("user-2", storage).turns).toEqual([]);
  });

  it("drops a chain id the server would reject", () => {
    const storage = memory();
    storage.setItem(
      "convene.agent.thread.user-1",
      JSON.stringify({ chain: { id: "bad id", environmentId: "env_1" }, turns: [] }),
    );
    expect(loadThread("user-1", storage).chain).toEqual({ id: "", environmentId: "env_1" });
  });
});
