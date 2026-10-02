import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError, apiRequest, http, setUnauthorizedHandler } from "@/lib/api/client";

let lastConfig: InternalAxiosRequestConfig | undefined;

function respond(status: number, body: unknown): AxiosAdapter {
  return async (config) => {
    lastConfig = config;
    const response = { data: body, status, statusText: "", headers: {}, config };
    if (status >= 400) {
      throw new AxiosError("fail", String(status), config, undefined, response);
    }
    return response;
  };
}

describe("api client interceptors", () => {
  const originalAdapter = http.defaults.adapter;
  const onUnauthorized = vi.fn<() => void>();

  beforeEach(() => {
    lastConfig = undefined;
    onUnauthorized.mockReset();
    setUnauthorizedHandler(onUnauthorized);
  });

  afterEach(() => {
    http.defaults.adapter = originalAdapter;
  });

  it("unwraps the data envelope and validates it", async () => {
    http.defaults.adapter = respond(200, { data: { id: "v1" }, error: null });
    const venue = await apiRequest("/venue/v1", { schema: z.object({ id: z.string() }) });
    expect(venue).toEqual({ id: "v1" });
    expect(lastConfig?.withCredentials).toBe(true);
    expect(lastConfig?.headers["Content-Type"]).toBeUndefined();
  });

  it("sends JSON and an empty body on bodiless writes", async () => {
    http.defaults.adapter = respond(200, { data: null, error: null });
    await apiRequest("/poster/p1/submit", { method: "POST", schema: z.null() });
    expect(lastConfig?.headers["Content-Type"]).toBe("application/json");
    expect(lastConfig?.data).toBe("{}");
  });

  it("sends JSON Content-Type on DELETE (API content-type middleware)", async () => {
    http.defaults.adapter = respond(200, { data: { deleted: true }, error: null });
    await apiRequest("/statusupdate/s1", { method: "DELETE", schema: z.unknown() });
    expect(lastConfig?.headers["Content-Type"]).toBe("application/json");
    expect(lastConfig?.data).toBe("{}");
  });

  it("maps backend error kinds and surfaces the server message", async () => {
    http.defaults.adapter = respond(400, {
      data: null,
      error: {
        type: "ERR_KIND_INVALID_REQUEST",
        code: "ERR_CODE_INVALID_REQ",
        description: { message: "password: password should be between 8 and 32 characters." },
      },
    });
    const error = (await apiRequest("/auth/login", {
      method: "POST",
      schema: z.unknown(),
    }).catch((e) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.failure).toBe("invalid");
    expect(error.message).toBe("password: password should be between 8 and 32 characters.");
  });

  it("treats an error inside a 200 envelope as a failure", async () => {
    http.defaults.adapter = respond(200, { data: null, error: { type: "ERR_KIND_FORBIDDEN" } });
    await expect(apiRequest("/transport", { schema: z.unknown() })).rejects.toMatchObject({
      failure: "forbidden",
    });
  });

  it("calls the session-expired handler on 401", async () => {
    http.defaults.adapter = respond(401, { data: null, error: { type: "ERR_KIND_UNAUTHORIZED" } });
    await expect(apiRequest("/venue", { schema: z.unknown() })).rejects.toMatchObject({
      failure: "unauthorized",
    });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("does not redirect for auth endpoints that expect 401", async () => {
    http.defaults.adapter = respond(401, { data: null, error: { type: "ERR_KIND_UNAUTHORIZED" } });
    await expect(
      apiRequest("/auth/me", { schema: z.unknown(), skipAuthRedirect: true }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("reports network failures without a response", async () => {
    http.defaults.adapter = async (config) => {
      throw new AxiosError("Network Error", "ERR_NETWORK", config);
    };
    await expect(apiRequest("/venue", { schema: z.unknown() })).rejects.toMatchObject({
      failure: "network",
      status: 0,
    });
  });

  it("rejects payloads that don't match the schema", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    http.defaults.adapter = respond(200, { data: { id: 42 }, error: null });
    await expect(
      apiRequest("/venue/v1", { schema: z.object({ id: z.string() }) }),
    ).rejects.toMatchObject({ failure: "server" });
  });
});
