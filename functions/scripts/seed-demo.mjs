// Sets up practice tickets in the HubSpot SANDBOX, for sharing the dev
// site with volunteers. Run it once before sharing, not during a session.
//
// - One item In Progress for each volunteer confirmed on Restarters for the
//   last session or the next one, so everyone has an item under Only mine.
// - A few items checked in with nobody assigned, to practise Take it.
// - A few bookings for the next session, waiting on Check in, for hosts.
//
// Restarters is only read. Fixer names Restarters has but HubSpot's Fixer
// list doesn't are added to the list, as the app does when saving.
//
// Run from functions/:
//   npm run seed:demo             shows what it would do
//   npm run seed:demo -- --apply  does it
//   --fixers "Mark H,Sarah G"     also gives these people an item, e.g. the
//                                 fixers on the last session's live tickets
//
// Safe to re-run: an item already there with the same name, issue and
// fixer is skipped, so running it again after more sign-ups only adds items
// for the new people. Customers are made up, with @example.com addresses. Tickets are
// created directly, so no form notification emails are sent.

process.loadEnvFile(".secret.local");
process.loadEnvFile(".env.repair-cafe-dev");

const SANDBOX_PORTAL = 149627376;
const APPLY = process.argv.includes("--apply");
const fixersArg = process.argv[process.argv.indexOf("--fixers") + 1];
const EXTRA_FIXERS = process.argv.includes("--fixers") && fixersArg ? fixersArg.split(",").map((n) => n.trim()).filter(Boolean) : [];
const { HUBSPOT_TOKEN, RESTARTERS_TOKEN, HUBSPOT_PIPELINE_ID: PIPELINE } = process.env;
const GROUP = process.env.RESTARTERS_GROUP_ID || "116";

// Stage ids in the sandbox pipeline.
const NEW = "1";
const IN_PROGRESS = "2";

// One per assigned fixer, then the rest for Take it and Check in. Categories
// are Restarters category ids.
const ITEMS = [
  { item: "Toaster", issue: "Only one side heats up", category: "43", brand: "Breville" },
  { item: "Table lamp", issue: "Bulb flickers when the shade is touched", category: "40", brand: "Habitat" },
  { item: "Laptop", issue: "Very slow to start", category: "16", brand: "Lenovo", model: "ThinkPad T460" },
  { item: "Kettle", issue: "Leaks from the base", category: "39", brand: "Morphy Richards" },
  { item: "Bluetooth speaker", issue: "Won't hold a charge", category: "32", brand: "JBL", model: "Flip 4" },
  { item: "Hand mixer", issue: "Beaters don't lock in", category: "42", brand: "Kenwood" },
  { item: "Electric drill", issue: "Chuck slips under load", category: "41", brand: "Bosch" },
  { item: "Phone", issue: "Cracked screen, touch still works", category: "25", brand: "Samsung", model: "Galaxy A52" },
  { item: "Coffee machine", issue: "Pump runs but no coffee comes out", category: "10", brand: "De'Longhi" },
  { item: "Hair straighteners", issue: "Cuts out after a few minutes", category: "38", brand: "GHD" },
  { item: "Radio", issue: "Volume knob crackles", category: "32", brand: "Pure", model: "Evoke" },
  { item: "Jumper", issue: "Hole in the elbow", category: "49" },
  { item: "Digital camera", issue: "Lens won't retract", category: "21", brand: "Canon", model: "IXUS 185" },
  { item: "Fan heater", issue: "Fan runs but no heat", category: "46", brand: "Dimplex" },
  { item: "Games controller", issue: "Left stick drifts", category: "34", brand: "Sony", model: "DualShock 4" },
  { item: "Electric toothbrush", issue: "Doesn't charge on its stand", category: "38", brand: "Oral-B" },
  { item: "Printer", issue: "Paper jams every time", category: "20", brand: "HP", model: "DeskJet 2720" },
  { item: "Torch", issue: "Works only when shaken", category: "40" },
  { item: "Microwave", issue: "Turntable doesn't spin", category: "42", brand: "Panasonic" },
  { item: "Tablet", issue: "Battery drains overnight", category: "26", brand: "Amazon", model: "Fire HD 8" },
  { item: "Steam iron", issue: "Spits water onto clothes", category: "9", brand: "Tefal" },
  { item: "Record player", issue: "Plays too fast", category: "30", brand: "Crosley" },
  { item: "Hedge trimmer", issue: "Motor hums but blades don't move", category: "41", brand: "Black+Decker" },
  { item: "Smoothie blender", issue: "Smells of burning", category: "42", brand: "Nutribullet" },
  { item: "Computer monitor", issue: "Goes black after ten minutes", category: "14", brand: "AOC" },
  { item: "Electric blanket", issue: "One side stays cold", category: "46", brand: "Silentnight" },
  { item: "Trousers", issue: "Broken zip", category: "49" },
  { item: "Cordless phone", issue: "Handset won't pair with the base", category: "25", brand: "BT" },
  { item: "Slow cooker", issue: "Light comes on but it doesn't heat", category: "42", brand: "Crock-Pot" },
  { item: "Headphones", issue: "Crackle in the right ear", category: "24", brand: "Sennheiser" },
];
const TAKE_IT = 3; // checked in, nobody assigned
const CHECK_IN = 4; // booked for the next session, not checked in

const FIRST_NAMES = ["Margaret", "Priya", "Tom", "Aisha", "Gareth", "Helen", "Sam", "Leo", "Joan", "Ravi", "Nadia", "Colin", "Beth", "Owen", "Fatima", "Dev", "Iris", "Mick", "Rosa", "Ken", "Lily", "Hamza", "Ann", "Jack"];

const hubspot = async (method, path, body) => {
  const res = await fetch(`https://api.hubapi.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${HUBSPOT_TOKEN}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path}: ${data.message ?? res.status}`);
  return data;
};

const restarters = async (path) => {
  const base = path.startsWith("/api/") ? "https://restarters.net" : "https://restarters.net/api/v2";
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`${base}${path}${sep}api_token=${encodeURIComponent(RESTARTERS_TOKEN)}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Restarters GET ${path}: ${res.status}`);
  return res.json();
};

const londonDate = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);
const addDays = (date, days) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

// Same rule as sameFixer in src/app.ts: "Martin B" is "Martin Bryant".
const sameFixer = (option, fullName) => {
  const words = (s) => s.toLowerCase().replace(/\./g, "").split(/\s+/).filter(Boolean);
  const [a, b] = [words(option), words(fullName)];
  if (a.join(" ") === b.join(" ")) return true;
  if (a.length < 2 || b.length < 2 || a[0] !== b[0]) return false;
  return b[b.length - 1].startsWith(a[a.length - 1]);
};

// --- Checks -----------------------------------------------------------------

if (!HUBSPOT_TOKEN || !RESTARTERS_TOKEN || !PIPELINE) {
  throw new Error("Needs HUBSPOT_TOKEN and RESTARTERS_TOKEN in .secret.local, and HUBSPOT_PIPELINE_ID in .env.repair-cafe-dev");
}
const account = await hubspot("GET", "/account-info/v3/details");
if (account.portalId !== SANDBOX_PORTAL) {
  throw new Error(`The HubSpot key is for portal ${account.portalId}, not the sandbox (${SANDBOX_PORTAL}). Stopping.`);
}

// --- Who to give an item to -------------------------------------------------

const today = londonDate(new Date());
const { data: events } = await restarters(`/groups/${GROUP}/events?start=${addDays(today, -183)}T00:00:00Z&end=${addDays(today, 56)}T23:59:59Z`);
const byStart = [...events].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
const last = byStart.filter((e) => londonDate(new Date(e.start)) < today).at(-1);
const next = byStart.find((e) => londonDate(new Date(e.start)) >= today);

const confirmed = async (event) => {
  if (!event) return [];
  const { volunteers = [] } = await restarters(`/api/events/${event.id}/volunteers`);
  return volunteers.filter((v) => v.confirmed).map((v) => (v.volunteer?.name || v.full_name || "").trim()).filter(Boolean);
};
const people = [...new Set([...EXTRA_FIXERS, ...(await confirmed(last)), ...(await confirmed(next))])];
console.log(`Last session: ${last ? `${londonDate(new Date(last.start))} (event ${last.id})` : "none"}`);
console.log(`Next session: ${next ? `${londonDate(new Date(next.start))} (event ${next.id})` : "none"}`);
console.log(`People to give an item: ${people.length} (${EXTRA_FIXERS.length} from --fixers, the rest confirmed on Restarters for either session)`);

if (people.length + TAKE_IT + CHECK_IN > ITEMS.length) {
  throw new Error(`Only ${ITEMS.length} example items for ${people.length} volunteers. Add more to ITEMS.`);
}

// Use HubSpot's Fixer option where one matches, so names line up with the app.
const fixerProperty = await hubspot("GET", "/crm/properties/2026-09/tickets/repair_fixer");
const options = fixerProperty.options;
const fixers = people.map((name) => {
  const option = options.find((o) => sameFixer(o.label, name));
  return option ? { value: option.value, label: option.label, isNew: false } : { value: name, label: name, isNew: true };
});
// Two Restarters names can match the same option. One item each is enough.
const uniqueFixers = [...new Map(fixers.map((f) => [f.value, f])).values()];

// --- The plan ---------------------------------------------------------------

// Everything is booked for the next session, and checked-in items are
// checked in at its start, so the cards read as that day's queue.
const bookedFor = next ? londonDate(new Date(next.start)) : today;
const nowIso = next ? new Date(next.start).toISOString() : new Date().toISOString();
const plan = [];
let queue = 0;
let item = 0;
for (const fixer of uniqueFixers) {
  queue += 1;
  plan.push({ ...ITEMS[item++], fixer, properties: { hs_pipeline_stage: IN_PROGRESS, repair_fixer: fixer.value, repair_fixers: fixer.value, repair_checked_in_at: nowIso, repair_queue_number: String(queue) } });
}
for (let i = 0; i < TAKE_IT; i++) {
  queue += 1;
  plan.push({ ...ITEMS[item++], properties: { hs_pipeline_stage: NEW, repair_checked_in_at: nowIso, repair_queue_number: String(queue) } });
}
for (let i = 0; i < CHECK_IN; i++) {
  plan.push({ ...ITEMS[item++], properties: { hs_pipeline_stage: NEW } });
}

// --- Do it ------------------------------------------------------------------

const exists = async (p) => {
  const fixer = p.properties.repair_fixer;
  const filters = [
    { propertyName: "hs_pipeline", operator: "EQ", value: PIPELINE },
    { propertyName: "subject", operator: "EQ", value: p.item },
    // The issue too, so other sandbox tickets for the same kind of item
    // (from seed:sandbox or testing) don't count.
    { propertyName: "content", operator: "EQ", value: p.issue },
    fixer ? { propertyName: "repair_fixer", operator: "EQ", value: fixer } : { propertyName: "repair_fixer", operator: "NOT_HAS_PROPERTY" },
    { propertyName: "hs_pipeline_stage", operator: "IN", values: [NEW, IN_PROGRESS] },
  ];
  const data = await hubspot("POST", "/crm/objects/2026-09/tickets/search", { filterGroups: [{ filters }], limit: 1 });
  return data.results[0]?.id;
};

const newOptions = uniqueFixers.filter((f) => f.isNew);
if (newOptions.length) {
  console.log(`\nAdd to HubSpot's Fixer list: ${newOptions.map((f) => f.label).join(", ")}`);
  if (APPLY) {
    const max = Math.max(-1, ...options.map((o) => o.displayOrder ?? 0));
    await hubspot("PATCH", "/crm/properties/2026-09/tickets/repair_fixer", {
      options: [...options, ...newOptions.map((f, i) => ({ label: f.label, value: f.value, displayOrder: max + 1 + i, hidden: false }))],
    });
  }
}

// A made-up customer, so the card shows a first name. Needs the key to have
// crm.objects.contacts.write. Without it, items are added with no customer.
let contactsAllowed = true;
const customer = async (first) => {
  if (!contactsAllowed) return null;
  const email = `${first.toLowerCase()}.demo@example.com`;
  try {
    const data = await hubspot("POST", "/crm/objects/2026-09/contacts/batch/upsert", {
      inputs: [{ idProperty: "email", id: email, properties: { email, firstname: first, lastname: "Example" } }],
    });
    return data.results[0].id;
  } catch (err) {
    if (!/scope/i.test(err.message)) throw err;
    contactsAllowed = false;
    console.log("The HubSpot key can't write contacts, so items are added without a customer name.");
    return null;
  }
};

console.log("");
for (const [i, p] of plan.entries()) {
  const first = FIRST_NAMES[i % FIRST_NAMES.length];
  const where = p.fixer ? `Repairs, assigned to ${p.fixer.label}` : p.properties.repair_checked_in_at ? "Repairs, nobody assigned" : `Check in, booked for ${bookedFor}`;
  const found = await exists(p);
  if (found) {
    console.log(`exists   ${found}  ${p.item} (${where})`);
    continue;
  }
  if (!APPLY) {
    console.log(`would add  ${p.item} for ${first} (${where})`);
    continue;
  }
  const contactId = await customer(first);
  const ticket = await hubspot("POST", "/crm/objects/2026-09/tickets", {
    properties: {
      hs_pipeline: PIPELINE,
      subject: p.item,
      content: p.issue,
      restarters_category: p.category,
      ...(p.brand ? { repair_item_brand: p.brand } : {}),
      ...(p.model ? { repair_item_model: p.model } : {}),
      requested_repair_date: bookedFor,
      ...p.properties,
    },
    // 16: ticket to contact. Gives the card the customer's first name.
    ...(contactId ? { associations: [{ to: { id: contactId }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 16 }] }] } : {}),
  });
  console.log(`added    ${ticket.id}  ${p.item} for ${first} (${where})`);
}

if (!APPLY) console.log("\nNothing changed. Run with -- --apply to do it.");
