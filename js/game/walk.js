/* 🕹️ 집 안 걷기 (내 눈높이 · js/game/house.js 집 무대에서만)
   · 왼쪽 아래 조이스틱 (엄지로 밀면 그쪽으로 · 손을 떼면 멈춰요) — 다른 손가락으로 화면을 끌면 고개 돌리기는 그대로
   · PC: W A S D · 화살표 (마우스로 끌어서 고개 돌리기)
   · body.walk 일 때만 보여요 (main.js setLook) · 입력은 stage.walkInput(앞, 오른쪽) (js/game/interior.js)
   · 단지 걷기(js/game/street.js)도 같은 조이스틱 → setTarget(street) */
const KEYS = { w: [1, 0], arrowup: [1, 0], s: [-1, 0], arrowdown: [-1, 0], a: [0, -1], arrowleft: [0, -1], d: [0, 1], arrowright: [0, 1] };

export function createWalk({ stage, el }){
  const knob = el.querySelector('.jknob');
  const keys = new Set();
  let pid = null, cx = 0, cy = 0, R = 46, jf = 0, js = 0, tgt = stage;
  const on = () => document.body.classList.contains('walk');
  function send(){
    let f = jf, s = js;
    if (keys.size) {
      f = 0; s = 0;
      keys.forEach(k => { f += KEYS[k][0]; s += KEYS[k][1]; });
      f = Math.max(-1, Math.min(1, f)); s = Math.max(-1, Math.min(1, s));
    }
    tgt.walkInput(f, s);
  }
  const setKnob = (dx, dy) => { knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)'; };
  function move(e){
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const m = Math.hypot(dx, dy);
    if (m > R) { dx *= R / m; dy *= R / m; }
    setKnob(dx, dy);
    let f = -dy / R, s = dx / R;
    if (Math.hypot(f, s) < .14) { f = 0; s = 0; }   // 가운데 조금은 멈춤 (손가락이 떨려도)
    jf = f; js = s; send();
  }
  el.addEventListener('pointerdown', e => {
    if (pid !== null || !on()) return;
    pid = e.pointerId;
    const b = el.getBoundingClientRect();
    cx = b.left + b.width / 2; cy = b.top + b.height / 2; R = b.width * .36;
    try { el.setPointerCapture(pid); } catch (err) { /* 예전 브라우저 */ }
    el.classList.add('on');
    move(e);
    e.preventDefault(); e.stopPropagation();
  });
  el.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; move(e); e.preventDefault(); });
  const end = e => {
    if (e.pointerId !== pid) return;
    pid = null; jf = 0; js = 0; setKnob(0, 0); el.classList.remove('on'); send();
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
  el.addEventListener('contextmenu', e => e.preventDefault());
  // 키보드 (글 쓰는 칸에서는 그대로 글자)
  window.addEventListener('keydown', e => {
    const k = String(e.key || '').toLowerCase();
    if (!KEYS[k] || !on() || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    keys.add(k); send(); e.preventDefault();
  });
  window.addEventListener('keyup', e => { if (keys.delete(String(e.key || '').toLowerCase())) send(); });
  const stop = () => { keys.clear(); pid = null; jf = 0; js = 0; setKnob(0, 0); el.classList.remove('on'); tgt.walkInput(0, 0); };
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  return { reset: stop, setTarget(t){ stop(); tgt = t || stage; } };
}
