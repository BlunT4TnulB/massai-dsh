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

### Front-door memory (owner, this batch) — fixed and verified
The complaint: "the bot does not remember previous context in the current chat instance."
Found three real causes:
1. the page kept only **6 messages** (3 exchanges) and sent `slice(-6)`;
2. the server **ignored history for strangers entirely** (`if (!stranger && …)`);
3. nothing persisted across a reload, and there was no way to clear it.

Now:
- **Twelve exchanges (24 messages)** is the working memory — chosen because it is the largest
  size that keeps a normal conversation coherent while staying cheap inside the free models'
  windows; trimmed further to a **7000-character budget**, newest kept first.
- It applies to **everyone**, guest or signed in. Nothing is stored server-side.
- The thread lives in `sessionStorage`: **closing the tab forgets it**, and it **expires after
  30 minutes** of quiet.
- When the thirteenth exchange pushes the oldest out, the page says so:
  "the earliest exchanges have scrolled out of my memory — i keep the last twelve."
- **Start over** clears the memory and the storage immediately.

Verified live (`9060359`):
- "remember this: my favourite colour is green" → "what is my favourite colour?" → "green" ✓
- reload → the exchange returns, hint "we were talking. carry on." ✓
- Start over → 0 turns, storage null ✓
- note: a stranger's second question within 20 s is refused by the **pace limit**, not memory.

### Still to wire (the random question system)
`massai_challenges` storage exists (creator, question, answer) and is settable per creator at /key
and per person at /security — but the workshop door still asks the fixed word, not a random drawn
challenge. Wiring it: draw a random question on "open the workshop", verify the answer server-side,
fall back to the workshop word when no challenges exist.

### Named conversations, carried into the builder (owner, this batch) — built and verified
- **Save this** at `/ask`: prompts for a name, stores the turns server-side (`massai_contexts`),
  and prints a link: *"kept as <name> (N turns). take it to the builder →"*.
- Ownership: operator marker → operator-wide; signed creator → `creator:<name>`; everyone else →
  a `massai_device` cookie minted on first save, so a guest's saved conversation is found again
  in that browser.
- `GET /api/mind/context` lists them; `GET /api/mind/context?id=` returns one.
- **Carry to the builder**: `/expand?ctx=<id>` fetches the conversation, says
  *"carrying your conversation: <name> (N turns)"*, and fills the brief with the turns
  (`asked: … / answered: …`), editable, then starts the expander.
Verified live (`cf5a6b1`): saved "garden page" from the ask page → link → builder brief filled with
"Carried over from a conversation (carry probe): asked: … answered: …", no console errors.
Working memory (30-minute, tab-scoped) is separate from saved conversations (kept until deleted).

## Full-auto pass (owner: "continue all previous queues and steers") — 2026-11-29

### Shipped and verified this pass
1. **The dice is wired.** A creator's written questions are drawn at random at the workshop door.
   - `GET /api/mind/challenges` hands over questions only (never answers) for a signed creator.
   - `POST /api/owner/challenge` verifies the answer server-side (exact, variant, or loose match).
   - The mind asks the drawn question instead of the fixed workshop word; the word is the fallback
     when no questions exist.
   - `/key` can now add and drop questions per creator.
   - Verified live (`358c2de`): two questions written ("is it that time?" / "what is the dog's name?"),
     correct answer `{"ok":true}`, wrong answer refused, and the door asked
     *"what is the dog's name?"* in the mind.
2. **Wake word, with an off switch.** Panel → "listen for massai".
   - One word opens it, whatever follows is the command, `yes?` then a six-second follow-up window,
     silence stops it, `stop listening` stops it, and the switch remembers across loads.
   - Verified the copy and code are live (`e86c491`); a real microphone test needs a person.

### Measured this pass (the current best, for the record)
| bone | cost per answer | latency (basil / banana / six-letter colour) |
|---|---|---|
| groq | $0 | 0.97 s · 0.85 s · 0.89 s |
| gemini | $0 | 5.1 s · 4.4 s · 8.6 s |
| deepseek | $0.00009–0.00010 | 2.0 s · 1.6 s · 1.3 s |

Everyday answers are free and sub-second on groq; deepseek costs a tenth of a cent and is not faster.

### Still open (honest list)
| item | state | what it needs |
|---|---|---|
| collaboration in the workshop UI | server ready, no caller | a save button that sends `base` + `rev` and shows the merge |
| app-side "mind works" | not built | composer hides, work appears, it speaks, composer returns |
| search provider (living web) | not built | a free Brave/Tavily key; slot is documented |
| guest memory across devices | blocked | the 12 GB box |
| buddy's entrance line | decision | his own "it is I", or just his name |
| creator tag spelling | decision | `BlunTnTnulB` as typed, or `BlunT4TnulB` |
| "id notification" | unclear | one sentence from the owner |
| two-word pass level (A/B/C) | decision | guest-workshop vs operator |
| per-project attribution UI | built in API/card | a save path that sends the person |

## Fail-point pass (owner: "tweak fail points") — verified live, deploy `0cb6f40`

Five real holes found by re-reading my own recent code, and closed:

1. **A three-letter recovery word would open the door to anyone.** Setting `no` as recovery/claim
   was accepted; now refused with "at least four letters" (verified 400 for both), and matching
   ignores anything shorter than four.
2. **A drawn question could be brute-forced.** Wrong answers to `/api/owner/challenge` now count
   toward the lock; after five, the door refuses even the right answer until the recovery word.
   Verified: 5 wrong → `{"locked":true}`, correct answer refused while locked, `vanscoy` releases.
3. **Casual conversation could lock the creator out.** Every bare word was a word attempt, so
   *hello*, *thanks*, *nice* counted toward the five-failure lock. A ~90-word stoplist and a
   four-letter floor now keep conversation out of the door's arithmetic. Verified the stoplist is
   served, and that a real claim word still works.
4. **The wake word opened the microphone on page load**, without a gesture — browsers block that.
   It now starts on the first touch or key of the visit.
5. **Clearing a key left an empty string behind.** `/keys` now removes the entry properly and
   restores the placeholder.

Also re-checked after all changes: creator identity, claim word, recovery word, drawn question,
and the lock all still work (verified in sequence).

### Remaining fail points that need the owner
- the workshop save path in the UI does not send `base`+`rev` (server merge ready, no caller)
- app-side "mind works" (composer hides → work appears → it speaks) not built
- living web (search key), guest memory (12 GB), buddy's entrance line, creator tag spelling,
  two-word pass level A/B/C, "id notification" wording

## The account gap (owner: "he bought his own api tokens — how does he get access that knows it's him") — fixed, deploy `61a2557`

Before: `/keys` only stored a provider key in the **browser's localStorage**. On another device the mind
had no idea who he was, and there was no signed-up-user standing at all between guest and creator.

Now there are four standings:

| standing | how | what they get |
|---|---|---|
| guest | door one, or just asking | free tiers, 8/day (60 with the guest door) |
| signed-up account | `/keys` → create an account with a name + secret word + own provider key | the mind calls them by name on any device, their own key answers their questions, usage under their account, 60/day |
| creator | "it is I" + nose riddle, or their phrase | the workshop |
| operator | the creator marker | everything |

- Account key is stored **encrypted at rest** (AES-256-GCM, key derived from the deployment secret);
  it is never shown back, not even to the operator.
- `dsh_member` is a signed name cookie (30 days), so signing in once keeps them known.
- Verified live: signup → `{"signedIn":true,"provider":"deepseek","hasKey":true}`;
  `/api/mind/who` → `{"label":"the master of the blind bean","member":"...","hasKey":true}`;
  an ask with `backbone: deepseek` returned `{"reason":"provider"}` because it really used his
  (deliberately bogus) key; sign-in with wrong word 401, right word 303 from a fresh cookie jar.
- Test account deleted afterwards so the name is free for him.

### How he gets in, in plain words
1. massai-itu.ca/keys → "Create an account": his name, a secret word (6+), provider DeepSeek, paste his key.
2. On any device: /keys → sign in with the same name and word.
3. The mind then calls him by that name and bills answers to his own key. The creator workshop stays the
   separate ceremony it was.

## Essentials: signup now ends in a Massai that knows him (deploy `2f2efa5`)

The page he used (`/keys`) is still the sign-up and sign-in door, but signup no longer dumps him back
into settings. The journey is:

```
massai-itu.ca/keys        name · secret word · provider · their own API key
        ↓  (303)
/onboarding "Essentials" what the mind calls them · its voice (0 plain — 1 oracle) ·
                          one secret question and its answer
        ↓  "Enter Massai →"  (303 /mind)
/mind                     greets them by nickname, answers on their own key, remembers the question
```

Verified live:
- `{"view":"signed","label":"mango","member":"bean keeper two","hasKey":true}`
- `{"questions":["is it that time?"]}` from the member cookie
- `{"nickname":"mango","provider":"deepseek","hasKey":true,"tone":0.9}` kept on the account
- creator workshop unchanged: still asks its drawn question, answer accepted
- test accounts and their questions deleted afterwards

The account's key is encrypted at rest; the nickname and voice are what makes the front page feel like
*his* Massai. `/keys` still signs him in on any device; `/security` is where he edits his own words later.

## The missing link: after the key, a page of *his own* (deploy `ae6af43`)

The owner: "that error page after putting in his API should have been the personalization of his
private account page… pre-generated and answerable form style… with options… user id so Massai
recognises at sign in when they don't say guest."

Built:
- `/keys` signup now lands on **`/onboarding` — "Make it yours"**, a form of pre-generated questions,
  each with options plus a custom field:
  * what it calls you: account name · buddy · mastermind · the regular · mango · or type your own
  * how it sounds: plain · balanced · oracle
  * how much it says: one line · a short answer · both barrels
  * what you are here for: everyday questions · building things · both
  * where a sign-in opens: the mind · the ask box
  * one secret question and its answer (more later at `/security`)
- The page shows the **account id** (`m-xxxxxxxx`), and it is returned by `/api/mind/who`
  (`memberId`) so the mind recognises them by both name and id.
- Sign-in now goes **straight into their chosen landing** (`/ask` or `/mind`), not back to settings.
- **No more JSON error pages**: a bad signup/sign-in is a 303 back to `/keys` with one plain sentence
  at the top of the page (`?error=…`).
- The account's voice and answer length are stored and used as defaults for their questions.

Verified live:
- short word → 303 `/keys?error=a secret word of at least six characters, please`
- signup → `/onboarding`, page shows `account id is m-ca27c708` and every option
- profile (custom name, oracle, deep, ask landing, a question) → 303 `/ask`
- `{"nickname":"Vanscoy's keeper","tone":0.95}`, `{"label":"Vanscoy's keeper","memberId":"m-ca27c708"}`
- questions: `["what is the bean?"]`; sign-in → 303 `/ask`; test account and question deleted after.

## Every corner by voice (owner: "at any point the guest should be able to tell Massai to bring forward the page they need") — deploy `ba2de9f`

The mind, the ask box, and the assistant surface now all understand page names.

Mind vocabulary (verified: `/keys`, `/keys`, `/install`, `/map`, `/guide`):
- sign me up · create an account · new account → `/keys`
- add my own api · bring my own key · my deepseek key → `/keys`
- sign in · log in · my account → `/keys` (the account door that works, not the old Clerk page)
- personalise · essentials · make it mine → `/onboarding`
- security · my secret · my words · my questions → `/security`
- install · get the app · replace my assistant → `/install`
- providers · what models → `/providers` · rates · prices → `/rates`
- the guide · how do i use → `/guide` · local models · offline → `/local`
- the map · show me everything → `/map` · feedback · leave a note → `/feedback`
- the shelf · starters → `/starters` · the ask box → `/ask` · the mind · home → `/mind`
- plus everything that was already there: workshop, projects, log, limits, expand, riddle, claim/recovery
  words, wake word, sleep, deeper/out/back/where, "call me X"

Also added: **"what can i say"** speaks the list of doors.
The ask box and assistant surface carry their own smaller map, so the same phrase works there too
(verified: ask "sign me up" → `/keys`, "add my own api" → `/keys`, "the map" → `/map`;
assist "install the app" → `/install`, "the guide" → `/guide`).

## The signup ceremony (owner: "get grilled with a variety of secret questions… three categories") — deploy `19e95bc`

Signup is now a ceremony, not a form. After name + word + key, `/onboarding` asks:

1. **Standing** — what the mind should consider you: guest · the regular · a member · the mastermind · or your own word
2. **Personalisation** — what it calls you, its voice (plain/balanced/oracle), answer length, purpose, landing page
3. **Identity phrase** — "the thing only you would say" (e.g. *is it that time?*)
4. **Claim words** — said mid-conversation to prove it is you (*chipmunk, the bean*)
5. **Recovery words** — the way back in if the sign-in word is forgotten (*vanscoy, mrs waldon's dog*)
6. **Secret questions** — up to three question/answer pairs, drawn at random when proof is wanted

Recovery became real: `/keys` has **"Forgot your word?"** — name + one recovery word + a new word.
A wrong word is refused; the right one sets the new word and signs in.

Verified live:
- signup → ceremony 303; questions drawn: `["what is the dog's name?","is it that time?","which road?"]`
- wrong recovery → `that recovery word does not match that account`
- `vanscoy` → `your word is set`; signing in with the new word → 303 `/mind`
- test account and its three questions deleted afterwards

Categories the owner named, now all three in the account:
**claim words** · **recovery words** · **name and standing** (plus identity phrase and secret questions).

### Standing is not a signup field (owner's correction) — deploy `95a32ee`
Removed the "Your standing" section from the ceremony. Standing is decided by **the mind's first check**,
not by a form:
- stranger → the check asks *"who is there?"* (or "another new guest?")
- guest door → greeted as a guest
- member (account cookie) → *"the member returns. <their name>."*
- creator → greeted by name, the workshop behind the drawn question
- operator → the creator's own greeting

Verified live: signup/onboarding has no standing field but still asks identity phrase, claim words,
recovery words and up to three secret questions; a true guest's first check says *"who is there?"*;
a signed-in member's first check says *"the member returns."*

## The top hat's spin, evaluated and ported (deploy `e64e93e`)

The buddy pointed at the workshop repo (`BlunT4TnulB/Crowbar-Workbench`, private): the top hat's 3D viewer
in `artifacts/leather-vest-studio/src/components/hat-3d.tsx`.

**What the hat does better**
- `spin.rotation.x/y` are driven straight from the drag with **no clamp** — the hat tumbles over its own
  poles and comes up the far side. The mind clamped `pitch` to ±1.5 rad, so rotation **stopped dead**
  at the top and bottom. That was the fault.
- A **flick is the average of the last six pointer moves**, not the last pixel; released with
  `FLICK_FRICTION = 0.975` per frame and a `0.0004` threshold, then the ambient spin resumes.
  The mind used only the final move delta, so one jittery frame could fling the sphere or kill a flick.
- `paused → momentum = 0` is a full brake.

**What was ported into the mind**
- `wrapSpin(angle)` replaces every pitch clamp: the view passes over the poles and continues.
- `dragSamples` (last six deltas) averaged on release into `velYaw`/`velPitch`.
- A slow righting after nine seconds of quiet (never while handled), so free tumbling cannot leave the
  body stuck upside down.
- Kept the mind's own advantages the hat does not have: a roll axis, two-finger pinch depth and pan,
  the octave zoom, and the drift/ambient spin.

**Verified live**: the page carries `wrapSpin` and `dragSamples`; dragging far past the old pole limit
changes the frame, a flick keeps turning across two frames 900 ms apart, and there are no page errors.

## Build-readiness audit for the buddy (deploy `fefcaed`)

### Fixed this pass
1. **The workshop entrance was broken.** A proven creator with no app session got `/mind` from `/`, and the
   mind's "the workshop opens" pointed at `/access` (a sign-in page). Added **`/api/enter`**: it turns a
   proven creator/operator cookie into a real browser session for the shared identity `creator` and
   redirects to the app. Verified: creator identity → `/api/enter` → 200 app HTML (43 KB) + session cookie;
   anonymous → 303 `/keys` with "the workshop needs a creator word first".
2. **A signed-up member asking for the workshop** was sent through the dice to a door that would bounce
   them. Now they are told plainly: *"the workshop is the creators' room. ask the operator to add you at
   /key — meanwhile every question you ask runs on your own key."* Verified with a real member cookie:
   greeting "the member returns", workshop answer the honest sentence.

### Fail points that remain, in the order he will meet them
| # | where | what happens | severity | owner action or build needed |
|---|---|---|---|---|
| 1 | creator access | he is not a creator yet; the workshop is closed until added | **blocker** | owner: `/key` → add creator with name + phrase (+ optional workshop word, recovery, claim) |
| 2 | build cost | workshop turns spend the **operator's** DeepSeek budget ($5/mo), not his own key | high | his key only powers mind questions today; per-user agent credentials are not built, or grant credit |
| 3 | saving work | the workshop has **no save-to-shelf button**; work lives in the session, not in `/projects` | high | build: send the session's files through `/api/projects/save` with `base`+`rev` |
| 4 | collaboration | merge/presence are proven server-side but **no UI sends base+rev** | medium | build: the save button above also does the merge display |
| 5 | phone building | the workshop app is desktop-shaped; the phone is the mind/voice surface | medium | decide: build on desktop, talk on phone |
| 6 | provider errors | a bad/empty provider key says "something in me did not answer" | low | copy: point at `/keys` and the provider's billing |
| 7 | guest build | guests cannot build (guest sessions deliberately frozen) | by design | none — a signed-up account is the way |
| 8 | budget ceiling | $5/mo shared; heavy months stop the workshop with the /limits message | by design | raise cap or grant credit |

### Suggested next build order
1. save-to-shelf in the workshop (with `base`+`rev`, which also lights up collaboration)
2. per-user provider key for workshop turns
3. presence/merge surfacing in the workshop UI
4. provider-error copy

## Signing in by voice — the front door completes it (deploy `ea93b70`)

The mind no longer only points at pages: it can carry a sign-in.

- The door asks who is there; answering with a name (**"I am door tester"**, "it's X", or just X while
  the mind is still asking) looks the name up (`/api/account/lookup`) and answers
  **"a member, then. say your secret word."**
- The next sentence is the word; on success it posts `/api/account/signin`, the browser gets the member
  cookie, and the mind says **"welcome back, <name>."** Three wrong tries in a row and it offers
  sign-up or an operator reset.
- A creator's own names may be introduced: **"I am Blunt"** → *"the creator? welcome back. say your
  word."* → the nose answer → **"the Creator. the workshop is yours."**
- **"can I sign up" · "join the mind" · "create an account"** → the mind says *"the account door. your
  name, a word, and your own key if you have one."* and opens `/keys`.
- A name is only treated as a name when it introduces itself, or while the door is asking and the phrase
  is short and name-shaped — so ordinary conversation is not mistaken for a username.

Verified live: greeting "who is there?" → "I am door tester two" → "a member, then. say your secret word."
→ "doorword2" → "welcome back, door tester two." with `/api/mind/who` label updated; and "I am Blunt" →
creator challenge → nose answer → "the Creator. the workshop is yours."

### Incident, honestly
An insertion into `flower-page.ts` duplicated the file's tail (two definitions of `flowerPageHtml`), which
the typecheck caught. Restored from `fefcaed` and re-applied once; verified exactly one definition before
deploying. The broken build never reached the live site.

## The app wears the crest (deploy `aca6d9e`)

The APK's launcher icon was Android's default because the project had no mipmaps. Fixed by generating the
whole icon set from the PWA art itself (`assets/icons/massai-512.png`, the gold ring + flower of life):

- legacy launcher PNGs at mdpi 48, hdpi 72, xhdpi 96, xxhdpi 144, xxxhdpi 192
- adaptive icon `mipmap-anydpi-v26/ic_launcher.xml` with the crest as foreground at 62 % of the 108dp
  safe canvas (so no launcher mask can clip the ring) on a `#050505` background
- manifest now sets `android:icon` and `android:roundIcon`

Built by the Android CI job and served: `/install.apk` is the crest build, 314,858 bytes,
sha256 `0b7a3a5d…`, verified to contain the five launcher PNGs and the adaptive icon.

**Update rule, now on `/install` and in INSTALL.md**: every CI build is signed separately, so an in-place
update fails with "App not installed". Uninstall the old Massai first — the account, projects and
conversations live on the site, not in the app, so nothing is lost. The launcher may cache the old icon;
a restart of the phone refreshes it.

## The logo that drifted to the middle (deploy `b60ffd8`)

One CSS rule was doing two jobs:

```
.deep .overlay, .deep .hint, .deep .shapes, .deep .sim-ui, .deep .counter,
.deep .settled, .deep .sim, .deep .askbar { position: fixed; left: 50%; transform: translateX(-50%); … }
```

`.deep` is the far-zoomed state the ask bar lives in. The rule centred the *bottom* row properly, but it
also grabbed `.overlay` — the whole top header — so the crest and MASSAI were dragged to the horizontal
centre (and near the bottom). Fixed by removing `.overlay` (and the unused `.shapes`) from that rule; the
header keeps its own corners.

Verified live with a browser: brand rect **x 20, y 18** both before and after forcing the deep state; the
ask bar sits centred at the bottom; screenshot shows the crest top-left and the bar at the bottom.

## Other familiar names, and the art of not knowing one (deploys `dd8a00f` … `c02c066`)

The mind now answers to a few familiar names, and admits to them when asked:
- said alone: **massa · mass · massi · massy** → *"that is me. massai — but i like that you shortened it."*
- asked *"what other names do you have?"* → a rotation of five lines, e.g.
  *"massai. some call me the mind; my grandmothers called it the flower."*
  *"the mind, the flower, and massai. pick whichever is easiest in your mouth."*

And when someone answers the door with a name it does not know, it no longer repeats one sentence.
Seven different refusals rotate, each one still showing the way in:

```
"that name does not land. no matter — a guest is welcome, or say \"sign me up\"."
"i have not met that one yet. tell me again, or open the account door with \"sign me up\"."
"no one by that name in my memory. a guest, then? or shall i open the door for a new account?"
"that does not ring. try the name once more, or say \"join the mind\"."
"not familiar. i keep everyone i have met, and that name is not among them — yet."
"hmm. i do not know it. you may still ask me anything as a guest."
"a new name, then. say it again if i misheard, or say \"sign me up\"."
```

Ordering rules learned the hard way: guest answers ("a guest", "yes", "just looking") and the mind's own
short names are never treated as a stranger's name, and the mind's short names are never word attempts.

Verified live: "massa" → "that is me…"; "what other names do you have" → an alias line;
"I am nobody at all" → a refusal line; "a guest" → "the door opens. come in."

## Immersive on launch (deploy `dfdcd63`)

The activity was fullscreen-themed but Android still drew the status bar and the gesture/home bar. Added a
real immersive setup: on API 30+ `setDecorFitsSystemWindows(false)` plus `WindowInsetsController.hide(status
and navigation bars)` with `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`; on older APIs the legacy
`IMMERSIVE_STICKY | HIDE_NAVIGATION | FULLSCREEN | LAYOUT_*` flags. `onWindowFocusChanged` re-applies it, so
the bars stay away after the keyboard or a permission dialog. `FLAG_KEEP_SCREEN_ON` added as well.

Built by CI and served: `/install.apk` 315,298 bytes, verified to contain `goImmersive`,
`setDecorFitsSystemWindows` and `setSystemBarsBehavior`; `/install` and INSTALL.md now say it opens immersive.

## Goal round 4 — measured improvement: authored answers, and an instrument (deploys `d174d06`, `f4c219d`)

Identity questions used to be a provider call plus a Wikipedia lookup. They are now authored answers,
returned before any provider or lookup:

```
"what is your name?" / "who are you?"     → "My name is Massai."
"where are we?" / "where is this?"        → "We are inside the Mind on Massai — a sphere made of finished work."
"what is the mind?"                        → the sphere answer, with the vastness joke
"who created/made/built you|Massai?"       → "I was created by BlunTnTnulB."
```

Measured on the deployment (owner path, wall-clock includes network RTT from the test box):

| path | via | cost | wall |
|---|---|---|---|
| identity (4 phrasings) | `known` | **$0** | 534–627 ms |
| general question, fresh | `groq` | $0 | 764 ms |
| same question again | `cache` | $0 | 817 ms |
| identity, with a **broken personal key** attached | `known` | **$0** | 542 ms |

Server-side the known path is **p50 0–1 ms** (the instrument's own measure); the wall-clock is dominated by
the ~500 ms round trip to Render from the test location, so the visible saving is small. The real gains:
**one provider call and one lookup saved per identity question**, deterministic wording, and **identity
still answers when every provider is rate-limited, down, or the person's own key is broken.**

Instrument: `GET /api/mind/stats` (owner only) returns answers, known, cacheHits, byVia, costUsd, cacheSize,
p50/p95, since. It is in memory and resets on deploy — an instrument, not a ledger.

### Honest diminishing returns
Micro-routing is now exhausted: groq is already free, sub-second, and first in the chain, so further routing
tweaks cannot measurably beat it. The remaining real gains are the three builds from the audit:
1. save-to-shelf in the workshop (also lights up collaboration)
2. per-user provider key for workshop turns
3. presence/merge surfaced in the workshop UI

## Goal round 5 — attachments, cache correctness, honest rate (deploy `2a03d5a`)

### Shipped
1. **Attachments on the front door.** `/ask` now has "Attach a text file" (txt/md/json/csv/log, read
   client-side, capped at 8000 characters). The file rides as `context` on the next question only, and the
   page confirms *"attached: pantry.txt (77 characters). ask about it."*
2. **The cache is keyed by the attachment.** Same question over a different file is a different question:
   the cache key now includes an HMAC of the context, so two files can never cross-answer.
   Context budget raised 300 → 2000 characters.
3. **Off-peak honesty.** DeepSeek cost now reports the rate window (`rate: peak | off-peak`) and applies
   half price in the 16:30–00:30 UTC window, instead of pretending the clock does not matter.

### Measured
| test | result |
|---|---|
| file A (`garden.txt`) → "what is this file about?" | via groq, **$0**, 993 ms, gardening summary |
| file B (`ledger.txt`) → same question | via groq, **$0**, 756 ms, ledger summary — **different answer** |
| file A again | via **cache** — correct entry, not B's |
| UI upload of `pantry.txt` | hint "attached: pantry.txt (77 characters)"; answer listed flour, rice, lentils, olive oil |
| DeepSeek cost report | `rate: peak`, cost 9.5e-05 |

### Incidents, honestly
- A `\n` inside the page template literal emitted a real newline into the page script: two SyntaxErrors.
  Fixed by doubling the escape; verified no page errors afterwards.
- This round's testing used an older Puppeteer API (`setInputFiles`) — switched to `element.uploadFile`.

### Diminishing returns / next
Micro-cache and micro-routing are exhausted (groq free and sub-second; cache key correctness was the last
real defect there). Remaining orders of magnitude are in: save-to-shelf (needs mapping a session's
workspace to `/api/projects/save`), per-user provider key for workshop turns, presence/merge UI.

## Goal round 6 — free answers made actually free (deploys `99539bb`, `2e63589`)

Two taxes were being paid on answers that cost nothing:

1. **The pace guard ran before the cache.** A repeated question within the pace window (3.5 s owner,
   8 s signed, 20 s stranger) was refused — even though the answer was already in memory. Now authored
   answers and cache hits are served *before* the pace guard; the guard only meters requests that will
   actually reach a provider.
2. **Every request ran the Wikipedia lookup before the cache check.** Cache hits were paying for a lookup
   they did not need. The lookup now happens only for requests that reach a provider.

The instrument gained `refLookups` and `refSkipped`, and the counters are honest about intent: a cache hit
with `lookup:false` counts no skip; one where a lookup *would* have run counts one.

### Measured
| request | before | after |
|---|---|---|
| same question, 0.2 s after the first | refused: *"a second between thoughts, please."* | **cache**, ok, ~600–860 ms |
| identity question immediately after another | refused by pace | **known**, ok, ~880 ms |
| lookup on a cache hit | one Wikipedia call | none (`refSkipped` increments) |
| counters after 1 fresh + 2 cache (one lookup:false) | — | `refLookups 1`, `refSkipped 1`, `cacheHits 2` |

### Diminishing returns
This closes the last structural waste in the ask path: free answers no longer pay network or pace. What
remains cannot be won by reordering — it is the three builds: save-to-shelf, per-user build key, presence UI.

### Round 6 continued — the real cold-start cost, and keep-warm (deploy `2e63589` + workflow)
Measured: a sleeping free instance took **44.9 s** to answer `/mind` on the first request after a quiet
period. That is the largest single UX cost in the product — bigger than any answer path.

Added `.github/workflows/keepalive.yml`: every ten minutes it hits `/healthz` and `/mind`. Render's free tier
sleeps after 15 minutes idle; ten-minute traffic keeps it awake. 744 of the 750 free monthly hours cover one
always-warm instance. Verified the workflow is registered and its manual dispatch succeeded.

Measurement caveat, checked rather than assumed: when warm, `HEAD /mind` TTFB is 0.30–1.72 s, but a full
`GET` of the 200 KB page sometimes took 17–120 s **from this sandbox's network path** (curl sends no
Accept-Encoding, so no compression); `/ask` (17 KB) stayed under 2.5 s. The server is not the slow part —
the body download through this environment is. Browsers get compressed transfer from Cloudflare.

## Goal round 7 — capability measured, and a real failure path fixed (deploys `456f7bb`, `dc73243`)

### The measurement, before changes
Ten everyday questions (facts, arithmetic, advice, identity), owner path:
**10/10 correct, total cost $0, median 2,172 ms.** Citations mostly apt, but two were directories rather
than answers (*"List of gravitationally rounded objects of the Solar System"* for a size question).

A follow-up A/B on whether the Wikipedia lookup earns its latency:
| | correct | sources | median |
|---|---|---|---|
| lookup ON | **5/5** | 3/5 | 1,552 ms |
| lookup OFF | 4/5 | 0/5 | 1,966 ms |

The lookup **improves accuracy and does not cost latency**, so it stays. (Skipping it would have been the
wrong optimisation; the data stopped me.)

### A real failure path, found by the eval going wrong
Mid-measurement, three questions took ~20 s and returned nothing: the free tiers had hit their rate limits,
so groq 429'd, gemini was unavailable, and the request sat on a 20-second paid timeout before an empty
answer. Fixes shipped:
- the paid fallback ceiling is **12 s**, not 20;
- the failure now says so: *"the free tiers are busy and the slow line did not answer. ask me again in a
  moment — or bring your own key at /keys so your questions never queue."*;
- failures are counted in the instrument (`failures`), where before they were invisible.

### Citation tightening
`List of …` pages are no longer cited unless the person asked for a list. Re-measured on fresh questions:
**3/3 correct, 2 apt sources, 0 list-of citations, 1.0–1.3 s, p50 538 ms, failures 0.**

### Diminishing returns
The ask path is now measured from end to end: accuracy 10/10, cost $0, latency dominated by network and the
one lookup that *earns its keep*, citations filtered, failure path bounded and explained. Next remaining
gains are not in the ask path: save-to-shelf, per-user build key, presence UI.

## Assistant 2.0 — crash fixed, offline mind, notes, app opening (APK `ac0a5894`, deploy `667e90d`)

### The crash on the Armor 22
`SpeechRecognizer.createSpeechRecognizer(this)` returns **null** on phones without Google's speech service,
and the next line called `setRecognitionListener` on it — a NullPointerException at launch. Pixel has the
service; the rugged build does not. Fixes:
- recognition is only created when `SpeechRecognizer.isRecognitionAvailable(this)`;
- with no native ears, it falls back to the page's own microphone/box;
- TTS is null-guarded; the whole launch is wrapped so a missing native piece cannot kill the app;
- `onDestroy`, `listen`, `speak` and the bridge all tolerate absent services.

### Offline
- CI now downloads the live `/mind` (201,969 bytes) into APK assets before building;
- if the phone is offline at launch, or the page fails to load, the app loads the bundled mind with
  `loadDataWithBaseURL` — the visualiser turns with no connection, notes stay on the device;
- when a question cannot reach the line, the mind says so instead of "the line went quiet".

### Notes and app reach
- `note milk`, `read my notes`, `clear my notes` — in the mind (verified: noted → read → cleared → empty)
  and in the assistant page, stored on the phone;
- `open spotify`, `open the camera`, `open maps`, `open youtube` — through a native bridge with a package
  map; unknown names say they cannot be found; URLs open in the browser.

### Honest limits
- Offline **answers** still need the line: a 391 KB app cannot carry a language model;
- filling inventory *inside* the Nest app needs an Android AccessibilityService — a real but larger build
  (user-enabled, privacy-weighty);
- APK grew 315 → 391 KB: the icons, the adaptive icon, the bundled mind and the hardening classes.

Served `/install.apk` verified identical to the built APK; versionCode 2, versionName 2.0.

## Offline to the maximum (APK `424b592f`, deploy `d993af1`)
Bundled in the app (212,674-byte mind) — a local brain that needs no line:
- notes (write/read/clear) · time and date · arithmetic (safe evaluator, no eval) · unit conversions
  (C/F, km/mi, kg/lb, m/ft, L/gal, cups/ml) · coin · die · random number · riddles · the battery ·
  opening other apps · "what can you do offline"
- reminders: *"remind me to call the vet in 20 minutes"* → AlarmManager on the phone's own clock, fires
  with the app closed and no network; POST_NOTIFICATIONS requested; ReminderReceiver declared
- when a question truly needs the world and the line is out: *"i am offline, and that one needs the line."*
Verified in a browser with the network switched off: time, `12 times 12` → 144, `20 c` → 68 fahrenheit,
coin, note/read notes, "what can you do offline", random number — all local, no errors.
Served `/install.apk` verified identical to the built APK (396,340 bytes, sha256 `424b592f…`).
Honest limit: no language model offline (396 KB), and filling another app's fields still needs an
AccessibilityService — the next real build.

## Offline to the phone's edges (APK `8f09ce21`, deploy `8e1b075`)

Added while the line is out — and while it is in, since these are instant and local:
- **media**: skip · previous · pause · play · volume up/down · mute (AudioManager transport keys)
- **missed calls**: reads the call log (READ_CALL_LOG, asked only when first used)
- **recent texts**: reads the inbox (READ_SMS, same rule) — sender, how long ago, first 120 chars
- **alarm**: opens the system alarm screen preset for the time asked
- **torch** on/off (camera torch API, no camera permission)
- **settings panels**: wifi · bluetooth · battery · notifications · this app
- **wake word while the app is in front**: native `SpeechRecognizer` loop restarts after every attempt,
  `EXTRA_PREFER_OFFLINE` when there is no line, and "massai, skip" drops the name and acts on the rest.
  Ears are on only while the Activity is resumed — never in the background.
- **"like this song"** is answered honestly: it can skip, pause and change volume, but pressing *like*
  inside another app needs the AccessibilityService that is not built yet.

Verified: served `/install.apk` byte-identical to the build (401,708 bytes, sha256 `8f09ce21…`), with
`missedCalls`, `recentMessages`, `setAlarm`, `torch`, `media`, `restartEars` in the dex and the device verbs
inside the bundled 217,767-byte page. Browser-with-network-off test: every device verb degrades with an
honest sentence and **no page errors** (two syntax incidents — a stray quote in a regex and a block placed
outside its function — were found by that test and fixed).

Remaining honest limits: reading notifications (NotificationListenerService) and filling fields inside other
apps (AccessibilityService) are the next two permission-heavy builds.


## Goal round 8 — the inventory bridge is spoken and queued (deploy `97cef92`)

Wired the mind to linked apps:
- `/api/apps` (owner: list/link/unlink), `/api/apps/known` (names only), `/api/apps/invoke`
  (owner or creator; https-only; refuses private addresses), demo app at `/massai/inventory`
  and `/api/inventory/mock` answered **in-process**.
- Voice grammar: `add N <item> to <app>` · `remove N <item> from <app>` · "linked apps".
- Offline queue in `localStorage` (`massai_ops`), flushed on the `online` event, one at a time,
  stopping at the first failure and saying so.

Measured end to end (headless browser, owner cookie, mock linked as `mock`):
| step | answer | state |
|---|---|---|
| "linked apps" | i can reach: mock. | — |
| "add 5 bolts to mock" | added 5 bolts to mock, stock 10. | stock +5 |
| "remove 2 bolts from mock" | removed 2 bolts from mock, stock 8. | stock −2 |
| offline "add 4 washers to mock" | queued: add 4 washers to mock… | queue 1 |
| back online | added 4 washers to mock, stock 4 | queue 0, stock +4 |

Two incidents found by the tests, both fixed and redeployed:
1. **`String.raw` escapes** — the page script is a `String.raw` template, so `\s` stayed doubled and the
   grammar silently never matched (every sentence fell through to the model). Correct form: single `\`.
2. **self-fetch 502** — the demo app pointed at our own deployment, and the handler's self-fetch failed;
   the demo is now answered in-process and also lives on the canonical `/massai/inventory` path.

Honest limit: only the HTTP contract and deep links exist. Filling fields *inside* another app's UI
(Nest's screens, Spindle's forms) still needs the AccessibilityService build.

## Goal round 9 — the cache recognises the same question; the instrument is visible (deploy `1cff7a8`)

### Cache-shape normalisation
The same question in different clothes now shares one cache entry. Measured:

| asked | via | wall |
|---|---|---|
| "what is the capital of Portugal" | groq | 854 ms |
| "can you tell me the capital of Portugal please?" | **cache** | 871 ms |

Honest reading: the cache saves provider quota and money, **not wall time** — wall latency is RTT-bound
(~850 ms either way); the server-side saving shows as p50 0 ms on cache hits in `/vitals`.

Normalisation is cache-key-only: the model still sees exactly what the person asked, and the key still
carries style, tone, backbone and the attachment HMAC.

### `/vitals` — the instrument, in front of the operator
Owner-only page (anonymous → 403) showing: build commit · uptime · answers · known · cache hits ·
failures · p50/p95 · lookups made vs skipped · cost to date · cache size · by-path split · provider health
with age · budget spent/cap. Auto-refreshes every 30 s; linked from `/limits`.

### Incidents
- first deploy failed on `askStats.since` (it is `startedAt`) — caught by the typecheck gate, fixed.
- the earlier handler-typing attempt also failed the gate; the demo handler is now plainly typed.

### Diminishing returns
The ask path is now: 10/10 accuracy, $0 on free providers, cache-shape hits, bounded failure path,
honest citations, visible instrumentation. Remaining gains are not in this path — they are the three
builds: local model (analysis given), AccessibilityService reach, NotificationListener reading.

## Assistant 2.2 — what you missed, and calling by name (APK `62d0fbde`, deploy `c3f55e2`)

Added, all offline and on-device:
- **notifications**: `MassaiNotificationListener` (NotificationListenerService) keeps the last 40
  notifications in memory only — no disk, no upload. The mind answers *"what did i miss"* / *"read my
  notifications"* with the newest few. First use opens the system notification-access screen and says so.
- **calling**: *"call mom"* — READ_CONTACTS lookup by saved name, then ACTION_CALL (or ACTION_DIAL if the
  call permission is absent); says the matched name back. Permissions asked only when first used.
- versionName **2.2** / versionCode 4, so the installed build is identifiable.
- APK 396,340 → **406,484 bytes** for both capabilities (the page grew 212,674 → 224,131 raw).
- served `/install.apk?v=2.2` verified byte-identical (sha256 `62d0fbde…`), `no-store`,
  filename `massai-assist-2.2.apk`; page now says "Download Massai 2.2".

Verified: page still parses with no errors; in a browser without the bridge, *"call mom"* and
*"what did i miss"* degrade honestly instead of pretending. In the app they use the bridge.

Honest limits: notification access is a system grant (Settings → Notification access), not a runtime
permission; reading *other* apps' fields (Nest inventory screens) still needs the AccessibilityService build.

## Assistant 2.3 — storage, cache cleaning, Drive, and a real Sign in (APK `455b9d02`, deploy `77483b7`)

- **storage**: the bridge reads StatFs total/free plus Massai's own app and cache sizes; the mind answers
  *"storage"* / *"how much space"* with GB numbers and offers the one clean it is allowed:
  *"clean the cache"* empties **only Massai's own cache** (never a user file, never another app).
  *"open storage settings"* hands the rest to Android.
- **Drive**: `com.google.android.apps.docs` joined the apps it can open — *"open drive"* launches it.
  Real file read/write in Drive needs either Google OAuth (a client ID from the operator's Cloud project)
  or the Storage Access Framework folder picker; documented as the next build, not pretended.
- **Sign in**: `/keys` now leads with **Sign in** (name + word), then Create an account, then Forgot your
  word, with jump links at the top. Verified live: "Returning?" note and Sign in render before Create.
- versionName 2.3 / versionCode 5; served `/install.apk?v=2.3` = 407,836 bytes, sha256 `455b9d02…`,
  `no-store`, filename `massai-assist-2.3.apk`.

### What Massai knows the login as (asked by the operator)
Database truth at the time of asking: `massai_creators` has one row named **the Creator**; `massai_accounts`
is **empty** — so no account name or nickname exists yet. The mind treats the browser holding the owner
marker as the operator and otherwise greets by rotation. An account created at `/keys` would store the name,
the nickname the mind calls them, the word (scrypt) and the sealed key; sign-in matches name + word.

## One door — the entrance is three taps at most (deploy `3b2ad7e`)

The complaint: even the creator was struggling to get in, and sign-in did not stick.

Built a single entrance page `/enter`, and made it so a device never asks twice:
- `/` → `/mind` if any identity cookie is present, otherwise → `/enter`.
- `/assist` (the app's home) → `/enter?next=/assist?assist=1` on a fresh device.
- `/enter` has exactly: **Open Massai** (guest, one tap) · **Sign in** (name + word) ·
  **If you are the creator** (your word) · link to create an account.
- Guest, member and creator cookies now last **a year** (were 30 days); sign-in carries the destination.

Verified live:
| request | result |
|---|---|
| `/` with no cookies | 302 → `/enter` |
| `/assist?assist=1` with no cookies | 302 → `/enter?next=%2Fassist%3Fassist%3D1` |
| `/enter?go=guest` | 303 → `/mind` + `dsh_mind_guest` (Max-Age 31536000) |
| `/` with that guest cookie | 302 → `/mind` (not asked again) |
| `/` with owner cookie | 302 → `/mind`; `/assist` with owner cookie → 200 (no door) |
| `/enter` page | "One door", "Open Massai", Sign in, "If you are the creator" (curl-checked) |
| wrong name/word | 303 → `/keys?error=…` (still honest) |

### What Massai knows the login as
`massai_creators` has one row: **"the Creator"**. `massai_accounts` is **empty**. So she knows you by the
creator record and the cookies on the device — **not** by a Google email, and **not** by the GitHub name
(`BlunT4TnulB` exists only in CI configuration, never in the app's database). A GitHub name or email would
have to be added to the account record (or Google OAuth); nothing is read from either today.

## Google sign-in at the front door (deploy `28f43f6`)

The button is first on `/enter`: **Continue with Google** → single tap → the mind, for a year.

Built and deployed:
- `/auth/google` — CSRF `state` cookie (10 min, HttpOnly), redirect URI <site>/auth/google/callback,
  scopes only `openid email profile`, `prompt=select_account`.
- `/auth/google/callback` — code exchange, userinfo check (`email_verified`), account found/created by
  email (`massai_accounts.email`, `google_sub`), name taken from the Google first name made unique,
  Massai's own `dsh_member` cookie for **365 days**, then the destination they wanted.
- `/google` — the exact five setup steps for the operator.
- Honest fallbacks: `google=missing|cancelled|state|profile|network` each land on `/enter` with a sentence.

Verified live (without credentials, so the flow stops exactly where it should):
| request | result |
|---|---|
| `/enter` | "Continue with Google" + "not configured" note + "Open Massai" |
| `/auth/google` | 302 → `/enter?google=missing&next=%2Fmind` |
| `/auth/google/callback` (no code) | 302 → `/enter?google=state` (CSRF guard) |
| `/google` | renders: not configured yet, GOOGLE_CLIENT_ID, redirect URI |
| `/` with identity | 302 → `/mind` (door skipped) |

**What is still needed from the operator:** a Google Cloud OAuth *Web* client (5 minutes, free) with
redirect URI `https://massai-itu.ca/auth/google/callback`; then `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`
in Render. The flow cannot be exercised end-to-end before that — no credentials exist in this workspace.

## Assistant 2.4 — media sessions, health, root; the mind gets a menu and a voice (APK `cb6645b1`, deploy `365296c`)

Shipped this wave:
- **speech no longer stutters**: the breath envelope decays per millisecond, not per frame; words arrive on
  rAF at a steady cadence. Measured: character-gap jitter 36.5 ms → **12.2 ms**.
- **shockwaves born at a node** (linked to speech, activity, and beats), **lightning** that flickers between
  two nodes, and an optional **room microphone** that makes the body move with music/speech (`listenToRoom`).
- **a menu of every path** (☰, 23 entries, workshop still gated) and a **mic button** in the mind; verified:
  23 items, opens, no page errors.
- **wake word of your choosing** (`call yourself max`), stored on the page and in the app; **persona**:
  `be fluid` / `speak like a woman` / `speak like a man` — carried into the prompt and the cache.
- **assistant 2.4**: `what's playing` from the phone's own MediaSessionManager (needs notification access),
  memory/device health, **root detection**, heaviest processes with root, stop an explicitly named process
  with root, wake word shared with the app. Verified in the dex; served APK byte-identical (416,636 bytes).
- **creator identity seeded** (`massai_identity`): Venables Waldon (Venie → Ven), emails
  vwaldon689@gmail.com and venables@atg.net, public personas ahalfablunt/BlunTnTnulB/BlunT4TnulB.
  `/api/mind/self` returns public facts to creators, everything to the operator only; the model is told to
  keep private names/emails for the person, never volunteers them to guests.

## Google access — what the operator actually created, and what is needed

From the screenshots: an OAuth *configuration* and a **service account** (massai@massai-516302.iam...).
Neither is a Google **Sign-In** credential. Sign-in needs an OAuth **client ID of type "Web application"**
with redirect URI `https://massai-itu.ca/auth/google/callback`; its ID ends `.apps.googleusercontent.com`
and its secret starts `GOCSPX-`. Service accounts are for server-to-server APIs (Drive/Cloud Storage), not
for "Sign in with Google". The earlier `GOOG…` access keys are **Cloud Storage HMAC keys** (S3-compatible),
useful for backups, not for sign-in and not for Drive.

## Full auto night — Spotify, Drive, memos, training, lite (deploy `7aaf98d`, APK 2.7 `bced6c00`)

Shipped and verified:
- **Spotify, per person** (`spotify.ts`): OAuth with state guard, tokens sealed with the deployment key in
  `massai_links`, favourites (paginated), duplicate removal, playlist creation from favourites, playlists
  list, now-playing, play-on-active-device (Premium). Routes: `/auth/spotify`, `/auth/spotify/callback`,
  `/api/spotify/{library,playlists,dedupe,playlist,playing,play}`, page `/spotify`.
  Without credentials it says *"Not configured yet"*; `/auth/spotify` → `/spotify?error=missing`.
- **Google Drive, per person** (`drive.ts`): narrow `drive.file` scope, offline refresh token sealed,
  list Massai files, back up notes/memos as text files. Routes `/auth/google/drive*`, `/api/drive/{files,note,api}`,
  page `/drive`. Same OAuth client; the operator must add `/auth/google/drive/callback` as a redirect URI.
- **Voice memos**: MediaRecorder on the phone → Gemini audio transcription → memo kept on device; commands
  record/stop/read; timers; `/permissions` catalogue of every permission.
- **Wake-word training** beside the activation word: three tries, letter-normalised variants stored on
  page and phone (`setWakeVariants`), matching by letters so accent and spacing stop mattering.
- **Lite mode** for weak hardware (head unit): DPR 1, weather off, quality capped; `?lite=1` or by voice.
- **Menu** categorised (Ask/Build/You/Phone/Mind/Info), appears with the chat bar; quiet ✎ opens the chat bar.
- **Door** reduced to Google + guest (older accounts link kept), first sign-in → onboarding for the name
  and a user id; greeting uses the nickname.

Verified tonight: pages 200 (`/spotify`, `/drive`, `/permissions`); Spotify/Drive APIs 401 without a link
(no silent success); `/auth/spotify` fails honestly without credentials; `/auth/google/drive` routes through
the door when signed out; installer 423,112 bytes = APK 2.7.

Pending on operator, not code: Spotify Client ID/Secret; Google redirect URIs
(`/auth/google/callback` + `/auth/google/drive/callback`) and publishing the consent screen; then each
person connects their own library/Drive.

## Hands and local units — assistant 2.8 (APK `611070b4`, deploy `14f6005`)

- **Automation (AccessibilityService)**: `MassaiAutomationService` runs small JSON scripts —
  click by text/description, set text in the focused/editable field, scroll, back/home/recents/notifications,
  wait. Flow: the person enables Massai under Accessibility; scripts run only when named. New manifest
  service + `res/xml/massai_automation.xml`; verified in the APK (resource + dex).
- **Macros, Tasker-style**: created by voice and kept on the device —
  *"create a macro called morning: open spotify then volume up then wait 2 seconds"* → stored;
  *"my macros"* → listed; *"run macro morning"* → run (asks for accessibility first if absent).
  One-off: *"click search"*, *"type hello"*, *"scroll down"*, *"press back"*.
- **Device profile** bridge: cores, total/free memory, SDK, ABI, model — used by `/local-models` to
  recommend the largest GGUF pack that fits (0.5B → 4B), with download links and the honest note that the
  inference core is the next build.
- **Version 2.8** served = built: 431,279 bytes, sha256 `611070b4…`; install page says 2.8 and describes
  hands + local units.

Verified: `/local-models`, `/permissions`, `/spotify`, `/drive` all 200; mind page carries
`runMacro`/`parseStep`/`automationGranted`; APK contains the service class and `res/xml/massai_automation.xml`.

## Hands verified — macros run (deploy `3d0bac0`)

The macro engine is now handled before names and the door, and reads its own sentence correctly.
Verified by return values in the live page (no page errors):

| command | result |
|---|---|
| `create a macro called drive home: open maps then wait 3 seconds then volume up` | `macro "drive home" saved with 3 steps: app, wait, media.` |
| `my macros` | `your macros: drive home.` |
| `run macro drive home` | `turn on Massai automation in the screen that just opened, then run "drive home" again.` (correct in a browser: no hands) |
| `delete macro drive home` | `deleted "drive home".` · list empty · `{}` stored |

Steps: `app` (native intent), `media` (volume/transport), `torch`, `wait`, and accessibility actions
`click`, `type`, `scroll`, `back`, `home`, `recents`, `notifications` — run in order, never in parallel.

Earlier bugs fixed in this batch: the block sat after the door prompt (commands eaten as a name),
then before `text` was defined (`ReferenceError: text is not defined`). Both found by the tests.

Local units: `/local-models` recommends the largest fit from the device profile bridge
(cores · memory · SDK · ABI · model), with the pack table and download links; the inference core is the
next build. APK 2.8 = 431,279 bytes, sha256 `611070b4…`, contains `MassaiAutomationService` and
`res/xml/massai_automation.xml`.

## 2.9 — the microphone stops blinking (APK `f4cb51d3`, deploy `5df75a1`)

The cycle the operator saw was the recogniser being restarted after every silence timeout: start → silence →
error → restart 600 ms later → the privacy indicator blinks on and off forever. Android's SpeechRecognizer
cannot stay open across utterances, so continuous listening necessarily blinks. Fix:
- **Push-to-talk is now the default.** Opening the mind does not grab the microphone; one turn per tap on
  the mic button, per assist gesture, or per "listen once".
- **Hands-free is opt-in** (`hands-free on` / `hands-free off` in the menu or by voice). If enabled and the
  room stays silent for three turns, it switches itself off and says so — no endless blinking.
- The mic button now asks the phone for **one turn** (`listenNow`) instead of opening a second recogniser.
- Everything still works with the assist button held.

Verified: APK 2.9 = 432,983 bytes, sha256 `f4cb51d3…`, dex contains `setHandsFreeState`, `listenNow`,
`hands_free`, `silentTurns`; served `/install.apk?v=2.9` byte-identical; install page says 2.9 and explains
push-to-talk.

## 2.10 — staring at the mind uses no microphone (APK `1f12cab5`, deploy `962a72e`)

Cause of the blinking: the app opened the recogniser at launch and restarted it after every silence timeout;
Android cannot keep one recognition session open across utterances, so any "always listening" loop blinks
the privacy indicator.

Now:
- **launch touches no microphone at all** (`onCreate` no longer calls listen; the ears are marked paused
  unless live conversation was explicitly enabled before).
- **three ways to talk, all one-turn**: the mic button; **holding the sphere** for ~0.6 s; the assistant
  gesture/button. Each is a single listen (`listenNow`), then the microphone is quiet again.
- **live conversation is opt-in**: "live conversation on" / "live conversation off" (menu → Mind).
  Three silent turns and it turns itself off and says so — no endless blinking.
- Verified: served `/install.apk?v=2.10` = built (433,407 bytes, sha256 `1f12cab5…`), install page says 2.10
  and explains that staring uses no microphone; mind page carries `beginHold` and the live-conversation switch.

## 2.11 — three separate ways to talk (APK `b6da030e`, deploy `572aaf5`)

- **Turning and zooming never engage the microphone.** A hold only begins when the finger has stayed
  within 10 px for 700 ms; movement cancels it. Once engaged, the mic stays on until release
  (`holdTalkStart` / `holdTalkEnd`) — walkie-talkie, send on let-go.
- **The chat bar now has two mode buttons**: `wake word` (say "Massai") and `live chat` (free conversation).
  Both reflect the phone's real state, and voices can toggle them: "wake word on/off", "live chat on/off".
- **Wake word is its own switch**, default on, restarting calmly (1.5 s after a silence) so the privacy
  indicator settles into a rhythm instead of a flicker. Live chat restarts quickly; three quiet turns and
  it switches itself off.
- **The mic button and "Massai" do the same thing**: one turn.
- Served `/install.apk?v=2.11` = built (434,843 bytes, sha256 `b6da030e…`); install page lists the four ways.

## 2.12 — first launch shows the door (APK `a175fb93`, deploy `eeef27d`)

Why 2.8 opened straight into the mind: `/assist` only redirects when the device has **no** identity cookie,
and the app's WebView can already carry a guest cookie (from an earlier build or an earlier "open it" tap);
guests are remembered for a year by design.

Now:
- the app's **first launch on a fresh install loads `/enter?next=/assist`** — Continue with Google or Enter
  as guest — and records `seen_door`, so later launches go straight to the mind;
- guests who land in the mind see a dismissible chip: *"guest — sign in so i remember your name"*, and the
  dismissal is remembered;
- verified: served `/install.apk?v=2.12` = built (435,395 bytes, sha `a175fb93…`); `/enter?next=/assist`
  shows both doors; the mind carries the guest chip.

## 2.13 — packs that actually download, and a connections page (APK `01e91eb7`, deploy `bc8e5a0`)

- `/local-models` now downloads a real GGUF into the app's own storage via Android's DownloadManager:
  verified pack list (paths checked against the Hugging Face API today) — Qwen2.5-0.5B (0.46 GiB),
  Llama-3.2-1B and Gemma-3-1B (0.75 GiB), Qwen2.5-1.5B (1.04 GiB), Qwen2.5-3B (1.96 GiB). The app
  reports core count and free RAM, recommends the largest pack that fits, shows progress, lists what is on
  the phone, and deletes a pack in one tap (`startModelDownload` / `modelDownloads` / `installedModels` /
  `deleteModel`; `/api/models` serves the manifest). The inference core is the next build.
- `/setup` — the snag list, live: Google sign-in ✔ (env set), Spotify ✖ (no credentials yet), with the exact
  redirect URIs to register and a five-minute walkthrough. Status is read from the deployment environment,
  so it cannot lie.
- `my models` / `local models` by voice; install page documents both pages.

Verified: served `/install.apk?v=2.13` = built (437,375 bytes, sha256 `01e91eb7…`); `/local-models`,
`/setup`, `/permissions`, `/spotify`, `/drive` all 200; `/api/models` returns the five packs with real
filenames; `/setup` reads Google "ready", Spotify "not configured".

## 2.14 — the microphone is off by default (APK `bf04e636`, deploy `0ef0e0b`)

2.11–2.13 shipped the wake word **on**, so every resume started the recogniser, which takes audio focus and
paused music, then restarted after each silence — the "mic interrupt" loop.

Now:
- `wakeWordOn` defaults **false**; a one-time migration (`mic_policy_v2`) switches installed builds off.
- **onResume starts nothing.** Only live chat (explicitly enabled) starts listening on its own; a hold, the
  mic button, the assist gesture, or manually turning the wake word on are the ways in.
- Nothing pauses music while you stare at the mind. A single listen (talk button / hold) still takes the
  microphone for its moment, which is inherent to any recogniser, but it ends instead of looping.
- Served `/install.apk?v=2.14` = built (437,407 bytes, sha256 `bf04e636…`); install page says wake word off
  by default and "nothing pauses your music".

## 2.15 — music mode: mic on, music still playing (APK `1fb580d8`, deploy `a975adb`)

Root does not help here: audio focus is requested by the system speech recogniser, not enforced by a
permission. The way around it is to not use the system recogniser.

- **`musicListenStart` / `musicListenStop`**: a plain `AudioRecord` at 16 kHz mono with
  `VOICE_COMMUNICATION`, enabling **AcousticEchoCanceler** and **NoiseSuppressor** when the phone offers them.
  No audio-focus request, so playback continues. Stop returns a WAV; the page posts it to `/api/transcribe`
  (Gemini audio) and feeds the words to the mind.
- **Chat-bar `music mode` button** (and "music mode on/off"): while on, holding the mind records over the
  music; answers are shown but **not spoken**, so TTS never ducks the song. `musicModeSupported()` reports
  whether the phone has echo cancellation.
- Trade-offs, stated: transcription needs a line; speaker music can still bleed if the phone lacks AEC;
  spoken answers resume when music mode is off. Served `/install.apk?v=2.15` = built (440,219 bytes,
  sha256 `1fb580d8…`); install page explains that root would not help.

## Spotify armed + in-app player + ambience (deploys `e6e843a`, `9b7f9f8`)

- **Credentials live**: `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` set on Render (33 env vars), service
  restarted. Verified: `/spotify` shows **Connect Spotify**; as a signed-in creator `/auth/spotify` hands off
  to `accounts.spotify.com` with the exact `redirect_uri=https://massai-itu.ca/auth/spotify/callback`, the
  full scope list (now including **streaming**), and an HttpOnly state cookie.
- **The player** (`/player`, menu → Info → The player, "open the player"): Spotify's Web Playback SDK runs as a
  device named **Massai** with play/pause/prev/next/volume; `/api/spotify/token` hands out short-lived tokens
  only to a signed-in account (401 otherwise); `/api/spotify/device` transfers playback to the page's device.
  Requires Spotify Premium + Widevine; when unavailable it says so and points at `/spotify` device control.
- **Ambience**: rain, ocean and space synthesised in the page with WebAudio — no files, no network, works
  offline; commands "play rain/ocean/space", "stop the sound"; menu entries. Verified returns.
- **Chat bar cleanup live**: wake word, live chat, music mode moved into the dials panel; chat bar is a bare
  input again (page has `voiceModeState` / `refreshVoicePanel` / `data-voice`, no mode buttons).

## Music, opened all the way (deploys `d1dcf64`, `757d7b2`)

- **Scenes the mind makes itself**: rain · rain on a metal roof · fire (rumble + irregular crackles) ·
  forest (birds) · summer night (crickets) · wind · ocean swell · space drone · **any healing frequency**
  ("play a 528 hz healing frequency") — all synthesised with WebAudio, no files, no network.
  Verified returns: "playing a fire…", "playing rain on a metal roof…", "playing 528 hertz…",
  "as it happens: rain. the mind chose it.", "the room is quiet again."
- **Massai's own spectrum**: a radial analyser around the sphere draws its own bars while a scene plays,
  and a quiet shockwave every ~2.8 s — the head-unit idea, but with the mind still the centrepiece.
- **Music HUD**: small panel with ⏮ ▶/❚❚ ⏭ and a **✦ scene button** beside the controls; polls
  `/api/spotify/state`, shows what Spotify is playing, falls back to naming the current scene; pulses a
  shockwave every ~2.6 s while music is playing; hides itself when nothing is on.
- **Full transport through Spotify's API**: play · pause · next · previous · volume N · shuffle on/off ·
  repeat one/all/off · seek to m:ss · save/like this song · add this to playlist X · play <anything> (search).
  Media keys remain the fallback when Spotify is not connected.
- **API**: `/api/spotify/{state,search,control,play,save,add,devices,token,device}` — all signed-in,
  401 without a connection.
- **The remaining ledger** lives at `/workspaces/Ai coder dashboard/REMAINING.md` and
  `docs/handoff/REMAINING.md`: done / waiting-on-you / next-build, so nothing is lost.

### DJ X, honestly
Spotify's DJ X exposes **no public API or data share**; there is nothing to authenticate against. Massai
will keep its own counts from Spotify's `/me/top` and `/me/player/recently-played` endpoints (needs the
`user-top-read` + `user-read-recently-played` scopes and a stats table) — that can list most-played songs,
artists, minutes, and build "my most played" playlists. On the ledger as the next Spotify build.

## Teaching Massai, and the field manual (deploys `0ab3bc5`, env restored)

- **Trading playbook learned from the workbook photos**: `/trading` and by voice — "the four patterns",
  "when to buy", "position sizing", "stops", "the don'ts", "trading playbook". Base / climbing / tired /
  downhill, sector breakouts, buy-stop + GTC + stop-limit, 5–25% sizing, 1–2% portfolio risk, 4–8% stops,
  trailing rules and the don'ts. Explicitly study material, not advice.
- **My scanner bridge**: `/api/stocks/push` (secret header) stores the Scanner-Tool snapshots in
  `massai_scans`; `/api/stocks/latest` and `/stocks` are owner-only; by voice "what does my scanner show".
  `docs/stocks-bridge.md` has the exact workflow step; the secret is `SCAN_PUSH_SECRET`
  (value in `.secrets.local`, also `massai.env`). Tested end to end: push 200, page renders, test rows removed.
- **The full offline field manual**: `/survival` now renders 26 topics in five groups — first aid and field
  medicine (CPR adult/child, choking, bleeding, burns, fractures, anaphylaxis, stroke, heart attack, shock,
  poisoning, drowning, medication basics, kit), water/fire/shelter/signals/navigation/sanitation, bushcraft
  (trapping law, cooking, preserving, plants safety), electrical (mains, fuses, 12V, batteries, solar,
  earthing), planning (longevity, emergency plan). `/api/survival?topic=` serves it as JSON.
- **Walkthroughs by voice**: "walk me through cpr", "next", "stop"; same for choking, bleeding, burns,
  water, fire, shelter, electrical. Works from the bundled page (offline in the app).
- **Repos read**: `Scanner-Tool` (daily scans, JSON snapshots, SendGrid), `Spindle` (TypeScript PWA utility
  app), `Nest-Inventory` (already has the inventory bridge), `stock-scan-dashboard`, `stock-scanning-dashboard`.
  Scanner integration is the bridge above; Spindle/Nest are link-out / webhook candidates, not wired yet.
- **Env incident, honestly**: an env PUT during this work briefly reduced the Render env; restored from
  `/workspaces/Ai coder dashboard/massai.env` (now the authoritative full list, 29 keys) and verified:
  scanner push 200, owner `/vitals` 200, Google redirect carries the client id. Lesson recorded: write the
  whole list, never the GET result alone.

## The local unit — llama.cpp inside the APK (deploy `5a0eb62`, APK 2.19)

- **Native engine**: llama.cpp (master, pinned by CI clone) compiled into the assistant for **arm64-v8a**
  via NDK 26.1 + CMake; `libmassai_llama.so` plus ggml/llama libs are inside the APK (17.4 MB total,
  sha256 df45abe6…, served at `/install.apk?v=2.19` and verified end to end).
- **JNI bridge** (`MassaiLlama.java`): load (any GGUF), generate (one answer at a time, fresh KV per answer so
  nothing leaks between questions), unload. Loading and generation run on worker threads; results return to
  the WebView through `window.__massaiLocalAnswer` / `__massaiLocalLoaded` / `__massaiLocalError`.
- **The mind**: when a model is loaded it answers **on the phone** — automatically when offline, or always
  with "local answers on". Commands: "load the local unit", "unload the local unit", "local unit status",
  "local answers on/off". Settings shows the local-unit state. Model packs come from `/local-models`
  (Qwen2.5-0.5B 0.46 GiB … Qwen2.5-3B 1.96 GiB, Phi-3.5-mini 2.23 GiB, Qwen3-1.7B 1.71 GiB).
- **Known limits, honestly**: arm64 only (every current phone is 64-bit; the 32-bit build was dropped to halve
  the APK); chats are one-shot with a plain "User: … Assistant:" prompt until per-model chat templates land;
  generation is not streamed yet (answer appears when done); a 3B on 8 GB is tight, 0.5B–1.5B is the sweet
  spot on the Armor, 3B is comfortable on the Pixel 10; debug-signed, so uninstall the old app before 2.19.
- **Next**: per-model prompt templates, token streaming, and the AICore path on supported Pixels.

## The phone brain — Gemini Nano via AICore (deploy `0f0e204`, APK 2.20)

- **Dependency**: `com.google.mlkit:genai-prompt:1.0.0-beta2` (ML Kit GenAI Prompt API), AndroidX enabled.
- **`MassaiAicore.java`**: `checkStatus()` (AVAILABLE / DOWNLOADABLE / DOWNLOADING / UNAVAILABLE),
  `download()` with progress, `generateContent` for text, and `generateContent(image, text)` for photos.
  Every call is feature-detected; unsupported phones report "unavailable" and nothing else changes.
- **Routing in the mind**: when AICore reports AVAILABLE, general questions go to the phone brain first
  (zero model files, NPU-accelerated); on error it falls back to the loaded GGUF unit (and tells you it did).
  Plant photos use AICore image understanding when available, else `/api/plant`.
- **Voice**: "phone brain status", "download the phone brain", "use the phone brain". Settings shows
  `phone brain: <state>` above the local unit. Startup checks automatically.
- **APK 2.20**: 22.4 MB, sha256 083742f9…, verified byte-for-byte on the served download; llama.cpp (arm64)
  and ML Kit both inside. Install page says 2.20.
- **Honest limits**: beta API with a per-app inference quota; needs a supported AICore device (Pixel
  Tensor and friends — the Armor 22 reports unavailable and keeps GGUF); output limit ~4k tokens; no
  custom system prompt; streaming not yet used.

## Morning work: better small models, safety, guide, cache (APK 2.21, deploy `f16e060`)

- **Chat templates per family** (`MassaiLlama.java`): Qwen (`<|im_start|>`), Llama-3 (`<|start_header_id|>`),
  Gemma (`<start_of_turn>`), Phi (`<|user|>`), and a plain fallback. Output is cleaned of template
  artefacts before it reaches the page. Short system instruction: warm, plain, at most three sentences,
  never invent facts.
- **Memory guard**: before loading a pack the app compares the file size × 2 with `ActivityManager`
  available RAM and refuses with a spoken reason ("needs about X MB, this phone has Y free — try 0.5B/1B")
  instead of risking a process kill.
- **APK 2.21**: 22,466,161 bytes, sha256 afd957fd…, contains templates, guard, AICore, llama.cpp; bundles the
  current mind (including the new brain routing). Served only when versioned, at `/install.apk?v=2.21`.
- **The installer is now edge-cacheable** for versioned URLs (`public, max-age=31536000, immutable`):
  Cloudflare reports HIT/age on the second request. (The slow downloads seen in the sandbox are this
  environment's egress ~8–33 KB/s, not the phone.)
- **Pages**: `/commands` is the voice-command list (say "what can you do"); the original setup guide at
  `/guide` was restored after a collision (my new page had overwritten `guide.ts`; CI caught it, both now
  exist and are verified 200).
- **Regression**: /commands, /guide, /install, /mind, /survival, /trading, /stocks, /local-models, /setup,
  /permissions, /limits, /spotify, /player, /ask, /enter all 200; guards: /api/plant 403 anonymous,
  /api/stocks/push 403 without the secret; known answer "what is 2+2" → "It is four." (groq, cost $0).

## Chess that talks, and the electrical field maths (deploy `689fbb3`)

- **Electrical offline**: Ohm's law / power, copper resistance per gauge (AWG + mm²), voltage drop, cable
  sizing. Voice answers verified: "cable size for 20 amps at 30 metres on 12 volts" → 2/0 AWG (67.43 mm²),
  0.31 V (2.6%); "voltage drop on 10 awg at 20 amps over 30 metres on 12 volts" → 3.93 V (32.8%, too much);
  "awg chart"; "ampacity of 12 gauge". `/electrical` has the full table + live calculator.
- **Chess**: fully verbal. "play chess", "pawn to e4", "knight to f3", "e2 to e4", "castle", "hint",
  "teach me chess", "play yourself", "level beginner|intermediate|advanced|master", "your move", "new game".
  The opponent announces its moves aloud ("i play e7 to e5"), levels map to shallow searches with blunder
  chances, and the teacher suggests a move for the player at the current position.
- **Self-play book**: "play yourself" / "train" plays quick engine-vs-engine games and records the first
  plies into `massai_chess_book` in localStorage — verified 80 plies, 8 positions learned, book of 4 keys.
  It is opening variety, not a trained network; honest about that.
- **Bugs found while building**: king attack detection recursed through castling checks (stack overflow) —
  fixed with direct attack geometry; `text` alias for command blocks written against the other variable.
- Verified after deploy: level set, verbal pawn/knight/square moves accepted, hint and teacher reachable,
  self-play returns counts, page has zero JS errors.

## Wrap-up build (APK 2.22, deploy `99a3d2c`)

- **Private vault**: `VaultStore.java` uses AndroidX EncryptedSharedPreferences with a Keystore-held
  AES-256-GCM key. Voice: "remember my blood type is O positive", "what is my blood type", "my vault",
  "forget my old address". On-device only, never uploaded; browser says "the vault lives in the app".
- **Home, car, build**: `/repair` with utility shut-offs, warning-light meanings, 14 common OBD2 codes,
  subwoofer box airspace calculator and coil wiring impedance. Voice: "what does p0420 mean",
  "check engine light", "where is the water shutoff", "box 14 x 24 x 12".
- **Saved places**: "save this place as home", "save work at 53.5, -113.5", "my places", "open home in maps"
  (localStorage; coordinates open the phone's map).
- **APK 2.22**: 23,394,441 bytes, sha256 62a91521…; vault classes plus llama.cpp, AICore, latest mind.
- CI's docker push hit a GHCR `EOF` once; a rerun fixed it. Installer edge-cached.

## Chess strength without a big download (deploy `42ea109`)

- **Zero-download upgrades** (all in the bundled page): capture-only quiescence search, passed-pawn and
  castled-king evaluation, capture-first move ordering, and a curated 14-line opening library (Italian,
  Spanish, Sicilian, French, Caro-Kann, Scandinavian, Alekhine, QGD, Slav, KID, Nimzo, English, Reti).
- **Verified**: master plays d2-d4 in ~0.9 s from the start, opening library offers e2-e4, self-play still
  works, no page errors. Beginner/intermediate/advanced/master unchanged in how they are chosen.
- **A transposition table was tried and removed**: caching values from different search windows corrupted
  shallow results (master played a3), so correctness won.
- **Download options discussed** (not implemented): Polyglot opening books are the sensible download —
  0.5–10 MB, needs a small JS reader and a public-domain book; endgame tablebases (3–5 piece) are 1 MB–1 GB
  and complex; NNUE weights 5–50 MB and need a trained net. The honest ceiling on a phone with this engine
  is club level, not grandmaster.
