/* 🪙 코인 지갑 · 📅 출석 · 🏆 랭킹 · 🎮 미니게임 코인 (js/coin-rules.js · net.coinStatus … · supabase/003_coins.sql)
   · 코인은 게임 안에서만 써요 (진짜 돈·결제·현금으로 바꾸기 없음) · 계정(닉네임 + 비밀번호)으로 로그인한 사람만 모아요
   · 위 띠 🪙 칩 → 지갑: 오늘 번 코인 n/300 · 출석 · 🏠 내 집(꾸미기·넓히기) · 🏆 랭킹 · 🎮 미니게임
   · 미니게임: 시작할 때 run_start → 끝나면 run_finish(점수) → 결과 카드에 "🪙 +12" (구경꾼은 "로그인하면 +12🪙")
   · 003_coins.sql 이 없는 서버면(err 'missing') 아무것도 안 보여요 */
import { COIN, GAME_IDS, coinsFor, fmtCoin } from '../coin-rules.js';
import { HOUSE, MAX_LV, houseOf } from '../room-items.js';
import { avatarSVG } from './avatar.js';
import { $, esc, toast, showSheet, closeSheet, sheetOpen } from './ui.js';
import { sfx } from './sfx.js';

export const GAME_NAMES = { parcel: ['📦', '택배 배달'], recycle: ['♻️', '분리수거'], cats: ['🐈', '길고양이 찾기'] };
const MEDAL = ['🥇', '🥈', '🥉'];

// hooks: { handle() 인증한 내 아이디 | null · account() 내 계정 | null · openDecor() · openModel() · openGames() · openLogin(msg) · isBlocked(pid) · econLine() 💰 경제 버튼 줄 · dot() 지갑 점 · canTrade() · trade(who) 🤝 }
export function createCoins({ net, hooks }){
  let st = null;            // 마지막 지갑 { ok, coins, total, today, cap, attend{ done, streak, next }, bag, house{ handle, lv } }
  let ready = false;        // 코인 서버가 있어요 (003_coins.sql)
  let missing = false;      // 003 이 없는 서버 → 코인 기능을 모두 숨겨요
  const runs = new Map();   // 게임 → run id (Promise)
  const subs = new Set();
  const chip = $('coinChip');

  const emit = () => subs.forEach(f => { try { f(st); } catch (e) { /* */ } });
  // 칩 숫자: 늘면 0.6초 동안 차르르 올라가요 (줄면 바로)
  let shown = null, cRaf = 0;
  function countTo(v){
    const b = chip.querySelector('b'); cancelAnimationFrame(cRaf);
    if (shown == null || v <= shown || document.hidden) { shown = v; b.textContent = fmtCoin(v); return; }
    const a = shown, t0 = performance.now(); shown = v;
    chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump');
    const step = () => { const k = Math.min(1, (performance.now() - t0) / 600), e = 1 - Math.pow(1 - k, 3); b.textContent = fmtCoin(Math.round(a + (v - a) * e)); if (k < 1) cRaf = requestAnimationFrame(step); };
    step();
  }
  function paint(){
    if (!chip) return;
    chip.hidden = !st;
    if (st) { countTo(st.coins); chip.classList.toggle('dot', !!(st.attend && !st.attend.done) || !!(hooks.dot && hooks.dot())); }
  }
  async function refresh(){
    const r = await net.coinStatus().catch(() => null);
    if (r && r.err === 'missing') { missing = true; ready = false; st = null; }
    else if (r && r.ok) { st = r; ready = true; missing = false; }
    else { st = null; if (r && r.err === 'login' && !missing && !ready) probe(); }
    paint(); emit();
    return st;
  }
  // 로그인 안 한 사람: 코인 서버가 있는지만 (랭킹은 누구나 봐요)
  let probing = null;
  function probe(){
    if (probing || ready || missing) return probing;
    probing = net.ranks('parcel', true).then(r => { if (r && r.ok) ready = true; else if (r && r.err && /ranks|function|schema/i.test(String(r.detail || r.err))) missing = true; emit(); }).catch(() => {}).finally(() => { probing = null; });
    return probing;
  }
  const set = patch => { if (st) { Object.assign(st, patch); paint(); emit(); } };

  /* ---------- 🎮 미니게임 ---------- */
  function start(g){
    runs.delete(g);
    if (!st || !COIN.games[g]) return;
    runs.set(g, net.runStart(g).then(r => (r && r.ok ? r.id : { err: (r && r.err) || 'net' })).catch(() => ({ err: 'net' })));
  }
  // 끝 → { ok, got, coins, today, cap, new_week, rank … } · 로그인 안 했으면 null
  async function finish(g, score){
    const p = runs.get(g); runs.delete(g);
    if (!p) return null;
    const id = await p;
    if (!id || typeof id === 'object') return { ok: false, err: (id && id.err) || 'run' };
    const r = await net.runFinish(id, score).catch(() => null);
    if (r && r.ok) set({ coins: r.coins, today: r.today, total: (st ? st.total : 0) + (r.got || 0) });
    return r || { ok: false, err: 'net' };
  }
  // 결과 카드 자리 (코인 받는 중 · 구경꾼 안내)
  function resultSlot(g, score){
    if (missing || !COIN.games[g]) return '';
    if (runs.has(g)) return '<div id="gCoin" class="gcoin wait">🪙 코인 받는 중…</div>';
    if (!st && ready) { const n = coinsFor(g, score); return n > 0 ? '<div class="gcoin guest">👤 로그인하면 이 판으로 <b>+' + n + '🪙</b> · 코인으로 내 집을 꾸며요<button class="btn sm" data-act="coinLogin">로그인</button></div>' : ''; }
    return '';
  }
  function resultHTML(g, r){
    if (!r) return '';
    if (r.ok) {
      const rk = r.rank ? '<span>🏆 이번 주 <b>' + r.rank + '위</b>' + (r.new_week ? ' · 내 최고!' : '') + '</span>' : '';
      if (r.got > 0) return '<div class="gcoinin"><div class="g1">🪙 <b>+' + r.got + '</b> 코인!</div><div class="g2">지금 ' + fmtCoin(r.coins) + '🪙 · 오늘 ' + fmtCoin(r.today) + '/' + fmtCoin(r.cap) + rk + '</div><button class="btn sm" data-act="ranks" data-game="' + g + '">🏆 랭킹</button></div>';
      if (r.today >= r.cap) return '<div class="gcoinin dim"><div class="g2">오늘 게임 코인은 다 모았어요 (' + fmtCoin(r.cap) + '/' + fmtCoin(r.cap) + ') · 내일 또 만나요 🌙' + rk + '</div><button class="btn sm" data-act="ranks" data-game="' + g + '">🏆 랭킹</button></div>';
      return '<div class="gcoinin dim"><div class="g2">점수가 있어야 코인을 받아요 · 한 번 더!' + rk + '</div></div>';
    }
    const why = { time: '너무 빨리 끝나서 이번 판은 코인이 없어요', runs: '오늘 코인 받는 판은 다 했어요 · 내일 또!', score: '이번 판 점수는 확인하지 못했어요', login: '로그인이 풀려서 코인을 못 받았어요', suspended: '⏸ 이용 정지 중이라 코인을 못 받아요' }[r.err] || '코인 연결이 잠깐 끊겼어요 · 다음 판에 다시 받아요';
    return '<div class="gcoinin dim"><div class="g2">' + esc(why) + '</div></div>';
  }
  // 게임 화면(🎮 단지 미션) 위 줄
  function gamesLine(){
    if (missing) return '';
    if (st) return '<div class="cline"><span>🪙 <b>' + fmtCoin(st.coins) + '</b> · 오늘 ' + fmtCoin(st.today) + '/' + fmtCoin(st.cap) + '</span><button class="btn sm" data-act="ranks">🏆 랭킹</button><button class="btn sm" data-act="wallet">🪙 지갑</button></div>';
    if (ready) return '<div class="cline guest"><span>👤 로그인하면 게임으로 <b>코인</b>을 모아 내 집을 넓히고 꾸며요</span><button class="btn sm" data-act="coinLogin">로그인</button><button class="btn sm" data-act="ranks">🏆 랭킹</button></div>';
    return '';
  }

  /* ---------- 🪙 지갑 ---------- */
  function walletHTML(){
    if (!st) return '<h2>🪙 코인</h2><p class="big">계정으로 로그인하면 미니게임으로 코인을 모아요</p><p class="muted">코인으로 내 집을 넓히고(원룸 → 베란다 정원) 예쁜 가구를 사요</p><button class="btn primary" data-act="coinLogin">👤 로그인 · 가입</button><button class="btn" data-act="ranks">🏆 랭킹 구경</button><button class="btn ghost" data-close>닫기</button>';
    const a = st.attend || {}, pct = Math.round(100 * Math.min(1, st.today / Math.max(1, st.cap)));
    const h = hooks.handle(), lv = st.house && st.house.lv ? st.house.lv : 1, H = houseOf(lv), nx = lv < MAX_LV ? HOUSE[lv] : null;
    const house = h
      ? '<div class="wcard"><div class="wt">' + H.emoji + ' 내 집 · <b>' + esc(H.name) + '</b> <small>(' + lv + '/' + MAX_LV + '단계)</small></div>' +
        (nx ? '<div class="wn">다음: ' + nx.emoji + ' ' + esc(nx.name) + ' · ' + esc(nx.say) + ' · <b>🪙 ' + fmtCoin(nx.price) + '</b></div>' : '<div class="wn">🌿 가장 큰 집이에요!</div>') +
        '<button class="btn primary" data-act="coinDecor">🎨 내 집 꾸미러 가기</button></div>'
      : '<div class="wcard"><div class="wt">🧪 모델하우스</div><div class="wn">✋ 인스타 \'인증 1234\' 댓글로 내 방을 연결하면 진짜 내 집을 꾸며요 · 그 전엔 이 휴대폰에서 미리 꾸며 봐요</div><button class="btn primary" data-act="coinModel">🧪 모델하우스 꾸며 보기</button></div>';
    return '<h2>🪙 내 코인</h2>' +
      '<div class="wbig">' + fmtCoin(st.coins) + '<small>🪙</small></div>' +
      '<div class="wbar"><i style="width:' + pct + '%"></i></div><p class="muted center">오늘 게임으로 번 코인 ' + fmtCoin(st.today) + ' / ' + fmtCoin(st.cap) + '</p>' +
      (a.done ? '<div class="wrow ok">📅 오늘 출석했어요 · 연속 <b>' + (a.streak || 1) + '일</b></div>'
        : '<button class="btn primary big2" data-act="attend">📅 출석하고 <b>+' + (a.next || COIN.attend) + '🪙</b> 받기</button>') +
      house +
      (hooks.econLine ? hooks.econLine() : '') +
      '<div class="wbtns"><button class="btn" data-act="coinGames">🎮 미니게임으로 벌기</button><button class="btn" data-act="ranks">🏆 랭킹</button></div>' +
      '<p class="muted small center">코인은 게임 안에서만 써요 · 진짜 돈으로 사거나 바꿀 수 없어요</p>' +
      '<button class="btn ghost" data-close>닫기</button>';
  }
  async function openWallet(){
    showSheet('sheet', walletHTML());
    await refresh();
    if (sheetOpen() === 'sheet' && $('sheet').querySelector('.wbig, [data-act=coinLogin]')) $('sheet').querySelector('.body').innerHTML = walletHTML();
  }
  async function attend(btn){
    if (btn) { btn.disabled = true; btn.textContent = '받는 중…'; }
    const r = await net.attend().catch(() => null);
    if (r && r.ok) { sfx.play('ding'); set({ coins: r.coins, attend: { done: true, streak: r.streak, next: r.got } }); toast('📅 출석 +' + r.got + '🪙 · 연속 ' + r.streak + '일', 2600); }
    else if (r && r.err === 'done') toast('오늘은 벌써 출석했어요 · 내일 또 와요');
    else toast('연결이 잠깐 끊겼어요 · 다시 눌러 주세요');
    await refresh();
    if (sheetOpen() === 'sheet' && $('sheet').querySelector('.wbig')) $('sheet').querySelector('.body').innerHTML = walletHTML();
  }

  /* ---------- 🏆 랭킹 ---------- */
  const R = { g: 'parcel', week: true, seq: 0 };
  function ranksFrame(body){
    return '<h2>🏆 랭킹</h2>' +
      '<div class="rtabs">' + GAME_IDS.map(g => '<button class="dch' + (R.g === g ? ' on' : '') + '" data-rkg="' + g + '">' + GAME_NAMES[g][0] + ' ' + GAME_NAMES[g][1] + '</button>').join('') + '</div>' +
      '<div class="rtabs sm"><button class="dch' + (R.week ? ' on' : '') + '" data-rkw="1">이번 주</button><button class="dch' + (!R.week ? ' on' : '') + '" data-rkw="0">역대</button></div>' +
      '<div id="rkList" class="rklist">' + body + '</div>' +
      '<p class="muted small center">계정으로 로그인한 사람만 올라가요 · 이번 주 = 월요일 0시(한국)부터</p>' +
      '<button class="btn primary" data-act="goGame" data-game="' + R.g + '">▶ ' + GAME_NAMES[R.g][0] + ' ' + GAME_NAMES[R.g][1] + ' 하러 가기</button>' +
      '<button class="btn ghost" data-close>닫기</button>';
  }
  function rowHTML(x){
    const hid = hooks.isBlocked && x.pid && hooks.isBlocked(x.pid);
    const medal = x.rank <= 3 ? MEDAL[x.rank - 1] : '<span class="rkn">' + x.rank + '</span>';
    return '<div class="rkrow' + (x.me ? ' me' : '') + '"><span class="rkm">' + medal + '</span>' +
      (hid ? '<span class="rka off">🙈</span><b class="rknick muted">안 보는 사람</b>' : '<span class="rka">' + avatarSVG(x.animal, x.color, 34) + '</span><b class="rknick">' + esc(x.nick || '') + (x.v ? ' <i>✅</i>' : '') + (x.me ? ' <em>나</em>' : '') + '</b>') +
      '<span class="rks">' + fmtCoin(x.score) + '<small>점</small></span>' +
      (!x.me && !hid && x.pid && st && hooks.canTrade && hooks.canTrade() ? '<button class="rktr" data-trpid="' + esc(x.pid) + '" data-trn="' + esc(x.nick || '') + '" data-tra="' + esc(x.animal || '') + '" data-trc="' + esc(x.color || '') + '" data-trv="' + (x.v ? 1 : '') + '" aria-label="거래 제안">🤝</button>' : '') + '</div>';
  }
  async function loadRanks(){
    const my = ++R.seq;
    const box = $('rkList'); if (box) box.innerHTML = '<p class="cempty">불러오는 중…</p>';
    const r = await net.ranks(R.g, R.week).catch(() => null);
    if (my !== R.seq) return;
    const el = $('rkList'); if (!el) return;
    if (!r || !r.ok) { el.innerHTML = '<p class="cempty">랭킹을 불러오지 못했어요 · 잠시 뒤에 다시 열어 주세요</p>'; return; }
    const list = r.list || [];
    let html = list.length ? list.map(rowHTML).join('') : '<p class="cempty">' + (R.week ? '이번 주' : '아직') + ' 기록이 없어요 · 첫 1등이 되어 보세요! 🏆</p>';
    if (r.me && !list.some(x => x.me)) html += '<div class="rkgap">⋯</div>' + rowHTML({ rank: r.me.rank, score: r.me.score, me: true, nick: (hooks.account() || {}).nick || '나', animal: (hooks.account() || {}).animal, color: (hooks.account() || {}).color });
    else if (!r.me && st) html += '<p class="muted small center">한 판 하면 내 순위가 나와요</p>';
    el.innerHTML = html;
  }
  function openRanks(g){
    if (g && COIN.games[g]) R.g = g;
    showSheet('sheet', ranksFrame('<p class="cempty">불러오는 중…</p>'));
    loadRanks();
  }

  /* ---------- 누르기 (main.js click 에서 먼저 · 맡은 버튼이면 true) ---------- */
  function click(e){
    const tr = e.target.closest('[data-trpid]');
    if (tr) { const d = tr.dataset; hooks.trade({ pid: d.trpid, nick: d.trn, animal: d.tra, color: d.trc, v: !!d.trv }); return true; }
    const t = e.target.closest('[data-rkg],[data-rkw]');
    if (t) {
      if (t.dataset.rkg) R.g = t.dataset.rkg; else R.week = t.dataset.rkw === '1';
      $('sheet').querySelector('.body').innerHTML = ranksFrame('<p class="cempty">불러오는 중…</p>'); loadRanks();
      return true;
    }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return false;
    switch (b.dataset.act) {
      case 'wallet': openWallet(); return true;
      case 'attend': attend(b); return true;
      case 'ranks': openRanks(b.dataset.game); return true;
      case 'coinLogin': closeSheet(true); hooks.openLogin('👤 로그인하면 미니게임으로 코인을 모아요'); return true;
      case 'coinDecor': closeSheet(true); hooks.openDecor(); return true;
      case 'coinModel': closeSheet(true); hooks.openModel(); return true;
      case 'coinGames': closeSheet(true); hooks.openGames(); return true;
    }
    return false;
  }

  if (chip) chip.addEventListener('click', e => { e.stopPropagation(); openWallet(); });
  return {
    refresh, probe, click, start, finish, resultSlot, resultHTML, gamesLine, openWallet, openRanks, set,
    state: () => st, ready: () => ready && !missing, missing: () => missing,
    onChange(f){ subs.add(f); return () => subs.delete(f); }
  };
}
