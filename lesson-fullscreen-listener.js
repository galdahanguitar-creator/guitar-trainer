/* Guitar trainer: full screen. The trainer (fullscreen.js) asks the lesson page to lift its frame
   over the whole window. Goes in the hidden HTML widget 5abfc6e of lesson template 234232. */
(function () {
  var ORIGIN = 'https://galdahanguitar-creator.github.io';
  var cur = null, saved = [], pushed = false;

  var st = document.createElement('style');
  st.textContent =
    'iframe.solfs{position:fixed!important;top:0!important;left:0!important;right:0!important;bottom:0!important;' +
    'width:100vw!important;max-width:none!important;height:100vh!important;height:100dvh!important;' +
    'margin:0!important;border:0!important;z-index:2147483000!important;background:#fff!important}' +
    'html.solfs-on,html.solfs-on body{overflow:hidden!important}' +
    'html.solfs-on #wpadminbar{display:none!important}';
  document.head.appendChild(st);

  function frameOf(win) {
    return Array.prototype.find.call(document.querySelectorAll('iframe'), function (x) { return x.contentWindow === win; });
  }
  function tell(f, on) { try { f.contentWindow.postMessage({ type: 'solima-fullscreen-state', on: on }, ORIGIN); } catch (e) {} }

  // an ancestor with a transform/filter (or its own stacking order) would trap a fixed frame: undo it while open
  function freeAncestors(f) {
    for (var el = f.parentElement; el && el !== document.body; el = el.parentElement) {
      var cs = getComputedStyle(el);
      if (cs.transform !== 'none' || cs.filter !== 'none' || cs.perspective !== 'none' || cs.contain !== 'none' ||
          cs.willChange.indexOf('transform') >= 0 || (cs.position !== 'static' && cs.zIndex !== 'auto')) {
        saved.push([el, el.getAttribute('style')]);
        el.style.setProperty('transform', 'none', 'important');
        el.style.setProperty('filter', 'none', 'important');
        el.style.setProperty('perspective', 'none', 'important');
        el.style.setProperty('contain', 'none', 'important');
        el.style.setProperty('will-change', 'auto', 'important');
        if (cs.position !== 'static') el.style.setProperty('z-index', '2147483000', 'important');
      }
    }
  }
  function restoreAncestors() {
    saved.forEach(function (s) { if (s[1] === null) s[0].removeAttribute('style'); else s[0].setAttribute('style', s[1]); });
    saved = [];
  }

  function open(f) {
    if (cur) close(true);
    cur = f;
    cur.dataset.solfsY = window.pageYOffset;
    freeAncestors(f);
    f.classList.add('solfs');
    document.documentElement.classList.add('solfs-on');
    try { history.pushState({ solfs: 1 }, ''); pushed = true; } catch (e) {}   // phone "back" leaves full screen
    tell(f, true);
  }
  function close(fromPop) {
    if (!cur) return;
    var f = cur; cur = null;
    f.classList.remove('solfs');
    document.documentElement.classList.remove('solfs-on');
    restoreAncestors();
    window.scrollTo(0, +f.dataset.solfsY || 0);
    if (pushed && !fromPop) { pushed = false; history.back(); }
    pushed = false;
    tell(f, false);
  }

  window.addEventListener('message', function (e) {
    if (e.origin !== ORIGIN) return;
    var d = e.data || {};
    if (d.type !== 'solima-hello' && d.type !== 'solima-fullscreen') return;
    var f = frameOf(e.source); if (!f) return;
    if (d.type === 'solima-hello') { e.source.postMessage({ type: 'solima-fullscreen-ready' }, e.origin); return; }
    if (d.on) open(f); else if (cur === f) close(false);
  });
  window.addEventListener('popstate', function () { if (cur) close(true); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && cur) close(false); });
  window.solimaFullscreenOn = function () { return !!cur; };
})();
