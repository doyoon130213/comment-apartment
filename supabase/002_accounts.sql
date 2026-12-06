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
