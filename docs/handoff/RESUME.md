# Massai — RESUME HERE (updated 2026-12-01)

## Live right now
- https://massai-itu.ca — deploy `cf3aef8` (latest page with games dictionary fixes)
- APK 2.22 served: `/install.apk?v=2.22` · 23,394,441 bytes · sha256 62a91521f7fd…
  (APK 2.23 rebundle pending — bundles tonight's dictionary/games)
- Repo: github.com/BlunT4TnulB/massai-dsh (branch master)
- Env: Render service srv-dbv6kju7bikc73fnvopg, full env saved in `/workspaces/Ai coder dashboard/massai.env`
  (29 keys: DB, DeepSeek, Gemini, Google, Spotify, R2, DSH_WEB_TOKEN, SCAN_PUSH_SECRET)

## What's built
- Mind `/mind`: octave zoom, voice, notes/memos/reminders, Spotify/player/EQ, scenes (rain/fire/ocean/space/
  tones), themes, matrix rain, kaleidoscope, music HUD, AICore phone brain + GGUF local unit, vault, places
- Pages: /commands /guide /electrical /repair /survival /trading /stocks /local-models /setup /permissions
  /limits /spotify /player /ask /enter /install /vitals
- Games: chess (levels, verbal, hints, self-play), Go 9×9, checkers, battleship, Yahtzee, tic-tac-toe,
  word search; dictionary 105,145 ENABLE words; 81-entry thesaurus; moon/zodiac/eclipses; unit conversions
- Electrical: copper + aluminium Ω/km, ampacity, voltage drop, cable sizing (voice + /electrical)
- Private vault: AndroidX EncryptedSharedPreferences (Keystore), voice remember/recall/forget
- Scanner: Scanner-Tool workflow pushes snapshots to /api/stocks/push; /stocks owner-only
- AICore: ML Kit GenAI prompt API (status/download/ask/image) with GGUF fallback; llama.cpp arm64 in APK

## Known open items
1. APK 2.23 rebundle (new games + 105k dictionary offline) and serve.
2. Scrabble board (dictionary ready), SOS, crossword generator.
3. Tic-tac-toe fresh-cache verify (fix deployed, last test hit cached page); checkers multi-jumps.
4. Full WordNet thesaurus (10–30 MB optional download), eclipse years 2027+, vault binary uploads.
5. CI: GHCR push flakes (`EOF`) — add automatic retry to docker push step.
6. User-side: Google redirect URIs (`/auth/google/callback`, `/auth/google/drive/callback`), Spotify Connect,
   optional YouTube API key, 12 GB server bring-up.

## If context is lost
Read this file, `STEERS.md`, `REMAINING.md`; run `git log -5`; the repo + Render + Render env are the truth.
