/* 🌇 창밖 풍경 — 방 창문(유리) 자리에 붙이는 '깊이 있는' 노을 풍경 (게임 실내 보기 전용, 릴스 방은 그대로)
   유리는 납작한 판 하나지만, 보는 방향에 따라 뒤쪽 건물이 다르게 보여요 (시차 효과):
   하늘(아주 멀리) → 먼 건물 실루엣(5m 뒤) → 가까운 아파트(2m 뒤, 불 켜진 창). 색은 팔레트 그대로.
   그리기 1번 · 그림 2장(캔버스)이라 가벼워요 */
import * as THREE from 'three';
import { C, SKY } from '../world/index.js';

let layers = null;

// 건물 줄 (가로로 이어 붙여도 끊기지 않게 그려요). kind: 'far' 먼 실루엣 · 'near' 가까운 아파트
function skyline(kind, seed){
  const W = 1024, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const lit = [C.warm, C.warm2, C.gold, C.pale];
  if (kind === 'far') {
    for (let pass = 0; pass < 2; pass++) {
      x.fillStyle = pass ? C.indigo : C.plum;
      let px = -20;
      while (px < W + 20) {
        const w = 40 + rnd() * 70, h = (pass ? 50 : 80) + rnd() * (pass ? 90 : 110);
        x.fillRect(px, H - h, w, h);
        if (rnd() < .3) x.fillRect(px + w * .4, H - h - 14, 3, 14);   // 안테나
        if (pass) for (let yy = H - h + 10; yy < H - 6; yy += 11) for (let xx = px + 6; xx < px + w - 6; xx += 9) if (rnd() < .16) { x.fillStyle = lit[(rnd() * 4) | 0]; x.fillRect(xx, yy, 3, 4); x.fillStyle = C.indigo; }
        px += w + (pass ? 6 : -10) + rnd() * 26;
      }
    }
  } else {
    // 가까운 아파트 동들 (어두운 벽 + 줄 맞춘 창문)
    let px = 10;
    while (px < W - 60) {
      const w = 150 + rnd() * 90, h = 150 + rnd() * 80, col = rnd() < .5 ? C.dark : C.navy;
      x.fillStyle = col; x.fillRect(px, H - h, w, h);
      x.fillStyle = C.indigo; x.fillRect(px - 4, H - h - 6, w + 8, 8);   // 옥상
      for (let yy = H - h + 16; yy < H - 22; yy += 22) for (let xx = px + 12; xx < px + w - 16; xx += 24) {
        const on = rnd() < .62;
        x.fillStyle = on ? (rnd() < .1 ? C.blue : lit[(rnd() * 4) | 0]) : C.indigo;
        x.fillRect(xx, yy, 12, 11);
      }
      px += w + 40 + rnd() * 60;
    }
    // 나무 줄 (아래)
    x.fillStyle = C.dg;
    for (let tx = -10; tx < W + 10; tx += 18 + rnd() * 14) { const r = 14 + rnd() * 12; x.beginPath(); x.arc(tx, H - 4, r, 0, Math.PI * 2); x.fill(); }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

const VS = `varying vec3 vP;
void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS = `uniform vec3 camL; uniform sampler2D farT; uniform sampler2D nearT; uniform float off; uniform float bright;
uniform vec3 s0; uniform vec3 s1; uniform vec3 s2; uniform vec3 s3; uniform vec3 s4; uniform vec3 sun; uniform vec3 gnd;
varying vec3 vP;
vec3 sky(float e){
  vec3 c = mix(s4, s3, smoothstep(0.0, 0.22, e));
  c = mix(c, s2, smoothstep(0.2, 0.46, e));
  c = mix(c, s1, smoothstep(0.42, 0.72, e));
  return mix(c, s0, smoothstep(0.7, 1.0, e));
}
void main(){
  vec3 d = normalize(vP - camL);
  float dz = min(d.z, -0.06);
  vec2 dir = d.xy / -dz;                          // 유리 뒤로 1m 갈 때 옆·위로 움직이는 양
  float e = clamp(0.42 + dir.y * 0.34, 0.0, 1.0); // 높이 (0 = 아래 노을, 1 = 위 밤하늘)
  vec3 col = sky(e);
  // 지는 해 (오른쪽 아래)
  vec2 sp = vec2(dir.x * 0.34 - 0.18, e - 0.12);
  col += sun * (exp(-dot(sp, sp) * 60.0) * 0.9 + exp(-dot(sp, sp) * 8.0) * 0.25);
  // 별 (위쪽)
  vec2 st = floor(dir * 46.0);
  float h = fract(sin(dot(st, vec2(12.9898, 78.233))) * 43758.5453);
  col += vec3(1.0, 0.89, 0.65) * step(0.985, h) * smoothstep(0.62, 0.9, e) * 0.8;
  // 먼 건물 (5m 뒤)
  vec2 hf = vP.xy + dir * 5.0;
  vec2 uf = vec2(hf.x / 9.0 + 0.5 + off, (hf.y + 2.1) / 2.4);
  if (uf.y > 0.0 && uf.y < 1.0) { vec4 t = texture2D(farT, uf); col = mix(col, t.rgb, t.a); }
  // 가까운 아파트 (2m 뒤)
  vec2 hn = vP.xy + dir * 2.0;
  vec2 un = vec2(hn.x / 5.2 + 0.5 + off * 1.7, (hn.y + 1.75) / 1.55);
  if (un.y > 0.0 && un.y < 1.0) { vec4 t = texture2D(nearT, un); col = mix(col, t.rgb * (1.0 + 0.5 * step(0.8, t.r)), t.a); }
  else if (un.y <= 0.0) col = gnd * 0.5;   // 나무 줄 아래 = 땅 (낮은 창·큰 유리에서 보여요)
  // 유리에 비친 빛줄 (대각선 두 줄 · 보는 자리와 상관없이 유리에 붙어 있어요)
  float gl = smoothstep(0.04, 0.0, abs(vP.x * 0.9 + vP.y + 0.06)) * 0.09 + smoothstep(0.014, 0.0, abs(vP.x * 0.9 + vP.y - 0.13)) * 0.07;
  col += vec3(1.0, 0.96, 0.9) * gl;
  gl_FragColor = vec4(col * bright, 1.0);
}`;

// 창밖 재료 (방마다 하나 — 보는 위치가 방마다 달라요). seed로 건물 배치를 조금씩 바꿔요
// kind: 'sunset'(기본 · 노을 · 릴스와 같은 그림) · 'night' 밤하늘 · 'snow' 눈 오는 날 · 'blossom' 벚꽃 · 'aurora' 오로라 (집 꾸미기 v2)
export function windowView(seed = 1, kind = 'sunset'){
  if (kind && kind !== 'sunset' && VIEW2[kind]) return windowView2(seed, kind);
  if (!layers) layers = { far: skyline('far', 7), near: skyline('near', 11) };
  const lin = hex => new THREE.Color(hex);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      camL: { value: new THREE.Vector3(0, 0, 3) }, farT: { value: layers.far }, nearT: { value: layers.near },
      off: { value: (seed % 1000) / 1000 }, bright: { value: 1 },
      s0: { value: lin(SKY[0][1]) }, s1: { value: lin(SKY[1][1]) }, s2: { value: lin(SKY[2][1]) }, s3: { value: lin(SKY[3][1]) }, s4: { value: lin(SKY[4][1]) },
      sun: { value: lin(C.pale) }, gnd: { value: lin(C.dg) }
    },
    vertexShader: VS, fragmentShader: FS
  });
  return m;
}

/* ---------- 🌙 새 창밖 (집 꾸미기 v2 · 코인으로 사요) — 노을(위)은 그대로 두고 따로 그려요 ----------
   눈·꽃잎은 유리 뒤 세 겹에서 떨어지고(시차), 오로라는 천천히 일렁여요 → 재료.uniforms.time 을 매 프레임 넣어 주세요 */
const FS2 = `uniform vec3 camL; uniform sampler2D farT; uniform sampler2D nearT; uniform float off; uniform float bright; uniform float mode; uniform float time;
uniform vec3 s0; uniform vec3 s1; uniform vec3 s2; uniform vec3 s3; uniform vec3 s4; uniform vec3 sun; uniform vec3 gnd; uniform vec3 acc1; uniform vec3 acc2;
varying vec3 vP;
vec3 sky(float e){
  vec3 c = mix(s4, s3, smoothstep(0.0, 0.22, e));
  c = mix(c, s2, smoothstep(0.2, 0.46, e));
  c = mix(c, s1, smoothstep(0.42, 0.72, e));
  return mix(c, s0, smoothstep(0.7, 1.0, e));
}
float hsh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// 떨어지는 알갱이 한 겹 (depth m 뒤 · 크기 · 속도)
float flakes(vec2 dir, float depth, float dens, float sz, float spd){
  vec2 q = (vP.xy + dir * depth) * dens;
  q.y += time * spd; q.x += sin(time * 0.6 + q.y * 0.7) * 0.35;
  vec2 c = floor(q), f = fract(q) - 0.5;
  float h = hsh(c + depth);
  vec2 o = vec2(hsh(c + 3.1) - 0.5, hsh(c + 7.7) - 0.5) * 0.6;
  return step(0.55, h) * smoothstep(sz, sz * 0.4, length(f - o));
}
void main(){
  vec3 d = normalize(vP - camL);
  float dz = min(d.z, -0.06);
  vec2 dir = d.xy / -dz;
  float e = clamp(0.42 + dir.y * 0.34, 0.0, 1.0);
  vec3 col = sky(e);
  vec2 st = floor(dir * 46.0);
  float h = hsh(st);
  if (mode < 1.5 || mode > 3.5) {
    // 밤하늘·오로라: 별 많이 + 달
    col += vec3(1.0, 0.89, 0.65) * step(0.972, h) * smoothstep(0.35, 0.85, e) * (0.6 + 0.4 * sin(time * 2.0 + h * 40.0));
    vec2 mp = vec2(dir.x * 0.34 + 0.2, e - 0.8);
    float md = length(mp * vec2(1.0, 1.2));
    col = mix(col, sun * 1.25, smoothstep(0.062, 0.05, md));
    col += sun * exp(-md * md * 70.0) * 0.22;
  }
  if (mode > 3.5) {
    // 오로라: 위쪽에 두 겹의 빛 띠
    float w = sin(dir.x * 2.6 + time * 0.22) * 0.06 + sin(dir.x * 5.3 - time * 0.31) * 0.03;
    float a1 = exp(-pow((e - 0.74 - w) * 8.0, 2.0)) * (0.65 + 0.35 * sin(dir.x * 9.0 + time * 0.8));
    float a2 = exp(-pow((e - 0.62 - w * 1.5) * 11.0, 2.0)) * (0.5 + 0.5 * sin(dir.x * 6.0 - time * 0.5));
    float rays = 0.7 + 0.3 * sin(dir.x * 40.0 + time * 0.4);
    col += acc1 * a1 * rays * 0.9 + acc2 * a2 * 0.55;
  }
  if (mode > 2.5 && mode < 3.5) {
    // 벚꽃 날: 노을 해
    vec2 sp = vec2(dir.x * 0.34 - 0.18, e - 0.12);
    col += sun * (exp(-dot(sp, sp) * 60.0) * 0.9 + exp(-dot(sp, sp) * 8.0) * 0.25);
  }
  // 먼 건물 (5m 뒤)
  vec2 hf = vP.xy + dir * 5.0;
  vec2 uf = vec2(hf.x / 9.0 + 0.5 + off, (hf.y + 2.1) / 2.4);
  if (uf.y > 0.0 && uf.y < 1.0) { vec4 t = texture2D(farT, uf); vec3 tc = t.rgb; if (mode > 1.5 && mode < 2.5) tc = mix(tc, s2, 0.35); col = mix(col, tc, t.a); }
  // 가까운 아파트 (2m 뒤)
  vec2 hn = vP.xy + dir * 2.0;
  vec2 un = vec2(hn.x / 5.2 + 0.5 + off * 1.7, (hn.y + 1.75) / 1.55);
  if (un.y > 0.0 && un.y < 1.0) {
    vec4 t = texture2D(nearT, un); vec3 tc = t.rgb * (1.0 + 0.5 * step(0.8, t.r));
    // 눈: 옥상·나무 위에 하얀 눈 · 벚꽃: 나무가 분홍
    bool tree = t.g > t.r * 1.2 && t.g > t.b && un.y < 0.2;
    if (mode > 1.5 && mode < 2.5 && tree) tc = mix(tc, acc1, 0.55);
    if (mode > 2.5 && mode < 3.5 && tree) tc = mix(acc1, acc2, hsh(floor(un * 90.0)) * 0.6);
    col = mix(col, tc, t.a);
  }
  else if (un.y <= 0.0) col = (mode > 1.5 && mode < 2.5) ? acc1 * 0.75 : gnd * 0.5;
  // 벚꽃 나무 줄 (1.2m 뒤 · 아래쪽)
  if (mode > 2.5 && mode < 3.5) {
    vec2 hb = vP.xy + dir * 1.2;
    float top = -0.5 + 0.08 * sin(hb.x * 7.0 + off * 20.0) + 0.05 * sin(hb.x * 13.0 + 1.3) + 0.04 * sin(hb.x * 23.0);
    if (hb.y < top) col = mix(acc1, acc2, 0.35 + 0.4 * hsh(floor(hb * 60.0)));
  }
  // 떨어지는 눈·꽃잎 (세 겹)
  if (mode > 1.5 && mode < 3.5) {
    float f = flakes(dir, 0.4, 7.0, 0.16, 1.1) + flakes(dir, 1.3, 11.0, 0.13, 0.8) * 0.8 + flakes(dir, 3.0, 16.0, 0.12, 0.6) * 0.6;
    vec3 fc = mode < 2.5 ? vec3(1.0, 0.98, 0.95) : mix(acc1, vec3(1.0, 0.92, 0.9), 0.35);
    col = mix(col, fc, clamp(f, 0.0, 1.0));
  }
  float gl = smoothstep(0.04, 0.0, abs(vP.x * 0.9 + vP.y + 0.06)) * 0.09 + smoothstep(0.014, 0.0, abs(vP.x * 0.9 + vP.y - 0.13)) * 0.07;
  col += vec3(1.0, 0.96, 0.9) * gl;
  gl_FragColor = vec4(col * bright, 1.0);
}`;
// 하늘 다섯 칸(위 → 아래) · 해·달 · 땅 · 강조색 두 개
const VIEW2 = {
  night: { mode: 1, sky: [C.navy, C.navy, C.indigo, C.indigo, C.plum], sun: C.pale, gnd: C.dg, acc1: C.pale, acc2: C.blue },
  snow: { mode: 2, sky: [C.indigo, C.plum, C.lilac, C.lilac, C.mold], sun: C.pale, gnd: C.dg, acc1: C.cream, acc2: C.mold },
  blossom: { mode: 3, sky: null, sun: C.pale, gnd: C.dg, acc1: C.peach, acc2: C.cream },
  aurora: { mode: 4, sky: [C.navy, C.navy, C.indigo, C.indigo, C.plum], sun: C.pale, gnd: C.dg, acc1: C.lg, acc2: C.blue, k1: 2.6 }
};
function windowView2(seed, kind){
  if (!layers) layers = { far: skyline('far', 7), near: skyline('near', 11) };
  const v = VIEW2[kind], lin = hex => new THREE.Color(hex), sky = v.sky || SKY.map(s => s[1]);
  return new THREE.ShaderMaterial({
    uniforms: {
      camL: { value: new THREE.Vector3(0, 0, 3) }, farT: { value: layers.far }, nearT: { value: layers.near },
      off: { value: (seed % 1000) / 1000 }, bright: { value: 1 }, mode: { value: v.mode }, time: { value: 0 },
      s0: { value: lin(sky[0]) }, s1: { value: lin(sky[1]) }, s2: { value: lin(sky[2]) }, s3: { value: lin(sky[3]) }, s4: { value: lin(sky[4]) },
      sun: { value: lin(v.sun) }, gnd: { value: lin(v.gnd) }, acc1: { value: lin(v.acc1).multiplyScalar(v.k1 || 1) }, acc2: { value: lin(v.acc2) }
    },
    vertexShader: VS, fragmentShader: FS2
  });
}
export const VIEW_KINDS = ['sunset', ...Object.keys(VIEW2)];
