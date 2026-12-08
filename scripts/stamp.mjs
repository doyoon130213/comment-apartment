// index.html(게임)이 늘 새 파일을 쓰게: 파일마다 내용으로 만든 짧은 표(?v=…)를 붙여요
//   · js/ 아래 모듈 전부 → <script type="importmap"> 에 "./js/…": "./js/…?v=…"
//     (main.js 가 import 하는 파일도 이 표로 바뀌어서, 휴대폰·인스타 앱에 남은 예전 파일을 안 써요)
//   · js/game/main.js <script src> 에도 ?v=… (config.js · data/*.js 는 '이번 편'마다 바뀌니 그대로 · 10분이면 새로 받아요)
// 사용법: npm run stamp (파일을 고친 뒤 커밋 전에) · npm run stamp -- --check (테스트에서: 바꿀 게 있으면 실패)
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const v = f => createHash('sha1').update(readFileSync(join(root, f))).digest('hex').slice(0, 8);
// 게임(js/game/main.js)이 불러오는 모듈만 따라가요 (릴스 전용 js/reel.js 같은 건 빼요)
const seen = new Set(), todo = ['js/game/main.js'];
while (todo.length) {
  const f = todo.pop();
  if (seen.has(f)) continue;
  seen.add(f);
  const code = readFileSync(join(root, f), 'utf8');
  for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+\.js)['"]/g)) {
    const t = posix.normalize(posix.join(posix.dirname(f), m[1]));
    if (t.startsWith('js/') && !seen.has(t)) todo.push(t);
  }
}
const mods = [...seen].sort();

const map = { three: './vendor/three/three.module.js', 'three/addons/': './vendor/three/addons/' };
mods.forEach(f => { map['./' + f] = './' + f + '?v=' + v(f); });
const im = '<script type="importmap">\n{ "imports": {\n' + Object.entries(map).map(([k, x]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(x)).join(',\n') + '\n} }\n</script>';

const path = join(root, 'index.html'), src = readFileSync(path, 'utf8');
let out = src.replace(/<script type="importmap">[\s\S]*?<\/script>/, im);
for (const f of ['js/game/main.js']) {
  const re = new RegExp('(<script(?: type="module")? src=")' + f.replace(/[.\/]/g, '\\$&') + '(?:\\?v=[0-9a-f]+)?(">)');
  if (!re.test(out)) throw new Error('index.html 에 ' + f + ' <script> 가 없어요');
  out = out.replace(re, '$1' + f + '?v=' + v(f) + '$2');
}
if (process.argv.includes('--check')) {
  if (out !== src) { console.error('❌ index.html 의 파일 버전 표(?v=)가 예전 거예요 → npm run stamp'); process.exit(1); }
  console.log('✅ index.html 파일 버전 표가 지금 파일과 같아요 (' + mods.length + '개 모듈)');
} else {
  if (out !== src) writeFileSync(path, out);
  console.log(out === src ? 'index.html 그대로 (바뀐 것 없음)' : '✅ index.html 파일 버전 표를 새로 붙였어요 (' + mods.length + '개 모듈)');
}
