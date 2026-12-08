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
