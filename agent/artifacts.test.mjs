import { describe, expect, it } from "vitest";
import { captionImages, selectImageArtifacts } from "./artifacts.mjs";

describe("agent images", () => {
  it("keeps image artifacts and skips everything else", () => {
    expect(
      selectImageArtifacts([
        { path: "artifacts/chart.png", sizeBytes: 1200 },
        { path: "artifacts/notes.txt", sizeBytes: 20 },
        { absolutePath: "/opt/cursor/artifacts/photo.jpeg", sizeBytes: 40 },
        { path: "artifacts/../secrets.png", sizeBytes: 10 },
        { path: "artifacts/huge.webp", sizeBytes: 9_000_000 },
        { path: "bars.gif", sizeBytes: 80 },
      ]),
    ).toEqual([
      { path: "artifacts/chart.png", absolute: "", name: "chart.png", mime: "image/png" },
      {
        path: "artifacts/photo.jpeg",
        absolute: "/opt/cursor/artifacts/photo.jpeg",
        name: "photo.jpeg",
        mime: "image/jpeg",
      },
      { path: "artifacts/bars.gif", absolute: "", name: "bars.gif", mime: "image/gif" },
    ]);
  });

  it("uses the markdown label for a saved chart and removes the local path", () => {
    const presented = captionImages(
      "Paid registrations by role.\n\n![Paid registrations by conference role](/opt/cursor/artifacts/chart.png)\n",
      [{ name: "chart.png", mime_type: "image/png", data: "abc" }],
    );
    expect(presented.text).toBe("Paid registrations by role.\n\n");
    expect(presented.files).toEqual([
      { mime_type: "image/png", data: "abc", alt: "Paid registrations by conference role" },
    ]);
    expect(presented.text).not.toContain("/opt/cursor");
  });
});
