# Connecting Scanner-Tool to Massai

The scanner writes JSON snapshots (`scanner_scan_latest.json`, `watchlist_scan_latest.json`,
`mangos_honey_scan_latest.json`) and sends email. Massai reads a copy pushed over HTTPS, so the
snapshots never need committing to a repo and the runner keeps its files.

## 1. Massai side

- `SCAN_PUSH_SECRET` is set on the Massai service (Render env). Its value is in
  `/workspaces/dashboard/.secrets.local` (also on the operator's machine).
- `POST https://massai-itu.ca/api/stocks/push?kind=scanner` with the snapshot JSON as the body and
  header `x-scanner-secret: <value>`. Kinds: `scanner`, `watchlist`, `mangos_honey`.
- `GET https://massai-itu.ca/api/stocks/latest` is owner-only; `/stocks` renders the latest scans.
- In the app: "what does my scanner show".

## 2. Scanner-Tool side

Add a final step to each daily workflow (morning, afternoon, manual), after the scans have written their
snapshots, and add the repository secret `MASSAI_SCAN_SECRET` with the same value as `SCAN_PUSH_SECRET`:

```yaml
      - name: Push snapshots to Massai
        if: always()
        env:
          MASSAI_SCAN_SECRET: ${{ secrets.MASSAI_SCAN_SECRET }}
        run: |
          set -u
          for f in scanner_scan_latest.json watchlist_scan_latest.json mangos_honey_scan_latest.json; do
            [ -f "$f" ] || continue
            kind="${f%%_scan_latest.json}"
            curl -sS --fail -X POST "https://massai-itu.ca/api/stocks/push?kind=${kind}" \
              -H "content-type: application/json" \
              -H "x-scanner-secret: ${MASSAI_SCAN_SECRET}" \
              --data-binary @"$f" || true
          done
```

`if: always()` matters: a partial pipeline should still deliver what it produced. Failures are `|| true`
so a scanner run never dies because Massai was asleep.

## 3. What Massai answers

- "what does my scanner show" → the newest snapshot, spoken from its `daily_email_body` / `followup_lines`.
- `/stocks` → the last eight snapshots as readable text.
- Trading education (the Wall Street Protocol workbook) lives at `/trading` and by voice: "the four
  patterns", "when to buy", "position sizing", "stops", "the don'ts" — study material, not advice.
