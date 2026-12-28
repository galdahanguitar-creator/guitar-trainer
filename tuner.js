// The tuner: a guitar headstock. Shared by index.html and penta1-8.html (check screen, and ?tuner=1).
// Loaded before the page's own script. Uses the page's autoCorrelate() and refinePitch().
//   Tuner.reset()                        start over (nothing tuned, no string chosen)
//   Tuner.frame(buf, sr, rms, loud)      one stretch of sound from the microphone
//   Tuner.listening(on)                  the microphone was turned on or off
//   Tuner.tuned                          Set of strings already in tune; Tuner.onTuned is called when one is added
// Tapping a peg listens to that string only; tapping it again goes back to finding the string by itself.
const Tuner = (() => {
  const OPEN  = { 6: 40, 5: 45, 4: 50, 3: 55, 2: 59, 1: 64 };
  const NAME  = { 6: 'מי נמוך', 5: 'לה', 4: 'רה', 3: 'סול', 2: 'סי', 1: 'מי גבוה' };
  const SHORT = { 6: 'מי', 5: 'לה', 4: 'רה', 3: 'סול', 2: 'סי', 1: 'מי' };
  const ORDER = [6, 5, 4, 3, 2, 1];
  const OK_IN = 5, OK_OUT = 8;   // cents: in tune within 5, and stays so up to 8 so that it does not flicker
  const HOLD_MS = 500;           // in tune this long: the string is done
  const KEEP_MS = 1300;          // the reading stays this long after the string stops ringing
  const LOW_HZ  = 55;            // a very slack low E, after changing strings
  // Steadiness (Dec 2026): the needle used to follow every 17ms reading, so it jumped around.
  const CLEAR     = 0.8;         // how clean a reading must be (0..1). Voices and room noise are below it
  const ATTACK_MS = 110;         // right after a pluck the pitch is sharp and wobbly: not read
  const WEAK      = 0.05;        // the string has died down below 5% of its pluck: the needle stays where it was
  const JUMP      = 30;          // cents: a reading this far from the needle is believed only if it stays…
  const JUMP_MS   = 160;         // …this long (the peg was turned, or a new pluck)
  const SLOW_MS   = 320, FAST_MS = 90;   // how fast the needle follows: slowly when close, faster when the peg moves
  const SWITCH_MS = 160;         // another string must be heard this long before the tuner moves to it
  const PEG  = { 4: [0, 86], 5: [0, 186], 6: [0, 286], 3: [1, 86], 2: [1, 186], 1: [1, 286] };   // [right side?, y]
  const NUTX = { 6: 160, 5: 176, 4: 192, 3: 208, 2: 224, 1: 240 };

  const T = { tuned: new Set(), onTuned: null };
  let on = false, lock = 0, string = 0, cents = 0, heard = false, ok = false, other = 0, far = false;
  let buf = [], okMs = 0, quietMs = 0, lastT = 0, box = null;
  let lows = [], attackTo = 0, peak = 0, jumps = [], jumpMs = 0, pendS = 0, pendMs = 0, bar = null;

  const css = `
  .tnr { background: #DCE5E4; color: #23302F; border-radius: 12px; padding: 16px 12px 14px; display: flex; flex-direction: column; align-items: center; margin-bottom: 8px; }
  .tnr-say { text-align: center; min-height: 76px; }
  .tnr-n { font-size: 1.9em; font-weight: 700; line-height: 1.2; }
  .tnr-m { font-size: 1.15em; line-height: 1.4; }
  .tnr-scale { direction: ltr; display: flex; gap: 4px; height: 44px; align-items: center; margin: 4px 0 8px; }
  .tnr-scale i { width: 9px; height: 20px; background: #B5C4C2; border-radius: 2px; }
  .tnr-scale i.mid { height: 40px; } .tnr-scale i.on { background: #C77F00; height: 34px; } .tnr-scale i.mid.on { background: #2F8547; height: 44px; }
  .tnr svg { width: 100%; max-width: 400px; height: auto; max-height: 440px; overflow: visible; }
  .tnr .peg { cursor: pointer; -webkit-tap-highlight-color: transparent; } .tnr .peg:focus { outline: none; }
  .tnr .knob { fill: #F6F1E4; stroke: #9C947F; stroke-width: 1.5; transition: fill .2s; }
  .tnr .peg text { font: 500 20px Heebo, Arial, sans-serif; fill: #23302F; text-anchor: middle; } .tnr .peg .num { font-size: 16px; font-weight: 400; }
  .tnr .peg.done .knob { fill: #BFE0C0; stroke: #2A6A3B; }
  .tnr .peg.act .knob { fill: #F2B632; stroke: #9A6B00; }
  .tnr .peg.act.ok .knob { fill: #2F8547; stroke: #1E5B30; } .tnr .peg.act.ok text { fill: #fff; }
  .tnr .peg.lock .knob { stroke: #23302F; stroke-width: 4; } .tnr .peg.dim { opacity: .55; }
  .tnr .peg:focus-visible .knob { stroke: #2B59C3; stroke-width: 4; }
  .tnr-foot { text-align: center; line-height: 1.5; min-height: 64px; margin-top: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .tnr-foot button { font: inherit; font-weight: 500; color: inherit; background: none; border: 0; cursor: pointer; text-decoration: underline; text-underline-offset: 4px; padding: 8px 12px; }
  .tnr-foot button:focus-visible { outline: 3px solid #2B59C3; }
  /* the tuner on its own (?tuner=1, also the popup in the lessons): the headstock shrinks so that everything fits without scrolling */
  body.tuner-only .chk-title { display: none; }
  body.tuner-only .tnr { padding: 10px 12px 6px; margin-bottom: 0; }
  body.tuner-only .tnr-say { min-height: 66px; } body.tuner-only .tnr-foot { min-height: 0; margin-top: 6px; }
  body.tuner-only .tnr-foot button { padding: 4px 12px; }
  body.tuner-only .tnr svg { max-height: min(440px, max(270px, calc(100vh - 345px))); }
  @media (prefers-reduced-motion: reduce) { .tnr .knob { transition: none; } }`;

  const centsTo = (f, s) => 1200 * Math.log2(f / (440 * 2 ** ((OPEN[s] - 69) / 12)));
  const nearest = f => ORDER.reduce((a, s) => Math.abs(centsTo(f, s)) < Math.abs(centsTo(f, a)) ? s : a);

  // One pitch: { string, cents }, { other } (not the chosen string but another one) or { far } (not an open string)
  function judge(f) {
    if (!lock) {
      const s = nearest(f), c = centsTo(f, s);
      if (Math.abs(c) > 100) {                                  // a phone may hear only the octave of a low string
        const h = nearest(f / 2), ch = centsTo(f / 2, h);
        if (h >= 4 && Math.abs(ch) < 60) return { string: h, cents: ch };
      }
      return Math.abs(c) > 350 ? { far: true } : { string: s, cents: c };
    }
    let c = centsTo(f, lock);
    if (Math.abs(c - 1200) < 60) c -= 1200;                    // a phone may hear only the octave of a low string
    const glide = heard && Math.abs(c - cents) < 80;           // the same pluck, moving while the peg turns
    const n = nearest(f);
    if (!glide && n !== lock && Math.abs(centsTo(f, n)) < 40) return { other: n };
    return c > -900 && c < 300 ? { string: lock, cents: c } : { far: true };
  }
  function clear() { buf = []; okMs = 0; heard = false; string = lock; cents = 0; ok = false; other = 0; far = false; jumps = []; jumpMs = 0; pendS = 0; pendMs = 0; bar = null; }
  // How clean the pitch is: 1 = a pure, steady note; noise and speech are lower
  function clarity(x, f, sr) {
    const L = Math.round(sr / f), W = x.length - L;
    if (W < L) return 0;
    let mean = 0; for (let i = 0; i < x.length; i++) mean += x[i]; mean /= x.length;
    let r = 0, m = 0;
    for (let j = 0; j < W; j++) { const a = x[j] - mean, b = x[j + L] - mean; r += a * b; m += a * a + b * b; }
    return m > 0 ? 2 * r / m : 0;
  }
  // A new pluck: the level jumps well over its lowest point of the last 200ms
  function pluck(rms, now, dt) {
    peak *= Math.exp(-dt / 2500);                             // so that a softer pluck later is still heard
    while (lows.length && now - lows[0].t > 200) lows.shift();
    const low = lows.length ? Math.min(...lows.map(e => e.r)) : Infinity;
    lows.push({ t: now, r: rms });
    if (rms > 0.006 && rms > 2 * low) { attackTo = now + ATTACK_MS; peak = rms; lows = [{ t: now, r: rms }]; jumps = []; jumpMs = 0; return true; }
    peak = Math.max(peak, rms);
    return false;
  }
  function choose(s) { lock = lock === s ? 0 : s; clear(); paint(); }

  T.reset = () => { T.tuned = new Set(); lock = 0; clear(); mount(); paint(); };
  T.listening = v => { on = v; clear(); paint(); };
  T.frame = (x, sr, rms, loud) => {
    on = true;
    const now = performance.now(), dt = Math.min(400, now - lastT); lastT = now;   // real time: a slow phone gives few frames
    pluck(rms, now, dt);
    let f = loud && now >= attackTo && rms >= peak * WEAK ? autoCorrelate(x, sr, LOW_HZ) : -1;
    if (f > 0) { f = refinePitch(x, sr, f); if (clarity(x, f, sr) < CLEAR) f = -1; }
    if (f > 0) {
      const r = judge(f);
      if (r.string) {
        quietMs = 0; other = 0; far = false;
        if (heard && r.string !== string) {                    // another string? only if it stays
          if (r.string === pendS) pendMs += dt; else { pendS = r.string; pendMs = dt; }
          if (pendMs < SWITCH_MS) { paint(); return; }
        }
        if (!heard || r.string !== string) {                   // a new string: start from this reading
          string = r.string; cents = r.cents; buf = [r.cents]; okMs = 0; ok = false; heard = true; jumps = []; jumpMs = 0; pendS = 0; pendMs = 0; bar = null;
        } else if (Math.abs(r.cents - cents) > JUMP) {         // far from the needle: a stray reading, unless it stays
          if (jumps.length && Math.abs(r.cents - median(jumps)) > JUMP / 2) { jumps = []; jumpMs = 0; }
          jumps.push(r.cents); jumpMs += dt;
          if (jumpMs < JUMP_MS) { paint(); return; }
          cents = median(jumps); buf = jumps.slice(-5); jumps = []; jumpMs = 0;
        } else {
          jumps = []; jumpMs = 0; pendS = 0; pendMs = 0;
          buf.push(r.cents); while (buf.length > 5) buf.shift();
          const m = median(buf), tau = Math.abs(m - cents) > 5 ? FAST_MS : SLOW_MS;
          cents += (m - cents) * (1 - Math.exp(-dt / tau));
        }
        ok = Math.abs(cents) <= (ok ? OK_OUT : OK_IN);
        okMs = ok ? okMs + dt : 0;
        if (okMs >= HOLD_MS && !T.tuned.has(string)) { T.tuned.add(string); if (T.onTuned) T.onTuned(); }
        else if (Math.abs(cents) > 15 && buf.length >= 3 && T.tuned.delete(string) && T.onTuned) T.onTuned();
      } else if (!heard || (quietMs += dt) > 300) { clear(); other = r.other || 0; far = !!r.far; quietMs = 0; }
    } else if ((heard || other || far) && (quietMs += dt) > KEEP_MS) clear();
    paint();
  };
  T.peek = () => ({ string, cents, heard, ok, at: needle(), other, far });   // for tests

  function words() {
    if (!on) return ['כיוון הגיטרה', 'הפעל את המיקרופון ופרוט מיתר פתוח'];
    if (other) return ['מיתר ' + other + ', ' + NAME[other], 'אתה מכוון עכשיו רק את מיתר ' + lock];
    if (far) return ['לא מיתר פתוח', 'פרוט מיתר אחד, בלי ללחוץ על סריג'];
    if (!heard) return lock ? ['מיתר ' + lock + ', ' + NAME[lock], 'פרוט אותו'] : T.tuned.size === 6 ? ['הגיטרה מכוונת', 'אפשר לנגן'] : ['מקשיב', 'פרוט מיתר פתוח'];
    const a = Math.abs(cents);
    return ['מיתר ' + string + ', ' + NAME[string], ok ? 'מכוון' : (a > 50 ? 'רחוק: ' : a < 15 ? 'עוד טיפה: ' : '') + (cents < 0 ? 'הדק את המיתר' : 'שחרר את המיתר')];
  }
  const put = (q, t) => { const e = box.querySelector(q); if (e.textContent !== t) e.textContent = t; };

  function mount() {
    if (box) return;
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    box = document.getElementById('tuner-box'); box.className = 'tnr';
    box.innerHTML = '<div class="tnr-say" aria-live="polite"><div class="tnr-n"></div><div class="tnr-m"></div></div>' +
      '<div class="tnr-scale" aria-hidden="true">' + Array.from({ length: 21 }, (_, i) => '<i' + (i === 10 ? ' class="mid"' : '') + '></i>').join('') + '</div>' +
      '<svg viewBox="0 0 400 430"><path d="M146 400 L146 372 L112 330 L104 62 Q104 34 132 30 Q166 26 200 12 Q234 26 268 30 Q296 34 296 62 L288 330 L254 372 L254 400 Z" fill="#5A3524"/><path d="M146 400h108v30H146z" fill="#2B1C17"/><path d="M144 394h112v9H144z" fill="#F6F1E4"/>' +
      ORDER.map(s => { const [r, y] = PEG[s], x = r ? 262 : 138; return `<path class="st" data-s="${s}" d="M${NUTX[s]} 430V398L${x} ${y}" fill="none" stroke-width="${1.2 + s * .35}"/><circle cx="${x}" cy="${y}" r="9" fill="#CDD3D4" stroke="#7E8788"/>`; }).join('') +
      ORDER.map(s => { const [r, y] = PEG[s], x = r ? 352 : 48; return `<g class="peg" data-s="${s}" role="button" tabindex="0" aria-label="כוון רק את מיתר ${s}, ${NAME[s]}"><path d="M${r ? 290 : 110} ${y}H${r ? 320 : 80}" stroke="#8C9595" stroke-width="8"/><rect class="knob" x="${x - 40}" y="${y - 33}" width="80" height="66" rx="24"/><text x="${x}" y="${y + 1}">${SHORT[s]}</text><text class="num" x="${x}" y="${y + 20}">${s}</text></g>`; }).join('') +
      '</svg><div class="tnr-foot"><span></span><button type="button">חזרה לזיהוי אוטומטי</button></div>';
    box.querySelectorAll('.peg').forEach(p => {
      const go = () => choose(+p.dataset.s);
      p.onclick = go; p.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
    box.querySelector('.tnr-foot button').onclick = () => choose(lock);
  }
  // Which of the 21 marks is lit. It moves to the next mark only when the reading is clearly past
  // the middle between two marks, so a reading that wobbles on the border does not flicker.
  function needle() {
    if (!heard) return -1;
    const want = Math.max(-10, Math.min(10, cents / 5));
    if (bar === null || Math.abs(want - bar) > 0.75) bar = Math.round(want);
    return ok ? 10 : 10 + (bar || Math.sign(cents));
  }
  function paint() {
    if (!box) return;
    const w = words(); put('.tnr-n', w[0]); put('.tnr-m', w[1]);
    put('.tnr-foot span', lock ? 'מקשיב רק למיתר ' + lock + ', ' + NAME[lock] : 'לחץ על מיתר כדי לכוון רק אותו');
    box.querySelector('.tnr-foot button').hidden = !lock;
    box.querySelectorAll('.peg').forEach(p => {
      const s = +p.dataset.s, c = { act: string === s && (heard || lock === s), lock: lock === s, done: T.tuned.has(s), ok: ok && string === s, dim: !!lock && lock !== s };
      for (const k in c) p.classList.toggle(k, c[k]);
      p.setAttribute('aria-pressed', lock === s);
    });
    box.querySelectorAll('.st').forEach(l => l.setAttribute('stroke', heard && +l.dataset.s === string ? ok ? '#7BD68F' : '#F2B632' : '#D9CDB4'));
    const at = needle();
    box.querySelectorAll('.tnr-scale i').forEach((e, i) => e.classList.toggle('on', i === at));
  }
  return T;
})();
