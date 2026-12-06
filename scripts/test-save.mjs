// 🧪 게임 기록 서버 저장 (js/save-data.js · js/game/save.js) — 브라우저 없이 가짜 서버·가짜 저장소로 시험해요
//   · 로그인 안 함 · 익명 → 서버에 안 올려요 · 계정 로그인 → 이 기기 기록 합치기 · 다른 계정 → 그 계정 기록으로 · 로그아웃 → 비우기
// 사용법: node scripts/test-save.mjs
import { cleanSave, mergeSave, sameSave, emptySave, readSave } from '../js/save-data.js';
import { createCloudSave } from '../js/game/save.js';

let pass = 0, fail = 0;
function ok(cond, name, extra){
  if (cond) { pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
const section = s => console.log('\n■ ' + s);
const wait = ms => new Promise(r => setTimeout(r, ms));

// 가짜 localStorage (ui.js store 와 같은 모양)
function fakeStore(init = {}){
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)])), w = new Set();
  return {
    get(k, d = null){ return m.has(k) ? JSON.parse(m.get(k)) : d; },
    set(k, v){ m.set(k, JSON.stringify(v)); w.forEach(f => f(k, v)); },
    watch(f){ w.add(f); return () => w.delete(f); },
    raw: () => Object.fromEntries([...m].map(([k, v]) => [k, JSON.parse(v)]))
  };
}
// 가짜 서버: 계정마다 기록 하나 (schema.sql save_sync 처럼 합쳐서 돌려줘요)
function fakeNet({ lag = 5 } = {}){
  const db = new Map(), L = new Set();
  const n = {
    user: null, calls: [], down: false,
    onAuth(cb){ L.add(cb); setTimeout(() => cb('INITIAL_SESSION', n.user), 0); return () => L.delete(cb); },
    emit(ev, u){ n.user = u; L.forEach(cb => cb(ev, u)); },
    async saveSync(d){
      n.calls.push(d);
      await wait(lag);
      if (n.down) return { ok: false, err: 'net' };
      if (!n.user || n.user.is_anonymous) return { ok: false, err: 'login' };
      const m = mergeSave(db.get(n.user.id) || {}, d);
      db.set(n.user.id, m);
      return { ok: true, data: m };
    },
    db
  };
  return n;
}
const acct = id => ({ id, is_anonymous: false });
const T1 = 1765000000000, T2 = 1765100000000;
const make = (net, store, ev = []) => createCloudSave({ net, store, delay: 20, retry: 30, warm: () => false, onChange: e => ev.push(e) });

section('기록 모양 · 합치기 (js/save-data.js)');
{
  ok(sameSave(cleanSave({ best: { parcel: 84.9, nope: 3 }, x: 1 }), { best: { parcel: 84 } }), '모르는 칸 버리기 · 점수는 정수로');
  ok(emptySave({}) && emptySave(null) && !emptySave({ best: { cats: 1 } }), '빈 기록 알아보기');
  const m = mergeSave({ best: { parcel: 70 }, clear: { parcel: T2 }, snack: { d: '2026-12-6', i: 1 } }, { best: { parcel: 50, cats: 6 }, clear: { parcel: T1 }, snack: { d: '2026-12-6', i: 7 } });
  ok(m.best.parcel === 70 && m.best.cats === 6 && m.clear.parcel === T1 && m.snack.i === 1, '큰 점수 · 먼저 깬 때 · 같은 날 간식은 서버 쪽', m);
  ok(mergeSave({ snack: { d: '2026-12-9', i: 1 } }, { snack: { d: '2026-12-10', i: 2 } }).snack.i === 2, '간식은 날짜를 숫자로 비교 (12-10 > 12-9)');
  const s = fakeStore({ 'best.parcel': 30, 'stage.clear': { parcel: T1 }, snack: { d: '2026-12-6', i: 4 } });
  ok(sameSave(readSave(s), { best: { parcel: 30 }, clear: { parcel: T1 }, snack: { d: '2026-12-6', i: 4 } }), '이 기기 기록 읽기 (lanseon.best.* · stage.clear · snack)');
}

section('로그인 안 함 · 익명 로그인 → 서버에 안 올려요');
{
  const net = fakeNet(), store = fakeStore({ 'best.parcel': 40 }), ev = [];
  const c = make(net, store, ev);
  await wait(60);
  store.set('best.parcel', 55);
  await wait(80);
  ok(net.calls.length === 0 && !c.active(), '로그인 안 하면 서버를 안 불러요');
  net.emit('SIGNED_IN', { id: 'anon-1', is_anonymous: true });
  store.set('best.recycle', 10);
  await wait(80);
  ok(net.calls.length === 0 && !c.active(), '익명 로그인(인증·수다용)도 안 올려요');
  net.emit('SIGNED_OUT', null);
  await wait(20);
  ok(store.get('best.parcel') === 55 && store.get('best.recycle') === 10 && !ev.some(e => e.kind === 'out'), '익명 로그아웃은 이 기기 기록을 안 지워요');
  c.stop();
}

section('처음 계정 로그인 → 이 기기 기록을 계정에 합쳐요');
{
  const net = fakeNet(), store = fakeStore({ 'best.parcel': 40, 'stage.clear': { parcel: T2 }, snack: { d: '2026-12-6', i: 4 } }), ev = [];
  net.db.set('L', cleanSave({ best: { parcel: 84, recycle: 46 }, clear: { parcel: T1 } }));   // 다른 폰에서 한 기록
  const c = make(net, store, ev);
  await wait(20);
  net.emit('SIGNED_IN', acct('L'));
  await wait(60);
  ok(c.active() && store.get('save.uid') === 'L', '계정 기록으로 표시 (save.uid)');
  ok(store.get('best.parcel') === 84 && store.get('best.recycle') === 46 && store.get('stage.clear').parcel === T1 && store.get('snack').i === 4, '서버 + 이 기기 = 합친 기록', store.raw());
  ok(net.db.get('L').snack && net.db.get('L').snack.i === 4, '이 기기에서 뽑은 간식도 서버로');
  ok(ev.length === 1 && ev[0].kind === 'joined' && ev[0].changed, '화면에 "불러왔어요" (joined)', ev);
  // 게임 한 판 → 조금 뒤 서버로
  const n0 = net.calls.length;
  store.set('best.cats', 7); store.set('stage.clear', { ...store.get('stage.clear'), cats: T2 });
  await wait(15);
  ok(net.calls.length === n0, '바로 안 보내고 잠깐 모아서 (여러 번 바뀌어도 한 번)');
  await wait(60);
  ok(net.calls.length === n0 + 1 && net.db.get('L').best.cats === 7 && net.db.get('L').clear.cats === T2, '새 기록 → 서버에 저장', net.db.get('L'));
  // 페이지를 다시 열어도 (INITIAL_SESSION) 같은 계정이면 조용히
  const ev2 = [], c2 = make(net, store, ev2);
  await wait(60);
  ok(!ev2.some(e => e.kind === 'joined' || e.kind === 'switched'), '다시 열면 알림 없이 이어서', ev2);
  c.stop(); c2.stop();
}

section('기다리는 동안 생긴 기록도 살려요 · 무한 반복 없음');
{
  const net = fakeNet({ lag: 40 }), store = fakeStore({ 'best.parcel': 10 }), ev = [];
  net.user = acct('L');
  const c = make(net, store, ev);
  await wait(10);                       // 첫 동기화가 서버에 가 있는 동안
  store.set('best.parcel', 99);
  await wait(200);
  ok(store.get('best.parcel') === 99 && net.db.get('L').best.parcel === 99, '보내는 사이 깬 기록이 덮이지 않고 서버까지', { local: store.get('best.parcel'), server: net.db.get('L') });
  const n1 = net.calls.length;
  await wait(150);
  ok(net.calls.length === n1 && n1 <= 3, '기록을 받아 적을 때 다시 보내지 않아요 (반복 없음)', n1);
  c.stop();
}

section('다른 계정으로 로그인 → 그 계정 기록으로 바꿔요 (섞지 않아요)');
{
  const net = fakeNet(), store = fakeStore({ 'best.parcel': 84, 'best.recycle': 46, 'save.uid': 'L' }), ev = [];
  net.db.set('L', cleanSave({ best: { parcel: 84, recycle: 46 } }));
  net.db.set('M', cleanSave({ best: { cats: 3 } }));
  net.user = acct('L');
  const c = make(net, store, ev);
  await wait(40);
  net.emit('SIGNED_IN', acct('M'));   // 로그아웃 없이 바로 다른 계정으로
  await wait(60);
  ok(store.get('save.uid') === 'M' && !store.get('best.parcel') && store.get('best.cats') === 3, '이 기기 = M 의 기록', store.raw());
  ok(net.db.get('M').best.parcel === undefined && net.db.get('L').best.parcel === 84, 'L 의 기록이 M 에 안 섞여요');
  ok(ev.some(e => e.kind === 'switched'), '바뀐 걸 알려요 (switched)');
  c.stop();
}

section('로그아웃 → 이 기기에서 계정 기록 비우기 · 다시 로그인하면 돌아와요');
{
  const net = fakeNet(), store = fakeStore({}), ev = [];
  net.user = acct('L');
  net.db.set('L', cleanSave({ best: { parcel: 84 }, clear: { parcel: T1 } }));
  const c = make(net, store, ev);
  await wait(60);
  ok(store.get('best.parcel') === 84, '로그인 상태: 계정 기록이 보여요');
  net.emit('SIGNED_OUT', null);
  await wait(20);
  ok(!store.get('best.parcel') && store.get('save.uid') === null && emptySave(readSave(store)) && ev.some(e => e.kind === 'out'), '로그아웃 → 손님 화면 (같은 폰 쓰는 사람에게 안 보여요)', store.raw());
  const n0 = net.calls.length;
  store.set('best.recycle', 20);
  await wait(60);
  ok(net.calls.length === n0, '로그아웃 뒤 기록은 서버에 안 올려요');
  net.emit('SIGNED_IN', acct('L'));
  await wait(60);
  ok(store.get('best.parcel') === 84 && store.get('best.recycle') === 20 && net.db.get('L').best.recycle === 20, '다시 로그인 → 돌아오고, 그사이 손님 기록도 합쳐요', store.raw());
  c.stop();
}

section('로그인이 끊긴 채로 다시 열면 (세션 만료)');
{
  const net = fakeNet(), store = fakeStore({ 'best.parcel': 84, 'save.uid': 'L' }), ev = [];
  const c = make(net, store, ev);
  await wait(30);
  ok(!store.get('best.parcel') && store.get('save.uid') === null && ev.some(e => e.kind === 'out'), '계정 기록은 서버에 있으니 이 기기에선 비워요', store.raw());
  c.stop();
}

section('서버가 잠깐 안 될 때');
{
  const net = fakeNet(), store = fakeStore({ 'best.parcel': 5 }), ev = [];
  net.user = acct('L'); net.down = true;
  const c = make(net, store, ev);
  await wait(400);
  const n = net.calls.length;
  ok(n >= 2 && n <= 4, '몇 번만 다시 해 보고 멈춰요 (계속 두드리지 않아요)', n);
  ok(store.get('best.parcel') === 5 && store.get('save.uid') === null, '실패해도 이 기기 기록은 그대로');
  net.down = false;
  store.set('best.parcel', 6);
  await wait(80);
  ok(net.db.get('L') && net.db.get('L').best.parcel === 6 && store.get('save.uid') === 'L', '다시 되면 다음 기록 때 올라가요');
  c.stop();
}

section('설정이 없으면 (config.supabase 비어 있음)');
ok(createCloudSave({ net: null, store: fakeStore() }) === null, '서버가 없으면 아무것도 안 해요 (지금처럼 휴대폰에만)');

console.log(`\n${fail ? '❌' : '✅'} 기록 저장 시험: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
