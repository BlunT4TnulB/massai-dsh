/**
 * Home, vehicle and build reference: shut-offs, warning lights, common OBD2 codes,
 * framing basics and the subwoofer box arithmetic. Plain answers for offline use.
 */
export interface ObdCode { readonly code: string; readonly meaning: string; readonly advice: string }
export const OBD_CODES: readonly ObdCode[] = [
  { code: 'P0300', meaning: 'random or multiple cylinder misfire', advice: 'stop driving hard; check plugs, coils, vacuum leaks, fuel pressure. flashing check-engine means stop.' },
  { code: 'P0301-P0308', meaning: 'misfire on a specific cylinder', advice: 'swap the coil and plug with a neighbour cylinder to see if the code follows; check injector.' },
  { code: 'P0171 / P0174', meaning: 'bank 1 or 2 too lean', advice: 'look for a vacuum leak, dirty MAF, weak fuel pump, clogged filter before replacing parts.' },
  { code: 'P0420', meaning: 'catalyst efficiency below threshold', advice: 'often the downstream O2 sensor or an exhaust leak; confirm before replacing the catalytic converter.' },
  { code: 'P0128', meaning: 'coolant temperature below thermostat regulating range', advice: 'usually a stuck-open thermostat; cheap part, easy fix.' },
  { code: 'P0442 / P0455', meaning: 'evaporative emissions small/large leak', advice: 'start with the fuel cap, then hoses and purge valve. large leak is often the cap left loose.' },
  { code: 'P0113', meaning: 'intake air temperature sensor circuit high', advice: 'check the sensor connector and wiring; common after a rough air-box job.' },
  { code: 'P0101', meaning: 'mass air flow range/performance', advice: 'clean the MAF with MAF cleaner only, check for air leaks after the sensor.' },
  { code: 'P0335', meaning: 'crankshaft position sensor circuit', advice: 'no-start or stalling; check sensor and reluctor ring, often a tow.' },
  { code: 'P0700', meaning: 'transmission control system fault', advice: 'the transmission module has a code of its own; read it before replacing anything.' },
  { code: 'P0507', meaning: 'idle speed higher than expected', advice: 'vacuum leak or dirty throttle body; clean and relearn idle.' },
  { code: 'U0100', meaning: 'lost communication with engine control module', advice: 'battery, grounds, CAN wiring. check voltage and fuses before modules.' },
  { code: 'B1318', meaning: 'battery voltage low', advice: 'charge and load-test the battery, check alternator and terminals.' },
  { code: 'C0035', meaning: 'left front wheel speed sensor', advice: 'ABS light; check sensor and tone ring, often debris or a broken wire.' },
]
export const WARNING_LIGHTS: ReadonlyArray<[string, string]> = [
  ['red oil can', 'oil pressure — stop safely and switch off, check level; do not drive'],
  ['red thermometer', 'overheating — stop, let cool, do not open the cap hot'],
  ['red battery', 'charging system — belt, alternator, battery; short distance only'],
  ['red brake (!)', 'brake system or handbrake — check handbrake first, then fluid'],
  ['amber check engine', 'engine fault stored; steady is read soon, flashing means stop'],
  ['amber ABS', 'ABS disabled; normal braking remains but skid risk'],
  ['amber tire (!)', 'tire pressure — check all four cold, including spare'],
  ['amber traction', 'traction control off or fault; reduce speed in wet'],
  ['blue thermometer', 'engine cold — normal, no action'],
]
export const UTILITIES: ReadonlyArray<[string, string]> = [
  ['water main', 'usually where the pipe enters the house near the meter or front wall; turn clockwise to close, then open taps to drain'],
  ['gas meter', 'the valve is on the pipe beside the meter; quarter-turn to cross the pipe. if you smell gas: no switches, no phones, leave, call from outside'],
  ['electrical panel', 'find the main breaker at the top of the panel; switch off individual circuits first, then the main. never touch a wet panel'],
  ['sewer backwater valve', 'often in the basement floor; keep the cap accessible and the flap clean'],
  ['hot water tank', 'cold inlet valve on top; close it and the gas/electric supply before draining'],
]
