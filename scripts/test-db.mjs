// 🧪 supabase/schema.sql + 002_accounts.sql 을 진짜 PostgreSQL 에 올려서 RLS(행 보안)·함수를 시험해요
//   · 게임 기록 저장(saves · save_sync): 계정만 · 익명 불가 · 남의 기록 못 봄 · 합치기 규칙이 js/save-data.js 와 같은지 · 탈퇴하면 같이 지워져요
//   · 남의 방 수정 불가 · 인증 없이 채팅 불가 · 금지어 (브라우저 검사와 서버 검사가 똑같은지) · 신고 3명 → 숨김·금지 · 관리자 · 인박스 함수
//   · 계정(002): 닉네임 검사(금지어·중복·사칭 · 브라우저 = 서버) · 남의 프로필 수정 불가 · 가짜 이메일 못 읽기 · 하루 3개 · 닉네임 하루 1번
//               익명 기록 옮기기 · 내 위치 숨기기 · 온라인 통행증(흉내·재사용·만료·끄기) · 계정 신고 3명 → 숨김 · 정지 · 탈퇴 · 관리자
//   · 경제(004): 일거리(브라우저 = 서버 날짜 고르기) · 월세 · 구경 · 좋아요 · 동전 · 되팔기 · 장터(값 범위·맡기기·기한) · 오락실(한도·끄기·결과 모양)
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
import { COIN, coinsFor, attendCoins } from '../js/coin-rules.js';
import { checkRoom2, HOUSE, priceOf } from '../js/room-items.js';
import { ECON, questsOf, marketRange, marketNet, sellPrice, rentOf, tradeCheck } from '../js/econ-rules.js';
import { SHOP } from '../js/room-items.js';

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
const SUPA = `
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
`;
psql('create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;' + SUPA);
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

/* =====================================================================================================
   3부: 003_coins.sql — 코인 · 상점(가방) · 집 넓히기 · 꾸민 집 v2 · 랭킹 (2부 계정 위에 올려요)
   ===================================================================================================== */
const COINS = readFileSync(join(root, 'supabase', '003_coins.sql'), 'utf8');
const cs = who => one('select public.coin_status()::text', who);
const startRun = (who, g) => one(`select public.run_start(${lit(g)})::text`, who);
const finishRun = (who, id, sc) => one(`select public.run_finish('${id}', ${sc})::text`, who);
// 판 하나: 앞 판들을 10초 뒤로 (3초 간격) → 시작 → secs 초 전에 시작한 걸로
function playRun(who, g, secs){
  psql(`update public.runs set started_at = started_at - interval '10 seconds' where uid = '${who}'`);
  const s = startRun(who, g);
  if (s.ok) psql(`update public.runs set started_at = now() - interval '${secs} seconds' where id = '${s.id}'`);
  return s;
}
const buy = (who, k) => one(`select public.buy(${lit(k)})::text`, who);
const R2 = (lv, items, extra = {}) => ({ v: 2, lv, paper: 'stripe', wall: 'peach', floor: 'wood', floorc: 'brown', paper2: 'plaster', wall2: 'cream', floor2: 'carpet', floorc2: 'lilac',
  rug: 'round', rugc: 'gold', bed: 'plum', curtain: 'coral', fairy: true, fairyc: 'mix', lamp: 'warm', win: 'star', winc: 'gold', view: 'sunset', items, ...extra });
const it = (k, s, x, z, r = 0, c = '') => ({ k, s, x, z, r, c });
const saveHouse = (who, h, d) => one(`select public.save_house(${lit(h)}, ${J(d)})::text`, who);
const unslow = () => psql(`set session_replication_role = replica; update public.rooms set updated_at = now() - interval '1 minute';`);

section('003_coins.sql 올리기');
{
  psql(COINS); ok(true, '003_coins.sql 올리기');
  psql(COINS); ok(true, '다시 붙여넣어도 오류 없음 (두 번째)');
  ok(['wallets', 'runs', 'scores', 'bag', 'houses'].every(t => /permission denied/.test(fails(`select * from public.${t}`, K.A)) && /permission denied/.test(fails(`select * from public.${t}`, 'anon'))),
    '코인 표 5개는 브라우저가 직접 못 읽어요 (함수로만)');
  ok(/permission denied/.test(fails(`insert into public.bag (uid, item) values ('${K.A}', 'xtree')`, K.A)) && /permission denied/.test(fails(`update public.wallets set coins = 99999`, K.A)), '가방·지갑에 직접 못 넣고 못 고쳐요');
  ok(/permission denied/.test(fails('select public.coin_status()', 'anon')) && /permission denied/.test(fails("select public.buy('xtree')", 'anon')), '로그인 안 하면 지갑·사기 불가');
}

section('🪙 지갑 · 📅 출석');
{
  ok(cs(U.A).err === 'login' && cs('~' + K.A).err === 'login', '계정 없는 기기 · 익명 로그인은 코인을 못 모아요');
  const s0 = cs(K.A);
  ok(s0.ok && s0.coins === 0 && s0.today === 0 && s0.cap === undefined && s0.attend.done === false && s0.attend.next === attendCoins(1) && s0.house === null && JSON.stringify(s0.bag) === '{}', '처음 지갑: 0코인 · 출석 전 · 집 없음 (✅ 아님)', s0);
  const a1 = one('select public.attend()::text', K.A);
  ok(a1.ok && a1.got === attendCoins(1) && a1.coins === attendCoins(1) && a1.streak === 1, '출석 → +' + attendCoins(1), a1);
  ok(one('select public.attend()::text', K.A).err === 'done' && cs(K.A).attend.done, '출석은 하루 한 번');
  psql(`update public.wallets set attend_day = attend_day - 1 where uid = '${K.A}'`);
  const a2 = one('select public.attend()::text', K.A);
  ok(a2.ok && a2.streak === 2 && a2.got === attendCoins(2), '이어서 출석 → 조금 더 (js/coin-rules.js attendCoins 와 같아요)', a2);
  psql(`update public.wallets set attend_day = attend_day - 3 where uid = '${K.A}'`);
  ok(one('select public.attend()::text', K.A).streak === 1, '하루라도 빠지면 처음부터');
  ok(cs(K.E).house && cs(K.E).house.handle === 'bob_2' && cs(K.E).house.lv === 1, '✅ 주민은 내 집 1단계', cs(K.E).house);
  ok(one(`select public.admin_suspend('${K.F}', 2, '시험')::text`, U.ADM).ok && cs(K.F).err === 'suspended' && one('select public.attend()::text', K.F).err === 'suspended', '정지 중이면 못 모아요');
  one(`select public.admin_suspend('${K.F}', -1)::text`, U.ADM);
}

section('🎮 미니게임 코인 (서버가 시간·점수 확인) · 🏆 랭킹');
{
  psql(`update public.wallets set coins = 0, day_coins = 0 where uid = '${K.A}'`);
  ok(startRun(K.A, 'poker').err === 'game', '없는 게임 불가');
  psql(`update public.runs set started_at = started_at - interval '10 seconds' where uid = '${K.A}'`);
  const r1 = startRun(K.A, 'parcel');
  ok(r1.ok && /^[0-9a-f-]{36}$/.test(r1.id) && startRun(K.A, 'parcel').err === 'slow', '판 시작 → 번호 · 3초 안에 또 시작 불가', r1);
  psql(`update public.runs set started_at = now() - interval '5 seconds' where id = '${r1.id}'`);
  ok(finishRun(K.A, r1.id, 120).err === 'time', '게임 시간보다 빨리 끝나면 코인 없음 (택배 40초)');
  ok(finishRun(K.A, r1.id, 120).err === 'done', '한 판은 한 번만 (끝낸 판은 다시 못 써요)');
  const r2 = playRun(K.A, 'parcel', 41), f2 = finishRun(K.A, r2.id, 120);
  ok(f2.ok && f2.got === coinsFor('parcel', 120) && f2.coins === coinsFor('parcel', 120) && f2.week === 120 && f2.all === 120 && f2.new_week && f2.new_all && f2.rank === 1, '120점 → +' + coinsFor('parcel', 120) + ' (브라우저 계산과 같아요) · 이번 주 1위', f2);
  ok(finishRun(K.E, r2.id, 120).err === 'run', '남의 판은 못 끝내요');
  ok(finishRun(K.A, playRun(K.A, 'parcel', 41).id, 99999).err === 'score', '말이 안 되는 점수는 거절');
  const f3 = finishRun(K.A, playRun(K.A, 'parcel', 50).id, 90);
  ok(f3.ok && f3.got === coinsFor('parcel', 90) && !f3.new_week && f3.week === 120, '낮은 점수 → 코인은 받고 최고 기록은 그대로', f3);
  const f4 = finishRun(K.A, playRun(K.A, 'cats', 20).id, 1500);
  ok(f4.ok && f4.got === coinsFor('cats', 1500), '길고양이는 빨리 다 찾으면 일찍 끝나도 돼요', f4);
  psql(`update public.wallets set day_coins = 100000, day_runs = 100000 where uid = '${K.A}'`);
  const f5 = finishRun(K.A, playRun(K.A, 'recycle', 46).id, 400);
  ok(f5.ok && f5.got === coinsFor('recycle', 400) && f5.got > 0 && f5.today === 100000 + f5.got && f5.cap === undefined, '하루 한도 없음 (게임 코인 10만·판 10만이어도 그대로 받아요)', f5);
  psql(`update public.wallets set day = day - 1 where uid = '${K.A}'`);
  ok(cs(K.A).today === 0, '다음 날이면 오늘 게임 코인이 다시 0부터');
  // 랭킹
  const fe = finishRun(K.E, playRun(K.E, 'parcel', 41).id, 200);
  ok(fe.ok && fe.rank === 1 && finishRun(K.F, playRun(K.F, 'parcel', 41).id, 60).rank === 3, '밥아저씨 200점 → 1위 · 캐롤 60점 → 3위');
  const rk = one("select public.ranks('parcel', true)::text", 'anon');
  ok(rk.ok && rk.list.length === 3 && rk.list[0].nick === '밥아저씨' && rk.list[0].v === true && rk.list[0].score === 200 && rk.list[1].nick === '하늘고양이' && rk.list[1].v === false && rk.me == null,
    '랭킹은 누구나 (로그인 전에도) · ✅ 표시', rk.list);
  const keys = [...new Set(rk.list.flatMap(x => Object.keys(x)))].sort().join(',');
  ok(keys === 'animal,color,me,nick,pid,rank,score,v' && !JSON.stringify(rk).includes('@') && !JSON.stringify(rk).includes('bob_2'), '랭킹엔 닉네임·캐릭터·✅·점수만 (uid·이메일·인스타 아이디 없음)', keys);
  const mine = one("select public.ranks('parcel', true)::text", K.A);
  ok(mine.me && mine.me.rank === 2 && mine.me.score === 120 && mine.list[1].me === true && mine.list[0].me === false, '내 순위 · 내 줄 표시', mine.me);
  psql(`update public.profiles set flagged_at = now() where uid = '${K.E}'`);
  ok(one("select public.ranks('parcel', true)::text", 'anon').list[0].nick === '하늘고양이', '신고로 숨겨진 계정은 랭킹에서 빠져요');
  psql(`update public.profiles set flagged_at = null where uid = '${K.E}'`);
  psql(`update public.scores set wk = wk - 7 where uid = '${K.A}' and wk <> public.all_time()`);
  const wk = one("select public.ranks('parcel', true)::text", 'anon'), al = one("select public.ranks('parcel', false)::text", 'anon');
  ok(!wk.list.some(x => x.nick === '하늘고양이') && al.list.some(x => x.nick === '하늘고양이' && x.score === 120), '지난주 점수는 이번 주 랭킹엔 없고 역대엔 있어요');
  ok(one("select public.ranks('poker', true)::text", 'anon').err === 'game', '없는 게임 랭킹 불가');
}

section('🛍️ 상점(가방) · 🏠 집 넓히기 · 🎨 꾸민 집 v2');
{
  psql(`update public.wallets set coins = 3000 where uid = '${K.E}'; update public.wallets set coins = 10 where uid = '${K.A}';`);
  const b1 = buy(K.E, 'xtree');
  ok(b1.ok && b1.n === 1 && b1.coins === 3000 - priceOf('xtree'), '사기 → 가방에 하나 (값은 js/room-items.js 와 같아요)', b1);
  ok(buy(K.E, 'nope').err === 'item' && buy(K.E, 'laptop').err === 'item' && buy(K.E, 'bed').err === 'item', '없는 것 · 공짜 소품·기본 가구는 안 팔아요');
  ok(buy(K.E, 'fireplace').ok && buy(K.E, 'fireplace').ok && buy(K.E, 'fireplace').err === 'cap', '큰 가구는 2개까지');
  ok(buy(K.E, 'paper:heart').ok && buy(K.E, 'paper:heart').err === 'cap', '벽지는 한 번만 사면 돼요');
  ok(buy(K.A, 'arcade').err === 'coins', '코인이 모자라면 못 사요');
  ok(JSON.stringify(cs(K.E).bag) === JSON.stringify({ 'fireplace': 2, 'paper:heart': 1, 'xtree': 1 }) || (cs(K.E).bag.xtree === 1 && cs(K.E).bag.fireplace === 2 && cs(K.E).bag['paper:heart'] === 1), '가방', cs(K.E).bag);
  // 집 넓히기
  ok(one('select public.house_up()::text', K.A).err === 'owner', '✅ 인증 안 한 계정은 집을 못 넓혀요 (모델하우스만)');
  const before = cs(K.E).coins, h2 = one('select public.house_up()::text', K.E);
  ok(h2.ok && h2.lv === 2 && h2.coins === before - HOUSE[1].price && cs(K.E).house.lv === 2, '집 넓히기 → 2단계 (−' + HOUSE[1].price + ')', h2);
  // 브라우저 검사(checkRoom2) = 서버 검사(room_ok2)
  const base = R2(2, [it('bed', 'main', -1, -1), it('xtree', 'main', 3, 1), it('laptop', 'main', 0, 0, 2), it('frame', 'main', -1.8, .5, 0, 'gold')]);
  const cases = [base, R2(1, []), R2(5, [it('hammock', 'bal', 4.8, 0)]), { ...base, lv: 6 }, { ...base, lv: 1.5 }, { ...base, extra: 1 }, { ...base, view: 'mars' }, { ...base, paper: 'heart' },
    R2(2, [it('xtree', 'main', 3.9, 0)]), R2(1, [it('xtree', 'main', 3, 0)]), R2(2, [it('xtree', 'loft', 0, -1)]), R2(3, [it('xtree', 'loft', 0, -1)]),
    R2(2, [it('bed', 'main', 0, 0), it('bed', 'main', 1, 0), it('bed', 'main', 1, 1)]), R2(2, [it('bed', 'main', 0, 0), it('bed', 'main', 1, 0), it('bed', 'main', 1, 1), it('bed', 'main', 2, 1)]), R2(2, [it('xtree', 'main', 0, 0, 8)]), R2(2, [it('xtree', 'main', 0, 0, 1.5)]),
    R2(2, [it('xtree', 'main', 0, 0, 0, 'pink')]), R2(2, [{ k: 'xtree', s: 'main', x: 0, z: 0, r: 0 }]), R2(2, [it('dino', 'main', 0, 0)]), R2(2, ['xtree']),
    R2(1, Array.from({ length: HOUSE[0].max }, (_, i) => it('gifts', 'main', -1.5 + i * .4, 0))), R2(1, Array.from({ length: HOUSE[0].max + 1 }, (_, i) => it('gifts', 'main', -1.5 + i * .35, 0))),
    R2(5, [it('xtree', 'bed', 0, 3)]), R2(4, [it('xtree', 'bal', 4.8, 0)]),
    // 넓힌 집 (g 2): 새 자리는 g 2 방에서만 · 예전 자리(침실 z 2.5)는 g 2 방에선 안 돼요
    R2(5, [it('hammock', 'bal', 7.0, 2.5), it('tub', 'bed', 5.0, 6.2), it('fridge', 'main', 5.2, 2.7)], { g: 2 }), R2(5, [it('hammock', 'bal', 7.0, 0)]),
    R2(4, [it('xtree', 'bed', 0, 2.5)], { g: 2 }), R2(2, [], { g: 3 }), R2(2, [it('xtree', 'main', 5.4, 0)], { g: 2 }), R2(1, [it('petcat', 'main', 2.7, 2.7)], { g: 2 })];
  let same = 0;
  cases.forEach((c, i) => {
    const sql = one(`select public.room_ok2(${J(c)})::text`) === true, js = !!checkRoom2(c);
    if (sql === js) same++; else ok(false, '검사 다름 #' + i, { sql, js, c: JSON.stringify(c).slice(0, 160) });
  });
  ok(same === cases.length && !!checkRoom2(cases[0]) && !checkRoom2(cases[3]) && !!checkRoom2(cases[12]) && !checkRoom2(cases[13]) && !checkRoom2(cases[21]) && !!checkRoom2(cases[24]) && !checkRoom2(cases[25]) && !checkRoom2(cases[26]) && !checkRoom2(cases[27]) && !checkRoom2(cases[28]) && !!checkRoom2(cases[29]), `방 모양 검사 ${cases.length}가지 모두 같은 결과 (브라우저 = 서버)`);
  unslow();
  ok(saveHouse(K.E, 'bob_2', base).ok, '✅ 주인 → 꾸민 집 v2 저장 (산 트리 + 공짜 소품·기본 가구)');
  ok(one("select data->>'v' from public.rooms where handle = 'bob_2'") == 2, '→ rooms 에 v2 로');
  unslow();
  ok(saveHouse(K.E, 'bob_2', R2(3, [it('xtree', 'loft', 0, -1)])).err === 'level', '산 단계보다 큰 집은 저장 불가');
  const nb = saveHouse(K.E, 'bob_2', R2(2, [it('xtree', 'main', 0, 0), it('xtree', 'main', 1, 0)]));
  ok(nb.err === 'bag' && nb.item === 'xtree', '가진 것보다 많이 놓으면 저장 불가 (모자란 것 알려 줘요)', nb);
  ok(saveHouse(K.E, 'bob_2', R2(2, [], { view: 'night' })).item === 'view:night' && saveHouse(K.E, 'bob_2', R2(2, [], { paper: 'heart', paper2: 'heart' })).ok, '창밖·벽지도 산 것만 (하트 벽지는 샀어요)');
  ok(saveHouse(K.A, 'bob_2', base).err === 'owner' && saveHouse(K.E, 'carol', base).err === 'owner', '남의 집은 못 꾸며요');
  ok(saveHouse(K.E, 'bob_2', { ...base, lv: 9 }).err === 'shape', '모양이 틀리면 저장 불가');
  unslow();
  const direct = fails(`update public.rooms set data = ${J(R2(2, [it('xtree', 'main', 0, 0), it('xtree', 'main', 1, 0)]))} where handle = 'bob_2'`, K.E);
  ok(/house xtree/.test(direct), 'rooms 표에 직접 써도 가방을 넘으면 막혀요 (트리거)', direct.slice(0, 120));
  const direct2 = fails(`update public.rooms set data = ${J({ ...base, lv: 7 })} where handle = 'bob_2'`, K.E);
  ok(/rooms_data_ok/.test(direct2), '직접 써도 모양 검사(CHECK)는 그대로', direct2.slice(0, 120));
  unslow();
  ok(one("select public.save_room('bob_2', " + J(ROOM) + ")::text", K.E).ok && one("select data->>'v' from public.rooms where handle = 'bob_2'") == 1, '예전 꾸미기(v1 · save_room)도 그대로 돼요');
  unslow();
  ok(saveHouse(K.E, 'bob_2', base).ok, '다시 v2 로');
  const lv = one('select public.house_levels()::text', 'anon');
  ok(lv.bob_2 === 2 && Object.keys(lv).length === 1, '집 단계 목록 (2단계 이상 · 단지 창가 꽃상자) — 누구나', lv);
  ok(one(`select public.admin_coins('${K.A}', 0)::text`, K.E).err === 'admin', '주민은 코인 지우기 불가');
}

section('다시 붙여넣기 (schema → 002 → 003) · 탈퇴하면 코인도 같이');
{
  const snap = () => one(`select json_build_object('w', (select json_agg(json_build_object('u', uid, 'c', coins, 't', total) order by uid) from public.wallets),
    'b', (select count(*) from public.bag), 's', (select count(*) from public.scores), 'h', (select json_agg(json_build_object('h', handle, 'l', lv)) from public.houses),
    'r', (select data from public.rooms where handle = 'bob_2'))::text`);
  const before = snap();
  psql(SCHEMA); psql(ACC); psql(COINS);
  const after = snap();
  ok(JSON.stringify(before) === JSON.stringify(after) && after.r.v === 2, 'schema → 002 → 003 다시 붙여넣어도 지갑·가방·점수·집 단계·꾸민 집(v2) 그대로');
  unslow();
  ok(saveHouse(K.E, 'bob_2', base2()).ok, '다시 붙인 뒤에도 v2 저장 · 검사 그대로');
  function base2(){ return R2(2, [it('xtree', 'main', 2, 1)]); }
  psql(SCHEMA);
  unslow();
  ok(/house xtree/.test(fails(`update public.rooms set data = ${J(R2(2, [it('xtree', 'main', 0, 0), it('xtree', 'main', 1, 0)]))} where handle = 'bob_2'`, K.E)), 'schema.sql 만 다시 붙여도 v2 방 검사·트리거는 남아요');
  psql(ACC); psql(COINS);
  ok(one(`select public.admin_coins('${K.A}', 0)::text`, U.ADM).ok && cs(K.A).coins === 0 && !one("select public.ranks('parcel', false)::text", 'anon').list.some(x => x.nick === '하늘고양이'), '관리자 → 코인 0 · 랭킹에서 빼기');
  // 탈퇴: 코인·가방·점수·집 단계
  ok(one('select public.account_delete()::text', K.E).ok, '밥아저씨 탈퇴');
  const left = one(`select json_build_object('w', (select count(*) from public.wallets where uid = '${K.E}'), 'b', (select count(*) from public.bag where uid = '${K.E}'),
    's', (select count(*) from public.scores where uid = '${K.E}'), 'h', (select count(*) from public.houses where handle = 'bob_2'), 'r', (select count(*) from public.runs where uid = '${K.E}'))::text`);
  ok(left.w === 0 && left.b === 0 && left.s === 0 && left.h === 0 && left.r === 0, '탈퇴 → 지갑·가방·점수·집 단계·판 기록 모두 지워져요', left);
}

/* =====================================================================================================
   4부: 004_economy.sql — 일거리 · 월세 · 구경 · 좋아요 · 동전 · 되팔기 · 장터 · 오락실 (3부 코인 위에 올려요)
   ===================================================================================================== */
const ECO = readFileSync(join(root, 'supabase', '004_economy.sql'), 'utf8');
const es = who => one('select public.econ_status()::text', who);
const coinsOf = uid => +one(`select coins from public.wallets where uid = '${uid}'`);
const setCoins = (uid, n) => psql(`select public.wallet_of('${uid}'); update public.wallets set coins = ${n} where uid = '${uid}'`);
const call = (who, fn, ...a) => one(`select public.${fn}(${a.map(x => typeof x === 'number' ? String(x) : x === null ? 'null' : lit(x)).join(', ')})::text`, who);

section('004_economy.sql 올리기');
K.N = '00000000-0000-4000-9000-000000000099';
{
  ok(signup(K.N, '경제토끼', { dev: DEV(31) }).ok, '시험용 계정 하나 더 (경제토끼)');
  psql(ECO); ok(true, '004_economy.sql 올리기');
  psql(ECO); ok(true, '다시 붙여넣어도 오류 없음 (두 번째)');
  ok(['econ_day', 'econ_visits', 'room_likes', 'market', 'arcade_log'].every(t => /permission denied/.test(fails(`select * from public.${t}`, K.A)) && /permission denied/.test(fails(`select * from public.${t}`, 'anon'))),
    '경제 표 5개는 브라우저가 직접 못 읽어요 (함수로만)');
  ok(/permission denied/.test(fails('select public.econ_status()', 'anon')) && /permission denied/.test(fails("select public.arcade_play('coin', 5, 'h')", 'anon')), '로그인 안 하면 벌기·오락실 불가');
  ok(es('~' + K.A).err === 'login', '익명 로그인은 못 벌어요');
  // 브라우저(questsOf) = 서버(quests_of) — 날짜 60개
  let same = 0; const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 1) + i * 864e5).toISOString().slice(0, 10));
  days.forEach(d => { const sv = one(`select array_to_json(public.quests_of('${d}'))::text`); if (JSON.stringify(sv) === JSON.stringify(questsOf(d).map(q => q.id))) same++; });
  ok(same === days.length, '오늘의 일거리: 브라우저와 서버가 같은 3개를 골라요 (날짜 60개)', same);
}

section('💼 벌기 — 월세 · 이웃 방 구경 · 👍 좋아요 · 🪙 동전 · 📋 일거리');
{
  setCoins(K.A, 0); setCoins(K.F, 0); setCoins(K.N, 0);
  const s0 = es(K.A), today = one('select public.kst_day()::text');
  ok(s0.ok && s0.quests.length === ECON.questsPerDay && JSON.stringify(s0.quests.map(q => q.id)) === JSON.stringify(questsOf(today).map(q => q.id)) && s0.rent.done === false && s0.rent.coin === rentOf(0), '현황: 오늘의 일거리 3개 · 월세 전', s0.quests);
  const r1 = call(K.A, 'collect_rent'), r2 = call(K.F, 'collect_rent');
  ok(r1.ok && r1.got === rentOf(0) && call(K.A, 'collect_rent').err === 'done', '월세 하루 한 번 (✅ 집 없음 → ' + rentOf(0) + ')', r1);
  ok(r2.ok && r2.got === rentOf(1) && r2.lv === 1, '✅ 주민은 집 단계만큼 더 (1단계 → ' + rentOf(1) + ')', r2);
  const v1 = call(K.A, 'visit_room', 'carol');
  ok(v1.ok && v1.got === ECON.visit.coin && call(K.A, 'visit_room', 'carol').err === 'done', '이웃 방 구경 +' + ECON.visit.coin + ' · 같은 방은 하루 한 번', v1);
  ok(call(K.F, 'visit_room', 'carol').err === 'mine' && call(K.A, 'visit_room', '나쁜 아이디').err === 'handle', '내 방 · 이상한 아이디는 안 돼요');
  psql(`update public.econ_day set visits = 500 where uid = '${K.A}'`);
  const v2 = call(K.A, 'visit_room', 'dan');
  ok(v2.ok && v2.got === ECON.visit.coin && v2.n === 501, '구경은 하루 한도 없음 (500곳 넘어도 처음 보는 방이면 코인)', v2);
  const fc = coinsOf(K.F), l1 = call(K.A, 'like_room', 'carol');
  ok(l1.ok && l1.got === ECON.like.give && l1.likes === 1 && coinsOf(K.F) === fc + ECON.like.get, '👍 → 누른 사람 +' + ECON.like.give + ' · ✅ 주인 +' + ECON.like.get, l1);
  ok(call(K.A, 'like_room', 'carol').err === 'done' && call(K.F, 'like_room', 'carol').err === 'mine', '한 방에 하루 한 번 · 내 방은 못 눌러요');
  const lk = one("select public.room_likes_of('carol')::text", 'anon'), lkm = one("select public.room_likes_of('carol')::text", K.A);
  ok(lk.likes === 1 && lk.mine === false && lkm.mine === true && Object.keys(lk).sort().join() === 'likes,mine,ok', '좋아요 수는 누구나 (누가 눌렀는지는 안 보여요)', lk);
  psql(`update public.econ_day set got = 500, gave = 500 where uid in ('${K.F}', '${K.N}') and day = public.kst_day()`);
  const fc2 = coinsOf(K.F), l2 = call(K.N, 'like_room', 'carol');
  ok(l2.ok && l2.got === ECON.like.give && coinsOf(K.F) === fc2 + ECON.like.get, '좋아요도 하루 한도 없음 (500번 넘어도 누른 사람·주인 둘 다 코인)', l2);
  const p0 = call(K.A, 'pick_coin', 0);
  ok(p0.ok && p0.got === ECON.pickup.coin && call(K.A, 'pick_coin', 0).err === 'done' && call(K.A, 'pick_coin', ECON.pickup.n).err === 'coin' && call(K.A, 'pick_coin', -1).err === 'coin', '🪙 동전 +' + ECON.pickup.coin + ' · 한 개는 한 번 · 없는 번호 불가', p0);
  // ⏰ 1시간마다 새 동전: 지난 시간 것으로 바꾸면 같은 번호를 또 주워요 · 오늘 주운 수는 이어져요
  psql(`update public.econ_day set pick_hr = (public.kst_hour() + 23) % 24 where uid = '${K.A}' and day = public.kst_day()`);
  const ph = call(K.A, 'econ_status'), p1 = call(K.A, 'pick_coin', 0), ph2 = call(K.A, 'econ_status');
  ok(ph.picks === 0 && p1.ok && p1.picks === 1 && ph2.picks === 1 && ph2.pick_cnt === 2 && ph2.pick_hr === p1.pick_hr, '🪙 1시간마다 새 동전 (같은 자리를 또 주워요 · 오늘 주운 수 2)', { ph, p1, ph2 });
  // 일거리: 하기 전엔 못 받고 · 하면 받고 · 한 번만
  const q0 = s0.quests[0];
  const notyet = q0.id === 'attend' ? null : call(K.N, 'quest_claim', q0.id);
  ok(notyet === null || notyet.err === 'todo', '다 하기 전엔 못 받아요', notyet);
  psql(`update public.econ_day set visits = 10, gave = 10, picks = 255 where uid = '${K.N}' and day = public.kst_day();
    update public.wallets set attend_day = public.kst_day() where uid = '${K.N}';
    insert into public.runs (uid, game, done) select '${K.N}', g, true from unnest(array['parcel','recycle','cats','parcel']) g;`);
  const dc = coinsOf(K.N); let got = 0, okAll = true;
  s0.quests.forEach(q => { const c = call(K.N, 'quest_claim', q.id); if (!c.ok || c.got !== q.coin) okAll = false; got += c.got || 0; });
  ok(okAll && coinsOf(K.N) === dc + got && s0.quests.every(q => call(K.N, 'quest_claim', q.id).err === 'done'), '다 하면 받아요 · 한 번만 (+' + got + ')');
  const other = ECON.quests.find(q => !s0.quests.some(x => x.id === q.id));
  ok(call(K.N, 'quest_claim', other.id).err === 'quest' && call(K.N, 'quest_claim', 'nope').err === 'quest', '오늘 일거리가 아니면 못 받아요');
  const s1 = es(K.N);
  ok(s1.quests.every(q => q.claimed && q.n === q.need), '현황에 받은 표시');
}

section('💰 되팔기 · 🏪 장터 (주민끼리 거래)');
{
  setCoins(K.F, 3000);
  ['xtree', 'xtree', 'gifts', 'gifts', 'gifts'].forEach(k => buy(K.F, k));
  const fc = coinsOf(K.F), sl = call(K.F, 'sell_item', 'xtree');
  ok(sl.ok && sl.got === sellPrice(priceOf('xtree')) && sl.n === 1 && coinsOf(K.F) === fc + sl.got, '되팔기 → 산 값의 ' + ECON.sell + '%', sl);
  unslow();
  ok(saveHouse(K.F, 'carol', R2(1, [it('xtree', 'main', 0, 0)])).ok, '캐롤이 트리를 집에 놓고 저장');
  ok(call(K.F, 'sell_item', 'xtree').err === 'used' && call(K.F, 'market_list', 'xtree', 120).err === 'used', '집에 놓인 건 못 팔고 장터에도 못 올려요');
  ok(call(K.F, 'sell_item', 'laptop').err === 'item' && call(K.A, 'sell_item', 'gifts').err === 'used', '안 파는 것 · 안 가진 것 불가');
  const [lo, hi] = marketRange(priceOf('gifts'));
  const bad1 = call(K.F, 'market_list', 'gifts', lo - 1), bad2 = call(K.F, 'market_list', 'gifts', hi + 1);
  ok(bad1.err === 'price' && bad2.err === 'price' && bad1.min === lo && bad1.max === hi, '값은 상점 값의 ' + ECON.market.min + '~' + ECON.market.max + '% (' + lo + '~' + hi + ')', bad1);
  const m1 = call(K.F, 'market_list', 'gifts', hi), m2 = call(K.F, 'market_list', 'gifts', lo);
  ok(m1.ok && m2.ok && one(`select n from public.bag where uid = '${K.F}' and item = 'gifts'`) == 1, '올리면 가방에서 빠져서 맡겨져요');
  const br = one("select public.market_browse()::text", 'anon');
  const keys = [...new Set(br.list.flatMap(x => Object.keys(x)))].sort().join(',');
  ok(br.ok && br.list.length === 2 && br.list[0].price === lo && br.list[0].nick === '캐롤' && br.list[0].v === true && keys === 'animal,color,ends,id,item,mine,nick,pid,price,v' && !JSON.stringify(br).includes('carol'),
    '장터 구경은 누구나 · 싼 순 · 닉네임·캐릭터·✅만 (uid·인스타 아이디 없음)', keys);
  setCoins(K.A, 100);
  const fb = coinsOf(K.F), b1 = call(K.A, 'market_buy', m1.id);
  ok(b1.ok && b1.coins === 100 - hi && coinsOf(K.F) === fb + marketNet(hi) && one(`select n from public.bag where uid = '${K.A}' and item = 'gifts'`) == 1,
    '사면 산 사람 가방으로 · 판 사람은 수수료 ' + ECON.market.fee + '% 빼고 (' + marketNet(hi) + ')', b1);
  ok(call(K.N, 'market_buy', m1.id).err === 'sold' && call(K.F, 'market_buy', m2.id).err === 'mine', '팔린 것 · 내 물건은 못 사요');
  setCoins(K.N, 5);
  ok(call(K.N, 'market_buy', m2.id).err === 'coins', '코인이 모자라면 못 사요');
  ok(call(K.F, 'market_cancel', m2.id).ok && call(K.F, 'market_cancel', m2.id).err === 'sold' && call(K.A, 'market_cancel', m1.id).err === 'gone' && one(`select n from public.bag where uid = '${K.F}' and item = 'gifts'`) == 2, '내리기 → 내 가방으로 (남의 것은 못 내려요)');
  psql(`insert into public.market (seller, item, price, ends) select '${K.F}', 'gifts', 30, now() + interval '1 day' from generate_series(1, ${ECON.market.maxList})`);
  ok(call(K.F, 'market_list', 'gifts', 30).err === 'full', '한 사람 ' + ECON.market.maxList + '개까지');
  psql(`update public.market set ends = now() - interval '1 second' where seller = '${K.F}' and sold_at is null and not back and id = (select min(id) from public.market where seller = '${K.F}' and sold_at is null and not back)`);
  const exp = one(`select min(id) from public.market where seller = '${K.F}' and ends <= now() and not back and sold_at is null`);
  ok(call(K.A, 'market_buy', +exp).err === 'gone' && !one("select public.market_browse('gifts')::text", 'anon').list.some(x => x.id === +exp), '기한이 지난 건 못 사고 안 보여요');
  psql(`update public.bag set n = 2 where uid = '${K.F}' and item = 'gifts'`);
  const mine = call(K.F, 'market_mine');
  ok(mine.ok && mine.returned === 1 && one(`select n from public.bag where uid = '${K.F}' and item = 'gifts'`) == 3 && mine.list.some(x => x.sold && x.net === marketNet(hi)), '내 장터를 열면 기한 지난 건 가방으로 · 팔린 건 받은 코인 표시', mine.returned);
  psql(`update public.profiles set flagged_at = now() where uid = '${K.F}'`);
  const open1 = one(`select min(id) from public.market where seller = '${K.F}' and sold_at is null and not back and ends > now()`);
  ok(!one("select public.market_browse()::text", 'anon').list.length && call(K.A, 'market_buy', +open1).err === 'gone', '신고로 숨겨진 계정의 물건은 안 보이고 못 사요');
  psql(`update public.profiles set flagged_at = null where uid = '${K.F}'`);
  psql(`update public.econ_day set buys = ${ECON.market.buysPerDay} where uid = '${K.A}' and day = public.kst_day()`);
  ok(call(K.A, 'market_buy', +open1).err === 'max', '하루 ' + ECON.market.buysPerDay + '번까지 사요');
  ok(/permission denied/.test(fails(`update public.market set price = 1`, K.F)) && /permission denied/.test(fails(`insert into public.market (seller, item, price, ends) values ('${K.F}', 'xtree', 1, now())`, K.F)), '장터 표에 직접 못 써요');
}

section('🎰 행운 오락실 — 한도 · 끄기 · 결과는 서버가');
{
  setCoins(K.A, 1000);
  const a0 = one('select public.arcade_set()::text', 'anon');
  ok(a0.on === ECON.arcade.on && a0.min === ECON.arcade.minBet && a0.max === ECON.arcade.maxBet && a0.day === ECON.arcade.dayBet && a0.plays === ECON.arcade.dayPlays, '처음 설정 = js/econ-rules.js (누구나 볼 수 있어요)', a0);
  const c1 = call(K.A, 'arcade_play', 'coin', 10, 'h');
  ok(c1.ok && (c1.win === 0 || c1.win === 10 * ECON.games.coin.pay / 100) && c1.coins === 1000 - 10 + c1.win && ['h', 't'].includes(c1.result.side) && (c1.win > 0) === (c1.result.side === 'h'), '🪙 동전 앞뒤 → 맞히면 ' + ECON.games.coin.pay / 100 + '배', c1);
  ok(call(K.A, 'arcade_play', 'coin', ECON.arcade.minBet - 1, 'h').err === 'bet' && call(K.A, 'arcade_play', 'coin', ECON.arcade.maxBet + 1, 'h').err === 'bet' && call(K.A, 'arcade_play', 'coin', 10, 'x').err === 'pick' && call(K.A, 'arcade_play', 'poker', 10).err === 'game', '한 판 ' + ECON.arcade.minBet + '~' + ECON.arcade.maxBet + ' · 이상한 값 불가');
  ok(call(K.E === undefined ? K.A : K.A, 'admin_arcade', true, 1, 30, 100000, 1000).err === 'admin', '주민은 오락실 설정을 못 바꿔요');
  const ad = one('select public.admin_arcade(true, 1, 30, 100000, 1000)::text', U.ADM);
  ok(ad.ok && ad.set.day === 100000 && ad.today.plays >= 1, '관리자: 한도 바꾸기 + 오늘 통계', ad.today);
  setCoins(K.A, 100000);
  const runMany = (g, n, bet) => psql(`set role authenticated; set request.jwt.claims to '{"sub":"${K.A}","role":"authenticated"}'; select public.arcade_play('${g}', ${bet})::text from generate_series(1, ${n});`, 'super').out.split('\n').filter(Boolean).map(x => JSON.parse(x));
  const c0 = coinsOf(K.A), slots = runMany('slot', 300, 10), wheels = runMany('wheel', 200, 10);
  const pay = Object.fromEntries(ECON.games.slot.table.map(([, p, k]) => [k, p]));
  const slotOK = slots.every(r => {
    if (!r.ok) return false;
    const [a, b, c] = r.result.reels, k = r.result.kind, n = new Set([a, b, c]).size;
    const shape = k === 'jack' ? a === '👑' && n === 1 : k === 'three' ? n === 1 && a !== '👑' : k === 'two' ? n === 2 : n === 3;
    return shape && r.win === Math.floor(10 * (pay[k] || 0) / 100) && ECON.games.slot.icons.includes(a);
  });
  ok(slotOK, '🎰 슬롯 300판: 그림 모양과 받은 코인이 표와 같아요 (👑 셋 · 같은 셋 · 같은 둘 · 꽝)', slots.find(r => !r.ok) || slots.slice(0, 2));
  ok(wheels.every(r => r.ok && r.result.slot >= 0 && r.result.slot < 8 && r.win === Math.floor(10 * ECON.games.wheel.slots[r.result.slot] / 100)), '🎡 룰렛 200판: 멈춘 칸 = 받은 코인');
  const spent = [...slots, ...wheels].reduce((a, r) => a + r.bet - r.win, 0);
  ok(coinsOf(K.A) === c0 - spent, '코인 = 처음 - 건 코인 + 받은 코인 (500판 합계 ' + (spent >= 0 ? '−' : '+') + Math.abs(spent) + ')');
  const rtpSlot = ECON.games.slot.table.reduce((a, [n, p]) => a + n / 1000 * p / 100, 0), rtpWheel = ECON.games.wheel.slots.reduce((a, x) => a + x, 0) / ECON.games.wheel.slots.length / 100;
  ok(rtpSlot < 1 && rtpWheel < 1 && ECON.games.coin.pay < 200, '평균하면 조금씩 잃어요 (돌려받는 비율 슬롯 ' + Math.round(rtpSlot * 1000) / 10 + '% · 룰렛 ' + Math.round(rtpWheel * 1000) / 10 + '% · 동전 ' + ECON.games.coin.pay / 2 + '%)');
  // 2026-12-08: 하루 한도 없음 (0 = 없음) — 오늘 100만 코인·1만 판을 걸었어도 또 할 수 있어요 · 한 판 한도는 그대로
  one(`select public.admin_arcade(true, ${ECON.arcade.minBet}, ${ECON.arcade.maxBet}, 0, 0)::text`, U.ADM);
  setCoins(K.A, 1000);
  psql(`update public.econ_day set bet = 1000000, plays = 10000 where uid = '${K.A}' and day = public.kst_day()`);
  const u1 = call(K.A, 'arcade_play', 'coin', ECON.arcade.maxBet, 'h');
  ok(ECON.arcade.dayBet === 0 && ECON.arcade.dayPlays === 0 && u1.ok && u1.plays === 10001 && u1.used === 1000000 + ECON.arcade.maxBet && call(K.A, 'arcade_play', 'coin', ECON.arcade.maxBet + 1, 'h').err === 'bet',
    '하루 한도 없음 (오늘 100만 코인·1만 판 뒤에도 또) · 한 판 ' + ECON.arcade.maxBet + '까지는 그대로', u1);
  one('select public.admin_arcade(true, 5, 30, 30, 1000)::text', U.ADM);
  psql(`update public.econ_day set bet = 0, plays = 0 where uid = '${K.A}' and day = public.kst_day()`);
  const d1 = call(K.A, 'arcade_play', 'coin', 20, 'h'), d2 = call(K.A, 'arcade_play', 'coin', 20, 't');
  ok(d1.ok && d2.err === 'day' && d2.left === 10, '하루 건 코인 한도 (30) → 넘으면 못 해요 · 남은 만큼 알려 줘요', d2);
  one('select public.admin_arcade(true, 5, 30, 1000, 1)::text', U.ADM);
  ok(call(K.A, 'arcade_play', 'coin', 5, 'h').err === 'plays', '하루 판 수 한도');
  one('select public.admin_arcade(false)::text', U.ADM);
  ok(call(K.A, 'arcade_play', 'coin', 5, 'h').err === 'off' && one('select public.arcade_set()::text', 'anon').on === false && es(K.A).arcade.on === false, '관리자가 끄면 아무도 못 해요');
  one(`select public.admin_arcade(true, ${ECON.arcade.minBet}, ${ECON.arcade.maxBet}, ${ECON.arcade.dayBet}, ${ECON.arcade.dayPlays})::text`, U.ADM);
  setCoins(K.N, ECON.arcade.minBet - 1);
  ok(call(K.N, 'arcade_play', 'wheel', ECON.arcade.minBet).err === 'coins', '코인이 모자라면 못 해요');
  // 예전 기본 한도(5·30·300·40) 그대로인 서버 → 004 다시 붙이면 새 기본값으로 (관리자가 바꾼 값은 아래 '다시 붙여넣기'에서 그대로인지 봐요)
  one('select public.admin_arcade(true, 5, 30, 300, 40)::text', U.ADM);
  psql(ECO);
  const nw = one('select public.arcade_set()::text', 'anon');
  ok(nw.min === ECON.arcade.minBet && nw.max === ECON.arcade.maxBet && nw.day === ECON.arcade.dayBet && nw.plays === ECON.arcade.dayPlays, '예전 기본 한도 → 새 기본 한도 (' + ECON.arcade.minBet + '~' + ECON.arcade.maxBet + ' · 하루 ' + ECON.arcade.dayBet + ')', nw);
  // 2026-12-07 기본(하루 1,000 · 60판) 그대로인 서버 → 004 다시 붙이면 한 번만 0(한도 없음)으로 · 그 뒤 관리자가 다시 건 1,000·60은 그대로
  one(`select public.admin_arcade(true, ${ECON.arcade.minBet}, ${ECON.arcade.maxBet}, 1000, 60)::text`, U.ADM);
  psql('update public.app_settings set arcade_v = 0 where id = 1', 'super');
  psql(ECO);
  const nl = one('select public.arcade_set()::text', 'anon');
  one(`select public.admin_arcade(true, ${ECON.arcade.minBet}, ${ECON.arcade.maxBet}, 1000, 60)::text`, U.ADM);
  psql(ECO);
  const kept = one('select public.arcade_set()::text', 'anon');
  ok(nl.day === 0 && nl.plays === 0 && kept.day === 1000 && kept.plays === 60, '예전 하루 한도(1,000·60판) → 0(한도 없음) 한 번만 · 관리자가 다시 걸면 그대로', { nl, kept });
  one(`select public.admin_arcade(true, ${ECON.arcade.minBet}, ${ECON.arcade.maxBet}, ${ECON.arcade.dayBet}, ${ECON.arcade.dayPlays})::text`, U.ADM);
  ok(/permission denied/.test(fails('select * from public.arcade_log', K.A)), '오락실 기록은 브라우저가 못 읽어요');
}

/* =====================================================================================================
   5부: 005_trade.sql — 🤝 주민끼리 거래 제안 · 🎁 관리사무소 선물 (관리자 코인 주기)
   ===================================================================================================== */
const TRADE = readFileSync(join(root, 'supabase', '005_trade.sql'), 'utf8');
const pidOf = uid => one(`select pid from public.profiles where uid = '${uid}'`);
const jl = o => lit(JSON.stringify(o)) + '::jsonb';
const offer = (who, pid, give, want) => one(`select public.trade_offer(${lit(pid)}, ${jl(give)}, ${jl(want)})::text`, who);
const bagOf = uid => one(`select coalesce(json_object_agg(item, n), '{}')::text from public.bag where uid = '${uid}'`);
const setBag = (uid, o) => psql(`delete from public.bag where uid = '${uid}'; ` + Object.entries(o).map(([k, n]) => `insert into public.bag (uid, item, n) values ('${uid}', ${lit(k)}, ${n});`).join(' '));
const priceK = k => (SHOP.find(x => x.key === k) || {}).price || 0;

section('005_trade.sql 올리기');
{
  psql(TRADE); ok(true, '005_trade.sql 올리기');
  psql(TRADE); ok(true, '다시 붙여넣어도 오류 없음 (두 번째)');
  ok(['trades', 'coin_gifts'].every(t => /permission denied/.test(fails(`select * from public.${t}`, K.A)) && /permission denied/.test(fails(`select * from public.${t}`, 'anon'))), '거래·선물 표는 브라우저가 직접 못 읽어요 (함수로만)');
  ok(/permission denied/.test(fails("select public.trade_offer('x', '{}', '{}')", 'anon')) && /permission denied/.test(fails('select public.gift_claim()', 'anon')), '로그인 안 하면 거래·선물 불가');
  ok(one(`select public.trade_bag(${lit(pidOf(K.F))})::text`, '~' + K.A).err === 'login', '익명 로그인은 거래 못 해요');
  // 브라우저(tradeCheck) = 서버(trade_check) — 무작위 120가지
  let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const side = () => { const o = { items: {}, coins: [0, 0, 10, 50, 300, 2500][rnd(6)] }; for (let i = rnd(4); i > 0; i--) { const k = SHOP[rnd(SHOP.length)].key; o.items[k] = (o.items[k] || 0) + 1 + rnd(2); } return o; };
  let same = 0; const bad = [];
  for (let i = 0; i < 120; i++) {
    const g = side(), w = side(), js = tradeCheck(g, w, priceK), sv = one(`select coalesce(public.trade_check(${jl(g)}, ${jl(w)}), 'null')`, K.A);
    if ((js || 'null') === (sv === null ? 'null' : sv)) same++; else bad.push({ g, w, js, sv });   // one() 은 'null' 글자를 null 로 읽어요
  }
  ok(same === 120, '거래 규칙: 브라우저와 서버가 같은 답 (무작위 120가지)', bad[0]);
  ok(one(`select public.trade_check(${jl({ items: { xtree: 1 }, hack: 1 })}, ${jl({ coins: 100 })})`, K.A) === 'shape' && one(`select public.trade_check(${jl({ items: { nope: 1 } })}, ${jl({ coins: 5 })})`, K.A) === 'item'
    && one(`select public.trade_check(${jl({ items: { xtree: 1.5 } })}, ${jl({ coins: 100 })})`, K.A) === 'item' && one(`select public.trade_check(${jl({ items: { xtree: 1 }, coins: -5 })}, ${jl({ coins: 100 })})`, K.A) === 'coins',
    '이상한 모양 · 없는 아이템 · 소수 · 음수 불가');
}

section('🤝 거래 제안 — 보내기 · 수락 · 거절 · 취소 · 한도');
{
  psql(`update public.profiles set flagged_at = null, suspended_until = null where uid in ('${K.A}', '${K.F}', '${K.N}')`);
  psql(`delete from public.market where seller in ('${K.A}', '${K.F}')`);
  setCoins(K.A, 1000); setCoins(K.F, 1000);
  setBag(K.A, { xtree: 1 }); setBag(K.F, { gifts: 2, cocoa: 1 });
  unslow(); saveHouse(K.F, 'carol', R2(1, []));   // 캐롤 집은 비워 두고 시작
  const pF = pidOf(K.F), pA = pidOf(K.A);
  const tb = one(`select public.trade_bag(${lit(pF)})::text`, K.A);
  ok(tb.ok && tb.theirs.gifts === 2 && tb.mine.xtree === 1 && tb.coins === 1000 && tb.who.nick === '캐롤' && tb.who.v === true && !JSON.stringify(tb).includes(K.F), '상대 가방 + 내 가방 (uid 는 안 보여요)', tb);
  ok(offer(K.A, pA, { items: { xtree: 1 } }, { items: { gifts: 1 } }).err === 'self' && offer(K.A, 'nobody', { items: { xtree: 1 } }, { coins: 100 }).err === 'who', '나 자신 · 없는 사람 불가');
  ok(offer(K.A, pF, { items: { xtree: 1 } }, { items: { gifts: 1 } }).err === 'fair', '한쪽이 너무 많으면 불가 (120 ↔ 30)');
  ok(offer(K.A, pF, { coins: 100 }, { coins: 100 }).err === 'noitem' && offer(K.A, pF, { items: { xtree: 1 } }, {}).err === 'empty', '코인 ↔ 코인 · 빈손 제안 불가 (코인 선물 막기)');
  ok(offer(K.A, pF, { items: { fireplace: 1 } }, { coins: 300 }).err === 'short' && offer(K.A, pF, { items: { xtree: 1 }, coins: 1500 }, { items: { gifts: 2 }, coins: 1500 }).err === 'coins', '없는 물건 · 모자란 코인 불가');
  const o1 = offer(K.A, pF, { items: { xtree: 1 } }, { items: { gifts: 2 }, coins: 40 });
  ok(o1.ok && o1.id, '트리(120) ↔ 선물 상자 2개 + 40코인 (100) 제안', o1);
  ok(offer(K.A, pF, { items: { xtree: 1 } }, { items: { gifts: 2 }, coins: 40 }).err === 'pair', '같은 사람에게는 하나씩');
  const box = one('select public.trade_box()::text', K.F);
  ok(box.ok && box.in.length === 1 && box.in[0].nick === '하늘고양이' && box.in[0].give.items.xtree === 1 && box.in[0].want.coins === 40 && !JSON.stringify(box).includes(K.A), '받은 제안 (닉네임·캐릭터만)', box.in[0]);
  ok(one('select public.econ_news()::text', K.F).trades_in === 1, '알림: 받은 제안 1');
  ok(call(K.N, 'trade_accept', +o1.id).err === 'gone' && call(K.N, 'trade_reject', +o1.id).err === 'gone', '다른 사람은 수락·거절 못 해요');
  // 보낸 사람이 그새 물건을 없앴으면
  setBag(K.A, {});
  ok(call(K.F, 'trade_accept', +o1.id).err === 'their' && one(`select status || ':' || why from public.trades where id = ${+o1.id}`) === 'gone:short', '보낸 사람 물건이 없어졌으면 → 없어진 제안');
  setBag(K.A, { xtree: 1 });
  const o2 = offer(K.A, pF, { items: { xtree: 1 } }, { items: { gifts: 2 }, coins: 40 });
  const ac = call(K.F, 'trade_accept', +o2.id);
  ok(ac.ok && ac.coins === 960 && coinsOf(K.A) === 1040 && bagOf(K.F).xtree === 1 && !bagOf(K.F).gifts && bagOf(K.A).gifts === 2 && !bagOf(K.A).xtree, '수락 → 한 번에 바뀌어요 (물건 · 코인)', { ac, a: bagOf(K.A), f: bagOf(K.F) });
  ok(call(K.F, 'trade_accept', +o2.id).err === 'done', '두 번 수락 불가');
  const ob = one('select public.trade_box()::text', K.A);
  ok(ob.out[0].status === 'done' && ob.out[0].new === true && one('select public.trade_box()::text', K.A).out[0].new === false, '보낸 사람: 끝난 거래가 한 번만 \'새로\' 떠요');
  const o3 = offer(K.A, pF, { items: { gifts: 1 } }, { coins: 20 });
  ok(o3.ok && call(K.F, 'trade_reject', +o3.id).ok && one(`select status from public.trades where id = ${+o3.id}`) === 'no', '거절');
  const o4 = offer(K.A, pF, { items: { gifts: 1 } }, { coins: 25 });
  setCoins(K.F, 10);
  ok(call(K.F, 'trade_accept', +o4.id).err === 'coins' && one(`select status from public.trades where id = ${+o4.id}`) === 'open', '받는 사람 코인이 모자라면 → 수락 안 되고 제안은 그대로');
  ok(call(K.A, 'trade_cancel', +o4.id).ok && call(K.F, 'trade_accept', +o4.id).err === 'done', '보낸 사람이 취소하면 수락 불가');
  setCoins(K.F, 1000);
  setBag(K.F, { gifts: 5, xtree: 1 });
  const o5 = offer(K.A, pF, { items: { gifts: 1 } }, { coins: 20 });
  ok(call(K.F, 'trade_accept', +o5.id).err === 'cap', '가방이 꽉 차면 (선물 상자 5개) 못 받아요');
  call(K.A, 'trade_cancel', +o5.id);
  // 꾸민 집에 놓인 물건은 못 내놓아요 (캐롤 = ✅ carol)
  unslow(); ok(saveHouse(K.F, 'carol', R2(1, [it('xtree', 'main', 0, 0)])).ok, '캐롤이 트리를 집에 놓고 저장');
  ok(offer(K.F, pA, { items: { xtree: 1 } }, { items: { gifts: 2 }, coins: 60 }).err === 'short', '꾸민 집에 놓인 물건은 못 내놓아요');
  unslow(); saveHouse(K.F, 'carol', R2(1, []));
  // 한도
  psql(`insert into public.trades (from_uid, to_uid, give, want, ends) select '${K.A}', '${K.N}', '{}', '{}', now() + interval '1 day' from generate_series(1, ${ECON.trade.open})`);
  ok(offer(K.A, pF, { items: { gifts: 1 } }, { coins: 20 }).err === 'full', '동시에 ' + ECON.trade.open + '개까지');
  psql(`delete from public.trades where from_uid = '${K.A}' and to_uid = '${K.N}'`);
  psql(`insert into public.trades (from_uid, to_uid, give, want, ends, status) select '${K.A}', '${K.N}', '{}', '{}', now(), 'cancel' from generate_series(1, ${ECON.trade.sendPerDay})`);
  ok(offer(K.A, pF, { items: { gifts: 1 } }, { coins: 20 }).err === 'many', '하루 ' + ECON.trade.sendPerDay + '번 보내기까지');
  psql(`delete from public.trades where from_uid = '${K.A}' and to_uid = '${K.N}'`);
  const o6 = offer(K.A, pF, { items: { gifts: 1 } }, { coins: 20 });
  psql(`insert into public.trades (from_uid, to_uid, give, want, ends, status, done_at) select '${K.F}', '${K.N}', '{}', '{}', now(), 'done', now() from generate_series(1, ${ECON.trade.perDay})`);
  ok(call(K.F, 'trade_accept', +o6.id).err === 'max', '하루 ' + ECON.trade.perDay + '번 거래까지 (두 사람 다)');
  psql(`delete from public.trades where from_uid = '${K.F}' and to_uid = '${K.N}'`);
  psql(`update public.trades set ends = now() - interval '1 minute' where id = ${+o6.id}`);
  ok(one('select public.trade_box()::text', K.F).in.length === 0 && one(`select status || ':' || why from public.trades where id = ${+o6.id}`) === 'gone:time', '24시간이 지나면 없어져요');
  const o7 = offer(K.A, pF, { items: { gifts: 1 } }, { coins: 20 });
  psql(`update public.profiles set flagged_at = now() where uid = '${K.A}'`);
  ok(one('select public.trade_box()::text', K.F).in.length === 0 && call(K.F, 'trade_accept', +o7.id).err === 'gone' && offer(K.F, pA, { items: { gifts: 1 } }, { coins: 20 }).err === 'who', '신고로 숨겨진 계정과는 거래 안 돼요');
  psql(`update public.profiles set flagged_at = null where uid = '${K.A}'`);
  call(K.A, 'trade_cancel', +o7.id);
}

section('🎁 관리사무소 선물 — 관리자가 코인 주기');
{
  setCoins(K.A, 100);
  ok(call(K.A, 'admin_give', K.F, 500, '이벤트').err === 'admin' && call(K.A, 'admin_give_all', 500, '이벤트', false).err === 'admin', '주민은 코인을 못 줘요');
  ok(one(`select public.admin_give('${K.A}', 0, 'x')::text`, U.ADM).err === 'amount' && one(`select public.admin_give('${K.A}', ${ECON.gift.max + 1}, 'x')::text`, U.ADM).err === 'amount', '0 이하 · ' + ECON.gift.max + ' 넘게는 못 줘요');
  const g1 = one(`select public.admin_give('${K.A}', 500, ${lit('이벤트 1등 축하해요!\n' + 'ㅋ'.repeat(50))})::text`, U.ADM);
  const n1 = one('select public.econ_news()::text', K.A);
  ok(g1.ok && n1.gifts.length === 1 && n1.gifts[0].amount === 500 && n1.gifts[0].reason.length <= ECON.gift.reasonMax && !n1.gifts[0].reason.includes('\n'), '한 사람에게 → 선물함에 (이유는 ' + ECON.gift.reasonMax + '자 · 줄바꿈 없음)', n1.gifts[0]);
  ok(coinsOf(K.A) === 100, '받기 전엔 코인이 그대로');
  const c1 = call(K.A, 'gift_claim', null);
  ok(c1.ok && c1.got === 500 && c1.coins === 600 && coinsOf(K.A) === 600 && call(K.A, 'gift_claim', null).err === 'gone', '받기 → +500 · 두 번은 안 돼요', c1);
  const vis = +one('select count(*) from public.profiles p where public.rank_visible(p)'), ver = +one('select count(*) from public.profiles p where public.rank_visible(p) and exists (select 1 from public.owners o where o.uid = p.uid and o.handle is not null)');
  const all = one(`select public.admin_give_all(100, '모두에게', false)::text`, U.ADM), vo = one(`select public.admin_give_all(50, '주민만', true)::text`, U.ADM);
  ok(all.ok && all.n === vis && vo.ok && vo.n === ver && ver < vis, '모두에게 (' + vis + '명) · ✅ 주민만 (' + ver + '명)', { all, vo });
  const fNews = one('select public.econ_news()::text', K.F);
  ok(fNews.gifts.length === 2 && call(K.F, 'gift_claim', +fNews.gifts[0].id).got === 100 && one('select public.econ_news()::text', K.F).gifts.length === 1, '하나씩 받기도 돼요');
  const ag = one('select public.admin_gifts()::text', U.ADM);
  ok(ag.ok && ag.gifts.length >= 3 && ag.gifts.some(x => x.n === vis && x.reason === '모두에게') && ag.gifts.some(x => x.n === 1 && x.nick === '하늘고양이') && ag.trades.length >= 1 && ag.trades[0].from_nick === '하늘고양이',
    '관리자: 보낸 선물 묶음 · 최근 거래 (지켜보기)', ag.gifts[0]);
  ok(call(K.A, 'admin_gifts').err === 'admin', '주민은 선물·거래 목록을 못 봐요');
}

/* =====================================================================================================
   6부: 006_office.sql — 🔑 관리사무소장실 꾸미기 (관리자만)
   ===================================================================================================== */
const OFFICE = readFileSync(join(root, 'supabase', '006_office.sql'), 'utf8');
section('🔑 관리사무소장실 꾸미기 (006_office.sql)');
{
  psql(OFFICE); psql(OFFICE); ok(true, '006_office.sql 올리기 (두 번 붙여도 괜찮아요)');
  const room = { v: 1, paper: 'stripe', wall: 'green', floor: 'tile', floorc: 'brown', rug: 'round', rugc: 'indigo', bed: 'indigo', curtain: 'gold', fairy: true, fairyc: 'gold', lamp: 'warm', win: 'star', winc: 'gold', props: [] };
  ok(/permission denied/.test(fails(`select public.office_save(${jl(room)})`, 'anon')), '로그인 안 하면 못 불러요');
  ok(one(`select public.office_save(${jl(room)})::text`, K.N).err === 'admin', '관리자가 아니면 못 꾸며요');
  ok(/row-level security|permission denied/.test(fails(`insert into public.rooms (handle, data) values ('lanseon.apt', ${jl(room)})`, K.N)), '주민이 rooms 표에 직접 써도 막혀요');
  const s1 = one(`select public.office_save(${jl(room)})::text`, U.ADM);
  const got = one(`select data::text from public.rooms where handle = 'lanseon.apt'`, 'anon');
  ok(s1.ok && got && got.paper === 'stripe' && got.win === 'star', '관리자가 저장 → 누구나 꾸민 관리사무소장실을 봐요', s1);
  ok(one(`select public.office_save(${jl({ v: 1, paper: 'nope' })})::text`, U.ADM).err === 'shape', '이상한 모양은 거절');
  psql(`update public.rooms set updated_at = now() - interval '5 seconds' where handle = 'lanseon.apt'`);
  const s2 = one(`select public.office_save(null)::text`, U.ADM);
  ok(s2.ok && +one(`select count(*) from public.rooms where handle = 'lanseon.apt'`) === 0, '처음 모양으로 돌리기 (지우기)');
  one(`select public.office_save(${jl(room)})::text`, U.ADM);
}

/* =====================================================================================================
   7부: 007_doorlock.sql — 🔐 집 현관 도어락 (비밀번호)
   ===================================================================================================== */
const DOORSQL = readFileSync(join(root, 'supabase', '007_doorlock.sql'), 'utf8');
section('🔐 집 현관 도어락 (007_doorlock.sql)');
{
  const { doorCodeOk, DOOR } = await import('../js/door-rules.js');
  psql(DOORSQL); psql(DOORSQL); ok(true, '007_doorlock.sql 올리기 (두 번 붙여도 괜찮아요)');
  const codes = ['1234', '4321', '1111', '2580', '1212', '123123', '121212', '000000', '98765', '13579', '12a4', '123', '1234567', '', '0', '2468', '135246', '9012', '0987', '7531', '445566', '3434', '343', '56789', '010101', '102938'];
  const srv = codes.map(c => one(`select coalesce(public.door_code_ok(${lit(c)}), 'ok')`, 'anon'));
  const mism = codes.filter((c, i) => (doorCodeOk(c) || 'ok') !== srv[i]);
  ok(!mism.length && doorCodeOk('2580') === null && doorCodeOk('1234') === 'easy' && doorCodeOk('12a4') === 'shape', '번호 규칙: 게임 = 서버 (' + codes.length + '개 · 4~6자리 숫자 · 쉬운 번호 안 돼요)', mism);
  ok(/permission denied/.test(fails('select * from public.door_locks', 'anon')) && /permission denied/.test(fails('select * from public.door_locks', K.F)) && /permission denied/.test(fails('select * from public.door_tries', K.N)), '도어락 표는 아무도 못 읽어요 (주인도)');
  ok(/permission denied/.test(fails(`select public.door_set('carol', '2580')`, 'anon')) && /permission denied/.test(fails(`select public.door_open('carol', '2580')`, 'anon')), '로그인 안 하면 걸기·열기 못 해요');
  ok(one(`select public.door_state('carol')::text`, 'anon').locked === false, '처음엔 안 잠겨 있어요');
  ok(call(K.N, 'door_set', 'carol', '2580').err === 'owner', '남의 집에는 비밀번호를 못 걸어요');
  ok(call(K.F, 'door_set', 'carol', '1234').err === 'easy' && call(K.F, 'door_set', 'carol', '25a0').err === 'shape', '쉬운 번호 · 이상한 모양은 거절');
  const st = call(K.F, 'door_set', 'carol', '2580');
  const row = one(`select json_build_object('h', hash, 's', salt)::text from public.door_locks where handle = 'carol'`);
  ok(st.ok && st.locked && row.h.length === 64 && row.h !== '2580' && !!row.s, '주인이 걸기 → 번호는 섞어서(해시) 저장', st);
  const sa = one(`select public.door_state('carol')::text`, 'anon'), sf = one(`select public.door_state('carol')::text`, K.F);
  ok(sa.locked && !sa.mine && sf.locked && sf.mine && JSON.stringify(sa).indexOf('2580') < 0, '현관 상태: 잠김 · 주인인지만 (번호는 안 알려 줘요)', { sa, sf });
  ok(call(K.F, 'door_open', 'carol', null).open === true, '주인은 번호 없이 열려요');
  const w1 = call(K.N, 'door_open', 'carol', '1111');
  ok(!w1.ok && w1.err === 'wrong' && w1.left === DOOR.tries - 1, '틀리면 남은 기회', w1);
  for (let i = 0; i < DOOR.tries - 1; i++) call(K.N, 'door_open', 'carol', '000' + i);
  const w2 = call(K.N, 'door_open', 'carol', '2580');
  ok(w2.err === 'wait' && w2.sec > 0 && w2.sec <= DOOR.triesMin * 60, DOOR.tries + '번 틀리면 ' + DOOR.triesMin + '분 기다리기 (맞는 번호여도)', w2);
  psql(`update public.door_tries set since = now() - interval '11 minutes' where handle = 'carol'`);
  const o1 = call(K.N, 'door_open', 'carol', '2580');
  ok(o1.ok && o1.open, '10분 지나면 다시 · 맞으면 열려요', o1);
  psql(`update public.door_fails set n = ${DOOR.houseTries} where handle = 'carol'`);
  ok(call(K.E, 'door_open', 'carol', '2580').err === 'wait', '한 집에 모두 합쳐 ' + DOOR.houseTries + '번 틀리면 한 시간 쉬기 (여러 계정으로 맞히기 막기)');
  ok(call(K.F, 'door_open', 'carol', null).open === true, '그래도 주인은 열려요');
  psql(`update public.door_fails set since = now() - interval '61 minutes' where handle = 'carol'`);
  ok(call(K.E, 'door_open', 'carol', '2580').open === true, '한 시간 지나면 다시');
  ok(call(K.N, 'door_open', 'nobody_here', '1111').open === true, '안 잠긴 집은 그냥 열려요');
  const un = call(K.F, 'door_set', 'carol', null);
  ok(un.ok && !un.locked && one(`select public.door_state('carol')::text`, 'anon').locked === false && +one(`select count(*) from public.door_tries where handle = 'carol'`) === 0, '주인이 풀기 → 기록도 같이 지워요');
  call(K.F, 'door_set', 'carol', '2580');
  ok(call(K.N, 'admin_door_clear', 'carol').err === 'admin', '관리자만 풀어 줄 수 있어요');
  ok(one(`select public.admin_door_clear('carol')::text`, U.ADM).ok && one(`select public.door_state('carol')::text`, 'anon').locked === false, '관리자 → 잠긴 집 풀어 주기 (번호는 못 봐요)');
  call(K.F, 'door_set', 'carol', '2580');
}

section('다시 붙여넣기 (schema → 002 → 003 → 004) · 탈퇴하면 경제 기록도 같이');
{
  const snap = () => one(`select json_build_object('e', (select count(*) from public.econ_day), 'l', (select count(*) from public.room_likes), 'm', (select count(*) from public.market),
    'a', (select count(*) from public.arcade_log), 's', public.arcade_set(), 'w', (select json_agg(coins order by uid) from public.wallets),
    't', (select count(*) from public.trades), 'g', (select count(*) from public.coin_gifts), 'o', (select data from public.rooms where handle = 'lanseon.apt'), 'd', (select json_agg(hash) from public.door_locks))::text`);
  one('select public.admin_arcade(true, 5, 25, 250, 30)::text', U.ADM);
  const before = snap();
  psql(SCHEMA); psql(ACC); psql(COINS); psql(ECO); psql(TRADE); psql(OFFICE); psql(DOORSQL);
  const after = snap();
  ok(JSON.stringify(before) === JSON.stringify(after) && after.s.max === 25, 'schema → 002 → 003 → 004 → 005 → 006 → 007 다시 붙여넣어도 좋아요·장터·오락실 설정·코인·관리사무소장실·도어락 그대로', after.s);
  const ALL = ['all-1.sql', 'all-2.sql'].map(f => readFileSync(join(root, 'supabase', f), 'utf8'));
  ALL.forEach(x => psql(x)); ALL.forEach(x => psql(x));
  ok(JSON.stringify(snap()) === JSON.stringify(before), 'all-1 → all-2 (반씩 둘) 두 번 붙여넣어도 오류 없고 기록 그대로');
  // 처음 만드는 Supabase(빈 DB)에 all-1 → all-2 만 → 표·함수가 파일 7개를 따로 붙인 것과 같아요
  psql('create database fresh');
  const frun = sql => spawnSync('psql', ['-X', '-q', '-At', '-h', sock, '-p', port, '-U', 'postgres', '-d', 'fresh', '-f', '-'], { input: '\\set ON_ERROR_STOP on\n' + sql, encoding: 'utf8' });
  let fr = frun(SUPA); [0, 1].forEach(k => { if (fr.status === 0) fr = frun(ALL[k]); });   // 따로따로 두 번 Run (SQL 창처럼)
  const shape = db => spawnSync('psql', ['-X', '-q', '-At', '-h', sock, '-p', port, '-U', 'postgres', '-d', db, '-c',
    "select (select count(*) from pg_tables where schemaname = 'public') || '/' || (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) || '/' || (select count(*) from pg_policies where schemaname = 'public')"], { encoding: 'utf8' }).stdout.trim();
  ok(fr.status === 0 && shape('fresh') === shape('postgres'), '빈 Supabase에 all-1 → all-2 만 붙여도 표·함수·규칙(RLS)이 똑같아요', { err: fr.stderr.slice(0, 300), fresh: shape('fresh'), main: shape('postgres') });
  ok(one('select public.account_delete()::text', K.A).ok, '하늘고양이 탈퇴');
  const left = one(`select json_build_object('e', (select count(*) from public.econ_day where uid = '${K.A}'), 'l', (select count(*) from public.room_likes where uid = '${K.A}'),
    'v', (select count(*) from public.econ_visits where uid = '${K.A}'), 'a', (select count(*) from public.arcade_log where uid = '${K.A}'))::text`);
  ok(left.e === 0 && left.l === 0 && left.v === 0 && left.a === 0, '탈퇴 → 일거리·좋아요·구경·오락실 기록 모두 지워져요', left);
  ok(+one(`select count(*) from public.trades where from_uid = '${K.A}' or to_uid = '${K.A}'`) === 0 && +one(`select count(*) from public.coin_gifts where uid = '${K.A}'`) === 0, '탈퇴 → 거래 제안·선물도 지워져요');
  const fdel = one('select public.account_delete()::text', K.F);
  ok(fdel.ok && +one(`select count(*) from public.market where seller = '${K.F}'`) === 0, '판 사람이 탈퇴하면 장터 물건도 지워져요');
}

console.log(`\n${fail ? '❌' : '✅'} DB 시험: 통과 ${pass} · 실패 ${fail}`);
stop();
process.exit(fail ? 1 : 0);
