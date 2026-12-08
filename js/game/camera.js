/* 📷 게임 카메라 — 릴스처럼 위에서 비스듬히 내려다보는 미니어처 시점 (정사영, 방향 1 : 0.8 : 1)
   휴대폰: 한 손가락 = 지도처럼 이동, 두 손가락 벌리기 = 확대·축소, 두 손가락 돌리기·같이 끌기 = 회전·기울이기
   PC: 드래그 = 이동, 휠 = 확대, 오른쪽 드래그 = 회전 (three.js MapControls)
   카메라 상태 = { T: 화면 한가운데 점, H: 화면 세로 절반 길이(m), az: 도는 방향, phi: 내려다보는 각도 } */
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { ELEV, basis } from '../world/index.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const smoother = x => x * x * x * (x * (x * 6 - 15) + 10);
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
const DIST = 150;
export const PHI0 = Math.PI / 2 - ELEV;     // 릴스와 같은 내려다보는 각도
export const AZ0 = 40 * Math.PI / 180;      // 처음 방향 (릴스 마지막 장면쯤)
const H_MIN = 1.3;                          // 가장 가까이 (화면 세로 절반 = 1.3m → 창문이 손가락보다 커요)
const PAN_TOUCH = 1.5;                      // 손가락으로 밀면 1.5배 더 멀리 가요 (마우스는 그대로 1배)

export function createRig(canvas){
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 400);
  cam.position.set(0, 50, 100);
  const controls = new MapControls(cam, canvas);
  controls.screenSpacePanning = true;   // 화면 기준으로 끌어요 (아래에서 높이를 다시 맞춰요)
  controls.zoomToCursor = true;         // 손가락·마우스가 있는 곳을 향해 확대
  controls.enableDamping = true; controls.dampingFactor = .1;   // 조금 더 미끄러지듯 (2026-12-08)
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };   // 두 손가락: 벌리기 = 확대 · 같이 끌기 = 돌리기·기울이기 · 비틀기 = 회전(아래에서 직접) (2026-12-08)
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.minPolarAngle = PHI0 - .55; controls.maxPolarAngle = PHI0 + .3;   // 위에서 내려다보기 ~ 낮게 옆에서 보기 (땅 아래로는 못 가요 · 2026-12-08 넓힘)
  controls.rotateSpeed = .78;
  controls.zoomSpeed = 1.1;

  const rig = { cam, controls, w: 1, h: 1, H0: 10, pivotY: 0, bounds: null, mode: 'locked', inset: { top: 0, bottom: 0 } };
  let fly = null, pano = null, moved = true;
  const ray = new THREE.Raycaster();

  rig.resize = (w, h) => {
    const H = rig.H0 / cam.zoom;
    rig.w = w; rig.h = h;
    const asp = w / h;
    cam.left = -rig.H0 * asp; cam.right = rig.H0 * asp; cam.top = rig.H0; cam.bottom = -rig.H0;
    cam.zoom = rig.H0 / H; cam.updateProjectionMatrix();
    moved = true;
  };
  // 확대 기준(H0)과 한계를 정해요: H0 = 전경일 때의 H
  rig.setScale = (H0, hMax) => {
    const H = rig.H0 / cam.zoom;
    rig.H0 = H0;
    const asp = rig.w / rig.h;
    cam.left = -H0 * asp; cam.right = H0 * asp; cam.top = H0; cam.bottom = -H0;
    cam.zoom = H0 / H; cam.updateProjectionMatrix();
    controls.minZoom = H0 / hMax; controls.maxZoom = H0 / H_MIN;
  };
  rig.setBounds = b => { rig.bounds = b; };   // { x0, x1, z0, z1 } — 이 안으로만 다녀요

  rig.state = () => {
    const sp = new THREE.Spherical().setFromVector3(cam.position.clone().sub(controls.target));
    return { T: controls.target.clone(), H: rig.H0 / cam.zoom, az: sp.theta, phi: sp.phi };
  };
  rig.apply = st => {
    controls.target.copy(st.T);
    cam.position.setFromSpherical(new THREE.Spherical(DIST, st.phi == null ? PHI0 : st.phi, st.az)).add(st.T);
    cam.zoom = rig.H0 / st.H; cam.updateProjectionMatrix();
    cam.lookAt(st.T); cam.updateMatrixWorld();
    rig.pivotY = st.T.y;
    moved = true;
  };
  // 남은 관성 없애기 (날아가기 전에)
  const stopInertia = () => {
    if (controls._sphericalDelta) controls._sphericalDelta.set(0, 0, 0);
    if (controls._panOffset) controls._panOffset.set(0, 0, 0);
    if ('_scale' in controls) controls._scale = 1;
  };

  /* ---------- 화면 ↔ 세상 ---------- */
  rig.toScreen = P => { const v = P.clone().project(cam); return { x: (v.x + 1) / 2 * rig.w, y: (1 - v.y) / 2 * rig.h, z: v.z }; };
  rig.ray = (x, y) => { ray.setFromCamera(new THREE.Vector2(x / rig.w * 2 - 1, -(y / rig.h) * 2 + 1), cam); return ray.ray; };
  rig.pxPerM = () => rig.h / 2 / (rig.H0 / cam.zoom);
  // 화면의 (x, y)가 땅(높이 y0)의 어디인지
  rig.groundAt = (x, y, y0 = 0) => { const r = rig.ray(x, y), t = (y0 - r.origin.y) / r.direction.y; return r.origin.clone().addScaledVector(r.direction, t); };

  /* ---------- 상태 만들기 (릴스의 fitState / focusState와 같은 계산) ---------- */
  // 점들이 화면의 R(px 사각형) 안에 꽉 차게. 화면 가운데 점은 높이 y0 평면으로 옮겨요 (돌릴 때 그 점을 중심으로 돌아요)
  rig.fit = (pts, az, R, zoom = 1, y0 = 0) => {
    const B = basis(az); let x0 = 1e9, x1 = -1e9, ya = 1e9, yb = -1e9, zs = 0;
    pts.forEach(p => { const X = p.dot(B.r), Y = p.dot(B.u); x0 = Math.min(x0, X); x1 = Math.max(x1, X); ya = Math.min(ya, Y); yb = Math.max(yb, Y); zs += p.dot(B.d); });
    const k = Math.max((x1 - x0) / (R.x1 - R.x0), (yb - ya) / (R.y1 - R.y0)) * zoom;
    const XT = (x0 + x1) / 2 - ((R.x0 + R.x1) / 2 - rig.w / 2) * k, YT = (ya + yb) / 2 + ((R.y0 + R.y1) / 2 - rig.h / 2) * k;
    const T = B.r.clone().multiplyScalar(XT).addScaledVector(B.u, YT).addScaledVector(B.d, zs / pts.length);
    return { T: T.addScaledVector(B.d, (y0 - T.y) / B.d.y), H: k * rig.h / 2, az, phi: PHI0 };
  };
  // 점 P가 화면 (px, py)에 오게
  rig.focus = (P, px, py, H, az) => {
    const B = basis(az), k = H * 2 / rig.h;
    const XT = P.dot(B.r) - (px - rig.w / 2) * k, YT = P.dot(B.u) + (py - rig.h / 2) * k;
    const T = B.r.clone().multiplyScalar(XT).addScaledVector(B.u, YT).addScaledVector(B.d, P.dot(B.d));
    return { T: T.addScaledVector(B.d, (P.y - T.y) / B.d.y), H, az, phi: PHI0 };
  };

  /* ---------- 날아가기 (0.8초) ---------- */
  rig.flyTo = (B, dur = .8) => new Promise(resolve => {
    stopInertia();
    if (fly && fly.resolve) fly.resolve(false);
    const A = rig.state();
    const azB = A.az + wrapPi(B.az - A.az), far = A.T.distanceTo(B.T) / Math.max(A.H, B.H);
    fly = { A, B: { T: B.T.clone(), H: B.H, az: azB, phi: B.phi == null ? PHI0 : B.phi }, t0: performance.now() / 1000, dur, bump: clamp(far * .35 - .25, 0, .7), resolve };
    pano = null;
    controls.enabled = false;
  });
  rig.flying = () => !!fly;

  /* ---------- 첫 화면: 단지가 천천히 돌아요 ---------- */
  rig.startPano = (C, H, px, py, az0 = AZ0) => {
    stopInertia(); fly = null; controls.enabled = false;
    pano = { C, H, px, py, az0, t0: performance.now() / 1000 };
  };

  // 'free' = 손가락으로 조작, 'locked' = 카메라 고정 (방 보기 등)
  rig.setMode = m => {
    rig.mode = m;
    if (m !== 'pano') pano = null;
    controls.enabled = m === 'free' && !fly;
    if (m !== 'free') stopInertia();
  };

  /* ---------- 두 손가락 돌리기 = 회전 ---------- */
  const touches = new Map();
  let twistA = null;
  const twistAngle = () => { const [a, b] = [...touches.values()]; return Math.atan2(b.y - a.y, b.x - a.x); };
  canvas.addEventListener('pointerdown', e => {
    controls.panSpeed = e.pointerType === 'touch' ? PAN_TOUCH : 1;
    if (e.pointerType !== 'touch') return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    twistA = touches.size === 2 ? twistAngle() : null;
  });
  const onMove = e => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size !== 2) { twistA = null; return; }
    const a = twistAngle();
    if (twistA != null && controls.enabled) {
      const da = wrapPi(a - twistA);
      if (Math.abs(da) < .5) { const off = cam.position.clone().sub(controls.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, da); cam.position.copy(controls.target).add(off); moved = true; }
    }
    twistA = a;
  };
  const onUp = e => { if (!touches.delete(e.pointerId)) return; twistA = touches.size === 2 ? twistAngle() : null; };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onUp, { passive: true });
  controls.addEventListener('change', () => { moved = true; });

  /* ---------- 매 장면 ---------- */
  const lastM = new THREE.Matrix4();
  rig.tick = now => {
    if (fly) {
      const k = clamp((now - fly.t0) / fly.dur, 0, 1), e = smoother(k), A = fly.A, B = fly.B;
      rig.apply({ T: A.T.clone().lerp(B.T, e), H: Math.exp(lerp(Math.log(A.H), Math.log(B.H), e)) * (1 + fly.bump * Math.sin(Math.PI * k)), az: lerp(A.az, B.az, e), phi: lerp(A.phi, B.phi, e) });
      if (k >= 1) { const r = fly.resolve; fly = null; controls.enabled = rig.mode === 'free'; r(true); }
    } else if (pano) {
      const az = pano.az0 + (now - pano.t0) * .09;
      rig.apply(rig.focus(pano.C, pano.px, pano.py, pano.H, az));
    } else if (rig.mode === 'free') {
      controls.update();
      // 화면 그대로 두고 가운데 점을 원래 높이로 (보는 방향으로만 옮기니까 그림은 안 바뀌어요)
      const d = cam.position.clone().sub(controls.target).normalize();
      if (Math.abs(controls.target.y - rig.pivotY) > 1e-6 && d.y > .05) {
        const s = (rig.pivotY - controls.target.y) / d.y;
        controls.target.addScaledVector(d, s); cam.position.addScaledVector(d, s);
      }
      // 땅 밖으로 너무 멀리 못 가게
      const b = rig.bounds;
      if (b) {
        const tx = clamp(controls.target.x, b.x0, b.x1), tz = clamp(controls.target.z, b.z0, b.z1);
        if (tx !== controls.target.x || tz !== controls.target.z) {
          cam.position.x += tx - controls.target.x; cam.position.z += tz - controls.target.z;
          controls.target.x = tx; controls.target.z = tz;
        }
      }
      cam.lookAt(controls.target);
      cam.updateMatrixWorld();
    }
    const m = cam.matrixWorld;
    if (!m.equals(lastM)) { moved = true; lastM.copy(m); }
    const r = moved; moved = false;
    return r || !!fly || !!pano;
  };
  rig.touchCount = () => touches.size;
  return rig;
}
