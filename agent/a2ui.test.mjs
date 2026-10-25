import { describe, expect, it } from "vitest";
import { splitAnswer } from "./a2ui.mjs";

describe("splitAnswer", () => {
  it("keeps a sentence and lifts a valid surface", () => {
    const message = {
      version: "v0.9",
      createSurface: { surfaceId: "main", catalogId: "basic" },
    };
    const result = splitAnswer(`The pool is ready.\n\n\`\`\`a2ui\n${JSON.stringify([message])}\n\`\`\``);
    expect(result.text).toBe("The pool is ready.");
    expect(result.a2ui).toEqual([message]);
  });

  it("lifts a surface whose JSON string contains a raw newline", () => {
    const message = {
      version: "v0.9",
      updateDataModel: { surfaceId: "main", path: "/", value: { available: "Available:\n₹169615" } },
    };
    const broken = JSON.stringify(message).replace("\\n", "\n");
    const result = splitAnswer(`\`\`\`a2ui\n[${broken}]\n\`\`\``);
    expect(result.a2ui).toEqual([
      {
        version: "v0.9",
        updateDataModel: {
          surfaceId: "main",
          path: "/",
          value: { available: "Available:\n₹169615" },
        },
      },
    ]);
    expect(result.text).toBe("");
  });

  it("lifts two follow-up prompts", () => {
    const result = splitAnswer('The pool is ready.\n\n```followups\n["Break down the pool","Who is still pending?"]\n```');
    expect(result.text).toBe("The pool is ready.");
    expect(result.followups).toEqual(["Break down the pool", "Who is still pending?"]);
  });

  it("leaves an invalid block in the text", () => {
    const raw = "See this\n```a2ui\nnot json\n```";
    expect(splitAnswer(raw).text).toBe(raw);
    expect(splitAnswer(raw).a2ui).toEqual([]);
  });
});
