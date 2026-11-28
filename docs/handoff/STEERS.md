# The steer inbox

Every steer goes in here the moment it arrives, so a flood cannot lose one.
When the batch is complete it is summarised once, in order, and worked top to bottom.

## WHERE WE WERE (snapshot at the start of the batch)

### What Massai is now
- **One screen.** `/` → 302 → `/mind`. Fullscreen mind, no splash wall. The riddle page lives at `/welcome`.
- **It asks who is there.** Randomised (*"another new guest?"*, *"who is there?"*, *"a guest, or do you have a name here?"*).
- **Three standings.** stranger (8 asks/day) · guest door (60/day, no building) · creator (the workshop) · signed-in account (60/day, workshop).
- **Door one:** answer "a guest" → *"the door opens. come in."* Known guest → *"a guest returns. the door remembers."*
- **Door two:** the creator phrase, said with `L` → the workshop, greeted by name.
- **The room is guarded by a riddle, not a wall.** Five riddle/hint pairs for guests who ask to build.
- **Voice.** Say "open workshop / projects / last chat / last project / sign in / account / settings / starters /
  limits / expand / map / log / the word / sleep / quiet / speak / deeper / where". Same words typed with `T`.
- **The mind gathers itself** (scales to 55 %, fades) before it opens another page.
- **Everyday answers are free**: groq → gemini → openrouter → deepseek (paid fallback), answer cache, tone slider
  from plain assistant to oracle, riddles for silly questions, creator tag when asked.
- **The panel** is draggable away by its handle; `Esc` closes whatever is open; five taps opens it.
- **Assistant surfaces**: `/assist` (mind full screen + a box, answers spoken by the mind), `/ask` (one box),
  `/install` (the APK for the held button), `/key` (the words, owner only).

### Deployed and verified
`f7ddebb` — guest unlock fixed (a guest is a guest, not the builder). All pages 200 except `/key` 403 (correct).
Steer ledger of the last two steers is in `STATUS.md`.

### In flight when the batch started
Nothing. The last mission (Steer B: fullscreen mind, who-is-there, riddle gate, guest confidence, sign-in,
mind-shrink) is **complete and verified**.

### Open list (before the incoming flood)
1. per-project, per-person attribution (debug steer) — trail table + "last touched by"
2. buddy's creator account — add his name + phrase at `/key`
3. the "two-word key" — needs one plain sentence of clarification
4. creator tag spelling — `BlunTnTnulB` as typed, or `BlunT4TnulB`
5. guest memory across devices — needs the 12 GB box
6. search provider (Brave/Tavily free tier) — for the living web
7. app-side "mind works" — composer hides, work shown, it speaks, composer returns
8. wake word / always-listening with an off switch
9. Oracle / 12 GB — still unclaimed

## INCOMING STEERS (this batch)

_(appended as they arrive — one line each, then summarised)_
