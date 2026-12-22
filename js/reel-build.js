/* 🏗️ 랜선아파트 릴스 '방 짓기' (build.html · 2026-12-21~)
   댓글로 주문받은 방을 빈 방부터 하나씩 지어요. 모든 움직임은 시간 t(초) 하나로 → ?t=8 이면 8초 장면, window.renderAt(초)
   · 0초 다 지어진 주인공 방(마지막 방) + 첫 자막 → 방 셋을 차례로: 빈 방 → 벽지·바닥 → 가구가 박자마다 하나씩 → 불이 켜져요 → 완성
     → 방이 창문으로 쏙 → 단지 전경 + "이번 편 ○세대 입주" → 이번 편 입주 명단 → "원하는 방을 댓글로 주문하세요"
     → 주인공 창문으로 들어가 첫 장면 (마지막 프레임 = 첫 프레임 · 반복 재생이 이어져요)
   · 박자: 96 BPM (한 박 0.625초) · 방 하나 8박 = 5초 · 가구는 16분음표마다 하나 · 불은 5박째
   · 📢 오늘의 사건 (config.reel.event · 2026-12-22~): 마지막 방 바로 앞 8박 — 그 앞 방 창문에서 단지로 물러나요 → 댓글 카드 → 사건(대왕 리스가 쿵 + 첫눈)
     → 마지막 방 창문으로 들어가요 · 마지막 방 창밖엔 그때부터 눈이 와요 (첫 장면도 그 방이라 반복 재생이 이어져요)
   · 방 설계: data/rooms-designed.js (주민 아이디 → 벽지·바닥·가구·창밖·효과) · 순서 = config.js highlight (마지막 = 첫 장면 방)
     설계가 없는 주민은 댓글로 지어 준 원래 방(직업·취미 소품)을 그대로 지어요
   · 방은 게임 방 보기와 같은 방(js/game/myroom.js buildRoomSet)을 실내 무대(js/reel-room.js)로 · 단지는 js/world */
import * as THREE from 'three';
import { C, mat, boost, litColorOf, litValue, makeGrid, FH, PL, BD, makeDongShared, dongTexture, buildDong, setFloors, buildGround, placeGround,
  makeDeco, skyTexture, addLights, makeClouds, placeClouds, basis, createRenderer, createComposer, bloomFor, pickResidents, dayMs, addRibbons, frontDong, kit, mergeStatic } from './world/index.js';
import { buildFacility } from './world/facility.js';
import { createRoomStage } from './reel-room.js';
import { ROOM_LAYOUTS } from './reel-props.js';
import { upgrade } from './game/interior.js';
import { windowView } from './game/winview.js';
import { tone } from './game/surfaces.js';
import { makeDesignItem, makeButterflies } from './reel-build-props.js';

/* ================= 작은 도구 ================= */
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const clamp01 = x => clamp(x, 0, 1);
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const smr = x => x * x * x * (x * (x * 6 - 15) + 10);
const easeOut = x => 1 - Math.pow(1 - x, 3);
const easeIn = x => x * x * x;
const popOut = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };   // 10% 튕겨요
const lerp = (a, b, k) => a + (b - a) * k;
const deg = Math.PI / 180;
const r2 = x => Math.round(x * 100) / 100;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const near = (a, b, e = .02) => Math.abs(a - b) < e;
const trap = (x, a = .16) => x <= 0 ? 0 : x >= 1 ? 1 : x < a ? x * x / (2 * a * (1 - a)) : x > 1 - a ? 1 - (1 - x) * (1 - x) / (2 * a * (1 - a)) : (x - a / 2) / (1 - a);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hiTxt = s => esc(s).replace(/\[([^\]]+)\]/g, '<em>$1</em>');   // [ ] = 노란 글씨
const lines = s => String(s).split('/').map(x => x.trim()).filter(Boolean);

/* ================= 설정·주민 ================= */
const CFG = Object.assign({ name: '랜선아파트', startDate: '', milestones: [], highlight: [], reel: {} }, window.APT_CONFIG || {});
const core = window.AptCore;
const qs = new URLSearchParams(location.search);
const norm = s => core ? core.idNorm(s) : String(s || '').replace(/^@/, '').trim().toLowerCase();
const { residents, demoOn: DEMO_ON, demo: DEMO } = pickResidents(qs, core, CFG);
const N = residents.length;
const G = makeGrid(CFG);
const { PER, PER_DONG, BW, dongOf, unitName, dongPos, layoutFor, plotPos, winWorld } = G;

// 새 주민 = 이번 편에 처음 나오는 주민 (config.newFrom: 날짜면 그날부터 · 아이디면 그 사람부터 · 비우면 가장 최근 입주일)
const dates = residents.map(r => r.date).filter(Boolean).sort();
const lastDate = dates.length ? dates[dates.length - 1] : '';
const NF = DEMO_ON ? '' : String(CFG.newFrom || '').trim();
const NEW_FROM = /^\d{4}-\d{2}-\d{2}$/.test(NF) ? NF : '';
const nfRes = NF && !NEW_FROM ? residents.find(r => r.key === norm(NF)) : null;
const isNew = r => nfRes ? r.i >= nfRes.i : NEW_FROM ? !!r.date && r.date >= NEW_FROM : !!lastDate && r.date === lastDate;
const newOnes = residents.filter(isNew);
const startD = dayMs(CFG.startDate) || dayMs(dates[0]);
const dayNo = Number.isFinite(startD) && Number.isFinite(dayMs(lastDate)) ? Math.max(1, Math.round((dayMs(lastDate) - startD) / 864e5) + 1) : 1;

// 방 설계 (아이디는 대소문자·@ 없이 맞춰요)
const DES = new Map(Object.entries(window.DESIGNED_ROOMS || {}).map(([k, v]) => [norm(k), v]));
// 짓는 방: config.highlight 순서 (마지막 = 첫 장면 방) → 없으면 설계가 있는 주민 → 그것도 없으면 가장 최근 주민 셋
let hl = DEMO_ON ? [] : (Array.isArray(CFG.highlight) ? CFG.highlight : [CFG.highlight]).filter(Boolean).map(norm)
  .map(k => residents.find(r => r.key === k)).filter(Boolean);
hl = [...new Set(hl)];
if (!hl.length) hl = [...DES.keys()].map(k => residents.find(r => r.key === k)).filter(Boolean);
if (!hl.length) hl = (newOnes.length ? newOnes : residents).slice(-3);
if (!hl.length) hl = [Object.assign({ id: '예시', key: '예시', i: 0, tags: 0, date: '', job: '간호사', hobby: '캠핑' }, core ? core.matchEmojis('간호사', '캠핑') : { jobList: [], hobList: [], jobL: '간호사', hobL: '캠핑' })];
hl = hl.slice(0, 3);
const nR = hl.length;
const HERO = hl[nR - 1];
const designOf = r => DES.get(r.key) || { order: [r.job, r.hobby].filter(Boolean), bg: 'dusk', view: 'sunset', room: null, items: [] };

/* ================= 📢 오늘의 사건 (config.reel.event) =================
   주민 댓글 하나가 단지에서 진짜로 일어나요 (좋아요 수는 우리가 못 보니 '베스트 댓글'이라고 하지 않아요)
   { by: '아이디', text: '댓글 (/ 는 줄 바꿈)', title: '사건 자막 ([ ] 노란 글씨 · / 줄 바꿈)', small: '작은 줄 (비우면 "@아이디 님 댓글 그대로 ✨")', fx: 'wreath' }
   fx 'wreath' = 그 주민이 사는 동 외벽에 대왕 크리스마스 리스가 쿵 + 첫눈 + 창문이 차례로 반짝 (주민이 아니면 마지막 방 동)
   ?event=0 → 사건 없이 · ?event=demo → 예시 사건 */
const RCF = CFG.reel || {};
const qEv = qs.get('event');
const EV_DEMO = { by: 'lanseon.apt', text: '단지에 대왕 리스 / 달아 주세요!', title: '[대왕 리스]가 / 진짜 걸렸어요 🎄', fx: 'wreath' };
const EVR = qEv === '0' ? null : qEv === 'demo' ? EV_DEMO : RCF.event && typeof RCF.event === 'object' ? RCF.event : null;
const EV_FX = ['wreath'];
const EV = EVR && nR >= 2 && String(EVR.text || '').trim() && EV_FX.includes(EVR.fx || 'wreath') ? {
  by: String(EVR.by || '').replace(/^@/, '').trim(), text: String(EVR.text).trim(),
  title: String(EVR.title || '[대왕 리스]가 / 진짜 걸렸어요 🎄').trim(), small: String(EVR.small || '').trim(), fx: 'wreath' } : null;
if (EVR && !EV) console.warn('config.reel.event: 방 짓기 릴스는 fx "wreath"만 돼요 (방이 둘 이상일 때) → 사건 없이 만들어요');
const EV_RES = EV ? residents.find(r => r.key === norm(EV.by)) || null : null;

/* ================= 타임라인 (96 BPM) =================
   0 ~ 1.25        다 지어진 주인공 방 + 첫 자막 (천천히 다가가요) → 휙
   1.25 + 5k       k번째 방 5초: 0 휙 들어오며 빈 방 + 주문서 → 0.3 벽지·바닥 → 0.625 가구가 16분음표마다 하나씩 → 3.125 불이 켜져요 + 완성 → 4.78 휙
   마지막 방 끝     방이 물러나며 빛 → 그 방 창문에서 단지 전경으로 물러나요 + "이번 편 ○세대 입주"
   → 이번 편 입주 명단 (2.5초) → "원하는 방을 댓글로 주문하세요" → 주인공 창문으로 들어가 빛 → 첫 장면
   📢 사건이 있으면 마지막 방 바로 앞에 8박(5초): 0 빛 → 그 앞 방 창문에서 단지로 물러나요 → 0.25 댓글 카드 → 3박째 리스가 쿵 + 반짝 + 첫눈 + 창문 물결
     → 자막 → 4.05 마지막 방 창문으로 들어가 빛 → 마지막 방 (전체 27.5초 · 브금 11마디) */
const BPM = 96, BEAT = 60 / BPM;
const T_HOOK = 2 * BEAT, ROOM = 8 * BEAT;
const EVK = EV ? nR - 2 : -9;            // 사건은 이 방 다음 (마지막 방 바로 앞)
const EV_LEN = EV ? 8 * BEAT : 0;
const ROOM_T = k => T_HOOK + k * ROOM + (k > EVK ? EV_LEN : 0);
const EV0 = EV ? ROOM_T(EVK) + ROOM : -1, EV1 = EV0 + EV_LEN;
const FX0 = EV0 + 3 * BEAT;             // 리스가 쿵 (사건 3박째)
const EV_BACK1 = EV0 + .9, EV_DIVE0 = EV1 - .95;
const recedes = k => k === nR - 1 || k === EVK;   // 방이 빛 속으로 물러나는 방 (그다음이 단지)
const roomAt = t => { for (let k = nR - 1; k >= 0; k--) if (t >= ROOM_T(k)) return t < ROOM_T(k) + ROOM ? k : -1; return -1; };
const U = { in: .24, card0: .04, card1: .3, type0: .14, type1: .6, paint0: .3, paint1: .62, p0: BEAT, lights: 5 * BEAT, out: ROOM - .22 };
const EXT0 = ROOM_T(nR - 1) + ROOM;
const ROLL_ON = newOnes.length > 0;
const STAT_LEN = 2 * BEAT, ROLL_LEN = ROLL_ON ? 4 * BEAT : 0, CTA_LEN = 4 * BEAT;
const ROLL0 = EXT0 + STAT_LEN, ROLL1 = ROLL0 + ROLL_LEN, CTA0 = ROLL1, DUR = CTA0 + CTA_LEN;
const BACK1 = EXT0 + .95;               // 단지로 물러나기 끝
const DIVE0 = DUR - 1.0, CUT_END = DUR - .14;   // 주인공 창문으로 들어가기 · 빛 속에서 방으로 바뀌는 순간
const FLASH = [[EXT0 - .2, EXT0, EXT0 + .32], [CUT_END - .2, CUT_END, DUR],   // 빛 (오르기 시작 · 가장 밝음 · 사라짐)
  ...(EV ? [[EV0 - .2, EV0, EV0 + .32], [EV1 - .2, EV1, EV1 + .32]] : [])];

/* ================= 렌더러 · 단지 ================= */
const W = 1080, HPX = 1920;
const stage = document.getElementById('stage'), canvas = document.getElementById('gl');
const renderer = createRenderer(canvas);
renderer.info.autoReset = false;
renderer.localClippingEnabled = true;   // 벽지·바닥이 칠해지는 장면 (잘라 그리기)
const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 400);
scene.background = skyTexture(core);
const extL = addLights(scene), extL0 = { hemi: extL.hemi.intensity, sun: extL.sunL.intensity, fill: extL.fill.intensity };   // 📢 사건 때 밤이 내려요 (driveEvent)
const goals = (CFG.milestones || []).filter(m => m && +m.at > 0).map(m => ({ at: +m.at, name: String(m.name || '시설'), verb: m.verb || '생겨요' })).sort((a, b) => a.at - b.at);
const facGoals = goals.filter(g => g.at <= N).slice(-(G.PLOTS || 1)).reverse();
const ND = G.dongCount(N), FLOORS = G.finalFloors(N), LAY = layoutFor(ND);
const SH = makeDongShared();
const frontD = frontDong(G, ND);
const dongs = [];
for (let d = 0; d < ND; d++) { const D = buildDong(scene, d, G, SH, FLOORS[d], FLOORS[d], { bbq: d === frontD }); setFloors(D, FLOORS[d], G); dongs.push(D); }
addRibbons(dongs, G, residents);
const winTotal = FLOORS.reduce((a, f) => a + f * PER, 0);
const ground = buildGround(scene); placeGround(ground, LAY);
const deco = makeDeco(scene, G, ND, core, { plots: Math.max(1, facGoals.length) }); deco.build(ND);
const facs = facGoals.map((g, k) => { const f = buildFacility(g); f.group.position.copy(plotPos(LAY, k)); f.group.rotation.y = Math.PI / 4; scene.add(f.group); return f; });
const clouds = makeClouds(scene, core);

// 창문 불빛: 주민 집은 늘 켜져 있고, 명단이 흐르는 동안 이번 편 새 집이 탁탁탁 반짝여요
const litColor = residents.map(r => litColorOf(r, core));
const flashT = new Float32Array(N).fill(-1);
const TICKS = [];
if (ROLL_ON) {
  const order = newOnes.slice().sort((a, b) => (core ? core.hash('on|' + a.key) - core.hash('on|' + b.key) : a.i - b.i));
  const nI = order.length, BEATS = 8;
  order.forEach((r, j) => {
    const x = Math.min(BEATS - 1, Math.floor((j + .5) / nI * BEATS)) / (BEATS - 1);
    flashT[r.i] = ROLL0 + .1 + (ROLL_LEN - .5) * x; TICKS.push(flashT[r.i]);
  });
}
const flashAmp = 1.6 * clamp(8 / Math.max(1, newOnes.length), .25, 1);   // 한꺼번에 많이 반짝이면 약하게
const tmpC = new THREE.Color();
function updateWindows(t){
  dongs.forEach(D => { D.dirty = false; });
  for (let i = 0; i < N; i++) {
    const D = dongs[dongOf(i)]; if (!D) continue;
    const k = i % PER_DONG;
    let e = 0;
    if (flashT[i] >= 0 && t >= flashT[i]) e = Math.exp(-(t - flashT[i]) * 5) * flashAmp;
    if (i === HERO.i && HERO.key !== '예시') {   // 주인공 창문: 방이 쏙 들어갈 때 · 다시 들어갈 때 밝아요
      if (t >= EXT0 - .1 && t < BACK1 + .6) e = Math.max(e, 2.2 * Math.exp(-Math.max(0, t - EXT0) * 2.2));
      if (t >= DIVE0) e = Math.max(e, 2.2 * smr(seg(t, DIVE0, CUT_END)));
      if (EV && t >= EV_DIVE0 && t < EV1 + .1) e = Math.max(e, 2.2 * smr(seg(t, EV_DIVE0, EV1)));   // 사건 끝: 마지막 방 창문으로 들어가요
    }
    if (EV) {
      if (i === hl[EVK].i && t >= EV0 - .1 && t < EV_BACK1 + .6) e = Math.max(e, 2.2 * Math.exp(-Math.max(0, t - EV0) * 2.2));   // 사건 앞 방 창문에서 물러나요
      if (t >= evWave[i] && t < evWave[i] + 1.6) e = Math.max(e, 1.4 * Math.exp(-(t - evWave[i]) * 4));   // 리스가 걸리면 창문이 물결처럼 반짝
    }
    const level = e < .002 ? 1 : 1 + e;
    if (D.state[k] === level) continue;
    D.state[k] = level; D.dirty = true;
    D.wins.setColorAt(k, litValue(litColor[i], tmpC, level));
  }
  dongs.forEach(D => { if (D.dirty) D.wins.instanceColor.needsUpdate = true; });
}

/* ================= 단지 카메라 (정사영 · reel.js와 같은 방법) ================= */
const pxK = st => st.H * 2 / HPX;
function fitState(pts, az, R, zoom = 1){
  const B = basis(az); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, zs = 0;
  pts.forEach(p => { const X = p.dot(B.r), Y = p.dot(B.u); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); zs += p.dot(B.d); });
  const k = Math.max((x1 - x0) / (R.x1 - R.x0), (y1 - y0) / (R.y1 - R.y0)) * zoom;
  const XT = (x0 + x1) / 2 - ((R.x0 + R.x1) / 2 - W / 2) * k, YT = (y0 + y1) / 2 + ((R.y0 + R.y1) / 2 - HPX / 2) * k;
  return { T: B.r.clone().multiplyScalar(XT).addScaledVector(B.u, YT).addScaledVector(B.d, zs / pts.length), H: k * HPX / 2, az };
}
function focusState(P, px, py, H, az){
  const B = basis(az), k = H * 2 / HPX;
  const XT = P.dot(B.r) - (px - W / 2) * k, YT = P.dot(B.u) + (py - HPX / 2) * k;
  return { T: B.r.clone().multiplyScalar(XT).addScaledVector(B.u, YT).addScaledVector(B.d, P.dot(B.d)), H, az };
}
const RHO = 1.3;
function zoomSt(A, B, k){   // 줌과 이동을 한 번에 (멀리 갈수록 중간에 물러났다가 다가가요)
  if (k <= 0) return A;
  if (k >= 1) return B;
  const az = lerp(A.az, B.az, k), Bs = basis((A.az + B.az) / 2), D = B.T.clone().sub(A.T);
  const dx = D.dot(Bs.r), dy = D.dot(Bs.u), d1 = Math.hypot(dx, dy);
  const w0 = 2 * A.H * W / HPX, w1 = 2 * B.H * W / HPX, r2_ = RHO * RHO, r4 = r2_ * r2_;
  let u, w;
  if (d1 < 1e-4) { u = k; w = w0 * Math.pow(w1 / w0, k); }
  else {
    const b0 = (w1 * w1 - w0 * w0 + r4 * d1 * d1) / (2 * w0 * r2_ * d1), b1 = (w1 * w1 - w0 * w0 - r4 * d1 * d1) / (2 * w1 * r2_ * d1);
    const R0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), R1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), sk = k * (R1 - R0) / RHO;
    u = w0 / (r2_ * d1) * (Math.cosh(R0) * Math.tanh(RHO * sk + R0) - Math.sinh(R0));
    w = w0 * Math.cosh(R0) / Math.cosh(RHO * sk + R0);
  }
  return { T: A.T.clone().addScaledVector(D, u), H: w / 2 * HPX / W, az };
}
function applyCam(st){
  const B = basis(st.az);
  cam.position.copy(st.T).addScaledVector(B.d, 150);
  cam.up.set(0, 1, 0); cam.lookAt(st.T);
  const hw = st.H * W / HPX;
  cam.left = -hw; cam.right = hw; cam.top = st.H; cam.bottom = -st.H;
  cam.updateProjectionMatrix();
}
function dongPts(pts, d, pad = 0){
  const p = dongPos(d), top = PL + FLOORS[d] * FH + 1.0;
  for (const dx of [-BW / 2 - pad, BW / 2 + pad]) for (const dz of [-BD / 2 - pad, BD / 2 + pad]) for (const y of [0, top]) pts.push(V(p.x + dx, y, p.z + dz));
  return pts;
}
const azAt = t => (38 + 12 * smr(seg(t, EXT0, DUR))) * deg;
const WIDE = { x0: 40, x1: 1040, y0: 600, y1: 1500 };
function wideState(t){
  const pts = [];
  for (let k = 0; k < Math.max(1, facGoals.length); k++) { const P = plotPos(LAY, k); for (const dx of [-1.2, 1.2]) for (const dz of [-1.2, 1.2]) pts.push(P.clone().add(V(dx, 0, dz))); }
  for (let d = 0; d < ND; d++) dongPts(pts, d);
  return fitState(pts, azAt(t), WIDE, 1.04 - .06 * seg(t, EXT0, DUR));
}
const heroWin = HERO.key !== '예시' && N ? winWorld(HERO.i) : V(0, 4, 0);
const winSt = t => focusState(heroWin, W / 2, HPX * .52, .7, azAt(t));
function extState(t){
  if (t < BACK1) return zoomSt(winSt(t), wideState(t), smr(seg(t, EXT0, BACK1)));
  if (t >= DIVE0) return zoomSt(wideState(t), winSt(t), easeIn(seg(t, DIVE0, CUT_END)) * .25 + .75 * smr(seg(t, DIVE0, CUT_END)));
  return wideState(t);
}
// 📢 사건 카메라: 앞 방 창문에서 물러나 리스 자리로 (천천히 돌며 조금씩 물러나요) → 끝에 마지막 방 창문으로 들어가요
const evAz = t => (37 + 4 * smr(seg(t, EV0, EV1))) * deg;
const evFromWin = EV ? winWorld(hl[EVK].i) : V(0, 4, 0);
const evFrame = t => focusState(WREATH_C, W / 2, HPX * .5, lerp(8.0, 8.7, smr(seg(t, FX0 + .25, EV_DIVE0 + .3))), evAz(t));
function evState(t){
  if (t < EV_BACK1) return zoomSt(focusState(evFromWin, W / 2, HPX * .52, .7, evAz(t)), evFrame(t), smr(seg(t, EV0, EV_BACK1)));
  if (t >= EV_DIVE0) return zoomSt(evFrame(t), focusState(heroWin, W / 2, HPX * .52, .7, evAz(t)), easeIn(seg(t, EV_DIVE0, EV1)) * .25 + .75 * smr(seg(t, EV_DIVE0, EV1)));
  return evFrame(t);
}

/* ================= 화면 · 후처리 · 실내 무대 ================= */
const { composer, bloom } = createComposer(renderer, scene, cam, W, HPX);
const rs = createRoomStage({ renderer, composer, core, sky: scene.background, ext: { scene, cam }, W, H: HPX, date: lastDate });
const bufH = () => HPX * renderer.getPixelRatio();

// 방 뒤 배경 (설계 bg): 해 질 녘 · 초저녁 · 밤
function bgTex(kind){
  const S = { dusk: [C.plum, C.coral, C.peach], twilight: [C.navy, C.indigo, C.plum], night: [C.navy, C.navy, C.indigo] }[kind] || [C.navy, C.indigo, C.plum];
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
  const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, S[0]); g.addColorStop(.55, S[1]); g.addColorStop(1, S[2]);
  x.fillStyle = g; x.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const BG_TEX = {};
const bgOf = k => BG_TEX[k] || (BG_TEX[k] = bgTex(k));

// 레이아웃·거울·나무 색·의자 색을 설계대로 (방 주사위의 1·2·9·10번째 값만 바꿔요 · 나머지는 원래 주사위 그대로)
const WOOD = ['brown', 'mold', 'cream', 'dark'], CHAIR = ['orange', 'gold', 'dark', 'green', 'plum'];
function designCore(D){
  if (!core) return null;
  const fix = {};
  if (D.layout != null) fix[1] = (clamp(D.layout | 0, 0, 2) + .5) / 3;
  if (D.mirror != null) fix[2] = D.mirror ? .25 : .75;
  if (WOOD.includes(D.wood)) fix[9] = (WOOD.indexOf(D.wood) + .5) / 4;
  if (CHAIR.includes(D.chair)) fix[10] = (CHAIR.indexOf(D.chair) + .5) / 5;
  return Object.assign({}, core, { rng(seed){ const f = core.rng(seed); let n = 0; return () => { n++; const v = f(); return fix[n] !== undefined ? fix[n] : v; }; } });
}
// 방 주사위 앞 두 값 = 레이아웃·거울 (설계가 정하지 않은 방은 원래 주사위 그대로)
function diceOf(r, D){
  const f = core ? core.rng(core.hash('reel-room|' + r.key)) : Math.random;
  const layout = Math.floor(f() * 3), mirror = f() < .5;
  return { layout: D.layout != null ? clamp(D.layout | 0, 0, 2) : layout, mirror: D.mirror != null ? !!D.mirror : mirror };
}

// 액자 그림 (설계 frame): 'leaf' 식물 · 'wave' 파도 · 'moon' 초승달 — 팔레트 색만
function frameArt(kind){
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d');
  const leafAt = (px, py, ang, len, col) => { x.save(); x.translate(px, py); x.rotate(ang); x.fillStyle = col; x.beginPath(); x.ellipse(len / 2, 0, len / 2, len / 5.2, 0, 0, Math.PI * 2); x.fill(); x.strokeStyle = 'rgba(241,231,216,.45)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(3, 0); x.lineTo(len - 4, 0); x.stroke(); x.restore(); };
  if (kind === 'leaf') {
    x.fillStyle = C.cream; x.fillRect(0, 0, S, S);
    x.strokeStyle = C.dg; x.lineWidth = 5; x.lineCap = 'round';
    x.beginPath(); x.moveTo(128, 236); x.bezierCurveTo(116, 176, 142, 108, 126, 26); x.stroke();
    for (let i = 0; i < 7; i++) {
      const y = 206 - i * 27, sd = i % 2 ? 1 : -1, len = 64 - i * 5.5, cx = 128 + Math.sin(i * .9) * 6;
      leafAt(cx, y, sd > 0 ? -.55 - i * .04 : Math.PI + .55 + i * .04, len, i % 3 === 1 ? C.lg : C.green);
    }
    [[160, 96], [170, 108], [92, 140], [84, 152], [150, 178]].forEach(([a, b]) => { x.fillStyle = C.coral; x.beginPath(); x.arc(a, b, 6, 0, Math.PI * 2); x.fill(); });
  } else if (kind === 'wave') {
    const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, C.pale); g.addColorStop(.55, C.peach); g.addColorStop(1, C.coral);
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = C.orange; x.beginPath(); x.arc(176, 96, 30, 0, Math.PI * 2); x.fill();
    [[150, C.blue], [178, C.indigo], [206, C.navy]].forEach(([y, c], j) => {
      x.fillStyle = c; x.beginPath(); x.moveTo(0, S);
      for (let px = 0; px <= S; px += 8) x.lineTo(px, y + Math.sin(px / 26 + j * 1.7) * 10 - (j === 0 ? Math.max(0, 40 - Math.abs(px - 70)) * .9 : 0));
      x.lineTo(S, S); x.closePath(); x.fill();
      x.strokeStyle = C.cream; x.lineWidth = 4; x.beginPath();
      for (let px = 0; px <= S; px += 8) { const yy = y + Math.sin(px / 26 + j * 1.7) * 10 - (j === 0 ? Math.max(0, 40 - Math.abs(px - 70)) * .9 : 0); px ? x.lineTo(px, yy) : x.moveTo(px, yy); }
      x.stroke();
    });
    x.fillStyle = C.cream; [[58, 112], [74, 104], [88, 110]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 7, 0, Math.PI * 2); x.fill(); });
  } else {   // moon
    const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, C.navy); g.addColorStop(1, C.indigo);
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = C.pale; x.beginPath(); x.arc(122, 118, 64, 0, Math.PI * 2); x.fill();
    x.fillStyle = C.navy; x.beginPath(); x.arc(150, 98, 60, 0, Math.PI * 2); x.fill();
    const star = (sx, sy, r) => { x.fillStyle = C.gold; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * .35 : r; x.lineTo(sx + Math.sin(a) * rr, sy - Math.cos(a) * rr); } x.closePath(); x.fill(); };
    [[200, 60, 12], [190, 170, 9], [60, 52, 8], [214, 214, 7], [44, 200, 10], [96, 220, 6]].forEach(([a, b, r]) => star(a, b, r));
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// 부드러운 빛 번짐 그림 (가운데 하양 → 가장자리 투명)
let haloTex = null;
function softDot(){
  if (haloTex) return haloTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  haloTex = new THREE.CanvasTexture(cv);
  return haloTex;
}
// 창밖에 큰 보름달 (설계 moon) — 창문 왼쪽 위 칸을 꽉 채워요 (창 장식은 'none'으로 두세요)
function addMoon(win){
  const g = new THREE.Group(); g.position.set(-.25, .2, .05);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(.62, .62), new THREE.MeshBasicMaterial({ map: softDot(), color: new THREE.Color(C.pale).multiplyScalar(.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(.15, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.pale).multiplyScalar(1.5), toneMapped: false }));
  disc.position.z = .002; g.add(halo, disc);
  [[-.05, .04, .032], [.05, -.025, .026], [.015, .075, .017], [-.03, -.065, .02], [.08, .05, .012]].forEach(([a, b, r]) => {
    const c = new THREE.Mesh(new THREE.CircleGeometry(r, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.mold).multiplyScalar(1.25), toneMapped: false })); c.position.set(a, b, .004); g.add(c);
  });
  g.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
  win.add(g);
  return g;
}
// 설계 wallArt: 벽지 그림을 릴스에서만 따로 그려요 ('wave' 물결 비늘 무늬)
function wallArtTex(kind, hex){
  const W = 1024, H = 640, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  x.fillStyle = hex; x.fillRect(0, 0, W, H);
  if (kind === 'wave') {
    const R = 46, light = tone(hex, .26), mid = tone(hex, .1);
    for (let j = 0, py = -R / 2; py < H + R; py += R / 2, j++) for (let px = (j % 2) * R; px < W + 2 * R; px += 2 * R) {
      x.fillStyle = j % 4 === 1 ? mid : hex; x.beginPath(); x.arc(px, py, R, 0, Math.PI * 2); x.fill();
      x.strokeStyle = light; x.lineWidth = 3.2;
      for (let k = 4; k >= 1; k--) { x.beginPath(); x.arc(px, py, R * k / 4 - 2, Math.PI, Math.PI * 2); x.stroke(); }
    }
  }
  const sh = (y0, y1, a) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(20,26,64,' + a + ')'); g.addColorStop(1, 'rgba(20,26,64,0)'); x.fillStyle = g; x.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };
  sh(0, H * .18, .18); sh(H, H * .7, .24);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 📢 사건 뒤 마지막 방: 창밖(밤하늘·오로라 그림)에도 눈이 내려요 — 게임 창밖 그림(js/game/winview.js)은 그대로 두고 릴스 재료만 고쳐요
function addSnowfall(m){
  if (!m || !m.isShaderMaterial || !/float flakes\(/.test(m.fragmentShader)) return false;
  const A = 'uniform float time;', B = '  float gl = smoothstep(';
  if (!m.fragmentShader.includes(A) || !m.fragmentShader.includes(B)) return false;
  m.uniforms.snowK = { value: 1 };
  m.fragmentShader = m.fragmentShader.replace(A, A + ' uniform float snowK;').replace(B,
    '  if (snowK > 0.0) { float sf = flakes(dir, 0.4, 7.0, 0.16, 1.1) + flakes(dir, 1.3, 11.0, 0.13, 0.8) * 0.8 + flakes(dir, 3.0, 16.0, 0.12, 0.6) * 0.6;\n' +
    '    col = mix(col, vec3(1.0, 0.98, 0.95), clamp(sf, 0.0, 1.0) * snowK); }\n' + B);
  m.needsUpdate = true;
  return true;
}

/* ---------- 방 하나 짓기 ---------- */
const glowBase = new WeakMap();
function buildOne(r, k){
  const D = designOf(r), designed = DES.has(r.key) && !!D.room;
  const rr = designed ? Object.assign({}, r, { jobList: [], hobList: [], decor: [] }) : r;   // 설계한 방은 직업·취미 이모지 액자 대신 그림 액자
  const opt = { unit: unitName(r.i), dayNo };
  if (designed) { opt.custom = Object.assign({ props: [] }, D.room); const dc = designCore(D); if (dc) opt.core = dc; }
  const set = rs.addSet(rr, opt);
  const room = set.group.children[0], P = set.parts;
  const { layout, mirror } = diceOf(r, D);
  const L = ROOM_LAYOUTS[layout], at = (x, z) => mirror ? [z, x] : [x, z];
  // 창밖 (설계 view: night · snow · blossom · aurora · sunset)
  if (D.view && D.view !== 'sunset' && P.view) { const old = P.view.material; P.view.material = windowView(core ? core.hash('view|' + r.key) : 1, D.view); old.dispose(); }
  if (EV && k === nR - 1 && P.view) addSnowfall(P.view.material);   // 📢 사건 뒤에 짓는 마지막 방 = 창밖에 첫눈
  if (D.bg === 'night' || D.view === 'night' || D.view === 'aurora') { P.sun.color.set(C.blue); P.shaft.material.uniforms.color.value.set(C.blue); }
  // 방 빛 색 (설계 light: hemi 위쪽 빛 · ground 바닥 반사 · sun 창으로 드는 빛) — 파란 방이 회색으로 죽지 않게
  if (D.light) {
    const Lc = D.light;
    if (C[Lc.hemi]) P.hemi.color.set(C[Lc.hemi]);
    if (C[Lc.ground]) P.hemi.groundColor.set(C[Lc.ground]);
    if (C[Lc.sun]) { P.sun.color.set(C[Lc.sun]); P.shaft.material.uniforms.color.value.set(C[Lc.sun]); }
  }
  // 스탠드 갓은 조금 덜 눈부시게 (방마다 따로)
  if (P.shadeLit) { P.shadeLit = P.shadeLit.clone(); P.shadeLit.color.multiplyScalar(.68); }

  // 방 껍데기 (바닥·벽은 처음부터 있어요) · 가구 (차례로 나와요)
  const isShell = o => o.isMesh && ((near(o.scale.x, 4, .2) && near(o.scale.z, 4, .2)) || near(o.scale.y, 2.6) || near(o.position.y, 2.62) || (near(o.position.y, .05) && (o.scale.x < .06 || o.scale.z < .06)));
  const base = [];
  const lampG = P.shade && P.shade.parent;
  room.children.slice().forEach(o => {
    if (isShell(o)) return;
    const p = o.position;
    let kind = 'pop', ord = 50, name = 'thing';
    const is = (q, e = .06) => near(p.x, at(q[0], q[1])[0], e) && near(p.z, at(q[0], q[1])[1], e);
    if (o === P.win) { kind = 'wall'; ord = 3; name = 'window'; }
    else if (o === lampG) { kind = 'drop'; ord = 4; name = 'lamp'; }
    else if (near(p.y, .012, .01) || (o.isMesh && near(p.y, .012, .01))) { kind = 'rug'; ord = 0; name = 'rug'; }
    else if (near(p.y, 0, .01) && is(L.bed)) { kind = 'drop'; ord = 1; name = 'bed'; }
    else if (near(p.y, 0, .01) && is(L.desk)) { kind = 'drop'; ord = 2; name = 'desk'; }
    else if (near(p.y, 1.75, .02)) { kind = 'wall'; ord = 5; name = 'shelf'; }
    else if (near(p.y, 1.6, .02)) { kind = 'wall'; ord = 6; name = 'frame'; }
    else if (o.isMesh) return;   // 받침대 같은 작은 판 (그대로 둬요)
    base.push({ obj: o, kind, ord, name });
  });
  base.sort((a, b) => a.ord - b.ord);
  // 설계한 물건
  const items = [];
  (D.items || []).forEach(spec => {
    const g = makeDesignItem(spec); if (!g) return;
    room.add(g);
    upgrade(g, () => true);
    const b = new THREE.Box3().setFromObject(g), sz = b.getSize(V(0, 0, 0));
    const place = g.userData.place;
    const kind = spec.anim || (place === 'wall' ? 'wall' : place === 'hang' ? 'hang' : place === 'top' ? 'pop' : (sz.y > .7 || sz.x * sz.z > .45 ? 'drop' : 'pop'));
    items.push({ obj: g, kind, name: spec.k, tick: g.userData.tick || null });
  });
  const pieces = [...base, ...items];
  // 나오는 때: 0.625초부터 16분음표마다 (많으면 조금 더 촘촘히) · 불 켜지기 0.25초 전까지
  const n = pieces.length, step = n > 1 ? Math.min(BEAT / 4, (U.lights - .3 - U.p0) / (n - 1)) : 0;
  pieces.forEach((pc, j) => {
    pc.t0 = U.p0 + j * step;
    pc.pos = pc.obj.position.clone(); pc.rot = pc.obj.rotation.clone(); pc.scl = pc.obj.scale.clone();
    pc.note = j;
  });
  // 빛나는 재료는 방마다 따로 (불 켜기 전엔 어둡게)
  const glows = [];
  room.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o === P.view || o === P.shade) return;
    const m = o.material;
    if (!m || Array.isArray(m) || !m.isMeshBasicMaterial || m.toneMapped !== false || m.map) return;
    const c = m.clone(); o.material = c; glowBase.set(c, m.color.clone()); glows.push(c);
  });
  // 액자 그림 · 창밖 큰 달
  if (D.frame) { const art = frameArt(D.frame); room.traverse(o => { if (o.isMesh && o.material && o.material.map && o.geometry.parameters && near(o.geometry.parameters.width, .58, .005)) { o.material = o.material.clone(); o.material.map = art; } }); }
  if (D.moon && P.win) addMoon(P.win);
  // 벽지·바닥 칠하기: 처음엔 맨 벽(바탕색)·맨 바닥 → 벽지는 위에서 아래로, 바닥은 안쪽 모서리에서 앞으로
  const cutW = new THREE.Plane(V(0, 1, 0), 0), cutWi = new THREE.Plane(V(0, -1, 0), 0);
  const n2 = Math.SQRT1_2, cutF = new THREE.Plane(V(-n2, 0, -n2), 0), cutFi = new THREE.Plane(V(n2, 0, n2), 0);
  const walls = P.walls || [];
  const wallHex = (D.room && C[D.room.wall]) || (walls[0] && walls[0].material.color ? '#' + walls[0].material.color.getHexString() : C.cream);
  if (D.wallArt && walls.length) { const wm = walls[0].material.clone(); wm.map = wallArtTex(D.wallArt, wallHex); wm.needsUpdate = true; walls.forEach(w => { w.material = wm; }); }
  const plainWall = new THREE.MeshStandardMaterial({ color: wallHex, roughness: .95, clippingPlanes: [cutWi] });
  walls.forEach(w => { if (w.material.clippingPlanes !== undefined) w.material.clippingPlanes = [cutW]; const d = new THREE.Mesh(w.geometry, plainWall); d.position.copy(w.position); d.rotation.copy(w.rotation); d.scale.copy(w.scale); d.receiveShadow = true; room.add(d); });
  const floor = room.children.find(o => o.isMesh && near(o.scale.x, 4) && near(o.scale.y, .12) && near(o.scale.z, 4));
  if (floor) {
    floor.material.clippingPlanes = [cutF];
    const fHex = (D.room && C[D.room.floorc]) || '#' + (floor.material.color ? floor.material.color.getHexString() : 'a69d97');
    const d = new THREE.Mesh(floor.geometry, new THREE.MeshStandardMaterial({ color: new THREE.Color(fHex).multiplyScalar(.82), roughness: .7, clippingPlanes: [cutFi] }));
    d.position.copy(floor.position); d.scale.copy(floor.scale); d.receiveShadow = true; room.add(d);
  }
  // 유리 나비 (설계 fx: butterflies)
  const fx = D.fx || [];
  const bf = fx.includes('butterflies') ? makeButterflies(7, core ? core.hash('bf|' + r.key) : 5) : null;
  if (bf) room.add(bf.group);
  const winPiece = pieces.find(p => p.name === 'window');
  return { r, k, D, set, room, P, pieces, glows, cutW, cutWi, cutF, cutFi, bf, tWin: winPiece ? winPiece.t0 : U.p0,
    bg: bgOf(D.bg || (D.view === 'night' ? 'night' : 'twilight')), order: (Array.isArray(D.order) ? D.order : lines(D.order || '')).filter(Boolean),
    sunK: D.view === 'night' || D.bg === 'night' ? .55 : 1 };
}
const rooms = hl.map(buildOne);
const heroRoom = rooms[nR - 1];

/* ================= 📢 사건 무대: 대왕 크리스마스 리스 + 첫눈 (단지 장면에만 · 게임·방에는 안 남아요) =================
   리스는 댓글 쓴 주민이 사는 동 외벽 위쪽 가운데에 걸려요 (주민이 아니면 마지막 방 동) · 색은 팔레트만 */
const EV_D = EV ? clamp(dongOf((EV_RES || HERO).i), 0, ND - 1) : 0;
const EV_TOP = PL + FLOORS[EV_D] * FH;    // 그 동 옥상 높이
const WREATH_R = 1.62;
const WREATH_C = dongPos(EV_D).add(V(0, Math.max(PL + WREATH_R + .7, EV_TOP - 2.25), BD / 2 + .34));
const evWave = new Float32Array(N).fill(-1);   // 창문이 반짝이는 때 (리스에서 가까운 창문부터)
if (EV) for (let i = 0; i < N; i++) evWave[i] = FX0 + .1 + .055 * winWorld(i).distanceTo(WREATH_C);
const angFromTop = a => Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) / Math.PI;   // 0 = 맨 위 · 1 = 맨 아래
function makeWreath(){
  const root = new THREE.Group(); root.position.copy(WREATH_C); root.visible = false; scene.add(root);
  const body = new THREE.Group(); root.add(body);   // 떨어지고 튕기는 몸통 (리본·끈까지)
  const K = kit(body), R = WREATH_R;
  const rnd = core ? core.rng(core.hash('wreath|' + EV.by)) : Math.random;
  K.t(C.dg, R, .3, 0, 0, -.06);                                   // 바탕 고리
  const greens = [C.dg, C.lg, C.green, C.lg, C.dg, C.green];
  for (let j = 0; j < 96; j++) {                                  // 잎 뭉치 (각진 공 · 크기·깊이 제각각)
    const a = j / 96 * Math.PI * 2 + (rnd() - .5) * .07, rr = R + (rnd() - .5) * .44, s = .17 + rnd() * .13;
    K.s(greens[j % greens.length], s, Math.cos(a) * rr, Math.sin(a) * rr, .02 + rnd() * .22, 1.2, .85, .8, rnd() * 3, rnd() * 3, a, 0);
  }
  for (let j = 0; j < 12; j++) {                                  // 빨간 열매 (세 알씩)
    const a = (j + .5) / 12 * Math.PI * 2 + .15, rr = R + (rnd() - .5) * .34, x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    [[0, 0], [.075, .04], [-.03, .075]].forEach(([dx, dy]) => K.s(C.coral, .062, x + dx, y + dy, .31, 1, 1, 1, 0, 0, 0, 1));
  }
  for (let j = 0; j < 7; j++) { const a = (j + .3) / 7 * Math.PI * 2, rr = R + .1; K.k(C.brown, .085, .24, Math.cos(a) * rr, Math.sin(a) * rr, .27, 0, 0, a - Math.PI / 2, 6); }   // 솔방울 (바깥쪽을 봐요)
  [C.gold, C.orange, C.blue, C.pale, C.coral, C.gold, C.peach, C.blue, C.orange, C.pale].forEach((c, j, A) => {   // 장식 공 (위에 작은 고리)
    const a = (j + .15) / A.length * Math.PI * 2 - .45, rr = R + (j % 2 ? .19 : -.17), s = .13 + (j % 3) * .025, x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (angFromTop(a) < .12) return;                              // 맨 위는 리본 자리
    K.s(c, s, x, y, .31, 1, 1, 1, 0, 0, 0, 1); K.c(C.mold, s * .32, s * .4, x, y + s * 1.02, .31, 0, 0, 0, 6);
  });
  // 큰 리본 (맨 위) + 옥상까지 이어진 끈 두 줄 = "리본처럼" 걸려 있어요
  const ry = R + .04, rz = .38, rib = C.coral;
  K.b(rib, .32, .28, .2, 0, ry, rz + .02);                        // 매듭
  [-1, 1].forEach(sd => {
    const lp = K.t(rib, .36, .12, sd * .4, ry + .12, rz, 0, 0, sd * .42);   // 고리
    lp.scale.set(.36 * 1.28, .36 * .84, .36 * 1.2);
    K.b(rib, .19, .9, .05, sd * .22, ry - .5, rz + .05, 0, 0, sd * .24);   // 꼬리
    K.b(rib, .19, .12, .05, sd * .33, ry - .93, rz + .05, 0, 0, sd * .24 + sd * .7);   // 꼬리 끝
  });
  const strapH = EV_TOP + .32 - (WREATH_C.y + ry);
  if (strapH > .1) [-1, 1].forEach(sd => K.b(rib, .14, strapH + .12, .03, sd * .11, ry + strapH / 2, .16, -.08, 0, -sd * .05));
  mergeStatic(body);
  // 꼬마전구 (맨 위 리본에서 양쪽으로 돌아 내려가며 켜져요)
  const NL = 46, bulbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), NL);
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), bulbAng = [], bulbCol = [];
  const LC = [C.pale, C.gold, C.warm, C.pale, C.blue, C.warm2];
  for (let j = 0; j < NL; j++) {
    const a = j / NL * Math.PI * 2 + .03, rr = R + .2 * Math.sin(a * 5) + (j % 2 ? .08 : -.08);
    bulbs.setMatrixAt(j, m4.compose(V(Math.cos(a) * rr, Math.sin(a) * rr, .36), q0, V(.062, .062, .062)));
    bulbs.setColorAt(j, new THREE.Color(0, 0, 0));
    bulbAng.push(angFromTop(a)); bulbCol.push(boost(new THREE.Color(LC[j % LC.length]), 2.2));
  }
  bulbs.frustumCulled = false; body.add(bulbs);
  // 리스 둘레를 비추는 따뜻한 빛 (외벽이 은은하게 밝아져요) · 처음부터 장면에 두고 세기만 바꿔요 (보였다 숨었다 하면 빛 개수가 바뀌어 셰이더를 다시 만들며 재생이 멈칫해요)
  const light = new THREE.PointLight(C.warm, 0, 0, 2); light.position.copy(WREATH_C).add(V(0, -.2, 1.5)); scene.add(light);
  return { root, body, bulbs, bulbAng, bulbCol, light, NL };
}
// 첫눈: 단지 전체 + 리스 둘레(더 촘촘히) · 작은·중간·큰 눈송이 · 시간 t로 바로 계산 (어느 장면부터 봐도 같아요)
function makeSnow(){
  const rnd = core ? core.rng(4242) : Math.random, Y0 = -1, Y1 = 20;
  const all = { cx: LAY.x, cz: LAY.z, ext: LAY.S / 2 + 8 }, near_ = { cx: WREATH_C.x + 3, cz: WREATH_C.z + 3, ext: 10 };
  return [{ n: 2400, size: 6, op: .75, V: all }, { n: 1200, size: 9.5, op: .9, V: all }, { n: 380, size: 14, op: 1, V: all },
    { n: 1600, size: 6.5, op: .8, V: near_ }, { n: 700, size: 10, op: .92, V: near_ }, { n: 200, size: 15, op: 1, V: near_ }].map(L => {
    const pos = new Float32Array(L.n * 3), base = [], { cx, cz, ext } = L.V;
    for (let j = 0; j < L.n; j++) base.push({ x: cx + (rnd() * 2 - 1) * ext, z: cz + (rnd() * 2 - 1) * ext, y: Y0 + rnd() * (Y1 - Y0), v: .55 + rnd() * .6, a: .1 + rnd() * .28, w: .5 + rnd() * 1.1, p: rnd() * 6.28 });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ map: softDot(), color: new THREE.Color(C.cream).multiplyScalar(1.25), size: L.size, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const pts = new THREE.Points(geo, m); pts.frustumCulled = false; pts.visible = false; scene.add(pts);
    return { pts, pos, base, n: L.n, op: L.op, size: L.size, near: L.V === near_, Y0, Y1 };
  });
}
// 쿵 할 때 리스 둘레로 반짝이가 퍼져요
function makeBurst(){
  const n = 72, pos = new Float32Array(n * 3), P = [];
  const rnd = core ? core.rng(777) : Math.random;
  for (let j = 0; j < n; j++) { const a = rnd() * Math.PI * 2, sp = 2.4 + rnd() * 3.2; P.push({ a, r0: WREATH_R + (rnd() - .5) * .45, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + .8, vz: .4 + rnd() * 1.4 }); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ map: softDot(), color: boost(new THREE.Color(C.gold), 2), size: 22, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, m); pts.frustumCulled = false; pts.visible = false; scene.add(pts);
  return { pts, pos, P };
}
const wreath = EV ? makeWreath() : null, snow = EV ? makeSnow() : null, burstFx = EV ? makeBurst() : null;
const tmpBulb = new THREE.Color();
function driveEvent(t, camH = 8.7){
  if (!EV) return;
  // 리스가 걸리는 순간 단지에 밤이 내려요 (창문·전구·눈이 또렷하게) · 끝 단지 장면까지 그대로
  const nk = smr(seg(t, FX0 - .3, FX0 + .5));
  extL.hemi.intensity = extL0.hemi * (1 - .58 * nk); extL.sunL.intensity = extL0.sun * (1 - .8 * nk); extL.fill.intensity = extL0.fill * (1 - .45 * nk);
  scene.backgroundIntensity = 1 - .3 * nk;
  // 리스: 하늘에서 툭 떨어져 쿵 → 살짝 눌렸다 펴지며 흔들흔들 → 전구가 켜져요
  const a = t - FX0, b = wreath.body;
  wreath.root.visible = a >= -.34;
  if (wreath.root.visible) {
    b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1);
    if (a < 0) { const x = 1 + a / .34; b.position.y = 7.5 * (1 - x * x); }
    else if (a < 1.8) {
      const sq = 1 - .12 * Math.exp(-a * 9) * Math.cos(a * 24);
      b.scale.set(1 / Math.sqrt(sq), sq, 1);
      b.position.y = -.16 * Math.exp(-a * 6) * Math.sin(a * 16);
      b.rotation.z = .05 * Math.exp(-a * 2.6) * Math.sin(a * 7.5);
    }
    for (let j = 0; j < wreath.NL; j++) {
      const on = smr(seg(a, .12 + wreath.bulbAng[j] * .45, .22 + wreath.bulbAng[j] * .45)), tw = .74 + .26 * Math.sin(t * 6.2 + j * 2.4);
      wreath.bulbs.setColorAt(j, tmpBulb.copy(wreath.bulbCol[j]).multiplyScalar(.1 + .9 * on * tw));
    }
    wreath.bulbs.instanceColor.needsUpdate = true;
  }
  wreath.light.intensity = wreath.root.visible ? 5 * smr(seg(a, .1, .6)) : 0;
  // 첫눈 · 멀리서 볼수록 작고 성기게 (화면 크기가 고정된 점이라 그대로 두면 단지 전경이 지지직 화면처럼 보여요)
  const k = smr(seg(t, FX0 + .05, FX0 + 1.1)), zf = clamp(8.7 / camH, 0, 1);
  snow.forEach(S => {
    const op = S.op * k * (S.near ? smr(seg(zf, .5, .92)) : .5 + .5 * zf);
    S.pts.visible = op > .002;
    if (!S.pts.visible) return;
    S.pts.material.opacity = op;
    S.pts.material.size = S.size * (.55 + .45 * zf);
    S.pts.geometry.setDrawRange(0, Math.round(S.n * Math.max(.2, zf * zf)));
    const H = S.Y1 - S.Y0;
    S.base.forEach((p, j) => {
      S.pos[j * 3] = p.x + Math.sin(p.p + t * p.w) * p.a;
      S.pos[j * 3 + 1] = S.Y0 + ((p.y - p.v * t - S.Y0) % H + H) % H;
      S.pos[j * 3 + 2] = p.z + Math.cos(p.p * 1.3 + t * p.w * .8) * p.a;
    });
    S.pts.geometry.attributes.position.needsUpdate = true;
  });
  // 반짝이
  const B = burstFx;
  B.pts.visible = a >= 0 && a < 1.1;
  if (B.pts.visible) {
    B.pts.material.opacity = Math.pow(1 - a / 1.1, 1.6);
    const d = 1 - Math.exp(-a * 3);
    B.P.forEach((p, j) => {
      B.pos[j * 3] = WREATH_C.x + Math.cos(p.a) * p.r0 + p.vx * d * .55;
      B.pos[j * 3 + 1] = WREATH_C.y + Math.sin(p.a) * p.r0 + p.vy * d * .55 - 1.1 * a * a;
      B.pos[j * 3 + 2] = WREATH_C.z + .3 + p.vz * d * .4;
    });
    B.pts.geometry.attributes.position.needsUpdate = true;
  }
}

/* ---------- 방 움직이기 (u = 그 방 안에서 지난 시간 · done = 다 지어진 모습) ---------- */
function animPiece(pc, u){
  const a = u - pc.t0, o = pc.obj;
  if (a < 0) { o.visible = false; return; }
  o.visible = true;
  o.position.copy(pc.pos); o.rotation.copy(pc.rot); o.scale.copy(pc.scl);
  if (a > 1.2) return;
  if (pc.kind === 'drop') {          // 위에서 툭 → 살짝 눌렸다 펴져요
    const T = .26;
    if (a < T) { const x = a / T; o.position.y = pc.pos.y + 1.5 * (1 - x * x); }
    else { const b = a - T, sq = 1 - .13 * Math.exp(-b * 13) * Math.cos(b * 28); o.scale.set(pc.scl.x / Math.sqrt(sq), pc.scl.y * sq, pc.scl.z / Math.sqrt(sq)); }
  } else if (pc.kind === 'rug') {    // 쫙 펼쳐져요
    const x = easeOut(seg(a, 0, .3));
    o.scale.set(pc.scl.x * Math.max(.02, x), pc.scl.y, pc.scl.z * Math.max(.02, .35 + .65 * x));
  } else if (pc.kind === 'wall') {   // 벽에서 뽁
    const x = popOut(seg(a, 0, .28));
    o.scale.copy(pc.scl).multiplyScalar(Math.max(.01, x));
    o.rotation.z = pc.rot.z + .25 * (1 - seg(a, 0, .28)) * Math.cos(a * 18);
  } else if (pc.kind === 'hang') {   // 위에서 쓱 내려와 흔들흔들
    const x = easeOut(seg(a, 0, .32));
    o.position.y = pc.pos.y + .9 * (1 - x);
    o.rotation.z = pc.rot.z + .3 * Math.exp(-a * 3.5) * Math.sin(a * 9);
  } else {                           // 뽁 (작은 물건)
    const x = popOut(seg(a, 0, .26));
    o.scale.copy(pc.scl).multiplyScalar(Math.max(.01, x));
    o.rotation.y = pc.rot.y + .6 * (1 - easeOut(seg(a, 0, .3)));
  }
}
const LIGHT_K = u => smr(seg(u, U.lights, U.lights + .14));
function driveRoom(R, u, t){
  const P = R.P;
  R.set.group.visible = true;
  R.pieces.forEach(pc => animPiece(pc, u));
  R.pieces.forEach(pc => { if (pc.tick && pc.obj.visible) pc.tick(t); });
  // 칠하기
  const pw = smr(seg(u, U.paint0, U.paint1)), pf = smr(seg(u, U.paint0 + .04, U.paint1 + .04));
  const yc = lerp(2.75, -.1, pw); R.cutW.constant = -yc; R.cutWi.constant = yc;
  const s = lerp(-4.3, 4.3, pf) * Math.SQRT1_2; R.cutF.constant = s; R.cutFi.constant = -s;
  // 불
  const lk = LIGHT_K(u), gk = smr(seg(u, U.lights + .02, U.lights + .3));
  R.glows.forEach(m => { const b = glowBase.get(m); if (b) m.color.copy(b).multiplyScalar(lerp(.16, 1, gk)); });
  const sunIn = smr(seg(u, R.tWin, R.tWin + .35));
  const b = rs.drive(R.set, t, { lampK: lk * (R.D.lampK || .55), enclK: 0, curtain: 0, scale: 1, bufH: bufH() });
  P.sun.intensity *= sunIn * R.sunK; P.shaft.material.uniforms.alpha.value *= sunIn;
  P.dust.material.uniforms.alpha.value *= lerp(.5, 1, lk);
  P.fairy.group.visible = u >= U.lights - .02;
  P.fairy.tick(t, smr(seg(u, U.lights, U.lights + .45)), true);
  if (P.view && P.view.material.uniforms.time) P.view.material.uniforms.time.value = t;
  if (R.bf) R.bf.tick(t, smr(seg(u, U.lights + .1, U.lights + 1.1)));
  rs.scene.background = R.bg;
  return { strength: b.strength * lerp(.5, 1.0, gk), threshold: b.threshold, radius: .6, exposure: lerp(.92, 1.04, lk) };
}

/* ---------- 방 카메라 (밖에서 보는 인형집 시점 · 천천히 돌아요) ---------- */
const RRECT = { x0: -70, x1: 1150, y0: 700, y1: 1590 }, HRECT = { x0: -150, x1: 1230, y0: 560, y1: 1630 };   // 양옆 벽 끝은 조금 잘려도 방이 크게
const WHIP = 38;
function poseScale(P, f){ P.pos = P.target.clone().add(P.pos.clone().sub(P.target).multiplyScalar(f)); return P; }
function roomPose(R, u){
  const whipIn = u < U.in ? -WHIP * (1 - easeOut(seg(u, 0, U.in))) : 0;
  const back = recedes(R.k);
  const whipOut = !back && u > U.out ? WHIP * easeIn(seg(u, U.out, ROOM)) : 0;
  const az = (34 + 14 * smr(clamp01(u / ROOM)) + whipIn + whipOut) * deg, el = (28 - 2 * smr(clamp01(u / ROOM))) * deg;
  const P = rs.fitPose(R.set, az, el, 30, RRECT);
  poseScale(P, 1 - .07 * smr(seg(u, U.lights, ROOM)));
  if (back) poseScale(P, 1 + .9 * easeIn(seg(u, ROOM - .3, ROOM)));   // 마지막 방 · 사건 앞 방: 빛 속으로 물러나요 (그다음이 단지)
  return P;
}
// 첫 장면 (다 지어진 주인공 방) · 끝에서 이어지는 순간(음수 시간)까지
function hookPose(t){
  const az = (40 + 5 * (t / T_HOOK) + (t > T_HOOK - .22 ? WHIP * easeIn(seg(t, T_HOOK - .22, T_HOOK)) : 0)) * deg;
  return poseScale(rs.fitPose(heroRoom.set, az, 27 * deg, 30, HRECT), 1 - .05 * (t / T_HOOK));
}
let rectOff = 0;

/* ================= 글자 ================= */
const $ = id => document.getElementById(id);
const el = { hook: $('hook'), order: $('order'), oUser: $('oUser'), oText: $('oText'), oDone: $('oDone'), stat: $('stat'), rollHead: $('rollHead'), roll: $('roll'), rollIn: $('rollIn'),
  cta: $('cta'), ctaS: $('ctaS'), veil: $('veil'), flash: $('flash'), hint: $('hint'),
  evCard: $('evCard'), evUser: $('evUser'), evText: $('evText'), evCap: $('evCap'), evCapS: $('evCapS') };   // 📢 오늘의 사건
const HOOK_TXT = String((CFG.reel && CFG.reel.buildHook) || '').trim() || '댓글 한 줄로 / [이 방]을 지었어요';
const CTA_TXT = '원하는 방을 / [댓글]로 주문하세요', CTA_S = '다음 편에 ' + nR + '개 골라서 지어 드려요 🏠';
const STAT_HTML = n => '🏠 이번 편 <b>' + n + '</b>세대 입주 · 총 <b>' + N.toLocaleString('ko-KR') + '</b>세대';
const ROLL_HEAD = '내 이름 찾아보세요 👀';
function hideEl(e){ if (e.style.visibility !== 'hidden') { e.style.visibility = 'hidden'; e.style.opacity = '0'; } }
function show(e, a, tf = ''){
  if (a <= .002) { hideEl(e); return; }
  e.style.visibility = 'visible'; e.style.opacity = a.toFixed(3); e.style.transform = tf;
}
function fitLine(n, maxW, fs, min){ n.style.fontSize = fs + 'px'; let f = fs; while (n.scrollWidth > maxW && f > min) { f -= 2; n.style.fontSize = f + 'px'; } }
function setCaptions(){
  el.hook.innerHTML = lines(HOOK_TXT).map(s => '<div class="ln">' + hiTxt(s) + '</div>').join('');
  el.hook.querySelectorAll('.ln').forEach(n => fitLine(n, 830, 92, 50));
  el.cta.innerHTML = lines(CTA_TXT).map(s => '<div class="ln">' + hiTxt(s) + '</div>').join('');
  el.cta.querySelectorAll('.ln').forEach(n => fitLine(n, 830, 84, 48));
  el.ctaS.innerHTML = '<div class="ln">' + hiTxt(CTA_S) + '</div>';
  el.ctaS.querySelectorAll('.ln').forEach(n => fitLine(n, 830, 46, 30));
  el.rollHead.innerHTML = '<div class="ln">' + hiTxt(ROLL_HEAD) + '</div>';
  el.rollHead.querySelectorAll('.ln').forEach(n => fitLine(n, 830, 50, 32));
  el.stat.innerHTML = '<span class="pill">' + STAT_HTML(newOnes.length) + '</span>';
  fitLine(el.stat.firstChild, 830, 50, 30);
  el.ctaS.style.top = (300 + el.cta.offsetHeight + 18) + 'px';
  if (EV) {   // 📢 사건: 댓글 카드 (주문서 모양) · 사건 자막 두 줄 + 작은 줄
    el.evUser.textContent = '@' + EV.by;
    el.evText.innerHTML = lines(EV.text).map(s => '<div>' + esc(s) + '</div>').join('');
    let fs = 66; el.evText.style.fontSize = fs + 'px';
    while (fs > 40 && [...el.evText.children].some(n => n.scrollWidth > 762)) { fs -= 2; el.evText.style.fontSize = fs + 'px'; }
    el.evCap.innerHTML = lines(EV.title).map(s => '<div class="ln">' + hiTxt(s) + '</div>').join('');
    el.evCap.querySelectorAll('.ln').forEach(n => fitLine(n, 830, 88, 50));
    el.evCapS.innerHTML = '<div class="ln">' + hiTxt(EV.small || '@' + EV.by + ' 님 댓글 그대로 ✨') + '</div>';
    el.evCapS.querySelectorAll('.ln').forEach(n => fitLine(n, 830, 46, 30));
    el.evCapS.style.top = (300 + el.evCap.offsetHeight + 16) + 'px';
  }
}
// 주문서: 한 방마다 (아이디 · 주문 내용 · 완성 배지)
const orderFs = [];
function measureOrders(){
  rooms.forEach((R, k) => {
    el.oUser.textContent = '@' + R.r.id;
    el.oText.innerHTML = R.order.map(s => '<div>' + esc(s) + '</div>').join('');
    let fs = 64;
    el.oText.style.fontSize = fs + 'px';
    while (fs > 36 && [...el.oText.children].some(n => n.scrollWidth > 762)) { fs -= 2; el.oText.style.fontSize = fs + 'px'; }
    orderFs[k] = fs;
  });
}
let shownOrder = -1, shownChars = -1;
function orderAt(R, u){
  const k = R.k;
  if (shownOrder !== k) {
    shownOrder = k; shownChars = -1;
    el.oUser.textContent = '@' + R.r.id;
    el.oText.style.fontSize = orderFs[k] + 'px';
    el.oDone.innerHTML = '완성 ✨ <span style="opacity:.92">' + esc(R.r.key === '예시' ? '' : unitName(R.r.i)) + '</span>';
  }
  // 주문 내용은 한 글자씩 (댓글이 써지는 것처럼)
  const all = R.order.map(s => Array.from(s)), total = all.reduce((a, s) => a + s.length, 0);
  const nC = Math.round(total * seg(u, U.type0, U.type1));
  if (nC !== shownChars) {
    shownChars = nC;
    let left = nC;
    el.oText.innerHTML = all.map(s => { const take = Math.max(0, Math.min(s.length, left)); left -= take; return '<div>' + esc(s.slice(0, take).join('')) + '<span style="opacity:0">' + esc(s.slice(take).join('')) + '</span></div>'; }).join('');
  }
  const a = easeOut(seg(u, U.card0, U.card1)) * (1 - seg(u, ROOM - .26, ROOM - .06));
  const x = -60 * (1 - easeOut(seg(u, U.card0, U.card1 + .05)));
  show(el.order, a, 'translateX(' + x.toFixed(1) + 'px)');
  const d = seg(u, U.lights + .05, U.lights + .3);
  el.oDone.style.visibility = d > 0 ? 'visible' : 'hidden';
  el.oDone.style.opacity = d.toFixed(3);
  el.oDone.style.transform = 'scale(' + (d > 0 ? popOut(d) : 0).toFixed(3) + ')';
  el.oDone.style.transformOrigin = '0 50%';
}
// 명단
const rollList = newOnes.slice();
const ROLL_COLS = rollList.length > 24 ? 3 : rollList.length > 8 ? 2 : 1, ROLL_FS = ROLL_COLS === 3 ? 40 : ROLL_COLS === 2 ? 46 : 54;
el.rollIn.style.gridTemplateColumns = 'repeat(' + ROLL_COLS + ', minmax(0, 1fr))';
el.rollIn.innerHTML = rollList.map(r => '<div class="rid' + (hl.includes(r) ? ' hl' : '') + '">@' + esc(r.id) + '</div>').join('');
let rollH = 0, rollWin = 940;
function measureRoll(){
  const top = 300 + el.stat.offsetHeight + 18 + el.rollHead.offsetHeight + 20;
  el.rollHead.style.top = (300 + el.stat.offsetHeight + 18) + 'px';
  rollWin = 1420 - top;
  el.roll.style.top = top + 'px'; el.roll.style.height = rollWin + 'px';
  const colW = (830 - (ROLL_COLS - 1) * 24) / ROLL_COLS;
  el.rollIn.querySelectorAll('.rid').forEach(n => fitLine(n, colW, ROLL_FS, 20));
  rollH = el.rollIn.offsetHeight;
}
function rollY(t){
  const short = rollH <= rollWin - 140;
  const Y1 = short ? (rollWin - rollH) / 2 : rollWin - 84 - rollH;
  const Y0 = Math.max(Y1, 56) + .45 * rollWin;
  return lerp(Y0, Y1, trap(seg(t, ROLL0 + .05, ROLL1 - .1)));
}
function flashAt(t){
  let f = 0;
  FLASH.forEach(([a, b, c]) => { if (t >= a && t < c) f = Math.max(f, t < b ? smr(seg(t, a, b)) : 1 - smr(seg(t, b, c))); });
  return f;
}
function textAt(t){
  // 첫 자막 (0 ~ 1.25 · 끝에서 이어지는 빛 속에도 살짝)
  const ha = t < T_HOOK ? 1 - seg(t, T_HOOK - .25, T_HOOK - .05) : smr(seg(t, CUT_END, DUR));   // 끝에서 빛이 걷히며 다시 나와요 (반복 재생이 이어지게)
  show(el.hook, ha, 'translateY(' + (-8 * seg(t, 0, T_HOOK)).toFixed(1) + 'px)');
  // 주문서
  const k = roomAt(t);
  if (k >= 0) orderAt(rooms[k], t - ROOM_T(k)); else hideEl(el.order);
  // 단지 · 명단 · 주문 안내
  const sa = seg(t, EXT0 + .35, EXT0 + .6) * (1 - seg(t, ROLL1 - .2, ROLL1));
  show(el.stat, sa, 'scale(' + (.92 + .08 * easeOut(seg(t, EXT0 + .35, EXT0 + .6))).toFixed(3) + ')');
  if (sa > 0) {
    const n = Math.round(newOnes.length * easeOut(seg(t, EXT0 + .4, ROLL0 + .3)));
    const h = STAT_HTML(n);
    if (el.stat.firstChild.innerHTML !== h) el.stat.firstChild.innerHTML = h;
  }
  const ra = ROLL_ON ? seg(t, ROLL0 - .05, ROLL0 + .2) * (1 - seg(t, ROLL1 - .2, ROLL1)) : 0;
  show(el.rollHead, ra);
  if (ra > 0) { el.roll.style.visibility = 'visible'; el.roll.style.opacity = ra.toFixed(3); el.rollIn.style.transform = 'translateY(' + rollY(t).toFixed(1) + 'px)'; }
  else hideEl(el.roll);
  el.veil.style.opacity = (.86 * ra).toFixed(3);
  const ca = seg(t, CTA0, CTA0 + .25) * (1 - seg(t, CUT_END - .25, CUT_END - .05));
  show(el.cta, ca, 'translateY(' + (12 * (1 - easeOut(seg(t, CTA0, CTA0 + .3)))).toFixed(1) + 'px)');
  const cs = seg(t, CTA0 + .35, CTA0 + .6) * (1 - seg(t, CUT_END - .25, CUT_END - .05));
  show(el.ctaS, cs);
  // 📢 오늘의 사건: 댓글 카드 (쏙 → 리스가 떨어지는 순간 뽁) → 쿵 하면 자막 "[대왕 리스]가 진짜 걸렸어요" → 창문으로 들어가기 전에 사라져요
  if (EV) {
    const c0 = EV0 + .25, ca = easeOut(seg(t, c0, c0 + .25)) * (1 - seg(t, FX0 - .16, FX0 + .02));
    const sc = t < FX0 - .16 ? 1 : 1 + .1 * easeOut(seg(t, FX0 - .16, FX0 + .02));
    show(el.evCard, ca, 'translateX(' + (-60 * (1 - easeOut(seg(t, c0, c0 + .3)))).toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')');
    const out = 1 - seg(t, EV_DIVE0 - .1, EV_DIVE0 + .15);
    show(el.evCap, seg(t, FX0 + .12, FX0 + .34) * out, 'translateY(' + (14 * (1 - easeOut(seg(t, FX0 + .12, FX0 + .42)))).toFixed(1) + 'px)');
    show(el.evCapS, seg(t, FX0 + .4, FX0 + .62) * out);
  }
  el.flash.style.opacity = flashAt(t).toFixed(3);
}

/* ================= 한 장면 그리기 ================= */
let curT = 0, fxKey = '';
const WHIPS = [[T_HOOK - .22, T_HOOK + U.in], ...rooms.filter(R => !recedes(R.k)).map(R => [ROOM_T(R.k) + U.out, ROOM_T(R.k + 1) + U.in]),
  ...(EV ? [[EV1 - .24, EV1 + U.in]] : [])];   // 사건 뒤 마지막 방은 빛 속에서 휙 들어와요
function camFx(t){
  // 휙 넘어갈 때만 살짝 흐리게 (글자는 캔버스 밖이라 또렷해요) · 불이 켜지는 순간 화면이 살짝 '톡'
  let blur = 0;
  WHIPS.forEach(([a, b]) => { if (t > a && t < b) { const m = (a + b) / 2, w = (b - a) / 2; blur = Math.max(blur, 5 * Math.max(0, 1 - Math.abs(t - m) / w)); } });
  let bump = 0;
  rooms.forEach(R => { const a = t - (ROOM_T(R.k) + U.lights); if (a >= 0 && a < .4) bump = Math.max(bump, Math.sin(Math.PI * Math.min(1, a / .1)) * (a < .1 ? 1 : Math.exp(-(a - .1) * 12))); });
  if (EV) { const a = t - FX0; if (a >= 0 && a < .5) bump = Math.max(bump, 1.6 * Math.sin(Math.PI * Math.min(1, a / .1)) * (a < .1 ? 1 : Math.exp(-(a - .1) * 10))); }   // 리스가 쿵 = 화면도 쿵 (3.5%)
  const sc = 1 + .022 * bump;
  const key = blur.toFixed(2) + '|' + sc.toFixed(4);
  if (key === fxKey) return;
  fxKey = key;
  canvas.style.filter = blur > .2 ? 'blur(' + blur.toFixed(2) + 'px)' : '';
  canvas.style.transform = sc > 1.0005 ? 'scale(' + sc.toFixed(4) + ')' : '';
}
function roomFrame(R, u, t, pose){
  rooms.forEach(o => { o.set.group.visible = o === R; });
  rs.applyPose(pose);
  const b = driveRoom(R, u, t);
  rs.use(true, bloom, b);
  renderer.toneMappingExposure = b.exposure;
}
function renderAt(tIn){
  const t = clamp(+tIn || 0, 0, DUR);
  curT = t;
  const k = roomAt(t);
  if (t < T_HOOK || t >= CUT_END) {                       // 첫 장면 · 끝에서 이어지는 순간 = 다 지어진 주인공 방
    const th = t < T_HOOK ? t : t - DUR;
    roomFrame(heroRoom, ROOM + 1, t < T_HOOK ? t : t - DUR, hookPose(th));
  } else if (k >= 0) {                                     // 방 짓기
    const R = rooms[k], u = t - ROOM_T(k);
    roomFrame(R, u, t, roomPose(R, u));
  } else {                                                 // 단지 (📢 사건 · 마지막)
    rooms.forEach(o => { o.set.group.visible = false; });
    updateWindows(t);
    const st = EV && t < EV1 ? evState(t) : extState(t);
    applyCam(st);
    placeClouds(clouds, LAY, t, Math.PI / 2 - st.az);
    driveEvent(t, st.H);
    rs.use(false, bloom);
    bloom.strength = bloomFor(N, winTotal, Math.pow(clamp(st.H / wideState(t).H, .12, 1), .7));
  }
  camFx(t);
  textAt(t);
  renderer.info.reset();
  composer.render();
  return t;
}

function fit(){
  const vw = window.innerWidth, vh = window.innerHeight;
  const s = Math.min(vw / W, vh / HPX);
  stage.style.transform = 'translate(' + ((vw - W * s) / 2).toFixed(1) + 'px,' + ((vh - HPX * s) / 2).toFixed(1) + 'px) scale(' + s + ')';
  const pr = Math.max(.35, Math.min(window.devicePixelRatio || 1, 2) * s);
  renderer.setPixelRatio(pr); renderer.setSize(W, HPX, false);
  composer.setPixelRatio(pr); composer.setSize(W, HPX);
}

/* ================= 재생 ================= */
const tParam = qs.has('t') ? parseFloat(qs.get('t')) : NaN;
let playing = false, t0 = 0, from = 0;
function loop(now){
  if (!playing) return;
  let t = from + (now - t0) / 1000;
  if (t >= DUR) { from = 0; t0 = now; t = 0; }   // 반복 재생 (릴스처럼)
  renderAt(t);
  requestAnimationFrame(loop);
}
function play(){
  if (playing) { playing = false; return; }
  from = curT >= DUR ? 0 : curT;
  playing = true; el.hint.style.display = 'none';
  t0 = performance.now(); requestAnimationFrame(loop);
}
stage.addEventListener('pointerdown', play);
window.addEventListener('keydown', e => { if (e.code === 'Space' || e.key === 'Enter') play(); });
window.addEventListener('resize', () => { fit(); renderAt(curT); });
window.renderAt = renderAt;

/* ================= 구간표 · 효과음 자리 (나레이션 대본·브금용) ================= */
const sections = [
  { from: 0, to: r2(T_HOOK), what: '다 지어진 ' + unitName(HERO.i) + ' 방 (마지막 주인공) · 자막 "' + HOOK_TXT.replace(/[\[\]]/g, '').replace(/\s*\/\s*/g, ' / ') + '" → 휙' },
  ...rooms.map(R => ({ from: r2(ROOM_T(R.k)), to: r2(ROOM_T(R.k) + ROOM),
    what: '방 짓기 ' + (R.k + 1) + '/' + nR + ': 주문서 "' + R.order.join(' / ') + '" · 빈 방 → 벽지·바닥 → 가구 ' + R.pieces.length + '개가 박자마다 → ' + r2(ROOM_T(R.k) + U.lights) + '초 불이 켜지며 "완성 ✨ ' + unitName(R.r.i) + '"',
    unit: unitName(R.r.i), job: R.r.job || '', hobby: R.r.hobby || '' })),
  ...(EV ? [{ from: r2(EV0), to: r2(EV1), event: true,
    what: '📢 오늘의 사건: 방이 빛 속으로 물러나 ' + unitName(hl[EVK].i) + ' 창문 → 단지 · ' + r2(EV0 + .25) + '초 댓글 카드 "📢 오늘의 사건 @' + EV.by + ' · ' + EV.text.replace(/\s*\/\s*/g, ' ') + '"'
      + ' → ' + r2(FX0) + '초 ' + (EV_D + 1) + '동 외벽에 대왕 크리스마스 리스가 쿵 (반짝이 · 꼬마전구) + 첫눈 + 창문이 물결처럼 반짝 · 자막 "' + EV.title.replace(/[\[\]]/g, '').replace(/\s*\/\s*/g, ' ') + '"'
      + ' → ' + r2(EV_DIVE0) + '초 ' + unitName(HERO.i) + ' 창문으로 들어가요 (그 방 창밖에도 눈)' }] : []),
  { from: r2(EXT0), to: r2(ROLL0), what: '방이 빛 속으로 물러나 ' + unitName(HERO.i) + ' 창문 → 단지 전경' + (EV ? ' (눈 · 리스 그대로)' : '') + ' · 칩 "이번 편 ' + newOnes.length + '세대 입주 · 총 ' + N + '세대"' },
  ...(ROLL_ON ? [{ from: r2(ROLL0), to: r2(ROLL1), what: '이번 편 입주 명단 ' + rollList.length + '명 (' + ROLL_COLS + '열) · "' + ROLL_HEAD + '" · 새 집 창문이 탁탁탁' }] : []),
  { from: r2(CTA0), to: r2(DUR), what: '"' + CTA_TXT.replace(/[\[\]]/g, '').replace(/\s*\/\s*/g, ' ') + '" + 작게 "' + CTA_S + '" → 주인공 창문으로 들어가 빛 → 첫 장면 (마지막 프레임 = 첫 프레임)' }
].sort((a, b) => a.from - b.from);
// k: whoosh(d초 휙) · note(가구가 놓일 때 · n = 음 높이 차례 · big = 큰 가구) · chime(불이 켜짐) · tick(창문 탁) · pop(카드 · soft면 작게)
//    · thud(쿵) · sparkle(반짝이) · jingle(d초 동안 썰매 방울 · 📢 사건 첫눈)
const cues = [
  { t: r2(T_HOOK - .22), k: 'whoosh', d: .46 },
  ...rooms.flatMap(R => {
    const s0 = ROOM_T(R.k);
    return [
      { t: r2(s0 + U.paint0), k: 'whoosh', d: .32, soft: 1 },
      ...R.pieces.map((pc, j) => ({ t: r2(s0 + pc.t0 + (pc.kind === 'drop' ? .24 : pc.kind === 'hang' ? .1 : .04)), k: 'note', n: j, big: pc.kind === 'drop' ? 1 : 0 })),
      { t: r2(s0 + U.lights), k: 'chime' },
      ...(!recedes(R.k) ? [{ t: r2(s0 + U.out), k: 'whoosh', d: .46 }] : [{ t: r2(s0 + ROOM - .3), k: 'whoosh', d: .6, soft: 1 }])
    ];
  }),
  ...(EV ? [
    { t: r2(EV0 + .27), k: 'pop', soft: 1 },                 // 댓글 카드 쏙
    { t: r2(FX0 - .34), k: 'whoosh', d: .34 },               // 리스가 떨어져요
    { t: r2(FX0), k: 'thud' },                               // 쿵
    { t: r2(FX0 + .02), k: 'sparkle' },                      // 반짝이 + 꼬마전구
    { t: r2(FX0 + .14), k: 'jingle', d: r2(EV_DIVE0 - FX0 + .2) },   // 첫눈 동안 썰매 방울
    { t: r2(EV_DIVE0), k: 'whoosh', d: r2(EV1 - EV_DIVE0) }   // 마지막 방 창문으로 쏙
  ] : []),
  ...[...new Set(TICKS.map(r2))].slice(0, 8).map(x => ({ t: x, k: 'tick' })),
  { t: r2(CTA0 + .05), k: 'chime', soft: 1 },
  { t: r2(DIVE0), k: 'whoosh', d: r2(CUT_END - DIVE0) }
].filter(c => c.t >= 0 && c.t < DUR).sort((a, b) => a.t - b.t);

window.REEL = { page: 'build', duration: r2(DUR), bpm: BPM, music: 'lofi', downbeat: T_HOOK, demo: DEMO_ON ? DEMO : 0, cues, open: false, residents: N, newToday: newOnes.length,
  highlights: hl.map(r => r.id), first: '', day: dayNo, nextGoal: null, next: '', gamtu: null, emptyUnit: '', sections,
  event: EV ? Object.assign({}, EV, { dong: (EV_D + 1) + '동', resident: !!EV_RES }) : null,
  timeline: { hook: [0, r2(T_HOOK)], slots: rooms.map(R => ({ id: R.r.id, unit: unitName(R.r.i), seq: (R.k + 1) + '/' + nR, from: r2(ROOM_T(R.k)), lights: r2(ROOM_T(R.k) + U.lights), pieces: R.pieces.length })),
    event: EV ? { card: [r2(EV0 + .25), r2(FX0)], fx: [r2(FX0), r2(EV1)], dive: r2(EV_DIVE0) } : null,
    ext: [r2(EXT0), r2(ROLL0)], roll: ROLL_ON ? [r2(ROLL0), r2(ROLL1)] : null, cta: [r2(CTA0), r2(DUR)] },
  info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, t: curT, playing }) };

(async () => {
  try { await Promise.all(['500', '700', '800', '900'].map(w => document.fonts.load(w + ' 60px Pretendard', '랜선아파트세대댓글주문완성'))); } catch (e) {}
  fit();
  dongs.forEach((D, d) => { D.label.material.map.dispose(); D.label.material.map = dongTexture((d + 1) + '동'); });
  facs.forEach(f => f.redraw && f.redraw());
  setCaptions();
  measureOrders();
  measureRoll();
  renderAt(Number.isFinite(tParam) ? tParam : 0);
  if (Number.isFinite(tParam)) el.hint.style.display = 'none';
  document.body.classList.add('ready');
  window.REEL.ready = true;
})();
