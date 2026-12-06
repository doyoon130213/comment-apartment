/* 📐 단지 규칙 — 호수, 동·층 수, 동 자리, 땅 크기. reel.html과 game.html이 같은 규칙을 써요.
   한 동 = 최대 FMAX층 × 한 층 PER세대 (config.reel). 줄 순서(입주 순서)대로 1동 101호, 102호 … 채워요.
   처음엔 1동 하나가 주민 수에 맞게 낮게 시작하고, 주민이 늘면 층이 올라가고, 꽉 차면 다음 동이 지어져요. */
import * as THREE from 'three';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// 크기 (1 = 약 1m): 한 집 폭 · 한 층 높이 · 로비 높이 · 건물 깊이
export const UW = 1.05, FH = .6, PL = .35, BD = 2.0;
export const SPACING = 4.6;     // 동 사이 (대각선)
export const EMPTY_FLOORS = 4;  // 주민이 0명일 때 1동 층수 (오픈 편과 같아요)

export function makeGrid(cfg){
  const RC = Object.assign({ floors: 20, perFloor: 5 }, (cfg && cfg.reel) || {});
  const FMAX = clamp(RC.floors | 0 || 20, 5, 30), PER = clamp(RC.perFloor | 0 || 5, 3, 8), PER_DONG = FMAX * PER;
  const BW = PER * UW + .5;
  const G = { FMAX, PER, PER_DONG, BW };

  G.dongOf = i => Math.floor(i / PER_DONG);
  G.floorOf = i => Math.floor(i % PER_DONG / PER);
  G.unitName = i => (G.dongOf(i) + 1) + '동 ' + (G.floorOf(i) + 1) + String(i % PER + 1).padStart(2, '0') + '호';
  // 층수 = 창문 절반 이상이 불 켜져 있는 가장 높은 층 (빈 집은 늘 하나 이상 남겨요)
  G.Fneed = m => m <= 0 ? 0 : Math.min(FMAX, Math.max(Math.floor(m / PER) + 1, Math.floor(2 * m / PER)));
  // 동 개수: 마지막 동이 꽉 차면 다음 입주 자리를 보여 주려고 한 동 더
  G.dongCount = N => Math.max(1, (N ? G.dongOf(N - 1) + 1 : 1) + (N > 0 && N % PER_DONG === 0 ? 1 : 0));
  // 주민이 다 들어온 단지의 동별 층수 (다음 입주 자리까지 보이게)
  G.finalFloors = N => {
    const ND = G.dongCount(N), F = Array(ND).fill(0);
    for (let d = 0; d < ND; d++) F[d] = G.Fneed(clamp(N - d * PER_DONG, 0, PER_DONG));
    F[ND - 1] = Math.max(F[ND - 1], G.floorOf(N) + 1);
    if (!N) F[0] = EMPTY_FLOORS;
    return F;
  };

  // 동 자리: 한 줄에 3동씩 대각선으로, 다음 줄은 앞(카메라 쪽)으로 반 칸 엇갈려 → 제일 새 동이 늘 앞에 보여요
  G.dongPos = d => {
    const row = Math.floor(d / 3), col = d % 3 - 1 + (row % 2 ? .5 : 0);
    return new THREE.Vector3(col * SPACING + row * 5.2, 0, -col * SPACING + row * 5.2);
  };
  // 땅(정사각형): 지어진 동들을 감싸는 크기 — 1동뿐이면 작게, 동이 늘면 넓어져요
  G.layoutFor = nd => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let d = 0; d < nd; d++) {
      const p = G.dongPos(d);
      x0 = Math.min(x0, p.x - BW / 2 - 1.5); x1 = Math.max(x1, p.x + BW / 2 + 1.9);
      z0 = Math.min(z0, p.z - BD / 2 - 1.4); z1 = Math.max(z1, p.z + BD / 2 + 3.8);
    }
    const S = Math.max(x1 - x0, z1 - z0);
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, S };
  };
  // 목표 시설 자리: 0 = 섬 앞쪽 모서리 (가장 최근에 생긴 시설), 1 = 그 왼쪽 옆 (그 전 시설) — 릴스와 게임이 같은 자리
  G.PLOTS = 2;
  // 쓰는 자리 수 = 생긴 시설 수 (1~2). 빈 터 흙바닥·나무 자리가 릴스와 게임에서 같아요
  G.plotsUsed = (milestones, N) => clamp((milestones || []).filter(m => m && +m.at > 0 && N >= +m.at).length, 1, G.PLOTS);
  G.plotPos = (L, k = 0) => new THREE.Vector3(L.x + L.S / 2 - 1.55 - k * 2.9, 0, L.z + L.S / 2 - 1.55);
  // 창문 자리 (동 안 k번째 / 단지 전체 i번째 집)
  G.winLocal = k => new THREE.Vector3((k % PER - (PER - 1) / 2) * UW, PL + (Math.floor(k / PER) + .5) * FH + .03, BD / 2);
  G.winWorld = i => G.winLocal(i % PER_DONG).add(G.dongPos(G.dongOf(i)));
  return G;
}
