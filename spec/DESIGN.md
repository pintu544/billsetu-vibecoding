# BillSetu — DESIGN

## Audience-first research notes
The reference products for this user are not SaaS dashboards; they are the
khata (ledger) book, WhatsApp bill photos, and Tally screens the accountant
opens at month-end. Design therefore borrows: ledger-paper warmth, tabular
numbers that align like a printed bill, green "theek" / red "gadbad" status
language, and Hindi-English labels ("Bill jodo", "Hisab check karo",
"Accountant ko bhejo") beside plain English. Comparable Indian SMB tools
(Vyapar, myBillBook, Khatabook) all lead with big buttons, rupee amounts in
Indian digit grouping, and one clear action per screen — followed here.

## Layout (mobile-first, single column, max 880px)
1. Header: name, one-line promise, "Prep prototype — synthetic samples" tag.
2. Step 1 "Bill ki details": seller state, buyer GSTIN (validated live),
   invoice no/date, declared total.
3. Step 2 "Bill lines": paste area with format hint, sample-bill buttons
   (synthetic, labelled), big "Hisab check karo" button.
4. Result card: status banner (theek/gadbad with reasons), tax split table
   (CGST/SGST or IGST), reconciliation line, HSN summary.
5. Step 3 "Sab bills": entered bills list with duplicate flags,
   "CSV download karo (accountant / Tally)" export.
6. Footer: prep disclosure, roadmap note (OCR in-window), no fake AI claims.

## Visual language
- Palette: ledger cream background (#faf6ee), ink (#1c2420), deep green
  primary (#14663f), amber accent (#d97706), red only for gadbad (#b3261e).
- Type: system stack; tabular-nums for all money; amounts in ₹ with Indian
  grouping (en-IN).
- Tap targets ≥ 48px, inputs 16px+ (no iOS zoom), focus rings visible.
- Icons: inline SVG only, no emoji. Status shown with text + colour, never
  colour alone.
- Dark text on light surfaces throughout; contrast ≥ 4.5:1 for body text.

## Architecture
- `engine.js` — pure deterministic GST logic, UMD-style export so the same
  file runs in the browser and under `node --test`. No dependencies.
- `app.js` — DOM wiring only; all maths delegated to the engine.
- `index.html` + `styles.css` — static, deployable as-is.
- Money handled in paise (integers) inside the engine to avoid float drift;
  rounding is half-up per line, matching common bill practice.
