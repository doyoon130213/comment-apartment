/* 🛋️ 랜선아파트 릴스 — 3D 소품과 단면 미니어처 방
   모든 모양은 기본 도형(상자·원기둥·원뿔·구·도넛)으로만 만들어요. 색은 정해진 팔레트만 써요.
   크기 단위: 1 = 약 1m (방 바닥 4 × 4, 벽 높이 2.6, 책상 높이 0.76) */
import * as THREE from 'three';

// 팔레트 (CLAUDE.md 2단계 그림체)
export const C = {
  cream: '#f1e7d8', mold: '#e0d2bf', gray: '#a69d97', green: '#5b8f74', brown: '#6e4f43', lilac: '#9a97ad',
  dg: '#2f7a57', lg: '#3f8f63', dark: '#2b2d55', navy: '#141a40', indigo: '#2c2b66', plum: '#6b4580',
  coral: '#e07f63', peach: '#f4ae6e', orange: '#ff7a45', gold: '#ffc061', pale: '#ffe3a6', blue: '#a9c4ff',
  warm: '#ffcf7a', warm2: '#ffd98f'
};

/* ---------- 재료: '*색' = 스스로 빛남(블룸), '~색' = 반투명 유리 ---------- */
const mats = new Map();
// 1.0(=ff)인 채널만 키워요 → 화면 색은 팔레트 그대로, 블룸 문턱만 넘어요
export function boost(col, k = 2.6){ ['r', 'g', 'b'].forEach(ch => { if (col[ch] > 0.97) col[ch] *= k; }); return col; }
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

const PI = Math.PI, HP = PI / 2;

/* =====================================================================
   소품 47가지. 각 함수는 (K, v) → 놓을 자리('desk' 책상 위 / 'floor' 바닥)
   v = 이모지별 변형 (공 종류·음료 종류 등)
   ===================================================================== */
const PROPS = {
  laptop(K){
    K.b(C.lilac, .46, .025, .32, 0, .013, .02);
    const s = K.sub(0, .025, -.14, -.32);
    s.b(C.dark, .46, .31, .02, 0, .155, 0); s.b('*' + C.blue, .41, .25, .004, 0, .16, .012);
    K.c(C.orange, .045, .1, .33, .05, .08);
    return 'desk';
  },
  office(K){
    K.b(C.gray, .2, .02, .14, 0, .01, -.1); K.c(C.gray, .025, .18, 0, .1, -.1);
    K.b(C.dark, .64, .4, .04, 0, .38, -.1); K.b('*' + C.blue, .58, .34, .004, 0, .38, -.078);
    K.b(C.mold, .44, .02, .14, 0, .01, .13);
    [[C.orange, .44], [C.gold, .52], [C.green, .6]].forEach(([c, x]) => K.b(c, .07, .3, .24, x, .15, -.05));
    K.b(C.cream, .22, .03, .3, -.45, .015, .05, 0, .25);
    return 'desk';
  },
  guitar(K){
    K.b(C.dark, .34, .05, .24, 0, .025, 0);
    const s = K.sub(0, 0, 0, -.08);
    s.c(C.coral, .26, .1, 0, .34, 0, HP, 0, 0, 14); s.c(C.coral, .2, .1, 0, .63, 0, HP, 0, 0, 14); s.c(C.coral, .16, .1, 0, .48, 0, HP, 0, 0, 12);
    s.c(C.dark, .07, .012, 0, .5, .052, HP); s.b(C.brown, .14, .03, .02, 0, .3, .055);
    s.b(C.brown, .07, .64, .04, 0, 1.0, 0); s.b(C.brown, .1, .17, .05, 0, 1.39, 0);
    s.b(C.pale, .03, .95, .004, 0, .85, .058);
    return 'floor';
  },
  easel(K){
    K.b(C.brown, .05, 1.5, .05, -.3, .72, 0, 0, 0, .18); K.b(C.brown, .05, 1.5, .05, .3, .72, 0, 0, 0, -.18);
    K.b(C.brown, .05, 1.4, .05, 0, .66, -.3, .36);
    K.b(C.brown, .74, .05, .12, 0, .6, .05);
    const s = K.sub(0, .92, .07, -.08);
    s.b(C.cream, .68, .56, .03, 0, 0, 0); s.b(C.orange, .22, .16, .005, -.13, .08, .017); s.b(C.green, .32, .1, .005, .1, -.12, .017);
    s.s(C.gold, .08, .17, .12, .02, 1, 1, .2); s.b(C.plum, .1, .26, .005, .22, -.05, .017);
    K.c(C.mold, .19, .02, .55, .01, .35); [C.orange, C.gold, C.plum, C.green].forEach((c, i) => K.s(c, .035, .48 + i * .05, .03, .3 + (i % 2) * .08));
    return 'floor';
  },
  tent(K){
    K.c(C.orange, .62, 1.15, 0, .31, 0, -HP, 0, 0, 3);
    K.c(C.dark, .3, .03, 0, .15, .575, -HP, 0, 0, 3);
    K.b(C.coral, .04, .04, 1.2, 0, .62, 0);
    K.c(C.dark, .045, .1, .7, .05, .45); K.s('*' + C.gold, .055, .7, .15, .45);
    K.b(C.green, .5, .04, .8, -.75, .02, .2); K.c(C.green, .09, .5, -.75, .09, -.2, 0, 0, HP);
    return 'floor';
  },
  plant(K, v){
    K.ct(C.coral, .2, .15, .32, 0, .16, 0); K.c(C.brown, .19, .02, 0, .325, 0);
    if (v === 'wheat') {
      for (let i = 0; i < 7; i++) { const a = i * 0.9; K.k(C.gold, .03, .5, Math.cos(a) * .08, .62, Math.sin(a) * .08, Math.sin(a) * .2, 0, Math.cos(a) * .2, 5); }
      return 'floor';
    }
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3, tilt = .5 + (i % 2) * .25;
      K.s(i % 2 ? C.dg : C.lg, .2, Math.cos(a) * .17, .58 + (i % 2) * .16, Math.sin(a) * .17, .55, .14, 1.1, 0, -a + HP, tilt);
    }
    K.s(C.lg, .14, 0, .86, 0, .7, 1.2, .7);
    return 'floor';
  },
  cat(K){
    K.c(C.plum, .32, .08, 0, .04, 0, 0, 0, 0, 12);
    K.s(C.peach, .2, 0, .28, 0, 1, 1.1, .9); K.s(C.peach, .145, 0, .55, .07);
    K.k(C.peach, .05, .1, -.075, .69, .07); K.k(C.peach, .05, .1, .075, .69, .07);
    K.s(C.dark, .02, -.05, .57, .2); K.s(C.dark, .02, .05, .57, .2); K.s(C.coral, .015, 0, .53, .21);
    K.t(C.peach, .16, .035, .12, .1, -.12, HP, 0, .4, PI * 1.1);
    return 'floor';
  },
  coffee(K, v){
    if (v === 'tea') {
      K.c(C.cream, .09, .12, 0, .06, 0, 0, 0, 0, 12); K.b(C.cream, .05, .025, .025, .11, .1, 0, 0, 0, .5); K.c(C.cream, .095, .02, 0, .13, 0);
      K.c(C.green, .04, .06, .2, .03, .06); K.c(C.cream, .045, .065, -.18, .033, .05);
      return 'desk';
    }
    K.b(C.dark, .28, .34, .26, 0, .17, -.04); K.b(C.gray, .3, .04, .28, 0, .36, -.04);
    K.c(C.gray, .04, .05, 0, .25, .1); K.s('*' + C.gold, .015, .09, .29, .093);
    K.c(C.cream, .045, .07, 0, .035, .1); K.c(C.brown, .04, .005, 0, .071, .1);
    K.c(C.orange, .042, .08, .25, .04, .08); K.c(v === 'bubble' ? C.peach : C.brown, .04, .005, .25, .081, .08);
    return 'desk';
  },
  books(K){
    const cs = [C.orange, C.plum, C.green, C.gold, C.coral, C.indigo];
    for (let i = 0; i < 6; i++) K.b(cs[i], .44 - (i % 3) * .03, .08, .3, 0, .04 + i * .08, 0, 0, (i % 2 ? .12 : -.08));
    for (let i = 0; i < 3; i++) K.b(cs[(i + 2) % 6], .34, .07, .26, .5, .035 + i * .07, .05, 0, .2 * i);
    const s = K.sub(0, .5, 0, 0, .2);
    s.b(C.cream, .17, .015, .24, -.085, 0, 0, 0, 0, .08); s.b(C.cream, .17, .015, .24, .085, 0, 0, 0, 0, -.08);
    return 'floor';
  },
  chalkboard(K){
    K.b(C.brown, .05, 1.45, .05, -.58, .72, -.05, 0, 0, .04); K.b(C.brown, .05, 1.45, .05, .58, .72, -.05, 0, 0, -.04);
    K.b(C.dg, 1.2, .8, .05, 0, 1.08, 0);
    K.b(C.brown, 1.3, .06, .08, 0, 1.5, 0); K.b(C.brown, 1.3, .06, .08, 0, .66, 0);
    K.b(C.brown, 1.2, .03, .12, 0, .64, .07); K.b(C.cream, .09, .02, .02, .3, .665, .08);
    K.b(C.cream, .36, .025, .004, -.28, 1.3, .028); K.b(C.cream, .24, .025, .004, -.34, 1.2, .028);
    K.b(C.cream, .13, .025, .004, .2, 1.12, .028); K.b(C.cream, .025, .13, .004, .2, 1.12, .028);
    K.b(C.cream, .12, .022, .004, .38, 1.14, .028); K.b(C.cream, .12, .022, .004, .38, 1.1, .028);
    K.s(C.pale, .06, -.3, .92, .03, 1, 1, .2);
    return 'floor';
  },
  dumbbell(K){
    K.b(C.dark, .05, .3, .3, -.42, .15, 0); K.b(C.dark, .05, .3, .3, .42, .15, 0); K.b(C.gray, .92, .05, .3, 0, .32, 0);
    [-.27, 0, .27].forEach((x, i) => {
      const r = .05 + i * .012;
      K.c(C.gray, .018, .24, x, .38, 0, HP, 0, 0, 6);
      K.c(C.dark, r, .05, x, .38, -.1, HP, 0, 0, 6); K.c(C.dark, r, .05, x, .38, .1, HP, 0, 0, 6);
    });
    K.s(C.orange, .14, .62, .13, .28, 1, .95, 1, 0, 0, 0, 1); K.t(C.orange, .08, .022, .62, .28, .28, 0, 0, 0, PI);
    return 'floor';
  },
  camera(K, v){
    for (let i = 0; i < 3; i++) { const a = i * 2.1; K.b(C.dark, .03, 1.08, .03, Math.sin(a) * .2, .52, Math.cos(a) * .2, Math.cos(a) * .2, 0, -Math.sin(a) * .2); }
    K.c(C.gray, .045, .07, 0, 1.06, 0);
    if (v === 'video') {
      K.b(C.dark, .2, .22, .4, 0, 1.2, 0); K.c(C.lilac, .07, .14, 0, 1.2, .25, HP); K.c('*' + C.blue, .05, .01, 0, 1.2, .325, HP);
      K.b(C.gray, .14, .1, .02, .14, 1.22, .05, 0, .4); K.c('*' + C.orange, .02, .02, -.06, 1.33, .12);
      return 'floor';
    }
    K.b(C.dark, .26, .17, .11, 0, 1.17, 0); K.c(C.lilac, .06, .13, 0, 1.17, .11, HP); K.c('*' + C.blue, .045, .01, 0, 1.17, .18, HP);
    K.b(C.dark, .09, .05, .07, -.05, 1.28, 0); K.b(C.orange, .05, .02, .03, .08, 1.265, 0);
    return 'floor';
  },
  game(K){
    K.b(C.brown, 1.0, .36, .36, 0, .18, -.05);
    K.b(C.dark, 1.0, .58, .05, 0, .7, -.1); K.b('*' + C.blue, .92, .5, .004, 0, .7, -.072);
    K.b(C.cream, .32, .07, .22, -.25, .395, 0); K.s('*' + C.blue, .012, -.15, .4, .11);
    const s = K.sub(.15, .04, .55, 0, -.3, 0, 1.4);
    s.b(C.dark, .26, .05, .12, 0, .025, 0); s.s(C.dark, .07, -.12, .025, .04, 1, .6, 1.3); s.s(C.dark, .07, .12, .025, .04, 1, .6, 1.3);
    s.b(C.gray, .05, .012, .015, -.08, .055, 0); s.b(C.gray, .015, .012, .05, -.08, .055, 0);
    s.s(C.orange, .013, .07, .055, -.01); s.s(C.gold, .013, .1, .055, .015); s.s(C.green, .013, .04, .055, .015); s.s(C.blue, .013, .07, .055, .04);
    K.s(C.plum, .32, -.5, .2, .65, 1, .65, 1);
    return 'floor';
  },
  bicycle(K, v){
    const s = K.sub(0, 0, 0, 0, 0, 0, 1);
    const fc = v === 'moto' ? C.dark : C.orange;
    s.t(C.dark, .3, .03, -.48, .31, 0); s.t(C.dark, .3, .03, .48, .31, 0);
    s.c(C.gray, .04, .06, -.48, .31, 0, HP); s.c(C.gray, .04, .06, .48, .31, 0, HP);
    s.b(fc, .58, .045, .045, 0, .56, 0, 0, 0, -.05); s.b(fc, .6, .045, .045, -.02, .43, 0, 0, 0, .55);
    s.b(fc, .5, .04, .04, -.26, .34, 0, 0, 0, -.25); s.b(fc, .04, .32, .04, -.2, .5, 0, 0, 0, .2);
    s.b(fc, .04, .42, .04, .4, .49, 0, 0, 0, .35); s.b(C.dark, .18, .045, .08, -.24, .68, 0);
    s.b(C.gray, .03, .03, .38, .33, .72, 0); s.b(C.dark, .04, .04, .08, .33, .72, .19); s.b(C.dark, .04, .04, .08, .33, .72, -.19);
    if (v === 'moto') { s.b(C.orange, .4, .18, .22, .02, .58, 0); s.s(C.gray, .09, -.05, .4, .12); }
    return 'floor';
  },
  fishing(K){
    K.b(C.brown, .03, 1.9, .03, -.15, .93, -.2, -.22, 0, .05);
    K.c(C.gray, .045, .04, -.13, .45, -.1, 0, 0, HP); K.b(C.cream, .005, .9, .005, .0, .95, .0, -.05, 0, -.1);
    K.ct(C.green, .19, .15, .28, .32, .14, .2, 0, 0, 0, 12); K.c(C.blue, .175, .01, .32, .26, .2);
    K.s(C.lilac, .09, .32, .31, .2, 1.7, .75, .6, 0, .4, .5); K.k(C.lilac, .06, .1, .42, .37, .25, 0, 0, -1.2, 4);
    K.b(C.gray, .3, .18, .2, -.5, .09, .25); K.b(C.green, .32, .04, .22, -.5, .2, .25);
    return 'floor';
  },
  medical(K, v){
    K.b(C.cream, .36, .22, .2, 0, .11, -.05); K.b(C.cream, .14, .04, .03, 0, .24, -.05);
    K.b(C.orange, .15, .045, .005, 0, .12, .052); K.b(C.orange, .045, .15, .005, 0, .12, .052);
    K.t(C.dark, .13, .013, .33, .012, .08, HP, 0, 0, PI * 1.6); K.c(C.gray, .04, .02, .33, .015, .23);
    K.c(C.coral, .035, .09, -.3, .045, .1); K.c(C.cream, .037, .02, -.3, .1, .1);
    if (v === 'tooth') { K.s(C.cream, .07, -.3, .2, -.1, 1, 1.2, .9); }
    return 'desk';
  },
  piano(K){
    K.b(C.dark, 1.3, 1.0, .45, 0, .5, 0); K.b(C.dark, 1.3, .08, .32, 0, .7, .36);
    K.b(C.cream, 1.2, .04, .24, 0, .75, .38);
    for (let i = 0; i < 12; i++) if (![2, 6, 9].includes(i % 7)) K.b(C.dark, .04, .03, .13, -.55 + i * .1, .78, .32);
    K.b(C.cream, .42, .3, .01, 0, 1.08, .24, -.22); K.s(C.gold, .05, .52, 1.05, 0);
    K.b(C.brown, .7, .06, .3, 0, .46, .85); [-.3, .3].forEach(x => { K.b(C.brown, .05, .43, .05, x, .215, .75); K.b(C.brown, .05, .43, .05, x, .215, .95); });
    return 'floor';
  },
  drums(K){
    K.c(C.orange, .32, .28, 0, .34, 0, HP, 0, 0, 14); K.c(C.cream, .29, .005, 0, .34, .143, HP, 0, 0, 14);
    K.c(C.orange, .14, .14, -.05, .76, .05, .35, 0, 0, 12); K.c(C.cream, .135, .005, -.05, .83, .08, .35);
    K.c(C.gray, .015, .5, .45, .25, .25); K.c(C.cream, .18, .12, .45, .55, .25, 0, 0, 0, 12); K.c(C.orange, .182, .03, .45, .55, .25, 0, 0, 0, 12);
    K.c(C.gray, .012, 1.05, -.48, .52, -.05); K.c(C.gold, .24, .012, -.48, 1.05, -.05, .18, 0, 0, 14);
    K.c(C.gray, .012, .9, .7, .45, -.15); K.c(C.gold, .16, .012, .7, .9, -.15, 0, 0, 0, 12); K.c(C.gold, .16, .012, .7, .93, -.15, 0, 0, 0, 12);
    K.b(C.pale, .015, .015, .38, .25, .63, .45, 0, .5, .3); K.b(C.pale, .015, .015, .38, .35, .63, .4, 0, .2, .2);
    return 'floor';
  },
  dog(K){
    const s = K.sub(0, 0, 0, 0, -.3);
    s.s(C.mold, .22, 0, .32, 0, 1.4, .9, .85);
    [[-.18, -.09], [-.18, .09], [.17, -.09], [.17, .09]].forEach(([x, z]) => s.b(C.mold, .075, .22, .075, x, .11, z));
    s.s(C.mold, .15, .32, .5, 0); s.b(C.mold, .14, .09, .12, .45, .46, 0); s.s(C.dark, .028, .52, .48, 0);
    s.b(C.brown, .05, .15, .09, .28, .52, -.13, .3); s.b(C.brown, .05, .15, .09, .28, .52, .13, -.3);
    s.s(C.dark, .02, .4, .54, -.07); s.s(C.dark, .02, .4, .54, .07);
    s.k(C.mold, .035, .18, -.33, .44, 0, 0, 0, .9); s.t(C.orange, .085, .02, .26, .4, 0, 0, HP, 0);
    K.ct(C.orange, .11, .09, .07, .1, .035, .42, 0, 0, 0, 12); K.c(C.brown, .09, .01, .1, .072, .42);
    return 'floor';
  },
  telescope(K){
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + .3; K.b(C.dark, .03, .95, .03, Math.sin(a) * .2, .45, Math.cos(a) * .2, Math.cos(a) * .22, 0, -Math.sin(a) * .22); }
    K.c(C.gray, .05, .1, 0, .92, 0);
    const s = K.sub(0, 1.0, 0, -1.0);
    s.c(C.cream, .085, .95, 0, .1, 0, 0, 0, 0, 12); s.c(C.orange, .09, .05, 0, .5, 0, 0, 0, 0, 12); s.c(C.orange, .09, .04, 0, -.2, 0, 0, 0, 0, 12);
    s.c(C.dark, .03, .12, 0, -.4, 0); s.c(C.dark, .025, .25, .1, .15, .02);
    return 'floor';
  },
  cake(K){
    K.c(C.cream, .2, .015, 0, .008, 0, 0, 0, 0, 14);
    K.c(C.peach, .15, .12, 0, .075, 0, 0, 0, 0, 14); K.c(C.cream, .155, .03, 0, .148, 0, 0, 0, 0, 14);
    K.c(C.pale, .1, .09, 0, .205, 0, 0, 0, 0, 14);
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; K.s(C.orange, .022, Math.cos(a) * .125, .17, Math.sin(a) * .125); }
    K.c(C.cream, .01, .07, 0, .285, 0); K.s('*' + C.gold, .016, 0, .335, 0, 1, 1.7, 1);
    K.ct(C.coral, .05, .04, .06, .3, .03, .05); K.s(C.cream, .05, .3, .08, .05, 1, .8, 1); K.s(C.orange, .015, .3, .12, .05);
    return 'desk';
  },
  cooking(K){
    K.b(C.mold, .9, .84, .5, 0, .42, 0); K.b(C.gray, .94, .04, .54, 0, .86, 0);
    K.b(C.dark, .5, .02, .38, -.1, .89, 0); K.b(C.dark, .2, .03, .01, -.25, .6, .256); K.b(C.dark, .2, .03, .01, .2, .6, .256);
    K.c(C.lilac, .13, .17, -.2, .98, 0, 0, 0, 0, 12); K.c(C.gray, .135, .02, -.2, 1.07, 0, 0, 0, 0, 12); K.s(C.dark, .02, -.2, 1.09, 0);
    K.c(C.dark, .12, .03, .13, .91, .04, 0, 0, 0, 12); K.b(C.dark, .2, .02, .03, .33, .915, .04);
    K.c(C.cream, .06, .012, .13, .93, .04); K.s(C.gold, .025, .13, .94, .04, 1, .6, 1);
    K.s(C.cream, .045, -.2, 1.18, 0); K.s(C.cream, .035, -.16, 1.27, .03); K.s(C.cream, .025, -.22, 1.34, .01);
    return 'floor';
  },
  tv(K){
    K.b(C.brown, 1.0, .35, .35, 0, .175, -.05); K.c(C.dark, .05, .06, 0, .38, -.08);
    K.b(C.dark, 1.0, .58, .05, 0, .7, -.1); K.b('*' + C.blue, .92, .5, .004, 0, .7, -.072);
    K.ct(C.orange, .11, .08, .22, .35, .11, .55, 0, 0, 0, 8);
    K.b(C.cream, .04, .2, .01, .35, .11, .65, -.1); K.b(C.cream, .04, .2, .01, .26, .11, .6, -.1, -.8);
    for (let i = 0; i < 7; i++) K.s(C.pale, .038, .35 + Math.cos(i * 2.4) * .06, .24 + (i % 3) * .02, .55 + Math.sin(i * 2.4) * .06);
    K.b(C.dark, .05, .025, .16, -.2, .0125, .5, 0, .4);
    return 'floor';
  },
  boardgame(K){
    K.b(C.brown, .8, .06, .6, 0, .3, 0); [[-.35, -.25], [-.35, .25], [.35, -.25], [.35, .25]].forEach(([x, z]) => K.b(C.brown, .05, .3, .05, x, .15, z));
    K.b(C.cream, .5, .02, .42, -.05, .34, 0);
    [[-.2, -.1], [0, .1], [.1, -.12], [-.15, .12]].forEach(([x, z], i) => K.b(i % 2 ? C.green : C.coral, .1, .006, .1, x, .353, z));
    K.b(C.pale, .065, .065, .065, .3, .365, .17, .3, .5, .1); K.b(C.orange, .06, .06, .06, .25, .363, .02, .1, .9, .2);
    K.k(C.orange, .025, .08, -.1, .39, -.05); K.k(C.plum, .025, .08, .05, .39, .05); K.k(C.green, .025, .08, -.22, .39, .14);
    K.b(C.plum, .09, .03, .13, -.3, .345, -.2); K.c(C.plum, .2, .08, .62, .04, .1, 0, 0, 0, 12); K.c(C.gold, .2, .08, -.62, .04, -.1, 0, 0, 0, 12);
    return 'floor';
  },
  treadmill(K){
    K.b(C.dark, .62, .12, 1.4, 0, .06, 0); K.b(C.gray, .5, .02, 1.25, 0, .13, .03);
    K.b(C.dark, .05, 1.0, .05, -.28, .58, -.58, .15); K.b(C.dark, .05, 1.0, .05, .28, .58, -.58, .15);
    K.b(C.dark, .58, .1, .2, 0, 1.08, -.52, -.6); K.b('*' + C.blue, .3, .06, .004, 0, 1.1, -.47, -.6);
    K.b(C.gray, .62, .03, .03, 0, .98, -.4);
    K.b(C.orange, .1, .06, .2, -.1, .17, .35); K.b(C.orange, .1, .06, .2, .1, .17, .25);
    return 'floor';
  },
  mic(K){
    K.c(C.dark, .16, .03, 0, .015, 0, 0, 0, 0, 12); K.c(C.gray, .015, 1.32, 0, .67, 0);
    K.b(C.gray, .02, .02, .42, 0, 1.31, .19, .3);
    K.c(C.dark, .03, .13, 0, 1.38, .38, 1.1); K.s(C.gray, .048, 0, 1.42, .43, 1, 1, 1, 0, 0, 0, 1);
    K.b(C.dark, .46, .42, .26, .55, .21, -.1); K.b(C.gray, .38, .26, .005, .55, .18, .032);
    [.4, .5, .6].forEach(x => K.s(C.gold, .015, x, .37, .035));
    K.c(C.gold, .03, .004, .58, .42, .0); K.b('*' + C.gold, .1, .01, .01, .7, .37, .032);
    return 'floor';
  },
  headphones(K){
    K.b(C.brown, .42, .08, .34, -.05, .04, 0); K.c(C.gray, .14, .015, -.08, .09, 0, 0, 0, 0, 14);
    K.c(C.dark, .13, .01, -.08, .1, 0, 0, 0, 0, 14); K.c(C.orange, .04, .006, -.08, .106, 0);
    K.b(C.gray, .02, .015, .22, .1, .105, .02, 0, .3); K.c(C.gray, .02, .03, .11, .1, -.09);
    const s = K.sub(.33, 0, .05, 0, -.5);
    s.t(C.dark, .1, .018, 0, .13, 0, 0, 0, 0, PI); s.c(C.orange, .05, .045, -.1, .1, 0, 0, 0, HP, 12); s.c(C.orange, .05, .045, .1, .1, 0, 0, 0, HP, 12);
    return 'desk';
  },
  suitcase(K){
    K.b(C.orange, .5, .68, .26, 0, .38, 0); K.b(C.coral, .505, .03, .265, 0, .25, 0); K.b(C.coral, .505, .03, .265, 0, .52, 0);
    K.b(C.gray, .02, .3, .02, -.08, .86, -.05); K.b(C.gray, .02, .3, .02, .08, .86, -.05); K.b(C.dark, .2, .04, .04, 0, 1.01, -.05);
    [[-.2, -.1], [.2, -.1], [-.2, .1], [.2, .1]].forEach(([x, z]) => K.s(C.dark, .03, x, .03, z));
    K.b(C.gold, .13, .1, .005, .1, .5, .131, 0, 0, .2); K.b(C.green, .11, .11, .005, -.12, .32, .131); K.b(C.cream, .09, .07, .005, .12, .22, .131, 0, 0, -.2);
    K.c(C.brown, .09, .02, .62, .01, .15); K.c(C.gray, .012, .2, .62, .11, .15);
    K.s(C.blue, .14, .62, .35, .15, 1, 1, 1, 0, 0, 0, 1); K.s(C.green, .08, .67, .4, .22, 1, .7, .6); K.s(C.green, .06, .55, .3, .25, 1, .8, .6);
    return 'floor';
  },
  parcels(K){
    K.b(C.peach, .42, .32, .34, 0, .16, 0); K.b(C.gray, .42, .005, .06, 0, .322, 0);
    K.b(C.mold, .34, .26, .3, .02, .45, .02, 0, .25); K.b(C.gray, .34, .005, .06, .02, .582, .02, 0, .25);
    K.b(C.peach, .3, .24, .26, .48, .12, .12, 0, -.3); K.b(C.gray, .3, .005, .05, .48, .242, .12, 0, -.3);
    K.b(C.orange, .04, 1.0, .04, -.55, .5, -.3, .12); K.b(C.orange, .04, 1.0, .04, -.25, .5, -.3, .12); K.b(C.orange, .34, .03, .2, -.4, .02, -.2);
    K.b(C.orange, .34, .04, .04, -.4, .98, -.36); K.c(C.dark, .06, .05, -.6, .06, -.36, 0, 0, HP); K.c(C.dark, .06, .05, -.2, .06, -.36, 0, 0, HP);
    return 'floor';
  },
  toolbox(K){
    K.b(C.orange, .52, .24, .26, 0, .12, 0); K.b(C.coral, .54, .05, .28, 0, .26, 0);
    K.b(C.dark, .04, .1, .04, -.12, .32, 0); K.b(C.dark, .04, .1, .04, .12, .32, 0); K.b(C.dark, .28, .04, .04, 0, .37, 0);
    const w = K.sub(.45, .015, .25, 0, .6); w.b(C.gray, .32, .025, .05, 0, 0, 0); w.t(C.gray, .05, .02, .18, 0, 0, HP, 0, 0, PI * 1.5);
    K.s(C.gold, .16, -.45, 0, .2, 1, .8, 1, 0, 0, 0, 1); K.c(C.gold, .19, .015, -.45, .008, .2, 0, 0, 0, 12);
    return 'floor';
  },
  ball(K, v){
    const kind = v || 'soccer';
    K.b(C.plum, .58, .26, .28, 0, .13, -.1); K.b(C.dark, .5, .02, .3, 0, .27, -.1); K.t(C.dark, .1, .015, 0, .3, -.1, 0, 0, 0, PI);
    const col = { soccer: C.cream, basket: C.orange, base: C.cream, volley: C.cream, tennis: C.gold, golf: C.cream, bowl: C.dark }[kind] || C.cream;
    const r = { tennis: .06, golf: .04, base: .07 }[kind] || .13;
    K.s(col, r, .45, r, .3, 1, 1, 1, 0, 0, 0, 1);
    if (kind === 'soccer') [[0, 1, 0], [.8, .3, .5], [-.7, .4, .6], [.1, .2, -1]].forEach(([x, y, z]) => K.s(C.dark, .04, .45 + x * .12, .13 + y * .12, .3 + z * .12, 1, 1, .4));
    if (kind === 'basket') { K.t(C.dark, .132, .006, .45, .13, .3); K.t(C.dark, .132, .006, .45, .13, .3, HP); }
    if (kind === 'tennis' || kind === 'base') { K.b(kind === 'base' ? C.brown : C.dark, .05, .05, .55, .2, .03, .5, 0, .8); if (kind === 'tennis') K.t(C.orange, .14, .015, .45, .02, .75, HP); }
    if (kind === 'golf') { K.c(C.green, .12, .9, -.5, .45, .2, 0, 0, 0, 10); K.b(C.gray, .02, 1.0, .02, -.47, .75, .2); K.b(C.gray, .08, .05, .04, -.47, 1.25, .2); }
    if (kind === 'bowl') for (let i = 0; i < 3; i++) K.k(C.cream, .05, .3, .7 + i * .12, .15, .1 + (i % 2) * .1, 0, 0, 0, 8);
    return 'floor';
  },
  fishtank(K){
    K.b(C.brown, .82, .5, .38, 0, .25, 0);
    K.b(C.pale, .76, .04, .32, 0, .53, 0);
    [[-.2, .03], [.25, -.05]].forEach(([x, z]) => { K.k(C.lg, .04, .25, x, .66, z); K.k(C.dg, .03, .18, x + .05, .63, z); });
    K.s(C.orange, .05, -.05, .72, .02, 1.6, .8, .5); K.k(C.orange, .03, .05, -.14, .72, .02, 0, 0, HP, 4);
    K.s(C.gold, .04, .18, .82, -.02, 1.6, .8, .5); K.k(C.gold, .025, .04, .25, .82, -.02, 0, 0, -HP, 4);
    K.b('~' + C.blue, .8, .48, .36, 0, .76, 0); K.b('*' + C.pale, .8, .025, .36, 0, 1.01, 0);
    return 'floor';
  },
  yarn(K){
    K.ct(C.mold, .24, .19, .24, 0, .12, 0, 0, 0, 0, 12);
    K.s(C.orange, .11, -.06, .26, 0, 1, 1, 1, 0, 0, 0, 1); K.s(C.plum, .1, .08, .27, .06, 1, 1, 1, 0, 0, 0, 1);
    K.s(C.green, .09, .38, .09, .25, 1, 1, 1, 0, 0, 0, 1);
    K.b(C.brown, .012, .012, .42, .02, .38, 0, .6, .3); K.b(C.brown, .012, .012, .42, .05, .38, .02, .6, -.4);
    K.b(C.orange, .16, .02, .55, -.4, .01, .25, 0, .3);
    return 'floor';
  },
  drinks(K, v){
    if (v === 'beer') {
      K.c(C.gold, .055, .13, 0, .065, 0, 0, 0, 0, 12); K.c(C.cream, .058, .03, 0, .14, 0, 0, 0, 0, 12); K.t(C.gold, .04, .012, .065, .07, 0);
      K.c(C.gold, .05, .12, .18, .06, .05, 0, 0, 0, 12); K.c(C.cream, .052, .025, .18, .13, .05, 0, 0, 0, 12);
    } else {
      const bc = v === 'cocktail' ? C.indigo : C.dg;
      K.c(bc, .05, .22, -.1, .11, 0, 0, 0, 0, 10); K.ct(bc, .02, .05, .06, -.1, .25, 0, 0, 0, 0, 10); K.c(bc, .02, .07, -.1, .31, 0); K.b(C.cream, .07, .06, .005, -.1, .12, .05);
      K.c(C.cream, .035, .006, .12, .003, .05); K.c(C.cream, .007, .09, .12, .05, .05);
      if (v === 'cocktail') K.k(C.coral, .055, .07, .12, .12, .05, PI, 0, 0, 10); else K.ct(C.plum, .045, .03, .06, .12, .12, .05, 0, 0, 0, 10);
    }
    K.b(C.brown, .22, .02, .16, .05, .01, -.12); K.b(C.pale, .06, .03, .05, .02, .035, -.12); K.b(C.pale, .05, .03, .05, .1, .035, -.1);
    return 'desk';
  },
  yoga(K){
    K.b(C.plum, .62, .015, 1.5, 0, .008, 0); K.c(C.plum, .07, .62, 0, .07, -.78, 0, 0, HP);
    K.s(C.peach, .28, .6, .28, .35, 1, 1, 1, 0, 0, 0, 1);
    K.b(C.gold, .22, .12, .14, -.55, .06, .45); K.b(C.gold, .22, .12, .14, -.55, .18, .45, 0, .3);
    return 'floor';
  },
  violin(K, v){
    K.c(C.dark, .012, 1.05, 0, .52, -.15); [0, 2.1, 4.2].forEach(a => K.b(C.dark, .02, .02, .3, Math.sin(a) * .12, .02, -.15 + Math.cos(a) * .12, 0, a));
    K.b(C.dark, .48, .34, .02, 0, 1.12, -.12, -.35); K.b(C.cream, .42, .28, .005, 0, 1.12, -.105, -.35);
    if (v === 'sax') {
      const s = K.sub(.45, 0, .2, 0, -.4);
      s.c(C.gold, .045, .62, 0, .42, 0, 0, 0, .12, 10); s.t(C.gold, .09, .045, .1, .12, 0, 0, 0, PI, PI);
      s.ct(C.gold, .1, .05, .14, .2, .2, 0, 0, 0, -.5, 10); s.c(C.dark, .015, .1, -.04, .76, 0, 0, 0, .5);
      return 'floor';
    }
    const s = K.sub(.45, .0, .2, 0, -.4);
    s.b(C.dark, .3, .04, .3, 0, .02, 0);
    s.s(C.coral, .12, 0, .2, 0, 1, 1.05, .32); s.s(C.coral, .095, 0, .4, 0, 1, 1, .32);
    s.b(C.dark, .04, .32, .03, 0, .64, .01); s.s(C.brown, .035, 0, .82, 0, .7, 1, .7);
    s.b(C.brown, .012, .75, .012, .2, .38, .05, 0, 0, .15);
    return 'floor';
  },
  board(K, v){
    const snow = v === 'snow';
    const s = K.sub(0, 0, 0, -.18);
    s.s(snow ? C.plum : C.gold, .26, 0, .82, 0, 1, 3.2, .14, 0, 0, 0, 1);
    s.b(snow ? C.cream : C.orange, .07, 1.4, .01, 0, .82, .035);
    if (!snow) s.k(C.coral, .06, .12, 0, .2, -.06, -HP, 0, 0, 4);
    if (snow) { K.b(C.dark, .16, .14, .26, .45, .07, .2); K.b(C.dark, .16, .14, .26, .65, .07, .15); K.t(C.orange, .07, .025, .55, .03, .45, HP); }
    else { K.ct(C.coral, .12, .1, .08, .45, .04, .3, 0, 0, 0, 10); K.s(C.cream, .05, .45, .1, .3); }
    return 'floor';
  },
  disco(K){
    K.b(C.dark, .42, .62, .36, 0, .31, 0); K.c(C.gray, .13, .02, 0, .42, .181, HP, 0, 0, 12); K.c(C.gray, .08, .02, 0, .17, .181, HP, 0, 0, 12);
    K.s(C.gray, .2, 0, .9, 0, 1, 1, 1, 0, 0, 0, 1); K.s('*' + C.pale, .04, .12, .98, .14); K.s('*' + C.gold, .035, -.14, .86, .12);
    K.b(C.gray, .01, .2, .01, 0, 1.15, 0);
    K.c(C.cream, .02, .28, .45, .14, .3, 0, 0, .3); K.s('*' + C.gold, .055, .49, .29, .3);
    return 'floor';
  },
  teddy(K){
    K.s(C.coral, .19, 0, .21, 0, 1, 1.1, .9); K.s(C.coral, .14, 0, .46, .02);
    K.s(C.coral, .055, -.1, .57, 0); K.s(C.coral, .055, .1, .57, 0); K.s(C.mold, .055, 0, .43, .13, 1, .8, 1);
    K.s(C.dark, .016, -.05, .5, .12); K.s(C.dark, .016, .05, .5, .12); K.s(C.dark, .02, 0, .45, .18);
    K.s(C.coral, .065, -.18, .26, .06, 1, 1.4, 1); K.s(C.coral, .065, .18, .26, .06, 1, 1.4, 1);
    K.s(C.coral, .075, -.1, .07, .12, 1, .8, 1.4); K.s(C.coral, .075, .1, .07, .12, 1, .8, 1.4);
    K.b(C.orange, .14, .05, .04, 0, .34, .12); K.s(C.orange, .03, 0, .34, .14);
    return 'floor';
  },
  flowers(K){
    K.ct(C.lilac, .06, .085, .2, 0, .1, 0, 0, 0, 0, 10);
    [[C.orange, -.06, .03], [C.gold, .06, -.02], [C.coral, 0, .07], [C.pale, .03, -.07], [C.orange, -.02, -.05]].forEach(([c, x, z], i) => {
      const h = .28 + (i % 3) * .05;
      K.b(C.dg, .01, h, .01, x * .6, .2 + h / 2, z * .6, z * 2, 0, -x * 2);
      K.s(c, .045, x * 1.6, .2 + h, z * 1.6, 1, .8, 1, 0, 0, 0, 1);
    });
    K.s(C.lg, .05, .08, .3, .05, 1, .3, 1.6, 0, .5, .4);
    return 'desk';
  },
  candles(K){
    K.c(C.mold, .17, .015, 0, .008, 0, 0, 0, 0, 14);
    [[-.07, .14, .02], [.06, .1, -.04], [.02, .07, .08]].forEach(([x, h, z]) => { K.c(C.cream, .04, h, x, .015 + h / 2, z); K.s('*' + C.gold, .017, x, .04 + h, z, 1, 1.8, 1); });
    return 'desk';
  },
  punch(K){
    K.b(C.dark, .07, 1.85, .07, -.45, .92, 0); K.b(C.dark, .5, .06, .07, -.22, 1.82, 0); K.b(C.dark, .4, .05, .4, -.45, .025, 0);
    K.b(C.gray, .012, .22, .012, 0, 1.7, 0); K.c(C.orange, .17, .76, 0, 1.18, 0, 0, 0, 0, 12);
    K.c(C.dark, .175, .05, 0, 1.56, 0, 0, 0, 0, 12); K.c(C.dark, .175, .05, 0, .8, 0, 0, 0, 0, 12);
    K.s(C.coral, .08, .35, .08, .35, 1, 1, 1.3); K.s(C.coral, .08, .5, .08, .25, 1, 1, 1.3);
    return 'floor';
  },
  backpack(K, v){
    const c1 = v === 'school' ? C.orange : C.green, c2 = v === 'school' ? C.coral : C.dg;
    K.b(c1, .38, .46, .22, 0, .25, 0); K.s(c1, .19, 0, .47, 0, 1, .55, .58);
    K.b(c2, .28, .2, .06, 0, .17, .13); K.b(C.dark, .05, .42, .03, -.1, .3, -.12); K.b(C.dark, .05, .42, .03, .1, .3, -.12);
    if (v !== 'school') { K.b(C.gray, .015, 1.05, .015, .3, .52, -.12, 0, 0, .12); K.b(C.gray, .015, 1.05, .015, .38, .52, -.06, 0, 0, .18); K.c(C.coral, .08, .26, -.42, .04, .1, 0, 0, HP); }
    else { K.b(C.gold, .3, .05, .22, -.45, .025, .15, 0, .3); K.b(C.cream, .28, .05, .2, -.45, .075, .15, 0, .2); }
    return 'floor';
  },
  mortarboard(K){
    [[C.plum, 0], [C.green, .07], [C.orange, .14]].forEach(([c, y], i) => K.b(c, .34 - i * .02, .07, .24, 0, .035 + y, 0, 0, i * .15));
    K.c(C.dark, .09, .07, 0, .245, 0, 0, 0, 0, 10); K.b(C.dark, .27, .015, .27, 0, .285, 0, 0, .6);
    K.b(C.gold, .012, .1, .012, .14, .24, .05); K.s(C.gold, .016, .14, .18, .05);
    K.c(C.cream, .025, .24, .32, .025, .05, 0, .3, HP); K.c(C.orange, .028, .02, .32, .025, .05, 0, .3, HP);
    return 'desk';
  },
  microscope(K){
    K.b(C.cream, .2, .03, .24, 0, .015, 0); K.b(C.cream, .05, .3, .06, 0, .18, -.08, .25);
    K.b(C.dark, .15, .02, .15, 0, .12, .03); K.c(C.dark, .03, .2, 0, .3, .03, .35); K.c(C.gray, .022, .05, 0, .42, -.01, .35);
    K.ct('~' + C.blue, .03, .07, .14, .28, .07, .05, 0, 0, 0, 10); K.ct(C.green, .028, .06, .06, .28, .03, .05, 0, 0, 0, 10);
    K.b(C.blue, .1, .005, .03, -.22, .003, .08);
    return 'desk';
  },
  vanity(K){
    K.b(C.gold, .03, .12, .03, 0, .06, -.05); K.t(C.gold, .17, .02, 0, .3, -.05); K.c(C.lilac, .16, .01, 0, .3, -.05, HP, 0, 0, 16);
    K.c(C.coral, .03, .1, .22, .05, .05); K.c(C.cream, .032, .02, .22, .11, .05);
    K.c(C.plum, .025, .14, .29, .07, -.02); K.c(C.pale, .035, .06, -.22, .03, .06);
    K.c(C.orange, .012, .06, -.15, .03, .12); K.b(C.gray, .12, .01, .03, .05, .005, .14, 0, .4);
    return 'desk';
  },
  rack(K){
    K.b(C.gray, .03, 1.4, .03, -.48, .7, 0); K.b(C.gray, .03, 1.4, .03, .48, .7, 0); K.b(C.gray, 1.0, .03, .03, 0, 1.4, 0);
    K.b(C.gray, .04, .03, .4, -.48, .015, 0); K.b(C.gray, .04, .03, .4, .48, .015, 0);
    [C.orange, C.plum, C.gold, C.green, C.coral].forEach((c, i) => { const x = -.34 + i * .17; K.b(C.dark, .01, .06, .2, x, 1.35, 0); K.b(c, .06, .58 + (i % 2) * .12, .36, x, 1.02 - (i % 2) * .06, 0); });
    K.b(C.orange, .22, .26, .1, .32, .13, .4); K.t(C.dark, .06, .01, .32, .27, .4, 0, 0, 0, PI);
    return 'floor';
  }
};
export const PROP_NAMES = Object.keys(PROPS);

// 이모지 → [소품, 변형]. 같은 이모지라도 직업이면 다른 소품일 때는 JOB_ONLY에서 먼저 찾아요
const MAP = {};
const put = (list, name, v) => [...list].forEach(e => { MAP[e] = [name, v]; });
put(['💻', '🤖', '📊'], 'laptop'); put(['💼', '📋', '📈', '🏦', '⚖️', '🏛️', '🌐', '💬', '🏠', '📰', '📱'], 'office');
put(['🎸'], 'guitar'); put(['🎨', '🖍️'], 'easel'); put(['⛺', '🔥'], 'tent'); put(['🪴', '🌳'], 'plant'); MAP['🌾'] = ['plant', 'wheat'];
put(['🐈'], 'cat'); put(['☕'], 'coffee'); MAP['🍵'] = ['coffee', 'tea']; MAP['🧋'] = ['coffee', 'bubble'];
put(['📚', '📖', '✍️', '📝'], 'books'); put(['🏋️'], 'dumbbell'); put(['📷'], 'camera'); MAP['📹'] = MAP['🎬'] = ['camera', 'video'];
put(['🎮'], 'game'); put(['🚴'], 'bicycle'); MAP['🏍️'] = ['bicycle', 'moto']; put(['🎣'], 'fishing');
put(['🩺', '💉', '💊'], 'medical'); MAP['🦷'] = ['medical', 'tooth']; put(['🎹'], 'piano'); put(['🥁'], 'drums');
put(['🐶', '🐾'], 'dog'); put(['🔭', '🚀'], 'telescope'); put(['🧁', '🍰', '🥐', '🍞', '🍫', '🍦'], 'cake');
put(['🍳', '🍜', '🍗', '🍕', '🍣', '🍢', '🥗'], 'cooking'); put(['🍿', '📺'], 'tv'); put(['🎲', '🧩', '♟️', '🧱'], 'boardgame');
put(['🏃'], 'treadmill'); put(['🎤', '🎭'], 'mic'); put(['🎧'], 'headphones'); put(['✈️', '🏨'], 'suitcase');
put(['🚚', '🚕', '🚌', '🚆', '🛒', '🏪', '📮', '🚗'], 'parcels'); put(['🔧', '🏗️'], 'toolbox');
MAP['⚽'] = ['ball', 'soccer']; MAP['🏀'] = ['ball', 'basket']; MAP['⚾'] = ['ball', 'base']; MAP['🏐'] = ['ball', 'volley'];
MAP['🎾'] = MAP['🏸'] = MAP['🏓'] = ['ball', 'tennis']; MAP['⛳'] = ['ball', 'golf']; MAP['🎳'] = ['ball', 'bowl'];
put(['🐠'], 'fishtank'); put(['🧶', '🧵'], 'yarn'); MAP['🍷'] = ['drinks', 'wine']; MAP['🍸'] = ['drinks', 'cocktail']; MAP['🍺'] = ['drinks', 'beer'];
put(['🧘'], 'yoga'); put(['🎻'], 'violin'); MAP['🎷'] = ['violin', 'sax'];
put(['🏄', '🌊', '🤿'], 'board'); MAP['🏂'] = MAP['⛷️'] = MAP['⛸️'] = ['board', 'snow'];
put(['💃', '💖'], 'disco'); put(['🧸', '😴'], 'teddy'); put(['💐', '🌸'], 'flowers'); put(['🕯️'], 'candles');
put(['🥊'], 'punch'); put(['⛰️'], 'backpack'); MAP['🎒'] = ['backpack', 'school']; put(['🎓'], 'mortarboard');
put(['🔬'], 'microscope'); put(['💄', '💅', '✂️'], 'vanity'); put(['👗', '🛍️'], 'rack');
const JOB_ONLY = { '📚': ['chalkboard'] };   // 직업이 선생님·강사면 책더미 대신 칠판

const clean = e => String(e || '').replace(/️/g, '');
const MAPC = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [clean(k), v]));
export function propFor(emoji, isJob){
  const e = clean(emoji);
  if (isJob) { const j = Object.entries(JOB_ONLY).find(([k]) => clean(k) === e); if (j) return j[1]; }
  return MAPC[e] || null;
}
export function makeProp(name, variant){
  const g = new THREE.Group();
  const place = PROPS[name](kit(g), variant);
  g.userData.place = place;
  return g;
}

/* =====================================================================
   단면 미니어처 방: 바닥 + 벽 2면 + 침대·책상·러그·창문·스탠드
   카메라는 +x +z 쪽에서 봐요 → 뒷벽(z=-2)과 왼벽(x=-2)이 보여요
   ===================================================================== */
const WALLS = [C.cream, C.peach, C.coral, C.plum, C.indigo, C.green, C.lilac, C.pale, C.mold];
const FLOORS = [C.brown, C.mold, C.gray, C.lilac, C.coral];
const RUGS = [C.orange, C.gold, C.green, C.plum, C.coral, C.lilac, C.lg, C.indigo, C.pale];
const FABRIC = [C.orange, C.gold, C.green, C.plum, C.coral, C.indigo, C.lilac, C.peach, C.lg];
const pick = (rand, a) => a[Math.floor(rand() * a.length)];

// 이모지 액자 그림 (맞는 소품이 없을 때). 이모지는 방 안 액자에만 써요
export function emojiTexture(emoji, bg){
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const x = cv.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 256, 256);
  x.font = '170px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(emoji, 128, 140);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// 추상화 액자 (팔레트 도형)
function artTexture(rand){
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d');
  x.fillStyle = pick(rand, [C.pale, C.cream, C.indigo, C.plum]); x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 3; i++) {
    x.fillStyle = pick(rand, [C.orange, C.gold, C.green, C.coral, C.peach, C.lilac]);
    if (rand() < .5) { x.beginPath(); x.arc(20 + rand() * 88, 20 + rand() * 88, 14 + rand() * 26, 0, Math.PI * 2); x.fill(); }
    else x.fillRect(rand() * 80, rand() * 80, 30 + rand() * 40, 20 + rand() * 40);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* 방 만들기
   r: { jobList, hobList, jobL, hobL }  rand: 아이디로 정해지는 주사위
   반환: { group, lamp: 스탠드 불빛 위치(방 기준) } */
export function buildRoom(r, rand){
  const room = new THREE.Group();
  const K = kit(room);
  const layout = Math.floor(rand() * 3), mirror = rand() < .5;
  const wallC = pick(rand, WALLS), floorC = pick(rand, FLOORS.filter(c => c !== wallC));
  const rugC = pick(rand, RUGS.filter(c => c !== floorC && c !== wallC)), rugRound = rand() < .45;
  const blanketC = pick(rand, FABRIC.filter(c => c !== wallC)), curtainC = pick(rand, FABRIC.filter(c => c !== wallC && c !== blanketC));
  const woodC = pick(rand, [C.brown, C.mold, C.cream, C.dark]), chairC = pick(rand, [C.orange, C.gold, C.dark, C.green, C.plum]);

  // 배치 도우미: 논리 좌표 (뒷벽 z=-2, 왼벽 x=-2) → 거울 배치면 두 벽을 맞바꿔요
  const place = (obj, x, y, z, rot = 0) => {
    if (mirror) { obj.position.set(z, y, x); obj.rotation.y = HP - rot; }
    else { obj.position.set(x, y, z); obj.rotation.y = rot; }
    room.add(obj); return obj;
  };
  const part = (x, y, z, rot) => { const g = new THREE.Group(); place(g, x, y, z, rot); return kit(g); };

  // 바닥 판 + 단면 (아래 두꺼운 층)
  K.b(floorC, 4, .12, 4, 0, -.06, 0);
  K.b(C.mold, 4.16, .34, 4.16, -.08, -.29, -.08);
  K.b(C.gray, 4.16, .06, 4.16, -.08, -.49, -.08);
  // 벽 두 면 (둘레를 넉넉히) + 걸레받이 + 벽 윗면 단면
  K.b(wallC, 4.16, 2.6, .16, -.08, 1.3, -2.08);
  K.b(wallC, .16, 2.6, 4, -2.08, 1.3, 0);
  K.b(C.mold, 4.16, .04, .2, -.08, 2.62, -2.08); K.b(C.mold, .2, .04, 4, -2.08, 2.62, 0);
  K.b(C.mold, 4, .1, .04, 0, .05, -1.98); K.b(C.mold, .04, .1, 4, -1.98, .05, 0);

  // 레이아웃별 자리 (논리 좌표)
  const L = [
    { bed: [-1.3, -.95, 0], desk: [.85, -1.62, 0], lamp: [-.2, -1.7], win: .85, frame: ['L', .9], shelf: ['L', -.95], rug: [.55, .55], hob: [.6, .6], jobFloor: [-1.15, 1.3] },
    { bed: [.8, -1.3, HP], desk: [-1.62, .55, HP], lamp: [-1.65, -1.65], win: -.75, frame: ['B', 1.0], shelf: ['L', .55], rug: [.3, .95], hob: [.3, 1.0], jobFloor: [1.45, -.05] },
    { bed: [-.95, -1.3, HP], desk: [-1.62, .95, HP], lamp: [.45, -1.75], win: 1.15, frame: ['L', -.35], shelf: ['B', -.95], rug: [.75, .5], hob: [.85, .5], jobFloor: [1.45, -1.1] }
  ][layout];

  // 침대
  { const b = part(L.bed[0], 0, L.bed[1], L.bed[2]);
    b.b(woodC, 1.3, .28, 2.0, 0, .14, 0); b.b(C.cream, 1.2, .16, 1.88, 0, .36, .03);
    b.b(blanketC, 1.26, .08, 1.2, 0, .46, .38); b.b(blanketC, 1.27, .3, .04, 0, .33, .98);
    b.b(C.cream, .85, .12, .34, 0, .5, -.7); b.b(woodC, 1.3, .8, .08, 0, .4, -1.0); }
  // 책상 + 의자
  const desk = part(L.desk[0], 0, L.desk[1], L.desk[2]);
  desk.b(woodC, 1.4, .06, .66, 0, .76, 0);
  [[-.64, -.28], [-.64, .28], [.64, -.28], [.64, .28]].forEach(([x, z]) => desk.b(woodC, .05, .73, .05, x, .365, z));
  desk.b(woodC, .42, .26, .6, .43, .56, 0);
  { const ch = desk.sub(-.15, 0, .62, 0, .25);
    ch.b(chairC, .44, .05, .42, 0, .46, 0); ch.b(chairC, .44, .46, .05, 0, .7, .2);
    [[-.19, -.18], [-.19, .18], [.19, -.18], [.19, .18]].forEach(([x, z]) => ch.b(C.dark, .04, .44, .04, x, .22, z)); }
  // 스탠드 (갓이 빛나요)
  { const l = part(L.lamp[0], 0, L.lamp[1], 0);
    l.c(C.dark, .14, .03, 0, .015, 0, 0, 0, 0, 12); l.c(C.gray, .018, 1.4, 0, .72, 0);
    l.ct('*' + C.pale, .14, .22, .26, 0, 1.48, 0, 0, 0, 0, 10); }
  // 러그
  if (rugRound) K.c(rugC, .9, .02, 0, .012, 0, 0, 0, 0, 18).position.set(...(mirror ? [L.rug[1], .012, L.rug[0]] : [L.rug[0], .012, L.rug[1]]));
  else { const rg = part(L.rug[0], .012, L.rug[1], 0); rg.b(rugC, 1.9, .02, 1.35); rg.b(pick(rand, [C.cream, C.pale, C.mold]), 1.6, .022, .08, 0, 0, .45); rg.b(pick(rand, [C.cream, C.pale, C.mold]), 1.6, .022, .08, 0, 0, -.45); }
  // 창문 (뒷벽) — 밖은 해 질 녘 하늘
  { const w = part(L.win, 1.55, -1.99, 0);
    w.b(C.mold, 1.15, .95, .06); w.b('*' + C.peach, 1.0, .8, .02, 0, 0, .025);
    w.b('*' + C.coral, 1.0, .3, .021, 0, .25, .026); w.b(C.mold, .05, .82, .07, 0, 0, .03); w.b(C.mold, 1.0, .05, .07, 0, 0, .03);
    w.b(C.mold, 1.25, .06, .16, 0, -.5, .06);
    w.b(curtainC, .28, 1.15, .05, -.66, -.02, .07); w.b(curtainC, .28, 1.15, .05, .66, -.02, .07); w.b(C.gray, 1.6, .03, .03, 0, .58, .08); }
  // 벽 선반 + 작은 책
  { const [wall, pos] = L.shelf;
    const sh = wall === 'L' ? part(-1.99, 1.75, pos, HP) : part(pos, 1.75, -1.99, 0);
    sh.b(woodC === C.cream ? C.brown : woodC, .9, .04, .22, 0, 0, .11);
    [C.orange, C.green, C.gold, C.plum].forEach((c, i) => sh.b(c, .06, .22 - (i % 2) * .04, .16, -.3 + i * .07, .13 - (i % 2) * .02, .1));
    sh.s(C.lg, .08, .25, .1, .1); sh.c(C.coral, .06, .1, .25, .07, .1); }

  // 직업·취미 소품
  const want = [];
  const findProp = (list, isJob) => { for (const e of list || []) { const p = propFor(e, isJob); if (p) return { p, e }; } return null; };
  const jp = findProp(r.jobList, true), hp = findProp(r.hobList, false);
  const frames = [];
  if (jp) want.push({ ...jp, who: 'job' }); else if (r.jobList && r.jobList[0]) frames.push(r.jobList[0]);
  if (hp && !(jp && jp.p[0] === hp.p[0] && jp.p[1] === hp.p[1])) want.push({ ...hp, who: 'hob' });
  else if (!hp && r.hobList && r.hobList[0]) frames.push(r.hobList[0]);
  let deskSlot = 0;
  const deskSpots = [[-.3, .06], [.35, .02]];
  want.forEach(w => {
    const obj = makeProp(w.p[0], w.p[1]);
    if (obj.userData.place === 'desk' && deskSlot < 2) {
      const [dx, dz] = deskSpots[deskSlot++];
      obj.position.set(dx, .79, dz); desk.g.add(obj);
    } else {
      const spot = w.who === 'hob' ? L.hob : L.jobFloor;
      place(obj, spot[0], 0, spot[1], Math.PI / 4 - (mirror ? 0 : 0));
      obj.rotation.y = Math.PI / 4 + (w.p[0] === 'dog' || w.p[0] === 'bicycle' ? .3 : 0);
    }
  });
  if (deskSlot === 0) { const bk = makeProp('books'); bk.scale.setScalar(.45); bk.position.set(.35, .79, 0); desk.g.add(bk); }
  // 액자: 맞는 소품이 없으면 그 이모지를, 아니면 추상화
  const fw = L.frame[0], fp = L.frame[1];
  const frameList = frames.length ? frames : [null];
  frameList.slice(0, 2).forEach((e, i) => {
    const off = (i - (frameList.length - 1) / 2) * .8;
    const f = fw === 'L' ? part(-1.99, 1.6, fp + off, HP) : part(fp + off, 1.6, -1.99, 0);
    f.b(woodC === C.cream ? C.brown : woodC, .7, .7, .05, 0, 0, .025);
    const tex = e ? emojiTexture(e, pick(rand, [C.pale, C.cream, C.mold])) : artTexture(rand);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(.58, .58), new THREE.MeshBasicMaterial({ map: tex }));
    pl.position.set(0, 0, .055); f.g.add(pl);
  });
  // 빈 구석엔 작은 화분 (소품이 화분이 아닐 때)
  if (!want.some(w => w.p[0] === 'plant') && rand() < .6) { const p = makeProp('plant'); p.scale.setScalar(.7); place(p, 1.6, 0, -1.6); }

  const lampPos = mirror ? new THREE.Vector3(L.lamp[1], 1.45, L.lamp[0]) : new THREE.Vector3(L.lamp[0], 1.45, L.lamp[1]);
  return { group: room, lamp: lampPos, props: want.map(w => w.p[0]), frames };
}
