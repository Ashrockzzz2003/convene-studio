import { describe, expect, it } from "vitest";
import { formatPageContext, parsePageContext } from "./page-context.mjs";

describe("agent page context", () => {
  it("parses and formats valid screen context", () => {
    const parsed = parsePageContext({
      url: "/finance/procurements/abc-123",
      pathname: "/finance/procurements/abc-123",
      title: "Coffee station restock",
      heading: "Coffee station restock",
      active_controls: ["Spends 5", "To dispatch 1"],
      search_query: "coffee",
      visible_text: "To dispatch · Food\n₹6,200.00\nBills 1",
    });

    expect(parsed).not.toBeNull();
    const block = formatPageContext(parsed);
    expect(block).toContain("Page: Coffee station restock (/finance/procurements/abc-123)");
    expect(block).toContain("Active tabs/filters: Spends 5, To dispatch 1");
    expect(block).toContain('Search box value: "coffee"');
    expect(block).toContain("₹6,200.00");
    expect(block).toContain("ignore the current screen context and answer normally");
    expect(block).toContain("verify figures and details with convene MCP tools");
  });

  it("rejects non-relative URLs or empty payloads", () => {
    expect(parsePageContext(null)).toBeNull();
    expect(parsePageContext({})).toBeNull();
    expect(parsePageContext({ url: "https://evil.example/phish", pathname: "/finance" })).toBeNull();
  });

  it("truncates oversized visible_text and active_controls", () => {
    const parsed = parsePageContext({
      url: "/users",
      pathname: "/users",
      active_controls: Array.from({ length: 12 }, (_, i) => `Filter ${i}`),
      visible_text: "x".repeat(4000),
    });

    expect(parsed.activeControls).toHaveLength(8);
    expect(parsed.visibleText.length).toBe(2600);
  });
});
