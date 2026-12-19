/* BillSetu UI wiring — all maths lives in engine.js. Sample data is synthetic. */
(function () {
  'use strict';
  var E = window.BillSetuEngine;
  var $ = function (id) { return document.getElementById(id); };

  var sellerState = $('sellerState');
  Object.keys(E.STATES).sort().forEach(function (code) {
    var opt = document.createElement('option');
    opt.value = code;
    opt.textContent = code + ' — ' + E.STATES[code];
    sellerState.appendChild(opt);
  });
  sellerState.value = '27';
  $('billDate').value = new Date().toISOString().slice(0, 10);

  function gstinHint(inputId, hintId) {
    var input = $(inputId), hint = $(hintId);
    input.addEventListener('input', function () {
      var v = input.value.trim();
      if (!v) { hint.textContent = ''; hint.className = 'hint'; return; }
      var r = E.validateGSTIN(v);
      hint.textContent = r.valid
        ? 'Theek hai — ' + r.stateName + ' (' + r.stateCode + '), PAN ' + r.pan
        : r.errors[0];
      hint.className = 'hint ' + (r.valid ? 'ok' : 'bad');
    });
  }
  gstinHint('sellerGSTIN', 'sellerGSTINHint');
  gstinHint('buyerGSTIN', 'buyerGSTINHint');

  /* Synthetic samples — invented GSTINs with valid checksums, invented bills. */
  var SAMPLES = {
    intra: {
      sellerState: '27', sellerGSTIN: '27AAKCS4821P1ZQ', buyerGSTIN: '27BBMPR7392K1ZP',
      invoiceNo: 'INV-101', declaredTotal: '7990',
      lines: 'Atta 10kg, 1101, 10, 400, 5\nSarso tel 1L, 1514, 20, 140, 5\nSabun, 3401, 24, 30, 18'
    },
    inter: {
      sellerState: '27', sellerGSTIN: '27AAKCS4821P1ZQ', buyerGSTIN: '29AAKCS4821P1ZM',
      invoiceNo: 'INV-102', declaredTotal: '5900',
      lines: 'Mixer grinder, 8509, 2, 2500, 18'
    },
    gadbad: {
      sellerState: '27', sellerGSTIN: '27AAKCS4821P1ZA', buyerGSTIN: '27BBMPR7392K1ZP',
      invoiceNo: 'INV-103', declaredTotal: '5000',
      lines: 'Chawal 25kg, 1006, 4, 1100, 5\nBroken line yahan'
    }
  };

  document.querySelectorAll('[data-sample]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var s = SAMPLES[btn.getAttribute('data-sample')];
      sellerState.value = s.sellerState;
      $('sellerGSTIN').value = s.sellerGSTIN;
      $('buyerGSTIN').value = s.buyerGSTIN;
      $('invoiceNo').value = s.invoiceNo;
      $('declaredTotal').value = s.declaredTotal;
      $('billLines').value = s.lines;
      ['sellerGSTIN', 'buyerGSTIN'].forEach(function (id) {
        $(id).dispatchEvent(new Event('input'));
      });
      check();
    });
  });

  var lastChecked = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function check() {
    var problems = [];
    var seller = E.validateGSTIN($('sellerGSTIN').value);
    var buyer = E.validateGSTIN($('buyerGSTIN').value);
    if ($('sellerGSTIN').value.trim() && !seller.valid) problems.push('Seller GSTIN: ' + seller.errors.join('; '));
    if (!buyer.valid) problems.push('Buyer GSTIN: ' + buyer.errors.join('; '));
    if (seller.valid && seller.stateCode !== sellerState.value) {
      problems.push('Seller GSTIN ka state (' + seller.stateName + ') chune hue state se alag hai');
    }
    var parsed = E.parseBillLines($('billLines').value);
    problems = problems.concat(parsed.errors);
    if (!parsed.lines.length) problems.push('Koi sahi bill line nahi mili');

    var buyerState = buyer.stateCode || sellerState.value;
    var computed = E.computeInvoice({
      sellerState: sellerState.value, buyerState: buyerState, lines: parsed.lines
    });
    var rec = E.reconcile(computed, $('declaredTotal').value);
    if (rec.status === 'mismatch') problems.push(rec.message);

    var ok = problems.length === 0;
    var html = '<div class="banner ' + (ok ? 'ok' : 'bad') + '">' +
      (ok ? 'Theek hai — bill saaf hai' : 'Gadbad hai — ye check karo') +
      (problems.length ? '<ul>' + problems.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' : '') +
      '</div>';

    html += '<p class="subhead">Tax hisab — ' + computed.taxType +
      (computed.intraState ? ' (same state)' : ' (dusra state)') + '</p><table>' +
      '<tr><th>Item</th><th>HSN</th><th>Qty</th><th>Taxable</th><th>GST%</th><th>Tax</th></tr>';
    computed.lines.forEach(function (l) {
      html += '<tr><td>' + esc(l.item) + '</td><td>' + esc(l.hsn) + '</td><td>' + l.qty +
        '</td><td>' + E.formatINR(l.taxablePaise) + '</td><td>' + l.gstRate +
        '</td><td>' + E.formatINR(l.taxPaise) + '</td></tr>';
    });
    html += '<tr><td colspan="3">Taxable kul</td><td>' + E.formatINR(computed.taxablePaise) + '</td><td></td><td></td></tr>';
    if (computed.intraState) {
      html += '<tr><td colspan="5">CGST</td><td>' + E.formatINR(computed.cgstPaise) + '</td></tr>' +
              '<tr><td colspan="5">SGST</td><td>' + E.formatINR(computed.sgstPaise) + '</td></tr>';
    } else {
      html += '<tr><td colspan="5">IGST</td><td>' + E.formatINR(computed.igstPaise) + '</td></tr>';
    }
    html += '<tr class="total"><td colspan="5">Kul total</td><td>' + E.formatINR(computed.grandTotalPaise) + '</td></tr></table>';
    html += '<p class="hint">Round-off ke baad: <strong>' + E.formatINR(computed.roundedTotalPaise) +
      '</strong> · ' + esc(rec.message) + '</p>';

    var hsn = E.hsnSummary(computed.lines);
    if (hsn.length) {
      html += '<p class="subhead">HSN summary (GSTR-1 ke liye)</p><table>' +
        '<tr><th>HSN</th><th>GST%</th><th>Qty</th><th>Taxable</th><th>Tax</th></tr>';
      hsn.forEach(function (h) {
        html += '<tr><td>' + esc(h.hsn) + '</td><td>' + h.gstRate + '</td><td>' + h.qty +
          '</td><td>' + E.formatINR(h.taxablePaise) + '</td><td>' + E.formatINR(h.taxPaise) + '</td></tr>';
      });
      html += '</table>';
    }
    $('result').innerHTML = html;

    lastChecked = {
      invoiceNo: $('invoiceNo').value.trim(), date: $('billDate').value,
      sellerGSTIN: seller.gstin, buyerGSTIN: buyer.gstin,
      sellerState: sellerState.value, buyerState: buyerState,
      computed: computed, grandTotalPaise: computed.grandTotalPaise
    };
    $('addBtn').disabled = !parsed.lines.length;
    return lastChecked;
  }
  $('checkBtn').addEventListener('click', check);

  /* Preloaded synthetic bills — includes one deliberate duplicate pair. */
  function seedBill(no, date, buyerGSTIN, buyerState, lines) {
    var computed = E.computeInvoice({ sellerState: '27', buyerState: buyerState, lines: lines });
    return {
      invoiceNo: no, date: date, sellerGSTIN: '27AAKCS4821P1ZQ', buyerGSTIN: buyerGSTIN,
      sellerState: '27', buyerState: buyerState, computed: computed,
      grandTotalPaise: computed.grandTotalPaise, synthetic: true
    };
  }
  var bills = [
    seedBill('INV-090', '2026-12-10', '27BBMPR7392K1ZP', '27',
      [{ item: 'Atta 10kg', hsn: '1101', qty: 5, rate: 400, gstRate: 5 }]),
    seedBill('INV-091', '2026-12-11', '29AAKCS4821P1ZM', '29',
      [{ item: 'Mixer grinder', hsn: '8509', qty: 1, rate: 2500, gstRate: 18 }]),
    seedBill('INV-090', '2026-12-10', '27BBMPR7392K1ZP', '27',
      [{ item: 'Atta 10kg', hsn: '1101', qty: 5, rate: 400, gstRate: 5 }])
  ];

  function renderBills() {
    var flags = E.findDuplicates(bills);
    var flagByIndex = {};
    flags.forEach(function (f) { flagByIndex[f.index] = f; });
    $('billList').innerHTML = bills.map(function (b, i) {
      var f = flagByIndex[i];
      return '<div class="bill-row"><strong>' + esc(b.invoiceNo || '(bina number)') + '</strong>' +
        '<span>' + esc(b.date) + '</span><span>' + b.computed.taxType + '</span>' +
        (b.synthetic ? '<span class="tag">synthetic sample</span>' : '') +
        '<span class="amt">' + E.formatINR(b.grandTotalPaise) + '</span>' +
        (f ? '<span class="dup">Duplicate shaq: ' + esc(f.reason) + ' (bill #' + (f.duplicateOf + 1) + ')</span>' : '') +
        '</div>';
    }).join('');
  }
  renderBills();

  $('addBtn').addEventListener('click', function () {
    if (!lastChecked) return;
    bills.push(lastChecked);
    renderBills();
    $('billList').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  $('csvBtn').addEventListener('click', function () {
    var blob = new Blob([E.invoicesToCSV(bills)], { type: 'text/csv' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'billsetu-bills.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  });
})();
