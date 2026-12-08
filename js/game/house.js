/* 🏠 집 5단계 무대 — 원룸 → 넓은 원룸 → 복층 → 투룸 → 베란다 정원 (집 꾸미기 v2 · js/room-items.js)
   · main.js 가 꾸민 방이 v2 이면 myroom.js buildRoomSet 대신 이걸로 그려요 (릴스 방·예전 방은 그대로)
   · 밖에서 보기 = 인형의 집 (뒷벽·왼벽만 · 앞·오른쪽은 열려 있어요) · 공간(거실·다락·침실·베란다)으로 가까이 (focus)
   · 👀 방 안으로 = 내 눈높이 (앞·오른쪽 벽과 천장이 닫혀요) + 조이스틱으로 걸어 다녀요 (walk)
       가구·벽에 부딪혀요 · 사다리로 다락에 올라가요 · 침실 문 · 베란다 미닫이문
   · 같은 방에 놀러 온 사람 캐릭터도 보여요 (setPeople · js/game/online.js)
   좌표: 1m 단위 · 거실 뒷벽 z=-2 · 왼벽 x=-2 · 앞 끝 z=3 · 거실 오른쪽 끝 x=3(1단계)/5.5(2단계~) · 침실 z=3.1~6.6 · 베란다 x=5.6~7.5
   (2026-12-08 넓힌 집 · 치수는 js/room-items.js GEO · 예전 치수로 저장된 방은 upRoom2 가 옮겨요) */
import * as THREE from 'three';
import { C, kit, mat } from '../world/index.js';
import { bow } from '../world/decor.js';
import { winDeco } from '../reel-props.js';
import { upgrade, smat, canvasTex, textPlate, contactShadow, makeDust, makeShaft, disposeSet } from './interior.js';
import { windowView } from './winview.js';
import { wallpaperTex, floorTex, fairyLights } from './surfaces.js';
import { makeItem } from './items3d.js';
import { itemInfo, MAX_LV, ROOM2_ENUMS, ITEM_IDS, tidyRoom2, GEO } from '../room-items.js';
import { windowMask, drawClock, calendarTex } from './myroom.js';
import { avatarParts } from './avatar.js';
import { sfx } from './sfx.js';
import { openPiano, closePiano } from './piano.js';
import { personaOf, lineOf, boldify } from './persona.js';
import { esc } from './ui.js';

const PI = Math.PI, HP = PI / 2, deg = PI / 180;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const ease = x => x * x * (3 - 2 * x);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));

/* ---------- 집 치수 ---------- */
export const T = .16, H1 = 2.6, H3 = 3.7;
export const LOFT_Y = 2.05, LOFT_T = .12, LOFT_TOP = LOFT_Y + LOFT_T, LOFT_Z = -.1;   // 다락 바닥 (아래면 · 두께 · 윗면 · 앞 끝)
export const ZM = GEO.ZM, PART_Z = GEO.PART_Z, BED_Z1 = GEO.BED_Z1, GLASS_X = GEO.BAL_X0 - .06, BAL_X0 = GEO.BAL_X0, BAL_X1 = GEO.BAL_X1, BAL_Y = -.05;
const ZC = (ZM - 2) / 2, ZD = ZM + 2;   // 거실 깊이 가운데 · 깊이
const EYE = 1.22, LOFT_EYE = LOFT_TOP + .95, RAD = .16;   // 눈높이·몸 반지름 (2026-12-08 작게 · 방이 넓게 느껴지게)
const POV_KEY = 'lanseon-pov', ME_S = .62;   // 내 캐릭터·놀러 온 사람 크기 (집 안 · 가구보다 작게)   // 걷기 시점: '3' 내 캐릭터 뒤에서 (기본) · '1' 내 눈높이
const LAD = { x0: 3.02, x1: 3.68, xc: 3.35, zb: .55 };          // 사다리 (아래 끝 z=.55 → 위 끝 = 다락 앞 끝)
const DOOR_B = { x0: 2.75, x1: 3.65 };                          // 침실 문 (거실 ↔ 침실 벽)
const DOOR_G = { z0: 1.1, z1: 1.9 };                           // 베란다 미닫이문 (유리벽 앞쪽 · 사다리와 안 겹치게)
export function dims(lv){
  const XR = lv >= 2 ? GEO.XR2 : GEO.XR1, HM = lv >= 3 ? H3 : H1, ZF = lv >= 4 ? BED_Z1 : ZM, XMAX = lv >= 5 ? BAL_X1 : XR;
  return { lv, XR, HM, ZF, XMAX, loft: lv >= 3, bed: lv >= 4, bal: lv >= 5 };
}
// 공간 바닥 높이 · 천장 높이
export const floorAt = s => (s === 'loft' ? LOFT_TOP : s === 'bal' ? BAL_Y : 0);
export function ceilAt(d, s, x, z){
  if (s === 'main') return d.loft && z < LOFT_Z ? LOFT_Y : d.HM;
  if (s === 'loft') return d.HM;
  if (s === 'bed') return H1;
  return 2.45;   // 베란다 퍼걸러
}

/* ---------- 원래 방 배치 (js/reel-props.js buildRoom 과 같은 주사위 · 같은 자리) ---------- */
const LAYOUT = [
  { bed: [-1.3, -.95, 0], desk: [.85, -1.62, 0], lamp: [-.2, -1.7], win: .85, frame: ['L', .9], shelf: ['L', -.95], rug: [.55, .55] },
  { bed: [.8, -1.3, HP], desk: [-1.62, .55, HP], lamp: [-1.65, -1.65], win: -.75, frame: ['B', 1.0], shelf: ['L', .55], rug: [.3, .95] },
  { bed: [-.95, -1.3, HP], desk: [-1.62, .95, HP], lamp: [.45, -1.75], win: 1.15, frame: ['L', -.35], shelf: ['B', -.95], rug: [.75, .5] }
];
export function layoutOf(r, core){
  const rand = core ? core.rng(core.hash('reel-room|' + r.key)) : Math.random;
  const layout = Math.floor(rand() * 3), mirror = rand() < .5;
  return { L: LAYOUT[layout], mirror, P: (x, z) => (mirror ? [z, x] : [x, z]), rot: a => ((Math.round((mirror ? HP - a : a) / (PI / 4)) % 8) + 8) % 8 };
}
// 원래 방(댓글로 지어 준 방 · 예전 꾸민 방 v1) → 집 1단계 (꾸미기를 처음 열 때 · 예전 소품·색은 그대로 옮겨요)
//   base·orig = myroom.js buildRoomSet 의 set.base · set.orig · v1 = 예전에 꾸민 방 (없으면 null)
export function toHouse(r, core, base = {}, orig = {}, v1 = null){
  const lo = layoutOf(r, core), L = lo.L, items = [];
  const add = (k, s, [x, z], rr = 0, c = '') => items.push({ k, s, x, z, r: rr, c });
  add('bed', 'main', lo.P(L.bed[0], L.bed[1]), lo.rot(L.bed[2]));
  add('desk', 'main', lo.P(L.desk[0], L.desk[1]), lo.rot(L.desk[2]));
  add('lamp', 'main', lo.P(L.lamp[0], L.lamp[1]));
  const onWall = ([w, pos]) => (w === 'L' ? lo.P(-1.8, pos) : lo.P(pos, -1.8));
  add('shelf', 'main', onWall(L.shelf)); add('frame', 'main', onWall(L.frame));
  ((v1 ? v1.props : base.props) || []).forEach(p => {
    let k = p.k; if (!ITEM_IDS.includes(k)) k = String(k).split(':')[0];
    if (ITEM_IDS.includes(k) && itemInfo(k).set === 'prop') add(k, 'main', [+p.x || 0, +p.z || 0], (p.r | 0) % 8);
  });
  const c = Object.assign({}, base, orig, v1 || {});
  const ok = (k, v, def) => (ROOM2_ENUMS[k].includes(v) ? v : def);
  return tidyRoom2({ v: 2, lv: 1,
    paper: ok('paper', c.paper, 'plaster'), wall: ok('wall', c.wall, 'cream'), floor: ok('floor', c.floor, 'wood'), floorc: ok('floorc', c.floorc, 'brown'),
    paper2: ok('paper2', c.paper, 'plaster'), wall2: ok('wall2', c.wall, 'cream'), floor2: 'carpet', floorc2: ok('floorc2', c.floorc === 'lilac' ? 'cream' : 'lilac', 'lilac'),
    rug: ok('rug', c.rug, 'round'), rugc: ok('rugc', c.rugc, 'orange'), bed: ok('bed', c.bed, 'orange'), curtain: ok('curtain', c.curtain, 'coral'),
    fairy: v1 ? !!v1.fairy : true, fairyc: ok('fairyc', c.fairyc, 'mix'), lamp: ok('lamp', c.lamp, 'warm'), win: ok('win', c.win, 'none'), winc: ok('winc', c.winc, 'coral'),
    view: 'sunset', items });
}

/* ---------- 아이템 자리 ---------- */
// 바닥에 차지하는 자리 (45도 돌리면 넉넉한 네모)
export function footOf(p, info){
  let hw = info.w / 2, hd = info.d / 2;
  const q = ((p.r | 0) % 4 + 4) % 4;
  if (q === 2) [hw, hd] = [hd, hw];
  else if (q % 2) { const m = (hw + hd) * .7071; hw = hd = m; }
  return { x0: p.x - hw, x1: p.x + hw, z0: p.z - hd, z1: p.z + hd };
}
const inFoot = (f, x, z, pad = 0) => x > f.x0 - pad && x < f.x1 + pad && z > f.z0 - pad && z < f.z1 + pad;
// 벽 아이템 높이 (가운데) · top 이 붙은 건 천장에서 내려와서
const WALL_Y = { shelf: 1.75, frame: 1.5, stockings: 1.25, xwreath: 1.65, xbell: 1.75, hmirror: 1.45, neonheart: 1.75, cupshelf: 1.5, menuboard: 1.45, poster: 1.55, birdhouse: 1.45, spicerack: 1.5, pots: 1.75, bmirror: 1.5, towel: 1.15, vinylwall: 1.55, wclock: 1.85 };
const WALL_TOP = { garland: .32, starlights: .38, rgbbar: .22, flagline: .3 };
// 벽 아이템이 붙는 벽: [축, 벽 면 좌표, 돌림]
function wallsFor(d, s){
  if (s === 'bed') return [['x', -2, HP]];
  if (s === 'bal') return [['x', GLASS_X + .05, HP]];
  return [['z', -2, 0], ['x', -2, HP]];
}

/* ---------- 앉을 수 있는 가구 (👀 방 안에서 누르면 앉아요) ----------
   y 앉는 높이 · z 앉는 자리(가구 가운데에서 앞쪽 +) · xs 자리 여럿 · back 뒤를 보고 앉기(책상 의자·피아노 의자) */
const SEATS = {
  sofa: { y: .46, z: .05, xs: [-.38, .38] }, hsofa: { y: .46, z: .05, xs: [-.4, .4] }, bed: { y: .52, z: .35, xs: [0] },
  desk: { y: .46, z: .62, x: -.15, back: true }, armchair: { y: .45, z: .06 }, dchair: { y: .49, z: 0 }, campchair: { y: .42, z: .02 },
  stump: { y: .42, z: 0 }, gchair: { y: .5, z: 0 }, rattan: { y: .42, z: .05 }, bowchair: { y: .45, z: 0 }, beanbag: { y: .4, z: .05 },
  gbench: { y: .45, z: 0, xs: [-.35, .35] }, upiano: { y: .5, z: .52, back: true }, hammock: { y: .62, z: 0, xs: [-.4, .4] }, trunk: { y: .5, z: 0 }
};
// 누르면 반응하는 것 (말풍선 · 소리 · 음표) — 방 밖에서도 돼요
const REACT = {
  petcat: ['🐈 <b>골골골…</b> 기분 좋은 고양이', 'meow'], petdog: ['🐕 <b>멍멍!</b> 꼬리 흔들흔들', 'woof'],
  upiano: ['🎹 <b>도미솔도~</b>', 'piano', 1], drumkit: ['🥁 <b>둥 탁!</b>', 'drum', 1], jukebox: ['📻 <b>신나는 노래</b> 틀었어요', 'tune', 1],
  turntable: ['💿 <b>레코드</b> 돌아가는 중', 'tune', 1], phono: ['📯 <b>옛날 노래</b> 흘러나와요', 'tune', 1], speaker: ['📢 <b>쿵짝쿵짝</b>', 'drum', 1],
  eguitar: ['🎸 <b>지잉~</b>', 'piano', 1], cello: ['🎻 <b>둥~</b> 낮은 소리', 'piano', 1], radio: ['📻 <b>오늘의 날씨</b>: 노을 맑음', 'tune', 1], musicbox: ['🎠 <b>딩동댕~</b>', 'chime', 1],
  fridge: ['🧊 <b>시원한 우유</b>가 있어요', 'pop'], stove: ['🍳 <b>보글보글</b> 찌개 끓는 중', 'bubble'], ksink: ['🚰 <b>뽀득뽀득</b> 설거지 끝', 'bubble'],
  mwave: ['📦 <b>띵!</b> 데우기 끝', 'ding'], toaster: ['🍞 <b>톡!</b> 빵이 구워졌어요', 'pop'], kettle: ['🫖 <b>삐~</b> 물이 끓었어요', 'ding'],
  tub: ['🛁 <b>거품 목욕</b> 준비 완료', 'bubble'], laundry: ['🫧 <b>빨래</b> 돌아가는 중', 'bubble'], duck: ['🐤 <b>꽥!</b>', 'pop'],
  aquarium: ['🐠 물고기 <b>밥</b> 줬어요', 'bubble'], hamster: ['🐹 <b>도도도도</b> 열심히 달려요', 'tick'], birdcage: ['🐦 <b>짹짹!</b>', 'chime'],
  campfire: ['🔥 <b>마시멜로</b> 굽는 중', 'pop'], fireplace: ['🔥 <b>따뜻해요</b>', 'pop'], globe: ['🌐 <b>빙그르르</b> 어디 갈까요?', 'tick'],
  grandclock: [() => '🕰️ 지금 <b>' + hhmm() + '</b> · 댕~', 'chime'], wclock: [() => '⏰ 지금 <b>' + hhmm() + '</b>', 'tick'],
  arcade: ['🕹️ <b>최고 점수 도전!</b>', 'coin'], claw: ['🧸 <b>아깝다!</b> 다시 한 번?', 'fail'], gacha: ['🎰 <b>캡슐</b> 데구르르', 'coin'],
  scope: ['🔭 <b>별</b>이 잘 보여요', 'chime'], camptent: ['⛺ <b>아늑해요</b>', 'pop'], fountain: ['⛲ <b>졸졸졸</b>', 'bubble']
};
const hhmm = () => { const d = new Date(); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
const INSTR = { upiano: 'piano', gpiano: 'piano', drumkit: 'drum' };   // 🎹 누르면 직접 쳐요 (piano.js)
const PETS = { petcat: .45, petdog: .55 };
// 🧸 아이템 움직임 (k = 0 → 1 · 끝나면 제자리) — persona.js 넷째 칸
const MOTION_DUR = { bounce: .55, hop: .6, spin: .9, wiggle: .7, squash: .5, sway: 1.2, pulse: .9, nod: .6, shake: .5, float: 1.4 };
function motion(kind, k, g, u){
  const e = Math.sin(PI * k) * (1 - k * .4), s0 = u.s0;
  g.scale.setScalar(s0); g.position.y = u.y0; g.rotation.set(u.rx0, u.ry0, u.rz0);
  if (kind === 'hop') { g.position.y = u.y0 + .32 * Math.sin(PI * k); g.scale.set(s0 * (1 - .08 * e), s0 * (1 + .1 * e), s0 * (1 - .08 * e)); }
  else if (kind === 'spin') g.rotation.y = u.ry0 + PI * 2 * (1 - Math.pow(1 - k, 3));
  else if (kind === 'wiggle') g.rotation.y = u.ry0 + .28 * Math.sin(k * PI * 6) * (1 - k);
  else if (kind === 'squash') g.scale.set(s0 * (1 + .14 * e), s0 * (1 - .2 * e), s0 * (1 + .14 * e));
  else if (kind === 'sway') g.rotation.z = u.rz0 + .12 * Math.sin(k * PI * 4) * (1 - k);
  else if (kind === 'pulse') g.scale.setScalar(s0 * (1 + .1 * Math.abs(Math.sin(k * PI * 3)) * (1 - k)));
  else if (kind === 'nod') g.rotation.x = u.rx0 + .14 * Math.sin(k * PI * 2) * (1 - k);
  else if (kind === 'shake') { g.rotation.z = u.rz0 + .06 * Math.sin(k * PI * 14) * (1 - k); g.position.y = u.y0 + .02 * Math.abs(Math.sin(k * PI * 7)) * (1 - k); }
  else if (kind === 'float') { g.position.y = u.y0 + .22 * Math.sin(PI * k); g.rotation.y = u.ry0 + .3 * Math.sin(k * PI * 2); }
  else g.scale.setScalar(s0 * (1 + .22 * e));
}   // 돌아다니는 반려동물 (빠르기)
// 스스로 빛나는 아이템 → 작은 불빛 (방마다 4개까지 · 불은 일렁여요)
const GLOW = { chandelier: ['#ffd98f', 2.4, -.5, 0], campfire: ['#ff7a45', 2.6, .35, 1], fireplace: ['#ff7a45', 2.4, .5, 1], lantern: ['#ffcf7a', 1.1, .14, 0], aquarium: ['#a9c4ff', 1.0, .85, 0], jukebox: ['#ffc061', 1.0, 1.0, 0] };

/* ---------- 러그 모양 ---------- */
function rugShape(kind){
  const s = new THREE.Shape();
  if (kind === 'heart') {
    s.moveTo(0, -.75); s.bezierCurveTo(-1.05, -.05, -.62, .78, 0, .32); s.bezierCurveTo(.62, .78, 1.05, -.05, 0, -.75);
  } else if (kind === 'star') {
    for (let i = 0; i < 10; i++) { const a = -HP + i * PI / 5, r = i % 2 ? .42 : .95; i ? s.lineTo(Math.cos(a) * r, -Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, -Math.sin(a) * r); }
  } else if (kind === 'cloud') {
    s.moveTo(-.95, -.3);
    [[-.55, .22, .42], [0, .42, .48], [.55, .22, .42]].forEach(([x, y, r]) => s.absarc(x, y, r, PI * .95, PI * .05, true));
    s.absarc(.85, -.15, .28, HP, -HP, true); s.lineTo(-.85, -.43); s.absarc(-.85, -.15, .28, -HP, -PI * 1.5, true);
  }
  return s;
}
function buildRug(parent, kind, hex, x, z, rot){
  if (kind === 'none') return;
  const g = new THREE.Group(); g.position.set(x, .012, z); g.rotation.y = rot; parent.add(g);
  const K = kit(g);
  if (kind === 'round') K.c(hex, .9, .02, 0, 0, 0, 0, 0, 0, 22);
  else if (kind === 'rect') { K.b(hex, 1.9, .02, 1.35); K.b(C.cream, 1.6, .022, .08, 0, 0, .45); K.b(C.cream, 1.6, .022, .08, 0, 0, -.45); }
  else if (kind === 'rainbow') {
    [[C.coral, .95], [C.gold, .78], [C.lg, .61], [C.blue, .44], [C.cream, .27]].forEach(([c, r], i) => K.ct(c, r, r, .02 + i * .002, 0, i * .002, 0, 0, 0, 0, 24));
  } else {
    const geo = new THREE.ExtrudeGeometry(rugShape(kind), { depth: .02, bevelEnabled: false, curveSegments: 10 });
    const m = new THREE.Mesh(geo, mat(hex)); m.rotation.x = -HP; m.userData.ownGeo = true; g.add(m);
    const geo2 = new THREE.ExtrudeGeometry(rugShape(kind), { depth: .022, bevelEnabled: false, curveSegments: 10 });
    const m2 = new THREE.Mesh(geo2, mat(C.cream)); m2.rotation.x = -HP; m2.scale.setScalar(.82); m2.position.y = .001; m2.userData.ownGeo = true; g.add(m2);
    const m3 = new THREE.Mesh(geo, mat(hex)); m3.rotation.x = -HP; m3.scale.setScalar(.7); m3.position.y = .002; g.add(m3);
  }
  g.traverse(o => { if (o.isMesh) o.userData.flat = true; });
}

/* ---------- 창문 ---------- */
function buildWindow(parent, w, cu, seed){
  const g = new THREE.Group(); g.position.set(w.x, w.y, w.z); g.rotation.y = w.ry; parent.add(g);
  const K = kit(g), s = w.s;
  K.b(C.mold, 1.15 * s, .95 * s, .06);
  const view = new THREE.Mesh(new THREE.PlaneGeometry(1.0 * s, .8 * s), windowView(seed, cu.view));
  view.position.set(0, 0, .036); view.userData.keep = true; view.userData.ownMat = true; view.userData.ownGeo = true; view.userData.noPick = true;
  g.add(view);
  K.b(C.mold, .05, .82 * s, .07, 0, 0, .03); K.b(C.mold, 1.0 * s, .05, .07, 0, 0, .03);
  K.b(C.mold, 1.25 * s, .06, .16, 0, -.5 * s, .06);
  const curtK = C[cu.curtain] || C.coral;
  const curtains = [K.b(curtK, .28 * s, 1.15 * s, .05, -.66 * s, -.02, .07), K.b(curtK, .28 * s, 1.15 * s, .05, .66 * s, -.02, .07)];
  curtains.forEach(c => { c.userData.x0 = c.position.x; c.userData.sx0 = c.scale.x; });
  K.b(C.gray, 1.6 * s, .03, .03, 0, .58 * s, .08);
  const winC = C[cu.winc] || C.coral;
  if (!w.small) {
    if (cu.win === 'ribbon') { bow(K.sub(0, .6, .12), 1.6, winC); bow(K.sub(-.66, .3, .11), .8, winC); bow(K.sub(.66, .3, .11), .8, winC); }
    else if (cu.win && cu.win !== 'none') winDeco(K, cu.win, winC);
  }
  return { g, view, curtains, w };
}

/* ---------- 캐릭터 (같은 방에 놀러 온 사람) ---------- */
const SPH = new THREE.IcosahedronGeometry(1, 1), CONE = new THREE.ConeGeometry(1, 1, 8);
export function buildAvatar(animal, color){
  const g = new THREE.Group(), { sph, cone } = avatarParts(animal, color);
  const put = (geo, [x, y, z, sx, sy, sz, c, rz = 0, rx = 0]) => { const m = new THREE.Mesh(geo, smat(c, { rough: .7 })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, 0, rz); m.castShadow = true; g.add(m); };
  sph.forEach(p => put(SPH, p)); cone.forEach(p => put(CONE, p));
  g.scale.setScalar(.82);
  return g;
}

/* =====================================================================
   집 무대 만들기
   r: 주민 · opt: { core, unit, dayNo, first, custom(v2), edit, onPerson(p) }
   ===================================================================== */
export function buildHouseSet(r, opt = {}){
  const core = opt.core, cu = opt.custom, d = dims(cu.lv), lo = layoutOf(r, core);
  const seedOf = k => (core ? core.hash(k + '|' + r.key) : Math.floor(Math.random() * 1e9));
  const root = new THREE.Group(), house = new THREE.Group(); root.add(house);
  const K = kit(house);
  const ownTex = [];
  const { XR, HM, ZF, XMAX } = d;
  const woodC = [C.brown, C.mold, C.cream, C.dark][seedOf('wood') % 4], chairC = [C.orange, C.gold, C.dark, C.green, C.plum][seedOf('chair') % 5];

  /* ---------- 바닥 · 받침 ---------- */
  const big = [];   // 그림자는 받기만 하는 큰 판
  const slab = (c, w, h, dd, x, y, z) => { const m = K.b(c, w, h, dd, x, y, z); big.push(m); return m; };
  const mainW = XR + 2;
  const fMain = slab(C[cu.floorc] || C.brown, mainW, .12, ZD, (XR - 2) / 2, -.06, ZC);
  slab(C.mold, mainW + .16, .34, ZD + .16, (XR - 2) / 2 - .08, -.29, ZC - .08); slab(C.gray, mainW + .16, .06, ZD + .16, (XR - 2) / 2 - .08, -.49, ZC - .08);
  let fBed = null, fBal = null;
  if (d.bed) {
    fBed = slab(C[cu.floorc2] || C.lilac, mainW, .12, BED_Z1 - PART_Z + .1, (XR - 2) / 2, -.06, (PART_Z + BED_Z1) / 2 - .05);
    slab(C.mold, mainW + .16, .34, BED_Z1 - PART_Z + .08, (XR - 2) / 2 - .08, -.29, (PART_Z + BED_Z1) / 2 + .04); slab(C.gray, mainW + .16, .06, BED_Z1 - PART_Z + .08, (XR - 2) / 2 - .08, -.49, (PART_Z + BED_Z1) / 2 + .04);
  }
  if (d.bal) {
    fBal = slab(C.brown, BAL_X1 - BAL_X0 + .06, .1, ZD + .16, (BAL_X0 + BAL_X1) / 2 - .03, BAL_Y - .05, ZC - .08);
    slab(C.mold, BAL_X1 - BAL_X0 + .06, .3, ZD + .16, (BAL_X0 + BAL_X1) / 2 - .03, -.25, ZC - .08); slab(C.gray, BAL_X1 - BAL_X0 + .06, .06, ZD + .16, (BAL_X0 + BAL_X1) / 2 - .03, -.43, ZC - .08);
  }

  /* ---------- 벽 (뒷벽 · 왼벽 = 늘 보여요) ---------- */
  const wallsMain = [], wallsBed = [];
  const wall = (list, w, h, dd, x, y, z) => { const m = K.b(C[list === wallsBed ? cu.wall2 : cu.wall] || C.cream, w, h, dd, x, y, z); m.userData.wlen = Math.max(w, dd); m.userData.wh = h; m.userData.wy0 = y - h / 2; list.push(m); big.push(m); return m; };
  wall(wallsMain, mainW + .16, HM, T, (XR - 2) / 2 - .08, HM / 2, -2 - T / 2);
  wall(wallsMain, T, HM, (d.bed ? PART_Z : ZM) + 2, -2 - T / 2, HM / 2, (d.bed ? PART_Z : ZM) / 2 - 1);
  if (d.bed) wall(wallsBed, T, H1, BED_Z1 - PART_Z, -2 - T / 2, H1 / 2, (PART_Z + BED_Z1) / 2);
  // 걸레받이 · 벽 윗면
  const trims = [];   // 벽을 숨길 때 같이 숨겨요 ([모양, 바깥 방향 x, z])
  trims.push([K.b(C.mold, mainW, .1, .04, (XR - 2) / 2, .05, -1.98), 0, -1], [K.b(C.mold, .04, .1, (d.bed ? BED_Z1 : ZM) + 2, -1.98, .05, ((d.bed ? BED_Z1 : ZM) - 2) / 2), -1, 0]);
  trims.push([K.b(C.mold, mainW + .16, .04, .2, (XR - 2) / 2 - .08, HM + .02, -2.08), 0, -1]);
  trims.push([K.b(C.mold, .2, .04, (d.bed ? PART_Z : ZM) + 2, -2.08, HM + .02, ((d.bed ? PART_Z : ZM) - 2) / 2), -1, 0]);
  if (d.bed) trims.push([K.b(C.mold, .2, .04, BED_Z1 - PART_Z, -2.08, H1 + .02, (PART_Z + BED_Z1) / 2), -1, 0]);
  if (d.bal) {   // 베란다 뒤 낮은 벽 + 난간 · 퍼걸러
    K.b(C.cream, BAL_X1 - BAL_X0 + .2, 1.1, T, (BAL_X0 + BAL_X1) / 2 + .02, .5, -2 - T / 2);
    K.b(C.mold, BAL_X1 - BAL_X0 + .24, .05, .22, (BAL_X0 + BAL_X1) / 2 + .02, 1.07, -2.08);
  }

  /* ---------- 다락 (3단계~) · 사다리 ---------- */
  let ladderG = null;
  if (d.loft) {
    const lz0 = -2, lz1 = LOFT_Z, ld = lz1 - lz0;
    const lf = slab(C[cu.floorc] || C.brown, mainW, LOFT_T, ld, (XR - 2) / 2, LOFT_Y + LOFT_T / 2, (lz0 + lz1) / 2);
    lf.userData.loftFloor = true;
    K.b(C.mold, mainW, .1, .05, (XR - 2) / 2, LOFT_Y - .03, lz1 + .02);   // 다락 앞 끝 테두리
    // 난간 (사다리 자리는 비워요)
    const rail = (x0, x1) => {
      const len = x1 - x0; if (len < .1) return;
      K.b(woodC === C.cream ? C.brown : woodC, len, .05, .06, (x0 + x1) / 2, LOFT_TOP + .82, lz1 - .03);
      K.b(woodC === C.cream ? C.brown : woodC, len, .03, .04, (x0 + x1) / 2, LOFT_TOP + .45, lz1 - .03);
      for (let x = x0 + .02; x <= x1; x += .5) K.b(woodC === C.cream ? C.brown : woodC, .05, .84, .05, x, LOFT_TOP + .42, lz1 - .03);
      K.b(woodC === C.cream ? C.brown : woodC, .05, .84, .05, x1 - .02, LOFT_TOP + .42, lz1 - .03);
    };
    rail(-2, LAD.x0 - .02); rail(LAD.x1 + .02, XR);
    // 사다리 (아래 z=.55 → 위 = 다락 앞 끝)
    ladderG = new THREE.Group(); house.add(ladderG);
    const LK = kit(ladderG), dz = LAD.zb - lz1, dy = LOFT_TOP + .9, len = Math.hypot(dz, dy), ang = Math.atan2(dz, dy);
    [LAD.x0 + .06, LAD.x1 - .06].forEach(x => LK.b(C.brown, .06, len, .07, x, dy / 2, lz1 + dz / 2, -ang, 0, 0));
    for (let i = 1; i < 9; i++) { const k = i / 9; LK.c(C.mold, .022, LAD.x1 - LAD.x0 - .1, LAD.xc, dy * k, LAD.zb - dz * k, 0, 0, HP, 8); }
  }

  /* ---------- 침실 벽 (4단계~) — 밖에서 볼 땐 낮게, 방 안에선 끝까지 ---------- */
  const partLow = 1.0;
  if (d.bed) {
    const pw = (x0, x1) => { if (x1 - x0 < .05) return; wall(wallsMain, x1 - x0, partLow, T, (x0 + x1) / 2, partLow / 2, PART_Z); K.b(C.mold, x1 - x0, .04, T + .04, (x0 + x1) / 2, partLow + .02, PART_Z); };
    pw(-2, DOOR_B.x0); pw(DOOR_B.x1, XR);
    K.b(C.mold, .08, partLow, T + .06, DOOR_B.x0 - .04, partLow / 2, PART_Z); K.b(C.mold, .08, partLow, T + .06, DOOR_B.x1 + .04, partLow / 2, PART_Z);
  }

  /* ---------- 베란다 유리벽 · 난간 (5단계) ---------- */
  if (d.bal) {
    const gh = HM - .1, dw = DOOR_G.z1 - DOOR_G.z0, dc = (DOOR_G.z0 + DOOR_G.z1) / 2;
    [[-2, DOOR_G.z0], [DOOR_G.z1, ZM]].forEach(([z0, z1]) => { K.b('~' + C.blue, .03, gh, z1 - z0, GLASS_X, gh / 2, (z0 + z1) / 2); });
    K.b('~' + C.blue, .03, gh - 2.16, dw, GLASS_X, (2.16 + gh) / 2, dc);                                 // 문 위 유리
    K.b('~' + C.blue, .03, 2.1, dw, GLASS_X + .06, 1.05, DOOR_G.z0 - dw / 2 + .02);                      // 열린 문짝 (옆 유리 앞으로 밀려 있어요)
    K.b(C.mold, .05, 2.1, .04, GLASS_X + .06, 1.05, DOOR_G.z0 - dw + .04); K.b(C.gold, .04, .14, .03, GLASS_X + .1, 1.0, DOOR_G.z0 - .02);
    [-2, -.45, DOOR_G.z0, DOOR_G.z1, ZM].forEach(z => K.b(C.mold, .08, HM, .06, GLASS_X, HM / 2, z));
    K.b(C.mold, .1, .08, ZD + .1, GLASS_X, HM - .04, ZC); K.b(C.mold, .1, .06, ZD + .1, GLASS_X, .03, ZC); K.b(C.mold, .1, .06, dw + .06, GLASS_X, 2.13, dc);
    // 난간 (바깥 x=BAL_X1 · 옆 z=-2 · 앞 z=ZM)
    const rw = C.cream;
    K.b(rw, .08, .06, ZD + .08, BAL_X1 - .04, 1.02, ZC); K.b('~' + C.blue, .02, .86, ZD, BAL_X1 - .06, .55, ZC);
    for (let z = -2; z <= ZM + .01; z += 1) K.b(rw, .07, 1.04, .07, BAL_X1 - .04, .5, z);
    K.b(rw, BAL_X1 - BAL_X0, .06, .08, (BAL_X0 + BAL_X1) / 2, 1.02, ZM - .02); K.b('~' + C.blue, BAL_X1 - BAL_X0, .86, .02, (BAL_X0 + BAL_X1) / 2, .55, ZM - .04);
    // 난간 화분 (꽃)
    [-1.1, .9, 2.3].forEach((z, i) => {
      const bx = K.sub(BAL_X1 - .04, 1.05, z);
      bx.b(C.brown, .2, .16, .8, 0, .08, 0);
      for (let k = 0; k < 6; k++) { const zz = -.32 + k * .13; bx.s(C.lg, .06, 0, .18, zz, 1, .8, 1); bx.s([C.coral, C.gold, C.pale, C.peach][(k + i) % 4], .04, (k % 2 ? .03 : -.03), .24, zz); }
    });
    // 퍼걸러 (행잉 아이템을 걸어요)
    [-1.4, -.1, 1.2, 2.5].forEach(z => K.b(C.brown, BAL_X1 - BAL_X0 + .1, .07, .07, (BAL_X0 + BAL_X1) / 2, 2.48, z));
    K.b(C.brown, .08, .08, ZD, BAL_X1 - .05, 2.53, ZC); K.b(C.brown, .07, 2.5, .07, BAL_X1 - .04, 1.25, -1.98); K.b(C.brown, .07, 2.5, .07, BAL_X1 - .04, 1.25, ZM - .02);
  }

  /* ---------- 창문 ---------- */
  const wins = [];
  const W1 = lo.mirror ? { x: -1.99, z: lo.L.win, ry: HP } : { x: lo.L.win, z: -1.99, ry: 0 };
  const wdefs = [{ ...W1, y: 1.55, s: 1 }];
  if (d.lv >= 2) wdefs.push({ x: 4.0, y: 1.55, z: -1.99, ry: 0, s: 1 });
  if (d.lv >= 2 && !lo.mirror) wdefs.push({ x: -1.99, y: 1.55, z: 1.6, ry: HP, s: 1 });
  if (d.loft) wdefs.push({ x: lo.mirror ? 1.1 : -.6, y: LOFT_TOP + .88, z: -1.99, ry: 0, s: .62, small: true });
  if (d.bed) wdefs.push({ x: -1.99, y: 1.55, z: (PART_Z + BED_Z1) / 2, ry: HP, s: 1 });
  const vseed = seedOf('view');
  wdefs.forEach((w, i) => wins.push(buildWindow(house, w, cu, vseed + i * 131)));

  /* ---------- 러그 ---------- */
  const rugP = d.lv >= 2 ? [1.6, .9] : lo.P(lo.L.rug[0] + .3, lo.L.rug[1] + .3);
  buildRug(house, cu.rug, C[cu.rugc] || C.orange, rugP[0], rugP[1], 0);

  /* ---------- 아이템 ---------- */
  const lampHex = C[cu.lamp] || C.warm;
  const placed = [], ticks = [], lamps = [], solids = [];
  const pedestals = new THREE.Group(); house.add(pedestals);
  const itemsG = new THREE.Group(); house.add(itemsG);
  const surfaces = cu.items.map((p, i) => ({ p, i, info: itemInfo(p.k) })).filter(q => q.info && (q.info.surf || q.info.top > 0) && q.info.place === 'floor');
  function placeItem(g, p, info, i){
    const place = g.userData.place, fy = floorAt(p.s);
    g.rotation.set(0, 0, 0);
    if (g.userData.ped) { g.userData.ped.removeFromParent(); g.userData.ped = null; }
    if (place === 'wall') {
      const cand = wallsFor(d, p.s).map(([ax, at, ry]) => ({ ax, at, ry, dist: Math.abs((ax === 'z' ? p.z : p.x) - at) })).sort((a, b) => a.dist - b.dist)[0];
      const x = cand.ax === 'z' ? p.x : cand.at + .005, z = cand.ax === 'z' ? cand.at + .005 : p.z;
      const ceil = ceilAt(d, p.s, x, z);
      let y = WALL_TOP[p.k] != null ? ceil - WALL_TOP[p.k] : p.s === 'loft' ? fy + Math.min(.95, (WALL_Y[p.k] || 1.55) - .6) : fy + (WALL_Y[p.k] || 1.55);
      y = Math.min(y, ceil - .08 - info.h / 2); y = Math.max(y, fy + .35);
      g.position.set(x, y, z); g.rotation.y = cand.ry;
    } else if (place === 'hang') {
      g.position.set(p.x, ceilAt(d, p.s, p.x, p.z), p.z); g.rotation.y = (p.r | 0) * PI / 4;
    } else if (place === 'top') {
      const on = surfaces.find(q => q.i !== i && q.p.s === p.s && inFoot(footOf(q.p, q.info), p.x, p.z, .02));
      let y = fy;
      if (on) y = fy + (on.info.top || on.info.h);
      else { const ped = new THREE.Group(); ped.position.set(p.x, fy, p.z); const PK = kit(ped); PK.c(C.mold, .22, .04, 0, .44, 0, 0, 0, 0, 14); PK.c(C.brown, .05, .42, 0, .21, 0, 0, 0, 0, 8); PK.c(C.brown, .16, .02, 0, .01, 0, 0, 0, 0, 12); pedestals.add(ped); g.userData.ped = ped; y = fy + .46; }
      g.position.set(p.x, y, p.z); g.rotation.y = (p.r | 0) * PI / 4;
    } else {
      g.position.set(p.x, fy, p.z); g.rotation.y = (p.r | 0) * PI / 4;
    }
    g.userData.base = g.position.clone(); g.userData.baseRot = g.rotation.y;
  }
  cu.items.forEach((p, i) => {
    const info = itemInfo(p.k); if (!info) return;
    const g = makeItem(p.k, p.c, { wood: woodC, chair: chairC, fabric: C[cu.bed] || C.plum, lamp: lampHex });
    if (!g) return;
    g.userData.hi = i; g.userData.custom = i; g.userData.info = info;
    placeItem(g, p, info, i);
    itemsG.add(g); placed[i] = g;
    if (g.userData.tick) ticks.push(g);
    if (p.k === 'lamp') lamps.push(g);
    if (info.solid && info.place === 'floor') solids.push({ p, info, i });
  });

  /* ---------- 문 · 시계 · 달력 (방 안으로 들어갔을 때 닫히는 벽에) ---------- */
  const encl = new THREE.Group(); encl.visible = false; root.add(encl);
  const wallsG = new THREE.Group(), ceilG = new THREE.Group(); encl.add(wallsG, ceilG);
  const E = kit(wallsG), EC = kit(ceilG);
  const ewMain = [], ewBed = [];
  const ew = (list, w, h, dd, x, y, z) => { const m = E.b(C[list === ewBed ? cu.wall2 : cu.wall] || C.cream, w, h, dd, x, y, z); m.userData.wlen = Math.max(w, dd); m.userData.wh = h; m.userData.wy0 = y - h / 2; list.push(m); big.push(m); return m; };
  // 거실 오른벽 (베란다가 있으면 유리벽이라 없어요) · 앞벽 (침실이 있으면 침실 벽 위쪽)
  if (!d.bal) ew(ewMain, T, HM, ZD + .16, XR + T / 2, HM / 2, ZC - .08);
  const frontZ = d.bed ? BED_Z1 : ZM, frontX0 = -2, frontX1 = XR, frontList = d.bed ? ewBed : ewMain, frontH = d.bed ? H1 : HM;
  const DX = frontX1 - 1.0;   // 현관문 자리
  const fw = (x0, x1, y0, y1) => { if (x1 - x0 < .02 || y1 - y0 < .02) return; ew(frontList, x1 - x0, y1 - y0, T, (x0 + x1) / 2, (y0 + y1) / 2, frontZ + T / 2); };
  fw(frontX0 - .16, DX - .5, 0, frontH); fw(DX + .5, frontX1 + .16, 0, frontH); fw(DX - .5, DX + .5, 2.1, frontH);
  if (d.bed) {
    ew(ewBed, T, H1, BED_Z1 - PART_Z + .16, XR + T / 2, H1 / 2, (PART_Z + BED_Z1) / 2);
    // 거실·침실 사이 벽 위쪽 (문 자리는 비워요)
    const pw2 = (x0, x1, y0, y1) => { if (x1 - x0 < .02) return; ew(ewMain, x1 - x0, y1 - y0, T, (x0 + x1) / 2, (y0 + y1) / 2, PART_Z); };
    pw2(-2, DOOR_B.x0, partLow, HM); pw2(DOOR_B.x1, XR, partLow, HM); pw2(DOOR_B.x0, DOOR_B.x1, 2.1, HM);
    E.b(C.mold, .08, 2.14, T + .06, DOOR_B.x0 - .04, 1.07, PART_Z); E.b(C.mold, .08, 2.14, T + .06, DOOR_B.x1 + .04, 1.07, PART_Z); E.b(C.mold, DOOR_B.x1 - DOOR_B.x0 + .16, .08, T + .06, (DOOR_B.x0 + DOOR_B.x1) / 2, 2.12, PART_Z);
    // 열린 침실 문 (경첩 = 오른쪽)
    const dr = E.sub(DOOR_B.x1, 0, PART_Z + .1, 0, -1.25, 0);
    dr.b(C.brown, .88, 2.04, .05, -.44, 1.02, 0); dr.b(C.gold, .03, .03, .1, -.8, 1.0, 0); dr.b(C.mold, .6, .02, .056, -.44, 1.5, 0); dr.b(C.mold, .6, .02, .056, -.44, .62, 0);
  }
  // 현관문 + 문패
  E.b(C.mold, .08, 2.1, .07, DX - .5, 1.05, frontZ - .025); E.b(C.mold, .08, 2.1, .07, DX + .5, 1.05, frontZ - .025); E.b(C.mold, 1.08, .08, .07, DX, 2.1, frontZ - .025);
  E.b(C.brown, .92, 2.04, .05, DX, 1.02, frontZ - .02);
  [[1.48, .62], [.6, .74]].forEach(([y, hgt]) => { E.b(C.mold, .62, .025, .02, DX, y + hgt / 2, frontZ - .048); E.b(C.mold, .62, .025, .02, DX, y - hgt / 2, frontZ - .048); E.b(C.mold, .025, hgt, .02, DX - .31, y, frontZ - .048); E.b(C.mold, .025, hgt, .02, DX + .31, y, frontZ - .048); });
  E.b(C.gold, .14, .03, .04, DX - .34, 1.0, frontZ - .065);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(.42, .12), new THREE.MeshStandardMaterial({ map: textPlate(opt.unit || '@' + r.id, { w: 384, h: 110 }), roughness: .5 }));
  plate.position.set(DX, 1.66, frontZ - .048); plate.rotation.y = PI; plate.userData.ownMat = true; plate.userData.ownGeo = true; wallsG.add(plate);
  // 시계 · 달력 (앞벽 안쪽)
  const cS = 256, clockTex = canvasTex(cS, cS, (x) => drawClock(x, cS, new Date()));
  let clockMin = new Date().getMinutes();
  const CX = Math.max(frontX0 + .6, DX - 1.6);
  E.c(C.dark, .25, .05, CX, 2.0, frontZ - .02, HP, 0, 0, 24);
  const clock = new THREE.Mesh(new THREE.CircleGeometry(.23, 32), new THREE.MeshStandardMaterial({ map: clockTex, roughness: .4 }));
  clock.position.set(CX, 2.0, frontZ - .05); clock.rotation.y = PI; clock.userData.ownMat = true; clock.userData.ownGeo = true; wallsG.add(clock);
  const cal = new THREE.Mesh(new THREE.PlaneGeometry(.34, .425), new THREE.MeshStandardMaterial({ map: calendarTex(opt.dayNo || 1), roughness: .7 }));
  cal.position.set(CX - .7, 1.42, frontZ - .03); cal.rotation.y = PI; cal.userData.ownMat = true; cal.userData.ownGeo = true; wallsG.add(cal);
  // 천장 (거실 · 침실) + 천장 등
  EC.b(C.cream, mainW + .3, .08, ZD + .3, (XR - 2) / 2, HM + .04, ZC);
  EC.c(C.pale, .34, .05, (XR - 2) / 2, HM - .01, d.loft ? 1.3 : ZC, 0, 0, 0, 20);
  if (d.bed) { EC.b(C.cream, mainW + .3, .08, BED_Z1 - PART_Z + .3, (XR - 2) / 2, H1 + .04, (PART_Z + BED_Z1) / 2); EC.c(C.pale, .3, .05, (XR - 2) / 2, H1 - .01, (PART_Z + BED_Z1) / 2, 0, 0, 0, 20); }

  /* ---------- 재료 · 그림자 ---------- */
  const castOK = o => {
    if (big.includes(o) || o.userData.flat) return false;
    const s = o.scale; return !(s.x > 3 || s.z > 3 || s.y < .03);
  };
  upgrade(root, castOK, o => (o === fMain || o === fBed ? .5 : null));
  // 벽지 (거실 · 침실) — 가장 긴 벽 크기로 한 장 그리고, 다른 벽은 같은 그림을 잘라 써요
  const paperMat = (hex, kind, seed, list) => {
    const lenMax = Math.max(ZD + .16, ...list.map(m => m.userData.wlen)), hMax = Math.max(H1, ...list.map(m => m.userData.wh));
    const t = wallpaperTex(hex, kind, seed, Math.min(2048, Math.round(1024 * lenMax / 4.16)), Math.min(1400, Math.round(640 * hMax / 2.6)));
    ownTex.push(t);
    list.forEach(m => {
      const tt = t.clone(); tt.repeat.set(m.userData.wlen / lenMax, m.userData.wh / hMax); tt.offset.set(0, clamp(m.userData.wy0 / hMax, 0, 1)); tt.needsUpdate = true; ownTex.push(tt);
      m.material = new THREE.MeshStandardMaterial({ map: tt, roughness: .92 }); m.userData.ownMat = true; m.castShadow = false; m.receiveShadow = true;
    });
  };
  paperMat(C[cu.wall] || C.cream, cu.paper, seedOf('paper'), [...wallsMain, ...ewMain]);
  if (d.bed) paperMat(C[cu.wall2] || C.cream, cu.paper2, seedOf('paper2'), [...wallsBed, ...ewBed]);
  // 바닥
  const floorMat = (hex, kind, seed, w, dd) => {
    const t = floorTex(hex, seed, kind, Math.min(2048, Math.round(1024 * w / 4)), Math.min(2048, Math.round(1024 * dd / 4))); ownTex.push(t);
    return new THREE.MeshStandardMaterial({ map: t, roughness: .42 });
  };
  fMain.material = floorMat(C[cu.floorc] || C.brown, cu.floor, seedOf('floor'), mainW, ZD); fMain.userData.ownMat = true;
  house.children.forEach(o => { if (o.userData.loftFloor) { o.material = floorMat(C[cu.floorc] || C.brown, cu.floor, seedOf('floor') + 3, mainW, 2); o.userData.ownMat = true; o.castShadow = true; } });
  if (fBed) { fBed.material = floorMat(C[cu.floorc2] || C.lilac, cu.floor2, seedOf('floor2'), mainW, BED_Z1 - PART_Z); fBed.userData.ownMat = true; }
  if (fBal) { fBal.material = floorMat(C.brown, 'wood', seedOf('deck'), BAL_X1 - BAL_X0, ZD); fBal.userData.ownMat = true; }

  /* ---------- 빛 ---------- */
  const lights = new THREE.Group(); root.add(lights);
  const lamp0 = lamps[0];
  const lampP = lamp0 ? V(lamp0.position.x * .9 + (XR - 2) / 2 * .1, floorAt(cu.items[lamp0.userData.hi].s) + 1.34, lamp0.position.z * .9) : V((XR - 2) / 2, 2.0, ZC);
  const lamp = new THREE.PointLight(lampHex, 0, 10, 2); lamp.position.copy(lampP);
  lamp.castShadow = true; lamp.shadow.mapSize.set(512, 512); lamp.shadow.radius = 4; lamp.shadow.bias = -.004; lamp.shadow.normalBias = .03;
  lamp.shadow.camera.near = .08; lamp.shadow.camera.far = 10;
  const extraLamps = lamps.slice(1, 3).map(g => { const l = new THREE.PointLight(lampHex, 0, 6, 2); l.position.set(g.position.x, floorAt(cu.items[g.userData.hi].s) + 1.3, g.position.z); return l; });
  const ceil = new THREE.PointLight('#ffe3a6', 0, 11, 2); ceil.position.set((XR - 2) / 2, HM - .35, d.loft ? 1.3 : ZC);
  const ceil2 = d.bed ? new THREE.PointLight('#ffe3a6', 0, 9, 2) : null; if (ceil2) ceil2.position.set((XR - 2) / 2, H1 - .3, (PART_Z + BED_Z1) / 2);
  const hemi = new THREE.HemisphereLight('#9a97ad', '#6e4f43', .7);
  const balL = d.bal ? new THREE.PointLight('#ffd98f', 1.2, 5, 2) : null; if (balL) balL.position.set((BAL_X0 + BAL_X1) / 2, 2.1, ZC);
  const loftL = d.loft ? new THREE.PointLight('#ffd98f', 0, 6, 2) : null; if (loftL) loftL.position.set((XR - 2) / 2 - .6, LOFT_TOP + 1.25, -1.15);   // 다락 (천장 낮은 곳 · 따뜻한 빛)
  // 창문으로 들어오는 노을빛 (첫 창문 · 창틀 그림자)
  const w0 = wins[0], winPos = V(), winN = V(0, 0, 1);
  house.updateMatrixWorld(true); root.updateMatrixWorld(true);
  w0.view.getWorldPosition(winPos); winN.set(0, 0, 1).transformDirection(w0.view.matrixWorld);
  const sun = new THREE.SpotLight('#f4ae6e', 0, 14, 24 * deg, .35, 1.4);
  const up = V(0, 1, 0);
  sun.position.copy(winPos).addScaledVector(winN, -1.6).addScaledVector(up, 1.0);
  sun.target.position.copy(winPos).addScaledVector(winN, 2.48).addScaledVector(up, -1.55);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 3; sun.shadow.bias = -.0008; sun.shadow.normalBias = .02;
  sun.shadow.camera.near = .5; sun.shadow.camera.far = 14;
  sun.shadow.camera.layers.enable(1); lamp.shadow.camera.layers.enable(1);   // 숨긴 벽(1번 층)도 그림자는 그대로 드리워요
  const glowLs = [];
  cu.items.forEach((p, i) => {
    const G0 = GLOW[p.k], g = placed[i]; if (!G0 || !g || glowLs.length >= 4) return;
    const l = new THREE.PointLight(G0[0], 0, 4.5, 2); l.position.set(g.position.x, g.position.y + G0[2], g.position.z);
    glowLs.push({ l, k: G0[1], fire: G0[3], hang: p.k === 'chandelier', ph: i * 1.7 });
  });
  lights.add(lamp, ceil, hemi, sun, sun.target, ...extraLamps, ...glowLs.map(q => q.l));
  if (ceil2) lights.add(ceil2);
  if (balL) lights.add(balL);
  if (loftL) lights.add(loftL);
  lights.updateMatrixWorld(true);
  sun.shadow.updateMatrices(sun);
  const wl = (x, y) => w0.view.localToWorld(V(x, y, 0));
  const wc = [wl(-.5, -.4), wl(.5, -.4), wl(.5, .4), wl(-.5, .4)];
  sun.map = windowMask(sun, wc, [[wl(0, -.42), wl(0, .42), 7], [wl(-.52, 0), wl(.52, 0), 7]]);
  const nearC = wc.map(p => p.clone().addScaledVector(winN, .05));
  const farC = nearC.map(p => p.clone().add(p.clone().sub(sun.position).normalize().multiplyScalar(3.1)));
  const shaft = makeShaft(nearC, farC, C.peach); root.add(shaft);
  const dustPts = [];
  for (let i = 0; i < 70; i++) dustPts.push(V(-1.7 + Math.random() * (XR + 1.5), .3 + Math.random() * 2, -1.7 + Math.random() * (ZD - .6)));
  const dust = makeDust(dustPts, { color: C.pale, size: .028, alpha: .85 }); root.add(dust);
  [shaft, dust].forEach(o => { o.castShadow = false; o.receiveShadow = false; o.userData.noPick = true; });
  root.add(contactShadow(Math.max(9.5, XMAX + 6), -.53));

  // 꼬마전구 (거실 뒷벽·왼벽 위)
  const fy = (d.loft ? LOFT_Y : HM) - .16, fz = -1.94;
  const fairyCols = cu.fairyc !== 'mix' && C[cu.fairyc] ? [C[cu.fairyc], C[cu.fairyc], C.pale] : null;
  const fairy = !cu.fairy ? { group: new THREE.Group(), tick(){}, dispose(){} }
    : fairyLights([{ a: V(-1.92, fy, fz), b: V(XR - .08, fy, fz) }, { a: V(fz, fy, -1.92), b: V(fz, fy, ZM - .08) }], { swags: d.lv >= 2 ? 3 : 2, sag: .2, per: 7, seed: seedOf('fairy'), colors: fairyCols });
  root.add(fairy.group);

  /* ---------- 공간 보기 (밖에서 · 꾸미기 탭) ---------- */
  const boxOf = s => {
    if (s === 'loft') return new THREE.Box3(V(-2.1, LOFT_Y - .3, -2.1), V(XR + .1, HM, LOFT_Z + .3));
    if (s === 'bed') return new THREE.Box3(V(-2.1, -.5, PART_Z), V(XR + .1, H1, BED_Z1));
    if (s === 'bal') return new THREE.Box3(V(GLASS_X - .2, -.5, -2.1), V(BAL_X1 + .1, 2.6, ZM + .1));
    if (s === 'main') return new THREE.Box3(V(-2.1, -.5, -2.1), V(XR + .1, d.loft ? LOFT_TOP : HM, ZM + .1));
    return new THREE.Box3(V(-2.2, -.5, -2.2), V(XMAX + .1, HM, ZF + .1));
  };
  const SPACE_CAM = { all: { az: PI / 4, el: (d.lv >= 4 ? 38 : 31) * deg }, main: { az: PI / 4, el: 31 * deg }, loft: { az: PI / 4 + 8 * deg, el: 40 * deg }, bed: { az: PI / 4, el: 36 * deg }, bal: { az: PI / 4 + 12 * deg, el: 30 * deg } };
  let focusOn = 'all';

  /* ---------- 걷기 (내 눈높이) ---------- */
  const solidRects = lvl => solids.filter(q => (lvl === 1) === (q.p.s === 'loft')).map(q => footOf(q.p, q.info));
  const walkRects = lvl => {
    const R = RAD, out = [];
    if (lvl === 1) { out.push([-2 + R, XR - R, -2 + R, LOFT_Z - R]); return out; }
    out.push([-2 + R, XR - R, -2 + R, ZM - R]);
    if (d.bed) { out.push([-2 + R, XR - R, PART_Z + T / 2 + R, BED_Z1 - R]); out.push([DOOR_B.x0 + R, DOOR_B.x1 - R, ZM - .8, PART_Z + 1]); }
    if (d.bal) { out.push([BAL_X0 + R, BAL_X1 - .08 - R, -2 + R, ZM - .06 - R]); out.push([GLASS_X - .66, BAL_X0 + .6, DOOR_G.z0 + R, DOOR_G.z1 - R]); }
    return out;
  };
  // 놀러 온 사람이 설 빈자리 (사람마다 다른 자리 · 가구 밖 · 거실 바닥)
  function spotFor(seed){
    const c = [];
    for (let x = -1.5; x <= XR - .4; x += .35) for (let z = -1.3; z <= ZM - .3; z += .35) if (walker.free(x, z, 0)) c.push([x, z]);
    if (!c.length) return { x: 0, y: 0, z: 1, ra: PI / 4 };
    const [x, z] = c[seed % c.length];
    return { x, y: 0, z, ra: Math.atan2(XR / 2 - x, ZM - .5 - z) + ((seed >>> 4) % 7 - 3) * .2 };   // 방 앞쪽(보는 사람 쪽)을 봐요
  }
  const walker = {
    lvl: 0, anim: null, rects: [walkRects(0), walkRects(1)], solid: [solidRects(0), solidRects(1)],
    eyeAt(x, z, lvl){ return lvl ? LOFT_EYE : x > BAL_X0 - .05 && d.bal ? EYE + BAL_Y : EYE; },
    free(x, z, lvl){
      if (!this.rects[lvl].some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) return false;
      if (this.solid[lvl].some(f => inFoot(f, x, z, RAD))) return false;
      if (lvl === 0 && d.loft && x > LAD.x0 - RAD && x < LAD.x1 + RAD && z > LOFT_Z - .05 && z < LAD.zb + .05) return false;   // 사다리 몸통
      return true;
    },
    seated: null,
    reset(pos){ this.lvl = pos.y > LOFT_Y + .3 ? 1 : 0; this.anim = null; this.seated = null; },
    // 앉기 (seat = { pos 눈 자리, yaw, stand 일어날 자리, lvl })
    sit(look, seat){
      const a = look.pos.clone(), mid = a.clone().lerp(seat.pos, .5); mid.y = Math.max(a.y, seat.pos.y) + .08;
      this.anim = { t: 0, dur: .85, a, b: seat.pos.clone(), mid, y0: look.yaw, y1: seat.yaw, lvl: seat.lvl };
      this.seated = seat; sfx.play('sit');
      return true;
    },
    // 앉은 자리 앞 빈자리 (가까운 곳부터)
    standSpot(x, z, fx, fz, lvl){
      for (const d of [.6, .8, .45, 1.0]) for (const da of [0, .5, -.5, 1, -1, 1.6, -1.6]) {
        const c = Math.cos(da), sn = Math.sin(da), vx = fx * c - fz * sn, vz = fx * sn + fz * c;
        if (this.free(x + vx * d, z + vz * d, lvl)) return [x + vx * d, z + vz * d];
      }
      return null;
    },
    // 첫 자리: 거실 앞 오른쪽 구석 (방이 대각선으로 다 보여요 · 가구 속이면 가까운 빈자리)
    start(){
      const want = [(XR - 2) / 2 + .6, ZM - 1.1];
      let best = null;
      for (let x = -1.6; x <= XR - .3; x += .2) for (let z = -.2; z <= ZM - .25; z += .2) {
        if (!this.free(x, z, 0)) continue;
        const dd = Math.hypot(x - want[0], z - want[1]);
        if (!best || dd < best.d) best = { x, z, d: dd };
      }
      const p = best ? V(best.x, EYE, best.z) : V(want[0], EYE, want[1]);
      const yaw = Math.atan2((XR - 2) / 2 - .8 - p.x, -1.6 - p.z);
      return { pos: p, yaw, pitch: -12 * deg, fov: 74 };
    },
    climb(look, up){
      if (!d.loft) return false;
      const to = up ? V(LAD.xc, LOFT_EYE, LOFT_Z - .5) : V(LAD.xc, EYE, LAD.zb + .45);
      // 올라가면 다락 안쪽(왼쪽 뒤)을 · 내려오면 거실 쪽을 봐요
      this.anim = { t: 0, dur: up ? 1.25 : 1.05, a: look.pos.clone(), b: to, mid: V(LAD.xc, up ? LOFT_EYE - .4 : EYE + .9, up ? LOFT_Z + .25 : LAD.zb - .1), y0: look.yaw, y1: up ? -2.0 : -1.75, lvl: up ? 1 : 0 };
      sfx.play('tick');
      return true;
    },
    // 한 걸음 (look = 무대의 눈높이 · f 앞 · s 오른쪽 · -1~1) → 움직였으면 true
    step(look, f, s, dt){
      const pos = look.pos;
      if (this.anim) {
        const A = this.anim; A.t = Math.min(1, A.t + dt / A.dur);
        const e = ease(A.t), q1 = A.a.clone().lerp(A.mid, e), q2 = A.mid.clone().lerp(A.b, e);
        pos.copy(q1.lerp(q2, e));
        look.yaw = A.y0 + wrapPi(A.y1 - A.y0) * Math.min(1, e * 1.6);
        if (A.t >= 1) { this.lvl = A.lvl; this.anim = null; }
        return true;
      }
      if (this.seated) {   // 앉아 있으면: 움직이려 할 때 일어나요
        if (!f && !s) return false;
        const st = this.seated; this.seated = null;
        const b = V(st.stand[0], this.eyeAt(st.stand[0], st.stand[1], st.lvl), st.stand[1]), mid = pos.clone().lerp(b, .5); mid.y = b.y + .05;
        this.anim = { t: 0, dur: .6, a: pos.clone(), b, mid, y0: look.yaw, y1: look.yaw, lvl: st.lvl };
        return true;
      }
      if (!f && !s) return false;
      const m = Math.hypot(f, s); if (m > 1) { f /= m; s /= m; }   // 대각선도 같은 빠르기
      // 느린 휴대폰(한 장면이 길어도)도 같은 빠르기로 · 벽을 뚫지 않게 5cm씩 나눠서
      const dist = 1.7 * Math.min(dt, .12), n = Math.max(1, Math.ceil(dist / .05)), sp = dist / n;
      const fx = Math.sin(look.yaw), fz = Math.cos(look.yaw), dx = (fx * f - fz * s) * sp, dz = (fz * f + fx * s) * sp;
      let moved = false;
      for (let k = 0; k < n; k++) {
        // 사다리: 아래에서 다락 쪽으로 · 다락 끝에서 앞으로
        if (d.loft && this.lvl === 0 && dz < 0 && pos.x > LAD.x0 - .05 && pos.x < LAD.x1 + .05 && pos.z > LAD.zb && pos.z < LAD.zb + .45) return this.climb(look, true);
        if (d.loft && this.lvl === 1 && dz > 0 && pos.x > LAD.x0 && pos.x < LAD.x1 && pos.z > LOFT_Z - RAD - .12) return this.climb(look, false);
        if (this.free(pos.x + dx, pos.z, this.lvl)) { pos.x += dx; moved = true; }
        if (this.free(pos.x, pos.z + dz, this.lvl)) { pos.z += dz; moved = true; }
      }
      const ey = this.eyeAt(pos.x, pos.z, this.lvl);
      pos.y = lerp(pos.y, ey, Math.min(1, dt * 10));
      return moved || Math.abs(pos.y - ey) > .002;
    }
  };
  const lk = walker.start();

  /* ---------- 3인칭 걷기 (동물 마을 게임처럼 내 캐릭터가 방 안을 걸어 다녀요 · 👁️ 버튼으로 눈높이와 바꿔요) ---------- */
  const pov = { on: (() => { try { return localStorage.getItem(POV_KEY) !== '1'; } catch (e) { return true; } })(), dist: 4.0 };
  let meG = null, meKey = '', meYaw = lk.yaw, meLast = null, meMoveK = 0, povBtn = null;
  const footOf2 = pos => (pos.y > LOFT_Y + .95 ? pos.y - (LOFT_EYE - LOFT_TOP) : pos.y - EYE + (d.bal && pos.x > BAL_X0 - .05 ? 0 : 0));
  function meAvatar(){
    const m = (opt.me && opt.me()) || { animal: 'cat', color: 'cream' }, key = m.animal + '|' + m.color;
    if (meG && meKey === key) return meG;
    if (meG) root.remove(meG);
    meG = buildAvatar(m.animal, m.color); meKey = key;
    meG.traverse(o => { o.userData.noPick = true; });
    meG.visible = false; root.add(meG);
    return meG;
  }
  // 위에서 비스듬히 내려다봐요 (끌어서 돌리기 · 위아래 끌기 = 더 높이/낮게) · 벽에 닿으면 옆으로만 당기고 높이는 그대로
  function camFor(pos, yaw, pitch){
    if (!pov.on) return null;
    const foot = footOf2(pos), at = V(pos.x, foot + .45, pos.z);
    const cp = clamp(pitch - 34 * deg, -86 * deg, -6 * deg);   // 내려다보기 ~ 거의 수평까지
    const inBed = d.bed && pos.z > PART_Z, onBal = d.bal && pos.x > GLASS_X, up = foot > LOFT_Y;
    const under = !up && d.loft && pos.z < LOFT_Z + .2;
    const y1 = (under ? LOFT_Y : onBal ? 2.42 : inBed ? H1 : d.HM) - .16;
    let hd = Math.cos(cp) * pov.dist, vd = -Math.sin(cp) * pov.dist;
    if (at.y + vd > y1) { const k = (y1 - at.y) / vd; vd *= k; hd *= Math.max(k, .55); }   // 천장이 낮으면 조금 가까이
    const x0 = onBal ? GLASS_X + .12 : -1.88, x1 = onBal ? BAL_X1 - .15 : (d.bal ? GLASS_X - .1 : XR - .12);
    const z0 = inBed ? PART_Z + .18 : up ? -1.88 : -1.88, z1 = inBed ? BED_Z1 - .12 : (d.bed ? PART_Z - .16 : ZM - .12);
    let cx = at.x - Math.sin(yaw) * hd, cz = at.z - Math.cos(yaw) * hd;
    cx = clamp(cx, x0, x1); cz = clamp(cz, z0, z1);
    return { pos: V(cx, at.y + vd, cz), at };
  }
  function povButton(S){
    if (povBtn && povBtn.isConnected) return povBtn;
    povBtn = document.createElement('button'); povBtn.className = 'povbtn'; povBtn.type = 'button';
    povBtn.addEventListener('click', e => {
      e.stopPropagation(); pov.on = !pov.on; try { localStorage.setItem(POV_KEY, pov.on ? '3' : '1'); } catch (err) { /* */ }
      sfx.play('tick'); S.walkDo(() => true); povBtn.innerHTML = pov.on ? '👁️ 내 눈으로' : '🧸 내 캐릭터로';
    });
    povBtn.innerHTML = pov.on ? '👁️ 내 눈으로' : '🧸 내 캐릭터로';
    document.body.appendChild(povBtn);
    return povBtn;
  }

  /* ---------- 누를 수 있는 것 ---------- */
  const hotspots = [];
  const anchorOf = (o, dy = .12) => { const b = new THREE.Box3().setFromObject(o), c = b.getCenter(V()); return V(c.x, b.max.y + dy, c.z); };
  const bounce = new Map();
  let lampOn = true, lampK = 1;
  const curtainK = { v: 0, to: 0 };
  if (lamp0) hotspots.push({ id: 'lamp', emoji: '💡', name: '스탠드', obj: lamp0, at: anchorOf(lamp0, .14), pad: .2,
    tap(S){ lampOn = !lampOn; sfx.play(lampOn ? 'pop' : 'tick'); S.say(this.at, lampOn ? '💡 <b>불 켰어요</b>' : '🌙 <b>불 껐어요</b> · 창밖 빛만 남았어요'); } });
  hotspots.push({ id: 'window', emoji: '🪟', name: '창문', obj: w0.g, at: anchorOf(w0.g, .1), pad: .1,
    tap(S){ curtainK.to = curtainK.to ? 0 : 1; sfx.play('pop'); S.say(this.at, curtainK.to ? '🪟 <b>커튼 쳤어요</b>' : '🌇 <b>창밖 구경 중</b>'); } });
  if (ladderG) hotspots.push({ id: 'ladder', emoji: '🪜', name: '다락', obj: ladderG, at: V(LAD.xc, LOFT_TOP + 1.05, LOFT_Z + .1), pad: .12,
    tap(S){
      if (S.looking() && S.state === 'look') { S.climb(walker.lvl === 0); return; }
      sfx.play('pop'); S.say(this.at, '🪜 <b>👀 방 안으로</b> 들어가서 사다리를 올라가 봐요');
    } });
  const notes = [];   // 음표 (♪ 가 둥실 올라가요)
  const noteG = new THREE.SphereGeometry(.035, 8, 6), stemG = new THREE.BoxGeometry(.01, .09, .01), noteM = mat('*' + C.gold);
  let lastNow = 0;
  function playNotes(g, now, cnt = 4){
    const b = new THREE.Box3().setFromObject(g), c = b.getCenter(V()); c.y = b.max.y;
    for (let k = 0; k < cnt; k++) {
      const n = new THREE.Group(), h = new THREE.Mesh(noteG, noteM), st = new THREE.Mesh(stemG, noteM);
      h.scale.set(1.2, .9, .9); st.position.set(.03, .045, 0); n.add(h, st); n.userData.noPick = true; h.userData.noPick = st.userData.noPick = true;
      n.position.copy(c); root.add(n);
      notes.push({ n, c: c.clone(), t0: now + k * .28, dx: (Math.random() - .5) * .5, dz: (Math.random() - .5) * .3 });
    }
  }
  // 앉기: 가구의 앉는 자리 중 내게 가까운 곳
  function seatOf(g, p, look){
    const S0 = SEATS[p.k]; if (!S0) return null;
    const th = (p.r | 0) * PI / 4, fx = Math.sin(th), fz = Math.cos(th), rx = Math.cos(th), rz = -Math.sin(th);
    const lvl = p.s === 'loft' ? 1 : 0, fy = floorAt(p.s);
    const xs = S0.xs || [S0.x || 0];
    const spots = xs.map(lx => ({ x: g.position.x + rx * lx + fx * S0.z, z: g.position.z + rz * lx + fz * S0.z }));
    const sp = spots.sort((a, b) => Math.hypot(a.x - look.pos.x, a.z - look.pos.z) - Math.hypot(b.x - look.pos.x, b.z - look.pos.z))[0];
    const face = S0.back ? -1 : 1, yaw = th + (S0.back ? PI : 0);
    const stand = walker.standSpot(sp.x, sp.z, fx * face, fz * face, lvl);
    if (!stand) return null;
    return { pos: V(sp.x, fy + S0.y + .7, sp.z), yaw, stand, lvl };
  }
  const tapN = new Map();   // 아이템마다 몇 번 눌렀나 (말이 돌아가며 바뀌어요)
  cu.items.forEach((p, i) => {
    const g = placed[i], info = g && g.userData.info;
    if (!g) return;
    const seat = SEATS[p.k], re = REACT[p.k], pe = personaOf(p.k);
    if (g === lamp0 || (info.set === 'base' && !seat && !pe)) return;   // 첫 스탠드는 💡 불 켜기 단추가 따로 있어요
    hotspots.push({ id: 'it-' + i, emoji: info.emoji, name: info.name, obj: g, at: anchorOf(g, .1), pad: .1, label: false,
      tap(S, now){
        if (seat && S.looking() && S.walkDo && S.walkDo(look => { if (walker.seated || walker.anim) return false; const st = seatOf(g, p, look); return st ? walker.sit(look, st) : false; })) {
          S.say(this.at, '<b>' + esc(info.emoji + ' ' + info.name) + '</b>에 앉았어요 · 움직이면 일어나요', 2000); return;
        }
        bounce.set(g, { t0: now, kind: pe ? pe[3] : 'bounce' });
        if (INSTR[p.k]) {   // 🎹 🥁 직접 치기
          openPiano({ kind: INSTR[p.k], title: info.name, onNote: () => { bounce.set(g, { t0: lastNow, kind: INSTR[p.k] === 'drum' ? 'shake' : 'nod' }); playNotes(g, lastNow, 1); } });
          S.say(this.at, INSTR[p.k] === 'drum' ? '🥁 <b>패드를 두드려 보세요!</b>' : '🎹 <b>건반을 눌러 보세요!</b>', 1800);
          return;
        }
        // 🧸 개성: 누를 때마다 다른 말 · 그 아이템만의 소리·움직임 (persona.js) · 특별한 반응(REACT)은 번갈아
        const n = tapN.get(i) || 0; tapN.set(i, n + 1);
        const useRe = re && (!pe || n % 2 === 0);
        const hint = seat && !S.looking() ? ' · 👀 방 안에서 누르면 앉아요' : '';
        if (useRe) {
          sfx.play(re[1]); if (re[2]) playNotes(g, now);
          S.say(this.at, (typeof re[0] === 'function' ? re[0]() : re[0]) + hint);
        } else if (pe) {
          sfx.play(pe[2] || 'pop'); if (re && re[2]) playNotes(g, now);
          S.say(this.at, esc(info.emoji) + ' ' + boldify(esc(lineOf(p.k, re ? n >> 1 : n))) + hint);
        } else {
          sfx.play('pop');
          S.say(this.at, '<b>' + esc(info.emoji + ' ' + info.name) + '</b>' + hint);
        }
      } });
  });

  /* ---------- 반려동물: 제자리 둘레를 천천히 돌아다녀요 (꾸미는 중엔 가만히) ---------- */
  const pets = opt.edit ? [] : cu.items.map((p, i) => ({ p, i, g: placed[i] })).filter(q => q.g && PETS[q.p.k] && q.p.s !== 'loft').map(q => {
    const lvl = 0, others = solids.filter(z => z.i !== q.i && (z.p.s === 'loft') === false).map(z => footOf(z.p, z.info));
    return { ...q, lvl, others, u: (q.i * 2.3) % 6.28, dir: 1, sp: PETS[q.p.k], seed: q.i * 1.37 };
  });
  const petOK = (x, z, q) => walker.rects[0].some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1) && !q.others.some(f => inFoot(f, x, z, .12));
  const petAt = (q, u) => { const b = q.g.userData.base; return [b.x + Math.sin(u) * .55 + Math.sin(u * .43) * .25, b.z + Math.cos(u * .8) * .45]; };

  /* ---------- 꾸미는 중: 금테 · 뽁 ---------- */
  const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .36, 40), new THREE.MeshBasicMaterial({ color: C.gold, toneMapped: false, transparent: true, opacity: .95, depthWrite: false }));
  ring.rotation.x = -HP; ring.visible = false; ring.renderOrder = 3;
  ring.userData.noPick = true; ring.userData.ownMat = true; ring.userData.ownGeo = true;
  root.add(ring);
  let ringOn = -1;
  const pops = [];   // { g, t0, s0, sparks }
  const sparkM = mat('*' + C.gold), sparkG = new THREE.OctahedronGeometry(.035, 0);
  function pop(i, now){
    const g = placed[i]; if (!g) return;
    const b = new THREE.Box3().setFromObject(g), c = b.getCenter(V());
    const sparks = [];
    for (let k = 0; k < 12; k++) {
      const m = new THREE.Mesh(sparkG, sparkM); m.position.copy(c); m.userData.noPick = true;
      const a = k / 12 * PI * 2, v = V(Math.cos(a) * (.6 + Math.random() * .5), .8 + Math.random() * .9, Math.sin(a) * (.6 + Math.random() * .5));
      m.userData.v = v; root.add(m); sparks.push(m);
    }
    pops.push({ g, t0: now, s0: g.scale.x, sparks, c });
  }
  // 사람 캐릭터 (같은 방에 놀러 온 사람)
  const people = new Map(), peopleG = new THREE.Group(); root.add(peopleG);
  let tagBox = null;
  function tagsEl(){
    if (tagBox && tagBox.isConnected) return tagBox;
    const host = document.getElementById('ihs'); if (!host) return null;
    tagBox = document.createElement('div'); tagBox.className = 'ptags'; host.appendChild(tagBox);
    people.forEach(pp => { pp.el = null; });
    return tagBox;
  }

  const bloomCfg = { strength: .5, radius: .6, threshold: .92 };
  const shadeLit = new Map(), shadeOff = new Map();
  lamps.forEach(g => g.traverse(o => { if (o.isMesh && o.material && o.material.isMeshBasicMaterial && !o.material.map) { shadeLit.set(o, o.material); shadeOff.set(o, smat(lampHex)); } }));
  let enclK = 0, lastShadowAt = 0;
  /* ---------- 카메라 쪽 벽 숨기기 (방 보기를 한 바퀴 돌려도 안이 보여요 · 그림자·빛은 그대로) — 2026-12-08 '화면 돌리기 유연하게' ---------- */
  const cut = [];
  const cutAdd = (o, nx, nz) => o && cut.push({ o, nx, nz, hid: false });
  [...wallsMain, ...wallsBed].forEach(m => { const q = m.position; if (Math.abs(q.z + 2 + T / 2) < .03) cutAdd(m, 0, -1); else if (Math.abs(q.x + 2 + T / 2) < .03) cutAdd(m, -1, 0); });
  trims.forEach(([m, nx, nz]) => cutAdd(m, nx, nz));
  wins.forEach((w, i) => { const df = wdefs[i]; if (df.z < -1.9) cutAdd(w.g, 0, -1); else if (df.x < -1.9) cutAdd(w.g, -1, 0); });
  placed.forEach(g => { if (!g || !g.userData.info || g.userData.info.place !== 'wall') return; const q = g.position; if (q.z < -1.55) cutAdd(g, 0, -1); else if (q.x < -1.55) cutAdd(g, -1, 0); });
  const box = boxOf('all');
  const set = {
    id: 'house:' + r.key, group: root, box, target: box.getCenter(V()).add(V(0, -.2, 0)), names: false,
    house: { lv: d.lv, dims: d }, placed, edit: !!opt.edit, autoRotate: !opt.edit,
    az: SPACE_CAM.all.az, el: SPACE_CAM.all.el, fov: 30, azRange: PI, autoRange: 40 * deg, elMin: 4 * deg, elMax: 84 * deg, zoomIn: .25, zoomOut: 1.7, zoom: 1,   // 한 바퀴 다 돌려요 (카메라 쪽 벽은 숨김)
    look: lk, bloom: bloomCfg, exposure: 1, camFor,
    hotspots: opt.edit ? [] : hotspots,
    walk: walker,
    selected: () => ringOn,
    // 공간에 가까이 (꾸미기 탭 · 'all' = 집 전체) → main.js 가 stage.refocus 로 날아가요
    focus(s){
      focusOn = s || 'all';
      const b = boxOf(focusOn), cam = SPACE_CAM[focusOn] || SPACE_CAM.all;
      set.box = b; set.target = b.getCenter(V()).add(V(0, -.15, 0)); set.az = cam.az; set.el = cam.el;
      return focusOn;
    },
    focused: () => focusOn,
    select(i){
      ringOn = i;
      const g = placed[i];
      ring.visible = !!g;
      if (g) { const b = new THREE.Box3().setFromObject(g), c = b.getCenter(V()), sz = b.getSize(V()); ring.position.set(c.x, (g.userData.info.place === 'floor' ? g.position.y : b.min.y) + .02, c.z); ring.scale.setScalar(clamp(Math.max(sz.x, sz.z) / .6 + .25, .7, 3)); }
    },
    // 꾸미는 중: 끌어서 옮기기 (다시 짓지 않고 자리만)
    moveItem(i, x, z){
      const g = placed[i], p = cu.items[i]; if (!g || !p) return;
      p.x = x; p.z = z; placeItem(g, p, g.userData.info, i);
      if (g.userData.ped) upgrade(g.userData.ped, () => true);
      if (ringOn === i) set.select(i);
    },
    itemAt(obj){ for (let o = obj; o; o = o.parent) if (o.userData && o.userData.hi !== undefined && placed[o.userData.hi] === o) return o.userData.hi; return -1; },
    pop,
    spaceAt(p){   // 무대 좌표 → 공간 (꾸미기: 누른 자리)
      if (d.bal && p.x > GLASS_X) return 'bal';
      if (d.bed && p.z > PART_Z) return 'bed';
      if (d.loft && p.y > LOFT_Y && p.z < LOFT_Z + .05) return 'loft';
      return 'main';
    },
    // list = [{ id, animal, color, nick, v, raw, eye: { x, y, z, yaw } | null, seed }] · eye 가 없으면(밖에서 보는 중) 빈자리에 서 있어요
    setPeople(list){
      const seen = new Set();
      (list || []).slice(0, 10).forEach((pp0, n) => {
        const e = pp0.eye, ok = e && [e.x, e.y, e.z].every(Number.isFinite) && e.x > -2.2 && e.x < XMAX + .2 && e.z > -2.2 && e.z < ZF + .2;
        let pp;
        if (ok) { const up = d.loft && e.y > LOFT_Y + .3, fy = up ? LOFT_TOP : d.bal && e.x > BAL_X0 - .05 ? BAL_Y : 0; pp = { ...pp0, x: e.x, y: fy, z: e.z, ra: e.yaw || 0 }; }
        else { const q = spotFor((pp0.seed >>> 0) + n * 7); pp = { ...pp0, ...q }; }
        seen.add(pp.id);
        let q = people.get(pp.id);
        if (!q || q.animal !== pp.animal || q.color !== pp.color) {
          if (q) { peopleG.remove(q.g); if (q.el) q.el.remove(); }
          const g = buildAvatar(pp.animal, pp.color); g.scale.setScalar(ME_S);
          g.position.set(pp.x, pp.y, pp.z); g.rotation.y = pp.ra || 0;
          peopleG.add(g);
          q = { g, animal: pp.animal, color: pp.color, el: null, born: performance.now() / 1000 };
          people.set(pp.id, q);
        }
        Object.assign(q, { to: V(pp.x, pp.y, pp.z), ra: pp.ra || 0, nick: pp.nick || '', v: !!pp.v, raw: pp });
      });
      people.forEach((q, id) => { if (!seen.has(id)) { peopleG.remove(q.g); if (q.el) q.el.remove(); people.delete(id); } });
    },
    tick(now, dt, cam, S){
      lastNow = now;
      // 방 안(내 눈높이)이면 앞·오른쪽 벽과 천장이 닫혀요
      const p = cam.position, inside = p.x < XMAX && p.z < ZF && p.x > -2 && p.z > -2 && p.y < HM && p.y > -.2;
      if (cut.length) {   // 밖에서 볼 때 카메라 쪽 벽(뒷벽·왼벽)과 그 벽의 창문·벽 장식은 숨겨요
        const orb = S.state !== 'look' && S.state !== 'toLook', dx = p.x - set.target.x, dz = p.z - set.target.z, L = Math.hypot(dx, dz) || 1;
        cut.forEach(c => { const h = orb && (c.nx * dx + c.nz * dz) / L > .2; if (h !== c.hid) { c.hid = h; c.o.traverse(o => o.layers.set(h ? 1 : 0)); } });
      }
      const want = inside && (S.state === 'look' || S.state === 'toLook');
      const k0 = enclK;
      enclK = want ? Math.min(1, enclK + dt / .6) : Math.max(0, enclK - dt / .4);
      if (enclK !== k0 || encl.visible !== enclK > 0) {
        const e = ease(enclK);
        encl.visible = enclK > 0; wallsG.position.y = -(HM + .15) * (1 - e); ceilG.position.y = 1.4 * (1 - e);
      }
      lampK = lerp(lampK, lampOn ? 1 : 0, 1 - Math.exp(-dt * 9));
      const flick = 1 + .015 * Math.sin(now * 13) + .01 * Math.sin(now * 7.3);
      lamp.intensity = (lamp0 ? 5 : 2.5) * lampK * flick;
      extraLamps.forEach(l => { l.intensity = 2.6 * lampK * flick; });
      shadeLit.forEach((m, o) => { o.material = lampK > .5 ? m : shadeOff.get(o); });
      hemi.intensity = .45 + .3 * lampK + (d.lv >= 2 ? .08 : 0);
      ceil.intensity = (d.lv >= 3 ? 1.1 : .7) * (.35 + .65 * lampK) * ease(enclK);
      if (ceil2) ceil2.intensity = .7 * (.35 + .65 * lampK) * ease(enclK);
      if (loftL) loftL.intensity = (1.1 + .9 * ease(enclK)) * (.4 + .6 * lampK);
      bloomCfg.strength = lerp(.5, .26, enclK); bloomCfg.threshold = lerp(.92, 1.05, enclK);
      // 커튼 (모든 창문)
      const ck = curtainK.v;
      curtainK.v = lerp(curtainK.v, curtainK.to, 1 - Math.exp(-dt * 6));
      if (Math.abs(curtainK.v - curtainK.to) < .002) curtainK.v = curtainK.to;
      if (ck !== curtainK.v) {
        const e = ease(curtainK.v);
        wins.forEach(w => w.curtains.forEach(c => { c.position.x = c.userData.x0 * lerp(1, .394, e); c.scale.x = c.userData.sx0 * lerp(1, 1.86, e); }));
        if (curtainK.v === curtainK.to && now - lastShadowAt > .2) { S.shadow(); lastShadowAt = now; }
      }
      const open = 1 - ease(curtainK.v);
      sun.intensity = 26 * (.12 + .88 * open);
      shaft.material.uniforms.alpha.value = .2 * open * (.75 + .25 * (1 - lampK)) * (1 - .6 * enclK);
      dust.material.uniforms.alpha.value = (.25 + .6 * open) * (1 - .5 * enclK);
      dust.material.uniforms.time.value = now;
      dust.material.uniforms.scale.value = S.cam.projectionMatrix.elements[5] * S.bufH() * .5;
      fairy.tick(now, 1);
      wins.forEach(w => { const u = w.view.material.uniforms; u.camL.value.copy(w.view.worldToLocal(cam.position.clone())); if (u.time) u.time.value = now; });
      ticks.forEach(g => g.userData.tick(now));
      bounce.forEach((b, g) => {   // 🧸 아이템마다 다른 움직임 (persona.js 넷째 칸)
        const kind = b.kind || 'bounce', dur = MOTION_DUR[kind] || .55, k = (now - b.t0) / dur, u = g.userData;
        if (u.s0 == null) { u.s0 = g.scale.x; u.y0 = g.position.y; u.ry0 = g.rotation.y; u.rx0 = g.rotation.x; u.rz0 = g.rotation.z; }
        if (k >= 1 || k < 0) { g.scale.setScalar(u.s0); g.position.y = u.y0; g.rotation.set(u.rx0, u.ry0, u.rz0); bounce.delete(g); return; }
        motion(kind, k, g, u);
      });
      // 내 캐릭터 (3인칭 · 방 안에 들어갔을 때만)
      const L = S.lookAt && S.lookAt(), lookOn = !!L && (S.state === 'look' || S.state === 'toLook');
      if (typeof document !== 'undefined') { const b = povButton(S); const v = S.state === 'look' && !opt.edit; if (b.style.display !== (v ? '' : 'none')) b.style.display = v ? '' : 'none'; }
      const mg = meAvatar();
      mg.visible = lookOn && pov.on;
      if (mg.visible) {
        const pos = V(L.x, L.y, L.z), st = walker.seated;
        const moving = meLast ? Math.hypot(pos.x - meLast.x, pos.z - meLast.z) : 0;
        if (moving > .0015 && !st) meYaw += wrapPi(Math.atan2(pos.x - meLast.x, pos.z - meLast.z) - meYaw) * Math.min(1, dt * 12);
        if (st && !walker.anim) meYaw += wrapPi(st.yaw - meYaw) * Math.min(1, dt * 10);
        meMoveK = lerp(meMoveK, moving > .0015 ? 1 : 0, Math.min(1, dt * 10));
        meLast = pos.clone();
        const fy = st && !walker.anim ? st.pos.y - .7 - .02 : footOf2(pos);
        mg.position.set(pos.x, fy + Math.abs(Math.sin(now * 11)) * .045 * meMoveK, pos.z);
        mg.rotation.set(0, meYaw, Math.sin(now * 11) * .06 * meMoveK);
        mg.scale.setScalar(ME_S * (st && !walker.anim ? .95 : 1));
      } else meLast = null;
      // 반려동물 (걷다 쉬다)
      pets.forEach(q => {
        const g = q.g, b = g.userData.base; if (!b) return;
        const walking = Math.sin(now * .12 + q.seed) > -.25;
        if (walking) {
          const u2 = q.u + q.dir * dt * q.sp, [x, z] = petAt(q, u2);
          if (petOK(x, z, q)) {
            const [x0, z0] = petAt(q, q.u); q.u = u2;
            g.position.x = x; g.position.z = z;
            if (Math.hypot(x - x0, z - z0) > 1e-5) g.rotation.y += wrapPi(Math.atan2(x - x0, z - z0) - g.rotation.y) * Math.min(1, dt * 6);
          } else q.dir = -q.dir;
        }
        g.position.y = b.y + (walking ? Math.abs(Math.sin(now * 9 + q.seed)) * .018 : 0);
      });
      // 음표
      for (let j = notes.length - 1; j >= 0; j--) {
        const q = notes[j], k = (now - q.t0) / 1.7;
        if (k >= 1) { root.remove(q.n); notes.splice(j, 1); continue; }
        q.n.visible = k > 0;
        if (k > 0) { q.n.position.set(q.c.x + q.dx * k + Math.sin(k * 9) * .05, q.c.y + .15 + .75 * k, q.c.z + q.dz * k); q.n.scale.setScalar(1.6 * (k < .15 ? k / .15 : 1 - Math.max(0, k - .7) / .3)); }
      }
      // 빛나는 아이템 불빛 (불은 일렁여요 · 샹들리에는 스탠드 불과 같이 켜고 꺼요)
      glowLs.forEach(q => { q.l.intensity = q.k * (q.fire ? 1 + .16 * Math.sin(now * 9 + q.ph) + .1 * Math.sin(now * 14.3 + q.ph) : 1) * (q.hang ? .25 + .75 * lampK : 1); });
      // 뽁 + 반짝
      for (let j = pops.length - 1; j >= 0; j--) {
        const q = pops[j], k = (now - q.t0) / .7;
        if (k >= 1) { q.g.scale.setScalar(q.s0); q.sparks.forEach(m => root.remove(m)); pops.splice(j, 1); continue; }
        const sk = k < .35 ? ease(k / .35) * 1.18 : 1.18 - .18 * ease((k - .35) / .65);
        q.g.scale.setScalar(q.s0 * Math.max(.05, sk));
        q.sparks.forEach(m => { const t = k * .7; m.position.set(q.c.x + m.userData.v.x * t, q.c.y + m.userData.v.y * t - 1.6 * t * t, q.c.z + m.userData.v.z * t); m.scale.setScalar(1 - k); m.rotation.y = now * 6; });
      }
      if (ring.visible) ring.material.opacity = .65 + .3 * Math.sin(now * 5);
      // 놀러 온 사람: 부드럽게 따라가요 + 이름표
      if (people.size) {
        const host = tagsEl();
        people.forEach(q => {
          q.g.position.lerp(q.to, 1 - Math.exp(-dt * 6));
          q.g.rotation.y += wrapPi(q.ra - q.g.rotation.y) * (1 - Math.exp(-dt * 8));
          q.g.position.y = q.to.y + Math.abs(Math.sin(now * 7)) * .03 * Math.min(1, q.g.position.distanceTo(q.to) * 8);
          if (!host) return;
          if (!q.el) {
            q.el = document.createElement('button'); q.el.className = 'ptag';
            q.el.innerHTML = '<b>' + esc(q.nick) + '</b>' + (q.v ? '<i>✅</i>' : '');
            q.el.addEventListener('click', e => { e.stopPropagation(); if (opt.onPerson) opt.onPerson(q.raw); });
            host.appendChild(q.el);
          }
          const P = q.g.position.clone(); P.y += .95;
          const s = P.project(cam), W = window.innerWidth, H = window.innerHeight;
          const vis = s.z < 1 && s.x > -1.05 && s.x < 1.05 && s.y > -1.05 && s.y < 1.05;
          q.el.style.display = vis ? '' : 'none';
          if (vis) q.el.style.transform = 'translate(' + ((s.x + 1) / 2 * W).toFixed(1) + 'px,' + ((1 - s.y) / 2 * H).toFixed(1) + 'px) translate(-50%,-100%)';
        });
      }
      if (encl.visible) { const dd = new Date(); if (dd.getMinutes() !== clockMin) { clockMin = dd.getMinutes(); drawClock(clockTex.userData.cv.getContext('2d'), cS, dd); clockTex.needsUpdate = true; } }
      return true;
    },
    warm(){ encl.visible = true; wallsG.position.y = 0; ceilG.position.y = 0; },
    dispose(){
      closePiano(); disposeSet(root); fairy.dispose(); ownTex.forEach(t => t.dispose()); sparkG.dispose(); noteG.dispose(); stemG.dispose();
      people.forEach(q => { if (q.el) q.el.remove(); }); people.clear(); if (tagBox) tagBox.remove(); if (povBtn) povBtn.remove();
    }
  };
  return set;
}
