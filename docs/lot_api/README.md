# LOT API notes

Our working notes on the Lend Engine API at `https://lot.rugbyecohub.org/api/2/docs`, written while looking at importing Library of Things repairs into the repair tracker. The requests are in the Bruno collection at `api/lot/`, and the saved responses are in this folder.

## Why we don't use it

The items API doesn't return the **Code** field (e.g. `86 [c3]`). That field is in the CSV export, and it's what's printed on the label on each item. Without it a volunteer can't match a ticket to the item in the cupboard. So LOT repairs come in through their own HubSpot form, which asks for the code (see "Library of Things repairs" in the main README).

The API is also read-only. Nothing can move an item's location, so items have to be moved back to stock in Lend Engine by hand when the repair is done.

## What it offers

- **Auth.** `POST /api/2/token/refresh` with `{"refresh_token": "…"}` returns a short-lived JWT in `token`. Send it as `Authorization: Bearer <token>`. The refresh token comes from Lend Engine admin. Keep it in `api/.env`, never in `api/environments/*.bru`, which are in git. We didn't check whether the refresh token rotates.
- **Items.** `GET /api/2/items` and `GET /api/2/items/{id}`. Filters are `name`, `sku`, `createdAt` and `updatedAt` only, with no filter by location. `name`, `description` and `keywords` are translated objects, e.g. `{"en": "Shears"}`. `currentLocation` came back `null` for every item we fetched, and `isActive` was `false` even for items in use, so neither can be relied on yet.
- **Locations.** `GET /api/2/locations`. On site 1 (Betts Hall), id 2 is "In stock" and id 3 is "Repair". Id 1 is "On loan".
- **Paging.** 50 per page, with `?page=n`. The `hydra:view` block gives `hydra:next` and `hydra:last`. There were 458 items, so 10 pages.
- **Loans.** `GET /api/2/loans` and `/api/2/loan_rows`, also read-only.
- **No maintenance endpoints**, and no PATCH, PUT or POST apart from the token refresh.
- **Admin links.** An item's admin page is `https://lot.rugbyecohub.org/admin/item/{id}`, using the API `id`, not the code.
- **CORS.** Not mentioned in the docs. Responses do include `access-control-allow-origin`, but any use should go through the Cloud Function so the token stays out of the browser.
