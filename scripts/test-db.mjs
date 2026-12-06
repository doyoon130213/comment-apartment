// 🧪 supabase/schema.sql 을 진짜 PostgreSQL 에 올려서 RLS(행 보안)·함수를 시험해요
//   · 게임 기록 저장(saves · save_sync): 계정만 · 익명 불가 · 남의 기록 못 봄 · 합치기 규칙이 js/save-data.js 와 같은지
//   · 남의 방 수정 불가 · 인증 없이 채팅 불가 · 금지어 (브라우저 검사와 서버 검사가 똑같은지) · 신고 3명 → 숨김·금지 · 관리자 · 인박스 함수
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

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA = readFileSync(join(root, 'supabase', 'schema.sql'), 'utf8');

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
create table auth.users (id uuid primary key);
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

console.log(`\n${fail ? '❌' : '✅'} DB 시험: 통과 ${pass} · 실패 ${fail}`);
stop();
process.exit(fail ? 1 : 0);
