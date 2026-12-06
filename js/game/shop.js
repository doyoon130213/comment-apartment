/* 🏪 랜선 편의점 실내 — 목표 시설 '편의점'이 문을 열면 들어갈 수 있어요 (게임 전용, 상표·로고 없는 일반 가게)
   단면 미니어처(뒷벽 + 왼벽 + 타일 바닥)를 방처럼 원근으로 봐요.
   누를 수 있는 것: 🧊 음료 냉장고(문이 열려요) · 🛎️ 계산대(점원이 인사해요) · 🍜 라면(물 붓고 3분… 대신 3초)
                    🍦 아이스크림 냉동고(뚜껑이 열려요) · 🎁 간식 뽑기(하루 한 번, 이 휴대폰에 기록) · 🐈 가게 고양이
   모양은 기본 도형(kit)으로 만들고, 움직이지 않는 건 재료별로 합쳐서 가볍게 그려요. */
import * as THREE from 'three';
import { C, kit, mergeStatic } from '../world/index.js';
import { upgrade, canvasTex, textPlate, contactShadow, makeDust, disposeSet, FONT } from './interior.js';
import { windowView } from './winview.js';
import { bakeCat } from './cats.js';
import { store } from './ui.js';
import { sfx } from './sfx.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const deg = Math.PI / 180, HP = Math.PI / 2, PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DRINKS = [C.orange, C.gold, C.lg, C.coral, C.blue, C.peach, C.plum, C.pale, C.green, C.cream];
const SNACKS = [C.orange, C.gold, C.coral, C.lg, C.plum, C.blue, C.peach, C.indigo];

export const SNACK_LIST = ['🍙 삼각김밥', '🍜 컵라면', '🌭 핫바', '🍫 초코바', '🥟 만두', '🍞 크림빵', '🥪 샌드위치', '🍮 푸딩', '🍬 젤리', '🥔 감자칩', '🍪 쿠키', '🍡 떡꼬치', '🥛 바나나 우유', '🍱 도시락', '🍢 어묵', '🧁 컵케이크'];
const DRINK_LIST = ['🥤 사이다', '🧃 복숭아 주스', '🥛 딸기 우유', '☕ 캔커피', '🍵 보리차', '🧋 밀크티', '💧 생수', '🍋 레모네이드'];
const ICE_LIST = ['🍦 소프트콘', '🍨 컵 아이스크림', '🍧 팥빙수', '🍡 찹쌀떡 아이스', '🍑 복숭아 하드', '🍫 초코 아이스바'];

/* ---------- 바닥 타일 ---------- */
function tileTex(){
  const t = canvasTex(256, 256, (x) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? C.cream : C.mold; x.fillRect(i * 64, j * 64, 64, 64); }
    x.strokeStyle = 'rgba(154,151,173,.55)'; x.lineWidth = 3;
    for (let k = 0; k <= 4; k++) { x.beginPath(); x.moveTo(k * 64, 0); x.lineTo(k * 64, 256); x.stroke(); x.beginPath(); x.moveTo(0, k * 64); x.lineTo(256, k * 64); x.stroke(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2.5);
  return t;
}
function poster(lines, bg, w = 256, h = 320){
  return canvasTex(w, h, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.strokeStyle = C.gold; x.lineWidth = 10; x.strokeRect(5, 5, w - 10, h - 10);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach(([t, size, col, y, wt]) => { x.fillStyle = col; x.font = (wt || 900) + ' ' + size + 'px ' + FONT; const mw = x.measureText(t).width; if (mw > w * .86) x.font = (wt || 900) + ' ' + Math.floor(size * w * .86 / mw) + 'px ' + FONT; x.fillText(t, w / 2, y); });
  });
}
const plane = (tex, w, h, basic) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: tex, roughness: .6 }));
  m.userData.ownMat = true; m.userData.ownGeo = true; if (basic) m.userData.keep = true;   // 빛나는 간판은 조명 영향 없이
  return m;
};

/* ---------- 김 (라면·호빵 찜기) — 위로 올라가며 사라져요 ---------- */
const STEAM_VS = `attribute float phase; uniform float time; uniform float scale; uniform float on; varying float vA;
void main(){
  float k = fract(time * 0.35 + phase);
  vec3 p = position + vec3(sin(time * 1.3 + phase * 9.0) * 0.04 * k, k * 0.55, cos(time + phase * 5.0) * 0.03 * k);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vA = sin(k * 3.14159) * on;
  gl_PointSize = (0.06 + 0.12 * k) * scale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const STEAM_FS = `varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c, c); if (d > 0.25) discard; gl_FragColor = vec4(vec3(0.945, 0.906, 0.847), (1.0 - d * 4.0) * vA * 0.32); }`;
function steam(x, y, z, n = 14, spread = .08){
  const pos = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = x + (Math.random() - .5) * spread; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z + (Math.random() - .5) * spread; ph[i] = i / n; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 }, scale: { value: 800 }, on: { value: 1 } }, vertexShader: STEAM_VS, fragmentShader: STEAM_FS, transparent: true, depthWrite: false });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.userData.keep = true; p.userData.ownMat = true; p.userData.ownGeo = true; p.userData.noPick = true;
  return p;
}

/* ---------- 작은 물건들 ---------- */
const bottle = (K, x, y, z, c, big) => { const h = big ? .3 : .21, r = big ? .055 : .042; K.c(c, r, h, x, y + h / 2, z, 0, 0, 0, 8); K.c(C.cream, r * .45, .035, x, y + h + .017, z, 0, 0, 0, 6); K.c(C.pale, r * 1.02, h * .3, x, y + h * .48, z, 0, 0, 0, 8); };
const can = (K, x, y, z, c) => { K.c(c, .038, .13, x, y + .065, z, 0, 0, 0, 8); K.c(C.gray, .034, .012, x, y + .136, z, 0, 0, 0, 8); };
const chips = (K, x, y, z, c, ry = 0) => { K.b(c, .19, .26, .07, x, y + .13, z, 0, ry, 0); K.b(C.pale, .11, .07, .074, x, y + .15, z, 0, ry, 0); K.b(c, .2, .03, .05, x, y + .265, z, 0, ry, 0); };
const snackBox = (K, x, y, z, c, ry = 0) => { K.b(c, .15, .2, .09, x, y + .1, z, 0, ry, 0); K.b(C.cream, .1, .05, .092, x, y + .13, z, 0, ry, 0); };
const cup = (K, x, y, z, c) => { K.ct(c, .07, .055, .1, x, y + .05, z, 0, 0, 0, 10); K.c(C.cream, .072, .008, x, y + .104, z, 0, 0, 0, 10); };

/* =====================================================================
   편의점 무대 — opt: { name: '랜선 편의점', town: '랜선아파트' }
   ===================================================================== */
export function buildShopSet(opt = {}){
  const name = opt.name || '편의점';
  const root = new THREE.Group();
  const S = new THREE.Group(); root.add(S);   // 움직이지 않는 것 (나중에 합쳐요)
  const K = kit(S);

  // 바닥 · 벽
  K.b(C.mold, 6.16, .34, 5.16, -.08, -.17, -.08); K.b(C.gray, 6.16, .06, 5.16, -.08, -.37, -.08);
  const tiles = plane(tileTex(), 6, 5); tiles.rotation.x = -HP; tiles.position.set(0, .002, 0);
  tiles.material.roughness = .32; tiles.receiveShadow = true; root.add(tiles);
  K.b(C.cream, 6.16, 2.9, .16, -.08, 1.45, -2.58); K.b(C.cream, .16, 2.9, 5, -3.08, 1.45, 0);
  K.b(C.mold, 6.16, .04, .2, -.08, 2.92, -2.58); K.b(C.mold, .2, .04, 5, -3.08, 2.92, 0);
  K.b(C.orange, 6.0, .14, .02, 0, 2.12, -2.49); K.b(C.gold, 6.0, .04, .02, 0, 2.02, -2.49);
  K.b(C.orange, .02, .14, 5, -2.99, 2.12, 0); K.b(C.gold, .02, .04, 5, -2.99, 2.02, 0);
  K.b(C.dark, 6, .1, .03, 0, .05, -2.485); K.b(C.dark, .03, .1, 5, -2.985, .05, 0);
  // 천장 조명 (빛나는 막대)
  [-1.45, 0, 1.45].forEach(z => { K.b(C.mold, 2.6, .05, .2, -.55, 2.74, z); K.b('*' + C.pale, 2.4, .035, .13, -.55, 2.705, z); });

  /* 🧊 음료 냉장고 4칸 (뒷벽) */
  const fridges = [];
  [-2.45, -1.5, -.55, .4].forEach((x, i) => {
    const F = new THREE.Group(); root.add(F);
    const FS = new THREE.Group(); F.add(FS); const Kf = kit(FS);
    Kf.b(C.indigo, .05, 2.12, .62, x - .44, 1.06, -2.19); Kf.b(C.indigo, .05, 2.12, .62, x + .44, 1.06, -2.19);
    Kf.b(C.indigo, .93, .28, .62, x, 1.98, -2.19); Kf.b(C.dark, .93, .16, .62, x, .08, -2.19);
    Kf.b('*' + C.blue, .83, 1.66, .02, x, 1.0, -2.48);
    Kf.b('*' + C.pale, .8, .025, .03, x, 1.82, -1.92);
    [.3, .7, 1.1, 1.5].forEach((y, s) => {
      Kf.b(C.gray, .83, .02, .52, x, y, -2.2); Kf.b(C.gold, .83, .035, .012, x, y - .005, -1.94);
      for (let k = 0; k < 6; k++) {
        const xx = x - .34 + k * .136, c = DRINKS[(i * 7 + s * 3 + k) % DRINKS.length];
        if (s === 0) bottle(Kf, xx, y + .01, -2.06, c, true);
        else if (s === 2) bottle(Kf, xx, y + .01, -2.06, c, false);
        else can(Kf, xx, y + .01, -2.06, c);
        if (k < 5) can(Kf, xx + .068, y + .01, -2.3, DRINKS[(i + s + k * 3) % DRINKS.length]);
      }
    });
    mergeStatic(FS);
    // 유리문 (왼쪽 경첩)
    const D = new THREE.Group(); D.position.set(x - .44, 0, -1.875); F.add(D); const Kd = kit(D);
    Kd.b(C.dark, .04, 1.86, .04, .02, 1.07, 0); Kd.b(C.dark, .04, 1.86, .04, .86, 1.07, 0);
    Kd.b(C.dark, .88, .04, .04, .44, 2.0, 0); Kd.b(C.dark, .88, .04, .04, .44, .14, 0);
    Kd.b('~' + C.blue, .82, 1.82, .012, .44, 1.07, 0);
    Kd.b(C.gray, .03, .55, .05, .78, 1.1, .04);
    D.userData.a = 0; D.userData.to = 0; D.userData.until = 0; D.userData.nocast = true;   // 움직이는 문은 그림자 안 그려요 (그림자는 한 번만 구워요)
    fridges.push({ F, D, x });
  });
  const signP = plane(textPlate(name, { w: 900, h: 150, fg: '#ffffff', bg: C.orange, border: C.gold }), 2.6, .44, true);
  signP.position.set(-1.0, 2.45, -2.49); root.add(signP);
  ['음료', '우유 · 주스', '커피 · 차', '생수 · 탄산'].forEach((t, i) => {
    const p = plane(textPlate(t, { w: 320, h: 80, fg: C.pale, bg: C.navy, border: C.indigo, size: .5 }), .78, .195);
    p.position.set(-2.45 + i * .95, 1.985, -1.875); root.add(p);
  });

  /* 계산대 쪽 뒷선반: 커피머신 · 호빵 찜기 · 온장고 */
  K.b(C.cream, 1.95, .92, .5, 1.95, .46, -2.25); K.b(C.mold, 2.0, .05, .54, 1.95, .945, -2.23);
  K.b(C.brown, 1.95, .04, .3, 1.95, 1.9, -2.35); [1.2, 1.55, 1.95, 2.35, 2.7].forEach((x, k) => snackBox(K, x, 1.92, -2.35, SNACKS[(k * 3) % SNACKS.length]));
  const coffee = new THREE.Group(); root.add(coffee); { const Kc = kit(coffee);
    Kc.b(C.dark, .38, .52, .36, 1.3, 1.23, -2.3); Kc.b('*' + C.blue, .16, .08, .01, 1.3, 1.36, -2.115); Kc.b(C.gray, .22, .06, .22, 1.3, .995, -2.2);
    Kc.ct(C.cream, .045, .035, .09, 1.3, 1.07, -2.17, 0, 0, 0, 10); Kc.b(C.gray, .08, .04, .06, 1.3, 1.2, -2.13); }
  const steamer = new THREE.Group(); root.add(steamer); { const Ks = kit(steamer);
    Ks.b(C.gray, .54, .04, .4, 1.95, .99, -2.3); Ks.b(C.gray, .54, .04, .4, 1.95, 1.42, -2.3);
    [[-.25, -.18], [.25, -.18], [-.25, .18], [.25, .18]].forEach(([dx, dz]) => Ks.b(C.gray, .03, .42, .03, 1.95 + dx, 1.2, -2.3 + dz));
    Ks.b('*' + C.warm, .48, .015, .34, 1.95, 1.015, -2.3);
    [[-.14, -.08], [0, -.1], [.14, -.07], [-.07, .08], [.08, .09]].forEach(([dx, dz]) => Ks.s(C.cream, .07, 1.95 + dx, 1.06, -2.3 + dz, 1, .72, 1, 0, 0, 0, 1));
    Ks.s(C.cream, .07, 1.95, 1.18, -2.32, 1, .72, 1, 0, 0, 0, 1);
    Ks.b('~' + C.pale, .5, .4, .36, 1.95, 1.2, -2.3); }
  const warmer = new THREE.Group(); root.add(warmer); { const Kw = kit(warmer);
    Kw.b(C.orange, .46, .5, .4, 2.6, 1.22, -2.3); Kw.b('*' + C.gold, .38, .38, .01, 2.6, 1.22, -2.095);
    [-.1, 0, .1].forEach(dx => can(Kw, 2.6 + dx, 1.05, -2.11, [C.brown, C.coral, C.dark][((dx * 10) | 0) + 1] || C.brown)); }
  root.add(steam(1.95, 1.45, -2.3, 12, .3));

  /* 🛎️ 계산대 + 점원 + 가게 고양이 */
  const counter = new THREE.Group(); root.add(counter); { const Kc = kit(counter);
    Kc.b(C.orange, 1.8, .88, .55, 1.95, .46, -1.2); Kc.b(C.cream, 1.88, .05, .64, 1.95, .925, -1.2);
    Kc.b(C.gold, 1.8, .06, .012, 1.95, .62, -.92); Kc.b(C.dark, 1.78, .08, .5, 1.95, .04, -1.2);
    Kc.b(C.dark, .38, .14, .3, 2.45, 1.02, -1.25);
    const sc = Kc.sub(2.45, 1.2, -1.33, -.4); sc.b(C.dark, .32, .22, .03); sc.b('*' + C.blue, .27, .17, .01, 0, 0, .017);
    Kc.b(C.gray, .09, .05, .15, 2.12, .975, -1.02); Kc.b('*' + C.lg, .05, .01, .04, 2.12, 1.002, -1.05);
    [[1.2, C.coral], [1.32, C.gold], [1.44, C.lg]].forEach(([x, c], k) => { Kc.b(C.mold, .11, .12 + k * .03, .2, x, .99 + k * .015, -1.12); for (let j = 0; j < 3; j++) Kc.b(c, .03, .05, .03, x, 1.06 + k * .03, -1.18 + j * .06); }); }
  const bell = new THREE.Group(); counter.add(bell); { const Kb = kit(bell);
    Kb.c(C.dark, .07, .015, 1.62, .957, -1.0, 0, 0, 0, 14); Kb.s(C.gold, .06, 1.62, .965, -1.0, 1, .75, 1, 0, 0, 0, 1); Kb.s(C.gold, .014, 1.62, 1.015, -1.0); }
  const clerk = new THREE.Group(); clerk.position.set(2.0, 0, -1.78); root.add(clerk);
  const body = new THREE.Group(); clerk.add(body);
  const Kp = kit(body);
  Kp.b(C.dark, .1, .55, .12, -.07, .275, 0); Kp.b(C.dark, .1, .55, .12, .07, .275, 0);
  Kp.ct(C.cream, .16, .19, .52, 0, .8, 0, 0, 0, 0, 12);
  Kp.b(C.orange, .3, .44, .03, 0, .76, .175); Kp.b(C.gold, .08, .03, .035, .07, .9, .18); Kp.b(C.orange, .05, .2, .03, -.1, 1.0, .155); Kp.b(C.orange, .05, .2, .03, .1, 1.0, .155);
  Kp.c(C.cream, .045, .42, -.22, .83, 0, 0, 0, .14); Kp.s(C.peach, .05, -.25, .6, 0);
  Kp.s(C.peach, .16, 0, 1.25, 0);
  Kp.s(C.brown, .168, 0, 1.31, -.02, 1, .72, 1);
  Kp.c(C.orange, .172, .07, 0, 1.37, 0, 0, 0, 0, 14); Kp.b(C.orange, .2, .016, .13, 0, 1.345, .15);
  [-.055, .055].forEach(x => { Kp.s(C.dark, .02, x, 1.26, .145); Kp.s(C.coral, .026, x * 1.65, 1.2, .125, 1, .6, .4); });
  Kp.t(C.dark, .035, .007, 0, 1.19, .152, 0, 0, PI, PI);
  const arm = new THREE.Group(); arm.position.set(.22, 1.04, 0); body.add(arm); { const Ka = kit(arm); Ka.c(C.cream, .045, .42, 0, -.21, 0); Ka.s(C.peach, .05, 0, -.44, 0); }
  const cat = bakeCat(C.peach, C.cream, 'loaf'); cat.position.set(1.85, .95, -1.12); cat.rotation.y = .25; counter.add(cat);

  /* 🍜 라면 코너 (왼벽 앞쪽) */
  const ramen = new THREE.Group(); root.add(ramen); { const Kr = kit(ramen);
    Kr.b(C.cream, .5, .9, 1.4, -2.73, .45, 1.65); Kr.b(C.mold, .56, .05, 1.44, -2.72, .925, 1.65);
    Kr.b(C.gray, .32, .46, .3, -2.8, 1.18, 1.18); Kr.b(C.dark, .02, .2, .2, -2.635, 1.26, 1.18); Kr.b(C.dark, .07, .04, .05, -2.615, 1.08, 1.18);
    Kr.s('*' + C.orange, .016, -2.632, 1.34, 1.12); Kr.s('*' + C.lg, .016, -2.632, 1.34, 1.24);
    Kr.b(C.cream, .32, .26, .44, -2.8, 1.08, 2.02); Kr.b(C.dark, .012, .16, .27, -2.635, 1.08, 1.98); Kr.b(C.gray, .012, .05, .05, -2.635, 1.08, 2.18);
    [[0, 0], [-.07, .14], [-.07, -.14]].forEach(([dy, dz], k) => cup(Kr, -2.72, .95, 1.6 + dz, [C.coral, C.orange, C.gold][k]));
    [[.11, .07], [.11, -.07]].forEach(([dy, dz], k) => cup(Kr, -2.72, 1.055, 1.6 + dz, [C.plum, C.lg][k]));
    cup(Kr, -2.72, 1.16, 1.6, C.orange); }
  const ramenCup = new THREE.Group(); ramenCup.position.set(-2.62, .95, 1.36); root.add(ramenCup); cup(kit(ramenCup), 0, 0, 0, C.coral); ramenCup.visible = false;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .12, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75 }));
  water.position.set(-2.62, 1.0, 1.25); water.visible = false; water.userData.ownMat = true; water.userData.ownGeo = true; water.userData.noPick = true; root.add(water);
  const ramenSteam = steam(-2.62, 1.06, 1.36, 14, .08); ramenSteam.material.uniforms.on.value = 0; root.add(ramenSteam);
  const rp = plane(poster([['라면 코너', 60, '#ffffff', 92], ['뜨거운 물 조심', 30, C.pale, 176, 700], ['후루룩 🍜', 40, C.gold, 248]], C.coral), .6, .75);
  rp.position.set(-2.985, 1.75, 1.65); rp.rotation.y = HP; root.add(rp);

  /* 🥫 과자 선반 (왼벽) */
  { const Ks = kit(S);
    Ks.b(C.mold, .04, 1.9, 2.5, -2.96, .95, -.55); Ks.b(C.mold, .45, 1.9, .04, -2.76, .95, -1.8); Ks.b(C.mold, .45, 1.9, .04, -2.76, .95, .7);
    [.12, .52, .92, 1.32, 1.72].forEach((y, s) => {
      Ks.b(C.gray, .45, .03, 2.5, -2.76, y, -.55); Ks.b(C.gold, .012, .045, 2.5, -2.53, y + .005, -.55);
      if (s === 4) return;
      for (let k = 0; k < 10; k++) { const z = -1.65 + k * .24, c = SNACKS[(k * 5 + s * 3) % SNACKS.length]; if ((k + s) % 3 === 2) snackBox(Ks, -2.74, y + .015, z, c, HP); else chips(Ks, -2.74, y + .015, z, c, HP + (k % 2 ? .08 : -.08)); }
    }); }
  const p1 = plane(poster([['1+1', 120, '#ffffff', 130], ['행사 중', 44, C.gold, 236]], C.orange), .62, .78);
  p1.position.set(-2.985, 2.3, -1.25); p1.rotation.y = HP; root.add(p1);
  const p2 = plane(poster([['오늘의', 46, C.navy, 86], ['간식 뽑기', 58, C.navy, 160], ['하루 한 번 🎁', 34, C.plum, 246, 700]], C.gold), .62, .78);
  p2.position.set(-2.985, 2.3, .0); p2.rotation.y = HP; root.add(p2);

  /* 가운데 진열대 (양쪽) */
  { const Kg = kit(S);
    Kg.b(C.mold, 2.0, .12, .72, -.95, .06, -.3); Kg.b(C.mold, 2.0, 1.32, .04, -.95, .78, -.3); Kg.b(C.gold, 2.04, .05, .76, -.95, 1.44, -.3);
    [.44, .84, 1.24].forEach((y, s) => [-1, 1].forEach(side => {
      const z = -.3 + side * .19;
      Kg.b(C.gray, 2.0, .025, .32, -.95, y, z); Kg.b(C.gold, 2.0, .04, .012, -.95, y + .005, -.3 + side * .355);
      for (let k = 0; k < 8; k++) {
        const x = -1.82 + k * .25, c = SNACKS[(k * 3 + s * 5 + (side > 0 ? 1 : 0)) % SNACKS.length], ry = side > 0 ? 0 : PI;
        if (s === 0) { cup(Kg, x - .05, y + .012, z + side * .02, c); cup(Kg, x + .07, y + .012, z - side * .06, SNACKS[(k + 2) % SNACKS.length]); }
        else if (s === 1) chips(Kg, x, y + .012, z + side * .03, c, ry + (k % 2 ? .1 : -.1));
        else snackBox(Kg, x, y + .012, z + side * .03, c, ry);
      }
    }));
    Kg.b(C.cream, .34, 1.3, .72, .25, .65, -.3);
    for (let s = 0; s < 3; s++) for (let k = 0; k < 3; k++) can(Kg, .4, .14 + s * .42 + .01, -.52 + k * .22, DRINKS[(s * 3 + k) % DRINKS.length]);
    [.14, .56, .98].forEach(y => Kg.b(C.gray, .05, .02, .7, .42, y, -.3)); }
  const p3 = plane(poster([['오늘만', 50, C.navy, 70], ['과자', 90, C.orange, 170], ['골라 담기', 40, C.plum, 262, 700]], C.pale), .42, .52);
  p3.position.set(.25, 1.66, -.3); p3.rotation.y = HP / 2; root.add(p3);
  K.c(C.dark, .012, .3, .25, 1.45, -.3);

  /* 🍦 아이스크림 냉동고 (앞쪽 가운데) */
  const freezer = new THREE.Group(); root.add(freezer);
  const lid = new THREE.Group(); { const Kf = kit(freezer);
    Kf.b(C.cream, 1.3, .66, .78, -1.0, .33, 1.3); Kf.b(C.blue, 1.36, .06, .84, -1.0, .69, 1.3); Kf.b(C.dark, 1.2, .5, .02, -1.0, .38, 1.71);
    Kf.b('*' + C.blue, 1.18, .02, .68, -1.0, .45, 1.3);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) Kf.b(SNACKS[(i + j * 2) % SNACKS.length], .16, .07, .18, -1.48 + i * .19, .5, 1.08 + j * .22, 0, (i + j) % 2 ? .2 : -.15, 0);
    for (let i = 0; i < 5; i++) Kf.c(DRINKS[i * 2 % DRINKS.length], .05, .12, -1.4 + i * .2, .58, 1.52, 0, 0, 0, 10);
    freezer.add(lid); const Kl = kit(lid); Kl.b(C.gray, .64, .025, .76, -1.32, .735, 1.3); Kl.b('~' + C.blue, .6, .012, .72, -1.32, .742, 1.3); Kl.b(C.gray, .04, .03, .3, -1.05, .755, 1.3);
    Kf.b(C.gray, .64, .025, .76, -.68, .715, 1.3); Kf.b('~' + C.blue, .6, .012, .72, -.68, .722, 1.3); }
  const fl = plane(textPlate('아이스크림', { w: 420, h: 100, fg: C.navy, bg: C.pale, border: C.blue }), .7, .17);
  fl.position.set(-1.0, .5, 1.725); root.add(fl);

  /* 🎁 간식 뽑기 (앞쪽 오른쪽) */
  const gacha = new THREE.Group(); root.add(gacha);
  const knob = new THREE.Group(); knob.position.set(.62, .55, 1.82); gacha.add(knob);
  const capsule = new THREE.Group(); capsule.visible = false; root.add(capsule);
  { const Kg = kit(gacha);
    Kg.b(C.orange, .5, .78, .5, .62, .39, 1.55); Kg.b(C.gold, .54, .05, .54, .62, .8, 1.55); Kg.b(C.dark, .16, .12, .04, .62, .2, 1.8);
    Kg.s('~' + C.pale, .25, .62, 1.06, 1.55, 1, 1, 1, 0, 0, 0, 2);
    [[0, .93, 0], [-.1, .95, .06], [.1, .94, -.05], [-.05, .98, -.1], [.08, 1.0, .1], [0, 1.06, 0], [-.12, 1.04, -.02], [.12, 1.07, .03], [.02, 1.13, -.08], [-.06, 1.16, .07]].forEach(([dx, y, dz], k) => Kg.s([C.coral, C.gold, C.lg, C.blue, C.plum, C.pale][k % 6], .055, .62 + dx, y, 1.55 + dz, 1, 1, 1, 0, 0, 0, 1));
    Kg.c(C.orange, .13, .07, .62, 1.33, 1.55, 0, 0, 0, 14);
    const Kk = kit(knob); Kk.c(C.gold, .075, .045, 0, 0, 0, HP, 0, 0, 14); Kk.b(C.gold, .12, .03, .03, 0, 0, .03);
    const Kc = kit(capsule); Kc.s(C.coral, .06, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1); Kc.s(C.pale, .061, 0, .005, 0, 1, .5, 1, 0, 0, 0, 1);
    // 옆 기계 (꾸밈)
    Kg.b(C.plum, .46, .74, .46, 1.18, .37, 1.6); Kg.b(C.gold, .5, .05, .5, 1.18, .76, 1.6); Kg.s('~' + C.pale, .22, 1.18, 1.0, 1.6, 1, 1, 1, 0, 0, 0, 2);
    [[0, .9, 0], [.08, .93, .05], [-.08, .95, -.04], [0, 1.02, .07], [.05, 1.08, -.05]].forEach(([dx, y, dz], k) => Kg.s([C.gold, C.lg, C.coral, C.pale, C.blue][k], .05, 1.18 + dx, y, 1.6 + dz, 1, 1, 1, 0, 0, 0, 1));
    Kg.c(C.plum, .11, .06, 1.18, 1.25, 1.6, 0, 0, 0, 14); Kg.c(C.gold, .065, .04, 1.18, .52, 1.84, HP, 0, 0, 14); }
  const gl = plane(textPlate('간식 뽑기', { w: 400, h: 110, fg: '#ffffff', bg: C.plum, border: C.gold }), .44, .12);
  gl.position.set(.62, .68, 1.802); root.add(gl);

  /* 입구 발판 · 바닥 표지판 */
  K.b(C.indigo, 1.25, .014, .72, 2.0, .007, 1.95);
  const mat2 = plane(textPlate('어서 오세요', { w: 480, h: 120, fg: C.gold, bg: C.indigo, border: C.indigo }), 1.0, .25); mat2.rotation.x = -HP; mat2.position.set(2.0, .016, 1.95); root.add(mat2);
  { const A = kit(S); const a = A.sub(.45, 0, .6, 0, -.5);
    a.b(C.gold, .32, .62, .02, 0, .3, .09, -.28); a.b(C.gold, .32, .62, .02, 0, .3, -.09, .28); a.b(C.dark, .06, .2, .025, 0, .38, .1, -.28); a.b(C.dark, .06, .06, .025, 0, .22, .145, -.28); }

  mergeStatic(S);
  root.add(contactShadow(10, -.41));

  // 재료 바꾸기 + 그림자 (큰 판·바닥은 받기만)
  const bb = new THREE.Box3(), sz = new THREE.Vector3();
  const moving = o => { for (let q = o; q; q = q.parent) if (q === lid || q.userData.nocast) return true; return false; };
  upgrade(root, o => { bb.setFromObject(o).getSize(sz); return !(sz.x > 4.5 || sz.z > 4.5 || sz.y < .02) && !moving(o); });
  tiles.receiveShadow = true;

  /* 빛: 위에서 내려오는 가게 불빛(그림자) · 조명 막대 · 냉장고 빛 · 계산대 불빛 · 하늘빛 */
  const lights = new THREE.Group(); root.add(lights);
  const key = new THREE.DirectionalLight('#ffe3a6', 1.7); key.position.set(3, 7, 4.5); key.target.position.set(-.3, 0, -.4);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 3; key.shadow.bias = -.0006; key.shadow.normalBias = .02;
  Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 4.2, bottom: -4.2, near: 1, far: 18 }); key.shadow.camera.updateProjectionMatrix();
  lights.add(key, key.target);
  [-1.45, 0, 1.45].forEach(z => { const p = new THREE.PointLight('#ffe3a6', 2.6, 6, 2); p.position.set(-.55, 2.45, z); lights.add(p); });
  const cold = new THREE.PointLight('#a9c4ff', 2.4, 4.5, 2); cold.position.set(-1.0, 1.3, -1.55); lights.add(cold);
  const warm = new THREE.PointLight('#ffcf7a', 2.2, 4, 2); warm.position.set(1.95, 1.9, -1.4); lights.add(warm);
  lights.add(new THREE.HemisphereLight('#f1e7d8', '#6e4f43', .85));

  /* ---------- 가게 안에 들어왔을 때만: 앞 유리창(밖은 노을 단지) · 유리문 · 오른벽 · 천장 ---------- */
  const encl = new THREE.Group(); encl.visible = false; root.add(encl);
  const wallsG = new THREE.Group(), ceilG = new THREE.Group(); encl.add(wallsG, ceilG);   // 벽은 바닥에서 올라오고 천장은 위에서 내려와요
  const E = kit(wallsG), EC = kit(ceilG);
  EC.b(C.cream, 6.24, .08, 5.32, -.04, 3.02, 0);                                         // 천장
  [-1.45, 0, 1.45].forEach(z => [-1.6, .5].forEach(x => EC.b(C.gray, .02, .22, .02, x, 2.87, z)));   // 조명 걸이
  // 앞벽 (z = 2.5): 아래 턱 · 위 띠 · 창틀 · 유리문
  E.b(C.mold, 4.48, .45, .16, -.84, .225, 2.58); E.b(C.mold, .48, .45, .16, 2.84, .225, 2.58);
  E.b(C.cream, 6.32, .7, .16, 0, 2.65, 2.58);
  E.b(C.orange, 6.0, .14, .02, 0, 2.45, 2.49); E.b(C.gold, 6.0, .04, .02, 0, 2.35, 2.49);
  E.b(C.dark, 6.0, .1, .03, 0, .05, 2.485);
  [-3.0, -1.53, -.06, 1.42, 2.58, 3.0].forEach(x => E.b(C.dark, .06, 1.9, .08, x, 1.37, 2.53));
  E.b(C.dark, 4.48, .06, .08, -.79, .45, 2.53); E.b(C.dark, 6.0, .06, .08, 0, 2.3, 2.53); E.b(C.dark, .42, .06, .08, 2.79, .45, 2.53);
  const views = [];
  const glass = (w, h, x, y, z, ry, seed) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), windowView(seed));
    m.position.set(x, y, z); m.rotation.y = ry; m.userData.keep = true; m.userData.ownMat = true; m.userData.ownGeo = true;
    wallsG.add(m); views.push(m); return m;
  };
  glass(4.42, 1.82, -.79, 1.375, 2.6, PI, 4242);
  glass(.4, 1.82, 2.79, 1.375, 2.6, PI, 4243);
  // 유리문 (오른쪽 앞, 발판 앞)
  glass(1.1, 2.2, 2.0, 1.15, 2.6, PI, 4244);
  E.b(C.dark, .05, 2.25, .06, 1.47, 1.12, 2.52); E.b(C.dark, .05, 2.25, .06, 2.53, 1.12, 2.52); E.b(C.dark, 1.1, .05, .06, 2.0, 2.25, 2.52);
  E.b(C.gray, .7, .045, .05, 2.0, 1.05, 2.47); E.b(C.gray, .03, .03, .06, 1.7, 1.05, 2.5); E.b(C.gray, .03, .03, .06, 2.3, 1.05, 2.5);
  { const sp = plane(textPlate('미세요', { w: 260, h: 90, fg: C.navy, bg: C.pale, border: C.gold, size: .55 }), .26, .09); sp.position.set(2.0, 1.32, 2.49); sp.rotation.y = PI; wallsG.add(sp); }
  { const sp = plane(textPlate('24시간 영업', { w: 420, h: 110, fg: C.gold, bg: C.navy, border: C.gold }), .62, .16, true); sp.position.set(-2.2, 2.62, 2.49); sp.rotation.y = PI; wallsG.add(sp); }
  // 오른벽 (x = 3.0)
  E.b(C.cream, .16, 3.0, 5.32, 3.08, 1.5, 0);
  E.b(C.orange, .02, .14, 5.0, 2.99, 2.12, 0); E.b(C.gold, .02, .04, 5.0, 2.99, 2.02, 0); E.b(C.dark, .03, .1, 5.0, 2.985, .05, 0);
  [['주민 여러분 환영해요', 1.45, .55, C.plum], ['따뜻한 호빵 있어요', 1.4, 1.55, C.orange]].forEach(([t, y, z, bg]) => {
    const sp = plane(textPlate(t, { w: 520, h: 170, fg: '#ffffff', bg, border: C.gold }), .78, .26); sp.position.set(2.985, y, z); sp.rotation.y = -HP; wallsG.add(sp);
  });
  upgrade(encl, () => false);

  const dust = makeDust(Array.from({ length: 40 }, () => V(-2.6 + Math.random() * 5.2, .4 + Math.random() * 2.2, -2.1 + Math.random() * 4)), { color: C.pale, size: .022, alpha: .55 });
  dust.userData.noPick = true; root.add(dust);
  const steams = root.children.filter(o => o.isPoints && o.material.uniforms && o.material.uniforms.on);

  /* ---------- 누를 수 있는 것 ---------- */
  const say = (Sg, at, html, ms) => Sg.say(at, html, ms);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const fx = { wave: -9, cup: -9, lidTo: 0, lid: 0, lidUntil: 0, knob: -9, cap: -9 };
  const lines = ['딩동~ <b>어서 오세요!</b>', '봉투 필요하세요? 🛍️', '오늘 노을 진짜 예쁘죠? 🌇', (opt.town || '랜선아파트') + ' 주민이시죠? 😊', '포인트는 마음으로 적립해 드려요 💛'];
  let li = 0;
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const hotspots = [];
  fridges.forEach((f, i) => hotspots.push({ id: 'fridge' + i, emoji: '🧊', name: '음료', label: i === 1 || i === 3, obj: f.F, at: V(f.x, 2.25, -1.85), pad: .05,
    tap(Sg, now){ f.D.userData.to = -72 * deg; f.D.userData.until = now + 3.2; sfx.play('pop'); say(Sg, V(f.x, 1.7, -1.6), '🧊 꺼냈어요 · <b>' + pick(DRINK_LIST) + '</b>'); } }));
  const bellTap = { id: 'counter', emoji: '🛎️', name: '계산대', obj: counter, at: V(1.62, 1.25, -1.0), pad: .05,
    tap(Sg, now){ fx.wave = now; sfx.play('ding'); say(Sg, V(2.0, 1.75, -1.7), lines[li++ % lines.length], 2600); } };
  hotspots.push(bellTap);
  hotspots.push({ id: 'clerk', emoji: '🙋', name: '점원', label: false, obj: clerk, at: V(2.0, 1.6, -1.78), tap: bellTap.tap });
  hotspots.push({ id: 'cat', emoji: '🐈', name: '가게 고양이', obj: cat, at: V(1.85, 1.3, -1.1), pad: .1,
    tap(Sg, now){ fx.cat = now; sfx.play('meow'); say(Sg, V(1.85, 1.25, -1.1), pick(['냐옹~ 🐈', '골골골… 😺', '(꾸벅꾸벅) 💤'])); } });
  hotspots.push({ id: 'ramen', emoji: '🍜', name: '라면', obj: ramen, at: V(-2.72, 1.55, 1.6), pad: .05,
    tap(Sg, now){ if (now - fx.cup < 4.5) return; fx.cup = now; fx.cupSaid = 0; sfx.play('pop'); say(Sg, V(-2.62, 1.45, 1.36), '🍜 물 붓는 중…', 1200); } });
  hotspots.push({ id: 'freezer', emoji: '🍦', name: '아이스크림', obj: freezer, at: V(-1.0, 1.05, 1.3), pad: .05,
    tap(Sg, now){ fx.lidTo = 1; fx.lidUntil = now + 3; sfx.play('pop'); say(Sg, V(-1.0, .95, 1.3), '🍦 하나 골랐어요 · <b>' + pick(ICE_LIST) + '</b>'); } });
  hotspots.push({ id: 'gacha', emoji: '🎁', name: '간식 뽑기', obj: gacha, at: V(.62, 1.5, 1.55), pad: .05,
    tap(Sg, now){
      if (now - fx.knob < 1.6) return;
      const rec = store.get('snack', null), d = today();
      if (rec && rec.d === d && SNACK_LIST[rec.i]) { sfx.play('tick'); say(Sg, V(.62, 1.4, 1.55), '오늘은 벌써 뽑았어요 · <b>' + SNACK_LIST[rec.i] + '</b><br><small>내일 또 와요!</small>', 2800); return; }
      const i = Math.floor(Math.random() * SNACK_LIST.length);
      store.set('snack', { d, i });
      fx.knob = now; fx.cap = now + .7; fx.snack = SNACK_LIST[i]; fx.capSaid = 0; sfx.play('pop');
    } });
  hotspots.push({ id: 'coffee', emoji: '☕', name: '커피', label: false, obj: coffee, tap(Sg){ sfx.play('pop'); say(Sg, V(1.3, 1.6, -2.2), '☕ 따뜻한 커피 한 잔 · <b>오늘도 힘내요</b>'); } });
  hotspots.push({ id: 'steamer', emoji: '♨️', name: '호빵', label: false, obj: steamer, tap(Sg){ sfx.play('pop'); say(Sg, V(1.95, 1.6, -2.2), '♨️ <b>호빵</b> 따끈따끈해요'); } });
  hotspots.forEach(h => { if (!h.at) h.at = new THREE.Box3().setFromObject(h.obj).getCenter(new THREE.Vector3()); });

  const box = new THREE.Box3(V(-3.16, -.4, -2.66), V(3.0, 2.95, 2.5));
  let enclK = 0;
  const ease = x => x * x * (3 - 2 * x);
  function place(k){ const e = ease(k); encl.visible = k > 0; wallsG.position.y = -3.1 * (1 - e); ceilG.position.y = 1.6 * (1 - e); }
  const set = {
    id: 'shop', group: root, box, target: V(-.1, .9, -.2), names: 'look', autoLook: true, introDur: 1.9,
    look: { pos: V(2.1, 1.62, 1.35), yaw: -161 * deg, pitch: -8 * deg, fov: 74 },
    lookFrom: { pos: V(2.02, 1.82, 2.4), yaw: -177 * deg, pitch: -11 * deg, fov: 62 },   // 문턱에서 한 발 들어서요
    onShow(st){ if (st === 'toLook') { enclK = 1; place(1); } },
    az: Math.PI / 4, el: 34 * deg, fov: 30, azRange: 40 * deg, elMin: 12 * deg, elMax: 62 * deg, zoomIn: .42, zoomOut: 1.25, zoom: 1, introAz: -28 * deg,
    bloom: { strength: .45, radius: .55, threshold: .92 },
    hotspots,
    tick(now, dt, cam, Sg){
      // 가게 안으로 들어오면 벽이 올라오고 천장이 내려와요 (한눈에 보기로 나가면 반대로)
      const p = cam.position, inS = p.x > -3 && p.x < 3 && p.z > -2.5 && p.z < 2.5 && p.y > 0 && p.y < 2.98;
      const want = inS && (Sg.state === 'look' || Sg.state === 'toLook'), k0 = enclK;
      enclK = want ? Math.min(1, enclK + dt / .6) : Math.max(0, enclK - dt / .4);
      if (enclK !== k0 || encl.visible !== enclK > 0) place(enclK);
      const sc = cam.projectionMatrix.elements[5] * Sg.bufH() * .5;
      dust.material.uniforms.time.value = now; dust.material.uniforms.scale.value = sc;
      steams.forEach(p => { p.material.uniforms.time.value = now; p.material.uniforms.scale.value = sc; });
      if (encl.visible) views.forEach(m => m.material.uniforms.camL.value.copy(m.worldToLocal(cam.position.clone())));
      // 냉장고 문
      fridges.forEach(f => { const u = f.D.userData; if (u.to && now > u.until) u.to = 0; u.a = lerp(u.a, u.to, 1 - Math.exp(-dt * 7)); f.D.rotation.y = u.a; });
      // 냉동고 뚜껑 (옆으로 밀려요)
      if (fx.lidTo && now > fx.lidUntil) fx.lidTo = 0;
      fx.lid = lerp(fx.lid, fx.lidTo, 1 - Math.exp(-dt * 7)); lid.position.x = .6 * fx.lid;
      // 점원: 숨 쉬듯 살짝 · 인사할 때 손 흔들기
      body.position.y = .008 * Math.sin(now * 2.2);
      const w = now - fx.wave;
      if (w >= 0 && w < 1.6) { const up = Math.min(1, w / .25) * Math.min(1, (1.6 - w) / .3); arm.rotation.z = up * (2.5 + .35 * Math.sin(w * 16)); body.rotation.y = .12 * up; }
      else { arm.rotation.z = 0; body.rotation.y = .06 * Math.sin(now * .7); }
      // 고양이 숨쉬기
      cat.scale.set(1, 1 + .035 * Math.sin(now * 2.6), 1);
      // 라면: 물 붓기(1.2초) → 3 · 2 · 1 → 다 익었어요
      const c = now - fx.cup;
      ramenCup.visible = c >= 0 && c < 7.5; water.visible = c >= 0 && c < 1.2;
      if (water.visible) water.scale.y = 1 + .15 * Math.sin(now * 30);
      ramenSteam.material.uniforms.on.value = c >= .4 && c < 7.5 ? Math.min(1, (c - .4) * 2) * Math.min(1, (7.5 - c) / .8) : 0;
      ramenSteam.material.uniforms.time.value = now;
      if (c >= 1.3 && c < 6) { const n = 3 - Math.floor((c - 1.3) / 1.1); const key2 = n > 0 ? n : 0; if (fx.cupSaid !== key2 + 1) { fx.cupSaid = key2 + 1; if (n > 0) { sfx.play('tick'); say(Sg, V(-2.62, 1.45, 1.36), '🍜 <b>' + n + '</b>…', 1000); } else { sfx.play('ding'); say(Sg, V(-2.62, 1.45, 1.36), '🍜 <b>다 익었어요!</b> 후루룩', 2200); } } }
      // 간식 뽑기: 손잡이 돌리기 → 캡슐이 굴러 나와요 → 오늘의 간식
      const kk = now - fx.knob;
      knob.rotation.z = kk >= 0 && kk < .7 ? -kk / .7 * Math.PI * 2 : 0;
      const ck = now - fx.cap;
      capsule.visible = ck >= 0 && ck < 4.5;
      if (capsule.visible) {
        const t = Math.min(ck, 1.1), y = t < .35 ? .2 - 9.8 * t * t / 2 * .55 : .06 + Math.abs(Math.sin((t - .35) * 9)) * .1 * Math.exp(-(t - .35) * 4);
        capsule.position.set(.62, Math.max(.06, y), 1.84 + Math.min(.5, t * .55)); capsule.rotation.x = -t * 6;
        if (ck > .9 && !fx.capSaid) { fx.capSaid = 1; sfx.play('clear'); say(Sg, V(.62, 1.0, 2.1), '🎁 오늘의 간식 · <b>' + fx.snack + '</b><br><small>내일 또 뽑을 수 있어요</small>', 3200); }
      }
      return true;
    },
    warm(){ place(1); },   // 불러오기 화면에서 유리창·벽까지 미리 그려 봐요
    dispose(){ disposeSet(root); }
  };
  return set;
}
