/* Full screen inside a lesson.
 * The trainer sits in an iframe in the lesson, which is only as wide as the lesson's column.
 * This adds a small "מסך מלא" button that asks the lesson page to lift the frame over the whole window
 * (the lesson template 234232 listens for it, in the hidden HTML widget). The button shows only once the
 * page answers, so on a page that does not listen (or outside an iframe) nothing changes.
 * Messages: frame → page {type:'solima-hello'} / {type:'solima-fullscreen', on};
 *           page → frame {type:'solima-fullscreen-ready'} / {type:'solima-fullscreen-state', on}.
 * While full screen the body has the class "solfs", for pages that want to use the room. */
(function () {
  if (window.parent === window) return;
  var on = false, btn = null;

  var css = document.createElement('style');
  css.textContent =
    '#solfs-btn{position:absolute;top:8px;left:8px;z-index:50;display:flex;align-items:center;gap:6px;' +
    'padding:6px 11px;border:1px solid #DDE3EB;border-radius:999px;background:rgba(255,255,255,.92);color:#2C3E5D;' +
    'font:inherit;font-size:.82em;font-weight:700;cursor:pointer;line-height:1}' +
    '#solfs-btn:hover{border-color:#2C3E5D}#solfs-btn svg{width:14px;height:14px;flex:none}' +
    'body.solfs #solfs-btn{position:fixed;top:10px;left:10px;background:#2C3E5D;color:#fff;border-color:#2C3E5D;' +
    'padding:8px 14px;font-size:.9em;box-shadow:0 2px 10px rgba(0,0,0,.18)}' +
    'body{position:relative}' +
    /* on a phone the corner is taken (score, menu): the button gets a strip of its own above them */
    '@media (max-width:700px){body.solfs-has{padding-top:36px}body.solfs-has.solfs{padding-top:calc(48px + env(safe-area-inset-top))}}' +
    /* use the room: the main column grows with the window (the staff and tab are drawn to its width) */
    'body.solfs #app{max-width:min(1180px,100%)}' +
    'body.solfs #song-staff-wrap{max-width:none}' +
    'body.solfs #song-staff-wrap,body.solfs #tiles{scroll-margin-top:52px}' +   /* below the exit button */
    'body.solfs{padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}';
  document.head.appendChild(css);

  var ICON_OPEN = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 5V1h4M11 1h4v4M15 11v4h-4M5 15H1v-4"/></svg>';
  var ICON_CLOSE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l10 10M13 3L3 13"/></svg>';

  function draw() {
    btn.innerHTML = on ? ICON_CLOSE + '<span>יציאה</span>' : ICON_OPEN + '<span>מסך מלא</span>';
    btn.setAttribute('aria-label', on ? 'יציאה ממסך מלא' : 'מסך מלא');
  }
  function ask(want) { window.parent.postMessage({ type: 'solima-fullscreen', on: want }, '*'); }

  function addButton() {
    if (btn) return;
    btn = document.createElement('button');
    btn.id = 'solfs-btn'; btn.type = 'button';
    btn.onclick = function () { ask(!on); };
    draw();
    document.body.appendChild(btn);
    document.body.classList.add('solfs-has');
  }

  window.addEventListener('message', function (e) {
    if (e.source !== window.parent) return;
    var d = e.data || {};
    if (d.type === 'solima-fullscreen-ready') addButton();
    else if (d.type === 'solima-fullscreen-state') {
      on = !!d.on; addButton(); draw();
      document.body.classList.toggle('solfs', on);
      window.dispatchEvent(new Event('resize'));        // pages that draw to their width redraw
    }
  });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && on) ask(false); });

  // say hello until the page answers (its listener may load after this frame)
  var tries = 0;
  (function hello() {
    if (btn || tries++ > 6) return;
    window.parent.postMessage({ type: 'solima-hello' }, '*');
    setTimeout(hello, 700 * tries);
  })();
})();
