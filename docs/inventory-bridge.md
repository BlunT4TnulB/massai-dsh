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

## Status: the path is built and proven; the voice wiring is next

Ready today:
- app registry (`massai_apps`), owner page `/apps`, names endpoint, token per app
- the bridge endpoint `/api/apps/invoke` with https-only + private-address refusal
- a built-in demo app at `/api/inventory/mock` that obeys the same contract (verified:
  `{"action":"add","item":"bolts","qty":5}` → `{"ok":true,"stock":5}`)
- deep links for apps that prefer them (`MassaiHost.openUrl("spindle://add?item=bolts")`)

Still to wire (next build): the voice grammar — *"add 12 bolts to spindle"* — and the offline queue that
holds an operation on the phone and flushes it when the line returns.

## For future app builds

Implement the endpoint once; register the app at `/apps`; the mind can act on it. If an app wants to
guide the person instead of acting, it may answer `{ ok: false, error: "login required" }` and the mind
reads that sentence aloud.

A second path exists for apps that prefer deep links: `MassaiHost.openUrl("spindle://add?item=bolts")`
works through the phone's intent system. The HTTP contract is preferred because it works with the app
closed and can be tested from the command line.
