/* Document builders: invoice, work order, receipt, estimate, proposal (Ben t2319u / t2321u, 1 Dec 2026).
   Everything runs in the browser. The PDF is made here with the small jsPDF library in /assets/vendor.
   Nothing is uploaded. No email is asked for. The download is free and never gated.
   Needs /assets/tools.js (TL helpers) first.
   Use: DB.mount({ type: 'invoice', root: '#doc-form', out: '#doc-out' }); */
(function () {
  'use strict';
  var TL = window.TL;
  var DB = window.DB || {};

  /* ---------- tax tables ----------
     Canada: standard federal and provincial rates as published by the CRA (GST/HST) and each province.
     The rate boxes are always editable, so the visitor can correct a rate or add a special case.
     United States: sales tax differs by state, county and city, and by what is sold. We do not guess a rate;
     the visitor types the one that applies to the job and the document names the state. */
  var CA = [
    ['AB', 'Alberta', [['GST', 5]]],
    ['BC', 'British Columbia', [['GST', 5], ['PST', 7]]],
    ['MB', 'Manitoba', [['GST', 5], ['RST', 7]]],
    ['NB', 'New Brunswick', [['HST', 15]]],
    ['NL', 'Newfoundland and Labrador', [['HST', 15]]],
    ['NS', 'Nova Scotia', [['HST', 14]]],
    ['NT', 'Northwest Territories', [['GST', 5]]],
    ['NU', 'Nunavut', [['GST', 5]]],
    ['ON', 'Ontario', [['HST', 13]]],
    ['PE', 'Prince Edward Island', [['HST', 15]]],
    ['QC', 'Quebec', [['GST', 5], ['QST', 9.975]]],
    ['SK', 'Saskatchewan', [['GST', 5], ['PST', 6]]],
    ['YT', 'Yukon', [['GST', 5]]]
  ];
  var US = 'AL:Alabama,AK:Alaska,AZ:Arizona,AR:Arkansas,CA:California,CO:Colorado,CT:Connecticut,DE:Delaware,DC:District of Columbia,FL:Florida,GA:Georgia,HI:Hawaii,ID:Idaho,IL:Illinois,IN:Indiana,IA:Iowa,KS:Kansas,KY:Kentucky,LA:Louisiana,ME:Maine,MD:Maryland,MA:Massachusetts,MI:Michigan,MN:Minnesota,MS:Mississippi,MO:Missouri,MT:Montana,NE:Nebraska,NV:Nevada,NH:New Hampshire,NJ:New Jersey,NM:New Mexico,NY:New York,NC:North Carolina,ND:North Dakota,OH:Ohio,OK:Oklahoma,OR:Oregon,PA:Pennsylvania,RI:Rhode Island,SC:South Carolina,SD:South Dakota,TN:Tennessee,TX:Texas,UT:Utah,VT:Vermont,VA:Virginia,WA:Washington,WV:West Virginia,WI:Wisconsin,WY:Wyoming'.split(',').map(function (s) { var p = s.split(':'); return ['US-' + p[0], p[1], [['Sales tax', 0]], true]; });
  var JUR = {};
  CA.concat(US).forEach(function (j) { JUR[j[0].indexOf('US-') === 0 ? j[0] : 'CA-' + j[0]] = { name: j[1], taxes: j[2], us: !!j[3] }; });
  DB.JUR = JUR;

  var TRADES = ['Plumbing', 'HVAC', 'Electrical', 'Roofing', 'Landscaping', 'Cleaning', 'Painting', 'General contracting', 'Carpentry', 'Appliance repair', 'Other trade or service'];

  /* ---------- document types ---------- */
  var TYPES = {
    invoice: {
      title: 'INVOICE', noun: 'invoice', file: 'invoice', prefix: 'INV-', toLabel: 'Bill to',
      dateLabel: 'Invoice date', date2: 'Due date', date2Default: 30, priced: true,
      notesLabel: 'Notes or payment instructions', notesHint: 'For example: pay by e-transfer to the email on this invoice.',
      notesDefault: 'Thank you for your business. Payment is due by the date shown above.',
      termsLabel: 'Terms', termsDefault: 'Payment is due by the due date. Late balances may be charged interest as agreed in writing.',
      sms: 'Hi {name}, here is {doc} {no} for {total} from {biz}.{due} Thank you.'
    },
    workorder: {
      title: 'WORK ORDER', noun: 'work order', file: 'work-order', prefix: 'WO-', toLabel: 'Customer',
      dateLabel: 'Date issued', date2: 'Scheduled date', date2Default: 0, priced: true, optionalPrice: true, jobAddress: true, signature: 'Customer approval',
      notesLabel: 'Work to be done', notesHint: 'Describe the job in plain words, in the order you will do it.',
      notesDefault: '',
      termsLabel: 'Terms', termsDefault: 'Work outside this order is quoted and agreed in writing before it starts.',
      sms: 'Hi {name}, your work order {no} from {biz} is ready.{due} Reply here with questions.'
    },
    receipt: {
      title: 'RECEIPT', noun: 'receipt', file: 'receipt', prefix: 'RCPT-', toLabel: 'Received from',
      dateLabel: 'Date paid', date2: '', priced: true, payment: true,
      notesLabel: 'Notes', notesHint: 'For example: paid in full, deposit for kitchen job.',
      notesDefault: 'Paid in full. Thank you.',
      termsLabel: 'Terms', termsDefault: '',
      sms: 'Hi {name}, here is your receipt {no} for {total} from {biz}. Thank you.'
    },
    estimate: {
      title: 'ESTIMATE', noun: 'estimate', file: 'estimate', prefix: 'EST-', toLabel: 'Prepared for',
      dateLabel: 'Estimate date', date2: 'Valid until', date2Default: 30, priced: true, jobAddress: true, signature: 'Customer acceptance',
      notesLabel: 'Scope of work', notesHint: 'What you will do, in words the customer understands.',
      notesDefault: '',
      termsLabel: 'Terms', termsDefault: 'This is an estimate. Final cost may change if the job changes. Changes are agreed in writing before the extra work starts.',
      helpers: true,
      sms: 'Hi {name}, here is estimate {no} for {total} from {biz}.{due} Reply here to go ahead or with questions.'
    },
    proposal: {
      title: 'PROPOSAL', noun: 'proposal', file: 'proposal', prefix: 'PROP-', toLabel: 'Prepared for',
      dateLabel: 'Proposal date', date2: 'Valid until', date2Default: 30, priced: true, jobAddress: true, signature: 'Acceptance', timeline: true,
      notesLabel: 'Scope of work', notesHint: 'What is included, what is not, and what you assume about the site.',
      notesDefault: '',
      termsLabel: 'Terms', termsDefault: 'Pricing is valid until the date shown. A deposit may be required to book the work. Changes to the scope are priced and agreed in writing before they start.',
      sms: 'Hi {name}, here is proposal {no} for {total} from {biz}.{due} Reply here with questions.'
    }
  };

  var CHECK_HELPERS = [
    ['Materials', 'Materials: '], ['Labour', 'Labour: '], ['Permits', 'Permit and inspection fees'], ['Disposal', 'Removal and disposal of old material'],
    ['Travel', 'Travel and call-out'], ['Clean-up', 'Site clean-up']
  ];
  var NOTE_HELPERS = [
    ['Not included', 'Not included: permits, removal of old material and finishing by other trades.'],
    ['Site assumptions', 'Assumed: clear access to the work area and existing work behind walls is sound.'],
    ['Start and time on site', 'Start: within [number] days of acceptance. Time on site: about [number] days.'],
    ['Payment', 'Payment: [deposit] to start, balance due on completion.'],
    ['Changes', 'Changes: if the job changes, we agree the added cost and time in writing before the extra work starts.']
  ];

  /* ---------- helpers ---------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function el(tag, attrs, html) {
    var e = document.createElement(tag), k;
    for (k in (attrs || {})) if (attrs.hasOwnProperty(k)) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function prettyDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return '';
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
  }
  /* jsPDF standard fonts hold Latin-1 only. Swap common marks and drop the rest so nothing prints as junk. */
  function pdfText(s) {
    return String(s == null ? '' : s)
      .replace(/[‘’‚]/g, "'").replace(/[“”„]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/•/g, '-')
      .replace(/€/g, 'EUR ').replace(/[   ]/g, ' ')
      .replace(/[^\n\x20-\x7e¡-ÿ]/g, '?');
  }
  function cents(n) { return Math.round(n * 100); }
  function money(c) { return '$' + TL.fmt(c / 100, 2); }
  function band(totalCents) {
    var d = totalCents / 100;
    return d <= 0 ? 'none' : d < 500 ? 'under_500' : d < 2000 ? '500_2k' : d < 10000 ? '2k_10k' : '10k_plus';
  }

  /* ---------- compute totals from the form state ---------- */
  DB.compute = function (st) {
    var lines = [], sub = 0;
    st.items.forEach(function (it) {
      var q = TL.num(it.qty, 0, 100000).value, p = TL.num(it.price, 0, 10000000).value;
      var desc = TL.clean(it.desc, 160);
      if (!desc && q == null && p == null) return;
      if (q == null) q = 1;
      if (p == null) p = 0;
      var amt = Math.round(q * p * 100);
      sub += amt;
      lines.push({ desc: desc || 'Item', qty: q, price: p, amt: amt });
    });
    var taxes = st.taxes.map(function (t) {
      var r = TL.num(t.rate, 0, 100).value || 0;
      return { label: t.label, rate: r, amt: Math.round(sub * r / 100) };
    });
    var total = sub; taxes.forEach(function (t) { total += t.amt; });
    var paid = cents(TL.num(st.paid, 0, 100000000000).value || 0);
    return { lines: lines, sub: sub, taxes: taxes, total: total, paid: paid, due: Math.max(0, total - paid) };
  };

  /* ---------- plain text copy ---------- */
  function docText(T, st, c) {
    var o = [], j = JUR[st.jur];
    o.push(T.title + ' ' + st.no);
    if (st.biz) o.push(st.biz + (st.phone ? ' | ' + st.phone : ''));
    o.push('Date: ' + prettyDate(st.date) + (st.date2 && T.date2 ? ' | ' + T.date2 + ': ' + prettyDate(st.date2) : ''));
    o.push('');
    o.push(T.toLabel + ': ' + (st.cust || '(customer)') + (st.custAddr ? '\n' + st.custAddr : ''));
    if (T.jobAddress && st.jobAddr) o.push('Job address: ' + st.jobAddr);
    o.push('');
    c.lines.forEach(function (l) { o.push(l.desc + (T.optionalPrice && !l.price ? '' : ' | ' + TL.fmt(l.qty, 2) + ' x ' + money(cents(l.price)) + ' = ' + money(l.amt))); });
    if (!c.lines.length) o.push('(no line items)');
    o.push('');
    o.push('Subtotal: ' + money(c.sub));
    c.taxes.forEach(function (t) { if (t.rate) o.push(t.label + ' (' + TL.fmt(t.rate, 3).replace(/\.?0+$/, '') + '%): ' + money(t.amt)); });
    o.push('Total: ' + money(c.total));
    if (c.paid) { o.push('Paid: ' + money(c.paid)); o.push('Balance: ' + money(c.due)); }
    if (st.payMethod && T.payment) o.push('Paid by: ' + st.payMethod);
    if (st.timeline && T.timeline) o.push('\nTimeline: ' + st.timeline);
    if (st.notes) o.push('\n' + T.notesLabel + ':\n' + st.notes);
    if (st.terms) o.push('\n' + T.termsLabel + ':\n' + st.terms);
    return o.join('\n') + '\n';
  }

  /* ---------- PDF ---------- */
  var pdfLoading = null;
  DB.loadPdf = function () {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve();
    if (pdfLoading) return pdfLoading;
    pdfLoading = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = '/assets/vendor/jspdf.umd.min.js'; s.async = true;
      s.onload = function () { res(); };
      s.onerror = function () { pdfLoading = null; rej(new Error('load')); };
      document.head.appendChild(s);
    });
    return pdfLoading;
  };

  function hexRgb(h) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [29, 78, 216]; var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

  DB.makePdf = function (T, st, c) {
    var J = window.jspdf.jsPDF;
    var doc = new J({ unit: 'pt', format: 'letter' });
    var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 48, R = W - M;
    var accent = hexRgb(st.color), y = M;
    function ink(rgb) { doc.setTextColor(rgb[0], rgb[1], rgb[2]); }
    function body() { doc.setFont('helvetica', 'normal'); doc.setFontSize(10); ink([40, 48, 70]); }
    function wrap(txt, w) { return doc.splitTextToSize(pdfText(txt), w); }
    function fit(txt, maxW, size) { doc.setFontSize(size); var z = size; while (z > 5 && doc.getTextWidth(txt) > maxW) { z -= 0.5; doc.setFontSize(z); } }
    function need(h) { if (y + h > H - M - 20) { doc.addPage(); y = M; return true; } return false; }
    function para(label, txt) {
      if (!txt) return;
      need(40);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); ink(accent); doc.text(pdfText(label).toUpperCase(), M, y); y += 14;
      body();
      wrap(txt, R - M).forEach(function (ln) { need(14); doc.text(ln, M, y); y += 13; });
      y += 10;
    }

    /* header band: logo + business on the left, title on the right */
    var logoW = 0;
    if (st.logo) {
      try { var lw = st.logo.w, lh = st.logo.h, s = Math.min(120 / lw, 56 / lh); logoW = lw * s + 12; doc.addImage(st.logo.data, st.logo.fmt, M, y, lw * s, lh * s); } catch (e) { logoW = 0; }
    }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); ink([20, 30, 60]);
    var bizName = pdfText(st.biz || 'Your business');
    doc.text(doc.splitTextToSize(bizName, 250).slice(0, 2), M + logoW, y + 12);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); ink([90, 100, 125]);
    var sub = [st.trade, st.phone, st.taxNo ? (st.taxLabel + ' no. ' + st.taxNo) : ''].filter(Boolean).join('  |  ');
    if (sub) doc.text(wrap(sub, 250).slice(0, 2), M + logoW, y + (bizName.length > 24 ? 40 : 28));
    doc.setFont('helvetica', 'bold'); doc.setFontSize(24); ink(accent);
    doc.text(T.title, R, y + 14, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); ink([40, 48, 70]);
    doc.text(pdfText('No. ' + st.no), R, y + 32, { align: 'right' });
    doc.text(pdfText(T.dateLabel + ': ' + prettyDate(st.date)), R, y + 46, { align: 'right' });
    if (T.date2 && st.date2) doc.text(pdfText(T.date2 + ': ' + prettyDate(st.date2)), R, y + 60, { align: 'right' });
    y += 76;
    doc.setDrawColor(accent[0], accent[1], accent[2]); doc.setLineWidth(1.5); doc.line(M, y, R, y); y += 22;

    /* customer */
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); ink(accent); doc.text(pdfText(T.toLabel).toUpperCase(), M, y);
    var colB = M + 270;
    if (T.jobAddress && st.jobAddr) doc.text('JOB ADDRESS', colB, y);
    y += 14; body();
    var left = wrap([st.cust || '', st.custAddr || ''].filter(Boolean).join('\n') || '-', 240).slice(0, 8);
    var right = T.jobAddress && st.jobAddr ? wrap(st.jobAddr, 240).slice(0, 8) : [];
    left.forEach(function (ln, i) { doc.text(ln, M, y + i * 13); });
    right.forEach(function (ln, i) { doc.text(ln, colB, y + i * 13); });
    y += Math.max(left.length, right.length) * 13 + 14;

    /* line items */
    var cDesc = M + 8, cQty = R - 190, cPrice = R - 100, cAmt = R - 8;
    function head() {
      doc.setFillColor(accent[0], accent[1], accent[2]); doc.rect(M, y, R - M, 22, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(255, 255, 255);
      doc.text('DESCRIPTION', cDesc, y + 15); doc.text('QTY', cQty, y + 15, { align: 'right' });
      doc.text('PRICE', cPrice, y + 15, { align: 'right' }); doc.text('AMOUNT', cAmt, y + 15, { align: 'right' });
      y += 22;
    }
    head();
    if (!c.lines.length) { body(); doc.text('(no line items)', cDesc, y + 16); y += 26; }
    c.lines.forEach(function (l, i) {
      var d = wrap(l.desc, cQty - cDesc - 50), h = Math.max(24, d.length * 13 + 12);
      if (need(h)) head();
      if (i % 2) { doc.setFillColor(244, 247, 252); doc.rect(M, y, R - M, h, 'F'); }
      body();
      d.forEach(function (ln, k) { doc.text(ln, cDesc, y + 16 + k * 13); });
      var showPrice = !(T.optionalPrice && !l.price);
      var qs = pdfText(TL.fmt(l.qty, 2).replace(/\.00$/, '')); fit(qs, 56, 10); doc.text(qs, cQty, y + 16, { align: 'right' });
      if (showPrice) { var ps = pdfText(money(cents(l.price))), as = pdfText(money(l.amt)); fit(ps, 84, 10); doc.text(ps, cPrice, y + 16, { align: 'right' }); fit(as, 100, 10); doc.text(as, cAmt, y + 16, { align: 'right' }); body(); }
      y += h;
    });
    doc.setDrawColor(210, 218, 232); doc.setLineWidth(0.5); doc.line(M, y, R, y); y += 18;

    /* totals */
    function tot(label, val, strong) {
      need(20);
      doc.setFont('helvetica', strong ? 'bold' : 'normal'); doc.setFontSize(strong ? 12 : 10); ink(strong ? [20, 30, 60] : [40, 48, 70]);
      doc.text(pdfText(label), R - 150, y, { align: 'right' }); var vs = pdfText(val); fit(vs, 140, strong ? 12 : 10); doc.text(vs, cAmt, y, { align: 'right' }); y += strong ? 20 : 16;
    }
    if (!(T.optionalPrice && !c.sub)) {
      tot('Subtotal', money(c.sub));
      c.taxes.forEach(function (t) { if (t.rate) tot(t.label + ' (' + TL.fmt(t.rate, 3).replace(/\.?0+$/, '') + '%)', money(t.amt)); });
      tot('Total', money(c.total), true);
      if (c.paid) { tot('Paid', '-' + money(c.paid)); tot('Balance due', money(c.due), true); }
    }
    if (T.payment && st.payMethod) { need(20); body(); doc.text(pdfText('Paid by: ' + st.payMethod), R, y, { align: 'right' }); y += 16; }
    y += 8;

    para('Timeline', T.timeline ? st.timeline : '');
    para(T.notesLabel, st.notes);
    para(T.termsLabel, st.terms);

    if (T.signature) {
      need(90);
      y += 8; doc.setDrawColor(120, 130, 155); doc.setLineWidth(0.7);
      doc.line(M, y + 30, M + 220, y + 30); doc.line(M + 260, y + 30, M + 380, y + 30);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); ink([90, 100, 125]);
      doc.text(pdfText(T.signature + ' (signature)'), M, y + 42); doc.text('Date', M + 260, y + 42);
      y += 60;
    }
    var pages = doc.getNumberOfPages(), p;
    for (p = 1; p <= pages; p++) {
      doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); ink([130, 138, 160]);
      doc.text(pdfText((st.biz ? st.biz + '  |  ' : '') + T.title.charAt(0) + T.title.slice(1).toLowerCase() + ' ' + st.no), M, H - 28);
      doc.text('Page ' + p + ' of ' + pages, R, H - 28, { align: 'right' });
    }
    return doc;
  };

  /* ---------- logo (stays in the browser, shrunk before use) ---------- */
  function readLogo(file, cb) {
    if (!file || !/^image\/(png|jpeg|gif|webp)$/.test(file.type) || file.size > 8 * 1024 * 1024) return cb(null);
    var fr = new FileReader();
    fr.onerror = function () { cb(null); };
    fr.onload = function () {
      var img = new Image();
      img.onerror = function () { cb(null); };
      img.onload = function () {
        var max = 400, s = Math.min(1, max / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, w, h);
        cb({ data: cv.toDataURL('image/png'), fmt: 'PNG', w: w, h: h });
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  /* ---------- optional saved details (this device only, off by default) ---------- */
  var KEY = 'tl_doc_biz';
  function loadSaved() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function saveSaved(o) { try { if (o) localStorage.setItem(KEY, JSON.stringify(o)); else localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

  function track(name, params) {
    try { if (window.__tlConsent === 'denied') return; window.dataLayer = window.dataLayer || []; var o = { event: name }; for (var k in params) o[k] = params[k]; window.dataLayer.push(o); } catch (e) { /* ignore */ }
  }

  /* ---------- mount ---------- */
  DB.mount = function (opt) {
    var T = TYPES[opt.type], root = $(opt.root), out = $(opt.out);
    if (!T || !root || !out) return;
    var today = new Date();
    var saved = loadSaved();
    var st = {
      biz: '', phone: '', trade: '', taxNo: '', jur: 'CA-ON', color: '#1d4ed8', logo: null,
      no: T.prefix + '001', date: isoDate(today), date2: T.date2Default ? isoDate(addDays(today, T.date2Default)) : '',
      cust: '', custAddr: '', jobAddr: '', payMethod: '', paid: '', timeline: '', notes: T.notesDefault, terms: T.termsDefault,
      items: [{ desc: '', qty: '1', price: '' }], taxes: [], us: false, remember: false
    };
    if (saved) { st.biz = saved.biz || ''; st.phone = saved.phone || ''; st.trade = saved.trade || ''; st.taxNo = saved.taxNo || ''; if (JUR[saved.jur]) st.jur = saved.jur; st.remember = true; }
    function setJur(code, keepRates) {
      var j = JUR[code]; if (!j) return;
      st.jur = code; st.us = j.us;
      var old = st.taxes;
      st.taxes = j.taxes.map(function (t, i) { return { label: t[0] === 'Sales tax' ? j.name + ' sales tax' : t[0], rate: keepRates && old[i] ? old[i].rate : String(t[1]) }; });
    }
    setJur(st.jur);

    var opts = '<optgroup label="Canada">' + CA.map(function (j) { return '<option value="CA-' + j[0] + '">' + TL.esc(j[1]) + '</option>'; }).join('') +
      '</optgroup><optgroup label="United States">' + US.map(function (j) { return '<option value="' + j[0] + '">' + TL.esc(j[1]) + '</option>'; }).join('') + '</optgroup>';
    var id = function (s) { return opt.type + '-' + s; };
    var helperHtml = '';
    if (T.helpers) {
      helperHtml = '<div class="tool-field"><span class="tool-label">Quick-add lines (optional)</span><div class="tool-options" id="' + id('helpers') + '">' +
        CHECK_HELPERS.map(function (h, i) { return '<button type="button" class="tool-btn tool-btn-ghost" data-help="' + i + '">+ ' + TL.esc(h[0]) + '</button>'; }).join('') +
        '</div><p class="tool-hint">Adds a blank line you can price. These are the things customers ask about most.</p></div>';
    }
    var noteHelp = '';
    if (T.helpers) {
      noteHelp = '<div class="tool-options" id="' + id('nhelp') + '">' + NOTE_HELPERS.map(function (h, i) { return '<button type="button" class="tool-btn tool-btn-ghost" data-nhelp="' + i + '">+ ' + TL.esc(h[0]) + '</button>'; }).join('') + '</div>';
    }
    root.innerHTML =
      '<h3>Your business (all optional)</h3>' +
      '<div class="tool-field"><label for="' + id('biz') + '">Business name</label><input type="text" id="' + id('biz') + '" maxlength="80" autocomplete="organization" placeholder="Example Plumbing Ltd."></div>' +
      '<div class="tool-field"><label for="' + id('trade') + '">Trade</label><select id="' + id('trade') + '"><option value="">Choose a trade</option>' + TRADES.map(function (t) { return '<option>' + TL.esc(t) + '</option>'; }).join('') + '</select></div>' +
      '<div class="tool-field"><label for="' + id('phone') + '">Phone on the document</label><input type="text" id="' + id('phone') + '" maxlength="30" autocomplete="tel" inputmode="tel" placeholder="(555) 555-0100"></div>' +
      '<div class="tool-field"><label for="' + id('jur') + '">Province or state (sets the tax)</label><select id="' + id('jur') + '">' + opts + '</select></div>' +
      '<div class="tool-field"><label for="' + id('taxno') + '">Tax registration number (optional)</label><input type="text" id="' + id('taxno') + '" maxlength="30" autocomplete="off" placeholder="Shown on the document if you add it"></div>' +
      '<div class="tool-field"><label for="' + id('logo') + '">Logo (optional)</label><input type="file" id="' + id('logo') + '" accept="image/png,image/jpeg,image/gif,image/webp"><p class="tool-hint">Stays in your browser. It is not uploaded.</p><p class="tool-hint tl-cap" id="' + id('logoerr') + '" hidden>That file could not be used. Try a PNG or JPG under 8 MB.</p></div>' +
      '<div class="tool-field"><label for="' + id('color') + '">Accent colour</label><input type="color" id="' + id('color') + '" value="#1d4ed8"></div>' +
      '<label class="tool-check"><input type="checkbox" id="' + id('remember') + '"> <span>Remember my business details on this device. Off by default. Saved in this browser only and never sent to us.</span></label>' +
      '<h3 style="margin-top:24px">The ' + T.noun + '</h3>' +
      '<div class="tool-field"><label for="' + id('no') + '">' + TL.esc(T.title.charAt(0) + T.title.slice(1).toLowerCase()) + ' number</label><input type="text" id="' + id('no') + '" maxlength="24" autocomplete="off"></div>' +
      '<div class="tool-field"><label for="' + id('date') + '">' + T.dateLabel + '</label><input type="date" id="' + id('date') + '"></div>' +
      (T.date2 ? '<div class="tool-field"><label for="' + id('date2') + '">' + T.date2 + '</label><input type="date" id="' + id('date2') + '"></div>' : '') +
      '<div class="tool-field"><label for="' + id('cust') + '">' + T.toLabel + ' (name)</label><input type="text" id="' + id('cust') + '" maxlength="80" autocomplete="off" placeholder="Customer name"></div>' +
      '<div class="tool-field"><label for="' + id('caddr') + '">' + T.toLabel + ' (address or contact, optional)</label><textarea id="' + id('caddr') + '" maxlength="300" rows="3" style="min-height:80px"></textarea></div>' +
      (T.jobAddress ? '<div class="tool-field"><label for="' + id('jaddr') + '">Job address (optional)</label><textarea id="' + id('jaddr') + '" maxlength="300" rows="2" style="min-height:64px"></textarea></div>' : '') +
      '<h3 style="margin-top:24px">Line items</h3>' + helperHtml +
      '<div id="' + id('items') + '"></div>' +
      '<div class="tool-actions"><button type="button" class="tool-btn tool-btn-ghost" id="' + id('add') + '">+ Add a line</button></div>' +
      '<h3 style="margin-top:24px">Tax</h3><div id="' + id('taxes') + '"></div><p class="tool-hint" id="' + id('taxhint') + '"></p>' +
      (T.payment ? '<div class="tool-field"><label for="' + id('pay') + '">Paid by (optional)</label><select id="' + id('pay') + '"><option value="">Not stated</option><option>Cash</option><option>Cheque</option><option>E-transfer</option><option>Credit card</option><option>Debit card</option><option>Other</option></select></div>' : '') +
      ((T.optionalPrice || T.payment) ? '' : '<div class="tool-field"><label for="' + id('paid') + '">' + (opt.type === 'invoice' ? 'Deposit or amount already paid (optional)' : 'Amount already paid (optional)') + '</label><div class="tool-unit-wrap is-left"><span class="tool-unit tool-unit-left">$</span><input type="text" inputmode="decimal" id="' + id('paid') + '" maxlength="14" placeholder="0.00"></div></div>') +
      (T.timeline ? '<div class="tool-field"><label for="' + id('timeline') + '">Timeline (optional)</label><input type="text" id="' + id('timeline') + '" maxlength="160" placeholder="Start within 2 weeks of acceptance, about 5 days on site"></div>' : '') +
      '<div class="tool-field"><label for="' + id('notes') + '">' + T.notesLabel + '</label>' + noteHelp + '<textarea id="' + id('notes') + '" maxlength="1500" style="min-height:110px"></textarea><p class="tool-hint">' + T.notesHint + '</p></div>' +
      (T.termsDefault !== '' || T.termsLabel ? '<div class="tool-field"><label for="' + id('terms') + '">' + T.termsLabel + '</label><textarea id="' + id('terms') + '" maxlength="1500" style="min-height:90px"></textarea><p class="tool-hint">Starter wording only. Edit it to match how you work. This is not legal advice.</p></div>' : '') +
      '<div class="tool-actions"><button type="button" class="tool-btn tool-btn-ghost" id="' + id('reset') + '">Start over</button></div>';

    out.innerHTML =
      '<div id="' + id('preview') + '"></div>' +
      '<div class="tool-actions tool-noprint"><button type="button" class="tool-btn" id="' + id('pdf') + '">Download PDF</button>' +
      '<button type="button" class="tool-btn tool-btn-ghost" id="' + id('copy') + '">Copy as text</button>' +
      '<button type="button" class="tool-btn tool-btn-ghost" id="' + id('print') + '">Print</button></div>' +
      '<p class="tool-hint tl-cap tool-noprint" id="' + id('pdferr') + '" hidden>The PDF could not be made in this browser. Use Print and choose Save as PDF instead.</p>' +
      '<div class="tool-after-file tool-noprint" id="' + id('after') + '" hidden>' +
      '<h3>Optional: send it to your customer</h3>' +
      '<p class="tool-hint">Your PDF is already saved. This part is optional and does not change it. It opens your own messages app with the text filled in, so attach the PDF there. Nothing is sent from this page and your customer&rsquo;s number is not stored.</p>' +
      '<div class="tool-field"><label for="' + id('sphone') + '">Customer mobile number</label><input type="text" id="' + id('sphone') + '" inputmode="tel" maxlength="24" autocomplete="off" placeholder="(555) 555-0100"></div>' +
      '<label class="tool-check"><input type="checkbox" id="' + id('consent') + '"> <span>My customer has agreed to get texts from me about this job. I am sending this myself, from my own phone, and I will stop if they ask me to (CASL).</span></label>' +
      '<div class="tool-actions"><a class="tool-btn tool-btn-ghost" id="' + id('sms') + '" role="button" aria-disabled="true" href="#">Text this ' + T.noun + '</a>' +
      (opt.type === 'invoice' ? '<button type="button" class="tool-btn tool-btn-ghost" id="' + id('remind') + '">Remind me if unpaid in 7 days</button>' : '') + '</div>' +
      (opt.type === 'invoice' ? '<p class="tool-hint">The reminder is a calendar file saved on your device. It is not an email or text.</p>' : '') +
      '</div>';

    /* bind values */
    function g(s) { return $('#' + id(s)); }
    function setVals() {
      g('biz').value = st.biz; g('phone').value = st.phone; g('trade').value = st.trade; g('taxno').value = st.taxNo; g('jur').value = st.jur;
      g('no').value = st.no; g('date').value = st.date; if (g('date2')) g('date2').value = st.date2;
      g('notes').value = st.notes; if (g('terms')) g('terms').value = st.terms; g('remember').checked = st.remember;
    }
    setVals();

    function renderItems() {
      var box = g('items');
      box.innerHTML = st.items.map(function (it, i) {
        return '<div class="tool-channel" style="padding:12px;margin-bottom:8px" data-row="' + i + '">' +
          '<div class="tool-field" style="margin-bottom:8px"><label for="' + id('d' + i) + '">Item ' + (i + 1) + '</label><input type="text" id="' + id('d' + i) + '" data-k="desc" maxlength="160" value="' + TL.esc(it.desc) + '" placeholder="Describe the work or material"></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap"><div class="tool-field" style="margin:0;flex:1 1 90px"><label for="' + id('q' + i) + '">Qty</label><input type="text" inputmode="decimal" id="' + id('q' + i) + '" data-k="qty" maxlength="10" value="' + TL.esc(it.qty) + '"></div>' +
          '<div class="tool-field" style="margin:0;flex:1 1 120px"><label for="' + id('p' + i) + '">Price each ($)</label><input type="text" inputmode="decimal" id="' + id('p' + i) + '" data-k="price" maxlength="14" value="' + TL.esc(it.price) + '" placeholder="0.00"></div></div>' +
          '<p class="tool-hint tl-cap" id="' + id('n' + i) + '" hidden></p>' +
          (st.items.length > 1 ? '<div class="tool-actions" style="margin-top:8px"><button type="button" class="tool-btn tool-btn-text" data-del="' + i + '">Remove line ' + (i + 1) + '</button></div>' : '') + '</div>';
      }).join('');
    }
    function renderTaxes() {
      var j = JUR[st.jur];
      g('taxes').innerHTML = st.taxes.map(function (t, i) {
        return '<div class="tool-field"><label for="' + id('t' + i) + '">' + TL.esc(t.label) + ' rate (%)</label><input type="text" inputmode="decimal" id="' + id('t' + i) + '" data-tax="' + i + '" maxlength="8" value="' + TL.esc(t.rate) + '"></div>';
      }).join('');
      g('taxhint').textContent = j.us
        ? 'Sales tax in the United States depends on the state, county, city and what is sold. Type the rate that applies to this job. It starts at 0.'
        : 'Standard rate for the province you picked. Check it against the Canada Revenue Agency or your province if your sale is zero-rated, exempt or a special case, and edit the box if needed.';
    }
    renderItems(); renderTaxes();

    var downloaded = false;
    function compute() { return DB.compute(st); }
    function render() {
      var c = compute(), j = JUR[st.jur];
      var rows = c.lines.map(function (l) {
        var np = T.optionalPrice && !l.price;
        return '<tr><td>' + TL.esc(l.desc) + '</td><td class="num">' + TL.esc(TL.fmt(l.qty, 2).replace(/\.00$/, '')) + '</td><td class="num">' + (np ? '' : TL.esc(money(cents(l.price)))) + '</td><td class="num">' + (np ? '' : TL.esc(money(l.amt))) + '</td></tr>';
      }).join('') || '<tr><td colspan="4">Add a line item to see it here.</td></tr>';
      var tx = c.taxes.filter(function (t) { return t.rate; }).map(function (t) {
        return '<tr><td colspan="3">' + TL.esc(t.label) + ' (' + TL.esc(TL.fmt(t.rate, 3).replace(/\.?0+$/, '')) + '%)</td><td class="num">' + TL.esc(money(t.amt)) + '</td></tr>';
      }).join('');
      var h = '<div class="doc-sheet" style="--doc-accent:' + TL.esc(st.color) + '">' +
        '<div class="doc-head"><div>' + (st.logo ? '<img class="doc-logo" alt="Your logo" src="' + st.logo.data + '">' : '') +
        '<strong class="doc-biz">' + TL.esc(st.biz || 'Your business') + '</strong>' +
        '<span>' + TL.esc([st.trade, st.phone].filter(Boolean).join(' | ')) + '</span></div>' +
        '<div class="doc-title"><strong>' + T.title + '</strong><span>No. ' + TL.esc(st.no) + '</span><span>' + TL.esc(T.dateLabel) + ': ' + TL.esc(prettyDate(st.date)) + '</span>' +
        (T.date2 && st.date2 ? '<span>' + TL.esc(T.date2) + ': ' + TL.esc(prettyDate(st.date2)) + '</span>' : '') + '</div></div>' +
        '<p class="doc-to"><strong>' + T.toLabel + '</strong><br>' + TL.esc(st.cust || '(customer name)') + (st.custAddr ? '<br>' + TL.esc(st.custAddr).replace(/\n/g, '<br>') : '') + '</p>' +
        (T.jobAddress && st.jobAddr ? '<p class="doc-to"><strong>Job address</strong><br>' + TL.esc(st.jobAddr).replace(/\n/g, '<br>') + '</p>' : '') +
        '<div class="doc-scroll"><table class="doc-table"><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th></tr></thead><tbody>' + rows +
        '</tbody>' + ((T.optionalPrice && !c.sub) ? '' : '<tfoot><tr><td colspan="3">Subtotal</td><td class="num">' + TL.esc(money(c.sub)) + '</td></tr>' + tx +
        '<tr class="doc-total"><td colspan="3">Total</td><td class="num">' + TL.esc(money(c.total)) + '</td></tr>' +
        (c.paid ? '<tr><td colspan="3">Paid</td><td class="num">-' + TL.esc(money(c.paid)) + '</td></tr><tr class="doc-total"><td colspan="3">Balance due</td><td class="num">' + TL.esc(money(c.due)) + '</td></tr>' : '') +
        '</tfoot>') + '</table></div>' +
        (st.taxNo ? '<p class="doc-small">' + TL.esc(taxLabel() + ' no. ' + st.taxNo) + '</p>' : '') +
        (T.payment && st.payMethod ? '<p class="doc-small">Paid by: ' + TL.esc(st.payMethod) + '</p>' : '') +
        (T.timeline && st.timeline ? '<p><strong>Timeline</strong><br>' + TL.esc(st.timeline) + '</p>' : '') +
        (st.notes ? '<p><strong>' + T.notesLabel + '</strong><br>' + TL.esc(st.notes).replace(/\n/g, '<br>') + '</p>' : '') +
        (st.terms ? '<p><strong>' + T.termsLabel + '</strong><br>' + TL.esc(st.terms).replace(/\n/g, '<br>') + '</p>' : '') +
        (T.signature ? '<p class="doc-sign">' + T.signature + ': ______________________ Date: ____________</p>' : '') + '</div>';
      g('preview').innerHTML = h;
    }
    function taxLabel() { var j = JUR[st.jur]; return j.us ? 'Tax' : (j.taxes[0][0] === 'HST' ? 'GST/HST' : 'GST/HST'); }

    function persist() {
      saveSaved(st.remember ? { biz: st.biz, phone: st.phone, trade: st.trade, taxNo: st.taxNo, jur: st.jur } : null);
    }
    /* Same "value changed" note as the other tools: a clamped number or a word that became a default. */
    function fieldNote(raw, min, max, dflt, touched) {
      var r = TL.num(raw, min, max), t = String(raw || '').trim();
      if (r.capped) return 'Value changed to stay between ' + TL.fmt(min, 2) + ' and ' + TL.fmt(max, 2) + '.';
      if (r.value === null && touched && /[^\s\-.$,]/.test(t) && !/[0-9]/.test(t)) return 'Not a number, so the value changed to ' + dflt + '.';
      return '';
    }
    function updateNotes() {
      st.items.forEach(function (it, i) {
        var n = g('n' + i); if (!n) return;
        var q = g('q' + i), p = g('p' + i);
        var a = fieldNote(it.qty, 0, 100000, 1, q && q.getAttribute('data-touched') === '1');
        var b = fieldNote(it.price, 0, 10000000, 0, p && p.getAttribute('data-touched') === '1');
        var m = [a && 'Qty: ' + a, b && 'Price: ' + b].filter(Boolean).join(' ');
        n.hidden = !m; n.textContent = m;
        if (q) { if (a) q.setAttribute('aria-invalid', 'true'); else q.removeAttribute('aria-invalid'); }
        if (p) { if (b) p.setAttribute('aria-invalid', 'true'); else p.removeAttribute('aria-invalid'); }
      });
    }
    g('items').addEventListener('focusout', function (e) {
      if (e.target.getAttribute && /^(qty|price)$/.test(e.target.getAttribute('data-k') || '')) { e.target.setAttribute('data-touched', '1'); updateNotes(); }
    });
    function after() { st.taxLabel = taxLabel(); persist(); render(); updateNotes(); updateSms(); }

    var map = { biz: 'biz', phone: 'phone', taxno: 'taxNo', no: 'no', date: 'date', date2: 'date2', cust: 'cust', caddr: 'custAddr', jaddr: 'jobAddr', pay: 'payMethod', paid: 'paid', timeline: 'timeline', notes: 'notes', terms: 'terms', trade: 'trade', color: 'color' };
    Object.keys(map).forEach(function (k) {
      var n = g(k); if (!n) return;
      var ev = (n.tagName === 'SELECT' || n.type === 'date' || n.type === 'color') ? 'change' : 'input';
      n.addEventListener(ev, function () {
        var v = n.value;
        if (/^(biz|phone|taxno|no|cust|timeline)$/.test(k)) v = TL.clean(v, k === 'biz' || k === 'cust' ? 80 : 40);
        else if (/^(caddr|jaddr|notes|terms)$/.test(k)) v = TL.cleanMulti(v, 1500);
        st[map[k]] = v; after();
      });
      if (ev === 'input') n.addEventListener('change', function () { n.dispatchEvent(new Event('input')); });
    });
    g('jur').addEventListener('change', function () { setJur(g('jur').value); renderTaxes(); after(); });
    g('remember').addEventListener('change', function () { st.remember = g('remember').checked; persist(); });
    g('taxes').addEventListener('input', function (e) { var i = e.target.getAttribute('data-tax'); if (i == null) return; st.taxes[+i].rate = e.target.value; after(); });
    g('items').addEventListener('input', function (e) {
      var row = e.target.closest('[data-row]'); if (!row) return;
      st.items[+row.getAttribute('data-row')][e.target.getAttribute('data-k')] = e.target.value; after();
    });
    g('items').addEventListener('click', function (e) {
      var d = e.target.getAttribute('data-del'); if (d == null) return;
      st.items.splice(+d, 1); renderItems(); after();
      var f = g('items').querySelector('input'); if (f) f.focus();
    });
    g('add').addEventListener('click', function () {
      if (st.items.length >= 60) return;
      st.items.push({ desc: '', qty: '1', price: '' }); renderItems(); after();
      var inputs = g('items').querySelectorAll('input[data-k="desc"]'); if (inputs.length) inputs[inputs.length - 1].focus();
    });
    var hb = g('helpers');
    if (hb) hb.addEventListener('click', function (e) {
      var i = e.target.getAttribute('data-help'); if (i == null || st.items.length >= 60) return;
      var d = CHECK_HELPERS[+i][1].replace(/: $/, '');
      if (st.items.length === 1 && !st.items[0].desc && !st.items[0].price) st.items[0].desc = d; else st.items.push({ desc: d, qty: '1', price: '' });
      renderItems(); after();
    });
    var nb = g('nhelp');
    if (nb) nb.addEventListener('click', function (e) {
      var i = e.target.getAttribute('data-nhelp'); if (i == null) return;
      st.notes = (st.notes ? st.notes.replace(/\s+$/, '') + '\n' : '') + NOTE_HELPERS[+i][1]; st.notes = st.notes.slice(0, 1500); g('notes').value = st.notes; after();
    });
    g('logo').addEventListener('change', function () {
      var f = this.files && this.files[0], bad = g('logoerr');
      if (!f) { st.logo = null; bad.hidden = true; after(); return; }
      readLogo(f, function (l) { st.logo = l; bad.hidden = !!l; if (!l) g('logo').value = ''; after(); });
    });
    g('reset').addEventListener('click', function () {
      var keep = { biz: st.biz, phone: st.phone, trade: st.trade, taxNo: st.taxNo, jur: st.jur, color: st.color, logo: st.logo, remember: st.remember };
      var n = parseInt((st.no.match(/(\d+)$/) || [0, 0])[1], 10) || 0;
      st.no = T.prefix + ('00' + Math.min(n + 1, 99999)).slice(-3); st.cust = ''; st.custAddr = ''; st.jobAddr = ''; st.payMethod = ''; st.paid = ''; st.timeline = '';
      st.notes = T.notesDefault; st.terms = T.termsDefault; st.items = [{ desc: '', qty: '1', price: '' }]; st.date = isoDate(new Date());
      st.date2 = T.date2Default ? isoDate(addDays(new Date(), T.date2Default)) : '';
      ['cust', 'caddr', 'jaddr', 'pay', 'paid', 'timeline'].forEach(function (k) { if (g(k)) g(k).value = ''; });
      setVals(); renderItems(); setJur(keep.jur); renderTaxes(); after(); void keep;
    });

    /* downloads */
    function fname() { return (T.file + '-' + st.no.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')).slice(0, 60) + '.pdf'; }
    g('pdf').addEventListener('click', function () {
      var btn = this, err = g('pdferr'); err.hidden = true;
      DB.loadPdf().then(function () {
        var c = compute(), doc = DB.makePdf(T, st, c);
        doc.save(fname());
        downloaded = true; g('after').hidden = false; updateSms();
        track('doc_download', { tool: opt.type + '_builder', doc_type: opt.type, trade: st.trade || 'not_set', province: st.jur, job_size_band: band(c.total) });
      }).catch(function () { err.hidden = false; });
    });
    g('copy').addEventListener('click', function (e) { TL.copy(docText(T, st, compute()), e.currentTarget); });
    g('print').addEventListener('click', function () { window.print(); });
    /* warm the PDF library once the visitor starts typing, so the first click is quick */
    root.addEventListener('input', function once() { root.removeEventListener('input', once); DB.loadPdf().catch(function () {}); });

    /* optional actions (after the file). Phone numbers here are used only to build the link. */
    function smsBody() {
      var c = compute(), first = TL.clean(st.cust, 80).split(' ')[0] || 'there';
      var due = (T.date2 && st.date2) ? ' ' + T.date2 + ': ' + prettyDate(st.date2) + '.' : '';
      return TL.fill(T.sms, { name: first, doc: T.noun, no: st.no, total: money(c.total), biz: st.biz || 'us', due: due }).replace(/\s+/g, ' ').replace(/([^.])\.\.(?!\.)/g, '$1.');
    }
    function updateSms() {
      var a = g('sms'); if (!a) return;
      var ph = (g('sphone').value || '').replace(/[^0-9+]/g, ''), ok = g('consent').checked && ph.replace(/\D/g, '').length >= 10;
      if (ok) { a.href = 'sms:' + ph + '?&body=' + encodeURIComponent(smsBody()); a.setAttribute('aria-disabled', 'false'); }
      else { a.href = '#'; a.setAttribute('aria-disabled', 'true'); }
    }
    g('sphone').addEventListener('input', updateSms); g('consent').addEventListener('change', updateSms);
    g('sms').addEventListener('click', function (e) {
      if (this.getAttribute('aria-disabled') === 'true') { e.preventDefault(); g('sphone').focus(); return; }
      track('doc_text_customer', { tool: opt.type + '_builder', doc_type: opt.type });
    });
    var rm = g('remind');
    if (rm) rm.addEventListener('click', function () {
      var c = compute(), d = isoDate(addDays(new Date(), 7));
      var ics = TL.ics([{ date: d, start: '090000', end: '091500', title: 'Check if invoice ' + st.no + ' is paid', desc: 'Invoice ' + st.no + (st.cust ? ' for ' + st.cust : '') + ', total ' + money(c.total) + '. If it is not paid, follow up with your customer.' }], 'Trueline IT invoice reminder');
      TL.download('invoice-reminder-' + st.no.replace(/[^A-Za-z0-9_-]+/g, '-') + '.ics', ics, 'text/calendar');
      track('doc_reminder', { tool: 'invoice_builder', doc_type: 'invoice' });
    });

    st.taxLabel = taxLabel();
    render();
  };

  window.DB = DB;
})();
