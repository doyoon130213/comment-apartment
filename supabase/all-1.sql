-- 랜선아파트 Supabase 1/2 (자동 생성 · npm run sql) — all-1.sql 을 먼저, 그다음 all-2.sql 을 SQL 창에 통째로 붙여넣고 Run
-- 고칠 때는 이 파일이 아니라 아래 원래 파일을 고치고 npm run sql 로 다시 만들어요 · 몇 번을 다시 붙여도 글·방·계정·코인 기록은 그대로예요
-- 이 파일에 든 것: schema.sql → 002_accounts.sql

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
