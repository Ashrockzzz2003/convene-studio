import { describe, expect, it } from "vitest";
import { capturePageContext, pageContextLabel, trimVisibleLines } from "@/lib/agent/page-context";

type FakeNode = {
  nodeType: number;
  tagName?: string;
  textContent: string;
  className?: string;
  attrs?: Record<string, string>;
  value?: string;
  type?: string;
  children?: FakeNode[];
  parentElement?: FakeNode | null;
  getAttribute?: (name: string) => string | null;
  hasAttribute?: (name: string) => boolean;
  getBoundingClientRect?: () => { top: number; bottom: number; width: number; height: number };
};

function el(
  tagName: string,
  opts: { className?: string; attrs?: Record<string, string>; value?: string; type?: string; children?: Array<FakeNode | string> } = {},
): FakeNode {
  const node: FakeNode = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    textContent: "",
    className: opts.className ?? "",
    attrs: opts.attrs ?? {},
    value: opts.value,
    type: opts.type,
    children: [],
    parentElement: null,
    getAttribute(name: string) {
      return this.attrs?.[name] ?? null;
    },
    hasAttribute(name: string) {
      return Boolean(this.attrs && name in this.attrs);
    },
    getBoundingClientRect() {
      return { top: 0, bottom: 0, width: 0, height: 0 };
    },
  };
  for (const child of opts.children ?? []) {
    if (typeof child === "string") {
      node.children!.push({ nodeType: 3, textContent: child, parentElement: node });
    } else {
      child.parentElement = node;
      node.children!.push(child);
    }
  }
  node.textContent = node.children!.map((c) => c.textContent).join(" ");
  return node;
}

function makeFakeDocument(main: FakeNode, title: string) {
  function allElements(root: FakeNode): FakeNode[] {
    const out: FakeNode[] = [];
    for (const child of root.children ?? []) {
      if (child.nodeType === 1) {
        out.push(child, ...allElements(child));
      }
    }
    return out;
  }

  const doc = {
    title,
    getElementById(id: string) {
      return id === "main" ? main : null;
    },
    createTreeWalker(root: FakeNode, _mask: number, filter: { acceptNode: (node: FakeNode) => number }) {
      const flat: FakeNode[] = [];
      function walk(node: FakeNode) {
        for (const child of node.children ?? []) {
          const decision = filter.acceptNode(child);
          if (decision === 2) continue; // REJECT subtree
          if (decision === 1) flat.push(child);
          if (child.nodeType === 1) walk(child);
        }
      }
      walk(root);
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return flat[idx] ?? null;
        },
      };
    },
  };

  Object.assign(main, {
    ownerDocument: doc,
    querySelector(selector: string) {
      if (selector === "h1") return allElements(main).find((n) => n.tagName === "H1") ?? null;
      return null;
    },
    querySelectorAll(selector: string) {
      const els = allElements(main);
      if (selector.includes("aria-selected")) {
        return els.filter(
          (n) =>
            (n.attrs?.role === "tab" && n.attrs?.["aria-selected"] === "true") ||
            (n.tagName === "BUTTON" && n.attrs?.["aria-pressed"] === "true"),
        );
      }
      if (selector.includes("input")) {
        return els.filter((n) => n.tagName === "INPUT");
      }
      return [];
    },
  });

  return doc as unknown as Document;
}

describe("capturePageContext", () => {
  it("captures route, title, heading, active controls, search query, and skips hidden/sticky nodes", () => {
    const main = el("main", {
      children: [
        el("h1", { children: ["Finance"] }),
        el("button", { attrs: { role: "tab", "aria-selected": "true" }, children: ["Spends 5"] }),
        el("button", { attrs: { role: "tab", "aria-selected": "false" }, children: ["Bills 2"] }),
        el("button", { attrs: { "aria-pressed": "true" }, children: ["To dispatch 1"] }),
        el("input", { attrs: { "aria-label": "Search spends" }, value: "coffee" }),
        el("article", {
          children: [
            el("h2", { children: ["Coffee station restock"] }),
            el("p", { children: ["₹6,200.00 · Food Desk"] }),
          ],
        }),
        el("span", { className: "sr-only", children: ["Screen reader only text"] }),
        el("span", { attrs: { "aria-hidden": "true" }, children: ["Decorative icon text"] }),
        el("div", { attrs: { "data-sticky-actions": "" }, children: ["Dispatch Reject"] }),
      ],
    });
    const doc = makeFakeDocument(main, "Finance · Convene");

    const ctx = capturePageContext(
      { pathname: "/finance", href: "/finance?status=to-dispatch" },
      doc,
      { innerHeight: 900 },
    );

    expect(ctx.url).toBe("/finance?status=to-dispatch");
    expect(ctx.pathname).toBe("/finance");
    expect(ctx.title).toBe("Finance");
    expect(ctx.heading).toBe("Finance");
    expect(ctx.active_controls).toEqual(["Spends 5", "To dispatch 1"]);
    expect(ctx.search_query).toBe("coffee");
    expect(ctx.visible_text).toContain("Coffee station restock");
    expect(ctx.visible_text).toContain("₹6,200.00 · Food Desk");
    expect(ctx.visible_text).not.toContain("Screen reader only text");
    expect(ctx.visible_text).not.toContain("Decorative icon text");
    expect(ctx.visible_text).not.toContain("Dispatch Reject");
  });

  it("caps very long visible text cleanly", () => {
    const trimmed = trimVisibleLines(["Registration item ".repeat(300)], 2400);
    expect(trimmed.length).toBeLessThanOrEqual(2400);
    expect(trimmed.endsWith("…")).toBe(true);
  });

  it("formats concise badge labels from document title or pathname", () => {
    expect(pageContextLabel("/finance", "Finance · Convene")).toBe("Finance");
    expect(pageContextLabel("/finance/procurements/123", "Coffee station restock · Convene")).toBe(
      "Coffee station restock",
    );
    expect(pageContextLabel("/users", "Convene")).toBe("Users");
  });
});
