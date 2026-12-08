-- 랜선아파트 Supabase 전체 (자동 생성 · npm run sql) — 이 파일 하나만 SQL 창에 통째로 붙여넣고 Run 하면 돼요
-- 고칠 때는 이 파일이 아니라 아래 원래 파일을 고치고 npm run sql 로 다시 만들어요 · 몇 번을 다시 붙여도 글·방·계정·코인 기록은 그대로예요
-- 순서: schema.sql → 002_accounts.sql → 003_coins.sql → 004_economy.sql → 005_trade.sql → 006_office.sql → 007_doorlock.sql

-- ==================== schema.sql ====================
-- 🏢 랜선아파트 Supabase 설정 — 동네 수다(채팅) · 내 방 인증 · 내 방 꾸미기 · 게임 기록 저장
--
-- 쓰는 법: Supabase 대시보드 → SQL Editor → New query → 이 파일 전체를 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 테이블·글·방·인증 기록은 그대로 두고, 함수·규칙·금지어만 새로 고쳐요.
--   · 금지어(js/chat-rules.js)·꾸미기 목록(js/room-style.js)을 고쳤으면 먼저 `npm run sql` → 아래 '자동 생성' 부분이 바뀌어요.
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 안전 설계 (주민 중 초·중학생이 많아요)
--   · 모든 쓰기는 RLS(행 보안)나 아래 함수(RPC)로만. 브라우저는 anon 키 + 익명 로그인(기기마다 한 사람)
--   · 인증(내 방이에요): 인스타 댓글로만 확인 → GitHub Actions(-lanseon-inbox, service_role)가 owners 에 적어요
--   · 채팅 쓰기: 인증한 주민만 · 80자 · 10초에 1번 · 하루 100번 · 밤 12시~아침 7시(한국) 쉬기 · 24시간 뒤 지워짐
--   · 금지어 검사는 서버(chat_check)가 기준. 서로 다른 인증 주민 3명이 신고하면 숨김 + 24시간 금지, 3번 쌓이면 영구 금지
--   · 게임 기록(점수·미션·간식 뽑기)은 계정 로그인(익명 아님)일 때만 saves 에 · save_sync 함수로만 읽고 써요 (개인정보 없음)

-- ============================================================================================
-- 1. 검사 함수 (자동 생성 — 손으로 고치지 말고 js/chat-rules.js · js/room-style.js 를 고친 뒤 npm run sql)
-- ============================================================================================
-- ▼ 자동 생성 (npm run sql): room
-- 꾸민 방 JSON 모양 검사 (js/room-style.js checkRoom 과 같아요) — rooms.data 에 이 모양만 들어가요
create or replace function public.room_ok(j jsonb) returns boolean language plpgsql immutable set search_path = public, pg_temp as $f$
declare p jsonb; ks text;
begin
  if j is null or jsonb_typeof(j) is distinct from 'object' then return false; end if;
  if octet_length(j::text) > 2000 then return false; end if;
  select string_agg(x, ',' order by x collate "C") into ks from jsonb_object_keys(j) x;
  if ks is distinct from 'bed,curtain,fairy,fairyc,floor,floorc,lamp,paper,props,rug,rugc,v,wall,win,winc' then return false; end if;
  if (j->'v') is distinct from '1'::jsonb then return false; end if;
  if jsonb_typeof(j->'fairy') is distinct from 'boolean' then return false; end if;
  if jsonb_typeof(j->'paper') is distinct from 'string' or not ((j->>'paper') = any (array['plaster', 'stripe', 'diamond', 'wainscot'])) then return false; end if;
  if jsonb_typeof(j->'floor') is distinct from 'string' or not ((j->>'floor') = any (array['wood', 'tile', 'carpet'])) then return false; end if;
  if jsonb_typeof(j->'rug') is distinct from 'string' or not ((j->>'rug') = any (array['round', 'rect', 'none'])) then return false; end if;
  if jsonb_typeof(j->'win') is distinct from 'string' or not ((j->>'win') = any (array['none', 'ribbon', 'star', 'heart', 'wreath'])) then return false; end if;
  if jsonb_typeof(j->'wall') is distinct from 'string' or not ((j->>'wall') = any (array['cream', 'mold', 'pale', 'peach', 'coral', 'gold', 'plum', 'lilac', 'indigo', 'green', 'lg', 'blue', 'gray'])) then return false; end if;
  if jsonb_typeof(j->'floorc') is distinct from 'string' or not ((j->>'floorc') = any (array['brown', 'mold', 'cream', 'gray', 'lilac', 'coral', 'peach', 'plum', 'green', 'indigo', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'rugc') is distinct from 'string' or not ((j->>'rugc') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'lilac', 'lg', 'indigo', 'pale', 'peach', 'blue', 'cream'])) then return false; end if;
  if jsonb_typeof(j->'bed') is distinct from 'string' or not ((j->>'bed') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'indigo', 'lilac', 'peach', 'lg', 'pale', 'blue', 'cream', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'curtain') is distinct from 'string' or not ((j->>'curtain') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'indigo', 'lilac', 'peach', 'lg', 'pale', 'blue', 'cream', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'fairyc') is distinct from 'string' or not ((j->>'fairyc') = any (array['mix', 'gold', 'pale', 'peach', 'coral', 'orange', 'blue', 'lilac', 'lg'])) then return false; end if;
  if jsonb_typeof(j->'lamp') is distinct from 'string' or not ((j->>'lamp') = any (array['warm', 'warm2', 'gold', 'pale', 'peach', 'coral', 'blue', 'lilac'])) then return false; end if;
  if jsonb_typeof(j->'winc') is distinct from 'string' or not ((j->>'winc') = any (array['coral', 'gold', 'orange', 'pale', 'plum', 'blue', 'lg', 'cream'])) then return false; end if;
  if jsonb_typeof(j->'props') is distinct from 'array' or jsonb_array_length(j->'props') > 8 then return false; end if;
  for p in select value from jsonb_array_elements(j->'props') loop
    if jsonb_typeof(p) is distinct from 'object' then return false; end if;
    select string_agg(x, ',' order by x collate "C") into ks from jsonb_object_keys(p) x;
    if ks is distinct from 'k,r,x,z' then return false; end if;
    if jsonb_typeof(p->'k') is distinct from 'string' or not ((p->>'k') = any (array['laptop', 'office', 'books', 'chalkboard', 'backpack:school', 'mortarboard', 'telescope', 'microscope', 'guitar', 'piano', 'drums', 'violin', 'violin:sax', 'mic', 'headphones', 'disco', 'easel', 'camera', 'camera:video', 'game', 'tv', 'boardgame', 'yarn', 'fandom', 'goods', 'plushpile', 'teddy', 'vanity', 'rack', 'bags', 'tent', 'fishing', 'bicycle', 'bicycle:moto', 'board', 'board:snow', 'ball', 'ball:basket', 'ball:base', 'ball:volley', 'ball:tennis', 'ball:golf', 'ball:bowl', 'dumbbell', 'treadmill', 'yoga', 'punch', 'dojang', 'backpack', 'suitcase', 'cat', 'dog', 'fishtank', 'pony', 'plant', 'plant:wheat', 'flowers', 'candles', 'coffee', 'coffee:tea', 'coffee:bubble', 'cake', 'cooking', 'tangerine', 'mintchoco', 'medical', 'medical:tooth', 'parcels', 'toolbox'])) then return false; end if;
    if jsonb_typeof(p->'x') is distinct from 'number' or jsonb_typeof(p->'z') is distinct from 'number' or jsonb_typeof(p->'r') is distinct from 'number' then return false; end if;
    if abs((p->>'x')::numeric) > 1.8 or abs((p->>'z')::numeric) > 1.8 then return false; end if;
    if (p->>'r')::numeric <> trunc((p->>'r')::numeric) or (p->>'r')::numeric < 0 or (p->>'r')::numeric > 7 then return false; end if;
  end loop;
  return true;
end $f$;
-- ▲ 자동 생성 끝: room

-- ============================================================================================
-- 2. 테이블
-- ============================================================================================
-- 기기(익명 로그인 uid) ↔ 인증한 인스타 아이디. 다른 기기에선 다시 인증해요. 관리자는 role = 'admin'
create table if not exists public.owners (
  uid uuid primary key references auth.users (id) on delete cascade,
  handle text check (handle is null or handle ~ '^[a-z0-9._]{1,30}$'),
  role text not null default 'resident' check (role in ('resident', 'admin')),
  verified_at timestamptz,
  rules_at timestamptz,                       -- 채팅 규칙 카드 '확인'을 누른 때
  created_at timestamptz not null default now()
);
create index if not exists owners_handle_idx on public.owners (handle);

-- 인증 요청: 숫자 4자리 코드 · 30분 만료 · 같은 기기는 30분에 3번까지
create table if not exists public.verify_requests (
  id bigint generated always as identity primary key,
  uid uuid not null references auth.users (id) on delete cascade,
  handle text not null check (handle ~ '^[a-z0-9._]{1,30}$'),
  code text not null check (code ~ '^[0-9]{4}$'),
  status text not null default 'pending' check (status in ('pending', 'done', 'failed', 'expired')),
  reason text,
  comment_id text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes',
  checked_at timestamptz
);
create index if not exists verify_pending_idx on public.verify_requests (status, expires_at);
create index if not exists verify_uid_idx on public.verify_requests (uid, created_at desc);

-- 꾸민 방 (아이디마다 JSON 하나). 모양은 room_ok 가 검사해요
create table if not exists public.rooms (
  handle text primary key check (handle ~ '^[a-z0-9._]{1,30}$'),
  data jsonb not null constraint rooms_data_ok check (public.room_ok(data)),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- ☁️ 게임 기록 (계정마다 하나 · 익명 로그인은 저장 안 해요). 모양은 save_clean 이 정리해요 (js/save-data.js 와 같아요)
create table if not exists public.saves (
  uid uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 동네 수다 (단지 전체 열린 채팅방 하나)
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  handle text not null,
  body text not null check (char_length(body) between 1 and 80),
  created_at timestamptz not null default now(),
  hidden boolean not null default false,
  hidden_reason text
);
create index if not exists chat_time_idx on public.chat_messages (created_at desc);
create index if not exists chat_handle_idx on public.chat_messages (handle, created_at desc);

-- 숨긴 메시지 번호 (화면에서 바로 지우라고 실시간으로 알려요)
create table if not exists public.chat_hidden (
  id bigint primary key,
  at timestamptz not null default now()
);

-- 채팅 전체 잠금 스위치 (관리자)
create table if not exists public.chat_settings (
  id int primary key default 1 check (id = 1),
  locked boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.chat_settings (id) values (1) on conflict (id) do nothing;

-- 채팅 금지 (아이디 기준 · until = 'infinity' 이면 영구)
create table if not exists public.chat_bans (
  handle text primary key,
  until timestamptz not null,
  strikes int not null default 0,
  reason text,
  updated_at timestamptz not null default now()
);

-- 신고 (메시지가 지워져도 앞부분과 아이디는 남겨서 관리자·Issue 알림에 써요)
create table if not exists public.chat_reports (
  id bigint generated always as identity primary key,
  message_id bigint references public.chat_messages (id) on delete set null,
  reporter uuid not null,
  reporter_handle text,                        -- 인증한 주민이면 아이디 (숨김 기준은 서로 다른 인증 주민 3명)
  target_handle text not null,
  body_snip text not null,
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  unique (message_id, reporter)
);
create index if not exists chat_reports_new_idx on public.chat_reports (notified_at, created_at);

-- 금지어 (src = 'file' 은 js/chat-rules.js 에서 · 'admin' 은 관리자 화면에서)
create table if not exists public.chat_words (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('contact', 'meet', 'harm', 'bad')),
  target text not null check (target in ('n', 'low', 'jamo')),
  word text not null,
  re text,
  src text not null default 'admin' check (src in ('file', 'admin')),
  created_at timestamptz not null default now()
);
create unique index if not exists chat_words_uniq on public.chat_words (src, target, word);

-- 인박스(GitHub Actions)가 쓰는 작은 메모 (신고 알림을 보낸 날 등) — service_role 만
create table if not exists public.inbox_state (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);

-- ============================================================================================
-- 3. 채팅 검사 함수 (자동 생성)
-- ============================================================================================
-- ▼ 자동 생성 (npm run sql): chat
-- 채팅 숫자 규칙 (js/chat-rules.js CHAT)
create or replace function public.chat_conf(k text) returns int language sql immutable as $f$
  select ('{"maxlen":80,"gap":10,"perday":100,"keep_hours":24,"quiet_from":0,"quiet_to":7,"hide_at":3,"ban_hours":24,"strikes":3,"digits":9}'::jsonb ->> k)::int
$f$;

-- 한 줄로 (줄바꿈·탭 → 띄어쓰기, 안 보이는 글자 빼기)
create or replace function public.chat_line(p text) returns text language sql immutable as $f$
  select btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[\r\n\t]+', ' ', 'g'), '[\u200b-\u200f\u2060\ufeff]', '', 'g'))
$f$;
-- 소문자 + 전각·동그라미 숫자 → 보통 글자 + 띄어쓰기 한 칸 (js/chat-rules.js lowOf)
create or replace function public.chat_low(p text) returns text language sql immutable as $f$
  select regexp_replace(lower(translate(public.chat_line(p), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ①②③④⑤⑥⑦⑧⑨⓪❶❷❸❹❺❻❼❽❾', '0123456789abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz1234567890123456789')), '\s+', ' ', 'g')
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
  n := replace(n, '시발점', '');
  n := replace(n, '시발역', '');
  n := replace(n, '디코딩', '');
  n := replace(n, '디코더', '');
  l := regexp_replace(n, '[0-9]', '', 'g');
  k := translate(n, '공영일이삼사오육륙칠팔구', '001234566789');
  if n ~ '[0-9]{6,}' or char_length(regexp_replace(n, '[^0-9]', '', 'g')) >= public.chat_conf('digits') or k ~ '[0-9]{7,}' then return 'number'; end if;
  if t ~ '[@＠﹫]' then return 'tag'; end if;
  if low ~ '[a-z0-9-]+ ?[.。．] ?(com|net|org|kr|io|me|ly|gg|co|xyz|link|site|app|shop|tv|be|gl|to|cc|im|so|page|store|kakao)([^a-z]|$)' or n ~ '(http|www)' then return 'link'; end if;
  if t ~ '(ㅗ|🖕)' then return 'bad'; end if;
  if n ~ '[0-9]{1,2}(살|년생)' or low ~ '[가-힣]{2,}(초등학교|중학교|고등학교|여중|여고|남중|남고)' then return 'meet'; end if;
  runs := array(select (regexp_matches(n, '[ㄱ-ㅎ]+', 'g'))[1]);
  for w in select c.kind, c.target, c.word, c.re from public.chat_words c
           order by case c.kind when 'contact' then 1 when 'meet' then 2 when 'harm' then 3 when 'bad' then 4 else 9 end, c.src desc, c.id loop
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
end $f$;
-- ▲ 자동 생성 끝: chat

-- ============================================================================================
-- 4. 도우미 함수
-- ============================================================================================
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as $f$
  select exists (select 1 from public.owners where uid = auth.uid() and role = 'admin')
$f$;
create or replace function public.owns(h text) returns boolean language sql stable security definer set search_path = public, pg_temp as $f$
  select exists (select 1 from public.owners where uid = auth.uid() and handle = h)
$f$;
create or replace function public.j(ok boolean, err text default null) returns jsonb language sql immutable as $f$
  select case when err is null then jsonb_build_object('ok', ok) else jsonb_build_object('ok', ok, 'err', err) end
$f$;
-- 영구 금지('infinity')는 null 로 바꿔서 돌려줘요 (JSON 에 'infinity' 글자가 안 나오게)
create or replace function public.ts(t timestamptz) returns timestamptz language sql immutable as $f$
  select case when t = 'infinity'::timestamptz then null else t end
$f$;

-- 오래된 것 지우기 (메시지 24시간 · 신고 30일 · 인증 요청 7일)
create or replace function public.chat_cleanup() returns void language sql volatile security definer set search_path = public, pg_temp as $f$
  delete from public.chat_messages where created_at < now() - make_interval(hours => public.chat_conf('keep_hours'));
  delete from public.chat_hidden where at < now() - interval '2 days';
  delete from public.chat_reports where created_at < now() - interval '30 days';
  delete from public.verify_requests where created_at < now() - interval '7 days';
$f$;

-- 꾸민 방: 저장할 때 누가·언제 (2초에 한 번까지)
create or replace function public.rooms_touch() returns trigger language plpgsql as $f$
begin
  if tg_op = 'UPDATE' and old.updated_at > now() - interval '2 seconds' and auth.uid() is not null then
    raise exception 'slow' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $f$;
drop trigger if exists rooms_touch on public.rooms;
create trigger rooms_touch before insert or update on public.rooms for each row execute function public.rooms_touch();

-- ☁️ 게임 기록 모양 정리 (js/save-data.js cleanSave 와 같아요) — 모르는 칸은 버리고 숫자는 범위 안으로
--    { v: 1, best: { parcel·recycle·cats: 점수 1~100000 }, clear: { 같은 게임: 처음 깬 때(ms) }, snack: { d: 'YYYY-M-D', i: 0~99 } | null }
create or replace function public.save_clean(j jsonb) returns jsonb language plpgsql immutable set search_path = public, pg_temp as $f$
declare b jsonb := '{}'; c jsonb := '{}'; s jsonb := 'null'; g text; x jsonb; n numeric;
begin
  if j is not null and jsonb_typeof(j) = 'object' then
    foreach g in array array['parcel', 'recycle', 'cats'] loop
      x := case when jsonb_typeof(j -> 'best') = 'object' then j -> 'best' -> g end;
      if jsonb_typeof(x) = 'number' then n := floor(x::text::numeric); if n > 0 then b := b || jsonb_build_object(g, least(n, 100000)::bigint); end if; end if;
      x := case when jsonb_typeof(j -> 'clear') = 'object' then j -> 'clear' -> g end;
      if jsonb_typeof(x) = 'number' then n := floor(x::text::numeric); if n > 0 and n <= 4102444800000 then c := c || jsonb_build_object(g, n::bigint); end if; end if;
    end loop;
    x := j -> 'snack';
    if jsonb_typeof(x) = 'object' and jsonb_typeof(x -> 'd') = 'string' and jsonb_typeof(x -> 'i') = 'number'
       and (x ->> 'd') ~ '^[0-9]{4}-(0?[1-9]|1[0-2])-(0?[1-9]|[12][0-9]|3[01])$' then
      n := (x ->> 'i')::numeric;
      if n = floor(n) and n >= 0 and n <= 99 then s := jsonb_build_object('d', x ->> 'd', 'i', n::int); end if;
    end if;
  end if;
  return jsonb_build_object('v', 1, 'best', b, 'clear', c, 'snack', s);
end $f$;

-- 두 기록 합치기 (js/save-data.js mergeSave 와 같아요): 최고 점수는 큰 쪽 · 클리어는 먼저 깬 때 · 간식은 더 최근 날짜 (같은 날이면 a = 서버 쪽)
create or replace function public.save_merge(a jsonb, b jsonb) returns jsonb language plpgsql immutable set search_path = public, pg_temp as $f$
declare x jsonb := public.save_clean(a); y jsonb := public.save_clean(b); bo jsonb := '{}'; co jsonb := '{}'; s jsonb; g text; v bigint; dx text; dy text;
begin
  foreach g in array array['parcel', 'recycle', 'cats'] loop
    v := greatest(coalesce((x -> 'best' ->> g)::bigint, 0), coalesce((y -> 'best' ->> g)::bigint, 0));
    if v > 0 then bo := bo || jsonb_build_object(g, v); end if;
    v := least((x -> 'clear' ->> g)::bigint, (y -> 'clear' ->> g)::bigint);   -- least 는 비어 있는 쪽을 빼고 골라요
    if v is not null then co := co || jsonb_build_object(g, v); end if;
  end loop;
  if jsonb_typeof(x -> 'snack') <> 'object' then s := y -> 'snack';
  elsif jsonb_typeof(y -> 'snack') <> 'object' then s := x -> 'snack';
  else
    dx := x -> 'snack' ->> 'd'; dy := y -> 'snack' ->> 'd';
    s := case when split_part(dy, '-', 1)::int * 10000 + split_part(dy, '-', 2)::int * 100 + split_part(dy, '-', 3)::int
                 > split_part(dx, '-', 1)::int * 10000 + split_part(dx, '-', 2)::int * 100 + split_part(dx, '-', 3)::int
              then y -> 'snack' else x -> 'snack' end;
  end if;
  return jsonb_build_object('v', 1, 'best', bo, 'clear', co, 'snack', s);
end $f$;

-- ============================================================================================
-- 5. RLS (행 보안) — 읽기 규칙. 쓰기는 꾸민 방(주인만)을 빼면 전부 아래 함수로만
-- ============================================================================================
alter table public.owners enable row level security;
alter table public.verify_requests enable row level security;
alter table public.rooms enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_hidden enable row level security;
alter table public.chat_settings enable row level security;
alter table public.chat_bans enable row level security;
alter table public.chat_reports enable row level security;
alter table public.chat_words enable row level security;
alter table public.inbox_state enable row level security;
alter table public.saves enable row level security;   -- 정책 없음 = 브라우저가 직접 못 읽고 못 써요 (save_sync 로만)

-- 내 기기 줄만 (관리자는 다)
drop policy if exists owners_read on public.owners;
create policy owners_read on public.owners for select to authenticated using (uid = auth.uid() or public.is_admin());
-- 내 인증 요청만
drop policy if exists verify_read on public.verify_requests;
create policy verify_read on public.verify_requests for select to authenticated using (uid = auth.uid());
-- 꾸민 방: 누구나 보고, owners 에 그 아이디의 주인으로 적힌 기기만 고쳐요
drop policy if exists rooms_read on public.rooms;
create policy rooms_read on public.rooms for select to anon, authenticated using (true);
drop policy if exists rooms_insert on public.rooms;
create policy rooms_insert on public.rooms for insert to authenticated with check (public.owns(handle));
drop policy if exists rooms_update on public.rooms;
create policy rooms_update on public.rooms for update to authenticated using (public.owns(handle)) with check (public.owns(handle));
drop policy if exists rooms_delete on public.rooms;
create policy rooms_delete on public.rooms for delete to authenticated using (public.owns(handle));
-- 채팅: 누구나 읽기 (숨긴 것·24시간 지난 것은 안 보여요, 관리자는 다)
drop policy if exists chat_read on public.chat_messages;
create policy chat_read on public.chat_messages for select to anon, authenticated
  using ((not hidden and created_at > now() - make_interval(hours => public.chat_conf('keep_hours'))) or public.is_admin());
drop policy if exists chat_hidden_read on public.chat_hidden;
create policy chat_hidden_read on public.chat_hidden for select to anon, authenticated using (true);
drop policy if exists chat_settings_read on public.chat_settings;
create policy chat_settings_read on public.chat_settings for select to anon, authenticated using (true);
-- 금지·신고·금지어: 관리자만 읽기
drop policy if exists chat_bans_read on public.chat_bans;
create policy chat_bans_read on public.chat_bans for select to authenticated using (public.is_admin());
drop policy if exists chat_reports_read on public.chat_reports;
create policy chat_reports_read on public.chat_reports for select to authenticated using (public.is_admin());
drop policy if exists chat_words_read on public.chat_words;
create policy chat_words_read on public.chat_words for select to authenticated using (public.is_admin());
-- inbox_state: 정책 없음 = anon·authenticated 는 아무것도 못 봐요 (service_role 만)

-- ============================================================================================
-- 6. 주민 함수 (브라우저에서 부르는 RPC)
-- ============================================================================================
-- 내 상태: 인증 아이디 · 관리자 · 채팅 규칙 확인 · 금지 · 잠금
create or replace function public.my_status() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare o public.owners; b public.chat_bans; lk boolean;
begin
  select locked into lk from public.chat_settings where id = 1;
  if auth.uid() is null then return jsonb_build_object('uid', null, 'locked', coalesce(lk, false)); end if;
  select * into o from public.owners where uid = auth.uid();
  if o.handle is not null then select * into b from public.chat_bans where handle = o.handle and until > now(); end if;
  return jsonb_build_object('uid', auth.uid(), 'handle', o.handle, 'admin', coalesce(o.role = 'admin', false), 'rules', o.rules_at is not null,
    'banned', b.handle is not null, 'until', public.ts(b.until), 'forever', coalesce(b.until = 'infinity'::timestamptz, false), 'locked', coalesce(lk, false));
end $f$;

-- 인증한 아이디 목록 (방 이름표 ✅)
create or replace function public.verified_handles() returns setof text language sql stable security definer set search_path = public, pg_temp as $f$
  select distinct handle from public.owners where handle is not null order by 1
$f$;

-- ✋ 내 방이에요 → 숫자 4자리 코드 (30분 만료 · 같은 기기는 30분에 3번까지 · 새로 받으면 앞 코드는 끝)
create or replace function public.request_verify(p_handle text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); h text; n int; first_at timestamptz; c text; tries int := 0; r public.verify_requests;
begin
  if me is null then return public.j(false, 'login'); end if;
  h := lower(regexp_replace(btrim(coalesce(p_handle, '')), '^@+', ''));
  if h !~ '^[a-z0-9._]{1,30}$' then return public.j(false, 'handle'); end if;
  perform pg_advisory_xact_lock(hashtext('verify|' || me::text));
  if exists (select 1 from public.owners where uid = me and handle = h) then
    return jsonb_build_object('ok', true, 'already', true, 'handle', h);
  end if;
  select count(*), min(created_at) into n, first_at from public.verify_requests where uid = me and created_at > now() - interval '30 minutes';
  if n >= 3 then return jsonb_build_object('ok', false, 'err', 'rate', 'retry_at', first_at + interval '30 minutes'); end if;
  update public.verify_requests set status = 'failed', reason = '새 코드를 받아서 이 코드는 끝났어요', checked_at = now()
    where uid = me and status = 'pending';
  loop
    c := lpad((1000 + floor(random() * 9000))::int::text, 4, '0');
    exit when tries > 30 or not exists (select 1 from public.verify_requests where handle = h and code = c and status = 'pending');
    tries := tries + 1;
  end loop;
  insert into public.verify_requests (uid, handle, code) values (me, h, c) returning * into r;
  return jsonb_build_object('ok', true, 'id', r.id, 'handle', h, 'code', r.code, 'created_at', r.created_at, 'expires_at', r.expires_at);
end $f$;

-- 채팅 규칙 카드 '확인'
create or replace function public.accept_chat_rules() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  update public.owners set rules_at = coalesce(rules_at, now()) where uid = auth.uid();
  return public.j(found, case when found then null else 'verify' end);
end $f$;

-- 💬 보내기 (서버 검사가 기준)
create or replace function public.send_chat(p_body text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); o public.owners; b timestamptz; t text; k text; last_at timestamptz; cnt int; kh int; m public.chat_messages;
begin
  if me is null then return public.j(false, 'login'); end if;
  select * into o from public.owners where uid = me;
  if o.handle is null then return public.j(false, 'verify'); end if;
  if o.rules_at is null then return public.j(false, 'rules'); end if;
  if coalesce((select locked from public.chat_settings where id = 1), false) then return public.j(false, 'locked'); end if;
  kh := extract(hour from (now() at time zone 'Asia/Seoul'))::int;
  if kh >= public.chat_conf('quiet_from') and kh < public.chat_conf('quiet_to') then return public.j(false, 'night'); end if;
  select until into b from public.chat_bans where handle = o.handle and until > now();
  if b is not null then return jsonb_build_object('ok', false, 'err', 'banned', 'until', public.ts(b), 'forever', b = 'infinity'::timestamptz); end if;
  t := public.chat_line(p_body);
  k := public.chat_check(t);
  if k is not null then return jsonb_build_object('ok', false, 'err', 'blocked', 'kind', k); end if;
  perform pg_advisory_xact_lock(hashtext('chat|' || o.handle));
  select max(created_at) into last_at from public.chat_messages where handle = o.handle;
  if last_at > now() - make_interval(secs => public.chat_conf('gap')) then
    return jsonb_build_object('ok', false, 'err', 'slow', 'wait', ceil(extract(epoch from (last_at + make_interval(secs => public.chat_conf('gap')) - now()))));
  end if;
  select count(*) into cnt from public.chat_messages
    where handle = o.handle and created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  if cnt >= public.chat_conf('perday') then return public.j(false, 'daily'); end if;
  perform public.chat_cleanup();
  insert into public.chat_messages (handle, body) values (o.handle, t) returning * into m;
  return jsonb_build_object('ok', true, 'id', m.id, 'handle', m.handle, 'body', m.body, 'created_at', m.created_at);
end $f$;

-- 🚩 신고 (누구나 · 자기 글은 못 해요 · 하루 20번까지). 서로 다른 인증 주민 3명이면 숨김 + 24시간 금지, 3번 쌓이면 영구 금지
create or replace function public.report_chat(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); m public.chat_messages; my text; n int; ins int;
begin
  if me is null then return public.j(false, 'login'); end if;
  select * into m from public.chat_messages where id = p_id;
  if m.id is null or m.hidden then return jsonb_build_object('ok', true, 'gone', true); end if;
  select handle into my from public.owners where uid = me;
  if my is not null and my = m.handle then return public.j(false, 'self'); end if;
  select count(*) into n from public.chat_reports where reporter = me and created_at > now() - interval '1 day';
  if n >= 20 then return public.j(false, 'rate'); end if;
  insert into public.chat_reports (message_id, reporter, reporter_handle, target_handle, body_snip)
    values (m.id, me, my, m.handle, left(m.body, 40)) on conflict (message_id, reporter) do nothing;
  get diagnostics ins = row_count;
  if ins = 0 then return jsonb_build_object('ok', true, 'dup', true); end if;
  perform pg_advisory_xact_lock(hashtext('report|' || m.id::text));
  select count(distinct reporter_handle) into n from public.chat_reports
    where message_id = m.id and reporter_handle is not null and reporter_handle <> m.handle;
  if n >= public.chat_conf('hide_at') then
    update public.chat_messages set hidden = true, hidden_reason = 'reports' where id = m.id and not hidden;
    if found then
      insert into public.chat_hidden (id) values (m.id) on conflict (id) do update set at = now();
      insert into public.chat_bans (handle, until, strikes, reason)
        values (m.handle, now() + make_interval(hours => public.chat_conf('ban_hours')), 1, '신고 ' || n || '명')
        on conflict (handle) do update set
          strikes = public.chat_bans.strikes + 1,
          until = case when public.chat_bans.strikes + 1 >= public.chat_conf('strikes') then 'infinity'::timestamptz
                       else greatest(public.chat_bans.until, now() + make_interval(hours => public.chat_conf('ban_hours'))) end,
          reason = case when public.chat_bans.strikes + 1 >= public.chat_conf('strikes') then '신고로 ' || (public.chat_bans.strikes + 1) || '번 숨김 → 영구 금지'
                        else '신고 ' || n || '명' end,
          updated_at = now();
    end if;
    return jsonb_build_object('ok', true, 'hidden', true);
  end if;
  return jsonb_build_object('ok', true, 'hidden', false);
end $f$;

-- 🎨 꾸민 방 저장 · 처음으로 (security invoker → RLS 가 '주인만' 을 지켜요, CHECK 가 모양을 지켜요)
create or replace function public.save_room(p_handle text, p_data jsonb) returns jsonb language plpgsql volatile security invoker set search_path = public, pg_temp as $f$
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  if not public.owns(p_handle) then return public.j(false, 'owner'); end if;
  if not public.room_ok(p_data) then return public.j(false, 'shape'); end if;
  insert into public.rooms (handle, data) values (p_handle, p_data)
    on conflict (handle) do update set data = excluded.data;
  return public.j(true);
exception when sqlstate 'P0001' then return public.j(false, 'slow');
end $f$;
create or replace function public.reset_room(p_handle text) returns jsonb language plpgsql volatile security invoker set search_path = public, pg_temp as $f$
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  if not public.owns(p_handle) then return public.j(false, 'owner'); end if;
  delete from public.rooms where handle = p_handle;
  return public.j(true);
end $f$;

-- ☁️ 게임 기록: 이 기기 기록을 서버 기록과 합쳐서 돌려줘요 (계정 로그인만 · 익명 로그인은 'login')
--    · 같은 내용이면 쓰지 않아요 · 1초에 한 번까지 · 4KB 넘으면 거절 · 다른 사람 기록은 못 봐요 (auth.uid() 줄만)
create or replace function public.save_sync(p_data jsonb default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); s public.saves; m jsonb;
begin
  if me is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then return public.j(false, 'login'); end if;
  if octet_length(coalesce(p_data, 'null'::jsonb)::text) > 4096 then return public.j(false, 'big'); end if;
  select * into s from public.saves where uid = me;
  m := public.save_merge(coalesce(s.data, '{}'::jsonb), p_data);
  if s.uid is not null and m = s.data then return jsonb_build_object('ok', true, 'data', m, 'same', true); end if;
  if s.uid is not null and s.updated_at > now() - interval '1 second' then return public.j(false, 'slow'); end if;
  insert into public.saves as t (uid, data, updated_at) values (me, m, now())
    on conflict (uid) do update set data = public.save_merge(t.data, excluded.data), updated_at = now()
    returning t.data into m;
  return jsonb_build_object('ok', true, 'data', m);
end $f$;

-- ============================================================================================
-- 7. 관리자 함수 (?admin 화면) — owners.role = 'admin' 인 기기만
-- ============================================================================================
create or replace function public.admin_overview() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  return jsonb_build_object('ok', true,
    'locked', (select locked from public.chat_settings where id = 1),
    'messages', coalesce((select jsonb_agg(x order by x.id desc) from (
        select m.id, m.handle, m.body, m.created_at, m.hidden, m.hidden_reason,
               (select count(*) from public.chat_reports r where r.message_id = m.id) as reports
        from public.chat_messages m order by m.id desc limit 200) x), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select r.id, r.message_id, r.target_handle, r.body_snip, r.reporter_handle, r.created_at, m.hidden
        from public.chat_reports r left join public.chat_messages m on m.id = r.message_id
        order by r.created_at desc limit 200) x), '[]'::jsonb),
    'bans', coalesce((select jsonb_agg(jsonb_build_object('handle', handle, 'until', public.ts(until), 'forever', until = 'infinity'::timestamptz,
        'strikes', strikes, 'reason', reason) order by updated_at desc) from public.chat_bans where until > now()), '[]'::jsonb),
    'words', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'word', word) order by id desc)
        from public.chat_words where src = 'admin'), '[]'::jsonb),
    'fileWords', (select count(*) from public.chat_words where src = 'file'));
end $f$;
create or replace function public.admin_hide(p_id bigint, p_hidden boolean) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  update public.chat_messages set hidden = p_hidden, hidden_reason = case when p_hidden then 'admin' end where id = p_id;
  if p_hidden then insert into public.chat_hidden (id) values (p_id) on conflict (id) do update set at = now(); end if;
  return public.j(found);
end $f$;
create or replace function public.admin_delete(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  delete from public.chat_messages where id = p_id;
  insert into public.chat_hidden (id) values (p_id) on conflict (id) do update set at = now();
  return public.j(true);
end $f$;
-- p_hours 가 비어 있거나 0 이면 영구 금지
create or replace function public.admin_ban(p_handle text, p_hours int, p_reason text default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare h text := lower(regexp_replace(btrim(coalesce(p_handle, '')), '^@+', ''));
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if h !~ '^[a-z0-9._]{1,30}$' then return public.j(false, 'handle'); end if;
  insert into public.chat_bans (handle, until, strikes, reason)
    values (h, case when coalesce(p_hours, 0) <= 0 then 'infinity'::timestamptz else now() + make_interval(hours => p_hours) end, 0, coalesce(left(p_reason, 100), '관리자'))
    on conflict (handle) do update set until = excluded.until, reason = excluded.reason, updated_at = now();
  return public.j(true);
end $f$;
create or replace function public.admin_unban(p_handle text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  delete from public.chat_bans where handle = lower(regexp_replace(btrim(coalesce(p_handle, '')), '^@+', ''));
  return public.j(true);
end $f$;
create or replace function public.admin_lock(p_locked boolean) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  update public.chat_settings set locked = coalesce(p_locked, false), updated_at = now() where id = 1;
  return public.j(true);
end $f$;
create or replace function public.admin_add_word(p_word text, p_kind text default 'bad') returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare w text := public.chat_norm(p_word);
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if char_length(w) < 1 or char_length(w) > 30 then return public.j(false, 'word'); end if;
  if p_kind not in ('contact', 'meet', 'harm', 'bad') then return public.j(false, 'kind'); end if;
  insert into public.chat_words (kind, target, word, re, src) values (p_kind, 'n', w, null, 'admin') on conflict do nothing;
  return jsonb_build_object('ok', true, 'word', w);
end $f$;
create or replace function public.admin_remove_word(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  delete from public.chat_words where id = p_id and src = 'admin';
  return public.j(found);
end $f$;

-- ============================================================================================
-- 8. 인박스 함수 (-lanseon-inbox GitHub Actions 가 service_role 키로만 불러요)
-- ============================================================================================
-- 확인할 인증 요청 (만료 15분 뒤까지는 돌려줘요: 만료 전에 단 댓글을 늦게 확인해도 되게). 그보다 오래된 건 '만료'로
create or replace function public.inbox_pending() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  update public.verify_requests set status = 'expired', reason = '30분 안에 인증 댓글을 못 찾았어요', checked_at = now()
    where status = 'pending' and expires_at < now() - interval '15 minutes';
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'handle', handle, 'code', code, 'created_at', created_at, 'expires_at', expires_at) order by id)
    from public.verify_requests where status = 'pending'), '[]'::jsonb);
end $f$;
-- 확인 결과: ok 면 owners 에 uid ↔ 아이디를 적고 '완료', 아니면 p_status('failed'·'expired')와 이유
create or replace function public.inbox_resolve(p_id bigint, p_ok boolean, p_reason text default null, p_comment_id text default null, p_status text default 'failed')
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare r public.verify_requests;
begin
  select * into r from public.verify_requests where id = p_id for update;
  if r.id is null then return public.j(false, 'missing'); end if;
  if r.status <> 'pending' then return jsonb_build_object('ok', false, 'err', 'not_pending', 'status', r.status); end if;
  if p_ok then
    insert into public.owners (uid, handle, verified_at) values (r.uid, r.handle, now())
      on conflict (uid) do update set handle = excluded.handle, verified_at = now();
    update public.verify_requests set status = 'done', reason = null, comment_id = p_comment_id, checked_at = now() where id = p_id;
  else
    update public.verify_requests set status = case when p_status in ('failed', 'expired') then p_status else 'failed' end,
      reason = left(coalesce(p_reason, '확인하지 못했어요'), 200), comment_id = p_comment_id, checked_at = now() where id = p_id;
  end if;
  return public.j(true);
end $f$;
-- 새 신고 묶음 (하루 한 번 · 한국 날짜)
--   1) p_mark = false 로 보기만 → 2) Issue 를 연 뒤 → 3) p_mark = true, p_ids = 알린 메시지 id 로 '알렸음' 표시 (그사이 들어온 신고는 다음 날 묶음으로)
--   이미 알린 날이면 skip
drop function if exists public.inbox_reports(boolean);
create or replace function public.inbox_reports(p_mark boolean default false, p_ids bigint[] default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare d text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD'); items jsonb;
begin
  if (select value from public.inbox_state where key = 'report_day') = d then return jsonb_build_object('skip', true, 'day', d); end if;
  select jsonb_agg(x order by x.first_at) into items from (
    select r.message_id, r.target_handle, r.body_snip, count(*) as reports, min(r.created_at) as first_at, coalesce(bool_or(m.hidden), m.id is null) as hidden
    from public.chat_reports r left join public.chat_messages m on m.id = r.message_id
    where r.notified_at is null and (p_ids is null or r.message_id = any (p_ids))
    group by r.message_id, r.target_handle, r.body_snip, m.id) x;
  if items is null then return jsonb_build_object('skip', false, 'day', d, 'items', '[]'::jsonb); end if;
  if p_mark then
    update public.chat_reports set notified_at = now() where notified_at is null and (p_ids is null or message_id = any (p_ids));
    insert into public.inbox_state (key, value, updated_at) values ('report_day', d, now())
      on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;
  return jsonb_build_object('skip', false, 'day', d, 'items', items);
end $f$;

-- ============================================================================================
-- 9. 권한 — 표·함수마다 누가 쓸 수 있는지 (Supabase 기본값보다 좁게)
-- ============================================================================================
revoke all on table public.owners, public.verify_requests, public.rooms, public.chat_messages, public.chat_hidden, public.chat_settings,
  public.chat_bans, public.chat_reports, public.chat_words, public.inbox_state, public.saves from anon, authenticated;
grant select on table public.rooms, public.chat_messages, public.chat_hidden, public.chat_settings to anon, authenticated;
grant select on table public.owners, public.verify_requests, public.chat_bans, public.chat_reports, public.chat_words to authenticated;
grant insert, update, delete on table public.rooms to authenticated;
grant all on table public.owners, public.verify_requests, public.rooms, public.chat_messages, public.chat_hidden, public.chat_settings,
  public.chat_bans, public.chat_reports, public.chat_words, public.inbox_state, public.saves to service_role;

revoke all on function public.room_ok(jsonb), public.chat_conf(text), public.chat_line(text), public.chat_low(text), public.chat_norm(text), public.chat_check(text),
  public.is_admin(), public.owns(text), public.j(boolean, text), public.ts(timestamptz), public.chat_cleanup(), public.rooms_touch(),
  public.my_status(), public.verified_handles(), public.request_verify(text), public.accept_chat_rules(), public.send_chat(text), public.report_chat(bigint),
  public.save_room(text, jsonb), public.reset_room(text),
  public.admin_overview(), public.admin_hide(bigint, boolean), public.admin_delete(bigint), public.admin_ban(text, int, text), public.admin_unban(text),
  public.admin_lock(boolean), public.admin_add_word(text, text), public.admin_remove_word(bigint),
  public.inbox_pending(), public.inbox_resolve(bigint, boolean, text, text, text), public.inbox_reports(boolean, bigint[]),
  public.save_clean(jsonb), public.save_merge(jsonb, jsonb), public.save_sync(jsonb)
  from public, anon, authenticated;
-- 누구나 (로그인 전에도): 읽기 규칙에 쓰는 함수 · 인증 목록 · 내 상태(잠금)
grant execute on function public.is_admin(), public.verified_handles(), public.my_status(), public.chat_conf(text), public.ts(timestamptz) to anon, authenticated;
-- 익명 로그인한 기기: 인증 요청 · 채팅 · 신고 · 꾸민 방 · 관리자 함수(안에서 관리자인지 다시 봐요)
grant execute on function public.owns(text), public.room_ok(jsonb), public.j(boolean, text), public.rooms_touch(),
  public.request_verify(text), public.accept_chat_rules(), public.send_chat(text), public.report_chat(bigint),
  public.save_room(text, jsonb), public.reset_room(text),
  public.admin_overview(), public.admin_hide(bigint, boolean), public.admin_delete(bigint), public.admin_ban(text, int, text), public.admin_unban(text),
  public.admin_lock(boolean), public.admin_add_word(text, text), public.admin_remove_word(bigint) to authenticated;
-- 계정으로 로그인한 사람: 게임 기록 (안에서 익명인지 다시 봐요)
grant execute on function public.save_sync(jsonb) to authenticated;
-- GitHub Actions (service_role) 만
grant execute on function public.inbox_pending(), public.inbox_resolve(bigint, boolean, text, text, text), public.inbox_reports(boolean, bigint[]), public.chat_cleanup(),
  public.chat_check(text), public.chat_norm(text), public.chat_low(text), public.chat_line(text) to service_role;

-- ============================================================================================
-- 10. 실시간 (Realtime): 새 메시지 · 숨김 · 잠금 · 내 인증 결과
-- ============================================================================================
do $f$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['chat_messages', 'chat_hidden', 'chat_settings', 'verify_requests'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $f$;

-- ============================================================================================
-- 11. 금지어 (자동 생성)
-- ============================================================================================
-- ▼ 자동 생성 (npm run sql): words
-- 금지어 (js/chat-rules.js 에서 만들어요 · 342개). 관리자 화면에서 넣은 금지어(src='admin')는 그대로 둬요
delete from public.chat_words where src = 'file';
insert into public.chat_words (kind, target, word, re, src) values
  ('contact', 'n', '카톡', '(카(톡|ㅌ)|(카|ㅋ)톡)', 'file'),
  ('contact', 'n', '카카오톡', '(카(카|ㅋ)(오|ㅇ)(톡|ㅌ)|(카|ㅋ)카(오|ㅇ)(톡|ㅌ)|(카|ㅋ)(카|ㅋ)오(톡|ㅌ)|(카|ㅋ)(카|ㅋ)(오|ㅇ)톡)', 'file'),
  ('contact', 'n', '카카오', '(카(카|ㅋ)(오|ㅇ)|(카|ㅋ)카(오|ㅇ)|(카|ㅋ)(카|ㅋ)오)', 'file'),
  ('contact', 'n', '톡아이디', '(톡(아|ㅇ)(이|ㅇ)(디|ㄷ)|(톡|ㅌ)아(이|ㅇ)(디|ㄷ)|(톡|ㅌ)(아|ㅇ)이(디|ㄷ)|(톡|ㅌ)(아|ㅇ)(이|ㅇ)디)', 'file'),
  ('contact', 'n', '톡아디', '(톡(아|ㅇ)(디|ㄷ)|(톡|ㅌ)아(디|ㄷ)|(톡|ㅌ)(아|ㅇ)디)', 'file'),
  ('contact', 'n', '갠톡', '(갠(톡|ㅌ)|(갠|ㄱ)톡)', 'file'),
  ('contact', 'n', '개인톡', '(개(인|ㅇ)(톡|ㅌ)|(개|ㄱ)인(톡|ㅌ)|(개|ㄱ)(인|ㅇ)톡)', 'file'),
  ('contact', 'n', '오픈채팅', '(오(픈|ㅍ)(채|ㅊ)(팅|ㅌ)|(오|ㅇ)픈(채|ㅊ)(팅|ㅌ)|(오|ㅇ)(픈|ㅍ)채(팅|ㅌ)|(오|ㅇ)(픈|ㅍ)(채|ㅊ)팅)', 'file'),
  ('contact', 'n', '오픈톡', '(오(픈|ㅍ)(톡|ㅌ)|(오|ㅇ)픈(톡|ㅌ)|(오|ㅇ)(픈|ㅍ)톡)', 'file'),
  ('contact', 'n', '오픈챗', '(오(픈|ㅍ)(챗|ㅊ)|(오|ㅇ)픈(챗|ㅊ)|(오|ㅇ)(픈|ㅍ)챗)', 'file'),
  ('contact', 'n', '오챗', '(오(챗|ㅊ)|(오|ㅇ)챗)', 'file'),
  ('contact', 'n', '단톡방', '(단(톡|ㅌ)(방|ㅂ)|(단|ㄷ)톡(방|ㅂ)|(단|ㄷ)(톡|ㅌ)방)', 'file'),
  ('contact', 'n', '라인아이디', '(라(인|ㅇ)(아|ㅇ)(이|ㅇ)(디|ㄷ)|(라|ㄹ)인(아|ㅇ)(이|ㅇ)(디|ㄷ)|(라|ㄹ)(인|ㅇ)아(이|ㅇ)(디|ㄷ)|(라|ㄹ)(인|ㅇ)(아|ㅇ)이(디|ㄷ)|(라|ㄹ)(인|ㅇ)(아|ㅇ)(이|ㅇ)디)', 'file'),
  ('contact', 'n', '라인아디', '(라(인|ㅇ)(아|ㅇ)(디|ㄷ)|(라|ㄹ)인(아|ㅇ)(디|ㄷ)|(라|ㄹ)(인|ㅇ)아(디|ㄷ)|(라|ㄹ)(인|ㅇ)(아|ㅇ)디)', 'file'),
  ('contact', 'n', '라인친추', '(라(인|ㅇ)(친|ㅊ)(추|ㅊ)|(라|ㄹ)인(친|ㅊ)(추|ㅊ)|(라|ㄹ)(인|ㅇ)친(추|ㅊ)|(라|ㄹ)(인|ㅇ)(친|ㅊ)추)', 'file'),
  ('contact', 'n', '라인친구', '(라(인|ㅇ)(친|ㅊ)(구|ㄱ)|(라|ㄹ)인(친|ㅊ)(구|ㄱ)|(라|ㄹ)(인|ㅇ)친(구|ㄱ)|(라|ㄹ)(인|ㅇ)(친|ㅊ)구)', 'file'),
  ('contact', 'n', '디코', '(디(코|ㅋ)|(디|ㄷ)코)', 'file'),
  ('contact', 'n', '디스코드', '(디(스|ㅅ)(코|ㅋ)(드|ㄷ)|(디|ㄷ)스(코|ㅋ)(드|ㄷ)|(디|ㄷ)(스|ㅅ)코(드|ㄷ)|(디|ㄷ)(스|ㅅ)(코|ㅋ)드)', 'file'),
  ('contact', 'n', '디엠', '(디(엠|ㅇ)|(디|ㄷ)엠)', 'file'),
  ('contact', 'n', '인스타디엠', '(인(스|ㅅ)(타|ㅌ)(디|ㄷ)(엠|ㅇ)|(인|ㅇ)스(타|ㅌ)(디|ㄷ)(엠|ㅇ)|(인|ㅇ)(스|ㅅ)타(디|ㄷ)(엠|ㅇ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)디(엠|ㅇ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(디|ㄷ)엠)', 'file'),
  ('contact', 'n', '인스타아이디', '(인(스|ㅅ)(타|ㅌ)(아|ㅇ)(이|ㅇ)(디|ㄷ)|(인|ㅇ)스(타|ㅌ)(아|ㅇ)(이|ㅇ)(디|ㄷ)|(인|ㅇ)(스|ㅅ)타(아|ㅇ)(이|ㅇ)(디|ㄷ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)아(이|ㅇ)(디|ㄷ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(아|ㅇ)이(디|ㄷ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(아|ㅇ)(이|ㅇ)디)', 'file'),
  ('contact', 'n', '인스타아디', '(인(스|ㅅ)(타|ㅌ)(아|ㅇ)(디|ㄷ)|(인|ㅇ)스(타|ㅌ)(아|ㅇ)(디|ㄷ)|(인|ㅇ)(스|ㅅ)타(아|ㅇ)(디|ㄷ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)아(디|ㄷ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(아|ㅇ)디)', 'file'),
  ('contact', 'n', '인스타계정', '(인(스|ㅅ)(타|ㅌ)(계|ㄱ)(정|ㅈ)|(인|ㅇ)스(타|ㅌ)(계|ㄱ)(정|ㅈ)|(인|ㅇ)(스|ㅅ)타(계|ㄱ)(정|ㅈ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)계(정|ㅈ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(계|ㄱ)정)', 'file'),
  ('contact', 'n', '인스타주소', '(인(스|ㅅ)(타|ㅌ)(주|ㅈ)(소|ㅅ)|(인|ㅇ)스(타|ㅌ)(주|ㅈ)(소|ㅅ)|(인|ㅇ)(스|ㅅ)타(주|ㅈ)(소|ㅅ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)주(소|ㅅ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(주|ㅈ)소)', 'file'),
  ('contact', 'n', '인스타알려', '(인(스|ㅅ)(타|ㅌ)(알|ㅇ)(려|ㄹ)|(인|ㅇ)스(타|ㅌ)(알|ㅇ)(려|ㄹ)|(인|ㅇ)(스|ㅅ)타(알|ㅇ)(려|ㄹ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)알(려|ㄹ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(알|ㅇ)려)', 'file'),
  ('contact', 'n', '인스타맞팔', '(인(스|ㅅ)(타|ㅌ)(맞|ㅁ)(팔|ㅍ)|(인|ㅇ)스(타|ㅌ)(맞|ㅁ)(팔|ㅍ)|(인|ㅇ)(스|ㅅ)타(맞|ㅁ)(팔|ㅍ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)맞(팔|ㅍ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(맞|ㅁ)팔)', 'file'),
  ('contact', 'n', '인스타팔로우', '(인(스|ㅅ)(타|ㅌ)(팔|ㅍ)(로|ㄹ)(우|ㅇ)|(인|ㅇ)스(타|ㅌ)(팔|ㅍ)(로|ㄹ)(우|ㅇ)|(인|ㅇ)(스|ㅅ)타(팔|ㅍ)(로|ㄹ)(우|ㅇ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)팔(로|ㄹ)(우|ㅇ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(팔|ㅍ)로(우|ㅇ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(팔|ㅍ)(로|ㄹ)우)', 'file'),
  ('contact', 'n', '인스타친추', '(인(스|ㅅ)(타|ㅌ)(친|ㅊ)(추|ㅊ)|(인|ㅇ)스(타|ㅌ)(친|ㅊ)(추|ㅊ)|(인|ㅇ)(스|ㅅ)타(친|ㅊ)(추|ㅊ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)친(추|ㅊ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(친|ㅊ)추)', 'file'),
  ('contact', 'n', '인스타로와', '(인(스|ㅅ)(타|ㅌ)(로|ㄹ)(와|ㅇ)|(인|ㅇ)스(타|ㅌ)(로|ㄹ)(와|ㅇ)|(인|ㅇ)(스|ㅅ)타(로|ㄹ)(와|ㅇ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)로(와|ㅇ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(로|ㄹ)와)', 'file'),
  ('contact', 'n', '인스타로연락', '(인(스|ㅅ)(타|ㅌ)(로|ㄹ)(연|ㅇ)(락|ㄹ)|(인|ㅇ)스(타|ㅌ)(로|ㄹ)(연|ㅇ)(락|ㄹ)|(인|ㅇ)(스|ㅅ)타(로|ㄹ)(연|ㅇ)(락|ㄹ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)로(연|ㅇ)(락|ㄹ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(로|ㄹ)연(락|ㄹ)|(인|ㅇ)(스|ㅅ)(타|ㅌ)(로|ㄹ)(연|ㅇ)락)', 'file'),
  ('contact', 'n', '페메', '(페(메|ㅁ)|(페|ㅍ)메)', 'file'),
  ('contact', 'n', '페북', '(페(북|ㅂ)|(페|ㅍ)북)', 'file'),
  ('contact', 'n', '페이스북', '(페(이|ㅇ)(스|ㅅ)(북|ㅂ)|(페|ㅍ)이(스|ㅅ)(북|ㅂ)|(페|ㅍ)(이|ㅇ)스(북|ㅂ)|(페|ㅍ)(이|ㅇ)(스|ㅅ)북)', 'file'),
  ('contact', 'n', '텔레그램', '(텔(레|ㄹ)(그|ㄱ)(램|ㄹ)|(텔|ㅌ)레(그|ㄱ)(램|ㄹ)|(텔|ㅌ)(레|ㄹ)그(램|ㄹ)|(텔|ㅌ)(레|ㄹ)(그|ㄱ)램)', 'file'),
  ('contact', 'n', '틱톡아이디', '(틱(톡|ㅌ)(아|ㅇ)(이|ㅇ)(디|ㄷ)|(틱|ㅌ)톡(아|ㅇ)(이|ㅇ)(디|ㄷ)|(틱|ㅌ)(톡|ㅌ)아(이|ㅇ)(디|ㄷ)|(틱|ㅌ)(톡|ㅌ)(아|ㅇ)이(디|ㄷ)|(틱|ㅌ)(톡|ㅌ)(아|ㅇ)(이|ㅇ)디)', 'file'),
  ('contact', 'n', '틱톡계정', '(틱(톡|ㅌ)(계|ㄱ)(정|ㅈ)|(틱|ㅌ)톡(계|ㄱ)(정|ㅈ)|(틱|ㅌ)(톡|ㅌ)계(정|ㅈ)|(틱|ㅌ)(톡|ㅌ)(계|ㄱ)정)', 'file'),
  ('contact', 'n', '스냅챗', '(스(냅|ㄴ)(챗|ㅊ)|(스|ㅅ)냅(챗|ㅊ)|(스|ㅅ)(냅|ㄴ)챗)', 'file'),
  ('contact', 'n', '위챗', '(위(챗|ㅊ)|(위|ㅇ)챗)', 'file'),
  ('contact', 'n', '왓츠앱', '(왓(츠|ㅊ)(앱|ㅇ)|(왓|ㅇ)츠(앱|ㅇ)|(왓|ㅇ)(츠|ㅊ)앱)', 'file'),
  ('contact', 'n', '제페토', '(제(페|ㅍ)(토|ㅌ)|(제|ㅈ)페(토|ㅌ)|(제|ㅈ)(페|ㅍ)토)', 'file'),
  ('contact', 'n', '로블친추', '(로(블|ㅂ)(친|ㅊ)(추|ㅊ)|(로|ㄹ)블(친|ㅊ)(추|ㅊ)|(로|ㄹ)(블|ㅂ)친(추|ㅊ)|(로|ㄹ)(블|ㅂ)(친|ㅊ)추)', 'file'),
  ('contact', 'n', '로블록스친추', '(로(블|ㅂ)(록|ㄹ)(스|ㅅ)(친|ㅊ)(추|ㅊ)|(로|ㄹ)블(록|ㄹ)(스|ㅅ)(친|ㅊ)(추|ㅊ)|(로|ㄹ)(블|ㅂ)록(스|ㅅ)(친|ㅊ)(추|ㅊ)|(로|ㄹ)(블|ㅂ)(록|ㄹ)스(친|ㅊ)(추|ㅊ)|(로|ㄹ)(블|ㅂ)(록|ㄹ)(스|ㅅ)친(추|ㅊ)|(로|ㄹ)(블|ㅂ)(록|ㄹ)(스|ㅅ)(친|ㅊ)추)', 'file'),
  ('contact', 'n', '전번', '(전(번|ㅂ)|(전|ㅈ)번)', 'file'),
  ('contact', 'n', '전화번호', '(전(화|ㅎ)(번|ㅂ)(호|ㅎ)|(전|ㅈ)화(번|ㅂ)(호|ㅎ)|(전|ㅈ)(화|ㅎ)번(호|ㅎ)|(전|ㅈ)(화|ㅎ)(번|ㅂ)호)', 'file'),
  ('contact', 'n', '폰번', '(폰(번|ㅂ)|(폰|ㅍ)번)', 'file'),
  ('contact', 'n', '폰번호', '(폰(번|ㅂ)(호|ㅎ)|(폰|ㅍ)번(호|ㅎ)|(폰|ㅍ)(번|ㅂ)호)', 'file'),
  ('contact', 'n', '번호줘', '(번(호|ㅎ)(줘|ㅈ)|(번|ㅂ)호(줘|ㅈ)|(번|ㅂ)(호|ㅎ)줘)', 'file'),
  ('contact', 'n', '번호알려', '(번(호|ㅎ)(알|ㅇ)(려|ㄹ)|(번|ㅂ)호(알|ㅇ)(려|ㄹ)|(번|ㅂ)(호|ㅎ)알(려|ㄹ)|(번|ㅂ)(호|ㅎ)(알|ㅇ)려)', 'file'),
  ('contact', 'n', '번호좀', '(번(호|ㅎ)(좀|ㅈ)|(번|ㅂ)호(좀|ㅈ)|(번|ㅂ)(호|ㅎ)좀)', 'file'),
  ('contact', 'n', '번호교환', '(번(호|ㅎ)(교|ㄱ)(환|ㅎ)|(번|ㅂ)호(교|ㄱ)(환|ㅎ)|(번|ㅂ)(호|ㅎ)교(환|ㅎ)|(번|ㅂ)(호|ㅎ)(교|ㄱ)환)', 'file'),
  ('contact', 'n', '연락처', '(연(락|ㄹ)(처|ㅊ)|(연|ㅇ)락(처|ㅊ)|(연|ㅇ)(락|ㄹ)처)', 'file'),
  ('contact', 'n', '연락해', '(연(락|ㄹ)(해|ㅎ)|(연|ㅇ)락(해|ㅎ)|(연|ㅇ)(락|ㄹ)해)', 'file'),
  ('contact', 'n', '연락줘', '(연(락|ㄹ)(줘|ㅈ)|(연|ㅇ)락(줘|ㅈ)|(연|ㅇ)(락|ㄹ)줘)', 'file'),
  ('contact', 'n', '연락할게', '(연(락|ㄹ)(할|ㅎ)(게|ㄱ)|(연|ㅇ)락(할|ㅎ)(게|ㄱ)|(연|ㅇ)(락|ㄹ)할(게|ㄱ)|(연|ㅇ)(락|ㄹ)(할|ㅎ)게)', 'file'),
  ('contact', 'n', '연락하자', '(연(락|ㄹ)(하|ㅎ)(자|ㅈ)|(연|ㅇ)락(하|ㅎ)(자|ㅈ)|(연|ㅇ)(락|ㄹ)하(자|ㅈ)|(연|ㅇ)(락|ㄹ)(하|ㅎ)자)', 'file'),
  ('contact', 'n', '문자해', '(문(자|ㅈ)(해|ㅎ)|(문|ㅁ)자(해|ㅎ)|(문|ㅁ)(자|ㅈ)해)', 'file'),
  ('contact', 'n', '문자줘', '(문(자|ㅈ)(줘|ㅈ)|(문|ㅁ)자(줘|ㅈ)|(문|ㅁ)(자|ㅈ)줘)', 'file'),
  ('contact', 'n', '문자보내', '(문(자|ㅈ)(보|ㅂ)(내|ㄴ)|(문|ㅁ)자(보|ㅂ)(내|ㄴ)|(문|ㅁ)(자|ㅈ)보(내|ㄴ)|(문|ㅁ)(자|ㅈ)(보|ㅂ)내)', 'file'),
  ('contact', 'n', '전화해', '(전(화|ㅎ)(해|ㅎ)|(전|ㅈ)화(해|ㅎ)|(전|ㅈ)(화|ㅎ)해)', 'file'),
  ('contact', 'n', '전화줘', '(전(화|ㅎ)(줘|ㅈ)|(전|ㅈ)화(줘|ㅈ)|(전|ㅈ)(화|ㅎ)줘)', 'file'),
  ('contact', 'n', '전화할게', '(전(화|ㅎ)(할|ㅎ)(게|ㄱ)|(전|ㅈ)화(할|ㅎ)(게|ㄱ)|(전|ㅈ)(화|ㅎ)할(게|ㄱ)|(전|ㅈ)(화|ㅎ)(할|ㅎ)게)', 'file'),
  ('contact', 'n', '전화하자', '(전(화|ㅎ)(하|ㅎ)(자|ㅈ)|(전|ㅈ)화(하|ㅎ)(자|ㅈ)|(전|ㅈ)(화|ㅎ)하(자|ㅈ)|(전|ㅈ)(화|ㅎ)(하|ㅎ)자)', 'file'),
  ('contact', 'n', '통화하', '(통(화|ㅎ)(하|ㅎ)|(통|ㅌ)화(하|ㅎ)|(통|ㅌ)(화|ㅎ)하)', 'file'),
  ('contact', 'n', '영통', '(영(통|ㅌ)|(영|ㅇ)통)', 'file'),
  ('contact', 'n', '페이스톡', '(페(이|ㅇ)(스|ㅅ)(톡|ㅌ)|(페|ㅍ)이(스|ㅅ)(톡|ㅌ)|(페|ㅍ)(이|ㅇ)스(톡|ㅌ)|(페|ㅍ)(이|ㅇ)(스|ㅅ)톡)', 'file'),
  ('contact', 'n', '보이스톡', '(보(이|ㅇ)(스|ㅅ)(톡|ㅌ)|(보|ㅂ)이(스|ㅅ)(톡|ㅌ)|(보|ㅂ)(이|ㅇ)스(톡|ㅌ)|(보|ㅂ)(이|ㅇ)(스|ㅅ)톡)', 'file'),
  ('contact', 'n', '아이디알려', '(아(이|ㅇ)(디|ㄷ)(알|ㅇ)(려|ㄹ)|(아|ㅇ)이(디|ㄷ)(알|ㅇ)(려|ㄹ)|(아|ㅇ)(이|ㅇ)디(알|ㅇ)(려|ㄹ)|(아|ㅇ)(이|ㅇ)(디|ㄷ)알(려|ㄹ)|(아|ㅇ)(이|ㅇ)(디|ㄷ)(알|ㅇ)려)', 'file'),
  ('contact', 'n', '아이디줘', '(아(이|ㅇ)(디|ㄷ)(줘|ㅈ)|(아|ㅇ)이(디|ㄷ)(줘|ㅈ)|(아|ㅇ)(이|ㅇ)디(줘|ㅈ)|(아|ㅇ)(이|ㅇ)(디|ㄷ)줘)', 'file'),
  ('contact', 'n', '아이디뭐', '(아(이|ㅇ)(디|ㄷ)(뭐|ㅁ)|(아|ㅇ)이(디|ㄷ)(뭐|ㅁ)|(아|ㅇ)(이|ㅇ)디(뭐|ㅁ)|(아|ㅇ)(이|ㅇ)(디|ㄷ)뭐)', 'file'),
  ('contact', 'n', '아디알려', '(아(디|ㄷ)(알|ㅇ)(려|ㄹ)|(아|ㅇ)디(알|ㅇ)(려|ㄹ)|(아|ㅇ)(디|ㄷ)알(려|ㄹ)|(아|ㅇ)(디|ㄷ)(알|ㅇ)려)', 'file'),
  ('contact', 'n', '아디줘', '(아(디|ㄷ)(줘|ㅈ)|(아|ㅇ)디(줘|ㅈ)|(아|ㅇ)(디|ㄷ)줘)', 'file'),
  ('contact', 'n', '아디뭐', '(아(디|ㄷ)(뭐|ㅁ)|(아|ㅇ)디(뭐|ㅁ)|(아|ㅇ)(디|ㄷ)뭐)', 'file'),
  ('contact', 'n', '계정알려', '(계(정|ㅈ)(알|ㅇ)(려|ㄹ)|(계|ㄱ)정(알|ㅇ)(려|ㄹ)|(계|ㄱ)(정|ㅈ)알(려|ㄹ)|(계|ㄱ)(정|ㅈ)(알|ㅇ)려)', 'file'),
  ('contact', 'n', '계정줘', '(계(정|ㅈ)(줘|ㅈ)|(계|ㄱ)정(줘|ㅈ)|(계|ㄱ)(정|ㅈ)줘)', 'file'),
  ('contact', 'n', '계정뭐', '(계(정|ㅈ)(뭐|ㅁ)|(계|ㄱ)정(뭐|ㅁ)|(계|ㄱ)(정|ㅈ)뭐)', 'file'),
  ('contact', 'n', '닉네임알려', '(닉(네|ㄴ)(임|ㅇ)(알|ㅇ)(려|ㄹ)|(닉|ㄴ)네(임|ㅇ)(알|ㅇ)(려|ㄹ)|(닉|ㄴ)(네|ㄴ)임(알|ㅇ)(려|ㄹ)|(닉|ㄴ)(네|ㄴ)(임|ㅇ)알(려|ㄹ)|(닉|ㄴ)(네|ㄴ)(임|ㅇ)(알|ㅇ)려)', 'file'),
  ('contact', 'n', '닉알려', '(닉(알|ㅇ)(려|ㄹ)|(닉|ㄴ)알(려|ㄹ)|(닉|ㄴ)(알|ㅇ)려)', 'file'),
  ('contact', 'n', '친추', '(친(추|ㅊ)|(친|ㅊ)추)', 'file'),
  ('contact', 'n', '친구추가', '(친(구|ㄱ)(추|ㅊ)(가|ㄱ)|(친|ㅊ)구(추|ㅊ)(가|ㄱ)|(친|ㅊ)(구|ㄱ)추(가|ㄱ)|(친|ㅊ)(구|ㄱ)(추|ㅊ)가)', 'file'),
  ('contact', 'n', '맞팔', '(맞(팔|ㅍ)|(맞|ㅁ)팔)', 'file'),
  ('contact', 'n', '선팔', '(선(팔|ㅍ)|(선|ㅅ)팔)', 'file'),
  ('contact', 'n', '팔로우해', '(팔(로|ㄹ)(우|ㅇ)(해|ㅎ)|(팔|ㅍ)로(우|ㅇ)(해|ㅎ)|(팔|ㅍ)(로|ㄹ)우(해|ㅎ)|(팔|ㅍ)(로|ㄹ)(우|ㅇ)해)', 'file'),
  ('contact', 'n', '팔로우하', '(팔(로|ㄹ)(우|ㅇ)(하|ㅎ)|(팔|ㅍ)로(우|ㅇ)(하|ㅎ)|(팔|ㅍ)(로|ㄹ)우(하|ㅎ)|(팔|ㅍ)(로|ㄹ)(우|ㅇ)하)', 'file'),
  ('contact', 'n', '팔로해', '(팔(로|ㄹ)(해|ㅎ)|(팔|ㅍ)로(해|ㅎ)|(팔|ㅍ)(로|ㄹ)해)', 'file'),
  ('contact', 'n', '팔로하', '(팔(로|ㄹ)(하|ㅎ)|(팔|ㅍ)로(하|ㅎ)|(팔|ㅍ)(로|ㄹ)하)', 'file'),
  ('contact', 'n', 'dm줘', 'dm줘', 'file'),
  ('contact', 'n', 'dm보내', '(dm보(내|ㄴ)|dm(보|ㅂ)내)', 'file'),
  ('contact', 'n', 'dm해', 'dm해', 'file'),
  ('contact', 'n', '귓속말', '(귓(속|ㅅ)(말|ㅁ)|(귓|ㄱ)속(말|ㅁ)|(귓|ㄱ)(속|ㅅ)말)', 'file'),
  ('contact', 'n', '귓말', '(귓(말|ㅁ)|(귓|ㄱ)말)', 'file'),
  ('contact', 'n', '따로얘기', '(따(로|ㄹ)(얘|ㅇ)(기|ㄱ)|(따|ㄸ)로(얘|ㅇ)(기|ㄱ)|(따|ㄸ)(로|ㄹ)얘(기|ㄱ)|(따|ㄸ)(로|ㄹ)(얘|ㅇ)기)', 'file'),
  ('contact', 'n', '따로대화', '(따(로|ㄹ)(대|ㄷ)(화|ㅎ)|(따|ㄸ)로(대|ㄷ)(화|ㅎ)|(따|ㄸ)(로|ㄹ)대(화|ㅎ)|(따|ㄸ)(로|ㄹ)(대|ㄷ)화)', 'file'),
  ('contact', 'n', '따로연락', '(따(로|ㄹ)(연|ㅇ)(락|ㄹ)|(따|ㄸ)로(연|ㅇ)(락|ㄹ)|(따|ㄸ)(로|ㄹ)연(락|ㄹ)|(따|ㄸ)(로|ㄹ)(연|ㅇ)락)', 'file'),
  ('contact', 'n', '개인적으로연락', '(개(인|ㅇ)(적|ㅈ)(으|ㅇ)(로|ㄹ)(연|ㅇ)(락|ㄹ)|(개|ㄱ)인(적|ㅈ)(으|ㅇ)(로|ㄹ)(연|ㅇ)(락|ㄹ)|(개|ㄱ)(인|ㅇ)적(으|ㅇ)(로|ㄹ)(연|ㅇ)(락|ㄹ)|(개|ㄱ)(인|ㅇ)(적|ㅈ)으(로|ㄹ)(연|ㅇ)(락|ㄹ)|(개|ㄱ)(인|ㅇ)(적|ㅈ)(으|ㅇ)로(연|ㅇ)(락|ㄹ)|(개|ㄱ)(인|ㅇ)(적|ㅈ)(으|ㅇ)(로|ㄹ)연(락|ㄹ)|(개|ㄱ)(인|ㅇ)(적|ㅈ)(으|ㅇ)(로|ㄹ)(연|ㅇ)락)', 'file'),
  ('contact', 'n', '비밀대화', '(비(밀|ㅁ)(대|ㄷ)(화|ㅎ)|(비|ㅂ)밀(대|ㄷ)(화|ㅎ)|(비|ㅂ)(밀|ㅁ)대(화|ㅎ)|(비|ㅂ)(밀|ㅁ)(대|ㄷ)화)', 'file'),
  ('contact', 'n', '둘이서만', '(둘(이|ㅇ)(서|ㅅ)(만|ㅁ)|(둘|ㄷ)이(서|ㅅ)(만|ㅁ)|(둘|ㄷ)(이|ㅇ)서(만|ㅁ)|(둘|ㄷ)(이|ㅇ)(서|ㅅ)만)', 'file'),
  ('contact', 'n', '이메일', '(이(메|ㅁ)(일|ㅇ)|(이|ㅇ)메(일|ㅇ)|(이|ㅇ)(메|ㅁ)일)', 'file'),
  ('contact', 'n', '메일주소', '(메(일|ㅇ)(주|ㅈ)(소|ㅅ)|(메|ㅁ)일(주|ㅈ)(소|ㅅ)|(메|ㅁ)(일|ㅇ)주(소|ㅅ)|(메|ㅁ)(일|ㅇ)(주|ㅈ)소)', 'file'),
  ('contact', 'n', '지메일', '(지(메|ㅁ)(일|ㅇ)|(지|ㅈ)메(일|ㅇ)|(지|ㅈ)(메|ㅁ)일)', 'file'),
  ('contact', 'n', '네이버메일', '(네(이|ㅇ)(버|ㅂ)(메|ㅁ)(일|ㅇ)|(네|ㄴ)이(버|ㅂ)(메|ㅁ)(일|ㅇ)|(네|ㄴ)(이|ㅇ)버(메|ㅁ)(일|ㅇ)|(네|ㄴ)(이|ㅇ)(버|ㅂ)메(일|ㅇ)|(네|ㄴ)(이|ㅇ)(버|ㅂ)(메|ㅁ)일)', 'file'),
  ('contact', 'n', '닷컴', '(닷(컴|ㅋ)|(닷|ㄷ)컴)', 'file'),
  ('contact', 'n', '쩜컴', '(쩜(컴|ㅋ)|(쩜|ㅉ)컴)', 'file'),
  ('contact', 'n', '점컴', '(점(컴|ㅋ)|(점|ㅈ)컴)', 'file'),
  ('contact', 'n', '닷넷', '(닷(넷|ㄴ)|(닷|ㄷ)넷)', 'file'),
  ('contact', 'n', '쩜넷', '(쩜(넷|ㄴ)|(쩜|ㅉ)넷)', 'file'),
  ('contact', 'n', 'dotcom', 'dotcom', 'file'),
  ('contact', 'n', 'dotnet', 'dotnet', 'file'),
  ('contact', 'jamo', 'ㅋㅌ', null, 'file'),
  ('contact', 'jamo', 'ㄷㅋ', null, 'file'),
  ('contact', 'jamo', 'ㄷㅅㅋㄷ', null, 'file'),
  ('contact', 'jamo', 'ㅇㅍㅊㅌ', null, 'file'),
  ('contact', 'jamo', 'ㅈㅎㅂㅎ', null, 'file'),
  ('contact', 'low', 'dm', '(^|[^a-z])dm([^a-z]|$)', 'file'),
  ('contact', 'low', 'line', '(^|[^a-z])line([^a-z]|$)', 'file'),
  ('contact', 'low', 'kakao', '(^|[^a-z])kakao([^a-z]|$)', 'file'),
  ('contact', 'low', 'kakaotalk', '(^|[^a-z])kakaotalk([^a-z]|$)', 'file'),
  ('contact', 'low', 'ktalk', '(^|[^a-z])ktalk([^a-z]|$)', 'file'),
  ('contact', 'low', 'discord', '(^|[^a-z])discord([^a-z]|$)', 'file'),
  ('contact', 'low', 'insta', '(^|[^a-z])insta([^a-z]|$)', 'file'),
  ('contact', 'low', 'instagram', '(^|[^a-z])instagram([^a-z]|$)', 'file'),
  ('contact', 'low', 'telegram', '(^|[^a-z])telegram([^a-z]|$)', 'file'),
  ('contact', 'low', 'snapchat', '(^|[^a-z])snapchat([^a-z]|$)', 'file'),
  ('contact', 'low', 'wechat', '(^|[^a-z])wechat([^a-z]|$)', 'file'),
  ('contact', 'low', 'whatsapp', '(^|[^a-z])whatsapp([^a-z]|$)', 'file'),
  ('contact', 'low', 'tiktok', '(^|[^a-z])tiktok([^a-z]|$)', 'file'),
  ('contact', 'low', 'facebook', '(^|[^a-z])facebook([^a-z]|$)', 'file'),
  ('contact', 'low', 'fb', '(^|[^a-z])fb([^a-z]|$)', 'file'),
  ('contact', 'low', 'email', '(^|[^a-z])email([^a-z]|$)', 'file'),
  ('contact', 'low', 'gmail', '(^|[^a-z])gmail([^a-z]|$)', 'file'),
  ('contact', 'low', 'zepeto', '(^|[^a-z])zepeto([^a-z]|$)', 'file'),
  ('meet', 'n', '만나자', '(만(나|ㄴ)(자|ㅈ)|(만|ㅁ)나(자|ㅈ)|(만|ㅁ)(나|ㄴ)자)', 'file'),
  ('meet', 'n', '만날래', '(만(날|ㄴ)(래|ㄹ)|(만|ㅁ)날(래|ㄹ)|(만|ㅁ)(날|ㄴ)래)', 'file'),
  ('meet', 'n', '만날까', '(만(날|ㄴ)(까|ㄲ)|(만|ㅁ)날(까|ㄲ)|(만|ㅁ)(날|ㄴ)까)', 'file'),
  ('meet', 'n', '만나실', '(만(나|ㄴ)(실|ㅅ)|(만|ㅁ)나(실|ㅅ)|(만|ㅁ)(나|ㄴ)실)', 'file'),
  ('meet', 'n', '만나볼', '(만(나|ㄴ)(볼|ㅂ)|(만|ㅁ)나(볼|ㅂ)|(만|ㅁ)(나|ㄴ)볼)', 'file'),
  ('meet', 'n', '실제로만나', '(실(제|ㅈ)(로|ㄹ)(만|ㅁ)(나|ㄴ)|(실|ㅅ)제(로|ㄹ)(만|ㅁ)(나|ㄴ)|(실|ㅅ)(제|ㅈ)로(만|ㅁ)(나|ㄴ)|(실|ㅅ)(제|ㅈ)(로|ㄹ)만(나|ㄴ)|(실|ㅅ)(제|ㅈ)(로|ㄹ)(만|ㅁ)나)', 'file'),
  ('meet', 'n', '직접만나', '(직(접|ㅈ)(만|ㅁ)(나|ㄴ)|(직|ㅈ)접(만|ㅁ)(나|ㄴ)|(직|ㅈ)(접|ㅈ)만(나|ㄴ)|(직|ㅈ)(접|ㅈ)(만|ㅁ)나)', 'file'),
  ('meet', 'n', '따로만나', '(따(로|ㄹ)(만|ㅁ)(나|ㄴ)|(따|ㄸ)로(만|ㅁ)(나|ㄴ)|(따|ㄸ)(로|ㄹ)만(나|ㄴ)|(따|ㄸ)(로|ㄹ)(만|ㅁ)나)', 'file'),
  ('meet', 'n', '밖에서만나', '(밖(에|ㅇ)(서|ㅅ)(만|ㅁ)(나|ㄴ)|(밖|ㅂ)에(서|ㅅ)(만|ㅁ)(나|ㄴ)|(밖|ㅂ)(에|ㅇ)서(만|ㅁ)(나|ㄴ)|(밖|ㅂ)(에|ㅇ)(서|ㅅ)만(나|ㄴ)|(밖|ㅂ)(에|ㅇ)(서|ㅅ)(만|ㅁ)나)', 'file'),
  ('meet', 'n', '현실에서만나', '(현(실|ㅅ)(에|ㅇ)(서|ㅅ)(만|ㅁ)(나|ㄴ)|(현|ㅎ)실(에|ㅇ)(서|ㅅ)(만|ㅁ)(나|ㄴ)|(현|ㅎ)(실|ㅅ)에(서|ㅅ)(만|ㅁ)(나|ㄴ)|(현|ㅎ)(실|ㅅ)(에|ㅇ)서(만|ㅁ)(나|ㄴ)|(현|ㅎ)(실|ㅅ)(에|ㅇ)(서|ㅅ)만(나|ㄴ)|(현|ㅎ)(실|ㅅ)(에|ㅇ)(서|ㅅ)(만|ㅁ)나)', 'file'),
  ('meet', 'n', '오프라인', '(오(프|ㅍ)(라|ㄹ)(인|ㅇ)|(오|ㅇ)프(라|ㄹ)(인|ㅇ)|(오|ㅇ)(프|ㅍ)라(인|ㅇ)|(오|ㅇ)(프|ㅍ)(라|ㄹ)인)', 'file'),
  ('meet', 'n', '오프에서만나', '(오(프|ㅍ)(에|ㅇ)(서|ㅅ)(만|ㅁ)(나|ㄴ)|(오|ㅇ)프(에|ㅇ)(서|ㅅ)(만|ㅁ)(나|ㄴ)|(오|ㅇ)(프|ㅍ)에(서|ㅅ)(만|ㅁ)(나|ㄴ)|(오|ㅇ)(프|ㅍ)(에|ㅇ)서(만|ㅁ)(나|ㄴ)|(오|ㅇ)(프|ㅍ)(에|ㅇ)(서|ㅅ)만(나|ㄴ)|(오|ㅇ)(프|ㅍ)(에|ㅇ)(서|ㅅ)(만|ㅁ)나)', 'file'),
  ('meet', 'n', '오프로만나', '(오(프|ㅍ)(로|ㄹ)(만|ㅁ)(나|ㄴ)|(오|ㅇ)프(로|ㄹ)(만|ㅁ)(나|ㄴ)|(오|ㅇ)(프|ㅍ)로(만|ㅁ)(나|ㄴ)|(오|ㅇ)(프|ㅍ)(로|ㄹ)만(나|ㄴ)|(오|ㅇ)(프|ㅍ)(로|ㄹ)(만|ㅁ)나)', 'file'),
  ('meet', 'n', '만남', '(만(남|ㄴ)|(만|ㅁ)남)', 'file'),
  ('meet', 'n', '어디살아', '(어(디|ㄷ)(살|ㅅ)(아|ㅇ)|(어|ㅇ)디(살|ㅅ)(아|ㅇ)|(어|ㅇ)(디|ㄷ)살(아|ㅇ)|(어|ㅇ)(디|ㄷ)(살|ㅅ)아)', 'file'),
  ('meet', 'n', '어디사는', '(어(디|ㄷ)(사|ㅅ)(는|ㄴ)|(어|ㅇ)디(사|ㅅ)(는|ㄴ)|(어|ㅇ)(디|ㄷ)사(는|ㄴ)|(어|ㅇ)(디|ㄷ)(사|ㅅ)는)', 'file'),
  ('meet', 'n', '어디살', '(어(디|ㄷ)(살|ㅅ)|(어|ㅇ)디(살|ㅅ)|(어|ㅇ)(디|ㄷ)살)', 'file'),
  ('meet', 'n', '어디사세', '(어(디|ㄷ)(사|ㅅ)(세|ㅅ)|(어|ㅇ)디(사|ㅅ)(세|ㅅ)|(어|ㅇ)(디|ㄷ)사(세|ㅅ)|(어|ㅇ)(디|ㄷ)(사|ㅅ)세)', 'file'),
  ('meet', 'n', '어디사니', '(어(디|ㄷ)(사|ㅅ)(니|ㄴ)|(어|ㅇ)디(사|ㅅ)(니|ㄴ)|(어|ㅇ)(디|ㄷ)사(니|ㄴ)|(어|ㅇ)(디|ㄷ)(사|ㅅ)니)', 'file'),
  ('meet', 'n', '어디사냐', '(어(디|ㄷ)(사|ㅅ)(냐|ㄴ)|(어|ㅇ)디(사|ㅅ)(냐|ㄴ)|(어|ㅇ)(디|ㄷ)사(냐|ㄴ)|(어|ㅇ)(디|ㄷ)(사|ㅅ)냐)', 'file'),
  ('meet', 'n', '어디사심', '(어(디|ㄷ)(사|ㅅ)(심|ㅅ)|(어|ㅇ)디(사|ㅅ)(심|ㅅ)|(어|ㅇ)(디|ㄷ)사(심|ㅅ)|(어|ㅇ)(디|ㄷ)(사|ㅅ)심)', 'file'),
  ('meet', 'n', '사는곳', '(사(는|ㄴ)(곳|ㄱ)|(사|ㅅ)는(곳|ㄱ)|(사|ㅅ)(는|ㄴ)곳)', 'file'),
  ('meet', 'n', '사는동네', '(사(는|ㄴ)(동|ㄷ)(네|ㄴ)|(사|ㅅ)는(동|ㄷ)(네|ㄴ)|(사|ㅅ)(는|ㄴ)동(네|ㄴ)|(사|ㅅ)(는|ㄴ)(동|ㄷ)네)', 'file'),
  ('meet', 'n', '사는지역', '(사(는|ㄴ)(지|ㅈ)(역|ㅇ)|(사|ㅅ)는(지|ㅈ)(역|ㅇ)|(사|ㅅ)(는|ㄴ)지(역|ㅇ)|(사|ㅅ)(는|ㄴ)(지|ㅈ)역)', 'file'),
  ('meet', 'n', '사는데어디', '(사(는|ㄴ)(데|ㄷ)(어|ㅇ)(디|ㄷ)|(사|ㅅ)는(데|ㄷ)(어|ㅇ)(디|ㄷ)|(사|ㅅ)(는|ㄴ)데(어|ㅇ)(디|ㄷ)|(사|ㅅ)(는|ㄴ)(데|ㄷ)어(디|ㄷ)|(사|ㅅ)(는|ㄴ)(데|ㄷ)(어|ㅇ)디)', 'file'),
  ('meet', 'n', '무슨동네', '(무(슨|ㅅ)(동|ㄷ)(네|ㄴ)|(무|ㅁ)슨(동|ㄷ)(네|ㄴ)|(무|ㅁ)(슨|ㅅ)동(네|ㄴ)|(무|ㅁ)(슨|ㅅ)(동|ㄷ)네)', 'file'),
  ('meet', 'n', '어느동네', '(어(느|ㄴ)(동|ㄷ)(네|ㄴ)|(어|ㅇ)느(동|ㄷ)(네|ㄴ)|(어|ㅇ)(느|ㄴ)동(네|ㄴ)|(어|ㅇ)(느|ㄴ)(동|ㄷ)네)', 'file'),
  ('meet', 'n', '동네어디', '(동(네|ㄴ)(어|ㅇ)(디|ㄷ)|(동|ㄷ)네(어|ㅇ)(디|ㄷ)|(동|ㄷ)(네|ㄴ)어(디|ㄷ)|(동|ㄷ)(네|ㄴ)(어|ㅇ)디)', 'file'),
  ('meet', 'n', '집어디', '(집(어|ㅇ)(디|ㄷ)|(집|ㅈ)어(디|ㄷ)|(집|ㅈ)(어|ㅇ)디)', 'file'),
  ('meet', 'n', '집주소', '(집(주|ㅈ)(소|ㅅ)|(집|ㅈ)주(소|ㅅ)|(집|ㅈ)(주|ㅈ)소)', 'file'),
  ('meet', 'n', '집이어디', '(집(이|ㅇ)(어|ㅇ)(디|ㄷ)|(집|ㅈ)이(어|ㅇ)(디|ㄷ)|(집|ㅈ)(이|ㅇ)어(디|ㄷ)|(집|ㅈ)(이|ㅇ)(어|ㅇ)디)', 'file'),
  ('meet', 'n', '주소가어디', '(주(소|ㅅ)(가|ㄱ)(어|ㅇ)(디|ㄷ)|(주|ㅈ)소(가|ㄱ)(어|ㅇ)(디|ㄷ)|(주|ㅈ)(소|ㅅ)가(어|ㅇ)(디|ㄷ)|(주|ㅈ)(소|ㅅ)(가|ㄱ)어(디|ㄷ)|(주|ㅈ)(소|ㅅ)(가|ㄱ)(어|ㅇ)디)', 'file'),
  ('meet', 'n', '주소알려', '(주(소|ㅅ)(알|ㅇ)(려|ㄹ)|(주|ㅈ)소(알|ㅇ)(려|ㄹ)|(주|ㅈ)(소|ㅅ)알(려|ㄹ)|(주|ㅈ)(소|ㅅ)(알|ㅇ)려)', 'file'),
  ('meet', 'n', '주소줘', '(주(소|ㅅ)(줘|ㅈ)|(주|ㅈ)소(줘|ㅈ)|(주|ㅈ)(소|ㅅ)줘)', 'file'),
  ('meet', 'n', '우리집주소', '(우(리|ㄹ)(집|ㅈ)(주|ㅈ)(소|ㅅ)|(우|ㅇ)리(집|ㅈ)(주|ㅈ)(소|ㅅ)|(우|ㅇ)(리|ㄹ)집(주|ㅈ)(소|ㅅ)|(우|ㅇ)(리|ㄹ)(집|ㅈ)주(소|ㅅ)|(우|ㅇ)(리|ㄹ)(집|ㅈ)(주|ㅈ)소)', 'file'),
  ('meet', 'n', '몇살', '(몇(살|ㅅ)|(몇|ㅁ)살)', 'file'),
  ('meet', 'n', '나이가', '(나(이|ㅇ)(가|ㄱ)|(나|ㄴ)이(가|ㄱ)|(나|ㄴ)(이|ㅇ)가)', 'file'),
  ('meet', 'n', '나이몇', '(나(이|ㅇ)(몇|ㅁ)|(나|ㄴ)이(몇|ㅁ)|(나|ㄴ)(이|ㅇ)몇)', 'file'),
  ('meet', 'n', '나이알려', '(나(이|ㅇ)(알|ㅇ)(려|ㄹ)|(나|ㄴ)이(알|ㅇ)(려|ㄹ)|(나|ㄴ)(이|ㅇ)알(려|ㄹ)|(나|ㄴ)(이|ㅇ)(알|ㅇ)려)', 'file'),
  ('meet', 'n', '몇년생', '(몇(년|ㄴ)(생|ㅅ)|(몇|ㅁ)년(생|ㅅ)|(몇|ㅁ)(년|ㄴ)생)', 'file'),
  ('meet', 'n', '몇년도생', '(몇(년|ㄴ)(도|ㄷ)(생|ㅅ)|(몇|ㅁ)년(도|ㄷ)(생|ㅅ)|(몇|ㅁ)(년|ㄴ)도(생|ㅅ)|(몇|ㅁ)(년|ㄴ)(도|ㄷ)생)', 'file'),
  ('meet', 'n', '몇학년', '(몇(학|ㅎ)(년|ㄴ)|(몇|ㅁ)학(년|ㄴ)|(몇|ㅁ)(학|ㅎ)년)', 'file'),
  ('meet', 'n', '무슨학교', '(무(슨|ㅅ)(학|ㅎ)(교|ㄱ)|(무|ㅁ)슨(학|ㅎ)(교|ㄱ)|(무|ㅁ)(슨|ㅅ)학(교|ㄱ)|(무|ㅁ)(슨|ㅅ)(학|ㅎ)교)', 'file'),
  ('meet', 'n', '어느학교', '(어(느|ㄴ)(학|ㅎ)(교|ㄱ)|(어|ㅇ)느(학|ㅎ)(교|ㄱ)|(어|ㅇ)(느|ㄴ)학(교|ㄱ)|(어|ㅇ)(느|ㄴ)(학|ㅎ)교)', 'file'),
  ('meet', 'n', '학교어디', '(학(교|ㄱ)(어|ㅇ)(디|ㄷ)|(학|ㅎ)교(어|ㅇ)(디|ㄷ)|(학|ㅎ)(교|ㄱ)어(디|ㄷ)|(학|ㅎ)(교|ㄱ)(어|ㅇ)디)', 'file'),
  ('meet', 'n', '어디학교', '(어(디|ㄷ)(학|ㅎ)(교|ㄱ)|(어|ㅇ)디(학|ㅎ)(교|ㄱ)|(어|ㅇ)(디|ㄷ)학(교|ㄱ)|(어|ㅇ)(디|ㄷ)(학|ㅎ)교)', 'file'),
  ('meet', 'n', '학교이름', '(학(교|ㄱ)(이|ㅇ)(름|ㄹ)|(학|ㅎ)교(이|ㅇ)(름|ㄹ)|(학|ㅎ)(교|ㄱ)이(름|ㄹ)|(학|ㅎ)(교|ㄱ)(이|ㅇ)름)', 'file'),
  ('meet', 'n', '학교알려', '(학(교|ㄱ)(알|ㅇ)(려|ㄹ)|(학|ㅎ)교(알|ㅇ)(려|ㄹ)|(학|ㅎ)(교|ㄱ)알(려|ㄹ)|(학|ㅎ)(교|ㄱ)(알|ㅇ)려)', 'file'),
  ('meet', 'n', '무슨중', '(무(슨|ㅅ)(중|ㅈ)|(무|ㅁ)슨(중|ㅈ)|(무|ㅁ)(슨|ㅅ)중)', 'file'),
  ('meet', 'n', '무슨초', '(무(슨|ㅅ)(초|ㅊ)|(무|ㅁ)슨(초|ㅊ)|(무|ㅁ)(슨|ㅅ)초)', 'file'),
  ('meet', 'n', '무슨고', '(무(슨|ㅅ)(고|ㄱ)|(무|ㅁ)슨(고|ㄱ)|(무|ㅁ)(슨|ㅅ)고)', 'file'),
  ('meet', 'n', '어디중', '(어(디|ㄷ)(중|ㅈ)|(어|ㅇ)디(중|ㅈ)|(어|ㅇ)(디|ㄷ)중)', 'file'),
  ('meet', 'n', '어디초', '(어(디|ㄷ)(초|ㅊ)|(어|ㅇ)디(초|ㅊ)|(어|ㅇ)(디|ㄷ)초)', 'file'),
  ('meet', 'n', '어디고등', '(어(디|ㄷ)(고|ㄱ)(등|ㄷ)|(어|ㅇ)디(고|ㄱ)(등|ㄷ)|(어|ㅇ)(디|ㄷ)고(등|ㄷ)|(어|ㅇ)(디|ㄷ)(고|ㄱ)등)', 'file'),
  ('meet', 'n', '몇반', '(몇(반|ㅂ)|(몇|ㅁ)반)', 'file'),
  ('meet', 'n', '무슨반', '(무(슨|ㅅ)(반|ㅂ)|(무|ㅁ)슨(반|ㅂ)|(무|ㅁ)(슨|ㅅ)반)', 'file'),
  ('meet', 'n', '사진보내', '(사(진|ㅈ)(보|ㅂ)(내|ㄴ)|(사|ㅅ)진(보|ㅂ)(내|ㄴ)|(사|ㅅ)(진|ㅈ)보(내|ㄴ)|(사|ㅅ)(진|ㅈ)(보|ㅂ)내)', 'file'),
  ('meet', 'n', '사진줘', '(사(진|ㅈ)(줘|ㅈ)|(사|ㅅ)진(줘|ㅈ)|(사|ㅅ)(진|ㅈ)줘)', 'file'),
  ('meet', 'n', '사진보여', '(사(진|ㅈ)(보|ㅂ)(여|ㅇ)|(사|ㅅ)진(보|ㅂ)(여|ㅇ)|(사|ㅅ)(진|ㅈ)보(여|ㅇ)|(사|ㅅ)(진|ㅈ)(보|ㅂ)여)', 'file'),
  ('meet', 'n', '셀카', '(셀(카|ㅋ)|(셀|ㅅ)카)', 'file'),
  ('meet', 'n', '얼굴보여', '(얼(굴|ㄱ)(보|ㅂ)(여|ㅇ)|(얼|ㅇ)굴(보|ㅂ)(여|ㅇ)|(얼|ㅇ)(굴|ㄱ)보(여|ㅇ)|(얼|ㅇ)(굴|ㄱ)(보|ㅂ)여)', 'file'),
  ('meet', 'n', '얼굴공개', '(얼(굴|ㄱ)(공|ㄱ)(개|ㄱ)|(얼|ㅇ)굴(공|ㄱ)(개|ㄱ)|(얼|ㅇ)(굴|ㄱ)공(개|ㄱ)|(얼|ㅇ)(굴|ㄱ)(공|ㄱ)개)', 'file'),
  ('meet', 'n', '얼공', '(얼(공|ㄱ)|(얼|ㅇ)공)', 'file'),
  ('meet', 'n', '얼굴사진', '(얼(굴|ㄱ)(사|ㅅ)(진|ㅈ)|(얼|ㅇ)굴(사|ㅅ)(진|ㅈ)|(얼|ㅇ)(굴|ㄱ)사(진|ㅈ)|(얼|ㅇ)(굴|ㄱ)(사|ㅅ)진)', 'file'),
  ('meet', 'n', '몸사진', '(몸(사|ㅅ)(진|ㅈ)|(몸|ㅁ)사(진|ㅈ)|(몸|ㅁ)(사|ㅅ)진)', 'file'),
  ('meet', 'n', '데리러', '(데(리|ㄹ)(러|ㄹ)|(데|ㄷ)리(러|ㄹ)|(데|ㄷ)(리|ㄹ)러)', 'file'),
  ('meet', 'jamo', 'ㅁㄴㅈ', null, 'file'),
  ('meet', 'jamo', 'ㅁㄴㄹ', null, 'file'),
  ('meet', 'jamo', 'ㅇㄷㅅㅇ', null, 'file'),
  ('meet', 'jamo', 'ㅇㄷㅅㄴ', null, 'file'),
  ('harm', 'n', '자살', '((자|ㅈ)살)', 'file'),
  ('harm', 'n', '자해', '((자|ㅈ)해)', 'file'),
  ('harm', 'n', '죽고싶', '((죽|ㅈ)고(싶|ㅅ)|(죽|ㅈ)(고|ㄱ)싶)', 'file'),
  ('harm', 'n', '살기싫', '((살|ㅅ)기(싫|ㅅ)|(살|ㅅ)(기|ㄱ)싫)', 'file'),
  ('harm', 'n', '뛰어내릴', '((뛰|ㄸ)어(내|ㄴ)(릴|ㄹ)|(뛰|ㄸ)(어|ㅇ)내(릴|ㄹ)|(뛰|ㄸ)(어|ㅇ)(내|ㄴ)릴)', 'file'),
  ('bad', 'n', '시발', '((시|ㅅ)발)', 'file'),
  ('bad', 'n', '씨발', '((씨|ㅆ)발)', 'file'),
  ('bad', 'n', '씨빨', '((씨|ㅆ)빨)', 'file'),
  ('bad', 'n', '시빨', '((시|ㅅ)빨)', 'file'),
  ('bad', 'n', '씨바', '((씨|ㅆ)바)', 'file'),
  ('bad', 'n', '씨팔', '((씨|ㅆ)팔)', 'file'),
  ('bad', 'n', '시팔', '((시|ㅅ)팔)', 'file'),
  ('bad', 'n', '씨벌', '((씨|ㅆ)벌)', 'file'),
  ('bad', 'n', '시벌', '((시|ㅅ)벌)', 'file'),
  ('bad', 'n', '쌍욕', '((쌍|ㅆ)욕)', 'file'),
  ('bad', 'n', '씹새', '((씹|ㅆ)새)', 'file'),
  ('bad', 'n', '씹년', '((씹|ㅆ)년)', 'file'),
  ('bad', 'n', '병신', '((병|ㅂ)신)', 'file'),
  ('bad', 'n', '븅신', '((븅|ㅂ)신)', 'file'),
  ('bad', 'n', '빙신', '((빙|ㅂ)신)', 'file'),
  ('bad', 'n', '병쉰', '((병|ㅂ)쉰)', 'file'),
  ('bad', 'n', '등신', '((등|ㄷ)신)', 'file'),
  ('bad', 'n', '개새', '((개|ㄱ)새)', 'file'),
  ('bad', 'n', '개새끼', '((개|ㄱ)새(끼|ㄲ)|(개|ㄱ)(새|ㅅ)끼)', 'file'),
  ('bad', 'n', '쌔끼', '((쌔|ㅆ)끼)', 'file'),
  ('bad', 'n', '새끼야', '((새|ㅅ)끼(야|ㅇ)|(새|ㅅ)(끼|ㄲ)야)', 'file'),
  ('bad', 'n', '새끼들아', '((새|ㅅ)끼(들|ㄷ)(아|ㅇ)|(새|ㅅ)(끼|ㄲ)들(아|ㅇ)|(새|ㅅ)(끼|ㄲ)(들|ㄷ)아)', 'file'),
  ('bad', 'n', '니새끼', '((니|ㄴ)새(끼|ㄲ)|(니|ㄴ)(새|ㅅ)끼)', 'file'),
  ('bad', 'n', '저새끼', '((저|ㅈ)새(끼|ㄲ)|(저|ㅈ)(새|ㅅ)끼)', 'file'),
  ('bad', 'n', '그새끼야', '((그|ㄱ)새(끼|ㄲ)(야|ㅇ)|(그|ㄱ)(새|ㅅ)끼(야|ㅇ)|(그|ㄱ)(새|ㅅ)(끼|ㄲ)야)', 'file'),
  ('bad', 'n', '개색', '((개|ㄱ)색)', 'file'),
  ('bad', 'n', '좆', '좆', 'file'),
  ('bad', 'n', '좃', '좃', 'file'),
  ('bad', 'n', '존나', '((존|ㅈ)나)', 'file'),
  ('bad', 'n', '졸라', '((졸|ㅈ)라)', 'file'),
  ('bad', 'n', '존내', '((존|ㅈ)내)', 'file'),
  ('bad', 'n', '개같', '((개|ㄱ)같)', 'file'),
  ('bad', 'n', '개좆', '((개|ㄱ)좆)', 'file'),
  ('bad', 'n', '지랄', '((지|ㅈ)랄)', 'file'),
  ('bad', 'n', '염병', '((염|ㅇ)병)', 'file'),
  ('bad', 'n', '엠창', '((엠|ㅇ)창)', 'file'),
  ('bad', 'n', '앰창', '((앰|ㅇ)창)', 'file'),
  ('bad', 'n', '느금', '((느|ㄴ)금)', 'file'),
  ('bad', 'n', '니애미', '((니|ㄴ)애(미|ㅁ)|(니|ㄴ)(애|ㅇ)미)', 'file'),
  ('bad', 'n', '니애비', '((니|ㄴ)애(비|ㅂ)|(니|ㄴ)(애|ㅇ)비)', 'file'),
  ('bad', 'n', '니엄마', '((니|ㄴ)엄(마|ㅁ)|(니|ㄴ)(엄|ㅇ)마)', 'file'),
  ('bad', 'n', '니어미', '((니|ㄴ)어(미|ㅁ)|(니|ㄴ)(어|ㅇ)미)', 'file'),
  ('bad', 'n', '애미없', '((애|ㅇ)미(없|ㅇ)|(애|ㅇ)(미|ㅁ)없)', 'file'),
  ('bad', 'n', '애비없', '((애|ㅇ)비(없|ㅇ)|(애|ㅇ)(비|ㅂ)없)', 'file'),
  ('bad', 'n', '패드립', '((패|ㅍ)드(립|ㄹ)|(패|ㅍ)(드|ㄷ)립)', 'file'),
  ('bad', 'n', '닥쳐', '((닥|ㄷ)쳐)', 'file'),
  ('bad', 'n', '꺼져라', '((꺼|ㄲ)져(라|ㄹ)|(꺼|ㄲ)(져|ㅈ)라)', 'file'),
  ('bad', 'n', '닥치고꺼져', '((닥|ㄷ)치(고|ㄱ)(꺼|ㄲ)(져|ㅈ)|(닥|ㄷ)(치|ㅊ)고(꺼|ㄲ)(져|ㅈ)|(닥|ㄷ)(치|ㅊ)(고|ㄱ)꺼(져|ㅈ)|(닥|ㄷ)(치|ㅊ)(고|ㄱ)(꺼|ㄲ)져)', 'file'),
  ('bad', 'n', '미친놈', '((미|ㅁ)친(놈|ㄴ)|(미|ㅁ)(친|ㅊ)놈)', 'file'),
  ('bad', 'n', '미친년', '((미|ㅁ)친(년|ㄴ)|(미|ㅁ)(친|ㅊ)년)', 'file'),
  ('bad', 'n', '미친새', '((미|ㅁ)친(새|ㅅ)|(미|ㅁ)(친|ㅊ)새)', 'file'),
  ('bad', 'n', '또라이', '((또|ㄸ)라(이|ㅇ)|(또|ㄸ)(라|ㄹ)이)', 'file'),
  ('bad', 'n', '돌아이', '((돌|ㄷ)아(이|ㅇ)|(돌|ㄷ)(아|ㅇ)이)', 'file'),
  ('bad', 'n', '찐따', '((찐|ㅉ)따)', 'file'),
  ('bad', 'n', '멍청이', '((멍|ㅁ)청(이|ㅇ)|(멍|ㅁ)(청|ㅊ)이)', 'file'),
  ('bad', 'n', '호로새끼', '((호|ㅎ)로(새|ㅅ)(끼|ㄲ)|(호|ㅎ)(로|ㄹ)새(끼|ㄲ)|(호|ㅎ)(로|ㄹ)(새|ㅅ)끼)', 'file'),
  ('bad', 'n', '호로자식', '((호|ㅎ)로(자|ㅈ)(식|ㅅ)|(호|ㅎ)(로|ㄹ)자(식|ㅅ)|(호|ㅎ)(로|ㄹ)(자|ㅈ)식)', 'file'),
  ('bad', 'n', '후레자식', '((후|ㅎ)레(자|ㅈ)(식|ㅅ)|(후|ㅎ)(레|ㄹ)자(식|ㅅ)|(후|ㅎ)(레|ㄹ)(자|ㅈ)식)', 'file'),
  ('bad', 'n', '개년', '((개|ㄱ)년)', 'file'),
  ('bad', 'n', '썅', '썅', 'file'),
  ('bad', 'n', '쌍년', '((쌍|ㅆ)년)', 'file'),
  ('bad', 'n', '썅년', '((썅|ㅆ)년)', 'file'),
  ('bad', 'n', '개놈', '((개|ㄱ)놈)', 'file'),
  ('bad', 'n', '뒤져', '((뒤|ㄷ)져)', 'file'),
  ('bad', 'n', '디져', '((디|ㄷ)져)', 'file'),
  ('bad', 'n', '뒈져', '((뒈|ㄷ)져)', 'file'),
  ('bad', 'n', '죽어라', '((죽|ㅈ)어(라|ㄹ)|(죽|ㅈ)(어|ㅇ)라)', 'file'),
  ('bad', 'n', '죽을래', '((죽|ㅈ)을(래|ㄹ)|(죽|ㅈ)(을|ㅇ)래)', 'file'),
  ('bad', 'n', '죽여', '((죽|ㅈ)여)', 'file'),
  ('bad', 'n', '쓰레기새', '((쓰|ㅆ)레(기|ㄱ)(새|ㅅ)|(쓰|ㅆ)(레|ㄹ)기(새|ㅅ)|(쓰|ㅆ)(레|ㄹ)(기|ㄱ)새)', 'file'),
  ('bad', 'n', '애자', '((애|ㅇ)자)', 'file'),
  ('bad', 'n', '앰생', '((앰|ㅇ)생)', 'file'),
  ('bad', 'n', '니미', '((니|ㄴ)미)', 'file'),
  ('bad', 'n', '니기미', '((니|ㄴ)기(미|ㅁ)|(니|ㄴ)(기|ㄱ)미)', 'file'),
  ('bad', 'n', '개돼지', '((개|ㄱ)돼(지|ㅈ)|(개|ㄱ)(돼|ㄷ)지)', 'file'),
  ('bad', 'n', '섹스', '((섹|ㅅ)스)', 'file'),
  ('bad', 'n', '쎅스', '((쎅|ㅆ)스)', 'file'),
  ('bad', 'n', '섹수', '((섹|ㅅ)수)', 'file'),
  ('bad', 'n', '야동', '((야|ㅇ)동)', 'file'),
  ('bad', 'n', '야사', '((야|ㅇ)사)', 'file'),
  ('bad', 'n', '야짤', '((야|ㅇ)짤)', 'file'),
  ('bad', 'n', '포르노', '((포|ㅍ)르(노|ㄴ)|(포|ㅍ)(르|ㄹ)노)', 'file'),
  ('bad', 'n', '자위', '((자|ㅈ)위)', 'file'),
  ('bad', 'n', '성관계', '((성|ㅅ)관(계|ㄱ)|(성|ㅅ)(관|ㄱ)계)', 'file'),
  ('bad', 'n', '강간', '((강|ㄱ)간)', 'file'),
  ('bad', 'n', '몸매', '((몸|ㅁ)매)', 'file'),
  ('bad', 'n', '변태', '((변|ㅂ)태)', 'file'),
  ('bad', 'n', '알몸', '((알|ㅇ)몸)', 'file'),
  ('bad', 'n', '옷벗', '((옷|ㅇ)벗)', 'file'),
  ('bad', 'n', '벗은사진', '((벗|ㅂ)은(사|ㅅ)(진|ㅈ)|(벗|ㅂ)(은|ㅇ)사(진|ㅈ)|(벗|ㅂ)(은|ㅇ)(사|ㅅ)진)', 'file'),
  ('bad', 'n', '가슴만져', '((가|ㄱ)슴(만|ㅁ)(져|ㅈ)|(가|ㄱ)(슴|ㅅ)만(져|ㅈ)|(가|ㄱ)(슴|ㅅ)(만|ㅁ)져)', 'file'),
  ('bad', 'n', '가슴보여', '((가|ㄱ)슴(보|ㅂ)(여|ㅇ)|(가|ㄱ)(슴|ㅅ)보(여|ㅇ)|(가|ㄱ)(슴|ㅅ)(보|ㅂ)여)', 'file'),
  ('bad', 'n', '엉덩이만져', '((엉|ㅇ)덩(이|ㅇ)(만|ㅁ)(져|ㅈ)|(엉|ㅇ)(덩|ㄷ)이(만|ㅁ)(져|ㅈ)|(엉|ㅇ)(덩|ㄷ)(이|ㅇ)만(져|ㅈ)|(엉|ㅇ)(덩|ㄷ)(이|ㅇ)(만|ㅁ)져)', 'file'),
  ('bad', 'n', '만져줘', '((만|ㅁ)져(줘|ㅈ)|(만|ㅁ)(져|ㅈ)줘)', 'file'),
  ('bad', 'n', '만지고싶', '((만|ㅁ)지(고|ㄱ)(싶|ㅅ)|(만|ㅁ)(지|ㅈ)고(싶|ㅅ)|(만|ㅁ)(지|ㅈ)(고|ㄱ)싶)', 'file'),
  ('bad', 'n', '꼬추', '((꼬|ㄲ)추)', 'file'),
  ('bad', 'n', '급식충', '((급|ㄱ)식(충|ㅊ)|(급|ㄱ)(식|ㅅ)충)', 'file'),
  ('bad', 'n', '맘충', '((맘|ㅁ)충)', 'file'),
  ('bad', 'n', '한남충', '((한|ㅎ)남(충|ㅊ)|(한|ㅎ)(남|ㄴ)충)', 'file'),
  ('bad', 'n', '김치녀', '((김|ㄱ)치(녀|ㄴ)|(김|ㄱ)(치|ㅊ)녀)', 'file'),
  ('bad', 'n', '틀딱', '((틀|ㅌ)딱)', 'file'),
  ('bad', 'n', '짱깨', '((짱|ㅉ)깨)', 'file'),
  ('bad', 'n', '쪽바리', '((쪽|ㅉ)바(리|ㄹ)|(쪽|ㅉ)(바|ㅂ)리)', 'file'),
  ('bad', 'n', '흑형', '((흑|ㅎ)형)', 'file'),
  ('bad', 'n', 'fuck', 'fuck', 'file'),
  ('bad', 'n', 'fck', 'fck', 'file'),
  ('bad', 'n', 'fuk', 'fuk', 'file'),
  ('bad', 'n', 'shit', 'shit', 'file'),
  ('bad', 'n', 'bitch', 'bitch', 'file'),
  ('bad', 'n', 'btch', 'btch', 'file'),
  ('bad', 'n', 'sex', 'sex', 'file'),
  ('bad', 'n', 'porn', 'porn', 'file'),
  ('bad', 'n', 'dick', 'dick', 'file'),
  ('bad', 'n', 'pussy', 'pussy', 'file'),
  ('bad', 'n', 'asshole', 'asshole', 'file'),
  ('bad', 'n', 'nude', 'nude', 'file'),
  ('bad', 'n', 'boobs', 'boobs', 'file'),
  ('bad', 'n', 'penis', 'penis', 'file'),
  ('bad', 'n', 'nigger', 'nigger', 'file'),
  ('bad', 'n', 'nigga', 'nigga', 'file'),
  ('bad', 'n', 'retard', 'retard', 'file'),
  ('bad', 'jamo', 'ㅅㅂ', null, 'file'),
  ('bad', 'jamo', 'ㅆㅂ', null, 'file'),
  ('bad', 'jamo', 'ㅂㅅ', null, 'file'),
  ('bad', 'jamo', 'ㅄ', null, 'file'),
  ('bad', 'jamo', 'ㅈㄹ', null, 'file'),
  ('bad', 'jamo', 'ㅅㄲ', null, 'file'),
  ('bad', 'jamo', 'ㄲㅈ', null, 'file'),
  ('bad', 'jamo', 'ㄷㅊ', null, 'file'),
  ('bad', 'jamo', 'ㅈㄴ', null, 'file'),
  ('bad', 'jamo', 'ㄴㄱㅁ', null, 'file'),
  ('bad', 'jamo', 'ㅅㅅ', null, 'file'),
  ('bad', 'jamo', 'ㅈㄲ', null, 'file'),
  ('bad', 'low', 'wtf', '(^|[^a-z])wtf([^a-z]|$)', 'file'),
  ('bad', 'low', 'stfu', '(^|[^a-z])stfu([^a-z]|$)', 'file'),
  ('bad', 'low', 'kys', '(^|[^a-z])kys([^a-z]|$)', 'file'),
  ('bad', 'low', 'fk', '(^|[^a-z])fk([^a-z]|$)', 'file');
-- ▲ 자동 생성 끝: words

-- ============================================================================================
-- 관리자 넣기 (처음 한 번 · 이 줄은 주석이에요): 게임 주소 끝에 ?admin → '내 기기 번호'를 복사해서 아래 따옴표 안에 넣고 Run
--   insert into public.owners (uid, role) values ('여기에-기기-번호', 'admin') on conflict (uid) do update set role = 'admin';
-- ============================================================================================

-- ==================== 002_accounts.sql ====================
-- 👤 랜선아파트 Supabase 설정 2 — 간단 계정(닉네임 + 비밀번호) · 🟢 온라인 표시
--
-- 쓰는 법: supabase/schema.sql 을 먼저 붙여넣고 Run → 그다음 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 계정·글·방·인증 기록은 그대로 두고 함수·규칙만 새로 고쳐요.
--   · ⚠️ schema.sql 을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 붙여넣어요
--     (채팅·꾸미기·인증 함수를 '계정용'으로 바꾸는 부분이 여기 있어요 · 게임 관리자 화면이 빠졌는지 알려 줘요)
--   · 닉네임 규칙(js/account-rules.js)을 고쳤으면 먼저 `npm run sql` → 아래 '자동 생성' 부분이 바뀌어요.
--   · Supabase 설정: Authentication → Sign In / Providers → Email 켜기 · 'Confirm email' 끄기 (README)
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 안전 설계 (주민 중 초·중학생이 많아요 · 개인정보를 받지 않는 것이 제일 중요)
--   · 가입은 닉네임 + 비밀번호 두 칸만. 이메일·전화번호·실명·나이·학교는 받지 않아요
--   · Supabase Auth 이메일은 닉네임으로 만든 가짜 주소 (u + 32자 @users.lanseon.invalid · 절대 메일이 가지 않는 주소)
--     → profiles 같은 우리 표에는 저장하지 않고, 함수도 돌려주지 않아요 (다른 사람은 못 읽어요)
--   · 닉네임 검사(nick_check)는 서버가 기준: 2~12자 · 한글·영어·숫자·_ · 숫자 2개까지 · 채팅 금지어 전부 · 사칭 · 다른 앱 이름 · 학년 · 중복(대소문자 구분 없이)
--   · 가입은 같은 기기에서 하루 3개까지 (기기 표 = 브라우저에만 있는 무작위 글자, 기기 정보·IP 아님)
--   · 프로필은 본인만 읽어요. 남의 것은 presence_check 로 닉네임·캐릭터·✅ 만
--   · 온라인 표시(Realtime Presence)에는 닉네임·캐릭터·화면 종류·단지 안 좌표만 + 서버 서명(통행증) → 남의 닉네임 흉내를 막아요
--   · 계정 신고: 서로 다른 계정 3명 → 다른 사람 화면에서 숨김 + 관리자 확인 목록 · 관리자: 닉네임 강제 변경 · 정지 · 삭제 · 온라인 표시 전체 끄기
--   · 모든 쓰기는 RLS(행 보안)나 아래 함수(RPC)로만

-- ============================================================================================
-- 0. 먼저 schema.sql 이 있어야 해요
-- ============================================================================================
do $f$
begin
  if to_regclass('public.owners') is null or to_regclass('public.chat_messages') is null then
    raise exception '먼저 supabase/schema.sql 을 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

-- ============================================================================================
-- 1. 규칙 (자동 생성 — 손으로 고치지 말고 js/account-rules.js 를 고친 뒤 npm run sql)
-- ============================================================================================
-- ▼ 자동 생성 (npm run sql): account
-- 계정 숫자 규칙 (js/account-rules.js ACCOUNT)
create or replace function public.acct_conf(k text) returns int language sql immutable as $f$
  select ('{"nick_min":2,"nick_max":12,"nick_digits":2,"pw_min":6,"rename_hours":24,"signups_per_day":3,"report_hide":3,"reports_per_day":20,"pass_hours":3}'::jsonb ->> k)::int
$f$;
-- 캐릭터: 동물 8종 × 색 12가지 (js/account-rules.js ANIMALS · AVATAR_COLORS)
create or replace function public.avatar_ok(a text, c text) returns boolean language sql immutable as $f$
  select coalesce(a = any (array['cat', 'dog', 'rabbit', 'bear', 'fox', 'penguin', 'frog', 'chick']::text[]) and c = any (array['orange', 'gold', 'coral', 'peach', 'cream', 'pale', 'lilac', 'blue', 'lg', 'plum', 'gray', 'brown']::text[]), false)
$f$;
-- 계정 신고 이유 (js/account-rules.js REPORT_REASONS)
create or replace function public.report_reason_ok(r text) returns boolean language sql immutable as $f$
  select coalesce(r = any (array['name', 'follow', 'etc']::text[]), false)
$f$;
-- 닉네임 금지 목록 (js/account-rules.js NICK_WORDS · NICK_BAD)
--   fake = 사칭 · apps = 다른 앱 이름 · bad = 닉네임 말장난 / _ko = 들어 있으면 · _en = 영어 낱말로 따로 있으면
create or replace function public.nick_list(k text) returns text[] language sql immutable as $f$
  select case k
    when 'fake_ko' then array['관리사무소', '관리소', '관리실', '관리자', '관리인', '관리팀', '운영자', '운영진', '운영팀', '공식', '공지', '랜선', '개발자', '경비실', '경비원', '입주자대표', '동대표', '시스템', '어드민', '스태프', '고객센터', '매니저', 'lanseon']::text[]
    when 'fake_en' then array['admin', 'administrator', 'staff', 'official', 'system', 'notice', 'moderator', 'mod', 'manager', 'operator', 'dev', 'developer', 'gm', 'support', 'help']::text[]
    when 'apps_ko' then array['카톡', '카카오', '인스타', '틱톡', '유튜브', '디코', '디스코드', '텔레그램', '페북', '페이스북', '트위터', '스냅챗', '위챗', '왓츠앱', '제페토', '로블록스', '로블']::text[]
    when 'apps_en' then array['kakao', 'kakaotalk', 'insta', 'instagram', 'tiktok', 'youtube', 'discord', 'telegram', 'facebook', 'fb', 'twitter', 'snapchat', 'snap', 'wechat', 'whatsapp', 'zepeto', 'roblox', 'line', 'dm', 'ig', 'yt']::text[]
    when 'bad_ko' then array['시발점', '시발역', '디코딩', '디코더']::text[]
    when 'meet_ko' then array['초딩', '중딩', '고딩', '초등', '중학', '고등학', '여중생', '남중생', '여고생', '남고생', '학년']::text[]
    when 'meet_re' then array['(초|중|고)[1-6]']::text[]
    else array[]::text[] end
$f$;
-- ▲ 자동 생성 끝: account

-- ============================================================================================
-- 2. 테이블 (이미 있으면 그대로 · 지우지 않아요)
-- ============================================================================================
-- 전체 스위치 (관리자): 온라인 표시 켜기·끄기 · 동네 수다 글쓰기를 ✅ 주민만 (false 면 로그인한 계정 모두)
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  presence_on boolean not null default true,
  chat_verified_only boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- 서버만 아는 비밀값 (온라인 표시 통행증 서명). 정책이 없어서 브라우저는 못 읽어요
create table if not exists public.app_secret (
  id int primary key default 1 check (id = 1),
  secret text not null
);
insert into public.app_secret (id, secret) values (1, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict (id) do nothing;

-- 계정 프로필: 닉네임 · 캐릭터 · 내 위치 숨기기 (이메일·전화번호·나이 칸은 없어요)
--   pid = 화면에서 쓰는 번호 (차단·신고용 · 로그인 번호(uid)는 밖으로 안 보내요)
create table if not exists public.profiles (
  uid uuid primary key references auth.users (id) on delete cascade,
  pid text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  nickname text not null,
  nick_key text not null,                     -- 중복 검사용 (소문자)
  animal text not null default 'cat',
  color text not null default 'orange',
  hide_loc boolean not null default false,    -- 내 위치 숨기기 (접속자 숫자에만 세요)
  rules_at timestamptz,                       -- 동네 수다 규칙 카드 '확인'
  renamed_at timestamptz,                     -- 닉네임 바꾼 때 (하루 1번)
  suspended_until timestamptz,                -- 정지 (관리자 · 'infinity' = 영구)
  suspend_reason text,
  flagged_at timestamptz,                     -- 신고 3명 → 다른 사람 화면에서 숨김 (관리자가 풀 때까지)
  created_at timestamptz not null default now(),
  constraint profiles_nick_ok check (char_length(nickname) between 1 and 30 and nick_key = lower(nickname)),
  constraint profiles_avatar_ok check (public.avatar_ok(animal, color))
);
create unique index if not exists profiles_nick_key_idx on public.profiles (nick_key);
create unique index if not exists profiles_pid_idx on public.profiles (pid);

-- 계정 신고 (사람마다 한 번 · 이유는 고르기만)
create table if not exists public.account_reports (
  id bigint generated always as identity primary key,
  target uuid not null references auth.users (id) on delete cascade,
  reporter uuid not null references auth.users (id) on delete cascade,
  reason text not null default 'etc' constraint account_reports_reason_ok check (public.report_reason_ok(reason)),
  created_at timestamptz not null default now(),
  unique (target, reporter)
);
create index if not exists account_reports_target_idx on public.account_reports (target);
create index if not exists account_reports_reporter_idx on public.account_reports (reporter, created_at desc);

-- 가입 기록 (기기 표 + 때만 · 하루 3개 세기용 · 이틀 뒤 지워요)
create table if not exists public.signup_log (
  id bigint generated always as identity primary key,
  device text not null,
  created_at timestamptz not null default now()
);
create index if not exists signup_log_device_idx on public.signup_log (device, created_at desc);

-- 익명 로그인 기록(인증·신고)을 새 계정으로 옮기는 표 (1시간)
create table if not exists public.move_tickets (
  ticket text primary key,
  from_uid uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 동네 수다: 글쓴이 닉네임 · 화면 번호 (✅ 주민이면 handle 도). 로그인 번호(uid)는 글에 안 적어요
alter table public.chat_messages add column if not exists nick text;
alter table public.chat_messages add column if not exists pid text;
alter table public.chat_messages alter column handle drop not null;
create index if not exists chat_pid_idx on public.chat_messages (pid, created_at desc);

-- ============================================================================================
-- 3. 도우미 함수
-- ============================================================================================
-- 닉네임 다듬기 · 열쇠 (js/account-rules.js nickTrim · nickKey 와 같아요)
create or replace function public.nick_trim(p text) returns text language sql immutable as $f$
  select normalize(regexp_replace(coalesce(p, ''), '^\s+|\s+$', '', 'g'), NFC)
$f$;
create or replace function public.nick_key(p text) returns text language sql immutable as $f$
  select lower(public.nick_trim(p))
$f$;
-- 가짜 이메일 주소 앞부분 (js/account-rules.js acctLocal 과 같아요) — 우리 표에는 저장하지 않아요
create or replace function public.acct_local(p text) returns text language sql immutable as $f$
  select 'u' || left(encode(sha256(convert_to(public.nick_key(p), 'UTF8')), 'hex'), 32)
$f$;

-- 닉네임 검사: 괜찮으면 null, 걸리면 종류 (empty·short·long·chars·digits·fake·contact·meet·harm·bad·taken)
--   p_uid = 바꾸는 사람 (자기 닉네임·자기 인스타 아이디는 괜찮아요)
create or replace function public.nick_check(p_nick text, p_uid uuid default null) returns text language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare t text := public.nick_trim(p_nick); k text; n text; low text; c text;
begin
  if t = '' then return 'empty'; end if;
  if char_length(t) < public.acct_conf('nick_min') then return 'short'; end if;
  if char_length(t) > public.acct_conf('nick_max') then return 'long'; end if;
  if t !~ '^[가-힣A-Za-z0-9_]+$' or t ~ '^_+$' then return 'chars'; end if;
  if char_length(regexp_replace(t, '[^0-9]', '', 'g')) > public.acct_conf('nick_digits') then return 'digits'; end if;
  k := lower(t);
  n := regexp_replace(k, '[^0-9a-z가-힣]', '', 'g');
  low := replace(k, '_', ' ');
  if exists (select 1 from unnest(public.nick_list('fake_ko')) w where position(w in n) > 0)
     or exists (select 1 from unnest(public.nick_list('fake_en')) w where low ~ ('(^|[^a-z])' || w || '([^a-z]|$)')) then return 'fake'; end if;
  if exists (select 1 from unnest(public.nick_list('apps_ko')) w where position(w in n) > 0)
     or exists (select 1 from unnest(public.nick_list('apps_en')) w where low ~ ('(^|[^a-z])' || w || '([^a-z]|$)')) then return 'contact'; end if;
  if exists (select 1 from unnest(public.nick_list('bad_ko')) w where position(w in n) > 0) then return 'bad'; end if;
  if exists (select 1 from unnest(public.nick_list('meet_ko')) w where position(w in n) > 0)
     or exists (select 1 from unnest(public.nick_list('meet_re')) w where n ~ w) then return 'meet'; end if;
  c := public.chat_check(t);   -- 채팅 금지어 (관리자가 넣은 말까지)
  if c is not null then return case when c in ('number', 'tag', 'link') then 'contact' else c end; end if;
  -- 인증한 인스타 아이디와 같은 닉네임 = 그 사람인 척
  if exists (select 1 from public.owners where handle = k and uid is distinct from p_uid) then return 'fake'; end if;
  if exists (select 1 from public.profiles where nick_key = k and uid is distinct from p_uid) then return 'taken'; end if;
  return null;
end $f$;

-- 로그인 주소를 새 닉네임으로 (닉네임을 바꾸면 그 닉네임으로 로그인해요)
create or replace function public.acct_set_email(p_uid uuid, p_nick text) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare em text; dom text;
begin
  select email into em from auth.users where id = p_uid;
  dom := coalesce(nullif(split_part(coalesce(em, ''), '@', 2), ''), 'users.lanseon.invalid');
  em := public.acct_local(p_nick) || '@' || dom;
  update auth.users set email = em, updated_at = now() where id = p_uid;
  begin
    update auth.identities set identity_data = jsonb_set(coalesce(identity_data, '{}'::jsonb), '{email}', to_jsonb(em)), updated_at = now()
      where user_id = p_uid and provider = 'email';
  exception when others then null;   -- 신원 표를 못 고쳐도 로그인은 돼요
  end;
end $f$;

-- 계정 기록 지우기 (탈퇴 · 관리자 삭제): 프로필 · 인증 · 내 글 · 신고 · 꾸민 방(나만 주인일 때) · 로그인 계정
create or replace function public.acct_wipe(p_uid uuid) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare h text; pd text;
begin
  select handle into h from public.owners where uid = p_uid;
  select pid into pd from public.profiles where uid = p_uid;
  if h is not null and not exists (select 1 from public.owners where handle = h and uid <> p_uid) then
    delete from public.rooms where handle = h;
  end if;
  if pd is not null then
    insert into public.chat_hidden (id) select id from public.chat_messages where pid = pd on conflict (id) do update set at = now();
    delete from public.chat_messages where pid = pd;
    delete from public.chat_bans where handle = '#' || pd;
  end if;
  delete from public.chat_reports where reporter = p_uid;
  delete from public.account_reports where reporter = p_uid or target = p_uid;
  delete from public.verify_requests where uid = p_uid;
  delete from public.move_tickets where from_uid = p_uid;
  if to_regclass('public.saves') is not null then
    execute 'delete from public.saves where uid = $1' using p_uid;   -- ☁️ 게임 기록 (schema.sql 의 saves)
  end if;
  delete from public.owners where uid = p_uid;
  delete from public.profiles where uid = p_uid;
  begin
    delete from auth.users where id = p_uid;
  exception when others then null;   -- 로그인 계정을 못 지우면 프로필만 지워져요 (그 닉네임으로 다시 로그인하면 새로 만들기)
  end;
end $f$;

-- 온라인 표시 통행증 서명 (서버 비밀값 + 로그인 번호 + 접속 표 + 만료)
create or replace function public.presence_sig(p_uid uuid, p_key text, p_exp bigint) returns text language sql stable security definer set search_path = public, pg_temp as $f$
  select left(encode(sha256(convert_to(s.secret || '|' || p_uid::text || '|' || p_key || '|' || p_exp::text || '|' || s.secret, 'UTF8')), 'hex'), 24)
  from public.app_secret s where s.id = 1
$f$;

-- ============================================================================================
-- 4. RLS (행 보안)
-- ============================================================================================
alter table public.app_settings enable row level security;
alter table public.app_secret enable row level security;
alter table public.profiles enable row level security;
alter table public.account_reports enable row level security;
alter table public.signup_log enable row level security;
alter table public.move_tickets enable row level security;

-- 스위치는 누구나 읽기 (쓰기는 관리자 함수로만)
drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);
-- 프로필: 내 줄만 (관리자는 다). 남의 닉네임·캐릭터는 presence_check 로만 봐요
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (uid = auth.uid() or public.is_admin());
-- 내 줄의 캐릭터·숨기기만 고칠 수 있어요 (닉네임 등 다른 칸은 열 권한이 없어요 → 함수로만)
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated using (uid = auth.uid()) with check (uid = auth.uid());
-- 계정 신고: 관리자만 읽기
drop policy if exists account_reports_read on public.account_reports;
create policy account_reports_read on public.account_reports for select to authenticated using (public.is_admin());
-- app_secret · signup_log · move_tickets: 정책 없음 = 브라우저는 아무것도 못 봐요

-- ============================================================================================
-- 5. 계정 함수 (브라우저에서 부르는 RPC)
-- ============================================================================================
-- 가입 1단계 (Supabase Auth 가입 전): 닉네임 검사 · 이 기기 오늘 가입 수 · (이 기기에 익명 기록이 있으면) 옮길 표
create or replace function public.signup_begin(p_nick text, p_device text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); k text; dev text := left(coalesce(p_device, ''), 64); n int; tk text;
begin
  delete from public.signup_log where created_at < now() - interval '2 days';
  delete from public.move_tickets where created_at < now() - interval '1 hour';
  k := public.nick_check(p_nick);
  if k is not null then return jsonb_build_object('ok', false, 'err', 'nick', 'kind', k); end if;
  if dev !~ '^[a-z0-9]{16,64}$' then return public.j(false, 'device'); end if;
  select count(*) into n from public.signup_log where device = dev and created_at > now() - interval '1 day';
  if n >= public.acct_conf('signups_per_day') then return public.j(false, 'device_limit'); end if;
  if me is not null and not exists (select 1 from public.profiles where uid = me)
     and (exists (select 1 from public.owners where uid = me) or exists (select 1 from public.verify_requests where uid = me and status = 'pending')
          or exists (select 1 from public.chat_reports where reporter = me)) then
    delete from public.move_tickets where from_uid = me;
    tk := replace(gen_random_uuid()::text, '-', '');
    insert into public.move_tickets (ticket, from_uid) values (tk, me);
  end if;
  return jsonb_build_object('ok', true, 'nick', public.nick_trim(p_nick), 'ticket', tk);
end $f$;

-- 가입 2단계 (Supabase Auth 가입 뒤 · 새 계정으로): 프로필 만들기 + 익명 기록 옮기기
--   로그인 주소가 이 닉네임으로 만든 주소와 같아야 해요 (그 닉네임으로 가입한 사람만)
create or replace function public.signup_finish(p_nick text, p_device text, p_animal text default 'cat', p_color text default 'orange', p_ticket text default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); t text := public.nick_trim(p_nick); k text; em text; dev text := left(coalesce(p_device, ''), 64); n int;
        p public.profiles; mv public.move_tickets; moved boolean := false; av boolean := public.avatar_ok(p_animal, p_color);
begin
  if me is null then return public.j(false, 'login'); end if;
  select * into p from public.profiles where uid = me;
  if p.uid is not null then return jsonb_build_object('ok', true, 'already', true, 'nick', p.nickname); end if;
  select email into em from auth.users where id = me;
  if em is null or split_part(em, '@', 1) <> public.acct_local(t) then return public.j(false, 'email'); end if;
  k := public.nick_check(t, me);
  if k is not null then return jsonb_build_object('ok', false, 'err', 'nick', 'kind', k); end if;
  if dev !~ '^[a-z0-9]{16,64}$' then return public.j(false, 'device'); end if;
  perform pg_advisory_xact_lock(hashtext('signup|' || dev));
  select count(*) into n from public.signup_log where device = dev and created_at > now() - interval '1 day';
  if n >= public.acct_conf('signups_per_day') then return public.j(false, 'device_limit'); end if;
  insert into public.profiles (uid, nickname, nick_key, animal, color)
    values (me, t, lower(t), case when av then p_animal else 'cat' end, case when av then p_color else 'orange' end);
  insert into public.signup_log (device) values (dev);
  -- 이 기기의 익명 로그인 기록 (인증한 아이디 · 기다리는 인증 코드 · 신고) → 새 계정으로
  if p_ticket is not null then
    delete from public.move_tickets where ticket = p_ticket and created_at > now() - interval '1 hour' returning * into mv;
    if mv.from_uid is not null and mv.from_uid <> me and not exists (select 1 from public.profiles where uid = mv.from_uid) then
      if not exists (select 1 from public.owners where uid = me) then
        update public.owners set uid = me where uid = mv.from_uid;
      end if;
      update public.verify_requests set uid = me where uid = mv.from_uid;
      update public.chat_reports r set reporter = me where r.reporter = mv.from_uid
        and not exists (select 1 from public.chat_reports r2 where r2.reporter = me and r2.message_id = r.message_id);
      moved := true;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'moved', moved, 'nick', t, 'handle', (select handle from public.owners where uid = me));
exception when unique_violation then return jsonb_build_object('ok', false, 'err', 'nick', 'kind', 'taken');
end $f$;

-- 닉네임 바꾸기 (하루 1번 · 로그인 주소도 같이 바뀌어요 → 새 닉네임으로 로그인)
create or replace function public.account_rename(p_nick text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); p public.profiles; t text := public.nick_trim(p_nick); k text; nx timestamptz;
begin
  if me is null then return public.j(false, 'login'); end if;
  select * into p from public.profiles where uid = me for update;
  if p.uid is null then return public.j(false, 'account'); end if;
  if p.suspended_until > now() then return public.j(false, 'suspended'); end if;
  nx := p.renamed_at + make_interval(hours => public.acct_conf('rename_hours'));
  if nx > now() then return jsonb_build_object('ok', false, 'err', 'once', 'next_at', nx); end if;
  if t = p.nickname then return public.j(false, 'same'); end if;
  k := public.nick_check(t, me);
  if k is not null then return jsonb_build_object('ok', false, 'err', 'nick', 'kind', k); end if;
  begin
    update public.profiles set nickname = t, nick_key = lower(t), renamed_at = now() where uid = me;
    perform public.acct_set_email(me, t);
  exception
    when unique_violation then return jsonb_build_object('ok', false, 'err', 'nick', 'kind', 'taken');
    when others then return public.j(false, 'server');
  end;
  return jsonb_build_object('ok', true, 'nick', t, 'next_at', now() + make_interval(hours => public.acct_conf('rename_hours')));
end $f$;

-- 캐릭터 · 내 위치 숨기기 (security invoker → 행 보안이 '내 줄만' 을 지켜요)
create or replace function public.account_save(p_animal text default null, p_color text default null, p_hide boolean default null)
returns jsonb language plpgsql volatile security invoker set search_path = public, pg_temp as $f$
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  if (p_animal is not null or p_color is not null) and not public.avatar_ok(coalesce(p_animal, 'cat'), coalesce(p_color, 'orange')) then return public.j(false, 'shape'); end if;
  update public.profiles set animal = coalesce(p_animal, animal), color = coalesce(p_color, color), hide_loc = coalesce(p_hide, hide_loc) where uid = auth.uid();
  return public.j(found, case when found then null else 'account' end);
end $f$;

-- 탈퇴 (내 기록 지우기)
create or replace function public.account_delete() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  if not exists (select 1 from public.profiles where uid = auth.uid()) then return public.j(false, 'account'); end if;
  perform public.acct_wipe(auth.uid());
  return public.j(true);
end $f$;

-- 🚩 계정 신고 (로그인한 계정만 · 하루 20번) → 서로 다른 계정 3명이면 다른 사람 화면에서 숨김 + 관리자 확인 목록
create or replace function public.report_account(p_pid text, p_reason text default 'etc') returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); t public.profiles; n int; ins int;
begin
  if me is null or not exists (select 1 from public.profiles where uid = me) then return public.j(false, 'account'); end if;
  select * into t from public.profiles where pid = p_pid;
  if t.uid is null then return jsonb_build_object('ok', true, 'gone', true); end if;
  if t.uid = me then return public.j(false, 'self'); end if;
  select count(*) into n from public.account_reports where reporter = me and created_at > now() - interval '1 day';
  if n >= public.acct_conf('reports_per_day') then return public.j(false, 'rate'); end if;
  insert into public.account_reports (target, reporter, reason)
    values (t.uid, me, case when public.report_reason_ok(p_reason) then p_reason else 'etc' end) on conflict (target, reporter) do nothing;
  get diagnostics ins = row_count;
  if ins = 0 then return jsonb_build_object('ok', true, 'dup', true); end if;
  perform pg_advisory_xact_lock(hashtext('areport|' || t.uid::text));
  select count(distinct reporter) into n from public.account_reports where target = t.uid;
  if n >= public.acct_conf('report_hide') and t.flagged_at is null then
    update public.profiles set flagged_at = now() where uid = t.uid;
    return jsonb_build_object('ok', true, 'hidden', true);
  end if;
  return jsonb_build_object('ok', true, 'hidden', t.flagged_at is not null);
end $f$;

-- ============================================================================================
-- 6. 🟢 온라인 표시 (Realtime Presence) — 통행증 받기 · 다른 사람 확인
-- ============================================================================================
-- 통행증: 접속 표(p_key, 창마다 무작위)에 묶인 서버 서명. 남의 닉네임·✅ 를 흉내 내거나 남의 통행증을 다른 표로 못 써요
create or replace function public.presence_pass(p_key text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); p public.profiles; ex bigint;
begin
  if me is null then return public.j(false, 'login'); end if;
  if not coalesce((select presence_on from public.app_settings where id = 1), true) then return public.j(false, 'off'); end if;
  select * into p from public.profiles where uid = me;
  if p.uid is null then return public.j(false, 'account'); end if;
  if p.suspended_until > now() then return public.j(false, 'suspended'); end if;
  if p.flagged_at is not null then return public.j(false, 'hidden'); end if;
  if coalesce(p_key, '') !~ '^[a-z0-9]{8,32}$' then return public.j(false, 'key'); end if;
  ex := floor(extract(epoch from now()) / 60)::bigint + public.acct_conf('pass_hours') * 60;
  return jsonb_build_object('ok', true, 'pass', to_hex(ex) || '.' || public.presence_sig(me, p_key, ex), 'exp', to_timestamp(ex * 60));
end $f$;

-- 다른 사람 확인 (누구나): [{k: 접속 표, n: 닉네임, p: 통행증}] → [{k, ok, n, a, c, id, h}]
--   닉네임·캐릭터·✅ 아이디(h)는 서버 값으로 돌려줘요. 숨기기·정지·신고 숨김·온라인 표시 꺼짐이면 ok = false
create or replace function public.presence_check(p_items jsonb) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare it jsonb; res jsonb := '[]'::jsonb; k text; ps text; ex bigint; p public.profiles; h text; on_ boolean;
begin
  on_ := coalesce((select presence_on from public.app_settings where id = 1), true);
  if jsonb_typeof(p_items) is distinct from 'array' then return res; end if;
  for it in select value from jsonb_array_elements(p_items) limit 60 loop
    k := left(coalesce(it ->> 'k', ''), 40); ps := coalesce(it ->> 'p', ''); p := null; h := null;
    if on_ and jsonb_typeof(it) = 'object' and ps ~ '^[0-9a-f]{1,12}\.[0-9a-f]{24}$' then
      ex := ('x' || lpad(split_part(ps, '.', 1), 16, '0'))::bit(64)::bigint;
      if ex * 60 > extract(epoch from now()) then
        select * into p from public.profiles where nick_key = public.nick_key(it ->> 'n');
        if p.uid is not null and (p.suspended_until is null or p.suspended_until <= now()) and p.flagged_at is null and not p.hide_loc
           and split_part(ps, '.', 2) = public.presence_sig(p.uid, k, ex) then
          select o.handle into h from public.owners o where o.uid = p.uid and o.handle is not null limit 1;
          res := res || jsonb_build_object('k', k, 'ok', true, 'n', p.nickname, 'a', p.animal, 'c', p.color, 'id', p.pid, 'h', h);
          continue;
        end if;
      end if;
    end if;
    res := res || jsonb_build_object('k', k, 'ok', false);
  end loop;
  return res;
end $f$;

-- ============================================================================================
-- 7. schema.sql 의 함수를 계정용으로 바꿔요 (같은 이름 · schema.sql 을 다시 붙였으면 이 파일도 다시)
-- ============================================================================================
-- 꾸민 방 주인 = ✅ 인증한 '계정' (정지 중이면 안 돼요). 익명 로그인 기기는 계정을 만들면 인증이 옮겨져요
create or replace function public.owns(h text) returns boolean language sql stable security definer set search_path = public, pg_temp as $f$
  select exists (select 1 from public.owners o join public.profiles p on p.uid = o.uid
    where o.uid = auth.uid() and o.handle = h and (p.suspended_until is null or p.suspended_until <= now()))
$f$;

-- 내 상태 (v: 2 = 이 파일이 들어가 있어요): 계정 · ✅ 아이디 · 관리자 · 채팅 규칙 · 금지 · 잠금 · 온라인 표시 · 글쓰기 범위
create or replace function public.my_status() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); o public.owners; p public.profiles; b timestamptz; s public.app_settings; lk boolean; acc jsonb; nx timestamptz;
begin
  select locked into lk from public.chat_settings where id = 1;
  select * into s from public.app_settings where id = 1;
  if me is null then
    return jsonb_build_object('v', 2, 'uid', null, 'account', null, 'locked', coalesce(lk, false), 'presence', coalesce(s.presence_on, true), 'verified_only', coalesce(s.chat_verified_only, true));
  end if;
  select * into o from public.owners where uid = me;
  select * into p from public.profiles where uid = me;
  if p.uid is not null then
    select max(until) into b from public.chat_bans where handle in (coalesce(o.handle, ''), '#' || p.pid) and until > now();
    nx := p.renamed_at + make_interval(hours => public.acct_conf('rename_hours'));
    acc := jsonb_build_object('id', p.pid, 'nick', p.nickname, 'animal', p.animal, 'color', p.color, 'hide', p.hide_loc, 'created_at', p.created_at,
      'next_rename', case when nx > now() then nx end, 'flagged', p.flagged_at is not null,
      'suspended', coalesce(p.suspended_until > now(), false), 'suspended_until', public.ts(p.suspended_until));
  else
    select max(until) into b from public.chat_bans where handle = o.handle and until > now();
  end if;
  return jsonb_build_object('v', 2, 'uid', me, 'account', acc,
    'handle', case when p.uid is not null then o.handle end, 'old_handle', case when p.uid is null then o.handle end,
    'admin', coalesce(o.role = 'admin', false), 'rules', coalesce(p.rules_at, o.rules_at) is not null,
    'banned', b is not null, 'until', public.ts(b), 'forever', coalesce(b = 'infinity'::timestamptz, false),
    'locked', coalesce(lk, false), 'presence', coalesce(s.presence_on, true), 'verified_only', coalesce(s.chat_verified_only, true));
end $f$;

-- ✋ 내 방이에요 → 숫자 4자리 코드 — 이제 계정으로 로그인한 사람만 (인증하면 계정에 ✅)
create or replace function public.request_verify(p_handle text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); h text; n int; first_at timestamptz; c text; tries int := 0; r public.verify_requests; p public.profiles;
begin
  if me is null then return public.j(false, 'login'); end if;
  select * into p from public.profiles where uid = me;
  if p.uid is null then return public.j(false, 'account'); end if;
  if p.suspended_until > now() then return public.j(false, 'suspended'); end if;
  h := lower(regexp_replace(btrim(coalesce(p_handle, '')), '^@+', ''));
  if h !~ '^[a-z0-9._]{1,30}$' then return public.j(false, 'handle'); end if;
  perform pg_advisory_xact_lock(hashtext('verify|' || me::text));
  if exists (select 1 from public.owners where uid = me and handle = h) then
    return jsonb_build_object('ok', true, 'already', true, 'handle', h);
  end if;
  select count(*), min(created_at) into n, first_at from public.verify_requests where uid = me and created_at > now() - interval '30 minutes';
  if n >= 3 then return jsonb_build_object('ok', false, 'err', 'rate', 'retry_at', first_at + interval '30 minutes'); end if;
  update public.verify_requests set status = 'failed', reason = '새 코드를 받아서 이 코드는 끝났어요', checked_at = now()
    where uid = me and status = 'pending';
  loop
    c := lpad((1000 + floor(random() * 9000))::int::text, 4, '0');
    exit when tries > 30 or not exists (select 1 from public.verify_requests where handle = h and code = c and status = 'pending');
    tries := tries + 1;
  end loop;
  insert into public.verify_requests (uid, handle, code) values (me, h, c) returning * into r;
  return jsonb_build_object('ok', true, 'id', r.id, 'handle', h, 'code', r.code, 'created_at', r.created_at, 'expires_at', r.expires_at);
end $f$;

-- 채팅 규칙 카드 '확인' (계정에 적어요)
create or replace function public.accept_chat_rules() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  update public.profiles set rules_at = coalesce(rules_at, now()) where uid = auth.uid();
  if not found then return public.j(false, 'account'); end if;
  update public.owners set rules_at = coalesce(rules_at, now()) where uid = auth.uid();
  return public.j(true);
end $f$;

-- 💬 보내기: 로그인한 계정만 (글쓰기 범위가 '✅ 주민만'이면 인증한 계정만) · 이름은 닉네임 (+✅면 아이디 → 화면에서 동·호수)
create or replace function public.send_chat(p_body text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); o public.owners; p public.profiles; b timestamptz; t text; k text; last_at timestamptz; cnt int; kh int; m public.chat_messages;
begin
  if me is null then return public.j(false, 'login'); end if;
  select * into p from public.profiles where uid = me;
  if p.uid is null then return public.j(false, 'account'); end if;
  if p.suspended_until > now() then return jsonb_build_object('ok', false, 'err', 'suspended', 'until', public.ts(p.suspended_until)); end if;
  select * into o from public.owners where uid = me;
  if o.handle is null and coalesce((select chat_verified_only from public.app_settings where id = 1), true) then return public.j(false, 'verify'); end if;
  if coalesce(p.rules_at, o.rules_at) is null then return public.j(false, 'rules'); end if;
  if coalesce((select locked from public.chat_settings where id = 1), false) then return public.j(false, 'locked'); end if;
  kh := extract(hour from (now() at time zone 'Asia/Seoul'))::int;
  if kh >= public.chat_conf('quiet_from') and kh < public.chat_conf('quiet_to') then return public.j(false, 'night'); end if;
  select max(until) into b from public.chat_bans where handle in (coalesce(o.handle, ''), '#' || p.pid) and until > now();
  if b is not null then return jsonb_build_object('ok', false, 'err', 'banned', 'until', public.ts(b), 'forever', b = 'infinity'::timestamptz); end if;
  t := public.chat_line(p_body);
  k := public.chat_check(t);
  if k is not null then return jsonb_build_object('ok', false, 'err', 'blocked', 'kind', k); end if;
  perform pg_advisory_xact_lock(hashtext('chat|' || p.pid));
  select max(created_at) into last_at from public.chat_messages where pid = p.pid or (o.handle is not null and handle = o.handle);
  if last_at > now() - make_interval(secs => public.chat_conf('gap')) then
    return jsonb_build_object('ok', false, 'err', 'slow', 'wait', ceil(extract(epoch from (last_at + make_interval(secs => public.chat_conf('gap')) - now()))));
  end if;
  select count(*) into cnt from public.chat_messages
    where (pid = p.pid or (o.handle is not null and handle = o.handle)) and created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  if cnt >= public.chat_conf('perday') then return public.j(false, 'daily'); end if;
  perform public.chat_cleanup();
  insert into public.chat_messages (handle, body, nick, pid) values (o.handle, t, p.nickname, p.pid) returning * into m;
  return jsonb_build_object('ok', true, 'id', m.id, 'handle', m.handle, 'nick', m.nick, 'pid', m.pid, 'body', m.body, 'created_at', m.created_at);
end $f$;

-- 🚩 글 신고 (누구나 · 자기 글은 못 해요 · 하루 20번). 서로 다른 인증 주민 3명이면 숨김 + 24시간 금지, 3번 쌓이면 영구 금지
--   금지는 ✅ 아이디로, 인증 안 한 계정 글이면 그 계정(#화면 번호)으로
create or replace function public.report_chat(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); m public.chat_messages; my text; mypid text; n int; ins int; tk text;
begin
  if me is null then return public.j(false, 'login'); end if;
  select * into m from public.chat_messages where id = p_id;
  if m.id is null or m.hidden then return jsonb_build_object('ok', true, 'gone', true); end if;
  select handle into my from public.owners where uid = me;
  select pid into mypid from public.profiles where uid = me;
  if (my is not null and my = m.handle) or (mypid is not null and mypid = m.pid) then return public.j(false, 'self'); end if;
  tk := coalesce(m.handle, '#' || m.pid);
  if tk is null then return jsonb_build_object('ok', true, 'gone', true); end if;
  select count(*) into n from public.chat_reports where reporter = me and created_at > now() - interval '1 day';
  if n >= 20 then return public.j(false, 'rate'); end if;
  insert into public.chat_reports (message_id, reporter, reporter_handle, target_handle, body_snip)
    values (m.id, me, my, tk, left(m.body, 40)) on conflict (message_id, reporter) do nothing;
  get diagnostics ins = row_count;
  if ins = 0 then return jsonb_build_object('ok', true, 'dup', true); end if;
  perform pg_advisory_xact_lock(hashtext('report|' || m.id::text));
  select count(distinct reporter_handle) into n from public.chat_reports
    where message_id = m.id and reporter_handle is not null and reporter_handle is distinct from m.handle;
  if n >= public.chat_conf('hide_at') then
    update public.chat_messages set hidden = true, hidden_reason = 'reports' where id = m.id and not hidden;
    if found then
      insert into public.chat_hidden (id) values (m.id) on conflict (id) do update set at = now();
      insert into public.chat_bans (handle, until, strikes, reason)
        values (tk, now() + make_interval(hours => public.chat_conf('ban_hours')), 1, '신고 ' || n || '명')
        on conflict (handle) do update set
          strikes = public.chat_bans.strikes + 1,
          until = case when public.chat_bans.strikes + 1 >= public.chat_conf('strikes') then 'infinity'::timestamptz
                       else greatest(public.chat_bans.until, now() + make_interval(hours => public.chat_conf('ban_hours'))) end,
          reason = case when public.chat_bans.strikes + 1 >= public.chat_conf('strikes') then '신고로 ' || (public.chat_bans.strikes + 1) || '번 숨김 → 영구 금지'
                        else '신고 ' || n || '명' end,
          updated_at = now();
    end if;
    return jsonb_build_object('ok', true, 'hidden', true);
  end if;
  return jsonb_build_object('ok', true, 'hidden', false);
end $f$;

-- 관리자 화면 첫 장: 메시지(닉네임 포함) · 신고 · 금지 · 금지어 + 계정 수 · 스위치
create or replace function public.admin_overview() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  return jsonb_build_object('ok', true, 'v', 2,
    'locked', (select locked from public.chat_settings where id = 1),
    'presence', (select presence_on from public.app_settings where id = 1),
    'verified_only', (select chat_verified_only from public.app_settings where id = 1),
    'accounts', (select count(*) from public.profiles),
    'flagged', (select count(*) from public.profiles where flagged_at is not null),
    'messages', coalesce((select jsonb_agg(x order by x.id desc) from (
        select m.id, m.handle, m.nick, m.pid, m.body, m.created_at, m.hidden, m.hidden_reason,
               (select count(*) from public.chat_reports r where r.message_id = m.id) as reports
        from public.chat_messages m order by m.id desc limit 200) x), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select r.id, r.message_id, r.target_handle, r.body_snip, r.reporter_handle, r.created_at, m.hidden,
               coalesce(m.nick, (select p.nickname from public.profiles p where '#' || p.pid = r.target_handle)) as target_nick
        from public.chat_reports r left join public.chat_messages m on m.id = r.message_id
        order by r.created_at desc limit 200) x), '[]'::jsonb),
    'bans', coalesce((select jsonb_agg(jsonb_build_object('handle', b.handle, 'until', public.ts(b.until), 'forever', b.until = 'infinity'::timestamptz,
        'strikes', b.strikes, 'reason', b.reason, 'nick', (select p.nickname from public.profiles p where '#' || p.pid = b.handle)) order by b.updated_at desc)
        from public.chat_bans b where b.until > now()), '[]'::jsonb),
    'words', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'word', word) order by id desc)
        from public.chat_words where src = 'admin'), '[]'::jsonb),
    'fileWords', (select count(*) from public.chat_words where src = 'file'));
end $f$;

-- ============================================================================================
-- 8. 관리자 함수 (?admin · 👥 계정 탭) — owners.role = 'admin' 인 계정만
-- ============================================================================================
-- 계정 목록 (신고 숨김 먼저 · 최근 가입 순 · 200개): 닉네임 · 가입일 · ✅ 여부 · 신고 수 (이메일은 없어요)
create or replace function public.admin_accounts(p_q text default null) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare q text := public.nick_key(p_q);
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  return jsonb_build_object('ok', true,
    'presence', (select presence_on from public.app_settings where id = 1),
    'verified_only', (select chat_verified_only from public.app_settings where id = 1),
    'total', (select count(*) from public.profiles),
    'accounts', coalesce((select jsonb_agg(x order by x.flagged desc, x.reports desc, x.created_at desc) from (
      select p.uid, p.pid, p.nickname as nick, p.animal, p.color, p.created_at, p.renamed_at,
             o.handle, coalesce(o.role = 'admin', false) as admin,
             (select count(*) from public.account_reports r where r.target = p.uid) as reports,
             (select jsonb_agg(distinct r.reason) from public.account_reports r where r.target = p.uid) as reasons,
             p.flagged_at is not null as flagged, p.flagged_at,
             coalesce(p.suspended_until > now(), false) as suspended, public.ts(p.suspended_until) as suspended_until, p.suspend_reason
      from public.profiles p left join public.owners o on o.uid = p.uid
      where q = '' or position(q in p.nick_key) > 0 or position(q in coalesce(o.handle, '')) > 0
      order by (p.flagged_at is not null) desc, p.created_at desc limit 200) x), '[]'::jsonb));
end $f$;

-- 닉네임 강제 변경 (그 사람은 새 닉네임으로 로그인해요)
create or replace function public.admin_rename(p_uid uuid, p_nick text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare t text := public.nick_trim(p_nick); k text;
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if not exists (select 1 from public.profiles where uid = p_uid) then return public.j(false, 'missing'); end if;
  k := public.nick_check(t, p_uid);
  if k is not null then return jsonb_build_object('ok', false, 'err', 'nick', 'kind', k); end if;
  begin
    update public.profiles set nickname = t, nick_key = lower(t), renamed_at = now() where uid = p_uid;
    perform public.acct_set_email(p_uid, t);
  exception
    when unique_violation then return jsonb_build_object('ok', false, 'err', 'nick', 'kind', 'taken');
    when others then return public.j(false, 'server');
  end;
  return jsonb_build_object('ok', true, 'nick', t);
end $f$;

-- 정지: p_hours > 0 이면 그 시간 · 0 이면 영구 · 0보다 작으면 풀기
create or replace function public.admin_suspend(p_uid uuid, p_hours int, p_reason text default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if p_uid = auth.uid() then return public.j(false, 'self'); end if;
  update public.profiles set
    suspended_until = case when coalesce(p_hours, 0) < 0 then null when coalesce(p_hours, 0) = 0 then 'infinity'::timestamptz else now() + make_interval(hours => p_hours) end,
    suspend_reason = case when coalesce(p_hours, 0) < 0 then null else coalesce(left(p_reason, 100), '관리자') end
    where uid = p_uid;
  return public.j(found, case when found then null else 'missing' end);
end $f$;

-- 계정 삭제 (그 사람의 기록 전부)
create or replace function public.admin_delete_account(p_uid uuid) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if p_uid = auth.uid() then return public.j(false, 'self'); end if;
  if not exists (select 1 from public.profiles where uid = p_uid) then return public.j(false, 'missing'); end if;
  perform public.acct_wipe(p_uid);
  return public.j(true);
end $f$;

-- 신고 확인 끝 → 숨김 풀기 (신고 기록도 지워요)
create or replace function public.admin_clear_account(p_uid uuid) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  delete from public.account_reports where target = p_uid;
  update public.profiles set flagged_at = null where uid = p_uid;
  return public.j(found, case when found then null else 'missing' end);
end $f$;

-- 채팅 금지: 인스타 아이디 또는 '#화면 번호' (인증 안 한 계정 · 관리자 화면 금지 목록에서 그대로 써요). 0 이하면 영구
create or replace function public.admin_ban(p_handle text, p_hours int, p_reason text default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare h text := lower(regexp_replace(btrim(coalesce(p_handle, '')), '^@+', ''));
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if h !~ '^[a-z0-9._]{1,30}$' and h !~ '^#[0-9a-f]{12}$' then return public.j(false, 'handle'); end if;
  insert into public.chat_bans (handle, until, strikes, reason)
    values (h, case when coalesce(p_hours, 0) <= 0 then 'infinity'::timestamptz else now() + make_interval(hours => p_hours) end, 0, coalesce(left(p_reason, 100), '관리자'))
    on conflict (handle) do update set until = excluded.until, reason = excluded.reason, updated_at = now();
  return public.j(true);
end $f$;

-- 온라인 표시 전체 켜기·끄기
create or replace function public.admin_presence(p_on boolean) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  update public.app_settings set presence_on = coalesce(p_on, true), updated_at = now() where id = 1;
  return public.j(true);
end $f$;

-- 동네 수다 글쓰기 범위: true = ✅ 주민만 · false = 로그인한 계정 모두
create or replace function public.admin_chat_scope(p_verified_only boolean) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  update public.app_settings set chat_verified_only = coalesce(p_verified_only, true), updated_at = now() where id = 1;
  return public.j(true);
end $f$;

-- ============================================================================================
-- 9. 권한 — 표·함수마다 누가 쓸 수 있는지 (Supabase 기본값보다 좁게)
-- ============================================================================================
revoke all on table public.app_settings, public.app_secret, public.profiles, public.account_reports, public.signup_log, public.move_tickets from anon, authenticated;
grant select on table public.app_settings to anon, authenticated;
grant select on table public.profiles, public.account_reports to authenticated;
grant update (animal, color, hide_loc) on table public.profiles to authenticated;
grant all on table public.app_settings, public.app_secret, public.profiles, public.account_reports, public.signup_log, public.move_tickets to service_role;

revoke all on function public.acct_conf(text), public.avatar_ok(text, text), public.report_reason_ok(text), public.nick_list(text),
  public.nick_trim(text), public.nick_key(text), public.acct_local(text), public.nick_check(text, uuid), public.acct_set_email(uuid, text), public.acct_wipe(uuid),
  public.presence_sig(uuid, text, bigint),
  public.signup_begin(text, text), public.signup_finish(text, text, text, text, text), public.account_rename(text), public.account_save(text, text, boolean),
  public.account_delete(), public.report_account(text, text), public.presence_pass(text), public.presence_check(jsonb),
  public.admin_accounts(text), public.admin_rename(uuid, text), public.admin_suspend(uuid, int, text), public.admin_delete_account(uuid),
  public.admin_clear_account(uuid), public.admin_presence(boolean), public.admin_chat_scope(boolean)
  from public, anon, authenticated;
-- 누구나 (로그인 전에도): 가입 1단계 · 다른 사람 확인
grant execute on function public.signup_begin(text, text), public.presence_check(jsonb) to anon, authenticated;
-- 로그인한 사람: 가입 2단계 · 계정 · 신고 · 통행증 · 관리자 함수(안에서 관리자인지 다시 봐요)
--   avatar_ok · report_reason_ok 는 표 검사(CHECK)와 account_save(security invoker)에서 써요
grant execute on function public.avatar_ok(text, text), public.report_reason_ok(text),
  public.signup_finish(text, text, text, text, text), public.account_rename(text), public.account_save(text, text, boolean), public.account_delete(),
  public.report_account(text, text), public.presence_pass(text),
  public.admin_accounts(text), public.admin_rename(uuid, text), public.admin_suspend(uuid, int, text), public.admin_delete_account(uuid),
  public.admin_clear_account(uuid), public.admin_presence(boolean), public.admin_chat_scope(boolean) to authenticated;
grant execute on function public.nick_check(text, uuid), public.nick_key(text), public.acct_local(text), public.acct_conf(text) to service_role;

-- ============================================================================================
-- 10. 실시간 (Realtime): 온라인 표시·글쓰기 범위 스위치
--     (온라인 표시 자체는 Realtime Presence 라 표가 필요 없어요 · Realtime 이 켜져 있으면 돼요)
-- ============================================================================================
do $f$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'app_settings') then
    alter publication supabase_realtime add table public.app_settings;
  end if;
end $f$;

-- ============================================================================================
-- 관리자 정하기 (처음 한 번) — 게임에서 내 계정으로 가입한 뒤, '내닉네임' 을 바꿔서 이 한 줄만 따로 Run:
--   insert into public.owners (uid, role) select uid, 'admin' from public.profiles where nick_key = lower('내닉네임') on conflict (uid) do update set role = 'admin';
-- ============================================================================================

-- ==================== 003_coins.sql ====================
-- 🪙 랜선아파트 Supabase 설정 3 — 코인 · 상점(가방) · 집 넓히기(5단계) · 꾸민 집 v2 · 미니게임 랭킹
--
-- 쓰는 법: schema.sql → 002_accounts.sql 다음에 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 코인·가방·집 단계·점수·꾸민 방은 그대로 두고 함수·규칙만 새로 고쳐요.
--   · ⚠️ schema.sql 이나 002_accounts.sql 을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 (순서: schema → 002 → 003)
--   · 아이템 목록·가격(js/room-items.js)이나 코인 규칙(js/coin-rules.js)을 고쳤으면 먼저 `npm run sql` → 아래 '자동 생성' 부분이 바뀌어요.
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 안전 설계 (주민 중 초·중학생이 많아요)
--   · 코인은 게임 안에서만 써요. 진짜 돈·결제·현금으로 바꾸기 없음. 개인정보도 새로 받지 않아요
--   · 계정 로그인(닉네임 + 비밀번호 · 익명 아님)한 사람만 코인을 모으고 써요 · 정지 중이면 못 벌고 못 써요
--   · 표(wallets·runs·scores·bag·houses)는 브라우저가 직접 못 읽고 못 써요 → 아래 함수(RPC)로만 (안에서 다시 확인)
--   · 미니게임: 시작할 때 서버가 시각을 적고(run_start) 끝날 때(run_finish) 시간·점수가 말이 되는지 봐요 · 한 판 한 번 · 하루 코인 한도
--   · 랭킹: 닉네임 · 캐릭터 · ✅ · 점수만 (신고 3명으로 숨겨진 계정 · 정지한 계정은 빼요)
--   · 집 넓히기·꾸민 집(v2)은 ✅ 인증한 내 방만 · 가진 아이템과 산 집 단계 안에서만 저장돼요 (rooms 표에 직접 써도 트리거가 막아요)
--   · 탈퇴하면 코인·가방·점수·집 단계도 같이 지워져요 (profiles 를 지우면 따라 지워져요)

-- ============================================================================================
-- 0. 먼저 schema.sql · 002_accounts.sql 이 있어야 해요
-- ============================================================================================
do $f$
begin
  if to_regclass('public.rooms') is null or to_regclass('public.profiles') is null then
    raise exception '먼저 supabase/schema.sql → 002_accounts.sql 을 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

-- ============================================================================================
-- 1. 규칙 (자동 생성 — 손으로 고치지 말고 js/coin-rules.js · js/room-items.js 를 고친 뒤 npm run sql)
-- ============================================================================================
-- ▼ 자동 생성 (npm run sql): coins
-- 코인 숫자 규칙 (js/coin-rules.js COIN)
create or replace function public.coin_conf(k text) returns int language sql immutable as $f$
  select ('{"gap_sec":3,"attend":50,"streak_step":10,"streak_max":7}'::jsonb ->> k)::int
$f$;
-- 게임마다: per 점수 몇 점에 1코인 · max 한 판 최대 · dur 게임 시간 · cap 가장 큰 점수 · min_sec 이보다 빨리 끝나면 코인 없음 (없는 게임 = null)
create or replace function public.coin_game(g text, k text) returns int language sql immutable as $f$
  select ('{"parcel":{"per":4,"max":60,"dur":40,"cap":1000,"min_sec":37},"recycle":{"per":5,"max":60,"dur":45,"cap":1100,"min_sec":42},"cats":{"per":25,"max":60,"dur":90,"cap":1700,"min_sec":8}}'::jsonb -> g ->> k)::int
$f$;
-- ▲ 자동 생성 끝: coins

-- ▼ 자동 생성 (npm run sql): items
-- 상점 (js/room-items.js SHOP · 87가지) — 값(코인) · 가질 수 있는 수 (팔지 않는 것 = null)
create or replace function public.shop_price(k text) returns int language sql immutable as $f$
  select ('{"xtree":{"p":120,"c":5},"gifts":{"p":30,"c":5},"fireplace":{"p":300,"c":2},"snowman":{"p":60,"c":5},"stockings":{"p":20,"c":5},"snowglobe":{"p":40,"c":5},"xwreath":{"p":30,"c":5},"sled":{"p":80,"c":5},"reindeer":{"p":50,"c":5},"ginger":{"p":40,"c":5},"garland":{"p":25,"c":5},"xbell":{"p":30,"c":5},"cocoa":{"p":15,"c":5},"hsofa":{"p":250,"c":2},"canopy":{"p":200,"c":2},"hmirror":{"p":60,"c":5},"ribbon":{"p":20,"c":5},"bunny":{"p":40,"c":5},"neonheart":{"p":80,"c":5},"starlights":{"p":50,"c":5},"dessert":{"p":150,"c":5},"farch":{"p":180,"c":5},"balloons":{"p":30,"c":5},"cloudlamp":{"p":60,"c":5},"musicbox":{"p":90,"c":5},"bowchair":{"p":80,"c":5},"ctable":{"p":100,"c":5},"espresso":{"p":220,"c":2},"cupshelf":{"p":70,"c":5},"pendant":{"p":80,"c":5},"radio":{"p":50,"c":5},"turntable":{"p":160,"c":5},"bookshelf":{"p":180,"c":5},"rattan":{"p":90,"c":5},"menuboard":{"p":40,"c":5},"showcase":{"p":200,"c":2},"candlewarm":{"p":30,"c":5},"monstera":{"p":70,"c":5},"dripset":{"p":40,"c":5},"gchair":{"p":150,"c":5},"gdesk":{"p":300,"c":2},"arcade":{"p":400,"c":2},"beanbag":{"p":60,"c":5},"rgbbar":{"p":50,"c":5},"figshelf":{"p":200,"c":2},"poster":{"p":20,"c":5},"claw":{"p":350,"c":2},"headset":{"p":30,"c":5},"retrotv":{"p":120,"c":5},"keyboard":{"p":40,"c":5},"rocket":{"p":50,"c":5},"gacha":{"p":180,"c":5},"olive":{"p":90,"c":5},"cactus":{"p":25,"c":5},"hangplant":{"p":40,"c":5},"veggie":{"p":120,"c":5},"gbench":{"p":150,"c":5},"fountain":{"p":260,"c":2},"wcan":{"p":15,"c":5},"sunflower":{"p":50,"c":5},"fence":{"p":40,"c":5},"birdhouse":{"p":40,"c":5},"glights":{"p":50,"c":5},"hammock":{"p":220,"c":2},"mushlamp":{"p":45,"c":5},"grassmat":{"p":60,"c":5},"paper:dot":{"p":30,"c":1},"paper:heart":{"p":40,"c":1},"paper:star":{"p":40,"c":1},"paper:check":{"p":40,"c":1},"paper:cloud":{"p":50,"c":1},"paper:leaf":{"p":50,"c":1},"paper:snow":{"p":50,"c":1},"paper:brick":{"p":60,"c":1},"floor:checker":{"p":50,"c":1},"floor:pastel":{"p":50,"c":1},"floor:herring":{"p":60,"c":1},"floor:grass":{"p":60,"c":1},"floor:marble":{"p":80,"c":1},"rug:heart":{"p":30,"c":1},"rug:cloud":{"p":30,"c":1},"rug:star":{"p":30,"c":1},"rug:rainbow":{"p":40,"c":1},"view:night":{"p":80,"c":1},"view:snow":{"p":100,"c":1},"view:blossom":{"p":100,"c":1},"view:aurora":{"p":150,"c":1}}'::jsonb -> k ->> 'p')::int
$f$;
create or replace function public.shop_cap(k text) returns int language sql immutable as $f$
  select ('{"xtree":{"p":120,"c":5},"gifts":{"p":30,"c":5},"fireplace":{"p":300,"c":2},"snowman":{"p":60,"c":5},"stockings":{"p":20,"c":5},"snowglobe":{"p":40,"c":5},"xwreath":{"p":30,"c":5},"sled":{"p":80,"c":5},"reindeer":{"p":50,"c":5},"ginger":{"p":40,"c":5},"garland":{"p":25,"c":5},"xbell":{"p":30,"c":5},"cocoa":{"p":15,"c":5},"hsofa":{"p":250,"c":2},"canopy":{"p":200,"c":2},"hmirror":{"p":60,"c":5},"ribbon":{"p":20,"c":5},"bunny":{"p":40,"c":5},"neonheart":{"p":80,"c":5},"starlights":{"p":50,"c":5},"dessert":{"p":150,"c":5},"farch":{"p":180,"c":5},"balloons":{"p":30,"c":5},"cloudlamp":{"p":60,"c":5},"musicbox":{"p":90,"c":5},"bowchair":{"p":80,"c":5},"ctable":{"p":100,"c":5},"espresso":{"p":220,"c":2},"cupshelf":{"p":70,"c":5},"pendant":{"p":80,"c":5},"radio":{"p":50,"c":5},"turntable":{"p":160,"c":5},"bookshelf":{"p":180,"c":5},"rattan":{"p":90,"c":5},"menuboard":{"p":40,"c":5},"showcase":{"p":200,"c":2},"candlewarm":{"p":30,"c":5},"monstera":{"p":70,"c":5},"dripset":{"p":40,"c":5},"gchair":{"p":150,"c":5},"gdesk":{"p":300,"c":2},"arcade":{"p":400,"c":2},"beanbag":{"p":60,"c":5},"rgbbar":{"p":50,"c":5},"figshelf":{"p":200,"c":2},"poster":{"p":20,"c":5},"claw":{"p":350,"c":2},"headset":{"p":30,"c":5},"retrotv":{"p":120,"c":5},"keyboard":{"p":40,"c":5},"rocket":{"p":50,"c":5},"gacha":{"p":180,"c":5},"olive":{"p":90,"c":5},"cactus":{"p":25,"c":5},"hangplant":{"p":40,"c":5},"veggie":{"p":120,"c":5},"gbench":{"p":150,"c":5},"fountain":{"p":260,"c":2},"wcan":{"p":15,"c":5},"sunflower":{"p":50,"c":5},"fence":{"p":40,"c":5},"birdhouse":{"p":40,"c":5},"glights":{"p":50,"c":5},"hammock":{"p":220,"c":2},"mushlamp":{"p":45,"c":5},"grassmat":{"p":60,"c":5},"paper:dot":{"p":30,"c":1},"paper:heart":{"p":40,"c":1},"paper:star":{"p":40,"c":1},"paper:check":{"p":40,"c":1},"paper:cloud":{"p":50,"c":1},"paper:leaf":{"p":50,"c":1},"paper:snow":{"p":50,"c":1},"paper:brick":{"p":60,"c":1},"floor:checker":{"p":50,"c":1},"floor:pastel":{"p":50,"c":1},"floor:herring":{"p":60,"c":1},"floor:grass":{"p":60,"c":1},"floor:marble":{"p":80,"c":1},"rug:heart":{"p":30,"c":1},"rug:cloud":{"p":30,"c":1},"rug:star":{"p":30,"c":1},"rug:rainbow":{"p":40,"c":1},"view:night":{"p":80,"c":1},"view:snow":{"p":100,"c":1},"view:blossom":{"p":100,"c":1},"view:aurora":{"p":150,"c":1}}'::jsonb -> k ->> 'c')::int
$f$;
-- 집 단계 (js/room-items.js HOUSE): 그 단계로 넓히는 값 · 꾸미기 아이템 수
create or replace function public.house_price(lv int) returns int language sql immutable as $f$
  select (array[0, 150, 400, 800, 1200])[lv]
$f$;
create or replace function public.house_max(lv int) returns int language sql immutable as $f$
  select (array[8, 14, 22, 32, 38])[lv]
$f$;
-- ▲ 자동 생성 끝: items

-- ▼ 자동 생성 (npm run sql): room2
-- 아이템 자리 범위 [x0, x1, z0, z1] (js/room-items.js spaceBox · 그 단계에 없는 공간 = null)
create or replace function public.space_box(s text, lv int) returns numeric[] language sql immutable as $f$
  select case
    when 'main' = s and lv = 1 then array[-1.8, 1.8, -1.8, 1.8]::numeric[]
    when 'main' = s and lv = 2 then array[-1.8, 3.8, -1.8, 1.8]::numeric[]
    when 'main' = s and lv = 3 then array[-1.8, 3.8, -1.8, 1.8]::numeric[]
    when 'main' = s and lv = 4 then array[-1.8, 3.8, -1.8, 1.8]::numeric[]
    when 'main' = s and lv = 5 then array[-1.8, 3.8, -1.8, 1.8]::numeric[]
    when 'loft' = s and lv = 3 then array[-1.8, 3.8, -1.8, -0.25]::numeric[]
    when 'loft' = s and lv = 4 then array[-1.8, 3.8, -1.8, -0.25]::numeric[]
    when 'loft' = s and lv = 5 then array[-1.8, 3.8, -1.8, -0.25]::numeric[]
    when 'bed' = s and lv = 4 then array[-1.8, 3.8, 2.2, 4.8]::numeric[]
    when 'bed' = s and lv = 5 then array[-1.8, 3.8, 2.2, 4.8]::numeric[]
    when 'bal' = s and lv = 5 then array[4.25, 5.35, -1.8, 1.8]::numeric[]
    else null end
$f$;
-- 꾸민 집 v2 JSON 모양 검사 (js/room-items.js checkRoom2 와 같아요)
create or replace function public.room_ok2(j jsonb) returns boolean language plpgsql immutable set search_path = public, pg_temp as $f$
declare p jsonb; ks text; lv int; deco int := 0; bx numeric[]; base jsonb := '{}'::jsonb; k text; n int; x numeric; z numeric; r numeric;
begin
  if j is null or jsonb_typeof(j) is distinct from 'object' then return false; end if;
  if octet_length(j::text) > 10000 then return false; end if;
  select string_agg(t, ',' order by t collate "C") into ks from jsonb_object_keys(j) t;
  if ks is distinct from 'bed,curtain,fairy,fairyc,floor,floor2,floorc,floorc2,items,lamp,lv,paper,paper2,rug,rugc,v,view,wall,wall2,win,winc' then return false; end if;
  if (j->'v') is distinct from '2'::jsonb then return false; end if;
  if jsonb_typeof(j->'lv') is distinct from 'number' or (j->>'lv')::numeric not in (1, 2, 3, 4, 5) then return false; end if;
  lv := (j->>'lv')::numeric::int;
  if jsonb_typeof(j->'fairy') is distinct from 'boolean' then return false; end if;
  if jsonb_typeof(j->'paper') is distinct from 'string' or not ((j->>'paper') = any (array['plaster', 'stripe', 'diamond', 'wainscot', 'dot', 'heart', 'star', 'check', 'cloud', 'leaf', 'snow', 'brick'])) then return false; end if;
  if jsonb_typeof(j->'paper2') is distinct from 'string' or not ((j->>'paper2') = any (array['plaster', 'stripe', 'diamond', 'wainscot', 'dot', 'heart', 'star', 'check', 'cloud', 'leaf', 'snow', 'brick'])) then return false; end if;
  if jsonb_typeof(j->'floor') is distinct from 'string' or not ((j->>'floor') = any (array['wood', 'tile', 'carpet', 'checker', 'pastel', 'herring', 'grass', 'marble'])) then return false; end if;
  if jsonb_typeof(j->'floor2') is distinct from 'string' or not ((j->>'floor2') = any (array['wood', 'tile', 'carpet', 'checker', 'pastel', 'herring', 'grass', 'marble'])) then return false; end if;
  if jsonb_typeof(j->'rug') is distinct from 'string' or not ((j->>'rug') = any (array['round', 'rect', 'none', 'heart', 'cloud', 'star', 'rainbow'])) then return false; end if;
  if jsonb_typeof(j->'view') is distinct from 'string' or not ((j->>'view') = any (array['sunset', 'night', 'snow', 'blossom', 'aurora'])) then return false; end if;
  if jsonb_typeof(j->'win') is distinct from 'string' or not ((j->>'win') = any (array['none', 'ribbon', 'star', 'heart', 'wreath'])) then return false; end if;
  if jsonb_typeof(j->'wall') is distinct from 'string' or not ((j->>'wall') = any (array['cream', 'mold', 'pale', 'peach', 'coral', 'gold', 'plum', 'lilac', 'indigo', 'green', 'lg', 'blue', 'gray'])) then return false; end if;
  if jsonb_typeof(j->'wall2') is distinct from 'string' or not ((j->>'wall2') = any (array['cream', 'mold', 'pale', 'peach', 'coral', 'gold', 'plum', 'lilac', 'indigo', 'green', 'lg', 'blue', 'gray'])) then return false; end if;
  if jsonb_typeof(j->'floorc') is distinct from 'string' or not ((j->>'floorc') = any (array['brown', 'mold', 'cream', 'gray', 'lilac', 'coral', 'peach', 'plum', 'green', 'indigo', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'floorc2') is distinct from 'string' or not ((j->>'floorc2') = any (array['brown', 'mold', 'cream', 'gray', 'lilac', 'coral', 'peach', 'plum', 'green', 'indigo', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'rugc') is distinct from 'string' or not ((j->>'rugc') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'lilac', 'lg', 'indigo', 'pale', 'peach', 'blue', 'cream'])) then return false; end if;
  if jsonb_typeof(j->'bed') is distinct from 'string' or not ((j->>'bed') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'indigo', 'lilac', 'peach', 'lg', 'pale', 'blue', 'cream', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'curtain') is distinct from 'string' or not ((j->>'curtain') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'indigo', 'lilac', 'peach', 'lg', 'pale', 'blue', 'cream', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'fairyc') is distinct from 'string' or not ((j->>'fairyc') = any (array['mix', 'gold', 'pale', 'peach', 'coral', 'orange', 'blue', 'lilac', 'lg'])) then return false; end if;
  if jsonb_typeof(j->'lamp') is distinct from 'string' or not ((j->>'lamp') = any (array['warm', 'warm2', 'gold', 'pale', 'peach', 'coral', 'blue', 'lilac'])) then return false; end if;
  if jsonb_typeof(j->'winc') is distinct from 'string' or not ((j->>'winc') = any (array['coral', 'gold', 'orange', 'pale', 'plum', 'blue', 'lg', 'cream'])) then return false; end if;
  if jsonb_typeof(j->'items') is distinct from 'array' then return false; end if;
  for p in select value from jsonb_array_elements(j->'items') loop
    if jsonb_typeof(p) is distinct from 'object' then return false; end if;
    select string_agg(t, ',' order by t collate "C") into ks from jsonb_object_keys(p) t;
    if ks is distinct from 'c,k,r,s,x,z' then return false; end if;
    if jsonb_typeof(p->'k') is distinct from 'string' or jsonb_typeof(p->'s') is distinct from 'string' or jsonb_typeof(p->'c') is distinct from 'string' then return false; end if;
    if jsonb_typeof(p->'x') is distinct from 'number' or jsonb_typeof(p->'z') is distinct from 'number' or jsonb_typeof(p->'r') is distinct from 'number' then return false; end if;
    k := p->>'k'; x := (p->>'x')::numeric; z := (p->>'z')::numeric; r := (p->>'r')::numeric;
    if not (k = any (array['bed', 'desk', 'lamp', 'shelf', 'frame', 'sofa', 'table', 'xtree', 'gifts', 'fireplace', 'snowman', 'stockings', 'snowglobe', 'xwreath', 'sled', 'reindeer', 'ginger', 'garland', 'xbell', 'cocoa', 'hsofa', 'canopy', 'hmirror', 'ribbon', 'bunny', 'neonheart', 'starlights', 'dessert', 'farch', 'balloons', 'cloudlamp', 'musicbox', 'bowchair', 'ctable', 'espresso', 'cupshelf', 'pendant', 'radio', 'turntable', 'bookshelf', 'rattan', 'menuboard', 'showcase', 'candlewarm', 'monstera', 'dripset', 'gchair', 'gdesk', 'arcade', 'beanbag', 'rgbbar', 'figshelf', 'poster', 'claw', 'headset', 'retrotv', 'keyboard', 'rocket', 'gacha', 'olive', 'cactus', 'hangplant', 'veggie', 'gbench', 'fountain', 'wcan', 'sunflower', 'fence', 'birdhouse', 'glights', 'hammock', 'mushlamp', 'grassmat', 'laptop', 'office', 'books', 'chalkboard', 'backpack:school', 'mortarboard', 'telescope', 'microscope', 'guitar', 'piano', 'drums', 'violin', 'violin:sax', 'mic', 'headphones', 'disco', 'easel', 'camera', 'camera:video', 'game', 'tv', 'boardgame', 'yarn', 'fandom', 'goods', 'plushpile', 'teddy', 'vanity', 'rack', 'bags', 'tent', 'fishing', 'bicycle', 'bicycle:moto', 'board', 'board:snow', 'ball', 'ball:basket', 'ball:base', 'ball:volley', 'ball:tennis', 'ball:golf', 'ball:bowl', 'dumbbell', 'treadmill', 'yoga', 'punch', 'dojang', 'backpack', 'suitcase', 'cat', 'dog', 'fishtank', 'pony', 'plant', 'plant:wheat', 'flowers', 'candles', 'coffee', 'coffee:tea', 'coffee:bubble', 'cake', 'cooking', 'tangerine', 'mintchoco', 'medical', 'medical:tooth', 'parcels', 'toolbox'])) then return false; end if;
    if not ((p->>'c') = '' or (p->>'c') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'indigo', 'lilac', 'peach', 'lg', 'pale', 'blue', 'cream', 'dark'])) then return false; end if;
    if r <> trunc(r) or r < 0 or r > 7 then return false; end if;
    bx := public.space_box(p->>'s', lv);
    if bx is null or x < bx[1] or x > bx[2] or z < bx[3] or z > bx[4] then return false; end if;
    if k = any (array['bed', 'desk', 'lamp', 'shelf', 'frame', 'sofa', 'table']) then
      n := coalesce((base->>k)::int, 0) + 1;
      if n > 3 then return false; end if;
      base := base || jsonb_build_object(k, n);
    else
      deco := deco + 1;
    end if;
  end loop;
  if deco > public.house_max(lv) then return false; end if;
  return true;
end $f$;
-- ▲ 자동 생성 끝: room2

-- ============================================================================================
-- 2. 테이블 (이미 있으면 그대로 · 지우지 않아요)
-- ============================================================================================
-- 🪙 지갑 (계정마다 하나)
create table if not exists public.wallets (
  uid uuid primary key references public.profiles (uid) on delete cascade,
  coins int not null default 0 check (coins >= 0),
  total int not null default 0,                -- 지금까지 모은 코인
  day date,                                     -- '오늘' (한국 날짜) — 바뀌면 아래 둘을 0 으로
  day_coins int not null default 0,             -- 오늘 게임으로 모은 코인
  day_runs int not null default 0,              -- 오늘 시작한 판
  attend_day date,                              -- 마지막 출석한 날
  streak int not null default 0,                -- 이어서 출석한 날 수
  updated_at timestamptz not null default now()
);
-- 🎮 판 (시작 → 끝 한 번 · 하루 지나면 지워요)
create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  uid uuid not null references public.profiles (uid) on delete cascade,
  game text not null,
  started_at timestamptz not null default now(),
  done boolean not null default false
);
create index if not exists runs_uid_idx on public.runs (uid, started_at desc);
-- 🏆 점수 (게임마다 · 이번 주(월요일, 한국) · 역대(2000-01-03))
create table if not exists public.scores (
  uid uuid not null references public.profiles (uid) on delete cascade,
  game text not null,
  wk date not null,
  best int not null check (best >= 0),
  at timestamptz not null default now(),
  primary key (uid, game, wk)
);
create index if not exists scores_rank_idx on public.scores (game, wk, best desc);
-- 🛍️ 가방 (산 아이템 · 벽지 등은 'paper:heart' 처럼)
create table if not exists public.bag (
  uid uuid not null references public.profiles (uid) on delete cascade,
  item text not null check (char_length(item) between 1 and 40),
  n int not null default 1 check (n between 0 and 9),
  at timestamptz not null default now(),
  primary key (uid, item)
);
-- 🏠 집 단계 (✅ 인증한 방 아이디마다 · 넓힌 계정이 탈퇴하면 처음(1단계)으로)
create table if not exists public.houses (
  handle text primary key check (handle ~ '^[a-z0-9._]{1,30}$'),
  lv int not null default 1 check (lv between 1 and 5),
  uid uuid references public.profiles (uid) on delete cascade,
  at timestamptz not null default now()
);

-- ============================================================================================
-- 3. 꾸민 방 검사를 v1(schema.sql room_ok) + v2(room_ok2) 로 넓혀요
--    (schema.sql 을 다시 붙여도 표는 그대로라서 이 검사도 그대로 남아요 · 이 파일을 붙일 때마다 다시 걸어요)
-- ============================================================================================
create or replace function public.room_ok_any(j jsonb) returns boolean language sql immutable as $f$
  select case when (j -> 'v') = '2'::jsonb then public.room_ok2(j) else public.room_ok(j) end
$f$;
alter table public.rooms drop constraint if exists rooms_data_ok;
alter table public.rooms add constraint rooms_data_ok check (public.room_ok_any(data)) not valid;
do $f$
begin
  alter table public.rooms validate constraint rooms_data_ok;
exception when others then
  raise notice '예전 모양의 방이 있어서 검사는 새로 쓰는 방부터 해요';
end $f$;

-- ============================================================================================
-- 4. 도우미 함수
-- ============================================================================================
create or replace function public.kst_day() returns date language sql stable as $f$
  select (now() at time zone 'Asia/Seoul')::date
$f$;
create or replace function public.kst_week() returns date language sql stable as $f$
  select date_trunc('week', now() at time zone 'Asia/Seoul')::date
$f$;
-- 역대 기록 칸
create or replace function public.all_time() returns date language sql immutable as $f$
  select date '2000-01-03'
$f$;
-- 코인을 모으는 사람 = 계정 로그인(익명 아님) · 프로필 있음 · 정지 아님 → uid (아니면 null)
create or replace function public.coin_uid() returns uuid language sql stable security definer set search_path = public, pg_temp as $f$
  select p.uid from public.profiles p
  where p.uid = auth.uid() and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
    and (p.suspended_until is null or p.suspended_until <= now())
$f$;
-- 왜 못 모으는지 (login · suspended)
create or replace function public.coin_why() returns text language sql stable security definer set search_path = public, pg_temp as $f$
  select case when exists (select 1 from public.profiles p where p.uid = auth.uid() and p.suspended_until > now()) then 'suspended' else 'login' end
$f$;
-- 지갑 (없으면 만들고 · 날짜가 바뀌었으면 오늘 칸을 0 으로)
create or replace function public.wallet_of(p_uid uuid) returns public.wallets language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare w public.wallets; d date := public.kst_day();
begin
  insert into public.wallets (uid, day) values (p_uid, d) on conflict (uid) do nothing;
  select * into w from public.wallets where uid = p_uid for update;
  if w.day is distinct from d then
    update public.wallets set day = d, day_coins = 0, day_runs = 0 where uid = p_uid returning * into w;
  end if;
  return w;
end $f$;
-- 출석 코인 (연속 n일째 · js/coin-rules.js attendCoins 와 같아요)
create or replace function public.attend_coins(st int) returns int language sql immutable as $f$
  select public.coin_conf('attend') + public.coin_conf('streak_step') * (least(greatest(1, st), public.coin_conf('streak_max')) - 1)
$f$;
-- 랭킹에 보이는 계정 (신고로 숨겨지지 않았고 · 정지 아님)
create or replace function public.rank_visible(p public.profiles) returns boolean language sql stable as $f$
  select p.flagged_at is null and (p.suspended_until is null or p.suspended_until <= now())
$f$;
-- 꾸민 집(v2)을 저장할 수 있는지: 집 단계 · 가방 (null = 괜찮아요 · '#lv' = 집 단계가 모자라요 · 그 밖 = 모자란 아이템)
--   늘 '지금 로그인한 사람' 기준 (남의 가방은 못 봐요)
create or replace function public.house_missing(p_handle text, p_data jsonb) returns text language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); lv int; need jsonb := '{}'::jsonb; k text; n int; have int; p jsonb;
begin
  if (p_data -> 'v') is distinct from '2'::jsonb then return null; end if;
  select coalesce((select x.lv from public.houses x where x.handle = p_handle), 1) into lv;
  if (p_data ->> 'lv')::numeric > lv then return '#lv'; end if;
  for p in select value from jsonb_array_elements(p_data -> 'items') loop
    k := p ->> 'k';
    if public.shop_price(k) is not null then need := need || jsonb_build_object(k, coalesce((need ->> k)::int, 0) + 1); end if;
  end loop;
  foreach k in array array['paper:' || (p_data ->> 'paper'), 'paper:' || (p_data ->> 'paper2'), 'floor:' || (p_data ->> 'floor'), 'floor:' || (p_data ->> 'floor2'),
                           'rug:' || (p_data ->> 'rug'), 'view:' || (p_data ->> 'view')] loop
    if public.shop_price(k) is not null then need := need || jsonb_build_object(k, 1); end if;
  end loop;
  for k, n in select key, value::int from jsonb_each_text(need) loop
    select coalesce((select b.n from public.bag b where b.uid = me and b.item = k), 0) into have;
    if have < n then return k; end if;
  end loop;
  return null;
end $f$;

-- 꾸민 방(v2)을 rooms 표에 직접 써도 가방·집 단계를 넘지 못하게 (관리자 SQL · GitHub Actions 는 그대로)
create or replace function public.rooms_coins() returns trigger language plpgsql security definer set search_path = public, pg_temp as $f$
declare miss text;
begin
  if auth.uid() is null or (new.data -> 'v') is distinct from '2'::jsonb or not public.room_ok_any(new.data) then return new; end if;   -- 모양이 틀리면 CHECK 가 막아요
  miss := public.house_missing(new.handle, new.data);
  if miss is not null then raise exception 'house %', miss using errcode = 'P0003'; end if;
  return new;
end $f$;
drop trigger if exists rooms_coins on public.rooms;
create trigger rooms_coins before insert or update on public.rooms for each row execute function public.rooms_coins();

-- ============================================================================================
-- 5. RLS — 정책 없음 = 브라우저는 표를 직접 못 읽고 못 써요 (함수로만)
-- ============================================================================================
alter table public.wallets enable row level security;
alter table public.runs enable row level security;
alter table public.scores enable row level security;
alter table public.bag enable row level security;
alter table public.houses enable row level security;

-- ============================================================================================
-- 6. 코인 함수 (브라우저에서 부르는 RPC)
-- ============================================================================================
-- 내 지갑: { ok, coins, total, today, cap, attend{ done, streak, next }, bag{ 열쇠: 개수 }, house{ handle, lv } | null }
create or replace function public.coin_status() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); w public.wallets; h text; lv int; bg jsonb; d date := public.kst_day(); st int; nx int;
begin
  if me is null then return jsonb_build_object('ok', false, 'err', public.coin_why(), 'v', 1); end if;
  w := public.wallet_of(me);
  select o.handle into h from public.owners o where o.uid = me;
  if h is not null then select coalesce((select x.lv from public.houses x where x.handle = h), 1) into lv; end if;
  select coalesce(jsonb_object_agg(b.item, b.n), '{}'::jsonb) into bg from public.bag b where b.uid = me and b.n > 0;
  st := case when w.attend_day >= d - 1 then w.streak else 0 end;
  nx := public.attend_coins(case when w.attend_day = d - 1 then w.streak + 1 when w.attend_day = d then w.streak else 1 end);
  return jsonb_build_object('ok', true, 'v', 1, 'coins', w.coins, 'total', w.total, 'today', w.day_coins,
    'attend', jsonb_build_object('done', w.attend_day is not distinct from d, 'streak', st, 'next', nx),
    'bag', bg, 'house', case when h is null then null else jsonb_build_object('handle', h, 'lv', lv) end);
end $f$;

-- 📅 출석 (하루 한 번 · 이어서 오면 조금씩 더)
create or replace function public.attend() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); w public.wallets; d date := public.kst_day(); st int; got int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  w := public.wallet_of(me);
  if w.attend_day is not distinct from d then return jsonb_build_object('ok', false, 'err', 'done', 'coins', w.coins, 'streak', w.streak); end if;
  st := case when w.attend_day = d - 1 then w.streak + 1 else 1 end;
  got := public.attend_coins(st);
  update public.wallets set coins = coins + got, total = total + got, attend_day = d, streak = st, updated_at = now() where uid = me returning * into w;
  return jsonb_build_object('ok', true, 'got', got, 'coins', w.coins, 'streak', st);
end $f$;

-- 🎮 미니게임 시작 → 판 번호 (3초에 한 번 · 하루 판 수 한도 없음 · 2026-12-08)
create or replace function public.run_start(p_game text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); w public.wallets; last timestamptz; rid uuid;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if public.coin_game(p_game, 'per') is null then return public.j(false, 'game'); end if;
  w := public.wallet_of(me);
  select max(r.started_at) into last from public.runs r where r.uid = me;
  if last > now() - make_interval(secs => public.coin_conf('gap_sec')) then return public.j(false, 'slow'); end if;
  delete from public.runs r where r.uid = me and r.started_at < now() - interval '1 day';
  insert into public.runs (uid, game) values (me, p_game) returning id into rid;
  update public.wallets set day_runs = day_runs + 1 where uid = me;
  return jsonb_build_object('ok', true, 'id', rid);
end $f$;

-- 🏁 미니게임 끝 → 코인 + 점수 (이번 주 · 역대) + 이번 주 순위
create or replace function public.run_finish(p_id uuid, p_score int) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); r public.runs; w public.wallets; sec numeric; g text; got int := 0;
  wk_ date := public.kst_week(); bw int; ba int; nw boolean := false; na boolean := false; rk int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into r from public.runs where id = p_id and uid = me for update;
  if r.id is null then return public.j(false, 'run'); end if;
  if r.done then return public.j(false, 'done'); end if;
  update public.runs set done = true where id = p_id;
  g := r.game;
  sec := extract(epoch from now() - r.started_at);
  if p_score is null or p_score < 0 or p_score > public.coin_game(g, 'cap') then return public.j(false, 'score'); end if;
  if sec < public.coin_game(g, 'min_sec') or sec > 1800 then return public.j(false, 'time'); end if;
  w := public.wallet_of(me);
  if p_score > 0 then got := greatest(0, least(public.coin_game(g, 'max'), p_score / public.coin_game(g, 'per'))); end if;
  if got > 0 then
    update public.wallets set coins = coins + got, total = total + got, day_coins = day_coins + got, updated_at = now() where uid = me returning * into w;
  end if;
  select s.best into bw from public.scores s where s.uid = me and s.game = g and s.wk = wk_;
  select s.best into ba from public.scores s where s.uid = me and s.game = g and s.wk = public.all_time();
  if p_score > 0 and (bw is null or p_score > bw) then
    insert into public.scores (uid, game, wk, best) values (me, g, wk_, p_score) on conflict (uid, game, wk) do update set best = excluded.best, at = now();
    bw := p_score; nw := true;
  end if;
  if p_score > 0 and (ba is null or p_score > ba) then
    insert into public.scores (uid, game, wk, best) values (me, g, public.all_time(), p_score) on conflict (uid, game, wk) do update set best = excluded.best, at = now();
    ba := p_score; na := true;
  end if;
  if bw is not null then
    select 1 + count(*) into rk from public.scores s join public.profiles p on p.uid = s.uid
      where s.game = g and s.wk = wk_ and s.best > bw and public.rank_visible(p);
  end if;
  return jsonb_build_object('ok', true, 'got', got, 'coins', w.coins, 'today', w.day_coins,
    'week', bw, 'all', ba, 'new_week', nw, 'new_all', na, 'rank', rk);
end $f$;

-- 🛍️ 사기 (가방에 하나 더 · 아이템마다 가질 수 있는 수가 있어요)
create or replace function public.buy(p_item text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); pr int := public.shop_price(p_item); cp int := public.shop_cap(p_item); w public.wallets; n int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if pr is null then return public.j(false, 'item'); end if;
  select coalesce((select b.n from public.bag b where b.uid = me and b.item = p_item), 0) into n;
  if n >= cp then return public.j(false, 'cap'); end if;
  w := public.wallet_of(me);
  if w.coins < pr then return jsonb_build_object('ok', false, 'err', 'coins', 'coins', w.coins); end if;
  update public.wallets set coins = coins - pr, updated_at = now() where uid = me returning * into w;
  insert into public.bag (uid, item, n) values (me, p_item, 1) on conflict (uid, item) do update set n = public.bag.n + 1, at = now();
  return jsonb_build_object('ok', true, 'coins', w.coins, 'item', p_item, 'n', n + 1);
end $f$;

-- 🏠 집 넓히기 (✅ 인증한 내 방 · 한 단계씩 · 5단계까지)
create or replace function public.house_up() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); h text; lv int; pr int; w public.wallets;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select o.handle into h from public.owners o where o.uid = me;
  if h is null then return public.j(false, 'owner'); end if;
  select coalesce((select x.lv from public.houses x where x.handle = h), 1) into lv;
  if lv >= 5 then return public.j(false, 'max'); end if;
  pr := public.house_price(lv + 1);
  w := public.wallet_of(me);
  if w.coins < pr then return jsonb_build_object('ok', false, 'err', 'coins', 'coins', w.coins, 'price', pr); end if;
  update public.wallets set coins = coins - pr, updated_at = now() where uid = me returning * into w;
  insert into public.houses (handle, lv, uid) values (h, lv + 1, me) on conflict (handle) do update set lv = excluded.lv, uid = excluded.uid, at = now();
  return jsonb_build_object('ok', true, 'lv', lv + 1, 'coins', w.coins, 'handle', h);
end $f$;

-- 🎨 꾸민 집 저장 (v1·v2 · security invoker → RLS 가 '주인만' · CHECK 가 모양 · 여기서 가방·집 단계)
create or replace function public.save_house(p_handle text, p_data jsonb) returns jsonb language plpgsql volatile security invoker set search_path = public, pg_temp as $f$
declare miss text;
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  if not public.owns(p_handle) then return public.j(false, 'owner'); end if;
  if not public.room_ok_any(p_data) then return public.j(false, 'shape'); end if;
  miss := public.house_missing(p_handle, p_data);
  if miss = '#lv' then return public.j(false, 'level'); end if;
  if miss is not null then return jsonb_build_object('ok', false, 'err', 'bag', 'item', miss); end if;
  insert into public.rooms (handle, data) values (p_handle, p_data)
    on conflict (handle) do update set data = excluded.data;
  return public.j(true);
exception when sqlstate 'P0001' then return public.j(false, 'slow');
end $f$;

-- 🏡 집 단계 목록 (단지 화면 창가 꽃상자 · 누구나) → { 아이디: 단계 } (2단계 이상만)
create or replace function public.house_levels() returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select coalesce(jsonb_object_agg(handle, lv), '{}'::jsonb) from public.houses where lv >= 2
$f$;

-- 🏆 랭킹 (게임마다 · 이번 주 / 역대 · 위 20명 + 내 순위) — 누구나 볼 수 있어요
create or replace function public.ranks(p_game text, p_week boolean default true) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare wk_ date := case when p_week then public.kst_week() else public.all_time() end; me uuid := auth.uid(); list jsonb; mine jsonb;
begin
  if public.coin_game(p_game, 'per') is null then return public.j(false, 'game'); end if;
  with v as (
    select s.uid, s.best, s.at, p.nickname, p.animal, p.color, p.pid,
      exists (select 1 from public.owners o where o.uid = s.uid and o.handle is not null) as ok
    from public.scores s join public.profiles p on p.uid = s.uid
    where s.game = p_game and s.wk = wk_ and public.rank_visible(p)
  ), r as (
    select v.*, rank() over (order by v.best desc) as rk, row_number() over (order by v.best desc, v.at asc) as rn from v
  )
  select coalesce(jsonb_agg(jsonb_build_object('rank', r.rk, 'nick', r.nickname, 'animal', r.animal, 'color', r.color, 'pid', r.pid, 'v', r.ok, 'score', r.best,
      'me', me is not null and r.uid = me) order by r.rn), '[]'::jsonb)
    into list from r where r.rn <= 20;
  with v as (
    select s.uid, s.best from public.scores s join public.profiles p on p.uid = s.uid
    where s.game = p_game and s.wk = wk_ and public.rank_visible(p)
  )
  select jsonb_build_object('rank', 1 + (select count(*) from v x where x.best > v.best), 'score', v.best) into mine from v where me is not null and v.uid = me;
  return jsonb_build_object('ok', true, 'game', p_game, 'week', p_week, 'list', list, 'me', mine);
end $f$;

-- ============================================================================================
-- 7. 관리자 (?admin) — 코인 지우기 (장난으로 모은 것 같을 때) · 관리자만
-- ============================================================================================
create or replace function public.admin_coins(p_uid uuid, p_coins int) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if not exists (select 1 from public.profiles where uid = p_uid) then return public.j(false, 'account'); end if;
  perform public.wallet_of(p_uid);
  update public.wallets set coins = greatest(0, least(coalesce(p_coins, 0), 1000000)), updated_at = now() where uid = p_uid;
  if coalesce(p_coins, 0) = 0 then delete from public.scores where uid = p_uid; end if;   -- 0 으로 = 랭킹에서도 빼요
  return public.j(true);
end $f$;

-- ============================================================================================
-- 8. 권한 — 표·함수마다 누가 쓸 수 있는지 (Supabase 기본값보다 좁게)
-- ============================================================================================
revoke all on table public.wallets, public.runs, public.scores, public.bag, public.houses from anon, authenticated;
grant all on table public.wallets, public.runs, public.scores, public.bag, public.houses to service_role;

revoke all on function public.coin_conf(text), public.coin_game(text, text), public.shop_price(text), public.shop_cap(text), public.house_price(int), public.house_max(int),
  public.space_box(text, int), public.room_ok2(jsonb), public.room_ok_any(jsonb),
  public.kst_day(), public.kst_week(), public.all_time(), public.coin_uid(), public.coin_why(), public.wallet_of(uuid), public.attend_coins(int), public.rank_visible(public.profiles),
  public.house_missing(text, jsonb), public.rooms_coins(),
  public.coin_status(), public.attend(), public.run_start(text), public.run_finish(uuid, int), public.buy(text), public.house_up(), public.save_house(text, jsonb),
  public.house_levels(), public.ranks(text, boolean), public.admin_coins(uuid, int)
  from public, anon, authenticated;
-- 누구나 (로그인 전에도): 랭킹 · 집 단계 목록(꽃상자) · 숫자 규칙
grant execute on function public.ranks(text, boolean), public.house_levels(), public.coin_conf(text), public.coin_game(text, text),
  public.kst_week(), public.all_time(), public.rank_visible(public.profiles) to anon, authenticated;
-- 로그인한 사람 (안에서 계정인지 다시 봐요): 지갑 · 출석 · 판 · 사기 · 집 넓히기 · 꾸민 집 저장 · 관리자
--   room_ok_any · room_ok2 · space_box · house_max · shop_price · house_missing · rooms_coins 는 표 검사(CHECK)·트리거·save_house(security invoker)에서 써요
grant execute on function public.coin_status(), public.attend(), public.run_start(text), public.run_finish(uuid, int), public.buy(text), public.house_up(),
  public.save_house(text, jsonb), public.admin_coins(uuid, int),
  public.room_ok_any(jsonb), public.room_ok2(jsonb), public.space_box(text, int), public.house_max(int), public.shop_price(text), public.house_missing(text, jsonb), public.rooms_coins()
  to authenticated;

-- ==================== 004_economy.sql ====================
-- 💰 랜선아파트 Supabase 설정 4 — 경제: 오늘의 일거리 · 월세 · 이웃 방 구경 · 👍 좋아요 · 단지 동전 줍기 · 되팔기 · 🏪 장터(주민끼리 거래) · 🎰 행운 오락실
--
-- 쓰는 법: schema.sql → 002_accounts.sql → 003_coins.sql 다음에 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 코인·장터 물건·좋아요 기록은 그대로 두고 함수·규칙만 새로 고쳐요.
--   · ⚠️ 앞 파일(schema · 002 · 003)을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 (순서: schema → 002 → 003 → 004)
--   · 숫자 규칙(js/econ-rules.js)을 고쳤으면 먼저 `npm run sql` → 아래 '자동 생성' 부분이 바뀌어요.
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 안전 설계 (주민 중 초·중학생이 많아요)
--   · 코인은 게임 안에서만 써요. 진짜 돈·결제·현금으로 바꾸기 없음 · 코인을 남에게 보내는 기능은 없어요
--   · 장터: 값은 상점 값의 50~150% 안에서만 · 사고팔 때 대화 없음 (닉네임·캐릭터만) · 신고로 숨겨진 계정·정지 계정 물건은 안 보여요
--   · 오락실: 한 판·하루 건 코인·하루 판 수 한도 · 관리자가 끌 수 있어요 · 결과는 서버가 정해요 (화면은 보여 주기만)
--   · 표는 브라우저가 직접 못 읽고 못 써요 → 아래 함수(RPC)로만 (안에서 다시 확인) · 탈퇴하면 같이 지워져요

-- ============================================================================================
-- 0. 먼저 schema.sql · 002_accounts.sql · 003_coins.sql 이 있어야 해요
-- ============================================================================================
do $f$
begin
  if to_regclass('public.wallets') is null or to_regclass('public.bag') is null or to_regclass('public.app_settings') is null then
    raise exception '먼저 supabase/schema.sql → 002_accounts.sql → 003_coins.sql 을 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

-- ============================================================================================
-- 1. 규칙 (자동 생성 — 손으로 고치지 말고 js/econ-rules.js 를 고친 뒤 npm run sql)
-- ============================================================================================
-- ▼ 자동 생성 (npm run sql): econ
-- 경제 숫자 규칙 (js/econ-rules.js ECON)
create or replace function public.econ_conf(k text) returns int language sql immutable as $f$
  select ('{"visit_coin":6,"like_give":3,"like_get":12,"rent_base":30,"rent_per_lv":40,"pickup_n":12,"pickup_coin":10,"sell_pct":50,"quests_per_day":3,"market_min":50,"market_max":150,"market_fee":10,"market_list":5,"market_days":3,"market_buys":10,"arcade_on":1,"arcade_min":10,"arcade_max":100,"arcade_day":0,"arcade_plays":0}'::jsonb ->> k)::int
$f$;
-- 오늘의 일거리 (순서 그대로 · 받은 일거리 비트도 이 순서)
create or replace function public.econ_quest_ids() returns text[] language sql immutable as $f$
  select array['parcel', 'recycle', 'cats', 'runs3', 'visit3', 'like2', 'pick3', 'attend']::text[]
$f$;
create or replace function public.econ_quest(id text) returns jsonb language sql immutable as $f$
  select '{"parcel":{"kind":"run:parcel","n":1,"coin":50},"recycle":{"kind":"run:recycle","n":1,"coin":50},"cats":{"kind":"run:cats","n":1,"coin":60},"runs3":{"kind":"run:any","n":3,"coin":80},"visit3":{"kind":"visit","n":3,"coin":50},"like2":{"kind":"like","n":2,"coin":40},"pick3":{"kind":"pick","n":3,"coin":50},"attend":{"kind":"attend","n":1,"coin":30}}'::jsonb -> id
$f$;
-- 🎰 오락실 게임 (동전 배율 · 슬롯 표[1000번 중, 배%, 종류] · 룰렛 칸 배%)
create or replace function public.econ_game(g text) returns jsonb language sql immutable as $f$
  select '{"coin":{"pay":190},"slot":{"table":[[10,2500,"jack"],[50,600,"three"],[250,150,"two"]],"icons":["👑","🏠","🌙","⭐","🍀","🔔"]},"wheel":{"slots":[0,50,0,150,0,200,50,300]}}'::jsonb -> g
$f$;
-- ▲ 자동 생성 끝: econ

-- ============================================================================================
-- 2. 테이블 (이미 있으면 그대로 · 지우지 않아요)
-- ============================================================================================
-- 📋 오늘 한 것 (계정 · 한국 날짜마다 한 줄 · 7일 지나면 지워요)
create table if not exists public.econ_day (
  uid uuid not null references public.profiles (uid) on delete cascade,
  day date not null,
  visits int not null default 0,          -- 코인 받은 이웃 방 구경
  gave int not null default 0,            -- 누른 좋아요
  got int not null default 0,             -- 받은 좋아요 (코인 받은 것)
  picks int not null default 0,           -- 주운 동전 (비트)
  rent boolean not null default false,    -- 월세 받음
  claimed int not null default 0,         -- 받은 일거리 (비트 · ECON.quests 순서)
  bet int not null default 0,             -- 오락실에 건 코인
  plays int not null default 0,           -- 오락실 판 수
  buys int not null default 0,            -- 장터에서 산 수
  primary key (uid, day)
);
-- 🪙 단지 동전은 1시간마다 새로 (2026-12-08 · picks = 그 시간에 주운 동전 비트)
alter table public.econ_day add column if not exists pick_hr int not null default -1;   -- picks 가 어느 시간(한국 0~23) 것인지
alter table public.econ_day add column if not exists pick_cnt int not null default 0;   -- 오늘 주운 동전 수 (일거리용)
-- 👀 오늘 구경한 방 (같은 방은 하루 한 번만 코인)
create table if not exists public.econ_visits (
  uid uuid not null references public.profiles (uid) on delete cascade,
  day date not null,
  handle text not null check (handle ~ '^[a-z0-9._]{1,30}$'),
  primary key (uid, day, handle)
);
-- 👍 좋아요 (한 사람이 한 방에 하루 한 번 · 방마다 모두 몇 개인지 보여요)
create table if not exists public.room_likes (
  uid uuid not null references public.profiles (uid) on delete cascade,
  handle text not null check (handle ~ '^[a-z0-9._]{1,30}$'),
  day date not null,
  at timestamptz not null default now(),
  primary key (uid, handle, day)
);
create index if not exists room_likes_handle_idx on public.room_likes (handle);
-- 🏪 장터 (올린 물건은 가방에서 빠져서 맡겨져요 · 팔리면 산 사람 가방으로 · 기한이 지나면 내 가방으로)
create table if not exists public.market (
  id bigserial primary key,
  seller uuid not null references public.profiles (uid) on delete cascade,
  item text not null check (char_length(item) between 1 and 40),
  price int not null check (price between 1 and 100000),
  at timestamptz not null default now(),
  ends timestamptz not null,
  buyer uuid references public.profiles (uid) on delete set null,
  sold_at timestamptz,
  back boolean not null default false     -- 내 가방으로 돌아옴 (취소·기한 끝)
);
create index if not exists market_open_idx on public.market (item, price) where sold_at is null and not back;
create index if not exists market_seller_idx on public.market (seller, at desc);
-- 🎰 오락실 기록 (관리자 확인용 · 30일 지나면 지워요)
create table if not exists public.arcade_log (
  id bigserial primary key,
  uid uuid not null references public.profiles (uid) on delete cascade,
  game text not null,
  bet int not null,
  win int not null,
  at timestamptz not null default now()
);
create index if not exists arcade_log_at_idx on public.arcade_log (at desc);
-- 🎰 오락실 스위치·한도 (관리자가 ?admin 에서 바꿔요 · 처음 값은 js/econ-rules.js)
alter table public.app_settings add column if not exists arcade_on boolean;
alter table public.app_settings add column if not exists arcade_min int;
alter table public.app_settings add column if not exists arcade_max int;
alter table public.app_settings add column if not exists arcade_day int;
alter table public.app_settings add column if not exists arcade_plays int;
update public.app_settings set arcade_on = coalesce(arcade_on, public.econ_conf('arcade_on') = 1), arcade_min = coalesce(arcade_min, public.econ_conf('arcade_min')),
  arcade_max = coalesce(arcade_max, public.econ_conf('arcade_max')), arcade_day = coalesce(arcade_day, public.econ_conf('arcade_day')),
  arcade_plays = coalesce(arcade_plays, public.econ_conf('arcade_plays')) where id = 1;
-- 2026-12-07: 받는 코인을 올리면서 오락실 기본 한도도 올렸어요 → 예전 기본값(5·30·300·40) 그대로인 서버만 새 값으로 (관리자가 바꾼 값은 그대로)
update public.app_settings set arcade_min = public.econ_conf('arcade_min'), arcade_max = public.econ_conf('arcade_max'), arcade_day = public.econ_conf('arcade_day'), arcade_plays = public.econ_conf('arcade_plays')
  where id = 1 and arcade_min = 5 and arcade_max = 30 and arcade_day = 300 and arcade_plays = 40;
-- 2026-12-08: 오락실 하루 한도 없음 (0 = 없음) → 예전 기본값(하루 1,000 · 60판) 그대로인 서버만 한 번 0으로 (관리자가 바꾼 값·나중에 다시 건 한도는 그대로)
alter table public.app_settings add column if not exists arcade_v int not null default 0;
update public.app_settings set arcade_day = 0, arcade_plays = 0 where id = 1 and arcade_v < 2 and arcade_day = 1000 and arcade_plays = 60;
update public.app_settings set arcade_v = 2 where id = 1 and arcade_v < 2;

alter table public.econ_day enable row level security;
alter table public.econ_visits enable row level security;
alter table public.room_likes enable row level security;
alter table public.market enable row level security;
alter table public.arcade_log enable row level security;

-- ============================================================================================
-- 3. 도우미
-- ============================================================================================
-- 한국 시각 (0~23) · 켜진 비트 수 (2026-12-08 · 단지 동전 1시간마다)
create or replace function public.kst_hour() returns int language sql stable as $f$
  select extract(hour from now() at time zone 'Asia/Seoul')::int
$f$;
create or replace function public.bit_n(p int) returns int language sql immutable as $f$
  select coalesce(length(replace((p::bit(32))::text, '0', '')), 0)
$f$;
-- 오늘 한 것 (없으면 만들어요 · 오래된 줄 정리)
create or replace function public.econ_of(p_uid uuid) returns public.econ_day language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare e public.econ_day; d date := public.kst_day();
begin
  insert into public.econ_day (uid, day) values (p_uid, d) on conflict (uid, day) do nothing;
  select * into e from public.econ_day where uid = p_uid and day = d for update;
  if random() < .02 then
    delete from public.econ_day where day < d - 7;
    delete from public.econ_visits where day < d - 1;
    delete from public.arcade_log where at < now() - interval '30 days';
  end if;
  return e;
end $f$;
-- 오늘의 일거리 (날짜 → 일거리 id 3개 · js/econ-rules.js questsOf 와 같은 식)
create or replace function public.quests_of(p_day date) returns text[] language plpgsql immutable as $f$
declare s text := to_char(p_day, 'YYYY-MM-DD'); h bigint := 0; ids text[] := public.econ_quest_ids(); n int := array_length(public.econ_quest_ids(), 1); out_ text[] := '{}'; k int := 0; i int; c text;
begin
  foreach c in array regexp_split_to_array(s, '') loop h := (h * 31 + ascii(c)) % 1000003; end loop;
  while coalesce(array_length(out_, 1), 0) < public.econ_conf('quests_per_day') and k < n * 2 loop
    i := ((h + k * 5) % n) + 1;
    if not (ids[i] = any(out_)) then out_ := out_ || ids[i]; end if;
    k := k + 1;
  end loop;
  return out_;
end $f$;
-- 일거리 진행 (지금까지 몇 번)
create or replace function public.quest_count(p_uid uuid, p_kind text) returns int language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare d date := public.kst_day(); t0 timestamptz := (public.kst_day()::timestamp at time zone 'Asia/Seoul'); e public.econ_day; n int := 0; b int;
begin
  select * into e from public.econ_day where uid = p_uid and day = d;
  if p_kind like 'run:%' then
    select count(*) into n from public.runs r where r.uid = p_uid and r.done and r.started_at >= t0 and (p_kind = 'run:any' or r.game = substr(p_kind, 5));
  elsif p_kind = 'visit' then n := coalesce(e.visits, 0);
  elsif p_kind = 'like' then n := coalesce(e.gave, 0);
  elsif p_kind = 'pick' then n := greatest(coalesce(e.pick_cnt, 0), public.bit_n(coalesce(e.picks, 0)));
  elsif p_kind = 'attend' then select case when w.attend_day = d then 1 else 0 end into n from public.wallets w where w.uid = p_uid;
  end if;
  return coalesce(n, 0);
end $f$;
-- 코인 더하기 (번 코인 · total 도) → 남은 코인
create or replace function public.coin_add(p_uid uuid, p_n int) returns int language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare w public.wallets;
begin
  perform public.wallet_of(p_uid);
  update public.wallets set coins = greatest(0, coins + p_n), total = total + greatest(0, p_n), updated_at = now() where uid = p_uid returning * into w;
  return w.coins;
end $f$;
-- 꾸민 집(저장된 것)에 놓인 수 — 팔거나 장터에 올릴 수 있는지 볼 때
create or replace function public.used_in_house(p_uid uuid, p_item text) returns int language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare h text; d jsonb; n int := 0; p jsonb; kind text := split_part(p_item, ':', 1); val text := split_part(p_item, ':', 2);
begin
  select o.handle into h from public.owners o where o.uid = p_uid;
  if h is null then return 0; end if;
  select r.data into d from public.rooms r where r.handle = h;
  if d is null or (d -> 'v') is distinct from '2'::jsonb then return 0; end if;
  if strpos(p_item, ':') > 0 then
    if kind = 'paper' and (d ->> 'paper' = val or d ->> 'paper2' = val) then return 1; end if;
    if kind = 'floor' and (d ->> 'floor' = val or d ->> 'floor2' = val) then return 1; end if;
    if kind in ('rug', 'view') and d ->> kind = val then return 1; end if;
    return 0;
  end if;
  for p in select value from jsonb_array_elements(d -> 'items') loop
    if p ->> 'k' = p_item then n := n + 1; end if;
  end loop;
  return n;
end $f$;
-- 가방에서 빼도 되는 수 (가진 수 - 꾸민 집에 놓인 수)
create or replace function public.bag_free(p_uid uuid, p_item text) returns int language sql stable security definer set search_path = public, pg_temp as $f$
  select greatest(0, coalesce((select b.n from public.bag b where b.uid = p_uid and b.item = p_item), 0) - public.used_in_house(p_uid, p_item))
$f$;
-- 오락실 설정 (관리자가 바꾼 값)
create or replace function public.arcade_set() returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select jsonb_build_object('on', coalesce(s.arcade_on, true), 'min', coalesce(s.arcade_min, public.econ_conf('arcade_min')), 'max', coalesce(s.arcade_max, public.econ_conf('arcade_max')),
    'day', coalesce(s.arcade_day, public.econ_conf('arcade_day')), 'plays', coalesce(s.arcade_plays, public.econ_conf('arcade_plays')))
  from public.app_settings s where s.id = 1
$f$;

-- ============================================================================================
-- 4. 경제 함수 (브라우저에서 부르는 RPC)
-- ============================================================================================
-- 오늘 벌기 현황: { ok, day, visits{n,coin}, likes{gave,got}, picks(이번 시간 비트), pick_hr, pick_cnt, rent{done,coin}, quests:[{id,n,need,coin,claimed}], arcade{on,min,max,day,used,plays,max_plays}, market{buys,max} }
create or replace function public.econ_status() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; qs jsonb := '[]'::jsonb; q text; i int; a jsonb := public.arcade_set(); lv int; h text; hr int := public.kst_hour();
begin
  if me is null then return jsonb_build_object('ok', false, 'err', public.coin_why(), 'arcade', a); end if;
  e := public.econ_of(me);
  foreach q in array public.quests_of(public.kst_day()) loop
    i := array_position(public.econ_quest_ids(), q) - 1;
    qs := qs || jsonb_build_object('id', q, 'n', least(public.quest_count(me, public.econ_quest(q) ->> 'kind'), (public.econ_quest(q) ->> 'n')::int),
      'need', (public.econ_quest(q) ->> 'n')::int, 'coin', (public.econ_quest(q) ->> 'coin')::int, 'claimed', (e.claimed >> i) & 1 = 1);
  end loop;
  select o.handle into h from public.owners o where o.uid = me;
  lv := case when h is null then 0 else coalesce((select x.lv from public.houses x where x.handle = h), 1) end;
  return jsonb_build_object('ok', true, 'day', public.kst_day(),
    'visits', jsonb_build_object('n', e.visits, 'coin', public.econ_conf('visit_coin')),
    'likes', jsonb_build_object('gave', e.gave, 'got', e.got),
    'picks', case when e.pick_hr = hr then e.picks else 0 end, 'pick_hr', hr, 'pick_cnt', greatest(e.pick_cnt, public.bit_n(e.picks)), 'pick_n', public.econ_conf('pickup_n'), 'pick_coin', public.econ_conf('pickup_coin'),
    'rent', jsonb_build_object('done', e.rent, 'coin', public.econ_conf('rent_base') + public.econ_conf('rent_per_lv') * lv),
    'quests', qs,
    'arcade', a || jsonb_build_object('used', e.bet, 'plays_used', e.plays),
    'market', jsonb_build_object('buys', e.buys, 'max', public.econ_conf('market_buys')));
end $f$;

-- 👀 이웃 방 구경 (내 방 빼고 · 같은 방은 하루 한 번 · 하루 한도 없음)
create or replace function public.visit_room(p_handle text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; d date := public.kst_day(); c int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if p_handle is null or p_handle !~ '^[a-z0-9._]{1,30}$' then return public.j(false, 'handle'); end if;
  if exists (select 1 from public.owners o where o.uid = me and o.handle = p_handle) then return public.j(false, 'mine'); end if;
  e := public.econ_of(me);
  insert into public.econ_visits (uid, day, handle) values (me, d, p_handle) on conflict do nothing;
  if not found then return public.j(false, 'done'); end if;
  update public.econ_day set visits = visits + 1 where uid = me and day = d;
  c := public.coin_add(me, public.econ_conf('visit_coin'));
  return jsonb_build_object('ok', true, 'got', public.econ_conf('visit_coin'), 'coins', c, 'n', e.visits + 1);
end $f$;

-- 👍 좋아요 (한 방에 하루 한 번 · 누른 사람 +like_give · ✅ 주인 +like_get · 하루 한도 없음)
create or replace function public.like_room(p_handle text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; d date := public.kst_day(); own uuid; oe public.econ_day; g1 int := 0; c int; total int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if p_handle is null or p_handle !~ '^[a-z0-9._]{1,30}$' then return public.j(false, 'handle'); end if;
  select o.uid into own from public.owners o where o.handle = p_handle limit 1;
  if own = me then return public.j(false, 'mine'); end if;
  e := public.econ_of(me);
  insert into public.room_likes (uid, handle, day) values (me, p_handle, d) on conflict do nothing;
  if not found then return public.j(false, 'done'); end if;
  update public.econ_day x set gave = x.gave + 1 where x.uid = me and x.day = d;
  g1 := public.econ_conf('like_give'); c := public.coin_add(me, g1);
  if own is not null and exists (select 1 from public.profiles p where p.uid = own and (p.suspended_until is null or p.suspended_until <= now())) then
    oe := public.econ_of(own);
    update public.econ_day x set got = x.got + 1 where x.uid = own and x.day = d;
    perform public.coin_add(own, public.econ_conf('like_get'));
  end if;
  select count(*) into total from public.room_likes where handle = p_handle;
  return jsonb_build_object('ok', true, 'got', g1, 'coins', c, 'likes', total);
end $f$;

-- 👍 방 좋아요 수 + 내가 오늘 눌렀는지 (누구나)
create or replace function public.room_likes_of(p_handle text) returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select jsonb_build_object('ok', true, 'likes', (select count(*) from public.room_likes where handle = p_handle),
    'mine', exists (select 1 from public.room_likes where handle = p_handle and uid = auth.uid() and day = public.kst_day()))
$f$;

-- 🏠 월세 (하루 한 번 · 10 + 집 단계 × 15 · ✅ 집이 없으면 10)
create or replace function public.collect_rent() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; h text; lv int := 0; got int; c int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  e := public.econ_of(me);
  if e.rent then return public.j(false, 'done'); end if;
  select o.handle into h from public.owners o where o.uid = me;
  if h is not null then lv := coalesce((select x.lv from public.houses x where x.handle = h), 1); end if;
  got := public.econ_conf('rent_base') + public.econ_conf('rent_per_lv') * lv;
  update public.econ_day set rent = true where uid = me and day = public.kst_day();
  c := public.coin_add(me, got);
  return jsonb_build_object('ok', true, 'got', got, 'coins', c, 'lv', lv);
end $f$;

-- 🪙 단지 동전 줍기 (0 ~ n-1 번 동전 · 1시간마다 새 동전 · 그 시간에 한 번씩)
create or replace function public.pick_coin(p_i int) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; c int; hr int := public.kst_hour(); pk int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if p_i is null or p_i < 0 or p_i >= public.econ_conf('pickup_n') then return public.j(false, 'coin'); end if;
  e := public.econ_of(me);
  pk := case when e.pick_hr = hr then e.picks else 0 end;
  if (pk >> p_i) & 1 = 1 then return public.j(false, 'done'); end if;
  update public.econ_day set picks = pk | (1 << p_i), pick_hr = hr, pick_cnt = greatest(pick_cnt, public.bit_n(picks)) + 1 where uid = me and day = public.kst_day();
  c := public.coin_add(me, public.econ_conf('pickup_coin'));
  return jsonb_build_object('ok', true, 'got', public.econ_conf('pickup_coin'), 'coins', c, 'picks', pk | (1 << p_i), 'pick_hr', hr);
end $f$;

-- 📋 일거리 받기 (오늘 일거리 · 다 했을 때 · 한 번)
create or replace function public.quest_claim(p_id text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; q jsonb := public.econ_quest(p_id); i int; got int; c int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if q is null or not (p_id = any(public.quests_of(public.kst_day()))) then return public.j(false, 'quest'); end if;
  e := public.econ_of(me);
  i := array_position(public.econ_quest_ids(), p_id) - 1;
  if (e.claimed >> i) & 1 = 1 then return public.j(false, 'done'); end if;
  if public.quest_count(me, q ->> 'kind') < (q ->> 'n')::int then return public.j(false, 'todo'); end if;
  update public.econ_day set claimed = claimed | (1 << i) where uid = me and day = public.kst_day();
  got := (q ->> 'coin')::int; c := public.coin_add(me, got);
  return jsonb_build_object('ok', true, 'got', got, 'coins', c);
end $f$;

-- 💰 되팔기 (상점에 · 산 값의 50% · 꾸민 집에 놓인 건 못 팔아요)
create or replace function public.sell_item(p_item text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); pr int := public.shop_price(p_item); got int; c int; left_ int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if pr is null then return public.j(false, 'item'); end if;
  if public.bag_free(me, p_item) < 1 then return public.j(false, 'used'); end if;
  update public.bag b set n = b.n - 1 where b.uid = me and b.item = p_item returning b.n into left_;
  delete from public.bag b where b.uid = me and b.item = p_item and b.n <= 0;
  got := pr * public.econ_conf('sell_pct') / 100;
  c := public.coin_add(me, got);
  return jsonb_build_object('ok', true, 'got', got, 'coins', c, 'n', left_);
end $f$;

-- 🏪 장터: 물건 목록 (팔리는 중 · 기한 안 · 숨겨진 계정 빼고 · 아이템 고르면 그것만 · 싼 순)
create or replace function public.market_browse(p_item text default null) returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select jsonb_build_object('ok', true, 'list', coalesce(jsonb_agg(x.j order by x.price, x.at), '[]'::jsonb)) from (
    select m.price, m.at, jsonb_build_object('id', m.id, 'item', m.item, 'price', m.price, 'ends', m.ends, 'nick', p.nickname, 'animal', p.animal, 'color', p.color, 'pid', p.pid,
      'v', exists (select 1 from public.owners o where o.uid = m.seller and o.handle is not null), 'mine', m.seller = auth.uid()) as j
    from public.market m join public.profiles p on p.uid = m.seller
    where m.sold_at is null and not m.back and m.ends > now() and public.rank_visible(p) and (p_item is null or m.item = p_item)
    order by m.price, m.at limit 60
  ) x
$f$;

-- 기한이 지난 내 물건 → 내 가방으로 (가방이 꽉 찼으면 장터에 그대로 둬요 · 다른 사람은 못 사요)
create or replace function public.market_sweep(p_uid uuid) returns int language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare m record; cnt int := 0; have int;
begin
  for m in select * from public.market where seller = p_uid and sold_at is null and not back and ends <= now() for update loop
    select coalesce((select b.n from public.bag b where b.uid = p_uid and b.item = m.item), 0) into have;
    if have >= coalesce(public.shop_cap(m.item), 1) then continue; end if;
    insert into public.bag (uid, item, n) values (p_uid, m.item, 1) on conflict (uid, item) do update set n = public.bag.n + 1, at = now();
    update public.market set back = true where id = m.id;
    cnt := cnt + 1;
  end loop;
  return cnt;
end $f$;

-- 🏪 내 장터 (올린 것 · 팔린 것 최근 20개)
create or replace function public.market_mine() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); back_ int; list jsonb;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  back_ := public.market_sweep(me);
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'item', m.item, 'price', m.price, 'ends', m.ends, 'sold', m.sold_at is not null, 'back', m.back,
      'net', m.price - ceil(m.price * public.econ_conf('market_fee') / 100.0)::int) order by m.at desc), '[]'::jsonb)
    into list from (select * from public.market where seller = me order by at desc limit 20) m;
  return jsonb_build_object('ok', true, 'list', list, 'returned', back_,
    'open', (select count(*) from public.market where seller = me and sold_at is null and not back));
end $f$;

-- 🏪 올리기 (가방에서 빼서 맡겨요 · 값 범위 · 한 사람 5개까지 · 3일)
create or replace function public.market_list(p_item text, p_price int) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); pr int := public.shop_price(p_item); lo int; hi int; id_ bigint;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if pr is null then return public.j(false, 'item'); end if;
  lo := ceil(pr * public.econ_conf('market_min') / 100.0)::int; hi := floor(pr * public.econ_conf('market_max') / 100.0)::int;
  if p_price is null or p_price < lo or p_price > hi then return jsonb_build_object('ok', false, 'err', 'price', 'min', lo, 'max', hi); end if;
  perform public.market_sweep(me);
  if (select count(*) from public.market where seller = me and sold_at is null and not back) >= public.econ_conf('market_list') then return public.j(false, 'full'); end if;
  if public.bag_free(me, p_item) < 1 then return public.j(false, 'used'); end if;
  update public.bag b set n = b.n - 1 where b.uid = me and b.item = p_item;
  delete from public.bag b where b.uid = me and b.item = p_item and b.n <= 0;
  insert into public.market (seller, item, price, ends) values (me, p_item, p_price, now() + make_interval(days => public.econ_conf('market_days'))) returning id into id_;
  return jsonb_build_object('ok', true, 'id', id_);
end $f$;

-- 🏪 내리기 (아직 안 팔렸으면 내 가방으로)
create or replace function public.market_cancel(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); m public.market; have int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into m from public.market where id = p_id and seller = me for update;
  if m.id is null then return public.j(false, 'gone'); end if;
  if m.sold_at is not null or m.back then return public.j(false, 'sold'); end if;
  select coalesce((select b.n from public.bag b where b.uid = me and b.item = m.item), 0) into have;
  if have >= coalesce(public.shop_cap(m.item), 1) then return public.j(false, 'cap'); end if;
  insert into public.bag (uid, item, n) values (me, m.item, 1) on conflict (uid, item) do update set n = public.bag.n + 1, at = now();
  update public.market set back = true where id = p_id;
  return public.j(true);
end $f$;

-- 🏪 사기 (내 물건 · 팔린 것 · 기한 지난 것 · 가방이 꽉 찬 것 · 코인 모자람 · 하루 10번)
create or replace function public.market_buy(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); m public.market; e public.econ_day; w public.wallets; have int; net_ int; sp public.profiles;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into m from public.market where id = p_id for update;
  if m.id is null or m.back or m.ends <= now() then return public.j(false, 'gone'); end if;
  if m.sold_at is not null then return public.j(false, 'sold'); end if;
  if m.seller = me then return public.j(false, 'mine'); end if;
  select * into sp from public.profiles where uid = m.seller;
  if sp.uid is null or not public.rank_visible(sp) then return public.j(false, 'gone'); end if;
  e := public.econ_of(me);
  if e.buys >= public.econ_conf('market_buys') then return public.j(false, 'max'); end if;
  select coalesce((select b.n from public.bag b where b.uid = me and b.item = m.item), 0) into have;
  if have >= coalesce(public.shop_cap(m.item), 1) then return public.j(false, 'cap'); end if;
  w := public.wallet_of(me);
  if w.coins < m.price then return jsonb_build_object('ok', false, 'err', 'coins', 'coins', w.coins); end if;
  update public.wallets set coins = coins - m.price, updated_at = now() where uid = me returning * into w;
  net_ := m.price - ceil(m.price * public.econ_conf('market_fee') / 100.0)::int;
  perform public.coin_add(m.seller, net_);
  insert into public.bag (uid, item, n) values (me, m.item, 1) on conflict (uid, item) do update set n = public.bag.n + 1, at = now();
  update public.market set buyer = me, sold_at = now() where id = p_id;
  update public.econ_day set buys = buys + 1 where uid = me and day = public.kst_day();
  return jsonb_build_object('ok', true, 'coins', w.coins, 'item', m.item, 'n', have + 1);
end $f$;

-- 🎰 오락실 한 판 (결과는 서버가 정해요) → { ok, game, bet, win, coins, result{…}, used, plays }
--   coin: p_pick 'h'(앞) · 't'(뒤) · slot: 세 칸 그림 · wheel: 멈춘 칸
create or replace function public.arcade_play(p_game text, p_bet int, p_pick text default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); a jsonb := public.arcade_set(); g jsonb := public.econ_game(p_game); e public.econ_day; w public.wallets;
  win int := 0; res jsonb; r numeric; k int; t jsonb; icons text[]; i1 text; i2 text; i3 text; ic int; side text; cum int := 0; kind text := 'lose'; pay int := 0;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if not (a ->> 'on')::boolean then return public.j(false, 'off'); end if;
  if g is null then return public.j(false, 'game'); end if;
  if p_bet is null or p_bet < (a ->> 'min')::int or p_bet > (a ->> 'max')::int then return jsonb_build_object('ok', false, 'err', 'bet', 'min', (a ->> 'min')::int, 'max', (a ->> 'max')::int); end if;
  e := public.econ_of(me);
  -- 하루 한도는 0이면 없음 (2026-12-08 기본) · 관리자가 숫자를 넣으면 그만큼
  if (a ->> 'plays')::int > 0 and e.plays >= (a ->> 'plays')::int then return public.j(false, 'plays'); end if;
  if (a ->> 'day')::int > 0 and e.bet + p_bet > (a ->> 'day')::int then return jsonb_build_object('ok', false, 'err', 'day', 'left', greatest(0, (a ->> 'day')::int - e.bet)); end if;
  w := public.wallet_of(me);
  if w.coins < p_bet then return jsonb_build_object('ok', false, 'err', 'coins', 'coins', w.coins); end if;
  r := random();
  if p_game = 'coin' then
    if p_pick is null or p_pick not in ('h', 't') then return public.j(false, 'pick'); end if;
    side := case when r < .5 then 'h' else 't' end;
    if side = p_pick then win := p_bet * (g ->> 'pay')::int / 100; end if;
    res := jsonb_build_object('side', side, 'pick', p_pick);
  elsif p_game = 'slot' then
    icons := array(select jsonb_array_elements_text(g -> 'icons')); ic := array_length(icons, 1);
    k := floor(r * 1000)::int;
    for t in select value from jsonb_array_elements(g -> 'table') loop
      cum := cum + (t ->> 0)::int;
      if k < cum then kind := t ->> 2; pay := (t ->> 1)::int; exit; end if;
    end loop;
    if kind = 'jack' then i1 := icons[1]; i2 := i1; i3 := i1;
    elsif kind = 'three' then i1 := icons[2 + floor(random() * (ic - 1))::int]; i2 := i1; i3 := i1;
    elsif kind = 'two' then   -- 같은 그림 둘 + 다른 그림 하나 (다른 그림 자리는 아무 데나)
      i1 := icons[1 + floor(random() * ic)::int];
      loop side := icons[1 + floor(random() * ic)::int]; exit when side <> i1; end loop;
      k := floor(random() * 3)::int;
      i2 := i1; i3 := i1;
      if k = 0 then i1 := side; elsif k = 1 then i2 := side; else i3 := side; end if;
    else
      i1 := icons[1 + floor(random() * ic)::int];
      loop i2 := icons[1 + floor(random() * ic)::int]; exit when i2 <> i1; end loop;
      loop i3 := icons[1 + floor(random() * ic)::int]; exit when i3 <> i1 and i3 <> i2; end loop;
    end if;
    win := p_bet * pay / 100;
    res := jsonb_build_object('reels', jsonb_build_array(i1, i2, i3), 'kind', kind);
  else
    k := floor(r * jsonb_array_length(g -> 'slots'))::int;
    win := p_bet * ((g -> 'slots') ->> k)::int / 100;
    res := jsonb_build_object('slot', k);
  end if;
  update public.wallets set coins = coins - p_bet + win, total = total + greatest(0, win - p_bet), updated_at = now() where uid = me returning * into w;
  update public.econ_day set bet = bet + p_bet, plays = plays + 1 where uid = me and day = public.kst_day();
  insert into public.arcade_log (uid, game, bet, win) values (me, p_game, p_bet, win);
  return jsonb_build_object('ok', true, 'game', p_game, 'bet', p_bet, 'win', win, 'coins', w.coins, 'result', res, 'used', e.bet + p_bet, 'plays', e.plays + 1);
end $f$;

-- 🎰 관리자: 오락실 켜기·끄기 · 한도 바꾸기 (null = 그대로) → 지금 설정 + 오늘 통계
create or replace function public.admin_arcade(p_on boolean default null, p_min int default null, p_max int default null, p_day int default null, p_plays int default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare st jsonb;
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  update public.app_settings set
    arcade_on = coalesce(p_on, arcade_on),
    arcade_min = coalesce(least(greatest(p_min, 1), 1000), arcade_min),
    arcade_max = coalesce(least(greatest(p_max, 1), 1000), arcade_max),
    arcade_day = coalesce(least(greatest(p_day, 0), 100000), arcade_day),
    arcade_plays = coalesce(least(greatest(p_plays, 0), 1000), arcade_plays),
    updated_at = now() where id = 1;
  update public.app_settings set arcade_max = greatest(arcade_max, arcade_min) where id = 1;
  select jsonb_build_object('plays', count(*), 'bet', coalesce(sum(bet), 0), 'win', coalesce(sum(win), 0), 'people', count(distinct uid)) into st
    from public.arcade_log where at >= (public.kst_day()::timestamp at time zone 'Asia/Seoul');
  return jsonb_build_object('ok', true, 'set', public.arcade_set(), 'today', st);
end $f$;

-- ============================================================================================
-- 5. 권한 — 표·함수마다 누가 쓸 수 있는지 (Supabase 기본값보다 좁게)
-- ============================================================================================
revoke all on table public.econ_day, public.econ_visits, public.room_likes, public.market, public.arcade_log from anon, authenticated;
grant all on table public.econ_day, public.econ_visits, public.room_likes, public.market, public.arcade_log to service_role;
revoke all on sequence public.market_id_seq, public.arcade_log_id_seq from anon, authenticated;

revoke all on function public.econ_conf(text), public.econ_quest_ids(), public.econ_quest(text), public.econ_game(text),
  public.econ_of(uuid), public.quests_of(date), public.quest_count(uuid, text), public.coin_add(uuid, int), public.used_in_house(uuid, text), public.bag_free(uuid, text),
  public.arcade_set(), public.market_sweep(uuid),
  public.econ_status(), public.visit_room(text), public.like_room(text), public.room_likes_of(text), public.collect_rent(), public.pick_coin(int), public.quest_claim(text),
  public.sell_item(text), public.market_browse(text), public.market_mine(), public.market_list(text, int), public.market_cancel(bigint), public.market_buy(bigint),
  public.arcade_play(text, int, text), public.admin_arcade(boolean, int, int, int, int)
  from public, anon, authenticated;
-- 누구나 (로그인 전에도): 숫자 규칙 · 방 좋아요 수 · 장터 구경 · 오락실 설정
grant execute on function public.econ_conf(text), public.econ_quest_ids(), public.econ_quest(text), public.econ_game(text), public.quests_of(date),
  public.room_likes_of(text), public.market_browse(text), public.arcade_set() to anon, authenticated;
-- 로그인한 사람 (안에서 계정인지 다시 봐요)
grant execute on function public.econ_status(), public.visit_room(text), public.like_room(text), public.collect_rent(), public.pick_coin(int), public.quest_claim(text),
  public.sell_item(text), public.market_mine(), public.market_list(text, int), public.market_cancel(bigint), public.market_buy(bigint),
  public.arcade_play(text, int, text), public.admin_arcade(boolean, int, int, int, int) to authenticated;

-- ==================== 005_trade.sql ====================
-- 🤝 랜선아파트 Supabase 설정 5 — 주민끼리 거래 제안 · 🎁 관리사무소 선물 (관리자가 코인 주기)
--
-- 쓰는 법: schema.sql → 002_accounts.sql → 003_coins.sql → 004_economy.sql 다음에 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 거래·선물 기록은 그대로 두고 함수·규칙만 새로 고쳐요.
--   · ⚠️ 앞 파일을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 (순서: schema → 002 → 003 → 004 → 005)
--   · 숫자 규칙(js/econ-rules.js ECON.trade · ECON.gift)을 고쳤으면 먼저 `npm run sql` → 아래 '자동 생성' 부분이 바뀌어요.
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 안전 설계 (주민 중 초·중학생이 많아요)
--   · 거래 제안은 고르기만 해요 (글자 입력·대화 없음) · 닉네임·캐릭터만 보여요
--   · 두 쪽 값(상점 값 + 코인)이 서로 50% 안이어야 해요 → 코인만 주는 '선물'이나 한쪽만 손해 보는 사기를 막아요
--   · 적어도 한쪽에 물건이 있어야 해요 (코인 ↔ 코인 불가) · 꾸민 집에 놓인 물건은 못 내놓아요
--   · 동시에 5개 · 같은 사람에게는 하나씩 · 하루 20번 보내기 · 하루 10번 거래 · 24시간 지나면 없어져요 · 신고로 숨겨진 계정·정지 계정과는 거래 안 돼요
--   · 🎁 선물은 관리자만 보내요 (한 사람 · 모두 · ✅ 주민만) · 받는 사람이 '받기'를 눌러야 들어와요
--   · 표는 브라우저가 직접 못 읽고 못 써요 → 아래 함수(RPC)로만 · 탈퇴하면 같이 지워져요

-- ============================================================================================
-- 0. 먼저 schema.sql · 002 · 003 · 004 가 있어야 해요
-- ============================================================================================
do $f$
begin
  if to_regclass('public.wallets') is null or to_regclass('public.bag') is null or to_regclass('public.econ_day') is null then
    raise exception '먼저 supabase/schema.sql → 002_accounts.sql → 003_coins.sql → 004_economy.sql 을 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

-- ============================================================================================
-- 1. 규칙 (자동 생성 — 손으로 고치지 말고 js/econ-rules.js 를 고친 뒤 npm run sql)
-- ============================================================================================
-- ▼ 자동 생성 (npm run sql): trade
-- 거래·선물 숫자 규칙 (js/econ-rules.js ECON.trade · ECON.gift)
create or replace function public.trade_conf(k text) returns int language sql immutable as $f$
  select ('{"max_items":4,"max_coins":2000,"fair":50,"open":5,"per_day":10,"send_per_day":20,"hours":24,"gift_max":10000,"gift_reason":30}'::jsonb ->> k)::int
$f$;
-- ▲ 자동 생성 끝: trade

-- ============================================================================================
-- 2. 테이블 (이미 있으면 그대로 · 지우지 않아요)
-- ============================================================================================
-- 🤝 거래 제안: give = 보낸 사람이 주는 것 · want = 받고 싶은 것 ({ items: { 열쇠: 개수 }, coins: n })
create table if not exists public.trades (
  id bigint generated always as identity primary key,
  from_uid uuid not null references public.profiles (uid) on delete cascade,
  to_uid uuid not null references public.profiles (uid) on delete cascade,
  give jsonb not null,
  want jsonb not null,
  status text not null default 'open' check (status in ('open', 'done', 'no', 'cancel', 'gone')),
  why text,                               -- gone 이유: time(기한) · short(물건이 없어짐) · coins · cap(가방이 꽉 참)
  at timestamptz not null default now(),
  ends timestamptz not null,
  done_at timestamptz,
  seen boolean not null default false     -- 보낸 사람이 결과를 봤는지
);
create index if not exists trades_to_idx on public.trades (to_uid, status);
create index if not exists trades_from_idx on public.trades (from_uid, at desc);
-- 🎁 관리사무소 선물 (한 사람마다 한 줄 · batch = 한 번에 보낸 묶음)
create sequence if not exists public.coin_gift_batch;
create table if not exists public.coin_gifts (
  id bigint generated always as identity primary key,
  uid uuid not null references public.profiles (uid) on delete cascade,
  amount int not null check (amount between 1 and 100000),
  reason text not null default '' check (char_length(reason) <= 60),
  batch bigint not null,
  by_uid uuid,
  at timestamptz not null default now(),
  claimed_at timestamptz
);
create index if not exists coin_gifts_open_idx on public.coin_gifts (uid) where claimed_at is null;
create index if not exists coin_gifts_batch_idx on public.coin_gifts (batch);

alter table public.trades enable row level security;
alter table public.coin_gifts enable row level security;

-- ============================================================================================
-- 3. 도우미
-- ============================================================================================
-- 숫자 (정수 · 범위 안) 인지
create or replace function public.trade_int(v jsonb, lo numeric, hi numeric) returns boolean language sql immutable as $f$
  select v is not null and jsonb_typeof(v) = 'number' and (v::text)::numeric = trunc((v::text)::numeric) and (v::text)::numeric between lo and hi
$f$;
-- 한쪽 모양 검사 → null (괜찮아요) · 'shape' · 'coins' · 'item' · 'items'
create or replace function public.trade_side_ok(s jsonb) returns text language plpgsql immutable as $f$
declare k text; v jsonb; cnt int := 0;
begin
  if s is null or jsonb_typeof(s) <> 'object' then return 'shape'; end if;
  if exists (select 1 from jsonb_object_keys(s) x where x not in ('items', 'coins')) then return 'shape'; end if;
  if s ? 'coins' and not public.trade_int(s -> 'coins', 0, public.trade_conf('max_coins')) then return 'coins'; end if;
  if s ? 'items' then
    if jsonb_typeof(s -> 'items') <> 'object' then return 'shape'; end if;
    for k, v in select e.key, e.value from jsonb_each(s -> 'items') e loop
      if public.shop_price(k) is null or not public.trade_int(v, 1, 9) then return 'item'; end if;
      cnt := cnt + (v::text)::int;
    end loop;
  end if;
  if cnt > public.trade_conf('max_items') then return 'items'; end if;
  return null;
end $f$;
-- 물건 수 · 값 (상점 값 + 코인) — 모양 검사를 지난 것만
create or replace function public.trade_items(s jsonb) returns int language sql immutable as $f$
  select coalesce((select sum((e.value::text)::int) from jsonb_each(coalesce(s -> 'items', '{}'::jsonb)) e), 0)::int
$f$;
create or replace function public.trade_value(s jsonb) returns int language sql immutable as $f$
  select (coalesce((s ->> 'coins')::int, 0) + coalesce((select sum(public.shop_price(e.key) * (e.value::text)::int) from jsonb_each(coalesce(s -> 'items', '{}'::jsonb)) e), 0))::int
$f$;
-- 깔끔한 모양으로 ({ items, coins } 만)
create or replace function public.trade_clean(s jsonb) returns jsonb language sql immutable as $f$
  select jsonb_build_object('items', coalesce((select jsonb_object_agg(e.key, (e.value::text)::int) from jsonb_each(coalesce(s -> 'items', '{}'::jsonb)) e), '{}'::jsonb),
    'coins', coalesce((s ->> 'coins')::int, 0))
$f$;
-- 거래 규칙 (js/econ-rules.js tradeCheck 와 같아요) → null · 'shape' · 'item' · 'items' · 'coins' · 'noitem' · 'empty' · 'fair'
create or replace function public.trade_check(p_give jsonb, p_want jsonb) returns text language plpgsql immutable as $f$
declare e text; vg int; vw int;
begin
  e := public.trade_side_ok(p_give); if e is not null then return e; end if;
  e := public.trade_side_ok(p_want); if e is not null then return e; end if;
  if public.trade_items(p_give) + public.trade_items(p_want) = 0 then return 'noitem'; end if;
  vg := public.trade_value(p_give); vw := public.trade_value(p_want);
  if vg = 0 or vw = 0 then return 'empty'; end if;
  if least(vg, vw) * 100 < greatest(vg, vw) * public.trade_conf('fair') then return 'fair'; end if;
  return null;
end $f$;
-- 이 사람이 내놓을 수 있는지 (꾸민 집에 놓인 건 빼고) → null · 'short' · 'coins'
create or replace function public.trade_has(p_uid uuid, s jsonb) returns text language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare k text; v jsonb; c int;
begin
  for k, v in select e.key, e.value from jsonb_each(coalesce(s -> 'items', '{}'::jsonb)) e loop
    if public.bag_free(p_uid, k) < (v::text)::int then return 'short'; end if;
  end loop;
  select w.coins into c from public.wallets w where w.uid = p_uid;
  if coalesce(c, 0) < coalesce((s ->> 'coins')::int, 0) then return 'coins'; end if;
  return null;
end $f$;
-- 받은 뒤 가방에 들어가는지 (내놓는 것 빼고 · 받는 것 더해서 아이템마다 최대 수) → null · 'cap'
create or replace function public.trade_fits(p_uid uuid, p_out jsonb, p_in jsonb) returns text language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare k text; v jsonb; have int;
begin
  for k, v in select e.key, e.value from jsonb_each(coalesce(p_in -> 'items', '{}'::jsonb)) e loop
    select coalesce((select b.n from public.bag b where b.uid = p_uid and b.item = k), 0) into have;
    if have - coalesce((p_out -> 'items' ->> k)::int, 0) + (v::text)::int > coalesce(public.shop_cap(k), 1) then return 'cap'; end if;
  end loop;
  return null;
end $f$;
-- 옮기기 (물건 · 코인) — 확인을 다 한 뒤에만
create or replace function public.trade_move(p_from uuid, p_to uuid, s jsonb) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare k text; v jsonb; nn int; c int := coalesce((s ->> 'coins')::int, 0);
begin
  for k, v in select e.key, e.value from jsonb_each(coalesce(s -> 'items', '{}'::jsonb)) e loop
    nn := (v::text)::int;
    update public.bag b set n = b.n - nn where b.uid = p_from and b.item = k;
    delete from public.bag b where b.uid = p_from and b.item = k and b.n <= 0;
    insert into public.bag (uid, item, n) values (p_to, k, nn) on conflict (uid, item) do update set n = public.bag.n + excluded.n, at = now();
  end loop;
  if c > 0 then
    update public.wallets set coins = coins - c, updated_at = now() where uid = p_from;
    update public.wallets set coins = coins + c, updated_at = now() where uid = p_to;
  end if;
end $f$;
-- 오늘(한국) 끝난 거래 수
create or replace function public.trade_done_today(p_uid uuid) returns int language sql stable security definer set search_path = public, pg_temp as $f$
  select count(*)::int from public.trades where status = 'done' and done_at >= (public.kst_day()::timestamp at time zone 'Asia/Seoul') and (from_uid = p_uid or to_uid = p_uid)
$f$;
-- 프로필 → 화면에 보여 줄 것 (닉네임 · 캐릭터 · pid · ✅)
create or replace function public.trade_who(p public.profiles) returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select jsonb_build_object('nick', p.nickname, 'animal', p.animal, 'color', p.color, 'pid', p.pid,
    'v', exists (select 1 from public.owners o where o.uid = p.uid and o.handle is not null))
$f$;

-- ============================================================================================
-- 4. 거래 함수 (브라우저에서 부르는 RPC)
-- ============================================================================================
-- 거래 상대 가방 + 내 가방 (내놓을 수 있는 것만: 꾸민 집에 놓인 건 빼고)
create or replace function public.trade_bag(p_pid text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); tp public.profiles;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into tp from public.profiles where pid = p_pid;
  if tp.uid is null or not public.rank_visible(tp) then return public.j(false, 'who'); end if;
  if tp.uid = me then return public.j(false, 'self'); end if;
  return jsonb_build_object('ok', true, 'who', public.trade_who(tp),
    'theirs', coalesce((select jsonb_object_agg(b.item, public.bag_free(tp.uid, b.item)) from public.bag b where b.uid = tp.uid and public.bag_free(tp.uid, b.item) > 0), '{}'::jsonb),
    'mine', coalesce((select jsonb_object_agg(b.item, public.bag_free(me, b.item)) from public.bag b where b.uid = me and public.bag_free(me, b.item) > 0), '{}'::jsonb),
    'coins', (select w.coins from public.wallets w where w.uid = me));
end $f$;

-- 거래 제안 보내기
create or replace function public.trade_offer(p_pid text, p_give jsonb, p_want jsonb) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); tp public.profiles; e text; id_ bigint;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into tp from public.profiles where pid = p_pid;
  if tp.uid is null or not public.rank_visible(tp) then return public.j(false, 'who'); end if;
  if tp.uid = me then return public.j(false, 'self'); end if;
  e := public.trade_check(p_give, p_want);
  if e is not null then return public.j(false, e); end if;
  perform public.wallet_of(me);
  e := public.trade_has(me, p_give);
  if e is not null then return public.j(false, e); end if;
  if (select count(*) from public.trades where from_uid = me and status = 'open' and ends > now()) >= public.trade_conf('open') then return public.j(false, 'full'); end if;
  if exists (select 1 from public.trades where from_uid = me and to_uid = tp.uid and status = 'open' and ends > now()) then return public.j(false, 'pair'); end if;
  if (select count(*) from public.trades where from_uid = me and at >= (public.kst_day()::timestamp at time zone 'Asia/Seoul')) >= public.trade_conf('send_per_day') then return public.j(false, 'many'); end if;
  insert into public.trades (from_uid, to_uid, give, want, ends)
    values (me, tp.uid, public.trade_clean(p_give), public.trade_clean(p_want), now() + make_interval(hours => public.trade_conf('hours'))) returning id into id_;
  return jsonb_build_object('ok', true, 'id', id_);
end $f$;

-- 거래함: 받은 제안(열린 것) · 보낸 제안(최근 15개 · 새로 끝난 건 new) · 오늘 거래 수
create or replace function public.trade_box() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); inl jsonb; outl jsonb;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  update public.trades set status = 'gone', why = 'time', done_at = now() where status = 'open' and ends <= now() and (from_uid = me or to_uid = me);
  select coalesce(jsonb_agg(public.trade_who(p) || jsonb_build_object('id', t.id, 'give', t.give, 'want', t.want, 'ends', t.ends, 'at', t.at) order by t.at desc), '[]'::jsonb) into inl
    from public.trades t join public.profiles p on p.uid = t.from_uid where t.to_uid = me and t.status = 'open' and public.rank_visible(p);
  select coalesce(jsonb_agg(x.j order by x.at desc), '[]'::jsonb) into outl from (
    select t.at, public.trade_who(p) || jsonb_build_object('id', t.id, 'give', t.give, 'want', t.want, 'ends', t.ends, 'status', t.status, 'why', t.why,
      'done_at', t.done_at, 'new', not t.seen and t.status <> 'open') as j
    from public.trades t join public.profiles p on p.uid = t.to_uid where t.from_uid = me order by t.at desc limit 15) x;
  update public.trades set seen = true where from_uid = me and not seen and status <> 'open';
  return jsonb_build_object('ok', true, 'in', inl, 'out', outl, 'done', public.trade_done_today(me), 'max', public.trade_conf('per_day'),
    'open', (select count(*) from public.trades where from_uid = me and status = 'open'));
end $f$;

-- 받은 제안 수락 (그 순간 두 사람 가방·코인을 다시 확인하고 한 번에 바꿔요)
create or replace function public.trade_accept(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); t public.trades; sp public.profiles; e text; c int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into t from public.trades where id = p_id and to_uid = me for update;
  if t.id is null then return public.j(false, 'gone'); end if;
  if t.status <> 'open' then return public.j(false, 'done'); end if;
  if t.ends <= now() then update public.trades set status = 'gone', why = 'time', done_at = now() where id = t.id; return public.j(false, 'gone'); end if;
  select * into sp from public.profiles where uid = t.from_uid;
  if sp.uid is null or not public.rank_visible(sp) then return public.j(false, 'gone'); end if;
  if public.trade_done_today(me) >= public.trade_conf('per_day') or public.trade_done_today(t.from_uid) >= public.trade_conf('per_day') then return public.j(false, 'max'); end if;
  perform public.wallet_of(least(me, t.from_uid)); perform public.wallet_of(greatest(me, t.from_uid));   -- 지갑 잠그기 (늘 같은 순서)
  e := public.trade_has(t.from_uid, t.give);
  if e is not null then update public.trades set status = 'gone', why = e, done_at = now() where id = t.id; return public.j(false, 'their'); end if;
  e := public.trade_has(me, t.want);
  if e is not null then return public.j(false, e); end if;   -- 내가 모자라요 (제안은 그대로 남아요)
  if public.trade_fits(me, t.want, t.give) is not null then return public.j(false, 'cap'); end if;
  if public.trade_fits(t.from_uid, t.give, t.want) is not null then update public.trades set status = 'gone', why = 'cap', done_at = now() where id = t.id; return public.j(false, 'their'); end if;
  perform public.trade_move(t.from_uid, me, t.give);
  perform public.trade_move(me, t.from_uid, t.want);
  update public.trades set status = 'done', done_at = now() where id = t.id;
  select w.coins into c from public.wallets w where w.uid = me;
  return jsonb_build_object('ok', true, 'coins', c);
end $f$;

-- 받은 제안 거절
create or replace function public.trade_reject(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid();
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  update public.trades set status = 'no', done_at = now() where id = p_id and to_uid = me and status = 'open';
  if not found then return public.j(false, 'gone'); end if;
  return public.j(true);
end $f$;

-- 보낸 제안 취소
create or replace function public.trade_cancel(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid();
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  update public.trades set status = 'cancel', done_at = now(), seen = true where id = p_id and from_uid = me and status = 'open';
  if not found then return public.j(false, 'gone'); end if;
  return public.j(true);
end $f$;

-- ============================================================================================
-- 5. 🎁 선물 · 알림
-- ============================================================================================
-- 알림 (위 띠 🪙 칩 빨간 점 · 선물 카드): 받은 거래 제안 수 · 새로 끝난 보낸 제안 수 · 안 받은 선물
create or replace function public.econ_news() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid();
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  return jsonb_build_object('ok', true,
    'trades_in', (select count(*) from public.trades t join public.profiles p on p.uid = t.from_uid where t.to_uid = me and t.status = 'open' and t.ends > now() and public.rank_visible(p)),
    'trades_new', (select count(*) from public.trades where from_uid = me and not seen and status <> 'open'),
    'gifts', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'amount', g.amount, 'reason', g.reason, 'at', g.at) order by g.at) from public.coin_gifts g where g.uid = me and g.claimed_at is null), '[]'::jsonb));
end $f$;

-- 선물 받기 (p_id 없으면 전부)
create or replace function public.gift_claim(p_id bigint default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); s int; cnt int; c int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  with x as (update public.coin_gifts g set claimed_at = now() where g.uid = me and g.claimed_at is null and (p_id is null or g.id = p_id) returning g.amount)
    select coalesce(sum(amount), 0)::int, count(*)::int into s, cnt from x;
  if cnt = 0 then return public.j(false, 'gone'); end if;
  c := public.coin_add(me, s);
  return jsonb_build_object('ok', true, 'got', s, 'n', cnt, 'coins', c);
end $f$;

-- 관리자: 한 사람에게 코인 주기 (이유는 받는 사람에게 보여요 · 30자)
create or replace function public.admin_give(p_uid uuid, p_amount int, p_reason text default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare b bigint; r text := left(btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]', ' ', 'g')), public.trade_conf('gift_reason'));
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if p_amount is null or p_amount < 1 or p_amount > public.trade_conf('gift_max') then return jsonb_build_object('ok', false, 'err', 'amount', 'max', public.trade_conf('gift_max')); end if;
  if not exists (select 1 from public.profiles where uid = p_uid) then return public.j(false, 'account'); end if;
  b := nextval('public.coin_gift_batch');
  insert into public.coin_gifts (uid, amount, reason, batch, by_uid) values (p_uid, p_amount, r, b, auth.uid());
  return jsonb_build_object('ok', true, 'batch', b, 'n', 1);
end $f$;

-- 관리자: 모두에게 (p_verified = ✅ 주민 계정만) · 신고로 숨겨진·정지된 계정은 빼요
create or replace function public.admin_give_all(p_amount int, p_reason text default null, p_verified boolean default false) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare b bigint; cnt int; r text := left(btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]', ' ', 'g')), public.trade_conf('gift_reason'));
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if p_amount is null or p_amount < 1 or p_amount > public.trade_conf('gift_max') then return jsonb_build_object('ok', false, 'err', 'amount', 'max', public.trade_conf('gift_max')); end if;
  b := nextval('public.coin_gift_batch');
  insert into public.coin_gifts (uid, amount, reason, batch, by_uid)
    select p.uid, p_amount, r, b, auth.uid() from public.profiles p
    where public.rank_visible(p) and (not coalesce(p_verified, false) or exists (select 1 from public.owners o where o.uid = p.uid and o.handle is not null));
  get diagnostics cnt = row_count;
  return jsonb_build_object('ok', true, 'batch', b, 'n', cnt);
end $f$;

-- 관리자: 최근 보낸 선물 (묶음마다) · 최근 거래 (지켜보기용)
create or replace function public.admin_gifts() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  return jsonb_build_object('ok', true,
    'gifts', coalesce((select jsonb_agg(x order by x.at desc) from (
      select g.batch, min(g.amount) as amount, min(g.reason) as reason, count(*) as n, count(g.claimed_at) as claimed, min(g.at) as at,
        case when count(*) = 1 then (select p.nickname from public.profiles p where p.uid = min(g.uid::text)::uuid) end as nick
      from public.coin_gifts g group by g.batch order by min(g.at) desc limit 20) x), '[]'::jsonb),
    'trades', coalesce((select jsonb_agg(x order by x.done_at desc) from (
      select t.id, t.give, t.want, t.done_at, a.nickname as from_nick, b.nickname as to_nick
      from public.trades t join public.profiles a on a.uid = t.from_uid join public.profiles b on b.uid = t.to_uid
      where t.status = 'done' order by t.done_at desc limit 30) x), '[]'::jsonb),
    'today', jsonb_build_object('trades', (select count(*) from public.trades where status = 'done' and done_at >= (public.kst_day()::timestamp at time zone 'Asia/Seoul')),
      'gifts', (select coalesce(sum(amount), 0) from public.coin_gifts where at >= (public.kst_day()::timestamp at time zone 'Asia/Seoul'))));
end $f$;

-- ============================================================================================
-- 6. 권한 — 표·함수마다 누가 쓸 수 있는지 (Supabase 기본값보다 좁게)
-- ============================================================================================
revoke all on table public.trades, public.coin_gifts from anon, authenticated;
grant all on table public.trades, public.coin_gifts to service_role;
revoke all on sequence public.coin_gift_batch from anon, authenticated;

revoke all on function public.trade_conf(text), public.trade_int(jsonb, numeric, numeric), public.trade_side_ok(jsonb), public.trade_items(jsonb), public.trade_value(jsonb),
  public.trade_clean(jsonb), public.trade_check(jsonb, jsonb), public.trade_has(uuid, jsonb), public.trade_fits(uuid, jsonb, jsonb), public.trade_move(uuid, uuid, jsonb),
  public.trade_done_today(uuid), public.trade_who(public.profiles),
  public.trade_bag(text), public.trade_offer(text, jsonb, jsonb), public.trade_box(), public.trade_accept(bigint), public.trade_reject(bigint), public.trade_cancel(bigint),
  public.econ_news(), public.gift_claim(bigint), public.admin_give(uuid, int, text), public.admin_give_all(int, text, boolean), public.admin_gifts()
  from public, anon, authenticated;
-- 누구나: 숫자 규칙 · 로그인한 사람: 모양 검사 (상점 값 shop_price 를 쓰는 003 과 같은 범위)
grant execute on function public.trade_conf(text) to anon, authenticated;
grant execute on function public.trade_int(jsonb, numeric, numeric), public.trade_side_ok(jsonb), public.trade_items(jsonb), public.trade_value(jsonb),
  public.trade_check(jsonb, jsonb) to authenticated;
-- 로그인한 사람 (안에서 계정인지 다시 봐요)
grant execute on function public.trade_bag(text), public.trade_offer(text, jsonb, jsonb), public.trade_box(), public.trade_accept(bigint), public.trade_reject(bigint), public.trade_cancel(bigint),
  public.econ_news(), public.gift_claim(bigint), public.admin_give(uuid, int, text), public.admin_give_all(int, text, boolean), public.admin_gifts() to authenticated;

-- ==================== 006_office.sql ====================
-- 🔑 랜선아파트 Supabase 설정 6 — 관리사무소장실 꾸미기 (관리자만)
--
-- 쓰는 법: schema.sql → 002_accounts.sql → 003_coins.sql → 004_economy.sql → 005_trade.sql 다음에 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 꾸민 관리사무소장실은 그대로 두고 함수만 새로 고쳐요.
--   · ⚠️ 앞 파일을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 (순서: schema → 002 → 003 → 004 → 005 → 006)
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 꾸민 모양은 주민 방과 같은 rooms 표의 'lanseon.apt' 줄에 저장해요 (모양 검사 room_ok 그대로 · 누구나 읽기)
--   · 쓰기·지우기는 관리자(is_admin)만, 아래 함수로만 · 'lanseon.apt' 는 주민 명단에 없어서 주민 인증으로는 못 써요

do $f$
begin
  if to_regclass('public.rooms') is null or to_regprocedure('public.is_admin()') is null or to_regprocedure('public.room_ok(jsonb)') is null then
    raise exception '먼저 supabase/schema.sql → 002 → 003 → 004 → 005 를 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

-- 💾 관리사무소장실 저장 (p_data = 꾸민 방 JSON · null 이면 처음 모양으로)
create or replace function public.office_save(p_data jsonb) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if p_data is null or p_data = 'null'::jsonb then
    delete from public.rooms where handle = 'lanseon.apt';
    return public.j(true);
  end if;
  if not public.room_ok(p_data) or (p_data -> 'v') is distinct from '1'::jsonb then return public.j(false, 'shape'); end if;
  insert into public.rooms (handle, data) values ('lanseon.apt', p_data)
    on conflict (handle) do update set data = excluded.data;
  return public.j(true);
exception when sqlstate 'P0001' then return public.j(false, 'slow');
end $f$;

revoke all on function public.office_save(jsonb) from public, anon, authenticated;
grant execute on function public.office_save(jsonb) to authenticated;

-- ==================== 007_doorlock.sql ====================
-- 🔐 랜선아파트 Supabase 설정 7 — 집 현관 도어락 (비밀번호)
--
-- 쓰는 법: schema.sql → 002 → 003 → 004 → 005 → 006 다음에 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 걸어 둔 비밀번호는 그대로 두고 함수만 새로 고쳐요.
--   · ⚠️ 앞 파일을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 (순서: schema → 002 → 003 → 004 → 005 → 006 → 007)
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 규칙은 js/door-rules.js 와 같아요 (test-db 가 비교):
--   · 비밀번호는 그 집 주인(✅ 인증 계정 = owns)만 걸고 바꾸고 풀어요 · 숫자 4~6자리 · 너무 쉬운 번호 안 돼요
--   · 저장은 섞어서(소금 + sha256) · 표는 브라우저가 못 읽어요 (관리자도 번호는 못 봐요 · 관리자는 풀어 주기만)
--   · 틀리면: 한 사람이 한 집에 10분 동안 5번 · 한 집에 1시간 동안 모두 합쳐 30번까지
--   · 잠긴 집도 창문으로 보는 방 보기는 누구나 (현관문으로 들어가기 · 👀 방 안으로만 잠겨요)

do $f$
begin
  if to_regprocedure('public.owns(text)') is null or to_regprocedure('public.is_admin()') is null or to_regprocedure('public.j(boolean, text)') is null then
    raise exception '먼저 supabase/schema.sql → 002 → 003 → 004 → 005 → 006 을 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

create table if not exists public.door_locks (
  handle text primary key,
  salt text not null,
  hash text not null,
  set_by uuid,
  updated_at timestamptz not null default now()
);
-- 한 사람이 한 집에 틀린 횟수 (10분마다 처음부터)
create table if not exists public.door_tries (
  uid uuid not null,
  handle text not null,
  n int not null default 0,
  since timestamptz not null default now(),
  primary key (uid, handle)
);
-- 한 집에 모두 합쳐 틀린 횟수 (1시간마다 처음부터)
create table if not exists public.door_fails (
  handle text primary key,
  n int not null default 0,
  since timestamptz not null default now()
);
alter table public.door_locks enable row level security;
alter table public.door_tries enable row level security;
alter table public.door_fails enable row level security;
revoke all on table public.door_locks, public.door_tries, public.door_fails from anon, authenticated;
grant all on table public.door_locks, public.door_tries, public.door_fails to service_role;

-- 쓸 수 있는 번호면 null · 아니면 'shape' · 'easy' (js/door-rules.js doorCodeOk 와 같아요)
create or replace function public.door_code_ok(p text) returns text language plpgsql immutable set search_path = public, pg_temp as $f$
declare up boolean := true; dn boolean := true; d int; i int; n int;
begin
  if p is null or p !~ '^[0-9]{4,6}$' then return 'shape'; end if;
  if p ~ '^(.)\1+$' then return 'easy'; end if;
  n := length(p);
  for i in 2..n loop
    d := ascii(substr(p, i, 1)) - ascii(substr(p, i - 1, 1));
    if d <> 1 then up := false; end if;
    if d <> -1 then dn := false; end if;
  end loop;
  if up or dn then return 'easy'; end if;
  if n = 4 and substr(p, 1, 2) = substr(p, 3, 2) then return 'easy'; end if;
  if n = 6 and ((substr(p, 1, 2) = substr(p, 3, 2) and substr(p, 3, 2) = substr(p, 5, 2)) or substr(p, 1, 3) = substr(p, 4, 3)) then return 'easy'; end if;
  return null;
end $f$;

create or replace function public.door_hash(p_code text, p_salt text) returns text language sql immutable set search_path = public, pg_temp as $f$
  select encode(sha256(convert_to('lanseon-door|' || p_salt || '|' || p_code, 'UTF8')), 'hex')
$f$;

-- 이 집 현관 상태 → { ok, locked, mine } (누구나 · 번호는 절대 안 알려 줘요)
create or replace function public.door_state(p_handle text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if p_handle is null or length(p_handle) > 40 then return public.j(false, 'handle'); end if;
  return jsonb_build_object('ok', true, 'locked', exists (select 1 from public.door_locks where handle = p_handle),
    'mine', auth.uid() is not null and public.owns(p_handle));
end $f$;

-- 🔐 비밀번호 걸기·바꾸기 (p_code = null 이면 풀기) — 그 집 주인만
create or replace function public.door_set(p_handle text, p_code text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare err text; s text;
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  if p_handle is null or not public.owns(p_handle) then return public.j(false, 'owner'); end if;
  if p_code is null then
    delete from public.door_locks where handle = p_handle;
    delete from public.door_tries where handle = p_handle;
    delete from public.door_fails where handle = p_handle;
    return jsonb_build_object('ok', true, 'locked', false);
  end if;
  err := public.door_code_ok(p_code);
  if err is not null then return public.j(false, err); end if;
  s := md5(random()::text || clock_timestamp()::text || p_handle);
  insert into public.door_locks (handle, salt, hash, set_by, updated_at) values (p_handle, s, public.door_hash(p_code, s), auth.uid(), now())
    on conflict (handle) do update set salt = excluded.salt, hash = excluded.hash, set_by = excluded.set_by, updated_at = now();
  delete from public.door_tries where handle = p_handle;
  delete from public.door_fails where handle = p_handle;
  return jsonb_build_object('ok', true, 'locked', true);
end $f$;

-- 🚪 문 열기 → { ok, open } · 틀리면 { err: 'wrong', left } · 너무 많이 틀리면 { err: 'wait', sec }
create or replace function public.door_open(p_handle text, p_code text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); L public.door_locks; t public.door_tries; f public.door_fails; w int;
begin
  if me is null then return public.j(false, 'login'); end if;
  if p_handle is null or length(p_handle) > 40 then return public.j(false, 'handle'); end if;
  select * into L from public.door_locks where handle = p_handle;
  if not found then return jsonb_build_object('ok', true, 'open', true, 'locked', false); end if;
  if public.owns(p_handle) then return jsonb_build_object('ok', true, 'open', true, 'mine', true); end if;
  insert into public.door_tries (uid, handle) values (me, p_handle) on conflict (uid, handle) do nothing;
  update public.door_tries set n = 0, since = now() where uid = me and handle = p_handle and since < now() - interval '10 minutes';
  select * into t from public.door_tries where uid = me and handle = p_handle;
  insert into public.door_fails (handle) values (p_handle) on conflict (handle) do nothing;
  update public.door_fails set n = 0, since = now() where handle = p_handle and since < now() - interval '60 minutes';
  select * into f from public.door_fails where handle = p_handle;
  if t.n >= 5 then
    w := greatest(1, ceil(extract(epoch from (t.since + interval '10 minutes' - now())))::int);
    return jsonb_build_object('ok', false, 'err', 'wait', 'sec', w);
  end if;
  if f.n >= 30 then
    w := greatest(1, ceil(extract(epoch from (f.since + interval '60 minutes' - now())))::int);
    return jsonb_build_object('ok', false, 'err', 'wait', 'sec', w);
  end if;
  if p_code is not null and p_code ~ '^[0-9]{4,6}$' and public.door_hash(p_code, L.salt) = L.hash then
    delete from public.door_tries where uid = me and handle = p_handle;
    return jsonb_build_object('ok', true, 'open', true);
  end if;
  update public.door_tries set n = n + 1 where uid = me and handle = p_handle returning * into t;
  update public.door_fails set n = n + 1 where handle = p_handle;
  return jsonb_build_object('ok', false, 'err', 'wrong', 'left', greatest(0, 5 - t.n));
end $f$;

-- 🛠️ 관리자: 잠긴 집 풀어 주기 (주인이 탈퇴했거나 번호를 잊었을 때 · 번호는 관리자도 못 봐요)
create or replace function public.admin_door_clear(p_handle text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  delete from public.door_locks where handle = p_handle;
  delete from public.door_tries where handle = p_handle;
  delete from public.door_fails where handle = p_handle;
  return public.j(true);
end $f$;

revoke all on function public.door_code_ok(text), public.door_hash(text, text), public.door_state(text), public.door_set(text, text), public.door_open(text, text), public.admin_door_clear(text) from public, anon, authenticated;
grant execute on function public.door_code_ok(text), public.door_state(text) to anon, authenticated;
grant execute on function public.door_set(text, text), public.door_open(text, text), public.admin_door_clear(text) to authenticated;
