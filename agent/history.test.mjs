import { describe, expect, it } from "vitest";
import { persistText, threadCollection, threadTitle } from "./history.mjs";

describe("thread collection", () => {
  it("keeps local, dev, and prod in one project", () => {
    expect(threadCollection("http://localhost:8080")).toBe("local");
    expect(threadCollection("https://convene-api-u4i6xemyda-uc.a.run.app")).toBe("dev");
    expect(threadCollection("https://convene-api-prod-296465730011.us-central1.run.app")).toBe("prod");
  });

  it("drops a signed file url and keeps the app link", () => {
    const text = persistText(
      "[Khalid](/users?q=Khalid) ![Card](https://storage.example/convene-media/poster/a.png?X-Amz-Signature=secret)",
    );
    expect(text).toBe("[Khalid](/users?q=Khalid) ");
    expect(text).not.toContain("X-Amz-Signature");
  });

  it("names a chat from the first question", () => {
    expect(threadTitle("  Who still hasn't paid?\nmore")).toBe("Who still hasn't paid? more");
    expect(threadTitle("")).toBe("New chat");
  });
});
