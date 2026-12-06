/* 🌳 땅 — 정사각형 잔디 + 흙 단면 + 아래로 뾰족한 흙덩이, 그리고 길·가로등·나무·빈 터.
   땅 크기는 지어진 동 수에 맞춰요 (G.layoutFor). */
import * as THREE from 'three';
import { C } from './palette.js';
import { kit, mat, mergeStatic } from './kit.js';
import { BD } from './layout.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// 땅 덩어리 (크기 1짜리 → position·scale로 땅 크기에 맞춰요)
export function buildGround(parent){
  const ground = new THREE.Group(); parent.add(ground);
  const K = kit(ground);
  K.b(C.green, 1, .3, 1, 0, -.15, 0);
  K.b(C.brown, 1, 1.6, 1, 0, -1.1, 0);
  K.b(C.brown, .9, .7, .9, 0, -2.2, 0);
  K.k(C.brown, .6, 6, 0, -5.5, 0, Math.PI, Math.PI / 4, 0, 4);
  return ground;
}
// 땅 크기·자리 맞추기
export function placeGround(ground, L){
  ground.position.set(L.x, 0, L.z); ground.scale.set(L.S, clamp(.45 + L.S / 36, .7, 1), L.S);
}

// 길·나무·가로등·빈 터 (땅 크기에 맞춰 다시 그려요). ND = 이번에 지어질 동 수 (나무가 그 자리를 비워 둬요)
// opts.plot = false → 빈 터 흙바닥만 안 그려요 (게임은 그 자리에 경비실을 지어요 · 나무 자리는 릴스와 똑같아요)
// opts.plots = 목표 시설 자리 수 (G.plotsUsed: 생긴 시설이 둘 이상이면 2)
export function makeDeco(parent, G, ND, core, opts = {}){
  const { BW } = G;
  const deco = new THREE.Group(); parent.add(deco);
  const D = { group: deco, builtFor: -1, trees: [], lamps: [], walks: [] };
  D.build = nd => {
    deco.clear();
    const L = G.layoutFor(nd), hs = L.S / 2, K = kit(deco), plot = G.plotPos(L), plots = Array.from({ length: clamp(opts.plots || 1, 1, G.PLOTS || 1) }, (_, k) => G.plotPos(L, k));
    const walks = [], lamps = [];   // walks: 나무가 못 들어가는 곳 [x0, x1, z0, z1]
    for (let d = 0; d < nd; d++) {
      const p = G.dongPos(d), zW = p.z + BD / 2 + .8, xS = p.x + BW / 2 + .75;
      K.b(C.lilac, BW + 1.6, .03, .9, p.x + .1, .015, zW);   // 앞 보도
      walks.push([p.x - BW / 2 - .8, p.x + BW / 2 + 1.0, zW - .45, zW + .45]);
      let zBack = p.z - .9;   // 옆 출입구 길 (같은 줄 다음 동 보도까지 이어요)
      if (d % 3 < 2 && d + 1 < nd) zBack = G.dongPos(d + 1).z + BD / 2 + .8;
      K.b(C.lilac, .8, .03, zW - zBack, xS, .016, (zW + zBack) / 2);
      walks.push([xS - .4, xS + .4, zBack, zW]);
      // 가로등 (보도 앞)
      [-BW / 2 + .2, BW / 2 - .6].forEach(dx => { K.c(C.dark, .04, 1.1, p.x + dx, .55, zW + .62); K.s('*' + C.gold, .11, p.x + dx, 1.15, zW + .62); walks.push([p.x + dx - .3, p.x + dx + .3, zW + .3, zW + .9]); lamps.push(new THREE.Vector3(p.x + dx, 1.15, zW + .62)); });
    }
    if (opts.plot !== false) plots.forEach(q => K.b(C.brown, 2.2, .05, 2.2, q.x, .025, q.z));   // 빈 터 (목표 시설 자리)
    const sr = core ? core.rng(1234 + nd) : Math.random;
    const blocked = (x, z) => {
      for (let d = 0; d < ND; d++) { const p = G.dongPos(d); if (Math.abs(x - p.x) < BW / 2 + .75 && Math.abs(z - p.z) < BD / 2 + .7) return true; }
      if (plots.some(q => Math.abs(x - q.x) < 1.6 && Math.abs(z - q.z) < 1.6)) return true;
      return walks.some(([a, b, c, e]) => x > a - .35 && x < b + .35 && z > c - .35 && z < e + .35);
    };
    const trees = [];
    for (let tries = 0; tries < 1500 && trees.length < Math.round(L.S * L.S * .11); tries++) {
      const x = L.x + (sr() * 2 - 1) * (hs - .6), z = L.z + (sr() * 2 - 1) * (hs - .6);
      if (blocked(x, z) || trees.some(t => Math.hypot(t.x - x, t.z - z) < 1.05)) continue;
      trees.push({ x, z, s: .7 + sr() * .55, k: sr() < .5 });
    }
    const cone = new THREE.InstancedMesh(new THREE.ConeGeometry(.55, 1.5, 6), mat(C.dg), Math.max(1, trees.length));
    const ball = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.62, 0), mat(C.lg), Math.max(1, trees.length));
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .12, .5, 6), mat(C.brown), Math.max(1, trees.length));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler();
    let nc = 0, nb = 0;
    trees.forEach((t, i) => {
      trunk.setMatrixAt(i, m4.compose(v.set(t.x, .25 * t.s, t.z), q.identity(), s.setScalar(t.s)));
      if (t.k) cone.setMatrixAt(nc++, m4.compose(v.set(t.x, 1.25 * t.s, t.z), q.identity(), s.setScalar(t.s)));
      else ball.setMatrixAt(nb++, m4.compose(v.set(t.x, t.s, t.z), q.setFromEuler(e.set(0, t.x, 0)), s.set(t.s, t.s * 1.1, t.s)));
    });
    cone.count = nc; ball.count = nb; trunk.count = trees.length;
    deco.add(cone, ball, trunk);
    mergeStatic(deco);
    D.builtFor = nd; D.trees = trees; D.lamps = lamps; D.walks = walks; D.layout = L; D.plot = plot; D.plots = plots;
  };
  return D;
}
