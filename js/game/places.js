/* 🏘️ 단지 장소 — 관리사무소 · 경비실(택배함) · 분리수거장 · 공원 · 목표 시설(공사 가림막 ↔ 다 지은 건물) · 정문 표지석
   릴스 섬(동·나무·길)은 그대로 두고, 게임 땅의 앞·오른쪽 띠(complex.belt)와 빈 터 자리에 지어요.
   모양은 기본 도형(kit)으로 만든 뒤 색을 꼭짓점에 구워 한 덩어리로 합쳐요 (그리기 3번 + 간판 1번 → 휴대폰에서 가볍게).
   간판 글씨는 캔버스 한 장에 모아 그려요. 건물·간판에는 이모지를 쓰지 않아요 (이모지는 화면 위 이름표에만). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, kit } from '../world/index.js';
import { esc } from './ui.js';

const FONT = 'Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b; };
// 목표 시설: 이름 → 화면 이름표 이모지 · 모양
const GOAL_KIND = [[/편의점|마트|가게/, 'store', '🏪'], [/놀이터/, 'play', '🎠'], [/헬스|체육|운동/, 'gym', '🏋️'], [/축제|파티|잔치/, 'fest', '🎉']];
export const goalLine = m => m.verb ? m.name + josa(m.name, '이', '가') + ' ' + m.verb : '문을 열어요';   // "입주민 30세대가 되면 문을 열어요"

/* ---------- 간판 글씨 (캔버스 한 장) ---------- */
function rr(x, X, Y, w, h, r){ x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
function fitFont(x, text, weight, size, maxW){ x.font = weight + ' ' + size + 'px ' + FONT; const w = x.measureText(text).width; if (w > maxW) x.font = weight + ' ' + Math.floor(size * maxW / w) + 'px ' + FONT; }
function plate(text, fg = C.gold, bg = C.navy){
  return (x, w, h) => {
    x.fillStyle = C.gold; rr(x, 0, 0, w, h, h * .2); x.fill();
    const b = Math.max(3, h * .08);
    x.fillStyle = bg; rr(x, b, b, w - 2 * b, h - 2 * b, h * .14); x.fill();
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    fitFont(x, text, 900, h * .56, w * .84); x.fillText(text, w / 2, h * .54);
  };
}
// 공사 가림막 팻말: "편의점 공사 중 / 입주민 30세대가 되면 / 문을 열어요 / [■■□□] 지금 4/30"
function board(m, N){
  return (x, w, h) => {
    x.fillStyle = C.gold; rr(x, 0, 0, w, h, h * .07); x.fill();
    x.fillStyle = C.navy; rr(x, h * .035, h * .035, w - h * .07, h - h * .07, h * .05); x.fill();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = C.gold; fitFont(x, m.name + ' 공사 중', 900, h * .17, w * .86); x.fillText(m.name + ' 공사 중', w / 2, h * .18);
    x.fillStyle = C.cream; fitFont(x, '입주민 ' + m.at + '세대가 되면', 700, h * .12, w * .86); x.fillText('입주민 ' + m.at + '세대가 되면', w / 2, h * .38);
    fitFont(x, goalLine(m), 900, h * .12, w * .86); x.fillText(goalLine(m), w / 2, h * .53);
    const bx = w * .12, bw = w * .76, by = h * .66, bh = h * .08, k = Math.max(0, Math.min(1, N / m.at));
    x.fillStyle = C.dark; rr(x, bx, by, bw, bh, bh / 2); x.fill();
    if (k > 0) { const gr = x.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, C.orange); gr.addColorStop(1, C.gold); x.fillStyle = gr; rr(x, bx, by, Math.max(bh, bw * k), bh, bh / 2); x.fill(); }
    x.fillStyle = C.gold; fitFont(x, '지금 ' + N + '/' + m.at, 900, h * .11, w * .86); x.fillText('지금 ' + N + '/' + m.at, w / 2, h * .86);
  };
}
function makeAtlas(){
  const S = 1024, cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const items = [];
  const A = { tex, items,
    add(w, h, hp, draw){ const it = { w, h, hp, draw }; items.push(it); return it; },   // w·h = 간판 크기(m), hp = 글씨 높이(px)
    // 선반 쌓기: 넘치면 조금씩 줄여서 다시
    pack(){
      for (let k = 1; k > .3; k *= .88) {
        let x = 0, y = 0, rowH = 0, ok = true;
        const order = items.slice().sort((a, b) => b.hp - a.hp);
        for (const it of order) {
          it.ph = Math.round(it.hp * k); it.pw = Math.min(S, Math.round(it.ph * it.w / it.h));
          if (x + it.pw > S) { x = 0; y += rowH + 6; rowH = 0; }
          if (y + it.ph > S) { ok = false; break; }
          it.px = x; it.py = y; x += it.pw + 6; rowH = Math.max(rowH, it.ph);
        }
        if (ok) return;
      }
    },
    paint(){
      const x = cv.getContext('2d');
      x.clearRect(0, 0, S, S);
      items.forEach(it => { x.save(); x.translate(it.px, it.py); x.beginPath(); x.rect(0, 0, it.pw, it.ph); x.clip(); it.draw(x, it.pw, it.ph); x.restore(); });
      tex.needsUpdate = true;
    },
    uv(it){ return [it.px / S, (it.px + it.pw) / S, 1 - (it.py + it.ph) / S, 1 - it.py / S]; }
  };
  return A;
}

/* ---------- 색을 꼭짓점에 구워서 합치기 (재료 3가지: 보통 · 빛나는 것 · 유리) ---------- */
function bake(root){
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  const bins = { lam: [], glow: [], glass: [] }, meshes = [];
  root.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.material.map) meshes.push(o); });
  meshes.forEach(m => {
    const src = m.material, kind = src.isMeshBasicMaterial ? 'glow' : src.transparent ? 'glass' : 'lam';
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld));
    ['uv', 'uv1', 'uv2'].forEach(a => { if (g.attributes[a]) g.deleteAttribute(a); });
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = src.color;
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    bins[kind].push(g);
    m.removeFromParent();
  });
  const mats = {
    lam: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    glass: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .42, depthWrite: false })
  };
  for (const k in bins) if (bins[k].length) { root.add(new THREE.Mesh(mergeGeometries(bins[k]), mats[k])); bins[k].forEach(g => g.dispose()); }
}

/* ---------- 모양 (앞면 = +z, 바닥 가운데 = 0) ---------- */
const lit = c => '*' + c;
function tree(K, x, z, s, cone){
  K.ct(C.brown, .09 * s, .12 * s, .5 * s, x, .25 * s, z, 0, 0, 0, 6);
  if (cone) K.k(C.dg, .55 * s, 1.5 * s, x, 1.25 * s, z, 0, 0, 0, 6);
  else K.s(C.lg, .62 * s, x, s, z, 1, 1.1, 1, 0, x, 0);
}
function bench(K, x, z, ry){
  const S = K.sub(x, 0, z, 0, ry);
  S.b(C.brown, .5, .04, .15, 0, .16, 0); S.b(C.brown, .5, .12, .03, 0, .26, -.07);
  [-.2, .2].forEach(dx => S.b(C.dark, .04, .15, .14, dx, .075, 0));
}
function signPost(K, sign, key, x, z, w, h, y){ K.b(C.brown, .04, y, .04, x, y / 2, z - .03); sign(K, key, w, h, x, y + h / 2 - .02, z); }
const MODELS = {
  office(K, sign){   // 관리사무소 + 공지판
    K.b(C.mold, 2.06, .06, 1.36, .3, .03, 0);
    K.b(C.cream, 2.0, .72, 1.3, .3, .42, 0);
    K.b(C.gray, 2.12, .08, 1.42, .3, .82, 0);
    K.b(C.mold, 2.12, .1, .06, .3, .91, .68);
    [-.3, .9].forEach(x => { K.b(C.dark, .5, .3, .02, x, .45, .655); K.b(lit(C.warm2), .44, .24, .02, x, .45, .662); });
    K.b(C.orange, .3, .46, .03, .3, .29, .665); K.b(C.gold, .03, .05, .02, .4, .3, .685);
    K.b(C.gray, .52, .04, .22, .3, .56, .76);
    [0, .6].forEach(x => K.b(C.dark, .03, .24, .03, x, 1.0, .5));
    sign(K, 'office', 1.3, .24, .3, 1.06, .52);
    // 공지판 (왼쪽 앞)
    [-1.22, -.78].forEach(x => K.b(C.dark, .04, .52, .04, x, .26, .4));
    K.b(C.brown, .52, .36, .05, -1.0, .52, .4); K.b(C.cream, .46, .3, .01, -1.0, .52, .43);
    K.b(C.pale, .12, .12, .01, -1.13, .55, .44); K.b(C.gold, .1, .14, .01, -.99, .53, .44); K.b(C.coral, .1, .09, .01, -.86, .57, .44); K.b(C.peach, .14, .06, .01, -.9, .45, .44);
    K.b(C.gray, .6, .04, .12, -1.0, .72, .4);
  },
  guard(K, sign){   // 경비실 + 택배함 + 택배 상자
    K.b(C.mold, .95, .06, .95, -.55, .03, 0);
    K.b(C.cream, .85, .7, .85, -.55, .41, 0);
    K.b(C.dark, .66, .27, .02, -.55, .42, .43); K.b(lit(C.warm), .6, .21, .02, -.55, .42, .437);
    K.b(C.dark, .02, .27, .5, -.985, .42, 0); K.b(lit(C.warm), .02, .21, .44, -.99, .42, 0);
    K.b(C.gray, 1.0, .07, 1.0, -.55, .795, 0);
    sign(K, 'guard', .7, .15, -.55, .655, .432);
    K.b(C.lilac, 1.1, .74, .36, .55, .37, -.15); K.b(C.gray, 1.14, .05, .4, .55, .765, -.15);
    const dc = [C.gold, C.peach, C.cream, C.coral];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) K.b(dc[(r + c) % 4], .23, .19, .02, .55 + (c - 1.5) * .26, .14 + r * .23, .04);
    [.43, .67].forEach(x => K.b(C.dark, .03, .16, .03, x, .86, -.1));
    sign(K, 'parcel', .55, .16, .55, .9, -.07);
    K.b(C.peach, .26, .2, .22, .3, .1, .3); K.b(C.orange, .06, .012, .23, .3, .206, .3);
    K.b(C.peach, .22, .17, .2, .66, .085, .32); K.b(C.peach, .18, .14, .17, .64, .24, .31); K.b(C.orange, .05, .012, .18, .64, .316, .31);
  },
  recycle(K, sign){   // 분리수거장: 지붕 + 5가지 통 (플라스틱·캔·종이·비닐·유리)
    K.b(C.mold, 2.1, .04, 1.2, 0, .02, 0);
    K.b(C.lilac, 2.0, .66, .08, 0, .37, -.52);
    [-.98, .98].forEach(x => { K.b(C.lilac, .08, .66, .5, x, .37, -.3); K.b(C.dark, .06, .8, .06, x, .4, .5); });
    K.b(C.indigo, 2.24, .06, 1.34, 0, .8, -.02, -.1);
    BIN_COLORS.forEach((c, k) => { const x = (k - 2) * .38; K.b(c, .32, .42, .38, x, .23, -.12); K.b(C.dark, .34, .05, .4, x, .465, -.12); });
    sign(K, 'recycle', 1.2, .17, 0, .66, .54);
  },
  park(K, sign){   // 공원: 광장 · 연못 · 벤치 · 나무 · 꽃 · 가로등
    K.c(C.lilac, .58, .03, -.35, .015, .05, 0, 0, 0, 14);
    K.c(C.mold, .47, .025, .78, .0125, -.25, 0, 0, 0, 12); K.c(C.blue, .42, .03, .78, .015, -.25, 0, 0, 0, 12);
    bench(K, -.35, -.45, 0); bench(K, .2, .45, Math.PI);
    tree(K, -1.15, -.45, .55, false); tree(K, 1.2, .45, .5, true); tree(K, .2, -.62, .45, false);
    [[C.coral, -.9, .3], [C.gold, -.8, .4], [C.pale, -.95, .45], [C.coral, .5, .62], [C.gold, .62, .55], [C.pale, -.05, .55]].forEach(([c, x, z]) => { K.s(c, .05, x, .06, z); K.s(C.dg, .045, x + .04, .03, z - .03); });
    K.c(C.dark, .025, .7, .45, .35, .05); K.s(lit(C.gold), .07, .45, .72, .05);
    signPost(K, sign, 'park', -1.05, .66, .5, .18, .3);
  },
  hoard(K, sign, key, next){   // 공사 가림막 + 팻말 (다음 목표면 크레인까지)
    K.b(C.brown, 1.8, .03, 1.5, 0, .015, 0);
    [.78, -.78].forEach(z => { K.b(C.cream, 1.9, .48, .04, 0, .24, z); K.b(C.orange, 1.9, .07, .045, 0, .37, z); K.b(C.orange, 1.9, .04, .045, 0, .06, z); });
    [.93, -.93].forEach(x => { K.b(C.cream, .04, .48, 1.6, x, .24, 0); K.b(C.orange, .045, .07, 1.6, x, .37, 0); K.b(C.orange, .045, .04, 1.6, x, .06, 0); });
    if (next) {
      K.b(C.gold, .08, 1.6, .08, -.45, .8, -.35); K.b(C.gold, 1.45, .06, .06, -.2, 1.6, -.35);
      K.b(C.gray, .2, .14, .14, -.82, 1.6, -.35); K.b(C.orange, .14, .12, .12, -.45, 1.5, -.35);
      K.b(C.dark, .012, .42, .012, .38, 1.37, -.35); K.b(C.orange, .07, .06, .07, .38, 1.13, -.35); K.b(C.coral, .42, .05, .07, .38, 1.08, -.35);
      [[-.15, -.4], [.45, -.4], [-.15, .1], [.45, .1]].forEach(([x, z]) => K.b(C.gray, .07, .55, .07, x, .29, z));
      K.b(C.gray, .72, .05, .62, .15, .58, -.15);
    }
    [-.78, .78].forEach(x => { K.k(C.orange, .06, .18, x, .09, 1.0); K.c(C.cream, .045, .03, x, .1, 1.0); });
    [-.5, .5].forEach(x => K.b(C.dark, .03, .48, .03, x, .24, .86));
    sign(K, key, 1.25, .75, 0, .62, .9);
  },
  store(K, sign, key){   // 편의점
    K.b(C.mold, 1.9, .06, 1.5, 0, .03, 0);
    K.b(C.cream, 1.8, .74, 1.3, 0, .43, -.05);
    K.b(lit(C.warm2), 1.3, .42, .02, -.15, .34, .61);
    [-.58, -.15, .28].forEach(x => K.b(C.dark, .03, .42, .03, x, .34, .625));
    K.b(C.dark, .3, .5, .015, .62, .3, .605); K.b(lit(C.pale), .26, .46, .02, .62, .3, .612);
    for (let k = 0; k < 6; k++) K.b(k % 2 ? C.gold : C.orange, .31, .06, .3, -.775 + k * .31, .62, .74, .25);
    K.b(C.gray, 1.88, .07, 1.38, 0, .835, -.05);
    [-.35, .35].forEach(x => K.b(C.dark, .03, .22, .03, x, .97, .38));
    sign(K, key, 1.0, .26, 0, 1.03, .42);
  },
  play(K, sign, key){   // 놀이터: 미끄럼틀 · 그네 · 시소
    K.b(C.peach, 1.8, .03, 1.4, 0, .015, 0);
    [.72, -.72].forEach(z => K.b(C.mold, 1.9, .06, .05, 0, .03, z)); [.93, -.93].forEach(x => K.b(C.mold, .05, .06, 1.5, x, .03, 0));
    K.b(C.gold, .36, .05, .36, -.45, .5, -.25);
    [[-.61, -.41], [-.29, -.41], [-.61, -.09], [-.29, -.09]].forEach(([x, z]) => K.b(C.orange, .04, .5, .04, x, .25, z));
    K.k(C.coral, .3, .26, -.45, .66, -.25, 0, Math.PI / 4, 0, 4);
    K.b(C.orange, .2, .03, .78, -.45, .27, .24, .65);
    [-.55, -.35].forEach(x => K.b(C.dark, .03, .52, .03, x, .26, -.5)); [.12, .27, .42].forEach(y => K.b(C.dark, .2, .02, .02, -.45, y, -.5));
    [-.12, .12].forEach(z => { K.b(C.plum, .04, .64, .04, .05, .3, -.25 + z, -z * 1.6); K.b(C.plum, .04, .64, .04, .85, .3, -.25 + z, -z * 1.6); });
    K.b(C.plum, .84, .04, .04, .45, .6, -.25);
    [.28, .62].forEach(x => { [-.05, .05].forEach(dx => K.b(C.dark, .01, .38, .01, x + dx, .41, -.25)); K.b(C.orange, .16, .025, .08, x, .22, -.25); });
    K.b(C.gray, .08, .1, .1, .45, .05, .4); K.b(C.coral, .9, .035, .1, .45, .12, .4, 0, 0, .12);
    signPost(K, sign, key, -.62, .68, .5, .16, .3);
  },
  gym(K, sign, key){   // 헬스장 (2층 + 옥상 아령)
    K.b(C.mold, 1.9, .06, 1.5, 0, .03, 0);
    K.b(C.lilac, 1.8, 1.24, 1.3, 0, .68, -.05);
    [[.38, C.warm], [.98, C.warm2]].forEach(([y, c]) => { K.b(C.dark, 1.5, .34, .02, 0, y, .605); K.b(lit(c), 1.44, .28, .02, 0, y, .612); });
    [-.36, .36].forEach(x => K.b(C.dark, .03, .3, .03, x, .98, .62));
    K.b(C.mold, 1.82, .05, 1.32, 0, .68, -.05);
    K.b(C.gray, 1.88, .07, 1.38, 0, 1.335, -.05);
    K.c(C.dark, .03, 1.0, 0, 1.55, -.05, 0, 0, Math.PI / 2);
    [-.42, .42].forEach(x => K.c(C.orange, .16, .07, x, 1.55, -.05, 0, 0, Math.PI / 2)); [-.35, .35].forEach(x => K.c(C.dark, .12, .05, x, 1.55, -.05, 0, 0, Math.PI / 2));
    [-.25, .25].forEach(x => K.b(C.gray, .06, .17, .1, x, 1.44, -.05));
    sign(K, key, .9, .2, 0, .68, .625);
  },
  fest(K, sign, key){   // 단지 축제: 무대 · 포장마차 · 줄 조명
    K.b(C.lilac, 1.8, .03, 1.4, 0, .015, 0);
    K.b(C.plum, 1.0, .16, .55, 0, .08, -.42); K.b(C.orange, 1.0, .6, .04, 0, .46, -.68); K.b(lit(C.gold), 1.0, .04, .05, 0, .78, -.66);
    sign(K, key, .8, .2, 0, .56, -.655);
    [-.65, .65].forEach(x => {
      K.b(C.cream, .42, .26, .3, x, .13, .3);
      [[-.19, -.14], [.19, -.14], [-.19, .44], [.19, .44]].forEach(([dx, dz]) => K.b(C.dark, .025, .5, .025, x + dx, .25, dz + .0));
      for (let k = 0; k < 3; k++) K.b(k % 2 ? C.cream : C.coral, .15, .03, .66, x - .15 + k * .15, .51, .15);
    });
    [-.9, .9].forEach(x => K.c(C.dark, .02, .8, x, .4, .1));
    for (let k = 0; k <= 8; k++) K.s(lit([C.gold, C.warm, C.pale][k % 3]), .04, -.8 + k * .2, .76 - .08 * Math.sin(Math.PI * k / 8), .1);
  },
  hall(K, sign, key){   // 이름을 모르는 목표 시설: 작은 건물 + 옥상 간판
    K.b(C.mold, 1.9, .06, 1.5, 0, .03, 0);
    K.b(C.cream, 1.8, .74, 1.3, 0, .43, -.05);
    [-.45, .45].forEach(x => { K.b(C.dark, .62, .32, .02, x, .42, .605); K.b(lit(C.warm), .56, .26, .02, x, .42, .612); });
    K.b(C.gray, 1.88, .07, 1.38, 0, .835, -.05);
    [-.35, .35].forEach(x => K.b(C.dark, .03, .22, .03, x, .97, .38));
    sign(K, key, 1.0, .26, 0, 1.03, .42);
  },
  gate(K, sign){   // 정문 표지석 + 꽃밭
    K.b(C.brown, 1.7, .05, .5, 0, .025, .32);
    K.b(C.mold, 1.5, .42, .3, 0, .26, -.05); K.b(C.gray, 1.6, .06, .38, 0, .5, -.05);
    sign(K, 'gate', 1.3, .27, 0, .27, .102);
    for (let k = 0; k < 9; k++) { const x = -.72 + k * .18; K.s([C.coral, C.gold, C.pale][k % 3], .05, x, .09, .32 + (k % 2 ? .08 : -.06)); K.s(C.dg, .05, x + .05, .06, .32 + (k % 2 ? -.06 : .08)); }
  }
};
// 분리수거 통 색 (플라스틱 · 캔 · 종이 · 비닐 · 유리) — 3단계 미니게임과 같은 색
export const BIN_COLORS = [C.blue, C.gray, C.peach, C.plum, C.dg];

/* ---------- 단지에 배치 ---------- */
export function buildPlaces(scene, complex, cfg, core){
  const { Lr, L, G, N } = complex, B = complex.belt;
  const root = new THREE.Group(); scene.add(root);
  const K = kit(root);
  const atlas = makeAtlas(), slots = {}, signs = [], draws = {};   // draws: 간판 이름 → [글씨 높이(px), 그리기]
  const sign = (Kx, key, w, h, x, y, z) => {
    if (!slots[key]) slots[key] = atlas.add(w, h, draws[key][0], draws[key][1]);
    const o = new THREE.Object3D(); o.position.set(x, y, z); Kx.g.add(o); signs.push({ key, w, h, o });
  };
  const xc = Lr.x + Lr.S / 2, zc = Lr.z + Lr.S / 2, x0 = L.x - L.S / 2, z0 = L.z - L.S / 2;
  const list = [];
  const ms = (cfg.milestones || []).filter(m => m && m.at > 0 && m.name).slice().sort((a, b) => a.at - b.at);
  const nextAt = (ms.find(m => m.at > N) || {}).at;

  // 간판 글씨
  draws.office = [100, plate('관리사무소')];
  draws.guard = [84, plate('경비실', C.navy, C.cream)];
  draws.parcel = [84, plate('택배함')];
  draws.recycle = [92, plate('분리수거장', C.cream)];
  draws.park = [84, plate('공원', C.cream, C.dg)];
  draws.gate = [110, plate(cfg.name || '랜선아파트')];

  function place(id, model, x, z, ry, fw, fd, info){
    const S = K.sub(x, 0, z, 0, ry);
    MODELS[model](S, sign, info.key, info.next);
    const p = Object.assign({ id, x, z, ry, fw, fd, g: S.g }, info);
    list.push(p);
    return p;
  }

  // 앞쪽 띠 (+z): 모서리에서 왼쪽으로 관리사무소 · 분리수거장 · 공원
  const zF = zc + B * .36, xR = xc + B * .36;
  let cx = xc - .15;
  [['office', 2.6, 1.4, '📋', '관리사무소', C.cream], ['recycle', 2.1, 1.2, '♻️', '분리수거장', C.lilac], ['park', 2.9, 1.6, '🌳', '공원', C.lg]].forEach(([id, w, d, emoji, name, col]) => {
    place(id, id, cx - w / 2, zF, 0, w, d, { kind: id, emoji, name, col });
    cx -= w + .35;
  });
  // 오른쪽 띠 (+x): 모서리에서 뒤로 목표 시설 (자리가 모자라면 앞쪽 띠 왼쪽 끝으로)
  let cz = zc - .15;
  ms.forEach((m, k) => {
    const w = 1.9, done = N >= m.at, gk = (GOAL_KIND.find(([re]) => re.test(m.name)) || [0, 'hall', '🏗️']);
    const key = 'goal' + k;
    draws[key] = done ? [92, plate(m.name, gk[1] === 'play' ? C.cream : C.gold, gk[1] === 'play' ? C.plum : C.navy)] : [236, board(m, N)];
    const info = { kind: 'goal', key, next: m.at === nextAt, emoji: done ? gk[2] : '🚧', name: m.name + (done ? '' : ' 공사 중'), col: done ? C.gold : C.peach, goal: Object.assign({}, m, { done, idx: k }) };
    const model = done ? gk[1] : 'hoard';
    if (cz - w >= z0 + .2) { place(key, model, xR, cz - w / 2, Math.PI / 2, w, 1.6, info); cz -= w + .25; }
    else if (cx - w >= x0 + .2) { place(key, model, cx - w / 2, zF, 0, w, 1.6, info); cx -= w + .35; }
  });
  // 빈 터 자리 (섬 앞 모서리): 경비실 + 택배함 — 정문 쪽(카메라 쪽)을 봐요
  const pp = G.plotPos(Lr);
  place('guard', 'guard', pp.x, pp.z, Math.PI / 4, 2.2, 1.0, { kind: 'guard', emoji: '📦', name: '경비실 · 택배', col: C.cream });
  // 정문 표지석 (띠 모서리) — 꾸밈만
  { const S = K.sub(xc + B * .36, 0, zc + B * .36, 0, Math.PI / 4); MODELS.gate(S, sign); }
  // 바깥 산책로
  const pz = zc + B - .5, px = xc + B - .5;
  K.b(C.lilac, px + .22 - (x0 + .25), .03, .44, (x0 + .25 + px + .22) / 2, .015, pz);
  K.b(C.lilac, .44, .03, pz + .22 - (z0 + .25), px, .015, (z0 + .25 + pz + .22) / 2);

  // 상자 (누르기 · 카메라 맞추기 · 이름표 자리)
  root.updateMatrixWorld(true);
  list.forEach(p => {
    p.box = new THREE.Box3().setFromObject(p.g).expandByScalar(.08);
    const b = p.box;
    p.pts = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) p.pts.push(new THREE.Vector3(x, y, z));
    p.anchor = new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y + .18, (b.min.z + b.max.z) / 2);
    p.face = p.ry;   // 앞면 방향 (0 = +z, π/2 = +x)
    const c = Math.cos(p.ry), s = Math.sin(p.ry);
    p.foot = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => { const lx = a * p.fw / 2, lz = e * p.fd / 2; return [p.x + lx * c + lz * s, p.z - lx * s + lz * c]; });
  });

  // 띠의 빈 곳에 나무 (릴스 섬 나무와 같은 모양, 조금 작게)
  const rnd = core ? core.rng(4242 + complex.ND) : Math.random;
  const free = (x, z, r) => list.every(p => x < p.box.min.x - r || x > p.box.max.x + r || z < p.box.min.z - r || z > p.box.max.z + r) && Math.hypot(x - (xc + B * .36), z - (zc + B * .36)) > 1.1 + r;
  for (let x = x0 + .7; x < xc - .3; x += 1.1 + rnd() * .35) { const z = zF + (rnd() - .5) * .5, s = .55 + rnd() * .3; if (free(x, z, .4 * s + .15)) tree(K, x, z, s, rnd() < .5); }
  for (let z = z0 + .7; z < zc - .3; z += 1.1 + rnd() * .35) { const x = xR + (rnd() - .5) * .5, s = .55 + rnd() * .3; if (free(x, z, .4 * s + .15)) tree(K, x, z, s, rnd() < .5); }

  // 간판: 글씨 캔버스 한 장 + 판 하나로 합쳐요
  atlas.pack(); atlas.paint();
  const inv = root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  const geos = signs.map(s => {
    const g = new THREE.PlaneGeometry(s.w, s.h), [u0, u1, v0, v1] = atlas.uv(slots[s.key]), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    s.o.updateMatrixWorld(true);
    g.applyMatrix4(m4.multiplyMatrices(inv, s.o.matrixWorld));
    s.o.removeFromParent();
    return g;
  });
  bake(root);
  [...root.children].forEach(c => { if (!c.isMesh) root.remove(c); });   // 빈 묶음 정리
  if (geos.length) { const sg = mergeGeometries(geos); geos.forEach(g => g.dispose()); root.add(new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ map: atlas.tex }))); }

  /* ---------- 이름표 (화면 위 HTML) ---------- */
  function mountLabels(box){
    list.forEach(p => {
      const b = document.createElement('button');
      b.className = 'plabel off'; b.dataset.place = p.id; b.setAttribute('aria-label', p.name);
      b.innerHTML = '<i>' + p.emoji + '</i><span>' + esc(p.name) + '</span>';
      box.appendChild(b); p.el = b; p.lv = -1;
    });
  }
  // 가까이 가면 이름까지, 조금 멀면 이모지만, 멀면 숨겨요. 이름표끼리 겹치면 중요한 것(경비실·관리사무소·다음 목표)만
  const rank = p => p.kind === 'guard' ? 0 : p.kind === 'office' ? 1 : p.next ? 2 : p.kind === 'goal' ? 4 : 3;
  const order = () => list.slice().sort((a, b) => rank(a) - rank(b));
  let sorted = null;
  function updateLabels(rig, view, on){
    const ppm = rig.pxPerM(), lv = !on ? 0 : ppm >= 46 ? 2 : ppm >= 30 ? 1 : 0, taken = [];
    sorted = sorted || order();
    sorted.forEach(p => {
      if (!p.el) return;
      let show = lv;
      if (lv) {
        const s = rig.toScreen(p.anchor), w = lv === 2 ? 44 + 13 * p.name.length : 32, h = 40;
        const r = [s.x - w / 2 - 3, s.y - h, s.x + w / 2 + 3, s.y];
        if (s.x < view.x0 - 10 || s.x > view.x1 + 10 || s.y < view.y0 + 24 || s.y > view.y1 - 4) show = 0;
        else if (taken.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) show = 0;
        else { taken.push(r); p.el.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px) translate(-50%,-100%)'; }
      }
      if (show !== p.lv) { p.lv = show; p.el.classList.toggle('off', !show); p.el.classList.toggle('dot', show === 1); }
    });
  }
  function pick(ray){
    let best = null; const v = new THREE.Vector3();
    list.forEach(p => { const h = ray.intersectBox(p.box, v); if (h) { const d = h.distanceTo(ray.origin); if (!best || d < best.dist) best = { place: p, dist: d }; } });
    return best;
  }
  return { root, list, byId: id => list.find(p => p.id === id), milestones: ms, nextAt, pick, mountLabels, updateLabels, refreshText: () => atlas.paint() };
}
