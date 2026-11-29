import { Link, useSearchParams } from "react-router";
import logoUrl from "../assets/EcoHubRepairCafeUpdated.webp";
import rsvpUrl from "../assets/restarters-rsvp.png";
import { RESTARTERS_GROUP_INVITE, RESTARTERS_GROUP_PAGE } from "../lib/restartersLinks";

// Booking a walk-in on the day: the form for the reception laptop, and a
// sheet to print with a QR code to the same form.
const IN_PERSON_FORM = "https://www.rugbyecohub.org/services/repair-cafe/book-in-person";
const IN_PERSON_QR_SHEET = "https://docs.google.com/document/d/1UwNQjkblbWdkrm_9earQHUxno97F6R3-ZXUF8tF6tt4/edit?tab=t.0";

// How the app works, with a tab for fixers and one for hosts. /help?for=host
// opens on the hosts' tab: the header's Help does that for a host. Public,
// so the link can be shared before someone has the password.
// PLACEHOLDER: the wording below is a first draft to be replaced.
export default function Help() {
  const [params, setParams] = useSearchParams();
  const forHosts = params.get("for") === "host";
  const choose = (host: boolean) => setParams(host ? { for: "host" } : {}, { replace: true });

  return (
    <>
      <header>
        <Link to="/">
          <img src={logoUrl} className="logo" alt="Repair Cafe logo" />
        </Link>
        <Link to="/">Open the app</Link>
      </header>
      <main className="help-page">
        <h1>How the app works</h1>
        <p className="notice">Draft help. The wording here is a placeholder and will change.</p>

        <div className="tabs" role="tablist" aria-label="Help for">
          <button type="button" role="tab" className="tab" aria-selected={!forHosts} onClick={() => choose(false)}>
            For fixers
          </button>
          <button type="button" role="tab" className="tab" aria-selected={forHosts} onClick={() => choose(true)}>
            For hosts
          </button>
        </div>

        <div role="tabpanel">{forHosts ? <HostHelp /> : <FixerHelp />}</div>

        <h2>Questions</h2>
        <p>Ask the host on the day.</p>
      </main>
    </>
  );
}

function FixerHelp() {
  return (
    <>
      <h2>Before the session</h2>
      <ol>
        <li>Sign in with the shared password and choose your name.</li>
        <li>
          Press <strong>I'm coming</strong>. The hosts can see who's coming, and your name goes to the top of the fixer lists.
        </li>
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
      <p>
        Can't come after all? Update your RSVP status on Restarters at the{" "}
        <a href={RESTARTERS_GROUP_PAGE} target="_blank" rel="noreferrer">
          group's events list
        </a>
        , or message the host on WhatsApp.
      </p>
      <img src={rsvpUrl} alt="The Repair Cafe Rugby events list on Restarters, with the RSVP button next to the session" className="who-screenshot" />

      <h2>On the day</h2>
      <ol>
        <li>
          Sign in and choose your name. If you didn't say you were coming, press <strong>I'm here today</strong>.
        </li>
        <li>The Repairs tab shows the items the host has assigned to you, with their queue numbers from the whiteboard.</li>
        <li>Untick Only mine to see items nobody has been given yet. If the host hasn't assigned one, press Take it to make it yours.</li>
        <li>Open the item, record what you found and what you did, and choose the outcome.</li>
        <li>Saving as Repaired, Can't repair or Needs follow-up sends the item to Restarters.</li>
      </ol>
    </>
  );
}

function HostHelp() {
  return (
    <>
      <h2>Before the session</h2>
      <ol>
        <li>
          Confirm you're hosting the session on Restarters. The app then opens on <strong>Host check in</strong> for you.
        </li>
        <li>
          If a volunteer can't come after all, remove them from the session on the{" "}
          <a href={RESTARTERS_GROUP_PAGE} target="_blank" rel="noreferrer">
            group's events list
          </a>{" "}
          on Restarters. They drop out of "Coming to the session" in the app within 10 minutes, or straight away after pressing Refresh.
        </li>
      </ol>

      <h2>When people arrive</h2>
      <ol>
        <li>
          Find their booking on <strong>Host check in</strong>. Today's bookings are at the top. Search by name, item or reference if you can't see it.
        </li>
        <li>
          Press <strong>Check in</strong>. The app gives the item the next queue number. Write the number and the item on the whiteboard.
        </li>
        <li>Choose a fixer straight away in the green message, if you know who'll take it. Printing a job sheet is optional.</li>
        <li>
          Otherwise, go to <strong>Repairs</strong> later and choose a fixer on the item. Fixers can also take unassigned items themselves.
        </li>
        <li>
          Someone who didn't book? Open the{" "}
          <a href={IN_PERSON_FORM} target="_blank" rel="noreferrer">
            in-person booking form
          </a>{" "}
          on the laptop and fill it in with them, or let them scan the QR code on the{" "}
          <a href={IN_PERSON_QR_SHEET} target="_blank" rel="noreferrer">
            printable booking sign
          </a>{" "}
          with their phone. Then press Refresh and check them in.
        </li>
      </ol>

      <h2>At the end of the session</h2>
      <ol>
        <li>Anything still under Today on Host check in is a no-show.</li>
        <li>
          Check the <strong>Done</strong> tab. Any item with a sync error hasn't reached Restarters. Open it to see why, fix it and save.
        </li>
      </ol>
    </>
  );
}
