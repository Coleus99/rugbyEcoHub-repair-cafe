import { useSyncExternalStore } from "react";

// Session links, shared with the fixers on WhatsApp instead of the
// password. Opening one (/s/<key>) opens the whole app until midnight at
// the end of the session's day. The key ("<YYMMDD>.<signature>", the
// session's date) is kept in this browser, so reopening the app later that day still works,
// and sent with API calls when nobody has signed in with the password.
const KEY = "repairCafe.sessionLink";
const EVENT = "repairCafe:sessionLink";

const FORMAT = /^\d{6}\.[\w-]+$/;

// Midnight in the UK at the end of the key's day. The server checks this
// too: here it's only so an old link goes to the sign-in page.
const expiry = (key: string): number => {
  const [y, m, d] = [0, 2, 4].map((i) => Number(key.slice(i, i + 2)));
  const next = new Date(Date.UTC(2000 + y, m - 1, d + 1, 12));
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(next));
  return Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate()) - (hour - 12) * 60 * 60 * 1000;
};

// Used when storage is blocked (e.g. private browsing): works until reload.
let memory = "";

const read = (): string => {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return memory;
  }
};

// Called while the route guard renders, so other components hear about it
// just after, not during the render.
export function storeSessionKey(key: string): void {
  memory = key;
  try {
    localStorage.setItem(KEY, key);
  } catch {
    // ignore
  }
  queueMicrotask(() => window.dispatchEvent(new Event(EVENT)));
}

// A link was opened in this browser but has run out, so the sign-in page
// can say so.
export const sessionLinkExpired = () => FORMAT.test(read()) && !sessionKey();

export function clearSessionKey(): void {
  memory = "";
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EVENT));
}

// The stored key, if it hasn't expired.
export function sessionKey(): string | undefined {
  const key = read();
  return FORMAT.test(key) && expiry(key) > Date.now() ? key : undefined;
}

const subscribe = (onChange: () => void) => {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
};

// The session key, updating when it's stored or cleared.
export const useSessionKey = () => useSyncExternalStore(subscribe, sessionKey, () => undefined);

// The link to share. Short, so it's tidy in WhatsApp.
export const sessionLinkUrl = (key: string) => `${window.location.origin}/s/${key}`;
