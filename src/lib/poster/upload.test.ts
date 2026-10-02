import { describe, expect, it } from "vitest";
import { artworkPresignSchema, canEditPoster, canUploadArtwork, inferAttachmentKind } from "@/lib/poster/types";

describe("artworkPresignSchema", () => {
  it("flattens Go-style header arrays for fetch()", () => {
    const parsed = artworkPresignSchema.parse({
      attachment_id: "11111111-1111-1111-1111-111111111111",
      storage_key: "poster/x/v2/y.jpg",
      url: "https://storage.example/put",
      method: "PUT",
      headers: { "Content-Type": ["image/jpeg"] },
      expires_at: "2026-10-01T00:00:00Z",
      name: "art.jpg",
      kind: "IMAGE",
      content_type: "image/jpeg",
    });
    expect(parsed.headers).toEqual({ "Content-Type": "image/jpeg" });
    expect(parsed.attachment_id).toBe("11111111-1111-1111-1111-111111111111");
  });
});

describe("inferAttachmentKind", () => {
  it("maps common file types", () => {
    expect(inferAttachmentKind(new File([], "a.jpg", { type: "image/jpeg" }))).toBe("IMAGE");
    expect(inferAttachmentKind(new File([], "a.pdf", { type: "application/pdf" }))).toBe("PDF");
    expect(inferAttachmentKind(new File([], "a.svg", { type: "image/svg+xml" }))).toBe("VECTOR");
  });
});

describe("canUploadArtwork / canEditPoster", () => {
  it("allows draft, in-review, rejected, and approved", () => {
    expect(canUploadArtwork("DRAFT")).toBe(true);
    expect(canUploadArtwork("IN_REVIEW")).toBe(true);
    expect(canUploadArtwork("REJECTED")).toBe(true);
    expect(canUploadArtwork("APPROVED")).toBe(true);
    expect(canUploadArtwork("CANCELLED")).toBe(false);
    expect(canEditPoster("APPROVED")).toBe(true);
    expect(canEditPoster("DRAFT")).toBe(true);
  });
});
