/* 🏙️ 게임 단지 — 릴스(reel.html)가 끝났을 때와 같은 모습으로 지어요 (js/world 공통 코드).
   주민 수 → 동 개수·층수(G.finalFloors) · 입주한 집 = 불 켜진 창 · 빈 집 = 어두운 창 · 다음 입주 자리 = 금색 테두리 */
import * as THREE from 'three';
import { C, DARK, boost, litColorOf, litValue, makeDongShared, buildDong, setFloors, buildGround, placeGround, makeDeco,
  makeClouds, placeClouds, FH, PL, BD, UW } from '../world/index.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const SPARK = boost(new THREE.Color(C.pale), 2.4), GOLD = boost(new THREE.Color(C.gold), 2.4);

export function buildComplex(scene, G, residents, core){
  const N = residents.length, ND = G.dongCount(N), F = G.finalFloors(N);
  const { PER, PER_DONG, BW } = G;
  const SH = makeDongShared();
  const dongs = [];
  for (let d = 0; d < ND; d++) { const D = buildDong(scene, d, G, SH, F[d], F[d]); setFloors(D, F[d], G); dongs.push(D); }
  const L = G.layoutFor(ND);
  const ground = buildGround(scene); placeGround(ground, L);
  const deco = makeDeco(scene, G, ND, core); deco.build(ND);
  // 구름: 릴스처럼 섬 앞쪽에 한 무리 + 돌려 봐도 비어 보이지 않게 뒤쪽에 한 무리
  const cloudsA = makeClouds(scene, core), cloudsB = makeClouds(scene, core);
  const winTotal = F.reduce((a, f) => a + f * PER, 0);
  const totalUnits = ND * PER_DONG;

  // 다음 입주 자리 (빈 창문 금색 테두리, 천천히 반짝여요)
  const emptyMat = new THREE.MeshBasicMaterial({ toneMapped: false, color: C.gold });
  const emptyMark = new THREE.Group(); scene.add(emptyMark);
  [[0, .25, .92, .06], [0, -.25, .92, .06], [.43, 0, .06, .56], [-.43, 0, .06, .56]].forEach(([x, y, w, h]) => {
    const m = new THREE.Mesh(SH.unitBox, emptyMat); m.position.set(x, y, 0); m.scale.set(w, h, .04); emptyMark.add(m);
  });
  const nextIdx = N < totalUnits ? N : -1;
  if (nextIdx >= 0) emptyMark.position.copy(G.winWorld(nextIdx)).add(new THREE.Vector3(0, 0, .1));
  emptyMark.visible = nextIdx >= 0;

  // 창문 색
  const litCol = residents.map(r => litColorOf(r, core));
  const tmp = new THREE.Color(), tmp2 = new THREE.Color();
  const flashes = new Map();   // i → { t0, kind }
  function paintOne(i, now){
    const D = dongs[G.dongOf(i)]; if (!D) return;
    const k = i % PER_DONG, f = flashes.get(i);
    let e = 0;
    if (f) { e = Math.exp(-Math.max(0, now - f.t0) * 2.2) * (1 + .35 * Math.sin((now - f.t0) * 9)); if (now - f.t0 > 2.6) { flashes.delete(i); e = 0; } }
    if (i < N) D.wins.setColorAt(k, litValue(litCol[i], tmp, 1 + 1.5 * Math.max(0, e)));
    else if (e > .004) D.wins.setColorAt(k, tmp.lerpColors(DARK, tmp2.copy(f.kind === 'gold' ? GOLD : SPARK), clamp(e, 0, 1)));
    else D.wins.setColorAt(k, DARK);
    D.wins.instanceColor.needsUpdate = true;
  }
  for (let i = 0; i < N; i++) paintOne(i, 0);

  return {
    N, ND, F, L, G, dongs, ground, deco, winTotal, nextIdx,
    // 창문 반짝 (고른 집 · 빈집)
    flash(i, kind = 'lit', now = performance.now() / 1000){ if (i < 0 || i >= totalUnits) return; flashes.set(i, { t0: now, kind }); paintOne(i, now); },
    // 매 장면: 반짝임 · 다음 입주 자리 · 구름. 움직이는 게 남아 있으면 true
    update(now, az){
      flashes.forEach((f, i) => paintOne(i, now));
      if (emptyMark.visible) { const ph = now * 3; emptyMark.scale.setScalar(1 + .06 * Math.sin(ph)); emptyMat.color.copy(GOLD).multiplyScalar(.75 + .25 * Math.sin(ph)); }
      const tc = 12 * Math.sin(now / 30), phi = Math.PI / 2 - az;   // 구름은 천천히 오갔다 돌아와요 (멀리 떠나지 않게)
      placeClouds(cloudsA, L, tc, phi); placeClouds(cloudsB, L, tc + 7, phi + Math.PI);
      return flashes.size > 0;
    },
    // 동 상자 (눌렀는지 확인용)
    dongBox(d){
      const p = G.dongPos(d), top = PL + F[d] * FH + .3;
      return new THREE.Box3(new THREE.Vector3(p.x - BW / 2 - .08, 0, p.z - BD / 2 - .08), new THREE.Vector3(p.x + BW / 2 + .08, top, p.z + BD / 2 + .1));
    },
    // 화면에서 누른 곳 → { d, i(창문, 없으면 -1), point }
    pick(ray){
      let best = null;
      const v = new THREE.Vector3();
      for (let d = 0; d < ND; d++) {
        const hit = ray.intersectBox(this.dongBox(d), v);
        if (!hit) continue;
        const dist = hit.distanceTo(ray.origin);
        if (best && dist >= best.dist) continue;
        const p = G.dongPos(d), lx = hit.x - p.x, ly = hit.y, lz = hit.z - p.z;
        let i = -1;
        if (lz > BD / 2 - .02 && ly > PL && ly < PL + F[d] * FH) {   // 앞면 → 그 칸의 집
          const u = clamp(Math.round(lx / UW + (PER - 1) / 2), 0, PER - 1), f = clamp(Math.floor((ly - PL) / FH), 0, F[d] - 1);
          i = d * PER_DONG + f * PER + u;
        }
        best = { d, i, dist, point: hit.clone() };
      }
      return best;
    },
    totalUnits
  };
}
