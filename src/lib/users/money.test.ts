import { describe, expect, it } from "vitest";
import { earningsCsv, groupRegistrationReceipts, matchesPaymentPurpose } from "@/lib/users/money";
import type { RegistrationGroup, RevenueReceipt } from "@/lib/users/types";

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

describe("group payment matching", () => {
  const leadReceipt: RevenueReceipt = {
    purpose: "registration",
    category: "Attendee – Group",
    name: "Dr. Annapurani.K",
    email: "annapook@srmist.edu.in",
    phone: null,
    transaction_id: "COMPUTE26-REG-GROUP",
    amount: 18000,
    gst: 3240,
    amount_with_gst: 21240,
    paid_at: "2026-11-23T15:45:55.000Z",
  };
  const stayReceipt: RevenueReceipt = {
    purpose: "accommodation",
    category: "Attendee – Group",
    name: "Dr. R. Srinivasan",
    email: "srinivar@srmist.edu.in",
    phone: null,
    transaction_id: "COMPUTE26-STAY-1",
    amount: 1500,
    gst: 0,
    amount_with_gst: 1500,
    paid_at: "2026-11-23T16:02:58.000Z",
  };
  const memberGroup: RegistrationGroup = {
    id: "grp-1",
    institution: "SRM",
    coordinator_name: "Dr. Annapurani.K",
    coordinator_email: "annapook@srmist.edu.in",
    is_coordinator: false,
  };
  const leadGroup: RegistrationGroup = { ...memberGroup, is_coordinator: true };

  it("finds the coordinator registration receipt only for non-coordinator members", () => {
    expect(groupRegistrationReceipts([leadReceipt, stayReceipt], memberGroup)).toEqual([leadReceipt]);
    expect(groupRegistrationReceipts([leadReceipt, stayReceipt], leadGroup)).toEqual([]);
  });

  it("keeps group members in the registration filter without matching them to accommodation", () => {
    const memberNoStay = { email: "visalakp@srmist.edu.in", group: memberGroup };
    const memberWithStay = { email: "srinivar@srmist.edu.in", group: memberGroup };
    expect(matchesPaymentPurpose(memberNoStay, [leadReceipt, stayReceipt], "registration")).toBe(true);
    expect(matchesPaymentPurpose(memberNoStay, [leadReceipt, stayReceipt], "accommodation")).toBe(false);
    expect(matchesPaymentPurpose(memberWithStay, [leadReceipt, stayReceipt], "registration")).toBe(true);
    expect(matchesPaymentPurpose(memberWithStay, [leadReceipt, stayReceipt], "accommodation")).toBe(true);
    expect(matchesPaymentPurpose({ email: "unpaid@srmist.edu.in", group: null }, [leadReceipt], "registration")).toBe(false);
  });
});
