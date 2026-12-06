/* ♻️ 분리수거 (분리수거장) — 45초. 가운데로 물건이 하나씩 나오면 아래 5개 통(플라스틱·캔·종이·비닐·유리) 중
   맞는 통으로 손가락으로 밀어 넣어요 (통을 눌러도 쏙). 갈수록 빨라져요.
   맞히면 +10 · 연속 보너스(최대 +10) · 틀리면 −5 (맞는 통을 알려줘요) · 시간 안에 못 넣으면 −3.
   물건과 통은 팔레트 색만 쓴 납작한 그림이에요 (상표·로고 없음). 뒤에는 3D 분리수거장이 보여요. */
import { C } from '../world/index.js';
import { BIN_COLORS } from './places.js';
import { $ } from './ui.js';

const FONT = 'Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const easeOut = x => 1 - Math.pow(1 - x, 3);
const josa = w => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '은' : '는'; };   // 페트병은 · 과자 봉지는
const BINS = [
  { name: '플라스틱', col: BIN_COLORS[0], ink: C.navy },
  { name: '캔', col: BIN_COLORS[1], ink: C.navy },
  { name: '종이', col: BIN_COLORS[2], ink: C.navy },
  { name: '비닐', col: BIN_COLORS[3], ink: C.cream },
  { name: '유리', col: BIN_COLORS[4], ink: C.cream }
];

/* ---------- 납작한 그림 (가운데 0,0 · 크기 s · 위쪽이 −y) ---------- */
function rr(x, X, Y, w, h, r){ r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
function fill(x, c){ x.fillStyle = c; x.fill(); }
function shine(x, X, Y, w, h){ x.save(); x.globalAlpha = .45; rr(x, X, Y, w, h, w / 2); fill(x, C.cream); x.restore(); }
const ITEMS = [
  // 0 플라스틱
  { bin: 0, name: '페트병', draw(x, s){
    rr(x, -.17 * s, -.22 * s, .34 * s, .6 * s, .08 * s); fill(x, C.blue);
    x.beginPath(); x.moveTo(-.17 * s, -.18 * s); x.quadraticCurveTo(-.15 * s, -.34 * s, -.07 * s, -.36 * s); x.lineTo(.07 * s, -.36 * s); x.quadraticCurveTo(.15 * s, -.34 * s, .17 * s, -.18 * s); x.closePath(); fill(x, C.blue);
    rr(x, -.075 * s, -.44 * s, .15 * s, .09 * s, .02 * s); fill(x, C.orange);
    rr(x, -.17 * s, -.02 * s, .34 * s, .14 * s, .01 * s); fill(x, C.pale);
    shine(x, -.12 * s, -.16 * s, .05 * s, .44 * s);
  } },
  { bin: 0, name: '플라스틱 컵', draw(x, s){
    x.beginPath(); x.moveTo(-.2 * s, -.2 * s); x.lineTo(.2 * s, -.2 * s); x.lineTo(.14 * s, .38 * s); x.lineTo(-.14 * s, .38 * s); x.closePath(); fill(x, C.blue);
    x.beginPath(); x.ellipse(0, -.2 * s, .23 * s, .1 * s, 0, Math.PI, 0); x.closePath(); fill(x, C.cream);
    rr(x, -.24 * s, -.23 * s, .48 * s, .05 * s, .02 * s); fill(x, C.mold);
    x.save(); x.translate(.06 * s, -.32 * s); x.rotate(.25); rr(x, -.025 * s, -.16 * s, .05 * s, .3 * s, .02 * s); fill(x, C.coral); x.restore();
    rr(x, -.15 * s, .08 * s, .3 * s, .2 * s, .02 * s); fill(x, C.peach);
    shine(x, -.15 * s, -.14 * s, .04 * s, .4 * s);
  } },
  { bin: 0, name: '세제 통', draw(x, s){
    rr(x, -.22 * s, -.2 * s, .44 * s, .58 * s, .09 * s); fill(x, C.coral);
    rr(x, .02 * s, -.33 * s, .2 * s, .2 * s, .07 * s); x.lineWidth = .06 * s; x.strokeStyle = C.coral; x.stroke();
    rr(x, -.16 * s, -.32 * s, .13 * s, .13 * s, .02 * s); fill(x, C.gold);
    rr(x, -.16 * s, -.02 * s, .32 * s, .24 * s, .04 * s); fill(x, C.pale);
    x.beginPath(); x.arc(0, .1 * s, .07 * s, 0, Math.PI * 2); fill(x, C.blue);
  } },
  // 1 캔
  { bin: 1, name: '음료 캔', draw(x, s){
    rr(x, -.17 * s, -.3 * s, .34 * s, .66 * s, .05 * s); fill(x, C.gray);
    x.beginPath(); x.ellipse(0, -.3 * s, .17 * s, .05 * s, 0, 0, Math.PI * 2); fill(x, C.mold);
    x.beginPath(); x.ellipse(.03 * s, -.31 * s, .05 * s, .018 * s, 0, 0, Math.PI * 2); fill(x, C.lilac);
    rr(x, -.17 * s, -.1 * s, .34 * s, .24 * s, 0); fill(x, C.orange);
    rr(x, -.17 * s, -.02 * s, .34 * s, .06 * s, 0); fill(x, C.gold);
    rr(x, -.17 * s, .3 * s, .34 * s, .06 * s, .03 * s); fill(x, C.lilac);
    shine(x, -.12 * s, -.24 * s, .04 * s, .5 * s);
  } },
  { bin: 1, name: '통조림 캔', draw(x, s){
    rr(x, -.27 * s, -.16 * s, .54 * s, .38 * s, .05 * s); fill(x, C.gray);
    x.beginPath(); x.ellipse(0, -.16 * s, .27 * s, .07 * s, 0, 0, Math.PI * 2); fill(x, C.mold);
    x.beginPath(); x.ellipse(0, -.16 * s, .19 * s, .045 * s, 0, 0, Math.PI * 2); x.lineWidth = .02 * s; x.strokeStyle = C.lilac; x.stroke();
    rr(x, -.27 * s, -.06 * s, .54 * s, .18 * s, 0); fill(x, C.coral);
    x.beginPath(); x.arc(0, .03 * s, .06 * s, 0, Math.PI * 2); fill(x, C.pale);
    [-.12, .2].forEach(y => { rr(x, -.27 * s, y * s, .54 * s, .02 * s, 0); fill(x, C.lilac); });
  } },
  // 2 종이
  { bin: 2, name: '종이 상자', draw(x, s){
    x.beginPath(); x.moveTo(-.3 * s, -.12 * s); x.lineTo(.3 * s, -.12 * s); x.lineTo(.3 * s, .34 * s); x.lineTo(-.3 * s, .34 * s); x.closePath(); fill(x, C.peach);
    x.beginPath(); x.moveTo(-.3 * s, -.12 * s); x.lineTo(-.18 * s, -.3 * s); x.lineTo(.42 * s, -.3 * s); x.lineTo(.3 * s, -.12 * s); x.closePath(); fill(x, C.pale);
    x.beginPath(); x.moveTo(.3 * s, -.12 * s); x.lineTo(.42 * s, -.3 * s); x.lineTo(.42 * s, .16 * s); x.lineTo(.3 * s, .34 * s); x.closePath(); fill(x, C.coral);
    x.beginPath(); x.moveTo(.0 * s, -.12 * s); x.lineTo(.12 * s, -.3 * s); x.lineTo(.2 * s, -.3 * s); x.lineTo(.08 * s, -.12 * s); x.closePath(); fill(x, C.orange);
    rr(x, .0 * s, -.12 * s, .08 * s, .2 * s, 0); fill(x, C.orange);
  } },
  { bin: 2, name: '신문지', draw(x, s){
    x.save(); x.rotate(-.12);
    rr(x, -.3 * s, -.24 * s, .6 * s, .46 * s, .02 * s); fill(x, C.cream);
    rr(x, -.24 * s, -.18 * s, .48 * s, .07 * s, .01 * s); fill(x, C.gray);
    rr(x, -.24 * s, -.06 * s, .2 * s, .16 * s, .01 * s); fill(x, C.mold);
    for (let k = 0; k < 4; k++) { rr(x, .0 * s, (-.06 + k * .05) * s, .24 * s, .018 * s, 0); fill(x, C.lilac); }
    for (let k = 0; k < 2; k++) { rr(x, -.24 * s, (.13 + k * .04) * s, .48 * s, .018 * s, 0); fill(x, C.lilac); }
    x.restore();
  } },
  { bin: 2, name: '종이 쇼핑백', draw(x, s){
    rr(x, -.24 * s, -.16 * s, .48 * s, .52 * s, .02 * s); fill(x, C.peach);
    x.beginPath(); x.moveTo(-.24 * s, -.16 * s); x.lineTo(.24 * s, -.16 * s); x.lineTo(.2 * s, -.1 * s); x.lineTo(-.2 * s, -.1 * s); x.closePath(); fill(x, C.coral);
    x.beginPath(); x.arc(0, -.16 * s, .11 * s, Math.PI, 0); x.lineWidth = .035 * s; x.strokeStyle = C.brown; x.stroke();
    rr(x, -.1 * s, .04 * s, .2 * s, .2 * s, .1 * s); fill(x, C.pale);
  } },
  // 3 비닐
  { bin: 3, name: '비닐봉지', draw(x, s){
    x.beginPath(); x.moveTo(-.26 * s, -.12 * s); x.quadraticCurveTo(-.3 * s, .3 * s, -.18 * s, .36 * s); x.lineTo(.18 * s, .36 * s); x.quadraticCurveTo(.3 * s, .3 * s, .26 * s, -.12 * s); x.closePath(); fill(x, C.lilac);
    [-1, 1].forEach(k => { x.beginPath(); x.moveTo(k * .26 * s, -.12 * s); x.quadraticCurveTo(k * .26 * s, -.42 * s, k * .1 * s, -.4 * s); x.quadraticCurveTo(k * .05 * s, -.2 * s, k * .08 * s, -.12 * s); x.closePath(); fill(x, C.lilac); });
    x.lineWidth = .015 * s; x.strokeStyle = C.cream; x.globalAlpha = .7;
    [[-.12, -.02, -.04, .2], [.08, .02, .14, .26], [-.02, .1, .02, .3]].forEach(([a, b, c, d]) => { x.beginPath(); x.moveTo(a * s, b * s); x.lineTo(c * s, d * s); x.stroke(); });
    x.globalAlpha = 1;
  } },
  { bin: 3, name: '과자 봉지', draw(x, s){
    x.beginPath(); x.moveTo(-.26 * s, -.3 * s);
    for (let k = 0; k <= 8; k++) x.lineTo((-.26 + k * .065) * s, (k % 2 ? -.34 : -.3) * s);
    x.quadraticCurveTo(.32 * s, .02 * s, .26 * s, .3 * s);
    for (let k = 0; k <= 8; k++) x.lineTo((.26 - k * .065) * s, (k % 2 ? .34 : .3) * s);
    x.quadraticCurveTo(-.32 * s, .02 * s, -.26 * s, -.3 * s); x.closePath(); fill(x, C.gold);
    rr(x, -.22 * s, -.1 * s, .44 * s, .2 * s, .02 * s); fill(x, C.orange);
    x.beginPath(); x.arc(-.08 * s, .0, .055 * s, 0, Math.PI * 2); fill(x, C.pale);
    x.beginPath(); x.arc(.08 * s, .02 * s, .045 * s, 0, Math.PI * 2); fill(x, C.peach);
  } },
  { bin: 3, name: '뽁뽁이', draw(x, s){
    x.save(); x.rotate(.1);
    rr(x, -.3 * s, -.24 * s, .6 * s, .48 * s, .04 * s); x.globalAlpha = .85; fill(x, C.blue); x.globalAlpha = 1;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { x.beginPath(); x.arc((-.22 + c * .11 + (r % 2) * .055) * s, (-.16 + r * .11) * s, .038 * s, 0, Math.PI * 2); fill(x, C.cream); }
    x.restore();
  } },
  // 4 유리
  { bin: 4, name: '유리병', draw(x, s){
    rr(x, -.16 * s, -.1 * s, .32 * s, .48 * s, .07 * s); fill(x, C.dg);
    x.beginPath(); x.moveTo(-.16 * s, -.04 * s); x.quadraticCurveTo(-.15 * s, -.18 * s, -.06 * s, -.22 * s); x.lineTo(.06 * s, -.22 * s); x.quadraticCurveTo(.15 * s, -.18 * s, .16 * s, -.04 * s); x.closePath(); fill(x, C.dg);
    rr(x, -.06 * s, -.4 * s, .12 * s, .2 * s, .02 * s); fill(x, C.dg);
    rr(x, -.07 * s, -.45 * s, .14 * s, .06 * s, .02 * s); fill(x, C.gold);
    rr(x, -.16 * s, .06 * s, .32 * s, .16 * s, 0); fill(x, C.cream);
    shine(x, -.11 * s, -.12 * s, .045 * s, .42 * s);
  } },
  { bin: 4, name: '잼 병', draw(x, s){
    rr(x, -.22 * s, -.2 * s, .44 * s, .54 * s, .1 * s); fill(x, C.mold);
    rr(x, -.18 * s, -.02 * s, .36 * s, .32 * s, .07 * s); fill(x, C.coral);
    rr(x, -.25 * s, -.32 * s, .5 * s, .14 * s, .03 * s); fill(x, C.plum);
    rr(x, -.12 * s, .06 * s, .24 * s, .12 * s, .02 * s); fill(x, C.pale);
    shine(x, -.17 * s, -.14 * s, .05 * s, .4 * s);
  } },
  { bin: 4, name: '갈색 유리병', draw(x, s){
    rr(x, -.15 * s, -.12 * s, .3 * s, .5 * s, .05 * s); fill(x, C.brown);
    x.beginPath(); x.moveTo(-.15 * s, -.06 * s); x.lineTo(-.05 * s, -.26 * s); x.lineTo(.05 * s, -.26 * s); x.lineTo(.15 * s, -.06 * s); x.closePath(); fill(x, C.brown);
    rr(x, -.05 * s, -.4 * s, .1 * s, .16 * s, .02 * s); fill(x, C.brown);
    rr(x, -.06 * s, -.44 * s, .12 * s, .05 * s, .02 * s); fill(x, C.gray);
    rr(x, -.15 * s, .04 * s, .3 * s, .14 * s, 0); fill(x, C.gold);
    shine(x, -.1 * s, -.1 * s, .04 * s, .42 * s);
  } }
];

export function createRecycle(env){
  const { rig, places } = env;
  const cv = $('rc'), banner = $('gBanner'), combo = $('gCombo');
  const x = cv.getContext('2d');
  let W = 1, H = 1, dpr = 1, Lb = null;   // Lb = 자리 계산 (통·물건)
  let item = null, nextAt = 0, streak = 0, bestStreak = 0, hits = 0, miss = 0, nItems = 0, floats = [], flashBin = -1, flashAt = -9, bounceBin = -1, bounceAt = -9, drag = null, overBin = -1, lastKind = -1, deck = [];
  let gt = 0;   // 게임 시간 (멈추면 안 흘러요)
  const rnd = Math.random;

  /* ---------- 자리 ---------- */
  function measure(){
    W = window.innerWidth; H = window.innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const bb = banner.getBoundingClientRect().bottom, mt = $('menu').getBoundingClientRect().top;
    const binH = clamp(H * .15, 96, 136), binTop = mt - 14 - binH, gap = 6;
    const binW = Math.min(100, (W - 16 - 4 * gap) / 5), tot = 5 * binW + 4 * gap, bx0 = (W - tot) / 2;
    const room = binTop - bb, size = clamp(room * .36, 88, 140);
    const iy = binTop - Math.max(size * .95, room * .32);
    Lb = { bb, mt, binH, binTop, binW, gap, bx0, size, ix: W / 2, iy, bins: BINS.map((b, k) => ({ x: bx0 + k * (binW + gap), y: binTop, w: binW, h: binH, cx: bx0 + k * (binW + gap) + binW / 2 })) };
  }
  function camState(){
    const p = places && places.byId('recycle'); if (!p) return null;
    return rig.fit(p.pts, 20 * Math.PI / 180, { x0: W * .1, x1: W * .9, y0: Lb.bb + 8, y1: Lb.iy - Lb.size * .75 }, 1, 0);
  }
  const binAt = px => { for (let k = 0; k < 5; k++) { const b = Lb.bins[k]; if (px >= b.x - Lb.gap / 2 && px <= b.x + b.w + Lb.gap / 2) return k; } return px < Lb.bx0 ? 0 : 4; };

  /* ---------- 물건 ---------- */
  const limit = t => Math.max(1.6, 4.4 - t * .065);   // 한 물건에 주는 시간: 4.4초 → 45초엔 1.6초
  function draw1(){   // 같은 통이 세 번 넘게 이어지지 않게, 같은 물건은 연달아 안 나오게
    if (!deck.length) deck = ITEMS.map((_, k) => k).sort(() => rnd() - .5);
    let k = deck.pop();
    if (k === lastKind && deck.length) { const j = deck.pop(); deck.unshift(k); k = j; }
    lastKind = k;
    return ITEMS[k];
  }
  function spawn(){
    const it = draw1();
    nItems++;
    item = { it, st: 'in', t0: gt, lim: limit(gt), x: Lb.ix, y: Lb.iy - Lb.size * 1.2, a: 1, sc: 1 };
    setBanner();
  }
  function setBanner(sub){
    if (!item) return;
    const hint = nItems <= 2 ? '힌트: ' + BINS[item.it.bin].name + ' 통' : '아래로 밀어서 쏙! (통을 눌러도 돼요)';
    banner.innerHTML = '<span class="gb">♻️ <em>' + item.it.name + '</em>' + josa(item.it.name) + ' 어디로?</span><span class="gs">' + (sub || hint) + '</span>';
  }
  function setCombo(){
    combo.textContent = streak >= 2 ? '🔥×' + streak : '';
    combo.classList.toggle('on', streak >= 2);
    if (streak >= 2) { combo.classList.remove('pop'); void combo.offsetWidth; combo.classList.add('pop'); }
  }
  function float(text, px, py, col){ floats.push({ text, x: px, y: py, t0: gt, col }); }
  // 통으로 던지기
  function throwTo(ctx, k){
    if (!item || (item.st !== 'idle' && item.st !== 'drag' && item.st !== 'in')) return;
    const ok = k === item.it.bin, b = Lb.bins[k];
    item.st = ok ? 'fly' : 'bad'; item.t1 = gt; item.k = k; item.fx = item.x; item.fy = item.y;
    if (ok) {
      streak++; hits++; bestStreak = Math.max(bestStreak, streak);
      const pts = 10 + Math.min(10, (streak - 1) * 2);
      ctx.add(pts); ctx.sfx('pop'); setTimeout(() => ctx.sfx('ding'), 90);
      float('+' + pts, b.cx, b.y - 18, C.gold);
      bounceBin = k; bounceAt = gt;
      setCombo();
    } else {
      streak = 0; miss++;
      ctx.add(-5); ctx.sfx('fail');
      float('−5', b.cx, b.y - 18, C.orange);
      flashBin = item.it.bin; flashAt = gt;
      setBanner('❌ ' + item.it.name + ' → <em>' + BINS[item.it.bin].name + '</em> 통이에요');
      banner.classList.remove('pop', 'shake'); void banner.offsetWidth; banner.classList.add('shake');
      setCombo();
    }
  }
  function timeout(ctx){
    streak = 0; miss++;
    ctx.add(-3); ctx.sfx('fail');
    float('놓쳤어요 −3', Lb.ix, Lb.iy - Lb.size * .7, C.orange);
    flashBin = item.it.bin; flashAt = gt;
    setBanner('⏰ ' + item.it.name + ' → <em>' + BINS[item.it.bin].name + '</em> 통이었어요');
    item.st = 'drop'; item.t1 = gt;
    setCombo();
  }

  /* ---------- 손가락 ---------- */
  const samples = [];
  function onDown(e){
    if (!env.playing() || !item || !e.isPrimary) return;
    const px = e.clientX, py = e.clientY;
    if (py >= Lb.binTop - 6 && py <= Lb.binTop + Lb.binH + 8) { throwTo(env.ctx(), binAt(px)); return; }   // 통을 누르면 바로 쏙
    if (py < Lb.bb || (item.st !== 'idle' && item.st !== 'in')) return;
    item.st = 'drag';
    drag = { id: e.pointerId, ox: item.x - px, oy: item.y - py };
    samples.length = 0; samples.push({ x: px, y: py, t: performance.now() });
    try { cv.setPointerCapture(e.pointerId); } catch (er) { /* */ }
  }
  function onMove(e){
    if (!drag || e.pointerId !== drag.id || !item || item.st !== 'drag') return;
    item.x = clamp(e.clientX + drag.ox, 20, W - 20); item.y = clamp(e.clientY + drag.oy, Lb.bb, Lb.binTop + Lb.binH * .6);
    samples.push({ x: e.clientX, y: e.clientY, t: performance.now() }); while (samples.length > 6) samples.shift();
    overBin = item.y > Lb.binTop - Lb.size * .3 ? binAt(item.x) : -1;
  }
  function onUp(e){
    if (!drag || e.pointerId !== drag.id) return;
    drag = null; overBin = -1;
    if (!item || item.st !== 'drag') return;
    const ctx = env.ctx();
    if (item.y > Lb.binTop - Lb.size * .3) { throwTo(ctx, binAt(item.x)); return; }
    // 휙 밀었으면 그 방향의 통으로
    const a = samples[0], b = samples[samples.length - 1], dt = Math.max(1, b.t - a.t), vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
    if (samples.length >= 2 && vy > .35 && b.t - a.t < 260) { const px = item.x + vx / vy * (Lb.binTop + Lb.binH * .3 - item.y); throwTo(ctx, binAt(clamp(px, 0, W))); return; }
    item.st = 'back'; item.t1 = gt; item.fx = item.x; item.fy = item.y;   // 제자리로
  }
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);

  /* ---------- 그리기 ---------- */
  function drawBin(b, k){
    const B = BINS[k], hl = (gt - flashAt < .9 && flashBin === k), bo = bounceBin === k ? Math.max(0, 1 - (gt - bounceAt) / .35) : 0, over = overBin === k;
    x.save(); x.translate(b.cx, b.y + b.h);
    const sc = 1 + (over ? .06 : 0) + .08 * Math.sin(bo * Math.PI);
    x.scale(sc, sc);
    const w = b.w, h = b.h - 14;
    // 몸통 (아래가 살짝 좁아요)
    x.beginPath(); x.moveTo(-w / 2 + 2, -h); x.lineTo(w / 2 - 2, -h); x.lineTo(w / 2 - 6, 0); x.lineTo(-w / 2 + 6, 0); x.closePath(); fill(x, B.col);
    x.globalAlpha = .18; x.beginPath(); x.moveTo(w * .12, -h); x.lineTo(w / 2 - 2, -h); x.lineTo(w / 2 - 6, 0); x.lineTo(w * .18, 0); x.closePath(); fill(x, C.navy); x.globalAlpha = 1;
    // 뚜껑 (입구)
    rr(x, -w / 2 - 2, -h - 14 - (bo ? 6 * Math.sin(bo * Math.PI) : 0), w + 4, 14, 5); fill(x, C.dark);
    rr(x, -w / 2 + 8, -h - 10 - (bo ? 6 * Math.sin(bo * Math.PI) : 0), w - 16, 5, 3); fill(x, C.navy);
    // 이름
    x.fillStyle = B.ink; x.textAlign = 'center'; x.textBaseline = 'middle';
    let fs = Math.min(17, w * .24); x.font = '900 ' + fs + 'px ' + FONT;
    const tw = x.measureText(B.name).width; if (tw > w - 10) { fs *= (w - 10) / tw; x.font = '900 ' + fs + 'px ' + FONT; }
    x.fillText(B.name, 0, -h * .52);
    // 재활용 표시 (화살표 고리)
    x.strokeStyle = B.ink; x.lineWidth = 2.2; x.globalAlpha = .6;
    x.beginPath(); x.arc(0, -h * .24, Math.min(10, w * .12), -.3, Math.PI * 1.6); x.stroke(); x.globalAlpha = 1;
    if (hl || over) { x.lineWidth = 3.5; x.strokeStyle = C.gold; x.beginPath(); x.moveTo(-w / 2 + 2, -h - 16); x.lineTo(w / 2 - 2, -h - 16); x.lineTo(w / 2 - 2, -h); x.lineTo(w / 2 - 6, 0); x.lineTo(-w / 2 + 6, 0); x.lineTo(-w / 2 + 2, -h); x.closePath(); x.stroke(); }
    x.restore();
    if (hl) {   // "여기!" 화살표
      x.save(); x.fillStyle = C.gold; x.textAlign = 'center'; x.font = '900 15px ' + FONT;
      const yy = b.y - 30 - 4 * Math.sin(gt * 12);
      rr(x, b.cx - 24, yy - 13, 48, 24, 10); fill(x, C.orange); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText('여기!', b.cx, yy - 1);
      x.restore();
    }
  }
  function draw(){
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    if (!Lb) return;
    // 아래쪽 어둡게 (통이 잘 보이게)
    const g = x.createLinearGradient(0, Lb.iy - Lb.size, 0, Lb.mt);
    g.addColorStop(0, 'rgba(20,26,64,0)'); g.addColorStop(.45, 'rgba(20,26,64,.55)'); g.addColorStop(1, 'rgba(20,26,64,.85)');
    x.fillStyle = g; x.fillRect(0, Lb.iy - Lb.size, W, Lb.mt - (Lb.iy - Lb.size));
    Lb.bins.forEach(drawBin);
    // 물건
    if (item) {
      const s = Lb.size, it = item;
      if (it.st === 'idle' || it.st === 'drag' || it.st === 'in') {   // 받침 원 + 남은 시간 고리
        const k = it.st === 'in' ? 1 : clamp(1 - (gt - it.t0) / it.lim, 0, 1);
        x.save(); x.translate(Lb.ix, Lb.iy);
        x.beginPath(); x.arc(0, 0, s * .62, 0, Math.PI * 2); x.fillStyle = 'rgba(20,26,64,.55)'; x.fill();
        x.lineWidth = 5; x.strokeStyle = 'rgba(255,227,166,.18)'; x.stroke();
        x.beginPath(); x.arc(0, 0, s * .62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); x.strokeStyle = k < .3 ? C.orange : C.gold; x.lineCap = 'round'; x.stroke();
        x.restore();
      }
      x.save(); x.translate(it.x, it.y); x.scale(it.sc, it.sc); x.globalAlpha = clamp(it.a, 0, 1);
      if (it.st === 'drag') x.rotate(Math.sin(gt * 18) * .04);
      it.it.draw(x, s);
      x.restore();
      if (it.st === 'idle' || it.st === 'in' || it.st === 'drag') {   // 이름표
        x.save(); x.font = '900 17px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
        const tw = x.measureText(it.it.name).width + 22, yy = (it.st === 'drag' ? it.y : Lb.iy) + s * .62 + 4;
        rr(x, (it.st === 'drag' ? it.x : Lb.ix) - tw / 2, yy - 13, tw, 26, 13); fill(x, C.cream);
        x.fillStyle = C.navy; x.fillText(it.it.name, it.st === 'drag' ? it.x : Lb.ix, yy);
        x.restore();
      }
    }
    // +10 · −5
    floats = floats.filter(f => gt - f.t0 < .9);
    floats.forEach(f => {
      const k = (gt - f.t0) / .9;
      x.save(); x.globalAlpha = 1 - k * k; x.font = '900 24px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineWidth = 5; x.strokeStyle = C.navy; x.strokeText(f.text, f.x, f.y - 36 * easeOut(k)); x.fillStyle = f.col; x.fillText(f.text, f.x, f.y - 36 * easeOut(k));
      x.restore();
    });
  }

  /* ---------- 움직임 ---------- */
  function step(ctx){
    if (!item) { if (gt >= nextAt && ctx.state === 'play') spawn(); return; }
    const it = item;
    if (it.st === 'in') { const k = clamp((gt - it.t0) / .25, 0, 1); it.y = Lb.iy - Lb.size * 1.2 * (1 - easeOut(k)); it.x = Lb.ix; if (k >= 1) { it.st = 'idle'; it.t0 = gt; } }
    else if (it.st === 'idle') { it.x = Lb.ix; it.y = Lb.iy + Math.sin(gt * 4) * 2; }
    if ((it.st === 'idle' || it.st === 'drag') && gt - it.t0 > it.lim) { if (drag) drag = null; overBin = -1; timeout(ctx); }
    if (it.st === 'back') { const k = clamp((gt - it.t1) / .18, 0, 1), e = easeOut(k); it.x = it.fx + (Lb.ix - it.fx) * e; it.y = it.fy + (Lb.iy - it.fy) * e; if (k >= 1) it.st = 'idle'; }
    if (it.st === 'fly' || it.st === 'bad') {
      const b = Lb.bins[it.k], k = clamp((gt - it.t1) / .22, 0, 1), e = easeOut(k);
      it.x = it.fx + (b.cx - it.fx) * e; it.y = it.fy + (b.y - 10 - it.fy) * e - Math.sin(k * Math.PI) * 40; it.sc = 1 - .65 * e;
      if (it.st === 'bad' && k >= 1) { it.st = 'out'; it.t1 = gt; it.fx = it.x; it.fy = it.y; }
      else if (k >= 1) { item = null; nextAt = gt + .12; }
    }
    if (it.st === 'out') { const k = clamp((gt - it.t1) / .35, 0, 1); it.x = it.fx + (it.fx > W / 2 ? 1 : -1) * 70 * k; it.y = it.fy - 60 * Math.sin(k * Math.PI * .8) + 80 * k * k; it.a = 1 - k; if (k >= 1) { item = null; nextAt = gt + .2; } }
    if (it.st === 'drop') { const k = clamp((gt - it.t1) / .35, 0, 1); it.y = Lb.iy + 140 * k * k; it.a = 1 - k; if (k >= 1) { item = null; nextAt = gt + .2; } }
  }

  return {
    id: 'recycle', title: '분리수거', emoji: '♻️', dur: 45,
    rule: '가운데 나온 물건을 아래 알맞은 통으로 밀어 넣어요',
    notes: ['맞히면 <b>+10점</b>, 연속으로 맞히면 보너스', '틀리면 <b>−5점</b> · 시간 안에 못 넣으면 <b>−3점</b>', '통을 눌러도 쏙 들어가요 · 갈수록 빨라져요!'],
    async enter(){
      document.body.dataset.game = 'recycle';
      item = null; floats = []; streak = bestStreak = hits = miss = nItems = 0; gt = 0; nextAt = 0; flashBin = bounceBin = overBin = -1; deck = []; lastKind = -1;
      setCombo();
      banner.innerHTML = '<span class="gb">♻️ 분리수거 준비!</span><span class="gs">물건을 알맞은 통으로 쏙쏙</span>';
      banner.classList.remove('pop', 'shake');
      measure();
      const st = camState();
      if (st) await rig.flyTo(st, .8);
      return true;
    },
    begin(){ gt = 0; nextAt = 0; },
    tick(ctx, t){ gt = t; step(ctx); },
    tap(){},
    frame(ctx){ if (ctx.state === 'over' || ctx.state === 'result') item = null; draw(); },
    end(){
      item = null; drag = null; overBin = -1;
      banner.innerHTML = '<span class="gb">⏰ 시간 끝!</span><span class="gs">정답 ' + hits + '개</span>';
    },
    stats: () => [['정답', hits + '개'], ['최고 연속', bestStreak + '번'], ['실수', miss + '번']],
    layout(){ measure(); const st = camState(); if (st) rig.apply(st); },
    cleanup(){
      if (document.body.dataset.game === 'recycle') delete document.body.dataset.game;
      item = null; drag = null; floats = [];
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
      banner.innerHTML = ''; combo.textContent = ''; combo.classList.remove('on');
    },
    // 테스트용
    peek: () => item ? { name: item.it.name, bin: item.it.bin, st: item.st, binX: Lb.bins.map(b => b.cx), binY: Lb.binTop + Lb.binH / 2, ix: Lb.ix, iy: Lb.iy } : null
  };
}
