import { afterEach, describe, expect, it, vi } from "vitest";
import {
  attachmentBatchGuidance,
  attachmentKind,
  collectAgentAttachments,
  textMimeFor,
} from "@/lib/agent/attachments";
import { resolveAgentImageMime } from "@/lib/agent/images";

describe("agent attachments", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps images and treats csv by extension when the browser type is empty", () => {
    expect(attachmentKind("photo.png", "image/png")).toBe("image");
    expect(attachmentKind("photo.jpg", "")).toBe("image");
    expect(attachmentKind("photo.JPG", "image/jpg")).toBe("image");
    expect(attachmentKind("roster.csv", "")).toBe("text");
    expect(attachmentKind("roster.csv", "application/vnd.ms-excel")).toBe("text");
    expect(attachmentKind("notes.md", "text/plain")).toBe("text");
    expect(textMimeFor("roster.csv")).toBe("text/csv");
  });

  it("normalizes image MIME aliases and extensions", () => {
    expect(resolveAgentImageMime("scan.jpg", "image/jpg")).toBe("image/jpeg");
    expect(resolveAgentImageMime("scan.jpeg", "")).toBe("image/jpeg");
    expect(resolveAgentImageMime("scan.heic", "")).toBe(null);
  });

  it("accepts PDF tickets and rejects other binaries", () => {
    expect(attachmentKind("book.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")).toBe(
      null,
    );
    expect(attachmentKind("scan.pdf", "application/pdf")).toBe("image");
    expect(resolveAgentImageMime("ticket.PDF", "")).toBe("application/pdf");
  });

  it("keeps taking later images when an earlier file is rejected", async () => {
    class FakeFileReader {
      result = "";
      onload: ((event: ProgressEvent<FileReader>) => void) | null = null;
      addEventListener(type: string, listener: () => void) {
        if (type === "load") this.onload = listener;
      }
      readAsDataURL(file: File) {
        const mark = file.name === "a.png" ? "aaa" : "bbb";
        this.result = `data:image/png;base64,${mark}`;
        this.onload?.({} as ProgressEvent<FileReader>);
      }
    }
    vi.stubGlobal("FileReader", FakeFileReader);

    const bad = new File(["not-a-sheet"], "book.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const one = new File([Uint8Array.from([1, 2, 3])], "a.png", { type: "image/png" });
    const two = new File([Uint8Array.from([4, 5, 6])], "b.png", { type: "image/png" });
    const taken = await collectAgentAttachments([bad, one, two], 4);
    expect(taken.images).toHaveLength(2);
    expect(taken.files).toHaveLength(0);
    expect(taken.notice).toBe("1 file couldn't be attached.");
  });

  it("queues overflow attachments into later batches", async () => {
    class FakeFileReader {
      result = "";
      onload: ((event: ProgressEvent<FileReader>) => void) | null = null;
      addEventListener(type: string, listener: () => void) {
        if (type === "load") this.onload = listener;
      }
      readAsDataURL(file: File) {
        this.result = `data:image/png;base64,${file.name}`;
        this.onload?.({} as ProgressEvent<FileReader>);
      }
    }
    vi.stubGlobal("FileReader", FakeFileReader);

    const files = Array.from({ length: 6 }, (_, index) => new File(["x"], `ticket-${index + 1}.png`, { type: "image/png" }));
    const taken = await collectAgentAttachments(files, 4);
    expect(taken.images).toHaveLength(4);
    expect(taken.queued).toHaveLength(1);
    expect(taken.queued[0]?.images).toHaveLength(2);
    expect(taken.notice).toBe("2 more files will queue after send.");
    expect(taken.noticeTone).toBe("info");
    expect(taken.queuedCount).toBe(2);
  });

  it("marks the last guidance chunk as final", () => {
    expect(attachmentBatchGuidance(1, 3)).toContain("Do not send any user-visible reply");
    expect(attachmentBatchGuidance(3, 3)).toContain("final slice");
  });
});
