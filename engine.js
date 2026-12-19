/* BillSetu deterministic GST engine — prep prototype.
   Pure functions, no dependencies. Runs in browser and under node --test.
   Money is handled in paise (integers) to avoid float drift. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BillSetuEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STATES = {
    '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab',
    '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi',
    '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
    '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur',
    '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam',
    '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha',
    '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
    '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra',
    '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala',
    '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman & Nicobar',
    '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh'
  };

  var GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  function gstinCheckChar(first14) {
    var total = 0, factor = 1;
    for (var i = 0; i < 14; i++) {
      var product = GSTIN_CHARS.indexOf(first14[i]) * factor;
      total += Math.floor(product / 36) + (product % 36);
      factor = factor === 2 ? 1 : 2;
    }
    return GSTIN_CHARS[(36 - (total % 36)) % 36];
  }

  /* Returns {valid, errors[], stateCode, stateName, pan} */
  function validateGSTIN(raw) {
    var errors = [];
    var gstin = String(raw == null ? '' : raw).trim().toUpperCase().replace(/[\s-]/g, '');
    if (!gstin) return { valid: false, errors: ['GSTIN khali hai (empty)'], gstin: gstin };
    if (gstin.length !== 15) errors.push('GSTIN 15 characters ka hona chahiye, ye ' + gstin.length + ' hai');
    var stateCode = gstin.slice(0, 2);
    if (!/^\d{2}$/.test(stateCode) || !STATES[stateCode]) {
      errors.push('Pehle 2 digit valid state code nahi hain: "' + stateCode + '"');
    }
    if (gstin.length >= 12 && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(gstin.slice(2, 12))) {
      errors.push('Beech wala PAN hissa (5 letter + 4 digit + 1 letter) galat lag raha hai');
    }
    if (gstin.length === 15) {
      if (gstin[13] !== 'Z') errors.push('14th character aam taur par "Z" hota hai, ye "' + gstin[13] + '" hai');
      if (/^[0-9A-Z]{14}$/.test(gstin.slice(0, 14)) && gstinCheckChar(gstin.slice(0, 14)) !== gstin[14]) {
        errors.push('Checksum match nahi hua — ek digit/letter galat type hua lagta hai');
      }
    }
    return {
      valid: errors.length === 0,
      errors: errors,
      gstin: gstin,
      stateCode: STATES[stateCode] ? stateCode : null,
      stateName: STATES[stateCode] || null,
      pan: gstin.length >= 12 ? gstin.slice(2, 12) : null
    };
  }

  function toPaise(rupees) { return Math.round(Number(rupees) * 100); }
  function roundHalfUp(x) { return Math.floor(x + 0.5); }

  /* Parse pasted lines: "Item, HSN, Qty, Rate, GST%" (comma or pipe).
     Blank lines and a header row are skipped. Bad lines are reported, not dropped silently. */
  function parseBillLines(text) {
    var lines = [], errors = [];
    String(text || '').split(/\r?\n/).forEach(function (raw, idx) {
      var row = raw.trim();
      if (!row) return;
      var parts = row.split(/[|,]/).map(function (p) { return p.trim(); });
      if (/^item/i.test(parts[0]) && /hsn|qty|rate/i.test(row)) return; // header
      if (parts.length < 5) {
        errors.push('Line ' + (idx + 1) + ': 5 hisse chahiye (Item, HSN, Qty, Rate, GST%) — "' + row + '"');
        return;
      }
      var qty = Number(parts[2]), rate = Number(parts[3].replace(/[₹\s]/g, '')),
          gstRate = Number(String(parts[4]).replace('%', ''));
      if (!(qty > 0) || !(rate >= 0) || !(gstRate >= 0 && gstRate <= 28)) {
        errors.push('Line ' + (idx + 1) + ': Qty/Rate/GST% number sahi nahi hain — "' + row + '"');
        return;
      }
      lines.push({ item: parts[0], hsn: parts[1], qty: qty, rate: rate, gstRate: gstRate });
    });
    return { lines: lines, errors: errors };
  }

  /* Compute an invoice. sellerState/buyerState are 2-digit codes.
     Same state -> CGST+SGST (half each); different -> IGST (full). */
  function computeInvoice(input) {
    var intraState = input.sellerState === input.buyerState;
    var computedLines = (input.lines || []).map(function (l) {
      var taxablePaise = roundHalfUp(l.qty * toPaise(l.rate));
      var taxPaise = roundHalfUp(taxablePaise * l.gstRate / 100);
      var cgst = intraState ? roundHalfUp(taxPaise / 2) : 0;
      var sgst = intraState ? taxPaise - cgst : 0; // halves always sum to total tax
      return {
        item: l.item, hsn: l.hsn, qty: l.qty, rate: l.rate, gstRate: l.gstRate,
        taxablePaise: taxablePaise, taxPaise: taxPaise,
        cgstPaise: cgst, sgstPaise: sgst, igstPaise: intraState ? 0 : taxPaise,
        lineTotalPaise: taxablePaise + taxPaise
      };
    });
    function sum(key) { return computedLines.reduce(function (a, l) { return a + l[key]; }, 0); }
    var taxable = sum('taxablePaise'), tax = sum('taxPaise');
    var grand = taxable + tax;
    var roundedRupees = roundHalfUp(grand / 100);
    return {
      intraState: intraState,
      taxType: intraState ? 'CGST+SGST' : 'IGST',
      lines: computedLines,
      taxablePaise: taxable, taxPaise: tax,
      cgstPaise: sum('cgstPaise'), sgstPaise: sum('sgstPaise'), igstPaise: sum('igstPaise'),
      grandTotalPaise: grand,
      roundedTotalPaise: roundedRupees * 100,
      roundOffPaise: roundedRupees * 100 - grand
    };
  }

  /* Compare computed total with the total printed on the bill.
     Tolerance: 1 rupee (typical round-off). */
  function reconcile(computed, declaredTotalRupees) {
    if (declaredTotalRupees == null || declaredTotalRupees === '' || isNaN(Number(declaredTotalRupees))) {
      return { status: 'unknown', diffPaise: null, message: 'Bill par likha total nahi diya — milan (reconciliation) skip' };
    }
    var declaredPaise = toPaise(declaredTotalRupees);
    var diff = declaredPaise - computed.grandTotalPaise;
    if (Math.abs(diff) <= 100) {
      return { status: 'ok', diffPaise: diff, message: 'Total mil gaya (round-off ke andar)' };
    }
    return {
      status: 'mismatch', diffPaise: diff,
      message: 'Total me ' + formatINR(Math.abs(diff)) + ' ka farak hai — bill dobara check karo'
    };
  }

  function invoiceKey(inv) {
    return [String(inv.sellerGSTIN || '').toUpperCase().trim(),
            String(inv.invoiceNo || '').toUpperCase().trim(),
            String(inv.date || '').trim()].join('|');
  }

  /* Flag invoices sharing seller GSTIN + invoice number (+date when present),
     and near-duplicates: same seller + same amount + same date, different number. */
  function findDuplicates(invoices) {
    var seen = {}, flags = [];
    (invoices || []).forEach(function (inv, i) {
      var key = invoiceKey(inv);
      if (inv.invoiceNo && seen[key] !== undefined) {
        flags.push({ index: i, duplicateOf: seen[key], reason: 'Same seller GSTIN + invoice number + date pehle se hai' });
      } else if (inv.invoiceNo) seen[key] = i;
    });
    (invoices || []).forEach(function (inv, i) {
      if (flags.some(function (f) { return f.index === i; })) return;
      for (var j = 0; j < i; j++) {
        var other = invoices[j];
        if (String(inv.sellerGSTIN || '').toUpperCase() === String(other.sellerGSTIN || '').toUpperCase() &&
            inv.date && inv.date === other.date &&
            inv.grandTotalPaise != null && inv.grandTotalPaise === other.grandTotalPaise &&
            String(inv.invoiceNo || '') !== String(other.invoiceNo || '')) {
          flags.push({ index: i, duplicateOf: j, reason: 'Same seller, same date, same amount — number alag hai, shayad duplicate entry' });
          break;
        }
      }
    });
    return flags;
  }

  function hsnSummary(computedLines) {
    var byKey = {};
    (computedLines || []).forEach(function (l) {
      var key = l.hsn + '|' + l.gstRate;
      if (!byKey[key]) byKey[key] = { hsn: l.hsn, gstRate: l.gstRate, qty: 0, taxablePaise: 0, taxPaise: 0 };
      byKey[key].qty += l.qty;
      byKey[key].taxablePaise += l.taxablePaise;
      byKey[key].taxPaise += l.taxPaise;
    });
    return Object.keys(byKey).sort().map(function (k) { return byKey[k]; });
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /* One row per invoice line — the shape accountants paste into Tally/Excel. */
  function invoicesToCSV(invoices) {
    var header = ['Invoice No', 'Date', 'Seller GSTIN', 'Buyer GSTIN', 'Place of Supply',
      'Item', 'HSN', 'Qty', 'Rate', 'Taxable Value', 'GST %', 'CGST', 'SGST', 'IGST', 'Line Total'];
    var rows = [header.join(',')];
    (invoices || []).forEach(function (inv) {
      (inv.computed ? inv.computed.lines : []).forEach(function (l) {
        rows.push([
          inv.invoiceNo, inv.date, inv.sellerGSTIN, inv.buyerGSTIN,
          STATES[inv.buyerState] || inv.buyerState || '',
          l.item, l.hsn, l.qty, (l.rate).toFixed(2),
          (l.taxablePaise / 100).toFixed(2), l.gstRate,
          (l.cgstPaise / 100).toFixed(2), (l.sgstPaise / 100).toFixed(2),
          (l.igstPaise / 100).toFixed(2), (l.lineTotalPaise / 100).toFixed(2)
        ].map(csvCell).join(','));
      });
    });
    return rows.join('\n') + '\n';
  }

  function formatINR(paise) {
    var rupees = paise / 100;
    return '₹' + rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  return {
    STATES: STATES, validateGSTIN: validateGSTIN, gstinCheckChar: gstinCheckChar,
    parseBillLines: parseBillLines, computeInvoice: computeInvoice,
    reconcile: reconcile, findDuplicates: findDuplicates,
    hsnSummary: hsnSummary, invoicesToCSV: invoicesToCSV,
    formatINR: formatINR, toPaise: toPaise
  };
});
