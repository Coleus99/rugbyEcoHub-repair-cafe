import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { addAttachment, fixersOf, getAttachments, getMeta, getTicket, getUpcomingSessions, removeAttachment, removeFromRestarters, syncTicket, updateTicket, type Attachment, type Meta, type Option, type UpcomingSession, type SyncResult, type Ticket } from "../lib/api";
import { bookingLabel, changedProperties, comesBack, rebookDate, itemTypeFromCategory, labelFor, needsWeight, outcomeFields, toDraft, type Draft } from "../lib/ticketForm";
import { shortRef } from "../lib/search";
import { formatDate } from "../lib/format";
import { todayFor } from "../lib/done";
import { rememberedFixer } from "../lib/deviceFixer";
import { useAuth } from "../lib/useAuth";
import { useSessionKey } from "../lib/sessionLink";
import { isImage, MAX_BYTES, prepareUpload } from "../lib/attachments";
import { queueLabel, isLot } from "../lib/listTab";
import FixerOptions from "./FixerOptions";

// Matches EDITABLE_PROPERTIES in functions/src/app.ts.
const FORM_PROPERTIES = ["hs_pipeline_stage", "subject", "content", "restarters_category", "repair_item_type", "repair_item_brand", "repair_item_model", "repair_item_year_made", "repair_item_weight_kg", "repair_problem_and_fix", "repair_spare_parts", "repair_next_steps", "repair_barrier", "repair_notes", "repair_fixer", "requested_repair_date", "lot_item_code"];

type State = { meta?: Meta; ticket?: Ticket; sessions?: UpcomingSession[]; error?: string };

// Loads the ticket, then hands it to the form. The key resets the form
// when you move to a different ticket.
export default function TicketPage() {
  const { id = "" } = useParams();
  const [state, setState] = useState<State>({});

  useEffect(() => {
    let cancelled = false;
    Promise.all([getMeta(), getTicket(id), getUpcomingSessions()]).then(
      ([meta, ticket, sessions]) => !cancelled && setState({ meta, ticket, sessions }),
      (err: Error) => !cancelled && setState({ error: err.message }),
    );
    return () => {
      cancelled = true;
    };
  }, [id]);

  const { meta, ticket, sessions = [], error } = state;
  if (error)
    return (
      <p role="alert" className="error">
        {error}
      </p>
    );
  if (!meta || !ticket || ticket.id !== id) return <p>Loading…</p>;
  return <TicketForm key={ticket.id} initial={ticket} meta={meta} sessions={sessions} />;
}

type Status = { kind: "idle" | "saving" | "saved" | "error"; message?: string };

function TicketForm({ initial, meta, sessions }: { initial: Ticket; meta: Meta; sessions: UpcomingSession[] }) {
  const [ticket, setTicket] = useState(initial);
  // The fixer last saved on this device, if they're still in the list.
  // It's filled in on a ticket with no fixer once someone edits another
  // field, not on open, so just viewing or printing a ticket changes nothing.
  const [prefilledFixer] = useState(() => {
    const name = rememberedFixer();
    const known = fixersOf(meta).some((o) => o.value === name);
    return !initial.properties.repair_fixer && known ? name : "";
  });
  // Once they've used the Fixer dropdown themselves (even to clear it),
  // stop filling it in.
  const [fixerTouched, setFixerTouched] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial.properties, FORM_PROPERTIES));
  const withFixer = (d: Draft): Draft => (prefilledFixer && !fixerTouched && !d.repair_fixer ? { ...d, repair_fixer: prefilledFixer } : d);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // After saving at a closed stage (the job is finished), show a summary
  // instead of the form until they choose Edit. Open stages stay on the form.
  const [summary, setSummary] = useState<SyncResult | null>(null);
  // Not signed in: opened from a job sheet's QR code, for this ticket only.
  // Opened from a QR code: neither the password nor a session link.
  const linkKey = useSessionKey();
  const guest = !useAuth().user && !linkKey;

  const changes = changedProperties(ticket.properties, draft);
  const dirty = Object.keys(changes).length > 0;
  const p = ticket.properties;
  // "7" today, or "No. 7 · Sat 21 Nov" from an earlier session.
  const queue = queueLabel(ticket, todayFor(meta));

  const set = (name: string, value: string) => {
    if (name === "repair_fixer") setFixerTouched(true);
    // "More time needed" means it's coming back: book the next session.
    const rebook: Draft = name === "repair_next_steps" && comesBack(value) ? { requested_repair_date: rebookDate(draft.requested_repair_date, sessions, todayFor(meta)) } : {};
    setDraft((d) => (name === "repair_fixer" ? { ...d, [name]: value } : withFixer({ ...d, [name]: value, ...rebook })));
    setStatus({ kind: "idle" });
  };

  // Next steps and barrier only apply to some outcomes. Changing the status
  // clears whichever no longer applies, so a Repaired item doesn't keep an
  // old barrier.
  const statusOf = (stageId: string) => meta.stages.find((s) => s.id === stageId)?.restartersStatus;
  const show = outcomeFields(statusOf(draft.hs_pipeline_stage));
  const setStage = (stageId: string) => {
    const next = outcomeFields(statusOf(stageId));
    setDraft((d) =>
      withFixer({
        ...d,
        hs_pipeline_stage: stageId,
        repair_next_steps: next.nextSteps ? d.repair_next_steps : "",
        repair_barrier: next.barrier ? d.repair_barrier : "",
      }),
    );
    setStatus({ kind: "idle" });
  };

  // Restarters needs an item type. For most categories it's the category
  // name without the size, filled in here (and again by the server when it
  // syncs). Misc items need one typed in, so switching to Misc clears it.
  const setCategory = (value: string) => {
    const options = meta.options.restarters_category;
    setDraft((d) =>
      withFixer({
        ...d,
        restarters_category: value,
        // Weight is only asked for on Misc items, so drop it otherwise.
        repair_item_weight_kg: needsWeight(value) ? d.repair_item_weight_kg : "",
        repair_item_type: !needsWeight(value) ? itemTypeFromCategory(labelFor(options, value)) : needsWeight(d.restarters_category) ? d.repair_item_type : "",
      }),
    );
    setStatus({ kind: "idle" });
  };

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dirty) return;
    setStatus({ kind: "saving" });
    try {
      const { ticket: saved, sync } = await updateTicket(ticket.id, changes);
      setTicket(saved);
      setDraft(toDraft(saved.properties, FORM_PROPERTIES));
      const closed = meta.stages.some((s) => s.id === saved.properties.hs_pipeline_stage && !s.open);
      if (closed) {
        setStatus({ kind: "idle" });
        setSummary(sync);
        window.scrollTo(0, 0);
      } else {
        setStatus({ kind: "saved", message: syncMessage(sync) });
      }
    } catch (err) {
      setStatus({ kind: "error", message: (err as Error).message });
    }
  };

  const text = (name: string, label: string, props: Partial<InputProps> = {}) => (
    <Field label={label} hint={props.hint}>
      <input type={props.type ?? "text"} step={props.step} inputMode={props.type === "number" ? "decimal" : undefined} value={draft[name]} onChange={(e) => set(name, e.target.value)} required={props.required} />
    </Field>
  );
  const area = (name: string, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <textarea rows={3} value={draft[name]} onChange={(e) => set(name, e.target.value)} />
    </Field>
  );
  const select = (name: string, label: string, options: Option[], hint?: string) => (
    <Field label={label} hint={hint}>
      <Select value={draft[name]} options={options} onChange={(v) => set(name, v)} />
    </Field>
  );

  if (summary) return <SavedSummary ticket={ticket} meta={meta} sync={summary} guest={guest} onEdit={() => setSummary(null)} />;

  return (
    <>
      <form onSubmit={save} className="ticket-form">
        {!guest && (
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link to="/">← Repairs</Link>
            <span aria-current="page">#{shortRef(ticket.id)}</span>
          </nav>
        )}
        <div className="page-title">
          <h1>{p.subject || "Ticket"}</h1>
          {!guest && <Link to={`/tickets/${ticket.id}/print`}>{p.repair_printed_at ? "Reprint" : "Print"}</Link>}
        </div>
        <p className="muted">
          {queue && <strong className="queue-inline">{/^\d+$/.test(queue) ? `No. ${queue}` : queue} · </strong>}
          {ticket.firstName && `${ticket.firstName} · `}
          Ref #{shortRef(ticket.id)}
          {bookingLabel(p) && ` · ${bookingLabel(p)}`}
        </p>

        <fieldset className="group-item">
          <legend>Item</legend>
          {text("subject", "Item name", { required: true })}
          {isLot(ticket) && text("lot_item_code", "LOT item code")}
          {area("content", "Issue")}
          <Field label="Category">
            <Select value={draft.restarters_category} options={meta.options.restarters_category ?? []} onChange={setCategory} />
          </Field>
          {needsWeight(draft.restarters_category) && text("repair_item_type", "Item type", { hint: "A short plain name, e.g. Sewing machine. Restarters needs this for Misc items." })}
          <div className="row">
            {text("repair_item_brand", "Brand")}
            {text("repair_item_model", "Model")}
          </div>
          <div className="row">
            {text("repair_item_year_made", "Year made", { type: "number", hint: "Rough guess is fine" })}
            {needsWeight(draft.restarters_category) && text("repair_item_weight_kg", "Weight (kg)", { type: "number", step: "0.1", hint: "A rough guess is fine, no need to weigh it." })}
          </div>
        </fieldset>

        <fieldset className="group-repair">
          <legend>Repair</legend>
          {/* First, so a fixer picking an item up sets both straight away. */}
          <div className="row">
            <Field label="Status">
              <Select value={draft.hs_pipeline_stage} options={meta.stages.map((s) => ({ label: s.label, value: s.id }))} onChange={setStage} required />
            </Field>
            <Field label="Fixer" hint={[prefilledFixer && draft.repair_fixer === prefilledFixer && !p.repair_fixer && "Filled in from this device", p.repair_fixers && `Worked on by ${p.repair_fixers}`].filter(Boolean).join(". ") || undefined}>
              <select value={draft.repair_fixer} onChange={(e) => set("repair_fixer", e.target.value)}>
                <option value="">Choose…</option>
                {/* Keep a name that's no longer listed, so it isn't lost on save. */}
                {draft.repair_fixer && !fixersOf(meta).some((f) => f.value === draft.repair_fixer) && <option value={draft.repair_fixer}>{draft.repair_fixer}</option>}
                <FixerOptions fixers={fixersOf(meta)} />
              </select>
            </Field>
          </div>
          {area("repair_problem_and_fix", "Problem and fix", "What was wrong and what you did. Shared publicly on Restarters, so don't include names.")}
          {select("repair_spare_parts", "Spare parts", meta.options.repair_spare_parts ?? [])}
          {show.nextSteps && select("repair_next_steps", "Next steps", meta.options.repair_next_steps ?? [])}
          {/* Optional: left blank, it shows as "Back on TBC" under Upcoming
              sessions on To print. */}
          {show.nextSteps && comesBack(draft.repair_next_steps) && (
            <Field label="Back on" hint={sessions.length ? "The session they'll bring it back to, if known. Shows on To print." : "No upcoming sessions on Restarters yet. Leave as TBC or add them there."}>
              <Select value={draft.requested_repair_date} options={sessions.map((s) => ({ value: s.date, label: formatDate(s.date) }))} onChange={(v) => set("requested_repair_date", v)} placeholder="TBC" />
            </Field>
          )}
          {show.barrier && select("repair_barrier", "Barrier to repair", meta.options.repair_barrier ?? [])}
          {area("repair_notes", "Notes", "Also shared publicly on Restarters. No names or contact details.")}
          <Attachments ticket={ticket} onChange={setTicket} />
        </fieldset>

        <RestartersPanel ticket={ticket} meta={meta} onChange={setTicket} disabled={dirty} canRemove={!guest} />

        <div className="save-bar">
          <button type="submit" disabled={!dirty || status.kind === "saving"}>
            {status.kind === "saving" ? "Saving…" : "Save"}
          </button>
          {status.kind === "saved" && <span role="status">Saved{status.message && `. ${status.message}`}</span>}
          {status.kind === "error" && (
            <span role="alert" className="error">
              {status.message}
            </span>
          )}
          {status.kind === "idle" && dirty && <span className="muted">Unsaved changes</span>}
        </div>
      </form>
    </>
  );
}

function syncMessage(sync: SyncResult): string {
  if (sync.status === "Synced") return `On Restarters (device ${sync.deviceId})`;
  if (sync.status === "Error") return `Restarters sync error: ${sync.error}`;
  if (sync.status === "Practice") return sync.note;
  return "";
}

// Shown after saving a closed ticket, so it's obvious the job is finished. Edit goes back
// to the form.
function SavedSummary({ ticket, meta, sync, guest, onEdit }: { ticket: Ticket; meta: Meta; sync: SyncResult; guest: boolean; onEdit: () => void }) {
  const p = ticket.properties;
  const stage = meta.stages.find((s) => s.id === p.hs_pipeline_stage);
  const label = (name: string) => labelFor(meta.options[name], p[name]);
  const rows: [string, string | null | undefined][] = [
    ["Status", stage?.label],
    ["Fixer", p.repair_fixer],
    ["Problem and fix", p.repair_problem_and_fix],
    ["Spare parts", label("repair_spare_parts")],
    ["Next steps", label("repair_next_steps")],
    ["Back on", comesBack(p.repair_next_steps) ? (p.requested_repair_date ? formatDate(p.requested_repair_date) : "TBC") : ""],
    ["Barrier to repair", label("repair_barrier")],
    ["Notes", p.repair_notes],
  ];
  const restarters = sync.status === "Synced" ? `Saved on Restarters (device ${sync.deviceId}).` : sync.status === "Error" ? `Not on Restarters yet: ${sync.error}` : sync.status === "Practice" ? sync.note : stage?.restartersStatus ? "" : "Not sent to Restarters at this status.";

  return (
    <section className="saved-summary" aria-live="polite">
      <p className="saved-tick">Saved</p>
      <h1>{p.subject || "Ticket"}</h1>
      <p className="muted">
        {ticket.firstName && `${ticket.firstName} · `}Ref #{shortRef(ticket.id)}
      </p>
      <dl>
        {rows
          .filter(([, value]) => value)
          .map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      {restarters && <p className={sync.status === "Error" ? "error" : "muted"}>{restarters}</p>}
      {/* Lend Engine's API is read-only, so the move back is done by hand. */}
      {isLot(ticket) && (
        <p>
          Move {p.lot_item_code ? <strong>{p.lot_item_code}</strong> : "the item"} back to stock in{" "}
          <a href="https://lot.rugbyecohub.org/admin/" target="_blank" rel="noreferrer">
            Lend Engine
          </a>
          .
        </p>
      )}
      <div className="actions">
        <button type="button" onClick={onEdit}>
          Edit repair
        </button>
        {guest ? <span className="muted">All done. You can close this page.</span> : <Link to="/">Back to list</Link>}
      </div>
    </section>
  );
}

// "Needs follow-up", "Repaired", or "Can't repair"
function quotedList(items: string[]): string {
  const quoted = items.map((i) => `"${i}"`);
  if (quoted.length < 2) return quoted.join("");
  return `${quoted.slice(0, -1).join(", ")}, or ${quoted.at(-1)}`;
}

// Restarters status for this ticket, with Resync and Remove. Disabled while
// there are unsaved edits, so it never syncs stale details.
function RestartersPanel({ ticket, meta, onChange, disabled, canRemove }: { ticket: Ticket; meta: Meta; onChange: (t: Ticket) => void; disabled: boolean; canRemove: boolean }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const p = ticket.properties;
  const deviceId = p.restarters_device_id;
  const syncing = meta.stages.filter((s) => s.restartersStatus).map((s) => s.label);

  const run = async (action: () => Promise<Ticket>, done: string) => {
    setBusy(true);
    setMessage("");
    try {
      onChange(await action());
      setMessage(done);
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const resync = () =>
    run(async () => {
      const { ticket: t, sync } = await syncTicket(ticket.id);
      if (sync.status === "Skipped") throw new Error("This status doesn't sync to Restarters.");
      return t;
    }, "");

  const remove = () => {
    if (!confirm("Delete this item from Restarters? The HubSpot ticket stays.")) return;
    run(() => removeFromRestarters(ticket.id), "Removed from Restarters.");
  };

  return (
    <fieldset>
      <legend>Restarters</legend>
      <p>
        {p.restarters_sync_status === "Synced" && `Synced as device ${deviceId} on event ${p.restarters_event_id}.`}
        {p.restarters_sync_status === "Error" && <span className="error">Sync error: {p.restarters_sync_error}</span>}
        {!p.restarters_sync_status && "Not yet synced."}
        {/* On the practice site, Not synced carries a note saying why. */}
        {p.restarters_sync_status === "Not synced" && (p.restarters_sync_error || "Removed from Restarters. Resync to add it again.")}
        {p.restarters_sync_status !== "Synced" && syncing.length > 0 && (
          <span className="muted">
            {" "}
            Saving with status {quotedList(syncing)} sends it to Restarters{meta.practice && " on the live site"}.
          </span>
        )}
      </p>
      <div className="actions">
        <button type="button" onClick={resync} disabled={busy || disabled}>
          {busy ? "Working…" : "Resync now"}
        </button>
        {deviceId && canRemove && (
          <button type="button" onClick={remove} disabled={busy || disabled}>
            Remove from Restarters
          </button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
    </fieldset>
  );
}

// Optional photos or documents from the fixer, e.g. the fault or a part
// number. They upload as soon as they're chosen, separately from Save, and
// stay private in HubSpot. They aren't sent to Restarters.
function Attachments({ ticket, onChange }: { ticket: Ticket; onChange: (t: Ticket) => void }) {
  const ids = ticket.properties.repair_item_fixer_attachments ?? "";
  const [loaded, setLoaded] = useState<{ ids: string; files: Attachment[] }>();
  // Only show a list loaded for the current ids.
  const files = !ids ? [] : loaded?.ids === ids ? loaded.files : undefined;
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  // Reload the list (and fresh view links) whenever the ids change.
  useEffect(() => {
    let cancelled = false;
    if (!ids) return;
    getAttachments(ticket.id).then(
      (list) => !cancelled && setLoaded({ ids, files: list }),
      (err: Error) => !cancelled && setError(err.message),
    );
    return () => {
      cancelled = true;
    };
  }, [ticket.id, ids]);

  const add = async (chosen: FileList | null) => {
    if (!chosen?.length) return;
    setError("");
    const list = [...chosen];
    try {
      for (const [i, file] of list.entries()) {
        setBusy(list.length > 1 ? `Uploading ${i + 1} of ${list.length}…` : "Uploading…");
        const upload = await prepareUpload(file);
        if (upload.blob.size > MAX_BYTES) throw new Error(`${file.name} is too big. The limit is 10 MB.`);
        onChange(await addAttachment(ticket.id, upload.blob, upload.name));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  };

  const remove = async (file: Attachment) => {
    if (!confirm(`Remove ${file.name} from this ticket?`)) return;
    setError("");
    setBusy("Removing…");
    try {
      onChange(await removeAttachment(ticket.id, file.id));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="field attachments">
      <span>
        Attachments <span className="muted">(optional)</span>
      </span>
      {ids && !files && !error && <p className="muted">Loading attachments…</p>}
      {files && files.length > 0 && (
        <ul className="attachment-list">
          {files.map((f) => (
            <li key={f.id}>
              <a href={f.url} target="_blank" rel="noreferrer">
                {isImage(f.extension, f.type) ? (
                  <img src={f.url} alt="" />
                ) : (
                  <span className="file-icon" aria-hidden="true">
                    {(f.extension ?? "file").toUpperCase()}
                  </span>
                )}
                <span className="attachment-name">{f.name}</span>
              </a>
              <button type="button" onClick={() => remove(f)} disabled={!!busy} aria-label={`Remove ${f.name}`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className={busy ? "file-pick busy" : "file-pick"}>
        <input
          type="file"
          multiple
          accept="image/*,application/pdf"
          disabled={!!busy}
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
        {busy ? (
          <>
            <span className="spinner" aria-hidden="true" />
            {busy}
          </>
        ) : (
          "Add photo or file"
        )}
      </label>
      <small className="muted">Photos of the fault, a part number or a receipt. Saved straight away and kept private in HubSpot. Not sent to Restarters.</small>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}

type InputProps = { type: string; step: string; required: boolean; hint: string };

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

function Select(props: { value: string; options: Option[]; onChange: (value: string) => void; required?: boolean; placeholder?: string }) {
  const known = props.options.some((o) => o.value === props.value);
  return (
    <select value={props.value} onChange={(e) => props.onChange(e.target.value)} required={props.required}>
      <option value="">{props.placeholder ?? "Choose…"}</option>
      {/* Keep a value HubSpot has that's no longer an option, so it isn't lost on save. */}
      {props.value && !known && <option value={props.value}>{props.value}</option>}
      {props.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
