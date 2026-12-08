/* 🟢 온라인 표시 — 지금 단지에 있는 사람 (Supabase Realtime Presence · net.presence · 002_accounts.sql 이 있을 때만)
   · 위 띠 "🟢 지금 ○명" = 접속한 창 수 (로그인 안 한 구경꾼 · 위치를 숨긴 사람도 숫자에는 세요) → 누르면 접속 중인 계정 목록
   · 단지 위 작은 캐릭터: 그 사람이 보고 있는 곳(화면 가운데 땅) · 방을 보는 사람은 그 집 창문 앞 · 자기 방에 있는 ✅ 주민은 창문이 반짝
   · 보내는 것: { 닉네임, 통행증(서버 서명), 화면 종류, 단지 안 좌표 } 뿐 — 기기·IP·진짜 위치 없음
     캐릭터·✅·동호수는 서버(presence_check)가 확인해서 알려 줘요 → 남의 닉네임·✅ 를 흉내 낼 수 없어요
   · 보내기는 1초에 한 번 이하 · 카메라가 멈춘 뒤에만 (많이 움직였을 때) · 다른 앱으로 가면(화면 숨김) 저절로 나가요
   · 캐릭터는 지금 보는 곳에서 가까운 30명까지 · 공·원뿔 InstancedMesh 3개로 한꺼번에 (휴대폰에서 가볍게)
   · 누르면 프로필 카드만 (1:1 대화·친구 추가·따라가기·위치 추적 없음) · 🚩 신고 · 🙈 안 보기(이 기기에만) */
import * as THREE from 'three';
import { C } from '../world/palette.js';
import { avatarParts, avatarSVG } from './avatar.js';
import { REPORT_REASONS } from '../account-rules.js';
import { randKey } from './net.js';
import { $, esc, toast, showSheet, closeSheet, sheetOpen, store } from './ui.js';
import { sfx } from './sfx.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const num = v => typeof v === 'number' && Number.isFinite(v);
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const MODE_TEXT = { look: '둘러보는 중', home: '둘러보는 중', room: '방 구경 중', game: '게임 중', shop: '편의점 구경 중', bld: '아파트 동 안' };
const RECHECK = 5 * 60e3;      // 다른 사람 확인을 5분마다 새로
const VISIT_AGAIN = 10 * 60e3; // 같은 사람 '놀러 왔어요' 알림은 10분에 한 번
const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };

export function createOnline({ net, CFG, scene, rig, complex, G, residents, byKey, places, hooks }){
  const OC = CFG.online || {};
  const MAX = clamp((OC.max | 0) || 30, 5, 60);                 // 화면에 그리는 캐릭터 수
  const EVERY = Math.max(1, +OC.everySec || 1) * 1000;          // 보내기 간격 (1초 이하로는 안 돼요)
  const MOVE = Math.max(.8, +OC.minMove || 2);                  // 이만큼(m) 움직였을 때만 새 자리 보내기
  const SETTLE = Math.max(300, (+OC.settleSec || 1.2) * 1000);  // 카메라가 멈추고 이만큼 지나면
  const key = randKey(16);                                       // 이 창의 접속 표 (새로 열 때마다 새로)
  const L = complex.L;
  const inIsland = (x, z, m = 1) => Math.abs(x - L.x) <= L.S / 2 + m && Math.abs(z - L.z) <= L.S / 2 + m;

  let st = null, acct = null, enabled = false, ch = null, pass = null, passing = false, passFail = 0;
  let raw = {}, total = 0, synced = false, joinAt = 0, slowT = 0;
  const checked = new Map();   // 접속 표 → { p, n, ok, info:{ n, a, c, id, h }, at }
  const people = new Map();    // 접속 표 → { k, info, m, pos, to, unit, born, hop }
  let lastSent = null, lastSentAt = 0, lastCalc = 0, cur = null, movedAt = 0, dirty = true;

  /* ---------- 🙈 안 보기 (이 기기에만) ---------- */
  const blockedList = () => { const b = store.get('blocked', []); return Array.isArray(b) ? b.filter(x => x && typeof x.id === 'string') : []; };
  const isBlocked = id => !!id && blockedList().some(b => b.id === id);
  function block(info){ const b = blockedList().filter(x => x.id !== info.id); b.unshift({ id: info.id, n: String(info.n || '').slice(0, 12) }); store.set('blocked', b.slice(0, 200)); updatePeople(); hooks.blockChanged && hooks.blockChanged(); }
  function unblock(id){ store.set('blocked', blockedList().filter(x => x.id !== id)); updatePeople(); hooks.blockChanged && hooks.blockChanged(); }

  /* ---------- 상태 (my_status) → 켜기 · 끄기 ---------- */
  function setStatus(s){
    if (!s || s.offline) return;
    st = s;
    const a = s.account || null;
    const changed = JSON.stringify(acct) !== JSON.stringify(a);
    acct = a;
    if (changed) { pass = null; passFail = 0; }
    const was = enabled;
    enabled = s.v === 2 && s.presence !== false && OC.on !== false && !hooks.realDemo;
    document.body.classList.toggle('online', enabled);
    if (was !== enabled && hooks.layout) hooks.layout();   // 위 띠 둘째 줄이 생기거나 없어지면 첫 화면 자리를 다시
    want();
    if (changed) { lastSent = null; updatePeople(); }
    renderChip();
  }
  function want(){
    const on = enabled && !document.hidden;
    if (on && !ch) join();
    else if (!on && ch) leave();
  }
  function join(){
    synced = false; raw = {}; total = 0; lastSent = null;
    ch = net.presence.join(key, onSync, world);
    lastSentAt = 0; joinAt = Date.now();
    clearTimeout(slowT); slowT = setTimeout(renderChip, 20e3);
  }
  function leave(){
    if (ch) ch.leave();
    ch = null; raw = {}; total = 0; synced = false; lastSent = null;
    people.clear(); dirty = true; renderChip();
  }
  document.addEventListener('visibilitychange', want);
  window.addEventListener('pagehide', () => { if (ch) leave(); });
  window.addEventListener('pageshow', want);

  /* ---------- 통행증 (계정만 · 3시간 · 20분 남으면 새로) ---------- */
  async function getPass(){
    if (passing || !acct || acct.hide || acct.suspended || acct.flagged) return;
    if (pass && new Date(pass.exp).getTime() - Date.now() > 20 * 60e3) return;
    if (passFail && Date.now() - passFail < 60e3) return;
    passing = true;
    const r = await net.presence.pass(key);
    passing = false;
    if (r && r.ok && r.pass) { pass = { pass: r.pass, exp: r.exp }; passFail = 0; lastSent = null; return; }
    passFail = Date.now();
    if (r && r.err === 'off') { enabled = false; want(); renderChip(); }
  }

  /* ---------- 내 자리 → 보낼 것 ---------- */
  function ground(){
    const v = hooks.view();
    const g = rig.groundAt((v.x0 + v.x1) / 2, (v.y0 + v.y1) / 2);
    if (!g || !num(g.x) || !num(g.z)) return { x: L.x, z: L.z };
    return { x: clamp(g.x, L.x - L.S / 2, L.x + L.S / 2), z: clamp(g.z, L.z - L.S / 2, L.z + L.S / 2) };
  }
  function payload(){
    const a = acct;
    if (!a || a.hide || a.suspended || a.flagged || !pass) return { v: 1, g: 1 };   // 구경꾼 (숫자에만)
    const m = hooks.mode(), r = hooks.room();
    if (m === 'room' && r) {
      const w = G.winWorld(r.i), o = { v: 1, n: a.nick, p: pass.pass, m: 'room', x: r2(w.x), y: r2(w.y), z: r2(w.z) };
      const e = hooks.eye ? hooks.eye() : null;   // 방 안 눈높이로 걷는 중 → 방 안 자리 (집 무대 좌표 · 6m 안)
      if (e && [e.x, e.y, e.z, e.yaw].every(num)) Object.assign(o, { rx: r1(clamp(e.x, -3, 7)), ry: r1(clamp(e.y, 0, 5)), rz: r1(clamp(e.z, -3, 7)), ra: r1(Math.atan2(Math.sin(e.yaw), Math.cos(e.yaw))) });
      return o;
    }
    const sw = m === 'street' && hooks.street ? hooks.street() : null;   // 🚶 단지 걷는 중 → 내 발 자리
    if (sw && num(sw.x) && num(sw.z)) return { v: 1, n: a.nick, p: pass.pass, m: 'look', x: r1(sw.x), z: r1(sw.z) };
    // 🏢 동 안(현관·복도) → 단지에서는 그 동 현관 앞 · 같은 동 같은 층 사람에게는 복도 안 자리
    const b = m === 'inside' && hooks.bld ? hooks.bld() : null;
    if (b && [b.gx, b.gz, b.d, b.f].every(num)) {
      const o = { v: 1, n: a.nick, p: pass.pass, m: 'bld', x: r1(b.gx), z: r1(b.gz), bd: b.d | 0, bf: b.f | 0 };
      if ([b.x, b.z, b.yaw].every(num)) Object.assign(o, { rx: r1(clamp(b.x, -30, 30)), rz: r1(clamp(b.z, -5, 5)), ra: r1(Math.atan2(Math.sin(b.yaw), Math.cos(b.yaw))) });
      return o;
    }
    const d = m === 'inside' && hooks.shop ? hooks.shop() : null;   // 편의점 안 → 편의점 문 앞
    const g = d && num(d.x) && num(d.z) ? d : ground();
    return { v: 1, n: a.nick, p: pass.pass, m: m === 'game' ? 'game' : m === 'inside' ? 'shop' : m === 'home' ? 'home' : 'look', x: r1(g.x), z: r1(g.z) };
  }
  const same = (a, b) => !!a && !!b && a.g === b.g && a.n === b.n && a.p === b.p && a.m === b.m && a.bd === b.bd && a.bf === b.bf && a.x === b.x && a.y === b.y && a.z === b.z && a.rx === b.rx && a.ry === b.ry && a.rz === b.rz && a.ra === b.ra;
  const far = (a, b) => !a || !b || a.m !== b.m || a.g !== b.g || a.n !== b.n || a.p !== b.p || a.bd !== b.bd || a.bf !== b.bf || Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0), (a.y || 0) - (b.y || 0)) >= (a.m === 'room' ? .05 : MOVE)
    || (a.m === 'bld' && Math.hypot((a.rx || 0) - (b.rx || 0), (a.rz || 0) - (b.rz || 0)) >= .3)
    || (a.m === 'room' && ((a.rx === undefined) !== (b.rx === undefined) || Math.hypot((a.rx || 0) - (b.rx || 0), (a.rz || 0) - (b.rz || 0), (a.ry || 0) - (b.ry || 0)) >= .3 || Math.abs((a.ra || 0) - (b.ra || 0)) > .5));
  function maybeSend(now){
    if (!ch) return;
    if (now - lastCalc < 250) return;
    lastCalc = now;
    if (acct && !acct.hide && !acct.suspended && !acct.flagged) getPass();
    const p = payload();
    if (!same(p, cur)) { cur = p; movedAt = now; }
    if (now - lastSentAt < EVERY || same(p, lastSent)) return;
    const kindChange = !lastSent || p.m !== lastSent.m || p.g !== lastSent.g || p.p !== lastSent.p || p.n !== lastSent.n;
    if (!kindChange && !(far(p, lastSent) && now - movedAt >= SETTLE)) return;
    ch.track(p); lastSent = p; lastSentAt = now;
  }

  /* ---------- 받기 (접속 표 → 다른 사람) ---------- */
  function onSync(state){
    raw = state && typeof state === 'object' ? state : {};
    total = Object.keys(raw).length;
    synced = true;
    let need = false;
    for (const [k, ms] of Object.entries(raw)) { if (k === key) continue; const m = first(ms); if (m && m.n && m.p && stale(k, m)) { need = true; break; } }
    if (need) queueCheck();
    updatePeople();
    renderChip();
    refreshList();
  }
  const first = ms => (Array.isArray(ms) && ms[0] && typeof ms[0] === 'object' ? ms[0] : null);
  const stale = (k, m) => { const c = checked.get(k); return !c || c.p !== m.p || c.n !== m.n || Date.now() - c.at > RECHECK; };
  let checkT = 0, checking = false;
  function queueCheck(){ clearTimeout(checkT); checkT = setTimeout(runCheck, 250); }
  async function runCheck(){
    if (checking) { queueCheck(); return; }
    const items = [];
    for (const [k, ms] of Object.entries(raw)) {
      if (k === key) continue;
      const m = first(ms);
      if (m && typeof m.n === 'string' && typeof m.p === 'string' && stale(k, m)) items.push({ k: k.slice(0, 40), n: m.n.slice(0, 24), p: m.p.slice(0, 40) });
      if (items.length >= 60) break;
    }
    if (!items.length) return;
    checking = true;
    const res = await net.presence.check(items);
    checking = false;
    const now = Date.now();
    if (Array.isArray(res)) {
      items.forEach(it => {
        const r = res.find(x => x && x.k === it.k);
        const ok = !!(r && r.ok && typeof r.n === 'string' && typeof r.id === 'string');
        checked.set(it.k, { p: it.p, n: it.n, ok, info: ok ? { n: r.n, a: r.a, c: r.c, id: r.id, h: typeof r.h === 'string' ? r.h : null } : null, at: now });
      });
    } else items.forEach(it => checked.set(it.k, { p: it.p, n: it.n, ok: false, info: null, at: now - RECHECK + 30e3 }));   // 연결이 안 되면 30초 뒤 다시
    for (const k of checked.keys()) if (!raw[k]) checked.delete(k);
    updatePeople(); renderChip(); refreshList();
    if (items.length === 60) queueCheck();
  }

  // 방 창문 좌표 → 그 집 번호 (가장 가까운 창문 · 0.3m 안)
  let unitsCache = null; const unitMemo = new Map();
  function unitAt(x, y, z){
    const mk = x + '|' + y + '|' + z;
    if (unitMemo.has(mk)) return unitMemo.get(mk);
    if (!unitsCache) unitsCache = complex.units().map(i => ({ i, P: G.winWorld(i) }));
    let best = -1, bd = .3;
    unitsCache.forEach(u => { const d = Math.hypot(u.P.x - x, u.P.y - y, u.P.z - z); if (d < bd) { bd = d; best = u.i; } });
    if (unitMemo.size > 800) unitMemo.clear();
    unitMemo.set(mk, best);
    return best;
  }
  // 건물(동·장소) 안에 서지 않게 가장 가까운 바깥으로 (앞쪽을 조금 더 좋아해요)
  // 부딪히는 곳: 동 (상자) · 시설 (실제 바닥 크기 · 돌아간 방향 그대로 · 간판·크레인은 빼고 건물 몸통 높이만)
  //   시설은 한 덩어리로 합쳐 그려서 도형마다 확인할 수 없어요 → 가벼운 상자로 (휴대폰에서도 부담 없게)
  const bodyH = p => (p.kind === 'park' ? 0 : p.kind === 'goal' && !(p.goal && p.goal.done) ? .5 : Math.min(1, p.box ? p.box.max.y : 1) * .85);
  let obst = null;
  const obstacles = () => obst || (obst = [
    ...Array.from({ length: complex.ND }, (_, d) => { const b = complex.dongBox(d); return { x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, ry: 0, hw: (b.max.x - b.min.x) / 2, hd: (b.max.z - b.min.z) / 2, h: 0, dong: true }; }),
    ...places.list.filter(p => num(p.x) && num(p.z) && num(p.fw) && num(p.fd)).map(p => ({ x: p.x, z: p.z, ry: p.ry || 0, hw: p.fw / 2, hd: p.fd / 2, h: bodyH(p), walk: p.kind === 'park' }))
  ]);
  function outside(pos){
    const m = .32;
    for (let it = 0; it < 4; it++) {
      const o = obstacles().find(o => {
        if (o.walk) return false;   // 공원 광장엔 서도 돼요
        const c = Math.cos(o.ry), s = Math.sin(o.ry), dx = pos.x - o.x, dz = pos.z - o.z;
        return Math.abs(dx * c - dz * s) < o.hw + m && Math.abs(dx * s + dz * c) < o.hd + m;
      });
      if (!o) break;
      // 가장 가까운 면 밖으로 (앞면 +z 쪽을 조금 더 좋아해요)
      const c = Math.cos(o.ry), s = Math.sin(o.ry), dx = pos.x - o.x, dz = pos.z - o.z;
      let lx = dx * c - dz * s, lz = dx * s + dz * c;
      const W = o.hw + m, Dp = o.hd + m;
      const opts = [[W + lx, 'x', -W], [W - lx, 'x', W], [Dp + lz, 'z', -Dp], [(Dp - lz) * .7, 'z', Dp]].sort((a, b) => a[0] - b[0]);
      if (opts[0][1] === 'x') lx = opts[0][2]; else lz = opts[0][2];
      pos.x = o.x + lx * c + lz * s; pos.z = o.z - lx * s + lz * c;
    }
    return pos;
  }
  // 받은 자리 → 캐릭터가 설 곳 (같은 곳을 보는 사람끼리 겹치지 않게 사람마다 조금씩 비켜요)
  function targetOf(k, m){
    const h = hash(k);
    if (m.m === 'room') {
      if (!num(m.x) || !num(m.y) || !num(m.z)) return null;
      const u = unitAt(m.x, m.y, m.z);
      if (u < 0) return null;
      const W = G.winWorld(u), jx = ((h % 97) / 96 - .5) * .5;
      return { pos: new THREE.Vector3(W.x + jx, W.y - .2, W.z + .55), unit: u, room: true };
    }
    if (!num(m.x) || !num(m.z) || !inIsland(m.x, m.z)) return null;
    const ang = (h % 360) * Math.PI / 180, rr = .45 + ((h >>> 9) % 100) / 100 * .7;
    const pos = outside(new THREE.Vector3(m.x + Math.cos(ang) * rr, .1, m.z + Math.sin(ang) * rr));
    pos.x = clamp(pos.x, L.x - L.S / 2 + .3, L.x + L.S / 2 - .3); pos.z = clamp(pos.z, L.z - L.S / 2 + .3, L.z + L.S / 2 - .3);
    return { pos, unit: -1, room: false };
  }
  function updatePeople(){
    const seen = new Set(), pids = new Set(), myId = acct && acct.id;
    const now = performance.now() / 1000;
    for (const [k, ms] of Object.entries(raw)) {
      if (k === key) continue;
      const m = first(ms), c = checked.get(k);
      if (!m || !c || !c.ok || c.p !== m.p || c.n !== m.n) continue;
      const info = c.info;
      if (!info || info.id === myId || pids.has(info.id) || isBlocked(info.id)) continue;   // 나(다른 창) · 같은 사람 두 창 · 안 보기
      const T = targetOf(k, m);
      if (!T) continue;
      pids.add(info.id); seen.add(k);
      let P = people.get(k);
      if (!P) { P = { k, info, m, pos: T.pos.clone(), to: T.pos.clone(), unit: T.unit, room: T.room, born: now, hop: 0 }; people.set(k, P); }
      else { P.info = info; P.m = m; P.unit = T.unit; if (P.room !== T.room) { P.pos.copy(T.pos); P.born = now; } P.room = T.room; P.to.copy(T.pos); }
    }
    for (const k of [...people.keys()]) if (!seen.has(k)) people.delete(k);
    visitors();
    roomPeople(true);
    bldPeople(true);
    dirty = true;
    hooks.needs && hooks.needs();
  }

  /* ---------- 👀 놀러 왔어요 · 이 방 구경 중 · 자기 방 창문 반짝 ---------- */
  const myUnit = () => { const h = acct && st && st.handle; const r = h && byKey.get(h); return r ? r.i : -1; };
  const seenVisit = new Map();
  let visitLater = false;
  const visitBusy = () => hooks.mode() === 'game' || !!sheetOpen();
  function visitors(){
    const mu = myUnit(), busy = visitBusy();
    if (mu >= 0) people.forEach(P => {
      if (!P.room || P.unit !== mu) return;
      const t = seenVisit.get(P.info.id) || 0;
      if (Date.now() - t > VISIT_AGAIN) {
        if (busy) { visitLater = true; return; }   // 미니게임 중·창(관리자·수다 …)을 보는 중엔 가리지 않게 끝나고 알려요
        toast('👀 ' + P.info.n + '님이 놀러 왔어요', 2800); sfx.play('pop');
      }
      seenVisit.set(P.info.id, Date.now());
    });
    roomLive();
  }
  // 지금 보는 방에 온 사람 → 방 무대 (집 무대면 그 사람이 걷는 자리에 · js/game/house.js setPeople)
  let roomSig = '', roomAt = 0;
  function roomPeople(force){
    const now = performance.now();
    if (!force && now - roomAt < 400) return;
    roomAt = now;
    const r = hooks.mode() === 'room' ? hooks.room() : null;
    const list = [];
    if (r && enabled) people.forEach(P => {
      if (!P.room || P.unit !== r.i) return;
      const m = P.m, eye = [m.rx, m.ry, m.rz].every(num) ? { x: m.rx, y: m.ry, z: m.rz, yaw: num(m.ra) ? m.ra : 0 } : null;
      list.push({ id: P.info.id, k: P.k, animal: P.info.a, color: P.info.c, nick: P.info.n, v: !!P.info.h, eye, seed: hash(P.info.id) });
    });
    const sig = (r ? r.i : -1) + '|' + list.map(q => q.id + (q.eye ? q.eye.x + ',' + q.eye.y + ',' + q.eye.z + ',' + q.eye.yaw : '')).join(';');
    if (!force && sig === roomSig) return;
    roomSig = sig;
    if (hooks.roomPeople) hooks.roomPeople(list);
  }
  // 🏢 같은 동 같은 층(현관 = 0층)에 있는 사람 → 동 무대 (js/game/lobby.js setPeople)
  let bldSig = '', bldAt = 0;
  function bldPeople(force){
    const now = performance.now();
    if (!force && now - bldAt < 400) return;
    bldAt = now;
    const b = hooks.mode() === 'inside' && hooks.bld ? hooks.bld() : null;
    const list = [];
    if (b && enabled) people.forEach(P => {
      const m = P.m;
      if (m.m !== 'bld' || m.bd !== b.d || m.bf !== b.f) return;
      const eye = [m.rx, m.rz].every(num) ? { x: m.rx, z: m.rz, yaw: num(m.ra) ? m.ra : 0 } : null;
      list.push({ id: P.info.id, k: P.k, animal: P.info.a, color: P.info.c, nick: P.info.n, v: !!P.info.h, eye, seed: hash(P.info.id) });
    });
    const sig = (b ? b.d + ':' + b.f : '-') + '|' + list.map(q => q.id + (q.eye ? q.eye.x + ',' + q.eye.z + ',' + q.eye.yaw : '')).join(';');
    if (!force && sig === bldSig) return;
    bldSig = sig;
    if (hooks.bldPeople) hooks.bldPeople(list);
  }
  function roomLive(){
    const el = $('rmLive'); if (!el) return;
    const r = hooks.mode() === 'room' ? hooks.room() : null;
    let n = 0;
    if (r && enabled) people.forEach(P => { if (P.room && P.unit === r.i) n++; });
    el.hidden = !n;
    if (n) el.innerHTML = '👀 지금 <b>' + (n + 1) + '명</b>이 이 방 구경 중';
  }
  const flashAt = new Map();
  function twinkle(nowS){
    const m = hooks.mode();
    if (m !== 'explore' && m !== 'home') return;
    people.forEach(P => {
      if (!P.room || !P.info.h) return;
      const r = byKey.get(P.info.h);
      if (!r || r.i !== P.unit) return;   // 자기 방에 있는 ✅ 주민만
      if (nowS - (flashAt.get(r.i) || 0) < 4.6) return;
      flashAt.set(r.i, nowS); complex.flash(r.i, 'lit');
    });
  }

  /* ---------- 3D 캐릭터 (InstancedMesh 3개: 공 · 원뿔 · 그림자) ---------- */
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const sphGeo = new THREE.IcosahedronGeometry(1, 1), coneGeo = new THREE.ConeGeometry(1, 1, 6), shGeo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
  const SPH = new THREE.InstancedMesh(sphGeo, mat, MAX * 16), CONE = new THREE.InstancedMesh(coneGeo, mat, MAX * 4);
  const SHADOW = new THREE.InstancedMesh(shGeo, new THREE.MeshBasicMaterial({ color: C.navy, transparent: true, opacity: .32, depthWrite: false }), MAX);
  [SPH, CONE, SHADOW].forEach(m => { m.count = 0; m.frustumCulled = false; m.renderOrder = 2; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); });
  SPH.setColorAt(0, new THREE.Color()); CONE.setColorAt(0, new THREE.Color());
  const partsCache = new Map();
  function partsOf(a, c){
    const k = a + '|' + c;
    if (partsCache.has(k)) return partsCache.get(k);
    const src = avatarParts(a, c), e = new THREE.Euler(), q = new THREE.Quaternion();
    const mk = ([x, y, z, sx, sy, sz, col, tz = 0, tx = 0]) => ({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(tx, 0, tz)), new THREE.Vector3(sx, sy, sz)), col: new THREE.Color(col) });
    const v = { sph: src.sph.map(mk), cone: src.cone.map(mk) };
    partsCache.set(k, v);
    return v;
  }
  const M = new THREE.Matrix4(), B = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), V = new THREE.Vector3();
  let shown = [];   // 이번에 그린 사람 [{ P, s, top(화면 위치) }]
  const visibleMode = m => m === 'explore' || m === 'home' || m === 'toRoom' || m === 'move' || m === 'street';
  function draw(nowS, dt){
    const mode = hooks.mode();
    const on = enabled && visibleMode(mode) && people.size > 0;
    let moving = false;
    if (!on) { if (SPH.count || CONE.count || SHADOW.count) { SPH.count = CONE.count = SHADOW.count = 0; moving = true; } shown = []; return moving; }
    const sw = mode === 'street' && hooks.street ? hooks.street() : null;   // 🚶 걷는 중: 사람 크기 그대로 · 나를 봐요
    const T = sw ? { x: sw.x, z: sw.z } : rig.controls.target, ppm = rig.pxPerM(), az = sw ? sw.az : rig.state().az;
    const list = [...people.values()].filter(P => !(sw && P.room)).sort((a, b) => Math.hypot(a.to.x - T.x, a.to.z - T.z) - Math.hypot(b.to.x - T.x, b.to.z - T.z)).slice(0, MAX);
    let ns = 0, nc = 0, nd = 0;
    Q.setFromAxisAngle(Y, az);
    shown = [];
    list.forEach(P => {
      const d = P.pos.distanceTo(P.to);
      if (d > .005) { const k = 1 - Math.exp(-dt * 2.4); P.pos.lerp(P.to, k); P.hop += d * k * 7; moving = true; }
      else P.pos.copy(P.to);
      const grow = clamp((nowS - P.born) / .35, 0, 1);
      if (grow < 1) moving = true;
      const pop = grow < 1 ? 1 + Math.sin(grow * Math.PI) * .25 : 1;
      // 화면에서 손가락 하나만큼 (땅 위 캐릭터) · 창문 앞 캐릭터는 층 높이를 크게 넘지 않게
      const s = (sw ? (P.room ? .3 : .34) : P.room ? clamp(22 / ppm, .5, 1.3) : clamp(38 / ppm, .45, 2.8)) * pop * grow;
      const hopY = d > .02 ? Math.abs(Math.sin(P.hop)) * .14 * s : 0;
      V.set(P.pos.x, P.pos.y + hopY, P.pos.z);
      B.compose(V, Q, S.set(s, s, s));
      const parts = partsOf(P.info.a, P.info.c);
      parts.sph.forEach(p => { if (ns >= SPH.instanceMatrix.count) return; M.multiplyMatrices(B, p.m); SPH.setMatrixAt(ns, M); SPH.setColorAt(ns, p.col); ns++; });
      parts.cone.forEach(p => { if (nc >= CONE.instanceMatrix.count) return; M.multiplyMatrices(B, p.m); CONE.setMatrixAt(nc, M); CONE.setColorAt(nc, p.col); nc++; });
      if (!P.room) { M.compose(V.set(P.pos.x, .025, P.pos.z), Q.identity(), S.set(s * .36, 1, s * .3)); SHADOW.setMatrixAt(nd++, M); Q.setFromAxisAngle(Y, az); }
      if (!sw) shown.push({ P, s, top: rig.toScreen(V.set(P.pos.x, P.pos.y + 1.22 * s, P.pos.z)), mid: rig.toScreen(V.set(P.pos.x, P.pos.y + .55 * s, P.pos.z)), at: new THREE.Vector3(P.pos.x, P.pos.y + 1.0 * s, P.pos.z) });
    });
    SPH.count = ns; CONE.count = nc; SHADOW.count = nd;
    SPH.instanceMatrix.needsUpdate = CONE.instanceMatrix.needsUpdate = SHADOW.instanceMatrix.needsUpdate = true;
    if (SPH.instanceColor) SPH.instanceColor.needsUpdate = true;
    if (CONE.instanceColor) CONE.instanceColor.needsUpdate = true;
    return moving;
  }

  /* ---------- 이름표 (둘러보기에서 · 가까울 때만 · 겹치거나 건물 뒤에 있으면 숨겨요) ---------- */
  const box = $('olabels'), pool = new Map(), D = new THREE.Vector3();
  // 이름표 주인이 건물 뒤에 가려졌나? (동 = 동 상자 · 시설 = 몸통 상자) → 가려졌으면 이름표도 숨겨요
  const LR = new THREE.Ray(), LB = new THREE.Box3(), HV = new THREE.Vector3();
  function hidden(at, top){
    const ray = rig.ray(top.x, top.y + 6);
    const far = D.copy(at).sub(ray.origin).dot(ray.direction) - .15;
    const h1 = complex.pick(ray);
    if (h1 && h1.dist < far) return true;
    for (const o of obstacles()) {
      if (o.dong || !(o.h > 0)) continue;
      const c = Math.cos(o.ry), s = Math.sin(o.ry), dx = ray.origin.x - o.x, dz = ray.origin.z - o.z;
      LR.origin.set(dx * c - dz * s, ray.origin.y, dx * s + dz * c);
      LR.direction.set(ray.direction.x * c - ray.direction.z * s, ray.direction.y, ray.direction.x * s + ray.direction.z * c);
      LB.min.set(-o.hw, 0, -o.hd); LB.max.set(o.hw, o.h, o.hd);
      if (LR.intersectBox(LB, HV) && HV.distanceTo(LR.origin) < far) return true;
    }
    return false;
  }
  function labels(){
    const mode = hooks.mode(), ppm = rig.pxPerM(), v = hooks.view();
    const on = enabled && mode === 'explore' && ppm >= 16 && !rig.flying();
    const used = new Set(), taken = [];
    // 시설 이름표(📋 관리사무소 …)와 겹치면 사람 이름표를 빼요 (캐릭터를 직접 눌러도 카드가 열려요)
    if (on) places.list.forEach(p => { if (!(p.lv > 0) || !p.anchor) return; const q = rig.toScreen(p.anchor), w = p.lv === 2 ? 44 + 13 * p.name.length : 32; taken.push([q.x - w / 2 - 3, q.y - 40, q.x + w / 2 + 3, q.y]); });
    const nPlace = taken.length;
    if (on) shown.forEach(({ P, top, at }) => {
      if (taken.length - nPlace >= 14) return;
      const k = P.k, name = P.info.n, vf = !!P.info.h;
      const w = 30 + name.length * 13 + (vf ? 16 : 0), h = 30;
      const r = [top.x - w / 2, top.y - h - 4, top.x + w / 2, top.y - 4];
      if (top.z > 1 || r[0] < v.x0 + 2 || r[2] > v.x1 - 2 || top.y < v.y0 + 30 || top.y > v.y1 - 6) return;   // 화면 밖으로 잘리는 이름표는 빼요
      if (taken.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) return;
      if (hidden(at, top)) return;
      taken.push(r); used.add(k);
      let el = pool.get(k);
      if (!el) { el = document.createElement('button'); el.className = 'olabel'; el.dataset.oprof = k; box.appendChild(el); pool.set(k, el); }
      const html = esc(name) + (vf ? '<i>✅</i>' : '');
      if (el._h !== html) { el.innerHTML = html; el._h = html; el.setAttribute('aria-label', name + ' 프로필'); }
      el.style.transform = 'translate(' + top.x.toFixed(1) + 'px,' + (top.y - 4).toFixed(1) + 'px) translate(-50%,-100%)';
    });
    pool.forEach((el, k) => { if (!used.has(k)) { el.remove(); pool.delete(k); } });
  }

  /* ---------- 매 장면 (main.js frame) → 움직이는 중이면 true ---------- */
  let lastT = 0, lastLabel = 0, animating = false, lastMode = '';
  // cam = 카메라가 움직이는 중 (main.js) · 아무것도 안 바뀌면 그리기를 건너뛰어요
  function tick(t, cam){
    const dt = lastT ? Math.min(.1, t - lastT) : 0; lastT = t;
    const now = performance.now(), m = hooks.mode();
    if (ch) maybeSend(now);
    if (people.size) twinkle(t);
    if (m !== lastMode) { lastMode = m; dirty = true; }
    if (visitLater && !visitBusy()) { visitLater = false; visitors(); }
    if (m === 'room') roomPeople(false);   // 방 무대가 바뀌어도 (옆집·다시 짓기) 다시 세워요
    if (m === 'inside') bldPeople(false);   // 🏢 층을 옮겨도 다시 세워요
    if (!cam && !dirty && !animating && now - lastLabel < 500) return false;
    animating = draw(t, dt);
    if (animating || dirty || cam || now - lastLabel > 120) { labels(); lastLabel = now; }
    if (dirty) { dirty = false; roomLive(); return true; }
    return animating;
  }

  /* ---------- 누르기: 화면 자리 → 가장 가까운 캐릭터 ---------- */
  function pick(x, y){
    let best = null, bd = 1e9;
    shown.forEach(({ P, s, mid }) => {
      const r = Math.max(24, s * rig.pxPerM() * .62), d = Math.hypot(mid.x - x, mid.y - y);
      if (d < r && d < bd) { bd = d; best = P.k; }
    });
    return best;
  }

  /* ---------- 위 띠 칩 · 목록 · 프로필 카드 ---------- */
  function renderChip(){
    const c = $('onChip');
    if (!c) return;
    c.hidden = !enabled;   // 꺼 둔 게 아니면 늘 보여요 (2026-12-08 사용자 요청) · 오래 연결이 안 되면 (무료 동시 접속 한도 등) '다시 연결 중'
    const n = synced ? Math.max(1, total) : 0;
    const slow = !synced && Date.now() - joinAt > 19e3;
    c.innerHTML = synced ? '<span>🟢 <span class="ow">지금 </span><b>' + n.toLocaleString('ko-KR') + '</b><span class="ow">명</span></span>'
      : '<span>' + (slow ? '🟡' : '🟢') + ' <span class="ow">' + (slow ? '다시 연결 중…' : '연결 중…') + '</span></span>';
  }
  const unitOf = h => { const r = h && byKey.get(h); return r ? G.unitName(r.i) : ''; };
  const statusText = P => (P.room && P.info.h && byKey.get(P.info.h) && byKey.get(P.info.h).i === P.unit ? '내 방에 있어요' : MODE_TEXT[P.m.m] || MODE_TEXT.look);
  function row(info, sub, attrs, me){
    const u = unitOf(info.h);
    return '<button class="orow"' + attrs + '>' + avatarSVG(info.a, info.c, 42) + '<div><b>' + esc(info.n) + (me ? ' <span class="ome">나</span>' : '') + '</b>' +
      (info.h ? '<small class="ovf">✅ 주민' + (u ? ' · ' + esc(u) : '') + '</small>' : '') + '</div><span class="ost">' + esc(sub) + '</span></button>';
  }
  let listOpen = false;
  function listHTML(){
    const accts = [...people.values()];
    const meVisible = acct && !acct.hide && !acct.suspended && !acct.flagged;
    const n = Math.max(synced ? total : 0, 1), shownN = accts.length + (meVisible ? 1 : 0), others = Math.max(0, n - shownN);
    let h = '<div id="olist"><div class="unitchip">🟢 지금 접속 중</div><h2>지금 ' + n.toLocaleString('ko-KR') + '명이 단지에 있어요</h2>' +
      '<p class="muted">캐릭터가 보이는 계정 ' + shownN + '명' + (others ? ' · 구경꾼 ' + others + '명 (로그인 안 했거나 위치를 숨겼어요)' : '') + '</p>';
    if (meVisible) h += row({ n: acct.nick, a: acct.animal, c: acct.color, h: st && st.handle, id: acct.id }, MODE_TEXT[hooks.mode() === 'room' ? 'room' : hooks.mode() === 'game' ? 'game' : hooks.mode() === 'inside' ? (hooks.bld && hooks.bld() ? 'bld' : 'shop') : 'look'], ' data-act="acct"', true);
    else if (acct) h += '<div class="onote">📍 ' + (acct.hide ? '내 위치를 숨겨서 나는 숫자에만 세요' : '지금은 내 캐릭터가 다른 사람에게 안 보여요') + '</div>';
    else h += '<div class="onote">👤 로그인하면 내 캐릭터도 단지에 보여요 <button class="btn sm primary" data-act="acct">👤 로그인</button></div>';
    h += accts.length ? accts.sort((a, b) => a.info.n.localeCompare(b.info.n, 'ko')).map(P => row(P.info, statusText(P), ' data-oprof="' + esc(P.k) + '"')).join('')
      : '<p class="cempty">지금은 다른 계정이 안 보여요 · 조금 뒤에 다시 와 보세요</p>';
    return h + '<ul class="notes"><li>누르면 프로필만 볼 수 있어요 (1:1 대화·따라가기는 없어요)</li><li>👤 내 계정 → 📍 내 위치 숨기기로 숫자에만 셀 수 있어요</li></ul><button class="btn ghost" data-close>닫기</button></div>';
  }
  function openList(){ listOpen = true; showSheet('sheet', listHTML(), () => { listOpen = false; }); }
  function refreshList(){
    if (!listOpen) return;
    if (sheetOpen() !== 'sheet' || !$('olist')) { listOpen = false; return; }
    const body = document.querySelector('#sheet .body'), y = $('sheet').scrollTop;
    body.innerHTML = listHTML(); $('sheet').scrollTop = y;
  }
  let card = null;   // { k, info }
  function cardHTML(P, msg = ''){
    const i = P.info, r = i.h && byKey.get(i.h), u = unitOf(i.h);
    return '<div class="pcard">' + avatarSVG(i.a, i.c, 92) + '<h2>' + esc(i.n) + '</h2>' +
      (i.h ? '<div class="pvf">✅ 주민' + (u ? ' · ' + esc(u) : '') + '</div>' : '<div class="pvf off">아직 주민 인증 전</div>') +
      '<p class="muted">' + esc(statusText(P)) + '</p></div>' +
      (msg ? '<p class="verr">' + esc(msg) + '</p>' : '') +
      (r ? '<button class="btn primary big2" data-ovisit="' + esc(i.h) + '">🏠 방 놀러 가기</button>' : '') +
      (acct && hooks.canTrade && hooks.canTrade() ? '<button class="btn" data-otrade="1">🤝 거래 제안</button>' : '') +
      '<div class="vrow"><button class="btn" data-oreport="1">🚩 신고</button><button class="btn" data-oblock="1">🙈 안 보기</button></div>' +
      '<p class="muted center">1:1 대화·친구 추가·따라가기는 없어요</p><button class="btn ghost" data-close>닫기</button>';
  }
  function openProfile(k){
    const P = people.get(k);
    if (!P) { toast('지금은 안 보이는 사람이에요'); return; }
    card = { k, info: P.info, P };
    listOpen = false;
    showSheet('sheet', cardHTML(P));
  }
  function reportHTML(){
    return '<div class="unitchip">🚩 신고 · ' + esc(card.info.n) + '</div><h2>무엇이 이상한가요?</h2>' +
      REPORT_REASONS.map(([k, t]) => '<button class="btn" data-oreason="' + k + '">' + esc(t) + '</button>').join('') +
      '<ul class="notes"><li>서로 다른 ' + 3 + '명이 신고하면 그 사람 캐릭터가 바로 숨겨지고 관리자가 확인해요</li><li>장난 신고는 하지 말아 주세요</li></ul><button class="btn ghost" data-close>취소</button>';
  }
  async function report(reason){
    if (!card) return;
    if (!acct) { closeSheet(true); hooks.openLogin && hooks.openLogin('신고는 로그인한 계정만 할 수 있어요'); return; }
    const c = card;
    showSheet('sheet', '<p class="cempty">신고하는 중…</p>');
    const r = await net.account.report(c.info.id, reason);
    if (!r || (!r.ok && r.err !== 'self')) {
      const e = r && r.err;
      showSheet('sheet', cardHTML(c.P, e === 'rate' ? '오늘은 신고를 너무 많이 했어요 · 내일 다시 해 주세요' : e === 'account' || e === 'login' ? '신고는 로그인한 계정만 할 수 있어요' : '연결이 잠깐 끊겼어요 · 다시 해 주세요'));
      return;
    }
    closeSheet(true);
    if (r.err === 'self') toast('나는 신고할 수 없어요');
    else if (r.dup) toast('이미 신고한 사람이에요');
    else if (r.hidden) { toast('신고했어요 · 이 사람은 이제 안 보여요', 2600); checked.delete(c.k); people.delete(c.k); dirty = true; }
    else toast('신고했어요 · 관리자가 확인할게요 🙏', 2600);
  }
  function click(e){
    const t = e.target.closest('[data-oprof],[data-ovisit],[data-oreport],[data-oblock],[data-oreason],#onChip,[data-ounblock],[data-otrade]');
    if (!t) return false;
    if (t.dataset.otrade) { if (card && hooks.trade) hooks.trade({ pid: card.info.id, nick: card.info.n, animal: card.info.a, color: card.info.c, v: !!card.info.h }); return true; }
    if (t.id === 'onChip') { openList(); return true; }
    if (t.dataset.oprof) { openProfile(t.dataset.oprof); return true; }
    if (t.dataset.ovisit) { const r = byKey.get(t.dataset.ovisit); closeSheet(true); if (r) hooks.openResident(r); return true; }
    if (t.dataset.oreport) { if (!acct) { closeSheet(true); hooks.openLogin && hooks.openLogin('신고는 로그인한 계정만 할 수 있어요'); } else if (card) showSheet('sheet', reportHTML()); return true; }
    if (t.dataset.oreason) { report(t.dataset.oreason); return true; }
    if (t.dataset.oblock) { if (card) { block(card.info); closeSheet(true); toast('🙈 ' + card.info.n + '님을 이제 안 봐요 · 👤 내 계정에서 풀 수 있어요', 3000); } return true; }
    if (t.dataset.ounblock) { unblock(t.dataset.ounblock); hooks.blockedRefresh && hooks.blockedRefresh(); return true; }
    return false;
  }

  /* ---------- 가짜 서버(?mock)용 단지 정보 ---------- */
  const spots = places.list.map(p => ({ x: p.anchor.x, z: p.anchor.z + .9 }));
  const world = {
    spot(){
      if (spots.length && Math.random() < .45) { const s = spots[Math.floor(Math.random() * spots.length)]; return { x: s.x, z: s.z }; }
      const R = complex.Lr || L;
      return { x: R.x + (Math.random() - .5) * R.S * .8, z: R.z + (Math.random() - .5) * R.S * .8 };
    },
    shop: () => { const d = hooks.shop && hooks.shop(); return d ? { x: d.x, z: d.z } : null; },
    park: () => { const p = places.byId('park'); return p ? { x: p.x, z: p.z } : null; },
    homes: () => residents.map(r => ({ i: r.i, h: r.key })),
    win: i => G.winWorld(i),
    myUnit
  };

  return {
    setStatus, tick, pick, click, openList, openProfile, isBlocked, blocked: blockedList, block, unblock,
    people: () => [...people.values()].map(P => P.info),   // 🤝 거래 상대 고르기 (지금 보이는 계정)
    on: () => enabled,
    info: () => ({ enabled, joined: !!ch, total, people: [...people.values()].map(P => ({ k: P.k, n: P.info.n, m: P.m.m, unit: P.unit, x: r2(P.pos.x), z: r2(P.pos.z), s: shown.find(q => q.P === P) ? shown.find(q => q.P === P).mid : null })), sent: lastSent, key }),
    leave
  };
}
