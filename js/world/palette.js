/* 🎨 랜선아파트 팔레트 — CLAUDE.md 2단계 그림체 색만 써요.
   reel.html(릴스)과 game.html(게임)이 같이 써요 → 두 화면의 단지·방 색이 늘 같아요. */
import * as THREE from 'three';

export const C = {
  cream: '#f1e7d8', mold: '#e0d2bf', gray: '#a69d97', green: '#5b8f74', brown: '#6e4f43', lilac: '#9a97ad',
  dg: '#2f7a57', lg: '#3f8f63', dark: '#2b2d55', navy: '#141a40', indigo: '#2c2b66', plum: '#6b4580',
  coral: '#e07f63', peach: '#f4ae6e', orange: '#ff7a45', gold: '#ffc061', pale: '#ffe3a6', blue: '#a9c4ff',
  warm: '#ffcf7a', warm2: '#ffd98f'
};

// 해 질 녘 하늘 (위 → 아래)
export const SKY = [[0, '#141a40'], [.3, '#2c2b66'], [.56, '#6b4580'], [.8, '#e07f63'], [1, '#f4ae6e']];

// 창문: 불 켜진 창 4가지 · 가끔 TV빛 · 빈 창
export const LIT = ['#ffcf7a', '#ffd98f', '#ffc061', '#ffe3a6'].map(c => new THREE.Color(c));
export const TV = new THREE.Color('#a9c4ff'), DARK = new THREE.Color('#2b2d55');

// 1.0(=ff)인 채널만 키워요 → 화면 색은 팔레트 그대로, 블룸 문턱만 넘어요
export function boost(col, k = 2.6){ ['r', 'g', 'b'].forEach(ch => { if (col[ch] > 0.97) col[ch] *= k; }); return col; }

// 집마다 불빛 색 (아이디로 정해요, 열 집에 한 집쯤 TV빛)
export function litColorOf(r, core){ const h = core ? core.hash('win|' + r.key) : r.i * 7; return h % 10 === 0 ? TV : LIT[h % 4]; }
// 화면에 칠할 값 (블룸이 걸리게 밝게) → out에 담아요
export function litValue(col, out, level = 1){ out.copy(col); boost(out, col === TV ? 4 : 2.4); return out.multiplyScalar(level); }
