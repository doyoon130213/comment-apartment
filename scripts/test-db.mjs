// 🧪 supabase/schema.sql + 002_accounts.sql 을 진짜 PostgreSQL 에 올려서 RLS(행 보안)·함수를 시험해요
//   · 게임 기록 저장(saves · save_sync): 계정만 · 익명 불가 · 남의 기록 못 봄 · 합치기 규칙이 js/save-data.js 와 같은지 · 탈퇴하면 같이 지워져요
//   · 남의 방 수정 불가 · 인증 없이 채팅 불가 · 금지어 (브라우저 검사와 서버 검사가 똑같은지) · 신고 3명 → 숨김·금지 · 관리자 · 인박스 함수
//   · 계정(002): 닉네임 검사(금지어·중복·사칭 · 브라우저 = 서버) · 남의 프로필 수정 불가 · 가짜 이메일 못 읽기 · 하루 3개 · 닉네임 하루 1번
//               익명 기록 옮기기 · 내 위치 숨기기 · 온라인 통행증(흉내·재사용·만료·끄기) · 계정 신고 3명 → 숨김 · 정지 · 탈퇴 · 관리자
//   · Supabase 를 흉내 내요: anon / authenticated / service_role 역할 + auth.uid() (요청 JWT의 sub)
//   · 이 컴퓨터에 PostgreSQL(initdb·pg_ctl·psql)이 없으면 건너뛰어요
// 사용법: node scripts/test-db.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, chmodSync, chownSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkChat, CHAT } from '../js/chat-rules.js';
import { cleanSave, mergeSave, saveKey } from '../js/save-data.js';
import { checkNick, acctLocal, ACCOUNT } from '../js/account-rules.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA = readFileSync(join(root, 'supabase', 'schema.sql'), 'utf8');
const ACC = readFileSync(join(root, 'supabase', '002_accounts.sql'), 'utf8');

// ---------- PostgreSQL 찾기 ----------
const base = '/usr/lib/postgresql';
const ver = existsSync(base) ? readdirSync(base).sort((a, b) => b - a)[0] : null;
const BIN = ver ? join(base, ver, 'bin') : null;
if (!BIN || !existsSync(join(BIN, 'initdb')) || spawnSync('psql', ['--version']).status !== 0) {
  console.log('⏭️  PostgreSQL 이 없어서 DB 시험은 건너뛰어요 (initdb·pg_ctl·psql 필요)');
  process.exit(0);
}
const asRoot = process.getuid && process.getuid() === 0;
const pgUser = asRoot ? 'postgres' : null;   // root 로는 PostgreSQL 을 못 띄워요 → postgres 사용자로
const run = (cmd, args, opt = {}) => {
  const r = pgUser ? spawnSync('runuser', ['-u', pgUser, '--', cmd, ...args], { encoding: 'utf8', ...opt }) : spawnSync(cmd, args, { encoding: 'utf8', ...opt });
  return r;
};
const dir = mkdtempSync(join(tmpdir(), 'lanseon-db-'));
const data = join(dir, 'data'), sock = dir, port = String(54000 + Math.floor(Math.random() * 900));
if (pgUser) { const u = spawnSync('id', ['-u', pgUser], { encoding: 'utf8' }).stdout.trim(), g = spawnSync('id', ['-g', pgUser], { encoding: 'utf8' }).stdout.trim(); chownSync(dir, +u, +g); }
chmodSync(dir, 0o700);
let started = false;
function stop(){
  if (started) run(join(BIN, 'pg_ctl'), ['-D', data, '-m', 'immediate', 'stop']);
  started = false;
  try { rmSync(dir, { recursive: true, force: true }); } catch (e) { /* */ }
}
process.on('exit', stop);
process.on('SIGINT', () => { stop(); process.exit(1); });

let r = run(join(BIN, 'initdb'), ['-D', data, '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--locale=C.UTF-8']);
if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1); }
r = run(join(BIN, 'pg_ctl'), ['-D', data, '-o', `-k ${sock} -p ${port} -c listen_addresses=''`, '-w', '-l', join(dir, 'log'), 'start']);
if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1); }
started = true;

// ---------- psql ----------
// who: 'super' (설정하는 사람) · 'anon' · 'service' · uid(로그인한 기기) · '~'+uid (익명 로그인 표시가 붙은 기기)
function psql(sql, who = 'super', { allowError = false } = {}){
  let pre = '\\set ON_ERROR_STOP ' + (allowError ? 'off' : 'on') + '\n';
  if (who === 'anon') pre += "set role anon; set request.jwt.claims to '{\"role\":\"anon\"}';\n";
  else if (who === 'service') pre += "set role service_role; set request.jwt.claims to '{\"role\":\"service_role\"}';\n";
  else if (who.startsWith('~')) pre += `set role authenticated; set request.jwt.claims to '{"sub":"${who.slice(1)}","role":"authenticated","is_anonymous":true}';\n`;
  else if (who !== 'super') pre += `set role authenticated; set request.jwt.claims to '{"sub":"${who}","role":"authenticated"}';\n`;
  const res = spawnSync('psql', ['-X', '-q', '-At', '-h', sock, '-p', port, '-U', 'postgres', '-d', 'postgres', '-f', '-'], { input: pre + sql, encoding: 'utf8' });
  if (res.status !== 0 && !allowError) throw new Error('psql 실패 (' + who + '):\n' + res.stderr + '\n--- SQL ---\n' + sql.slice(0, 600));
  return { out: res.stdout.trim(), err: res.stderr.trim() };
}
const one = (sql, who) => { const o = psql(sql, who).out.split('\n').filter(Boolean).pop(); try { return JSON.parse(o); } catch (e) { return o; } };
const fails = (sql, who) => psql(sql, who, { allowError: true }).err;

let pass = 0, fail = 0;
function ok(cond, name, extra){
  if (cond) { pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); }
}
const section = s => console.log('\n■ ' + s);

// ---------- Supabase 흉내 + schema.sql (두 번 올려서 다시 붙여넣어도 되는지도 봐요) ----------
psql(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create schema auth; grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text unique, is_anonymous boolean not null default false, updated_at timestamptz);
create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null default 'email', identity_data jsonb, updated_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
grant execute on function auth.jwt() to anon, authenticated, service_role;
-- Supabase 처럼 새 표·함수를 anon·authenticated 에게 기본으로 열어 둬요 (schema.sql 이 좁히는지 보려고)
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`);
section('schema.sql 올리기');
psql(SCHEMA); ok(true, 'schema.sql 한 번 올리기');
psql(SCHEMA); ok(true, '다시 붙여넣어도 오류 없음 (두 번째)');
ok(+one("select count(*) from public.chat_words where src = 'file'") > 300, '금지어가 들어갔어요');

// 시험용 기기들 (익명 로그인 uid)
const U = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b', C: '00000000-0000-4000-8000-00000000000c',
  D: '00000000-0000-4000-8000-00000000000d', E: '00000000-0000-4000-8000-00000000000e', ADM: '00000000-0000-4000-8000-0000000000ad', A2: '00000000-0000-4000-8000-0000000000a2' };
psql('insert into auth.users (id) values ' + Object.values(U).map(u => `('${u}')`).join(',') + ';');
psql(`insert into public.owners (uid, role) values ('${U.ADM}', 'admin');`);
// 낮 시간으로 (쉬는 시간 시험은 따로)
const realConf = psql("select pg_get_functiondef('public.chat_conf(text)'::regprocedure)").out;
const setQuiet = (a, b) => psql(realConf.replace(/"quiet_from"\s*:\s*\d+/, `"quiet_from": ${a}`).replace(/"quiet_to"\s*:\s*\d+/, `"quiet_to": ${b}`));
setQuiet(0, 0);

const ROOM = { v: 1, paper: 'stripe', wall: 'peach', floor: 'wood', floorc: 'brown', rug: 'round', rugc: 'gold', bed: 'plum', curtain: 'coral',
  fairy: true, fairyc: 'mix', lamp: 'warm', win: 'star', winc: 'gold', props: [{ k: 'guitar', x: .5, z: .6, r: 1 }, { k: 'laptop', x: -1.2, z: -1.3, r: 0 }] };
const J = o => "'" + JSON.stringify(o).replace(/'/g, "''") + "'::jsonb";

// 인증: 요청 → 인박스(service_role)가 확인
function verify(uid, handle){
  const v = one(`select public.request_verify('${handle}')::text`, uid);
  const res = one(`select public.inbox_resolve(${v.id}, true, null, 'c-${handle}')::text`, 'service');
  return { v, res };
}

section('내 방 인증 (verify_requests · owners)');
{
  const anonTry = fails("select public.request_verify('alice.1')", 'anon');
  ok(/permission denied/.test(anonTry), '로그인 안 한 사람은 인증 요청 불가', anonTry);
  const v = one("select public.request_verify('@Alice.1')::text", U.A);
  ok(v.ok && /^\d{4}$/.test(v.code) && v.handle === 'alice.1', '코드 4자리 받기 (@·대문자 정리)', v);
  ok(one("select public.request_verify('나쁜 아이디!')::text", U.A).err === 'handle', '아이디 모양 검사');
  const mine = one(`select count(*) from public.verify_requests`, U.A), others = one(`select count(*) from public.verify_requests`, U.B);
  ok(+mine >= 1 && +others === 0, '인증 요청은 자기 것만 보여요', { mine, others });
  ok(/permission denied/.test(fails(`select public.inbox_pending()`, U.A)), '브라우저(authenticated)는 인박스 함수 불가');
  ok(/permission denied/.test(fails(`select public.inbox_resolve(${v.id}, true)`, U.A)), '브라우저는 스스로 인증 완료 불가');
  ok(/permission denied|violates row-level/.test(fails(`insert into public.owners (uid, handle) values ('${U.A}', 'alice.1')`, U.A)), '브라우저는 owners 에 직접 쓰기 불가');
  const pend = one('select public.inbox_pending()::text', 'service');
  ok(Array.isArray(pend) && pend.some(p => p.id === v.id && p.code === v.code), '인박스: 기다리는 요청 읽기', pend);
  // 같은 기기 30분에 3번까지 (이미 1번 + 1번 실패(handle 은 안 셈) → 2번 더)
  const v2 = one("select public.request_verify('alice.1')::text", U.A), v3 = one("select public.request_verify('alice.1')::text", U.A), v4 = one("select public.request_verify('alice.1')::text", U.A);
  ok(v2.ok && v3.ok && v4.err === 'rate' && v4.retry_at, '30분에 3번까지만', [v2.ok, v3.ok, v4]);
  ok(one(`select status from public.verify_requests where id = ${v.id}`, 'super') === 'failed', '새 코드를 받으면 앞 코드는 끝');
  const done = one(`select public.inbox_resolve(${v3.id}, true, null, 'c1')::text`, 'service');
  ok(done.ok && one(`select handle from public.owners where uid = '${U.A}'`, 'super') === 'alice.1', '인박스 확인 → owners 에 uid ↔ 아이디', done);
  ok(one(`select public.inbox_resolve(${v3.id}, true)::text`, 'service').err === 'not_pending', '끝난 요청은 다시 못 바꿔요');
  ok(one("select public.my_status()::text", U.A).handle === 'alice.1', '내 상태: 인증 아이디');
  ok(one("select public.request_verify('alice.1')::text", U.A).already === true, '이미 인증한 아이디');
  // 실패·만료
  const vb = one("select public.request_verify('bob_2')::text", U.B);
  one(`select public.inbox_resolve(${vb.id}, false, '댓글 쓴 사람이 달라요')::text`, 'service');
  ok(one(`select status || '|' || reason from public.verify_requests where id = ${vb.id}`, U.B) === 'failed|댓글 쓴 사람이 달라요', '실패 + 이유 (본인 화면에서 보여요)');
  const vx = one("select public.request_verify('dan')::text", U.D);
  psql(`update public.verify_requests set created_at = now() - interval '50 minutes', expires_at = now() - interval '20 minutes' where id = ${vx.id}`);
  one('select public.inbox_pending()::text', 'service');
  ok(one(`select status from public.verify_requests where id = ${vx.id}`, 'super') === 'expired', '만료 15분 지나면 자동 만료');
  // 나머지 주민 인증 (시험용)
  verify(U.B, 'bob_2'); verify(U.C, 'carol'); verify(U.D, 'dan'); verify(U.A2, 'alice.1');
  ok(JSON.stringify(one("select json_agg(h)::text from public.verified_handles() h", 'anon')) === JSON.stringify(['alice.1', 'bob_2', 'carol', 'dan']), '인증 목록(✅)은 누구나 · 아이디만', one("select json_agg(h)::text from public.verified_handles() h", 'anon'));
  ok(/permission denied/.test(fails('select * from public.owners', 'anon')), 'owners 는 로그인 안 하면 못 봐요');
  ok(+one('select count(*) from public.owners', U.B) === 1, 'owners 는 자기 기기 줄만', one('select count(*) from public.owners', U.B));
}

section('꾸민 방 (rooms) — 남의 방 수정 불가');
{
  ok(one(`select public.save_room('bob_2', ${J(ROOM)})::text`, U.E).err === 'owner', '인증 안 한 기기 → 저장 불가');
  ok(/row-level security|permission denied/.test(fails(`insert into public.rooms (handle, data) values ('alice.1', ${J(ROOM)})`, U.E)), '인증 안 한 기기 → 직접 넣기도 RLS 로 막혀요');
  ok(one(`select public.save_room('alice.1', ${J(ROOM)})::text`, U.A).ok === true, '주인 → 저장');
  ok(one(`select (data->>'wall') from public.rooms where handle = 'alice.1'`, 'anon') === 'peach', '꾸민 방은 누구나 봐요');
  ok(one(`select public.save_room('alice.1', ${J({ ...ROOM, wall: 'gold' })})::text`, U.B).err === 'owner', '다른 주민(B) → alice 방 저장 불가');
  psql(`update public.rooms set data = ${J({ ...ROOM, wall: 'gold' })} where handle = 'alice.1'`, U.B);
  ok(one(`select data->>'wall' from public.rooms where handle = 'alice.1'`, 'super') === 'peach', '다른 주민 → 직접 update 해도 안 바뀌어요 (RLS)');
  ok(/row-level security/.test(fails(`insert into public.rooms (handle, data) values ('alice.1', ${J(ROOM)}) on conflict (handle) do update set data = excluded.data`, U.B)), '다른 주민 → upsert 막힘');
  psql(`delete from public.rooms where handle = 'alice.1'`, U.B);
  ok(+one(`select count(*) from public.rooms where handle = 'alice.1'`, 'super') === 1, '다른 주민 → 지우기 안 돼요');
  ok(/permission denied/.test(fails(`insert into public.rooms (handle, data) values ('zzz', ${J(ROOM)})`, 'anon')), '로그인 안 하면 쓰기 불가');
  psql(`set session_replication_role = replica; update public.rooms set updated_at = now() - interval '1 minute';`);   // 2초 제한 풀기 (트리거 없이)
  // 모양 검사
  const bad = [
    ['열쇠 더 있음', { ...ROOM, logo: 'x' }], ['팔레트 밖 색', { ...ROOM, wall: '#ff0000' }], ['없는 소품', { ...ROOM, props: [{ k: 'gun', x: 0, z: 0, r: 0 }] }],
    ['소품 9개', { ...ROOM, props: Array(9).fill({ k: 'cat', x: 0, z: 0, r: 0 }) }], ['방 밖 자리', { ...ROOM, props: [{ k: 'cat', x: 5, z: 0, r: 0 }] }],
    ['회전 소수', { ...ROOM, props: [{ k: 'cat', x: 0, z: 0, r: 1.5 }] }], ['글자 넣기', { ...ROOM, props: [{ k: 'cat', x: 0, z: 0, r: 0, text: '안녕' }] }],
    ['v 다름', { ...ROOM, v: 2 }], ['fairy 문자', { ...ROOM, fairy: 'yes' }], ['빠진 열쇠', (() => { const o = { ...ROOM }; delete o.lamp; return o; })()]
  ];
  bad.forEach(([name, o]) => ok(one(`select public.save_room('alice.1', ${J(o)})::text`, U.A).err === 'shape', '모양 검사: ' + name));
  ok(/rooms_data_ok/.test(fails(`update public.rooms set data = ${J({ ...ROOM, wall: 'red' })} where handle = 'alice.1'`, U.A)), '주인이 직접 update 해도 모양 검사(CHECK)');
  ok(one(`select public.save_room('alice.1', ${J({ ...ROOM, wall: 'mold' })})::text`, U.A2).ok === true, '같은 아이디를 인증한 다른 기기(A2)도 저장');
  ok(one(`select public.save_room('alice.1', ${J(ROOM)})::text`, U.A).err === 'slow', '2초 안에 또 저장 → 잠깐만');
  ok(one(`select public.reset_room('alice.1')::text`, U.B).err === 'owner', '다른 주민 → 처음으로(지우기) 불가');
  ok(one(`select public.reset_room('alice.1')::text`, U.A).ok === true && +one(`select count(*) from public.rooms`, 'super') === 0, '주인 → 처음으로');
}

section('동네 수다 — 인증 없이 채팅 불가');
{
  ok(/permission denied/.test(fails("select public.send_chat('안녕')", 'anon')), '로그인 안 하면 보내기 불가');
  ok(one("select public.send_chat('안녕')::text", U.E).err === 'verify', '인증 안 한 기기 → 보내기 불가');
  ok(/permission denied/.test(fails("insert into public.chat_messages (handle, body) values ('alice.1', '가짜')", U.A)), '직접 넣기 불가 (함수로만)');
  ok(/permission denied/.test(fails("update public.chat_messages set body = 'x'", U.A)), '고치기 불가');
  ok(one("select public.send_chat('안녕')::text", U.A).err === 'rules', '규칙 카드 확인 전엔 불가');
  ok(one("select public.accept_chat_rules()::text", U.E).err === 'verify', '인증 안 한 기기는 규칙 확인도 저장 안 돼요');
  ['A', 'B', 'C', 'D'].forEach(k => one('select public.accept_chat_rules()::text', U[k]));
  const s1 = one("select public.send_chat('  안녕하세요\n반가워요 🏠 ')::text", U.A);
  ok(s1.ok && s1.handle === 'alice.1' && s1.body === '안녕하세요 반가워요 🏠', '인증 주민 → 보내기 (한 줄로 정리)', s1);
  ok(one("select public.send_chat('또 왔어요')::text", U.A).err === 'slow', '10초에 1번');
  ok(one("select public.send_chat('" + '가'.repeat(81) + "')::text", U.B).err === 'blocked', '80자 넘으면 불가');
  const bl = one("select public.send_chat('카톡 아이디 알려줘')::text", U.B);
  ok(bl.err === 'blocked' && bl.kind === 'contact', '금지어 → 막힘 (contact)', bl);
  ok(one("select public.send_chat('공일공 일이삼사 오육칠팔')::text", U.B).kind === 'number', '한글로 쓴 전화번호도 막힘');
  ok(+one("select count(*) from public.chat_messages", 'anon') === 1, '누구나 읽기 (막힌 글은 안 들어가요)');
  // 하루 100번
  psql(`insert into public.chat_messages (handle, body, created_at) select 'carol', '글' || g, now() - interval '1 minute' from generate_series(1, ${CHAT.perDay}) g`);
  ok(one("select public.send_chat('또')::text", U.C).err === 'daily', '하루 ' + CHAT.perDay + '번까지');
  psql("delete from public.chat_messages where handle = 'carol'");
  // 쉬는 시간 (지금 시각이 들어가게 바꿔서)
  setQuiet(0, 24);
  ok(one("select public.send_chat('밤이야')::text", U.B).err === 'night', '밤 12시~아침 7시(한국)엔 쉬기');
  setQuiet(0, 0);
  // 잠금
  ok(one('select public.admin_lock(true)::text', U.B).err === 'admin', '주민은 잠금 스위치 불가');
  ok(one('select public.admin_lock(true)::text', U.ADM).ok, '관리자 → 채팅 전체 잠금');
  ok(one("select public.send_chat('잠겼나')::text", U.B).err === 'locked' && one('select public.my_status()::text', 'anon').locked === true, '잠그면 아무도 못 써요');
  one('select public.admin_lock(false)::text', U.ADM);
  // 24시간 지나면 안 보여요
  psql("insert into public.chat_messages (handle, body, created_at) values ('dan', '어제 글', now() - interval '25 hours')");
  ok(!psql('select body from public.chat_messages', 'anon').out.includes('어제 글'), '24시간 지난 메시지는 안 보여요');
  const s2 = one("select public.send_chat('밥 먹었어요?')::text", U.B);
  ok(s2.ok && !psql('select body from public.chat_messages', 'super').out.includes('어제 글'), '보낼 때 오래된 메시지는 지워져요');
}

section('신고 → 숨김 → 금지');
{
  psql("update public.chat_messages set created_at = now() - interval '1 minute'");
  const m = one("select id from public.chat_messages where handle = 'alice.1'", 'super');
  ok(one(`select public.report_chat(${m})::text`, U.A).err === 'self', '자기 글은 신고 못 해요');
  ok(/permission denied/.test(fails(`select public.report_chat(${m})`, 'anon')), '로그인 안 하면 신고 불가');
  const e1 = one(`select public.report_chat(${m})::text`, U.E);
  ok(e1.ok && e1.hidden === false, '인증 안 한 기기도 신고는 돼요 (관리자에게 가요)');
  ok(one(`select public.report_chat(${m})::text`, U.E).dup === true, '같은 사람이 두 번 신고 = 한 번');
  one(`select public.report_chat(${m})::text`, U.B);
  const r2 = one(`select public.report_chat(${m})::text`, U.C);
  ok(r2.ok && r2.hidden === false, '인증 주민 2명 → 아직 그대로');
  const r3 = one(`select public.report_chat(${m})::text`, U.D);
  ok(r3.hidden === true, '서로 다른 인증 주민 3명 → 바로 숨김', r3);
  ok(!psql('select id from public.chat_messages', 'anon').out.split('\n').includes(String(m)), '숨긴 메시지는 안 보여요');
  ok(psql('select id from public.chat_hidden', 'anon').out.split('\n').includes(String(m)), '숨김 알림 (실시간으로 화면에서 지워요)');
  const st = one('select public.my_status()::text', U.A);
  ok(st.banned && !st.forever && new Date(st.until) - Date.now() > 23 * 3600e3, '그 사람은 24시간 채팅 금지', st);
  ok(one("select public.send_chat('왜요')::text", U.A).err === 'banned', '금지 중엔 못 써요');
  one('select public.accept_chat_rules()::text', U.A2);
  ok(one("select public.send_chat('왜요')::text", U.A2).err === 'banned', '같은 아이디를 인증한 다른 기기도 막혀요');
  // 3번 쌓이면 영구
  psql("update public.chat_bans set strikes = 2, until = now() - interval '1 minute' where handle = 'alice.1'");
  psql("set role postgres; insert into public.chat_messages (handle, body, created_at) values ('alice.1', '또 나쁜 말', now() - interval '1 minute')");
  const m2 = one("select id from public.chat_messages where body = '또 나쁜 말'", 'super');
  [U.B, U.C, U.D].forEach(u => one(`select public.report_chat(${m2})::text`, u));
  const st2 = one('select public.my_status()::text', U.A);
  ok(st2.banned && st2.forever && st2.until === null, '신고로 3번 숨김 → 영구 금지', st2);
  ok(/permission denied/.test(fails('select * from public.chat_reports', 'anon')) && +one('select count(*) from public.chat_reports', U.B) === 0, '신고 목록은 관리자만');
  ok(+one('select count(*) from public.chat_reports', U.ADM) >= 5, '관리자는 신고 목록을 봐요');
}

section('관리자 (?admin)');
{
  ok(one('select public.admin_overview()::text', U.B).err === 'admin', '주민은 관리자 화면 불가');
  const ov = one('select public.admin_overview()::text', U.ADM);
  ok(ov.ok && ov.messages.some(x => x.hidden) && ov.reports.length >= 5 && ov.bans.some(b => b.handle === 'alice.1' && b.forever), '관리자: 메시지(숨긴 것 포함)·신고·금지 목록', { n: ov.messages && ov.messages.length });
  ok(one("select public.admin_unban('alice.1')::text", U.ADM).ok && one('select public.my_status()::text', U.A).banned === false, '금지 풀기');
  ok(one("select public.admin_ban('@bob_2', 2, '시험')::text", U.ADM).ok && one('select public.my_status()::text', U.B).banned, '사람 금지 (2시간)');
  one("select public.admin_unban('bob_2')::text", U.ADM);
  const mm = one("select id from public.chat_messages where handle = 'bob_2' order by id desc limit 1", 'super');
  ok(one(`select public.admin_hide(${mm}, true)::text`, U.ADM).ok && !psql('select id from public.chat_messages', 'anon').out.split('\n').includes(String(mm)), '관리자 → 메시지 숨기기');
  ok(one(`select public.admin_delete(${mm})::text`, U.ADM).ok && +one(`select count(*) from public.chat_messages where id = ${mm}`, 'super') === 0, '관리자 → 메시지 지우기');
  ok(one("select public.chat_check('바보 똥개야')", 'super') === '' || one("select coalesce(public.chat_check('바보 똥개야'), 'ok')", 'super') === 'ok', '추가 전엔 통과');
  const aw = one("select public.admin_add_word('바보똥개', 'bad')::text", U.ADM);
  ok(aw.ok && one("select public.chat_check('바보 똥.개야')", 'super') === 'bad', '관리자 금지어 추가 → 바로 막혀요 (띄어쓰기·점 끼워도)', aw);
  ok(one("select public.admin_add_word('x', 'bad')::text", U.B).err === 'admin', '주민은 금지어 추가 불가');
  ok(/permission denied/.test(fails('select public.chat_check(\'a\')', U.B)), '검사 함수는 서버 안에서만');
  const re = psql(SCHEMA);
  ok(re && one("select count(*) from public.chat_words where src = 'admin'", 'super') === 1, 'schema.sql 다시 붙여넣어도 관리자 금지어는 그대로');
}

section('인박스: 신고 묶음 (하루 한 번)');
{
  const d0 = one('select public.inbox_reports()::text', 'service');
  ok(!d0.skip && d0.items.length >= 2 && d0.items.every(x => x.target_handle && x.body_snip), '새 신고 묶음 보기 (아이디 + 앞부분)', d0);
  ok(one('select public.inbox_reports()::text', 'service').items.length === d0.items.length, '보기만 하면 표시 안 해요 (Issue 실패해도 다음에 다시)');
  const first = d0.items[0].message_id;
  const d1 = one(`select public.inbox_reports(true, array[${first}]::bigint[])::text`, 'service');
  ok(!d1.skip && d1.items.length === 1, 'Issue 연 뒤 알린 것만 표시', d1);
  ok(one('select public.inbox_reports()::text', 'service').skip === true, '같은 날 두 번째는 skip');
  ok(+one('select count(*) from public.chat_reports where notified_at is null', 'super') > 0, '알리지 않은 신고는 남아서 다음 날 묶음으로');
  ok(/permission denied/.test(fails('select public.inbox_reports()', U.ADM)), '브라우저(관리자 포함)는 인박스 함수 불가');
  ok(/permission denied/.test(fails('select * from public.inbox_state', U.ADM)), 'inbox_state 는 service_role 만');
}

section('☁️ 게임 기록 저장 (saves · save_sync)');
{
  const K = { L: '00000000-0000-4000-8000-0000000000c1', M: '00000000-0000-4000-8000-0000000000c2', Q: '00000000-0000-4000-8000-0000000000c3' };
  psql('insert into auth.users (id) values ' + Object.values(K).map(u => `('${u}')`).join(',') + ';');
  const sync = (d, who) => one(`select public.save_sync(${d === null ? 'null' : J(d)})::text`, who);
  const t1 = 1765000000000, t2 = 1765100000000;
  ok(/permission denied/.test(fails(`select public.save_sync('{}'::jsonb)`, 'anon')), '로그인 안 하면 기록 저장 불가');
  ok(sync({ best: { parcel: 50 } }, '~' + K.Q).err === 'login', '익명 로그인(기기마다)은 서버에 저장 안 해요');
  ok(+one('select count(*) from public.saves', 'super') === 0, '익명 시도는 아무것도 안 남겨요');
  const a = sync({ best: { parcel: 72, recycle: 40 }, clear: { parcel: t2 }, snack: { d: '2026-12-6', i: 3 } }, K.L);
  ok(a.ok && a.data.best.parcel === 72 && a.data.clear.parcel === t2 && a.data.snack.i === 3, '계정: 첫 저장', a);
  psql(`update public.saves set updated_at = now() - interval '5 seconds' where uid = '${K.L}'`);
  const b = sync({ best: { parcel: 60, cats: 7 }, clear: { parcel: t1, recycle: t2 }, snack: { d: '2026-12-6', i: 9 } }, K.L);
  ok(b.ok && b.data.best.parcel === 72 && b.data.best.cats === 7 && b.data.best.recycle === 40, '다른 폰 기록 합치기: 최고 점수는 큰 쪽', b);
  ok(b.data.clear.parcel === t1 && b.data.clear.recycle === t2, '클리어는 먼저 깬 때 + 새로 깬 단계', b.data.clear);
  ok(b.data.snack.i === 3, '같은 날 간식은 서버 쪽 그대로 (다른 폰에서 또 뽑기 불가)', b.data.snack);
  const c = sync({ best: { parcel: 999 } }, K.L);
  ok(c.err === 'slow', '1초에 한 번까지', c);
  const same = sync({ best: { parcel: 10 } }, K.L);
  ok(same.ok && same.same && same.data.best.parcel === 72, '바뀐 게 없으면 쓰지 않고 돌려만 줘요 (빨리 불러도 됨)', same);
  const fetchOnly = sync(null, K.L);
  ok(fetchOnly.ok && fetchOnly.data.best.cats === 7, '빈 기록으로 부르면 서버 기록 받기 (계정 바꿀 때)', fetchOnly);
  psql(`update public.saves set updated_at = now() - interval '5 seconds' where uid = '${K.L}'`);
  const junk = sync({ best: { parcel: 1e9, recycle: -5, hack: 99, cats: 'x' }, clear: { cats: 9e15 }, snack: { d: '2026-13-40', i: 3 }, extra: 'a'.repeat(100), handle: 'x' }, K.L);
  ok(junk.ok && junk.data.best.parcel === 100000 && junk.data.best.recycle === 40 && !('hack' in junk.data.best) && !('extra' in junk.data) && !('handle' in junk.data) && !junk.data.clear.cats && junk.data.snack.d === '2026-12-6',
    '이상한 값은 버리거나 범위 안으로', junk.data);
  ok(sync({ best: { parcel: 1 }, pad: 'a'.repeat(5000) }, K.L).err === 'big', '4KB 넘으면 거절');
  const m = sync({ best: { recycle: 120 } }, K.M);
  ok(m.ok && m.data.best.recycle === 120 && !m.data.best.parcel, '계정마다 따로 (다른 사람 기록과 안 섞여요)', m);
  ok(/permission denied/.test(fails('select * from public.saves', K.L)) && /permission denied/.test(fails('select * from public.saves', 'anon')), '브라우저는 saves 표를 직접 못 읽어요');
  ok(/permission denied/.test(fails(`insert into public.saves (uid, data) values ('${K.L}', '{}')`, K.L)), '브라우저는 saves 표에 직접 못 써요');
  ok(/permission denied/.test(fails(`select public.save_merge('{}', '{}')`, K.L)), '정리·합치기 함수는 서버 안에서만');
  psql(SCHEMA);
  ok(String(one(`select data -> 'best' ->> 'recycle' from public.saves where uid = '${K.M}'`, 'super')) === '120', 'schema.sql 다시 붙여넣어도 기록은 그대로');
  psql(`delete from auth.users where id = '${K.M}'`);
  ok(+one(`select count(*) from public.saves where uid = '${K.M}'`, 'super') === 0, '계정을 지우면 기록도 같이 지워져요');
  // 브라우저(js/save-data.js)와 서버의 합치기 규칙이 같은지
  const cases = [
    [{}, {}], [{ best: { parcel: 5 } }, {}], [{}, { snack: { d: '2026-1-9', i: 2 } }],
    [{ best: { parcel: 84.9, cats: 3 }, clear: { parcel: t2 } }, { best: { parcel: 90, recycle: 0.5 }, clear: { parcel: t1, cats: t2 } }],
    [{ snack: { d: '2026-12-9', i: 1 } }, { snack: { d: '2026-12-10', i: 5 } }], [{ snack: { d: '2026-12-10', i: 1 } }, { snack: { d: '2026-12-9', i: 5 } }],
    [{ snack: { d: '2026-12-09', i: 1 } }, { snack: { d: '2026-12-9', i: 5 } }], [{ snack: { d: '2026-2-1', i: 100 } }, { snack: { d: 'x', i: 1 } }],
    [{ best: [1, 2], clear: 'x', snack: 5 }, null], [{ best: { parcel: 200000, recycle: -1 }, clear: { recycle: 0, cats: 4102444800001 } }, { v: 9, best: { cats: 1e300 } }],
    [{ snack: { d: '2026-3-3', i: 2.0 } }, { snack: { d: '2026-3-4', i: 2.5 } }], [{ best: { parcel: '50' } }, { clear: { parcel: '1' } }]
  ];
  let parity = 0;
  cases.forEach(([x, y], i) => {
    const sqlM = one(`select public.save_merge(${x === null ? 'null' : J(x)}, ${y === null ? 'null' : J(y)})::text`, 'super');
    const sqlC = one(`select public.save_clean(${x === null ? 'null' : J(x)})::text`, 'super');
    const same2 = saveKey(sqlM) === saveKey(mergeSave(x, y)) && saveKey(sqlC) === saveKey(cleanSave(x)) && saveKey(cleanSave(sqlM)) === saveKey(sqlM);
    if (same2) parity++; else ok(false, '다름 #' + i, { sql: sqlM, js: mergeSave(x, y), sqlC, jsC: cleanSave(x) });
  });
  ok(parity === cases.length, `합치기 ${cases.length}가지 모두 같은 결과 (브라우저 = 서버)`);
}

section('금지어: 브라우저 검사(js/chat-rules.js) = 서버 검사(chat_check)');
{
  const S = ['안녕하세요 반가워요', '010-1234-5678', '공일공 일이삼사 오육칠팔', '카톡 아이디 알려줘', 'ㅋㅌ 해', 'ㅅ ㅂ', 'ㅋㅋㅋㅅㅂ', '시ㅣ발', '시.발', '씨1발', 'ㅅ발',
    'naver.com 들어와', 'www.abc', '@friend 와', '＠친구', '우리 만나자', '너 어디 살아?', '몇 살이야', '무슨 학교 다녀', '사진 보내줘', '새끼 고양이 귀여워', '이거 보지 마',
    '화면이 꺼져요', '시바견 최고', '텔레비전 봤어', '온라인으로 수업', '오카리나 불어', '개ㄱㅇㅇ', 'ㅎㅇ ㄱㅅ', 'dm 줘', 'admin 님', '나 13살', '서울중학교 다녀', '죽고 싶어',
    'ㅗ', 'fuck you', 'f u c k', 'ＦＵＣＫ', '①②③④⑤⑥⑦', 'ㅋㅋ 내 방 예쁘지', '3층 이웃 반가워요 🏠', '2026년 12월 16일', '숫자 1 2 3 4 5 6 7 8 9', '디 스 코 드 하자',
    '인스타 맞팔해요', '오픈 채팅 들어와', 'ㄷㅋ 있어?', '얼공 해줘', '개 새 끼', '병-신', '존.나 웃겨', '고양이 키우고 싶다', '편의점 라면 맛있다', 'line 아이디', 'kakao',
    '내일 학교 가기 싫다', '우리 동네 비 와', '카ㅌ 해', 'ㅋ톡 줘', '전화번호 뭐야', '사는 곳 어디', '집 주소 알려줘', '나이가 어떻게 돼', '셀카 올려', '섹스', 'sex', 'porn',
    '귤 까먹는 중', '시발점', '여기가 시발역', '카ㅌ 해', '만ㄴㅈ', '몇 반이야', 'airline', '포르노', '자 해', '안녕​하세요', '가'.repeat(80), '가'.repeat(81), '', '   '];
  const sqlList = S.map((s, i) => `select ${i}, coalesce(public.chat_check($q$${s}$q$), 'ok');`).join('\n');
  const rows = psql(sqlList, 'super').out.split('\n').filter(Boolean).map(l => l.split('|'));
  let same = 0;
  rows.forEach(([i, k]) => {
    const js = checkChat(S[+i]), jk = js.ok ? 'ok' : js.kind;
    if (jk === k) same++; else ok(false, '다름: ' + JSON.stringify(S[+i]), { js: jk, sql: k });
  });
  ok(same === S.length, `${S.length}개 문장 모두 같은 결과 (브라우저 = 서버)`);
}

/* =====================================================================================================
   2부: 002_accounts.sql — 간단 계정 · 온라인 표시 (1부의 기기·글·인증 기록 위에 올려요)
   ===================================================================================================== */
const lit = s => "'" + String(s).replace(/'/g, "''") + "'";
const DOM = '@' + ACCOUNT.emailDomain;
const DEV = n => 'dev' + String(n).padStart(17, '0');            // 브라우저의 기기 표 (무작위 글자 · 시험용)
const K = { A: 'k01', B: 'k02', C: 'k03', D: 'k04', E: 'k05', F: 'k06', G: 'k07', H: 'k08', X: 'k09', Y: 'k10' };
Object.keys(K).forEach(k => { K[k] = '00000000-0000-4000-9000-000000000' + K[k].slice(1).padStart(3, '0'); });
// 가입 = Supabase Auth 가 가짜 주소로 사용자 만들기(흉내) → 그 사용자로 signup_finish
function signup(uid, nick, { dev = DEV(1), ticket = null, animal = 'cat', color = 'orange', email } = {}){
  const em = email || acctLocal(nick) + DOM;
  psql(`insert into auth.users (id, email) values ('${uid}', ${lit(em)}) on conflict (id) do update set email = excluded.email;
        insert into auth.identities (user_id, provider, identity_data) values ('${uid}', 'email', jsonb_build_object('email', ${lit(em)}));`);
  return one(`select public.signup_finish(${lit(nick)}, ${lit(dev)}, ${lit(animal)}, ${lit(color)}, ${ticket ? lit(ticket) : 'null'})::text`, uid);
}
const status = who => one('select public.my_status()::text', who);
const ppass = (who, key) => one(`select public.presence_pass(${lit(key)})::text`, who);
const check = (items, who = 'anon') => one(`select public.presence_check(${J(items)})::text`, who);

section('002_accounts.sql 올리기');
{
  psql(ACC); ok(true, '002_accounts.sql 올리기');
  psql(ACC); ok(true, '다시 붙여넣어도 오류 없음 (두 번째)');
  ok(status('anon').v === 2 && status('anon').presence === true && status('anon').verified_only === true, '내 상태 v2 (온라인 표시 켜짐 · 수다는 ✅ 주민만)', status('anon'));
  ok(psql("select tablename from pg_publication_tables where pubname = 'supabase_realtime'").out.includes('app_settings'), '실시간: 스위치(app_settings)');
  ok(/permission denied/.test(fails('select * from public.app_secret', U.A)) && /permission denied/.test(fails('select * from public.app_secret', 'anon')), '서버 비밀값(app_secret)은 아무도 못 읽어요');
  ok(/permission denied/.test(fails('select * from public.signup_log', U.A)) && /permission denied/.test(fails('select * from public.move_tickets', U.A)), '가입 기록·옮기기 표도 못 읽어요');
  ok(/permission denied/.test(fails('update public.app_settings set presence_on = false', U.ADM)), '스위치는 직접 못 바꿔요 (관리자 함수로만)');
}

section('닉네임 검사 — 브라우저(js/account-rules.js) = 서버(nick_check)');
{
  const NICKS = ['하늘고양이', 'SkyCat', 'sky_cat_7', '고양이99', '민지2010', '민지10', '3살', '13살', '중2', '서울중학생', '관리자', '관리사무소장', '운영자님', '경비원아저씨',
    '랜선', 'lanseon', 'LANSEON_fan', 'admin', 'Admin_kim', '고양이admin', 'badminton', 'gm_jin', 'magma', 'gmail', 'mod', 'model', 'dev', 'devil', 'help_me', 'helper',
    '카톡친구', '카카오', 'kakao_kim', 'line', 'blueline', 'online', 'dm_me', 'ig_love', 'pig', 'yt', 'insta', 'instant', 'snap', 'snapback', 'fb', 'fbi', '디코', '디코딩',
    '시발점', '시발역', '시발', 'ㅅㅂ', '씨발놈', 'fuck', 'sex_cat', '병신', '바보', '똥강아지', 'a', '가', '가나', '가'.repeat(12), '가'.repeat(13), 'abc def', 'abc-def', '___',
    '_a_', '고양이_', 'こんにちは', '😀고양이', 'Ｋａｋａｏ', '０１０', '', ' 하늘 ', '하늘　', '죽고싶다', '자살', '만나자', '사진줘', '진짜이름', '김민지', '토끼좋아', '중딩', '초6', '고1토끼', '여고생', '6학년', '남고양이', '고등어', '집중', '최고'];
  const sql = NICKS.map((n, i) => `select ${i}, coalesce(public.nick_check(${lit(n)}), 'ok');`).join('\n');
  const rows = psql(sql, 'super').out.split('\n').filter(Boolean).map(l => l.split('|'));
  let same = 0;
  rows.forEach(([i, k]) => {
    const js = checkNick(NICKS[+i]), jk = js.ok ? 'ok' : js.kind;
    if (jk === k) same++; else ok(false, '다름: ' + JSON.stringify(NICKS[+i]), { js: jk, sql: k });
  });
  ok(same === NICKS.length && rows.length === NICKS.length, `${NICKS.length}개 닉네임 모두 같은 결과 (브라우저 = 서버)`);
  const want = { '관리자': 'fake', 'Admin_kim': 'fake', 'lanseon': 'fake', '카톡친구': 'contact', 'dm_me': 'contact', '민지2010': 'digits', '3살': 'meet', '시발점': 'bad',
    '씨발놈': 'bad', 'abc def': 'chars', '가': 'short', ['가'.repeat(13)]: 'long', '하늘고양이': 'ok', 'badminton': 'ok', 'blueline': 'ok', '디코딩': 'contact' };
  const got = Object.fromEntries(Object.keys(want).map(n => [n, (r => r.ok ? 'ok' : r.kind)(checkNick(n))]));
  ok(Object.keys(want).every(n => want[n] === got[n]), '금지어·사칭·연락처·숫자·모양 막기 (예시)', got);
  ok(one("select public.nick_check('바보똥개')") === 'bad' && checkNick('바보똥개').ok, '관리자가 넣은 금지어도 닉네임에서 막혀요 (서버가 기준)');
  const H = ['하늘고양이', 'SkyCat', 'skycat', ' 하늘고양이 ', 'Gim_99', 'ab'];
  const sh = H.map((n, i) => `select ${i}, public.acct_local(${lit(n)});`).join('\n');
  const hr = psql(sh).out.split('\n').filter(Boolean).map(l => l.split('|'));
  ok(hr.length === H.length && hr.every(([i, v]) => v === acctLocal(H[+i])), '가짜 주소(u + 32자): 브라우저 = 서버', hr.map(([i, v]) => [H[+i], v, acctLocal(H[+i])]));
  ok(acctLocal('SkyCat') === acctLocal('skycat') && /^u[0-9a-f]{32}$/.test(acctLocal('하늘고양이')), '가짜 주소는 대소문자 구분 없이 같아요 · 닉네임이 안 보여요');
}

section('가입 · 중복 · 하루 3개 · 사칭');
{
  const b1 = one(`select public.signup_begin('하늘고양이', ${lit(DEV(1))})::text`, 'anon');
  ok(b1.ok && b1.nick === '하늘고양이' && b1.ticket == null, '가입 1단계 (로그인 전에도 · 닉네임 검사)', b1);
  ok(one(`select public.signup_begin('관리사무소', ${lit(DEV(1))})::text`, 'anon').kind === 'fake', '사칭 닉네임 → 가입 1단계에서 막혀요');
  ok(one(`select public.signup_begin('하늘', 'x')::text`, 'anon').err === 'device', '기기 표 모양 검사');
  const a = signup(K.A, '하늘고양이', { animal: 'rabbit', color: 'lilac' });
  ok(a.ok && a.nick === '하늘고양이' && a.moved === false, '가입 → 프로필 (닉네임 + 캐릭터)', a);
  ok(one(`select public.signup_finish('하늘고양이', ${lit(DEV(1))})::text`, K.A).already === true, '두 번 눌러도 프로필은 하나');
  ok(one(`select public.signup_begin('하늘고양이', ${lit(DEV(2))})::text`, 'anon').kind === 'taken', '같은 닉네임 → 이미 있어요');
  const b = signup(K.B, 'SkyCat');
  ok(b.ok, '영어 닉네임 SkyCat 가입', b);
  ok(one(`select public.signup_begin('skycat', ${lit(DEV(2))})::text`, 'anon').kind === 'taken' && one(`select public.signup_begin('SKYCAT', ${lit(DEV(2))})::text`, 'anon').kind === 'taken', '중복은 대소문자 구분 없이');
  const wrong = signup(K.X, '다른닉네임', { email: acctLocal('엉뚱한닉') + DOM, dev: DEV(9) });
  ok(wrong.err === 'email', '로그인 주소와 다른 닉네임으로는 프로필 못 만들어요', wrong);
  const c3 = signup(K.C, '구름토끼');
  ok(c3.ok, '같은 기기 세 번째 가입', c3);
  ok(one(`select public.signup_begin('네번째닉', ${lit(DEV(1))})::text`, 'anon').err === 'device_limit', '같은 기기 하루 3개까지 (1단계)');
  ok(signup(K.D, '네번째닉').err === 'device_limit', '같은 기기 하루 3개까지 (2단계도 서버가 다시 봐요)');
  ok(one(`select public.nick_check('carol', '${K.D}')`) === 'fake', '인증한 인스타 아이디와 같은 닉네임 = 사칭');
  ok(signup(K.D, 'carol', { dev: DEV(4) }).kind === 'fake', '→ 가입도 막혀요');
  ok(signup(K.D, '바다고양이', { dev: DEV(4), animal: 'dragon' }).ok && one(`select animal from public.profiles where uid = '${K.D}'`) === 'cat', '없는 캐릭터는 기본(고양이)으로');
  ok(/permission denied/.test(fails(`insert into public.profiles (uid, nickname, nick_key) values ('${K.E}', 'x', 'x')`, K.E)), '프로필 직접 만들기 불가 (함수로만)');
  ok(/permission denied/.test(fails(`select public.signup_finish('x', 'y')`, 'anon')), '로그인 안 한 사람은 2단계 불가');
}

section('남의 프로필 · 가짜 이메일 — 못 읽고 못 고쳐요');
{
  ok(+one('select count(*) from public.profiles', K.B) === 1 && one('select nickname from public.profiles', K.B) === 'SkyCat', '프로필은 내 줄만 보여요');
  ok(/permission denied/.test(fails('select * from public.profiles', 'anon')), '로그인 안 하면 프로필 못 봐요');
  psql(`update public.profiles set animal = 'frog' where uid = '${K.A}'`, K.B);
  ok(one(`select animal from public.profiles where uid = '${K.A}'`) === 'rabbit', '남의 프로필 update → 안 바뀌어요 (RLS)');
  ok(/permission denied/.test(fails(`update public.profiles set nickname = '바꿈', nick_key = '바꿈' where uid = '${K.B}'`, K.B)), '내 닉네임도 직접은 못 바꿔요 (함수로만 · 검사 거치게)');
  ok(/permission denied/.test(fails(`update public.profiles set suspended_until = null, flagged_at = null where uid = '${K.B}'`, K.B)), '정지·신고 칸은 못 고쳐요');
  psql(`update public.profiles set animal = 'frog', color = 'gold' where uid = '${K.B}'`, K.B);
  ok(one(`select animal || color from public.profiles where uid = '${K.B}'`) === 'froggold', '내 캐릭터는 고칠 수 있어요');
  ok(/profiles_avatar_ok/.test(fails(`update public.profiles set animal = 'mickey' where uid = '${K.B}'`, K.B)), '캐릭터 모양 검사 (저작권 캐릭터 같은 이름 불가)');
  ok(one("select public.account_save('dog', 'blue', null)::text", K.B).ok && one("select public.account_save('robot', 'blue', null)::text", K.B).err === 'shape', '캐릭터 저장 함수 · 모양 검사');
  ok(one("select public.account_save('dog', 'blue', null)::text", U.E).err === 'account', '계정 없는 기기는 저장 불가');
  ok(/permission denied/.test(fails('select email from auth.users', K.B)) && /permission denied/.test(fails('select email from auth.users', 'anon')), '가짜 이메일(auth.users)은 브라우저가 못 읽어요');
  const st = status(K.A), all = JSON.stringify(st) + JSON.stringify(one('select public.admin_accounts()::text', U.ADM)) + JSON.stringify(one('select public.admin_overview()::text', U.ADM));
  ok(st.account && st.account.nick === '하늘고양이' && st.account.animal === 'rabbit' && !all.includes(ACCOUNT.emailDomain) && !all.includes(acctLocal('하늘고양이')), '내 상태·관리자 화면에도 이메일이 안 나와요', st);
  ok(!JSON.stringify(st).includes(K.A.slice(-6)) || st.uid === K.A, '화면 번호(id)는 로그인 번호와 달라요');
  ok(st.account.id && st.account.id !== K.A && /^[0-9a-f]{12}$/.test(st.account.id), '화면 번호 = 12자');
}

section('닉네임 바꾸기 (하루 1번 · 로그인 주소도 같이)');
{
  const r1 = one("select public.account_rename('구름고양이')::text", K.A);
  ok(r1.ok && r1.nick === '구름고양이' && r1.next_at, '닉네임 바꾸기', r1);
  ok(one(`select email from auth.users where id = '${K.A}'`) === acctLocal('구름고양이') + DOM, '→ 새 닉네임으로 로그인 (주소가 같이 바뀌어요)');
  ok(one(`select identity_data->>'email' from auth.identities where user_id = '${K.A}'`) === acctLocal('구름고양이') + DOM, '→ 로그인 신원 표도 같이');
  const r2 = one("select public.account_rename('비구름')::text", K.A);
  ok(r2.err === 'once' && r2.next_at, '하루 1번', r2);
  psql(`update public.profiles set renamed_at = now() - interval '25 hours' where uid = '${K.A}'`);
  ok(one("select public.account_rename('SkyCat')::text", K.A).kind === 'taken', '이미 있는 닉네임으로는 못 바꿔요');
  ok(one("select public.account_rename('운영자')::text", K.A).kind === 'fake', '사칭 닉네임으로는 못 바꿔요');
  ok(one("select public.account_rename('구름고양이')::text", K.A).err === 'same', '같은 닉네임');
  ok(one("select public.account_rename('하늘고양이')::text", K.A).ok, '하루 지나면 또 바꿀 수 있어요 (전 닉네임으로 돌아가기)');
  ok(one("select public.signup_begin('구름고양이', " + lit(DEV(5)) + ")::text", 'anon').ok, '전 닉네임은 다시 비어요');
  ok(one("select public.account_rename('새닉')::text", U.E).err === 'account', '계정 없는 기기는 못 바꿔요');
}

section('익명 로그인 기록 → 계정으로 옮기기 (인증 ✅)');
{
  const tB = one(`select public.signup_begin('밥아저씨', ${lit(DEV(6))})::text`, U.B);
  ok(tB.ok && /^[0-9a-f]{32}$/.test(tB.ticket), '인증한 익명 기기 → 옮기기 표', tB);
  ok(status(U.B).old_handle === 'bob_2' && status(U.B).handle == null && status(U.B).account == null, '계정 전에는 old_handle 로만 알려 줘요 (✅ 아님)');
  ok(one("select public.request_verify('newbie')::text", U.E).err === 'account', '이제 인증 요청은 계정으로만');
  ok(one("select public.save_room('bob_2', " + J(ROOM) + ")::text", U.B).err === 'owner', '꾸미기도 계정으로만 (익명 기기 불가)');
  const kb = signup(K.E, '밥아저씨', { dev: DEV(6), ticket: tB.ticket });
  ok(kb.ok && kb.moved === true && kb.handle === 'bob_2', '가입하면서 인증 옮기기', kb);
  ok(status(K.E).handle === 'bob_2' && status(U.B).old_handle == null, '→ 계정에 ✅ bob_2 · 익명 기기엔 없음');
  ok(signup(K.Y, '훔친표', { dev: DEV(7), ticket: tB.ticket }).moved === false, '옮기기 표는 한 번만');
  const tC = one(`select public.signup_begin('캐롤', ${lit(DEV(7))})::text`, U.C), tD = one(`select public.signup_begin('단단이', ${lit(DEV(8))})::text`, U.D);
  ok(signup(K.F, '캐롤', { dev: DEV(7), ticket: tC.ticket }).handle === 'carol' && signup(K.G, '단단이', { dev: DEV(8), ticket: tD.ticket }).handle === 'dan', '다른 주민도 옮기기 (carol · dan)');
  ok(one("select public.save_room('bob_2', " + J(ROOM) + ")::text", K.E).ok, '✅ 계정 → 내 방 꾸미기');
  ok(one("select public.save_room('carol', " + J(ROOM) + ")::text", K.E).err === 'owner', '✅ 계정도 남의 방은 못 꾸며요');
  // 새 계정이 인증하기
  const v = one("select public.request_verify('erin.k')::text", K.B);
  ok(v.ok && one(`select public.inbox_resolve(${v.id}, true, null, 'c-erin')::text`, 'service').ok && status(K.B).handle === 'erin.k', '계정으로 인증 → ✅ (인박스 그대로)');
  ok(one("select public.account_rename('carol')::text", K.G).kind === 'fake' && one(`select coalesce(public.nick_check('carol', '${K.F}'), 'ok')`) === 'ok', '남의 인증 아이디는 사칭 · 내 인증 아이디는 괜찮아요');
}

section('동네 수다 (계정) — 이름은 닉네임 (+✅면 아이디)');
{
  psql("update public.chat_messages set created_at = now() - interval '1 minute'");
  ok(one("select public.send_chat('안녕')::text", U.C).err === 'account', '계정 없는 기기는 못 써요');
  ok(one("select public.accept_chat_rules()::text", U.C).err === 'account', '규칙 확인도 계정으로');
  ['A', 'B', 'E', 'F', 'G'].forEach(k => one('select public.accept_chat_rules()::text', K[k]));
  ok(one("select public.send_chat('안녕하세요')::text", K.A).err === 'verify', '✅ 주민만 (기본 · config.chat.verifiedOnly)');
  const s1 = one("select public.send_chat('반가워요 🏠')::text", K.E);
  ok(s1.ok && s1.handle === 'bob_2' && s1.nick === '밥아저씨' && s1.pid, '✅ 계정 → 보내기 (닉네임 + 아이디)', s1);
  const row = one(`select row_to_json(m)::text from public.chat_messages m where id = ${s1.id}`, 'anon');
  ok(row.nick === '밥아저씨' && !JSON.stringify(row).includes(K.E) && !('uid' in row), '글에는 로그인 번호가 없어요 (닉네임·화면 번호만)', row);
  ok(one('select public.admin_chat_scope(false)::text', K.A).err === 'admin' && one('select public.admin_chat_scope(false)::text', U.ADM).ok, '관리자 → 로그인한 계정 모두 쓰기');
  const s2 = one("select public.send_chat('저도 왔어요')::text", K.A);
  ok(s2.ok && s2.handle == null && s2.nick === '하늘고양이', '✅ 아닌 계정도 → 닉네임만', s2);
  ok(one("select public.send_chat('또')::text", K.A).err === 'slow', '10초에 1번 (계정마다)');
  ok(one("select public.send_chat('카톡 줘')::text", K.B).kind === 'contact', '금지어 검사 그대로');
  // 인증 안 한 계정 글 신고 → '#화면 번호' 로 금지
  [K.E, K.F].forEach(u => one(`select public.report_chat(${s2.id})::text`, u));
  ok(one(`select public.report_chat(${s2.id})::text`, K.A).err === 'self', '내 글은 신고 못 해요 (계정)');
  const r3 = one(`select public.report_chat(${s2.id})::text`, K.G);
  const pidA = status(K.A).account.id;
  ok(r3.hidden === true && status(K.A).banned === true, '✅ 주민 3명 신고 → 숨김 + 그 계정 24시간 금지', r3);
  ok(one(`select count(*) from public.chat_bans where handle = '#${pidA}'`) == 1, '금지는 #화면 번호로 (닉네임을 바꿔도 그대로)');
  ok(one("select public.send_chat('왜')::text", K.A).err === 'banned', '금지 중엔 못 써요');
  ok(one(`select public.admin_unban('#${pidA}')::text`, U.ADM).ok && !status(K.A).banned, '관리자 → 풀기');
  ok(one(`select public.admin_ban('#${pidA}', 1, '시험')::text`, U.ADM).ok && status(K.A).banned && one(`select public.admin_ban('#zz', 1)::text`, U.ADM).err === 'handle', '관리자 → #화면 번호로 금지 (모양 검사)');
  one(`select public.admin_unban('#${pidA}')::text`, U.ADM);
  one('select public.admin_chat_scope(true)::text', U.ADM);
  ok(one("select public.send_chat('다시')::text", K.A).err === 'verify', '다시 ✅ 주민만');
  const ov = one('select public.admin_overview()::text', U.ADM);
  ok(ov.v === 2 && ov.messages.some(m => m.nick === '밥아저씨') && ov.bans !== undefined && ov.accounts >= 7, '관리자 화면: 글에 닉네임', { v: ov.v, accounts: ov.accounts });
}

section('🟢 온라인 표시 — 통행증 · 내 위치 숨기기');
{
  const kA = 'keya0000001', kB = 'keyb0000001';
  const pa = ppass(K.A, kA);
  ok(pa.ok && /^[0-9a-f]+\.[0-9a-f]{24}$/.test(pa.pass), '통행증 받기 (계정만)', pa);
  ok(ppass(U.C, kA).err === 'account' && /permission denied/.test(fails(`select public.presence_pass('${kA}')`, 'anon')), '계정 없으면 통행증 없음 (숫자에만 세요)');
  ok(ppass(K.A, 'NO!').err === 'key', '접속 표 모양 검사');
  const c1 = check([{ k: kA, n: '하늘고양이', p: pa.pass }]);
  ok(c1[0].ok && c1[0].n === '하늘고양이' && c1[0].a === 'rabbit' && c1[0].id === status(K.A).account.id && c1[0].h == null, '누구나 확인 → 서버의 닉네임·캐릭터', c1);
  ok(!JSON.stringify(c1).includes(K.A) && !JSON.stringify(c1).includes('@'), '확인 결과에 로그인 번호·이메일 없음');
  ok(check([{ k: kA, n: 'SkyCat', p: pa.pass }])[0].ok === false, '남의 닉네임 흉내 → 실패');
  ok(check([{ k: kB, n: '하늘고양이', p: pa.pass }])[0].ok === false, '통행증을 다른 접속 표로 → 실패');
  ok(check([{ k: kA, n: '하늘고양이', p: pa.pass.replace(/.$/, c => c === '0' ? '1' : '0') }])[0].ok === false, '통행증 고치기 → 실패');
  const old = one(`select to_hex(floor(extract(epoch from now()) / 60)::bigint - 1) || '.' || public.presence_sig('${K.A}', '${kA}', floor(extract(epoch from now()) / 60)::bigint - 1)`);
  ok(check([{ k: kA, n: '하늘고양이', p: old }])[0].ok === false, '만료된 통행증 → 실패');
  const pe = ppass(K.E, kB);
  const c2 = check([{ k: kA, n: '하늘고양이', p: pa.pass }, { k: kB, n: '밥아저씨', p: pe.pass }, { k: 'x', n: '', p: '' }, { k: 'y' }]);
  ok(c2.length === 4 && c2[0].ok && c2[1].ok && c2[1].h === 'bob_2' && !c2[2].ok && !c2[3].ok, '여러 명 한 번에 · ✅면 아이디(→ 동·호수)', c2);
  ok(one(`select jsonb_array_length(public.presence_check((select jsonb_agg(jsonb_build_object('k', g)) from generate_series(1, 100) g)))`) == 60, '한 번에 60명까지');
  ok(one('select public.account_save(null, null, true)::text', K.A).ok && status(K.A).account.hide === true, '📍 내 위치 숨기기 켜기');
  ok(check([{ k: kA, n: '하늘고양이', p: pa.pass }])[0].ok === false, '숨기기 → 다른 사람 화면에 캐릭터·목록 안 나와요 (통행증이 있어도)');
  one('select public.account_save(null, null, false)::text', K.A);
  ok(check([{ k: kA, n: '하늘고양이', p: pa.pass }])[0].ok === true, '숨기기 끄면 다시 보여요');
  // 전체 끄기
  ok(one('select public.admin_presence(false)::text', K.B).err === 'admin', '주민은 온라인 표시 스위치 불가');
  ok(one('select public.admin_presence(false)::text', U.ADM).ok && status('anon').presence === false && ppass(K.A, kA).err === 'off', '관리자 → 온라인 표시 전체 끄기');
  ok(check([{ k: kA, n: '하늘고양이', p: pa.pass }])[0].ok === false, '끄면 확인도 전부 실패');
  one('select public.admin_presence(true)::text', U.ADM);
  ok(check([{ k: kA, n: '하늘고양이', p: pa.pass }])[0].ok === true, '다시 켜기');
}

section('🚩 계정 신고 → 3명이면 숨김 + 관리자 목록 · 정지');
{
  const pidB = status(K.B).account.id;
  ok(/permission denied/.test(fails(`select public.report_account('${pidB}', 'name')`, 'anon')), '로그인 안 하면 신고 불가');
  ok(one(`select public.report_account('${pidB}', 'name')::text`, U.C).err === 'account', '계정 없는 기기는 신고 불가');
  ok(one(`select public.report_account('${pidB}', 'name')::text`, K.B).err === 'self', '나는 신고 못 해요');
  const r1 = one(`select public.report_account('${pidB}', 'name')::text`, K.A);
  ok(r1.ok && !r1.hidden && one(`select public.report_account('${pidB}', 'etc')::text`, K.A).dup, '신고 1 · 같은 사람은 한 번만', r1);
  one(`select public.report_account('${pidB}', 'follow')::text`, K.E);
  const r3 = one(`select public.report_account('${pidB}', 'hack')::text`, K.F);
  ok(r3.hidden === true && status(K.B).account.flagged === true, '서로 다른 3명 → 숨김', r3);
  const pb = ppass(K.B, 'keyb0000002');
  ok(pb.err === 'hidden', '숨김 계정은 통행증 없음 (다른 사람 화면에 안 나와요)');
  ok(/permission denied/.test(fails('select * from public.account_reports', K.A)) || +one('select count(*) from public.account_reports', K.A) === 0, '신고 목록은 관리자만');
  const ac = one('select public.admin_accounts()::text', U.ADM);
  ok(ac.ok && ac.accounts[0].nick === 'SkyCat' && ac.accounts[0].flagged && ac.accounts[0].reports === 3 && ac.accounts[0].handle === 'erin.k', '관리자 목록: 숨김 계정이 맨 위 (신고 수 · ✅)', ac.accounts[0]);
  ok(ac.accounts[0].reasons.includes('etc') && ac.accounts[0].reasons.includes('name'), '모르는 이유는 etc 로', ac.accounts[0].reasons);
  ok(one("select public.admin_accounts('sky')::text", U.ADM).accounts.length === 1 && one("select public.admin_accounts('erin')::text", U.ADM).accounts[0].nick === 'SkyCat', '닉네임·아이디로 찾기');
  ok(one(`select public.admin_clear_account('${K.B}')::text`, U.ADM).ok && !status(K.B).account.flagged && ppass(K.B, 'keyb0000002').ok, '관리자 확인 → 숨김 풀기');
  ok(one(`select public.admin_accounts()::text`, K.A).err === 'admin', '주민은 계정 목록 불가');
  // 정지
  ok(one(`select public.admin_suspend('${K.E}', 2, '시험')::text`, U.ADM).ok, '관리자 → 2시간 정지');
  const se = status(K.E);
  ok(se.account.suspended && se.account.suspended_until, '내 상태: 정지', se.account);
  ok(one("select public.send_chat('정지?')::text", K.E).err === 'suspended' && ppass(K.E, 'keye0000001').err === 'suspended', '정지 → 수다 · 온라인 표시 불가');
  ok(one("select public.save_room('bob_2', " + J(ROOM) + ")::text", K.E).err === 'owner' && one("select public.account_rename('밥선생')::text", K.E).err === 'suspended', '정지 → 꾸미기 · 닉네임 바꾸기 불가');
  ok(one(`select public.admin_suspend('${K.E}', -1)::text`, U.ADM).ok && !status(K.E).account.suspended, '정지 풀기');
  ok(one(`select public.admin_suspend('${U.ADM}', 1)::text`, U.ADM).err === 'self', '관리자 자신은 정지 불가');
  // 닉네임 강제 변경
  const ar = one(`select public.admin_rename('${K.G}', '단단한돌')::text`, U.ADM);
  ok(ar.ok && status(K.G).account.nick === '단단한돌' && one(`select email from auth.users where id = '${K.G}'`) === acctLocal('단단한돌') + DOM, '관리자 → 닉네임 강제 변경 (로그인 주소도)', ar);
  ok(one(`select public.admin_rename('${K.G}', '관리자')::text`, U.ADM).kind === 'fake' && one(`select public.admin_rename('${K.G}', 'skycat')::text`, U.ADM).kind === 'taken', '강제 변경도 검사 (사칭·중복)');
}

section('탈퇴 · 관리자 삭제 (내 기록 지우기)');
{
  // K.G(dan): 방 꾸미기 + 글 → 탈퇴
  psql(`set session_replication_role = replica; update public.rooms set updated_at = now() - interval '1 minute';`);
  ok(one("select public.save_room('dan', " + J(ROOM) + ")::text", K.G).ok, '탈퇴 전: 꾸민 방');
  one('select public.admin_chat_scope(false)::text', U.ADM);
  const m = one("select public.send_chat('잘 있어요')::text", K.G);
  ok(m.ok, '탈퇴 전: 글', m);
  const pidG = status(K.G).account.id;
  ok(one(`select public.save_sync(${J({ best: { parcel: 30 } })})::text`, K.G).ok, '탈퇴 전: ☁️ 게임 기록 (계정이라 저장돼요)');
  ok(one('select public.account_delete()::text', K.G).ok, '탈퇴');
  const left = one(`select json_build_object('p', (select count(*) from public.profiles where uid = '${K.G}'), 'o', (select count(*) from public.owners where uid = '${K.G}'),
    'r', (select count(*) from public.rooms where handle = 'dan'), 'm', (select count(*) from public.chat_messages where pid = '${pidG}'),
    'u', (select count(*) from auth.users where id = '${K.G}'), 'h', (select count(*) from public.chat_hidden where id = ${m.id}), 's', (select count(*) from public.saves where uid = '${K.G}'))::text`);
  ok(left.p === 0 && left.o === 0 && left.r === 0 && left.m === 0 && left.u === 0 && left.h === 1 && left.s === 0, '프로필·인증·꾸민 방·글·게임 기록·로그인 계정 모두 지워져요 (화면에서도 지우라고 알려요)', left);
  ok(one(`select public.signup_begin('단단한돌', ${lit(DEV(11))})::text`, 'anon').ok, '탈퇴한 닉네임은 다시 비어요');
  ok(one('select public.account_delete()::text', U.C).err === 'account', '계정 없는 기기는 탈퇴할 것이 없어요');
  ok(one(`select public.admin_delete_account('${U.ADM}')::text`, U.ADM).err === 'self', '관리자 자신은 삭제 불가');
  ok(one(`select public.admin_delete_account('${K.D}')::text`, K.A).err === 'admin', '주민은 삭제 불가');
  ok(one(`select public.admin_delete_account('${K.D}')::text`, U.ADM).ok && one(`select count(*) from public.profiles where uid = '${K.D}'`) == 0, '관리자 → 계정 삭제');
  one('select public.admin_chat_scope(true)::text', U.ADM);
}

section('관리자 정하기 (README 한 줄) · 다시 붙여넣기');
{
  psql(`insert into public.owners (uid, role) select uid, 'admin' from public.profiles where nick_key = lower('SkyCat') on conflict (uid) do update set role = 'admin';`);
  ok(status(K.B).admin === true && status(K.B).handle === 'erin.k' && one('select public.admin_accounts()::text', K.B).ok, 'README 의 한 줄 → 그 닉네임 계정이 관리자 (✅ 그대로)');
  const before = one(`select json_build_object('p', (select count(*) from public.profiles), 'o', (select count(*) from public.owners), 'm', (select count(*) from public.chat_messages),
    'r', (select count(*) from public.account_reports), 's', (select secret from public.app_secret))::text`);
  const pa = ppass(K.A, 'keya0000009');
  psql(SCHEMA);
  ok(status(K.A).v === undefined, 'schema.sql 만 다시 붙이면 v2 가 빠져요 (게임이 알아채요)');
  psql(ACC);
  const after = one(`select json_build_object('p', (select count(*) from public.profiles), 'o', (select count(*) from public.owners), 'm', (select count(*) from public.chat_messages),
    'r', (select count(*) from public.account_reports), 's', (select secret from public.app_secret))::text`);
  ok(JSON.stringify(before) === JSON.stringify(after) && status(K.A).v === 2, 'schema.sql → 002 다시 붙여넣어도 계정·인증·글·신고·비밀값 그대로', { before: { ...before, s: '…' }, after: { ...after, s: '…' } });
  ok(check([{ k: 'keya0000009', n: '하늘고양이', p: pa.pass }])[0].ok, '다시 붙여도 통행증 그대로');
  ok(one("select public.send_chat('되나')::text", K.A).err === 'verify' && status(K.E).handle === 'bob_2', '다시 붙인 뒤에도 계정 규칙 그대로');
}

console.log(`\n${fail ? '❌' : '✅'} DB 시험: 통과 ${pass} · 실패 ${fail}`);
stop();
process.exit(fail ? 1 : 0);
