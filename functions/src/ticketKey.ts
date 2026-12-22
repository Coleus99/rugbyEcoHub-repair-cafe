// Ticket keys: the QR code on a job sheet carries one, so a fixer who scans
// it can open and update that one ticket without signing in. A key is
// "<ticket id>.<expiry ms>.<signature>", signed with QR_SIGNING_KEY, and
// works for a few hours after the sheet is printed.
import {createHmac, timingSafeEqual} from "node:crypto";
import {londonMidnight} from "./restarters";

export const TICKET_KEY_HOURS = 4;

const sign = (secret: string, payload: string) =>
  createHmac("sha256", secret).update(payload).digest("base64url");

export const signTicketKey = (secret: string, id: string, expires: number) =>
  `${id}.${expires}.${sign(secret, `${id}.${expires}`)}`;

export type KeyCheck =
  | {ok: true; ticketId: string}
  | {ok: false; reason: "invalid" | "expired"};

export const verifyTicketKey = (
  secret: string,
  key: string,
  now: number,
): KeyCheck => {
  const [id, expires, signature, ...rest] = key.split(".");
  if (!id || !expires || !signature || rest.length || !secret) {
    return {ok: false, reason: "invalid"};
  }
  const expected = Buffer.from(sign(secret, `${id}.${expires}`));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return {ok: false, reason: "invalid"};
  }
  if (Number(expires) < now) return {ok: false, reason: "expired"};
  return {ok: true, ticketId: id};
};

// Session links: shared with the fixers on WhatsApp instead of the
// password, so kept short. "<YYMMDD>.<signature>": the session's date and
// the first 16 characters (96 bits) of an HMAC of "session.<YYMMDD>",
// signed with the same secret. Works for the whole app until midnight
// (UK time) at the end of that day. The "session." in the signed text means
// a ticket key's signature can't pass as one, or the other way round.
const SESSION_SIG_LENGTH = 16;
const sessionSig = (secret: string, day: string) =>
  sign(secret, `session.${day}`).slice(0, SESSION_SIG_LENGTH);

// "2026-12-05" -> "261205"
const shortDay = (date: string) => date.slice(2).replace(/-/g, "");

// When a link for "261205" stops working: midnight at the end of that day.
export const sessionKeyExpires = (day: string) => {
  const next = new Date(Date.UTC(2000 + Number(day.slice(0, 2)),
    Number(day.slice(2, 4)) - 1, Number(day.slice(4, 6)) + 1, 12));
  return londonMidnight(next.toISOString().slice(0, 10));
};

// date: the session's London date, "2026-12-05".
export const signSessionKey = (secret: string, date: string) => {
  const day = shortDay(date);
  return `${day}.${sessionSig(secret, day)}`;
};

export const verifySessionKey = (
  secret: string,
  key: string,
  now: number,
): {ok: true} | {ok: false; reason: "invalid" | "expired"} => {
  const [day, signature, ...rest] = key.split(".");
  if (!/^\d{6}$/.test(day ?? "") || !signature || rest.length || !secret) {
    return {ok: false, reason: "invalid"};
  }
  const expected = Buffer.from(sessionSig(secret, day));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return {ok: false, reason: "invalid"};
  }
  if (sessionKeyExpires(day) <= now) return {ok: false, reason: "expired"};
  return {ok: true};
};

// A session link opens everything except making more session links, so a
// forwarded link can't be renewed for later sessions.
export const sessionKeyAllows = (method: string, path: string) =>
  !(method === "POST" && path === "/api/session-link");

// What a ticket key may do: read the form's options, read, save and
// resync its own ticket, and add or remove its attachments. Not the list,
// other tickets, printing or removing the item from Restarters.
export const keyAllows = (ticketId: string, method: string, path: string) => {
  if (method === "GET" && (path === "/api/meta" ||
    path === "/api/sessions/upcoming")) return true;
  const own = `/api/tickets/${ticketId}`;
  if (path === own) return method === "GET" || method === "PATCH";
  if (path === `${own}/attachments`) {
    return method === "GET" || method === "POST";
  }
  if (path.startsWith(`${own}/attachments/`)) return method === "DELETE";
  return path === `${own}/sync` && method === "POST";
};
