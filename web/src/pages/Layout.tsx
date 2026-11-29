import { useEffect, useState } from "react";
import { Link, Outlet } from "react-router";
import { signOut } from "firebase/auth";
import { auth } from "../lib/firebase";
import { useAuth } from "../lib/useAuth";
import logoUrl from "../assets/EcoHubRepairCafeUpdated.webp";
import { fixersOf, getMeta, META_EVENT, type Meta } from "../lib/api";
import { clearFixer, rememberFixer, useMe } from "../lib/deviceFixer";
import { markAskedWho, shouldAskWho } from "../lib/askWho";
import { formatDate } from "../lib/format";
import FixerOptions from "./FixerOptions";
import WhoAreYou from "./WhoAreYou";

// Header shared by the signed-in pages.
export default function Layout() {
  const { user } = useAuth();
  const meta = useMeta(!!user);
  const me = useMe();
  // Asked once per visit: straight after signing in, or if this device
  // doesn't know who's using it. Skipping doesn't ask again until the
  // next visit.
  const [asking, setAsking] = useState(() => !!user && shouldAskWho(me));
  const closeWho = () => {
    markAskedWho();
    setAsking(false);
  };

  return (
    <>
      {meta?.practice && (
        <p className="practice-banner" role="note">
          Practice site, set up as it will look on {meta.practiceDate ? formatDate(meta.practiceDate) : "the day"}, the next session. Try anything: nothing here goes to Restarters.
        </p>
      )}
      <header>
        <Link to="/">
          <img src={logoUrl} className="logo" alt="Repair Cafe logo" />
        </Link>
        <Link to="/help" target="_blank" className="help-link">
          Help
        </Link>
        {user ? (
          <div className="currentUserWrapper">
            <MePicker meta={meta} me={me} />
            {/* RequireAuth notices the sign-out and redirects to /login. */}
            <button type="button" onClick={() => signOut(auth)}>
              Sign out
            </button>
          </div>
        ) : (
          // Opened from a job sheet's QR code: this one ticket only.
          <div className="currentUserWrapper">
            <span className="muted">Opened from QR code</span>
            <Link to="/login">Sign in</Link>
          </div>
        )}
      </header>
      {asking && user && <WhoAreYou meta={meta} me={me} onClose={closeWho} />}
      <main>
        <Outlet />
      </main>
    </>
  );
}

// Stages, options and the fixer list, updated when the list's Refresh
// re-reads them. Not loaded for a QR code visitor, who can't read them.
function useMeta(signedIn: boolean): Meta | undefined {
  const [meta, setMeta] = useState<Meta>();
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    const load = () =>
      getMeta().then(
        (m) => !cancelled && setMeta(m),
        () => undefined, // the page shows its own error
      );
    load();
    window.addEventListener(META_EVENT, load); // Refresh on the list
    return () => {
      cancelled = true;
      window.removeEventListener(META_EVENT, load);
    };
  }, [signedIn]);
  return meta;
}

// "I am…": who is using this phone, from today's Restarters sign-ups and
// HubSpot's Fixer list. Remembered on this device. Repairs uses it for
// Only mine and Take it, and the ticket form fills it in as the fixer.
function MePicker({ meta, me }: { meta: Meta | undefined; me: string }) {
  const fixers = meta ? fixersOf(meta) : [];
  const known = fixers.some((f) => f.value === me);
  return (
    <label className="me-picker">
      <span>I am</span>
      <select value={me} onChange={(e) => (e.target.value ? rememberFixer(e.target.value) : clearFixer())}>
        <option value="">Choose…</option>
        {me && !known && <option value={me}>{me}</option>}
        <FixerOptions fixers={fixers} />
      </select>
    </label>
  );
}
