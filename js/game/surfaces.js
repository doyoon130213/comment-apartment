/* 🪵 방 표면 디테일 (게임 실내 전용 · 릴스 방은 그대로)
   · 벽지: 아이디마다 무늬가 달라요 (회벽 · 줄무늬 · 마름모 · 아래 판벽) + 구석 그늘
   · 바닥: 나무 마루 · 타일 · 카펫 (바닥 색에 맞춰) + 벽 쪽 그늘
   · 꼬마전구 줄: 벽 위쪽에 늘어진 전구가 하나씩 반짝여요 (빛 번짐으로 빛나요)
   그림은 모두 캔버스로 한 번만 그려요 (휴대폰에서도 가볍게) */
import * as THREE from 'three';
import { C } from '../world/index.js';
import { canvasTex } from './interior.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const LIGHT = new THREE.Color('#fff8ec'), DARK = new THREE.Color('#1a1830');
// 같은 색을 밝게(+)·어둡게(-)
export function tone(hex, k){
  const c = new THREE.Color(hex);
  if (k >= 0) c.lerp(LIGHT, k); else c.lerp(DARK, -k);
  return '#' + c.getHexString();
}
const rgba = (hex, a) => { const c = new THREE.Color(hex); c.convertLinearToSRGB(); return 'rgba(' + Math.round(c.r * 255) + ',' + Math.round(c.g * 255) + ',' + Math.round(c.b * 255) + ',' + a + ')'; };
function rngOf(seed){ let s = (seed >>> 0) || 7; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// 가장자리 그늘 (구석이 살짝 어두워서 입체감이 나요)
function edgeShade(x, w, h, { top = 0, bottom = 0, side = 0 } = {}){
  const band = (x0, y0, x1, y1, a, px, py, pw, ph) => {
    const g = x.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(26,24,48,' + a + ')'); g.addColorStop(1, 'rgba(26,24,48,0)');
    x.fillStyle = g; x.fillRect(px, py, pw, ph);
  };
  if (top) band(0, 0, 0, h * .09, top, 0, 0, w, h * .09);
  if (bottom) band(0, h, 0, h * .86, bottom, 0, h * .86, w, h * .14);
  if (side) { band(0, 0, w * .06, 0, side, 0, 0, w * .06, h); band(w, 0, w * .94, 0, side, w * .94, 0, w * .06, h); }
}
// 자잘한 결 (평평한 색이 플라스틱처럼 보이지 않게)
function grain(x, w, h, rnd, n, a){
  for (let i = 0; i < n; i++) {
    x.fillStyle = rnd() < .5 ? 'rgba(255,248,236,' + a * rnd() + ')' : 'rgba(26,24,48,' + a * rnd() + ')';
    x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

/* ---------- 벽지 ---------- */
export const PAPERS = ['plaster', 'stripe', 'diamond', 'wainscot'];
export function wallpaperTex(hex, kind, seed){
  const W = 1024, H = 640, rnd = rngOf(seed);
  return canvasTex(W, H, (x) => {
    x.fillStyle = hex; x.fillRect(0, 0, W, H);
    if (kind === 'stripe') {
      const step = 56 + Math.floor(rnd() * 3) * 8, sw = step * .42;
      x.fillStyle = tone(hex, .07);
      for (let px = 0; px < W; px += step) x.fillRect(px, 0, sw, H);
      x.fillStyle = tone(hex, -.06);
      for (let px = 0; px < W; px += step) x.fillRect(px + sw + step * .27, 0, 2, H);
    } else if (kind === 'diamond') {
      const s = 58, a = tone(hex, .12), b = tone(hex, -.05);
      for (let j = 0, py = 0; py < H + s; py += s * .8, j++) for (let px = (j % 2) * s / 2; px < W + s; px += s) {
        x.fillStyle = a; x.beginPath(); x.moveTo(px, py - 7); x.lineTo(px + 5, py); x.lineTo(px, py + 7); x.lineTo(px - 5, py); x.closePath(); x.fill();
        x.fillStyle = b; x.fillRect(px + s / 2 - 1.5, py + s * .4 - 1.5, 3, 3);
      }
    } else if (kind === 'wainscot') {
      const y0 = Math.round(H * .64);
      x.fillStyle = tone(hex, -.13); x.fillRect(0, y0, W, H - y0);
      const pw = 128;
      for (let px = 14; px < W; px += pw) {
        const r = [px, y0 + 26, pw - 28, H - y0 - 64];
        x.fillStyle = tone(hex, -.2); x.fillRect(r[0], r[1], r[2], r[3]);
        x.fillStyle = tone(hex, -.07); x.fillRect(r[0] + 3, r[1] + 3, r[2] - 3, r[3] - 3);
        x.fillStyle = tone(hex, -.1); x.fillRect(r[0] + 8, r[1] + 8, r[2] - 16, r[3] - 16);
      }
      x.fillStyle = tone(hex, .14); x.fillRect(0, y0 - 6, W, 12);
      x.fillStyle = 'rgba(26,24,48,.22)'; x.fillRect(0, y0 + 6, W, 4);
    } else {
      // 회벽: 부드러운 얼룩
      for (let i = 0; i < 40; i++) {
        const cx = rnd() * W, cy = rnd() * H, r = 40 + rnd() * 120, g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
        const c = rnd() < .5 ? rgba(tone(hex, .1), .25) : rgba(tone(hex, -.08), .22);
        g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      }
    }
    grain(x, W, H, rnd, 2600, .07);
    edgeShade(x, W, H, { top: .2, bottom: .28, side: .16 });
  });
}

/* ---------- 바닥 ---------- */
// kind: 'wood'·'tile'·'carpet' (꾸민 방) · 비우면 색에 따라 (회색·코랄 = 타일, 라일락 = 카펫, 나머지 = 마루)
export function floorTex(hex, seed, kind = null){
  const W = 1024, H = 1024, rnd = rngOf(seed);
  kind = kind || (hex === C.gray || hex === C.coral ? 'tile' : hex === C.lilac ? 'carpet' : 'wood');
  const t = canvasTex(W, H, (x) => {
    x.fillStyle = hex; x.fillRect(0, 0, W, H);
    if (kind === 'wood') {
      const rows = 9, rh = H / rows;
      for (let j = 0; j < rows; j++) {
        let px = -rnd() * 300;
        while (px < W) {
          const len = 260 + rnd() * 340, y = j * rh;
          x.fillStyle = tone(hex, (rnd() - .5) * .16); x.fillRect(px, y, len, rh);
          // 나뭇결
          x.strokeStyle = 'rgba(26,24,48,.09)'; x.lineWidth = 1.2;
          for (let k = 0; k < 5; k++) {
            const gy = y + 10 + rnd() * (rh - 20), amp = 2 + rnd() * 4, ph = rnd() * 6;
            x.beginPath(); x.moveTo(px, gy);
            for (let s = 0; s <= len; s += 24) x.lineTo(px + s, gy + Math.sin(s / 70 + ph) * amp);
            x.stroke();
          }
          if (rnd() < .25) { x.fillStyle = 'rgba(26,24,48,.16)'; x.beginPath(); x.ellipse(px + len * (.2 + rnd() * .6), y + rh / 2, 9, 4, 0, 0, Math.PI * 2); x.fill(); }   // 옹이
          x.fillStyle = 'rgba(26,24,48,.45)'; x.fillRect(px, y, 2.5, rh);   // 끝 이음
          px += len;
        }
        x.fillStyle = 'rgba(26,24,48,.4)'; x.fillRect(0, j * rh, W, 2.5);
        x.fillStyle = 'rgba(255,248,236,.12)'; x.fillRect(0, j * rh + 2.5, W, 1.5);
      }
    } else if (kind === 'tile') {
      const n = 6, s = W / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        x.fillStyle = tone(hex, (rnd() - .5) * .08 + ((i + j) % 2 ? .05 : 0)); x.fillRect(i * s, j * s, s, s);
        const g = x.createLinearGradient(i * s, j * s, i * s + s, j * s + s);
        g.addColorStop(0, 'rgba(255,248,236,.1)'); g.addColorStop(1, 'rgba(26,24,48,.06)');
        x.fillStyle = g; x.fillRect(i * s, j * s, s, s);
      }
      x.fillStyle = tone(hex, -.25);
      for (let i = 0; i <= n; i++) { x.fillRect(i * s - 2, 0, 4, H); x.fillRect(0, i * s - 2, W, 4); }
    } else {
      grain(x, W, H, rnd, 16000, .13);
    }
    grain(x, W, H, rnd, 3000, .05);
    edgeShade(x, W, H, { top: .3, bottom: 0, side: 0 });
    // 왼벽 쪽 그늘 (뒷벽 = 위쪽, 왼벽 = 왼쪽)
    const g = x.createLinearGradient(0, 0, W * .07, 0);
    g.addColorStop(0, 'rgba(26,24,48,.3)'); g.addColorStop(1, 'rgba(26,24,48,0)');
    x.fillStyle = g; x.fillRect(0, 0, W * .07, H);
  });
  t.anisotropy = 8;
  return t;
}

/* ---------- 꼬마전구 줄 ---------- */
// lines: [{ a: Vector3, b: Vector3 }] 벽 위쪽 두 끝 · 끝에서 끝까지 늘어진 줄을 swags개로
// colors: 전구 색 (꾸민 방 · 비우면 따뜻한 여러 색)
export function fairyLights(lines, { swags = 2, sag = .2, per = 7, seed = 1, colors = null } = {}){
  const g = new THREE.Group(), rnd = rngOf(seed), pts = [], curves = [];
  lines.forEach(({ a, b }) => {
    for (let s = 0; s < swags; s++) {
      const p0 = a.clone().lerp(b, s / swags), p1 = a.clone().lerp(b, (s + 1) / swags), mid = p0.clone().lerp(p1, .5);
      mid.y -= sag * (.85 + rnd() * .3);
      const cv = new THREE.QuadraticBezierCurve3(p0, mid.clone().setY(mid.y * 2 - (p0.y + p1.y) / 2), p1);
      curves.push(cv);
      for (let i = 0; i < per; i++) pts.push(cv.getPoint((i + .5) / per));
    }
  });
  const wireM = new THREE.MeshStandardMaterial({ color: C.dark, roughness: .6 });
  curves.forEach(cv => { const m = new THREE.Mesh(new THREE.TubeGeometry(cv, 24, .0045, 4, false), wireM); m.userData.keep = true; m.userData.ownGeo = true; g.add(m); });
  const bulbG = new THREE.SphereGeometry(.026, 10, 8);
  const bulbM = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const bulbs = new THREE.InstancedMesh(bulbG, bulbM, pts.length);
  const pal = (colors && colors.length ? colors : [C.gold, C.peach, '#ffe3a6', C.pale, C.gold, '#ffd98f']).map(h => new THREE.Color(h));
  const base = [], ph = [], sp = [], mtx = new THREE.Matrix4(), col = new THREE.Color();
  pts.forEach((p, i) => {
    mtx.makeTranslation(p.x, p.y - .03, p.z); bulbs.setMatrixAt(i, mtx);
    base.push(pal[i % pal.length]); ph.push(rnd() * Math.PI * 2); sp.push(.9 + rnd() * 1.8);
    bulbs.setColorAt(i, base[i]);
  });
  bulbs.userData.keep = true; bulbs.frustumCulled = false;
  // 전구 꼭지 (작은 어두운 통)
  const capG = new THREE.CylinderGeometry(.011, .011, .03, 6), caps = new THREE.InstancedMesh(capG, wireM, pts.length);
  pts.forEach((p, i) => { mtx.makeTranslation(p.x, p.y - .006, p.z); caps.setMatrixAt(i, mtx); });
  caps.userData.keep = true;
  g.add(bulbs, caps);
  g.traverse(o => { o.castShadow = false; o.receiveShadow = false; o.userData.noPick = true; });
  let last = -1;
  return {
    group: g,
    // k: 밝기 (0~1) · 15번에 한 번쯤만 색을 바꿔요 · force: 매번 다시 그리기 (릴스 ?t=처럼 시간으로만 그릴 때)
    tick(now, k = 1, force = false){
      if (!force && now - last < 1 / 20) return;
      last = now;
      for (let i = 0; i < base.length; i++) {
        const tw = .55 + .45 * (.5 + .5 * Math.sin(now * sp[i] + ph[i])) * (.8 + .2 * Math.sin(now * 3.1 * sp[i] + ph[i] * 3));
        col.copy(base[i]).multiplyScalar(clamp(tw * 2.6 * k, 0, 4)); bulbs.setColorAt(i, col);
      }
      bulbs.instanceColor.needsUpdate = true;
    },
    dispose(){ bulbG.dispose(); bulbM.dispose(); capG.dispose(); wireM.dispose(); }
  };
}
