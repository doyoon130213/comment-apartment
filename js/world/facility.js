/* 🏪 목표 시설 (config.milestones) — 편의점 · 놀이터 · 헬스장 · 단지 축제 (이름을 모르면 작은 건물)
   릴스(reel.html)와 게임(game.html)이 같은 모양을 써요. 모양은 기본 도형(kit), 간판 글씨는 캔버스.
   건물·간판에는 이모지를 쓰지 않아요 (이모지는 화면 위 글자에만). 앞면 = +z, 바닥 가운데 = 0 */
import * as THREE from 'three';
import { C } from './palette.js';
import { kit } from './kit.js';

export const FONT = 'Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
export function rr(x, X, Y, w, h, r){ x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
export function fitFont(x, text, weight, size, maxW){ x.font = weight + ' ' + size + 'px ' + FONT; const w = x.measureText(text).width; if (w > maxW) x.font = weight + ' ' + Math.floor(size * maxW / w) + 'px ' + FONT; }
export function plate(text, fg = C.gold, bg = C.navy){
  return (x, w, h) => {
    x.fillStyle = C.gold; rr(x, 0, 0, w, h, h * .2); x.fill();
    const b = Math.max(3, h * .08);
    x.fillStyle = bg; rr(x, b, b, w - 2 * b, h - 2 * b, h * .14); x.fill();
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    fitFont(x, text, 900, h * .56, w * .84); x.fillText(text, w / 2, h * .54);
  };
}
// 목표 시설: 이름 → 모양 · 화면 이름표 이모지
export const GOAL_KIND = [[/편의점|마트|가게/, 'store', '🏪'], [/놀이터/, 'play', '🎠'], [/헬스|체육|운동/, 'gym', '🏋️'], [/축제|파티|잔치/, 'fest', '🎉']];
export const goalKind = name => { const g = GOAL_KIND.find(([re]) => re.test(String(name || ''))); return { model: g ? g[1] : 'hall', emoji: g ? g[2] : '🏗️' }; };
// 다 지은 시설 간판 (놀이터만 보라 바탕)
export const facilityPlate = (name, model) => plate(name, model === 'play' ? C.cream : C.gold, model === 'play' ? C.plum : C.navy);

export const lit = c => '*' + c;
export function signPost(K, sign, key, x, z, w, h, y){ K.b(C.brown, .04, y, .04, x, y / 2, z - .03); sign(K, key, w, h, x, y + h / 2 - .02, z); }
export const FACILITY = {
  store(K, sign, key){   // 편의점
    K.b(C.mold, 1.9, .06, 1.5, 0, .03, 0);
    K.b(C.cream, 1.8, .74, 1.3, 0, .43, -.05);
    K.b(lit(C.warm2), 1.3, .42, .02, -.15, .34, .61);
    [-.58, -.15, .28].forEach(x => K.b(C.dark, .03, .42, .03, x, .34, .625));
    K.b(C.dark, .3, .5, .015, .62, .3, .605); K.b(lit(C.pale), .26, .46, .02, .62, .3, .612);
    for (let k = 0; k < 6; k++) K.b(k % 2 ? C.gold : C.orange, .31, .06, .3, -.775 + k * .31, .62, .74, .25);
    K.b(C.gray, 1.88, .07, 1.38, 0, .835, -.05);
    [-.35, .35].forEach(x => K.b(C.dark, .03, .22, .03, x, .97, .38));
    sign(K, key, 1.0, .26, 0, 1.03, .42);
  },
  play(K, sign, key){   // 놀이터: 미끄럼틀 · 그네 · 시소
    K.b(C.peach, 1.8, .03, 1.4, 0, .015, 0);
    [.72, -.72].forEach(z => K.b(C.mold, 1.9, .06, .05, 0, .03, z)); [.93, -.93].forEach(x => K.b(C.mold, .05, .06, 1.5, x, .03, 0));
    K.b(C.gold, .36, .05, .36, -.45, .5, -.25);
    [[-.61, -.41], [-.29, -.41], [-.61, -.09], [-.29, -.09]].forEach(([x, z]) => K.b(C.orange, .04, .5, .04, x, .25, z));
    K.k(C.coral, .3, .26, -.45, .66, -.25, 0, Math.PI / 4, 0, 4);
    K.b(C.orange, .2, .03, .78, -.45, .27, .24, .65);
    [-.55, -.35].forEach(x => K.b(C.dark, .03, .52, .03, x, .26, -.5)); [.12, .27, .42].forEach(y => K.b(C.dark, .2, .02, .02, -.45, y, -.5));
    [-.12, .12].forEach(z => { K.b(C.plum, .04, .64, .04, .05, .3, -.25 + z, -z * 1.6); K.b(C.plum, .04, .64, .04, .85, .3, -.25 + z, -z * 1.6); });
    K.b(C.plum, .84, .04, .04, .45, .6, -.25);
    [.28, .62].forEach(x => { [-.05, .05].forEach(dx => K.b(C.dark, .01, .38, .01, x + dx, .41, -.25)); K.b(C.orange, .16, .025, .08, x, .22, -.25); });
    K.b(C.gray, .08, .1, .1, .45, .05, .4); K.b(C.coral, .9, .035, .1, .45, .12, .4, 0, 0, .12);
    signPost(K, sign, key, -.62, .68, .5, .16, .3);
  },
  gym(K, sign, key){   // 헬스장 (2층 + 옥상 아령)
    K.b(C.mold, 1.9, .06, 1.5, 0, .03, 0);
    K.b(C.lilac, 1.8, 1.24, 1.3, 0, .68, -.05);
    [[.38, C.warm], [.98, C.warm2]].forEach(([y, c]) => { K.b(C.dark, 1.5, .34, .02, 0, y, .605); K.b(lit(c), 1.44, .28, .02, 0, y, .612); });
    [-.36, .36].forEach(x => K.b(C.dark, .03, .3, .03, x, .98, .62));
    K.b(C.mold, 1.82, .05, 1.32, 0, .68, -.05);
    K.b(C.gray, 1.88, .07, 1.38, 0, 1.335, -.05);
    K.c(C.dark, .03, 1.0, 0, 1.55, -.05, 0, 0, Math.PI / 2);
    [-.42, .42].forEach(x => K.c(C.orange, .16, .07, x, 1.55, -.05, 0, 0, Math.PI / 2)); [-.35, .35].forEach(x => K.c(C.dark, .12, .05, x, 1.55, -.05, 0, 0, Math.PI / 2));
    [-.25, .25].forEach(x => K.b(C.gray, .06, .17, .1, x, 1.44, -.05));
    sign(K, key, .9, .2, 0, .68, .625);
  },
  fest(K, sign, key){   // 단지 축제: 무대 · 포장마차 · 줄 조명
    K.b(C.lilac, 1.8, .03, 1.4, 0, .015, 0);
    K.b(C.plum, 1.0, .16, .55, 0, .08, -.42); K.b(C.orange, 1.0, .6, .04, 0, .46, -.68); K.b(lit(C.gold), 1.0, .04, .05, 0, .78, -.66);
    sign(K, key, .8, .2, 0, .56, -.655);
    [-.65, .65].forEach(x => {
      K.b(C.cream, .42, .26, .3, x, .13, .3);
      [[-.19, -.14], [.19, -.14], [-.19, .44], [.19, .44]].forEach(([dx, dz]) => K.b(C.dark, .025, .5, .025, x + dx, .25, dz + .0));
      for (let k = 0; k < 3; k++) K.b(k % 2 ? C.cream : C.coral, .15, .03, .66, x - .15 + k * .15, .51, .15);
    });
    [-.9, .9].forEach(x => K.c(C.dark, .02, .8, x, .4, .1));
    for (let k = 0; k <= 8; k++) K.s(lit([C.gold, C.warm, C.pale][k % 3]), .04, -.8 + k * .2, .76 - .08 * Math.sin(Math.PI * k / 8), .1);
  },
  hall(K, sign, key){   // 이름을 모르는 목표 시설: 작은 건물 + 옥상 간판
    K.b(C.mold, 1.9, .06, 1.5, 0, .03, 0);
    K.b(C.cream, 1.8, .74, 1.3, 0, .43, -.05);
    [-.45, .45].forEach(x => { K.b(C.dark, .62, .32, .02, x, .42, .605); K.b(lit(C.warm), .56, .26, .02, x, .42, .612); });
    K.b(C.gray, 1.88, .07, 1.38, 0, .835, -.05);
    [-.35, .35].forEach(x => K.b(C.dark, .03, .22, .03, x, .97, .38));
    sign(K, key, 1.0, .26, 0, 1.03, .42);
  },
};

/* 시설 하나 (릴스용): 모양 + 간판 (간판은 판 하나에 캔버스 한 장) → { group, kind, redraw }
   글꼴이 늦게 오면 redraw()로 간판 글씨를 다시 그려요 */
export function buildFacility(m){
  const g = new THREE.Group(), K = kit(g), kind = goalKind(m.name), signs = [];
  const sign = (Kx, key, w, h, x, y, z) => {
    const ph = 184, pw = Math.round(ph * w / h), cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex }));
    mesh.position.set(x, y, z); Kx.g.add(mesh);
    const draw = facilityPlate(m.name, kind.model);
    signs.push(() => { const x2 = cv.getContext('2d'); x2.clearRect(0, 0, pw, ph); draw(x2, pw, ph); tex.needsUpdate = true; });
  };
  FACILITY[kind.model](K, sign, 'goal');
  const redraw = () => signs.forEach(f => f());
  redraw();
  return { group: g, kind, redraw };
}
