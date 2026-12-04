import { useSyncExternalStore } from "react";

// Session links, shared with the fixers on WhatsApp instead of the
// password. Opening one (/?session=...) opens the whole app until midnight
// at the end of the session's day. The key ("session.<event>.<expiry>.<sig>")
// is kept in this browser, so reopening the app later that day still works,
// and sent with API calls when nobody has signed in with the password.
const KEY = "repairCafe.sessionLink";
const EVENT = "repairCafe:sessionLink";

const expiry = (key: string) => Number(key.split(".")[2]) || 0;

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
export const sessionLinkExpired = () => read().startsWith("session.") && !sessionKey();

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
  return key.startsWith("session.") && expiry(key) > Date.now() ? key : undefined;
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

// The link to share: the app's home page with the key.
export const sessionLinkUrl = (key: string) => `${window.location.origin}/?session=${encodeURIComponent(key)}`;
