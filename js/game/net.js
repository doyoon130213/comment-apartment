/* 🌐 동네 수다 · 내 방 인증 · 내 방 꾸미기 — 서버(Supabase) 연결
   · config.js 의 supabase: { url, anonKey } 가 있을 때만 켜져요. 비어 있으면 null → 게임은 지금처럼 (버튼도 숨어요)
   · 브라우저에는 anon 키만. 쓰기는 전부 서버 함수(RPC)나 행 보안(RLS)으로만 돼요 (supabase/schema.sql)
   · 로그인 = 익명 로그인 (기기마다 한 사람). 글쓰기·신고·인증·꾸미기할 때 처음 한 번만 해요
   · 계정 로그인(익명이 아닌 Supabase 로그인)을 붙일 땐 net.client() 로 같은 클라이언트를 받아서 로그인하면 돼요
       → 게임 기록 서버 저장(js/game/save.js)이 onAuth 로 알아채고 저절로 이어져요
       → 익명에서 계정으로 바꿀 땐 linkIdentity / updateUser 를 쓰면 uid 가 그대로라 인증(owners)·꾸민 방도 그대로
   · supabase-js 는 vendor/supabase/supabase.js (npm → scripts/vendor.mjs) 를 그때 불러요 (첫 로딩을 느리게 하지 않게)
   · ?mock → 서버 없이 화면만 확인 (가짜 서버: 인증은 6초 뒤 저절로 완료)
       ?mock=me → 이미 인증한 주민으로 (?id= 의 주민, 없으면 첫 주민) · ?mock=me&admin → 관리자까지
       ?mock=night · ?mock=locked · ?mock=banned → 쉬는 시간 · 잠김 · 금지 화면
       ?mock=login → 계정으로 로그인한 상태 (서버에 다른 폰에서 한 기록이 있는 걸로) · GAME.mockAuth(true/false) 로 로그인·로그아웃 */
import { checkChat, oneLine, CHAT } from '../chat-rules.js';
import { checkRoom } from '../room-style.js';
import { cleanSave, mergeSave } from '../save-data.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
const withTimeout = (p, ms, fallback) => Promise.race([p, wait(ms).then(() => fallback)]);
const NET = { ok: false, err: 'net' };
const hNorm = s => String(s == null ? '' : s).toLowerCase().trim().replace(/^@+/, '').replace(/\s+/g, '');
export const HANDLE_RE = /^[a-z0-9._]{1,30}$/;
// 한국 시간 (밤 12시 ~ 아침 7시 쉬는 시간)
export const kstHour = (d = new Date()) => (d.getUTCHours() + 9) % 24;
export const quietNow = (d = new Date()) => { const h = kstHour(d), [a, b] = CHAT.quiet; return a <= b ? h >= a && h < b : h >= a || h < b; };

let libP = null;
function loadLib(){
  if (window.supabase && window.supabase.createClient) return Promise.resolve(window.supabase);
  if (libP) return libP;
  libP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = new URL('../../vendor/supabase/supabase.js', import.meta.url).href;
    s.async = true;
    s.onload = () => (window.supabase && window.supabase.createClient ? res(window.supabase) : rej(new Error('supabase-js')));
    s.onerror = () => { libP = null; rej(new Error('supabase-js')); };
    document.head.appendChild(s);
  });
  return libP;
}

/* 설정을 보고 서버를 골라요: 진짜(Supabase) · 가짜(?mock) · 없음(null) */
export function createNet(cfg, { qs, residents = [], demoOn = false } = {}){
  if (qs && qs.has('mock')) return createMock({ qs, residents });
  const sb = cfg && cfg.supabase;
  const url = sb && String(sb.url || '').trim(), key = sb && String(sb.anonKey || '').trim();
  if (!url || !key || !/^https:\/\//.test(url)) return null;
  if (secretKey(key)) { console.warn('⚠️ config.supabase.anonKey 에 service_role(비밀) 키가 들어 있어요 · 동네 수다·꾸미기를 끄고 원래 게임만 돌아요. anon(public) 키로 바꾸고, 비밀 키는 Supabase에서 새로 만들어 주세요'); return null; }
  return createReal(url.replace(/\/+$/, ''), key, { demoOn });
}
// 브라우저에 넣으면 안 되는 키 (service_role JWT · sb_secret_ 키)인지
export function secretKey(key){
  const k = String(key || '').trim();
  if (/^sb_secret_/i.test(k)) return true;
  const p = k.split('.');
  if (p.length !== 3) return false;
  try { const j = JSON.parse(atob(p[1].replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(p[1].length / 4) * 4, '='))); return j && j.role === 'service_role'; }
  catch (e) { return false; }
}

/* =====================================================================
   진짜 서버 (Supabase)
   ===================================================================== */
function createReal(url, anonKey, { demoOn }){
  let client = null, clientP = null, authP = null;
  const authL = new Set();   // 로그인 상태가 바뀌면 알려 줄 곳 (기록 저장 등)
  const hook = e => { try { const { data } = client.auth.onAuthStateChange((ev, s) => { try { e.cb(ev, s ? s.user : null); } catch (x) { /* */ } }); e.sub = data && data.subscription; } catch (x) { /* */ } };
  function sbc(){
    if (client) return Promise.resolve(client);
    if (!clientP) clientP = loadLib().then(lib => {
      client = lib.createClient(url, anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'lanseon.auth' },
        realtime: { params: { eventsPerSecond: 4 } }
      });
      authL.forEach(hook);
      return client;
    }).catch(e => { clientP = null; throw e; });
    return clientP;
  }
  // 익명 로그인 (이 기기 = 한 사람). 이미 했으면 그대로
  async function auth(){
    const c = await sbc();
    const { data } = await c.auth.getSession();
    if (data && data.session) return data.session.user.id;
    if (!authP) authP = c.auth.signInAnonymously().then(r => { authP = null; if (r.error) throw r.error; return r.data.user.id; }, e => { authP = null; throw e; });
    return authP;
  }
  async function hasSession(){ try { const c = await sbc(); const { data } = await c.auth.getSession(); return !!(data && data.session); } catch (e) { return false; } }
  async function rpc(name, args = {}, needAuth = false){
    try {
      const c = await sbc();
      if (needAuth) await auth();
      const r = await withTimeout(c.rpc(name, args), 12000, { error: { message: 'timeout' } });
      if (r.error) return { ...NET, detail: String(r.error.message || '').slice(0, 80) };
      return r.data;
    } catch (e) { return NET; }
  }
  async function select(q){
    try { const c = await sbc(); const r = await withTimeout(q(c), 10000, { error: { message: 'timeout' } }); return r.error ? null : r.data; } catch (e) { return null; }
  }

  const net = {
    kind: 'real', demo: demoOn,
    // 내 상태: { uid, handle, admin, rules, banned, until, forever, locked }
    async status(){ const s = await rpc('my_status', {}, false); return s && !s.err ? s : { uid: null, locked: false, offline: true }; },
    async ensure(){ try { return await auth(); } catch (e) { return null; } },
    async verified(){ const d = await select(c => c.rpc('verified_handles')); return new Set((d || []).map(x => typeof x === 'string' ? x : (x && (x.verified_handles || x.h || Object.values(x)[0])) || '').filter(Boolean)); },
    /* ---------- ✋ 내 방 인증 ---------- */
    requestVerify: h => rpc('request_verify', { p_handle: hNorm(h) }, true),
    async verifyRow(id){ const d = await select(c => c.from('verify_requests').select('id,status,reason,handle,code,expires_at').eq('id', id).maybeSingle()); return d || null; },
    // 결과를 기다려요: 실시간 + 5초마다 확인 (돌아오면 cb(row)) → 멈추는 함수
    watchVerify(id, cb){
      let stop = false, ch = null, last = '';
      const emit = row => { if (!row || stop) return; const k = row.status + '|' + (row.reason || ''); if (k !== last) { last = k; cb(row); } };
      const poll = async () => { while (!stop) { emit(await net.verifyRow(id)); for (let i = 0; i < 10 && !stop; i++) await wait(500); } };
      sbc().then(c => {
        if (stop) return;
        ch = c.channel('verify-' + id).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'verify_requests', filter: 'id=eq.' + id }, p => emit(p.new)).subscribe();
      }).catch(() => {});
      poll();
      return () => { stop = true; if (ch && client) client.removeChannel(ch); };
    },
    /* ---------- 🎨 꾸민 방 ---------- */
    async room(h){ const d = await select(c => c.from('rooms').select('data').eq('handle', hNorm(h)).maybeSingle()); return d && checkRoom(d.data) ? d.data : null; },
    saveRoom: (h, data) => rpc('save_room', { p_handle: hNorm(h), p_data: data }, true),
    resetRoom: h => rpc('reset_room', { p_handle: hNorm(h) }, true),
    /* ---------- 💬 동네 수다 ---------- */
    async messages(){ const d = await select(c => c.from('chat_messages').select('id,handle,body,created_at').order('id', { ascending: false }).limit(100)); return d ? d.reverse() : null; },
    // 실시간: 새 글 · 숨김 · 잠금 → 멈추는 함수
    subscribe({ onMessage, onHide, onLock }){
      let ch = null, stop = false;
      sbc().then(c => {
        if (stop) return;
        ch = c.channel('chat')
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, p => onMessage && onMessage(p.new))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_hidden' }, p => onHide && p.new && onHide(p.new.id))
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_settings' }, p => onLock && p.new && onLock(!!p.new.locked))
          .subscribe();
      }).catch(() => {});
      return () => { stop = true; if (ch && client) client.removeChannel(ch); };
    },
    acceptRules: () => rpc('accept_chat_rules', {}, true),
    send: text => rpc('send_chat', { p_body: oneLine(text) }, true),
    report: id => rpc('report_chat', { p_id: id }, true),
    /* ---------- 🛠️ 관리자 ---------- */
    admin: {
      overview: () => rpc('admin_overview', {}, true),
      hide: (id, on = true) => rpc('admin_hide', { p_id: id, p_hidden: on }, true),
      del: id => rpc('admin_delete', { p_id: id }, true),
      ban: (h, hours, reason) => rpc('admin_ban', { p_handle: hNorm(h), p_hours: hours || 0, p_reason: reason || null }, true),
      unban: h => rpc('admin_unban', { p_handle: hNorm(h) }, true),
      lock: on => rpc('admin_lock', { p_locked: !!on }, true),
      addWord: (w, kind) => rpc('admin_add_word', { p_word: w, p_kind: kind || 'bad' }, true),
      removeWord: id => rpc('admin_remove_word', { p_id: id }, true)
    },
    /* ---------- 🔑 로그인 · ☁️ 기록 저장 ---------- */
    // 같은 Supabase 클라이언트 (로그인 기능은 이걸로 auth.signIn… · linkIdentity · signOut)
    client: () => sbc(),
    // 로그인 상태가 바뀌면 cb(event, user|null) — 처음엔 INITIAL_SESSION (클라이언트가 만들어질 때) → 멈추는 함수
    onAuth(cb){ const e = { cb, sub: null }; authL.add(e); if (client) hook(e); return () => { authL.delete(e); try { e.sub && e.sub.unsubscribe(); } catch (x) { /* */ } }; },
    // 이 기기 기록을 서버 기록과 합쳐서 돌려받아요 (익명이 아닌 계정만 · 익명을 새로 만들지 않아요)
    saveSync: data => rpc('save_sync', { p_data: cleanSave(data) }, false),
    hasSession
  };
  return net;
}

/* =====================================================================
   가짜 서버 (?mock) — 서버 없이 화면 확인용. 이 창 안에서만 기억해요
   ===================================================================== */
function createMock({ qs, residents }){
  const flags = new Set(String(qs.get('mock') || '').split(/[,\s]+/).filter(Boolean));
  const admin = qs.has('admin') || flags.has('admin');
  const pick = qs.get('id') ? hNorm(qs.get('id')) : null;
  const me0 = (pick && residents.find(r => r.key === pick)) || residents[0] || null;
  // 가짜 서버는 이 탭 안에서만 기억해요 (새로고침해도 같은 기기·같은 기록)
  const ss = { get(k){ try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v){ try { sessionStorage.setItem(k, v); } catch (e) { /* */ } } };
  const uid = ss.get('lanseon.mock.uid') || 'mock-' + Math.random().toString(36).slice(2, 10) + '-0000-4000-8000-' + Date.now().toString(16).slice(-12);
  ss.set('lanseon.mock.uid', uid);
  const S = {
    handle: flags.has('me') && me0 ? me0.key : null, admin, rules: flags.has('me') && !flags.has('rules'), locked: flags.has('locked'),
    ban: flags.has('banned') ? { until: new Date(Date.now() + 20 * 3600e3).toISOString(), forever: false } : null,
    rooms: new Map(), reqs: [], msgs: [], reports: [], bans: new Map(), words: [], lastSend: 0, sent: 0, nextId: 1000
  };
  const night = () => flags.has('night');
  // 🔑 계정 로그인 (?mock=login) · 서버엔 다른 폰에서 한 기록이 있는 걸로
  const authL = new Set();
  const account = () => ({ id: uid, is_anonymous: false });
  S.user = flags.has('login') ? account() : S.handle ? { id: uid, is_anonymous: true } : null;
  let saved = null;
  try { saved = JSON.parse(ss.get('lanseon.mock.save') || 'null'); } catch (e) { /* */ }
  S.save = cleanSave(saved || { best: { parcel: 84, recycle: 46 }, clear: { parcel: Date.now() - 2 * 86400e3 } });
  // 이웃 말 (화면 확인용)
  const lines = ['안녕하세요 302호예요 👋', '오늘 편의점 라면 먹었어요 🍜', '택배 게임 60점 넘었다!!', '길고양이 다섯 마리 다 찾음 ㅋㅋ', '놀이터 언제 생겨요?', '방 꾸미기 재밌어요 🎨', '노을 너무 예쁘다', '헬스장 생기면 같이 운동해요 💪', '다들 저녁 맛있게 드세요', '새로 입주했어요 반가워요 🏠'];
  const who = residents.length ? residents.slice(0, 40) : [{ key: 'neighbor_1' }, { key: 'neighbor_2' }];
  const now0 = Date.now();
  lines.forEach((b, i) => S.msgs.push({ id: ++S.nextId, handle: who[(i * 7 + 3) % who.length].key, body: b, created_at: new Date(now0 - (lines.length - i) * 4.3 * 60e3).toISOString(), hidden: false, reports: 0 }));
  if (admin) {
    const bad = { id: ++S.nextId, handle: who[1 % who.length].key, body: '우리 따로 얘기할래?', created_at: new Date(now0 - 9 * 60e3).toISOString(), hidden: true, hidden_reason: 'reports', reports: 3 };
    S.msgs.splice(4, 0, bad);
    ['dlwldms', 'mint_choco', 'gaeul.ii'].forEach((r, i) => S.reports.push({ id: i + 1, message_id: bad.id, target_handle: bad.handle, body_snip: bad.body, reporter_handle: r, created_at: new Date(now0 - (8 - i) * 60e3).toISOString(), hidden: true }));
    S.reports.push({ id: 9, message_id: S.msgs[7].id, target_handle: S.msgs[7].handle, body_snip: S.msgs[7].body, reporter_handle: null, created_at: new Date(now0 - 3 * 60e3).toISOString(), hidden: false });
    S.msgs[7].reports = 1;
    S.bans.set(bad.handle, { handle: bad.handle, until: new Date(now0 + 23 * 3600e3).toISOString(), forever: false, strikes: 1, reason: '신고 3명' });
    S.words.push({ id: 1, kind: 'bad', word: '바보똥개' });
  }
  const listeners = new Set();
  const emit = (k, v) => listeners.forEach(l => { try { l[k] && l[k](v); } catch (e) { /* */ } });
  const verified = () => new Set([...(S.handle ? [S.handle] : []), ...residents.slice(0, 8).filter(r => r !== me0).slice(0, 5).map(r => r.key)]);   // 이웃 몇 명은 인증한 걸로
  const owns = h => !!S.handle && S.handle === hNorm(h);
  const later = (ms, v) => wait(ms).then(() => v);

  const net = {
    kind: 'mock', demo: false,
    async status(){
      const b = S.ban && (S.ban.forever || new Date(S.ban.until) > new Date()) ? S.ban : null;
      return later(60, { uid, handle: S.handle, admin: S.admin, rules: S.rules, banned: !!b, until: b && !b.forever ? b.until : null, forever: !!(b && b.forever), locked: S.locked });
    },
    ensure: async () => uid,
    verified: async () => later(80, verified()),
    async requestVerify(h){
      h = hNorm(h);
      if (!HANDLE_RE.test(h)) return { ok: false, err: 'handle' };
      if (S.handle === h) return { ok: true, already: true, handle: h };
      const recent = S.reqs.filter(r => Date.now() - r.t < 30 * 60e3);
      if (recent.length >= 3) return { ok: false, err: 'rate', retry_at: new Date(recent[0].t + 30 * 60e3).toISOString() };
      S.reqs.forEach(r => { if (r.status === 'pending') { r.status = 'failed'; r.reason = '새 코드를 받아서 이 코드는 끝났어요'; } });
      const r = { id: ++S.nextId, handle: h, code: String(1000 + Math.floor(Math.random() * 9000)), status: 'pending', reason: null, t: Date.now(), expires_at: new Date(Date.now() + 30 * 60e3).toISOString() };
      if (flags.has('code')) r.code = '4821';
      S.reqs.push(r);
      // 가짜 인스타 확인: 6초 뒤 완료 (?mock=wait 면 기다리기만)
      if (!flags.has('wait')) setTimeout(() => { if (r.status === 'pending') { r.status = 'done'; S.handle = h; } }, 6000);
      return later(300, { ok: true, id: r.id, handle: h, code: r.code, created_at: new Date(r.t).toISOString(), expires_at: r.expires_at });
    },
    async verifyRow(id){ const r = S.reqs.find(q => q.id === id); return r ? { id: r.id, status: r.status, reason: r.reason, handle: r.handle, code: r.code, expires_at: r.expires_at } : null; },
    watchVerify(id, cb){
      let stop = false, last = '';
      (async () => { while (!stop) { const r = await net.verifyRow(id); if (r) { const k = r.status + '|' + r.reason; if (k !== last) { last = k; cb(r); } } await wait(700); } })();
      return () => { stop = true; };
    },
    room: async h => later(120, S.rooms.get(hNorm(h)) || null),
    async saveRoom(h, data){ if (!owns(h)) return { ok: false, err: 'owner' }; if (!checkRoom(data)) return { ok: false, err: 'shape' }; S.rooms.set(hNorm(h), JSON.parse(JSON.stringify(data))); return later(350, { ok: true }); },
    async resetRoom(h){ if (!owns(h)) return { ok: false, err: 'owner' }; S.rooms.delete(hNorm(h)); return later(250, { ok: true }); },
    messages: async () => later(150, S.msgs.filter(m => !m.hidden).slice(-100).map(({ id, handle, body, created_at }) => ({ id, handle, body, created_at }))),
    subscribe(l){ listeners.add(l); return () => listeners.delete(l); },
    async acceptRules(){ if (!S.handle) return { ok: false, err: 'verify' }; S.rules = true; return { ok: true }; },
    async send(text){
      if (!S.handle) return { ok: false, err: 'verify' };
      if (!S.rules) return { ok: false, err: 'rules' };
      if (S.locked) return { ok: false, err: 'locked' };
      if (night()) return { ok: false, err: 'night' };
      const st = await net.status();
      if (st.banned) return { ok: false, err: 'banned', until: st.until, forever: st.forever };
      const c = checkChat(text);
      if (!c.ok) return { ok: false, err: 'blocked', kind: c.kind };
      const gap = (Date.now() - S.lastSend) / 1000;
      if (gap < CHAT.gapSec) return { ok: false, err: 'slow', wait: Math.ceil(CHAT.gapSec - gap) };
      if (S.sent >= CHAT.perDay) return { ok: false, err: 'daily' };
      S.lastSend = Date.now(); S.sent++;
      const m = { id: ++S.nextId, handle: S.handle, body: c.text, created_at: new Date().toISOString(), hidden: false, reports: 0 };
      S.msgs.push(m);
      setTimeout(() => emit('onMessage', { id: m.id, handle: m.handle, body: m.body, created_at: m.created_at }), 120);
      return { ok: true, id: m.id, handle: m.handle, body: m.body, created_at: m.created_at };
    },
    async report(id){
      const m = S.msgs.find(q => q.id === id);
      if (!m || m.hidden) return { ok: true, gone: true };
      if (S.handle && m.handle === S.handle) return { ok: false, err: 'self' };
      if (S.reports.some(r => r.message_id === id && r.reporter === uid)) return { ok: true, dup: true };
      S.reports.push({ id: S.reports.length + 100, message_id: id, target_handle: m.handle, body_snip: m.body.slice(0, 40), reporter_handle: S.handle, reporter: uid, created_at: new Date().toISOString(), hidden: false });
      m.reports++;
      return later(200, { ok: true, hidden: false });
    },
    admin: {
      async overview(){
        if (!S.admin) return { ok: false, err: 'admin' };
        return later(200, { ok: true, locked: S.locked, fileWords: 343,
          messages: S.msgs.slice().reverse().slice(0, 200).map(m => ({ ...m })),
          reports: S.reports.slice().reverse().map(r => ({ ...r, hidden: (S.msgs.find(m => m.id === r.message_id) || { hidden: true }).hidden })),
          bans: [...S.bans.values()].filter(b => b.forever || new Date(b.until) > new Date()), words: S.words.slice().reverse() });
      },
      async hide(id, on = true){ const m = S.msgs.find(q => q.id === id); if (m) { m.hidden = on; m.hidden_reason = on ? 'admin' : null; if (on) emit('onHide', id); } return { ok: !!m }; },
      async del(id){ S.msgs = S.msgs.filter(q => q.id !== id); emit('onHide', id); return { ok: true }; },
      async ban(h, hours, reason){ h = hNorm(h); if (!HANDLE_RE.test(h)) return { ok: false, err: 'handle' }; S.bans.set(h, { handle: h, until: hours ? new Date(Date.now() + hours * 3600e3).toISOString() : null, forever: !hours, strikes: 0, reason: reason || '관리자' }); return { ok: true }; },
      async unban(h){ S.bans.delete(hNorm(h)); return { ok: true }; },
      async lock(on){ S.locked = !!on; emit('onLock', S.locked); return { ok: true }; },
      async addWord(w, kind){ const n = hNorm(w).replace(/[^0-9a-z가-힣ㄱ-ㅎ]/g, ''); if (!n) return { ok: false, err: 'word' }; S.words.push({ id: S.words.length + 10, kind: kind || 'bad', word: n }); return { ok: true, word: n }; },
      async removeWord(id){ S.words = S.words.filter(w => w.id !== id); return { ok: true }; }
    },
    client: async () => null,
    onAuth(cb){ authL.add(cb); setTimeout(() => { if (authL.has(cb)) cb('INITIAL_SESSION', S.user); }, 0); return () => authL.delete(cb); },
    async saveSync(data){
      if (!S.user || S.user.is_anonymous) return { ok: false, err: 'login' };
      S.save = mergeSave(S.save, cleanSave(data));
      ss.set('lanseon.mock.save', JSON.stringify(S.save));
      return later(250, { ok: true, data: JSON.parse(JSON.stringify(S.save)) });
    },
    // 화면 확인용: 로그인 · 로그아웃 흉내
    mockAuth(on){ S.user = on ? account() : null; authL.forEach(cb => cb(on ? 'SIGNED_IN' : 'SIGNED_OUT', S.user)); return !!on; },
    mockServer: () => JSON.parse(JSON.stringify(S.save)),
    hasSession: async () => true
  };
  return net;
}
