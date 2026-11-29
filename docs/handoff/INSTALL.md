# Massai on your phone — install it and replace your factory assistant

**Version 2.0 opens without a connection**: the mind is bundled inside the app, and the offline assistant
is complete — notes · time and date · arithmetic · unit conversions · a coin or a die · the battery ·
opening apps · riddles · reminders. Answers about the world resume when the line does.
Say *"remind me to call the vet in 20 minutes"* and the phone schedules the alarm itself: it fires with no
network and with Massai closed. Allow notifications when asked — reminders need that permission.

**It reaches the phone itself, offline:** *skip this song · pause · volume up · missed calls · read my
texts* (it asks once for call/message access) *· set an alarm for 7:30 · flashlight on · open wifi settings ·
battery · call mom (ask once for contacts) · what did i miss / read my notifications (allow notification
access once; the last few are kept in memory only, never uploaded)*. Say its name — **"Massai, skip"** —
while the app is open: it listens only in front of you. It can open other apps — say *"open spotify"*,
*"open the camera"* — and keep notes: *"note milk"*, *"read my notes"*, *"clear my notes"*.
It is also crash-hardened for phones without Google's speech service.

**It opens immersive** — no status bar, no home bar; swipe from the edge if you need them.

**It wears the crest**: the gold ring and the flower of life, the same art as the PWA.
**Updating from an older Massai?** Uninstall it first (Settings → Apps → Massai → Uninstall), then install
this one — every build is signed separately and Android refuses to replace an app whose signature changed.
Nothing is lost: your account, projects and conversations live on the site, not in the app.

**One link to start:** `massai-itu.ca/install` (open it **on the phone**, not the computer).

Everything here is reversible. Google comes back the same way you left it.

---

## 1 · Download and install (2 minutes)

1. On the phone, open **`massai-itu.ca/install`**
2. Tap the orange button: **"Download Massai (12 KB) →"**
3. The phone will warn:
   > *"For your security, your phone is not allowed to install unknown apps from this source."*
   Tap **Settings** on that popup (not Cancel) → turn on **Allow from this source** → back → tap the
   downloaded file again.
   *No Settings in the popup?* Go to **Settings → Apps → Special app access → Install unknown apps →
   Chrome** (or your browser) → **Allow**.
4. Play Protect will say it hasn't seen the app before → tap **Install anyway**.
   It's our own build, signed with a development key — that is why the store has never seen it.
5. Open **Massai** once when it finishes. Allow the **microphone**.

---

## 2 · Make Massai the default assistant

This build declares Android's real digital-assistant service, so it appears wherever Google does.

### Pixel / stock Android
```
Settings → Apps → Default apps → Assist & voice input → Assist app → Massai
```

### Samsung
```
Settings → Apps → Choose default apps → Digital assistant app → Massai
```

### Other phones (wording varies)
```
Settings → Apps → Default apps → Digital assistant app / Assist app / Voice assistant → Massai
```

### If Massai is missing from that list
1. **Restart the phone** — Android caches the assistant list at boot and often only notices a new
   assistant after a restart.
2. Make sure the app is installed in your **main profile** (not a work profile or secure folder).
3. If Google is still selected, tap Google in that same list and switch it to Massai.
4. Still missing? Some manufacturer builds only accept Google's own package. Use the fallback below.

### Holding the button
Hold the assistant gesture (long-press home / power, or the corner gesture, depending on phone).
**The mind opens listening** — ask your question, it answers aloud.

---

## 3 · The fallback that always works

If your phone refuses to replace Google:

1. Open **`massai-itu.ca/assist`** in Chrome.
2. Chrome menu → **Add to Home screen** → name it *Massai*.
3. Tap the shortcut. It opens the same assistant surface, listening.

You lose only the hardware-button hook; everything else is identical.

---

## 4 · What you're installing

```
12 KB · internet + microphone only · no tracking · no background listening
opens https://massai-itu.ca/assist?assist=1 — the same page everyone uses
microphone and voice are native because the web cannot reach them reliably on Android
handles ACTION_ASSIST (legacy long-press) AND declares VoiceInteractionService (modern list)
```

---

## 5 · Putting Google back (any time)

```
Settings → Apps → Default apps → Digital assistant app → Google
```
Uninstall Massai like any app. **Nothing is lost** — the mind lives on the site, and your account,
projects and saved conversations were never on the phone.

---

## 6 · If something goes wrong

| what you see | what to do |
|---|---|
| "App not installed" | Uninstall any older Massai build first, then retry |
| "Problem parsing the package" | The download ended early — tap the button on `/install` again |
| No "allow from this source" | Settings → Apps → Special app access → Install unknown apps → your **browser** → Allow |
| Installs, but the button still opens Google | Restart the phone, then re-check the assistant list (step 2). If it persists, use the fallback. |
| It opens but does not listen | Allow the microphone: Settings → Apps → Massai → Permissions → Microphone |
| It answers in silence | Check media volume; answers are spoken, not just shown |
| The assistant list only offers Google | The manufacturer locked it. Fallback (step 3) or tell the operator your phone model |

---

## 7 · The point of all this

Holding the button is the whole product: **the mind opens, listening, and answers in its own voice.**
No browser, no typing, no Google. The mind is the same one at `massai-itu.ca/mind` — this just makes it
reachable the way an assistant should be.

**If a step fights you, tell the operator the exact sentence the phone said. Every message in that
table came from a real phone, and each one has an answer.**
