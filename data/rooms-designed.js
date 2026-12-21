/*
  🏗️ 방 짓기 릴스(build.html)에서 짓는 방 설계 — 주민 아이디 → 방 모양
  · 댓글로 받은 주문(직업·취미·원하는 방)을 보고 사람이 한 방씩 설계해요. 원문은 적지 않아요 (order = 주문을 짧게 정리한 글).
  · room = 벽지·바닥·러그·이불·커튼·꼬마전구·스탠드·창문 장식 (색은 팔레트 이름만 · js/room-style.js · js/game/surfaces.js)
      paper: plaster·stripe·diamond·wainscot·dot·heart·star·check·cloud·leaf·snow·brick · floor: wood·tile·carpet·checker·pastel·herring·grass·marble
  · layout = 침대·책상·스탠드 자리 (0·1·2) · mirror = 왼벽 ↔ 뒷벽 맞바꾸기
  · view = 창밖 (sunset 노을 · night 밤하늘 · snow · blossom 벚꽃 · aurora 오로라) · bg = 방 뒤 배경 (dusk · twilight · night)
  · wood = 침대·책상 나무 색 (brown · mold · cream · dark) · chair = 의자 색 (orange · gold · dark · green · plum)
  · items = 놓는 순서대로 { k: 아이템, x, z: 방 가운데에서 m (뒷벽 z=-2 · 왼벽 x=-2), r: 돌리기(도), y: 높이, c: 색, s: 크기, w: 벽('B' 뒷벽 · 'L' 왼벽) }
      y: 바닥 0 · 책상 위 .79 · 침대 위 .5 · 카페 테이블 위 .74 · 벽에 거는 것 = 가운데 높이 · 천장에 매다는 것 = 2.6
      기본 가구 자리 (layout 0) 침대(-1.3,-.95) 책상(.85,-1.62) 스탠드(-.2,-1.7) 창문 뒷벽 x .85 · 액자 왼벽 z .9 · 선반 왼벽 z -.95 · 러그(.55,.55)
                   (layout 1) 침대(.8,-1.3 가로) 책상(-1.62,.55 왼벽) 스탠드(-1.65,-1.65) 창문 뒷벽 x -.75 · 액자 뒷벽 x 1.0 · 선반 왼벽 z .55 · 러그(.3,.95)
                   (layout 2) 침대(-.95,-1.3 가로) 책상(-1.62,.95 왼벽) 스탠드(.45,-1.75) 창문 뒷벽 x 1.15 · 액자 왼벽 z -.35 · 선반 뒷벽 x -.95 · 러그(.75,.5)
      k = 집 꾸미기 v2 아이템(js/room-items.js ITEMS) · 'prop:이름' 예전 소품(js/reel-props.js) · 새 소품('otter' 수달 · 'jelly' 해파리 모빌 · 'whale' 고래 인형 · 'belljar' 유리 돔 나비 · 'tank' 빛나는 어항)
  · fx = 불이 켜진 뒤 효과 ('butterflies' 유리 나비가 날아요) · frame = 액자 그림 ('leaf' 식물 · 'wave' 파도 · 'moon' 초승달)
  · moon = 창밖에 큰 보름달 (창 장식 win 은 'none') · wallArt = 릴스에서만 그리는 벽지 ('wave' 물결 비늘) · light = 방 빛 색 { hemi, ground, sun } (파란 방이 회색으로 보이지 않게)
  · lampK = 스탠드 밝기 (기본 .55 · 밝은 벽이면 낮춰서 눈부심을 줄여요)
*/
window.DESIGNED_ROOMS = {
  // 🌿 소품샵 사장 / 뜨개질, 코티지코어 감성, 수달 키우기
  'soyul10_': {
    order: ['코티지코어 감성', '뜨개질 · 수달 키우기'],
    layout: 0, mirror: false, bg: 'dusk', view: 'blossom', wood: 'brown', chair: 'green', frame: 'leaf',
    room: { paper: 'leaf', wall: 'cream', floor: 'herring', floorc: 'brown', rug: 'round', rugc: 'green', bed: 'peach', curtain: 'green', fairy: true, fairyc: 'gold', lamp: 'warm', win: 'wreath', winc: 'coral' },
    items: [
      { k: 'monstera', x: 1.68, z: -.92 },
      { k: 'armchair', x: 1.32, z: .48, r: -62, c: 'coral' },
      { k: 'ctable', x: .42, z: .38, c: 'cream' },
      { k: 'prop:coffee:tea', x: .42, z: .38, y: .74, r: 30 },
      { k: 'prop:yarn', x: 1.02, z: 1.18, r: -77 },
      { k: 'cupshelf', x: -1.12, y: 1.62, w: 'B' },
      { k: 'hangplant', x: 1.6, z: -1.7, y: 2.6 },
      { k: 'prop:flowers', x: .42, z: -1.72, y: .79 },
      { k: 'prop:candles', x: .78, z: -1.78, y: .79 },
      { k: 'olive', x: -1.62, z: 1.6 },
      { k: 'otter', x: -.9, z: 1.02, r: 40, s: 1.45 }
    ]
  },
  // 🐋 귀여운 고래 / 바다코어 방, 해파리 모빌
  's.eun_0212': {
    order: ['바다코어 방', '해파리 모빌 · 고래'],
    layout: 1, mirror: false, bg: 'twilight', view: 'sunset', wood: 'cream', chair: 'gold', frame: 'wave', wallArt: 'wave', lampK: .38,
    light: { hemi: 'blue', ground: 'cream', sun: 'pale' },
    room: { paper: 'plaster', wall: 'blue', floor: 'wood', floorc: 'cream', rug: 'round', rugc: 'pale', bed: 'cream', curtain: 'indigo', fairy: true, fairyc: 'blue', lamp: 'pale', win: 'none', winc: 'cream' },
    items: [
      { k: 'tank', v: 'top', x: -1.62, z: .75, y: .79, r: 90 },
      { k: 'surfboard', x: -1.8, z: 1.64, r: 90, c: 'coral' },
      { k: 'buoylamp', x: 1.72, z: -.3 },
      { k: 'whale', x: 1.0, z: -1.25, y: .5, r: 45, s: 1.3 },
      { k: 'lifering', x: .22, y: 1.5, w: 'B', c: 'coral' },
      { k: 'shells', x: -1.6, z: .02, y: .79 },
      { k: 'jelly', x: -1.3, z: 0, y: 2.6, s: 1.3 }
    ]
  },
  // 🌙 세계 최강 마법사 학생 / 유리 나비, 별, 달 잘 보이는 몽환적인 방
  'hireu755': {
    order: ['유리 나비 · 별 · 달이 잘 보이는', '몽환적인 방'],
    layout: 2, mirror: false, bg: 'night', view: 'night', wood: 'dark', chair: 'plum', fx: ['butterflies'], frame: 'moon', moon: true,
    room: { paper: 'star', wall: 'indigo', floor: 'carpet', floorc: 'plum', rug: 'round', rugc: 'lilac', bed: 'lilac', curtain: 'plum', fairy: true, fairyc: 'pale', lamp: 'lilac', win: 'none', winc: 'gold' },
    items: [
      { k: 'prop:telescope', x: 1.15, z: -.95 },
      { k: 'moonlamp', x: 1.5, z: .3, s: 1.25 },
      { k: 'planetlamp', x: .2, z: -1.45, y: 2.6, c: 'peach' },
      { k: 'cloudlamp', x: -1.0, z: -1.45, y: 2.6 },
      { k: 'starproj', x: -1.6, z: 1.0, y: .79 },
      { k: 'belljar', x: -1.6, z: 1.42, y: .79 },
      { k: 'prop:books', x: 1.55, z: 1.05, r: 20, s: .8 }
    ]
  }
};
