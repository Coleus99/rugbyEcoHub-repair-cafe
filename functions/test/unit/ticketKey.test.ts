import {describe, expect, it} from "vitest";
import {
  keyAllows, sessionKeyExpires, signSessionKey, signTicketKey,
  verifySessionKey, verifyTicketKey,
} from "../../src/ticketKey";

const SECRET = "test-secret";
const NOW = Date.parse("2026-11-21T10:00:00Z");

describe("ticket keys", () => {
  it("accepts its own key before it expires", () => {
    const key = signTicketKey(SECRET, "123", NOW + 1000);
    expect(verifyTicketKey(SECRET, key, NOW))
      .toEqual({ok: true, ticketId: "123"});
  });

  it("rejects an expired key", () => {
    const key = signTicketKey(SECRET, "123", NOW - 1);
    expect(verifyTicketKey(SECRET, key, NOW))
      .toEqual({ok: false, reason: "expired"});
  });

  it("rejects a key edited to another ticket or a later expiry", () => {
    const [, expires, sig] = signTicketKey(SECRET, "123", NOW + 1000)
      .split(".");
    expect(verifyTicketKey(SECRET, `456.${expires}.${sig}`, NOW).ok)
      .toBe(false);
    expect(verifyTicketKey(SECRET, `123.${NOW + 9e9}.${sig}`, NOW).ok)
      .toBe(false);
  });

  it("rejects a key signed with another secret, or rubbish", () => {
    const key = signTicketKey("other", "123", NOW + 1000);
    expect(verifyTicketKey(SECRET, key, NOW).ok).toBe(false);
    expect(verifyTicketKey(SECRET, "nonsense", NOW).ok).toBe(false);
    expect(verifyTicketKey("", signTicketKey("", "1", NOW + 1), NOW).ok)
      .toBe(false);
  });

  it("only opens its own ticket", () => {
    expect(keyAllows("123", "GET", "/api/tickets/123")).toBe(true);
    expect(keyAllows("123", "PATCH", "/api/tickets/123")).toBe(true);
    expect(keyAllows("123", "POST", "/api/tickets/123/sync")).toBe(true);
    expect(keyAllows("123", "GET", "/api/tickets/123/attachments"))
      .toBe(true);
    expect(keyAllows("123", "POST", "/api/tickets/123/attachments"))
      .toBe(true);
    expect(keyAllows("123", "DELETE", "/api/tickets/123/attachments/9"))
      .toBe(true);
    expect(keyAllows("123", "POST", "/api/tickets/456/attachments"))
      .toBe(false);
    expect(keyAllows("123", "GET", "/api/meta")).toBe(true);
    expect(keyAllows("123", "GET", "/api/tickets/456")).toBe(false);
    expect(keyAllows("123", "GET", "/api/tickets")).toBe(false);
    expect(keyAllows("123", "DELETE", "/api/tickets/123/restarters"))
      .toBe(false);
    expect(keyAllows("123", "POST", "/api/tickets/123/key")).toBe(false);
    expect(keyAllows("123", "POST", "/api/tickets/123/printed")).toBe(false);
    expect(keyAllows("123", "POST", "/api/tickets/123/checkin")).toBe(false);
  });
});

describe("session keys", () => {
  const key = signSessionKey(SECRET, "2026-12-05");

  it("is short: the date and a 16-character signature", () => {
    expect(key).toMatch(/^261205\.[\w-]{16}$/);
  });

  it("works until midnight UK time at the end of the session day", () => {
    expect(verifySessionKey(SECRET, key, Date.parse("2026-12-05T23:59:59Z")))
      .toEqual({ok: true});
    expect(verifySessionKey(SECRET, key, Date.parse("2026-12-06T00:00:00Z")))
      .toEqual({ok: false, reason: "expired"});
    // British Summer Time: midnight is 23:00 UTC.
    const summer = signSessionKey(SECRET, "2026-07-04");
    expect(verifySessionKey(SECRET, summer,
      Date.parse("2026-07-04T23:00:00Z")).ok).toBe(false);
    expect(sessionKeyExpires("261231"))
      .toBe(Date.parse("2027-01-01T00:00:00Z"));
  });

  it("rejects another secret, an edited date or a ticket key", () => {
    expect(verifySessionKey("other", key, NOW).ok).toBe(false);
    expect(verifySessionKey(SECRET, `261212.${key.split(".")[1]}`, NOW).ok)
      .toBe(false);
    expect(verifySessionKey(SECRET,
      signTicketKey(SECRET, "123", NOW + 1000), NOW).ok).toBe(false);
  });
});
