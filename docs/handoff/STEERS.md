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

### STEER (auth/access model, received after the flood warning)
Verbatim intent: Massai asks from fullscreen who it is, with confidence and a riddle; the answer is a variant
of guest / user id / creator id. When someone asks to use the workshop it is **pass-locked at the Massai name
pronounced in two words** (Massai Intuka) — "a small door for users for now". Massai can hint at it.
A user with an id AND a secret word opens their own workshop — that is two verifications. Each user can
customise BOTH the name and the secret word. Anyone can still talk as a guest; there is a semi-wall between
guest use and the workshop, temporarily. Owner likes oath-style blocking via secret words. Wants an
"id notification" and possible sign-in routing, then back to Massai. Asks: once signed in with the right
password, will it be auto sign-in and always work?

Status against what exists:
- fullscreen + asks who is there + confidence + riddle ................ EXISTS
- guest answered as a variant, no workshop .......................... EXISTS (door one, 60 asks/day)
- shared two-word pass opens the workshop for users ................. EXISTS (the phrase "massai intuka"
  is checked as a creator-level word; needs the hint to name it in two words)
- per-user id + secret word opens their own workshop ................ EXISTS (creators table: name + phrase)
- each user customises both ......................................... NOT BUILT for themselves (owner adds
  them at /key; a creator cannot yet rename or rephrase themselves)
- auto sign-in that persists ........................................ EXISTS (signed cookies, 30 days) —
  confirm in the reply
- sign-in routing back to Massai .................................... PARTIAL (claim returns to /; add a
  "next" that returns to /mind)
- "id notification" ................................................. UNCLEAR, asking

### Pronunciation ruling (owner, this batch)
Both **"Massai Intuka"** and **"Massai Ituka"** are accepted as the two-word guest pass, in any case and
without the space. Verified live: both → owner/workshop; "massai in tooka" and anything else → refused.
The riddle that guards the workshop now says "the name of this place, said in two words".

### Two words per person (owner, this batch)
- Identity word: how the mind knows who someone is. "it is I" → "the creator? welcome back. have you
  mastered it yet?" → the nose answer (variations accepted) → creator standing.
- Workshop word: a second gate. Even once the mind knows the creator, asking for the workshop asks for
  the room's own word. The owner has not chosen theirs yet, so live behaviour is "not-set → set one at /key".
- /key: add a creator with both words; set or change each creator's workshop word.
- /security: each creator may change their own name and both words (creator cookie required).
- Verified live: creator identity → owner + signed creator cookie; workshop gate → "not-set" for the
  Creator; dummy "Buddy" with both words → wrong refused, right accepted; dummy removed afterwards.
- Fixed on the way: a double writeHead that turned every unlock into a 502.

### For the buddy (next)
He creates an account; the operator adds him as a creator at /key with his identity and workshop words.
Open question: should he get his own "it is I"-style trigger line, or simply be recognised by name?

### Collaboration (owner, this batch) — built and proven
"I would love our work to be sharable… work the same project from two devices possibly at the same time."

What exists now, server-side:
- A project carries a **revision**. A save may send `rev` and `base` (the files it was based on).
- If another device saved in the meantime, the server **merges** instead of overwriting:
  files only one side changed are kept from that side; a file both changed is merged line by line,
  and the response says which files were `mine`, `theirs`, or `shared`.
- Any signed **owner or creator cookie is one shared workshop**, so two devices — and two people —
  own the same projects (`callerOf` in one-turn).
- **Presence**: `POST /api/projects/presence?id=…` with `{device, name}`; `GET` returns who is in the
  project in the last 45 s. In memory on purpose.

Proven live (2026-11-28, deploy `3577c10` + direct column fix):
- different files: A changed `index.html`, B changed `style.css` from the same base →
  both edits survived; merge reported `mine: [style.css], theirs: [index.html]`.
- same file: both appended a line to `index.html` → both lines survived,
  merge reported `shared: [index.html]`.
- presence: two devices registered, both returned by the GET.
- test projects deleted afterwards.

Still to do for the full experience:
1. the workshop UI must send `base` + `rev` on save and show the merge result ("Buddy changed X");
2. the mind should be able to say who else is in the room (presence is served, not yet spoken);
3. true real-time typing (CRDT) is not built — this is conflict-free saving, not live co-typing.
