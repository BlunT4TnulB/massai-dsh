/**
 * The one page a new person should read: what to say, what it does, and where the
 * quiet switches live. Written for a friend, not for a developer.
 */
export const GUIDE_SECTIONS: ReadonlyArray<{ title: string; items: ReadonlyArray<[string, string]> }> = [
  { title: 'Talking to it', items: [
    ['hold the mind and speak, or tap talk', 'the normal way in — let go to send'],
    ['"what time is it" · "set a timer for 10 minutes"', 'time, timers, alarms'],
    ['"remind me at 7 to call mom"', 'reminders that survive a reboot'],
    ['"remember that the spare key is under the blue pot"', 'notes it keeps for you'],
    ['"what did i ask you yesterday"', 'its memory of your conversations'],
    ['"goodnight" / "good morning"', 'it knows the difference'],
  ] },
  { title: 'The three brains', items: [
    ['offline on a Pixel', 'the phone brain (Gemini Nano) answers first, then the local unit'],
    ['offline on any other phone', 'the installed model pack answers (Qwen 0.5B–3B)'],
    ['online by default', 'the server answers — strongest, costs a fraction of a cent'],
    ['"phone brain status"', 'is Gemini Nano available on this phone'],
    ['"download the phone brain"', 'let the Pixel fetch Nano if it offers it'],
    ['"load the local unit" / "local unit status"', 'start or check the GGUF model in the app'],
    ['"use the phone brain" · "use the local unit" · "use the server"', 'override the choice'],
  ] },
  { title: 'Music and sound', items: [
    ['"play rain" · "play metal roof in the rain" · "make it sound like a fire"', 'scenes it synthesises itself, offline'],
    ['"play a 528 hz healing frequency"', 'any tone from 40 to 1200 Hz'],
    ['"play my music" · "play song blue" · "pause my music"', 'your own files on the phone'],
    ['"bass up" · "increase 60 hz a notch" · "eq preset night"', 'the equaliser for the phone player'],
    ['"play some dougie on youtube" · "newest video from @channel"', 'YouTube search or newest (needs a key)'],
    ['"next" · "pause" · "volume 40" · "save this song"', 'Spotify transport when connected'],
  ] },
  { title: 'Scenes, themes, the room', items: [
    ['"themes" · "theme nebula" · "random theme"', 'ember, nebula, deep sea, forest, storm, candle, void'],
    ['"matrix rain" · "matrix amber" · "matrix faster"', 'the falling glyphs, with their own colour and pace'],
    ['"kaleidoscope on"', 'six-fold symmetry around the mind'],
    ['"stop the sound"', 'silence'],
  ] },
  { title: 'Phone things', items: [
    ['"open the camera" · "open spotify" · "open maps"', 'apps by name'],
    ['"battery" · "storage" · "wifi settings"', 'phone state and settings'],
    ['"text mom i am on my way"', 'messages through the phone'],
    ['"call dad"', 'calls through the phone'],
    ['"torch" · "alarm 7am"', 'the small daily things'],
    ['"what are my recent notifications"', 'with notification access granted'],
  ] },
  { title: 'Maths and sky, offline', items: [
    ['"what is 22 km in miles" · "138 mm in inches" · "43 meters in feet"', 'length, mass, volume and temperature conversions'],
    ['"next full moon" · "what phase is the moon"', 'computed here, no network'],
    ['"eclipse"', 'upcoming eclipses from a small built-in table'],
    ['"what zodiac is august 12" · "constellations"', 'sun signs and a northern-sky orientation'],
  ] },
  { title: 'Games', items: [
    ['"play chess" · "pawn to e4" · "level master" · "hint"', 'the verbal chess opponent'],
    ['"tic tac toe" · "5" · "top left"', 'a perfect tic-tac-toe game in words'],
    ['"make a word search about space"', 'generates a 12x12 grid with a word list'],
  ] },
  { title: 'Home, car, build', items: [
    ['"what does p0420 mean" · "check engine light"', 'common OBD2 codes and what to check first'],
    ['"where is the water shutoff" · "gas shutoff" · "electrical panel"', 'the shut-offs, and the safety rules'],
    ['"box 14 x 24 x 12"', 'subwoofer box airspace, with 3/4-inch walls'],
    ['/repair', 'warning lights, codes, utilities, box and wiring calculators'],
  ] },
  { title: 'Your private vault', items: [
    ['"remember my blood type is O positive"', 'stored encrypted on this phone only, never uploaded'],
    ['"what is my emergency contact"', 'recall it offline'],
    ['"my vault" · "forget my old address"', 'list, then remove'],
    ['"save this place as home" · "save work at 53.5, -113.5"', 'saved places; "open home in maps"'],
  ] },
  { title: 'Electrical, offline', items: [
    ['"ohms law"', 'V = I × R and P = V × I'],
    ['"voltage drop on 10 awg at 20 amps over 30 metres on 12 volts"', 'the arithmetic, with a warning if it is too much'],
    ['"cable size for 20 amps at 30 metres on 12 volts"', 'smallest sensible wire for ≤3% (12 V) or ≤5% (mains)'],
    ['"awg chart" · "ampacity of 12 gauge"', 'copper resistance per km and typical ampacity'],
    ['/electrical', 'the table and a calculator'],
  ] },
  { title: 'Knowledge that works offline', items: [
    ['"survival" · "walk me through cpr" · "next"', 'the field manual, step by step'],
    ['"start a fire" · "purify water" · "first aid"', 'short, conservative answers'],
    ['"electrical basics" · "position sizing" · "the don\'ts"', 'power safety and the trading playbook'],
    ['"show me a plant"', 'photo identification — never eat on an app\'s word'],
    ['/survival · /trading · /stocks', 'the readable versions, and your scanner output'],
  ] },
  { title: 'Automation (with accessibility access)', items: [
    ['"macro tap ok" / "run macro morning"', 'macros you record in words'],
    ['"tap the first button" · "scroll down" · "type hello"', 'direct control of the app in front'],
    ['"automation status"', 'whether the service is granted'],
  ] },
  { title: 'Quiet switches', items: [
    ['the dials panel', 'voice, wake word, live chat, music mode, themes, matrix, EQ'],
    ['/local-models', 'install, load, delete model packs'],
    ['/permissions', 'what it can and cannot reach, and why'],
    ['/setup', 'whether Google, Drive, Spotify and YouTube are wired'],
    ['/limits', 'what it costs and where the caps are'],
  ] },
]
