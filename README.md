# BillSetu — GST bill desk for small shops (prep prototype)

**Live demo:** https://billsetu-vibecoding.vercel.app

Paste bill lines, get a clear theek/gadbad answer in seconds: GSTIN format +
checksum validation, CGST/SGST vs IGST split by state code, total
reconciliation against the printed bill total, duplicate invoice detection,
HSN summary, and a CSV export shaped for accountant / Tally workflows.

Built for the shopkeeper/accountant who reconciles bills by hand today:
mobile-first, big tap targets, Hindi-English labels, amounts in Indian
digit grouping. All sample data is synthetic and labelled as such.

## Prep disclosure
This is a concept-validation prototype prepared ahead of the AI Vibecoding
Hackathon 2027 (EDF, 21–24 Feb 2027). The event provides a fresh repository
and does not permit pre-built projects, so the competition entry will be
rebuilt fresh in the organiser-provided repository during the event window,
with AI coding tool use shown as required. This repo is not the submission.

No fake AI claims: the prep uses structured input + a deterministic GST rule
engine. Bill-photo OCR / LLM extraction is the in-window roadmap feature.

## Run
Static site, no dependencies: open `index.html`, or serve the folder with any
static server.

## Tests
```
node --test tests/engine.test.js
```
15 tests: GSTIN valid/checksum/state errors, CGST+SGST split, IGST,
odd-paise rounding, round-off, reconciliation tolerance, duplicate and
near-duplicate detection, line parsing, HSN summary, CSV quoting, INR format.

## Layout
- `engine.js` — pure GST logic (browser + Node), money in paise
- `app.js` — UI wiring, synthetic samples
- `index.html`, `styles.css` — mobile-first UI, no emoji icons
- `spec/` — SPEC.md, DESIGN.md, TASKS.md
