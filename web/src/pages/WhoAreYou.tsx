import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { fixersOf, getMeta, type Meta } from "../lib/api";
import { rememberFixer } from "../lib/deviceFixer";
import { formatDate } from "../lib/format";
import { RESTARTERS_GROUP_INVITE, rsvpLink } from "../lib/restartersLinks";
import FixerOptions from "./FixerOptions";
import rsvpUrl from "../assets/restarters-rsvp.png";

// Asked straight after signing in, and whenever this device doesn't know
// who's using it. Points people to Restarters first: confirming there puts
// them at the top of the list (and makes a host's list open on Check in).
// The full dropdown is a stopgap until everyone uses Restarters.
export default function WhoAreYou({ meta, me, onClose }: { meta: Meta | undefined; me: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState(me);
  const [refreshing, setRefreshing] = useState(false);
  const fixers = meta ? fixersOf(meta) : [];
  const signedUp = fixers.filter((f) => f.signedUp);
  const session = meta?.nextSession;
  const known = fixers.some((f) => f.value === choice);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const recheck = async () => {
    setRefreshing(true);
    try {
      await getMeta(true); // Layout hears META_EVENT and passes the new list
    } catch {
      // the page shows its own error
    } finally {
      setRefreshing(false);
    }
  };

  const done = () => {
    if (choice) rememberFixer(choice);
    onClose();
  };

  return (
    // Esc (cancel) counts as Skip.
    <dialog ref={dialog} className="who-dialog" aria-labelledby="who-title" onCancel={onClose}>
      <h2 id="who-title">Who's using this device?</h2>
      <p>We use this to show you your repairs and fill in your name as the fixer.</p>

      <section className="who-step">
        <h3>Confirm on Restarters</h3>
        <p>
          When you confirm you're coming{session ? ` on ${formatDate(session.date)}` : " to the next session"}, your name goes to the top of the list below, under <strong>Signed up on Restarters</strong>. Hosts confirmed there also get the Check in tab first.
        </p>
        <ol>
          <li>
            New to Restarters?{" "}
            <a href={RESTARTERS_GROUP_INVITE} target="_blank" rel="noreferrer">
              Join the Rugby Eco Hub group
            </a>
            .
          </li>
          <li>
            <a href={rsvpLink(session)} target="_blank" rel="noreferrer">
              Confirm you're coming{session ? ` on ${formatDate(session.date)}` : ""}
            </a>
            , or press <strong>RSVP</strong> next to the session on the group page.
          </li>
          <li>
            Come back here and{" "}
            <button type="button" className="link" onClick={recheck} disabled={refreshing}>
              {refreshing ? "checking…" : "check the list again"}
            </button>
            .
          </li>
        </ol>
        <img src={rsvpUrl} alt="The Repair Cafe Rugby events list on Restarters, with the RSVP button next to the session" className="who-screenshot" />
      </section>

      <section className="who-step">
        <label className="field">
          <span>I am</span>
          <select value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="">Choose your name…</option>
            {choice && !known && <option value={choice}>{choice}</option>}
            <FixerOptions fixers={fixers} />
          </select>
        </label>
        <p className="muted">
          {signedUp.length === 0 ? "Nobody has confirmed on Restarters yet, so everyone is in one list. " : ""}
          Picking from the full list will be phased out later, so please confirm on Restarters too.
        </p>
      </section>

      <div className="actions">
        <button type="button" className="primary" disabled={!choice} onClick={done}>
          Continue
        </button>
        <button type="button" onClick={onClose}>
          Skip for now
        </button>
        <Link to="/help" target="_blank" className="who-help">
          How the app works
        </Link>
      </div>
    </dialog>
  );
}
