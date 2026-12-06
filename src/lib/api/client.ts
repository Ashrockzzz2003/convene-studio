import { type AxiosError, type AxiosRequestConfig, create, isAxiosError, isCancel } from "axios";
import type { z } from "zod";

export const API_BASE = import.meta.env.VITE_API_BASE ?? "/api/v1";

declare module "axios" {
  interface AxiosRequestConfig {
    /** Skip the global session-expired handler (auth endpoints expect 401s). */
    skipAuthRedirect?: boolean;
  }
}

export type ApiFailure =
  | "network"
  | "timeout"
  | "unauthorized"
  | "forbidden"
  | "not-found"
  | "invalid"
  | "conflict"
  | "unavailable"
  | "server";

/** Backend `ErrResponse` body; kinds mirror `config/errors/err_kind.yaml`. */
interface ErrorBody {
  type?: string;
  code?: string;
  description?: { message?: string; title?: string; data?: unknown };
  message?: string;
}

interface Envelope {
  data?: unknown;
  error?: ErrorBody | null;
}

export class ApiError extends Error {
  readonly failure: ApiFailure;
  readonly status: number;
  readonly kind?: string;
  readonly code?: string;
  readonly serverMessage?: string;
  /** Extra payload from `error.description.data`, such as clashing stay allotments. */
  readonly data?: unknown;

  constructor(init: {
    failure: ApiFailure;
    status: number;
    kind?: string;
    code?: string;
    serverMessage?: string;
    data?: unknown;
  }) {
    super(init.serverMessage ?? defaultMessage(init.failure));
    this.name = "ApiError";
    this.failure = init.failure;
    this.status = init.status;
    this.kind = init.kind;
    this.code = init.code;
    this.serverMessage = init.serverMessage;
    this.data = init.data;
  }
}

export function defaultMessage(failure: ApiFailure): string {
  switch (failure) {
    case "network":
      return "We couldn't reach Convene. Check your connection and try again.";
    case "timeout":
      return "Convene is taking too long to respond. Try again in a moment.";
    case "unauthorized":
      return "Your session has ended. Sign in again to continue.";
    case "forbidden":
      return "You don't have access to that.";
    case "not-found":
      return "We couldn't find that.";
    case "invalid":
      return "Some details look off. Check them and try again.";
    case "conflict":
      return "That already exists.";
    case "unavailable":
      return "Convene is temporarily unavailable. Try again in a moment.";
    case "server":
      return "Something went wrong. Please try again.";
  }
}

function classify(status: number, kind?: string): ApiFailure {
  switch (kind) {
    case "ERR_KIND_UNAUTHORIZED":
    case "ERR_KIND_AUTH_FAILED":
      return "unauthorized";
    case "ERR_KIND_FORBIDDEN":
      return "forbidden";
    case "ERR_KIND_NOT_EXIST":
      return "not-found";
    case "ERR_KIND_INVALID":
    case "ERR_KIND_VALIDATION":
    case "ERR_KIND_INVALID_REQUEST":
    case "ERR_KIND_NOT_ACTIVE":
      return "invalid";
    case "ERR_KIND_EXIST":
      return "conflict";
    case "ERR_KIND_SERVICE_UNAVAILABLE":
      return "unavailable";
    case "ERR_KIND_TIMEOUT":
      return "timeout";
  }
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not-found";
  if (status === 409 || status === 422) return "conflict";
  if (status >= 400 && status < 500) return "invalid";
  if (status === 503) return "unavailable";
  if (status === 504) return "timeout";
  return "server";
}

function fromEnvelope(status: number, error: ErrorBody | null | undefined): ApiError {
  return new ApiError({
    failure: classify(status, error?.type),
    status,
    kind: error?.type,
    code: error?.code,
    serverMessage: error?.description?.message?.trim() || error?.message?.trim() || undefined,
    data: error?.description?.data,
  });
}

let onUnauthorized: (() => void) | null = null;

/** Registered once at startup; called when a session-bearing request comes back 401. */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

export const http = create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 20_000,
  headers: { Accept: "application/json" },
});

http.interceptors.request.use((config) => {
  const method = (config.method ?? "get").toLowerCase();
  // GET/HEAD/OPTIONS are body-less. DELETE is often body-less too, but the Go
  // ContentTypeValidator still requires application/json on DELETE — send it.
  if (method !== "get" && method !== "head" && method !== "options") {
    // Multipart uploads must keep the browser-set boundary; everything else is JSON.
    if (typeof FormData !== "undefined" && config.data instanceof FormData) {
      config.headers.delete("Content-Type");
    } else {
      config.headers.set("Content-Type", "application/json");
      config.data ??= {};
    }
  }
  return config;
});

http.interceptors.response.use(
  (response) => {
    const envelope = response.data as Envelope | undefined;
    if (envelope?.error) throw fromEnvelope(response.status, envelope.error);
    response.data = envelope?.data;
    return response;
  },
  (error: AxiosError<Envelope>) => {
    if (isCancel(error)) throw error;

    let apiError: ApiError;
    if (error.response) {
      apiError = fromEnvelope(error.response.status, error.response.data?.error);
    } else if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
      apiError = new ApiError({ failure: "timeout", status: 0 });
    } else {
      apiError = new ApiError({ failure: "network", status: 0 });
    }

    if (apiError.failure === "unauthorized" && !error.config?.skipAuthRedirect) {
      onUnauthorized?.();
    }
    throw apiError;
  },
);

interface RequestOptions<S extends z.ZodType> {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  params?: AxiosRequestConfig["params"];
  schema: S;
  signal?: AbortSignal;
  skipAuthRedirect?: boolean;
}

/** Typed call: the interceptors unwrap the envelope, zod checks the payload shape. */
export async function apiRequest<S extends z.ZodType>(
  path: string,
  { method = "GET", body, params, schema, signal, skipAuthRedirect }: RequestOptions<S>,
): Promise<z.infer<S>> {
  const response = await http.request({
    url: path,
    method,
    data: body,
    params,
    signal,
    skipAuthRedirect,
  });

  const parsed = schema.safeParse(response.data);
  if (!parsed.success) {
    console.error(`Unexpected response shape from ${method} ${path}`, parsed.error);
    throw new ApiError({ failure: "server", status: response.status });
  }
  return parsed.data;
}

export { isAxiosError };
