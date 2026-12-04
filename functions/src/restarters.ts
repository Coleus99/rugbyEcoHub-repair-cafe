// Restarters API v2 calls for devices and events.
// See docs/restarters_api/README.md for the quirks handled here.

const ROOT = "https://restarters.net";
const BASE = `${ROOT}/api/v2`;

export type RepairStatus = "Fixed" | "Repairable" | "End of life";
export type DeviceFields = Record<string, string>;
export type RestartersEvent = {id: number; start: string; title: string};
// Someone confirmed for an event. host: their Restarters role on the event
// is Host (role 3). Volunteers are role 4.
export type Volunteer = {name: string; host: boolean};
const HOST_ROLE = 3;
// Someone in the group with a Restarters account.
export type GroupMember = {user: number; name: string; host: boolean};
type RawMember = {user?: number | null; name?: string | null; host?: boolean};
type EventVolunteer = {
  confirmed?: boolean;
  role?: number | string | null;
  full_name?: string | null;
  volunteer?: {name?: string | null} | null;
};

/** An error response from Restarters, with a readable message. */
export class RestartersError extends Error {
  /**
   * @param {number} status HTTP status from Restarters.
   * @param {string} message Restarters' error message.
   */
  constructor(public status: number, message: string) {
    super(message);
    this.name = "RestartersError";
  }
}

export type Restarters = ReturnType<typeof createRestarters>;

export const createRestarters = (token: string, fetchFn = fetch) => {
  const call = async <T>(
    method: string,
    path: string,
    body?: FormData | URLSearchParams,
  ): Promise<T> => {
    const sep = path.includes("?") ? "&" : "?";
    // Paths starting /api/ are older routes outside v2.
    const base = path.startsWith("/api/") ? ROOT : BASE;
    const url = `${base}${path}${sep}api_token=${encodeURIComponent(token)}`;
    const res = await fetchFn(url, {
      method,
      headers: {Accept: "application/json"},
      body,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new RestartersError(res.status, errorMessage(res, data));
    return data as T;
  };

  return {
    // The group's events between two UK dates (YYYY-MM-DD), inclusive.
    eventsBetween: async (groupId: string, start: string, end: string) => {
      const data = await call<{data: RestartersEvent[]}>(
        "GET",
        `/groups/${groupId}/events?start=${start}T00:00:00Z` +
          `&end=${end}T23:59:59Z`,
      );
      return data.data;
    },

    // The group's latest event on or before the given UK date: that day's
    // session if there is one, otherwise the most recent before it. Looks
    // back 6 months.
    latestEventOnOrBefore: async (groupId: string, date: string) => {
      const from = new Date(`${date}T00:00:00Z`);
      from.setUTCDate(from.getUTCDate() - 183);
      const data = await call<{data: RestartersEvent[]}>(
        "GET",
        `/groups/${groupId}/events?start=${from.toISOString().slice(0, 10)}` +
          `T00:00:00Z&end=${date}T23:59:59Z`,
      );
      const past = data.data
        .filter((e) => londonDate(new Date(e.start)) <= date)
        .sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
      return past[0];
    },

    // Names of the people who've confirmed they're volunteering at an event.
    // Signed-up users have volunteer.name. People added by name only have
    // full_name. Only names and whether they're hosting are kept: no
    // emails or skills.
    eventVolunteers: async (eventId: number): Promise<Volunteer[]> => {
      const data = await call<{volunteers?: EventVolunteer[]}>(
        "GET", `/api/events/${eventId}/volunteers`,
      );
      const byName = new Map<string, Volunteer>();
      for (const v of data.volunteers ?? []) {
        if (!v.confirmed) continue;
        const name = (v.volunteer?.name || v.full_name || "").trim();
        if (!name) continue;
        const host = Number(v.role) === HOST_ROLE;
        byName.set(name, {name, host: host || !!byName.get(name)?.host});
      }
      return [...byName.values()];
    },

    // Members of the group with a Restarters account. Only names, user ids
    // and the host flag are kept.
    groupMembers: async (groupId: string): Promise<GroupMember[]> => {
      const data = await call<{data?: RawMember[]}>(
        "GET", `/groups/${groupId}/volunteers`,
      );
      return (data.data ?? [])
        .filter((m) => m.user && m.name?.trim())
        .map((m) => ({
          user: Number(m.user), name: (m.name ?? "").trim(), host: !!m.host,
        }));
    },

    // Mark someone as coming to an event, as a host would on the event
    // page. A member is added by user id, so it shows against their
    // account. Anyone else is added by name only. Restarters doesn't check
    // for repeats, so check the volunteer list first. Must not be
    // multipart, or PHP drops the fields (as with updateDevice).
    addEventVolunteer: async (
      eventId: number, who: {user: number} | {fullName: string},
    ) => {
      const fields: Record<string, string> = "user" in who ?
        {user: String(who.user)} : {full_name: who.fullName};
      await call("PUT", `/api/events/${eventId}/volunteers`,
        new URLSearchParams(fields));
    },

    // Create needs multipart. The new id is the top-level id.
    createDevice: async (fields: DeviceFields) => {
      const form = new FormData();
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      const data = await call<{id: number | string}>("POST", "/devices", form);
      return Number(data.id);
    },

    // Update must NOT be multipart, or PHP drops every field.
    updateDevice: async (id: number, fields: DeviceFields) => {
      await call("PATCH", `/devices/${id}`, new URLSearchParams(fields));
    },

    deleteDevice: async (id: number) => {
      await call("DELETE", `/devices/${id}`);
    },
  };
};

// For the practice (dev) site: reads still go to Restarters, so the fixer
// list shows real sign-ups, but nothing is ever created, changed or
// deleted there. Sync checks config.practice first, so these only throw if
// something new forgets to.
export const readOnlyRestarters = (restarters: Restarters): Restarters => {
  const refuse = async (): Promise<never> => {
    throw new RestartersError(403, "Practice site: Restarters is read-only.");
  };
  return {
    ...restarters,
    createDevice: refuse,
    updateDevice: refuse,
    deleteDevice: refuse,
    addEventVolunteer: refuse,
  };
};

// Laravel validation errors look like {message, errors: {field: [msg]}}.
const errorMessage = (res: Response, data: unknown) => {
  const d = data as {message?: string; errors?: Record<string, string[]>};
  const fieldErrors = Object.values(d.errors ?? {}).flat();
  if (fieldErrors.length) return fieldErrors.join(" ");
  return d.message || `Restarters returned ${res.status}`;
};

// The calendar date in the UK, as YYYY-MM-DD.
export const londonDate = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/London"}).format(d);

// Midnight at the start of a London day ("2026-11-21"), in ms. Uses the
// UK offset at midday, which is right except for the hour after a clock
// change at 1am, when nobody is checking items in.
export const londonMidnight = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const hour = Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", hour: "numeric", hourCycle: "h23",
  }).format(new Date(Date.UTC(y, m - 1, d, 12))));
  return Date.UTC(y, m - 1, d) - (hour - 12) * 60 * 60 * 1000;
};
