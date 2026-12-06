/* 🎨 내 방 꾸미기 — 고를 수 있는 것 목록 (게임 꾸미기 패널 · 서버 검사(room_ok) · 릴스가 같이 써요)
   · 글자 입력 없이 여기 있는 것 중에서 고르기만 해요. 색은 CLAUDE.md 2단계 팔레트 이름(js/world/palette.js)만.
   · 목록을 고친 뒤에는:  npm run sql  → supabase/schema.sql 다시 붙여넣기 (서버도 같은 목록으로 검사해요)
   · 저작권 캐릭터·로고는 넣지 않아요 (인형은 이름 없는 동그란 인형, 가방은 로고 없이)

   방 JSON (rooms 테이블 data, 아이디마다 하나)
   { v: 1, paper, wall, floor, floorc, rug, rugc, bed, curtain, fairy, fairyc, lamp, win, winc,
     props: [{ k: 소품, x: -1.8~1.8, z: -1.8~1.8, r: 0~7 (45도씩) }] 최대 8개 } */

export const ROOM_V = 1;
export const MAX_PROPS = 8;
export const SPAN = 1.8;   // 소품 자리 (방 가운데에서 ±1.8m)

// 벽지 무늬 4가지 (js/game/surfaces.js PAPERS와 같은 이름)
export const PAPERS = [['plaster', '회벽'], ['stripe', '줄무늬'], ['diamond', '마름모'], ['wainscot', '판벽']];
export const FLOORS = [['wood', '마루'], ['tile', '타일'], ['carpet', '카펫']];
export const RUGS = [['round', '동그란'], ['rect', '네모'], ['none', '없음']];
export const WINS = [['none', '없음'], ['ribbon', '리본'], ['star', '별'], ['heart', '하트'], ['wreath', '리스']];

// 팔레트 색 이름 (palette.js C의 열쇠) + 화면에 보여 줄 이름
export const COLOR_NAMES = {
  cream: '크림', mold: '베이지', pale: '연노랑', peach: '살구', coral: '코랄', orange: '주황', gold: '노랑',
  plum: '자두', lilac: '라일락', indigo: '남색', dark: '밤색', navy: '밤하늘', green: '초록', lg: '연두', dg: '숲',
  blue: '하늘', gray: '회색', brown: '갈색', warm: '전구', warm2: '햇살'
};
export const COLORS = {
  wall: ['cream', 'mold', 'pale', 'peach', 'coral', 'gold', 'plum', 'lilac', 'indigo', 'green', 'lg', 'blue', 'gray'],
  floor: ['brown', 'mold', 'cream', 'gray', 'lilac', 'coral', 'peach', 'plum', 'green', 'indigo', 'dark'],
  rug: ['orange', 'gold', 'green', 'plum', 'coral', 'lilac', 'lg', 'indigo', 'pale', 'peach', 'blue', 'cream'],
  fabric: ['orange', 'gold', 'green', 'plum', 'coral', 'indigo', 'lilac', 'peach', 'lg', 'pale', 'blue', 'cream', 'dark'],
  lamp: ['warm', 'warm2', 'gold', 'pale', 'peach', 'coral', 'blue', 'lilac'],
  fairy: ['mix', 'gold', 'pale', 'peach', 'coral', 'orange', 'blue', 'lilac', 'lg'],
  win: ['coral', 'gold', 'orange', 'pale', 'plum', 'blue', 'lg', 'cream']
};

// 소품 (js/reel-props.js의 소품 이름[:변형]) — 이모지 · 이름 · 무리
// 공룡(침대 속 꼬리)·킬러 정장·술은 꾸미기에서 빼요
export const PROPS = [
  ['laptop', '💻', '노트북', 'study'], ['office', '💼', '모니터', 'study'], ['books', '📚', '책 더미', 'study'], ['chalkboard', '📝', '칠판', 'study'],
  ['backpack:school', '🎒', '책가방', 'study'], ['mortarboard', '🎓', '학사모', 'study'], ['telescope', '🔭', '망원경', 'study'], ['microscope', '🔬', '현미경', 'study'],
  ['guitar', '🎸', '기타', 'music'], ['piano', '🎹', '피아노', 'music'], ['drums', '🥁', '드럼', 'music'], ['violin', '🎻', '바이올린', 'music'],
  ['violin:sax', '🎷', '색소폰', 'music'], ['mic', '🎤', '마이크', 'music'], ['headphones', '🎧', '헤드폰', 'music'], ['disco', '🪩', '미러볼', 'music'],
  ['easel', '🎨', '이젤', 'hobby'], ['camera', '📷', '카메라', 'hobby'], ['camera:video', '🎬', '영상 카메라', 'hobby'], ['game', '🎮', '게임기', 'hobby'],
  ['tv', '📺', 'TV', 'hobby'], ['boardgame', '🎲', '보드게임', 'hobby'], ['yarn', '🧶', '뜨개 바구니', 'hobby'], ['fandom', '💖', '응원봉 세트', 'hobby'],
  ['goods', '🛍️', '굿즈 선반', 'hobby'], ['plushpile', '🧸', '인형 바구니', 'hobby'], ['teddy', '🐻', '큰 곰인형', 'hobby'], ['vanity', '💄', '화장대', 'hobby'],
  ['rack', '👗', '옷걸이', 'hobby'], ['bags', '👜', '가방 진열장', 'hobby'],
  ['tent', '⛺', '텐트', 'sport'], ['fishing', '🎣', '낚싯대', 'sport'], ['bicycle', '🚲', '자전거', 'sport'], ['bicycle:moto', '🏍️', '오토바이', 'sport'],
  ['board', '🏄', '서핑보드', 'sport'], ['board:snow', '🏂', '스노보드', 'sport'], ['ball', '⚽', '축구공', 'sport'], ['ball:basket', '🏀', '농구공', 'sport'],
  ['ball:base', '⚾', '야구공', 'sport'], ['ball:volley', '🏐', '배구공', 'sport'], ['ball:tennis', '🎾', '테니스', 'sport'], ['ball:golf', '⛳', '골프', 'sport'],
  ['ball:bowl', '🎳', '볼링', 'sport'], ['dumbbell', '🏋️', '덤벨', 'sport'], ['treadmill', '🏃', '러닝머신', 'sport'], ['yoga', '🧘', '요가 매트', 'sport'],
  ['punch', '🥊', '샌드백', 'sport'], ['dojang', '🥋', '태권도 매트', 'sport'], ['backpack', '⛰️', '등산 배낭', 'sport'], ['suitcase', '🧳', '여행 가방', 'sport'],
  ['cat', '🐈', '고양이', 'life'], ['dog', '🐶', '강아지', 'life'], ['fishtank', '🐠', '어항', 'life'], ['pony', '🐴', '망아지', 'life'],
  ['plant', '🪴', '화분', 'life'], ['plant:wheat', '🌾', '곡식 화분', 'life'], ['flowers', '💐', '꽃병', 'life'], ['candles', '🕯️', '캔들', 'life'],
  ['coffee', '☕', '커피머신', 'life'], ['coffee:tea', '🍵', '찻잔', 'life'], ['coffee:bubble', '🧋', '버블티', 'life'], ['cake', '🧁', '케이크', 'life'],
  ['cooking', '🍳', '요리 도구', 'life'], ['tangerine', '🍊', '귤 상자', 'life'], ['mintchoco', '🍨', '민트초코', 'life'],
  ['medical', '🩺', '청진기', 'life'], ['medical:tooth', '🦷', '치아 모형', 'life'], ['parcels', '📦', '택배 상자', 'life'], ['toolbox', '🔧', '공구함', 'life']
];
export const PROP_GROUPS = [['study', '📚 공부'], ['music', '🎵 음악'], ['hobby', '🎨 취미'], ['sport', '⚽ 운동'], ['life', '🏠 생활']];
export const PROP_IDS = PROPS.map(p => p[0]);
export const propInfo = k => { const p = PROPS.find(q => q[0] === k); return p ? { k: p[0], emoji: p[1], name: p[2], group: p[3] } : null; };
// 'ball:basket' → ['ball', 'basket']
export const propSplit = k => { const [n, v] = String(k).split(':'); return [n, v || undefined]; };

// 방 JSON 열쇠 (서버 room_ok도 똑같은 열쇠만 받아요)
export const ROOM_KEYS = ['v', 'paper', 'wall', 'floor', 'floorc', 'rug', 'rugc', 'bed', 'curtain', 'fairy', 'fairyc', 'lamp', 'win', 'winc', 'props'];
export const ROOM_ENUMS = {
  paper: PAPERS.map(p => p[0]), floor: FLOORS.map(p => p[0]), rug: RUGS.map(p => p[0]), win: WINS.map(p => p[0]),
  wall: COLORS.wall, floorc: COLORS.floor, rugc: COLORS.rug, bed: COLORS.fabric, curtain: COLORS.fabric,
  fairyc: COLORS.fairy, lamp: COLORS.lamp, winc: COLORS.win
};
const r2 = x => Math.round(x * 100) / 100;

// 서버 room_ok와 같은 검사 (모양이 하나라도 다르면 null) — 브라우저에서 저장 전에, 받아온 방을 그리기 전에 써요
export function checkRoom(o){
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const ks = Object.keys(o).sort();
  if (ks.join(',') !== [...ROOM_KEYS].sort().join(',')) return null;
  if (o.v !== ROOM_V) return null;
  for (const [k, list] of Object.entries(ROOM_ENUMS)) if (typeof o[k] !== 'string' || !list.includes(o[k])) return null;
  if (typeof o.fairy !== 'boolean') return null;
  if (!Array.isArray(o.props) || o.props.length > MAX_PROPS) return null;
  for (const p of o.props) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).sort().join(',') !== 'k,r,x,z') return null;
    if (typeof p.k !== 'string' || !PROP_IDS.includes(p.k)) return null;
    if (![p.x, p.z, p.r].every(v => typeof v === 'number' && Number.isFinite(v))) return null;
    if (Math.abs(p.x) > SPAN || Math.abs(p.z) > SPAN || !Number.isInteger(p.r) || p.r < 0 || p.r > 7) return null;
  }
  if (JSON.stringify(o).length > 2000) return null;
  return o;
}
// 고르는 중인 방을 저장할 모양으로 다듬기 (소수 둘째 자리, 범위 안으로)
export function tidyRoom(o){
  const c = x => Math.max(-SPAN, Math.min(SPAN, r2(+x || 0)));
  const out = {};
  ROOM_KEYS.forEach(k => { out[k] = o[k]; });
  out.v = ROOM_V; out.fairy = !!o.fairy;
  out.props = (o.props || []).slice(0, MAX_PROPS).map(p => ({ k: p.k, x: c(p.x), z: c(p.z), r: ((Math.round(+p.r || 0) % 8) + 8) % 8 }));
  return out;
}
export const sameRoom = (a, b) => JSON.stringify(tidyRoom(a)) === JSON.stringify(tidyRoom(b));
