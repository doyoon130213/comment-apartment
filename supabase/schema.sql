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
