import type { Fixer } from "../lib/api";

const options = (list: Fixer[]) =>
  list.map((f) => (
    <option key={f.value} value={f.value}>
      {f.label}
    </option>
  ));

// <option>s for a ticket's fixer dropdown: people coming to the session
// first (confirmed on Restarters or with I'm coming), then everyone else,
// so someone who's here but hasn't said so can still be given an item.
// The server sorts each group alphabetically.
export default function FixerOptions({ fixers }: { fixers: Fixer[] }) {
  const coming = fixers.filter((f) => f.signedUp);
  const others = fixers.filter((f) => !f.signedUp);
  if (coming.length === 0) return <>{options(others)}</>;
  return (
    <>
      <optgroup label="Coming to the session">{options(coming)}</optgroup>
      {others.length > 0 && <optgroup label="Not confirmed">{options(others)}</optgroup>}
    </>
  );
}

// <option>s for picking your own name: people with a Restarters account
// first, so they're easy to find and others are nudged to sign up, then
// everyone else. Each group alphabetical.
export function NameOptions({ fixers }: { fixers: Fixer[] }) {
  const byLabel = (a: Fixer, b: Fixer) => a.label.localeCompare(b.label, "en-GB", { sensitivity: "base" });
  const registered = fixers.filter((f) => f.registered).sort(byLabel);
  const others = fixers.filter((f) => !f.registered).sort(byLabel);
  if (registered.length === 0) return <>{options(others)}</>;
  return (
    <>
      <optgroup label="On Restarters">{options(registered)}</optgroup>
      {others.length > 0 && <optgroup label="Others">{options(others)}</optgroup>}
    </>
  );
}
