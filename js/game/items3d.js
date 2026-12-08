/* 🧸 집 꾸미기 아이템 3D (js/room-items.js 목록) — 기본 도형(상자·원기둥·원뿔·구·도넛)으로만, 팔레트 색만
   · makeItem(k, c, opt) → THREE.Group  (k = 아이템 이름 · c = 팔레트 색 이름 '' = 기본 색)
     group.userData = { place: floor·wall·top·hang, tick(t) 움직이는 것 }
   · 자리 기준: floor = 바닥 가운데 (앞 = +z) · wall = 벽 면 가운데 (벽에서 +z 로 나와요, 높이 0 = 가운데)
                top = 바닥면 가운데 · hang = 천장에 매다는 점 (아래로 -y)
   · 예전 소품(js/reel-props.js makeProp)은 그대로 써요 (책상 위 소품 = top)
   · 저작권 캐릭터·로고 없음: 피규어는 동그란 로봇·별 모양, 포스터는 무늬만 */
import * as THREE from 'three';
import { C, kit } from '../world/index.js';
import { makeProp } from '../reel-props.js';
import { itemInfo } from '../room-items.js';
import { MORE } from './items3d2.js';
import { MORE3 } from './items3d3.js';

const PI = Math.PI, HP = PI / 2;
const col = (c, def) => (c && C[c]) || def;
const G = c => '*' + c;   // 빛나는 색 (블룸)
const RAINBOW = [C.orange, C.gold, C.lg, C.blue, C.lilac, C.coral].map(h => new THREE.Color(h));
// 색이 바뀌는 빛 (RGB) — 아이템마다 따로 쓰는 재료
function rgbMat(phase){
  const m = new THREE.MeshBasicMaterial({ color: RAINBOW[0].clone(), toneMapped: false });
  m.userData.phase = phase;
  return m;
}
const tmpC = new THREE.Color();
function rgbTick(list, t, speed = .5){   // list = rgbMat 을 입힌 물체 (또는 재료)
  list.forEach(o => {
    const m = o.isMesh ? o.material : o;
    const f = ((t * speed + (m.userData.phase || 0)) % 1 + 1) % 1 * RAINBOW.length, i = Math.floor(f) % RAINBOW.length;
    tmpC.copy(RAINBOW[i]).lerp(RAINBOW[(i + 1) % RAINBOW.length], f - i);
    m.color.copy(tmpC).multiplyScalar(1.9);
  });
}
const own = (mesh, m) => { mesh.material = m; mesh.userData.keep = true; mesh.userData.ownMat = true; return mesh; };
// 하트 모양 (앞에서 보면 하트) — 동그라미 둘 + 마름모 하나
function heart(K, c, s, x = 0, y = 0, z = 0, d = .04){
  K.c(c, .26 * s, d, x - .19 * s, y + .1 * s, z, HP, 0, 0, 16);
  K.c(c, .26 * s, d, x + .19 * s, y + .1 * s, z, HP, 0, 0, 16);
  K.b(c, .52 * s, .52 * s, d, x, y - .1 * s, z, 0, 0, PI / 4);
}
// 리본 (나비 모양)
function bow(K, c, s, x, y, z){
  K.k(c, .07 * s, .12 * s, x - .07 * s, y, z, 0, 0, HP, 4);
  K.k(c, .07 * s, .12 * s, x + .07 * s, y, z, 0, 0, -HP, 4);
  K.s(c, .035 * s, x, y, z);
}
// 별 (납작한 뾰족 공)
const star = (K, c, r, x, y, z) => { K.k(c, r, r * .5, x, y, z, HP, 0, 0, 5); K.k(c, r, r * .5, x, y, z, -HP, 0, 0, 5); };
// 꽃 한 송이
const flower = (K, c, x, y, z, s = 1) => { for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; K.s(c, .035 * s, x + Math.cos(a) * .04 * s, y, z + Math.sin(a) * .04 * s, 1, .5, 1); } K.s(C.gold, .025 * s, x, y + .01, z); };
// 잎 (납작한 공)
const leaf = (K, c, r, x, y, z, rx, ry, rz) => K.s(c, r, x, y, z, 1, .18, .55, rx, ry, rz);

/* ---------- 아이템마다 만드는 법: (K, c, A) → A(f) = 움직임 (t 초) ---------- */
const B = {
  /* 🛋️ 기본 가구 */
  bed(K, c, A, o){
    const w = o.wood || C.brown, f = col(c, o.fabric || C.plum);
    K.b(w, 1.3, .28, 2.0, 0, .14, 0); K.b(C.cream, 1.2, .16, 1.88, 0, .36, .03);
    K.b(f, 1.26, .08, 1.2, 0, .46, .38); K.b(f, 1.27, .3, .04, 0, .33, .98);
    K.b(C.cream, .85, .12, .34, 0, .5, -.7); K.b(w, 1.3, .8, .08, 0, .4, -1.0);
  },
  desk(K, c, A, o){
    const w = o.wood || C.brown, ch = o.chair || C.orange;
    K.b(w, 1.4, .06, .66, 0, .76, 0);
    [[-.64, -.28], [-.64, .28], [.64, -.28], [.64, .28]].forEach(([x, z]) => K.b(w, .05, .73, .05, x, .365, z));
    K.b(w, .42, .26, .6, .43, .56, 0);
    const s = K.sub(-.15, 0, .62, 0, .25);
    s.b(ch, .44, .05, .42, 0, .46, 0); s.b(ch, .44, .46, .05, 0, .7, .2);
    [[-.19, -.18], [-.19, .18], [.19, -.18], [.19, .18]].forEach(([x, z]) => s.b(C.dark, .04, .44, .04, x, .22, z));
  },
  lamp(K, c, A, o){
    K.c(C.dark, .14, .03, 0, .015, 0, 0, 0, 0, 12); K.c(C.gray, .018, 1.4, 0, .72, 0);
    K.ct(G(o.lamp || C.pale), .14, .22, .26, 0, 1.48, 0, 0, 0, 0, 10);
  },
  shelf(K, c, A, o){
    K.b(o.wood === C.cream ? C.brown : (o.wood || C.brown), .9, .04, .22, 0, -.12, .11);
    [C.orange, C.green, C.gold, C.plum].forEach((cc, i) => K.b(cc, .06, .22 - (i % 2) * .04, .16, -.3 + i * .07, .01 - (i % 2) * .02, .1));
    K.s(C.lg, .08, .25, -.02, .1); K.c(C.coral, .06, .1, .25, -.07, .1);
  },
  frame(K, c, A, o){
    K.b(o.wood || C.brown, .7, .7, .05, 0, 0, .025);
    K.b(col(c, C.pale), .58, .58, .02, 0, 0, .055);
    K.c(C.coral, .09, .02, .13, .12, .07, HP, 0, 0, 14);
    K.b(C.green, .58, .16, .02, 0, -.21, .068); K.b(C.lg, .3, .12, .021, -.12, -.12, .07, 0, 0, .3); K.b(C.dg, .26, .1, .021, .15, -.14, .071, 0, 0, -.25);
  },
  sofa(K, c){
    const f = col(c, C.coral);
    [[-.66, -.3], [-.66, .3], [.66, -.3], [.66, .3]].forEach(([x, z]) => K.c(C.dark, .03, .1, x, .05, z));
    K.b(f, 1.5, .3, .75, 0, .25, 0); K.b(f, 1.5, .48, .2, 0, .58, -.28);
    K.b(f, .16, .26, .75, -.67, .52, 0); K.b(f, .16, .26, .75, .67, .52, 0);
    K.b(C.cream, .58, .1, .5, -.3, .44, .06); K.b(C.cream, .58, .1, .5, .3, .44, .06);
    K.b(C.pale, .3, .26, .1, -.42, .62, -.14, -.2, 0, .12);
  },
  table(K, c, A, o){
    const w = o.wood || C.brown;
    K.b(w, .9, .05, .6, 0, .375, 0);
    [[-.38, -.23], [-.38, .23], [.38, -.23], [.38, .23]].forEach(([x, z]) => K.b(w, .05, .35, .05, x, .175, z));
    K.c(C.cream, .05, .07, .2, .43, .05); K.c(C.coral, .04, .02, -.18, .41, -.08);
  },

  /* 🎄 겨울·크리스마스 */
  xtree(K, c, A){
    K.ct(C.coral, .16, .13, .22, 0, .11, 0); K.c(C.brown, .05, .2, 0, .3, 0);
    K.k(C.dg, .42, .6, 0, .62, 0, 0, 0, 0, 9); K.k(C.lg, .34, .52, 0, .98, 0, 0, .3, 0, 9); K.k(C.dg, .24, .44, 0, 1.3, 0, 0, .6, 0, 9);
    star(K, G(C.gold), .08, 0, 1.56, 0);
    const orn = [[.28, .55, .14, C.coral], [-.22, .6, .2, C.gold], [.05, .62, -.3, C.blue], [.2, .92, .12, C.plum], [-.18, .95, -.12, C.coral], [.08, 1.22, .14, C.gold], [-.1, .8, .26, C.lilac]];
    orn.forEach(([x, y, z, cc]) => K.s(cc, .045, x, y, z, 1, 1, 1, 0, 0, 0, 1));
    const L1 = K.sub(), L2 = K.sub();
    for (let i = 0; i < 14; i++) {
      const a = i * 2.3, y = .5 + i * .065, r = .4 - i * .022;
      (i % 2 ? L1 : L2).s(G(i % 3 ? C.warm : C.pale), .025, Math.cos(a) * r, y, Math.sin(a) * r);
    }
    A(t => { const on = Math.sin(t * 3.2) > 0; L1.g.visible = on; L2.g.visible = !on || Math.sin(t * 1.3) > .6; });
  },
  gifts(K, c){
    const a = col(c, C.coral);
    [[a, .32, .26, .3, -.12, 0, .05, .2], [C.gold, .24, .2, .24, .18, 0, -.08, -.3], [C.blue, .18, .16, .18, .02, .26, 0, .5]].forEach(([cc, w, h, d, x, y, z, r]) => {
      const s = K.sub(x, y, z, 0, r);
      s.b(cc, w, h, d, 0, h / 2, 0); s.b(C.pale, w + .01, h + .01, .04, 0, h / 2, 0); s.b(C.pale, .04, h + .01, d + .01, 0, h / 2, 0);
      bow(s, C.pale, .7, 0, h + .02, 0);
    });
  },
  fireplace(K, c, A){
    K.b(C.coral, 1.3, 1.05, .5, 0, .525, 0); K.b(C.mold, 1.42, .08, .56, 0, 1.11, .02);
    for (let i = 0; i < 4; i++) K.b(C.brown, 1.302, .02, .502, 0, .2 + i * .25, 0);
    K.b(C.dark, .72, .55, .3, 0, .36, .12); K.b(C.gray, .9, .08, .14, 0, .04, .26);
    K.c(C.brown, .05, .5, -.05, .14, .14, 0, 0, HP); K.c(C.brown, .045, .45, .08, .19, .12, 0, .5, HP);
    const f = K.sub(0, .14, .14);
    const f1 = f.k(G(C.orange), .16, .36, 0, .2, 0, 0, 0, 0, 6), f2 = f.k(G(C.gold), .1, .26, .06, .16, .03, 0, .5, 0, 6), f3 = f.k(G(C.orange), .08, .2, -.1, .13, 0, 0, 0, 0, 6);
    A(t => { f1.scale.y = .36 * (1 + .18 * Math.sin(t * 9)); f2.scale.y = .26 * (1 + .25 * Math.sin(t * 11 + 1)); f3.scale.y = .2 * (1 + .3 * Math.sin(t * 13 + 2)); });
  },
  snowman(K, c){
    K.s(C.cream, .27, 0, .25, 0, 1, .92, 1, 0, 0, 0, 1); K.s(C.cream, .19, 0, .6, 0, 1, 1, 1, 0, 0, 0, 1); K.s(C.cream, .14, 0, .86, 0, 1, 1, 1, 0, 0, 0, 1);
    K.t(col(c, C.coral), .14, .045, 0, .72, 0, HP); K.b(col(c, C.coral), .07, .2, .03, .08, .62, .14, 0, 0, .2);
    K.s(C.dark, .02, -.05, .9, .12); K.s(C.dark, .02, .05, .9, .12); K.k(C.orange, .025, .12, 0, .86, .18, HP, 0, 0, 6);
    [.5, .6, .7].forEach(y => K.s(C.dark, .018, 0, y + .02, .185));
    K.c(C.dark, .13, .03, 0, .99, 0, 0, 0, 0, 14); K.c(C.dark, .09, .15, 0, 1.07, 0, 0, 0, 0, 14);
  },
  stockings(K, c){
    K.b(C.brown, .75, .03, .03, 0, .2, .02);
    [[-.24, col(c, C.coral)], [0, C.green], [.24, C.plum]].forEach(([x, cc]) => {
      K.b(C.cream, .14, .06, .06, x, .13, .04); K.b(cc, .12, .24, .05, x, -.02, .04); K.b(cc, .17, .08, .05, x + .025, -.16, .04);
    });
  },
  snowglobe(K, c, A){
    K.ct(C.brown, .08, .1, .07, 0, .035, 0, 0, 0, 0, 14); K.s('~' + C.blue, .09, 0, .15, 0, 1, 1, 1, 0, 0, 0, 2);
    K.k(C.dg, .04, .09, 0, .13, 0, 0, 0, 0, 6); K.s(C.cream, .045, 0, .09, 0, 1, .25, 1);
    const sn = K.sub(0, .15, 0);
    for (let i = 0; i < 9; i++) sn.s(C.cream, .008, Math.cos(i * 2.1) * .055, Math.sin(i * 1.7) * .05, Math.sin(i * 2.9) * .055);
    A(t => { sn.g.rotation.y = t * .8; sn.g.position.y = .15 + Math.sin(t * 1.2) * .01; });
  },
  xwreath(K, c){
    K.t(C.dg, .2, .07, 0, 0, .05); K.t(C.lg, .2, .04, 0, 0, .08, 0, 0, .4);
    [[.17, .08], [-.12, .15], [.05, -.19], [-.19, -.06], [.14, -.13]].forEach(([x, y]) => K.s(C.coral, .025, x, y, .1));
    bow(K, col(c, C.coral), 1.1, 0, -.2, .1);
  },
  sled(K, c){
    const r = col(c, C.coral);
    [-.18, .18].forEach(x => { K.b(C.gray, .03, .03, 1.0, x, .03, 0); K.t(C.gray, .09, .015, x, .1, .5, 0, HP, 0, PI); K.b(C.gray, .03, .2, .03, x, .13, -.28); K.b(C.gray, .03, .2, .03, x, .13, .28); });
    for (let i = 0; i < 5; i++) K.b(r, .46, .03, .16, 0, .25, -.38 + i * .19);
    K.b(C.brown, .02, .02, .4, 0, .3, .55, .5);
  },
  reindeer(K){
    K.s(C.brown, .22, 0, .38, 0, .8, .75, 1.2, 0, 0, 0, 1);
    [[-.1, -.15], [.1, -.15], [-.1, .15], [.1, .15]].forEach(([x, z]) => K.c(C.brown, .03, .3, x, .15, z));
    K.s(C.brown, .12, 0, .62, .2, 1, 1, 1.1, 0, 0, 0, 1); K.s(C.mold, .06, 0, .58, .3, 1, .8, 1);
    K.s(C.coral, .03, 0, .6, .36); K.s(C.dark, .018, -.05, .66, .3); K.s(C.dark, .018, .05, .66, .3);
    [-1, 1].forEach(s => { K.b(C.mold, .02, .14, .02, s * .06, .78, .18, 0, 0, -s * .4); K.b(C.mold, .02, .07, .02, s * .1, .82, .18, 0, 0, s * .5); K.s(C.brown, .03, s * .1, .68, .16, 1, .5, .4); });
    K.t(C.coral, .07, .02, 0, .52, .18, HP);
  },
  ginger(K){
    K.b(C.brown, .24, .16, .22, 0, .08, 0);
    K.b(C.cream, .26, .03, .16, 0, .2, -.055, PI / 4.5); K.b(C.cream, .26, .03, .16, 0, .2, .055, -PI / 4.5);
    K.b(C.cream, .06, .09, .01, 0, .045, .111); K.b(C.pale, .05, .05, .01, -.07, .1, .111); K.b(C.pale, .05, .05, .01, .07, .1, .111);
    [-.09, -.03, .03, .09].forEach((x, i) => K.s([C.coral, C.lg, C.blue, C.gold][i], .012, x, .17, .12));
    K.c(C.cream, .17, .015, 0, .0075, 0, 0, 0, 0, 14);
  },
  garland(K, c, A){
    const n = 7, L1 = K.sub(), L2 = K.sub();
    for (let i = 0; i < n; i++) {
      const x = -.6 + i * .2, y = .12 - Math.sin(i / (n - 1) * PI) * .16;
      K.b(C.gray, .2, .008, .008, x + .1, y - .02, .02, 0, 0, i < n / 2 ? -.35 : .35);
      const s = (i % 2 ? L1 : L2).sub(x, y - .08, .03);
      [0, PI / 3, -PI / 3].forEach(a => s.b(G(C.pale), .11, .014, .01, 0, 0, 0, 0, 0, a));
    }
    A(t => { const k = Math.sin(t * 2.4); L1.g.visible = k > -.6; L2.g.visible = k < .6; });
  },
  xbell(K, c, A){
    K.b(C.brown, .04, .04, .12, 0, .2, .06);
    const s = K.sub(0, .2, .1);
    s.b(C.gray, .01, .1, .01, 0, -.05, 0); s.ct(C.gold, .05, .14, .18, 0, -.2, 0, 0, 0, 0, 12); s.s(C.gold, .05, 0, -.11, 0); s.s(C.brown, .025, 0, -.3, 0);
    bow(s, col(c, C.coral), 1.1, 0, -.02, .02);
    A(t => { s.g.rotation.z = Math.sin(t * 2.2) * .22; });
  },
  cocoa(K, c){
    K.c(col(c, C.coral), .055, .11, 0, .055, 0, 0, 0, 0, 14); K.c(C.brown, .048, .005, 0, .11, 0, 0, 0, 0, 14);
    K.b(C.cream, .025, .02, .025, .015, .118, .01, .3, .5); K.b(C.cream, .025, .02, .025, -.02, .118, -.01, .2, 1);
    K.t(col(c, C.coral), .03, .01, .06, .06, 0);
  },

  /* 🎀 러블리·키치 */
  hsofa(K, c){
    const f = col(c, C.coral);
    K.b(f, 1.5, .38, .72, 0, .25, .02);
    [[-.68, -.28], [-.68, .3], [.68, -.28], [.68, .3]].forEach(([x, z]) => K.s(C.gold, .045, x, .04, z));
    heart(K, f, 1.55, 0, .74, -.3, .2);
    K.b(C.pale, .62, .1, .52, -.32, .48, .08); K.b(C.pale, .62, .1, .52, .32, .48, .08);
    heart(K, C.pale, .35, -.32, .68, -.16, .08); heart(K, C.cream, .3, .38, .66, -.16, .08);
  },
  canopy(K, c){
    const f = col(c, C.peach);
    [[-.7, -1.0], [.7, -1.0], [-.7, 1.0], [.7, 1.0]].forEach(([x, z]) => K.c(C.cream, .025, 2.1, x, 1.05, z, 0, 0, 0, 8));
    K.b(C.cream, 1.44, .04, .04, 0, 2.1, -1.0); K.b(C.cream, 1.44, .04, .04, 0, 2.1, 1.0); K.b(C.cream, .04, .04, 2.04, -.7, 2.1, 0); K.b(C.cream, .04, .04, 2.04, .7, 2.1, 0);
    K.b(f, 1.48, .16, .02, 0, 2.02, 1.01); K.b(f, 1.48, .16, .02, 0, 2.02, -1.01); K.b(f, .02, .16, 2.04, -.71, 2.02, 0); K.b(f, .02, .16, 2.04, .71, 2.02, 0);
    [[-.62, 1.0], [.62, 1.0]].forEach(([x, z]) => K.b('~' + C.pale, .2, 1.85, .02, x, 1.08, z));
    K.b('~' + C.pale, .02, 1.85, 1.9, -.72, 1.08, 0);
    [-.5, -.17, .17, .5].forEach(x => K.s(G(C.pale), .02, x, 1.92, 1.02));
  },
  hmirror(K, c){
    heart(K, col(c, C.gold), .8, 0, 0, .02, .04);
    heart(K, '~' + C.blue, .66, 0, .01, .05, .02);
    K.s(G(C.pale), .012, .14, .14, .07); K.s(G(C.pale), .01, -.16, -.02, .07);
  },
  ribbon(K, c){
    const f = col(c, C.coral);
    K.s(f, .17, 0, .1, 0, 1.15, .55, .85, 0, 0, 0, 1);
    bow(K, C.pale, 1.1, 0, .16, .1);
  },
  bunny(K, c){
    const f = col(c, C.cream);
    K.s(f, .17, 0, .17, 0, 1, 1.05, .9, 0, 0, 0, 1); K.s(f, .14, 0, .44, .02, 1, .95, .95, 0, 0, 0, 1);
    [-1, 1].forEach(s => { K.s(f, .045, s * .06, .66, 0, .8, 2.7, .55, 0, 0, s * -.15); K.s(C.peach, .025, s * .062, .66, .02, .7, 2.6, .4, 0, 0, s * -.15); K.s(f, .055, s * .1, .05, .1, 1, .7, 1.4); K.s(C.coral, .022, s * .08, .41, .13, 1, .6, .4); });
    K.s(C.dark, .018, -.05, .47, .13); K.s(C.dark, .018, .05, .47, .13); K.s(C.coral, .012, 0, .43, .14);
  },
  neonheart(K, c, A){
    const f = G(col(c, C.coral));
    K.b(C.dark, .62, .56, .02, 0, 0, .01);
    const s = K.sub(0, 0, .04);
    s.t(f, .12, .018, -.12, .09, 0, 0, 0, 0, PI * 1.05); s.t(f, .12, .018, .12, .09, 0, 0, 0, -.05, PI * 1.05);
    s.b(f, .036, .31, .036, -.11, -.1, 0, 0, 0, .78); s.b(f, .036, .31, .036, .11, -.1, 0, 0, 0, -.78);
    A(t => { const k = (t * 1.3) % 4; s.g.visible = !(k > 3.2 && k < 3.35) && !(k > 3.5 && k < 3.6); });
  },
  starlights(K, c, A){
    const L1 = K.sub(), L2 = K.sub();
    for (let i = 0; i < 7; i++) {
      const x = -.6 + i * .2, y = .1 - Math.sin(i / 6 * PI) * .14;
      K.b(C.gray, .2, .006, .006, x + .1, y + .03, .015, 0, 0, i < 3 ? -.3 : .3);
      star((i % 2 ? L1 : L2), G(i % 3 ? C.gold : C.pale), .05, x, y - .03, .03);
    }
    A(t => { const k = Math.sin(t * 2.8); L1.g.visible = k > -.7; L2.g.visible = k < .7; });
  },
  dessert(K, c){
    const f = col(c, C.peach);
    K.b(f, .85, .04, .45, 0, .45, 0); K.b(f, .85, .04, .45, 0, .85, 0); K.b(f, .85, .04, .45, 0, .12, 0);
    [[-.4, -.2], [.4, -.2], [-.4, .2], [.4, .2]].forEach(([x, z]) => K.c(C.cream, .015, .85, x, .48, z));
    [[-.32, .2], [.32, .2]].forEach(([x, z]) => K.t(C.dark, .06, .02, x, .06, z, 0, HP));
    K.c(C.cream, .13, .1, -.18, .92, 0, 0, 0, 0, 16); K.c(C.pale, .13, .03, -.18, .985, 0, 0, 0, 0, 16); K.s(C.coral, .025, -.18, 1.01, 0);
    [[.12, 0, C.lilac], [.22, .08, C.lg], [.26, -.08, C.peach], [.16, .12, C.coral]].forEach(([x, z, cc]) => { K.s(cc, .04, x, .9, z, 1, .45, 1); K.s(cc, .04, x, .93, z, 1, .45, 1); });
    [[-.2, -.06], [0, .05], [.2, -.05]].forEach(([x, z], i) => { K.ct([C.gold, C.coral, C.blue][i], .05, .04, .07, x, .5, z, 0, 0, 0, 8); K.s(C.pale, .05, x, .56, z, 1, .7, 1); });
  },
  farch(K){
    [-.68, .68].forEach(x => { K.c(C.cream, .04, 1.3, x, .65, 0); K.b(C.lg, .14, .1, .14, x, .05, 0); });
    K.t(C.cream, .68, .035, 0, 1.3, 0, 0, 0, 0, PI);
    for (let i = 0; i <= 14; i++) {
      const a = i / 14 * PI, x = Math.cos(a) * .68, y = 1.3 + Math.sin(a) * .68;
      leaf(K, i % 2 ? C.lg : C.dg, .08, x, y, .04, 0, 0, a);
      if (i % 2 === 0) flower(K, [C.coral, C.pale, C.peach, C.plum][i / 2 % 4], x, y, .07, 1.2);
    }
    [.3, .6, .95].forEach((y, i) => { flower(K, [C.pale, C.coral, C.peach][i], -.68, y, .06, 1.1); flower(K, [C.coral, C.peach, C.pale][i], .68, y + .1, .06, 1.1); });
  },
  balloons(K, c, A){
    K.c(C.gray, .05, .05, 0, .025, 0, 0, 0, 0, 10);
    const bs = [[col(c, C.coral), -.12, 1.45, 0], [C.pale, .14, 1.55, .05], [C.peach, 0, 1.3, -.1]].map(([cc, x, y, z]) => {
      const s = K.sub(x, y, z); s.g.userData.y0 = y;
      s.s(cc, .1, -.055, .04, 0, 1, 1, .8, 0, 0, 0, 1); s.s(cc, .1, .055, .04, 0, 1, 1, .8, 0, 0, 0, 1); s.k(cc, .14, .18, 0, -.08, 0, PI, 0, 0, 10);
      K.b(C.gray, .006, y - .2, .006, x / 2, (y - .2) / 2 + .05, z / 2, z * .2, 0, -x * .25);
      return s;
    });
    A(t => bs.forEach((s, i) => { s.g.position.y = s.g.userData.y0 + Math.sin(t * 1.4 + i * 2) * .035; s.g.rotation.z = Math.sin(t * 1.1 + i) * .08; }));
  },
  cloudlamp(K){
    K.b(C.gray, .008, .3, .008, 0, -.15, 0);
    [[0, 0, .16], [-.17, -.04, .12], [.18, -.03, .13], [-.06, .07, .12], [.08, .06, .11]].forEach(([x, y, r]) => K.s(G(C.pale), r, x, -.42 + y, 0, 1, .85, .8, 0, 0, 0, 1));
  },
  musicbox(K, c, A){
    K.c(col(c, C.gold), .14, .06, 0, .03, 0, 0, 0, 0, 16); K.c(C.cream, .02, .26, 0, .17, 0);
    K.k(C.coral, .15, .08, 0, .33, 0, 0, 0, 0, 12); K.s(C.gold, .02, 0, .38, 0);
    const r = K.sub(0, 0, 0);
    [0, 1, 2].forEach(i => { const a = i / 3 * PI * 2, x = Math.cos(a) * .09, z = Math.sin(a) * .09; r.c(C.gold, .005, .24, x, .17, z); r.b([C.pale, C.lilac, C.peach][i], .03, .04, .07, x, .14, z, 0, -a); r.s([C.pale, C.lilac, C.peach][i], .016, x, .17, z + .03); });
    A(t => { r.g.rotation.y = t * .9; r.g.children.forEach((m, i) => { if (i % 3 === 1) m.position.y = .14 + Math.sin(t * 3 + i) * .02; }); });
  },
  bowchair(K, c){
    const f = col(c, C.peach);
    K.b(f, .5, .07, .48, 0, .46, 0); K.b(C.cream, .46, .05, .44, 0, .5, .01);
    [[-.21, -.2], [-.21, .2], [.21, -.2], [.21, .2]].forEach(([x, z]) => K.c(C.gold, .02, .44, x, .22, z));
    K.b(f, .5, .42, .06, 0, .72, -.22); bow(K, C.coral, 2.2, 0, .95, -.2);
  },

  /* ☕ 카페·감성 */
  ctable(K, c){
    K.c(col(c, C.cream), .4, .04, 0, .72, 0, 0, 0, 0, 20); K.c(C.dark, .03, .7, 0, .36, 0); K.c(C.dark, .2, .03, 0, .015, 0, 0, 0, 0, 16);
    K.c(C.cream, .04, .1, .12, .79, .06); K.c(C.brown, .035, .004, .12, .84, .06);
  },
  espresso(K){
    K.b(C.brown, 1.4, .92, .55, 0, .46, 0); K.b(C.mold, 1.46, .06, .6, 0, .95, .01); K.b(C.dark, 1.3, .04, .02, 0, .3, .28);
    for (let i = 0; i < 3; i++) K.b(C.brown, .01, .7, .02, -.45 + i * .45, .45, .28);
    const m = K.sub(-.35, .98, -.05);
    m.b(C.gray, .44, .36, .34, 0, .18, 0); m.b(C.dark, .4, .06, .3, 0, .38, 0); m.b(C.dark, .3, .05, .12, 0, .23, .19);
    m.c(C.dark, .03, .06, -.07, .16, .2); m.c(C.dark, .03, .06, .07, .16, .2); m.c(C.gold, .03, .03, .14, .3, .175, HP, 0, 0, 10);
    m.c(C.cream, .03, .05, -.07, .03, .2, 0, 0, 0, 10); m.c(C.cream, .03, .05, .07, .03, .2, 0, 0, 0, 10);
    K.c(C.cream, .08, .02, .25, 1.0, 0); [[.2, -.02], [.3, .03]].forEach(([x, z]) => K.c(C.peach, .035, .06, x, 1.04, z));
    K.c('~' + C.mold, .08, .24, .5, 1.1, -.1, 0, 0, 0, 12); K.c(C.brown, .075, .12, .5, 1.04, -.1, 0, 0, 0, 12);
  },
  cupshelf(K){
    K.b(C.brown, .9, .03, .22, 0, -.2, .11); K.b(C.brown, .9, .03, .22, 0, .12, .11);
    [[-.3, C.cream], [-.15, C.coral], [0, C.lg], [.15, C.gold], [.3, C.blue]].forEach(([x, cc]) => { K.c(cc, .045, .09, x, -.14, .1); K.t(cc, .025, .008, x + .05, -.14, .1); });
    K.s(C.peach, .09, -.2, .21, .1, 1, .85, 1); K.c(C.peach, .012, .1, -.1, .22, .1, 0, 0, -1); K.s(C.gold, .015, -.2, .29, .1);
    [.1, .22, .32].forEach((x, i) => K.c([C.plum, C.dg, C.coral][i], .04, .14, x, .2, .1, 0, 0, 0, 8));
  },
  pendant(K, c){
    K.b(C.dark, .008, .4, .008, 0, -.2, 0); K.c(C.dark, .03, .04, 0, -.41, 0);
    K.ct(col(c, C.dark), .06, .22, .2, 0, -.52, 0, 0, 0, 0, 16); K.s(G(C.warm), .06, 0, -.6, 0);
  },
  radio(K, c){
    const f = col(c, C.coral);
    K.b(f, .4, .22, .16, 0, .12, 0); K.c(C.dark, .07, .02, -.09, .12, .081, HP, 0, 0, 16); K.c(C.cream, .045, .021, -.09, .12, .082, HP, 0, 0, 16);
    K.b(C.pale, .14, .06, .01, .1, .16, .082); K.c(C.gold, .022, .03, .07, .07, .085, HP, 0, 0, 10); K.c(C.gold, .022, .03, .14, .07, .085, HP, 0, 0, 10);
    K.b(C.gray, .008, .3, .008, .15, .36, -.04, 0, 0, -.35); K.b(C.dark, .3, .02, .02, 0, .245, 0);
  },
  turntable(K, c, A){
    K.b(C.brown, .75, .6, .45, 0, .3, 0); K.b(C.dark, .65, .5, .02, 0, .3, .225);
    [-.2, -.1, 0, .1, .2].forEach((x, i) => K.c([C.dark, C.plum, C.dark, C.coral, C.dark][i], .2, .02, x, .3, .2, 0, 0, HP, 16));
    K.b(C.gray, .62, .1, .42, 0, .65, 0); K.b(C.dark, .62, .015, .42, 0, .7, 0);
    const p = K.sub(-.08, .71, 0);
    p.c(C.dark, .17, .015, 0, 0, 0, 0, 0, 0, 24); p.c(C.coral, .05, .017, 0, 0, 0, 0, 0, 0, 16); p.b(C.cream, .02, .018, .06, .025, 0, 0);
    K.c(C.gray, .02, .05, .2, .73, -.12); K.b(C.gray, .015, .015, .24, .16, .76, -.03, 0, .45);
    A(t => { p.g.rotation.y = -t * 3.5; });
  },
  bookshelf(K){
    K.b(C.brown, 1.1, 1.95, .04, 0, .975, -.155); K.b(C.brown, .04, 1.95, .35, -.53, .975, 0); K.b(C.brown, .04, 1.95, .35, .53, .975, 0);
    const cols = [C.orange, C.green, C.gold, C.plum, C.coral, C.blue, C.cream, C.dg, C.lilac, C.peach];
    for (let s = 0; s < 5; s++) {
      const y = .02 + s * .47; K.b(C.brown, 1.06, .04, .35, 0, y, 0);
      if (s === 4) continue;
      let x = -.48, i = s * 3;
      while (x < .44) {
        const w = .05 + ((i * 7) % 4) * .015, h = .26 + ((i * 5) % 4) * .04;
        if ((i * 11) % 9 === 4 && x > -.2) { K.s(C.lg, .08, x + .07, y + .1, 0, 1, .9, 1); K.c(C.coral, .06, .08, x + .07, y + .06, 0); x += .2; i++; continue; }
        K.b(cols[i % cols.length], w, h, .24, x + w / 2, y + .02 + h / 2, 0, 0, 0, (i % 6 === 5) ? .2 : 0);
        x += w + .006; i++;
      }
    }
  },
  rattan(K){
    K.s(C.mold, .36, 0, .55, 0, 1, .95, 1, 0, 0, 0, 1);
    K.s(C.brown, .33, 0, .58, .08, 1, .9, 1, 0, 0, 0, 1);
    K.b(C.cream, .44, .1, .4, 0, .4, .1); K.s(C.coral, .12, 0, .55, -.08, 1.2, .9, .5);
    K.c(C.dark, .03, .3, 0, .15, 0); K.c(C.dark, .2, .03, 0, .015, 0, 0, 0, 0, 14);
  },
  menuboard(K){
    K.b(C.brown, .6, .8, .03, 0, 0, .015); K.b(C.dark, .52, .72, .02, 0, 0, .035);
    [.26, .18, .08, -.02, -.12].forEach((y, i) => K.b(C.cream, [.3, .2, .34, .24, .3][i], .02, .005, -.04 + (i % 2) * .03, y, .047));
    K.c(C.cream, .05, .006, .14, -.25, .047, HP, 0, 0, 12); K.t(C.cream, .02, .006, .2, -.25, .047); K.b(C.gold, .02, .02, .005, -.18, -.25, .047);
  },
  showcase(K){
    K.b(C.cream, 1.0, .7, .55, 0, .35, 0); K.b(C.brown, 1.02, .05, .57, 0, .72, 0);
    K.b('~' + C.blue, .96, .42, .5, 0, .95, 0); K.b(C.brown, 1.0, .03, .55, 0, 1.17, 0); K.b(G(C.pale), .9, .015, .03, 0, 1.15, .2);
    [[-.3, C.coral], [0, C.cream], [.3, C.lilac]].forEach(([x, cc]) => { K.c(cc, .1, .1, x, .8, 0, 0, 0, 0, 14); K.c(C.pale, .1, .025, x, .862, 0, 0, 0, 0, 14); K.s(C.coral, .02, x, .89, 0); });
    K.b(C.peach, .1, .08, .12, -.15, .79, .12); K.b(C.gold, .1, .08, .12, .15, .79, .12);
  },
  candlewarm(K){
    K.c(C.gold, .07, .02, 0, .01, 0, 0, 0, 0, 14); K.c(C.gold, .01, .38, .04, .2, 0);
    K.ct(G(C.warm), .05, .09, .09, 0, .36, 0, 0, 0, 0, 12);
    K.c('~' + C.pale, .05, .08, 0, .06, 0, 0, 0, 0, 12); K.c(C.pale, .045, .05, 0, .045, 0, 0, 0, 0, 12);
  },
  monstera(K){
    K.ct(C.cream, .18, .15, .3, 0, .15, 0, 0, 0, 0, 12);
    [[0, .5, .1, 0, .2], [1.2, .65, .2, .4, -.2], [2.4, .55, .18, -.3, .3], [3.6, .8, .2, .2, .1], [4.8, .7, .19, -.2, -.3]].forEach(([a, h, r, tx, tz]) => {
      const x = Math.cos(a) * .2, z = Math.sin(a) * .2;
      K.c(C.dg, .012, h, x / 2, .3 + h / 2, z / 2, tz, 0, tx);
      leaf(K, a < 2 ? C.dg : C.lg, r, x, .3 + h, z, .6 * Math.sin(a), a, .5 * Math.cos(a));
    });
  },
  dripset(K){
    K.c('~' + C.mold, .06, .12, -.05, .06, 0, 0, 0, 0, 12); K.c(C.brown, .055, .04, -.05, .025, 0, 0, 0, 0, 12);
    K.ct(C.cream, .07, .025, .08, -.05, .16, 0, 0, 0, 0, 12);
    K.s(C.gray, .06, .09, .07, 0, 1, .9, 1); K.c(C.gray, .008, .12, .14, .12, 0, 0, 0, -.9); K.t(C.dark, .03, .008, .06, .14, 0, 0, 0, HP, PI);
  },

  /* 🎮 게이머·덕질 */
  gchair(K, c){
    const f = col(c, C.coral);
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; K.b(C.dark, .3, .03, .04, Math.cos(a) * .15, .06, Math.sin(a) * .15, 0, -a); K.s(C.dark, .03, Math.cos(a) * .3, .03, Math.sin(a) * .3); }
    K.c(C.gray, .03, .35, 0, .25, 0);
    K.b(C.dark, .52, .1, .5, 0, .47, 0); K.b(f, .3, .102, .46, 0, .47, 0);
    K.b(C.dark, .5, .78, .1, 0, .9, -.24, -.12); K.b(f, .16, .7, .102, 0, .9, -.235, -.12); K.b(C.dark, .3, .14, .12, 0, 1.24, -.27, -.12);
    [-1, 1].forEach(s => { K.b(C.dark, .05, .2, .05, s * .27, .6, 0); K.b(C.dark, .08, .03, .26, s * .27, .71, 0); });
  },
  gdesk(K, c, A){
    K.b(C.dark, 1.5, .05, .7, 0, .74, 0);
    [-.68, .68].forEach(x => { K.b(C.dark, .08, .72, .5, x, .36, 0); });
    const rgb = [];
    for (let i = 0; i < 6; i++) rgb.push(own(K.b(G(C.gold), .245, .02, .02, -.62 + i * .248, .71, .35), rgbMat(i / 6)));
    [[-.3, 0], [.3, .25]].forEach(([x, ry]) => {
      const m = K.sub(x, .77, -.18, 0, -ry * .6);
      m.b(C.dark, .03, .2, .03, 0, .1, 0); m.b(C.dark, .18, .02, .12, 0, .01, 0);
      m.b(C.dark, .56, .34, .03, 0, .34, 0); m.b(G(C.blue), .52, .3, .005, 0, .34, .017);
      m.b(G(C.lilac), .2, .03, .006, -.08, .42, .021); m.b(G(C.pale), .3, .02, .006, .02, .3, .021); m.b(G(C.coral), .12, .1, .006, .15, .38, .021);
    });
    K.b(C.dark, .45, .02, .15, -.05, .78, .15); K.b(C.dark, .08, .02, .1, .35, .78, .17);
    A(t => rgbTick(rgb, t, .35));
  },
  arcade(K, c, A){
    const f = col(c, C.plum);
    K.b(f, .7, 1.0, .7, 0, .5, 0); K.b(f, .7, .75, .4, 0, 1.37, -.15);
    K.b(C.dark, .62, .52, .05, 0, 1.25, .07, -.25);
    const scr = K.b(G(C.blue), .54, .44, .01, 0, 1.25, .1, -.25);
    K.b(C.dark, .7, .12, .35, 0, 1.0, .25, .2); K.s(C.coral, .04, -.15, 1.1, .3); K.c(C.dark, .012, .08, -.15, 1.06, .3);
    [[.05, C.gold], [.14, C.lg], [.23, C.coral]].forEach(([x, cc]) => K.c(cc, .03, .03, x, 1.07, .28, .2, 0, 0, 10));
    K.b(G(C.orange), .66, .14, .04, 0, 1.68, .06); K.b(C.dark, .2, .05, .02, 0, .3, .36);
    const dot = K.s(G(C.gold), .025, 0, 1.25, .115);
    const en = K.b(G(C.coral), .05, .05, .01, .1, 1.3, .115, -.25);
    A(t => { dot.position.x = Math.sin(t * 1.7) * .2; dot.position.y = 1.2 + Math.abs(Math.sin(t * 3.1)) * .12; en.position.x = Math.cos(t * .9) * .18; scr.visible = true; });
  },
  beanbag(K, c){
    const f = col(c, C.lg);
    K.s(f, .4, 0, .27, 0, 1, .7, 1, 0, 0, 0, 1); K.s(f, .3, 0, .38, -.12, 1, .85, .8, -.3, 0, 0, 1);
    K.s(C.pale, .09, 0, .5, .12, 1, .3, 1);
  },
  rgbbar(K, c, A){
    K.b(C.dark, 1.2, .06, .03, 0, 0, .015);
    const rgb = [];
    for (let i = 0; i < 8; i++) rgb.push(own(K.b(G(C.gold), .145, .035, .015, -.525 + i * .15, 0, .035), rgbMat(i / 8)));
    A(t => rgbTick(rgb, t, .45));
  },
  figshelf(K){
    K.b(C.dark, .9, .06, .35, 0, .03, 0); K.b(C.dark, .9, .06, .35, 0, 1.67, 0); K.b(C.dark, .9, 1.7, .03, 0, .85, -.16);
    K.b(C.dark, .03, 1.7, .35, -.44, .85, 0); K.b(C.dark, .03, 1.7, .35, .44, .85, 0); K.b('~' + C.blue, .86, 1.6, .01, 0, .86, .17);
    K.b(G(C.pale), .8, .015, .03, 0, 1.62, .1);
    [.42, .82, 1.22].forEach((y, s) => {
      K.b('~' + C.pale, .84, .02, .32, 0, y, 0);
      [-.28, 0, .28].forEach((x, i) => {
        const k = (s * 3 + i) % 4, cc = [C.coral, C.blue, C.gold, C.lg, C.lilac, C.orange][(s * 3 + i) % 6];
        if (k === 0) { K.b(cc, .09, .1, .07, x, y + .06, 0); K.s(C.cream, .045, x, y + .15, 0); K.s(G(C.blue), .01, x - .015, y + .155, .04); K.s(G(C.blue), .01, x + .015, y + .155, .04); }
        else if (k === 1) { star(K, cc, .07, x, y + .1, 0); K.c(C.dark, .03, .03, x, y + .025, 0); }
        else if (k === 2) { K.s(cc, .07, x, y + .07, 0, 1, .85, 1); K.s(C.dark, .012, x - .025, y + .09, .06); K.s(C.dark, .012, x + .025, y + .09, .06); }
        else { K.k(cc, .05, .16, x, y + .09, 0, 0, 0, 0, 6); K.s(C.pale, .03, x, y + .18, 0); }
      });
    });
  },
  poster(K, c){
    K.b(C.dark, .55, .75, .02, 0, 0, .01); K.b(col(c, C.indigo), .5, .7, .01, 0, 0, .025);
    K.c(C.gold, .12, .01, .08, .14, .03, HP, 0, 0, 18); K.k(C.coral, .14, .2, -.1, -.08, .03, 0, 0, 0, 3);
    [0, 1, 2].forEach(i => K.b([C.lilac, C.peach, C.lg][i], .4, .03, .005, 0, -.22 - i * .05, .031));
    K.b(C.pale, .02, .3, .005, .18, .05, .031);
  },
  claw(K, c, A){
    const f = col(c, C.coral);
    K.b(f, .8, .85, .8, 0, .425, 0); K.b(C.dark, .2, .2, .02, .2, .55, .41); K.b(C.dark, .5, .05, .2, -.1, .85, .32);
    K.s(C.gold, .03, -.2, .92, .32); K.c(C.dark, .01, .06, -.2, .88, .32);
    K.b('~' + C.blue, .78, .8, .78, 0, 1.27, 0); K.b(f, .82, .12, .82, 0, 1.73, 0); K.b(G(C.gold), .5, .08, .02, 0, 1.73, .415);
    [[-.2, -.15, C.lilac], [.1, -.2, C.pale], [.2, .15, C.lg], [-.15, .18, C.peach], [0, 0, C.blue], [-.25, .05, C.gold], [.25, -.05, C.coral]].forEach(([x, z, cc], i) => K.s(cc, .09, x, .92 + (i % 2) * .05, z, 1, .9, 1));
    K.b(C.gray, .7, .02, .02, 0, 1.64, 0);
    const cl = K.sub(0, 1.62, 0);
    const rope = cl.b(C.gray, .008, .3, .008, 0, -.15, 0);
    const h = cl.sub(0, -.3, 0); [0, 2.1, 4.2].forEach(a => h.b(C.gold, .015, .1, .015, Math.cos(a) * .03, -.05, Math.sin(a) * .03, Math.sin(a) * .4, 0, -Math.cos(a) * .4)); h.s(C.gold, .03, 0, 0, 0);
    A(t => { cl.g.position.x = Math.sin(t * .7) * .26; const d = .22 + Math.max(0, Math.sin(t * 1.4)) * .25; rope.scale.y = d; rope.position.y = -d / 2; h.g.position.y = -d; });
  },
  headset(K, c){
    K.c(C.dark, .07, .02, 0, .01, 0, 0, 0, 0, 14); K.c(C.gray, .01, .25, 0, .13, 0); K.b(C.gray, .08, .015, .02, 0, .26, 0);
    const f = col(c, C.lg);
    K.t(C.dark, .09, .015, 0, .28, 0, 0, 0, 0, PI); K.c(f, .045, .035, -.09, .22, 0, 0, 0, HP, 12); K.c(f, .045, .035, .09, .22, 0, 0, 0, HP, 12);
  },
  retrotv(K, c, A){
    [[-.25, -.15], [.25, -.15], [-.25, .15], [.25, .15]].forEach(([x, z]) => K.c(C.brown, .02, .3, x, .15, z, z * .3, 0, -x * .3));
    K.b(C.brown, .7, .55, .5, 0, .58, 0); K.b(C.cream, .5, .4, .02, -.05, .6, .25);
    const s1 = K.b(G(C.blue), .44, .34, .01, -.05, .6, .262), s2 = K.b(G(C.lilac), .44, .06, .012, -.05, .6, .264);
    K.c(C.gold, .025, .03, .27, .7, .25, HP, 0, 0, 10); K.c(C.gold, .025, .03, .27, .6, .25, HP, 0, 0, 10);
    K.b(C.gray, .01, .3, .01, -.06, .98, 0, 0, 0, .4); K.b(C.gray, .01, .3, .01, .06, .98, 0, 0, 0, -.4);
    A(t => { s2.position.y = .45 + ((t * .35) % 1) * .3; s1.visible = Math.sin(t * 17) > -.95; });
  },
  keyboard(K, c, A){
    K.b(C.dark, .45, .03, .16, 0, .015, 0);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 10; i++) K.b(C.mold, .03, .015, .028, -.19 + i * .042, .037, -.055 + r * .037);
    K.b(C.mold, .2, .015, .028, 0, .037, .07);
    const rgb = [own(K.b(G(C.gold), .45, .006, .01, 0, .004, .085), rgbMat(0)), own(K.b(G(C.gold), .01, .006, .16, -.23, .004, 0), rgbMat(.3)), own(K.b(G(C.gold), .01, .006, .16, .23, .004, 0), rgbMat(.6))];
    A(t => rgbTick(rgb, t, .5));
  },
  rocket(K, c){
    const f = col(c, C.coral);
    K.c(C.dark, .06, .02, 0, .01, 0, 0, 0, 0, 12); K.c(C.gray, .008, .08, 0, .05, 0);
    K.c(C.cream, .05, .26, 0, .22, 0, 0, 0, 0, 12); K.k(f, .05, .12, 0, .41, 0, 0, 0, 0, 12);
    K.s(C.blue, .02, 0, .27, .045); [0, 2.1, 4.2].forEach(a => K.b(f, .01, .08, .05, Math.cos(a) * .05, .12, Math.sin(a) * .05, 0, -a));
    K.k(G(C.orange), .03, .06, 0, .06, 0, PI, 0, 0, 8);
  },
  gacha(K, c){
    const f = col(c, C.coral);
    K.b(f, .45, .7, .42, 0, .35, 0); K.b(C.dark, .14, .1, .02, 0, .2, .21); K.c(C.gold, .05, .04, 0, .45, .21, HP, 0, 0, 12); K.b(C.cream, .02, .07, .02, 0, .45, .235);
    K.c(f, .2, .04, 0, .72, 0, 0, 0, 0, 16); K.s('~' + C.pale, .22, 0, .92, 0, 1, 1, 1, 0, 0, 0, 2); K.c(f, .06, .05, 0, 1.15, 0, 0, 0, 0, 12);
    [[-.08, .82, .05, C.lg], [.08, .83, -.06, C.gold], [0, .84, .1, C.blue], [-.1, .9, -.08, C.plum], [.1, .92, .07, C.coral], [0, .98, 0, C.lilac], [.04, .8, -.12, C.peach]].forEach(([x, y, z, cc]) => K.s(cc, .05, x, y, z, 1, 1, 1, 0, 0, 0, 1));
  },

  /* 🌿 식물·정원 */
  olive(K){
    K.ct(C.coral, .22, .17, .34, 0, .17, 0, 0, 0, 0, 12); K.c(C.brown, .2, .02, 0, .33, 0, 0, 0, 0, 12);
    K.c(C.brown, .035, .9, 0, .75, 0, 0, 0, .05); K.c(C.brown, .02, .4, .1, 1.05, 0, 0, 0, -.5);
    [[0, 1.45, 0, .28], [.2, 1.3, .1, .2], [-.18, 1.32, -.06, .22], [.06, 1.62, -.05, .2], [-.05, 1.25, .18, .18]].forEach(([x, y, z, r], i) => K.s(i % 2 ? C.green : C.lg, r, x, y, z, 1, .8, 1, 0, 0, 0, 1));
  },
  cactus(K){
    K.ct(C.coral, .07, .055, .1, 0, .05, 0, 0, 0, 0, 10); K.c(C.brown, .065, .01, 0, .1, 0, 0, 0, 0, 10);
    K.c(C.lg, .04, .16, 0, .18, 0, 0, 0, 0, 8); K.s(C.lg, .04, 0, .26, 0); K.c(C.lg, .022, .07, .05, .2, 0, 0, 0, HP, 8); K.c(C.lg, .02, .06, .07, .24, 0, 0, 0, 0, 8);
    flower(K, C.coral, 0, .305, 0, .4);
  },
  hangplant(K){
    [0, 2.1, 4.2].forEach(a => K.b(C.cream, .006, .42, .006, Math.cos(a) * .05, -.2, Math.sin(a) * .05, Math.sin(a) * .12, 0, -Math.cos(a) * .12));
    K.ct(C.cream, .13, .1, .14, 0, -.47, 0, 0, 0, 0, 12); K.s(C.lg, .12, 0, -.38, 0, 1, .5, 1);
    for (let s = 0; s < 5; s++) { const a = s * 1.25; for (let i = 0; i < 4; i++) K.s(i % 2 ? C.dg : C.lg, .035, Math.cos(a) * (.13 + i * .015), -.45 - i * .08, Math.sin(a) * (.13 + i * .015), 1, .6, 1); }
  },
  veggie(K){
    K.b(C.brown, 1.0, .35, .5, 0, .175, 0); K.b(C.dark, .94, .04, .44, 0, .34, 0);
    for (let i = 0; i < 4; i++) K.b(C.mold, .01, .3, .01, -.45 + i * .3, .17, .251);
    [-.35, -.22].forEach(x => [-.1, .1].forEach(z => { K.k(C.orange, .03, .08, x, .35, z, PI, 0, 0, 6); K.k(C.lg, .04, .12, x, .43, z, 0, 0, 0, 5); }));
    [0, .14].forEach(x => K.s(C.lg, .09, x, .4, 0, 1, .7, 1, 0, 0, 0, 1));
    K.c(C.brown, .01, .4, .36, .5, 0); [[.3, .48, .05], [.4, .56, -.04], [.33, .62, .03]].forEach(([x, y, z]) => K.s(C.coral, .035, x, y, z)); K.s(C.lg, .06, .36, .55, 0, 1, 1.4, 1);
  },
  gbench(K, c){
    const f = col(c, C.brown);
    for (let i = 0; i < 3; i++) K.b(f, 1.3, .035, .1, 0, .45, -.13 + i * .13);
    for (let i = 0; i < 2; i++) K.b(f, 1.3, .08, .03, 0, .65 + i * .12, -.22, -.1);
    [-.56, .56].forEach(x => { K.b(C.dark, .04, .45, .04, x, .225, .15); K.b(C.dark, .04, .85, .04, x, .42, -.2, -.1); K.t(C.dark, .08, .015, x, .5, 0, 0, HP, 0); K.b(C.dark, .04, .03, .45, x, .62, 0); });
  },
  fountain(K, c, A){
    K.c(C.gray, .46, .28, 0, .14, 0, 0, 0, 0, 20); K.c('~' + C.blue, .42, .02, 0, .27, 0, 0, 0, 0, 20); K.t(C.mold, .45, .03, 0, .28, 0, HP);
    K.c(C.mold, .06, .45, 0, .48, 0, 0, 0, 0, 10); K.ct(C.gray, .2, .1, .1, 0, .72, 0, 0, 0, 0, 16); K.c('~' + C.blue, .18, .015, 0, .77, 0, 0, 0, 0, 16);
    const j = K.k(G(C.blue), .03, .2, 0, .88, 0, 0, 0, 0, 8);
    const drops = K.sub();
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; drops.s(G(C.blue), .018, Math.cos(a) * .2, .6, Math.sin(a) * .2); }
    A(t => { j.scale.y = .2 * (1 + .25 * Math.sin(t * 7)); drops.g.children.forEach((d, i) => { const k = (t * 1.2 + i / 8) % 1, a = i / 8 * PI * 2, r = .2 + k * .16; d.position.set(Math.cos(a) * r, .78 - k * k * .5, Math.sin(a) * r); }); });
  },
  wcan(K, c){
    const f = col(c, C.lg);
    K.c(f, .1, .2, 0, .1, 0, 0, 0, 0, 14); K.c(f, .015, .28, .17, .2, 0, 0, 0, -1.0, 8); K.c(f, .03, .02, .29, .28, 0, 0, 0, -1.0, 10);
    K.t(f, .08, .012, -.04, .22, 0, 0, 0, .3, PI);
  },
  sunflower(K){
    K.ct(C.coral, .18, .14, .26, 0, .13, 0, 0, 0, 0, 12); K.c(C.brown, .17, .02, 0, .26, 0, 0, 0, 0, 12);
    [[0, 1.3, 0, 0], [.1, 1.05, .05, .25], [-.1, .9, -.04, -.25]].forEach(([x, y, z, tilt]) => {
      K.c(C.dg, .012, y - .26, x / 2, (y + .26) / 2, z / 2, 0, 0, -tilt * .3);
      const s = K.sub(x, y, z, -.35, 0, tilt);
      s.c(C.gold, .13, .02, 0, 0, 0, HP, 0, 0, 12); s.c(C.brown, .065, .03, 0, 0, .01, HP, 0, 0, 12);
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; s.s(C.orange, .04, Math.cos(a) * .14, Math.sin(a) * .14, 0, 1.4, .5, .3, 0, 0, a); }
      leaf(K, C.lg, .1, x + .08, y - .35, z, 0, 0, -.6);
    });
  },
  fence(K, c){
    const f = col(c, C.cream);
    for (let i = 0; i < 6; i++) { const x = -.5 + i * .2; K.b(f, .08, .5, .03, x, .25, 0); K.k(f, .06, .08, x, .54, 0, 0, PI / 4, 0, 4); }
    K.b(f, 1.2, .05, .025, 0, .16, -.02); K.b(f, 1.2, .05, .025, 0, .38, -.02);
  },
  birdhouse(K, c, A){
    const f = col(c, C.orange);
    K.b(C.brown, .04, .04, .2, 0, -.25, .1);
    K.b(f, .26, .26, .22, 0, 0, .12); K.b(C.brown, .32, .03, .27, 0, .16, .055, .7); K.b(C.brown, .32, .03, .27, 0, .16, .185, -.7);
    K.c(C.dark, .045, .01, 0, .02, .232, HP, 0, 0, 12); K.c(C.brown, .008, .07, 0, -.06, .26, HP);
    const bd = K.sub(.06, -.05, .3);
    bd.s(C.gold, .045, 0, 0, 0, 1.1, .9, 1); bd.s(C.gold, .032, .03, .05, .02); bd.k(C.orange, .012, .03, .06, .05, .02, 0, 0, -HP, 6); bd.s(C.dark, .007, .045, .06, .045);
    A(t => { const k = Math.max(0, Math.sin(t * 3.2)); bd.g.rotation.z = -k * .35; bd.g.position.y = -.05 + k * .01; });
  },
  glights(K){
    [[-.25, -.2, .5], [.22, -.18, .42], [-.15, .22, .38], [.25, .2, .48]].forEach(([x, z, h]) => {
      K.c(C.dark, .012, h, x, h / 2, z); K.s(G(C.warm), .05, x, h + .03, z); K.ct(C.dark, .02, .06, .04, x, h + .08, z, 0, 0, 0, 8);
    });
    K.s(C.lg, .08, 0, .03, 0, 1.6, .4, 1);
  },
  hammock(K, c, A){
    const f = col(c, C.coral);
    [-1.0, 1.0].forEach(x => { K.b(C.brown, .08, 1.3, .08, x, .65, 0); K.b(C.brown, .08, .05, .7, x, .025, 0); });
    const h = K.sub(0, 1.1, 0);
    for (let i = 0; i < 9; i++) { const u = i / 8 - .5, x = u * 1.7, y = -.55 * (1 - 4 * u * u) - .05; h.b(i % 2 ? f : C.pale, .2, .02, .6, x, y, 0, 0, 0, Math.atan(4.4 * u / 1.7)); }
    h.b(C.mold, .02, .02, .02, -.95, 0, 0); h.b(C.mold, .02, .02, .02, .95, 0, 0);
    h.s(C.pale, .12, -.4, -.42, 0, 1.3, .5, 1);
    A(t => { h.g.rotation.x = Math.sin(t * 1.1) * .08; });
  },
  mushlamp(K, c){
    K.c(C.cream, .03, .16, 0, .08, 0, 0, 0, 0, 10); K.c(C.cream, .06, .015, 0, .008, 0, 0, 0, 0, 12);
    K.s(G(col(c, C.coral)), .1, 0, .17, 0, 1, .65, 1, 0, 0, 0, 1);
    [[.05, .22, .04], [-.05, .21, .05], [0, .24, -.04], [.07, .19, -.04]].forEach(([x, y, z]) => K.s(C.pale, .014, x, y, z));
  },
  grassmat(K){
    K.b(C.green, 1.4, .025, 1.0, 0, .0125, 0);
    for (let i = 0; i < 26; i++) { const x = -.62 + ((i * 37) % 26) / 26 * 1.24, z = -.42 + ((i * 11) % 13) / 13 * .84; K.k(i % 3 ? C.lg : C.dg, .025, .06, x, .05, z, 0, 0, 0, 4); }
    flower(K, C.pale, -.3, .04, .2, .6); flower(K, C.gold, .35, .04, -.15, .6); flower(K, C.coral, .1, .04, .3, .6);
  }
};

Object.assign(B, MORE);   // 둘째 묶음 (주방·욕실·음악·반려동물·앤티크·캠핑 · js/game/items3d2.js)
Object.assign(B, MORE3);   // 셋째 묶음 (서재·아틀리에·스포츠·바다·우주·그랜드 피아노 · js/game/items3d3.js)

// 바닥에 닿는 부드러운 그림자 (2026-12-08 · 물건이 바닥에 '놓여' 보이게 · 게임 전용)
let SH_TEX = null;
function shadowTex(){
  if (SH_TEX) return SH_TEX;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(20,26,64,0.55)'); g.addColorStop(.55, 'rgba(20,26,64,0.28)'); g.addColorStop(1, 'rgba(20,26,64,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  SH_TEX = new THREE.CanvasTexture(cv); SH_TEX.colorSpace = THREE.SRGBColorSpace;
  return SH_TEX;
}
const SH_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-HP);
function addFloorShadow(g){
  if (typeof document === 'undefined') return;
  const b = new THREE.Box3().setFromObject(g);
  if (b.isEmpty()) return;
  const w = b.max.x - b.min.x, d = b.max.z - b.min.z;
  if (!(w > .02 && d > .02)) return;
  const m = new THREE.Mesh(SH_GEO, new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, toneMapped: false }));
  m.scale.set(w * 1.05, 1, d * 1.05); m.position.set((b.min.x + b.max.x) / 2, .004, (b.min.z + b.max.z) / 2);
  m.renderOrder = -1; m.raycast = () => {}; m.userData.shadow = true; m.userData.keep = true; m.userData.noPick = true; m.name = 'contactShadow';
  g.add(m);
}

// 아이템 하나 만들기. opt: { fabric, wood, chair, lamp } = 방 색(기본 가구가 방과 어울리게)
export function makeItem(k, c = '', opt = {}){
  const info = itemInfo(k);
  if (!info) return null;
  if (info.set === 'prop') {   // 예전 소품
    const [n, v] = String(k).split(':');
    const g = makeProp(n, v);
    g.userData.place = g.userData.place === 'desk' ? 'top' : 'floor';
    if (g.userData.place === 'floor') addFloorShadow(g);
    return g;
  }
  const make = B[k];
  if (!make) return null;
  const g = new THREE.Group(), K = kit(g), anim = [];
  make(K, c, f => anim.push(f), opt);
  g.userData.place = info.place;
  if (info.place === 'floor') addFloorShadow(g);
  if (anim.length) g.userData.tick = t => anim.forEach(f => f(t));
  return g;
}
export const BUILT = Object.keys(B);
