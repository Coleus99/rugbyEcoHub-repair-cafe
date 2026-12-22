import { auth } from "./firebase";
import { activeTicketKey } from "./ticketKey";
import { clearSessionKey, sessionKey } from "./sessionLink";

// Shapes returned by the functions in functions/src/app.ts.
export type Properties = Record<string, string | null>;
// firstName is the only contact detail the API returns.
export type Ticket = { id: string; firstName: string | null; properties: Properties };
export type SyncResult =
  | { status: "Synced"; deviceId: number; eventId: number }
  | { status: "Error"; error: string }
  | { status: "Skipped" }
  // Practice (dev) site: checked but not sent.
  | { status: "Practice"; note: string };
// restartersStatus is set for stages that sync: Fixed, Repairable or End of life.
export type Stage = { id: string; label: string; open: boolean; restartersStatus: string | null };
export type Option = { label: string; value: string };
// The latest repair session (Restarters event) up to today.
export type Session = { id: number; date: string; start: string; title: string };
// signedUp: coming to today's (or the next) session, confirmed on
// Restarters or with I'm coming here. host: hosting that session.
// registered: in the group on Restarters with an account.
export type Fixer = Option & { signedUp: boolean; host?: boolean; registered?: boolean };
// practice: the dev site, which never sends anything to Restarters.
export type Meta = { stages: Stage[]; options: Record<string, Option[]>; fixers?: Fixer[]; practice?: boolean; practiceDate?: string | null; nextSession?: Session | null };

// Everyone who can be picked as a fixer. Older servers only send options.
// The server sorts meta.fixers. The fallback (an older server) is sorted here.
export const fixersOf = (meta: Meta): Fixer[] =>
  meta.fixers ??
  (meta.options.repair_fixer ?? [])
    .map((o) => ({ ...o, signedUp: false }))
    .sort((a, b) => a.label.localeCompare(b.label, "en-GB", { sensitivity: "base" }));

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// fetch for /api routes. Adds the signed-in user's ID token (refreshed by
// Firebase when it's near expiry). If nobody is signed in, the session
// link's key, or else the ticket key from a scanned QR code. Turns error
// responses into ApiError.
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const idToken = await auth.currentUser?.getIdToken();
  const session = idToken ? undefined : sessionKey();
  const key = idToken || session ? undefined : activeTicketKey();
  const authorization = idToken ? `Bearer ${idToken}` : session ? `Session ${session}` : key ? `Ticket ${key}` : undefined;
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(authorization ? { Authorization: authorization } : {}),
      ...init.headers,
    },
  }).catch(() => {
    throw new ApiError(0, "No connection. Check the Wi-Fi and try again.");
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // The link has stopped working (e.g. the key was changed): forget it,
    // so the app asks for the password.
    if (session && res.status === 401) clearSessionKey();
    throw new ApiError(res.status, body.error ?? `Request failed (${res.status})`);
  }
  return body as T;
}

// Stages and dropdown options hardly change, so fetch them once per page load.
// fresh (the list's Refresh button) asks the server to skip its cache too,
// so a late Restarters sign-up shows straight away. Anything showing the
// fixer list hears "repairCafe:meta" and updates.
let metaPromise: Promise<Meta> | undefined;
export const META_EVENT = "repairCafe:meta";
export function getMeta(fresh = false): Promise<Meta> {
  if (fresh || !metaPromise) {
    const request = apiFetch<Meta>(fresh ? "/meta?fresh=1" : "/meta");
    const attempt: Promise<Meta> = request.catch((err) => {
      if (metaPromise === attempt) metaPromise = undefined; // let the next call retry
      throw err;
    });
    metaPromise = attempt;
    if (fresh) request.then(() => window.dispatchEvent(new Event(META_EVENT)), () => undefined);
  }
  return metaPromise;
}

// Upcoming sessions on Restarters, for rebooking a Needs follow-up item.
export type UpcomingSession = { date: string; title: string };
let upcomingPromise: Promise<UpcomingSession[]> | undefined;
export function getUpcomingSessions(): Promise<UpcomingSession[]> {
  upcomingPromise ??= apiFetch<{ sessions: UpcomingSession[] }>("/sessions/upcoming").then(
    (r) => r.sessions,
    () => {
      upcomingPromise = undefined; // let the next call retry
      return [];
    },
  );
  return upcomingPromise;
}

export const getTickets = () => apiFetch<{ tickets: Ticket[]; failedSyncs: number }>("/tickets");

// Tickets completed in the last `days` days (90), newest first.
export const getCompletedTickets = () => apiFetch<{ tickets: Ticket[]; days: number; session: Session | null }>("/tickets/completed");

export const getTicket = (id: string) =>
  apiFetch<{ ticket: Ticket }>(`/tickets/${id}`).then((r) => r.ticket);

// Saves to HubSpot, then syncs to Restarters if the stage calls for it.
export const updateTicket = (id: string, properties: Properties) =>
  apiFetch<{ ticket: Ticket; sync: SyncResult }>(`/tickets/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ properties }),
  });

export const syncTicket = (id: string) =>
  apiFetch<{ ticket: Ticket; sync: SyncResult }>(`/tickets/${id}/sync`, { method: "POST" });

export const removeFromRestarters = (id: string) =>
  apiFetch<{ ticket: Ticket }>(`/tickets/${id}/restarters`, { method: "DELETE" }).then((r) => r.ticket);

// A key for the job sheet's QR code (null if keys aren't set up).
export const getTicketKey = (id: string) => apiFetch<{ key: string | null; expires?: number }>(`/tickets/${id}/key`, { method: "POST" }).then((r) => r.key);

// The link the host shares with the fixers for today's (or the next)
// session. key is null if keys aren't set up or there's no session.
export const getSessionLink = () =>
  apiFetch<{ key: string | null; expires?: number; session: Session | null }>("/session-link", { method: "POST" });

// Fixer attachments. Links last a few minutes, so fetch them when shown.
export type Attachment = { id: string; name: string; extension: string | null; type: string | null; url: string };
export const getAttachments = (id: string) =>
  apiFetch<{ attachments: Attachment[] }>(`/tickets/${id}/attachments`).then((r) => r.attachments);

// Sends the file as the raw body. The server uploads it to HubSpot.
export const addAttachment = (id: string, file: Blob, name: string) =>
  apiFetch<{ ticket: Ticket }>(`/tickets/${id}/attachments?name=${encodeURIComponent(name)}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: file,
  }).then((r) => r.ticket);

export const removeAttachment = (id: string, fileId: string) =>
  apiFetch<{ ticket: Ticket }>(`/tickets/${id}/attachments/${encodeURIComponent(fileId)}`, { method: "DELETE" }).then((r) => r.ticket);

// Checks the visitor in and gives them today's next queue number. A
// returning item also goes back to New with no fixer. printed records the
// first print of the job sheet too.
export const checkIn = (id: string, printed = false) =>
  apiFetch<{ ticket: Ticket }>(`/tickets/${id}/checkin`, { method: "POST", body: JSON.stringify({ printed }) }).then((r) => r.ticket);


// "I'm coming": marks the person as attending the next session on
// Restarters, under their account if they have one. alreadyConfirmed if
// they were on the list already.
export const attend = (name: string) => apiFetch<{ session: Session; alreadyConfirmed: boolean }>("/attend", { method: "POST", body: JSON.stringify({ name }) });
