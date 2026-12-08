/* 🏢 아파트 동 안 — 1층 현관(로비) · 층마다 복도 (게임 전용 · 릴스는 그대로)
   · 단지를 걷다가(🚶) 동 입구에서 '🏢 들어가기' → 현관 → 🛗 엘리베이터(층 고르기) · 🪜 계단(한 층씩) → 그 층 복도 → 🚪 현관문
   · 복도에는 그 층 집(한 층 5세대)의 문이 나란히 · 호수 문패 · 주민 집은 @아이디 이름표 · 문 밑으로 불빛 · 빈집은 '입주 신청' 쪽지
   · 문에는 도어락 (🔒 잠긴 집 = 빨간 불 · 열린 집 = 초록 불) — 비밀번호는 main.js·서버(007_doorlock.sql)가 확인해요
   · 내 눈높이로 걸어 다녀요 (조이스틱·W A S D · 끌어서 둘러보기) — 무대(set) 모양은 js/game/interior.js 그대로
   · 모양은 기본 도형(kit) · 움직이지 않는 건 합쳐서 가볍게 · 색은 2단계 팔레트만 */
import * as THREE from 'three';
import { C, SKY, kit, mergeStatic } from '../world/index.js';
import { upgrade, canvasTex, textPlate, makeDust, disposeSet, FONT } from './interior.js';
import { sfx } from './sfx.js';
import { buildAvatar } from './house.js';
import { esc } from './ui.js';

const deg = Math.PI / 180, HP = Math.PI / 2, PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
export const EYE = 1.5;
const RAD = .22, CEIL = 2.6, DOOR_W = 1.8;
const DOOR_COLS = [C.indigo, C.brown, C.plum, C.dark, C.dg, C.coral];

/* ---------- 그림 (캔버스) ---------- */
// 바닥: 로비 = 큰 대리석 타일 · 복도 = 테라조(작은 돌 알갱이)
function floorTex(kind){
  const t = canvasTex(256, 256, x => {
    if (kind === 'lobby') {
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? C.cream : C.mold; x.fillRect(i * 128, j * 128, 128, 128); }
      x.strokeStyle = 'rgba(166,157,151,.7)'; x.lineWidth = 3;
      for (let k = 0; k <= 2; k++) { x.beginPath(); x.moveTo(k * 128, 0); x.lineTo(k * 128, 256); x.stroke(); x.beginPath(); x.moveTo(0, k * 128); x.lineTo(256, k * 128); x.stroke(); }
      x.globalAlpha = .08; x.strokeStyle = C.gray; x.lineWidth = 1;
      for (let k = 0; k < 5; k++) { x.beginPath(); x.moveTo(Math.random() * 256, Math.random() * 256); x.bezierCurveTo(Math.random() * 256, Math.random() * 256, Math.random() * 256, Math.random() * 256, Math.random() * 256, Math.random() * 256); x.stroke(); }
    } else {
      x.fillStyle = C.mold; x.fillRect(0, 0, 256, 256);
      const cols = [C.gray, C.lilac, C.cream, C.brown, C.peach];
      for (let k = 0; k < 520; k++) { x.fillStyle = cols[k % cols.length]; x.globalAlpha = .55; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, .8 + Math.random() * 2.2, 0, 7); x.fill(); }
      x.globalAlpha = 1; x.strokeStyle = 'rgba(166,157,151,.6)'; x.lineWidth = 2; x.strokeRect(0, 0, 256, 256);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// 밖 풍경 (해 질 녘 하늘 · 먼 아파트 · 땅) — 높은 층일수록 지평선이 아래로 (내려다보여요)
function skyTex(level, seed = 1){
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return canvasTex(1024, 512, x => {
    const g = x.createLinearGradient(0, 0, 0, 512);
    SKY.forEach(([k, c]) => g.addColorStop(k, c));
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    // 해
    const hy = 512 * clamp(.74 - level * .012, .5, .74);
    const sun = x.createRadialGradient(700, hy - 30, 0, 700, hy - 30, 120); sun.addColorStop(0, 'rgba(255,227,166,.95)'); sun.addColorStop(.25, 'rgba(255,192,97,.6)'); sun.addColorStop(1, 'rgba(255,192,97,0)');
    x.fillStyle = sun; x.fillRect(500, hy - 200, 400, 300);
    // 먼 아파트 (창문 불빛)
    for (let k = 0; k < 16; k++) {
      const w = 40 + rnd() * 50, h = 60 + rnd() * 140, bx = k * 66 + rnd() * 20 - 20, by = hy - h;
      x.fillStyle = k % 3 ? C.dark : C.indigo; x.fillRect(bx, by, w, h + 6);
      for (let r = by + 8; r < hy - 6; r += 12) for (let c = bx + 6; c < bx + w - 6; c += 10) if (rnd() < .55) { x.fillStyle = [C.warm, C.warm2, C.gold, C.pale][(r + c) % 4]; x.globalAlpha = .9; x.fillRect(c, r, 4, 5); x.globalAlpha = 1; }
    }
    // 땅 (잔디 · 길 · 나무)
    x.fillStyle = C.green; x.fillRect(0, hy, 1024, 512 - hy);
    x.fillStyle = C.lilac; x.fillRect(0, hy + (512 - hy) * .45, 1024, (512 - hy) * .12);
    for (let k = 0; k < 26; k++) { const tx = rnd() * 1024, ty = hy + 6 + rnd() * (512 - hy) * .4, r = 8 + rnd() * 14 * (level ? .7 : 1.6); x.fillStyle = k % 2 ? C.dg : C.lg; x.beginPath(); x.arc(tx, ty, r, 0, 7); x.fill(); }
  });
}
const plane = (tex, w, h, basic) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: tex, roughness: .6 }));
  m.userData.ownMat = true; m.userData.ownGeo = true; if (basic) m.userData.keep = true;
  return m;
};
// 엘리베이터 층 표시 (▲ 5 · ▼ L)
function floorDisp(){
  const cv = document.createElement('canvas'); cv.width = 192; cv.height = 96;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (txt, arrow) => {
    const x = cv.getContext('2d');
    x.fillStyle = C.navy; x.fillRect(0, 0, 192, 96);
    x.fillStyle = C.orange; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '900 56px ' + FONT; x.fillText(txt, 116, 52);
    if (arrow) { x.font = '900 36px ' + FONT; x.fillText(arrow, 42, 50); }
    tex.needsUpdate = true;
  };
  return { tex, draw };
}

/* ---------- 엘리베이터 (문 가운데 아래가 0 · +z 쪽을 봐요) ---------- */
function elevator(parent, label){
  const g = new THREE.Group(); parent.add(g);
  const S = new THREE.Group(); g.add(S); const K = kit(S);
  K.b(C.gray, 1.5, 2.45, .12, 0, 1.225, -.02);              // 둘레 판
  K.b(C.lilac, 1.22, 2.18, .02, 0, 1.09, .045);              // 문틀 안쪽
  K.b(C.dark, 1.16, 2.12, .3, 0, 1.06, -.2);                 // 안쪽 (어두운 칸)
  K.b('*' + C.pale, .9, .03, .2, 0, 2.08, -.22);             // 칸 천장 불
  K.b(C.gray, 1.5, .05, .18, 0, 2.47, .03);
  mergeStatic(S);
  const dm = new THREE.MeshStandardMaterial({ color: C.lilac, roughness: .3, metalness: .55, flatShading: true });
  const L = new THREE.Mesh(new THREE.BoxGeometry(.58, 2.1, .04), dm), R = L.clone();
  L.userData.ownGeo = true; L.userData.ownMat = true; L.userData.keep = true; R.userData.keep = true;
  L.position.set(-.29, 1.05, .07); R.position.set(.29, 1.05, .07); g.add(L, R);
  [L, R].forEach(m => { m.castShadow = false; m.receiveShadow = true; });
  const disp = floorDisp(); disp.draw(label, '');
  const dp = plane(disp.tex, .42, .21, true); dp.position.set(0, 2.62, .05); g.add(dp);
  const pan = new THREE.Group(); pan.position.set(.98, 1.1, .02); g.add(pan); const Kp = kit(pan);
  Kp.b(C.gray, .14, .3, .04, 0, 0, 0); Kp.c('*' + C.gold, .035, .02, 0, .06, .025, HP, 0, 0, 12); Kp.c('*' + C.gold, .035, .02, 0, -.06, .025, HP, 0, 0, 12);
  const st = { k: 1, to: 1, until: 0 };
  return {
    g, pan, disp, st,
    open(now, hold = 2.4){ st.to = 1; st.until = now + hold; },
    tick(now, dt){
      if (st.to && now > st.until) st.to = 0;
      const k0 = st.k; st.k = lerp(st.k, st.to, 1 - Math.exp(-dt * 5));
      if (Math.abs(st.k - st.to) < .002) st.k = st.to;
      L.position.x = -.29 - st.k * .52; R.position.x = .29 + st.k * .52;
      return st.k !== k0;
    }
  };
}

/* ---------- 집 현관문 (문 가운데 아래가 0 · +z 쪽을 봐요) ---------- */
function door(parent, unit, seed){
  const g = new THREE.Group(); parent.add(g);
  const S = new THREE.Group(); g.add(S); const K = kit(S);
  const col = unit.lit ? DOOR_COLS[seed % DOOR_COLS.length] : C.gray;
  K.b(C.mold, 1.16, 2.24, .1, 0, 1.12, -.02);                // 문틀
  K.b(col, .98, 2.1, .06, 0, 1.05, .04);                     // 문
  K.b(col === C.gray ? C.lilac : C.navy, .8, .02, .02, 0, 1.75, .075); K.b(col === C.gray ? C.lilac : C.navy, .8, .02, .02, 0, .4, .075);   // 문 무늬 선
  K.b(C.gold, .03, .2, .05, -.36, 1.0, .1); K.b(C.gold, .12, .025, .05, -.31, 1.06, .12);                                              // 손잡이
  K.b(C.dark, .13, .24, .05, -.36, 1.32, .095);              // 도어락 몸통
  K.b('*' + C.blue, .09, .12, .01, -.36, 1.34, .121);        // 숫자판 빛
  K.b(C.brown, .9, .02, .5, 0, .01, .3);                     // 문 앞 매트
  if (unit.lit) K.b('*' + C.warm, .9, .02, .02, 0, .015, .075);   // 문 밑으로 새어 나오는 불빛
  if (unit.me) { K.t(C.dg, .17, .035, 0, 1.6, .1, 0, 0, 0); K.s(C.coral, .04, 0, 1.43, .12); K.s(C.coral, .04, .06, 1.45, .12); }   // 우리 집 리스
  mergeStatic(S);
  // 도어락 불빛 (잠김 = 빨강 · 열림 = 초록) · 빛나게
  const led = new THREE.Mesh(new THREE.SphereGeometry(.016, 8, 6), new THREE.MeshBasicMaterial({ color: C.lg, toneMapped: false }));
  led.position.set(-.36, 1.21, .125); led.userData.keep = true; led.userData.ownMat = true; led.userData.ownGeo = true; led.userData.noPick = true; g.add(led);
  // 문패 (호수) · 이름표 (@아이디)
  const np = plane(textPlate(unit.name, { w: 300, h: 110, fg: C.navy, bg: C.pale, border: C.gold, size: .6 }), .36, .13);
  np.position.set(0, 2.33, .04); g.add(np);
  if (unit.handle) { const tp = plane(textPlate('@' + unit.handle, { w: 420, h: 90, fg: C.pale, bg: C.navy, border: col === C.gray ? C.gold : col, size: .5 }), .46, .1); tp.position.set(.12, 1.62, .076); g.add(tp); }
  else { const sp = plane(textPlate('빈집 · 댓글로 입주 신청', { w: 460, h: 110, fg: C.navy, bg: C.cream, border: C.orange, size: .42 }), .44, .105); sp.position.set(.05, 1.5, .076); sp.rotation.z = -3 * deg; g.add(sp); }
  return { g, led, setLock(locked){ led.material.color.set(locked ? C.orange : C.lg); } };
}

/* =====================================================================
   o = { kind: 'lobby' | 'floor', dong: 0, floor: 1(복도 층 · 1부터), floors: 층수, title: '1동',
         units: [{ u, i, name: '302호', handle?, lit, me }], from: 'door' | 'elev' | 'stairs', seed }
   set 에 더해요: near(pos) → { kind: 'door'|'elev'|'stairs'|'exit'|'mail'|'board', u? } · setLocks({ u: true }) · on(kind, fn)
   ===================================================================== */
export function buildBuildingSet(o){
  const root = new THREE.Group();
  const S = new THREE.Group(); root.add(S); const K = kit(S);
  const hotspots = [], H = {};
  const fire = (k, ...a) => { if (H[k]) H[k](...a); };
  const say = (Sg, at, html, ms) => Sg.say(at, html, ms);
  const lobby = o.kind === 'lobby';
  const PER = o.units.length || 5;
  let rects, X0, X1, Z0, Z1, elev, stairsAt, exitAt = null, look, lookFrom, near = [];
  const doors = [];

  if (lobby) {
    /* ---------------- 1층 현관 (로비) ---------------- */
    X0 = -3; X1 = 3; Z0 = -2.6; Z1 = 3;
    const ft = floorTex('lobby'); ft.repeat.set(3, 2.8);
    const fl = plane(ft, 6, 5.6); fl.rotation.x = -HP; fl.position.set(0, .002, .2); fl.material.roughness = .25; fl.receiveShadow = true; root.add(fl);
    K.b(C.mold, 6.3, .3, 5.9, 0, -.15, .2);
    K.b(C.cream, 6.2, CEIL, .16, 0, CEIL / 2, Z0 - .08);                      // 뒷벽
    K.b(C.cream, .16, CEIL, 5.8, X0 - .08, CEIL / 2, .2); K.b(C.cream, .16, CEIL, 5.8, X1 + .08, CEIL / 2, .2);
    K.b(C.mold, 6.2, .14, .04, 0, .07, Z0 + .02); K.b(C.mold, .04, .14, 5.6, X0 + .02, .07, .2); K.b(C.mold, .04, .14, 5.6, X1 - .02, .07, .2);
    K.b(C.brown, 6.2, 1.0, .03, 0, .5, Z0 + .01);                             // 아랫벽 나무판
    K.b(C.mold, 6.3, .1, 5.9, 0, CEIL + .05, .2);                             // 천장
    [-1.6, .2, 2.0].forEach(z => [-1.2, 1.2].forEach(x => { K.b(C.gray, .62, .02, .62, x, CEIL - .005, z); K.b('*' + C.warm2, .5, .02, .5, x, CEIL - .02, z); }));
    // 앞: 유리 현관문 (밖은 노을 단지)
    K.b(C.gray, 6.2, .3, .12, 0, CEIL - .15, Z1 + .05); K.b(C.gray, .14, CEIL, .12, -1.3, CEIL / 2, Z1 + .05); K.b(C.gray, .14, CEIL, .12, 1.3, CEIL / 2, Z1 + .05);
    K.b(C.cream, 1.7, CEIL, .16, -2.15, CEIL / 2, Z1 + .08); K.b(C.cream, 1.7, CEIL, .16, 2.15, CEIL / 2, Z1 + .08);
    const glass = new THREE.Group(); root.add(glass); const Kg = kit(glass);
    Kg.b('~' + C.blue, 1.24, 2.25, .02, -.63, 1.15, Z1 + .02); Kg.b('~' + C.blue, 1.24, 2.25, .02, .63, 1.15, Z1 + .02);
    Kg.b(C.gray, .03, .5, .05, -.1, 1.1, Z1 - .02); Kg.b(C.gray, .03, .5, .05, .1, 1.1, Z1 - .02);
    const out = plane(skyTex(0, o.seed), 26, 13, true); out.position.set(0, 3.4, Z1 + 7); out.rotation.y = PI; root.add(out);
    exitAt = V(0, 1.2, Z1 - .3);
    hotspots.push({ id: 'exit', emoji: '🚪', name: '밖으로', obj: glass, at: V(0, 1.9, Z1 - .05), tap(){ fire('exit'); } });
    // 큰 간판 (뒷벽 위)
    const sign = plane(textPlate((o.town || '랜선아파트') + ' ' + o.title, { w: 900, h: 200, fg: C.gold, bg: C.navy, border: C.gold, size: .5 }), 1.24, .275, true);
    sign.position.set(.245, 2.2, Z0 + .01);   // 엘리베이터와 계단 사이 root.add(sign);
    // 엘리베이터 (뒷벽 왼쪽)
    elev = elevator(root, 'L'); elev.g.position.set(-1.15, 0, Z0 + .02);
    elev.st.k = 0; elev.st.to = 0;
    // 계단 (뒷벽 오른쪽 출입구 → 뒤로 올라가는 계단)
    K.b(C.mold, .12, 2.2, .2, .95, 1.1, Z0); K.b(C.mold, .12, 2.2, .2, 2.25, 1.1, Z0); K.b(C.mold, 1.42, .14, .2, 1.6, 2.2, Z0);
    for (let s = 0; s < 9; s++) K.b(s % 2 ? C.mold : C.cream, 1.2, .17, .3, 1.6, .085 + s * .17, Z0 - .25 - s * .3);
    K.b(C.gray, 1.2, 3, .1, 1.6, 1.5, Z0 - 3.0); K.b(C.cream, .1, 3, 2.9, .98, 1.5, Z0 - 1.5); K.b(C.cream, .1, 3, 2.9, 2.22, 1.5, Z0 - 1.5);
    K.b(C.gold, .04, .04, 2.6, 2.12, 1.4, Z0 - 1.3, -32 * deg);
    K.b('*' + C.pale, .7, .03, .2, 1.6, 2.9, Z0 - 1.6);
    const st = plane(textPlate('🪜 계단', { w: 300, h: 100, fg: '#ffffff', bg: C.lg, border: C.pale, size: .5 }), .46, .15, true); st.position.set(1.6, 2.42, Z0 + .02); root.add(st);
    stairsAt = V(1.6, 1.2, Z0 + .2);
    // 우편함 (왼벽)
    const mail = new THREE.Group(); root.add(mail); const Km = kit(mail);
    const rows = Math.min(6, Math.max(2, o.floors)), cols = PER;
    Km.b(C.gray, .14, rows * .22 + .1, cols * .3 + .1, X0 + .07, .9 + rows * .11, -.2);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { Km.b(r % 2 ? C.mold : C.cream, .02, .18, .26, X0 + .15, .95 + r * .22, -.2 - (cols - 1) * .15 + c * .3); Km.b(C.gold, .02, .02, .08, X0 + .165, 1.0 + r * .22, -.2 - (cols - 1) * .15 + c * .3); }
    const mp = plane(textPlate('📬 우편함', { w: 320, h: 90, fg: C.navy, bg: C.pale, border: C.gold, size: .5 }), .5, .14); mp.position.set(X0 + .17, 1.12 + rows * .22, -.2); mp.rotation.y = HP; root.add(mp);
    hotspots.push({ id: 'mail', emoji: '📬', name: '우편함', obj: mail, at: V(X0 + .2, 1.3 + rows * .11, -.2), tap(Sg){ sfx.play('pop'); say(Sg, V(X0 + .3, 1.5, -.2), '📬 ' + o.title + ' 우편함 · 주민 <b>' + o.residents + '세대</b>' + (o.mine ? '<br><small>우리 집 우편함엔 🎁 관리사무소 소식이 와 있어요</small>' : ''), 2600); } });
    // 게시판 (오른벽)
    const board = new THREE.Group(); root.add(board);
    const bt = canvasTex(420, 300, x => {
      x.fillStyle = C.brown; x.fillRect(0, 0, 420, 300); x.fillStyle = C.cream; x.fillRect(14, 14, 392, 272);
      x.fillStyle = C.navy; x.font = '900 34px ' + FONT; x.textAlign = 'center'; x.fillText('📋 ' + o.title + ' 알림', 210, 56);
      x.font = '700 22px ' + FONT; x.textAlign = 'left';
      ['🧹 복도에 물건 두지 않기', '🔇 밤 10시 뒤엔 조용히', '♻️ 분리수거장은 단지 앞에', '🔐 도어락 번호는 비밀!'].forEach((t, k) => x.fillText(t, 36, 112 + k * 42));
      x.fillStyle = C.orange; [[60, 20], [360, 24]].forEach(([px, py]) => { x.beginPath(); x.arc(px, py, 8, 0, 7); x.fill(); });
    });
    const bp = plane(bt, 1.1, .78); bp.position.set(X1 - .02, 1.45, -.4); bp.rotation.y = -HP; board.add(bp);
    hotspots.push({ id: 'board', emoji: '📋', name: '게시판', obj: board, at: V(X1 - .1, 1.85, -.4), tap(Sg){ sfx.play('tick'); say(Sg, V(X1 - .3, 1.5, -.4), '📋 <b>도어락 번호는 가족·친구에게만!</b><br><small>진짜 집이나 휴대폰 비밀번호는 쓰지 마세요</small>', 3000); } });
    // 의자 · 화분
    K.b(C.brown, 1.2, .08, .4, X1 - .3, .45, 1.6, 0, HP, 0); K.b(C.dark, .06, .42, .3, X1 - .3, .21, 1.1, 0, 0, 0); K.b(C.dark, .06, .42, .3, X1 - .3, .21, 2.1);
    K.c(C.coral, .22, .45, X0 + .4, .225, 2.5); K.s(C.lg, .34, X0 + .4, .75, 2.5, 1, 1.2, 1); K.s(C.dg, .24, X0 + .5, 1.05, 2.45);
    rects = [[X0 + .3, X1 - .3, Z0 + .3, Z1 - .35]];
    const solid = [[X1 - .55, X1, 1.0, 2.25], [X0, X0 + .75, 2.1, Z1]];
    rects.solid = solid;
    if (o.from === 'elev') { lookFrom = { pos: V(-1.15, EYE + .02, Z0 - .25), yaw: 0, pitch: -4 * deg, fov: 70 }; look = { pos: V(-1.0, EYE, Z0 + 1.5), yaw: 12 * deg, pitch: -3 * deg, fov: 84 }; }
    else if (o.from === 'stairs') { lookFrom = { pos: V(1.6, EYE + .5, Z0 - 1.2), yaw: 0, pitch: -14 * deg, fov: 70 }; look = { pos: V(1.4, EYE, Z0 + 1.5), yaw: -12 * deg, pitch: -3 * deg, fov: 84 }; }
    else { lookFrom = { pos: V(0, EYE + .1, Z1 + .5), yaw: PI, pitch: -3 * deg, fov: 66 }; look = { pos: V(.2, EYE, Z1 - .55), yaw: PI, pitch: -2 * deg, fov: 84 }; }
  } else {
    /* ---------------- 층 복도 (한쪽은 집 문 · 한쪽은 난간 너머 노을) ---------------- */
    const span = PER * DOOR_W;
    X0 = -span / 2 - 1.7; X1 = span / 2 + 1.7; Z0 = -1; Z1 = 1.6;
    const L = X1 - X0;
    const ft = floorTex('hall'); ft.repeat.set(L / 1.6, 1.5);
    const fl = plane(ft, L, Z1 - Z0); fl.rotation.x = -HP; fl.position.set((X0 + X1) / 2, .002, (Z0 + Z1) / 2); fl.material.roughness = .4; fl.receiveShadow = true; root.add(fl);
    K.b(C.mold, L + .3, .3, Z1 - Z0 + .5, (X0 + X1) / 2, -.15, (Z0 + Z1) / 2 + .1);
    K.b(C.cream, L, CEIL, .16, (X0 + X1) / 2, CEIL / 2, Z0 - .08);             // 문 있는 벽
    K.b(C.mold, L, .12, .04, (X0 + X1) / 2, .06, Z0 + .02);
    K.b(C.mold, L + .3, .12, Z1 - Z0 + .6, (X0 + X1) / 2, CEIL + .06, (Z0 + Z1) / 2 + .15);   // 천장
    for (let x = X0 + 1.2; x < X1 - .6; x += 2.4) K.b('*' + C.pale, .5, .03, .5, x, CEIL - .02, .1);
    // 난간 (허리 높이 벽 + 손잡이 + 기둥) — 위는 트여서 노을 단지가 보여요
    K.b(C.cream, L, 1.0, .14, (X0 + X1) / 2, .5, Z1 + .07); K.b(C.mold, L, .06, .22, (X0 + X1) / 2, 1.03, Z1 + .07); K.b(C.gray, L, .04, .06, (X0 + X1) / 2, 1.1, Z1 + .03);
    for (let x = X0; x <= X1 + .01; x += L / Math.max(2, Math.round(L / 3))) K.b(C.cream, .2, CEIL, .2, x, CEIL / 2, Z1 + .08);
    const out = plane(skyTex(o.floor, o.seed + o.floor), 34, 17, true); out.position.set((X0 + X1) / 2, 2.0 - Math.min(6, o.floor * .35), Z1 + 9); out.rotation.y = PI; root.add(out);
    hotspots.push({ id: 'view', emoji: '🌇', name: '노을', label: false, obj: out, tap(Sg){ sfx.play('tick'); say(Sg, V((X0 + X1) / 2, 1.6, Z1), '🌇 ' + o.floor + '층에서 본 노을 · <b>예쁘다!</b>', 2200); } });
    // 엘리베이터 (왼쪽 끝 벽 · +x 쪽을 봐요)
    K.b(C.cream, .16, CEIL, Z1 - Z0 + .3, X0 - .08, CEIL / 2, (Z0 + Z1) / 2);
    elev = elevator(root, String(o.floor)); elev.g.position.set(X0 + .02, 0, .05); elev.g.rotation.y = HP;
    if (o.from !== 'elev') { elev.st.k = 0; elev.st.to = 0; }
    // 계단 (오른쪽 끝 → 위·아래로)
    K.b(C.mold, .16, CEIL, .3, X1 - .08, CEIL / 2, Z0 + .1);
    for (let s = 0; s < 8; s++) { K.b(s % 2 ? C.mold : C.cream, .3, .17, 1.1, X1 + .2 + s * .3, .085 + s * .17, Z0 + .62); K.b(s % 2 ? C.mold : C.cream, .3, .02, 1.0, X1 + .2 + s * .3, -.17 * s - .02, Z1 - .45); }
    K.b(C.cream, 3, CEIL * 2, .12, X1 + 1.4, CEIL / 2 - .4, Z0 - .02); K.b(C.cream, .12, CEIL * 2, Z1 - Z0, X1 + 2.7, CEIL / 2 - .4, (Z0 + Z1) / 2);
    K.b(C.gold, 2.6, .04, .04, X1 + 1.3, 1.6, Z0 + .1, 0, 0, 30 * deg);
    const sl = plane(textPlate('🪜 계단 ' + (o.floor < o.floors ? '▲' : '') + (o.floor > 0 ? '▼' : ''), { w: 340, h: 100, fg: '#ffffff', bg: C.lg, border: C.pale, size: .5 }), .5, .15, true);
    sl.position.set(X1 - .04, 2.25, (Z0 + Z1) / 2); sl.rotation.y = -HP; root.add(sl);
    stairsAt = V(X1 - .2, 1.2, (Z0 + Z1) / 2);
    // 집 문 (왼쪽부터 01호 · 02호 …)
    o.units.forEach((u, k) => {
      const x = (k - (PER - 1) / 2) * DOOR_W, D = door(root, u, (o.seed + u.i * 7) | 0);
      D.g.position.set(x, 0, Z0 + .01);
      const at = V(x, 2.05, Z0 + .3);
      const h = { id: 'door' + k, emoji: u.me ? '🏠' : u.lit ? '🚪' : '📭', name: u.name, obj: D.g, at, pad: .05, tap(){ fire('door', k); } };
      hotspots.push(h);
      doors.push({ ...D, x, u, h });
    });
    // 작은 물건: 소화전 · 화분 · 우산
    K.b(C.coral, .4, .55, .14, X0 + 1.15, 1.0, Z0 + .08); K.b(C.cream, .3, .1, .01, X0 + 1.15, 1.12, Z0 + .155);
    K.c(C.brown, .14, .3, X1 - .7, .15, Z1 - .2); K.s(C.lg, .2, X1 - .7, .45, Z1 - .2, 1, 1.3, 1);
    rects = [[X0 + .35, X1 + .05, Z0 + .45, Z1 - .2]];
    rects.solid = [[X1 - .95, X1 - .45, Z1 - .45, Z1]];
    const mid = (Z0 + Z1) / 2;
    if (o.from === 'stairs-up') { lookFrom = { pos: V(X1 + 1.0, EYE - .55, Z1 - .45), yaw: -HP, pitch: 8 * deg, fov: 70 }; look = { pos: V(X1 - .6, EYE, mid + .2), yaw: -HP - 24 * deg, pitch: -3 * deg, fov: 84 }; }
    else if (o.from === 'stairs-down') { lookFrom = { pos: V(X1 + 1.0, EYE + .6, Z0 + .62), yaw: -HP, pitch: -16 * deg, fov: 70 }; look = { pos: V(X1 - .6, EYE, mid + .2), yaw: -HP - 24 * deg, pitch: -3 * deg, fov: 84 }; }
    else if (/^unit:/.test(o.from || '')) {   // 집에서 나왔어요 → 방금 나온 문과 복도가 보이게
      const ux = (clamp(+o.from.slice(5) || 0, 0, PER - 1) - (PER - 1) / 2) * DOOR_W;
      lookFrom = { pos: V(ux, EYE, Z0 + .15), yaw: 0, pitch: -2 * deg, fov: 70 }; look = { pos: V(ux + .75, EYE, Z0 + 1.45), yaw: 205 * deg, pitch: -3 * deg, fov: 84 };
    }
    else { lookFrom = { pos: V(X0 - .25, EYE + .02, .05), yaw: HP, pitch: -4 * deg, fov: 70 }; look = { pos: V(X0 + .9, EYE, mid + .2), yaw: HP + 24 * deg, pitch: -3 * deg, fov: 84 }; }
  }
  hotspots.push({ id: 'elev', emoji: '🛗', name: '엘리베이터', obj: elev.g, at: lobby ? V(-1.15, 2.2, Z0 + .3) : V(X0 + .3, 2.2, .05), tap(){ fire('elev'); } });
  hotspots.push({ id: 'stairs', emoji: '🪜', name: '계단', obj: null, at: stairsAt.clone().setY(1.9), tap(){ fire('stairs'); } });
  // 계단은 손가락으로 누를 물건이 없어서 투명한 판을 하나 둬요
  { const m = new THREE.Mesh(new THREE.BoxGeometry(lobby ? 1.2 : .3, 2.2, lobby ? .3 : 1.6), new THREE.MeshBasicMaterial({ visible: false }));
    m.position.copy(stairsAt).setY(1.1); m.userData.ownGeo = true; m.userData.ownMat = true; m.userData.keep = true; m.userData.noPick = true; root.add(m); hotspots[hotspots.length - 1].obj = m; }
  hotspots.forEach(h => { if (!h.at) h.at = new THREE.Box3().setFromObject(h.obj).getCenter(new THREE.Vector3()); });

  // 가까이 갈 수 있는 곳 (아래 '들어가기' 버튼)
  near = [{ kind: 'elev', p: lobby ? V(-1.15, 0, Z0) : V(X0, 0, .05) }, { kind: 'stairs', p: stairsAt.clone().setY(0) }];
  if (exitAt) near.push({ kind: 'exit', p: exitAt.clone().setY(0) });
  doors.forEach((d, k) => near.push({ kind: 'door', u: k, p: V(d.x, 0, Z0) }));

  mergeStatic(S);
  const bb = new THREE.Box3(), sz = new THREE.Vector3();
  upgrade(root, ob => { bb.setFromObject(ob).getSize(sz); return !(sz.x > 4 || sz.z > 4 || sz.y < .03); });

  /* 빛 */
  const lights = new THREE.Group(); root.add(lights);
  const cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
  const key = new THREE.DirectionalLight(lobby ? '#ffe3a6' : '#f4ae6e', lobby ? 1.2 : 1.6);
  key.position.set(cx + 3, 6, lobby ? 6 : 8); key.target.position.set(cx, 0, cz);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 3; key.shadow.bias = -.0006; key.shadow.normalBias = .02;
  const hw = (X1 - X0) / 2 + 1;
  Object.assign(key.shadow.camera, { left: -hw, right: hw, top: 5, bottom: -5, near: 1, far: 24 }); key.shadow.camera.updateProjectionMatrix();
  lights.add(key, key.target);
  const pts = lobby ? [[0, -1.6], [0, .2], [0, 2.0]] : [[X0 + 1.2, .1], [cx, .1], [X1 - 1.2, .1]];
  pts.forEach(([x, z]) => { const p = new THREE.PointLight('#ffe3a6', lobby ? 1.5 : 2.2, 6, 2); p.position.set(x, CEIL - .25, z); lights.add(p); });
  lights.add(new THREE.HemisphereLight('#f1e7d8', '#6e4f43', .8));
  const dust = makeDust(Array.from({ length: 30 }, () => V(lerp(X0, X1, Math.random()), .4 + Math.random() * 2, lerp(Z0, Z1, Math.random()))), { color: C.pale, size: .02, alpha: .45 });
  root.add(dust);

  /* 걷기 (house.js 와 같은 모양: reset · step · climb) */
  const free = (x, z) => rects.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1) && !(rects.solid || []).some(([x0, x1, z0, z1]) => x > x0 - RAD && x < x1 + RAD && z > z0 - RAD && z < z1 + RAD);
  const walker = {
    reset(){}, climb(){ return false; }, free,
    step(L, f, s, dt){
      if (!f && !s) return false;
      const m = Math.hypot(f, s); if (m > 1) { f /= m; s /= m; }
      const dist = 1.7 * Math.min(dt, .12), n = Math.max(1, Math.ceil(dist / .05)), sp = dist / n;
      const fx = Math.sin(L.yaw), fz = Math.cos(L.yaw), dx = (fx * f - fz * s) * sp, dz = (fz * f + fx * s) * sp;
      let moved = false;
      for (let k = 0; k < n; k++) {
        if (free(L.pos.x + dx, L.pos.z)) { L.pos.x += dx; moved = true; }
        if (free(L.pos.x, L.pos.z + dz)) { L.pos.z += dz; moved = true; }
      }
      L.pos.y = EYE + Math.sin((L.pos.x + L.pos.z) * 7) * .008;
      return moved;
    }
  };

  /* 같은 동 같은 층에 있는 다른 사람 (online.js → main.js → setPeople) */
  const people = new Map(), peopleG = new THREE.Group(); root.add(peopleG);
  let tagBox = null;
  const tagsEl = () => {
    if (tagBox && tagBox.isConnected) return tagBox;
    const host = document.getElementById('ihs'); if (!host) return null;
    tagBox = document.createElement('div'); tagBox.className = 'ptags'; host.appendChild(tagBox);
    people.forEach(q => { q.el = null; });
    return tagBox;
  };
  const inRect = (x, z) => rects.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  const spotFor = seed => {   // 자리를 안 보낸 사람: 아이디마다 정해진 자리
    const [x0, x1, z0, z1] = rects[0], a = (seed % 1000) / 1000, b = ((seed >>> 10) % 1000) / 1000;
    return { x: lerp(x0 + .3, x1 - .3, a), z: lerp(z0 + .2, z1 - .2, b), ra: (seed % 628) / 100 };
  };
  function setPeople(list){
    const seen = new Set();
    (list || []).slice(0, 12).forEach((p0, n) => {
      const e = p0.eye, ok = e && [e.x, e.z].every(Number.isFinite) && inRect(e.x, e.z);
      const q0 = ok ? { x: e.x, z: e.z, ra: e.yaw || 0 } : spotFor((p0.seed >>> 0) + n * 7);
      seen.add(p0.id);
      let q = people.get(p0.id);
      if (!q || q.animal !== p0.animal || q.color !== p0.color) {
        if (q) { peopleG.remove(q.g); if (q.el) q.el.remove(); }
        const g = buildAvatar(p0.animal, p0.color); g.position.set(q0.x, 0, q0.z); g.rotation.y = q0.ra;
        peopleG.add(g);
        q = { g, animal: p0.animal, color: p0.color, el: null };
        people.set(p0.id, q);
      }
      Object.assign(q, { to: V(q0.x, 0, q0.z), ra: q0.ra, nick: p0.nick || '', v: !!p0.v, raw: p0 });
    });
    people.forEach((q, id) => { if (!seen.has(id)) { peopleG.remove(q.g); if (q.el) q.el.remove(); people.delete(id); } });
  }
  function tickPeople(now, dt, cam){
    if (!people.size) return false;
    const host = tagsEl(), W = window.innerWidth, H = window.innerHeight;
    people.forEach(q => {
      q.g.position.lerp(q.to, 1 - Math.exp(-dt * 4));
      q.g.rotation.y += Math.atan2(Math.sin(q.ra - q.g.rotation.y), Math.cos(q.ra - q.g.rotation.y)) * (1 - Math.exp(-dt * 8));
      q.g.position.y = Math.abs(Math.sin(now * 7)) * .03 * Math.min(1, q.g.position.distanceTo(q.to) * 8);
      if (!host) return;
      if (!q.el) {
        q.el = document.createElement('button'); q.el.className = 'ptag';
        q.el.innerHTML = '<b>' + esc(q.nick) + '</b>' + (q.v ? '<i>✅</i>' : '');
        q.el.addEventListener('click', ev => { ev.stopPropagation(); if (o.onPerson) o.onPerson(q.raw); });
        host.appendChild(q.el);
      }
      const P = q.g.position.clone(); P.y += 1.15;
      const s = P.project(cam);
      const vis = s.z < 1 && s.x > -1.05 && s.x < 1.05 && s.y > -1.05 && s.y < 1.05;
      q.el.style.display = vis ? '' : 'none';
      if (vis) q.el.style.transform = 'translate(' + ((s.x + 1) / 2 * W).toFixed(1) + 'px,' + ((1 - s.y) / 2 * H).toFixed(1) + 'px) translate(-50%,-100%)';
    });
    return true;
  }

  const box = new THREE.Box3(V(X0 - .2, -.3, Z0 - .2), V(X1 + .2, CEIL + .1, Z1 + .2));
  const set = {
    id: lobby ? 'lobby' : 'floor' + o.floor, kind: o.kind, floor: o.floor || 0, group: root, box, target: V(cx, 1.0, cz),
    names: 'look', autoLook: true, introDur: o.from === 'door' ? 1.6 : 1.2, look, lookFrom,
    az: Math.PI / 4, el: 34 * deg, fov: 34, azRange: 40 * deg, elMin: 12 * deg, elMax: 62 * deg, zoomIn: .42, zoomOut: 1.25, zoom: 1, introAz: -28 * deg,
    bloom: { strength: lobby ? .3 : .42, radius: .5, threshold: .92 },
    hotspots, walk: walker,
    on(k, fn){ H[k] = fn; return set; },
    elevator: elev,
    // 지금 가까이 있는 곳 (발 기준 1.1m 안에서 가장 가까운 것)
    near(pos){
      let best = null;
      near.forEach(q => { const d = Math.hypot(pos.x - q.p.x, pos.z - q.p.z); if (d < 1.25 && (!best || d < best.d)) best = { ...q, d }; });
      return best;
    },
    setLocks(map){
      doors.forEach((d, k) => {
        const lk = !!(map && map[k]);
        d.setLock(lk);
        const em = d.u.me ? '🏠' : !d.u.lit ? '📭' : lk ? '🔒' : '🚪';
        if (d.h.emoji !== em) { d.h.emoji = em; const i = d.h.el && d.h.el.querySelector('i'); if (i) i.textContent = em; }
      });
    },
    doorAt: k => doors[k] ? doors[k].g.getWorldPosition(new THREE.Vector3()) : null,
    tick(now, dt, cam){
      dust.material.uniforms.time.value = now; dust.material.uniforms.scale.value = cam.projectionMatrix.elements[5] * 600;
      const a = elev.tick(now, dt);
      tickPeople(now, dt, cam);
      return a || true;
    },
    setPeople,
    dispose(){ people.forEach(q => { if (q.el) q.el.remove(); }); if (tagBox) tagBox.remove(); disposeSet(root); }
  };
  return set;
}
