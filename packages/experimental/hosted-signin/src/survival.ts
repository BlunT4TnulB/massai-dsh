/**
 * Offline survival knowledge: water, fire, shelter, first aid, signals, weather.
 * Deliberately short steps, no assumptions, and it never claims to replace training.
 * This text ships inside the app's bundled page, so it works with no connection.
 */
export interface SurvivalTopic { readonly title: string; readonly steps: readonly string[] }

export const SURVIVAL: Record<string, SurvivalTopic> = {
  water: { title: 'Water', steps: [
    'Assume all surface water is contaminated. Boil for 1 full minute (3 minutes above 2000 m).',
    'No fire? Filter through cloth, then disinfect with 2 drops of unscented bleach per litre (4 drops if cloudy), wait 30 minutes.',
    'Do not drink sea water or urine. Ration effort, not water: in heat, rest during the day and travel at night.',
    'Collect rain on clean cloth. Dew: tie cloth around ankles, walk through grass at dawn, wring it out.',
  ] },
  fire: { title: 'Fire', steps: [
    'Site: dry, sheltered from wind, cleared to bare earth. Never in a tent.',
    'Tinder: dry grass, birch bark, lint. Kindling: pencil-thick twigs. Fuel: wrist-thick dry wood.',
    'Start small. Teepee the kindling. Feed from one side, keep a gap for air.',
    'No matches? Ferro rod, or a battery + steel wool, or flint. Wet wood: split it to the dry core.',
  ] },
  shelter: { title: 'Shelter', steps: [
    'Priority at night: stay dry and out of wind. Insulation under you matters more than above.',
    'Lean-to: ridge pole between two trees, branches layered bottom-up like shingles, thick enough to shed rain.',
    'Snow: dig a trench and roof it; mark the entrance. Never sleep directly on snow — use boughs or a pack.',
    'Small is warm. A shelter just big enough to lie in holds heat.',
  ] },
  firstAid: { title: 'First aid basics', steps: [
    'Call emergency services first if there is any signal. These steps are for the gap until help.',
    'Bleeding: press hard directly on the wound with cloth, 10+ minutes without peeking. Elevate if possible.',
    'Burns: cool running water 20 minutes. Do not use ice, butter or toothpaste. Cover loosely.',
    'CPR: 30 chest compressions (hard, fast, centre of chest) to 2 rescue breaths if trained, otherwise continuous compressions.',
    'Do not move someone with a suspected neck or back injury unless they are in danger.',
  ] },
  cold: { title: 'Cold and hypothermia', steps: [
    'Early signs: shivering, clumsy hands, confusion. Act before shivering stops.',
    'Get out of wind and wet. Replace wet clothing. Insulate from the ground.',
    'Warm the core first: armpits, neck, groin. Skin-to-skin with a warm person in a sleeping bag works.',
    'Warm drinks if conscious. Never rub limbs or give alcohol.',
  ] },
  heat: { title: 'Heat', steps: [
    'Heat exhaustion: heavy sweating, weakness, nausea. Move to shade, loosen clothing, sip water with a pinch of salt.',
    'Heat stroke: hot dry skin, confusion, collapse — a medical emergency. Cool aggressively with water and fanning while getting help.',
    'Never leave anyone in a parked vehicle.',
  ] },
  signals: { title: 'Signals and rescue', steps: [
    'Three of anything means distress: three whistle blasts, three fires, three flashes.',
    'Day: mirror flashes from a flat reflective surface. Night: fire in the open, kept fed.',
    'Stay put when lost unless you have a reason; searchers follow your last known point.',
    'Write large ground signals: V = need help, X = need medical help.',
  ] },
  food: { title: 'Food safety', steps: [
    'Cook meat thoroughly. Avoid mushrooms and unknown plants entirely — the cost of a mistake is death.',
    'Ration only if rescue is far; otherwise eat what you have before it spoils.',
    'Insects: avoid bright colours, hairy, or strong-smelling. Cook everything.',
  ] },
  navigation: { title: 'Navigation', steps: [
    'Sun rises east, sets west. North star at night (northern hemisphere).',
    'Water flows downhill — follow it to people. Power lines and fences lead somewhere.',
    'Mark your trail. Turn around often and look back so the return is familiar.',
  ] },
  storm: { title: 'Storms', steps: [
    'Lightning: get low, away from lone trees and ridges, feet together, crouch on something insulating.',
    'Flood: move to high ground immediately; never walk or drive through moving water.',
    'Earthquake: drop, cover, hold on. Stay away from windows.',
  ] },
};

export function survivalAnswer(text: string): string | undefined {
  const said = text.toLowerCase();
  const topic = /water|thirst|purif/.test(said) ? 'water'
    : /fire|flame|match|spark/.test(said) ? 'fire'
    : /shelter|sheltering|stay warm/.test(said) ? 'shelter'
    : /first aid|bleed|wound|burn|cpr|broken|sprain/.test(said) ? 'firstAid'
    : /cold|hypotherm|freeze|frost/.test(said) ? 'cold'
    : /heat|heatstroke|sunstroke/.test(said) ? 'heat'
    : /signal|rescue|lost|whistle|mirror/.test(said) ? 'signals'
    : /food|eat|poison|mushroom/.test(said) ? 'food'
    : /navigat|direction|compass|north/.test(said) ? 'navigation'
    : /storm|lightning|flood|earthquake|weather/.test(said) ? 'storm'
    : undefined;
  if (topic === undefined) return undefined;
  const entry = SURVIVAL[topic];
  if (entry === undefined) return undefined;
  return entry.title + '. ' + entry.steps.join(' ') + ' (This is not a substitute for real training.)';
}
