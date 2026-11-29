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

## What Massai says

```
"add 12 bolts to spindle"      -> spindle: add bolts 12
"remove 3 washers from nest"   -> nest:    remove washers 3
"link spindle"                 -> /apps (owner page)
```

Offline, the operation is queued on the phone and flushed the moment the line returns.

## For future app builds

Implement the endpoint once; register the app at `/apps`; the mind can act on it. If an app wants to
guide the person instead of acting, it may answer `{ ok: false, error: "login required" }` and the mind
reads that sentence aloud.

A second path exists for apps that prefer deep links: `MassaiHost.openUrl("spindle://add?item=bolts")`
works through the phone's intent system. The HTTP contract is preferred because it works with the app
closed and can be tested from the command line.
