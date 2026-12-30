import { describe, expect, it } from "vitest";
import type { Ticket } from "./api";
import { assignChanges, awaitingCheckIn, byQueue, isLot, isPrinted, printGroups, queueLabel, splitTabs, todaysNumber } from "./listTab";

const ticket = (repair_printed_at: string | null, hs_pipeline_stage = "1") => ({
  id: "1",
  firstName: null,
  properties: { repair_printed_at, hs_pipeline_stage },
});

describe("isPrinted", () => {
  it("is true once a job sheet has been printed", () => {
    expect(isPrinted(ticket("2026-11-21T10:05:00Z"))).toBe(true);
    expect(isPrinted(ticket(null))).toBe(false);
  });
});

describe("awaitingCheckIn", () => {
  it("is a new booking with no job sheet yet", () => {
    expect(awaitingCheckIn(ticket(null), "1")).toBe(true);
    expect(awaitingCheckIn(ticket("2026-11-21T10:05:00Z"), "1")).toBe(false);
    expect(awaitingCheckIn({ id: "1", firstName: null, properties: { hs_pipeline_stage: "1", repair_checked_in_at: "2026-11-21T10:05:00Z" } }, "1")).toBe(false);
  });

  it("counts a ticket moved past New as checked in, printed or not", () => {
    expect(awaitingCheckIn(ticket(null, "2"), "1")).toBe(false);
  });
});

describe("assignChanges", () => {
  const stages = [
    { id: "1", label: "New", open: true, restartersStatus: null },
    { id: "2", label: "In Progress", open: true, restartersStatus: null },
    { id: "6", label: "Needs follow-up", open: true, restartersStatus: "Repairable" },
    { id: "3", label: "Repaired", open: false, restartersStatus: "Fixed" },
  ];

  it("moves a new item to In Progress", () => {
    expect(assignChanges(ticket(null, "1"), "Paul F", stages)).toEqual({ repair_fixer: "Paul F", hs_pipeline_stage: "2" });
  });

  it("moves an In Progress item back to New when unassigned", () => {
    expect(assignChanges(ticket(null, "2"), "", stages)).toEqual({ repair_fixer: "", hs_pipeline_stage: "1" });
  });

  it("only changes the fixer once it's past New", () => {
    expect(assignChanges(ticket(null, "2"), "Pete N", stages)).toEqual({ repair_fixer: "Pete N" });
  });
});

describe("printGroups", () => {
  const stages = [
    { id: "1", label: "New", open: true, restartersStatus: null },
    { id: "2", label: "In Progress", open: true, restartersStatus: null },
    { id: "6", label: "Needs follow-up", open: true, restartersStatus: "Repairable" },
  ];
  const t = (id: string, stage: string, date: string | null, extra: Record<string, string | null> = {}) => ({
    id,
    firstName: null,
    properties: { hs_pipeline_stage: stage, requested_repair_date: date, repair_printed_at: null, ...extra },
  });
  const ids = (list: { id: string }[]) => list.map((x) => x.id);
  const today = "2026-11-21";
  const tickets = [
    t("walk-in", "1", null),
    t("today", "1", "2026-11-21"),
    t("missed", "1", "2026-11-07"),
    t("later", "1", "2026-12-19"),
    t("soon", "1", "2026-12-05"),
    t("printed", "1", "2026-11-21", { repair_printed_at: "2026-11-21T10:00:00Z" }),
    t("back-today", "6", "2026-11-21", { repair_next_steps: "More time needed" }),
    t("back-later", "6", "2026-12-05", { repair_next_steps: "More time needed" }),
    t("back-unbooked", "6", null, { repair_next_steps: "More time needed" }),
    t("pro-help", "6", null, { repair_next_steps: "Professional help" }),
    t("working", "2", "2026-11-21"),
  ];

  it("splits bookings into today and upcoming, with undated returns last", () => {
    const groups = printGroups(tickets, stages, today);
    expect(ids(groups.today)).toEqual(["walk-in", "today", "missed", "back-today"]);
    expect(ids(groups.upcoming)).toEqual(["soon", "back-later", "later", "back-unbooked"]);
  });
});

describe("isLot", () => {
  const lot = (repair_lot_item?: string | null): Ticket => ({ id: "1", firstName: null, properties: repair_lot_item === undefined ? {} : { repair_lot_item } });

  it("is true only when the LOT form ticked the box", () => {
    expect(isLot(lot("true"))).toBe(true);
    expect(isLot(lot("false"))).toBe(false);
    expect(isLot(lot(null))).toBe(false);
    expect(isLot(lot())).toBe(false);
  });
});

describe("splitTabs", () => {
  const stages = [
    { id: "1", label: "New", open: true, restartersStatus: null },
    { id: "2", label: "In Progress", open: true, restartersStatus: null },
    { id: "6", label: "Needs follow-up", open: true, restartersStatus: "Repairable" },
  ];
  const t = (id: string, stage: string, extra: Record<string, string | null> = {}) => ({
    id,
    firstName: null,
    properties: { hs_pipeline_stage: stage, requested_repair_date: null, repair_printed_at: null, ...extra },
  });
  const ids = (list: { id: string }[]) => list.map((x) => x.id);
  const LOT = { repair_lot_item: "true" };
  const tickets = [
    t("walk-in", "1"),
    t("working", "2", { repair_checked_in_at: "2026-11-21T10:05:00Z" }),
    t("back", "6", { repair_next_steps: "More time needed" }),
    t("pro-help", "6", { repair_next_steps: "Professional help" }),
    t("lot-new", "1", LOT),
    t("lot-working", "2", LOT),
    t("lot-back", "6", { ...LOT, repair_next_steps: "More time needed" }),
    t("lot-pro-help", "6", { ...LOT, repair_next_steps: "Professional help" }),
  ];
  const tabs = splitTabs(tickets, stages, "2026-11-21");

  it("puts every open LOT ticket on the LOT tab, whatever its stage", () => {
    expect(ids(tabs.lot)).toEqual(["lot-new", "lot-working", "lot-back", "lot-pro-help"]);
  });

  it("keeps LOT tickets off Check in, Repairs and the follow-ups on Done", () => {
    expect(ids(tabs.toPrint)).toEqual(["walk-in", "back"]);
    expect(ids(tabs.repairs)).toEqual(["working"]);
    expect(ids(tabs.finishedFollowUps)).toEqual(["pro-help"]);
  });

  it("splits other tickets as printGroups does", () => {
    const visits = tickets.filter((x) => !isLot(x));
    expect(tabs.groups).toEqual(printGroups(visits, stages, "2026-11-21"));
  });
});

describe("queue numbers", () => {
  const q = (id: string, n: string | null, at: string | null) => ({ id, firstName: null, properties: { repair_queue_number: n, repair_checked_in_at: at } });
  const TODAY = "2026-11-21";

  it("only counts today's number", () => {
    expect(todaysNumber(q("a", "7", "2026-11-21T10:05:00Z"), TODAY)).toBe("7");
    expect(todaysNumber(q("a", "7", "2026-11-07T10:05:00Z"), TODAY)).toBeNull();
    expect(todaysNumber(q("a", null, null), TODAY)).toBeNull();
  });

  it("dates an earlier session's number", () => {
    expect(queueLabel(q("a", "7", "2026-11-21T10:05:00Z"), TODAY)).toBe("7");
    expect(queueLabel(q("a", "2", "2026-11-07T10:05:00Z"), TODAY)).toBe("No. 2 · Sat 7 Nov");
    expect(queueLabel(q("a", null, null), TODAY)).toBe("");
  });

  it("puts today's queue first in number order", () => {
    const list = [q("old", "1", "2026-11-07T10:00:00Z"), q("ten", "10", "2026-11-21T11:00:00Z"), q("none", null, null), q("two", "2", "2026-11-21T10:10:00Z")];
    expect(byQueue(list, TODAY).map((t) => t.id)).toEqual(["two", "ten", "old", "none"]);
  });
});
