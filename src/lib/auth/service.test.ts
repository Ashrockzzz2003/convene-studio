import type { AxiosAdapter } from "axios";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http } from "@/lib/api/client";
import { fetchCurrentUser } from "@/lib/auth/service";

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
