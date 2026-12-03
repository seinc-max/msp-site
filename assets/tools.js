/* Shared engine for the free tools (Ben t2216u, 30 Nov 2026).
   Everything runs in the browser. Nothing is uploaded, stored or sent.

   A tool page supplies a CONFIG (data): fields, data tables, template strings and a small
   build(values, ctx) function that returns result blocks. This file does the rest:
   form rendering, input cleaning (blank, 0 and huge numbers), result blocks with
   copy / download (.txt, .csv, .ics, QR as SVG or PNG) / print, and a read-aloud timer.

   A new audience, province or state is a new entry in a page's config data, not a new page.
   Use: TL.mount({ form: '#tool-form', out: '#tool-out', fields: [...], build: function (v, ctx) {...} }). */
(function () {
  'use strict';
  var TL = window.TL || {};

  /* ---------- small helpers ---------- */
  TL.esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  TL.fmt = function (n, digits) {
    if (n == null || !isFinite(n)) return '';
    return new Intl.NumberFormat('en-CA', { maximumFractionDigits: digits == null ? 0 : digits, minimumFractionDigits: digits == null ? 0 : digits }).format(n);
  };
  TL.money = function (n, digits) {
    if (n == null || !isFinite(n)) return '';
    return '$' + TL.fmt(n, digits == null ? 2 : digits);
  };
  TL.or = function (value, placeholder) { return value ? value : placeholder; };
  TL.clean = function (s, max) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || 120); };
  TL.cleanMulti = function (s, max) {
    return String(s == null ? '' : s).replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max || 2000);
  };
  TL.num = function (raw, min, max) {
    var s = String(raw == null ? '' : raw).replace(/[^0-9.\-]/g, '');
    if (s === '' || s === '-' || s === '.') return { value: null, capped: false };
    var n = parseFloat(s);
    if (!isFinite(n)) return { value: null, capped: false };
    var capped = false;
    if (min != null && n < min) { n = min; capped = true; }
    if (max != null && n > max) { n = max; capped = true; }
    return { value: n, capped: capped };
  };

  /* Template strings: {name} fills a value; {?name}...{/name} shows when the value is set;
     {!name}...{/name} shows when it is empty. Values are plain text (the caller escapes for HTML). */
  TL.fill = function (tpl, vars) {
    var out = String(tpl), prev, guard = 0;
    do {
      prev = out;
      out = out.replace(/\{\?(\w+)\}([\s\S]*?)\{\/\1\}/g, function (m, k, body) { return vars[k] ? body : ''; });
      out = out.replace(/\{!(\w+)\}([\s\S]*?)\{\/\1\}/g, function (m, k, body) { return vars[k] ? '' : body; });
      guard++;
    } while (out !== prev && guard < 12);
    out = out.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? '' : String(vars[k]); });
    return out.replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' ').replace(/ ([,.;:!?])/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
  };

  TL.words = function (text) {
    var m = String(text || '').trim().match(/\S+/g);
    return m ? m.length : 0;
  };
  /* Spoken pace used for the read-aloud estimate: 2.5 words a second (about 150 a minute). */
  TL.PACE = 2.5;
  TL.seconds = function (text) { return Math.round(TL.words(text) / TL.PACE); };

  /* SMS segments. GSM-7 text fits 160 characters in one segment (153 per segment when joined).
     Any other character switches the whole message to UCS-2: 70 per segment (67 when joined). */
  var GSM = '@\u00a3$\u00a5\u00e8\u00e9\u00f9\u00ec\u00f2\u00c7\n\u00d8\u00f8\r\u00c5\u00e5\u0394_\u03a6\u0393\u039b\u03a9\u03a0\u03a8\u03a3\u0398\u039e\u00c6\u00e6\u00df\u00c9 !"#\u00a4%&\'()*+,-./0123456789:;<=>?\u00a1ABCDEFGHIJKLMNOPQRSTUVWXYZ\u00c4\u00d6\u00d1\u00dc\u00a7\u00bfabcdefghijklmnopqrstuvwxyz\u00e4\u00f6\u00f1\u00fc\u00e0';
  var GSM_EXT = '^{}\\[~]|\u20ac';
  TL.sms = function (text) {
    var s = String(text || ''), units = 0, gsm = true, i, ch;
    for (i = 0; i < s.length; i++) {
      ch = s.charAt(i);
      if (GSM.indexOf(ch) >= 0) units += 1;
      else if (GSM_EXT.indexOf(ch) >= 0) units += 2;
      else { gsm = false; break; }
    }
    var chars = Array.from(s).length, single, multi;
    if (gsm) { single = 160; multi = 153; } else { units = s.length; single = 70; multi = 67; }
    var segments = units === 0 ? 0 : (units <= single ? 1 : Math.ceil(units / multi));
    return { chars: chars, units: units, encoding: gsm ? 'GSM-7' : 'UCS-2', segments: segments, perSegment: units <= single ? single : multi };
  };

  /* ---------- copy / download / print ---------- */
  TL.copy = function (text, btn) {
    var label = btn ? (btn.getAttribute('data-label') || btn.textContent) : '';
    if (btn) { btn.setAttribute('data-label', label); btn.setAttribute('aria-live', 'polite'); }
    function done(ok) {
      if (!btn) return;
      btn.textContent = ok ? 'Copied \u2713' : 'Select the text and press Ctrl+C';
      if (ok) { btn.classList.add('is-done'); }
      setTimeout(function () { btn.textContent = label; btn.classList.remove('is-done'); }, 2200);
    }
    function fallback() {
      var t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(t); done(ok);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else { fallback(); }
  };

  /* Copy a table so it pastes as a table in email and Word (HTML plus plain text). Falls back to plain text. */
  TL.parseCsv = function (csv) {
    var rows = [], row = [], cell = '', q = false, i, ch, t = String(csv || '');
    for (i = 0; i < t.length; i++) {
      ch = t.charAt(i);
      if (q) { if (ch === '"' && t.charAt(i + 1) === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t.charAt(i + 1) === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  };
  TL.copyTable = function (csv, btn) {
    var rows = TL.parseCsv(csv), plain = rows.map(function (r) { return r.join('\t'); }).join('\n');
    var html = '<table border="1" cellpadding="4" style="border-collapse:collapse">' + rows.map(function (r, i) {
      return '<tr>' + r.map(function (c) { return '<' + (i ? 'td' : 'th') + '>' + TL.esc(c) + '</' + (i ? 'td' : 'th') + '>'; }).join('') + '</tr>';
    }).join('') + '</table>';
    if (navigator.clipboard && window.ClipboardItem && window.isSecureContext) {
      var label = btn.getAttribute('data-label') || btn.textContent; btn.setAttribute('data-label', label);
      navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })]).then(function () {
        btn.textContent = 'Copied ✓'; btn.classList.add('is-done');
        setTimeout(function () { btn.textContent = label; btn.classList.remove('is-done'); }, 2200);
      }, function () { TL.copy(plain, btn); });
    } else { TL.copy(plain, btn); }
  };
  /* Share sheet on phones that have one. The text is only passed to the visitor's own share sheet. */
  TL.canShare = !!(navigator.share);
  TL.share = function (title, text, btn) {
    if (!navigator.share) return TL.copy(text, btn);
    navigator.share({ title: title, text: text }).catch(function () {});
  };
  TL.download = function (name, content, mime) {
    var blob = content instanceof Blob ? content : new Blob([content], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  };

  /* CSV with quotes, and a guard so a cell that starts with = + - @ is not run as a formula. */
  TL.csv = function (rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var s = cell == null ? '' : String(cell);
        if (typeof cell === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
        return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n') + '\r\n';
  };

  /* Calendar file (.ics). Events use floating local time, so they show at the same clock time anywhere. */
  function icsEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function icsFold(line) {
    var out = [], i = 0;
    while (line.length - i > 72) { out.push(line.substr(i, 72)); i += 72; }
    out.push(line.substr(i));
    return out.join('\r\n ');
  }
  TL.ics = function (events, prodId) {
    var now = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    var stamp = now.getUTCFullYear() + p(now.getUTCMonth() + 1) + p(now.getUTCDate()) + 'T' + p(now.getUTCHours()) + p(now.getUTCMinutes()) + p(now.getUTCSeconds()) + 'Z';
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + (prodId || 'Trueline IT free tools') + '//EN', 'CALSCALE:GREGORIAN'];
    events.forEach(function (e, i) {
      var d = e.date.replace(/-/g, '');
      lines.push('BEGIN:VEVENT', 'UID:' + stamp + '-' + i + '@truelineit.com', 'DTSTAMP:' + stamp,
        'DTSTART:' + d + 'T' + (e.start || '090000'), 'DTEND:' + d + 'T' + (e.end || '091500'),
        icsFold('SUMMARY:' + icsEsc(e.title)), icsFold('DESCRIPTION:' + icsEsc(e.desc)), 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  };

  /* QR codes are made here, in the page, with the small MIT-licensed library in /assets/qrcode.js. */
  TL.qr = function (text) {
    if (typeof qrcode !== 'function' || !text || text.length > 900) return null;
    try { var q = qrcode(0, 'M'); q.addData(text); q.make(); return q; } catch (e) { return null; }
  };
  TL.qrSvg = function (text, px) {
    var q = TL.qr(text); if (!q) return '';
    var n = q.getModuleCount(), m = 4, size = n + m * 2, d = '', r, c;
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '"' + (px ? ' width="' + px + '" height="' + px + '"' : '') +
      ' shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  };
  TL.qrPng = function (text, px, cb) {
    var q = TL.qr(text); if (!q) return;
    var n = q.getModuleCount(), m = 4, size = n + m * 2, cell = Math.max(1, Math.floor((px || 1000) / size));
    var cv = document.createElement('canvas'); cv.width = cv.height = size * cell;
    var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + m) * cell, (r + m) * cell, cell, cell);
    cv.toBlob(function (b) { if (b) cb(b); }, 'image/png');
  };

  /* Print one block, or everything. Page size is set only for the print job. */
  TL.print = function (blockEl, pageSize) {
    var body = document.body, style = document.getElementById('tl-page-style');
    if (!style) { style = document.createElement('style'); style.id = 'tl-page-style'; document.head.appendChild(style); }
    style.textContent = pageSize === 'a4' ? '@page{size:A4;margin:12mm}' : (pageSize === 'letter' ? '@page{size:letter;margin:0.5in}' : '');
    if (blockEl) { body.classList.add('tl-print-one'); blockEl.classList.add('tl-print-target'); }
    function cleanup() {
      body.classList.remove('tl-print-one');
      var t = document.querySelectorAll('.tl-print-target');
      for (var i = 0; i < t.length; i++) t[i].classList.remove('tl-print-target');
      style.textContent = '';
      window.removeEventListener('afterprint', cleanup);
    }
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(function () { if (!window.matchMedia || !window.matchMedia('print').matches) cleanup(); }, 1500);
  };

  /* ---------- the mount: form + result blocks ---------- */
  function optHtml(o, sel) { return '<option value="' + TL.esc(o.v) + '"' + (o.v === sel ? ' selected' : '') + '>' + TL.esc(o.l) + '</option>'; }

  /* Input hints by field id (keyboard, autofill, capitals). A field can override with f.attrs. */
  var ATTRS = {
    biz: ' autocomplete="organization" autocapitalize="words"', org: ' autocomplete="organization" autocapitalize="words"',
    me: ' autocomplete="given-name" autocapitalize="words"', sender: ' autocomplete="given-name" autocapitalize="words"', first: ' autocomplete="off" autocapitalize="words"',
    link: ' inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"', emnum: ' inputmode="tel" autocomplete="tel"'
  };
  function fieldHtml(f, uid) {
    var id = uid + '-' + f.id, hint = f.hint ? '<p class="tool-hint" id="' + id + '-h">' + TL.esc(f.hint) + '</p>' : '';
    var cap = f.type === 'number' ? '<p class="tool-hint tl-cap" id="' + id + '-cap" role="alert" hidden></p>' : '';
    var desc = f.hint ? ' aria-describedby="' + id + '-h"' : '';
    var h = '<div class="tool-field" data-field="' + f.id + '">';
    if (f.type === 'radio' || f.type === 'checks') {
      h = '<fieldset class="tool-q" data-field="' + f.id + '"><legend>' + TL.esc(f.label) + '</legend><div class="tool-options">';
      (f.options || []).forEach(function (o, i) {
        var on = f.type === 'radio' ? o.v === f.value : (f.value || []).indexOf(o.v) >= 0;
        h += '<label class="tool-option"><input type="' + (f.type === 'radio' ? 'radio' : 'checkbox') + '" name="' + id + '" value="' + TL.esc(o.v) + '"' + (on ? ' checked' : '') + '> <span>' + TL.esc(o.l) + '</span></label>';
      });
      return h + '</div>' + hint + '</fieldset>';
    }
    if (f.type === 'check') {
      return '<div class="tool-field" data-field="' + f.id + '"><label class="tool-check"><input type="checkbox" id="' + id + '"' + (f.value ? ' checked' : '') + '> <span>' + TL.esc(f.label) + '</span></label>' + hint + '</div>';
    }
    var label = f.label, unit = '', unitWord = '', um = f.type === 'number' ? /\s*\(([$%])\)\s*$/.exec(label) : null;
    if (um) { unit = um[1]; unitWord = unit === '$' ? 'in dollars' : 'in percent'; label = label.slice(0, um.index); h = '<div class="tool-field' + (unit === '%' ? ' is-pct' : '') + '" data-field="' + f.id + '">'; }
    h += '<label for="' + id + '">' + TL.esc(label) + (unit ? ' <span class="sr-only">' + unitWord + '</span>' : '') + '</label>';
    var extra = f.attrs != null ? f.attrs : (ATTRS[f.id] || '');
    if (f.type === 'select') {
      h += '<select id="' + id + '"' + desc + '>' + (f.options || []).map(function (o) { return optHtml(o, f.value); }).join('') + '</select>';
    } else if (f.type === 'textarea') {
      h += '<textarea id="' + id + '" rows="' + (f.rows || 6) + '" maxlength="' + (f.maxlength || 2000) + '" autocapitalize="sentences"' + desc + (f.placeholder ? ' placeholder="' + TL.esc(f.placeholder) + '"' : '') + '>' + TL.esc(f.value || '') + '</textarea>';
    } else if (f.type === 'number') {
      var inp = '<input type="text" inputmode="decimal" autocomplete="off" id="' + id + '" value="' + TL.esc(f.value == null ? '' : f.value) + '"' + desc + (f.placeholder ? ' placeholder="' + TL.esc(f.placeholder) + '"' : '') + '>';
      h += unit ? '<div class="tool-unit-wrap is-num">' + inp + '<span class="tool-unit" aria-hidden="true">' + unit + '</span></div>' : inp;
    } else if (f.type === 'date') {
      h += '<input type="date" id="' + id + '" value="' + TL.esc(f.value || '') + '"' + desc + '>';
    } else {
      h += '<input type="text"' + (extra || ' autocomplete="off"') + ' id="' + id + '" maxlength="' + (f.maxlength || 80) + '" value="' + TL.esc(f.value || '') + '"' + desc + (f.placeholder ? ' placeholder="' + TL.esc(f.placeholder) + '"' : '') + '>';
    }
    return h + hint + cap + '</div>';
  }

  var mountCount = 0;
  TL.blockHtml = function (b, i, uid, st) {
      var leadCopy = b.text && !st.leadDone; if (leadCopy) st.leadDone = true;
      var h = '<div class="tool-block' + (b.className ? ' ' + b.className : '') + '" data-block="' + i + '"' + (b.id ? ' id="' + uid + '-' + b.id + '"' : '') + '>';
      h += '<h3>' + TL.esc(b.title) + '</h3>';
      if (b.note) h += '<p class="tool-meta">' + TL.esc(b.note) + '</p>';
      if (b.timer) h += '<p class="tool-meta tool-noprint tl-timer-row" data-timer="' + i + '"><span class="tl-est">' + b.timer.words + ' words: about ' + b.timer.seconds + ' seconds read aloud.</span> <span class="tl-flag ' + (b.timer.seconds > b.timer.target ? 'is-long' : 'is-ok') + '">' + (b.timer.seconds > b.timer.target ? 'Over ' + b.timer.target + ' seconds. Trim it.' : 'Under ' + b.timer.target + ' seconds.') + '</span></p>';
      h += b.html ? '<div class="tool-block-body">' + b.html + '</div>' : '<div class="tool-msg tool-block-body">' + TL.esc(b.text || '') + '</div>';
      h += '<div class="tool-actions tool-noprint">';
      if (b.text) h += '<button type="button" class="tool-btn' + (leadCopy ? '' : ' tool-btn-ghost') + '" data-act="copy" data-i="' + i + '">Copy</button><button type="button" class="tool-btn tool-btn-ghost" data-act="txt" data-i="' + i + '">Download text</button>';
      if (b.text && TL.canShare) h += '<button type="button" class="tool-btn tool-btn-ghost" data-act="share" data-i="' + i + '">Share</button>';
      if (b.csv) h += '<button type="button" class="tool-btn tool-btn-ghost" data-act="copytable" data-i="' + i + '">Copy for email or Word</button>';
      if (b.csv) h += '<button type="button" class="tool-btn tool-btn-ghost" data-act="csv" data-i="' + i + '">Download CSV</button>';
      if (b.ics) h += '<button type="button" class="tool-btn tool-btn-ghost" data-act="ics" data-i="' + i + '">Download calendar file</button>';
      if (b.htmlFile) h += '<button type="button" class="tool-btn tool-btn-ghost" data-act="htmlfile" data-i="' + i + '">Download as web page</button>';
      if (b.qr) h += '<button type="button" class="tool-btn tool-btn-ghost" data-act="qrsvg" data-i="' + i + '">Download QR (SVG)</button><button type="button" class="tool-btn tool-btn-ghost" data-act="qrpng" data-i="' + i + '">Download QR (PNG)</button>';
      if (b.timer) h += '<button type="button" class="tool-btn tool-btn-ghost" data-act="timer" data-i="' + i + '">Start read-aloud timer</button>';
      if (b.print !== false) h += '<button type="button" class="tool-btn tool-btn-ghost" data-act="print" data-i="' + i + '">Print or save as PDF</button>';
      return h + '</div></div>';
    };

  /* Result markup, shared by the browser (TL.mount) and the build (static example). */
  TL.resultHtml = function (res, uid, st) {
    var blocks = res.blocks || [];
      var h = '';
      if (res.summary) h += '<div class="tool-summary">' + res.summary + '</div>';
      if (res.warnings && res.warnings.length) h += '<ul class="tool-warn">' + res.warnings.map(function (w) { return '<li>' + TL.esc(w) + '</li>'; }).join('') + '</ul>';
      h += blocks.map(function (b, i) { return TL.blockHtml(b, i, uid, st); }).join('');
      if (!blocks.length && !res.summary) h += '<div class="tool-empty"><p>Nothing to show yet. <a href="#" data-focus="first">Start with the first empty box</a> and your result will appear here.</p></div>';
      if (blocks.length) h += '<div class="tool-actions tool-noprint tool-all"><button type="button" class="tool-btn tool-btn-ghost" data-act="copyall">Copy everything</button><button type="button" class="tool-btn tool-btn-text" data-act="txtall">Download everything (.txt)</button><button type="button" class="tool-btn tool-btn-text" data-act="printall">Print or save as PDF</button></div>';
    return h;
  };

  TL.mount = function (cfg) {
    var formEl = document.querySelector(cfg.form), outEl = document.querySelector(cfg.out);
    if (!formEl || !outEl) return null;
    var uid = 'tl' + (++mountCount), blocks = [], timerId = null, edited = false, st = { leadDone: false };

    /* Input card header: step badge + heading on the left, Reset on the right, the example pill on its own line below.
       If the page has no panel heading, Reset and the pill stay under the fields as before. */
    var panel = formEl.closest ? formEl.closest('.tool-panel') : null, ph = panel ? panel.querySelector(':scope > h2') : null, root = formEl, resetHtml = '<button type="button" class="tool-btn tool-btn-text tool-reset" data-act="reset">' + TL.esc(cfg.resetLabel || 'Reset') + '</button>',
      pillHtml = cfg.exampleNote ? '<span class="tool-example" data-example>' + TL.esc(cfg.exampleNote) + '</span>' : '';
    formEl.innerHTML = cfg.fields.map(function (f) { return fieldHtml(f, uid); }).join('') +
      (ph ? '' : '<div class="tool-actions tool-noprint">' + resetHtml + pillHtml + '</div>');
    if (ph) {
      root = panel;
      var head = document.createElement('div'); head.className = 'tool-card-head tool-noprint';
      ph.parentNode.insertBefore(head, ph); head.appendChild(ph); head.insertAdjacentHTML('beforeend', resetHtml);
      if (pillHtml) head.insertAdjacentHTML('afterend', '<div class="tool-pill-row tool-noprint">' + pillHtml + '</div>');
    }

    function read() {
      var v = {};
      cfg.fields.forEach(function (f) {
        var wrap = formEl.querySelector('[data-field="' + f.id + '"]'), id = uid + '-' + f.id, el;
        if (f.type === 'radio') {
          el = wrap.querySelector('input:checked'); v[f.id] = el ? el.value : (f.value || '');
        } else if (f.type === 'checks') {
          v[f.id] = [].slice.call(wrap.querySelectorAll('input:checked')).map(function (x) { return x.value; });
        } else if (f.type === 'check') {
          v[f.id] = document.getElementById(id).checked;
        } else if (f.type === 'number') {
          var r = TL.num(document.getElementById(id).value, f.min == null ? 0 : f.min, f.max == null ? 1e9 : f.max);
          v[f.id] = r.value;
          var capEl = document.getElementById(id + '-cap'), numEl = document.getElementById(id), rawTxt = numEl.value.trim();
          /* Not a number at all (letters only): say so after the visitor leaves the box, never on first focus. */
          var notNum = r.value === null && /[^\s\-.$,]/.test(rawTxt) && !/[0-9]/.test(rawTxt) && numEl.getAttribute('data-touched') === '1';
          if (capEl) {
            capEl.hidden = !(r.capped || notNum);
            capEl.textContent = r.capped ? 'Value changed to stay between ' + TL.fmt(f.min == null ? 0 : f.min, 2) + ' and ' + TL.fmt(f.max == null ? 1e9 : f.max, 2) + '.' : (notNum ? 'Enter a number, for example 25.' : '');
          }
          if (r.capped || notNum) numEl.setAttribute('aria-invalid', 'true'); else numEl.removeAttribute('aria-invalid');
        } else if (f.type === 'textarea') {
          v[f.id] = TL.cleanMulti(document.getElementById(id).value, f.maxlength || 2000);
        } else if (f.type === 'select' || f.type === 'date') {
          v[f.id] = document.getElementById(id).value;
        } else {
          v[f.id] = TL.clean(document.getElementById(id).value, f.maxlength || 80);
        }
        if (f.showIf) wrap.hidden = !f.showIf(v);
      });
      return v;
    }

    function blockHtml(b, i) { return TL.blockHtml(b, i, uid, st); }

    function allText() {
      return blocks.filter(function (b) { return b.text; }).map(function (b) { return b.title.toUpperCase() + '\n' + b.text; }).join('\n\n----------\n\n') + '\n';
    }

    function render() {
      stopTimer();
      var v = read(), res = cfg.build(v, { fill: TL.fill, TL: TL }) || {}; st.leadDone = false;
      blocks = res.blocks || [];
      var h = TL.resultHtml(res, uid, st);
      var ae = document.activeElement, keep = ae && outEl.contains(ae) && ae.getAttribute ? [ae.getAttribute('data-act'), ae.getAttribute('data-i')] : null;
      outEl.innerHTML = h;
      if (keep && keep[0]) { var again = outEl.querySelector('[data-act="' + keep[0] + '"]' + (keep[1] != null ? '[data-i="' + keep[1] + '"]' : '')); if (again) again.focus(); }
      var ex = root.querySelector('[data-example]'); if (ex) ex.hidden = edited;
    }

    function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

    outEl.addEventListener('click', function (e) {
      var fl = e.target.closest ? e.target.closest('[data-focus]') : null;
      if (fl) {
        e.preventDefault();
        var cand = [].slice.call(formEl.querySelectorAll('input[type="text"],textarea,select')).filter(function (x) { return !x.closest('[hidden]'); });
        var target = cand.filter(function (x) { return !x.value; })[0] || cand[0]; if (target) target.focus();
        return;
      }
      var btn = e.target.closest ? e.target.closest('[data-act]') : null; if (!btn) return;
      var act = btn.getAttribute('data-act'), i = parseInt(btn.getAttribute('data-i'), 10), b = blocks[i], base = cfg.filename || 'trueline-tool';
      if (act === 'copyall') return TL.copy(allText(), btn);
      if (act === 'txtall') return TL.download(base + '.txt', allText(), 'text/plain');
      if (act === 'printall') return TL.print(null, cfg.pageSize);
      if (!b) return;
      var el = outEl.querySelector('[data-block="' + i + '"]');
      if (act === 'copy') TL.copy(b.text, btn);
      else if (act === 'txt') TL.download((b.file || base + '-' + b.id) + '.txt', b.title + '\n\n' + b.text + '\n', 'text/plain');
      else if (act === 'share') TL.share(b.title, b.text, btn);
      else if (act === 'copytable') TL.copyTable(b.csv, btn);
      else if (act === 'csv') TL.download((b.file || base + '-' + b.id) + '.csv', b.csv, 'text/csv');
      else if (act === 'ics') TL.download((b.file || base + '-' + b.id) + '.ics', b.ics, 'text/calendar');
      else if (act === 'htmlfile') TL.download((b.file || base + '-' + b.id) + '.html', b.htmlFile, 'text/html');
      else if (act === 'qrsvg') TL.download((b.file || base + '-qr') + '.svg', TL.qrSvg(b.qr, 600), 'image/svg+xml');
      else if (act === 'qrpng') TL.qrPng(b.qr, 1000, function (blob) { TL.download((b.file || base + '-qr') + '.png', blob); });
      else if (act === 'print') TL.print(el, b.pageSize || cfg.pageSize);
      else if (act === 'timer') {
        if (timerId) { stopTimer(); btn.textContent = 'Start read-aloud timer'; return; }
        var t0 = Date.now(), row = outEl.querySelector('[data-timer="' + i + '"] .tl-est'), orig = row.textContent;
        btn.textContent = 'Stop timer';
        timerId = setInterval(function () {
          var s = (Date.now() - t0) / 1000;
          row.textContent = 'Timer: ' + s.toFixed(1) + ' seconds (goal: under ' + b.timer.target + ').';
          if (s > 120) { stopTimer(); btn.textContent = 'Start read-aloud timer'; row.textContent = orig; }
        }, 100);
      }
    });


    /* ---------- examples, remember on this device (opt-in), copy link to answers (opt-in) ----------
       Saved answers stay in this browser (localStorage) and are never sent anywhere. */
    function getState() {
      var st = {};
      cfg.fields.forEach(function (f) {
        var wrap = formEl.querySelector('[data-field="' + f.id + '"]'), id = uid + '-' + f.id;
        if (f.type === 'radio') { var r = wrap.querySelector('input:checked'); st[f.id] = r ? r.value : ''; }
        else if (f.type === 'checks') st[f.id] = [].slice.call(wrap.querySelectorAll('input:checked')).map(function (x) { return x.value; });
        else if (f.type === 'check') st[f.id] = document.getElementById(id).checked;
        else st[f.id] = document.getElementById(id).value;
      });
      return st;
    }
    function setState(st) {
      cfg.fields.forEach(function (f) {
        if (!(f.id in st)) return;
        var wrap = formEl.querySelector('[data-field="' + f.id + '"]'), id = uid + '-' + f.id, v = st[f.id];
        if (f.type === 'radio') [].forEach.call(wrap.querySelectorAll('input'), function (x) { x.checked = x.value === v; });
        else if (f.type === 'checks') [].forEach.call(wrap.querySelectorAll('input'), function (x) { x.checked = (v || []).indexOf(x.value) >= 0; });
        else if (f.type === 'check') document.getElementById(id).checked = !!v;
        else document.getElementById(id).value = v == null ? '' : v;
      });
    }
    var key = 'tl:' + location.pathname, hasLS = false;
    try { localStorage.setItem('tl:t', '1'); localStorage.removeItem('tl:t'); hasLS = true; } catch (e) { hasLS = false; }
    var wantRemember = cfg.remember !== false && hasLS, wantLink = cfg.shareLink === true, examples = cfg.examples || [];
    var remBox = null;
    if (wantRemember || wantLink || examples.length) {
      var ex = document.createElement('div'); ex.className = 'tool-extras tool-noprint';
      var xh = '';
      examples.forEach(function (e, i) { xh += '<button type="button" class="tool-btn tool-btn-ghost" data-extra="example" data-i="' + i + '">Try an example: ' + TL.esc(e.label) + '</button>'; });
      if (wantLink) xh += '<button type="button" class="tool-btn tool-btn-ghost" data-extra="link">Copy link to these answers</button>';
      if (wantRemember) xh += '<label class="tool-remember"><input type="checkbox" data-extra="remember"> <span>Remember my answers on this device</span></label>';
      if (wantRemember || wantLink) xh += '<p class="tool-extras-note">' + (wantRemember ? 'Saved only in this browser. Nothing is sent to us. ' : '') + (wantLink ? 'A shared link contains what you typed.' : '') + '</p>';
      ex.innerHTML = xh;
      formEl.parentNode.insertBefore(ex, formEl.nextSibling);
      remBox = ex.querySelector('[data-extra="remember"]');
      ex.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('button[data-extra]') : null; if (!b) return;
        if (b.getAttribute('data-extra') === 'example') { setState(examples[parseInt(b.getAttribute('data-i'), 10)].values || {}); edited = true; render(); persist(); }
        else if (b.getAttribute('data-extra') === 'link') {
          var enc = ''; try { enc = encodeURIComponent(JSON.stringify(getState())); } catch (er) { enc = ''; }
          var url = location.origin + location.pathname + '#a=' + enc;
          if (enc.length > 1500) { b.textContent = 'Too many answers to fit in a link'; setTimeout(function () { b.textContent = 'Copy link to these answers'; }, 2500); }
          else TL.copy(url, b);
        }
      });
      if (remBox) remBox.addEventListener('change', function () {
        if (remBox.checked) persist(); else { try { localStorage.removeItem(key); } catch (er) {} }
      });
    }
    function persist() {
      if (!remBox || !remBox.checked) return;
      try { localStorage.setItem(key, JSON.stringify({ v: getState() })); } catch (er) {}
    }
    if (wantLink && /^#a=/.test(location.hash)) {
      try { var hs = JSON.parse(decodeURIComponent(location.hash.slice(3))); if (hs && typeof hs === 'object') { setState(hs); edited = true; } } catch (er) {}
    } else if (remBox) {
      try { var sv = JSON.parse(localStorage.getItem(key) || 'null'); if (sv && sv.v) { setState(sv.v); remBox.checked = true; edited = true; } } catch (er) {}
    }

    function onChange(e) {
      // Typing already re-rendered on each keystroke. A text box's later change event (fired when it loses focus)
      // must not re-render, or it would replace the button the user is clicking and the click would be lost.
      var t = e && e.target, isText = t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && (t.type === 'text' || t.type === 'search')));
      if (e && e.type === 'change' && isText) return;
      edited = true;
      render();
      persist();
    }
    formEl.addEventListener('focusout', function (e) {
      var t = e.target; if (t && t.tagName === 'INPUT' && t.type === 'text') { t.setAttribute('data-touched', '1'); var rv = t.value.trim(); if (t.getAttribute('inputmode') === 'decimal' && rv && !/[0-9]/.test(rv)) render(); }
    });
    formEl.addEventListener('input', onChange);
    formEl.addEventListener('change', onChange);
    root.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-act="reset"]') : null; if (!btn) return;
      cfg.fields.forEach(function (f) {
        var wrap = formEl.querySelector('[data-field="' + f.id + '"]'), id = uid + '-' + f.id;
        if (f.type === 'radio') [].forEach.call(wrap.querySelectorAll('input'), function (x) { x.checked = x.value === f.value; });
        else if (f.type === 'checks') [].forEach.call(wrap.querySelectorAll('input'), function (x) { x.checked = (f.value || []).indexOf(x.value) >= 0; });
        else if (f.type === 'check') document.getElementById(id).checked = !!f.value;
        else document.getElementById(id).value = f.value == null ? '' : f.value;
      });
      edited = false; render(); persist();
    });
    render();
    return { render: render };
  };

  window.TL = TL;
})();
