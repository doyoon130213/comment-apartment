// npm으로 받은 three.js·Pretendard·supabase-js 중 reel.html·game.html에 필요한 파일만 vendor/로 복사해요.
// 사용법: npm install → npm run vendor  (외부 CDN 없이 GitHub Pages에서 바로 돌아가게)
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const out = join(root, 'vendor');
const copy = (from, to) => { mkdirSync(dirname(join(out, to)), { recursive: true }); cpSync(join(nm, from), join(out, to)); };

rmSync(out, { recursive: true, force: true });
copy('three/LICENSE', 'three/LICENSE');
copy('three/build/three.module.js', 'three/three.module.js');
copy('three/build/three.core.js', 'three/three.core.js');
for (const f of ['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass', 'ShaderPass', 'MaskPass', 'Pass'])
  copy(`three/examples/jsm/postprocessing/${f}.js`, `three/addons/postprocessing/${f}.js`);
copy('three/examples/jsm/utils/BufferGeometryUtils.js', 'three/addons/utils/BufferGeometryUtils.js');
// 게임(game.html) 카메라 조작: 지도처럼 끌어서 이동 · 확대 · 회전 (MapControls는 OrbitControls를 바탕으로 해요)
for (const f of ['MapControls', 'OrbitControls'])
  copy(`three/examples/jsm/controls/${f}.js`, `three/addons/controls/${f}.js`);
for (const f of ['CopyShader', 'LuminosityHighPassShader', 'OutputShader'])
  copy(`three/examples/jsm/shaders/${f}.js`, `three/addons/shaders/${f}.js`);
copy('pretendard/dist/LICENSE.txt', 'pretendard/LICENSE.txt');
for (const w of ['Medium', 'Bold', 'ExtraBold', 'Black'])
  copy(`pretendard/dist/web/static/woff2-subset/Pretendard-${w}.subset.woff2`, `pretendard/Pretendard-${w}.subset.woff2`);
// 동네 수다·내 방 꾸미기 (Supabase): 브라우저용 한 파일짜리 supabase-js. 설정(config.supabase)이 있을 때만 게임이 불러요
copy('@supabase/supabase-js/LICENSE', 'supabase/LICENSE');
copy('@supabase/supabase-js/dist/umd/supabase.js', 'supabase/supabase.js');
console.log('vendor/ 준비 끝');
