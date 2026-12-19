const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

test('GSTIN: known-valid GSTIN passes format + checksum', () => {
  const r = E.validateGSTIN('27AAPFU0939F1ZV');
  assert.equal(r.valid, true);
  assert.equal(r.stateCode, '27');
  assert.equal(r.stateName, 'Maharashtra');
  assert.equal(r.pan, 'AAPFU0939F');
});

test('GSTIN: lowercase and spaces are normalised', () => {
  assert.equal(E.validateGSTIN(' 27aapfu0939f1zv ').valid, true);
});

test('GSTIN: wrong checksum digit is caught', () => {
  const r = E.validateGSTIN('27AAPFU0939F1ZA');
  assert.equal(r.valid, false);
  assert.match(r.errors.join(' '), /Checksum/);
});

test('GSTIN: bad state code and short input are caught', () => {
  assert.equal(E.validateGSTIN('99AAPFU0939F1ZV').valid, false);
  assert.equal(E.validateGSTIN('27AAPFU0939').valid, false);
  assert.equal(E.validateGSTIN('').valid, false);
});

test('intra-state sale splits tax into CGST + SGST halves', () => {
  const c = E.computeInvoice({
    sellerState: '27', buyerState: '27',
    lines: [{ item: 'Atta 10kg', hsn: '1101', qty: 10, rate: 400, gstRate: 5 }]
  });
  assert.equal(c.taxType, 'CGST+SGST');
  assert.equal(c.taxablePaise, 400000);
  assert.equal(c.taxPaise, 20000);
  assert.equal(c.cgstPaise, 10000);
  assert.equal(c.sgstPaise, 10000);
  assert.equal(c.igstPaise, 0);
  assert.equal(c.grandTotalPaise, 420000);
});

test('inter-state sale charges full IGST, no CGST/SGST', () => {
  const c = E.computeInvoice({
    sellerState: '27', buyerState: '29',
    lines: [{ item: 'Mixer', hsn: '8509', qty: 2, rate: 2500, gstRate: 18 }]
  });
  assert.equal(c.taxType, 'IGST');
  assert.equal(c.igstPaise, 90000);
  assert.equal(c.cgstPaise + c.sgstPaise, 0);
  assert.equal(c.grandTotalPaise, 590000);
});

test('odd-paise tax: CGST/SGST halves still sum to total tax', () => {
  const c = E.computeInvoice({
    sellerState: '07', buyerState: '07',
    lines: [{ item: 'Candy', hsn: '1704', qty: 1, rate: 10.10, gstRate: 5 }]
  });
  // taxable 1010 paise, tax = round(50.5) = 51 paise
  assert.equal(c.taxPaise, 51);
  assert.equal(c.cgstPaise + c.sgstPaise, 51);
});

test('round-off: grand total rounds to nearest rupee with signed diff', () => {
  const c = E.computeInvoice({
    sellerState: '27', buyerState: '27',
    lines: [{ item: 'Soap', hsn: '3401', qty: 3, rate: 33.33, gstRate: 18 }]
  });
  assert.equal(c.roundedTotalPaise % 100, 0);
  assert.equal(c.roundedTotalPaise - c.grandTotalPaise, c.roundOffPaise);
  assert.ok(Math.abs(c.roundOffPaise) <= 50);
});

test('reconcile: within 1 rupee is ok, beyond is mismatch', () => {
  const c = E.computeInvoice({
    sellerState: '27', buyerState: '27',
    lines: [{ item: 'Rice', hsn: '1006', qty: 1, rate: 1000, gstRate: 5 }]
  }); // grand = 1050.00
  assert.equal(E.reconcile(c, 1050).status, 'ok');
  assert.equal(E.reconcile(c, 1050.60).status, 'ok');
  const bad = E.reconcile(c, 1100);
  assert.equal(bad.status, 'mismatch');
  assert.equal(bad.diffPaise, 5000);
  assert.equal(E.reconcile(c, '').status, 'unknown');
});

test('duplicate detection: same GSTIN + invoice no + date flagged', () => {
  const invs = [
    { sellerGSTIN: '27AAKCS4821P1ZQ', invoiceNo: 'INV-101', date: '2026-12-01', grandTotalPaise: 105000 },
    { sellerGSTIN: '27AAKCS4821P1ZQ', invoiceNo: 'INV-102', date: '2026-12-02', grandTotalPaise: 200000 },
    { sellerGSTIN: '27aakcs4821p1zq', invoiceNo: 'inv-101', date: '2026-12-01', grandTotalPaise: 105000 }
  ];
  const flags = E.findDuplicates(invs);
  assert.equal(flags.length, 1);
  assert.equal(flags[0].index, 2);
  assert.equal(flags[0].duplicateOf, 0);
});

test('duplicate detection: same seller/date/amount, different number = near-duplicate', () => {
  const invs = [
    { sellerGSTIN: '27AAKCS4821P1ZQ', invoiceNo: 'A1', date: '2026-12-01', grandTotalPaise: 50000 },
    { sellerGSTIN: '27AAKCS4821P1ZQ', invoiceNo: 'A2', date: '2026-12-01', grandTotalPaise: 50000 },
    { sellerGSTIN: '29AAKCS4821P1ZM', invoiceNo: 'A3', date: '2026-12-01', grandTotalPaise: 50000 }
  ];
  const flags = E.findDuplicates(invs);
  assert.equal(flags.length, 1);
  assert.equal(flags[0].index, 1);
});

test('parseBillLines: comma and pipe formats, header skipped, bad lines reported', () => {
  const r = E.parseBillLines([
    'Item, HSN, Qty, Rate, GST%',
    'Atta 10kg, 1101, 10, 400, 5',
    'Mixer | 8509 | 2 | 2500 | 18',
    'broken line',
    'Soap, 3401, x, 30, 18'
  ].join('\n'));
  assert.equal(r.lines.length, 2);
  assert.equal(r.lines[1].gstRate, 18);
  assert.equal(r.errors.length, 2);
});

test('HSN summary groups by HSN + rate', () => {
  const c = E.computeInvoice({
    sellerState: '27', buyerState: '24',
    lines: [
      { item: 'Atta', hsn: '1101', qty: 10, rate: 400, gstRate: 5 },
      { item: 'Maida', hsn: '1101', qty: 5, rate: 300, gstRate: 5 },
      { item: 'Mixer', hsn: '8509', qty: 1, rate: 2500, gstRate: 18 }
    ]
  });
  const s = E.hsnSummary(c.lines);
  assert.equal(s.length, 2);
  const atta = s.find(x => x.hsn === '1101');
  assert.equal(atta.qty, 15);
  assert.equal(atta.taxablePaise, 550000);
  assert.equal(atta.taxPaise, 27500);
});

test('CSV export: header, amounts, and quoting of commas in item names', () => {
  const computed = E.computeInvoice({
    sellerState: '27', buyerState: '29',
    lines: [{ item: 'Rice, basmati 5kg', hsn: '1006', qty: 4, rate: 550, gstRate: 5 }]
  });
  const csv = E.invoicesToCSV([{
    invoiceNo: 'INV-9', date: '2026-12-05', sellerGSTIN: '27AAKCS4821P1ZQ',
    buyerGSTIN: '29AAKCS4821P1ZM', buyerState: '29', computed
  }]);
  const rows = csv.trim().split('\n');
  assert.equal(rows.length, 2);
  assert.match(rows[0], /^Invoice No,Date,Seller GSTIN/);
  assert.match(rows[1], /"Rice, basmati 5kg"/);
  assert.match(rows[1], /Karnataka/);
  assert.match(rows[1], /2200\.00,5,0\.00,0\.00,110\.00,2310\.00$/);
});

test('formatINR uses Indian digit grouping', () => {
  assert.equal(E.formatINR(123456789), '₹12,34,567.89');
  assert.equal(E.formatINR(105000), '₹1,050.00');
});
