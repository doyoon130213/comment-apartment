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
