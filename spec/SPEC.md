# BillSetu — SPEC (prep prototype, disclosed)

## Context and disclosure
Concept-validation prototype for the AI Vibecoding Hackathon 2027 (EDF,
21–24 Feb 2027). The event provides a fresh repository and does not permit
pre-built projects, so this prototype exists only to validate the concept,
the GST rule engine, and the user experience. The competition entry will be
rebuilt fresh in the organiser-provided repository during the event window,
with AI coding tool use shown as the event requires. Nothing here is
submitted to the event.

## Problem
Small Indian shops and their accountants reconcile paper/WhatsApp bills by
hand: GSTIN typos, wrong CGST/SGST vs IGST split, rounding mismatches, and
the same invoice entered twice all surface only at filing time, when fixing
them costs money and time.

## User
Shopkeeper or part-time accountant, phone-first, comfortable with Hindi-English
mix, not with accounting jargon. Needs a clear "theek hai / gadbad hai"
(all good / something is off) answer per bill, in seconds.

## Prep scope (this prototype)
- Structured bill entry: paste lines as `Item, HSN, Qty, Rate, GST%`
  (comma or pipe separated), or load labelled synthetic sample bills.
- Deterministic rule engine (no AI claims):
  - GSTIN format + real mod-36 checksum validation, state-code extraction.
  - CGST+SGST split for intra-state, IGST for inter-state, by state code.
  - Per-line and per-rate tax computation with paise rounding.
  - Total reconciliation against the bill's declared total, round-off shown.
  - Duplicate invoice detection across the entered bill set.
  - HSN-wise summary (taxable value + tax per HSN/rate).
  - CSV export shaped for accountant / Tally import workflows.
- Synthetic sample data, labelled synthetic everywhere it appears.

## Explicitly out of prep scope (in-window roadmap)
- Photo OCR / LLM extraction from bill images (the in-window AI feature).
- GST portal lookup, e-invoice/IRN generation, filing.
- Accounts, cloud sync, multi-shop support.

## Acceptance criteria
- Engine covered by node:test, 10+ tests: GST split both ways, rounding,
  duplicates, GSTIN valid/invalid/checksum, CSV escaping, HSN summary,
  reconciliation tolerance.
- Mobile-first UI, big tap targets, Hindi-English labels, no emoji icons.
- Static site, no runtime dependencies, works offline after load.
- No personal data in the repository; samples are synthetic.
