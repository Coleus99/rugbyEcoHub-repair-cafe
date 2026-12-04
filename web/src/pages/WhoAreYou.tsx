import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { attend, fixersOf, getMeta, type Meta } from "../lib/api";
import { rememberFixer } from "../lib/deviceFixer";
import { todayFor } from "../lib/done";
import { formatDate } from "../lib/format";
import { RESTARTERS_GROUP_INVITE } from "../lib/restartersLinks";
import { NameOptions } from "./FixerOptions";

// Asked straight after signing in, and whenever this device doesn't know
// who's using it. Pick your name first (this device's last choice is
// already picked), then:
// - already coming to the session: just Continue
// - not yet: I'm coming (I'm here, on the day) marks you as attending on
//   Restarters, under your account if you have one, by name if not
// - no Restarters account: a link to join, for session emails. Optional.
// People with a Restarters account are listed first, to nudge sign-ups.
export default function WhoAreYou({ meta, me, onClose }: { meta: Meta | undefined; me: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState(me);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fixers = meta ? fixersOf(meta) : [];
  const person = fixers.find((f) => f.value === choice);
  const session = meta?.nextSession;
  const onTheDay = !!session && session.date === todayFor(meta);
  const when = session ? (onTheDay ? "today" : `on ${formatDate(session.date)}`) : "";

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const pick = (value: string) => {
    setChoice(value);
    setError("");
  };

  const done = () => {
    if (choice) rememberFixer(choice);
    onClose();
  };

  // Layout hears the fresh meta and passes the updated list back in, which
  // turns this into "You're down as coming".
  const comeAlong = async () => {
    setBusy(true);
    setError("");
    try {
      await attend(choice);
      rememberFixer(choice);
      await getMeta(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    // Esc (cancel) counts as Skip.
    <dialog ref={dialog} className="who-dialog" aria-labelledby="who-title" onCancel={onClose}>
      <h2 id="who-title">Who's using this device?</h2>
      <p>We use this to show you your repairs and fill in your name as the fixer.</p>

      <label className="field">
        <span>I am</span>
        <select value={choice} onChange={(e) => pick(e.target.value)}>
          <option value="">Choose your name…</option>
          {choice && !person && <option value={choice}>{choice}</option>}
          <NameOptions fixers={fixers} />
        </select>
      </label>

      {choice && session && person?.signedUp && (
        <p className="who-status" role="status">
          You're down as {person.host ? "hosting" : "coming"} {when}.{person.host && " The list opens on Host check in for you."}
        </p>
      )}

      {choice && session && !person?.signedUp && (
        <section className="who-step">
          <p>
            You're not on the list for {when} yet. Saying you're {onTheDay ? "here" : "coming"} lets the hosts know, and puts your name at the top of the fixer lists.
          </p>
          <button type="button" className="primary" disabled={busy} aria-busy={busy} onClick={comeAlong}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {busy ? "Saving…" : onTheDay ? "I'm here today" : `I'm coming ${when}`}
          </button>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </section>
      )}

      {choice && meta && !session && <p className="muted">Restarters isn't answering, so we can't check who's coming. Carry on, and try again later.</p>}

      {choice && person && !person.registered && (
        <p className="muted">
          Not on Restarters yet?{" "}
          <a href={RESTARTERS_GROUP_INVITE} target="_blank" rel="noreferrer">
            Join the Rugby Eco Hub group
          </a>{" "}
          to get invites and reminders for each session. You don't need it to use this app.
        </p>
      )}

      <div className="actions">
        {choice ? (
          <button type="button" className={person?.signedUp || !session ? "primary" : ""} onClick={done}>
            {person?.signedUp || !session ? "Continue" : "Continue without saying"}
          </button>
        ) : (
          <button type="button" onClick={onClose}>
            Skip for now
          </button>
        )}
        <Link to="/help" target="_blank" className="who-help">
          How the app works
        </Link>
      </div>
    </dialog>
  );
}
