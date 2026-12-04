import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import logoUrl from "../assets/EcoHubRepairCafeUpdated.webp";
import rsvpUrl from "../assets/restarters-rsvp.png";
import whoNotComingYetUrl from "../assets/help/who-not-coming-yet.png";
import whoComingUrl from "../assets/help/who-coming.png";
import onlyMineUrl from "../assets/help/only-mine.png";
import takeItUrl from "../assets/help/take-it.png";
import itemStartedUrl from "../assets/help/item-started.png";
import repairDetailsUrl from "../assets/help/repair-details.png";
import savedUrl from "../assets/help/saved.png";
import { RESTARTERS_GROUP_INVITE, RESTARTERS_GROUP_PAGE } from "../lib/restartersLinks";
import { getSessionLink, type Session } from "../lib/api";
import { useAuth } from "../lib/useAuth";
import { sessionLinkUrl } from "../lib/sessionLink";
import { formatDate } from "../lib/format";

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

        <h2>Printing</h2>
        <p>
          Printing is a fallback, for when a phone or the Wi-Fi isn't working. A host can print a job sheet for any item, from <strong>Print sheet</strong> on Host check in or <strong>Print</strong> on Repairs. The sheet has the item's details, space to write the repair by hand, and a QR code. Scanning the code opens that item in the app for a few hours, without signing in. Anything written on paper needs typing into the app afterwards.
        </p>

        <h2>Questions</h2>
        <p>Ask the host on the day.</p>
      </main>
    </>
  );
}

function FixerHelp() {
  return (
    <>
      <div className="help-signin">
        <p>
          <strong>Signing in:</strong> on the day, the host shares a link to the app in the WhatsApp group. Open it on your phone and you're in, with no password, until the end of that day.
        </p>
        <p>
          No link? Sign in with <strong>repaircaferugby@gmail.com</strong> and the password. Ask the host for it.
        </p>
        <p>Restarters has a separate login, which is optional. See step 3 below.</p>
      </div>

      <h2>Before the session</h2>
      <ol>
        <li>
          Open the app from the host's link, or sign in with the password, and choose your name. If you're not on the list for the session yet, press <strong>I'm coming</strong>. The hosts can see who's coming, and your name goes to the top of the fixer lists.
          <Shot src={whoNotComingYetUrl} alt="Who's using this device, with a name chosen and the I'm here today button" narrow />
        </li>
        <li>
          Once you're on the list, it says you're down as coming. Press <strong>Continue</strong>.
          <Shot src={whoComingUrl} alt="Who's using this device, saying You're down as coming today, with Continue" narrow />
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
          <Shot src={rsvpUrl} alt="The Repair Cafe Rugby events list on Restarters, with the RSVP button next to the session" />
        </li>
      </ol>
      <p>
        Can't come after all? Update your RSVP status on Restarters at the{" "}
        <a href={RESTARTERS_GROUP_PAGE} target="_blank" rel="noreferrer">
          group's events list
        </a>
        , or message the host on WhatsApp.
      </p>

      <h2>On the day</h2>
      <ol>
        <li>
          Open the app from today's link in the WhatsApp group and choose your name. If you didn't say you were coming, press <strong>I'm here today</strong>.
        </li>
        <li>
          The <strong>Repairs</strong> tab shows the items the host has assigned to you. You can tell items apart by the queue number from the whiteboard, the item and the customer's first name, or the reference: the last 5 digits of the ticket number in the customer's confirmation email (for example #85680). Search finds any of these.
          <Shot src={onlyMineUrl} alt="Repairs with Only mine ticked, showing one item assigned to this fixer" />
        </li>
        <li>
          Untick <strong>Only mine</strong> to see items nobody has been given yet. If the host hasn't assigned one, press <strong>Take it</strong> to make it yours.
          <Shot src={takeItUrl} alt="Repairs with Only mine unticked, showing new items with Take it buttons" />
        </li>
        <li>
          Open the item. Taking it, or the host assigning it to you, moves it to In Progress, so you don't need to change the Status yet. You can correct the item details and the issue if they're wrong.
          <Shot src={itemStartedUrl} alt="An item's page, with the item details and the Repair section showing Status In Progress" />
        </li>
        <li>
          Enter the repair details: what was wrong and what you did, any spare parts, and the outcome as the Status. Then press <strong>Save</strong> at the bottom of the page.
          <Shot src={repairDetailsUrl} alt="The Repair section with Status Repaired, the problem and fix filled in, and Save at the bottom" />
        </li>
        <li>
          The app shows a summary of what you saved. Saving as Repaired, Can't repair or Needs follow-up also sends the item to Restarters.
          <Shot src={savedUrl} alt="The Saved summary for a repaired item, with Edit repair and Back to list" narrow />
        </li>
      </ol>
    </>
  );
}

// A screenshot under a step. narrow for small ones such as the sign-in
// question, so they aren't blown up on a wide screen.
function Shot({ src, alt, narrow }: { src: string; alt: string; narrow?: boolean }) {
  return <img src={src} alt={alt} className={narrow ? "help-shot narrow" : "help-shot"} loading="lazy" />;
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
        <li>
          Share the session link in the fixers' WhatsApp group. It opens the app without the password, until midnight at the end of the session day.
          <SessionLinkBox />
        </li>
      </ol>

      <h2>When customers arrive</h2>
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

// The session link for the host to copy into WhatsApp. Only someone signed
// in with the password can make one, so a link can't be used to make more.
function SessionLinkBox() {
  const { user, loading } = useAuth();
  const [link, setLink] = useState<{ url: string | null; session: Session | null; error?: string }>();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getSessionLink().then(
      ({ key, session }) => !cancelled && setLink({ url: key ? sessionLinkUrl(key) : null, session }),
      (err: Error) => !cancelled && setLink({ url: null, session: null, error: err.message }),
    );
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading) return null;
  if (!user) {
    return (
      <p className="session-link muted">
        <Link to="/login" state={{ from: { pathname: "/help", search: "?for=host" } }}>
          Sign in with the password
        </Link>{" "}
        to see the link here.
      </p>
    );
  }
  if (!link) return <p className="session-link muted">Getting the link…</p>;
  if (link.error) return <p className="session-link error" role="alert">{link.error}</p>;
  if (!link.url) {
    return <p className="session-link muted">{link.session ? "Session links aren't set up on this site." : "There's no upcoming session on Restarters yet, so there's no link."}</p>;
  }
  const url = link.url;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the box is selectable instead.
    }
  };

  return (
    <div className="session-link">
      {link.session && <p className="muted">For the session on {formatDate(link.session.date)}.</p>}
      <div className="session-link-row">
        <input type="text" readOnly value={url} aria-label="Session link" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
