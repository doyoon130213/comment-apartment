/* 🗺️ 미니맵 — 위에서 본 단지 + 장소 + 지금 보고 있는 곳(금색 테두리). 누르면 그곳으로 날아가요.
   처음 시점(az0)에서 본 방향이 위쪽이에요 → 화면 속 단지와 같은 모양으로 보여요 */
import { C, BD } from '../world/index.js';

// overlay(ctx, toMap) = 지도 위에 더 그릴 것 (길고양이 찾기: 찾은 고양이 · 힌트 자리)
export function createMinimap(el, complex, rig, az0, getView, onPick, places = [], overlay = null){
  const cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
  const { L, G, ND } = complex, hs = L.S / 2;
  const rx = Math.cos(az0), rz = -Math.sin(az0), dx = Math.sin(az0), dz = Math.cos(az0);   // 지도 → 오른쪽 · 아래(카메라 쪽)
  let size = 0, dpr = 1, s = 1, cx = 0, cy = 0;
  const toMap = (x, z) => { const a = x - L.x, b = z - L.z; return [cx + (a * rx + b * rz) * s, cy + (a * dx + b * dz) * s]; };
  const fromMap = (px, py) => { const a = (px - cx) / s, b = (py - cy) / s; return [L.x + a * rx + b * dx, L.z + a * rz + b * dz]; };

  function resize(){
    size = cv.clientWidth || 100; dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr);
    cx = cy = size / 2;
    s = (size / 2 - 7) / (hs * (Math.abs(Math.cos(az0)) + Math.abs(Math.sin(az0))));
  }
  const poly = (pts, fill, stroke, lw = 1) => {
    ctx.beginPath(); pts.forEach(([x, z], i) => { const [px, py] = toMap(x, z); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };
  function draw(){
    if (!size) resize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    poly([[L.x - hs, L.z - hs], [L.x + hs, L.z - hs], [L.x + hs, L.z + hs], [L.x - hs, L.z + hs]], C.green, C.brown, 2);
    const D = complex.deco;
    if (D.plot && complex.showPlot !== false) { const p = D.plot; poly([[p.x - 1.1, p.z - 1.1], [p.x + 1.1, p.z - 1.1], [p.x + 1.1, p.z + 1.1], [p.x - 1.1, p.z + 1.1]], C.brown); }
    places.forEach(p => poly(p.foot, p.col, C.dark));   // 관리사무소·경비실·공사장 …
    ctx.fillStyle = C.dg;
    (D.trees || []).forEach(t => { const [px, py] = toMap(t.x, t.z); ctx.beginPath(); ctx.arc(px, py, Math.max(1.2, .45 * s * t.s), 0, Math.PI * 2); ctx.fill(); });
    const hw = G.BW / 2, hd = BD / 2;
    for (let d = 0; d < ND; d++) {
      const p = G.dongPos(d);
      poly([[p.x - hw, p.z - hd], [p.x + hw, p.z - hd], [p.x + hw, p.z + hd], [p.x - hw, p.z + hd]], C.cream, C.mold);
      poly([[p.x - hw, p.z + hd - .35], [p.x + hw, p.z + hd - .35], [p.x + hw, p.z + hd], [p.x - hw, p.z + hd]], C.gold);   // 창문 쪽 (앞)
      const [px, py] = toMap(p.x, p.z);
      ctx.fillStyle = C.navy; ctx.font = '900 ' + Math.max(8, Math.round(s * 1.1)) + 'px Pretendard, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(d + 1), px, py + .5);
    }
    if (overlay) { const o = overlay(); if (o) o(ctx, toMap); }
    // 지금 보고 있는 곳
    const v = getView();
    const corners = [[v.x0, v.y0], [v.x1, v.y0], [v.x1, v.y1], [v.x0, v.y1]].map(([x, y]) => { const g = rig.groundAt(x, y, 0); return [g.x, g.z]; });
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, size, size); ctx.clip();
    poly(corners, 'rgba(255,192,97,.18)', C.gold, 2);
    ctx.restore();
  }
  // 누르면 그곳으로
  let down = null;
  el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; e.stopPropagation(); });
  el.addEventListener('pointerup', e => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (moved > 12) return;
    const b = cv.getBoundingClientRect(), [x, z] = fromMap(e.clientX - b.left, e.clientY - b.top);
    onPick(Math.max(L.x - hs, Math.min(L.x + hs, x)), Math.max(L.z - hs, Math.min(L.z + hs, z)));
  });
  return { draw, resize };
}
