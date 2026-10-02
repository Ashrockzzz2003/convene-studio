import { describe, expect, it } from "vitest";
import {
  STAFF_DEMO_PASSWORD,
  credentialsEmailBody,
  credentialsMailtoHref,
  demoCredsFor,
  formatLoginCredentials,
} from "./credentials";

describe("staff demo credentials", () => {
  it("uses the shared demo password", () => {
    expect(demoCredsFor({ name: "Ada", email: "ada@example.com" }).password).toBe(
      STAFF_DEMO_PASSWORD,
    );
  });

  it("formats copyable login lines", () => {
    expect(
      formatLoginCredentials({
        name: "Ada",
        email: "ada@example.com",
        password: "acmamrita",
      }),
    ).toBe("Email: ada@example.com\nPassword: acmamrita");
  });

  it("builds a mailto with subject and body", () => {
    const href = credentialsMailtoHref({
      name: "Ada",
      email: "ada@example.com",
      password: "acmamrita",
    });
    expect(href.startsWith("mailto:ada%40example.com?")).toBe(true);
    expect(href).toContain("subject=");
    expect(credentialsEmailBody({ name: "Ada", email: "ada@example.com", password: "x" })).toContain(
      "Your Convene account is ready.",
    );
  });
});
