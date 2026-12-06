// supabase/schema.sql 의 '자동 생성' 부분을 새로 만들어요 (금지어 js/chat-rules.js · 꾸미기 목록 js/room-style.js 를 고친 뒤)
// 사용법: npm run sql   → 그다음 Supabase SQL 창에 schema.sql 을 통째로 다시 붙여넣기 (글·방·인증 기록은 안 지워져요)
//         npm run sql -- --check   → 바꿀 게 있는지만 확인 (테스트에서 써요)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAT, NORM, PAT, KIND_ORDER, EXCEPT, ruleList } from '../js/chat-rules.js';
import { ROOM_KEYS, ROOM_ENUMS, PROP_IDS, MAX_PROPS, SPAN, ROOM_V } from '../js/room-style.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(root, 'supabase', 'schema.sql');
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const arr = list => 'array[' + list.map(q).join(', ') + ']';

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

const BLOCKS = { chat: chatBlock, room: roomBlock, words: wordsBlock };
const src = readFileSync(FILE, 'utf8');
let out = src;
for (const [name, make] of Object.entries(BLOCKS)) {
  const a = `-- ▼ 자동 생성 (npm run sql): ${name}`, b = `-- ▲ 자동 생성 끝: ${name}`;
  const i = out.indexOf(a), j = out.indexOf(b);
  if (i < 0 || j < i) throw new Error('schema.sql 에 ' + name + ' 자리 표시가 없어요');
  out = out.slice(0, i + a.length) + '\n' + make() + '\n' + out.slice(j);
}
if (process.argv.includes('--check')) {
  if (out !== src) { console.error('❌ supabase/schema.sql 이 금지어·꾸미기 목록과 달라요 → npm run sql'); process.exit(1); }
  console.log('✅ schema.sql 이 목록과 같아요');
} else {
  writeFileSync(FILE, out);
  console.log(out === src ? 'schema.sql 그대로 (바뀐 것 없음)' : '✅ supabase/schema.sql 새로 만들었어요 → Supabase SQL 창에 통째로 다시 붙여넣어 주세요');
}
