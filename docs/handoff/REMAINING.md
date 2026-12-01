# Massai — the remaining ledger (kept current)

## Infrastructure
- [done] Render deployment, Neon Postgres, R2 env, keep-warm workflow, CI + APK pipeline
- [done] /vitals, /setup, /permissions, /limits, /install pages
- [you] 12 GB server bring-up (Oracle/other) — nothing in the app blocks on it
- [you] Render paid plan or keep-warm acceptance (free tier 512 MB sleeps; cold start handled)

## Google / OAuth
- [done] OAuth client created, Client ID + Secret on Render, /auth/google + callback code
- [you] Add BOTH redirect URIs in Google Cloud, SAVE, wait 5 min:
        https://massai-itu.ca/auth/google/callback
        https://massai-itu.ca/auth/google/drive/callback
- [you] Add test users (or publish the consent screen)
- [build] Verify live Google sign-in end to end; then per-person Drive connect + notes backup
- [build] Optional: google service account path for operator-owned Drive folder (not needed for users)

## Spotify
- [done] App credentials on Render (33 env), streaming scope, /spotify, /player, music HUD,
        scenes + healing frequencies, transport/search/save/add/volume/seek/shuffle/repeat
- [you] Tap Connect Spotify on the phone (Development mode: add each user in User Management, 25 max)
- [build] Verify favourites/dedupe/playlists/play live with the operator's account
- [build] In-app player acceptance test: Premium + Widevine (Chrome yes; some WebViews no)
- [build] Listening stats from Spotify's own endpoints (/me/top, recently-played) — DJ X itself
        exposes no API, so Massai will keep its own counts and say so honestly
- [build] Per-user "what's playing" HUD already; add a stats page (top songs/artists/minutes)

## Local AI
- [done] Device profile, pack catalogue (/local-models), real downloads + progress + delete
- [build] Inference core (llama.cpp JNI or AICore) — the last big capability
- [build] Route offline open-ended questions to the local unit; badges and storage controls

## Automation / device
- [done] Accessibility service (click/type/scroll/global), macros by voice, device profile,
        root detection, heavy processes, stop a named app, gestures + shortcuts
- [you] Grant Accessibility (and Notification access) on the phone
- [build] Per-app scripts/paths for Nest and Spindle (inventory webhooks are done)
- [build] Notification reply/read conventions on more OEMs; battery-optimisation guidance

## Assistant quality
- [done] Push-to-talk default, wake word off by default, live chat toggle in settings, music mode
- [done] Voice memos + Gemini transcription, timers, notes, calls, texts, notifications, storage/cache,
        media keys, apps by name, torch, alarms, settings panels
- [build] Music-stats queries ("how many times did I play X") after sync exists
- [done] First-launch door, guest chip, canonical one-year cookies

## Visual / experience
- [done] Frame-rate-independent speech, shockwaves born at nodes, lightning, lite mode (head unit)
- [done] Scenes (rain, roof, fire, forest, night, wind, ocean, space) + arbitrary Hz tones,
        Massai's own radial spectrum while it plays, HUD with controls + scene button
- [build] Optional: backdrop themes tied to scenes (respect "mind is the centrepiece")
- [done] Image-of-record: head-unit layout works because the HUD is small and the sphere stays centred

## Verification queue
- [done] page/API regression pass, guards (401/403/400), installer hash checks
- [build] Device passes for: Accessibility macros, music mode, memos, notifications, first-launch door
- [done] Docs: STEERS.md, RESUME.md, INSTALL.md, docs/inventory-bridge.md, docs/google-signin.md

## Decision log

- **Clerk — shelved (2026-12-01).** Not pursuing managed auth now. Reason: Google OAuth + guest + creator
  word + owner marker already cover the door; a production Clerk instance needs its own Google app anyway,
  a production domain, and ~$25/mo, and it would fragment identity (Clerk `c-<sub>` is not mapped to
  `massai_accounts`). The scaffolding (`/api/clerk/signin`, `/api/__clerk`, test keys) stays dormant and
  untouched. Revisit only if email+password / MFA / social-provider breadth becomes the bottleneck; then map
  Clerk users to accounts and keep owner/creator local.
- **Scanner bridge — done by the agent.** `MASSAI_SCAN_SECRET` added to `Scanner-Tool` Actions secrets and the
  "Push snapshots to Massai" step added to morning, afternoon and manual workflows (validated YAML; end-to-end
  push tested 200; sample rows removed).
