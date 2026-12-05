/* 🎀 댓글로 약속한 꾸미기 (config.js decor) — 릴스와 게임이 같이 써요
   ribbon = 창문 리본 (건물 밖에서도 보여요 + 방 창문에도) · plush = 인형 가득 · kitsch = 알록달록 키치 방
   방 안 꾸미기는 js/reel-props.js 의 buildRoom 이 r.decor 를 보고 해요 */
import { C } from './palette.js';
import { kit } from './kit.js';

export const hasDecor = (r, k) => !!(r && Array.isArray(r.decor) && r.decor.includes(k));

// 리본 하나: 고리 둘 + 매듭 + 늘어진 꼬리 둘 (앞면 = +z, 매듭 가운데 = 0)
export function bow(K, s = 1, col = C.coral){
  const S = K.sub(0, 0, 0, 0, 0, 0, s);
  S.s(col, .13, -.12, .015, 0, 1, .62, .42, 0, 0, .32, 1);
  S.s(col, .13, .12, .015, 0, 1, .62, .42, 0, 0, -.32, 1);
  S.s(col === C.orange ? C.coral : C.orange, .05, 0, 0, .025, 1, 1, .8, 0, 0, 0, 1);
  S.b(col, .055, .21, .02, -.055, -.115, .012, 0, 0, -.38);
  S.b(col, .055, .21, .02, .055, -.115, .012, 0, 0, .38);
  return S;
}

// 건물 창문 리본: 그 집 창문 위에 (동 묶음에 붙여서 동을 숨기면 같이 숨어요)
export function addRibbons(dongs, G, residents){
  let n = 0;
  residents.forEach(r => {
    if (!hasDecor(r, 'ribbon')) return;
    const D = dongs[G.dongOf(r.i)]; if (!D) return;
    const p = G.winLocal(r.i % G.PER_DONG);
    bow(kit(D.g).sub(p.x, p.y + .2, p.z + .09), 1.25);
    n++;
  });
  return n;
}

// config.decor → 주민마다 r.decor = ['ribbon', ...] (아이디는 소문자·@ 없이)
export function attachDecor(residents, CFG, core){
  const src = (CFG && CFG.decor) || {}, norm = core ? core.idNorm : s => String(s).toLowerCase().replace(/^@+/, '').trim();
  const map = new Map(Object.entries(src).map(([k, v]) => [norm(k), [].concat(v || []).map(x => String(x).trim().toLowerCase()).filter(Boolean)]));
  residents.forEach(r => { const d = map.get(r.key); if (d && d.length) r.decor = d; });
  return residents;
}
