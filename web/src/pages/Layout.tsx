import { useEffect, useState } from "react";
import { Link, Outlet } from "react-router";
import { signOut } from "firebase/auth";
import { auth } from "../lib/firebase";
import { useAuth } from "../lib/useAuth";
import { clearSessionKey, useSessionKey } from "../lib/sessionLink";
import logoUrl from "../assets/EcoHubRepairCafeUpdated.webp";
import { fixersOf, getMeta, META_EVENT, type Meta } from "../lib/api";
import { clearFixer, useMe } from "../lib/deviceFixer";
import { markAskedWho, shouldAskWho } from "../lib/askWho";
import { formatDate } from "../lib/format";
import WhoAreYou from "./WhoAreYou";

// Header shared by the signed-in pages.
export default function Layout() {
  const { user } = useAuth();
  // Signed in with the password, or opened from the host's session link.
  const linkKey = useSessionKey();
  const signedIn = !!user || !!linkKey;
  const meta = useMeta(signedIn);
  const me = useMe();
  const isHost = !!meta && fixersOf(meta).some((f) => f.value === me && f.host);
  // Asked once per visit: straight after signing in, or if this device
  // doesn't know who's using it. Skipping doesn't ask again until the
  // next visit.
  const [asking, setAsking] = useState(() => signedIn && shouldAskWho(me));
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
        {/* Hosts get the host help first. */}
        <Link to={isHost ? "/help?for=host" : "/help"} target="_blank" className="help-link">
          Help
        </Link>
        {signedIn ? (
          <div className="currentUserWrapper">
            <span className="logged-in-as">
              {me ? (
                <>
                  Logged in as{" "}
                  <button type="button" className="link" onClick={() => setAsking(true)} title="Not you? Choose your name">
                    {nameOf(meta, me)}
                  </button>
                </>
              ) : (
                <button type="button" className="link" onClick={() => setAsking(true)}>
                  Choose your name
                </button>
              )}
            </span>
            {/* RequireAuth notices the sign-out and redirects to /login.
                Forget who was using the device, so the next person is
                asked. */}
            <button
              type="button"
              onClick={() => {
                clearFixer();
                clearSessionKey();
                if (user) signOut(auth);
              }}
            >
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
      {asking && signedIn && <WhoAreYou meta={meta} me={me} onClose={closeWho} />}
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

// The person's name as listed, e.g. "Martin B" for the stored value.
function nameOf(meta: Meta | undefined, me: string): string {
  return (meta ? fixersOf(meta) : []).find((f) => f.value === me)?.label ?? me;
}
