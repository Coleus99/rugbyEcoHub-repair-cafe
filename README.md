# Rugby Eco Hub Repair Cafe

A tool for running the Repair Cafe at Rugby Eco Hub. Customers book items in through a HubSpot form, which creates a ticket. Volunteers work from a web app that lists open tickets, prints a paper form with a QR code for each item, and records the repair. When a repair is complete, the details are sent to [Restarters](https://restarters.net) so they count towards the group's repair stats.

Status: API exploration done. HubSpot ticket properties and the booking form exist in the sandbox. Firebase is set up and the app is scaffolded (Vite web app, one `api` function, emulators working). The ticket pages and HubSpot and Restarters calls aren't built yet. See [Next steps](#next-steps).

## How it will work

1. **Customer books an item in** using the HubSpot form. They can use the Eco Hub tablet or laptop, scan a QR code on their phone, or fill in a paper form that a host types up. This creates a ticket.
2. **Host accepts the item.** They open the ticket in the app, check the details and print it, either as an A4 form or a Dymo label. The printout has a QR code that links back to the ticket. The paper copy is the backup if the app is down.
3. **Host assigns a fixer** (optional).
4. **Fixer repairs the item**, scans the QR code and records the outcome. They can also pass it to another fixer.
5. **Completed items sync to Restarters automatically.** The returned Restarters device id is stored on the ticket so the record can be edited or deleted later.

The app shows a clickable list of tickets sorted by status. Each ticket opens to its details and an update form.

## Architecture

```
Customer ──► HubSpot form ──► HubSpot ticket
                                   ▲
Volunteer ──► Web app (Vite + React, Firebase Auth, Firebase Hosting)
                 │  /api/** with Firebase ID token
                 ▼
              Cloud Functions (v2, Node 22)
                 │  verify login
                 │  HUBSPOT_TOKEN, RESTARTERS_TOKEN from Secret Manager
                 ├──► HubSpot CRM API (read and update tickets)
                 └──► Restarters API (create, update, delete devices)
```

- **No API token ever reaches the browser.** Every HubSpot and Restarters call goes through a Cloud Function. Tokens are stored with `defineSecret()`, not in `.env` files.
- The function only allows writes to the properties the form edits. It doesn't pass the browser's request body straight through.
- Restarters writes need the API token of a **host** account on the Repair Cafe Rugby group (group 116).
- Functions and Secret Manager need the Firebase **Blaze** plan. At Repair Cafe volumes the cost should be close to nothing, but set a budget alert.

### Stack decisions

- **Vite, not Create React App.** CRA was deprecated in February 2025 and no longer gets updates. Vite's `react-ts` template is the standard choice for a single-page app.
- **No Next.js.** Server rendering isn't needed and Firebase Hosting handles it awkwardly.
- **TypeScript in the web app and in the functions**, so the ticket and device types are defined once.
- **Two Firebase projects:** `repair-cafe-dev` (HubSpot sandbox) and `repair-cafe-prod` (live portal), set up as aliases in `.firebaserc`.
- **Library of Things items come in through their own form, not the Lend Engine API.** See [Library of Things repairs](#library-of-things-repairs-own-form-and-tab). An in-house loan system may replace Lend Engine later. It should get its own repo and Firebase projects. Keep HubSpot logic in `functions/src/hubspot.ts` behind plain functions so that module can be copied across. What we learned about the Lend Engine API is in `docs/lot_api/README.md`.

## Repo contents

| Path | What it is |
|---|---|
| `api/` | [Bruno](https://www.usebruno.com) collection for the Restarters and HubSpot APIs. Open it in Bruno with "Open Collection". |
| `api/.env` | Your tokens (gitignored). Copy `api/.env.example` to create it. |
| `docs/restarters_api/` | Restarters API notes, the routes file from their GitHub repo, the OpenAPI spec and real responses. Start with its [README](docs/restarters_api/README.md). |
| `docs/hubspot_api/` | Ticket property definitions and the response from creating them |
| `steps.md` | Original notes on the volunteer workflow |

To save responses from Bruno into `docs/`, switch the collection to Developer Mode. Any request with a `fixture` variable then writes its response body there.

### Restarters API: what we learned

The full detail is in [docs/restarters_api/README.md](docs/restarters_api/README.md). The parts that will catch you out:

- Writes need a **host** account's `api_token` as a query parameter.
- `category` must be one of the 47 Restarters category ids (6 to 52). `item_type` is required.
- `eventid` is required on update as well as on create.
- PATCH must be sent as form-urlencoded or JSON, not multipart.
- The response shape differs for each call, and `id` is a string in some responses. Use `Number(id)`.
- Upcoming events come from `GET /api/v2/groups/116/events?start=<date>`, with no token needed.

## HubSpot ticket properties

The live portal already has a repair form that creates tickets. The new form keeps the properties that already match Restarters and adds the rest. All the new ones are in the `repair_cafe_info` group.

| Field | Property | Restarters field | Status |
|---|---|---|---|
| Repair item name | `subject` | none | Existing, HubSpot default |
| Repair item issue | `content` | none | Existing, HubSpot default |
| Brand | `repair_item_brand` | `brand` | Existing |
| Year made | `repair_item_year_made` | `age` (event year minus year made, 0 if blank) | Existing |
| Requested date | `requested_repair_date` | none | Existing. Filled by the date dropdown script. For host planning only. |
| Image | `repair_item_image` | `images` | Existing. Not synced yet. |
| Category | `restarters_category` | `category` | **New.** Replaces `repair_item_category`. |
| Item type | `repair_item_type` | `item_type` (required) | **New.** Filled in from the category when the ticket syncs. Only asked for (in the app and on the job sheet) for the Misc categories. |
| Model | `repair_item_model` | `model` | **New** |
| Weight (kg) | `repair_item_weight_kg` | `estimate` | **New.** Only asked for and sent for the Misc categories (46, 50). Restarters uses its own average weight for the rest. |
| Problem and fix | `repair_problem_and_fix` | `problem` | **New** |
| Notes | `repair_notes` | `notes` | **New** |
| Outcome | pipeline stage (`hs_pipeline_stage`) | `repair_status` | Set from the stage. `repair_outcome` exists but isn't used (see [Decisions](#decisions)). |
| Spare parts | `repair_spare_parts` | `spare_parts` | **New** |
| Next steps | `repair_next_steps` | `next_steps` | **New** |
| Barrier | `repair_barrier` | `barrier` | **New** |
| Fixer | `repair_fixer` (dropdown, current fixer) and `repair_fixers` (text, everyone assigned so far, added to by the app) | none | **New** (sandbox 8 November 2026, via `api/hubspot/create-fixer-properties.bru`). Fixer lists show the volunteers confirmed on Restarters for today's session (or the next one) first, then the HubSpot options. Saving a signed-up volunteer who isn't an option yet adds them to the options. A HubSpot option like "Martin B" is matched to "Martin Bryant" on Restarters, so the existing option is used. Other fixers are still added by editing the `repair_fixer` options in HubSpot. The device's chosen name (browser storage only) drives Only mine and Take it, and is filled in on a ticket with no fixer as soon as another field is edited (not on open, so viewing or printing changes nothing). |
| Fixer attachments | `repair_item_fixer_attachments` (file, HubSpot file ids separated by `;`) | none | **New** (sandbox 21 November 2026, made in the HubSpot UI). Optional photos or PDFs added on the ticket page. They upload straight away, separately from Save, as private files in the file manager under `/repair-cafe/fixer-attachments/<ticket id>`. Photos are shrunk to 2000px on the long side first. Limit 10 MB and 10 files a ticket. Remove takes the file off the ticket but leaves it in the file manager. Not sent to Restarters. Needs the key's `files` scope. |
| Checked in | `repair_checked_in_at` (date and time) and `repair_queue_number` (number) | none | **New** (sandbox 22 November 2026, via `api/hubspot/create-checkin-properties.bru`). Set by the app at check-in. The number is the place in that day's queue and restarts at 1 each session. See [Check-in](#check-in-queue-number-and-optional-job-sheet). |
| Job sheet printed | `repair_printed_at` (date and time) | none | **New** (sandbox 9 November 2026, via `api/hubspot/create-printed-property.bru`). Set by the app the first time the job sheet is printed. Reprints keep the first time. See [Check-in](#check-in-queue-number-and-optional-job-sheet). |
| Restarters ids | `restarters_device_id`, `restarters_event_id` | returned `id`, `eventid` | **New** |
| Sync status | `restarters_sync_status`, `restarters_sync_error` | none | **New** (sandbox 8 November 2026, via `api/hubspot/create-sync-properties.bru`). Set by the app. Options: Not synced, Synced, Error. |
| LOT item | `repair_lot_item` (checkbox) | none | **New** (via `api/hubspot/create-lot-properties.bru`, not yet run on either portal). A hidden field on the LOT repair form, ticked by default. Puts the ticket on the LOT tab. Not editable in the app. See [Library of Things repairs](#library-of-things-repairs-own-form-and-tab). |
| LOT item code | `lot_item_code` (text) | none | **New** (same request). The code printed on the item's label in Lend Engine, e.g. `86 [c3]`. Required on the LOT form. Editable in the app to fix a typo. Not sent to Restarters. |

The new properties exist in the **sandbox only**. For go-live, run Bruno's "Create ticket properties (new)" against the live portal. Don't run the two "(sandbox)" requests on live, because the live portal already has those properties.

HubSpot can't rename a property's internal name. Mark old properties as legacy by changing the label only, for example "Legacy: Repair Item Category".

## HubSpot ticket pipeline

The sandbox reuses the default help desk pipeline, renamed "Repair Cafe", id `0`. HubSpot makes it hard to point a help desk form at another pipeline, and live only uses one pipeline anyway. Response saved in [docs/hubspot_api/getRepairCafePipelineResponse.json](docs/hubspot_api/getRepairCafePipelineResponse.json).

| Stage | Id | State |
|---|---|---|
| New | `1` | Open |
| In Progress | `2` | Open |
| Needs follow-up | `6385083617` | Open |
| Repaired | `3` | Closed |
| Can't repair | `4` | Closed |
| Won't repair | `6385079534` | Closed |
| No show | `6385079535` | Closed |

The app lists tickets in the Open stages and reads stage names and open/closed from HubSpot, so stages can be renamed or added without code changes. Only the pipeline id is configured, in `functions/.env.<project id>` (`HUBSPOT_PIPELINE_ID`). The app won't read or edit tickets in other pipelines.

## Next steps

1. ~~Create the booking form in the HubSpot sandbox.~~ Done 8 November 2026, built in the HubSpot UI. `repair_item_type` was left off because customers wouldn't know what to put. The app fills it in (see [Decisions](#decisions)).
2. ~~Create the Firebase projects.~~ Done. `repair-cafe-dev` is on Blaze with `HUBSPOT_TOKEN` (sandbox key) and `RESTARTERS_TOKEN` stored as secrets. `repair-cafe-prod` exists with its web app registered. It stays on the free plan with no secrets until the proof of concept is approved.
3. ~~Scaffold the app.~~ Done. `web/` is Vite `react-ts`. `functions/` is TypeScript with one Express function, `api`, in `europe-west2`, which checks the Firebase ID token on every `/api` route. `firebase.json` rewrites `/api/**` to it.
4. ~~Finish local config and sign-in.~~ Done. `web/.env.development` and `web/.env.production` hold the public Firebase web config. Email sign-in, a route guard that returns you to the page you asked for, and placeholder pages are in place.
5. ~~List and edit tickets.~~ Done. `GET /api/meta` (stages and dropdown options, cached for 5 minutes), `GET /api/tickets` (open tickets by stage, then booked date), `GET /api/tickets/:id` and `PATCH /api/tickets/:id` (editable properties only, changed fields only). The web app has the ticket list and the edit form.
6. ~~Restarters sync.~~ Built, with unit tests. The client is tested against live Restarters (create, update, delete on the test event). The full save-and-sync flow still needs a manual end-to-end run (see [Testing the sync](#testing-the-sync)).
   - Saving a ticket always writes to HubSpot first. If its stage maps to a Restarters status (`RESTARTERS_STAGE_STATUS`), the device is then created, or updated if `restarters_device_id` is set. A device deleted on Restarters by hand is recreated.
   - The event is the stored `restarters_event_id`. Otherwise it's group 116's latest event on or before the day the ticket closed (`closed_date`, or today for open stages such as Needs follow-up). That's the day's session if it exists, otherwise the most recent one. Dev uses the test event in `RESTARTERS_EVENT_ID` instead.
   - The result goes on the ticket: `restarters_sync_status` and `restarters_sync_error`. Missing category, item type, barrier or next steps are caught before calling Restarters, with a message saying what to fill in.
   - `POST /api/tickets/:id/sync` (Resync now), `POST /api/sync` (retries every failed ticket. No longer used by the web app, kept for a possible scheduled retry) and `DELETE /api/tickets/:id/restarters` (Remove from Restarters).
7. ~~Print view.~~ A4 job sheet: condensed booking details, a QR code to the ticket page, write-in boxes, and tick boxes for outcome, spare parts, next steps and barrier. The Dymo label is still to do.
8. ~~Search.~~ Filters by item name, first name, fixer, short reference and category, with an option to include repairs completed in the last 90 days (see [Search](#search-in-the-browser-open-tickets-plus-recent-completed-ones)).
9. ~~Test against the sandbox.~~ Done 8 November 2026. Next, deploy to dev and try it on a phone, then prod.
10. **Go live:** see [Go-live checklist](#go-live-checklist).
11. Later: sync item images to Restarters. Move to individual logins if the shared one causes problems.

## Go-live checklist

Do these in order. Steps 1 to 5 are in HubSpot and Firebase, not code.

1. **Live HubSpot key.** Create the service key in the live portal with ticket read/write, `crm.objects.contacts.read`, `crm.schemas.tickets.write` (to create the properties), `files` (for fixer attachments) and forms read. The sandbox key needs `files` added too.
2. **Live properties.** Run the Bruno requests against live: `create-ticket-property-group`, `create-ticket-properties`, `create-sync-properties`, `create-fixer-properties`, `create-printed-property`, `create-checkin-properties` and `create-lot-properties`. Create `repair_item_fixer_attachments` in the `repair_cafe_info` group as a File property, as in the sandbox. Relabel the old properties as "Legacy: …".
3. **Live pipeline.** Set up the stages to match the sandbox (New, In Progress, Needs follow-up, Repaired, Can't repair, Won't repair, No show), with Repaired, Can't repair, Won't repair and No show marked **Closed**. Point both booking forms (online and in-person) and the LOT repair form at it.
4. **Firebase prod project.** Upgrade `repair-cafe-prod` to Blaze with a budget alert. Give its default compute service account the Cloud Build role (see [Local development](#local-development), as for dev). Turn on Email/Password sign-in and add the user `repaircaferugby@gmail.com`.
5. **Secrets:** `firebase functions:secrets:set HUBSPOT_TOKEN --project prod`, then the same for `RESTARTERS_TOKEN`. `QR_SIGNING_KEY` is created by `npm run deploy:prod` the first time.
6. **Config.** Create `functions/.env.repair-cafe-prod` with `HUBSPOT_PIPELINE_ID`, `RESTARTERS_STAGE_STATUS` and `ALLOWED_EMAILS` using the live stage ids. Leave out `RESTARTERS_EVENT_ID` so items go on the real session, and keep `RESTARTERS_PRACTICE=false`. The live ids can be read with Bruno's pipeline request once the live key is in `api/.env`.
7. **Deploy:** `npm run deploy:prod`.
8. **Custom domain.** In the prod project, Hosting → Add custom domain → `repair.rugbyecohub.org`, then add the DNS records it gives at whoever manages rugbyecohub.org. Check the domain is listed under Authentication → Settings → Authorized domains. Job sheet QR codes use the address the page was opened on, so print from the new domain once it's live.
9. **Check:** sign in at `repair.rugbyecohub.org`, open a real ticket, print it, scan the QR code on a phone, then sync one item and check it appears on that session's Restarters event.
10. **Front desk.** Ask fixers to press I'm coming in the app before each session (or RSVP on Restarters), so they're at the top of the fixer lists. Put a whiteboard by the desk with columns for number, item and fixer.

## Local development

You need Node 24 (the functions runtime) and the Firebase CLI. If you also use the CLI with another Google account, run `firebase login:use <rugby eco hub email>` in this folder.

```bash
npm run setup   # first time, or after pulling new dependencies
npm run dev
```

`npm run dev` builds the functions, then runs the three processes below in one terminal, each labelled and coloured (functions, emulators, web). The web app is at http://localhost:5173. Ctrl+C stops all three, and the emulators save their data on the way out. If you'd rather have them in separate terminals:

```bash
# Terminal 1: rebuild functions on save
npm --prefix functions run build:watch

# Terminal 2: emulators (Auth 9099, Functions 5001, Hosting 5002, UI 4000)
firebase emulators:start --only auth,functions,hosting --import=.emulator-data --export-on-exit

# Terminal 3: web app with hot reload on http://localhost:5173
npm --prefix web run dev
```

- Vite proxies `/api` to the Functions emulator, so the function sees the same `/api/...` paths as it does behind Hosting.
- In dev, the web app signs in against the Auth emulator (`web/src/lib/firebase.ts`). The login email is fixed to `repaircaferugby@gmail.com`, so create that user once in the emulator UI at http://127.0.0.1:4000. `--import/--export-on-exit` keeps it between runs (in `.emulator-data/`, gitignored). Restart the emulators after changing `functions/.env.*`.
- The function reads secrets from `functions/.secret.local` under the emulator (gitignored).
- The Hosting emulator uses port 5002 because macOS AirPlay Receiver uses 5000.
- Calls to HubSpot from the emulator go to the real sandbox portal, and calls to Restarters go to live Restarters. Use test tickets and a test event.

### Tests

| Command | What it checks | Needs |
|---|---|---|
| `npm --prefix functions test` | API routes and the HubSpot client, with HubSpot faked using the saved responses in `docs/hubspot_api/` | Nothing |
| `npm --prefix web test` | Form helpers (changed fields, item type suggestion) | Nothing |
| `npm --prefix functions run test:sandbox` | Pipeline, properties and dropdowns exist in the sandbox. Edits `repair_notes` on the test ticket, then puts it back. | `functions/.secret.local` |
| `npm --prefix functions run test:emulator` | Signs in to the Auth emulator and calls the running API end to end, including search. Read-only. | Emulators running |

| `npm --prefix functions run test:restarters` | Creates, updates and deletes one device on the test event. **Live Restarters**, so run it rarely. | `RESTARTERS_TOKEN` |
| `npm --prefix functions run seed:sandbox` | Not a test. Submits 10 example bookings through the real booking form and moves some along. Skips ones that exist. | Sandbox token |
| `npm --prefix functions run seed:demo` | Not a test. Practice tickets for sharing the dev site: see [Practice site](#practice-site-for-volunteers). Shows what it would do. Add `-- --apply` to do it. | Sandbox token, `RESTARTERS_TOKEN` (read only) |

The sandbox and emulator tests use ticket `448850507989`. If it's deleted, set `TEST_TICKET_ID`. Only `test:restarters` calls Restarters. The sandbox test's first-name check needs the HubSpot key to have `crm.objects.contacts.read`.

### Testing the sync

This writes to live Restarters, on the 7 November test event (19168). Remove the device afterwards.

1. Restart the emulators so they load `functions/.env.repair-cafe-dev`.
2. Open a seeded ticket, e.g. Headphones. Set the item type, problem and fix, and spare parts, then set Status to Repaired and save. The save message should say "Synced to Restarters (device …)".
3. Check the device on the event at https://restarters.net/party/view/19168.
4. Edit the problem and fix and save again. It should update the same device, not add one.
5. Try Can't repair with no barrier. It should save to HubSpot and show "Sync failed: Choose a barrier to repair." Pick a barrier, save, and it syncs.
6. Press Remove from Restarters. Check it's gone from the event.

Deploy to dev:

```bash
npm run deploy:dev
```

This builds the web app with the dev Firebase settings (`web/.env.development`) and deploys to `repair-cafe-dev`. It then switches off Cloud Run's own invoker check on the `api` function (see below), which needs `gcloud` signed in (`gcloud auth login --no-launch-browser`). A plain `npm --prefix web run build` uses the prod settings, so don't deploy that to dev. `npm run deploy:prod` does the same for prod.

If the functions deploy fails with "missing permission on the build service account", the project's default compute service account needs the Cloud Build role. New Google Cloud projects no longer give it one automatically. Run this once per project (the number is the project number, shown in the error's link and in Firebase project settings):

```bash
gcloud projects add-iam-policy-binding repair-cafe-dev \
  --member=serviceAccount:752138277359-compute@developer.gserviceaccount.com \
  --role=roles/cloudbuild.builds.builder
```

If the site loads but every API call fails with 401 and the function log says "The request was not authorized to invoke this service", Cloud Run is blocking the call before it reaches the app. Firebase normally makes functions public by granting `allUsers` the invoker role, but the rugbyecohub.org organisation policy only allows its own accounts, so that grant fails. The deploy scripts run this instead, which turns off Cloud Run's check for this one service:

```bash
gcloud run services update api --region=europe-west2 --project=repair-cafe-dev --no-invoker-iam-check
```

This is safe because the app checks every request itself: a valid Firebase sign-in from an account in `ALLOWED_EMAILS`, or 401.

### Layout

```
web/                    Vite React app
  src/pages/TicketList.tsx
  src/pages/TicketPage.tsx
  src/pages/TicketPrint.tsx
  src/lib/api.ts        fetch wrapper that adds the ID token
  src/lib/ticketForm.ts form helpers (tested)
functions/
  src/index.ts          wires secrets and config into the app
  src/app.ts            Express routes, validation, sign-in check
  src/hubspot.ts        HubSpot client
  src/restarters.ts     createDevice, updateDevice, deleteDevice, listEvents (to do)
  test/unit, test/sandbox, test/emulator
firebase.json
.firebaserc             dev and prod aliases
firestore.rules         deny all until needed
```

## Decisions

### Login: one shared account

All volunteers sign in with a single Firebase email/password account, `repaircaferugby@gmail.com`. The sign-in page has the email fixed, so volunteers only type the password, so getting started is easy. Changes are easy to correct if something goes wrong, and the paper forms are a backup. Individual logins (Firebase email link sign-in with an allowlist) are a later step if shared access causes conflicts.

Keep the risk down while it's shared:

- Use a long passphrase of three or four random words, and change it when a volunteer leaves.
- Show only first names and item details in the ticket list. Customer contact details are personal data under UK GDPR.
- Limit Restarters writes in the function to group 116's events and to device ids stored on our tickets.
- Self sign-up is switched off in both Firebase projects (Authentication > Settings > User actions > "Enable create (sign-up)"). Accounts are added by hand in the console.
- The API also only accepts the accounts listed in `ALLOWED_EMAILS` (in `functions/.env.<project id>`, default `repaircaferugby@gmail.com`). If sign-up is ever switched back on by mistake, a stranger could create an account but would get "Invalid sign-in" from every request. To add a volunteer's own login, add the user in the console, add their email to the list, and deploy the functions.
- Problem and fix, and Notes, are shared publicly on Restarters. The form says not to include names.
- Job sheet QR codes carry a ticket key that opens that one ticket without signing in, for 4 hours after printing. See [QR codes](#qr-codes-open-one-ticket-without-signing-in).
- The host shares a session link on WhatsApp instead of the password. It opens the whole app until midnight at the end of the session day. See [Session links](#session-links-open-the-app-for-the-day-without-the-password).
- App Check (blocking scripted requests) isn't set up. It's an option for later.

### In-person bookings have no date

The in-person booking form has no date field. Where `requested_repair_date` is blank, the app shows the date the ticket was created ("Added Sun 8 Nov 2026") and sorts by it. The open list puts the newest bookings first within each stage.

### Booking date: keep the 1st and 3rd Saturday script

[date-choice-1st-3rd-sat.js](date-choice-1st-3rd-sat.js) runs on the page that embeds the HubSpot form. It hides the `requested_repair_date` field and shows a dropdown of the next six 1st and 3rd Saturdays. Closed dates, such as around Christmas, go in its `dateExceptions` list. Events are regular enough that this is almost always right, and it avoids a separate job to keep the dates in sync with Restarters.

The requested date is only for planning. It lets the host see ahead of an event whether demand is high or specific tools are needed. Keep `dateExceptions` in step with Restarters, otherwise customers can book a cancelled Saturday.

### Restarters sync uses the latest session, and failures are retried

Fixers add items to the session that's running now. The sync uses group 116's latest Restarters event on or before the day the ticket was completed. That's today's session if it's on Restarters, otherwise the most recent one before it. It doesn't use the date the customer booked. A session missing from Restarters, or a date mix-up, doesn't stop the sync. The item lands on the previous session, and a host can move it on Restarters if needed.

Sync only fails if there's no event at all in the previous 6 months, if a required field is missing (category, item type, barrier or next steps), or if Restarters is down. The app still saves every change to HubSpot and marks the ticket's sync status as Error with the reason. The Done tab is marked "N errors" when there are failed syncs, and "Show only errors" lists just those. Each needs opening, since the fix is usually a missing field. Saving it, or Resync now, tries again. Each retried item is matched to the latest event up to the day it was completed, so an item fixed on Saturday and retried on Monday still goes to Saturday's event.

### Outcome: the pipeline stage drives the sync

A closed stage is the outcome, so volunteers only set it once and the HubSpot board shows the real result. The `repair_outcome` property isn't used by the app. Hide it from the ticket record or delete it from the sandbox.

| Stage | Restarters `repair_status` | Sync? |
|---|---|---|
| Repaired | `Fixed` | Yes |
| Can't repair | `End of life`, with `barrier` required | Yes |
| Needs follow-up (open) | `Repairable`, with `next_steps` required | Yes, on the day's event |
| Won't repair | none | Not for now. No repair was attempted. |
| No show | none | No. Nothing was looked at. |

Moving a ticket out of a closed stage, or into No show, after it has synced leaves the Restarters record in place. Use the delete action to remove it.

If an item marked Needs follow-up is later repaired, the same device is updated to Fixed. It stays on the event it was first logged against.

### Search: in the browser, across all the tabs

The search box sits above the tabs and filters them all as you type. It's instant and makes no extra calls to HubSpot, apart from loading completed tickets the first time you search or open Done. Each word must match the start of a word in the item name, the customer's first name or the fixer, or the short reference. Each tab shows its total in brackets, e.g. "Repairs (12)", and while searching how many match, e.g. "Repairs (3 of 12)", so you can see where an item is without switching. The category dropdown only lists categories that open or recently completed tickets use.

Searching the Done tab covers everything completed in the last 90 days (`GET /api/tickets/completed`, `COMPLETED_DAYS` in `functions/src/app.ts`). That's for fixing an outcome set by mistake or adding notes afterwards. Saving a completed ticket at a stage that syncs updates the same Restarters device, because the device id is stored on the ticket.

If someone brings an item back later, it's booked as a new repair. That's fine for the stats, since it's been saved from landfill twice. Email search isn't supported, on purpose, to keep contact details out of the app.

### Check-in: queue number and optional job sheet

Printing was the slowest part of the front desk at the 21 November test, and the printer needed a restart once. So printing is optional. Reception presses **Check in** when someone arrives (`POST /api/tickets/:id/checkin`). That sets `repair_checked_in_at` and gives the item the next number in today's queue, which the host writes on the whiteboard and tells the visitor. The number restarts at 1 each day because it counts only that day's check-ins. It stays on the ticket, so it's always read with the check-in date: the app shows "7" for today and "No. 7 · Sat 21 Nov" for an earlier session. Two hosts checking in during the same second could get the same number. That's rare, and the whiteboard sorts it out.

Printing a job sheet still works and also checks in. The Print button checks in first, so the number is on the sheet, then opens the print dialog. Ctrl/Cmd+P checks in when the dialog closes, so that sheet has no number. Cancelling the dialog still counts, because browsers don't say whether the page was actually printed. The first print also sets `repair_printed_at`. Tickets printed before check-in existed count as checked in.

The list has four tabs:

- **Check in**, for reception, in two groups:
  - **Today:** bookings not yet checked in for today or earlier, or with no date (in-person bookings), plus returning "More time needed" items booked for today or earlier. Anything still here at the end of the session is a no-show.
  - **Upcoming sessions:** the same for later sessions, soonest first, so someone who turns up early is still found. Returning items with no session chosen come last, as "Back on TBC".

  Each card has a tick box, **Check in**, and Print sheet. Tick several to use **Check in selected** or **Print selected** (one A4 page each). Returning items are labelled Returning. Checking one in gives it a new number, moves it to New with no fixer, and shows it on Repairs like a new arrival. "Worked on by" keeps the earlier fixers.
- **Repairs**, for fixers. Everything else that's open, grouped by stage, with today's queue first in number order. Each card has a fixer dropdown ("Assign fixer" when there's none, "Unassigned" to clear one). If the device knows who's using it (**Logged in as** in the header), unassigned cards also have **Take it**, and **Only mine** shows just that fixer's items. Picking a name saves straight away. An item still at New moves to In Progress at the same time, and choosing Unassigned moves an In Progress item back to New. The assignment is added to "Worked on by" like any other.
- **LOT**, for fixers with spare time. Every open Library of Things item, grouped by stage, with the same fixer dropdown, Take it and Only mine as Repairs. See [Library of Things repairs](#library-of-things-repairs-own-form-and-tab).
- **Done**, for checking a session reached Restarters. One list under "Latest session, Sat 21 Nov (8 of 9 on Restarters)", with Repaired first, then a "Not repaired" heading with each other stage as a subheading in board order: Needs follow-up (outside the repair cafe), Can't repair, Won't repair, No show. Needs follow-up items marked "Professional help" or "Do it yourself" are here whatever their date, showing their next step, since the cafe has finished with them. The latest session is group 116's most recent Restarters event up to today, returned with the completed list. Anything completed on or after its date counts as part of it. If Restarters can't be reached, it falls back to the most recent day anything was completed. Sync errors from any day are included. Items whose sync failed stay in their stage group with a "Sync error" label and the reason. When there are any, the tab says "Done (9) · 3 errors", and a row at the top says "3 errors: these items haven't synced to Restarters" with a "Show only errors" checkbox. Searching covers everything completed in the last 90 days. Won't repair and No show don't sync, so they aren't counted.

Search also finds an item by its queue number ("7" or "No.7").

On the ticket page, Status and Fixer are the first row of the Repair group, so a fixer picking an item up sets both together, and the outcome sits right above the repair write-up.

A ticket moved past New counts as checked in even if nobody pressed Check in, so fixers can't lose it. The list opens on **Host check in** for a host and **Repairs** for everyone else. A host is someone whose role on the session's Restarters event is Host (role 3). A tab picked by hand is kept for the rest of the visit (session storage), so opening a ticket and coming back stays on it. Only mine starts ticked, and unticking it is remembered on the device.

Fixers all use the shared password and don't need a Restarters account. The app reads three lists from Restarters with the host token: the volunteers confirmed for today's session (or the next one), with their role on it, from `GET /api/events/{id}/volunteers`, and the group's members with an account, from `GET /api/v2/groups/{id}/volunteers`. Only names, Restarters user ids and the host role are kept, not emails. These are merged with HubSpot's Fixer options, each person once, using the HubSpot name where one matches.

The lists are ordered for what they're used for:
- **Picking your own name** (the sign-in question): people with a Restarters account first, so they're easy to find and others are nudged to join, then everyone else. Each part alphabetical.
- **Giving a ticket a fixer**: people coming to the session first, then everyone else, so someone who's here but hasn't said so can still be given an item.

Straight after signing in, and on any visit where the device doesn't know who's using it, a **Who's using this device?** box asks for a name, with this device's last choice already picked. If that person isn't on the session's list yet, **I'm coming** (**I'm here today** on the day) adds them to the Restarters event with `PUT /api/events/{id}/volunteers`: under their account if they're a group member, otherwise by name only. Restarters doesn't check for repeats, so the app re-reads the list first and does nothing if they're on it. Anyone without an account also gets a link to join the group, for session emails. It's optional. Skip doesn't ask again until the next visit. The header shows **Logged in as** with the name, which reopens the question to switch person, and **Sign out**, which also forgets the name so the next person on the device is asked.

Tested on 29 November 2026 against the test event (19168): a form-encoded PUT with `full_name` added a confirmed volunteer with role 4. The entry "App Test" was left there, since the API can't remove event volunteers.

**Help** in the header opens `/help`, a public page explaining the process for fixers. Its wording is a placeholder.

### Practice site for volunteers

The dev site (`repair-cafe-dev`, HubSpot sandbox) can be shared with volunteers to try the app. `RESTARTERS_PRACTICE=true` in `functions/.env.repair-cafe-dev` makes Restarters read only: sign-ups and sessions are still read, so people see their own names, but nothing is created, changed or deleted there. I'm coming is kept in the server's memory instead, so it lasts until the function restarts. Saving a finished repair still checks it the way a real sync would (category, item type and so on), then marks it Not synced with "Practice site: not sent to Restarters". It also pretends it's the day of the next session on Restarters, at the real time of day, so volunteers see what they'll see on the day: bookings for that session are under Today on Check in, check-ins get that day's next number, and finished items close on that day and show on Done. A yellow banner says which day it's set to.

To set up practice items, run `npm --prefix functions run seed:demo` to check what it will do, then again with `-- --apply`. It gives each volunteer confirmed on Restarters for the last or next session an item In Progress, adds three checked-in items with nobody assigned (for Take it) and four bookings for the next session waiting on Check in. `--fixers "Mark H,Sarah G"` gives these people an item too, for example the fixers on the last session's live tickets. Customers get a made-up first name only if the key can write contacts. It refuses to run unless the HubSpot key is for the sandbox portal. Run it again after more people sign up: existing items are skipped. There's no reset button, because one person resetting would pull items from under everyone else trying it at the same time. To start again, delete the practice tickets in the sandbox and re-run.

The booking confirmation email doesn't include the reference. Suggested wording for the email in HubSpot: "When you arrive, please go to reception, where we'll give you a number for the queue."

### Closing after the session: dated to the session

Volunteers may run out of time and type up outcomes from the paper sheets a day or two later. When a ticket moves from an open stage to a closed one after the latest session's day, the app sets `closed_date` to that session's start time, after HubSpot sets its own. HubSpot's reports and the Done tab then show the item as completed at the session, not on the day it was typed up. A ticket closed on the day of the session keeps its real time, and editing an already-closed ticket doesn't change it. Restarters already gets this right, because the sync uses the latest event on or before the close date.

Library of Things repairs follow the same rule, even though they're often done between sessions. Restarters needs an event to put each item on, and the latest session is the closest fit. The catch is that HubSpot's closed date for a LOT ticket is that session, not the day it was fixed, so don't read it as the repair date.

### Library of Things repairs: own form and tab

Library of Things (LOT) staff put broken items in the cupboard at Betts Hall for volunteers to fix whenever there's time. These come in through a separate HubSpot form, "Library of Things repair", built in the HubSpot UI like the booking forms. It's a copy of the in-person form, with these changes:

- The email field is hidden and pre-filled with the shared Library of Things address, so every LOT ticket links to one contact.
- `repair_lot_item` is a hidden field, ticked by default.
- `lot_item_code` is required. It's the code on the item's label, e.g. `86 [c3]`, so a fixer can find the item in the cupboard.
- There's no date field, and the 1st and 3rd Saturday script isn't used.

In the app, LOT tickets have their own **LOT** tab and stay off Check in and Repairs at every stage (`splitTabs` in `web/src/lib/listTab.ts`). Without that, a LOT ticket with no date would look like a walk-in due at every session. LOT tickets need no check-in. Only mine and Take it work as they do on Repairs. Cards show "LOT 86 [c3]" and the date it was reported, and the job sheet prints the code.

When a LOT ticket is closed, it's dated to the latest session (see above) and synced to Restarters like any other item. The saved summary then reminds the fixer to move the item back to stock in Lend Engine. That's done by hand, because the Lend Engine API is read-only.

We looked at pulling items from the Lend Engine API instead (location "Repair" at Betts Hall). We dropped it for two reasons. The API can't move an item back to stock. It also doesn't return the item code that's printed on the label, so a ticket couldn't be matched to the item in the cupboard. Notes and saved responses are in `docs/lot_api/`.

### Needs follow-up: reopen the same ticket, don't rebook

An item marked Needs follow-up syncs to Restarters as Repairable, with its next step.

With next steps "More time needed" it's coming back. A "Back on" dropdown lists the group's upcoming sessions on Restarters (`GET /api/sessions/upcoming`, looking up to 8 weeks ahead, though Restarters is usually filled in about 4 weeks ahead). The next session is chosen by default, unless the item is already booked for a later one. It's optional, since people don't always know when they can come back. Left blank, it shows as TBC. It's saved to the same ticket's `requested_repair_date`. The item waits on To print, under Today or Upcoming sessions. When the person brings it back, reception reprints the sheet, which moves it to New with no fixer, and the host assigns a fixer from Repairs. Its final outcome (Repaired or Can't repair) then updates the same Restarters record, which stays on the event where the item was first seen.

With "Professional help" or "Do it yourself" it isn't coming back. It shows on Done under Needs follow-up, whatever its date, until someone closes it.

It isn't rebooked as a new ticket, because that would add a second Restarters record for the same item and count it twice. The app treats any open stage that syncs as a follow-up stage, so the rule doesn't depend on the stage's name.

### QR codes open one ticket without signing in

When a job sheet is printed, the server issues a ticket key (`POST /api/tickets/:id/key`, signed-in users only) and the QR code links to `/tickets/<id>?key=<key>`. A fixer who scans it can open, edit, save and resync that ticket without signing in, until 4 hours after the sheet was printed, so sheets can be printed before the session starts (`TICKET_KEY_HOURS` in `functions/src/ticketKey.ts`). The sheet shows the time under the code. Reprinting issues a fresh key.

- The key is `<ticket id>.<expiry>.<signature>`, signed with the `QR_SIGNING_KEY` secret (HMAC-SHA256). Changing the id or expiry breaks the signature.
- It only allows reading the form's options and upcoming sessions, and reading, saving and resyncing its own ticket. It can't open the list or another ticket, print, issue more keys or remove the item from Restarters.
- The browser keeps it for that tab only (session storage) and removes it from the address bar.
- Anyone holding the sheet can open that one item until the key expires. That's the item, the customer's first name and the repair details. After that the QR code goes to the sign-in page.
- Without `QR_SIGNING_KEY`, sheets print a plain link that needs signing in.
- `npm run deploy:dev` and `deploy:prod` create a random `QR_SIGNING_KEY` (`openssl rand -base64 32`) if the project doesn't have one. They don't replace an existing one, because a new key stops every QR code printed in the last 4 hours from working, which would catch out fixers if you deployed during a session. To change it on purpose, ideally between sessions, run `npm run rotate-qr-key:dev` or `rotate-qr-key:prod`. That sets a new key and redeploys the function to use it. Sheets printed before then go to the sign-in page when scanned.

### Session links open the app for the day without the password

The hosts' Help tab shows a link to copy into the fixers' WhatsApp group (`POST /api/session-link`, password sign-in only). It's `/s/<key>`, for today's session or the next one on Restarters, and opens the whole app until midnight (UK time) at the end of that session's day. The same session always gets the same link, so it can be shared the week before.

- The key is `<YYMMDD>.<signature>`, e.g. `261205.Ab3dEfGhIjKlMnOp`, kept short so it's tidy in WhatsApp. The signature is the first 16 characters (96 bits) of an HMAC-SHA256 of `session.<YYMMDD>` with the same `QR_SIGNING_KEY`. That's far too many to guess, since every guess is a request to the server. Changing the date breaks the signature, and a ticket key can't be used as one.
- WhatsApp can't show link text in place of a URL, but it shows a preview card with the title and description from `web/index.html`.
- It allows everything a password sign-in does, except making more session links, so a forwarded link can't be renewed for later sessions.
- The browser keeps it in local storage, so reopening the app later that day still works, and removes it from the address bar. Sign out forgets it.
- Anyone the link is forwarded to can use the app until it runs out. Rotating `QR_SIGNING_KEY` stops every link and QR code at once.
- After it runs out, the sign-in page says so and asks for the password or the new link.

### Saving shows a summary

After saving a ticket at a closed stage (Repaired, Can't repair, Won't repair, No show), the ticket page shows a "Saved" summary (status, fixer, repair details, next steps, and whether it's on Restarters) instead of the form, so it's obvious the job is finished. Saving at an open stage (In Progress, Needs follow-up) stays on the form with a "Saved" message. "Edit repair" goes back to the form. Signed-in users also get "Back to list". Someone who opened it from a QR code is told they can close the page.

### HubSpot API version: 2026-09

All HubSpot calls (in `functions/src/hubspot.ts`, the seed script and the Bruno requests) use HubSpot's date-based `2026-09` endpoints, e.g. `/crm/objects/2026-09/tickets/{id}`, not the old `/crm/v3/...` and `/crm/v4/...` ones, which HubSpot stops supporting in 2027 (v4 associations from March, the rest from September). See HubSpot's [legacy API migration guide](https://developers.hubspot.com/docs/api-reference/legacy/migration-guide). Request and response shapes are the same as v3/v4.

The exception is the seed script's form submissions (`api.hsforms.com/submissions/v3/integration/submit`), which only fills the sandbox with test bookings. HubSpot has no dated Forms API yet. Switch it when one appears. To check for anything else still on old versions, see Development → Migrations → APIs in HubSpot.

### Short reference

Each ticket shows a short reference, the last five digits of the HubSpot ticket id (e.g. #67747). It's printed large on the job sheet, shown on the list, and searchable. It's easier to say out loud than the 12-digit id, and it stays the same for the life of the ticket.

A position such as "item 3 of 12" wasn't used, because it changes as items are added or completed. Two open tickets could share the same last five digits, but it's unlikely with a session's worth of items, and the item name and first name tell them apart.

### Item type: filled in from the category, asked for only on Misc

Restarters requires `item_type`, a short plain name for the item such as "Laptop" or "Toaster". It's free text and Restarters doesn't calculate anything from it. Its CO2 and waste figures come from the category (and the weight, for Misc). Their suggestions list (`GET /api/v2/items`) holds over 18,000 free-text entries from every group, so it isn't cleaned up centrally.

For most categories, item type would just repeat the category. So when a ticket syncs, the server sets it to the category name without the size ("Laptop medium" becomes "Laptop") and saves that back to the ticket. Volunteers aren't asked.

Misc items are the exception. "Misc" says nothing about what the item was, so the app and the job sheet only ask for item type (and weight) when the category is Misc powered or Misc unpowered. Switching a ticket to Misc clears the old value so the volunteer types a real one. Sync stops with "Add an item type." if a Misc ticket has none.

It's different from the item name (`subject`), which is whatever the customer typed, for example "Dad's old Roberts radio", and isn't sent to Restarters. Customers aren't asked for item type on the booking form.

### Deleting and re-syncing creates a new Restarters record

Restarters gives each device a new id when it's created. If a device is deleted from Restarters and the ticket is synced again, a new record is created with a new id. That's expected, as long as:

- Deleting clears `restarters_device_id` on the ticket. The next sync then creates a fresh record and stores the new id.
- An update always uses the stored id, so re-saving a completed ticket edits the existing record instead of adding a duplicate.
- The new id is saved to the ticket straight after the create. If that HubSpot write fails, the Restarters record exists with nothing pointing to it. Log that case clearly so a host can fix it by hand.
