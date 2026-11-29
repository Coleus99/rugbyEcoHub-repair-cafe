import type { Session } from "./api";

// Links for volunteers to sign up on Restarters and confirm they're coming.
// Confirming for a session puts their name at the top of the fixer lists.

// Joins the Rugby Eco Hub group. Needs a free Restarters account.
export const RESTARTERS_GROUP_INVITE = "https://restarters.net/group/invite/NRhiYe33NED2PhNFyNZcuuy9MyCpom";

// The group's page, listing its events with RSVP buttons. Used when the next
// session isn't known (Restarters didn't answer).
export const RESTARTERS_GROUP_PAGE = "https://restarters.net/group/view/116";

// Confirms attendance at one session (event).
export const rsvpLink = (session: Session | null | undefined) => (session ? `https://restarters.net/party/join/${session.id}` : RESTARTERS_GROUP_PAGE);
