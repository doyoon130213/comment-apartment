/* 🎹 악기 화면 — 방의 피아노·드럼을 누르면 아래에 건반(패드)이 떠서 직접 칠 수 있어요 (2026-12-08 사용자 요청 '피아노는 칠 수 있게')
   · 소리는 sfx.note (Web Audio로 만든 소리 · 파일 없음) · 꺼져 있으면 처음 누를 때 켜요
   · 피아노: 흰 건반 10개(도~미) + 검은 건반 · ◀ ▶ 옥타브 · PC 키보드 A S D F … / W E T Y U · 🎵 '작은 별' 자동 연주
   · 드럼: 킥·스네어·하이햇·심벌·탐 패드 (PC 키보드 1~5)
   · onNote(i) → 3D 피아노 위로 음표가 떠요 */
import { sfx } from './sfx.js';

const NAMES = ['도', '레', '미', '파', '솔', '라', '시'];
const WHITE = [0, 2, 4, 5, 7, 9, 11];          // 한 옥타브 흰 건반 (반음 수)
const BLACK = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]];   // [반음, 왼쪽 흰 건반 번호]
const KEYS_W = 'asdfghjkl;';
const KEYS_B = { w: 1, e: 3, t: 6, y: 8, u: 10, o: 13, p: 15 };
const freq = semi => 261.63 * Math.pow(2, semi / 12);   // 0 = 가운데 도 (C4)
// 작은 별 (오래된 동요 · 반음 수 · 박자)
const TWINKLE = [[0, 1], [0, 1], [7, 1], [7, 1], [9, 1], [9, 1], [7, 2], [5, 1], [5, 1], [4, 1], [4, 1], [2, 1], [2, 1], [0, 2]];
const PADS = [
  { id: 'kick', emoji: '🥁', name: '쿵', key: '1' }, { id: 'snare', emoji: '🪘', name: '탁', key: '2' },
  { id: 'hat', emoji: '🔔', name: '칙', key: '3' }, { id: 'crash', emoji: '💥', name: '쨍', key: '4' }, { id: 'tom', emoji: '🥁', name: '둥', key: '5', f: 180 }
];

let cur = null;
export const pianoOpen = () => !!cur;
export function closePiano(){ if (cur) cur(); }

export function openPiano({ kind = 'piano', title = '피아노', onNote, onClose } = {}){
  closePiano();
  const box = document.createElement('div');
  box.className = 'piano' + (kind === 'drum' ? ' drum' : '');
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title + ' 치기');
  let oct = 0, timers = [];
  const head = '<div class="pihead"><b>' + (kind === 'drum' ? '🥁 ' : '🎹 ') + title + '</b>' +
    (kind === 'drum' ? '' : '<button type="button" class="pibtn" data-oct="-1" aria-label="낮은 소리로">◀</button><span class="pioct">가운데</span><button type="button" class="pibtn" data-oct="1" aria-label="높은 소리로">▶</button><button type="button" class="pibtn song" data-song="1" aria-label="작은 별 연주하기">🎵 연주</button>') +
    '<button type="button" class="pibtn pix" data-pclose="1" aria-label="닫기">✕</button></div>';
  if (kind === 'drum') {
    box.innerHTML = head + '<div class="pads">' + PADS.map((p, i) => '<button type="button" class="pad" data-pad="' + i + '"><i>' + p.emoji + '</i><span>' + p.name + '</span></button>').join('') + '</div>';
  } else {
    let w = '', b = '';
    for (let i = 0; i < 10; i++) { const o = Math.floor(i / 7), s = WHITE[i % 7] + 12 * o; w += '<button type="button" class="wk" data-s="' + s + '"><span>' + NAMES[i % 7] + '</span></button>'; }
    [0, 12].forEach(o => BLACK.forEach(([s, wi]) => { const at = wi + (o ? 7 : 0); if (at + 1 >= 10) return; b += '<button type="button" class="bk" data-s="' + (s + o) + '" style="left:calc(' + ((at + 1) * 10) + '% - 3.4%)"></button>'; }));
    box.innerHTML = head + '<div class="keys">' + w + b + '</div><p class="pihint">건반을 눌러 보세요 · 여러 손가락도 돼요</p>';
  }
  document.body.appendChild(box);
  document.body.classList.add('pianoon');
  const octLbl = box.querySelector('.pioct');
  const flash = el => { el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 160); };
  function hit(el){
    if (!sfx.wake()) return;
    if (el.dataset.pad != null) { const p = PADS[+el.dataset.pad]; sfx.note(p.f || 0, p.id); flash(el); onNote && onNote(+el.dataset.pad); return; }
    const s = +el.dataset.s + oct * 12;
    sfx.note(freq(s)); flash(el); onNote && onNote(s);
  }
  box.addEventListener('pointerdown', e => {
    const k = e.target.closest('.wk,.bk,.pad');
    if (k) { e.preventDefault(); hit(k); }
  });
  box.addEventListener('click', e => {
    e.stopPropagation();
    if (e.target.closest('[data-pclose]')) { close(); return; }
    const ob = e.target.closest('[data-oct]');
    if (ob) { oct = Math.max(-1, Math.min(1, oct + +ob.dataset.oct)); octLbl.textContent = oct < 0 ? '낮은 소리' : oct > 0 ? '높은 소리' : '가운데'; return; }
    if (e.target.closest('[data-song]')) playSong();
  });
  // 🎵 작은 별: 건반이 차례로 눌려요
  function playSong(){
    timers.forEach(clearTimeout); timers = [];
    if (!sfx.wake()) return;
    let t = 0;
    TWINKLE.forEach(([s, beat]) => {
      timers.push(setTimeout(() => { const el = box.querySelector('[data-s="' + s + '"]'); if (el) hit(el); }, t));
      t += beat * 380;
    });
  }
  const keyOf = e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return null;
    const k = e.key.toLowerCase();
    if (kind === 'drum') { const i = PADS.findIndex(p => p.key === k); return i >= 0 ? box.querySelector('[data-pad="' + i + '"]') : null; }
    const wi = KEYS_W.indexOf(k);
    if (wi >= 0) return box.querySelectorAll('.wk')[wi];
    if (KEYS_B[k] != null) return box.querySelector('.bk[data-s="' + KEYS_B[k] + '"]');
    return null;
  };
  const onKey = e => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    const el = keyOf(e); if (el) { e.preventDefault(); e.stopPropagation(); hit(el); }
  };
  window.addEventListener('keydown', onKey, true);
  function close(){
    if (cur !== close) return;
    cur = null; timers.forEach(clearTimeout);
    window.removeEventListener('keydown', onKey, true);
    box.remove(); document.body.classList.remove('pianoon');
    onClose && onClose();
  }
  cur = close;
  return close;
}
