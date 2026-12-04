/* 🧱 도형 도구 — 단지(js/world)와 방(js/reel-props.js)이 같이 써요.
   모든 모양은 기본 도형(상자·원기둥·원뿔·구·도넛)으로만 만들고, 색은 팔레트 문자열로 골라요.
   '*색' = 스스로 빛남(블룸), '~색' = 반투명 유리 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boost } from './palette.js';

/* ---------- 재료 (같은 색은 하나를 같이 써요) ---------- */
const mats = new Map();
export function mat(c){
  let m = mats.get(c);
  if (m) return m;
  if (c[0] === '*') m = new THREE.MeshBasicMaterial({ color: boost(new THREE.Color(c.slice(1))), toneMapped: false });
  else if (c[0] === '~') m = new THREE.MeshLambertMaterial({ color: c.slice(1), transparent: true, opacity: 0.42, depthWrite: false });
  else m = new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  mats.set(c, m);
  return m;
}

/* ---------- 모양 (한 번 만든 걸 늘려 써요) ---------- */
const geos = new Map();
const geo = (key, make) => { let g = geos.get(key); if (!g) { g = make(); geos.set(key, g); } return g; };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const cylG = (seg, top = 1) => geo('c' + seg + '|' + top, () => new THREE.CylinderGeometry(top, 1, 1, seg));
const coneG = seg => geo('k' + seg, () => new THREE.ConeGeometry(1, 1, seg));
const icoG = d => geo('s' + d, () => new THREE.IcosahedronGeometry(1, d));
const torG = (ratio, arc) => geo('t' + ratio + '|' + arc, () => new THREE.TorusGeometry(1, ratio, 5, 14, arc));
const r2 = v => Math.round(v * 100) / 100;

// 도형 도구: g 안에 붙여요. 위치는 가운데 기준, 회전은 라디안
export function kit(g){
  const add = (gm, c, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(gm, mat(c));
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz);
    g.add(m); return m;
  };
  const K = {
    g,
    b: (c, w, h, d, x = 0, y = 0, z = 0, rx, ry, rz) => add(BOX, c, x, y, z, w, h, d, rx, ry, rz),
    c: (c, r, h, x = 0, y = 0, z = 0, rx, ry, rz, seg = 10) => add(cylG(seg), c, x, y, z, r, h, r, rx, ry, rz),
    ct: (c, rTop, rBot, h, x = 0, y = 0, z = 0, rx, ry, rz, seg = 10) => add(cylG(seg, r2(rTop / rBot)), c, x, y, z, rBot, h, rBot, rx, ry, rz),
    k: (c, r, h, x = 0, y = 0, z = 0, rx, ry, rz, seg = 8) => add(coneG(seg), c, x, y, z, r, h, r, rx, ry, rz),
    s: (c, r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx, ry, rz, d = 0) => add(icoG(d), c, x, y, z, r * sx, r * sy, r * sz, rx, ry, rz),
    t: (c, R, tube, x = 0, y = 0, z = 0, rx, ry, rz, arc = Math.PI * 2) => add(torG(r2(tube / R), r2(arc)), c, x, y, z, R, R, R, rx, ry, rz),
    // 하위 묶음 (같이 돌리거나 기울일 때)
    sub(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1){
      const h = new THREE.Group(); h.position.set(x, y, z); h.rotation.set(rx, ry, rz); h.scale.setScalar(s); g.add(h); return kit(h);
    }
  };
  return K;
}

// 움직이지 않는 상자들은 재료별로 하나로 합쳐요 (그리기 횟수를 줄여서 휴대폰에서 가볍게)
export function mergeStatic(g){
  const byMat = new Map();
  [...g.children].forEach(m => {
    if (!m.isMesh || m.isInstancedMesh || m.material.map) return;
    m.updateMatrix();
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geo.applyMatrix4(m.matrix);
    if (!byMat.has(m.material)) byMat.set(m.material, []);
    byMat.get(m.material).push(geo); g.remove(m);
  });
  byMat.forEach((list, mt) => { const merged = mergeGeometries(list.map(x => { ['uv', 'uv1'].forEach(a => x.deleteAttribute(a)); return x; })); g.add(new THREE.Mesh(merged, mt)); list.forEach(x => x.dispose()); });
}
