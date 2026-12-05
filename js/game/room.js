/* 🛋️ 방 보기 — 릴스와 같은 buildRoom 방(같은 아이디 = 같은 주사위 = 같은 방)을 창문에서 꺼내 크게 보여줘요.
   손가락(마우스)으로 좌우로 밀면 ±40도까지 돌아가요. 뒤 단지는 살짝 어둡게 */
import * as THREE from 'three';
import { buildRoom } from '../reel-props.js';
import { $, esc, fitText } from './ui.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const clamp01 = x => clamp(x, 0, 1);
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = x => 1 - Math.pow(1 - x, 3);
const smr = x => x * x * x * (x * (x * 6 - 15) + 10);
const backOut = x => { const c1 = 1.0, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };   // 릴스와 같은 살짝 튕김
const YAW_MAX = 40 * Math.PI / 180;
const POP = .5, OUT = .28;
const DIM = .84;   // 방 뒤 단지를 덮는 남색 막 (0.5 → 0.84: 불 켜진 창이 아주 밝아서 이만큼 덮어야 배경이 40%쯤 어두워져요 → 방이 돋보여요)
const Y = new THREE.Vector3(0, 1, 0);

export function createRoomView(scene, rig, core, canvas){
  // 방 불빛 (스탠드) — 처음부터 장면에 두고 세기만 바꿔요 (빛 개수가 바뀌면 그림 준비를 다시 해야 해서 끊겨요)
  const roomLight = new THREE.PointLight('#ffd98f', 0, 7, 1.2); scene.add(roomLight);
  const dimMat = new THREE.MeshBasicMaterial({ color: '#141a40', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const dimPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), dimMat); dimPlane.visible = false; scene.add(dimPlane);
  let cur = null, drag = null, moved = false;

  function build(r){
    const rm = buildRoom(r, core ? core.rng(core.hash('reel-room|' + r.key)) : Math.random);   // 릴스와 같은 주사위
    rm.group.updateMatrixWorld(true);
    const bx = new THREE.Box3().setFromObject(rm.group);
    rm.corners = [];
    for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) rm.corners.push(new THREE.Vector3(x, y, z));
    rm.group.visible = false; scene.add(rm.group);
    return rm;
  }
  function dispose(rm){
    scene.remove(rm.group);
    rm.group.traverse(o => { if (o.isMesh && o.material && o.material.map) { o.material.map.dispose(); o.material.dispose(); o.geometry.dispose(); } });   // 액자 그림만 (재료·모양은 같이 써요)
  }
  const qFor = (az, yaw) => new THREE.Quaternion().setFromAxisAngle(Y, az - Math.PI / 4 + yaw);   // 릴스처럼 방 모서리가 카메라를 봐요

  // 화면 자리 계산 (카메라는 방 보는 동안 멈춰 있어요)
  function layout(area){
    const cam = rig.cam, T = rig.controls.target.clone();
    const r = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(cam.quaternion);
    const H = rig.H0 / cam.zoom, k = 2 * H / rig.h, az = Math.atan2(cam.position.x - T.x, cam.position.z - T.z);
    const availW = Math.min(rig.w * .9, 560), availH = Math.max(60, area.bottom - area.top);
    let S = Infinity, c0 = null; const v = new THREE.Vector3();
    for (let s = -4; s <= 4; s++) {   // ±40도 어디로 돌려도 화면 안에 들어오는 크기
      const q = qFor(az, s * 10 * Math.PI / 180); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      cur.rm.corners.forEach(c => { v.copy(c).applyQuaternion(q); const X = v.dot(r), Yv = v.dot(u); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Yv); y1 = Math.max(y1, Yv); });
      S = Math.min(S, availW * k / (x1 - x0), availH * k / (y1 - y0));
      if (s === 0) c0 = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    }
    const W = cur.win.clone().sub(T);
    // sx, sy = 방 가운데가 올 자리 (화면 가로 한가운데, area의 세로 가운데) — 화면 가운데(T)에서 잰 m
    return { T, r, u, d, k, H, S, c0, az, sx: 0, sy: -((area.top + area.bottom) / 2 - rig.h / 2) * k, wr: W.dot(r), wu: W.dot(u) };
  }
  function place(a, m){
    const L = cur.lay, g = cur.rm.group, s = Math.max(.001, L.S * a);
    const Cr = lerp(L.wr, L.sx, m), Cu = lerp(L.wu, L.sy, m);
    g.quaternion.copy(qFor(L.az, cur.yaw)); g.scale.setScalar(s);
    g.position.copy(L.T).addScaledVector(L.r, Cr - s * L.c0.x).addScaledVector(L.u, Cu - s * L.c0.y).addScaledVector(L.d, 40);   // 다른 건물보다 늘 앞에
    g.visible = true; g.updateMatrixWorld(true);
    roomLight.position.copy(g.localToWorld(cur.rm.lamp.clone()));
    roomLight.intensity = 2.2 * clamp01(a); roomLight.distance = 7 * s;
    const hw = L.H * rig.w / rig.h;
    dimPlane.position.copy(L.T).addScaledVector(L.d, 30); dimPlane.quaternion.copy(rig.cam.quaternion);
    dimPlane.scale.set(hw * 2.4, L.H * 2.4, 1); dimMat.opacity = DIM * clamp01(Math.min(1, a)); dimPlane.visible = true;
  }

  // 좌우로 밀어서 돌려 보기
  canvas.addEventListener('pointerdown', e => { if (!cur || cur.out != null || !e.isPrimary) return; drag = { id: e.pointerId, x: e.clientX, yaw: cur.yaw }; });
  window.addEventListener('pointermove', e => {
    if (!drag || !cur || e.pointerId !== drag.id) return;
    const y = clamp(drag.yaw + (e.clientX - drag.x) * .0075, -YAW_MAX, YAW_MAX);
    if (y !== cur.yaw) { cur.yaw = y; moved = true; if (cur.onTurn) { cur.onTurn(); cur.onTurn = null; } }
  }, { passive: true });
  const endDrag = e => { if (drag && e.pointerId === drag.id) drag = null; };
  window.addEventListener('pointerup', endDrag, { passive: true });
  window.addEventListener('pointercancel', endDrag, { passive: true });

  const view = {
    isOpen: () => !!cur && cur.out == null,
    current: () => cur && cur.r,
    // 이름표 채우기: "1동 302호" + "@아이디 님의 방" + 직업·취미 칩 + "○일차 입주" (+ 1호 배지)
    fillTag(r, info){
      $('rmUnit').textContent = info.unit;
      $('rmBadge').hidden = !info.first;
      $('rmDay').textContent = info.day ? info.day + '일차 입주' : '';
      $('rmName').innerHTML = '<span class="id">@' + esc(r.id) + '</span><span class="nim"> 님의 방</span>';
      const jobE = (r.jobList && r.jobList[0]) || '', hobE = (r.hobList && r.hobList[0]) || '';
      $('rmChips').innerHTML = [[jobE, r.jobL], [hobE, r.hobL]].filter(c => c[1]).map(c => '<span class="chip">' + esc((c[0] ? c[0] + ' ' : '') + c[1]) + '</span>').join('');
      $('rmPrev').disabled = !info.prev; $('rmNext').disabled = !info.next;
      view.fitTag();
    },
    fitTag(){
      fitText($('rmName'), 25, 11);   // 아이디는 자르지 않고 글자를 줄여요
      document.querySelectorAll('#rmChips .chip').forEach(n => fitText(n, 15, 10));
    },
    // 창문(win)에서 방이 튀어나와요. area = 방이 들어갈 화면 칸 {top, bottom}(px)
    open(r, win, area, now, onTurn){
      if (cur) { dispose(cur.rm); cur = null; }
      cur = { r, rm: build(r), win: win.clone(), yaw: 0, t0: now, out: null, onTurn };
      cur.lay = layout(area);
      place(.001, 0);
      moved = true;
    },
    relayout(area){ if (cur) { cur.lay = layout(area); moved = true; } },
    // 닫기 (instant = 애니메이션 없이 바로)
    close(instant, now){
      if (!cur) return;
      if (instant) { dispose(cur.rm); cur = null; roomLight.intensity = 0; dimPlane.visible = false; moved = true; return; }
      if (cur.out == null) cur.out = now;
    },
    // 매 장면 — 움직이는 중이면 true
    tick(now){
      if (!cur) return false;
      if (cur.out != null) {
        const o = seg(now, cur.out, cur.out + OUT), a = 1 - smr(o);
        if (o >= 1) { dispose(cur.rm); cur = null; roomLight.intensity = 0; dimPlane.visible = false; return true; }
        place(a, a); return true;
      }
      const t = now - cur.t0;
      place(backOut(seg(t, 0, POP)), easeOut(seg(t, 0, POP)));
      const busy = t < POP + .05 || moved || !!drag;
      moved = false;
      return busy;
    }
  };
  return view;
}
