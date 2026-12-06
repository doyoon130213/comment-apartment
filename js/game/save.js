/* ☁️ 게임 기록 서버 저장 — 로그인(익명이 아닌 Supabase 계정)했을 때만 켜져요
   · 저장: 미니게임 최고 점수 · 단지 미션 클리어 · 오늘의 간식 뽑기 (js/save-data.js)
   · 이 기기(localStorage)는 그대로 쓰고, 서버(saves 표 · save_sync 함수)와 합쳐요 → 다른 폰·인스타 앱·사파리에서 같은 계정으로 로그인하면 이어져요
   · 익명 로그인(기기마다 한 사람 · 인증·수다용)은 서버에 안 올려요. 로그인 안 하면 지금처럼 이 휴대폰에만
   · 처음 로그인하면 그동안 이 기기에서 한 기록도 계정에 합쳐요. 다른 계정으로 바꾸면 그 계정 기록으로 바꿔요
   · 로그아웃하면 이 기기에서 계정 기록을 비워요 (같은 폰을 같이 쓰는 경우) · 다시 로그인하면 돌아와요
   로그인 기능은 net.client() (같은 Supabase 클라이언트 · storageKey 'lanseon.auth')로 로그인하면 여기서 저절로 알아채요 (onAuthStateChange) */
import { cleanSave, mergeSave, sameSave, emptySave, readSave, writeSave, SAVE_KEYS } from '../save-data.js';

const OWNER = 'save.uid';   // 이 기기 기록이 어느 계정 것인지

// 저장된 로그인이 익명이 아닌 계정인지 (supabase-js 를 미리 불러올지 정해요 · 첫 로딩을 느리게 하지 않게)
export function storedAccount(){
  try {
    const raw = localStorage.getItem('lanseon.auth');
    if (!raw) return false;
    const s = JSON.parse(raw), u = s && (s.user || (s.currentSession && s.currentSession.user));
    return !(u && u.is_anonymous === true);
  } catch (e) { return false; }
}

export function createCloudSave({ net, store, onChange = () => {}, delay = 1200, retry = 5000, warm = storedAccount }){
  if (!net || !net.onAuth || !net.saveSync) return null;
  let user = null, busy = false, again = false, timer = 0, applying = false, lastOk = 0, stopped = false, fails = 0;
  const active = () => !!(user && user.id && user.is_anonymous !== true);
  const schedule = ms => { clearTimeout(timer); if (!stopped) timer = setTimeout(sync, ms); };
  // 서버가 잠깐 안 되면 5초 · 10초 · 15초 뒤에 다시, 그래도 안 되면 다음 기록이 생기거나 화면으로 돌아올 때
  const retryLater = () => { fails++; if (fails <= 3) schedule(retry * fails); };
  const apply = j => { applying = true; try { writeSave(store, j); } finally { applying = false; } };

  async function sync(){
    if (!active() || stopped) return;
    if (busy) { again = true; return; }
    busy = true; again = false;
    const uid = user.id;
    try {
      const owner = store.get(OWNER, null);
      const mine = owner == null || owner === uid;        // 손님 기록이거나 이 계정 기록이면 합쳐요
      const r = await net.saveSync(mine ? readSave(store) : cleanSave({}));
      if (!active() || user.id !== uid) return;            // 그새 로그아웃 · 다른 계정
      if (!r || r.ok === false) { if (!r || r.err === 'slow' || r.err === 'net') retryLater(); return; }
      fails = 0;
      const server = cleanSave(r.data), before = readSave(store);
      const now = mine ? mergeSave(server, readSave(store)) : server;   // 기다리는 동안 생긴 기록도 살려요
      const changed = !sameSave(before, now);
      if (changed) apply(now);
      store.set(OWNER, uid);
      lastOk = Date.now();
      if (!sameSave(now, server)) again = true;          // 서버보다 앞선 기록이 있으면 한 번 더 올려요
      if (changed || owner !== uid) onChange({ kind: owner === uid ? 'update' : owner == null ? 'joined' : 'switched', changed, empty: emptySave(now) });
    } catch (e) { retryLater(); }
    finally { busy = false; if (again) { again = false; schedule(delay); } }
  }

  function onAuth(event, u){
    const prev = user;
    user = u || null;
    if (!u) {
      // 로그아웃: 이 기기가 계정 기록을 보여 주고 있었으면 비워요 (손님 기록이었으면 그대로)
      if (store.get(OWNER, null)) { clearTimeout(timer); apply({}); store.set(OWNER, null); onChange({ kind: 'out', changed: true }); }
      return;
    }
    if (u.is_anonymous === true) return;                    // 익명은 서버에 안 올려요
    if (!prev || prev.id !== u.id || event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED') { fails = 0; sync(); }
  }

  // onAuthStateChange 안에서 바로 서버를 부르면 supabase-js 가 멈출 수 있어서 한 박자 뒤에
  const unAuth = net.onAuth((event, u) => setTimeout(() => onAuth(event, u), 0));
  const unWatch = store.watch ? store.watch(k => { if (!applying && SAVE_KEYS(k) && active()) { fails = 0; schedule(delay); } }) : () => {};
  const onVis = () => { if (!document.hidden && active() && Date.now() - lastOk > 30e3) sync(); };   // 다른 폰에서 한 기록 받아오기
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
  // 지난번에 로그인해 둔 계정이 있으면 조금 뒤에 확인 (INITIAL_SESSION)
  if (warm()) setTimeout(() => { if (!stopped && net.client) net.client().catch(() => {}); }, 1500);

  return {
    active,
    user: () => (active() ? { id: user.id } : null),
    sync: () => sync(),
    stop(){ stopped = true; clearTimeout(timer); unAuth && unAuth(); unWatch && unWatch(); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis); }
  };
}
