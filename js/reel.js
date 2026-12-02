/* 🎬 랜선아파트 릴스 장면 (reel.html)
   모든 움직임은 시간 t(초) 하나로 계산해요 → ?t=8 이면 8초 장면, window.renderAt(초)로 아무 순간이나 그릴 수 있어요.
   자막·카운터·게이지도 CSS 애니메이션 없이 t로 계산해요 (나중에 mp4로 뽑을 때 프레임마다 같은 그림이 나오게). */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, kit, mat, boost, buildRoom } from './reel-props.js';

/* ================= 설정·주민 ================= */
const CFG = Object.assign({ name: '랜선아파트', startDate: '', milestones: [], highlight: [], reel: {} }, window.APT_CONFIG || {});
const RC = Object.assign({ floors: 20, perFloor: 5, minDongs: 3 }, CFG.reel || {});
const FLOORS = Math.max(5, Math.min(30, RC.floors | 0)), PER = Math.max(3, Math.min(8, RC.perFloor | 0)), PER_DONG = FLOORS * PER;
const core = window.AptCore;
const residents = core ? core.loadResidents() : [];
const N = residents.length;
const DUR = 25;

const dongOf = i => Math.floor(i / PER_DONG);
const unitName = i => (dongOf(i) + 1) + '동 ' + (Math.floor(i % PER_DONG / PER) + 1) + String(i % PER + 1).padStart(2, '0') + '호';

// 새 주민 = 가장 최근 입주일 주민
const dates = residents.map(r => r.date).filter(Boolean).sort();
const lastDate = dates.length ? dates[dates.length - 1] : '';
const isNew = r => lastDate ? r.date === lastDate : false;
const newOnes = residents.filter(isNew);
// 하이라이트: config.highlight 목록 → 없으면 가장 최근 입주일 주민 (친구태그 많은 순) 최대 3명
let highlights = (Array.isArray(CFG.highlight) ? CFG.highlight : [CFG.highlight]).map(core ? core.idNorm : String)
  .map(k => residents.find(r => r.key === k)).filter(Boolean);
highlights = [...new Set(highlights)].slice(0, 3);
if (!highlights.length) highlights = (newOnes.length ? newOnes : residents.slice(-3)).slice().sort((a, b) => b.tags - a.tags || a.i - b.i).slice(0, 3);
const hlSet = new Set(highlights);
const restNew = newOnes.filter(r => !hlSet.has(r));

// ○일차: 시작일(config.startDate) ~ 가장 최근 입주일
const dayMs = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) : NaN; };
const startD = dayMs(CFG.startDate) || dayMs(dates[0]);
const dayNo = Number.isFinite(startD) && Number.isFinite(dayMs(lastDate)) ? Math.max(1, Math.round((dayMs(lastDate) - startD) / 864e5) + 1) : 1;

// 다음 목표
const josa = (w, a, b) => { const ch = String(w).trim().slice(-1).charCodeAt(0); return ch >= 0xac00 && ch <= 0xd7a3 && (ch - 0xac00) % 28 ? a : b; };
const goals = (CFG.milestones || []).filter(m => m && +m.at > 0).map(m => ({ at: +m.at, name: String(m.name || '시설'), verb: m.verb || '생겨요' })).sort((a, b) => a.at - b.at);
const nextGoal = goals.find(g => g.at > N) || null;
const prevAt = (goals.filter(g => g.at <= N).pop() || { at: 0 }).at;

/* ================= 타임라인 ================= */
const T = { intro: 2.5, stat: 4, hl: 16, light: 20, goal: 23, end: 25 };
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const sm = x => x * x * (3 - 2 * x);
const smr = x => x * x * x * (x * (x * 6 - 15) + 10);
const backOut = x => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const fadeWin = (t, a, b, fi = .3, fo = .3) => Math.min(seg(t, a, a + fi), 1 - seg(t, b - fo, b));
const lerp = (a, b, k) => a + (b - a) * k;

const nH = highlights.length;
const slotLen = (T.hl - T.stat) / Math.max(1, nH);
const slots = highlights.map((r, k) => {
  const s0 = T.stat + k * slotLen, app = Math.min(1.0, slotLen * .23), ret = Math.min(1.0, slotLen * .25);
  return { r, s0, s1: s0 + slotLen, a1: s0 + app, r0: s0 + slotLen - ret };
});
// 창문이 켜지는 시각
const onTime = new Float32Array(N).fill(-1);
residents.forEach(r => { if (!isNew(r)) onTime[r.i] = -10; });
slots.forEach(s => { if (onTime[s.r.i] !== -10) onTime[s.r.i] = s.a1 - .2; });
restNew.forEach((r, j) => { onTime[r.i] = lerp(16.4, 19.5, restNew.length > 1 ? j / (restNew.length - 1) : .5); });
const litCount = t => { let n = 0; for (let i = 0; i < N; i++) if (onTime[i] > -1 && t >= onTime[i] || onTime[i] === -10) n++; return n; };

/* ================= 렌더러 ================= */
const W = 1080, H = 1920;
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.info.autoReset = false;
const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);

// 하늘 (해 질 녘 그라데이션 + 별 + 지는 해)
{
  const cv = document.createElement('canvas'); cv.width = 270; cv.height = 480;
  const x = cv.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 480);
  [[0, '#141a40'], [.3, '#2c2b66'], [.56, '#6b4580'], [.8, '#e07f63'], [1, '#f4ae6e']].forEach(([o, c]) => gr.addColorStop(o, c));
  x.fillStyle = gr; x.fillRect(0, 0, 270, 480);
  const sr = core ? core.rng(7) : Math.random;
  for (let i = 0; i < 70; i++) { const y = sr() * 200, a = (1 - y / 200) * .9; x.globalAlpha = a; x.fillStyle = sr() < .3 ? '#ffc061' : '#ffe3a6'; const s = sr() < .15 ? 1.6 : .9; x.fillRect(sr() * 270, y, s, s); }
  x.globalAlpha = 1;
  const sun = x.createRadialGradient(200, 455, 4, 200, 455, 90);
  sun.addColorStop(0, 'rgba(255,227,166,.95)'); sun.addColorStop(.25, 'rgba(255,192,97,.55)'); sun.addColorStop(1, 'rgba(255,192,97,0)');
  x.fillStyle = sun; x.fillRect(0, 300, 270, 180);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex;
}

// 빛: 지는 해(오른쪽 앞) + 보랏빛 하늘 + 흙빛 바닥 반사
const hemi = new THREE.HemisphereLight('#c7b9e6', '#6e4f43', 1.35);
const sunL = new THREE.DirectionalLight('#ffd9b0', 2.2); sunL.position.set(9, 5, 3.5);
const fill = new THREE.DirectionalLight('#9a97ad', .55); fill.position.set(-3, 4, 8);
scene.add(hemi, sunL, fill);
const roomLight = new THREE.PointLight('#ffd98f', 0, 7, 1.2); scene.add(roomLight);

/* ================= 단지 ================= */
const UW = 1.05, FH = .6, PL = .35, BW = PER * UW + .5, BD = 2.0, BH = PL + FLOORS * FH;
const SPACING = 4.6;   // 동 사이 (대각선)
const nOld = N - newOnes.length;
const dongsFor = n => Math.max(RC.minDongs | 0 || 3, Math.ceil(n / PER_DONG));
const hlMaxDong = highlights.reduce((m, r) => Math.max(m, dongOf(r.i) + 1), 0);
const dongsStart = Math.max(dongsFor(nOld), hlMaxDong), dongsEnd = Math.max(dongsStart, dongsFor(N));
// 동 자리: 한 줄에 3동씩 대각선으로, 다음 줄은 뒤로 반 칸 엇갈려
const dongPos = d => {
  const row = Math.floor(d / 3), col = d % 3 - 1 + (row % 2 ? .5 : 0);
  return new THREE.Vector3(col * SPACING - row * 5.2, 0, -col * SPACING - row * 5.2);
};
const islandSize = n => {
  let m = 0;
  for (let d = 0; d < n; d++) { const p = dongPos(d); m = Math.max(m, Math.abs(p.x) + BW / 2, Math.abs(p.z) + BD / 2); }
  return 2 * m + 4.2;
};

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const winGeo = new THREE.PlaneGeometry(.74, .36);
const winMat = new THREE.MeshBasicMaterial({ toneMapped: false });
const LIT = ['#ffcf7a', '#ffd98f', '#ffc061', '#ffe3a6'].map(c => new THREE.Color(c));
const TV = new THREE.Color('#a9c4ff'), DARK = new THREE.Color('#2b2d55');

// 동 이름 글씨 (옆벽)
function dongTexture(label){
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384;
  const x = cv.getContext('2d');
  x.fillStyle = C.cream; x.fillRect(0, 0, 512, 384);
  x.fillStyle = C.orange; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 250px Pretendard, sans-serif'; x.fillText(label, 256, 205);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 움직이지 않는 상자들은 재료별로 하나로 합쳐요 (그리기 횟수를 줄여서 휴대폰에서 가볍게)
function mergeStatic(g){
  const byMat = new Map();
  [...g.children].forEach(m => {
    if (!m.isMesh || m.isInstancedMesh || m.material.map) return;
    m.updateMatrix();
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geo.applyMatrix4(m.matrix);
    if (!byMat.has(m.material)) byMat.set(m.material, []);
    byMat.get(m.material).push(geo); g.remove(m);
  });
  byMat.forEach((list, mt) => { const merged = mergeGeometries(list.map(x => { ['uv', 'uv1'].forEach(a => x.deleteAttribute(a)); return x; })); g.add(new THREE.Mesh(merged, mt)); list.forEach(x => x.dispose()); });
}

const dongs = [];
function buildDong(d){
  const g = new THREE.Group(); g.position.copy(dongPos(d)); scene.add(g);
  const K = kit(g);
  K.b(C.mold, BW + .14, PL, BD + .14, 0, PL / 2, 0);
  K.b(C.cream, BW, BH - PL, BD, 0, PL + (BH - PL) / 2, 0);
  // 옥상
  K.b(C.roof || '#a69d97', BW + .16, .14, BD + .16, 0, BH + .07, 0);
  K.b(C.mold, BW + .2, .3, .1, 0, BH + .29, BD / 2 + .05); K.b(C.mold, BW + .2, .3, .1, 0, BH + .29, -BD / 2 - .05);
  K.b(C.mold, .1, .3, BD + .2, BW / 2 + .05, BH + .29, 0); K.b(C.mold, .1, .3, BD + .2, -BW / 2 - .05, BH + .29, 0);
  K.b(C.cream, 1.3, .75, 1.0, -BW / 2 + 1.2, BH + .52, -.2); K.b('#a69d97', 1.4, .1, 1.1, -BW / 2 + 1.2, BH + .94, -.2);
  K.c(C.lilac, .32, .5, BW / 2 - 1.0, BH + .45, -.3, 0, 0, 0, 10); K.c('#a69d97', .34, .06, BW / 2 - 1.0, BH + .73, -.3, 0, 0, 0, 10);
  K.b(C.gray, .03, .7, .03, BW / 2 - .5, BH + .5, .5); K.s('*' + C.orange, .045, BW / 2 - .5, BH + .87, .5);
  // 옆벽: 동 이름 + 출입구
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.31), new THREE.MeshLambertMaterial({ map: dongTexture((d + 1) + '동') }));
  label.position.set(BW / 2 + .008, BH - 1.15, 0); label.rotation.y = Math.PI / 2; g.add(label);
  K.b(C.mold, .5, 1.0, 1.1, BW / 2 + .25, .5, 0); K.b(C.orange, .8, .08, 1.4, BW / 2 + .4, 1.04, 0);
  K.b('*' + C.warm2, .02, .66, .56, BW / 2 + .505, .38, 0);
  // 층 띠 · 기둥 · 창턱 (InstancedMesh)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const ledges = new THREE.InstancedMesh(unitBox, mat(C.mold), FLOORS);
  for (let f = 1; f <= FLOORS; f++) ledges.setMatrixAt(f - 1, m4.compose(v.set(0, PL + f * FH - .02, 0), q, s.set(BW + .08, .05, BD + .08)));
  const pil = new THREE.InstancedMesh(unitBox, mat(C.mold), PER + 1);
  for (let k = 0; k <= PER; k++) pil.setMatrixAt(k, m4.compose(v.set((k - PER / 2) * UW, PL + (BH - PL) / 2, BD / 2 + .025), q, s.set(.09, BH - PL, .06)));
  const sills = new THREE.InstancedMesh(unitBox, mat(C.mold), PER_DONG);
  const wins = new THREE.InstancedMesh(winGeo, winMat, PER_DONG);
  for (let f = 0; f < FLOORS; f++) for (let u = 0; u < PER; u++) {
    const k = f * PER + u, x = (u - (PER - 1) / 2) * UW, y = PL + (f + .5) * FH + .03;
    wins.setMatrixAt(k, m4.compose(v.set(x, y, BD / 2 + .012), q, s.set(1, 1, 1)));
    sills.setMatrixAt(k, m4.compose(v.set(x, y - .22, BD / 2 + .06), q, s.set(.86, .05, .12)));
    wins.setColorAt(k, DARK);
  }
  mergeStatic(g);
  g.add(ledges, pil, sills, wins);
  return { g, wins, state: new Float32Array(PER_DONG).fill(-1) };
}
for (let d = 0; d < dongsEnd; d++) dongs.push(buildDong(d));

// 집마다 불빛 색 (아이디로 정해요, 가끔 TV빛)
const litColor = residents.map(r => { const h = core ? core.hash('win|' + r.key) : r.i * 7; return h % 10 === 0 ? TV : LIT[h % 4]; });
const tmpC = new THREE.Color();
function updateWindows(t){
  dongs.forEach(D => { D.dirty = false; });
  for (let i = 0; i < N; i++) {
    const D = dongs[dongOf(i)]; if (!D) continue;
    const k = i % PER_DONG, on = onTime[i] === -10 || (onTime[i] > -1 && t >= onTime[i]);
    let level = on ? 1 : 0;
    if (on && onTime[i] > -1) { const dt = t - onTime[i]; level = 1 + 1.6 * Math.exp(-dt * 5); }   // 켜질 때 반짝
    if (D.state[k] === level) continue;
    D.state[k] = level; D.dirty = true;
    if (!on) D.wins.setColorAt(k, DARK);
    else { tmpC.copy(litColor[i]); boost(tmpC, litColor[i] === TV ? 4 : 2.4); tmpC.multiplyScalar(level); D.wins.setColorAt(k, tmpC); }
  }
  dongs.forEach(D => { if (D.dirty) D.wins.instanceColor.needsUpdate = true; });
}

// 땅: 정사각형 잔디 + 흙 단면 + 아래로 뾰족한 흙덩이
const ground = new THREE.Group(); scene.add(ground);
{
  const K = kit(ground);
  K.b(C.grass || '#5b8f74', 1, .3, 1, 0, -.15, 0);
  K.b(C.brown, 1, 1.6, 1, 0, -1.1, 0);
  K.b(C.brown, .9, .7, .9, 0, -2.2, 0);
  K.k(C.brown, .6, 6, 0, -5.5, 0, Math.PI, Math.PI / 4, 0, 4);
}
ground.children[0].material = mat('#5b8f74');
const deco = new THREE.Group(); scene.add(deco);   // 길·나무·가로등·빈 터 (땅 크기에 맞춰 다시 그려요)
let decoFor = -1;
function buildDeco(nd){
  deco.clear();
  const S = islandSize(nd), half = S / 2;
  const K = kit(deco);
  // 길: 동들 앞을 잇는 대각선 길 + 동마다 들어가는 길
  for (let d = 0; d < nd; d++) {
    const p = dongPos(d);
    K.b(C.lilac, 1.1, .03, 1.5, p.x + BW / 2 + .4, .015, p.z + .2, 0, 0, 0);
    K.b(C.lilac, 1.0, .03, 2.6, p.x, .015, p.z + BD / 2 + 1.3);
  }
  const rows = Math.ceil(nd / 3), FRONT = BD / 2 + 2.6;
  for (let r = 0; r < rows; r++) {
    const a = dongPos(r * 3), b = dongPos(Math.min(r * 3 + 2, nd - 1));
    const len = Math.hypot(b.x - a.x, b.z - a.z) + BW + 2;
    K.b(C.lilac, len, .03, 1.05, (a.x + b.x) / 2, .016, (a.z + b.z) / 2 + FRONT, 0, Math.PI / 4, 0);
  }
  // 빈 터 (다음 목표 시설 자리)
  K.b(C.brown, 2.6, .05, 2.6, half - 2.6, .025, half - 2.6);
  // 나무·가로등 (자리 고르기: 건물·길을 피해서)
  const sr = core ? core.rng(1234 + nd) : Math.random;
  const blocked = (x, z) => {
    for (let d = 0; d < nd; d++) { const p = dongPos(d); if (Math.abs(x - p.x) < BW / 2 + 1.6 && Math.abs(z - p.z) < BD / 2 + 3.2) return true; }
    if (Math.abs(x - (half - 2.6)) < 2.2 && Math.abs(z - (half - 2.6)) < 2.2) return true;
    for (let r = 0; r < rows; r++) if (Math.abs(x + z - (-10.4 * r + FRONT)) / Math.SQRT2 < 1.0) return true;
    return false;
  };
  const trees = [];
  for (let tries = 0; tries < 900 && trees.length < 26 + nd * 6; tries++) {
    const x = (sr() * 2 - 1) * (half - .7), z = (sr() * 2 - 1) * (half - .7);
    if (blocked(x, z) || trees.some(t => Math.hypot(t.x - x, t.z - z) < 1.1)) continue;
    trees.push({ x, z, s: .75 + sr() * .55, k: sr() < .5 });
  }
  const cone = new THREE.InstancedMesh(new THREE.ConeGeometry(.55, 1.5, 6), mat(C.dg), trees.length);
  const ball = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.62, 0), mat(C.lg), trees.length);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .12, .5, 6), mat(C.brown), trees.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  let nc = 0, nb = 0;
  trees.forEach((t, i) => {
    trunk.setMatrixAt(i, m4.compose(v.set(t.x, .25 * t.s, t.z), q, s.setScalar(t.s)));
    if (t.k) cone.setMatrixAt(nc++, m4.compose(v.set(t.x, (.5 + .75) * t.s, t.z), q, s.setScalar(t.s)));
    else ball.setMatrixAt(nb++, m4.compose(v.set(t.x, (.5 + .5) * t.s, t.z), q.setFromEuler(new THREE.Euler(0, t.x, 0)), s.set(t.s, t.s * 1.1, t.s)));
    q.identity();
  });
  cone.count = nc; ball.count = nb;
  deco.add(cone, ball, trunk);
  // 가로등 (길을 따라)
  for (let d = 0; d < Math.min(nd, 3); d++) {
    const p = dongPos(d);
    [[-BW / 2 - .2, BD / 2 + 3.4], [BW / 2 + .2, BD / 2 + 3.4]].forEach(([dx, dz]) => {
      K.c(C.dark, .04, 1.1, p.x + dx, .55, p.z + dz - (dx > 0 ? .9 : 0)); K.s('*' + C.gold, .11, p.x + dx, 1.15, p.z + dz - (dx > 0 ? .9 : 0));
    });
  }
  mergeStatic(deco);
  decoFor = nd;
}
// 다음 목표 자리 표시 (게이지가 나올 때 빛나는 테두리)
const plotMark = new THREE.Group(); scene.add(plotMark);
{
  const K = kit(plotMark);
  [[0, 1.3, 2.7, .12], [0, -1.3, 2.7, .12], [1.3, 0, .12, 2.7], [-1.3, 0, .12, 2.7]].forEach(([x, z, w, d]) => K.b('*' + C.gold, w, .1, d, x, .05, z));
  K.c(C.gray, .03, 1.2, -1.2, .6, -1.2); K.b(C.orange, .5, .32, .03, -.94, 1.02, -1.2);
}

// 구름 (낮게 떠다니는 보랏빛·주홍빛 덩어리)
const clouds = [];
{
  const sr = core ? core.rng(99) : Math.random;
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group(), col = [C.peach, C.coral, C.plum, C.pale][i % 4];
    const cm = new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: .55, flatShading: true });
    for (let j = 0; j < 4; j++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), cm); const r = .9 + sr() * .8; m.scale.set(r * 1.2, r * .62, r); m.position.set(j * 1.1 - 1.6, sr() * .5, sr() * .6); g.add(m); }
    const a = i / 7 * Math.PI * 2 + sr() * .5, dist = 19 + sr() * 9;   // 섬 둘레, 섬보다 낮게 떠 있어요
    g.userData = { base: new THREE.Vector3(Math.cos(a) * dist, -9 + sr() * 9, Math.sin(a) * dist), speed: .25 + sr() * .3, s: .8 + sr() * .7 };
    g.scale.setScalar(g.userData.s);
    mergeStatic(g);
    scene.add(g); clouds.push(g);
  }
}

/* ================= 방 (하이라이트 주민) ================= */
const rooms = slots.map(s => {
  const rr = buildRoom(s.r, core ? core.rng(core.hash('reel-room|' + s.r.key)) : Math.random);
  rr.group.visible = false; scene.add(rr.group);
  return rr;
});

/* ================= 카메라 ================= */
const ELEV = Math.atan2(.8, Math.SQRT2);   // 방향 1 : 0.8 : 1
const camDir = az => new THREE.Vector3(Math.cos(ELEV) * Math.sin(az), Math.sin(ELEV), Math.cos(ELEV) * Math.cos(az));
const deg = Math.PI / 180;
const azAt = t => (36 + 3 * seg(t, 0, 2.5) + 13 * smr(seg(t, 2.5, 4.6)) - 9 * smr(seg(t, 16, 25))) * deg;
// 전경 구도: 땅이 아니라 건물들이 화면에 꽉 차게 (동이 많아져도 건물이 작아지지 않게)
const frames = {};
function frameFor(n){
  if (frames[n]) return frames[n];
  const cE = Math.cos(ELEV), sE = Math.sin(ELEV), R2 = Math.SQRT2;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, mx = 0, mz = 0;
  for (let d = 0; d < n; d++) {
    const p = dongPos(d); mx += p.x / n; mz += p.z / n;
    for (const dx of [-BW / 2, BW / 2]) for (const dz of [-BD / 2, BD / 2]) for (const y of [0, BH + 1]) {
      const sx = (p.x + dx - p.z - dz) / R2, sy = y * cE - (p.x + dx + p.z + dz) / R2 * sE;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
  }
  const ty = ((y0 + y1) / 2 + (mx + mz) / R2 * sE) / cE;
  return (frames[n] = { x: mx, y: ty, z: mz, H: Math.max((x1 - x0) / 2 / (W / H) * 1.15, (y1 - y0) / 2 * 1.25) });
}
function wideState(t, grow){
  const A = frameFor(dongsStart), B = frameFor(dongsEnd), k = grow;
  const zoom = (1 + .1 * (1 - smr(seg(t, 0, 3)))) * (1 + .035 * seg(t, 16, 25));
  return { x: lerp(A.x, B.x, k), y: lerp(A.y, B.y, k), z: lerp(A.z, B.z, k), H: Math.exp(lerp(Math.log(A.H), Math.log(B.H), k)) * zoom, sh: .17, az: azAt(t) };
}
const lerpSt = (A, B, k) => ({ x: lerp(A.x, B.x, k), y: lerp(A.y, B.y, k), z: lerp(A.z, B.z, k), H: Math.exp(lerp(Math.log(A.H), Math.log(B.H), k)), sh: lerp(A.sh, B.sh, k), az: lerp(A.az, B.az, k) });
function applyCam(st){
  const tgt = new THREE.Vector3(st.x, st.y, st.z);
  cam.position.copy(tgt).addScaledVector(camDir(st.az), 150);
  cam.up.set(0, 1, 0); cam.lookAt(tgt);
  const hw = st.H * W / H, off = st.sh * st.H;
  cam.left = -hw; cam.right = hw; cam.top = st.H + off; cam.bottom = -st.H + off;
  cam.updateProjectionMatrix();
}
const winWorld = i => {
  const D = dongs[dongOf(i)], k = i % PER_DONG, f = Math.floor(k / PER), u = k % PER;
  return D.g.localToWorld(new THREE.Vector3((u - (PER - 1) / 2) * UW, PL + (f + .5) * FH + .03, BD / 2));
};

/* ================= 글자 (DOM) ================= */
const $ = id => document.getElementById(id);
const el = { cap: $('cap'), stat: $('stat'), tag: $('tag'), tagNo: $('tagNo'), tagName: $('tagName'), tagChips: $('tagChips'),
  count: $('count'), countNum: $('countNum'), countNew: $('countNew'), goal: $('goal'), goalText: $('goalText'), goalFill: $('goalFill'), goalNum: $('goalNum'),
  end: $('end'), hint: $('hint') };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const em = s => esc(s).replace(/\[(.+?)\]/g, '<em>$1</em>');   // [강조] → 노란 글씨
function fitLine(node, maxW, maxPx, minPx){
  node.style.fontSize = maxPx + 'px';
  if (node.clientWidth && getComputedStyle(node).display === 'block') maxW = Math.min(maxW, node.clientWidth);   // 카드 안쪽 폭에 맞춰요
  const w = node.scrollWidth;
  if (w > maxW) node.style.fontSize = Math.max(minPx, Math.floor(maxPx * maxW / w)) + 'px';
}
const TEXT_W = 830;   // 왼쪽 64px ~ 894px (오른쪽 15%는 비워둬요)
function setCaption(box, l1, l2){
  box.innerHTML = '<div class="ln">' + em(l1) + '</div>' + (l2 ? '<div class="ln">' + em(l2) + '</div>' : '');
  box.querySelectorAll('.ln').forEach(n => fitLine(n, TEXT_W, 84, 40));
}
setCaption(el.cap, '[불 켜진 창문]은 전부', '[댓글 단 사람] 집이에요');
setCaption(el.end, '댓글에 [직업+취미] 남기면', '다음 화에 [당신 방] 공개');
el.stat.innerHTML = '<span class="pill">🏠 <b>' + N.toLocaleString('ko-KR') + '세대</b> 입주 · <b>' + dayNo + '일차</b></span>';
if (nextGoal) {
  el.goalText.innerHTML = em('[' + nextGoal.at + '세대] 되면') + '<br>' + esc(nextGoal.name + josa(nextGoal.name, '이', '가') + ' ' + nextGoal.verb);
} else el.goalText.innerHTML = em('[모든 시설 완성!]') + '<br>' + esc('다음 목표를 기다려요');
el.goalText.querySelectorAll('br').length;
el.countNew.textContent = newOnes.length ? '오늘 새 이웃 +' + newOnes.length : '';

const tagData = slots.map(s => {
  const r = s.r, jobE = (r.jobList && r.jobList[0]) || '', hobE = (r.hobList && r.hobList[0]) || '';
  return { no: unitName(r.i), name: '@' + r.id, chips: [[jobE, r.jobL], [hobE, r.hobL]].filter(c => c[1]) };
});
let tagShown = -1;
function showTag(k){
  if (tagShown === k) return;
  tagShown = k;
  if (k < 0) return;
  const d = tagData[k];
  el.tagNo.textContent = d.no;
  el.tagName.innerHTML = '<span class="id">' + esc(d.name) + '</span><span class="nim"> 님의 방</span>';
  fitLine(el.tagName, TEXT_W - 8, 80, 22);   // 아이디는 자르지 않고 글자를 줄여요
  el.tagChips.innerHTML = d.chips.map(c => '<span class="chip">' + esc((c[0] ? c[0] + ' ' : '') + c[1]) + '</span>').join('');
  el.tagChips.querySelectorAll('.chip').forEach(n => fitLine(n, el.tagChips.clientWidth || TEXT_W - 76, 46, 24));
}
const show = (node, a, dy = 24) => { node.style.opacity = a.toFixed(3); node.style.transform = 'translateY(' + ((1 - a) * dy).toFixed(1) + 'px)'; node.style.visibility = a > .001 ? 'visible' : 'hidden'; };

/* ================= 한 장면 그리기 ================= */
let curT = 0;
function renderAt(tIn){
  const t = Math.max(0, Math.min(DUR, +tIn || 0));
  curT = t;
  // 4동이 새로 지어지는 장면 (새 주민 때문에 동이 늘 때)
  const grow = dongsEnd > dongsStart ? smr(seg(t, 16.0, 17.2)) : 1;
  const ndNow = dongsEnd > dongsStart && grow < 1 ? dongsStart : dongsEnd;
  dongs.forEach((D, d) => { const born = d < dongsStart ? 1 : grow; D.g.visible = born > .001; D.g.scale.set(1, Math.max(.001, born), 1); });
  const S = lerp(islandSize(dongsStart), islandSize(dongsEnd), grow);
  ground.scale.set(S, 1, S);
  if (decoFor !== ndNow) buildDeco(ndNow);
  plotMark.position.set(S / 2 - 2.6, 0, S / 2 - 2.6);
  const pm = smr(seg(t, 20.2, 20.8)) * (1 - seg(t, 24.6, 25));
  plotMark.visible = pm > .01 && !!nextGoal; plotMark.scale.set(1, Math.max(.01, pm) * (1 + .25 * Math.sin(t * 6) * pm), 1);
  clouds.forEach(c => { const u = c.userData, d = u.speed * t * .8; c.position.set(u.base.x + d, u.base.y + Math.sin(t * .6 + u.base.x) * .3, u.base.z - d); });

  // 카메라
  const wide = wideState(t, grow);
  let st = wide, activeRoom = -1, roomK = 0;
  slots.forEach((s, k) => {
    if (t < s.s0 || t > s.s1) return;
    const wp = winWorld(s.r.i);
    const F = { x: wp.x, y: wp.y, z: wp.z, H: 3.4, sh: -.16, az: wide.az };
    const R = { x: wp.x, y: wp.y, z: wp.z, H: 7.0, sh: -.27, az: wide.az };
    if (t < s.a1) st = lerpSt(wide, F, smr(seg(t, s.s0, s.a1)));
    else if (t < s.a1 + .55) st = lerpSt(F, R, smr(seg(t, s.a1, s.a1 + .55)));
    else if (t < s.r0) { st = { ...R, H: R.H * (1 - .03 * seg(t, s.a1 + .55, s.r0)) }; }
    else st = lerpSt(R, wide, smr(seg(t, s.r0, s.s1)));
    const up = seg(t, s.a1 - .05, s.a1 + .5), down = seg(t, s.r0, s.r0 + .4);
    roomK = up < 1 ? backOut(up) * (up > 0 ? 1 : 0) : 1 - smr(down);
    if (roomK > .002) activeRoom = k;
  });
  applyCam(st);
  // 방 튀어나오기
  rooms.forEach((rm, k) => {
    const on = k === activeRoom;
    rm.group.visible = on;
    if (!on) return;
    const s = slots[k], wp = winWorld(s.r.i), sc = Math.max(.02, roomK);
    rm.group.scale.setScalar(sc);
    rm.group.rotation.y = st.az - 45 * deg + (-.08 + .16 * seg(t, s.a1, s.r0));
    rm.group.position.copy(wp).addScaledVector(camDir(st.az), 14).add(new THREE.Vector3(0, -1.0 * sc, 0));
    rm.group.updateMatrixWorld(true);
    roomLight.position.copy(rm.group.localToWorld(rm.lamp.clone()));
    roomLight.intensity = 2.2 * clamp01(roomK); roomLight.distance = 7 * sc;
  });
  if (activeRoom < 0) roomLight.intensity = 0;
  updateWindows(t);
  bloom.strength = .85 - .5 * litCount(t) / (dongsEnd * PER_DONG);   // 불 켜진 창이 많을수록 번짐을 줄여요

  // 글자
  show(el.cap, fadeWin(t, .15, 2.45, .35, .3));
  show(el.stat, fadeWin(t, 2.55, 4.0, .3, .25), 16);
  let tagA = 0, tagK = -1;
  slots.forEach((s, k) => { const a = fadeWin(t, s.a1 + .25, s.r0 + .15, .3, .3); if (a > tagA) { tagA = a; tagK = k; } });
  if (tagK >= 0) showTag(tagK);
  show(el.tag, tagA, 30);
  const cA = fadeWin(t, 16.1, 19.95, .3, .3);
  show(el.count, cA, 16);
  if (cA > 0) el.countNum.textContent = litCount(t).toLocaleString('ko-KR');
  const gA = fadeWin(t, 20.1, 22.95, .3, .3);
  show(el.goal, gA, 16);
  if (gA > 0) {
    const target = nextGoal ? nextGoal.at : Math.max(N, 1);
    const frac = nextGoal ? (N - prevAt) / (target - prevAt) : 1;
    const k = smr(seg(t, 20.4, 21.8));
    el.goalFill.style.width = (Math.max(.02, clamp01(frac)) * k * 100).toFixed(2) + '%';
    el.goalNum.textContent = Math.round(lerp(prevAt, N, k)).toLocaleString('ko-KR') + ' / ' + target.toLocaleString('ko-KR') + '세대';
  }
  show(el.end, fadeWin(t, 23.1, 99, .4, .3));

  renderer.info.reset();
  composer.render();
  return t;
}

/* ================= 화면 크기 · 후처리 ================= */
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .8, .55, .95);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const stage = $('stage');
function fit(){
  const vw = window.innerWidth, vh = window.innerHeight;
  const s = Math.min(vw / W, vh / H);
  stage.style.transform = 'translate(' + ((vw - W * s) / 2).toFixed(1) + 'px,' + ((vh - H * s) / 2).toFixed(1) + 'px) scale(' + s + ')';
  const pr = Math.max(.35, Math.min(window.devicePixelRatio || 1, 2) * s);
  renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
  composer.setPixelRatio(pr); composer.setSize(W, H);
}

/* ================= 재생 ================= */
const qs = new URLSearchParams(location.search);
const tParam = qs.has('t') ? parseFloat(qs.get('t')) : NaN;
let playing = false, t0 = 0, from = 0;
function loop(now){
  if (!playing) return;
  const t = from + (now - t0) / 1000;
  renderAt(t);
  if (t >= DUR) { playing = false; return; }
  requestAnimationFrame(loop);
}
function play(){
  if (playing) return;
  from = curT >= DUR ? 0 : curT;   // 끝난 뒤 다시 누르면 처음부터
  playing = true; el.hint.style.display = 'none';
  t0 = performance.now(); requestAnimationFrame(loop);
}
stage.addEventListener('pointerdown', play);
window.addEventListener('keydown', e => { if (e.code === 'Space' || e.key === 'Enter') play(); });
window.addEventListener('resize', () => { fit(); renderAt(curT); });

window.renderAt = renderAt;
window.REEL = { duration: DUR, residents: N, highlights: highlights.map(r => r.id), dongs: dongsEnd, day: dayNo, nextGoal,
  info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, t: curT, playing }) };

(async () => {
  try { await Promise.all(['500', '700', '800', '900'].map(w => document.fonts.load(w + ' 60px Pretendard', '랜선아파트세대'))); } catch (e) {}
  fit();
  // 폰트가 늦게 오면 옆벽 글씨를 다시 그려요
  dongs.forEach((D, d) => { const lab = D.g.children.find(m => m.material && m.material.map && m.geometry.type === 'PlaneGeometry'); if (lab) { lab.material.map.dispose(); lab.material.map = dongTexture((d + 1) + '동'); } });
  setCaption(el.cap, '[불 켜진 창문]은 전부', '[댓글 단 사람] 집이에요');
  setCaption(el.end, '댓글에 [직업+취미] 남기면', '다음 화에 [당신 방] 공개');
  tagShown = -2;
  renderAt(Number.isFinite(tParam) ? tParam : 0);
  if (Number.isFinite(tParam)) el.hint.style.display = 'none';
  document.body.classList.add('ready');
  window.REEL.ready = true;
})();
