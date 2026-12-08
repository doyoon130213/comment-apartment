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
