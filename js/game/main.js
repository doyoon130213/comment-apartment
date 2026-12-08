/* 🎮 랜선아파트 게임 (index.html · 예전 주소 game.html은 여기로 넘어와요) — 단지 둘러보기 · 내 집 찾기 · 방 보기 · 공유 링크 · 단지 장소
   미니게임 = 단지 미션 3단계: 1단계 택배 배달(경비실) → 2단계 분리수거(분리수거장) → 3단계 길고양이 찾기(공원 · 단지 전체)
   목표를 넘기면 다음 단계가 열리고, 3단계까지 깨면 "✈️ 친구에게 보내기" (js/game/stages.js)
   단지·방은 릴스(reel.html)와 같은 코드(js/world, js/reel-props.js)로 지어요 → 영상에서 본 그 아파트 그대로.
   게임 땅은 릴스 섬 앞·오른쪽에 띠를 붙여서 관리사무소·경비실·분리수거장·공원·목표 시설을 지어요 (js/game/places.js).
   GitHub Pages 정적 파일로 돌아가요 (결제 없음, 게임 기록은 이 휴대폰에만).
   config.supabase(무료 Supabase)를 넣으면 ✋ 내 방 인증 · 🎨 내 방 꾸미기 · 💬 동네 수다 · 🛠️ 관리자(?admin)가 켜져요 (js/game/net.js · social.js)
   비어 있으면 그 버튼들은 숨고 지금 게임 그대로예요. ?mock → 서버 없이 그 화면들 미리 보기
   · ?id=아이디 → 그 사람 방으로 바로 (공유 링크)   · ?demo=150 → 가짜 주민 150명 (실제 명단은 그대로)
   · ?play=recycle&vs=120 → 친구 도전장 (그 게임 시작 카드 + 친구 기록) */
import * as THREE from 'three';
import { makeGrid, pickResidents, dayMs, skyTexture, addLights, createRenderer, createComposer, bloomFor, dongTexture, basis, PL, FH, BD } from '../world/index.js';
import { buildComplex } from './complex.js';
import { buildPlaces, goalLine } from './places.js';
import { createRig, AZ0 } from './camera.js';
import { createMinimap } from './minimap.js';
import { createStage } from './interior.js';
import { buildRoomSet, fillTag, fitTag } from './myroom.js';
import { buildHouseSet, toHouse } from './house.js';
import { createCoins } from './coins.js';
import { createWalk } from './walk.js';
import { createStreet } from './street.js';
import { createEcon, pickSpots } from './econ.js';
import { coinSlot } from '../econ-rules.js';
import { buildShopSet } from './shop.js';
import { guardPass, gradePass, makeEnv } from './post.js';
import { goalKind } from '../world/facility.js';
import { createRunner } from './minigame.js';
import { sfx } from './sfx.js';
import { createParcel } from './parcel.js';
import { createRecycle } from './recycle.js';
import { createCats } from './cats.js';
import { STAGES, stageOf, stages } from './stages.js';
import { $, esc, clamp, toast, showSheet, closeSheet, sheetOpen, shareLink, store } from './ui.js';
import { createNet } from './net.js';
import { createSocial, confetti } from './social.js';
import { createCloudSave } from './save.js';
import { createAccount } from './account.js';
import { createOnline } from './online.js';
import { OWNER_ID, OFFICE_TITLE, OFFICE_ROOM, ownerResident, addOffice } from './office.js';
import { buildBuildingSet } from './lobby.js';
import { DOOR, doorCodeOk, DOOR_MSG } from '../door-rules.js';

// 새로 올린 게임이 있으면 한 번 새로고침해요 (휴대폰·인스타 앱 브라우저가 예전 index.html을 10분쯤 들고 있어서)
//   index.html 속 main.js?v=… (npm run stamp) 가 지금 도는 것과 다르면 ?_v=새표 로 다시 열고, 열린 뒤엔 주소에서 _v를 지워요
(function freshness(){
  try {
    const u = new URL(location.href);
    if (u.searchParams.has('_v')) { u.searchParams.delete('_v'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
    const mine = new URL(import.meta.url).searchParams.get('v');
    if (!mine || location.protocol === 'file:') return;
    const check = () => fetch(new URL('index.html', location.href).href + '?fresh=' + Date.now(), { cache: 'no-store' }).then(r => (r.ok ? r.text() : '')).then(t => {
      const m = t.match(/js\/game\/main\.js\?v=([0-9a-f]+)/), k = 'lanseon-fresh-' + (m && m[1]);
      if (!m || m[1] === mine) return;
      try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (e) { return; }
      const go = new URL(location.href); go.searchParams.set('_v', m[1]); location.replace(go.href);
    }).catch(() => {});
    setTimeout(check, 1500);   // 들어올 때 한 번만 (게임 중에 갑자기 새로고침하지 않게)
  } catch (e) { /* */ }
})();

const CFG = Object.assign({ name: '랜선아파트', startDate: '', instagram: '', milestones: [], gamtuDate: '', reel: {} }, window.APT_CONFIG || {});
const core = window.AptCore;
const qs = new URLSearchParams(location.search);
const { residents, demoOn, demo } = pickResidents(qs, core, CFG);
const N = residents.length;
const G = makeGrid(CFG);
const idNorm = core ? core.idNorm : s => String(s || '').toLowerCase().trim().replace(/^@+/, '').replace(/\s+/g, '');
const byKey = new Map(residents.map(r => [r.key, r]));
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
const deg = Math.PI / 180;
const nowS = () => performance.now() / 1000;
window.GAME = { started: true, ready: false };

// ○일차 = 오늘 - 시작일(config.startDate) + 1
const startMs = dayMs(CFG.startDate);
const today = new Date(), todayMs = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
const dayNo = Number.isFinite(startMs) ? Math.max(1, Math.round((todayMs - startMs) / 864e5) + 1) : 1;
const dayIn = r => { const d = dayMs(r.date); return Number.isFinite(d) && Number.isFinite(startMs) ? Math.max(1, Math.round((d - startMs) / 864e5) + 1) : 0; };

$('topName').textContent = CFG.name; $('homeName').textContent = CFG.name;
$('topDay').textContent = dayNo.toLocaleString('ko-KR') + '일차'; $('topPop').textContent = N.toLocaleString('ko-KR') + '명';
document.title = CFG.name + ' — 단지 둘러보기';

const canvas = $('gl');
let renderer = null;
try { renderer = createRenderer(canvas); } catch (e) { renderer = null; }
if (!renderer) $('loadMsg').innerHTML = '이 기기에서는 3D 단지를 볼 수 없어요<br><small>다른 브라우저로 열어 주세요</small>';
else {
  boot().catch(e => { console.error(e); $('loadMsg').innerHTML = '단지를 짓다가 문제가 생겼어요<br><small>새로고침해 주세요</small>'; });
}

// 불러오기 화면: 단계 글자 + 막대 (그 사이에 화면이 한 번 그려지게 기다려요)
function nextFrame(){ return new Promise(r => requestAnimationFrame(() => r())); }
async function loadStep(msg, k){
  $('loadMsg').textContent = msg;
  const bar = $('lprog'); if (bar) bar.style.width = Math.round(k * 100) + '%';
  await nextFrame(); await nextFrame();
}

async function boot(){
  await loadStep('단지 짓는 중…', .12);
  renderer.info.autoReset = false;
  const scene = new THREE.Scene();
  addLights(scene);
  const complex = buildComplex(scene, G, residents, core, { belt: 2.8, plots: G.plotsUsed(CFG.milestones, residents.length) });
  await loadStep('관리사무소 · 편의점 짓는 중…', .3);
  const places = buildPlaces(scene, complex, CFG, core);
  places.mountLabels($('plabels'));
  // 🚪 동 현관 이름표 (단지 화면 · 누르면 그 동 1층 현관으로) — 2026-12-08 사용자 요청 '아파트에 안 들어가져'
  const dongDoors = Array.from({ length: complex.ND }, (_, d) => {
    const b = complex.dongBox(d), el = document.createElement('button');
    el.className = 'plabel off bdoor'; el.dataset.bdong = d; el.setAttribute('aria-label', (d + 1) + '동 현관 들어가기');
    el.innerHTML = '<i>🚪</i><span>' + (d + 1) + '동 <b>들어가기</b></span>';
    $('plabels').appendChild(el);
    return { el, a: new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y + .32, b.max.z + .05), lv: -1 };
  });
  const rig = createRig(canvas);
  const { L } = complex;
  rig.setBounds({ x0: L.x - L.S / 2, x1: L.x + L.S / 2, z0: L.z - L.S / 2, z1: L.z + L.S / 2 });

  /* ---------- 화면 크기 · 화질 ---------- */
  let W = Math.max(1, window.innerWidth), H = Math.max(1, window.innerHeight);
  const slow = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3;
  let prMax = slow ? 1.5 : 2;   // 픽셀 비율 최대 2 (느린 기기는 1.5)
  const canHalf = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const { composer, bloom } = createComposer(renderer, scene, rig.cam, W, H, canHalf ? THREE.HalfFloatType : THREE.UnsignedByteType);
  bloom.enabled = canHalf;   // 창문 빛 번짐 (못 쓰는 기기는 끄고 그려요)
  const rp = composer.passes[0];   // 단지 ↔ 실내 (방·편의점) 장면을 바꿔 그려요
  const stage = createStage({ renderer, canvas, labels: $('ihs') });
  const walk = createWalk({ stage, el: $('joy') });   // 🕹️ 집 안 걷기 (집 무대에서 👀 방 안으로)
  const street = createStreet({ canvas, complex, places, G, L, scene });   // 🚶 단지 걷기 (땅 위 내 눈높이)
  // 실내 전용 화면 다듬기: 잘못된 픽셀 지우기(번짐 전) → 비네트·색감(번짐 뒤)
  const guard = guardPass(), grade = gradePass();
  composer.insertPass(guard, 1); composer.insertPass(grade, 3);
  guard.enabled = grade.enabled = false;
  try { stage.scene.environment = makeEnv(renderer); stage.scene.environmentIntensity = .32; } catch (e) { /* 반사광 없이 */ }
  let wideH = 10, skyTex = null, skyAsp = 0, needs = true, mapDirty = true;
  const insets = () => { const t = (mode === 'game' ? $('gBanner') : $('top')).getBoundingClientRect(); return { top: t.height ? t.bottom : 56, bottom: $('menu').getBoundingClientRect().top }; };

  function setSky(){
    const asp = W / H;
    if (skyTex && Math.abs(asp - skyAsp) < .02) return;
    if (skyTex) skyTex.dispose();
    skyAsp = asp; skyTex = skyTexture(core, Math.round(clamp(480 * asp, 120, 1400)), 480);   // 화면 비율 그대로 (늘어나 보이지 않게)
    scene.background = skyTex;
  }
  function resize(){
    W = Math.max(1, window.innerWidth); H = Math.max(1, window.innerHeight);
    const pr = Math.min(window.devicePixelRatio || 1, prMax);
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    composer.setPixelRatio(pr); composer.setSize(W, H);
    rig.resize(W, H);
    setSky();
    const ws = wideState(AZ0);
    wideH = ws.H; rig.setScale(ws.H, ws.H * 1.7);   // 전경보다 1.7배까지 멀리, 창문이 손가락보다 클 때까지 가까이
    minimap.resize(); mapDirty = true;
    stage.resize(W, H); street.resize(W, H);
    if (mode === 'room') stage.setArea(roomArea(), true); else if (mode === 'inside') stage.setArea(insideArea(), true);
    if (mode === 'home') startPano(rig.state().az);   // 돌던 방향 그대로 이어서
    if (mode === 'game') runner.layout();
    needs = true;
  }

  /* ---------- 시점 ---------- */
  const maxTop = () => Math.max(...complex.F.map(f => PL + f * FH + 1.0));
  function islandPoints(){
    const hs = L.S / 2, pts = [];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => pts.push(new THREE.Vector3(L.x + a * hs, 0, L.z + b * hs)));
    for (let d = 0; d < complex.ND; d++) {
      const p = G.dongPos(d), top = PL + complex.F[d] * FH + 1.0;
      for (const dx of [-G.BW / 2, G.BW / 2]) for (const dz of [-BD / 2, BD / 2]) for (const y of [0, top]) pts.push(new THREE.Vector3(p.x + dx, y, p.z + dz));
    }
    return pts;
  }
  // 전경: 섬과 건물이 위 띠와 아래 메뉴 사이에 꽉 차게 (릴스 전경처럼 섬 양쪽 모서리는 살짝 잘려도 돼요)
  function wideState(az = AZ0){
    const ins = insets();
    return rig.fit(islandPoints(), az, { x0: -.02 * W, x1: 1.02 * W, y0: ins.top + 14, y1: ins.bottom - 18 }, 1, 0);
  }
  // 첫 화면: 어느 방향으로 돌아도 섬이 제목과 버튼 사이에 들어오게
  function panoParams(){
    const tb = document.querySelector('.htitle').getBoundingClientRect(), bb = document.querySelector('.hbtns').getBoundingClientRect();
    const y0 = tb.bottom + 8, y1 = Math.max(y0 + 80, bb.top - 8), x0 = 6, x1 = W - 6;
    const pts = islandPoints(), C = new THREE.Vector3(L.x, maxTop() * .3, L.z), v = new THREE.Vector3();
    let k = 0;
    for (let s = 0; s < 24; s++) {
      const B = basis(s / 24 * Math.PI * 2); let mx = 0, my = 0;
      pts.forEach(p => { v.copy(p).sub(C); mx = Math.max(mx, Math.abs(v.dot(B.r))); my = Math.max(my, Math.abs(v.dot(B.u))); });
      k = Math.max(k, mx / ((x1 - x0) / 2), my / ((y1 - y0) / 2));
    }
    return { C, H: k * H / 2, px: W / 2, py: (y0 + y1) / 2 };
  }
  function startPano(az = AZ0){ const p = panoParams(); rig.startPano(p.C, p.H, p.px, p.py, az); }
  // 창문 앞 (방이 그 창문에서 나와요). 창문이 안 보이는 뒤쪽에서 보고 있었으면 앞으로 돌아와요
  function windowState(i){
    const P = G.winWorld(i), ins = insets();
    let az = rig.state().az;
    if (Math.abs(wrapPi(az)) > 70 * deg) az = AZ0;
    return rig.focus(P, W / 2, ins.top + (ins.bottom - ins.top) * .38, 3.2, az);
  }
  // 동 하나가 화면에 꽉 차게 (멀리서 건물을 눌렀을 때)
  function dongState(d){
    const p = G.dongPos(d), top = PL + complex.F[d] * FH + 1.0, pts = [];
    for (const dx of [-G.BW / 2 - .2, G.BW / 2 + .7]) for (const dz of [-BD / 2 - .2, BD / 2 + .3]) for (const y of [0, top]) pts.push(new THREE.Vector3(p.x + dx, y, p.z + dz));
    const ins = insets();
    let az = rig.state().az;
    if (Math.abs(wrapPi(az)) > 70 * deg) az = AZ0;
    const st = rig.fit(pts, az, { x0: 20, x1: W - 20, y0: ins.top + 24, y1: ins.bottom - 136 }, 1, PL + complex.F[d] * FH * .5);
    st.H = Math.max(st.H, 1.6);
    return st;
  }
  // 방이 들어갈 화면 칸: 위 버튼 줄 아래 ~ 이름표 카드 위 (방 안으로 들어가면 카드가 숨어서 아래 메뉴 위까지 · 꾸미는 중엔 꾸미기 창 위까지)
  const roomArea = () => document.body.classList.contains('decor') ? { top: $('dTop').getBoundingClientRect().bottom + 6, bottom: $('decor').getBoundingClientRect().top - 6 }
    : { top: $('iTop').getBoundingClientRect().bottom + 6, bottom: (document.body.classList.contains('look') ? $('menu') : $('rmHint')).getBoundingClientRect().top - 6 };
  // 장소 앞. sheetH = 아래에서 올라올 창 높이(px) → 그 위쪽 빈자리에 장소가 보이게. 앞면이 안 보이는 방향이면 처음 방향으로
  function placeState(p, sheetH = 0){
    const ins = insets();
    let az = rig.state().az;
    if (Math.cos(az - p.face) < .35) az = AZ0;
    const y0 = ins.top + 18, side = (W - 520) / 2;   // 창 폭은 최대 520px (index.html .sheet)
    const R = sheetH && side >= 220 ? { x0: 16, x1: side - 16, y0, y1: ins.bottom - 40 }   // 넓은 화면(PC): 창 왼쪽 빈자리에
      : { x0: W * .16, x1: W * .84, y0, y1: sheetH ? Math.max(y0 + 120, H - sheetH - 14) : ins.bottom - 40 };   // 휴대폰: 창 위쪽에
    const st = rig.fit(p.pts, az, R, 1, 0);
    st.H = clamp(st.H, sheetH ? 1.8 : 2.6, Math.max(2.6, wideH));
    return st;
  }
  // 창 높이 미리 재기 (아직 안 보이는 창에 내용만 넣어 봐요)
  function sheetHeight(html){ const el = $('sheet'); el.querySelector('.body').innerHTML = html; return el.offsetHeight; }

  /* ---------- 미니맵 ---------- */
  const freeGame = () => mode === 'game' && runner.game() && runner.game().free;   // 둘러보기처럼 손가락으로 움직이는 게임 (길고양이 찾기)
  const minimap = createMinimap($('minimap'), complex, rig, AZ0, () => { const ins = insets(); return { x0: 0, x1: W, y0: ins.top, y1: ins.bottom }; }, (x, z) => {
    if (mode !== 'explore' && !(freeGame() && runner.playing())) return;
    const st = rig.state(), ins = insets();
    rig.flyTo(rig.focus(new THREE.Vector3(x, 0, z), W / 2, (ins.top + ins.bottom) / 2, st.H, st.az));
  }, places.list, () => freeGame() ? runner.game().overlay : null);

  /* ---------- 미니게임 ---------- */
  const runner = createRunner({
    name: CFG.name,
    leave(g, opts){
      setMode('explore');
      if (opts && opts.stay) return;
      const p = places.byId((stageOf(g.id) || {}).place || 'guard');
      rig.flyTo(p ? placeState(p) : wideState(AZ0), .9);
    },
    onResult(){ homeLabel(); },
    // 🪙 미니게임 코인 (계정 로그인 · 003_coins.sql 이 있을 때만 · 없으면 아무것도 안 보여요)
    coinStart: g => { if (coins) coins.start(g); },
    coinSlot: (g, sc) => (coins ? coins.resultSlot(g, sc) : ''),
    coinFinish: (g, sc) => (coins ? coins.finish(g, sc) : null),
    coinHTML: (g, r) => (coins ? coins.resultHTML(g, r) : '')
  });
  const games = {
    parcel: createParcel({ complex, rig, G, residents }),
    recycle: createRecycle({ rig, places, playing: () => runner.state() === 'play', ctx: () => runner.ctx }),
    // 길고양이 찾기: 시작과 힌트는 처음 방향(AZ0)에서 봐요 → 고양이 자리는 그 방향에서 건물에 안 가리게 골라 뒀어요
    cats: createCats({ scene, complex, places, rig, G, core, wide: () => wideState(AZ0), setCam: m => rig.setMode(m), mapDirty: () => { mapDirty = true; },
      focus: (P, H) => { const ins = insets(); return rig.focus(P, W / 2, (ins.top + ins.bottom) / 2, H, AZ0); } })
  };
  function startGame(id){
    const g = games[id]; if (!g) return;
    if (!stages.unlocked(id)) { openPlace(places.byId(stageOf(id).place)); return; }
    closeSheet(true);
    if (stage.on || mode === 'toRoom' || mode === 'move') exitInteriorNow();
    setMode('game');
    runner.start(g);
  }

  /* ---------- 모드: home(첫 화면) · explore(둘러보기) · toRoom(창문으로 가는 중) · room(방 보기) · game(미니게임) ---------- */
  let roomList = [], peopleSet = null, bldList = [];   // 지금 방에 놀러 온 사람 (online.js → 집 무대)
  let myAva = null;   // 내 캐릭터 (계정 로그인 · 집 안 3인칭 걷기)
  let mode = 'loading', roomPrev = null, roomR = null, hinted = false, social = null, cloud = null, account = null, online = null, coins = null, econ = null;
  // 실내 위 줄의 🔈 (게임의 소리 버튼과 같은 소리 설정)
  function sndIcon(){ const b = $('sndBtn'); if (!b) return; b.textContent = sfx.on ? '🔊' : '🔈'; b.setAttribute('aria-label', sfx.on ? '소리 끄기' : '소리 켜기'); }
  function setMode(m){
    mode = m;
    document.body.dataset.mode = m;
    document.body.classList.toggle('bld', m === 'inside' && !!insidePlace && insidePlace.kind === 'bld');   // 🏢 동 안 (현관·복도)
    if (m === 'room' || m === 'inside') sndIcon();
    rig.setMode(m === 'explore' ? 'free' : m === 'home' ? 'pano' : 'locked');
    document.querySelectorAll('#menu button').forEach(b => b.classList.toggle('on', ((m === 'explore' || m === 'inside' || m === 'street') && b.dataset.tab === 'explore') || ((m === 'room' || m === 'toRoom') && b.dataset.tab === 'find') || (m === 'game' && b.dataset.tab === 'games')));
    mapDirty = true; needs = true;
  }
  function goHome(){ setMode('home'); startPano(); }
  function goExplore(){
    if (mode === 'street') { leaveStreet(); return; }
    if (mode === 'room' || mode === 'toRoom') { leaveRoom(); return; }
    if (mode === 'inside') { leaveInside(); return; }
    if (mode === 'explore' || mode === 'move') return;
    setMode('explore');
    rig.flyTo(wideState(AZ0), 1.0);
    showHint();
  }
  function showHint(){
    if (hinted) return;
    hinted = true;
    const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    toast(touch ? '끌어서 이동 · 두 손가락으로 확대·회전' + (N ? '\n불 켜진 창문을 눌러 보세요' : '') : '드래그 이동 · 휠 확대 · 오른쪽 드래그 회전' + (N ? '\n불 켜진 창문을 눌러 보세요' : ''), 4200);
  }

  /* ---------- 방 보기 ---------- */
  const neighbor = (i, dir) => { const j = i + dir; return j < 0 || j >= N || G.dongOf(j) !== G.dongOf(i) || G.floorOf(j) !== G.floorOf(i) ? null : residents[j]; };
  const roomInfo = r => ({ unit: G.unitName(r.i), first: r.i === 0, day: dayIn(r), prev: neighbor(r.i, -1), next: neighbor(r.i, 1), verified: !!(social && social.tagInfo(r).verified) });
  const roomOpt = (r, custom = null) => ({ core, unit: r.model ? '🧪 모델하우스' : G.unitName(r.i), dayNo, first: r.i === 0 && !r.model, custom, me: () => myAva, onPerson: p => { if (online && p && p.k) online.openProfile(p.k); } });
  // 🧪 모델하우스 (✅ 인증 전 계정 · 이 휴대폰에만 저장 · 단지 창문과는 상관없어요)
  const MODEL_R = { key: '__model', id: '모델하우스', i: -1, model: true, jobList: [], hobList: [], jobL: '', hobL: '' };
  // 꾸민 방이 v2(집 꾸미기 · 1~5단계)면 집 무대 (js/game/house.js) · 아니면 예전 방 그대로 (릴스와 같은 방)
  const makeRoomSet = (r, o) => (o.custom && o.custom.v === 2 ? buildHouseSet(r, o) : buildRoomSet(r, o));
  // 화면 덮개 (창문 속으로 쏙 들어갈 때 따뜻한 빛 · 나올 때 남색 · 가게 문은 밝은 빛)
  const fadeEl = $('fade');
  function fade(to, dur, kind){
    return new Promise(res => {
      if (kind) fadeEl.dataset.k = kind;
      fadeEl.style.transition = 'opacity ' + dur + 's ease';
      void fadeEl.offsetWidth;
      fadeEl.style.opacity = String(to);
      setTimeout(res, dur * 1000 + 30);
    });
  }
  let officeSet = null;   // 🔑 관리사무소장실 (아래 makeOfficeSet)
  const touchUI = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  function setLook(on){
    document.body.classList.toggle('look', !!on);
    const walkable = !!(on && stage.set && stage.set.walk);   // 집 무대(v2)면 걸어 다녀요
    document.body.classList.toggle('walk', walkable);
    if (!walkable) walk.reset();
    $('lookHint').textContent = walkable ? (touchUI ? '🕹️ 동그라미를 밀어서 걷기 · 화면을 끌어서 고개 돌리기' : '🕹️ W A S D 로 걷기 · 끌어서 고개 돌리기') : '끌어서 고개 돌리기 · 두 손가락으로 확대';
    const shop = mode === 'inside';
    const shopLike = shop && !(stage.set && stage.set === officeSet);   // 관리사무소장실은 방처럼
    $('lookBtn').innerHTML = on ? (shopLike ? '🔭 한눈에' : '↩ 밖에서 보기') : (shopLike ? '👀 가게 안' : '👀 방 안으로');
  }
  // 실내(방·편의점)를 애니메이션 없이 바로 닫아요 (게임·다른 장소로 바로 갈 때)
  function exitInteriorNow(){
    if (social) social.leaveRoom();
    if (stage.set && (stage.set === shopSet || stage.set === officeSet)) stage.detach(); else stage.hide();
    roomR = null; insidePlace = null; roomPrev = null; streetBack = null; doorBack = null; bld = null; setURL(null); setLook(false); if (econ) econ.leaveRoom();
    fadeEl.style.transition = 'none'; fadeEl.style.opacity = '0';
    if (mode !== 'explore') { setMode('explore'); rig.apply(wideState(AZ0)); }
  }
  // 방 무대 올리기 (fade로 덮인 동안 만들어요 → 끊김이 안 보여요) · custom = 주인이 꾸민 방 (없으면 댓글로 지어 준 원래 방)
  async function mountRoom(r, intro, custom = null){
    if (social) social.leaveRoom();
    roomR = r;
    setMode('room');
    setLook(false);   // 방 모드가 된 뒤에 (가게·동 안에서 바로 와도 '👀 방 안으로'로)
    fillTag(r, roomInfo(r));
    lockBtn(r);
    if (social) social.refreshRoom();
    if (econ) econ.enterRoom(r, !!(social && social.me && social.me().handle === r.key));   // 👍 좋아요 · 👀 구경 코인
    if (stage.set && (stage.set === shopSet || stage.set === officeSet)) stage.detach();
    stage.show(makeRoomSet(r, roomOpt(r, custom)), roomArea(), nowS(), { intro });
    if (!r.model) setURL(r.id);
    await nextFrame(); await nextFrame();
    stage.kick(nowS());
  }
  // after = 방이 다 올라간 뒤 할 일 (인증 → 🎨 내 방 꾸미러 가기)
  async function openResident(r, after){
    closeSheet();
    const customP = social ? social.customFor(r) : Promise.resolve(null);   // 창문으로 날아가는 동안 꾸민 방을 받아 둬요
    if (stage.on && (mode === 'room' || mode === 'inside')) {   // 방(가게) 안에서 옆집·다른 집으로: 살짝 덮었다가 바로
      if (mode === 'inside') { roomPrev = insidePlace && insidePlace.pts ? placeState(insidePlace) : wideState(AZ0); if (bld) { bld = null; doorBack = null; document.body.classList.remove('bld'); } }   // 🏢 동 안에서 다른 집으로 (검색·내 집)
      await fade(1, .2, 'warm');
      await mountRoom(r, false, await customP);
      fade(0, .38);
      if (after) after();
      return;
    }
    if (mode === 'street') {   // 걷다가 창문으로: 창문 빛으로 덮었다가 바로 방
      await fade(1, .32, 'warm');
      street.exit(); walk.setTarget(stage); document.body.classList.remove('walk');
      roomPrev = wideState(AZ0);
      const c = await customP;
      await mountRoom(r, true, c);
      fade(0, .55);
      if (after) setTimeout(after, 900);
      return;
    }
    streetBack = null;
    if (mode !== 'toRoom') roomPrev = mode === 'explore' && !rig.flying() ? rig.state() : wideState(AZ0);   // 방을 닫으면 돌아올 시점
    setMode('toRoom');
    complex.flash(r.i);
    let ok = await rig.flyTo(windowState(r.i), .8);
    if (!ok || mode !== 'toRoom') return;
    // 창문 속으로 쏙 (화면이 따뜻한 창문 빛으로 덮여요)
    fade(1, .36, 'warm');
    const ins = insets();
    ok = await rig.flyTo(rig.focus(G.winWorld(r.i), W / 2, ins.top + (ins.bottom - ins.top) * .38, .3, rig.state().az), .38);
    if (!ok || mode !== 'toRoom') { fade(0, .2); return; }
    const custom = await customP;
    if (mode !== 'toRoom') { fade(0, .2); return; }
    await mountRoom(r, true, custom);
    fade(0, .6);
    if (after) setTimeout(after, 900);
  }
  async function leaveRoom(){
    if (mode === 'toRoom') { setMode('explore'); fade(0, .2); rig.flyTo(roomPrev || wideState(AZ0)); roomPrev = null; return; }
    if (mode !== 'room') return;
    if (social) social.leaveRoom();
    const r = roomR;
    setMode('move');
    await fade(1, .24, 'navy');
    stage.hide(); roomR = null; setLook(false); if (econ) econ.leaveRoom();
    if (doorBack) {   // 현관문으로 들어온 집 → 그 복도 문 앞으로
      const db = doorBack; doorBack = null; streetBack = null;
      showBuilding(db.d, db.floor, 'unit:' + db.u); setURL(null);
      await nextFrame(); await nextFrame(); stage.kick(nowS()); fade(0, .45); return;
    }
    if (streetBack) {   // 걷다가 들어온 방 → 그 길로 돌아가요
      const ps = streetBack; streetBack = null;
      street.enter(ps, nowS()); setMode('street'); document.body.classList.add('walk'); walk.setTarget(street); nearPlace = undefined;
      setURL(null); await nextFrame(); fade(0, .45); return;
    }
    setMode('explore');
    const ins = insets(), back = roomPrev || wideState(AZ0);
    if (r && !r.model) rig.apply(rig.focus(G.winWorld(r.i), W / 2, ins.top + (ins.bottom - ins.top) * .38, .3, back.az));
    rig.flyTo(back, 1.1);
    roomPrev = null;
    setURL(null);
    await nextFrame();
    fade(0, .5);
  }
  /* ---------- 🚶 단지 걷기 (1인칭) ---------- */
  let streetBack = null;   // 걷다가 창문으로 들어간 방에서 나오면 그 자리로
  function myDong(){ const h = social && social.me && social.me().handle, r = h ? byKey.get(h) : null; return r ? { d: G.dongOf(r.i), i: r.i } : null; }
  async function enterStreet(pose){
    if (mode === 'game' || mode === 'street') return;
    closeSheet(true);
    if (stage.on || mode === 'toRoom' || mode === 'inside') exitInteriorNow();
    await fade(1, .3, 'pale');
    if (!pose) {   // 지금 보던 곳에서 가까운 동 앞 (내 집이 있으면 우리 동 앞)
      const me = myDong(), T = rig.controls.target;
      if (me) pose = street.frontOf(me.d, me.i);
      else { let best = 0, bd = 1e9; for (let d = 0; d < complex.ND; d++) { const p = G.dongPos(d), dd = Math.hypot(p.x - T.x, p.z - T.z); if (dd < bd) { bd = dd; best = d; } } pose = street.frontOf(best); }
    }
    street.enter(pose, nowS());
    setMode('street');
    document.body.classList.add('walk');
    walk.setTarget(street);
    $('stHint').textContent = touchUI ? '🕹️ 동그라미로 걷기 · 끌어서 둘러보기 · 창문을 눌러 보세요' : '🕹️ W A S D 로 걷기 · 끌어서 둘러보기 · 창문을 눌러 보세요';
    nearPlace = undefined;
    await nextFrame();
    fade(0, .5);
  }
  async function leaveStreet(toWide = false){
    if (mode !== 'street') return;
    const ps = street.pose();
    setMode('move');
    await fade(1, .26, 'navy');
    street.exit(); walk.setTarget(stage); document.body.classList.remove('walk'); streetBack = null;
    setMode('explore');
    const ins = insets(), az = rig.state().az;
    rig.apply(toWide ? wideState(AZ0) : rig.focus(new THREE.Vector3(ps.x, 0, ps.z), W / 2, (ins.top + ins.bottom) / 2, 2.2, Math.abs(wrapPi(az)) > 80 * deg ? AZ0 : az));
    if (!toWide) rig.flyTo(rig.focus(new THREE.Vector3(ps.x, 0, ps.z), W / 2, (ins.top + ins.bottom) / 2, Math.min(wideH, 6), rig.state().az), .9);
    await nextFrame();
    fade(0, .45);
  }
  // 걷다가 가까워진 장소 → 아래 버튼
  let nearPlace;
  let nearDong = -1;
  // 동 가까이 (어느 벽이든 1.6m 안 · 가장 가까운 동) — 예전엔 앞면 가운데 좁은 칸만이라 찾기 어려웠어요
  function dongNear(){
    const s = street.pose();
    let best = -1, bd = 1.6;
    for (let d = 0; d < complex.ND; d++) {
      const b = complex.dongBox(d), dx = Math.max(b.min.x - s.x, 0, s.x - b.max.x), dz = Math.max(b.min.z - s.z, 0, s.z - b.max.z), dd = Math.hypot(dx, dz);
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  }
  function streetNear(){
    const p = street.near(), dn = p ? -1 : dongNear();
    if (p === nearPlace && dn === nearDong) return;
    nearPlace = p; nearDong = dn;
    const b = $('stNear');
    b.hidden = !p && dn < 0;
    if (!p && dn >= 0) { b.innerHTML = '🏢 ' + (dn + 1) + '동 현관 <b>들어가기</b>'; return; }
    if (p) { b.dataset.place = p.id; b.innerHTML = (canEnter(p) ? '🚪 ' : '📍 ') + esc(p.name) + ' <b>' + (canEnter(p) ? '들어가기' : gameAt(p.kind) ? '게임 하기' : '보기') + '</b>'; }
  }
  function streetTap(x, y){
    if (!street.tapped()) return;
    const ci = street.coinAt(x, y);
    if (ci >= 0 && econ) { street.coinFly(ci); econ.pick(ci).then(() => street.coinSync()); return; }   // 🪙 바닥 동전
    const ray = street.ray(x, y), hit = complex.pick(ray), ph = places.pick(ray);
    if (ph && ph.dist < 6 && (!hit || ph.dist < hit.dist)) { openNearPlace(ph.place); return; }
    if (!hit || hit.dist > 9 || hit.i < 0) { if (hit && hit.dist <= 9) toast('창문을 눌러 보세요 · 불 켜진 집은 들어가 볼 수 있어요', 1800); return; }
    if (hit.i < N) { streetBack = street.pose(); openResident(residents[hit.i]); }
    else showVacancy(hit.i);
  }
  async function openNearPlace(p){
    if (!p) return;
    if (canEnter(p)) { streetBack = null; await leaveStreetNow(); enterPlace(p); return; }
    await leaveStreetNow();
    openPlace(p);
  }
  async function leaveStreetNow(){ if (mode !== 'street') return; street.exit(); walk.setTarget(stage); document.body.classList.remove('walk'); setMode('explore'); rig.apply(wideState(AZ0)); }
  const lerp = (a, b, k) => a + (b - a) * k, wait = ms => new Promise(r => setTimeout(r, ms));
  /* ---------- 🏢 동 안 (현관 → 🛗 엘리베이터 · 🪜 계단 → 복도 → 🚪 현관문 · 🔐 도어락) — js/game/lobby.js ---------- */
  let bld = null, doorBack = null;   // bld = { d, floor, set, units } · doorBack = 현관문으로 들어간 집 → 나오면 그 복도 문 앞
  const opened = new Set();          // 이번에 비밀번호로 연 집 (새로 고치면 다시 눌러야 해요)
  const lockCache = new Map();       // 아이디 → { locked, mine, at }
  const floorsOf = d => complex.F[d] || 1;
  function unitsOf(d, f){   // f = 1층부터
    const me = social && social.me && social.me().handle;
    return Array.from({ length: G.PER }, (_, u) => {
      const i = d * G.PER_DONG + (f - 1) * G.PER + u, r = i < N ? residents[i] : null;
      return { u, i, name: f + String(u + 1).padStart(2, '0') + '호', handle: r ? r.id : null, key: r ? r.key : null, lit: !!r, me: !!(r && me && r.key === me) };
    });
  }
  function showBuilding(d, floor, from){
    const me = myDong(), units = unitsOf(d, Math.max(1, floor));
    const inDong = clamp(N - d * G.PER_DONG, 0, G.PER_DONG);
    const set = buildBuildingSet({ kind: floor ? 'floor' : 'lobby', dong: d, floor, floors: floorsOf(d), title: (d + 1) + '동', town: CFG.name || '랜선아파트',
      units, from, seed: core.hash('bld' + d) % 997, residents: inDong, mine: !!(me && me.d === d),
      onPerson: p => { if (online && p && p.k) online.openProfile(p.k); } });
    if (stage.set && (stage.set === shopSet || stage.set === officeSet)) stage.detach();
    if (social) social.leaveRoom();
    const same = bld && bld.d === d && bld.floor === floor;
    bld = { d, floor, set, units };
    if (same) set.setPeople(bldList); else bldList = [];   // 같은 층 그대로면 사람도 그대로 · 새 층이면 online.js가 다시 보내 줘요
    insidePlace = { kind: 'bld', d, floor };
    setMode('inside');
    $('inTitle').textContent = '🏢 ' + (d + 1) + '동 ' + (floor ? floor + '층' : '현관');
    ofDecorBtn();
    set.on('elev', () => openElevator()).on('stairs', () => openStairs()).on('door', u => knock(u)).on('exit', () => leaveBuilding());
    stage.show(set, insideArea(), nowS());
    setLook(stage.looking());
    bnKey = null;
    if (floor) refreshLocks();
  }
  // 단지 걷기 → 동 현관
  async function enterBuilding(d, floor = 0){
    if (mode === 'game') return;
    closeSheet(true);
    await fade(1, .32, 'pale');
    if (mode === 'street') { street.exit(); walk.setTarget(stage); }
    else if (stage.on || mode === 'room') { if (social) social.leaveRoom(); roomR = null; doorBack = null; streetBack = null; }
    sfx.play('chime');
    showBuilding(d, floor, 'door');
    await nextFrame(); await nextFrame();
    stage.kick(nowS());
    fade(0, .55);
  }
  // 동 밖으로 → 그 동 현관 앞 길 (단지 쪽을 봐요)
  async function leaveBuilding(){
    const b = bld; if (!b) return;
    closeSheet(true);
    setMode('move');
    await fade(1, .26, 'pale');
    stage.hide(); bld = null; insidePlace = null; setLook(false);
    const bx = complex.dongBox(b.d);
    street.enter({ x: (bx.min.x + bx.max.x) / 2, z: bx.max.z + 1.0, yaw: 0, pitch: 6 * deg }, nowS());
    setMode('street'); document.body.classList.add('walk'); walk.setTarget(street); nearPlace = undefined; nearDong = -2;
    await nextFrame();
    fade(0, .45);
  }
  // 🛗 엘리베이터: 층 고르기
  function openElevator(){
    if (!bld) return;
    bld.set.elevator.open(nowS(), 6);
    sfx.play('ding');
    const F = floorsOf(bld.d), me = myDong(), myF = me && me.d === bld.d ? G.floorOf(me.i) + 1 : 0;
    let g = '';
    for (let f = F; f >= 1; f--) {
      const lit = unitsOf(bld.d, f).filter(u => u.lit).length;
      g += '<button class="elb' + (f === bld.floor ? ' on' : '') + '" data-act="bldGo" data-floor="' + f + '"><b>' + f + '</b><small>' + (f === myF ? '🏠 우리 집' : lit ? '💡 ' + lit + '집' : '빈 층') + '</small></button>';
    }
    g += '<button class="elb lobby' + (!bld.floor ? ' on' : '') + '" data-act="bldGo" data-floor="0"><b>L</b><small>현관</small></button>';
    showSheet('sheet', '<h2>🛗 몇 층으로 갈까요?</h2><p class="muted center">' + (bld.d + 1) + '동 · 1~' + F + '층</p><div class="elgrid">' + g + '</div><button class="btn ghost" data-close>닫기</button>');
  }
  // 🪜 계단: 한 층씩 (갈 곳이 하나면 바로)
  function openStairs(){
    if (!bld) return;
    const F = floorsOf(bld.d), f = bld.floor, nm = k => (k ? k + '층' : '현관');
    const up = f < F ? f + 1 : -1, dn = f > 0 ? f - 1 : -1;
    if (up < 0 || dn < 0) { rideTo(up >= 0 ? up : dn, 'stairs'); return; }
    showSheet('sheet', '<h2>🪜 계단</h2><p class="muted center">한 층씩 걸어서 가요 · 멀리 갈 땐 🛗 엘리베이터</p>' +
      '<button class="btn primary" data-act="bldStair" data-floor="' + up + '">⬆ ' + nm(up) + '으로 올라가기</button>' +
      '<button class="btn" data-act="bldStair" data-floor="' + dn + '">⬇ ' + nm(dn) + '으로 내려가기</button><button class="btn ghost" data-close>닫기</button>');
  }
  const rideEl = $('ride');
  async function rideTo(floor, how){
    closeSheet(true);
    const b = bld;
    if (!b || floor === b.floor || floor < 0 || floor > floorsOf(b.d)) return;
    const from = b.floor, d = b.d, up = floor > from;
    setMode('move');
    if (how === 'elev') { b.set.elevator.open(nowS(), .05); }
    await fade(1, .32, 'navy');
    rideEl.hidden = false;
    const label = k => (k ? k + '층' : '현관');
    if (how === 'elev') {
      const n = Math.abs(floor - from), dur = clamp(.22 * n, .7, 2.2), t0 = performance.now();
      await new Promise(res => {
        let last = -1;
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / 1000 / dur), cur = Math.round(lerp(from, floor, k * k * (3 - 2 * k)));
          if (cur !== last) { last = cur; rideEl.innerHTML = '<i>🛗 ' + (up ? '▲' : '▼') + '</i><b>' + (cur ? cur : 'L') + '</b><span>' + (d + 1) + '동 ' + label(floor) + '으로</span>'; if (k < 1) sfx.play('tick'); }
          if (k < 1) requestAnimationFrame(step); else res();
        };
        step();
      });
      sfx.play('ding');
    } else {
      rideEl.innerHTML = '<i>🪜 ' + (up ? '올라가는 중' : '내려가는 중') + '</i><b>' + (floor ? floor : 'L') + '</b><span>' + label(floor) + '</span>';
      for (let k = 0; k < 4; k++) { sfx.play('tick'); await wait(170); }
    }
    await wait(180);
    showBuilding(d, floor, how === 'elev' ? 'elev' : up ? 'stairs-up' : 'stairs-down');
    rideEl.hidden = true;
    await nextFrame(); await nextFrame();
    stage.kick(nowS());
    fade(0, .45);
  }
  // 가까이 간 곳 → 아래 버튼
  let bnKey = null;
  function bldNear(){
    const e = stage.lookAt(), q = e && bld ? bld.set.near(e) : null;
    const un = q && q.kind === 'door' ? bld.units[q.u] : null, lk = un && un.key ? lockCache.get(un.key) : null;
    const key = q ? q.kind + (q.u ?? '') + (lk && lk.locked ? 'L' : '') : '';
    if (key === bnKey) return;
    bnKey = key;
    const b = $('bdNear');
    b.hidden = !q;
    if (!q) return;
    b.dataset.kind = q.kind; b.dataset.u = q.u ?? -1;
    b.innerHTML = q.kind === 'elev' ? '🛗 엘리베이터 <b>타기</b>' : q.kind === 'stairs' ? '🪜 계단 <b>오르내리기</b>' : q.kind === 'exit' ? '🚪 밖으로 <b>나가기</b>'
      : !un.lit ? '📭 ' + esc(un.name) + ' <b>빈집이에요</b>' : un.me ? '🏠 우리 집 <b>들어가기</b>'
      : (lk && lk.locked && !opened.has(un.key) ? '🔒 ' : '🚪 ') + esc(un.name) + ' <b>' + (lk && lk.locked && !opened.has(un.key) ? '비밀번호 누르기' : '들어가기') + '</b>';
  }
  function bldAct(kind, u){
    if (kind === 'elev') openElevator(); else if (kind === 'stairs') openStairs(); else if (kind === 'exit') leaveBuilding(); else if (kind === 'door') knock(u);
  }
  // 🔐 도어락 상태 (잠깐 기억해 둬요)
  async function lockOf(h, fresh){
    if (!net || !net.doorState || !h) return { locked: false, mine: false };
    const c = lockCache.get(h);
    if (c && !fresh && Date.now() - c.at < 30e3) return c;
    const s = await Promise.race([net.doorState(h).catch(() => null), wait(4000).then(() => null)]);
    const v = s && s.ok ? { locked: !!s.locked, mine: !!s.mine, at: Date.now() } : { locked: false, mine: false, at: Date.now() };
    lockCache.set(h, v);
    return v;
  }
  async function refreshLocks(){
    const b = bld; if (!b || !b.floor) return;
    const m = {};
    await Promise.all(b.units.map(async (un, k) => { if (un.key) { const st = await lockOf(un.key); m[k] = st.locked && !st.mine && !opened.has(un.key); } }));
    if (bld === b) { b.set.setLocks(m); bnKey = null; }
  }
  // 🚪 현관문 누르기
  async function knock(u){
    const b = bld; if (!b || !b.floor) return;
    const un = b.units[u]; if (!un) return;
    if (!un.lit) { showVacancy(un.i); return; }
    const r = residents[un.i];
    const st = await lockOf(r.key);
    if (bld !== b) return;
    if (st.locked && !st.mine && !opened.has(r.key)) { openKeypad(r, () => enterUnit(r, u)); return; }
    enterUnit(r, u);
  }
  // 문 열고 집 안으로 (방 무대 → 바로 내 눈높이)
  async function enterUnit(r, u){
    const b = bld; if (!b) return;
    closeSheet(true);
    sfx.play('pop');
    const customP = social ? social.customFor(r) : Promise.resolve(null);
    setMode('move');
    await fade(1, .34, 'warm');
    const custom = await customP;
    doorBack = { d: b.d, floor: b.floor, u }; streetBack = null; roomPrev = wideState(AZ0);
    bld = null; insidePlace = null;
    await mountRoom(r, false, custom);
    if (stage.enterLook(nowS())) setLook(stage.looking());
    fade(0, .5);
  }

  /* ---------- 🔐 도어락 키패드 (방문: 번호 누르기 · 주인: 번호 정하기) ---------- */
  let kp = null;   // { mode: 'open' | 'set1' | 'set2', r, code, first, after, msg, busy }
  function kpHTML(){
    const k = kp, n = k.mode === 'open' ? Math.max(4, k.code.length) : DOOR.max;
    const dots = Array.from({ length: n }, (_, i) => '<i class="' + (i < k.code.length ? 'on' : '') + (k.mode !== 'open' && i >= DOOR.min ? ' opt' : '') + '"></i>').join('');
    const title = k.mode === 'open' ? '🔒 ' + esc(G.unitName(k.r.i)) + ' 도어락' : k.mode === 'set1' ? '🔐 새 비밀번호' : '🔐 한 번 더 눌러 주세요';
    const sub = k.mode === 'open' ? '@' + esc(k.r.id) + ' 님 집 · 비밀번호를 아는 사람만 들어가요' : '숫자 ' + DOOR.min + '~' + DOOR.max + '자리 · 이 게임에서만 쓰는 새 번호로';
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(c => '<button class="kpk' + (c === 'ok' ? ' go' : c === 'del' ? ' del' : '') + '" data-act="kp" data-k="' + c + '"' + (k.busy || (c === 'ok' && k.code.length < DOOR.min) ? ' disabled' : '') + '>' + (c === 'del' ? '⌫' : c === 'ok' ? (k.mode === 'open' ? '🔓' : '✔') : c) + '</button>').join('');
    return '<div class="kpad' + (k.shake ? ' shake' : '') + '"><h2>' + title + '</h2><p class="muted center">' + sub + '</p><div class="kdots">' + dots + '</div>' +
      '<p class="kmsg' + (k.msg ? '' : ' dim') + '">' + (k.msg || (k.mode === 'open' ? '번호를 누르고 🔓' : '다 누르면 ✔')) + '</p><div class="kgrid">' + keys + '</div>' +
      (k.mode !== 'open' ? '<div class="arnote">⚠️ 진짜 집 현관·휴대폰·은행 비밀번호는 절대 쓰지 마세요 · 친한 친구·가족에게만 알려 주세요</div>' : '') +
      '<button class="btn ghost" data-close>닫기</button></div>';
  }
  const kpPaint = () => { if (kp && sheetOpen() === 'sheet' && $('sheet').querySelector('.kpad')) { $('sheet').querySelector('.body').innerHTML = kpHTML(); kp.shake = false; } };
  function openKeypad(r, after){ kp = { mode: 'open', r, code: '', after, msg: '' }; showSheet('sheet', kpHTML()); }
  async function kpPress(c){
    if (!kp || kp.busy) return;
    if (c === 'del') { kp.code = kp.code.slice(0, -1); sfx.play('tick'); kpPaint(); return; }
    if (c !== 'ok') { if (kp.code.length < DOOR.max) { kp.code += c; sfx.play('tick'); } kpPaint(); return; }
    if (kp.code.length < DOOR.min) return;
    const k = kp;
    if (k.mode === 'open') {
      k.busy = true; kpPaint();
      const res = await net.doorOpen(k.r.key, k.code).catch(() => null);
      if (kp !== k) return;
      k.busy = false;
      if (res && (res.ok || res.err === 'missing')) {
        opened.add(k.r.key); sfx.play('clear'); kp = null; closeSheet(true);
        toast('🔓 문이 열렸어요', 1600); refreshLocks(); bnKey = null;
        if (k.after) k.after();
        return;
      }
      sfx.play('fail'); k.code = ''; k.shake = true;
      k.msg = !res ? '연결이 잠깐 끊겼어요 · 다시 눌러 주세요' : res.err === 'wrong' ? '❌ 틀렸어요 · 남은 기회 ' + res.left + '번' : res.err === 'wait' ? '⏳ 너무 많이 틀렸어요 · ' + Math.ceil(res.sec / 60) + '분 뒤에 다시' : res.err === 'login' ? '로그인이 필요해요' : '지금은 열 수 없어요';
      kpPaint(); return;
    }
    if (k.mode === 'set1') {
      const e = doorCodeOk(k.code);
      if (e) { sfx.play('fail'); k.msg = '❌ ' + DOOR_MSG[e]; k.code = ''; k.shake = true; kpPaint(); return; }
      k.first = k.code; k.code = ''; k.mode = 'set2'; k.msg = ''; sfx.play('pop'); kpPaint(); return;
    }
    if (k.code !== k.first) { sfx.play('fail'); k.mode = 'set1'; k.code = ''; k.first = ''; k.msg = '❌ 두 번이 달라요 · 처음부터 다시'; k.shake = true; kpPaint(); return; }
    k.busy = true; kpPaint();
    const res = await net.doorSet(k.r.key, k.code).catch(() => null);
    if (kp !== k) return;
    k.busy = false;
    if (res && res.ok) { lockCache.set(k.r.key, { locked: true, mine: true, at: Date.now() }); kp = null; closeSheet(true); sfx.play('clear'); toast('🔐 우리 집 도어락을 잠갔어요 · 번호는 비밀!', 2600); return; }
    sfx.play('fail'); k.mode = 'set1'; k.code = ''; k.first = ''; k.shake = true;
    k.msg = !res ? '연결이 잠깐 끊겼어요' : res.err === 'easy' || res.err === 'shape' ? '❌ ' + DOOR_MSG[res.err] : res.err === 'owner' ? '✅ 인증한 우리 집만 잠글 수 있어요' : res.err === 'login' ? '계정으로 로그인해 주세요' : res.err === 'missing' ? '서버에 supabase/007_doorlock.sql 을 먼저 붙여 넣어 주세요' : '지금은 잠글 수 없어요';
    kpPaint();
  }
  // 우리 집 도어락 (방 보기 🔐 — ✅ 인증한 주인만 보여요)
  const myRoom = r => !!(r && !r.model && social && social.me && social.me().handle === r.key);
  function lockBtn(r){ const b = $('rmLock'); if (b) b.hidden = !(net && net.doorSet && myRoom(r)); }
  async function openLockMenu(){
    const r = roomR; if (!myRoom(r)) return;
    const st = await lockOf(r.key, true);
    if (roomR !== r) return;
    showSheet('sheet', '<h2>🔐 우리 집 도어락</h2><p class="big center">' + (st.locked ? '🔒 지금 <b>잠겨</b> 있어요' : '🔓 지금 <b>열려</b> 있어요') + '</p>' +
      '<p class="muted center">잠그면 다른 사람은 비밀번호를 알아야 🚪 현관문으로 들어오고 👀 방 안을 걸어 볼 수 있어요 · 창문으로 보는 방은 그대로 보여요 · 나는 언제나 바로 열려요</p>' +
      '<div class="arnote">⚠️ 진짜 집 현관·휴대폰·은행 비밀번호는 절대 쓰지 마세요 · 이 게임에서만 쓰는 새 번호로 · 친한 친구·가족에게만 알려 주세요</div>' +
      '<button class="btn primary" data-act="lockSet">' + (st.locked ? '🔁 비밀번호 바꾸기' : '🔐 비밀번호 걸기') + '</button>' +
      (st.locked ? '<button class="btn" data-act="lockOff">🔓 비밀번호 풀기</button>' : '') + '<button class="btn ghost" data-close>닫기</button>');
  }
  function startLockSet(){ const r = roomR; if (!myRoom(r)) return; kp = { mode: 'set1', r, code: '', msg: '' }; showSheet('sheet', kpHTML()); }
  async function lockOff(){
    const r = roomR; if (!myRoom(r)) return;
    const res = await net.doorSet(r.key, null).catch(() => null);
    if (res && res.ok) { lockCache.set(r.key, { locked: false, mine: true, at: Date.now() }); closeSheet(true); sfx.play('pop'); toast('🔓 도어락을 풀었어요 · 누구나 들어올 수 있어요', 2400); }
    else toast(res && res.err === 'missing' ? '서버에 supabase/007_doorlock.sql 을 먼저 붙여 넣어 주세요' : res && res.err === 'owner' ? '✅ 인증한 우리 집만 바꿀 수 있어요' : '연결이 잠깐 끊겼어요 · 다시 해 주세요', 2600);
  }
  // PC: 키패드는 숫자 키로도
  window.addEventListener('keydown', e => {
    if (!kp || sheetOpen() !== 'sheet' || !$('sheet').querySelector('.kpad')) return;
    if (/^[0-9]$/.test(e.key)) { kpPress(e.key); e.preventDefault(); }
    else if (e.key === 'Backspace') { kpPress('del'); e.preventDefault(); }
    else if (e.key === 'Enter') { kpPress('ok'); e.preventDefault(); }
  });
  async function openModelHouse(){
    if (!social || mode === 'game') return;
    closeSheet(true);
    if (mode === 'inside' || (stage.set && (stage.set === shopSet || stage.set === officeSet))) exitInteriorNow();
    if (mode !== 'room') roomPrev = mode === 'explore' && !rig.flying() ? rig.state() : wideState(AZ0);
    await fade(1, .26, 'warm');
    if (social) social.leaveRoom();
    roomR = MODEL_R; setLook(false); setMode('room'); if (econ) econ.leaveRoom();
    fillTag(MODEL_R, { unit: '🧪 모델하우스', first: false, day: 0, prev: null, next: null, verified: false });
    if (social) social.refreshRoom();
    if (!social.openModel(MODEL_R)) stage.show(makeRoomSet(MODEL_R, roomOpt(MODEL_R)), roomArea(), nowS(), { intro: false });
    await nextFrame(); await nextFrame();
    stage.kick(nowS());
    fade(0, .5);
  }
  async function toggleLook(){
    if ((mode !== 'room' && mode !== 'inside') || !stage.on) return;
    // 🔐 잠긴 집은 비밀번호를 알아야 방 안으로 (창문으로 보는 방은 그대로)
    if (mode === 'room' && !stage.looking() && roomR && !roomR.model) {
      const r = roomR, st = await lockOf(r.key);
      if (roomR !== r || mode !== 'room') return;
      if (st.locked && !st.mine && !opened.has(r.key)) { openKeypad(r, () => { if (roomR === r) toggleLook(); }); return; }
    }
    if (stage.looking()) stage.exitLook(nowS()); else if (!stage.enterLook(nowS())) return;
    setLook(stage.looking());
    requestAnimationFrame(() => stage.setArea(mode === 'inside' ? insideArea() : roomArea(), true));
  }

  /* ---------- 들어갈 수 있는 장소 (편의점) ---------- */
  let shopSet = null, insidePlace = null;
  // 🔑 관리사무소장실 (@lanseon.apt) — 들어갈 때마다 숫자(입주민·동·일차)를 새로 그려요
  // 🎨 관리자가 꾸민 모양 (rooms 'lanseon.apt' · 006_office.sql) — 없으면 기본 OFFICE_ROOM
  let officeCustom = null, officeAt = 0;
  async function loadOffice(){
    if (!net || !net.room || Date.now() - officeAt < 15e3) return;
    officeAt = Date.now();
    try { const c = await Promise.race([net.room(OWNER_ID), new Promise(r => setTimeout(() => r(undefined), 1500))]); if (c !== undefined) officeCustom = c && c.v === 1 ? c : null; } catch (e) { /* 기본 모양 그대로 */ }
  }
  function makeOfficeSet({ custom, edit } = {}){
    if (officeSet) { try { officeSet.dispose(); } catch (e) { /* */ } }
    const ms = places.milestones, nx = ms.find(m => m.at > N);
    const R = ownerResident(core);
    officeSet = addOffice(buildRoomSet(R, { core, unit: OFFICE_TITLE, dayNo, first: false, custom: custom || officeCustom || OFFICE_ROOM, edit: !!edit }),
      { n: N, day: dayNo, dongs: complex.ND, next: nx ? { name: nx.name, at: nx.at } : null, seed: core.hash('office') });
    return officeSet;
  }
  // 🎨 관리사무소장실 꾸미기 버튼 — 관리자 계정이 장실 안에 있을 때만
  const inOffice = () => mode === 'inside' && !!insidePlace && insidePlace.kind === 'office';
  function ofDecorBtn(){ const b = $('ofDecorBtn'); if (b) b.hidden = !(inOffice() && social && social.me && social.me().admin); }
  const shopName = () => String(CFG.name || '랜선아파트').replace(/아파트$/, '').trim() + ' 편의점';
  const canEnter = p => !!(p && p.kind === 'office') || !!(p && p.kind === 'goal' && p.goal && p.goal.done && goalKind(p.goal.name).model === 'store');
  // 가게 문 (편의점 모양의 문 자리 → 단지 좌표)
  const doorOf = p => { const lx = .62, lz = .62, c = Math.cos(p.ry), s = Math.sin(p.ry); return new THREE.Vector3(p.x + lx * c + lz * s, .32, p.z - lx * s + lz * c); };
  const insideArea = () => {
    if (document.body.classList.contains('decor')) return roomArea();
    // 동 안(.bld)에서는 아래 안내가 숨어 있어요 → 걷기 안내 · 아래 메뉴 위까지
    const hint = [$('inHint'), $('lookHint'), $('menu')].map(e => e && e.getBoundingClientRect()).find(r => r && r.height);
    return { top: $('iTop').getBoundingClientRect().bottom + 6, bottom: (hint ? hint.top : innerHeight) - 6 };
  };
  async function enterPlace(p){
    if (!canEnter(p) || mode === 'game') return;
    closeSheet(true);
    if (stage.on || mode === 'toRoom') exitInteriorNow();
    setMode('move');
    const D = doorOf(p), az = p.face, cy = H * .46;
    let ok = await rig.flyTo(rig.focus(D, W / 2, cy, 1.5, az), .7);
    if (!ok) return;
    fade(1, .34, 'pale');
    ok = await rig.flyTo(rig.focus(D, W / 2, cy, .26, az), .38);
    if (!ok) { fade(0, .2); setMode('explore'); return; }
    const office = p.kind === 'office';
    if (office) await loadOffice();
    if (!office && !shopSet) shopSet = buildShopSet({ name: shopName(), town: CFG.name });
    insidePlace = p;
    setMode('inside');
    $('inTitle').textContent = office ? '🔑 ' + OFFICE_TITLE : '🏪 ' + shopName();
    ofDecorBtn();
    stage.show(office ? makeOfficeSet() : shopSet, insideArea(), nowS());
    setLook(stage.looking());   // 가게는 들어가자마자 눈높이로
    sfx.play('chime');          // 딩동~
    await nextFrame(); await nextFrame();
    stage.kick(nowS());
    fade(0, .6);
  }
  async function leaveInside(){
    if (mode !== 'inside') return;
    const p = insidePlace;
    if (p && p.kind === 'bld') { leaveBuilding(); return; }
    setMode('move');
    await fade(1, .24, 'navy');
    stage.detach(); insidePlace = null; setLook(false);
    setMode('explore');
    if (p) { const D = doorOf(p); rig.apply(rig.focus(D, W / 2, H * .46, .3, p.face)); rig.flyTo(placeState(p), 1.0); }
    else rig.flyTo(wideState(AZ0), 1.0);
    await nextFrame();
    fade(0, .5);
  }
  function setURL(id){
    try {
      const p = new URLSearchParams(location.search);
      if (id) p.set('id', id); else p.delete('id');
      const s = p.toString();
      history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
    } catch (e) { /* 주소를 못 바꾸는 브라우저 */ }
  }
  const shareURL = r => { const p = new URLSearchParams(); p.set('id', r.id); if (demoOn) p.set('demo', String(demo)); return location.href.split(/[?#]/)[0] + '?' + p.toString(); };
  async function shareRoom(){
    const r = roomR; if (!r) return;
    await shareLink(shareURL(r), CFG.name, CFG.name + ' ' + G.unitName(r.i) + ' — @' + r.id + ' 님의 방에 놀러 오세요 🏠');
  }

  /* ---------- 내 집 찾기 ---------- */
  function openSearch(){
    if (mode === 'home') { setMode('explore'); rig.flyTo(wideState(AZ0), 1.0); }
    showSheet('search', null);
    renderResults();
    try { $('q').focus({ preventScroll: true }); } catch (e) { /* */ }
  }
  function renderResults(){
    const box = $('results');
    if (!N) { box.innerHTML = '<p class="empty">아직 입주민이 없어요.<br>첫 번째 입주자가 되어 보세요! 🏠</p><button class="btn primary" data-act="apply">✍️ 입주 신청 방법</button>'; return; }
    const q = idNorm($('q').value);
    let list, head = '';
    if (!q) { list = residents.slice(-8).reverse(); head = '<div class="rhead">최근 입주한 이웃</div>'; }
    else list = residents.filter(r => r.key.includes(q)).sort((a, b) => (b.key.startsWith(q) - a.key.startsWith(q)) || a.i - b.i).slice(0, 40);
    if (!list.length) { box.innerHTML = '<p class="empty">‘@' + esc(q) + '’ 아이디는 아직 없어요.<br>인스타 댓글로 입주 신청하면 다음 화에 방이 생겨요</p><button class="btn primary" data-act="apply">✍️ 입주 신청 방법</button>'; return; }
    box.innerHTML = head + list.map(r => {
      const at = q ? r.key.indexOf(q) : -1;
      const idH = at >= 0 ? esc(r.id.slice(0, at)) + '<em>' + esc(r.id.slice(at, at + q.length)) + '</em>' + esc(r.id.slice(at + q.length)) : esc(r.id);
      return '<button class="res" data-pick="' + r.i + '"><b>@' + idH + '</b><span>' + esc([G.unitName(r.i), r.jobL, r.hobL].filter(Boolean).join(' · ')) + '</span></button>';
    }).join('');
  }
  $('q').addEventListener('input', renderResults);
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const f = $('results').querySelector('[data-pick]'); if (f) f.click(); } });

  /* ---------- 창 내용 ---------- */
  function applyHTML(){
    const ig = String(CFG.instagram || '').trim().replace(/^@+/, '');
    return '<h2>✍️ 입주 신청은 인스타 댓글로</h2>' +
      '<p class="big">인스타 최신 릴스에 <em>\'직업 / 취미\'</em> 댓글<br>→ 다음 화에 <em>내 방 공개</em></p>' +
      '<div class="cmt"><i class="av"></i><div><div class="who">예시 댓글</div><div class="txt">간호사 / 캠핑</div></div></div>' +
      '<ul class="notes"><li>직업·취미에 맞춰 방을 꾸며 드려요</li><li>댓글 1개 = 1세대 · 입주 순서대로 호수가 정해져요</li><li>욕설·광고·전화번호 같은 개인정보가 든 댓글은 넣지 않아요</li></ul>' +
      (ig ? '<a class="btn primary" href="https://www.instagram.com/' + encodeURIComponent(ig) + '/" target="_blank" rel="noopener">📷 인스타 @' + esc(ig) + ' 열기</a>' : '<p class="muted">인스타 계정은 곧 알려 드릴게요</p>') +
      '<button class="btn ghost" data-close>닫기</button>';
  }
  const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b; };
  // 단지 미션 3단계 (깬 단계 ✅ · 열린 단계 ▶ · 잠긴 단계 🔒)
  function gamesHTML(){
    const done = stages.clearedCount(), all = stages.allClear();
    const where = cloud && cloud.active() ? '☁️ 로그인돼 있어서 기록이 서버에도 저장돼요' : '기록은 이 휴대폰에만 남아요';
    return '<h2>🎮 단지 미션</h2><p class="muted">단계를 깨면 다음 단계가 열려요 · ' + where + '</p>' + (coins ? coins.gamesLine() : '') +
      '<div class="spath">' + STAGES.map(st => '<span class="' + (stages.cleared(st.id) ? 'done' : stages.unlocked(st.id) ? 'open' : '') + '">' + (stages.cleared(st.id) ? '✅' : st.emoji) + '<small>' + st.no + '단계</small></span>').join('<i></i>') + '</div>' +
      STAGES.map(st => {
        const best = +store.get('best.' + st.id, 0) || 0, c = stages.cleared(st.id), u = stages.unlocked(st.id), prev = STAGES[st.no - 2];
        const sub = u ? st.where + ' · ' + games[st.id].dur + '초 · 목표 ' + st.goalText + (best ? ' · 최고 ' + best.toLocaleString('ko-KR') + '점' : '')
          : prev.no + '단계 ' + prev.title + josa(prev.title, '을', '를') + ' 깨면 열려요';
        return '<button class="game' + (u && !c ? ' on' : '') + (u ? '' : ' locked') + '" data-act="goGame" data-game="' + st.id + '"><span class="ge">' + (u ? st.emoji : '🔒') + '</span><div><b>' + st.no + '단계 · ' + st.title + '</b><small>' + sub + '</small></div>' +
          (c ? '<span class="soon">✅ 클리어</span>' : u ? '<span class="go">하러 가기 ▶</span>' : '<span class="soon">잠김</span>') + '</button>';
      }).join('') +
      (all ? '<div class="finalbox"><div class="fb1">🏆 <em>3단계 모두 클리어!</em></div><div class="fb2">이웃 될 친구에게도 보내 보세요</div></div><button class="btn primary" data-act="shareGame">✈️ 친구에게 보내기</button>'
        : '<p class="muted center">지금 ' + done + '/3단계 · 3단계까지 깨면 친구에게 보낼 수 있어요</p>') +
      '<button class="btn ghost" data-close>닫기</button>';
  }
  function lockedHTML(st){
    const prev = STAGES[st.no - 2];
    return '<div class="gcard"><div class="unitchip">🔒 ' + st.no + '단계</div><div class="gemoji">' + st.emoji + '</div><h2>' + esc(st.title) + '</h2>' +
      '<p class="big">' + prev.no + '단계 ' + prev.emoji + ' ' + esc(prev.title) + josa(prev.title, '을', '를') + ' 깨면 열려요</p>' +
      '<div class="goalbox">🎯 ' + prev.no + '단계 목표 · <em>' + esc(prev.goalText) + '</em></div>' +
      '<button class="btn primary" data-act="goGame" data-game="' + prev.id + '">▶ ' + prev.no + '단계 하러 가기</button><button class="btn ghost" data-close>닫기</button></div>';
  }
  // 장소 = 게임 입구 (경비실 → 택배 배달 · 분리수거장 → 분리수거 · 공원 → 길고양이 찾기)
  const gameAt = kind => STAGES.find(st => st.place === kind) || null;
  function gameCardHTML(st){ return stages.unlocked(st.id) ? runner.introHTML(games[st.id]) : lockedHTML(st); }
  function homeLabel(){
    const b = document.querySelector('#home [data-act=games]'), n = stages.clearedCount();
    if (b) b.innerHTML = '🎮 미니게임' + (n ? ' <small class="hprog">' + (n >= 3 ? '🏆 모두 클리어' : n + '/3단계') + '</small>' : '');
  }
  homeLabel();
  const baseURL = () => location.href.split(/[?#]/)[0];
  function shareGame(){
    const p = new URLSearchParams(); if (demoOn) p.set('demo', String(demo));
    const q = p.toString();
    shareLink(baseURL() + (q ? '?' + q : ''), CFG.name, CFG.name + ' 단지 미션 3단계 다 깼어요! 🏆 너도 와서 내 방 찾고 도전해 봐 🏢');
  }
  function shareChallenge(){
    const R = runner.result(); if (!R) return;
    const st = stageOf(R.id), p = new URLSearchParams(); p.set('play', R.id); p.set('vs', String(R.score)); if (demoOn) p.set('demo', String(demo));
    shareLink(baseURL() + '?' + p.toString(), CFG.name, CFG.name + ' ' + (st ? st.emoji + ' ' + st.title : '미니게임') + ' ' + R.score.toLocaleString('ko-KR') + '점! 이길 수 있어? ⚔️');
  }
  /* ---------- 단지 장소 ---------- */
  const pbar = (n, at) => '<div class="pbar"><i style="width:' + clamp(n / at * 100, 0, 100).toFixed(1) + '%"></i></div>';
  function gamtuText(){
    const d = dayMs(CFG.gamtuDate);
    if (!Number.isFinite(d)) return '발표일은 곧 공지할게요';
    const dt = new Date(d), left = Math.round((d - todayMs) / 864e5);
    return (dt.getUTCMonth() + 1) + '월 ' + dt.getUTCDate() + '일' + (left > 0 ? ' <em>D-' + left + '</em>' : left === 0 ? ' <em>오늘 발표!</em>' : ' 발표했어요');
  }
  function officeHTML(){
    const ms = places.milestones, nx = ms.find(m => m.at > N), n = x => x.toLocaleString('ko-KR');
    return '<div class="unitchip">📋 관리사무소 공지판</div><h2>' + esc(CFG.name) + ' 소식</h2>' +
      '<div class="stat3"><div><b>' + n(N) + '</b><small>입주민</small></div><div><b>' + n(dayNo) + '</b><small>일차</small></div><div><b>' + complex.ND + '</b><small>동</small></div></div>' +
      (nx ? '<div class="nbox"><div class="nt">다음 목표 · <em>' + esc(nx.name) + '</em></div>' + pbar(N, nx.at) + '<div class="ns">입주민 ' + n(nx.at) + '세대가 되면 ' + esc(goalLine(nx)) + ' <small>(지금 ' + n(N) + '/' + n(nx.at) + ')</small></div></div>'
        : ms.length ? '<p class="big">🎉 목표 시설이 모두 문을 열었어요!</p>' : '') +
      (ms.length ? '<ul class="mlist">' + ms.map(m => '<li' + (N >= m.at ? ' class="done"' : '') + '><span>' + (N >= m.at ? '✅ ' : '🔒 ') + esc(m.name) + '</span><b>' + n(m.at) + '세대</b></li>').join('') + '</ul>' : '') +
      '<div class="nbox"><div class="nt">👑 감투 발표 · ' + gamtuText() + '</div><div class="ns">댓글 친구태그 많은 순으로 입주자대표 1명 · 동대표(동마다 1명)</div></div>' +
      '<button class="btn primary big2" data-enter="' + (places.list.find(q => q.kind === 'office') || {}).id + '">🔑 관리사무소장실 들어가 보기</button>' +
      '<button class="btn ghost" data-act="apply">✍️ 입주 신청 안내</button><button class="btn ghost" data-close>닫기</button>';
  }
  function placeHTML(p){
    if (p.kind === 'office') return officeHTML();
    if (p.kind === 'goal') {
      const m = p.goal, n = x => x.toLocaleString('ko-KR');
      if (m.done && canEnter(p)) return '<div class="unitchip">' + p.emoji + ' ' + esc(m.name) + '</div><h2>' + esc(shopName()) + ' 영업 중</h2><p class="big">입주민 <em>' + n(m.at) + '세대</em>를 넘어서 문을 열었어요</p>' +
        '<ul class="notes"><li>🧊 냉장고 문 열기 · 🛎️ 계산대 종 울리기 · 🍜 라면 끓이기</li><li>🎁 <b>오늘의 간식 뽑기</b>는 하루 한 번!</li></ul>' +
        '<button class="btn primary big2" data-enter="' + p.id + '">🚪 들어가 보기</button><button class="btn ghost" data-close>닫기</button>';
      if (m.done) return '<div class="unitchip">' + p.emoji + ' ' + esc(m.name) + '</div><h2>' + esc(m.name) + ' 오픈!</h2><p class="big">입주민 <em>' + n(m.at) + '세대</em>를 넘어서 문을 열었어요</p><p class="muted">지금 ' + n(N) + '세대 · 댓글로 함께 지은 우리 단지 시설이에요</p><button class="btn ghost" data-close>닫기</button>';
      return '<div class="unitchip">🚧 공사 중</div><h2>' + esc(m.name) + ' 짓는 중</h2><p class="big">입주민 <em>' + n(m.at) + '세대</em>가 되면 ' + esc(goalLine(m)) + ' <small>(지금 ' + n(N) + '/' + n(m.at) + ')</small></p>' + pbar(N, m.at) +
        '<p class="muted">앞으로 ' + n(m.at - N) + '세대 · 인스타 댓글 1개 = 1세대</p><button class="btn primary" data-act="apply">✍️ 입주 신청 방법</button><button class="btn ghost" data-close>닫기</button>';
    }
    const st = gameAt(p.kind);
    if (st) return gameCardHTML(st);
    return '<div class="unitchip">📍 ' + esc(p.name) + '</div><h2>' + esc(p.name) + '</h2><button class="btn ghost" data-close>닫기</button>';
  }
  // 장소로 날아가서(0.8초) 그 장소 창을 열어요 (경비실·분리수거장·공원 = 그 단계 게임 시작 카드)
  async function openPlace(p){
    if (mode === 'game') return;
    closeSheet(true);
    if (stage.on || mode === 'toRoom' || mode === 'move') exitInteriorNow();
    if (mode !== 'explore') setMode('explore');
    const html = placeHTML(p);
    const ok = await rig.flyTo(placeState(p, sheetHeight(html)), .8);
    if (!ok || mode !== 'explore') return;
    showSheet('sheet', html);
  }
  function showVacancy(i){
    complex.flash(i, 'gold');
    const k = i - N + 1;
    showSheet('sheet', '<div class="unitchip">' + esc(G.unitName(i)) + '</div><h2>빈집이에요 · 인스타 댓글로 입주 신청</h2>' +
      (k <= 1 ? '<p class="big">✨ 다음 입주자가 들어올 <em>바로 그 집</em>이에요</p>' : '<p>앞으로 <em>' + k.toLocaleString('ko-KR') + '번째</em> 입주자가 살게 될 집이에요</p>') +
      '<button class="btn primary" data-act="apply">✍️ 입주 신청 방법</button><button class="btn ghost" data-close>닫기</button>');
  }

  // 그 단계 게임 장소로 날아가서 시작 카드 (잠겨 있으면 앞 단계 안내)
  function goGame(id){
    const st = stageOf(id), p = st && places.byId(st.place);
    if (p) openPlace(p); else if (st) showSheet('sheet', gameCardHTML(st));
  }

  /* ---------- 누르기 ---------- */
  document.addEventListener('input', e => { if (econ) econ.input(e); });   // 🏪 장터 값 정하기
  document.addEventListener('click', e => {
    if (coins && coins.click(e)) return;   // 🪙 지갑 · 출석 · 랭킹
    if (econ && econ.click(e)) return;     // 💰 오늘 벌기 · 장터 · 오락실 · 👍
    if (mode !== 'game' && ((account && account.click(e)) || (online && online.click(e)))) return;   // 👤 계정 · 🟢 접속 목록·프로필 카드
    if (social && mode !== 'game' && social.click(e)) return;   // 인증 · 꾸미기 · 동네 수다 · 관리자
    // 게임 중에 아래 메뉴를 누르면: 하는 중이면 일시정지, 아니면 게임을 끝내고 그 메뉴로
    if (mode === 'game' && e.target.closest('#menu')) { if (runner.pause() || runner.state() === 'pause') return; runner.exit(); }
    const en = e.target.closest('[data-enter]');
    if (en) { enterPlace(places.byId(en.dataset.enter)); return; }
    const bdo = e.target.closest('[data-bdong]');
    if (bdo) { enterBuilding(+bdo.dataset.bdong); return; }   // 🚪 동 현관 이름표 · 카드 버튼
    const pl = e.target.closest('[data-place]');
    if (pl) { const p = places.byId(pl.dataset.place); if (p) openPlace(p); return; }
    const pick = e.target.closest('[data-pick]');
    if (pick) { openResident(residents[+pick.dataset.pick]); return; }
    if (e.target.closest('[data-close]')) { closeSheet(); return; }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    switch (b.dataset.act) {
      case 'find': openSearch(); break;
      case 'explore': closeSheet(); goExplore(); break;
      case 'games': showSheet('sheet', gamesHTML()); break;
      case 'apply': showSheet('sheet', applyHTML()); break;
      case 'chat': if (social) social.openChat(); break;
      case 'wide': rig.flyTo(wideState(AZ0)); break;
      case 'street': enterStreet(); break;
      case 'stOut': leaveStreet(); break;
      case 'stNear': if (nearPlace) openNearPlace(nearPlace); else if (nearDong >= 0) enterBuilding(nearDong); break;
      case 'bdNear': bldAct(b.dataset.kind, +b.dataset.u); break;
      case 'bldGo': rideTo(+b.dataset.floor, 'elev'); break;
      case 'bldStair': rideTo(+b.dataset.floor, 'stairs'); break;
      case 'kp': kpPress(b.dataset.k); break;
      case 'lockMenu': openLockMenu(); break;
      case 'lockSet': startLockSet(); break;
      case 'lockOff': lockOff(); break;
      case 'prev': case 'next': { const r = roomR, n = r && neighbor(r.i, b.dataset.act === 'prev' ? -1 : 1); if (n && mode === 'room') openResident(n); break; }
      case 'share': shareRoom(); break;
      case 'back': if (mode === 'inside') leaveInside(); else leaveRoom(); break;
      case 'look': toggleLook(); break;
      case 'lamp': stage.fire('lamp'); break;
      case 'snd': sfx.toggle(); sndIcon(); break;
      case 'goGame': goGame(b.dataset.game); break;
      case 'gNext': runner.exit({ stay: true }); goGame(b.dataset.game); break;
      case 'gStart': startGame(b.dataset.game); break;
      case 'gSound': runner.toggleSound(); break;
      case 'gHint': if (games.cats && runner.state() === 'play') games.cats.hint(); break;
      case 'gChallenge': shareChallenge(); break;
      case 'shareGame': shareGame(); break;
      case 'gPause': runner.pause(); break;
      case 'gResume': runner.resume(); break;
      case 'gRestart': case 'gReplay': runner.restart(); break;
      case 'gExit': runner.exit(); break;
    }
  });
  // 단지에서 창문·건물 누르기 (끌기와 구분: 조금만 움직이고 금방 뗀 것만)
  // 실제 동작은 click에서 해요 → 손을 뗀 자리에 바로 창이 떠도 그 창이 같은 click에 닫히지 않아요
  let tap = null, tapAt = 0;
  canvas.addEventListener('pointerdown', e => {
    if (mode === 'game' && !freeGame()) { tap = null; if (e.isPrimary && e.button === 0) runner.tap(e.clientX, e.clientY); return; }   // 게임은 누르는 순간 바로 (길고양이 찾기는 끌기와 구분해요)
    tap = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null; tapAt = 0;
  });
  canvas.addEventListener('pointerup', e => {
    if (!tap || e.pointerId !== tap.id) return;
    if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10 && performance.now() - tap.t < 450) tapAt = performance.now();
    tap = null;
  });
  canvas.addEventListener('click', e => { if (tapAt && performance.now() - tapAt < 700) { tapAt = 0; onTap(e.clientX, e.clientY); } });
  function onTap(x, y){
    if (freeGame()) { runner.tap(x, y); return; }
    if (mode === 'street') { streetTap(x, y); return; }
    if ((mode === 'room' || mode === 'inside') && social && social.decorActive()) { social.decorTap(x, y); return; }   // 꾸미는 중: 소품 고르기·옮기기
    if ((mode === 'room' || mode === 'inside') && stage.on) { stage.tap(x, y); return; }
    if (mode !== 'explore' || rig.flying()) return;
    if (online) { const k = online.pick(x, y); if (k) { online.openProfile(k); return; } }   // 다른 사람 캐릭터 → 프로필 카드
    const ray = rig.ray(x, y), hit = complex.pick(ray), ph = places.pick(ray);
    if (ph && (!hit || ph.dist < hit.dist)) { openPlace(ph.place); return; }   // 장소 (관리사무소·경비실 …)
    if (!hit) return;
    if (hit.i >= 0 && FH * rig.pxPerM() >= 14) {   // 창문이 손가락으로 누를 만큼 크면 그 집 (작으면 먼저 그 동으로 가까이)
      if (hit.i < N) openResident(residents[hit.i]); else showVacancy(hit.i);
      return;
    }
    rig.flyTo(dongState(hit.d));   // 멀리서 건물을 누르면 그 동으로 날아가요
    if (!doorTold) { doorTold = true; setTimeout(() => toast('🚪 ' + (hit.d + 1) + '동 아래 \'들어가기\'를 누르면 동 안으로 들어가요', 2800), 700); }
  }
  let doorTold = false;
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (sheetOpen()) closeSheet(); else if (mode === 'street') leaveStreet(); else if (mode === 'room' && social && social.decorActive()) social.cancelDecor(); else if (mode === 'room') { if (stage.looking()) toggleLook(); else leaveRoom(); } else if (mode === 'inside' && social && social.decorActive()) social.cancelDecor(); else if (mode === 'inside') leaveInside(); else if (mode === 'game') runner.pause();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'game') runner.pause(); });   // 다른 앱으로 가면 저절로 멈춰요
  document.addEventListener('gesturestart', e => e.preventDefault());   // 아이폰: 화면 전체가 확대되지 않게

  /* ---------- 그리기 ---------- */
  const autoPerf = !navigator.webdriver || qs.has('autoperf');   // 자동 테스트 브라우저에선 화질을 그대로 둬요
  const perf = { n: 0, t0: 0, last: 0, step: 0 };
  const steps = [() => prMax > 1.5 && ((prMax = 1.5), true), () => bloom.enabled && ((bloom.enabled = false), true), () => prMax > 1 && ((prMax = 1), true)];
  function downgrade(){ while (perf.step < steps.length) if (steps[perf.step++]()) { resize(); return; } }
  function perfSample(ms){
    if (!autoPerf) return;
    if (!perf.last || ms - perf.last > 150) { perf.t0 = ms; perf.n = 0; }   // 쉬었다 다시 움직이면 새로 재요
    perf.last = ms; perf.n++;
    if (perf.n >= 45) { const fps = (perf.n - 1) * 1000 / Math.max(1, ms - perf.t0); perf.t0 = ms; perf.n = 1; if (fps < 40) downgrade(); }   // 프레임이 떨어지면 화질을 한 단계씩 낮춰요
  }
  function render(){
    if (stage.on) {   // 실내 (방·편의점): 원근 카메라 + 그림자
      rp.scene = stage.scene; rp.camera = stage.cam;
      const b = stage.set.bloom || {};
      bloom.strength = b.strength ?? .5; bloom.radius = b.radius ?? .55; bloom.threshold = b.threshold ?? .92;
      renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = stage.set.exposure ?? 1;   // 실내는 밝은 곳이 하얗게 타지 않게 부드럽게
      if (stage.takeShadow()) renderer.shadowMap.needsUpdate = true;
      guard.enabled = true; grade.enabled = true; grade.uniforms.aspect.value = W / H; grade.uniforms.amount.value = stage.set.grade ?? 1;
    } else {
      rp.scene = scene; rp.camera = mode === 'street' ? street.cam : rig.cam;
      guard.enabled = false; grade.enabled = false;
      renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1;   // 단지는 릴스와 똑같은 색
      bloom.strength = bloomFor(N, complex.winTotal, mode === 'street' ? .35 : Math.pow(clamp(rig.H0 / rig.cam.zoom / wideH, .12, 1), .7));
      bloom.radius = .55; bloom.threshold = .95;
    }
    renderer.info.reset();
    composer.render();
  }
  let lastRender = 0;
  function frame(ms){
    requestAnimationFrame(frame);
    const t = ms / 1000;
    let active = rig.tick(t);
    if (stage.on && mode === 'room' && stage.set !== peopleSet) { peopleSet = stage.set; if (stage.set.setPeople) stage.set.setPeople(roomR && !roomR.model ? roomList : []); active = true; }
    if (stage.on) { if (stage.tick(t)) active = true; if (bld && mode === 'inside') bldNear(); }   // 실내에 있는 동안엔 단지는 쉬어요
    else if (mode === 'street') { if (street.tick(t)) active = true; if (complex.update(t, street.az())) active = true; streetNear(); }
    else { const c = rig.cam.position, T = rig.controls.target; if (complex.update(t, Math.atan2(c.x - T.x, c.z - T.z))) active = true; }
    if (online && online.tick(t, active)) active = true;    // 다른 사람 캐릭터가 움직이는 동안
    if (mode === 'game' && runner.tick(t)) active = true;   // 게임 중엔 매 장면 그려요
    if (!(active || needs || ms - lastRender > 90)) return;   // 가만히 있을 땐 1초에 10번쯤만 (다음 입주 자리 반짝임·구름)
    render();
    if (active) perfSample(ms); else perf.last = 0;
    lastRender = ms; needs = false;
    if (mode === 'explore' && (active || mapDirty)) {
      const ins = insets();
      minimap.draw(); places.updateLabels(rig, { x0: 0, x1: W, y0: ins.top, y1: ins.bottom }, true); doorLabels(ins); mapDirty = false;
    } else if (freeGame() && (active || mapDirty)) { minimap.draw(); mapDirty = false; }
  }

  // 🚪 동 현관 이름표: 멀면 🚪만, 가까우면 'n동 들어가기'
  function doorLabels(ins){
    const ppm = rig.pxPerM(), lv = ppm >= 26 ? 2 : 1;
    dongDoors.forEach((D, d) => {
      let show = lv;
      const s = rig.toScreen(D.a);
      const m = lv === 2 ? 52 : 18;   // 이름표가 화면 밖으로 잘리지 않게
      if (s.x < m || s.x > W - m || s.y < ins.top + 30 || s.y > ins.bottom - 4) show = 0;
      else if (complex.dongs[d] && !complex.dongs[d].g.visible) show = 0;
      else { const r = rig.ray(s.x, s.y), h = complex.pick(r); if (h && h.d !== d && h.dist < r.origin.distanceTo(D.a) - .2) show = 0; }   // 앞 동에 가려진 현관은 숨겨요
      if (show) D.el.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px) translate(-50%,-100%)';
      if (show !== D.lv) { D.lv = show; D.el.classList.toggle('off', !show); D.el.classList.toggle('dot', show === 1); }
    });
  }

  /* ---------- 시작 ---------- */
  let rz = 0;
  window.addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(resize); });
  resize();
  // 그림 준비 (불러오기 화면 뒤에서 한 번씩 그려 봐요 → 처음 방·편의점에 들어갈 때 끊기지 않게)
  await loadStep('창문에 불 켜는 중…', .48);
  rig.apply(wideState(AZ0)); rig.tick(nowS()); render();
  function warmUp(set, area){
    try { stage.show(set, area, nowS(), { intro: false }); stage.tick(nowS()); if (set.warm) set.warm(); renderer.compile(stage.scene, stage.cam); render(); }
    catch (e) { console.warn(e); }
  }
  await loadStep('집집마다 가구 들이는 중…', .66);
  { const r0 = residents[0] || { key: 'warm', id: 'warm', i: 0, jobList: [], hobList: [], jobL: '', hobL: '' };
    warmUp(buildRoomSet(r0, roomOpt(r0)), { top: 60, bottom: H - 260 }); stage.hide(); }
  const shopPlace = places.list.find(canEnter);
  if (shopPlace) {
    await loadStep(shopName() + ' 문 여는 중…', .84);
    shopSet = buildShopSet({ name: shopName(), town: CFG.name });
    warmUp(shopSet, { top: 60, bottom: H - 120 }); stage.detach();
  }
  /* ---------- 주민 기능 (Supabase · config.supabase 가 있을 때만 · ?mock 은 가짜 서버) ---------- */
  const net = createNet(CFG, { qs, residents, demoOn });
  if (net) {
    // 내 상태(my_status)를 받으면 셋에게 같이 나눠 줘요: 주민 기능 · 👤 계정 · 🟢 온라인 표시
    const statusAll = st => {
      if (!st || st.offline) return;
      myAva = st.account && st.account.animal ? { animal: st.account.animal, color: st.account.color } : null;
      social.setStatus(st); account.setStatus(st); online.setStatus(st); document.body.classList.toggle('acct', st.v === 2);
      ofDecorBtn();
      coins.refresh().then(() => { social.coinChanged(); return econ.refresh(); }).catch(() => {});   // 🪙 로그인·로그아웃·인증이 바뀌면 지갑도 새로
    };
    const openMyHouse = () => { const h = social.me && social.me().handle, r = h ? byKey.get(h) : null; if (r) { if (roomR === r && mode === 'room') social.enterDecor(); else openResident(r, () => social.enterDecor()); } else openModelHouse(); };
    coins = createCoins({ net, hooks: {
      handle: () => (social.me ? social.me().handle : null),
      account: () => (social.me ? social.me().account : null),
      openDecor: () => openMyHouse(),
      openModel: () => openModelHouse(),
      openGames: () => showSheet('sheet', gamesHTML()),
      openLogin: msg => account.openLogin(msg),
      isBlocked: pid => online.isBlocked(pid),
      econLine: () => (econ ? econ.walletLine() : ''),
      dot: () => !!(econ && econ.dot()),
      canTrade: () => !!(econ && econ.tradeReady()),
      trade: who => { if (econ) econ.openCompose(who); }
    } });
    // 💰 경제: 오늘 벌기 · 장터 · 오락실 · 👍 · 🪙 바닥 동전 (004_economy.sql)
    econ = createEcon({ net, hooks: {
      coins,
      handle: () => (social.me ? social.me().handle : null),
      isAdmin: () => qs.has('admin'),
      openStreet: () => { closeSheet(true); enterStreet(); },
      openGames: () => showSheet('sheet', gamesHTML()),
      openLogin: msg => account.openLogin(msg),
      isBlocked: pid => online.isBlocked(pid),
      people: () => (online ? online.people() : []),
      confetti: n => confetti(n),
      busy: () => mode === 'game' || mode === 'loading' || document.body.classList.contains('decor') || !!(social && social.decorActive && social.decorActive()),
      visitSomeone: () => {   // 아직 안 가 본 이웃 방 하나 (내 방 빼고 · 불 켜진 집)
        const mine = social.me && social.me().handle, list = residents.filter(r => r.key !== mine);
        if (!list.length) { toast('아직 이웃이 없어요'); return; }
        closeSheet(true); openResident(list[Math.floor(Math.random() * list.length)]);
      }
    } });
    let coinDay = '';
    const placeCoins = () => { const d = coinSlot(); if (d === coinDay) { street.coinSync(); return; } coinDay = d; street.setCoins(pickSpots(d), i => econ.picked(i), i => econ.pick(i).then(() => street.coinSync())); };
    // ⏰ 1시간마다 새 동전 (걷는 중에 시간이 바뀌면 새 자리)
    setInterval(() => { if (mode === 'street' && coinSlot() !== coinDay) { placeCoins(); stCoins(); econ.refresh(); } }, 20000);
    // 🚶 걷는 동안 오른쪽 위에 '오늘 주운 동전'
    let stLast = -1;
    const stCoins = () => {
      const el = $('stCoins'), es = econ.state(); if (!el) return;
      if (!es) { el.hidden = true; return; }
      let n = 0; for (let b = econ.picksNow(); b; b >>>= 1) n += b & 1;
      el.hidden = false; el.classList.toggle('all', n >= es.pick_n);
      el.innerHTML = n >= es.pick_n ? '🪙 다 주웠어요! · ' + (60 - new Date().getMinutes()) + '분 뒤 새 동전' : '🪙 동전 <b>' + n + '</b>/' + es.pick_n + ' <small>⏰ 1시간마다 새로</small>';
      if (stLast >= 0 && n > stLast) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
      stLast = n;
    };
    econ.onChange(() => { stCoins(); if (mode === 'street') placeCoins(); });
    placeCoins();
    social = createSocial({ net, CFG, residents, byKey, G, demoOn, coins, hooks: {
      canvas,
      toHouse: (r, v1) => toHouse(r, core, (stage.set && stage.set.base) || {}, (stage.set && stage.set.orig) || {}, v1),
      leaveModel: () => leaveRoom(),
      openGames: () => showSheet('sheet', gamesHTML()),
      status: st => statusAll(st),
      openLogin: msg => account.openLogin(msg),
      openSignup: () => account.openSignup(),
      isBlocked: id => online.isBlocked(id),
      block: info => online.block(info),
      room: () => (mode === 'room' && roomR && !roomR.model ? roomR : null),
      stage: () => stage,
      fitTag: () => fitTag(),
      openSearch: () => openSearch(),
      openResident: (r, after) => openResident(r, after),
      relayout: () => requestAnimationFrame(() => { if (mode === 'room' && stage.on) stage.setArea(roomArea(), true); }),
      // 같은 방을 다시 올려요 (꾸미는 중 · 저장 뒤) — 보던 방향 그대로
      // 🔑 관리사무소장실 (관리자만 꾸며요)
      office: () => (inOffice() ? { custom: officeCustom } : null),
      remountOffice: ({ custom, edit, keep }) => { if (!inOffice()) return; stage.show(makeOfficeSet({ custom, edit }), insideArea(), nowS(), { intro: false, keep }); needs = true; },
      unlook: () => { if (stage.on && stage.looking()) { stage.exitLook(nowS()); setLook(false); } },
      setOffice: c => { officeCustom = c && c.v === 1 ? c : null; officeAt = Date.now(); },
      remount: ({ custom, edit, keep, focus }) => { if (!roomR) return; const s = makeRoomSet(roomR, { ...roomOpt(roomR, custom), edit }); if (focus && s.focus) s.focus(focus); stage.show(s, roomArea(), nowS(), { intro: false, keep }); needs = true; }
    } });
    account = createAccount({ net, byKey, G, hooks: {
      status: st => statusAll(st),
      verify: () => social.startVerify(),
      openResident: r => openResident(r),
      openOffice: () => { const o = places.list.find(q => q.kind === 'office'); if (o) { if (mode !== 'explore') setMode('explore'); enterPlace(o); } },
      blocked: () => online.blocked()
    } });
    online = createOnline({ net, CFG, scene, rig, complex, G, residents, byKey, places, hooks: {
      mode: () => mode,
      room: () => (mode === 'room' && roomR && !roomR.model ? roomR : null),
      view: () => { const ins = insets(); return { x0: 0, x1: W, y0: ins.top, y1: ins.bottom }; },
      openResident: r => openResident(r),
      openLogin: msg => account.openLogin(msg),
      needs: () => { needs = true; },
      layout: () => requestAnimationFrame(() => { if (mode === 'home') startPano(rig.state().az); needs = true; }),
      blockChanged: () => social.blockChanged(),
      eye: () => (stage.on && stage.set && stage.set.walk ? stage.lookAt() : null),
      street: () => (mode === 'street' ? { ...street.pose(), az: street.az() } : null),   // 단지 걷는 중 → 내 발 자리   // 집 안을 걷는 중이면 그 자리를 보내요
      roomPeople: list => { roomList = list; peopleSet = null; },
      // 🏢 동 안: 보낼 자리 (단지에선 그 동 현관 앞 · 같은 층 사람에겐 복도 안 자리) · 같은 층 사람 받기
      bld: () => {
        if (!bld || mode !== 'inside' || !insidePlace || insidePlace.kind !== 'bld') return null;
        const b = complex.dongBox(bld.d), e = stage.lookAt();
        return { d: bld.d, f: bld.floor, gx: (b.min.x + b.max.x) / 2, gz: b.max.z + .8, ...(e ? { x: e.x, z: e.z, yaw: e.yaw } : {}) };
      },
      bldPeople: list => { bldList = list; if (bld && bld.set && bld.set.setPeople) bld.set.setPeople(list); },
      blockedRefresh: () => account.refreshBlocked(),
      shop: () => (shopPlace ? doorOf(shopPlace) : null),
      canTrade: () => !!(econ && econ.tradeReady()),
      trade: info => { if (econ) econ.openCompose(info); },
      realDemo: demoOn && net.kind === 'real'
    } });
    social.init().catch(e => console.warn(e));
    $('menuChat').hidden = false;
    if (qs.has('admin')) { $('adminBtn').hidden = false; setTimeout(() => social.openAdmin(), 600); }
    // ☁️ 계정으로 로그인했으면 기록을 서버에도 (js/game/save.js) — 익명·로그인 안 함이면 지금처럼 이 휴대폰에만
    cloud = createCloudSave({ net, store, onChange: ({ kind, changed, empty }) => {
      homeLabel();
      const sh = $('sheet');
      if (sh.classList.contains('on') && sh.querySelector('.spath')) sh.querySelector('.body').innerHTML = gamesHTML();   // 미션 화면이 열려 있으면 새로
      if (kind === 'out') setTimeout(() => toast('로그아웃해서 이 기기의 게임 기록을 비웠어요\n다시 로그인하면 돌아와요', 3200), 1600);   // '로그아웃했어요' 다음에
      else if ((kind === 'joined' || kind === 'switched') && changed && !empty) toast('☁️ 서버에 저장된 기록을 불러왔어요', 2600);
      else if (kind === 'joined' && !changed) toast('☁️ 이제 기록이 서버에도 저장돼요', 2400);
    } });
  }
  await loadStep('다 됐어요!', 1);
  const idQ = qs.get('id'), target = idQ ? byKey.get(idNorm(idQ)) : null;
  const playQ = qs.get('play'), playSt = playQ ? stageOf(playQ) : null;   // 친구 도전장 링크
  const officeQ = idQ && idNorm(idQ) === OWNER_ID ? places.list.find(q => q.kind === 'office') : null;
  if (officeQ) { setMode('explore'); rig.apply(wideState(AZ0)); hinted = true; enterPlace(officeQ); }
  else if (target) { setMode('explore'); rig.apply(wideState(AZ0)); roomPrev = wideState(AZ0); hinted = true; openResident(target); }
  else if (playSt) {
    stages.open(playSt.id); runner.setVs(playSt.id, parseInt(qs.get('vs'), 10) || 0);
    setMode('explore'); rig.apply(wideState(AZ0)); hinted = true;
    setTimeout(() => goGame(playSt.id), 350);
  }
  else { goHome(); if (idQ) toast('@' + idNorm(idQ) + ' 님 집을 아직 못 찾았어요'); }
  rig.tick(nowS()); render(); lastRender = performance.now();
  requestAnimationFrame(frame);
  requestAnimationFrame(() => { $('loading').classList.add('done'); });
  // 글꼴이 늦게 오면 옆벽 'N동' 글씨·이름표를 다시 그려요
  if (document.fonts && document.fonts.load) {
    Promise.all(['700', '900'].map(w => document.fonts.load(w + ' 40px Pretendard', '랜선아파트동호관리사무소경비실택배함분리수거장공원편의점놀이터헬스장축제입주민세대가되면문을열어요지금'))).then(() => {
      complex.dongs.forEach((D, d) => { D.label.material.map.dispose(); D.label.material.map = dongTexture((d + 1) + '동'); });
      places.refreshText();
      if (mode === 'room') fitTag();
      mapDirty = true; needs = true;
    }).catch(() => { /* 기본 글꼴로 */ });
  }

  Object.assign(window.GAME, {
    ready: true, N, demo: demoOn ? demo : 0,
    mode: () => mode,
    info: () => ({ flying: rig.flying(), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, pr: renderer.getPixelRatio(), bloom: bloom.enabled, mode, H: rig.H0 / rig.cam.zoom, wideH, az: rig.state().az, dongs: complex.ND, floors: complex.F.slice() }),
    state: () => rig.state(),
    winScreen: i => rig.toScreen(G.winWorld(i)),
    open: id => { const r = byKey.get(idNorm(id)); if (r) openResident(r); return !!r; },
    openAt: i => { const r = residents[i]; if (r) openResident(r); return r ? r.id : null; },
    explore: () => goExplore(),
    places: () => places.list.map(p => ({ id: p.id, kind: p.kind, name: p.name, s: rig.toScreen(p.anchor), c: rig.toScreen(p.box.getCenter(new THREE.Vector3())), label: p.lv })),
    openPlace: id => { const p = places.byId(id); if (p) openPlace(p); return !!p; },
    viewPlace: id => { const p = places.byId(id); if (p) { if (mode !== 'explore') setMode('explore'); rig.flyTo(placeState(p), .05); } return !!p; },
    startGame: id => startGame(id),
    game: () => ({ state: runner.state(), id: runner.game() && runner.game().id, score: runner.ctx.score, t: runner.ctx.t, target: games.parcel.target(), item: games.recycle.peek(), cats: runner.game() === games.cats ? games.cats.peek() : null, result: runner.result() }),
    goGame: id => goGame(id),
    stages: () => STAGES.map(st => ({ id: st.id, cleared: stages.cleared(st.id), unlocked: stages.unlocked(st.id) })),
    cloud: () => ({ on: !!cloud, active: !!(cloud && cloud.active()), owner: store.get('save.uid', null), best: STAGES.map(st => +store.get('best.' + st.id, 0) || 0), server: net && net.mockServer ? net.mockServer() : null }),
    mockAuth: on => { const r = net && net.mockAuth ? net.mockAuth(on) : null; if (account) account.refresh(); return r; },
    tap: (x, y) => onTap(x, y),
    inside: () => stage.info(),
    stage: () => stage,
    fire: id => stage.fire(id),
    enter: id => { const p = places.byId(id); if (p && canEnter(p)) { enterPlace(p); return true; } return false; },
    lookIn: () => toggleLook(),
    // 🏢 동 안 (자동 확인용): bld(동, 층) · bldInfo() · knock(u) · ride(층, 'elev'|'stairs') · stair() · near()
    bld: (d = 0, f = 0) => enterBuilding(d, f),
    bldInfo: () => (bld ? { d: bld.d, floor: bld.floor, units: bld.units.map(u => ({ name: u.name, key: u.key, lit: u.lit, me: u.me, lock: (lockCache.get(u.key) || {}).locked || false })), eye: stage.lookAt(), near: $('bdNear').hidden ? null : $('bdNear').textContent } : null),
    knock: u => knock(u),
    ride: (f, how = 'elev') => rideTo(f, how),
    elevator: () => openElevator(),
    stairs: () => openStairs(),
    kp: c => kpPress(c),
    lockMenu: () => openLockMenu(),
    lockSet: () => startLockSet(),
    street: pose => enterStreet(pose),
    streetOut: () => leaveStreet(),
    streetIn: () => street,
    back: () => (mode === 'inside' ? leaveInside() : leaveRoom()),
    social: () => social,
    coins: () => coins && coins.state(),
    econ: () => econ,
    model: () => openModelHouse(),
    online: () => online && online.info(),
    account: () => account && account.status(),
    look: (x, y, z, H) => rig.flyTo(rig.focus(new THREE.Vector3(x, y, z), W / 2, (insets().top + insets().bottom) / 2, H || 2.4, rig.state().az), .3)
  });
}
