/* ☁️ 게임 기록 모양 · 합치기 규칙 — 브라우저(js/game/save.js)와 서버(supabase/schema.sql 의 save_clean · save_merge)가 똑같이 해요
   · 저장하는 것: 미니게임 최고 점수 · 단지 미션 클리어 · 오늘의 간식 뽑기 (개인정보 없음)
   · 합치기: 최고 점수는 큰 쪽 · 클리어는 먼저 깬 때 · 간식은 더 최근 날짜 (같은 날이면 서버 쪽 = 다른 폰에서 이미 뽑았으면 그대로)
   · 모르는 칸은 버리고 숫자는 범위 안으로 → 서버에 이상한 값이 쌓이지 않아요
   이 규칙을 바꾸면 schema.sql 의 save_clean · save_merge 도 같이 바꾸고 npm test (test-save · test-db 가 둘이 같은지 봐요) */

export const SAVE_GAMES = ['parcel', 'recycle', 'cats'];
export const SAVE_MAX = { best: 100000, clearAt: 4102444800000, snack: 99 };   // 점수 · 클리어 시각(2100년) · 간식 번호
const DAY_RE = /^[0-9]{4}-(0?[1-9]|1[0-2])-(0?[1-9]|[12][0-9]|3[01])$/;

const num = x => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});

// 아무 값이나 → 정해진 모양 { v, best, clear, snack }
export function cleanSave(j){
  const src = obj(j), b = obj(src.best), c = obj(src.clear), out = { v: 1, best: {}, clear: {}, snack: null };
  for (const g of SAVE_GAMES) {
    const s = num(b[g]);
    if (s !== null && Math.floor(s) > 0) out.best[g] = Math.min(Math.floor(s), SAVE_MAX.best);
    const t = num(c[g]);
    if (t !== null && Math.floor(t) > 0 && Math.floor(t) <= SAVE_MAX.clearAt) out.clear[g] = Math.floor(t);
  }
  const sn = obj(src.snack);
  if (typeof sn.d === 'string' && DAY_RE.test(sn.d) && Number.isInteger(sn.i) && sn.i >= 0 && sn.i <= SAVE_MAX.snack) out.snack = { d: sn.d, i: sn.i };
  return out;
}

const dayKey = d => { const [y, m, dd] = d.split('-').map(Number); return y * 10000 + m * 100 + dd; };

// a(서버) + b(이 기기) → 합친 기록
export function mergeSave(a, b){
  const A = cleanSave(a), B = cleanSave(b), out = { v: 1, best: {}, clear: {}, snack: null };
  for (const g of SAVE_GAMES) {
    const s = Math.max(A.best[g] || 0, B.best[g] || 0);
    if (s > 0) out.best[g] = s;
    const ts = [A.clear[g], B.clear[g]].filter(Boolean);
    if (ts.length) out.clear[g] = Math.min(...ts);
  }
  out.snack = !A.snack ? B.snack : !B.snack ? A.snack : dayKey(B.snack.d) > dayKey(A.snack.d) ? B.snack : A.snack;
  if (out.snack) out.snack = { d: out.snack.d, i: out.snack.i };
  return out;
}

// 키 순서와 상관없이 같은 기록인지
export const saveKey = j => {
  const s = cleanSave(j), o = x => Object.keys(x).sort().map(k => k + ':' + x[k]).join(',');
  return 'b{' + o(s.best) + '}c{' + o(s.clear) + '}s{' + (s.snack ? s.snack.d + '#' + s.snack.i : '') + '}';
};
export const sameSave = (a, b) => saveKey(a) === saveKey(b);
export const emptySave = j => saveKey(j) === saveKey({});

/* 이 기기 기록(localStorage 의 lanseon.*) ↔ 기록 모양 */
export const SAVE_KEYS = k => k === 'stage.clear' || k === 'snack' || /^best\./.test(k);
export function readSave(store){
  const best = {};
  SAVE_GAMES.forEach(g => { best[g] = +store.get('best.' + g, 0) || 0; });
  return cleanSave({ best, clear: store.get('stage.clear', {}), snack: store.get('snack', null) });
}
export function writeSave(store, j){
  const s = cleanSave(j);
  SAVE_GAMES.forEach(g => store.set('best.' + g, s.best[g] || 0));
  store.set('stage.clear', { ...s.clear });
  store.set('snack', s.snack);
}
