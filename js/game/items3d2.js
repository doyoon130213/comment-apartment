/* 🧸 집 꾸미기 아이템 3D — 둘째 묶음 (2026-12-08 넓힌 집과 함께 · 주방·욕실·음악·반려동물·앤티크·캠핑)
   · items3d.js 와 같은 규칙: 기본 도형만 · 팔레트 색만 · 저작권 캐릭터·로고 없음 (동물은 이름 없는 동그란 모양)
   · 자리 기준: floor = 바닥 가운데 (앞 = +z) · wall = 벽 면 가운데 (+z 로 나와요) · top = 바닥면 가운데 · hang = 천장 점 (아래 -y)
   · (K, c, A, o) → A(f) = 움직임 (t 초) · items3d.js 의 B 에 합쳐져요 */
import { C } from '../world/index.js';

const PI = Math.PI, HP = PI / 2;
const col = (c, def) => (c && C[c]) || def;
const G = c => '*' + c;
const GL = c => '~' + c;

// 동그란 동물 머리 (고양이·강아지 공용 · 이름 없는 모양)
function face(K, f, x, y, z, s, ears){
  K.s(f, .13 * s, x, y, z, 1, .92, .95, 0, 0, 0, 1);
  if (ears === 'cat') { K.k(f, .05 * s, .09 * s, x - .075 * s, y + .11 * s, z, 0, 0, .3, 4); K.k(f, .05 * s, .09 * s, x + .075 * s, y + .11 * s, z, 0, 0, -.3, 4); }
  else { K.s(f, .055 * s, x - .11 * s, y + .02 * s, z, .6, 1.4, .8, 0, 0, .3); K.s(f, .055 * s, x + .11 * s, y + .02 * s, z, .6, 1.4, .8, 0, 0, -.3); }
  K.s(C.dark, .016 * s, x - .045 * s, y + .02 * s, z + .115 * s); K.s(C.dark, .016 * s, x + .045 * s, y + .02 * s, z + .115 * s);
  K.s(C.coral, .014 * s, x, y - .025 * s, z + .125 * s);
  K.s(C.peach, .022 * s, x - .08 * s, y - .03 * s, z + .1 * s, 1, .6, .5); K.s(C.peach, .022 * s, x + .08 * s, y - .03 * s, z + .1 * s, 1, .6, .5);
}

export const MORE = {
  /* 🍳 주방 */
  fridge(K, c){
    const f = col(c, C.blue);
    K.b(f, .7, 1.7, .62, 0, .87, 0); K.b(C.mold, .7, .02, .63, 0, 1.18, .005);
    K.b(C.gray, .04, .3, .04, -.26, 1.45, .33); K.b(C.gray, .04, .5, .04, -.26, .82, .33);
    K.c(C.dark, .03, .05, -.25, .03, .25); K.c(C.dark, .03, .05, .25, .03, .25);
    [[.15, 1.5, C.coral], [-.05, 1.38, C.gold], [.18, 1.3, C.lg]].forEach(([x, y, cc]) => K.c(cc, .035, .02, x, y, .32, HP, 0, 0, 10));   // 자석
    K.b(C.pale, .16, .2, .005, .05, .9, .315);   // 메모
  },
  stove(K, c, A){
    const f = col(c, C.cream);
    K.b(f, .75, .88, .6, 0, .44, 0); K.b(C.dark, .75, .04, .6, 0, .9, 0); K.b(C.mold, .75, .16, .06, 0, 1.0, -.27);
    K.b(C.dark, .55, .38, .02, 0, .4, .305); K.b(GL(C.peach), .45, .26, .01, 0, .42, .315);
    K.b(C.gray, .5, .03, .04, 0, .67, .32);
    [-.25, -.08, .08, .25].forEach(x => K.c(C.gray, .03, .04, x, .78, .31, HP, 0, 0, 10));
    const fl = [];
    [[-.18, -.13], [.18, -.13], [-.18, .13], [.18, .13]].forEach(([x, z], i) => { K.t(C.gray, .09, .012, x, .925, z, HP); if (i === 0) for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; fl.push(K.k(G(C.blue), .018, .05, x + Math.cos(a) * .07, .95, z + Math.sin(a) * .07, 0, 0, 0, 4)); } });
    const pot = K.sub(.18, .93, .13); pot.c(C.coral, .11, .12, 0, .06, 0, 0, 0, 0, 14); pot.c(C.coral, .115, .015, 0, .125, 0, 0, 0, 0, 14); pot.s(C.dark, .02, 0, .14, 0);
    const steam = [0, 1, 2].map(i => K.s(C.pale, .03, .18 + (i - 1) * .03, 1.15, .13));
    A(t => { fl.forEach((m, i) => { m.scale.y = .05 * (1 + .3 * Math.sin(t * 12 + i)); }); steam.forEach((m, i) => { const k = (t * .6 + i / 3) % 1; m.position.y = 1.1 + k * .35; m.scale.setScalar(.03 * (1 + k)); m.visible = k < .9; }); });
  },
  ksink(K, c){
    K.b(C.cream, 1.0, .86, .58, 0, .43, 0); K.b(C.gray, 1.04, .05, .62, 0, .885, 0);
    K.b(C.dark, .42, .02, .34, -.18, .912, 0); K.b(C.gray, .38, .14, .3, -.18, .84, 0);
    K.c(C.gray, .02, .22, -.18, 1.0, -.22); K.b(C.gray, .02, .02, .14, -.18, 1.1, -.16);
    [-.25, .25].forEach(x => { K.b(C.mold, .46, .76, .01, x, .43, .29); K.b(C.gray, .1, .02, .02, x + (x < 0 ? .15 : -.15), .7, .3); });
    K.b(C.lg, .1, .04, .07, .3, .93, .1); K.c(C.blue, .03, .16, .4, .99, -.15);   // 수세미 · 세제
    for (let i = 0; i < 3; i++) K.c(C.pale, .1, .012, .22, .93 + i * .015, -.1, HP * .1, 0, 0, 14);   // 접시
  },
  dtable(K, c, A, o){
    const w = o.wood || C.brown;
    K.b(w, 1.2, .05, .8, 0, .725, 0);
    [[-.54, -.34], [-.54, .34], [.54, -.34], [.54, .34]].forEach(([x, z]) => K.b(w, .06, .7, .06, x, .35, z));
    K.b(col(c, C.coral), .5, .006, .82, 0, .753, 0);   // 테이블 러너
    K.c(C.cream, .12, .015, -.3, .76, .15, 0, 0, 0, 14); K.c(C.cream, .12, .015, .3, .76, -.15, 0, 0, 0, 14);
    K.c(GL(C.blue), .05, .16, 0, .83, 0, 0, 0, 0, 10); flower2(K, 0, .93, 0);
  },
  dchair(K, c, A, o){
    const w = o.wood || C.brown, f = col(c, C.peach);
    K.b(w, .44, .05, .42, 0, .45, 0); K.b(f, .4, .04, .38, 0, .49, .01);
    [[-.19, -.18], [-.19, .18], [.19, -.18], [.19, .18]].forEach(([x, z]) => K.b(w, .04, .45, .04, x, .225, z));
    K.b(w, .04, .45, .04, -.19, .72, -.19); K.b(w, .04, .45, .04, .19, .72, -.19); K.b(w, .42, .1, .03, 0, .88, -.19); K.b(w, .42, .05, .03, 0, .68, -.19);
  },
  mwave(K, c, A){
    K.b(C.cream, .45, .27, .32, 0, .135, 0); K.b(C.dark, .3, .2, .01, -.05, .135, .16); K.b(GL(C.pale), .26, .16, .01, -.05, .135, .166);
    K.b(C.gray, .08, .2, .01, .16, .135, .162); const d = K.b(G(C.lg), .05, .025, .005, .16, .2, .17);
    [.1, .07].forEach(y => K.c(C.dark, .012, .01, .16, y, .17, HP, 0, 0, 8));
    A(t => { d.visible = Math.sin(t * 2) > -.6; });
  },
  kettle(K, c){
    const f = col(c, C.coral);
    K.s(f, .1, 0, .1, 0, 1, .9, 1, 0, 0, 0, 1); K.c(f, .07, .03, 0, .19, 0, 0, 0, 0, 12); K.s(C.dark, .02, 0, .22, 0);
    K.c(f, .018, .12, .11, .1, 0, 0, 0, -.9); K.t(C.dark, .06, .012, -.08, .14, 0, 0, HP, 0, PI);
  },
  fruitbowl(K){
    K.ct(C.brown, .15, .1, .07, 0, .035, 0, 0, 0, 0, 14);
    [[0, .09, 0, C.coral, .055], [.06, .08, .04, C.gold, .045], [-.06, .08, .03, C.lg, .045], [.03, .08, -.06, C.orange, .045], [-.04, .12, -.02, C.plum, .035]].forEach(([x, y, z, cc, r]) => K.s(cc, r, x, y, z, 1, 1, 1, 0, 0, 0, 1));
    K.c(C.lg, .006, .04, 0, .16, 0);
  },
  toaster(K, c, A){
    const f = col(c, C.mold);
    K.b(f, .3, .18, .18, 0, .09, 0); K.b(C.dark, .04, .01, .12, -.06, .181, 0); K.b(C.dark, .04, .01, .12, .06, .181, 0); K.b(C.gray, .02, .04, .03, .16, .12, 0);
    const b1 = K.b(C.peach, .035, .1, .11, -.06, .15, 0), b2 = K.b(C.peach, .035, .1, .11, .06, .15, 0);
    A(t => { const k = t % 6, y = k > 5 ? .15 + Math.sin((k - 5) * PI) * .1 : .15; b1.position.y = b2.position.y = y; });
  },
  spicerack(K){
    K.b(C.brown, .7, .03, .14, 0, -.1, .07); K.b(C.brown, .7, .03, .14, 0, .12, .07); K.b(C.brown, .03, .3, .14, -.34, 0, .07); K.b(C.brown, .03, .3, .14, .34, 0, .07);
    [C.coral, C.gold, C.lg, C.plum, C.orange, C.pale].forEach((cc, i) => { const x = -.27 + i * .11, y = i < 3 ? -.04 : .18; K.c(GL(C.cream), .03, .1, x, y - (i < 3 ? 0 : 0), .07); K.c(cc, .028, .05, x, y - .02, .07); K.c(C.dark, .032, .02, x, y + .055, .07); });
  },
  pots(K, c){
    K.b(C.gray, .9, .03, .03, 0, .2, .04);
    [[-.3, C.coral, .14], [0, C.gray, .17], [.3, C.orange, .12]].forEach(([x, cc, r]) => { K.c(C.gray, .005, .06, x, .16, .05); K.c(cc, r, .03, x, -.02, .06, HP, 0, 0, 14); K.c(C.dark, .015, .14, x, .09, .06); });
  },
  /* 🛁 욕실 */
  tub(K, c, A){
    const f = col(c, C.cream);
    K.b(f, 1.6, .5, .8, 0, .31, 0); K.b(C.blue, 1.44, .04, .64, 0, .5, 0);
    [[-.7, -.32], [.7, -.32], [-.7, .32], [.7, .32]].forEach(([x, z]) => K.s(C.gold, .05, x, .04, z));
    K.c(C.gray, .02, .3, -.72, .62, 0); K.b(C.gray, .02, .02, .14, -.72, .76, .06);
    const bub = [];
    for (let i = 0; i < 11; i++) bub.push(K.s(C.pale, .06 + (i % 3) * .025, -.5 + (i * .37) % 1.1, .54, -.22 + (i * .29) % .45, 1, .8, 1));
    K.s(C.gold, .05, .3, .57, .05); K.k(C.orange, .015, .04, .35, .57, .05, 0, 0, -HP, 4);   // 오리
    A(t => bub.forEach((b, i) => { b.position.y = .54 + Math.sin(t * 1.5 + i) * .015; }));
  },
  basin(K, c){
    const f = col(c, C.cream);
    K.b(C.brown, .8, .7, .48, 0, .35, 0); K.b(C.mold, .36, .55, .01, -.19, .35, .245); K.b(C.mold, .36, .55, .01, .19, .35, .245);
    K.b(f, .84, .06, .52, 0, .73, 0); K.ct(C.cream, .2, .14, .12, 0, .82, .02, 0, 0, 0, 16); K.c(C.blue, .17, .01, 0, .875, .02, 0, 0, 0, 16);
    K.c(C.gray, .02, .16, 0, .84, -.18); K.b(C.gray, .02, .02, .1, 0, .92, -.14);
    K.c(C.lg, .03, .1, .3, .81, -.1); K.c(C.coral, .025, .14, .24, .83, -.14);   // 칫솔 컵
  },
  laundry(K, c, A){
    const f = col(c, C.cream);
    K.b(f, .65, .86, .6, 0, .43, 0); K.b(C.mold, .65, .1, .6, 0, .81, 0);
    K.c(C.gray, .22, .04, 0, .4, .3, HP, 0, 0, 20); K.c(GL(C.blue), .18, .03, 0, .4, .315, HP, 0, 0, 20);
    const drum = K.sub(0, .4, .29); [C.coral, C.pale, C.lg].forEach((cc, i) => { const a = i * 2.1; drum.s(cc, .06, Math.cos(a) * .08, Math.sin(a) * .08, 0, 1, 1, .6); });
    K.c(C.dark, .03, .02, .2, .8, .3, HP, 0, 0, 10); K.b(G(C.lg), .04, .015, .005, .1, .8, .305);
    A(t => { drum.g.rotation.z = t * 3; drum.g.position.x = Math.sin(t * 20) * .002; });
  },
  bmirror(K, c){
    K.c(col(c, C.gold), .36, .04, 0, .05, .02, HP, 0, 0, 24); K.c(GL(C.blue), .32, .01, 0, .05, .045, HP, 0, 0, 24);
    K.b(C.pale, .16, .02, .005, -.1, .2, .05, 0, 0, .7);   // 반짝
    K.b(C.mold, .5, .03, .1, 0, -.36, .05); K.c(C.lilac, .03, .1, -.12, -.3, .06); K.c(C.coral, .025, .08, .1, -.31, .06);
  },
  towel(K, c){
    K.b(C.gray, .6, .025, .025, 0, .2, .06); K.b(C.gray, .02, .02, .06, -.28, .2, .03); K.b(C.gray, .02, .02, .06, .28, .2, .03);
    const f = col(c, C.peach);
    K.b(f, .3, .4, .03, -.12, .02, .075); K.b(C.cream, .3, .04, .031, -.12, -.12, .075);
    K.b(C.blue, .22, .34, .03, .16, .05, .07); K.b(C.pale, .22, .03, .031, .16, -.08, .07);
  },
  duck(K, c, A){
    const d = K.sub();
    d.s(C.gold, .08, 0, .06, 0, 1.1, .75, 1, 0, 0, 0, 1); d.s(C.gold, .05, .02, .14, .04, 1, 1, 1, 0, 0, 0, 1);
    d.k(C.orange, .02, .05, .02, .135, .1, HP, 0, 0, 4); d.s(C.dark, .01, -.005, .155, .085); d.s(C.dark, .01, .045, .155, .08);
    A(t => { d.g.rotation.z = Math.sin(t * 2) * .12; d.g.position.y = Math.abs(Math.sin(t * 2)) * .01; });
  },
  bamboo(K){
    K.ct(C.cream, .14, .11, .25, 0, .125, 0, 0, 0, 0, 12); K.c(C.brown, .12, .02, 0, .25, 0, 0, 0, 0, 12);
    [[-.05, .9, 0], [.04, .75, .04], [.02, .62, -.05]].forEach(([x, h, z], i) => {
      K.c(C.lg, .018, h, x, .25 + h / 2, z, 0, 0, (i - 1) * .05, 6);
      for (let y = .4; y < h; y += .22) K.c(C.dg, .022, .02, x, .25 + y, z, 0, 0, 0, 6);
      for (let k = 0; k < 3; k++) K.s(C.lg, .07, x + (k - 1) * .07, .2 + h + k * .05 - .08, z + (k % 2 ? .04 : -.04), 1, .15, .4, 0, k, (k - 1) * .5);
    });
  },
  bmat(K, c){
    const f = col(c, C.blue);
    K.b(f, .8, .02, .5, 0, .01, 0, 0, 0, 0); K.b(C.cream, .7, .022, .04, 0, .011, .16); K.b(C.cream, .7, .022, .04, 0, .011, -.16);
    for (let i = 0; i < 5; i++) K.s(C.pale, .03, -.28 + i * .14, .02, 0, 1, .3, 1);
  },
  basket(K, c){
    const f = col(c, C.brown);
    K.ct(f, .24, .2, .4, 0, .2, 0, 0, 0, 0, 12);
    for (let y = .08; y < .4; y += .08) K.t(C.mold, .215 + y * .1, .008, 0, y, 0, HP);
    K.s(C.coral, .12, .03, .39, .03, 1.2, .6, 1); K.s(C.blue, .1, -.08, .42, -.05, 1.2, .5, 1); K.b(C.pale, .1, .2, .03, .14, .42, .05, .3, 0, .4);
  },
  /* 🎵 음악 */
  upiano(K, c){
    const f = col(c, C.dark);
    K.b(f, 1.4, 1.22, .38, 0, .61, -.08); K.b(f, 1.36, .06, .2, 0, .72, .17);
    K.b(C.cream, 1.28, .03, .14, 0, .765, .18);
    for (let i = 0; i < 18; i++) if (i % 7 !== 2 && i % 7 !== 6) K.b(C.dark, .03, .02, .08, -.6 + i * .07 + .035, .785, .155);
    K.b(f, .08, .72, .2, -.66, .36, .17); K.b(f, .08, .72, .2, .66, .36, .17);
    K.b(C.pale, .34, .24, .01, 0, 1.02, .115, -.2); K.c(G(C.warm), .04, .02, .55, 1.26, -.05, 0, 0, 0, 10);
    K.b(C.gold, .05, .06, .06, -.15, .08, .1); K.b(C.gold, .05, .06, .06, .15, .08, .1);
    const st = K.sub(0, 0, .52); st.b(C.brown, .6, .08, .32, 0, .44, 0); st.b(C.coral, .56, .04, .3, 0, .5, 0); [[-.26, -.12], [.26, -.12], [-.26, .12], [.26, .12]].forEach(([x, z]) => st.b(C.brown, .04, .4, .04, x, .2, z));
  },
  drumkit(K, c, A){
    const f = col(c, C.coral);
    const kick = K.sub(0, .3, -.2); kick.c(f, .3, .32, 0, 0, 0, HP, 0, 0, 18); kick.c(C.cream, .27, .33, 0, 0, 0, HP, 0, 0, 18); kick.c(C.gold, .08, .335, 0, 0, 0, HP, 0, 0, 12);
    const tom = (x, y, z, r) => { K.c(f, r, r * .8, x, y, z, .2, 0, 0, 16); K.c(C.cream, r * .96, .01, x, y + r * .4, z - .01, .2, 0, 0, 16); K.c(C.gray, .012, y - .1, x, (y - .1) / 2, z); };
    tom(-.18, .72, -.08, .13); tom(.18, .72, -.08, .13); tom(.45, .48, .22, .17); tom(-.42, .5, .25, .13);
    const cym = []; [[-.55, 1.05, -.2], [.55, 1.15, -.25]].forEach(([x, y, z]) => { K.c(C.gray, .01, y, x, y / 2, z); cym.push(K.c(C.gold, .22, .012, x, y, z, 0, 0, 0, 18)); });
    K.c(C.dark, .16, .06, 0, .5, .45, 0, 0, 0, 14); K.c(C.gray, .02, .45, 0, .23, .45);
    const sticks = K.sub(0, .9, .1); sticks.b(C.pale, .015, .015, .4, -.05, 0, 0, .3, .2); sticks.b(C.pale, .015, .015, .4, .05, 0, 0, .3, -.2);
    A(t => { cym.forEach((m, i) => { m.rotation.x = Math.sin(t * 6 + i) * .05; m.rotation.z = Math.cos(t * 5 + i) * .05; }); });
  },
  eguitar(K, c){
    K.b(C.dark, .3, .03, .3, 0, .015, 0); K.c(C.dark, .015, .5, 0, .25, -.06); K.b(C.dark, .25, .03, .05, 0, .2, .04);
    const g = K.sub(0, .17, .02, -.12); const f = col(c, C.orange);
    g.s(f, .15, 0, .15, 0, 1, 1.15, .3, 0, 0, 0, 1); g.s(f, .11, 0, .37, 0, 1, 1.1, .3, 0, 0, 0, 1);
    g.c(C.dark, .04, .02, 0, .22, .045, HP, 0, 0, 12); g.b(C.brown, .05, .5, .03, 0, .66, 0); g.b(C.dark, .08, .12, .03, 0, .95, 0);
    for (let i = 0; i < 3; i++) g.b(C.pale, .004, .6, .004, -.012 + i * .012, .6, .03);
  },
  amp(K, c){
    const f = col(c, C.dark);
    K.b(f, .55, .55, .35, 0, .275, 0); K.b(C.gray, .48, .36, .01, 0, .22, .175);
    K.c(C.dark, .14, .02, 0, .22, .18, HP, 0, 0, 18); K.b(C.gold, .45, .06, .01, 0, .47, .176);
    [-.15, -.05, .05, .15].forEach(x => K.c(C.cream, .018, .02, x, .47, .185, HP, 0, 0, 8));
  },
  micstand(K, c){
    K.c(C.dark, .14, .03, 0, .015, 0, 0, 0, 0, 14); K.c(C.gray, .015, 1.3, 0, .66, 0);
    const m = K.sub(0, 1.32, 0, -.5); m.c(C.gray, .012, .14, 0, .07, 0); m.c(C.dark, .035, .12, 0, .2, 0, 0, 0, 0, 10); m.s(C.gray, .045, 0, .29, 0, 1, 1, 1, 0, 0, 0, 1);
  },
  cello(K, c){
    const f = col(c, C.brown);
    K.c(C.gray, .008, .12, 0, .06, 0);
    K.s(f, .22, 0, .38, 0, 1, 1.25, .38, 0, 0, 0, 1); K.s(f, .17, 0, .72, 0, 1, 1.15, .38, 0, 0, 0, 1);
    K.s(C.dark, .03, -.07, .55, .08, .5, 2, .5); K.s(C.dark, .03, .07, .55, .08, .5, 2, .5);
    K.b(C.dark, .05, .45, .03, 0, 1.0, .07); K.s(C.dark, .04, 0, 1.25, .04, .8, 1, .8);
    for (let i = 0; i < 4; i++) K.b(C.pale, .004, .85, .004, -.018 + i * .012, .78, .09);
    K.b(C.pale, .7, .012, .012, .3, .5, .2, 0, 0, -.6);   // 활
  },
  jukebox(K, c, A){
    const f = col(c, C.plum);
    K.b(f, .8, .95, .5, 0, .475, 0); K.c(f, .4, .5, 0, .95, 0, HP, 0, 0, 20);
    K.b(C.dark, .5, .3, .02, 0, .7, .255); K.b(GL(C.pale), .46, .26, .01, 0, .7, .265);
    const rec = K.c(C.dark, .1, .01, 0, .7, .245, HP, 0, 0, 16);
    const arch = []; [.36, .3].forEach((r, i) => arch.push(K.t(G(i ? C.gold : C.orange), r, .02, 0, .95, .255, 0, 0, 0, PI)));
    const tubes = [-.32, -.2, .2, .32].map((x, i) => K.b(G([C.coral, C.gold, C.lg, C.blue][i]), .06, .55, .02, x, .52, .26));
    K.b(C.gray, .6, .12, .02, 0, .3, .26);
    A(t => { rec.rotation.y = t * 4; tubes.forEach((m, i) => { m.visible = Math.sin(t * 3 + i * 1.6) > -.4; }); arch[0].visible = Math.sin(t * 2) > -.7; });
  },
  speaker(K, c, A){
    const f = col(c, C.dark);
    K.b(f, .45, 1.0, .4, 0, .5, 0);
    const c1 = K.c(C.gray, .16, .03, 0, .32, .2, HP, 0, 0, 18), c2 = K.c(C.gray, .09, .03, 0, .72, .2, HP, 0, 0, 14);
    K.c(C.dark, .06, .04, 0, .32, .21, HP, 0, 0, 12); K.c(C.dark, .035, .04, 0, .72, .21, HP, 0, 0, 10); K.c(C.cream, .02, .04, 0, .9, .2, HP, 0, 0, 8);
    A(t => { const k = 1 + Math.max(0, Math.sin(t * 8.5)) * .08; c1.scale.set(.16 * k, .03 * k * 1.6, .16 * k); c2.scale.set(.09, .03 * (2 - k), .09); });
  },
  metronome(K, c, A){
    K.ct(C.brown, .03, .07, .2, 0, .1, 0, 0, 0, 0, 4); K.b(C.cream, .06, .14, .005, 0, .1, .035, -.2);
    const arm = K.sub(0, .03, .045); arm.b(C.gray, .006, .18, .006, 0, .09, 0); arm.b(C.gold, .025, .02, .012, 0, .13, 0);
    A(t => { arm.g.rotation.z = Math.sin(t * PI * 1.6) * .45; });
  },
  vinylwall(K, c){
    K.b(col(c, C.brown), .7, .7, .04, 0, 0, .02); K.b(C.cream, .6, .6, .02, 0, 0, .045);
    K.c(C.dark, .24, .015, 0, 0, .06, HP, 0, 0, 24); K.c(C.coral, .08, .017, 0, 0, .061, HP, 0, 0, 14); K.t(C.indigo, .16, .004, 0, 0, .069); K.t(C.indigo, .2, .004, 0, 0, .069);
  },
  /* 🐾 반려동물 */
  petcat(K, c, A){
    const f = col(c, C.peach), p = K.sub();
    p.s(f, .15, 0, .14, -.02, 1.1, .85, 1.3, 0, 0, 0, 1);
    const head = p.sub(0, .3, .13); face(head, f, 0, 0, 0, 1, 'cat');
    [[-.07, .13], [.07, .13]].forEach(([x, z]) => p.s(C.cream, .04, x, .03, z, 1, .6, 1.2));
    const tail = p.sub(0, .12, -.2); tail.c(f, .025, .28, 0, .14, -.04, -.4, 0, 0, 6);
    A(t => { tail.g.rotation.z = Math.sin(t * 2.4) * .5; head.g.rotation.y = Math.sin(t * .5) * .35; head.g.rotation.z = Math.sin(t * .7) * .08; p.g.scale.y = 1 + Math.sin(t * 2) * .015; });
  },
  petdog(K, c, A){
    const f = col(c, C.cream), p = K.sub();
    p.s(f, .16, 0, .2, -.02, 1, .95, 1.4, 0, 0, 0, 1);
    [[-.08, .1], [.08, .1], [-.08, -.12], [.08, -.12]].forEach(([x, z]) => p.c(f, .035, .14, x, .07, z));
    const head = p.sub(0, .38, .16); face(head, f, 0, 0, 0, 1.15, 'dog'); head.s(C.mold, .06, 0, -.04, .11, 1, .7, .8);
    p.t(C.coral, .07, .015, 0, .3, .12, HP * .8);
    const tail = p.sub(0, .25, -.2); tail.c(f, .025, .16, 0, .07, -.02, -.6, 0, 0, 6);
    A(t => { tail.g.rotation.z = Math.sin(t * 9) * .6; head.g.rotation.z = Math.sin(t * .9) * .12; head.g.position.y = .38 + Math.abs(Math.sin(t * 1.8)) * .01; });
  },
  catree(K, c){
    const f = col(c, C.lilac);
    K.b(f, .7, .06, .7, 0, .03, 0); K.c(C.mold, .06, 1.5, -.15, .75, -.1, 0, 0, 0, 8); K.c(C.mold, .05, .9, .2, .45, .15, 0, 0, 0, 8);
    for (let y = .15; y < 1.4; y += .08) K.c(C.peach, .065, .02, -.15, y, -.1, 0, 0, 0, 8);
    K.b(f, .45, .05, .45, .15, .92, .1); K.b(f, .5, .05, .45, -.1, 1.5, -.05);
    const den = K.sub(-.1, .4, -.05); den.b(f, .45, .35, .45, 0, 0, 0); den.c(C.dark, .1, .02, 0, 0, .225, HP, 0, 0, 14);
    K.c(f, .17, .06, -.1, 1.55, -.05, 0, 0, 0, 14); K.s(C.coral, .04, .3, .85, .3); K.c(C.gray, .005, .1, .3, .9, .3);
  },
  dogbed(K, c){
    const f = col(c, C.coral);
    K.s(f, .4, 0, .08, 0, 1, .3, .8, 0, 0, 0, 1); K.s(C.cream, .3, 0, .11, .02, 1, .2, .75, 0, 0, 0, 1);
    K.b(C.pale, .12, .03, .05, .15, .17, -.05, 0, .5); K.s(C.pale, .03, .09, .17, -.08); K.s(C.pale, .03, .21, .17, -.02);   // 뼈 장난감
  },
  doghouse(K, c){
    const f = col(c, C.coral);
    K.b(C.cream, .8, .55, .8, 0, .3, 0); K.b(C.dark, .32, .36, .02, 0, .22, .405); K.c(C.dark, .16, .02, 0, .4, .405, HP, 0, 0, 12);
    K.b(f, .55, .05, .95, -.24, .74, 0, 0, 0, .78); K.b(f, .55, .05, .95, .24, .74, 0, 0, 0, -.78);
    K.b(C.brown, .2, .07, .02, 0, .62, .41); K.c(C.gray, .1, .04, .35, .02, .55, 0, 0, 0, 12); K.c(C.brown, .085, .045, .35, .03, .55, 0, 0, 0, 12);
  },
  aquarium(K, c, A){
    const f = col(c, C.brown);
    K.b(f, 1.0, .5, .45, 0, .25, 0); K.b(C.dark, 1.0, .04, .45, 0, .52, 0);
    K.b(GL(C.blue), .96, .5, .41, 0, .79, 0); K.b(GL(C.blue), .92, .36, .37, 0, .74, 0);
    K.b(f, 1.0, .05, .45, 0, 1.07, 0); K.b(G(C.pale), .8, .01, .1, 0, 1.04, 0);
    K.b(C.peach, .94, .04, .39, 0, .56, 0);
    [[-.35, .05, C.lg, .3], [-.25, -.1, C.dg, .24], [.3, -.08, C.lg, .35], [.38, .06, C.dg, .2]].forEach(([x, z, cc, h]) => { for (let i = 0; i < 3; i++) K.s(cc, .03, x + Math.sin(i) * .02, .6 + i * h / 3, z, .5, 2, .5); });
    K.s(C.gray, .06, .1, .6, .1, 1.3, .7, 1); K.s(C.mold, .05, -.05, .59, -.08, 1, .6, 1);
    const fish = [[C.orange, .7, .5], [C.gold, .82, .8], [C.coral, .65, 1.1]].map(([cc, y, sp], i) => { const s = K.sub(0, y, 0); s.s(cc, .04, 0, 0, 0, 1.4, 1, .5); s.k(cc, .03, .04, -.06, 0, 0, 0, 0, HP, 4); return { s, sp, i }; });
    const bub = [0, 1, 2].map(i => K.s(C.pale, .012, .3, .6, -.1));
    A(t => {
      fish.forEach(({ s, sp, i }) => { const a = t * sp + i * 2; s.g.position.x = Math.sin(a) * .36; s.g.position.z = Math.cos(a * .7) * .1; s.g.rotation.y = Math.cos(a) > 0 ? 0 : PI; });
      bub.forEach((b, i) => { const k = (t * .5 + i / 3) % 1; b.position.y = .6 + k * .4; });
    });
  },
  birdcage(K, c, A){
    const f = col(c, C.gold);
    K.c(f, .006, .18, 0, -.09, 0); K.t(f, .04, .008, 0, -.2, 0);
    K.k(f, .22, .18, 0, -.3, 0, 0, 0, 0, 12); K.c(f, .22, .02, 0, -.75, 0, 0, 0, 0, 16); K.c(C.brown, .21, .02, 0, -.73, 0, 0, 0, 0, 16);
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; K.c(f, .005, .36, Math.cos(a) * .21, -.57, Math.sin(a) * .21, 0, 0, 0, 4); }
    K.c(C.brown, .008, .3, 0, -.6, 0, 0, 0, HP);
    const bird = K.sub(0, -.55, 0); bird.s(C.blue, .05, 0, 0, 0, 1, 1.1, 1.3); bird.s(C.blue, .035, 0, .06, .04); bird.k(C.gold, .012, .03, 0, .06, .08, HP, 0, 0, 4); bird.s(C.dark, .007, .02, .07, .06); bird.s(C.dark, .007, -.02, .07, .06);
    A(t => { bird.g.rotation.y = Math.sin(t * .8) * .8; bird.g.position.y = -.55 + Math.abs(Math.sin(t * 4)) * .015; });
  },
  hamster(K, c, A){
    K.b(C.brown, .3, .02, .2, 0, .01, 0); K.b(C.gray, .02, .26, .02, -.08, .13, -.05); K.b(C.gray, .02, .26, .02, .08, .13, -.05);
    const w = K.sub(0, .16, 0); const f = col(c, C.coral);
    w.t(f, .12, .01, 0, 0, -.06); w.t(f, .12, .01, 0, 0, .06);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; w.b(f, .008, .008, .12, Math.cos(a) * .12, Math.sin(a) * .12, 0); }
    const h = K.sub(0, .06, 0); h.s(C.peach, .045, 0, 0, 0, 1.3, 1, 1); h.s(C.cream, .03, .04, -.005, 0, 1, .8, 1); h.s(C.dark, .006, .065, .015, .02); h.s(C.peach, .012, .035, .04, .02);
    A(t => { w.g.rotation.z = -t * 5; h.g.position.y = .06 + Math.abs(Math.sin(t * 10)) * .008; });
  },
  petbowl(K, c){
    const f = col(c, C.coral);
    [-.1, .1].forEach((x, i) => { K.ct(f, .09, .07, .06, x, .03, 0, 0, 0, 0, 14); K.c(i ? C.blue : C.brown, .075, .01, x, .055, 0, 0, 0, 0, 14); });
  },
  yarnball(K, c){
    const f = col(c, C.coral);
    K.s(f, .09, 0, .09, 0, 1, 1, 1, 0, 0, 0, 1);
    [0, .7, 1.4].forEach(a => K.t(C.pale, .09, .006, 0, .09, 0, a, a * .5, 0));
    K.c(f, .006, .22, .1, .01, .05, HP, .5, 0, 4);
  },
  /* 🕰️ 앤티크 */
  grandclock(K, c, A){
    const f = col(c, C.brown);
    K.b(f, .55, .3, .35, 0, .15, 0); K.b(f, .42, 1.1, .3, 0, .85, 0); K.b(f, .52, .42, .34, 0, 1.6, 0); K.b(f, .3, .3, .3, 0, 1.82, 0, 0, 0, PI / 4);
    K.c(C.cream, .17, .02, 0, 1.6, .17, HP, 0, 0, 20); K.t(C.gold, .175, .015, 0, 1.6, .175);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; K.b(C.dark, .01, .025, .005, Math.cos(a) * .14, 1.6 + Math.sin(a) * .14, .183, 0, 0, a + HP); }
    const hh = K.sub(0, 1.6, .185), mm = K.sub(0, 1.6, .188);
    hh.b(C.dark, .012, .08, .004, 0, .04, 0); mm.b(C.dark, .008, .12, .004, 0, .06, 0);
    K.b(GL(C.pale), .3, .8, .01, 0, .85, .155);
    const pend = K.sub(0, 1.25, .1); pend.b(C.gold, .015, .55, .01, 0, -.27, 0); pend.c(C.gold, .07, .015, 0, -.55, 0, HP, 0, 0, 16);
    A(t => { pend.g.rotation.z = Math.sin(t * PI) * .22; const d = new Date(); mm.g.rotation.z = -(d.getMinutes() / 60) * PI * 2; hh.g.rotation.z = -((d.getHours() % 12 + d.getMinutes() / 60) / 12) * PI * 2; });
  },
  globe(K, c, A){
    K.c(C.brown, .1, .03, 0, .015, 0, 0, 0, 0, 14); K.c(C.gold, .012, .12, 0, .09, 0);
    K.t(C.gold, .14, .008, 0, .28, 0, 0, HP, .4, PI * 1.3);
    const g = K.sub(0, .28, 0, 0, 0, .4); g.s(C.blue, .12, 0, 0, 0, 1, 1, 1, 0, 0, 0, 2);
    [[.05, .05, .1, C.lg], [-.08, -.02, .08, C.lg], [.02, -.07, .1, C.green], [-.03, .08, -.09, C.lg], [.09, -.01, -.07, C.green]].forEach(([x, y, z, cc]) => g.s(cc, .045, x, y, z, 1, .7, .5));
    A(t => { g.g.rotation.y = t * .6; });
  },
  phono(K, c, A){
    const f = col(c, C.brown);
    K.b(f, .45, .7, .45, 0, .35, 0); K.b(C.gold, .47, .03, .47, 0, .71, 0);
    const rec = K.sub(0, .74, 0); rec.c(C.dark, .17, .015, 0, 0, 0, 0, 0, 0, 20); rec.c(C.coral, .05, .017, 0, 0, 0, 0, 0, 0, 12);
    K.b(C.gold, .02, .02, .2, .14, .77, .08, 0, .5);
    const horn = K.sub(.1, .8, -.12, -.6); horn.c(C.gold, .02, .15, 0, .07, 0); horn.ct(G(C.gold), .2, .03, .32, 0, .3, 0, 0, 0, 0, 14); horn.ct(C.brown, .19, .03, .31, 0, .31, 0, 0, 0, 0, 14);
    A(t => { rec.g.rotation.y = t * 3.5; });
  },
  typewriter(K, c){
    const f = col(c, C.dark);
    K.b(f, .42, .1, .3, 0, .05, 0); K.b(f, .42, .1, .12, 0, .13, -.1, -.3); K.c(C.gray, .03, .46, 0, .2, -.1, 0, 0, HP, 10);
    K.b(C.pale, .25, .18, .005, 0, .29, -.12, -.2);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) K.c(C.cream, .016, .015, -.15 + i * .05 + r * .01, .11 + r * .015, .1 - r * .045, 0, 0, 0, 8);
  },
  chandelier(K, c, A){
    K.c(C.gold, .008, .3, 0, -.15, 0); K.s(C.gold, .05, 0, -.32, 0);
    const lights = [];
    K.t(C.gold, .32, .015, 0, -.45, 0, HP); K.t(C.gold, .18, .012, 0, -.58, 0, HP);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, r = .32; K.c(C.gold, .02, .06, Math.cos(a) * r, -.42, Math.sin(a) * r); lights.push(K.k(G(C.warm), .02, .06, Math.cos(a) * r, -.36, Math.sin(a) * r, 0, 0, 0, 6)); K.s(GL(C.pale), .025, Math.cos(a) * r, -.52, Math.sin(a) * r, 1, 1.5, 1); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + .3; K.s(GL(C.blue), .02, Math.cos(a) * .18, -.66, Math.sin(a) * .18, 1, 1.8, 1); }
    K.s(GL(C.pale), .05, 0, -.72, 0, 1, 1.6, 1);
    A(t => lights.forEach((m, i) => { m.scale.y = .06 * (1 + .15 * Math.sin(t * 9 + i * 1.7)); }));
  },
  armchair(K, c){
    const f = col(c, C.green);
    [[-.32, -.28], [.32, -.28], [-.32, .28], [.32, .28]].forEach(([x, z]) => K.ct(C.brown, .03, .02, .14, x, .07, z, 0, 0, 0, 8));
    K.b(f, .8, .26, .72, 0, .27, 0); K.b(C.cream, .55, .1, .55, 0, .44, .06);
    K.b(f, .8, .62, .18, 0, .66, -.3, -.1); K.s(f, .1, -.34, .95, -.32, 1, 1, 1.2); K.s(f, .1, .34, .95, -.32, 1, 1, 1.2);
    K.b(f, .14, .26, .7, -.36, .52, 0); K.b(f, .14, .26, .7, .36, .52, 0); K.c(f, .08, .7, -.36, .66, 0, HP, 0, 0, 10); K.c(f, .08, .7, .36, .66, 0, HP, 0, 0, 10);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) K.s(C.gold, .012, -.2 + i * .2, .62 + j * .18, -.2 - j * .02);
  },
  trunk(K, c){
    const f = col(c, C.coral);
    K.b(f, .9, .4, .48, 0, .2, 0); K.c(f, .24, .9, 0, .4, 0, 0, 0, HP, 12, PI);
    [-.3, .3].forEach(x => { K.b(C.brown, .06, .42, .5, x, .2, 0); });
    K.b(C.gold, .9, .03, .49, 0, .4, 0); K.b(C.gold, .1, .1, .02, 0, .36, .25); K.b(C.brown, .2, .04, .04, 0, .52, .2);
    [[-.2, .25, C.pale], [.2, .3, C.blue]].forEach(([x, y, cc]) => K.b(cc, .14, .1, .005, x, y, .245, 0, 0, .1));   // 여행 스티커
  },
  candelabra(K, c, A){
    const f = col(c, C.gold);
    K.c(f, .07, .02, 0, .01, 0, 0, 0, 0, 12); K.c(f, .012, .2, 0, .11, 0); K.t(f, .1, .01, 0, .2, 0, 0, 0, 0, PI);
    const fl = [];
    [[-.1, .2], [0, .26], [.1, .2]].forEach(([x, y]) => { K.c(C.cream, .02, .1, x, y + .05, 0); fl.push(K.k(G(C.warm), .012, .04, x, y + .12, 0, 0, 0, 0, 5)); });
    A(t => fl.forEach((m, i) => { m.scale.y = .04 * (1 + .25 * Math.sin(t * 11 + i * 2)); m.rotation.z = Math.sin(t * 7 + i) * .1; }));
  },
  wclock(K, c, A){
    const f = col(c, C.brown);
    K.b(f, .4, .55, .06, 0, -.02, .03); K.c(C.cream, .15, .02, 0, .1, .07, HP, 0, 0, 20); K.t(C.gold, .15, .012, 0, .1, .075);
    const hh = K.sub(0, .1, .085), mm = K.sub(0, .1, .088);
    hh.b(C.dark, .01, .07, .004, 0, .035, 0); mm.b(C.dark, .007, .11, .004, 0, .055, 0);
    K.b(GL(C.pale), .26, .2, .005, 0, -.18, .065);
    const pend = K.sub(0, -.08, .05); pend.b(C.gold, .01, .14, .005, 0, -.07, 0); pend.c(C.gold, .035, .01, 0, -.15, 0, HP, 0, 0, 12);
    K.b(f, .22, .22, .06, 0, .25, .03, 0, 0, PI / 4);
    A(t => { pend.g.rotation.z = Math.sin(t * PI * 1.4) * .3; const d = new Date(); mm.g.rotation.z = -(d.getMinutes() / 60) * PI * 2; hh.g.rotation.z = -((d.getHours() % 12 + d.getMinutes() / 60) / 12) * PI * 2; });
  },
  cabinet(K, c){
    const f = col(c, C.brown);
    K.b(f, 1.0, .6, .4, 0, .3, 0); K.b(f, 1.0, .9, .34, 0, 1.08, -.03); K.b(f, 1.06, .05, .42, 0, 1.55, -.02); K.b(f, 1.06, .04, .42, 0, .62, 0);
    K.b(GL(C.blue), .44, .8, .01, -.24, 1.08, .145); K.b(GL(C.blue), .44, .8, .01, .24, 1.08, .145);
    K.b(C.mold, .94, .02, .3, 0, 1.08, -.03);
    [[-.34, .7, C.pale], [-.18, .7, C.blue], [.2, .72, C.coral], [-.28, 1.1, C.gold], [.15, 1.12, C.lilac], [.35, 1.1, C.pale]].forEach(([x, y, cc], i) => (i % 2 ? K.c(cc, .05, .14, x, y + .07, -.03, 0, 0, 0, 10) : K.s(cc, .055, x, y + .05, -.03, 1, 1.2, 1)));
    K.b(C.mold, .46, .5, .01, -.24, .3, .205); K.b(C.mold, .46, .5, .01, .24, .3, .205); K.s(C.gold, .02, -.04, .3, .21); K.s(C.gold, .02, .04, .3, .21);
  },
  /* 🏕️ 캠핑 */
  camptent(K, c){
    const f = col(c, C.orange);
    K.b(f, 1.0, .05, 1.5, -.37, .62, 0, 0, 0, .9); K.b(f, 1.0, .05, 1.5, .37, .62, 0, 0, 0, -.9);
    K.b(C.dark, .5, .76, .02, 0, .38, .74);
    K.b(C.cream, .3, .7, .02, -.24, .4, .76, 0, .4, .25); K.b(C.cream, .3, .7, .02, .24, .4, .76, 0, -.4, -.25);
    K.c(C.brown, .02, 1.3, 0, .64, .78); K.c(C.brown, .02, 1.3, 0, .64, -.78);
    K.b(C.cream, .06, .03, 1.6, 0, 1.25, 0);
    K.b(C.coral, .8, .1, .5, 0, .06, .1); K.s(G(C.warm), .05, 0, .9, 0);
  },
  campfire(K, c, A){
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; K.s(C.gray, .08, Math.cos(a) * .3, .05, Math.sin(a) * .3, 1, .6, 1, 0, a, 0); }
    [[0, .5], [PI / 3, .5], [-PI / 3, .5]].forEach(([a, l]) => K.c(C.brown, .04, l, 0, .1, 0, 0, a, HP * .85));
    const f1 = K.k(G(C.orange), .14, .35, 0, .28, 0, 0, 0, 0, 6), f2 = K.k(G(C.gold), .08, .25, .04, .24, .02, 0, .5, 0, 6), f3 = K.k(G(C.coral), .07, .2, -.06, .2, -.02, 0, 0, 0, 5);
    const sp = [0, 1, 2, 3].map(i => K.s(G(C.gold), .012, 0, .4, 0));
    K.c(C.gray, .005, .5, .25, .3, .1, 0, 0, -.6); K.s(C.pale, .03, .38, .5, .1, 1, 1.2, 1);   // 마시멜로 꼬치
    A(t => { f1.scale.y = .35 * (1 + .2 * Math.sin(t * 9)); f2.scale.y = .25 * (1 + .3 * Math.sin(t * 12 + 1)); f3.scale.y = .2 * (1 + .3 * Math.sin(t * 14 + 2)); f1.rotation.y = t;
      sp.forEach((m, i) => { const k = (t * .8 + i / 4) % 1; m.position.set(Math.sin(i * 2.4 + t) * .08 * k, .35 + k * .5, Math.cos(i * 1.7) * .08 * k); m.visible = k < .85; }); });
  },
  campchair(K, c){
    const f = col(c, C.green);
    K.c(C.gray, .012, .6, -.22, .22, 0, .6, 0, 0, 6); K.c(C.gray, .012, .6, .22, .22, 0, .6, 0, 0, 6); K.c(C.gray, .012, .6, -.22, .22, 0, -.6, 0, 0, 6); K.c(C.gray, .012, .6, .22, .22, 0, -.6, 0, 0, 6);
    K.b(f, .48, .03, .4, 0, .42, .02, -.1); K.b(f, .48, .45, .03, 0, .65, -.2, -.2);
    K.b(C.dark, .06, .03, .32, -.27, .52, 0); K.b(C.dark, .06, .03, .32, .27, .52, 0); K.c(C.coral, .035, .1, .27, .58, .1, 0, 0, 0, 8);
  },
  lantern(K, c, A){
    const f = col(c, C.dark);
    K.c(f, .07, .03, 0, .015, 0, 0, 0, 0, 10); K.c(GL(C.pale), .06, .16, 0, .11, 0, 0, 0, 0, 10);
    const core = K.c(G(C.warm), .03, .1, 0, .11, 0, 0, 0, 0, 8);
    K.k(f, .08, .06, 0, .22, 0, 0, 0, 0, 10); K.t(f, .04, .006, 0, .28, 0);
    A(t => { core.scale.y = .1 * (1 + .1 * Math.sin(t * 7)); });
  },
  cooler(K, c){
    const f = col(c, C.blue);
    K.b(f, .6, .32, .4, 0, .16, 0); K.b(C.cream, .62, .08, .42, 0, .36, 0);
    K.b(C.gray, .4, .03, .03, 0, .43, 0); K.b(C.gray, .03, .06, .03, -.19, .4, 0); K.b(C.gray, .03, .06, .03, .19, .4, 0);
    K.b(C.cream, .16, .04, .02, 0, .2, .205);
  },
  stump(K){
    K.c(C.brown, .2, .38, 0, .19, 0, 0, 0, 0, 10); K.c(C.peach, .19, .02, 0, .39, 0, 0, 0, 0, 10);
    K.t(C.brown, .1, .006, 0, .4, 0, HP); K.t(C.brown, .05, .006, 0, .4, 0, HP);
    K.k(C.brown, .06, .12, .17, .04, .1, 0, 0, -1.1, 5); K.k(C.brown, .05, .1, -.16, .04, -.1, 0, 0, 1.1, 5);
    K.s(C.lg, .04, .1, .36, .18, 1, .5, 1); K.c(C.coral, .03, .02, -.12, .41, .05, 0, 0, 0, 8); K.c(C.cream, .008, .04, -.12, .39, .05);   // 작은 버섯
  },
  logpile(K){
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) { const z = (i - (2 - r) / 2) * .26, y = .12 + r * .2; K.c(C.brown, .12, .8, -.05, y, z, 0, 0, HP, 8); K.c(C.peach, .1, .81, -.05, y, z, 0, 0, HP, 8); }
    K.b(C.brown, .04, .32, .04, .4, .16, .3, 0, 0, .3); K.b(C.gray, .12, .08, .02, .44, .32, .3, 0, 0, .3);   // 도끼 (나무 손잡이만 · 날은 회색 판)
  },
  flagline(K, c){
    K.b(C.gray, 1.4, .01, .01, 0, .15, .02, 0, 0, 0);
    const cols = [col(c, C.coral), C.gold, C.lg, C.blue, C.lilac, C.orange];
    for (let i = 0; i < 9; i++) { const x = -.6 + i * .15, sag = -Math.sin(i / 8 * PI) * .06; K.k(cols[i % cols.length], .06, .14, x, .1 + sag, .03, PI, 0, 0, 3); }
  },
  scope(K, c){
    const f = col(c, C.gold);
    [0, 2.1, 4.2].forEach(a => K.c(C.brown, .015, .8, Math.cos(a) * .15, .38, Math.sin(a) * .15, Math.sin(a) * .2, 0, -Math.cos(a) * .2, 6));
    const t = K.sub(0, .85, 0, -.5); t.c(f, .05, .6, 0, .1, 0, 0, 0, 0, 12); t.c(f, .065, .1, 0, .4, 0, 0, 0, 0, 12); t.c(C.dark, .03, .1, 0, -.22, 0, 0, 0, 0, 10); t.c(GL(C.blue), .055, .01, 0, .45, 0, 0, 0, 0, 12);
    K.s(C.dark, .04, 0, .8, 0);
  },
  hikepack(K, c){
    const f = col(c, C.coral);
    K.b(f, .36, .5, .24, 0, .27, 0); K.s(f, .18, 0, .52, 0, 1, .4, .67); K.b(C.dark, .3, .16, .06, 0, .22, .14);
    K.b(C.dark, .04, .45, .03, -.1, .3, -.13); K.b(C.dark, .04, .45, .03, .1, .3, -.13); K.c(C.blue, .05, .32, .2, .26, 0, 0, 0, 0, 10);
    K.c(C.cream, .07, .3, 0, .62, -.02, 0, 0, HP, 10);   // 말아 둔 매트
  }
};
// 작은 꽃 한 송이 (식탁 꽃병)
function flower2(K, x, y, z){ for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; K.s(C.coral, .025, x + Math.cos(a) * .03, y, z + Math.sin(a) * .03, 1, .5, 1); } K.s(C.gold, .02, x, y + .01, z); K.c(C.lg, .006, .1, x, y - .05, z); }
