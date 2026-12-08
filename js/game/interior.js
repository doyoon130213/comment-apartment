/* 🎬 실내 무대 — 방·편의점 같은 '안'을 원근 카메라로 영화처럼 보여줘요 (단지는 정사영 미니어처, 실내는 원근)
   · 같은 그림판(renderer · composer)을 써요. 실내에 있는 동안엔 RenderPass가 이 장면을 그려요 (main.js)
   · 무대(set) = { group, target, box, az, el, fov, hotspots, look?, bloom, tick, onCam, dispose }
   · 손가락: 끌어서 둘러보기(±40도) · 두 손가락 확대 · 물건 누르기 → 말풍선
     '방 안으로'(look): 방 안에 서서 360도 둘러봐요 (끌기 = 고개 돌리기, 두 손가락 = 확대)
   · 그림자는 들어갈 때 한 번만 그려요 (shadowMap.autoUpdate = false) → 휴대폰에서도 가벼워요
   · 재료는 실내에서만 빛 반응이 좋은 MeshStandardMaterial로 바꿔요 (릴스 방은 그대로) */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { C } from '../world/index.js';
import { FONT, rr, fitFont } from '../world/facility.js';
import { esc } from './ui.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const smoother = x => x * x * x * (x * (x * 6 - 15) + 10);
const easeOut = x => 1 - Math.pow(1 - x, 3);
const deg = Math.PI / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const dirOf = (az, el) => V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
const lookDir = (yaw, pitch) => V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

/* ---------- 재료 (실내 전용, 같은 색은 같이 써요) ---------- */
const SM = new Map();
export function smat(hex, opt = {}){
  const key = hex + '|' + (opt.rough ?? .8) + '|' + (opt.vc ? 1 : 0) + '|' + (opt.glass ? 1 : 0) + '|' + (opt.metal || 0);
  let m = SM.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: opt.vc ? '#ffffff' : hex, roughness: opt.rough ?? .8, metalness: opt.metal || 0, flatShading: true, vertexColors: !!opt.vc });
  if (opt.glass) Object.assign(m, { transparent: true, opacity: .3, depthWrite: false, roughness: .08 });
  SM.set(key, m);
  return m;
}
// 기본 도형(kit) 재료 → 실내 재료. 빛나는 것('*')은 그대로 두고, 액자 그림은 빛을 받게
// cast(o) = 그림자를 드리울지 (벽·바닥·러그처럼 큰 판은 받기만)
export function upgrade(root, cast = () => true, rough = () => null){
  const swap = [];
  root.traverse(o => { if (o.isMesh && !o.userData.keep) swap.push(o); });
  swap.forEach(o => {
    const m = o.material;
    if (!m || Array.isArray(m)) return;
    if (m.isMeshBasicMaterial) {
      if (m.map) { o.material = new THREE.MeshStandardMaterial({ map: m.map, roughness: .55 }); o.receiveShadow = true; o.userData.ownMat = true; }
      return;
    }
    if (m.isShaderMaterial || m.isMeshStandardMaterial) return;
    if (m.isMeshLambertMaterial) {
      const hex = '#' + m.color.getHexString(), r = rough(o);
      if (m.map) { o.material = new THREE.MeshStandardMaterial({ map: m.map, roughness: r ?? .6 }); o.userData.ownMat = true; }
      else o.material = smat(hex, { glass: m.transparent, vc: m.vertexColors, rough: r ?? undefined });
      o.castShadow = !m.transparent && cast(o);
      o.receiveShadow = true;
    }
  });
}
// 글씨 판 (캔버스 → 그림)
export function canvasTex(w, h, draw){
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData.cv = cv;
  return t;
}
export function textPlate(text, { w = 512, h = 128, fg = C.gold, bg = C.navy, border = C.gold, weight = 900, size = .56 } = {}){
  return canvasTex(w, h, (x) => {
    x.fillStyle = border; rr(x, 0, 0, w, h, h * .18); x.fill();
    const b = Math.max(4, h * .07);
    x.fillStyle = bg; rr(x, b, b, w - 2 * b, h - 2 * b, h * .13); x.fill();
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    fitFont(x, text, weight, h * size, w * .86); x.fillText(text, w / 2, h * .54);
  });
}
export { FONT };

/* ---------- 무대 배경 (어두운 스튜디오 + 따뜻한 빛 번짐 + 동그란 빛망울) ---------- */
function studioTexture(w, h){
  return canvasTex(w, h, (x) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, C.navy); g.addColorStop(.55, C.indigo); g.addColorStop(1, C.plum);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const r = x.createRadialGradient(w / 2, h * .44, 0, w / 2, h * .44, Math.max(w, h) * .55);
    r.addColorStop(0, 'rgba(224,127,99,.42)'); r.addColorStop(.5, 'rgba(107,69,128,.18)'); r.addColorStop(1, 'rgba(20,26,64,0)');
    x.fillStyle = r; x.fillRect(0, 0, w, h);
    let s = 9;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 26; i++) {
      const cx = rnd() * w, cy = rnd() * h, rad = (6 + rnd() * 26) * w / 300, a = .05 + rnd() * .1;
      const b = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
      const c = rnd() < .5 ? '255,192,97' : '255,227,166';
      b.addColorStop(0, 'rgba(' + c + ',' + a + ')'); b.addColorStop(.7, 'rgba(' + c + ',' + a * .6 + ')'); b.addColorStop(1, 'rgba(' + c + ',0)');
      x.fillStyle = b; x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.fill();
    }
  });
}
// 바닥 아래 부드러운 그림자 (무대가 떠 있어 보이게)
export function contactShadow(size, y){
  const t = canvasTex(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(20,26,64,.75)'); g.addColorStop(.55, 'rgba(20,26,64,.35)'); g.addColorStop(1, 'rgba(20,26,64,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.userData.keep = true; m.userData.ownMat = true; m.renderOrder = -1;
  return m;
}

/* ---------- 떠다니는 먼지·빛 알갱이 (반짝여요) ---------- */
const DUST_VS = `attribute float phase; attribute float size; uniform float time; uniform float scale; varying float vA;
void main(){
  vec3 p = position + vec3(sin(time * 0.31 + phase * 6.0) * 0.06, sin(time * 0.23 + phase * 9.0) * 0.08, cos(time * 0.27 + phase * 7.0) * 0.06);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dz = -mv.z;
  vA = (0.35 + 0.65 * (0.5 + 0.5 * sin(time * (0.8 + phase) + phase * 20.0))) * smoothstep(0.35, 1.1, dz);   // 눈앞 먼지는 흐려요
  gl_PointSize = size * scale / max(dz, 1.7);   // 가까워도 너무 커지지 않게
  gl_Position = projectionMatrix * mv;
}`;
const DUST_FS = `uniform vec3 color; uniform float alpha; varying float vA;
void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c, c); if (d > 0.25) discard; gl_FragColor = vec4(color, (1.0 - d * 4.0) * vA * alpha); }`;
export function makeDust(points, { color = C.pale, size = .03, alpha = .8 } = {}){
  const n = points.length, pos = new Float32Array(n * 3), ph = new Float32Array(n), sz = new Float32Array(n);
  points.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; ph[i] = Math.random(); sz[i] = size * (.5 + Math.random()); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('phase', new THREE.BufferAttribute(ph, 1)); g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 }, scale: { value: 800 }, color: { value: new THREE.Color(color) }, alpha: { value: alpha } },
    vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.userData.keep = true; pts.userData.ownMat = true;
  return pts;
}

/* ---------- 빛줄기 (창문 → 바닥, 더해지는 빛) ---------- */
const SHAFT_VS = `attribute vec2 st; varying vec2 vS; void main(){ vS = st; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SHAFT_FS = `uniform vec3 color; uniform float alpha; varying vec2 vS;
void main(){ vec2 q = clamp(vS, 0.0, 1.0); float a = pow(max(1.0 - q.y, 0.0), 1.7) * smoothstep(0.0, 0.3, q.x) * smoothstep(1.0, 0.7, q.x); gl_FragColor = vec4(max(color * a * alpha, 0.0), 1.0); }`;
// near: 창문 네 모서리, far: 바닥 쪽 네 모서리 (같은 순서)
export function makeShaft(near, far, color = C.peach){
  const pos = [], st = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, q = [[near[i], 0, 0], [near[j], 1, 0], [far[j], 1, 1], [far[i], 0, 1]];
    [0, 1, 2, 0, 2, 3].forEach(k => { const [p, s, t] = q[k]; pos.push(p.x, p.y, p.z); st.push(s, t); });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('st', new THREE.Float32BufferAttribute(st, 2));
  const m = new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color(color) }, alpha: { value: .22 } }, vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.userData.keep = true; mesh.userData.ownMat = true; mesh.renderOrder = 2;
  return mesh;
}

export function disposeSet(group){
  group.traverse(o => {
    if (o.isMesh || o.isPoints) {
      if (o.userData.ownMat && o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      if (o.userData.ownGeo && o.geometry) o.geometry.dispose();
    }
    if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
  });
}

/* =====================================================================
   무대 (카메라 · 조작 · 이름표 · 말풍선)
   ===================================================================== */
export function createStage({ renderer, canvas, labels }){
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, .05, 160);
  const controls = new OrbitControls(cam, canvas);
  Object.assign(controls, { enabled: false, enablePan: false, enableDamping: true, dampingFactor: .06, rotateSpeed: .72, zoomSpeed: 1 });   // 부드럽게 미끄러지듯 (2026-12-08 '화면 돌리기 유연하게')
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };

  let set = null, on = false, st = 'off', W = 1, H = 1, area = { top: 0, bottom: 1 }, bgAsp = 0, bgTex = null;
  let fitD = 10, anim = null, shadowDirty = false, idleAt = 0, autoDir = 1, lastT = 0, moved = true;
  const look = { yaw: 0, pitch: 0, fov: 70, pos: V(0, 0, 0) };
  const walkIn = { f: 0, s: 0 };   // 걷기 (조이스틱·키보드 · 앞 f · 오른쪽 s · -1~1)
  const lastM = new THREE.Matrix4();
  const ray = new THREE.Raycaster();
  let bubble = null;

  controls.addEventListener('start', () => { controls.autoRotate = false; idleAt = 0; });
  controls.addEventListener('end', () => { idleAt = performance.now() / 1000; });
  controls.addEventListener('change', () => { moved = true; });

  function setBg(){
    const asp = W / H;
    if (bgTex && Math.abs(asp - bgAsp) < .05) return;
    if (bgTex) bgTex.dispose();
    bgAsp = asp; bgTex = studioTexture(Math.round(clamp(512 * asp, 160, 1400)), 512);
    scene.background = bgTex;
  }
  // 화면에서 방이 들어갈 칸(area)의 가운데가 카메라 가운데가 되게 (위 버튼 · 아래 이름표 사이)
  function applyArea(){
    const cy = clamp((area.top + area.bottom) / 2, 40, H - 40), Hf = 2 * Math.max(cy, H - cy);
    cam.setViewOffset(W, Hf, 0, Hf / 2 - cy, W, H);
    cam.updateProjectionMatrix();
  }
  const corners = () => {
    const b = set.box, out = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(V(x, y, z));
    return out;
  };
  // 무대가 칸 안에 꽉 차게 들어가는 거리 (반씩 줄여 가며 찾아요)
  function fitDistance(az, el){
    const pts = corners(), dir = dirOf(az, el), v = new THREE.Vector3(), mx = Math.max(10, W * .04), my = 8;
    cam.fov = set.fov; applyArea();
    const fits = d => {
      cam.position.copy(set.target).addScaledVector(dir, d); cam.lookAt(set.target); cam.updateMatrixWorld();
      for (const p of pts) {
        v.copy(p).project(cam);
        if (v.z > 1 || v.z < -1) return false;
        const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H;
        if (sx < mx || sx > W - mx || sy < area.top + my || sy > area.bottom - my) return false;
      }
      return true;
    };
    let lo = .5, hi = 300;
    for (let i = 0; i < 36; i++) { const d = (lo + hi) / 2; if (fits(d)) hi = d; else lo = d; }
    return hi * (set.zoom || 1);
  }
  function setOrbit(az, el, d){
    cam.position.copy(set.target).addScaledVector(dirOf(az, el), d);
    controls.target.copy(set.target); cam.lookAt(set.target); cam.updateMatrixWorld();
  }
  function orbitLimits(){
    const full = set.azRange >= Math.PI - 1e-6;   // 한 바퀴 다 (집 무대)
    controls.minAzimuthAngle = full ? -Infinity : set.az - set.azRange; controls.maxAzimuthAngle = full ? Infinity : set.az + set.azRange;
    controls.minPolarAngle = Math.PI / 2 - set.elMax; controls.maxPolarAngle = Math.PI / 2 - set.elMin;
    controls.minDistance = fitD * (set.zoomIn || .5); controls.maxDistance = fitD * (set.zoomOut || 1.3);
  }
  function setLook(pos, yaw, pitch, fov){
    look.pos.copy(pos); look.yaw = yaw; look.pitch = pitch; look.fov = fov;
    cam.fov = fov; applyArea();
    const tp = set && set.camFor && set.camFor(pos, yaw, pitch);   // 3인칭 (집: 내 캐릭터 뒤에서)
    if (tp) { cam.position.copy(tp.pos); cam.lookAt(tp.at); }
    else { cam.position.copy(pos); cam.lookAt(pos.clone().add(lookDir(yaw, pitch))); }
    cam.updateMatrixWorld();
  }

  /* ---------- 이름표 (누를 수 있는 물건) · 말풍선 ---------- */
  function mountLabels(){
    labels.innerHTML = '';
    bubble = document.createElement('div'); bubble.className = 'ibub off'; labels.appendChild(bubble);
    (set.hotspots || []).forEach(h => {
      if (h.label === false) return;
      const b = document.createElement('button');
      b.className = 'hs off e';
      b.setAttribute('aria-label', h.name || h.say || '');
      b.innerHTML = '<i>' + h.emoji + '</i>' + (h.name ? '<span>' + esc(h.name) + '</span>' : '');
      h.compact = true;
      b.addEventListener('click', e => { e.stopPropagation(); fire(h); });
      labels.appendChild(b); h.el = b; h.vis = -1;
    });
  }
  const tmpV = new THREE.Vector3(), tmpW = new THREE.Vector3();
  function screenOf(p){ tmpV.copy(p).project(cam); return { x: (tmpV.x + 1) / 2 * W, y: (1 - tmpV.y) / 2 * H, z: tmpV.z }; }
  function worldAt(h){ return set.group.localToWorld(tmpW.copy(h.at)); }
  // 물건이 다른 물건에 가려졌는지 (카메라 → 그 자리)
  // 조상까지 모두 보여야 '보이는' 물건 (방 밖 벽처럼 묶음째 숨긴 것은 빼요)
  function seen(o){ for (; o; o = o.parent) if (!o.visible) return false; return true; }
  function hidden(h, P){
    const d = P.distanceTo(cam.position);
    ray.set(cam.position, P.clone().sub(cam.position).normalize()); ray.far = d - .12;
    const hit = ray.intersectObjects(set.pick || [set.group], true).find(x => x.object.isMesh && !x.object.userData.noPick && seen(x.object));
    if (!hit) return false;
    for (let o = hit.object; o; o = o.parent) if (o === h.obj) return false;
    return true;
  }
  function updateLabels(force){
    if (!set) return;
    const camMoved = force || moved;
    const lookin = st === 'look' || st === 'toLook';
    const placed = [];
    (set.hotspots || []).forEach(h => {
      if (!h.el) return;
      // 이름까지 보여 줄지 (멀리서 볼 땐 동그라미만, 가게 안에선 이름까지)
      const compact = !h.name || set.names === false || (set.names === 'look' && !lookin);
      if (compact !== h.compact) { h.compact = compact; h.el.classList.toggle('e', compact); h.w = 0; }
      const P = worldAt(h).clone(), s = screenOf(P);
      let show = st === 'orbit' || st === 'look';
      if (show && (s.z > 1 || s.x < 8 || s.x > W - 8 || s.y < area.top + 14 || s.y > area.bottom - 6)) show = false;
      if (show && camMoved) h.occ = hidden(h, P);
      if (show && h.occ) show = false;
      if (show !== h.vis) { h.vis = show; h.el.classList.toggle('off', !show); }
      if (!show) return;
      // 이름표끼리 겹치면 위로 비켜요
      if (!h.w) h.w = h.el.offsetWidth || 40;
      const w = h.w + 6, hh = 40;
      let x = s.x, y = s.y;
      for (let k = 0; k < 4; k++) {
        const o = placed.find(r => Math.abs(r.x - x) < (r.w + w) / 2 && Math.abs(r.y - y) < hh);
        if (!o) break;
        y = o.y - hh;
      }
      placed.push({ x, y, w });
      h.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%)';
    });
    if (bubble && bubble.dataset.on === '1') {
      const now = performance.now() / 1000;
      if (now > +bubble.dataset.until) { bubble.dataset.on = '0'; bubble.classList.add('off'); }
      else if (bubble._at) {
        const s = screenOf(set.group.localToWorld(tmpW.copy(bubble._at)));
        const off = s.z > 1 || s.x < 0 || s.x > W || s.y < area.top || s.y > area.bottom;   // 화면 밖 물건이면 아래 가운데에
        const x = off ? W / 2 : clamp(s.x, 110, W - 110), y = off ? area.bottom - 40 : clamp(s.y - 22, area.top + 60, area.bottom - 10);
        bubble.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-100%)';
      }
    }
  }
  // 말풍선: at = 무대 안 자리(Vector3), html = 내용, ms = 보이는 시간
  function say(at, html, ms = 2400){
    if (!bubble) return;
    bubble._at = at.clone(); bubble.innerHTML = html;
    bubble.dataset.on = '1'; bubble.dataset.until = String(performance.now() / 1000 + ms / 1000);
    bubble.classList.remove('off'); bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
    updateLabels(true);
  }
  function fire(h){
    if (!set || (st !== 'orbit' && st !== 'look')) return;
    if (h.el) { h.el.classList.remove('pulse'); void h.el.offsetWidth; h.el.classList.add('pulse'); }
    h.tap(api, performance.now() / 1000);
    moved = true;
  }

  /* ---------- 방 안에서 둘러보기 (끌기 = 고개 돌리기 · 두 손가락 = 확대) ---------- */
  const ptrs = new Map();
  let pinch = null;
  canvas.addEventListener('pointerdown', e => {
    if (st !== 'look') return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* */ }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: look.fov }; }
  });
  canvas.addEventListener('pointermove', e => {
    if (st !== 'look' || !ptrs.has(e.pointerId)) return;
    const p = ptrs.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      const k = .0042 * look.fov / 70;
      look.yaw -= dx * k; look.pitch = clamp(look.pitch - dy * k, -80 * deg, 70 * deg);   // 손가락 쪽으로 고개 (단지 걷기와 같아요)
      if (set.lookYaw) look.yaw = clamp(look.yaw, set.lookYaw[0], set.lookYaw[1]);
    } else if (ptrs.size === 2 && pinch) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      look.fov = clamp(pinch.fov * pinch.d / Math.max(20, d), 36, 96);
    }
    setLook(look.pos, look.yaw, look.pitch, look.fov); moved = true;
  });
  const ptrEnd = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; };
  canvas.addEventListener('pointerup', ptrEnd); canvas.addEventListener('pointercancel', ptrEnd);
  canvas.addEventListener('wheel', e => { if (st !== 'look') return; e.preventDefault(); look.fov = clamp(look.fov + Math.sign(e.deltaY) * 4, 36, 96); setLook(look.pos, look.yaw, look.pitch, look.fov); moved = true; }, { passive: false });

  const api = {
    scene, cam, controls,
    get on(){ return on; },
    get state(){ return st; },
    get set(){ return set; },
    say,
    bufH: () => H * renderer.getPixelRatio(),
    // 들어가는 연출을 지금부터 다시 (무대를 올린 뒤 첫 그림이 늦게 나왔을 때)
    kick(now){ if (anim) { anim.t0 = now; } lastT = now; },
    shadow(){ shadowDirty = true; },
    takeShadow(){ const d = shadowDirty; shadowDirty = false; return d; },
    resize(w, h){ W = w; H = h; cam.aspect = w / h; setBg(); if (set) api.setArea(area, true); },
    // 화면 칸 바꾸기 (이름표 카드가 커지거나 화면을 돌렸을 때)
    setArea(a, keep){
      area = { top: a.top, bottom: Math.max(a.top + 80, a.bottom) };
      if (!set) return;
      if (st === 'look' || st === 'toLook') { cam.fov = look.fov; applyArea(); return; }
      const sp = new THREE.Spherical().setFromVector3(cam.position.clone().sub(set.target)), old = fitD;
      fitD = fitDistance(set.az, set.el);
      orbitLimits();
      if (keep && st === 'orbit') { cam.fov = set.fov; applyArea(); setOrbit(sp.theta, Math.PI / 2 - sp.phi, sp.radius * fitD / old); }
      else if (st === 'orbit') setOrbit(set.az, set.el, fitD);
      moved = true;
    },
    // 무대 올리기 + 들어가는 연출 (멀리·위에서 → 제자리로 천천히)
    // keep: 같은 방을 다시 올릴 때 (꾸미는 중) 보던 방향·거리 그대로
    show(s, a, now, { intro = true, keep = false } = {}){
      const prev = keep && set && st === 'orbit' ? new THREE.Spherical().setFromVector3(cam.position.clone().sub(set.target)) : null, prevD = fitD;
      if (set) api.hide();
      set = s; on = true;
      scene.add(set.group);
      set.group.updateMatrixWorld(true);
      if (!set.pick) { set.pick = []; set.group.traverse(o => { if (o.isMesh && !o.userData.noPick) set.pick.push(o); }); }
      mountLabels();
      area = { top: a.top, bottom: Math.max(a.top + 80, a.bottom) };
      cam.fov = set.fov;
      fitD = fitDistance(set.az, set.el);
      orbitLimits();
      controls.enabled = false; controls.autoRotate = false;
      shadowDirty = true;
      if (intro && set.autoLook && set.look) {   // 들어가자마자 눈높이로 (가게: 문턱에서 한 발 들어서요)
        const L = set.look, F = set.lookFrom;
        let from;
        if (F) { setLook(F.pos, F.yaw, F.pitch, F.fov); from = { pos: F.pos.clone(), fwd: lookDir(F.yaw, F.pitch), fov: F.fov }; }
        else { setOrbit(set.az + (set.introAz ?? 30 * deg), set.el + 13 * deg, fitD * 1.6); from = { pos: cam.position.clone(), fwd: set.target.clone().sub(cam.position).normalize(), fov: set.fov }; }
        look.yaw = L.yaw; look.pitch = L.pitch; look.fov = L.fov; look.pos.copy(L.pos);
        if (set.walk) set.walk.reset(L.pos);
        anim = { kind: 'toLook', t0: now, dur: set.introDur || 2.4, from, to: { pos: L.pos.clone(), yaw: L.yaw, pitch: L.pitch, fov: L.fov } };
        st = 'toLook';
      } else if (intro) {
        anim = { kind: 'intro', t0: now, dur: set.introDur || 1.8, from: { az: set.az + (set.introAz ?? 30 * deg), el: set.el + 13 * deg, d: fitD * 1.85 }, to: { az: set.az, el: set.el, d: fitD } };
        setOrbit(anim.from.az, anim.from.el, anim.from.d); st = 'intro';
      } else if (prev) { setOrbit(prev.theta, Math.PI / 2 - prev.phi, prev.radius * fitD / prevD); st = 'orbit'; controls.enabled = true; controls.update(); }
      else { setOrbit(set.az, set.el, fitD); st = 'orbit'; controls.enabled = true; }
      lastT = now; moved = true;
      if (set.onShow) set.onShow(st);
      if (set.onCam) set.onCam(cam.position);
      updateLabels(true);
    },
    hide(){
      if (!set) return;
      scene.remove(set.group);
      if (set.dispose) set.dispose(); else disposeSet(set.group);
      set = null; on = false; st = 'off'; anim = null;
      controls.enabled = false; controls.autoRotate = false;
      labels.innerHTML = ''; bubble = null; ptrs.clear(); pinch = null;
      cam.clearViewOffset();
    },
    // 무대는 그대로 두고 장면에서만 빼요 (편의점처럼 다시 쓰는 무대)
    detach(){
      if (!set) return;
      scene.remove(set.group);
      set = null; on = false; st = 'off'; anim = null;
      controls.enabled = false; controls.autoRotate = false;
      labels.innerHTML = ''; bubble = null; ptrs.clear(); pinch = null;
    },
    // 방 안으로 (look) ↔ 밖에서 보기 (orbit)
    canLook: () => !!(set && set.look),
    looking: () => st === 'look' || st === 'toLook',
    enterLook(now){
      if (!set || !set.look || (st !== 'orbit' && st !== 'intro')) return false;
      const L = set.look;
      controls.enabled = false; controls.autoRotate = false;
      const fwd = controls.target.clone().sub(cam.position).normalize();
      anim = { kind: 'toLook', t0: now, dur: 1.25, from: { pos: cam.position.clone(), fwd, fov: cam.fov }, to: { pos: L.pos.clone(), yaw: L.yaw, pitch: L.pitch, fov: L.fov } };
      look.yaw = L.yaw; look.pitch = L.pitch; look.fov = L.fov; look.pos.copy(L.pos);
      if (set.walk) set.walk.reset(L.pos);
      st = 'toLook'; moved = true;
      return true;
    },
    exitLook(now){
      if (!set || (st !== 'look' && st !== 'toLook')) return false;
      cam.fov = set.fov; applyArea();
      fitD = fitDistance(set.az, set.el); orbitLimits();
      cam.fov = look.fov; applyArea();
      const end = set.target.clone().addScaledVector(dirOf(set.az, set.el), fitD);
      anim = { kind: 'toOrbit', t0: now, dur: 1.1, from: { pos: cam.position.clone(), fwd: lookDir(look.yaw, look.pitch), fov: look.fov }, to: { pos: end, fov: set.fov } };
      st = 'toOrbit'; ptrs.clear(); pinch = null; moved = true;
      return true;
    },
    // 걷기 (집 무대에서 👀 방 안으로 들어갔을 때)
    canWalk: () => !!(set && set.walk && st === 'look'),
    walkInput(f, s){ walkIn.f = clamp(f || 0, -1, 1); walkIn.s = clamp(s || 0, -1, 1); },
    climb(up){ if (!set || !set.walk || st !== 'look') return false; return set.walk.climb(look, up); },
    // 걷기 무대에 눈높이를 넘겨 일을 시켜요 (집: 의자·소파에 앉기)
    walkDo(fn){ if (!set || !set.walk || st !== 'look') return false; const r = fn(look); setLook(look.pos, look.yaw, look.pitch, look.fov); moved = true; return r; },
    // 지금 내 눈 자리 (같은 방에 놀러 온 사람에게 보여 줄 때) — 무대 좌표 · 방향
    lookAt: () => (st === 'look' || st === 'toLook' ? { x: look.pos.x, y: look.pos.y, z: look.pos.z, yaw: look.yaw } : null),
    // 자동 확인용: 눈 자리·방향 바로 옮기기 (도 단위)
    _put(x, y, z, yawDeg, pitchDeg = -10){ if (st !== 'look') return false; setLook(V(x, y, z), yawDeg * deg, pitchDeg * deg, look.fov); if (set.walk) set.walk.reset(look.pos); moved = true; return true; },
    // 보는 곳 바꾸기 (set.focus 뒤에) — 천천히 날아가요
    refocus(now, dur = .8){
      if (!set || (st !== 'orbit' && st !== 'intro')) return false;
      const fromP = cam.position.clone(), fromT = controls.target.clone();
      fitD = fitDistance(set.az, set.el); orbitLimits();
      const toP = set.target.clone().addScaledVector(dirOf(set.az, set.el), fitD);
      cam.fov = set.fov; applyArea(); cam.position.copy(fromP); cam.lookAt(fromT); cam.updateMatrixWorld();
      anim = { kind: 'refit', t0: now, dur, from: { pos: fromP, t: fromT }, to: { pos: toP, t: set.target.clone() } };
      st = 'intro'; controls.enabled = false; controls.autoRotate = false; moved = true;
      return true;
    },
    // 누르기 → 그 물건 (없으면 false)
    tap(x, y){
      if (!set || (st !== 'orbit' && st !== 'look')) return false;
      ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, -(y / H) * 2 + 1), cam); ray.far = Infinity;
      const hs = set.hotspots || [];
      const hit = ray.intersectObjects(set.pick || [set.group], true).find(h => h.object.isMesh && !h.object.userData.noPick && seen(h.object));
      if (hit) for (let o = hit.object; o; o = o.parent) { const h = hs.find(q => q.obj === o); if (h) { fire(h); return true; } }
      // 작은 물건은 넉넉한 상자로도 눌러요
      let best = null; const v = new THREE.Vector3();
      hs.forEach(h => {
        if (!h.obj) return;
        const b = new THREE.Box3().setFromObject(h.obj).expandByScalar(h.pad ?? .12), p = ray.ray.intersectBox(b, v);
        if (!p) return;
        const d = p.distanceTo(ray.ray.origin);
        if ((!hit || d < hit.distance + .3) && (!best || d < best.d)) best = { h, d };
      });
      if (best) { fire(best.h); return true; }
      return false;
    },
    // 매 장면. 움직이는 게 있으면 true
    tick(now){
      if (!set) return false;
      const dt = clamp(now - lastT, 0, .1); lastT = now;
      let active = false;
      if (anim) {
        const k = clamp((now - anim.t0) / anim.dur, 0, 1);
        if (anim.kind === 'intro') {
          const e = smoother(k), A = anim.from, B = anim.to;
          setOrbit(lerp(A.az, B.az, e), lerp(A.el, B.el, e), Math.exp(lerp(Math.log(A.d), Math.log(B.d), e)));
          if (k >= 1) { anim = null; st = 'orbit'; controls.enabled = true; controls.update(); idleAt = now; }
        } else if (anim.kind === 'refit') {   // 공간 바꾸기 (집 꾸미기 탭): 보는 곳과 거리를 같이 옮겨요
          const e = smoother(k), A = anim.from, B = anim.to;
          cam.position.lerpVectors(A.pos, B.pos, e);
          const tg = A.t.clone().lerp(B.t, e); controls.target.copy(tg); cam.lookAt(tg); cam.updateMatrixWorld();
          if (k >= 1) { anim = null; st = 'orbit'; controls.enabled = true; controls.update(); idleAt = now; }
        } else if (anim.kind === 'toLook' || anim.kind === 'toOrbit') {
          const e = smoother(k), A = anim.from, B = anim.to;
          const tp = anim.kind === 'toLook' && set.camFor ? set.camFor(B.pos, B.yaw, B.pitch) : null;
          const toFwd = tp ? tp.at.clone().sub(tp.pos).normalize() : anim.kind === 'toLook' ? lookDir(B.yaw, B.pitch) : set.target.clone().sub(B.pos).normalize();
          const pos = A.pos.clone().lerp(tp ? tp.pos : B.pos, e), fwd = A.fwd.clone().lerp(toFwd, e).normalize();
          cam.position.copy(pos); cam.fov = lerp(A.fov, B.fov, e); applyArea();
          cam.lookAt(pos.clone().add(fwd)); cam.updateMatrixWorld();
          if (k >= 1) {
            anim = null;
            if (st === 'toLook') { st = 'look'; setLook(look.pos, look.yaw, look.pitch, look.fov); }
            else { st = 'orbit'; cam.fov = set.fov; applyArea(); setOrbit(set.az, set.el, fitD); controls.enabled = true; controls.update(); idleAt = now; }
          }
        }
        active = true;
      } else if (st === 'orbit') {
        // 가만히 두면 천천히 좌우로 돌아요 (끝에 닿으면 반대로)
        if (!controls.autoRotate && idleAt && now - idleAt > 7 && set.autoRotate !== false) { controls.autoRotate = true; }
        if (controls.autoRotate) {
          const az = controls.getAzimuthalAngle();
          const ar = Math.min(set.autoRange || set.azRange, set.azRange), da = Math.atan2(Math.sin(az - set.az), Math.cos(az - set.az));
          if (da > ar - 2 * deg) autoDir = -1; else if (da < -ar + 2 * deg) autoDir = 1;
          controls.autoRotateSpeed = .45 * autoDir;
          active = true;
        }
        controls.update(dt);
      }
      // 걷기 (내 눈높이 · 집 무대만)
      if (st === 'look' && set.walk && set.walk.step(look, walkIn.f, walkIn.s, dt)) { setLook(look.pos, look.yaw, look.pitch, look.fov); moved = true; active = true; }
      if (set.onCam) set.onCam(cam.position);
      if (set.tick && set.tick(now, dt, cam, api)) active = true;
      const m = cam.matrixWorld;
      if (!m.equals(lastM)) { moved = true; lastM.copy(m); }
      updateLabels(false);
      if (moved) active = true;
      moved = false;
      return active;
    },
    // 자동 확인용
    info(){
      if (!set) return null;
      return { id: set.id, st, fov: cam.fov, pos: cam.position.toArray().map(v => +v.toFixed(2)), hotspots: (set.hotspots || []).map(h => { const s = screenOf(worldAt(h).clone()); return { id: h.id, x: Math.round(s.x), y: Math.round(s.y), vis: !!h.vis }; }) };
    },
    fire: id => { const h = set && (set.hotspots || []).find(q => q.id === id); if (h) fire(h); return !!h; }
  };
  return api;
}
