import { describe, expect, it } from "vitest";
import { earningsCsv } from "@/lib/users/money";
import type { RevenueReceipt } from "@/lib/users/types";

const receipt: RevenueReceipt = {
  purpose: "registration",
  category: "Paper Authors (ACM)",
  name: "Ada Lovelace",
  email: "Ada@Example.com",
  phone: null,
  transaction_id: "TXN-1",
  amount: 6000,
  gst: 1080,
  amount_with_gst: 7080,
  paid_at: "2026-10-01T10:00:00.000Z",
};

describe("earningsCsv", () => {
  it("places affiliation after phone and looks it up by email", () => {
    const csv = earningsCsv([receipt], new Map([["ada@example.com", 'UNSW | "Acme" Labs']]));
    const [header, row] = csv.split("\n");
    expect(header).toBe(
      "name,email,phone,affiliation,category,purpose,transaction_id,amount,gst,amount_with_gst,paid_at",
    );
    expect(row).toBe(
      '"Ada Lovelace","Ada@Example.com","","UNSW | ""Acme"" Labs","Paper Authors (ACM)","registration","TXN-1","6000","1080","7080","2026-10-01T10:00:00.000Z"',
    );
  });

  it("leaves affiliation blank when the lookup is missing", () => {
    const [, row] = earningsCsv([receipt]).split("\n");
    expect(row).toBe(
      '"Ada Lovelace","Ada@Example.com","","","Paper Authors (ACM)","registration","TXN-1","6000","1080","7080","2026-10-01T10:00:00.000Z"',
    );
  });
});
