# LOT API notes

Our working notes on the Lend Engine API, written when researching potential import into Repair Tracker software. Requests live in the Bruno collection at `api/lot/`.

## Why this is not used

We noted that the items api did not include the code field that is present on a manual export, which is used to identify items within Lend Engine and is attached to them by a physical label. It was therefore decided that this should be submitted as part of a repair input form, seperate to what is recorded in lend engine, and can ensure we have the required information present.
It was also noted that the API is read-only so the items will need to be manual returned into the Lend Engine software when the repair is complete.
