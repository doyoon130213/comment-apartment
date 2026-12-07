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
