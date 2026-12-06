/* 📦 택배 배달 (경비실) — 40초. 위에 "1동 302호 택배!"가 뜨면 단지 정면 화면에서 그 집 창문을 눌러요.
   맞히면 +10점 · 창문 반짝 · 연속으로 맞히면 보너스(최대 +10) · 틀리면 −3점.
   호수는 실제 주민 집 위주로 내고, 주민이 적으면 빈집 호수도 섞어요. 주민 집이면 "@아이디 님 택배 완료!" 말풍선.
   동이 여러 개면 그 호수가 있는 동 앞으로 카메라가 옮겨 가요 (앞을 가리는 동은 잠깐 숨겨요). */
import * as THREE from 'three';
import { basis, PL, FH, BD, UW } from '../world/index.js';
import { $, esc } from './ui.js';

const AZG = 25 * Math.PI / 180;   // 정면에서 살짝 오른쪽 → 옆벽 'N동' 글씨가 보이고, 한 줄 3동이 서로 안 가려요
const HINT_AFTER = 6;             // 이만큼(초) 못 찾으면 그 창문에 테두리 힌트

export function createParcel(env){
  const { complex, rig, G, residents } = env;
  const N = residents.length, PER = G.PER;
  const fx = $('gfx'), banner = $('gBanner'), combo = $('gCombo');
  let tgt = -1, pending = -1, tgtAt = 0, cur = -1, recent = [], streak = 0, bestStreak = 0, hits = 0, miss = 0, nT = 0, empties = [], nUnits = 0, hinted = false;
  let labels = [], ring = null;
  const rnd = Math.random;   // 판마다 달라요

  /* ---------- 문제 고르기 ---------- */
  function pick(){
    const pRes = N >= 15 ? .85 : N / 15 * .85;   // 주민이 적을수록 빈집이 많이 섞여요
    const useRes = N > 0 && (!empties.length || rnd() < pRes);
    const ok = i => i !== tgt && !recent.includes(i);
    const stay = complex.ND > 1 && cur >= 0 && rnd() < .55;   // 같은 동에 머무를 때가 많게 (카메라가 덜 날아다녀요)
    let c = [];
    if (useRes) {
      if (stay) { const a = cur * G.PER_DONG, b = Math.min(N, a + G.PER_DONG); for (let i = a; i < b; i++) if (ok(i)) c.push(i); }
      if (!c.length) for (let i = 0; i < N; i++) if (ok(i)) c.push(i);
    } else {
      c = empties.filter(ok);
      if (stay) { const s = c.filter(i => G.dongOf(i) === cur); if (s.length) c = s; }
    }
    if (!c.length) c = useRes ? Array.from({ length: N }, (_, i) => i) : empties.slice();
    if (!c.length) c = complex.units();
    return c[Math.floor(rnd() * c.length)];
  }

  /* ---------- 카메라: 그 동 정면이 배너와 메뉴 사이에 꽉 차게 ---------- */
  function frontState(d){
    const p = G.dongPos(d), top = PL + complex.F[d] * FH + .45, pts = [];
    for (const dx of [-G.BW / 2 - .1, G.BW / 2 + .75]) for (const dz of [-BD / 2, BD / 2 + .1]) for (const y of [-.05, top]) pts.push(new THREE.Vector3(p.x + dx, y, p.z + dz));
    const bb = banner.getBoundingClientRect(), mt = $('menu').getBoundingClientRect().top;
    return rig.fit(pts, AZG, { x0: 46, x1: rig.w - 10, y0: bb.bottom + 10, y1: mt - 30 }, 1, 0);
  }
  function go(d, dur = .45){
    cur = d;
    const B = basis(AZG), pd = G.dongPos(d), half = G.BW / 2 * Math.cos(AZG) + BD / 2 * Math.sin(AZG) + .7, v = new THREE.Vector3();
    for (let e = 0; e < complex.ND; e++) {
      if (e === d) { complex.setDongVisible(e, true); continue; }
      v.copy(G.dongPos(e)).sub(pd);
      complex.setDongVisible(e, !(Math.abs(v.dot(B.r)) < 2 * half && v.dot(B.d) > 0));   // 앞에서 가리는 동만 숨겨요
    }
    makeLabels(d);
    return rig.flyTo(frontState(d), dur);
  }

  /* ---------- 화면 위 글자 (층 · 호 번호, 힌트 테두리) ---------- */
  function makeLabels(d){
    labels.forEach(l => l.el.remove()); labels = [];
    const p = G.dongPos(d), F = complex.F[d];
    for (let f = 0; f < F; f++) {
      const el = document.createElement('div'); el.className = 'flab'; el.innerHTML = '<span>' + (f + 1) + '층</span>'; fx.appendChild(el);
      labels.push({ el, P: new THREE.Vector3(p.x - G.BW / 2 - .06, PL + (f + .5) * FH + .03, p.z + BD / 2), kind: 'f' });
    }
    for (let u = 0; u < PER; u++) {
      const el = document.createElement('div'); el.className = 'clab'; el.innerHTML = '<span>' + String(u + 1).padStart(2, '0') + '</span>'; fx.appendChild(el);
      labels.push({ el, P: new THREE.Vector3(p.x + (u - (PER - 1) / 2) * UW, 0, p.z + BD / 2 + .1), kind: 'c' });
    }
  }
  function winRect(i){
    const c = G.winWorld(i), xs = [], ys = [];
    [[-.37, -.18], [.37, -.18], [.37, .18], [-.37, .18]].forEach(([a, b]) => { const s = rig.toScreen(new THREE.Vector3(c.x + a, c.y + b, c.z)); xs.push(s.x); ys.push(s.y); });
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, top: y0 };
  }
  function place(el, x, y){ el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }
  // 잠깐 떴다 사라지는 것 (+10 · 말풍선 · 반짝) — 가운데 x, 위 y. 화면 밖으로 안 나가게
  function once(cls, html, x, y, ms){
    const el = document.createElement('div'); el.className = cls; el.innerHTML = html; fx.appendChild(el);
    const W = rig.w, w = el.offsetWidth;
    if (w > W - 16) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * (W - 16) / w).toFixed(1) + 'px';   // 긴 아이디도 자르지 않고 글자를 줄여요
    const w2 = el.offsetWidth;
    el.style.left = Math.max(8, Math.min(W - 8 - w2, x - w2 / 2)).toFixed(1) + 'px';
    el.style.top = Math.max(4, y).toFixed(1) + 'px';
    setTimeout(() => el.remove(), ms);
    return el;
  }
  function showRing(on){
    if (!ring) { ring = document.createElement('div'); ring.className = 'gring'; ring.innerHTML = '<i>여기!</i>'; fx.appendChild(ring); }
    ring.style.display = on ? 'block' : 'none';
  }

  /* ---------- 배너 ---------- */
  function hintText(i){ return (G.floorOf(i) + 1) + '층 · 왼쪽에서 ' + (i % PER + 1) + '번째'; }
  function showTarget(){
    const sub = nT <= 3 ? hintText(tgt) : (N && tgt < N ? '누구네 집일까요? 창문을 눌러요' : '빈집이어도 배달은 해야죠!');
    banner.innerHTML = '<span class="gb">📦 <em>' + esc(G.unitName(tgt)) + '</em> 택배!</span><span class="gs">' + esc(sub) + '</span>';
    banner.classList.remove('pop', 'shake'); void banner.offsetWidth; banner.classList.add('pop');
    hinted = false; showRing(false);
  }
  function setCombo(){
    combo.textContent = streak >= 2 ? '🔥×' + streak : '';
    combo.classList.toggle('on', streak >= 2);
    if (streak >= 2) { combo.classList.remove('pop'); void combo.offsetWidth; combo.classList.add('pop'); }
  }
  function next(ctx){
    if (tgt >= 0) { recent.push(tgt); if (recent.length > Math.min(6, Math.floor(nUnits / 2))) recent.shift(); }
    tgt = pick(); tgtAt = ctx.t; nT++;
    if (G.dongOf(tgt) !== cur) go(G.dongOf(tgt));
    showTarget();
  }

  /* ---------- 게임 틀이 부르는 것 ---------- */
  return {
    id: 'parcel', title: '택배 배달', emoji: '📦', dur: 40,
    rule: '위에 뜬 호수의 창문을 눌러 택배를 배달해요',
    notes: ['40초 동안 맞히면 <b>+10점</b>, 연속으로 맞히면 보너스', '틀린 집을 누르면 <b>−3점</b>', '<b>302호</b> = 3층 · 왼쪽에서 2번째 집'],
    async enter(){
      const all = complex.units(); nUnits = all.length; empties = all.filter(i => i >= N);
      recent = []; streak = bestStreak = hits = miss = nT = 0; tgt = -1; cur = -1;
      complex.setMarkVisible(false);
      fx.querySelectorAll('.gpop,.gbub,.gspark').forEach(e => e.remove());
      setCombo();
      banner.innerHTML = '<span class="gb">📦 택배 배달 준비!</span><span class="gs">호수를 보고 그 집 창문을 눌러요</span>';
      banner.classList.remove('pop', 'shake');
      pending = pick();
      await go(G.dongOf(pending), .9);
      return true;
    },
    begin(ctx){ tgt = pending; tgtAt = ctx.t; nT = 1; if (G.dongOf(tgt) !== cur) go(G.dongOf(tgt)); showTarget(); },
    tick(ctx, t){
      if (tgt >= 0 && !hinted && t - tgtAt > HINT_AFTER) {   // 오래 못 찾으면 테두리 + 위치 힌트
        hinted = true; showRing(true);
        const gs = banner.querySelector('.gs'); if (gs) gs.textContent = hintText(tgt);
      }
    },
    tap(ctx, x, y){
      if (rig.flying() || tgt < 0) return;
      const hit = complex.pick(rig.ray(x, y));
      if (!hit || hit.i < 0) return;   // 벽·옥상·땅은 그냥 넘어가요
      const i = hit.i, r = winRect(i);
      if (i === tgt) {
        streak++; hits++; bestStreak = Math.max(bestStreak, streak);
        const pts = 10 + Math.min(10, (streak - 1) * 2);
        ctx.add(pts); ctx.sfx('ding');
        complex.flash(i, 'gold');
        once('gspark', '', r.x, r.y, 600);
        once('gpop', '+' + pts + (streak >= 2 ? '<small>' + streak + '연속</small>' : ''), r.x, r.y - 14, 900);
        once('gbub', i < N ? '<b>@' + esc(residents[i].id) + '</b> 님 택배 완료!' : '택배 완료! <small>(아직 빈집)</small>', r.x, r.top - 46, 1500);
        setCombo();
        next(ctx);
      } else {
        streak = 0; miss++;
        ctx.add(-3); ctx.sfx('fail');
        complex.flash(i, 'bad');
        once('gpop bad', '−3', r.x, r.y - 14, 900);
        banner.classList.remove('pop', 'shake'); void banner.offsetWidth; banner.classList.add('shake');
        setCombo();
      }
    },
    // 매 장면: 층·호 번호와 힌트 테두리가 카메라를 따라가요
    frame(){
      if (!labels.length) return;
      const off = rig.flying();
      labels.forEach(l => {
        const s = rig.toScreen(l.P);
        if (l.kind === 'f') place(l.el, s.x - 6, s.y); else place(l.el, s.x, s.y + 4);
      });
      fx.classList.toggle('moving', off);
      if (ring && hinted && tgt >= 0) { const r = winRect(tgt); ring.style.width = (r.w + 10).toFixed(0) + 'px'; ring.style.height = (r.h + 10).toFixed(0) + 'px'; place(ring, r.x - r.w / 2 - 5, r.y - r.h / 2 - 5); }
    },
    end(){
      tgt = -1; showRing(false);
      banner.innerHTML = '<span class="gb">⏰ 시간 끝!</span><span class="gs">배달 ' + hits + '건</span>';
    },
    stats: () => [['배달', hits + '건'], ['최고 연속', bestStreak + '번'], ['실수', miss + '번']],
    layout(){ if (cur >= 0) rig.apply(frontState(cur)); },
    cleanup(){
      labels.forEach(l => l.el.remove()); labels = [];
      fx.innerHTML = ''; ring = null; fx.classList.remove('moving');
      for (let e = 0; e < complex.ND; e++) complex.setDongVisible(e, true);
      complex.setMarkVisible(true);
      banner.innerHTML = ''; combo.textContent = ''; combo.classList.remove('on');
      tgt = -1; cur = -1;
    },
    // 테스트용: 지금 문제
    target: () => tgt
  };
}
