/* 🎮 미니게임 공통 틀 — 시작 카드(규칙 한 줄 + 목표 + 내 최고 기록) → 3, 2, 1 → 게임 → 결과 카드
   결과 카드: 점수 · 최고 기록 경신 · 단계 클리어(→ 다음 단계) · 다시하기 · 친구한테 도전장 보내기.
   3단계까지 다 깨면 결과 카드에 "✈️ 친구에게 보내기" (js/game/stages.js)
   ⏸ 일시정지 (화면을 벗어나거나 메뉴를 눌러도 저절로 멈춰요) · 최고 기록은 이 휴대폰에만 (localStorage)
   🔈 효과음은 처음엔 꺼져 있어요 (js/game/sfx.js)
   게임 모듈: { id, title, emoji, rule, notes, dur, enter(ctx)→Promise, begin(ctx), tick(ctx, t, dt), tap(ctx, x, y), frame(ctx), end(ctx), stats(),
              goalValue(ctx)(목표와 비교할 값, 없으면 점수), onPause(), onResume(), layout(ctx), cleanup() }
   시간은 매 장면 흐른 만큼만 더해요 (멈춘 동안은 안 흘러요) */
import { $, esc, showSheet, closeSheet, store } from './ui.js';
import { sfx } from './sfx.js';
import { STAGES, stageOf, stages } from './stages.js';

const fmt = s => { s = Math.max(0, Math.ceil(s - 1e-6)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const n2 = n => n.toLocaleString('ko-KR');

export function createRunner(host){
  let game = null, state = 'idle', t = 0, cd = 0, last = 0, score = 0, before = null, endAt = 0, shown = null, prevBest = 0, newBest = false, run = 0;
  let result = null;   // 마지막 판 결과 { id, score, value, pass, firstClear, next, all }
  const vs = {};       // 친구 도전장 점수 (게임 id → 점수)
  const el = { time: $('gTime'), timeP: $('gTimeP'), score: $('gScore'), scoreP: $('gScoreP'), count: $('gCount'), snd: $('gSound') };
  const bestOf = g => +store.get('best.' + g.id, 0) || 0;

  const ctx = {
    get score(){ return score; },
    get t(){ return t; },
    get state(){ return state; },
    add(n){ score = Math.max(0, score + n); el.scoreP.classList.remove('pop', 'down'); void el.scoreP.offsetWidth; el.scoreP.classList.add(n >= 0 ? 'pop' : 'down'); hud(); },
    sfx: name => sfx.play(name),
    // 시간 전에 끝내기 (고양이를 다 찾았을 때)
    finish(){ if (state === 'play') finish(performance.now() / 1000); }
  };

  function setCount(s, kind = ''){
    if (s === shown) return;
    shown = s;
    el.count.textContent = s;
    el.count.className = kind;
    if (s) { void el.count.offsetWidth; el.count.classList.add('go'); sfx.play(kind === 'start' ? 'go' : kind === 'end' ? 'end' : 'tick'); }
  }
  function hud(){
    const left = game ? game.dur - t : 0;
    el.time.textContent = fmt(left);
    el.timeP.classList.toggle('low', state === 'play' && left <= 10);
    el.score.textContent = n2(score);
  }
  function soundBtn(){
    const on = sfx.on;
    if (el.snd) { el.snd.textContent = on ? '🔊' : '🔈'; el.snd.classList.toggle('off', !on); el.snd.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기'); }
    document.querySelectorAll('[data-act=gSound]').forEach(b => { if (b !== el.snd) b.textContent = on ? '🔊 소리 켜짐' : '🔈 소리 켜기'; });
  }
  function toggleSound(){ sfx.toggle(); soundBtn(); }

  /* ---------- 카드 ---------- */
  const stageChip = st => st ? '<div class="unitchip">' + st.no + '단계' + (stages.cleared(st.id) ? ' · ✅ 클리어' : '') + '</div>' : '';
  function goalBox(g){
    const st = stageOf(g.id); if (!st) return '';
    const nx = STAGES[st.no];
    return '<div class="goalbox">🎯 클리어 목표 · <em>' + esc(st.goalText) + '</em>' +
      '<small>' + (nx ? '깨면 ' + nx.no + '단계 ' + nx.emoji + ' ' + esc(nx.title) + '가 열려요' : '마지막 단계예요 · 깨면 단지 미션 완료!') + '</small></div>';
  }
  function introHTML(g){
    const b = bestOf(g), st = stageOf(g.id), v = vs[g.id];
    return '<div class="gcard">' + stageChip(st) + '<div class="gemoji">' + g.emoji + '</div><h2>' + esc(g.title) + '</h2>' +
      '<p class="big">' + g.rule + '</p>' +
      (g.notes ? '<ul class="notes">' + g.notes.map(x => '<li>' + x + '</li>').join('') + '</ul>' : '') +
      goalBox(g) +
      (v ? '<div class="vsline">⚔️ 친구 기록 <b>' + n2(v) + '점</b>에 도전!</div>' : '') +
      '<div class="bestline">' + (b ? '🏆 내 최고 기록 <b>' + n2(b) + '점</b>' : '첫 도전이에요! 행운을 빌어요 🍀') + '</div>' +
      '<button class="btn primary" data-act="gStart" data-game="' + g.id + '">▶ 시작</button>' +
      '<button class="btn sm2" data-act="gSound">' + (sfx.on ? '🔊 소리 켜짐' : '🔈 소리 켜기') + '</button>' +
      '<button class="btn ghost" data-close>닫기</button></div>';
  }
  function pauseHTML(){
    return '<div class="gcard"><h2>⏸ 잠깐 멈췄어요</h2>' +
      '<p class="big">남은 시간 <em>' + fmt(game.dur - t) + '</em> · 지금 <em>' + n2(score) + '점</em></p>' +
      '<button class="btn primary" data-act="gResume">▶ 계속하기</button>' +
      '<button class="btn" data-act="gRestart">🔁 처음부터</button>' +
      '<button class="btn sm2" data-act="gSound">' + (sfx.on ? '🔊 소리 켜짐' : '🔈 소리 켜기') + '</button>' +
      '<button class="btn ghost" data-act="gExit">그만하기</button></div>';
  }
  function resultHTML(){
    const st = game.stats ? game.stats() : [], R = result, S = stageOf(game.id), v = vs[game.id];
    const badge = newBest ? '<div class="rbest new">🏆 ' + (prevBest ? '최고 기록 경신! <small>(전 기록 ' + n2(prevBest) + '점)</small>' : '첫 기록이에요!') + '</div>'
      : '<div class="rbest">내 최고 기록 ' + n2(Math.max(prevBest, score)) + '점</div>';
    let goal = '', main = '', rest = '';
    if (S) {
      if (R.pass) {
        if (R.all) goal = '<div class="finalbox"><div class="fb1">🏆 단지 미션 <em>3단계 모두 클리어!</em></div><div class="fb2">택배 · 분리수거 · 길고양이까지 다 해낸<br>' + esc(host.name || '랜선아파트') + ' 명예 주민이에요</div>' +
          '<div class="fstamps">' + STAGES.map(s => '<span>' + s.emoji + '<small>' + s.no + '단계</small></span>').join('') + '</div></div>';
        else if (R.next) goal = '<div class="goalbox ok">✅ ' + S.no + '단계 클리어!<small>' + (R.next.no === S.no + 1 ? '다음 단계가 열렸어요 → ' : '남은 단계 → ') + R.next.no + '단계 ' + R.next.emoji + ' ' + esc(R.next.title) + '</small></div>';
      } else {
        const left = S.goal - R.value;
        goal = '<div class="goalbox no">🎯 목표까지 <em>' + n2(left) + S.unit + '</em> 남았어요<small>' + esc(S.goalText) + ' · 한 번 더 해 봐요!</small></div>';
      }
    }
    if (v) goal += '<div class="vsline">' + (score > v ? '⚔️ 친구 기록 ' + n2(v) + '점을 <b>이겼어요!</b>' : '⚔️ 친구 기록 ' + n2(v) + '점까지 <b>' + n2(v - score + 1) + '점</b>') + '</div>';
    if (R.all) main = '<button class="btn primary big2" data-act="shareGame">✈️ 친구에게 보내기</button>';
    else if (R.pass && R.next) main = '<button class="btn primary" data-act="gNext" data-game="' + R.next.id + '">▶ ' + R.next.no + '단계: ' + R.next.emoji + ' ' + esc(R.next.title) + '</button>';
    else main = '<button class="btn primary" data-act="gReplay">🔁 ' + (S && !R.pass ? '다시 도전' : '다시하기') + '</button>';
    if (R.all || (R.pass && R.next)) rest += '<button class="btn" data-act="gReplay">🔁 다시하기</button>';
    rest += '<button class="btn" data-act="gChallenge">⚔️ 친구한테 도전장 보내기</button>';
    return '<div class="gcard">' + (S ? '<div class="unitchip">' + S.no + '단계 · ' + S.emoji + ' ' + esc(S.title) + '</div>' : '') +
      '<h2>' + (R.pass ? '🎉 ' + S.no + '단계 클리어!' : esc(game.title) + ' 끝!') + '</h2>' +
      '<div class="rscore"><b>' + n2(score) + '</b>점</div>' + badge + coinSlot +
      (st.length ? '<div class="rstats">' + st.map(([k, v2]) => '<span>' + esc(k) + '<b>' + esc(v2) + '</b></span>').join('') + '</div>' : '') +
      goal + main + rest +
      '<button class="btn ghost" data-act="gExit">단지로 돌아가기</button></div>';
  }

  /* ---------- 흐름 ---------- */
  function intro(g){ showSheet('sheet', introHTML(g)); }
  let coinSlot = '', coinP = null;
  async function start(g){
    closeSheet(true);
    if (game && game.cleanup) game.cleanup();
    game = g; state = 'enter'; t = 0; cd = 0; score = 0; last = 0; newBest = false; result = null;
    const my = ++run;
    setCount('');
    soundBtn();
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
    const S = stageOf(game.id), value = game.goalValue ? game.goalValue(ctx) : score;
    const pass = !!S && stages.passed(game.id, value);
    const firstClear = pass && stages.markClear(game.id);
    const next = S ? (STAGES.slice(S.no).find(s => !stages.cleared(s.id)) || STAGES.find(s => !stages.cleared(s.id)) || null) : null;
    result = { id: game.id, score, value, pass, firstClear, next, all: pass && stages.allClear() };
    coinSlot = host.coinSlot ? host.coinSlot(game.id, score) : '';   // 🪙 "코인 받는 중…" · 구경꾼은 "로그인하면 +N🪙"
    coinP = host.coinFinish ? host.coinFinish(game.id, score) : null;
  }
  function showResult(){
    state = 'result';
    setCount('');
    if (result && result.pass) sfx.play('clear');
    showSheet('sheet', resultHTML(), () => { if (state === 'result') exit(); });   // 바깥을 눌러 닫으면 단지로
    if (host.onResult) host.onResult(result);
    const p = coinP, g = game; coinP = null;
    if (p) p.then(r => { const el = $('gCoin'); if (el && host.coinHTML) el.outerHTML = host.coinHTML(g.id, r) || ''; if (r && r.got > 0) sfx.play('ding'); }).catch(() => {});
  }
  function pause(){
    if (state !== 'count' && state !== 'play') return false;
    before = state; state = 'pause';
    setCount('');
    if (game.onPause) game.onPause(ctx);
    showSheet('sheet', pauseHTML(), () => resume());   // 바깥을 눌러 닫으면 이어서
    return true;
  }
  function resume(){
    if (state !== 'pause') return;
    state = before; last = 0;
    closeSheet(true);
    if (game.onResume) game.onResume(ctx);
  }
  function restart(){ if (game) start(game); }
  // opts.stay = true → 카메라를 단지로 돌리지 않아요 (다음 단계로 바로 갈 때)
  function exit(opts = {}){
    if (!game) return;
    run++;
    const g = game;
    closeSheet(true);
    state = 'idle'; game = null;
    setCount('');
    if (g.cleanup) g.cleanup();
    host.leave(g, opts);
  }

  // 매 장면 (main.js가 게임 중에 불러요)
  function tick(now){
    if (!game) return false;
    const dt = last ? Math.min(.1, now - last) : 0; last = now;
    if (state === 'count') {
      cd += dt;
      const k = Math.floor(cd / .8);
      setCount(k < 3 ? String(3 - k) : '');
      if (cd >= 2.4) { state = 'play'; t = 0; game.begin(ctx); if (host.coinStart) host.coinStart(game.id); }   // 🪙 코인 판 시작 (로그인했을 때만)
    } else if (state === 'play') {
      t = Math.min(game.dur, t + dt);
      setCount(t < .7 ? '시작!' : '', 'start');
      game.tick(ctx, t, dt);
      if (state === 'play' && t >= game.dur) finish(now);
    } else if (state === 'over' && now - endAt > 1.3) showResult();
    if (game && game.frame) game.frame(ctx);
    hud();
    return true;
  }
  function tap(x, y){ if (state === 'play' && game) game.tap(ctx, x, y); }
  function layout(){ if (game && game.layout) game.layout(ctx); }

  return { intro, introHTML, start, pause, resume, restart, exit, tick, tap, layout, toggleSound, soundBtn,
    setVs(id, v){ if (v > 0) vs[id] = Math.round(v); },
    result: () => result,
    state: () => state, game: () => game, playing: () => state === 'count' || state === 'play', ctx };
}
