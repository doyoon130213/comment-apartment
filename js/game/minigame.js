/* 🎮 미니게임 공통 틀 — 시작 카드(규칙 한 줄 + 내 최고 기록) → 3, 2, 1 → 게임 → 결과 카드(점수 · 최고 기록 경신 · 다시하기)
   ⏸ 일시정지 (화면을 벗어나거나 메뉴를 눌러도 저절로 멈춰요) · 최고 기록은 이 휴대폰에만 (localStorage)
   게임 모듈: { id, title, emoji, rule, notes, dur, enter(ctx)→Promise, begin(ctx), tick(ctx, t, dt), tap(ctx, x, y), frame(ctx), end(ctx), stats(), layout(ctx), cleanup() }
   시간은 매 장면 흐른 만큼만 더해요 (멈춘 동안은 안 흘러요) */
import { $, esc, showSheet, closeSheet, store } from './ui.js';

const fmt = s => { s = Math.max(0, Math.ceil(s - 1e-6)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const n2 = n => n.toLocaleString('ko-KR');

export function createRunner(host){
  let game = null, state = 'idle', t = 0, cd = 0, last = 0, score = 0, before = null, endAt = 0, shown = null, prevBest = 0, newBest = false, run = 0;
  const el = { time: $('gTime'), timeP: $('gTimeP'), score: $('gScore'), scoreP: $('gScoreP'), count: $('gCount') };
  const bestOf = g => +store.get('best.' + g.id, 0) || 0;

  const ctx = {
    get score(){ return score; },
    get t(){ return t; },
    get state(){ return state; },
    add(n){ score = Math.max(0, score + n); el.scoreP.classList.remove('pop', 'down'); void el.scoreP.offsetWidth; el.scoreP.classList.add(n >= 0 ? 'pop' : 'down'); hud(); }
  };

  function setCount(s, kind = ''){
    if (s === shown) return;
    shown = s;
    el.count.textContent = s;
    el.count.className = kind;
    if (s) { void el.count.offsetWidth; el.count.classList.add('go'); }
  }
  function hud(){
    const left = game ? game.dur - t : 0;
    el.time.textContent = fmt(left);
    el.timeP.classList.toggle('low', state === 'play' && left <= 10);
    el.score.textContent = n2(score);
  }

  /* ---------- 카드 ---------- */
  function introHTML(g){
    const b = bestOf(g);
    return '<div class="gcard"><div class="gemoji">' + g.emoji + '</div><h2>' + esc(g.title) + '</h2>' +
      '<p class="big">' + g.rule + '</p>' +
      (g.notes ? '<ul class="notes">' + g.notes.map(x => '<li>' + x + '</li>').join('') + '</ul>' : '') +
      '<div class="bestline">' + (b ? '🏆 내 최고 기록 <b>' + n2(b) + '점</b>' : '첫 도전이에요! 행운을 빌어요 🍀') + '</div>' +
      '<button class="btn primary" data-act="gStart" data-game="' + g.id + '">▶ 시작</button>' +
      '<button class="btn ghost" data-close>닫기</button></div>';
  }
  function pauseHTML(){
    return '<div class="gcard"><h2>⏸ 잠깐 멈췄어요</h2>' +
      '<p class="big">남은 시간 <em>' + fmt(game.dur - t) + '</em> · 지금 <em>' + n2(score) + '점</em></p>' +
      '<button class="btn primary" data-act="gResume">▶ 계속하기</button>' +
      '<button class="btn" data-act="gRestart">🔁 처음부터</button>' +
      '<button class="btn ghost" data-act="gExit">그만하기</button></div>';
  }
  function resultHTML(){
    const st = game.stats ? game.stats() : [];
    const badge = newBest ? '<div class="rbest new">🏆 ' + (prevBest ? '최고 기록 경신! <small>(전 기록 ' + n2(prevBest) + '점)</small>' : '첫 기록이에요!') + '</div>'
      : '<div class="rbest">내 최고 기록 ' + n2(Math.max(prevBest, score)) + '점</div>';
    return '<div class="gcard"><div class="gemoji">' + game.emoji + '</div><h2>' + esc(game.title) + ' 끝!</h2>' +
      '<div class="rscore"><b>' + n2(score) + '</b>점</div>' + badge +
      (st.length ? '<div class="rstats">' + st.map(([k, v]) => '<span>' + esc(k) + '<b>' + esc(v) + '</b></span>').join('') + '</div>' : '') +
      '<button class="btn primary" data-act="gReplay">🔁 다시하기</button>' +
      '<button class="btn ghost" data-act="gExit">단지로 돌아가기</button></div>';
  }

  /* ---------- 흐름 ---------- */
  function intro(g){ showSheet('sheet', introHTML(g)); }
  async function start(g){
    closeSheet(true);
    if (game && game !== g && game.cleanup) game.cleanup();
    game = g; state = 'enter'; t = 0; cd = 0; score = 0; last = 0; newBest = false;
    const my = ++run;
    setCount('');
    hud();
    await g.enter(ctx);
    if (my !== run || state !== 'enter') return;
    state = 'count'; last = 0;
  }
  function finish(now){
    state = 'over'; endAt = now;
    game.end(ctx);
    setCount('끝!', 'end');
    prevBest = bestOf(game);
    newBest = score > prevBest;
    if (newBest) store.set('best.' + game.id, score);
  }
  function showResult(){
    state = 'result';
    setCount('');
    showSheet('sheet', resultHTML(), () => { if (state === 'result') exit(); });   // 바깥을 눌러 닫으면 단지로
  }
  function pause(){
    if (state !== 'count' && state !== 'play') return false;
    before = state; state = 'pause';
    setCount('');
    showSheet('sheet', pauseHTML(), () => resume());   // 바깥을 눌러 닫으면 이어서
    return true;
  }
  function resume(){
    if (state !== 'pause') return;
    state = before; last = 0;
    closeSheet(true);
  }
  function restart(){ if (game) start(game); }
  function exit(){
    if (!game) return;
    run++;
    const g = game;
    closeSheet(true);
    state = 'idle'; game = null;
    setCount('');
    if (g.cleanup) g.cleanup();
    host.leave(g);
  }

  // 매 장면 (main.js가 게임 중에 불러요)
  function tick(now){
    if (!game) return false;
    const dt = last ? Math.min(.1, now - last) : 0; last = now;
    if (state === 'count') {
      cd += dt;
      const k = Math.floor(cd / .8);
      setCount(k < 3 ? String(3 - k) : '');
      if (cd >= 2.4) { state = 'play'; t = 0; game.begin(ctx); }
    } else if (state === 'play') {
      t = Math.min(game.dur, t + dt);
      setCount(t < .7 ? '시작!' : '', 'start');
      game.tick(ctx, t, dt);
      if (t >= game.dur) finish(now);
    } else if (state === 'over' && now - endAt > 1.3) showResult();
    if (game && game.frame) game.frame(ctx);
    hud();
    return true;
  }
  function tap(x, y){ if (state === 'play' && game) game.tap(ctx, x, y); }
  function layout(){ if (game && game.layout) game.layout(ctx); }

  return { intro, introHTML, start, pause, resume, restart, exit, tick, tap, layout, state: () => state, game: () => game, playing: () => state === 'count' || state === 'play', ctx };
}
