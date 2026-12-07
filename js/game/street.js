/* 🚶 단지 걷기 — 땅 위 내 눈높이 (1인칭 · 원근 카메라)
   · 둘러보기에서 '🚶 걸어 보기' → 동 앞 길에 내려서 걸어요 (조이스틱·W A S D · 끌어서 고개 돌리기 · 두 손가락 확대)
   · 동·시설 몸통엔 부딪혀요 (공원 광장은 들어가요) · 땅 끝 밖으로는 못 나가요
   · 불 켜진 창문을 누르면 그 집 방 · 장소 가까이 가면 아래에 '들어가기' 버튼 (main.js)
   · 단지는 릴스와 같은 그 장면을 그대로 써요 (카메라만 바꿔요) */
import * as THREE from 'three';

const deg = Math.PI / 180;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
export const EYE = .34;          // 한 층(0.6) 기준 사람 눈높이
const RAD = .13, SPEED = 1.45, RUN = 2.4;

export function createStreet({ canvas, complex, places, G, L, scene }){
  const cam = new THREE.PerspectiveCamera(80, 1, .03, 300);
  const S = { on: false, x: L.x, z: L.z, yaw: Math.PI, pitch: 8 * deg, fov: 80, f: 0, s: 0, bob: 0, t0: 0, last: 0, moved: true, turn: null };
  const num = v => typeof v === 'number' && Number.isFinite(v);
  let asp = .46;
  const baseFov = () => (asp < .8 ? 82 : 62);   // 세로 화면은 넓게 (양옆이 좁아 보이지 않게)

  /* ---------- 부딪히는 곳 (동 상자 · 시설 몸통 · 돌아간 방향 그대로) ---------- */
  let obst = null;
  const obstacles = () => obst || (obst = [
    ...Array.from({ length: complex.ND }, (_, d) => { const b = complex.dongBox(d); return { x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, ry: 0, hw: (b.max.x - b.min.x) / 2, hd: (b.max.z - b.min.z) / 2 }; }),
    ...places.list.filter(p => p.kind !== 'park' && num(p.x) && num(p.z) && num(p.fw) && num(p.fd)).map(p => ({ x: p.x, z: p.z, ry: p.ry || 0, hw: p.fw / 2, hd: p.fd / 2 }))
  ]);
  const inBox = (o, x, z, m) => { const c = Math.cos(o.ry), s = Math.sin(o.ry), dx = x - o.x, dz = z - o.z; return Math.abs(dx * c - dz * s) < o.hw + m && Math.abs(dx * s + dz * c) < o.hd + m; };
  const H = L.S / 2 - .25;
  const free = (x, z) => Math.abs(x - L.x) <= H && Math.abs(z - L.z) <= H && !obstacles().some(o => inBox(o, x, z, RAD));
  // 막힌 자리면 가장 가까운 빈자리 (둥글게 넓혀 가며)
  function nearestFree(x, z){
    if (free(x, z)) return [x, z];
    for (let r = .2; r < 8; r += .2) for (let a = 0; a < 24; a++) { const t = a / 24 * Math.PI * 2, px = x + Math.cos(t) * r, pz = z + Math.sin(t) * r; if (free(px, pz)) return [px, pz]; }
    return [L.x, L.z + H - .3];
  }

  /* ---------- 카메라 ---------- */
  const dir = new THREE.Vector3();
  function place(now){
    const bob = Math.sin(S.bob) * .006;
    cam.position.set(S.x, EYE + bob, S.z);
    const cp = Math.cos(S.pitch);
    dir.set(Math.sin(S.yaw) * cp, Math.sin(S.pitch), Math.cos(S.yaw) * cp);
    cam.lookAt(cam.position.x + dir.x, cam.position.y + dir.y, cam.position.z + dir.z);
    if (cam.fov !== S.fov) { cam.fov = S.fov; cam.updateProjectionMatrix(); }
  }
  // 동 d 앞 길 (그 동을 올려다봐요) · 집 번호 i 가 있으면 그 집 창문 아래
  function frontOf(d, i){
    const p = G.dongPos(d), front = p.z + 1.08;
    let x = p.x, y = EYE + 1.2;
    if (Number.isInteger(i) && i >= 0) { const w = G.winWorld(i); x = w.x; y = w.y; }
    // 동 앞 길에서 그 창문이 잘 보이는 빈자리 (너무 붙지 않게 · 비스듬히라도)
    for (const dz of [3.2, 2.7, 2.2, 3.6, 1.8, 1.4, 1.1]) for (const dx of [0, -.6, .6, -1.2, 1.2, -1.9, 1.9, -2.6, 2.6]) {
      const fx = x + dx, fz = front + dz;
      if (!free(fx, fz)) continue;
      const dist = Math.hypot(x - fx, p.z + 1 - fz);
      return { x: fx, z: fz, yaw: Math.atan2(x - fx, p.z - fz), pitch: clamp(Math.atan2(y - EYE, dist) * .8 + 14 * deg, 18 * deg, 55 * deg) };
    }
    const [fx, fz] = nearestFree(x, front + 2.2);
    return { x: fx, z: fz, yaw: Math.atan2(x - fx, p.z - fz), pitch: 20 * deg };
  }

  /* ---------- 고개 돌리기 (캔버스 끌기 · 두 손가락 확대) ---------- */
  const ptrs = new Map(); let pinch = null, dragged = 0;
  canvas.addEventListener('pointerdown', e => {
    if (!S.on) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragged = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* */ }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: S.fov }; }
  });
  canvas.addEventListener('pointermove', e => {
    if (!S.on || !ptrs.has(e.pointerId)) return;
    const p = ptrs.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; dragged += Math.abs(dx) + Math.abs(dy);
    if (ptrs.size === 1) {
      const k = .0042 * S.fov / 80;
      // 손가락 쪽으로 고개를 돌려요 (오른쪽으로 밀면 오른쪽 · 위로 밀면 위 · 게임 시점처럼)
      S.yaw = wrapPi(S.yaw - dx * k); S.pitch = clamp(S.pitch - dy * k, -40 * deg, 70 * deg);   // 위로 70°까지 (높은 동 꼭대기)
      S.turn = null; S.moved = true;
    } else if (ptrs.size === 2 && pinch) {
      const [a, b] = [...ptrs.values()];
      S.fov = clamp(pinch.fov * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 34, 96); S.moved = true;
    }
  });
  const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { if (!S.on) return; S.fov = clamp(S.fov * (1 + Math.sign(e.deltaY) * .08), 34, 96); S.moved = true; e.preventDefault(); }, { passive: false });

  let coinG = null, coinGeo = null, coinMat = null, coinP = null, coinCb = null;
  // 주운 동전은 위로 톡 튀어 오르며 사라져요 (t0 = 주운 시각 · 그동안은 숨기지 않고 tick 이 끝내요)
  function coinSync(){
    if (!coinG) return; coinG.visible = S.on;
    coinG.children.forEach(m => {
      const gone = !!(coinP && coinP(m.userData.i)), u = m.userData;
      if (gone) { if (u.t0) u.gone = true; else m.visible = false; return; }
      m.visible = true; u.busy = false; u.t0 = 0; u.gone = false; m.scale.setScalar(1);
    });
  }
  let glowTex = null;
  const glow = () => {   // 동전 밑 반짝이 (부드러운 동그라미 하나 · 모든 동전이 같이 써요)
    if (glowTex) return glowTex;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,227,166,1)'); r.addColorStop(.35, 'rgba(255,192,97,.55)'); r.addColorStop(1, 'rgba(255,192,97,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    glowTex = new THREE.CanvasTexture(c); return glowTex;
  };
  const api = {
    cam,
    get on(){ return S.on; },
    enter(pose, now){
      S.on = true; S.f = S.s = 0; S.fov = baseFov(); S.turn = null;
      const q = pose || frontOf(0);
      [S.x, S.z] = nearestFree(q.x, q.z); S.yaw = q.yaw ?? Math.PI; S.pitch = q.pitch ?? 10 * deg;
      S.last = 0; S.moved = true; place(now); coinSync();
    },
    exit(){ S.on = false; if (coinG) coinG.visible = false; S.f = S.s = 0; ptrs.clear(); pinch = null; },
    frontOf,
    pose: () => ({ x: S.x, z: S.z, yaw: S.yaw, pitch: S.pitch }),
    az: () => wrapPi(S.yaw + Math.PI),   // 카메라 쪽 방향 (구름·캐릭터가 이쪽을 봐요)
    resize(W, Hh){ asp = W / Math.max(1, Hh); cam.aspect = asp; cam.updateProjectionMatrix(); S.moved = true; },
    walkInput(f, s){ S.f = f; S.s = s; },
    // 그쪽을 천천히 돌아봐요 (장소 이름표를 눌렀을 때 등)
    face(x, z){ S.turn = { yaw: Math.atan2(x - S.x, z - S.z) }; },
    tapped: () => dragged < 10,
    ray(x, y){ const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1), cam); return r.ray; },
    // 가까운 장소 (발밑 1.1m 안 · 앞을 보고 있으면 더 멀리서도)
    near(){
      let best = null;
      places.list.forEach(p => {
        if (!num(p.x) || !num(p.z)) return;
        const fw = (p.fw || 1) / 2, fd = (p.fd || 1) / 2, c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0), dx = S.x - p.x, dz = S.z - p.z;
        const lx = Math.max(0, Math.abs(dx * c - dz * s) - fw), lz = Math.max(0, Math.abs(dx * s + dz * c) - fd), d = Math.hypot(lx, lz);
        if (d < 1.1 && (!best || d < best.d)) best = { p, d };
      });
      return best ? best.p : null;
    },
    // 🪙 바닥 동전 (spots = [[u, v] 0~1] · picked(i) · onPick(i) → 가까이 가거나 누르면 주워요)
    setCoins(spots, picked, onPick){
      if (!scene) return;
      if (!coinG) {
        coinG = new THREE.Group(); coinG.visible = false; scene.add(coinG);
        coinGeo = new THREE.CylinderGeometry(.07, .07, .016, 18); coinGeo.rotateX(Math.PI / 2);
        coinMat = new THREE.MeshStandardMaterial({ color: 0xffc061, emissive: 0xff9a3c, emissiveIntensity: .55, metalness: .3, roughness: .35 });
        coinMat.userData.glow = new THREE.SpriteMaterial({ map: glow(), color: 0xffd98f, transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending });
      }
      coinG.clear(); coinP = picked; coinCb = onPick;
      spots.forEach(([u, v], i) => {
        const [x, z] = nearestFree(L.x + (u * 2 - 1) * (H - .5), L.z + (v * 2 - 1) * (H - .5));
        const m = new THREE.Mesh(coinGeo, coinMat); m.position.set(x, .1, z); m.userData.i = i;
        const sp = new THREE.Sprite(coinMat.userData.glow); sp.scale.setScalar(.28); sp.position.y = .04; sp.renderOrder = 2; m.add(sp);
        coinG.add(m);
      });
      coinSync();
    },
    coinSync,
    coinList: () => (coinG ? coinG.children.map(m => ({ i: m.userData.i, x: +m.position.x.toFixed(2), z: +m.position.z.toFixed(2), on: m.visible })) : []),
    // 누른 곳에 동전이 있으면 그 번호
    coinAt(x, y){
      if (!coinG || !coinG.visible) return -1;
      const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1), cam);
      const live = coinG.children.filter(m => m.visible);
      const hit = r.intersectObjects(live, false)[0];
      if (hit && hit.distance < 7) return hit.object.userData.i;
      // 손가락이 조금 빗나가도: 화면에서 가까운 동전 (멀지 않은 것만)
      let best = -1, bd = 42;
      live.forEach(m => { const p = m.position.clone().project(cam); if (p.z > 1) return; const sx = (p.x + 1) / 2 * window.innerWidth, sy = (1 - p.y) / 2 * window.innerHeight, d = Math.hypot(sx - x, sy - y); if (d < bd && m.position.distanceTo(cam.position) < 5) { bd = d; best = m.userData.i; } });
      return best;
    },
    // 손가락으로 누른 동전도 튀어 오르게
    coinFly(i){ const m = coinG && coinG.children.find(q => q.userData.i === i); if (m && !m.userData.t0) { m.userData.busy = true; m.userData.t0 = S.now || 0; } },
    tick(now){
      if (!S.on) return false;
      S.now = now;
      if (coinG && coinG.children.length) {   // 빙글빙글 + 가까이 가면 줍기
        coinG.children.forEach((m, k) => {
          if (!m.visible) return;
          const u = m.userData;
          if (u.t0) {   // 주운 동전: 0.45초 동안 빙글빙글 위로 → 작아지며 사라져요
            const q = Math.min(1, (now - u.t0) / .45);
            m.rotation.y = now * 14 + k; m.position.y = .1 + q * .55; m.scale.setScalar(q < .5 ? 1 + q * .8 : 1.4 * (1 - q) * 2);
            if (q >= 1) { m.scale.setScalar(.001); if (u.gone) { m.visible = false; u.t0 = 0; } }
            return;
          }
          m.rotation.y = now * 2.4 + k; m.position.y = .1 + Math.sin(now * 3 + k) * .02;
          if (Math.hypot(m.position.x - S.x, m.position.z - S.z) < .4 && coinCb && !u.busy) { u.busy = true; u.t0 = now; coinCb(u.i); }
        });
        if (coinMat) coinMat.userData.glow.opacity = .55 + Math.sin(now * 4) * .2;   // 반짝반짝
      }
      const dt = S.last ? Math.min(.1, now - S.last) : 0; S.last = now;
      let act = S.moved; S.moved = false;
      if (S.turn) {
        const dy = wrapPi(S.turn.yaw - S.yaw), k = 1 - Math.exp(-dt * 6);
        S.yaw = wrapPi(S.yaw + dy * k); act = true;
        if (Math.abs(dy) < .01) S.turn = null;
      }
      let f = S.f, s = S.s;
      const m = Math.hypot(f, s);
      if (m > 1) { f /= m; s /= m; }
      if (m > .01 && dt > 0) {
        const sp = (m > .95 ? RUN : SPEED) * Math.min(1, m), fx = Math.sin(S.yaw), fz = Math.cos(S.yaw), rx = -Math.cos(S.yaw), rz = Math.sin(S.yaw);
        const mx = (fx * f + rx * s) * sp * dt, mz = (fz * f + rz * s) * sp * dt;
        const n = Math.max(1, Math.ceil(Math.hypot(mx, mz) / .04));
        for (let i = 0; i < n; i++) {   // 조금씩 나눠 가며 벽을 따라 미끄러져요
          if (free(S.x + mx / n, S.z + mz / n)) { S.x += mx / n; S.z += mz / n; }
          else if (free(S.x + mx / n, S.z)) S.x += mx / n;
          else if (free(S.x, S.z + mz / n)) S.z += mz / n;
        }
        S.bob += dt * 11 * Math.min(1, m); act = true;
      }
      if (act) place(now);
      return act || !!(coinG && coinG.visible && coinG.children.some(m => m.visible));
    }
  };
  return api;
}
