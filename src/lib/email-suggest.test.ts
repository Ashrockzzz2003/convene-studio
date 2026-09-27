import { describe, expect, it } from "vitest";
import { suggestEmail } from "@/lib/email-suggest";

describe("suggestEmail", () => {
  it.each([
    ["ana@gmial.com", "ana@gmail.com"],
    ["ana@gmail.con", "ana@gmail.com"],
    ["Ana@Hotmial.com", "ana@hotmail.com"],
    ["ravi@cb.amrita.ed", "ravi@cb.amrita.edu"],
    ["guest1@gamil.com", "guest1@gmail.com"],
  ])("corrects %s", (input, expected) => {
    expect(suggestEmail(input)).toBe(expected);
  });

  it.each([
    "ana@gmail.com",
    "transport.admin@example.com",
    "ana@mycompany.io",
    "ana@",
    "not-an-email",
  ])("leaves %s alone", (input) => {
    expect(suggestEmail(input)).toBeNull();
  });
});
