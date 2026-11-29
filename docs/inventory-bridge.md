# The Massai inventory bridge

Any app of ours — Nest, Spindle, and whatever comes after — can be reached by Massai with **one endpoint**.
No SDK, no plugin, no shared database.

## The contract

```
POST <baseUrl>/massai/inventory
Authorization: Bearer <token>              (optional; set per app in /apps)
Content-Type: application/json

{ "action": "add" | "remove", "item": "bolts", "qty": 12, "note": "found in shed" }

-> 200 { "ok": true, "item": "bolts", "qty": 12, "stock": 34 }
-> 4xx { "ok": false, "error": "…" }
```

- `baseUrl` is `https` and must not be a private address (the bridge refuses those).
- The token is stored with the app in `massai_apps` and sent as a bearer header.
- The reply's `stock` is optional; the mind will read it back when it can.

## Status: wired, spoken, and queued offline

Ready today (all verified end to end):
- app registry (`massai_apps`), owner page `/apps`, names endpoint, token per app
- the bridge endpoint `/api/apps/invoke` with https-only + private-address refusal
- a demo app answering on the canonical contract path `/massai/inventory`, and in-process at
  `/api/inventory/mock` (so the deployment never fetches itself)
- **voice grammar**: *"add 5 bolts to mock"* → `added 5 bolts to mock, stock 10.`;
  *"remove 2 bolts from mock"* → `removed 2 bolts from mock, stock 8.`
- **offline queue**: while offline, *"add 4 washers to mock"* answers
  `queued: add 4 washers to mock. it will go as soon as there is a line.` — then flushes on `online`
  (`added 4 washers to mock, stock 4`) and the queue empties.
- deep links for apps that prefer them (`MassaiHost.openUrl("spindle://add?item=bolts")`)

Note for integrators: the page script is written in `String.raw`, so regexes use single backslashes —
a doubled escape shipped once and made every inventory sentence fall through to the model.

## For future app builds

Implement the endpoint once; register the app at `/apps`; the mind can act on it. If an app wants to
guide the person instead of acting, it may answer `{ ok: false, error: "login required" }` and the mind
reads that sentence aloud.

A second path exists for apps that prefer deep links: `MassaiHost.openUrl("spindle://add?item=bolts")`
works through the phone's intent system. The HTTP contract is preferred because it works with the app
closed and can be tested from the command line.
