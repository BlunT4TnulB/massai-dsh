/**
 * The offline field manual. Short, conservative steps for the gap before help —
 * first aid and field medicine, water, fire, shelter, bushcraft, electrical basics,
 * and planning. It is a library, not a clinician: every medical entry says so.
 */
export interface KitTopic {
  readonly id: string
  readonly category: 'medical' | 'field' | 'craft' | 'power' | 'plan'
  readonly title: string
  readonly steps: readonly string[]
  readonly warning?: string
}
const MEDICAL_NOTE = 'This is first-aid guidance for the gap before help, not a diagnosis. Call emergency services as soon as you can.'

export const KIT: readonly KitTopic[] = [
  { id: 'cpr-adult', category: 'medical', title: 'CPR — adult', warning: MEDICAL_NOTE, steps: [
    'Check the scene is safe, then check response: shout and tap the shoulders.',
    'No response? Shout for help, call emergency services, and get an AED if there is one.',
    'Tilt the head back, lift the chin, look for normal breathing for up to 10 seconds. Gasping is not normal breathing.',
    'Start compressions: heel of one hand on the centre of the chest, other hand on top, arms straight. Push hard and fast — 5 to 6 cm deep, 100 to 120 per minute.',
    '30 compressions, then 2 rescue breaths if trained and willing. If not, keep doing continuous compressions.',
    'Swap with someone every 2 minutes. Do not stop until help arrives, the person breathes normally, or you are exhausted.',
  ] },
  { id: 'cpr-child', category: 'medical', title: 'CPR — child and infant', warning: MEDICAL_NOTE, steps: [
    'Child (1 year to puberty): 5 initial rescue breaths, then 30 compressions (one or two hands) to 2 breaths.',
    'Infant (under 1): 5 initial rescue breaths, then 30 compressions with two fingers on the centre of the chest to 2 gentle breaths.',
    'Compress about one third of the chest depth. Keep going until help or recovery.',
  ] },
  { id: 'bleeding', category: 'medical', title: 'Severe bleeding', warning: MEDICAL_NOTE, steps: [
    'Press hard directly on the wound with the cleanest cloth you have. Do not peek for 10 full minutes.',
    'Add layers on top rather than removing soaked cloth. Elevate the limb if you can.',
    'If bleeding still soaks through, use a tourniquet 5–7 cm above the wound (not on a joint) and note the time. Do not loosen it.',
    'Watch for shock: pale, cold, clammy, fast weak pulse, confusion. Lay them flat, keep them warm, do not give food or drink.',
  ] },
  { id: 'choking', category: 'medical', title: 'Choking', warning: MEDICAL_NOTE, steps: [
    'Ask "are you choking?" If they can cough or speak, encourage coughing.',
    'Can’t breathe, speak or cough? Give 5 sharp back blows between the shoulder blades.',
    'Then 5 abdominal thrusts (Heimlich): stand behind, fist just above the navel, pull sharply inward and up. Repeat 5 and 5.',
    'Infant: 5 back blows face-down along the forearm, then 5 chest thrusts with two fingers. Never abdominal thrusts on an infant.',
    'If they become unresponsive, lower them to the floor and start CPR.',
  ] },
  { id: 'burns', category: 'medical', title: 'Burns', warning: MEDICAL_NOTE, steps: [
    'Cool under running water for 20 minutes. Cool the burn, not the person — keep them warm.',
    'Remove rings and loose clothing near the burn, but nothing stuck to it.',
    'Cover loosely with cling film or a clean non-fluffy cloth. Do not use ice, butter, toothpaste or creams.',
    'Do not burst blisters. Seek help for burns larger than the person’s palm, on face/hands/joints, or any electrical/chemical burn.',
  ] },
  { id: 'breaks', category: 'medical', title: 'Fractures, sprains and splints', warning: MEDICAL_NOTE, steps: [
    'Do not move a suspected neck or back injury unless they are in danger.',
    'Splint a limb in the position found: pad it, support above and below the break, check fingers/toes for warmth and colour after.',
    'Sprain: rest, ice 15 minutes at a time, compression, elevation.',
    'Open fracture: cover with a clean dressing, do not push bone back in, get help fast.',
  ] },
  { id: 'anaphylaxis', category: 'medical', title: 'Allergic reaction and anaphylaxis', warning: MEDICAL_NOTE, steps: [
    'Signs of anaphylaxis: swelling of face/throat, trouble breathing, widespread hives, collapse.',
    'Use their adrenaline auto-injector if they have one (outer thigh, hold for the time on the label).',
    'Call emergency services immediately. A second dose can be given after 5–15 minutes if no improvement and a second device exists.',
    'Lay them flat with legs raised if breathing is okay; sit up if breathing is hard. Do not leave them alone.',
  ] },
  { id: 'stroke', category: 'medical', title: 'Stroke — FAST', warning: MEDICAL_NOTE, steps: [
    'Face: is one side drooping? Arms: can they raise both? Speech: is it slurred or strange? Time: note when it started.',
    'Call emergency services immediately. Do not give food, drink or aspirin.',
    'Keep them comfortable and calm, note the time of first symptom — treatment depends on it.',
  ] },
  { id: 'heart', category: 'medical', title: 'Suspected heart attack', warning: MEDICAL_NOTE, steps: [
    'Chest pain or pressure, radiating to arm/jaw, sweating, nausea, breathlessness.',
    'Call emergency services. Sit them down, keep them calm.',
    'If they are not allergic or bleeding and conscious, an adult aspirin (300 mg chewed, or 160–325 mg) is standard first aid advice — but only if emergency services guide you.',
    'If they collapse and stop breathing normally, start CPR and use an AED.',
  ] },
  { id: 'shock', category: 'medical', title: 'Shock', warning: MEDICAL_NOTE, steps: [
    'Pale, cold, clammy skin, fast weak pulse, thirst, confusion, rapid breathing.',
    'Lay them flat, raise the legs if no injury, keep them warm with blankets.',
    'Do not give food or drink. Reassure them, keep talking.',
    'Treat the cause: stop bleeding, cool burns, splint breaks.',
  ] },
  { id: 'poison', category: 'medical', title: 'Poisoning', warning: MEDICAL_NOTE, steps: [
    'Call your local poison control or emergency services; have the container or plant with you.',
    'Do not make them vomit unless a professional tells you to. Vomiting an acid or solvent does more harm.',
    'If the skin is contaminated, remove clothing and rinse for 15 minutes. Eyes: rinse for 15–20 minutes.',
    'If they are unresponsive but breathing, place them on their side.',
  ] },
  { id: 'drowning', category: 'medical', title: 'Drowning rescue', warning: MEDICAL_NOTE, steps: [
    'Reach, throw, do not go: use a pole, rope or float. Only swim out if trained and equipped. Never become a second victim.',
    'Once out: check breathing. Give 5 initial rescue breaths, then start CPR (30:2).',
    'If they vomit, turn the head to the side. Keep them warm — drowning victims chill fast.',
    'Anyone who has been submerged needs medical review even if they seem fine (delayed lung injury).',
  ] },
  { id: 'medication', category: 'medical', title: 'Medication basics — what not to do', warning: MEDICAL_NOTE, steps: [
    'Dose is per label, per person. Never guess a child’s dose from an adult’s — use the label or a pharmacist.',
    'Antibiotics are not painkillers and not for viruses; finish a prescribed course but never start yourself on leftover ones.',
    'Check allergies before anything. Check the expiry date. Store away from heat; most tablets do not want a hot glovebox.',
    'Painkillers: paracetamol/acetaminophen is hard on the liver in overdose; NSAIDs (ibuprofen) are risky with stomach ulcers, kidney disease or bleeding.',
    'Antihistamines help mild allergy but do not replace adrenaline for breathing trouble.',
    'No medication is a substitute for proper training; this list is for knowledge only.',
  ] },
  { id: 'first-aid-kit', category: 'medical', title: 'A sensible first-aid kit', steps: [
    'Gloves, gauze, compressed dressings, tape, a tourniquet, scissors, tweezers.',
    'Antiseptic (povidone-iodine or chlorhexidine), saline sachets, blister plasters, triangular bandages.',
    'A thermal blanket, small torch, whistle, painkillers, antihistamines, personal medication, CPR mask.',
  ] },
  { id: 'water', category: 'field', title: 'Water', steps: [
    'Assume surface water is contaminated. Boil one full minute (three minutes above 2000 m).',
    'No fire? Filter through cloth then 2 drops of unscented household bleach per litre (4 if cloudy); wait 30 minutes. A proper filter is better.',
    'Never drink sea water or urine. In heat, rest during the day, travel at night. Ration effort, not water.',
    'Store at home or cabin: 4 litres per person per day, minimum three days — prefer two weeks. Rotate.',
    'Rain: collect on clean cloth. Dew: cloth around ankles, walk at dawn, wring it out.',
  ] },
  { id: 'fire', category: 'field', title: 'Fire and warmth', steps: [
    'Site: dry, sheltered, cleared to bare earth. Never inside a tent or enclosed space.',
    'Tinder (dry grass, birch bark, lint) → pencil-thick twigs → wrist-thick dry wood. Feed from one side, keep a gap for air.',
    'No matches: ferro rod, flint, battery and steel wool. Wet wood: split it to the dry core.',
    'Warmth beats fire: dry layers, insulation under you, hat, and shelter from wind.',
  ] },
  { id: 'shelter', category: 'field', title: 'Shelter', steps: [
    'Stay dry and out of wind. Insulate under you (boughs, pack, leaves) more than above.',
    'Lean-to: ridge pole between two trees, branches layered bottom-up like shingles, thick enough to shed rain.',
    'Snow: dig a trench and roof it; mark the entrance. Never lie directly on snow.',
    'Small is warm. Keep the opening away from the wind.',
  ] },
  { id: 'trapping', category: 'craft', title: 'Trapping and hunting — safety and law', steps: [
    'Know your local law first: traps and hunting are regulated, and illegal sets are a crime.',
    'Snares are for survival, never near paths or homes. Check often to avoid suffering or catching pets.',
    'Prefer nets and simple fish traps in survival situations; a snare is a last resort.',
    'Deadfall traps are dangerous work; never build one where a person could step.',
    'Never eat an animal you found dead. Cook meat to 74 °C. Wash hands after handling anything wild.',
  ] },
  { id: 'cooking', category: 'craft', title: 'Cooking and preserving', steps: [
    'Cook meat to 74 °C (poultry 74 °C throughout, whole cuts 63 °C with rest). Fish flakes when done.',
    'Boil grains and legumes. Wash produce if you can; peel what you cannot wash.',
    'Preserve by drying, salting, smoking or smoking + drying. Keep the smoke low and the air moving; cold smoke is not a substitute for curing.',
    'Never can low-acid food without a proper pressure canner. Botulism is invisible and odourless.',
    'Cold: keep food below 4 °C; frozen below -18 °C. When in doubt, throw it out.',
  ] },
  { id: 'electrical', category: 'power', title: 'Electrical basics — 12V and mains', warning: 'Mains electricity kills. If you are not trained, isolate and get an electrician.', steps: [
    'Mains AC: isolate at the breaker, lock it off, prove dead with a tester before touching. Never assume a switch is the only feed.',
    'Water and mains power together are a rescue emergency: switch off at the main, do not touch anyone still touching the source.',
    'Wire colours vary by country (US/UK/EU differ). Learn the ones where you are before touching anything.',
    'Fuses protect the cable, not the device — match the fuse to the cable size, never upsize to stop blowing.',
    '12V systems (vehicles, solar): fuse every positive at the battery. Size cable for current and length; a long thin cable is a fire risk.',
    'Batteries: LiFePO4/AGM need their own charger and low-voltage cutoff. Never short terminals, never charge below freezing, vent lead-acid.',
    'Solar sizing: daily watt-hours ÷ sun hours = panel watts, then add 30% losses. Inverter must exceed the largest load’s surge.',
    'Earthing exists to save lives: do not remove or bypass it. Test outlets with a socket tester where available.',
  ] },
  { id: 'plants', category: 'craft', title: 'Plants — the safe rules', warning: 'Misidentification can kill. This is not an edible-plant guide.', steps: [
    'Never eat a wild plant you cannot identify with certainty. Some deadly plants look like edible ones (hemlock vs wild carrot, death cap vs field mushroom).',
    'Avoid all mushrooms in a survival scenario unless you are an expert. The risk is not worth the calories.',
    'Photo identification by Massai is a convenience, not proof. It can be wrong.',
    'Universal testing was never reliable; do not rely on it. If you must forage, stick to unmistakable staples of your own region that you already know.',
  ] },
  { id: 'sanitation', category: 'field', title: 'Sanitation and hygiene', steps: [
    'Wash hands with soap and water for 20 seconds, or an alcohol rub. This prevents more deaths than any gadget.',
    'Latrine: at least 30 m from water, downhill. Cover waste.',
    'Keep drinking water containers clean and covered; never dip a dirty cup into stored water.',
    'Waste: bury organic waste, pack out what does not rot. In a group, agree rules early.',
  ] },
  { id: 'signals', category: 'field', title: 'Signals and rescue', steps: [
    'Three of anything means distress: three whistles, three fires, three flashes.',
    'Day: mirror flashes. Night: fire in the open. Ground signals: V = need help, X = medical help.',
    'Stay put when lost unless you have a reason; searchers follow your last known point.',
    'Leave notes with your name, route and time in a visible place before moving.',
  ] },
  { id: 'navigation', category: 'field', title: 'Navigation', steps: [
    'Sun rises east, sets west; north star at night (northern hemisphere). Shadow-stick method works anywhere.',
    'Water flows downhill — follow it toward people. Power lines, fences and tracks lead somewhere.',
    'Mark your trail and look back often so the return is familiar.',
    'Tell someone where you are going and when you will be back. This single habit saves the most lives.',
  ] },
  { id: 'longevity', category: 'plan', title: 'Longevity and resilience plan', steps: [
    'Sleep 7–9 hours; it is the cheapest medicine there is.',
    'Move daily: 150 minutes a week of moderate activity plus strength twice a week.',
    'Eat mostly plants, enough protein, and cook your own food where you can.',
    'Keep people close: loneliness harms health as much as smoking does.',
    'Get checkups, know your blood pressure, keep vaccinations current.',
    'Have a 72-hour plan: water, food, medication, documents, cash, power bank, and a place to meet if separated.',
    'Practice it once a year — a plan nobody has tried is not a plan.',
  ] },
  { id: 'emergency-plan', category: 'plan', title: 'Emergency plan (household)', steps: [
    'Write names, phone numbers, meeting places and the location of water/gas/electrical shutoffs on paper — paper survives dead batteries.',
    'Agree an out-of-area contact everyone will call.',
    'Store: water (4 L/person/day), food you actually eat, medication, torch, radio, batteries, first aid, documents, cash.',
    'Keep the kit in one dry place and check it twice a year.',
  ] },
]
