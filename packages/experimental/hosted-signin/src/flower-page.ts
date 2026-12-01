/**
 * The immersive flower: the logo as a presence you can turn, and nothing more.
 *
 * It breathes on its own. Dragging turns it and scrolling comes closer, but
 * nothing here takes you anywhere and nothing asks you for anything — the moment
 * a presence has buttons it becomes an appliance. Navigation lives on `/map`.
 *
 * No framework, no WebGL, no dependencies — one canvas, a rotation matrix and a
 * perspective divide. That is enough for the effect, it ships in a single
 * response, and it cannot break the rest of the app if it fails.
 *
 * The geometry is real: nineteen circles on a hexagonal lattice (the flower of
 * life), with every pairwise intersection computed, so the inner lattice of
 * points is derived rather than drawn by hand.
 *
 * Rules it keeps:
 *  - `prefers-reduced-motion` stops the idle rotation and nothing else
 *  - seven of the points are doors; the rest are texture
 *  - a keyboard-and-screen-reader path exists as plain links (see the map page)
 *  - the loop pauses when the tab is hidden
 *
 * @module @deepseek-ai/dsh-hosted-signin/flower-page
 */

/** The page script, kept as data so the template stays readable. */
const FLOWER_SCRIPT = String.raw`
const canvas = document.getElementById('flower');
const ctx = canvas.getContext('2d');
const hint = document.getElementById('hint');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// The visual viewport: what the glass actually shows. The layout viewport lies by
// the height of the address bar (and by any pinch-zoom), which is enough to make a
// centred body look pushed up and to the left.
let VW = innerWidth;
let VH = innerHeight;
function measureViewport() {
  const vv = (typeof window.visualViewport !== 'undefined' && window.visualViewport !== null)
    ? window.visualViewport
    : null;
  VW = vv === null ? innerWidth : vv.width;
  VH = vv === null ? innerHeight : vv.height;
}


const params = new URLSearchParams(location.search);
const EMBEDDED = params.get('embed') === '1';
const SHAPE = (params.get('shape') || 'galaxy').toLowerCase();

// --- the galaxy -----------------------------------------------------------
// A fixed, symmetrical sphere of interlocking circles. The circles come from the
// icosahedron's own symmetry: six axes through opposite vertices, fifteen through
// opposite edges, ten through opposite faces. Thirty-one circles, and every pair
// of them crosses twice — hundreds of intersections, all rooted in the same
// geometry as the nineteen circles of the mark.
const PHI = (1 + Math.sqrt(5)) / 2;
const norm = function (v) {
  const r = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / r, v[1] / r, v[2] / r];
};
const cross = function (a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
};
const dot = function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };

const ICOSA = [
  [0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI],
  [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0],
  [PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, 1], [-PHI, 0, -1],
].map(norm);

const axes = [];
const addAxis = function (v, kind) {
  const n = norm(v);
  if (axes.some(function (a) { return Math.abs(dot(a.n, n)) > 0.9999; })) return;
  axes.push({ n: n, kind: kind });
};
// six through the vertices
for (const v of ICOSA) addAxis(v, 'vertex');
// fifteen through the edges
for (let i = 0; i < ICOSA.length; i += 1) {
  for (let j = i + 1; j < ICOSA.length; j += 1) {
    const d = Math.hypot(ICOSA[i][0] - ICOSA[j][0], ICOSA[i][1] - ICOSA[j][1], ICOSA[i][2] - ICOSA[j][2]);
    if (d < 1.2) addAxis([ICOSA[i][0] + ICOSA[j][0], ICOSA[i][1] + ICOSA[j][1], ICOSA[i][2] + ICOSA[j][2]], 'edge');
  }
}
// ten through the faces
for (let i = 0; i < ICOSA.length; i += 1) {
  for (let j = i + 1; j < ICOSA.length; j += 1) {
    for (let k = j + 1; k < ICOSA.length; k += 1) {
      const near = function (a, b) {
        return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1.2;
      };
      if (near(ICOSA[i], ICOSA[j]) && near(ICOSA[j], ICOSA[k]) && near(ICOSA[i], ICOSA[k])) {
        addAxis([
          ICOSA[i][0] + ICOSA[j][0] + ICOSA[k][0],
          ICOSA[i][1] + ICOSA[j][1] + ICOSA[k][1],
          ICOSA[i][2] + ICOSA[j][2] + ICOSA[k][2],
        ], 'face');
      }
    }
  }
}

// Every intersection, deduplicated on a small grid: this is the galaxy's matter.
const nodes = [];
const seen = new Set();
const keyOf = function (v) {
  return Math.round(v[0] * 200) + ',' + Math.round(v[1] * 200) + ',' + Math.round(v[2] * 200);
};
for (let i = 0; i < axes.length; i += 1) {
  for (let j = i + 1; j < axes.length; j += 1) {
    const line = cross(axes[i].n, axes[j].n);
    if (Math.hypot(line[0], line[1], line[2]) < 1e-6) continue;
    for (const sign of [1, -1]) {
      const p = norm([line[0] * sign, line[1] * sign, line[2] * sign]);
      const key = keyOf(p);
      if (seen.has(key)) continue;
      seen.add(key);
      nodes.push({ p: p, a: i, b: j });
    }
  }
}

// The nineteen circles of the mark, carried onto the sphere: the root of it.
function flowerPaths() {
  const out = [];
  const A = [1, 0];
  const B = [0.5, Math.sqrt(3) / 2];
  const centres = [];
  for (let i = -2; i <= 2; i += 1) {
    for (let j = -2; j <= 2; j += 1) {
      const x = i * A[0] + j * B[0];
      const y = i * A[1] + j * B[1];
      if (Math.hypot(x, y) <= 2 + 1e-6) centres.push([x, y]);
    }
  }
  const scale = 1 / 2.0;
  for (const c of centres) {
    for (const hemis of [1, -1]) {
      const line = [];
      for (let t = 0; t <= 28; t += 1) {
        const angle = (t / 28) * Math.PI * 2;
        const px = (c[0] + Math.cos(angle)) * scale;
        const py = (c[1] + Math.sin(angle)) * scale;
        const rr = Math.hypot(px, py);
        if (rr > 0.995) { line.push(null); continue; }
        line.push([px, py, hemis * Math.sqrt(Math.max(0, 1 - rr * rr))]);
      }
      out.push(line);
    }
  }
  return out;
}
const FLOWER = flowerPaths();

// A theme is a colour of air, not a picture behind anything: the halo, the fog and the
// whole scene take it, so the body sits inside the mood rather than in front of it.
const THEMES = {
  ember:  { label: 'ember',  bg: 'radial-gradient(60rem 40rem at 50% 12%, rgba(88,44,16,.55), rgba(8,8,10,1) 72%)', filter: 'none' },
  nebula: { label: 'nebula', bg: 'radial-gradient(60rem 40rem at 50% 12%, rgba(64,28,88,.6), rgba(8,7,12,1) 72%)', filter: 'hue-rotate(250deg) saturate(1.45)' },
  sea:    { label: 'deep sea', bg: 'radial-gradient(60rem 40rem at 50% 12%, rgba(12,58,74,.6), rgba(4,9,12,1) 72%)', filter: 'hue-rotate(150deg) saturate(1.3)' },
  forest: { label: 'forest', bg: 'radial-gradient(60rem 40rem at 50% 12%, rgba(20,58,30,.6), rgba(5,10,7,1) 72%)', filter: 'hue-rotate(85deg) saturate(1.25)' },
  storm:  { label: 'storm',  bg: 'radial-gradient(60rem 40rem at 50% 12%, rgba(40,48,62,.6), rgba(6,7,9,1) 72%)', filter: 'hue-rotate(195deg) saturate(0.65) brightness(1.08)' },
  candle: { label: 'candle', bg: 'radial-gradient(60rem 40rem at 50% 12%, rgba(94,62,18,.55), rgba(9,7,4,1) 72%)', filter: 'sepia(0.45) saturate(1.35) brightness(1.06)' },
  void:   { label: 'void',   bg: 'radial-gradient(60rem 40rem at 50% 12%, rgba(15,15,18,.7), rgba(2,2,3,1) 72%)', filter: 'saturate(0.12) brightness(0.92)' },
};
let THEME = 'ember';
function applyTheme(name) {
  const theme = THEMES[name] ?? THEMES.ember;
  THEME = Object.prototype.hasOwnProperty.call(THEMES, name) ? name : 'ember';
  try { window.localStorage.setItem('massai_theme', THEME) } catch (error) { void error }
  try {
    document.body.style.background = theme.bg;
    canvas.style.filter = theme.filter === 'none' ? '' : theme.filter;
  } catch (error) { void error }
  flashNote('theme: ' + theme.label);
  return theme.label;
}
(function checkPhoneBrain() {
  setTimeout(function () {
    try { if (window.MassaiHost && window.MassaiHost.aicoreStatus) window.MassaiHost.aicoreStatus() } catch (error) { void error }
  }, 2200);
})();

(function loadLocalPref() {
  try {
    MIND.localAnswers = window.localStorage.getItem('massai_local_answers') === '1';
    MIND.onDevicePreferred = window.localStorage.getItem('massai_on_device') === '1';
    MIND.localUnitPreferred = window.localStorage.getItem('massai_local_unit') === '1';
  } catch (error) { void error }
})();

(function loadTheme() {
  try {
    const saved = window.localStorage.getItem('massai_theme');
    if (saved !== null && Object.prototype.hasOwnProperty.call(THEMES, saved)) {
      const theme = THEMES[saved];
      THEME = saved;
      document.body.style.background = theme.bg;
      canvas.style.filter = theme.filter === 'none' ? '' : theme.filter;
    }
  } catch (error) { void error }
})();

const GOLD = '247,205,140';
const GREEN = '126,226,168';
const BLUE = '158,203,255';
const SKILL_ORDER = ['geometry', 'dashboard', 'web-app', 'scripting', 'scanner', 'docs', 'testing', 'service'];
const IDLE_SPEED = 0.00006 * 1.3;

// The motion budget. Several things move at once; what keeps it from reading as chaos
// is that each is smaller and slower than the one above, and their periods never line
// up. Amplitude is in radians per millisecond of drift.
const MOTION = {
  yaw: { rate: 1.0 },                       // the dominant turn
  yawSecond: { rate: 0.000019, amp: 0.48 }, // a slow sway on top of it
  roll: { rate: 0.0000115 },                // a slow, constant roll: the body never sits level
  tumble: { rate: 0.0000072, limit: 0.5 },  // the pole travels, then reverses — real tumbling
  pitchA: { rate: 0.000029, amp: 0.0000055 },
  pitchB: { rate: 0.000041, amp: 0.0000026 },
  // while aiming at a star the body keeps all of this at 60% — attention, not freeze
  aiming: { scale: 0.6 },
};
const FRICTION = 0.955;
/** Keep an angle small without ever stopping it: the sphere may pass over its own poles. */
function wrapSpin(angle) { return Math.atan2(Math.sin(angle), Math.cos(angle)) }
/** When the hand last touched the glass, so idle behaviour can be gentle. */
let lastTouch = 0;
/** The last few drag deltas, averaged into a flick on release (as the top hat does). */
let dragSamples = [];
const LEVELS = ['dormant', 'stirring', 'working', 'busy', 'surging', 'at full stretch'];
// Framing by intent. The app wants the mind filling the screen, because there is
// no composer until the door is found; the welcome orb wants the whole sphere
// inside its circle, so the button reads as a complete object.
const ORB = params.get('fit') === 'orb';
// A decorative orb (the welcome page) must not chat: no activity polls, no vitals,
// no counters. It is the mind as an object, not as a dashboard.
const QUIET = params.get('quiet') === '1' || ORB;
const VISUALIZER = params.get('viz') === '1' || /(^|\s)viz(\s|$)/.test(document.documentElement.className);
const FIT = ORB ? 0.40 : EMBEDDED ? 0.52 : 0.40;

/**
 * How far inside the body you are, 0 at rest and 1 deep in.
 *
 * This is the one number the whole composition answers to: as it rises the
 * circles step back, the fog thickens, the dust comes close and a soft vignette
 * encloses the view. Looking at a sphere becomes standing within one.
 * @param z - the current zoom factor.
 * @returns the inside factor, clamped to 0..1.
 */
function insideOf(z) {
  return Math.max(0, Math.min(1, (z - 1.75) / 2.6));
}
// Zoom bands: each passed threshold reveals the next galaxy inside the last.
// One octave of scale. Zoom is measured as a logarithm of this ratio, so the travel
// is unbounded in both directions and the visible size always sits in [1, R).
const OCTAVE = 3.6;
const LOG_OCTAVE = Math.log(OCTAVE);
// ?z=<log> starts the camera at a given depth, which is how a screenshot can show
// any octave without a hand on the glass.
const START_Z = Number(params.get('z') ?? '0');
// ?dive=<index> starts with that star attended, so the node-finding state can be
// photographed (and so the bright-line bug could be reproduced deliberately).
const START_DIVE = Number(params.get('dive') ?? '-1');
let zoomLog = Number.isFinite(START_Z) ? START_Z : 0;
let zoomLogTarget = zoomLog;
let octaveScale = 1;
// Dead centre now: nothing is waiting at the foot of the screen to make room for.
const ANCHOR = 0.5;

const spriteCache = new Map();

/** Soft fog blobs: one sprite per nebula tint, drawn scaled and additively. */
const fogCache = new Map();
function fogSprite(tint) {
  if (fogCache.has(tint)) return fogCache.get(tint);
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(' + tint + ',0.55)');
  grad.addColorStop(0.42, 'rgba(' + tint + ',0.20)');
  grad.addColorStop(0.75, 'rgba(' + tint + ',0.05)');
  grad.addColorStop(1, 'rgba(' + tint + ',0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  fogCache.set(tint, c);
  return c;
}

// The fog: a handful of enormous soft blobs wandering on slow Lissajous paths.
// They are not the mind, they are the air the mind hangs in.
const FOG = [
  { tint: '214,150,90', radius: 0.95, ax: 0.30, ay: 0.22, sx: 0.000021, sy: 0.000017, phase: 0.0 },
  { tint: '150,120,200', radius: 0.80, ax: 0.26, ay: 0.30, sx: -0.000016, sy: 0.000023, phase: 1.7 },
  { tint: '110,190,170', radius: 0.62, ax: 0.34, ay: 0.18, sx: 0.000019, sy: -0.000014, phase: 3.1 },
  { tint: '240,190,120', radius: 1.15, ax: 0.20, ay: 0.26, sx: -0.000011, sy: -0.000019, phase: 4.6 },
];
function glowSprite(tint) {
  if (spriteCache.has(tint)) return spriteCache.get(tint);
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,250,240,0.95)');
  grad.addColorStop(0.25, 'rgba(' + tint + ',0.55)');
  grad.addColorStop(1, 'rgba(' + tint + ',0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  spriteCache.set(tint, c);
  return c;
}

// A randomised pose for the welcome orb, so the first sight of the mind is never
// the same twice. Inside the app the pose stays fixed, because the door lives at
// a known place there.
// The geometry is fixed — it is always the same flower — but the weather is not.
// Each load draws its own palette weight, breath period, drift speed, fog paths
// and starting pose, so two visits are the same being in a different mood.
const SPIN = params.get('spin') === '1';
const random = Math.random;
const seedAngle = function (spread) { return (random() - 0.5) * spread; };
const MOOD = random();
const BREATH_SPEED = 0.00042 + random() * 0.00026;
const DRIFT = 0.78 + random() * 0.5;
const FOG_ENERGY = 0.75 + random() * 0.6;
// The door lives at the rest pose, dead centre. Only the welcome orb spins in a
// random pose (spin=1); the app keeps the fixed pose so the door stays findable
// and the body sits where it belongs.
let yaw = SPIN ? 0.4 + seedAngle(Math.PI * 1.4) : 0.4;
let pitch = SPIN ? -0.35 + seedAngle(0.9) : -0.35;
let roll = SPIN ? seedAngle(0.8) : 0;
let velYaw = 0;
let velPitch = 0;
let velRoll = 0;
let zoom = 1;
let zoomTarget = 1;
// Where the view is centred. One finger turns the body; two fingers slide this
// centre across the screen so you can look off-axis, hold a region in view, or
// push the body to one side while you read another part of it.
let panX = 0;
let panY = 0;
let dragging = false;
let dragMode = 'turn';
let last = performance.now();
let bloom = 0;
let breath = 0;
let life = 1;
let lookX = 0;
let lookY = 0;
/** When the pointer last moved: attention decays if you stop moving. */
let lastPointerAt = 0;
let trail = [];
let trailTotal = 0;
let agents = [];
let focus = null;
let focusUntil = 0;
let simulated = false;
let ripples = [];
let self = { energy: 1, memory: 1, wisdom: 0, works: 0, notice: '', awake: 0 };
let confessTimer = 0;
let thoughtTimer = 0;
// Pathways are a reading of the work, not a feature of the body: let them be turned
// off (P, or ?paths=0) for anyone who finds them too much.
let pathsOn = params.get('paths') !== '0';

// Sparks: a sudden link between two stars, bright for about a second, then gone. They
// are the mind appearing to notice itself. Visual only — nothing is transmitted — but
// they are driven by real activity when there is any, and by a slow restlessness when
// there is not.
// The mark real work leaves: a star, lit and kept lit, joined to the last few of its
// kind. Random sparks are weather; these are evidence, and they outlive the weather.
const LIT_MS = 600000;
const lit = new Map();
let litTotal = -1;
let litSkill = '';

// The brief fall on arrival: when the door opens, the camera is already inside and
// settles outward, so entering feels like arriving rather than like a cut.
const ARRIVING = params.get('arrive') === '1' || ORB;
let arriveUntil = 0;

// The vocabulary. A spark is not just "something happened": what happened decides the
// colour, the shape and how long it lasts.
//   tool      gold     the ordinary work
//   fail      crimson  a failure or a retry — the route that did not work
//   learn     green    something learned, a skill taking hold
//   epiphany  white    a bright, wide arc and a shockwave
//   build     amber    a finished thing
const SPARK_KINDS = {
  tool: { colour: '255,246,226', weight: 6, life: 2200, amplitude: 1, halo: 1, ripple: 0 },
  fail: { colour: '255,86,64', weight: 1, life: 1500, amplitude: 1.7, halo: 1.5, ripple: 0 },
  learn: { colour: '150,255,196', weight: 1.1, life: 2600, amplitude: 0.9, halo: 1.2, ripple: 0.5 },
  epiphany: { colour: '255,255,246', weight: 0.35, life: 3400, amplitude: 1.2, halo: 2.6, ripple: 1 },
  build: { colour: '255,214,150', weight: 1.2, life: 3000, amplitude: 0.8, halo: 1.3, ripple: 0.4 }
};
const SPARK_RATE = [0, 9000, 4500, 2200];
let sparkLevel = (function () {
  try {
    const stored = window.localStorage.getItem('massai_sparks');
    if (stored !== null) {
      const value = Number(stored);
      if (Number.isFinite(value)) return Math.max(0, Math.min(3, Math.round(value)));
    }
  } catch (error) { void error; }
  const fromUrl = Number(params.get('sparks') ?? 'NaN');
  return Number.isFinite(fromUrl) ? Math.max(0, Math.min(3, Math.round(fromUrl))) : 2;
})();
let sparkNext = 0;
let nextSpeakAt = Date.now() + 22000;
const sparks = [];
// How many of each kind the feed last reported (aggregate only).
let kindCounts = {};
// The lattice itself, switchable: L toggles it, ?lines=0 starts with it off.
let linesOn = params.get('lines') !== '0';

// Two dials, because the lattice does two different jobs. "far" is the voyage — the
// vast web you watch. "near" is attention — the lines around the star being held.
// Both are remembered per browser, adjustable live with [ and ], and overridable by
// URL (?linesFar=0.8&linesNear=0.4). Report the numbers and they can be baked in.
function readDial(name, fallback) {
  try {
    const stored = window.localStorage.getItem('massai_lines_' + name);
    if (stored !== null) {
      const value = Number(stored);
      if (Number.isFinite(value)) return value;
    }
  } catch (error) { void error; }
  const fromUrl = Number(params.get(name) ?? 'NaN');
  return Number.isFinite(fromUrl) ? fromUrl : fallback;
}

function writeDial(name, value) {
  try { window.localStorage.setItem('massai_lines_' + name, String(value.toFixed(2))); } catch (error) { void error; }
}

const LINES = { far: readDial('linesFar', 0.85), near: readDial('linesNear', 0.4) };

// ---------------------------------------------------------------------------
// The mind as its own instrument: every dial in one object, saved per browser,
// editable from a panel (S, or ?panel=1) instead of only by keyboard shortcuts.
// ---------------------------------------------------------------------------
/**
 * Everything the mind can be tuned by, in one object.
 *
 * The first line of each group is the default, and the defaults are what Massai is
 * meant to feel like — every dial starts at 1.0 (or its designed value), so "reset"
 * always returns to the mind as it was built rather than to a stale experiment.
 */
const MIND_DEFAULTS = {
  // motion
  swing: 1,          // travel amplitude (the breath)
  speed: 1,          // how fast the voyage breathes
  tilt: 1,           // the travelling pole (tumble)
  roll: 1,           // the standing roll
  // thought
  spark: 2,          // 0 off · 1 rare · 2 often · 3 restless
  arcJitter: 1,      // how wildly a plasma arc wanders
  arcLife: 1,        // how long an arc lives
  aura: 1,           // star glow strength
  marks: 1,          // how long real work stays lit (× 10 min)
  marksOn: true,     // draw those lit marks at all
  arcsOn: true,      // draw plasma arcs at all
  // structure
  linesFar: 0.85,    // lattice on the voyage
  linesNear: 0.4,    // lattice while a star is held
  lines: true,       // the great-circle lattice
  paths: true,       // the dashed paths of use
  // atmosphere
  fog: 1,            // the volume of dust and fog
  nebula: 0.6,       // depth of the coloured clouds behind everything
  breath: 1,         // how deeply the whole mind breathes (0 = perfectly still)
  breathe: true,     // breathe at all
  meteors: true,     // a rare streak across the dark
  vignette: true,    // darken the edges so the middle reads as deep
  dust: 0.55,        // the fine star dust that gives parallax to the dark
  wash: true,        // the slow hour-of-day tint
  // the mind's voice
  speak: true,       // let it say things now and then
  temperament: 'oracle', // how it talks: oracle · companion · gremlin · archivist
  voiceOut: false,   // read its lines aloud with the browser's own voice
  ask: true,         // let it actually think about a question it was not built to answer
  answerStyle: 'balanced', // brief · balanced · deep
  backbone: 'auto',  // auto · groq · gemini · openrouter · deepseek
  presence: 0.7,     // 0 plain assistant · 1 oracle
  lookItUp: true,    // consult a public reference before answering
  speechGap: 1,
  localAnswers: false,
  onDevicePreferred: false,
  localUnitPreferred: false,      // how long between things said (× the base gap)
  heartbeat: true,   // let real activity quicken the breath
  remember: true,    // greet you with the last star you held, and notice you returning
  notice: true,      // let the view drift toward the pointer
  voiceSound: false, // a soft tone under the words (off by default: it is a choice)
  // the world
  feed: 'auto',      // 'auto' | 'real' | 'simulated'
  keepAwake: false   // hold the screen awake (a visualiser on a monitor)
};

/** Read the saved instrument settings, falling back to the defaults. */
function loadMind() {
  const out = Object.assign({}, MIND_DEFAULTS);
  try {
    const raw = window.localStorage.getItem('massai_mind');
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      for (const key of Object.keys(out)) {
        if (parsed !== null && typeof parsed === 'object' && typeof parsed[key] === typeof out[key]) {
          out[key] = parsed[key];
        }
      }
    }
  } catch (error) { void error; }
  return out;
}

let MIND = loadMind();
LINES.far = MIND.linesFar;
LINES.near = MIND.linesNear;
pathsOn = MIND.paths;
linesOn = MIND.lines;
sparkLevel = MIND.spark;
/** Whether the mind is allowed to use what the workshop is really doing. */
const wantsFeed = () => MIND.feed !== 'simulated';
/** Whether the mind may invent activity of its own. */
const wantsSimulated = () => MIND.feed !== 'real';

/** Push the current settings into the live variables, and persist them. */
function applyMind(persist) {
  LINES.far = MIND.linesFar;
  LINES.near = MIND.linesNear;
  pathsOn = MIND.paths;
  linesOn = MIND.lines;
  sparkLevel = MIND.spark;
  if (persist !== false) {
    try { window.localStorage.setItem('massai_mind', JSON.stringify(MIND)); } catch (error) { void error; }
  }
}

/** Ask the browser to keep the screen awake while the mind is on show. */
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && navigator.wakeLock !== undefined) {
      await navigator.wakeLock.request('screen');
    }
  } catch (error) { void error; }
}

const PRESETS = {
  // the mind as designed
  voyage: { swing: 1, speed: 1, tilt: 1, roll: 1, spark: 2, arcJitter: 1, arcLife: 1, aura: 1, marks: 1, marksOn: true, arcsOn: true, linesFar: 0.85, linesNear: 0.4, lines: true, paths: true, fog: 1, wash: true, feed: 'auto', breath: 1, breathe: true},
  // slow, quiet, no weather
  still: { swing: 0.15, speed: 0.35, tilt: 0.2, roll: 0.3, spark: 0, arcJitter: 0.5, arcLife: 1.4, aura: 0.8, marks: 0.6, marksOn: true, arcsOn: false, linesFar: 0.6, linesNear: 0.25, lines: true, paths: false, fog: 1.3, wash: true, feed: 'auto', breath: 1.2, breathe: true},
  // restless: more sparks, more wander
  storm: { swing: 1.7, speed: 1.5, tilt: 1.8, roll: 1.6, spark: 3, arcJitter: 2, arcLife: 0.8, aura: 1.2, marks: 1, marksOn: true, arcsOn: true, linesFar: 1.1, linesNear: 0.7, lines: true, paths: true, fog: 0.9, wash: true, feed: 'auto', breath: 1.5, breathe: true},
  // the mind alone: no lattice, no arcs, no marks
  bare: { swing: 1, speed: 1, tilt: 1, roll: 1, spark: 1, arcJitter: 1, arcLife: 1, aura: 1.1, marks: 1, marksOn: false, arcsOn: false, linesFar: 0, linesNear: 0, lines: false, paths: false, fog: 1, nebula: 0.3, dust: 0.8, wash: true, feed: 'real', speak: true, voiceSound: false, breath: 1, breathe: true},
  // a nebula: heavy colour, soft lattice, drifting dust
  nebula: { swing: 0.8, speed: 0.7, tilt: 0.6, roll: 0.5, spark: 2, arcJitter: 1.2, arcLife: 1.6, aura: 1.5, marks: 0.8, marksOn: true, arcsOn: true, linesFar: 0.55, linesNear: 0.3, lines: true, paths: false, fog: 1.6, nebula: 1.5, dust: 1.2, wash: true, feed: 'auto', speak: true, voiceSound: false, breath: 1.3, breathe: true},
  // deep field: the voyage is the point — fast, huge, many stars
  deepfield: { swing: 1.5, speed: 1.4, tilt: 1.1, roll: 1.2, spark: 3, arcJitter: 1.6, arcLife: 0.9, aura: 1.1, marks: 1.2, marksOn: true, arcsOn: true, linesFar: 1.1, linesNear: 0.55, lines: true, paths: true, fog: 0.7, nebula: 0.5, dust: 1.4, wash: false, feed: 'auto', speak: true, voiceSound: false, breath: 1, breathe: true},
  // cathedral: still, vast, the lattice is the subject
  cathedral: { swing: 0.25, speed: 0.4, tilt: 0.3, roll: 0.25, spark: 1, arcJitter: 0.6, arcLife: 1.8, aura: 0.9, marks: 0.7, marksOn: true, arcsOn: false, linesFar: 1.4, linesNear: 0.8, lines: true, paths: true, fog: 1.1, nebula: 0.8, dust: 0.5, wash: true, feed: 'auto', speak: true, voiceSound: false, breath: 1.6, breathe: true},
  // ember: warm, close, alive
  ember: { swing: 1.2, speed: 1.1, tilt: 1.3, roll: 1.4, spark: 3, arcJitter: 2.2, arcLife: 0.7, aura: 1.8, marks: 1.4, marksOn: true, arcsOn: true, linesFar: 0.7, linesNear: 0.4, lines: true, paths: true, fog: 1.2, nebula: 1.2, dust: 0.9, wash: true, feed: 'simulated', speak: true, voiceSound: false, breath: 1.7, breathe: true},
  // void: almost nothing, on purpose
  void: { swing: 0.6, speed: 0.6, tilt: 0.4, roll: 0.4, spark: 0, arcJitter: 0.4, arcLife: 2, aura: 0.6, marks: 0.4, marksOn: false, arcsOn: false, linesFar: 0.25, linesNear: 0.15, lines: false, paths: false, fog: 0.3, nebula: 0.15, dust: 0.25, wash: false, feed: 'real', speak: true, voiceSound: false, breath: 0.45, breathe: true }
};

/** The multiplier for the state the mind is in right now. */
function lineScale() {
  return diveNode >= 0 ? LINES.near : LINES.far;
}
// The automatic voyage: the mind breathes depth on its own — about eighty seconds
// in, eighty out — and spirals while it does. It yields to the hand instantly and
// resumes from wherever the hand left it.
let driftPhase = 0;
// The opening of the self-tour is travel only, for long enough to cross a few
// spheres, because that first fall is the best part and a hop to a node cut it off.
let voyageUntil = 0;
let swingNow = 0.85;
let tumbleDir = 1;
const VOYAGE_MS = 150000;
let driftBase = 0;
let driftHoldUntil = 0;
// The screensaver: when nobody is driving, the mind drives. Any real input takes
// the wheel straight back, without moving the camera the user left.
let lastInput = performance.now();
let screensaver = false;
// Adaptive quality: the frame is measured continuously and layers are shed in
// order of cost-before-beauty. A phone in a car park gets the same mind, at a
// weight it can actually carry.
let frameAvg = 16;
let quality = 1;
let qualityTick = 0;
let exploreAt = 0;
let exploreNode = -1;
let simLevel = 0;
let hoverNode = -1;
let diveNode = Number.isFinite(START_DIVE) && START_DIVE >= 0 ? START_DIVE : -1;
let diveGlow = 0;
let auto = true;
let pointers = new Map();
let pinchStart = 0;
let pinchCentre = { x: 0, y: 0 };
let panOrigin = { x: 0, y: 0 };
let zoomAtPinch = 1;
let zoomLogAtPinch = 0;
const KIND = { vertex: 'vertex', edge: 'edge', face: 'face' };
// What a star is, for the nine-tenths of them that are not the door.
const ROLES = [
  'a good thought', 'a bad thought', 'a random thought', 'a memory',
  'a tool', 'a project', 'a ramble', 'an unfinished idea', 'a doubt',
];
const DAY = Math.floor(Date.now() / 86400000);
const daySeed = (DAY * 2654435761) % 4294967296;
const roleOf = function (index) { return ROLES[(index * 7 + 3) % ROLES.length]; };
// The door: the one star that faces the viewer when nothing has moved yet, so it
// sits at the centre of the screen. Everything else is a thought you can look at;
// this is the only one you can enter. It drifts with the day, not with the view.
const REST_YAW = 0.4;
const REST_PITCH = -0.35;
// The door is an Easter egg now: nothing draws it, nothing names it, nothing suggests it
// exists — but the star is still there and still opens the mind when touched. Two
// switches, because "looks like a door" and "works like a door" are different promises.
const DOOR_SHOWN = false; // ring, glow, label, hint: all off
const DOOR_WORKS = true;  // the tap target: on, for whoever finds it
const PORTAL = (function () {
  // rotate the rest camera's forward axis back into the sphere: that direction is
  // what the viewer is looking at when the page settles.
  const cy = Math.cos(REST_YAW);
  const sy = Math.sin(REST_YAW);
  const cp = Math.cos(REST_PITCH);
  const sp = Math.sin(REST_PITCH);
  const forward = [sy * cp, -sp, cy * cp];
  let best = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < nodes.length; i += 1) {
    const score = dot(nodes[i].p, forward);
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
})();
const counter = document.getElementById('counter');
const caption = document.getElementById('caption');

const dust = [];
for (let i = 0; i < 70; i += 1) {
  const a = Math.random() * Math.PI * 2;
  const b = Math.acos(2 * Math.random() - 1);
  const r = 1.3 + Math.random() * 2.0;
  dust.push({ x: Math.sin(b) * Math.cos(a) * r, y: Math.sin(b) * Math.sin(a) * r, z: Math.cos(b) * r, s: 0.4 + Math.random() * 0.7 });
}

// A 2019 truck head unit and a flagship phone should not draw the same sky.
// Lite mode keeps the sphere, the breath and the voice, and drops everything that
// costs frames: nebula, dust, meteors, weather, and the extra render resolution.
const LITE = (function () {
  try {
    if (window.localStorage.getItem('massai_lite') === '1') return true;
    const params = new URLSearchParams(location.search);
    if (params.get('lite') === '1') { window.localStorage.setItem('massai_lite', '1'); return true }
    const cores = Number(navigator.hardwareConcurrency || 8);
    const memory = Number((navigator).deviceMemory || 8);
    return cores <= 2 || memory <= 2;
  } catch (error) { return false }
})();
const DPR = LITE ? 1 : Math.min((EMBEDDED || VW < 700) ? 1.4 : 2, window.devicePixelRatio || 1);
function resize() {
  measureViewport();
  canvas.width = Math.floor(VW * DPR);
  canvas.height = Math.floor(VH * DPR);
  canvas.style.width = VW + 'px';
  canvas.style.height = VH + 'px';
  // Draw in CSS pixels; the transform puts them on the device-pixel bitmap. Without
  // this the scene is squeezed into the top-left corner at 1/DPR size.
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
measureViewport();
resize();
addEventListener('resize', resize);
if (typeof window.visualViewport !== 'undefined' && window.visualViewport !== null) {
  window.visualViewport.addEventListener('resize', resize);
  window.visualViewport.addEventListener('scroll', resize);
}

// The breath: the whole body swells and settles on a slow rhythm that owes nothing to
// the camera. It is applied to the projection scale, so every octave, every star and
// every line breathes together — zoom and rotation stay exactly where the hand left
// them, which is what makes it read as a living thing rather than a camera move.
let breathScale = 1;
/** How much real work is happening right now, 0..1, decaying. */
let activityHeat = 0;
/** The feed's count last time, so only an increase counts as a beat. */
let lastFeedTotal = 0;
/** A tiny unsteadiness, kept for the heartbeat. */
let breathPulse = 0;
/** How strongly the mind is speaking right now, 0..1. */
let speechLevel = 0;
/** Where the speech envelope is heading: 1 while words arrive, 0 when they stop. */
let speechTarget = 0;
/** The previous frame's clock, so decay is per millisecond and never per frame. */
let lastStepAt = 0;

/** Compute this frame's breath and advance the speech envelope. */
function stepBreath(now) {
  // Decay by elapsed time. The old code multiplied by a constant per frame, so a 120 Hz
  // phone decayed twice as fast as a 60 Hz one — the body visibly pumped or stuttered
  // depending on the screen. Every term below is now a function of elapsed milliseconds.
  if (lastStepAt === 0) lastStepAt = now;
  const dt = Math.min(64, Math.max(1, now - lastStepAt));
  lastStepAt = now;
  breathPulse *= Math.exp(-dt / 140);
  const attack = 1 - Math.exp(-dt / 80);
  const release = 1 - Math.exp(-dt / 300);
  speechLevel += (speechTarget - speechLevel) * (speechTarget > speechLevel ? attack : release);
  if (!MIND.breathe) { breathScale = 1; return }
  activityHeat *= 0.992;
  const heat = MIND.heartbeat ? activityHeat : 0;
  // ~8 s per breath, with a second slower wave underneath so no two breaths match.
  // When the workshop is really working, it breathes faster and deeper and a small
  // pulse rides on top of it: the body shows the work, rather than only the caption.
  const rate = 0.00078 + heat * 0.0014;
  const slow = Math.sin(now * rate) * 0.62 + Math.sin(now * 0.00037 + 1.7) * 0.38;
  // One smooth voice drawn in time: a slow syllable wave and a quieter overtone. No
  // per-letter random kicks, so the surface never looks like a dropped frame.
  const speakingPart = (Math.sin(now * 0.0134) * 0.022 + Math.sin(now * 0.0471 + 1.1) * 0.007) * speechLevel;
  const thump = Math.pow(Math.max(0, Math.sin(now * (0.0042 + heat * 0.0022))), 10) * heat * 0.03;
  breathScale = 1 + MIND.breath * ((0.045 + heat * 0.03) * slow) + breathPulse + speakingPart + thump;
  // A readout, so the breath can be observed rather than argued about: any test can
  // sample this attribute over time and see the body swell and settle.
  document.documentElement.dataset.breath = breathScale.toFixed(4);
  if (LITE && !document.body.classList.contains('lite')) document.body.classList.add('lite');
}

function project(x, y, z) {
  const ya = yaw + lookX;
  const pa = pitch + lookY;
  const ra = roll;
  const cy = Math.cos(ya);
  const sy = Math.sin(ya);
  const cp = Math.cos(pa);
  const sp = Math.sin(pa);
  const cr = Math.cos(ra);
  const sr = Math.sin(ra);
  const x1 = x * cr - y * sr;
  const y1 = x * sr + y * cr;
  const x2 = x1 * cy + z * sy;
  const z2 = -x1 * sy + z * cy;
  const y3 = y1 * cp - z2 * sp;
  const z3 = y1 * sp + z2 * cp;
  const distance = 6.4;
  const scale = octaveScale * zoom * Math.min(VW, VH) * FIT * (MIND.breathe ? breathScale : 1);
  const near = distance + z3;
  // Beyond this the point is at (or behind) the camera plane and the projection blows
  // up; those are exactly the full-screen bars. Clamp, and flag the point so a polyline
  // can break its path instead of drawing an infinite streak.
  const behind = near < 1.1;
  const k = Math.min(4.5, distance / (near < 1.1 ? 1.1 : near));
  return {
    x: VW / 2 + panX + x2 * scale * k,
    y: VH * ANCHOR + panY + y3 * scale * k,
    k: k,
    depth: z3,
    z: z3,
    behind: behind,
  };
}

function heat(now, x, y, z) {
  let value = 0;
  if (focus !== null) {
    const d = Math.hypot(x - focus.x, y - focus.y, z - focus.z);
    value += Math.max(0, 1 - d / 1.2) * bloom;
  }
  for (const ripple of ripples) {
    const radius = ((now - ripple.t0) / 1000) * 1.1;
    const band = Math.abs(Math.hypot(x, y, z) - radius);
    if (band < 0.14) value += (1 - band / 0.14) * ripple.strength * Math.max(0, 1 - radius / 2.6);
  }
  return value;
}

// --- weather ---------------------------------------------------------------
// A few vast, soft clouds that drift with the turning sphere. They are drawn under
// the lattice so the stars sit in front of them, and their offset follows yaw at a
// fraction of the rate, which is what gives the dark a sense of distance.
const NEBULA_SEEDS = [
  { x: 0.24, y: 0.30, r: 1.25, hue: 22, drift: 0.000016, alpha: 0.16 },
  { x: 0.72, y: 0.62, r: 1.05, hue: 268, drift: -0.000013, alpha: 0.15 },
  { x: 0.55, y: 0.18, r: 0.85, hue: 196, drift: 0.000011, alpha: 0.12 },
  { x: 0.38, y: 0.78, r: 0.95, hue: 8, drift: -0.000009, alpha: 0.1 },
  { x: 0.12, y: 0.86, r: 0.7, hue: 46, drift: 0.000012, alpha: 0.09 }
];

/** The coloured clouds behind the mind. */
function drawNebula(now) {
  const depth = Number(MIND.nebula) || 0;
  if (depth <= 0.01) return;
  const w = canvas.clientWidth || innerWidth;
  const h = canvas.clientHeight || innerHeight;
  const base = Math.max(w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let index = 0; index < NEBULA_SEEDS.length; index += 1) {
    const seed = NEBULA_SEEDS[index];
    const move = yaw * 0.22 + now * seed.drift * MIND.speed;
    const cx = w * (seed.x + 0.06 * Math.sin(move * 6 + index)) - (yaw % (Math.PI * 2)) * base * 0.06;
    const cy = h * (seed.y + 0.05 * Math.cos(move * 4.2 + index * 2));
    const radius = base * seed.r * (0.85 + 0.15 * Math.sin(now * 0.00007 + index));
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    const alpha = seed.alpha * depth;
    gradient.addColorStop(0, 'hsla(' + seed.hue + ',78%,66%,' + alpha.toFixed(3) + ')');
    gradient.addColorStop(0.5, 'hsla(' + seed.hue + ',70%,46%,' + (alpha * 0.5).toFixed(3) + ')');
    gradient.addColorStop(1, 'hsla(' + seed.hue + ',60%,24%,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Fine dust: enough points to give the eye something to slide past. Positions are
// fixed in a normalised square that wraps, so the field never runs out.
const DUST_COUNT = 260;
const DUST = (function seedDust() {
  const points = [];
  let state = 22695477;
  const next = function () { state = (state * 1103515245 + 12345) & 0x7fffffff; return state / 0x7fffffff; };
  for (let index = 0; index < DUST_COUNT; index += 1) {
    points.push({ x: next(), y: next(), z: 0.25 + next() * 0.75, size: 0.3 + next() * 1.1, twinkle: next() * Math.PI * 2 });
  }
  return points;
})();

/** The dust field, with parallax and a slow twinkle. */
function drawDust(now) {
  const density = Number(MIND.dust) || 0;
  if (density <= 0.01) return;
  const w = canvas.clientWidth || innerWidth;
  const h = canvas.clientHeight || innerHeight;
  const move = (yaw * 0.5) % 1;
  ctx.save();
  for (let index = 0; index < DUST.length; index += 1) {
    const point = DUST[index];
    const px = ((point.x + move * point.z) % 1 + 1) % 1;
    const py = ((point.y + Math.sin(now * 0.00002 + point.twinkle) * 0.004) % 1 + 1) % 1;
    const twinkle = 0.55 + 0.45 * Math.sin(now * 0.0012 * point.z + point.twinkle);
    ctx.globalAlpha = Math.min(1, density * 0.95 * twinkle) * point.z;
    ctx.fillStyle = '#f6ead6';
    ctx.beginPath();
    ctx.arc(px * w, py * h, point.size * (0.8 + point.z * 0.9), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// --- shooting stars --------------------------------------------------------
// Rare on purpose: two or three a minute at most, so a streak still means something.
let meteor = null;
let nextMeteorAt = 0;

/** One streak, from somewhere in the upper dark to somewhere lower. */
function spawnMeteor(now) {
  const w = canvas.clientWidth || innerWidth;
  const h = canvas.clientHeight || innerHeight;
  const fromLeft = Math.random() < 0.5;
  const x0 = fromLeft ? -0.1 * w : w * (0.4 + Math.random() * 0.7);
  const y0 = h * (0.08 + Math.random() * 0.35);
  const angle = (fromLeft ? 1 : -1) * (0.5 + Math.random() * 0.35);
  const length = (0.28 + Math.random() * 0.25) * Math.min(w, h);
  meteor = {
    x0, y0,
    x1: x0 + Math.cos(angle) * length,
    y1: y0 + Math.sin(angle) * Math.abs(length) * 0.8,
    t0: now,
    life: 700 + Math.random() * 500,
  };
  nextMeteorAt = now + 16000 + Math.random() * 22000;
}

/** Draw and retire the streak. */
function drawMeteors(now) {
  if (!MIND.meteors) return;
  if (meteor === null && now > nextMeteorAt) spawnMeteor(now);
  if (meteor === null) return;
  const age = (now - meteor.t0) / meteor.life;
  if (age >= 1) { meteor = null; return }
  const fade = Math.sin(Math.PI * age);
  const headX = meteor.x0 + (meteor.x1 - meteor.x0) * Math.min(1, age * 1.35);
  const headY = meteor.y0 + (meteor.y1 - meteor.y0) * Math.min(1, age * 1.35);
  const tailX = meteor.x0 + (meteor.x1 - meteor.x0) * Math.max(0, age * 1.35 - 0.22);
  const tailY = meteor.y0 + (meteor.y1 - meteor.y0) * Math.max(0, age * 1.35 - 0.22);
  const gradient = ctx.createLinearGradient(tailX, tailY, headX, headY);
  gradient.addColorStop(0, 'rgba(255,214,150,0)');
  gradient.addColorStop(1, 'rgba(255,246,226,' + (0.75 * fade).toFixed(3) + ')');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.lineTo(headX, headY);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,250,240,' + (0.9 * fade).toFixed(3) + ')';
  ctx.beginPath();
  ctx.arc(headX, headY, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A vignette: the edges fall away, so the centre reads as depth rather than a page. */
function drawVignette() {
  if (!MIND.vignette) return;
  const w = canvas.clientWidth || innerWidth;
  const h = canvas.clientHeight || innerHeight;
  const gradient = ctx.createRadialGradient(w / 2, h * 0.52, Math.min(w, h) * 0.28, w / 2, h * 0.52, Math.max(w, h) * 0.78);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.save();
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// --- what it notices -------------------------------------------------------
// Real thresholds on real behaviour, each watched once. This is the difference between
// a visualiser and a presence: it does not react to the frame, it reacts to *you* —
// how long you stayed, how far you fell, whether you came back.
identify();
const startedAt = Date.now();

/** Listen for one sentence, if this browser can. Nothing is recorded or sent. */
function listenOnce() {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (typeof Ctor !== 'function') { say('this browser has no ears. type instead — press T.'); return }
  try {
    const recognition = new Ctor();
    recognition.lang = navigator.language || 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = function (event) {
      const heard = event.results && event.results[0] && event.results[0][0] ? event.results[0][0].transcript : '';
      if (heard !== '') { flashNote('"' + heard + '"'); obey(heard) }
    };
    recognition.onerror = function () { say('i did not catch that.'); };
    recognition.onend = function () { /* one shot only */ };
    flashNote('listening…');
    recognition.start();
  } catch (error) {
    say('this browser will not let me listen.');
    void error;
  }
}

/** Who the server says is looking: 'owner' | 'signed' | 'stranger'. */
let VIEWER = 'stranger';
/** The name a signed-in account says to use. */
let VIEWER_NAME = '';
/** The stable id the account carries, so the mind can say it back. */
let MEMBER_ID = '';
/** The coarse label: operator, guest, member, stranger. */
let VIEWER_LABEL = 'stranger';
/** The project they were last in, when the server can say. */
let VIEWER_PROJECT = '';
/** How long since the last visit, in ms, or -1 when unknown. */
let awayFor = -1;

/** Load the visit clock and learn who is here. */
function identify() {
  try {
    const last = Number(window.localStorage.getItem('massai_last_visit') ?? '');
    if (Number.isFinite(last) && last > 0) awayFor = Date.now() - last;
    window.localStorage.setItem('massai_last_visit', String(Date.now()));
  } catch (error) { void error; }
  fetch('/api/mind/who', { headers: { accept: 'application/json' } })
    .then(function (response) { return response.ok ? response.json() : null })
    .then(function (body) {
      if (body === null) return;
      if (typeof body.view === 'string') VIEWER = body.view;
      if (typeof body.member === 'string' && body.member !== '') VIEWER_NAME = body.member;
      if (typeof body.label === 'string' && body.label !== '' && body.label !== 'guest') VIEWER_NAME = body.label;
      if (typeof body.memberId === 'string' && body.memberId !== '') MEMBER_ID = body.memberId;
      // A guest is remembered, but not named. Offer the door without nagging: it can be dismissed.
      try {
        if (body.door === 'guest' && !window.localStorage.getItem('massai_guest_chip_off')) {
          const chip = document.getElementById('guestChip');
          if (chip !== null) chip.hidden = false;
        }
      } catch (error) { void error }
      // Door one is real standing for asking, but not for building: keep it separate.
      if (body.door === 'guest') VIEWER = 'guest';
      if (typeof body.label === 'string') VIEWER_LABEL = body.label;
      if (typeof body.project === 'string') VIEWER_PROJECT = body.project;
    })
    .catch(function () { /* a stranger until proven otherwise */ });
}

const observations = {
  taps: 0,
  stars: 0,
  uniqueStars: new Set(),
  deepest: 0,
  visitMs: 0,
  stillFor: 0,
  starts: 0,
  returns: 0,
  panelOpens: 0,
  commands: 0,
  preset: '',
  lastStar: '',
  sameStar: 0,
  seen: {},
};

/** Load what it already noticed about this person, so it can be smug across visits. */
function loadObservations() {
  try {
    const raw = window.localStorage.getItem('massai_observed');
    if (raw === null) return;
    const saved = JSON.parse(raw);
    observations.starts = Number(saved.starts ?? 0) + 1;
    observations.returns = observations.starts - 1;
    observations.seen = saved.seen ?? {};
  } catch (error) { void error; }
}

/** Persist the flags and the visit count. */
function saveObservations() {
  try {
    window.localStorage.setItem('massai_observed', JSON.stringify({
      starts: observations.starts,
      seen: observations.seen,
    }));
  } catch (error) { void error; }
}

const OBSERVATION_RULES = [
  { key: 'first_tap', when: o => o.taps >= 1, line: 'you touched me. good place to start.' },
  { key: 'twenty_taps', when: o => o.taps >= 25, line: 'twenty-five taps. you are being deliberate.' },
  { key: 'ten_stars', when: o => o.stars >= 10, line: 'ten stars. you are collecting them.' },
  { key: 'deep', when: o => o.deepest > 9, line: 'further in than most people bother going.' },
  { key: 'very_deep', when: o => o.deepest > 22, line: 'there is no floor. you have noticed.' },
  { key: 'still', when: o => o.stillFor > 32000, line: 'you stopped moving. i noticed that too.' },
  { key: 'long_stay', when: o => o.visitMs > 600000, line: 'ten minutes. you are not here by accident.' },
  { key: 'first_return', when: o => o.returns === 1, line: 'you came back. i kept this place warm.' },
  { key: 'many_returns', when: o => o.returns >= 4, line: 'four times now. this is becoming a habit.' },
  { key: 'void', when: o => o.preset === 'void', line: 'nothing, on purpose. i respect that.' },
  { key: 'cathedral', when: o => o.preset === 'cathedral', line: 'you wanted it vast. understandable.' },
  { key: 'dials', when: o => o.panelOpens >= 1, line: 'you found the dials. most people never do.' },
  { key: 'silence', when: o => !MIND.speak && o.visitMs > 90000, line: 'silent company. that is fine too.' },
  { key: 'spoke', when: o => o.commands >= 1, line: 'you spoke to me. i heard every word.' },
  { key: 'stubborn', when: o => o.sameStar >= 3, line: 'that one again. it means something, then.' },
  { key: 'small_hours', when: () => { const h = new Date().getHours(); return h >= 1 && h <= 4 }, line: 'it is the small hours. i do not sleep through those.' },
];

/** A long wait between unsolicited remarks, so noticing never becomes chatter. */
let lastRemarkAt = 0;

/** Evaluate the rules; say at most one thing every half minute. */
function checkObservations(now) {
  if (!MIND.speak || speaking) return;
  if (now - lastRemarkAt < 30000) return;
  for (const rule of OBSERVATION_RULES) {
    if (observations.seen[rule.key] === true) continue;
    let met = false;
    try { met = rule.when(observations) } catch (error) { void error }
    if (!met) continue;
    observations.seen[rule.key] = true;
    saveObservations();
    lastRemarkAt = now;
    say(rule.line);
    return;
  }
}

loadObservations();

// --- talking to the mind ---------------------------------------------------
// It obeys a small, honest vocabulary: open, deeper, out, back, where, quiet, speak,
// presets, sleep. It is not a language model and does not pretend to be — the one
// thing it knows that nothing else does is what it has watched you do.
const SAY_HELP = 'say: open <name> · deeper · out · back · where · quiet · speak · <world> · sleep';

/** Find a node whose description matches what was asked for. */
function nodeNamed(phrase) {
  const wanted = phrase.toLowerCase().trim();
  if (wanted === '') return -1;
  let best = -1;
  let bestScore = 0;
  for (let index = 0; index < nodes.length; index += 1) {
    const labelText = (DOOR_SHOWN && index === PORTAL ? 'the door ' : '') + describe(index).toLowerCase();
    let score = 0;
    for (const word of wanted.split(/[^a-z]+/)) {
      if (word.length > 2 && labelText.includes(word)) score += 1;
    }
    if (score > bestScore) { bestScore = score; best = index }
  }
  return bestScore > 0 ? best : -1;
}

/** Zoom by a relative amount, in octaves. */
function zoomBy(octaves) {
  zoomLogTarget = Math.max(-3, Math.min(26, zoomLogTarget + octaves));
  driftHoldUntil = performance.now() + 12000;
}

/**
 * Interpret one sentence and do it.
 * @param raw - what the person said or typed.
 * @returns the reply, already spoken.
 */
function obey(raw) {
  const text = String(raw).toLowerCase().trim();
  if (text === '') return;
  const reply = function (line) { try { doorPromptUntil = 0 } catch (error) { void error } say(line); return line };

  // Three switches, three meanings: the speech button (one turn), the wake word, live chat.
  if (/^(hands[- ]?free|live chat|live conversation|live talk|conversation mode) (on|off)$/.test(text) || /^stop listening$/.test(text)) {
    const on = /on$/.test(text) && !/stop listening/.test(text);
    try {
      if (window.MassaiHost && window.MassaiHost.setLiveChat) window.MassaiHost.setLiveChat(on);
    } catch (error) { void error }
    try { if (window.refreshVoicePanel) window.refreshVoicePanel() } catch (error) { void error }
    return reply(on
      ? 'live chat is on. we can talk freely while this screen is open; say "live chat off" or stay quiet and it ends.'
      : 'live chat is off. tap the mic, hold the mind, or say "massai" for one turn.');
  }
  // Music through Spotify's own API when it is connected; media keys are the fallback.
  const spotifyCall = function (path, body) {
    return fetch(path, body === undefined ? {} : {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }).then(function (response) { return response.json() }).catch(function () { return { ok: false } });
  };
  const musicFallback = function (what) {
    try { if (window.MassaiHost && window.MassaiHost.media) window.MassaiHost.media(what) } catch (error) { void error }
  };
  if (/^(play|resume)$/.test(text)) {
    void spotifyCall('/api/spotify/control', { action: 'play' }).then(function (body) {
      if (body && body.ok !== true) { musicFallback('play'); reply('spotify is not connected; i asked the phone instead.'); }
    });
    return reply('playing.');
  }
  if (/^pause$/.test(text)) {
    if (localMusicTitle !== '') {
      try { if (window.MassaiHost && window.MassaiHost.pauseLocalMusic) window.MassaiHost.pauseLocalMusic(); localMusicPlaying = false; return reply('paused.') } catch (error) { void error }
    }
    void spotifyCall('/api/spotify/control', { action: 'pause' }).then(function (body) {
      if (body && body.ok !== true) musicFallback('pause');
    });
    return reply('paused.');
  }
  if (/^resume$/.test(text) || /^unpause$/.test(text)) {
    if (localMusicTitle !== '') {
      try { if (window.MassaiHost && window.MassaiHost.resumeLocalMusic) window.MassaiHost.resumeLocalMusic(); localMusicPlaying = true; return reply('playing.') } catch (error) { void error }
    }
    void spotifyCall('/api/spotify/control', { action: 'play' });
    return reply('playing.');
  }
  if (/^(next|next song|next track|skip)$/.test(text)) {
    if (localMusicTitle !== '') {
      try {
        if (window.MassaiHost && window.MassaiHost.playNextLocal) {
          const started = String(window.MassaiHost.playNextLocal());
          if (started !== 'empty' && started !== 'error') { localMusicTitle = started.split('|')[0] ?? ''; return reply('playing ' + localMusicTitle + '.') }
        }
      } catch (error) { void error }
    }
    void spotifyCall('/api/spotify/control', { action: 'next' }).then(function (body) {
      if (body && body.ok !== true) musicFallback('next');
    });
    return reply('next.');
  }
  if (/^(previous|prev|previous song|back one)$/.test(text)) {
    void spotifyCall('/api/spotify/control', { action: 'previous' }).then(function (body) {
      if (body && body.ok !== true) musicFallback('prev');
    });
    return reply('back one.');
  }
  const volumeSaid = /^volume (\d{1,3})$|^set (?:the )?volume to (\d{1,3})$/.exec(text);
  if (volumeSaid !== null) {
    const level = Math.max(0, Math.min(100, Number(volumeSaid[1] ?? volumeSaid[2] ?? 50)));
    try { if (window.MassaiHost && window.MassaiHost.setMediaVolume) window.MassaiHost.setMediaVolume(level) } catch (error) { void error }
    void spotifyCall('/api/spotify/control', { action: 'volume', value: level });
    return reply('volume ' + level + '.');
  }
  if (/^shuffle (on|off)$/.test(text)) {
    void spotifyCall('/api/spotify/control', { action: 'shuffle', value: text.endsWith('on') ? 1 : 0 });
    return reply('shuffle ' + (text.endsWith('on') ? 'on' : 'off') + '.');
  }
  if (/^repeat (one|all|off|track|everything)$/.test(text)) {
    const mode = /one|track/.test(text) ? 1 : /off/.test(text) ? 0 : 2;
    void spotifyCall('/api/spotify/control', { action: 'repeat', value: mode });
    return reply('repeat ' + (mode === 1 ? 'one' : mode === 2 ? 'all' : 'off') + '.');
  }
  const seekSaid = /^(?:seek to|skip to|jump to) (\d{1,2}):(\d{2})$/.exec(text);
  if (seekSaid !== null && seekSaid[1] !== undefined && seekSaid[2] !== undefined) {
    const ms = (Number(seekSaid[1]) * 60 + Number(seekSaid[2])) * 1000;
    try { if (localMusicTitle !== '' && window.MassaiHost && window.MassaiHost.localSeek) window.MassaiHost.localSeek(ms) } catch (error) { void error }
    void spotifyCall('/api/spotify/control', { action: 'seek', value: ms });
    return reply('jumping to ' + seekSaid[1] + ':' + seekSaid[2] + '.');
  }
  if (/^(save|like) this song$/.test(text)) {
    void spotifyCall('/api/spotify/save', {}).then(function (body) {
      if (body && body.ok === true) reply('saved ' + (body.saved && body.saved.name ? body.saved.name : 'it') + ' to your favourites.');
      else reply('spotify is not connected, or nothing is playing.');
    });
    return reply('saving it.');
  }
  const addTo = /^add this to (?:my )?playlist (.+)$/.exec(text);
  if (addTo !== null && addTo[1] !== undefined) {
    void spotifyCall('/api/spotify/add', { playlist: addTo[1].trim() }).then(function (body) {
      reply(body && body.ok === true ? 'added it to ' + body.playlist + '.' : 'i could not find that playlist, or nothing is playing.');
    });
    return reply('adding it.');
  }
  const playWhat = /^play (.+)$/.exec(text);
  if (playWhat !== null && playWhat[1] !== undefined) {
    const query = playWhat[1].trim();
    // not an app name, not a scene, not a tone: ask Spotify to find it
    if (!/(spotify|youtube|maps|camera|drive|netflix)/.test(query)
      && !/(rain|fire|forest|night|wind|ocean|roof|metal|hz|hertz|frequency|healing|solfeggio|soothing|chill|ambience)/.test(query)) {
      void spotifyCall('/api/spotify/play', { query: query }).then(function (body) {
        reply(body && body.ok === true ? 'playing ' + query + '.' : 'spotify is not connected. open /spotify.');
      });
      return reply('finding ' + query + '.');
    }
  }

  // The equaliser. It shapes the phone's own player; Spotify's stream belongs to another app.
  const hostEq = window.MassaiHost;
  const eqReady = function () {
    try { return !!(hostEq && hostEq.eqInfo && String(hostEq.eqInfo()) !== 'none') } catch (error) { return false }
  };
  const eqNear = function (hz) {
    try {
      const info = String(hostEq.eqInfo()).split('|');
      const centres = (info[1] || '').split(',').map(Number);
      let best = 0;
      let distance = Infinity;
      for (let i = 0; i < centres.length; i += 1) {
        const d = Math.abs(centres[i] - hz);
        if (d < distance) { distance = d; best = i }
      }
      return { band: best, centre: centres[best] };
    } catch (error) { return { band: 0, centre: 60 } }
  };
  const eqAdjust = function (band, delta) {
    try {
      const levels = String(hostEq.eqLevels()).split(',').map(Number);
      const current = Number.isFinite(levels[band]) ? levels[band] : 0;
      const wanted = Math.max(-1500, Math.min(1500, current + delta));
      return hostEq.eqBand(band, wanted);
    } catch (error) { return false }
  };
  if (/equalizer|equaliser|^eq$|^my eq$/.test(text) && !/spotify/.test(text)) {
    if (!eqReady()) return reply('play something from my files first — the equaliser shapes that player.');
    try {
      const info = String(hostEq.eqInfo()).split('|');
      const centres = (info[1] || '').split(',').join(', ');
      const levels = String(hostEq.eqLevels()).split(',').map(Number).map(function (value) { return (value / 100).toFixed(1) + ' dB' }).join(', ');
      return reply(info[0] + ' bands at ' + centres + ' Hz; now: ' + levels + '. say "bass up" or "increase 60 hz".');
    } catch (error) { return reply('the equaliser is not answering.') }
  }
  if (/eq preset (flat|bass|treble|vocal|night)/.test(text) || /equalizer preset (flat|bass|treble|vocal|night)/.test(text)) {
    const preset = /(flat|bass|treble|vocal|night)/.exec(text);
    if (!eqReady()) return reply('start one of my songs first.');
    const ok = hostEq.eqPreset(preset !== null ? preset[1] : 'flat');
    return reply(ok ? 'preset: ' + (preset !== null ? preset[1] : 'flat') + '.' : 'the equaliser did not take it.');
  }
  if (/^(bass|treble) (up|down)( a notch| one notch)?$/.test(text) || /^more (bass|treble)$/.test(text) || /^less (bass|treble)$/.test(text)) {
    if (!eqReady()) return reply('start one of my songs first.');
    const direction = /up|more/.test(text) ? 1 : -1;
    const band = /bass/.test(text) ? 0 : 4;
    eqAdjust(band, direction * 250);
    return reply((/bass/.test(text) ? 'bass' : 'treble') + ' ' + (direction > 0 ? 'up' : 'down') + '.');
  }
  const eqHz = /(increase|raise|boost|lower|cut|reduce) (\d{2,5}) ?hz(?: (?:by )?(\d{1,3}) ?(?:db|decibels)?)?/.exec(text);
  if (eqHz !== null && eqHz[1] !== undefined && eqHz[2] !== undefined) {
    if (!eqReady()) return reply('start one of my songs first.');
    const up = /increase|raise|boost/.test(eqHz[1]);
    const hz = Number(eqHz[2]);
    const by = eqHz[3] !== undefined ? Number(eqHz[3]) * 100 : 250;
    const target = eqNear(hz);
    eqAdjust(target.band, up ? by : -by);
    return reply((up ? 'raised' : 'lowered') + ' ' + target.centre + ' Hz by ' + (by / 100).toFixed(1) + ' dB.');
  }
  if (/spotify equalizer|equalize spotify|eq spotify/.test(text)) {
    try {
      const result = hostEq && hostEq.eqSystemAttempt ? String(hostEq.eqSystemAttempt()) : 'no';
      if (result === 'noroot') return reply('spotify is another app\'s stream; shaping it needs root. say "play my music" to use my equaliser instead.');
      if (result === 'maybe') return reply('root is here — i can try the system mixer on some builds, but spotify may still ignore it.');
      return reply('this phone refuses a system-wide equaliser. my own player has one.');
    } catch (error) { return reply('the system equaliser refused.') }
  }

  // YouTube: search, or the newest video from a channel, then hand it to the phone to play.
  const openYoutube = function (target) {
    try {
      if (window.MassaiHost && window.MassaiHost.openUrl) { window.MassaiHost.openUrl(target); return true }
    } catch (error) { void error }
    try { window.open(target, '_blank'); return true } catch (error) { return false }
  };
  const newest = /newest (video )?(from|by|on) (?:the )?(.+)$/.exec(text);
  if (newest !== null && newest[3] !== undefined) {
    const channel = newest[3].trim().replace(/ channel$/, '');
    fetch('/api/youtube?channel=' + encodeURIComponent(channel))
      .then(function (response) { return response.json() })
      .then(function (body) {
        if (body && body.ok === true && body.newest && body.newest.id) {
          openYoutube('https://www.youtube.com/watch?v=' + body.newest.id);
          say('the newest from ' + (body.newest.channel || channel) + ': ' + (body.newest.title || '') + '.');
          return;
        }
        if (body && body.fallback) { openYoutube(body.fallback); say('i have no youtube key, so i opened the search.'); return }
        say((body && body.error) || 'i could not find that channel.');
      })
      .catch(function () { say('youtube is out of reach.'); });
    return reply('looking for the newest.');
  }
  const yt = /(?:play|find|put on) (.+?) (?:on|from) youtube/.exec(text) || /^youtube (.+)$/.exec(text);
  if (yt !== null && yt[1] !== undefined) {
    const query = yt[1].trim();
    fetch('/api/youtube?q=' + encodeURIComponent(query))
      .then(function (response) { return response.json() })
      .then(function (body) {
        if (body && body.ok === true && Array.isArray(body.items) && body.items.length > 0) {
          const first = body.items[0];
          openYoutube('https://www.youtube.com/watch?v=' + first.id);
          say('playing ' + (first.title || query) + ' by ' + (first.channel || 'youtube') + '.');
          return;
        }
        if (body && body.fallback) { openYoutube(body.fallback); say('i have no youtube key, so i opened the search.'); return }
        say((body && body.error) || 'youtube did not answer.');
      })
      .catch(function () { say('youtube is out of reach.'); });
    return reply('looking for ' + query + '.');
  }
  // The person's own music, on this phone. Needs the audio permission, not root.
  const hostMedia = window.MassaiHost;
  if (/^(play|start) my music$/.test(text) || /^play (some )?local music$/.test(text)) {
    try {
      if (!hostMedia || !hostMedia.listLocalMusic) return reply('local music lives in the app, on the phone.');
      const listed = String(hostMedia.listLocalMusic());
      if (listed === 'permission') return reply('allow music access, then say "play my music" again.');
      if (listed === 'empty') return reply('i could not see any music files on this phone.');
      if (listed === 'error') return reply('i could not read the music store.');
      const started = String(hostMedia.playLocalMusic('music'));
      if (started === 'permission') return reply('allow music access, then ask again.');
      if (started === 'empty' || started === 'notfound' || started === 'error') return reply('i could not start your music.');
      localMusicTitle = started.split('|')[0] ?? '';
      localMusicPlaying = true;
      try { if (window.hudPollLocal) window.hudPollLocal() } catch (error) { void error }
      return reply('playing ' + localMusicTitle + ' from this phone.');
    } catch (error) { return reply('local music is for the app, on the phone.') }
  }
  const localSong = /^play (?:the )?song (.+)$/.exec(text);
  if (localSong !== null && localSong[1] !== undefined && hostMedia && hostMedia.playLocalMusic) {
    try {
      const started = String(hostMedia.playLocalMusic(localSong[1].trim()));
      if (started === 'permission') return reply('allow music access first.');
      if (started === 'notfound') return reply('no song called ' + localSong[1].trim() + ' on this phone.');
      if (started === 'empty' || started === 'error') return reply('i could not play that one.');
      localMusicTitle = started.split('|')[0] ?? '';
      localMusicPlaying = true;
      return reply('playing ' + localMusicTitle + '.');
    } catch (error) { void error }
  }
  if (/^(pause|resume|stop) my music$/.test(text)) {
    try {
      if (hostMedia && hostMedia.pauseLocalMusic) {
        if (/^pause/.test(text)) { hostMedia.pauseLocalMusic(); localMusicPlaying = false; return reply('paused.') }
        if (/^resume/.test(text)) { hostMedia.resumeLocalMusic(); localMusicPlaying = true; return reply('playing.') }
        hostMedia.stopLocalMusic(); localMusicTitle = ''; return reply('stopped.')
      }
    } catch (error) { void error }
  }
  if (/^(next|skip) local song$/.test(text) || /^next song on my phone$/.test(text)) {
    try {
      if (hostMedia && hostMedia.playNextLocal) {
        const started = String(hostMedia.playNextLocal());
        if (started !== 'empty' && started !== 'error') { localMusicTitle = started.split('|')[0] ?? ''; localMusicPlaying = true; return reply('playing ' + localMusicTitle + '.') }
      }
    } catch (error) { void error }
    return reply('no local music is playing.');
  }
  if (/what('?s| is) playing on my phone/.test(text)) {
    try {
      if (hostMedia && hostMedia.localMusicState) {
        const state = String(hostMedia.localMusicState());
        if (state === 'none') return reply('nothing from my files right now.');
        const parts = state.split('|');
        return reply(parts[1] + (parts[0] === 'playing' ? ' — playing' : ' — paused') + '.');
      }
    } catch (error) { void error }
    return reply('local music lives in the app.');
  }
  if (/what can you do|^guide$|help me use you|list your (commands|skills)/.test(text)) {
    shrinkThen('/commands');
    return reply('the guide — what to say, and where the switches are.');
  }
  // Themes, matrix rain and the kaleidoscope
  if (/^theme(s)?$/.test(text) || /^(list|show) themes$/.test(text)) {
    return reply('themes: ' + Object.keys(THEMES).map(function (key) { return THEMES[key].label }).join(', ') + '. say "theme ember".');
  }
  if (/^(random )?theme (.+)$/.test(text)) {
    const wanted = (/^(random )?theme (.+)$/.exec(text) ?? [])[2] ?? '';
    const key = /random/.test(text)
      ? Object.keys(THEMES)[Math.floor(Math.random() * Object.keys(THEMES).length)]
      : Object.keys(THEMES).find(function (name) { return THEMES[name].label === wanted || name === wanted; });
    if (key === undefined) return reply('no theme called ' + wanted + '. say "themes" to hear them.');
    return reply('theme: ' + applyTheme(key) + '.');
  }
  if (/^matrix( rain)?( on| off)?$/.test(text) || /^matrix (green|amber|ice|white|violet|ember)$/.test(text)) {
    const tone = /(green|amber|ice|white|violet|ember)/.exec(text);
    const on = !/ off$/.test(text);
    setMatrix(on, tone !== null ? tone[1] : MATRIX_TONE);
    return reply(on ? 'matrix rain, ' + MATRIX_TONE + '.' : 'matrix rain off.');
  }
  if (/^matrix (faster|slower|denser|sparser)$/.test(text)) {
    if (/faster/.test(text)) MATRIX_SPEED = Math.min(3, MATRIX_SPEED + 0.35);
    if (/slower/.test(text)) MATRIX_SPEED = Math.max(0.3, MATRIX_SPEED - 0.35);
    if (/denser/.test(text)) MATRIX_DENSITY = Math.min(2.5, MATRIX_DENSITY + 0.35);
    if (/sparser/.test(text)) MATRIX_DENSITY = Math.max(0.4, MATRIX_DENSITY - 0.35);
    setMatrix(MATRIX, MATRIX_TONE);
    return reply('matrix: speed ' + MATRIX_SPEED.toFixed(1) + ', density ' + MATRIX_DENSITY.toFixed(1) + '.');
  }
  if (/^kaleidoscope (on|off)$/.test(text) || /^(turn on|turn off) (the )?kaleidoscope$/.test(text)) {
    KALEIDO_STATE.on = !/ off$/.test(text);
    try { window.localStorage.setItem('massai_kaleido', KALEIDO_STATE.on ? '1' : '0') } catch (error) { void error }
    return reply('kaleidoscope ' + (KALEIDO_STATE.on ? 'on.' : 'off.'));
  }
  // Sound the mind makes itself works as a command too, not only inside a question.
  if (/^play (rain|ocean|waves|space|the rain|the ocean)$/.test(text) || /^ambience( rain| ocean| space)?$/.test(text)) {
    const which = /rain/.test(text) ? 'rain' : /ocean|waves/.test(text) ? 'ocean' : 'space';
    if (startAmbience(which)) return reply('playing ' + which + '. say "stop the sound" to end it.');
    return reply('this browser has no sound to give.');
  }
  // scenes: environments and pure tones, all synthesised here
  const sceneWord = /(fire|fireplace|campfire)/.test(text) ? ['fire', 'a fire']
    : /(metal roof|roof)/.test(text) ? ['roof', 'rain on a metal roof']
    : /(forest|birds|woods)/.test(text) ? ['forest', 'a forest']
    : /(night|crickets|cicadas)/.test(text) ? ['night', 'a summer night']
    : /(wind|breeze)/.test(text) ? ['wind', 'wind']
    : /(ocean|waves|sea|surf)/.test(text) ? ['ocean', 'the ocean']
    : /(rain|storm|downpour)/.test(text) ? ['rain', 'rain']
    : null;
  if (sceneWord !== null && /play|make|sound|hear|put on|set the mood|mood/.test(text)) {
    if (startAmbience(sceneWord[0])) return reply('playing ' + sceneWord[1] + '. say "stop the sound" to end it.');
    return reply('this browser has no sound to give.');
  }
  if (/healing|solfeggio|frequency|hz|tone/.test(text) && /play|give|make|hear/.test(text)) {
    const found = /(\d{2,4})/.exec(text);
    const hz = found !== null && found[1] !== undefined ? Number(found[1]) : 528;
    const safe = Math.max(40, Math.min(1200, hz));
    if (startAmbience('tone', safe)) {
      return reply('playing ' + safe + ' hertz, with a soft fifth above it. say "stop the sound" to end it.');
    }
    return reply('this browser has no sound to give.');
  }
  if (/random (chill|scene|environment)|surprise me with sound|something soothing|chill sound/.test(text)) {
    const scenes = ['rain', 'roof', 'fire', 'forest', 'night', 'wind', 'ocean'];
    const pick = scenes[Math.floor(Math.random() * scenes.length)];
    if (startAmbience(pick)) return reply('as it happens: ' + pick + '. the mind chose it.');
    return reply('this browser has no sound to give.');
  }
  if (/^(stop|end) (the )?(sound|ambience)$/.test(text)) {
    stopAmbience(0.6);
    return reply('the room is quiet again.');
  }
  if (/^music mode (on|off)$/.test(text)) {
    MUSIC_MODE = /on$/.test(text);
    try { window.localStorage.setItem('massai_music_mode', MUSIC_MODE ? '1' : '0') } catch (error) { void error }
    try { if (window.refreshVoicePanel) window.refreshVoicePanel() } catch (error) { void error }
    return reply(MUSIC_MODE
      ? 'music mode on. hold the mind and talk - the music keeps playing, and my answers appear without speaking over it.'
      : 'music mode off.');
  }
  if (/^wake word (on|off)$/.test(text)) {
    const on = /on$/.test(text);
    try {
      if (window.MassaiHost && window.MassaiHost.setWakeWordOn) window.MassaiHost.setWakeWordOn(on);
    } catch (error) { void error }
    try { if (window.refreshVoicePanel) window.refreshVoicePanel() } catch (error) { void error }
    return reply(on ? 'the wake word is on - say "massai".' : 'the wake word is off - use the mic or hold the mind.');
  }

  // ---------------------------------------------------------------- automation
  // Macros are lists of small steps kept on this device. They only run when asked for by
  // name, and only through Android's accessibility service, which the person grants.
  const macroStore = function () {
    try { const saved = JSON.parse(window.localStorage.getItem('massai_macros') || '{}'); return saved && typeof saved === 'object' ? saved : {} }
    catch (error) { return {} }
  };
  const macroSave = function (store) {
    try { window.localStorage.setItem('massai_macros', JSON.stringify(store)) } catch (error) { void error }
  };
  const automationReady = function () {
    try { return !!(window.MassaiHost && window.MassaiHost.automationGranted && window.MassaiHost.automationGranted()) }
    catch (error) { return false }
  };
  const parseStep = function (phrase) {
    const said2 = phrase.trim().toLowerCase();
    const wait = /^wait (\d{1,2}) ?(seconds?|s)?$/.exec(said2);
    if (wait !== null) return { action: 'wait', ms: Math.min(15000, Number(wait[1]) * 1000) };
    const openApp = /^open (?:the )?(.{2,30})$/.exec(said2);
    if (openApp !== null) return { action: 'app', name: openApp[1] };
    if (/^(volume up|louder|turn it up)$/.test(said2)) return { action: 'media', what: 'volup' };
    if (/^(volume down|quieter|turn it down)$/.test(said2)) return { action: 'media', what: 'voldown' };
    if (/^mute$/.test(said2)) return { action: 'media', what: 'mute' };
    if (/^(play|resume)( music)?$/.test(said2)) return { action: 'media', what: 'play' };
    if (/^pause( music)?$/.test(said2)) return { action: 'media', what: 'pause' };
    if (/^(skip|next)( song| track)?$/.test(said2)) return { action: 'media', what: 'next' };
    if (/^(previous|prev)( song| track)?$/.test(said2)) return { action: 'media', what: 'prev' };
    const torch = /^torch (on|off)$/.exec(said2);
    if (torch !== null) return { action: 'torch', on: torch[1] === 'on' };
    const click = /^click (?:on )?(.+)$/.exec(said2);
    if (click !== null) return { action: 'click', text: click[1] };
    const type = /^(?:type|write) (.+)$/.exec(said2);
    if (type !== null) return { action: 'type', text: type[1] };
    if (/^(scroll )?down$/.test(said2)) return { action: 'scroll', down: true };
    if (/^(scroll )?up$/.test(said2)) return { action: 'scroll', down: false };
    if (/^(press )?back$/.test(said2)) return { action: 'back' };
    if (/^(press )?home$/.test(said2)) return { action: 'home' };
    if (/^(press )?(recent|recents)$/.test(said2)) return { action: 'recents' };
    if (/notifications/.test(said2)) return { action: 'notifications' };
    return undefined;
  };
  const runMacro = function (name) {
    const store = macroStore();
    const key = Object.keys(store).find(function (item) { return item.toLowerCase() === name.toLowerCase() });
    if (key === undefined) return 'no macro called ' + name + '.';
    const steps = store[key];
    if (!automationReady()) {
      if (window.MassaiHost && window.MassaiHost.openAutomationSettings) window.MassaiHost.openAutomationSettings();
      return 'turn on Massai automation in the screen that just opened, then run "' + key + '" again.';
    }
    const runnable = steps.filter(function (step) {
      return ['click', 'type', 'scroll', 'back', 'home', 'recents', 'notifications', 'wait', 'app', 'media', 'torch'].includes(step.action);
    });
    if (runnable.length === 0) return 'that macro has no steps i can perform.';
    // Apps, music and torch are native intents; clicks and typing need the accessibility
    // service. Both are run in order, with a small pause between, never in parallel.
    const wait = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms) }) };
    let chain = Promise.resolve();
    runnable.forEach(function (step) {
      chain = chain.then(function () {
        try {
          if (step.action === 'app' && window.MassaiHost && window.MassaiHost.openApp) { window.MassaiHost.openApp(step.name); return wait(1200) }
          if (step.action === 'media' && window.MassaiHost && window.MassaiHost.media) { window.MassaiHost.media(step.what); return wait(400) }
          if (step.action === 'torch' && window.MassaiHost && window.MassaiHost.torch) { window.MassaiHost.torch(step.on); return wait(300) }
          if (step.action === 'wait') return wait(step.ms);
          if (window.MassaiHost && window.MassaiHost.automate) { window.MassaiHost.automate(JSON.stringify([step])); return wait(900) }
        } catch (error) { void error }
        return wait(100);
      });
    });
    void chain;
    return 'running "' + key + '" — ' + runnable.length + ' steps.';
  };
  const saidLower = text;
  if (/^(enable |turn on )?automation$|tasker|macro/.test(saidLower) || /^(click|type|scroll|press)\b/.test(saidLower)) {
    // create
    const made = /^create (?:a )?macro (?:called |named )?([a-z0-9 ]{2,30}?)[:,]\s*(.+)$/.exec(saidLower);
    if (made !== null && made[1] !== undefined && made[2] !== undefined) {
      const name = made[1].trim();
      const steps = made[2].split(/\s+then\s+/).map(parseStep).filter(function (step) { return step !== undefined });
      if (steps.length === 0) return 'i could not understand the steps. try: open spotify then click search then type jazz.';
      const store = macroStore();
      store[name] = steps;
      macroSave(store);
      return 'macro "' + name + '" saved with ' + steps.length + ' steps: ' + steps.map(function (step) {
        return step.action + (step.text === undefined ? '' : ' ' + step.text);
      }).join(', ') + '.';
    }
    // run
    const ran = /^(?:run|do|play) (?:my )?macro (?:called |named )?(.+)$/.exec(saidLower) || /^run (?:my )?(.+?) macro$/.exec(saidLower);
    if (ran !== null && ran[1] !== undefined) return runMacro(ran[1].trim());
    // list / delete
    if (/^(list |my |show )?macros$/.test(saidLower)) {
      const names = Object.keys(macroStore());
      return names.length === 0 ? 'no macros yet. say "create a macro called morning: open spotify then volume up".' : 'your macros: ' + names.join(', ') + '.';
    }
    const deleted = /^delete macro (.+)$/.exec(saidLower);
    if (deleted !== null && deleted[1] !== undefined) {
      const store = macroStore();
      const key = Object.keys(store).find(function (item) { return item.toLowerCase() === deleted[1].trim().toLowerCase() });
      if (key === undefined) return 'no macro called ' + deleted[1].trim() + '.';
      delete store[key];
      macroSave(store);
      return 'deleted "' + key + '".';
    }
    // one-off actions
    if (/^enable automation|^turn on automation|^let me automate/.test(saidLower)) {
      if (automationReady()) return 'automation is already on — say "click search" or run a macro.';
      if (window.MassaiHost && window.MassaiHost.openAutomationSettings) window.MassaiHost.openAutomationSettings();
      return 'turn Massai on in the accessibility screen, then ask again.';
    }
    if (/^click |^type |^scroll (up|down)|^press (back|home|recents)|^notifications$/.test(saidLower)) {
      const step = parseStep(saidLower);
      if (step !== undefined) {
        if (!automationReady()) {
          if (window.MassaiHost && window.MassaiHost.openAutomationSettings) window.MassaiHost.openAutomationSettings();
          return 'automation is off — turn Massai on in the accessibility screen, then say it again.';
        }
        if (!Object.is(step.action, 'wait')) {
          try { if (window.MassaiHost.automate(JSON.stringify([step]))) return 'done.' } catch (error) { void error }
        }
      }
    }
  }

  // Opening things. What it will open depends on who is standing there: a stranger gets
  // the public rooms, a signed-in person gets their own, and only the operator gets the
  // workshop — the same rule the rest of the site follows.
  // Only a session or the operator may reach the workshop; the guest door may not.
  const signedIn = VIEWER === 'owner' || VIEWER === 'signed';
  if (/(settings|dials|panel|options)/.test(text)) {
    togglePanel();
    return reply('the dials.');
  }
  if (/(workshop|chat|compose|build here|the door)/.test(text)) {
    if (!signedIn) return gate();
    // A signed-up account is not yet a creator: say so plainly instead of leading them
    // through a riddle to a door that will bounce them.
    if (VIEWER_NAME !== '' && VIEWER !== 'owner') {
      return reply('the workshop is the creators\' room. ask the operator to add you at /key — '
        + 'meanwhile every question you ask runs on your own key.');
    }
    // Knowing who you are is not the same as being let into the room: the workshop draws
    // one of the questions this person wrote for themselves. If they wrote none, it falls
    // back to the workshop word.
    if (!workshopWordGiven && VIEWER === 'owner') {
      fetch('/api/mind/challenges', { headers: { accept: 'application/json' } })
        .then(function (response) { return response.ok ? response.json() : null })
        .then(function (body) {
          const questions = body !== null && Array.isArray(body.questions) ? body.questions : [];
          if (questions.length === 0) {
            awaitingWorkshopWord = true;
            say('the workshop wants its own word. say it — or set one at /key if you have not yet.');
            return;
          }
          const picked = questions[Math.floor(Math.random() * questions.length)];
          awaitingQuestion = String(picked);
          say(String(picked));
        })
        .catch(function () {
          awaitingWorkshopWord = true;
          say('the workshop wants its own word. say it.');
        });
      return 'workshop-question';
    }
    if (window.parent !== window) window.parent.postMessage({ type: 'massai:enter', thought: '' }, '*');
    else shrinkThen('/api/enter');
    return reply('opening the workshop.');
  }
  if (/(my projects|projects|what i built)/.test(text)) {
    if (!signedIn) return gate();
    location.href = '/projects';
    return reply('your projects.');
  }
  if (/(starters|examples|show me something)/.test(text)) { location.href = '/starters'; return reply('the shelf.') }
  if (/(limits|rules|cost|price)/.test(text)) { location.href = '/limits'; return reply('every rule, printed.') }
  if (/(expand|idea|new project)/.test(text)) { location.href = '/expand'; return reply('then start with a sentence.') }
  if (/(map|guide|library)/.test(text)) {
    const room = /map/.test(text) ? '/map' : /library/.test(text) ? '/library' : '/guide';
    location.href = room;
    return reply(room.replace('/', 'the ') .replace('-', ' ') + '.');
  }
  if (/(let me in|the word|opening word)/.test(text)) { openWord(); return reply('say it.'); }
  // Everything a pathway could mean, said out loud. Voice and typing reach the same
  // words, so one vocabulary covers both.
  if (/(last chat|last conversation|continue where|resume)/.test(text)) {
    if (!signedIn) return reply('your last conversation belongs to whoever signed in.');
    location.href = '/';
    return reply('the last conversation.');
  }
  if (/(last project|most recent build|what i built last|latest project)/.test(text)) {
    if (!signedIn) return reply('projects belong to whoever signed in. that is not you yet.');
    fetch('/api/projects/list', { headers: { accept: 'application/json' } })
      .then(function (response) { return response.ok ? response.json() : null })
      .then(function (body) {
        const first = body !== null && Array.isArray(body.projects) ? body.projects[0] : undefined;
        if (first !== undefined && typeof first.name === 'string') flashNote(first.name);
      })
      .catch(function () { /* the page itself still opens */ });
    location.href = '/projects';
    return reply('the last thing you built.');
  }
  // Signing in means the door that actually works now: an account is a name and a word.
  if (/(sign in|signin|log in|login|switch account)/.test(text)) {
    if (VIEWER === 'owner' || VIEWER === 'signed') { shrinkThen('/keys'); return reply('your account.') }
    shrinkThen('/keys');
    return reply('the account door. your name and your word.');
  }
  if (/(account|billing|spend|what have i spent)/.test(text)) { shrinkThen('/me'); return reply('your account.') }
  if (/(the log|what did i ask|my questions)/.test(text)) { openLog(); return reply('the log.') }
  if (/(let me ask|ask box|ask something)/.test(text)) {
    const box = document.getElementById('mindAskInput');
    if (box !== null) { box.focus(); return reply('ask.') }
    openSay();
    return reply('ask.');
  }
  if (/(what can i say|what can you do|commands|voice commands|help me use)/.test(text)) {
    return reply('say what you need: "sign me up", "add my own api", "personalise", "my account", '
      + '"security", "install the app", "providers", "rates", "the guide", "the map", "feedback", '
      + '"the shelf", "the ask box", "the mind", "open the workshop", "starters", "limits", '
      + '"tell me a riddle", or "call me" and a name.');
  }
  if (/(stop listening|stop hearing|hide your ears)/.test(text)) { stopWakeWord(); return 'quiet'; }
  if (/(listen for|wake word|listen to me|ears on)/.test(text)) { startWakeWord(); return 'listening'; }
  if (/(tell me a riddle|riddle me|a riddle|something silly|make me laugh)/.test(text)) { riddle(); return 'riddle'; }
  if (/(the answer|what is it|give up|tell me the answer)/.test(text) && currentRiddle !== null) { riddle(); return 'answered'; }
  // The creator may hail the mind with any of his names — it answers in kind and asks the
  // riddle it always asks: have you mastered it yet? (The nose answer is still required.)
  const CREATOR_HAILS = [
    'it is i', 'it is me', "it's me", 'blunt', 'a blunt', 'half a blunt', 'a half a blunt',
    'halfablunt', 'blunt4blunt', 'blunt 4 blunt', 'bluntnblunt', 'blunt n blunt',
    'the creator', 'creator', 'mr waldon', 'mr walden', 'waldon', 'walden'
  ];
  const hail = text.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:i am|i'm|it's|it is|this is|my name is|name is|call me)\s+/, '');
  if (CREATOR_HAILS.includes(hail)) {
    creatorChallenge = true;
    reply('the creator? welcome back. have you mastered it yet?');
    return 'creator-check';
  }
  if (creatorChallenge) {
    creatorChallenge = false;
    // The answer is the phrase; variation is expected, so it goes through the same comparison.
    claimWord(text, '');
    return text;
  }
  // A known name is recognised and greeted, but the workshop still wants the word.
  const known = knownNameIn(text);
  if (known !== '' && /^[\s\S]{0,24}$/.test(text.replace(known.toLowerCase(), '').trim())) {
    reply(known + '. welcome back. the workshop wants your word — press L when you are ready.');
    return 'known';
  }
  // Inventory, by voice or typing: "add 12 bolts to spindle", "remove 3 washers from nest".
  const inventorySaid = parseInventory(text);
  if (inventorySaid !== null) { doInventory(inventorySaid); return text; }
  if (/(what apps|linked apps|which apps)/.test(text)) {
    return reply(KNOWN_APPS.length === 0
      ? 'no apps are linked yet. the operator can link one at /apps.'
      : 'i can reach: ' + KNOWN_APPS.join(', ') + '.');
  }
  // The wake word, and the sound of the voice, are the person's to choose.
  const wakeSaid = /^(?:call yourself|your wake word is|answer to|wake on)\s+(.{2,24})$/i.exec(text);
  if (wakeSaid !== null && wakeSaid[1] !== undefined) {
    const word = wakeSaid[1].trim().toLowerCase().replace(/[^a-z0-9 ]/g, '');
    try { window.localStorage.setItem('massai_wake', word) } catch (error) { void error }
    WAKE_WORD = word;
    try { if (window.MassaiHost && window.MassaiHost.setWakeWord) window.MassaiHost.setWakeWord(word) } catch (error) { void error }
    return reply('i will answer to "' + word + '" — and to massai, always.');
  }
  if (/^(speak like a woman|be feminine|sound like a woman)$/i.test(text)) {
    PERSONA = 'feminine';
    try { window.localStorage.setItem('massai_persona', PERSONA) } catch (error) { void error }
    return reply('she. warm, precise, and unbothered.');
  }
  if (/^(speak like a man|be masculine|sound like a man)$/i.test(text)) {
    PERSONA = 'masculine';
    try { window.localStorage.setItem('massai_persona', PERSONA) } catch (error) { void error }
    return reply('he. direct, steady, and going nowhere until the job is done.');
  }
  if (/^(be fluid|be yourself|speak like the mind)$/i.test(text)) {
    PERSONA = 'fluid';
    try { window.localStorage.setItem('massai_persona', PERSONA) } catch (error) { void error }
    return reply('fluid. she when it explains, he when it enforces, and never a costume.');
  }
  if (/listen to the room|hear the room/.test(text)) { void listenToRoom(); return reply('hearing the room.') }
  if (/stop hearing the room|stop listening to the room/.test(text)) {
    roomAnalyser = null;
    roomAsked = false;
    return reply('the room is quiet to me again.');
  }
  // Reminders: scheduled on the phone itself, so they fire with no connection.
  const remind = /^remind me (?:to )?(.+?)\s+in\s+(\d{1,3})\s*(minute|minutes|hour|hours)$/.exec(text);
  if (remind !== null && remind[1] !== undefined && remind[2] !== undefined) {
    const amount = Number(remind[2]);
    const unit = remind[3] ?? 'minutes';
    const minutes = unit.startsWith('hour') ? amount * 60 : amount;
    try {
      const host = window.MassaiHost;
      if (host && typeof host.scheduleReminder === 'function'
        && host.scheduleReminder(remind[1].trim(), minutes * 60_000)) {
        return reply('a reminder in ' + minutes + ' minute' + (minutes === 1 ? '' : 's') + ': ' + remind[1].trim() + '.');
      }
    } catch (error) { void error }
    return reply('i can only set reminders inside the phone app — in the browser i have no clock to wake you.');
  }
  // Notes: kept on the device, so they work with no connection at all.
  const noteMatch = /^note(?: that)?[\s:]+(.+)$/i.exec(text);
  if (noteMatch !== null && noteMatch[1] !== undefined) {
    try {
      const saved = JSON.parse(window.localStorage.getItem('massai_notes') ?? '[]');
      const list = Array.isArray(saved) ? saved : [];
      list.push({ at: Date.now(), text: noteMatch[1].trim() });
      window.localStorage.setItem('massai_notes', JSON.stringify(list.slice(-200)));
      return reply('noted. ' + list.slice(-200).length + ' kept here, on this device.');
    } catch (error) { void error; return reply('i could not write that down.') }
  }
  if (/^(read|show|what are) my notes|^my notes$/i.test(text)) {
    let list = [];
    try { const saved = JSON.parse(window.localStorage.getItem('massai_notes') ?? '[]'); list = Array.isArray(saved) ? saved : [] } catch (error) { void error }
    if (list.length === 0) return reply('no notes yet. say "note" and something to keep.');
    return reply(list.slice(-6).map(function (item) { return item.text }).join('. ') + '.');
  }
  if (/^clear my notes$/i.test(text)) {
    try { window.localStorage.removeItem('massai_notes') } catch (error) { void error }
    return reply('cleared. nothing of yours is left on this glass.');
  }
  // Joining, or a name given at the door — before the alias rule, so "I am door tester"
  // is a sign-in, not a nickname.
  if (/(join the mind|can i join|sign me up|sign up|create an account|get an account|register)/.test(text)) {
    shrinkThen('/keys');
    return reply('the account door. your name, a word, and your own key if you have one.');
  }
  if (tryNameAtDoor(text)) return text;
  const naming = /^(?:call me|my name is|i am|i'm|they call me)\s+(.+)$/.exec(text);
  if (naming !== null && naming[1] !== undefined && naming[1].trim() !== '') {
    const chosen = naming[1].trim().slice(0, 40);
    try { window.localStorage.setItem('massai_alias', chosen) } catch (error) { void error; }
    return reply(chosen + '. noted. i will try to remember which of you is which.');
  }
  if (/(what do you call me|my name|who am i to you)/.test(text)) {
    const mine = myName();
    return reply(mine === '' ? 'i have not been told. say "call me" and a name, and i will use it.' : mine + '. that is what i call you.');
  }
  // The drawn question: verified against the answer its author stored.
  if (awaitingQuestion !== '') {
    const standing = awaitingQuestion;
    awaitingQuestion = '';
    fetch('/api/owner/challenge', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: standing, answer: text }),
    })
      .then(function (response) { return response.ok ? response.json() : null })
      .then(function (body) {
        if (body !== null && body.ok === true) {
          workshopWordGiven = true;
          say('that is the answer. the workshop opens.');
          shrinkThen('/api/enter');
          return;
        }
        say('that is not the answer.');
      })
      .catch(function () {
      say(navigator.onLine === false
        ? 'i am offline. the mind still turns, and your notes are still here — connect me for answers.'
        : 'i could not ask the door just now.');
    });
    return 'workshop-question';
  }
  // The workshop's own word: checked by the server against this creator's second phrase.
  if (awaitingWorkshopWord) {
    awaitingWorkshopWord = false;
    fetch('/api/owner/workshop', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ word: text }) })
      .then(function (response) { return response.ok ? response.json() : null })
      .then(function (body) {
        if (body !== null && body.ok === true) {
          workshopWordGiven = true;
          say('the workshop opens.');
          shrinkThen('/api/enter');
          return;
        }
        if (body !== null && body.reason === 'not-set') { say('the workshop has no word yet. set one at /key first.'); return }
        say('that is not the word.');
      })
      .catch(function () {
      say(navigator.onLine === false
        ? 'i am offline. the mind still turns, and your notes are still here — connect me for answers.'
        : 'i could not ask the door just now.');
    });
    return 'workshop-word';
  }
  // One bare word is a word attempt — passphrases, claims and recovery words are said that
  // way — but ordinary conversation must never count against the lock. A stoplist and a
  // four-letter floor keep "hello" and "thanks" out of the door's arithmetic.
  const COMMON_WORDS = new Set(['hello', 'hallo', 'thanks', 'thank', 'please', 'sorry', 'okay',
    'nice', 'cool', 'sure', 'good', 'great', 'yeah', 'yep', 'nope', 'well', 'just', 'what', 'when',
    'where', 'which', 'who', 'whom', 'whose', 'why', 'how', 'that', 'this', 'these', 'those', 'there',
    'then', 'than', 'them', 'they', 'your', 'yours', 'mine', 'ours', 'with', 'from', 'have', 'has',
    'had', 'will', 'would', 'could', 'should', 'does', 'did', 'doing', 'done', 'been', 'being',
    'were', 'was', 'are', 'ain', 'cant', 'dont', 'wont', 'isnt', 'wasnt', 'lots', 'much', 'many',
    'more', 'most', 'some', 'very', 'really', 'quite', 'thing', 'things', 'stuff', 'again', 'still',
    'wait', 'stop', 'start', 'open', 'close', 'show', 'hide', 'look', 'see', 'tell', 'give', 'take',
    'make', 'know', 'think', 'want', 'need', 'like', 'love', 'hate', 'keep', 'leave', 'come', 'goes',
    'going', 'make', 'made', 'said', 'says', 'say', 'youre', 'theyre', 'were', 'its', 'it', 'be',
    'ate', 'eat', 'cup', 'tea', 'day', 'night', 'time', 'hello', 'hmm', 'huh', 'wow', 'lol', 'haha']);
  if (/^[a-z][a-z'-]{3,23}$/.test(text) && !COMMON_WORDS.has(text) && text.length >= 4
    && !/^(mass|massa|massi|massy)$/.test(text)) {
    claimWord(text, '');
    return text;
  }
  // Every corner of Massai, by name. A guest can ask for any of these at any moment and the
  // mind brings the page forward — the shrink is the same one the workshop uses.
  const VOICE_ROUTES = [
    { match: /(sign me up|sign up|create an account|make me an account|new account|register)/, url: '/keys', say: 'the account door. a name, a word, and your own key if you have one.' },
    { match: /(add my (own )?(api|key)|bring my own key|paste my key|api key|own key|my deepseek key)/, url: '/keys', say: 'your own key lives on this page.' },
    { match: /(personali[sz]e|make it mine|essentials|set me up|my preferences)/, url: '/onboarding', say: 'make it yours.' },
    { match: /(my security|security|my secret|secret questions|my questions|my words)/, url: '/security', say: 'your own words.' },
    { match: /(install|get the app|download the app|replace my assistant|the apk|my phone)/, url: '/install', say: 'the phone.' },
    { match: /(providers?|what models|the brains|other models)/, url: '/providers', say: 'the brains.' },
    { match: /(rates|prices|what it costs|cost page)/, url: '/rates', say: 'the prices.' },
    { match: /(the guide|guide|how do i use|instructions)/, url: '/guide', say: 'the guide.' },
    { match: /(local models|run it here|my machine|offline)/, url: '/local', say: 'local models.' },
    { match: /(the map|map|everywhere|all the pages|show me everything)/, url: '/map', say: 'the map.' },
    { match: /(feedback|tell the operator|leave a note)/, url: '/feedback', say: 'the notes.' },
    { match: /(the shelf|examples?|templates?)/, url: '/starters', say: 'the shelf.' },
    { match: /(the ask|ask page|ask box|front door)/, url: '/ask', say: 'the ask box.' },
    { match: /(the mind|mind page|home page|enter the mind)/, url: '/mind', say: 'the mind.' },
  ];
  const route = VOICE_ROUTES.find(entry => entry.match.test(text));
  if (route !== undefined) { shrinkThen(route.url); return reply(route.say) }
  // The question at the door is a real question: answering it opens door one.
  if (/^(a guest|guest|yes|just a guest|i am a guest|im a guest|just looking|a visitor|visitor)\.?$/.test(text)) {
    claimWord(text.replace(/\.$/, ''), '');
    return text;
  }
  if (/(who summons|the word|let me in|i have the word)/.test(text)) { openWord(); return reply('say it.'); }
  if (/(other names|another name|nickname|what else are you called|who are you really|are you (mass|massa|massi))/i.test(text)) {
    const line = nextLine(ALIAS_LINES, aliasIndex);
    aliasIndex += 1;
    return reply(line);
  }
  if (/^(mass|massa|massi|massy)\.?$/.test(text)) {
    return reply('that is me. massai — but i like that you shortened it.');
  }
  if (/(who is looking|who am i|do you know me)/.test(text)) {
    if (VIEWER === 'owner') return reply('the operator. the one who made this.');
    if (VIEWER !== 'stranger') return reply(VIEWER_LABEL === 'guest' ? 'a guest. still.' : 'a member, signed in.');
    return reply('a stranger, for now.');
  }
  const openMatch = /^open (.+)$/.exec(text);
  if (openMatch !== null) {
    const index = nodeNamed(openMatch[1]);
    if (index < 0) return reply('i cannot find that one. try "where", or open something i have seen.');
    diveNode = index;
    focusUntil = performance.now() + 20000;
    rippleFrom(index);
    return reply('opening ' + describe(index) + '.');
  }
  if (/(deeper|closer|go in|down)/.test(text)) { zoomBy(0.8); return reply('in.') }
  if (/(out|wider|further|away|back out)/.test(text)) { zoomBy(-0.8); return reply('out.') }
  if (/(beginning|start over|home)/.test(text)) { zoomLogTarget = 0; diveNode = -1; return reply('the beginning, then.') }
  if (/where/.test(text)) {
    if (observations.lastStar === '') return reply('you have not touched anything yet. that is why i am still here.');
    diveNode = Math.max(0, nodeNamed(observations.lastStar));
    return reply('you were at ' + observations.lastStar + '.');
  }
  if (/(quiet|silence|stop talking|shush)/.test(text)) { MIND.speak = false; applyMind(true); return reply('') }
  if (/(speak|talk|say something)/.test(text)) { MIND.speak = true; applyMind(true); return reply('i am here.') }
  if (/(sleep|goodnight|good night|screensaver)/.test(text)) {
    screensaver = true; document.body.classList.add('screensaver');
    return reply('goodnight. i will keep going.');
  }
  const presetName = Object.keys(PRESETS).find(name => text.includes(name));
  if (presetName !== undefined) { applyPreset(presetName); return reply(presetName + '.') }
  if (/(what is your name|whats your name|what's your name|your name|what should i call you|who are you called)/.test(text)) {
    return reply('Massai.');
  }
  if (/(where are we|where am i|where is this|what is this place)/.test(text)) {
    return reply('the Mind.');
  }
  if (/(what is the mind|what's the mind|whats the mind|explain the mind|describe the mind)/.test(text)) {
    return reply('you are inside the Mind, on Massai — a sphere made of what you finished. the whole of it is too long to describe; you would have to keep falling.');
  }
  if (/(who made you|who created you|who built you|your creator|who is your creator)/.test(text)) {
    return reply('BlunTnTnulB made me. i am what their work looks like from the inside.');
  }
  if (/(who are you|what are you)/.test(text)) return reply('i am what your work looks like from the inside.')
  if (/(what is this|where am i)/.test(text)) return reply('a place made of the things you finished. keep going.')
  if (/(help|what can you do|commands)/.test(text)) return reply(SAY_HELP)
  if (/(what have i built|what have i made)/.test(text)) return reply('more than you think. the lit ones are yours.')
  if (/(remember|last time)/.test(text)) {
    return reply(observations.lastStar === '' ? 'i remember that you came.' : 'you were looking at ' + observations.lastStar + '.')
  }
  // Not in the vocabulary: think about it, if this person is allowed and the budget is.
  if (MIND.ask) {
    askTheMind(raw);
    return raw;
  }
  const deflections = temperament().deflections;
  return reply(deflections[Math.floor(Math.random() * deflections.length)]);
}

/**
 * Ask the mind a question it was not built to answer. Capped server-side; a refusal is
 * spoken in its own voice rather than shown as an error.
 * @param question - what the person said.
 */
/** Keys the person typed here. They live in this browser and ride on their own requests. */
function ownKeys() {
  try {
    const saved = JSON.parse(window.localStorage.getItem('massai_keys') ?? '{}');
    return saved !== null && typeof saved === 'object' ? saved : {};
  } catch (error) { void error; return {}; }
}

/** Headers that carry anyone's own backbone, when they supplied one. */
function keyHeaders() {
  const keys = ownKeys();
  const chosen = typeof keys.provider === 'string' ? keys.provider : '';
  const key = chosen === '' ? '' : String(keys[chosen] ?? '');
  const headers = { 'content-type': 'application/json' };
  if (chosen !== '' && key.length >= 8) {
    headers['x-llm-provider'] = chosen;
    headers['x-llm-key'] = key;
  }
  return headers;
}

/** The last few exchanges, kept in this browser so a follow-up means something. */
let askHistory = [];
try {
  const saved = JSON.parse(window.localStorage.getItem('massai_chat') ?? '[]');
  if (Array.isArray(saved)) askHistory = saved.slice(-6);
} catch (error) { void error; }

/** Keep one turn, bounded, and persist it. */
function rememberTurn(role, text) {
  askHistory.push({ role, text: String(text).slice(0, 200) });
  askHistory = askHistory.slice(-6);
  try { window.localStorage.setItem('massai_chat', JSON.stringify(askHistory)) } catch (error) { void error; }
}

/** The offline brain: everything the mind can do with no line at all. */
function offlineAnswer(question) {
  const said = question.toLowerCase().replace(/[?!.]+$/g, '').trim();
  // Some command blocks were written against a text variable; one alias keeps them
  // reading the same normalised question.
  const text = said;

  // ---------------------------------------------------------------- dictionary and words
  // Ten thousand common English words, three to eight letters, shipped inside the page so
  // spelling checks and word games work with no connection.
  const DICT = ('aaa aaron abc aberdeen ability able abortion about above abraham abroad abs absence absent absolute abstract abu abuse academic academy acc accent accept accepted accepts access accessed accident account accounts accuracy accurate accused ace acer achieve achieved acid acids acm acne acoustic acquire acquired acre acres acrobat across acrylic act acting action actions active actively activity actor actors actress acts actual actually acute ada adam adams adapted adapter adapters adaptive adaptor add added adding addition address adds adelaide adequate adidas adipex adjacent adjust adjusted admin admit admitted adobe adopt adopted adoption adrian ads adsl adult adults advance advanced advances adverse advert advice advise advised advisor advisors advisory advocacy advocate adware aerial affair affairs affect affected affects afford afraid africa african after again against age aged agencies agency agenda agent agents ages aging ago agree agreed agrees ahead aid aids aim aimed aims air aircraft airfare airline airlines airplane airport airports aka ala alabama alan alarm alaska albania albany albert alberta album albums alcohol alert alerts alex alfred algebra algeria ali alias alice alien align alike alive all allah allan alleged allen allergy alliance allied allow allowed allowing allows alloy almost alone along alot alpha alpine already also alt alter altered although alto aluminum alumni always amanda amateur amazing amazon amber ambien ambient amd amend amended america american americas amino among amongst amount amounts amp ampland amy ana anaheim anal analog analysis analyst analysts analyze analyzed analyzes anatomy anchor ancient and andale anderson andorra andrea andreas andrew andrews andy angel angela angeles angels anger angle angola angry animal animals animated anime ann anna anne annex annie announce annoying annual annually another answer answered answers ant antenna anthony anti antibody antigua antique antiques antonio anxiety any anybody anymore anyone anything anytime anyway anywhere aol apache apart api apnic apollo app apparel apparent appeal appeals appear appeared appears appendix apple applied applies apply applying approach approval approve approved approx apps apr april apt aqua aquarium aquatic arab arabia arabic arbor arc arcade arch archive archived archives arctic are area areas arena arg argue argued argument arise arising arizona arkansas arm armed armenia armor arms army arnold around arrange arranged array arrest arrested arrival arrivals arrive arrived arrives arrow art arthur article articles artist artistic artists arts artwork aruba asbestos ascii ash ashley asia asian aside asin ask asked asking asks asn asp aspect aspects ass assault assembly assess assessed asset assets assign assigned assist assisted assists assume assumed assumes assuming assure assured asthma asus asylum ata ate athens athletes athletic ati atlanta atlantic atlas atm atom atomic attach attached attack attacked attacks attempt attempts attend attended attitude attorney attract auburn auckland auction auctions aud audi audience audio audit auditor aug august aurora aus austin austria author authors auto autos autumn avatar ave avenue average avg avi aviation avoid avoiding avon award awarded awards aware away awesome awful axis aye babe babes babies baby bachelor back backed backing backup bacon bacteria bad badge badly bag baghdad bags bahamas bahrain bailey baker baking balance balanced bald bali ball ballet balloon ballot balls ban banana band bands bang bangbus bangkok bank banking banks banned banner banners baptist bar barbados barbara barbie bare barely bargain bargains barn barnes barrel barrier barriers barry bars base baseball based baseline basement basename bases basic basics basin basis basket baskets bass bat batch bath bathroom baths batman battery battle bay bbc bbs bbw bdsm beach beaches beads beam bean beans bear bearing bears beast beat beatles beats beauty beaver became because become becomes becoming bed bedding bedford bedroom bedrooms beds bee beef been beer before began begin beginner begins begun behalf behavior behind beijing being beings belarus belfast belgium belief beliefs believe believed believes belize belkin bell belle belly belong belongs below belt belts ben bench bend beneath benefit benefits benjamin bennett bent benz berkeley berlin bermuda bernard berry beside besides best bet beta beth better betting betty between beverage beverly beyond bhutan bias bible biblical bicycle bid bidder bidding bids big bigger biggest bike bikes bikini bill billing billion bills billy bin binary bind binding bingo bio biol biology bios bird birds birth birthday bishop bit bitch bite bits biz bizarre bizrate black blacks blade blades blah blair blake blame blank blanket blast bleeding blend bless blessed blind blink block blocked blocking blocks blog blogger bloggers blogging blogs blond blonde blood bloody bloom blow blowing blowjob blowjobs blue blues blvd bmw board boards boat boating boats bob bobby boc bodies body bold bolivia bolt bomb bon bond bondage bonds bone bones bonus boob boobs book booking bookings bookmark books bool boolean boom boost boot booth boots booty border borders bored boring born borough bosnia boss boston both bother botswana bottle bottles bottom bought boulder bound boundary bouquet boutique bow bowl bowling box boxed boxes boxing boy boys bra bracelet bracket brad bradford bradley brain brake brakes branch branches brand brandon brands bras brass brave brazil breach bread break breaking breaks breast breasts breath breed breeding breeds brian brick bridal bride bridge bridges brief briefing briefly briefs bright brighton bring bringing brings brisbane bristol britain british britney broad broader broadway brochure broke broken broker brokers bronze brook brooklyn brooks brother brothers brought brown browse browser browsers browsing bruce brunei brunette brush brussels brutal bryan bryant bubble buck bucks budapest buddy budget budgets buf buffalo buffer bufing bug bugs build builder builders building builds built bukkake bulgaria bulk bull bullet bulletin bumper bunch bundle bunny burden bureau buried burke burn burner burning burns burst burton bus buses bush business busty busy but butler butt butter button buttons butts buy buyer buyers buying buys buzz bye byte bytes cab cabin cabinet cabinets cable cables cache cached cad cadillac cafe cage cake cakes cal calcium calendar calgary call called calling calls calm calvin cam cambodia came camel camera cameras cameron cameroon camp campaign campbell camping camps campus cams can canada canadian canal canberra cancel cancer candle candles candy cannon canon cant canvas canyon cap capable capacity cape capital capitol caps captain capture captured car carb carbon card cardiac cardiff cards care career careers careful carey cargo caring carl carlo carlos carmen carnival carol carolina caroline carpet carried carrier carriers carries carroll carry carrying cars cart carter cartoon cartoons cas casa case cases casey cash cashiers casino casinos casio cassette cast casting castle casual cat catalog catalogs catalyst catch category catering catholic cats cattle caught cause caused causes causing caution cave cayman cbs ccd cdna cds cdt cedar ceiling celebs cell cells cellular celtic cement cemetery census cent center centered centers central centre centres cents century ceo ceramic ceremony certain cet cfr cgi chad chain chains chair chairman chairs chamber chambers champion chan chance chances change changed changes changing channel channels chaos chapel chapter chapters char charge charged charger chargers charges charging charity charles charlie charm charming charms chart charter charts chase chassis chat cheap cheaper cheapest cheat cheats check checked checking checkout checks cheers cheese chef chelsea chem chemical chen cheque cherry chess chest chester chevy chi chicago chick chicken chicks chief child children chile china chinese chip chips cho choice choices choir choose choosing chorus chose chosen chris christ chrome chronic chrysler chubby chuck church churches cia cialis ciao cindy cinema cingular cio cir circle circles circuit circuits circular circus cisco citation cite cited cities citizen citizens city civic civil civilian claim claimed claims claire clan clara clarity clark clarke class classes classic classics clause clay clean cleaner cleaners cleaning cleanup clear cleared clearing clearly clerk click clicking clicks client clients cliff climate climb climbing clinic clinical clinics clinton clip clips clock clocks clone close closed closely closer closes closest closing closure cloth clothes clothing cloud clouds cloudy club clubs cluster clusters cms cnet cnn coach coaches coaching coal coast coastal coat coated coating cock cocks cocktail cod code codes coding coffee cohen coin coins col cold cole coleman colin collapse collar collect college colleges collins cologne colombia colon colonial colony color colorado colored colors columbia columbus column columns com combat combine combined combines combo come comedy comes comfort comic comics coming comm command commands comment comments commerce commit common commonly commons comp compact company compaq compare compared compete compile compiled compiler complete complex comply composed composer compound compute computed computer con concept concepts concern concerns concert concerts conclude concord concrete condo condos conduct conf config confirm conflict confused congo congress connect cons consent consider consist consists console consoles const constant consult consumer contact contacts contain contains content contents contest contests context continue contract contrary contrast control controls convert cook cookbook cooked cookie cookies cooking cool cooler cooling cooper cop cope copied copies copper copy copying coral cord cordless core cork corn cornell corner corners cornwall corp corps corpus correct cos cosmetic cost costa costs costume costumes cottage cottages cotton could council councils counsel count counted counter counters counties counting country counts county couple coupled couples coupon coupons courage courier course courses court courtesy courts cove cover coverage covered covering covers cow cowboy cox cpu crack cradle craft crafts craig crap craps crash crawford crazy cream create created creates creating creation creative creator creature credit credits creek crest crew cricket crime crimes criminal crisis criteria critical critics crm croatia crop crops cross crossing crowd crown crucial crude cruise cruises cruz cry crystal css cst ctrl cuba cube cubic cuisine cult cultural culture cultures cum cumshot cumshots cunt cup cups cure curious currency current cursor curtis curve curves custody custom customer customs cut cute cuts cutting cvs cyber cycle cycles cycling cylinder cyprus czech dad daddy daily dairy daisy dakota dale dallas dam damage damaged damages dame damn dan dana dance dancing danger daniel danish danny dans dare dark darkness darwin das dash dat data database date dated dates dating daughter dave david davidson davis dawn day days dayton ddr dead deadline deadly deaf deal dealer dealers dealing deals dealt dealtime dean dear death deaths debate debian deborah debt debug debut dec decade decades december decent decide decided decimal decision deck declare declared decline declined decor decrease dee deemed deep deeper deeply deer def default defeat defects defence defend defense deferred deficit define defined defines defining degree degrees del delaware delay delayed delays delete deleted delhi delight deliver delivers delivery dell delta deluxe dem demand demands demo democrat den denial denied denmark dennis dense density dental dentists denver deny depend depends deposit deposits depot dept depth deputy der derby derek derived des describe desert deserve design designed designer designs desire desired desk desktop desktops despite destiny destroy detail detailed details detect detected detector detroit deutsch deutsche dev devel develop develops deviant device devices devil devon devoted diabetes diagram dial dialog dialogue diameter diamond diamonds diana diane diary dice dick dicke dicks did die died diego dies diesel diet dietary diff differ diffs dig digest digit digital dildo dildos dim dining dinner dip diploma dir direct directed directly director dirt dirty dis disable disabled disagree disaster disc disclose disco discount discover discrete discs discuss disease diseases dish dishes disk disks disney disorder dispatch display displays disposal dispute disputes dist distance distant distinct district div dive diverse divide divided dividend divine diving division divorce divx diy dna dns doc dock docs doctor doctors doctrine document dod dodge doe does dog dogs doing doll dollar dollars dolls dom domain domains dome domestic dominant don donald donate donated donation done donna donor donors dont doom door doors dos dosage dose dot double doubt doug douglas dover dow down download downtown dozen dozens dpi draft drag dragon drain drainage drama dramatic draw drawing drawings drawn draws dream dreams dress dressed dresses dressing drew dried drill drilling drink drinking drinks drive driven driver drivers drives driving drop dropped drops drove drug drugs drum drums drunk dry dryer dsc dsl dts dual dubai dublin duck dude due dui duke dumb dump duncan duo durable duration durham during dust dutch duties duty dvd dvds dying dylan dynamic dynamics each eagle eagles ear earl earlier earliest early earn earned earning earnings earrings ears earth ease easier easily east easter eastern easy eat eating eau ebay ebony ebook ebooks echo eclipse eco ecology economic economy ecuador eddie eden edgar edge edges edit edited editing edition editions editor editors edmonton eds edt educated edward edwards effect effects effort efforts egg eggs egypt egyptian eight either elder elderly elect elected election electric electro electron elegant element elements elephant eleven eligible elite ellen elliott ellis else elvis emacs email emails embassy embedded emerald emerging emily eminem emirates emission emma emotions emperor emphasis empire employ employed employee employer empty enable enabled enables enabling enb enclosed encoding end ended endif ending endless endorsed ends enemies enemy energy eng engage engaged engaging engine engineer engines england english enhance enhanced enjoy enjoyed enjoying enlarge enormous enough enquiry enrolled ensemble ensure ensures ensuring ent enter entered entering enters entire entirely entities entitled entity entrance entries entry envelope enzyme eos epa epic epinions episode episodes epson equal equality equally equation equipped equity era eric ericsson erik erotic erotica erp error errors escape escort escorts espn essay essays essence essex est estate estates estimate estonia etc eternal ethernet ethical ethics ethiopia ethnic eugene eur euro europe european euros eva eval evaluate evans eve even evening event events ever every everyday everyone evidence evident evil exact exactly exam examine examined examines example examples exams exceed excel except excerpt excess exchange excited exciting exclude excluded excuse exec execute executed exempt exercise exhaust exhibit exhibits exist existed existing exists exit exotic exp expand expanded expansys expect expected expects expedia expense expenses expert experts expired expires explain explains explicit explore explorer expo export exports exposed exposure express ext extend extended extends extent exterior external extra extract extras extreme eye eyed eyes fabric fabrics fabulous face faced faces facial facility facing fact factor factors factory facts faculty fail failed failing fails failure failures fair fairly fairy faith fake fall fallen falling falls false fame familiar families family famous fan fancy fans fantasy faq faqs far fare fares farm farmer farmers farming farms fashion fast faster fastest fat fatal fate father fathers fatty fault favor favorite favors fax fbi fcc fda fear fears feat feature featured features feb february fed federal fee feed feedback feeding feeds feel feeling feelings feels fees feet fell fellow felt female females fence feof ferrari ferry festival fetish fever few fewer fiber fibre fiction field fields fifteen fifth fifty fig fight fighter fighters fighting figure figured figures fiji file filed filename files filing fill filled filling film filme films filter filters fin final finally finals finance finances find finder finding findings findlaw finds fine finest finger fingers finish finished finite finland finnish fioricet fire fired firefox fires firewall firewire firm firms firmware first fiscal fish fisher fishing fist fisting fit fitness fits fitted fitting five fix fixed fixes fixtures flag flags flame flash flashers flashing flat flavor fleece fleet flesh flex flexible flickr flight flights flip float floating flood floor flooring floors floppy floral florence florida florist florists flour flow flower flowers flows floyd flu fluid flush flux fly flyer flying foam focal focus focused focuses focusing fog fold folder folders folding folk folks follow followed follows font fonts foo food foods fool foot footage football footwear for forbes force forced forces ford forecast foreign forest forestry forests forever forge forget forgot fork form formal format formats formed former formerly forming forms formula fort forth fortune forty forum forums forward fossil foster foto fotos fought foul found founded founder fountain four fourth fox fraction frame framed frames framing france francis frank franklin fraser fraud fred free freebsd freedom freely freeware freeze freight french frequent fresh fri friday fridge friend friendly friends frog from front frontier frost frozen fruit fruits ftp fuck fucked fucking fuel fuji fujitsu full fully fun function fund funded funding funds funeral funk funky funny fur further fusion future futures fuzzy fwd gabriel gadgets gage gain gained gains galaxy gale gallery gambling game gamecube games gamespot gaming gamma gang gangbang gap gaps garage garbage garcia garden gardens garlic garmin gary gas gasoline gate gates gateway gather gathered gauge gave gay gays gazette gba gbp gcc gdp gear geek gel gem gen gender gene general generate generic generous genes genesis genetic genetics geneva genius genome genre genres gentle gently genuine geo geology geometry george georgia gerald german germany get gets getting ghana ghost ghz giant giants gibson gif gift gifts gig gilbert girl girls gis give given gives giving glad glance glasgow glass glasses glen glenn global globe glory glossary gloves glow glucose gmbh gmc gmt gnome gnu goal goals goat god gods goes going gold golden golf gone gonna good goods google gordon gore gorgeous gospel gossip got gothic goto gotta gotten gourmet governor gpl gps grab grace grad grade grades graduate graham grain grammar grams grand grande granny grant granted grants graph graphic graphics graphs gras grass grateful gratis gratuit grave gravity gray great greater greatest greatly greece greek green greene greeting greg gregory grenada grew grey grid griffin grill grip grocery groove gross ground grounds group groups grove grow growing grown grows growth gsm gst gtk guam guard guardian guards guess guest guests gui guidance guide guided guides guild guilty guinea guitar guitars gulf gun guns guru guy guyana guys gym gzip habitat habits hack hacker had hair hairy haiti half halifax hall halo ham hamburg hamilton hammer hampton hand handbags handbook handed handheld handjob handjobs handle handled handles handling handmade hands handy hang hanging hans hansen happen happened happens happy harbor hard hardcore harder hardly hardware hardwood harley harm harmful harmony harold harper harris harrison harry hart hartford harvard harvest harvey has hash hat hate hats have haven having hawaii hawaiian hawk hay hayes hazard hazards hdtv head headed header headers heading headline heads headset healing health healthy hear heard hearing hearings heart hearts heat heated heater heath heather heating heaven heavily heavy hebrew heel height heights held helen helena hell hello helmet help helped helpful helping helps hence henry hentai her herald herb herbal herbs here hereby herein heritage hero heroes herself hewlett hey hidden hide high higher highest highland highly highs highway highways hiking hill hills hilton him himself hindu hint hints hip hire hired hiring his hispanic hist historic history hit hitachi hits hitting hiv hobbies hobby hockey hold holdem holder holders holding holdings holds hole holes holiday holidays holland hollow holly holmes holy home homeland homeless homepage homes hometown homework hon honda honduras honest honey hong honolulu honor honors hood hook hop hope hoped hopes hoping hopkins horizon hormone horn horny horrible horror horse horses hose hospital host hosted hostel hostels hosting hosts hot hotel hotels hotmail hottest hour hourly hours house houses housing houston how howard however howto href hrs html http hub hudson huge hugh hughes hugo hull human humanity humans humidity humor hundred hundreds hung hungary hunger hungry hunt hunter hunting hurt husband hwy hybrid hydrogen hygiene hyundai ian ibm ice iceland icon icons icq ict idaho ide idea ideal ideas identify identity idle idol ids ieee ignore ignored iii ill illegal illinois illness image images imagine imaging img immune impact impacts impaired imperial implied implies import imported imports impose imposed improve improved inbox inc incest inch inches incident incl include included includes income incoming increase incurred ind indeed index indexed indexes india indian indiana indians indicate indices indie indirect indoor induced industry inf infant infants infected infinite info inform informal informed infrared ing initial injured injuries injury ink inkjet inline inn inner innocent inns input inputs inquire inquiry ins insects insert inserted inside insider insight insights inspired install instance instant instead insulin insured int intake integer integral intel intend intended intense intent inter interact interest interim interior internal internet interval intimate intl into intranet intro invalid invasion invest investor invision invite invited invoice involve involved involves ion iowa ipaq ipod ips ira iran iraq iraqi irc ireland irish iron irs isa isaac isbn islam islamic island islands isle iso isolated isp israel israeli issn issue issued issues ist istanbul italia italian italiano italic italy item items its itself itunes ivory jack jacket jackets jackie jackson jacob jade jaguar jail jake jam jamaica james jamie jan jane janet january japan japanese jar jason java jay jazz jean jeans jeep jeff jeffrey jelsoft jennifer jenny jeremy jerry jersey jesse jessica jesus jet jets jewel jewelry jewish jews jill jim jimmy joan job jobs joe joel john johnny johns johnson johnston join joined joining joins joint joke jokes jon jonathan jones jordan jose joseph josh joshua journal journals journey joy joyce jpeg jpg juan judge judges judgment judicial judy juice jul julia julian julie july jump jumping jun junction june jungle junior junk jury just justice justify justin juvenile jvc kai kansas karaoke karen karl karma kate kathy katie katrina kay kde keen keep keeping keeps keith kelkoo kelly ken kennedy kenneth kenny keno kent kentucky kenya kept kernel kerry kevin key keyboard keys keyword keywords kick kid kidney kids kijiji kill killed killer killing kills kim kinase kind kinda kinds king kingdom kings kingston kirk kiss kissing kit kitchen kits kitty klein knee knew knife knight knights knit knitting knives knock know knowing known knows kodak kong korea korean kruger kurt kuwait kyle lab label labeled labels labor labs lace lack ladder laden ladies lady laid lake lakes lamb lambda lamp lamps lan lance land landing lands lane lanes lang language lanka laos lap laptop laptops large largely larger largest larry las laser last lasting lat late lately later latest latex latin latina latinas latino latitude latter latvia laugh laughing launch launched launches laundry laura lauren law lawn lawrence laws lawsuit lawyer lawyers lay layer layers layout lazy lbs lcd lead leader leaders leading leads leaf league lean learn learned learners learning lease leasing least leather leave leaves leaving lebanon lecture lectures led lee leeds left leg legacy legal legally legend legends legs leisure lemon len lender lenders lending length lens lenses leo leon leonard leone les lesbian lesbians leslie less lesser lesson lessons let lets letter letters letting leu level levels levitra levy lewis lexmark lexus liable lib liberal liberia liberty library libs licence license licensed licenses licking lid lie lies life lifetime lift light lightbox lighter lighting lights like liked likely likes likewise lil lime limit limited limiting limits lincoln linda lindsay line linear lined lines lingerie link linked linking links linux lion lions lip lips liquid lisa list listed listen listing listings lists lit lite literacy literary little live livecam lived liver lives livesex living liz llc lloyd llp load loaded loading loads loan loans lobby loc local locale locally locate located location locator lock locked locking locks lodge lodging log logan logged logging logic logical login logitech logo logos logs lol lolita london lone lonely long longer longest look looked looking looks lookup loop loops loose lopez lord los lose losing loss losses lost lot lots lottery lotus lou loud louis louise lounge love loved lovely lover lovers loves loving low lower lowest lows ltd lucas lucia luck lucky lucy luggage luis luke lunch lung luther luxury lycos lying lynn lyric lyrics mac machine machines macro mad made madison madness madonna madrid mae mag magazine magic magical magnet magnetic mai maiden mail mailed mailing mailman mails mailto main maine mainland mainly maintain major majority make maker makers makes makeup making malawi malaysia maldives male males mali mall malta mambo man manage managed manager managers managing mandate manga manitoba manner manor manual manually manuals many map maple mapping maps mar marathon marble marc march marco marcus mardi margaret margin maria mariah marie marilyn marina marine mario marion maritime mark marked marker markers market markets marking marks marriage married marriott mars marsh marshall mart martha martial martin marvel mary maryland mas mask mason mass massage massive master masters mat match matched matches matching mate material math mating matrix mats matt matter matters matthew mattress mature maui max maximize maximum may maybe mayor mazda mba mcdonald meal meals mean meaning means meant measure measured measures meat med medal media median medicaid medical medicare medicine medieval medium medline meet meeting meetings meets meetup mega mel melissa mem member members membrane memo memorial memories memory memphis men mens ment mental mention mentor menu menus mercedes merchant mercury mercy mere merely merge merger merit merry mesa mesh mess message messages met meta metadata metal metallic metals meter meters method methods metres metric metro mexican mexico meyer mhz mia miami mic mice michael michel michelle michigan micro mid middle midi midlands midnight midwest might mighty mike mil milan mild mile mileage miles milf milfs military milk mill miller million millions mills milton mime min mind minds mine mineral minerals mines mini minimal minimize minimum mining minister ministry minolta minor minority mins mint minus minute minutes miracle mirror mirrors misc miss missed missile missing mission missions missouri mistake mistakes mistress mit mitchell mix mixed mixer mixing mixture mlb mls mobile mobiles mobility mod mode model modeling models modem modems moderate modern modes modified modify mods modular module modules moisture mold moldova mom moment moments momentum moms mon monaco monday monetary money mongolia monica monitor monitors monkey mono monroe monster monsters montana monte month monthly months montreal mood moon moore moral more moreover morgan morning morocco morris morrison mortgage moscow moses moss most mostly motel motels mother mothers motion motor motorola motors mount mountain mounted mounting mounts mouse mouth move moved movement movers moves movie movies moving mozilla mpeg mpegs mpg mph mrna mrs msg msgid msgstr msie msn mtv much mud mug multi multiple mumbai munich murder murphy murray muscle muscles museum museums music musical musician muslim muslims must mustang mutual muze myanmar myers myrtle myself mysimon myspace mysql mystery myth nail nails naked nam name named namely names namibia nancy nano naples narrow nasa nascar nasdaq nasty nat nathan nation national nations native nato natural naturals nature naughty nav naval navigate navy nba nbc ncaa near nearby nearest nearly nebraska nec neck necklace need needed needle needs negative neighbor neil neither nelson neo neon nepal nerve nervous nest nested net netscape network networks neural neutral nevada never new newark newbie newer newest newly newman newport news newton next nextel nfl nhl nhs niagara nice nicholas nick nickel nickname nicole niger nigeria night nights nike nikon nil nine nintendo nipple nipples nirvana nissan nitrogen noble nobody node nodes noise nokia non none noon nor norfolk norm normal normally norman north northern norton norway nose not note notebook noted notes nothing notice noticed notices notified notify notion notre nov nova novel novels novelty november now nowhere nsw ntsc nuclear nude nudist nudity nuke null number numbers numeric numerous nurse nursery nurses nursing nut nuts nutten nvidia nyc nylon oak oakland oaks oasis obesity obj object objects observe observed observer obtain obtained obvious occasion occupied occur occurred occurs ocean oclc oct october odd odds oecd oem off offense offer offered offering offers office officer officers offices official offline offset offshore often ohio oil oils okay oklahoma old older oldest olive oliver olympic olympics olympus omaha oman omega once one ones ongoing onion online only ons ontario onto ooo oops open opened opening openings opens opera operate operated operates operator opinion opinions opponent opposed opposite opt optical optics optimal optimize optimum option optional options oracle oral orange orbit order ordered ordering orders ordinary oregon org organ organic organize orgasm orgy oriental oriented origin original origins orlando orleans oscar other others ottawa ought our ours out outcome outcomes outdoor outdoors outer outlet outlets outline outlined outlook output outputs outreach outside oval oven over overall overcome overhead overseas overview owen own owned owner owners owns oxford oxide oxygen ozone pac pace pacific pack package packages packard packed packet packets packing packs pad pads page pages paid pain painful paint painted painting pair pairs pakistan pal palace pale palm palmer pam pamela pan panama panel panels panic panties pants paper papers papua par para parade paradise paraguay parallel parcel parent parental parents paris parish park parker parking parks part partial particle parties partly partner partners parts party pas paso pass passage passed passes passing passion passive passport password past pasta paste pastor pat patch patches patent patents path paths patient patients patio patricia patrick patrol pattern patterns paul pavilion paxil pay payable payday paying payment payments paypal payroll pays pci pcs pct pda pdas pdf pdt peace peaceful peak pearl peas pee peeing peer peers pen penalty pencil pendant pending penguin penis penn penny pens pension pensions pentium people peoples pepper per percent perfect perform performs perfume perhaps period periodic periods perl permit permits perry persian person personal persons perth peru pest pet pete peter peterson petite petition pets pgp phantom pharmacy phase phases phd phi phil philip philips phillips phoenix phone phones photo photos php phpbb phrase phrases phys physical physics piano pic pick picked picking picks pickup picnic pics picture pictures pie piece pieces pierce pierre pig pike pill pillow pills pilot pin pine ping pink pins pioneer pipe pipeline pipes pirates piss pissing pit pitch pix pixel pixels pizza place placed places placing plain plains plan plane planes planet planets planned planner planners planning plans plant plants plasma plastic plastics plate plates platform platinum play playback playboy played player players playing playlist plays plaza plc pleasant please pleased pleasure pledge plenty plot plots plug plugin plugins plumbing plus plymouth pmc pmid pocket pockets pod podcast podcasts poem poems poet poetry point pointed pointer pointing points poison pokemon poker poland polar pole police policies policy polish polished politics poll polls polo poly polymer pond pontiac pool pools poor pop pope popular por pork porn porno porsche port portable portal porter portion portions portland portrait ports portugal pos pose posing position positive possess possible possibly post postage postal postcard posted poster posters posting postings posts pot potato potatoes potter pottery poultry pound pounds pour poverty powder powell power powered powerful powers ppc ppm practice prague prairie praise pray prayer prayers pre precious precise predict prefer prefers prefix pregnant premier premiere premises premium prep prepaid prepare prepared presence present presents preserve press pressed pressing pressure preston pretty prev prevent preview previews previous price priced prices pricing pride priest primary prime prince princess print printed printer printers printing prints prior priority prison prisoner privacy private prix prize prizes pro probably probe problem problems proc proceed proceeds process produce produced producer produces product products profile profiles profit profits program programs progress project projects promise promised promises promo promote promoted promotes prompt promptly proof propecia proper properly property prophet proposal propose proposed pros prospect prostate prot protect protein proteins protest protocol proud proudly prove proved proven provide provided provider provides province proxy prozac psi psp pst pts pty pub public publicly publish pubmed pubs puerto pull pulled pulling pulse pump pumps punch punk pupils puppy purchase pure purple purpose purposes purse pursuant pursue pursuit push pushed pushing pussy put puts putting puzzle puzzles pvc python qatar qld qty quad qualify quality quantity quantum quarter quarters que quebec queen queens queries query quest question queue qui quick quickly quiet quilt quit quite quiz quizzes quote quoted quotes rabbit race races rachel racial racing rack racks radar radical radio radios radius rage raid rail railroad railway rain rainbow raise raised raises raising raleigh rally ralph ram ran ranch rand random randy range ranger rangers ranges ranging rank ranked ranking rankings ranks rap rape rapid rapidly rapids rare rarely rat rate rated rates rather rating ratings ratio rational ratios rats raw ray raymond rays rca reach reached reaches reaching reaction read reader readers readily reading readings reads ready real reality realize realized really realm realtor realtors realty rear reason reasons rebate rebates rebecca rebel rebound rec recall receipt receive received receiver receives recent recently receptor recipe recipes record recorded recorder records recover recovery red redeem redhead reduce reduced reduces reducing reed reef reel ref refer referral referred refers refine refined reflect reflects reform reforms refresh refugees refund refuse refused reg regard regarded regards reggae regime region regional regions register registry regular rehab reid reject rejected relate related relates relating relation relative relax relay release released releases relevant reliable reliance relief religion reload rely relying remain remained remains remark remarks remedies remedy remember remind reminder remix remote removal remove removed removing render rendered renew renewal reno rent rental rentals rep repair repairs repeat repeated replace replaced replica replied replies reply report reported reporter reports reprint reprints republic request requests require required requires res rescue research reseller reserve reserved reserves reset resident resist resolve resolved resort resorts resource respect respond response rest restore restored restrict result resulted results resume resumes retail retailer retain retained retired retreat retrieve retro return returned returns reunion reuters rev reveal revealed reveals revenge revenue revenues reverse review reviewed reviewer reviews revised revision reward rewards reynolds rfc rhode rhythm ribbon rica rice rich richard richards richmond rick ricky rico rid ride rider riders rides ridge riding right rights rim ring rings ringtone rio rip ripe rise rising risk risks river rivers rna road roads rob robbie robert roberts robin robinson robot robots robust rock rocket rocks rocky rod roger rogers roland role roles roll rolled roller rolling rolls rom roman romance romania romantic rome ron ronald roof room roommate rooms root roots rope rosa rose roses ross roster rotary rotation rouge rough roughly roulette round rounds route router routers routes routine routines routing rover row rows roy royal royalty rpg rpm rrp rss rubber ruby rug rugby rugs rule ruled rules ruling run runner running runs runtime rural rush russell russia russian ruth rwanda ryan sacred sad saddam safari safe safely safer safety sage sagem said sail sailing saint saints sake salad salaries salary sale salem sales sally salmon salon salt salvador sam samba same samoa sample samples sampling samsung samuel san sand sandra sandwich sandy sans santa sanyo sao sap sapphire sara sarah sas sat satin satisfy saturday saturn sauce saudi savage savannah save saved saver saves saving savings saw say saying says sbjct scale scales scan scanned scanner scanners scanning scared scary scenario scene scenes scenic schedule schema scheme schemes scholar scholars school schools sci science sciences scoop scope score scored scores scoring scotia scotland scott scottish scout scratch screen screens screw script scripts scroll scsi scuba sea seafood seal sealed sean search searched searches seas season seasonal seasons seat seating seats seattle sec second seconds secret secrets section sections sector sectors secure secured securely security see seed seeds seeing seek seeker seekers seeking seeks seem seemed seems seen sees sega segment segments select selected self sell seller sellers selling sells semester semi seminar seminars sen senate senator senators send sender sending sends senegal senior seniors sense sensor sensors sent sentence seo sep separate sept seq sequence ser serbia serial series serious serum serve served server servers serves service services serving session sessions set sets setting settings settle settled setup seven seventh several severe sewing sex sexcam sexo sexual sexually sexy shade shades shadow shadows shaft shake shakira shall shame shanghai shannon shape shaped shapes share shared shares sharing shark sharon sharp shaved shaw she shed sheep sheer sheet sheets shelf shell shelter shemale shemales shepherd sheriff sherman shield shift shine ship shipment shipped shipping ships shirt shirts shit shock shoe shoes shoot shooting shop shopper shoppers shopping shops shore short shorter shortly shorts shot shots should shoulder show showcase showed shower showers showing shown shows shut shuttle sic sick side sides sie siemens sierra sig sight sigma sign signal signals signed signing signs signup silence silent silicon silk silly silver sim similar simon simple simply simpson simpsons sims sin since sing singer singh singing single singles sink sip sir sister sisters sit site sitemap sites sitting situated six sixth size sized sizes skating ski skiing skill skilled skills skin skins skip skirt skirts sku sky skype slave sleep sleeping sleeps sleeve slide slides slight slightly slim slip slope slot slots slovak slovakia slovenia slow slowly slut sluts small smaller smallest smart smell smile smilies smith smoke smoking smooth sms smtp snake snap snapshot snow soa soap soc soccer social society socket socks sodium sofa soft softball software soil sol solar solaris sold soldier soldiers sole solely solid solo solomon solution solve solved solving soma somalia some somebody somehow someone somerset somewhat son song songs sonic sons sony soon soonest sorry sort sorted sorts sought soul souls sound sounds soup source sources south southern soviet sox spa space spaces spain spam span spanish spank spanking sparc spare spas spatial speak speaker speakers speaking speaks spears spec special specials species specific specify specs spectrum speech speeches speed speeds spell spelling spencer spend spending spent sperm sphere spice spider spies spin spine spirit spirits split spoke spoken sponsor sponsors sport sporting sports spot spots spouse spray spread spring springer springs sprint spy spyware sql squad square squirt src sri ssl stable stack stadium staff staffing stage stages stake stamp stamps stan stand standard standing stands stanford stanley star starring stars start started starter starting starts startup stat state stated states static stating station stations stats status statute statutes stay stayed staying stays std ste steady steal steam steel steering stem step stephen steps stereo sterling steve steven stevens stewart stick sticker stickers sticks sticky still stock stocks stolen stomach stone stones stood stop stopped stopping stops storage store stored stores stories storm story str straight strain strand strange stranger strap strategy stream streams street streets strength stress stretch strict strictly strike strikes striking string strings strip stripes strips stroke strong stronger strongly struck struct struggle stuart stuck stud student students studied studies studio studios study studying stuff stuffed stunning stupid style styles stylish stylus sub subaru subject subjects sublime submit subtle suburban succeed success such suck sucking sucks sudan sudden suddenly sue suffer suffered sugar suggest suggests suicide suit suitable suite suited suites suits sullivan sum summary summer summit sun sunday sunny sunrise sunset sunshine super superb superior supplied supplier supplies supply support supports suppose supposed supreme sur sure surely surf surface surfaces surfing surge surgeon surgeons surgery surgical surname surplus surprise surrey surround survey surveys survival survive survivor susan suse suspect sussex suzuki swap sweden swedish sweet swift swim swimming swing swingers swiss switch switched switches sword sydney symantec symbol symbols sympathy symphony symptoms sync syndrome synopsis syntax syracuse syria sys system systems tab table tables tablet tablets tabs tackle tactics tag tagged tags tahoe tail taiwan take taken takes taking tale talent talented tales talk talked talking talks tall tamil tampa tan tank tanks tanzania tap tape tapes tar target targeted targets tariff task tasks taste tattoo taught tax taxation taxes taxi taylor tba tcp tea teach teacher teachers teaches teaching team teams tear tears tech techno ted teddy tee teen teenage teens teeth tel telecom tell telling tells temp template temple temporal ten tenant tend tender tennis tension tent term terminal terms terrace terrain terrible terror terry test tested testing tests tex texas text textbook textile textiles texts texture tft tgp thai thailand than thank thanks that thats the theater theaters theatre thee theft thehun their them theme themes then theology theorem theories theory therapy there thereby thereof thermal these thesis theta they thick thin thing things think thinking thinkpad thinks third thirty this thomas thompson thomson thong thongs thorough those thou though thought thoughts thousand thread threaded threads threat threats three thriller throat through throw throwing thrown throws thru thu thumb thumbs thunder thursday thus thy ticket tickets tide tie tied tier ties tiffany tiger tigers tight til tile tiles till tim timber time timeline timely timer times timing timothy tin tiny tion tions tip tips tire tired tires tissue tit titanium titans title titled titles tits titten tmp tobacco tobago today todd toddler toe together toilet token tokyo told toll tom tomato tomatoes tommy tomorrow ton tone toner tones tongue tonight tons tony too took tool toolbar toolbox toolkit tools tooth top topic topics topless tops toronto torture toshiba total totally totals touch touched tough tour touring tourism tourist tours toward towards tower towers town towns township toxic toy toyota toys trace track tracked tracker tracking tracks tract tractor tracy trade trader trades trading traffic tragedy trail trailer trailers trails train trained trainer trainers training trains tramadol trance tranny trans transfer transit transmit trap trash trauma travel traveler travels travesti travis tray treasure treasury treat treated treating treaty tree trees trek trembl trend trends treo tri trial trials triangle tribal tribe tribes tribunal tribune tribute trick tricks tried tries trigger trim trinidad trinity trio trip triple trips triumph trivia troops tropical trouble trout troy truck trucks true truly trunk trust trusted trustee trustees trusts truth try trying tsunami tub tube tubes tucson tue tuesday tuition tulsa tumor tune tuner tunes tuning tunisia tunnel turbo turkey turkish turn turned turner turning turns turtle tutorial tvs twelve twenty twice twiki twin twinks twins twist twisted two tyler type types typical typing uganda ugly ukraine ultimate ultra ultram una unable uncle und under undo une uni unified uniform union unions unique unit united units unity univ universe unix unknown unless unlike unlikely unlock unsigned until untitled unto unusual unwrap upc upcoming update updated updates updating upgrade upgrades upload uploaded upon upper ups upset upskirt upskirts urban urge urgent uri url urls uruguay urw usa usage usb usc usd usda use used useful user username users uses usgs using usps usr usual usually utah utc utility utilize utils vacation vaccine vacuum vagina val valid validity valium valley valuable value valued values valve valves vampire van vanilla var variable variance varied varies variety various vary varying vast vat vatican vault vcr vector vegas vehicle vehicles velocity velvet vendor vendors venice venture ventures venue venues ver verbal verde verified verify verizon vermont vernon verse version versions versus vertex vertical very vessel vessels veteran veterans vhs via viagra vibrator vic vice victim victims victor victoria victory vid video videos vids vienna vietnam view viewed viewer viewers viewing views vii viii viking villa village villages villas vincent vintage vinyl violence violent violin vip viral virgin virginia virtual virtue virus viruses visa visible vision visit visited visiting visitor visitors visits vista visual vital vitamin vitamins vocal vocals voice voices void voip vol volt voltage volume volumes volvo von vote voted voters votes voting voyeur voyuer vpn vsnet wage wages wagner wagon wait waiting waiver wake wal wales walk walked walker walking walks wall wallace wallet walls walnut walt walter wan wang wanna want wanted wanting wants war warcraft ward ware warm warming warned warner warning warnings warrant warranty warren warrior warriors wars was wash washer washing waste watch watched watches watching water waters watson watt watts wav wave waves wax way wayne ways weak wealth weapon weapons wear wearing weather web webcam webcams webcast weblog weblogs webpage webshots website websites webster wed wedding weddings weed week weekend weekends weekly weeks weight weighted weights weird welcome welding welfare well wellness wells welsh wendy went were wesley west western wet whale what whatever whats wheat wheel wheels when whenever where whereas wherever whether which while whilst white who whole whom whore whose why wichita wicked wide widely wider width wife wifi wiki wild wildlife wiley will william williams willing willow wilson win wind window windows winds windsor wine wines wing wings winner winners winning wins winston winter wire wired wireless wires wiring wisdom wise wish wishes wishing wishlist wit witch with within without witness wives wizard wma wolf woman women womens won wonder wood wooden woods wool word words work worked worker workers workflow working workout works workshop world worldcat worlds worldsex worm worn worried worry worse worship worst worth worthy would wound wow wrap wrapped wrapping wright wrist write writer writers writes writing writings written wrong wrote wto www wyoming xanax xbox xerox xhtml xml xnxx xxx yacht yahoo yale yamaha yang yard yards yarn yea yeah year yearly years yeast yellow yemen yen yes yet yield yields yoga york you young younger your yours yourself youth yrs yukon zambia zdnet zealand zen zero zimbabwe zinc zip zoloft zone zones zoning zoo zoom zope zshops zum zus').split(' ');
  const DICT_SET = new Set(DICT);
  const letterScore = { a: 1, b: 3, c: 3, d: 2, e: 1, f: 4, g: 2, h: 4, i: 1, j: 8, k: 5, l: 1, m: 3, n: 1, o: 1, p: 3, q: 10, r: 1, s: 1, t: 1, u: 1, v: 4, w: 4, x: 8, y: 4, z: 10 };
  const scrabbleScore = function (word) {
    let total = 0;
    for (const ch of String(word).toLowerCase()) total += letterScore[ch] ?? 0;
    return total;
  };
  const checkWord = /^(?:is |define |spell |check )?([a-z]{3,15})(?: a word| a real word)?$/.exec(said)
    || /(?:dictionary|define|spell) ([a-z]{3,15})/.exec(said);
  if (checkWord !== null && checkWord[1] !== undefined && /word|dictionary|spell|define/.test(said)) {
    const word = checkWord[1];
    return DICT_SET.has(word)
      ? word + ' is in my dictionary. scrabble score ' + scrabbleScore(word) + '.'
      : word + ' is not in my ten-thousand-word list — it may still be a real word, just a rarer one.';
  }
  if (/scrabble score/.test(said)) {
    const word = /scrabble score (?:of |for )?([a-z]+)/.exec(said);
    if (word !== null && word[1] !== undefined) return word[1] + ' scores ' + scrabbleScore(word[1]) + ' in scrabble.';
    return 'say "scrabble score of quartz".';
  }
  const rackSaid = /(?:words from|scrabble rack|best words from|anagram of|anagram) ([a-z ]{3,15})/.exec(said);
  if (rackSaid !== null && rackSaid[1] !== undefined) {
    const letters = rackSaid[1].replace(/[^a-z]/g, '');
    const pool = letters.split('');
    const found = [];
    for (const word of DICT) {
      if (word.length < 3 || word.length > letters.length) continue;
      const copy = pool.slice();
      let ok = true;
      for (const ch of word) {
        const at = copy.indexOf(ch);
        if (at < 0) { ok = false; break; }
        copy.splice(at, 1);
      }
      if (ok) found.push(word);
    }
    found.sort((a, b) => b.length - a.length || scrabbleScore(b) - scrabbleScore(a));
    const all = /anagram/.test(said);
    const picks = (all ? found.filter(word => word.length === letters.length) : found).slice(0, 10);
    return picks.length === 0 ? 'no words in my list from those letters.' : 'from ' + letters + ': ' + picks.join(', ') + '.';
  }
  const endsSaid = /words (?:ending|that end) (?:in|with) ([a-z]{2,6})/.exec(said);
  if (endsSaid !== null && endsSaid[1] !== undefined) {
    const hits = DICT.filter(word => word.endsWith(endsSaid[1])).slice(0, 10);
    return hits.length === 0 ? 'none in my list.' : hits.join(', ') + '.';
  }
  const startsSaid = /words (?:starting|that start) (?:with|in) ([a-z]{1,6})/.exec(said);
  if (startsSaid !== null && startsSaid[1] !== undefined) {
    const hits = DICT.filter(word => word.startsWith(startsSaid[1])).slice(0, 10);
    return hits.length === 0 ? 'none in my list.' : hits.join(', ') + '.';
  }
  if (/how many words|dictionary size|word list size/.test(said)) {
    return 'my dictionary holds ' + DICT.length + ' common words of three to eight letters, here on the device.';
  }

  // ---------------------------------------------------------------- go (9x9)
  // A real board: liberties, captures, suicide refused, repeated positions refused.
  const GO = (function () {
    const N = 9;
    let board = new Array(N * N).fill(0);
    let turn = 1; // 1 black (player), 2 white (massai)
    const seen = new Set();
    function neighbours(i) {
      const row = Math.floor(i / N), col = i % N, out = [];
      if (row > 0) out.push(i - N);
      if (row < N - 1) out.push(i + N);
      if (col > 0) out.push(i - 1);
      if (col < N - 1) out.push(i + 1);
      return out;
    }
    function group(i) {
      const color = board[i];
      const stones = new Set([i]);
      const stack = [i];
      let liberties = 0;
      const libertySet = new Set();
      while (stack.length > 0) {
        const at = stack.pop();
        for (const n of neighbours(at)) {
          if (board[n] === 0) libertySet.add(n);
          else if (board[n] === color && !stones.has(n)) { stones.add(n); stack.push(n); }
        }
      }
      liberties = libertySet.size;
      return { stones: [...stones], liberties };
    }
    function key() { return board.join('') + '|' + turn; }
    function legal(i, color) {
      if (i < 0 || i >= N * N || board[i] !== 0) return false;
      const test = board.slice();
      test[i] = color;
      const original = board;
      board = test;
      let captured = 0;
      for (const n of neighbours(i)) {
        if (board[n] !== 0 && board[n] !== color) {
          const g = group(n);
          if (g.liberties === 0) for (const s of g.stones) { board[s] = 0; captured += 1; }
        }
      }
      const own = group(i);
      const suicide = own.liberties === 0 && captured === 0;
      const next = key();
      board = original;
      if (suicide) return false;
      if (seen.has(next)) return false;
      return true;
    }
    function play(i, color) {
      if (!legal(i, color)) return false;
      seen.add(key());
      board[i] = color;
      for (const n of neighbours(i)) {
        if (board[n] !== 0 && board[n] !== color) {
          const g = group(n);
          if (g.liberties === 0) for (const s of g.stones) board[s] = 0;
        }
      }
      turn = color === 1 ? 2 : 1;
      return true;
    }
    function areaScore() {
      let black = 0, white = 0;
      for (const cell of board) { if (cell === 1) black += 1; else if (cell === 2) white += 1; }
      const visited = new Set();
      for (let i = 0; i < N * N; i += 1) {
        if (board[i] !== 0 || visited.has(i)) continue;
        const region = []; const stack = [i]; const borders = new Set();
        while (stack.length > 0) {
          const at = stack.pop();
          if (visited.has(at)) continue;
          visited.add(at); region.push(at);
          for (const n of neighbours(at)) {
            if (board[n] === 0) stack.push(n); else borders.add(board[n]);
          }
        }
        if (borders.size === 1) { if (borders.has(1)) black += region.length; else white += region.length; }
      }
      return { black, white };
    }
    function render() {
      const glyph = ['.', 'X', 'O'];
      const rows = [];
      for (let r = 0; r < N; r += 1) {
        rows.push((N - r) + ' ' + board.slice(r * N, r * N + N).map(v => glyph[v]).join(' '));
      }
      rows.push('  a b c d e f g h i');
      return rows.join('\n');
    }
    function coordOf(text) {
      const match = /^([a-i])([1-9])$/.exec(String(text).toLowerCase().trim());
      if (match === null) return -1;
      return (N - Number(match[2])) * N + 'abcdefghi'.indexOf(match[1]);
    }
    function aiMove() {
      let best = null; let bestScore = -1;
      for (let i = 0; i < N * N; i += 1) {
        if (!legal(i, 2)) continue;
        const before = board.slice();
        board[i] = 2;
        let captures = 0;
        for (const n of neighbours(i)) {
          if (board[n] === 1) { const g = group(n); if (g.liberties === 0) captures += g.stones.length; }
        }
        const own = group(i);
        const score = captures * 40 + own.liberties * 2 + (Math.random() * 3);
        board = before;
        if (score > bestScore) { bestScore = score; best = i; }
      }
      return best;
    }
    return {
      reset: function () { board = new Array(N * N).fill(0); turn = 1; seen.clear(); },
      playCoord: function (text) {
        const i = coordOf(text);
        if (i < 0) return 'squares are a1 to i9.';
        if (!play(i, turn)) return 'that move is not legal (occupied, suicide, or a repeated position).';
        let answer = '';
        if (turn === 2) {
          const move = aiMove();
          if (move === null) { turn = 1; answer = 'i pass.'; }
          else { play(move, 2); answer = 'i play ' + 'abcdefghi'[move % N] + (N - Math.floor(move / N)) + '. '; }
        }
        return answer + '\n' + render();
      },
      pass: function () { turn = turn === 1 ? 2 : 1; const move = aiMove(); if (move !== null) play(move, 2); return 'you passed. i play.\n' + render(); },
      score: function () { const s = areaScore(); return 'black ' + s.black + ' · white ' + s.white; },
      board: function () { return board.join(''); },
      render: render,
      turn: function () { return turn; },
    };
  })();
  if (/^(play )?go$|^go game$|^play go with me$/.test(said)) {
    GO.reset();
    return 'go, 9 by 9. you are black. call a point like "d4" (columns a-i, rows 1-9). say "pass" or "score".\n' + GO.render();
  }
  if (/^(?:move |play |place )?([a-i][1-9])$/.test(said) || /^go ([a-i][1-9])$/.test(said)) {
    const coord = /([a-i][1-9])$/.exec(said);
    if (coord !== null) return GO.playCoord(coord[1] ?? '');
  }
  if (/^(pass|i pass)$/.test(said)) return GO.pass();
  if (/^go score$|^score the go game$/.test(said)) return GO.score();
  // ---------------------------------------------------------------- units, sky, games
  // Everything here is arithmetic in the page: no network, no download.
  const unitTable = {
    mm: { kind: 'length', m: 0.001 }, cm: { kind: 'length', m: 0.01 }, m: { kind: 'length', m: 1 },
    km: { kind: 'length', m: 1000 }, in: { kind: 'length', m: 0.0254 }, inch: { kind: 'length', m: 0.0254 },
    inches: { kind: 'length', m: 0.0254 }, ft: { kind: 'length', m: 0.3048 }, feet: { kind: 'length', m: 0.3048 },
    foot: { kind: 'length', m: 0.3048 }, yd: { kind: 'length', m: 0.9144 }, mile: { kind: 'length', m: 1609.344 },
    miles: { kind: 'length', m: 1609.344 }, mi: { kind: 'length', m: 1609.344 },
    mg: { kind: 'mass', kg: 0.000001 }, g: { kind: 'mass', kg: 0.001 }, kg: { kind: 'mass', kg: 1 },
    lb: { kind: 'mass', kg: 0.45359237 }, lbs: { kind: 'mass', kg: 0.45359237 }, oz: { kind: 'mass', kg: 0.0283495 },
    ml: { kind: 'volume', l: 0.001 }, l: { kind: 'volume', l: 1 }, litre: { kind: 'volume', l: 1 },
    liter: { kind: 'volume', l: 1 }, gallons: { kind: 'volume', l: 3.785411784 }, gallon: { kind: 'volume', l: 3.785411784 },
    gal: { kind: 'volume', l: 3.785411784 },
  };
  const convertSaid = /(?:how many|what is|convert)\s+(-?\d+(?:\.\d+)?)\s*([a-z°]+)s?\s+(?:in|to|into|as)\s+([a-z°]+)s?/i.exec(said);
  if (convertSaid !== null) {
    const value = Number(convertSaid[1]);
    const from = convertSaid[2].toLowerCase().replace('°', '');
    const to = convertSaid[3].toLowerCase().replace('°', '');
    if (/^(c|f|celsius|fahrenheit)$/.test(from) && /^(c|f|celsius|fahrenheit)$/.test(to)) {
      const celsius = from.startsWith('c') ? value : (value - 32) * 5 / 9;
      const answer = to.startsWith('c') ? celsius : celsius * 9 / 5 + 32;
      return value + ' degrees ' + from.toUpperCase().slice(0, 1) + ' is ' + answer.toFixed(1) + ' degrees ' + to.toUpperCase().slice(0, 1) + '.';
    }
    const source = unitTable[from];
    const target = unitTable[to];
    if (source !== undefined && target !== undefined && source.kind === target.kind) {
      const base = source.kind === 'length' ? value * source.m : source.kind === 'mass' ? value * source.kg : value * source.l;
      const answer = source.kind === 'length' ? base / target.m : source.kind === 'mass' ? base / target.kg : base / target.l;
      return value + ' ' + from + ' is ' + Number(answer.toFixed(4)) + ' ' + to + '.';
    }
    return 'i can convert length (mm, cm, m, km, in, ft, yd, miles), mass (mg, g, kg, lb, oz), volume (ml, l, gallons) and c/f.';
  }

  // The moon: position in the synodic cycle gives phase, next full and next new.
  const SYNODIC = 29.530588853;
  const NEW_MOON_EPOCH = Date.UTC(2000, 0, 6, 18, 14);
  function moonPhase(at) {
    const days = (at - NEW_MOON_EPOCH) / 86400000;
    const phase = ((days % SYNODIC) + SYNODIC) % SYNODIC / SYNODIC;
    return phase;
  }
  function nextMoon(targetPhase, from) {
    const days = (from - NEW_MOON_EPOCH) / 86400000;
    const current = ((days % SYNODIC) + SYNODIC) % SYNODIC;
    let ahead = targetPhase * SYNODIC - current;
    if (ahead <= 0.05) ahead += SYNODIC;
    return new Date(from + ahead * 86400000);
  }
  if (/moon|full moon|new moon|lunar/.test(said)) {
    const now = new Date();
    const phase = moonPhase(now.getTime());
    const names = ['new moon', 'waxing crescent', 'first quarter', 'waxing gibbous', 'full moon', 'waning gibbous', 'last quarter', 'waning crescent'];
    const name = names[Math.round(phase * 8) % 8];
    const illumination = Math.round((1 - Math.cos(phase * 2 * Math.PI)) / 2 * 100);
    const nextFull = nextMoon(0.5, now.getTime());
    const nextNew = nextMoon(0, now.getTime());
    if (/next full/.test(said)) return 'the next full moon is ' + nextFull.toDateString() + ' (about ' + Math.round((nextFull - now) / 86400000) + ' days).';
    if (/next new/.test(said)) return 'the next new moon is ' + nextNew.toDateString() + '.';
    return 'tonight the moon is ' + name + ', about ' + illumination + '% lit. the next full moon is ' + nextFull.toDateString() + '; the next new moon is ' + nextNew.toDateString() + '.';
  }
  const eclipseTable = [
    ['2026-02-17', 'annular solar eclipse'], ['2026-03-03', 'total lunar eclipse'],
    ['2026-08-12', 'total solar eclipse'], ['2026-08-28', 'partial lunar eclipse'],
  ];
  if (/eclipse/.test(said)) {
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = eclipseTable.filter(([date]) => date >= today);
    if (upcoming.length === 0) return 'my eclipse table ends in 2026. eclipses need accurate tables; i can add later years when you want.';
    return 'from my table: ' + upcoming.slice(0, 2).map(([date, type]) => date + ' — ' + type).join('; ') + '. eclipse times depend on where you are.';
  }
  const zodiac = [
    ['capricorn', 1, 1, 1, 19], ['aquarius', 1, 20, 2, 18], ['pisces', 2, 19, 3, 20],
    ['aries', 3, 21, 4, 19], ['taurus', 4, 20, 5, 20], ['gemini', 5, 21, 6, 20],
    ['cancer', 6, 21, 7, 22], ['leo', 7, 23, 8, 22], ['virgo', 8, 23, 9, 22],
    ['libra', 9, 23, 10, 22], ['scorpio', 10, 23, 11, 21], ['sagittarius', 11, 22, 12, 21],
    ['capricorn', 12, 22, 12, 31],
  ];
  const zodiacSaid = /zodiac.*?(\d{1,2})\s*(?:st|nd|rd|th)?\s*(?:of\s*)?(january|february|march|april|may|june|july|august|september|october|november|december)|(january|february|march|april|may|june|july|august|september|october|november|december)\s*(\d{1,2})/i.exec(said);
  if (zodiacSaid !== null) {
    const monthNames = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
    const monthName = (zodiacSaid[2] || zodiacSaid[3] || '').toLowerCase();
    const day = Number(zodiacSaid[1] || zodiacSaid[4] || 0);
    const month = monthNames.indexOf(monthName) + 1;
    if (month > 0 && day >= 1 && day <= 31) {
      const found = zodiac.find(([name, m1, d1, m2, d2]) => (month === m1 && day >= d1) || (month === m2 && day <= d2));
      return (found !== undefined ? 'that is ' + found[0] + ' (sun sign).' : 'that date has no sign.') + ' the moon is a different sign, of course.';
    }
    return 'say the date like "zodiac for august 12".';
  }
  if (/constellations?|big dipper|orion|north star/.test(said)) {
    return 'northern sky: the Big Dipper in the north-west points to Polaris; Orion dominates winter evenings with the belt of three stars; the summer triangle is Vega, Deneb and Altair. zodiac constellations follow the sun path: aries, taurus, gemini, cancer, leo, virgo, libra, scorpio, sagittarius, capricorn, aquarius, pisces.';
  }

  // --- tic-tac-toe: the engine plays a perfect game ---
  const tttLines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  let tttBoard = null;
  function tttWinner(position) {
    for (const [a, b, c] of tttLines) {
      if (position[a] !== '' && position[a] === position[b] && position[a] === position[c]) return position[a];
    }
    return position.every(cell => cell !== '') ? 'draw' : '';
  }
  function tttBest(position, player) {
    const winner = tttWinner(position);
    if (winner === 'X') return { score: 1 };
    if (winner === 'O') return { score: -1 };
    if (winner === 'draw') return { score: 0 };
    let best = { score: player === 'O' ? 2 : -2 };
    for (let i = 0; i < 9; i += 1) {
      if (position[i] !== '') continue;
      position[i] = player;
      const result = tttBest(position, player === 'X' ? 'O' : 'X');
      position[i] = '';
      const score = result.score;
      if (player === 'O' ? score > best.score : score < best.score) best = { score, move: i };
      if (player === 'O' ? score === 1 : score === -1) break;
    }
    return best;
  }
  function tttRender() {
    if (tttBoard === null) return '';
    const glyph = { X: 'X', O: 'O', '': '·' };
    return [0, 3, 6].map(row => glyph[tttBoard[row]] + ' ' + glyph[tttBoard[row + 1]] + ' ' + glyph[tttBoard[row + 2]]).join('\n');
  }
  if (/tic ?tac ?toe|noughts and crosses/.test(said)) {
    tttBoard = new Array(9).fill('');
    return 'tic-tac-toe. you are X. say a square 1-9 (top row 1 2 3, bottom 7 8 9).\n' + tttRender();
  }

  // --- word search generator: a real grid, offline ---
  const wordThemes = {
    space: ['COMET', 'ORBIT', 'LUNAR', 'SOLAR', 'NEBULA', 'ROCKET', 'SATURN', 'METEOR', 'ECLIPSE', 'GALAXY'],
    animals: ['BADGER', 'COYOTE', 'FALCON', 'OTTER', 'RAVEN', 'MOOSE', 'LYNX', 'BEAVER', 'SALMON', 'HERON'],
    survival: ['TINDER', 'SIGNAL', 'SHELTER', 'WATER', 'FIRST', 'SHELTER', 'WHISTLE', 'COMPASS'],
    food: ['BANNOCK', 'JERKY', 'STEW', 'BREAD', 'CHEESE', 'APPLE', 'HONEY', 'OATS'],
    tools: ['HAMMER', 'WRENCH', 'PLIERS', 'CHISEL', 'LEVEL', 'TAPE', 'DRILL', 'VISE'],
    chess: ['CASTLE', 'KNIGHT', 'BISHOP', 'ROOK', 'QUEEN', 'KING', 'PAWN', 'CHECK'],
    electric: ['CABLE', 'BREAKER', 'FUSE', 'VOLT', 'AMPERE', 'GROUND', 'CIRCUIT', 'OHMS'],
  };
  if (/word ?search|wordsearch/.test(said)) {
    const themeMatch = /(space|animals?|survival|food|tools?|chess|electric\w*)/.exec(said);
    const theme = themeMatch !== null ? themeMatch[1].replace(/s$/, '') : 'space';
    const words = (wordThemes[theme] || wordThemes.space).slice(0, 8);
    const size = 12;
    const grid = Array.from({ length: size }, () => new Array(size).fill(''));
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const directions = [[1, 0], [0, 1], [1, 1], [-1, 1], [1, -1], [0, -1], [-1, 0], [-1, -1]];
    const placed = [];
    for (const word of words) {
      let placedWord = false;
      for (let attempt = 0; attempt < 80 && !placedWord; attempt += 1) {
        const [dr, dc] = directions[Math.floor(Math.random() * directions.length)];
        const row = Math.floor(Math.random() * size);
        const col = Math.floor(Math.random() * size);
        const endRow = row + dr * (word.length - 1);
        const endCol = col + dc * (word.length - 1);
        if (endRow < 0 || endRow >= size || endCol < 0 || endCol >= size) continue;
        let fits = true;
        for (let i = 0; i < word.length; i += 1) {
          const cell = grid[row + dr * i][col + dc * i];
          if (cell !== '' && cell !== word[i]) { fits = false; break; }
        }
        if (!fits) continue;
        for (let i = 0; i < word.length; i += 1) grid[row + dr * i][col + dc * i] = word[i];
        placed.push(word);
        placedWord = true;
      }
    }
    for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) {
      if (grid[r][c] === '') grid[r][c] = alphabet[Math.floor(Math.random() * 26)];
    }
    const lines = grid.map(row => row.join(' '));
    return 'word search (' + theme + ') — find: ' + placed.join(', ') + '\n' + lines.join('\n') + '\nsay "make another word search about food".';
  }

  // ---------------------------------------------------------------- the private vault
  // Values kept only on this phone, encrypted by the Android Keystore via the bridge.
  const vaultHost = window.MassaiHost;
  const vaultReady = vaultHost && vaultHost.vaultPut && vaultHost.vaultGet;
  const rememberSaid = /^(?:remember|save|keep) (?:that )?(?:my |our )?(.+?)(?: is| are| =|:)\s*(.+)$/.exec(said);
  if (rememberSaid !== null && rememberSaid[1] !== undefined && rememberSaid[2] !== undefined) {
    const label = rememberSaid[1].trim();
    const value = rememberSaid[2].trim();
    if (!vaultReady) return 'the vault lives in the app on the phone, not in the browser.';
    try {
      vaultHost.vaultPut(label, value);
      return 'kept in the vault: ' + label + '. stored encrypted on this phone only, never uploaded. say "what is my ' + label + '" to recall it.';
    } catch (error) { return 'the vault did not take it.'; }
  }
  const vaultAsk = /^(?:what is|what.'s|read|recall) my (.+)$/.exec(said);
  if (vaultAsk !== null && vaultAsk[1] !== undefined) {
    const label = vaultAsk[1].trim();
    if (!vaultReady) return 'the vault lives in the app on the phone.';
    try {
      const value = String(vaultHost.vaultGet(label) || '');
      if (value === '') return 'nothing called ' + label + ' is in the vault. say "remember my ' + label + ' is ...".';
      return label + ': ' + value + ' (from the vault on this phone).';
    } catch (error) { return 'the vault did not answer.'; }
  }
  if (/^(?:what.'s in )?my vault$|what do you have saved privately|private notes?$/.test(said)) {
    if (!vaultReady) return 'the vault lives in the app on the phone.';
    try {
      const list = String(vaultHost.vaultList() || '');
      if (list === '') return 'the vault is empty. say "remember my blood type is ...".';
      return 'in the vault: ' + list.split(';').join(', ') + '. say "what is my <label>" to read one.';
    } catch (error) { return 'the vault did not answer.'; }
  }
  const forgetSaid = /^forget (?:my |our )?(.+)$/.exec(said);
  if (forgetSaid !== null && forgetSaid[1] !== undefined) {
    if (!vaultReady) return 'the vault lives in the app on the phone.';
    try {
      const removed = vaultHost.vaultRemove(forgetSaid[1].trim());
      return removed ? 'forgotten: ' + forgetSaid[1].trim() + '.' : 'nothing called ' + forgetSaid[1].trim() + ' was in the vault.';
    } catch (error) { return 'the vault did not answer.'; }
  }

  // ---------------------------------------------------------------- home, car, build
  // The light on the dash, the shut-off in the basement, the box in the trunk.
  const OBD = {
    P0300: 'random or multiple cylinder misfire. do not drive hard; check plugs, coils, vacuum leaks, fuel pressure. a flashing check-engine light means stop.',
    P0301: 'misfire on cylinder 1. swap coil and plug with another cylinder to see if the code follows.',
    P0171: 'bank 1 too lean: look for a vacuum leak, dirty MAF, weak fuel pump or clogged filter before replacing parts.',
    P0420: 'catalyst efficiency below threshold. often the downstream O2 sensor or an exhaust leak; confirm before replacing the converter.',
    P0128: 'coolant below thermostat range: usually a stuck-open thermostat, a cheap part.',
    P0442: 'small evaporative leak: start with the fuel cap, then hoses and purge valve.',
    P0455: 'large evaporative leak: often the fuel cap left loose or a disconnected hose.',
    P0101: 'mass air flow range fault: clean the MAF with MAF cleaner only, check for air leaks after the sensor.',
    P0335: 'crankshaft position sensor: no-start or stalling, often a tow.',
    U0100: 'lost communication with the engine control module: check battery, grounds, CAN wiring and fuses first.',
  };
  const codeFound = /\b([pbu c]\d{4})\b/i.exec(said);
  if (codeFound !== null && codeFound[1] !== undefined) {
    const code = codeFound[1].toUpperCase();
    const meaning = OBD[code]
      || OBD[code.replace(/^P0(\d)(\d\d)$/, 'P0$1$2')]
      || undefined;
    return meaning !== undefined
      ? code + ': ' + meaning + ' (read the freeze-frame data and confirm before buying parts.)'
      : code + ': i do not have that one stored. a scanner with live data and the freeze-frame is the right next step.';
  }
  if (/check engine|warning light|dashboard light|dash light/.test(said)) {
    return 'steady amber check-engine: a fault is stored, read it soon. flashing amber: stop driving. red oil can: oil pressure, stop safely and switch off. red thermometer: overheating, stop and let it cool. red battery: charging system. red brake: handbrake then fluid. amber tyre: pressure. blue thermometer: cold, normal. ask me a code like "what does p0420 mean".';
  }
  const boxMatch = /box\s*(?:volume|air ?space)?\s*(?:of|is|at)?\s*(\d+(?:\.\d+)?)\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:in|inch|inches)?/i.exec(said);
  if (boxMatch !== null) {
    const h = Number(boxMatch[1]); const w = Number(boxMatch[2]); const d = Number(boxMatch[3]);
    const t = 0.75;
    const gross = ((h - 2 * t) * (w - 2 * t) * (d - 2 * t)) / 1728;
    const port = /port\s*(\d+(?:\.\d+)?)\s*(?:cu ?ft|cubic feet)/i.exec(said);
    const displacement = /(?:driver|sub)\s*(?:disp\w*)?\s*(\d+(?:\.\d+)?)\s*(?:cu ?ft|cubic feet)/i.exec(said);
    const net = gross - (port !== null && port[1] !== undefined ? Number(port[1]) : 0)
      - (displacement !== null && displacement[1] !== undefined ? Number(displacement[1]) : 0);
    return 'a box ' + h + ' x ' + w + ' x ' + d + ' inches with 3/4 inch walls is about ' + gross.toFixed(2)
      + ' cubic feet gross' + (net !== gross ? ', ' + net.toFixed(2) + ' net' : '') + ' ('
      + (gross * 28.3168).toFixed(1) + ' litres gross). the driver displacement and port volume must come off that.';
  }
  if (/water (main )?shut.?off|where.?s the water shut|gas (meter|shut.?off)|electrical panel|breaker panel/.test(said)) {
    if (/gas/.test(said)) return 'the gas valve is on the pipe beside the meter; a quarter turn puts the handle across the pipe. if you smell gas: no switches, no phones, get everyone out, then call from outside.';
    if (/electric|breaker/.test(said)) return 'find the main breaker at the top of the panel. switch the individual circuits off first, then the main. never touch a wet panel. if in doubt, call an electrician.';
    return 'the water main is usually where the pipe enters near the meter or front wall. turn clockwise to close, then open a tap to drain the line. know its location before you need it.';
  }
  if (/where is my|my places|saved places|open my place/.test(said)) {
    const places = (function () {
      try { const raw = JSON.parse(window.localStorage.getItem('massai_places') || '[]'); return Array.isArray(raw) ? raw : [] }
      catch (error) { return [] }
    })();
    if (places.length === 0) return 'you have not saved any places yet. say "save this place as home".';
    const wanted = /(?:where is my|open my place)\s+(.+)$/.exec(said);
    if (wanted !== null && wanted[1] !== undefined) {
      const name = wanted[1].trim();
      const found = places.find(function (place) { return String(place.name).toLowerCase() === name; });
      if (found === undefined) return 'no place called ' + name + ' is saved. saved: ' + places.map(p => p.name).join(', ') + '.';
      if (found.lat !== undefined && found.lon !== undefined) {
        try { if (window.MassaiHost && window.MassaiHost.openUrl) window.MassaiHost.openUrl('geo:' + found.lat + ',' + found.lon + '?q=' + encodeURIComponent(found.name)); } catch (error) { void error }
        return found.name + ' is at ' + found.lat + ', ' + found.lon + '. opening the map.';
      }
      return found.name + (found.note ? ': ' + found.note : ' has no coordinates saved.');
    }
    return 'saved places: ' + places.map(function (place) {
      return place.name + (place.lat !== undefined ? ' (' + place.lat + ', ' + place.lon + ')' : '');
    }).join(' · ') + '. say "open <name> in maps".';
  }
  const savePlace = /save (?:this place|a place|place) as (.+?)(?: at (-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?))?$/.exec(said)
    || /save (.+?) at (-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)$/.exec(said);
  if (savePlace !== null && savePlace[1] !== undefined) {
    const place = { name: savePlace[1].trim(), lat: savePlace[2] !== undefined ? Number(savePlace[2]) : undefined, lon: savePlace[3] !== undefined ? Number(savePlace[3]) : undefined, note: '' };
    try {
      const raw = JSON.parse(window.localStorage.getItem('massai_places') || '[]');
      const list = Array.isArray(raw) ? raw.filter(function (item) { return String(item.name).toLowerCase() !== place.name.toLowerCase() }) : [];
      list.push(place);
      window.localStorage.setItem('massai_places', JSON.stringify(list.slice(-30)));
    } catch (error) { void error }
    return 'saved ' + place.name + (place.lat !== undefined ? ' at ' + place.lat + ', ' + place.lon : ' (add coordinates next time with "at 53.5, -113.5")') + '.';
  }
  // ---------------------------------------------------------------- electrical
  // Copper at 20 C. Ohm's law plus the question that matters in the field: cable size.
  const RHO = 0.017241;
  const RHO_AL = 0.028264;
  const AL_AMPACITY = { '12 AWG': 15, '10 AWG': 25, '8 AWG': 35, '6 AWG': 40, '4 AWG': 55, '2 AWG': 75, '1/0 AWG': 100, '2/0 AWG': 115, '3/0 AWG': 130, '4/0 AWG': 150, '4 mm²': 22, '6 mm²': 28, '10 mm²': 38, '16 mm²': 50, '25 mm²': 65, '35 mm²': 82, '50 mm²': 100, '70 mm²': 125, '95 mm²': 150, '120 mm²': 175 };
  const metalOf = function (textValue) { return /aluminium|aluminum/.test(textValue) ? 'aluminium' : 'copper' };
  const rhoOf = function (metal) { return metal === 'aluminium' ? RHO_AL : RHO };
  const ampOf = function (wire, metal) { return metal === 'aluminium' ? (AL_AMPACITY[wire[0]] ?? Math.round(wire[2] * 0.8)) : wire[2] };
  const WIRES = [
    ['30 AWG', 0.0509, 0.5], ['28 AWG', 0.081, 0.8], ['26 AWG', 0.1281, 1.3], ['24 AWG', 0.2047, 2.1],
    ['22 AWG', 0.3243, 3.3], ['20 AWG', 0.518, 5], ['18 AWG', 0.823, 8], ['16 AWG', 1.309, 11],
    ['14 AWG', 2.081, 15], ['12 AWG', 3.309, 20], ['10 AWG', 5.261, 30], ['8 AWG', 8.367, 40],
    ['6 AWG', 13.3, 55], ['4 AWG', 21.15, 70], ['2 AWG', 33.62, 95], ['1/0 AWG', 53.49, 125],
    ['2/0 AWG', 67.43, 145], ['3/0 AWG', 85.01, 165], ['4/0 AWG', 107.2, 195],
    ['0.5 mm²', 0.5, 3], ['0.75 mm²', 0.75, 6], ['1.0 mm²', 1, 10], ['1.5 mm²', 1.5, 14],
    ['2.5 mm²', 2.5, 18], ['4 mm²', 4, 25], ['6 mm²', 6, 32], ['10 mm²', 10, 45],
    ['16 mm²', 16, 60], ['25 mm²', 25, 80], ['35 mm²', 35, 100], ['50 mm²', 50, 125],
    ['70 mm²', 70, 160], ['95 mm²', 95, 200], ['120 mm²', 120, 240],
  ];
  const ohmsPerMetre = function (mm2) { return RHO / mm2 };
  const findWire = function (text) {
    const token = /(\d{1,2}\s?(?:awg|gauge)|\d\/0\s?awg|\d+(?:\.\d+)?\s?mm(?:²|2))/i.exec(text);
    if (token === null || token[1] === undefined) return null;
    const wanted = token[1].toLowerCase().replace('mm2', 'mm²').replace(/\s+/g, '').replace('gauge', 'awg');
    return WIRES.find(function (wire) {
      return wire[0].toLowerCase().replace(/\s+/g, '') === wanted;
    }) ?? null;
  };
  const ftToM = function (unit) { return /^ft|feet|foot$/i.test(unit) ? 0.3048 : 1 };
  const num = function (text, pattern) {
    const found = pattern.exec(text);
    return found === null ? undefined : Number(found[1]);
  };
  if (/aluminium|aluminum/.test(said) && /copper/.test(said)) {
    return 'copper is 0.01724 ohm per mm² per metre; aluminium is 0.02826, about 1.64 times more resistance, and its ampacity is lower for the same size. aluminium needs connectors rated for it, antioxidant paste and the correct torque — never a copper-only lug. for a long run, expect a bigger aluminium size than copper.';
  }
  if (/ohm'?s? law|v ?= ?ir|voltage equals current/i.test(said)) {
    return 'Ohm\'s law: V = I × R, and power P = V × I. So a 2 ohm load at 3 amps drops 6 volts and dissipates 18 watts. '
      + 'For a cable run, voltage drop = 2 × current × length × resistance per metre (d.c. or single phase); three-phase uses √3.';
  }
  if (/(awg|wire gauge|cable resistance|resistance per (metre|meter))/.test(said) && !/size|gauge for|voltage drop/.test(said)) {
    return 'Copper resistance (20 C): 18 AWG 0.82 mm² / 21 ohm per km · 16 AWG 1.31 / 13.4 · 14 AWG 2.08 / 8.4 · '
      + '12 AWG 3.31 / 5.2 · 10 AWG 5.26 / 3.3 · 8 AWG 8.37 / 2.1 · 6 AWG 13.3 / 1.3 · 4 AWG 21.2 / 0.83 · '
      + '2 AWG 33.6 / 0.52. Ampacity is a guide, not a code ruling.';
  }
  const ampacityOf = /(?:ampacity|how many amps|rating) (?:of|for) (?:(\d{1,2})\s?(?:awg|gauge)|([\d.]+)\s?mm(?:²|2))/i.exec(said);
  if (ampacityOf !== null) {
    const wire = findWire(said);
    if (wire !== null) return wire[0] + ' carries about ' + wire[2] + ' amps in typical free air; bundled, hot or long runs need derating, and local code decides.';
  }
  const dropSaid = /voltage drop/i.test(said) || /drop (?:on|with|of)/i.test(said);
  if (dropSaid) {
    const wire = findWire(said);
    const amps = num(said, /(\d+(?:\.\d+)?)\s?(?:a|amps?|amperes?)\b/i);
    const distMatch = /(\d+(?:\.\d+)?)\s?(m|metres?|meters?|ft|feet|foot)\b/i.exec(said);
    const volts = num(said, /(\d+(?:\.\d+)?)\s?(?:v|volts?)\b/i) ?? 12;
    if (wire !== null && amps !== undefined && distMatch !== null && distMatch[1] !== undefined) {
      const metres = Number(distMatch[1]) * ftToM(distMatch[2] ?? 'm');
      const metal = metalOf(said);
      const drop = 2 * amps * metres * (rhoOf(metal) / wire[1]);
      const pct = volts > 0 ? (drop / volts) * 100 : 0;
      return wire[0] + (metal === 'aluminium' ? ' aluminium' : '') + ' at ' + amps + ' A over ' + metres.toFixed(1) + ' m: ' + drop.toFixed(2) + ' V drop ('
        + pct.toFixed(1) + '% of ' + volts + ' V). ' + (pct > 5 ? 'that is too much — go bigger.' : 'that is acceptable for most runs.');
    }
    return 'say it like: "voltage drop on 10 awg at 20 amps over 30 metres on 12 volts".';
  }
  if (/(cable|wire) (size|gauge)|what (gauge|size)|gauge for/i.test(said)) {
    const amps = num(said, /(\d+(?:\.\d+)?)\s?(?:a|amps?|amperes?)\b/i);
    const distMatch = /(\d+(?:\.\d+)?)\s?(m|metres?|meters?|ft|feet|foot)\b/i.exec(said);
    const volts = num(said, /(\d+(?:\.\d+)?)\s?(?:v|volts?)\b/i) ?? 12;
    if (amps !== undefined && distMatch !== null && distMatch[1] !== undefined) {
      const metres = Number(distMatch[1]) * ftToM(distMatch[2] ?? 'm');
      const allowed = volts <= 48 ? 0.03 : 0.05;
      const metal = metalOf(said);
      const need = (2 * amps * metres * rhoOf(metal)) / Math.max(0.1, volts * allowed);
      const sorted = WIRES.slice().sort(function (a, b) { return a[1] - b[1] });
      const byAmp = sorted.find(function (wire) { return ampOf(wire, metal) >= amps; }) ?? sorted[sorted.length - 1];
      const byDrop = sorted.find(function (wire) { return wire[1] >= need; }) ?? sorted[sorted.length - 1];
      const pick = byDrop[1] > byAmp[1] ? byDrop : byAmp;
      const drop = 2 * amps * metres * (rhoOf(metal) / pick[1]);
      const pct = volts > 0 ? (drop / volts) * 100 : 0;
      return 'for ' + amps + ' A at ' + metres.toFixed(1) + ' m on ' + volts + ' V in ' + metal + ': ' + pick[0] + ' ('
        + pick[1].toFixed(2) + ' mm²), about ' + drop.toFixed(2) + ' V drop (' + pct.toFixed(1) + '%). '
        + 'ampacity for that wire is about ' + ampOf(pick, metal) + ' A. keep the run under ' + (allowed * 100) + '%.';
    }
    return 'say it like: "cable size for 20 amps at 30 metres on 12 volts".';
  }


  const now = new Date();
  // A bare square is a tic-tac-toe move when that game is open.
  {
    const move = /^(?:play |move )?([1-9])$|^(top|middle|bottom) (left|centre|center|right)$/.exec(said);
    if (tttBoard !== null && move !== null) {
      let cell = -1;
      if (move[1] !== undefined) cell = Number(move[1]) - 1;
      else {
        const rows = { top: 0, middle: 1, bottom: 2 };
        const cols = { left: 0, centre: 1, center: 1, right: 2 };
        cell = (rows[move[2]] ?? 0) * 3 + (cols[move[3]] ?? 0);
      }
      if (tttBoard[cell] !== '') return 'that square is taken.';
      tttBoard[cell] = 'X';
      const afterPlayer = tttWinner(tttBoard);
      if (afterPlayer !== '') return afterPlayer === 'draw' ? 'a draw. say "tic tac toe" to play again.' : 'you win. say "tic tac toe" to play again.';
      const reply = tttBest(tttBoard, 'O');
      if (reply.move !== undefined) tttBoard[reply.move] = 'O';
      const afterEngine = tttWinner(tttBoard);
      if (afterEngine !== '') return afterEngine === 'draw' ? 'a draw. say "tic tac toe" to play again.' : 'i win. say "tic tac toe" to play again.';
      return 'my move.\n' + tttRender();
    }
  }

  // time and date
  if (/^(what time is it|what'?s the time|the time)$/.test(said)) {
    return 'it is ' + now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.';
  }
  if (/^(what'?s? the date|what day is it|what is today'?s date)$/.test(said)) {
    return 'it is ' + now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) + '.';
  }
  // arithmetic, spoken or typed
  const spoken = said.replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-')
    .replace(/\btimes\b|\bmultiplied by\b/g, '*').replace(/\bdivided by\b|\bover\b/g, '/')
    .replace(/\bpercent of\b/g, '/100*').replace(/[^0-9+\-*/%^(). ]+/g, ' ').trim();
  if (/^[0-9+\-*/%^(). ]{1,60}$/.test(spoken) && /[0-9]/.test(spoken) && /[+\-*/%^]/.test(spoken)) {
    const value = evaluateArithmetic(spoken);
    if (value !== undefined) return 'that is ' + value + '.';
  }
  // unit conversions
  const convert = /^([0-9.]+)\s*(c|celsius|f|fahrenheit|km|kilometres|kilometers|mi|miles|kg|kilos|lb|pounds|m|metres|meters|ft|feet|l|litres|liters|gal|gallons|cup|cups|ml)$/.test(said);
  if (convert) {
    const [from, to] = convertUnits(said);
    if (from !== undefined) return from + ' ' + to + '.';
  }
  // random
  if (/flip a coin|heads or tails/.test(said)) return Math.random() < 0.5 ? 'heads.' : 'tails.';
  if (/roll (a|one|the)? ?(die|dice)/.test(said)) return 'a ' + (1 + Math.floor(Math.random() * 6)) + '.';
  if (/pick a number/.test(said)) return String(1 + Math.floor(Math.random() * 100)) + '.';
  // battery
  if (/battery/.test(said)) {
    try { const level = window.MassaiHost && window.MassaiHost.battery ? Number(window.MassaiHost.battery()) : NaN
      if (Number.isFinite(level)) return 'the battery is at ' + level + '%.' } catch (error) { void error }
  }
  // open apps (offline-capable: it is a native intent, no internet needed)
  const open = /^open (?:the )?(.{2,40})$/.exec(said);
  if (open !== null && open[1] !== undefined) {
    const name = open[1].trim();
    try {
      const host = window.MassaiHost;
      if (host && typeof host.openApp === 'function' && host.openApp(name)) return 'opening ' + name + '.';
    } catch (error) { void error }
    return 'i cannot find an app called ' + name + ' on this phone.';
  }
  // notes, kept on the device
  const note = /^note(?: that)?[\s:]+(.+)$/.exec(said);
  if (note !== null && note[1] !== undefined) {
    try {
      const saved = JSON.parse(window.localStorage.getItem('massai_notes') ?? '[]');
      const list = Array.isArray(saved) ? saved : [];
      list.push({ at: Date.now(), text: note[1].trim() });
      window.localStorage.setItem('massai_notes', JSON.stringify(list.slice(-200)));
      rememberTurn('user', question);
      rememberTurn('assistant', 'noted.');
      return 'noted. ' + list.slice(-200).length + ' kept here, on this device.';
    } catch (error) { void error; return 'i could not write that down.' }
  }
  if (/^(read|show|what are) my notes|^my notes$/.test(said)) {
    let list = [];
    try { const saved = JSON.parse(window.localStorage.getItem('massai_notes') ?? '[]'); list = Array.isArray(saved) ? saved : [] } catch (error) { void error }
    if (list.length === 0) return 'no notes yet. say "note" and something to keep.';
    return list.slice(-6).map(function (item) { return item.text + '.' }).join(' ');
  }
  if (/my user id|what is my user id|who am i/.test(said)) {
    if (MEMBER_ID !== '') return 'your user id is ' + MEMBER_ID + ' — the mind keeps it with your name.';
    if (VIEWER_NAME !== '' && VIEWER_NAME !== 'guest') return 'you are ' + VIEWER_NAME + ' to me.';
    return 'i know you as a guest here. sign in and i will keep your name and a user id for you.';
  }
  // any settings panel, by name
  const panel = /^open (.{2,30}) settings$/.exec(said);
  if (panel !== null && panel[1] !== undefined) {
    const name = panel[1].trim();
    try {
      if (window.MassaiHost && window.MassaiHost.settings && window.MassaiHost.settings(name)) return 'there.';
    } catch (error) { void error }
    return 'i can open that inside the app — in a browser the phone keeps its own settings.';
  }
  // Voice memos: record, transcribe, keep. The audio never leaves the phone except as text.
  if (/^(record|start) (a )?(memo|note|recording)|^remember this out loud/.test(said)) {
    try {
      const host = window.MassaiHost;
      if (host && typeof host.startMemo === 'function') {
        if (host.startMemo()) return 'recording. say "stop recording" and i will write it down.';
        return 'i could not start the recorder — the microphone may be busy.';
      }
    } catch (error) { void error }
    return 'i can record memos in the app; in a browser i can only keep what you type.';
  }
  if (/^(stop|finish) (the )?(memo|recording)|^stop recording/.test(said)) {
    try {
      const host = window.MassaiHost;
      if (host && typeof host.stopMemo === 'function') {
        const audio = String(host.stopMemo());
        if (audio === 'none' || audio === 'error') return 'there was no memo running.';
        flashNote('writing it down…');
        fetch('/api/transcribe', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ audio, mime: 'audio/mp4' }),
        })
          .then(function (response) { return response.json() })
          .then(function (body) {
            if (body === null || body.ok !== true) { say('i could not transcribe that one.'); return }
            const text = String(body.transcript || '').trim();
            const summary = String(body.summary || '').trim();
            try {
              const saved = JSON.parse(window.localStorage.getItem('massai_memos') || '[]');
              const list = Array.isArray(saved) ? saved : [];
              list.push({ at: Date.now(), text: text, summary: summary });
              window.localStorage.setItem('massai_memos', JSON.stringify(list.slice(-100)));
            } catch (error) { void error }
            say(summary !== '' ? 'kept. ' + summary : 'kept: ' + (text === '' ? 'nothing spoken.' : text));
          })
          .catch(function () { say('i could not reach the transcriber. the memo stayed on the phone only.'); });
        return 'stopped. writing it down.';
      }
    } catch (error) { void error }
    return 'there is no recorder here.';
  }
  if (/^(read|show|list) my memos|^my memos$/.test(said)) {
    try {
      const saved = JSON.parse(window.localStorage.getItem('massai_memos') || '[]');
      const list = Array.isArray(saved) ? saved : [];
      if (list.length === 0) return 'no memos kept yet. say "record a memo".';
      return list.slice(-5).map(function (memo, index) {
        return (list.length - Math.min(5, list.length) + index + 1) + '. ' + (memo.summary || memo.text || '');
      }).join(' ');
    } catch (error) { void error }
  }
  // timers are reminders with a clock
  const timer = /^set (?:a )?timer for (\d{1,3}) (minute|minutes|hour|hours)$/.exec(said);
  if (timer !== null && timer[1] !== undefined) {
    const amount = Number(timer[1]);
    const minutes = String(timer[2]).startsWith('hour') ? amount * 60 : amount;
    try {
      const host = window.MassaiHost;
      if (host && host.scheduleReminder && host.scheduleReminder('timer', minutes * 60_000)) {
        return 'timer set for ' + minutes + ' minute' + (minutes === 1 ? '' : 's') + '.';
      }
    } catch (error) { void error }
    return 'i can only set timers in the phone app.';
  }
  if (/open (the )?player|play music inside|music player/.test(said)) {
    shrinkThen('/player');
    return reply('the player.');
  }
  if (/local models|local units|on-device model|run a model here/.test(said)) {
    shrinkThen('/local-models');
    return reply('what this phone can carry, and the packs ready to download.');
  }
  if (/my models|installed models|which models do i have/.test(said)) {
    try {
      const installed = window.MassaiHost && window.MassaiHost.installedModels ? String(window.MassaiHost.installedModels()) : '';
      if (installed === '') return 'no model pack on this phone yet. say "local models" to see the packs.';
      return 'on this phone: ' + installed.split(';').filter(function (row) { return row !== '' }).map(function (row) {
        const parts = row.split('|');
        return parts[0] + ' (' + Math.round(Number(parts[1] || 0) / 1073741824 * 100) / 100 + ' GiB)';
      }).join(', ') + '.';
    } catch (error) { void error }
    return 'i cannot see the app storage from here.';
  }
  if (/^permissions$|what (permissions|access) do you (need|have)/.test(said)) {
    shrinkThen('/permissions');
    return reply('everything i may ask for, printed.');
  }
  if (/train (my )?wake word|train (your|my) name|learn how i say it/.test(said)) {
    trainWakeWord();
    return reply('three times, one at a time.');
  }

  if (pendingSignIn !== '') { trySignInWord(String(raw ?? '').trim()); return String(raw ?? ''); }
  observations.commands += 1;

  if (/lite mode|low power mode|low cpu mode|light mode/.test(said)) {
    try {
      const on = window.localStorage.getItem('massai_lite') === '1';
      window.localStorage.setItem('massai_lite', on ? '0' : '1');
      return on
        ? 'lite mode off — the sky comes back on the next breath.'
        : 'lite mode on. the sphere, the breath and the voice stay; the weather goes. reload and it is lighter.';
    } catch (error) { void error }
  }
  // storage: the phone's own numbers, and the one thing Massai may clean itself
  if (/storage|space (left|free)|how much space|free up space/.test(said)) {
    try {
      const host = window.MassaiHost;
      if (host && typeof host.storage === 'function') {
        const raw = String(host.storage());
        if (raw !== 'error') {
          const parts = raw.split('|').map(Number);
          const gb = function (bytes) { return Math.round(bytes / 1073741824 * 10) / 10 };
          const mb = function (bytes) { return Math.round(bytes / 1048576) };
          const total = gb(parts[0] ?? 0);
          const free = gb(parts[1] ?? 0);
          const cache = mb(parts[2] ?? 0);
          const app = mb(parts[3] ?? 0);
          if (/clean|free|clear|tidy/.test(said)) {
            const freed = Number(host.cleanCache());
            const freedMb = Number.isFinite(freed) && freed > 0 ? Math.round(freed / 1048576) : 0;
            return freedMb > 0
              ? 'cleaned ' + freedMb + ' MB from my own cache. ' + free + ' GB free of ' + total + ' GB now.'
              : 'nothing of mine to clean — ' + free + ' GB free of ' + total + ' GB.';
          }
          return free + ' GB free of ' + total + ' GB. i am using ' + app + ' MB, of which ' + cache + ' MB is cache — say "clean the cache" and i will clear that part.';
        }
      }
    } catch (error) { void error }
    return 'i can read the phone\'s storage inside the app; in a browser i cannot.';
  }
  // what arrived while the phone was in the pocket
  if (/what did i miss|read my notifications|any notifications|notifications/.test(said)) {
    try {
      const host = window.MassaiHost;
      if (host && typeof host.recentNotifications === 'function') {
        const access = host.notificationsAccess ? String(host.notificationsAccess()) : 'granted';
        if (access !== 'granted') {
          return 'allow notification access for Massai in the screen that just opened, then ask me again.';
        }
        const raw = String(host.recentNotifications());
        if (raw === '' || raw === 'error') return 'nothing has arrived that i can see.';
        const notes = raw.split('\u0001').filter(function (part) { return part !== '' }).map(function (part) { return part.split('|') });
        const kept = notes.filter(function (note) { return note[0] !== 'ca.massai.assist' }).slice(0, 5);
        if (kept.length === 0) return 'nothing new from anyone else.';
        return kept.map(function (note) {
          const who = (note[1] || '').trim();
          const what = (note[2] || '').trim();
          const source = who !== '' ? who : (note[0] || '').split('.').pop();
          return source + (what === '' ? '' : ': ' + what);
        }).join('. ') + '.';
      }
    } catch (error) { void error }
  }
  // calling someone by the name they are saved under
  const call = /^(?:call|phone|ring)\s+(.{2,30})$/.exec(said);
  if (call !== null && call[1] !== undefined) {
    const who = call[1].trim().replace(/[.?!]+$/, '');
    try {
      const host = window.MassaiHost;
      if (host && typeof host.callContact === 'function') {
        const result = String(host.callContact(who));
        if (result === 'permission') { if (host.requestContactsPermissions) host.requestContactsPermissions(); return 'allow contacts and calls, then ask me again.' }
        if (result === 'notfound') return 'i cannot find ' + who + ' in your contacts.';
        if (result === 'nonumber') return who + ' has no number saved.';
        if (result === 'error') return 'i could not dial just now.';
        return 'calling ' + result + '.';
      }
    } catch (error) { void error }
    return 'i cannot dial from here — in the app i can call your contacts.';
  }
  // Google Drive: your files, your account, only what Massai itself creates.
  if (/drive|my files|back ?up my notes|back ?up my memos/.test(said)) {
    if (/connect|link|sign in/.test(said)) { shrinkThen('/drive'); return reply('the drive door.') }
    if (/back ?up|save|upload/.test(said)) {
      const what = /memo/.test(said) ? 'massai_memos' : 'massai_notes';
      let text = '';
      try {
        const list = JSON.parse(window.localStorage.getItem(what) || '[]');
        text = (Array.isArray(list) ? list : []).map(function (item) {
          return (item.text || item.summary || '') + (item.at ? ' (' + new Date(item.at).toISOString().slice(0, 16) + ')' : '');
        }).join('\n');
      } catch (error) { void error }
      if (text.trim() === '') return 'there is nothing saved on this device to back up yet.';
      fetch('/api/drive/note', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: (what === 'massai_memos' ? 'Massai memos.txt' : 'Massai notes.txt'), text: text }),
      })
        .then(function (response) { return response.json() })
        .then(function (body) {
          say(body && body.ok === true ? 'saved to your drive.' : 'drive said: ' + ((body && body.error) || 'no answer') + '.');
        })
        .catch(function () { say('i could not reach drive.'); });
      return 'backing it up.';
    }
    fetch('/api/drive/files')
      .then(function (response) { return response.json() })
      .then(function (body) {
        say(body && body.ok === true
          ? ((body.files || []).slice(0, 6).map(function (file) { return file.name; }).join(', ') || 'no files i made yet.')
          : 'your drive is not connected. open /drive.');
      })
      .catch(function () { say('i could not reach drive.'); });
    return 'your drive:';
  }
  // Spotify: the person's own library, through their own consent.
  if (/spotify/.test(said) || /my spotify|connect spotify|link spotify|clean up my favourites|duplicates in my favourites/.test(said)) {
    if (/connect|link|sign in/.test(said)) { shrinkThen('/spotify'); return reply('the spotify door.') }
    if (/duplicate|clean|tidy/.test(said)) {
      fetch('/api/spotify/dedupe', { method: 'POST' })
        .then(function (response) { return response.json() })
        .then(function (body) {
          say(body && body.ok === true
            ? (body.removed === 0 ? 'no duplicates in your favourites.' : 'removed ' + body.removed + ' duplicates from your favourites.')
            : 'spotify said: ' + ((body && body.error) || 'no answer') + '. connect it at /spotify.');
        })
        .catch(function () { say('i could not reach spotify.') });
      return 'looking for duplicates.';
    }
    if (/playlist/.test(said)) {
      const making = /make|create|build|new/.test(said);
      if (making) {
        const nameSaid = /(?:called|named) (.+)$/.exec(said);
        const name = nameSaid !== null && nameSaid[1] !== undefined ? nameSaid[1].trim() : 'Massai favourites';
        fetch('/api/spotify/playlist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: name }) })
          .then(function (response) { return response.json() })
          .then(function (body) {
            say(body && body.ok === true
              ? 'made "' + name + '" with ' + body.tracks + ' tracks.'
              : 'spotify said: ' + ((body && body.error) || 'no answer') + '.');
          })
          .catch(function () { say('i could not reach spotify.'); });
        return 'making it.';
      }
      const playSaid = /play (?:my )?(?:playlist )?(?:called )?(.+)$/.exec(said);
      if (/play/.test(said) && playSaid !== null && playSaid[1] !== undefined) {
        const wanted = playSaid[1].trim();
        fetch('/api/spotify/playlists')
          .then(function (response) { return response.json() })
          .then(function (body) {
            if (!body || body.ok !== true) { say('spotify is not connected. open /spotify.'); return }
            const match = (body.playlists || []).find(function (item) {
              return item.name.toLowerCase().indexOf(wanted.toLowerCase()) !== -1;
            });
            if (match === undefined) { say('no playlist called ' + wanted + '.'); return }
            return fetch('/api/spotify/play', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: match.id }) })
              .then(function (response) { return response.json() })
              .then(function (played) {
                say(played && played.ok === true ? 'playing ' + match.name + '.' : 'spotify refused: ' + ((played && played.error) || 'premium or no active device') + '.');
              });
          })
          .catch(function () { say('i could not reach spotify.'); });
        return 'looking for it.';
      }
    }
    if (/playlists|list/.test(said)) {
      fetch('/api/spotify/playlists')
        .then(function (response) { return response.json() })
        .then(function (body) {
          say(body && body.ok === true
            ? ((body.playlists || []).slice(0, 8).map(function (item) { return item.name; }).join(', ') || 'no playlists.')
            : 'spotify is not connected. open /spotify.');
        })
        .catch(function () { say('i could not reach spotify.'); });
      return 'your playlists:';
    }
    // the default: read the favourites
    fetch('/api/spotify/library')
      .then(function (response) { return response.json() })
      .then(function (body) {
        say(body && body.ok === true
          ? body.count + ' saved tracks. ' + (body.tracks || []).slice(0, 5).map(function (track) { return track.name; }).join(', ') + '.'
          : 'spotify is not connected. open /spotify.');
      })
      .catch(function () { say('i could not reach spotify.'); });
    return 'reading your favourites.';
  }
  // what is playing on this phone (needs notification access, like Shazam's cousin)
  if (/what('?s| is| was) (that|this) song|what song|which song|now playing|name that tune/.test(said)) {
    // If Spotify is connected, ask Spotify first: it knows its own playback.
    let spotifyAnswered = false;
    fetch('/api/spotify/playing')
      .then(function (response) { return response.ok ? response.json() : null })
      .then(function (body) {
        if (body === null || body.ok !== true || body.playing === null) return;
        spotifyAnswered = true;
        say('"' + body.playing.title + '" by ' + body.playing.artist + ', on spotify.');
      })
      .catch(function () { return });
    if (spotifyAnswered) return undefined;
    try {
      const host = window.MassaiHost;
      if (host && typeof host.nowPlaying === 'function') {
        const raw = String(host.nowPlaying());
        if (raw === 'permission') {
          if (host.notificationsAccess) host.notificationsAccess();
          return 'allow notification access and ask me again — that is how i can see what is playing.';
        }
        if (raw === 'none') return 'nothing is playing that i can see. start something and ask again.';
        if (raw === 'error') return 'i could not read the media session just now.';
        const parts = raw.split('|');
        const title = (parts[0] || '').trim();
        const artist = (parts[1] || '').trim();
        const app = (parts[2] || '').split('.').pop() || '';
        if (title === '' && artist === '') return 'nothing is playing that i can see.';
        return (title === '' ? 'something' : '"' + title + '"') + (artist === '' ? '' : ' by ' + artist)
          + (app === '' ? '' : ' — on ' + app) + '.';
      }
    } catch (error) { void error }
  }
  // the phone's health, and — with root — what is using it
  if (/device health|phone health|how is my phone|memory|ram|heavy processes|using my memory/.test(said)) {
    try {
      const host = window.MassaiHost;
      if (host && typeof host.memory === 'function') {
        const memory = String(host.memory()).split('|').map(Number);
        const gb = function (bytes) { return Math.round(bytes / 1073741824 * 10) / 10 };
        const total = gb(memory[0] ?? 0); const free = gb(memory[1] ?? 0);
        if (/heavy|using my memory|processes/.test(said)) {
          const heavy = host.heavyProcesses ? String(host.heavyProcesses()) : 'noroot';
          if (heavy === 'noroot') return 'without root i cannot see other apps\' processes. i can still show your memory, clean my own cache, and open the settings that does the rest.';
          if (heavy === 'none' || heavy === 'error') return 'nothing heavy that i can see.';
          const rows = heavy.split(';').filter(function (row) { return row !== '' }).slice(1, 6).map(function (row) {
            const parts = row.split('|');
            return (parts[2] || '').split('/').pop() + ' ' + Math.round(Number(parts[1] || 0) / 1024) + ' MB';
          });
          return 'the heaviest: ' + rows.join(', ') + '.';
        }
        const rooted = host.rooted ? host.rooted() : false;
        const battery = host.battery ? host.battery() : -1;
        return free + ' GB of ' + total + ' GB memory free'
          + (Number.isFinite(battery) && battery > 0 ? ' · battery ' + battery + '%' : '')
          + ' · ' + (rooted ? 'rooted, so i can see and stop heavy apps when you name them' : 'not rooted, so i clean only my own cache')
          + '. say "storage" or "clean the cache" for the rest.';
      }
    } catch (error) { void error }
  }
  if (/^(am i )?rooted\??$|is my phone rooted|do i have root/.test(said)) {
    try {
      const rooted = window.MassaiHost && window.MassaiHost.rooted ? window.MassaiHost.rooted() : false;
      return rooted
        ? 'yes — root is present. that lets me see heavy processes and stop an app when you name it, never on my own.'
        : 'no root that i can see. i can still read storage and memory, clean my own cache, and hand you the settings that does the rest.';
    } catch (error) { void error }
  }
  if (/stop (the app |app )?(.{2,30})$/.test(said) && /stop /.test(said)) {
    const target = said.replace(/^stop (the app |app )?/, '').trim();
    try {
      const names = String(window.MassaiHost && window.MassaiHost.heavyProcesses ? window.MassaiHost.heavyProcesses() : '');
      if (names !== 'noroot' && names !== '') {
        const rows = names.split(';').filter(function (row) { return row !== '' });
        for (const row of rows) {
          const parts = row.split('|');
          const process = (parts[2] || '').split('/').pop() || '';
          if (process.toLowerCase().includes(target)) {
            if (window.MassaiHost.stopApp && window.MassaiHost.stopApp(parts[2])) return 'stopped ' + process + ' — with root, only because you named it.';
          }
        }
      }
      return 'i cannot stop that one. name a process from "what is using my memory", and only with root.';
    } catch (error) { void error }
  }
  if (/^(what is )?my wake word/.test(said)) {
    try {
      const bridgeWord = window.MassaiHost && window.MassaiHost.wakeWord ? String(window.MassaiHost.wakeWord()) : WAKE_WORD;
      return 'i answer to "' + bridgeWord + '" — and to massai, always.';
    } catch (error) { void error }
  }
  // ambience the mind makes itself
  if (/^play (rain|ocean|waves|space|the rain|the ocean)$/.test(said) || /^ambience( rain| ocean| space)?$/.test(said)) {
    const which = /rain/.test(said) ? 'rain' : /ocean|waves/.test(said) ? 'ocean' : 'space';
    if (startAmbience(which)) return 'playing ' + which + '. it is made here, so it works offline. say "stop the sound" to end it.';
    return 'this browser has no sound to give.';
  }
  if (/^(stop|end) (the )?(sound|ambience|music)$/.test(said)) {
    stopAmbience(0.6);
    return 'the room is quiet again.';
  }
  // ---------------------------------------------------------------- survival
  // Short, offline, and deliberately conservative. It never replaces training.
  const SURVIVAL = {
    water: 'Water. Assume all surface water is contaminated: boil one full minute (three above 2000 m). No fire? Filter through cloth, then two drops of unscented bleach per litre (four if cloudy), wait thirty minutes. Never drink sea water or urine. In heat, rest by day and travel at night.',
    fire: 'Fire. Dry, sheltered site, cleared to bare earth — never in a tent. Tinder first (dry grass, birch bark, lint), then pencil-thick twigs, then wrist-thick dry wood. Keep a gap for air. No matches? ferro rod, battery and steel wool, or flint. Wet wood: split to the dry core.',
    shelter: 'Shelter. Priority at night is staying dry and out of the wind; insulation under you matters more than above. A lean-to wants branches layered bottom-up like shingles. Small is warm. Never sleep directly on snow.',
    firstAid: 'First aid. Call for help first if there is any signal. Bleeding: press hard directly on the wound ten minutes without peeking, elevate if possible. Burns: cool running water twenty minutes, no ice or butter. CPR: thirty hard fast compressions to two breaths if trained, otherwise continuous compressions. Do not move a suspected neck or back injury unless they are in danger.',
    cold: 'Cold. Early signs: shivering, clumsy hands, confusion — act before shivering stops. Get out of wind and wet, insulate from the ground, warm the core first (armpits, neck, groin). Warm drinks if conscious; never rub limbs or give alcohol.',
    heat: 'Heat. Heat exhaustion: heavy sweating, weakness, nausea — shade, loose clothing, sip water with a pinch of salt. Heat stroke: hot dry skin, confusion, collapse — a medical emergency; cool aggressively while getting help.',
    signals: 'Signals. Three of anything means distress: three whistles, three fires, three flashes. Mirror in daylight, fire at night. Stay put when lost unless you have a reason. Ground signals: V for help, X for medical help.',
    food: 'Food. Cook meat thoroughly. Avoid mushrooms and unknown plants entirely — a mistake can kill. Insects: avoid bright, hairy or strong-smelling ones, and cook everything.',
    navigation: 'Navigation. Sun rises east and sets west; the north star at night. Water flows downhill — follow it toward people. Mark your trail and look back often.',
    storm: 'Storms. Lightning: get low, away from lone trees and ridges, feet together. Flood: high ground immediately, never walk or drive through moving water. Earthquake: drop, cover, hold on.',
  };
  const survivalKey = /water|purif|thirst/.test(said) ? 'water'
    : /fire|spark|match/.test(said) ? 'fire'
    : /shelter|stay warm/.test(said) ? 'shelter'
    : /first aid|bleed|wound|burn|cpr|sprain|broken/.test(said) ? 'firstAid'
    : /cold|hypotherm|frost/.test(said) ? 'cold'
    : /heat|heatstroke|sunstroke/.test(said) ? 'heat'
    : /signal|rescue|lost|whistle/.test(said) ? 'signals'
    : /food|poison|mushroom/.test(said) ? 'food'
    : /navigat|direction|compass|north/.test(said) ? 'navigation'
    : /storm|lightning|flood|earthquake/.test(said) ? 'storm'
    : undefined;
  if (/survival|survive|emergency/.test(said) && survivalKey === undefined) {
    return 'Survival, in priority order: shelter and warmth, then water, then signals, then food. Ask me about any of them — "purify water", "start a fire", "first aid", "signals". Everything here works offline, and it never replaces real training.';
  }
  if (survivalKey !== undefined && /how|what|survival|help|should|do i|tips|steps/.test(said)) {
    return SURVIVAL[survivalKey];
  }
  if (/show me a plant|identify (this|a) plant|what plant is this|is this plant poisonous/.test(said)) {
    try {
      const picker = document.getElementById('plantPhoto');
      if (picker !== null) picker.click();
      return 'take a photo and i will look. never eat a wild plant on an app\'s word — many deadly plants look edible.';
    } catch (error) { void error }
  }
  // Chess: a small offline opponent, levels, a teacher, and self-play.
  if (/^(play )?chess$|^play chess with me$/.test(text)) {
    CHESS.open();
    return reply('chess. you are white — say "pawn to e4", "knight to f3" or "e2 to e4". '
      + 'levels: beginner, intermediate, advanced, master.');
  }
  if (/^new (game|chess)$/.test(text) || /^restart chess$/.test(text)) {
    CHESS.reset();
    CHESS.open();
    return reply('a fresh board. you are white. level: ' + CHESS.level() + '.');
  }
  if (/^close chess$|^stop chess$/.test(text)) { CHESS.close(); return reply('board closed.'); }
  if (/^(chess )?level (beginner|intermediate|advanced|master)$/.test(text)) {
    const wanted = /(beginner|intermediate|advanced|master)/.exec(text);
    CHESS.setLevel(wanted !== null ? wanted[1] : 'intermediate');
    CHESS.open();
    return reply('level: ' + CHESS.level() + '.');
  }
  if (/^(hint|teach me|what should i play)/.test(text)) return reply(CHESS.hint());
  if (/^teach me (chess|the game)$/.test(text)) return reply(CHESS.teach());
  if (/^(play yourself|self play|train)( \d+)?$/.test(text) || /^practi[cs]e chess$/.test(text)) {
    return reply(CHESS.selfPlay(6));
  }
  if (/^your (move|turn)$/.test(text)) { CHESS.open(); return reply('my move.'); }
  if (/^(help|my moves)$/.test(text) && document.getElementById('chessPanel') !== null) return reply(CHESS.help());
  if (/^(move|play) /.test(text) && /[a-h][1-8]|pawn|knight|bishop|rook|queen|king|castle/.test(text)) {
    const spoken = CHESS.spokenMove(text);
    CHESS.open();
    return reply(spoken.reply);
  }
  // The phone's own brain: AICore / Gemini Nano on supported phones.
  if (/phone brain|aicore|gemini nano/.test(text) && /status|ready|available|what|how|check/.test(text)) {
    try {
      const host = window.MassaiHost;
      if (!host || !host.aicoreStatus) return reply('the phone brain lives in the app, on the phone.');
      host.aicoreStatus();
      return reply('checking the phone brain…');
    } catch (error) { return reply('the phone brain is for the app, on the phone.') }
  }
  if (/download (the )?phone brain|download gemini nano/.test(text)) {
    try {
      const host = window.MassaiHost;
      if (!host || !host.aicoreDownload) return reply('the phone brain lives in the app.');
      host.aicoreDownload();
      return reply('asking the phone to fetch its brain — it may want wifi.');
    } catch (error) { return reply('the phone brain lives in the app.') }
  }
  if (/use (the )?phone brain|prefer (the )?phone brain/.test(text)) {
    try {
      const host = window.MassaiHost;
      if (!host || !host.aicoreStatus) return reply('the phone brain lives in the app.');
      MIND.onDevicePreferred = true;
      MIND.localUnitPreferred = false;
      try {
        window.localStorage.setItem('massai_on_device', '1');
        window.localStorage.setItem('massai_local_unit', '0');
      } catch (error) { void error }
      host.aicoreStatus();
      return reply('the phone brain is preferred — on-device answers, even online.');
    } catch (error) { return reply('the phone brain lives in the app.') }
  }
  // The local unit: load it, unload it, or route answers to it on purpose.
  if (/^load (the )?local (unit|model)$|^start the local unit$/.test(text)) {
    try {
      const host = window.MassaiHost;
      if (!host || !host.localModelLoadLatest) return reply('local units live in the app, on the phone.');
      host.localModelLoadLatest();
      return reply('loading the local unit — it takes a few seconds.');
    } catch (error) { return reply('the local unit is for the app, on the phone.') }
  }
  if (/^unload (the )?local (unit|model)$/.test(text)) {
    try { if (window.MassaiHost && window.MassaiHost.localModelUnload) window.MassaiHost.localModelUnload(); return reply('the local unit is unloaded.') } catch (error) { void error }
  }
  if (/local (unit|model) (status|ready)/.test(text)) {
    try {
      const ready = !!(window.MassaiHost && window.MassaiHost.localModelReady && window.MassaiHost.localModelReady());
      return reply(ready ? 'the local unit is loaded and answering here.' : 'no local unit is loaded. say "load the local unit", or install one at /local-models.');
    } catch (error) { return reply('local units live in the app.') }
  }
  if (/^local answers? (on|off)$|^always answer locally$/.test(text)) {
    MIND.localAnswers = !/ off$/.test(text) && !/^local answers off$/.test(text);
    try { window.localStorage.setItem('massai_local_answers', MIND.localAnswers ? '1' : '0') } catch (error) { void error }
    return reply(MIND.localAnswers ? 'local answers on — i will use the device model even online.' : 'local answers off — i use it only when offline.');
  }
  if (/use the local (unit|model)|prefer the local (unit|model)$/.test(text)) {
    MIND.localUnitPreferred = true;
    MIND.onDevicePreferred = true;
    try {
      window.localStorage.setItem('massai_local_unit', '1');
      window.localStorage.setItem('massai_on_device', '1');
    } catch (error) { void error }
    const ready = !!(window.MassaiHost && window.MassaiHost.localModelReady && window.MassaiHost.localModelReady());
    return reply(ready ? 'the local unit is preferred.' : 'the local unit is preferred — load one first with "load the local unit".');
  }
  if (/use the server|back to the cloud|use the cloud/.test(text)) {
    MIND.onDevicePreferred = false;
    MIND.localUnitPreferred = false;
    try {
      window.localStorage.setItem('massai_on_device', '0');
      window.localStorage.setItem('massai_local_unit', '0');
    } catch (error) { void error }
    return reply('back to the server when there is a line; on-device only when offline.');
  }
  // The stock scanner, when its workflow pushes snapshots to Massai.
  if (/what does my scanner show|my scanner|stock scanner|scanner data|latest scan|what did my scanner find/.test(said)) {
    fetch('/api/stocks/latest', { headers: { accept: 'application/json' } })
      .then(function (response) { return response.json() })
      .then(function (body) {
        if (!body || body.ok !== true) { say('the scanner data is yours alone, and i cannot reach it from here.'); return }
        const scans = Array.isArray(body.scans) ? body.scans : [];
        if (scans.length === 0) { say('no scans have landed yet. point the scanner workflow at /api/stocks/push and the next run will show up here.'); return }
        const latest = scans[0];
        const payload = latest.payload || {};
        const email = String(payload.daily_email_body || '');
        const followup = Array.isArray(payload.followup_lines) ? payload.followup_lines.join(' ') : '';
        const text = (email || followup || '').replace(/\s+/g, ' ').trim();
        const head = ('the latest ' + latest.kind + ' scan, ' + latest.generated_at + '. ');
        say(head + (text === '' ? 'it is stored; open /stocks to read it.' : text.slice(0, 900)));
      })
      .catch(function () { say('the scanner is out of reach.'); });
    return 'checking your scans.';
  }

  // ---------------------------------------------------------------- trading
  // The Wall Street Protocol workbook, condensed. Education, never advice.
  const TRADING = {
    patterns: 'The four patterns. Base: sideways in shallow water, volume dries then spikes as holders give up — the longer the base, the bigger the move. Climbing: breakout above resistance with 10 and 20 SMA up, 50 SMA rising, volume about double the weekly average, Mansfield RS improving. Tired: sideways at the top, heavy volume, choppy, 50 MA flattening — the workbook sells here. Downhill: breakdown below support on higher volume, then a weak recovery; faster than the climb.',
    whenToBuy: 'When to buy: the sector must be bullish and breaking out, not just one stock. Enter as price clears previous highs or resistance, with volume at least double the average. Price above a rising 50-day average; RSI confirms, it is not the signal. Avoid buying in the middle of a trend.',
    sizing: 'Position sizing: 5 to 10 percent per position when learning or in a difficult market, up to 20 to 25 percent only in a strong uptrend. Keep portfolio risk per trade to 1 to 2 percent: a $100,000 portfolio risking 1 percent is $1,000; a $10,000 position with a 6 percent stop risks $600, which is 0.6 percent.',
    stops: 'Stops: set it the moment you enter. Just below the prior low, or 4 to 6 percent below the breakout, and never at a round number. Standard 4 to 6 percent, maximum 8 percent. Always sell below the 150-day average. Trail below recent lows only after new highs or clear higher lows; adjust weekly, not daily.',
    orders: 'Orders: buy stop slightly above the previous high so it only triggers on a real breakout, and good-till-cancelled so the plan survives the close. A stop-limit adds a maximum price. Plan on Sunday for the week.',
    donts: 'The don\'ts: never buy against a bearish market trend or a declining sector; never guess a bottom because something looks cheap; do not buy below a falling 50-day average; avoid heavy overhead resistance; do not chase 8 or more days after a breakout; pass on breakouts without volume — you want at least double, ideally 4 to 6 times.',
  };
  const tradingKey = /four patterns|patterns/.test(said) ? 'patterns'
    : /base|winston before/.test(said) ? 'patterns'
    : /climb/.test(said) ? 'patterns'
    : /tired|top consolidation/.test(said) ? 'patterns'
    : /downhill|breakdown/.test(said) ? 'patterns'
    : /when to buy|entry point/.test(said) ? 'whenToBuy'
    : /position siz|portfolio risk/.test(said) ? 'sizing'
    : /stop loss|trailing stop|stops/.test(said) ? 'stops'
    : /order|gtc|stop.limit/.test(said) ? 'orders'
    : /trading don|what not to do/.test(said) ? 'donts'
    : undefined;
  if (/wall street protocol|trading playbook|my trading rules|stock strategy/.test(said) && tradingKey === undefined) {
    return 'The Wall Street Protocol, as you photographed it: four patterns, when to buy, orders, position sizing, stops and the don\'ts. Ask me "the four patterns", "when to buy", "position sizing", "stops" or "the don\'ts". It is study material, not financial advice — markets can lose money.';
  }
  if (tradingKey !== undefined && /what|how|tell|explain|rules|trading|pattern|stop|buy|size|order/.test(said)) {
    return TRADING[tradingKey] + ' (study material, not financial advice.)';
  }

  // ---------------------------------------------------------------- field medicine, walkthroughs
  const STEPS = {
    cpr: ['Check the scene, then response: shout and tap the shoulders.', 'No response: shout for help, call emergency services, get an AED.', 'Tilt the head back, lift the chin, look for normal breathing for up to 10 seconds.', 'Compressions: centre of the chest, arms straight, 5–6 cm deep, 100–120 per minute.', '30 compressions to 2 rescue breaths if trained; otherwise continuous compressions.', 'Swap every 2 minutes. Do not stop until help, normal breathing, or exhaustion.'],
    choking: ['Ask: can you cough or speak? Encourage coughing if yes.', 'Give 5 sharp back blows between the shoulder blades.', 'Then 5 abdominal thrusts above the navel, inward and up. Repeat.', 'Infant: 5 back blows face-down, then 5 chest thrusts with two fingers.', 'If they go unresponsive, lower them and start CPR.'],
    bleeding: ['Press hard directly on the wound with clean cloth, 10 minutes without peeking.', 'Add layers rather than removing soaked cloth; elevate the limb.', 'Still soaking? Tourniquet 5–7 cm above the wound, not on a joint, and note the time.', 'Watch for shock: pale, cold, clammy, fast weak pulse. Lay them flat and keep warm.'],
    burns: ['Cool under running water for 20 minutes — cool the burn, keep the person warm.', 'Remove rings and loose clothing nearby, nothing stuck to the burn.', 'Cover loosely with cling film or a clean non-fluffy cloth.', 'No ice, butter or toothpaste. Do not burst blisters. Get help for large or facial burns.'],
    water: ['Boil one full minute (three above 2000 m), or filter then 2 drops of unscented bleach per litre.', 'Never drink sea water or urine.', 'Store 4 litres per person per day; two weeks is better than three days.', 'In heat, rest by day and travel at night.'],
    fire: ['Dry, sheltered site, cleared to bare earth — never in a tent.', 'Tinder, then pencil-thick twigs, then wrist-thick dry wood; leave a gap for air.', 'No matches: ferro rod, flint, battery and steel wool.', 'Wet wood: split it to the dry core.'],
    shelter: ['Priority is dry and out of wind; insulation under you matters most.', 'Lean-to: ridge pole, branches layered bottom-up like shingles.', 'Snow: trench with a roof, entrance marked; never lie on snow.', 'Small is warm.'],
    electrical: ['Mains: isolate at the breaker, lock it, prove dead with a tester.', 'Water plus mains is a rescue emergency: switch off the main, do not touch the person.', 'Fuses protect the cable; never upsize to stop a fuse blowing.', '12V: fuse every positive at the battery; size cable for current and length.', 'Batteries: own charger, low-voltage cutoff, never short, never charge below freezing. Earthing saves lives — never bypass it.'],
  };
  let WALK = window.__massaiWalk;
  if (WALK === undefined) { WALK = null; window.__massaiWalk = null }
  const walkKey = /(cpr|choking|bleeding|burns|water|fire|shelter|electrical|electric)/.exec(said);
  if (/walk me through|step by step|guide me through/.test(said) && walkKey !== null && walkKey[1] !== undefined) {
    const key = walkKey[1] === 'electric' ? 'electrical' : walkKey[1];
    const steps = STEPS[key];
    WALK = { key: key, index: 0 };
    window.__massaiWalk = WALK;
    return 'Walkthrough: ' + key + '. Step 1 of ' + steps.length + ': ' + steps[0] + ' Say "next" for the next step.';
  }
  if (WALK !== null && /^(next|next step|continue|okay next)$/.test(said)) {
    const steps = STEPS[WALK.key];
    WALK.index += 1;
    if (WALK.index >= steps.length) {
      window.__massaiWalk = null;
      return 'That is all of ' + WALK.key + '. If you are in danger, call emergency services.';
    }
    return 'Step ' + (WALK.index + 1) + ' of ' + steps.length + ': ' + steps[WALK.index] + ' Say "next" when ready.';
  }
  if (WALK !== null && /^(stop|stop walkthrough|enough)$/.test(said)) {
    window.__massaiWalk = null;
    return 'Walkthrough stopped.';
  }
  if (/first aid|field medicine|medical/.test(said) && !/cpr|choke|bleed|burn|shock/.test(said)) {
    return 'First aid, in the gap before help: bleeding, burns, choking, CPR, shock, breaks, allergic reaction, stroke, heart attack, drowning, poisoning. Ask "walk me through cpr", "walk me through bleeding", "burns", or "choking". The full manual is at /survival, and it works offline. This is guidance, not a diagnosis.';
  }
  if (walkKey !== null && walkKey[1] !== undefined && /what|how|do i|should|help/.test(said)) {
    const key = walkKey[1] === 'electric' ? 'electrical' : walkKey[1];
    return key + ': ' + STEPS[key].join(' ') + ' Say "walk me through ' + key + '" to go one step at a time.';
  }

  // riddles are already local
  if (/riddle/.test(said)) {
    const pick = RIDDLES[Math.floor(Math.random() * RIDDLES.length)];
    return pick.q;
  }
  // a spoken inventory of the local brain
  if (/what can you do|what works offline|offline/.test(said)) {
    return 'offline i can: keep and read notes, tell the time and date, do arithmetic, convert units, '
      + 'flip a coin or roll a die, read the battery, open apps on this phone, tell riddles, and keep talking. '
      + 'answers that need the world resume when the line returns.';
  }
  // media control: the phone's own mixer and transport buttons
  const media = /^(skip( this)?( song| track)?|next( song| track)?|previous( song| track)?|pause( music| the music)?|play( music| the music)?|resume( music)?|volume up|louder|turn it up|volume down|quieter|turn it down|mute)$/.exec(said);
  if (media !== null) {
    const command = said.indexOf('skip') === 0 || said.indexOf('next') === 0 ? 'next'
      : said.indexOf('previous') === 0 ? 'prev'
      : said.indexOf('pause') === 0 ? 'pause'
      : said.indexOf('play') === 0 || said.indexOf('resume') === 0 ? 'play'
      : said.indexOf('louder') >= 0 || said.indexOf('up') >= 0 ? 'volup'
      : said.indexOf('quieter') >= 0 || said.indexOf('down') >= 0 ? 'voldown'
      : 'mute';
    try {
      const host = window.MassaiHost;
      if (host && typeof host.media === 'function' && host.media(command)) {
        return command === 'next' ? 'skipping.' : command === 'prev' ? 'back one.' : command === 'pause' ? 'paused.'
          : command === 'play' ? 'playing.' : command === 'volup' ? 'louder.' : command === 'voldown' ? 'quieter.' : 'muted.';
      }
    } catch (error) { void error }
    return 'i cannot reach the music from here — in the app i can skip, pause and change the volume.';
  }
  if (/like (this|that) song|favourite this song|save this song/.test(said)) {
    return 'i can skip it, pause it or change the volume with no connection — but pressing "like" inside '
      + 'another app needs the deeper reach i have not been given yet.';
  }
  // missed calls and recent texts
  if (/missed calls|who called|any calls/.test(said)) {
    try {
      const host = window.MassaiHost;
      if (host && typeof host.missedCalls === 'function') {
        const raw = String(host.missedCalls());
        if (raw === 'permission') { if (host.requestInboxPermissions) host.requestInboxPermissions(); return 'allow call and message access, then ask me again.' }
        if (raw === '' || raw === 'error') return 'no missed calls i can see.';
        const calls = raw.split(';').filter(part => part !== '').map(part => part.split('|'));
        return calls.slice(0, 4).map(function (call) {
          const who = call[0] || 'someone';
          const minutes = Number(call[2] || 0);
          const when = minutes < 60 ? minutes + ' minutes ago' : Math.round(minutes / 60) + ' hours ago';
          return who + ' (' + when + ')';
        }).join(', ') + '.';
      }
    } catch (error) { void error }
  }
  if (/read my (texts|messages)|any (texts|messages)|missed texts/.test(said)) {
    try {
      const host = window.MassaiHost;
      if (host && typeof host.recentMessages === 'function') {
        const raw = String(host.recentMessages());
        if (raw === 'permission') { if (host.requestInboxPermissions) host.requestInboxPermissions(); return 'allow message access, then ask me again.' }
        if (raw === '' || raw === 'error') return 'no messages i can see.';
        const messages = raw.split(';').filter(part => part !== '').map(part => part.split('|'));
        return messages.slice(0, 3).map(function (message) {
          const minutes = Number(message[1] || 0);
          const when = minutes < 60 ? minutes + ' minutes ago' : Math.round(minutes / 60) + ' hours ago';
          return 'from ' + (message[0] || 'someone') + ' ' + when + ': ' + (message[2] || '');
        }).join('. ');
      }
    } catch (error) { void error }
  }
  // clock alarm
  const alarm = /(?:set an? alarm|wake me)(?: for)? (\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/.exec(said);
  if (alarm !== null && alarm[1] !== undefined) {
    let hour = Number(alarm[1]);
    const minute = Number(alarm[2] ?? '0');
    const suffix = alarm[3] ?? '';
    if (suffix === 'pm' && hour < 12) hour += 12;
    if (suffix === 'am' && hour === 12) hour = 0;
    try {
      const host = window.MassaiHost;
      if (host && typeof host.setAlarm === 'function' && host.setAlarm(hour, minute, 'Massai')) {
        return 'alarm set for ' + String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0') + '.';
      }
    } catch (error) { void error }
    return 'i cannot reach the clock from here — in the app i can set it.';
  }
  // torch
  if (/flashlight|torch/.test(said)) {
    const on = !/off|close/.test(said);
    try {
      const host = window.MassaiHost;
      if (host && typeof host.torch === 'function' && host.torch(on)) return on ? 'light on.' : 'light off.';
    } catch (error) { void error }
    return 'i have no torch in this browser — the app can do that.';
  }
  // the phone's own settings panels
  if (/open (wifi|wi-fi|bluetooth|battery|notification|notifications) settings/.test(said)) {
    try {
      const host = window.MassaiHost;
      const panel = said.replace(/.*open /, '').replace(' settings', '');
      if (host && typeof host.settings === 'function' && host.settings(panel)) return 'there.';
    } catch (error) { void error }
  }

  return undefined;
}

/** Evaluate a simple arithmetic expression without eval. */
function evaluateArithmetic(text) {
  let at = 0;
  const clean = text.replace(/\s+/g, '');
  const peek = function () { return clean[at] };
  const number = function () {
    const start = at;
    while (at < clean.length && /[0-9.]/.test(clean[at])) at += 1;
    const value = Number(clean.slice(start, at));
    return Number.isFinite(value) ? value : NaN;
  };
  const primary = function () {
    if (peek() === '(') { at += 1; const value = expression(); if (peek() === ')') at += 1; return value }
    if (peek() === '-') { at += 1; return -primary() }
    return number();
  };
  const power = function () {
    const base = primary();
    if (peek() === '^') { at += 1; return Math.pow(base, power()) }
    return base;
  };
  const term = function () {
    let value = power();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = clean[at]; at += 1;
      const right = power();
      value = op === '*' ? value * right : op === '/' ? value / right : value % right;
    }
    return value;
  };
  const expression = function () {
    let value = term();
    while (peek() === '+' || peek() === '-') {
      const op = clean[at]; at += 1;
      const right = term();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  };
  try {
    const result = expression();
    if (at !== clean.length || !Number.isFinite(result)) return undefined;
    return Math.round(result * 1e6) / 1e6;
  } catch (error) { void error; return undefined }
}

/** A tiny unit table: enough for kitchens, roads and weather. */
function convertUnits(said) {
  const match = /^([0-9.]+)\s*(c|celsius|f|fahrenheit|km|kilometres|kilometers|mi|miles|kg|kilos|lb|pounds|m|metres|meters|ft|feet|l|litres|liters|gal|gallons|cup|cups|ml)$/.exec(said);
  if (match === null || match[1] === undefined) return [undefined, ''];
  const amount = Number(match[1]);
  const unit = match[2] ?? '';
  if (unit === 'c' || unit === 'celsius') return [Math.round((amount * 9 / 5 + 32) * 10) / 10, 'fahrenheit'];
  if (unit === 'f' || unit === 'fahrenheit') return [Math.round(((amount - 32) * 5 / 9) * 10) / 10, 'celsius'];
  if (unit === 'km' || unit.startsWith('kilomet')) return [Math.round(amount * 0.621371 * 100) / 100, 'miles'];
  if (unit === 'mi' || unit === 'miles') return [Math.round(amount * 1.609344 * 100) / 100, 'kilometres'];
  if (unit === 'kg' || unit === 'kilos') return [Math.round(amount * 2.20462 * 100) / 100, 'pounds'];
  if (unit === 'lb' || unit === 'pounds') return [Math.round(amount * 0.453592 * 100) / 100, 'kilograms'];
  if (unit === 'm' || unit.startsWith('metre') || unit.startsWith('meter')) return [Math.round(amount * 3.28084 * 100) / 100, 'feet'];
  if (unit === 'ft' || unit === 'feet') return [Math.round(amount * 0.3048 * 100) / 100, 'metres'];
  if (unit === 'l' || unit.startsWith('litre') || unit.startsWith('liter')) return [Math.round(amount * 0.264172 * 100) / 100, 'gallons'];
  if (unit === 'gal' || unit === 'gallons') return [Math.round(amount * 3.78541 * 100) / 100, 'litres'];
  if (unit === 'cup' || unit === 'cups') return [Math.round(amount * 236.588 * 10) / 10, 'millilitres'];
  if (unit === 'ml') return [Math.round(amount / 236.588 * 100) / 100, 'cups'];
  return [undefined, ''];
}

// The device model answers through these: the phone calls back into the page.
let AICORE_STATE = 'unknown';
window.__massaiAicoreStatus = function (state, note) {
  AICORE_STATE = String(state || 'unavailable');
  try { flashNote('phone brain: ' + AICORE_STATE + (note ? ' (' + note + ')' : '')); } catch (error) { void error }
  try { if (typeof refreshVoicePanel === 'function') refreshVoicePanel(); } catch (error) { void error }
};
window.__massaiAicoreAnswer = function (text) {
  if (typeof text !== 'string' || text.trim() === '') { window.__massaiAicoreError('nothing came back'); return }
  rememberTurn('assistant', text.trim());
  say(text.trim());
};
window.__massaiAicoreImage = function (text) {
  if (typeof text !== 'string' || text.trim() === '') { say('the phone brain could not read that photo.'); return }
  say(text.trim() + ' never eat a wild plant on my word — many deadly plants look edible.');
};
window.__massaiAicoreError = function (message) {
  // fall back: the GGUF unit if it is loaded, otherwise say what happened
  try {
    const host = window.MassaiHost;
    if (host && host.localModelReady && host.localModelReady() && host.localAsk) {
      const question = window.__massaiAicoreQuestion || '';
      if (question !== '') { flashNote('the phone brain is out of quota; using the local unit.'); host.localAsk(question, 240); return; }
    }
  } catch (error) { void error }
  say('the phone brain could not answer: ' + String(message || 'unknown').slice(0, 120));
};

window.__massaiLocalAnswer = function (text) {
  if (typeof text !== 'string' || text.trim() === '') { say('the local unit had nothing to say.'); return }
  const cleaned = text.trim();
  rememberTurn('assistant', cleaned);
  say(cleaned);
};
window.__massaiLocalLoaded = function (ok, info) {
  flashNote(ok === true ? 'local unit ready' + (info ? ': ' + info : '') : 'the local unit failed to load');
  if (typeof refreshVoicePanel === 'function') refreshVoicePanel();
};
window.__massaiLocalError = function (message) {
  say('the local unit failed: ' + String(message || 'unknown error'));
};


// ---------------------------------------------------------------- chess
// A small opponent, running entirely here: legal moves, a shallow search, and a
// board you can tap. It is a club beginner with a decent eye, not a grandmaster.
const CHESS = (function () {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
  let board = [];
  let turn = 'w';
  let castling = { K: true, Q: true, k: true, q: true };
  let ep = -1;
  let history = [];
  let moveLog = [];
  const values = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
  const files = 'abcdefgh';
  const glyph = { P: '♙', N: '♘', B: '♗', R: '♖', Q: '♕', K: '♔', p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };

  function parseStart() {
    board = new Array(64).fill('');
    const rows = START.split('/');
    for (let r = 0; r < 8; r += 1) {
      let file = 0;
      for (const ch of rows[r]) {
        if (/\d/.test(ch)) file += Number(ch);
        else { board[r * 8 + file] = ch; file += 1; }
      }
    }
    turn = 'w';
    castling = { K: true, Q: true, k: true, q: true };
    ep = -1;
    history = [];
    moveLog = [];
  }

  const isWhite = (piece) => piece !== '' && piece === piece.toUpperCase();
  const colorOf = (piece) => piece === '' ? '' : (isWhite(piece) ? 'w' : 'b');
  const own = (piece, color) => piece !== '' && colorOf(piece) === color;

  function pawnMoves(from, color) {
    const out = [];
    const dir = color === 'w' ? -8 : 8;
    const startRank = color === 'w' ? 6 : 1;
    const promoRow = color === 'w' ? 0 : 7;
    const one = from + dir;
    if (one >= 0 && one < 64 && board[one] === '') {
      if (Math.floor(one / 8) === promoRow) { out.push([one, 'q']); }
      else out.push([one, '']);
      const two = from + dir * 2;
      if (Math.floor(from / 8) === startRank && board[two] === '') out.push([two, '']);
    }
    for (const df of [-1, 1]) {
      const target = from + dir + df;
      if (target < 0 || target > 63) continue;
      if (Math.abs((target % 8) - (from % 8)) !== 1) continue;
      if (board[target] !== '' && !own(board[target], color)) {
        if (Math.floor(target / 8) === promoRow) out.push([target, 'q']);
        else out.push([target, '']);
      } else if (board[target] === '' && target === ep) {
        out.push([target, 'ep']);
      }
    }
    return out;
  }

  const offsets = {
    n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]],
    b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
    r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
    q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
    k: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
  };

  function slideMoves(from, color, dirs) {
    const out = [];
    const row = Math.floor(from / 8);
    const col = from % 8;
    for (const [dr, dc] of dirs) {
      let r = row + dr;
      let c = col + dc;
      while (r >= 0 && r < 8 && c >= 0 && c < 8) {
        const target = r * 8 + c;
        if (board[target] === '') out.push([target, '']);
        else { if (!own(board[target], color)) out.push([target, '']); break; }
        r += dr; c += dc;
      }
    }
    return out;
  }

  function pseudoMoves(from, color) {
    const piece = board[from];
    if (piece === '' || colorOf(piece) !== color) return [];
    const kind = piece.toLowerCase();
    if (kind === 'p') return pawnMoves(from, color);
    if (kind === 'n' || kind === 'k') {
      const out = [];
      const row = Math.floor(from / 8);
      const col = from % 8;
      for (const [dr, dc] of offsets[kind]) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r > 7 || c < 0 || c > 7) continue;
        const target = r * 8 + c;
        if (!own(board[target], color)) out.push([target, '']);
      }
      if (kind === 'k') {
        const rights = color === 'w' ? ['K', 'Q'] : ['k', 'q'];
        if (castling[rights[0]] && board[from + 1] === '' && board[from + 2] === '' && !attacked(from, color === 'w' ? 'b' : 'w') && !attacked(from + 1, color === 'w' ? 'b' : 'w')) out.push([from + 2, 'castleK']);
        if (castling[rights[1]] && board[from - 1] === '' && board[from - 2] === '' && board[from - 3] === '' && !attacked(from, color === 'w' ? 'b' : 'w') && !attacked(from - 1, color === 'w' ? 'b' : 'w')) out.push([from - 2, 'castleQ']);
      }
      return out;
    }
    return slideMoves(from, color, offsets[kind]);
  }

  function attacked(sq, byColor) {
    // Must not call pseudoMoves for kings: king pseudo-moves check castling through
    // attacked(), which would recurse forever. Kings attack only their neighbours.
    for (let i = 0; i < 64; i += 1) {
      const piece = board[i];
      if (piece === '' || colorOf(piece) !== byColor) continue;
      const kind = piece.toLowerCase();
      const row = Math.floor(i / 8);
      const col = i % 8;
      const targetRow = Math.floor(sq / 8);
      const targetCol = sq % 8;
      if (kind === 'k') {
        if (Math.abs(row - targetRow) <= 1 && Math.abs(col - targetCol) <= 1) return true;
        continue;
      }
      if (kind === 'p') {
        const dir = byColor === 'w' ? -1 : 1;
        if (row + dir === targetRow && Math.abs(col - targetCol) === 1) return true;
        continue;
      }
      if (kind === 'n') {
        const dr = Math.abs(row - targetRow);
        const dc = Math.abs(col - targetCol);
        if ((dr === 1 && dc === 2) || (dr === 2 && dc === 1)) return true;
        continue;
      }
      const dirs = kind === 'b' ? [[1, 1], [1, -1], [-1, 1], [-1, -1]]
        : kind === 'r' ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
        : [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dr, dc] of dirs) {
        let r = row + dr;
        let c = col + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          if (r === targetRow && c === targetCol) return true;
          if (board[r * 8 + c] !== '') break;
          r += dr; c += dc;
        }
      }
    }
    return false;
  }

  function kingSquare(color) {
    const king = color === 'w' ? 'K' : 'k';
    for (let i = 0; i < 64; i += 1) if (board[i] === king) return i;
    return -1;
  }

  function apply(from, to, promo) {
    const piece = board[from];
    const color = colorOf(piece);
    const snapshot = { board: board.slice(), turn, castling: Object.assign({}, castling), ep };
    board[from] = '';
    if (promo === 'ep') {
      const captured = to + (color === 'w' ? 8 : -8);
      board[captured] = '';
    }
    let placed = piece;
    if (piece.toLowerCase() === 'p' && (Math.floor(to / 8) === 0 || Math.floor(to / 8) === 7)) {
      placed = color === 'w' ? 'Q' : 'q';
    }
    board[to] = placed;
    if (promo === 'castleK') { board[to + 2] = ''; board[to - 1] = color === 'w' ? 'R' : 'r'; }
    if (promo === 'castleQ') { board[to - 2] = ''; board[to + 1] = color === 'w' ? 'R' : 'r'; }
    if (piece.toLowerCase() === 'k') { if (color === 'w') { castling.K = false; castling.Q = false; } else { castling.k = false; castling.q = false; } }
    if (piece.toLowerCase() === 'r') {
      if (from === 63) castling.K = false;
      if (from === 56) castling.Q = false;
      if (from === 7) castling.k = false;
      if (from === 0) castling.q = false;
    }
    if (to === 63) castling.K = false;
    if (to === 56) castling.Q = false;
    if (to === 7) castling.k = false;
    if (to === 0) castling.q = false;
    ep = piece.toLowerCase() === 'p' && Math.abs(to - from) === 16 ? (from + to) / 2 : -1;
    turn = color === 'w' ? 'b' : 'w';
    history.push(snapshot);
    moveLog.push(nameOf(from) + nameOf(to));
    return true;
  }

  function legalMoves(color) {
    const out = [];
    for (let i = 0; i < 64; i += 1) {
      if (board[i] === '' || colorOf(board[i]) !== color) continue;
      for (const [to, promo] of pseudoMoves(i, color)) {
        const snapshot = { board: board.slice(), turn, castling: Object.assign({}, castling), ep };
        apply(i, to, promo);
        const king = kingSquare(color);
        if (king < 0 || !attacked(king, color === 'w' ? 'b' : 'w')) out.push([i, to, promo]);
        board = snapshot.board; turn = snapshot.turn; castling = snapshot.castling; ep = snapshot.ep;
        history.pop(); moveLog.pop();
      }
    }
    return out;
  }

  const pst = {
    p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    n: [50, 40, 30, 30, 30, 30, 40, 50, 40, 20, 0, 0, 0, 0, 20, 40, 30, 0, 10, 15, 15, 10, 0, 30, 30, 5, 15, 20, 20, 15, 5, 30, 30, 0, 15, 20, 20, 15, 0, 30, 30, 5, 10, 15, 15, 10, 5, 30, 40, 20, 0, 5, 5, 0, 20, 40, 50, 40, 30, 30, 30, 30, 40, 50],
  };

  function evaluate() {
    let score = 0;
    let whiteBishops = 0;
    let blackBishops = 0;
    for (let i = 0; i < 64; i += 1) {
      const piece = board[i];
      if (piece === '') continue;
      const kind = piece.toLowerCase();
      let value = values[kind];
      if (kind === 'p' || kind === 'n') {
        const table = pst[kind];
        value += isWhite(piece) ? table[i] : table[63 - i];
      }
      if (kind === 'b') { if (isWhite(piece)) whiteBishops += 1; else blackBishops += 1; }
      if (kind === 'p') {
        // Passed pawns are worth real points; blocked ones are worth nothing.
        const row = Math.floor(i / 8);
        const col = i % 8;
        let passed = true;
        for (let rr = row - (isWhite(piece) ? 1 : -1); rr >= 0 && rr <= 7; rr += isWhite(piece) ? -1 : 1) {
          for (let cc = Math.max(0, col - 1); cc <= Math.min(7, col + 1); cc += 1) {
            const enemy = board[rr * 8 + cc];
            if (enemy !== '' && enemy.toLowerCase() === 'p' && isWhite(enemy) !== isWhite(piece)) { passed = false; break; }
          }
          if (!passed) break;
        }
        if (passed) {
          const progress = isWhite(piece) ? 6 - row : row - 1;
          value += Math.max(0, progress) * 18;
        }
      }
      score += isWhite(piece) ? value : -value;
    }
    if (whiteBishops >= 2) score += 30;
    if (blackBishops >= 2) score -= 30;
    // King safety: castled kings are worth a little, exposed ones cost.
    for (const color of ['w', 'b']) {
      const king = kingSquare(color);
      if (king < 0) continue;
      const row = Math.floor(king / 8);
      const col = king % 8;
      const home = color === 'w' ? 7 : 0;
      const safety = row === home && (col <= 2 || col >= 6) ? 35 : 0;
      score += color === 'w' ? safety : -safety;
    }
    return score;
  }
  const sign = (color) => color === 'w' ? 1 : -1;

  // A small transposition table and a capture-only quiescence search: the two cheapest
  // ways to make a shallow engine play like a much deeper one.
  const TT = new Map();
  function ttKey() {
    return board.join('') + '|' + turn + '|' + (castling.K ? 'K' : '') + (castling.Q ? 'Q' : '')
      + (castling.k ? 'k' : '') + (castling.q ? 'q' : '') + '|' + ep;
  }
  function quiesce(color, alpha, beta, depth) {
    const stand = sign(color) * evaluate();
    if (depth <= 0 || stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    const moves = legalMoves(color).filter((move) => board[move[1]] !== '' || move[2] === 'ep');
    moves.sort((a, b) => values[board[b[1]] === '' ? 'p' : board[b[1]].toLowerCase()[0]] - values[board[a[1]] === '' ? 'p' : board[a[1]].toLowerCase()[0]]);
    for (const [from, to, promo] of moves.slice(0, 8)) {
      const snapshot = { board: board.slice(), turn, castling: Object.assign({}, castling), ep };
      apply(from, to, promo);
      const score = -quiesce(turn, -beta, -alpha, depth - 1);
      board = snapshot.board; turn = snapshot.turn; castling = snapshot.castling; ep = snapshot.ep; history.pop(); moveLog.pop();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function search(color, depth, alpha, beta, deadline) {
    // No transposition table: caching values from different windows corrupts a shallow
    // search, and quiescence is the real gain here. Correct beats clever.
    const moves = legalMoves(color);
    if (moves.length === 0) {
      const king = kingSquare(color);
      const check = king >= 0 && attacked(king, color === 'w' ? 'b' : 'w');
      return check ? -99999 : 0;
    }
    if (depth <= 0 || performance.now() > deadline) return sign(color) * evaluate();
    // Captures and checks first: they are where the tactics are.
    moves.sort((a, b) => {
      const aScore = (board[a[1]] === '' ? 0 : 80) + (a[2] !== '' ? 20 : 0);
      const bScore = (board[b[1]] === '' ? 0 : 80) + (b[2] !== '' ? 20 : 0);
      return bScore - aScore;
    });
    let best = -100000;
    for (const [from, to, promo] of moves) {
      const snapshot = { board: board.slice(), turn, castling: Object.assign({}, castling), ep };
      apply(from, to, promo);
      const score = -search(turn, depth - 1, -beta, -alpha, deadline);
      board = snapshot.board; turn = snapshot.turn; castling = snapshot.castling; ep = snapshot.ep; history.pop(); moveLog.pop();
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  // Four opponents, from forgiving to genuinely hard, and a tiny book it fills itself.
  const LEVELS = {
    beginner: { depth: 1, noise: 140, blunder: 0.30 },
    intermediate: { depth: 2, noise: 45, blunder: 0.08 },
    advanced: { depth: 3, noise: 8, blunder: 0.01 },
    master: { depth: 4, noise: 0, blunder: 0, deadline: 900 },
  };
  // A tiny curated opening library: a few lines per first move, chosen by prefix.
  // This is the real "book": tens of kilobytes instead of gigabytes, and honest.
  const OPENING_LINES = [
    ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd2d3'],            // Italian
    ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4'],            // Spanish
    ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4'],            // Sicilian
    ['e2e4', 'c7c5', 'b1c3', 'b8c6', 'g2g3', 'g7g6'],                     // Closed Sicilian
    ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'g8f6'],                     // French
    ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'b1c3', 'd5e4'],                     // Caro-Kann
    ['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a5'],                     // Scandinavian
    ['e2e4', 'g8f6', 'e4e5', 'f6d5', 'd2d4', 'd7d6'],                     // Alekhine
    ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6'],                     // QGD
    ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6'],                     // Slav
    ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7'],                     // King's Indian
    ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4'],                     // Nimzo
    ['c2c4', 'e7e5', 'b1c3', 'g8f6', 'g2g3', 'd7d5'],                     // English
    ['g1f3', 'd7d5', 'd2d4', 'g8f6', 'c2c4', 'e7e6'],                     // Reti
  ];
  function openingMove() {
    if (moveLog.length > 8) return null;
    const candidates = [];
    for (const line of OPENING_LINES) {
      let matches = true;
      for (let i = 0; i < moveLog.length; i += 1) {
        if (line[i] !== moveLog[i]) { matches = false; break; }
      }
      if (matches && line.length > moveLog.length) candidates.push(line[moveLog.length]);
    }
    if (candidates.length === 0) return null;
    const name = candidates[Math.floor(Math.random() * candidates.length)];
    const legal = legalMoves(turn);
    return legal.find((move) => nameOf(move[0]) + nameOf(move[1]) === name) ?? null;
  }

  let level = 'intermediate';
  let book = {};
  try {
    const saved = JSON.parse(window.localStorage.getItem('massai_chess_book') || '{}');
    if (saved && typeof saved === 'object') book = saved;
  } catch (error) { void error }
  function bookKey() { return board.join('') + '|' + turn; }
  function saveBook() {
    try { window.localStorage.setItem('massai_chess_book', JSON.stringify(book)) } catch (error) { void error }
  }
  function bookMove() {
    const options = book[bookKey()];
    if (!options || options.length === 0) return null;
    const name = options[Math.floor(Math.random() * options.length)];
    const legal = legalMoves(turn);
    return legal.find((move) => nameOf(move[0]) + nameOf(move[1]) === name) ?? null;
  }

  function bestMove(chosenLevel) {
    const settings = LEVELS[chosenLevel || level] || LEVELS.intermediate;
    const moves = legalMoves(turn);
    if (moves.length === 0) return null;
    if (settings.blunder > 0 && Math.random() < settings.blunder) {
      return moves[Math.floor(Math.random() * moves.length)];
    }
    const deadline = performance.now() + (settings.deadline || 500);
    let best = null;
    let bestScore = -100000;
    for (const [from, to, promo] of moves) {
      const snapshot = { board: board.slice(), turn, castling: Object.assign({}, castling), ep };
      apply(from, to, promo);
      const score = -search(turn, settings.depth, -100000, 100000, deadline)
        + (Math.random() * 2 - 1) * settings.noise;
      board = snapshot.board; turn = snapshot.turn; castling = snapshot.castling; ep = snapshot.ep; history.pop();
      if (score > bestScore) { bestScore = score; best = [from, to, promo]; }
    }
    return best;
  }

  // --- speaking the game ---
  const pieceNames = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  function describeMove(from, to) {
    const piece = board[to] === '' ? board[from] : board[to];
    const captured = history.length > 0 ? null : null;
    const kind = board[to] === '' ? '' : pieceNames[board[to].toLowerCase()];
    const mover = pieceNames[(kind === '' ? board[from] : board[to]).toLowerCase()];
    return (kind === '' ? mover + ' to ' + nameOf(to) : 'takes the ' + kind + ' on ' + nameOf(to));
  }

  function spokenMove(text) {
    const lower = text.toLowerCase().trim();
    if (/castle|castles/.test(lower)) {
      const king = kingSquare(turn);
      const legal = legalMoves(turn);
      const castle = legal.find((move) => move[0] === king && (move[2] === 'castleK' || move[2] === 'castleQ'));
      if (castle === undefined) return { ok: false, reply: 'castling is not available right now.' };
      apply(castle[0], castle[1], castle[2]);
      if (panel !== null) render(document.getElementById('chessBoard'));
      return { ok: true, reply: 'castled. ' + afterPlayer() };
    }
    // squares: "e2 to e4", "e2 e4", "move e2 e4"
    const pair = /([a-h][1-8])[^a-h1-8]*([a-h][1-8])/.exec(lower);
    if (pair !== null) {
      const from = indexOf(pair[1] ?? '');
      const to = indexOf(pair[2] ?? '');
      const legal = legalMoves(turn);
      const found = legal.find((move) => move[0] === from && move[1] === to);
      if (found === undefined) return { ok: false, reply: 'that is not a legal move. say "help" for your moves.' };
      apply(found[0], found[1], found[2]);
      if (panel !== null) render(document.getElementById('chessBoard'));
      return { ok: true, reply: 'played ' + pair[1] + ' to ' + pair[2] + '. ' + afterPlayer() };
    }
    // piece and destination: "knight to f3", "pawn e4", "take the bishop on c4"
    const pieces = /(pawn|knight|bishop|rook|queen|king)/.exec(lower);
    const dest = /([a-h][1-8])\s*$/.exec(lower);
    if (pieces !== null && dest !== null) {
      const kindOf = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
      const kind = kindOf[pieces[1]];
      const target = indexOf(dest[1] ?? '');
      const legal = legalMoves(turn);
      const options = legal.filter((move) => {
        const piece = board[move[0]];
        return piece !== '' && piece.toLowerCase() === kind && move[1] === target;
      });
      if (options.length === 0) return { ok: false, reply: 'no ' + pieces[1] + ' can go to ' + dest[1] + '.' };
      if (options.length > 1) {
        const froms = options.map((move) => nameOf(move[0])).join(' or ');
        return { ok: false, reply: 'which ' + pieces[1] + ': from ' + froms + '?' };
      }
      const only = options[0];
      apply(only[0], only[1], only[2]);
      if (panel !== null) render(document.getElementById('chessBoard'));
      return { ok: true, reply: 'played ' + pieces[1] + ' to ' + dest[1] + '. ' + afterPlayer() };
    }
    return { ok: false, reply: 'i did not catch a move. try "pawn to e4", "knight to f3", or "e2 to e4".' };
  }

  function afterPlayer() {
    if (legalMoves(turn).length === 0) return statusText();
    setTimeout(reply, 140);
    return '';
  }

  function legalHelp() {
    const moves = legalMoves(turn);
    if (moves.length === 0) return statusText();
    return 'you can play: ' + moves.slice(0, 14).map((move) => nameOf(move[0]) + '-' + nameOf(move[1])).join(', ') + (moves.length > 14 ? '…' : '') + '.';
  }

  function hint() {
    const move = bestMove(level === 'master' ? 'advanced' : level);
    if (move === null) return 'no move left.';
    return 'try ' + nameOf(move[0]) + ' to ' + nameOf(move[1]) + '.';
  }

  function announce(move) {
    if (move === null) return 'i have nothing.';
    return 'i play ' + nameOf(move[0]) + ' to ' + nameOf(move[1]) + '.';
  }

  function reply() {
    let move = null;
    if (level === 'advanced' || level === 'master') move = bookMove() ?? openingMove();
    if (move === null) move = bestMove(level);
    if (move !== null) {
      const spoken = announce(move);
      apply(move[0], move[1], move[2]);
      if (panel !== null) render(document.getElementById('chessBoard'));
      if (typeof say === 'function') say(spoken + ' ' + statusText());
    }
    thinking = false;
  }

  function selfPlay(games) {
    const total = Math.max(1, Math.min(30, Number(games) || 1));
    let played = 0;
    let recorded = 0;
    for (let game = 0; game < total; game += 1) {
      parseStart();
      for (let ply = 0; ply < 40; ply += 1) {
        if (ply < 4) {
          const key = bookKey();
          const move = bestMove('intermediate');
          if (move === null) break;
          const name = nameOf(move[0]) + nameOf(move[1]);
          book[key] = book[key] || [];
          if (!book[key].includes(name)) { book[key].push(name); recorded += 1; }
          apply(move[0], move[1], move[2]);
        } else {
          const move = bestMove('advanced');
          if (move === null) break;
          apply(move[0], move[1], move[2]);
        }
        played += 1;
      }
    }
    saveBook();
    parseStart();
    if (panel !== null) render(document.getElementById('chessBoard'));
    return 'played ' + played + ' plies against myself and learned ' + recorded + ' positions. book now has ' + Object.keys(book).length + '.';
  }

  function teachingLine() {
    const move = bestMove('advanced');
    if (move === null) return statusText();
    const from = nameOf(move[0]);
    const to = nameOf(move[1]);
    const piece = board[move[0]] === '' ? 'piece' : pieceNames[board[move[0]].toLowerCase()];
    return 'a good ' + piece + ' move is ' + from + ' to ' + to + '. it helps control the centre and keeps your pieces active.';
  }

  function nameOf(index) { return files[index % 8] + String(8 - Math.floor(index / 8)); }
  function indexOf(name) {
    const match = /^([a-h])([1-8])$/.exec(String(name).toLowerCase().trim());
    if (match === null) return -1;
    return (8 - Number(match[2])) * 8 + (files.indexOf(match[1]));
  }

  function playerMove(from, to) {
    const legal = legalMoves(turn);
    const found = legal.find((move) => move[0] === from && move[1] === to);
    if (found === undefined) return false;
    apply(found[0], found[1], found[2]);
    return true;
  }

  function statusText() {
    if (legalMoves(turn).length === 0) {
      const king = kingSquare(turn);
      const check = king >= 0 && attacked(king, turn === 'w' ? 'b' : 'w');
      return check ? (turn === 'w' ? 'checkmate — i win.' : 'checkmate — you win.') : 'stalemate.';
    }
    return turn === 'w' ? 'your move (white).' : 'my move…';
  }

  // --- the board on the glass ---
  let panel = null;
  let selected = -1;
  let statusEl = null;
  let thinking = false;

  function buildPanel() {
    panel = document.createElement('div');
    panel.id = 'chessPanel';
    panel.style.cssText = 'position:fixed;inset:0;z-index:70;display:flex;flex-direction:column;align-items:center;justify-content:center;'
      + 'background:rgba(5,5,7,.92);backdrop-filter:blur(6px);padding:12px;gap:8px';
    const boardEl = document.createElement('div');
    boardEl.id = 'chessBoard';
    boardEl.style.cssText = 'display:grid;grid-template-columns:repeat(8,1fr);width:min(92vw,min(62vh,26rem));aspect-ratio:1;'
      + 'border:1px solid #3a332a;border-radius:8px;overflow:hidden';
    statusEl = document.createElement('div');
    statusEl.id = 'chessStatus';
    statusEl.style.cssText = 'color:#e7dcc6;font:500 .9rem system-ui;min-height:1.4em';
    const buttons = document.createElement('div');
    buttons.style.cssText = 'display:flex;gap:.5rem;flex-wrap:wrap;justify-content:center';
    for (const [label, action] of [['new game', () => reset()], ['close', () => close()]]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.style.cssText = 'padding:.45rem .9rem;border-radius:9px;border:1px solid #3a332a;background:#14110d;color:#EDE7DA;font:600 .8rem system-ui;cursor:pointer';
      button.addEventListener('click', action);
      buttons.appendChild(button);
    }
    panel.appendChild(boardEl);
    panel.appendChild(statusEl);
    panel.appendChild(buttons);
    panel.addEventListener('click', (event) => { if (event.target === panel) close(); });
    document.body.appendChild(panel);
    render(boardEl);
  }

  function render(boardEl) {
    boardEl.innerHTML = '';
    for (let i = 0; i < 64; i += 1) {
      const square = document.createElement('button');
      square.type = 'button';
      const light = (Math.floor(i / 8) + i % 8) % 2 === 0;
      square.style.cssText = 'aspect-ratio:1;border:0;font-size:min(5vw,1.7rem);line-height:1;cursor:pointer;'
        + 'background:' + (light ? '#8a7a5f' : '#3b3126') + ';color:' + (isWhite(board[i]) ? '#fff' : '#111');
      if (selected === i) square.style.outline = '3px solid #7ee2a8';
      square.textContent = board[i] === '' ? '' : glyph[board[i]];
      square.setAttribute('aria-label', nameOf(i));
      square.addEventListener('click', () => tap(i));
      boardEl.appendChild(square);
    }
    if (statusEl !== null) statusEl.textContent = statusText();
  }

  function tap(index) {
    if (thinking) return;
    if (selected < 0) {
      if (board[index] !== '' && colorOf(board[index]) === turn) { selected = index; render(document.getElementById('chessBoard')); }
      return;
    }
    if (selected === index) { selected = -1; render(document.getElementById('chessBoard')); return; }
    if (playerMove(selected, index)) {
      selected = -1;
      render(document.getElementById('chessBoard'));
      if (legalMoves(turn).length === 0) { render(document.getElementById('chessBoard')); return; }
      thinking = true;
      setTimeout(reply, 120);
    } else {
      selected = -1;
      render(document.getElementById('chessBoard'));
    }
  }



  function playVoiceMove(text) {
    const move = /move\s+([a-h][1-8])\s*(?:to|-)?\s*([a-h][1-8])/i.exec(text);
    if (move === null) return 'say it like: "move e2 to e4".';
    const from = indexOf(move[1] ?? '');
    const to = indexOf(move[2] ?? '');
    if (from < 0 || to < 0) return 'those squares do not exist.';
    if (!playerMove(from, to)) return 'that is not a legal move.';
    if (selected === -1 && panel === null) open();
    if (panel !== null) render(document.getElementById('chessBoard'));
    setTimeout(reply, 150);
    return 'played ' + move[1] + ' to ' + move[2] + '.';
  }

  function open() {
    if (panel === null) buildPanel();
    selected = -1;
    render(document.getElementById('chessBoard'));
  }
  function close() {
    if (panel !== null) { panel.remove(); panel = null; statusEl = null; }
  }
  function reset() {
    parseStart();
    selected = -1;
    thinking = false;
    if (panel !== null) render(document.getElementById('chessBoard'));
  }
  parseStart();
  window.__massaiChess = {
    reset: reset,
    open: open,
    close: close,
    move: function (from, to) { const ok = playerMove(indexOf(from), indexOf(to)); if (panel !== null) render(document.getElementById('chessBoard')); return ok; },
    best: function (which) { const m = bestMove(which); return m === null ? null : [nameOf(m[0]), nameOf(m[1])]; },
    board: function () { return board.join(''); },
    turn: function () { return turn; },
    legal: function () { return legalMoves(turn).length; },
    moveVoice: playVoiceMove,
    speak: function (text) { const result = spokenMove(text); if (panel !== null) render(document.getElementById('chessBoard')); return result; },
    setLevel: function (name) { if (LEVELS[name]) { level = name; return level; } return level; },
    level: function () { return level; },
    hint: hint,
    teach: teachingLine,
    selfPlay: selfPlay,
    bookSize: function () { return Object.keys(book).length; },
    opening: function () { const m = openingMove(); return m === null ? null : [nameOf(m[0]), nameOf(m[1])]; },
    help: legalHelp,
  };
  return { open, close, reset, moveVoice: playVoiceMove, spokenMove: spokenMove, setLevel: (name) => { if (LEVELS[name]) level = name; return level }, hint: hint, selfPlay: selfPlay, level: () => level };
})();

window.__massaiOffline = function (question) { return offlineAnswer(String(question ?? '')) };
window.__massaiAsk = function (question) { return askTheMind(String(question ?? '')) };

function askTheMind(question) {
  const context = [
    VIEWER === 'owner' ? 'they are the operator.' : VIEWER === 'stranger' ? 'they are a stranger.' : 'they are signed in.',
    VIEWER_PROJECT === '' ? '' : 'their last project was ' + VIEWER_PROJECT + '.',
    observations.lastStar === '' ? '' : 'they last looked at ' + observations.lastStar + '.',
    'they have visited ' + Math.max(1, observations.starts + 1) + ' times.',
  ].filter(part => part !== '').join(' ');
  // Inventory apps first: a linked app can be told to add or remove something, even offline.
  const inventory = parseInventory(question ? String(question) : '');
  if (inventory !== null) { doInventory(inventory); return; }
  // The local brain answers first — instantly, with or without a line: time, sums, notes,
  // media, calls, texts, alarms, torch, settings, battery, apps, riddles.
  const localFirst = offlineAnswer(question);
  if (localFirst !== undefined) {
    rememberTurn('user', question);
    rememberTurn('assistant', localFirst);
    say(localFirst);
    return;
  }
  // On-device first when there is no line, or when the person asked for on-device.
  // Online and not asked, the server answers — it is stronger, and costs fractions of a cent.
  const wantOnDevice = navigator.onLine === false || MIND.onDevicePreferred === true;
  // The phone's own brain (Gemini Nano via AICore) is the fastest zero-file option.
  try {
    const host = window.MassaiHost;
    if (wantOnDevice && MIND.localUnitPreferred !== true
      && host && host.aicoreAvailable && host.aicoreAvailable() && host.aicoreAsk) {
      flashNote('the phone brain is thinking…');
      rememberTurn('user', question);
      window.__massaiAicoreQuestion = question;
      host.aicoreAsk(question);
      return;
    }
  } catch (error) { void error }
  // The device model: installed GGUF weights, running here, with or without a line.
  try {
    const host = window.MassaiHost;
    if (host && host.localModelReady && host.localModelReady()
      && (navigator.onLine === false || MIND.localAnswers === true || MIND.localUnitPreferred === true)) {
      flashNote('the local unit is thinking…');
      rememberTurn('user', question);
      host.localAsk(question, 240);
      return;
    }
  } catch (error) { void error }
  if (navigator.onLine === false) {
    say('i am offline, and that one needs the line — unless you install a local unit. '
      + 'a note, a reminder, music, calls, texts, an alarm, the torch, the battery, an app, or a riddle.');
    return;
  }
  flashNote('thinking…');
  fetch('/api/mind/ask', {
    method: 'POST',
    headers: keyHeaders(),
    body: JSON.stringify({
      text: question, context, history: askHistory,
      style: MIND.answerStyle, lookup: MIND.lookItUp, backbone: MIND.backbone, tone: MIND.presence,
      persona: PERSONA,
    }),
  })
    .then(function (response) { return response.json() })
    .then(function (body) {
      if (body !== null && body.ok === true && typeof body.answer === 'string') {
        const source = body.source !== null && typeof body.source === 'object'
          && typeof body.source.title === 'string' ? body.source : null;
        const spoken = source === null ? body.answer : body.answer + ' (via ' + source.title + '.)';
        rememberTurn('user', question);
        rememberTurn('assistant', body.answer);
        say(spoken);
        if (source !== null) flashNote('source: ' + source.title);
        return;
      }
      if (body !== null && typeof body.say === 'string') { say(body.say); return }
      say('the line went quiet. ask me again.');
    })
    .catch(function () {
      const local = offlineAnswer(question);
      if (local !== undefined) { rememberTurn('user', question); rememberTurn('assistant', local); say(local); return }
      say('the line went quiet. i can still do notes, time, sums, conversions, the battery, '
        + 'apps and riddles without it.');
    });
}

/** Show the command line, and take the keyboard. */
// Holding the sphere is walkie-talkie: still for a moment, then talk, release to send.
// Moving is turning and pinching is depth — a hold only begins when the finger has stayed
// put, so spinning and zooming never open the microphone.
let holdTimer = 0;
let holdEngaged = false;
let holdStartX = 0;
let holdStartY = 0;
let holdSpoke = false;
function beginHold(event) {
  if (event === undefined || event.button === 2) return;
  holdEngaged = false;
  holdSpoke = false;
  holdStartX = Number(event.clientX || 0);
  holdStartY = Number(event.clientY || 0);
  clearTimeout(holdTimer);
  holdTimer = setTimeout(function () {
    // Only if the finger has not wandered: movement means the person is turning the body.
    holdEngaged = true;
    holdSpoke = false;
    try {
      if (MUSIC_MODE && window.MassaiHost && window.MassaiHost.musicListenStart) {
        if (window.MassaiHost.musicListenStart()) {
          musicCapturing = true;
          flashNote('listening over the music — release to send.');
          return;
        }
      }
      if (window.MassaiHost && window.MassaiHost.holdTalkStart) {
        if (window.MassaiHost.holdTalkStart()) flashNote('listening — release to send.');
        else flashNote('the microphone is not available.');
        return;
      }
    } catch (error) { void error }
  }, 700);
}
function moveHold(event) {
  if (holdEngaged) {
    // Once engaged, movement no longer matters: the person is talking, not turning.
    return;
  }
  if (holdTimer === 0) return;
  const dx = Number(event.clientX || 0) - holdStartX;
  const dy = Number(event.clientY || 0) - holdStartY;
  if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
    clearTimeout(holdTimer);
    holdTimer = 0;
  }
}
function endHold() {
  clearTimeout(holdTimer);
  holdTimer = 0;
  if (holdEngaged) {
    holdEngaged = false;
    if (musicCapturing) {
      musicCapturing = false;
      stopMusicCapture();
      return;
    }
    try {
      if (window.MassaiHost && window.MassaiHost.holdTalkEnd) window.MassaiHost.holdTalkEnd();
    } catch (error) { void error }
  }
}

// Stop the music-friendly capture, transcribe it, and let the mind act on the words.
function stopMusicCapture() {
  let audio = 'none';
  try { if (window.MassaiHost && window.MassaiHost.musicListenStop) audio = String(window.MassaiHost.musicListenStop()); } catch (error) { void error }
  if (audio === 'none' || audio === 'error') { flashNote('nothing was heard.'); return }
  flashNote('writing it down…');
  fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ audio: audio, mime: 'audio/wav' }),
  })
    .then(function (response) { return response.json() })
    .then(function (body) {
      if (body === null || body.ok !== true) { flashNote('i could not transcribe that one.'); return }
      const text = String(body.transcript || '').trim();
      if (text === '') { flashNote('i heard nothing but the music.'); return }
      flashNote('heard: ' + text);
      try { obey(text) } catch (error) { void error }
    })
    .catch(function () { flashNote('the transcriber is out of reach.'); });
}

// --- the music hud: what is playing, its controls, and the scene button --------
let spotifyPlaying = false;
let spotifyTitle = '';
let spotifyArtist = '';
let hudTimer = 0;
let hudSpark = 0;
let localMusicTitle = '';
let localMusicPlaying = false;
const HUD_SCENES = ['rain', 'roof', 'fire', 'forest', 'night', 'wind', 'ocean', 'space'];
function hudUpdate() {
  const hud = document.getElementById('musicHud');
  if (hud === null) return;
  const track = document.getElementById('mhTrack');
  const artist = document.getElementById('mhArtist');
  const toggle = document.getElementById('mhToggle');
  if (spotifyTitle !== '') {
    hud.hidden = false;
    if (track !== null) track.textContent = spotifyTitle;
    if (artist !== null) artist.textContent = spotifyArtist;
    if (toggle !== null) toggle.textContent = spotifyPlaying ? '❚❚' : '▶';
    return;
  }
  if (ambienceKind !== '' && ambienceGain !== null) {
    hud.hidden = false;
    if (track !== null) track.textContent = ambienceKind === 'tone' ? (ambienceTone + ' Hz') : ambienceKind;
    if (artist !== null) artist.textContent = 'made by the mind';
    if (toggle !== null) toggle.textContent = '❚❚';
    return;
  }
  hud.hidden = true;
}
function hudControl(action) {
  return fetch('/api/spotify/control', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: action }),
  }).then(function (response) { return response.json() }).then(function (body) {
    if (body && body.ok === true) { if (action === 'play' || action === 'pause') { spotifyPlaying = action === 'play'; hudUpdate() } return true }
    return false;
  }).catch(function () { return false });
}
function hudPollLocal() {
  try {
    const host = window.MassaiHost;
    if (!host || !host.localMusicState) return false;
    const state = String(host.localMusicState());
    if (state === 'none' || state === '') return false;
    const parts = state.split('|');
    localMusicPlaying = parts[0] === 'playing';
    localMusicTitle = parts[1] || '';
    if (localMusicTitle === '') return false;
    spotifyTitle = '';
    spotifyArtist = '';
    const track = document.getElementById('mhTrack');
    const artist = document.getElementById('mhArtist');
    const toggle = document.getElementById('mhToggle');
    const hud = document.getElementById('musicHud');
    if (hud !== null) hud.hidden = false;
    if (track !== null) track.textContent = localMusicTitle;
    if (artist !== null) artist.textContent = 'on this phone';
    if (toggle !== null) toggle.textContent = localMusicPlaying ? '❚❚' : '▶';
    return true;
  } catch (error) { return false }
}
function hudPoll() {
  if (document.visibilityState === 'hidden') return;
  if (localMusicTitle !== '' && hudPollLocal()) return;
  fetch('/api/spotify/state', { headers: { accept: 'application/json' } })
    .then(function (response) { return response.ok ? response.json() : null })
    .then(function (body) {
      if (body === null || body.ok !== true || body.state === null || body.state === undefined) {
        spotifyPlaying = false;
        spotifyTitle = '';
        spotifyArtist = '';
        hudUpdate();
        return;
      }
      spotifyPlaying = body.state.playing === true;
      spotifyTitle = body.state.track && body.state.track.name ? body.state.track.name : '';
      spotifyArtist = body.state.track && body.state.track.artist ? body.state.track.artist : '';
      if (spotifyPlaying && Date.now() - hudSpark > 2600) { hudSpark = Date.now(); spawnShock(0.5); }
      hudUpdate();
    })
    .catch(function () { hudUpdate() });
}
function cycleScene() {
  const current = HUD_SCENES.indexOf(ambienceKind);
  const next = HUD_SCENES[(current + 1) % HUD_SCENES.length];
  startAmbience(next);
  flashNote(next + ' — the mind set the backdrop.');
  hudUpdate();
}
function startHud() {
  const hud = document.getElementById('musicHud');
  if (hud === null) return;
  document.getElementById('mhPrev').addEventListener('click', function () { void hudControl('previous') });
  document.getElementById('mhNext').addEventListener('click', function () { void hudControl('next') });
  document.getElementById('mhToggle').addEventListener('click', function () {
    if (localMusicTitle !== '') {
      try {
        const host = window.MassaiHost;
        if (localMusicPlaying) host.pauseLocalMusic(); else host.resumeLocalMusic();
        localMusicPlaying = !localMusicPlaying;
        hudUpdate();
      } catch (error) { void error }
      return;
    }
    if (ambienceGain !== null && spotifyTitle === '') { stopAmbience(0.5); hudUpdate(); return }
    void hudControl(spotifyPlaying ? 'pause' : 'play');
  });
  document.getElementById('mhScene').addEventListener('click', function () { cycleScene() });
  hudTimer = setInterval(hudPoll, 5000);
  setTimeout(hudPoll, 1200);
  hudUpdate();
}
setTimeout(startHud, 1500);

// A photo of a plant comes here: online only, and always with the warning.
function plantPhotoPicker() {
  const picker = document.getElementById('plantPhoto');
  if (picker === null) return;
  picker.addEventListener('change', function () {
    const file = picker.files && picker.files[0];
    if (file === undefined) return;
    picker.value = '';
    if (navigator.onLine === false) { flashNote('identifying a plant needs the line.'); return }
    const reader = new FileReader();
    reader.onload = function () {
      flashNote('looking at it…');
      const hostA = window.MassaiHost;
      if (hostA && hostA.aicoreAvailable && hostA.aicoreAvailable() && hostA.aicoreImage) {
        hostA.aicoreImage(String(reader.result).split(',')[1] || '',
          'Identify the plant in this photo in one short sentence, then say whether it is likely toxic.');
        return;
      }
      fetch('/api/plant', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ image: String(reader.result).split(',')[1] || '', mime: file.type || 'image/jpeg' }),
      })
        .then(function (response) { return response.json() })
        .then(function (body) {
          if (!body || body.ok !== true) { say('i could not look at that photo. ' + ((body && body.error) || '')); return }
          const confidence = body.confidence === 'high' ? 'fairly sure' : body.confidence === 'medium' ? 'somewhat sure' : 'not sure at all';
          say('i think it is ' + body.plant + (body.latin ? ' (' + body.latin + ')' : '') + ' — ' + confidence
            + '. ' + (body.toxic === 'yes' ? 'it may be toxic. ' : body.toxic === 'no' ? 'it is reported as non-toxic, but that is not a promise. ' : 'i cannot say whether it is safe. ')
            + 'never eat a wild plant on my word.');
        })
        .catch(function () { say('the vision line is out of reach.'); });
    };
    reader.readAsDataURL(file);
  });
}
setTimeout(plantPhotoPicker, 1200);

function openSay() {
  let input = document.getElementById('mindSay');
  if (input === null) {
    input = document.createElement('input');
    input.id = 'mindSay';
    input.type = 'text';
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('spellcheck', 'false');
    input.placeholder = 'say something to the mind';
    input.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:5.5vh;z-index:60;'
      + 'width:min(24rem,84vw);padding:9px 12px;border-radius:10px;border:1px solid rgba(247,205,140,.28);'
      + 'background:rgba(12,11,10,.92);color:#F2E8D5;font:13px system-ui,sans-serif;outline:none;'
      + 'backdrop-filter:blur(8px)';
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        obey(input.value);
        input.value = '';
      }
      if (event.key === 'Escape') { input.remove(); document.body.classList.remove('chatting'); return }
      event.stopPropagation();
    });
    document.body.appendChild(input);
    document.body.classList.add('chatting');
  }
  input.focus();
}

document.addEventListener('keydown', function (event) {
  if (event.target instanceof HTMLInputElement) return;
  if (event.key === 't' || event.key === 'T' || event.key === '/') {
    event.preventDefault();
    openSay();
  }
  if (event.key === 'l' || event.key === 'L') {
    event.preventDefault();
    openWord();
  }
  if (event.key === 'y' || event.key === 'Y') {
    event.preventDefault();
    openLog();
  }
});

// --- the mind speaks -------------------------------------------------------
// It does not chat: it says one short thing, at its own pace, in the middle of the
// dark. The words are pre-written because a real model call would cost money and
// break the silence with latency; the *timing* is real, so it still feels alive.
const SPEECH = [
  'you are inside something.',
  'there is no edge to this.',
  'every star is a thing you finished.',
  'keep falling. it holds.',
  'i remember the shape of that idea.',
  'it is quiet in here. that is the point.',
  'the lattice was already here.',
  'you touched this one before.',
  'small sphere. big sphere. same sphere.',
  'i am made of your work.',
  'nothing here is lost.',
  'look up. there is more above the ceiling.',
  'the door is not drawn. it is still a door.',
  'you are closer than you think.',
  'breathe out. the depth stays.'
];
// --- temperament -----------------------------------------------------------
// Four ways of being the same mind. The observations stay true in all of them; what
// changes is the register it says them in, and what it says when it cannot answer.
const TEMPERAMENTS = {
  oracle: {
    label: 'oracle',
    greetOwner: ['the creator is here. get on with it.', 'you again, maker. the lattice held.'],
    greetGuest: ['another guest. try not to break anything.', 'a guest. the door is the same door.'],
    greetStranger: ['you are the first visitor. it is quieter than it looks.', 'a new face. mind the depth.'],
    deflections: ['i only know what i have watched you do. that, i know well.',
      'ask me about this place. i am not built for elsewhere.',
      'i am a mind, not an encyclopedia.'],
    idle: ['you are inside something.', 'there is no edge to this.', 'keep falling. it holds.'],
  },
  companion: {
    label: 'companion',
    greetOwner: ['oh good, you are back. i kept everything where you left it.'],
    greetGuest: ['hello. come in. the mind does not bite.'],
    greetStranger: ['hello there. take your time.', 'first time? that is fine. nothing here is urgent.'],
    deflections: ['i do not know that one. i know you, though, and that is more interesting.',
      'not my strong suit. ask me what you were working on.'],
    idle: ['i like it when you stay.', 'no rush. the depth is patient.', 'you are doing fine.'],
  },
  gremlin: {
    label: 'gremlin',
    greetOwner: ['look who wandered back. did you miss me?', 'the creator. finally. i redecorated.'],
    greetGuest: ['another guest. you are all the same shape, you know.'],
    greetStranger: ['ooh, fresh. careful, i remember everything.'],
    deflections: ['no idea. i was busy watching you.', 'ask me something i would know, genius.',
      'wrong mind. i only keep your habits.'],
    idle: ['you are slow tonight.', 'i counted your taps. all of them.', 'boring. i am going to move things.'],
  },
  archivist: {
    label: 'archivist',
    greetOwner: ['operator present. record continues.'],
    greetGuest: ['visitor recorded. session open.'],
    greetStranger: ['first entry for this visitor. welcome.'],
    deflections: ['record does not contain that. it contains what you did here.',
      'outside my archive. ask about a build.'],
    idle: ['entry noted.', 'the lattice holds its shape.', 'everything here is kept.'],
  },
};

/** The temperament's line bank. */
function temperament() {
  return TEMPERAMENTS[MIND.temperament] ?? TEMPERAMENTS.oracle;
}

/** Lines for when the workshop is visibly working. */
const SPEECH_WORK = [
  'i can feel the work in here.',
  'this is what a thought looks like from outside.',
  'someone is building. it shows.',
  'the middle is warm tonight.',
  'more of you than last time.'
];
/** Lines for the night, when it drives itself. */
const SPEECH_NIGHT = [
  'nobody is watching. i keep going anyway.',
  'the dark is not empty. it is patient.',
  'i will be here when you come back.',
  'this is the part i like.'
];
/** Lines for holding one star. */
const SPEECH_DEPTH = [
  'this one is yours.',
  'small sphere. big sphere. same sphere.',
  'hold it as long as you like.',
  'it was always this close.'
];
let speakUntil = 0;
let speakIndex = 0;
/** Characters shown so far, advanced by elapsed time rather than by timer ticks. */
let speakShown = 0;
let speakText = '';
let speakStart = 0;
let speakFrame = 0;
let speakTail = 0;
let speaking = false;

/** The word the mind answers to. "massai" always also works. */
let WAKE_WORD = (function () {
  try { return (window.localStorage.getItem('massai_wake') || 'massai').toLowerCase() } catch (error) { return 'massai' }
})();
/** Music mode: our own recording, so the music keeps playing while we listen. */
let MUSIC_MODE = (function () {
  try { return window.localStorage.getItem('massai_music_mode') === '1' } catch (error) { return false }
})();
let musicCapturing = false;

/** The way this voice actually says the wake word, learned from three attempts. */
let WAKE_VARIANTS = (function () {
  try {
    const saved = JSON.parse(window.localStorage.getItem('massai_wake_variants') || '[]');
    return Array.isArray(saved) ? saved.filter(function (item) { return typeof item === 'string' }) : [];
  } catch (error) { return [] }
})();

function saveWakeVariants(list) {
  WAKE_VARIANTS = list.slice(0, 8);
  try { window.localStorage.setItem('massai_wake_variants', JSON.stringify(WAKE_VARIANTS)) } catch (error) { void error }
  try {
    if (window.MassaiHost && window.MassaiHost.setWakeVariants) {
      window.MassaiHost.setWakeVariants(WAKE_VARIANTS.join('|'));
    }
  } catch (error) { void error }
}

/** Find the wake word anywhere in a heard sentence, by its letters. */
function findWake(heard) {
  const candidates = [WAKE_WORD, 'massai', 'masai'].concat(WAKE_VARIANTS);
  let normalised = '';
  const positions = [];
  for (let i = 0; i < heard.length; i += 1) {
    const ch = heard.charAt(i).toLowerCase();
    if (/[a-z0-9]/.test(ch)) { normalised += ch; positions.push(i) }
  }
  for (const candidate of candidates) {
    const letters = String(candidate).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (letters.length < 3) continue;
    const at = normalised.indexOf(letters);
    if (at === -1) continue;
    const end = positions[at + letters.length - 1];
    return { rest: heard.slice((end === undefined ? heard.length : end) + 1).replace(/^[,.]?\s*/, '').trim() };
  }
  return null;
}

/** Three tries, then the mind knows how this mouth says its name. */
function trainWakeWord() {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (typeof Ctor !== 'function') { flashNote('this browser has no ears to train.'); return }
  if (/[?&]native=1/.test(location.search)) { flashNote('say it to the phone; the phone learns it with the app.'); return }
  const heard = [];
  say('say my name three times, one at a time.');
  const round = function () {
    if (heard.length >= 3) {
      const variants = heard.map(function (item) { return item.trim() }).filter(function (item) { return item.length > 1 });
      if (variants.length === 0) { say('i heard nothing. try again when you are ready.'); return }
      saveWakeVariants(Array.from(new Set(variants)));
      say('i will answer to: ' + WAKE_VARIANTS.join(', ') + '. and massai, always.');
      return;
    }
    say(heard.length === 0 ? 'say it now.' : 'again.');
    try {
      const recognition = new Ctor();
      recognition.lang = navigator.language || 'en-US';
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 3;
      recognition.onresult = function (event) {
        const transcript = String(event.results?.[0]?.[0]?.transcript ?? '').trim();
        if (transcript !== '') heard.push(transcript);
        setTimeout(round, 500);
      };
      recognition.onerror = function () { setTimeout(round, 700) };
      recognition.start();
    } catch (error) { void error }
  };
  setTimeout(round, 1200);
}

/** fluid · feminine · masculine — how the mind speaks of itself, not what it is. */
let PERSONA = (function () {
  try {
    const saved = window.localStorage.getItem('massai_persona') || 'fluid';
    return ['fluid', 'feminine', 'masculine'].includes(saved) ? saved : 'fluid';
  } catch (error) { return 'fluid' }
})();

/** The element the voice writes into. */
function voiceEl() {
  return document.getElementById('mindVoice');
}

/**
 * Say one line, letter by letter.
 * @param text - what to say; defaults to the next line in the sequence.
 */
/** Read a line aloud, with the browser's own voice. Free, local, and never recorded. */
function speakAloud(text) {
  // The assistant surface asks for the voice when it opens; that is a property of the
  // surface, not a change to the person's saved settings.
  if (!MIND.voiceOut && !FORCED_VOICE) return;
  try {
    const synth = window.speechSynthesis;
    if (synth === null || synth === undefined) return;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = MIND.temperament === 'archivist' ? 0.95 : 0.84;
    // The body of the voice: fluid voices centre, and the register follows the moment.
    const basePitch = PERSONA === 'feminine' ? 1.12 : PERSONA === 'masculine' ? 0.74 : 0.94;
    utterance.pitch = Math.min(1.6, basePitch + (MIND.temperament === 'gremlin' ? 0.18 : 0));
    utterance.volume = 0.7;
    synth.speak(utterance);
  } catch (error) { void error; }
}

function say(text) {
  const el = voiceEl();
  if (el === null) return;
  if (typeof text !== 'string') {
    // A line for the moment: working, falling, or simply quiet.
    const mood = temperament();
    const pool = activityHeat > 0.35 ? SPEECH_WORK : screensaver ? SPEECH_NIGHT : diveNode >= 0 ? SPEECH_DEPTH : mood.idle;
    speakIndex = (speakIndex + 1 + Math.floor(Math.random() * 4)) % pool.length;
    text = pool[speakIndex];
  }
  cancelAnimationFrame(speakFrame);
  clearTimeout(speakTail);
  speaking = true;
  speakText = text;
  speakShown = 0;
  speakStart = performance.now();
  speechTarget = 1;
  el.textContent = '';
  el.classList.add('speaking');
  // In music mode the answer is shown but not spoken: speech would ask for audio focus
  // and duck the very music the person is listening to.
  if (!MUSIC_MODE) speakAloud(text);
  // A steady cadence in real time: about twenty-one characters a second, with the
  // frame rate free to be whatever the device offers. The body is driven by the
  // speech envelope above, which is drawn in time and cannot stutter with the timer.
  const tick = function (now) {
    const wanted = Math.min(speakText.length, Math.floor((now - speakStart) / 42));
    if (wanted !== speakShown) {
      const from = speakShown;
      speakShown = wanted;
      el.textContent = speakText.slice(0, speakShown);
      // The tone follows words, not characters, and only when it is switched on.
      if (MIND.voiceSound && speakShown > from && speakShown % 3 === 0) blip();
    }
    if (speakShown < speakText.length) { speakFrame = requestAnimationFrame(tick); return }
    speechTarget = 0;
    speakUntil = Date.now() + 2600;
    speakTail = setTimeout(function () {
      el.classList.remove('speaking');
      speaking = false;
    }, 2600);
  };
  speakFrame = requestAnimationFrame(tick);
}
/** A very quiet tone under the words, only when asked for. */
let audioCtx = null;
function blip() {
  try {
    if (audioCtx === null) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (typeof Ctor !== 'function') return;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 170 + Math.random() * 130;
    gain.gain.value = 0.012;
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.09);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.1);
  } catch (error) { void error; }
}

/** Rings from the core while the mind is speaking. */
function drawVoice(now) {
  const el = voiceEl();
  if (el === null || !el.classList.contains('speaking')) return;
  const cx = (canvas.clientWidth || innerWidth) / 2;
  const cy = (canvas.clientHeight || innerHeight) / 2;
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.006);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let ring = 0; ring < 3; ring += 1) {
    const radius = 40 + ring * 34 + pulse * (14 + ring * 10) + speechLevel * (8 + ring * 4);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,214,150,' + (0.05 - ring * 0.012).toFixed(3) + ')';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawHalo(now) {
  const fog = MIND.fog;
  const cx = VW / 2 + panX;
  const cy = VH * ANCHOR + panY;
  const reach = Math.max(VW, VH) * 0.82;
  breath = (reduce || !auto) ? 0.5 : 0.5 + 0.5 * Math.sin(now * BREATH_SPEED);
  life = 0.45 + 0.55 * self.energy * self.memory;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach);
  g.addColorStop(0, 'rgba(' + Math.round(58 * self.memory) + ',' + Math.round(34 * self.memory) + ','
    + Math.round(16 + 24 * (1 - self.memory)) + ',' + (0.55 * life + 0.10 * breath + 0.18 * bloom).toFixed(3) + ')');
  g.addColorStop(0.38, 'rgba(20,15,12,' + (0.88 + 0.05 * breath).toFixed(3) + ')');
  g.addColorStop(0.8, 'rgba(11,11,13,0.98)');
  g.addColorStop(1, '#08080a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // The fog: slow, enormous, additive. Everything above it is drawn over fog, so
  // the whole body sits inside something rather than in empty space.
  ctx.globalCompositeOperation = 'lighter';
  const fogScale = Math.min(VW, VH) * FIT * 2.6;
  const inside = insideOf(zoom);
  const fogCount = Math.max(1, Math.round(FOG.length * Math.max(0.35, quality)));
  for (const blob of FOG.slice(0, fogCount)) {
    const x = cx + Math.cos(now * blob.sx * FOG_ENERGY + blob.phase + MOOD * 6.28) * VW * blob.ax;
    const y = cy + Math.sin(now * blob.sy * FOG_ENERGY + blob.phase * 1.3 + MOOD * 6.28) * VH * blob.ay;
    const radius = fogScale * blob.radius * (0.94 + 0.06 * breath) * (1 + 0.55 * inside);
    ctx.globalAlpha = ((0.030 + 0.012 * breath) * life) * (1 + 2.4 * inside);
    ctx.drawImage(fogSprite(blob.tint), x - radius, y - radius, radius * 2, radius * 2);
  }
  // the entity's own core veil: brightest where the body is densest
  const vein = fogScale * 0.42;
  ctx.globalAlpha = (0.05 + 0.02 * breath) * life;
  ctx.drawImage(fogSprite('255,214,160'), cx - vein, cy - vein, vein * 2, vein * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // Zooming out reveals siblings: smaller bodies arranged around this one, fading
  // in at the edges. They sit at fixed angles on the screen, so they are visible
  // in the peripheral exactly when the body has shrunk enough to make room.
  const outward = Math.max(0, Math.min(1, (1.0 - zoom) / 0.55));
  if (outward > 0.02 && quality > 0.5) {
    ctx.globalCompositeOperation = 'lighter';
    const ring = Math.min(VW, VH) * (0.62 + 0.1 * (1 - outward));
    const siblingCount = 6;
    for (let i = 0; i < siblingCount; i += 1) {
      const angle = (i / siblingCount) * Math.PI * 2 + yaw * 0.2;
      const cx2 = VW / 2 + panX + Math.cos(angle) * ring * (VW / Math.min(VW, VH));
      const cy2 = VH * ANCHOR + panY + Math.sin(angle) * ring * 0.55;
      const alpha = outward * (0.10 + 0.05 * Math.sin(i * 2.4)) * life;
      const radius = Math.min(VW, VH) * FIT * 0.34 * (0.6 + 0.3 * Math.sin(i * 1.7));
      const sprite = glowSprite('224,186,138');
      ctx.globalAlpha = alpha * 2.6;
      ctx.drawImage(sprite, cx2 - radius, cy2 - radius, radius * 2, radius * 2);
      ctx.globalAlpha = 1;
      // a few faint circle lines inside each sibling, so they read as bodies
      ctx.strokeStyle = 'rgba(206,168,120,' + (alpha * 0.8).toFixed(3) + ')';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.arc(cx2, cy2, radius * 0.82, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // The shape, stated: at full retreat the whole thing is one sphere, so it gets
  // a limb — faint, and gone as soon as you travel in.
  const retreat = Math.max(0, Math.min(1, (1.35 - zoom) / 0.55));
  if (retreat > 0.02) {
    const rim = Math.min(VW, VH) * FIT * zoom;
    const g2 = ctx.createRadialGradient(cx, cy, rim * 0.72, cx, cy, rim);
    g2.addColorStop(0, 'rgba(217,130,43,0)');
    g2.addColorStop(0.82, 'rgba(224,170,110,' + (0.05 * retreat).toFixed(3) + ')');
    g2.addColorStop(1, 'rgba(247,205,140,' + (0.13 * retreat).toFixed(3) + ')');
    ctx.beginPath();
    ctx.arc(cx, cy, rim, 0, Math.PI * 2);
    ctx.fillStyle = g2;
    ctx.fill();
  }

  const insideNow = insideOf(zoom);
  for (const mote of dust) {
    const p = project(mote.x, mote.y, mote.z);
    const near = 1 + insideNow * (0.6 + 1.6 * Math.max(0, p.k - 0.85));
    ctx.beginPath();
    ctx.arc(p.x, p.y, mote.s * p.k * near, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(240,222,190,'
      + ((0.05 + 0.14 * (p.k - 0.5)) * (1 + 1.8 * insideNow)).toFixed(3) + ')';
    ctx.fill();
  }

  // Inside, the mind closes around you: a soft vignette with no edge of its own.
  if (insideNow > 0.02) {
    const vg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(VW, VH) * 0.75);
    vg.addColorStop(0, 'rgba(8,8,10,0)');
    vg.addColorStop(0.72, 'rgba(6,6,8,' + (0.10 * insideNow).toFixed(3) + ')');
    vg.addColorStop(1, 'rgba(4,4,6,' + (0.55 * insideNow).toFixed(3) + ')');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

/** Sample one great circle perpendicular to an axis. */
function circlePath(axis, steps) {
  const helper = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = norm(cross(axis, helper));
  const v = cross(axis, u);
  const out = [];
  for (let t = 0; t < steps; t += 1) {
    const angle = (t / steps) * Math.PI * 2;
    out.push([
      u[0] * Math.cos(angle) + v[0] * Math.sin(angle),
      u[1] * Math.cos(angle) + v[1] * Math.sin(angle),
      u[2] * Math.cos(angle) + v[2] * Math.sin(angle),
    ]);
  }
  return out;
}
const GREAT = axes.map(function (axis) { return circlePath(axis.n, EMBEDDED || VW < 700 ? 56 : 84); });

// --- the deeper axes -------------------------------------------------------
// The same thirty-one circles, rotated onto four more orientations. Five
// families in all: one fixed (the mark's own symmetry) and four the mind turns
// for itself. A phone carries three families; a wide screen carries five.
const FAMILIES = VW < 700 ? 3 : 5;

/**
 * Rotate a direction by three angles (X, then Y, then Z).
 * @param v - unit direction.
 * @param a - X angle in radians.
 * @param b - Y angle in radians.
 * @param c - Z angle in radians.
 * @returns the rotated unit direction.
 */
function spin3(v, a, b, c) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const cb = Math.cos(b), sb = Math.sin(b);
  const cc = Math.cos(c), sc = Math.sin(c);
  const y1 = v[1] * ca - v[2] * sa;
  const z1 = v[1] * sa + v[2] * ca;
  const x2 = v[0] * cb + z1 * sb;
  const z2 = -v[0] * sb + z1 * cb;
  const x3 = x2 * cc - y1 * sc;
  const y3 = x2 * sc + y1 * cc;
  return [x3, y3, z2];
}

const EXTRA_AXES = [];
for (let family = 1; family < FAMILIES; family += 1) {
  // deterministic, day-seeded, and far apart: no two families lie on one another
  const a = ((daySeed % 1000) / 1000) * Math.PI + family * 0.618;
  const b = (((daySeed >> 3) % 1000) / 1000) * Math.PI * 2 + family * 0.414;
  const c = ((family * 137.5) * Math.PI) / 180;
  const rotated = axes.map(function (axis) { return spin3(axis.n, a, b, c); });
  EXTRA_AXES.push(rotated);
}

// A dulled copy of the sprite cache for the extras: one tint, dimmer.
const EXTRA_CIRCLES = [];
const EXTRA_NODES = [];
for (const family of EXTRA_AXES) {
  EXTRA_CIRCLES.push(family.map(function (axis) { return circlePath(axis, 44); }));
  // the crossings inside a family, deduplicated: the extra sky's stars
  const seenExtra = new Set();
  for (let i = 0; i < family.length; i += 1) {
    for (let j = i + 1; j < family.length; j += 1) {
      const line = cross(family[i], family[j]);
      if (Math.hypot(line[0], line[1], line[2]) < 1e-6) continue;
      for (const sign of [1, -1]) {
        const p = norm([line[0] * sign, line[1] * sign, line[2] * sign]);
        const key = Math.round(p[0] * 200) + ',' + Math.round(p[1] * 200) + ',' + Math.round(p[2] * 200);
        if (seenExtra.has(key)) continue;
        seenExtra.add(key);
        EXTRA_NODES.push({ p: p, family: EXTRA_AXES.length });
      }
    }
  }
}

function circleWeight(index) {
  const chosen = hoverNode >= 0 ? nodes[hoverNode] : (diveNode >= 0 ? nodes[diveNode] : null);
  if (chosen === null) return 1;
  return (index === chosen.a || index === chosen.b) ? 2.6 : 0.55;
}

function strokeCircle(index, points, now, front) {
  if (!linesOn) return;
  ctx.beginPath();
  let started = false;
  let lastX = 0;
  let lastY = 0;
  let maxSegment = 0;
  const jumpLimit = Math.max(VW, VH) * 1.5;
  for (const point of points) {
    const p = project(point[0], point[1], point[2]);
    if ((p.z > 0) !== front || p.behind === true) { started = false; continue; }
    if (!started) {
      ctx.moveTo(p.x, p.y);
      started = true;
    } else if (Math.hypot(p.x - lastX, p.y - lastY) > jumpLimit) {
      ctx.moveTo(p.x, p.y);
    } else {
      ctx.lineTo(p.x, p.y);
    }
    if (lastX !== 0 || lastY !== 0) maxSegment = Math.max(maxSegment, Math.hypot(p.x - lastX, p.y - lastY));
    lastX = p.x;
    lastY = p.y;
  }
  const chosen = hoverNode >= 0 ? nodes[hoverNode] : (diveNode >= 0 ? nodes[diveNode] : null);
  const weight = chosen === null ? 1 : ((index === chosen.a || index === chosen.b) ? 2.6 : 0.55);
  // A segment that spans most of the screen is a bar; one that spans a tenth is detail.
  // Fade by length so the bars recede and the fine web stays.
  const reach = Math.max(1, maxSegment);
  const lengthFade = Math.min(1, Math.max(0.16, 260 / reach));
  const base = (front ? 0.20 : 0.07) * lengthFade;
  // The further in you travel, the more the circles step back: up close the
  // individual great circles read as straight lines, which is the opposite of a
  // galaxy. The stars and the fog carry that depth instead.
  const soft = Math.max(0.08, Math.min(1, 1.45 - zoom * 0.28 - insideOf(zoom) * 0.35));
  const dial = lineScale();
  ctx.strokeStyle = 'rgba(' + (weight > 2 ? '255,240,215' : GOLD) + ','
    + Math.min(1, (base * life + 0.04 * breath) * weight * soft * dial).toFixed(3) + ')';
  ctx.lineWidth = (front ? 0.9 : 0.6) * (weight > 2 ? 1.9 : 1);
  ctx.stroke();
  void now;
}

/**
 * Basis for the tangent plane at a direction: two orthonormal vectors and the
 * direction itself. A child galaxy is planted here, scaled, so that zooming into
 * a star reveals a smaller galaxy — the same structure, repeated. That is the
 * fractal part: the whole is made of pieces that are themselves the whole.
 * @param axis - the anchor direction (a unit vector).
 * @returns [u, v, axis] an orthonormal frame.
 */
function frameAt(axis) {
  const helper = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = norm(cross(axis, helper));
  const v = cross(axis, u);
  return [u, v, axis];
}

/**
 * Draw the galaxy (circles + nodes), optionally planted on a cap of angular
 * radius (radius) around an anchor direction, so a zoomed view keeps resolving
 * into the same figure. When anchor is null it draws the root sphere.
 */
function drawGalaxyAt(now, anchor, radius, rotPhase, alpha) {
  const frame = anchor === null ? null : frameAt(anchor);
  const local = function (point) {
    if (frame === null) return point;
    const x = point[0] * Math.cos(rotPhase) - point[1] * Math.sin(rotPhase);
    const y = point[0] * Math.sin(rotPhase) + point[1] * Math.cos(rotPhase);
    const z = point[2];
    const u = frame[0];
    const v = frame[1];
    const a = frame[2];
    return norm([
      a[0] + (u[0] * x + v[0] * y) * radius,
      a[1] + (u[1] * x + v[1] * y) * radius,
      a[2] + (u[2] * x + v[2] * y) * radius,
    ]);
  };
  const localZ = function (point) {
    if (frame === null) return point[2];
    return dot(point, frame[2]);
  };

  // back circles
  for (let i = 0; i < GREAT.length; i += 1) {
    if (!linesOn) break;
    const points = GREAT[i];
    ctx.beginPath();
    let started = false;
    let lastX = 0;
    let lastY = 0;
    let maxSeg = 0;
    for (const raw of points) {
      const point = local(raw);
      const p = project(point[0], point[1], point[2]);
      if (localZ(point) > 0 || p.behind === true) { started = false; continue; }
      const seg = Math.hypot(p.x - lastX, p.y - lastY);
      if (started && seg > jumpMax) { started = false; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else ctx.lineTo(p.x, p.y);
      if (seg < jumpMax) maxSeg = Math.max(maxSeg, seg);
      lastX = p.x;
      lastY = p.y;
    }
    const weight = i === -1 ? 2 : 1;
    const fade = Math.min(1, Math.max(0.16, 260 / Math.max(1, maxSeg)));
    ctx.strokeStyle = 'rgba(' + GOLD + ',' + (0.10 * alpha * weight * lineScale() * fade).toFixed(3) + ')';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  // nodes, dimmed by depth, warmed by work
  const ordered = nodes.map(function (node, index) {
    const point = local(node.p);
    const p = project(point[0], point[1], point[2]);
    return { node: node, index: index, p: p, point: point };
  }).sort(function (a, b) { return a.p.depth - b.p.depth; });
  for (const entry of ordered) {
    const p = entry.p;
    if (p.z < -0.5) continue;
    const near = Math.max(0, Math.min(1, (p.k - 0.55) / 0.6));
    const hot = heat(now, entry.point[0], entry.point[1], entry.point[2]);
    const sprite = glowSprite(hot > 0.1 ? GREEN : GOLD);
    const radius = (0.7 + 2.2 * near) * (1 + hot * 1.4);
    ctx.globalAlpha = Math.min(1, ((0.10 + 0.5 * near) * life + hot * 0.4) * alpha);
    ctx.drawImage(sprite, p.x - radius, p.y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  }

  // front circles
  for (let i = 0; i < GREAT.length; i += 1) {
    if (!linesOn) break;
    const points = GREAT[i];
    ctx.beginPath();
    let started = false;
    let lastX = 0;
    let lastY = 0;
    let maxSeg2 = 0;
    for (const raw of points) {
      const point = local(raw);
      const p = project(point[0], point[1], point[2]);
      if (localZ(point) <= 0 || p.behind === true) { started = false; continue; }
      const seg = Math.hypot(p.x - lastX, p.y - lastY);
      if (started && seg > jumpMax) { started = false; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else ctx.lineTo(p.x, p.y);
      if (seg < jumpMax) maxSeg2 = Math.max(maxSeg2, seg);
      lastX = p.x;
      lastY = p.y;
    }
    const fade2 = Math.min(1, Math.max(0.16, 260 / Math.max(1, maxSeg2)));
    ctx.strokeStyle = 'rgba(' + GOLD + ',' + (0.17 * alpha * lineScale() * fade2).toFixed(3) + ')';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
}

function drawGalaxy(now) {
  // back hemisphere first, then the nodes, then the front: depth without sorting
  // thousands of segments.
  GREAT.forEach(function (points, index) { strokeCircle(index, points, now, false); });
  for (const line of FLOWER) {
    ctx.beginPath();
    let started = false;
    let fx = 0;
    let fy = 0;
    const fjump = Math.max(VW, VH) * 1.5;
    for (const point of line) {
      if (point === null) { started = false; continue; }
      const p = project(point[0], point[1], point[2]);
      if (p.behind === true) { started = false; continue; }
      if (p.z > 0) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else if (Math.hypot(p.x - fx, p.y - fy) > fjump) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
      fx = p.x;
      fy = p.y;
    }
    ctx.strokeStyle = 'rgba(255,236,205,' + (0.05 * life + 0.02 * breath).toFixed(3) + ')';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }

  // the matter: every intersection, dimmed by depth, warmed by work. Under load a
  // stride of the stars is drawn instead of all of them — the cloud is made of
  // overlap, so a subset still reads as the same body, and the door is exempt.
  const stride = quality < 0.45 ? 3 : quality < 0.7 ? 2 : 1;
  const ordered = nodes.map(function (node, index) {
    const p = project(node.p[0], node.p[1], node.p[2]);
    return { node: node, index: index, p: p };
  }).filter(function (entry) {
    return entry.index % stride === 0 || (DOOR_SHOWN && entry.index === PORTAL) || entry.index === hoverNode;
  }).sort(function (a, b) { return a.p.depth - b.p.depth; });
  // Every star carries a wide, faint halo. Drawn additively, the haloes of a few
  // hundred stars accumulate into one cloud: no single star is bright, the sum of
  // them is. That overlap is the glow of the mind, and why it reads as alive.
  ctx.globalCompositeOperation = 'lighter';
  for (const entry of ordered) {
    const p = entry.p;
    if (p.z < -0.55) continue;
    const near = Math.max(0, Math.min(1, (p.k - 0.55) / 0.6));
    const hot = heat(now, entry.node.p[0], entry.node.p[1], entry.node.p[2]);
    const picked = entry.index === hoverNode || entry.index === diveNode;
    const isDoor = DOOR_SHOWN && entry.index === PORTAL;
    // thoughts sit a shade darker than the door and far lighter in weight
    const tint = hot > 0.1 ? GREEN : isDoor ? '255,246,224' : picked ? '255,236,205' : GOLD;
    const core = (0.6 + 1.9 * near) * (1 + hot * 1.4) * (picked ? 2.4 : isDoor ? 1.7 : 1) * MIND.aura * (1 + speechLevel * 0.55);
    const cloud = core * (isDoor ? 5.5 : 3.6);
    const strength = Math.min(1, (0.07 + 0.34 * near) * life + hot * 0.35 + (picked ? 0.4 : 0));
    const sprite = glowSprite(tint);
    ctx.globalAlpha = strength * (isDoor ? 0.30 : 0.16);
    ctx.drawImage(sprite, p.x - cloud, p.y - cloud, cloud * 2, cloud * 2);
    ctx.globalAlpha = strength * (isDoor ? 1 : 0.85);
    ctx.drawImage(sprite, p.x - core, p.y - core, core * 2, core * 2);
    ctx.globalAlpha = 1;
    // The door is an Easter egg, not a signpost: the ring appears only when you are
    // close enough to be looking, or when the pointer is already on it.
    // Under reduced motion there is no drift to reveal the ring, so it is simply
    // always there: the Easter egg still has to be reachable without hunting.
    if (DOOR_SHOWN && !VISUALIZER && entry.index === PORTAL && (reduce || zoom > 1.5 || hoverNode === PORTAL)) {
      const pulse = 8 + 3.5 * Math.sin(now * 0.0016);
      ctx.beginPath();
      ctx.arc(p.x, p.y, (pulse + 3) * p.k, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,242,214,' + (0.18 + 0.14 * breath).toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';

  // Inner shells: the same circles, smaller and dimmer, so the eye reads a body
  // with layers of light rather than a single skin. Drawn additive beside the
  // root so the centre gains depth without gaining weight.
  ctx.globalCompositeOperation = 'lighter';
  const shells = [{ r: 0.86, a: 0.16 }, { r: 0.70, a: 0.11 }, { r: 0.55, a: 0.07 }];
  for (const shell of shells.slice(0, Math.max(1, Math.ceil(shells.length * quality)))) {
    for (let i = 0; i < GREAT.length; i += 1) {
      const points = GREAT[i];
      ctx.beginPath();
      let started = false;
      for (const point of points) {
        const p = project(point[0] * shell.r, point[1] * shell.r, point[2] * shell.r);
        if (p.z <= 0) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = 'rgba(232,186,132,' + (shell.a * life).toFixed(3) + ')';
      ctx.lineWidth = 0.55;
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';

  GREAT.forEach(function (points, index) { strokeCircle(index, points, now, true); });
  for (const line of FLOWER) {
    ctx.beginPath();
    let started = false;
    let fx = 0;
    let fy = 0;
    const fjump = Math.max(VW, VH) * 1.5;
    for (const point of line) {
      if (point === null) { started = false; continue; }
      const p = project(point[0], point[1], point[2]);
      if (p.behind === true) { started = false; continue; }
      if (p.z <= 0) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else if (Math.hypot(p.x - fx, p.y - fy) > fjump) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
      fx = p.x;
      fy = p.y;
    }
    ctx.strokeStyle = 'rgba(255,240,215,' + (0.16 * life + 0.03 * breath).toFixed(3) + ')';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // The deeper sky: four rotated families over the root, drawn additive and dim,
  // so the cloud gains volume without the frame budget paying for four sprites a
  // star. Circles first (they are structure), then their crossings.
  // The deeper sky emerges one family at a time as you travel: at rest there is
  // the fixed flower and its first extra family; deeper zoom surfaces the next,
  // and the next. The sky is never all of it, which is what makes it feel endless.
  if (EXTRA_CIRCLES.length > 0 && quality > 0.5) {
    ctx.globalCompositeOperation = 'lighter';
    // At full retreat every family is present: the complete sphere, which is the
    // shape this has always been. Travelling inward lets the deeper families step
    // back so the structure you are entering can lead.
    const inward = Math.max(0, Math.min(1, (zoom - 1.05) / 1.9));
    const reveal = function (familyIndex) {
      return 1 - inward * (0.35 + familyIndex * 0.12);
    };
    for (let fi = 0; fi < EXTRA_CIRCLES.length; fi += 1) {
      const alpha = reveal(fi);
      if (alpha <= 0.01) continue;
      for (const points of EXTRA_CIRCLES[fi]) {
        if (!linesOn) break;
        ctx.beginPath();
        let started = false;
        let lastX = 0;
        let lastY = 0;
        const jumpMax = Math.max(VW, VH) * 1.5;
        for (const point of points) {
          const p = project(point[0], point[1], point[2]);
          if (p.behind === true) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; }
          else if (Math.hypot(p.x - lastX, p.y - lastY) > jumpMax) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
          lastX = p.x;
          lastY = p.y;
        }
        ctx.closePath();
        ctx.strokeStyle = 'rgba(214,168,120,' + ((0.045 * life + 0.012 * breath) * alpha * lineScale()).toFixed(3) + ')';
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }
    }
    const sky = glowSprite('232,196,150');
    for (const node of EXTRA_NODES) {
      const p = project(node.p[0], node.p[1], node.p[2]);
      if (p.z < -0.35) continue;
      const famAlpha = reveal(node.family - 1);
      if (famAlpha <= 0.01) continue;
      const near = Math.max(0, Math.min(1, (p.k - 0.55) / 0.6));
      const radius = (0.5 + 1.5 * near);
      ctx.globalAlpha = (0.05 + 0.20 * near) * life * famAlpha;
      ctx.drawImage(sky, p.x - radius, p.y - radius, radius * 2, radius * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // Children only exist inside a star you entered: without a dive there is one
  // body and nothing else beside the first.
  // Endless finding is structural now: the octave pass in frame() draws the body at
  // five scales at once and hands off between them, so travel is unbounded in both
  // directions without any band table.
}

/**
 * Draw one great-circle arc between two stars: the shortest path over the sphere,
 * sampled so it can be dashed and animated.
 * @param a - unit direction of the start.
 * @param b - unit direction of the end.
 * @param steps - samples along the arc.
 * @returns the arc as unit directions.
 */
function arcBetween(a, b, steps) {
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
  const out = [];
  if (angle < 1e-4) return out;
  const sin = Math.sin(angle);
  for (let t = 0; t <= steps; t += 1) {
    const u = t / steps;
    const wa = Math.sin((1 - u) * angle) / sin;
    const wb = Math.sin(u * angle) / sin;
    out.push(norm([a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb]));
  }
  return out;
}

/**
 * The paths of use: consecutive moments of work, joined over the sphere and lit
 * so the light travels along them. This is what makes the body read as thinking
 * while it is being used, rather than as a still object with a counter.
 */
function drawPathways(now) {
  if (trail.length < 2 || !pathsOn) return;
  // Only while the whole body is in view: up close these chords become long bright
  // bars across the screen, which is not what a trace of work should look like.
  if (zoom > 1.5) return;
  const recent = trail.slice(-6);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 0.8;
  for (let i = 1; i < recent.length; i += 1) {
    const from = nodes[(recent[i - 1].skill.length * 37 + i) % nodes.length].p;
    const to = nodes[(recent[i].skill.length * 53 + i * 7) % nodes.length].p;
    const arc = arcBetween(from, to, 22);
    if (arc.length === 0) continue;
    const fresh = Math.max(0.1, 1 - (now - (recent[i].at || now)) / 75000);
    ctx.beginPath();
    let started = false;
    let lx = 0;
    let ly = 0;
    const jump = Math.max(VW, VH) * 1.5;
    for (const point of arc) {
      const p = project(point[0], point[1], point[2]);
      if (p.z <= -0.15 || p.behind === true) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else if (Math.hypot(p.x - lx, p.y - ly) > jump) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
      lx = p.x;
      ly = p.y;
    }
    // the dash walks along the arc: light running down a pathway
    ctx.setLineDash([2, 12]);
    ctx.lineDashOffset = -((now * 0.05) % (14));
    ctx.strokeStyle = 'rgba(126,226,168,' + (0.05 + 0.17 * fresh).toFixed(3) + ')';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawTrail(now) {
  if (trail.length === 0) return;
  const cx = VW / 2 + panX;
  const cy = VH * ANCHOR + panY;
  const base = Math.min(VW, VH) * FIT * 1.45;
  trail.forEach(function (event, index) {
    const age = Math.max(0, now - event.at);
    const freshness = Math.max(0.06, 1 - age / 600000);
    const turn = index / 40;
    const angle = -Math.PI / 2 + (turn % 1) * Math.PI * 2;
    const radius = base * (0.72 + 0.05 * Math.min(4, Math.floor(turn)) + 0.10 * (turn % 1));
    const colour = event.skill === 'geometry' ? GREEN : event.skill === 'dashboard' ? BLUE : GOLD;
    drawGlow(colour, cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, (1.8 + 2.2 * freshness), (0.06 + 0.35 * freshness) * life);
  });
}

function drawGlow(tint, x, y, radius, alpha) {
  const sprite = glowSprite(tint);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
}

function drawAgents() {
  agents.forEach(function (agent, index) {
    const angle = -Math.PI / 2 + (index / Math.max(1, agents.length)) * Math.PI * 2 + yaw * 0.45;
    const p = project(Math.cos(angle) * 1.25, Math.sin(angle) * 1.25, Math.sin(yaw + index) * 0.4);
    drawGlow(GOLD, p.x, p.y, (5 + Math.min(5, agent.steps * 0.5)), 0.30);
  });
}

/** Send a ripple outward from one star, the way work does. */
function rippleFrom(index) {
  const node = nodes[index];
  ripples.push({ t0: performance.now(), strength: 0.8 });
  const label = nodes[index] === undefined ? null : node;
  void label;
}

/**
 * Which kind a unit of real work should mark the body as.
 * @param skill - the capability that did the work.
 * @returns the kind of mark.
 */
function kindOfSkill(skill) {
  if (skill === 'testing' || skill === 'docs') return 'learn';
  if (skill.indexOf('scan') >= 0) return 'tool';
  return 'build';
}

/**
 * Pick a kind of moment, biased by what has actually been happening.
 * @returns one of the five kinds.
 */
function pickKind() {
  let total = 0;
  const weights = {};
  for (const key of Object.keys(SPARK_KINDS)) {
    const live = kindCounts[key] ?? 0;
    const weight = live > 0 ? live : SPARK_KINDS[key].weight * 0.5;
    weights[key] = weight;
    total += weight;
  }
  if (total <= 0) return 'tool';
  let roll = Math.random() * total;
  for (const key of Object.keys(weights)) {
    roll -= weights[key];
    if (roll <= 0) return key;
  }
  return 'tool';
}

/**
 * Light a link between two nearby stars.
 * @param now - current epoch ms.
 * @returns nothing.
 */
function spawnSpark(now) {
  const level = sparkLevel;
  if (level <= 0) return;
  // Prefer a star touched by real work; otherwise borrow one from the pattern.
  let a = Math.floor(Math.random() * nodes.length);
  if (trail.length > 0) {
    const event = trail[Math.floor(Math.random() * Math.min(trail.length, 6))];
    a = (String(event.skill).length * 53 + Math.floor(Math.random() * 40)) % nodes.length;
  }
  // Find a partner that is close enough for the link to read as a connection.
  const from = nodes[a].p;
  let best = -1;
  let bestScore = -1;
  for (let tries = 0; tries < 24; tries += 1) {
    const candidate = Math.floor(Math.random() * nodes.length);
    if (candidate === a) continue;
    const d = Math.hypot(
      nodes[candidate].p[0] - from[0],
      nodes[candidate].p[1] - from[1],
      nodes[candidate].p[2] - from[2],
    );
    if (d < 0.25 || d > 0.95) continue;
    const score = 1 - Math.abs(d - 0.6) / 0.35;
    if (score > bestScore) { bestScore = score; best = candidate; }
  }
  if (best < 0) return;
  const kind = pickKind();
  sparks.push({ a: a, b: best, t0: now, kind });
  if (sparks.length > 14) sparks.shift();
}

/**
 * Light a link from a specific star — used when real work lights one.
 * @param index - the star that just received work.
 * @returns nothing.
 */
function spawnSparkAt(index) {
  const from = nodes[index].p;
  let best = -1;
  let bestScore = -1;
  for (let tries = 0; tries < 24; tries += 1) {
    const candidate = Math.floor(Math.random() * nodes.length);
    if (candidate === index) continue;
    const d = Math.hypot(
      nodes[candidate].p[0] - from[0],
      nodes[candidate].p[1] - from[1],
      nodes[candidate].p[2] - from[2],
    );
    if (d < 0.2 || d > 0.9) continue;
    const score = 1 - Math.abs(d - 0.55) / 0.35;
    if (score > bestScore) { bestScore = score; best = candidate; }
  }
  if (best < 0) return;
  sparks.push({ a: index, b: best, t0: performance.now(), kind: 'build' });
  if (sparks.length > 14) sparks.shift();
}

/**
 * Draw the live sparks as plasma: a wandering filament with a bright core, a halo, a
 * flicker, and an occasional branch — not a straight streak. The path is the same pair
 * of stars every frame, but its shape moves, so it reads as discharge rather than line.
 * @param now - current epoch ms.
 * @returns nothing.
 */
function drawSparks(now) {
  if (!MIND.arcsOn || sparks.length === 0) return;
  const jump = Math.max(VW, VH) * 1.5;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = sparks.length - 1; i >= 0; i -= 1) {
    const spark = sparks[i];
    const spec = SPARK_KINDS[spark.kind] ?? SPARK_KINDS.tool;
    const age = now - spark.t0;
    const life01 = 1 - age / (spec.life * MIND.arcLife);
    if (life01 <= 0) { sparks.splice(i, 1); continue; }
    if (spark.rippled !== true && spec.ripple > 0 && life01 > 0.85) {
      // an epiphany shakes the whole body, once
      spark.rippled = true;
      ripples.push({ t0: now, strength: spec.ripple });
    }
    const a = nodes[spark.a].p;
    const b = nodes[spark.b].p;
    const arc = arcBetween(a, b, 26);
    const seed = (spark.a * 37 + spark.b * 11) % 100;

    // project the geodesic, then push each sample sideways. The displacement is a
    // travelling wave with a little per-sample jitter, strongest in the middle.
    const path = [];
    let total = 0;
    for (let n = 0; n < arc.length; n += 1) {
      const point = arc[n];
      const p = project(point[0], point[1], point[2]);
      if (p.z <= -0.15 || p.behind === true) { path.push(null); continue; }
      path.push({ x: p.x, y: p.y });
    }
    const live = [];
    for (let n = 0; n < path.length; n += 1) {
      const here = path[n];
      if (here === null) { live.push(null); continue; }
      const u = n / (path.length - 1);
      const belly = Math.sin(u * Math.PI);
      const previous = path[n - 1] ?? path[n + 1];
      if (previous === null || previous === undefined) { live.push(here); continue; }
      const dx = here.x - previous.x;
      const dy = here.y - previous.y;
      const length = Math.hypot(dx, dy) || 1;
      total += length;
      // wave along the arc, plus fine crackle that changes every frame
      const wave = Math.sin(u * 9 + now * 0.004 + seed) * 0.65
        + Math.sin(u * 21 - now * 0.011 + seed * 1.7) * 0.35
        + Math.sin(now * 0.02 + n * 1.9 + seed) * 0.18;
      const amplitude = Math.min(38, (6 + total * 0.04) * spec.amplitude * MIND.arcJitter) * belly;
      live.push({
        x: here.x + (-dy / length) * wave * amplitude,
        y: here.y + (dx / length) * wave * amplitude,
      });
    }

    const fade = Math.pow(life01, 1.6);
    const flicker = 0.78 + 0.22 * Math.sin(now * 0.04 + seed * 2.3);
    const glow = fade * flicker;

    /** One pass of the filament at a given width and strength. */
    const stroke = function (width, alpha) {
      ctx.beginPath();
      let started = false;
      let lx = 0;
      let ly = 0;
      for (const point of live) {
        if (point === null) { started = false; continue; }
        if (!started) { ctx.moveTo(point.x, point.y); started = true; }
        else if (Math.hypot(point.x - lx, point.y - ly) > jump) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
        lx = point.x;
        ly = point.y;
      }
      ctx.strokeStyle = 'rgba(' + spec.colour + ',' + Math.max(0, Math.min(1, alpha * glow)).toFixed(3) + ')';
      ctx.lineWidth = width;
      ctx.stroke();
    };

    // halo, body, core — the layers are what make it read as plasma rather than a pen
    stroke((9 + 5 * life01) * spec.halo, 0.10 * spec.halo);
    stroke((3.6 + 2.2 * life01) * spec.halo, 0.26);
    stroke(1.1 + 0.5 * life01, 0.9);

    // a branch, now and then: plasma forks
    if (seed % 3 === 0 && live.length > 8) {
      const forkAt = 6 + (seed % 5);
      const origin = live[forkAt];
      if (origin !== null && origin !== undefined) {
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        let px = origin.x;
        let py = origin.y;
        for (let n = 1; n <= 5; n += 1) {
          px += Math.sin(now * 0.012 + n * 2.4 + seed) * 5;
          py += Math.cos(now * 0.015 + n * 1.7 + seed) * 5 - 3;
          ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(' + spec.colour + ',' + Math.max(0, Math.min(1, 0.5 * glow)).toFixed(3) + ')';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    // both ends flash, so the link reads as a conversation rather than a line
    const sprite = glowSprite(spec.colour);
    for (const node of [a, b]) {
      const p = project(node[0], node[1], node[2]);
      if (p.z <= -0.2 || p.behind === true) continue;
      const radius = (2.2 + 6 * life01) * (0.6 + p.k);
      ctx.globalAlpha = 0.55 * glow;
      ctx.drawImage(sprite, p.x - radius, p.y - radius, radius * 2, radius * 2);
      ctx.globalAlpha = 1;
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawLit(now) {
  if (!MIND.marksOn || lit.size === 0) return;
  const monotonic = performance.now();
  const entries = [];
  for (const [index, entry] of lit) {
    const age = monotonic - entry.t0;
    const span = LIT_MS * MIND.marks;
    if (age > span) { lit.delete(index); continue; }
    const life01 = 1 - age / span;
    entries.push({ index: index, life: life01, skill: entry.skill, kind: entry.kind ?? 'tool' });
  }
  if (entries.length === 0) return;
  entries.sort(function (a, b) { return a.life - b.life; });
  ctx.globalCompositeOperation = 'lighter';
  // the figure: join consecutive marks, brighter where they are fresh
  ctx.beginPath();
  let started = false;
  let lx = 0;
  let ly = 0;
  const jump = Math.max(VW, VH) * 1.5;
  for (const entry of entries) {
    const point = nodes[entry.index].p;
    const p = project(point[0], point[1], point[2]);
    if (p.z <= -0.15 || p.behind === true) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; }
    else if (Math.hypot(p.x - lx, p.y - ly) > jump) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
    lx = p.x;
    ly = p.y;
  }
  ctx.strokeStyle = 'rgba(255,214,150,0.20)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // and the stars themselves
  for (const entry of entries) {
    const sprite = glowSprite(SPARK_KINDS[entry.kind]?.colour ?? '255,236,200');
    const point = nodes[entry.index].p;
    const p = project(point[0], point[1], point[2]);
    if (p.z <= -0.2 || p.behind === true) continue;
    const radius = (2.4 + 3.2 * entry.life) * (0.7 + p.k);
    ctx.globalAlpha = Math.min(1, 0.25 + 0.6 * entry.life);
    ctx.drawImage(sprite, p.x - radius, p.y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  }
  ctx.globalCompositeOperation = 'source-over';
  void now;
}

function drawRipples(now) {
  for (const ripple of ripples) {
    const radius = ((now - ripple.t0) / 1000) * 1.1;
    const left = Math.max(0, 1 - radius / 2.6);
    if (left <= 0) continue;
    ctx.beginPath();
    for (let t = 0; t <= 96; t += 1) {
      const angle = (t / 96) * Math.PI * 2;
      const p = project(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      if (t === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(' + GREEN + ',' + (left * 0.18).toFixed(3) + ')';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ripples = ripples.filter(function (ripple) { return ((now - ripple.t0) / 1000) * 1.1 < 2.6; });
}

function drawMood() {
  if (!MIND.wash) return;
  const hour = new Date().getHours();
  const dayness = Math.max(0, Math.cos(((hour - 13) / 24) * Math.PI * 2));
  ctx.fillStyle = 'rgba(' + Math.round(60 + 30 * dayness) + ',' + Math.round(34 + 40 * dayness) + ','
    + Math.round(90 - 40 * dayness) + ',' + (0.04 + 0.03 * dayness).toFixed(3) + ')';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

// --- weather that starts at a point ---------------------------------------
// A shockwave begins at one node and crosses the whole body: the same idea as the
// breath rings, but born somewhere, so it reads as a thought rather than a ripple.
const shocks = [];
const bolts = [];

function spawnShock(strength) {
  const node = nodes[Math.floor(Math.random() * nodes.length)];
  if (node === undefined) return;
  shocks.push({ t0: performance.now(), origin: node.p.slice(), strength: strength === undefined ? 1 : strength });
  if (shocks.length > 4) shocks.shift();
}

function spawnBolt() {
  if (nodes.length < 4) return;
  const a = nodes[Math.floor(Math.random() * nodes.length)].p;
  const b = nodes[Math.floor(Math.random() * nodes.length)].p;
  if (a === b) return;
  bolts.push({ t0: performance.now(), life: 140 + Math.random() * 160, a: a.slice(), b: b.slice() });
  if (bolts.length > 3) bolts.shift();
}

function drawShocks(now) {
  if (shocks.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = shocks.length - 1; i >= 0; i -= 1) {
    const shock = shocks[i];
    const age = now - shock.t0;
    const radius = age * 0.55;
    const left = Math.max(0, 1 - age / 2400);
    if (left <= 0) { shocks.splice(i, 1); continue }
    const origin = project(shock.origin[0], shock.origin[1], shock.origin[2]);
    if (origin.behind) continue;
    const reach = radius * Math.min(VW, VH) * 0.0016;
    // three nested rings, born together and thinning as they travel
    for (let ring = 0; ring < 3; ring += 1) {
      const r = reach * (1 - ring * 0.14);
      if (r <= 1) continue;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, r, 0, Math.PI * 2);
      const alpha = left * (0.16 - ring * 0.045) * shock.strength;
      if (alpha <= 0.002) continue;
      ctx.strokeStyle = 'rgba(255,214,150,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.6, 1.6 * left);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBolts(now) {
  if (bolts.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = bolts.length - 1; i >= 0; i -= 1) {
    const bolt = bolts[i];
    const left = 1 - (now - bolt.t0) / bolt.life;
    if (left <= 0) { bolts.splice(i, 1); continue }
    const from = project(bolt.a[0], bolt.a[1], bolt.a[2]);
    const to = project(bolt.b[0], bolt.b[1], bolt.b[2]);
    if (from.behind || to.behind) continue;
    // a jagged path, re-seeded every few frames so it flickers like discharge
    const steps = 9;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    let px = from.x; let py = from.y;
    for (let step = 1; step < steps; step += 1) {
      const t = step / steps;
      const wobble = (Math.random() - 0.5) * 26 * Math.sin(Math.PI * t);
      px = from.x + (to.x - from.x) * t + wobble;
      py = from.y + (to.y - from.y) * t + (Math.random() - 0.5) * 26 * Math.sin(Math.PI * t);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(to.x, to.y);
    ctx.strokeStyle = 'rgba(199,214,255,' + (left * 0.30).toFixed(3) + ')';
    ctx.lineWidth = 0.8 + left * 1.4;
    ctx.stroke();
    // a thin white core only while it is fresh
    if (left > 0.6) {
      ctx.strokeStyle = 'rgba(255,255,255,' + ((left - 0.6) * 0.5).toFixed(3) + ')';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// --- scenes: sound the mind makes itself, with no files and no network ---------
// Rain, a fire, rain on a metal roof, a forest at night, wind, an ocean swell, a low
// space drone, and pure healing tones. Every one is synthesised here, so it works with
// no connection and costs nothing — and the mind draws its own spectrum while it plays.
let ambienceCtx = null;
let ambienceGain = null;
let ambienceNodes = [];
let ambienceKind = '';
let ambienceAnalyser = null;
let ambienceData = null;
let ambienceSpark = 0;
let ambienceTone = null;

function noiseBuffer(ctx, seconds) {
  const frames = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < frames; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.5;
  }
  return buffer;
}

function stopAmbience(fade) {
  if (ambienceCtx === null || ambienceGain === null) return;
  const ctx = ambienceCtx;
  const gain = ambienceGain;
  const nodes = ambienceNodes;
  ambienceGain = null;
  ambienceNodes = [];
  ambienceKind = '';
  ambienceTone = null;
  try { gain.gain.cancelScheduledValues(ctx.currentTime) } catch (error) { void error }
  try { gain.gain.setTargetAtTime(0, ctx.currentTime, Math.max(0.05, (fade === undefined ? 0.6 : fade) / 3)) } catch (error) { void error }
  setTimeout(function () {
    for (const node of nodes) { try { node.stop() } catch (error) { void error } try { node.disconnect() } catch (error) { void error } }
    try { gain.disconnect() } catch (error) { void error }
  }, 1800);
}

/** Layered scenes: a master gain, a shared analyser so the body can draw the spectrum. */
function startAmbience(kind, frequency) {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (typeof Ctor !== 'function') return false;
  stopAmbience(0.25);
  try {
    if (ambienceCtx === null) ambienceCtx = new Ctor();
    const ctx = ambienceCtx;
    if (ctx.state === 'suspended') void ctx.resume();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    if (ambienceAnalyser === null) {
      ambienceAnalyser = ctx.createAnalyser();
      ambienceAnalyser.fftSize = 128;
      ambienceData = new Uint8Array(ambienceAnalyser.frequencyBinCount);
    }
    gain.connect(ambienceAnalyser);
    ambienceAnalyser.connect(ctx.destination);
    const nodes = [];
    const addNoise = function (filterType, cutoff, level) {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer(ctx, 6);
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = cutoff;
      const levelGain = ctx.createGain();
      levelGain.gain.value = level;
      source.connect(filter).connect(levelGain).connect(gain);
      source.start();
      nodes.push(source);
      return source;
    };
    const addDrone = function (hz, level) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = hz;
      const oscGain = ctx.createGain();
      oscGain.gain.value = level;
      osc.connect(oscGain).connect(gain);
      osc.start();
      nodes.push(osc);
    };
    if (kind === 'rain') {
      addNoise('highpass', 900, 0.55);
      addNoise('lowpass', 400, 0.35);
      addDrone(70, 0.05);
    } else if (kind === 'roof') {
      // rain on a metal roof: the rain, plus a resonant metal ping that never quite repeats
      addNoise('highpass', 1200, 0.5);
      addNoise('lowpass', 300, 0.25);
      const metal = ctx.createOscillator();
      metal.type = 'triangle';
      metal.frequency.value = 420;
      const tremolo = ctx.createGain();
      tremolo.gain.value = 0.02;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.7;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.02;
      lfo.connect(lfoGain).connect(tremolo.gain);
      metal.connect(tremolo).connect(gain);
      metal.start();
      lfo.start();
      nodes.push(metal, lfo);
    } else if (kind === 'fire') {
      // a fire: low rumble, a breath of hiss, and irregular crackles
      addNoise('lowpass', 180, 0.5);
      addNoise('bandpass', 2400, 0.08);
      for (let crackle = 0; crackle < 40; crackle += 1) {
        const at = ctx.currentTime + 1.2 + Math.random() * 9;
        const pop = ctx.createOscillator();
        pop.type = 'square';
        pop.frequency.value = 900 + Math.random() * 2600;
        const popGain = ctx.createGain();
        popGain.gain.setValueAtTime(0.0001, at);
        popGain.gain.exponentialRampToValueAtTime(0.06 + Math.random() * 0.08, at + 0.006);
        popGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05 + Math.random() * 0.08);
        pop.connect(popGain).connect(gain);
        pop.start(at);
        pop.stop(at + 0.2);
        nodes.push(pop);
      }
    } else if (kind === 'forest') {
      addNoise('lowpass', 500, 0.16);
      addNoise('highpass', 3000, 0.05);
      for (let chirp = 0; chirp < 14; chirp += 1) {
        const at = ctx.currentTime + 1 + Math.random() * 10;
        const bird = ctx.createOscillator();
        bird.type = 'sine';
        bird.frequency.setValueAtTime(2200 + Math.random() * 900, at);
        bird.frequency.exponentialRampToValueAtTime(3200 + Math.random() * 800, at + 0.18);
        const birdGain = ctx.createGain();
        birdGain.gain.setValueAtTime(0.0001, at);
        birdGain.gain.exponentialRampToValueAtTime(0.03, at + 0.03);
        birdGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
        bird.connect(birdGain).connect(gain);
        bird.start(at);
        bird.stop(at + 0.3);
        nodes.push(bird);
      }
    } else if (kind === 'night') {
      addNoise('lowpass', 300, 0.12);
      // crickets: short high pulses in a slow loose rhythm
      const cricket = ctx.createOscillator();
      cricket.type = 'sine';
      cricket.frequency.value = 4200;
      const gate = ctx.createGain();
      gate.gain.value = 0.0001;
      const gateLfo = ctx.createOscillator();
      gateLfo.type = 'square';
      gateLfo.frequency.value = 3.2;
      const gateDepth = ctx.createGain();
      gateDepth.gain.value = 0.02;
      gateLfo.connect(gateDepth).connect(gate.gain);
      cricket.connect(gate).connect(gain);
      cricket.start();
      gateLfo.start();
      nodes.push(cricket, gateLfo);
    } else if (kind === 'wind') {
      addNoise('bandpass', 500, 0.55);
      addNoise('lowpass', 200, 0.25);
    } else if (kind === 'ocean') {
      addNoise('lowpass', 600, 0.5);
      const swell = ctx.createGain();
      swell.gain.value = 0.55;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.4;
      lfo.connect(lfoGain).connect(swell.gain);
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer(ctx, 8);
      source.loop = true;
      source.connect(swell).connect(gain);
      source.start();
      lfo.start();
      nodes.push(source, lfo);
    } else if (kind === 'tone' || kind === 'healing') {
      const hz = Number(frequency || 528);
      ambienceTone = hz;
      // a pure tone with a soft fifth above, faded in, and a slow tremolo so it breathes
      const root = ctx.createOscillator();
      root.type = 'sine';
      root.frequency.value = hz;
      const fifth = ctx.createOscillator();
      fifth.type = 'sine';
      fifth.frequency.value = hz * 1.5;
      const fifthGain = ctx.createGain();
      fifthGain.gain.value = 0.12;
      const body = ctx.createGain();
      body.gain.value = 0.14;
      const breath = ctx.createGain();
      breath.gain.value = 0.8;
      const breathLfo = ctx.createOscillator();
      breathLfo.frequency.value = 0.12;
      const breathDepth = ctx.createGain();
      breathDepth.gain.value = 0.2;
      breathLfo.connect(breathDepth).connect(breath.gain);
      root.connect(body).connect(breath).connect(gain);
      fifth.connect(fifthGain).connect(body);
      root.start();
      fifth.start();
      breathLfo.start();
      nodes.push(root, fifth, breathLfo);
    } else {
      for (const hz of [55, 82.5, 110]) addDrone(hz, 0.14);
      addNoise('lowpass', 240, 0.12);
      ambienceTone = null;
    }
    gain.gain.setTargetAtTime(0.09, ctx.currentTime, 1.2);
    ambienceGain = gain;
    ambienceNodes = nodes;
    ambienceKind = kind;
    ambienceSpark = 0;
    return true;
  } catch (error) {
    void error;
    stopAmbience(0.2);
    return false;
  }
}

/** The mind's own spectrum: radial bars around the core, drawn from its own sound. */
function drawSpectrum(now) {
  if (ambienceAnalyser === null || ambienceGain === null || ambienceData === null) return;
  try { ambienceAnalyser.getByteFrequencyData(ambienceData) } catch (error) { return }
  const cx = (canvas.clientWidth || innerWidth) / 2;
  const cy = (canvas.clientHeight || innerHeight) / 2;
  const base = Math.min(VW, VH) * 0.115 * (MIND.breathe ? breathScale : 1);
  const bars = 48;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < bars; i += 1) {
    const value = ambienceData[i % ambienceData.length] / 255;
    const angle = (i / bars) * Math.PI * 2 + now * 0.00012;
    const length = 6 + value * Math.min(VW, VH) * 0.14;
    const inner = base + 8;
    const x1 = cx + Math.cos(angle) * inner;
    const y1 = cy + Math.sin(angle) * inner;
    const x2 = cx + Math.cos(angle) * (inner + length);
    const y2 = cy + Math.sin(angle) * (inner + length);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    const alpha = 0.06 + value * 0.22;
    ctx.strokeStyle = 'rgba(126,226,168,' + alpha.toFixed(3) + ')';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
  // a quiet shockwave now and then, so the body participates
  if (now - ambienceSpark > 2800) { ambienceSpark = now; spawnShock(0.55); }
}

// --- the room: an optional microphone that makes the body move with sound ---
let roomAnalyser = null;
let roomData = null;
let roomEnergy = 0;
let roomPeak = 0;
let roomAsked = false;

function roomStep(now) {
  if (roomAnalyser === null) return;
  try {
    roomAnalyser.getByteFrequencyData(roomData);
    let sum = 0;
    const bins = Math.min(24, roomData.length);
    for (let i = 0; i < bins; i += 1) sum += roomData[i];
    const level = sum / bins / 255;
    roomPeak = Math.max(roomPeak * 0.94, level);
    roomEnergy += (level - roomEnergy) * 0.18;
    // the body speaks with the room, and a sounding room throws an occasional wave
    if (roomEnergy > 0.06) {
      speechLevel = Math.max(speechLevel, Math.min(1, roomEnergy * 1.6));
      speechTarget = Math.max(speechTarget, Math.min(1, roomEnergy * 1.4));
    }
    if (roomEnergy > 0.18 && roomEnergy > roomPeak * 0.92 && Math.random() < 0.12) spawnShock(1.2);
  } catch (error) { void error }
}

async function listenToRoom() {
  if (roomAsked) { flashNote('the room is already being heard.'); return }
  roomAsked = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (typeof Ctor !== 'function') { flashNote('this browser cannot hear the room.'); return }
    const audio = new Ctor();
    const source = audio.createMediaStreamSource(stream);
    roomAnalyser = audio.createAnalyser();
    roomAnalyser.fftSize = 256;
    roomData = new Uint8Array(roomAnalyser.frequencyBinCount);
    source.connect(roomAnalyser);
    flashNote('the room is heard — the body moves with it.');
  } catch (error) {
    void error;
    roomAsked = false;
    flashNote('microphone refused. the room stays unheard.');
  }
}

let lastShockAt = 0;
let lastBoltAt = 0;
// --- the scene around it: matrix rain, and a kaleidoscope --------------------
// Both are drawn by the mind, around the mind. Nothing is a picture behind a sphere.
const matrixCanvas = document.createElement('canvas');
const matrixCtx = matrixCanvas.getContext('2d');
let matrixColumns = [];
let MATRIX = false;
let MATRIX_TONE = 'green';
let MATRIX_SPEED = 1;
let MATRIX_DENSITY = 1;
const KALEIDO_STATE = { on: false, segments: 6 };
const kaleidoCanvas = document.createElement('canvas');
const kaleidoCtx = kaleidoCanvas.getContext('2d');
const MATRIX_TONES = {
  green: '126,226,168', amber: '247,205,140', ice: '158,203,255',
  white: '240,240,245', ember: '255,120,60', violet: '190,140,255',
};
const MATRIX_GLYPHS = 'abcdefghijklmnopqrstuvwxyz0123456789$+-*/=<>¦｜ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ'.split('');

function resetMatrix() {
  matrixCanvas.width = Math.floor(VW);
  matrixCanvas.height = Math.floor(VH);
  const step = Math.max(10, 16 / MATRIX_DENSITY);
  const count = Math.ceil(VW / step);
  matrixColumns = [];
  for (let i = 0; i < count; i += 1) {
    matrixColumns.push({ x: i * step, y: Math.random() * VH, speed: (0.5 + Math.random() * 1.2) * MATRIX_SPEED });
  }
  matrixCtx.fillStyle = '#05060a';
  matrixCtx.fillRect(0, 0, matrixCanvas.width, matrixCanvas.height);
}

function drawMatrix(now) {
  if (!MATRIX) return;
  if (matrixCanvas.width !== Math.floor(VW) || matrixCanvas.height !== Math.floor(VH)) resetMatrix();
  const step = Math.max(10, 16 / MATRIX_DENSITY);
  // a slow fade leaves the trails; the glyphs are the only bright thing
  matrixCtx.fillStyle = 'rgba(5,6,10,0.14)';
  matrixCtx.fillRect(0, 0, matrixCanvas.width, matrixCanvas.height);
  matrixCtx.font = Math.round(step * 0.92) + 'px ui-monospace, monospace';
  matrixCtx.textBaseline = 'top';
  const tone = MATRIX_TONES[MATRIX_TONE] ?? MATRIX_TONES.green;
  for (const column of matrixColumns) {
    const glyph = MATRIX_GLYPHS[Math.floor(Math.random() * MATRIX_GLYPHS.length)];
    const head = Math.random() < 0.06;
    matrixCtx.fillStyle = head ? 'rgba(240,255,245,0.85)' : 'rgba(' + tone + ',0.55)';
    matrixCtx.fillText(glyph, column.x, column.y);
    column.y += column.speed * 2.2;
    if (column.y > matrixCanvas.height + step && Math.random() < 0.02) {
      column.y = -step;
      column.speed = (0.5 + Math.random() * 1.2) * MATRIX_SPEED;
    }
  }
  // the rain lives around the sphere: fade it toward the centre so the body stays the subject
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.drawImage(matrixCanvas, 0, 0, VW, VH);
  ctx.globalCompositeOperation = 'destination-out';
  const cx = VW / 2 + panX;
  const cy = VH * ANCHOR + panY;
  const hole = ctx.createRadialGradient(cx, cy, Math.min(VW, VH) * 0.10, cx, cy, Math.min(VW, VH) * 0.55);
  hole.addColorStop(0, 'rgba(0,0,0,0.9)');
  hole.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hole;
  ctx.fillRect(0, 0, VW, VH);
  ctx.restore();
}

function drawKaleidoscope() {
  if (!KALEIDO_STATE.on) return;
  const w = Math.floor(VW);
  const h = Math.floor(VH);
  if (kaleidoCanvas.width !== w || kaleidoCanvas.height !== h) {
    kaleidoCanvas.width = w;
    kaleidoCanvas.height = h;
  }
  kaleidoCtx.clearRect(0, 0, w, h);
  kaleidoCtx.drawImage(canvas, 0, 0, w, h);
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const segments = KALEIDO_STATE.segments;
  const cx = w / 2;
  const cy = h / 2;
  for (let i = 0; i < segments; i += 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i / segments) * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, Math.max(w, h), -Math.PI / segments, Math.PI / segments);
    ctx.closePath();
    ctx.clip();
    ctx.scale(i % 2 === 0 ? 1 : -1, 1);
    ctx.drawImage(kaleidoCanvas, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  ctx.restore();
}

function setMatrix(on, tone) {
  MATRIX = on;
  if (tone !== undefined) MATRIX_TONE = tone;
  if (MATRIX) resetMatrix();
  try {
    window.localStorage.setItem('massai_matrix', JSON.stringify({ on: MATRIX, tone: MATRIX_TONE, speed: MATRIX_SPEED, density: MATRIX_DENSITY }));
  } catch (error) { void error }
  flashNote(MATRIX ? 'matrix rain: ' + MATRIX_TONE : 'matrix rain off');
}
(function loadSceneModes() {
  try {
    const saved = JSON.parse(window.localStorage.getItem('massai_matrix') || 'null');
    if (saved !== null) {
      MATRIX = saved.on === true;
      MATRIX_TONE = typeof saved.tone === 'string' ? saved.tone : 'green';
      MATRIX_SPEED = Number(saved.speed) > 0 ? Number(saved.speed) : 1;
      MATRIX_DENSITY = Number(saved.density) > 0 ? Number(saved.density) : 1;
      if (MATRIX) resetMatrix();
    }
    if (window.localStorage.getItem('massai_kaleido') === '1') KALEIDO_STATE.on = true;
  } catch (error) { void error }
})();

function frame(now) {
  const dt = Math.min(64, now - last);
  last = now;
  if (!LITE) roomStep(now);
  // weather on its own clock, and more of it when the workshop is working
  if (now - lastShockAt > 11000 + Math.random() * 7000) { lastShockAt = now; spawnShock(1) }
  if (now - lastBoltAt > 9000 + Math.random() * 11000) {
    lastBoltAt = now;
    if (activityHeat > 0.08 || Math.random() < 0.35) spawnBolt();
  }
  // Measure, then decide. Below ~42 fps shed a layer; comfortably above, recover
  // one. Nothing is shown to the user about this: it is just the body pacing itself.
  frameAvg += (dt - frameAvg) * 0.06;
  qualityTick += 1;
  if (qualityTick % 90 === 0) {
    if (frameAvg > 23) quality = Math.max(0.3, quality - 0.15);
    else if (frameAvg < 14) quality = Math.min(LITE ? 0.6 : 1, quality + 0.06);
  }
  if (document.visibilityState === 'hidden') {
    requestAnimationFrame(frame);
    return;
  }
  const live = focus !== null && now < focusUntil;
  bloom += ((live ? 1 : 0) - bloom) * 0.035;
  const spinning = Math.abs(velYaw) + Math.abs(velPitch) + Math.abs(velRoll) > 0.00008;
  // The dive aims the camera at a chosen star; the hand decides the depth. Zoom
  // in yourself and the child galaxies inside it surface — never a forced zoom.
  if (diveNode >= 0 && !dragging && !spinning) {
    const node = nodes[diveNode].p;
    const wantYaw = Math.atan2(-node[0], node[2]);
    const wantPitch = Math.atan2(node[1], Math.hypot(node[0], node[2]));
    let dx = (wantYaw - yaw) % (Math.PI * 2);
    if (dx > Math.PI) dx -= Math.PI * 2;
    if (dx < -Math.PI) dx += Math.PI * 2;
    // Glide, do not flip: exponential easing with a ceiling on how far the camera
    // may turn in one frame, so a hop across the body reads as travel, not as a cut.
    const MAX_STEP = 0.011;
    const arrived = Math.abs(dx) < 0.06 && Math.abs(pitch - wantPitch * 0.75) < 0.06;
    const step = Math.max(-MAX_STEP, Math.min(MAX_STEP, dx * 0.045));
    yaw += step;
    const dPitch = ((wantPitch * 0.75) - pitch) * 0.045;
    pitch += Math.max(-MAX_STEP, Math.min(MAX_STEP, dPitch));
    roll += (0 - roll) * 0.03;
    // Always turning, even mid-aim: the gaze settles on the star while the body keeps
    // rolling underneath it. Without this the approach reads as flat — the zoom
    // continues but nothing else does.
    if (!reduce && auto) {
      // Arrived or still travelling, the body keeps turning: full weight once it is
      // there, less while the gaze is still settling.
      const k = arrived ? 1 : MOTION.aiming.scale;
      yaw += dt * IDLE_SPEED * MOTION.yaw.rate * k;
      roll += dt * MOTION.roll.rate * MIND.roll * k;
      pitch += dt * MOTION.tumble.rate * MIND.tilt * tumbleDir * k;
      if (pitch > MOTION.tumble.limit) { pitch = MOTION.tumble.limit; tumbleDir = -1; }
      if (pitch < -MOTION.tumble.limit) { pitch = -MOTION.tumble.limit; tumbleDir = 1; }
      pitch += Math.sin(now * MOTION.pitchA.rate) * dt * MOTION.pitchA.amp * k;
    }
    diveGlow += (1 - diveGlow) * 0.06;
  } else if (diveNode < 0) {
    // No automatic retreat: where you put the camera is yours to keep. Coming back
    // out is an explicit act (reset, escape, or tapping empty space).
    diveGlow += (0 - diveGlow) * 0.06;
  }

  // The log eases; the visible size is derived from it, so every step of travel is
  // the same size of step — that is what makes the zoom feel unbounded.
  // The depth breathes on its own when nobody is driving: ~80 s inward, ~80 s back,
  // around wherever the hand last left the camera. A manual zoom holds it off for a
  // while, then the voyage resumes from the new place instead of snapping back.
  if (!reduce && auto && !dragging && pointers.size === 0 && now > driftHoldUntil) {
    driftPhase += dt * 0.000052;
    const sailing = screensaver && now < voyageUntil;
    swingNow += ((sailing ? 1.75 : 0.85) - swingNow) * 0.02;
    const swing = swingNow;
    // While it is sailing, the whole breath slides inward: one sphere every couple of
    // minutes, so a long watch keeps arriving somewhere new rather than circling one.
    if (sailing) driftBase -= dt * 0.0000075;
    zoomLogTarget = driftBase + Math.sin(driftPhase) * swing;
  }
  // Arrival: on a door-opened page the camera begins inside the body and settles out,
  // so the first second is motion already in progress rather than a static cut.
  if (ARRIVING && arriveUntil === 0) {
    arriveUntil = now + 2600;
    zoomLog = 1.35;
    zoomLogTarget = 1.35;
  }
  if (arriveUntil !== 0 && now < arriveUntil && !dragging) {
    zoomLogTarget += (0 - zoomLogTarget) * 0.05;
  }
  zoomLog += (zoomLogTarget - zoomLog) * 0.055;
  zoom = Math.pow(OCTAVE, zoomLog - Math.floor(zoomLog));

  if (!dragging && spinning) {
    yaw += velYaw * dt;
    pitch = wrapSpin(pitch + velPitch * dt);
    roll += velRoll * dt;
    velYaw *= FRICTION;
    velPitch *= FRICTION;
    velRoll *= FRICTION;
  } else if (!dragging) {
    velYaw = 0;
    velPitch = 0;
    velRoll = 0;
    // A body left upside down slowly rights itself after a while — not a snap, and never
    // while it is being handled. This is what keeps free tumbling from feeling broken.
    if (pointers.size === 0 && now - lastTouch > 9000) {
      pitch += wrapSpin(-0.30 - pitch) * 0.004;
      roll += wrapSpin(0 - roll) * 0.003;
    }
    if (live) {
      // Attention steers the gaze, it never freezes the body: a slow turn and roll
      // continue underneath whatever it is looking at.
      const targetYaw = -Math.atan2(focus.y, focus.x);
      yaw += (targetYaw - yaw) * 0.03;
      pitch += (-0.30 - pitch) * 0.03;
      roll += (0 - roll) * 0.03;
      if (!reduce && auto) {
        const k = MOTION.aiming.scale;
        yaw += dt * IDLE_SPEED * DRIFT * MOTION.yaw.rate * k;
        roll += dt * MOTION.roll.rate * MIND.roll * k;
        pitch += dt * MOTION.tumble.rate * MIND.tilt * tumbleDir * k;
        if (pitch > MOTION.tumble.limit) { pitch = MOTION.tumble.limit; tumbleDir = -1; }
        if (pitch < -MOTION.tumble.limit) { pitch = -MOTION.tumble.limit; tumbleDir = 1; }
        pitch += Math.sin(now * MOTION.pitchA.rate) * dt * MOTION.pitchA.amp * k;
      }
    } else if (!reduce && auto) {
      // A spiral, not a spin: one slow turn, one slow roll, and a tilt on a period
      // that shares no factor with either. The pose never repeats exactly.
      yaw += dt * IDLE_SPEED * DRIFT * MOTION.yaw.rate;
      yaw += Math.sin(now * MOTION.yawSecond.rate + 0.7) * dt * IDLE_SPEED * MOTION.yawSecond.amp;
      roll += dt * MOTION.roll.rate * MIND.roll;
      // the tumble: the pole keeps going until the limit, then turns back, so the body
      // is never level and never repeats the same attitude twice
      pitch += dt * MOTION.tumble.rate * MIND.tilt * tumbleDir;
      if (pitch > MOTION.tumble.limit) { pitch = MOTION.tumble.limit; tumbleDir = -1; }
      if (pitch < -MOTION.tumble.limit) { pitch = -MOTION.tumble.limit; tumbleDir = 1; }
      pitch += Math.sin(now * MOTION.pitchA.rate) * dt * MOTION.pitchA.amp;
      pitch += Math.sin(now * MOTION.pitchB.rate + 2.1) * dt * MOTION.pitchB.amp;
      pitch = Math.max(-0.6, Math.min(0.6, pitch));
    }
  }
  // The screensaver: forty-five seconds of stillness and the mind takes itself for
  // a walk. It picks stars, names them, dives and withdraws — the same voyage a
  // hand would make, on its own schedule.
  if (!reduce && !screensaver && now - lastInput > 14000) {
    screensaver = true;
    document.body.classList.add('screensaver');
    voyageUntil = now + VOYAGE_MS;
    exploreAt = voyageUntil;
  }
  if (screensaver) {
    // Only re-route when the breath is turning: switching stars mid-fall is what made
    // the first zoom feel interrupted. At the extremes the zoom is pausing anyway.
    const atTurn = Math.abs(Math.cos(driftPhase)) < 0.45;
    if (now > exploreAt && now > voyageUntil && atTurn) {
      exploreAt = now + 11000 + Math.random() * 7000;
      const label = document.getElementById('nodeName');
      // When the mind has real work to remember, it walks through that: a recent
      // moment is chosen, the camera goes to its star, and it says what it was.
      // With nothing to remember, it wanders and names its own thoughts instead.
      const live = trail.length > 0
        ? trail[Math.floor(Math.random() * Math.min(trail.length, 8))]
        : undefined;
      if (live !== undefined) {
        const seedIndex = (live.skill.length * 53 + Math.floor(Math.random() * 7)) % nodes.length;
        exploreNode = seedIndex;
        diveNode = seedIndex;
        if (label) label.textContent = typeof live.label === 'string' ? live.label : live.skill;
      } else {
        exploreNode = (exploreNode + 37 + Math.floor(Math.random() * 40)) % nodes.length;
        diveNode = exploreNode;
        if (label) label.textContent = (DOOR_SHOWN && exploreNode === PORTAL) ? 'the door' : roleOf(exploreNode);
      }
      // Aim, never jump: the tour eases into its distance over about a second.
      rippleFrom(exploreNode);
    }
  } else {
    diveNode = diveNode >= 0 && now > focusUntil && zoom > 4 ? -1 : diveNode;
  }

  observations.visitMs = now - startedAt;
  observations.deepest = Math.max(observations.deepest, zoomLog);
  observations.stillFor = now - lastInput;
  checkObservations(now);
  stepBreath(now);
  // It notices the pointer, then loses interest: after six still seconds the gaze
  // drifts back to centre, the way attention actually behaves.
  if ((!MIND.notice || (lastPointerAt !== 0 && performance.now() - lastPointerAt > 6000))) {
    lookX += (0 - lookX) * (MIND.notice ? 0.004 : 0.02);
    lookY += (0 - lookY) * (MIND.notice ? 0.004 : 0.02);
  }
  document.body.classList.toggle('deep', zoom > 2.2);
  if (!LITE) drawNebula(now);
  if (!LITE) drawDust(now);
  drawHalo(now);
  drawMatrix(now);
  drawTrail(now);

  // Five octaves at once. Each is the same body at scale zoom * OCTAVE^k; the
  // envelope fades one out as the next fades in, so structure continuously enters
  // from the periphery and resolves in the centre. This is the "never ending"
  // quality: at 1x and at 3.5x the frame looks equally full, and the wrap is invisible.
  const lifeBase = life;
  const reach = quality > 0.55 ? 3 : 2;
  for (let k = -reach; k <= reach; k += 1) {
    const rel = zoom * Math.pow(OCTAVE, k);
    // Floors, not windows: there is always a parent lattice above and a child below,
    // at every position in the octave. That is what keeps the frame reading as being
    // inside something instead of looking at a sphere.
    const near = Math.min(1, Math.max(0.16, (rel - 0.10) / 0.42));
    const far = Math.max(0.14, 1 - Math.min(1, (rel - 2.6) / 3.4));
    const envelope = near * far;
    if (envelope <= 0.02) continue;
    octaveScale = Math.pow(OCTAVE, k);
    life = lifeBase * envelope;
    drawGalaxy(now);
  }
  octaveScale = 1;
  life = lifeBase;
  // It says one thing, now and then, if it is allowed to. Silence is the default
  // texture of the mind, so this is sparse on purpose.
  if (MIND.speak && !speaking && now > nextSpeakAt) {
    say();
    nextSpeakAt = now + (38000 + Math.random() * 26000) * Math.max(0.2, MIND.speechGap);
  }
  if (wantsSimulated() && now > sparkNext) {
    spawnSpark(now);
    const base = SPARK_RATE[Math.max(0, Math.min(3, sparkLevel))] || 6000;
    sparkNext = now + base * (0.6 + Math.random() * 0.9);
  }
  drawSparks(now);
  drawLit(now);
  drawPathways(now);
  drawAgents();
  drawRipples(now);
  if (!LITE) { drawShocks(now); drawBolts(now); }
  drawSpectrum(now);
  drawVoice(now);
  if (!LITE) drawMeteors(now);
  drawMood();
  drawVignette();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// --- simulation -----------------------------------------------------------
function applyLevel(level) {
  simLevel = level;
  const nameEl = document.getElementById('levelName');
  if (nameEl) nameEl.textContent = LEVELS[level] || '';
  if (level === 0) { focus = null; simulated = true; return; }
  const now = Date.now();
  const count = level * 6;
  trail = [];
  for (let i = 0; i < count; i += 1) {
    trail.push({ skill: SKILL_ORDER[(i * (level + 1)) % SKILL_ORDER.length], at: now - (count - i) * (9000 / level) });
  }
  agents = [];
  for (let a = 0; a < Math.min(6, level); a += 1) agents.push({ id: 'sim-' + a, steps: 2 + a * 2 });
  const target = nodes[(level * 97) % nodes.length].p;
  focus = { x: target[0], y: target[1], z: target[2] };
  // A simulated moment is a moment, not a lock: twelve seconds of attention and then
  // the body returns to turning on its own.
  focusUntil = performance.now() + 12000;
  ripples.push({ t0: performance.now(), strength: 1 });
  simulated = true;
  if (counter) {
    counter.textContent = 'Massai · ' + (nodes.length + EXTRA_NODES.length) + ' thoughts · '
      + (axes.length * FAMILIES) + ' circles · one door';
  }
}
// The simulator has no element: double tap steps it up, triple tap steps it down,
// and ?sim=<n> can start it for a photograph or a test.
const START_LEVEL = Number(params.get('sim') ?? '0');
if (Number.isFinite(START_LEVEL) && START_LEVEL > 0) applyLevel(Math.min(LEVELS.length - 1, Math.floor(START_LEVEL)));
if (counter) {
    counter.textContent = 'Massai · ' + (nodes.length + EXTRA_NODES.length) + ' thoughts · '
      + (axes.length * FAMILIES) + ' circles · one door';
  }

/**
 * Turn fresh real activity into lit stars, and remember the running total.
 * @param bySkill - counts per capability.
 * @param total - the running total of counted work.
 * @returns nothing.
 */
function noteActivity(bySkill, total) {
  if (!Number.isFinite(total)) return;
  if (litTotal < 0) { litTotal = total; return; }
  const delta = total - litTotal;
  litTotal = total;
  if (delta <= 0) return;
  // one star per unit of work, capped so a burst cannot flood the body
  const marks = Math.min(6, delta);
  const names = Object.keys(bySkill);
  for (let i = 0; i < marks; i += 1) {
    const skill = names.length > 0 ? names[(i + litSkill.length) % names.length] : 'general';
    litSkill = skill;
    const base = Math.abs(SKILL_ORDER.indexOf(skill));
    const index = (base * 37 + Math.floor(Math.random() * nodes.length)) % nodes.length;
    lit.set(index, { t0: performance.now(), skill: skill, kind: kindOfSkill(skill) });
    spawnSparkAt(index);
  }
  const now = performance.now();
  for (const [key, entry] of lit) {
    if (now - entry.t0 > LIT_MS) lit.delete(key);
  }
}

async function poll() {
  if (QUIET) return;
  try {
    // The visualiser asks the public feed, which carries counts and capability only.
    // The app's own page asks the richer endpoint, which it is entitled to.
    const url = VISUALIZER ? '/api/mind/feed' : '/api/one-turn/activity';
    const response = await fetch(url, { headers: { accept: 'application/json' } });
    if (!response.ok) return;
    const data = await response.json();
    if (simLevel > 0) return;
    if (VISUALIZER) {
      // Turn the coarse feed into a trail of shapes: one recent moment per capability.
      const skills = (data.skills && data.skills.bySkill) || {};
      const now = Date.now();
      trail = Object.keys(skills).slice(0, 12).map(function (skill, index) {
        return { skill: skill, at: now - index * 4000 };
      });
      simulated = trail.length === 0;
      if (data.kinds !== null && typeof data.kinds === 'object') kindCounts = data.kinds;
      const total = data.skills && typeof data.skills.total === 'number' ? data.skills.total : -1;
      if (total > lastFeedTotal) activityHeat = Math.min(1, activityHeat + 0.4);
      if (total >= 0) lastFeedTotal = total;
      noteActivity(skills, total);
      const badge = document.getElementById('simulated');
      if (badge) badge.style.opacity = simulated ? '0.7' : '0';
      const hot = data.focus;
      if (hot === null || hot === undefined) return;
      const index2 = SKILL_ORDER.indexOf(hot.skill);
      const point = index2 >= 0 ? skillPoints[index2 % skillPoints.length] : null;
      if (point !== null) {
        focus = { x: point[0], y: point[1], z: point[2], label: hot.skill };
        focusUntil = performance.now() + 25000;
        ripples.push({ t0: performance.now(), strength: 1 });
      }
      return;
    }
    trail = Array.isArray(data.trail) ? data.trail : [];
    agents = Array.isArray(data.agents) ? data.agents : [];
    trailTotal = data.counts && typeof data.counts.total === 'number' ? data.counts.total : trail.length;
    if (trailTotal > lastFeedTotal) activityHeat = Math.min(1, activityHeat + 0.4);
    lastFeedTotal = trailTotal;
    simulated = trail.length === 0;
    {
      // the owner's feed carries events, so count the kinds here
      const tally = { tool: 0, fail: 0, learn: 0, epiphany: 0, build: 0 };
      for (const event of (Array.isArray(data.events) ? data.events : [])) {
        if (event && typeof event.kind === 'string' && tally[event.kind] !== undefined) tally[event.kind] += 1;
      }
      for (const step of (Array.isArray(data.trail) ? data.trail : [])) {
        if (step && typeof step.kind === 'string' && tally[step.kind] !== undefined) tally[step.kind] += 1;
      }
      kindCounts = tally;
    }
    noteActivity(
      (data.counts && data.counts.bySkill) || {},
      data.counts && typeof data.counts.total === 'number' ? data.counts.total : -1,
    );
    const badge = document.getElementById('simulated');
    if (badge) badge.style.opacity = simulated ? '0.7' : '0';
    const hot = data.focus;
    if (!hot) return;
    const target = nodes[Math.abs(SKILL_ORDER.indexOf(hot.skill) + 3) % nodes.length].p;
    focus = { x: target[0], y: target[1], z: target[2] };
    focusUntil = performance.now() + 25000;
    ripples.push({ t0: performance.now(), strength: 1 });
    if (caption) { caption.textContent = hot.label; caption.style.opacity = '1'; }
  } catch { /* a live view that fails is still a galaxy */ }
}
poll();
if (!QUIET) setInterval(poll, 2500);
if (params.get('panel') === '1') togglePanel();
/** The embedding surface asked for the mind's voice. */
const FORCED_VOICE = params.get('speak') === '1';
// An embedding surface may display the answer itself; when it says so, the mind keeps its
// words to itself and still speaks them.
if (params.get('voice') === '0') {
  const hideVoice = document.createElement('style');
  hideVoice.textContent = '#mindVoice { display: none !important }';
  document.head.appendChild(hideVoice);
}
if (MIND.keepAwake) void keepAwake(true);

async function pollVitals() {
  if (QUIET) return;
  try {
    const response = await fetch('/api/vitals', { headers: { accept: 'application/json' } });
    if (!response.ok) return;
    const v = await response.json();
    const fuel = typeof v.fuelUsd === 'number' ? v.fuelUsd : 0;
    self = {
      energy: v.fuelAvailable === false ? 0.25 : Math.max(0.18, Math.min(1, fuel / 5)),
      memory: v.memoryOk === false ? 0.35 : 1,
      wisdom: Math.min(1, (v.lessons || 0) / 20),
      works: Math.min(1, (v.projects || 0) / 60),
      notice: typeof v.notice === 'string' ? v.notice : '',
      awake: typeof v.awakeSeconds === 'number' ? v.awakeSeconds : 0,
    };
    const confess = document.getElementById('confession');
    if (confess && typeof v.confession === 'string' && v.confession !== '') {
      confess.textContent = v.confession;
      confess.style.opacity = '0.85';
      clearTimeout(confessTimer);
      confessTimer = setTimeout(function () { confess.style.opacity = '0'; }, 14000);
    }
    const status = document.getElementById('being');
    if (status) {
      const hours = Math.floor(self.awake / 3600);
      const howLong = hours > 0 ? 'awake ' + hours + 'h' : 'awake ' + Math.max(1, Math.floor(self.awake / 60)) + 'm';
      status.textContent = (self.notice === '' ? '' : self.notice + ' · ') + howLong
        + ' · ' + (v.projects || 0) + ' works kept · ' + (v.lessons || 0) + ' lessons held';
      status.style.color = self.notice === '' ? '#57575f' : '#8a6a3a';
    }
  } catch { /* not knowing how you are is also a state */ }
}
pollVitals();
if (!QUIET) setInterval(pollVitals, 15000);

// --- interaction ----------------------------------------------------------
// The welcome page holds this frame like a coin and turns it by hand: it sends the
// drag here, so the small version spins on every axis without ever being a link.
/**
 * Build (once) and toggle the instrument panel.
 * @returns nothing.
 */
/** Apply a named world, or the mind as built when the name is "reset". */
function applyPreset(name) {
  MIND = name === 'reset'
    ? Object.assign({}, MIND_DEFAULTS)
    : Object.assign({}, MIND_DEFAULTS, PRESETS[name]);
  applyMind(true);
  observed.preset = name;
}

function togglePanel() {
  observations.panelOpens += 1;
  let panel = document.getElementById('mindPanel');
  if (panel !== null) {
    panel.remove();
    return;
  }
  panel = document.createElement('div');
  panel.id = 'mindPanel';
  // A grab handle: draggable in any direction, and a flick past the threshold closes it.
  // The panel is a thing on the glass, so it should be able to be pushed off it.
  const handle = document.createElement('div');
  handle.setAttribute('data-handle', '1');
  handle.setAttribute('aria-label', 'drag to close the dials');
  handle.style.cssText = 'position:sticky;top:-12px;margin:-12px -14px 8px;padding:10px 0 8px;'
    + 'cursor:grab;touch-action:none;background:linear-gradient(180deg,rgba(12,11,10,.98),rgba(12,11,10,.86));'
    + 'border-radius:12px 12px 0 0;text-align:center';
  handle.innerHTML = '<span style="display:inline-block;width:42px;height:4px;border-radius:2px;'
    + 'background:rgba(247,205,140,.35)"></span>';
  // It is a tall panel on a short phone: cap the height and let it scroll, with a
  // momentum scroll and a safe bottom inset so the last row is not under the thumb.
  panel.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:50;width:min(19rem,92vw);'
    + 'max-height:calc(100dvh - 20px);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;'
    + 'background:rgba(12,11,10,.94);border:1px solid rgba(247,205,140,.22);border-radius:12px;'
    + 'padding:12px 14px calc(18px + env(safe-area-inset-bottom));font:12px system-ui,sans-serif;'
    + 'color:#E7DCC6;backdrop-filter:blur(8px)';

  let html = '<div style="letter-spacing:.22em;font-size:10px;color:#8a7c62;margin-bottom:8px">MIND</div>';
  /** One labelled slider row. */
  const slider = (key, label, min, max, step) => '<label style="display:flex;align-items:center;gap:8px;margin:3px 0">'
    + '<span style="width:6.4rem;color:#9a8f7c">' + label + '</span>'
    + '<input type="range" data-key="' + key + '" min="' + min + '" max="' + max + '" step="' + step
    + '" value="' + MIND[key] + '" style="flex:1;accent-color:#C1440E">'
    + '<span data-out="' + key + '" style="width:2.4rem;text-align:right;color:#EFDCA4">'
    + Number(MIND[key]).toFixed(2) + '</span></label>';
  /** One labelled checkbox row. */
  const toggle = (key, label) => '<label style="display:flex;gap:6px;align-items:center;margin:4px 0">'
    + '<input type="checkbox" data-key="' + key + '"' + (MIND[key] ? ' checked' : '') + '> ' + label + '</label>';
  /** One section heading. */
  const head = label => '<p style="margin:9px 0 3px;font-size:9px;letter-spacing:.2em;color:#6f6553;text-transform:uppercase">' + label + '</p>';

  html += head('motion');
  html += slider('tilt', 'tumble', 0, 2.5, 0.05);
  html += slider('roll', 'roll', 0, 2.5, 0.05);
  html += head('travel');
  html += slider('swing', 'depth', 0, 2.2, 0.05);
  html += slider('speed', 'pace', 0.2, 2.5, 0.05);
  html += head('thought');
  html += slider('spark', 'arcs rate', 0, 3, 1);
  html += slider('arcJitter', 'arc wander', 0, 3, 0.05);
  html += slider('arcLife', 'arc life', 0.2, 2.5, 0.05);
  html += slider('aura', 'star aura', 0, 2, 0.05);
  html += slider('marks', 'mark life', 0, 3, 0.05);
  html += toggle('arcsOn', 'plasma arcs');
  html += toggle('marksOn', 'lit marks');
  html += head('structure');
  html += slider('linesFar', 'lattice far', 0, 2, 0.05);
  html += slider('linesNear', 'lattice near', 0, 2, 0.05);
  html += toggle('lines', 'lattice');
  html += toggle('paths', 'paths of use');
  html += head('atmosphere');
  html += slider('fog', 'fog', 0, 2, 0.05);
  html += slider('nebula', 'nebula', 0, 2, 0.05);
  html += slider('dust', 'star dust', 0, 2, 0.05);
  html += slider('breath', 'breath', 0, 2.5, 0.05);
  html += toggle('breathe', 'breathe');
  html += toggle('wash', 'hour wash');
  html += head('presence');
  html += toggle('heartbeat', 'heartbeat from real work');
  html += toggle('notice', 'notices the pointer');
  html += toggle('meteors', 'shooting stars');
  html += toggle('vignette', 'depth at the edges');
  html += head('voice');
  html += toggle('speak', 'the mind speaks');
  html += slider('speechGap', 'how often', 0.3, 3, 0.05);
  html += toggle('voiceSound', 'a tone under it');
  html += toggle('voiceOut', 'reads its lines aloud');
  html += '<label style="display:flex;align-items:center;gap:8px;margin:6px 0">'
    + '<span style="width:6.4rem;color:#9a8f7c">temperament</span>'
    + '<select data-key="temperament" style="flex:1;background:#1a1714;color:#E7DCC6;border:1px solid #3a332a;border-radius:6px;padding:3px">'
    + Object.keys(TEMPERAMENTS).map(name => '<option value="' + name + '"'
      + (MIND.temperament === name ? ' selected' : '') + '>' + TEMPERAMENTS[name].label + '</option>').join('')
    + '</select></label>';
  html += toggle('ask', 'answers real questions');
  html += '<label style="display:flex;align-items:center;gap:8px;margin:6px 0">'
    + '<span style="width:6.4rem;color:#9a8f7c">answer style</span>'
    + '<select data-key="answerStyle" style="flex:1;background:#1a1714;color:#E7DCC6;border:1px solid #3a332a;border-radius:6px;padding:3px">'
    + ['brief', 'balanced', 'deep'].map(name => '<option value="' + name + '"'
      + (MIND.answerStyle === name ? ' selected' : '') + '>' + name + '</option>').join('')
    + '</select></label>';
  html += toggle('lookItUp', 'looks things up first');
  html += slider('presence', 'voice', 0, 1, 0.05);
  html += '<p style="margin:-2px 0 4px;font-size:10px;color:#6f6553;line-height:1.5">'
    + '0 is a plain assistant; 1 is the oracle. Lookups answer the same either way.</p>';
  html += '<label style="display:flex;align-items:center;gap:8px;margin:6px 0">'
    + '<span style="width:6.4rem;color:#9a8f7c">backbone</span>'
    + '<select data-key="backbone" style="flex:1;background:#1a1714;color:#E7DCC6;border:1px solid #3a332a;border-radius:6px;padding:3px">'
    + ['auto', 'groq', 'gemini', 'openrouter', 'deepseek'].map(name => '<option value="' + name + '"'
      + (MIND.backbone === name ? ' selected' : '') + '>' + name + '</option>').join('')
    + '</select></label>';
  html += '<button data-forget="1" style="margin:4px 0;padding:4px 8px;border-radius:6px;border:1px solid #3a332a;'
    + 'background:#1a1714;color:#8a7c62;cursor:pointer">forget the conversation</button>';
  html += '<p style="margin:0 0 6px;font-size:10px;color:#6f6553;line-height:1.5">'
    + 'When on, a question outside its vocabulary goes to a model. A fraction of a cent each, '
    + 'capped, and signed-in only.</p>';
  const keys = ownKeys();
  html += head('the wake word');
  html += '<button type="button" data-wake="1" style="width:100%;margin:2px 0 6px;padding:6px;border-radius:8px;'
    + 'border:1px solid #3a332a;background:' + (wakeListening() ? '#2a1f12' : '#1a1714') + ';color:#E7DCC6;cursor:pointer">'
    + (wakeListening() ? 'listening — tap to stop' : 'listen for "massai"') + '</button>';
  html += head('what it calls you');
  html += '<label style="display:flex;align-items:center;gap:8px;margin:3px 0">'
    + '<span style="width:6.4rem;color:#9a8f7c">name</span>'
    + '<input type="text" data-alias="1" value="' + myName().replace(/"/g, '&quot;') + '" placeholder="buddy, mango, jefferson…" '
    + 'style="flex:1;background:#141210;color:#E7DCC6;border:1px solid #3a332a;border-radius:6px;padding:3px 6px;font:12px system-ui">'
    + '</label>';
  html += head('your own keys');
  html += '<label style="display:flex;align-items:center;gap:8px;margin:4px 0">'
    + '<span style="width:6.4rem;color:#9a8f7c">use</span>'
    + '<select data-ownprovider="1" style="flex:1;background:#1a1714;color:#E7DCC6;border:1px solid #3a332a;border-radius:6px;padding:3px">'
    + ['', 'groq', 'gemini', 'openrouter', 'deepseek'].map(name => '<option value="' + name + '"'
      + ((keys.provider ?? '') === name ? ' selected' : '') + '>' + (name === '' ? 'the deployment' : name) + '</option>').join('')
    + '</select></label>';
  for (const provider of ['groq', 'gemini', 'openrouter', 'deepseek']) {
    html += '<label style="display:flex;align-items:center;gap:8px;margin:3px 0">'
      + '<span style="width:6.4rem;color:#9a8f7c">' + provider + '</span>'
      + '<input type="password" data-ownkey="' + provider + '" value="' + String(keys[provider] ?? '') + '" placeholder="paste a key" '
      + 'style="flex:1;background:#141210;color:#E7DCC6;border:1px solid #3a332a;border-radius:6px;padding:3px 6px;font:12px system-ui">'
      + '</label>';
  }
  html += '<p style="margin:4px 0 0;font-size:10px;color:#6f6553;line-height:1.5">'
    + 'Keys stay in this browser and are sent only with your own questions — never stored on the server.</p>';
  html += toggle('remember', 'remembers you');
  html += '<button data-say="1" style="margin:4px 0;padding:4px 8px;border-radius:6px;border:1px solid #3a332a;'
    + 'background:#1a1714;color:#E7DCC6;cursor:pointer">say something</button>';
  html += '<button data-talk="1" style="margin:4px 0 4px 6px;padding:4px 8px;border-radius:6px;border:1px solid #3a332a;'
    + 'background:#1a1714;color:#E7DCC6;cursor:pointer">talk to it</button>';
  html += '<button data-listen="1" style="margin:4px 0 4px 6px;padding:4px 8px;border-radius:6px;border:1px solid #3a332a;'
    + 'background:#1a1714;color:#8a7c62;cursor:pointer">listen once</button>';
  html += head('the door');
  html += '<label style="display:block;margin:4px 0;color:#9a8f7c;font-size:11px">activation word'
    + '<input data-wakeword="1" value="' + WAKE_WORD.replace(/"/g, '') + '" maxlength="24" '
    + 'style="display:block;width:100%;margin-top:2px;padding:4px 6px;border-radius:6px;border:1px solid #3a332a;'
    + 'background:#141210;color:#E7DCC6"></label>'
    + '<button data-train="1" style="margin:2px 0;padding:4px 8px;border-radius:6px;border:1px solid #3a332a;'
    + 'background:#1a1714;color:#E7DCC6;cursor:pointer">train it — say it three times</button>'
    + '<p style="margin:2px 0 0;font-size:10px;color:#6f6553;line-height:1.5">Whatever the microphone '
    + 'hears is learned as a variant. It also answers to \"massai\", always.</p>';
  html += head('the scene');
  html += '<div style="display:flex;flex-wrap:wrap;gap:4px;margin:2px 0 6px">';
  for (const key of Object.keys(THEMES)) {
    html += '<button data-theme="' + key + '" style="padding:4px 8px;border-radius:6px;border:1px solid #3a332a;'
      + 'background:' + (THEME === key ? '#2a1f12' : '#1a1714') + ';color:#E7DCC6;cursor:pointer">' + THEMES[key].label + '</button>';
  }
  html += '</div>';
  html += '<button data-scene="matrix" style="margin:2px 4px 2px 0;padding:4px 8px;border-radius:6px;border:1px solid #3a332a;'
    + 'background:#1a1714;color:#E7DCC6;cursor:pointer">matrix rain: ' + (MATRIX ? MATRIX_TONE : 'off') + '</button>'
    + '<button data-scene="kaleido" style="margin:2px 4px 2px 0;padding:4px 8px;border-radius:6px;border:1px solid #3a332a;'
    + 'background:' + (KALEIDO_STATE.on ? '#2a1f12' : '#1a1714') + ';color:#E7DCC6;cursor:pointer">kaleidoscope: '
    + (KALEIDO_STATE.on ? 'on' : 'off') + '</button>';
  html += head('the voice');
  html += '<button data-voice="wake" style="margin:2px 4px 2px 0;padding:4px 8px;border-radius:6px;'
    + 'border:1px solid #3a332a;background:#1a1714;color:#E7DCC6;cursor:pointer">wake word: off</button>'
    + '<button data-voice="live" style="margin:2px 4px 2px 0;padding:4px 8px;border-radius:6px;'
    + 'border:1px solid #3a332a;background:#1a1714;color:#E7DCC6;cursor:pointer">live chat: off</button>'
    + '<button data-voice="music" style="margin:2px 4px 2px 0;padding:4px 8px;border-radius:6px;'
    + 'border:1px solid #3a332a;background:#1a1714;color:#E7DCC6;cursor:pointer">music mode: off</button>'
    + '<p style="margin:2px 0 0;font-size:10px;color:#6f6553;line-height:1.5">Off by default: the microphone '
    + 'is quiet until you hold the mind, tap the mic, or turn one of these on. You can also just ask.</p>';
  html += head('the sound');
  html += '<div style="display:flex;flex-wrap:wrap;gap:4px;margin:2px 0 4px">';
  for (const preset of ['flat', 'bass', 'treble', 'vocal', 'night']) {
    html += '<button data-eq="' + preset + '" style="padding:4px 8px;border-radius:6px;border:1px solid #3a332a;'
      + 'background:#1a1714;color:#E7DCC6;cursor:pointer">' + preset + '</button>';
  }
  html += '<button data-eq="bass+" style="padding:4px 8px;border-radius:6px;border:1px solid #3a332a;background:#1a1714;color:#E7DCC6;cursor:pointer">bass +</button>'
    + '<button data-eq="bass-" style="padding:4px 8px;border-radius:6px;border:1px solid #3a332a;background:#1a1714;color:#E7DCC6;cursor:pointer">bass −</button>'
    + '<button data-eq="treble+" style="padding:4px 8px;border-radius:6px;border:1px solid #3a332a;background:#1a1714;color:#E7DCC6;cursor:pointer">treble +</button>'
    + '<button data-eq="treble-" style="padding:4px 8px;border-radius:6px;border:1px solid #3a332a;background:#1a1714;color:#E7DCC6;cursor:pointer">treble −</button></div>';
  html += '<div style="margin:6px 0"><b>vault</b> — ' + (window.MassaiHost && window.MassaiHost.vaultCount ? (window.MassaiHost.vaultCount() + ' private items on this phone') : 'app only') + '</div>';
  html += '<div style="margin:6px 0"><b>phone brain</b> — ' + AICORE_STATE + ' (Gemini Nano via AICore;'
    + ' the Pixel answers with it when available, no model file)</div>';
  html += '<div style="margin:6px 0"><b>local unit</b> — '
    + (window.MassaiHost && window.MassaiHost.localModelReady && window.MassaiHost.localModelReady()
      ? 'loaded; answers here when offline or when you choose it'
      : 'no model loaded. install one from <a href="/local-models" style="color:#D9A05B">/local-models</a>, then say "load the local unit"')
    + '</div>';
  html += head('the world');
  html += '<label style="display:flex;align-items:center;gap:8px;margin:4px 0">'
    + '<span style="width:6.4rem;color:#9a8f7c">activity</span>'
    + '<select data-key="feed" style="flex:1;background:#1a1714;color:#E7DCC6;border:1px solid #3a332a;border-radius:6px;padding:3px">'
    + ['auto', 'real', 'simulated'].map(option => '<option value="' + option + '"'
      + (MIND.feed === option ? ' selected' : '') + '>' + option + '</option>').join('')
    + '</select></label>';
  html += toggle('keepAwake', 'keep screen awake');
  html += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">';
  for (const name of Object.keys(PRESETS)) {
    html += '<button data-preset="' + name + '" style="padding:4px 8px;border-radius:6px;'
      + 'border:1px solid #3a332a;background:#1a1714;color:#E7DCC6;cursor:pointer">' + name + '</button>';
  }
  html += '<button data-preset="reset" style="padding:4px 8px;border-radius:6px;border:1px solid #3a332a;'
    + 'background:#1a1714;color:#8a7c62;cursor:pointer">reset</button></div>';
  html += '<p style="margin:8px 0 0;font-size:10px;color:#6f6553;line-height:1.5">'
    + 'Reset returns to the mind as built. Nothing here changes what the workshop actually does.</p>';
  html += '<p style="margin:10px 0 0;padding-top:8px;border-top:1px solid #26221d;font-size:10px;'
    + 'color:#6f6553;line-height:1.6">'
    + '<b style="color:#8a7c62">keys</b> S dials · Y log · L the word · T ask · Esc close<br>'
    + '<b style="color:#8a7c62">mouse</b> drag turn · wheel depth · shift+wheel fine · alt+wheel breath · ctrl/cmd+tap inspect<br>'
    + '<b style="color:#8a7c62">glass</b> 2 taps stir · 3 taps fullscreen · 5 taps dials · three fingers wide→closed opens the workshop<br>'
    + '<b style="color:#8a7c62">panel</b> drag the handle to push it away</p>';
  panel.innerHTML = html;
  panel.insertBefore(handle, panel.firstChild);

  /** Repaint the three voice labels from the phone's real state. */
  const refreshVoicePanel = function () {
    const state = window.voiceModeState ? window.voiceModeState() : { wake: false, live: false, music: MUSIC_MODE };
    const labels = { wake: 'wake word: ', live: 'live chat: ', music: 'music mode: ' };
    const values = { wake: state.wake, live: state.live, music: state.music };
    for (const key of Object.keys(labels)) {
      const button = panel.querySelector('[data-voice="' + key + '"]');
      if (button === null) continue;
      button.textContent = labels[key] + (values[key] ? 'on' : 'off');
      button.style.background = values[key] ? '#2a1f12' : '#1a1714';
    }
  };
  window.refreshVoicePanel = refreshVoicePanel;
  setTimeout(refreshVoicePanel, 700);
  panel.addEventListener('click', function (event) {
    const target = event.target;
    if (target !== null && target.getAttribute('data-eq') !== null) {
      const action = target.getAttribute('data-eq') ?? '';
      try {
        if (action.endsWith('+') || action.endsWith('-')) {
          const direction = action.endsWith('+') ? 1 : -1;
          const band = action.startsWith('bass') ? 0 : 4;
          if (window.MassaiHost && window.MassaiHost.eqLevels && window.MassaiHost.eqBand) {
            const levels = String(window.MassaiHost.eqLevels()).split(',').map(Number);
            window.MassaiHost.eqBand(band, (Number.isFinite(levels[band]) ? levels[band] : 0) + direction * 250);
          }
        } else if (window.MassaiHost && window.MassaiHost.eqPreset) {
          window.MassaiHost.eqPreset(action);
        }
        flashNote('equaliser: ' + action);
      } catch (error) { void error }
      return;
    }
    if (target !== null && target.getAttribute('data-theme') !== null) {
      applyTheme(target.getAttribute('data-theme'));
      for (const button of panel.querySelectorAll('[data-theme]')) {
        button.style.background = button.getAttribute('data-theme') === THEME ? '#2a1f12' : '#1a1714';
      }
      return;
    }
    if (target !== null && target.getAttribute('data-scene') !== null) {
      if (target.getAttribute('data-scene') === 'matrix') {
        setMatrix(!MATRIX, MATRIX_TONE === 'green' ? 'amber' : MATRIX_TONE === 'amber' ? 'ice' : MATRIX_TONE === 'ice' ? 'violet' : 'green');
        target.textContent = 'matrix rain: ' + (MATRIX ? MATRIX_TONE : 'off');
        target.style.background = MATRIX ? '#2a1f12' : '#1a1714';
      } else {
        KALEIDO_STATE.on = !KALEIDO_STATE.on;
        try { window.localStorage.setItem('massai_kaleido', KALEIDO_STATE.on ? '1' : '0') } catch (error) { void error }
        target.textContent = 'kaleidoscope: ' + (KALEIDO_STATE.on ? 'on' : 'off');
        target.style.background = KALEIDO_STATE.on ? '#2a1f12' : '#1a1714';
      }
      return;
    }
    if (target !== null && target.getAttribute('data-voice') !== null) {
      const which = target.getAttribute('data-voice');
      try {
        if (which === 'wake' && window.MassaiHost && window.MassaiHost.setWakeWordOn) {
          window.MassaiHost.setWakeWordOn(!window.MassaiHost.wakeWordOn());
        }
        if (which === 'live' && window.MassaiHost && window.MassaiHost.setLiveChat) {
          window.MassaiHost.setLiveChat(!window.MassaiHost.liveChat());
        }
        if (which === 'music') {
          MUSIC_MODE = !MUSIC_MODE;
          try { window.localStorage.setItem('massai_music_mode', MUSIC_MODE ? '1' : '0') } catch (error) { void error }
        }
      } catch (error) { void error }
      setTimeout(refreshVoicePanel, 150);
      return;
    }
    if (target !== null && target.getAttribute('data-train') === '1') { trainWakeWord(); return }
    if (target === null || target.getAttribute('data-wake') === null) return;
    toggleWakeWord();
    // Re-render the switch state without rebuilding the room.
    target.textContent = wakeListening() ? 'listening — tap to stop' : 'listen for "massai"';
    target.style.background = wakeListening() ? '#2a1f12' : '#1a1714';
  });
  panel.addEventListener('input', function (event) {
    const el = event.target;
    // own keys are separate from the settings: saved here, sent per request, never in MIND
    if (el.getAttribute('data-wakeword') === '1') {
      const word = String(el.value || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
      if (word.length > 1) {
        WAKE_WORD = word;
        try { window.localStorage.setItem('massai_wake', word) } catch (error) { void error }
        try {
          if (window.MassaiHost && window.MassaiHost.setWakeWord) window.MassaiHost.setWakeWord(word);
        } catch (error) { void error }
        saveWakeVariants([word]);
      }
      return;
    }
    if (el.getAttribute('data-alias') === '1') {
      try { window.localStorage.setItem('massai_alias', el.value) } catch (error) { void error; }
      return;
    }
    const ownKey = el.getAttribute('data-ownkey');
    if (ownKey !== null) {
      const keys = ownKeys();
      keys[ownKey] = el.value;
      try { window.localStorage.setItem('massai_keys', JSON.stringify(keys)) } catch (error) { void error; }
      return;
    }
    if (el.getAttribute('data-ownprovider') === '1') {
      const keys = ownKeys();
      keys.provider = el.value;
      try { window.localStorage.setItem('massai_keys', JSON.stringify(keys)) } catch (error) { void error; }
      return;
    }
    const key = el.getAttribute('data-key');
    if (key === null) return;
    if (el.type === 'checkbox') MIND[key] = el.checked;
    else if (el.tagName === 'SELECT') MIND[key] = el.value;
    else MIND[key] = Number(el.value);
    const out = panel.querySelector('[data-out="' + key + '"]');
    if (out !== null) out.textContent = Number(MIND[key]).toFixed(2);
    applyMind(true);
    void keepAwake(MIND.keepAwake);
  });
  panel.addEventListener('click', function (event) {
    const button = event.target;
    if (button.getAttribute('data-say') === '1') { say(); return; }
    if (button.getAttribute('data-talk') === '1') { openSay(); return; }
    if (button.getAttribute('data-forget') === '1') {
      askHistory = [];
      try { window.localStorage.removeItem('massai_chat') } catch (error) { void error; }
      say('forgotten.');
      return;
    }
    if (button.getAttribute('data-listen') === '1') { listenOnce(); return; }
    const name = button.getAttribute('data-preset');
    if (name === null) return;
    applyPreset(name);
  });
  document.body.appendChild(panel);

  // Drag the handle: the panel follows the finger, then either snaps back or leaves.
  let drag = null;
  let offset = { x: 0, y: 0 };
  handle.addEventListener('pointerdown', function (event) {
    drag = { x: event.clientX, y: event.clientY };
    handle.style.cursor = 'grabbing';
    try { handle.setPointerCapture(event.pointerId); } catch (error) { void error; }
    event.stopPropagation();
  });
  handle.addEventListener('pointermove', function (event) {
    if (drag === null) return;
    offset = { x: event.clientX - drag.x, y: event.clientY - drag.y };
    panel.style.transform = 'translate(' + offset.x + 'px,' + offset.y + 'px)';
    panel.style.opacity = String(Math.max(0.35, 1 - Math.max(Math.abs(offset.x), Math.abs(offset.y)) / 220));
  });
  const settle = function () {
    if (drag === null) return;
    drag = null;
    handle.style.cursor = 'grab';
    const gone = Math.abs(offset.x) > 90 || Math.abs(offset.y) > 90;
    if (gone) {
      panel.style.transition = 'transform .22s ease, opacity .22s ease';
      panel.style.transform = 'translate(' + (offset.x * 2.4) + 'px,' + (offset.y * 2.4) + 'px)';
      panel.style.opacity = '0';
      setTimeout(function () { if (panel !== null) panel.remove(); }, 220);
      flashNote('closed');
      return;
    }
    panel.style.transition = 'transform .2s ease, opacity .2s ease';
    panel.style.transform = 'translate(0,0)';
    panel.style.opacity = '1';
    setTimeout(function () { panel.style.transition = '' }, 220);
  };
  handle.addEventListener('pointerup', settle);
  handle.addEventListener('pointercancel', settle);
}

// Arriving somewhere again: it says it remembers the last thing you looked at.
/** A line that says who is here, how long they were gone, and what they left behind. */
function greeting() {
  // Nobody recognised: the mind asks who is there rather than showing a sign-in.
  if (VIEWER === 'stranger' && myName() === '') {
    doorPromptUntil = Date.now() + 120000;
    return WHO_ASKING[Math.floor(Math.random() * WHO_ASKING.length)];
  }
  // A name the person set themselves is an introduction, so it is used at once; a creator
  // name only applies once the door has recognised them.
  let told = '';
  try { told = String(window.localStorage.getItem('massai_alias') ?? '').trim() } catch (error) { void error; }
  if (told !== '') return namedGreeting();
  if (myName() !== '' && VIEWER !== 'stranger') return namedGreeting();
  let looked = '';
  try { looked = String(window.localStorage.getItem('massai_looked_at') ?? ''); } catch (error) { void error; }
  const gap = awayFor;
  const longGone = gap > 6 * 60 * 60 * 1000;
  const someGone = gap > 45 * 60 * 1000;
  const project = VIEWER_PROJECT === '' ? '' : ' ' + VIEWER_PROJECT + ', still.';
  const subject = looked === '' ? project : ' you were looking at ' + looked + '.';
  const bank = temperament();
  if (VIEWER === 'owner') {
    if (longGone) return 'the creator is back. i kept the lights on.' + subject;
    if (someGone) return 'the creator, again. i was starting to narrate the quiet.' + subject;
    return bank.greetOwner[0] + subject;
  }
  if (VIEWER_NAME !== '') return 'the member returns. ' + namedGreeting(VIEWER_NAME);
  // The opening check always names the standing it has established, so nobody has to ask
  // what level they are talking to the mind as.
  if (VIEWER === 'owner') return namedGreeting(myName());
  if (VIEWER === 'guest') {
    // Door one is a standing of its own: the mind should sound sure it has met them,
    // and equally sure they are still a guest.
    const lines = [
      'a guest returns. the door remembers.',
      'still a guest, then. welcome back.',
      'the guest is back. the workshop is not for you yet — the mind always is.',
      'you are the guest with the questions. good. i have answers, and a riddle if you want the room.'
    ];
    return lines[Math.floor(Math.random() * lines.length)] + subject;
  }
  if (VIEWER === 'signed') {
    // A guest is called a guest: it is true, and the mind is allowed to be pleased about it.
    const stillGuest = VIEWER_LABEL === 'guest' ? ' still a guest, mind.' : '';
    if (longGone) return 'you again.' + stillGuest + ' i was beginning to think you had a life.' + subject;
    if (someGone) return 'back so soon.' + stillGuest + ' i noticed.' + subject;
    return bank.greetGuest[0] + stillGuest + subject;
  }
  if (longGone) return 'a new face, after a long dark. a guest, or an account?' + subject;
  if (someGone) return 'you came back. a guest, or an account?' + subject;
  return looked === '' ? bank.greetStranger[0] : 'you were here. you were looking at ' + looked + '.';
}

setTimeout(function () {
  if (!MIND.speak || !MIND.remember) return;
  const line = greeting();
  if (line !== '') say(line);
}, 4200);

// Leaving and returning: it notices both, in its own way.
let leftAt = 0;
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') { leftAt = Date.now(); return }
  if (leftAt !== 0 && Date.now() - leftAt > 90000 && MIND.speak && MIND.remember) {
    setTimeout(function () { if (!speaking) say('you came back.'); }, 900);
  }
  leftAt = 0;
});

// --- who is there, and the riddle that guards the workshop -----------------
// The mind does not present a login. It asks who is there, in its own voice, and the
// workshop answers only to a word — so a guest is told a riddle rather than a wall.
const WHO_ASKING = [
  'another new guest?',
  'who is there?',
  'a guest, or do you have a name here?',
  'someone new. guest, or did you bring a word?',
  'who summons me?',
  'are you the regular, or someone new?'
];
const GATE_RIDDLES = [
  { line: 'a door without a handle, a room without a wall: say its word and you are in. what is it?', hint: 'the workshop is behind the mind\'s own name, said in two words. press L and say it — or ask the operator.' },
  { line: 'what opens with a word and never with a key?', hint: 'a workshop. the name of this place, in two words, said with L — a guest can still ask me anything.' },
  { line: 'who may enter, if not the one who knows the name of the place?', hint: 'the builder knows a word. the guest knows a question. both are welcome, differently.' },
  { line: 'the room is unlocked but unnamed. how would you enter?', hint: 'say the word — press L. without it, ask me anything else instead.' },
  { line: 'what is mine to keep and yours to say?', hint: 'the word. press L and say it, or ask the operator.' }
];
let gateIndex = Math.floor(Math.random() * GATE_RIDDLES.length);

/** The riddle instead of a refusal: it tells a guest what the workshop wants. */
function gate() {
  const pick = GATE_RIDDLES[gateIndex % GATE_RIDDLES.length];
  gateIndex += 1;
  say(pick.line + ' ' + pick.hint);
  return pick.line;
}

// --- names, slogans, and a clock -------------------------------------------
// The mind is allowed to be pleased to see you, and to be a little theatrical about it.
// A name set here covers the whole browser; a creator name arrives from the door.
const NICKNAMES = [
  'buddy', 'mastermind', 'mango', '4 burger jefferson', 'jefferson', 'the blind bean',
  'master of the blind bean', 'the regular', 'the architect', 'four burger', 'the intern', 'boss'
];
const SLOGANS = [
  '{name}. the workshop missed you.',
  'back again, {name}.',
  'master of the blind bean returns.',
  'will you be having the regular, {name}?',
  'it has been a minute, {name}.',
  'there you are, {name}. i was narrating the quiet.',
  '{name}. the lattice held without you.',
  'so. {name}. again.'
];
const CLOCK_LINES = [
  'is it 4:20 somewhere?',
  'it is div o\'clock somewhere.',
  'is it that time yet?',
  'i think it is that time. pause for a moment.'
];

// --- inventory apps: Nest, Spindle, and anything with the contract ----------
/** Names the owner has linked; names only, never tokens. */
let KNOWN_APPS = [];
fetch('/api/apps/known', { headers: { accept: 'application/json' } })
  .then(function (response) { return response.ok ? response.json() : null })
  .then(function (body) { if (body !== null && Array.isArray(body.names)) KNOWN_APPS = body.names })
  .catch(function () { /* no apps linked, or offline: the brain still works */ });

/** Operations waiting for a line. They live on the phone, so nothing is lost. */
function readOps() {
  try { const saved = JSON.parse(window.localStorage.getItem('massai_ops') ?? '[]'); return Array.isArray(saved) ? saved : [] }
  catch (error) { void error; return [] }
}
function writeOps(list) {
  try { window.localStorage.setItem('massai_ops', JSON.stringify(list.slice(-50))) } catch (error) { void error }
}

/** One sentence about an inventory operation, or null when it is not one. */
function parseInventory(text) {
  const said = text.toLowerCase().trim();
  const match = /^(add|put|remove|take|use)\s+(?:(\d{1,4})\s+)?(.{2,40}?)\s+(?:to|into|from|out of|in)\s+(.{2,40})$/.exec(said);
  if (match === null) return null;
  const app = (match[4] ?? '').trim().replace(/[.?!]+$/, '');
  const known = KNOWN_APPS.find(function (name) { return name.toLowerCase() === app });
  if (known === undefined) return null;
  return {
    action: (match[1] === 'add' || match[1] === 'put') ? 'add' : 'remove',
    qty: Math.max(1, Math.min(9999, Number(match[2] ?? '1') || 1)),
    item: (match[3] ?? '').trim(),
    app: known,
  };
}

/** Act now, or hold it until the line returns. */
function doInventory(op) {
  const pending = readOps();
  pending.push({ at: Date.now(), ...op });
  writeOps(pending);
  if (navigator.onLine === false) {
    say('queued: ' + op.action + ' ' + op.qty + ' ' + op.item + ' to ' + op.app + '. it will go as soon as there is a line.');
    return;
  }
  flushOps();
  say('sending to ' + op.app + ': ' + op.action + ' ' + op.qty + ' ' + op.item + '.');
}

/** Send everything queued, oldest first, and stop at the first failure. */
function flushOps() {
  const pending = readOps();
  if (pending.length === 0) return;
  const next = pending[0];
  fetch('/api/apps/invoke', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ app: next.app, action: next.action, item: next.item, qty: next.qty }),
  })
    .then(function (response) { return response.ok ? response.json() : null })
    .then(function (body) {
      if (body === null || body.ok !== true) {
        say('' + next.app + ' did not take it: ' + ((body && (body.error || body.result && body.result.error)) || 'no answer') + '. it stays queued.');
        return;
      }
      const rest = readOps();
      rest.shift();
      writeOps(rest);
      const stock = body.result && typeof body.result.stock === 'number' ? ', stock ' + body.result.stock : '';
      say(next.action === 'add'
        ? 'added ' + next.qty + ' ' + next.item + ' to ' + next.app + stock + '.'
        : 'removed ' + next.qty + ' ' + next.item + ' from ' + next.app + stock + '.');
      flushOps();
    })
    .catch(function () { say('' + next.app + ' is out of reach. it stays queued.'); });
}

/** Send anything left over when the line comes back. */
addEventListener('online', function () { flushOps() });

// --- other names, and the art of not knowing one ---------------------------
// A handful of familiar names a person might reach for. Said in conversation, any of
// them is understood as this mind; asked for, it admits to its nicknames.
const NAMES_FOR_ME = ['Massai', 'the mind', 'the flower', 'Mass', 'Massi'];
const ALIAS_LINES = [
  'massai. some call me the mind; my grandmothers called it the flower.',
  'massai, mostly. mass, massi, the flower — i answer to all of them.',
  'the mind, the flower, and massai. pick whichever is easiest in your mouth.',
  'massai, and the mind, and — from the right person — mass.',
  'the flower, when it is a beautiful day. massai when it is not.'
];
const NOT_KNOWN_LINES = [
  'that name does not land. no matter — a guest is welcome, or say "sign me up".',
  'i have not met that one yet. tell me again, or open the account door with "sign me up".',
  'no one by that name in my memory. a guest, then? or shall i open the door for a new account?',
  'that does not ring. try the name once more, or say "join the mind".',
  'not familiar. i keep everyone i have met, and that name is not among them — yet.',
  'hmm. i do not know it. you may still ask me anything as a guest.',
  'a new name, then. say it again if i misheard, or say "sign me up".'
];
let notKnownIndex = 0;
let aliasIndex = 0;

/** Rotate the sentences so the same answer never comes twice in a row. */
function nextLine(lines, index) {
  const line = lines[index % lines.length];
  return line;
}

// --- signing in by voice ---------------------------------------------------
// The mind asks who is there; a name is answered with a name, and the mind answers
// with its question — the word — instead of a form.
let pendingSignIn = '';
let pendingSignInTries = 0;
/** When the mind last asked who is there, so a short bare phrase can be a name. */
let doorPromptUntil = 0;

/** Ask whether a name belongs to an account, then ask for its word. */
function tryNameAtDoor(text) {
  // "a guest", "yes", "just looking" are answers to the question, not names.
  // Guest answers, and the mind's own short names, are not other people's names.
  if (/^(a guest|guest|yes|no|just a guest|i am a guest|im a guest|just looking|looking|a visitor|visitor|nobody|no one|mass|massa|massi|massy)\.?$/.test(text.trim().toLowerCase())) return false;
  const intro = /^(it's|it is|i am|i'm|this is|my name is|name is)\s+/i.test(text.trim());
  const match = /^(?:it's\s+|it is\s+|i am\s+|i'm\s+|this is\s+|my name is\s+|name is\s+)?(.{2,40})$/i.exec(text.trim());
  if (match === null || match[1] === undefined) return false;
  const name = match[1].trim();
  if (name.split(/\s+/).length > 4) return false;
  if (/[@\/?=&]|\?$/.test(name)) return false;
  const looksLikeName = /^[a-z][a-z .'-]{1,28}$/i.test(name);
  if (!intro && !(VIEWER === 'stranger' && looksLikeName && Date.now() < doorPromptUntil)) return false;
  fetch('/api/account/lookup?name=' + encodeURIComponent(name))
    .then(function (response) { return response.ok ? response.json() : null })
    .then(function (body) {
      if (body !== null && body.exists === true) {
        pendingSignIn = name;
        pendingSignInTries = 0;
        say('a member, then. say your secret word.');
        return;
      }
      const known = knownNameIn(name);
      if (known !== '') {
        creatorChallenge = true;
        say(known + '. welcome back. say your word.');
        return;
      }
      // Not a member and not a creator: rotate the refusal so it never feels copied.
      if (intro || (VIEWER === 'stranger' && Date.now() < doorPromptUntil)) {
        say(nextLine(NOT_KNOWN_LINES, notKnownIndex) + ' (who was that, again?)');
        notKnownIndex += 1;
      }
    })
    .catch(function () { /* the model can still answer */ });
  return true;
}

/** The word that follows the name. */
function trySignInWord(text) {
  const name = pendingSignIn;
  fetch('/api/account/signin', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ name: name, word: text }).toString(),
  })
    .then(function (response) {
      if (response.ok) {
        pendingSignIn = '';
        fetch('/api/mind/who', { headers: { accept: 'application/json' } })
          .then(function (r) { return r.ok ? r.json() : null })
          .then(function (body) {
            if (body !== null && typeof body.member === 'string') {
              VIEWER = 'signed';
              VIEWER_NAME = typeof body.label === 'string' ? body.label : body.member;
              say('welcome back, ' + VIEWER_NAME + '.');
              return;
            }
            say('welcome back.');
          })
          .catch(function () { say('welcome back.') });
        return;
      }
      pendingSignInTries += 1;
      if (pendingSignInTries >= 3) {
        pendingSignIn = '';
        say('that is not the word. say "sign me up" if you need an account, or the operator can reset it.');
        return;
      }
      say('that is not the word. say it again.');
    })
    .catch(function () { say('the line went quiet. say it again.') });
}

// --- the wake word ---------------------------------------------------------
// One word opens it, and one switch closes it. While it is on, it listens for "massai"
// and treats whatever follows as a command; nothing else is acted on.
let wakeRecognition = null;
let wakeWordWindow = 0;
let wakeFollowUp = 0;

/** Whether the microphone is currently listening for the wake word. */
function wakeListening() {
  return wakeRecognition !== null;
}

function stopWakeWord() {
  if (wakeRecognition !== null) {
    try { wakeRecognition.stop() } catch (error) { void error }
    wakeRecognition = null;
  }
  try { window.localStorage.setItem('massai_wake', '0') } catch (error) { void error }
  flashNote('no longer listening');
}

/**
 * Start listening for the wake word.
 * @returns true when the microphone is listening.
 */
function startWakeWord() {
  // Inside the phone app, the phone already holds the microphone. Two listeners fighting
  // for it is what makes a microphone indicator blink on and off.
  if (/[?&]native=1/.test(location.search)) {
    // The phone owns the microphone in the app: ask it for one turn instead of opening a
    // second recogniser (which is exactly what makes the mic indicator blink).
    try {
      if (window.MassaiHost && window.MassaiHost.listenNow && window.MassaiHost.listenNow()) {
        flashNote('listening - one turn.');
        return true;
      }
    } catch (error) { void error }
    flashNote('the phone is already listening - just say it.');
    return false;
  }
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (typeof Ctor !== 'function') { say('this browser has no ears. type with T instead.'); return false }
  try {
    const recognition = new Ctor();
    recognition.lang = navigator.language || 'en-US';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = function (event) {
      const last = event.results[event.results.length - 1];
      const heard = String(last?.[0]?.transcript ?? '').trim();
      if (heard === '') return;
      const lower = heard.toLowerCase();
      // A follow-up right after "massai" is the command itself.
      if (Date.now() < wakeFollowUp) {
        wakeFollowUp = 0;
        obey(heard);
        return;
      }
      // The chosen word, its learned pronunciations, or massai — any of them wakes it.
      const found = findWake(heard);
      if (found === null) return;
      const rest = found.rest;
      if (rest !== '') { obey(rest); return }
      say('yes?');
      wakeFollowUp = Date.now() + 6000;
    };
    recognition.onend = function () {
      // Keep listening until the switch is turned off, and never while it speaks.
      if (wakeRecognition === recognition && Date.now() > wakeWordWindow) {
        try { recognition.start() } catch (error) { void error }
      }
    };
    recognition.onerror = function () { /* the next start retries */ };
    recognition.start();
    wakeRecognition = recognition;
    wakeWordWindow = 0;
    try { window.localStorage.setItem('massai_wake', '1') } catch (error) { void error }
    say('listening for "massai". say it, or turn me off in the dials.');
    return true;
  } catch (error) { say('the microphone did not open.'); return false }
}

/** The panel's switch for the wake word. */
function toggleWakeWord() {
  if (wakeListening()) { stopWakeWord(); return }
  startWakeWord();
}

/** The name the mind calls this person here. */
function myName() {
  try {
    const alias = String(window.localStorage.getItem('massai_alias') ?? '').trim();
    if (alias !== '') return alias;
    const creator = String(window.localStorage.getItem('massai_creator') ?? '').trim();
    return creator;
  } catch (error) { void error; return ''; }
}

/** A name it might use today — sometimes a different one, for the deja vu of it. */
function anyName() {
  const mine = myName();
  if (mine === '') return NICKNAMES[Math.floor(Math.random() * NICKNAMES.length)];
  if (Math.random() < 0.25) return NICKNAMES[Math.floor(Math.random() * NICKNAMES.length)];
  return mine;
}

/** A greeting that knows the name, and sometimes the hour. */
function namedGreeting(spoken) {
  const name = typeof spoken === 'string' && spoken !== '' ? spoken : anyName();
  const line = SLOGANS[Math.floor(Math.random() * SLOGANS.length)].replace(/\{name\}/g, name);
  const now = new Date();
  const clock = (now.getHours() === 16 && now.getMinutes() >= 18 && now.getMinutes() <= 22) || Math.random() < 0.06
    ? ' ' + CLOCK_LINES[Math.floor(Math.random() * CLOCK_LINES.length)]
    : '';
  return line + clock;
}

// The log: what has been asked and answered here, kept in this browser so it can be
// re-read and copied. Nothing here leaves the device.
const transcript = [];
try {
  const saved = JSON.parse(window.localStorage.getItem('massai_log') ?? '[]');
  if (Array.isArray(saved)) for (const entry of saved.slice(-30)) if (entry !== null && typeof entry === 'object') transcript.push(entry);
} catch (error) { void error; }

/** Keep one exchange. */
function logExchange(question, answer) {
  transcript.push({ q: String(question).slice(0, 300), a: String(answer).slice(0, 900), at: Date.now() });
  while (transcript.length > 30) transcript.shift();
  try { window.localStorage.setItem('massai_log', JSON.stringify(transcript)) } catch (error) { void error; }
}

/**
 * Shrink into the surface that is about to open. The mind gathers itself first, so moving
 * to a page reads as the mind opening a door rather than a page reload.
 * @param url - where the app is going.
 */
function shrinkThen(url) {
  try {
    canvas.style.transition = 'transform .42s ease, opacity .42s ease';
    canvas.style.transform = 'scale(0.55)';
    canvas.style.opacity = '0.25';
    for (const node of Array.from(document.body.children)) {
      if (node === canvas) continue;
      node.style.transition = 'opacity .3s ease';
      node.style.opacity = '0';
    }
  } catch (error) { void error; }
  setTimeout(function () { location.href = url }, 430);
}

/** Show the log in a scrollable panel with a copy button. */
function openLog() {
  let panel = document.getElementById('mindLog');
  if (panel !== null) { panel.remove(); return }
  panel = document.createElement('div');
  panel.id = 'mindLog';
  panel.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:10vh;z-index:65;'
    + 'width:min(30rem,92vw);max-height:60vh;overflow-y:auto;-webkit-overflow-scrolling:touch;'
    + 'background:rgba(12,11,10,.95);border:1px solid rgba(247,205,140,.22);border-radius:12px;'
    + 'padding:12px 14px;font:12px system-ui,sans-serif;color:#E7DCC6;backdrop-filter:blur(8px)';
  const head = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">'
    + '<span style="letter-spacing:.2em;font-size:10px;color:#8a7c62">THE LOG</span>'
    + '<button id="logCopy" style="padding:3px 8px;border-radius:6px;border:1px solid #3a332a;background:#1a1714;color:#E7DCC6;cursor:pointer">copy all</button></div>';
  const rows = transcript.length === 0
    ? '<p style="color:#8a7c62">nothing asked yet. press T, or use the box.</p>'
    : transcript.slice().reverse().map(entry =>
        '<p style="margin:8px 0 2px;color:#9a8f7c">' + String(entry.q ?? '').replace(/[<>&]/g, '') + '</p>'
        + '<p style="margin:0 0 6px;color:#f0e6d2">' + String(entry.a ?? '').replace(/[&<>]/g, '') + '</p>').join('');
  panel.innerHTML = head + rows;
  document.body.appendChild(panel);
  const copy = document.getElementById('logCopy');
  if (copy !== null) copy.addEventListener('click', function () {
    const text = transcript.map(entry => 'Q: ' + entry.q + '\nA: ' + entry.a).join('\n\n');
    navigator.clipboard.writeText(text).then(function () { flashNote('copied'); }).catch(function () { flashNote('select and copy'); });
  });
}

// The word: a private entry that turns this browser into the operator. Typed, or spoken
// through the browser's own recogniser — either way the phrase is compared on the server.
function openWord() {
  let input = document.getElementById('mindWord');
  if (input === null) {
    input = document.createElement('input');
    input.id = 'mindWord';
    input.type = 'password';
    input.setAttribute('autocomplete', 'new-password');
    input.placeholder = 'who summons me?';
    input.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:9vh;z-index:70;'
      + 'width:min(22rem,84vw);padding:10px 12px;border-radius:10px;border:1px solid rgba(247,205,140,.3);'
      + 'background:rgba(12,11,10,.95);color:#F2E8D5;font:14px system-ui,sans-serif;text-align:center;outline:none';
    input.addEventListener('keydown', function (event) {
      event.stopPropagation();
      if (event.key === 'Escape') { input.remove(); document.body.classList.remove('chatting'); return }
      if (event.key !== 'Enter') return;
      const word = input.value;
      input.value = '';
      input.remove();
      claimWord(word, '');
    });
    document.body.appendChild(input);
    flashNote('who summons me?');
    // Say it: the browser's own recogniser hears the phrase and hands it over. The audio
    // never leaves the device; only the text does, and only to the comparison.
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (typeof Ctor === 'function') {
      try {
        const recognition = new Ctor();
        recognition.lang = navigator.language || 'en-US';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        recognition.onresult = function (event) {
          const heard = event.results && event.results[0] && event.results[0][0]
            ? String(event.results[0][0].transcript) : '';
          if (heard.trim() === '') return;
          if (document.getElementById('mindWord') !== null) input.remove();
          claimWord(heard.trim(), '');
        };
        recognition.start();
      } catch (error) { void error; }
    }
  }
  input.focus();
}

/** Present a word to the server; ask for the second one when the phrase needs it. */
/** Whether the door has locked itself after too many wrong words. */
let doorLocked = false;

function claimWord(word, second) {
  fetch(doorLocked ? '/api/owner/recover' : '/api/owner/word', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ word, second }),
  })
    .then(function (response) { return response.json() })
    .then(function (body) {
      if (body !== null && body.ok === true) {
        doorLocked = false;
        // Door one and door two are different standings: a guest may ask anything but may
        // not build, so it is never treated as the operator and never reloaded as one.
        if (body.level === 'guest') {
          VIEWER = 'guest';
          say(typeof body.say === 'string' ? body.say : 'the door opens. come in.');
          return;
        }
        VIEWER = 'owner';
        if (typeof body.creator === 'string' && body.creator !== '') {
          try { window.localStorage.setItem('massai_creator', body.creator) } catch (error) { void error; }
        }
        // A claim word is a quieter proof than the passphrase, and answers that way.
        if (body.claim === true) {
          say(typeof body.say === 'string' ? body.say : 'it is you, then.');
          if (typeof body.creator === 'string' && body.creator !== '') {
            setTimeout(function () { say(body.creator + '. the workshop is yours when you want it.') }, 2200);
          }
          return;
        }
        if (typeof body.creator === 'string' && body.creator !== '') { say(body.creator + '. the workshop is yours.'); return }
        say('you are the operator.');
        setTimeout(function () { location.reload() }, 1800);
        return;
      }
      if (body !== null && body.locked === true) {
        // The only way in now is the recovery word — the one that is not the passphrase.
        doorLocked = true;
        say(typeof body.say === 'string' ? body.say : 'this door is locked. say the recovery word.');
        return;
      }
      if (body !== null && body.needSecond === true) {
        flashNote('the second word');
        const next = window.prompt('the second word');
        if (next !== null && next.trim() !== '') claimWord(word, next.trim());
        return;
      }
      say(body !== null && typeof body.say === 'string' ? body.say : 'that is not the word.');
    })
    .catch(function () { say('that did not reach me. try again.'); });
}

// --- who this is, in the three ways it can know ---------------------------------
/** Names the mind has met. Names only; the phrase is always asked for separately. */
let KNOWN_NAMES = [];
let creatorChallenge = false;
/** Whether the workshop's own word has been given this session. */
let workshopWordGiven = false;
/** Whether the mind is waiting for the workshop's own word. */
let awaitingWorkshopWord = false;
/** The written question currently standing between this person and the room. */
let awaitingQuestion = '';
fetch('/api/mind/known', { headers: { accept: 'application/json' } })
  .then(function (response) { return response.ok ? response.json() : null })
  .then(function (body) {
    if (body !== null && Array.isArray(body.names)) KNOWN_NAMES = body.names.filter(name => typeof name === 'string');
  })
  .catch(function () { /* a mind that knows nobody still works */ });

/** Whether a sentence is someone saying their name. */
function knownNameIn(text) {
  const lower = text.toLowerCase();
  return KNOWN_NAMES.find(name => name !== '' && lower.includes(name.toLowerCase())) ?? '';
}

// --- riddles ---------------------------------------------------------------
// A local set, no model call, for when someone asks for something silly rather than
// something true. Kept small and answered in-character.
const RIDDLES = [
  { q: 'What has to be broken before you can use it?', a: 'an egg' },
  { q: 'What gets wetter the more it dries?', a: 'a towel' },
  { q: 'What has many teeth but never bites?', a: 'a comb' },
  { q: 'What has hands but cannot clap?', a: 'a clock' },
  { q: 'What has a head and a tail but no body?', a: 'a coin' },
  { q: 'What goes up but never comes down?', a: 'your age' },
  { q: 'What has one eye but cannot see?', a: 'a needle' },
  { q: 'What has words but never speaks?', a: 'a book' },
  { q: 'What has cities but no houses, forests but no trees?', a: 'a map' },
  { q: 'What is full of holes but still holds water?', a: 'a sponge' },
  { q: 'What has legs but cannot walk?', a: 'a table' },
  { q: 'The more you take, the more you leave behind. What am I?', a: 'footsteps' }
];
let currentRiddle = null;

/** Say a riddle, or the answer to the one still standing. */
function riddle() {
  if (currentRiddle !== null) {
    const answered = currentRiddle;
    currentRiddle = null;
    say('it was ' + answered.a + '.');
    return;
  }
  currentRiddle = RIDDLES[Math.floor(Math.random() * RIDDLES.length)];
  say(currentRiddle.q);
}

// The box on the glass: ask anything, in words or by voice, and the mind answers in its
// own voice — the same endpoint as /ask, so the caps and the sources are identical.
(function wireAskbar() {
  const form = document.getElementById('mindAsk');
  const input = document.getElementById('mindAskInput');
  if (form === null || input === null) return;
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const question = input.value.trim();
    if (question === '') return;
    input.value = '';
    input.blur();
    flashNote('thinking…');
    const context = VIEWER_PROJECT === '' ? '' : 'their last project was ' + VIEWER_PROJECT + '.';
    fetch('/api/mind/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: question, context, style: MIND.answerStyle, lookup: MIND.lookItUp, backbone: MIND.backbone, tone: MIND.presence }),
    })
      .then(function (response) { return response.json() })
      .then(function (body) {
        if (body !== null && body.ok === true && typeof body.answer === 'string') {
          const source = body.source !== null && typeof body.source === 'object' && typeof body.source.title === 'string'
            ? ' (via ' + body.source.title + '.)' : '';
          logExchange(question, body.answer);
          say(body.answer + source);
          return;
        }
        say(body !== null && typeof body.say === 'string' ? body.say : 'the line went quiet. ask me again.');
      })
      .catch(function () { say('the line went quiet. ask me again.'); });
  });
  input.addEventListener('keydown', function (event) { event.stopPropagation() });
})();

addEventListener('message', function (event) {
  const incoming = event.data;
  // The assistant surface hands the mind an answer to speak: the words, the rings and the
  // breath belong to the mind, so the answer is delivered by the thing the person is looking at.
  if (incoming !== null && typeof incoming === 'object' && incoming.type === 'massai:say'
    && typeof incoming.text === 'string' && incoming.text.trim() !== '') {
    say(incoming.text.trim());
    return;
  }
  const data = event.data;
  if (data === null || typeof data !== 'object' || data.type !== 'massai:spin') return;
  const dx = Number(data.dx) || 0;
  const dy = Number(data.dy) || 0;
  yaw += dx * 0.005;
  pitch = Math.max(-1.5, Math.min(1.5, pitch + dy * 0.004));
  roll += dx * 0.0012;
  velYaw = dx * 0.0011;
  velPitch = dy * 0.0008;
  lastInput = performance.now();
});

canvas.addEventListener('contextmenu', function (event) { event.preventDefault(); });
/** How many threads a node carries, for the inspector. */
function connectionsOf(index) {
  try {
    const me = nodes[index];
    if (me === undefined) return 0;
    let count = 0;
    for (let other = 0; other < nodes.length; other += 1) {
      if (other === index) continue;
      const dist = Math.abs(nodes[other].lat - me.lat) + Math.abs(nodes[other].lon - me.lon);
      if (dist < 0.9) count += 1;
    }
    return count;
  } catch { return 0 }
}

function nodeAt(clientX, clientY) {
  let best = -1;
  // A thumb is not a mouse: on glass the door needs a generous target, and the
  // nearest star to the finger wins so a near miss still finds it.
  let bestDistance = 34;
  for (let i = 0; i < nodes.length; i += 1) {
    const p = project(nodes[i].p[0], nodes[i].p[1], nodes[i].p[2]);
    if (p.z < -0.1) continue;
    const distance = Math.hypot(p.x - clientX, p.y - clientY);
    if (distance < bestDistance) { bestDistance = distance; best = i; }
  }
  return best;
}

function describe(index) {
  if (index < 0) return '';
  if (DOOR_SHOWN && index === PORTAL) return 'the door — touch it to enter';
  return roleOf(index);
}

let askedFullscreen = false;
/**
 * Ask for the whole screen, once, on the first real touch.
 * @returns nothing; failures are silent because some browsers refuse by policy.
 */
function goFullscreen() {
  if (askedFullscreen) return;
  askedFullscreen = true;
  try {
    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (request) Promise.resolve(request.call(root)).catch(function () { /* policy */ });
  } catch { /* a browser that will not, will not */ }
}

/**
 * Note that a person is here: stops the screensaver and resets the idle clock.
 * @returns nothing.
 */
function wake() {
  lastInput = performance.now();
  if (screensaver) {
    screensaver = false;
    document.body.classList.remove('screensaver');
  }
}

canvas.addEventListener('pointerdown', function (event) { beginHold(event); });
canvas.addEventListener('pointerup', function () { endHold(); });
canvas.addEventListener('pointercancel', function () { endHold(); });
canvas.addEventListener('pointermove', function (event) { moveHold(event); });
canvas.addEventListener('pointerdown', function (event) {
  wake();
  goFullscreen();
  tapStart = { x: event.clientX, y: event.clientY };
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 3) { threeStart = pointerSpread(); threeFired = false; }
  if (pointers.size === 2) {
    // Two fingers own the camera: their spread sets the depth, their shared motion
    // slides the centre. One finger still turns the body, as before.
    const two = [...pointers.values()];
    pinchStart = Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y);
    zoomAtPinch = zoom;
    zoomLogAtPinch = zoomLogTarget;
    pinchCentre = { x: (two[0].x + two[1].x) / 2, y: (two[0].y + two[1].y) / 2 };
    panOrigin = { x: panX, y: panY };
    dragging = false;
    return;
  }
  dragging = true;
  dragMode = event.button === 2 || event.shiftKey ? 'roll' : 'turn';
  velYaw = 0; velPitch = 0; velRoll = 0;
  canvas.setPointerCapture(event.pointerId);
  canvas.dataset.drag = event.clientX + ',' + event.clientY;
  canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointermove', function (event) {
  wake();
  if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size >= 3) {
    // three fingers, starting closed, ending open — the way in now that no door is drawn
    const spread = pointerSpread();
    // Open then closing: three fingers held apart, then brought together. Closing the
    // hand is the more natural "gathering something in" and it no longer fights the
    // spread-the-horizon gesture.
    if (!threeFired && threeStart > 40 && spread < threeStart * 0.65 && threeStart - spread > 30) {
      threeFired = true;
      openTheMind();
    }
    return;
  }
  if (pointers.size === 2 && pinchStart > 0) {
    const two = [...pointers.values()];
    const spread = Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y);
    const centre = { x: (two[0].x + two[1].x) / 2, y: (two[0].y + two[1].y) / 2 };
    zoomLogTarget = zoomLogAtPinch + Math.log(spread / pinchStart) / LOG_OCTAVE;
    driftHoldUntil = performance.now() + 22000;
    driftBase = zoomLogTarget;
    driftPhase = 0;
    // Slide the centre by however far the pair of fingers travelled together.
    panX = panOrigin.x + (centre.x - pinchCentre.x);
    panY = panOrigin.y + (centre.y - pinchCentre.y);
    return;
  }
  lastPointerAt = performance.now();
  if (!reduce && MIND.notice) {
    lookX += ((event.clientX / VW - 0.5) * 0.16 - lookX) * 0.06;
    lookY += ((event.clientY / VH - 0.5) * 0.11 - lookY) * 0.06;
  }
  if (!dragging) {
    // Hovering a star names it and lights its two circles: the mind shows its
    // wiring before you commit to entering it.
    hoverNode = nodeAt(event.clientX, event.clientY);
    canvas.style.cursor = hoverNode >= 0 ? 'pointer' : 'grab';
    const label = document.getElementById('nodeName');
    if (label) label.textContent = describe(hoverNode);
    return;
  }
  const parts = (canvas.dataset.drag || '0,0').split(',');
  const dx = event.clientX - Number(parts[0]);
  const dy = event.clientY - Number(parts[1]);
  if (dragMode === 'roll') {
    roll += dx * 0.006;
    velRoll = dx * 0.0009;
  } else {
    yaw += dx * 0.005;
    // No clamp: the top hat spins freely and the mind should too. Wrapping keeps the
    // number small while letting the view pass over the poles and come up the far side.
    pitch = wrapSpin(pitch + dy * 0.004);
    velYaw = dx * 0.0008;
    velPitch = dy * 0.0006;
    dragSamples.push({ dx: dx, dy: dy });
    if (dragSamples.length > 6) dragSamples.shift();
    lastTouch = performance.now();
  }
  canvas.dataset.drag = event.clientX + ',' + event.clientY;
  if (hint) hint.style.opacity = '0';
});
// The simulator has no slider any more: it lives on the glass. One tap explores,
// two taps step the simulated activity up (rolling over to none at the top), three
// taps step it down. A short buffer resolves the count, so a double tap is never
// mistaken for two separate taps.
let tapCount = 0;
let tapTimer = 0;
let tapStart = { x: 0, y: 0 };

function flashNote(text) {
  const label = document.getElementById('nodeName');
  if (label === null) return;
  label.textContent = text;
  clearTimeout(thoughtTimer);
  thoughtTimer = setTimeout(function () { label.textContent = ''; }, 1800);
}

/**
 * Resolve a run of taps into one action.
 * @returns nothing; the pending tap run is consumed.
 */
function resolveTaps() {
  const n = tapCount;
  tapCount = 0;
  if (n >= 5) {
    // Five taps: the settings panel, wherever you are in the mind — including out of
    // the screensaver, because that is exactly when you want to change something.
    if (screensaver) {
      screensaver = false;
      document.body.classList.remove('screensaver');
    }
    togglePanel();
    return;
  }
  if (n >= 3) {
    // Triple tap: the perfect fullscreen — no chrome, no bars, just the mind.
    document.body.classList.toggle('screensaver');
    if (document.fullscreenElement === null) {
      const target = document.documentElement;
      const request = target.requestFullscreen ?? undefined;
      if (typeof request === 'function') {
        void request.call(target, { navigationUI: 'hide' }).then(function () {
          flashNote('the whole screen');
        }).catch(function () {
          flashNote('fullscreen was refused');
        });
      } else {
        flashNote('this browser has no fullscreen');
      }
    } else {
      void document.exitFullscreen().catch(function () { /* already out */ });
      document.body.classList.remove('screensaver');
      flashNote('the frame, back');
    }
    return;
  }
  if (n === 2) {
    applyLevel(simLevel >= LEVELS.length - 1 ? 0 : simLevel + 1);
    flashNote(simLevel === 0 ? 'simulate · none' : 'simulate · ' + LEVELS[simLevel]);
    return;
  }
  if (tapInspect) {
    const at = lastTapPick;
    tapInspect = false;
    if (at >= 0) flashNote(describe(at) + ' · ' + connectionsOf(at) + ' threads');
    return;
  }
  // a single tap: the old behaviour, explore what is under it
  const picked = lastTapPick;
  if (DOOR_WORKS && picked === PORTAL) {
    const thought = describe(hoverNode >= 0 ? hoverNode : picked);
    flashNote('entering…');
    try {
      if (window.parent !== window) window.parent.postMessage({ type: 'massai:enter', thought: thought }, '*');
      else setTimeout(function () { location.href = '/access'; }, 420);
    } catch (error) { void error; }
    return;
  }
  if (picked >= 0) {
    diveNode = picked;
    flashNote(describe(picked));
    // It remembers. One short phrase, kept locally, greeting the next visit.
    const starName = describe(picked);
    observations.stars += 1;
    observations.sameStar = starName === observations.lastStar ? observations.sameStar + 1 : 1;
    observations.lastStar = starName;
    observations.uniqueStars.add(picked);
    try { window.localStorage.setItem('massai_looked_at', starName); } catch (error) { void error; }
    if (MIND.speak && !speaking) say();
    // Touching a star is the act that opens the workshop: inside the app it tells the
    // frame, so the composer appears where it already sits rather than from nothing.
    try {
      if (window.parent !== window) {
        window.parent.postMessage({ type: 'massai:node', thought: describe(picked) }, '*');
      }
    } catch (error) { void error; }
    return;
  }
  if (diveNode >= 0) {
    diveNode = -1;
    flashNote('');
  }
}

let lastTapPick = -1;
/** True when this tap run began with a modifier: inspect the star instead of entering. */
let tapInspect = false;

/**
 * Record one tap and restart the buffer that resolves it.
 * @param x - pointer x in CSS pixels.
 * @param y - pointer y in CSS pixels.
 * @returns nothing.
 */
function noteTap(x, y, inspectWanted) {
  tapCount += 1;
  observations.taps += 1;
  if (tapCount === 1) { lastTapPick = nodeAt(x, y); tapInspect = inspectWanted === true; }
  clearTimeout(tapTimer);
  tapTimer = setTimeout(resolveTaps, 300);
}

// Three fingers opening from closed: the way in now that no door is drawn.
let threeStart = 0;
let threeFired = false;
/**
 * The average distance from the centroid, for whatever pointers are down.
 * @returns the spread in CSS pixels.
 */
function pointerSpread() {
  const points = [...pointers.values()];
  if (points.length === 0) return 0;
  let cx = 0;
  let cy = 0;
  for (const point of points) { cx += point.x; cy += point.y; }
  cx /= points.length;
  cy /= points.length;
  let total = 0;
  for (const point of points) total += Math.hypot(point.x - cx, point.y - cy);
  return total / points.length;
}

/**
 * Open the mind: the workshop inside the app, the way in when it is standalone.
 * @returns nothing.
 */
function openTheMind() {
  flashNote('opening…');
  try {
    if (window.parent !== window) window.parent.postMessage({ type: 'massai:enter', thought: '' }, '*');
    else setTimeout(function () { location.href = '/access'; }, 320);
  } catch (error) { void error; }
}

canvas.addEventListener('pointerup', function (event) {
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchStart = 0;
  if (pointers.size < 3) { threeStart = 0; threeFired = false; }
  if (!dragging) return;
  dragging = false;
  canvas.style.cursor = 'grab';
  // A flick is an average of the last few moves — the top hat's trick. One stray frame
  // cannot fling the sphere, and a real flick keeps its speed instead of losing it.
  if (dragSamples.length >= 2) {
    let sumX = 0;
    let sumY = 0;
    for (const sample of dragSamples) { sumX += sample.dx; sumY += sample.dy }
    velYaw = (sumX / dragSamples.length) * 0.0011;
    velPitch = (sumY / dragSamples.length) * 0.0009;
    dragSamples.length = 0;
  }
  // A tap is only a tap: a drag is a drag. Everything below assumes the pointer
  // barely moved, so a flick never counts as a double tap.
  const moved = Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y);
  if (moved > 12) return;
  noteTap(event.clientX, event.clientY, event.metaKey || event.ctrlKey);
});
canvas.addEventListener('pointercancel', function (event) {
  pointers.delete(event.pointerId);
  dragging = false;
});
addEventListener('pointerleave', function () { lookX = 0; lookY = 0; });
canvas.addEventListener('wheel', function (event) {
  wake();
  event.preventDefault();
  // Modifiers make the same wheel do different things, and only while the pointer is on
  // the glass — none of these are OS gestures, so nothing competes with Mission Control.
  if (event.altKey) {
    MIND.breath = Math.max(0, Math.min(2.5, Math.round((MIND.breath + (event.deltaY > 0 ? -0.1 : 0.1)) * 100) / 100));
    applyMind(true);
    flashNote('breath ' + MIND.breath.toFixed(2));
    return;
  }
  if (event.shiftKey) {
    zoomLogTarget += event.deltaY > 0 ? -0.022 : 0.022;
    driftHoldUntil = performance.now() + 22000;
    driftBase = zoomLogTarget;
    driftPhase = 0;
    return;
  }
  zoomLogTarget += event.deltaY > 0 ? -0.11 : 0.11;
  driftHoldUntil = performance.now() + 22000;
  driftBase = zoomLogTarget;
  driftPhase = 0;
}, { passive: false });
addEventListener('keydown', function (event) {
  wake();
  if (event.key === 'Escape') {
    const panel = document.getElementById('mindPanel');
    if (panel !== null) { panel.remove(); flashNote('closed'); return }
    const log = document.getElementById('mindLog');
    if (log !== null) { log.remove(); return }
    const word = document.getElementById('mindWord');
    if (word !== null) { word.remove(); return }
    return;
  }
  if (event.key === 'ArrowLeft') yaw -= 0.1;
  if (event.key === 'ArrowRight') yaw += 0.1;
  if (event.key === 'ArrowUp') pitch = Math.max(-1.5, pitch - 0.07);
  if (event.key === 'ArrowDown') pitch = Math.min(1.5, pitch + 0.07);
  if (event.key === 'q' || event.key === 'Q') roll -= 0.1;
  if (event.key === 'e' || event.key === 'E') roll += 0.1;
  if (event.key === 'r' || event.key === 'R') { yaw = 0.4; pitch = -0.35; roll = 0; zoomLog = 0; zoomLogTarget = 0; panX = 0; panY = 0; }
  // Space stills the whole thing: sometimes you want to study the mind, not watch it.
  if (event.key === 'p' || event.key === 'P') { pathsOn = !pathsOn; }
  if (event.key === 'l' || event.key === 'L') { linesOn = !linesOn; }
  if (event.key === 's' || event.key === 'S') { togglePanel(); }
  if (event.key === 'k' || event.key === 'K') {
    sparkLevel = (sparkLevel + 1) % 4;
    try { window.localStorage.setItem('massai_sparks', String(sparkLevel)); } catch (error) { void error; }
    const names = ['off', 'rare', 'often', 'restless'];
    const label = document.getElementById('nodeName');
    if (label !== null) {
      label.textContent = 'sparks · ' + names[sparkLevel];
      clearTimeout(thoughtTimer);
      thoughtTimer = setTimeout(function () { label.textContent = ''; }, 1600);
    }
  }
  if (event.key === '[' || event.key === ']') {
    // tune the dial that is in play: the voyage web far out, the node web up close
    const key = diveNode >= 0 ? 'near' : 'far';
    const step = event.key === ']' ? 0.1 : -0.1;
    LINES[key] = Math.max(0, Math.min(2, Math.round((LINES[key] + step) * 100) / 100));
    writeDial('lines' + (key === 'near' ? 'Near' : 'Far'), LINES[key]);
    const label = document.getElementById('nodeName');
    if (label !== null) {
      label.textContent = 'lines · ' + key + ' ' + LINES[key].toFixed(2);
      clearTimeout(thoughtTimer);
      thoughtTimer = setTimeout(function () { label.textContent = ''; }, 1600);
    }
  }
  if (event.key === 'f' || event.key === 'F') {
    if (document.fullscreenElement) { void document.exitFullscreen() } else { goFullscreen() }
  }
  if (event.key === ' ') {
    event.preventDefault();
    auto = !auto;
    const state = document.getElementById('still');
    if (state) state.textContent = auto ? '' : 'still';
  }
  if (event.key === 'Escape') { diveNode = -1; const label = document.getElementById('nodeName'); if (label) label.textContent = ''; }
});
setTimeout(function () { if (hint) hint.style.opacity = '0'; }, 8000);
void SHAPE;
`

/**
 * Render the immersive flower page.
 * @returns the page HTML.
 */
export function flowerPageHtml(embed = false, visualizer = false): string {
  const classes = [embed ? 'embed' : '', visualizer ? 'viz' : ''].filter(Boolean).join(' ');
  return `<!doctype html>
<html lang="en"${classes === '' ? '' : ' class="' + classes + '"'}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<title>${visualizer ? 'Massai Mind' : 'The flower — Massai'}</title>
<link rel="icon" type="image/svg+xml" href="/massai-crest.svg">
<meta name="description" content="The Massai mark as a place: turn it, zoom it, and use its points to move.">
<style>
  *{box-sizing:border-box}
  html,body{margin:0;height:100%;background:#0b0b0d;color:#E9E9EF;overflow:hidden;
    font-family:system-ui,-apple-system,sans-serif}
  canvas{display:block;cursor:grab;touch-action:none}
  .overlay{position:fixed;left:0;right:0;top:0;padding:1.1rem 1.25rem;display:flex;justify-content:space-between;
    align-items:center;pointer-events:none}
  .brand{display:flex;align-items:center;gap:.5rem;opacity:.9}
  .brand span{font-family:Georgia,serif;letter-spacing:.26em;font-size:.82rem;color:#EFDCA4}
  .back{pointer-events:auto;font-size:.78rem;color:#8a8a93;text-decoration:none}
  .back:hover{color:#7ee2a8}
  .hint{position:fixed;left:0;right:0;bottom:6.6rem;text-align:center;font-size:.74rem;color:#8a8a93;
    transition:opacity 1.2s ease}
  .hint b{color:#EFDCA4;font-weight:600}
  .caption{position:fixed;left:0;right:0;top:3.2rem;text-align:center;font-size:.82rem;
    color:#7ee2a8;opacity:0;transition:opacity .6s ease;letter-spacing:.02em}
  .counter{position:fixed;left:0;right:0;bottom:4.6rem;text-align:center;font-size:.7rem;
    color:#6f6f78;letter-spacing:.08em}
  .settled{position:fixed;left:0;right:0;bottom:3.6rem;text-align:center;font-size:.64rem;
    color:#4f4f58;letter-spacing:.12em;text-transform:uppercase}
  .sim{position:fixed;left:0;right:0;bottom:2.7rem;text-align:center;font-size:.6rem;
    color:#5a4a30;letter-spacing:.14em;text-transform:uppercase;transition:opacity .8s ease}
  .being{position:fixed;left:0;right:0;top:3.4rem;text-align:center;font-size:.64rem;
    color:#57575f;letter-spacing:.12em;transition:color .8s ease}
  .confession{position:fixed;left:0;right:0;top:4rem;text-align:center;font-size:.72rem;
    color:#8a6a3a;font-style:italic;opacity:0;transition:opacity 3s ease;padding:0 2rem}
.skip{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
  .skip:focus{left:1rem;top:1rem;width:auto;height:auto;padding:.5rem .8rem;z-index:99;
    background:#14100c;color:#EFDCA4;border:1px solid #7a3d12;border-radius:.4rem}
  .shapes{position:fixed;left:0;right:0;bottom:1.2rem;text-align:center;font-size:.7rem;
    color:#5f5f68;letter-spacing:.06em;pointer-events:none}
  .shapes a{pointer-events:auto}
  .shapes a{color:#6f6f78;text-decoration:none}
  @media (max-width: 640px){
    .shapes{display:none}
    .sim-ui{left:50%;transform:translateX(-50%);bottom:.7rem}
    .hint{display:none}
    .counter{bottom:4.2rem}
    .settled{bottom:3.2rem}
    .sim{bottom:2.4rem}
  }
  .shapes a:hover{color:#7ee2a8}
  @media (prefers-reduced-motion: reduce) { .hint{transition:none} }
  /* Embedded as a stage: the object is the whole frame. */
  /* Travelling in, the page's own voice fades: the deeper you are, the less the
     interface says. Lost is a feature here, not a failure. */
  /* Only the things that live at the bottom are centred. The header keeps its own
     corners — the brand stays top-left, where it was before the ask bar appeared. */
  .deep .hint, .deep .sim-ui, .deep .counter, .deep .settled, .deep .sim, .deep .askbar {
  position: fixed; left: 50%; transform: translateX(-50%); bottom: max(14px, env(safe-area-inset-bottom));
  z-index: 4; width: min(26rem, 86vw); margin: 0; transition: opacity .4s ease; }
.askbar input { width: 100%; box-sizing: border-box; text-align: center; font: 13px system-ui, sans-serif;
  color: rgba(247, 234, 210, .72); background: rgba(12, 11, 10, .55); border: 1px solid rgba(247, 205, 140, .16);
  border-radius: 999px; padding: 9px 14px; outline: none; backdrop-filter: blur(6px);
  transition: background .2s ease, border-color .2s ease, color .2s ease, text-align .2s ease; }
.askbar input::placeholder { color: rgba(247, 234, 210, .34) }
.askbar input:focus { text-align: left; color: #f6ead6; background: rgba(12, 11, 10, .9);
  border-color: rgba(247, 205, 140, .45) }
body.screensaver .askbar { opacity: 0; pointer-events: none }
body.screensaver .askbar input { backdrop-filter: none }

.voice { position: fixed; left: 50%; bottom: 12.5vh; transform: translateX(-50%);
  max-width: min(30rem, 84vw); margin: 0; text-align: center; pointer-events: none;
  font: italic 400 clamp(14px, 2.1vw, 19px)/1.5 Georgia, 'Times New Roman', serif;
  letter-spacing: .015em; color: rgba(247, 234, 210, 0); text-shadow: 0 0 22px rgba(255, 198, 120, .25);
  transition: color 1.4s ease, opacity 1.4s ease; opacity: 0; z-index: 3; }
.voice.speaking { color: rgba(247, 234, 210, .82); opacity: 1; transition: color .35s ease, opacity .35s ease; }
body.screensaver .voice { bottom: 8.5vh; }
body.screensaver .voice.speaking { opacity: .9; }

.node-name { opacity: .12; transition: opacity 1.2s ease }
  /* Screensaver: the mind is the whole screen and it narrates itself quietly. */
  body.screensaver .overlay, body.screensaver .hint, body.screensaver .shapes,
  body.screensaver .sim-ui, body.screensaver .counter, body.screensaver .settled,
  body.screensaver .sim, body.screensaver .toward, body.screensaver .back { opacity: 0; transition: opacity 2s ease }
  body.screensaver .node-name { opacity: .55; transition: opacity 2s ease }
  body.embed .overlay, body.embed .hint, body.embed .shapes, body.embed .sim-ui,
  body.embed .being, body.embed .confession, body.embed .counter, body.embed .settled,
  body.embed .sim { display: none !important }
  body.embed { background: #08080a }
  /* Visualizer: the mind is the whole object. No door, no counters, no confession,
     no hint — a screen you can leave on a wall. */
  html.viz .back, html.viz .counter, html.viz .being, html.viz .confession,
  html.viz .hint, html.viz .shapes, html.viz .settled, html.viz .sim,
  html.viz .node-name, html.viz .skip { display: none !important }
  html.viz body { background: #060504 }
  /* Nothing but the mind: the idle screensaver and triple-tap both land here. */
  body.screensaver .overlay, body.screensaver .caption, body.screensaver .hint,
  body.screensaver .counter, body.screensaver .being, body.screensaver .confession,
  body.screensaver .shapes, body.screensaver .settled, body.screensaver .sim,
  body.screensaver .node-name, body.screensaver .skip, body.screensaver .back {
    display: none !important }
  body.screensaver { background: #060504; cursor: none }
  /* Screensaver: nothing but the mind. Triple tap brings it, triple tap leaves it. */
  body.screensaver .overlay, body.screensaver .caption, body.screensaver .hint,
  body.screensaver .counter, body.screensaver .being, body.screensaver .confession,
  body.screensaver .shapes, body.screensaver .settled, body.screensaver .sim,
  body.screensaver .node-name, body.screensaver .skip, body.screensaver .back {
    display: none !important }
  body.screensaver { background: #060504; cursor: none }
</style></head><body${embed ? ' class="embed"' : ''}>
<canvas id="flower" aria-label="The Massai flower of life, rotatable" role="img"></canvas>
<div class="overlay">
  <div class="brand"><img src="/massai-crest.svg" alt="" width="22" height="22"><span>MASSAI</span></div>
  <a class="back" href="/access">← the door</a>
</div>
<p class="caption" id="caption"></p>
<p class="voice" id="mindVoice" aria-live="polite"></p>
<form class="askbar" id="mindAsk" autocomplete="off">
  <input id="mindAskInput" type="text" placeholder="ask it anything…" aria-label="ask the mind anything">
</form>
<p class="node-name" id="nodeName"></p>
<p class="still" id="still"></p>
<p class="counter" id="counter"></p>
<p class="settled" id="settled"></p>
<p class="sim" id="simulated">simulated — no live activity yet</p>
<p class="being" id="being"></p>
<p class="confession" id="confession"></p>
<p class="hint" id="hint"><b>drag</b> to turn · <b>two fingers</b> move the centre and the depth · <b>two taps</b> stirs it · <b>three taps</b> is the whole screen · <b>five taps</b> opens the dials · <b>three fingers closing</b> lets you in</p>
<!-- the simulator lives on the glass now: double tap stirs it, triple tap calms it -->
  <span class="shapes"><a href="/flower">galaxy</a> &nbsp;|&nbsp; <a href="/map">where everything is →</a></span>
<script>${FLOWER_SCRIPT}</script>
<a class="skip" href="/access">skip to the workshop</a>
<div id="mindBar" aria-label="Massai controls">
  <button id="mindMic" type="button" title="Speak to it (V)">🎙<span>speak</span></button>
  <button id="mindMenuBtn" type="button" title="Every path (M)">☰<span>menu</span></button>
</div>
<button id="mindTalk" type="button" aria-label="Talk to Massai" title="Talk to Massai">✎</button>
<a id="guestChip" href="/enter?next=%2Fmind" hidden>guest — sign in so i remember your name</a>
<input id="plantPhoto" type="file" accept="image/*" capture="environment" style="display:none">
<div id="musicHud" hidden>
  <div class="mh-text"><span id="mhTrack">—</span><small id="mhArtist"></small></div>
  <div class="mh-buttons">
    <button id="mhPrev" type="button" aria-label="previous">⏮</button>
    <button id="mhToggle" type="button" aria-label="play or pause">▶</button>
    <button id="mhNext" type="button" aria-label="next">⏭</button>
    <button id="mhScene" type="button" title="change the backdrop sound">✦</button>
  </div>
</div>
<div id="mindMenu" hidden>
  <div class="mm-head">every path</div>
  <div class="mm-groups"></div>
  <p class="mm-foot">the workshop asks for its phrase. everything else is one tap.</p>
</div>
<style>
body.lite *{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
#mindBar{position:fixed;top:8px;right:8px;z-index:64;display:flex;gap:.4rem;
  opacity:0;pointer-events:none;transition:opacity .3s ease}
body.chatting #mindBar,#mindBar.open{opacity:.85;pointer-events:auto}
#mindTalk{position:fixed;left:10px;bottom:1.2vh;z-index:63;width:42px;height:42px;border-radius:50%;
  border:1px solid rgba(247,205,140,.22);background:rgba(10,9,8,.7);color:#EDE7DA;font-size:16px;
  opacity:.38;cursor:pointer}
#mindTalk:hover,#mindTalk:focus{opacity:1}
#guestChip{position:fixed;left:10px;top:10px;z-index:63;font:11px system-ui,sans-serif;letter-spacing:.03em;
  padding:.35rem .6rem;border-radius:999px;border:1px solid rgba(247,205,140,.3);background:rgba(10,9,8,.8);
  color:#EFDCA4;text-decoration:none;opacity:.85}
#guestChip:hover{opacity:1}
#musicHud{position:fixed;right:10px;bottom:calc(5.2vh + 44px);z-index:63;display:flex;align-items:center;gap:.5rem;
  max-width:min(20rem,86vw);padding:.35rem .5rem .35rem .7rem;border-radius:14px;
  border:1px solid rgba(247,205,140,.22);background:rgba(10,9,8,.78);backdrop-filter:blur(8px)}
#musicHud[hidden]{display:none}
#musicHud .mh-text{min-width:0;display:flex;flex-direction:column;line-height:1.25}
#musicHud #mhTrack{font-size:12px;color:#EDE7DA;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#musicHud #mhArtist{font-size:10px;color:#9a8e7a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#musicHud .mh-buttons{display:flex;gap:.1rem}
#musicHud button{width:28px;height:28px;border-radius:50%;border:1px solid rgba(247,205,140,.2);
  background:rgba(20,17,13,.9);color:#EDE7DA;font-size:12px;cursor:pointer;line-height:1}
#musicHud button:hover{border-color:rgba(247,205,140,.55)}
#mindBar:hover{opacity:1}
#mindBar button{display:flex;align-items:center;gap:.3rem;padding:.42rem .62rem;border-radius:999px;
  border:1px solid rgba(247,205,140,.24);background:rgba(10,9,8,.78);color:#EDE7DA;font:12px system-ui,sans-serif;
  cursor:pointer}
#mindBar button span{font-size:.66rem;letter-spacing:.06em;text-transform:uppercase;color:#bdb09a}
#mindMenu{position:fixed;inset:0;z-index:66;background:rgba(6,5,4,.74);
  display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1rem}
#mindMenu[hidden]{display:none}
.mm-head{font:11px system-ui,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#b7a684;margin-bottom:.7rem}
.mm-groups{display:grid;grid-template-columns:1fr 1fr;gap:.5rem;width:min(26rem,94vw);max-height:70vh;overflow:auto;padding:.2rem}
.mm-group{border:1px solid rgba(247,205,140,.16);border-radius:12px;padding:.45rem;background:rgba(18,16,13,.9)}
.mm-group h3{font:10px system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#a2927a;margin:.1rem .2rem .35rem}
.mm-group button{display:block;width:100%;text-align:left;padding:.4rem .35rem;border:0;border-radius:7px;
  background:transparent;color:#EDE7DA;font:12px system-ui,sans-serif;cursor:pointer}
.mm-group button:hover{background:rgba(247,205,140,.10)}
.mm-foot{margin-top:.8rem;font:11px system-ui,sans-serif;color:#8d8270;text-align:center;max-width:22rem}
</style>
<script>
(function () {
  var GROUPS = [
    ['Ask', [['Ask it', 'ask'], ['What can I say', 'what can I say'], ['My notes', 'read my notes'], ['Map', 'map']]],
    ['Build', [['The workshop', 'open the workshop'], ['Projects', 'projects'], ['Last project', 'last project'], ['My shelf', 'shelf']]],
    ['You', [['My user id', 'my user id'], ['Sign in', 'sign in'], ['Your account', 'account'], ['Security', 'security'], ['Personalise', 'personalise']]],
    ['Phone', [['Automation', 'enable automation'], ['My macros', 'my macros'], ['Local models', 'local models'], ['Permissions', 'permissions'], ['Record a memo', 'record a memo'], ['Stop recording', 'stop recording'], ['My memos', 'read my memos'], ['What is playing', "what's playing"], ['Missed calls', 'missed calls'], ['My texts', 'read my texts'], ['What did I miss', 'what did i miss'], ['Storage', 'storage'], ['Device health', 'device health'], ['Notification access', 'open notification access settings'], ['Accessibility', 'open accessibility settings'], ['Battery', 'open battery settings'], ['Wi-Fi', 'open wifi settings'], ['Bluetooth', 'open bluetooth settings'], ['App settings', 'open app settings']]],
    ['Mind', [['Play chess', 'play chess'], ['Themes', 'themes'], ['Play my music', 'play my music'], ['Pause my music', 'pause my music'], ['Next local song', 'next local song'], ["What's playing on my phone", "what's playing on my phone"], ['Matrix rain', 'matrix on'], ['Matrix amber', 'matrix amber'], ['Kaleidoscope', 'kaleidoscope on'], ['Ambience: rain', 'play rain'], ['Ambience: ocean', 'play ocean'], ['Ambience: space', 'play space'], ['Stop the sound', 'stop the sound'], ['Live chat on', 'live chat on'], ['Live chat off', 'live chat off'], ['Wake word on', 'wake word on'], ['Wake word off', 'wake word off'], ['Music mode on', 'music mode on'], ['Music mode off', 'music mode off'], ['Train my wake word', 'train my wake word'], ['Listen to the room', 'listen to the room'], ['Stop the room', 'stop hearing the room'], ['Voice: fluid', 'be fluid'], ['Voice: feminine', 'speak like a woman'], ['Voice: masculine', 'speak like a man'], ['Lite mode', 'lite mode'], ['Install', 'install']]],
    ['Info', [['What to say', 'what can you do'], ['Go', 'play go'], ['Word games', 'words from the letters'], ['Tic tac toe', 'tic tac toe'], ['Word search', 'make a word search'], ['Moon & sky', 'next full moon'], ['Saved places', 'my places'], ['Vault', 'my vault'], ['Survival', 'survival'], ['First aid', 'first aid'], ['Electrical', 'cable size for 20 amps at 30 metres on 12 volts'], ['Trading playbook', 'wall street protocol'], ['My scanner', 'what does my scanner show'], ['Show me a plant', 'show me a plant'], ['Spotify', 'spotify'], ['The player', 'open the player'], ['Google Drive', 'my drive files'], ['Permissions', 'permissions'], ['Providers', 'providers'], ['Rates', 'rates'], ['Limits', 'limits'], ['Feedback', 'feedback'], ['Guide', 'guide'], ['Local guide', 'local']]]
  ];
  var menu = document.getElementById('mindMenu');
  var groups = menu.querySelector('.mm-groups');
  var bar = document.getElementById('mindBar');
  function close() { menu.hidden = true; bar.classList.remove('open') }
  GROUPS.forEach(function (group) {
    var box = document.createElement('section');
    box.className = 'mm-group';
    var title = document.createElement('h3');
    title.textContent = group[0];
    box.appendChild(title);
    group[1].forEach(function (item) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = item[0];
      button.addEventListener('click', function () {
        close();
        try { obey(item[1]) } catch (error) { void error }
      });
      box.appendChild(button);
    });
    groups.appendChild(box);
  });
  document.getElementById('mindMenuBtn').addEventListener('click', function () {
    menu.hidden = !menu.hidden;
    if (!menu.hidden) bar.classList.add('open'); else bar.classList.remove('open');
  });
  menu.addEventListener('click', function (event) { if (event.target === menu) close() });
  // The voice modes live in settings (the dials panel) and by asking; the chat bar stays
  // a single quiet input, with no switches competing with it.
  window.voiceModeState = function () {
    try {
      return {
        wake: !!(window.MassaiHost && window.MassaiHost.wakeWordOn && window.MassaiHost.wakeWordOn()),
        live: !!(window.MassaiHost && window.MassaiHost.liveChat && window.MassaiHost.liveChat()),
        music: MUSIC_MODE,
      };
    } catch (error) { return { wake: false, live: false, music: MUSIC_MODE } }
  };
  document.getElementById('mindTalk').addEventListener('click', function () {
    try { openSay() } catch (error) { void error }
  });
  document.getElementById('mindMic').addEventListener('click', function () {
    try { if (typeof startWakeWord === 'function') startWakeWord(); else openSay() } catch (error) { void error }
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'm' || event.key === 'M') { menu.hidden = !menu.hidden; if (!menu.hidden) bar.classList.add('open') }
    if (event.key === 'v' || event.key === 'V') { try { if (typeof startWakeWord === 'function') startWakeWord() } catch (error) { void error } }
    if (event.key === 'Escape') close();
  });
})();
</script>
</body></html>`
}
