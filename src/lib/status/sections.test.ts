import { describe, expect, it } from "vitest";
import {
  categoryLabel,
  categoryTone,
  defaultCategoryForTarget,
  statusTargetLabel,
} from "./sections";

describe("status sections", () => {
  it("labels every API target type", () => {
    expect(statusTargetLabel("venue")).toBe("Venue");
    expect(statusTargetLabel("event")).toBe("Event");
    expect(statusTargetLabel("transport_request")).toBe("Cab request");
    expect(statusTargetLabel("accommodation_pool")).toBe("Pool");
    expect(statusTargetLabel("accommodation_room")).toBe("Room");
    expect(statusTargetLabel("poster")).toBe("Poster");
  });

  it("maps categories to tones and labels", () => {
    expect(categoryLabel("BLOCKER")).toBe("Blocker");
    expect(categoryTone("BLOCKER")).toBe("danger");
    expect(categoryTone("WARNING")).toBe("attention");
    expect(categoryTone("INFO")).toBe("info");
  });

  it("picks desk-aware default categories", () => {
    expect(defaultCategoryForTarget("transport_request")).toBe("TRANSPORT");
    expect(defaultCategoryForTarget("accommodation_pool")).toBe("ACCOMMODATION");
    expect(defaultCategoryForTarget("event")).toBe("INFO");
  });
});
