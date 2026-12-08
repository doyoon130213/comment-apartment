#!/usr/bin/env node
/* 🎵 릴스 브금 — 소리 없는 mp4에 짧은 합성 브금을 입혀요 (음은 이 파일이 직접 만들어요 · 남의 음악이 아니라 저작권 걱정 없어요)
   사용법:
     npm run bgm                     → out/ 에서 가장 최근 episode-*.mp4 에 입혀요 (같은 파일을 덮어써요)
     node scripts/bgm.mjs 파일.mp4    → 그 파일에 입혀요
   구성: C–G–Am–F–C–G–F–C 8마디를 영상 길이에 맞춰 나눠요 (마지막 C 에서 처음 C 로 돌아와요)
         패드(부드러운 화음) + 베이스(박마다) + 살짝 튕기는 8분음표 아르페지오(좌우로 번갈아)
         1초 페이드인 · 끝 1.5초 페이드아웃 · 가장 큰 소리는 -9dB 근처 (말 없는 릴스 위에 살짝 깔리는 정도)
   필요한 것: ffmpeg · ffprobe */
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, statSync, renameSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const SR = 44100;   // 샘플레이트
const rel = p => path.relative(ROOT, p) || p;

function newestEpisode(){
  let files = [];
  try { files = readdirSync(OUT).filter(f => /^episode-.*\.mp4$/.test(f)).map(f => path.join(OUT, f)); } catch { /* out/ 가 없으면 아래에서 알려요 */ }
  files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return files[0];
}

const input = process.argv[2] ? path.resolve(process.argv[2]) : newestEpisode();
if (!input) { console.error('mp4를 못 찾았어요. 먼저 npm run render 를 하거나 파일 경로를 주세요.'); process.exit(1); }

const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', input], { encoding: 'utf8' });
const dur = parseFloat(probe.stdout);
if (!(dur > 0)) { console.error('영상 길이를 못 읽었어요 (ffprobe 확인): ' + (probe.stderr || probe.error || '')); process.exit(1); }

// ---------- 음 만들기 ----------
const N = Math.round(dur * SR);
const L = new Float32Array(N), R = new Float32Array(N);
const midi = m => 440 * Math.pow(2, (m - 69) / 12);   // MIDI 음 번호 → 주파수
// 8마디: root = 베이스 음 · tones = 화음 세 음 (C4 = 60)
const BARS = [
  { root: 36, tones: [60, 64, 67] }, { root: 43, tones: [55, 59, 62] }, { root: 45, tones: [57, 60, 64] }, { root: 41, tones: [53, 57, 60] },
  { root: 36, tones: [60, 64, 67] }, { root: 43, tones: [55, 59, 62] }, { root: 41, tones: [53, 57, 60] }, { root: 36, tones: [60, 64, 67] }];
const ARP = [0, 1, 2, 1, 0, 2, 1, 2];   // 아르페지오 순서 (화음 안의 음 번호)

// 음 하나: 시작 t(초) · 길이 · 주파수 · 음량 · 좌우(-1 왼 ~ 1 오른) · 음량 곡선 env(지난 시간, 길이)
function voice(t, len, freq, amp, pan, env){
  const s0 = Math.round(t * SR), n = Math.round(len * SR);
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < n; i++){
    const k = s0 + i;
    if (k < 0 || k >= N) continue;
    const tl = i / SR;
    const w = amp * env(tl, len) * (Math.sin(2 * Math.PI * freq * tl) + .18 * Math.sin(4 * Math.PI * freq * tl));   // 기본음 + 살짝 밝은 배음
    L[k] += w * gl; R[k] += w * gr;
  }
}
const pad = (tl, len) => Math.min(1, tl / .9) * Math.min(1, Math.max(0, len - tl) / 1.2);   // 천천히 들어오고 천천히 나가요
const pluck = tau => tl => Math.min(1, tl / .006) * Math.exp(-tl / tau);   // 톡 치고 점점 줄어드는 소리

const seg = dur / BARS.length;   // 한 마디 길이
BARS.forEach((b, bi) => {
  const t0 = bi * seg;
  b.tones.forEach(m => voice(t0, seg + .8, midi(m), .03, 0, pad));   // 패드: 화음 세 음 (다음 마디와 살짝 겹쳐 이어져요)
  for (let k = 0; k < 4; k++) voice(t0 + k * seg / 4, seg / 2, midi(b.root), .15, 0, pluck(.4));   // 베이스: 박마다 한 번
  for (let k = 0; k < 8; k++) voice(t0 + k * seg / 8, seg / 8 * 3, midi(b.tones[ARP[k]] + 12), .05, k % 2 ? .45 : -.45, pluck(.3));   // 아르페지오: 8분음표
});

// ---------- 페이드 · 음량 맞추기 ----------
const FADE_IN = 1, FADE_OUT = 1.5;
let peak = 1e-9;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = .35 / peak;   // 가장 큰 소리 ≈ -9dB
const pcm = new Float32Array(N * 2);   // 스테레오, 샘플마다 왼·오른
for (let i = 0; i < N; i++){
  const t = i / SR;
  const f = g * Math.min(1, t / FADE_IN) * Math.min(1, Math.max(0, dur - t) / FADE_OUT);
  pcm[2 * i] = L[i] * f; pcm[2 * i + 1] = R[i] * f;
}

// ---------- 영상에 붙이기 (영상은 그대로 복사 · 소리만 새로 넣어요) ----------
const tmp = input.replace(/\.mp4$/, '.bgm-tmp.mp4');
const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
  '-i', input, '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', 'pipe:0',
  '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', tmp],
  { stdio: ['pipe', 'inherit', 'inherit'] });
ff.on('error', e => { console.error('ffmpeg를 실행하지 못했어요: ' + e.message); process.exit(1); });
ff.stdin.on('error', () => {});
ff.stdin.end(Buffer.from(pcm.buffer));
ff.on('close', code => {
  if (code !== 0) { console.error('ffmpeg 실패 (코드 ' + code + ')'); process.exit(1); }
  renameSync(tmp, input);
  console.log('🎵 브금 입혔어요: ' + rel(input) + ' (' + dur.toFixed(1) + '초 · 8마디 C–G–Am–F–C–G–F–C · 가장 큰 소리 -9dB)');
});
