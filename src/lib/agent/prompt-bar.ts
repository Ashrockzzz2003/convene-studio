import { useSyncExternalStore } from "react";

const KEY = "convene.prompt-bar";
const VISITS_KEY = "convene.prompt-bar-visits";
const ASKED_KEY = "convene.prompt-bar-asked";
const SESSION_KEY = "convene.prompt-bar-visit";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function hasStore() {
  return typeof localStorage !== "undefined" && typeof sessionStorage !== "undefined";
}

/** Shown unless this browser has turned the desk prompt bar off. */
export function promptBarShown(): boolean {
  if (!hasStore()) return true;
  return localStorage.getItem(KEY) !== "0";
}

export function setPromptBarShown(shown: boolean) {
  localStorage.setItem(KEY, shown ? "1" : "0");
  for (const listener of listeners) listener();
}

export function usePromptBar() {
  const shown = useSyncExternalStore(subscribe, promptBarShown, () => true);
  return [shown, setPromptBarShown] as const;
}

/** Count one look per browser session. A refresh in the same tab does not count again. */
export function notePromptBarVisit() {
  if (!hasStore()) return;
  if (sessionStorage.getItem(SESSION_KEY) === "1") return;
  sessionStorage.setItem(SESSION_KEY, "1");
  const next = Number(localStorage.getItem(VISITS_KEY) || "0") + 1;
  localStorage.setItem(VISITS_KEY, String(Number.isFinite(next) ? next : 1));
  for (const listener of listeners) listener();
}

/** Ask once, the second time this browser sees the bar, until they answer. */
export function promptBarAsk(): boolean {
  if (!hasStore()) return false;
  if (localStorage.getItem(ASKED_KEY) === "1") return false;
  return Number(localStorage.getItem(VISITS_KEY) || "0") >= 2;
}

export function dismissPromptBarAsk() {
  localStorage.setItem(ASKED_KEY, "1");
  for (const listener of listeners) listener();
}

export function usePromptBarAsk() {
  return useSyncExternalStore(subscribe, promptBarAsk, () => false);
}
