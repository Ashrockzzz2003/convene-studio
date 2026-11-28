import { describe, expect, it } from "vitest";
import { ORG_IDS } from "@/lib/access";
import { humanActionFacts } from "@/lib/ai-actions/present";

describe("humanActionFacts", () => {
  it("reads a venue create as a desk choice, not an org id", () => {
    expect(
      humanActionFacts("create_venue", {
        org_id: ORG_IDS.hall,
        name: "AB3",
      }),
    ).toEqual([
      { label: "Name", value: "AB3" },
      { label: "Owned by", value: "Hall" },
      { label: "Description", value: "No description", missing: true },
      { label: "Visibility", value: "Visible on the Hub" },
    ]);
  });

  it("keeps a description and a hidden venue in plain language", () => {
    expect(
      humanActionFacts("create_venue", {
        org_id: ORG_IDS.pr,
        name: "Media wall",
        description: "Welcome kits and the media wall",
        is_hidden: true,
      }),
    ).toEqual([
      { label: "Name", value: "Media wall" },
      { label: "Owned by", value: "PR" },
      { label: "Description", value: "Welcome kits and the media wall" },
      { label: "Visibility", value: "Hidden from desk members" },
    ]);
  });

  it("names the desk on a status update and hides the record id", () => {
    expect(
      humanActionFacts("create_status_update", {
        org_id: ORG_IDS.hall,
        target_type: "VENUE",
        target_id: "0198c2d1-0000-7000-8000-000000000010",
        message: "AV check complete for Gokula Krishna Hall",
      }),
    ).toEqual([
      { label: "Owned by", value: "Hall" },
      { label: "Message", value: "AV check complete for Gokula Krishna Hall" },
      { label: "On", value: "Venue" },
    ]);
  });

  it("charges a spend to the desk name and says when purpose or amount was left open", () => {
    expect(
      humanActionFacts("create_procurement", {
        vertical_org_id: ORG_IDS.pr,
        title: "Stage lighting rental",
      }),
    ).toEqual([
      { label: "Title", value: "Stage lighting rental" },
      { label: "Desk", value: "Design" },
      { label: "Purpose", value: "No purpose yet", missing: true },
      { label: "Amount", value: "Decide later", missing: true },
    ]);
  });

  it("shows spend money in rupees and drops raw record ids", () => {
    expect(
      humanActionFacts("dispatch_procurement", {
        amount_cents: 620000,
        note: "UPI transfer completed to vendor",
        venue_id: "0198c2d1-0000-7000-8000-000000000010",
      }),
    ).toEqual([
      { label: "Amount", value: "₹6,200.00" },
      { label: "Note", value: "UPI transfer completed to vendor" },
    ]);
  });
});
