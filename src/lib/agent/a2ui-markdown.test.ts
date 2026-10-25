import { describe, expect, it } from "vitest";
import { renderA2uiMarkdown } from "@/lib/agent/a2ui-markdown";

describe("A2UI markdown", () => {
  it("renders emphasis and drops a script tag", async () => {
    expect(await renderA2uiMarkdown("**24** paid\n<script>")).toBe("<strong>24</strong> paid<br>");
    expect(await renderA2uiMarkdown("<b>24</b> paid")).toBe("<b>24</b> paid");
    expect(await renderA2uiMarkdown('<a href="javascript:alert(1)" onclick="alert(1)">x</a>')).toBe("<a>x</a>");
    expect(await renderA2uiMarkdown('<img src="x" onerror="alert(1)">')).toBe("");
  });

  it("renders inline code without formatting the text inside it", async () => {
    expect(await renderA2uiMarkdown("Use `**ready**` now.")).toBe("Use <code>**ready**</code> now.");
  });

  it("keeps an app link and drops a script url", async () => {
    expect(await renderA2uiMarkdown("[Khalid](/users?q=Khalid)")).toBe('<a href="/users?q=Khalid">Khalid</a>');
    expect(await renderA2uiMarkdown("[x](javascript:alert(1))")).toBe("[x](javascript:alert(1))");
  });
});
