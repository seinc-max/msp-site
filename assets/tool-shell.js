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
          panel.insertBefore(a, panel.firstChild);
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
      var t = null;
      new MutationObserver(function (list) {
        if (Date.now() - started < 600) return;
        var real = list.some(function (m) {
          var el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
          return el && !el.closest('.tool-updated') && !el.closest('button') && !el.closest('.tl-timer-row') && !el.closest('.tool-jump');
        });
        if (!real) return;
        st.textContent = 'Updated'; st.classList.add('is-on');
        clearTimeout(t); t = setTimeout(function () { st.classList.remove('is-on'); st.textContent = ''; }, 1500);
      }).observe(res, { childList: true, subtree: true, characterData: true });
    });

    /* 3. one orange button per page */
    var prim = [].filter.call(document.querySelectorAll('.tool-main .tool-btn'), function (b) { return !b.classList.contains('tool-btn-ghost') && !b.classList.contains('tool-btn-text'); });
    prim.slice(1).forEach(function (b) { b.classList.add('tool-btn-ghost'); });
  });
})();
