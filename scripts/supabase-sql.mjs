// supabase/ 의 SQL 파일 속 '자동 생성' 부분을 새로 만들어요
//   schema.sql       ← 금지어 js/chat-rules.js · 꾸미기 목록 js/room-style.js
//   002_accounts.sql ← 닉네임 규칙·캐릭터 js/account-rules.js
//   003_coins.sql    ← 코인 규칙 js/coin-rules.js · 아이템·가격·집 단계 js/room-items.js
//   004_economy.sql  ← 경제 규칙 js/econ-rules.js (일거리 · 장터 · 오락실)
//   all-1.sql · all-2.sql ← 위 파일 7개를 순서대로 이어 반씩 나눈 것 (1 = schema·002 · 2 = 003~007 · 붙여넣기용)
// 사용법: npm run sql   → 그다음 Supabase SQL 창에 바뀐 파일을 통째로 다시 붙여넣기 (순서 schema → 002 → 003 · 글·방·계정·코인 기록은 안 지워져요)
//         npm run sql -- --check   → 바꿀 게 있는지만 확인 (테스트에서 써요)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAT, NORM, PAT, KIND_ORDER, EXCEPT, ruleList } from '../js/chat-rules.js';
import { ROOM_KEYS, ROOM_ENUMS, PROP_IDS, MAX_PROPS, SPAN, ROOM_V } from '../js/room-style.js';
import { ACCOUNT, ANIMAL_IDS, AVATAR_COLORS, REPORT_REASONS, NICK_WORDS, NICK_BAD } from '../js/account-rules.js';
import { COIN } from '../js/coin-rules.js';
import { ECON } from '../js/econ-rules.js';
import { SHOP, HOUSE, MAX_LV, SPACE_IDS, spaceBox, spaceBox1, ROOM2_KEYS, ROOM2_KEYS1, ROOM2_G, ROOM2_ENUMS, ROOM2_V, ROOM2_MAXLEN, ITEM_IDS, ITEM_COLORS, BASE_IDS, BASE_MAX } from '../js/room-items.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const arr = list => 'array[' + list.map(q).join(', ') + ']';
const tarr = list => arr(list) + '::text[]';

/* ---------- 1) 채팅 숫자·글자 다듬기·검사 ---------- */
function chatBlock(){
  const conf = { maxlen: CHAT.maxLen, gap: CHAT.gapSec, perday: CHAT.perDay, keep_hours: CHAT.keepHours, quiet_from: CHAT.quiet[0], quiet_to: CHAT.quiet[1],
    hide_at: CHAT.hideAt, ban_hours: CHAT.banHours, strikes: CHAT.strikes, digits: PAT.digits };
  const order = KIND_ORDER.map((k, i) => 'when ' + q(k) + ' then ' + (i + 1)).join(' ');
  return `-- 채팅 숫자 규칙 (js/chat-rules.js CHAT)
create or replace function public.chat_conf(k text) returns int language sql immutable as $f$
  select (${q(JSON.stringify(conf))}::jsonb ->> k)::int
$f$;

-- 한 줄로 (줄바꿈·탭 → 띄어쓰기, 안 보이는 글자 빼기)
create or replace function public.chat_line(p text) returns text language sql immutable as $f$
  select btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[\\r\\n\\t]+', ' ', 'g'), '[\\u200b-\\u200f\\u2060\\ufeff]', '', 'g'))
$f$;
-- 소문자 + 전각·동그라미 숫자 → 보통 글자 + 띄어쓰기 한 칸 (js/chat-rules.js lowOf)
create or replace function public.chat_low(p text) returns text language sql immutable as $f$
  select regexp_replace(lower(translate(public.chat_line(p), ${q(NORM.FW_FROM)}, ${q(NORM.FW_TO)})), '\\s+', ' ', 'g')
$f$;
-- 한글·초성·영어·숫자만 (js/chat-rules.js normOf)
create or replace function public.chat_norm(p text) returns text language sql immutable as $f$
  select regexp_replace(public.chat_low(p), '[^0-9a-z가-힣ㄱ-ㅎ]', '', 'g')
$f$;

-- 보내기 전 검사: 괜찮으면 null, 걸리면 종류 (number·tag·link·contact·meet·harm·bad·empty·long)
create or replace function public.chat_check(p text) returns text language plpgsql stable set search_path = public, pg_temp as $f$
declare t text := public.chat_line(p); low text; n text; l text; k text; w record; runs text[];
begin
  if t = '' then return 'empty'; end if;
  if char_length(t) > public.chat_conf('maxlen') then return 'long'; end if;
  low := public.chat_low(t);
  n := regexp_replace(low, '[^0-9a-z가-힣ㄱ-ㅎ]', '', 'g');
${EXCEPT.map(w => '  n := replace(n, ' + q(w) + ", '');").join('\n')}
  l := regexp_replace(n, '[0-9]', '', 'g');
  k := translate(n, ${q(NORM.KO_NUM_FROM)}, ${q(NORM.KO_NUM_TO)});
  if n ~ ${q(PAT.run6)} or char_length(regexp_replace(n, '[^0-9]', '', 'g')) >= public.chat_conf('digits') or k ~ ${q(PAT.koRun7)} then return 'number'; end if;
  if t ~ ${q(PAT.at)} then return 'tag'; end if;
  if low ~ ${q(PAT.link)} or n ~ ${q(PAT.web)} then return 'link'; end if;
  if t ~ ${q(PAT.rude)} then return 'bad'; end if;
  if n ~ ${q(PAT.age)} or low ~ ${q(PAT.school)} then return 'meet'; end if;
  runs := array(select (regexp_matches(n, '[ㄱ-ㅎ]+', 'g'))[1]);
  for w in select c.kind, c.target, c.word, c.re from public.chat_words c
           order by case c.kind ${order} else 9 end, c.src desc, c.id loop
    if w.target = 'n' then
      if w.re is not null then
        if n ~ w.re or l ~ w.re then return w.kind; end if;
      elsif position(w.word in n) > 0 or position(w.word in l) > 0 then return w.kind;
      end if;
    elsif w.target = 'low' then
      if low ~ w.re then return w.kind; end if;
    elsif w.target = 'jamo' then
      if exists (select 1 from unnest(runs) x where position(w.word in x) > 0) then return w.kind; end if;
    end if;
  end loop;
  return null;
end $f$;`;
}

/* ---------- 2) 꾸민 방 모양 검사 ---------- */
function roomBlock(){
  const keys = [...ROOM_KEYS].sort().join(',');   // 코드 순서 (collate "C")
  const enums = Object.entries(ROOM_ENUMS).map(([k, list]) =>
    `  if jsonb_typeof(j->${q(k)}) is distinct from 'string' or not ((j->>${q(k)}) = any (${arr(list)})) then return false; end if;`).join('\n');
  return `-- 꾸민 방 JSON 모양 검사 (js/room-style.js checkRoom 과 같아요) — rooms.data 에 이 모양만 들어가요
create or replace function public.room_ok(j jsonb) returns boolean language plpgsql immutable set search_path = public, pg_temp as $f$
declare p jsonb; ks text;
begin
  if j is null or jsonb_typeof(j) is distinct from 'object' then return false; end if;
  if octet_length(j::text) > 2000 then return false; end if;
  select string_agg(x, ',' order by x collate "C") into ks from jsonb_object_keys(j) x;
  if ks is distinct from ${q(keys)} then return false; end if;
  if (j->'v') is distinct from '${ROOM_V}'::jsonb then return false; end if;
  if jsonb_typeof(j->'fairy') is distinct from 'boolean' then return false; end if;
${enums}
  if jsonb_typeof(j->'props') is distinct from 'array' or jsonb_array_length(j->'props') > ${MAX_PROPS} then return false; end if;
  for p in select value from jsonb_array_elements(j->'props') loop
    if jsonb_typeof(p) is distinct from 'object' then return false; end if;
    select string_agg(x, ',' order by x collate "C") into ks from jsonb_object_keys(p) x;
    if ks is distinct from 'k,r,x,z' then return false; end if;
    if jsonb_typeof(p->'k') is distinct from 'string' or not ((p->>'k') = any (${arr(PROP_IDS)})) then return false; end if;
    if jsonb_typeof(p->'x') is distinct from 'number' or jsonb_typeof(p->'z') is distinct from 'number' or jsonb_typeof(p->'r') is distinct from 'number' then return false; end if;
    if abs((p->>'x')::numeric) > ${SPAN} or abs((p->>'z')::numeric) > ${SPAN} then return false; end if;
    if (p->>'r')::numeric <> trunc((p->>'r')::numeric) or (p->>'r')::numeric < 0 or (p->>'r')::numeric > 7 then return false; end if;
  end loop;
  return true;
end $f$;`;
}

/* ---------- 3) 금지어 목록 ---------- */
function wordsBlock(){
  const rows = ruleList().map(r => '  (' + [q(r.kind), q(r.target), q(r.word), r.re ? q(r.re) : 'null'].join(', ') + ", 'file')");
  return `-- 금지어 (js/chat-rules.js 에서 만들어요 · ${rows.length}개). 관리자 화면에서 넣은 금지어(src='admin')는 그대로 둬요
delete from public.chat_words where src = 'file';
insert into public.chat_words (kind, target, word, re, src) values
${rows.join(',\n')};`;
}

/* ---------- 4) 계정: 숫자 규칙 · 캐릭터 · 신고 이유 · 닉네임 금지 목록 ---------- */
function accountBlock(){
  const conf = { nick_min: ACCOUNT.nickMin, nick_max: ACCOUNT.nickMax, nick_digits: ACCOUNT.nickDigits, pw_min: ACCOUNT.pwMin,
    rename_hours: ACCOUNT.renameHours, signups_per_day: ACCOUNT.signupsPerDay, report_hide: ACCOUNT.reportHide,
    reports_per_day: ACCOUNT.reportsPerDay, pass_hours: ACCOUNT.passHours };
  const lists = { fake_ko: NICK_WORDS.fake.ko, fake_en: NICK_WORDS.fake.en, apps_ko: NICK_WORDS.apps.ko, apps_en: NICK_WORDS.apps.en, bad_ko: NICK_BAD,
    meet_ko: NICK_WORDS.meet.ko, meet_re: NICK_WORDS.meet.re };
  // _ko 는 다듬은 닉네임(영어 소문자·숫자·한글)에 그대로 찾고, _en 은 정규식 낱말로 넣어요 → 모양이 다르면 서버와 브라우저가 달라져요
  //   _re 는 정규식 그대로 (브라우저·PostgreSQL 둘 다 되는 간단한 식만: 글자 · | · ( ) · [ ] · - )
  for (const [k, list] of Object.entries(lists)) for (const w of list)
    if (!(k.endsWith('_en') ? /^[a-z0-9]+$/ : k.endsWith('_re') ? /^[0-9a-z가-힣|()[\]-]+$/ : /^[0-9a-z가-힣]+$/).test(w)) throw new Error('닉네임 금지 목록 ' + k + ' 에 쓸 수 없는 글자: ' + w);
  return `-- 계정 숫자 규칙 (js/account-rules.js ACCOUNT)
create or replace function public.acct_conf(k text) returns int language sql immutable as $f$
  select (${q(JSON.stringify(conf))}::jsonb ->> k)::int
$f$;
-- 캐릭터: 동물 ${ANIMAL_IDS.length}종 × 색 ${AVATAR_COLORS.length}가지 (js/account-rules.js ANIMALS · AVATAR_COLORS)
create or replace function public.avatar_ok(a text, c text) returns boolean language sql immutable as $f$
  select coalesce(a = any (${tarr(ANIMAL_IDS)}) and c = any (${tarr(AVATAR_COLORS)}), false)
$f$;
-- 계정 신고 이유 (js/account-rules.js REPORT_REASONS)
create or replace function public.report_reason_ok(r text) returns boolean language sql immutable as $f$
  select coalesce(r = any (${tarr(REPORT_REASONS.map(x => x[0]))}), false)
$f$;
-- 닉네임 금지 목록 (js/account-rules.js NICK_WORDS · NICK_BAD)
--   fake = 사칭 · apps = 다른 앱 이름 · bad = 닉네임 말장난 / _ko = 들어 있으면 · _en = 영어 낱말로 따로 있으면
create or replace function public.nick_list(k text) returns text[] language sql immutable as $f$
  select case k
${Object.entries(lists).map(([k, list]) => `    when ${q(k)} then ${tarr(list)}`).join('\n')}
    else array[]::text[] end
$f$;`;
}

/* ---------- 5) 코인 숫자 규칙 ---------- */
function coinsBlock(){
  const conf = { gap_sec: COIN.gapSec, attend: COIN.attend, streak_step: COIN.streakStep, streak_max: COIN.streakMax };
  const games = Object.fromEntries(Object.entries(COIN.games).map(([g, v]) => [g, { per: v.per, max: v.max, dur: v.dur, cap: v.cap, min_sec: v.minSec }]));
  for (const g of Object.keys(games)) if (!/^[a-z]+$/.test(g)) throw new Error('게임 이름은 영어 소문자만: ' + g);
  return `-- 코인 숫자 규칙 (js/coin-rules.js COIN)
create or replace function public.coin_conf(k text) returns int language sql immutable as $f$
  select (${q(JSON.stringify(conf))}::jsonb ->> k)::int
$f$;
-- 게임마다: per 점수 몇 점에 1코인 · max 한 판 최대 · dur 게임 시간 · cap 가장 큰 점수 · min_sec 이보다 빨리 끝나면 코인 없음 (없는 게임 = null)
create or replace function public.coin_game(g text, k text) returns int language sql immutable as $f$
  select (${q(JSON.stringify(games))}::jsonb -> g ->> k)::int
$f$;`;
}

/* ---------- 6) 상점 값 · 가질 수 있는 수 · 집 단계 ---------- */
function itemsBlock(){
  const shop = Object.fromEntries(SHOP.map(s => [s.key, { p: s.price, c: s.cap }]));
  for (const k of Object.keys(shop)) if (!/^[a-z0-9:]+$/.test(k) || k.length > 40) throw new Error('상점 열쇠는 영어 소문자·숫자·: 만 (40자까지): ' + k);
  return `-- 상점 (js/room-items.js SHOP · ${SHOP.length}가지) — 값(코인) · 가질 수 있는 수 (팔지 않는 것 = null)
create or replace function public.shop_price(k text) returns int language sql immutable as $f$
  select (${q(JSON.stringify(shop))}::jsonb -> k ->> 'p')::int
$f$;
create or replace function public.shop_cap(k text) returns int language sql immutable as $f$
  select (${q(JSON.stringify(shop))}::jsonb -> k ->> 'c')::int
$f$;
-- 집 단계 (js/room-items.js HOUSE): 그 단계로 넓히는 값 · 꾸미기 아이템 수
create or replace function public.house_price(lv int) returns int language sql immutable as $f$
  select (array[${HOUSE.map(h => h.price).join(', ')}])[lv]
$f$;
create or replace function public.house_max(lv int) returns int language sql immutable as $f$
  select (array[${HOUSE.map(h => h.max).join(', ')}])[lv]
$f$;`;
}

/* ---------- 7) 꾸민 집 v2 모양 검사 ---------- */
function room2Block(){
  const keys = [...ROOM2_KEYS].sort().join(','), keys1 = [...ROOM2_KEYS1].sort().join(',');
  const enums = Object.entries(ROOM2_ENUMS).map(([k, list]) =>
    `  if jsonb_typeof(j->${q(k)}) is distinct from 'string' or not ((j->>${q(k)}) = any (${arr(list)})) then return false; end if;`).join('\n');
  const boxesOf = fn => { const out = []; for (const s of SPACE_IDS) for (let lv = 1; lv <= MAX_LV; lv++) { const b = fn(s, lv); if (b) out.push(`    when ${q(s)} = s and lv = ${lv} then array[${b.join(', ')}]::numeric[]`); } return out.join('\n'); };
  return `-- 아이템 자리 범위 [x0, x1, z0, z1] (js/room-items.js spaceBox · 넓힌 집 g ${ROOM2_G} · 그 단계에 없는 공간 = null)
create or replace function public.space_box(s text, lv int) returns numeric[] language sql immutable as $f$
  select case
${boxesOf(spaceBox)}
    else null end
$f$;
-- 예전 치수 (g 없는 방 · js/room-items.js spaceBox1 · 저장해 둔 예전 방도 그대로 맞아요)
create or replace function public.space_box1(s text, lv int) returns numeric[] language sql immutable as $f$
  select case
${boxesOf(spaceBox1)}
    else null end
$f$;
-- 꾸민 집 v2 JSON 모양 검사 (js/room-items.js checkRoom2 와 같아요)
create or replace function public.room_ok2(j jsonb) returns boolean language plpgsql immutable set search_path = public, pg_temp as $f$
declare p jsonb; ks text; lv int; deco int := 0; bx numeric[]; base jsonb := '{}'::jsonb; k text; n int; x numeric; z numeric; r numeric; g2 boolean;
begin
  if j is null or jsonb_typeof(j) is distinct from 'object' then return false; end if;
  if octet_length(j::text) > ${ROOM2_MAXLEN + 3000} then return false; end if;
  select string_agg(t, ',' order by t collate "C") into ks from jsonb_object_keys(j) t;
  g2 := j ? 'g';
  if ks is distinct from (case when g2 then ${q(keys)} else ${q(keys1)} end) then return false; end if;
  if g2 and (j->'g') is distinct from '${ROOM2_G}'::jsonb then return false; end if;
  if (j->'v') is distinct from '${ROOM2_V}'::jsonb then return false; end if;
  if jsonb_typeof(j->'lv') is distinct from 'number' or (j->>'lv')::numeric not in (${HOUSE.map(h => h.lv).join(', ')}) then return false; end if;
  lv := (j->>'lv')::numeric::int;
  if jsonb_typeof(j->'fairy') is distinct from 'boolean' then return false; end if;
${enums}
  if jsonb_typeof(j->'items') is distinct from 'array' then return false; end if;
  for p in select value from jsonb_array_elements(j->'items') loop
    if jsonb_typeof(p) is distinct from 'object' then return false; end if;
    select string_agg(t, ',' order by t collate "C") into ks from jsonb_object_keys(p) t;
    if ks is distinct from 'c,k,r,s,x,z' then return false; end if;
    if jsonb_typeof(p->'k') is distinct from 'string' or jsonb_typeof(p->'s') is distinct from 'string' or jsonb_typeof(p->'c') is distinct from 'string' then return false; end if;
    if jsonb_typeof(p->'x') is distinct from 'number' or jsonb_typeof(p->'z') is distinct from 'number' or jsonb_typeof(p->'r') is distinct from 'number' then return false; end if;
    k := p->>'k'; x := (p->>'x')::numeric; z := (p->>'z')::numeric; r := (p->>'r')::numeric;
    if not (k = any (${arr(ITEM_IDS)})) then return false; end if;
    if not ((p->>'c') = '' or (p->>'c') = any (${arr(ITEM_COLORS)})) then return false; end if;
    if r <> trunc(r) or r < 0 or r > 7 then return false; end if;
    bx := case when g2 then public.space_box(p->>'s', lv) else public.space_box1(p->>'s', lv) end;
    if bx is null or x < bx[1] or x > bx[2] or z < bx[3] or z > bx[4] then return false; end if;
    if k = any (${arr(BASE_IDS)}) then
      n := coalesce((base->>k)::int, 0) + 1;
      if n > ${BASE_MAX} then return false; end if;
      base := base || jsonb_build_object(k, n);
    else
      deco := deco + 1;
    end if;
  end loop;
  if deco > public.house_max(lv) then return false; end if;
  return true;
end $f$;`;
}

/* ---------- 경제 (004) ---------- */
function econBlock(){
  const E = ECON, A = E.arcade, M = E.market;
  const conf = { visit_coin: E.visit.coin, like_give: E.like.give, like_get: E.like.get,
    rent_base: E.rent.base, rent_per_lv: E.rent.perLv, pickup_n: E.pickup.n, pickup_coin: E.pickup.coin, sell_pct: E.sell, quests_per_day: E.questsPerDay,
    market_min: M.min, market_max: M.max, market_fee: M.fee, market_list: M.maxList, market_days: M.days, market_buys: M.buysPerDay,
    arcade_on: A.on ? 1 : 0, arcade_min: A.minBet, arcade_max: A.maxBet, arcade_day: A.dayBet, arcade_plays: A.dayPlays };
  const quests = Object.fromEntries(E.quests.map(q => [q.id, { kind: q.kind, n: q.n, coin: q.coin }]));
  const games = { coin: { pay: E.games.coin.pay }, slot: { table: E.games.slot.table, icons: E.games.slot.icons }, wheel: { slots: E.games.wheel.slots } };
  return `-- 경제 숫자 규칙 (js/econ-rules.js ECON)
create or replace function public.econ_conf(k text) returns int language sql immutable as $f$
  select (${q(JSON.stringify(conf))}::jsonb ->> k)::int
$f$;
-- 오늘의 일거리 (순서 그대로 · 받은 일거리 비트도 이 순서)
create or replace function public.econ_quest_ids() returns text[] language sql immutable as $f$
  select ${tarr(E.quests.map(x => x.id))}
$f$;
create or replace function public.econ_quest(id text) returns jsonb language sql immutable as $f$
  select ${q(JSON.stringify(quests))}::jsonb -> id
$f$;
-- 🎰 오락실 게임 (동전 배율 · 슬롯 표[1000번 중, 배%, 종류] · 룰렛 칸 배%)
create or replace function public.econ_game(g text) returns jsonb language sql immutable as $f$
  select ${q(JSON.stringify(games))}::jsonb -> g
$f$;`;
}

/* ---------- 거래 · 선물 (005) ---------- */
function tradeBlock(){
  const T = ECON.trade, G = ECON.gift;
  const conf = { max_items: T.maxItems, max_coins: T.maxCoins, fair: T.fair, open: T.open, per_day: T.perDay, send_per_day: T.sendPerDay, hours: T.hours, gift_max: G.max, gift_reason: G.reasonMax };
  return `-- 거래·선물 숫자 규칙 (js/econ-rules.js ECON.trade · ECON.gift)
create or replace function public.trade_conf(k text) returns int language sql immutable as $f$
  select (${q(JSON.stringify(conf))}::jsonb ->> k)::int
$f$;`;
}

const FILES = {
  'schema.sql': { chat: chatBlock, room: roomBlock, words: wordsBlock },
  '002_accounts.sql': { account: accountBlock },
  '003_coins.sql': { coins: coinsBlock, items: itemsBlock, room2: room2Block },
  '004_economy.sql': { econ: econBlock },
  '005_trade.sql': { trade: tradeBlock }
};
const check = process.argv.includes('--check');
let bad = 0;
for (const [file, blocks] of Object.entries(FILES)) {
  const path = join(root, 'supabase', file);
  const src = readFileSync(path, 'utf8');
  let out = src;
  for (const [name, make] of Object.entries(blocks)) {
    const a = `-- ▼ 자동 생성 (npm run sql): ${name}`, b = `-- ▲ 자동 생성 끝: ${name}`;
    const i = out.indexOf(a), j = out.indexOf(b);
    if (i < 0 || j < i) throw new Error(file + ' 에 ' + name + ' 자리 표시가 없어요');
    out = out.slice(0, i + a.length) + '\n' + make() + '\n' + out.slice(j);
  }
  if (check) {
    if (out !== src) { console.error('❌ supabase/' + file + ' 이 규칙 파일(js/)과 달라요 → npm run sql'); bad++; }
    else console.log('✅ ' + file + ' 이 규칙 파일과 같아요');
  } else {
    if (out !== src) writeFileSync(path, out);
    console.log(out === src ? file + ' 그대로 (바뀐 것 없음)' : '✅ supabase/' + file + ' 새로 만들었어요 → Supabase SQL 창에 통째로 다시 붙여넣어 주세요');
  }
}

// 한 번에 붙여넣기용: 파일 7개를 순서대로 이어 붙인 것을 반씩 두 개로 (하나는 SQL 창에 너무 길어요)
//   all-1.sql = schema → 002 · all-2.sql = 003 → 004 → 005 → 006 → 007 (1 다음에 2)
// 파일마다 다시 붙여도 데이터가 그대로라 몇 번을 돌려도 같아요
const PARTS = { 'all-1.sql': ['schema.sql', '002_accounts.sql'], 'all-2.sql': ['003_coins.sql', '004_economy.sql', '005_trade.sql', '006_office.sql', '007_doorlock.sql'] };
Object.entries(PARTS).forEach(([name, files], k) => {
  const all = '-- 랜선아파트 Supabase ' + (k + 1) + '/2 (자동 생성 · npm run sql) — all-1.sql 을 먼저, 그다음 all-2.sql 을 SQL 창에 통째로 붙여넣고 Run\n' +
    '-- 고칠 때는 이 파일이 아니라 아래 원래 파일을 고치고 npm run sql 로 다시 만들어요 · 몇 번을 다시 붙여도 글·방·계정·코인 기록은 그대로예요\n' +
    '-- 이 파일에 든 것: ' + files.join(' → ') + '\n\n' +
    files.map(f => '-- ==================== ' + f + ' ====================\n' + readFileSync(join(root, 'supabase', f), 'utf8').replace(/\s*$/, '\n')).join('\n');
  const path = join(root, 'supabase', name);
  let src = ''; try { src = readFileSync(path, 'utf8'); } catch {}
  if (check) {
    if (all !== src) { console.error('❌ supabase/' + name + ' 이 원래 파일들과 달라요 → npm run sql'); bad++; }
    else console.log('✅ ' + name + ' 이 원래 파일을 이은 것과 같아요');
  } else {
    if (all !== src) writeFileSync(path, all);
    console.log(all === src ? name + ' 그대로 (바뀐 것 없음)' : '✅ supabase/' + name + ' 새로 만들었어요 → Supabase SQL 창에 all-1 → all-2 순서로 붙여넣어 주세요');
  }
});
if (bad) process.exit(1);
