/* 🛋️ 릴스 실내 무대 (reel.html 첫 4초 'comment' · 게임 맛보기)
   게임 방 보기와 같은 방(js/game/myroom.js buildRoomSet + interior.js · surfaces.js · post.js)을
   원근 카메라로 보여줘요. 게임과 달리 모든 움직임(스탠드·벽·먼지·꼬마전구·창밖 풍경)을 시간 t로만 계산해요.
   · 단지(정사영)와 같은 그림판(renderer · composer)을 쓰고, 그리는 장면만 바꿔요 (게임 main.js와 같은 방법) */
import * as THREE from 'three';
import { buildRoomSet } from './game/myroom.js';
import { makeEnv, guardPass, gradePass } from './game/post.js';
import { wallpaperTex } from './game/surfaces.js';
import { makeProp } from './reel-props.js';
import { C } from './world/index.js';

const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const lerp = (a, b, k) => a + (b - a) * k;
const ease = x => x * x * (3 - 2 * x);
const deg = Math.PI / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lookDir = (yaw, pitch) => V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

export function createRoomStage({ renderer, composer, core, sky, W = 1080, H = 1920 }){
  const scene = new THREE.Scene();
  scene.background = sky;
  try { scene.environment = makeEnv(renderer); scene.environmentIntensity = .32; } catch (e) { /* 반사광 없이 */ }
  const cam = new THREE.PerspectiveCamera(30, W / H, .03, 200);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // 실내 전용 화면 다듬기 (게임과 같아요): 잘못된 픽셀 지우기(번짐 전) → 비네트·색감(번짐 뒤)
  const guard = guardPass(), grade = gradePass();
  composer.insertPass(guard, 1); composer.insertPass(grade, 3);
  guard.enabled = grade.enabled = false;
  grade.uniforms.aspect.value = W / H;
  const rp = composer.passes[0];

  // 방 하나 만들기 (게임과 같은 주사위 · 먼지 자리처럼 원래 아무렇게나 정하는 것도 아이디로 고정)
  function addSet(r, opt = {}){
    const R0 = Math.random;
    Math.random = core ? core.rng(core.hash('reel-set|' + r.key)) : R0;
    let set;
    try { set = buildRoomSet(r, Object.assign({ core }, opt)); }
    finally { Math.random = R0; }
    set.group.visible = false;
    scene.add(set.group);
    set.center = set.box.getCenter(new THREE.Vector3());
    set.corners = [];
    const b = set.box;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y + .45, b.max.y]) for (const z of [b.min.z, b.max.z]) set.corners.push(V(x, y, z));
    return set;
  }

  // 방(밖에서 보기)이 화면 rect(px) 안에 꽉 차게: 카메라 자리 + 화면 위아래 밀기(offY)
  function fitPose(set, az, el, fov, R){
    const dir = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const tgt = set.target.clone();
    const asp = W / H, ty = Math.tan(fov * deg / 2), tx = ty * asp;
    const f = dir.clone().negate(), r = new THREE.Vector3().crossVectors(f, V(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, f);
    const span = d => {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      set.corners.forEach(c => {
        const v = c.clone().sub(tgt), zz = d - v.dot(dir);   // 카메라에서 앞쪽 거리
        const X = v.dot(r) / (zz * tx), Y = v.dot(u) / (zz * ty);
        x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
      });
      return { x0, x1, y0, y1 };
    };
    // 거리 찾기: 가로·세로 중 더 꽉 차는 쪽이 rect에 맞게
    let lo = 2, hi = 200;
    for (let i = 0; i < 40; i++) {
      const d = (lo + hi) / 2, s = span(d);
      const wpx = (s.x1 - s.x0) / 2 * W, hpx = (s.y1 - s.y0) / 2 * H;
      if (wpx > R.x1 - R.x0 || hpx > R.y1 - R.y0) lo = d; else hi = d;
    }
    const d = hi, s = span(d);
    // 방 그림 가운데를 rect 가운데로 (가로는 그대로 두고 세로만 밀어요)
    const cyNow = H / 2 - (s.y0 + s.y1) / 4 * H;
    const offY = cyNow - (R.y0 + R.y1) / 2;
    return { pos: tgt.clone().addScaledVector(dir, d), target: tgt, fov, offY };
  }
  const lookPose = (set, yawAdd = 0) => {
    const L = set.look;
    return { pos: L.pos.clone(), target: L.pos.clone().add(lookDir(L.yaw + yawAdd, L.pitch)), fov: L.fov, offY: 0 };
  };
  const lerpPose = (A, B, k) => ({ pos: A.pos.clone().lerp(B.pos, k), target: A.target.clone().lerp(B.target, k), fov: lerp(A.fov, B.fov, k), offY: lerp(A.offY, B.offY, k) });
  function applyPose(P){
    cam.fov = P.fov;
    cam.position.copy(P.pos); cam.up.set(0, 1, 0); cam.lookAt(P.target);
    cam.setViewOffset(W, H, 0, P.offY, W, H);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }
  const insideRoom = p => p.x < 1.96 && p.z < 1.96 && p.x > -1.96 && p.z > -1.96 && p.y < 2.56 && p.y > 0;

  // 방 움직이기 (모두 t로): lampK 스탠드 0~1 · enclK 방 안 벽·천장 0~1 · open 커튼 열림
  function drive(set, t, { lampK = 1, enclK = 0, open = 1, scale = 1, bufH = H } = {}){
    const P = set.parts;
    set.group.scale.setScalar(Math.max(.001, scale));
    set.group.position.copy(set.center).multiplyScalar(1 - Math.max(.001, scale));
    const flick = 1 + .015 * Math.sin(t * 13) + .01 * Math.sin(t * 7.3);
    P.lamp.intensity = 5 * lampK * flick;
    if (P.shade) P.shade.material = lampK > .5 ? P.shadeLit : P.shadeOff;
    P.hemi.intensity = .42 + .3 * lampK;
    const e = ease(clamp01(enclK));
    P.ceil.intensity = .6 * (.35 + .65 * lampK) * e;
    P.encl.visible = enclK > 0; P.wallsG.position.y = -2.75 * (1 - e); P.ceilG.position.y = 1.4 * (1 - e);
    P.sun.intensity = 26 * (.12 + .88 * open);
    P.shaft.material.uniforms.alpha.value = .2 * open * (.75 + .25 * (1 - lampK));
    const du = P.dust.material.uniforms;
    du.alpha.value = (.25 + .6 * open) * (1 - .5 * e); du.time.value = t;
    du.scale.value = cam.projectionMatrix.elements[5] * bufH * .5;
    P.fairy.tick(t, 1);
    set.group.updateMatrixWorld(true);
    if (P.view) P.view.material.uniforms.camL.value.copy(P.view.worldToLocal(cam.position.clone()));
    P.bloom.strength = lerp(.5, .24, e); P.bloom.threshold = lerp(.92, 1.05, e);
    return P.bloom;
  }

  // 게임 맛보기: 꾸미기 전·후 (벽지 바꾸고 화분이 뽁)
  function makeDecorate(set, seed){
    const P = set.parts, walls = P.walls || [];
    const orig = walls.map(w => w.material);
    const alt = new THREE.MeshStandardMaterial({ map: wallpaperTex(C.lilac, 'stripe', seed), roughness: .92 });
    const prop = makeProp('plant');
    prop.position.set(-1.45, 0, 1.25); prop.visible = false;
    set.group.children[0].add(prop);
    return k => {   // k: 0 = 원래 방, >0 = 꾸민 방 (화분이 튀어나오는 정도)
      walls.forEach((w, i) => { w.material = k > 0 ? alt : orig[i]; });
      prop.visible = k > 0;
      if (k > 0) { const c1 = 1.70158, c3 = c1 + 1, x = clamp01(k); prop.scale.setScalar(Math.max(.01, 1.25 * (1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)))); }
    };
  }

  // 이 장면으로 그리기 (단지 ↔ 실내 바꾸기)
  function use(on, bloomPass, b){
    if (on) {
      rp.scene = scene; rp.camera = cam;
      renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
      guard.enabled = grade.enabled = true;
      if (b) { bloomPass.strength = b.strength; bloomPass.radius = .6; bloomPass.threshold = b.threshold; }
    } else {
      guard.enabled = grade.enabled = false;
      renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1;
    }
  }
  return { scene, cam, addSet, fitPose, lookPose, lerpPose, applyPose, insideRoom, drive, makeDecorate, use, rp };
}
