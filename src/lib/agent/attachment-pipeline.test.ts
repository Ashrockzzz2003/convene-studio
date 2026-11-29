import { describe, expect, it } from "vitest";
import { ingestStepBody, ingestStepTitle, isIngestStepTitle } from "@/lib/agent/attachment-pipeline";

describe("attachment-pipeline ingest labels", () => {
  it("names multi-file uploads as batches with file count", () => {
    expect(ingestStepTitle(4, 13, 50)).toBe("Reading batch 4/13 · 50 files");
    expect(ingestStepBody(4, 13, 50)).toContain("batch 4 of 13");
    expect(ingestStepBody(4, 13, 50)).toContain("50 files in 13 batches");
  });

  it("recognises ingest step titles", () => {
    expect(isIngestStepTitle("Reading batch 1/13 · 50 files")).toBe(true);
    expect(isIngestStepTitle("Reading attachments (4/13)")).toBe(false);
  });
});