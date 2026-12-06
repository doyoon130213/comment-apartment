/* 🐾 계정 캐릭터 — 기본 도형으로 만든 동물 8종 (고양이·강아지·토끼·곰·여우·펭귄·개구리·병아리) + 팔레트 색
   · 저작권 캐릭터 없이 동그라미·세모만으로 그려요 (js/account-rules.js ANIMALS · AVATAR_COLORS)
   · avatarSVG = 목록·카드·고르기 화면용 그림 · avatarParts = 단지 위에 떠 있는 3D 캐릭터 조각 (online.js 가 InstancedMesh 로 한꺼번에 그려요) */
import { C } from '../world/palette.js';
import { ANIMAL_IDS, AVATAR_COLORS, animalName } from '../account-rules.js';

export const okAnimal = a => (ANIMAL_IDS.includes(a) ? a : 'cat');
export const okColor = c => (AVATAR_COLORS.includes(c) ? c : 'orange');
const LIGHT = new Set(['cream', 'pale']);
// 배·주둥이 색 (몸이 밝으면 조금 어두운 크림)
export const bellyOf = c => (LIGHT.has(c) ? C.mold : C.cream);
const beakOf = c => (c === 'gold' || c === 'orange' || c === 'peach' ? C.orange : C.gold);

/* ---------- 2D 그림 (SVG 문자열) ---------- */
export function avatarSVG(animal, color, size = 44){
  const a = okAnimal(animal), c = okColor(color), col = C[c], bel = bellyOf(c), eye = C.navy, beak = beakOf(c);
  const s = [];
  const ell = (cx, cy, rx, ry, f, extra = '') => s.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${f}"${extra}/>`);
  const poly = (pts, f) => s.push(`<polygon points="${pts}" fill="${f}"/>`);
  // 귀 (머리 뒤)
  if (a === 'cat') { poly('17,22 19,6 30,15', col); poly('47,22 45,6 34,15', col); poly('20,18 21,10 27,15', C.coral); poly('44,18 43,10 37,15', C.coral); }
  if (a === 'fox') { poly('15,24 17,3 31,14', col); poly('49,24 47,3 33,14', col); poly('19,19 20,9 27,15', C.navy); poly('45,19 44,9 37,15', C.navy); }
  if (a === 'rabbit') { ell(25, 9, 4.6, 12, col); ell(39, 9, 4.6, 12, col); ell(25, 10, 2.2, 8, C.coral, ' opacity=".75"'); ell(39, 10, 2.2, 8, C.coral, ' opacity=".75"'); }
  if (a === 'bear') { ell(19, 15, 6.5, 6.5, col); ell(45, 15, 6.5, 6.5, col); ell(19, 15, 3.4, 3.4, bel); ell(45, 15, 3.4, 3.4, bel); }
  if (a === 'frog') { ell(23, 15, 8, 8, col); ell(41, 15, 8, 8, col); }
  if (a === 'chick') { poly('29,13 32,3 35,13', col); poly('33,13 38,5 38,14', col); }
  // 몸 · 배
  ell(32, 51, 17, 12.5, col);
  ell(32, 53, a === 'penguin' ? 11 : 9, a === 'penguin' ? 9.5 : 8, bel);
  // 머리
  ell(32, 30, 16.5, 15.5, col);
  if (a === 'dog') { ell(16.5, 31, 5, 10, C.brown, ' transform="rotate(14 16.5 31)"'); ell(47.5, 31, 5, 10, C.brown, ' transform="rotate(-14 47.5 31)"'); }
  if (a === 'penguin') ell(32, 33, 11.5, 10, bel);
  if (a === 'fox') poly('20,30 44,30 32,44', bel);
  // 눈
  const ey = a === 'frog' ? 15 : 29, ex = a === 'frog' ? 9 : 6;
  if (a === 'frog') { ell(32 - ex, ey, 4, 4, C.cream); ell(32 + ex, ey, 4, 4, C.cream); }
  ell(32 - ex, ey, 2.5, 2.8, eye); ell(32 + ex, ey, 2.5, 2.8, eye);
  ell(32 - ex + .9, ey - 1, .8, .8, '#ffffff'); ell(32 + ex + .9, ey - 1, .8, .8, '#ffffff');
  // 주둥이 · 부리 · 코
  if (a === 'cat' || a === 'dog' || a === 'bear') { ell(32, 36, 6.2, 4.6, bel); ell(32, 34.2, 2, 1.4, eye); }
  if (a === 'rabbit') { ell(32, 35.5, 1.8, 1.3, C.coral); }
  if (a === 'fox') ell(32, 39.5, 1.8, 1.4, eye);
  if (a === 'penguin' || a === 'chick') poly('28,34 36,34 32,39.5', beak);
  if (a === 'frog') s.push(`<path d="M24 36 Q32 42 40 36" stroke="${eye}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`);
  // 볼
  if (a !== 'frog') { ell(21, 36, 2.6, 1.8, C.coral, ' opacity=".55"'); ell(43, 36, 2.6, 1.8, C.coral, ' opacity=".55"'); }
  return `<svg class="ava" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="${animalName(a)}">${s.join('')}</svg>`;
}

/* ---------- 3D 조각 (단지 위 캐릭터) ----------
   한 캐릭터 = 공(sph) 몇 개 + 원뿔(cone) 몇 개. 높이 약 1 (online.js 가 화면에 맞게 키워요)
   [x, y, z, sx, sy, sz, 색, 기울기(z축, 라디안), 기울기(x축)]  — 앞 = +z */
export function avatarParts(animal, color){
  const a = okAnimal(animal), c = okColor(color), col = C[c], bel = bellyOf(c), eye = C.navy, beak = beakOf(c);
  const sph = [], cone = [];
  sph.push([0, .3, 0, .34, .3, .3, col]);              // 몸
  sph.push([0, .28, .13, .21, .2, .18, bel]);           // 배
  sph.push([0, .76, 0, .32, .3, .3, col]);              // 머리
  const ey = a === 'frog' ? .99 : .8, ex = a === 'frog' ? .14 : .11, ez = a === 'frog' ? .14 : .27;
  if (a === 'frog') { sph.push([-.14, .97, .02, .11, .11, .11, col]); sph.push([.14, .97, .02, .11, .11, .11, col]); }
  sph.push([-ex, ey, ez, .045, .05, .03, eye]); sph.push([ex, ey, ez, .045, .05, .03, eye]);
  if (a === 'cat' || a === 'dog' || a === 'bear') sph.push([0, .69, .25, .12, .085, .08, bel]);
  if (a === 'penguin') sph.push([0, .73, .18, .22, .19, .14, bel]);
  if (a === 'bear') { sph.push([-.21, 1.0, 0, .1, .1, .07, col]); sph.push([.21, 1.0, 0, .1, .1, .07, col]); }
  if (a === 'rabbit') { sph.push([-.1, 1.15, 0, .065, .22, .05, col, .12]); sph.push([.1, 1.15, 0, .065, .22, .05, col, -.12]); }
  if (a === 'dog') { sph.push([-.3, .74, 0, .07, .17, .1, C.brown, .35]); sph.push([.3, .74, 0, .07, .17, .1, C.brown, -.35]); }
  if (a === 'cat') { cone.push([-.17, 1.03, 0, .1, .19, .08, col, .3]); cone.push([.17, 1.03, 0, .1, .19, .08, col, -.3]); }
  if (a === 'fox') { cone.push([-.18, 1.05, 0, .12, .26, .08, col, .32]); cone.push([.18, 1.05, 0, .12, .26, .08, col, -.32]); cone.push([0, .68, .3, .09, .2, .07, bel, 0, Math.PI / 2]); }
  if (a === 'penguin' || a === 'chick') cone.push([0, .7, .32, .06, .14, .05, beak, 0, Math.PI / 2]);
  if (a === 'chick') { cone.push([-.03, 1.1, 0, .04, .13, .04, col, .25]); cone.push([.05, 1.09, 0, .035, .1, .035, col, -.35]); }
  return { sph, cone };
}
