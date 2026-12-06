/* 🐈 길고양이 찾기 (공원 · 단지 전체) — 90초. 단지 곳곳(나무 뒤 · 옥상 · 벤치 밑 · 택배함 위 · 출입구 차양 위 …)에
   로우폴리 고양이 7마리가 숨어 있어요. 둘러보기처럼 끌고·확대하고·돌려서 찾아 눌러요.
   자리는 그날 날짜로 정해져서 매일 바뀌어요 ("오늘의 고양이"). 한 마리 +100점, 다 찾으면 남은 시간 × 10점 보너스.
   🔍 힌트 2번: 아직 못 찾은 고양이 근처로 카메라가 날아가요.
   고양이는 기본 도형(kit)으로 만들고 한 마리 = 그리기 2번(몸 + 빛나는 눈)이라 가벼워요. 캐릭터가 아닌 그냥 길고양이예요. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, kit, basis, PL, FH, BD } from '../world/index.js';
import { $, esc } from './ui.js';

const PI = Math.PI, HP = PI / 2;
const CATS = 7, HINTS = 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const FURS = [[C.peach, C.cream], [C.gray, C.cream], [C.dark, C.lilac], [C.cream, C.peach], [C.coral, C.pale], [C.brown, C.peach], [C.lilac, C.cream]];

/* ---------- 고양이 모양 (앞 = +z, 바닥 = 0) ---------- */
function catShape(K, fur, belly, pose){
  if (pose === 'loaf') {   // 식빵 자세 (낮게 엎드려요)
    K.s(fur, .15, 0, .1, -.02, 1, .68, 1.25);
    K.s(fur, .1, 0, .17, .15);
    K.k(fur, .035, .07, -.055, .26, .15, 0, 0, .25, 4); K.k(fur, .035, .07, .055, .26, .15, 0, 0, -.25, 4);
    K.s('*' + C.gold, .016, -.036, .18, .245); K.s('*' + C.gold, .016, .036, .18, .245);
    K.s(C.coral, .011, 0, .155, .25);
    K.t(fur, .1, .022, .06, .03, -.12, HP, 0, 0, PI);
    return .28;
  }
  K.s(fur, .13, 0, .13, -.02, 1, 1.08, 1.12);
  K.s(belly, .075, 0, .12, .08, 1, 1.3, .6);
  K.s(fur, .1, 0, .3, .04);
  K.k(fur, .036, .075, -.056, .39, .04, 0, 0, .25, 4); K.k(fur, .036, .075, .056, .39, .04, 0, 0, -.25, 4);
  K.s('*' + C.gold, .017, -.036, .31, .13); K.s('*' + C.gold, .017, .036, .31, .13);
  K.s(C.coral, .011, 0, .285, .14);
  [-.05, .05].forEach(x => K.s(belly, .032, x, .02, .11, 1, .7, 1.2));
  K.t(fur, .1, .022, .09, .04, -.1, HP, 0, .5, PI * 1.15);
  return .42;
}
// 기본 도형들을 색을 꼭짓점에 구워 두 덩어리(몸 · 빛나는 눈)로 합쳐요
const MATS = {};
export function bakeCat(fur, belly, pose){
  const tmp = new THREE.Group(), K = kit(tmp), h = catShape(K, fur, belly, pose);
  tmp.updateMatrixWorld(true);
  const bins = { lam: [], glow: [] };
  tmp.children.forEach(m => {
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
    ['uv', 'uv1', 'uv2'].forEach(a => { if (g.attributes[a]) g.deleteAttribute(a); });
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = m.material.color;
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    bins[m.material.isMeshBasicMaterial ? 'glow' : 'lam'].push(g);
  });
  MATS.lam = MATS.lam || new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  MATS.glow = MATS.glow || new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const out = new THREE.Group(), inner = new THREE.Group(); out.add(inner);
  for (const k in bins) if (bins[k].length) { inner.add(new THREE.Mesh(mergeGeometries(bins[k]), MATS[k])); bins[k].forEach(g => g.dispose()); }
  out.userData.h = h;
  return out;
}

export function createCats(env){
  const { scene, complex, places, rig, G, core } = env;
  const fx = $('gfx'), banner = $('gBanner'), hintBtn = $('gHint');
  let cats = [], found = 0, hints = HINTS, hintCat = null, hintAt = -9, gt = 0, allAt = -1;
  const root = new THREE.Group(); root.visible = false; scene.add(root);

  /* ---------- 숨을 자리 (오늘 날짜로 골라요) ---------- */
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const rot = (p, lx, lz) => { const c = Math.cos(p.ry), s = Math.sin(p.ry); return [p.x + lx * c + lz * s, p.z - lx * s + lz * c]; };
  function spots(){
    const out = { tree: [], roof: [], bench: [], parcel: [], office: [], lamp: [], hoard: [], awning: [] };
    const B = basis(40 * PI / 180), hb = new THREE.Vector2(-B.d.x, -B.d.z).normalize();   // 처음 시점에서 '뒤쪽'
    const L = complex.L, hs = L.S / 2 - .3;
    const inDong = (x, z) => { for (let d = 0; d < complex.ND; d++) { const p = G.dongPos(d); if (Math.abs(x - p.x) < G.BW / 2 + .2 && Math.abs(z - p.z) < BD / 2 + .2) return true; } return false; };
    // 처음 시점 쪽으로 건물에 가리지 않는 자리만 (나무 뒤는 괜찮아요 · 건물 뒤에 완전히 숨으면 너무 어려워요)
    const ray = new THREE.Ray(), v = new THREE.Vector3();
    const seen = (x, y, z) => { ray.set(new THREE.Vector3(x, y + .2, z), B.d); for (let d = 0; d < complex.ND; d++) if (ray.intersectBox(complex.dongBox(d), v)) return false; return true; };
    const ok = (x, z, y = 0) => Math.abs(x - L.x) < hs && Math.abs(z - L.z) < hs && !inDong(x, z) && seen(x, y, z) && !(places && places.pick(new THREE.Ray(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0))));
    (complex.deco.trees || []).forEach(t => { const r = .5 * t.s + .22, x = t.x + hb.x * r, z = t.z + hb.y * r; if (ok(x, z)) out.tree.push({ kind: 'tree', x, y: 0, z, s: .85, where: '나무 뒤' }); });
    for (let d = 0; d < complex.ND; d++) {
      const p = G.dongPos(d), y = PL + complex.F[d] * FH + .14;
      out.roof.push({ kind: 'roof', x: p.x - .3, y, z: p.z + .55, s: 1, where: d + 1 + '동 옥상' });
      out.roof.push({ kind: 'roof', x: p.x + G.BW / 2 - 1.0, y, z: p.z - .85, s: 1, where: d + 1 + '동 옥상 물탱크 뒤' });
      if (seen(p.x + G.BW / 2 + .45, .875, p.z - .2)) out.awning.push({ kind: 'awning', x: p.x + G.BW / 2 + .45, y: .875, z: p.z - .2, s: .75, where: d + 1 + '동 출입구 차양 위', pose: 'loaf' });
    }
    (complex.deco.lamps || []).forEach(l => { const x = l.x + .22, z = l.z + .05; if (ok(x, z)) out.lamp.push({ kind: 'lamp', x, y: 0, z, s: .8, where: '가로등 밑' }); });
    const P = id => places && places.byId(id);
    const park = P('park');
    if (park) {
      [[-.35, -.45], [.2, .45]].forEach(([lx, lz]) => { const [x, z] = rot(park, lx, lz); out.bench.push({ kind: 'bench', x, y: 0, z, s: .5, where: '벤치 밑', pose: 'loaf' }); });
      const [x, z] = rot(park, -1.15, -.1); out.tree.push({ kind: 'tree', x, y: 0, z, s: .8, where: '공원 나무 옆' });
    }
    const guard = P('guard');
    if (guard) { const [x, z] = rot(guard, .34, -.15); out.parcel.push({ kind: 'parcel', x, y: .795, z, s: .62, where: '택배함 위' }); }
    const office = P('office');
    if (office) { const [x, z] = rot(office, .95, -.25); out.office.push({ kind: 'office', x, y: .865, z, s: .8, where: '관리사무소 지붕 위' }); }
    (places ? places.list : []).filter(p => p.kind === 'goal' && p.goal && !p.goal.done).forEach(p => { const [x, z] = rot(p, .5, .2); out.hoard.push({ kind: 'hoard', x, y: .03, z, s: .8, where: p.goal.name + ' 공사장 안' }); });
    return out;
  }
  function choose(){
    const R = core ? core.rng(core.hash('cats|' + today() + '|' + complex.ND)) : Math.random;
    const S = spots(), picked = [];
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    Object.values(S).forEach(shuffle);
    const far = s => picked.every(q => Math.hypot(q.x - s.x, q.z - s.z) + Math.abs(q.y - s.y) > 1.6);
    const take = kind => { const s = S[kind].find(far); if (s) { picked.push(s); S[kind] = S[kind].filter(q => q !== s); return true; } return false; };
    ['parcel', 'bench', 'roof', 'tree', 'tree'].forEach(take);
    const rest = shuffle(['awning', 'lamp', 'office', 'hoard', 'roof', 'tree', 'bench', 'lamp', 'awning', 'tree']);
    for (let k = 0; picked.length < CATS && k < 40; k++) take(rest[k % rest.length]);
    return picked.slice(0, CATS);
  }
  function build(){
    root.clear();
    const R = core ? core.rng(core.hash('catlook|' + today())) : Math.random;
    cats = choose().map((s, k) => {
      const [fur, belly] = FURS[(k + Math.floor(R() * FURS.length)) % FURS.length];
      const g = bakeCat(fur, belly, s.pose || (R() < .3 ? 'loaf' : 'sit'));
      g.position.set(s.x, s.y, s.z); g.scale.setScalar(s.s);
      g.rotation.y = 40 * PI / 180 + (R() - .5) * 1.4;
      root.add(g);
      return Object.assign({}, s, { g, found: false, ph: R() * 6, at: 0, h: g.userData.h * s.s });
    });
  }

  /* ---------- 화면 ---------- */
  const center = c => new THREE.Vector3(c.x, c.y + c.h * .5, c.z);
  function setBanner(sub){
    banner.innerHTML = '<span class="gb">🐈 길고양이 <em>' + found + '</em> / ' + cats.length + '마리</span><span class="gs">' + (sub || '끌어서 둘러보고 · 두 손가락으로 확대 · 찾으면 톡!') + '</span>';
  }
  function hintLabel(){ hintBtn.textContent = '🔍 힌트 ' + hints; hintBtn.disabled = hints <= 0; }
  function once(cls, html, x, y, ms){
    const el = document.createElement('div'); el.className = cls; el.innerHTML = html; fx.appendChild(el);
    const w = el.offsetWidth;
    el.style.left = clamp(x - w / 2, 8, rig.w - 8 - w).toFixed(1) + 'px'; el.style.top = Math.max(4, y).toFixed(1) + 'px';
    setTimeout(() => el.remove(), ms);
  }

  /* ---------- 미니맵 위 표시 (찾은 고양이 · 힌트 자리) ---------- */
  function overlay(x, toMap){
    if (!cats.length) return;
    cats.forEach(c => {
      if (!c.found) return;
      const [px, py] = toMap(c.x, c.z);
      x.beginPath(); x.arc(px, py, 4.5, 0, PI * 2); x.fillStyle = C.gold; x.fill(); x.lineWidth = 1.5; x.strokeStyle = C.navy; x.stroke();
    });
    if (hintCat && !hintCat.found && gt - hintAt < 6) {
      const [px, py] = toMap(hintCat.hx, hintCat.hz), k = (gt * 2) % 1;
      x.beginPath(); x.arc(px, py, 6 + 10 * k, 0, PI * 2); x.strokeStyle = 'rgba(255,122,69,' + (1 - k).toFixed(2) + ')'; x.lineWidth = 2.5; x.stroke();
    }
  }

  return {
    id: 'cats', title: '길고양이 찾기', emoji: '🐈', dur: 90, free: true,
    rule: '단지 곳곳에 숨은 길고양이 7마리를 찾아 눌러요',
    notes: ['나무 뒤 · 옥상 · 벤치 밑 · 택배함 위를 살펴봐요 (눈이 반짝여요 ✨)', '끌어서 이동 · 두 손가락으로 확대·회전 · 한 마리 <b>+100점</b>', '다 찾으면 <b>남은 시간 × 10점</b> 보너스 · 자리는 매일 바뀌어요'],
    overlay,
    async enter(){
      document.body.dataset.game = 'cats';
      build(); root.visible = true;
      found = 0; hints = HINTS; hintCat = null; gt = 0; allAt = -1;
      hintLabel(); setBanner('오늘의 고양이 ' + cats.length + '마리가 숨어 있어요');
      banner.classList.remove('pop', 'shake');
      await rig.flyTo(env.wide(), .9);
      return true;
    },
    begin(){ env.setCam('free'); setBanner(); },
    tick(ctx, t){ gt = t; },
    tap(ctx, sx, sy){
      if (rig.flying()) return;
      const ppm = rig.pxPerM();
      let best = null;
      cats.forEach(c => {
        if (c.found) return;
        const P = center(c), s = rig.toScreen(P), r = clamp(c.h * ppm * 1.1, 22, 46), d = Math.hypot(s.x - sx, s.y - sy);
        if (d > r || (best && d >= best.d)) return;
        const ray = rig.ray(s.x, s.y), dc = P.clone().sub(ray.origin).dot(ray.direction), hit = complex.pick(ray);
        if (hit && hit.dist < dc - .35) return;   // 건물 뒤에 가려져 있으면 안 돼요
        best = { c, d, s };
      });
      if (!best) { once('gtap', '', sx - 14, sy - 14, 400); return; }
      const c = best.c;
      c.found = true; c.at = gt; found++;
      ctx.add(100); ctx.sfx('meow'); setTimeout(() => ctx.sfx('ding'), 160);
      once('gpop', '+100<small>냐옹! ' + esc(c.where) + ' · ' + found + '/' + cats.length + '</small>', best.s.x, best.s.y - 76, 1100);
      banner.classList.remove('pop', 'shake'); void banner.offsetWidth; banner.classList.add('pop');
      if (found >= cats.length) { allAt = gt; setBanner('🎉 다 찾았어요!'); ctx.finish(); }
      else setBanner(found === 1 ? '잘했어요! 남은 ' + (cats.length - found) + '마리도 찾아봐요' : '');
      env.mapDirty();
    },
    hint(){
      if (hints <= 0 || rig.flying()) return;
      const T = rig.controls.target, left = cats.filter(c => !c.found);
      if (!left.length) return;
      left.sort((a, b) => Math.hypot(a.x - T.x, a.z - T.z) - Math.hypot(b.x - T.x, b.z - T.z));
      const c = left[0], a = Math.random() * PI * 2, r = .5 + Math.random() * .5;
      c.hx = c.x + Math.cos(a) * r; c.hz = c.z + Math.sin(a) * r;
      hints--; hintCat = c; hintAt = gt; hintLabel();
      const st = rig.state();
      rig.flyTo(env.focus(new THREE.Vector3(c.hx, c.y, c.hz), Math.min(st.H, 3.4)), .8);
      setBanner('🔍 이 근처 어딘가에 있어요! (' + esc(c.where.replace(/^\d+동 /, '')) + ' 쪽)');
      env.mapDirty();
    },
    frame(){
      if (!root.visible) return;
      cats.forEach(c => {
        const inner = c.g.children[0];
        if (c.found) {   // 찾으면 폴짝 뛰고 돌아봐요
          const k = clamp((gt - c.at) / .6, 0, 1);
          inner.position.y = Math.sin(k * PI) * .35;
          inner.rotation.y = k * PI * 2;
        } else inner.scale.set(1, 1 + .035 * Math.sin(gt * 2.4 + c.ph), 1);   // 숨 쉬기
      });
    },
    onPause(){ env.setCam('locked'); },
    onResume(){ env.setCam('free'); },
    goalValue: () => found,
    end(ctx){
      env.setCam('locked');
      if (found >= cats.length) {
        const bonus = Math.ceil(Math.max(0, this.dur - (allAt >= 0 ? allAt : ctx.t))) * 10;
        if (bonus) ctx.add(bonus);
        banner.innerHTML = '<span class="gb">🎉 7마리 다 찾았어요!</span><span class="gs">남은 시간 보너스 +' + bonus.toLocaleString('ko-KR') + '점</span>';
      } else {   // 못 찾은 고양이 자리를 알려줘요 (내일은 자리가 바뀌어요)
        const miss = [...new Set(cats.filter(c => !c.found).map(c => c.where.replace(/^\d+동 /, '')))].slice(0, 3).join(' · ');
        banner.innerHTML = '<span class="gb">⏰ 시간 끝! ' + found + '/' + cats.length + '마리</span><span class="gs">못 찾은 곳: ' + esc(miss) + '</span>';
      }
    },
    stats: () => [['찾은 고양이', found + '/' + cats.length], ['힌트', (HINTS - hints) + '번'], ['오늘', today().slice(5).replace('-', '/')]],
    cleanup(){
      if (document.body.dataset.game === 'cats') delete document.body.dataset.game;
      root.visible = false;
      root.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      root.clear(); cats = [];
      fx.innerHTML = '';
      banner.innerHTML = '';
      hintCat = null;
    },
    // 테스트용: 고양이 자리 (화면 좌표)
    peek: () => cats.map(c => ({ where: c.where, found: c.found, s: rig.toScreen(center(c)), x: c.x, y: c.y, z: c.z }))
  };
}
