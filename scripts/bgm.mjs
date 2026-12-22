#!/usr/bin/env node
/* 🎵 릴스 브금 — 소리 없는 mp4에 합성 브금 + 효과음을 입혀요 (음은 이 파일이 직접 만들어요 · 남의 음악이 아니라 저작권 걱정 없어요)
   사용법:
     npm run bgm                     → out/ 에서 가장 최근 episode-*.mp4 에 입혀요 (같은 파일을 덮어써요)
     node scripts/bgm.mjs 파일.mp4    → 그 파일에 입혀요
   구성 (2026-12-20 다시 만든 편부터 · 5일차 인사이트: 첫 1초에 절반이 넘겨요 → 소리도 0초부터 바로):
     · 0초 첫 박부터 바로 쿵 (페이드인 없음) · 빠른 박자 (영상 길이에 마디가 딱 맞게 100~125 BPM 사이에서 골라요)
     · C–G–Am–F 4마디를 되풀이 · 킥·박수·하이햇 + 베이스 + 엇박 화음 + 아르페지오 + 옅은 패드
     · 끝에서 넘친 소리는 처음으로 감아 넣어요 → 반복 재생 때 이음새 없이 이어져요 (마지막 프레임 = 첫 프레임과 같이)
     · 효과음: mp4 옆 .json(npm run render 가 만들어요)의 cues → 휙(카메라) · 뽁(방) · 쿵(왕관) · 반짝 · 탁(창문) · 띵(마지막 글자)
       .json 이 없으면 브금만 입혀요
     · 가장 큰 소리 약 -1.5dB
   방 짓기 릴스(.json music 'lofi' · npm run render -- --page build):
     · .json 의 bpm(96)·downbeat(첫 마디 초) 그대로 · 로파이 화음을 영상 길이만큼 (2.5초 = 1마디 · 사건 없는 편 9마디 · 📢 사건 편 11마디) · 붐뱁 드럼 · 레코드 잡음 아주 작게
     · note(가구가 놓일 때) = 마림바 한 음씩 (도레미솔라 · 큰 가구는 나무 '톡') · chime(불 켜짐) = 반짝 종소리 · whoosh = 부드러운 휙
     · 📢 사건(리스): pop soft(댓글 카드) · thud(쿵) · sparkle(반짝이) · jingle(첫눈 동안 썰매 방울 찰랑찰랑 · 16분음표)
   필요한 것: ffmpeg · ffprobe */
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, statSync, renameSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const SR = 44100;   // 샘플레이트
const rel = p => path.relative(ROOT, p) || p;

function newestEpisode(){
  let files = [];
  try { files = readdirSync(OUT).filter(f => /^episode-.*\.mp4$/.test(f) && !/\.bgm-tmp\.mp4$/.test(f)).map(f => path.join(OUT, f)); } catch { /* out/ 가 없으면 아래에서 알려요 */ }
  files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return files[0];
}

const input = process.argv[2] ? path.resolve(process.argv[2]) : newestEpisode();
if (!input) { console.error('mp4를 못 찾았어요. 먼저 npm run render 를 하거나 파일 경로를 주세요.'); process.exit(1); }

const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets,r_frame_rate:format=duration', '-of', 'json', input], { encoding: 'utf8' });
let dur = NaN;
try {
  const j = JSON.parse(probe.stdout), s = (j.streams || [])[0] || {}, [a, b] = String(s.r_frame_rate || '30/1').split('/').map(Number);
  dur = s.nb_read_packets && a ? +s.nb_read_packets / (a / (b || 1)) : parseFloat(j.format && j.format.duration);   // 프레임 수 ÷ fps (반복 재생 길이와 딱 맞게)
} catch { /* 아래에서 알려요 */ }
if (!(dur > 0)) { console.error('영상 길이를 못 읽었어요 (ffprobe 확인): ' + (probe.stderr || probe.error || '')); process.exit(1); }

// 효과음 자리 (mp4 옆 .json) · 방 짓기 릴스(page build)는 music 'lofi' · bpm · downbeat(첫 마디 시작 초)도 들어 있어요
const cueFile = input.replace(/(\.bgm-tmp)?\.mp4$/, '.json');
let cues = [], meta = {};
if (existsSync(cueFile)) { try { meta = JSON.parse(readFileSync(cueFile, 'utf8')) || {}; cues = (meta.cues || []).filter(c => c && Number.isFinite(+c.t) && c.k); } catch { cues = []; meta = {}; } }
const LOFI = meta.music === 'lofi' && +meta.bpm > 0;

// ---------- 준비 ----------
const N = Math.round(dur * SR);
const music = [new Float32Array(N), new Float32Array(N)], sfx = [new Float32Array(N), new Float32Array(N)];
const midi = m => 440 * Math.pow(2, (m - 69) / 12);   // MIDI 음 번호 → 주파수 (C4 = 60)
let seed = 20261220;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const noise = () => rnd() * 2 - 1;
const lpK = fc => 1 - Math.exp(-2 * Math.PI * fc / SR);   // 한 극 저역 통과 계수
// 소리 하나를 버스에 더해요: 끝을 넘친 소리는 처음으로 감아 넣어요 (반복 재생 이음새가 없게)
function add(bus, t, len, pan, fn){
  const s0 = Math.round(t * SR), n = Math.round(len * SR);
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < n; i++) {
    let k = s0 + i; if (k < 0) continue;
    k %= N;
    const w = fn(i / SR, i);
    bus[0][k] += w * gl; bus[1][k] += w * gr;
  }
}

// ---------- 박자: 영상 길이에 마디가 딱 맞게 (짝수 마디 · 100~125 BPM · 112에 가깝게) ----------
let bars = 0, bpm = 0;
for (let b = 2; b < 400; b += 2) { const x = b * 240 / dur; if (x < 100) continue; if (x > 125) break; if (!bars || Math.abs(x - 112) < Math.abs(bpm - 112)) { bars = b; bpm = x; } }
if (!bars) { bars = Math.max(1, Math.round(dur * 112 / 240)); bpm = bars * 240 / dur; }   // 아주 짧거나 긴 영상
const BAR = dur / bars, BEAT = BAR / 4, E8 = BEAT / 2;
const PROG = [{ root: 36, tones: [60, 64, 67] }, { root: 43, tones: [59, 62, 67] }, { root: 45, tones: [60, 64, 69] }, { root: 41, tones: [60, 65, 69] }];   // C – G – Am – F

// ---------- 악기 ----------
function kick(t, amp){
  let ph = 0;
  add(music, t, .42, 0, (tl) => {
    const f = 52 + 120 * Math.exp(-tl / .028); ph += 2 * Math.PI * f / SR;
    return amp * (Math.min(1, tl / .0015) * Math.exp(-tl / .13) * Math.sin(ph) + .3 * Math.exp(-tl / .004) * noise());
  });
}
function clap(t, amp){
  let lp = 0, hp = 0, prev = 0, ph = 0;
  add(music, t, .3, .05, (tl) => {
    const x = noise(); lp += (x - lp) * lpK(5200); const h = .93 * (hp + lp - prev); prev = lp; hp = h;
    const burst = tl < .03 ? (Math.floor(tl / .009) % 2 ? .55 : 1) : 1;   // 박수처럼 짧게 여러 번
    ph += 2 * Math.PI * 185 / SR;
    return amp * (h * burst * Math.exp(-tl / .11) + .35 * Math.sin(ph) * Math.exp(-tl / .045));
  });
}
function hat(t, amp, open){
  let lp = 0, prev = 0, hp = 0;
  add(music, t, open ? .32 : .09, .3, (tl) => {
    const x = noise(); lp += (x - lp) * lpK(11000); const h = .82 * (hp + lp - prev); prev = lp; hp = h;
    return amp * h * Math.exp(-tl / (open ? .12 : .025));
  });
}
function crash(t, amp){
  let lp = 0, prev = 0, hp = 0;
  add(music, t, 1.8, -.2, (tl) => {
    const x = noise(); lp += (x - lp) * lpK(9000); const h = .9 * (hp + lp - prev); prev = lp; hp = h;
    return amp * h * Math.min(1, tl / .002) * Math.exp(-tl / .55);
  });
}
// 톡 치는 음 (배음 몇 개 · 빨리 줄어요)
function pluck(t, m, len, amp, pan, tau, bright = .35){
  const f = midi(m);
  add(music, t, len, pan, (tl) => {
    const e = Math.min(1, tl / .004) * Math.exp(-tl / tau) * Math.min(1, (len - tl) / .03);
    const a = 2 * Math.PI * f * tl;
    return amp * e * (Math.sin(a) + bright * Math.sin(2 * a) * Math.exp(-tl / (tau * .5)) + .12 * Math.sin(3 * a) * Math.exp(-tl / (tau * .3)));
  });
}
function bass(t, m, len, amp){
  const f = midi(m);
  add(music, t, len, 0, (tl) => {
    const e = Math.min(1, tl / .006) * Math.exp(-tl / .32) * Math.min(1, (len - tl) / .02);
    const a = 2 * Math.PI * f * tl;
    return amp * e * (.8 * Math.sin(a) + .6 * Math.sin(2 * a) + .3 * Math.sin(3 * a) + .12 * Math.sin(4 * a));   // 배음을 키워 휴대폰 스피커에서도 들리게
  });
}
function padChord(t, len, tones, amp){
  tones.forEach((m, j) => [-1, 1].forEach(dt => {
    const f = midi(m) * (1 + dt * .0025);
    add(music, t, len + .6, dt * .5, (tl) => amp * Math.min(1, tl / .25) * Math.min(1, Math.max(0, len + .6 - tl) / .6) * Math.sin(2 * Math.PI * f * tl + j));
  }));
}

// ---------- 곡 (빠른 팝 · 예전 릴스) ----------
const ARP = [0, 1, 2, 1, 2, 0, 1, 2];   // 아르페지오 순서 (화음 안의 음 번호)
const BASS = [0, 0, 12, 0, 0, 7, 12, 0];   // 8분음표 베이스 (근음 · 옥타브 · 5도)
const STAB = [0, 3, 6];   // 엇박 화음 (8분음표 자리: 1박 · 2박 반 · 4박)
if (!LOFI) for (let bi = 0; bi < bars; bi++) {
  const t0 = bi * BAR, ch = PROG[bi % 4], fill = bi % 4 === 3;
  if (bi % 4 === 0) crash(t0, bi === 0 ? .32 : .2);   // 4마디마다 (0초엔 조금 더 크게)
  for (let b = 0; b < 4; b++) {
    kick(t0 + b * BEAT, b % 2 ? .5 : .62);   // 네 박 모두 쿵 (빠른 팝)
    if (b % 2) clap(t0 + b * BEAT, .42);
  }
  if (fill) kick(t0 + 3.5 * BEAT, .38);   // 마디 끝 살짝 채우기
  for (let e = 0; e < 8; e++) {
    hat(t0 + e * E8, e % 2 ? .16 : .09, e === 7 && fill);
    bass(t0 + e * E8, ch.root + BASS[e], E8 * .92, .24);
    pluck(t0 + e * E8, ch.tones[ARP[e]] + 12, E8 * 2.5, .07, e % 2 ? .5 : -.5, .16, .3);
  }
  STAB.forEach(e => ch.tones.forEach((m, j) => pluck(t0 + e * E8, m, E8 * 1.6, .11, (j - 1) * .35, .11, .55)));
  padChord(t0, BAR, ch.tones.map(m => m - 12), .02);
}

// ---------- 곡 (로파이 · 방 짓기 릴스) ----------
// 96 BPM 같은 느린 박 · 첫 마디는 downbeat 초부터 (훅 2박이 마지막 마디의 뒤 절반 → 반복 재생 때 그대로 이어져요)
// 부드러운 전자 피아노 화음 + 따뜻한 베이스 + 붐뱁 드럼(스윙 하이햇) + 아주 작은 레코드 잡음 · 전체를 살짝 어둡게(저역 통과)
// 화음: Fmaj7 Em7 Dm7 Cmaj9 를 되풀이하다가 끝 세 마디는 늘 Am7 | Dm7→G13 | Cmaj9 (전경 = Am7 · 명단 = Dm7→G13 · 주문 안내·훅 = Cmaj9)
//   9마디 = Fmaj7 Em7 Dm7 Cmaj9 Fmaj7 Em7 | Am7 Dm7→G13 Cmaj9 · 11마디(📢 사건 편) = Fmaj7 Em7 Dm7 Cmaj9 Fmaj7 Em7 Dm7 Cmaj9 | Am7 Dm7→G13 Cmaj9
const LOFI_PROG = [
  { r: 41, v: [53, 57, 60, 64] }, { r: 40, v: [52, 55, 59, 62] }, { r: 38, v: [53, 57, 60, 62] }, { r: 36, v: [52, 55, 59, 62] },
  { r: 41, v: [53, 57, 60, 64] }, { r: 40, v: [52, 55, 59, 62] }, { r: 45, v: [55, 57, 60, 64] }, { r: 38, v: [53, 57, 60, 62], r2: 43, v2: [53, 55, 59, 64] }
];
const LOFI_HOME = { r: 36, v: [52, 55, 59, 62] };
function kickL(t, amp){
  let ph = 0, lp = 0;
  add(music, t, .5, 0, (tl) => {
    const f = 46 + 70 * Math.exp(-tl / .035); ph += 2 * Math.PI * f / SR;
    lp += (noise() - lp) * lpK(900);
    return amp * (Math.min(1, tl / .003) * Math.exp(-tl / .2) * Math.sin(ph) + .25 * lp * Math.exp(-tl / .012));
  });
}
function snareL(t, amp){
  let lp = 0, lp2 = 0, ph = 0;
  add(music, t, .4, .08, (tl) => {
    const x = noise(); lp += (x - lp) * lpK(3800); lp2 += (lp - lp2) * lpK(900);
    ph += 2 * Math.PI * 185 / SR;
    return amp * Math.min(1, tl / .002) * (1.4 * (lp - lp2) * Math.exp(-tl / .12) + .45 * Math.sin(ph) * Math.exp(-tl / .05));
  });
}
function hatL(t, amp, open){
  let lp = 0, prev = 0, hp = 0;
  add(music, t, open ? .35 : .1, .35, (tl) => {
    const x = noise(); lp += (x - lp) * lpK(7500); const h = .85 * (hp + lp - prev); prev = lp; hp = h;
    return amp * h * Math.exp(-tl / (open ? .14 : .03));
  });
}
function rhodes(t, m, len, amp, pan){
  const f = midi(m), L = len + .5;
  add(music, t, L, pan, (tl) => {
    const e = Math.min(1, tl / .006) * Math.exp(-tl / 1.8) * Math.min(1, Math.max(0, L - tl) / .5);
    const a = 2 * Math.PI * f * tl, trem = 1 + .1 * Math.sin(2 * Math.PI * 4.5 * tl);
    return amp * e * trem * (Math.sin(a + 1.1 * Math.exp(-tl / .18) * Math.sin(a)) + .15 * Math.sin(2 * a) * Math.exp(-tl / .5));
  });
}
function bassL(t, m, len, amp){
  const f = midi(m);
  add(music, t, len, 0, (tl) => {
    const e = Math.min(1, tl / .012) * Math.exp(-tl / 1.1) * Math.min(1, Math.max(0, len - tl) / .04);
    const a = 2 * Math.PI * f * tl;
    return amp * e * (Math.sin(a) + .4 * Math.sin(2 * a) + .12 * Math.sin(3 * a));
  });
}
function padL(t, len, tones, amp){
  tones.forEach((m, j) => [-1, 1].forEach(dt => {
    const f = midi(m) * (1 + dt * .003), L = len + .8;
    add(music, t, L, dt * .6, (tl) => amp * Math.min(1, tl / .6) * Math.min(1, Math.max(0, L - tl) / .8) * Math.sin(2 * Math.PI * f * tl + j * 1.7));
  }));
}
let lofiBars = 0;
if (LOFI) {
  const B = 60 / +meta.bpm, BARL = 4 * B, off = +meta.downbeat || 0, swing = .58;
  lofiBars = Math.max(1, Math.round(dur / BARL));
  for (let k = 0; k < lofiBars; k++) {
    const t0 = off + k * BARL, ch = k === lofiBars - 1 ? LOFI_HOME : k === lofiBars - 2 ? LOFI_PROG[7] : k === lofiBars - 3 ? LOFI_PROG[6] : LOFI_PROG[k % 4];
    kickL(t0, .55); kickL(t0 + 1.5 * B, .4); if (k % 2) kickL(t0 + 2.75 * B, .28);
    snareL(t0 + B, .3); snareL(t0 + 3 * B, .3);
    for (let e = 0; e < 8; e++) hatL(t0 + (Math.floor(e / 2) + (e % 2 ? swing : 0)) * B, e % 2 ? .045 : .07, e === 7 && k % 2 === 1);
    const hit = (t, v, len, amp) => v.forEach((m, j) => rhodes(t + j * .012, m, len, amp * (j === v.length - 1 ? 1.15 : 1), (j - 1.5) * .25));
    if (ch.v2) {
      hit(t0, ch.v, 1.9 * B, .07); hit(t0 + 2 * B, ch.v2, 1.9 * B, .07);
      bassL(t0, ch.r, 1.8 * B, .21); bassL(t0 + 2 * B, ch.r2, 1.8 * B, .21);
    } else {
      hit(t0, ch.v, 2.3 * B, .075); hit(t0 + 2.5 * B, ch.v, 1.3 * B, .05);
      bassL(t0, ch.r, 1.8 * B, .22); bassL(t0 + 2.5 * B, ch.r + 7, .9 * B, .15); bassL(t0 + 3.5 * B, ch.r + 12, .45 * B, .11);
    }
    padL(t0, BARL, ch.v, .007);
  }
  // 레코드 잡음 (아주 작게): 쉬익 + 가끔 타닥
  let lp = 0, click = 0;
  for (let i = 0; i < N; i++) {
    lp += (noise() - lp) * .25;
    if (rnd() < 7 / SR) click = (rnd() * .6 + .4) * (rnd() < .5 ? -1 : 1) * .06;
    const v = lp * .0035 + click; click *= .55;
    music[0][i] += v; music[1][i] += v * .9;
  }
  // 전체를 살짝 어둡게 (두 번 돌려서 처음·끝이 이어지게)
  const k5 = lpK(5200);
  for (let c = 0; c < 2; c++) { let y = 0; for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) { y += (music[c][i] - y) * k5; if (pass) music[c][i] = y; } }
}

// ---------- 효과음 ----------
function whoosh(t, d, amp){
  const len = Math.max(.25, d) + .2;
  let l1 = 0, l2 = 0, prev = 0, hp = 0;
  add(sfx, t - .05, len, 0, (tl) => {
    const x = clamp01(tl / len), sw = Math.sin(Math.PI * x);
    const k = lpK(250 + 3800 * sw * sw);
    l1 += (noise() - l1) * k; l2 += (l1 - l2) * k; const h = .97 * (hp + l2 - prev); prev = l2; hp = h;
    return amp * h * Math.pow(sw, 1.6) * 2.2;
  });
}
function pop(t, amp){
  let ph = 0;
  add(sfx, t, .22, .1, (tl) => {
    const f = 420 + 760 * (1 - Math.exp(-tl / .022)); ph += 2 * Math.PI * f / SR;
    return amp * Math.min(1, tl / .003) * Math.exp(-tl / .065) * (Math.sin(ph) + .2 * Math.sin(2 * ph));
  });
}
function thud(t, amp){
  let ph = 0, lp = 0;
  add(sfx, t, .6, 0, (tl) => {
    const f = 38 + 85 * Math.exp(-tl / .05); ph += 2 * Math.PI * f / SR;
    lp += (noise() - lp) * lpK(380);
    return amp * (Math.min(1, tl / .002) * Math.exp(-tl / .24) * Math.sin(ph) + 1.6 * lp * Math.exp(-tl / .06));
  });
}
function bell(t, m, amp, pan, tau){
  const f = midi(m);
  add(sfx, t, tau * 5, pan, (tl) => {
    const e = Math.min(1, tl / .002) * Math.exp(-tl / tau);
    return amp * e * (Math.sin(2 * Math.PI * f * tl) + .35 * Math.sin(2 * Math.PI * f * 2.76 * tl) * Math.exp(-tl / (tau * .4)) + .15 * Math.sin(2 * Math.PI * f * 5.4 * tl) * Math.exp(-tl / (tau * .2)));
  });
}
const sparkle = (t, amp) => [84, 88, 91, 93, 96, 100].forEach((m, j) => bell(t + j * .042, m, amp * (1 - j * .08), j % 2 ? .55 : -.55, .22));
const tick = (t, amp) => bell(t, 98 + Math.round(rnd() * 2) * 2, amp, (rnd() - .5) * .8, .035);
const chime = (t, amp) => { bell(t, 79, amp, -.25, .5); bell(t + .09, 84, amp * .9, .25, .6); };
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
// 방 짓기: 가구가 놓일 때마다 마림바 한 음 (도·레·미·솔·라 두 옥타브를 올라갔다 내려와요) · 큰 가구는 나무 '톡'
const PENT2 = [0, 2, 4, 7, 9, 12, 14, 16, 19];
function mallet(t, m, amp, pan){
  const f = midi(m);
  add(sfx, t, .6, pan, (tl) => {
    const e = Math.min(1, tl / .0015);
    return amp * e * (Math.sin(2 * Math.PI * f * tl) * Math.exp(-tl / .25) + .3 * Math.sin(2 * Math.PI * f * 3.93 * tl) * Math.exp(-tl / .03) + .08 * Math.sin(2 * Math.PI * f * 9.2 * tl) * Math.exp(-tl / .01));
  });
}
function knock(t, amp){
  let ph = 0, lp = 0;
  add(sfx, t, .25, 0, (tl) => {
    const f = 95 + 60 * Math.exp(-tl / .02); ph += 2 * Math.PI * f / SR;
    lp += (noise() - lp) * lpK(1200);
    return amp * Math.min(1, tl / .001) * (Math.exp(-tl / .07) * Math.sin(ph) + .5 * lp * Math.exp(-tl / .015));
  });
}
const glow = (t, amp) => [84, 88, 91, 95].forEach((m, j) => bell(t + j * .05, m, amp * (1 - j * .1), j % 2 ? .4 : -.4, .45));   // 불 켜질 때 반짝 (Cmaj7 종소리)
// 썰매 방울 (📢 사건 첫눈): 작은 방울 다섯이 조금씩 어긋나며 찰랑 (높은 금속 배음 + 아주 짧은 쉭) · 16분음표 박자에 맞춰 d초 동안 점점 작게
//   (처음 만든 0.075는 브금에 묻혀 안 들렸어요 → 따로 재 보니 RMS -47dB · 지금은 약 -33dB = 하이햇보다 또렷하게)
function jbell(t, amp, pan){
  const fr = [0, 1, 2, 3, 4].map(() => 3200 + rnd() * 4600), p0 = fr.map(() => rnd() * 6.28), dl = fr.map(() => rnd() * .012);
  let lp = 0, prev = 0, hp = 0;
  add(sfx, t, .26, pan, (tl) => {
    let v = 0;
    for (let j = 0; j < 5; j++) { const u = tl - dl[j]; if (u > 0) v += Math.sin(2 * Math.PI * fr[j] * u + p0[j]) * Math.min(1, u / .0006) * Math.exp(-u / (.045 + j * .012)); }
    const x = noise(); lp += (x - lp) * lpK(10000); const h = .8 * (hp + lp - prev); prev = lp; hp = h;
    return amp * (.3 * v + .7 * Math.min(1, tl / .0008) * h * Math.exp(-tl / .02));
  });
}
function jingle(t, d, amp){
  const S = (LOFI ? 60 / +meta.bpm : .5) / 4, o = LOFI ? +meta.downbeat || 0 : 0, ACC = [1, .42, .68, .42];
  for (let i = Math.ceil((t - o) / S - 1e-6); o + i * S < t + d; i++) {
    const tt = o + i * S, x = clamp01((tt - t) / d);
    jbell(tt, amp * ACC[(i % 4 + 4) % 4] * Math.pow(1 - x, 1.2), i % 2 ? .3 : -.3);
  }
}
const count = {};
cues.forEach(c => {
  const t = +c.t, soft = c.soft ? .55 : 1;
  count[c.k] = (count[c.k] || 0) + 1;
  if (c.k === 'note') {
    const n = Math.max(0, +c.n || 0), i = n % 16, tri = i <= 8 ? i : 16 - i;
    mallet(t, 72 + PENT2[tri], c.big ? .2 : .16, n % 2 ? .3 : -.3);
    if (c.big) knock(t, .26);
  }
  else if (c.k === 'chime' && LOFI) glow(t, .12 * soft);
  else if (c.k === 'whoosh') whoosh(t, +c.d || .6, (LOFI ? .11 : .16) * soft);
  else if (c.k === 'pop') pop(t, .42 * soft);
  else if (c.k === 'jingle') jingle(t, +c.d || 2, .3);
  else if (c.k === 'thud') thud(t, .7);
  else if (c.k === 'sparkle') sparkle(t, .16);
  else if (c.k === 'tick') tick(t, .07);
  else if (c.k === 'chime') chime(t, .14);
});

// ---------- 섞기 · 음량 ----------
let pm = 1e-9;
for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) pm = Math.max(pm, Math.abs(music[c][i]));
const gm = (LOFI ? .8 : 1.0) / pm;   // 브금 가장 큰 소리 = 1 (로파이는 0.8 · 가구 소리가 잘 들리게) → 효과음을 얹고 아래 리미터로 둥글게
const pcm = new Float32Array(N * 2);
const KN = 1.15;   // 부드러운 리미터: 작은 소리는 그대로, 큰 소리(킥·쿵)는 둥글게 눌러서 가장 큰 소리 ≈ -1.2dB (휴대폰에서도 또렷하게)
for (let i = 0; i < N; i++) for (let c = 0; c < 2; c++) pcm[2 * i + c] = Math.tanh((music[c][i] * gm + sfx[c][i]) * KN) / KN;

// ---------- 영상에 붙이기 (영상은 그대로 복사 · 소리만 새로 넣어요) ----------
const tmp = input.replace(/\.mp4$/, '.bgm-tmp.mp4');
const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
  '-i', input, '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', 'pipe:0',
  '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', tmp],
  { stdio: ['pipe', 'inherit', 'inherit'] });
ff.on('error', e => { console.error('ffmpeg를 실행하지 못했어요: ' + e.message); process.exit(1); });
ff.stdin.on('error', () => {});
ff.stdin.end(Buffer.from(pcm.buffer));
ff.on('close', code => {
  if (code !== 0) { console.error('ffmpeg 실패 (코드 ' + code + ')'); process.exit(1); }
  renameSync(tmp, input);
  const fx = Object.entries(count).map(([k, n]) => k + ' ' + n).join(' · ');
  const song = LOFI ? Math.round(+meta.bpm) + ' BPM 로파이 · ' + lofiBars + '마디 Fmaj7–Em7–Dm7–Cmaj9 · 첫 마디 ' + (+meta.downbeat || 0) + '초' : Math.round(bpm) + ' BPM · ' + bars + '마디 C–G–Am–F · 0초부터 바로';
  console.log('🎵 브금 입혔어요: ' + rel(input) + ' (' + dur.toFixed(2) + '초 · ' + song +
    (cues.length ? ' · 효과음 ' + fx : existsSync(cueFile) ? ' · 효과음 없음' : ' · 효과음 없음 (' + rel(cueFile) + ' 없음)') + ')');
});
