import type { AxiosAdapter } from "axios";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http } from "@/lib/api/client";
import { AuthError, fetchCurrentUser, requestPasswordReset, resetPassword } from "@/lib/auth/service";

function respond(status: number, body: unknown): AxiosAdapter {
  return async (config) => {
    const response = { data: body, status, statusText: "", headers: {}, config };
    if (status >= 400) {
      throw new AxiosError("fail", String(status), config, undefined, response);
    }
    return response;
  };
}

describe("fetchCurrentUser", () => {
  const originalAdapter = http.defaults.adapter;
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    });
  });

  afterEach(() => {
    http.defaults.adapter = originalAdapter;
    vi.unstubAllGlobals();
  });

  it("returns null when the hosted API 500s on a bad session cookie", async () => {
    http.defaults.adapter = respond(500, {
      data: null,
      error: { type: "ERR_KIND_INTERNAL", code: "ERR_CODE_DEF_INTERNAL", description: {} },
    });
    await expect(fetchCurrentUser()).resolves.toBeNull();
  });

  it("returns null on a proper 401", async () => {
    http.defaults.adapter = respond(401, {
      data: null,
      error: { type: "ERR_KIND_UNAUTHORIZED", code: "ERR_CODE_DEF_INTERNAL", description: {} },
    });
    await expect(fetchCurrentUser()).resolves.toBeNull();
  });
});

describe("password reset", () => {
  const originalAdapter = http.defaults.adapter;

  afterEach(() => {
    http.defaults.adapter = originalAdapter;
  });

  it("requests a reset code and keeps the address for the next step", async () => {
    http.defaults.adapter = async (config) => {
      expect(config.url).toBe("/auth/forgot-password");
      expect(config.method).toBe("post");
      expect(JSON.parse(config.data as string)).toEqual({ email: "ada@example.com" });
      return {
        data: { data: { status: "reset_requested" }, error: null },
        status: 202,
        statusText: "",
        headers: {},
        config,
      };
    };
    const challenge = await requestPasswordReset("  Ada@Example.com ");
    expect(challenge.email).toBe("ada@example.com");
    expect(challenge.expiresAt).toBeGreaterThan(Date.now());
  });

  it("submits the code and new password", async () => {
    http.defaults.adapter = async (config) => {
      expect(config.url).toBe("/auth/reset-password");
      expect(JSON.parse(config.data as string)).toEqual({
        email: "ada@example.com",
        code: "123456",
        password: "new-password",
      });
      return {
        data: { data: { status: "password_reset" }, error: null },
        status: 200,
        statusText: "",
        headers: {},
        config,
      };
    };
    await expect(
      resetPassword({ email: "ada@example.com", expiresAt: Date.now() + 60_000 }, "123456", "new-password"),
    ).resolves.toBeUndefined();
  });

  it("treats an invalid or expired code as a code error", async () => {
    http.defaults.adapter = respond(400, {
      data: null,
      error: {
        type: "ERR_KIND_INVALID_REQUEST",
        code: "ERR_CODE_INVALID_REQ",
        description: { message: "reset code is invalid or expired" },
      },
    });
    await expect(
      resetPassword({ email: "ada@example.com", expiresAt: Date.now() + 60_000 }, "000000", "new-password"),
    ).rejects.toMatchObject({ name: "AuthError", reason: "invalid-code" } satisfies Partial<AuthError>);
  });
});
