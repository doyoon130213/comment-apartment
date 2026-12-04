/* 🌇 하늘·빛·구름 — 해 질 녘 하늘에 떠 있는 미니어처 단지 */
import * as THREE from 'three';
import { C, SKY } from './palette.js';
import { mergeStatic } from './kit.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const deg = Math.PI / 180;

// 하늘 (해 질 녘 그라데이션 + 별 + 지는 해) → scene.background 로 써요
// 기본은 릴스 화면(세로 9:16)과 같은 270×480. 게임은 화면 비율에 맞춰 w를 바꿔서 늘어나 보이지 않게 해요
export function skyTexture(core, w = 270, h = 480){
  const kx = w / 270, ky = h / 480;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, h);
  SKY.forEach(([o, c]) => gr.addColorStop(o, c));
  x.fillStyle = gr; x.fillRect(0, 0, w, h);
  const sr = core ? core.rng(7) : Math.random, band = 200 * ky, nStar = Math.round(70 * kx);
  for (let i = 0; i < nStar; i++) { const y = sr() * band, a = (1 - y / band) * .9; x.globalAlpha = a; x.fillStyle = sr() < .3 ? '#ffc061' : '#ffe3a6'; const s = sr() < .15 ? 1.6 : .9; x.fillRect(sr() * w, y, s, s); }
  x.globalAlpha = 1;
  const sun = x.createRadialGradient(200 * kx, 455 * ky, 4, 200 * kx, 455 * ky, 90 * ky);
  sun.addColorStop(0, 'rgba(255,227,166,.95)'); sun.addColorStop(.25, 'rgba(255,192,97,.55)'); sun.addColorStop(1, 'rgba(255,192,97,0)');
  x.fillStyle = sun; x.fillRect(0, 300 * ky, w, 180 * ky);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 빛: 지는 해(오른쪽 앞) + 보랏빛 하늘 + 흙빛 바닥 반사
export function addLights(scene){
  const hemi = new THREE.HemisphereLight('#c7b9e6', '#6e4f43', 1.35);
  const sunL = new THREE.DirectionalLight('#ffd9b0', 2.2); sunL.position.set(9, 5, 3.5);
  const fill = new THREE.DirectionalLight('#9a97ad', .55); fill.position.set(-3, 4, 8);
  scene.add(hemi, sunL, fill);
  return { hemi, sunL, fill };
}

// 구름 (섬 둘레, 섬보다 낮게 떠 있어요)
export function makeClouds(scene, core){
  const clouds = [];
  const sr = core ? core.rng(99) : Math.random;
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group(), col = [C.peach, C.coral, C.plum, C.pale][i % 4];
    const cm = new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: .55, flatShading: true });
    for (let j = 0; j < 4; j++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), cm); const r = .9 + sr() * .8; m.scale.set(r * 1.2, r * .62, r); m.position.set(j * 1.1 - 1.6, sr() * .5, sr() * .6); g.add(m); }
    g.userData = { a: (-100 + i * 200 / 6 + (sr() - .5) * 14) * deg, rf: sr(), hf: sr(), speed: .25 + sr() * .3, s: .8 + sr() * .7 };
    mergeStatic(g);
    scene.add(g); clouds.push(g);
  }
  return clouds;
}
// 구름 자리: L = 땅, t = 시간(초, 천천히 흘러가요), phi = 카메라 쪽 방향 (땅 위에서 잰 각도)
export function placeClouds(clouds, L, t, phi){
  clouds.forEach(c => { const u = c.userData, dist = L.S * .72 + 4 + u.rf * 6, dr = u.speed * t * .8, a = phi + u.a;
    c.position.set(L.x + Math.cos(a) * dist + dr, -5 - u.hf * 6 * clamp(L.S / 18, .6, 1.3) + Math.sin(t * .6 + u.a) * .3, L.z + Math.sin(a) * dist - dr);
    c.scale.setScalar(u.s * clamp(L.S / 18, .6, 1.2)); });
}
