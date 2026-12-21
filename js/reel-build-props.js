/* 🧸 '방 짓기' 릴스 전용 소품 (build.html · js/reel-build.js)
   댓글 주문에 맞춘 새 소품 + 방 설계(data/rooms-designed.js)의 물건 하나를 만드는 도구.
   · 새 소품: otter 수달(작은 나무 물통 안) · jelly 해파리 모빌(천장에 매달려 빛나요) · whale 고래 인형 · belljar 유리 종 속 나비 · tank 빛나는 어항
   · 효과: makeButterflies 방 안을 날아다니는 유리 나비 (불이 켜지면 나타나요)
   · 그 밖에는 꾸미기 아이템(js/game/items3d.js makeItem) · 예전 소품('prop:이름' · js/reel-props.js makeProp)을 그대로 써요
   · 기본 도형(상자·원기둥·원뿔·구·도넛)과 팔레트 색만 · 저작권 캐릭터 없음 */
import * as THREE from 'three';
import { C, kit, mat } from './world/index.js';
import { makeItem } from './game/items3d.js';
import { makeProp } from './reel-props.js';
import { itemInfo } from './room-items.js';

const PI = Math.PI, HP = PI / 2;
const col = (c, def) => (c && C[c]) || def;
const G = c => '*' + c;   // 빛나는 색

// 위쪽 반구 (해파리 머리)
const DOME = new THREE.SphereGeometry(1, 18, 8, 0, PI * 2, 0, HP);

/* ---------- 새 소품 ---------- */
const NEW = {
  // 🦦 수달: 물이 찰랑이는 작은 나무 물통 안에서 조개를 안고 있어요
  otter(K, c, A){
    K.ct(C.brown, .31, .27, .26, 0, .13, 0, 0, 0, 0, 18);
    K.t(C.mold, .305, .02, 0, .255, 0, HP, 0, 0);
    [.07, .19].forEach(y => K.t(C.dark, .29 + (y - .07) * .15, .012, 0, y, 0, HP, 0, 0));
    K.c(C.blue, .285, .02, 0, .238, 0, 0, 0, 0, 18);
    [[-.17, .07], [.15, -.12], [.2, .12]].forEach(([x, z]) => K.s(C.pale, .02, x, .252, z, 1, .5, 1));
    const o = K.sub(0, .2, .02), F = col(c, C.brown);
    o.s(F, .13, 0, .1, 0, 1, 1.15, .9, 0, 0, 0, 1);
    o.s(C.cream, .095, 0, .1, .06, 1, 1.05, .6, 0, 0, 0, 1);
    o.s(F, .115, 0, .3, .01, 1.05, .92, .95, 0, 0, 0, 1);
    o.s(C.cream, .07, 0, .275, .08, 1.15, .72, .7, 0, 0, 0, 1);
    o.s(C.dark, .022, 0, .3, .135, 1.2, .9, .8);
    o.s(C.dark, .015, -.048, .34, .095); o.s(C.dark, .015, .048, .34, .095);
    o.s(C.coral, .018, -.075, .29, .09, 1, .6, .4); o.s(C.coral, .018, .075, .29, .09, 1, .6, .4);
    o.s(F, .032, -.095, .39, -.005, 1, 1, .7); o.s(F, .032, .095, .39, -.005, 1, 1, .7);
    [-1, 1].forEach(s => { o.b(C.cream, .07, .004, .004, s * .07, .282, .1, 0, 0, s * .12); o.b(C.cream, .07, .004, .004, s * .07, .27, .1, 0, 0, s * -.08); });
    o.s(F, .036, -.055, .19, .1, 1, .8, 1); o.s(F, .036, .055, .19, .1, 1, .8, 1);
    o.s(C.peach, .042, 0, .2, .13, 1.1, .55, .5);
    A(t => { o.g.position.y = .2 + .012 * Math.sin(t * 2.1); o.g.rotation.z = .05 * Math.sin(t * 1.3); });
  },
  // 🪼 해파리 모빌: 나무 고리에 빛나는 해파리 다섯 마리 (천천히 돌아요) — 매다는 점이 0, 아래로 내려와요
  jelly(K, c, A){
    K.b(C.gray, .006, .34, .006, 0, -.17, 0);
    const R = K.sub(0, -.34, 0);
    R.t(C.mold, .3, .014, 0, 0, 0, HP, 0, 0);
    [0, 2.1, 4.2].forEach(a => R.b(C.gray, .004, .37, .004, Math.cos(a) * .15, .16, Math.sin(a) * .15, Math.sin(a) * .66, 0, -Math.cos(a) * .66));
    const cols = [C.lilac, C.peach, C.blue, C.pale, C.coral], J = [];
    [[0, .3, -.3], [2.1, .3, -.48], [4.2, .3, -.38], [1.05, .3, -.6], [3.15, .3, -.52]].forEach(([a, rr, dy], i) => {
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      R.b(C.gray, .004, -dy, .004, x, dy / 2, z);
      const j = R.sub(x, dy, z), cc = cols[i % cols.length];
      const head = new THREE.Mesh(DOME, mat(G(cc))); head.scale.set(.08, .07, .08); j.g.add(head);
      j.c(G(C.pale), .06, .012, 0, .004, 0, 0, 0, 0, 14);
      for (let k = 0; k < 5; k++) { const b = k / 5 * PI * 2; j.b(G(cc), .007, .17 - (k % 2) * .05, .007, Math.cos(b) * .045, -.09 + (k % 2) * .025, Math.sin(b) * .045, Math.sin(b) * .2, 0, -Math.cos(b) * .2); }
      J.push({ g: j.g, y: dy, ph: i * 1.3 });
    });
    A(t => { R.g.rotation.y = t * .28; J.forEach(o => { o.g.position.y = o.y + .025 * Math.sin(t * 1.7 + o.ph); o.g.rotation.y = -t * .5; }); });
  },
  // 🐋 고래 인형: 통통한 파란 고래 (머리 = +x · 옆모습은 +z 쪽) · 꼬리를 V자로 번쩍 · 머리 위로 물을 뿜어요
  whale(K, c, A){
    const B = col(c, C.blue), d = 2;
    K.s(B, .24, 0, .23, 0, 1.5, .95, 1, 0, 0, 0, d);                  // 몸통
    K.s(C.cream, .2, .1, .13, 0, 1.45, .55, 1.3, 0, 0, 0, d);         // 배 (옆에서 아래쪽이 하얗게 보여요)
    K.s(B, .13, -.36, .27, 0, 1.25, .8, .8, 0, 0, .4, d);             // 꼬리 줄기
    K.s(B, .085, -.5, .37, 0, 1.2, .8, .75, 0, 0, .75, d);
    K.s(B, .1, -.64, .52, 0, 1.4, .38, .6, 0, 0, 2.21, d);            // 꼬리 지느러미 (V자)
    K.s(B, .1, -.535, .53, 0, 1.4, .38, .6, 0, 0, 1.11, d);
    [-1, 1].forEach(sd => {
      K.s(B, .08, .1, .09, sd * .2, 1.4, .3, .8, 0, sd * .5, -.6, d);  // 옆 지느러미
      K.s(C.dark, .03, .24, .25, sd * .172, 1, 1, 1, 0, 0, 0, 1);      // 눈
      K.s(C.cream, .01, .252, .266, sd * .198);                         // 눈 반짝
      K.s(C.coral, .035, .29, .17, sd * .13, 1, .55, .4, 0, sd * .6, 0, 1);   // 볼
    });
    // 물 뿜기: 방울이 머리 위로 올라갔다 양쪽으로 떨어져요
    const drops = [];
    for (let i = 0; i < 8; i++) drops.push({ m: K.s(G(i % 2 ? C.pale : C.blue), .024 - (i % 3) * .003, .14, .46, 0), sd: i % 2 ? 1 : -1, v: .1 + (i % 4) * .035, ph: i / 8 });
    // 인형 천처럼 부드럽게 · 파란색이 회색으로 죽지 않게 살짝 스스로 빛나요
    const soft = new THREE.MeshLambertMaterial({ color: B, emissive: new THREE.Color(B).multiplyScalar(.32) });
    const body = mat(B);
    K.g.traverse(o => { if (o.isMesh && o.material === body) o.material = soft; });
    A(t => drops.forEach(o => {
      const k = (t * .8 + o.ph) % 1;
      o.m.position.set(.14 + o.sd * o.v * k, .46 + .5 * k - .42 * k * k, (o.ph - .5) * .06 * k);
      o.m.scale.setScalar(Math.max(.001, .024 * (1 - .55 * k)));
    }));
  },
  // 🐠 빛나는 어항 (나무 받침장 위 · 앞(+z)이 유리) — 물이 은은하게 빛나고 물고기 네 마리가 왔다 갔다 · 수초가 흔들리고 거품이 보글보글
  //    v 'top' = 받침장 없이 책상 위에 올려요
  tank(K, c, A, v){
    const onTop = v === 'top', f = col(c, C.cream), W = .92, D = .42, y0 = onTop ? 0 : .44, Hh = .5, T = y0 + .01, top = T + Hh;
    if (onTop) K.g.userData.place = 'top';
    else {
      K.b(f, W + .06, y0, D + .06, 0, y0 / 2, 0);                                 // 받침장
      [-.235, .235].forEach(x => { K.b(C.mold, .4, .32, .012, x, .22, D / 2 + .036); K.s(C.gold, .016, x + (x < 0 ? .15 : -.15), .25, D / 2 + .045); });
    }
    K.b(C.dark, W, .03, D, 0, T + .015, 0);                                       // 유리 틀 (위는 뚫린 테두리 → 위에서 물이 보여요)
    K.b(C.dark, W + .02, .025, .025, 0, top, D / 2); K.b(C.dark, W + .02, .025, .025, 0, top, -D / 2);
    K.b(C.dark, .025, .025, D, W / 2, top, 0); K.b(C.dark, .025, .025, D, -W / 2, top, 0);
    K.b(G(C.blue), W - .04, .004, D - .04, 0, top - .045, 0);                     // 물 위 (반짝)
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => K.b(C.dark, .022, Hh, .022, sx * (W / 2 - .011), T + Hh / 2, sz * (D / 2 - .011)));
    K.b(G(C.pale), W - .08, .012, .03, 0, top - .03, D / 2 - .05);                // 어항 등
    const water = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.blue).multiplyScalar(1.05), transparent: true, opacity: .5, depthWrite: false, toneMapped: false }));
    water.scale.set(W - .03, Hh - .07, D - .03); water.position.set(0, T + .03 + (Hh - .07) / 2, 0); water.renderOrder = 2; K.g.add(water);
    K.b(C.cream, W - .04, .05, D - .04, 0, T + .045, 0);                          // 모래
    [[-.3, .08, C.gray], [-.18, -.1, C.mold], [.28, .1, C.gray], [.1, -.12, C.mold], [.36, -.08, C.peach]].forEach(([x, z, cc]) => K.s(cc, .035, x, T + .075, z, 1.2, .7, 1));
    const weeds = [[-.36, -.1, C.lg, 5], [-.27, .02, C.dg, 4], [.33, -.1, C.dg, 6], [.4, .05, C.lg, 4], [.05, -.13, C.lg, 3]].map(([x, z, cc, n]) => {
      const w = K.sub(x, T + .07, z);
      for (let i = 0; i < n; i++) w.s(cc, .028, Math.sin(i * 1.3) * .012, .03 + i * .055, 0, .7, 1.5, .7);
      return w;
    });
    { const co = K.sub(-.08, T + .07, -.08);   // 산호
      co.c(C.coral, .018, .14, 0, .07, 0); co.c(C.coral, .014, .1, .04, .1, 0, 0, 0, -.6); co.c(C.coral, .014, .09, -.035, .09, 0, 0, 0, .7);
      co.s(C.coral, .02, 0, .15, 0); co.s(C.coral, .016, .07, .14, 0); co.s(C.coral, .016, -.065, .13, 0); }
    K.s(C.pale, .04, .18, T + .08, .06, 1, .5, .8);                               // 조개
    const fish = [[C.orange, .2, .55, 0], [C.gold, .3, .8, 1.7], [C.coral, .14, .65, 3.1], [C.peach, .36, .95, 4.4]].map(([cc, yy, sp, ph]) => {
      const s = K.sub(0, T + yy, 0);
      s.s(cc, .04, 0, 0, 0, 1.5, 1, .55); s.k(cc, .03, .05, -.07, 0, 0, 0, 0, -HP, 4); s.s(C.dark, .008, .038, .01, .02);
      s.g.userData.y0 = T + yy;
      return { s, sp, ph };
    });
    const bub = [0, 1, 2, 3].map(i => K.s(G(C.pale), .012 + (i % 2) * .005, .3, T + .1, -.05));
    A(t => {
      weeds.forEach((w, i) => { w.g.rotation.z = .12 * Math.sin(t * 1.4 + i); w.g.rotation.x = .08 * Math.sin(t * 1.1 + i * 2); });
      fish.forEach(({ s, sp, ph }) => {
        const a = t * sp + ph;
        s.g.position.set(Math.sin(a) * (W / 2 - .12), s.g.userData.y0 + .02 * Math.sin(a * 2.3), Math.cos(a * .8) * .1);
        s.g.rotation.y = Math.cos(a) > 0 ? 0 : PI;
      });
      bub.forEach((b, i) => { const k = (t * .45 + i / 4) % 1; b.position.set(.3 + .015 * Math.sin(t * 3 + i), T + .1 + k * (Hh - .16), -.05); });
    });
  },
  // 🫙 유리 종 안 나비 (책상 위)
  belljar(K, c, A){
    K.c(C.brown, .1, .03, 0, .015, 0, 0, 0, 0, 16); K.c(C.mold, .09, .01, 0, .034, 0, 0, 0, 0, 16);
    K.c('~' + C.blue, .083, .19, 0, .13, 0, 0, 0, 0, 16);
    const top = new THREE.Mesh(DOME, mat('~' + C.blue)); top.scale.set(.083, .07, .083); top.position.y = .225; K.g.add(top);
    K.s(C.mold, .015, 0, .3, 0);
    K.b(C.brown, .008, .1, .008, 0, .085, 0, 0, 0, .15); K.b(C.brown, .006, .05, .006, .015, .12, 0, 0, 0, -.6);
    const b = K.sub(.02, .15, 0);
    const wing = (s, y, w, h) => b.s(G(col(c, C.blue)), w, s * w * .9, y, 0, 1, h, .12, 0, 0, s * .5);
    const wl = [wing(-1, .01, .035, 1.2), wing(1, .01, .035, 1.2), wing(-1, -.025, .025, .9), wing(1, -.025, .025, .9)];
    b.b(C.dark, .006, .045, .006, 0, 0, 0);
    A(t => { b.g.rotation.y = .35 + .35 * Math.sin(t * 1.1); const f = .6 + .4 * Math.sin(t * 5); wl.forEach(m => { m.scale.y = m.userData.h0 * f; }); });
    wl.forEach(m => { m.userData.h0 = m.scale.y; });
  }
};
const NEW_PLACE = { otter: 'floor', jelly: 'hang', whale: 'top', belljar: 'top', tank: 'floor' };
const NEW_SCALE = { otter: 1, jelly: 1.15, whale: 1, belljar: 1.5, tank: 1 };

function makeNew(k, c, v){
  const g = new THREE.Group(), K = kit(g), anim = [];
  NEW[k](K, c, f => anim.push(f), v);
  g.userData.place = g.userData.place || NEW_PLACE[k];
  if (anim.length) g.userData.tick = t => anim.forEach(f => f(t));
  return g;
}

/* ---------- 설계 한 줄 → 물건 ----------
   spec: { k, x, z, y, r, c, s, w }
     k  새 소품(otter·jelly·whale·belljar·tank) · 꾸미기 아이템 이름 · 'prop:이름' 또는 'prop:이름:모양'
     x·z 방 바닥 자리(m · 뒷벽 z=-2 · 왼벽 x=-2) · r 돌림(도) · c 팔레트 색 이름 · s 크기 · v 모양 (tank 'top' = 책상 위 어항)
     y  높이: 바닥 물건 0 · 책상 위 .79 · 침대 위 .5 · 벽 물건 = 가운데 높이 · 매다는 물건 = 매다는 점
     w  벽 물건이 붙는 벽 'B'(뒷벽) · 'L'(왼벽) — 비우면 가까운 벽
   반환: Group (userData: place, tick, size(대략 크기 m)) · 자리·돌림까지 맞춰 둬요 */
export function makeDesignItem(spec){
  const k = String(spec.k || ''), c = spec.c || '';
  let g = null;
  if (NEW[k]) g = makeNew(k, c, spec.v);
  else if (k.startsWith('prop:')) {
    const [, n, v] = k.split(':');
    g = makeProp(n, v);
    g.userData.place = g.userData.place === 'desk' ? 'top' : 'floor';
  } else if (itemInfo(k)) g = makeItem(k, c);
  if (!g) { console.warn('방 짓기: 모르는 물건 ' + k); return null; }
  const place = g.userData.place || 'floor';
  const s = (+spec.s || 1) * (NEW_SCALE[k] || 1);
  if (s !== 1) g.scale.multiplyScalar(s);
  const ry = (+spec.r || 0) * PI / 180;
  if (place === 'wall') {
    const x = +spec.x || 0, z = +spec.z || 0;
    const wall = spec.w || (Math.abs(z + 2) <= Math.abs(x + 2) ? 'B' : 'L');
    const y = spec.y === undefined ? 1.5 : +spec.y;
    if (wall === 'B') { g.position.set(x, y, -1.985); g.rotation.y = 0; }
    else { g.position.set(-1.985, y, z); g.rotation.y = HP; }
  } else if (place === 'hang') {
    g.position.set(+spec.x || 0, spec.y !== undefined ? +spec.y : 2.6, +spec.z || 0); g.rotation.y = ry;
  } else {
    g.position.set(+spec.x || 0, +spec.y || 0, +spec.z || 0); g.rotation.y = ry;
  }
  g.userData.place = place;
  g.userData.key = k;
  return g;
}

/* ---------- 🦋 유리 나비 (방 안을 천천히 날아요) ----------
   n마리 · 방 안 상자(x·z -1.5~1.5, 높이 .8~2.2) 안에서 각자 다른 고리 길로 · 날개는 빛나는 반투명 유리 */
function wingTex(){
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d');
  // 앞날개(위) + 뒷날개(아래) — 오른쪽 날개 모양 (왼쪽은 뒤집어 써요) · 유리처럼 테두리가 밝고 안은 비쳐요
  const shape = () => {
    x.beginPath();
    x.moveTo(4, 64);
    x.bezierCurveTo(30, 6, 104, -4, 122, 30); x.bezierCurveTo(126, 52, 90, 62, 60, 66);
    x.bezierCurveTo(96, 72, 112, 100, 92, 120); x.bezierCurveTo(66, 132, 26, 104, 4, 66);
    x.closePath();
  };
  const g = x.createRadialGradient(8, 64, 2, 40, 64, 124);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(.3, 'rgba(169,196,255,0.55)'); g.addColorStop(.7, 'rgba(154,151,173,0.5)'); g.addColorStop(1, 'rgba(255,227,166,0.6)');
  shape(); x.fillStyle = g; x.fill();
  x.lineWidth = 4; x.strokeStyle = 'rgba(255,255,255,1)'; shape(); x.stroke();
  x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,0.7)';
  [[122, 30], [92, 120], [100, 16], [110, 96], [70, 8]].forEach(([a, b]) => { x.beginPath(); x.moveTo(6, 64); x.quadraticCurveTo((a + 6) / 2, 64 + (b - 64) * .35, a - 8, b + (b < 64 ? 10 : -10)); x.stroke(); });
  x.fillStyle = 'rgba(255,255,255,0.95)'; [[96, 30], [84, 102]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 5, 0, Math.PI * 2); x.fill(); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function makeButterflies(n = 7, seed = 1, colors = [C.blue, C.pale, C.lilac]){
  const group = new THREE.Group(), list = [];
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const tex = wingTex();
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(.5, 0, 0);   // 날개 뿌리가 몸통에 붙게
  const bodyM = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.pale).multiplyScalar(1.6), toneMapped: false });
  const bodyG = new THREE.CylinderGeometry(.006, .004, .07, 6); bodyG.rotateX(HP);
  for (let i = 0; i < n; i++) {
    const hex = colors[i % colors.length];
    const m = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), .35).multiplyScalar(1.25), transparent: true, opacity: .95, depthWrite: false,
      side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending });
    const b = new THREE.Group(), sz = .2 + rnd() * .07;
    const body = new THREE.Mesh(bodyG, bodyM); b.add(body);
    const mk = side => {
      const w = new THREE.Group(), p = new THREE.Mesh(geo, m);
      p.scale.set(sz, sz, 1); p.rotation.x = HP;   // 날개 판은 몸통 옆으로 눕혀요 (앞날개 = 앞쪽 +z)
      if (side < 0) p.scale.x *= -1;
      w.add(p); b.add(w); return w;
    };
    const L = mk(-1), R = mk(1);
    b.traverse(o => { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; });
    group.add(b);
    list.push({ b, L, R, m, ph: rnd() * PI * 2, fl: 9 + rnd() * 5,
      cx: -.7 + rnd() * 1.9, cy: 1.05 + rnd() * .75, cz: -.7 + rnd() * 1.9, ax: .35 + rnd() * .35, ay: .12 + rnd() * .18, az: .35 + rnd() * .35,
      w1: .28 + rnd() * .2, w2: .5 + rnd() * .3, w3: .22 + rnd() * .2 });
  }
  const pos = (o, t) => new THREE.Vector3(o.cx + o.ax * Math.sin(o.w1 * t + o.ph), o.cy + o.ay * Math.sin(o.w2 * t + o.ph * 2), o.cz + o.az * Math.cos(o.w3 * t + o.ph * 1.5));
  return {
    group,
    // t 초 · k 보이는 정도 0~1 (불이 켜지면 1)
    tick(t, k = 1){
      group.visible = k > .01;
      if (!group.visible) return;
      list.forEach((o, i) => {
        const p = pos(o, t), q = pos(o, t + .05);
        o.b.position.copy(p);
        const d = q.sub(p);
        o.b.rotation.set(0, Math.atan2(d.x, d.z), 0);
        o.b.rotateX(-Math.atan2(d.y, Math.hypot(d.x, d.z)) * .6);
        const f = .25 + 1.05 * Math.abs(Math.sin(t * o.fl + o.ph));
        o.L.rotation.z = -f; o.R.rotation.z = f;   // 두 날개가 같이 위로 접혔다 펴져요
        const a = Math.min(1, Math.max(0, k * 1.6 - i * .08));
        o.m.opacity = .9 * a; o.b.scale.setScalar(Math.max(.01, a));
      });
    }
  };
}
