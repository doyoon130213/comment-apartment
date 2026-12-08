/* 💰 경제 화면 — 💼 오늘 벌기 · 🏪 장터(주민끼리 사고팔기) · 🎰 행운 오락실 · 👍 방 좋아요 · 👀 이웃 방 구경 · 🪙 단지 동전
   · 숫자 규칙은 js/econ-rules.js 한 곳 (서버 supabase/004_economy.sql 이 같은 숫자) · 결과는 전부 서버가 정해요
   · 코인은 게임 안에서만 (진짜 돈·결제·현금 바꾸기·코인 보내기 없음) · 장터는 물건만 사고팔아요 (값은 상점 값의 50~150%)
   · 오락실은 한 판 한도만 있고(하루 한도 없음 · 2026-12-08) 관리자가 ?admin 에서 바로 바꾸거나 꺼요 · 평균하면 조금씩 잃어요 (화면에도 써 둬요)
   · 004 가 없는 서버면(err 'missing') 이 화면들은 숨어요 */
import { kstHour, ECON, questsOf, marketRange, marketNet, sellPrice, tradeCheck, tradeValue, tradeItems } from '../econ-rules.js';
import { fmtCoin, attendCoins } from '../coin-rules.js';
import { itemInfo, shopInfo, PAPERS2, FLOORS2, RUGS2, VIEWS } from '../room-items.js';
import { avatarSVG } from './avatar.js';
import { $, esc, toast, showSheet, sheetOpen } from './ui.js';
import { sfx } from './sfx.js';

const SURF_LIST = { paper: PAPERS2, floor: FLOORS2, rug: RUGS2, view: VIEWS };
const SURF_NAME = { paper: '벽지', floor: '바닥', rug: '러그', view: '창밖 풍경' };
export function labelOf(key){
  const i = key.indexOf(':');
  if (i > 0) { const kind = key.slice(0, i), s = (SURF_LIST[kind] || []).find(x => x.id === key.slice(i + 1)); return s ? { emoji: s.emoji, name: SURF_NAME[kind] + ' · ' + s.name } : { emoji: '🎁', name: key }; }
  const it = itemInfo(key); return it ? { emoji: it.emoji, name: it.name } : { emoji: '🎁', name: key };
}
const left = iso => { const ms = new Date(iso) - Date.now(); if (ms <= 0) return '끝남'; const h = Math.floor(ms / 3600e3); return h >= 24 ? Math.floor(h / 24) + '일 ' + (h % 24) + '시간' : h >= 1 ? h + '시간' : Math.max(1, Math.round(ms / 60e3)) + '분'; };
const ago = iso => { const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000); return s < 50 ? '방금' : s < 3600 ? Math.round(s / 60) + '분 전' : s < 86400 ? Math.floor(s / 3600) + '시간 전' : Math.floor(s / 86400) + '일 전'; };
const bits = n => { let c = 0; while (n) { c += n & 1; n >>>= 1; } return c; };
// 줍는 동전 자리 (1시간마다 바뀌어요 · 모두 같은 자리 · slot = coinSlot())
export function pickSpots(day, n = ECON.pickup.n){
  let h = 0; for (const ch of String(day)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return h / 4294967296; };
  return Array.from({ length: n }, () => [rnd(), rnd()]);
}

// hooks: { coins (createCoins) · handle() · isAdmin() · openStreet() · openGames() · openLogin(msg) · isBlocked(pid) · visitSomeone() · people() 🟢 접속한 계정 · busy() 게임·꾸미기 중 · confetti(n) }
export function createEcon({ net, hooks }){
  const coins = hooks.coins;
  let es = null;            // 마지막 econ_status
  let missing = false;
  const subs = new Set();
  const emit = () => subs.forEach(f => { try { f(es); } catch (e) { /* */ } });
  const cst = () => coins.state();
  const setCoins = c => { if (typeof c === 'number') coins.set({ coins: c }); };
  const can = () => !missing && !!cst();
  const claimable = () => !!es && (!es.rent.done || es.quests.some(q => !q.claimed && q.n >= q.need));

  async function refresh(){
    if (missing || !cst()) { es = null; emit(); return null; }
    const r = await net.econStatus().catch(() => null);
    if (r && r.err === 'missing') { missing = true; es = null; }
    else es = r && r.ok ? r : null;
    emit();
    await pullNews();
    paintDot();
    return es;
  }
  const rerender = (sel, fn) => { const b = $('sheet'); if (sheetOpen() === 'sheet' && b.querySelector(sel)) b.querySelector('.body').innerHTML = fn(); };

  /* ---------- 지갑에 붙는 줄 (coins.js 지갑 화면 안) ---------- */
  function walletLine(){
    if (missing || !cst()) return '';
    const d = claimable() ? ' <i class="edot"></i>' : '', g = gifts(), tn = news ? news.trades_in + news.trades_new : 0;
    return (g.length ? '<button class="giftbar" data-act="gOpen">🎁 관리사무소 선물 ' + g.length + '개 <b>+' + fmtCoin(g.reduce((a, x) => a + x.amount, 0)) + '🪙</b><span>받기 ›</span></button>' : '') +
      '<div class="ebtns' + (tmiss ? '' : ' four') + '"><button class="btn" data-act="econEarn">💼 오늘 벌기' + d + '</button><button class="btn" data-act="market">🏪 장터</button>' +
      (tmiss ? '' : '<button class="btn" data-act="trades">🤝 거래<i id="trBadge" class="tbadge"' + (tn ? '' : ' hidden') + '>' + tn + '</i></button>') +
      '<button class="btn" data-act="arcade">🎰 오락실</button></div>';
  }

  /* ---------- 💼 오늘 벌기 ---------- */
  function row(emoji, title, sub, right){ return '<div class="erow"><span class="ee">' + emoji + '</span><div class="et"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div><div class="er">' + right + '</div></div>'; }
  const done = '<span class="eok">✓ 받음</span>';
  function earnHTML(){
    const c = cst();
    if (!c) return '<h2 class="eearn">💼 오늘 벌기</h2><p class="big">계정으로 로그인하면 여러 방법으로 코인을 모아요</p><button class="btn primary" data-act="coinLogin">👤 로그인 · 가입</button><button class="btn ghost" data-close>닫기</button>';
    if (!es) return '<h2 class="eearn">💼 오늘 벌기</h2><p class="cempty">불러오는 중…</p><button class="btn ghost" data-close>닫기</button>';
    const a = c.attend || {}, qs = es.quests.map(q => {
      const Q = ECON.quests.find(x => x.id === q.id) || { emoji: '📋', title: q.id };
      const r = q.claimed ? done : q.n >= q.need ? '<button class="btn sm primary" data-act="eQuest" data-q="' + q.id + '">+' + q.coin + '🪙 받기</button>' : '<span class="epr">' + q.n + '/' + q.need + '</span>';
      return row(Q.emoji, esc(Q.title), '🪙 +' + q.coin, r);
    }).join('');
    const pk = bits(picksNow()), v = es.visits, lk = es.likes, pc = es.pick_cnt != null ? Math.max(es.pick_cnt, pk) : pk;
    // 오늘 모은 코인 (하루 한도 없음 · 2026-12-08)
    const got = (a.done ? attendCoins(a.streak || 1) : 0) + (es.rent.done ? es.rent.coin : 0) + es.quests.reduce((x, q) => x + (q.claimed ? q.coin : 0), 0) + pc * es.pick_coin + v.n * v.coin + lk.gave * ECON.like.give + lk.got * ECON.like.get + c.today;
    const todo = (a.done ? 0 : 1) + (es.rent.done ? 0 : 1) + es.quests.filter(q => !q.claimed && q.n >= q.need).length;
    return '<h2 class="eearn">💼 코인 벌기</h2>' +
      '<div class="esum"><div class="esl"><i class="ccoin big"></i><div><small>오늘 모은 코인</small><b>+' + fmtCoin(got) + '</b></div></div>' +
      '<div class="esr">' + (todo ? '<span class="echip hot">🎁 지금 받을 것 ' + todo + '개</span>' : '<span class="echip">✨ 받을 건 다 받았어요</span>') + '<span class="echip">♾️ 하루 한도 없음</span></div></div>' +
      '<div class="esec">오늘 바로</div>' +
      row('📅', '출석', a.done ? '연속 ' + (a.streak || 1) + '일' : '날마다 오면 조금씩 늘어요', a.done ? done : '<button class="btn sm primary" data-act="eAttend">+' + (a.next || 0) + '🪙 받기</button>') +
      row('🏠', '월세', hooks.handle() ? '집이 넓을수록 많이 받아요' : '✅ 내 방을 연결하면 더 받아요', es.rent.done ? done : '<button class="btn sm primary" data-act="eRent">+' + es.rent.coin + '🪙 받기</button>') +
      '<div class="esec">📋 오늘의 일거리 (3개)</div>' + qs +
      '<div class="esec">돌아다니며</div>' +
      row('🪙', '단지 동전 줍기', '🚶 걸어 다니면 바닥에 반짝여요 · 하나에 +' + es.pick_coin + ' · ⏰ 1시간마다 새 동전', '<span class="epr">' + pk + '/' + es.pick_n + '</span><button class="btn sm" data-act="eStreet">🚶 걷기</button>') +
      row('👀', '이웃 방 구경', '처음 보는 방마다 +' + v.coin + ' · 오늘 ' + v.n + '곳', '<button class="btn sm" data-act="eVisit">구경</button>') +
      row('👍', '좋아요 누르기', '누르면 +' + ECON.like.give + ' · 내 방이 받으면 +' + ECON.like.get, '<span class="epr">' + lk.gave + '번</span>') +
      (lk.got ? '<p class="muted small center">오늘 내 방이 받은 좋아요 ' + lk.got + '개 · +' + lk.got * ECON.like.get + '🪙</p>' : '') +
      '<div class="esec">그 밖에</div>' +
      row('🎮', '미니게임', '점수만큼 (한 판 최대 60) · 오늘 +' + fmtCoin(c.today), '<button class="btn sm" data-act="coinGames">하러 가기</button>') +
      row('💰', '되팔기 · 장터', '안 쓰는 물건을 팔아요', '<button class="btn sm" data-act="market" data-tab="sell">팔기</button>') +
      '<p class="muted small center">코인은 게임 안에서만 써요 · 진짜 돈이 아니에요</p><button class="btn ghost" data-close>닫기</button>';
  }
  async function openEarn(){
    showSheet('sheet', earnHTML());
    await refresh();
    reEarn();
  }
  const reEarn = () => rerender('.eearn', earnHTML);
  async function act(btn, p, ok){
    if (btn) { btn.disabled = true; btn.textContent = '…'; }
    const r = await p.catch(() => null);
    if (r && r.ok) { setCoins(r.coins); if (r.got) { sfx.play('coin'); burst(btn, '+' + fmtCoin(r.got)); toast(ok(r), 2400); } }
    else toast(errMsg(r), 2600);
    await refresh(); return r;
  }
  function errMsg(r){
    const e = r && r.err;
    return { done: '이미 받았어요 · 내일 또!', todo: '아직 다 하지 않았어요', max: '오늘 한도를 다 썼어요 · 내일 또!', login: '👤 로그인이 필요해요', suspended: '⏸ 이용 정지 중이에요',
      coins: '🪙 코인이 모자라요', used: '🏠 꾸민 집에 놓여 있어서 못 팔아요 · 먼저 집에서 빼 주세요', cap: '🎒 가방에 그 물건이 꽉 찼어요', full: '🏪 한 번에 ' + ECON.market.maxList + '개까지 올려요',
      sold: '벌써 팔렸어요', gone: '이제 없는 물건이에요', mine: '내 물건은 못 사요', off: '🎰 오락실이 지금 쉬는 중이에요', plays: '🎰 오늘 할 수 있는 판을 다 했어요 · 내일 또!',
      day: '🎰 오늘 걸 수 있는 코인을 다 썼어요' + (r && r.left ? ' (' + r.left + '🪙 남음)' : ''), bet: '🎰 걸 수 있는 코인은 ' + (r && r.min) + '~' + (r && r.max) + '🪙',
      price: '값은 ' + (r && r.min) + '~' + (r && r.max) + '🪙 사이로', admin: '관리자만 바꿀 수 있어요', handle: '찾을 수 없는 방이에요' }[e] || '연결이 잠깐 끊겼어요 · 다시 눌러 주세요';
  }

  /* ---------- 👀 이웃 방 · 👍 좋아요 (방 보기) ---------- */
  let likeH = null;
  function paintLike(n, mine, show){
    const b = $('rmLike'); if (!b) return;
    b.hidden = !show; b.classList.toggle('on', !!mine);
    b.innerHTML = '👍 <b>' + fmtCoin(n || 0) + '</b>';
  }
  // 방이 열릴 때 (r = 주민 · 내 방이면 own) → 좋아요 수 · 구경 코인
  async function enterRoom(r, own){
    likeH = r && !r.model ? r.key : null;
    paintLike(0, false, false);
    if (!likeH || missing) return;
    const h = likeH;
    const lk = await net.roomLikes(h).catch(() => null);
    if (likeH !== h || !lk || !lk.ok) return;
    paintLike(lk.likes, lk.mine || own, true);
    const b = $('rmLike'); if (b) b.dataset.own = own ? '1' : '';
    if (own || !cst()) return;
    const v = await net.visitRoom(h).catch(() => null);
    if (likeH !== h) return;
    if (v && v.ok) { setCoins(v.coins); toast('👀 이웃 방 구경 +' + v.got + '🪙 · 오늘 ' + v.n + '곳', 1800); refresh(); }
  }
  const leaveRoom = () => { likeH = null; paintLike(0, false, false); };
  async function like(btn){
    if (!likeH) return;
    if (btn.dataset.own) { toast('내 방이에요 · 이웃이 누르면 +' + ECON.like.get + '🪙 받아요', 2200); return; }
    if (!cst()) { hooks.openLogin('👤 로그인하면 이웃 방에 👍 를 누를 수 있어요'); return; }
    if (btn.classList.contains('on')) { toast('오늘은 벌써 눌렀어요 👍', 1600); return; }
    btn.classList.add('on', 'pop');
    const r = await net.likeRoom(likeH).catch(() => null);
    setTimeout(() => btn.classList.remove('pop'), 400);
    if (r && r.ok) { sfx.play('pop'); paintLike(r.likes, true, true); setCoins(r.coins); if (r.got) burst(btn, '+' + r.got); toast(r.got ? '👍 좋아요 +' + r.got + '🪙' : '👍 좋아요!', 1800); refresh(); }
    else { if (!(r && r.err === 'done')) btn.classList.remove('on'); toast(errMsg(r), 2000); }
  }

  /* ---------- 🪙 단지 동전 (main.js 가 걷기 화면에 놓아요) ---------- */
  // 이번 시간(한국) 동전 비트 · 시간이 바뀌면 0
  const picksNow = () => (!es ? 0 : es.pick_hr == null || es.pick_hr === kstHour() ? es.picks : 0);
  const picked = i => ((picksNow() >> i) & 1) === 1;
  async function pick(i){
    if (!cst()) { toast('👤 로그인하면 동전을 주워 코인으로 모아요', 2200); return false; }
    if (!es) await refresh();
    if (!es || picked(i)) return false;
    es.picks = picksNow() | 1 << i; es.pick_hr = kstHour(); emit();
    const r = await net.pickCoin(i).catch(() => null);
    if (r && r.ok) { sfx.play('coin'); setCoins(r.coins); toast('🪙 +' + r.got + ' · 이번 시간 ' + bits(r.picks) + '/' + ECON.pickup.n + '개', 1600); es.picks = r.picks; if (r.pick_hr != null) es.pick_hr = r.pick_hr; es.pick_cnt = (es.pick_cnt || 0) + 1; emit(); return true; }
    if (!(r && r.err === 'done')) { es.picks &= ~(1 << i); emit(); toast(errMsg(r), 2000); }
    return false;
  }

  /* ---------- 🏪 장터 ---------- */
  const M = { tab: 'buy', list: null, mine: null, sel: null, price: 0, seq: 0 };
  function marketFrame(){
    const tabs = [['buy', '🛒 사기'], ['sell', '🎒 팔기'], ['mine', '📦 내 물건']];
    let body = '<p class="cempty">불러오는 중…</p>';
    if (M.tab === 'buy' && M.list) body = buyHTML();
    if (M.tab === 'mine' && M.mine) body = mineHTML();
    if (M.tab === 'sell') body = sellHTML();
    const c = cst();
    return '<h2>🏪 장터</h2><p class="muted center">주민끼리 꾸미기 물건을 사고팔아요 · 내 코인 <b>' + (c ? fmtCoin(c.coins) : 0) + '🪙</b></p>' +
      '<div class="rtabs">' + tabs.map(([k, n]) => '<button class="dch' + (M.tab === k ? ' on' : '') + '" data-mtab="' + k + '">' + n + '</button>').join('') + '</div>' +
      '<div id="mkBody" class="mkbody">' + body + '</div>' +
      '<p class="muted small center">값은 상점 값의 ' + ECON.market.min + '~' + ECON.market.max + '% · 팔리면 수수료 ' + ECON.market.fee + '% 빼고 받아요 · ' + ECON.market.days + '일 안 팔리면 가방으로 돌아와요 · 코인은 보낼 수 없어요</p>' +
      '<button class="btn ghost" data-close>닫기</button>';
  }
  function buyHTML(){
    const L = (M.list || []).filter(x => !(hooks.isBlocked && x.pid && hooks.isBlocked(x.pid)));
    if (!L.length) return '<p class="cempty">지금 올라온 물건이 없어요 · 먼저 올려 보세요! 🎒</p>';
    const c = cst(), buys = es ? es.market.buys + '/' + es.market.max : '';
    return (buys ? '<p class="muted small center">오늘 산 물건 ' + buys + '</p>' : '') + L.map(x => {
      const lb = labelOf(x.item), s = shopInfo(x.item), cheap = s && x.price < s.price;
      const btn = x.mine ? '<span class="mkme">내 물건</span>' : c ? '<button class="btn sm primary" data-act="mkBuy" data-id="' + x.id + '"' + (c.coins < x.price ? ' disabled' : '') + '>' + fmtCoin(x.price) + '🪙 사기</button>' : '<button class="btn sm" data-act="coinLogin">로그인</button>';
      return '<div class="mkrow"><span class="mke">' + lb.emoji + '</span><div class="mkt"><b>' + esc(lb.name) + '</b><small>' + avatarSVG(x.animal, x.color, 18) + ' ' + esc(x.nick || '') + (x.v ? ' ✅' : '') + ' · ' + left(x.ends) + ' 남음' + (s ? ' · 상점 ' + fmtCoin(s.price) + (cheap ? ' <em>싸요!</em>' : '') : '') + '</small></div><div class="mkr">' + btn + '</div></div>';
    }).join('');
  }
  function mineHTML(){
    const m = M.mine; if (!m) return '';
    const L = m.list || [];
    const head = (m.returned ? '<p class="muted small center">📦 기한이 지난 물건 ' + m.returned + '개가 가방으로 돌아왔어요</p>' : '') + '<p class="muted small center">올려 둔 물건 ' + m.open + '/' + ECON.market.maxList + '</p>';
    if (!L.length) return head + '<p class="cempty">아직 올린 물건이 없어요 · 🎒 팔기에서 올려요</p>';
    return head + L.map(x => {
      const lb = labelOf(x.item);
      const st = x.sold ? '<span class="eok">팔림 +' + fmtCoin(x.net) + '🪙</span>' : x.back ? '<span class="muted">가방으로</span>' : '<button class="btn sm" data-act="mkCancel" data-id="' + x.id + '">내리기</button>';
      return '<div class="mkrow"><span class="mke">' + lb.emoji + '</span><div class="mkt"><b>' + esc(lb.name) + '</b><small>' + fmtCoin(x.price) + '🪙' + (!x.sold && !x.back ? ' · ' + left(x.ends) + ' 남음 · 팔리면 +' + fmtCoin(x.net) : '') + '</small></div><div class="mkr">' + st + '</div></div>';
    }).join('');
  }
  function sellHTML(){
    const c = cst(); if (!c) return '<p class="cempty">로그인하면 가방 물건을 팔 수 있어요</p><button class="btn primary" data-act="coinLogin">👤 로그인</button>';
    const keys = Object.keys(c.bag || {}).filter(k => (c.bag[k] || 0) > 0 && shopInfo(k));
    if (!keys.length) return '<p class="cempty">가방이 비었어요 · 🛍️ 상점이나 🛒 장터에서 사 보세요</p>';
    return '<p class="muted small center">꾸민 집에 놓인 물건은 먼저 빼야 팔 수 있어요</p>' + keys.map(k => {
      const lb = labelOf(k), s = shopInfo(k), [lo, hi] = marketRange(s.price);
      if (M.sel === k) {
        return '<div class="mkrow open"><span class="mke">' + lb.emoji + '</span><div class="mkt"><b>' + esc(lb.name) + '</b><small>값 정하기 ' + fmtCoin(lo) + '~' + fmtCoin(hi) + '🪙</small>' +
          '<div class="mkprice"><input id="mkPrice" type="range" min="' + lo + '" max="' + hi + '" step="1" value="' + M.price + '"><b id="mkPv">' + fmtCoin(M.price) + '🪙</b></div>' +
          '<small id="mkNet">팔리면 +' + fmtCoin(marketNet(M.price)) + '🪙 받아요</small>' +
          '<div class="mkbtns"><button class="btn sm primary" data-act="mkList">🏪 올리기</button><button class="btn sm ghost" data-act="mkSel" data-k="">취소</button></div></div></div>';
      }
      return '<div class="mkrow"><span class="mke">' + lb.emoji + '</span><div class="mkt"><b>' + esc(lb.name) + ' <span class="muted">×' + c.bag[k] + '</span></b><small>상점 ' + fmtCoin(s.price) + '🪙</small></div><div class="mkr2"><button class="btn sm" data-act="mkSel" data-k="' + esc(k) + '">🏪 장터에</button><button class="btn sm ghost" data-act="mkSell" data-k="' + esc(k) + '">💰 ' + fmtCoin(sellPrice(s.price)) + '에 되팔기</button></div></div>';
    }).join('');
  }
  const paintMarket = () => { if (sheetOpen() === 'sheet' && $('mkBody')) $('sheet').querySelector('.body').innerHTML = marketFrame(); };
  async function loadMarket(){
    const my = ++M.seq;
    if (M.tab === 'buy') { const r = await net.market.browse().catch(() => null); if (my !== M.seq) return; M.list = r && r.ok ? r.list : []; }
    if (M.tab === 'mine') { const r = await net.market.mine().catch(() => null); if (my !== M.seq) return; M.mine = r && r.ok ? r : { list: [], open: 0 }; if (r && r.returned) coins.refresh(); }
    paintMarket();
  }
  function openMarket(tab){
    if (tab) M.tab = tab;
    M.sel = null;
    showSheet('sheet', marketFrame());
    loadMarket(); if (cst() && !es) refresh().then(paintMarket);
  }
  async function mkDo(btn, p, okMsg){
    btn.disabled = true;
    const r = await p.catch(() => null);
    if (r && r.ok) { if (okMsg) { sfx.play('ding'); toast(okMsg(r), 2200); } await coins.refresh(); refresh(); }
    else toast(errMsg(r), 2600);
    loadMarket(); paintMarket();
    return r;
  }

  /* ---------- 🤝 주민 거래 · 🎁 관리사무소 선물 (005_trade.sql · 없는 서버면 'missing' → 숨겨요) ----------
     · 물건 ↔ 물건 · 물건 ↔ 코인만 (코인만 보내기 없음) · 값 차이 50%까지 · 글 쓰는 칸 없음 · 결정은 서버가 해요 */
  const TR = ECON.trade;
  let news = null, tmiss = false, newsAt = -1e9;
  const giftShown = new Set();
  const tradeOn = () => !tmiss && !missing && !!cst();
  const gifts = () => (news && news.gifts) || [];
  const newsDot = () => !!news && (news.trades_in > 0 || news.trades_new > 0 || gifts().length > 0);
  const dot = () => claimable() || newsDot();
  function paintDot(){
    const chip = $('coinChip'), c = cst();
    if (chip && c) chip.classList.toggle('dot', !!(c.attend && !c.attend.done) || dot());
    const tb = $('trBadge'); if (tb) { const n = news ? news.trades_in + news.trades_new : 0; tb.hidden = !n; tb.textContent = n; }
  }
  async function pullNews(force){
    if (!tradeOn()) { news = null; return null; }
    if (!force && performance.now() - newsAt < 12e3) return news;
    newsAt = performance.now();
    const r = await net.econNews().catch(() => null);
    if (r && r.err === 'missing') { tmiss = true; news = null; emit(); return null; }
    if (!(r && r.ok)) return news;
    const was = news; news = r;
    if (was && r.trades_in > was.trades_in) { sfx.play('pop'); toast('🤝 새 거래 제안이 왔어요 · 🪙 → 🤝 거래', 2400); }
    else if (r.trades_new > 0 && (!was || r.trades_new > was.trades_new)) toast('🤝 보낸 거래 제안에 답이 왔어요 · 🪙 → 🤝 거래', 2600);
    paintDot(); maybeGift();
    return r;
  }
  setInterval(() => { if (!document.hidden && tradeOn()) pullNews(true); }, 60e3);   // 1분에 한 번 (받은 제안 · 선물)

  // 🎁 선물: 아무 창도 안 열려 있을 때 한 번 저절로 열어요 (게임·꾸미기 중엔 기다려요)
  function maybeGift(){
    const L = gifts().filter(g => !giftShown.has(g.id));
    if (!L.length || sheetOpen() || (hooks.busy && hooks.busy())) return;
    gifts().forEach(g => giftShown.add(g.id));
    openGift();
  }
  function giftHTML(){
    const L = gifts(), sum = L.reduce((a, g) => a + g.amount, 0);
    if (!L.length) return '<h2>🎁 선물함</h2><p class="cempty">지금은 받을 선물이 없어요</p><button class="btn ghost" data-close>닫기</button>';
    return '<div class="gbox"><div class="gbig">🎁</div><h2>관리사무소에서 선물이 왔어요</h2>' +
      L.slice(0, 6).map(g => row('🪙', '+' + fmtCoin(g.amount) + ' 코인', esc(g.reason || '관리사무소 선물'), '<small class="muted">' + ago(g.at) + '</small>')).join('') +
      (L.length > 6 ? '<p class="muted small center">… 그리고 ' + (L.length - 6) + '개 더</p>' : '') +
      '<button class="btn primary big2" data-act="gClaim">🎁 모두 받기 <b>+' + fmtCoin(sum) + '🪙</b></button></div>' +
      '<p class="muted small center">코인은 게임 안에서만 써요 · 진짜 돈이 아니에요</p><button class="btn ghost" data-close>나중에 받기</button>';
  }
  const openGift = () => showSheet('sheet', giftHTML());
  async function claimGift(btn){
    btn.disabled = true; btn.textContent = '받는 중…';
    const r = await net.giftClaim(null).catch(() => null);
    if (r && r.ok) {
      setCoins(r.coins); sfx.play('jackpot'); burst(btn, '+' + fmtCoin(r.got)); if (hooks.confetti) hooks.confetti(40);
      if (news) news.gifts = [];
      $('sheet').querySelector('.body').innerHTML = '<div class="gbox"><div class="gbig pop">🪙</div><h2>+' + fmtCoin(r.got) + ' 코인 받았어요!</h2><p class="muted center">지금 ' + fmtCoin(r.coins) + '🪙</p></div><button class="btn primary" data-close>좋아요</button>';
      coins.refresh(); paintDot();
    } else { toast(r && r.err === 'gone' ? '이미 받은 선물이에요' : errMsg(r), 2200); if (news) news.gifts = []; await pullNews(true); openGift(); }
  }

  // 받은 제안 · 보낸 제안 · 새 제안 (사람 고르기) · 제안 만들기
  const T = { tab: 'in', box: null, seq: 0, rk: null, who: null, bag: null, give: null, want: null };
  const priceOf = k => (shopInfo(k) || { price: 0 }).price;
  const sideHTML = s => {
    const it = Object.entries((s && s.items) || {}).filter(([, n]) => n > 0).map(([k, n]) => { const lb = labelOf(k); return '<span class="tch" title="' + esc(lb.name) + '">' + lb.emoji + ' ' + esc(lb.name.replace(/^.* · /, '')) + (n > 1 ? ' ×' + n : '') + '</span>'; });
    if (s && s.coins > 0) it.push('<span class="tch c">🪙 ' + fmtCoin(s.coins) + '</span>');
    return it.join('') || '<span class="tch none">없음</span>';
  };
  const whoHTML = (x, sub) => '<div class="trh">' + avatarSVG(x.animal, x.color, 30) + '<b>' + esc(x.nick || '') + (x.v ? ' ✅' : '') + '</b><small>' + sub + '</small></div>';
  const ST = { done: '<span class="eok">✅ 거래 완료!</span>', no: '<span class="tst">🙅 거절했어요</span>', cancel: '<span class="tst">↩️ 내가 취소했어요</span>' };
  const WHY = { time: '⌛ 시간이 지나 끝났어요', short: '물건이 모자라 끝났어요', cap: '🎒 가방이 넘쳐 끝났어요', who: '지금은 거래할 수 없는 사람이에요' };
  function inHTML(){
    const L = (T.box.in || []).filter(x => !(hooks.isBlocked && hooks.isBlocked(x.pid)));
    if (!L.length) return '<p class="cempty">받은 제안이 없어요 · ➕ 새 제안으로 먼저 보내 봐요</p>';
    return L.map(x => '<div class="trc">' + whoHTML(x, ago(x.at) + ' · ' + left(x.ends) + ' 남음') +
      '<div class="trx"><div class="trs"><small>내가 받아요</small>' + sideHTML(x.give) + '</div><span class="tra">⇄</span><div class="trs"><small>내가 줘요</small>' + sideHTML(x.want) + '</div></div>' +
      '<p class="tval">상점 값으로 받는 것 ' + fmtCoin(tradeValue(x.give, priceOf)) + ' · 주는 것 ' + fmtCoin(tradeValue(x.want, priceOf)) + '</p>' +
      '<div class="trb"><button class="btn sm primary" data-act="tAccept" data-id="' + x.id + '">🤝 바꾸기</button><button class="btn sm ghost" data-act="tReject" data-id="' + x.id + '">거절</button></div></div>').join('');
  }
  function outHTML(){
    const L = T.box.out || [];
    if (!L.length) return '<p class="cempty">보낸 제안이 없어요</p>';
    return L.map(x => {
      const st = x.status === 'open' ? '<span class="tst">⏳ 기다리는 중 · ' + left(x.ends) + ' 남음</span><button class="btn sm ghost" data-act="tCancel" data-id="' + x.id + '">취소</button>'
        : ST[x.status] || '<span class="tst">' + (WHY[x.why] || '끝났어요') + '</span>';
      return '<div class="trc' + (x.new ? ' new' : '') + '">' + whoHTML(x, x.new ? '<em>새 소식</em>' : '') +
        '<div class="trx"><div class="trs"><small>내가 줘요</small>' + sideHTML(x.give) + '</div><span class="tra">⇄</span><div class="trs"><small>내가 받아요</small>' + sideHTML(x.want) + '</div></div>' +
        '<div class="trb">' + st + '</div></div>';
    }).join('');
  }
  function peopleList(){
    const seen = new Set(), out = [], add = (x, src) => { if (!x || !x.pid || x.me || seen.has(x.pid) || (hooks.isBlocked && hooks.isBlocked(x.pid))) return; seen.add(x.pid); out.push({ ...x, src }); };
    (hooks.people ? hooks.people() : []).forEach(p => add({ pid: p.id, nick: p.n, animal: p.a, color: p.c, v: !!p.h }, '🟢 지금 접속 중'));
    if (T.box) [...(T.box.in || []), ...(T.box.out || [])].forEach(x => add(x, '🤝 거래한 적 있어요'));
    (T.rk || []).forEach(x => add(x, '🏆 랭킹 이웃'));
    return out.slice(0, 24);
  }
  function newHTML(){
    const L = peopleList();
    const head = '<p class="muted small center">누구와 바꿀까요? · 단지에서 캐릭터를 눌러도 돼요</p>';
    if (!L.length) return head + '<p class="cempty">' + (T.rk ? '아직 고를 이웃이 없어요 · 조금 뒤에 다시 와 봐요' : '불러오는 중…') + '</p>';
    return head + '<div class="trpl">' + L.map(x => '<button class="trp" data-tpid="' + esc(x.pid) + '">' + avatarSVG(x.animal, x.color, 34) + '<span><b>' + esc(x.nick || '') + (x.v ? ' ✅' : '') + '</b><small>' + x.src + '</small></span><i>🤝</i></button>').join('') + '</div>';
  }
  function tradeFrame(){
    const b = T.box, nin = b ? (b.in || []).length : news ? news.trades_in : 0, nnew = b ? (b.out || []).filter(x => x.new).length : news ? news.trades_new : 0;
    const tabs = [['in', '📥 받은 제안', nin], ['out', '📤 보낸 제안', nnew], ['new', '➕ 새 제안', 0]];
    let body = '<p class="cempty">불러오는 중…</p>';
    if (T.tab === 'new') body = newHTML();
    else if (b) body = T.tab === 'in' ? inHTML() : outHTML();
    return '<h2 class="etrade">🤝 주민 거래</h2><p class="muted center">이웃과 꾸미기 물건을 바꿔요' + (b ? ' · 오늘 거래 ' + b.done + '/' + b.max : '') + '</p>' +
      '<div class="rtabs">' + tabs.map(([k, n, c]) => '<button class="dch' + (T.tab === k ? ' on' : '') + '" data-ttab="' + k + '">' + n + (c ? ' <i class="tbadge">' + c + '</i>' : '') + '</button>').join('') + '</div>' +
      '<div id="trBody">' + body + '</div>' +
      '<p class="muted small center">물건 ↔ 물건 · 물건 ↔ 코인만 돼요 (코인만 보내기는 없어요) · 값 차이는 ' + TR.fair + '%까지 · ' + TR.hours + '시간 안에 답이 없으면 끝나요 · 글은 쓸 수 없어요</p>' +
      '<button class="btn ghost" data-close>닫기</button>';
  }
  const paintTrade = () => { if (sheetOpen() === 'sheet' && $('sheet').querySelector('.etrade')) $('sheet').querySelector('.body').innerHTML = tradeFrame(); };
  async function loadTrade(){
    const my = ++T.seq;
    const r = await net.trade.box().catch(() => null);
    if (my !== T.seq) return;
    if (r && r.ok) { T.box = r; if (news) { news.trades_in = (r.in || []).length; news.trades_new = 0; } paintDot(); }
    else if (r && r.err === 'missing') { tmiss = true; }
    else if (!T.box) T.box = { in: [], out: [], done: 0, max: TR.perDay, open: 0 };
    paintTrade();
    if (T.tab === 'new' && !T.rk) loadRk();
  }
  async function loadRk(){
    const all = await Promise.all(['parcel', 'recycle', 'cats'].map(g => net.ranks(g, false).catch(() => null)));
    T.rk = all.flatMap(r => (r && r.ok ? r.list : [])); paintTrade();
  }
  function openTrades(tab){
    if (!cst()) { hooks.openLogin('👤 로그인하면 이웃과 물건을 바꿀 수 있어요'); return; }
    if (tab) T.tab = tab;
    showSheet('sheet', tradeFrame());
    loadTrade();
  }

  // 제안 만들기 (가방에서 고르기만 · 글자 입력 없음)
  const emptySide = () => ({ items: {}, coins: 0 });
  async function openCompose(who){
    if (!cst()) { hooks.openLogin('👤 로그인하면 이웃과 물건을 바꿀 수 있어요'); return; }
    if (tmiss) { toast('🤝 거래는 아직 준비 중이에요', 2000); return; }
    T.who = who; T.bag = null; T.give = emptySide(); T.want = emptySide(); T.more = false;
    showSheet('sheet', composeHTML());
    const r = await net.trade.bag(who.pid).catch(() => null);
    if (T.who !== who) return;
    if (r && r.ok) { T.bag = r; T.who = { ...who, ...r.who }; paintCompose(); }
    else { closeSheetSoft(); toast(tErr(r), 2400); }
  }
  const closeSheetSoft = () => { const b = $('sheet'); if (sheetOpen() === 'sheet' && b.querySelector('.tcomp')) openTrades('new'); };
  function pickGrid(s, bag, side){
    let keys = Object.keys(bag || {}).filter(k => bag[k] > 0 && shopInfo(k)).sort((a, b) => priceOf(b) - priceOf(a));
    const all = keys.length, cut = s === 'g' && !T.more && all > 8;
    if (cut) keys = keys.filter((k, i) => i < 8 || side.items[k]);
    if (!keys.length) return '<p class="muted small">' + (s === 'g' ? '🎒 줄 수 있는 물건이 없어요 (꾸민 집에 놓인 건 빼야 해요)' : '이 이웃 가방엔 바꿀 물건이 없어요 · 코인을 주고 물건을 받는 것만 돼요') + '</p>';
    return '<div class="trgrid">' + keys.map(k => {
      const n = side.items[k] || 0, lb = labelOf(k);
      return '<button class="trit' + (n ? ' on' : '') + (priceOf(k) >= 200 ? ' ep' : priceOf(k) >= 100 ? ' ra' : '') + '" data-ti="' + s + '" data-k="' + esc(k) + '"><span>' + lb.emoji + '</span><small>' + esc(lb.name.replace(/^.* · /, '')) + '</small><em>' + (n ? n + '/' + bag[k] : '🪙' + fmtCoin(priceOf(k))) + '</em></button>';
    }).join('') + '</div>' + (cut ? '<button class="btn sm ghost trmore" data-act="tMore">🎒 내 가방 더 보기 (' + all + '개)</button>' : '');
  }
  const coinStep = (s, v) => '<div class="trcoin"><span>🪙 코인</span><button class="dch" data-tc="' + s + '" data-d="-50">−50</button><button class="dch" data-tc="' + s + '" data-d="-10">−10</button><b>' + fmtCoin(v) + '</b><button class="dch" data-tc="' + s + '" data-d="10">+10</button><button class="dch" data-tc="' + s + '" data-d="50">+50</button></div>';
  const CHK = { fair: '⚖️ 값 차이가 너무 커요 · 비슷하게 맞춰 주세요', noitem: '📦 물건이 하나는 들어가야 해요 (코인끼리는 못 바꿔요)', empty: '양쪽 다 무언가를 넣어 주세요', items: '한쪽 물건은 ' + TR.maxItems + '개까지예요', coins: '코인은 한쪽에 ' + fmtCoin(TR.maxCoins) + '까지예요' };
  function verdict(){
    const e = tradeCheck(T.give, T.want, priceOf);
    if (e) return { ok: false, msg: CHK[e] || '다시 골라 주세요' };
    if (T.give.coins > (T.bag ? T.bag.coins : 0)) return { ok: false, msg: '🪙 내 코인이 모자라요' };
    return { ok: true, msg: '👍 공정한 거래예요 · 보내도 돼요' };
  }
  function meterHTML(){
    const vg = tradeValue(T.give, priceOf), vw = tradeValue(T.want, priceOf), sum = Math.max(1, vg + vw), V = verdict();
    return '<div class="trmeter' + (V.ok ? ' ok' : '') + '"><div class="trm"><i class="g" style="width:' + Math.round(100 * vg / sum) + '%"></i><i class="w"></i><b></b></div>' +
      '<div class="trml"><span>내가 줄 것 <b>' + fmtCoin(vg) + '</b></span><span>받을 것 <b>' + fmtCoin(vw) + '</b></span></div><p>' + V.msg + '</p></div>';
  }
  function composeHTML(){
    const w = T.who || {};
    let h = '<div class="tcomp"><div class="trwho">' + avatarSVG(w.animal, w.color, 46) + '<div><b>' + esc(w.nick || '') + (w.v ? ' ✅' : '') + '</b><small>님에게 거래 제안</small></div></div>';
    if (!T.bag) return h + '<p class="cempty">가방을 열어 보는 중…</p></div><button class="btn ghost" data-close>닫기</button>';
    const V = verdict();
    h += '<div class="esec">🙏 ' + esc(w.nick || '') + '님에게 받고 싶은 것</div>' + pickGrid('w', T.bag.theirs, T.want) + coinStep('w', T.want.coins) +
      '<div class="esec">🎁 내가 줄 것 <small>(내 코인 ' + fmtCoin(T.bag.coins) + ')</small></div>' + pickGrid('g', T.bag.mine, T.give) + coinStep('g', T.give.coins) +
      '<p class="muted small center">눌러서 고르고 또 누르면 개수가 늘어요 · 상대가 ' + TR.hours + '시간 안에 🤝 바꾸기를 누르면 그때 바뀌어요</p>' +
      '<div class="trfoot"><div id="trMeter">' + meterHTML() + '</div>' +
      '<button class="btn primary big2" data-act="tSend"' + (V.ok ? '' : ' disabled') + '>📨 제안 보내기</button></div></div>' +
      '<button class="btn ghost" data-act="trades" data-tab="new">← 다른 이웃 고르기</button>';
    return h;
  }
  const paintCompose = () => { const b = $('sheet'); if (sheetOpen() === 'sheet' && b.querySelector('.tcomp')) { const y = b.scrollTop; b.querySelector('.body').innerHTML = composeHTML(); b.scrollTop = y; } };
  function tapItem(s, k){
    const side = s === 'g' ? T.give : T.want, bag = s === 'g' ? T.bag.mine : T.bag.theirs, n = side.items[k] || 0;
    if (n >= (bag[k] || 0)) delete side.items[k];
    else if (tradeItems(side) >= TR.maxItems) { toast('한쪽 물건은 ' + TR.maxItems + '개까지예요', 1600); return; }
    else side.items[k] = n + 1;
    sfx.play('pop'); paintCompose();
  }
  function stepCoin(s, d){
    const side = s === 'g' ? T.give : T.want, cap = s === 'g' ? Math.min(TR.maxCoins, T.bag.coins) : TR.maxCoins;
    side.coins = Math.max(0, Math.min(cap, side.coins + d));
    paintCompose();
  }
  async function sendOffer(btn){
    if (!verdict().ok) return;
    btn.disabled = true; btn.textContent = '보내는 중…';
    const r = await net.trade.offer(T.who.pid, T.give, T.want).catch(() => null);
    if (r && r.ok) { sfx.play('ding'); toast('📨 ' + (T.who.nick || '') + '님에게 제안을 보냈어요 · 답이 오면 알려 줄게요', 2600); openTrades('out'); }
    else { toast(tErr(r), 2600); btn.disabled = false; btn.textContent = '📨 제안 보내기'; }
  }
  async function tDo(btn, p, okMsg){
    btn.disabled = true;
    const r = await p.catch(() => null);
    if (r && r.ok) { if (okMsg) { sfx.play('ding'); toast(okMsg, 2400); } if (typeof r.coins === 'number') setCoins(r.coins); coins.refresh(); }
    else toast(tErr(r), 2600);
    await loadTrade(); pullNews(true);
    return r;
  }
  function tErr(r){
    const e = r && r.err;
    return { ...CHK, who: '지금은 거래할 수 없는 사람이에요', self: '나와는 거래할 수 없어요', short: '🎒 가방에 그 물건이 모자라요 (꾸민 집에 놓인 건 먼저 빼 주세요)', coins: '🪙 코인이 모자라요',
      full: '📤 기다리는 제안이 ' + TR.open + '개예요 · 답을 기다리거나 취소해 주세요', pair: '이 이웃에게 보낸 제안이 아직 기다리는 중이에요', many: '오늘 제안을 너무 많이 보냈어요 · 내일 또!',
      their: '상대가 그 물건을 이제 안 가지고 있어요', cap: '🎒 받으면 가방이 꽉 넘쳐요', max: '오늘 거래를 ' + TR.perDay + '번 다 했어요 · 내일 또!', gone: '이제 없는 제안이에요', done: '이미 끝난 제안이에요' }[e] || errMsg(r);
  }

  /* ---------- 작은 연출: 코인이 튀어 올라요 ---------- */
  function burst(el, text){
    try {
      const r = (el || $('coinChip')).getBoundingClientRect(), b = document.createElement('div');
      b.className = 'cburst'; b.textContent = text + '🪙';
      b.style.left = (r.left + r.width / 2) + 'px'; b.style.top = (r.top + r.height / 2) + 'px';
      document.body.appendChild(b); setTimeout(() => b.remove(), 1100);
      const chip = $('coinChip'); if (chip) { chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump'); }
    } catch (e) { /* */ }
  }

  /* ---------- 🎰 행운 오락실 ---------- */
  const AR = { g: 'coin', bet: 0, pick: 'h', busy: false, last: null, admin: null, fallback: null };
  const GN = ECON.games;
  const aset = () => (es && es.arcade) || AR.fallback || { on: ECON.arcade.on, min: ECON.arcade.minBet, max: ECON.arcade.maxBet, day: ECON.arcade.dayBet, plays: ECON.arcade.dayPlays, used: 0, plays_used: 0 };
  function betChips(a){
    const v = [a.min, 10, 20, a.max].filter((x, i, l) => x >= a.min && x <= a.max && l.indexOf(x) === i).sort((x, y) => x - y);
    if (!v.includes(AR.bet)) AR.bet = v[0];
    return v.map(x => '<button class="dch' + (AR.bet === x ? ' on' : '') + '" data-bet="' + x + '">' + x + '🪙</button>').join('');
  }
  function stageHTML(){
    const L = AR.last;
    if (AR.g === 'coin') {
      const side = L && L.game === 'coin' ? L.result.side : AR.pick;
      return '<div class="acoin' + (AR.busy ? ' aroll' : '') + '"><span>' + (side === 'h' ? '🌞' : '🌙') + '</span></div><div class="apick">' +
        '<button class="dch' + (AR.pick === 'h' ? ' on' : '') + '" data-pick="h">🌞 앞</button><button class="dch' + (AR.pick === 't' ? ' on' : '') + '" data-pick="t">🌙 뒤</button></div>';
    }
    if (AR.g === 'slot') {
      const r = L && L.game === 'slot' ? L.result.reels : ['👑', '🏠', '🌙'];
      return '<div class="aslot' + (AR.busy ? ' aroll' : '') + '">' + r.map((x, i) => '<span class="areel" data-i="' + i + '">' + x + '</span>').join('') + '</div>' +
        '<p class="muted small center">👑👑👑 25배 · 같은 그림 셋 6배 · 둘 1.5배</p>';
    }
    const sl = GN.wheel.slots, k = L && L.game === 'wheel' ? L.result.slot : 0, n = sl.length;
    const seg = sl.map((p, i) => '<span class="wseg" style="transform:rotate(' + (i * 360 / n) + 'deg)"><b>' + (p ? '×' + p / 100 : '꽝') + '</b></span>').join('');
    return '<div class="awheel"><div id="arWheel" class="wdisc" style="transform:rotate(' + (-k * 360 / n) + 'deg)">' + seg + '</div><i class="wptr">▼</i></div>';
  }
  function arcadeHTML(){
    const a = aset(), c = cst();
    const tabs = Object.entries(GN).map(([id, g]) => '<button class="dch' + (AR.g === id ? ' on' : '') + '" data-ag="' + id + '">' + g.emoji + ' ' + g.name + '</button>').join('');
    let main;
    if (!a.on) main = '<p class="cempty">🎰 오락실이 지금 쉬는 중이에요</p>';
    else if (!c) main = '<p class="cempty">계정으로 로그인하면 코인으로 놀 수 있어요</p><button class="btn primary" data-act="coinLogin">👤 로그인</button>';
    else {
      const L = AR.last, res = !L ? '<div class="ares dim">걸 코인을 고르고 시작!</div>' : L.win > L.bet ? '<div class="ares win">🎉 +' + fmtCoin(L.win - L.bet) + '🪙 (' + (L.win / L.bet).toFixed(1).replace('.0', '') + '배)</div>' : L.win > 0 ? '<div class="ares">반만 돌려받았어요 · -' + fmtCoin(L.bet - L.win) + '🪙</div>' : '<div class="ares">아쉬워요 · -' + fmtCoin(L.bet) + '🪙</div>';
      main = '<div class="astage">' + stageHTML() + '</div>' + (AR.busy ? '<div class="ares dim">두근두근…</div>' : res) +
        '<div class="abets">' + betChips(a) + '</div>' +
        '<button class="btn primary big2" data-act="arPlay"' + (AR.busy ? ' disabled' : '') + '>' + GN[AR.g].emoji + ' ' + AR.bet + '🪙 걸고 시작</button>' +
        '<p class="muted small center">오늘 건 코인 <b>' + fmtCoin(a.used || 0) + (a.day > 0 ? '/' + fmtCoin(a.day) : '') + '</b> · ' + (a.plays_used || 0) + (a.plays > 0 ? '/' + a.plays : '') + '판 · 한 판 ' + a.min + '~' + a.max + '🪙' + (a.day > 0 || a.plays > 0 ? '' : ' · ♾️ 하루 한도 없음') + '</p>';
    }
    return '<h2>🎰 행운 오락실</h2><p class="muted center">내 코인 <b>' + (c ? fmtCoin(c.coins) : 0) + '🪙</b></p>' +
      '<div class="rtabs">' + tabs + '</div>' + main +
      '<div class="arnote">⚠️ 코인은 진짜 돈이 아니에요 · 평균하면 건 코인보다 조금씩 잃게 돼 있어요 (많이 할수록 줄어요) · 진짜 돈으로 하는 도박은 하면 안 돼요</div>' +
      (hooks.isAdmin() ? adminHTML() : '') +
      '<button class="btn ghost" data-close>닫기</button>';
  }
  function adminHTML(){
    const a = aset(), t = AR.admin && AR.admin.today;
    const f = (k, n, v) => '<label class="aadm"><span>' + n + '</span><input type="number" inputmode="numeric" data-adm="' + k + '" value="' + v + '"></label>';
    return '<div class="aadmin"><b>🛠️ 오락실 관리 (관리자)</b>' +
      '<label class="aadm"><span>열기</span><input type="checkbox" data-adm="on"' + (a.on ? ' checked' : '') + '></label>' +
      f('min', '한 판 최소', a.min) + f('max', '한 판 최대', a.max) + f('day', '하루 걸기 한도 (0 = 없음)', a.day) + f('plays', '하루 판 수 (0 = 없음)', a.plays) +
      '<button class="btn sm primary" data-act="arAdmin">저장</button>' +
      (t ? '<p class="muted small">오늘: ' + t.people + '명 · ' + t.plays + '판 · 건 코인 ' + fmtCoin(t.bet) + ' · 돌려준 코인 ' + fmtCoin(t.win) + '</p>' : '') + '</div>';
  }
  const paintArcade = () => { if (sheetOpen() === 'sheet' && $('sheet').querySelector('.arnote')) $('sheet').querySelector('.body').innerHTML = arcadeHTML(); };
  async function openArcade(){
    AR.last = null;
    showSheet('sheet', arcadeHTML());
    if (cst()) await refresh();
    else { const s = await net.arcadeSet().catch(() => null); if (s && !s.err) AR.fallback = s; }
    paintArcade();
  }
  async function play(){
    if (AR.busy) return;
    AR.busy = true; AR.last = null; paintArcade();
    const t0 = performance.now(), r = await net.arcade(AR.g, AR.bet, AR.g === 'coin' ? AR.pick : null).catch(() => null);
    const need = AR.g === 'wheel' ? 2200 : AR.g === 'slot' ? 1500 : 1100;
    // 돌아가는 동안 (슬롯은 그림이 바뀌고 · 룰렛은 멈출 칸까지)
    if (r && r.ok && AR.g === 'wheel') {
      const d = $('arWheel'), n = GN.wheel.slots.length;
      if (d) { d.style.transition = 'transform ' + (need / 1000) + 's cubic-bezier(.15,.7,.2,1)'; d.style.transform = 'rotate(' + (-(r.result.slot * 360 / n) - 360 * 4) + 'deg)'; }
    }
    // 슬롯: 왼쪽부터 하나씩 멈춰요 (멈출 그림은 서버가 이미 정했어요)
    const stopAt = [650, 980, 1310], stopped = [false, false, false];
    const spin = AR.g === 'slot' ? setInterval(() => {
      const el = performance.now() - t0;
      document.querySelectorAll('.aslot .areel').forEach((e, i) => {
        if (stopped[i]) return;
        if (r && r.ok && el >= stopAt[i]) { stopped[i] = true; e.textContent = r.result.reels[i]; e.classList.add('stop'); sfx.play('reel'); return; }
        e.textContent = GN.slot.icons[Math.floor(Math.random() * GN.slot.icons.length)];
      });
    }, 70) : 0;
    const ticks = AR.g === 'wheel' && r && r.ok ? setInterval(() => sfx.play('reel'), 160) : 0;   // 룰렛 딸깍딸깍
    setTimeout(() => clearInterval(ticks), need - 500);
    await new Promise(res => setTimeout(res, Math.max(0, need - (performance.now() - t0))));
    clearInterval(spin);
    AR.busy = false;
    clearInterval(ticks);
    if (r && r.ok) {
      AR.last = r; setCoins(r.coins);
      if (es) Object.assign(es.arcade, { used: r.used, plays_used: r.plays });
      const big = r.win >= r.bet * 5;
      sfx.play(big ? 'jackpot' : r.win > r.bet ? 'coin' : r.win > 0 ? 'ding' : 'fail');
      if (big && hooks.confetti) hooks.confetti(60);
    } else { toast(errMsg(r), 2600); if (r && (r.err === 'off' || r.err === 'bet')) await refresh(); }
    paintArcade();
    if (r && r.ok && r.win > r.bet) { const el = document.querySelector('.ares.win'); if (el) burst(el, '+' + fmtCoin(r.win - r.bet)); }
  }
  async function saveAdmin(btn){
    const box = $('sheet'), v = k => { const el = box.querySelector('[data-adm="' + k + '"]'); return el ? (el.type === 'checkbox' ? el.checked : Math.round(+el.value)) : null; };
    btn.disabled = true;
    const r = await net.adminArcade({ on: v('on'), min: v('min'), max: v('max'), day: v('day'), plays: v('plays') }).catch(() => null);
    if (r && r.ok) { AR.admin = r; toast('🛠️ 오락실 설정을 바꿨어요', 1800); if (es) Object.assign(es.arcade, r.set); }
    else toast(errMsg(r), 2200);
    paintArcade();
  }

  /* ---------- 누르기 (main.js click 에서 coins 다음) ---------- */
  function input(e){
    const t = e.target;
    if (t && t.id === 'mkPrice') { M.price = +t.value; const pv = $('mkPv'), nt = $('mkNet'); if (pv) pv.textContent = fmtCoin(M.price) + '🪙'; if (nt) nt.textContent = '팔리면 +' + fmtCoin(marketNet(M.price)) + '🪙 받아요'; return true; }
    return false;
  }
  function click(e){
    const tt = e.target.closest('[data-ttab],[data-tpid],[data-ti],[data-tc]');
    if (tt) {
      if (tt.dataset.ttab) { T.tab = tt.dataset.ttab; paintTrade(); if (T.tab === 'new' && !T.rk) loadRk(); else loadTrade(); return true; }
      if (tt.dataset.tpid) { const x = peopleList().find(q => q.pid === tt.dataset.tpid); if (x) openCompose(x); return true; }
      if (!T.bag) return true;
      if (tt.dataset.ti) tapItem(tt.dataset.ti, tt.dataset.k);
      else stepCoin(tt.dataset.tc, +tt.dataset.d);
      return true;
    }
    const c = e.target.closest('[data-mtab],[data-ag],[data-bet],[data-pick]');
    if (c) {
      if (c.dataset.mtab) { M.tab = c.dataset.mtab; M.sel = null; paintMarket(); loadMarket(); return true; }
      if (AR.busy) return true;
      if (c.dataset.ag) { AR.g = c.dataset.ag; AR.last = null; }
      if (c.dataset.bet) AR.bet = +c.dataset.bet;
      if (c.dataset.pick) AR.pick = c.dataset.pick;
      paintArcade(); return true;
    }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return false;
    switch (b.dataset.act) {
      case 'econEarn': openEarn(); return true;
      case 'market': openMarket(b.dataset.tab); return true;
      case 'arcade': openArcade(); return true;
      case 'like': like(b); return true;
      case 'eAttend': act(b, net.attend(), r => '📅 출석 +' + r.got + '🪙 · 연속 ' + r.streak + '일').then(() => coins.refresh()).then(reEarn); return true;
      case 'eRent': act(b, net.rent(), r => '🏠 월세 +' + r.got + '🪙').then(reEarn); return true;
      case 'eQuest': act(b, net.questClaim(b.dataset.q), r => '📋 일거리 완료 +' + r.got + '🪙').then(reEarn); return true;
      case 'eStreet': hooks.openStreet(); return true;
      case 'eVisit': hooks.visitSomeone(); return true;
      case 'mkSel': {
        const k = b.dataset.k || null, s = k && shopInfo(k);
        M.sel = k; M.price = s ? Math.min(marketRange(s.price)[1], Math.max(marketRange(s.price)[0], s.price)) : 0;
        paintMarket(); return true;
      }
      case 'mkList': if (M.sel) mkDo(b, net.market.list(M.sel, M.price), () => '🏪 장터에 올렸어요 · 팔리면 코인이 들어와요').then(r => { if (r && r.ok) { M.sel = null; M.tab = 'mine'; loadMarket(); } }); return true;
      case 'mkSell': {
        const k = b.dataset.k;
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '정말 팔까요? 한 번 더'; return true; }
        mkDo(b, net.sell(k), r => '💰 ' + labelOf(k).name + ' 되팔기 +' + r.got + '🪙'); return true;
      }
      case 'mkBuy': mkDo(b, net.market.buy(+b.dataset.id || b.dataset.id), r => '🛒 ' + labelOf(r.item).name + ' 샀어요 · 🎒 가방에 넣었어요'); return true;
      case 'mkCancel': mkDo(b, net.market.cancel(+b.dataset.id || b.dataset.id), () => '📦 가방으로 돌려놓았어요'); return true;
      case 'trades': openTrades(b.dataset.tab); return true;
      case 'tSend': sendOffer(b); return true;
      case 'tMore': T.more = true; paintCompose(); return true;
      case 'tAccept': {
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '정말 바꿀까요? 한 번 더'; b.classList.add('armed'); setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = '🤝 바꾸기'; b.classList.remove('armed'); } }, 3000); return true; }
        tDo(b, net.trade.accept(+b.dataset.id || b.dataset.id), '🤝 거래 완료! 🎒 가방을 확인해 봐요').then(r => { if (r && r.ok) { sfx.play('clear'); if (hooks.confetti) hooks.confetti(30); } }); return true;
      }
      case 'tReject': tDo(b, net.trade.reject(+b.dataset.id || b.dataset.id), null).then(r => { if (r && r.ok) toast('🙅 거절했어요', 1400); }); return true;
      case 'tCancel': tDo(b, net.trade.cancel(+b.dataset.id || b.dataset.id), null).then(r => { if (r && r.ok) toast('↩️ 제안을 거뒀어요', 1400); }); return true;
      case 'gOpen': openGift(); return true;
      case 'gClaim': claimGift(b); return true;
      case 'arPlay': play(); return true;
      case 'arAdmin': saveAdmin(b); return true;
    }
    return false;
  }

  // 오늘의 일거리 미리 보기 (로그인 전에도 · 날짜로 정해져요)
  const todayQuests = day => questsOf(day);
  return {
    refresh, click, input, walletLine, openEarn, openMarket, openArcade, openTrades, openCompose, openGift, enterRoom, leaveRoom, pick, picked, picksNow, todayQuests, dot, burst,
    news: () => news, tradeReady: () => tradeOn() && !!news, maybeGift,
    state: () => es, missing: () => missing, ready: can,
    onChange(f){ subs.add(f); return () => subs.delete(f); }
  };
}
