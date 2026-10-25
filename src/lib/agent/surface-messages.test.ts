import { describe, expect, it } from "vitest";
import { prepareSurfaceMessages } from "@/lib/agent/surface-messages";

const messages = [
  {
    version: "v0.9",
    updateComponents: {
      surfaceId: "main",
      components: [
        { id: "title", component: "Text", text: { path: "/title" } },
        { id: "peopleList", component: "List", children: { componentId: "personCard", path: "/people" } },
        { id: "personCard", component: "Card", child: "personName" },
        { id: "personName", component: "Text", text: { path: "/name" }, variant: "h3" },
      ],
    },
  },
];

describe("prepareSurfaceMessages", () => {
  it("reads list-item fields from the row and leaves the list path alone", () => {
    const prepared = prepareSurfaceMessages(messages);
    const components = (
      prepared[0] as { updateComponents: { components: Array<Record<string, unknown>> } }
    ).updateComponents.components;
    const list = components.find((component) => component.id === "peopleList");
    const name = components.find((component) => component.id === "personName");
    const title = components.find((component) => component.id === "title");
    expect(list?.children).toEqual({ componentId: "personCard", path: "/people" });
    expect(name?.text).toEqual({ path: "name" });
    expect(title?.text).toEqual({ path: "/title" });
  });
});
