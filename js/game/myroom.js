/* 🛋️ 주민 방 실내 — 릴스와 같은 buildRoom 방(같은 아이디 = 같은 주사위 = 같은 방)을 영화처럼 보여줘요.
   (릴스 방은 그대로. 여기서만 빛·그림자·창밖 풍경을 더해요)
   · 스탠드 불빛(그림자) + 창문으로 들어오는 노을빛(창틀 무늬 그림자) + 빛줄기 + 떠다니는 먼지
   · 창밖은 시차가 있는 노을 풍경 (js/game/winview.js)
   · 누를 수 있는 것: 💡 스탠드(불 켜기·끄기) · 🪟 창문(커튼) · 직업·취미 소품(말풍선)
   · 👀 방 안으로: 나머지 벽 두 면 + 천장 + 문(호수 문패) + 시계(지금 시각) + 달력이 생기고, 방 한가운데서 둘러봐요 */
import * as THREE from 'three';
import { buildRoom, makeProp, propFor } from '../reel-props.js';
import { propInfo } from '../room-style.js';
import { C, kit, mat } from '../world/index.js';
import { upgrade, smat, canvasTex, textPlate, contactShadow, makeDust, makeShaft, disposeSet, FONT } from './interior.js';
import { windowView } from './winview.js';
import { wallpaperTex, floorTex, fairyLights, PAPERS } from './surfaces.js';
import { $, esc, fitText } from './ui.js';
import { sfx } from './sfx.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const clamp01 = x => clamp(x, 0, 1);
const lerp = (a, b, k) => a + (b - a) * k;
const ease = x => x * x * (3 - 2 * x);
const deg = Math.PI / 180, HP = Math.PI / 2;
const near = (a, b, e = .012) => Math.abs(a - b) < e;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- 이름표 카드 (화면 아래) ---------- */
// "1동 302호" + "@아이디 님의 방" + 직업·취미 칩 + "○일차 입주" (+ 1호 배지). 아이디는 자르지 않고 글자를 줄여요
// info.verified = 인스타 아이디를 인증한 주인 → 아이디 옆 ✅
export function fillTag(r, info){
  $('rmUnit').textContent = info.unit;
  $('rmBadge').hidden = !info.first;
  $('rmDay').textContent = info.day ? info.day + '일차 입주' : '';
  $('rmName').innerHTML = '<span class="id">@' + esc(r.id) + '</span>' + (info.verified ? '<span class="vchk" title="인증한 주인">✅</span>' : '') + '<span class="nim"> 님의 방</span>';
  const jobE = (r.jobList && r.jobList[0]) || '', hobE = (r.hobList && r.hobList[0]) || '';
  $('rmChips').innerHTML = [[jobE, r.jobL], [hobE, r.hobL]].filter(c => c[1]).map(c => '<span class="chip">' + esc((c[0] ? c[0] + ' ' : '') + c[1]) + '</span>').join('');
  $('rmPrev').disabled = !info.prev; $('rmNext').disabled = !info.next;
  fitTag();
}
export function fitTag(){
  fitText($('rmName'), 25, 11);
  document.querySelectorAll('#rmChips .chip').forEach(n => fitText(n, 15, 10));
}

/* ---------- 창문 빛 무늬 (창틀 십자) — 노을빛 스포트라이트에 씌워요 ---------- */
export function windowMask(light, corners, bars){
  const S = 256, cam = light.shadow.camera, v = new THREE.Vector3();
  const toPx = p => { v.copy(p).project(cam); return [(v.x + 1) / 2 * S, (1 - (v.y + 1) / 2) * S]; };
  return canvasTex(S, S, (x) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
    try { x.filter = 'blur(2.5px)'; } catch (e) { /* 흐림 없이 */ }
    x.fillStyle = '#fff8ec'; x.beginPath(); corners.map(toPx).forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill();
    x.strokeStyle = '#000'; x.lineCap = 'butt';
    bars.forEach(([p, q, w]) => { const [a, b] = toPx(p), [c, d] = toPx(q); x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); });
    try { x.filter = 'none'; } catch (e) { /* */ }
  });
}

/* ---------- 방 안 시점 고르기: 가구에 막히지 않고 앞이 가장 트인 자리 ---------- */
const lookDir = (yaw, pitch) => V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
function pickLook(room, skip, wants = []){
  const meshes = [], boxes = [], rc = new THREE.Raycaster();
  room.traverse(o => { if (o.isMesh && o.visible && !skip(o)) { meshes.push(o); const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()); if (s.x < 3 && s.z < 3 && b.max.y > .3) boxes.push(b); } });
  // 가구와 바닥에서 떨어진 거리 (가까운 가구가 화면을 가리지 않게)
  const clearOf = p => { let m = 9; boxes.forEach(b => { const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z); m = Math.min(m, Math.hypot(dx, dz)); }); return m; };
  const aim = V(-.8, .9, -.8), FAR = 2.3, EYE = 1.58;
  const cands = [];
  for (const x of [-.4, .2, .8, 1.3]) for (const z of [-.4, .2, .8, 1.3]) if (x + z >= .4) cands.push(V(x, EYE, z));   // 앞쪽(열린 쪽) 절반, 벽에서 0.7m 넘게
  let best = null;
  cands.forEach(p => {
    const clear = clearOf(p);
    if (clear < .05) return;   // 가구 위·속은 안 돼요
    const yaws = [], y0 = Math.atan2(aim.x - p.x, aim.z - p.z);
    [0, -12, 12, -24, 24, -36, 36].forEach(o => yaws.push(y0 + o * deg));
    wants.forEach(w => yaws.push(Math.atan2(w.p.x - p.x, w.p.z - p.z)));
    yaws.forEach(yaw => {
      const pitch = -15 * deg;
      let cost = Math.max(0, .6 - clear) * 6 + Math.hypot(p.x - .55, p.z - .55) * .05;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 2; j++) {
        rc.set(p, lookDir(yaw + i * 6.5 * deg, pitch + j * 10 * deg)); rc.far = FAR;
        const h = rc.intersectObjects(meshes, false)[0];
        if (h) { const k = (FAR - h.distance) / FAR; cost += k * k * (1.3 - Math.abs(i) * .14 - Math.abs(j) * .08) + (h.distance < 1.1 ? .5 : 0); }
      }
      // 꼭 보이면 좋은 것 (창밖 노을 · 스탠드): 화면 안에 있고 가리는 게 없으면 점수
      wants.forEach(w => {
        const q = w.p.clone().sub(p), dist = q.length(), wy = Math.atan2(q.x, q.z), wp = Math.asin(q.y / dist);
        let dy = wy - yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
        if (Math.abs(dy) > 15 * deg || Math.abs(wp - pitch) > 27 * deg) return;
        rc.set(p, q.normalize()); rc.far = dist - .15;
        if (!rc.intersectObjects(meshes, false).length) cost -= w.w;
      });
      if (!best || cost < best.cost) best = { pos: p, yaw, pitch, cost };
    });
  });
  return best || { pos: V(1.1, EYE, 1.1), yaw: -3 * Math.PI / 4, pitch: -15 * deg };
}

/* ---------- 시계 · 달력 · 문패 ---------- */
export function drawClock(x, S, d){
  x.clearRect(0, 0, S, S);
  x.fillStyle = C.cream; x.beginPath(); x.arc(S / 2, S / 2, S * .46, 0, Math.PI * 2); x.fill();
  x.lineWidth = S * .05; x.strokeStyle = C.dark; x.stroke();
  x.fillStyle = C.dark;
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r0 = S * (i % 3 ? .36 : .33); x.save(); x.translate(S / 2, S / 2); x.rotate(a); x.fillRect(-S * .012, -S * .41, S * .024, S * .41 - r0 + S * .04); x.restore(); }
  const h = d.getHours() % 12 + d.getMinutes() / 60, m = d.getMinutes();
  const hand = (a, len, w, c) => { x.save(); x.translate(S / 2, S / 2); x.rotate(a); x.fillStyle = c; x.beginPath(); x.roundRect ? x.roundRect(-w / 2, -len, w, len + S * .05, w / 2) : x.rect(-w / 2, -len, w, len + S * .05); x.fill(); x.restore(); };
  hand(h / 12 * Math.PI * 2, S * .22, S * .045, C.dark);
  hand(m / 60 * Math.PI * 2, S * .33, S * .03, C.plum);
  x.fillStyle = C.orange; x.beginPath(); x.arc(S / 2, S / 2, S * .035, 0, Math.PI * 2); x.fill();
}
export function calendarTex(dayNo){
  const d = new Date();
  return canvasTex(192, 240, (x, w, h) => {
    x.fillStyle = C.cream; x.fillRect(0, 0, w, h);
    x.fillStyle = C.orange; x.fillRect(0, 0, w, 62);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '900 36px ' + FONT; x.fillText((d.getMonth() + 1) + '월', w / 2, 34);
    x.fillStyle = C.navy; x.font = '900 104px ' + FONT; x.fillText(String(d.getDate()), w / 2, 136);
    x.fillStyle = C.plum; fitFont2(x, '랜선 ' + dayNo + '일차', 700, 26, w * .86); x.fillText('랜선 ' + dayNo + '일차', w / 2, 208);
  });
}
function fitFont2(x, text, weight, size, maxW){ x.font = weight + ' ' + size + 'px ' + FONT; const w = x.measureText(text).width; if (w > maxW) x.font = weight + ' ' + Math.floor(size * maxW / w) + 'px ' + FONT; }

/* =====================================================================
   방 무대 만들기
   r: 주민 · opt: { core, unit: "1동 302호", dayNo, first, custom, edit }
     custom: 꾸민 방 (js/room-style.js 모양) — 벽지·바닥·스탠드 빛·꼬마전구까지 고른 대로
     edit: 꾸미는 중 (누를 수 있는 물건 없이 · 고른 소품에 금테 동그라미 · 방 안 시점 계산은 건너뛰어요)
   ===================================================================== */
export function buildRoomSet(r, opt = {}){
  const core = opt.core, cu = opt.custom || null;
  const rm = buildRoom(r, core ? core.rng(core.hash('reel-room|' + r.key)) : Math.random, cu);   // 릴스와 같은 주사위
  const room = rm.group, root = new THREE.Group();
  root.add(room);
  room.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(room);

  // 방 부분 찾기 (창문 · 유리 · 커튼 · 스탠드 · 벽 색 · 바닥)
  const lampTop = V(rm.lamp.x, 1.48, rm.lamp.z), wp = new THREE.Vector3();
  let pane = null, shade = null, wallHex = C.cream, floor = null;
  room.traverse(o => {
    if (!o.isMesh) return;
    const s = o.scale;
    if (o.material === mat('*' + C.peach) && near(s.x, 1) && near(s.y, .8)) pane = o;
    if (o.material === mat('*' + C.pale) && o.getWorldPosition(wp).distanceTo(lampTop) < .06) shade = o;
    if (near(s.x, 4.16) && near(s.y, 2.6)) wallHex = '#' + o.material.color.getHexString();
    if (near(s.x, 4) && near(s.y, .12) && near(s.z, 4)) floor = o;
  });
  const win = pane && pane.parent, lampG = shade && shade.parent;
  const curtains = win ? win.children.filter(o => o.isMesh && near(o.scale.x, .28) && near(o.scale.y, 1.15)) : [];
  curtains.forEach(c => { c.userData.x0 = c.position.x; });

  // 재료 바꾸기 + 그림자 (벽·바닥·러그·창틀·스탠드는 받기만)
  const inside = (o, g) => { for (let p = o; p; p = p.parent) if (p === g) return true; return false; };
  const bb = new THREE.Box3(), sz = new THREE.Vector3();
  upgrade(room, o => {
    if (win && inside(o, win)) return curtains.includes(o);
    if (lampG && inside(o, lampG)) return false;
    bb.setFromObject(o).getSize(sz);
    return !(sz.x > 3 || sz.z > 3 || sz.y < .03);
  }, o => o === floor ? .5 : null);

  // 벽지 · 마루 (아이디마다 무늬가 달라요 · 키치 방은 원래 무늬 그대로)
  const seedOf = k => core ? core.hash(k + '|' + r.key) : Math.floor(Math.random() * 1e9);
  const walls = room.children.filter(o => o.isMesh && near(o.scale.y, 2.6) && near(o.position.y, 1.3) && (near(o.scale.z, .16) || near(o.scale.x, .16)));
  const paperSeed = seedOf('paper'), paper = cu ? cu.paper : PAPERS[paperSeed % PAPERS.length];
  const ownTex = [];
  const wallMat = hex => {
    const t = wallpaperTex(hex, paper, paperSeed); ownTex.push(t);
    return new THREE.MeshStandardMaterial({ map: t, roughness: .92 });
  };
  const wallHexes = walls.map(o => '#' + o.material.color.getHexString());
  const plainWalls = walls.length === 2 && wallHexes[0] === wallHexes[1];
  if (plainWalls) { const m = wallMat(wallHexes[0]); walls.forEach(o => { o.material = m; o.userData.ownMat = true; }); }
  const fhex = floor ? '#' + floor.material.color.getHexString() : C.brown;
  const orig = { paper, floor: fhex === C.gray || fhex === C.coral ? 'tile' : fhex === C.lilac ? 'carpet' : 'wood' };   // 꾸미기 처음 모습 (원래 방)
  if (floor) {
    const t = floorTex('#' + floor.material.color.getHexString(), seedOf('floor'), cu ? cu.floor : null); ownTex.push(t);
    floor.material = new THREE.MeshStandardMaterial({ map: t, roughness: .42 }); floor.userData.ownMat = true;
  }

  // 창밖 풍경 (유리 자리에) — 시차가 있는 노을
  let view = null, winPos = V(0, 1.55, -1.95), winN = V(0, 0, 1);
  const curtainK = { v: 0, to: 0 };   // 0 = 열림, 1 = 닫힘
  if (pane) {
    view = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .8), windowView(core ? core.hash('view|' + r.key) : 1));
    view.position.set(0, 0, .036); view.userData.keep = true; view.userData.ownMat = true; view.userData.ownGeo = true;
    win.add(view);
    pane.visible = false;
    win.children.forEach(o => { if (o.isMesh && o.material === mat('*' + C.coral) && near(o.scale.y, .3)) o.visible = false; });
    room.updateMatrixWorld(true);
    view.getWorldPosition(winPos);
    winN.set(0, 0, 1).transformDirection(view.matrixWorld);
  }

  // 빛: 스탠드(그림자) · 천장(방 안으로 들어갔을 때) · 창문 노을빛(창틀 무늬 그림자) · 하늘빛
  const lights = new THREE.Group(); root.add(lights);
  const lamp = new THREE.PointLight((cu && C[cu.lamp]) || '#ffcf7a', 0, 9, 2);
  lamp.position.set(rm.lamp.x * .82, 1.34, rm.lamp.z * .82);   // 벽에서 살짝 떨어뜨려 벽이 하얗게 타지 않게
  lamp.castShadow = true; lamp.shadow.mapSize.set(512, 512); lamp.shadow.radius = 4; lamp.shadow.bias = -.004; lamp.shadow.normalBias = .03;
  lamp.shadow.camera.near = .08; lamp.shadow.camera.far = 9;
  const ceil = new THREE.PointLight('#ffe3a6', 0, 8, 2); ceil.position.set(0, 2.0, 0);
  const hemi = new THREE.HemisphereLight('#9a97ad', '#6e4f43', .7);
  const sun = new THREE.SpotLight('#f4ae6e', 0, 12, 24 * deg, .35, 1.4);
  const up = V(0, 1, 0);
  sun.position.copy(winPos).addScaledVector(winN, -1.6).addScaledVector(up, 1.0);
  sun.target.position.copy(winPos).addScaledVector(winN, 2.48).addScaledVector(up, -1.55);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 3; sun.shadow.bias = -.0008; sun.shadow.normalBias = .02;
  sun.shadow.camera.near = .5; sun.shadow.camera.far = 12;
  lights.add(lamp, ceil, hemi, sun, sun.target);
  lights.updateMatrixWorld(true);
  sun.shadow.updateMatrices(sun);
  const wl = (x, y) => view ? view.localToWorld(V(x, y, 0)) : winPos.clone().add(V(x, y, 0));
  const wc = [wl(-.5, -.4), wl(.5, -.4), wl(.5, .4), wl(-.5, .4)];
  sun.map = windowMask(sun, wc, [[wl(0, -.42), wl(0, .42), 7], [wl(-.52, 0), wl(.52, 0), 7]]);

  // 빛줄기 + 먼지 (창문 → 바닥)
  const nearC = wc.map(p => p.clone().addScaledVector(winN, .05));
  const farC = nearC.map(p => p.clone().add(p.clone().sub(sun.position).normalize().multiplyScalar(3.1)));
  const shaft = makeShaft(nearC, farC, C.peach);
  root.add(shaft);
  const dustPts = [];
  for (let i = 0; i < 70; i++) {
    const a = Math.random(), b = Math.random(), t = .06 + Math.random() * .72;
    const n0 = nearC[0].clone().lerp(nearC[1], a).lerp(nearC[3].clone().lerp(nearC[2], a), b), f0 = farC[0].clone().lerp(farC[1], a).lerp(farC[3].clone().lerp(farC[2], a), b);
    const p = n0.lerp(f0, t); if (p.y > .08) dustPts.push(p);
  }
  for (let i = 0; i < 26; i++) dustPts.push(V(-1.6 + Math.random() * 3.4, .3 + Math.random() * 2, -1.6 + Math.random() * 3.4));   // 방 안 여기저기
  const dust = makeDust(dustPts, { color: C.pale, size: .028, alpha: .85 });
  root.add(dust);
  root.add(contactShadow(9.5, -.53));

  /* ---------- 방 안으로 들어갔을 때만 보이는 벽 두 면 · 천장 · 문 · 시계 · 달력 ---------- */
  // 벽(바닥에서 올라와요) · 천장(위에서 내려와요) — 방 안으로 들어갈 때 인형집처럼 닫혀요
  const encl = new THREE.Group(); encl.visible = false; root.add(encl);
  const wallsG = new THREE.Group(), ceilG = new THREE.Group(); encl.add(wallsG, ceilG);
  const E = kit(wallsG), EC = kit(ceilG);
  E.b(wallHex, 4.32, 2.6, .16, 0, 1.3, 2.08); E.b(wallHex, .16, 2.6, 4.32, 2.08, 1.3, 0);
  EC.b(C.cream, 4.4, .08, 4.4, 0, 2.66, 0);
  E.b(C.mold, 4.2, .1, .04, 0, .05, 1.98); E.b(C.mold, .04, .1, 4.2, 1.98, .05, 0);
  EC.b(C.mold, 4.2, .06, .06, 0, 2.59, 1.97); EC.b(C.mold, .06, .06, 4.2, 1.97, 2.59, 0); EC.b(C.mold, 4.2, .06, .06, 0, 2.59, -1.97); EC.b(C.mold, .06, .06, 4.2, -1.97, 2.59, 0);
  EC.c(C.pale, .34, .05, 0, 2.6, 0, 0, 0, 0, 20); EC.c(C.mold, .38, .02, 0, 2.618, 0, 0, 0, 0, 20);
  // 문 (앞벽, 안쪽에서 봐요)
  E.b(C.mold, .08, 2.1, .07, .5, 1.05, 1.975); E.b(C.mold, .08, 2.1, .07, 1.5, 1.05, 1.975); E.b(C.mold, 1.08, .08, .07, 1.0, 2.1, 1.975);
  E.b(C.brown, .92, 2.04, .05, 1.0, 1.02, 1.98);
  [[1.48, .62], [.6, .74]].forEach(([y, hgt]) => { E.b(C.mold, .62, .025, .02, 1.0, y + hgt / 2, 1.952); E.b(C.mold, .62, .025, .02, 1.0, y - hgt / 2, 1.952); E.b(C.mold, .025, hgt, .02, .69, y, 1.952); E.b(C.mold, .025, hgt, .02, 1.31, y, 1.952); });
  E.b(C.gold, .14, .03, .04, .66, 1.0, 1.935); E.c(C.gold, .03, .05, .6, 1.0, 1.95, HP);
  E.b(C.cream, .09, .13, .02, .3, 1.15, 1.99); E.b(C.mold, .03, .05, .01, .3, 1.16, 1.978);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(.42, .12), new THREE.MeshStandardMaterial({ map: textPlate(opt.unit || G0(r), { w: 384, h: 110 }), roughness: .5 }));
  plate.position.set(1.0, 1.66, 1.952); plate.rotation.y = Math.PI; plate.userData.ownMat = true; plate.userData.ownGeo = true; wallsG.add(plate);
  // 시계 (지금 시각) · 달력 · 사진 코르크판 (오른벽, 안쪽에서 봐요)
  const cS = 256, clockTex = canvasTex(cS, cS, (x) => drawClock(x, cS, new Date()));
  let clockMin = new Date().getMinutes();
  E.c(C.dark, .25, .05, 1.99, 2.02, .25, 0, 0, HP, 24);
  const clock = new THREE.Mesh(new THREE.CircleGeometry(.23, 32), new THREE.MeshStandardMaterial({ map: clockTex, roughness: .4 }));
  clock.position.set(1.962, 2.02, .25); clock.rotation.y = -HP; clock.userData.ownMat = true; clock.userData.ownGeo = true; wallsG.add(clock);
  const cal = new THREE.Mesh(new THREE.PlaneGeometry(.34, .425), new THREE.MeshStandardMaterial({ map: calendarTex(opt.dayNo || 1), roughness: .7 }));
  cal.position.set(1.985, 1.42, 1.02); cal.rotation.y = -HP; cal.userData.ownMat = true; cal.userData.ownGeo = true; wallsG.add(cal);
  E.b(C.dark, .02, .02, .02, 1.99, 1.66, 1.02);
  E.b(C.brown, .03, .62, .86, 1.985, 1.5, -.65); E.b(C.peach, .02, .54, .78, 1.975, 1.5, -.65);
  [[1.62, -.9, C.pale, C.coral], [1.6, -.55, C.cream, C.lg], [1.38, -.78, C.pale, C.plum], [1.4, -.38, C.cream, C.gold]].forEach(([y, z, a, b2], i) => {
    E.b(a, .012, .17, .15, 1.965, y, z, i * .12 - .15); E.b(b2, .014, .11, .12, 1.958, y + .015, z, i * .12 - .15);
  });
  [[1.71, -.9], [1.69, -.55], [1.47, -.78], [1.49, -.38]].forEach(([y, z]) => E.s(C.orange, .015, 1.958, y, z));
  upgrade(encl, () => false);
  if (plainWalls) { const m = wallMat(wallHex); wallsG.children.forEach(o => { if (o.isMesh && near(o.scale.y, 2.6)) { o.material = m; o.userData.ownMat = true; } }); }

  // 꼬마전구 줄 (뒷벽·왼벽 위쪽에 늘어져서 하나씩 반짝여요)
  const fy = 2.44, fz = -1.94;
  const fairyCols = cu && cu.fairyc !== 'mix' && C[cu.fairyc] ? [C[cu.fairyc], C[cu.fairyc], C.pale] : null;
  const fairy = cu && !cu.fairy ? { group: new THREE.Group(), tick(){}, dispose(){} }
    : fairyLights([{ a: V(-1.92, fy, fz), b: V(1.92, fy, fz) }, { a: V(fz, fy, -1.92), b: V(fz, fy, 1.92) }], { swags: 2, sag: .2, per: 7, seed: seedOf('fairy'), colors: fairyCols });
  root.add(fairy.group);

  // 그림자 받기·드리우기 (빛줄기·먼지·창밖은 빼요)
  [shaft, dust].forEach(o => { o.castShadow = false; o.receiveShadow = false; o.userData.noPick = true; });

  /* ---------- 누를 수 있는 것 ---------- */
  const hotspots = [];
  const anchorOf = (o, dy = .12) => { const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()); return V(c.x, b.max.y + dy, c.z); };
  const bounce = new Map();   // 눌린 소품이 통 튀어요
  let lampOn = true, lampK = 1;
  if (lampG) hotspots.push({ id: 'lamp', emoji: '💡', name: '스탠드', obj: lampG, at: anchorOf(lampG, .14), pad: .2,
    tap(S, now){ lampOn = !lampOn; sfx.play(lampOn ? 'pop' : 'tick'); S.say(this.at, lampOn ? '💡 <b>불 켰어요</b>' : '🌙 <b>불 껐어요</b> · 창밖 노을만 남았어요'); } });
  if (win) hotspots.push({ id: 'window', emoji: '🪟', name: '창문', obj: win, at: anchorOf(win, .1), pad: .1,
    tap(S){ curtainK.to = curtainK.to ? 0 : 1; sfx.play('pop'); S.say(this.at, curtainK.to ? '🪟 <b>커튼 쳤어요</b>' : '🌇 <b>노을 구경 중</b>'); } });
  // 직업·취미 소품 (buildRoom과 같은 순서로 찾아요)
  const findProp = (list, isJob) => { for (const e of list || []) { const p = propFor(e, isJob); if (p) return { p, e }; } return null; };
  const jp = findProp(r.jobList, true), hp = findProp(r.hobList, false);
  const same = !!(jp && hp && jp.p[0] === hp.p[0] && jp.p[1] === hp.p[1]);
  const want = []; if (jp) want.push({ ...jp, who: same ? 'both' : 'job' }); if (hp && !same) want.push({ ...hp, who: 'hob' });
  const deskP = [], floorP = [];
  room.traverse(o => { if (o.isGroup && o.userData && o.userData.place !== undefined && o !== room) (o.parent === room ? floorP : deskP).push(o); });
  let di = 0, fi = 0;
  const lab = who => who === 'hob' ? '취미' : who === 'both' ? '직업·취미' : '직업';
  const txt = who => who === 'hob' ? r.hobL : r.jobL;
  // 꾸민 방: 주인이 고른 소품마다
  if (cu) rm.placed.forEach((g, i) => {
    const p = cu.props[g.userData.custom], info = p && propInfo(p.k);
    if (!info) return;
    hotspots.push({ id: 'my-' + i, emoji: info.emoji, name: info.name, obj: g, at: anchorOf(g, .1), pad: .1,
      tap(S, now){ bounce.set(g, now); sfx.play('pop'); S.say(this.at, '<b>' + esc(info.emoji + ' ' + info.name) + '</b>'); } });
  });
  if (!cu) want.forEach(w => {
    if (w.p[0] === 'dino') return;
    const onDesk = makeProp(w.p[0], w.p[1]).userData.place === 'desk' && di < 2;
    const g = onDesk ? deskP[di++] : floorP[fi++];
    if (!g || !txt(w.who)) return;
    hotspots.push({ id: w.who, emoji: w.e, name: txt(w.who), obj: g, at: anchorOf(g, .1), pad: .1,
      tap(S, now){ bounce.set(g, now); sfx.play('pop'); S.say(this.at, '<b>' + lab(w.who) + '</b> ' + esc(w.e + ' ' + txt(w.who))); } });
  });
  // 소품이 없으면 그 이모지 액자 (job → hob 순서)
  const frameInfo = [];
  if (!jp && r.jobList && r.jobList[0] && r.jobL) frameInfo.push({ e: r.jobList[0], who: 'job' });
  if (!hp && r.hobList && r.hobList[0] && r.hobL) frameInfo.push({ e: r.hobList[0], who: 'hob' });
  const frames = [];
  room.traverse(o => { if (o.isMesh && o.material && o.material.map && o.geometry.parameters && near(o.geometry.parameters.width, .58)) frames.push(o); });
  frameInfo.forEach((f, k) => {
    const m = frames[k]; if (!m) return;
    const g = m.parent;
    hotspots.push({ id: 'frame-' + f.who, emoji: f.e, name: txt(f.who), obj: g, at: anchorOf(g, .08), pad: .08,
      tap(S){ sfx.play('pop'); S.say(this.at, '<b>' + lab(f.who) + '</b> ' + esc(f.e + ' ' + txt(f.who))); } });
  });

  const target = box.getCenter(new THREE.Vector3()); target.y -= .15;
  room.updateMatrixWorld(true);
  const lk = opt.edit ? { pos: V(1.1, 1.58, 1.1), yaw: -3 * Math.PI / 4, pitch: -15 * deg }
    : pickLook(room, o => (view && o === view) || (win && inside(o, win)) || (lampG && inside(o, lampG)), [{ p: winPos, w: 1.6 }, { p: lampTop, w: .4 }]);
  // 꾸미는 중: 고른 소품 아래 금테 동그라미
  const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .36, 40), new THREE.MeshBasicMaterial({ color: C.gold, toneMapped: false, transparent: true, opacity: .95, depthWrite: false }));
  ring.rotation.x = -HP; ring.position.y = .02; ring.visible = false; ring.renderOrder = 3;
  ring.userData.noPick = true; ring.userData.ownMat = true; ring.userData.ownGeo = true; ring.castShadow = false; ring.receiveShadow = false;
  root.add(ring);
  let ringOn = -1;
  const bloomCfg = { strength: .5, radius: .6, threshold: .92 };
  const shadeLit = mat('*' + C.pale), shadeOff = smat(C.pale);
  let lastShadowAt = 0, enclK = 0;

  const set = {
    id: 'room:' + r.key, group: root, box, target, names: false,
    base: rm.base, orig, placed: rm.placed, edit: !!opt.edit, autoRotate: !opt.edit,
    // 꾸미는 중: i번째 소품에 금테 (-1 = 없음)
    select(i){
      ringOn = i;
      const g = rm.placed.find(o => o.userData.custom === i);
      ring.visible = !!g;
      if (g) { const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()); ring.position.set(c.x, b.min.y + .02, c.z); ring.scale.setScalar(clamp(Math.max(sz.x, sz.z) / .6 + .25, .7, 2.6)); }
    },
    az: Math.PI / 4, el: 31 * deg, fov: 30, azRange: 40 * deg, elMin: 10 * deg, elMax: 58 * deg, zoomIn: .5, zoomOut: 1.3, zoom: 1,
    look: { pos: lk.pos, yaw: lk.yaw, pitch: lk.pitch, fov: 72 },
    bloom: bloomCfg, exposure: 1,
    hotspots: opt.edit ? [] : hotspots,
    selected: () => ringOn,
    // 릴스(reel.html)가 시간 t로 직접 움직일 때 쓰는 부품 (게임은 안 써요)
    parts: { lamp, ceil, hemi, sun, shaft, dust, fairy, encl, wallsG, ceilG, shade, shadeLit, shadeOff, view, win, curtains, walls, winPos, winN, lampTop, bloom: bloomCfg },
    tick(now, dt, cam, S){
      // 방 안으로 들어오면 벽이 바닥에서 올라오고 천장이 내려와요 (나가면 반대로)
      const p = cam.position, inRoom = p.x < 1.96 && p.z < 1.96 && p.x > -1.96 && p.z > -1.96 && p.y < 2.56 && p.y > 0;
      const want = inRoom && (S.state === 'look' || S.state === 'toLook');
      const k0 = enclK;
      enclK = want ? Math.min(1, enclK + dt / .6) : Math.max(0, enclK - dt / .4);
      if (enclK !== k0 || encl.visible !== enclK > 0) {
        const e = ease(enclK);
        encl.visible = enclK > 0; wallsG.position.y = -2.75 * (1 - e); ceilG.position.y = 1.4 * (1 - e);
      }
      // 스탠드 불 (천천히 켜지고 꺼져요)
      lampK = lerp(lampK, lampOn ? 1 : 0, 1 - Math.exp(-dt * 9));
      const flick = 1 + .015 * Math.sin(now * 13) + .01 * Math.sin(now * 7.3);
      lamp.intensity = 5 * lampK * flick;
      if (shade) shade.material = lampK > .5 ? shadeLit : shadeOff;
      hemi.intensity = .42 + .3 * lampK;
      ceil.intensity = .6 * (.35 + .65 * lampK) * ease(enclK);
      bloomCfg.strength = lerp(.5, .24, enclK); bloomCfg.threshold = lerp(.92, 1.05, enclK);   // 방 안에선 스탠드가 가까워서 번짐을 줄여요
      // 커튼
      const ck = curtainK.v;
      curtainK.v = lerp(curtainK.v, curtainK.to, 1 - Math.exp(-dt * 6));
      if (Math.abs(curtainK.v - curtainK.to) < .002) curtainK.v = curtainK.to;
      if (ck !== curtainK.v) {
        const e = ease(curtainK.v);
        curtains.forEach(c => { c.position.x = c.userData.x0 * lerp(1, .394, e); c.scale.x = lerp(.28, .52, e); });
        if (curtainK.v === curtainK.to && now - lastShadowAt > .2) { S.shadow(); lastShadowAt = now; }
      }
      const open = 1 - ease(curtainK.v);
      sun.intensity = 26 * (.12 + .88 * open);
      shaft.material.uniforms.alpha.value = .2 * open * (.75 + .25 * (1 - lampK));
      dust.material.uniforms.alpha.value = (.25 + .6 * open) * (1 - .5 * enclK);   // 방 안에선 눈앞 먼지를 줄여요
      dust.material.uniforms.time.value = now;
      fairy.tick(now, 1);
      dust.material.uniforms.scale.value = S.cam.projectionMatrix.elements[5] * S.bufH() * .5;
      if (view) view.material.uniforms.camL.value.copy(view.worldToLocal(cam.position.clone()));
      // 소품 통통
      bounce.forEach((t0, g) => {
        const k = (now - t0) / .55;
        if (k >= 1) { g.scale.setScalar(g.userData.s0 || 1); bounce.delete(g); return; }
        if (g.userData.s0 == null) g.userData.s0 = g.scale.x;
        g.scale.setScalar(g.userData.s0 * (1 + .22 * Math.sin(Math.PI * k) * (1 - k)));
      });
      if (ring.visible) ring.material.opacity = .65 + .3 * Math.sin(now * 5);
      // 시계 (분이 바뀌면 다시 그려요)
      if (encl.visible) { const d = new Date(); if (d.getMinutes() !== clockMin) { clockMin = d.getMinutes(); drawClock(clockTex.userData.cv.getContext('2d'), cS, d); clockTex.needsUpdate = true; } }
      return true;
    },
    // 불러오기 화면에서 한 번 그려 볼 때: 방 안 벽·꺼진 스탠드까지 그림 준비
    warm(){ encl.visible = true; wallsG.position.y = 0; ceilG.position.y = 0; if (shade) shade.material = shadeOff; },
    dispose(){ disposeSet(root); fairy.dispose(); }
  };
  return set;
}
const G0 = r => '@' + r.id;
