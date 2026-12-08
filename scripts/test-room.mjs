// 🧪 내 방 꾸미기 목록 (js/room-style.js) 시험
//   · 고를 수 있는 소품이 릴스 소품(js/reel-props.js)에 다 있는지 · 색이 팔레트 안인지 · 모양 검사(checkRoom)
//   · supabase/schema.sql 이 금지어·꾸미기 목록과 같은지 (npm run sql 을 잊지 않게)
// 사용법: node scripts/test-room.mjs
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROPS, PROP_IDS, propSplit, COLORS, COLOR_NAMES, ROOM_KEYS, ROOM_ENUMS, MAX_PROPS, SPAN, checkRoom, tidyRoom, sameRoom } from '../js/room-style.js';
import { PROP_NAMES, makeProp, C } from '../js/reel-props.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (c, name, extra) => { if (c) { pass++; console.log('  ✅ ' + name); } else { fail++; console.log('  ❌ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); } };

// 1) 소품 목록
ok(PROP_IDS.length >= 30 && new Set(PROP_IDS).size === PROP_IDS.length, `소품 ${PROP_IDS.length}개 · 겹치는 이름 없음`);
const missing = PROP_IDS.filter(k => !PROP_NAMES.includes(propSplit(k)[0]));
ok(missing.length === 0, '모든 소품이 릴스 소품(reel-props.js)에 있어요', missing);
const banned = ['dino', 'agent', 'drinks'];
ok(!PROP_IDS.some(k => banned.includes(propSplit(k)[0])), '공룡 꼬리·킬러 정장·술은 꾸미기에 없어요');
let built = 0; const broken = [];
for (const k of PROP_IDS) {
  const [n, v] = propSplit(k);
  try { const g = makeProp(n, v); if (g.children.length) built++; else broken.push(k); } catch (e) { broken.push(k + ': ' + e.message); }
}
ok(broken.length === 0, `소품 ${built}개 모두 3D로 만들어져요`, broken);
ok(PROPS.every(p => p.length === 4 && p[1] && p[2]), '소품마다 이모지·이름');

// 2) 색
const allColors = Object.values(COLORS).flat().filter(c => c !== 'mix');
const notPal = allColors.filter(c => !C[c]);
ok(notPal.length === 0, '모든 색이 CLAUDE.md 팔레트 안 (palette.js C)', notPal);
ok(allColors.every(c => COLOR_NAMES[c]), '색마다 한국어 이름');

// 3) 모양 검사
const ROOM = { v: 1, paper: 'stripe', wall: 'peach', floor: 'wood', floorc: 'brown', rug: 'round', rugc: 'gold', bed: 'plum', curtain: 'coral',
  fairy: true, fairyc: 'mix', lamp: 'warm', win: 'star', winc: 'gold', props: [{ k: 'guitar', x: .5, z: .6, r: 1 }] };
ok(checkRoom(ROOM) === ROOM, '올바른 방은 통과');
const bad = { '열쇠 더': { ...ROOM, logo: 1 }, '없는 색': { ...ROOM, wall: '#ff0000' }, '없는 소품': { ...ROOM, props: [{ k: 'gun', x: 0, z: 0, r: 0 }] },
  '소품 9개': { ...ROOM, props: Array(MAX_PROPS + 1).fill({ k: 'cat', x: 0, z: 0, r: 0 }) }, '방 밖': { ...ROOM, props: [{ k: 'cat', x: SPAN + .1, z: 0, r: 0 }] },
  '회전 소수': { ...ROOM, props: [{ k: 'cat', x: 0, z: 0, r: .5 }] }, '글자': { ...ROOM, props: [{ k: 'cat', x: 0, z: 0, r: 0, t: '안녕' }] }, 'v': { ...ROOM, v: 2 },
  'NaN': { ...ROOM, props: [{ k: 'cat', x: NaN, z: 0, r: 0 }] }, '배열': [], '빈 값': null };
Object.entries(bad).forEach(([n, o]) => ok(checkRoom(o) === null, '모양 검사 막기: ' + n));
const messy = tidyRoom({ ...ROOM, extra: 1, props: [...Array(10)].map((_, i) => ({ k: 'cat', x: 9, z: -9.123, r: 11 + i })) });
ok(checkRoom(messy) && messy.props.length === MAX_PROPS && messy.props[0].x === SPAN && messy.props[0].z === -SPAN && messy.props[0].r === 3, '다듬기 → 저장 가능한 모양');
ok(sameRoom(ROOM, { ...ROOM }) && !sameRoom(ROOM, { ...ROOM, wall: 'gold' }), '바뀐 것 알아보기');
ok(Object.keys(ROOM_ENUMS).every(k => ROOM_KEYS.includes(k)), '선택지 열쇠 = 방 열쇠');

// 3.5) 🛍️ 집 꾸미기 v2 (js/room-items.js · js/coin-rules.js · js/game/items3d.js)
{
  const RI = await import('../js/room-items.js');
  const { COIN, coinsFor, attendCoins } = await import('../js/coin-rules.js');
  const { ECON } = await import('../js/econ-rules.js');
  const { makeItem } = await import('../js/game/items3d.js');
  const paid = RI.PAID_ITEMS;
  const bySet = {}; paid.forEach(x => { bySet[x.set] = (bySet[x.set] || 0) + 1; });
  ok(paid.length >= 60 && ['xmas', 'lovely', 'cafe', 'gamer', 'garden'].every(s => bySet[s] >= 12), `새 아이템 ${paid.length}개 (5세트 · 세트마다 12개 이상)`, bySet);
  ok(new Set(RI.ITEM_IDS).size === RI.ITEM_IDS.length, '아이템 이름이 안 겹쳐요 (예전 소품 포함)');
  ok(paid.every(x => (x.solid && x.w * x.d * x.h > .25 ? x.price >= 50 : true) && x.price >= 10 && x.price <= 500), '값: 작은 것 10~ · 큰 것 ~500');
  ok(RI.ITEMS.every(x => ['floor', 'wall', 'top', 'hang'].includes(x.place) && x.emoji && x.name), '아이템마다 놓는 자리 · 이모지 · 이름');
  const broke = [];
  for (const x of RI.ITEMS) {
    try { const g = makeItem(x.id, x.tint ? 'plum' : ''); if (!g || !g.children.length) broke.push(x.id); } catch (e) { broke.push(x.id + ': ' + e.message); }
  }
  ok(broke.length === 0, `아이템 ${RI.ITEMS.length}개 모두 3D로 만들어져요 (기본 도형 · 저작권 캐릭터 없음)`, broke);
  ok(RI.HOUSE.length === 5 && RI.HOUSE.every((h, i) => !i || (h.price > RI.HOUSE[i - 1].price && h.max > RI.HOUSE[i - 1].max)), '집 5단계 (단계마다 비싸지고 넓어져요)');
  // 보통 하루: 게임 15판(한 판 약 30) + 출석 (2026-12-08부터 하루 한도 없음 · 많이 하면 더 빨리)
  const total = RI.HOUSE.reduce((a, h) => a + h.price, 0), perDay = 15 * 30 + attendCoins(3);
  ok(RI.HOUSE[1].price <= perDay && total / perDay >= 3 && total / perDay <= 10, `2단계 = 첫날 · 5단계 ≈ ${Math.round(total / perDay)}일 (보통 하루 ${Math.round(perDay)}코인)`);
  ok(coinsFor('parcel', 120) === Math.floor(120 / COIN.games.parcel.per) && coinsFor('parcel', 99999) === COIN.games.parcel.max && coinsFor('cats', 700) === Math.floor(700 / COIN.games.cats.per) && coinsFor('nope', 100) === 0, '한 판 코인 계산 (한 판 최대 · 하루 한도 없음)');
  ok(COIN.perDay === undefined && COIN.runsPerDay === undefined && ECON.visit.max === undefined && ECON.like.maxGive === undefined && ECON.like.maxGet === undefined, '하루 코인 한도 없음 (게임·구경·좋아요)');
  const ROOM2 = { v: 2, lv: 3, paper: 'heart', wall: 'peach', floor: 'herring', floorc: 'brown', paper2: 'plaster', wall2: 'cream', floor2: 'carpet', floorc2: 'lilac', rug: 'round', rugc: 'gold',
    bed: 'plum', curtain: 'coral', fairy: true, fairyc: 'mix', lamp: 'warm', win: 'star', winc: 'gold', view: 'night',
    items: [{ k: 'bed', s: 'main', x: -1, z: -1, r: 0, c: '' }, { k: 'xtree', s: 'loft', x: 0, z: -1, r: 0, c: '' }, { k: 'guitar', s: 'main', x: 1, z: 1, r: 2, c: '' }, { k: 'hsofa', s: 'main', x: 3, z: 0, r: 6, c: 'gold' }] };
  ok(RI.checkRoom2(ROOM2) === ROOM2 && JSON.stringify(RI.checkAny(ROOM2)) === JSON.stringify(RI.upRoom2(ROOM2)) && RI.checkAny(ROOM) === ROOM, 'v2 방 검사 · v1/v2 둘 다 (checkAny)');
  ok(!RI.checkRoom2({ ...ROOM2, lv: 2 }) && !RI.checkRoom2({ ...ROOM2, items: [...ROOM2.items, { k: 'xtree', s: 'bal', x: 4.8, z: 0, r: 0, c: '' }] }), '그 단계에 없는 공간(다락·베란다)엔 못 놓아요');
  ok(!RI.checkRoom2({ ...ROOM2, items: [{ k: 'xtree', s: 'main', x: 0, z: 0, r: 0, c: '#ff0000' }] }), '아이템 색도 팔레트 이름만');
  const need = RI.needOf(ROOM2);
  ok(need.xtree === 1 && need.hsofa === 1 && need['paper:heart'] === 1 && need['floor:herring'] === 1 && need['view:night'] === 1 && !need.guitar && !need.bed && !need['paper:plaster'], '살 것 계산 (공짜는 빼요)', need);
  ok(RI.missing(ROOM2, { xtree: 1, hsofa: 1, 'paper:heart': 1, 'floor:herring': 1 }).join() === 'view:night', '모자란 것 알려 주기');
  const t = RI.tidyRoom2({ ...ROOM2, extra: 1, items: [{ k: 'xtree', s: 'main', x: 9, z: -9, r: 9, c: 'nope' }, { k: 'gun', s: 'main', x: 0, z: 0, r: 0 }] });
  ok(RI.checkRoom2(t) && t.items.length === 1 && t.items[0].x === 5.3 && t.items[0].z === -1.8 && t.g === 2 && t.items[0].r === 1 && t.items[0].c === '', '다듬기 → 저장 가능한 v2 모양', t.items);
  // 넓힌 집 (g 2 · 2026-12-08): 예전 치수 방은 그대로 맞고, 불러올 때 침실·베란다만 옮겨요
  const OLD5 = { ...ROOM2, lv: 5, items: [{ k: 'bed', s: 'bed', x: -1, z: 3, r: 2, c: '' }, { k: 'hammock', s: 'bal', x: 4.8, z: 0, r: 0, c: '' }, { k: 'xtree', s: 'main', x: 1, z: 1, r: 0, c: '' }] };
  const up = RI.checkAny(OLD5);
  ok(RI.checkRoom2(OLD5) === OLD5 && up && up.g === 2 && up.items[0].z === 4.1 && up.items[1].x === 6.3 && up.items[2].x === 1 && up.items[2].z === 1 && RI.checkRoom2(up) === up, '예전 치수 방 → 넓힌 집 좌표로 옮겨요 (침실 +1.1 · 베란다 +1.5 · 거실 그대로)', up && up.items);
  ok(RI.upRoom2(up) === up && !RI.checkRoom2({ ...OLD5, items: [{ k: 'hammock', s: 'bal', x: 6.3, z: 0, r: 0, c: '' }] }) && !RI.checkRoom2({ ...up, g: 3 }), '넓힌 좌표는 g 2 방에서만 · 두 번 옮기지 않아요');
  ok(!!RI.checkRoom2({ ...up, items: [{ k: 'xtree', s: 'main', x: 5.2, z: 2.7, r: 0, c: '' }] }) && !RI.checkRoom2({ ...up, items: [{ k: 'xtree', s: 'main', x: 5.5, z: 0, r: 0, c: '' }] }), '넓힌 거실 (x 5.3 · z 2.8 까지)');
  const NEWSETS = ['kitchen', 'bath', 'music', 'pet', 'retro', 'camp'];
  ok(NEWSETS.every(id => RI.ITEMS.filter(x => x.set === id).length >= 9) && RI.ITEM_SETS.length === 17, '새 세트 6개 (주방·욕실·음악·반려동물·앤티크·캠핑 · 세트마다 9개 이상)');
  const SETS3 = ['study', 'art', 'sport', 'ocean', 'space'];
  ok(SETS3.every(id => RI.ITEMS.filter(x => x.set === id).length >= 7), '세트 5개 더 (서재·아틀리에·스포츠·바다·우주 · 세트마다 7개 이상)');
  const dsrc = (await import('node:fs')).readFileSync(new URL('../js/game/decor2.js', import.meta.url), 'utf8');
  const noTab = RI.ITEM_SETS.map(x => x.id).filter(id => !dsrc.includes("['" + id + "', "));
  ok(noTab.length === 0, '꾸미기 화면에 세트마다 탭이 있어요 (decor2.js CATS)', noTab);
  const { PERSONA, lineOf, boldify } = await import('../js/game/persona.js');
  const noP = RI.ITEMS.filter(x => !PERSONA[x.id]).map(x => x.id);
  const badP = Object.entries(PERSONA).filter(([, v]) => !(v[0] && v[1].split('|').length >= 2 && v[2] && v[3])).map(([k]) => k);
  ok(noP.length === 0 && badP.length === 0 && lineOf('upiano', 0) && boldify('*a*') === '<b>a</b>', `아이템마다 개성 (설명 · 말 2줄 이상 · 소리 · 몸짓 · ${Object.keys(PERSONA).length}개)`, [noP, badP]);
  ok(RI.HOUSE.map(h => h.max).join() === '12,22,32,44,56', '집이 넓어진 만큼 아이템도 더 (12 → 56개)');
  for (let lv = 1; lv <= 5; lv++) ok(!!RI.checkRoom2(RI.demoHouse(lv)), '예시 집 ' + lv + '단계도 저장 가능한 모양');
  const pal = [...RI.ITEM_COLORS, ...RI.ROOM2_ENUMS.wall, ...RI.ROOM2_ENUMS.floorc].filter(c => !C[c]);
  ok(pal.length === 0, 'v2 색도 모두 팔레트 안', pal);
}

// 키 안전: 브라우저 설정에 비밀 키(service_role · sb_secret_)가 들어오면 켜지 않아요
{
  const { secretKey, createNet } = await import('../js/game/net.js');
  const jwt = role => ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ iss: 'supabase', role })).toString('base64url'), 'sig'].join('.');
  ok(secretKey(jwt('service_role')) && secretKey('sb_secret_abc') && !secretKey(jwt('anon')) && !secretKey('sb_publishable_abc') && !secretKey(''), '비밀 키 알아보기');
  const warn = console.warn; console.warn = () => {};
  const n1 = createNet({ supabase: { url: 'https://x.supabase.co', anonKey: jwt('service_role') } }, {});
  const n2 = createNet({ supabase: { url: '', anonKey: '' } }, {});
  console.warn = warn;
  ok(n1 === null && n2 === null, '비밀 키·빈 설정이면 동네 수다·꾸미기 꺼짐');
}

// 4) schema.sql 이 목록과 같은지
const r = spawnSync(process.execPath, [join(root, 'scripts', 'supabase-sql.mjs'), '--check'], { encoding: 'utf8' });
ok(r.status === 0, 'supabase/schema.sql · 003_coins.sql 이 금지어·꾸미기·아이템·코인 목록과 같아요 (다르면 npm run sql)', (r.stderr || '').trim());

console.log(`${fail ? '❌' : '✅'} 꾸미기 시험: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
