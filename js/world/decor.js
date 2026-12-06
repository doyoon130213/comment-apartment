/* 🎀 댓글로 약속한 꾸미기 (config.js decor) — 릴스와 게임이 같이 써요
   ribbon = 창문 리본 (건물 밖에서도 보여요 + 방 창문에도) · plush = 인형 가득 · kitsch = 알록달록 키치 방
   bag = 창문에 손가방 장식 (건물 밖에서도 보여요 + 방에 가방 더미) — 로고·무늬 없이 색과 모양만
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

// 손가방 하나: 몸통 + 덮개 + 금색 잠금 + 손잡이 (앞면 = +z, 바닥 가운데 = 0). kind: tote · mini · clutch
export function handbag(K, col, kind = 'tote', s = 1){
  const S = K.sub(0, 0, 0, 0, 0, 0, s), flap = col === C.dark ? C.plum : C.dark;
  if (kind === 'mini') {
    S.s(col, .1, 0, .085, 0, 1.25, .9, .55);
    S.t(C.gold, .065, .008, 0, .15, 0, 0, 0, 0, Math.PI);
    S.b(C.gold, .035, .025, .012, 0, .1, .055);
  } else if (kind === 'clutch') {
    S.b(col, .26, .13, .05, 0, .065, 0); S.b(col, .262, .06, .052, 0, .105, .001, -.12);
    S.b(C.gold, .045, .03, .012, 0, .085, .03);
  } else {
    S.b(col, .26, .2, .11, 0, .1, 0); S.b(col, .262, .07, .112, 0, .17, .001);
    S.b(flap, .262, .01, .114, 0, .135, .001);
    S.t(col, .075, .013, 0, .2, 0, 0, 0, 0, Math.PI);
    S.b(C.gold, .05, .032, .012, 0, .13, .06);
  }
  return S;
}

// 건물 창문 꾸미기: 리본은 창문 위, 손가방은 창문 옆에 (동 묶음에 붙여서 동을 숨기면 같이 숨어요)
// 반환: [{ g, d, f }] — 동이 올라오는 장면에서 그 층이 생기기 전엔 숨겨요
export function addRibbons(dongs, G, residents){
  const out = [];
  residents.forEach(r => {
    const rb = hasDecor(r, 'ribbon'), bg = hasDecor(r, 'bag');
    if (!rb && !bg) return;
    const D = dongs[G.dongOf(r.i)]; if (!D) return;
    const p = G.winLocal(r.i % G.PER_DONG), f = G.floorOf(r.i);
    if (rb) out.push({ g: bow(kit(D.g).sub(p.x, p.y + .2, p.z + .09), 1.25).g, d: D.d, f });
    if (bg) {
      const S = kit(D.g).sub(p.x, p.y - .195, p.z + .1);   // 창턱 위에 나란히
      handbag(S.sub(-.3, 0, 0, 0, 0, .12), C.coral, 'tote', 1.05); handbag(S.sub(.3, 0, 0, 0, 0, -.1), C.gold, 'mini', 1.1);
      out.push({ g: S.g, d: D.d, f });
    }
  });
  return out;
}

// config.decor → 주민마다 r.decor = ['ribbon', ...] (아이디는 소문자·@ 없이)
export function attachDecor(residents, CFG, core){
  const src = (CFG && CFG.decor) || {}, norm = core ? core.idNorm : s => String(s).toLowerCase().replace(/^@+/, '').trim();
  const map = new Map(Object.entries(src).map(([k, v]) => [norm(k), [].concat(v || []).map(x => String(x).trim().toLowerCase()).filter(Boolean)]));
  residents.forEach(r => { const d = map.get(r.key); if (d && d.length) r.decor = d; });
  return residents;
}
