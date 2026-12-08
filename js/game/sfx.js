/* 🔈 효과음 — Web Audio로 직접 만든 짧은 소리만 써요 (소리 파일 없음).
   뽁(pop) · 딩(ding) · 실패음(fail) · 3·2·1(tick) · 시작(go) · 끝(end) · 클리어(clear) · 가게 문 딩동(chime) · 코인(coin) · 슬롯 릴(reel) · 대박(jackpot)
   처음엔 꺼져 있어요. 🔈 버튼을 누르면 켜져요 (누르는 순간에 소리 장치를 만들어야 아이폰·인스타 앱에서도 나와요) */

let ac = null, master = null, on = false;

function ensure(){
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    ac = new AC();
    master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
    return true;
  } catch (e) { ac = null; return false; }
}

// 소리 한 조각: 주파수가 f0 → f1 로 미끄러지고, 금방 작아져요
function tone(f0, f1, dur, { type = 'sine', vol = .5, at = 0, attack = .005 } = {}){
  const t0 = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + .02);
}

const SOUNDS = {
  pop(){ tone(720, 180, .09, { vol: .55 }); },
  ding(){ tone(1318, 1318, .42, { vol: .32 }); tone(1975, 1975, .3, { vol: .14, at: .01 }); },
  fail(){ tone(240, 150, .22, { type: 'square', vol: .12 }); tone(180, 110, .26, { type: 'square', vol: .1, at: .08 }); },
  tick(){ tone(880, 880, .07, { vol: .22 }); },
  go(){ tone(1046, 1046, .1, { vol: .25 }); tone(1568, 1568, .22, { vol: .25, at: .09 }); },
  end(){ tone(784, 523, .35, { type: 'triangle', vol: .3 }); },
  clear(){ [523, 659, 784, 1046].forEach((f, k) => tone(f, f, .32, { type: 'triangle', vol: .28, at: k * .1 })); },
  chime(){ tone(1319, 1319, .55, { vol: .24 }); tone(2637, 2637, .25, { vol: .05 }); tone(1047, 1047, .8, { vol: .24, at: .3 }); tone(2093, 2093, .3, { vol: .05, at: .3 }); },
  coin(){ tone(988, 988, .08, { vol: .24 }); tone(1319, 1319, .34, { vol: .26, at: .07 }); tone(2637, 2637, .2, { vol: .05, at: .07 }); },
  reel(){ tone(520, 380, .05, { type: 'square', vol: .07 }); },
  jackpot(){ [784, 988, 1175, 1568, 1976].forEach((f, k) => tone(f, f, .28, { type: 'triangle', vol: .26, at: k * .08 })); tone(1568, 1568, .7, { vol: .18, at: .42 }); },
  piano(){ [523, 659, 784, 1046, 784].forEach((f, k) => tone(f, f, .55, { type: 'triangle', vol: .2, at: k * .15 })); },
  drum(){ tone(150, 48, .28, { vol: .5 }); tone(2400, 900, .06, { type: 'square', vol: .04, at: .2 }); tone(150, 48, .2, { vol: .38, at: .38 }); },
  woof(){ tone(430, 250, .12, { type: 'sawtooth', vol: .1 }); tone(410, 240, .14, { type: 'sawtooth', vol: .1, at: .2 }); },
  tune(){ [659, 784, 880, 784, 659, 523].forEach((f, k) => tone(f, f, .24, { type: 'triangle', vol: .16, at: k * .14 })); },
  bubble(){ [900, 1250, 1600].forEach((f, k) => tone(f, f * 1.35, .08, { vol: .12, at: k * .08 })); },
  sit(){ tone(300, 200, .12, { type: 'triangle', vol: .2 }); },
  meow(){ tone(620, 900, .12, { type: 'triangle', vol: .2 }); tone(900, 520, .22, { type: 'triangle', vol: .2, at: .11 }); }
};

export const sfx = {
  get on(){ return on; },
  // 켜기·끄기 (버튼을 누른 순간에 불러요). 켜졌으면 true
  toggle(){
    on = !on;
    if (on && !ensure()) on = false;
    if (on) SOUNDS.pop();
    return on;
  },
  play(name){
    if (!on || !ac || !SOUNDS[name]) return;
    try { if (ac.state === 'suspended') ac.resume().catch(() => {}); SOUNDS[name](); } catch (e) { /* 소리가 막힌 브라우저 */ }
  }
};
