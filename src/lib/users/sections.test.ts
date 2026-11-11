import { describe, expect, it } from "vitest";
import { categoryList, inSelectedCategories, toggleCategory } from "@/lib/users/sections";

describe("category filters", () => {
  it("normalizes a single category or a list", () => {
    expect(categoryList()).toEqual([]);
    expect(categoryList("Faculty")).toEqual(["Faculty"]);
    expect(categoryList(["Faculty", " Working Group "])).toEqual(["Faculty", "Working Group"]);
  });

  it("toggles a category on and off", () => {
    expect(toggleCategory([], "Faculty")).toEqual(["Faculty"]);
    expect(toggleCategory(["Faculty"], "Working Group")).toEqual(["Faculty", "Working Group"]);
    expect(toggleCategory(["Faculty"], "Faculty")).toBeUndefined();
  });

  it("matches any selected category, or everyone when none are selected", () => {
    expect(inSelectedCategories("Faculty", [])).toBe(true);
    expect(inSelectedCategories("Faculty", ["Faculty", "Working Group"])).toBe(true);
    expect(inSelectedCategories("Students", ["Faculty"])).toBe(false);
  });
});
