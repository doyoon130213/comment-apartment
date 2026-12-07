/* 👤 간단 계정 — 닉네임 + 비밀번호 두 칸만 (이메일·전화번호·실명·나이·학교는 받지 않아요)
   · 위 띠 오른쪽 '👤 로그인' → 로그인 · ✨ 계정 만들기 (안내 카드 + 규칙 확인 → 닉네임·비밀번호 → 캐릭터 고르기)
   · Supabase Auth 는 닉네임으로 만든 가짜 주소(…@users.lanseon.invalid)를 써요 — 화면에는 절대 안 나와요 (net.js)
   · 로그인하면 그 자리에 내 캐릭터 → 👤 내 계정: ✋ 내 방 연결(인스타 인증 → ✅ 주민 · 동·호수) · 🎨 캐릭터 · 📍 내 위치 숨기기
     · ✏️ 닉네임 바꾸기(하루 1번) · 🙈 안 보기 목록 · 🚪 로그아웃 · 🗑️ 탈퇴(내 기록 지우기)
   · 이 기기에서 로그인이 유지돼요 · 비밀번호를 5번 틀리면 그다음부터 1분씩 기다려요 · 가입은 같은 기기에서 하루 3개까지 (서버가 세요) */
import { ACCOUNT, ANIMALS, AVATAR_COLORS, NICK_MSG, checkNick, checkPw } from '../account-rules.js';
import { COLOR_NAMES } from '../room-style.js';
import { C } from '../world/palette.js';
import { avatarSVG, okAnimal, okColor } from './avatar.js';
import { randAvatar } from './net.js';
import { $, esc, toast, showSheet, closeSheet, sheetOpen } from './ui.js';
import { sfx } from './sfx.js';
import { confetti } from './social.js';

const two = n => String(n).padStart(2, '0');
const kst = iso => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3); return (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일 ' + d.getUTCHours() + '시 ' + two(d.getUTCMinutes()) + '분'; };
const kstDay = iso => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3); return d.getUTCFullYear() + '년 ' + (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일'; };
// 받침 따라 '로/으로' (한글이 아니면 '(으)로')
const ro = w => { const c = String(w).charCodeAt(String(w).length - 1); if (!(c >= 0xac00 && c <= 0xd7a3)) return '(으)로'; const j = (c - 0xac00) % 28; return j === 0 || j === 8 ? '로' : '으로'; };

// 서버·Supabase Auth 오류 → 화면 문구
const ERR = {
  device_limit: '이 기기에서는 하루에 계정을 ' + ACCOUNT.signupsPerDay + '개까지 만들 수 있어요 · 내일 다시 해 주세요',
  weak: '비밀번호는 ' + ACCOUNT.pwMin + '자 이상이에요',
  rate: '잠깐 사이에 너무 많이 했어요 · 조금 뒤에 다시 해 주세요',
  disabled: '지금은 가입·로그인을 받을 수 없어요 (관리자: README의 \'이메일 로그인 켜기\')',
  confirm: '서버 설정이 하나 남았어요 (관리자: README의 \'Confirm email 끄기\')',
  email_domain: '서버 설정이 하나 남았어요 (관리자: README의 \'가짜 주소\' 문제 해결)',
  email: '닉네임이 맞지 않아요 · 처음부터 다시 해 주세요',
  device: '이 브라우저는 저장 공간이 막혀 있어서 가입할 수 없어요',
  login: '로그인이 풀렸어요 · 다시 로그인해 주세요',
  account: '로그인한 계정이 필요해요',
  suspended: '이용 정지 중이라 할 수 없어요',
  once: '닉네임은 하루에 한 번만 바꿀 수 있어요',
  same: '지금 닉네임과 같아요',
  gone: '이 닉네임의 계정은 없어졌거나 이름이 바뀌었어요',
  v1: '서버에 계정 기능이 아직 없어요 (관리자: supabase/002_accounts.sql 붙여넣기)',
  net: '연결이 잠깐 끊겼어요 · 다시 눌러 주세요'
};
const errText = r => (r && r.err === 'nick' ? NICK_MSG[r.kind] || NICK_MSG.bad : ERR[r && r.err] || ERR.net);

export function createAccount({ net, byKey, G, hooks }){
  let st = null, acct = null;
  let F = null;            // 가입 중: { step, nick, pw, animal, color, ticket }
  let pick = null;         // 캐릭터 바꾸는 중: { animal, color }
  let armT = 0, armed = false, busy = false, waitT = 0;

  /* ---------- 상태 ---------- */
  function setStatus(s){
    if (!s || s.offline) return;
    st = s; acct = s.account || null;
    renderBtn();
  }
  async function refresh(){ const s = await net.status(); if (s && !s.offline) hooks.status(s); return s; }
  const v2 = () => !!(st && st.v === 2);
  const unitOf = h => { if (h === 'lanseon.apt') return '관리사무소장실'; const r = h && byKey.get(h); return r ? G.unitName(r.i) : ''; };
  function renderBtn(){
    const b = $('acctBtn'); if (!b) return;
    b.hidden = !v2();
    if (acct) {
      b.classList.add('me');
      b.innerHTML = avatarSVG(acct.animal, acct.color, 34) + (st.handle ? '<i class="abv">✅</i>' : '');
      b.setAttribute('aria-label', '내 계정 · ' + acct.nick);
    } else {
      b.classList.remove('me');
      b.innerHTML = '👤 로그인';
      b.setAttribute('aria-label', '로그인');
    }
  }

  /* ---------- 공통 조각 ---------- */
  const eyeBtn = id => '<button class="eye" data-act="aEye" data-for="' + id + '" aria-label="비밀번호 보기" type="button">👁️</button>';
  const nickField = (val = '', ac = 'username') => '<label class="fl" for="aNick">닉네임</label><div class="vin"><input id="aNick" type="text" value="' + esc(val) + '" maxlength="' + (ACCOUNT.nickMax + 4) + '" placeholder="한글·영어·숫자·_ ' + ACCOUNT.nickMin + '~' + ACCOUNT.nickMax + '자" autocomplete="' + ac + '" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next"></div>';
  const pwField = (ac = 'current-password', hint = '') => '<label class="fl" for="aPw">비밀번호</label><div class="vin"><input id="aPw" type="password" minlength="' + ACCOUNT.pwMin + '" maxlength="72" placeholder="' + (hint || ACCOUNT.pwMin + '자 이상') + '" autocomplete="' + ac + '" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go">' + eyeBtn('aPw') + '</div>';
  const say = (m, ok) => { const e = $('aErr'); if (e) { e.textContent = m || ''; e.classList.toggle('okmsg', !!ok); } };
  const val = id => ($(id) ? $(id).value : '');
  function busyBtn(sel, on, txt){ const b = document.querySelector(sel); if (!b) return; if (on) { b.dataset.t0 = b.textContent; b.textContent = txt || '잠깐만요…'; b.disabled = true; } else { b.textContent = b.dataset.t0 || b.textContent; b.disabled = false; } }

  /* ---------- 🔑 로그인 ---------- */
  function openLogin(msg = ''){
    if (!v2()) { toast(ERR.v1); return; }
    if (acct) { openProfile(); return; }
    F = null;
    showSheet('sheet', '<div class="unitchip">👤 랜선아파트 계정</div><h2>로그인</h2>' +
      (msg ? '<p class="anote">' + esc(msg) + '</p>' : '') +
      '<form id="aForm" class="aform" autocomplete="on" onsubmit="return false">' + nickField('', 'username') + pwField('current-password') + '</form>' +
      '<p id="aErr" class="verr" role="alert"></p>' +
      '<button class="btn primary big2" data-act="aLogin">로그인</button>' +
      '<button class="btn" data-act="aNew">✨ 처음이에요 · 계정 만들기</button>' +
      '<ul class="notes"><li>이 기기에서 로그인이 계속 유지돼요</li><li>비밀번호를 잊으면 찾을 수 없어요 (새 계정을 만들어요)</li></ul>');
    const n = $('aNick'), p = $('aPw');
    n.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); p.focus(); } });
    p.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); login(); } });
    tickWait();
  }
  // 비밀번호를 많이 틀렸을 때: 남은 초를 보여 줘요
  function tickWait(w){
    clearInterval(waitT);
    if (!w) return;
    let left = w;
    const btn = document.querySelector('[data-act=aLogin]');
    const show = () => { say('비밀번호를 여러 번 틀렸어요 · ' + left + '초 뒤에 다시 해 주세요'); if (btn) btn.disabled = left > 0; };
    show();
    waitT = setInterval(() => { left--; if (!$('aErr') || left <= 0) { clearInterval(waitT); if ($('aErr')) say(''); if (btn) btn.disabled = false; return; } show(); }, 1000);
  }
  async function login(){
    if (busy) return;
    const nick = val('aNick'), pw = val('aPw');
    const c = checkNick(nick);
    if (!c.ok && c.kind !== 'fake') { say(c.kind === 'empty' ? '닉네임을 써 주세요' : '닉네임이나 비밀번호가 달라요'); return; }
    if (!pw) { say('비밀번호를 써 주세요'); return; }
    busy = true; busyBtn('[data-act=aLogin]', true, '로그인 중…');
    const r = await net.account.login(nick, pw);
    busy = false; busyBtn('[data-act=aLogin]', false);
    if (!r || !r.ok) {
      const e = r && r.err;
      if (e === 'wait') { tickWait(r.wait); return; }
      if (e === 'wrong') { if (r.wait) tickWait(r.wait); else say('닉네임이나 비밀번호가 달라요' + (r.left > 0 ? ' · ' + r.left + '번 더 틀리면 1분씩 기다려요' : '')); sfx.play('fail'); return; }
      say(errText(r)); return;
    }
    if ($('aPw')) $('aPw').value = '';
    const s = r.status && !r.status.offline ? r.status : await net.status();
    hooks.status(s);
    closeSheet(true);
    sfx.play('ding');
    toast('반가워요, ' + ((s && s.account && s.account.nick) || nick) + '님! 👋', 2400);
  }

  /* ---------- ✨ 계정 만들기 (1 안내 · 2 닉네임·비밀번호 · 3 캐릭터) ---------- */
  function openSignup(){
    if (!v2()) { toast(ERR.v1); return; }
    if (acct) { openProfile(); return; }
    const [a, c] = randAvatar();
    F = { step: 1, nick: '', pw: '', animal: a, color: c, ticket: null, agree: false };
    step1();
  }
  function step1(){
    const old = st && st.old_handle;
    showSheet('sheet', '<div class="unitchip">✨ 계정 만들기 1/3</div><h2>만들기 전에 꼭 읽어 주세요</h2>' +
      '<div class="acard"><p><b>🙅 닉네임에 실명·학교·사는 곳을 쓰지 마세요</b></p><p><b>🔑 비밀번호를 잊으면 찾을 수 없어요</b></p></div>' +
      '<ul class="notes"><li>닉네임과 비밀번호만 받아요 · 이메일·전화번호·나이·학교는 묻지 않아요</li>' +
      '<li>고운 말 · 개인정보는 쓰지도 묻지도 않기 · 이상한 사람은 🚩 신고</li>' +
      '<li>1:1 대화·친구 추가는 없어요 · 같은 기기에서 하루 ' + ACCOUNT.signupsPerDay + '개까지</li></ul>' +
      (old ? '<p class="anote">✅ 이 기기에서 인증한 <b>@' + esc(old) + '</b> 님의 방은 계정을 만들면 그대로 옮겨져요</p>' : '') +
      '<label class="chk"><input id="aAgree" type="checkbox"' + (F.agree ? ' checked' : '') + '><span>이용 규칙을 확인했어요</span></label>' +
      '<button class="btn primary big2" data-act="aStep2"' + (F.agree ? '' : ' disabled') + '>다음</button>' +
      '<button class="btn ghost" data-act="aLoginOpen">이미 계정이 있어요 · 로그인</button>');
    $('aAgree').addEventListener('change', e => { F.agree = e.target.checked; const b = document.querySelector('[data-act=aStep2]'); if (b) b.disabled = !F.agree; });
  }
  function step2(){
    if (!F || !F.agree) { step1(); return; }
    F.step = 2;
    showSheet('sheet', '<div class="unitchip">✨ 계정 만들기 2/3</div><h2>닉네임과 비밀번호</h2>' +
      '<form id="aForm" class="aform" autocomplete="on" onsubmit="return false">' + nickField(F.nick, 'username') + '<p id="aNickOk" class="fhint">' + ACCOUNT.nickMin + '~' + ACCOUNT.nickMax + '자 · 한글·영어·숫자·밑줄(_) · 띄어쓰기 없이</p>' +
      pwField('new-password', ACCOUNT.pwMin + '자 이상 · 잊으면 못 찾아요') + '</form>' +
      '<p id="aErr" class="verr" role="alert"></p>' +
      '<button class="btn primary big2" data-act="aStep3">다음 · 캐릭터 고르기</button><button class="btn ghost" data-act="aBack1">‹ 앞으로</button>');
    const n = $('aNick'), p = $('aPw');
    if (F.pw) p.value = F.pw;
    n.addEventListener('input', () => { F.nick = n.value; liveNick(); say(''); });
    n.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); p.focus(); } });
    p.addEventListener('input', () => { F.pw = p.value; say(''); });
    p.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); toStep3(); } });
    liveNick();
  }
  function liveNick(){
    const el = $('aNickOk'); if (!el || !F) return;
    if (!F.nick) { el.textContent = ACCOUNT.nickMin + '~' + ACCOUNT.nickMax + '자 · 한글·영어·숫자·밑줄(_) · 띄어쓰기 없이'; el.className = 'fhint'; return; }
    const c = checkNick(F.nick);
    el.textContent = c.ok ? '좋아요! 쓸 수 있는지 서버에서도 확인할게요' : c.msg;
    el.className = 'fhint ' + (c.ok ? 'good' : 'bad');
  }
  async function toStep3(){
    if (busy || !F) return;
    F.nick = val('aNick'); F.pw = val('aPw');
    const c = checkNick(F.nick);
    if (!c.ok) { say(c.msg); return; }
    if (!checkPw(F.pw)) { say(ERR.weak); return; }
    busy = true; busyBtn('[data-act=aStep3]', true, '닉네임 확인 중…');
    const r = await net.account.begin(c.nick);
    busy = false; busyBtn('[data-act=aStep3]', false);
    if (!r || !r.ok) { say(errText(r)); return; }
    F.nick = r.nick || c.nick; F.ticket = r.ticket || null;
    step3();
  }
  function pickerHTML(a, c){
    return '<div class="avbig">' + avatarSVG(a, c, 104) + '</div>' +
      '<div class="dlab">동물</div><div class="avgrid">' + ANIMALS.map(([k, n]) => '<button class="avp' + (k === a ? ' on' : '') + '" data-ava="' + k + '" aria-pressed="' + (k === a) + '" aria-label="' + esc(n) + '">' + avatarSVG(k, c, 40) + '<span>' + esc(n) + '</span></button>').join('') + '</div>' +
      '<div class="dlab">색</div><div class="swrow">' + AVATAR_COLORS.map(k => '<button class="sw' + (k === c ? ' on' : '') + '" data-avc="' + k + '" aria-pressed="' + (k === c) + '" aria-label="' + esc(COLOR_NAMES[k] || k) + '"><i style="background:' + C[k] + '"></i></button>').join('') + '</div>';
  }
  function step3(){
    F.step = 3;
    showSheet('sheet', '<div class="unitchip">✨ 계정 만들기 3/3</div><h2>내 캐릭터 고르기</h2><p class="muted">단지를 돌아다닐 때 다른 사람에게 보이는 모습이에요 · 나중에 바꿀 수 있어요</p>' +
      '<div id="aPick">' + pickerHTML(F.animal, F.color) + '</div>' +
      '<p id="aErr" class="verr" role="alert"></p>' +
      '<button class="btn primary big2" data-act="aCreate">🎉 ‘' + esc(F.nick) + '’' + ro(F.nick) + ' 가입하기</button><button class="btn ghost" data-act="aBack2">‹ 앞으로</button>');
  }
  async function create(){
    if (busy || !F) return;
    busy = true; busyBtn('[data-act=aCreate]', true, '계정 만드는 중…');
    const r = await net.account.signup(F.nick, F.pw, F.animal, F.color, F.ticket);
    busy = false; busyBtn('[data-act=aCreate]', false);
    if (!r || !r.ok) {
      if (r && r.err === 'nick') { const m = errText(r); step2(); say(m); return; }
      say(errText(r)); return;
    }
    const nick = r.nick || F.nick, moved = r.moved && r.handle;
    F = null;
    const s = await refresh();
    const h = s && s.handle;
    confetti(50); sfx.play('clear');
    showSheet('sheet', '<div class="vdone"><div class="avbig">' + avatarSVG(acct ? acct.animal : 'cat', acct ? acct.color : 'orange', 104) + '</div><h2>환영해요, ' + esc(nick) + '님!</h2>' +
      '<p class="big">랜선아파트 계정이 생겼어요 🏠</p><p class="muted">이 기기에서 로그인이 유지돼요 · 비밀번호는 꼭 기억해 두세요</p></div>' +
      (moved ? '<p class="anote">✅ 이 기기에서 인증했던 <b>@' + esc(r.handle) + '</b> 님의 방을 계정으로 옮겼어요</p>' : '') +
      (h ? '<button class="btn primary big2" data-act="aMyRoom">🏠 내 방 가기</button>'
        : '<button class="btn primary big2" data-act="aLink">✋ 내 방 연결하기 (주민 인증)</button><p class="muted center">입주민이면 인스타 댓글로 인증해서 ✅ 주민 표시를 받을 수 있어요</p>') +
      '<button class="btn ghost" data-close>단지 둘러보기</button>');
  }

  /* ---------- 👤 내 계정 ---------- */
  function openProfile(){
    if (!acct) { openLogin(); return; }
    clearTimeout(armT); armed = false;
    const a = acct, h = st && st.handle, u = unitOf(h), nb = hooks.blocked ? hooks.blocked().length : 0;
    const susp = a.suspended, flag = a.flagged;
    showSheet('sheet', '<div class="pcard">' + avatarSVG(a.animal, a.color, 88) + '<h2>' + esc(a.nick) + '</h2>' +
      (h ? '<div class="pvf">✅ 주민' + (u ? ' · ' + esc(u) : '') + '</div>' : '<div class="pvf off">주민 인증 전</div>') +
      '<p class="muted">' + (a.created_at ? kstDay(a.created_at) + ' 가입' : '') + '</p></div>' +
      (susp ? '<div class="abanner">⏸ 이용 정지 중이에요' + (a.suspended_until && !/infinity/i.test(a.suspended_until) ? ' · ' + kst(a.suspended_until) + '까지' : '') + '<br><small>글쓰기·꾸미기·온라인 표시를 쓸 수 없어요</small></div>' : '') +
      (flag ? '<div class="abanner">🚩 신고가 쌓여서 지금은 다른 사람에게 내 캐릭터가 안 보여요<br><small>관리자가 확인하고 있어요</small></div>' : '') +
      '<div class="plist">' +
      (h ? '<button class="pitem" data-act="aMyRoom"><i>🏠</i><span>내 방 가기<small>' + esc(u || '@' + h) + '</small></span></button>'
        : '<button class="pitem hl" data-act="aLink"><i>✋</i><span>내 방 연결하기<small>인스타 댓글로 주민 인증 → ✅ 주민 · 동·호수</small></span></button>') +
      '<button class="pitem" data-act="aAvatar"><i>🎨</i><span>캐릭터 바꾸기</span></button>' +
      '<button class="pitem" data-act="aHide" role="switch" aria-checked="' + !!a.hide + '"><i>📍</i><span>내 위치 숨기기<small>' + (a.hide ? '켜짐 · 숫자에만 세고 캐릭터·목록에는 안 보여요' : '꺼짐 · 다른 사람 화면에 내 캐릭터가 보여요') + '</small></span><b class="tg' + (a.hide ? ' on' : '') + '"></b></button>' +
      '<button class="pitem" data-act="aRename"><i>✏️</i><span>닉네임 바꾸기<small>' + (a.next_rename ? kst(a.next_rename) + '부터 다시 바꿀 수 있어요' : '하루에 한 번 · 바꾸면 새 닉네임으로 로그인') + '</small></span></button>' +
      '<button class="pitem" data-act="aBlocked"><i>🙈</i><span>안 보기 목록<small>' + (nb ? nb + '명' : '아무도 없어요') + '</small></span></button>' +
      '<button class="pitem" data-act="aLogout"><i>🚪</i><span>로그아웃</span></button>' +
      '<button class="pitem warn" data-act="aDelete"><i>🗑️</i><span>탈퇴 (내 기록 지우기)<small>계정·인증·꾸민 방·쓴 글·게임 기록이 모두 지워져요</small></span></button>' +
      '</div><button class="btn ghost" data-close>닫기</button>');
  }
  function openAvatar(){
    if (!acct) return;
    pick = { animal: okAnimal(acct.animal), color: okColor(acct.color) };
    showSheet('sheet', '<div class="unitchip">🎨 캐릭터 바꾸기</div><h2>내 캐릭터</h2><div id="aPick">' + pickerHTML(pick.animal, pick.color) + '</div>' +
      '<p id="aErr" class="verr" role="alert"></p><button class="btn primary big2" data-act="aAvSave">💾 저장</button><button class="btn ghost" data-act="aProfile">‹ 내 계정</button>');
  }
  function repick(){
    const s = F && F.step === 3 ? F : pick;
    if (!s || !$('aPick')) return;
    $('aPick').innerHTML = pickerHTML(s.animal, s.color);
  }
  async function saveAvatar(){
    if (!pick || busy) return;
    busy = true; busyBtn('[data-act=aAvSave]', true, '저장 중…');
    const r = await net.account.save({ animal: pick.animal, color: pick.color });
    busy = false; busyBtn('[data-act=aAvSave]', false);
    if (!r || !r.ok) { say(errText(r)); return; }
    await refresh();
    pick = null;
    toast('캐릭터를 바꿨어요 🎨'); sfx.play('pop');
    openProfile();
  }
  async function toggleHide(){
    if (!acct || busy) return;
    busy = true;
    const on = !acct.hide;
    const r = await net.account.save({ hide: on });
    busy = false;
    if (!r || !r.ok) { toast(errText(r)); return; }
    await refresh();
    toast(on ? '📍 이제 내 위치를 숨겨요 · 숫자에만 세요' : '📍 다른 사람 화면에 내 캐릭터가 보여요', 2600);
    openProfile();
  }
  function openRename(){
    if (!acct) return;
    showSheet('sheet', '<div class="unitchip">✏️ 닉네임 바꾸기</div><h2>새 닉네임</h2>' +
      (acct.next_rename ? '<p class="anote">' + kst(acct.next_rename) + '부터 다시 바꿀 수 있어요 (하루 1번)</p>' : '') +
      nickField(acct.nick, 'off') + '<p id="aNickOk" class="fhint">바꾸면 다음부터 <b>새 닉네임</b>으로 로그인해요 · 하루에 한 번</p>' +
      '<p id="aErr" class="verr" role="alert"></p><button class="btn primary big2" data-act="aRenameGo"' + (acct.next_rename ? ' disabled' : '') + '>바꾸기</button><button class="btn ghost" data-act="aProfile">‹ 내 계정</button>');
    const n = $('aNick');
    n.addEventListener('input', () => { const c = checkNick(n.value), el = $('aNickOk'); el.textContent = c.ok ? '좋아요! 서버에서도 확인할게요' : c.msg; el.className = 'fhint ' + (c.ok ? 'good' : 'bad'); say(''); });
    n.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); rename(); } });
  }
  async function rename(){
    if (busy) return;
    const c = checkNick(val('aNick'));
    if (!c.ok) { say(c.msg); return; }
    busy = true; busyBtn('[data-act=aRenameGo]', true, '바꾸는 중…');
    const r = await net.account.rename(c.nick);
    busy = false; busyBtn('[data-act=aRenameGo]', false);
    if (!r || !r.ok) { say(r && r.err === 'once' && r.next_at ? ERR.once + ' · ' + kst(r.next_at) + '부터' : errText(r)); return; }
    await refresh();
    toast('닉네임을 ‘' + r.nick + '’' + ro(r.nick) + ' 바꿨어요 · 다음부터 새 닉네임으로 로그인해요', 3200);
    openProfile();
  }
  function openBlocked(){
    const list = hooks.blocked ? hooks.blocked() : [];
    showSheet('sheet', '<div class="unitchip">🙈 안 보기 목록</div><h2>안 보는 사람</h2><p class="muted">이 기기에서만 안 보여요 · 풀면 다시 보여요</p>' +
      (list.length ? list.map(b => '<div class="brow"><b>' + esc(b.n || '이웃') + '</b><button class="dch" data-ounblock="' + esc(b.id) + '">풀기</button></div>').join('') : '<p class="cempty">아무도 없어요</p>') +
      '<button class="btn ghost" data-act="aProfile">‹ 내 계정</button>');
  }
  async function logout(){
    if (busy) return;
    busy = true;
    await net.account.logout();
    busy = false;
    await refresh();
    closeSheet(true);
    toast('로그아웃했어요 · 또 만나요 👋');
  }
  async function remove(btn){
    if (!armed) {
      armed = true; clearTimeout(armT);
      btn.classList.add('armed');
      btn.querySelector('span').innerHTML = '정말 탈퇴할까요?<small>한 번 더 누르면 지워져요 · 되돌릴 수 없어요</small>';
      armT = setTimeout(() => { armed = false; if (sheetOpen() === 'sheet' && document.querySelector('[data-act=aDelete]')) openProfile(); }, 4000);
      return;
    }
    armed = false; clearTimeout(armT);
    if (busy) return;
    busy = true;
    const r = await net.account.remove();
    busy = false;
    if (!r || !r.ok) { toast(errText(r)); return; }
    await refresh();
    closeSheet(true);
    toast('탈퇴했어요 · 내 기록을 모두 지웠어요', 3000);
  }

  /* ---------- 누르기 (main.js click 에서 먼저) ---------- */
  function click(e){
    const av = e.target.closest('[data-ava],[data-avc]');
    if (av) {
      const s = F && F.step === 3 ? F : pick;
      if (!s) return false;
      if (av.dataset.ava) s.animal = av.dataset.ava; else s.color = av.dataset.avc;
      sfx.play('tick'); repick();
      return true;
    }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return false;
    switch (b.dataset.act) {
      case 'acct': if (acct) openProfile(); else openLogin(); return true;
      case 'aLoginOpen': openLogin(); return true;
      case 'aLogin': login(); return true;
      case 'aNew': openSignup(); return true;
      case 'aEye': { const i = $(b.dataset.for); if (i) { i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? '👁️' : '🙈'; b.setAttribute('aria-label', i.type === 'password' ? '비밀번호 보기' : '비밀번호 숨기기'); } return true; }
      case 'aStep2': step2(); return true;
      case 'aBack1': if (F) { F.nick = val('aNick'); F.pw = val('aPw'); } step1(); return true;
      case 'aStep3': toStep3(); return true;
      case 'aBack2': step2(); return true;
      case 'aCreate': create(); return true;
      case 'aProfile': openProfile(); return true;
      case 'aAvatar': openAvatar(); return true;
      case 'aAvSave': saveAvatar(); return true;
      case 'aHide': toggleHide(); return true;
      case 'aRename': openRename(); return true;
      case 'aRenameGo': rename(); return true;
      case 'aBlocked': openBlocked(); return true;
      case 'aLogout': logout(); return true;
      case 'aDelete': remove(b); return true;
      case 'aLink': closeSheet(true); hooks.verify(); return true;
      case 'aMyRoom': { const h = st && st.handle, r = h && byKey.get(h); closeSheet(true); if (r) hooks.openResident(r); else if (h === 'lanseon.apt' && hooks.openOffice) hooks.openOffice(); return true; }
    }
    return false;
  }

  return { setStatus, refresh, click, openLogin, openSignup, openProfile, openBlocked, refreshBlocked: () => { if (sheetOpen() === 'sheet' && document.querySelector('.brow, #sheet [data-act=aProfile]') && document.querySelector('#sheet .unitchip') && /안 보기/.test(document.querySelector('#sheet .unitchip').textContent)) openBlocked(); },
    account: () => acct, status: () => st };
}
