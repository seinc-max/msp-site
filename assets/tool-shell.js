/* Shared page behaviour for every free-tool page (Ben t2236u, 30 Nov 2026).
   1. "Updated" status in the result card header after each change (text, so it works with reduced motion).
   2. "Jump to your result" and "Back to your answers" links (shown on phones and narrow screens only).
   3. Only one orange button per page: later primary buttons turn into quiet ghost buttons.
   Nothing here reads, stores or sends what the visitor types. */
(function () {
  'use strict';
  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }
  ready(function () {
    var areas = document.querySelectorAll('.tool-area');
    if (!areas.length) return;

    /* 2. jump links, one pair per panel/result */
    var n = 0;
    [].forEach.call(areas, function (area) {
      var kids = [].slice.call(area.children), panel = null;
      kids.forEach(function (el) {
        if (el.classList.contains('tool-panel')) panel = el;
        else if (el.classList.contains('tool-result') && panel) {
          n++;
          var rid = el.id || ('tool-result-' + n), pid = panel.id || ('tool-inputs-' + n);
          el.id = rid; panel.id = pid; el.classList.add('tool-jump-target'); panel.classList.add('tool-jump-target');
          var a = document.createElement('a'); a.className = 'tool-jump tool-noprint'; a.href = '#' + rid; a.textContent = 'Jump to your result ↓';
          panel.appendChild(a);
          var b = document.createElement('a'); b.className = 'tool-jump tool-jump-back tool-noprint'; b.href = '#' + pid; b.textContent = '↑ Back to your answers';
          el.insertBefore(b, el.children[1] || null);
          panel = null;
        }
      });
    });

    /* 1. updated status */
    var started = Date.now();
    [].forEach.call(document.querySelectorAll('.tool-result'), function (res) {
      var st = document.createElement('span'); st.className = 'tool-updated tool-noprint'; st.setAttribute('role', 'status'); st.setAttribute('aria-live', 'polite');
      res.appendChild(st);
      var t = null, say = null;
      new MutationObserver(function (list) {
        if (Date.now() - started < 600) return;
        var real = list.some(function (m) {
          var el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
          return el && !el.closest('.tool-updated') && !el.closest('button') && !el.closest('.tl-timer-row') && !el.closest('.tool-jump');
        });
        if (!real) return;
        st.classList.add('is-on'); res.classList.add('is-changed');
        clearTimeout(t); clearTimeout(say);
        st.textContent = 'Updated';
        /* After a short pause, speak the headline figure if the tool has one (screen readers). */
        say = setTimeout(function () {
          var big = res.querySelector('.tool-big');
          if (big && big.textContent.trim()) st.setAttribute('aria-label', 'Updated: ' + big.textContent.trim().replace(/\s+/g, ' '));
          else st.removeAttribute('aria-label');
        }, 700);
        t = setTimeout(function () { st.classList.remove('is-on'); res.classList.remove('is-changed'); st.textContent = ''; st.removeAttribute('aria-label'); }, 1500);
      }).observe(res, { childList: true, subtree: true, characterData: true });
    });

    /* 3b. fold fix: a long how-to paragraph at the top of the input card folds into a short "Help with this step" line. */
    [].forEach.call(document.querySelectorAll('.tool-panel > p.tool-hint'), function (p) {
      if (p.textContent.length < 120 || p.nextElementSibling === null) return;
      var d = document.createElement('details'); d.className = 'tool-hint-fold'; var sm = document.createElement('summary'); sm.textContent = 'Help with this step';
      p.parentNode.insertBefore(d, p); d.appendChild(sm); d.appendChild(p);
    });

    /* 4. fold fix: the trust line sits under the tool, not between the heading and the first box. */
    var trust = document.querySelector('.tool-hero .tool-trust'), after = document.querySelector('.tool-body > .tool-after') || (areas[areas.length - 1].nextSibling);
    if (trust && !document.body.classList.contains('tool-hub') && !document.querySelector('.tool-hub')) {
      var tp = document.createElement('p'); tp.className = 'tool-trust-moved tool-noprint'; tp.textContent = trust.textContent;
      areas[areas.length - 1].parentNode.insertBefore(tp, areas[areas.length - 1].nextSibling);
      trust.hidden = true; trust.setAttribute('aria-hidden', 'true');
    }

    /* 5. print: tool name and date on top, plain footer at the bottom (no phone, no offer). */
    var h1 = document.querySelector('.tool-hero h1');
    [].forEach.call(document.querySelectorAll('.tool-result'), function (res) {
      if (document.querySelector('.doc-sheet')) return;
      var hd = document.createElement('div'); hd.className = 'tool-print-head'; hd.setAttribute('aria-hidden', 'true');
      var ft = document.createElement('p'); ft.className = 'tool-print-foot'; ft.setAttribute('aria-hidden', 'true'); ft.textContent = 'Made with truelineit.com/free-tools';
      res.insertBefore(hd, res.firstChild); res.appendChild(ft);
      function stamp() { hd.innerHTML = '<strong></strong> <span></span>'; hd.firstChild.textContent = h1 ? h1.textContent : 'Free tool'; hd.lastChild.textContent = ' \u00b7 ' + new Date().toLocaleDateString('en-CA'); }
      stamp(); window.addEventListener('beforeprint', stamp);
    });

    /* 3. one orange button per page */
    var prim = [].filter.call(document.querySelectorAll('.tool-main .tool-btn'), function (b) { return !b.classList.contains('tool-btn-ghost') && !b.classList.contains('tool-btn-text'); });
    prim.slice(1).forEach(function (b) { b.classList.add('tool-btn-ghost'); });
  });
})();
