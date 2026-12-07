/* 🛍️ 집 꾸미기 v2 — 집 5단계 · 꾸미기 아이템 · 벽지·바닥·러그·창밖 · 방 JSON v2 검사
   (게임 꾸미기·상점 · 서버 검사(supabase/003_coins.sql room_ok2 · 값·가격) 가 같이 써요)
   · 목록·가격을 고친 뒤에는:  npm run sql  → supabase/003_coins.sql 다시 붙여넣기 (서버도 같은 목록·가격으로 검사해요)
   · 저작권 캐릭터·로고는 넣지 않아요 (피규어·인형·포스터는 이름 없는 동그란 모양·무늬로만)
   · 예전 소품(js/room-style.js PROPS)·기본 가구·예전 벽지·바닥·러그는 그대로 공짜 · 새 세트만 코인으로 사요 (작은 것 10~30 · 큰 것 200~500)

   방 JSON v2 (rooms 테이블 data, 아이디마다 하나 · v1 은 js/room-style.js)
   { v: 2, lv: 1~5,
     paper, wall, floor, floorc,        거실(+다락) 벽지 무늬·벽 색·바닥 무늬·바닥 색
     paper2, wall2, floor2, floorc2,    침실 (4단계부터 보여요 · 늘 들어 있어요)
     rug, rugc, bed, curtain, fairy, fairyc, lamp, win, winc,   v1 과 같아요 (러그는 거실 · 이불·커튼 색 · 꼬마전구 · 스탠드 빛 · 창문 장식)
     view,                              창밖 (sunset 노을 · night · snow · blossom · aurora)
     items: [{ k, s, x, z, r, c }] }    k 아이템 · s 공간(main 거실 · loft 다락 · bed 침실 · bal 베란다) · x·z 자리(m) · r 0~7(45도씩) · c 색('' = 기본) */
import { PROPS as V1_PROPS, PROP_GROUPS, COLORS, WINS, PAPERS as V1_PAPERS, FLOORS as V1_FLOORS, RUGS as V1_RUGS, COLOR_NAMES, checkRoom } from './room-style.js';

export const ROOM2_V = 2;

/* ---------- 🏠 집 5단계 (가격 = 그 단계로 넓히는 값 · max = 꾸미기 아이템 수 · 기본 가구는 따로) ---------- */
export const HOUSE = [
  { lv: 1, emoji: '🏠', name: '원룸', price: 0, max: 8, say: '처음 집 (4m × 4m)' },
  { lv: 2, emoji: '🏡', name: '넓은 원룸', price: 150, max: 14, say: '거실이 1.5배 · 창문 2개' },
  { lv: 3, emoji: '🪜', name: '복층', price: 400, max: 22, say: '사다리로 올라가는 다락' },
  { lv: 4, emoji: '🚪', name: '투룸', price: 800, max: 32, say: '문 달린 침실 하나 더' },
  { lv: 5, emoji: '🌿', name: '베란다 정원', price: 1200, max: 38, say: '난간 있는 베란다 정원' }
];
export const MAX_LV = HOUSE.length;
export const houseOf = lv => HOUSE[Math.max(1, Math.min(MAX_LV, lv | 0)) - 1];

/* ---------- 공간 (집 안 자리 · m 단위 · 뒷벽 z=-2 · 왼벽 x=-2) ---------- */
export const SPACES = [
  { id: 'main', emoji: '🛋️', name: '거실', lv: 1 },
  { id: 'loft', emoji: '🪜', name: '다락', lv: 3 },
  { id: 'bed', emoji: '🚪', name: '침실', lv: 4 },
  { id: 'bal', emoji: '🌿', name: '베란다', lv: 5 }
];
export const SPACE_IDS = SPACES.map(s => s.id);
// 아이템 자리 범위 [x0, x1, z0, z1] (이 단계에 없는 공간이면 null)
export function spaceBox(s, lv){
  if (s === 'main') return lv >= 2 ? [-1.8, 3.8, -1.8, 1.8] : [-1.8, 1.8, -1.8, 1.8];
  if (s === 'loft') return lv >= 3 ? [-1.8, 3.8, -1.8, -.25] : null;
  if (s === 'bed') return lv >= 4 ? [-1.8, 3.8, 2.2, 4.8] : null;
  if (s === 'bal') return lv >= 5 ? [4.25, 5.35, -1.8, 1.8] : null;
  return null;
}
export const spacesAt = lv => SPACES.filter(s => lv >= s.lv);

/* ---------- 꾸미기 아이템 ----------
   place: floor 바닥 · wall 벽(가까운 벽에 붙어요) · top 책상·탁자·침대 위(없으면 작은 받침대) · hang 천장에 매달기
   글자: t 색 고르기 · a 움직여요 · g 빛나요 · n 벽에 붙여 세워요 · s 위에 작은 것을 올려요(top 높이) · p 지나갈 수 있어요(부딪히지 않아요) */
const SETS0 = [
  ['base', '🛋️ 기본 가구'], ['xmas', '🎄 겨울·크리스마스'], ['lovely', '🎀 러블리·키치'], ['cafe', '☕ 카페·감성'], ['gamer', '🎮 게이머·덕질'], ['garden', '🌿 식물·정원']
];
export const ITEM_SETS = SETS0.map(([id, name]) => ({ id, name }));
const I = (id, emoji, name, set, price, place, [w, d, h], fl = '', top = 0) =>
  ({ id, emoji, name, set, price, place, w, d, h, top, tint: fl.includes('t'), anim: fl.includes('a'), glow: fl.includes('g'), snap: fl.includes('n'), surf: fl.includes('s'), solid: !fl.includes('p') && place === 'floor' });
export const ITEMS = [
  // 🛋️ 기본 가구 (공짜 · 하나씩 3개까지 · 아이템 수에 안 세요)
  I('bed', '🛏️', '침대', 'base', 0, 'floor', [1.3, 2.05, .62], 'ts', .52),
  I('desk', '🪑', '책상·의자', 'base', 0, 'floor', [1.4, .66, .79], 's', .79),
  I('lamp', '💡', '스탠드', 'base', 0, 'floor', [.36, .36, 1.6], 'g'),
  I('shelf', '📗', '벽 선반', 'base', 0, 'wall', [.9, .24, .4]),
  I('frame', '🖼️', '액자', 'base', 0, 'wall', [.7, .06, .7], 't'),
  I('sofa', '🛋️', '소파', 'base', 0, 'floor', [1.5, .75, .8], 'ts', .46),
  I('table', '🍵', '낮은 탁자', 'base', 0, 'floor', [.9, .6, .4], 's', .4),
  // 🎄 겨울·크리스마스
  I('xtree', '🎄', '크리스마스 트리', 'xmas', 120, 'floor', [.85, .85, 1.75], 'ag'),
  I('gifts', '🎁', '선물 상자', 'xmas', 30, 'floor', [.6, .5, .45], 't'),
  I('fireplace', '🔥', '벽난로', 'xmas', 300, 'floor', [1.3, .5, 1.15], 'agns', 1.15),
  I('snowman', '⛄', '눈사람 인형', 'xmas', 60, 'floor', [.5, .5, 1.0], 't'),
  I('stockings', '🧦', '양말 장식', 'xmas', 20, 'wall', [.75, .08, .5], 't'),
  I('snowglobe', '🔮', '스노볼', 'xmas', 40, 'top', [.2, .2, .26], 'a'),
  I('xwreath', '🌲', '리스', 'xmas', 30, 'wall', [.56, .1, .56], 't'),
  I('sled', '🛷', '썰매', 'xmas', 80, 'floor', [.5, 1.1, .42], 't'),
  I('reindeer', '🦌', '순록 인형', 'xmas', 50, 'floor', [.5, .36, .78]),
  I('ginger', '🍪', '과자 집', 'xmas', 40, 'top', [.3, .3, .32]),
  I('garland', '❄️', '눈꽃 가랜드', 'xmas', 25, 'wall', [1.4, .06, .45], 'ag'),
  I('xbell', '🔔', '종 장식', 'xmas', 30, 'wall', [.4, .12, .5], 'at'),
  I('cocoa', '🍫', '코코아 잔', 'xmas', 15, 'top', [.15, .15, .15]),
  // 🎀 러블리·키치
  I('hsofa', '💗', '하트 소파', 'lovely', 250, 'floor', [1.6, .8, .95], 'ts', .46),
  I('canopy', '👑', '캐노피', 'lovely', 200, 'floor', [1.5, 2.1, 2.2], 'tp'),
  I('hmirror', '🪞', '하트 거울', 'lovely', 60, 'wall', [.6, .06, .6], 't'),
  I('ribbon', '🎀', '리본 쿠션', 'lovely', 20, 'top', [.4, .3, .26], 't'),
  I('bunny', '🐰', '토끼 인형', 'lovely', 40, 'floor', [.4, .36, .72], 't'),
  I('neonheart', '💖', '하트 네온', 'lovely', 80, 'wall', [.6, .05, .55], 'agt'),
  I('starlights', '⭐', '별 조명', 'lovely', 50, 'wall', [1.4, .05, .5], 'ag'),
  I('dessert', '🍰', '디저트 카트', 'lovely', 150, 'floor', [.9, .5, 1.0], 't'),
  I('farch', '🌸', '꽃 아치', 'lovely', 180, 'floor', [1.5, .4, 2.05], 'p'),
  I('balloons', '🎈', '하트 풍선', 'lovely', 30, 'floor', [.5, .5, 1.7], 'atp'),
  I('cloudlamp', '☁️', '구름 조명', 'lovely', 60, 'hang', [.7, .4, .4], 'g'),
  I('musicbox', '🎠', '회전목마 오르골', 'lovely', 90, 'top', [.28, .28, .36], 'a'),
  I('bowchair', '💝', '리본 의자', 'lovely', 80, 'floor', [.55, .55, .95], 't'),
  // ☕ 카페·감성
  I('ctable', '☕', '카페 테이블', 'cafe', 100, 'floor', [.8, .8, .74], 'ts', .74),
  I('espresso', '⚙️', '에스프레소 바', 'cafe', 220, 'floor', [1.4, .55, 1.0], 'ns', .98),
  I('cupshelf', '🫖', '컵 선반', 'cafe', 70, 'wall', [.9, .22, .6]),
  I('pendant', '🪔', '펜던트 조명', 'cafe', 80, 'hang', [.45, .45, .6], 'gt'),
  I('radio', '📻', '라디오', 'cafe', 50, 'top', [.4, .18, .25], 't'),
  I('turntable', '💿', '턴테이블', 'cafe', 160, 'floor', [.75, .45, .92], 'a'),
  I('bookshelf', '📚', '큰 책장', 'cafe', 180, 'floor', [1.1, .35, 1.95], 'n'),
  I('rattan', '🧺', '라탄 의자', 'cafe', 90, 'floor', [.7, .7, .95]),
  I('menuboard', '📋', '메뉴판', 'cafe', 40, 'wall', [.6, .05, .8]),
  I('showcase', '🧁', '케이크 쇼케이스', 'cafe', 200, 'floor', [1.0, .55, 1.15], 'gn'),
  I('candlewarm', '🕯️', '캔들 워머', 'cafe', 30, 'top', [.18, .18, .45], 'g'),
  I('monstera', '🌿', '몬스테라', 'cafe', 70, 'floor', [.7, .7, 1.2]),
  I('dripset', '🫗', '드립 세트', 'cafe', 40, 'top', [.3, .2, .32]),
  // 🎮 게이머·덕질
  I('gchair', '💺', '게이밍 의자', 'gamer', 150, 'floor', [.65, .65, 1.3], 't'),
  I('gdesk', '🖥️', '게이밍 책상', 'gamer', 300, 'floor', [1.5, .7, 1.25], 'ags', .76),
  I('arcade', '🕹️', '오락기', 'gamer', 400, 'floor', [.7, .75, 1.75], 'agnt'),
  I('beanbag', '🫘', '빈백', 'gamer', 60, 'floor', [.8, .8, .6], 't'),
  I('rgbbar', '🌈', 'RGB 네온바', 'gamer', 50, 'wall', [1.2, .05, .1], 'ag'),
  I('figshelf', '🤖', '피규어 진열장', 'gamer', 200, 'floor', [.9, .35, 1.7], 'gn'),
  I('poster', '🎞️', '포스터', 'gamer', 20, 'wall', [.55, .03, .75], 't'),
  I('claw', '🧸', '인형 뽑기 기계', 'gamer', 350, 'floor', [.8, .8, 1.85], 'agnt'),
  I('headset', '🎧', '헤드셋 거치대', 'gamer', 30, 'top', [.18, .18, .36], 't'),
  I('retrotv', '📺', '레트로 TV', 'gamer', 120, 'floor', [.7, .5, .95], 'ag'),
  I('keyboard', '⌨️', 'RGB 키보드', 'gamer', 40, 'top', [.45, .16, .05], 'ag'),
  I('rocket', '🚀', '로켓 모형', 'gamer', 50, 'top', [.18, .18, .5], 't'),
  I('gacha', '🎰', '캡슐 뽑기', 'gamer', 180, 'floor', [.5, .5, 1.25], 't'),
  // 🌿 식물·정원
  I('olive', '🌳', '올리브 나무', 'garden', 90, 'floor', [.7, .7, 1.9]),
  I('cactus', '🌵', '선인장', 'garden', 25, 'top', [.18, .18, .35]),
  I('hangplant', '🪴', '행잉 플랜트', 'garden', 40, 'hang', [.45, .45, .8]),
  I('veggie', '🥕', '텃밭 상자', 'garden', 120, 'floor', [1.0, .5, .6]),
  I('gbench', '🪵', '정원 벤치', 'garden', 150, 'floor', [1.3, .5, .85], 'ts', .45),
  I('fountain', '⛲', '분수', 'garden', 260, 'floor', [.95, .95, 1.0], 'a'),
  I('wcan', '🚿', '물뿌리개', 'garden', 15, 'floor', [.4, .2, .3], 't'),
  I('sunflower', '🌻', '해바라기', 'garden', 50, 'floor', [.45, .45, 1.4]),
  I('fence', '🚧', '나무 울타리', 'garden', 40, 'floor', [1.2, .1, .6], 't'),
  I('birdhouse', '🐦', '새집', 'garden', 40, 'wall', [.35, .25, .45], 'at'),
  I('glights', '✨', '정원 조명', 'garden', 50, 'floor', [.7, .7, .55], 'gp'),
  I('hammock', '🏝️', '해먹', 'garden', 220, 'floor', [2.1, .8, 1.3], 'at'),
  I('mushlamp', '🍄', '버섯 조명', 'garden', 45, 'top', [.22, .22, .3], 'gt'),
  I('grassmat', '🟩', '잔디 매트', 'garden', 60, 'floor', [1.4, 1.0, .04], 'p')
];
// 예전 소품 (js/reel-props.js) — 공짜 · 놓는 자리는 소품마다 (책상 위 or 바닥)
export const OLD_PROPS = V1_PROPS.map(([k, emoji, name, group]) => ({ id: k, emoji, name, set: 'prop', group, price: 0, place: 'prop', w: .7, d: .7, h: .8, top: 0, tint: false, anim: false, glow: false, snap: false, surf: false, solid: true }));
export const OLD_GROUPS = PROP_GROUPS;
const ALL = [...ITEMS, ...OLD_PROPS];
const BY_ID = new Map(ALL.map(x => [x.id, x]));
export const itemInfo = k => BY_ID.get(k) || null;
export const ITEM_IDS = ALL.map(x => x.id);
export const BASE_IDS = ITEMS.filter(x => x.set === 'base').map(x => x.id);
export const PAID_ITEMS = ITEMS.filter(x => x.price > 0);
export const BASE_MAX = 3;   // 기본 가구는 하나씩 3개까지 (거실·다락·침실)

/* ---------- 벽지·바닥·러그·창밖 (예전 것 공짜 · 새 것은 한 번 사면 계속) ---------- */
const S = (id, name, price, emoji) => ({ id, name, price, emoji });
export const PAPERS2 = [...V1_PAPERS.map(([id, name]) => S(id, name, 0, '🧱')),
  S('dot', '물방울', 30, '🫧'), S('heart', '하트', 40, '💗'), S('star', '별', 40, '⭐'), S('check', '체크', 40, '🏁'),
  S('cloud', '구름', 50, '☁️'), S('leaf', '잎사귀', 50, '🍃'), S('snow', '눈꽃', 50, '❄️'), S('brick', '벽돌', 60, '🧱')];
PAPERS2.find(p => p.id === 'plaster').emoji = '⬜'; PAPERS2.find(p => p.id === 'stripe').emoji = '🎏'; PAPERS2.find(p => p.id === 'diamond').emoji = '🔷'; PAPERS2.find(p => p.id === 'wainscot').emoji = '🪵';
export const FLOORS2 = [...V1_FLOORS.map(([id, name]) => S(id, name, 0, id === 'wood' ? '🟫' : id === 'tile' ? '⬜' : '🧶')),
  S('checker', '체커', 50, '🏁'), S('pastel', '파스텔 타일', 50, '🍬'), S('herring', '헤링본', 60, '🪵'), S('grass', '잔디', 60, '🌱'), S('marble', '대리석', 80, '🪨')];
export const RUGS2 = [...V1_RUGS.map(([id, name]) => S(id, name, 0, id === 'round' ? '⭕' : id === 'rect' ? '▭' : '✖️')),
  S('heart', '하트', 30, '💗'), S('cloud', '구름', 30, '☁️'), S('star', '별', 30, '⭐'), S('rainbow', '무지개', 40, '🌈')];
export const VIEWS = [S('sunset', '노을', 0, '🌇'), S('night', '밤하늘', 80, '🌙'), S('snow', '눈 오는 날', 100, '❄️'), S('blossom', '벚꽃', 100, '🌸'), S('aurora', '오로라', 150, '🌌')];
export const SURFACES = { paper: PAPERS2, floor: FLOORS2, rug: RUGS2, view: VIEWS };
// 가방에 들어가는 이름: 아이템은 그대로 · 벽지 등은 'paper:heart' 처럼
export const surfKey = (kind, id) => kind + ':' + id;
export const SHOP = [
  ...PAID_ITEMS.map(x => ({ key: x.id, price: x.price, cap: x.price >= 200 ? 2 : 5 })),
  ...Object.entries(SURFACES).flatMap(([kind, list]) => list.filter(s => s.price > 0).map(s => ({ key: surfKey(kind, s.id), price: s.price, cap: 1 })))
];
const SHOP_BY = new Map(SHOP.map(s => [s.key, s]));
export const shopInfo = key => SHOP_BY.get(key) || null;
export const priceOf = key => (SHOP_BY.get(key) || { price: 0 }).price;
export const ITEM_COLORS = COLORS.fabric;   // 아이템 색 (c) 은 이 안에서만

/* ---------- 방 JSON v2 열쇠·고르는 값 (서버 room_ok2 도 똑같아요) ---------- */
export const ROOM2_KEYS = ['v', 'lv', 'paper', 'wall', 'floor', 'floorc', 'paper2', 'wall2', 'floor2', 'floorc2', 'rug', 'rugc', 'bed', 'curtain', 'fairy', 'fairyc', 'lamp', 'win', 'winc', 'view', 'items'];
export const ROOM2_ENUMS = {
  paper: PAPERS2.map(p => p.id), paper2: PAPERS2.map(p => p.id), floor: FLOORS2.map(p => p.id), floor2: FLOORS2.map(p => p.id), rug: RUGS2.map(p => p.id),
  view: VIEWS.map(p => p.id), win: WINS.map(p => p[0]),
  wall: COLORS.wall, wall2: COLORS.wall, floorc: COLORS.floor, floorc2: COLORS.floor, rugc: COLORS.rug, bed: COLORS.fabric, curtain: COLORS.fabric,
  fairyc: COLORS.fairy, lamp: COLORS.lamp, winc: COLORS.win
};
export const ROOM2_MAXLEN = 7000;
const r2 = x => Math.round(x * 100) / 100;
const isNum = v => typeof v === 'number' && Number.isFinite(v);

// 서버 room_ok2 와 같은 검사 (모양이 하나라도 다르면 null)
export function checkRoom2(o){
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  if (Object.keys(o).sort().join(',') !== [...ROOM2_KEYS].sort().join(',')) return null;
  if (o.v !== ROOM2_V || !Number.isInteger(o.lv) || o.lv < 1 || o.lv > MAX_LV) return null;
  for (const [k, list] of Object.entries(ROOM2_ENUMS)) if (typeof o[k] !== 'string' || !list.includes(o[k])) return null;
  if (typeof o.fairy !== 'boolean') return null;
  if (!Array.isArray(o.items)) return null;
  let deco = 0; const baseN = {};
  for (const p of o.items) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).sort().join(',') !== 'c,k,r,s,x,z') return null;
    const it = typeof p.k === 'string' ? BY_ID.get(p.k) : null;
    if (!it) return null;
    if (typeof p.s !== 'string' || typeof p.c !== 'string' || (p.c !== '' && !ITEM_COLORS.includes(p.c))) return null;
    if (!isNum(p.x) || !isNum(p.z) || !Number.isInteger(p.r) || p.r < 0 || p.r > 7) return null;
    const b = spaceBox(p.s, o.lv);
    if (!b || p.x < b[0] || p.x > b[1] || p.z < b[2] || p.z > b[3]) return null;
    if (it.set === 'base') { baseN[p.k] = (baseN[p.k] || 0) + 1; if (baseN[p.k] > BASE_MAX) return null; }
    else deco++;
  }
  if (deco > houseOf(o.lv).max) return null;
  if (JSON.stringify(o).length > ROOM2_MAXLEN) return null;
  return o;
}
// v1 이든 v2 든 (그리기 전에)
export const checkAny = o => (o && o.v === ROOM2_V ? checkRoom2(o) : checkRoom(o));

// 고르는 중인 방을 저장할 모양으로 다듬기
export function tidyRoom2(o){
  const out = {};
  ROOM2_KEYS.forEach(k => { out[k] = o[k]; });
  out.v = ROOM2_V; out.lv = Math.max(1, Math.min(MAX_LV, o.lv | 0 || 1)); out.fairy = !!o.fairy;
  out.items = (o.items || []).filter(p => p && BY_ID.has(p.k) && spaceBox(p.s, out.lv)).map(p => {
    const b = spaceBox(p.s, out.lv), cl = (v, a, z) => Math.max(a, Math.min(z, r2(+v || 0)));
    return { k: p.k, s: p.s, x: cl(p.x, b[0], b[1]), z: cl(p.z, b[2], b[3]), r: ((Math.round(+p.r || 0) % 8) + 8) % 8, c: ITEM_COLORS.includes(p.c) ? p.c : '' };
  });
  return out;
}
export const sameRoom2 = (a, b) => JSON.stringify(tidyRoom2(a)) === JSON.stringify(tidyRoom2(b));
// 이 방을 그리려면 가방에 있어야 하는 것 { 열쇠: 개수 } (기본 가구·예전 소품·공짜 벽지는 빼요)
export function needOf(o){
  const need = {};
  (o.items || []).forEach(p => { if (shopInfo(p.k)) need[p.k] = (need[p.k] || 0) + 1; });
  [['paper', o.paper], ['paper', o.paper2], ['floor', o.floor], ['floor', o.floor2], ['rug', o.rug], ['view', o.view]].forEach(([kind, id]) => {
    const key = surfKey(kind, id); if (shopInfo(key)) need[key] = 1;
  });
  return need;
}
// 가방(bag: {열쇠: 개수})으로 이 방을 만들 수 있는지 → 모자란 열쇠 목록
export const missing = (o, bag) => Object.entries(needOf(o)).filter(([k, n]) => (bag[k] || 0) < n).map(([k]) => k);
export const decoCount = o => (o.items || []).filter(p => { const it = BY_ID.get(p.k); return it && it.set !== 'base'; }).length;
export { COLOR_NAMES, COLORS, WINS };

/* ---------- 예시 집 (가짜 서버 ?mock=house · 화면 확인용) — 단계마다 더해져요 ---------- */
const DEMO = {
  1: [['bed', 'main', -1.2, -.95, 0], ['desk', 'main', .85, -1.55, 0], ['lamp', 'main', -.2, -1.7, 0], ['shelf', 'main', 1.0, -1.8, 0], ['frame', 'main', -1.8, .7, 2, 'gold'],
    ['xtree', 'main', -1.35, 1.35, 0], ['gifts', 'main', -.7, 1.5, 1], ['hsofa', 'main', .5, .55, 0, 'coral'], ['neonheart', 'main', .1, -1.8, 0], ['cocoa', 'main', .6, -1.5, 0], ['balloons', 'main', 1.5, -.5, 0]],
  2: [['turntable', 'main', 3.1, -1.6, 0], ['monstera', 'main', 3.55, -1.5, 0], ['rgbbar', 'main', 2.4, -1.8, 0], ['arcade', 'main', 2.15, 1.45, 1, 'plum'], ['beanbag', 'main', 1.9, .3, 7, 'lg'], ['pendant', 'main', 2.2, -.5, 0, 'gold']],
  3: [['bed', 'loft', 0, -1.25, 2, 'lilac'], ['starlights', 'loft', 1.6, -1.8, 0], ['bunny', 'loft', 1.3, -1.4, 7, 'cream'], ['ribbon', 'loft', 0, -1.0, 0, 'peach'], ['cloudlamp', 'loft', -1.0, -.9, 0], ['retrotv', 'loft', 2.6, -1.5, 0]],
  4: [['bed', 'bed', -1.0, 3.5, 2, 'blue'], ['canopy', 'bed', -1.0, 3.5, 2, 'peach'], ['bookshelf', 'bed', 1.2, 2.4, 0], ['rattan', 'bed', 1.6, 3.9, 5], ['hmirror', 'bed', -1.8, 4.6, 2, 'gold'], ['ctable', 'bed', .6, 4.2, 0], ['candlewarm', 'bed', .6, 4.2, 0]],
  5: [['hammock', 'bal', 5.08, -.95, 2, 'coral'], ['grassmat', 'bal', 4.8, -.95, 2], ['sunflower', 'bal', 4.45, -1.7, 0], ['wcan', 'bal', 4.42, -1.05, 3, 'lg'], ['olive', 'bal', 5.05, 1.6, 0], ['glights', 'bal', 4.95, .6, 0]]
};
const THEME = { lovely: { paper: 'heart', wall: 'peach', floor: 'pastel', floorc: 'cream', view: 'blossom' }, xmas: { paper: 'snow', wall: 'cream', floor: 'herring', floorc: 'brown', view: 'snow' } };
export function demoHouse(lv = MAX_LV, theme = 'xmas'){
  const t = THEME[theme] || THEME.xmas, items = [];
  for (let l = 1; l <= lv; l++) (DEMO[l] || []).forEach(([k, sp, x, z, r, c = '']) => items.push({ k, s: sp, x, z, r, c }));
  return tidyRoom2({ v: 2, lv, paper: t.paper, wall: t.wall, floor: t.floor, floorc: t.floorc, paper2: 'stripe', wall2: 'lilac', floor2: 'carpet', floorc2: 'cream',
    rug: lv >= 2 ? 'heart' : 'round', rugc: 'gold', bed: 'plum', curtain: 'coral', fairy: true, fairyc: 'mix', lamp: 'warm', win: 'star', winc: 'gold', view: t.view, items });
}
// 예시 집을 다 꾸밀 수 있는 가방 (?mock=rich · house)
export const DEMO_BAG = (() => {
  const bag = {};
  [demoHouse(MAX_LV, 'xmas'), demoHouse(MAX_LV, 'lovely')].forEach(d => Object.entries(needOf(d)).forEach(([k, n]) => { bag[k] = Math.max(bag[k] || 0, n); }));
  return bag;
})();
