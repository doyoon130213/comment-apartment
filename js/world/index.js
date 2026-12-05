/* 🏙️ 랜선아파트 단지 공통 코드 — reel.html(릴스)과 game.html(게임)이 같이 써요.
   palette  팔레트 · 창문 불빛 색
   kit      도형 도구 · 재료 · 합치기
   layout   호수 · 동/층 수 · 동 자리 · 땅 크기
   dong     아파트 동 (창문 InstancedMesh)
   ground   땅 · 길 · 가로등 · 나무
   sky      하늘 · 빛 · 구름
   iso      미니어처 시점 방향
   render   렌더러 · 빛 번짐
   residents 주민 명단 (?demo=N 가짜 주민)
   decor    댓글로 약속한 꾸미기 (창문 리본 등, config.decor)
   facility 목표 시설 (편의점·놀이터·헬스장·축제) — 이름이 겹치지 않게 './facility.js'에서 바로 가져와요
   방은 js/reel-props.js 의 buildRoom, 주민 읽기는 js/apt-core.js 의 loadResidents 를 써요. */
export * from './palette.js';
export * from './kit.js';
export * from './layout.js';
export * from './dong.js';
export * from './ground.js';
export * from './sky.js';
export * from './iso.js';
export * from './render.js';
export * from './residents.js';
export * from './decor.js';
