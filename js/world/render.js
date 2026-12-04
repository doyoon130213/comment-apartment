/* 🖥️ 그리기 준비 — 렌더러 + 창문 빛 번짐(UnrealBloomPass) */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function createRenderer(canvas, opts = {}){
  const renderer = new THREE.WebGLRenderer(Object.assign({ canvas, antialias: false, powerPreference: 'high-performance' }, opts));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  return renderer;
}

// 장면 → (번짐) → 화면. w, h = 그림 크기(px). type: 반정밀 실수(기본) — 못 쓰는 기기는 THREE.UnsignedByteType
export function createComposer(renderer, scene, cam, w, h, type = THREE.HalfFloatType){
  const rt = new THREE.WebGLRenderTarget(w, h, { type, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), .8, .55, .95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return { composer, bloom, rt };
}

// 불 켜진 창이 많을수록 번짐을 약하게 (빽빽한 창의 빛이 겹치면 하얗게 뭉개져요). near: 가까이 볼수록 0에 가깝게 (0~1)
export const bloomFor = (litN, winTotal, near = 1) => Math.max(.04, (.85 - .5 * litN / Math.max(1, winTotal)) * Math.pow(1 / (1 + litN / 45), .8)) * near;
