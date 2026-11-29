import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe, expect, it, vi} from "vitest";
import {
  createRestarters,
  readOnlyRestarters,
  londonDate,
  RestartersError,
} from "../../src/restarters";

const respond = (status: number, body: unknown) =>
  vi.fn<typeof fetch>(async () => Response.json(body, {status}));

// Shape saved from the real API on 22 November 2026, with made-up people.
const VOLUNTEERS = JSON.parse(readFileSync(resolve(__dirname,
  "../../../docs/restarters_api/getEventVolunteersResponse.json"), "utf8"));

describe("Restarters client", () => {
  it("lists confirmed volunteers' names and hosts, from the older route",
    async () => {
      const fetchFn = respond(200, VOLUNTEERS);
      const restarters = createRestarters("tok", fetchFn);

      const names = await restarters.eventVolunteers(19169);

      // role 3 is Host on Restarters, 4 is Restarter.
      expect(names).toEqual([
        {name: "Alex Example", host: true},
        {name: "Sam Sample", host: true},
        {name: "Jo Walkin", host: false},
      ]);
      expect(fetchFn.mock.calls[0][0])
        .toBe("https://restarters.net/api/events/19169/volunteers?api_token=tok");
    });

  it("lists group members with accounts, names and ids only", async () => {
    const fetchFn = respond(200, {data: [
      {id: 1, user: 768, group: 116, name: "Martin Bryant", host: true},
      {id: 2, user: null, group: 116, name: "No Account", host: false},
    ]});
    const members = await createRestarters("tok", fetchFn).groupMembers("116");
    expect(members).toEqual([{user: 768, name: "Martin Bryant", host: true}]);
    expect(fetchFn.mock.calls[0][0]).toBe(
      "https://restarters.net/api/v2/groups/116/volunteers?api_token=tok");
  });

  it("adds an event volunteer by user id or name, not multipart",
    async () => {
      const fetchFn = respond(200, {success: true});
      const restarters = createRestarters("tok", fetchFn);
      await restarters.addEventVolunteer(19170, {user: 768});
      await restarters.addEventVolunteer(19170, {fullName: "Jo Walkin"});

      const [url, init] = fetchFn.mock.calls[0];
      expect(url).toBe(
        "https://restarters.net/api/events/19170/volunteers?api_token=tok");
      expect(init?.method).toBe("PUT");
      expect(init?.body).toBeInstanceOf(URLSearchParams);
      expect(String(init?.body)).toBe("user=768");
      expect(String(fetchFn.mock.calls[1][1]?.body))
        .toBe("full_name=Jo+Walkin");
    });

  it("never writes when read only (practice site)", async () => {
    const fetchFn = respond(200, {id: 1});
    const restarters = readOnlyRestarters(createRestarters("tok", fetchFn));

    await expect(restarters.createDevice({eventid: "1"})).rejects.toThrow();
    await expect(restarters.updateDevice(1, {})).rejects.toThrow();
    await expect(restarters.deleteDevice(1)).rejects.toThrow();
    await expect(restarters.addEventVolunteer(1, {user: 2})).rejects.toThrow();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("creates a device with multipart and returns the top-level id",
    async () => {
      const fetchFn = respond(200, {id: 253142, device: {}, stats: {}});
      const restarters = createRestarters("tok", fetchFn);

      const id = await restarters.createDevice({eventid: "1", category: "43"});

      expect(id).toBe(253142);
      const [url, init] = fetchFn.mock.calls[0];
      expect(url).toBe("https://restarters.net/api/v2/devices?api_token=tok");
      expect(init?.method).toBe("POST");
      expect(init?.body).toBeInstanceOf(FormData);
    });

  it("updates with a url-encoded body, because PHP drops multipart PATCH",
    async () => {
      const fetchFn = respond(200, {id: "253142"});
      const restarters = createRestarters("tok", fetchFn);

      await restarters.updateDevice(253142, {eventid: "1"});

      const [url, init] = fetchFn.mock.calls[0];
      expect(url).toContain("/devices/253142?api_token=tok");
      expect(init?.method).toBe("PATCH");
      expect(init?.body).toBeInstanceOf(URLSearchParams);
    });

  it("joins Laravel's field errors into one message", async () => {
    const fetchFn = respond(422, {
      message: "The given data was invalid.",
      errors: {eventid: ["The eventid field is required."]},
    });
    const restarters = createRestarters("tok", fetchFn);

    const err = await restarters.createDevice({}).catch((e) => e);

    expect(err).toBeInstanceOf(RestartersError);
    expect(err.status).toBe(422);
    expect(err.message).toBe("The eventid field is required.");
  });

  it("picks that day's event, or the most recent before it", async () => {
    const fetchFn = respond(200, {data: [
      {id: 1, start: "2026-11-07T10:00:00+00:00", title: "Earlier"},
      {id: 2, start: "2026-11-21T10:00:00+00:00", title: "Latest"},
      {id: 3, start: "2026-10-17T09:00:00+00:00", title: "Oldest"},
    ]});
    const restarters = createRestarters("tok", fetchFn);

    expect((await restarters.latestEventOnOrBefore("116", "2026-11-21"))?.id)
      .toBe(2);
    expect(fetchFn.mock.calls[0][0]).toContain(
      "/groups/116/events?start=2026-05-22T00:00:00Z&end=2026-11-21T23:59:59Z",
    );
  });

  it("ignores events after the date, even if the API returns them",
    async () => {
      const fetchFn = respond(200, {data: [
        {id: 1, start: "2026-11-07T10:00:00+00:00", title: "Past"},
        {id: 2, start: "2026-11-21T10:00:00+00:00", title: "Future"},
      ]});
      const restarters = createRestarters("tok", fetchFn);
      expect((await restarters.latestEventOnOrBefore("116", "2026-11-08"))?.id)
        .toBe(1);
    });

  it("returns undefined when there are no events", async () => {
    const restarters = createRestarters("tok", respond(200, {data: []}));
    expect(await restarters.latestEventOnOrBefore("116", "2026-11-08"))
      .toBeUndefined();
  });
});

describe("londonDate", () => {
  it("uses UK time, so late evening in summer is still the same day", () => {
    expect(londonDate(new Date("2026-07-04T23:30:00Z"))).toBe("2026-07-05");
    expect(londonDate(new Date("2026-11-21T23:30:00Z"))).toBe("2026-11-21");
  });
});
