import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../lib/useAuth";
import { setActiveKey, storeTicketKey, ticketKeyFor } from "../lib/ticketKey";
import { storeSessionKey, useSessionKey } from "../lib/sessionLink";
import { askWhoAfterSignIn } from "../lib/askWho";

// Layout route that only renders its children when signed in, with the
// password or a session link.
export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const linkKey = useSessionKey();

  // Firebase hasn't checked for a saved session yet. Don't redirect,
  // or every page refresh would flash the login page.
  if (loading) return <p>Loading…</p>;

  const params = new URLSearchParams(location.search);

  // A session link from WhatsApp (/?session=...) opens the whole app for
  // the day without the password. Keep the key in this browser, ask who's
  // using the phone, then drop it from the address.
  const urlSession = params.get("session");
  if (urlSession) {
    if (!user) {
      storeSessionKey(urlSession);
      askWhoAfterSignIn();
    }
    params.delete("session");
    const rest = params.toString();
    return <Navigate to={location.pathname + (rest ? `?${rest}` : "")} replace />;
  }

  // A QR code link (/tickets/123?key=...) opens that one ticket without
  // signing in. Keep the key for this tab, then drop it from the address.
  const urlKey = params.get("key");
  const ticketId = location.pathname.match(/^\/tickets\/(\d+)$/)?.[1];
  if (urlKey && ticketId) {
    if (!user && !linkKey) storeTicketKey(urlKey);
    return <Navigate to={location.pathname} replace />;
  }
  if (user || linkKey) {
    setActiveKey(undefined);
    return <Outlet />;
  }
  const key = ticketId ? ticketKeyFor(ticketId) : undefined;
  setActiveKey(key);
  if (key) return <Outlet />;

  // Send them to login, remembering where they were going
  // (e.g. a ticket whose QR code has expired).
  return <Navigate to="/login" replace state={{ from: location }} />;
}
