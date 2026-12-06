/* 🎞️ 실내 화면 다듬기 (방·편의점에서만 켜요)
   · guard: 잘못된 숫자(NaN·무한대) 픽셀을 지워요. 빛 번짐(블룸)이 이런 픽셀 하나를 화면 전체로 퍼뜨려
     방이 통째로 사라지거나 네모나게 깨지는 걸 막아요
   · grade: 가장자리를 살짝 어둡게(비네트) + 어두운 곳은 보랏빛, 밝은 곳은 따뜻하게 → 영화 같은 색
   · env: 실내 반사광 (바닥·책상·냉장고 유리에 은은한 윤기) */
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { C } from '../world/index.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

export function guardPass(){
  return new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: VS,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  bool bad = any(isnan(c)) || any(isinf(c)) || c.r != c.r || c.g != c.g || c.b != c.b || max(max(c.r, c.g), c.b) > 6e4;
  gl_FragColor = vec4(bad ? vec3(0.0) : clamp(c, 0.0, 40.0), 1.0);
}`
  });
}

export function gradePass(){
  return new ShaderPass({
    uniforms: { tDiffuse: { value: null }, aspect: { value: .5 }, vig: { value: .42 }, shadowTint: { value: new THREE.Color(C.plum) }, warm: { value: new THREE.Color(C.pale) }, amount: { value: 1 } },
    vertexShader: VS,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float aspect; uniform float vig; uniform vec3 shadowTint; uniform vec3 warm; uniform float amount; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  vec2 d = (vUv - 0.5) * vec2(aspect, 1.0);
  float r = dot(d, d);
  c *= 1.0 - vig * amount * smoothstep(0.04, 0.42, r);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += shadowTint * 0.035 * amount * (1.0 - smoothstep(0.0, 0.18, l));
  c = mix(c, c * warm * 1.15, 0.1 * amount * smoothstep(0.35, 1.2, l));
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}`
  });
}

// 실내 반사광: 따뜻한 천장 · 노을빛 옆 · 어두운 바닥 (한 번만 만들어요)
export function makeEnv(renderer){
  const W = 256, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, C.cream); g.addColorStop(.35, C.peach); g.addColorStop(.5, C.coral); g.addColorStop(.62, C.plum); g.addColorStop(1, C.navy);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // 창문 두 개 (반사에 밝은 네모가 비쳐요)
  x.fillStyle = '#ffe3a6'; x.fillRect(W * .2, H * .3, W * .08, H * .12); x.fillRect(W * .64, H * .28, W * .06, H * .14);
  const t = new THREE.CanvasTexture(cv); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(t).texture;
  t.dispose(); pm.dispose();
  return env;
}
