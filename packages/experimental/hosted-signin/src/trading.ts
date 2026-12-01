/**
 * The trading playbook, learned from the Wall Street Protocol workbook.
 * Education, not advice: it states the rules, and it never promises an outcome.
 */
export interface TradingSection { readonly title: string; readonly points: readonly string[] }

export const TRADING: readonly TradingSection[] = [
  { title: 'The four patterns', points: [
    'Base pattern — "Winston before a hike": sideways movement in shallow water. Volume dries up, then spikes near the end as frustrated holders sell. The longer the base, the bigger the potential move.',
    'Climbing pattern — "Winston climbing": a breakout above the resistance zone. Requirements: price above it, 10 and 20 SMA up, 50 SMA rising, volume at least about twice the average week, and Mansfield relative strength improving or positive.',
    'Tired pattern — "top consolidation": sideways movement at the top of the climb. Heavy volume, choppy trading, the 50 MA flattens. This is where the workbook sells.',
    'Downhill pattern — "all downhill from here": a breakdown below the support zone on higher volume, then a weak-volume recovery. Usually faster than the climb.',
  ] },
  { title: 'When to buy', points: [
    'Sector breakout: start of the climbing pattern, or on a subsequent breakout.',
    'Look at the whole sector, not one stock; the sector should be bullish and breaking out.',
    'Entry: as price exceeds previous highs, or breaks clearly above resistance.',
    'Volume should expand significantly on the breakout — 2× or more; high volume confirms strength.',
    '50-day moving average: price crossing above it upward. Use RSI as confirmation, not as the signal.',
    'Avoid random entries in the middle of a trend; wait for clear setups with volume confirmation.',
  ] },
  { title: 'What to buy and the perfect entry', points: [
    'Market trend up, sector bullish, stock with the least overhead resistance.',
    'Review a 2-year chart for overhead resistance and calculate realistic upside to it.',
    'Longer bases make stronger breakouts.',
    'Inverse head and shoulders bottom with a high-volume breakout is often a strong setup.',
    'Red flags: heavy overhead resistance, many holders at higher prices, limited upside, recent high-volume trading above.',
    'Assess risk/reward: example $11–12 against $14–15 resistance is about 20% upside — ask whether that is enough and whether better setups exist.',
  ] },
  { title: 'Orders and entries', points: [
    'Buy stop order: sits slightly above the previous high (example: previous high $103.50, order $104) so it triggers only on a meaningful breakout.',
    'Use good-till-cancelled (GTC) rather than day orders, so the plan survives the close.',
    'Stop-limit order: a stop price with a maximum price, guarding against a gap that fills far above your stop. Set the limit 25–50 cents above the stop.',
    'Plan orders in advance (Sunday for the coming week); less screen-watching, less stress.',
  ] },
  { title: 'Position sizing', points: [
    'Strong uptrend: up to 20–25% of the trading portfolio per position.',
    'Difficult market, or getting started: 5–10% per position — 5% is reasonable at the start.',
    'Smaller positions manage emotion better; consistency beats size.',
    'Portfolio risk per trade: aim for 1–2% of the portfolio. Example: $100,000 portfolio × 1% = $1,000 maximum risk; a $10,000 position with a 6% stop risks $600 = 0.6%.',
    'In corrections, bear markets, choppy or unclear conditions, reduce size and avoid trading; September is called out as a difficult month.',
  ] },
  { title: 'Stops', points: [
    'Set the stop immediately on entry.',
    'Initial placement: just below the prior reaction low; if none, 4–6% below the breakout; never below a round number (e.g. $8.87 rather than $9.00).',
    'Standard stop 4–6%, maximum 8%.',
    'Always sell if price drops below the 150-day moving average.',
    'Trailing: move the stop below recent lows only when price makes new highs or clear higher lows form; do not move it up before a new high.',
    'Trend-line method: connect at least 3 clear low points, trail under the trend line, adjust weekly rather than daily. Some split the position: first half tighter, second half below major support.',
  ] },
  { title: 'Selling and profit taking', points: [
    'Sell into the tired pattern, or on a break below the trend line or the 150 MA.',
    'Improve the setup by drawing a trend line across at least 3 clear points; once there are 3, raise the stop to just below it for half the position.',
    'Do not fight the market trend; follow momentum rather than betting on a bottom.',
  ] },
  { title: 'The don’ts', points: [
    'Never buy against a bearish market trend; do not buy a strong stock in a declining sector.',
    'Do not try to guess market bottoms because a stock looks cheap after a collapse — wait for a breakout.',
    'Do not buy below the 50-day moving average, or when it is declining.',
    'Avoid strong overhead resistance.',
    'Do not chase: avoid buying 8+ days after the breakout.',
    'Pass on breakouts without volume confirmation; look for at least double normal volume (4–6× is ideal).',
  ] },
]

export const TRADING_NOTE = 'This is the workbook’s method written down for study. Markets can lose money; nothing here is financial advice or a promise of returns.'

export function tradingAnswer(text: string): string | undefined {
  const said = text.toLowerCase()
  const section = /four patterns|patterns/.test(said) ? 'The four patterns'
    : /base|winston before/.test(said) ? 'The four patterns'
    : /climb|breakout above/.test(said) ? 'Climbing pattern — exit the base on a breakout above resistance with 10/20 SMA up, 50 SMA rising, double volume and Mansfield RS improving. It is faster than the base.'
    : /tired|top consolidation/.test(said) ? 'Tired pattern — sideways at the top, heavy volume, choppy trading, 50 MA flattening. The workbook sells here.'
    : /downhill|breakdown/.test(said) ? 'Downhill pattern — a breakdown below support on higher volume, then a weak recovery. Usually faster than the climb.'
    : /when to buy|entry|breakout/.test(said) ? 'When to buy'
    : /position siz|risk/.test(said) ? 'Position sizing'
    : /stop|trailing/.test(said) ? 'Stops'
    : /sell|profit/.test(said) ? 'Selling and profit taking'
    : /don.t|avoid/.test(said) ? 'The don’ts'
    : /order|gtc|stop.limit/.test(said) ? 'Orders and entries'
    : undefined
  if (section === undefined) return undefined
  const entry = TRADING.find(item => item.title === section)
  if (entry === undefined) {
    const climbing = 'Climbing pattern — a breakout above resistance with 10 and 20 SMA up, 50 SMA rising, volume about twice the weekly average, and Mansfield RS improving.'
    return climbing
  }
  return entry.title + '. ' + entry.points.join(' ') + ' ' + TRADING_NOTE
}
