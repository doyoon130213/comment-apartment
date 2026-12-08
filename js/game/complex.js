/* 🏙️ 게임 단지 — 릴스(reel.html)가 끝났을 때와 같은 모습으로 지어요 (js/world 공통 코드).
   주민 수 → 동 개수·층수(G.finalFloors) · 입주한 집 = 불 켜진 창 · 빈 집 = 어두운 창 · 다음 입주 자리 = 금색 테두리
   opts.belt = 앞·오른쪽에 붙이는 '앞마당' 띠 폭(m). 릴스 섬(동·나무)은 그대로 두고, 그 띠에 관리사무소·목표 시설 같은 장소를 지어요 */
import * as THREE from 'three';
import { C, DARK, boost, litColorOf, litValue, makeDongShared, buildDong, setFloors, buildGround, placeGround, makeDeco,
  makeClouds, placeClouds, addRibbons, frontDong, FH, PL, BD, UW } from '../world/index.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const SPARK = boost(new THREE.Color(C.pale), 2.4), GOLD = boost(new THREE.Color(C.gold), 2.4), BAD = boost(new THREE.Color(C.orange), 2.4);

export function buildComplex(scene, G, residents, core, opts = {}){
  const N = residents.length, ND = G.dongCount(N), F = G.finalFloors(N);
  const { PER, PER_DONG, BW } = G;
  const SH = makeDongShared();
  const dongs = [];
  const frontD = frontDong(G, ND);   // 옥상 바베큐장 = 카메라 쪽에 가장 가까운 동 (릴스와 같아요)
  for (let d = 0; d < ND; d++) { const D = buildDong(scene, d, G, SH, F[d], F[d], { bbq: d === frontD }); setFloors(D, F[d], G); dongs.push(D); }
  addRibbons(dongs, G, residents);   // 댓글로 약속한 창문 리본 (config.decor) — 릴스와 같아요
  const B = Math.max(0, +opts.belt || 0);
  const Lr = G.layoutFor(ND);   // 릴스 섬
  const L = B ? { x: Lr.x + B / 2, z: Lr.z + B / 2, S: Lr.S + B } : Lr;   // 게임 땅 = 릴스 섬 + 앞·오른쪽 띠
  const ground = buildGround(scene); placeGround(ground, L);
  const deco = makeDeco(scene, G, ND, core, { plot: !B, plots: opts.plots }); deco.build(ND);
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
  const flashes = new Map();   // i → { t0, kind: 'lit'(밝게) · 'gold'(금색) · 'bad'(주황, 틀렸을 때) }
  function paintOne(i, now){
    const D = dongs[G.dongOf(i)]; if (!D) return;
    const k = i % PER_DONG, f = flashes.get(i);
    let e = 0;
    if (f) { e = Math.exp(-Math.max(0, now - f.t0) * 2.2) * (1 + .35 * Math.sin((now - f.t0) * 9)); if (now - f.t0 > 2.6) { flashes.delete(i); e = 0; } }
    const kind = f ? f.kind : 'lit', a = clamp(e, 0, 1);
    if (i < N) {
      litValue(litCol[i], tmp, 1 + (kind === 'lit' ? 1.5 * Math.max(0, e) : 0));
      if (kind !== 'lit' && a > .004) tmp.lerp(tmp2.copy(kind === 'bad' ? BAD : GOLD), a);
    } else if (a > .004) tmp.lerpColors(DARK, tmp2.copy(kind === 'bad' ? BAD : kind === 'gold' ? GOLD : SPARK), a);
    else tmp.copy(DARK);
    D.wins.setColorAt(k, tmp);
    D.wins.instanceColor.needsUpdate = true;
  }
  for (let i = 0; i < N; i++) paintOne(i, 0);

  return {
    N, ND, F, L, Lr, belt: B, showPlot: !B, G, dongs, ground, deco, winTotal, nextIdx,
    // 창문 반짝 (고른 집 · 빈집 · 틀린 집)
    flash(i, kind = 'lit', now = performance.now() / 1000){ if (i < 0 || i >= totalUnits) return; flashes.set(i, { t0: now, kind }); paintOne(i, now); },
    // 매 장면: 반짝임 · 다음 입주 자리 · 구름. 움직이는 게 남아 있으면 true
    update(now, az){
      flashes.forEach((f, i) => paintOne(i, now));
      if (emptyMark.visible) { const ph = now * 3; emptyMark.scale.setScalar(1 + .06 * Math.sin(ph)); emptyMat.color.copy(GOLD).multiplyScalar(.75 + .25 * Math.sin(ph)); }
      const tc = 12 * Math.sin(now / 30), phi = Math.PI / 2 - az;   // 구름은 천천히 오갔다 돌아와요 (멀리 떠나지 않게)
      placeClouds(cloudsA, L, tc, phi); placeClouds(cloudsB, L, tc + 7, phi + Math.PI);
      return flashes.size > 0;
    },
    // 동 보이기·숨기기 (택배 배달: 앞을 가리는 동을 잠깐 숨겨요) · 다음 입주 자리 테두리 보이기
    setDongVisible(d, v){ if (dongs[d]) dongs[d].g.visible = v; },
    setMarkVisible(v){ emptyMark.visible = !!v && nextIdx >= 0; },
    // 지어진 층의 집 번호 전부 (불 켜진 집 + 빈집)
    units(){ const out = []; for (let d = 0; d < ND; d++) for (let f = 0; f < F[d]; f++) for (let u = 0; u < PER; u++) out.push(d * PER_DONG + f * PER + u); return out; },
    // 동 상자 (눌렀는지 확인용)
    dongBox(d){
      const p = G.dongPos(d), top = PL + F[d] * FH + .3;
      return new THREE.Box3(new THREE.Vector3(p.x - BW / 2 - .08, 0, p.z - BD / 2 - .08), new THREE.Vector3(p.x + BW / 2 + .08, top, p.z + BD / 2 + .1));
    },
    // 화면에서 누른 곳 → { d, i(창문, 없으면 -1), point } (숨긴 동은 빼요)
    pick(ray){
      let best = null;
      const v = new THREE.Vector3();
      for (let d = 0; d < ND; d++) {
        if (!dongs[d].g.visible) continue;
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
