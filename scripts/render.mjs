#!/usr/bin/env node
/*
  🎬 릴스 mp4 뽑기 — reel.html을 시간 t마다 한 장씩(window.renderAt) 캡처해서 ffmpeg로 이어 붙여요.

    npm run render                      → out/episode-YYYY-MM-DD.mp4  (1080×1920 · 30fps · 소리 없음, 날짜는 한국 시간)
    npm run shots                       → out/shots/t-0.png … t-(끝 초).png + sheet.png  (0·0.5·1.2·2·3·5·10·15·20초·끝 확인용 캡처)
    node scripts/render.mjs --shots 1,8,12,end      원하는 초만 캡처 (end = 마지막 장면)
    node scripts/render.mjs --info                  주민 수·일차·구간표(나레이션용)만 보여줘요
    node scripts/render.mjs --query demo=150        가짜 주민 150명으로 (실제 명단은 그대로)
    node scripts/render.mjs --fps 30 --out out/test.mp4
    node scripts/render.mjs --page build            '방 짓기' 릴스 (build.html) → out/episode-YYYY-MM-DD-build.mp4 (--shots · --info 도 같이 써요)

  필요한 것: Node 18+, playwright(크로미움), ffmpeg.
    · playwright가 없으면:  npm i -D playwright && npx playwright install chromium
    · ffmpeg가 없으면 프레임 PNG를 out/frames-날짜/ 에 남기고, 나중에 붙이는 명령을 알려줘요.
  저장소 폴더를 작은 웹서버로 열어서 읽어요 (reel.html은 file:// 로는 3D 파일을 못 읽어요).
*/
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const W = 1080, H = 1920;

// ---------- 옵션 ----------
const argv = process.argv.slice(2);
const opt = { fps: 30, shots: null, info: false, query: '', out: '', page: 'reel' };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], next = () => argv[++i];
  if (a === '--fps') opt.fps = Math.max(1, Math.min(60, parseInt(next(), 10) || 30));
  else if (a === '--shots') opt.shots = argv[i + 1] && !argv[i + 1].startsWith('--') ? next() : '0,0.5,1.2,2,3,5,10,15,20,end';
  else if (a === '--info') opt.info = true;
  else if (a === '--query') opt.query = String(next() || '').replace(/^[?&]/, '');
  else if (a === '--out') opt.out = next();
  else if (a === '--page') { opt.page = String(next() || 'reel').replace(/\.html$/, ''); if (!['reel', 'build'].includes(opt.page)) { console.error('--page 는 reel · build 중 하나예요'); process.exit(2); } }
  else if (a === '-h' || a === '--help') { console.log(readHelp()); process.exit(0); }
  else { console.error('모르는 옵션이에요: ' + a + '\n'); console.log(readHelp()); process.exit(2); }
}
function readHelp() {
  return ['사용법:', '  node scripts/render.mjs                 mp4 만들기 (out/episode-날짜.mp4)', '  node scripts/render.mjs --shots [1,6,12] 캡처만', '  node scripts/render.mjs --info            구간표·주민 수만',
    '  옵션: --fps 30 · --out 파일.mp4 · --query demo=150 · --page build (방 짓기 릴스)'].join('\n');
}
const kstDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const fmtSec = s => s >= 60 ? Math.floor(s / 60) + '분 ' + Math.round(s % 60) + '초' : Math.round(s) + '초';
const rel = p => path.relative(process.cwd(), p) || p;

// ---------- 작은 웹서버 (저장소 폴더) ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
function serve() {
  const srv = createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      if (u.pathname === '/favicon.ico') { res.writeHead(204).end(); return; }   // 브라우저가 알아서 찾는 아이콘 (없어도 돼요)
      const file = path.resolve(ROOT, '.' + decodeURIComponent(u.pathname));
      if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch (e) { res.writeHead(404).end(); }
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

// ---------- 브라우저 ----------
function loadPlaywright() {
  const req = createRequire(import.meta.url);
  for (const name of ['playwright', 'playwright-core']) { try { return req(name); } catch (e) {} }
  return null;
}
async function launch(pw) {
  const args = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];   // GPU 없는 컴퓨터에서도 WebGL이 돌게
  const tries = [{ args }, { args, channel: 'chrome' }];
  if (process.env.CHROME_PATH) tries.unshift({ args, executablePath: process.env.CHROME_PATH });
  let last;
  for (const o of tries) { try { return await pw.chromium.launch(o); } catch (e) { last = e; } }
  throw last;
}

async function main() {
  const pw = loadPlaywright();
  if (!pw) { console.error('❌ playwright를 찾지 못했어요 → npm i -D playwright && npx playwright install chromium'); process.exit(3); }
  const hasFF = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;

  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port + '/' + opt.page + '.html?t=0' + (opt.query ? '&' + opt.query : '');
  let browser;
  try { browser = await launch(pw); }
  catch (e) { srv.close(); console.error('❌ 크로미움을 열지 못했어요 → npx playwright install chromium  (또는 CHROME_PATH=크롬경로)\n   ' + String(e.message).split('\n')[0]); process.exit(4); }

  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base);
  try { await page.waitForFunction(() => window.REEL && window.REEL.ready, null, { timeout: 120000 }); }
  catch (e) { console.error('❌ 장면이 준비되지 않았어요' + (errors.length ? ': ' + errors.join(' | ') : '')); await browser.close(); srv.close(); process.exit(5); }

  const meta = await page.evaluate(() => { const R = window.REEL;
    return { duration: R.duration, open: R.open, residents: R.residents, newToday: R.newToday, day: R.day, demo: R.demo, highlights: R.highlights, first: R.first || '',
      slots: R.timeline.slots, emptyUnit: R.emptyUnit, nextGoal: R.nextGoal, next: R.next || '', gamtu: R.gamtu || null, sections: R.sections, cues: R.cues || [],
      page: R.page || 'reel', bpm: R.bpm || 0, music: R.music || '', downbeat: R.downbeat || 0 }; });
  const summary = meta.duration + '초 · ' + (meta.open ? '오픈 편(주민 0명)' : '주민 ' + meta.residents + '명') + ' · ' + meta.day + '일차' + (meta.demo ? ' · 가짜 주민(demo=' + meta.demo + ')' : '');

  try {
    if (opt.info) { console.log(JSON.stringify(meta, null, 2)); return; }
    console.log('🎬 ' + summary);

    if (opt.shots) {   // ---------- 확인용 캡처 ----------
      const ts = opt.shots.split(',').map(s => s.trim() === 'end' ? meta.duration : Number(s)).filter(Number.isFinite);
      const dir = path.join(OUT, 'shots'); await mkdir(dir, { recursive: true });
      const files = [];
      for (const t of ts) {
        await page.evaluate(t => window.renderAt(t), t);
        const f = path.join(dir, 't-' + t + '.png'); await page.screenshot({ path: f }); files.push(f);
        console.log('📸 ' + rel(f));
      }
      if (hasFF && files.length > 1) {   // 한 장으로 나란히 (확인용)
        const sheet = path.join(dir, 'sheet.png');
        const inputs = files.flatMap(f => ['-i', f]);
        const fc = files.map((_, i) => '[' + i + ']scale=432:-1[v' + i + ']').join(';') + ';' + files.map((_, i) => '[v' + i + ']').join('') + 'hstack=inputs=' + files.length;
        const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', fc, sheet], { stdio: 'inherit' });
        if (r.status === 0) console.log('🧩 ' + rel(sheet) + ' (' + ts.join(', ') + '초 나란히)');
      }
    } else {   // ---------- mp4 ----------
      // 0초 ~ 마지막 장면 바로 앞까지 (마지막 장면 = 첫 장면이라 빼요 → 반복 재생 때 같은 그림이 두 번 안 나와요 · 오픈 편은 끝 장면까지)
      const fps = opt.fps, total = Math.round(meta.duration * fps) + (meta.open ? 1 : 0);
      const date = kstDate();
      const outFile = path.resolve(opt.out || path.join(OUT, 'episode-' + date + (opt.page === 'build' ? '-build' : '') + '.mp4'));
      await mkdir(path.dirname(outFile), { recursive: true });
      let ff = null, frameDir = '';
      const ffErr = [];
      if (hasFF) {
        ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
          '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', outFile], { stdio: ['pipe', 'ignore', 'pipe'] });
        ff.stderr.on('data', d => ffErr.push(String(d)));
        ff.stdin.on('error', () => {});
      } else {
        frameDir = path.join(OUT, 'frames-' + date); await mkdir(frameDir, { recursive: true });
        console.log('⚠️  ffmpeg가 없어서 프레임 PNG만 ' + rel(frameDir) + '/ 에 저장해요');
      }
      const t0 = Date.now();
      for (let f = 0; f < total; f++) {
        await page.evaluate(t => window.renderAt(t), Math.min(meta.duration, f / fps));
        const png = await page.screenshot({ type: 'png' });
        if (ff) { if (!ff.stdin.write(png)) await new Promise(ok => ff.stdin.once('drain', ok)); }
        else await writeFile(path.join(frameDir, String(f).padStart(5, '0') + '.png'), png);
        if (f % fps === 0 || f === total - 1) {
          const done = f + 1, el = (Date.now() - t0) / 1000, left = el / done * (total - done);
          process.stdout.write('\r🎞️  ' + done + '/' + total + ' 프레임 (' + Math.round(done / total * 100) + '%) · 남은 시간 약 ' + fmtSec(left) + '      ');
        }
      }
      process.stdout.write('\n');
      if (ff) {
        ff.stdin.end();
        const code = await new Promise(ok => ff.on('close', ok));
        if (code !== 0) throw new Error('ffmpeg 실패: ' + ffErr.join('').trim());
        const mb = ((await stat(outFile)).size / 1048576).toFixed(1);
        // 효과음 자리·구간표 → mp4 옆 .json (npm run bgm 이 읽어요)
        await writeFile(outFile.replace(/\.mp4$/, '.json'), JSON.stringify({ duration: total / fps, page: meta.page, bpm: meta.bpm, music: meta.music, downbeat: meta.downbeat, cues: meta.cues, sections: meta.sections }, null, 1));
        console.log('✅ ' + rel(outFile) + ' (' + mb + 'MB · ' + (total / fps).toFixed(1) + '초 · ' + W + '×' + H + ' · ' + fps + 'fps · ' + fmtSec((Date.now() - t0) / 1000) + ' 걸림)');
      } else {
        console.log('✅ 프레임 ' + total + '장 저장. 나중에 이렇게 붙여요:\n   ffmpeg -framerate ' + fps + ' -i ' + rel(frameDir) + '/%05d.png -c:v libx264 -crf 17 -pix_fmt yuv420p ' + rel(outFile));
      }
    }
    if (errors.length) console.log('⚠️  페이지 오류 ' + errors.length + '개: ' + errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close(); srv.close();
  }
}
main().catch(e => { console.error('❌ ' + (e && e.message || e)); process.exit(1); });
