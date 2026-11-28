import { afterEach, describe, expect, it, vi } from "vitest";
import { dismissPromptBarAsk, notePromptBarVisit, promptBarAsk } from "@/lib/agent/prompt-bar";

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    clear: () => store.clear(),
  };
}

describe("prompt bar ask", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("waits until the second time the bar is seen", () => {
    const local = memoryStorage();
    const session = memoryStorage();
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", session);

    notePromptBarVisit();
    notePromptBarVisit();
    expect(promptBarAsk()).toBe(false);

    session.clear();
    notePromptBarVisit();
    expect(promptBarAsk()).toBe(true);

    dismissPromptBarAsk();
    expect(promptBarAsk()).toBe(false);
  });
});