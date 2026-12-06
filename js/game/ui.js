/* 🧰 게임 화면 도구 — 글자 맞추기 · 알림 · 아래/위 창 · 공유(링크 복사) · 기록 저장 */

export const $ = id => document.getElementById(id);
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// 한 줄 글자를 자르지 않고, 넘치면 글자 크기를 줄여요 (아이디는 절대 자르지 않아요)
export function fitText(node, maxPx, minPx = 11){
  node.style.fontSize = maxPx + 'px';
  const box = node.clientWidth, w = node.scrollWidth;
  if (box && w > box) node.style.fontSize = Math.max(minPx, Math.floor(maxPx * box / w * 10) / 10) + 'px';
}

// 잠깐 떴다 사라지는 알림
let toastTimer = 0;
export function toast(msg, ms = 2200){
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), ms);
}

// 창 (아래에서 올라오는 창 · 위에서 내려오는 검색창). 한 번에 하나만 열려요
let openSheet = null, onSheetClose = null;
export function showSheet(id, html, onClose){
  closeSheet();
  const el = $(id);
  if (html != null) el.querySelector('.body').innerHTML = html;
  el.classList.add('on');
  el.setAttribute('aria-hidden', 'false');
  $('veil').classList.add('on');
  openSheet = id; onSheetClose = onClose || null;
  return el;
}
// silent = true → 닫을 때 부르는 함수(onClose)를 건너뛰어요 (다음 창으로 바로 넘어갈 때)
export function closeSheet(silent){
  if (!openSheet) return;
  const el = $(openSheet), cb = onSheetClose;
  el.classList.remove('on');
  el.setAttribute('aria-hidden', 'true');
  $('veil').classList.remove('on');
  openSheet = null; onSheetClose = null;
  if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur();
  if (cb && silent !== true) cb();
}
export const sheetOpen = () => openSheet;

// 링크 복사 (인스타 앱 안의 브라우저처럼 공유창이 막힌 곳에서도 되게 — 안 되면 직접 복사할 수 있게 보여줘요)
function copyOld(text){
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  document.body.appendChild(ta);
  ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  return ok;
}
export async function copyLink(url){
  if (copyOld(url)) { toast('복사됐어요'); return true; }
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(url); toast('복사됐어요'); return true; }
  } catch (e) { /* 아래에서 직접 복사 */ }
  showSheet('sheet', '<h2>링크를 길게 눌러 복사해 주세요</h2><input class="linkbox" readonly value="' + esc(url) + '"><button class="btn ghost" data-close>닫기</button>');
  const box = document.querySelector('#sheet .linkbox');
  if (box) { box.focus(); box.select(); }
  return false;
}
// 공유: 공유창이 되면 공유창, 안 되면 링크 복사 + "복사됐어요"
export async function shareLink(url, title, text){
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  }
  return (await copyLink(url)) ? 'copied' : 'manual';
}

// 이 휴대폰에 남는 기록 (막혀 있으면 조용히 넘어가요) · 로그인했으면 js/game/save.js 가 watch 로 보고 서버에도 올려요
const watchers = new Set();
export const store = {
  get(key, def = null){ try { const v = localStorage.getItem('lanseon.' + key); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(key, val){
    try { localStorage.setItem('lanseon.' + key, JSON.stringify(val)); } catch (e) { /* 저장이 막힌 브라우저 */ }
    watchers.forEach(f => { try { f(key, val); } catch (e) { /* */ } });
  },
  watch(fn){ watchers.add(fn); return () => watchers.delete(fn); }
};
