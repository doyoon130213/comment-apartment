/* 🎨 내 집 꾸미기 v2 — 집 5단계 (js/game/house.js · js/room-items.js · 코인 js/game/coins.js)
   · ✅ 인증한 계정이 자기 집만 (🧪 모델하우스 = 인증 전에 이 휴대폰에서만 미리 꾸미기 · 서버에 안 올라가요)
   · 위: [‹ 그만] 🎨 내 집 꾸미기 · 🪙 코인 [💾 저장]
   · 공간: 🏠 전체 · 🛋️ 거실 · 🪜 다락 · 🚪 침실 · 🌿 베란다 (누르면 카메라가 그곳으로 · 새 아이템도 그곳에)
   · 탭: 🧸 가구(세트마다 · 가격 · 🎒 가방) · 🧱 벽·바닥 · 🪟 창·빛 · 🏠 집(넓히기)
   · 아이템: 누르면 고르기 · 끌어서 옮기기 · 다른 곳(다른 방도)을 누르면 그리로 · ↻ 돌리기 · 🎨 색 · 🗑️ 빼기 · 놓을 때 뽁 ✨
   · 💾 저장 → net.saveHouse (서버가 다시 검사: 모양 · 집 단계 · 가방) · ↶ 되돌리기 · ↺ 처음으로
   · 글자 입력 없음 (고르기만) · 색은 팔레트 안에서만 · 저작권 캐릭터 없음 */
import * as THREE from 'three';
import { C } from '../world/palette.js';
import { ITEMS, OLD_PROPS, OLD_GROUPS, itemInfo, HOUSE, MAX_LV, houseOf, SPACES, spaceBox, BASE_MAX, PAPERS2, FLOORS2, RUGS2, VIEWS, surfKey, shopInfo, ITEM_COLORS, tidyRoom2, sameRoom2, checkRoom2, upRoom2, missing, decoCount, COLOR_NAMES, COLORS, WINS } from '../room-items.js';
import { fmtCoin } from '../coin-rules.js';
import { footOf, floorAt } from './house.js';
import { $, esc, toast, showSheet, closeSheet, store } from './ui.js';
import { sfx } from './sfx.js';
import { descOf } from './persona.js';

const clone = o => JSON.parse(JSON.stringify(o));
const r2 = v => Math.round(v * 100) / 100;
const CATS = [['mine', '🎒', '내 가방'], ['base', '🛋️', '기본 가구'], ['xmas', '🎄', '겨울'], ['lovely', '🎀', '러블리'], ['cafe', '☕', '카페'], ['gamer', '🎮', '게이머'], ['garden', '🌿', '정원'], ['kitchen', '🍳', '주방'], ['bath', '🛁', '욕실'], ['music', '🎵', '음악'], ['pet', '🐾', '반려동물'], ['retro', '🕰️', '앤티크'], ['camp', '🏕️', '캠핑'], ['study', '📚', '서재'], ['art', '🎨', '아틀리에'], ['sport', '⚽', '스포츠'], ['ocean', '🌊', '바다'], ['space', '🌌', '우주'], ['prop', '🧸', '예전 소품']];
const TABS = [['items', '🧸', '가구'], ['surf', '🧱', '벽·바닥'], ['light', '🪟', '창·빛'], ['house', '🏠', '집']];
const MODEL_KEY = 'model.house';
const SURF_LIST = { paper: PAPERS2, floor: FLOORS2, rug: RUGS2, view: VIEWS };
const SURF_NAME = { paper: '벽지', floor: '바닥', rug: '러그', view: '창밖 풍경' };

// hooks: { stage() · canvas · remount({ custom, edit, keep, focus }) · toHouse(r, v1) · saved(r) · storeSaved(r, data) · refreshRoom() · leaveModel() · confetti() · openGames() }
export function createDecor2({ net, coins, hooks }){
  let D = null;   // { r, model, draft, start, sel, tab, cat, pg, space, room, undo[], busy }
  const active = () => !!D;
  const stage = () => hooks.stage();
  const curSet = () => stage().set;
  const st = () => coins.state();
  const bagN = k => ((st() && st().bag) || {})[k] || 0;
  const tidy = () => tidyRoom2(D.draft);

  /* ---------- 아이템 · 가방 ---------- */
  const used = (k, d = D.draft) => tidyRoom2(d).items.filter(p => p.k === k).length;
  const isPaid = k => !!shopInfo(k);
  const avail = k => (isPaid(k) ? bagN(k) - used(k) : Infinity);
  const ownsSurf = (kind, id) => { const key = surfKey(kind, id); return !shopInfo(key) || bagN(key) > 0; };
  const labelOf = key => {
    const i = key.indexOf(':');
    if (i > 0) { const kind = key.slice(0, i), s = (SURF_LIST[kind] || []).find(x => x.id === key.slice(i + 1)); return s ? { emoji: s.emoji, name: SURF_NAME[kind] + ' · ' + s.name } : { emoji: '🎁', name: key }; }
    const it = itemInfo(key); return it ? { emoji: it.emoji, name: it.name } : { emoji: '🎁', name: key };
  };
  const spaceOK = s => !!spaceBox(s, D.draft.lv);
  const addSpace = () => (D.space !== 'all' && spaceOK(D.space) ? D.space : D.sel >= 0 && D.draft.items[D.sel] ? D.draft.items[D.sel].s : 'main');

  /* ---------- 되돌리기 ---------- */
  function snap(){ D.undo.push(JSON.stringify({ draft: D.draft, sel: D.sel })); if (D.undo.length > 30) D.undo.shift(); }
  function undo(){
    const s = D.undo.pop(); if (!s) { toast('더 되돌릴 게 없어요'); return; }
    const o = JSON.parse(s); D.draft = o.draft; D.sel = o.sel; sfx.play('tick'); changed();
  }

  /* ---------- 다시 그리기 ---------- */
  let timer = 0, popI = -1;
  function remount(keep = true){
    if (!D) return;
    clearTimeout(timer);
    hooks.remount({ custom: tidy(), edit: true, keep, focus: D.space, model: D.model });
    const s = curSet();
    if (s && s.select) s.select(D.sel);
    if (s && s.pop && popI >= 0) s.pop(popI, performance.now() / 1000);
    popI = -1;
  }
  function changed(now){ clearTimeout(timer); if (now) remount(true); else timer = setTimeout(() => remount(true), 60); render(); }

  /* ---------- 빈 자리 찾기 (새 아이템) ---------- */
  function freeSpot(info, s){
    const lv = D.draft.lv, b = spaceBox(s, lv), items = tidy().items;
    const mine = { k: info.id, x: 0, z: 0, r: 0 };
    const others = items.filter(p => p.s === s).map(p => ({ p, f: itemInfo(p.k) })).filter(q => q.f);
    const hits = (x, z) => others.some(q => {
      if (info.place === 'wall' || q.f.place === 'wall') { if (info.place === 'wall' && q.f.place === 'wall') return Math.hypot(q.p.x - x, q.p.z - z) < (info.w + q.f.w) / 2 + .05; return false; }
      if (q.f.place !== 'floor' || info.place !== 'floor') return false;
      const A = footOf({ ...mine, x, z }, info), B = footOf(q.p, q.f);
      return A.x0 < B.x1 + .04 && A.x1 > B.x0 - .04 && A.z0 < B.z1 + .04 && A.z1 > B.z0 - .04;
    });
    // 책상·탁자 위 (top) — 위가 덜 붐비는 가구 위에
    if (info.place === 'top') {
      const surf = others.filter(q => q.f.place === 'floor' && (q.f.surf || q.f.top > 0));
      for (const q of surf) {
        const F = footOf(q.p, q.f), on = items.filter(p => p.s === s && itemInfo(p.k) && itemInfo(p.k).place === 'top' && p.x > F.x0 && p.x < F.x1 && p.z > F.z0 && p.z < F.z1).length;
        if (on < 3) { const cx = (F.x0 + F.x1) / 2, cz = (F.z0 + F.z1) / 2, w = Math.max(.1, (F.x1 - F.x0) / 2 - .15); return [r2(cx + [-.5, .5, 0][on] * w), r2(cz)]; }
      }
    }
    // 벽 아이템 — 벽을 따라
    let cands = [];
    if (info.place === 'wall') {
      if (s === 'bed') for (let z = b[2] + .4; z <= b[3] - .3; z += .3) cands.push([b[0], z]);
      else if (s === 'bal') for (let z = b[2] + .3; z <= b[3] - .3; z += .3) cands.push([b[0], z]);
      else { for (let x = b[0] + .5; x <= b[1] - .4; x += .3) cands.push([x, b[2]]); for (let z = b[2] + .5; z <= b[3] - .4; z += .3) cands.push([b[0], z]); }
    } else {
      const cx = (b[0] + b[1]) / 2 + (s === 'main' ? .2 : 0), cz = (b[2] + b[3]) / 2 + (s === 'main' ? .3 : 0);
      for (let x = b[0] + .2; x <= b[1] - .2; x += .25) for (let z = b[2] + .2; z <= b[3] - .2; z += .25) cands.push([x, z]);
      cands.sort((a, c) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(c[0] - cx, c[1] - cz));
    }
    const ok = cands.find(([x, z]) => !hits(x, z));
    const [x, z] = ok || cands[items.length % Math.max(1, cands.length)] || [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2];
    return [r2(Math.max(b[0], Math.min(b[1], x))), r2(Math.max(b[2], Math.min(b[3], z)))];
  }

  /* ---------- 넣기 (가방에 없으면 사기) ---------- */
  function add(k){
    const info = itemInfo(k); if (!info) return;
    const d = D.draft, T = tidy();
    if (info.set === 'base') { if (T.items.filter(p => p.k === k).length >= BASE_MAX) { toast(info.emoji + ' ' + info.name + '는 ' + BASE_MAX + '개까지 놓을 수 있어요'); return; } }
    else if (decoCount(T) >= houseOf(d.lv).max) { toast('이 집엔 아이템을 ' + houseOf(d.lv).max + '개까지 놓아요' + (d.lv < MAX_LV ? ' · 🏠 집을 넓히면 더 놓아요' : ''), 2800); return; }
    if (isPaid(k) && avail(k) <= 0) { askBuy(k, () => add(k)); return; }
    const s = addSpace();
    snap();
    const [x, z] = freeSpot(info, s);
    d.items.push({ k, s, x, z, r: info.place === 'wall' ? 0 : (s === 'bed' ? 0 : 1), c: '' });
    D.sel = d.items.length - 1; popI = tidyIndex(D.sel);
    sfx.play('pop');
    changed(true);
    toast(info.emoji + ' ' + info.name + ' · 끌어서 옮겨요', 1600);
  }
  // 고르는 중인 목록 번호 → 무대 번호 (그 단계에 없는 공간의 아이템은 무대에서 빠져요)
  function tidyIndex(i){
    const d = D.draft; let n = -1;
    for (let j = 0; j <= i && j < d.items.length; j++) if (itemInfo(d.items[j].k) && spaceBox(d.items[j].s, d.lv)) n++;
    return d.items[i] && spaceBox(d.items[i].s, d.lv) ? n : -1;
  }
  const draftIndex = ti => { const d = D.draft; let n = -1; for (let j = 0; j < d.items.length; j++) { if (itemInfo(d.items[j].k) && spaceBox(d.items[j].s, d.lv)) n++; if (n === ti) return j; } return -1; };
  function select(i){
    D.sel = i;
    const s = curSet(); if (s && s.select) s.select(i >= 0 ? tidyIndex(i) : -1);
    if (i >= 0) D.tab = 'items';
    render();
  }

  /* ---------- 🛍️ 사기 ---------- */
  let afterBuy = null;
  function askBuy(key, then){
    const s = shopInfo(key), w = st(), L = labelOf(key);
    if (!s) return;
    if (!w) { toast('👤 로그인하면 코인으로 살 수 있어요'); return; }
    const have = w.coins, n = bagN(key);
    if (n >= s.cap) { toast('가방에 ' + s.cap + '개까지 가질 수 있어요'); return; }
    afterBuy = then || null;
    showSheet('sheet', '<div class="buycard"><div class="bemo">' + L.emoji + '</div><h2>' + esc(L.name) + '</h2>' +
      (descOf(key) ? '<p class="bdesc">' + esc(descOf(key)) + '</p>' : '') +
      '<div class="bprice">🪙 ' + fmtCoin(s.price) + '</div>' +
      '<p class="muted">한 번 사면 계속 써요' + (s.cap > 1 ? ' · 가방에 ' + n + '개 → ' + (n + 1) + '개 (최대 ' + s.cap + '개)' : '') + '</p>' +
      (have >= s.price ? '<button class="btn primary big2" data-x2="buyGo" data-k="' + esc(key) + '">🪙 ' + fmtCoin(s.price) + ' 으로 사기</button><p class="muted small center">사고 나면 ' + fmtCoin(have - s.price) + '🪙 남아요</p>'
        : '<p class="warnline">🪙 ' + fmtCoin(s.price - have) + '개 모자라요 · 미니게임으로 모아요</p><button class="btn primary" data-x2="games">🎮 미니게임 하러 가기</button>') +
      '<button class="btn ghost" data-close>취소</button></div>');
  }
  async function buyGo(key, btn){
    if (btn) { btn.disabled = true; btn.textContent = '사는 중…'; }
    const r = await net.buy(key).catch(() => null);
    if (r && r.ok) {
      const w = st(); coins.set({ coins: r.coins, bag: { ...(w ? w.bag : {}), [key]: r.n } });
      sfx.play('ding'); closeSheet(true);
      toast('🛍️ 샀어요! 🎒 가방에 넣었어요', 1800);
      const f = afterBuy; afterBuy = null;
      if (D && f) f(); else render();
      return;
    }
    const e = r && r.err;
    toast(e === 'coins' ? '🪙 코인이 모자라요' : e === 'cap' ? '🎒 가방이 꽉 찼어요' : e === 'login' ? '로그인이 풀렸어요 · 다시 로그인해 주세요' : e === 'suspended' ? '⏸ 이용 정지 중이라 살 수 없어요' : '연결이 잠깐 끊겼어요 · 다시 눌러 주세요', 2600);
    if (btn) { btn.disabled = false; btn.textContent = '다시 사기'; }
  }

  /* ---------- 🏠 집 넓히기 ---------- */
  const ownedLv = () => (D.model ? MAX_LV : Math.max(D.draft.lv, (st() && st().house && st().house.lv) || 1));
  function askUp(){
    const lv = ownedLv(), nx = HOUSE[lv];
    if (!nx) return;
    const w = st(), have = w ? w.coins : 0;
    showSheet('sheet', '<div class="buycard"><div class="bemo">' + nx.emoji + '</div><h2>' + esc(nx.name) + '으로 넓힐까요?</h2>' +
      '<p class="big">' + esc(nx.say) + '</p><p class="muted">아이템을 ' + nx.max + '개까지 놓아요 · 한 번 넓히면 계속 그 집이에요</p>' +
      '<div class="bprice">🪙 ' + fmtCoin(nx.price) + '</div>' +
      (have >= nx.price ? '<button class="btn primary big2" data-x2="upGo">' + nx.emoji + ' 🪙 ' + fmtCoin(nx.price) + ' 으로 넓히기</button>'
        : '<p class="warnline">🪙 ' + fmtCoin(nx.price - have) + '개 모자라요 · 미니게임으로 모아요</p><button class="btn primary" data-x2="games">🎮 미니게임 하러 가기</button>') +
      '<button class="btn ghost" data-close>나중에</button></div>');
  }
  async function upGo(btn){
    if (btn) { btn.disabled = true; btn.textContent = '넓히는 중…'; }
    const r = await net.houseUp().catch(() => null);
    if (!r || !r.ok) {
      const e = r && r.err;
      toast(e === 'coins' ? '🪙 코인이 모자라요' : e === 'max' ? '벌써 가장 큰 집이에요' : e === 'owner' ? '✅ 인증한 내 방이 있어야 넓힐 수 있어요' : '연결이 잠깐 끊겼어요 · 다시 눌러 주세요', 2600);
      if (btn) { btn.disabled = false; btn.textContent = '다시 넓히기'; }
      return;
    }
    closeSheet(true);
    const w = st(); coins.set({ coins: r.coins, house: { ...(w && w.house ? w.house : {}), handle: r.handle, lv: r.lv } });
    growTo(r.lv, true);
  }
  function growTo(lv, party){
    if (!D) return;
    snap();
    D.draft.lv = lv; D.space = 'all';
    remount(false);
    render();
    if (party) {
      hooks.confetti(); sfx.play('clear');
      toast('🎉 ' + houseOf(lv).emoji + ' ' + houseOf(lv).name + '이 됐어요! 💾 저장하면 모두에게 보여요', 3400);
    }
  }

  /* ---------- 화면 ---------- */
  const sw = (key, list, label) => '<div class="dlab">' + label + '</div><div class="swrow">' + list.map(k => {
    const on = D.draft[key] === k, bg = k === 'mix' ? 'conic-gradient(' + [C.gold, C.coral, C.blue, C.lg, C.lilac, C.gold].join(',') + ')' : C[k];
    return '<button class="sw' + (on ? ' on' : '') + '" data-x2set="' + key + '" data-v="' + k + '" aria-label="' + esc(k === 'mix' ? '알록달록' : COLOR_NAMES[k] || k) + '" aria-pressed="' + on + '"><i style="background:' + bg + '"></i></button>';
  }).join('') + '</div>';
  function surfChips(kind, key){
    return '<div class="chrow">' + SURF_LIST[kind].map(s => {
      const on = D.draft[key] === s.id, own = ownsSurf(kind, s.id);
      return '<button class="dch' + (on ? ' on' : '') + (own ? '' : ' buy') + '" data-x2surf="' + key + '" data-kind="' + kind + '" data-v="' + s.id + '" aria-pressed="' + on + '">' + s.emoji + ' ' + esc(s.name) + (own ? '' : ' <small>🪙' + fmtCoin(s.price) + '</small>') + '</button>';
    }).join('') + '</div>';
  }
  function selBar(){
    const p = D.draft.items[D.sel], f = p && itemInfo(p.k); if (!f) return '';
    const sp = SPACES.find(x => x.id === p.s);
    return '<div class="dsel"><b>' + f.emoji + ' ' + esc(f.name) + '</b>' + (descOf(f.id) ? '<small class="ddesc">' + esc(descOf(f.id)) + '</small>' : '') +
      (f.place !== 'wall' ? '<button class="dch" data-x2="rot">↻ 돌리기</button>' : '') +
      '<button class="dch warn" data-x2="del">🗑️ 빼기</button><button class="dch" data-x2="unsel">✓ 다 됐어요</button>' +
      '<span>' + (sp ? sp.emoji + ' ' + sp.name + ' · ' : '') + '끌어서 옮기거나, 놓을 곳을 눌러요 (다른 방도 돼요)</span>' +
      (f.tint ? '<div class="swrow isw">' + ['', ...ITEM_COLORS].map(c => '<button class="sw' + (p.c === c ? ' on' : '') + '" data-x2col="' + c + '" aria-label="' + esc(c ? COLOR_NAMES[c] || c : '기본 색') + '"><i style="background:' + (c ? C[c] : 'linear-gradient(135deg,#f1e7d8 50%,#6e4f43 50%)') + '"></i></button>').join('') + '</div>' : '') +
      '</div>';
  }
  function itemBtn(f){
    const paid = isPaid(f.id), n = paid ? bagN(f.id) : 0, left = paid ? n - used(f.id) : 0;
    const badge = !paid ? (f.set === 'base' ? '<em class="fr">기본</em>' : '<em class="fr">공짜</em>') : n > 0 ? '<em class="own">🎒 ' + Math.max(0, left) + '</em>' : '<em class="pr">🪙' + fmtCoin(f.price) + '</em>';
    return '<button class="pp' + (paid && n <= 0 ? ' shop' : '') + '" data-x2add="' + f.id + '" title="' + esc(descOf(f.id) || f.name) + '"><i>' + f.emoji + '</i><span>' + esc(f.name) + '</span>' + badge + '</button>';
  }
  function itemsTab(){
    const d = D.draft, T = tidy(), H = houseOf(d.lv), n = decoCount(T), sp = SPACES.find(x => x.id === addSpace());
    let list;
    if (D.cat === 'mine') list = ITEMS.filter(f => isPaid(f.id) && bagN(f.id) > 0);
    else if (D.cat === 'prop') list = OLD_PROPS.filter(f => f.group === D.pg);
    else list = ITEMS.filter(f => f.set === D.cat);
    return (D.sel >= 0 ? selBar() : '') +
      '<div class="dlab">놓은 아이템 <b>' + n + '/' + H.max + '</b> <small>· 기본 가구는 빼고 세요 · 새 아이템은 ' + (sp ? sp.emoji + ' ' + sp.name : '거실') + '에</small></div>' +
      '<div class="chrow grp">' + CATS.map(([k, e, name]) => '<button class="dch' + (D.cat === k ? ' on' : '') + '" data-x2cat="' + k + '">' + e + ' ' + esc(name) + '</button>').join('') + '</div>' +
      (D.cat === 'prop' ? '<div class="chrow grp">' + OLD_GROUPS.map(([g, name]) => '<button class="dch' + (D.pg === g ? ' on' : '') + '" data-x2pg="' + g + '">' + esc(name) + '</button>').join('') + '</div>' : '') +
      (list.length ? '<div class="pgrid">' + list.map(itemBtn).join('') + '</div>' : '<p class="dnote" style="margin-top:12px">🎒 가방이 비었어요 · 세트에서 🪙로 사면 여기에 모여요</p>');
  }
  function surfTab(){
    const d = D.draft, two = d.lv >= 4, bedR = two && D.room === 'bed';
    const k = bedR ? ['paper2', 'wall2', 'floor2', 'floorc2'] : ['paper', 'wall', 'floor', 'floorc'];
    return (two ? '<div class="chrow"><button class="dch' + (!bedR ? ' on' : '') + '" data-x2room="main">🛋️ 거실' + (d.lv >= 3 ? '·다락' : '') + '</button><button class="dch' + (bedR ? ' on' : '') + '" data-x2room="bed">🚪 침실</button></div>' : '') +
      '<div class="dlab">🧱 벽지</div>' + surfChips('paper', k[0]) + sw(k[1], COLORS.wall, '벽 색') +
      '<div class="dlab">🪵 바닥</div>' + surfChips('floor', k[2]) + sw(k[3], COLORS.floor, '바닥 색') +
      (bedR ? '' : '<div class="dlab">🧶 러그 (거실)</div>' + surfChips('rug', 'rug') + (d.rug === 'none' ? '' : sw('rugc', COLORS.rug, '러그 색')));
  }
  function lightTab(){
    const d = D.draft;
    return '<div class="dlab">🌇 창밖 풍경 <small>· 모든 창문</small></div>' + surfChips('view', 'view') +
      '<div class="dlab">🪟 창문 장식</div><div class="chrow">' + WINS.map(([k, name]) => '<button class="dch' + (d.win === k ? ' on' : '') + '" data-x2set="win" data-v="' + k + '">' + ({ none: '🚫', ribbon: '🎀', star: '⭐', heart: '💖', wreath: '🌿' }[k] || '') + ' ' + esc(name) + '</button>').join('') + '</div>' +
      (d.win === 'none' ? '' : sw('winc', COLORS.win, '장식 색')) +
      sw('curtain', COLORS.fabric, '🪟 커튼 색') + sw('bed', COLORS.fabric, '🛏️ 이불·소파 천 색') +
      '<div class="dlab">✨ 꼬마전구</div><div class="chrow"><button class="dch' + (d.fairy ? ' on' : '') + '" data-x2fairy="1">✨ 켜기</button><button class="dch' + (!d.fairy ? ' on' : '') + '" data-x2fairy="0">🌙 끄기</button></div>' +
      (d.fairy ? sw('fairyc', COLORS.fairy, '전구 색') : '') + sw('lamp', COLORS.lamp, '💡 스탠드 빛 색');
  }
  function houseTab(){
    const lv = D.draft.lv, own = ownedLv(), w = st();
    return (D.model ? '<p class="dnote">🧪 모델하우스는 모든 크기를 미리 볼 수 있어요 · ✋ 내 방을 인증하면 진짜 집을 🪙로 넓혀요</p>' : '<div class="dlab">지금 🪙 <b>' + fmtCoin(w ? w.coins : 0) + '</b> <small>· 미니게임·출석으로 모아요</small></div>') +
      '<div class="hcards">' + HOUSE.map(H => {
        const now = H.lv === lv, mine = H.lv <= own, next = !D.model && H.lv === own + 1;
        const act = D.model ? (now ? '<span class="hnow">지금</span>' : '<button class="dch" data-x2lv="' + H.lv + '">미리 보기</button>')
          : now ? '<span class="hnow">지금</span>' : mine ? '<button class="dch" data-x2lv="' + H.lv + '">이 크기로</button>' : next ? '<button class="dch on" data-x2="up">🪙 ' + fmtCoin(H.price) + ' 넓히기</button>' : '<span class="hlock">🔒 🪙' + fmtCoin(H.price) + '</span>';
        return '<div class="hcard' + (now ? ' now' : '') + (mine || D.model ? '' : ' lock') + '"><i>' + H.emoji + '</i><div><b>' + H.lv + '단계 · ' + esc(H.name) + '</b><small>' + esc(H.say) + ' · 아이템 ' + H.max + '개</small></div>' + act + '</div>';
      }).join('') + '</div>';
  }
  function spacesRow(){
    const sps = SPACES.filter(s => spaceOK(s.id));
    if (sps.length < 2) return '';
    return '<div class="dspaces">' + [['all', '🏠', '전체'], ...sps.map(s => [s.id, s.emoji, s.name])].map(([id, e, n]) => '<button class="dsp' + (D.space === id ? ' on' : '') + '" data-x2sp="' + id + '">' + e + ' ' + esc(n) + '</button>').join('') + '</div>';
  }
  function render(){
    if (!D) return;
    const w = st();
    $('dTitle').innerHTML = (D.model ? '🧪 모델하우스' : '🎨 내 집 꾸미기') + (w ? ' <span class="dcoin">🪙 ' + fmtCoin(w.coins) + '</span>' : '');
    $('dTabs').innerHTML = spacesRow() + '<div class="dtabrow">' + TABS.map(([k, e, n]) => '<button class="dtab' + (D.tab === k ? ' on' : '') + '" data-x2tab="' + k + '"><i>' + e + '</i><span>' + n + '</span></button>').join('') + '</div>';
    const body = $('dBody'), y = body.scrollTop;
    body.innerHTML = D.tab === 'items' ? itemsTab() : D.tab === 'surf' ? surfTab() : D.tab === 'light' ? lightTab() : houseTab();
    body.scrollTop = y;
    $('dFoot').innerHTML = '<button class="btn sm ghost" data-x2="undo"' + (D.undo.length ? '' : ' disabled') + '>↶ 되돌리기</button><button class="btn sm ghost" data-x2="reset">↺ 처음으로</button>' +
      '<span>' + (D.model ? '이 휴대폰에만 저장돼요' : '저장하면 누가 들어와도 꾸민 집으로 보여요') + '</span>';
    $('dSave').classList.toggle('dirty', !sameRoom2(D.draft, D.start));
  }

  /* ---------- 끌어서 옮기기 (캔버스 · 아이템 위에서 누를 때만 · 아니면 카메라 돌리기) ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
  const seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  function castAt(x, y){ ndc.set(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1); ray.setFromCamera(ndc, stage().cam); return ray; }
  function firstHit(x, y){
    const s = curSet(); if (!s) return null;
    castAt(x, y);
    return ray.intersectObject(s.group, true).find(h => h.object.isMesh && !h.object.userData.noPick && seen(h.object)) || null;
  }
  function onPlane(x, y, h){ castAt(x, y); plane.constant = -h; return ray.ray.intersectPlane(plane, hitP) ? hitP.clone() : null; }
  let drag = null;
  function down(e){
    if (!D || !e.isPrimary || e.button > 0 || e.target !== hooks.canvas || stage().state !== 'orbit') return;
    const h = firstHit(e.clientX, e.clientY), s = curSet();
    const ti = h && s && s.itemAt ? s.itemAt(h.object) : -1;
    if (ti < 0) return;   // 아이템이 아니면 카메라 돌리기 (OrbitControls)
    const i = draftIndex(ti); if (i < 0) return;
    e.stopPropagation(); e.preventDefault();
    const p = D.draft.items[i], f = itemInfo(p.k), y = floorAt(p.s);
    const P = onPlane(e.clientX, e.clientY, y);
    const before = JSON.stringify({ draft: D.draft, sel: D.sel });
    // 책상·탁자를 옮기면 위에 올린 것도 같이
    const riders = [];
    if (f && (f.surf || f.top > 0) && f.place === 'floor') {
      const F = footOf(p, f);
      D.draft.items.forEach((q, j) => { const g = itemInfo(q.k); if (j !== i && g && g.place === 'top' && q.s === p.s && q.x > F.x0 && q.x < F.x1 && q.z > F.z0 && q.z < F.z1) riders.push({ j, dx: q.x - p.x, dz: q.z - p.z }); });
    }
    drag = { i, id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, y, off: P ? { x: p.x - P.x, z: p.z - P.z } : { x: 0, z: 0 }, before, riders, surf: riders.length > 0 || !!(f && f.place === 'floor' && (f.surf || f.top > 0)) };
    stage().controls.enabled = false;
    try { hooks.canvas.setPointerCapture(e.pointerId); } catch (err) { /* */ }
    if (D.sel !== i) select(i);
  }
  function move(e){
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return;
    e.preventDefault();
    if (!drag.moved) { drag.moved = true; D.undo.push(drag.before); if (D.undo.length > 30) D.undo.shift(); }
    const P = onPlane(e.clientX, e.clientY, drag.y); if (!P) return;
    const p = D.draft.items[drag.i], b = spaceBox(p.s, D.draft.lv); if (!b) return;
    p.x = r2(Math.max(b[0], Math.min(b[1], P.x + drag.off.x))); p.z = r2(Math.max(b[2], Math.min(b[3], P.z + drag.off.z)));
    const s = curSet();
    if (s && s.moveItem) {
      s.moveItem(tidyIndex(drag.i), p.x, p.z);
      drag.riders.forEach(q => { const o = D.draft.items[q.j]; o.x = r2(Math.max(b[0], Math.min(b[1], p.x + q.dx))); o.z = r2(Math.max(b[2], Math.min(b[3], p.z + q.dz))); s.moveItem(tidyIndex(q.j), o.x, o.z); });
    }
  }
  function up(e){
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    stage().controls.enabled = true;
    if (d.moved) { sfx.play('tick'); if (d.surf) changed(); else render(); }
  }
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);

  // 아이템이 아닌 곳을 눌렀을 때 (main.js onTap → social.decorTap): 고른 아이템을 그리로 (다른 방으로도)
  function tap(x, y){
    if (!D) return false;
    const s = curSet(); if (!s) return true;
    const h = firstHit(x, y);
    if (!h) { if (D.sel >= 0) select(-1); return true; }
    const ti = s.itemAt ? s.itemAt(h.object) : -1;
    if (ti >= 0) { const i = draftIndex(ti); select(i === D.sel ? -1 : i); sfx.play('tick'); return true; }
    if (D.sel < 0) { toast('🧸 아이템을 눌러 고르거나, 아래에서 골라 넣어요', 2000); return true; }
    const P = s.group.worldToLocal(h.point.clone());
    let sp = s.spaceAt ? s.spaceAt(P) : 'main';
    if (!spaceOK(sp)) sp = 'main';
    const p = D.draft.items[D.sel], b = spaceBox(sp, D.draft.lv);
    snap();
    p.s = sp; p.x = r2(Math.max(b[0], Math.min(b[1], P.x))); p.z = r2(Math.max(b[2], Math.min(b[3], P.z)));
    sfx.play('pop'); changed(true);
    return true;
  }

  /* ---------- 누르기 (패널 · 시트) ---------- */
  function click(e){
    if (!D) return false;
    const t = e.target.closest('[data-x2],[data-x2tab],[data-x2sp],[data-x2cat],[data-x2pg],[data-x2add],[data-x2set],[data-x2surf],[data-x2fairy],[data-x2col],[data-x2room],[data-x2lv]');
    if (!t || t.disabled) return false;
    const ds = t.dataset, d = D.draft;
    if (ds.x2tab) { D.tab = ds.x2tab; $('dBody').scrollTop = 0; render(); return true; }
    if (ds.x2sp) { focusSpace(ds.x2sp); return true; }
    if (ds.x2cat) { D.cat = ds.x2cat; $('dBody').scrollTop = 0; render(); return true; }
    if (ds.x2pg) { D.pg = ds.x2pg; render(); return true; }
    if (ds.x2add) { add(ds.x2add); return true; }
    if (ds.x2room) { D.room = ds.x2room; render(); if (D.room === 'bed') focusSpace('bed', true); return true; }
    if (ds.x2set) { if (d[ds.x2set] === ds.v) return true; snap(); d[ds.x2set] = ds.v; sfx.play('tick'); changed(); return true; }
    if (ds.x2fairy) { snap(); d.fairy = ds.x2fairy === '1'; sfx.play('tick'); changed(); return true; }
    if (ds.x2col !== undefined && D.sel >= 0) { snap(); d.items[D.sel].c = ds.x2col; sfx.play('tick'); changed(); return true; }
    if (ds.x2surf) {
      const kind = ds.kind, id = ds.v, key = ds.x2surf;
      if (d[key] === id) return true;
      if (!ownsSurf(kind, id)) { askBuy(surfKey(kind, id), () => { if (!D) return; snap(); D.draft[key] = id; changed(); }); return true; }
      snap(); d[key] = id; sfx.play('tick'); changed(); return true;
    }
    if (ds.x2lv) { const lv = +ds.x2lv; if (lv > ownedLv()) return true; if (lv < d.lv && tidyRoom2({ ...d, lv }).items.length < tidy().items.length) toast('작은 집엔 없는 방의 아이템은 잠깐 빠져요 (다시 넓히면 돌아와요)', 2800); growTo(lv, false); return true; }
    switch (ds.x2) {
      case 'rot': if (D.sel >= 0) { snap(); const p = d.items[D.sel]; p.r = (p.r + 1) % 8; sfx.play('tick'); changed(); } return true;
      case 'del': if (D.sel >= 0) { snap(); const p = d.items.splice(D.sel, 1)[0], f = itemInfo(p.k); D.sel = -1; sfx.play('pop'); changed(true); if (f && isPaid(f.id)) toast('🎒 가방으로 돌아갔어요', 1500); } return true;
      case 'unsel': select(-1); return true;
      case 'undo': undo(); return true;
      case 'reset': askReset(); return true;
      case 'resetGo': closeSheet(true); snap(); D.draft = startOver(); D.sel = -1; changed(true); toast('↺ 처음 모습으로 · 산 아이템은 🎒 가방에 그대로', 2400); return true;
      case 'buyGo': buyGo(ds.k, t); return true;
      case 'games': closeSheet(true); hooks.openGames(); return true;
      case 'up': askUp(); return true;
      case 'upGo': upGo(t); return true;
      case 'save': closeSheet(true); save(); return true;
      case 'drop': closeSheet(true); exit(); return true;
    }
    return false;
  }
  function focusSpace(sp, keepTab){
    if (!spaceOK(sp) && sp !== 'all') return;
    D.space = sp;
    if (!keepTab && sp === 'bed') D.room = 'bed'; else if (!keepTab && sp !== 'all') D.room = 'main';
    const s = curSet();
    if (s && s.focus) { s.focus(sp); stage().refocus(performance.now() / 1000, .8); }
    sfx.play('tick'); render();
  }
  function askReset(){
    showSheet('sheet', '<h2>↺ 처음 모습으로 돌릴까요?</h2><p class="big">놓은 아이템이 모두 빠지고 기본 가구만 남아요</p><p class="muted">집 크기와 🎒 가방(산 것)은 그대로예요 · ↶ 되돌리기로 다시 돌아올 수 있어요</p>' +
      '<button class="btn primary" data-x2="resetGo">↺ 처음으로</button><button class="btn ghost" data-close>취소</button>');
  }
  function startOver(){
    const base = hooks.toHouse(D.r, null);
    base.lv = D.draft.lv;
    return base;
  }

  /* ---------- 💾 저장 · 나가기 ---------- */
  async function save(){
    if (!D || D.busy) return;
    const data = tidy();
    if (!checkRoom2(data)) { toast('저장할 수 없는 모양이에요 · ↶ 되돌리기를 눌러 주세요', 2800); return; }
    if (D.model) { store.set(MODEL_KEY, data); D.start = clone(D.draft); sfx.play('ding'); toast('🧪 이 휴대폰에 저장했어요 · ✋ 인증하면 진짜 내 집을 꾸며요', 3000); exit(); return; }
    const w = st(), miss = w ? missing(data, w.bag || {}) : [];
    if (miss.length) { const L = labelOf(miss[0]); toast('🎒 가방에 없는 게 있어요: ' + L.emoji + ' ' + L.name, 2800); return; }
    const btn = $('dSave'); D.busy = true; btn.disabled = true; btn.textContent = '저장 중…';
    const r = await net.saveHouse(D.r.key, data).catch(() => null);
    if (D) D.busy = false;
    btn.disabled = false; btn.textContent = '💾 저장';
    if (!D) return;
    if (!r || !r.ok) {
      const e = r && r.err;
      toast(e === 'slow' ? '잠깐만요 · 2초 뒤에 다시 눌러 주세요' : e === 'owner' ? '이 방 주인으로 인증한 계정만 저장할 수 있어요' : e === 'level' ? '🏠 아직 넓히지 않은 크기예요' : e === 'bag' ? '🎒 가방에 없는 아이템이 있어요' : e === 'shape' ? '저장할 수 없는 모양이에요' : e === 'login' ? '로그인이 풀렸어요 · 다시 로그인해 주세요' : '연결이 잠깐 끊겼어요 · 다시 눌러 주세요', 3000);
      return;
    }
    hooks.storeSaved(D.r, data);
    sfx.play('ding');
    exit(data);
    toast('저장했어요! 누가 들어와도 꾸민 집으로 보여요 🎨', 2800);
  }
  function exit(custom){
    if (!D) return;
    const r = D.r, model = D.model;
    clearTimeout(timer); drag = null;
    D = null;
    document.body.classList.remove('decor');
    closeSheet(true);
    try { stage().controls.enabled = true; } catch (e) { /* */ }
    if (model) { hooks.leaveModel(); return; }
    hooks.remount({ custom: custom === undefined ? hooks.saved(r) : custom, edit: false, keep: true, focus: 'all' });
    hooks.refreshRoom();
  }
  function cancel(){
    if (!D) return;
    if (sameRoom2(D.draft, D.start)) { exit(); return; }
    showSheet('sheet', '<h2>꾸민 걸 저장할까요?</h2><p>저장하지 않고 나가면 바꾼 게 사라져요' + (D.model ? '' : ' (산 아이템은 🎒 가방에 그대로)') + '</p>' +
      '<button class="btn primary" data-x2="save">💾 저장하고 나가기</button><button class="btn" data-x2="drop">그냥 나가기</button><button class="btn ghost" data-close>계속 꾸미기</button>');
  }

  /* ---------- 들어가기 ---------- */
  // r: 주민 (모델하우스는 MODEL_R) · saved: 저장된 방 (v2 · v1 · null)
  function enter(r, { model = false, saved = null } = {}){
    let draft;
    if (saved && saved.v === 2 && checkRoom2(saved)) saved = upRoom2(saved);   // 예전 치수 방 → 넓힌 집 좌표
    if (saved && saved.v === 2 && checkRoom2(saved)) draft = clone(saved);
    else draft = hooks.toHouse(r, saved && saved.v !== 2 ? saved : null);
    let grew = false;
    if (!model) { const w = st(), hl = w && w.house && w.house.lv; if (hl && hl > draft.lv) { draft.lv = Math.min(MAX_LV, hl); grew = true; } }
    D = { r, model, draft, start: clone(saved && saved.v === 2 ? saved : draft), sel: -1, tab: 'items', cat: 'mine', pg: OLD_GROUPS[0][0], space: 'all', room: 'main', undo: [], busy: false };
    if (!ITEMS.some(f => isPaid(f.id) && bagN(f.id) > 0)) D.cat = 'xmas';
    if (!saved || saved.v !== 2) D.start = clone(D.draft);   // 처음 꾸미기: 지금 모습 = 시작
    closeSheet(true);
    document.body.classList.add('decor');
    render();
    remount(false);
    toast(grew ? '🏡 넓힌 집으로 꾸며요 · 💾 저장하면 모두에게 보여요' : model ? '🧪 모델하우스 · 🎒 가방 아이템으로 미리 꾸며 봐요' : '가구를 눌러 고르고 · 끌어서 옮겨요 · 다 되면 💾 저장', 2800);
  }
  // 🧪 모델하우스 (이 휴대폰에 저장된 것 · 없으면 처음 집)
  function modelDraft(r){ const d = store.get(MODEL_KEY, null); return d && checkRoom2(d) ? upRoom2(d) : hooks.toHouse(r, null); }

  return {
    active, enter, click, tap, cancel, save, render, modelDraft,
    leave(){ if (D) { D = null; clearTimeout(timer); drag = null; document.body.classList.remove('decor'); } },
    refresh(){ if (D) render(); }
  };
}
