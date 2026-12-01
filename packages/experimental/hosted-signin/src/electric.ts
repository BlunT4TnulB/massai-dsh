/**
 * Electrical basics for the field: Ohm's law, copper resistance per gauge, voltage drop,
 * and the question that actually gets asked — "what cable for this load at this distance?"
 * Numbers are copper at 20 °C; installation rules vary by jurisdiction, so it says so.
 */
export interface Wire { readonly name: string; readonly mm2: number; readonly ampacity: number }
export const WIRES: readonly Wire[] = [
  { name: '30 AWG', mm2: 0.0509, ampacity: 0.5 },
  { name: '28 AWG', mm2: 0.0810, ampacity: 0.8 },
  { name: '26 AWG', mm2: 0.1281, ampacity: 1.3 },
  { name: '24 AWG', mm2: 0.2047, ampacity: 2.1 },
  { name: '22 AWG', mm2: 0.3243, ampacity: 3.3 },
  { name: '20 AWG', mm2: 0.5180, ampacity: 5.0 },
  { name: '18 AWG', mm2: 0.8230, ampacity: 8.0 },
  { name: '16 AWG', mm2: 1.309, ampacity: 11.0 },
  { name: '14 AWG', mm2: 2.081, ampacity: 15.0 },
  { name: '12 AWG', mm2: 3.309, ampacity: 20.0 },
  { name: '10 AWG', mm2: 5.261, ampacity: 30.0 },
  { name: '8 AWG', mm2: 8.367, ampacity: 40.0 },
  { name: '6 AWG', mm2: 13.30, ampacity: 55.0 },
  { name: '4 AWG', mm2: 21.15, ampacity: 70.0 },
  { name: '2 AWG', mm2: 33.62, ampacity: 95.0 },
  { name: '1/0 AWG', mm2: 53.49, ampacity: 125.0 },
  { name: '2/0 AWG', mm2: 67.43, ampacity: 145.0 },
  { name: '3/0 AWG', mm2: 85.01, ampacity: 165.0 },
  { name: '4/0 AWG', mm2: 107.2, ampacity: 195.0 },
  { name: '0.5 mm²', mm2: 0.5, ampacity: 3.0 },
  { name: '0.75 mm²', mm2: 0.75, ampacity: 6.0 },
  { name: '1.0 mm²', mm2: 1.0, ampacity: 10.0 },
  { name: '1.5 mm²', mm2: 1.5, ampacity: 14.0 },
  { name: '2.5 mm²', mm2: 2.5, ampacity: 18.0 },
  { name: '4 mm²', mm2: 4.0, ampacity: 25.0 },
  { name: '6 mm²', mm2: 6.0, ampacity: 32.0 },
  { name: '10 mm²', mm2: 10.0, ampacity: 45.0 },
  { name: '16 mm²', mm2: 16.0, ampacity: 60.0 },
  { name: '25 mm²', mm2: 25.0, ampacity: 80.0 },
  { name: '35 mm²', mm2: 35.0, ampacity: 100.0 },
  { name: '50 mm²', mm2: 50.0, ampacity: 125.0 },
  { name: '70 mm²', mm2: 70.0, ampacity: 160.0 },
  { name: '95 mm²', mm2: 95.0, ampacity: 200.0 },
  { name: '120 mm²', mm2: 120.0, ampacity: 240.0 },
]
/** Copper resistivity in Ω·mm²/m at 20 °C. */
export const COPPER_RHO = 0.017241
/** Aluminium resistivity in Ω·mm²/m at 20 °C — about 1.64× copper. */
export const ALUMINIUM_RHO = 0.028264

/** Aluminium ampacity per gauge (NEC-style 75 °C approximations); empty means not usual. */
export const ALUMINIUM_AMPACITY: Record<string, number> = {
  '12 AWG': 15, '10 AWG': 25, '8 AWG': 35, '6 AWG': 40, '4 AWG': 55, '2 AWG': 75,
  '1/0 AWG': 100, '2/0 AWG': 115, '3/0 AWG': 130, '4/0 AWG': 150,
  '4 mm²': 22, '6 mm²': 28, '10 mm²': 38, '16 mm²': 50, '25 mm²': 65, '35 mm²': 82,
  '50 mm²': 100, '70 mm²': 125, '95 mm²': 150, '120 mm²': 175,
}

/** Ohm's law, both metals, stated once. */
export const METAL_NOTE = 'Copper: 0.01724 Ω·mm²/m. Aluminium: 0.02826 Ω·mm²/m — about 1.64× the '
  + 'resistance, so a longer or larger aluminium run is needed for the same drop, and its ampacity is lower '
  + 'for the same size. Aluminium needs connectors rated for it, antioxidant paste and the correct torque; '
  + 'never terminate it under a copper-only lug.'

export function ampacityOf(wire: Wire, material: 'copper' | 'aluminium'): number {
  if (material === 'copper') return wire.ampacity
  return ALUMINIUM_AMPACITY[wire.name] ?? Math.round(wire.ampacity * 0.8)
}

/** Ohm's law and power, as one line. */
export const OHMS = 'V = I × R · P = V × I · R = V / I · I = V / R. '
  + 'In a d.c. or single-phase two-wire run, voltage drop = 2 × I × L × R per metre; three-phase uses √3 × I × L × R. '

/** Compute voltage drop for a named wire; returns volts and percent. */
export function voltageDrop(wire: Wire, amps: number, metres: number, volts: number, material: 'copper' | 'aluminium' = 'copper'): { drop: number; percent: number } {
  const ohmsPerMetre = (material === 'aluminium' ? ALUMINIUM_RHO : COPPER_RHO) / wire.mm2
  const drop = 2 * amps * metres * ohmsPerMetre
  return { drop, percent: volts > 0 ? (drop / volts) * 100 : 0 }
}

/** Smallest sensible wire for a load at a distance, for ≤3% drop (12–24 V) or ≤5% (mains). */
export function cableSize(amps: number, metres: number, volts: number): { wire: Wire; drop: number; percent: number; requiredMm2: number } | undefined {
  const allowed = volts <= 48 ? 0.03 : 0.05
  const requiredMm2 = (2 * amps * metres * COPPER_RHO) / Math.max(0.1, volts * allowed)
  const sorted = [...WIRES].sort((a, b) => a.mm2 - b.mm2)
  const ampacity = sorted.find(wire => wire.ampacity >= amps) ?? sorted[sorted.length - 1]
  const byDrop = sorted.find(wire => wire.mm2 >= requiredMm2) ?? sorted[sorted.length - 1]
  if (ampacity === undefined || byDrop === undefined) return undefined
  const chosen = byDrop.mm2 > ampacity.mm2 ? byDrop : ampacity
  const drop = voltageDrop(chosen, amps, metres, volts)
  return { wire: chosen, drop: drop.drop, percent: drop.percent, requiredMm2 }
}
