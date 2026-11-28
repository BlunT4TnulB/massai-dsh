# RESUME — if a session is lost, start here

## Mission, one line
Massai is a self-owned AI coder + a fullscreen "mind" that also answers everyday questions. Current focus:
one screen, no splash wall — the app opens into the mind, asks who is there, and the workshop answers to names.

## Hard facts
- repo        `/workspaces/deepseek-harness` (branch master, GitHub `BlunT4TnulB/massai-dsh`)
- live        `https://massai-itu.ca` — Render `srv-dbv6kju7bikc73fnvopg`, free tier, 512 MB
- deploy      run `.github/workflows/ci.yml`, then POST the full-sha image to `/v1/services/<id>/deploys`
- last good   see `git log -1` on master; STATUS.md carries every audit and every open item
- secrets     `/workspaces/dashboard/.secrets.local` (never print values)
- owner auth  `dsh_owner` cookie = HMAC(DSH_WEB_TOKEN, 'massai-owner'); also `/key` for the spoken words
- the inbox   `STEERS.md` — every steer goes in verbatim, then gets summarised

## What is built and verified (as at the steer flood)
- `/` → `/mind` fullscreen; riddle page at `/welcome`
- it asks who is there (randomised); "a guest" opens door one (60 asks/day, no building)
- a known guest is greeted as a guest; a creator is greeted by name; signed users normally
- the workshop is guarded by a riddle for guests, and opens for creators/accounts
- voice + typed vocabulary: open workshop / projects / last chat / last project / sign in / account /
  settings / starters / limits / expand / map / log / the word / sleep / quiet / deeper / where
- the mind shrinks into itself before navigating
- answer chain: groq → gemini → openrouter → deepseek (paid fallback), answer cache, tone slider,
  riddles for silly questions, creator tag, names + slogans + 4:20 clock lines
- `/assist` (mind + box, spoken answers), `/ask`, `/install` (APK), `/key` (owner), `/limits`

## Open (ordered)
1. per-project, per-person attribution
2. buddy's creator account (owner action at `/key`)
3. the "two-word key" — needs clarification
4. creator tag spelling (BlunTnTnulB as typed / BlunT4TnulB on GitHub)
5. guest memory across devices — needs the 12 GB box
6. search provider (Brave/Tavily) for the living web
7. app-side "mind works" (composer hides, work shown, it speaks, composer returns)
8. wake word with an off switch
9. Oracle / 12 GB — unclaimed

## If the chat glitches
Send steers one at a time, prefixed `STEER n:`. Each one is appended to `STEERS.md` on arrival, so a lost
message can be re-sent without losing the earlier ones.
