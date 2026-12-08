/* 🤝 주민 기능 (서버 Supabase · js/game/net.js) — config.supabase 가 있을 때만 (없으면 아무것도 안 보여요)
   ✋ 내 방 인증: 방 보기 '✋ 내 방이에요' → 아이디 → 숫자 4자리 코드 → 인스타 최신 릴스에 '인증 4821' 댓글
      → -lanseon-inbox 의 GitHub Actions 가 10분마다 확인 → owners 에 내 계정 ↔ 아이디 → 여기서 "✅ 인증됐어요!" + 꽃가루
      (002_accounts.sql 이 있으면 👤 계정으로 로그인한 사람만 · 인증은 계정에 남아요. 없으면 예전처럼 이 기기에)
   🎨 내 방 꾸미기: ✅ 인증한 계정만 자기 방만. 고르기만 해요 (글자 입력 없음) → rooms 테이블 (누가 들어와도 꾸민 방)
   💬 동네 수다: 단지 전체 열린 채팅방 하나 · 읽기는 누구나 · 쓰기는 로그인한 계정 (config.chat.verifiedOnly 가 true면 ✅ 주민만, 기본)
      이름 = 닉네임 (+ ✅ 면 동·호수) · 금지어 검사(브라우저 + 서버) · 길게 눌러 신고 · 🙈 안 보기
   🛠️ 관리자 (?admin): 👥 계정(닉네임 바꾸기·정지·삭제·신고 확인·🟢 온라인 표시 끄기) · 메시지·신고·금지·금지어·채팅 잠금 */
import * as THREE from 'three';
import { C } from '../world/palette.js';
import { checkChat, BLOCK_MSG, CHAT } from '../chat-rules.js';
import { PAPERS, FLOORS, RUGS, WINS, COLORS, COLOR_NAMES, PROPS, PROP_GROUPS, PROP_IDS, MAX_PROPS, SPAN, propInfo, checkRoom, tidyRoom, sameRoom } from '../room-style.js';
import { checkAny } from '../room-items.js';
import { createDecor2 } from './decor2.js';
import { HANDLE_RE, quietNow } from './net.js';
import { NICK_MSG } from '../account-rules.js';
import { avatarSVG } from './avatar.js';
import { labelOf } from './econ.js';
import { ECON } from '../econ-rules.js';
import { $, esc, toast, showSheet, closeSheet, sheetOpen, copyLink, store } from './ui.js';
import { sfx } from './sfx.js';
import { OWNER_ID, OFFICE_ROOM } from './office.js';

const hNorm = s => String(s == null ? '' : s).toLowerCase().trim().replace(/^@+/, '').replace(/\s+/g, '');
const clone = o => JSON.parse(JSON.stringify(o));
const two = n => String(n).padStart(2, '0');
const kstText = iso => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3); return (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일 ' + d.getUTCHours() + '시 ' + two(d.getUTCMinutes()) + '분'; };
function ago(iso){
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 50) return '방금'; if (s < 3600) return Math.round(s / 60) + '분 전'; return Math.floor(s / 3600) + '시간 전';
}
// 꽃가루 (인증 완료)
export function confetti(n = 70){
  const box = document.createElement('div'); box.className = 'confetti';
  const cols = [C.gold, C.orange, C.coral, C.peach, C.pale, C.lg, C.blue, C.lilac];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.style.left = (Math.random() * 100).toFixed(1) + '%';
    p.style.background = cols[i % cols.length];
    p.style.animationDuration = (1.7 + Math.random() * 1.4).toFixed(2) + 's';
    p.style.animationDelay = (Math.random() * .5).toFixed(2) + 's';
    p.style.setProperty('--dx', ((Math.random() - .5) * 160).toFixed(0) + 'px');
    p.style.setProperty('--r', ((Math.random() - .5) * 1400).toFixed(0) + 'deg');
    if (i % 3 === 0) p.style.borderRadius = '50%';
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3800);
}

export function createSocial({ net, CFG, residents, byKey, G, demoOn, coins = null, hooks }){
  const igAt = String(CFG.verifyAt || CFG.instagram || '').trim().replace(/^@+/, '');
  const igURL = igAt ? 'https://www.instagram.com/' + encodeURIComponent(igAt) + '/' : '';
  const realDemo = demoOn && net.kind === 'real';   // 가짜 주민 미리 보기 + 진짜 서버 → 인증·꾸미기는 안 해요
  let me = { uid: null, handle: null, admin: false, rules: false, banned: false, locked: false, account: null, old_handle: null, verified_only: true };
  const v2 = () => me.v === 2;                                    // 002_accounts.sql 이 들어간 서버 (👤 계정)
  const cfgVO = !(CFG.chat && CFG.chat.verifiedOnly === false);   // 수다 글쓰기: ✅ 주민만 (기본) · false = 로그인한 계정 모두
  const needVerify = () => cfgVO || me.verified_only !== false;   // 서버 스위치(app_settings)가 기준 · config 가 더 엄격하면 config 대로
  const blocked = pid => !!(pid && hooks.isBlocked && hooks.isBlocked(pid));
  let verified = new Set();
  const rooms = new Map();   // 아이디 → 꾸민 방 (null = 원래 방)
  // 🎨 집 꾸미기 v2 (코인 서버 003 이 있을 때 · js/game/decor2.js) — 없으면 아래 예전 꾸미기(v1) 그대로
  const decor2 = coins ? createDecor2({ net, coins, hooks: {
    stage: () => hooks.stage(), canvas: hooks.canvas,
    remount: o => hooks.remount(o), toHouse: (r, v1) => hooks.toHouse(r, v1),
    saved: r => rooms.get(r.key) || null, storeSaved: (r, data) => rooms.set(r.key, data),
    refreshRoom: () => refreshRoom(), leaveModel: () => hooks.leaveModel(), confetti: () => confetti(), openGames: () => hooks.openGames()
  } }) : null;
  const d2on = () => !!(decor2 && decor2.active());

  document.body.classList.add('net');
  const unitOf = h => { const r = byKey.get(h); return r ? G.unitName(r.i) : ''; };

  /* ---------- 시작 · 내 상태 (main.js 가 계정·온라인 표시에도 같이 나눠 줘요) ---------- */
  async function init(){
    const [st, vs] = await Promise.all([net.status(), net.verified()]);
    verified = vs || new Set();
    hooks.status(st);
    resumeVerify();
  }
  function setStatus(st){
    if (!st || st.offline) return;
    me = Object.assign(me, st);
    if (me.handle) verified.add(me.handle);
    refreshRoom();
    if (chat.open) { renderFoot(); renderList(false); }
  }
  const pullStatus = () => net.status().then(st => { hooks.status(st); return st; });

  /* ======================================================================
     ✋ 내 방 인증
     ====================================================================== */
  let vStop = null, vTimer = 0, vReq = null;
  const canVerify = () => !realDemo;
  function verifyStartHTML(r, msg = ''){
    return '<div class="unitchip">✋ 내 방 인증</div><h2>' + (r ? '이 방 주인인가요?' : '내 방 연결하기') + '</h2>' +
      '<p>인스타 아이디를 써 주세요. 인증하면 ' + (v2() ? '계정에 <em>✅ 주민</em> 표시가 붙고, ' : '') + '<em>🎨 방 꾸미기</em>와 <em>💬 동네 수다</em> 글쓰기를 할 수 있어요.</p>' +
      '<div class="vin"><span>@</span><input id="vId" type="text" inputmode="email" placeholder="인스타 아이디" value="' + esc(r ? r.id : '') + '" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" maxlength="31" aria-label="인스타 아이디"></div>' +
      '<p id="vErr" class="verr" role="alert">' + esc(msg) + '</p>' +
      '<button class="btn primary big2" data-act="vReq">🔢 인증 코드 받기</button>' +
      '<ul class="notes"><li>입주민 명단에 있는 아이디만 인증할 수 있어요</li>' +
      (v2() ? '<li>인증은 <b>내 계정</b>에 남아요 (다른 기기에서도 로그인하면 그대로)</li>' : '<li>인증은 <b>이 기기</b>에만 남아요 (다른 기기에선 다시 인증)</li>') +
      '<li>코드는 30분 동안 쓸 수 있어요 · 30분에 3번까지</li></ul>' +
      '<button class="btn ghost" data-close>닫기</button>';
  }
  function openVerify(r){
    if (!canVerify()) { toast('가짜 주민 미리 보기에서는 인증할 수 없어요'); return; }
    if (v2() && !me.account) { closeSheet(true); hooks.openLogin('✋ 내 방 인증은 계정으로 로그인한 다음에 해요 · 인증하면 계정에 ✅ 주민 표시가 붙어요'); return; }
    if (v2() && me.account.suspended) { toast('⏸ 이용 정지 중이라 인증할 수 없어요'); return; }
    const p = store.get('verify', null);
    if (p && vReq && p.id === vReq.id && new Date(p.expires_at) > new Date()) { showCode(p); return; }
    showSheet('sheet', verifyStartHTML(r));
    const inp = $('vId');
    if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') requestCode(); });
  }
  async function requestCode(){
    const inp = $('vId'), err = $('vErr'), btn = document.querySelector('[data-act=vReq]');
    if (!inp) return;
    const h = hNorm(inp.value);
    const say = m => { if (err) err.textContent = m; };
    if (!h) { say('인스타 아이디를 써 주세요'); return; }
    if (!HANDLE_RE.test(h)) { say('인스타 아이디는 영어 소문자·숫자·마침표(.)·밑줄(_)만 써요'); return; }
    if (!byKey.has(h)) { say('@' + h + ' 님은 아직 입주민 명단에 없어요 · 인스타 댓글로 입주 신청하면 다음 화에 방이 생겨요'); return; }
    if (btn) { btn.disabled = true; btn.textContent = '코드 만드는 중…'; }
    const res = await net.requestVerify(h);
    if (btn) { btn.disabled = false; btn.textContent = '🔢 인증 코드 받기'; }
    if (!res || !res.ok) {
      const e = res && res.err;
      if (e === 'account' || e === 'login') { closeSheet(true); pullStatus(); hooks.openLogin('✋ 내 방 인증은 계정으로 로그인한 다음에 해요'); return; }
      say(e === 'rate' ? '코드는 30분에 3번까지 받을 수 있어요 · ' + (res.retry_at ? kstText(res.retry_at) + ' 뒤에' : '조금 뒤에') + ' 다시 해 주세요'
        : e === 'handle' ? '아이디 모양이 이상해요' : e === 'suspended' ? '⏸ 이용 정지 중이라 인증할 수 없어요' : '연결이 잠깐 끊겼어요 · 다시 눌러 주세요');
      return;
    }
    if (res.already) { me.handle = res.handle; verified.add(res.handle); verifyDone(res.handle, false); return; }
    const p = { id: res.id, handle: res.handle, code: res.code, expires_at: res.expires_at };
    store.set('verify', p);
    showCode(p);
    watch(p);
  }
  function codeHTML(p){
    const left = Math.max(0, (new Date(p.expires_at) - Date.now()) / 1000);
    return '<div class="unitchip">✋ 내 방 인증 · @' + esc(p.handle) + '</div>' +
      '<div class="vcode"><small>인증 코드</small><b>인증 ' + esc(p.code) + '</b></div>' +
      '<p class="big">' + (igAt ? '<em>@' + esc(igAt) + '</em> ' : '') + '최신 릴스에 <em>\'인증 ' + esc(p.code) + '\'</em> 댓글을 달아 주세요.</p>' +
      '<p class="muted">10분 안에 확인돼요 · 확인되면 이 화면이 저절로 바뀌어요<br>꼭 <b>@' + esc(p.handle) + '</b> 계정으로 달아 주세요</p>' +
      '<div class="vrow"><button class="btn" data-act="vCopy">📋 코드 복사</button>' + (igURL ? '<a class="btn primary" href="' + igURL + '" target="_blank" rel="noopener">📷 인스타 열기</a>' : '') + '</div>' +
      '<div class="vstat"><i class="spin"></i> 확인 기다리는 중 · 남은 시간 <b id="vLeft">' + Math.floor(left / 60) + ':' + two(Math.floor(left % 60)) + '</b></div>' +
      '<button class="btn ghost" data-act="vAgain">↺ 다른 아이디로 · 코드 다시 받기</button>';
  }
  function showCode(p){
    vReq = p;
    showSheet('sheet', codeHTML(p));
    clearInterval(vTimer);
    vTimer = setInterval(() => {
      const el = $('vLeft');
      if (!el) { clearInterval(vTimer); return; }
      const left = Math.max(0, (new Date(p.expires_at) - Date.now()) / 1000);
      el.textContent = Math.floor(left / 60) + ':' + two(Math.floor(left % 60));
    }, 1000);
  }
  function watch(p){
    if (vStop) vStop();
    vReq = p;
    vStop = net.watchVerify(p.id, row => {
      if (!row || row.status === 'pending') return;
      vStop && vStop(); vStop = null; store.set('verify', null);
      if (row.status === 'done') { me.handle = row.handle || p.handle; verified.add(me.handle); verifyDone(me.handle, true); }
      else verifyFail(p, row);
    });
  }
  function resumeVerify(){
    const p = store.get('verify', null);
    if (!p || !p.id) return;
    if (new Date(p.expires_at).getTime() + 16 * 60e3 < Date.now()) { store.set('verify', null); return; }
    vReq = p; watch(p);
  }
  // 인스타에 갔다가 돌아오면 바로 한 번 더 확인
  document.addEventListener('visibilitychange', () => { if (!document.hidden && vReq && vStop) { net.verifyRow(vReq.id).then(row => { if (row && row.status !== 'pending' && vStop) { vStop(); vStop = null; store.set('verify', null); if (row.status === 'done') { me.handle = row.handle; verified.add(me.handle); verifyDone(me.handle, true); } else verifyFail(vReq, row); } }); } });
  function verifyDone(h, party){
    vReq = null; clearInterval(vTimer);
    pullStatus();
    refreshRoom();
    if (party) { confetti(); sfx.play('clear'); }
    showSheet('sheet', '<div class="vdone"><div class="vbig">✅</div><h2>인증됐어요!</h2><p class="big">@' + esc(h) + ' 님, 이제 이 방의 주인이에요</p>' +
      '<p class="muted">🎨 내 방 꾸미기 · 💬 동네 수다 글쓰기를 할 수 있어요<br>' + (v2() ? '(내 계정에 ✅ 주민 표시 · 다른 기기에서도 로그인하면 그대로)' : '(이 기기에서만 · 다른 기기에선 다시 인증)') + '</p></div>' +
      '<button class="btn primary big2" data-act="dMine">🎨 내 방 꾸미러 가기</button><button class="btn" data-act="chat">💬 동네 수다 가기</button><button class="btn ghost" data-close>닫기</button>');
  }
  function verifyFail(p, row){
    vReq = null; clearInterval(vTimer);
    const why = row.reason || (row.status === 'expired' ? '30분 안에 인증 댓글을 못 찾았어요' : '확인하지 못했어요');
    const html = '<div class="unitchip">✋ 내 방 인증 · @' + esc(p.handle) + '</div><h2>❌ 인증하지 못했어요</h2><p class="big">' + esc(why) + '</p>' +
      '<ul class="notes"><li>댓글은 꼭 <b>@' + esc(p.handle) + '</b> 계정으로</li><li>코드 숫자 4자리를 그대로 · 예: 인증 ' + esc(p.code) + '</li></ul>' +
      '<button class="btn primary" data-act="vAgain">🔢 코드 다시 받기</button><button class="btn ghost" data-close>닫기</button>';
    if (sheetOpen() && sheetOpen() !== 'sheet') toast('❌ 인증하지 못했어요 · ' + why, 3600);
    else showSheet('sheet', html);
  }

  /* ---------- 방 보기 이름표: ✅ · 버튼 ---------- */
  const isMine = r => !!(r && me.handle && me.handle === r.key);
  function refreshRoom(){
    const r = hooks.room();
    const box = $('rmOwn');
    if (!box) return;
    if (!r || realDemo) { box.hidden = true; box.innerHTML = ''; return; }
    const v = $('rmName') && $('rmName').querySelector('.vchk');
    if (verified.has(r.key) && !v && $('rmName')) { const sp = document.createElement('span'); sp.className = 'vchk'; sp.title = '인증한 주인'; sp.textContent = '✅'; $('rmName').querySelector('.id').after(sp); hooks.fitTag && hooks.fitTag(); }
    if (isMine(r)) { box.hidden = false; box.innerHTML = '<button class="btn sm primary" data-act="decor">🎨 내 방 꾸미기</button>'; }
    else if (v2() && !me.account && me.old_handle === r.key) { box.hidden = false; box.innerHTML = '<button class="btn sm primary" data-act="acctNew">👤 계정 만들고 내 방 이어가기</button>'; }
    else if (!me.handle) { box.hidden = false; box.innerHTML = '<button class="btn sm" data-act="verify">✋ 내 방이에요</button>'; }
    else { box.hidden = true; box.innerHTML = ''; }
    hooks.relayout && hooks.relayout();
  }
  const tagInfo = r => ({ verified: !realDemo && verified.has(r.key) });

  /* ---------- 꾸민 방 불러오기 (그 방에 들어갈 때 · 늦으면 원래 방) ---------- */
  function customFor(r, ms = 1500){
    if (!r || realDemo) return Promise.resolve(null);
    if (rooms.has(r.key)) return Promise.resolve(rooms.get(r.key));
    const p = net.room(r.key).then(d => { const c = d && checkAny(d) ? d : null; rooms.set(r.key, c); return c; }).catch(() => null);   // v1 = 예전 방 · v2 = 집 (js/room-items.js)
    return Promise.race([p, new Promise(res => setTimeout(() => res(null), ms))]);
  }

  /* ======================================================================
     🎨 내 방 꾸미기
     ====================================================================== */
  let D = null;   // { r, draft, start, sel, tab, group, timer }
  const decorActive = () => !!D || d2on();
  // 원래 방 → 꾸미기 처음 모습
  function fromBase(set){
    const b = set.base || {}, o = set.orig || {};
    const ok = (k, list, def) => (list.includes(k) ? k : def);
    const props = (b.props || []).map(p => {
      let k = p.k; if (!PROP_IDS.includes(k) && PROP_IDS.includes(String(k).split(':')[0])) k = String(k).split(':')[0];
      return PROP_IDS.includes(k) ? { k, x: p.x, z: p.z, r: p.r } : null;
    }).filter(Boolean);
    return tidyRoom({ v: 1, paper: ok(o.paper, PAPERS.map(p => p[0]), 'plaster'), wall: ok(b.wall, COLORS.wall, 'cream'), floor: ok(o.floor, FLOORS.map(p => p[0]), 'wood'),
      floorc: ok(b.floorc, COLORS.floor, 'brown'), rug: ok(b.rug, RUGS.map(p => p[0]), 'round'), rugc: ok(b.rugc, COLORS.rug, 'orange'), bed: ok(b.bed, COLORS.fabric, 'orange'),
      curtain: ok(b.curtain, COLORS.fabric, 'coral'), fairy: true, fairyc: 'mix', lamp: 'warm', win: ok(b.win, WINS.map(p => p[0]), 'none'), winc: 'coral', props });
  }
  async function enterDecor(){
    const r = hooks.room();
    if (!r || !isMine(r)) { toast('인증한 내 방만 꾸밀 수 있어요'); return; }
    if (v2() && me.account && me.account.suspended) { toast('⏸ 이용 정지 중이라 꾸밀 수 없어요'); return; }
    if (D || d2on()) return;
    const saved = rooms.get(r.key);
    // 🪙 코인 서버가 있으면 집 꾸미기 v2 (집 넓히기 · 상점 · 세트 아이템)
    if (decor2 && v2() && me.account) {
      let w = coins.state();
      if (!w && !coins.missing()) w = await coins.refresh();
      if (hooks.room() !== r) return;
      if (w) { decor2.enter(r, { saved: saved || null }); return; }
      if (saved && saved.v === 2) { toast('잠깐 연결이 안 돼요 · 다시 눌러 주세요'); return; }
    }
    const set = hooks.stage().set;
    const draft = saved ? clone(saved) : fromBase(set);
    D = { r, draft, start: clone(draft), sel: -1, tab: 'wall', group: 'study', timer: 0, dirtyAt: 0 };
    closeSheet(true);
    $('dTitle').textContent = '🎨 내 방 꾸미기';
    $('dFoot').innerHTML = '<button class="btn sm ghost" data-act="dReset">↺ 처음으로</button><span>댓글로 지어 준 원래 방으로 돌아가요 · 저장하면 누가 들어와도 꾸민 방으로 보여요</span>';
    document.body.classList.add('decor');
    renderDecor();
    requestAnimationFrame(() => remount(true));
    toast('고르기만 하면 바로 바뀌어요 · 다 되면 💾 저장', 2600);
  }
  // 🔑 관리사무소장실 꾸미기 (관리자만 · 006_office.sql office_save · 고르기만 · 예전 꾸미기 화면 그대로)
  function enterOfficeDecor(){
    const o = hooks.office && hooks.office();
    if (!o) return;
    if (!me.admin) { toast('관리사무소장실은 관리자만 꾸밀 수 있어요'); return; }
    if (D || d2on()) return;
    hooks.unlook();
    const saved = o.custom && o.custom.v === 1 ? o.custom : null;
    const draft = tidyRoom(clone(saved || OFFICE_ROOM));
    D = { office: true, saved, r: { key: OWNER_ID }, draft, start: clone(draft), sel: -1, tab: 'wall', group: 'study', timer: 0, dirtyAt: 0 };
    closeSheet(true);
    $('dTitle').textContent = '🎨 관리사무소장실 꾸미기';
    $('dFoot').innerHTML = '<button class="btn sm ghost" data-act="dReset">↺ 처음으로</button><span>처음 관리사무소장실로 돌아가요 · 저장하면 모든 주민에게 꾸민 장실로 보여요</span>';
    document.body.classList.add('decor');
    renderDecor();
    requestAnimationFrame(() => remount(true));
    toast('고르기만 하면 바로 바뀌어요 · 다 되면 💾 저장', 2600);
  }
  function remount(keep){
    if (!D) return;
    if (D.office) hooks.remountOffice({ custom: tidyRoom(D.draft), edit: true, keep });
    else hooks.remount({ custom: tidyRoom(D.draft), edit: true, keep });
    const s = hooks.stage().set; if (s && s.select) s.select(D.sel);
  }
  function changed(){ clearTimeout(D.timer); D.timer = setTimeout(() => remount(true), 70); renderDecor(); }
  function sw(key, list, label){
    return '<div class="dlab">' + label + '</div><div class="swrow">' + list.map(k => {
      const on = D.draft[key] === k;
      const bg = k === 'mix' ? 'conic-gradient(' + [C.gold, C.coral, C.blue, C.lg, C.lilac, C.gold].join(',') + ')' : C[k];
      return '<button class="sw' + (on ? ' on' : '') + '" data-dset="' + key + '" data-v="' + k + '" aria-label="' + esc(k === 'mix' ? '알록달록' : COLOR_NAMES[k] || k) + '" aria-pressed="' + on + '"><i style="background:' + bg + '"></i></button>';
    }).join('') + '</div>';
  }
  function chips(key, list, emo = {}){
    return '<div class="chrow">' + list.map(([k, name]) => '<button class="dch' + (D.draft[key] === k ? ' on' : '') + '" data-dset="' + key + '" data-v="' + k + '" aria-pressed="' + (D.draft[key] === k) + '">' + (emo[k] ? emo[k] + ' ' : '') + esc(name) + '</button>').join('') + '</div>';
  }
  const TABS = [['wall', '🧱', '벽'], ['floor', '🪵', '바닥'], ['rug', '🧶', '러그'], ['fabric', '🛏️', '이불·커튼'], ['light', '💡', '불빛'], ['props', '🧸', '소품'], ['win', '🪟', '창문']];
  function tabBody(){
    const d = D.draft;
    switch (D.tab) {
      case 'wall': return '<div class="dlab">벽지 무늬</div>' + chips('paper', PAPERS, { plaster: '🤍', stripe: '〰️', diamond: '🔶', wainscot: '🪵' }) + sw('wall', COLORS.wall, '벽 색');
      case 'floor': return '<div class="dlab">바닥</div>' + chips('floor', FLOORS, { wood: '🪵', tile: '🔲', carpet: '🧺' }) + sw('floorc', COLORS.floor, '바닥 색');
      case 'rug': return '<div class="dlab">러그 모양</div>' + chips('rug', RUGS, { round: '⚪', rect: '▭', none: '🚫' }) + (d.rug === 'none' ? '<p class="dnote">러그를 빼면 바닥이 다 보여요</p>' : sw('rugc', COLORS.rug, '러그 색'));
      case 'fabric': return sw('bed', COLORS.fabric, '🛏️ 침대 이불 색') + sw('curtain', COLORS.fabric, '🪟 커튼 색');
      case 'light': return '<div class="dlab">꼬마전구</div><div class="chrow"><button class="dch' + (d.fairy ? ' on' : '') + '" data-dfairy="1">✨ 켜기</button><button class="dch' + (!d.fairy ? ' on' : '') + '" data-dfairy="0">🌙 끄기</button></div>' +
        (d.fairy ? sw('fairyc', COLORS.fairy, '전구 색') : '') + sw('lamp', COLORS.lamp, '💡 스탠드 빛 색');
      case 'win': return '<div class="dlab">창문 장식</div>' + chips('win', WINS, { none: '🚫', ribbon: '🎀', star: '⭐', heart: '💖', wreath: '🌿' }) + (d.win === 'none' ? '' : sw('winc', COLORS.win, '장식 색'));
      case 'props': {
        const n = d.props.length, s = D.sel >= 0 ? d.props[D.sel] : null, si = s && propInfo(s.k);
        return '<div class="dlab">내 소품 <b>' + n + '/' + MAX_PROPS + '</b> <small>· 누르면 골라져요</small></div>' +
          '<div class="chrow mine">' + (n ? d.props.map((p, i) => { const f = propInfo(p.k) || { emoji: '❔', name: p.k }; return '<button class="dch pm' + (i === D.sel ? ' on' : '') + '" data-dsel="' + i + '" aria-label="' + esc(f.name) + '">' + f.emoji + '</button>'; }).join('') : '<span class="dnote">아래에서 소품을 눌러 넣어요</span>') + '</div>' +
          (si ? '<div class="dsel"><b>' + si.emoji + ' ' + esc(si.name) + '</b><span>바닥을 누르면 그리로 가요</span><button class="dch" data-dact="rot">↻ 돌리기</button><button class="dch warn" data-dact="del">🗑️ 빼기</button></div>' : '') +
          '<div class="chrow grp">' + PROP_GROUPS.map(([g, name]) => '<button class="dch' + (D.group === g ? ' on' : '') + '" data-dgrp="' + g + '">' + esc(name) + '</button>').join('') + '</div>' +
          '<div class="pgrid">' + PROPS.filter(p => p[3] === D.group).map(p => '<button class="pp" data-dadd="' + p[0] + '"' + (n >= MAX_PROPS ? ' disabled' : '') + '><i>' + p[1] + '</i><span>' + esc(p[2]) + '</span></button>').join('') + '</div>';
      }
    }
    return '';
  }
  function renderDecor(){
    if (!D) return;
    $('dTabs').innerHTML = TABS.map(([k, e, n]) => '<button class="dtab' + (D.tab === k ? ' on' : '') + '" data-dtab="' + k + '"><i>' + e + '</i><span>' + n + '</span></button>').join('');
    const body = $('dBody'), y = body.scrollTop;
    body.innerHTML = tabBody();
    body.scrollTop = y;
    const dirty = !sameRoom(D.draft, D.start);
    $('dSave').classList.toggle('dirty', dirty);
  }
  // 빈 자리 찾기 (새 소품)
  function freeSpot(){
    const cands = [[.6, .6], [1.2, .35], [.35, 1.2], [1.25, 1.2], [-.2, .9], [.9, -.2], [1.5, .75], [.75, 1.5], [0, 0], [1.5, 1.5]];
    const far = ([x, z]) => D.draft.props.every(p => Math.hypot(p.x - x, p.z - z) > .55);
    return cands.find(far) || cands[D.draft.props.length % cands.length];
  }
  function decorClick(e){
    if (!D) return false;
    const t = e.target.closest('[data-dtab],[data-dset],[data-dfairy],[data-dsel],[data-dgrp],[data-dadd],[data-dact]');
    if (!t || t.disabled) return false;
    const d = D.draft;
    if (t.dataset.dtab) { D.tab = t.dataset.dtab; $('dBody').scrollTop = 0; renderDecor(); return true; }
    if (t.dataset.dgrp) { D.group = t.dataset.dgrp; renderDecor(); return true; }
    if (t.dataset.dset) { d[t.dataset.dset] = t.dataset.v; sfx.play('tick'); changed(); return true; }
    if (t.dataset.dfairy) { d.fairy = t.dataset.dfairy === '1'; sfx.play('tick'); changed(); return true; }
    if (t.dataset.dsel) { D.sel = +t.dataset.dsel === D.sel ? -1 : +t.dataset.dsel; selectRing(); renderDecor(); return true; }
    if (t.dataset.dadd) {
      if (d.props.length >= MAX_PROPS) { toast('소품은 ' + MAX_PROPS + '개까지 넣을 수 있어요'); return true; }
      const [x, z] = freeSpot();
      d.props.push({ k: t.dataset.dadd, x, z, r: 1 });
      D.sel = d.props.length - 1; sfx.play('pop'); changed();
      toast('바닥을 누르면 ' + (propInfo(t.dataset.dadd) || {}).name + ' 자리가 옮겨져요', 1800);
      return true;
    }
    if (t.dataset.dact === 'rot' && D.sel >= 0) { const p = d.props[D.sel]; p.r = (p.r + 1) % 8; sfx.play('tick'); changed(); return true; }
    if (t.dataset.dact === 'del' && D.sel >= 0) { d.props.splice(D.sel, 1); D.sel = -1; sfx.play('pop'); changed(); return true; }
    return false;
  }
  function selectRing(){ const s = hooks.stage().set; if (s && s.select) s.select(D.sel); }
  // 방을 누르기: 소품 → 고르기 · 바닥(가구 위) → 고른 소품 옮기기
  const ray = new THREE.Raycaster(), tapV = new THREE.Vector2();
  function decorTap(x, y){
    if (d2on()) return decor2.tap(x, y);
    if (!D) return false;
    const st = hooks.stage(), set = st.set;
    if (!set) return true;
    tapV.set(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    ray.setFromCamera(tapV, st.cam);
    const seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const hit = ray.intersectObject(set.group, true).find(h => h.object.isMesh && !h.object.userData.noPick && seen(h.object));
    if (!hit) return true;
    for (let o = hit.object; o; o = o.parent) if (o.userData && o.userData.custom !== undefined) { D.sel = o.userData.custom; selectRing(); D.tab = 'props'; renderDecor(); sfx.play('tick'); return true; }
    if (D.sel < 0) { toast(D.draft.props.length ? '옮길 소품을 먼저 눌러 고르세요' : '🧸 소품에서 넣고 싶은 걸 골라요'); return true; }
    const P = set.group.worldToLocal(hit.point.clone());
    const p = D.draft.props[D.sel];
    p.x = Math.max(-SPAN, Math.min(SPAN, Math.round(P.x * 100) / 100)); p.z = Math.max(-SPAN, Math.min(SPAN, Math.round(P.z * 100) / 100));
    sfx.play('pop'); changed();
    return true;
  }
  async function saveDecor(){
    if (!D) return;
    const data = tidyRoom(D.draft);
    if (!checkRoom(data)) { toast('저장할 수 없는 모양이에요 · 처음으로 눌러 주세요'); return; }
    const btn = $('dSave'); btn.disabled = true; btn.textContent = '저장 중…';
    const office = D.office;
    const res = office ? (net.saveOffice ? await net.saveOffice(data) : { ok: false, err: 'missing' }) : await net.saveRoom(D.r.key, data);
    btn.disabled = false; btn.textContent = '💾 저장';
    if (!D) return;
    if (office) {
      if (!res || !res.ok) {
        const e = res && res.err;
        toast(e === 'slow' ? '잠깐만요 · 2초 뒤에 다시 눌러 주세요' : e === 'admin' || e === 'login' ? '관리자 계정으로 로그인해야 저장돼요' : e === 'missing' ? '서버에 supabase/006_office.sql을 먼저 붙여 넣어 주세요' : e === 'shape' ? '저장할 수 없는 모양이에요' : '연결이 잠깐 끊겼어요 · 다시 눌러 주세요', 3200);
        return;
      }
      hooks.setOffice(data);
      exitDecor(data);
      sfx.play('ding');
      toast('저장했어요! 모든 주민에게 꾸민 관리사무소장실로 보여요 🔑', 2800);
      return;
    }
    if (!res || !res.ok) {
      const e = res && res.err;
      toast(e === 'slow' ? '잠깐만요 · 2초 뒤에 다시 눌러 주세요' : e === 'owner' ? (v2() ? '이 방 주인으로 인증한 계정만 저장할 수 있어요' : '이 방 주인으로 인증한 기기에서만 저장할 수 있어요') : e === 'shape' ? '저장할 수 없는 모양이에요' : '연결이 잠깐 끊겼어요 · 다시 눌러 주세요', 3000);
      return;
    }
    rooms.set(D.r.key, data);
    exitDecor(data);
    sfx.play('ding');
    toast('저장했어요! 누가 들어와도 꾸민 방으로 보여요 🎨', 2800);
  }
  function exitDecor(custom){
    if (!D) return;
    const r = D.r, office = D.office, saved = D.saved; D = null;
    document.body.classList.remove('decor');
    closeSheet(true);
    if (office) { hooks.remountOffice({ custom: custom === undefined ? saved : custom, edit: false, keep: true }); return; }
    hooks.remount({ custom: custom === undefined ? rooms.get(r.key) || null : custom, edit: false, keep: true });
    refreshRoom();
  }
  function cancelDecor(){
    if (d2on()) { decor2.cancel(); return; }
    if (!D) return;
    if (sameRoom(D.draft, D.start)) { exitDecor(); return; }
    showSheet('sheet', '<h2>꾸민 걸 저장할까요?</h2><p>저장하지 않고 나가면 바꾼 게 사라져요</p>' +
      '<button class="btn primary" data-act="dSave">💾 저장하고 나가기</button><button class="btn" data-act="dDrop">그냥 나가기</button><button class="btn ghost" data-close>계속 꾸미기</button>');
  }
  function askReset(){
    if (D && D.office) { showSheet('sheet', '<h2>↺ 처음 장실로 돌릴까요?</h2><p class="big">처음 관리사무소장실 모양으로 돌아가요</p><p class="muted">꾸민 모양은 지워져요 (언제든 다시 꾸밀 수 있어요)</p>' +
      '<button class="btn primary" data-act="dResetGo">↺ 처음으로</button><button class="btn ghost" data-close>취소</button>'); return; }
    showSheet('sheet', '<h2>↺ 처음 방으로 돌릴까요?</h2><p class="big">댓글로 지어 준 원래 방으로 돌아가요</p><p class="muted">꾸민 방은 지워져요 (언제든 다시 꾸밀 수 있어요)</p>' +
      '<button class="btn primary" data-act="dResetGo">↺ 처음으로</button><button class="btn ghost" data-close>취소</button>');
  }
  async function doReset(){
    if (!D) return;
    closeSheet(true);
    if (D.office) {
      if (D.saved) {
        const res = net.saveOffice ? await net.saveOffice(null) : { ok: false, err: 'missing' };
        if (!res || !res.ok) { toast(res && (res.err === 'admin' || res.err === 'login') ? '관리자 계정으로 로그인해야 돌릴 수 있어요' : res && res.err === 'missing' ? '서버에 supabase/006_office.sql을 먼저 붙여 넣어 주세요' : '연결이 잠깐 끊겼어요 · 다시 해 주세요'); return; }
      }
      if (!D) return;
      hooks.setOffice(null);
      exitDecor(null);
      toast('처음 관리사무소장실로 돌아갔어요', 2400);
      return;
    }
    if (rooms.get(D.r.key)) {
      const res = await net.resetRoom(D.r.key);
      if (!res || !res.ok) { toast(res && res.err === 'owner' ? (v2() ? '이 방 주인으로 인증한 계정만 돌릴 수 있어요' : '이 방 주인으로 인증한 기기에서만 돌릴 수 있어요') : '연결이 잠깐 끊겼어요 · 다시 해 주세요'); return; }
    }
    rooms.set(D.r.key, null);
    exitDecor(null);
    toast('댓글로 지어 준 원래 방으로 돌아갔어요', 2400);
  }

  /* ======================================================================
     💬 동네 수다
     ====================================================================== */
  const chat = { open: false, msgs: [], ids: new Set(), unsub: null, poll: 0, act: null, press: 0 };
  const PIN = '연락처·사는 곳·학교는 절대 알려주지 마세요. 따로 만나자는 사람은 신고해 주세요.';
  function rulesHTML(){
    return '<div class="rcard"><h3>💬 동네 수다 규칙</h3>' +
      '<ol><li><b>🙂 예의</b> 고운 말로 · 욕설·놀림·성적인 말은 안 돼요</li>' +
      '<li><b>🔒 개인정보 금지</b> 전화번호·사는 곳·학교·나이·사진·다른 앱 아이디는 쓰지도 묻지도 않기</li>' +
      '<li><b>🚩 신고</b> 이상한 글은 <b>길게 눌러</b> 신고 · 3명이 신고하면 바로 숨겨지고 글쓴이는 하루 동안 못 써요</li></ol>' +
      '<p class="muted">밤 12시~아침 7시는 쉬는 시간 · 글은 24시간 뒤 지워져요 · 1:1 채팅은 없어요</p>' +
      '<button class="btn primary big2" data-act="cRules">확인했어요</button></div>';
  }
  async function openChat(){
    showSheet('chat', null, closeChat);
    chat.open = true;
    $('chatPin').textContent = '📌 ' + PIN;
    $('chatList').innerHTML = '<p class="cempty">불러오는 중…</p>';
    renderFoot();
    if (!store.get('chat.rules', false)) showRules(); else $('chatRules').hidden = true;
    const [list, st] = await Promise.all([net.messages(), net.status()]);
    if (!chat.open) return;
    hooks.status(st);
    if (list) { chat.msgs = []; chat.ids.clear(); list.forEach(add); }
    renderList(true); renderFoot();
    if (!chat.unsub) chat.unsub = net.subscribe({
      onMessage: m => { if (add(m)) renderList(atBottom()); },
      onHide: id => { if (chat.ids.has(id)) { chat.msgs = chat.msgs.filter(m => m.id !== id); chat.ids.delete(id); renderList(false); } },
      onLock: on => { me.locked = on; renderFoot(); }
    });
    clearInterval(chat.poll);
    chat.poll = setInterval(async () => {   // 실시간이 끊겨도 20초마다 맞춰요
      if (!chat.open || document.hidden) return;
      const l = await net.messages(); if (!l || !chat.open) return;
      const keep = new Set(l.map(m => m.id)), before = chat.msgs.length;
      chat.msgs = chat.msgs.filter(m => keep.has(m.id) || m.id > l[l.length - 1]?.id); chat.ids = new Set(chat.msgs.map(m => m.id));
      let added = false; l.forEach(m => { if (add(m)) added = true; });
      if (added || chat.msgs.length !== before) renderList(atBottom());
    }, 20000);
  }
  function closeChat(){
    chat.open = false;
    clearInterval(chat.poll);
    if (chat.unsub) { chat.unsub(); chat.unsub = null; }
    hideAct();
  }
  function add(m){
    if (!m || chat.ids.has(m.id)) return false;
    chat.ids.add(m.id); chat.msgs.push({ id: m.id, handle: m.handle || null, nick: m.nick || null, pid: m.pid || null, body: m.body, created_at: m.created_at });
    chat.msgs.sort((a, b) => a.id - b.id);
    while (chat.msgs.length > 100) chat.ids.delete(chat.msgs.shift().id);
    return true;
  }
  const atBottom = () => { const l = $('chatList'); return l.scrollHeight - l.scrollTop - l.clientHeight < 60; };
  // 내 글: 계정(화면 번호)이 같거나, 예전 글은 인증한 아이디가 같으면
  const mineMsg = m => !!((me.account && m.pid && m.pid === me.account.id) || (me.handle && m.handle && m.handle === me.handle && (!m.pid || !v2())));
  // 이름: 닉네임 (+ ✅ 면 동·호수) · 예전 글은 @아이디
  const nameOf = m => (m.nick ? '<b>' + esc(m.nick) + '</b>' + (m.handle ? '<span class="mvf">✅ ' + esc(unitOf(m.handle) || '주민') + '</span>' : '')
    : '<b>@' + esc(m.handle || '이웃') + '</b>' + (unitOf(m.handle) ? '<span>' + esc(unitOf(m.handle)) + '</span>' : ''));
  function renderList(scroll){
    const l = $('chatList');
    const list = chat.msgs.filter(m => !blocked(m.pid));
    if (!list.length) { l.innerHTML = '<p class="cempty">아직 조용해요 · 첫 인사를 남겨 보세요 👋</p>'; return; }
    l.innerHTML = '<p class="chint">글을 길게 누르면 신고할 수 있어요</p>' + list.map(m => {
      const mine = mineMsg(m);
      return '<div class="msg' + (mine ? ' mine' : '') + '" data-mid="' + m.id + '"><div class="mwho">' + nameOf(m) + '<small>' + ago(m.created_at) + '</small></div><div class="mbody">' + esc(m.body) + '</div></div>';
    }).join('');
    if (scroll) l.scrollTop = l.scrollHeight;
  }
  // 아래 칸: 글쓰기 · 또는 왜 못 쓰는지
  function renderFoot(){
    const f = $('chatFoot');
    f.dataset.k0 = f.dataset.k || '';
    let why = '';
    if (me.locked) why = '🔒 지금은 동네 수다가 잠겨 있어요 · 읽기만 할 수 있어요';
    else if (quietNow()) why = '🌙 밤 12시~아침 7시는 채팅 쉬는 시간이에요 · 아침에 만나요';
    else if (me.banned) why = me.forever ? '⛔ 신고가 여러 번 쌓여 더는 글을 쓸 수 없어요' : '⛔ 신고가 쌓여 ' + (me.until ? kstText(me.until) + '까지' : '잠시') + ' 글을 쓸 수 없어요';
    else if (v2() && me.account && me.account.suspended) why = '⏸ 이용 정지 중이라 글을 쓸 수 없어요' + (me.account.suspended_until && !/infinity/i.test(me.account.suspended_until) ? ' · ' + kstText(me.account.suspended_until) + '까지' : '');
    f.dataset.k = 'why';
    if (why) { f.innerHTML = '<div class="cwhy">' + why + '</div>'; return; }
    if (v2() && !me.account) {
      f.innerHTML = '<div class="cwhy">👤 <b>로그인한 계정</b>' + (needVerify() ? ' 중 ✅ 주민' : '') + '만 글을 쓸 수 있어요 · 읽기는 누구나</div><button class="btn sm primary" data-act="cLogin">👤 로그인 · 계정 만들기</button>';
      return;
    }
    if (v2() ? needVerify() && !me.handle : !me.handle) {
      f.innerHTML = '<div class="cwhy">✋ <b>내 방 인증</b>을 한 ' + (v2() ? '✅ ' : '') + '주민만 글을 쓸 수 있어요 · 읽기는 누구나</div>' + (realDemo ? '' : '<button class="btn sm primary" data-act="cVerify">🏠 내 방 찾아서 인증하기</button>');
      return;
    }
    if (f.dataset.k0 === 'input' && $('chatIn')) { f.dataset.k = 'input'; return; }   // 쓰던 글은 그대로 (상태만 새로 받았을 때)
    f.dataset.k = 'input';
    f.innerHTML = '<div id="chatWarn" class="cwarn" role="alert"></div><div class="cin"><input id="chatIn" type="text" maxlength="' + CHAT.maxLen + '" placeholder="이웃에게 한마디 (' + CHAT.maxLen + '자까지)" autocomplete="off" enterkeyhint="send" aria-label="보낼 말"><span id="chatCnt" class="ccnt">0/' + CHAT.maxLen + '</span><button class="csend" data-act="cSend" aria-label="보내기">➤</button></div>';
    const inp = $('chatIn');
    inp.addEventListener('input', () => { $('chatCnt').textContent = [...inp.value].length + '/' + CHAT.maxLen; $('chatWarn').textContent = ''; });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } });
  }
  function showRules(){ const el = $('chatRules'); el.innerHTML = rulesHTML(); el.hidden = false; }
  async function acceptRules(){
    store.set('chat.rules', true);
    $('chatRules').hidden = true;
    if ((v2() ? me.account : me.handle) && !me.rules) { const r = await net.acceptRules(); if (r && r.ok) me.rules = true; }
  }
  const SEND_ERR = {
    login: v2() ? '로그인이 풀렸어요 · 다시 로그인해 주세요' : '잠깐 연결이 안 돼요 · 다시 보내 주세요', account: '로그인이 풀렸어요 · 다시 로그인해 주세요',
    verify: '✋ 내 방 인증을 한 주민만 글을 쓸 수 있어요', locked: '🔒 지금은 동네 수다가 잠겨 있어요', suspended: '⏸ 이용 정지 중이라 글을 쓸 수 없어요',
    night: '🌙 밤 12시~아침 7시는 채팅 쉬는 시간이에요', daily: '오늘은 ' + CHAT.perDay + '번까지 다 썼어요 · 내일 또 만나요', net: '연결이 잠깐 끊겼어요 · 다시 보내 주세요'
  };
  let sending = false;
  async function send(){
    const inp = $('chatIn'), warn = $('chatWarn');
    if (!inp || sending) return;
    const c = checkChat(inp.value);
    if (!c.ok) { if (c.kind !== 'empty') { warn.textContent = c.msg; sfx.play('fail'); } return; }
    sending = true;
    let res = await net.send(c.text);
    if (res && res.err === 'rules') { const a = await net.acceptRules(); if (a && a.ok) { me.rules = true; res = await net.send(c.text); } }
    sending = false;
    if (res && res.ok) {
      inp.value = ''; $('chatCnt').textContent = '0/' + CHAT.maxLen; warn.textContent = '';
      if (add(res)) renderList(true);
      return;
    }
    const e = res && res.err;
    sfx.play('fail');
    if (e === 'blocked') warn.textContent = BLOCK_MSG[res.kind] || BLOCK_MSG.contact;
    else if (e === 'slow') warn.textContent = '조금만 천천히! ' + (res.wait || CHAT.gapSec) + '초 뒤에 보낼 수 있어요';
    else if (e === 'banned') { me.banned = true; me.until = res.until; me.forever = res.forever; renderFoot(); }
    else if (e === 'locked') { me.locked = true; renderFoot(); }
    else if (e === 'night') renderFoot();
    else if (e === 'verify') { if (v2()) me.verified_only = true; else me.handle = null; pullStatus(); renderFoot(); }
    else if (v2() && (e === 'login' || e === 'account' || e === 'suspended')) { pullStatus().then(() => { renderFoot(); const w = $('chatWarn'); if (w) w.textContent = SEND_ERR[e]; }); }
    else warn.textContent = (e === 'login' && v2() ? SEND_ERR.account : SEND_ERR[e]) || SEND_ERR.net;
  }
  // 길게 누르기 → 신고
  function showAct(id){
    const m = chat.msgs.find(q => q.id === id); if (!m) return;
    if (mineMsg(m)) { toast('내 글은 신고할 수 없어요'); return; }
    chat.act = id;
    const el = $('chatAct');
    el.innerHTML = '<div class="cbox"><div class="cq">' + (m.nick ? esc(m.nick) : '@' + esc(m.handle || '이웃')) + '<p>' + esc(m.body) + '</p></div><button class="btn primary" data-act="cReport">🚩 이 글 신고하기</button>' +
      (m.pid && hooks.block ? '<button class="btn" data-act="cBlock">🙈 이 사람 글 안 보기</button>' : '') + '<button class="btn ghost" data-act="cCancel">취소</button></div>';
    el.hidden = false;
    try { navigator.vibrate && navigator.vibrate(18); } catch (e) { /* */ }
  }
  function hideAct(){ const el = $('chatAct'); if (el) el.hidden = true; chat.act = null; }
  async function report(){
    const id = chat.act; hideAct();
    if (!id) return;
    const r = await net.report(id);
    if (!r || (!r.ok && r.err !== 'self')) { toast(r && r.err === 'rate' ? '오늘은 신고를 너무 많이 했어요 · 내일 다시 해 주세요' : '연결이 잠깐 끊겼어요 · 다시 해 주세요'); return; }
    if (r.err === 'self') toast('내 글은 신고할 수 없어요');
    else if (r.dup) toast('이미 신고한 글이에요');
    else if (r.hidden) { toast('신고했어요 · 이 글은 숨겨졌어요'); chat.msgs = chat.msgs.filter(m => m.id !== id); chat.ids.delete(id); renderList(false); }
    else toast('신고했어요 · ' + CHAT.hideAt + '명이 신고하면 바로 숨겨져요', 2600);
  }
  function bindChat(){
    const l = $('chatList');
    let pt = null;
    l.addEventListener('pointerdown', e => {
      const m = e.target.closest('.msg'); if (!m) return;
      pt = { x: e.clientX, y: e.clientY, id: +m.dataset.mid };
      clearTimeout(chat.press);
      m.classList.add('press');
      chat.press = setTimeout(() => { m.classList.remove('press'); if (pt) showAct(pt.id); pt = null; }, 520);
    });
    const cancel = () => { clearTimeout(chat.press); pt = null; l.querySelectorAll('.msg.press').forEach(n => n.classList.remove('press')); };
    l.addEventListener('pointermove', e => { if (pt && Math.hypot(e.clientX - pt.x, e.clientY - pt.y) > 10) cancel(); });
    l.addEventListener('pointerup', cancel); l.addEventListener('pointercancel', cancel); l.addEventListener('scroll', cancel, { passive: true });
    l.addEventListener('contextmenu', e => { const m = e.target.closest('.msg'); if (!m) return; e.preventDefault(); cancel(); showAct(+m.dataset.mid); });
    // 휴대폰 글자판이 올라오면 채팅창을 그 위로
    const vv = window.visualViewport;
    if (vv) { const fit = () => { const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop); document.documentElement.style.setProperty('--kb', kb + 'px'); }; vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  }
  bindChat();

  /* ======================================================================
     🛠️ 관리자 (?admin)
     ====================================================================== */
  const A = { tab: 'msgs', data: null, armed: null, armT: 0, acc: null, q: '', ren: null, give: null, gifts: null, gmiss: false };
  async function openAdmin(){
    showSheet('admin', null);
    $('adTabs').innerHTML = '';
    $('adBody').innerHTML = '<p class="cempty">불러오는 중…</p>';
    await pullStatus();
    if (!v2()) { await net.ensure(); await pullStatus(); }   // 예전 서버: 이 기기(익명 로그인)가 관리자
    if (!me.admin) { renderNotAdmin(); return; }
    if (v2() && A.tab === 'msgs' && !A.data) A.tab = 'accts';
    await syncScope();
    await loadAdmin();
  }
  // config.chat.verifiedOnly ↔ 서버 스위치: 관리자 화면을 열 때 config 대로 맞춰요 (config 한 곳에서 바꾸게)
  async function syncScope(){
    if (!v2() || !(CFG.chat && typeof CFG.chat.verifiedOnly === 'boolean') || me.verified_only === CFG.chat.verifiedOnly) return;
    const r = await net.admin.chatScope(CFG.chat.verifiedOnly);
    if (r && r.ok) { me.verified_only = CFG.chat.verifiedOnly; toast('💬 수다 글쓰기 범위를 config.js 대로 맞췄어요 · ' + (CFG.chat.verifiedOnly ? '✅ 주민만' : '로그인한 계정 모두'), 3200); }
  }
  const sqlNick = n => String(n || '').replace(/'/g, "''");
  const adminSQL = () => (v2() && me.account
    ? 'insert into public.owners (uid, role) select uid, \'admin\' from public.profiles where nick_key = lower(\'' + sqlNick(me.account.nick) + '\')\non conflict (uid) do update set role = \'admin\';'
    : 'insert into public.owners (uid, role) values (\'' + (me.uid || '') + '\', \'admin\')\non conflict (uid) do update set role = \'admin\';');
  function renderNotAdmin(){
    $('adTabs').innerHTML = '';
    if (v2() && !me.account) {
      $('adBody').innerHTML = '<h2>🛠️ 관리자 화면</h2><p>관리자도 <b>👤 계정</b>으로 로그인해야 해요. 로그인한 다음 이 화면을 다시 열어 주세요.</p>' +
        '<button class="btn primary big2" data-act="adLogin">👤 로그인 · 계정 만들기</button><p class="muted">처음이면 계정을 만들고, README의 \'관리자 정하기\' SQL 한 줄을 붙여요</p><button class="btn ghost" data-close>닫기</button>';
      return;
    }
    const who = v2() ? '<div class="dlab">내 닉네임</div><input class="linkbox" readonly value="' + esc(me.account.nick) + '">' : '<div class="dlab">이 기기 번호</div><input class="linkbox" readonly value="' + esc(me.uid || '(연결 안 됨)') + '">';
    $('adBody').innerHTML = '<h2>🛠️ 관리자 화면</h2><p>' + (v2() ? '이 계정은' : '이 기기는') + ' 아직 관리자가 아니에요. Supabase <b>SQL Editor</b>에 아래를 한 번 붙여넣고 <b>Run</b> → 이 화면을 새로고침해요.</p>' +
      who + '<pre class="sql">' + esc(adminSQL()) + '</pre>' +
      '<button class="btn" data-act="adCopy">📋 SQL 복사</button><p class="muted">자세한 방법은 README의 \'관리자 정하기\'</p><button class="btn ghost" data-close>닫기</button>';
  }
  async function loadAdmin(){
    const d = await net.admin.overview();
    if (!d || !d.ok) { if (d && d.err === 'admin') renderNotAdmin(); else $('adBody').innerHTML = '<p class="cempty">불러오지 못했어요 · 다시 열어 주세요</p>'; return; }
    A.data = d;
    if (d.v === 2 && (A.tab === 'accts' || !A.acc)) await loadAccounts(false);
    renderAdmin();
  }
  async function loadAccounts(draw = true){
    const r = await net.admin.accounts(A.q);
    if (r && r.ok) { A.acc = r; if (A.data) { A.data.presence = r.presence; A.data.verified_only = r.verified_only; } }
    else if (r && r.err) toast(r.err === 'admin' ? '관리자만 볼 수 있어요' : '계정 목록을 못 불러왔어요');
    if (draw) renderAdmin();
  }
  function arm(btn, key){   // 지우기·영구 금지는 한 번 더 눌러야 돼요
    if (A.armed === key) { A.armed = null; return true; }
    A.armed = key; clearTimeout(A.armT);
    const t0 = btn.textContent; btn.textContent = '정말? 한 번 더'; btn.classList.add('armed');
    A.armT = setTimeout(() => { A.armed = null; btn.textContent = t0; btn.classList.remove('armed'); }, 3000);
    return false;
  }
  // 관리자 화면 이름: 예전 글 @아이디 · 계정 글 닉네임(+✅ @아이디) · 인증 안 한 계정 금지는 '#화면 번호'
  const who = hd => (String(hd || '').startsWith('#') ? '<b>계정 ' + esc(hd) + '</b>' : '<b>@' + esc(hd) + '</b>' + (unitOf(hd) ? ' <span class="u">' + esc(unitOf(hd)) + '</span>' : ''));
  const whoM = m => (m.nick ? '<b>' + esc(m.nick) + '</b>' + (m.handle ? ' <span class="u">✅ @' + esc(m.handle) + (unitOf(m.handle) ? ' · ' + esc(unitOf(m.handle)) : '') + '</span>' : ' <span class="u">인증 전 계정</span>') : who(m.handle));
  const whoT = (hd, nick) => (nick ? '<b>' + esc(nick) + '</b> <span class="u">' + (String(hd || '').startsWith('#') ? '인증 전 계정' : '✅ @' + esc(hd)) + '</span>' : who(hd));
  const banKey = m => m.handle || (m.pid ? '#' + m.pid : '');
  function chatLockCard(d){
    return '<div class="adlock' + (d.locked ? ' on' : '') + '"><div><b>' + (d.locked ? '🔒 채팅 잠김' : '🟢 채팅 열림') + '</b><small>' + (d.locked ? '아무도 글을 못 써요 (읽기만)' : (d.v === 2 ? (d.verified_only === false ? '로그인한 계정이 글을 쓸 수 있어요' : '✅ 주민 계정이 글을 쓸 수 있어요') : '인증 주민이 글을 쓸 수 있어요')) + '</small></div><button class="btn sm ' + (d.locked ? 'primary' : '') + '" data-adlock="' + (d.locked ? 0 : 1) + '">' + (d.locked ? '🔓 열기' : '🔒 전체 잠그기') + '</button></div>';
  }
  const REASON = { name: '닉네임', follow: '따라다님', etc: '그 밖에' };
  const dayText = iso => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate(); };
  function accountsHTML(d){
    const R = A.acc, on = d.presence !== false;
    let h = '<div class="adlock' + (on ? '' : ' on') + '"><div><b>' + (on ? '🟢 온라인 표시 켜짐' : '⛔ 온라인 표시 꺼짐') + '</b><small>' + (on ? '접속 수와 다른 사람 캐릭터가 보여요' : '아무에게도 접속 수·캐릭터가 안 보여요') + '</small></div><button class="btn sm ' + (on ? '' : 'primary') + '" data-adpres="' + (on ? 0 : 1) + '">' + (on ? '⛔ 전체 끄기' : '🟢 다시 켜기') + '</button></div>' +
      '<p class="muted">💬 수다 글쓰기: <b>' + (d.verified_only === false ? '로그인한 계정 모두' : '✅ 주민만') + '</b> <small>(config.js 의 chat.verifiedOnly · 관리자 화면을 열 때 맞춰요)</small></p>' +
      '<div class="adform two"><input id="adQ" class="linkbox" placeholder="닉네임 · 인스타 아이디로 찾기" value="' + esc(A.q) + '" autocapitalize="none" autocomplete="off" enterkeyhint="search"><button class="btn sm primary" data-act="adQ">🔍 찾기</button></div>';
    if (!R) return h + '<p class="cempty">불러오는 중…</p>';
    const list = R.accounts || [];
    h += '<p class="muted">계정 ' + (R.total || 0).toLocaleString('ko-KR') + '개' + (d.flagged ? ' · 🚩 신고로 숨겨진 계정 <b>' + d.flagged + '</b>' : '') + ' · 신고 많은 순 → 최근 가입 순 (이메일은 없어요)</p>';
    if (!list.length) return h + '<p class="cempty">' + (A.q ? '찾는 계정이 없어요' : '아직 계정이 없어요') + '</p>';
    return h + list.map(a => {
      const u = a.handle ? unitOf(a.handle) : '', susp = a.suspended, forever = susp && (!a.suspended_until || /infinity/i.test(a.suspended_until));
      return '<div class="adrow acc' + (a.flagged ? ' flag' : '') + (susp ? ' hid' : '') + '"><div class="adm accm">' + avatarSVG(a.animal, a.color, 38) + '<div><b>' + esc(a.nick) + '</b>' +
        (a.admin ? ' <span class="abadge">👑 관리자</span>' : '') + (a.handle ? ' <span class="abadge ok">✅ @' + esc(a.handle) + (u ? ' · ' + esc(u) : '') + '</span>' : '') +
        '<small>' + dayText(a.created_at) + ' 가입' + (a.reports ? ' · 🚩 신고 ' + a.reports + '명' + (a.reasons && a.reasons.length ? ' (' + a.reasons.map(x => REASON[x] || x).join(', ') + ')' : '') : '') + '</small>' +
        (a.flagged ? '<small class="aflag">🙈 신고 ' + 3 + '명 이상 → 다른 사람 화면에서 숨김 · 확인해 주세요</small>' : '') +
        (susp ? '<small class="aflag">⏸ 정지 ' + (forever ? '영구' : kstText(a.suspended_until) + '까지') + (a.suspend_reason ? ' · ' + esc(a.suspend_reason) : '') + '</small>' : '') + '</div></div>' +
        (A.ren === a.uid ? '<div class="adform two"><input id="adRen" class="linkbox" value="' + esc(a.nick) + '" maxlength="16" autocomplete="off"><button class="btn sm primary" data-adrengo="' + esc(a.uid) + '">바꾸기</button></div>' : '') +
        (A.give === a.uid ? giveForm('adGiveGo', a.uid, esc(a.nick) + '님에게') : '') +
        '<div class="adb"><button class="dch" data-adren="' + esc(a.uid) + '">✏️ 닉네임</button>' +
        (A.gmiss || susp ? '' : '<button class="dch gold" data-adgive="' + esc(a.uid) + '">🪙 코인 주기</button>') +
        (susp ? '<button class="dch" data-adsus="' + esc(a.uid) + '" data-h="-1">▶ 정지 풀기</button>' : '<button class="dch" data-adsus="' + esc(a.uid) + '" data-h="24">⏸ 24시간</button><button class="dch warn" data-adsus="' + esc(a.uid) + '" data-h="0">⏸ 영구</button>') +
        (a.reports || a.flagged ? '<button class="dch" data-adclr="' + esc(a.uid) + '">🚩 확인 끝</button>' : '') +
        '<button class="dch warn" data-addacc="' + esc(a.uid) + '">🗑️ 삭제</button></div></div>';
    }).join('');
  }
  // 🪙 코인 선물 (005_trade.sql · 받는 사람은 🎁 선물함에서 받아요 · 한 번에 ECON.gift.max 까지)
  function giveForm(act, key, who){
    return '<div class="adgive"><b>🎁 ' + who + ' 코인 선물</b><div class="adform two"><input id="adGiveN" class="linkbox" type="number" inputmode="numeric" min="1" max="' + ECON.gift.max + '" placeholder="코인 (1~' + ECON.gift.max.toLocaleString('ko-KR') + ')" value="100">' +
      '<input id="adGiveR" class="linkbox" maxlength="' + ECON.gift.reasonMax + '" placeholder="선물 이유 (예: 이벤트 당첨 🎉)" autocomplete="off"></div>' +
      '<div class="adgq">' + [50, 100, 300, 1000].map(v => '<button class="dch" data-adgq="' + v + '">' + v + '</button>').join('') + '</div>' +
      '<button class="btn sm primary" data-' + act + '="' + esc(key) + '">🎁 보내기</button></div>';
  }
  const sideText = s => [...Object.entries((s && s.items) || {}).map(([k, n]) => { const l = labelOf(k); return l.emoji + ' ' + l.name.replace(/^.* · /, '') + (n > 1 ? '×' + n : ''); }), ...(s && s.coins ? ['🪙' + s.coins] : [])].join(' ') || '-';
  function coinsHTML(){
    const G = A.gifts;
    if (A.gmiss) return '<div class="anote">⚠️ <b>supabase/005_trade.sql</b> 을 아직 안 붙였어요 → 🤝 거래 · 🎁 코인 선물이 꺼져 있어요 (README)</div>';
    let h = '<div class="adgive all"><b>🎁 모두에게 코인 선물</b><small>받는 사람 화면에 🎁 선물함이 떠요 · 한 번에 ' + ECON.gift.max.toLocaleString('ko-KR') + '코인까지 · 진짜 돈이 아니에요</small>' +
      '<div class="adform two"><input id="adGiveN" class="linkbox" type="number" inputmode="numeric" min="1" max="' + ECON.gift.max + '" placeholder="코인" value="100"><input id="adGiveR" class="linkbox" maxlength="' + ECON.gift.reasonMax + '" placeholder="선물 이유 (예: 100세대 축하 🎉)" autocomplete="off"></div>' +
      '<div class="adgq">' + [50, 100, 300, 1000].map(v => '<button class="dch" data-adgq="' + v + '">' + v + '</button>').join('') + '</div>' +
      '<div class="adb"><button class="dch gold" data-adgall="0">🎁 로그인 계정 모두에게</button><button class="dch" data-adgall="1">✅ 인증 주민에게만</button></div>' +
      '<small>한 명에게 줄 때는 👥 계정 탭에서 🪙 코인 주기</small></div>';
    if (!G) return h + '<p class="cempty">불러오는 중…</p>';
    h += '<p class="muted">오늘(한국): 끝난 거래 <b>' + (G.today ? G.today.trades : 0) + '</b>건 · 선물한 코인 <b>' + ((G.today ? G.today.gifts : 0) || 0).toLocaleString('ko-KR') + '</b></p>';
    h += '<div class="adsec">🎁 최근 선물</div>' + ((G.gifts || []).length ? G.gifts.map(g => '<div class="adrow"><div class="adm"><b>🪙 ' + g.amount.toLocaleString('ko-KR') + '</b> × ' + (g.nick ? esc(g.nick) : g.n + '명') + ' <small>' + ago(g.at) + ' · 받음 ' + (g.claimed || 0) + '/' + g.n + '</small>' + (g.reason ? '<p>' + esc(g.reason) + '</p>' : '') + '</div></div>').join('') : '<p class="cempty">아직 보낸 선물이 없어요</p>');
    h += '<div class="adsec">🤝 최근 끝난 거래</div>' + ((G.trades || []).length ? G.trades.map(t => '<div class="adrow"><div class="adm"><b>' + esc(t.from_nick || '?') + '</b> ⇄ <b>' + esc(t.to_nick || '?') + '</b> <small>' + ago(t.done_at) + '</small><p>' + esc(sideText(t.give)) + '  ⇄  ' + esc(sideText(t.want)) + '</p></div></div>').join('') : '<p class="cempty">아직 끝난 거래가 없어요</p>');
    return h;
  }
  async function loadGifts(draw = true){
    const r = await net.adminGifts().catch(() => null);
    if (r && r.ok) { A.gifts = r; A.gmiss = false; }
    else if (r && (r.err === 'missing' || (r.err === 'net' && /admin_gifts|function|schema cache/i.test(r.detail || '')))) A.gmiss = true;
    else { A.gifts = { gifts: [], trades: [], today: null }; if (r && r.err === 'admin') toast('관리자만 볼 수 있어요'); }
    if (draw) renderAdmin();
  }
  async function adGive(btn, uid){
    const n = Math.round(+($('adGiveN') || {}).value || 0), why = (($('adGiveR') || {}).value || '').trim();
    if (!(n >= 1 && n <= ECON.gift.max)) { toast('코인은 1~' + ECON.gift.max.toLocaleString('ko-KR') + ' 사이로 써 주세요'); return; }
    if ((n >= 1000 || uid[0] === '*') && !arm(btn, 'give' + uid + n)) return;
    btn.disabled = true;
    const r = uid === '*' || uid === '*v' ? await net.adminGiveAll(n, why, uid === '*v').catch(() => null) : await net.adminGive(uid, n, why).catch(() => null);
    btn.disabled = false;
    if (r && r.ok) { sfx.play('ding'); toast('🎁 ' + (r.n > 1 ? r.n + '명에게 ' : '') + n.toLocaleString('ko-KR') + '코인 선물을 보냈어요 · 받는 사람 화면에 🎁 이 떠요', 3000); A.give = null; A.gifts = null; if (A.tab === 'coins') loadGifts(); else renderAdmin(); }
    else toast(r && r.err === 'amount' ? '코인은 1~' + ((r.max || ECON.gift.max)).toLocaleString('ko-KR') + ' 사이로' : ADM_ERR[r && r.err] || '안 됐어요', 2400);
  }
  function renderAdmin(){
    const d = A.data, n = x => (x || []).length;
    const tabs = [...(d.v === 2 ? [['accts', '👥 계정', A.acc ? A.acc.total || 0 : d.accounts || 0, d.flagged], ['coins', '🪙 코인', A.gifts ? n(A.gifts.gifts) : '·']] : []), ['msgs', '💬 메시지', n(d.messages)], ['reps', '🚩 신고', n(d.reports)], ['bans', '⛔ 금지', n(d.bans)], ['words', '🔤 금지어', n(d.words)]];
    if (d.v !== 2 && (A.tab === 'accts' || A.tab === 'coins')) A.tab = 'msgs';
    $('adTabs').innerHTML = tabs.map(([k, name, c, warn]) => '<button class="dch' + (A.tab === k ? ' on' : '') + '" data-adtab="' + k + '">' + name + ' <small>' + c + '</small>' + (warn ? ' <small class="awarn">🚩' + warn + '</small>' : '') + '</button>').join('');
    let h = d.v === 2 ? '' : '<div class="anote">⚠️ <b>supabase/002_accounts.sql</b> 을 아직 안 붙였어요 → 👤 계정 · 🟢 온라인 표시가 꺼져 있어요 (README)</div>';
    if (A.tab === 'accts') { $('adBody').innerHTML = h + accountsHTML(d); bindAdminInputs(); return; }
    if (A.tab === 'coins') { $('adBody').innerHTML = h + coinsHTML(); return; }
    h += chatLockCard(d);
    if (A.tab === 'msgs') {
      h += (d.messages || []).length ? d.messages.map(m => '<div class="adrow' + (m.hidden ? ' hid' : '') + '"><div class="adm">' + whoM(m) + ' <small>' + ago(m.created_at) + (m.reports ? ' · 🚩' + m.reports : '') + (m.hidden ? ' · 숨김' + (m.hidden_reason === 'reports' ? '(신고)' : '') : '') + '</small><p>' + esc(m.body) + '</p></div>' +
        '<div class="adb"><button class="dch" data-adhide="' + m.id + '" data-on="' + (m.hidden ? 0 : 1) + '">' + (m.hidden ? '👁️ 보이기' : '🙈 숨기기') + '</button><button class="dch warn" data-addel="' + m.id + '">🗑️ 지우기</button>' + (banKey(m) ? '<button class="dch" data-adban="' + esc(banKey(m)) + '" data-h="24">⛔ 24시간</button>' : '') + '</div></div>').join('') : '<p class="cempty">메시지가 없어요</p>';
    } else if (A.tab === 'reps') {
      const g = new Map();
      (d.reports || []).forEach(r => { const k = r.message_id || ('x' + r.id); if (!g.has(k)) g.set(k, { ...r, n: 0, by: [] }); const q = g.get(k); q.n++; q.by.push(r.reporter_handle ? '@' + r.reporter_handle : '인증 안 한 사람'); });
      h += g.size ? [...g.values()].map(r => '<div class="adrow' + (r.hidden ? ' hid' : '') + '"><div class="adm">' + whoT(r.target_handle, r.target_nick) + ' <small>🚩 ' + r.n + '명 · ' + ago(r.created_at) + (r.hidden ? ' · 숨김' : '') + '</small><p>' + esc(r.body_snip || '') + '</p><small class="by">신고: ' + esc(r.by.slice(0, 5).join(', ')) + '</small></div>' +
        '<div class="adb">' + (r.message_id && !r.hidden ? '<button class="dch" data-adhide="' + r.message_id + '" data-on="1">🙈 숨기기</button>' : '') + (r.message_id ? '<button class="dch warn" data-addel="' + r.message_id + '">🗑️ 지우기</button>' : '') + '<button class="dch" data-adban="' + esc(r.target_handle) + '" data-h="24">⛔ 24시간</button><button class="dch warn" data-adban="' + esc(r.target_handle) + '" data-h="0">⛔ 영구</button></div></div>').join('') : '<p class="cempty">신고가 없어요 🙂</p>';
    } else if (A.tab === 'bans') {
      h += '<div class="adform"><input id="adBanH" class="linkbox" placeholder="@아이디" autocapitalize="none" autocomplete="off"><select id="adBanT" class="linkbox"><option value="24">24시간</option><option value="72">3일</option><option value="168">7일</option><option value="0">영구</option></select><button class="btn sm primary" data-act="adBan">⛔ 금지</button></div>';
      h += (d.bans || []).length ? d.bans.map(b => '<div class="adrow"><div class="adm">' + whoT(b.handle, b.nick) + ' <small>' + (b.forever ? '영구 금지' : kstText(b.until) + '까지') + ' · 신고 숨김 ' + (b.strikes || 0) + '번</small><p>' + esc(b.reason || '') + '</p></div><div class="adb"><button class="dch" data-adunban="' + esc(b.handle) + '">✅ 풀기</button></div></div>').join('') : '<p class="cempty">금지된 사람이 없어요</p>';
    } else {
      h += '<div class="adform"><input id="adWord" class="linkbox" placeholder="막을 말 (띄어쓰기 없이)" autocomplete="off"><select id="adKind" class="linkbox"><option value="bad">나쁜 말</option><option value="contact">연락처</option><option value="meet">만남</option><option value="harm">자해</option></select><button class="btn sm primary" data-act="adWord">➕ 추가</button></div>' +
        '<p class="muted">파일 금지어 ' + (d.fileWords || 0) + '개 (js/chat-rules.js) + 여기서 넣은 말 · 넣자마자 서버에서 막혀요</p>';
      h += (d.words || []).length ? d.words.map(w => '<div class="adrow"><div class="adm"><b>' + esc(w.word) + '</b> <small>' + ({ bad: '나쁜 말', contact: '연락처', meet: '만남', harm: '자해' }[w.kind] || w.kind) + '</small></div><div class="adb"><button class="dch warn" data-adunword="' + w.id + '">🗑️ 빼기</button></div></div>').join('') : '';
    }
    $('adBody').innerHTML = h;
  }
  function bindAdminInputs(){
    const q = $('adQ'); if (q) q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); A.q = q.value.trim(); loadAccounts(); } });
    const r = $('adRen'); if (r) { r.focus(); r.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); adRename(A.ren); } }); }
  }
  const ADM_ERR = { admin: '관리자만 할 수 있어요', self: '나 자신에게는 할 수 없어요', missing: '없는 계정이에요', account: '없는 계정이에요', handle: '아이디 모양이 이상해요', server: '서버에서 바꾸지 못했어요' };
  async function adRename(uid){
    const inp = $('adRen'); if (!inp) return;
    const r = await net.admin.rename(uid, inp.value);
    if (!r || !r.ok) { toast(r && r.err === 'nick' ? NICK_MSG[r.kind] || NICK_MSG.bad : ADM_ERR[r && r.err] || '연결이 잠깐 끊겼어요'); return; }
    A.ren = null; toast('닉네임을 ‘' + r.nick + '’(으)로 바꿨어요 · 그 사람은 새 닉네임으로 로그인해요', 3000);
    await loadAccounts();
  }
  function adminClick(e){
    const t = e.target.closest('[data-adtab],[data-adlock],[data-adhide],[data-addel],[data-adban],[data-adunban],[data-adunword],[data-adpres],[data-adren],[data-adrengo],[data-adsus],[data-adclr],[data-addacc],[data-adgive],[data-adgivego],[data-adgall],[data-adgq]');
    if (!t) return false;
    if (t.dataset.adgq) { const i = $('adGiveN'); if (i) i.value = t.dataset.adgq; return true; }
    if (t.dataset.adgive) { A.give = A.give === t.dataset.adgive ? null : t.dataset.adgive; A.ren = null; renderAdmin(); const i = $('adGiveN'); if (i) i.focus(); return true; }
    if (t.dataset.adgivego) { adGive(t, t.dataset.adgivego); return true; }
    if (t.dataset.adgall) { adGive(t, t.dataset.adgall === '1' ? '*v' : '*'); return true; }
    const ad = net.admin, done = (p, after = loadAdmin) => p.then(r => { if (!r || !r.ok) toast(ADM_ERR[r && r.err] || (r && r.err ? '안 됐어요 (' + r.err + ')' : '연결이 잠깐 끊겼어요')); return after(); });
    if (t.dataset.adtab) { A.tab = t.dataset.adtab; A.ren = null; A.give = null; if (A.tab === 'accts') loadAccounts(); else if (A.tab === 'coins') { renderAdmin(); loadGifts(); } else renderAdmin(); }
    else if (t.dataset.adpres) { const on = t.dataset.adpres === '1'; done(ad.presence(on).then(r => { if (r && r.ok) { toast(on ? '🟢 온라인 표시를 다시 켰어요' : '⛔ 온라인 표시를 모두 껐어요 · 아무에게도 안 보여요', 2800); pullStatus(); } return r; })); }
    else if (t.dataset.adren) { A.ren = A.ren === t.dataset.adren ? null : t.dataset.adren; renderAdmin(); bindAdminInputs(); }
    else if (t.dataset.adrengo) adRename(t.dataset.adrengo);
    else if (t.dataset.adsus) { const h = +t.dataset.h; if (h !== 0 || arm(t, 'sus' + t.dataset.adsus)) done(ad.suspend(t.dataset.adsus, h, '관리자').then(r => { if (r && r.ok) toast(h < 0 ? '정지를 풀었어요' : h ? '24시간 정지했어요' : '영구 정지했어요'); return r; }), () => loadAccounts()); }
    else if (t.dataset.adclr) done(ad.clear(t.dataset.adclr).then(r => { if (r && r.ok) toast('신고 확인 끝 · 다시 보여요'); return r; }));
    else if (t.dataset.addacc) { if (arm(t, 'dacc' + t.dataset.addacc)) done(ad.delAccount(t.dataset.addacc).then(r => { if (r && r.ok) toast('계정을 지웠어요 · 그 사람의 기록도 모두 지웠어요', 2800); return r; })); }
    else if (t.dataset.adlock) done(ad.lock(t.dataset.adlock === '1'));
    else if (t.dataset.adhide) done(ad.hide(+t.dataset.adhide, t.dataset.on === '1'));
    else if (t.dataset.addel) { if (arm(t, 'del' + t.dataset.addel)) done(ad.del(+t.dataset.addel)); }
    else if (t.dataset.adban) { if (t.dataset.h !== '0' || arm(t, 'ban' + t.dataset.adban)) done(ad.ban(t.dataset.adban, +t.dataset.h, '관리자')); }
    else if (t.dataset.adunban) done(ad.unban(t.dataset.adunban));
    else if (t.dataset.adunword) done(ad.removeWord(+t.dataset.adunword));
    return true;
  }
  async function adBan(){ const h = hNorm($('adBanH').value); if (!HANDLE_RE.test(h) && !/^#[0-9a-f]{12}$/.test(h)) { toast('아이디를 써 주세요'); return; } const r = await net.admin.ban(h, +$('adBanT').value, '관리자'); toast(r && r.ok ? '@' + h + ' 금지했어요' : '안 됐어요'); await loadAdmin(); }
  async function adWord(){ const w = $('adWord').value.trim(); if (!w) { toast('막을 말을 써 주세요'); return; } const r = await net.admin.addWord(w, $('adKind').value); toast(r && r.ok ? '‘' + r.word + '’ 추가했어요' : '안 됐어요'); await loadAdmin(); }

  /* ---------- 누르기 (main.js 의 click 에서 먼저 불러요 · 맡은 버튼이면 true) ---------- */
  function click(e){
    if (decor2 && decor2.click(e)) return true;
    if (decorClick(e)) return true;
    if (e.target.closest('#admin') && adminClick(e)) return true;
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return false;
    switch (b.dataset.act) {
      case 'verify': { const r = hooks.room(); if (r) openVerify(r); return true; }
      case 'vReq': requestCode(); return true;
      case 'vCopy': if (vReq) copyLink('인증 ' + vReq.code); return true;
      case 'vAgain': { if (vStop) { vStop(); vStop = null; } store.set('verify', null); vReq = null; clearInterval(vTimer); const r = hooks.room() || byKey.get(me.handle); showSheet('sheet', verifyStartHTML(r)); return true; }
      case 'decor': enterDecor(); return true;
      case 'ofDecor': enterOfficeDecor(); return true;
      case 'dMine': { const r = byKey.get(me.handle); closeSheet(true); if (!r) return true; if (hooks.room() === r) enterDecor(); else hooks.openResident(r, () => enterDecor()); return true; }
      case 'dSave': closeSheet(true); if (d2on()) decor2.save(); else saveDecor(); return true;
      case 'dDrop': closeSheet(true); exitDecor(); return true;
      case 'dCancel': cancelDecor(); return true;
      case 'dReset': askReset(); return true;
      case 'dResetGo': doReset(); return true;
      case 'chat': openChat(); return true;
      case 'cRules': acceptRules(); return true;
      case 'cSend': send(); return true;
      case 'cReport': report(); return true;
      case 'cCancel': hideAct(); return true;
      case 'cBlock': { const m = chat.msgs.find(q => q.id === chat.act); hideAct(); if (m && m.pid && hooks.block) { hooks.block({ id: m.pid, n: m.nick || '' }); toast('🙈 ' + (m.nick || '이 사람') + '님 글을 이제 안 봐요 · 👤 내 계정에서 풀 수 있어요', 3000); } return true; }
      case 'cVerify': closeSheet(true); if (v2() && !me.account) { hooks.openLogin(); return true; } hooks.openSearch(); toast('내 방을 찾아 들어가서 ✋ 내 방이에요를 눌러요', 3200); return true;
      case 'cLogin': case 'adLogin': closeSheet(true); hooks.openLogin(); return true;
      case 'acctNew': hooks.openSignup(); return true;
      case 'admin': openAdmin(); return true;
      case 'adCopy': copyLink(adminSQL().replace(/\n/g, ' ')); return true;
      case 'adQ': { const q = $('adQ'); A.q = q ? q.value.trim() : ''; loadAccounts(); return true; }
      case 'adBan': adBan(); return true;
      case 'adWord': adWord(); return true;
    }
    return false;
  }

  return {
    init, setStatus, click, tagInfo, refreshRoom, customFor, decorTap, decorActive, cancelDecor, openChat, openAdmin, enterDecor, enterOfficeDecor,
    isMine, me: () => me,
    // 👤 내 계정 → ✋ 내 방 연결하기 (방 밖에서도)
    startVerify(){ const r = hooks.room(); if (r && !verified.has(r.key)) openVerify(r); else openVerify(null); },
    // 🙈 안 보기가 바뀌면 수다 목록을 다시
    blockChanged(){ if (chat.open) renderList(false); },
    // 방에서 나갈 때
    leaveRoom(){ if (D) { D = null; document.body.classList.remove('decor'); } if (decor2) decor2.leave(); },
    // 🧪 모델하우스 (인증 전 · 이 휴대폰에서만) — main.js 가 무대를 올린 뒤
    openModel(r){ if (!decor2) return false; decor2.enter(r, { model: true, saved: decor2.modelDraft(r) }); return true; },
    decor2Ready: () => !!decor2,
    coinChanged(){ if (decor2) decor2.refresh(); }
  };
}
