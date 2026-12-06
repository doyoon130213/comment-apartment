/* 🔑 관리사무소장실 (@lanseon.apt 운영자의 방)
   · 관리사무소에서 '🔑 관리사무소장실 들어가 보기' · 주소 ?id=lanseon.apt 로도 바로
   · 방 뼈대는 주민 방과 같은 buildRoomSet (꾸민 방 모양 OFFICE_ROOM) + 여기서 더하는 소품:
     CCTV 모니터 · 열쇠함 · 공지판(입주민 수·다음 목표) · 단지 모형(불 켜진 창문) · 책상 명패 · 무전기
   · 숫자(입주민·동·일차)는 들어올 때마다 새로 그려요 */
import * as THREE from 'three';
import { C } from '../world/index.js';
import { canvasTex, FONT } from './interior.js';
import { tidyRoom } from '../room-style.js';
import { sfx } from './sfx.js';

export const OWNER_ID = 'lanseon.apt';
export const OFFICE_TITLE = '관리사무소장실';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HP = Math.PI / 2;

// 방 주인 (가짜 주민 · 주민 명단에는 없어요)
export function ownerResident(core){
  const job = '관리사무소장', hobby = '단지 순찰, 커피';
  const r = { id: OWNER_ID, key: OWNER_ID, job, hobby, tags: 0, date: '', i: -1, owner: true };
  try { Object.assign(r, core.matchEmojis(job, hobby)); } catch (e) { Object.assign(r, { jobList: ['🔑'], hobList: ['☕'], jobL: job, hobL: hobby }); }
  return r;
}

// 방 모양 (꾸민 방 JSON과 같은 모양 · 연말이라 창문엔 리스)
export const OFFICE_ROOM = tidyRoom({
  v: 1, paper: 'wainscot', wall: 'green', floor: 'wood', floorc: 'brown', rug: 'rect', rugc: 'indigo',
  bed: 'indigo', curtain: 'gold', fairy: true, fairyc: 'gold', lamp: 'warm', win: 'wreath', winc: 'gold',
  props: [{ k: 'parcels', x: 1.55, z: .45, r: 1 }, { k: 'cat', x: .2, z: .6, r: 3 }]
});

/* ---------- 그림들 ---------- */
// CCTV 화면: 밤 단지 + 불 켜진 창문 + REC
function cctvTex(cam, seed){
  let s = seed >>> 0 || 7; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  return canvasTex(256, 160, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, '#141a40'); g.addColorStop(1, '#2c2b66');
    x.fillStyle = g; x.fillRect(0, 0, 256, 160);
    for (let b = 0; b < 4; b++) {
      const bx = 18 + b * 58 + rnd() * 8, bw = 40, bh = 70 + rnd() * 50, by = 150 - bh;
      x.fillStyle = '#3a3566'; x.fillRect(bx, by, bw, bh);
      for (let yy = by + 6; yy < 146; yy += 9) for (let xx = bx + 5; xx < bx + bw - 4; xx += 8) {
        x.fillStyle = rnd() < .62 ? ['#ffcf7a', '#ffd98f', '#ffc061', '#ffe3a6'][Math.floor(rnd() * 4)] : '#2b2d55';
        x.fillRect(xx, yy, 5, 5);
      }
    }
    x.fillStyle = '#5b8f74'; x.fillRect(0, 150, 256, 10);
    x.fillStyle = 'rgba(255,255,255,.06)'; for (let yy = 0; yy < 160; yy += 4) x.fillRect(0, yy, 256, 1);
    x.font = '700 15px ' + FONT; x.fillStyle = '#fff8ec'; x.textBaseline = 'top'; x.fillText(cam, 8, 7);
    x.fillStyle = '#ff7a45'; x.beginPath(); x.arc(226, 15, 5, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff8ec'; x.font = '700 12px ' + FONT; x.fillText('REC', 196, 9);
  });
}
// 공지판
function noticeTex(info){
  const n = v => Number(v || 0).toLocaleString('ko-KR');
  return canvasTex(512, 384, (x) => {
    x.fillStyle = '#b88a5c'; x.fillRect(0, 0, 512, 384);
    x.fillStyle = '#c99c6c'; for (let i = 0; i < 300; i++) x.fillRect(Math.random() * 512, Math.random() * 384, 2, 2);
    const paper = (px, py, w, h, rot, col, draw) => {
      x.save(); x.translate(px + w / 2, py + h / 2); x.rotate(rot);
      x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(-w / 2 + 4, -h / 2 + 5, w, h);
      x.fillStyle = col; x.fillRect(-w / 2, -h / 2, w, h);
      x.fillStyle = '#ff7a45'; x.beginPath(); x.arc(0, -h / 2 + 10, 6, 0, Math.PI * 2); x.fill();
      x.translate(-w / 2, -h / 2); draw(w, h); x.restore();
    };
    x.textBaseline = 'top';
    paper(20, 18, 280, 200, -.02, '#fff8ec', (w) => {
      x.fillStyle = '#2b2d55'; x.font = '900 30px ' + FONT; x.fillText('📢 관리사무소 공지', 18, 24);
      x.font = '700 24px ' + FONT; x.fillText('입주민 ' + n(info.n) + '세대', 18, 74);
      x.fillText(n(info.day) + '일차 · ' + n(info.dongs) + '개 동', 18, 108);
      if (info.next) { x.fillStyle = '#ff7a45'; x.font = '800 22px ' + FONT; x.fillText('다음 목표: ' + info.next.name, 18, 146); x.fillStyle = '#2b2d55'; x.font = '600 18px ' + FONT; x.fillText(n(info.next.at) + '세대가 되면 열려요', 18, 176); }
    });
    paper(318, 26, 170, 150, .04, '#ffe3a6', () => {
      x.fillStyle = '#2b2d55'; x.font = '800 22px ' + FONT; x.fillText('✍️ 입주 신청', 14, 26);
      x.font = '600 18px ' + FONT; x.fillText('릴스 댓글에', 14, 64); x.fillText('직업 / 취미', 14, 90); x.fillText('한 줄이면 끝!', 14, 116);
    });
    paper(40, 240, 200, 120, .03, '#ffd9c0', () => {
      x.fillStyle = '#2b2d55'; x.font = '800 20px ' + FONT; x.fillText('🌙 밤 12시 이후', 14, 28); x.font = '600 18px ' + FONT; x.fillText('층간소음 조심 🙏', 14, 62);
    });
    paper(268, 206, 220, 150, -.03, '#fff8ec', () => {
      x.fillStyle = '#2b2d55'; x.font = '800 20px ' + FONT; x.fillText('📦 택배 보관 중', 14, 28);
      x.font = '600 17px ' + FONT; x.fillText('경비실에서 찾아가세요', 14, 62); x.fillText('(택배 배달 게임 🎮)', 14, 90);
    });
  });
}
// 명패
function plateTex(txt){
  return canvasTex(384, 96, (x) => {
    x.fillStyle = '#2b2d55'; x.fillRect(0, 0, 384, 96);
    x.strokeStyle = '#ffc061'; x.lineWidth = 6; x.strokeRect(6, 6, 372, 84);
    x.fillStyle = '#ffc061'; x.font = '900 44px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 192, 50);
  });
}

/* ---------- 소품 더하기 ---------- */
// set: buildRoomSet 결과 · info: { n, day, dongs, next: { name, at } | null, seed }
export function addOffice(set, info){
  const root = set.group, room = root.children[0];
  const mats = [], geos = [];
  const M = (color, o = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: .7, flatShading: true, ...o }); mats.push(m); return m; };
  const BOX = new THREE.BoxGeometry(1, 1, 1); geos.push(BOX);
  const box = (parent, mat, w, h, d, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(BOX, mat); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true; m.userData.keep = true; parent.add(m); return m;
  };
  const plane = (parent, tex, w, h, x, y, z, ry, emissive = false) => {
    const g = new THREE.PlaneGeometry(w, h); geos.push(g);
    const m = new THREE.Mesh(g, emissive ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: true }) : M('#ffffff', { map: tex, flatShading: false, roughness: .8 }));
    if (emissive) mats.push(m.material);
    m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = !emissive; m.userData.keep = true; parent.add(m); return m;
  };
  const extras = new THREE.Group(); extras.name = 'office-extras'; room.add(extras);

  // 1) 공지판 (뒷벽 · 창문 반대쪽)
  room.updateMatrixWorld(true);
  const wh = (set.hotspots || []).find(h => h.id === 'window');
  const winOnBack = !wh || Math.abs(wh.at.z + 2) < Math.abs(wh.at.x + 2);   // 창문이 뒷벽(z=-2)에 있나요, 왼벽(x=-2)에 있나요?
  const nTex = noticeTex(info);
  const board = new THREE.Group(); extras.add(board);
  box(board, M(C.brown), 1.08, .82, .04, 0, 0, 0);
  plane(board, nTex, 1.0, .75, 0, 0, .022, 0);
  // 공지판은 창문이 없는 벽 가운데 높이 1.55m
  if (winOnBack) { board.position.set(-1.96, 1.62, -.62); board.rotation.y = HP; }
  else { board.position.set(-.62, 1.62, -1.96); }

  // 2) 열쇠함 (공지판 옆, 같은 벽)
  const keys = new THREE.Group(); extras.add(keys);
  box(keys, M(C.dark), .5, .62, .08, 0, 0, 0);
  box(keys, M(C.mold), .44, .56, .02, 0, 0, .045);
  const keyCols = [C.gold, C.coral, C.blue, C.lg, C.peach, C.lilac];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const kx = -.15 + c * .1, ky = .2 - r * .13;
    box(keys, M(C.gray), .012, .012, .03, kx, ky, .06);
    box(keys, M(C.gold, { metalness: .5, roughness: .35 }), .018, .05, .008, kx, ky - .035, .07);
    box(keys, M(keyCols[(r * 4 + c) % keyCols.length]), .03, .022, .006, kx, ky - .075, .072);
  }
  if (winOnBack) { keys.position.set(-1.95, 1.55, 1.45); keys.rotation.y = HP; }
  else { keys.position.set(1.45, 1.55, -1.95); }

  // 3) 단지 모형 (작은 탁자 위 · 불 켜진 창문이 반짝)
  const model = new THREE.Group(); extras.add(model);
  box(model, M(C.brown), .62, .05, .46, 0, .5, 0);
  [[-.24, -.17], [.24, -.17], [-.24, .17], [.24, .17]].forEach(([x, z]) => box(model, M(C.brown), .04, .5, .04, x, .25, z));
  box(model, M(C.lg), .54, .03, .38, 0, .54, 0);
  const winTex = canvasTex(64, 128, (x) => {
    x.fillStyle = C.cream; x.fillRect(0, 0, 64, 128);
    for (let yy = 6; yy < 124; yy += 12) for (let xx = 6; xx < 60; xx += 12) { x.fillStyle = Math.random() < .65 ? '#ffcf7a' : '#2b2d55'; x.fillRect(xx, yy, 7, 7); }
  });
  const towerM = new THREE.MeshStandardMaterial({ map: winTex, emissive: new THREE.Color('#ffcf7a'), emissiveMap: winTex, emissiveIntensity: .55, roughness: .6 });
  mats.push(towerM);
  [[-.16, -.08, .26], [.0, -.1, .32], [.16, -.06, .22], [-.08, .1, .18], [.12, .1, .2]].forEach(([x, z, h]) => {
    const t = new THREE.Mesh(BOX, towerM); t.scale.set(.07, h, .05); t.position.set(x, .555 + h / 2, z); t.castShadow = true; t.userData.keep = true; model.add(t);
    box(model, M(C.gray), .074, .01, .054, x, .555 + h + .005, z);
  });
  [[-.22, .14], [.22, -.15], [.2, .15]].forEach(([x, z]) => { box(model, M(C.dg), .03, .05, .03, x, .58, z); });
  model.position.set(1.25, 0, -.35); model.rotation.y = -.3;

  // 4) CCTV 모니터 두 대 + 명패 + 무전기 (책상 위 → 책상을 못 찾으면 모형 탁자 옆 작은 책상)
  let desk = null;
  room.traverse(o => { if (!desk && o.isGroup && o.userData && o.userData.isDesk) desk = o; });
  const deskTop = new THREE.Group(); extras.add(deskTop);
  const cams = ['CAM 01 · 1동', 'CAM 02 · 놀이터'];
  cams.forEach((cam, i) => {
    const mon = new THREE.Group(); deskTop.add(mon);
    box(mon, M(C.dark), .34, .23, .03, 0, .2, 0);
    plane(mon, cctvTex(cam, (info.seed || 1) + i * 77), .31, .2, 0, .2, .017, 0, true);
    box(mon, M(C.dark), .04, .09, .04, 0, .05, -.01); box(mon, M(C.dark), .14, .012, .09, 0, .006, 0);
    mon.position.set(i ? .19 : -.19, 0, -.04); mon.rotation.y = i ? -.18 : .18;
  });
  const plate = plane(deskTop, plateTex(OFFICE_TITLE), .3, .075, -.02, .05, .2, 0); plate.rotation.x = -.35;
  box(deskTop, M(C.dark), .05, .03, .1, 0, .036, .2).rotation.x = -.35;
  const radio = new THREE.Group(); deskTop.add(radio);
  box(radio, M(C.dark), .05, .1, .03, 0, .05, 0); box(radio, M(C.dark), .008, .07, .008, .015, .13, 0); box(radio, M(C.orange), .03, .02, .005, 0, .07, .017);
  radio.position.set(.36, 0, .14); radio.rotation.y = -.5;
  // 머그잔
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(.03, .028, .07, 12), M(C.cream)); geos.push(mug.geometry);
  mug.position.set(-.38, .035, .16); mug.castShadow = true; mug.userData.keep = true; deskTop.add(mug);
  if (desk) {
    desk.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(desk), c = b.getCenter(V(0, 0, 0));
    deskTop.position.set(c.x, b.max.y + .002, c.z);
    deskTop.rotation.y = desk.rotation.y;
  } else {
    // 작은 책상 (모형 탁자 앞쪽)
    box(extras, M(C.brown), .9, .05, .5, .3, .76, -1.5); [[-.4, -.2], [.4, -.2], [-.4, .2], [.4, .2]].forEach(([x, z]) => box(extras, M(C.brown), .04, .76, .04, .3 + x, .38, -1.5 + z));
    deskTop.position.set(.3, .785, -1.55);
  }

  // 5) 누를 수 있는 것
  const at = (o, dy = .1) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(V(0, 0, 0)); return V(c.x, b.max.y + dy, c.z); };
  const n = v => Number(v || 0).toLocaleString('ko-KR');
  if (!set.edit) {
    set.hotspots.push(
      { id: 'notice', emoji: '📢', name: '공지판', obj: board, at: at(board, .08), pad: .1,
        tap(S){ sfx.play('pop'); S.say(this.at, '<b>📢 입주민 ' + n(info.n) + '세대</b>' + (info.next ? ' · 다음 목표 <b>' + info.next.name + '</b>' : '')); } },
      { id: 'keys', emoji: '🔑', name: '열쇠함', obj: keys, at: at(keys, .08), pad: .1,
        tap(S){ sfx.play('tick'); S.say(this.at, '🔑 <b>' + n(info.n) + '세대</b> 열쇠가 다 여기 있어요'); } },
      { id: 'model', emoji: '🏙️', name: '단지 모형', obj: model, at: at(model, .08), pad: .1,
        tap(S){ sfx.play('pop'); S.say(this.at, '🏙️ <b>' + n(info.dongs) + '개 동</b> 단지 모형 · 댓글이 늘면 더 커져요'); } },
      { id: 'cctv', emoji: '📹', name: 'CCTV', obj: deskTop, at: at(deskTop, .1), pad: .1,
        tap(S){ sfx.play('tick'); S.say(this.at, '📹 오늘도 <b>단지 이상 없음</b> 👌'); } }
    );
  }
  const dispose0 = set.dispose;
  set.dispose = () => { dispose0(); mats.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); geos.forEach(g => g.dispose()); };
  set.id = 'office';
  return set;
}
