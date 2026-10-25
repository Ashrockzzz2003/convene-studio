const apiOrigin = import.meta.env.VITE_CONVENE_API_ORIGIN;

/** Same-origin agent call. The header tells the shared server which Convene API this deployment uses. */
export function agentFetch(input: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (apiOrigin) headers.set("x-convene-api-origin", apiOrigin);
  return fetch(input, { ...init, headers, credentials: init.credentials ?? "include" });
}
