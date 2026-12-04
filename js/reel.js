/* 🎬 랜선아파트 릴스 장면 (reel.html)
   모든 움직임은 시간 t(초) 하나로 계산해요 → ?t=8 이면 8초 장면, window.renderAt(초)로 아무 순간이나 그릴 수 있어요.
   자막·카운터·게이지도 CSS 애니메이션 없이 t로 계산해요 (나중에 mp4로 뽑을 때 프레임마다 같은 그림이 나오게).
   ?demo=150 → 가짜 주민 150명으로 보여줘요 (data/residents.js는 그대로 둬요) */
import * as THREE from 'three';
// 단지(동·창문·땅·하늘·시점)는 게임(game.html)과 같이 쓰는 js/world 에서 가져와요
import { C, kit, boost, litColorOf, litValue, DARK, makeGrid, FH, PL, BD, EMPTY_FLOORS, makeDongShared, dongTexture, buildDong, setFloors,
  buildGround, placeGround, makeDeco, skyTexture, addLights, makeClouds, placeClouds, cE, basis,
  createRenderer, createComposer, bloomFor, pickResidents, dayMs } from './world/index.js';
import { buildRoom } from './reel-props.js';

/* ================= 작은 도구 ================= */
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const clamp01 = x => clamp(x, 0, 1);
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const smr = x => x * x * x * (x * (x * 6 - 15) + 10);
const easeOut = x => 1 - Math.pow(1 - x, 3);
const backOut = x => { const c1 = 1.0, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };   // 4%만 살짝 튕겨요
const fadeWin = (t, a, b, fi = .3, fo = .3) => Math.min(seg(t, a, a + fi), 1 - seg(t, b - fo, b));
const lerp = (a, b, k) => a + (b - a) * k;
const deg = Math.PI / 180;

/* ================= 설정·주민 ================= */
const CFG = Object.assign({ name: '랜선아파트', startDate: '', milestones: [], highlight: [], reel: {} }, window.APT_CONFIG || {});
const core = window.AptCore;
const qs = new URLSearchParams(location.search);
// ?demo=150 → 가짜 주민 150명, ?demo=0 → 주민 0명(오픈 편). 실제 명단(data/residents.js)은 그대로 둬요
const { residents, demoOn: DEMO_ON, demo: DEMO } = pickResidents(qs, core, CFG);
const N = residents.length;
const OPEN = N === 0;   // 주민 0명 → '오픈 편' (1명 이상이면 지금 장면 그대로)
const DUR = OPEN ? 28 : 25;

// 호수·층수·동 자리 규칙 (게임과 같아요): 한 동 = 최대 FMAX층 × 한 층 PER세대
const G = makeGrid(CFG);
const { FMAX, PER, PER_DONG, BW, dongOf, floorOf, unitName, Fneed, dongPos, layoutFor, plotPos, winWorld } = G;

// 새 주민 = 가장 최근 입주일 주민
const dates = residents.map(r => r.date).filter(Boolean).sort();
const lastDate = dates.length ? dates[dates.length - 1] : '';
const isNew = r => !!lastDate && r.date === lastDate;
const newOnes = residents.filter(isNew);
// 하이라이트: config.highlight 목록 → 없으면 가장 최근 입주일 주민 (친구태그 많은 순) 최대 3명
let highlights = DEMO_ON ? [] : (Array.isArray(CFG.highlight) ? CFG.highlight : [CFG.highlight]).filter(Boolean).map(core ? core.idNorm : String)
  .map(k => residents.find(r => r.key === k)).filter(Boolean);
highlights = [...new Set(highlights)].slice(0, 3);
if (!highlights.length) highlights = (newOnes.length ? newOnes : residents.slice(-3)).slice().sort((a, b) => b.tags - a.tags || a.i - b.i).slice(0, 3);
const nH = highlights.length;
const hlSet = new Set(highlights);
// 16~20초에 하나씩 켜질 새 주민 (너무 많으면 최근 24명만, 나머지는 처음 2초에 같이 켜져요)
const P4MAX = 24;
const p4 = newOnes.filter(r => !hlSet.has(r)).slice(-P4MAX);
// 층수 = 창문 절반 이상이 불 켜져 있는 가장 높은 층 (G.Fneed, 빈 집은 늘 하나 이상 남겨요)
// 오늘 들어온 하이라이트는 방 공개 때 창문이 켜져요. 다만 그 집이 높은 층이라 처음부터 층을 올려야 하면
// 처음 장면에 빈 창이 절반을 넘을 수 있어서, 그런 집은 처음부터 켜 두고 방 공개 때 반짝여요
const early = new Set();
{
  const nd = N ? dongOf(N - 1) + 1 : 1, hl0 = highlights.filter(isNew), lateP4 = new Set(p4);
  for (let guard = 0; guard <= hl0.length; guard++) {
    const m = Array(nd).fill(0), hf = Array(nd).fill(0);
    residents.forEach(r => { if (!lateP4.has(r) && (!hl0.includes(r) || early.has(r))) m[dongOf(r.i)]++; });
    hl0.forEach(r => { if (!early.has(r)) hf[dongOf(r.i)] = Math.max(hf[dongOf(r.i)], floorOf(r.i) + 1); });
    const lit = m.reduce((a, b) => a + b, 0), wins = m.reduce((a, x, d) => a + Math.max(Fneed(x), hf[d]) * PER, 0);
    if (lit * 2 >= wins) break;
    const top = hl0.filter(r => !early.has(r)).sort((a, b) => floorOf(b.i) - floorOf(a.i) || b.i - a.i)[0];
    if (!top) break;
    early.add(top);
  }
}
const hlNew = highlights.filter(r => isNew(r) && !early.has(r));   // 방 공개 때 창문이 켜지는 주민
const late = new Set([...hlNew, ...p4]);
const introList = residents.filter(r => !late.has(r));   // 처음 2초에 '탁탁탁' 켜지는 집

// ○일차: 시작일(config.startDate) ~ 가장 최근 입주일
const startD = dayMs(CFG.startDate) || dayMs(dates[0]);
const dayNo = Number.isFinite(startD) && Number.isFinite(dayMs(lastDate)) ? Math.max(1, Math.round((dayMs(lastDate) - startD) / 864e5) + 1) : 1;

// 다음 목표
const josa = (w, a, b) => { const ch = String(w).trim().slice(-1).charCodeAt(0); return ch >= 0xac00 && ch <= 0xd7a3 && (ch - 0xac00) % 28 ? a : b; };
const goals = (CFG.milestones || []).filter(m => m && +m.at > 0).map(m => ({ at: +m.at, name: String(m.name || '시설'), verb: m.verb || '생겨요' })).sort((a, b) => a.at - b.at);
const nextGoal = goals.find(g => g.at > N) || null;
const prevAt = (goals.filter(g => g.at <= N).pop() || { at: 0 }).at;

/* ================= 타임라인 =================
   0~2.5 전경·자막·창문 탁탁탁 → 2.5~4 세대수 칩 → 4~16 방 공개(한 명당 4초, 전경 없이 바로 다음 방)
   → 16~20 새 주민 창문 가까이 → 20~22.6 다음 목표 → 22.6~25 빈 창문 + 마무리 자막 */
/* 오픈 편 (주민 0명, 28초)
   0~3 불 꺼진 1동 + "이 아파트, / 아직 아무도 안 살아요" → 3~6 "1일차 · 입주민 0명" 칩, 천천히 회전
   → 6~16 빈 창문으로 다가가면 예시 댓글 "간호사 / 캠핑"이 날아와 붙고, 불이 켜지고 방 공개 (이름표는 "예시", 가짜 아이디 없음)
   → 16~21 다시 전경, 1호~10호 창문이 한 칸씩 반짝 + "선착순 1호 입주자는 / 다음 화 첫 장면 주인공"
   → 21~25 첫 목표 게이지 0/30 → 25~28 "댓글에 직업 + 취미 / 다음 화에 당신 방 공개" */
const OPEN_FLOORS = EMPTY_FLOORS, OPEN_EX = { job: '간호사', hobby: '캠핑' };
const O = { stat: [3, 6], rule1: [6.15, 9.35], cmtIn: 7.3, cmtFly: 8.75, rule2: [9.45, 10.95], exOff: [15.6, 16.3], back: 16.4,
  first: [16.4, 21], chase0: 16.9, chaseStep: .26, mark: 19.35, no1: [19.5, 20.9], goal: [21.1, 25], end: 24.9 };
const EX = OPEN ? Object.assign({ id: '예시', key: '예시', i: 2 * PER + Math.floor(PER / 2), tags: 0, date: '' }, OPEN_EX,   // 예시 집: 3층 가운데
  core ? core.matchEmojis(OPEN_EX.job, OPEN_EX.hobby) : { jobList: [], hobList: [], jobL: OPEN_EX.job, hobL: OPEN_EX.hobby }) : null;

const T3 = 4, SLOT = 4, T4 = T3 + SLOT * nH, T5 = 20, T6 = 22.6;
const slots = OPEN ? [{ r: EX, k: 0, s0: 6, mv0: 6, arrive: 7.5, won: O.cmtFly + .7, p0: 11, p1: 11.5, tagIn: 11.2, q0: 15.2, q1: 15.55 }]
  : highlights.map((r, k) => {
  const s0 = T3 + SLOT * k, arrive = s0 + (k ? .45 : .7), p0 = arrive + (k ? .02 : .05), p1 = p0 + .5;
  return { r, k, s0, mv0: k ? s0 - .3 : s0, arrive, won: arrive - .12, p0, p1, tagIn: p1 - .3, q0: s0 + SLOT - .4, q1: s0 + SLOT - .05 };
});
const exSlot = OPEN ? slots[0] : null;   // 오픈 편 예시 방 (댓글이 붙는 순간 = won)
const STAT_END = nH ? slots[0].p0 + .15 : T4 + .1;   // 세대수 칩은 첫 방이 화면 위쪽까지 커지기 전에 들어가요

// 16~20초: 새로 켜지는 창문 (없으면 오늘 새 주민 창문을 한 번 더 반짝)
const list4 = (p4.length ? p4 : newOnes.length ? newOnes : highlights).slice().sort((a, b) => a.i - b.i);
const flash4 = !p4.length, n4 = list4.length;
const A4 = T4 + .8, LABEL_MAX = 12, PACED = 8;
const B4 = Math.min(T5 - .65, A4 + Math.max(1, n4 - 1) * .95);
const step4 = n4 <= 1 ? 1 : n4 <= LABEL_MAX ? (B4 - A4) / (n4 - 1) : Math.min(.24, (B4 - A4) * .62 / PACED);
const t4 = [], lab4 = [];
list4.forEach((r, j) => {
  if (n4 <= LABEL_MAX) t4.push(n4 > 1 ? A4 + j * step4 : A4 + .3);
  else t4.push(j < PACED ? A4 + j * step4 : lerp(A4 + PACED * step4, B4, (j - PACED + 1) / (n4 - PACED)));
  lab4.push(n4 <= LABEL_MAX || j < PACED);   // 아이디는 창문마다 (12명이 넘으면 앞의 8명만)
});
const labDur = n4 > 2 ? Math.min(clamp(1.8 * step4, .38, 1.1), 2 * step4 - .02) : 1.1;   // 위·아래 번갈아 → 두 개까지만 겹쳐요

// 창문이 켜지는 시각 (-1 = 꺼짐)
const onTime = new Float32Array(N).fill(-1), flashT = new Float32Array(N).fill(-1), flashH = new Float32Array(N).fill(-1);
const flashAmp = new Float32Array(N).fill(1.6);   // 켜지는 순간 얼마나 더 밝게
{
  const order = introList.slice().sort((a, b) => (core ? core.hash('on|' + a.key) - core.hash('on|' + b.key) : a.i - b.i));
  const nI = order.length, BEATS = 12;
  const amp = 1.6 * clamp(BEATS / Math.max(1, nI), .25, 1);   // 한꺼번에 많이 켜지면 반짝임을 약하게 (하얗게 뭉개지지 않게)
  order.forEach(r => { flashAmp[r.i] = amp; });
  order.forEach((r, j) => {
    let x;
    if (nI <= BEATS) x = nI > 1 ? Math.pow(j / (nI - 1), .85) : 0;            // 한 집씩 탁, 탁, 탁 (점점 빠르게)
    else x = Math.min(BEATS - 1, Math.floor(Math.pow((j + .5) / nI, .75) * BEATS)) / (BEATS - 1);   // 박자마다 한 무더기씩 (뒤로 갈수록 많이)
    onTime[r.i] = .35 + 1.85 * x;
  });
}
if (!OPEN) slots.forEach(s => { if (late.has(s.r)) onTime[s.r.i] = s.won; else flashH[s.r.i] = s.won; });   // 이미 켜진 집은 방 공개 때 반짝
list4.forEach((r, j) => { if (flash4) flashT[r.i] = t4[j]; else onTime[r.i] = t4[j]; });
const isOn = (i, t) => onTime[i] >= 0 && t >= onTime[i];
const litCount = t => { let n = 0; for (let i = 0; i < N; i++) if (isOn(i, t)) n++; return n; };

/* ================= 동·층: 주민 수에 맞춰요 =================
   한 동 = 최대 FMAX층 × 한 층 PER세대. 처음엔 1동 하나, 주민이 늘면 층이 올라가고 꽉 차면 다음 동.
   층수는 G.Fneed (창문 절반 이상이 불 켜져 있게). 끝난 뒤 모습(F1)은 게임 단지와 같은 G.finalFloors */
const ND = G.dongCount(N);
const mIntro = Array(ND).fill(0), hlF = Array(ND).fill(0);
introList.forEach(r => mIntro[dongOf(r.i)]++);
hlNew.forEach(r => { const d = dongOf(r.i); hlF[d] = Math.max(hlF[d], floorOf(r.i) + 1); });
const F0 = mIntro.map((m, d) => Math.max(Fneed(m), hlF[d]));        // 시작할 때 층수
const F1 = G.finalFloors(N).map((f, d) => Math.max(F0[d], f));       // 새 주민이 다 들어온 뒤 층수 (마지막 동은 다음 입주 자리까지)
if (!N) F0[0] = F1[0] = OPEN_FLOORS;   // 오픈 편: 아직 빈 1동 (4층)
for (let d = 0; d < ND; d++) if (F0[d] === 0 && F0.slice(d + 1).some(f => f > 0)) F0[d] = 1;
const dongsStart = Math.max(1, F0.filter(f => f > 0).length), dongsEnd = ND;
const GROW0 = T4 - .05, GROW1 = T4 + .65;                            // 층이 올라가는 시간 (새 주민이 켜지기 직전)
const growK = t => smr(seg(t, GROW0, GROW1));
const floorsAt = (d, t) => F0[d] === F1[d] ? F0[d] : lerp(F0[d], F1[d], growK(t));
const dongVisible = (d, t) => F0[d] > 0 || t >= GROW0;

/* ================= 렌더러 ================= */
const W = 1080, HPX = 1920;
const canvas = document.getElementById('gl');
const renderer = createRenderer(canvas);
renderer.info.autoReset = false;
const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);

scene.background = skyTexture(core);   // 하늘 (해 질 녘 그라데이션 + 별 + 지는 해)
addLights(scene);                      // 빛: 지는 해(오른쪽 앞) + 보랏빛 하늘 + 흙빛 바닥 반사
const roomLight = new THREE.PointLight('#ffd98f', 0, 7, 1.2); scene.add(roomLight);
// 방이 나올 때 뒤 배경을 살짝 어둡게 (방이 또렷하게)
const dimMat = new THREE.MeshBasicMaterial({ color: '#141a40', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
const dimPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), dimMat); dimPlane.visible = false; scene.add(dimPlane);

/* ================= 단지 (js/world — 게임과 같은 동·창문·땅) ================= */
const LAY0 = layoutFor(dongsStart), LAY1 = layoutFor(dongsEnd);
const layoutAt = t => { const k = dongsEnd > dongsStart ? growK(t) : 1; return { x: lerp(LAY0.x, LAY1.x, k), z: lerp(LAY0.z, LAY1.z, k), S: lerp(LAY0.S, LAY1.S, k) }; };

const SH = makeDongShared();   // 창틀 상자 · 창문 판 · 창문 재료 (동끼리 같이 써요)
// 동 하나: 로비 + 몸통 + 옥상 + 층마다 창문. 이번 편에 층수가 안 변하는 동(F0 = F1)은 한 덩어리로 합쳐요
const dongs = [];
for (let d = 0; d < ND; d++) dongs.push(buildDong(scene, d, G, SH, F0[d], F1[d]));

// 집마다 불빛 색 (아이디로 정해요, 가끔 TV빛)
const litColor = residents.map(r => litColorOf(r, core));
const tmpC = new THREE.Color();
function updateWindows(t){
  dongs.forEach(D => { D.dirty = false; });
  for (let i = 0; i < N; i++) {
    const D = dongs[dongOf(i)]; if (!D) continue;
    const k = i % PER_DONG, on = isOn(i, t);
    let level = 0;
    if (on) {   // 켜질 때(또는 다시 반짝일 때) 잠깐 더 밝게
      let e = Math.exp(-(t - onTime[i]) * 5) * flashAmp[i];
      if (flashT[i] >= 0 && t >= flashT[i]) e = Math.max(e, Math.exp(-(t - flashT[i]) * 5) * 1.6);
      if (flashH[i] >= 0 && t >= flashH[i]) e = Math.max(e, Math.exp(-(t - flashH[i]) * 5) * 1.6);
      level = e < .002 ? 1 : 1 + e;
    }
    if (D.state[k] === level) continue;
    D.state[k] = level; D.dirty = true;
    if (!on) D.wins.setColorAt(k, DARK);
    else D.wins.setColorAt(k, litValue(litColor[i], tmpC, level));
  }
  dongs.forEach(D => { if (D.dirty) D.wins.instanceColor.needsUpdate = true; });
}
// 오픈 편 창문: 예시 집은 댓글이 붙으면 켜졌다가 전경으로 돌아갈 때 다시 꺼지고,
// 1호~10호는 한 칸씩 반짝였다가 다시 어두워져요 (아직 빈 집이라서)
const EX_LIT = boost(new THREE.Color('#ffd98f'), 2.4), SPARK = boost(new THREE.Color('#ffe3a6'), 2.4), tmpC2 = new THREE.Color();
const CHASE = OPEN ? Array.from({ length: Math.min(10, OPEN_FLOORS * PER) }, (_, j) => O.chase0 + j * O.chaseStep) : [];
const exLit = t => OPEN && t >= exSlot.won ? 1 - smr(seg(t, O.exOff[0], O.exOff[1])) : 0;
function updateOpenWindows(t){
  const D = dongs[0];
  for (let k = 0; k < OPEN_FLOORS * PER; k++) {
    let a = 0, lv = 1, col = SPARK;
    if (k === EX.i && t >= exSlot.won) { a = exLit(t); col = EX_LIT; lv = 1 + 1.6 * Math.exp(-(t - exSlot.won) * 5); }
    if (k < CHASE.length) {
      const d = t - CHASE[k], p = d < 0 ? Math.exp(-d * d / .005) : Math.exp(-d * 4.5);
      if (p > a) { a = p; col = SPARK; lv = 1 + .4 * p; }
    }
    if (a < .004) D.wins.setColorAt(k, DARK);
    else D.wins.setColorAt(k, tmpC.lerpColors(DARK, tmpC2.copy(col).multiplyScalar(lv), a));
  }
  D.wins.instanceColor.needsUpdate = true;
}

// 땅: 정사각형 잔디 + 흙 단면 + 아래로 뾰족한 흙덩이
const ground = buildGround(scene);
// 길·나무·가로등·빈 터 (땅 크기에 맞춰 다시 그려요 → renderAt에서)
const deco = makeDeco(scene, G, ND, core);
// 다음 목표 자리 표시 (게이지가 나올 때 빛나는 테두리)
const plotMark = new THREE.Group(); scene.add(plotMark);
{
  const K = kit(plotMark);
  [[0, 1.1, 2.3, .12], [0, -1.1, 2.3, .12], [1.1, 0, .12, 2.3], [-1.1, 0, .12, 2.3]].forEach(([x, z, w, d]) => K.b('*' + C.gold, w, .1, d, x, .05, z));
  K.c(C.gray, .03, 1.2, -1.0, .6, -1.0); K.b(C.orange, .5, .32, .03, -.74, 1.02, -1.0);
}
plotMark.position.copy(plotPos(LAY1));
// 마지막 빈 창문 테두리 (반짝여요)
const emptyIdx = N;   // 다음 입주자 자리
const emptyMat = new THREE.MeshBasicMaterial({ toneMapped: false, color: '#ffc061' });
const emptyMark = new THREE.Group(); scene.add(emptyMark);
[[0, .25, .92, .06], [0, -.25, .92, .06], [.43, 0, .06, .56], [-.43, 0, .06, .56]].forEach(([x, y, w, h]) => {
  const m = new THREE.Mesh(SH.unitBox, emptyMat); m.position.set(x, y, 0); m.scale.set(w, h, .04); emptyMark.add(m);
});
emptyMark.position.copy(winWorld(emptyIdx)).add(new THREE.Vector3(0, 0, .1));
const GOLD = boost(new THREE.Color('#ffc061'), 2.4);

// 구름 (섬 둘레, 섬보다 낮게 떠 있어요)
const clouds = makeClouds(scene, core);

/* ================= 방 (하이라이트 주민) ================= */
const rooms = slots.map(s => {
  const rr = buildRoom(s.r, core ? core.rng(core.hash('reel-room|' + s.r.key)) : Math.random);
  rr.group.updateMatrixWorld(true);
  const bx = new THREE.Box3().setFromObject(rr.group);
  rr.corners = [];
  for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) rr.corners.push(new THREE.Vector3(x, y, z));
  rr.group.visible = false; scene.add(rr.group);
  return rr;
});

/* ================= 카메라 =================
   정사영 카메라 상태 = { T: 화면 한가운데에 오는 점, H: 화면 세로 절반 길이, az: 방향 }
   방향 1 : 0.8 : 1 (ELEV · basis 는 js/world/iso.js — 게임과 같은 미니어처 시점) */
const azAt = t => OPEN ? (36 + 2 * seg(t, 0, 3) + 14 * smr(seg(t, 3, 6.2)) - 9 * smr(seg(t, 16, DUR))) * deg   // 오픈 편: 3~6초에 천천히 돌아요
  : (36 + 3 * seg(t, 0, 2.5) + 13 * smr(seg(t, 2.5, 4.6)) - 9 * smr(seg(t, 16, 25))) * deg;
const pxK = st => st.H * 2 / HPX;   // 화면 1px = 몇 m
// 점들이 화면의 rect(px) 안에 꽉 차게
function fitState(pts, az, R, zoom = 1){
  const B = basis(az); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, zs = 0;
  pts.forEach(p => { const X = p.dot(B.r), Y = p.dot(B.u); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); zs += p.dot(B.d); });
  const k = Math.max((x1 - x0) / (R.x1 - R.x0), (y1 - y0) / (R.y1 - R.y0)) * zoom;
  const XT = (x0 + x1) / 2 - ((R.x0 + R.x1) / 2 - W / 2) * k, YT = (y0 + y1) / 2 + ((R.y0 + R.y1) / 2 - HPX / 2) * k;
  return { T: B.r.clone().multiplyScalar(XT).addScaledVector(B.u, YT).addScaledVector(B.d, zs / pts.length), H: k * HPX / 2, az };
}
// 점 P가 화면 (px, py)에 오게
function focusState(P, px, py, H, az){
  const B = basis(az), k = H * 2 / HPX;
  const XT = P.dot(B.r) - (px - W / 2) * k, YT = P.dot(B.u) + (py - HPX / 2) * k;
  return { T: B.r.clone().multiplyScalar(XT).addScaledVector(B.u, YT).addScaledVector(B.d, P.dot(B.d)), H, az };
}
const lerpSt = (A, B, k) => ({ T: A.T.clone().lerp(B.T, k), H: Math.exp(lerp(Math.log(A.H), Math.log(B.H), k)), az: lerp(A.az, B.az, k) });
// 줌과 이동을 한 번에 (van Wijk & Nuij): 멀리 갈수록 중간에 위로 빠지며 줌아웃했다가 다가가요.
// 가까이서 전경으로 돌아갈 때는 먼저 물러나고 나중에 자리를 잡아서, 지붕만 크게 잡히는 순간이 없어요
const RHO = 1.3;
function zoomSt(A, B, k){
  if (k <= 0) return A;
  if (k >= 1) return B;
  const az = lerp(A.az, B.az, k), Bs = basis((A.az + B.az) / 2), D = B.T.clone().sub(A.T);
  const dx = D.dot(Bs.r), dy = D.dot(Bs.u), d1 = Math.hypot(dx, dy);
  const w0 = 2 * A.H * W / HPX, w1 = 2 * B.H * W / HPX, r2 = RHO * RHO, r4 = r2 * r2;   // 화면 가로 폭 기준
  let u, w;
  if (d1 < 1e-4) { u = k; w = w0 * Math.pow(w1 / w0, k); }
  else {
    const b0 = (w1 * w1 - w0 * w0 + r4 * d1 * d1) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r4 * d1 * d1) / (2 * w1 * r2 * d1);
    const R0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), R1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), sk = k * (R1 - R0) / RHO;
    u = w0 / (r2 * d1) * (Math.cosh(R0) * Math.tanh(RHO * sk + R0) - Math.sinh(R0));
    w = w0 * Math.cosh(R0) / Math.cosh(RHO * sk + R0);
  }
  return { T: A.T.clone().addScaledVector(D, u), H: w / 2 * HPX / W, az };
}
function toScreen(P, st){
  const B = basis(st.az), k = pxK(st);
  return { x: W / 2 + (P.dot(B.r) - st.T.dot(B.r)) / k, y: HPX / 2 - (P.dot(B.u) - st.T.dot(B.u)) / k };
}
function applyCam(st){
  const B = basis(st.az);
  cam.position.copy(st.T).addScaledVector(B.d, 150);
  cam.up.set(0, 1, 0); cam.lookAt(st.T);
  const hw = st.H * W / HPX;
  cam.left = -hw; cam.right = hw; cam.top = st.H; cam.bottom = -st.H;
  cam.updateProjectionMatrix();
}
// 전경: 섬과 건물이 자막 아래 칸에 꽉 차게
const WIDE = { x0: -50, x1: 1130, y0: 690, y1: 1620 };   // 섬 양쪽 모서리는 조금 잘려도 건물이 크게
function wideState(t){
  const L = layoutAt(t), hs = L.S / 2, pts = [];
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => pts.push(new THREE.Vector3(L.x + a * hs, 0, L.z + b * hs)));
  for (let d = 0; d < ND; d++) {
    if (!dongVisible(d, t)) continue;
    const p = dongPos(d), top = PL + floorsAt(d, t) * FH + 1.0;
    for (const dx of [-BW / 2, BW / 2]) for (const dz of [-BD / 2, BD / 2]) for (const y of [0, top]) pts.push(new THREE.Vector3(p.x + dx, y, p.z + dz));
  }
  const zoom = 1 + .5 * (1 - easeOut(seg(t, 0, 2.8)));   // 처음 2초: 단지 쪽으로 천천히 다가가요
  return fitState(pts, azAt(t), WIDE, zoom);
}
// 낮은 동(층이 적은 동)은 창문만 가까이 잡으면 지붕이 화면을 덮어요
// → 동이 통째로 들어오게 물러나서 화면 아래쪽에 두고, 창문 쪽으로는 조금만 다가가요
const DONG_RECT = { x0: 70, x1: 1010, y0: 560, y1: 1500 };
function dongShot(d, t, zoom = 1){
  const p = dongPos(d), top = PL + floorsAt(d, t) * FH + 1.0, pts = [];
  for (const dx of [-BW / 2 - .1, BW / 2 + .7]) for (const dz of [-BD / 2 - .1, BD / 2 + .1]) for (const y of [0, top]) pts.push(new THREE.Vector3(p.x + dx, y, p.z + dz));
  return fitState(pts, azAt(t), DONG_RECT, zoom);
}
const lowK = (d, t) => 1 - smr(seg(floorsAt(d, t), 6, 9));   // 6층 이하 = 동 전체, 9층 이상 = 창문 가까이
function nearWin(close, P, d, t, zoom){
  const w = lowK(d, t);
  if (w <= 0) return close;
  const D = dongShot(d, t, zoom), q = toScreen(P, D);
  return lerpSt(close, focusState(P, lerp(q.x, W / 2, .35), lerp(q.y, 1000, .35), D.H, D.az), w);
}
// 하이라이트 창문: F = 창문 앞으로 다가감, R = 방이 나왔을 때 (조금 물러나서 건물이 뒤에 보이게)
const Fst = (s, t) => nearWin(focusState(winWorld(s.r.i), W / 2, 960, 3.0, azAt(t)), winWorld(s.r.i), dongOf(s.r.i), t, .9);
const Rst = (s, t) => nearWin(focusState(winWorld(s.r.i), W / 2, 700, 5.4 * (1 - .025 * seg(t, s.p1, s.q1)), azAt(t)), winWorld(s.r.i), dongOf(s.r.i), t, .96 - .03 * seg(t, s.p1, s.q1));
// 16~20초: 새 창문들을 따라가요 (부드럽게 이어지는 길)
const pos4 = list4.map(r => winWorld(r.i));
const sig4 = Math.max(.3, .75 * step4);
function path4(t){
  const tc = clamp(t, t4[0], t4[n4 - 1]), v = new THREE.Vector3(); let ws = 0;
  for (let j = 0; j < n4; j++) { const w = Math.exp(-Math.pow((tc - t4[j]) / sig4, 2)); v.addScaledVector(pos4[j], w); ws += w; }
  return v.multiplyScalar(1 / ws);
}
const H4 = t => n4 > LABEL_MAX ? lerp(3.9, 5.2, smr(seg(t, t4[PACED], B4))) : 3.9;
const d4 = n4 && list4.every(r => dongOf(r.i) === dongOf(list4[0].i)) ? dongOf(list4[0].i) : -1;   // 새 창이 한 동에만 있으면 그 동
const st4 = t => { const P = path4(t), c = focusState(P, W / 2, 1000, H4(t), azAt(t)); return d4 < 0 ? c : nearWin(c, P, d4, t, .96); };
// 마지막: 빈 창문 크게
const Est = t => focusState(winWorld(emptyIdx), W / 2, 1060, 1.65 * (1 - .06 * seg(t, T6 + .5, DUR)), azAt(t));

function camAt(t, wide){
  if (t >= T6 - .15) return zoomSt(wide, Est(t), smr(seg(t, T6 - .15, T6 + .5)));
  if (!n4 && t >= T4 - .25) return zoomSt(nH ? Rst(slots[nH - 1], t) : wide, wide, smr(seg(t, T4 - .25, T4 + .7)));
  if (n4 && t >= T4 - .25) {
    const from = nH ? Rst(slots[nH - 1], t) : wide;
    const near = zoomSt(from, st4(t), smr(seg(t, T4 - .25, T4 + .6)));
    return t < T5 - .55 ? near : zoomSt(near, wide, smr(seg(t, T5 - .55, T5 + .4)));   // 위로 빠지며 줌아웃 → 전경
  }
  for (let k = nH - 1; k >= 0; k--) {
    const s = slots[k];
    if (t < s.mv0) continue;
    const from = k ? Rst(slots[k - 1], t) : wide;
    if (t < s.arrive) return zoomSt(from, Fst(s, t), smr(seg(t, s.mv0, s.arrive)));
    return lerpSt(Fst(s, t), Rst(s, t), smr(seg(t, s.p0, s.p1 + .3)));
  }
  return wide;
}
// 오픈 편 카메라: 전경 → 예시 창문 앞 → 방 → 위로 빠지며 전경 → 마지막엔 1호 자리 앞
const exP = OPEN ? winWorld(EX.i) : null, no1P = winWorld(0);
const exF = t => focusState(exP, W / 2, 1000, 2.4 * (1 - .05 * seg(t, exSlot.arrive, exSlot.p0)), azAt(t));   // 예시 창문 앞 (천천히 다가가요)
const exR = t => focusState(exP, W / 2, 760, 4.2 * (1 - .025 * seg(t, exSlot.p1, exSlot.q1)), azAt(t));      // 방이 나왔을 때 (조금 물러나서 건물이 뒤에)
const no1St = t => focusState(no1P, W / 2, 1010, 2.5 * (1 - .05 * seg(t, O.end + .9, DUR)), azAt(t));       // 마지막: 1호 자리
function camOpen(t, wide){
  const s = exSlot;
  if (t >= O.end) return zoomSt(wide, no1St(t), smr(seg(t, O.end, O.end + .9)));
  if (t >= s.q0) return zoomSt(exR(t), wide, smr(seg(t, s.q0, O.back)));   // 위로 빠지며 줌아웃 → 전경
  if (t >= s.p0) return lerpSt(exF(t), exR(t), smr(seg(t, s.p0, s.p1 + .3)));
  if (t >= s.mv0) return zoomSt(wide, exF(t), smr(seg(t, s.mv0, s.arrive)));
  return wide;
}

// 지금 카메라가 보고 있는 창문 (가까이 볼 때만)
function focusAt(t){
  if (t >= T6 - .15) return { P: winWorld(emptyIdx), d: dongOf(emptyIdx) };
  if (n4 && t >= T4 - .25) { const P = path4(t); let best = 0, bd = 1e9; pos4.forEach((q, j) => { const e = q.distanceToSquared(P); if (e < bd) { bd = e; best = j; } }); return { P, d: dongOf(list4[best].i) }; }
  for (let k = nH - 1; k >= 0; k--) if (t >= slots[k].mv0) return { P: winWorld(slots[k].r.i), d: dongOf(slots[k].r.i) };
  return null;
}
function hideOccluders(st, wide, t){
  if (st.H > .5 * wide.H) return;
  const F = focusAt(t); if (!F) return;
  const B = basis(st.az), pz = F.P.dot(B.d), ps = toScreen(F.P, st), v = new THREE.Vector3();
  dongs.forEach((D, d) => {
    if (d === F.d || !D.g.visible) return;
    const p = dongPos(d), top = PL + Math.max(0, D.fl) * FH + 1.1;
    let zmax = -1e9, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const dx of [-BW / 2 - .1, BW / 2 + .6]) for (const dz of [-BD / 2 - .1, BD / 2 + .1]) for (const y of [0, top]) {
      v.set(p.x + dx, y, p.z + dz); zmax = Math.max(zmax, v.dot(B.d));
      const q = toScreen(v, st); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
    }
    if (zmax > pz + .3 && ps.x > x0 - 60 && ps.x < x1 + 60 && ps.y > y0 - 60 && ps.y < y1 + 60) D.g.visible = false;
  });
}

/* ================= 방 배치 =================
   방은 화면 가로의 75% (튕길 때도 80%를 넘지 않게), 가로 한가운데, 이름표 위 칸의 세로 가운데 */
const ROOM_W = .75;
let roomRect = null;
function placeRoom(rm, s, st, t, cardTop){
  const B = basis(st.az), k = pxK(st);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), st.az - Math.PI / 4 + (-.08 + .16 * seg(t, s.p1, s.q0)));
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const v = new THREE.Vector3();
  rm.corners.forEach(c => { v.copy(c).applyQuaternion(q); const X = v.dot(B.r), Y = v.dot(B.u); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); });
  const top = 300, bot = cardTop - 34;
  const full = Math.min(ROOM_W * W * k / (x1 - x0), (bot - top) * k / (y1 - y0));
  const XT = st.T.dot(B.r), YT = st.T.dot(B.u), ZT = st.T.dot(B.d);
  const cx = XT, cy = YT - ((top + bot) / 2 - HPX / 2) * k;
  const wp = winWorld(s.r.i), wx = wp.dot(B.r), wy = wp.dot(B.u);
  const out = seg(t, s.q0, s.q1);
  const a = out > 0 ? 1 - smr(out) : backOut(seg(t, s.p0, s.p1)), m = out > 0 ? 1 - smr(out) : easeOut(seg(t, s.p0, s.p1));
  const S = Math.max(.001, full * a);
  const X = lerp(wx, cx, m) - S * (x0 + x1) / 2, Y = lerp(wy, cy, m) - S * (y0 + y1) / 2;
  rm.group.position.copy(B.r).multiplyScalar(X).addScaledVector(B.u, Y).addScaledVector(B.d, ZT + 40);   // 다른 건물보다 늘 앞에
  rm.group.quaternion.copy(q); rm.group.scale.setScalar(S);
  rm.group.updateMatrixWorld(true);
  roomRect = { l: W / 2 + (X + S * x0 - XT) / k, r: W / 2 + (X + S * x1 - XT) / k, t: HPX / 2 - (Y + S * y1 - YT) / k, b: HPX / 2 - (Y + S * y0 - YT) / k };
  return a;
}

/* ================= 글자 (DOM) ================= */
const $ = id => document.getElementById(id);
const el = { cap1: $('cap1'), cap2: $('cap2'), stat: $('stat'), tag: $('tag'), tagNo: $('tagNo'), tagName: $('tagName'), tagChips: $('tagChips'),
  count: $('count'), countNum: $('countNum'), countNew: $('countNew'), goal: $('goal'), goalText: $('goalText'), goalFill: $('goalFill'), goalNum: $('goalNum'),
  empty: $('empty'), end: $('end'), hint: $('hint'), goalLab: $('goalLab'),
  rule1: $('rule1'), rule2: $('rule2'), first: $('first'), scrim: $('scrim'), cmt: $('cmt'), cmtTxt: $('cmtTxt'), no1: $('no1') };   // 아랫줄은 오픈 편
const stage = $('stage');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const em = s => esc(s).replace(/\[(.+?)\]/g, '<em>$1</em>');   // [강조] → 노란 글씨
function fitLine(node, maxW, maxPx, minPx){
  node.style.fontSize = maxPx + 'px';
  if (node.clientWidth && getComputedStyle(node).display === 'block') maxW = Math.min(maxW, node.clientWidth);   // 카드 안쪽 폭에 맞춰요
  const w = node.scrollWidth;
  if (w > maxW) node.style.fontSize = Math.max(minPx, Math.floor(maxPx * maxW / w)) + 'px';
}
const TEXT_W = 830;   // 왼쪽 64px ~ 894px (오른쪽 15%는 비워둬요)
function setCaption(box, l1, l2, maxPx = 84){
  box.innerHTML = '<div class="ln">' + em(l1) + '</div>' + (l2 ? '<div class="ln">' + em(l2) + '</div>' : '');
  box.querySelectorAll('.ln').forEach(n => fitLine(n, TEXT_W, maxPx, 40));
}
const BIG = 143;   // 첫 2초 자막 = 예전(84px)의 1.7배 → 한 번에 두 줄씩 두 번에 나눠 보여줘요
function setCaptions(){
  if (OPEN) {   // 오픈 편 자막
    setCaption(el.cap1, '이 아파트,', '', BIG);
    setCaption(el.cap2, '아직 [아무도]', '안 살아요', BIG);
    setCaption(el.rule1, '댓글에 [직업 + 취미]를', '남기면');
    setCaption(el.rule2, '그 집에 [불이 켜지고]', '[방]이 공개돼요');
    setCaption(el.first, '선착순 [1호 입주자]는', '다음 화 [첫 장면 주인공]');
    setCaption(el.end, '댓글에 [직업 + 취미]', '다음 화에 [당신 방] 공개');
    return;
  }
  setCaption(el.cap1, '[불 켜진]', '창문은 전부', BIG);
  setCaption(el.cap2, '[댓글 단 사람]', '집이에요', BIG);
  setCaption(el.empty, '이 집,', '아직 [비어 있어요]', 124);
  setCaption(el.end, '댓글에 [직업+취미] 남기면', '다음 화에 [당신 방] 공개');
}
setCaptions();
el.stat.innerHTML = OPEN ? '<span class="pill">🏠 <b>' + dayNo + '일차</b> · 입주민 <b>0명</b></span>'
  : '<span class="pill">🏠 <b>' + N.toLocaleString('ko-KR') + '세대</b> 입주 · <b>' + dayNo + '일차</b></span>';
if (OPEN && nextGoal) {   // 오픈 편: 첫 목표, 게이지 0
  el.goalLab.textContent = '🎯 첫 목표';
  el.goalText.innerHTML = em('[' + nextGoal.at + '세대] 모이면') + '<br>' + esc(nextGoal.name + josa(nextGoal.name, '이', '가') + ' ' + nextGoal.verb);
  el.goalNum.textContent = '0 / ' + nextGoal.at.toLocaleString('ko-KR') + '세대';
}
else if (nextGoal) el.goalText.innerHTML = em('[' + nextGoal.at + '세대] 되면') + '<br>' + esc(nextGoal.name + josa(nextGoal.name, '이', '가') + ' ' + nextGoal.verb);
else el.goalText.innerHTML = em('[모든 시설 완성!]') + '<br>' + esc('다음 목표를 기다려요');
el.cmtTxt.textContent = OPEN_EX.job + ' / ' + OPEN_EX.hobby;
el.hint.textContent = '▶ 화면을 누르면 ' + DUR + '초 장면이 시작돼요';
el.countNew.textContent = newOnes.length ? '오늘 새 이웃 +' + newOnes.length.toLocaleString('ko-KR') : '';

const tagData = slots.map(s => {
  const r = s.r, jobE = (r.jobList && r.jobList[0]) || '', hobE = (r.hobList && r.hobList[0]) || '';
  const chips = [[jobE, r.jobL], [hobE, r.hobL]].filter(c => c[1]);
  if (OPEN) return { no: '', name: '예시', suffix: ' · 이런 방이 생겨요', chips };   // 오픈 편: 아이디 대신 "예시" (가짜 아이디는 안 써요)
  return { no: unitName(r.i), name: '@' + r.id, suffix: ' 님의 방', chips };
});
let tagShown = -1;
const tagH = [];
function showTag(k){
  if (tagShown === k) return;
  tagShown = k;
  if (k < 0) return;
  const d = tagData[k];
  el.tagNo.textContent = d.no;
  el.tagNo.style.display = d.no ? '' : 'none';
  el.tagName.innerHTML = '<span class="id">' + esc(d.name) + '</span><span class="nim">' + esc(d.suffix) + '</span>';
  fitLine(el.tagName, TEXT_W - 8, 78, 22);   // 아이디는 자르지 않고 글자를 줄여요
  el.tagChips.innerHTML = d.chips.map(c => '<span class="chip">' + esc((c[0] ? c[0] + ' ' : '') + c[1]) + '</span>').join('');
  el.tagChips.querySelectorAll('.chip').forEach(n => fitLine(n, el.tagChips.clientWidth || TEXT_W - 70, 42, 22));
  tagH[k] = el.tag.offsetHeight;
}
function measureTags(){ tagShown = -2; slots.forEach((s, k) => showTag(k)); tagShown = -2; }
const show = (node, a, dy = 24) => { node.style.opacity = a.toFixed(3); node.style.transform = 'translateY(' + ((1 - a) * dy).toFixed(1) + 'px)'; node.style.visibility = a > .001 ? 'visible' : 'hidden'; };

// 새 주민 아이디 (창문 위·아래에 번갈아 잠깐 떴다 사라져요). 다른 라벨과 겹치면 위아래로 비켜서 띄워요
const idEls = Array.from({ length: 6 }, () => { const e = document.createElement('div'); e.className = 'idtag'; stage.appendChild(e); return e; });
const idRuler = document.createElement('div'); idRuler.className = 'idtag'; stage.appendChild(idRuler);
const idSize = [];   // 라벨 크기 (글꼴이 다 온 뒤 한 번씩 재요)
function idBox(j){
  if (!idSize[j]) {
    idRuler.textContent = '@' + list4[j].id; idRuler.style.fontSize = '52px';
    let fs = 52;
    if (idRuler.offsetWidth > 780) { fs = Math.max(20, Math.floor(52 * 780 / idRuler.offsetWidth)); idRuler.style.fontSize = fs + 'px'; }   // 긴 아이디도 자르지 않아요
    idSize[j] = { w: idRuler.offsetWidth, h: idRuler.offsetHeight, fs };
  }
  return idSize[j];
}
const idAlive = (j, t) => lab4[j] && t >= t4[j] - .02 && t <= t4[j] + labDur;
const ID_GAP = 14, ID_YMAX = 1420;
const idTop = t => fadeWin(t, T4 + .1, T5 - .05, .3, .3) > .02 ? 300 + el.count.offsetHeight + 16 : 290;   // 세대수 카드 아래부터
// 라벨 자리는 그 라벨이 뜨는 순간의 화면에서 한 번 정해요 (창문 위·아래 번갈아, 이미 떠 있는 라벨과 겹치면 위아래로 비켜서).
// 그 뒤엔 창문을 따라가기만 해서 자리가 튀지 않아요
const idPlan = [];
function idPlanOf(j){
  if (idPlan[j]) return idPlan[j];
  const tb = t4[j], stB = camAt(tb, wideState(tb)), k = pxK(stB), yMin = idTop(tb), { w, h } = idBox(j);
  const P = toScreen(winWorld(list4[j].i), stB), x = clamp(P.x - w / 2, 64, 894 - w);
  const obs = [];
  for (let i = 0; i < j; i++) {
    if (!idAlive(i, tb)) continue;
    const pi = idPlanOf(i), bi = idBox(i), Q = toScreen(winWorld(list4[i].i), stB);
    const ox = clamp(Q.x + pi.dx, 64, 894 - bi.w), oy = clamp(Q.y + pi.dy, yMin, ID_YMAX - bi.h);
    if (ox < x + w + ID_GAP && ox + bi.w + ID_GAP > x) obs.push({ i, y: oy, h: bi.h });
  }
  const over = y => obs.reduce((n, o) => n + Math.max(0, Math.min(o.y + o.h + ID_GAP, y + h) - Math.max(o.y - ID_GAP, y)), 0);
  const up = P.y - .2 * cE / k - 16 - h, down = P.y + .3 * cE / k + 14;
  const pref = j % 2 === 0 && up >= yMin ? up : down;   // 위·아래 번갈아 (위가 모자라면 아래로)
  const near = [];
  obs.forEach(o => near.push(o.y - ID_GAP - h, o.y + o.h + ID_GAP));   // 겹치는 라벨의 바로 위 / 바로 아래
  near.sort((a, b) => Math.abs(a - pref) - Math.abs(b - pref));
  const cands = [pref, pref === up ? down : up, ...near].map(y => clamp(y, yMin, ID_YMAX - h));
  let y = cands.find(c => over(c) <= 0);
  if (y === undefined) y = cands.reduce((b, c) => over(c) < over(b) ? c : b);
  return (idPlan[j] = { dx: x - P.x, dy: y - P.y, obs: obs.map(o => ({ i: o.i, above: y + h / 2 < o.y + o.h / 2 })) });
}
function placeIds(t, st, yMin = 290){   // yMin: 세대수 카드 아래부터 (카드와 안 겹치게)
  const vis = [];
  for (let j = 0; j < n4; j++) if (lab4[j] && fadeWin(t, t4[j] - .02, t4[j] + labDur, .14, .22) > .001) vis.push(j);
  const need = new Set(), add = j => { if (need.has(j)) return; need.add(j); for (let i = 0; i < j; i++) if (idAlive(i, t4[j])) add(i); };
  vis.forEach(add);
  const box = [];
  [...need].sort((a, b) => a - b).forEach(j => {
    const pl = idPlanOf(j), { w, h } = idBox(j), P = toScreen(winWorld(list4[j].i), st);
    const x = clamp(P.x + pl.dx, 64, 894 - w);
    let y = P.y + pl.dy;
    pl.obs.forEach(({ i, above }) => {   // 화면이 움직이며 다시 가까워지면 같은 쪽으로 부드럽게 밀어요
      const o = box[i];
      if (!o || o.x >= x + w + ID_GAP || o.x + o.w + ID_GAP <= x) return;
      y = above ? Math.min(y, o.y - ID_GAP - h) : Math.max(y, o.y + o.h + ID_GAP);
    });
    box[j] = { x, y: clamp(y, yMin, ID_YMAX - h), w, h };
  });
  let used = 0;
  vis.forEach(j => {
    if (used >= idEls.length) return;
    const e = idEls[used++], b = box[j];
    if (e.dataset.j !== String(j)) { e.dataset.j = j; e.textContent = '@' + list4[j].id; e.style.fontSize = idBox(j).fs + 'px'; }
    const a = fadeWin(t, t4[j] - .02, t4[j] + labDur, .14, .22), pop = .82 + .18 * easeOut(seg(t, t4[j], t4[j] + .18));
    e.style.transform = 'translate(' + b.x.toFixed(1) + 'px,' + b.y.toFixed(1) + 'px) scale(' + pop.toFixed(3) + ')';
    e.style.opacity = a.toFixed(3); e.style.visibility = 'visible';
  });
  for (let i = used; i < idEls.length; i++) { idEls[i].style.visibility = 'hidden'; idEls[i].style.opacity = '0'; idEls[i].dataset.j = ''; }
}

// 오픈 편 글자: 자막 · 칩 · 예시 댓글(아래에서 올라와 창문으로 날아가 붙어요) · 1호 자리 이름표 · 첫 목표
const hideEl = e => { e.style.visibility = 'hidden'; e.style.opacity = '0'; };
function openText(t, st){
  show(el.cap1, fadeWin(t, .15, 1.45, .22, .14), 30);
  show(el.cap2, fadeWin(t, 1.45, 3, .18, .3), 30);
  show(el.stat, fadeWin(t, O.stat[0], O.stat[1], .25, .3), 16);
  show(el.rule1, fadeWin(t, O.rule1[0], O.rule1[1], .25, .22), 24);
  show(el.rule2, fadeWin(t, O.rule2[0], O.rule2[1], .2, .25), 24);
  show(el.first, fadeWin(t, O.first[0], O.first[1], .3, .3), 24);
  show(el.goal, nextGoal ? fadeWin(t, O.goal[0], O.goal[1], .3, .3) : 0, 16);
  show(el.end, fadeWin(t, O.end + .1, 99, .25, .3), 24);
  // 창문 가까이 갔을 때만 위쪽을 살짝 어둡게 (밝은 벽 위 자막도 또렷하게)
  el.scrim.style.opacity = Math.max(fadeWin(t, 6, exSlot.p0 + .2, .9, .4), smr(seg(t, O.end + .1, O.end + .8))).toFixed(3);
  // 예시 댓글
  const cIn = easeOut(seg(t, O.cmtIn, O.cmtIn + .35)), fly = smr(seg(t, O.cmtFly, exSlot.won));
  if (cIn <= 0 || t >= exSlot.won) hideEl(el.cmt);
  else {
    const cw = el.cmt.offsetWidth, ch = el.cmt.offsetHeight, P = toScreen(exP, st);
    const x = lerp(W / 2, P.x, fly), y = lerp(1215 + (1 - cIn) * 40, P.y, fly) - Math.sin(Math.PI * fly) * 110;   // 살짝 위로 휘어서 날아가요
    const sEnd = Math.max(.1, .74 * Math.abs(Math.cos(st.az)) / pxK(st) / cw);   // 창문 크기까지 작아져요
    const sc = lerp(.92 + .08 * cIn, sEnd, fly);
    el.cmt.style.transform = 'translate(' + (x - cw / 2).toFixed(1) + 'px,' + (y - ch / 2).toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
    el.cmt.style.opacity = (cIn * (1 - smr(seg(fly, .7, 1)))).toFixed(3);
    el.cmt.style.visibility = 'visible';
  }
  // 1호 자리 이름표 (반짝임이 끝난 뒤, 그리고 마지막 장면)
  const late2 = t >= O.end, n0 = late2 ? O.end + .7 : O.no1[0];
  const nA = late2 ? fadeWin(t, n0, 99, .3, .3) : fadeWin(t, O.no1[0], O.no1[1], .2, .3);
  if (nA <= .001) hideEl(el.no1);
  else {
    const P = toScreen(no1P, st), k = pxK(st), w = el.no1.offsetWidth, h = el.no1.offsetHeight;
    const x = clamp(P.x - w / 2, 64, 894 - w), y = clamp(P.y - .28 * cE / k - 18 - h, 290, 1420 - h);
    const pop = .82 + .18 * easeOut(seg(t, n0, n0 + .18));
    el.no1.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + pop.toFixed(3) + ')';
    el.no1.style.opacity = nA.toFixed(3); el.no1.style.visibility = 'visible';
  }
}

/* ================= 한 장면 그리기 ================= */
let curT = 0, winsShown = 0;
function renderAt(tIn){
  const t = clamp(+tIn || 0, 0, DUR);
  curT = t;
  // 동·층 (새 주민이 들어오면 층이 올라가고, 꽉 차면 다음 동이 지어져요)
  let winTotal = 0;   // 지금 보이는 창문 수
  dongs.forEach((D, d) => {
    const vis = dongVisible(d, t);
    D.g.visible = vis;
    if (!vis) return;
    const f = floorsAt(d, t);
    setFloors(D, f, G);
    D.base.scale.y = F0[d] > 0 ? 1 : Math.max(.001, smr(seg(t, GROW0, GROW0 + .3)));
    winTotal += clamp(Math.floor(f + .15), 0, FMAX) * PER;
  });
  winsShown = winTotal;
  const L = layoutAt(t);
  placeGround(ground, L);
  const ndDeco = dongsEnd > dongsStart && t >= GROW1 ? dongsEnd : dongsStart;
  if (deco.builtFor !== ndDeco) deco.build(ndDeco);
  placeClouds(clouds, L, t, Math.PI / 2 - azAt(t));   // 카메라 쪽 방향 (땅 위에서 잰 각도)
  // 다음 목표 자리 · 빈 창문 테두리 (오픈 편은 1호 자리)
  const pm = OPEN ? smr(seg(t, O.goal[0] + .1, O.goal[0] + .7)) * (1 - seg(t, O.end - .2, O.end + .2)) : smr(seg(t, 20.2, 20.8)) * (1 - seg(t, T6 - .2, T6 + .2));
  plotMark.visible = pm > .01 && !!nextGoal; plotMark.scale.set(1, Math.max(.01, pm) * (1 + .25 * Math.sin(t * 6) * pm), 1);
  const eT = OPEN ? O.mark : T6 + .15, ph = OPEN ? t - O.mark : t - T6;
  const ek = smr(seg(t, eT, eT + .3));
  emptyMark.visible = ek > .01;
  emptyMark.scale.setScalar(Math.max(.01, ek) * (1 + .06 * Math.sin(ph * 7)));
  emptyMat.color.copy(GOLD).multiplyScalar(.75 + .25 * Math.sin(ph * 7));

  // 카메라
  const wide = wideState(t), st = OPEN ? camOpen(t, wide) : camAt(t, wide);
  applyCam(st);
  if (!OPEN) hideOccluders(st, wide, t);

  // 방 튀어나오기 (그 창문에서 나와서 화면 가운데로)
  let active = -1;
  slots.forEach((s, k) => { if (t >= s.p0 && t < s.q1) active = k; });
  roomRect = null;
  rooms.forEach((rm, k) => { rm.group.visible = k === active; });
  if (active >= 0) {
    const rm = rooms[active], s = slots[active];
    if (!tagH[active]) measureTags();
    const a = placeRoom(rm, s, st, t, HPX - 530 - (tagH[active] || 320));
    rm.group.visible = true;
    roomLight.position.copy(rm.group.localToWorld(rm.lamp.clone()));
    roomLight.intensity = 2.2 * clamp01(a); roomLight.distance = 7 * rm.group.scale.x;
    const B = basis(st.az), hw = st.H * W / HPX;
    dimPlane.position.copy(st.T).addScaledVector(B.d, 30); dimPlane.quaternion.copy(cam.quaternion);
    dimPlane.scale.set(hw * 2.4, st.H * 2.4, 1); dimMat.opacity = .45 * clamp01(a); dimPlane.visible = true;
  } else { roomLight.intensity = 0; dimPlane.visible = false; }
  if (OPEN) updateOpenWindows(t); else updateWindows(t);
  // 불 켜진 창이 많을수록 번짐을 약하게 (빽빽한 창의 빛이 겹치면 하얗게 뭉개져요), 창문에 가까이 갈수록도 약하게
  const litN = OPEN ? (exLit(t) > .5 ? 1 : 0) : litCount(t);
  bloom.strength = bloomFor(litN, winTotal, Math.pow(clamp(st.H / wide.H, .12, 1), .7));

  // 글자
  if (OPEN) openText(t, st);
  else {
    show(el.cap1, fadeWin(t, .1, 1.3, .22, .14), 30);
    show(el.cap2, fadeWin(t, 1.3, 2.5, .18, .3), 30);
    show(el.stat, fadeWin(t, 2.5, STAT_END, .25, .22), 16);   // 자막이 끝나자마자 이어서, 첫 방이 커지기 전까지
  }
  let tagA = 0, tagK = -1;
  slots.forEach((s, k) => { const a = easeOut(seg(t, s.tagIn, s.tagIn + .25)) * (1 - seg(t, s.q0 - .05, s.q0 + .2)); if (a > tagA) { tagA = a; tagK = k; } });
  if (tagK >= 0) showTag(tagK);
  show(el.tag, tagA, 50);   // 이름표는 방이 다 나오기 0.3초 전에 먼저 올라와요 (카드 아래 1390px + 50 → 올라오는 중에도 아래 25%에 안 걸려요)
  if (OPEN) { renderer.info.reset(); composer.render(); return t; }
  const cA = n4 ? fadeWin(t, T4 + .1, T5 - .05, .3, .3) : 0;
  show(el.count, cA, 16);
  if (cA > 0) el.countNum.textContent = litCount(t).toLocaleString('ko-KR');
  placeIds(t, st, idTop(t));
  const gA = fadeWin(t, T5 + .1, T6 - .1, .3, .3);
  show(el.goal, gA, 16);
  if (gA > 0) {
    const target = nextGoal ? nextGoal.at : Math.max(N, 1);
    const frac = nextGoal ? (N - prevAt) / (target - prevAt) : 1;
    const k = smr(seg(t, T5 + .4, T5 + 1.8));
    el.goalFill.style.width = (Math.max(.02, clamp01(frac)) * k * 100).toFixed(2) + '%';
    el.goalNum.textContent = Math.round(lerp(prevAt, N, k)).toLocaleString('ko-KR') + ' / ' + target.toLocaleString('ko-KR') + '세대';
  }
  show(el.empty, fadeWin(t, T6 + .15, T6 + 1.15, .22, .15), 24);
  show(el.end, fadeWin(t, T6 + 1.15, 99, .2, .3), 24);

  renderer.info.reset();
  composer.render();
  return t;
}

/* ================= 화면 크기 · 후처리 ================= */
const { composer, bloom } = createComposer(renderer, scene, cam, W, HPX);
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
  const t = from + (now - t0) / 1000;
  renderAt(t);
  if (t >= DUR) { playing = false; return; }
  requestAnimationFrame(loop);
}
function play(){
  if (playing) return;
  from = curT >= DUR ? 0 : curT;   // 끝난 뒤 다시 누르면 처음부터
  playing = true; el.hint.style.display = 'none';
  t0 = performance.now(); requestAnimationFrame(loop);
}
stage.addEventListener('pointerdown', play);
window.addEventListener('keydown', e => { if (e.code === 'Space' || e.key === 'Enter') play(); });
window.addEventListener('resize', () => { fit(); renderAt(curT); });

window.renderAt = renderAt;
// 구간표 (나레이션 대본·확인용 — 장면에는 영향 없어요). 사람은 아이디 대신 호수·직업·취미로
const sections = OPEN ? [
  { from: 0, to: 3, what: '불 꺼진 1동 · "이 아파트, 아직 아무도 안 살아요"' },
  { from: 3, to: 6, what: '"' + dayNo + '일차 · 입주민 0명" 칩, 천천히 회전' },
  { from: 6, to: 16, what: '규칙 설명: 예시 댓글 "' + EX.job + ' / ' + EX.hobby + '"이 날아와 붙고 ' + unitName(EX.i) + ' 불이 켜지며 예시 방 공개' },
  { from: 16, to: 21, what: '다시 전경 · 1호~10호 창문이 한 칸씩 반짝 · "선착순 1호 입주자는 다음 화 첫 장면 주인공"' },
  { from: 21, to: O.end, what: nextGoal ? '첫 목표: ' + nextGoal.at + '세대 ' + nextGoal.name + ' (0/' + nextGoal.at + ')' : '전경' },
  { from: O.end, to: DUR, what: '1호 자리 확대 · "댓글에 직업 + 취미, 다음 화에 당신 방 공개"' }
] : [
  { from: 0, to: 2.5, what: '창문이 탁탁탁 켜짐 · "불 켜진 창문은 전부 댓글 단 사람 집이에요"' },
  { from: 2.5, to: T3, what: '"' + N + '세대 입주 · ' + dayNo + '일차" 칩, 천천히 회전' },
  ...slots.map(s => ({ from: s.s0, to: s.s0 + SLOT, what: '방 공개', unit: unitName(s.r.i), job: s.r.job || '', hobby: s.r.hobby || '' })),
  { from: T4, to: T5, what: flash4 ? '오늘 새 주민 창문 한 번 더 반짝 (' + n4 + '집)' : '새 주민 창문이 하나씩 켜지며 세대수가 올라감 (' + n4 + '집)' },
  { from: T5, to: T6, what: nextGoal ? '다음 목표: ' + nextGoal.at + '세대 ' + nextGoal.name + ' (' + N + '/' + nextGoal.at + ')' : '전경' },
  { from: T6, to: DUR, what: '빈 집 ' + unitName(emptyIdx) + ' 확대 · "이 집, 아직 비어 있어요" → "댓글에 직업+취미 남기면 다음 화에 당신 방 공개"' }
];
window.REEL = { duration: DUR, demo: DEMO_ON ? DEMO : 0, open: OPEN, residents: N, newToday: newOnes.length, highlights: highlights.map(r => r.id), dongs: { start: dongsStart, end: dongsEnd }, sections,
  floors: { start: F0.slice(), end: F1.slice() }, day: dayNo, nextGoal, emptyUnit: unitName(emptyIdx),
  timeline: { slots: slots.map(s => ({ id: s.r.id, unit: unitName(s.r.i), roomFull: s.p1, tagIn: s.tagIn })), newWindows: list4.map((r, j) => ({ id: r.id, t: +t4[j].toFixed(2), label: lab4[j] })), flash: flash4 },
  roomRect: () => roomRect && { ...roomRect },
  info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, t: curT, playing, lit: litCount(curT), windows: winsShown }) };

(async () => {
  try { await Promise.all(['500', '700', '800', '900'].map(w => document.fonts.load(w + ' 60px Pretendard', '랜선아파트세대'))); } catch (e) {}
  fit();
  // 폰트가 늦게 오면 옆벽 글씨·자막을 다시 그려요
  dongs.forEach((D, d) => { D.label.material.map.dispose(); D.label.material.map = dongTexture((d + 1) + '동'); });
  setCaptions();
  measureTags();
  idSize.length = 0; idPlan.length = 0;
  renderAt(Number.isFinite(tParam) ? tParam : 0);
  if (Number.isFinite(tParam)) el.hint.style.display = 'none';
  document.body.classList.add('ready');
  window.REEL.ready = true;
})();
