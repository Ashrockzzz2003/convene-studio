import { describe, expect, it } from "vitest";
import { approvalActionIds, fallbackFollowups, segmentAnswer } from "@/lib/agent/answer";

const nagaraj = {
  name: "DR. NAGARAJ P",
  email: "nagaraj@example.com",
  phone: "+91 90000 00000",
  category: "Professional",
  status: "done" as const,
};

describe("segmentAnswer", () => {
  it("links a shouted name to the registrant and bolds a rupee figure", () => {
    const parts = segmentAnswer("DR. NAGARAJ P paid ₹172,115.", [nagaraj]);
    expect(parts).toEqual([
      { kind: "person", person: nagaraj, label: "Dr. Nagaraj P" },
      { kind: "text", text: " paid " },
      { kind: "money", text: "₹172,115" },
      { kind: "text", text: "." },
    ]);
  });

  it("turns a record mention into a page link and an image url into an image", () => {
    const parts = segmentAnswer(
      "See [E2E Purchase Kit](/finance/procurements/01abc-def).\n\n![Invoice](https://storage.googleapis.com/bills/invoice.png)",
      [],
    );
    expect(parts).toEqual([
      { kind: "text", text: "See " },
      { kind: "link", text: "E2E Purchase Kit", href: "/finance/procurements/01abc-def" },
      { kind: "text", text: ".\n\n" },
      { kind: "image", alt: "Invoice", src: "https://storage.googleapis.com/bills/invoice.png" },
    ]);
  });

  it("keeps the registrant preview when their name is a page link", () => {
    const khalid = {
      name: "Khalid Alfatmi",
      email: "alfatmi.khalid@gmail.com",
      phone: "0965772409",
      category: "Attendee – Faculty (ACM)",
      status: "pending" as const,
    };
    const parts = segmentAnswer("[Khalid Alfatmi](/users?q=Khalid Alfatmi)", [khalid]);
    expect(parts).toEqual([
      {
        kind: "person",
        person: khalid,
        label: "Khalid Alfatmi",
        href: "/users?q=Khalid%20Alfatmi",
      },
    ]);
  });

  it("links a registrant by name and drops a private image and a path that is not a page", () => {
    const parts = segmentAnswer(
      "[Khalid Alfatmi](/users?q=Khalid Alfatmi) ![Scan](https://127.0.0.1/secret.png) [Nope](/admin)",
      [],
    );
    expect(parts).toEqual([
      { kind: "link", text: "Khalid Alfatmi", href: "/users?q=Khalid%20Alfatmi" },
      { kind: "text", text: " Scan Nope" },
    ]);
  });

  it("renders inline code, a fence, italics, a heading, and a list", () => {
    const parts = segmentAnswer("# Paid\nUse `ready` and *now*.\n\n```ts\nconst id = 1;\n```\n- One\n- Two", []);
    expect(parts).toEqual([
      { kind: "heading", level: 1, parts: [{ kind: "text", text: "Paid" }] },
      { kind: "text", text: "Use " },
      { kind: "code", text: "ready" },
      { kind: "text", text: " and " },
      { kind: "em", parts: [{ kind: "text", text: "now" }] },
      { kind: "text", text: ".\n\n" },
      { kind: "fence", lang: "ts", text: "const id = 1;" },
      { kind: "item", marker: "-", parts: [{ kind: "text", text: "One" }] },
      { kind: "item", marker: "-", parts: [{ kind: "text", text: "Two" }] },
    ]);
  });

  it("keeps a name inside code as code", () => {
    expect(segmentAnswer("`DR. NAGARAJ P`", [nagaraj])).toEqual([{ kind: "code", text: "DR. NAGARAJ P" }]);
  });

  it("suggests a reminder and a pool breakdown from the answer", () => {
    expect(fallbackFollowups("4 pending, pool ₹172,115.", [])).toEqual([
      "Draft a reminder for the pending registrants",
      "Break down the ₹172,115 pool",
    ]);
  });

  it("collects each AI action id mentioned in a reply", () => {
    const text = [
      "Waiting on [Review & approve](/ai-actions/0198c2d1-0000-7000-8000-0000000000aa).",
      "Also [Open](https://convene-prod.vercel.app/ai-actions/0198c2d1-0000-7000-8000-0000000000bb)",
      "and again /ai-actions/0198c2d1-0000-7000-8000-0000000000aa.",
      "[Spend](/finance/procurements/01abc-def) is unrelated.",
    ].join(" ");
    expect(approvalActionIds(text)).toEqual([
      "0198c2d1-0000-7000-8000-0000000000aa",
      "0198c2d1-0000-7000-8000-0000000000bb",
    ]);
  });

  it("links relative and absolute AI action approval URLs as in-app links", () => {
    const parts = segmentAnswer(
      "[Review & approve](/ai-actions/0198c2d1-0000-7000-8000-0000000000aa) or [Open](https://convene-prod.vercel.app/ai-actions/0198c2d1-0000-7000-8000-0000000000bb)",
      [],
    );
    expect(parts).toEqual([
      { kind: "link", text: "Review & approve", href: "/ai-actions/0198c2d1-0000-7000-8000-0000000000aa" },
      { kind: "text", text: " or " },
      { kind: "link", text: "Open", href: "/ai-actions/0198c2d1-0000-7000-8000-0000000000bb" },
    ]);
  });
});
