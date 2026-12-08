/* 🌐 동네 수다 · 내 방 인증 · 내 방 꾸미기 · 👤 간단 계정 · 🟢 온라인 표시 — 서버(Supabase) 연결
   · config.js 의 supabase: { url, anonKey } 가 있을 때만 켜져요. 비어 있으면 null → 게임은 지금처럼 (버튼도 숨어요)
   · 브라우저에는 anon 키만. 쓰기는 전부 서버 함수(RPC)나 행 보안(RLS)으로만 돼요 (supabase/schema.sql · 002_accounts.sql)
   · 👤 계정 (002_accounts.sql 이 있으면 · my_status 의 v 가 2): 닉네임 + 비밀번호만
       Supabase Auth 이메일 = 닉네임으로 만든 가짜 주소 (js/account-rules.js acctEmail · 화면엔 안 나와요)
       로그인은 이 기기에 유지 (localStorage 'lanseon.auth') · 비밀번호를 5번 틀리면 그다음부터 1분씩 기다려요 (이 기기)
     002 가 없으면(예전 설정) 익명 로그인(기기마다 한 사람) 그대로예요
   · ☁️ 게임 기록 서버 저장(js/game/save.js)은 net.onAuth 로 로그인·로그아웃을 알아채요 (같은 클라이언트 net.client() · 계정만, 익명은 안 올려요)
   · 🟢 온라인 표시 = Realtime Presence 'lanseon-online' (닉네임·캐릭터·화면 종류·단지 안 좌표 + 서버 통행증만 · 기기·IP·진짜 위치 없음)
   · supabase-js 는 vendor/supabase/supabase.js (npm → scripts/vendor.mjs) 를 그때 불러요 (첫 로딩을 느리게 하지 않게)
   · ?mock → 서버 없이 화면만 확인 (가짜 서버 · 가짜 접속자 10명이 단지를 돌아다녀요 · 인증은 6초 뒤 저절로 완료)
       ?mock=login → 로그인한 계정 (서버에 다른 폰에서 한 게임 기록이 있는 걸로 · GAME.mockAuth(true/false) 로 로그인·로그아웃)
       ?mock=me → ✅ 인증한 주민 계정 (?id= 의 주민, 없으면 첫 주민) · &admin → 관리자까지
       ?mock=hide → 내 위치 숨기기 · ?mock=off → 온라인 표시 꺼짐 · ?mock=v1 → 002 없는 예전 서버
       ?mock=night · ?mock=locked · ?mock=banned · ?mock=suspended → 쉬는 시간 · 잠김 · 금지 · 정지 화면
       ?mock=rich → 코인 5,000 + 아이템 몇 개 · ?mock=house → 내 집(✅)이 5단계로 꾸며져 있어요 (house1~house5 = 그 단계) · ?mock=fast → 미니게임 시간 확인 없이 코인
   · 🪙 코인 · 상점 · 집 넓히기 · 랭킹 = 003_coins.sql (없으면 coinStatus 가 'missing' → 코인 화면을 숨겨요) */
import { checkChat, oneLine, CHAT } from '../chat-rules.js';
import { checkRoom } from '../room-style.js';
import { checkAny, missing as bagMissing, shopInfo, SHOP, HOUSE, MAX_LV, demoHouse, DEMO_BAG } from '../room-items.js';
import { COIN, coinsFor, attendCoins } from '../coin-rules.js';
import { ECON, questsOf, marketRange, marketNet, sellPrice, rentOf, tradeCheck } from '../econ-rules.js';
import { cleanSave, mergeSave } from '../save-data.js';
import { DOOR, doorCodeOk } from '../door-rules.js';
import { ACCOUNT, acctEmail, checkNick, checkPw, nickKey, nickTrim, avatarOk, ANIMAL_IDS, AVATAR_COLORS, REPORT_REASONS } from '../account-rules.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
const withTimeout = (p, ms, fallback) => Promise.race([p, wait(ms).then(() => fallback)]);
const NET = { ok: false, err: 'net' };
const hNorm = s => String(s == null ? '' : s).toLowerCase().trim().replace(/^@+/, '').replace(/\s+/g, '');
export const HANDLE_RE = /^[a-z0-9._]{1,30}$/;
// 한국 시간 (밤 12시 ~ 아침 7시 쉬는 시간)
export const kstHour = (d = new Date()) => (d.getUTCHours() + 9) % 24;
export const quietNow = (d = new Date()) => { const h = kstHour(d), [a, b] = CHAT.quiet; return a <= b ? h >= a && h < b : h >= a || h < b; };
export const PID_RE = /^[0-9a-f]{12}$/;
const randOf = (n, abc = 'abcdefghijklmnopqrstuvwxyz0123456789') => {
  const a = new Uint8Array(n);
  try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); }
  return [...a].map(x => abc[x % abc.length]).join('');
};
export const randKey = (n = 12) => randOf(n);
export const randAvatar = () => [ANIMAL_IDS[Math.floor(Math.random() * ANIMAL_IDS.length)], AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]];
// 이 기기 표: 가입 수(하루 3개)를 세는 무작위 글자 (기기 정보·IP 아님 · 이 브라우저에만)
let memDevice = '';
export function deviceId(){
  try {
    let d = localStorage.getItem('lanseon.device');
    if (!d || !/^[a-z0-9]{16,64}$/.test(d)) { d = randOf(24); localStorage.setItem('lanseon.device', d); }
    return d;
  } catch (e) { return memDevice || (memDevice = randOf(24)); }
}
// 비밀번호 틀림 세기 (이 기기): 5번까지는 바로, 그다음부터는 틀릴 때마다 1분 기다리기
const FAIL_KEY = 'lanseon.loginFail';
export const loginGate = {
  read(){ try { const v = JSON.parse(localStorage.getItem(FAIL_KEY) || 'null'); return v && typeof v.n === 'number' ? v : { n: 0, at: 0 }; } catch (e) { return loginGate.mem || { n: 0, at: 0 }; } },
  write(v){ loginGate.mem = v; try { localStorage.setItem(FAIL_KEY, JSON.stringify(v)); } catch (e) { /* */ } },
  // 기다려야 하는 초 (0이면 바로)
  wait(){ const v = loginGate.read(); if (v.n < ACCOUNT.failFree) return 0; return Math.max(0, Math.ceil((v.at + ACCOUNT.failWaitSec * 1000 - Date.now()) / 1000)); },
  fail(){ const v = loginGate.read(); loginGate.write({ n: v.n + 1, at: Date.now() }); return Math.max(0, ACCOUNT.failFree - v.n - 1); },
  ok(){ loginGate.write({ n: 0, at: 0 }); }
};
// Supabase Auth 오류 → 짧은 이름
export function authCode(e){
  const c = String((e && e.code) || ''), m = String((e && e.message) || ''), st = e && e.status;
  if (c === 'user_already_exists' || c === 'email_exists' || /already (been )?registered|already exists/i.test(m)) return 'exists';
  if (c === 'weak_password' || /password should|weak password/i.test(m)) return 'weak';
  if (c === 'email_address_invalid' || /email address .*invalid|invalid email|unable to validate email/i.test(m)) return 'email_domain';
  if (c === 'signup_disabled' || c === 'email_provider_disabled' || /signups? not allowed|provider is disabled/i.test(m)) return 'disabled';
  if (c.startsWith('over_') || st === 429 || /rate limit|too many/i.test(m)) return 'rate';
  if (c === 'invalid_credentials' || /invalid login credentials/i.test(m)) return 'wrong';
  if (c === 'email_not_confirmed' || /not confirmed/i.test(m)) return 'confirm';
  return 'net';
}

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
  return createReal(url.replace(/\/+$/, ''), key, { demoOn, emailDomain: String(sb.emailDomain || '').trim() || ACCOUNT.emailDomain });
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
function createReal(url, anonKey, { demoOn, emailDomain }){
  let client = null, clientP = null, authP = null, v2 = false;
  const authL = new Set();   // 로그인 상태가 바뀌면 알려 줄 곳 (☁️ 기록 저장 등)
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
  async function session(){ try { const c = await sbc(); const { data } = await c.auth.getSession(); return (data && data.session) || null; } catch (e) { return null; } }
  // 익명 로그인 (이 기기 = 한 사람). 이미 로그인(계정·익명)했으면 그대로
  async function auth(){
    const c = await sbc();
    const ss = await session();
    if (ss) return ss.user.id;
    if (!authP) authP = c.auth.signInAnonymously().then(r => { authP = null; if (r.error) throw r.error; return r.data.user.id; }, e => { authP = null; throw e; });
    return authP;
  }
  async function hasSession(){ return !!(await session()); }
  // need: false = 로그인 없이 · true = 없으면 익명 로그인 · 'acct' = 로그인한 계정만 (익명 로그인을 새로 만들지 않아요)
  async function rpc(name, args = {}, need = false){
    try {
      const c = await sbc();
      if (need === 'acct') { if (!(await session())) return { ok: false, err: 'login' }; }
      else if (need) await auth();
      const r = await withTimeout(c.rpc(name, args), 12000, { error: { message: 'timeout' } });
      if (r.error) return { ...NET, detail: String(r.error.message || '').slice(0, 80) };
      return r.data;
    } catch (e) { return NET; }
  }
  async function select(q){
    try { const c = await sbc(); const r = await withTimeout(q(c), 10000, { error: { message: 'timeout' } }); return r.error ? null : r.data; } catch (e) { return null; }
  }
  // 계정 쓰기 (v2): 로그인한 계정이 있어야 해요. 예전 설정(v1)이면 익명 로그인
  const W = () => (v2 ? 'acct' : true);
  async function signIn(c, email, pw){
    try {
      const r = await withTimeout(c.auth.signInWithPassword({ email, password: pw }), 15000, { error: { message: 'timeout' } });
      if (r.error) return { ok: false, err: authCode(r.error) };
      return r.data && r.data.session ? { ok: true } : { ok: false, err: 'net' };
    } catch (e) { return NET; }
  }
  const signOutLocal = async () => { try { const c = await sbc(); await c.auth.signOut({ scope: 'local' }); } catch (e) { /* */ } };
  const finish = (nick, animal, color, ticket) => rpc('signup_finish', { p_nick: nickTrim(nick), p_device: deviceId(), p_animal: animal, p_color: color, p_ticket: ticket || null }, 'acct');

  const net = {
    kind: 'real', demo: demoOn,
    get v2(){ return v2; },
    // 내 상태: { v, uid, account{ id, nick, animal, color, hide, … }, handle, old_handle, admin, rules, banned, until, forever, locked, presence, verified_only }
    async status(){
      const s = await rpc('my_status', {}, false);
      if (!s || s.err) return { uid: null, locked: false, offline: true, v: v2 ? 2 : undefined };
      v2 = s.v === 2;
      return s;
    },
    async ensure(){ try { return await auth(); } catch (e) { return null; } },
    async verified(){ const d = await select(c => c.rpc('verified_handles')); return new Set((d || []).map(x => typeof x === 'string' ? x : (x && (x.verified_handles || x.h || Object.values(x)[0])) || '').filter(Boolean)); },
    /* ---------- ✋ 내 방 인증 ---------- */
    requestVerify: h => rpc('request_verify', { p_handle: hNorm(h) }, W()),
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
    async room(h){ const d = await select(c => c.from('rooms').select('data').eq('handle', hNorm(h)).maybeSingle()); return d ? checkAny(d.data) : null; },
    saveRoom: (h, data) => rpc('save_room', { p_handle: hNorm(h), p_data: data }, W()),
    /* ---------- 🪙 코인 · 🛍️ 상점 · 🏠 집 넓히기 · 🏆 랭킹 (003_coins.sql) ---------- */
    // { ok, coins, total, today, cap, attend{ done, streak, next }, bag, house{ handle, lv } } · 003 이 없으면 err 'missing'
    async coinStatus(){
      const r = await rpc('coin_status', {}, 'acct');
      if (r && r.err === 'net' && /coin_status|function|schema cache/i.test(r.detail || '')) return { ok: false, err: 'missing' };
      return r;
    },
    attend: () => rpc('attend', {}, 'acct'),
    runStart: g => rpc('run_start', { p_game: g }, 'acct'),
    runFinish: (id, score) => rpc('run_finish', { p_id: id, p_score: Math.max(0, Math.round(+score || 0)) }, 'acct'),
    buy: k => rpc('buy', { p_item: k }, 'acct'),
    houseUp: () => rpc('house_up', {}, 'acct'),
    saveHouse: (h, data) => rpc('save_house', { p_handle: hNorm(h), p_data: data }, 'acct'),
    ranks: (g, week = true) => rpc('ranks', { p_game: g, p_week: !!week }, false),
    async houseLevels(){ const r = await rpc('house_levels', {}, false); return r && !r.err ? r : {}; },
    /* ---------- 💰 경제 · 🏪 장터 · 🎰 오락실 (004_economy.sql · 없으면 econStatus 가 'missing' → 그 화면을 숨겨요) ---------- */
    async econStatus(){
      const r = await rpc('econ_status', {}, 'acct');
      if (r && r.err === 'net' && /econ_status|function|schema cache/i.test(r.detail || '')) return { ok: false, err: 'missing' };
      return r;
    },
    visitRoom: h => rpc('visit_room', { p_handle: hNorm(h) }, 'acct'),
    likeRoom: h => rpc('like_room', { p_handle: hNorm(h) }, 'acct'),
    roomLikes: h => rpc('room_likes_of', { p_handle: hNorm(h) }, false),
    rent: () => rpc('collect_rent', {}, 'acct'),
    pickCoin: i => rpc('pick_coin', { p_i: i | 0 }, 'acct'),
    questClaim: id => rpc('quest_claim', { p_id: String(id) }, 'acct'),
    sell: k => rpc('sell_item', { p_item: k }, 'acct'),
    market: {
      browse: k => rpc('market_browse', { p_item: k || null }, false),
      mine: () => rpc('market_mine', {}, 'acct'),
      list: (k, price) => rpc('market_list', { p_item: k, p_price: Math.round(+price || 0) }, 'acct'),
      cancel: id => rpc('market_cancel', { p_id: id }, 'acct'),
      buy: id => rpc('market_buy', { p_id: id }, 'acct')
    },
    arcade: (g, bet, pick) => rpc('arcade_play', { p_game: g, p_bet: Math.round(+bet || 0), p_pick: pick || null }, 'acct'),
    arcadeSet: () => rpc('arcade_set', {}, false),
    adminArcade: (o = {}) => rpc('admin_arcade', { p_on: o.on ?? null, p_min: o.min ?? null, p_max: o.max ?? null, p_day: o.day ?? null, p_plays: o.plays ?? null }, 'acct'),
    /* ---------- 🤝 거래 제안 · 🎁 관리사무소 선물 (005_trade.sql · 없으면 econNews 가 'missing' → 그 버튼을 숨겨요) ---------- */
    async econNews(){
      const r = await rpc('econ_news', {}, 'acct');
      if (r && r.err === 'net' && /econ_news|function|schema cache/i.test(r.detail || '')) return { ok: false, err: 'missing' };
      return r;
    },
    giftClaim: id => rpc('gift_claim', { p_id: id ?? null }, 'acct'),
    trade: {
      bag: pid => rpc('trade_bag', { p_pid: String(pid) }, 'acct'),
      offer: (pid, give, want) => rpc('trade_offer', { p_pid: String(pid), p_give: give, p_want: want }, 'acct'),
      box: () => rpc('trade_box', {}, 'acct'),
      accept: id => rpc('trade_accept', { p_id: id }, 'acct'),
      reject: id => rpc('trade_reject', { p_id: id }, 'acct'),
      cancel: id => rpc('trade_cancel', { p_id: id }, 'acct')
    },
    adminGive: (uid, amount, reason) => rpc('admin_give', { p_uid: uid, p_amount: Math.round(+amount || 0), p_reason: reason || null }, 'acct'),
    adminGiveAll: (amount, reason, verified) => rpc('admin_give_all', { p_amount: Math.round(+amount || 0), p_reason: reason || null, p_verified: !!verified }, 'acct'),
    adminGifts: () => rpc('admin_gifts', {}, 'acct'),
    resetRoom: h => rpc('reset_room', { p_handle: hNorm(h) }, W()),
    // 🔑 관리사무소장실 꾸미기 (관리자만 · supabase/006_office.sql · null = 처음 모양)
    // 🔐 현관 도어락 (supabase/007_doorlock.sql · 안 붙였으면 'missing' → 잠금 없는 것처럼)
    doorState: async h => { const r = await rpc('door_state', { p_handle: h }); return r && r.detail && /door_state/.test(r.detail) ? { ok: false, err: 'missing' } : r; },
    doorSet: async (h, code) => { const r = await rpc('door_set', { p_handle: h, p_code: code }, W()); return r && r.detail && /door_set/.test(r.detail) ? { ok: false, err: 'missing' } : r; },
    doorOpen: async (h, code) => { const r = await rpc('door_open', { p_handle: h, p_code: code }, true); return r && r.detail && /door_open/.test(r.detail) ? { ok: false, err: 'missing' } : r; },
    saveOffice: async data => { const r = await rpc('office_save', { p_data: data }, W()); return r && r.detail && /office_save/.test(r.detail) ? { ok: false, err: 'missing' } : r; },
    /* ---------- 💬 동네 수다 ---------- */
    async messages(){ const d = await select(c => c.from('chat_messages').select('id,handle,body,created_at' + (v2 ? ',nick,pid' : '')).order('id', { ascending: false }).limit(100)); return d ? d.reverse() : null; },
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
    acceptRules: () => rpc('accept_chat_rules', {}, W()),
    send: text => rpc('send_chat', { p_body: oneLine(text) }, W()),
    report: id => rpc('report_chat', { p_id: id }, true),   // 신고는 로그인 안 한 사람도 (익명 로그인 · 관리자에게 가요)
    // 전체 스위치 (온라인 표시 · 수다 글쓰기 범위)가 바뀌면 → 멈추는 함수
    onSettings(cb){
      let ch = null, stop = false;
      sbc().then(c => {
        if (stop || !v2) return;
        ch = c.channel('settings').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'app_settings' }, p => p.new && cb({ presence: !!p.new.presence_on, verified_only: !!p.new.chat_verified_only })).subscribe();
      }).catch(() => {});
      return () => { stop = true; if (ch && client) client.removeChannel(ch); };
    },
    /* ---------- 👤 간단 계정 (닉네임 + 비밀번호) ---------- */
    account: {
      // 가입 1단계: 닉네임 검사(서버) · 이 기기 오늘 가입 수 · 익명 기록 옮길 표
      begin: nick => rpc('signup_begin', { p_nick: nickTrim(nick), p_device: deviceId() }, false),
      // 가입 2단계: Supabase Auth(가짜 주소) → 프로필
      async signup(nick, pw, animal, color, ticket){
        let c; try { c = await sbc(); } catch (e) { return NET; }
        const email = acctEmail(nick, emailDomain);
        let r;
        try { r = await withTimeout(c.auth.signUp({ email, password: String(pw) }), 15000, { error: { message: 'timeout' } }); } catch (e) { return NET; }
        if (r.error) {
          const code = authCode(r.error);
          if (code !== 'exists') return { ok: false, err: code };
          // 이미 있는 주소: 가입하다 끊겼던 내 계정이면(비밀번호가 맞으면) 이어서, 아니면 누가 쓰는 닉네임
          const li = await signIn(c, email, pw);
          if (!li.ok) return li.err === 'wrong' ? { ok: false, err: 'nick', kind: 'taken' } : li;
        } else if (!r.data || !r.data.session) return { ok: false, err: 'confirm' };   // 'Confirm email' 이 켜져 있어요 (README)
        const f = await finish(nick, animal, color, ticket);
        if (!f || !f.ok) { if (f && f.err !== 'net') await signOutLocal(); return f || NET; }
        loginGate.ok();
        return f;
      },
      async login(nick, pw){
        const w = loginGate.wait();
        if (w) return { ok: false, err: 'wait', wait: w };
        let c; try { c = await sbc(); } catch (e) { return NET; }
        const li = await signIn(c, acctEmail(nick, emailDomain), pw);
        if (!li.ok) {
          if (li.err !== 'wrong') return li;
          const left = loginGate.fail();
          return { ok: false, err: 'wrong', left, wait: loginGate.wait() };
        }
        loginGate.ok();
        let st = await net.status();
        if (st.v === 2 && !st.account) {   // 가입하다 끊긴 계정 → 프로필 마저 만들기
          const [a, col] = randAvatar();
          const f = await finish(nick, a, col, null);
          if (!f || !f.ok) { await signOutLocal(); return f && f.err === 'nick' ? { ok: false, err: 'gone', kind: f.kind } : (f || NET); }
          st = await net.status();
        }
        return { ok: true, status: st };
      },
      async logout(){ await signOutLocal(); return { ok: true }; },
      rename: nick => rpc('account_rename', { p_nick: nickTrim(nick) }, 'acct'),
      save: ({ animal = null, color = null, hide = null } = {}) => rpc('account_save', { p_animal: animal, p_color: color, p_hide: hide }, 'acct'),
      async remove(){ const r = await rpc('account_delete', {}, 'acct'); if (r && r.ok) await signOutLocal(); return r; },
      report: (pid, reason) => rpc('report_account', { p_pid: String(pid || ''), p_reason: reason || 'etc' }, 'acct')
    },
    /* ---------- 🟢 온라인 표시 (Realtime Presence) ---------- */
    presence: {
      pass: key => rpc('presence_pass', { p_key: key }, 'acct'),
      check: items => rpc('presence_check', { p_items: items }, false),
      // 들어가기: onSync(state = { 접속 표: [보낸 것, …] }) → { track(보낼 것), leave() }
      join(key, onSync){
        let ch = null, joined = false, pending = null, gone = false, sent = 0;
        sbc().then(c => {
          if (gone) return;
          ch = c.channel('lanseon-online', { config: { presence: { key } } });
          ch.on('presence', { event: 'sync' }, () => { try { onSync(ch.presenceState()); } catch (e) { /* */ } });
          ch.subscribe(st => {
            if (st === 'SUBSCRIBED') { joined = true; if (pending) { ch.track(pending).catch(() => {}); sent++; } }
            else if (st === 'CLOSED' || st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') joined = false;
          });
        }).catch(() => {});
        return {
          track(p){ pending = p; if (joined && ch) { ch.track(p).catch(() => {}); sent++; } },
          leave(){ gone = true; if (ch) { try { if (joined) ch.untrack(); } catch (e) { /* */ } if (client) client.removeChannel(ch); } ch = null; joined = false; },
          sent: () => sent
        };
      }
    },
    /* ---------- 🛠️ 관리자 ---------- */
    admin: {
      overview: () => rpc('admin_overview', {}, W()),
      hide: (id, on = true) => rpc('admin_hide', { p_id: id, p_hidden: on }, W()),
      del: id => rpc('admin_delete', { p_id: id }, W()),
      ban: (h, hours, reason) => rpc('admin_ban', { p_handle: hNorm(h), p_hours: hours || 0, p_reason: reason || null }, W()),
      unban: h => rpc('admin_unban', { p_handle: hNorm(h) }, W()),
      lock: on => rpc('admin_lock', { p_locked: !!on }, W()),
      addWord: (w, kind) => rpc('admin_add_word', { p_word: w, p_kind: kind || 'bad' }, W()),
      removeWord: id => rpc('admin_remove_word', { p_id: id }, W()),
      // 👥 계정 (002)
      accounts: q => rpc('admin_accounts', { p_q: q || null }, 'acct'),
      rename: (uid, nick) => rpc('admin_rename', { p_uid: uid, p_nick: nickTrim(nick) }, 'acct'),
      suspend: (uid, hours, reason) => rpc('admin_suspend', { p_uid: uid, p_hours: hours, p_reason: reason || null }, 'acct'),
      delAccount: uid => rpc('admin_delete_account', { p_uid: uid }, 'acct'),
      clear: uid => rpc('admin_clear_account', { p_uid: uid }, 'acct'),
      presence: on => rpc('admin_presence', { p_on: !!on }, 'acct'),
      chatScope: verifiedOnly => rpc('admin_chat_scope', { p_verified_only: !!verifiedOnly }, 'acct')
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
  const v1 = flags.has('v1');
  const adminFlag = qs.has('admin') || flags.has('admin');
  const pick = qs.get('id') ? hNorm(qs.get('id')) : null;
  const me0 = (pick && residents.find(r => r.key === pick)) || residents[0] || null;
  // 가짜 서버는 이 탭 안에서만 기억해요 (새로고침해도 같은 기기·같은 기록)
  const ss = { get(k){ try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v){ try { sessionStorage.setItem(k, v); } catch (e) { /* */ } } };
  const uid = ss.get('lanseon.mock.uid') || 'mock-' + Math.random().toString(36).slice(2, 10) + '-0000-4000-8000-' + Date.now().toString(16).slice(-12);
  ss.set('lanseon.mock.uid', uid);
  const now0 = Date.now();
  const iso = t => new Date(t).toISOString();
  const pidOf = s => { let h = 0x811c9dc5; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return (h.toString(16).padStart(8, '0') + 'a3c1').slice(0, 12); };
  /* ---------- 가짜 이웃 계정 10명 (✅ 4명은 주민 1~4번 집) ---------- */
  const FAKE = [['하늘고양이', 'cat', 'orange', 1], ['별빛토끼', 'rabbit', 'lilac'], ['라면왕', 'bear', 'brown'], ['민트펭귄', 'penguin', 'blue', 2],
    ['초코강아지', 'dog', 'peach'], ['개굴왕자', 'frog', 'lg', 3], ['삐약삐약', 'chick', 'gold'], ['노을여우', 'fox', 'coral', 4], ['구름곰돌', 'bear', 'cream'], ['밤하늘고양이', 'cat', 'gray']]
    .map(([nick, animal, color, r], i) => {
      const res = r != null && residents[r] && residents[r] !== me0 ? residents[r] : null;
      return { uid: 'fake-' + i, pid: pidOf('fake' + nick), nick, key: nickKey(nick), animal, color, handle: res ? res.key : null, hide: false, flagged: false, suspended: false,
        created_at: iso(now0 - (i + 2) * 26 * 3600e3), reports: i === 2 ? 2 : 0, reasons: i === 2 ? ['follow'] : [] };
    });
  // 관리자 화면용: 신고 3번 쌓여 숨겨진 계정 · 정지한 계정
  const EXTRA = [
    { uid: 'fake-x1', pid: pidOf('x1'), nick: '빨간망토', key: '빨간망토', animal: 'fox', color: 'plum', handle: null, hide: false, flagged: true, suspended: false, created_at: iso(now0 - 30 * 3600e3), reports: 3, reasons: ['name', 'follow'] },
    { uid: 'fake-x2', pid: pidOf('x2'), nick: '바다고양이', key: '바다고양이', animal: 'cat', color: 'blue', handle: null, hide: false, flagged: false, suspended: true, suspended_until: iso(now0 + 20 * 3600e3), suspend_reason: '도배', created_at: iso(now0 - 50 * 3600e3), reports: 1, reasons: ['etc'] }
  ];
  /* ---------- 가짜 계정 저장소 (이 탭에서만 · 새로 고쳐도 로그인 유지) ---------- */
  const SS = { get(k, d){ try { const v = JSON.parse(sessionStorage.getItem('lanseon.mock.' + k) || 'null'); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v){ try { sessionStorage.setItem('lanseon.mock.' + k, JSON.stringify(v)); } catch (e) { /* */ } } };
  const reg = SS.get('accounts', {});            // nick_key → { pw, nick, animal, color, pid, hide, created_at, renamed_at, handle }
  const saveReg = () => SS.set('accounts', reg);
  let acct = null;
  const startAs = (nick, extra = {}) => {
    const k = nickKey(nick);
    if (!reg[k]) reg[k] = { pw: '123456', nick, animal: 'cat', color: 'orange', pid: pidOf('me' + nick), hide: false, created_at: iso(now0 - 3 * 86400e3), renamed_at: null, handle: null, seed: true };
    Object.assign(reg[k], extra);
    saveReg(); acct = k;
  };
  if (!v1) {
    const sess = SS.get('session', null);
    if (sess && reg[sess]) acct = sess;
    else if (flags.has('me') && me0) startAs('노을산책', { handle: me0.key, animal: 'cat', color: 'orange' });
    else if (flags.has('login')) startAs('노을산책', { animal: 'rabbit', color: 'peach' });
    else if (adminFlag) startAs('노을지기', { animal: 'bear', color: 'brown' });
    if (acct && flags.has('hide')) reg[acct].hide = true;
    SS.set('session', acct);
  }
  const A = () => (acct && reg[acct]) || null;
  const S = {
    v1Handle: v1 && flags.has('me') && me0 ? me0.key : null,
    oldHandle: !v1 && flags.has('old') && me0 && !acct ? me0.key : null,   // ?mock=old → 이 기기에 예전 익명 인증 기록이 있어요 (계정 만들면 옮겨져요)
    adminAcct: adminFlag ? (v1 ? true : acct) : null,
    rules: flags.has('me') && !flags.has('rules'), locked: flags.has('locked'),
    presence: !flags.has('off'), verifiedOnly: true,
    ban: flags.has('banned') ? { until: iso(Date.now() + 20 * 3600e3), forever: false } : null,
    suspended: flags.has('suspended') ? { until: iso(Date.now() + 20 * 3600e3), reason: '관리자' } : null,
    rooms: new Map(), reqs: [], msgs: [], reports: [], bans: new Map(), words: [], lastSend: 0, sent: 0, nextId: 1000,
    acctReports: new Map(),   // pid → Set(신고한 사람)
    locks: new Map(), dtry: new Map()   // 🔐 도어락 (아이디 → 번호) · 틀린 횟수
  };
  if (flags.has('door')) residents.slice(0, 12).filter(r => !me0 || r.key !== me0.key).slice(0, 6).forEach(r => S.locks.set(r.key, '2580'));
  const myHandle = () => (v1 ? S.v1Handle : (A() && A().handle) || null);
  const isAdmin = () => (v1 ? !!S.adminAcct : !!acct && S.adminAcct === acct);
  const mySusp = () => (!v1 && A() && S.suspended && new Date(S.suspended.until) > new Date() ? S.suspended : null);
  const night = () => flags.has('night');
  /* ---------- 🔑 로그인 알림 · ☁️ 게임 기록 (js/game/save.js 가 net.onAuth · net.saveSync 로 써요) ---------- */
  const authL = new Set();
  const authUser = () => (A() ? { id: 'acct-' + A().pid, is_anonymous: false } : S.v1Handle || S.oldHandle ? { id: uid, is_anonymous: true } : null);
  const authEmit = ev => setTimeout(() => { const u = authUser(); authL.forEach(cb => { try { cb(ev, u); } catch (e) { /* */ } }); }, 0);
  // 계정마다 서버 기록 하나 (이 탭에서만) · 처음부터 있던 계정(?mock=login · me)은 '다른 폰에서 한 기록'(택배 84점 클리어 · 분리수거 46점)이 있는 걸로
  const saves = SS.get('saves', {});
  const saveOf = a => saves[a.pid] || cleanSave(a.seed ? { best: { parcel: 84, recycle: 46 }, clear: { parcel: now0 - 2 * 86400e3 } } : {});
  /* ---------- 이웃 말 (화면 확인용) ---------- */
  const lines = ['안녕하세요 302호예요 👋', '오늘 편의점 라면 먹었어요 🍜', '택배 게임 60점 넘었다!!', '길고양이 다섯 마리 다 찾음 ㅋㅋ', '놀이터 언제 생겨요?', '방 꾸미기 재밌어요 🎨', '노을 너무 예쁘다', '헬스장 생기면 같이 운동해요 💪', '다들 저녁 맛있게 드세요', '새로 입주했어요 반가워요 🏠'];
  const who = residents.length ? residents.slice(0, 40) : [{ key: 'neighbor_1' }, { key: 'neighbor_2' }];
  lines.forEach((b, i) => {
    const f = FAKE[(i * 3 + 1) % FAKE.length];
    const m = v1 ? { handle: who[(i * 7 + 3) % who.length].key } : { handle: f.handle, nick: f.nick, pid: f.pid };
    S.msgs.push({ id: ++S.nextId, ...m, body: b, created_at: iso(now0 - (lines.length - i) * 4.3 * 60e3), hidden: false, reports: 0 });
  });
  if (adminFlag) {
    const x = EXTRA[0];
    const bad = { id: ++S.nextId, ...(v1 ? { handle: who[1 % who.length].key } : { handle: null, nick: x.nick, pid: x.pid }), body: '우리 따로 얘기할래?', created_at: iso(now0 - 9 * 60e3), hidden: true, hidden_reason: 'reports', reports: 3 };
    S.msgs.splice(4, 0, bad);
    const tk = bad.handle || '#' + bad.pid;
    ['dlwldms', 'mint_choco', 'gaeul.ii'].forEach((r, i) => S.reports.push({ id: i + 1, message_id: bad.id, target_handle: tk, target_nick: bad.nick || null, body_snip: bad.body, reporter_handle: r, created_at: iso(now0 - (8 - i) * 60e3), hidden: true }));
    const m7 = S.msgs[7];
    S.reports.push({ id: 9, message_id: m7.id, target_handle: m7.handle || '#' + m7.pid, target_nick: m7.nick || null, body_snip: m7.body, reporter_handle: null, created_at: iso(now0 - 3 * 60e3), hidden: false });
    m7.reports = 1;
    S.bans.set(tk, { handle: tk, nick: bad.nick || null, until: iso(now0 + 23 * 3600e3), forever: false, strikes: 1, reason: '신고 3명' });
    S.words.push({ id: 1, kind: 'bad', word: '바보똥개' });
  }
  /* ---------- 🪙 가짜 코인 (이 탭에서만) ---------- */
  const kday = (off = 0) => new Date(Date.now() + 9 * 3600e3 + off * 86400e3).toISOString().slice(0, 10);
  const kweek = () => { const d = new Date(Date.now() + 9 * 3600e3); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
  const WAL = SS.get('wallets', {});
  const saveW = () => SS.set('wallets', WAL);
  const runs = new Map();
  const houses = SS.get('houses', {});
  const houseFlag = flags.has('house') ? MAX_LV : [1, 2, 3, 4, 5].find(n => flags.has('house' + n)) || 0;   // ?mock=house · house1~house5
  const wal = a => {
    let w = WAL[a.pid];
    if (!w) {
      w = WAL[a.pid] = { coins: 0, total: 0, day: kday(), today: 0, runs: 0, attend: null, streak: 0, bag: {}, scores: {} };
      if (flags.has('rich') || houseFlag) { w.coins = 5000; w.total = 6200; w.bag = Object.fromEntries(Object.entries(DEMO_BAG)); }
      else if (a.seed) { w.coins = 140; w.total = 260; w.bag = { gifts: 1, cactus: 1 }; w.attend = kday(-1); w.streak = 2; w.scores = { 'parcel|all': 84, ['parcel|' + kweek()]: 84, 'recycle|all': 46 }; }
    }
    if (w.day !== kday()) { w.day = kday(); w.today = 0; w.runs = 0; }
    return w;
  };
  /* ---------- 💰 가짜 경제 (오늘 한 것은 지갑 안 w.ec · 004 econ_day 흉내) ---------- */
  const ec = w => {
    if (!w.ec || w.ec.day !== kday()) w.ec = { day: kday(), visits: 0, vset: [], gave: 0, got: 0, liked: [], picks: 0, rent: false, claimed: 0, bet: 0, plays: 0, buys: 0, runs: {} };
    return w.ec;
  };
  const qCount = (w, kind) => {
    const e = ec(w);
    if (kind.startsWith('run:')) { const g = kind.slice(4); return g === 'any' ? Object.values(e.runs).reduce((s, n) => s + n, 0) : e.runs[g] || 0; }
    if (kind === 'visit') return e.visits;
    if (kind === 'like') return e.gave;
    if (kind === 'pick') return e.pcnt || 0;
    if (kind === 'attend') return w.attend === kday() ? 1 : 0;
    return 0;
  };
  const myLv = () => { const h = myHandle(); return h ? houses[h] || 1 : 0; };
  const usedIn = (k) => {
    const h = myHandle(), d = h && S.rooms.get(h);
    if (!d || d.v !== 2) return 0;
    if (k.includes(':')) { const [kind, val] = k.split(':'); return (kind === 'paper' && (d.paper === val || d.paper2 === val)) || (kind === 'floor' && (d.floor === val || d.floor2 === val)) || ((kind === 'rug' || kind === 'view') && d[kind] === val) ? 1 : 0; }
    return (d.items || []).filter(p => p.k === k).length;
  };
  const bagFree = (w, k) => Math.max(0, (w.bag[k] || 0) - usedIn(k));
  const LIKES = SS.get('likes', {});
  const likeBase = h => { let x = 0; for (const ch of h) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x % 23; };
  const arc = SS.get('arcade', null) || { on: !flags.has('arcadeoff'), min: ECON.arcade.minBet, max: ECON.arcade.maxBet, day: ECON.arcade.dayBet, plays: ECON.arcade.dayPlays };
  const arcLog = [];
  // 장터: 가짜 이웃이 올려 둔 물건 (처음 한 번)
  const MK = SS.get('market', null) || (() => {
    const paid = SHOP.filter(s => s.price > 0), out = [];
    FAKE.slice(0, 8).forEach((f, i) => {
      for (let j = 0; j < 1 + (i % 2); j++) {
        const s = paid[(i * 7 + j * 13 + 3) % paid.length], [lo, hi] = marketRange(s.price);
        out.push({ id: 500 + out.length, seller: f.pid, owner: f.pid, item: s.key, price: Math.round(lo + (hi - lo) * (((i * 37 + j * 11) % 10) / 10)), at: now0 - (i + 1) * 3600e3, ends: now0 + (2 * 86400e3 - i * 3600e3) });
      }
    });
    return out;
  })();
  let mkId = MK.reduce((m, x) => Math.max(m, x.id), 600);
  SS.set('market', MK);
  // 🤝 거래: 가짜 이웃 가방 (pid → { 열쇠: 개수 }) · 거래 목록 · 🎁 선물 (pid → [...])
  const priceK = k => (shopInfo(k) || { price: 0 }).price;
  const FB = SS.get('fakebags', null) || Object.fromEntries(FAKE.map((f, i) => {
    const paid = SHOP.filter(x => x.price > 0), o = {};
    for (let j = 0; j < 3; j++) { const x = paid[(i * 11 + j * 17 + 5) % paid.length]; o[x.key] = Math.min(x.cap, (o[x.key] || 0) + 1 + ((i + j) % 2)); }
    return [f.pid, o];
  }));
  SS.set('fakebags', FB);
  const TR = SS.get('trades', []);
  let trId = TR.reduce((m, x) => Math.max(m, x.id), 900);
  const saveTR = () => { SS.set('trades', TR); SS.set('fakebags', FB); };
  const GIFTS = SS.get('gifts', {}), GLOG = SS.get('giftlog', []);
  const saveG = () => { SS.set('gifts', GIFTS); SS.set('giftlog', GLOG); };
  const whoOf = pid => { const f = FAKE.find(x => x.pid === pid); if (f) return f; const a = Object.values(reg).find(x => x.pid === pid); return a || null; };
  const whoOut = f => ({ nick: f.nick, animal: f.animal, color: f.color, pid: f.pid, v: !!f.handle });
  const visibleWho = f => !!f && !f.flagged && !f.suspended;
  const tradeHas = (pid, side) => {   // 나(지갑) · 가짜 이웃(FB) → null · 'short' · 'coins'
    const a = A(), mine = a && a.pid === pid, w = mine ? wal(a) : null;
    for (const [k, n] of Object.entries(side.items || {})) if ((mine ? bagFree(w, k) : (FB[pid] || {})[k] || 0) < n) return 'short';
    if (mine && w.coins < (side.coins | 0)) return 'coins';
    return null;
  };
  const tradeFits = (pid, out, inn) => {
    const a = A(), mine = a && a.pid === pid, bag = mine ? wal(a).bag : FB[pid] || {};
    for (const [k, n] of Object.entries(inn.items || {})) if ((bag[k] || 0) - ((out.items || {})[k] || 0) + n > (shopInfo(k) || { cap: 1 }).cap) return 'cap';
    return null;
  };
  const tradeMove = (from, to, side) => {
    const a = A(), bagOf = pid => (a && a.pid === pid ? wal(a).bag : (FB[pid] = FB[pid] || {}));
    const bf = bagOf(from), bt = bagOf(to);
    for (const [k, n] of Object.entries(side.items || {})) { bf[k] = (bf[k] || 0) - n; if (bf[k] <= 0) delete bf[k]; bt[k] = (bt[k] || 0) + n; }
    const c = side.coins | 0;
    if (c && a) { if (a.pid === from) wal(a).coins -= c; if (a.pid === to) wal(a).coins += c; }
  };
  const cleanSide = s0 => ({ items: Object.fromEntries(Object.entries((s0 && s0.items) || {}).filter(([, n]) => n > 0).map(([k, n]) => [k, n | 0])), coins: (s0 && s0.coins) | 0 });
  const doneToday = pid => TR.filter(t => t.status === 'done' && t.done_at && kday() === new Date(t.done_at + 9 * 3600e3).toISOString().slice(0, 10) && (t.from === pid || t.to === pid)).length;
  // 화면 확인용: 처음 로그인하면 이웃 두 명이 제안을 보내 둬요 · ?mock=gift 면 관리사무소 선물 하나
  function seedFor(a){
    if (!a || SS.get('seeded.' + a.pid, false)) return;
    SS.set('seeded.' + a.pid, true);
    const f1 = FAKE[1], f3 = FAKE[3], k1 = Object.keys(FB[f1.pid])[0], k3 = Object.keys(FB[f3.pid])[0];
    const v1 = priceK(k1), v3 = priceK(k3);
    TR.push({ id: ++trId, from: f1.pid, to: a.pid, give: { items: { [k1]: 1 }, coins: 0 }, want: { items: {}, coins: Math.round(v1 * .8) }, status: 'open', at: Date.now() - 40 * 60e3, ends: Date.now() + 20 * 3600e3, seen: false });
    TR.push({ id: ++trId, from: f3.pid, to: a.pid, give: { items: { [k3]: 1 }, coins: 20 }, want: { items: {}, coins: Math.round((v3 + 20) * .9) }, status: 'open', at: Date.now() - 8 * 60e3, ends: Date.now() + 23 * 3600e3, seen: false });
    saveTR();
    if (flags.has('gift')) { (GIFTS[a.pid] = GIFTS[a.pid] || []).push({ id: Date.now() % 1e6, amount: 300, reason: '첫 주 축하 선물 🎉', at: iso(Date.now() - 3600e3) }); saveG(); }
  }
  // 가짜 이웃 점수 (게임마다 · 날마다 같아요)
  const fakeScore = (f, g, week) => {
    let h = 0; for (const ch of f.pid + g + (week ? kweek() : 'all')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const top = { parcel: 260, recycle: 330, cats: 1300 }[g], v = Math.round(top * (.25 + (h % 1000) / 1000 * .75));
    return week && h % 4 === 0 ? 0 : v;
  };
  function rankRows(g, week){
    const rows = FAKE.filter(f => !f.flagged && !f.suspended).map(f => ({ nick: f.nick, animal: f.animal, color: f.color, pid: f.pid, v: !!f.handle, score: fakeScore(f, g, week), me: false })).filter(x => x.score > 0);
    const a = A();
    if (a && WAL[a.pid]) { const s = WAL[a.pid].scores[g + '|' + (week ? kweek() : 'all')]; if (s) rows.push({ nick: a.nick, animal: a.animal, color: a.color, pid: a.pid, v: !!a.handle, score: s, me: true }); }
    rows.sort((x, y) => y.score - x.score);
    rows.forEach((r, i) => { r.rank = i && rows[i - 1].score === r.score ? rows[i - 1].rank : i + 1; });
    return rows;
  }
  // ?mock=house → 내 집(✅)은 5단계 예시 집 (house1~house5 = 그 단계) · 이웃 ✅ 주민 한 집은 3단계
  if (!v1) {
    const mine = myHandle();
    if (houseFlag && mine && !houses[mine]) { houses[mine] = houseFlag; S.rooms.set(mine, demoHouse(houseFlag)); }
    const nb = FAKE.find(f => f.handle);
    if (nb && !houses[nb.handle]) { houses[nb.handle] = 3; S.rooms.set(nb.handle, demoHouse(3, 'lovely')); }
    SS.get('rooms', []).forEach(([h, d]) => { const c = checkAny(d); if (c) S.rooms.set(h, c); });
    SS.set('houses', houses);
  }
  const listeners = new Set();
  const emit = (k, v) => listeners.forEach(l => { try { l[k] && l[k](v); } catch (e) { /* */ } });
  const setListeners = new Set();
  const emitSettings = () => setListeners.forEach(cb => { try { cb({ presence: S.presence, verified_only: S.verifiedOnly }); } catch (e) { /* */ } });
  // 인증한 주민 아이디: 나 + ✅ 이웃 (+ v1 이면 주민 몇 명)
  const verified = () => new Set([...(myHandle() ? [myHandle()] : []), ...(v1 ? residents.slice(0, 8).filter(r => r !== me0).slice(0, 5).map(r => r.key) : FAKE.filter(f => f.handle).map(f => f.handle))]);
  const owns = h => !!myHandle() && myHandle() === hNorm(h) && !mySusp();
  const later = (ms, v) => wait(ms).then(() => v);
  const pub = m => ({ id: m.id, handle: m.handle, body: m.body, created_at: m.created_at, ...(v1 ? {} : { nick: m.nick || null, pid: m.pid || null }) });
  const allAccts = () => [...FAKE, ...EXTRA];
  const taken = (k, exceptKey) => (k !== exceptKey && (!!reg[k] || allAccts().some(f => f.key === k)));
  // 서버의 nick_check 흉내: 글자 규칙 → 다른 주민 아이디 흉내 → 중복
  const nickErr = (nick, exceptKey) => {
    const c = checkNick(nick);
    if (!c.ok) return c.kind;
    const mine = exceptKey && reg[exceptKey] ? reg[exceptKey].handle : null;
    if (residents.some(r => r.key === c.key && r.key !== mine)) return 'fake';
    if (taken(c.key, exceptKey)) return 'taken';
    return null;
  };
  const deviceSignups = () => { try { return (JSON.parse(localStorage.getItem('lanseon.mock.signups') || '[]') || []).filter(t => Date.now() - t < 86400e3); } catch (e) { return []; } };
  const accountOut = () => {
    const a = A(); if (!a) return null;
    const nx = a.renamed_at ? new Date(a.renamed_at).getTime() + ACCOUNT.renameHours * 3600e3 : 0;
    const su = mySusp();
    return { id: a.pid, nick: a.nick, animal: a.animal, color: a.color, hide: !!a.hide, created_at: a.created_at, next_rename: nx > Date.now() ? iso(nx) : null,
      flagged: false, suspended: !!su, suspended_until: su ? su.until : null };
  };

  const net = {
    kind: 'mock', demo: false, v2: !v1,
    async status(){
      const b = S.ban && (S.ban.forever || new Date(S.ban.until) > new Date()) ? S.ban : null;
      const base = { uid, admin: isAdmin(), rules: S.rules, banned: !!b, until: b && !b.forever ? b.until : null, forever: !!(b && b.forever), locked: S.locked };
      if (v1) return later(60, { ...base, handle: S.v1Handle });
      return later(60, { v: 2, ...base, uid: acct || S.oldHandle ? uid : null, account: accountOut(), handle: myHandle(), old_handle: !acct ? S.oldHandle : null, presence: S.presence, verified_only: S.verifiedOnly });
    },
    ensure: async () => uid,
    verified: async () => later(80, verified()),
    async requestVerify(h){
      h = hNorm(h);
      if (!v1 && !A()) return { ok: false, err: 'account' };
      if (mySusp()) return { ok: false, err: 'suspended' };
      if (!HANDLE_RE.test(h)) return { ok: false, err: 'handle' };
      if (myHandle() === h) return { ok: true, already: true, handle: h };
      const recent = S.reqs.filter(r => Date.now() - r.t < 30 * 60e3);
      if (recent.length >= 3) return { ok: false, err: 'rate', retry_at: iso(recent[0].t + 30 * 60e3) };
      S.reqs.forEach(r => { if (r.status === 'pending') { r.status = 'failed'; r.reason = '새 코드를 받아서 이 코드는 끝났어요'; } });
      const r = { id: ++S.nextId, handle: h, code: String(1000 + Math.floor(Math.random() * 9000)), status: 'pending', reason: null, t: Date.now(), expires_at: iso(Date.now() + 30 * 60e3) };
      if (flags.has('code')) r.code = '4821';
      S.reqs.push(r);
      // 가짜 인스타 확인: 6초 뒤 완료 (?mock=wait 면 기다리기만)
      if (!flags.has('wait')) setTimeout(() => { if (r.status === 'pending') { r.status = 'done'; if (v1) S.v1Handle = h; else if (A()) { A().handle = h; saveReg(); } } }, 6000);
      return later(300, { ok: true, id: r.id, handle: h, code: r.code, created_at: iso(r.t), expires_at: r.expires_at });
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
    // 🔐 도어락 (가짜) — ?mock=door 면 이웃 집 몇 곳이 잠겨 있어요 (비밀번호 2580)
    async doorState(h){ h = hNorm(h); return later(120, { ok: true, locked: S.locks.has(h), mine: owns(h) }); },
    async doorSet(h, code){
      h = hNorm(h);
      if (!owns(h)) return { ok: false, err: 'owner' };
      if (code == null) { S.locks.delete(h); S.dtry.delete(h); return later(250, { ok: true, locked: false }); }
      const e = doorCodeOk(code); if (e) return { ok: false, err: e };
      S.locks.set(h, String(code)); S.dtry.delete(h); return later(300, { ok: true, locked: true });
    },
    async doorOpen(h, code){
      h = hNorm(h);
      if (!S.locks.has(h)) return later(150, { ok: true, open: true, locked: false });
      if (owns(h)) return later(150, { ok: true, open: true, mine: true });
      let t = S.dtry.get(h); if (!t || Date.now() - t.since > DOOR.triesMin * 60e3) { t = { n: 0, since: Date.now() }; S.dtry.set(h, t); }
      if (t.n >= DOOR.tries) return later(200, { ok: false, err: 'wait', sec: Math.ceil((t.since + DOOR.triesMin * 60e3 - Date.now()) / 1000) });
      if (String(code) === S.locks.get(h)) { S.dtry.delete(h); return later(350, { ok: true, open: true }); }
      t.n++; return later(350, { ok: false, err: 'wrong', left: Math.max(0, DOOR.tries - t.n) });
    },
    async saveOffice(data){ if (!isAdmin()) return { ok: false, err: 'admin' }; if (data == null) S.rooms.delete('lanseon.apt'); else { if (!checkRoom(data) || data.v !== 1) return { ok: false, err: 'shape' }; S.rooms.set('lanseon.apt', JSON.parse(JSON.stringify(data))); } return later(300, { ok: true }); },
    messages: async () => later(150, S.msgs.filter(m => !m.hidden).slice(-100).map(pub)),
    subscribe(l){ listeners.add(l); return () => listeners.delete(l); },
    onSettings(cb){ setListeners.add(cb); return () => setListeners.delete(cb); },
    async acceptRules(){
      if (v1 ? !S.v1Handle : !A()) return { ok: false, err: v1 ? 'verify' : 'account' };
      S.rules = true; return { ok: true };
    },
    async send(text){
      if (v1) { if (!S.v1Handle) return { ok: false, err: 'verify' }; }
      else {
        if (!A()) return { ok: false, err: 'login' };
        const su = mySusp(); if (su) return { ok: false, err: 'suspended', until: su.until };
        if (!myHandle() && S.verifiedOnly) return { ok: false, err: 'verify' };
      }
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
      const a = A();
      const m = { id: ++S.nextId, handle: myHandle(), ...(v1 ? {} : { nick: a.nick, pid: a.pid }), body: c.text, created_at: iso(Date.now()), hidden: false, reports: 0 };
      S.msgs.push(m);
      setTimeout(() => emit('onMessage', pub(m)), 120);
      return { ok: true, ...pub(m) };
    },
    async report(id){
      const m = S.msgs.find(q => q.id === id);
      if (!m || m.hidden) return { ok: true, gone: true };
      if ((myHandle() && m.handle === myHandle()) || (A() && m.pid && m.pid === A().pid)) return { ok: false, err: 'self' };
      if (S.reports.some(r => r.message_id === id && r.reporter === uid)) return { ok: true, dup: true };
      S.reports.push({ id: S.reports.length + 100, message_id: id, target_handle: m.handle || '#' + m.pid, target_nick: m.nick || null, body_snip: m.body.slice(0, 40), reporter_handle: myHandle(), reporter: uid, created_at: iso(Date.now()), hidden: false });
      m.reports++;
      return later(200, { ok: true, hidden: false });
    },
    /* ---------- 👤 계정 (가짜) ---------- */
    account: {
      async begin(nick){
        if (v1) return { ok: false, err: 'v1' };
        const k = nickErr(nick);
        if (k) return later(250, { ok: false, err: 'nick', kind: k });
        if (deviceSignups().length >= ACCOUNT.signupsPerDay) return later(200, { ok: false, err: 'device_limit' });
        return later(250, { ok: true, nick: nickTrim(nick), ticket: S.oldHandle ? 'mock-ticket' : null });
      },
      async signup(nick, pw, animal, color, ticket){
        if (v1) return { ok: false, err: 'v1' };
        if (!checkPw(pw)) return { ok: false, err: 'weak' };
        const k = nickErr(nick);
        if (k) return later(300, { ok: false, err: 'nick', kind: k });
        const ds = deviceSignups();
        if (ds.length >= ACCOUNT.signupsPerDay) return { ok: false, err: 'device_limit' };
        try { localStorage.setItem('lanseon.mock.signups', JSON.stringify([...ds, Date.now()])); } catch (e) { /* */ }
        const t = nickTrim(nick), key = nickKey(t), moved = !!(ticket && S.oldHandle);
        const av = avatarOk(animal, color);
        reg[key] = { pw: String(pw), nick: t, animal: av ? animal : 'cat', color: av ? color : 'orange', pid: pidOf('me' + t + Date.now()), hide: false, created_at: iso(Date.now()), renamed_at: null, handle: moved ? S.oldHandle : null };
        if (moved) S.oldHandle = null;
        acct = key; saveReg(); SS.set('session', acct); loginGate.ok(); authEmit('SIGNED_IN');
        return later(500, { ok: true, moved, nick: t, handle: reg[key].handle });
      },
      async login(nick, pw){
        if (v1) return { ok: false, err: 'v1' };
        const w = loginGate.wait();
        if (w) return { ok: false, err: 'wait', wait: w };
        const a = reg[nickKey(nick)];
        await wait(350);
        if (!a || a.pw !== String(pw)) { const left = loginGate.fail(); return { ok: false, err: 'wrong', left, wait: loginGate.wait() }; }
        loginGate.ok(); acct = nickKey(nick); SS.set('session', acct); authEmit('SIGNED_IN');
        return { ok: true, status: await net.status() };
      },
      async logout(){ acct = null; SS.set('session', null); authEmit('SIGNED_OUT'); return later(150, { ok: true }); },
      async rename(nick){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        if (mySusp()) return { ok: false, err: 'suspended' };
        const nx = a.renamed_at ? new Date(a.renamed_at).getTime() + ACCOUNT.renameHours * 3600e3 : 0;
        if (nx > Date.now()) return { ok: false, err: 'once', next_at: iso(nx) };
        const t = nickTrim(nick);
        if (t === a.nick) return { ok: false, err: 'same' };
        const k = nickErr(t, acct);
        if (k) return later(250, { ok: false, err: 'nick', kind: k });
        const key = nickKey(t);
        delete reg[acct]; a.nick = t; a.renamed_at = iso(Date.now()); reg[key] = a;
        if (S.adminAcct === acct) S.adminAcct = key;
        acct = key; saveReg(); SS.set('session', acct);
        return later(300, { ok: true, nick: t, next_at: iso(Date.now() + ACCOUNT.renameHours * 3600e3) });
      },
      async save({ animal = null, color = null, hide = null } = {}){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        if ((animal || color) && !avatarOk(animal || a.animal, color || a.color)) return { ok: false, err: 'shape' };
        if (animal) a.animal = animal; if (color) a.color = color; if (hide != null) a.hide = !!hide;
        saveReg(); return later(200, { ok: true });
      },
      async remove(){
        if (!A()) return { ok: false, err: 'login' };
        delete saves[A().pid]; SS.set('saves', saves);   // 서버 게임 기록도 같이
        delete reg[acct]; acct = null; saveReg(); SS.set('session', null); authEmit('SIGNED_OUT');
        return later(400, { ok: true });
      },
      async report(pid, reason){
        if (!A()) return { ok: false, err: 'account' };
        if (pid === A().pid) return { ok: false, err: 'self' };
        const t = allAccts().find(f => f.pid === pid);
        if (!t) return { ok: true, gone: true };
        const set = S.acctReports.get(pid) || new Set(); S.acctReports.set(pid, set);
        if (set.has(uid)) return { ok: true, dup: true };
        set.add(uid); t.reports++; if (!t.reasons.includes(reason)) t.reasons.push(REPORT_REASONS.some(r => r[0] === reason) ? reason : 'etc');
        if (t.reports >= ACCOUNT.reportHide) t.flagged = true;
        return later(250, { ok: true, hidden: t.flagged });
      }
    },
    /* ---------- 🟢 온라인 표시 (가짜 접속자 10명 + 구경꾼) ---------- */
    presence: {
      async pass(key){
        const a = A();
        if (!a) return { ok: false, err: 'login' };
        if (!S.presence) return { ok: false, err: 'off' };
        if (mySusp()) return { ok: false, err: 'suspended' };
        return later(120, { ok: true, pass: 'mock.' + key, exp: iso(Date.now() + ACCOUNT.passHours * 3600e3) });
      },
      async check(items){
        const out = [];
        for (const it of (Array.isArray(items) ? items : []).slice(0, 60)) {
          const k = String((it && it.k) || ''), f = allAccts().find(x => x.key === nickKey(it && it.n));
          const mine = A() && nickKey(it && it.n) === acct && it.p === 'mock.' + k;
          if (S.presence && mine && !A().hide && !mySusp()) { const a = A(); out.push({ k, ok: true, n: a.nick, a: a.animal, c: a.color, id: a.pid, h: a.handle || null }); continue; }
          if (S.presence && f && it.p === 'mock.' + k && !f.flagged && !f.suspended && !f.hide) { out.push({ k, ok: true, n: f.nick, a: f.animal, c: f.color, id: f.pid, h: f.handle }); continue; }
          out.push({ k, ok: false });
        }
        return later(90, out);
      },
      // world: { spot() → {x,z} 단지 안 아무 곳, shop() → 편의점 문 앞 또는 null, park() → 공원 가운데, homes() → [{i, h}] 불 켜진 집, win(i) → {x,y,z} 창문, myUnit() → 내 집 번호 또는 -1 }
      join(key, onSync, world){
        let gone = false, mine = null;
        const r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10;
        const homes = () => { try { return (world && world.homes && world.homes()) || []; } catch (e) { return []; } };
        const spot = () => { try { const s = world && world.spot && world.spot(); if (s) return s; } catch (e) { /* */ } return { x: (Math.random() - .5) * 20, z: (Math.random() - .5) * 20 }; };
        const winP = i => { try { return world && world.win && world.win(i); } catch (e) { return null; } };
        const myUnit = () => { try { return world && world.myUnit ? world.myUnit() : -1; } catch (e) { return -1; } };
        const shopP = () => { try { return (world && world.shop && world.shop()) || null; } catch (e) { return null; } };
        const parkP = () => { try { return (world && world.park && world.park()) || null; } catch (e) { return null; } };
        const homeOf = h => { const x = homes().find(o => o.h === h); return x ? x.i : -1; };
        const t0 = Date.now();
        // 가짜 접속자: 둘러보기(이곳저곳) · 방 구경 · 게임 중 · 편의점
        const bots = FAKE.map((f, i) => ({ f, key: 'bot' + i + 'x' + f.pid.slice(0, 6), p: null, until: 0, i }));
        const guests = Array.from({ length: 6 }, (_, i) => 'guest' + i + randKey(6));
        let guestN = 6;
        const lookAt = b => { const s = spot(); b.p = { v: 1, n: b.f.nick, p: 'mock.' + b.key, m: 'look', x: r1(s.x), z: r1(s.z) }; };
        const roomAt = (b, i) => { const w = winP(i); if (!w) return lookAt(b); b.p = { v: 1, n: b.f.nick, p: 'mock.' + b.key, m: 'room', x: r2(w.x), y: r2(w.y), z: r2(w.z) }; };
        const next = b => {
          const el = (Date.now() - t0) / 1000, hs = homes(), my = myUnit();
          b.until = Date.now() + 3000 + Math.random() * 5000;
          // 처음 몇 초: 장면 확인용 (✅ 이웃 한 명은 자기 방 · ?mock=me 면 한 명이 내 방에 놀러 와요)
          if (b.i === 3 && b.f.handle && el < 40) { const h = homeOf(b.f.handle); if (h >= 0) { roomAt(b, h); b.until = Date.now() + 8000; return; } }
          if (b.i === 0 && my >= 0 && el > 4 && el < 90) {   // 내 방에 놀러 와서 이리저리 걸어요 (집 무대 좌표)
            roomAt(b, my);
            if (b.p && b.p.m === 'room' && el > 10) Object.assign(b.p, { rx: r1(-1.3 + Math.random() * 2.6), ry: 1.6, rz: r1(-1.2 + Math.random() * 2.4), ra: r1((Math.random() - .5) * 6) });
            b.until = Date.now() + (el > 10 ? 5000 : 7000); return;
          }
          // ?mock=door: 두 명은 1동 안 (현관 · 1층 복도)을 걸어 다녀요
          if (flags.has('door') && (b.i === 4 || b.i === 7)) {
            const s = spot(), f = b.i === 4 ? 0 : 1;
            b.p = { v: 1, n: b.f.nick, p: 'mock.' + b.key, m: 'bld', x: r1(s.x), z: r1(s.z), bd: 0, bf: f,
              rx: r1(f ? -4 + Math.random() * 8 : -2 + Math.random() * 4), rz: r1(f ? .1 + Math.random() * .8 : -1.2 + Math.random() * 3), ra: r1((Math.random() - .5) * 6) };
            b.until = Date.now() + 4000; return;
          }
          // 처음 1분 가까이: 네 명은 공원에 모여 놀아요 (사람이 모인 모습 미리 보기)
          if ([1, 2, 5, 6].includes(b.i) && el < 50 && parkP()) { const s = parkP(); b.p = { v: 1, n: b.f.nick, p: 'mock.' + b.key, m: 'look', x: r1(s.x), z: r1(s.z) }; b.until = Date.now() + 9000; return; }
          const r = Math.random();
          if (r < .58 || !hs.length) lookAt(b);
          else if (r < .8) { const own = b.f.handle && Math.random() < .5 ? homeOf(b.f.handle) : -1; roomAt(b, own >= 0 ? own : hs[Math.floor(Math.random() * hs.length)].i); }
          else if (r < .93) { const s = spot(); b.p = { v: 1, n: b.f.nick, p: 'mock.' + b.key, m: 'game', x: r1(s.x), z: r1(s.z) }; }
          else { const s = shopP() || spot(); b.p = { v: 1, n: b.f.nick, p: 'mock.' + b.key, m: shopP() ? 'shop' : 'look', x: r1(s.x), z: r1(s.z) }; }
        };
        bots.forEach(b => { next(b); b.until = Date.now() + 1500 + Math.random() * 6000; });
        const state = () => {
          if (!S.presence) return {};
          const st = {};
          bots.forEach(b => { if (!b.f.flagged && b.p) st[b.key] = [{ ...b.p, presence_ref: 'r' + b.key }]; });
          guests.slice(0, guestN).forEach(g => { st[g] = [{ v: 1, g: 1, presence_ref: 'r' + g }]; });
          if (mine) st[key] = [{ ...mine, presence_ref: 'me' }];
          return st;
        };
        const sync = () => { if (!gone) try { onSync(state()); } catch (e) { /* */ } };
        const tick = setInterval(() => {
          if (gone) return;
          let ch = false;
          bots.forEach(b => { if (Date.now() > b.until) { next(b); ch = true; } });
          if (Math.random() < .04) { guestN = guestN === 6 ? 7 : 6; ch = true; }
          if (ch) sync();
        }, 1000);
        setTimeout(sync, 400);
        const off = p => { if (!p.presence) sync(); };
        setListeners.add(off);
        return {
          track(p){ mine = p; setTimeout(sync, 60); },
          leave(){ gone = true; clearInterval(tick); setListeners.delete(off); },
          sent: () => 0
        };
      }
    },
    /* ---------- 🛠️ 관리자 (가짜) ---------- */
    admin: {
      async overview(){
        if (!isAdmin()) return { ok: false, err: 'admin' };
        return later(200, { ok: true, ...(v1 ? {} : { v: 2, presence: S.presence, verified_only: S.verifiedOnly, accounts: allAccts().length + Object.keys(reg).length, flagged: allAccts().filter(f => f.flagged).length }),
          locked: S.locked, fileWords: 343,
          messages: S.msgs.slice().reverse().slice(0, 200).map(m => ({ ...m })),
          reports: S.reports.slice().reverse().map(r => ({ ...r, hidden: (S.msgs.find(m => m.id === r.message_id) || { hidden: true }).hidden })),
          bans: [...S.bans.values()].filter(b => b.forever || new Date(b.until) > new Date()), words: S.words.slice().reverse() });
      },
      async hide(id, on = true){ const m = S.msgs.find(q => q.id === id); if (m) { m.hidden = on; m.hidden_reason = on ? 'admin' : null; if (on) emit('onHide', id); } return { ok: !!m }; },
      async del(id){ S.msgs = S.msgs.filter(q => q.id !== id); emit('onHide', id); return { ok: true }; },
      async ban(h, hours, reason){
        h = hNorm(h);
        if (!HANDLE_RE.test(h) && !/^#[0-9a-f]{12}$/.test(h)) return { ok: false, err: 'handle' };
        const f = h[0] === '#' ? allAccts().find(x => '#' + x.pid === h) : null;
        S.bans.set(h, { handle: h, nick: f ? f.nick : null, until: hours ? iso(Date.now() + hours * 3600e3) : null, forever: !hours, strikes: 0, reason: reason || '관리자' });
        return { ok: true };
      },
      async unban(h){ S.bans.delete(hNorm(h)); return { ok: true }; },
      async lock(on){ S.locked = !!on; emit('onLock', S.locked); return { ok: true }; },
      async addWord(w, kind){ const n = hNorm(w).replace(/[^0-9a-z가-힣ㄱ-ㅎ]/g, ''); if (!n) return { ok: false, err: 'word' }; S.words.push({ id: S.words.length + 10, kind: kind || 'bad', word: n }); return { ok: true, word: n }; },
      async removeWord(id){ S.words = S.words.filter(w => w.id !== id); return { ok: true }; },
      async accounts(q){
        if (!isAdmin()) return { ok: false, err: 'admin' };
        const k = nickKey(q || '');
        const mineRows = Object.entries(reg).map(([key, a]) => ({ uid: 'me-' + key, pid: a.pid, nick: a.nick, animal: a.animal, color: a.color, created_at: a.created_at, handle: a.handle || null,
          admin: S.adminAcct === key, reports: 0, reasons: [], flagged: false, suspended: false, suspended_until: null, suspend_reason: null }));
        const rows = [...allAccts().map(f => ({ uid: f.uid, pid: f.pid, nick: f.nick, animal: f.animal, color: f.color, created_at: f.created_at, handle: f.handle, admin: false,
          reports: f.reports, reasons: f.reasons.slice(), flagged: f.flagged, suspended: !!f.suspended, suspended_until: f.suspended ? f.suspended_until || null : null, suspend_reason: f.suspended ? f.suspend_reason || '관리자' : null })), ...mineRows]
          .filter(r => !k || nickKey(r.nick).includes(k) || (r.handle || '').includes(k))
          .sort((a, b) => (b.flagged - a.flagged) || (b.reports - a.reports) || (a.created_at < b.created_at ? 1 : -1));
        return later(200, { ok: true, presence: S.presence, verified_only: S.verifiedOnly, total: allAccts().length + Object.keys(reg).length, accounts: rows });
      },
      async rename(u, nick){
        if (!isAdmin()) return { ok: false, err: 'admin' };
        const f = allAccts().find(x => x.uid === u);
        if (!f) return { ok: false, err: 'missing' };
        const c = checkNick(nick);
        if (!c.ok) return { ok: false, err: 'nick', kind: c.kind };
        if (c.key !== f.key && taken(c.key)) return { ok: false, err: 'nick', kind: 'taken' };
        f.nick = c.nick; f.key = c.key;
        return later(200, { ok: true, nick: c.nick });
      },
      async suspend(u, hours, reason){
        if (!isAdmin()) return { ok: false, err: 'admin' };
        const f = allAccts().find(x => x.uid === u);
        if (!f) return { ok: false, err: u.startsWith('me-') ? 'self' : 'missing' };
        if (hours < 0) { f.suspended = false; f.suspended_until = null; f.suspend_reason = null; }
        else { f.suspended = true; f.suspended_until = hours ? iso(Date.now() + hours * 3600e3) : 'infinity'; f.suspend_reason = reason || '관리자'; }
        return later(200, { ok: true });
      },
      async delAccount(u){
        if (!isAdmin()) return { ok: false, err: 'admin' };
        for (const L of [FAKE, EXTRA]) { const i = L.findIndex(x => x.uid === u); if (i >= 0) { L[i].flagged = true; L.splice(i, 1); return later(250, { ok: true }); } }
        return { ok: false, err: u.startsWith('me-') ? 'self' : 'missing' };
      },
      async clear(u){ const f = allAccts().find(x => x.uid === u); if (!f) return { ok: false, err: 'missing' }; f.flagged = false; f.reports = 0; f.reasons = []; return later(200, { ok: true }); },
      async presence(on){ if (!isAdmin()) return { ok: false, err: 'admin' }; S.presence = !!on; emitSettings(); return later(150, { ok: true }); },
      async chatScope(vo){ if (!isAdmin()) return { ok: false, err: 'admin' }; S.verifiedOnly = !!vo; emitSettings(); return later(150, { ok: true }); }
    },
    /* ---------- 🪙 코인 · 🛍️ 상점 · 🏠 집 넓히기 · 🏆 랭킹 (가짜 · 003_coins.sql 흉내) ---------- */
    async coinStatus(){
      if (v1) return { ok: false, err: 'missing' };
      const a = A(); if (!a) return { ok: false, err: 'login' };
      if (mySusp()) return { ok: false, err: 'suspended' };
      const w = wal(a), d = kday(), y = kday(-1), h = myHandle();
      const st = w.attend === d || w.attend === y ? w.streak : 0;
      return later(90, { ok: true, v: 1, coins: w.coins, total: w.total, today: w.today,
        attend: { done: w.attend === d, streak: st, next: attendCoins(w.attend === y ? w.streak + 1 : w.attend === d ? w.streak : 1) },
        bag: { ...w.bag }, house: h ? { handle: h, lv: houses[h] || 1 } : null });
    },
    async attend(){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      const w = wal(a), d = kday();
      if (w.attend === d) return { ok: false, err: 'done', coins: w.coins, streak: w.streak };
      w.streak = w.attend === kday(-1) ? w.streak + 1 : 1; w.attend = d;
      const got = attendCoins(w.streak); w.coins += got; w.total += got; saveW();
      return later(200, { ok: true, got, coins: w.coins, streak: w.streak });
    },
    async runStart(g){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      if (!COIN.games[g]) return { ok: false, err: 'game' };
      const w = wal(a);
      const id = 'run-' + randKey(10); runs.set(id, { g, t: Date.now(), pid: a.pid }); w.runs++; saveW();
      return later(80, { ok: true, id });
    },
    async runFinish(id, score){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      const r = runs.get(id);
      if (!r || r.pid !== a.pid) return { ok: false, err: 'run' };
      if (r.done) return { ok: false, err: 'done' };
      r.done = true;
      const g = COIN.games[r.g], sec = (Date.now() - r.t) / 1000;
      score = Math.max(0, Math.round(+score || 0));
      if (score > g.cap) return { ok: false, err: 'score' };
      if (!flags.has('fast') && sec < g.minSec) return { ok: false, err: 'time' };
      const w = wal(a), got = coinsFor(r.g, score);
      ec(w).runs[r.g] = (ec(w).runs[r.g] || 0) + 1;
      w.coins += got; w.total += got; w.today += got;
      const wk = kweek(), sc = w.scores, kW = r.g + '|' + wk, kA = r.g + '|all';
      const nw = score > 0 && score > (sc[kW] || 0), na = score > 0 && score > (sc[kA] || 0);
      if (nw) sc[kW] = score; if (na) sc[kA] = score;
      saveW();
      const list = rankRows(r.g, true), me = list.findIndex(x => x.me);
      return later(220, { ok: true, got, coins: w.coins, today: w.today, week: sc[kW] || null, all: sc[kA] || null, new_week: nw, new_all: na, rank: me >= 0 ? list[me].rank : null });
    },
    async buy(k){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      const s = shopInfo(k); if (!s) return { ok: false, err: 'item' };
      const w = wal(a), n = w.bag[k] || 0;
      if (n >= s.cap) return { ok: false, err: 'cap' };
      if (w.coins < s.price) return { ok: false, err: 'coins', coins: w.coins };
      w.coins -= s.price; w.bag[k] = n + 1; saveW();
      return later(260, { ok: true, coins: w.coins, item: k, n: n + 1 });
    },
    async houseUp(){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      const h = myHandle(); if (!h) return { ok: false, err: 'owner' };
      const lv = houses[h] || 1; if (lv >= MAX_LV) return { ok: false, err: 'max' };
      const w = wal(a), pr = HOUSE[lv].price;
      if (w.coins < pr) return { ok: false, err: 'coins', coins: w.coins, price: pr };
      w.coins -= pr; houses[h] = lv + 1; saveW(); SS.set('houses', houses);
      return later(400, { ok: true, lv: lv + 1, coins: w.coins, handle: h });
    },
    async saveHouse(h, data){
      if (!owns(h)) return { ok: false, err: 'owner' };
      if (!checkAny(data)) return { ok: false, err: 'shape' };
      if (data.v === 2) {
        if (data.lv > (houses[hNorm(h)] || 1)) return { ok: false, err: 'level' };
        const miss = bagMissing(data, wal(A()).bag);
        if (miss.length) return { ok: false, err: 'bag', item: miss[0] };
      }
      S.rooms.set(hNorm(h), JSON.parse(JSON.stringify(data))); SS.set('rooms', [...S.rooms]);
      return later(350, { ok: true });
    },
    ranks: async (g, week = true) => (COIN.games[g] ? later(180, { ok: true, game: g, week: !!week, list: rankRows(g, week).slice(0, 20), me: (rankRows(g, week).find(x => x.me) || null) && (({ rank, score }) => ({ rank, score }))(rankRows(g, week).find(x => x.me)) }) : { ok: false, err: 'game' }),
    houseLevels: async () => later(60, Object.fromEntries(Object.entries(houses).filter(([, lv]) => lv >= 2))),
    /* ---------- 💰 경제 · 🏪 장터 · 🎰 오락실 (가짜 · 004_economy.sql 흉내) ---------- */
    async econStatus(){
      if (v1) return { ok: false, err: 'missing' };
      const a = A(); if (!a) return { ok: false, err: 'login', arcade: { ...arc } };
      if (mySusp()) return { ok: false, err: 'suspended' };
      const w = wal(a), e = ec(w), lv = myLv(), ids = ECON.quests.map(q => q.id);
      const quests = questsOf(kday()).map(q => ({ id: q.id, n: Math.min(qCount(w, q.kind), q.n), need: q.n, coin: q.coin, claimed: !!((e.claimed >> ids.indexOf(q.id)) & 1) }));
      const hr = kstHour();
      return later(110, { ok: true, day: kday(), visits: { n: e.visits, coin: ECON.visit.coin }, likes: { gave: e.gave, got: e.got },
        picks: e.phr === hr ? e.picks : 0, pick_hr: hr, pick_cnt: e.pcnt || 0, pick_n: ECON.pickup.n, pick_coin: ECON.pickup.coin, rent: { done: e.rent, coin: rentOf(lv) }, quests,
        arcade: { ...arc, used: e.bet, plays_used: e.plays }, market: { buys: e.buys, max: ECON.market.buysPerDay } });
    },
    async visitRoom(h){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      h = hNorm(h); if (!/^[a-z0-9._]{1,30}$/.test(h)) return { ok: false, err: 'handle' };
      if (myHandle() === h) return { ok: false, err: 'mine' };
      const w = wal(a), e = ec(w);
      if (e.vset.includes(h)) return { ok: false, err: 'done' };
      e.vset.push(h); e.visits++; w.coins += ECON.visit.coin; w.total += ECON.visit.coin; saveW();
      return later(120, { ok: true, got: ECON.visit.coin, coins: w.coins, n: e.visits });
    },
    async likeRoom(h){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      h = hNorm(h); if (!/^[a-z0-9._]{1,30}$/.test(h)) return { ok: false, err: 'handle' };
      if (myHandle() === h) return { ok: false, err: 'mine' };
      const w = wal(a), e = ec(w);
      if (e.liked.includes(h)) return { ok: false, err: 'done' };
      e.liked.push(h); LIKES[h] = (LIKES[h] || 0) + 1; SS.set('likes', LIKES);
      const got = ECON.like.give; e.gave++; w.coins += got; w.total += got;
      saveW();
      return later(160, { ok: true, got, coins: w.coins, likes: likeBase(h) + (LIKES[h] || 0) });
    },
    async roomLikes(h){
      h = hNorm(h); const a = A();
      return later(70, { ok: true, likes: likeBase(h) + (LIKES[h] || 0), mine: !!(a && ec(wal(a)).liked.includes(h)) });
    },
    async rent(){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      const w = wal(a), e = ec(w);
      if (e.rent) return { ok: false, err: 'done' };
      const lv = myLv(), got = rentOf(lv);
      e.rent = true; w.coins += got; w.total += got; saveW();
      return later(200, { ok: true, got, coins: w.coins, lv });
    },
    async pickCoin(i){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      i = i | 0; if (i < 0 || i >= ECON.pickup.n) return { ok: false, err: 'coin' };
      const w = wal(a), e = ec(w), hr = kstHour();
      if (e.phr !== hr) { e.phr = hr; e.picks = 0; }   // 1시간마다 새 동전
      if ((e.picks >> i) & 1) return { ok: false, err: 'done' };
      e.picks |= 1 << i; e.pcnt = (e.pcnt || 0) + 1; w.coins += ECON.pickup.coin; w.total += ECON.pickup.coin; saveW();
      return later(120, { ok: true, got: ECON.pickup.coin, coins: w.coins, picks: e.picks, pick_hr: hr });
    },
    async questClaim(id){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      const q = ECON.quests.find(x => x.id === id);
      if (!q || !questsOf(kday()).some(x => x.id === id)) return { ok: false, err: 'quest' };
      const w = wal(a), e = ec(w), i = ECON.quests.indexOf(q);
      if ((e.claimed >> i) & 1) return { ok: false, err: 'done' };
      if (qCount(w, q.kind) < q.n) return { ok: false, err: 'todo' };
      e.claimed |= 1 << i; w.coins += q.coin; w.total += q.coin; saveW();
      return later(200, { ok: true, got: q.coin, coins: w.coins });
    },
    async sell(k){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      const s = shopInfo(k); if (!s) return { ok: false, err: 'item' };
      const w = wal(a);
      if (bagFree(w, k) < 1) return { ok: false, err: 'used' };
      w.bag[k]--; if (w.bag[k] <= 0) delete w.bag[k];
      const got = sellPrice(s.price); w.coins += got; w.total += got; saveW();
      return later(200, { ok: true, got, coins: w.coins, n: w.bag[k] || 0 });
    },
    market: {
      async browse(k){
        const a = A(), now = Date.now();
        const list = MK.filter(m => !m.sold && !m.back && m.ends > now && (!k || m.item === k)).map(m => {
          const f = m.seller === 'me' ? (a || null) : FAKE.find(x => x.pid === m.seller);
          if (!f || f.flagged || f.suspended) return null;
          return { id: m.id, item: m.item, price: m.price, ends: iso(m.ends), nick: f.nick, animal: f.animal, color: f.color, pid: f.pid, v: !!f.handle, mine: !!a && m.seller === 'me' && m.owner === a.pid };
        }).filter(Boolean).sort((x, y) => x.price - y.price).slice(0, 60);
        return later(160, { ok: true, list });
      },
      async mine(){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        const w = wal(a), now = Date.now(); let returned = 0;
        MK.filter(m => m.owner === a.pid).forEach(m => {
          // 화면 확인용: 올리고 40초 지나면 가짜 이웃이 사 가요
          if (!m.sold && !m.back && now - m.at > 40e3 && m.ends > now) { m.sold = true; w.coins += marketNet(m.price); w.total += marketNet(m.price); }
          if (!m.sold && !m.back && m.ends <= now && (w.bag[m.item] || 0) < (shopInfo(m.item) || { cap: 1 }).cap) { w.bag[m.item] = (w.bag[m.item] || 0) + 1; m.back = true; returned++; }
        });
        saveW(); SS.set('market', MK);
        const mine = MK.filter(m => m.owner === a.pid).sort((x, y) => y.at - x.at).slice(0, 20);
        return later(150, { ok: true, returned, open: mine.filter(m => !m.sold && !m.back).length,
          list: mine.map(m => ({ id: m.id, item: m.item, price: m.price, ends: iso(m.ends), sold: !!m.sold, back: !!m.back, net: marketNet(m.price) })) });
      },
      async list(k, price){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        const s = shopInfo(k); if (!s) return { ok: false, err: 'item' };
        const [lo, hi] = marketRange(s.price); price = Math.round(+price || 0);
        if (price < lo || price > hi) return { ok: false, err: 'price', min: lo, max: hi };
        const w = wal(a);
        if (MK.filter(m => m.owner === a.pid && !m.sold && !m.back).length >= ECON.market.maxList) return { ok: false, err: 'full' };
        if (bagFree(w, k) < 1) return { ok: false, err: 'used' };
        w.bag[k]--; if (w.bag[k] <= 0) delete w.bag[k];
        const m = { id: ++mkId, seller: 'me', owner: a.pid, item: k, price, at: Date.now(), ends: Date.now() + ECON.market.days * 86400e3 };
        MK.push(m); saveW(); SS.set('market', MK);
        return later(220, { ok: true, id: m.id });
      },
      async cancel(id){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        const m = MK.find(x => x.id === id && x.owner === a.pid); if (!m) return { ok: false, err: 'gone' };
        if (m.sold || m.back) return { ok: false, err: 'sold' };
        const w = wal(a);
        if ((w.bag[m.item] || 0) >= (shopInfo(m.item) || { cap: 1 }).cap) return { ok: false, err: 'cap' };
        w.bag[m.item] = (w.bag[m.item] || 0) + 1; m.back = true; saveW(); SS.set('market', MK);
        return later(180, { ok: true });
      },
      async buy(id){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        const m = MK.find(x => x.id === id);
        if (!m || m.back || m.ends <= Date.now()) return { ok: false, err: 'gone' };
        if (m.sold) return { ok: false, err: 'sold' };
        if (m.owner === a.pid) return { ok: false, err: 'mine' };
        const f = FAKE.find(x => x.pid === m.seller); if (!f || f.flagged || f.suspended) return { ok: false, err: 'gone' };
        const w = wal(a), e = ec(w), have = w.bag[m.item] || 0;
        if (e.buys >= ECON.market.buysPerDay) return { ok: false, err: 'max' };
        if (have >= (shopInfo(m.item) || { cap: 1 }).cap) return { ok: false, err: 'cap' };
        if (w.coins < m.price) return { ok: false, err: 'coins', coins: w.coins };
        w.coins -= m.price; w.bag[m.item] = have + 1; m.sold = true; e.buys++; saveW(); SS.set('market', MK);
        return later(260, { ok: true, coins: w.coins, item: m.item, n: have + 1 });
      }
    },
    async arcade(g, bet, pick){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      if (!arc.on) return { ok: false, err: 'off' };
      const G = ECON.games[g]; if (!G) return { ok: false, err: 'game' };
      bet = Math.round(+bet || 0);
      if (bet < arc.min || bet > arc.max) return { ok: false, err: 'bet', min: arc.min, max: arc.max };
      const w = wal(a), e = ec(w);
      if (arc.plays > 0 && e.plays >= arc.plays) return { ok: false, err: 'plays' };
      if (arc.day > 0 && e.bet + bet > arc.day) return { ok: false, err: 'day', left: Math.max(0, arc.day - e.bet) };
      if (w.coins < bet) return { ok: false, err: 'coins', coins: w.coins };
      const r = Math.random(), ri = n => Math.floor(Math.random() * n);
      let win = 0, result;
      if (g === 'coin') {
        if (pick !== 'h' && pick !== 't') return { ok: false, err: 'pick' };
        const side = r < .5 ? 'h' : 't';
        if (side === pick) win = Math.floor(bet * G.pay / 100);
        result = { side, pick };
      } else if (g === 'slot') {
        const ic = G.icons, k = Math.floor(r * 1000); let cum = 0, kind = 'lose', pay = 0;
        for (const [n, p, kd] of G.table) { cum += n; if (k < cum) { kind = kd; pay = p; break; } }
        let reels;
        if (kind === 'jack') reels = [ic[0], ic[0], ic[0]];
        else if (kind === 'three') { const x = ic[1 + ri(ic.length - 1)]; reels = [x, x, x]; }
        else if (kind === 'two') { const x = ic[ri(ic.length)]; let y; do y = ic[ri(ic.length)]; while (y === x); reels = [x, x, x]; reels[ri(3)] = y; }
        else { const x = ic[ri(ic.length)]; let y, z; do y = ic[ri(ic.length)]; while (y === x); do z = ic[ri(ic.length)]; while (z === x || z === y); reels = [x, y, z]; }
        win = Math.floor(bet * pay / 100); result = { reels, kind };
      } else {
        const k = Math.floor(r * G.slots.length); win = Math.floor(bet * G.slots[k] / 100); result = { slot: k };
      }
      w.coins += win - bet; w.total += Math.max(0, win - bet); e.bet += bet; e.plays++; saveW();
      arcLog.push({ pid: a.pid, bet, win });
      return later(120, { ok: true, game: g, bet, win, coins: w.coins, result, used: e.bet, plays: e.plays });
    },
    arcadeSet: async () => later(60, { ...arc }),
    async econNews(){
      if (v1) return { ok: false, err: 'missing' };
      const a = A(); if (!a) return { ok: false, err: 'login' };
      seedFor(a);
      const now = Date.now();
      return later(70, { ok: true, trades_in: TR.filter(t => t.to === a.pid && t.status === 'open' && t.ends > now && visibleWho(whoOf(t.from))).length,
        trades_new: TR.filter(t => t.from === a.pid && !t.seen && t.status !== 'open').length, gifts: (GIFTS[a.pid] || []).slice() });
    },
    async giftClaim(id){
      const a = A(); if (!a) return { ok: false, err: 'login' };
      const L = GIFTS[a.pid] || [], take = L.filter(g => id == null || g.id === id);
      if (!take.length) return { ok: false, err: 'gone' };
      GIFTS[a.pid] = L.filter(g => !take.includes(g));
      const got = take.reduce((x, g) => x + g.amount, 0), w = wal(a);
      w.coins += got; w.total += got; saveW(); saveG();
      return later(200, { ok: true, got, n: take.length, coins: w.coins });
    },
    trade: {
      async bag(pid){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        const f = whoOf(pid);
        if (!visibleWho(f)) return { ok: false, err: 'who' };
        if (f.pid === a.pid) return { ok: false, err: 'self' };
        const w = wal(a), mine = Object.fromEntries(Object.keys(w.bag).map(k => [k, bagFree(w, k)]).filter(([, n]) => n > 0));
        return later(140, { ok: true, who: whoOut(f), theirs: { ...(FB[pid] || {}) }, mine, coins: w.coins });
      },
      async offer(pid, give, want){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        const f = whoOf(pid);
        if (!visibleWho(f)) return { ok: false, err: 'who' };
        if (f.pid === a.pid) return { ok: false, err: 'self' };
        give = cleanSide(give); want = cleanSide(want);
        const e = tradeCheck(give, want, priceK) || tradeHas(a.pid, give);
        if (e) return { ok: false, err: e };
        const now = Date.now(), mine = TR.filter(t => t.from === a.pid);
        if (mine.filter(t => t.status === 'open' && t.ends > now).length >= ECON.trade.open) return { ok: false, err: 'full' };
        if (mine.some(t => t.to === pid && t.status === 'open' && t.ends > now)) return { ok: false, err: 'pair' };
        if (mine.filter(t => kday() === new Date(t.at + 9 * 3600e3).toISOString().slice(0, 10)).length >= ECON.trade.sendPerDay) return { ok: false, err: 'many' };
        const t = { id: ++trId, from: a.pid, to: pid, give, want, status: 'open', at: now, ends: now + ECON.trade.hours * 3600e3, seen: false };
        TR.push(t); saveTR();
        return later(220, { ok: true, id: t.id });
      },
      async box(){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        const now = Date.now();
        TR.forEach(t => {
          if (t.status === 'open' && t.ends <= now && (t.from === a.pid || t.to === a.pid)) { t.status = 'gone'; t.why = 'time'; t.done_at = now; }
          // 화면 확인용: 내가 보낸 제안은 25초 뒤 가짜 이웃이 답해요 (가진 물건이면 수락 · 아니면 거절)
          if (t.status === 'open' && t.from === a.pid && now - t.at > 25e3) {
            if (tradeHas(t.to, t.want) || tradeHas(a.pid, t.give)) { t.status = 'no'; t.done_at = now; }
            else if (tradeFits(a.pid, t.give, t.want)) { t.status = 'gone'; t.why = 'cap'; t.done_at = now; }
            else { tradeMove(a.pid, t.to, t.give); tradeMove(t.to, a.pid, t.want); t.status = 'done'; t.done_at = now; saveW(); }
          }
        });
        const inn = TR.filter(t => t.to === a.pid && t.status === 'open' && visibleWho(whoOf(t.from))).sort((x, y) => y.at - x.at)
          .map(t => ({ ...whoOut(whoOf(t.from)), id: t.id, give: t.give, want: t.want, ends: iso(t.ends), at: iso(t.at) }));
        const out = TR.filter(t => t.from === a.pid && whoOf(t.to)).sort((x, y) => y.at - x.at).slice(0, 15)
          .map(t => ({ ...whoOut(whoOf(t.to)), id: t.id, give: t.give, want: t.want, ends: iso(t.ends), status: t.status, why: t.why || null, done_at: t.done_at ? iso(t.done_at) : null, new: !t.seen && t.status !== 'open' }));
        TR.forEach(t => { if (t.from === a.pid && t.status !== 'open') t.seen = true; });
        saveTR();
        return later(160, { ok: true, in: inn, out, done: doneToday(a.pid), max: ECON.trade.perDay, open: TR.filter(t => t.from === a.pid && t.status === 'open').length });
      },
      async accept(id){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        const t = TR.find(x => x.id === id && x.to === a.pid);
        if (!t) return { ok: false, err: 'gone' };
        if (t.status !== 'open') return { ok: false, err: 'done' };
        if (t.ends <= Date.now() || !visibleWho(whoOf(t.from))) return { ok: false, err: 'gone' };
        if (doneToday(a.pid) >= ECON.trade.perDay) return { ok: false, err: 'max' };
        if (tradeHas(t.from, t.give)) { t.status = 'gone'; t.why = 'short'; saveTR(); return { ok: false, err: 'their' }; }
        const e = tradeHas(a.pid, t.want); if (e) return { ok: false, err: e };
        if (tradeFits(a.pid, t.want, t.give)) return { ok: false, err: 'cap' };
        tradeMove(t.from, a.pid, t.give); tradeMove(a.pid, t.from, t.want);
        t.status = 'done'; t.done_at = Date.now(); saveW(); saveTR();
        return later(260, { ok: true, coins: wal(a).coins });
      },
      async reject(id){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        const t = TR.find(x => x.id === id && x.to === a.pid && x.status === 'open');
        if (!t) return { ok: false, err: 'gone' };
        t.status = 'no'; t.done_at = Date.now(); saveTR();
        return later(150, { ok: true });
      },
      async cancel(id){
        const a = A(); if (!a) return { ok: false, err: 'login' };
        const t = TR.find(x => x.id === id && x.from === a.pid && x.status === 'open');
        if (!t) return { ok: false, err: 'gone' };
        t.status = 'cancel'; t.done_at = Date.now(); t.seen = true; saveTR();
        return later(150, { ok: true });
      }
    },
    async adminGive(u, amount, reason){
      if (!isAdmin()) return { ok: false, err: 'admin' };
      amount = Math.round(+amount || 0);
      if (amount < 1 || amount > ECON.gift.max) return { ok: false, err: 'amount', max: ECON.gift.max };
      const r = String(u).startsWith('me-') ? reg[String(u).slice(3)] : [...FAKE, ...EXTRA].find(x => x.uid === u);
      if (!r) return { ok: false, err: 'account' };
      const why = String(reason || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, ECON.gift.reasonMax);
      (GIFTS[r.pid] = GIFTS[r.pid] || []).push({ id: Date.now() % 1e9 + Math.floor(Math.random() * 1000), amount, reason: why, at: iso(Date.now()) });
      GLOG.unshift({ batch: GLOG.length + 1, amount, reason: why, n: 1, claimed: 0, at: iso(Date.now()), nick: r.nick });
      saveG();
      return later(220, { ok: true, n: 1, batch: GLOG.length });
    },
    async adminGiveAll(amount, reason, verified){
      if (!isAdmin()) return { ok: false, err: 'admin' };
      amount = Math.round(+amount || 0);
      if (amount < 1 || amount > ECON.gift.max) return { ok: false, err: 'amount', max: ECON.gift.max };
      const why = String(reason || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, ECON.gift.reasonMax);
      const who = [...Object.values(reg), ...FAKE].filter(x => !x.flagged && !x.suspended && (!verified || x.handle));
      who.forEach((x, i) => (GIFTS[x.pid] = GIFTS[x.pid] || []).push({ id: Date.now() % 1e9 + i, amount, reason: why, at: iso(Date.now()) }));
      GLOG.unshift({ batch: GLOG.length + 1, amount, reason: why, n: who.length, claimed: 0, at: iso(Date.now()), nick: null });
      saveG();
      return later(260, { ok: true, n: who.length, batch: GLOG.length });
    },
    async adminGifts(){
      if (!isAdmin()) return { ok: false, err: 'admin' };
      const trades = TR.filter(t => t.status === 'done').sort((x, y) => y.done_at - x.done_at).slice(0, 30)
        .map(t => ({ id: t.id, give: t.give, want: t.want, done_at: iso(t.done_at), from_nick: (whoOf(t.from) || {}).nick, to_nick: (whoOf(t.to) || {}).nick }));
      if (!trades.length) trades.push({ id: 1, give: { items: { sled: 1 }, coins: 0 }, want: { items: {}, coins: 70 }, done_at: iso(Date.now() - 20 * 60e3), from_nick: '별빛토끼', to_nick: '라면왕' });
      return later(180, { ok: true, gifts: GLOG.slice(0, 20), trades, today: { trades: trades.length, gifts: GLOG.reduce((x, g) => x + g.amount * g.n, 0) } });
    },
    async adminArcade(o = {}){
      if (!isAdmin()) return { ok: false, err: 'admin' };
      const cl = (v, lo, hi) => Math.min(hi, Math.max(lo, v | 0));
      if (o.on != null) arc.on = !!o.on;
      if (o.min != null) arc.min = cl(o.min, 1, 1000);
      if (o.max != null) arc.max = cl(o.max, 1, 1000);
      if (o.day != null) arc.day = cl(o.day, 0, 100000);
      if (o.plays != null) arc.plays = cl(o.plays, 0, 1000);
      arc.max = Math.max(arc.max, arc.min); SS.set('arcade', arc);
      const today = { plays: arcLog.length + 37, bet: arcLog.reduce((s, x) => s + x.bet, 0) + 640, win: arcLog.reduce((s, x) => s + x.win, 0) + 571, people: new Set(arcLog.map(x => x.pid)).size + 9 };
      return later(200, { ok: true, set: { ...arc }, today });
    },
    client: async () => null,
    onAuth(cb){ authL.add(cb); setTimeout(() => { if (authL.has(cb)) cb('INITIAL_SESSION', authUser()); }, 0); return () => authL.delete(cb); },
    async saveSync(data){
      const a = A();
      if (!a) return { ok: false, err: 'login' };
      saves[a.pid] = mergeSave(saveOf(a), cleanSave(data)); SS.set('saves', saves);
      return later(250, { ok: true, data: JSON.parse(JSON.stringify(saves[a.pid])) });
    },
    // 화면 확인용: 로그인 · 로그아웃 흉내 (콘솔 GAME.mockAuth(true/false))
    mockAuth(on){
      if (v1) return false;
      if (on) { if (!A()) startAs('노을산책', { animal: 'rabbit', color: 'peach' }); SS.set('session', acct); }
      else { acct = null; SS.set('session', null); }
      authEmit(on ? 'SIGNED_IN' : 'SIGNED_OUT');
      return !!on;
    },
    mockServer: () => (A() ? JSON.parse(JSON.stringify(saveOf(A()))) : null),
    hasSession: async () => true
  };
  return net;
}
