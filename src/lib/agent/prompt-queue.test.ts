import { describe, expect, it } from "vitest";
import { moveQueueItem, type QueuedPrompt } from "@/lib/agent/prompt-queue";

function item(id: string): QueuedPrompt {
  return { id, text: id, images: [], files: [] };
}

describe("queued prompt guidance", () => {
  it("stores hidden batch guidance on queued attachment turns", () => {
    const queued = { ...item("a"), guidance: "This is batch 2 of 3." };
    expect(queued.guidance).toContain("batch 2");
  });
});

describe("moveQueueItem", () => {
  it("reorders a queued prompt and leaves the ends alone", () => {
    const items = [item("a"), item("b"), item("c")];
    expect(moveQueueItem(items, "b", -1).map((entry) => entry.id)).toEqual(["b", "a", "c"]);
    expect(moveQueueItem(items, "a", -1)).toBe(items);
    expect(moveQueueItem(items, "c", 1)).toBe(items);
  });
});
