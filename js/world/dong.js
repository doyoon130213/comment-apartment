/* 🏢 아파트 동 — 로비 + 몸통(층수만큼) + 옥상 + 옆벽 'N동' 글씨 + 층마다 창문(InstancedMesh).
   창문은 동마다 InstancedMesh 하나라서 1,000세대도 그리기 횟수가 늘지 않아요. */
import * as THREE from 'three';
import { C, DARK } from './palette.js';
import { kit, mat, mergeStatic } from './kit.js';
import { FH, PL, BD, UW } from './layout.js';
import { basis } from './iso.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// 동끼리 같이 쓰는 모양·재료 (창틀 상자, 창문 판, 창문 재료)
export function makeDongShared(){
  return { unitBox: new THREE.BoxGeometry(1, 1, 1), winGeo: new THREE.PlaneGeometry(.74, .36), winMat: new THREE.MeshBasicMaterial({ toneMapped: false }) };
}

// 동 이름 글씨 (옆벽)
export function dongTexture(label){
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384;
  const x = cv.getContext('2d');
  x.fillStyle = C.cream; x.fillRect(0, 0, 512, 384);
  x.fillStyle = C.orange; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 250px Pretendard, sans-serif'; x.fillText(label, 256, 205);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 🍖 옥상 바베큐장 (km_mj12 요청) — 카메라 쪽에 가장 가까운 동 옥상에만 · 기본 도형 (로고·글자 없음)
//   y = 옥상 바닥 높이 (슬래브 윗면 = y + .14) · 1.6배로 키워서 릴스 전경에서도 보여요 · 앞쪽 가운데 (옥탑·물탱크·안테나와 안 겹쳐요)
export function addRooftopBBQ(K, y){
  const S = 1.6, ry = y + .14, cx = .7, cz = .42;   // S = 배율 · (cx, cz) = 세트 가운데 (옥상 좌표)
  const X = x => cx + x * S, Z = z => cz + z * S, Y = h => ry + h * S;   // 세트 안 좌표 → 옥상 좌표
  const gx = -.6, tx = .37;   // 그릴 · 테이블 (세트 안 좌표)
  K.b(C.dark, .62 * S, .26 * S, .36 * S, X(gx), Y(.3), Z(0)); K.b('*' + C.orange, .5 * S, .03 * S, .26 * S, X(gx), Y(.445), Z(0));   // 숯불 그릴 (숯불은 빛나요)
  K.c(C.gray, .03 * S, .2 * S, X(gx - .24), Y(.1), Z(0)); K.c(C.gray, .03 * S, .2 * S, X(gx + .24), Y(.1), Z(0));                         // 그릴 다리
  K.c(C.cream, .3 * S, .04 * S, X(tx), Y(.36), Z(0)); K.c(C.brown, .03 * S, .32 * S, X(tx), Y(.18), Z(0));                                 // 테이블
  K.c(C.coral, .11 * S, .11 * S, X(tx - .42), Y(.055), Z(0)); K.c(C.gold, .11 * S, .11 * S, X(tx + .42), Y(.055), Z(0));                    // 의자 둘
  K.c(C.gray, .025 * S, 1.1 * S, X(tx), Y(.55), Z(0)); K.c(C.orange, .7, .14 * S, X(tx), Y(1.1) + .07 * S, Z(0), 0, 0, 0, 8);            // 파라솔 기둥 · 지붕 (지붕은 옥상 가장자리 안)
}
// 카메라 쪽에 가장 가까운 동 (단지 전경과 같은 시점) — 릴스와 게임이 같은 동에 바베큐장을 놓아요
export function frontDong(G, ND, az = 38.42 * Math.PI / 180){
  const dir = basis(az).d;
  let best = 0, bv = -Infinity;
  for (let d = 0; d < ND; d++) { const v = G.dongPos(d).dot(dir); if (v > bv) { bv = v; best = d; } }
  return best;
}
// 동 하나: 로비(고정) + 몸통(층수만큼 늘어남) + 옥상(몸통 꼭대기를 따라감) + 층마다 창문
// f0 → f1 로 층수가 안 변하는 동은 전부 한 덩어리로 합쳐요 (그리기 횟수를 줄여서 휴대폰에서 가볍게) · opt.bbq = 옥상에 바베큐장
export function buildDong(parent, d, G, S, f0, f1, opt = {}){
  const { FMAX, PER, PER_DONG, BW } = G;
  const g = new THREE.Group(); g.position.copy(G.dongPos(d)); parent.add(g);
  const grows = f0 !== f1, hFix = f1 * FH;
  const base = new THREE.Group(); g.add(base);
  const body = grows ? new THREE.Group() : base, top = grows ? new THREE.Group() : base;
  if (grows) { body.position.y = PL; g.add(body, top); }
  { const K = kit(base);
    K.b(C.mold, BW + .14, PL, BD + .14, 0, PL / 2, 0);
    // 옆벽 출입구 (뒤쪽 절반) — 앞쪽 절반은 동 이름 자리
    K.b(C.mold, .5, .8, .95, BW / 2 + .25, .4, -.38); K.b(C.orange, .78, .07, 1.25, BW / 2 + .4, .84, -.38);
    K.b('*' + C.warm2, .02, .55, .46, BW / 2 + .505, .3, -.38); }
  { const K = kit(body), y0 = grows ? 0 : PL, hh = grows ? 1 : hFix;   // 몸통: 늘어나는 동은 높이 1짜리를 늘려요
    K.b(C.cream, BW, hh, BD, 0, y0 + hh / 2, 0);
    for (let k = 0; k <= PER; k++) K.b(C.mold, .09, hh, .06, (k - PER / 2) * UW, y0 + hh / 2, BD / 2 + .025); }
  { const K = kit(top), y = grows ? 0 : PL + hFix;   // 옥상
    K.b(C.gray, BW + .16, .14, BD + .16, 0, y + .07, 0);
    K.b(C.mold, BW + .2, .3, .1, 0, y + .29, BD / 2 + .05); K.b(C.mold, BW + .2, .3, .1, 0, y + .29, -BD / 2 - .05);
    K.b(C.mold, .1, .3, BD + .2, BW / 2 + .05, y + .29, 0); K.b(C.mold, .1, .3, BD + .2, -BW / 2 - .05, y + .29, 0);
    K.b(C.cream, 1.3, .75, 1.0, -BW / 2 + 1.2, y + .52, -.2); K.b(C.gray, 1.4, .1, 1.1, -BW / 2 + 1.2, y + .94, -.2);
    K.c(C.lilac, .32, .5, BW / 2 - 1.0, y + .45, -.3, 0, 0, 0, 10); K.c(C.gray, .34, .06, BW / 2 - 1.0, y + .73, -.3, 0, 0, 0, 10);
    K.b(C.gray, .03, .7, .03, BW / 2 - .5, y + .5, .5); K.s('*' + C.orange, .045, BW / 2 - .5, y + .87, .5);
    if (opt.bbq) addRooftopBBQ(K, y); }
  mergeStatic(base); if (grows) { mergeStatic(body); mergeStatic(top); }
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.31), new THREE.MeshLambertMaterial({ map: dongTexture((d + 1) + '동') }));
  label.rotation.y = Math.PI / 2; g.add(label);
  // 층 띠 + 창턱 (층마다 [띠 1개 + 창턱 PER개] 순서 → 보이는 층수만큼만 그려요) · 창문
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const trims = new THREE.InstancedMesh(S.unitBox, mat(C.mold), FMAX * (PER + 1));
  const wins = new THREE.InstancedMesh(S.winGeo, S.winMat, PER_DONG);
  for (let f = 0; f < FMAX; f++) {
    trims.setMatrixAt(f * (PER + 1), m4.compose(v.set(0, PL + (f + 1) * FH - .02, 0), q, s.set(BW + .08, .05, BD + .08)));
    for (let u = 0; u < PER; u++) {
      const k = f * PER + u, x = (u - (PER - 1) / 2) * UW, y = PL + (f + .5) * FH + .03;
      wins.setMatrixAt(k, m4.compose(v.set(x, y, BD / 2 + .012), q, s.set(1, 1, 1)));
      trims.setMatrixAt(f * (PER + 1) + 1 + u, m4.compose(v.set(x, y - .22, BD / 2 + .06), q, s.set(.86, .05, .12)));
      wins.setColorAt(k, DARK);
    }
  }
  [trims, wins].forEach(m => { m.frustumCulled = false; });
  g.add(trims, wins);
  return { d, g, grows, base, body, top, label, trims, wins, state: new Float32Array(PER_DONG).fill(-1), fl: -1 };
}

// 층수 바꾸기 (몸통 늘이기 · 옥상 올리기 · 보이는 창문 수)
export function setFloors(D, f, G){
  if (D.fl === f) return;
  D.fl = f;
  const { FMAX, PER, BW } = G;
  const h = Math.max(.001, f * FH);
  if (D.grows) { D.body.scale.y = h; D.top.position.y = PL + h; }
  const shown = clamp(Math.floor(f + .15), 0, FMAX);
  D.trims.count = shown * (PER + 1); D.wins.count = shown * PER;
  // 옆벽 동 이름: 출입구 차양 위 → 낮은 건물이면 앞쪽 절반에 작게
  const topY = PL + h - .22, sTall = (topY - 1.0) / 1.31;
  if (sTall >= .55) { const sc = Math.min(1, sTall); D.label.scale.set(sc, sc, 1); D.label.position.set(BW / 2 + .008, topY - 1.31 * sc / 2, 0); }
  else { const sc = Math.max(.05, Math.min(.46, (topY - PL - .06) / 1.31)); D.label.scale.set(sc, sc, 1); D.label.position.set(BW / 2 + .008, (PL + .04 + topY) / 2, .58); }
}
