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
export const ROOM2_G = 2;   // 집 치수 판 · 2 = 넓힌 집 (2026-12-08) · 'g' 가 없는 방 = 예전 치수 (upRoom2 가 옮겨요)

/* ---------- 🏠 집 5단계 (가격 = 그 단계로 넓히는 값 · max = 꾸미기 아이템 수 · 기본 가구는 따로) ---------- */
export const HOUSE = [
  { lv: 1, emoji: '🏠', name: '원룸', price: 0, max: 12, say: '처음 집 (5m × 5m)' },
  { lv: 2, emoji: '🏡', name: '넓은 원룸', price: 150, max: 22, say: '거실이 1.5배 (7.5m × 5m) · 창문 2개' },
  { lv: 3, emoji: '🪜', name: '복층', price: 400, max: 32, say: '사다리로 올라가는 다락' },
  { lv: 4, emoji: '🚪', name: '투룸', price: 800, max: 44, say: '문 달린 큰 침실 하나 더' },
  { lv: 5, emoji: '🌿', name: '베란다 정원', price: 1200, max: 56, say: '난간 있는 넓은 베란다 정원' }
];
export const MAX_LV = HOUSE.length;
export const houseOf = lv => HOUSE[Math.max(1, Math.min(MAX_LV, lv | 0)) - 1];

/* ---------- 공간 (집 안 자리 · m 단위 · 뒷벽 z=-2 · 왼벽 x=-2) ----------
   넓힌 집 (g 2 · 2026-12-08): 거실 앞 끝 z=3 · 오른쪽 끝 x=3(1단계)/5.5(2단계~) · 침실 z=3.1~6.6 · 베란다 x=5.62~7.46
   예전 집 (g 없음): 거실 z=±2 · x=2/4 · 침실 z=2.1~5 · 베란다 x=4.12~5.5 → 침실 +1.1 (z) · 베란다 +1.5 (x) 로 옮겨요 */
export const GEO = { ZM: 3, XR1: 3, XR2: 5.5, PART_Z: 3.1, BED_Z1: 6.6, BAL_X0: 5.62, BAL_X1: 7.46 };
const MOVE1 = { bed: [0, 1.1], bal: [1.5, 0] };
export const SPACES = [
  { id: 'main', emoji: '🛋️', name: '거실', lv: 1 },
  { id: 'loft', emoji: '🪜', name: '다락', lv: 3 },
  { id: 'bed', emoji: '🚪', name: '침실', lv: 4 },
  { id: 'bal', emoji: '🌿', name: '베란다', lv: 5 }
];
export const SPACE_IDS = SPACES.map(s => s.id);
// 아이템 자리 범위 [x0, x1, z0, z1] (이 단계에 없는 공간이면 null)
export function spaceBox(s, lv){
  if (s === 'main') return lv >= 2 ? [-1.8, 5.3, -1.8, 2.8] : [-1.8, 2.8, -1.8, 2.8];
  if (s === 'loft') return lv >= 3 ? [-1.8, 5.3, -1.8, -.25] : null;
  if (s === 'bed') return lv >= 4 ? [-1.8, 5.3, 3.3, 6.4] : null;
  if (s === 'bal') return lv >= 5 ? [5.8, 7.28, -1.8, 2.8] : null;
  return null;
}
// 예전 치수 (g 없는 방 · 서버 space_box1 · 저장된 예전 방도 그대로 맞아요)
export function spaceBox1(s, lv){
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
  ['base', '🛋️ 기본 가구'], ['xmas', '🎄 겨울·크리스마스'], ['lovely', '🎀 러블리·키치'], ['cafe', '☕ 카페·감성'], ['gamer', '🎮 게이머·덕질'], ['garden', '🌿 식물·정원'],
  ['kitchen', '🍳 주방'], ['bath', '🛁 욕실'], ['music', '🎵 음악'], ['pet', '🐾 반려동물'], ['retro', '🕰️ 앤티크'], ['camp', '🏕️ 캠핑'],
  ['study', '📚 서재·공부'], ['art', '🎨 아틀리에'], ['sport', '⚽ 스포츠'], ['ocean', '🌊 바다'], ['space', '🌌 우주']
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
  I('grassmat', '🟩', '잔디 매트', 'garden', 60, 'floor', [1.4, 1.0, .04], 'p'),
  // ── 2026-12-08 넓힌 집과 함께 (동물 마을 게임처럼 방마다 테마를 꾸미게 · 이름 없는 보통 물건만) ──
  // 🍳 주방
  I('fridge', '🧊', '냉장고', 'kitchen', 160, 'floor', [.7, .65, 1.75], 'tn'),
  I('stove', '🍳', '오븐 레인지', 'kitchen', 140, 'floor', [.75, .6, .92], 'agns', .92),
  I('ksink', '🚰', '싱크대', 'kitchen', 120, 'floor', [1.0, .6, .92], 'ns', .92),
  I('dtable', '🍽️', '식탁', 'kitchen', 110, 'floor', [1.2, .8, .75], 'ts', .75),
  I('dchair', '🪑', '식탁 의자', 'kitchen', 40, 'floor', [.45, .45, .9], 't'),
  I('mwave', '📦', '전자레인지', 'kitchen', 50, 'top', [.45, .32, .28], 'g'),
  I('kettle', '🫖', '주전자', 'kitchen', 15, 'top', [.22, .18, .24], 't'),
  I('fruitbowl', '🍎', '과일 바구니', 'kitchen', 20, 'top', [.3, .3, .18]),
  I('toaster', '🍞', '토스터', 'kitchen', 25, 'top', [.3, .2, .24], 'at'),
  I('spicerack', '🧂', '양념 선반', 'kitchen', 30, 'wall', [.7, .15, .4]),
  I('pots', '🥘', '냄비 걸이', 'kitchen', 35, 'wall', [.9, .12, .5]),
  // 🛁 욕실
  I('tub', '🛁', '거품 욕조', 'bath', 260, 'floor', [1.6, .8, .62], 'an'),
  I('basin', '🪥', '세면대', 'bath', 120, 'floor', [.8, .5, .9], 'ns', .9),
  I('laundry', '🫧', '세탁기', 'bath', 180, 'floor', [.65, .62, .88], 'ans', .88),
  I('bmirror', '🪞', '둥근 거울', 'bath', 50, 'wall', [.6, .05, .8], 't'),
  I('towel', '🧺', '수건 걸이', 'bath', 20, 'wall', [.6, .1, .5], 't'),
  I('duck', '🐤', '고무 오리', 'bath', 10, 'top', [.18, .14, .16], 'a'),
  I('bamboo', '🎍', '대나무 화분', 'bath', 30, 'floor', [.35, .35, 1.0]),
  I('bmat', '🟦', '발매트', 'bath', 15, 'floor', [.8, .5, .02], 'tp'),
  I('basket', '🧺', '빨래 바구니', 'bath', 25, 'floor', [.5, .5, .5], 't'),
  // 🎵 음악
  I('upiano', '🎹', '피아노', 'music', 380, 'floor', [1.4, .95, 1.25], 'ns', 1.25),
  I('drumkit', '🥁', '드럼 세트', 'music', 320, 'floor', [1.4, 1.1, 1.1], 'at'),
  I('eguitar', '🎸', '기타 스탠드', 'music', 90, 'floor', [.45, .35, 1.05], 't'),
  I('amp', '🔊', '앰프', 'music', 60, 'floor', [.55, .35, .55], 's', .55),
  I('micstand', '🎤', '마이크 스탠드', 'music', 30, 'floor', [.35, .35, 1.5]),
  I('cello', '🎻', '첼로', 'music', 150, 'floor', [.8, .4, 1.3]),
  I('jukebox', '📻', '주크박스', 'music', 300, 'floor', [.8, .55, 1.5], 'agn'),
  I('speaker', '📢', '큰 스피커', 'music', 80, 'floor', [.45, .4, 1.0], 'a'),
  I('metronome', '⏱️', '메트로놈', 'music', 20, 'top', [.14, .12, .24], 'a'),
  I('vinylwall', '💿', '레코드 액자', 'music', 30, 'wall', [.7, .04, .7], 't'),
  // 🐾 반려동물 (이름 없는 동그란 동물 · 살짝살짝 움직여요)
  I('petcat', '🐈', '고양이', 'pet', 120, 'floor', [.35, .6, .45], 'at'),
  I('petdog', '🐕', '강아지', 'pet', 120, 'floor', [.4, .6, .55], 'at'),
  I('catree', '🐾', '캣타워', 'pet', 160, 'floor', [.7, .7, 1.6], 't'),
  I('dogbed', '🛏️', '강아지 방석', 'pet', 50, 'floor', [.8, .65, .25], 'tp'),
  I('doghouse', '🏠', '강아지 집', 'pet', 140, 'floor', [.9, 1.15, .95], 't'),
  I('aquarium', '🐠', '어항', 'pet', 220, 'floor', [1.0, .45, 1.15], 'agn'),
  I('birdcage', '🐦', '새장', 'pet', 80, 'hang', [.45, .45, .8], 'a'),
  I('hamster', '🐹', '햄스터 쳇바퀴', 'pet', 40, 'top', [.3, .2, .3], 'a'),
  I('petbowl', '🥣', '밥그릇', 'pet', 10, 'floor', [.4, .2, .1], 'tp'),
  I('yarnball', '🧶', '털실 공', 'pet', 10, 'floor', [.2, .2, .18], 'tp'),
  // 🕰️ 앤티크
  I('grandclock', '🕰️', '괘종시계', 'retro', 250, 'floor', [.55, .38, 1.95], 'an'),
  I('globe', '🌐', '지구본', 'retro', 40, 'top', [.3, .3, .42], 'a'),
  I('phono', '📯', '축음기', 'retro', 140, 'floor', [.55, .8, 1.3], 'a'),
  I('typewriter', '⌨️', '타자기', 'retro', 25, 'top', [.42, .32, .2]),
  I('chandelier', '💎', '샹들리에', 'retro', 260, 'hang', [.9, .9, .8], 'g'),
  I('armchair', '🪑', '안락의자', 'retro', 130, 'floor', [.85, .8, 1.0], 'ts', .45),
  I('trunk', '🧳', '여행 트렁크', 'retro', 70, 'floor', [.9, .5, .5], 'ts', .5),
  I('candelabra', '🕯️', '촛대', 'retro', 30, 'top', [.3, .12, .42], 'g'),
  I('wclock', '⏰', '벽시계', 'retro', 30, 'wall', [.5, .08, .7], 'a'),
  I('cabinet', '🗄️', '장식장', 'retro', 160, 'floor', [1.0, .4, 1.6], 'tn'),
  // 🏕️ 캠핑
  I('camptent', '⛺', '텐트', 'camp', 240, 'floor', [1.4, 1.6, 1.3], 't'),
  I('campfire', '🔥', '모닥불', 'camp', 90, 'floor', [.7, .7, .55], 'ag'),
  I('campchair', '🏕️', '캠핑 의자', 'camp', 50, 'floor', [.6, .6, .8], 't'),
  I('lantern', '🏮', '랜턴', 'camp', 20, 'top', [.18, .18, .3], 'ag'),
  I('cooler', '🧊', '아이스박스', 'camp', 35, 'floor', [.6, .4, .4], 'ts', .4),
  I('stump', '🪵', '그루터기 의자', 'camp', 25, 'floor', [.45, .45, .42], 's', .42),
  I('logpile', '🪓', '장작 더미', 'camp', 50, 'floor', [.9, .8, .6]),
  I('flagline', '🚩', '깃발 가랜드', 'camp', 20, 'wall', [1.4, .05, .4], 't'),
  I('scope', '🔭', '망원경', 'camp', 90, 'floor', [.5, .5, 1.3]),
  I('hikepack', '🎒', '등산 가방', 'camp', 30, 'floor', [.4, .3, .6], 't'),
  // 🎹 그랜드 피아노 (누르면 직접 쳐요)
  I('gpiano', '🎹', '그랜드 피아노', 'music', 500, 'floor', [1.5, 2.3, 1.3], 'ts', .9),
  // 📚 서재·공부 (2026-12-08 셋째 묶음)
  I('chalkbd', '🟩', '칠판', 'study', 40, 'wall', [1.2, .06, .8], 't'),
  I('readlamp', '📖', '독서 램프', 'study', 45, 'floor', [.4, .4, 1.5], 'tg'),
  I('bookcart', '📚', '책 카트', 'study', 60, 'floor', [.85, .4, 1.0], 't'),
  I('bkladder', '🪜', '사다리 책장', 'study', 180, 'floor', [1.0, .6, 1.9], 'tn'),
  I('studydesk', '✏️', '공부 책상', 'study', 90, 'floor', [1.2, .6, .78], 'ts', .78),
  I('pencilcup', '🖍️', '연필꽂이', 'study', 10, 'top', [.12, .12, .2], 't'),
  I('hourglass', '⏳', '모래시계', 'study', 25, 'top', [.14, .14, .26], 'a'),
  I('certif', '🏅', '상장 액자', 'study', 20, 'wall', [.5, .04, .4], 't'),
  I('worldmap', '🗺️', '세계 지도', 'study', 35, 'wall', [1.2, .03, .75]),
  // 🎨 아틀리에
  I('artease', '🎨', '그림 이젤', 'art', 70, 'floor', [.7, .6, 1.6], 't'),
  I('paintcan', '🪣', '페인트 통', 'art', 15, 'floor', [.5, .4, .3], 'tp'),
  I('sculpt', '🗿', '석고상', 'art', 110, 'floor', [.42, .42, 1.3], 't'),
  I('palwall', '🖌️', '팔레트 장식', 'art', 25, 'wall', [.6, .05, .45], 't'),
  I('wheel', '🏺', '도자기 물레', 'art', 130, 'floor', [.7, .8, .75], 'at'),
  I('artrack', '🖼️', '그림 선반', 'art', 80, 'floor', [1.0, .35, 1.1], 't'),
  I('spotlamp', '🔦', '작업 조명', 'art', 50, 'floor', [.4, .4, 1.6], 'tg'),
  I('canvases', '🧻', '캔버스 더미', 'art', 30, 'floor', [.8, .35, .7], 'n'),
  // ⚽ 스포츠
  I('runmachine', '🏃', '러닝머신', 'sport', 220, 'floor', [.8, 1.6, 1.4], 'at'),
  I('gymball', '🟣', '짐볼', 'sport', 20, 'floor', [.7, .55, .6], 't'),
  I('hoop', '🏀', '농구 골대', 'sport', 70, 'wall', [.6, .5, .9], 't'),
  I('skateboard', '🛹', '스케이트보드', 'sport', 35, 'floor', [.25, .8, .1], 'tp'),
  I('surfboard', '🏄', '서핑보드', 'sport', 90, 'floor', [.6, .2, 1.8], 'tn'),
  I('pingpong', '🏓', '탁구대', 'sport', 260, 'floor', [1.6, .9, .9], 'ts', .76),
  I('trophy', '🏆', '트로피', 'sport', 40, 'top', [.2, .2, .34], 't'),
  I('yogamat', '🧘', '요가 매트', 'sport', 20, 'floor', [.6, 1.5, .1], 'tp'),
  // 🌊 바다
  I('beachchair', '🏖️', '비치 의자', 'ocean', 60, 'floor', [.7, 1.2, .7], 't'),
  I('parasol', '⛱️', '파라솔', 'ocean', 70, 'floor', [1.3, 1.3, 2.0], 'atp'),
  I('sandcastle', '🏰', '모래성', 'ocean', 40, 'floor', [.6, .6, .65], 't'),
  I('shells', '🐚', '조개 장식', 'ocean', 10, 'top', [.3, .2, .1]),
  I('lifering', '🛟', '구명 튜브', 'ocean', 25, 'wall', [.6, .08, .6], 't'),
  I('anchor', '⚓', '닻 장식', 'ocean', 25, 'wall', [.5, .06, .7], 't'),
  I('boatmodel', '⛵', '돛단배 모형', 'ocean', 35, 'top', [.4, .15, .45], 'at'),
  I('buoylamp', '🔴', '부표 조명', 'ocean', 40, 'floor', [.35, .35, .8], 'tg'),
  // 🌌 우주
  I('planetlamp', '🪐', '토성 조명', 'space', 90, 'hang', [.7, .7, .6], 'agt'),
  I('moonlamp', '🌕', '달 조명', 'space', 60, 'floor', [.5, .5, .6], 'gt'),
  I('starproj', '🌠', '별빛 영사기', 'space', 70, 'top', [.22, .22, .22], 'agt'),
  I('ufo', '🛸', 'UFO 장식', 'space', 80, 'hang', [.6, .6, .55], 'agt'),
  I('satellite', '🛰️', '인공위성 모형', 'space', 45, 'top', [.4, .2, .3], 'at'),
  I('meteor', '☄️', '운석 조각', 'space', 30, 'top', [.22, .2, .16], 'gt'),
  I('astrodoll', '🧑‍🚀', '우주인 인형', 'space', 50, 'floor', [.35, .3, .6], 't')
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
export const ROOM2_KEYS = ['v', 'g', 'lv', 'paper', 'wall', 'floor', 'floorc', 'paper2', 'wall2', 'floor2', 'floorc2', 'rug', 'rugc', 'bed', 'curtain', 'fairy', 'fairyc', 'lamp', 'win', 'winc', 'view', 'items'];
export const ROOM2_ENUMS = {
  paper: PAPERS2.map(p => p.id), paper2: PAPERS2.map(p => p.id), floor: FLOORS2.map(p => p.id), floor2: FLOORS2.map(p => p.id), rug: RUGS2.map(p => p.id),
  view: VIEWS.map(p => p.id), win: WINS.map(p => p[0]),
  wall: COLORS.wall, wall2: COLORS.wall, floorc: COLORS.floor, floorc2: COLORS.floor, rugc: COLORS.rug, bed: COLORS.fabric, curtain: COLORS.fabric,
  fairyc: COLORS.fairy, lamp: COLORS.lamp, winc: COLORS.win
};
export const ROOM2_MAXLEN = 7000;
const r2 = x => Math.round(x * 100) / 100;
const isNum = v => typeof v === 'number' && Number.isFinite(v);

export const ROOM2_KEYS1 = ROOM2_KEYS.filter(k => k !== 'g');   // 예전 치수 방 (g 없음)
// 서버 room_ok2 와 같은 검사 (모양이 하나라도 다르면 null) · g 가 있으면 넓힌 치수, 없으면 예전 치수
export function checkRoom2(o){
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const keys = Object.keys(o).sort().join(','), g2 = 'g' in o;
  if (keys !== [...(g2 ? ROOM2_KEYS : ROOM2_KEYS1)].sort().join(',')) return null;
  if (g2 && o.g !== ROOM2_G) return null;
  const boxOf = g2 ? spaceBox : spaceBox1;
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
    const b = boxOf(p.s, o.lv);
    if (!b || p.x < b[0] || p.x > b[1] || p.z < b[2] || p.z > b[3]) return null;
    if (it.set === 'base') { baseN[p.k] = (baseN[p.k] || 0) + 1; if (baseN[p.k] > BASE_MAX) return null; }
    else deco++;
  }
  if (deco > houseOf(o.lv).max) return null;
  if (JSON.stringify(o).length > ROOM2_MAXLEN) return null;
  return o;
}
// 예전 치수 방(g 없음) → 넓힌 집 좌표로 (침실·베란다 아이템만 옮겨요 · 거실·다락은 그대로 맞아요)
export function upRoom2(o){
  if (!o || o.v !== ROOM2_V || 'g' in o) return o;
  const out = { g: ROOM2_G };
  Object.keys(o).forEach(k => { out[k] = o[k]; });
  out.items = (o.items || []).map(p => { const m = p && MOVE1[p.s]; return m ? { ...p, x: r2(p.x + m[0]), z: r2(p.z + m[1]) } : p; });
  return out;
}
// v1 이든 v2 든 (그리기 전에) → 그릴 모양 (v2 예전 치수면 넓힌 집 좌표로 옮겨서) · 틀리면 null
export const checkAny = o => (o && o.v === ROOM2_V ? (checkRoom2(o) ? upRoom2(o) : null) : checkRoom(o));

// 고르는 중인 방을 저장할 모양으로 다듬기
//   (g 가 없어도 넓힌 집 좌표로 봐요 · 예전 방은 불러올 때 upRoom2 를 먼저)
export function tidyRoom2(o){
  const out = {};
  ROOM2_KEYS.forEach(k => { out[k] = o[k]; });
  out.v = ROOM2_V; out.g = ROOM2_G; out.lv = Math.max(1, Math.min(MAX_LV, o.lv | 0 || 1)); out.fairy = !!o.fairy;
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
    ['xtree', 'main', -1.35, 1.35, 0], ['gifts', 'main', -.7, 1.5, 1], ['hsofa', 'main', .5, .55, 0, 'coral'], ['neonheart', 'main', .1, -1.8, 0], ['cocoa', 'main', .6, -1.5, 0], ['balloons', 'main', 1.5, -.5, 0],
    ['petcat', 'main', .9, 2.25, 7, 'peach'], ['yarnball', 'main', 1.45, 2.5, 0, 'coral'], ['wclock', 'main', 2.2, -1.8, 0], ['armchair', 'main', 2.3, 2.0, 5, 'green']],
  2: [['turntable', 'main', 3.1, -1.6, 0], ['monstera', 'main', 3.55, -1.5, 0], ['rgbbar', 'main', 2.4, -1.8, 0], ['arcade', 'main', 2.15, 1.45, 1, 'plum'], ['beanbag', 'main', 1.9, .3, 7, 'lg'], ['pendant', 'main', 2.2, -.5, 0, 'gold'],
    ['fridge', 'main', 5.0, -1.62, 0, 'blue'], ['ksink', 'main', 4.05, -1.62, 0], ['mwave', 'main', 4.3, -1.6, 0], ['dtable', 'main', 4.4, .7, 0, 'coral'], ['dchair', 'main', 4.4, 1.4, 4, 'peach'], ['dchair', 'main', 4.4, 0, 0, 'peach']],
  3: [['bed', 'loft', 0, -1.25, 2, 'lilac'], ['starlights', 'loft', 1.6, -1.8, 0], ['bunny', 'loft', 1.3, -1.4, 7, 'cream'], ['ribbon', 'loft', 0, -1.0, 0, 'peach'], ['cloudlamp', 'loft', -1.0, -.9, 0], ['retrotv', 'loft', 2.6, -1.5, 0],
    ['chandelier', 'main', 1.4, 1.0, 0], ['dogbed', 'main', -1.3, 2.35, 0, 'coral'], ['petdog', 'main', -1.3, 2.35, 1, 'cream']],
  4: [['bed', 'bed', -1.0, 3.5, 2, 'blue'], ['canopy', 'bed', -1.0, 3.5, 2, 'peach'], ['bookshelf', 'bed', 1.2, 2.4, 0], ['rattan', 'bed', 1.6, 3.9, 5], ['hmirror', 'bed', -1.8, 4.6, 2, 'gold'], ['ctable', 'bed', .6, 4.2, 0], ['candlewarm', 'bed', .6, 4.2, 0],
    ['tub', 'bed', 4.4, 4.75, 0, 'cream'], ['basin', 'bed', 5.0, 2.55, 6], ['bmat', 'bed', 4.3, 3.7, 0, 'blue'], ['laundry', 'bed', 5.0, 3.35, 6]],
  5: [['hammock', 'bal', 5.08, -.95, 2, 'coral'], ['grassmat', 'bal', 4.8, -.95, 2], ['sunflower', 'bal', 4.45, -1.7, 0], ['wcan', 'bal', 4.42, -1.05, 3, 'lg'], ['olive', 'bal', 5.05, 1.6, 0], ['glights', 'bal', 4.95, .6, 0],
    ['campfire', 'bal', 4.8, 2.35, 0], ['campchair', 'bal', 4.5, 1.75, 3, 'green'], ['stump', 'bal', 5.15, 2.55, 0], ['lantern', 'bal', 4.45, 2.55, 0],
    ['upiano', 'main', 3.25, 2.3, 4], ['planetlamp', 'main', .4, .4, 0, 'peach'], ['gymball', 'main', 5.0, 2.4, 0, 'plum']]
};
const THEME = { lovely: { paper: 'heart', wall: 'peach', floor: 'pastel', floorc: 'cream', view: 'blossom' }, xmas: { paper: 'snow', wall: 'cream', floor: 'herring', floorc: 'brown', view: 'snow' } };
export function demoHouse(lv = MAX_LV, theme = 'xmas'){
  const t = THEME[theme] || THEME.xmas, items = [];
  for (let l = 1; l <= lv; l++) (DEMO[l] || []).forEach(([k, sp, x, z, r, c = '']) => items.push({ k, s: sp, x, z, r, c }));
  return tidyRoom2(upRoom2({ v: 2, lv, paper: t.paper, wall: t.wall, floor: t.floor, floorc: t.floorc, paper2: 'stripe', wall2: 'lilac', floor2: 'carpet', floorc2: 'cream',
    rug: lv >= 2 ? 'heart' : 'round', rugc: 'gold', bed: 'plum', curtain: 'coral', fairy: true, fairyc: 'mix', lamp: 'warm', win: 'star', winc: 'gold', view: t.view, items }));   // DEMO 좌표는 예전 치수 → upRoom2 로 옮겨요
}
// 예시 집을 다 꾸밀 수 있는 가방 (?mock=rich · house)
export const DEMO_BAG = (() => {
  const bag = {};
  [demoHouse(MAX_LV, 'xmas'), demoHouse(MAX_LV, 'lovely')].forEach(d => Object.entries(needOf(d)).forEach(([k, n]) => { bag[k] = Math.max(bag[k] || 0, n); }));
  return bag;
})();
