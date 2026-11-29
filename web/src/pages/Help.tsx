import { Link } from "react-router";
import logoUrl from "../assets/EcoHubRepairCafeUpdated.webp";
import rsvpUrl from "../assets/restarters-rsvp.png";
import { RESTARTERS_GROUP_INVITE, RESTARTERS_GROUP_PAGE } from "../lib/restartersLinks";

// How the app works, for fixers. Public, so the link can be shared before
// someone has the password.
// PLACEHOLDER: the wording below is a first draft to be replaced.
export default function Help() {
  return (
    <>
      <header>
        <Link to="/">
          <img src={logoUrl} className="logo" alt="Repair Cafe logo" />
        </Link>
        <Link to="/">Open the app</Link>
      </header>
      <main className="help-page">
        <h1>How the app works for fixers</h1>
        <p className="notice">Draft help. The wording here is a placeholder and will change.</p>

        <h2>Before the session</h2>
        <ol>
          <li>Sign in with the shared password and choose your name.</li>
          <li>Press <strong>I'm coming</strong>. The hosts can see who's coming, and your name goes to the top of the fixer lists.</li>
          <li>
            Optional:{" "}
            <a href={RESTARTERS_GROUP_INVITE} target="_blank" rel="noreferrer">
              join the Rugby Eco Hub group on Restarters
            </a>{" "}
            to get invites and reminders for each session. If you have an account, you can also press <strong>RSVP</strong> next to the session on the{" "}
            <a href={RESTARTERS_GROUP_PAGE} target="_blank" rel="noreferrer">
              group's events list
            </a>
            .
          </li>
        </ol>
        <img src={rsvpUrl} alt="The Repair Cafe Rugby events list on Restarters, with the RSVP button next to the session" className="who-screenshot" />

        <h2>On the day</h2>
        <ol>
          <li>Sign in and choose your name. If you didn't say you were coming, press <strong>I'm here today</strong>.</li>
          <li>The Repairs tab shows the items the host has assigned to you, with their queue numbers from the whiteboard.</li>
          <li>Untick Only mine to see items nobody has been given yet. If the host hasn't assigned one, press Take it to make it yours.</li>
          <li>Open the item, record what you found and what you did, and choose the outcome.</li>
          <li>Saving as Repaired, Can't repair or Needs follow-up sends the item to Restarters.</li>
        </ol>

        <h2>Hosts</h2>
        <p>If you're hosting on Restarters, the app opens on Check in. Check people in as they arrive and write their number on the whiteboard.</p>

        <h2>Questions</h2>
        <p>Ask the host on the day.</p>
      </main>
    </>
  );
}
