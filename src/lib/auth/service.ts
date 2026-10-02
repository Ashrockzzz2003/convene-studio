import { z } from "zod";
import { ApiError, apiRequest } from "@/lib/api/client";
import { loginDataSchema, meDataSchema, type ResetChallenge, type User } from "@/lib/auth/types";

export const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API === "true";

/** The backend has no password-reset endpoints yet; Android mocks this path too. */
export const PASSWORD_RESET_IS_MOCK = true;
export const MOCK_RESET_CODE = "123456";
const RESET_CODE_TTL_MS = 10 * 60 * 1000;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 32;

export class AuthError extends Error {
  constructor(
    readonly reason:
      | "invalid-credentials"
      | "invalid-code"
      | "expired-code"
      | "password-length"
      | "network"
      | "unknown",
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

const MESSAGES = {
  "invalid-credentials": "The email or password you entered is incorrect.",
  "invalid-code": "That code doesn't match. Check the latest email and try again.",
  "expired-code": "That code has expired. Send a new one to continue.",
  "password-length": `Your password must be ${PASSWORD_MIN}–${PASSWORD_MAX} characters.`,
  network: "We couldn't reach Convene. Check your connection and try again.",
  unknown: "Something went wrong. Please try again.",
} as const;

function authError(reason: keyof typeof MESSAGES, message?: string) {
  return new AuthError(reason, message ?? MESSAGES[reason]);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function mockUser(email: string): User {
  const base = { id: crypto.randomUUID(), email, name: null, memberships: [] };
  switch (email) {
    case "guest@example.com":
    case "guest1@gmail.com":
      return {
        ...base,
        name: email === "guest1@gmail.com" ? "Ananya Iyer" : null,
        is_platform_administrator: false,
        is_general_admin: false,
      };
    case "hall.member@example.com":
      return {
        ...base,
        is_platform_administrator: false,
        is_general_admin: false,
        memberships: [
          { org_id: "0198c2d1-0000-7000-8000-000000000001", org_slug: "hall", role: "member" },
        ],
      };
    case "transport@example.com":
    case "transport.admin@example.com":
      return {
        ...base,
        name: "Transport Admin",
        is_platform_administrator: false,
        is_general_admin: false,
        memberships: [
          { org_id: "0198c2d1-0000-7000-8000-000000000002", org_slug: "transport", role: "admin" },
        ],
      };
    case "transport.member@example.com":
      return {
        ...base,
        name: "Transport Member",
        is_platform_administrator: false,
        is_general_admin: false,
        memberships: [
          { org_id: "0198c2d1-0000-7000-8000-000000000002", org_slug: "transport", role: "member" },
        ],
      };
    case "finance@example.com":
    case "finance.admin@example.com":
      return {
        ...base,
        name: "Finance Admin",
        is_platform_administrator: false,
        is_general_admin: false,
        memberships: [
          { org_id: "0198c2d1-0000-7000-8000-000000000006", org_slug: "finance", role: "admin" },
        ],
      };
    case "finance.member@example.com":
      return {
        ...base,
        name: "Finance Member",
        is_platform_administrator: false,
        is_general_admin: false,
        memberships: [
          { org_id: "0198c2d1-0000-7000-8000-000000000006", org_slug: "finance", role: "member" },
        ],
      };
    default:
      return { ...base, is_platform_administrator: true, is_general_admin: false };
  }
}

const MOCK_SESSION_KEY = "convene.mock-session";
/**
 * Set on sign-out and cleared on sign-in. The backend can't revoke sessions yet
 * (`/auth/logout` is unmounted) and the cookie is HttpOnly, so without this a
 * reload would silently restore the session the user just left.
 */
const SIGNED_OUT_KEY = "convene.signed-out";

export async function login(email: string, password: string): Promise<User> {
  const normalized = email.trim().toLowerCase();
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    throw authError("password-length");
  }

  if (USE_MOCK_API) {
    await wait(500);
    if (password === "wrongpass") throw authError("invalid-credentials");
    const user = mockUser(normalized);
    sessionStorage.setItem(MOCK_SESSION_KEY, JSON.stringify(user));
    return user;
  }

  try {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: { email: normalized, password },
      schema: loginDataSchema,
      skipAuthRedirect: true,
    });
    localStorage.removeItem(SIGNED_OUT_KEY);
    return data.user;
  } catch (error) {
    if (!(error instanceof ApiError)) throw authError("unknown");
    if (
      error.failure === "network" ||
      error.failure === "timeout" ||
      error.failure === "unavailable"
    ) {
      throw authError("network", error.message);
    }
    // Failed login is 401 ERR_KIND_AUTH_FAILED / ERR_CODE_INVALID_CREDENTIALS.
    if (error.failure === "unauthorized") {
      throw authError("invalid-credentials", error.serverMessage);
    }
    if (error.failure === "invalid") {
      throw authError("invalid-credentials", error.serverMessage);
    }
    throw authError("unknown", error.serverMessage);
  }
}

/** Resolves to null when there is no valid session. */
export async function fetchCurrentUser(signal?: AbortSignal): Promise<User | null> {
  if (USE_MOCK_API) {
    const raw = sessionStorage.getItem(MOCK_SESSION_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  }
  if (localStorage.getItem(SIGNED_OUT_KEY) === "1") return null;
  try {
    const data = await apiRequest("/auth/me", {
      schema: meDataSchema,
      signal,
      skipAuthRedirect: true,
    });
    return data.user;
  } catch (error) {
    // Hosted API answers missing/invalid session cookies with HTTP 500
    // ERR_KIND_INTERNAL instead of 401. Treat that as signed-out so the app
    // can reach /sign-in instead of crashing the root suspense boundary.
    if (
      error instanceof ApiError &&
      (error.failure === "unauthorized" ||
        error.failure === "forbidden" ||
        error.failure === "invalid" ||
        error.failure === "server")
    ) {
      return null;
    }
    throw error;
  }
}

export async function logout(): Promise<void> {
  if (USE_MOCK_API) {
    sessionStorage.removeItem(MOCK_SESSION_KEY);
    return;
  }
  localStorage.setItem(SIGNED_OUT_KEY, "1");
  try {
    await apiRequest("/auth/logout", {
      method: "POST",
      schema: z.unknown(),
      skipAuthRedirect: true,
    });
  } catch {
    // ignored
  }
}

export async function requestPasswordReset(email: string): Promise<ResetChallenge> {
  await wait(600);
  return { email: email.trim().toLowerCase(), expiresAt: Date.now() + RESET_CODE_TTL_MS };
}

export async function resetPassword(
  challenge: ResetChallenge,
  code: string,
  newPassword: string,
): Promise<void> {
  await wait(600);
  if (Date.now() > challenge.expiresAt) throw authError("expired-code");
  if (code !== MOCK_RESET_CODE) throw authError("invalid-code");
  if (newPassword.length < PASSWORD_MIN || newPassword.length > PASSWORD_MAX) {
    throw authError("password-length");
  }
}
