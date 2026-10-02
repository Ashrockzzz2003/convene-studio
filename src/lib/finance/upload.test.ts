import { describe, expect, it } from "vitest";
import { billListSchema, canAttachBill, presignSchema } from "@/lib/finance/types";

describe("presignSchema", () => {
  it("flattens Go-style header arrays for fetch()", () => {
    const parsed = presignSchema.parse({
      bill_id: "11111111-1111-1111-1111-111111111111",
      storage_key: "procurement/x/bills/y_receipt.pdf",
      url: "https://storage.example/put",
      method: "PUT",
      headers: { "Content-Type": ["application/pdf"] },
      expires_at: "2026-10-01T00:00:00Z",
    });
    expect(parsed.headers).toEqual({ "Content-Type": "application/pdf" });
  });

  it("keeps already-flat string headers", () => {
    const parsed = presignSchema.parse({
      bill_id: "11111111-1111-1111-1111-111111111111",
      storage_key: "k",
      url: "https://storage.example/put",
      headers: { "Content-Type": "image/png" },
      expires_at: "2026-10-01T00:00:00Z",
    });
    expect(parsed.headers).toEqual({ "Content-Type": "image/png" });
  });
});

describe("billListSchema", () => {
  it("accepts a bare array from the hosted API", () => {
    expect(billListSchema.parse([])).toEqual([]);
    expect(
      billListSchema.parse([
        {
          id: "b1",
          procurement_id: "p1",
          file_name: "a.pdf",
          status: "DRAFT",
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        },
      ]),
    ).toHaveLength(1);
  });
});

describe("canAttachBill", () => {
  it("allows receipts on open or approved spend, not cancelled", () => {
    expect(canAttachBill("DRAFT")).toBe(true);
    expect(canAttachBill("IN_REVIEW")).toBe(true);
    expect(canAttachBill("APPROVED")).toBe(true);
    expect(canAttachBill("REJECTED")).toBe(true);
    expect(canAttachBill("CANCELLED")).toBe(false);
  });
});

describe("canCancelProcurement", () => {
  it("allows cancel through approved, not cancelled", async () => {
    const { canCancelProcurement } = await import("@/lib/finance/types");
    expect(canCancelProcurement("DRAFT")).toBe(true);
    expect(canCancelProcurement("IN_REVIEW")).toBe(true);
    expect(canCancelProcurement("REJECTED")).toBe(true);
    expect(canCancelProcurement("APPROVED")).toBe(true);
    expect(canCancelProcurement("CANCELLED")).toBe(false);
  });
});
