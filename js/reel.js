/* 🎬 랜선아파트 릴스 장면 (reel.html)
   모든 움직임은 시간 t(초) 하나로 계산해요 → ?t=8 이면 8초 장면, window.renderAt(초)로 아무 순간이나 그릴 수 있어요.
   자막·칩·명단도 CSS 애니메이션 없이 t로 계산해요 (나중에 mp4로 뽑을 때 프레임마다 같은 그림이 나오게).
   ?demo=150 → 가짜 주민 150명으로 보여줘요 (data/residents.js는 그대로 둬요)
   ?demo=30&new=30 → 가짜 주민 30명이 모두 오늘 입주 (선착순 1호가 처음 들어오는 편처럼) */
import * as THREE from 'three';
// 단지(동·창문·땅·하늘·시점)는 게임(game.html)과 같이 쓰는 js/world 에서 가져와요
import { C, kit, boost, litColorOf, litValue, DARK, makeGrid, FH, PL, BD, UW, EMPTY_FLOORS, makeDongShared, dongTexture, buildDong, setFloors,
  buildGround, placeGround, makeDeco, skyTexture, addLights, makeClouds, placeClouds, cE, basis,
  createRenderer, createComposer, bloomFor, pickResidents, dayMs, addRibbons, frontDong } from './world/index.js';
import { buildFacility, goalKind } from './world/facility.js';
import { buildRoom } from './reel-props.js';
import { createRoomStage } from './reel-room.js';

/* ================= 작은 도구 ================= */
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const clamp01 = x => clamp(x, 0, 1);
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const smr = x => x * x * x * (x * (x * 6 - 15) + 10);
const whip = x => x < .5 ? 16 * x ** 5 : 1 - 16 * (1 - x) ** 5;   // 🎥 휙: 처음·끝은 느리고 가운데서 확 (방 → 방 전환)
const easeOut = x => 1 - Math.pow(1 - x, 3);
const backOut = x => { const c1 = 1.0, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };   // 4%만 살짝 튕겨요
const fadeWin = (t, a, b, fi = .3, fo = .3) => Math.min(seg(t, a, a + fi), 1 - seg(t, b - fo, b));
const lerp = (a, b, k) => a + (b - a) * k;
const deg = Math.PI / 180;
// 처음·끝만 부드럽고 가운데는 같은 빠르기 (명단이 흘러가는 속도)
const trap = (x, a = .16) => x <= 0 ? 0 : x >= 1 ? 1 : x < a ? x * x / (2 * a * (1 - a)) : x > 1 - a ? 1 - (1 - x) * (1 - x) / (2 * a * (1 - a)) : (x - a / 2) / (1 - a);
const r2 = x => Math.round(x * 100) / 100;

/* ================= 설정·주민 ================= */
const CFG = Object.assign({ name: '랜선아파트', startDate: '', milestones: [], highlight: [], reel: {} }, window.APT_CONFIG || {});
const core = window.AptCore;
const qs = new URLSearchParams(location.search);
// ?demo=150 → 가짜 주민 150명, ?demo=0 → 주민 0명(오픈 편). 실제 명단(data/residents.js)은 그대로 둬요
const { residents, demoOn: DEMO_ON, demo: DEMO } = pickResidents(qs, core, CFG);
const N = residents.length;
const OPEN = N === 0;   // 주민 0명 → '오픈 편'(28초). 1명 이상이면 이번 편 (약 22~27초 · ⏱️ 2026-12-20 · 한 화면 글자 한 덩어리 🧹)
// 첫 장면 모양 (config.reel.opener): 'dive' 0초 단지 전경 + 첫 자막(hook2) → 바로 주인공 창문으로 휙 → 0.74초 그 창문에서 방이 뽁 (첫 프레임부터 움직여요)
//   'comment'(기본) 댓글 카드 → 방이 뽁 → 방 안으로 → 창문 밖 단지 전경 · 'room' 마지막 주인공 방부터 (자막 hook2) · 'numbers' 방부터 + 숫자 자막(config.hook)
const RC = CFG.reel || {};
const OPENER = OPEN ? '' : ['comment', 'room', 'numbers', 'dive'].includes(RC.opener) ? RC.opener : 'comment';
const OPC = OPENER === 'comment', DIVE = OPENER === 'dive';

// 호수·층수·동 자리 규칙 (게임과 같아요): 한 동 = 최대 FMAX층 × 한 층 PER세대
const G = makeGrid(CFG);
const { FMAX, PER, PER_DONG, BW, dongOf, floorOf, unitName, dongPos, layoutFor, plotPos, winWorld } = G;

// 새 주민 = 이번 편에 처음 나오는 주민
//   config.newFrom 이 날짜(YYYY-MM-DD)면 그 날짜부터 입주한 사람, 아이디면 명단에서 그 사람부터 아래 전부,
//   비워 두면 가장 최근 입주일 주민 (= 오늘 입주)
const dates = residents.map(r => r.date).filter(Boolean).sort();
const lastDate = dates.length ? dates[dates.length - 1] : '';
const NF = DEMO_ON ? '' : String(CFG.newFrom || '').trim();
const NEW_FROM = /^\d{4}-\d{2}-\d{2}$/.test(NF) ? NF : '';
const nfRes = NF && !NEW_FROM ? residents.find(r => r.key === (core ? core.idNorm(NF) : NF.toLowerCase())) : null;
const NEW_IDX = nfRes ? nfRes.i : -1;
const isNew = r => NEW_IDX >= 0 ? r.i >= NEW_IDX : NEW_FROM ? !!r.date && r.date >= NEW_FROM : !!lastDate && r.date === lastDate;
const newOnes = residents.filter(isNew);
const today = newOnes.length ? newOnes : residents;   // 입주일이 비어 있으면 모두 오늘로
// 선착순 1호 = 명단 첫 줄 주민. 이번 편에 처음 입주했으면 반드시 마지막(3/3)에 '🥇 1호 입주자'로 공개해요
const no1 = N ? residents[0] : null, no1New = !!no1 && isNew(no1);
const isNo1 = r => no1New && r === no1;
// 하이라이트: config.highlight 목록(순서 = 공개 순서) → 없으면 가장 최근 입주일 주민 (친구태그 많은 순) 최대 3명
let highlights = DEMO_ON ? [] : (Array.isArray(CFG.highlight) ? CFG.highlight : [CFG.highlight]).filter(Boolean).map(core ? core.idNorm : String)
  .map(k => residents.find(r => r.key === k)).filter(Boolean);
highlights = [...new Set(highlights)].slice(0, 3);
if (!highlights.length) highlights = (newOnes.length ? newOnes : residents.slice(-3)).slice().sort((a, b) => b.tags - a.tags || a.i - b.i).slice(0, 3);
if (no1New) highlights = [...highlights.filter(r => r !== no1).slice(0, 2), no1];
const nH = highlights.length;
const hlSet = new Set(highlights);

// ○일차: 시작일(config.startDate) ~ 가장 최근 입주일
const startD = dayMs(CFG.startDate) || dayMs(dates[0]);
const dayNo = Number.isFinite(startD) && Number.isFinite(dayMs(lastDate)) ? Math.max(1, Math.round((dayMs(lastDate) - startD) / 864e5) + 1) : 1;

// 감투 (config.gamtuDate): 친구태그 많은 순으로 입주자대표 1명 · 동대표(동마다 1명)
//   발표일이 이번 편 뒤 → 끝부분에 '다음 편 예고' · 발표일이 이번 편 새 주민 기간(지난 편 다음 날 ~ 이번 편 날짜) 안 → '감투 발표 편'
//   ?gamtu=1 → 지금 명단으로 감투 발표 장면 미리 보기 · ?gamtu=0 → 감투 장면·예고 없이
const GD = /^\d{4}-\d{2}-\d{2}$/.test(String(CFG.gamtuDate || '').trim()) ? String(CFG.gamtuDate).trim() : '';
const qG = qs.get('gamtu');
const prevDates = residents.filter(r => !isNew(r)).map(r => r.date).filter(Boolean).sort();
const prevLast = prevDates.length ? prevDates[prevDates.length - 1] : '';   // 지난 편 날짜
const GAMTU_ANN = !OPEN && (qG === '1' || qG !== '0' && !!GD && !!lastDate && GD <= lastDate && (!prevLast || GD > prevLast));
const gDays = GD && lastDate ? Math.round((dayMs(GD) - dayMs(lastDate)) / 864e5) : NaN;   // 이번 편에서 발표일까지 며칠
const gapDays = prevLast && lastDate ? Math.round((dayMs(lastDate) - dayMs(prevLast)) / 864e5) : 1;   // 지난 편 → 이번 편 며칠
const SINCE_TXT = gapDays <= 1 ? '하루 만에' : '새 주민 ' + newOnes.length + '명';   // 동 증가·시설 오픈 첫 줄 (하루 넘게 걸린 편은 날짜 대신 새 주민 수 · 2026-12-20)
const mdOf = s => { const d = new Date(dayMs(s)); return (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일'; };
// 다음 편 예고 (끝부분 한 줄 · config.reel.next): 적으면 그 글 ([ ]는 노란 글씨, / 뒤는 작은 둘째 줄) · 'off' = 없음
//   비우면 감투 발표일이 이번 편 뒤일 때 저절로 "다음 편: [첫 감투 발표] 👑 / 친구 태그 많은 순 → 입주자대표 · 동대표"
//   비우면 → 감투 발표일이 이번 편 뒤일 때 감투 예고 · 아니면 "다음 편 사건은 [댓글]로 정해요 💬 / 좋아요 1등 댓글이 진짜로 일어나요"
const NEXT_RAW = String(RC.next == null ? '' : RC.next).trim();
const ASK_NEXT = '다음 편 사건은 [댓글]로 정해요 💬 / 좋아요 1등 댓글이 진짜로 일어나요';
const TEASE = OPEN || qG === '0' || NEXT_RAW === 'off' ? ''
  : NEXT_RAW ? NEXT_RAW
  : !GAMTU_ANN && gDays >= 1 ? (gDays === 1 ? '다음 편' : mdOf(GD)) + ': [첫 감투 발표] 👑 / 친구 태그 많은 순 → 입주자대표 · 동대표' : ASK_NEXT;
const TEASE_GAMTU = false;   // 🧹 5: 예고는 한 줄만 (동마다 지붕 위 "👑 ?"는 뺐어요)
// 📢 오늘의 사건 (config.reel.event): 지난 편 베스트 댓글(좋아요 1등)이 이번 편에 진짜로 일어나요 — 마지막 방 바로 앞 4.6초
//   { by: '아이디', text: '댓글 내용 (/ 는 줄 바꿈)', title: '[사건 이름] 🎆', emoji: '🎆', fx: 'burst' 불꽃처럼 터져요 | 'rain' 하늘에서 쏟아져요 | 'giant' 거대하게 나타나요 }
//   ?event=demo → 예시 사건(불꽃놀이)으로 미리 보기 · ?event=0 → 사건 장면 없이
//   ?event=burst · rain · giant → 그 효과의 예시
const EV_DEMO = {
  burst: { by: 'lanseon.apt', text: '옥상에서 단지 불꽃놀이 해요! / 다 같이 보게', title: '[단지 불꽃놀이] 🎆', emoji: '🎆', fx: 'burst' },
  rain: { by: 'lanseon.apt', text: '하늘에서 치킨이 / 비처럼 내렸으면', title: '[치킨 비]가 내려요 🍗', emoji: '🍗', fx: 'rain' },
  giant: { by: 'lanseon.apt', text: '단지에 거대 고양이가 / 나타나면 좋겠다', title: '[거대 고양이] 등장 🐱', emoji: '🐱', fx: 'giant' } };
const qE = qs.get('event');
const EVR = qE === '0' ? null : qE === 'demo' ? EV_DEMO.burst : EV_DEMO[qE] ? EV_DEMO[qE]
  : RC.event && typeof RC.event === 'object' ? RC.event : null;
const EVENT = !OPEN && !!EVR && !!String(EVR.title || '').trim() && (!EVR.fx || ['burst', 'rain', 'giant'].includes(EVR.fx));   // 방 짓기 릴스 전용 fx('wreath')는 여기엔 안 나와요
const EV = EVENT ? { by: String(EVR.by || '').replace(/^@/, '').trim(), text: String(EVR.text || '').trim(), title: String(EVR.title).trim(),
  emoji: String(EVR.emoji || '🎉').trim() || '🎉', fx: ['burst', 'rain', 'giant'].includes(EVR.fx) ? EVR.fx : 'burst' } : null;
// 2/3과 3/3 사이 '게임 맛보기' (4초) — 감투 발표 편·사건 편에는 그 자리에 감투 발표·사건이 나와요 (너무 길어지지 않게)
const PROMO = !OPEN && RC.gamePromo !== false && !GAMTU_ANN && !EVENT;

// 목표 (config.milestones)
const josa = (w, a, b) => { const ch = String(w).trim().slice(-1).charCodeAt(0); return ch >= 0xac00 && ch <= 0xd7a3 && (ch - 0xac00) % 28 ? a : b; };
const goals = (CFG.milestones || []).filter(m => m && +m.at > 0).map(m => ({ at: +m.at, name: String(m.name || '시설'), verb: m.verb || '생겨요' })).sort((a, b) => a.at - b.at);
const nextGoal = goals.find(g => g.at > N) || null;
const Nprev = N - newOnes.length;   // 이번 편 새 주민이 오기 전 세대수
// 목표 시설: 섬 앞 빈 터 두 자리에 가장 최근에 생긴 시설 둘 (모서리 = 가장 최근 · 게임과 같은 자리)
// 이번 편에 목표를 넘은 시설(miles)은 전경 장면에서 땅에서 뿅 하고 생겨요
const facGoals = OPEN ? [] : goals.filter(g => g.at <= N).slice(-(G.PLOTS || 1)).reverse();
const miles = facGoals.filter(g => g.at > Nprev).sort((a, b) => a.at - b.at);
// 재미 포인트 (config.fun): "이 아파트엔 / [대통령]이 {n}명 살아요" → 직업·취미에 who가 든 주민 창문이 금테로 반짝
const FUNC = !OPEN && !OPC && !DEMO_ON && CFG.fun && String(CFG.fun.text || '').trim() ? CFG.fun : null;
const funWho = FUNC ? String(FUNC.who || '').trim() : '';
const funList = funWho ? residents.filter(r => ((r.job || '') + ' ' + (r.hobby || '')).includes(funWho)).slice(0, 8) : [];
const FUN_ON = !!FUNC && (!funWho || funList.length > 0);
// 첫 자막 (config.hook): {day} = ○일차, {n} = 총 입주민 수
const fillHook = s => String(s).replace(/\{day\}/g, String(dayNo)).replace(/\{n\}/g, N.toLocaleString('ko-KR'));
const HOOK2 = String(RC.hook2 || '').trim() || '댓글 한 줄 썼더니 / [이런 방]이 생겼어요';
const HOOK_TXT = OPENER === 'numbers' ? fillHook(String(CFG.hook || '').trim() || '[댓글 한 줄]이면 / [내 방]이 생겨요') : fillHook(HOOK2);

/* ================= 동·층: 주민 수에 맞춰요 =================
   한 동 = 최대 FMAX층 × 한 층 PER세대. 처음엔 1동 하나, 주민이 늘면 층이 올라가고 꽉 차면 다음 동 (편마다 커져요).
   층수는 게임 단지와 같은 G.finalFloors (창문 절반 이상이 불 켜져 있게 · 다음 입주 자리까지). 주민 0명이면 빈 1동 4층 */
const ND = G.dongCount(N);
const FLOORS = G.finalFloors(N);
const LAY = layoutFor(ND);
// 지난 편 단지 (이번 편 새 주민이 오기 전) → 전경 장면에서 여기서부터 쑥쑥 올라가요
const FPREV = Nprev > 0 ? G.finalFloors(Nprev) : [EMPTY_FLOORS];
const NDprev = FPREV.length;
const F0 = FLOORS.map((f, d) => d < FPREV.length ? Math.min(FPREV[d], f) : 0);
const growers = OPEN ? [] : FLOORS.map((f, d) => d).filter(d => F0[d] !== FLOORS[d]);
const GROW = growers.length > 0;
// 감투 발표: 친구태그 많은 순 (같으면 먼저 입주한 사람) → 입주자대표 1명, 그다음 동마다 동대표 1명 (한 사람에 감투 하나)
const byTags = (a, b) => b.tags - a.tags || a.i - b.i;
const gRep = GAMTU_ANN && N ? residents.slice().sort(byTags)[0] : null;
const gDong = gRep ? Array.from({ length: ND }, (_, d) => residents.filter(r => dongOf(r.i) === d && r !== gRep).sort(byTags)[0] || null) : [];
const GAMTU = !!gRep;

/* ================= 타임라인 =================
   이번 편 (주민 1명 이상 · 하이라이트 3명 + 단지 장면 + 게임 맛보기면 약 22~24초) — 끝이 첫 장면으로 그대로 이어져요 (루프)
   첫 4초 (config.reel.opener)
   · 'dive' (2026-12-20~): 0초 단지 전경 + 첫 자막(hook2) → 첫 프레임부터 주인공(3/3) 창문으로 휙 (창문이 점점 밝아져요) → 0.74초 방이 뽁
       → 2.25초 방이 창문으로 들어가며 전경 + 칩 (새 주민 10명 아래면 "🏠 5일 만에 ○세대") → 3.4~4.9 빈 창문 금테 + "댓글에 직업 / 취미 → 다음 편에 내 방"
       → … 끝은 첫 장면과 같은 전경 + 첫 자막 (방 하나 3.4초 · 명단은 하이라이트 말고 새 이름이 있을 때만)
   · 'comment'(기본): 0~1.0 댓글 카드(3/3 주인공 · 동그란 프로필 + @아이디 + 직업·취미) + 큰 자막(config.reel.hook2)
       → 0.45초 카드가 뽁, 그 사람 방(게임 실내 무대 그대로: 꼬마전구·노을 창문·스탠드)이 카드 자리에서 커져요 (꽃가루) · 카드는 방 위 이름표로
       → 1.0~2.4 방 안 눈높이로 들어가요 (1.7초 커튼이 걷혀요) + "내 방에 직접 [들어갈] 수도 있어요 👀" + 칩 "🔗 프로필 링크"
       → 2.4~4.0 창문을 지나 밖으로 (빛) → 그 창문이 있는 단지 전경 + 칩 "오늘 입주 ○명 · 총 ○세대" (오늘 창문이 탁탁탁) + 작게 "댓글에 직업 / 취미 → 다음 편에 내 방"
   · 'room' · 'numbers' (예전 첫 5초): 0~1.45 마지막 주인공(3/3) 방이 이미 크게 + 첫 자막 (room = hook2, numbers = config.hook)
       → 전경 + "마지막에 내 이름 나와요 👀" + 칩 → 3~5 다음 입주 자리 빈 창문 금테 + "댓글에 직업 / 취미 → 다음 편에 내 방"
   → 방 공개 1/3 · 2/3 (한 명당 3.3초, 전경 없이 바로 다음 방)
   → 단지 장면: 지난 편 모습에서 동이 차례로 쑥쑥 "하루 만에 1동 → 6동" → 목표 시설이 뿅 "하루 만에 놀이터·헬스장 오픈" + 다음 목표 게이지
   → 게임 맛보기 1.6초 (config.reel.gamePromo): ✅ 내 방 인증 → 🎨 꾸미기(벽지·소품) → 💬 동네 수다 + "내 방 직접 꾸미고 / 이웃이랑 [수다] 🎨"
   → 방 공개 3/3 = 첫 장면의 그 방 (선착순 1호면 🥇 1호 입주자 + 꽃가루) + 작은 자막 "이 방 마음에 들면 ❤️"
   → 오늘 입주 명단 (많으면 4열로 빠르게) + "빨라요! 멈춰서 찾아보세요 👀"
   → 마지막 1.2초 "이웃 될 친구에게 보내기 ✈️" + 작게 "내 방은 [프로필 링크]에서 🔗"
   → 'comment'는 주인공 창문으로 들어가 댓글 카드, 'room'·'numbers'는 첫 장면 방 (마지막 프레임 = 첫 프레임) */
/* 오픈 편 (주민 0명, 28초)
   0~3 불 꺼진 1동 + "이 아파트, / 아직 아무도 안 살아요" → 3~6 "1일차 · 입주민 0명" 칩, 천천히 회전
   → 6~16 빈 창문으로 다가가면 예시 댓글 "간호사 / 캠핑"이 날아와 붙고, 불이 켜지고 방 공개 (이름표는 "예시", 가짜 아이디 없음)
   → 16~21 다시 전경, 1호~10호 창문이 한 칸씩 반짝 + "선착순 1호 입주자는 / 다음 화 첫 장면 주인공"
   → 21~25 첫 목표 게이지 0/30 → 25~28 "댓글에 직업 + 취미 / 다음 화에 당신 방 공개" */
const OPEN_FLOORS = EMPTY_FLOORS, OPEN_EX = { job: '간호사', hobby: '캠핑' };
const O = { stat: [3, 6], rule1: [6.15, 9.35], cmtIn: 7.3, cmtFly: 8.75, rule2: [9.45, 10.95], exOff: [15.6, 16.3], back: 16.4,
  first: [16.4, 21], chase0: 16.9, chaseStep: .26, mark: 19.35, no1: [19.5, 20.9], goal: [21.1, 25], end: 24.9 };
const EX = OPEN ? Object.assign({ id: '예시', key: '예시', i: 2 * PER + Math.floor(PER / 2), tags: 0, date: '' }, OPEN_EX,   // 예시 집: 3층 가운데
  core ? core.matchEmojis(OPEN_EX.job, OPEN_EX.hobby) : { jobList: [], hobList: [], jobL: OPEN_EX.job, hobL: OPEN_EX.hobby }) : null;

// 이번 편 구간 (초)
// 'dive' 첫 장면: 0초 전경 → arrive 주인공 창문 앞 → pop 방이 뽁 → back(= HOOK_OUT) 방이 창문으로 들어가며 전경
const DV = { arrive: .72, pop: .74, back: 2.25 };
const HOOK_OUT = DIVE ? DV.back : 1.45, WIDE_AT = DIVE ? 2.95 : 2.6, FUN0 = DIVE ? 2.9 : 2.55;
// 첫 4초 'comment': 0 댓글 카드 → pop 방이 뽁 → dive 방 안으로 → lamp 스탠드 딱 → out 창문으로 → cut 창문을 지나 단지 → wide 전경 → end 1/3 시작
// 🧹 1: 카드·방을 2초 가까이 보여 주고 → 방 안 → 창문 밖 (첫 4.5초 = 글자 두 묶음 + 칩 하나 · 🔗 칩·작은 줄은 뺌)
const OC = { pop: .45, dive: 2.0, diveEnd: 2.8, lamp: 2.45, out: 2.9, cut: 3.4, wide: 4.2, stat: 3.4, end: 4.5 };
const T_CTA = (DIVE ? 3.4 : 3.0) + (FUN_ON ? .8 : 0), T3 = OPC ? OC.end : T_CTA + (DIVE ? 1.5 : 2.0);   // 빈 창문 "댓글에 직업 / 취미 → 다음 편에 내 방" ('dive' 3.4~4.9초)
// ⏱️ 템포 (2026-12-20 다시 만든 편 · 5일차 인사이트): 방 하나 4.2초(5일차 · 끝까지 계속 빠져나감) → 3.4초(3일차 3.3초 · 3초 뒤로 평평)
//   방이 다 보인 뒤 2초 안팎 · 한 화면 글자 한 덩어리는 그대로 · 명단은 인원만큼 · 끝은 짧게
// 명단: 하이라이트 말고도 새로 보여 줄 이름이 있을 때만 (이번 편 새 주민이 다 하이라이트면 건너뛰어요 · "마지막에 내 이름 나와요"도 같이 빠져요)
const ROLL_ON = !OPEN && today.some(r => !hlSet.has(r));
// 새 주민이 적은 편(10명 아래): 칩 "오늘 입주 2명" 대신 "🏠 5일 만에 669세대" (숫자가 올라가며 창문이 탁탁탁 · 처음 보는 사람에게 '조용한 곳'처럼 안 보이게)
const FEW = !OPEN && newOnes.length < 10;
const SLOT = 3.4, SLOT_LAST = 3.6, ROLL = !ROLL_ON ? 0 : today.length <= 8 ? 2.4 : 3.0, OUTRO = 2.6, RISE = .6, PROMO_LEN = 3.6;   // 맛보기 3.6초 (한 단계 1.2초)
const GAMTU_LEN = 4.4, GA_LEN = 2.2;      // 감투 발표 = 입주자대표 (창문에 왕관) 2.2초 → 동대표 표 2.2초
const EV_LEN = 4.0, EV_CARD = 1.8;          // 📢 오늘의 사건: 베스트 댓글 카드 1.8초 → 사건이 일어나요 2.2초
const TEASE_LEN = TEASE === ASK_NEXT ? 2.0 : 1.45, OUTRO_T = 2.6;    // 다음 편 예고 (명단이 걷히는 순간부터) · 마지막 인사 2.6초
const OUT_HOLD = 1.3;                      // 마지막 인사는 멈춘 전경에서 1.3초 읽힌 뒤 첫 장면으로 돌아가요
const GROW_LEN = GROW ? 1.8 : 0, OPEN_LEN = miles.length ? 1.9 : 0, PANO_LEN = GROW_LEN + OPEN_LEN;   // 단지 장면 = 쑥쑥 + 시설 오픈
let tc = T3, PANO0 = -1, PROMO0 = -1, GAMTU0 = -1, EV0 = -1;
const epSlots = OPEN ? [] : highlights.map((r, k) => {
  const last = k === nH - 1, first = k === 0;
  if (last && PANO_LEN) { PANO0 = tc; tc += PANO_LEN; }   // 단지 장면은 마지막 방 바로 앞
  if (last && EVENT) { EV0 = tc; tc += EV_LEN + .25; }   // 오늘의 사건 → 전경에서 (감투 발표가 있으면 그다음)
  if (last && GAMTU) { GAMTU0 = tc; tc += GAMTU_LEN + .25; }   // 감투 발표 → 끝나는 순간 전경에서 마지막 방 창문으로
  if (last && PROMO) { PROMO0 = tc; tc += PROMO_LEN + .25; }   // 게임 맛보기 → 끝나는 순간 단지로 돌아와 마지막 방 창문으로 (0.25초 먼저 움직여요)
  const s0 = tc, dur = last ? SLOT_LAST : SLOT; tc += dur;
  const mv0 = s0 - (first || last ? .25 : .3), arrive = s0 + (first ? .55 : last ? .5 : .42);   // 방 → 방 '휙' 0.72~0.8초 (가운데서 확 빨라져요)
  const p0 = arrive + (first ? .05 : .02), p1 = p0 + .5, q0 = s0 + dur - .4;
  return { r, k, s0, dur, mv0, arrive, won: arrive - .12, p0, p1, tagIn: p1 - .3, q0, q1: q0 + .35 };
});
const ROLL0 = tc, ROLL_END = ROLL0 + ROLL;
// 전경 방향을 처음 쪽으로 되돌리는 때: 명단 동안 (명단이 없으면 마지막 방에서 물러날 때부터 예고 끝까지)
// 다음 편 예고: 명단이 거의 걷힌 순간(ROLL_END - .15)부터 1.45초 → 마지막 인사(OUT0~)
const TZ0 = ROLL_END - .15, TZ1 = TEASE ? TZ0 + TEASE_LEN : ROLL_END, OUT0 = TZ1;
const AZB0 = ROLL_ON ? ROLL0 : ROLL0 - .4, AZB1 = ROLL_ON ? ROLL_END : Math.max(OUT0, ROLL0 + 1.6);
const DUR = OPEN ? 28 : OUT0 + (TEASE ? OUTRO_T : OUTRO);
const GROW0 = PANO0, GROW1 = PANO0 + GROW_LEN, OPEN0 = GROW1, PANO1 = PANO0 + PANO_LEN, PROMO1 = PROMO0 + PROMO_LEN;
const EV1 = EV0 + EV_LEN, FX0 = EV0 + EV_CARD;   // 사건 장면 끝 · 사건이 일어나는 순간
const GB0 = GAMTU0 + GA_LEN, GAMTU1 = GAMTU0 + GAMTU_LEN, GPOP = GAMTU0 + .62;   // 동대표 표 시작 · 감투 발표 끝 · 왕관이 창문에 쿵
const END_FL = DUR - .3;   // 'comment' 끝: 주인공 창문으로 들어가며 빛 → 실내 무대 (마지막 프레임 = 첫 프레임 = 댓글 카드)
const OC_CURT = .45;          // 'comment' 방이 나올 때 커튼이 반쯤 닫혀 있다가 OC.lamp에 걷혀요
const slots = OPEN ? [{ r: EX, k: 0, s0: 6, mv0: 6, arrive: 7.5, won: O.cmtFly + .7, p0: 11, p1: 11.5, tagIn: 11.2, q0: 15.2, q1: 15.55 }] : epSlots;
const exSlot = OPEN ? slots[0] : null;   // 오픈 편 예시 방 (댓글이 붙는 순간 = won)
const Ls = OPEN ? null : slots[nH - 1];  // 마지막 방 = 0초 첫 장면의 방
const prevSlot = !OPEN && nH > 1 ? slots[nH - 2] : null;
// 첫 장면 ('room'·'numbers'): 이미 다 나온 방 → 1.45초부터 창문으로 들어가요. 끝(HKo): 같은 방이 다시 나와서 마지막 프레임 = 첫 프레임
//   'dive': 0초엔 방이 없어요 → 창문 앞에 닿는 순간(DV.pop) 뽁 → DV.back에 창문으로 들어가요. 끝은 첫 프레임과 같은 전경 (HKo 없음)
const HK = OPEN || OPC ? null : DIVE ? { r: Ls.r, k: nH - 1, p0: DV.pop, p1: DV.pop + .5, q0: HOOK_OUT, q1: HOOK_OUT + .45 }
  : { r: Ls.r, k: nH - 1, p0: -1, p1: -.6, q0: HOOK_OUT, q1: HOOK_OUT + .45 };
const HKo = OPEN || OPC || DIVE ? null : { r: Ls.r, k: nH - 1, p0: DUR - 1.0, p1: DUR - .6, q0: DUR + HOOK_OUT, q1: DUR + HOOK_OUT + .45 };
// 단지 장면: 바로 앞 방이 화면을 가리고 있을 때 동을 지난 편 모습으로 돌려놓고, 차례로 올라가요
const P_START = PANO_LEN ? (prevSlot ? prevSlot.q0 : PANO0 - .1) : -1;
const RESET_T = PANO_LEN ? (prevSlot ? prevSlot.q0 - .15 : PANO0 - .1) : Infinity;
const RISE_AT = new Array(ND).fill(-1);
{ const step = growers.length > 1 ? Math.min(.26, (GROW_LEN - .25 - RISE) / (growers.length - 1)) : 0;
  growers.forEach((d, j) => { RISE_AT[d] = GROW0 + .15 + j * step; }); }
const POP_AT = miles.map((g, k) => OPEN0 + .35 + k * .25);   // 시설이 뿅 하고 생기는 때 (작은 목표부터)

/* ================= 창문 =================
   이번 편: 주민 집은 0초부터 다 켜져 있어요 (어두운 빈 건물로 시작하지 않게). 반짝임만 따로 계산해요
   · 1.6~2.4초('comment'는 3.5~4.1초 · 'dive'는 2.55~3.2초) 오늘 입주한 집이 탁탁탁 (칩 숫자가 같이 올라가요) · 방 공개 때 그 집 · 동이 다 올라가면 그 동 전체 */
const flashT = new Float32Array(N).fill(-1), flashH = new Float32Array(N).fill(-1), flashF = new Float32Array(N).fill(-1);
const FUN_POP = funList.map((r, j) => FUN0 + .2 + j * (funList.length <= 3 ? .2 : .12));   // 재미 포인트 창문이 하나씩 탁, 탁
const flashAmp = new Float32Array(N).fill(1.6);   // 반짝일 때 얼마나 더 밝게
const SPK0 = OPC ? 3.5 : DIVE ? 2.55 : 1.6, SPK1 = OPC ? 4.1 : DIVE ? 2.9 : 2.4, spark = [];   // 'comment': 단지 전경이 자리 잡는 3.5~4.1초에 오늘 입주한 창문이 탁탁탁 (칩 숫자도 같이 올라가요) · 'dive': 2.55~2.9초 (칩이 3.18초부터 걷혀서 마지막 숫자가 0.3초 또렷하게 · 2026-12-20)
const riseDone = RISE_AT.map(a => a >= 0 ? a + RISE : -1);
if (!OPEN) {
  const order = (FEW ? residents : today).slice().sort((a, b) => (core ? core.hash('on|' + a.key) - core.hash('on|' + b.key) : a.i - b.i)).slice(0, FEW ? 36 : Infinity);   // FEW: 단지 곳곳 36집
  const nI = order.length, BEATS = 12;
  const amp = 1.6 * clamp(BEATS / Math.max(1, nI), .25, 1);   // 한꺼번에 많이 반짝이면 약하게 (하얗게 뭉개지지 않게)
  order.forEach((r, j) => {
    let x;
    if (nI <= BEATS) x = nI > 1 ? Math.pow(j / (nI - 1), .85) : 0;            // 한 집씩 탁, 탁, 탁 (점점 빠르게)
    else x = Math.min(BEATS - 1, Math.floor(Math.pow((j + .5) / nI, .75) * BEATS)) / (BEATS - 1);   // 박자마다 한 무더기씩 (뒤로 갈수록 많이)
    flashT[r.i] = SPK0 + (SPK1 - SPK0) * x; flashAmp[r.i] = amp; spark.push(flashT[r.i]);
  });
  spark.sort((a, b) => a - b);
  slots.forEach(s => { flashH[s.r.i] = s.won; });
  if (FUN_ON) funList.forEach((r, j) => { flashF[r.i] = FUN_POP[j]; });
}
const todayAt = t => { let n = 0; while (n < spark.length && spark[n] <= t) n++; return n; };   // 칩 숫자 (반짝인 집 수)
const litCount = () => OPEN ? 0 : N;   // 이번 편은 주민 집이 늘 켜져 있어요

/* ================= 렌더러 ================= */
const W = 1080, HPX = 1920;
const canvas = document.getElementById('gl');
const renderer = createRenderer(canvas);
renderer.info.autoReset = false;
const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);

scene.background = skyTexture(core);   // 하늘 (해 질 녘 그라데이션 + 별 + 지는 해)
addLights(scene);                      // 빛: 지는 해(오른쪽 앞) + 보랏빛 하늘 + 흙빛 바닥 반사
const roomLight = new THREE.PointLight('#ffd98f', 0, 7, 1.2); scene.add(roomLight);
// 방이 나올 때 뒤 배경을 살짝 어둡게 (방이 또렷하게)
const dimMat = new THREE.MeshBasicMaterial({ color: '#141a40', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
const dimPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), dimMat); dimPlane.visible = false; scene.add(dimPlane);

/* ================= 단지 (js/world — 게임과 같은 동·창문·땅) ================= */
const SH = makeDongShared();   // 창틀 상자 · 창문 판 · 창문 재료 (동끼리 같이 써요)
// 동 하나: 로비 + 몸통 + 옥상 + 층마다 창문. 층수가 안 변하는 동은 한 덩어리로 합치고, 단지 장면에서 올라가는 동만 나눠요
const dongs = [];
const frontD = frontDong(G, ND);   // 카메라 쪽에 가장 가까운 동 = 옥상 바베큐장 (km_mj12 요청 · 게임도 같은 동)
for (let d = 0; d < ND; d++) dongs.push(buildDong(scene, d, G, SH, RISE_AT[d] >= 0 ? F0[d] : FLOORS[d], FLOORS[d], { bbq: d === frontD }));
const decorList = addRibbons(dongs, G, residents);   // 댓글로 약속한 창문 꾸미기 (config.decor: 리본·손가방) — 건물 밖에서도 보여요
// 단지 장면에서 동이 올라가는 모습: f = 층수, b = 로비 높이(0~1), vis = 보이는지
function riseState(d, t){
  const full = { f: FLOORS[d], b: 1, vis: true };
  if (OPEN || RISE_AT[d] < 0 || t < RESET_T) return full;
  const k = seg(t, RISE_AT[d], RISE_AT[d] + RISE);
  if (k >= 1) return full;
  if (F0[d] > 0) return { f: lerp(F0[d], FLOORS[d], easeOut(k)), b: 1, vis: true };
  if (k <= 0) return { f: 0, b: 0, vis: false };   // 아직 안 지어진 동
  return { f: FLOORS[d] * easeOut(seg(k, .14, 1)), b: easeOut(seg(k, 0, .16)), vis: true };   // 로비가 먼저 솟고 층이 쑥쑥
}

// 집마다 불빛 색 (아이디로 정해요, 가끔 TV빛)
const litColor = residents.map(r => litColorOf(r, core));
const tmpC = new THREE.Color();
function updateWindows(t){
  dongs.forEach(D => { D.dirty = false; });
  for (let i = 0; i < N; i++) {
    const d = dongOf(i), D = dongs[d]; if (!D) continue;
    const k = i % PER_DONG;
    let e = 0;   // 반짝일 때(오늘 입주 · 방 공개 · 동이 다 올라감) 잠깐 더 밝게
    if (flashT[i] >= 0 && t >= flashT[i]) e = Math.exp(-(t - flashT[i]) * 5) * flashAmp[i];
    if (flashH[i] >= 0 && t >= flashH[i]) e = Math.max(e, Math.exp(-(t - flashH[i]) * 5) * (isNo1(residents[i]) ? 2.4 : 1.6));
    if (flashF[i] >= 0 && t >= flashF[i]) e = Math.max(e, Math.exp(-(t - flashF[i]) * 4) * 1.8);
    if (riseDone[d] >= 0 && t >= riseDone[d]) e = Math.max(e, Math.exp(-(t - riseDone[d]) * 4) * .9);
    if (GAMTU && i === gRep.i && t >= GPOP) e = Math.max(e, Math.exp(-(t - GPOP) * 3.5) * 2.2);   // 왕관이 내려앉은 입주자대표 창문
    if (DIVE && i === Ls.r.i && t < HOOK_OUT) e = Math.max(e, t < DV.arrive ? 1.6 * smr(seg(t, .08, DV.arrive - .12)) : 1.6 * Math.exp(-(t - DV.arrive) * 5));   // 'dive': 다가가는 창문이 점점 밝아져요 (어느 창문인지 눈이 따라가게)
    const level = e < .002 ? 1 : 1 + e;
    if (D.state[k] === level) continue;
    D.state[k] = level; D.dirty = true;
    D.wins.setColorAt(k, litValue(litColor[i], tmpC, level));
  }
  dongs.forEach(D => { if (D.dirty) D.wins.instanceColor.needsUpdate = true; });
}
// 오픈 편 창문: 예시 집은 댓글이 붙으면 켜졌다가 전경으로 돌아갈 때 다시 꺼지고,
// 1호~10호는 한 칸씩 반짝였다가 다시 어두워져요 (아직 빈 집이라서)
const EX_LIT = boost(new THREE.Color('#ffd98f'), 2.4), SPARK = boost(new THREE.Color('#ffe3a6'), 2.4), tmpC2 = new THREE.Color();
const CHASE = OPEN ? Array.from({ length: Math.min(10, OPEN_FLOORS * PER) }, (_, j) => O.chase0 + j * O.chaseStep) : [];
const exLit = t => OPEN && t >= exSlot.won ? 1 - smr(seg(t, O.exOff[0], O.exOff[1])) : 0;
function updateOpenWindows(t){
  const D = dongs[0];
  for (let k = 0; k < OPEN_FLOORS * PER; k++) {
    let a = 0, lv = 1, col = SPARK;
    if (k === EX.i && t >= exSlot.won) { a = exLit(t); col = EX_LIT; lv = 1 + 1.6 * Math.exp(-(t - exSlot.won) * 5); }
    if (k < CHASE.length) {
      const d = t - CHASE[k], p = d < 0 ? Math.exp(-d * d / .005) : Math.exp(-d * 4.5);
      if (p > a) { a = p; col = SPARK; lv = 1 + .4 * p; }
    }
    if (a < .004) D.wins.setColorAt(k, DARK);
    else D.wins.setColorAt(k, tmpC.lerpColors(DARK, tmpC2.copy(col).multiplyScalar(lv), a));
  }
  D.wins.instanceColor.needsUpdate = true;
}

// 땅: 정사각형 잔디 + 흙 단면 + 아래로 뾰족한 흙덩이
const ground = buildGround(scene);
// 길·나무·가로등·빈 터 (땅 크기에 맞춰 그려요 → renderAt에서)
const deco = makeDeco(scene, G, ND, core, { plots: Math.max(1, facGoals.length) });
// 다음 목표 자리 표시 (오픈 편: 첫 목표 게이지가 나올 때 빛나는 테두리)
const plotMark = new THREE.Group(); scene.add(plotMark);
{
  const K = kit(plotMark);
  [[0, 1.1, 2.3, .12], [0, -1.1, 2.3, .12], [1.1, 0, .12, 2.3], [-1.1, 0, .12, 2.3]].forEach(([x, z, w, d]) => K.b('*' + C.gold, w, .1, d, x, .05, z));
  K.c(C.gray, .03, 1.2, -1.0, .6, -1.0); K.b(C.orange, .5, .32, .03, -.74, 1.02, -1.0);
}
plotMark.position.copy(plotPos(LAY));
// 빈 창문 테두리 (반짝여요): 다음 입주자 자리 (오픈 편은 1호 자리)
const emptyIdx = N;
const emptyMat = new THREE.MeshBasicMaterial({ toneMapped: false, color: '#ffc061' });
const emptyMark = new THREE.Group(); scene.add(emptyMark);
[[0, .25, .92, .06], [0, -.25, .92, .06], [.43, 0, .06, .56], [-.43, 0, .06, .56]].forEach(([x, y, w, h]) => {
  const m = new THREE.Mesh(SH.unitBox, emptyMat); m.position.set(x, y, 0); m.scale.set(w, h, .04); emptyMark.add(m);
});
emptyMark.position.copy(winWorld(emptyIdx)).add(new THREE.Vector3(0, 0, .1));
const GOLD = boost(new THREE.Color('#ffc061'), 2.4);

// 재미 포인트 창문 금테
const funMat = new THREE.MeshBasicMaterial({ toneMapped: false, color: '#ffc061' });
const funMarks = (FUN_ON ? funList : []).map(r => {
  const g = new THREE.Group();
  [[0, .25, .92, .06], [0, -.25, .92, .06], [.43, 0, .06, .56], [-.43, 0, .06, .56]].forEach(([x, y, w, h]) => {
    const m = new THREE.Mesh(SH.unitBox, funMat); m.position.set(x, y, 0); m.scale.set(w, h, .04); g.add(m);
  });
  g.position.copy(winWorld(r.i)).add(new THREE.Vector3(0, 0, .1)); g.visible = false; scene.add(g);
  return g;
});
const funC = funList.length ? funList.reduce((a, r) => a.add(winWorld(r.i)), new THREE.Vector3()).multiplyScalar(1 / funList.length) : null;
// 감투 발표: 입주자대표 창문 금테 + 위에서 쿵 내려앉는 왕관 (기본 도형 · 팔레트 금색 · 로고 없음)
const gMat = new THREE.MeshBasicMaterial({ toneMapped: false, color: '#ffc061' });
const gMark = new THREE.Group(), gCrown = new THREE.Group(), gCrownIn = new THREE.Group();
const gWin = GAMTU ? winWorld(gRep.i) : null;
if (GAMTU) {
  [[0, .25, .92, .06], [0, -.25, .92, .06], [.43, 0, .06, .56], [-.43, 0, .06, .56]].forEach(([x, y, w, h]) => {
    const m = new THREE.Mesh(SH.unitBox, gMat); m.position.set(x, y, 0); m.scale.set(w, h, .04); gMark.add(m);
  });
  gMark.position.copy(gWin).add(new THREE.Vector3(0, 0, .1)); gMark.visible = false; scene.add(gMark);
  const K = kit(gCrownIn);
  K.c(C.warm2, .5, .3, 0, .15, 0, 0, 0, 0, 14);         // 띠 (밝은 금색)
  K.c(C.orange, .52, .08, 0, .05, 0, 0, 0, 0, 14);      // 아래 테두리
  for (let j = 0; j < 5; j++) {                         // 뾰족한 끝 5개 + 반짝이는 구슬
    const a = (j / 5 + .1) * Math.PI * 2, x = Math.sin(a) * .44, z = Math.cos(a) * .44;
    K.k(C.warm, .15, .38, x, .3 + .19, z, 0, 0, 0, 6);
    K.s('*' + C.pale, .075, x, .3 + .4, z);
  }
  K.s('*' + C.orange, .1, 0, .16, .5);                  // 앞 보석 (반짝)
  gCrownIn.scale.setScalar(.6);
  gCrown.add(gCrownIn); gCrown.position.copy(gWin).add(new THREE.Vector3(0, .3, .32)); gCrown.visible = false; scene.add(gCrown);
}
// 목표 시설 (섬 앞 빈 터 두 자리, 정문 쪽을 봐요). 이번 편에 넘은 시설은 단지 장면에서 뿅 하고 생겨요
const facs = facGoals.map((g, k) => {
  const f = buildFacility(g), P = plotPos(LAY, k), mi = miles.indexOf(g);
  f.group.position.copy(P); f.group.rotation.y = Math.PI / 4; scene.add(f.group);
  return Object.assign(f, { goal: g, P, pop: mi >= 0 ? POP_AT[mi] : -1 });
});
const popOut = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };   // 10% 튕겨요

// 구름 (섬 둘레, 섬보다 낮게 떠 있어요)
const clouds = makeClouds(scene, core);
// 구름 시간: 명단(어두운 막) 뒤에서 처음 자리로 되감아서 마지막 프레임 = 첫 프레임
//   명단이 없으면 감투 동대표 표(어두운 막) 뒤 · 그것도 없으면 마지막 방이 화면을 채우고 있을 때
const CW = OPEN ? [0, 1] : ROLL_ON ? [ROLL0 + .3, ROLL_END - .2] : GAMTU ? [GB0 + .3, GAMTU1 - .3] : [Ls.p1, Ls.q0 - .1];
const cloudT = t => OPEN ? t : t - DUR * smr(seg(t, CW[0], CW[1]));

/* ================= 방 (하이라이트 주민) ================= */
// 게임에서 주민이 꾸민 방은 config.reel.useCustomRooms 가 true 일 때만 써요 (기본 false = 댓글로 지어 준 원래 방)
async function customRooms(keys){
  const sb = CFG.supabase || {}, url = String(sb.url || '').replace(/\/+$/, ''), key = String(sb.anonKey || '');
  if (!url || !key || !keys.length) return null;
  try {
    const { checkRoom } = await import('./room-style.js');
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 4000);
    const q = 'select=handle,data&handle=in.(' + keys.map(k => '"' + k + '"').join(',') + ')';
    const headers = { apikey: key };
    if (/^eyJ/.test(key)) headers.Authorization = 'Bearer ' + key;   // 예전 anon 키(JWT)만 · 새 publishable 키는 apikey 로 충분
    const res = await fetch(url + '/rest/v1/rooms?' + encodeURI(q), { headers, signal: ac.signal });
    clearTimeout(to);
    if (!res.ok) return null;
    const m = new Map();
    (await res.json()).forEach(row => { const d = checkRoom(row && row.data); if (d) m.set(row.handle, d); });
    return m;
  } catch (e) { console.warn('꾸민 방을 못 불러서 원래 방으로 그려요', e); return null; }
}
const CUSTOM = CFG.reel && CFG.reel.useCustomRooms === true && !DEMO_ON ? await customRooms(slots.map(s => s.r.key)) : null;
const rooms = slots.map(s => {
  const rr = buildRoom(s.r, core ? core.rng(core.hash('reel-room|' + s.r.key)) : Math.random, CUSTOM ? CUSTOM.get(s.r.key) || null : null);
  rr.group.updateMatrixWorld(true);
  const bx = new THREE.Box3().setFromObject(rr.group);
  rr.corners = [];
  for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) rr.corners.push(new THREE.Vector3(x, y, z));
  rr.group.visible = false; scene.add(rr.group);
  return rr;
});

/* ================= 카메라 =================
   정사영 카메라 상태 = { T: 화면 한가운데에 오는 점, H: 화면 세로 절반 길이, az: 방향 }
   방향 1 : 0.8 : 1 (ELEV · basis 는 js/world/iso.js — 게임과 같은 미니어처 시점) */
const azAt = t => (OPEN ? 36 + 2 * seg(t, 0, 3) + 14 * smr(seg(t, 3, 6.2)) - 9 * smr(seg(t, 16, DUR))   // 오픈 편: 3~6초에 천천히 돌아요
  : t < 1.1 ? 36 + 2.2 * t   // 이번 편: 0초부터 천천히 (끝 → 처음으로 이어질 때도 같은 빠르기) → 전경에서 돌고 → 명단 뒤에서 되돌아와요
    : 38.42 + 11 * smr(seg(t, 1.1, 3.6)) + .15 * (t - 1.1) - 12 * smr(seg(t, AZB0, AZB1))) * deg;
const pxK = st => st.H * 2 / HPX;   // 화면 1px = 몇 m
// 점들이 화면의 rect(px) 안에 꽉 차게
function fitState(pts, az, R, zoom = 1){
  const B = basis(az); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, zs = 0;
  pts.forEach(p => { const X = p.dot(B.r), Y = p.dot(B.u); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); zs += p.dot(B.d); });
  const k = Math.max((x1 - x0) / (R.x1 - R.x0), (y1 - y0) / (R.y1 - R.y0)) * zoom;
  const XT = (x0 + x1) / 2 - ((R.x0 + R.x1) / 2 - W / 2) * k, YT = (y0 + y1) / 2 + ((R.y0 + R.y1) / 2 - HPX / 2) * k;
  return { T: B.r.clone().multiplyScalar(XT).addScaledVector(B.u, YT).addScaledVector(B.d, zs / pts.length), H: k * HPX / 2, az };
}
// 점 P가 화면 (px, py)에 오게
function focusState(P, px, py, H, az){
  const B = basis(az), k = H * 2 / HPX;
  const XT = P.dot(B.r) - (px - W / 2) * k, YT = P.dot(B.u) + (py - HPX / 2) * k;
  return { T: B.r.clone().multiplyScalar(XT).addScaledVector(B.u, YT).addScaledVector(B.d, P.dot(B.d)), H, az };
}
const lerpSt = (A, B, k) => ({ T: A.T.clone().lerp(B.T, k), H: Math.exp(lerp(Math.log(A.H), Math.log(B.H), k)), az: lerp(A.az, B.az, k) });
// 줌과 이동을 한 번에 (van Wijk & Nuij): 멀리 갈수록 중간에 위로 빠지며 줌아웃했다가 다가가요.
// 가까이서 전경으로 돌아갈 때는 먼저 물러나고 나중에 자리를 잡아서, 지붕만 크게 잡히는 순간이 없어요
const RHO = 1.3;
function zoomSt(A, B, k){
  if (k <= 0) return A;
  if (k >= 1) return B;
  const az = lerp(A.az, B.az, k), Bs = basis((A.az + B.az) / 2), D = B.T.clone().sub(A.T);
  const dx = D.dot(Bs.r), dy = D.dot(Bs.u), d1 = Math.hypot(dx, dy);
  const w0 = 2 * A.H * W / HPX, w1 = 2 * B.H * W / HPX, r2_ = RHO * RHO, r4 = r2_ * r2_;   // 화면 가로 폭 기준
  let u, w;
  if (d1 < 1e-4) { u = k; w = w0 * Math.pow(w1 / w0, k); }
  else {
    const b0 = (w1 * w1 - w0 * w0 + r4 * d1 * d1) / (2 * w0 * r2_ * d1), b1 = (w1 * w1 - w0 * w0 - r4 * d1 * d1) / (2 * w1 * r2_ * d1);
    const R0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), R1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), sk = k * (R1 - R0) / RHO;
    u = w0 / (r2_ * d1) * (Math.cosh(R0) * Math.tanh(RHO * sk + R0) - Math.sinh(R0));
    w = w0 * Math.cosh(R0) / Math.cosh(RHO * sk + R0);
  }
  return { T: A.T.clone().addScaledVector(D, u), H: w / 2 * HPX / W, az };
}
function toScreen(P, st){
  const B = basis(st.az), k = pxK(st);
  return { x: W / 2 + (P.dot(B.r) - st.T.dot(B.r)) / k, y: HPX / 2 - (P.dot(B.u) - st.T.dot(B.u)) / k };
}
function applyCam(st){
  const B = basis(st.az);
  cam.position.copy(st.T).addScaledVector(B.d, 150);
  cam.up.set(0, 1, 0); cam.lookAt(st.T);
  const hw = st.H * W / HPX;
  cam.left = -hw; cam.right = hw; cam.top = st.H; cam.bottom = -st.H;
  cam.updateProjectionMatrix();
}
// 동 모서리 점들 (층수 = 다 지어진 높이)
function dongPts(pts, d, pad = 0){
  const p = dongPos(d), top = PL + FLOORS[d] * FH + 1.0;
  for (const dx of [-BW / 2 - pad, BW / 2 + pad]) for (const dz of [-BD / 2 - pad, BD / 2 + pad]) for (const y of [0, top]) pts.push(new THREE.Vector3(p.x + dx, y, p.z + dz));
  return pts;
}
// 전경: 섬과 건물이 자막 아래 칸에 꽉 차게 (동이 많으면 건물이 다 들어오게 조금 물러나요)
// 이번 편은 섬 모서리 대신 동과 목표 시설 자리에 맞춰요 (동이 많아져도 건물이 작아지지 않게)
const WIDE = OPEN ? { x0: -50, x1: 1130, y0: 690, y1: 1620 } : { x0: 30, x1: 1050, y0: 570, y1: 1500 };
function wideState(t){
  const L = LAY, hs = L.S / 2, pts = [];
  if (OPEN) [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => pts.push(new THREE.Vector3(L.x + a * hs, 0, L.z + b * hs)));
  else for (let k = 0; k < Math.max(1, facGoals.length); k++) { const P = plotPos(L, k); for (const dx of [-1.2, 1.2]) for (const dz of [-1.2, 1.2]) pts.push(P.clone().add(new THREE.Vector3(dx, 0, dz))); }
  for (let d = 0; d < ND; d++) dongPts(pts, d);
  const zoom = OPEN ? 1 + .5 * (1 - easeOut(seg(t, 0, 2.8))) : 1;   // 오픈 편: 처음 2초 단지 쪽으로 천천히 다가가요
  return fitState(pts, azAt(t), WIDE, zoom);
}
// 단지 장면: 다 지어진 동 + 목표 시설 자리가 자막과 게이지 사이에 (오른쪽 버튼 자리는 비워요)
function panoSt(t){
  const pts = [];
  for (let d = 0; d < ND; d++) dongPts(pts, d, .2);
  facs.forEach(f => { for (const dx of [-1.2, 1.2]) for (const dz of [-1.2, 1.2]) pts.push(f.P.clone().add(new THREE.Vector3(dx, 0, dz))); });
  return fitState(pts, azAt(t), { x0: 50, x1: 950, y0: 600, y1: 1440 }, 1.02 - .04 * seg(t, GROW0, GROW1));
}
// 목표 시설: 섬 앞 빈 터의 시설들이 자막과 게이지 사이에 크게 (뒤로 건물 아랫부분)
function facSt(t){
  const pts = [];
  (facs.length ? facs : [{ P: plotPos(LAY) }]).forEach(f => { for (const dx of [-1.15, 1.15]) for (const dz of [-1.15, 1.15]) for (const y of [0, 1.6]) pts.push(f.P.clone().add(new THREE.Vector3(dx, y, dz))); });
  return fitState(pts, azAt(t), { x0: 90, x1: 990, y0: 610, y1: 1180 }, 1.0 - .06 * seg(t, OPEN0 + .3, PANO1));
}
// 낮은 동(층이 적은 동)은 창문만 가까이 잡으면 지붕이 화면을 덮어요
// → 동이 통째로 들어오게 물러나서 화면 아래쪽에 두고, 창문 쪽으로는 조금만 다가가요
const DONG_RECT = { x0: 70, x1: 1010, y0: 560, y1: 1500 };
function dongShot(d, t, zoom = 1){
  const p = dongPos(d), top = PL + FLOORS[d] * FH + 1.0, pts = [];
  for (const dx of [-BW / 2 - .1, BW / 2 + .7]) for (const dz of [-BD / 2 - .1, BD / 2 + .1]) for (const y of [0, top]) pts.push(new THREE.Vector3(p.x + dx, y, p.z + dz));
  return fitState(pts, azAt(t), DONG_RECT, zoom);
}
const lowK = d => 1 - smr(seg(FLOORS[d], 6, 9));   // 6층 이하 = 동 전체, 9층 이상 = 창문 가까이
function nearWin(close, P, d, t, zoom){
  const w = lowK(d);
  if (w <= 0) return close;
  const D = dongShot(d, t, zoom), q = toScreen(P, D);
  return lerpSt(close, focusState(P, lerp(q.x, W / 2, .35), lerp(q.y, 1000, .35), D.H, D.az), w);
}
// 하이라이트 창문: F = 창문 앞으로 다가감, R = 방이 나왔을 때 (조금 물러나서 건물이 뒤에 보이게)
// 🎥 화면이 멈춰 있지 않게: 방마다 창문을 축으로 천천히 돌아요 (방향은 번갈아 · 다가갈 때부터 물러날 때까지 SWAY만큼) + 방이 나와 있는 동안 조금씩 다가가요
const SWAY = 8 * deg;
const swayAz = (s, t) => azAt(t) + (s.k % 2 ? -1 : 1) * SWAY * (smr(seg(t, s.mv0, s.q1)) - .5);
const Fst = (s, t) => nearWin(focusState(winWorld(s.r.i), W / 2, 960, 3.0, swayAz(s, t)), winWorld(s.r.i), dongOf(s.r.i), t, .9);
const Rst = (s, t) => nearWin(focusState(winWorld(s.r.i), W / 2, 700, 5.4 * (1 - .09 * smr(seg(t, s.p0, s.q1))), swayAz(s, t)), winWorld(s.r.i), dongOf(s.r.i), t, .96 - .06 * seg(t, s.p0, s.q1));
// 첫 장면 (0초부터 천천히 다가가요 · 끝에서는 음수 시간으로 같은 움직임을 이어서 루프) · 다음 입주 자리 빈 창문
const hookSt = t => { const P = winWorld(HK.r.i); return nearWin(focusState(P, W / 2, 1060, 5.2 * (1 - .035 * Math.min(DIVE ? t - DV.pop : t, 1.6)), azAt(t)), P, dongOf(HK.r.i), t, .96); };
// 'dive': 0초 전경에서 바로 주인공 창문 앞으로 (첫 프레임부터 빠르게 · 닿을 때 부드럽게) → 방이 나오면 조금 물러나요 (방 공개와 같은 움직임)
const hookF = t => { const P = winWorld(HK.r.i); return nearWin(focusState(P, W / 2, 960, 3.0, azAt(t)), P, dongOf(HK.r.i), t, .9); };
const diveK = x => .9 * x * (1 - x) * (1 - x) + x * x * (3 - 2 * x);   // 첫 프레임부터 움직이고(처음 빠르기 0.9) 창문 앞에서 부드럽게 멈춰요
const diveSt = (t, wide) => t < DV.arrive ? zoomSt(wide, hookF(t), diveK(seg(t, 0, DV.arrive))) : lerpSt(hookF(t), hookSt(t), smr(seg(t, DV.pop, DV.pop + .8)));
const ctaSt = t => { const P = winWorld(emptyIdx), d = dongOf(emptyIdx); return nearWin(focusState(P, W / 2, 1010, 2.6 * (1 - .05 * seg(t, T_CTA, T3)), azAt(t)), P, d, t, 1 - .04 * seg(t, T_CTA, T3)); };
// 재미 포인트: 금테 창문들이 자막 아래 칸에 다 들어오게 조금 다가가요 (창문이 없으면 전경 그대로)
function funSt(t, wide){
  if (!funC) return wide;
  const pts = [];
  funList.forEach(r => { const p = winWorld(r.i); for (const dx of [-.6 * UW, .6 * UW]) for (const dy of [-1.1 * FH, 1.6 * FH]) pts.push(p.clone().add(new THREE.Vector3(dx, dy, 0))); });
  const f = fitState(pts, azAt(t), { x0: 130, x1: 950, y0: 700, y1: 1360 }, 1.03 - .05 * seg(t, WIDE_AT, T_CTA + .4));
  if (f.H >= wide.H) return wide;
  return f.H < 2.8 ? focusState(funC, W / 2, 1055, 2.8, f.az) : f;
}
// 빈 창문 장면 전 시점: 재미 포인트가 있으면 그 창문들 쪽, 없으면 전경
const preSt = (t, wide) => FUN_ON ? zoomSt(wide, funSt(t, wide), smr(seg(t, WIDE_AT, WIDE_AT + .7))) : wide;
// 마지막 방으로 가기 전 시점: 단지 장면(시설 → 없으면 전경) → 없으면 바로 앞 방 → 없으면 빈 창문
//   게임 맛보기가 있으면: 맛보기가 끝나는 순간 단지 장면(없으면 전경)으로 돌아와요
//   감투 발표가 있으면: 동대표 표(전경) 뒤에서 바로 마지막 방 창문으로
const preLast = t => GAMTU || EVENT ? wideState(t) : PANO_LEN ? (miles.length ? facSt(t) : panoSt(t)) : PROMO ? wideState(t) : prevSlot ? Rst(prevSlot, t) : OPC ? wideState(t) : ctaSt(t);
// 'comment': 창문을 지나 나온 순간 = 그 집 창문이 화면에 가득 → 뒤로 빠지며 단지 전경
const winClose = t => focusState(winWorld(Ls.r.i), W / 2, 960, .85, azAt(t));
// 감투 발표: 앞 장면(단지 장면 · 없으면 바로 앞 방)에서 입주자대표 창문 앞으로 → 왕관이 쿵 → 동대표 표 뒤로 전경
const gRepSt = t => nearWin(focusState(gWin, W / 2, 830, 3.1 * (1 - .04 * seg(t, GAMTU0 + .6, GB0)), azAt(t)), gWin, dongOf(gRep.i), t, .9);   // 창문·왕관은 자막과 아래 카드 사이
const gFrom = t => EVENT ? wideState(t) : PANO_LEN ? (miles.length ? facSt(t) : panoSt(t)) : prevSlot ? Rst(prevSlot, t) : wideState(t);
function gamtuCam(t, wide){
  if (t < GB0) return zoomSt(gFrom(t), gRepSt(t), smr(seg(t, GAMTU0 - .05, GAMTU0 + .6)));
  return zoomSt(gRepSt(t), wide, smr(seg(t, GB0 - .1, GB0 + .5)));
}
function camEp(t, wide){
  if (t >= OUT0 - .3) {   // 마지막 인사: 멈춘 전경에서 OUT_HOLD(2초)를 읽힌 뒤 창문으로 (루프: 주인공 창문 → 빛 → 댓글 카드 · 또는 첫 장면 방)
    if (t < OUT0 + OUT_HOLD) return wide;
    return OPC ? zoomSt(wide, winClose(t), smr(seg(t, OUT0 + OUT_HOLD, END_FL)))
      : DIVE ? lerpSt(wide, wideState(t - DUR), smr(seg(t, OUT0 + OUT_HOLD, DUR)))   // 'dive': 첫 프레임과 같은 전경으로 천천히 돌아가요
      : zoomSt(wide, hookSt(t - DUR), smr(seg(t, OUT0 + OUT_HOLD, DUR - .3)));
  }
  if (t >= Ls.q0) return zoomSt(Rst(Ls, t), wide, smr(seg(t, Ls.q0, ROLL0 + .8)));   // 명단: 뒤로 물러나 전경 (다음 편 예고도 전경에서)
  if (t >= Ls.mv0) return t < Ls.arrive ? zoomSt(preLast(t), Fst(Ls, t), whip(seg(t, Ls.mv0, Ls.arrive)))
    : lerpSt(Fst(Ls, t), Rst(Ls, t), smr(seg(t, Ls.p0, Ls.p1 + .3)));
  if (GAMTU && t >= GAMTU0 - .05) return gamtuCam(t, wide);
  if (EVENT && t >= EV0 - .05) return zoomSt(PANO_LEN ? (miles.length ? facSt(t) : panoSt(t)) : prevSlot ? Rst(prevSlot, t) : OPC ? wide : ctaSt(t), wide, smr(seg(t, EV0 - .05, EV0 + .6)));   // 오늘의 사건: 전경
  if (PANO_LEN && t >= P_START) {   // 단지 장면: 물러나서 동이 쑥쑥 → 목표 시설 쪽으로
    const from = prevSlot ? Rst(prevSlot, t) : OPC ? wide : ctaSt(t);
    if (!GROW) return zoomSt(from, facSt(t), smr(seg(t, P_START, OPEN0 + .6)));
    const pw = zoomSt(from, panoSt(t), smr(seg(t, P_START, GROW0 + .55)));
    return miles.length ? zoomSt(pw, facSt(t), smr(seg(t, OPEN0 - .15, OPEN0 + .55))) : pw;
  }
  for (let k = nH - 2; k >= 0; k--) {
    const s = slots[k];
    if (t < s.mv0) continue;
    if (t < s.arrive) return zoomSt(k ? Rst(slots[k - 1], t) : OPC ? wide : ctaSt(t), Fst(s, t), whip(seg(t, s.mv0, s.arrive)));
    return lerpSt(Fst(s, t), Rst(s, t), smr(seg(t, s.p0, s.p1 + .3)));
  }
  if (OPC) return t < OC.cut ? winClose(t) : zoomSt(winClose(t), wide, smr(seg(t, OC.cut, OC.wide)));   // 창문 밖으로 빠지며 전경
  if (t >= T_CTA - .1) return zoomSt(preSt(t, wide), ctaSt(t), smr(seg(t, T_CTA - .1, T_CTA + .7)));   // 다음 입주 자리 빈 창문
  if (t < HOOK_OUT) return DIVE ? diveSt(t, wide) : hookSt(t);
  if (t >= WIDE_AT) return preSt(t, wide);   // 전경 (재미 포인트가 있으면 그 창문들 쪽으로)
  return zoomSt(hookSt(t), wide, smr(seg(t, HOOK_OUT, WIDE_AT)));   // 방에서 빠져나와 전경으로
}
// 오픈 편 카메라: 전경 → 예시 창문 앞 → 방 → 위로 빠지며 전경 → 마지막엔 1호 자리 앞
const exP = OPEN ? winWorld(EX.i) : null, no1P = winWorld(0);
const exF = t => focusState(exP, W / 2, 1000, 2.4 * (1 - .05 * seg(t, exSlot.arrive, exSlot.p0)), azAt(t));   // 예시 창문 앞 (천천히 다가가요)
const exR = t => focusState(exP, W / 2, 760, 4.2 * (1 - .025 * seg(t, exSlot.p1, exSlot.q1)), azAt(t));      // 방이 나왔을 때 (조금 물러나서 건물이 뒤에)
const no1St = t => focusState(no1P, W / 2, 1010, 2.5 * (1 - .05 * seg(t, O.end + .9, DUR)), azAt(t));       // 마지막: 1호 자리
function camOpen(t, wide){
  const s = exSlot;
  if (t >= O.end) return zoomSt(wide, no1St(t), smr(seg(t, O.end, O.end + .9)));
  if (t >= s.q0) return zoomSt(exR(t), wide, smr(seg(t, s.q0, O.back)));   // 위로 빠지며 줌아웃 → 전경
  if (t >= s.p0) return lerpSt(exF(t), exR(t), smr(seg(t, s.p0, s.p1 + .3)));
  if (t >= s.mv0) return zoomSt(wide, exF(t), smr(seg(t, s.mv0, s.arrive)));
  return wide;
}

// 지금 카메라가 보고 있는 창문 (가까이 볼 때만, 이번 편) → 그 앞을 가리는 동은 잠깐 숨겨요
function focusAt(t){
  const win = i => ({ P: winWorld(i), d: dongOf(i) });
  if (t >= OUT0 - .3) return OPC ? (t >= OUT0 + OUT_HOLD - .1 ? win(Ls.r.i) : null) : !DIVE && t >= DUR - .7 ? win(HK.r.i) : null;
  if (t >= Ls.q0) return null;
  if (t >= Ls.mv0) return win(Ls.r.i);
  if (GAMTU && t >= GAMTU0) return t < GB0 + .55 ? win(gRep.i) : null;   // 감투 발표: 입주자대표 창문 → 동대표 표 (물러나는 동안에도 앞 동은 숨겨 둬요)
  if (EVENT && t >= EV0 + .3) return null;   // 오늘의 사건 (전경)
  if (PANO_LEN && t >= P_START + .3) return null;   // 단지 장면 (물러나 있어요)
  for (let k = nH - 2; k >= 0; k--) if (t >= slots[k].mv0) return win(slots[k].r.i);
  if (OPC) return win(Ls.r.i);
  if (t >= T_CTA) return win(emptyIdx);
  if (funC && t >= WIDE_AT) return { P: funC, d: dongOf(funList[0].i) };
  return win(HK.r.i);
}
function hideOccluders(st, wide, t){
  if (st.H > .5 * wide.H) return;
  const F = focusAt(t); if (!F) return;
  const B = basis(st.az), pz = F.P.dot(B.d), ps = toScreen(F.P, st), v = new THREE.Vector3();
  dongs.forEach((D, d) => {
    if (d === F.d || !D.g.visible) return;
    const p = dongPos(d), top = PL + Math.max(0, D.fl) * FH + 1.1;
    let zmax = -1e9, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const dx of [-BW / 2 - .1, BW / 2 + .6]) for (const dz of [-BD / 2 - .1, BD / 2 + .1]) for (const y of [0, top]) {
      v.set(p.x + dx, y, p.z + dz); zmax = Math.max(zmax, v.dot(B.d));
      const q = toScreen(v, st); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
    }
    if (zmax > pz + .3 && ps.x > x0 - 60 && ps.x < x1 + 60 && ps.y > y0 - 60 && ps.y < y1 + 60) D.g.visible = false;
  });
}

/* ================= 방 배치 =================
   방은 화면 가로의 75% (튕길 때도 80%를 넘지 않게), 가로 한가운데, 이름표 위 칸(top ~ cardTop-34)의 세로 가운데.
   이번 편 첫 장면(끝 장면)은 자막 아래 칸에 (이름표 없이) */
const ROOM_W = .75;
let roomRect = null;
function placeRoom(rm, s, st, t, cardTop, top = 300){
  const B = basis(st.az), k = pxK(st);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), st.az - Math.PI / 4 + (-.08 + .16 * seg(t, s.p1, s.q0)));
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const v = new THREE.Vector3();
  rm.corners.forEach(c => { v.copy(c).applyQuaternion(q); const X = v.dot(B.r), Y = v.dot(B.u); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); });
  const bot = cardTop - 34;
  const full = Math.min(ROOM_W * W * k / (x1 - x0), (bot - top) * k / (y1 - y0));
  const XT = st.T.dot(B.r), YT = st.T.dot(B.u), ZT = st.T.dot(B.d);
  const cx = XT, cy = YT - ((top + bot) / 2 - HPX / 2) * k;
  const wp = winWorld(s.r.i), wx = wp.dot(B.r), wy = wp.dot(B.u);
  const out = seg(t, s.q0, s.q1);
  const a = out > 0 ? 1 - smr(out) : backOut(seg(t, s.p0, s.p1)), m = out > 0 ? 1 - smr(out) : easeOut(seg(t, s.p0, s.p1));
  const S = Math.max(.001, full * a);
  const X = lerp(wx, cx, m) - S * (x0 + x1) / 2, Y = lerp(wy, cy, m) - S * (y0 + y1) / 2;
  rm.group.position.copy(B.r).multiplyScalar(X).addScaledVector(B.u, Y).addScaledVector(B.d, ZT + 40);   // 다른 건물보다 늘 앞에
  rm.group.quaternion.copy(q); rm.group.scale.setScalar(S);
  rm.group.updateMatrixWorld(true);
  roomRect = { l: W / 2 + (X + S * x0 - XT) / k, r: W / 2 + (X + S * x1 - XT) / k, t: HPX / 2 - (Y + S * y1 - YT) / k, b: HPX / 2 - (Y + S * y0 - YT) / k };
  return a;
}

/* ================= 글자 (DOM) ================= */
const $ = id => document.getElementById(id);
const el = { cap1: $('cap1'), cap2: $('cap2'), stat: $('stat'), tag: $('tag'), tagCard: document.querySelector('#tag .card'), tagTop: $('tagTop'), tagSeq: $('tagSeq'),
  tagNo: $('tagNo'), tagGold: $('tagGold'), tagName: $('tagName'), tagChips: $('tagChips'),
  goal: $('goal'), goalText: $('goalText'), goalFill: $('goalFill'), goalNum: $('goalNum'), goalLab: $('goalLab'),
  end: $('end'), hint: $('hint'), scrim: $('scrim'), veil: $('veil'), rollHead: $('rollHead'), roll: $('roll'), rollIn: $('rollIn'),
  fun: $('fun'), grow: $('grow'), opened: $('opened'), note1: $('note1'), note2: $('note2'), note3: $('note3'),
  next: $('next'), nextGoal: $('nextGoal'), nextFill: $('nextFill'), nextNum: $('nextNum'),
  ocard: $('ocard'), ocAv: $('ocAv'), ocId: $('ocId'), ocTx: $('ocTx'), otag: $('otag'), inCap: $('inCap'), linkChip: $('linkChip'), ctaS: $('ctaS'), flash: $('flash'), fade: $('fade'),
  pCap: $('pCap'), pStamp: $('pStamp'), pChat: $('pChat'), bub1: $('bub1'), bub2: $('bub2'), pPill: $('pPill'), pPillTxt: $('pPillTxt'), note3b: $('note3b'),
  tease: $('tease'), teaseS: $('teaseS'), gCap: $('gCap'), gCapS: $('gCapS'), gCap2: $('gCap2'), gCard: $('gCard'), gUnit: $('gUnit'), gName: $('gName'), gChips: $('gChips'),
  gBoard: $('gBoard'), gRows: $('gRows'),
  evCap: $('evCap'), evCapS: $('evCapS'), evCard: $('evCard'), evAv: $('evAv'), evId: $('evId'), evTx: $('evTx'), evCap2: $('evCap2'), evCap2S: $('evCap2S'),   // 📢 오늘의 사건
  rule1: $('rule1'), rule2: $('rule2'), first: $('first'), cmt: $('cmt'), cmtTxt: $('cmtTxt'), no1: $('no1') };   // 아랫줄은 오픈 편
const stage = $('stage');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const em = s => esc(s).replace(/\[(.+?)\]/g, '<em>$1</em>');   // [강조] → 노란 글씨
function fitLine(node, maxW, maxPx, minPx){
  node.style.fontSize = maxPx + 'px';
  if (node.clientWidth && getComputedStyle(node).display === 'block') maxW = Math.min(maxW, node.clientWidth);   // 카드 안쪽 폭에 맞춰요
  const w = node.scrollWidth;
  if (w <= maxW) return;
  let fs = Math.max(minPx, Math.floor(maxPx * maxW / w));
  node.style.fontSize = fs + 'px';
  for (let i = 0; i < 8 && fs > minPx && node.scrollWidth > maxW; i++) node.style.fontSize = (fs -= 1) + 'px';   // 안쪽 여백까지 들어가게
}
const TEXT_W = 830;   // 왼쪽 64px ~ 894px (오른쪽 15%는 비워둬요)
// same = true → 두 줄을 같은 크기로 (긴 줄에 맞춰 줄여요)
function setCaption(box, l1, l2, maxPx = 84, same = false){
  box.innerHTML = '<div class="ln">' + em(l1) + '</div>' + (l2 ? '<div class="ln">' + em(l2) + '</div>' : '');
  const lines = [...box.querySelectorAll('.ln')];
  lines.forEach(n => fitLine(n, TEXT_W, maxPx, 40));
  if (same) { const fs = Math.min(...lines.map(n => parseFloat(n.style.fontSize))); lines.forEach(n => { n.style.fontSize = fs + 'px'; }); }
}
const BIG = 143;   // 첫 자막 = 예전(84px)의 1.7배
const SMALL = 64;  // 작은 자막
let hookTop = 640;   // 첫 장면 방이 들어갈 칸 위쪽 (자막 바로 아래)
let lastTop = 300;   // 마지막 방이 들어갈 칸 위쪽 ("이 방 마음에 들면 ❤️" 아래)
const HOOK_BOT = 1410;
const growLine = ND > NDprev ? '[' + NDprev + '동 → ' + ND + '동] 🏗️' : '[' + Math.max(...F0) + '층 → ' + Math.max(...FLOORS) + '층] 🏗️';
const openLine = miles.length ? '[' + miles.map(g => g.name).join('·') + '] 오픈 ' + miles.map(g => goalKind(g.name).emoji).join('') : '';
// 첫 장면 댓글 카드: 동그란 프로필(팔레트 색) + @아이디 + 댓글 내용 (직업·취미 칸으로 다시 써요 · 원문은 저장소에 없어요)
const OC_R = !OPEN ? Ls.r : null;
const OC_LINES = OC_R ? [OC_R.jobL ? '직업: ' + OC_R.jobL + ((OC_R.jobList || [])[0] ? ' ' + OC_R.jobList[0] : '') : '',
  OC_R.hobL ? '취미: ' + OC_R.hobL + ((OC_R.hobList || [])[0] ? ' ' + OC_R.hobList[0] : '') : ''].filter(Boolean) : [];
const OC_AVS = [['#ff7a45', '#ffc061'], ['#6b4580', '#e07f63'], ['#3f8f63', '#ffd98f'], ['#2c2b66', '#a9c4ff'], ['#e07f63', '#f4ae6e']];
// 카드 자리: 방이 들어갈 칸(heroRect) 가운데 · 이름표(otag)는 자막 바로 아래 · 꽃가루는 카드 자리에서
let ocW = 0, ocH = 0, otW = 0, otH = 0, otagY = 660, cardCY = 1080, evW = 0, evH = 0, evY = 950;   // ev = 📢 오늘의 사건 카드
let heroRect = { x0: 84, x1: 874, y0: 780, y1: 1400 }, promoRect = { x0: 100, x1: 980, y0: 600, y1: 1235 };
const COL_X = (64 + 894) / 2;   // 글자 칸(왼쪽 64px ~ 894px) 가운데 — 댓글 카드·이름표·방이 여기에 맞춰 서요 (오른쪽 15%는 비워요)
const fitW = (node, maxW, maxPx, minPx) => {   // 글자 폭(width: max-content)이 maxW 안에 들어가게
  node.style.fontSize = maxPx + 'px';
  const w = node.offsetWidth;
  if (w > maxW) node.style.fontSize = Math.max(minPx, Math.floor(maxPx * maxW / w)) + 'px';
};
function setOcard(){
  if (!OC_R) return;
  const av = OC_AVS[(core ? core.hash('av|' + OC_R.key) : 0) % OC_AVS.length];
  el.ocAv.style.background = 'linear-gradient(135deg,' + av[0] + ',' + av[1] + ')';
  el.ocId.textContent = '@' + OC_R.id;
  el.ocTx.innerHTML = OC_LINES.map(l => '<div>' + esc(l) + '</div>').join('');
  el.ocard.style.transform = 'none';
  const inner = 830 - 80 - 10;   // 카드 안 글자 폭 (안쪽 여백 · 테두리 빼고)
  fitW(el.ocId, inner - 92 - 40 - 170, 46, 26);   // 프로필 동그라미 · '💬 댓글' 칩 자리는 비워요
  const lines = [...el.ocTx.children];
  lines.forEach(n => fitW(n, inner, 74, 36));
  if (lines.length) { const fs = Math.min(...lines.map(n => parseFloat(n.style.fontSize))); lines.forEach(n => { n.style.fontSize = fs + 'px'; }); }
  ocW = el.ocard.offsetWidth; ocH = el.ocard.offsetHeight;
  el.otag.innerHTML = '<b>' + esc(ND > 1 ? unitName(OC_R.i) : unitName(OC_R.i).replace(/^\d+동 /, '')) + '</b>@' + esc(OC_R.id) + '<span class="nim"> 님의 방</span>';
  el.otag.style.fontSize = '50px';
  if (el.otag.offsetWidth > 830) el.otag.style.fontSize = Math.max(26, Math.floor(50 * 830 / el.otag.offsetWidth)) + 'px';
  otW = el.otag.offsetWidth; otH = el.otag.offsetHeight;
}
// 감투 발표 글자: 자막 · 입주자대표 카드(호수 · @아이디 · 친구 태그 수 · 직업·취미) · 동대표 표 (동마다 한 줄)
const gRows = gDong.map((r, d) => r && { r, d }).filter(Boolean);
const tagTxt = r => r.tags > 0 ? '👥 ' + r.tags : '선착순';
function setGamtu(){
  setCaption(el.gCap, '첫 [감투 발표] 👑', '', 112);
  setCaption(el.gCapS, '친구 태그 [1등] → 입주자대표', '', 54);
  el.gCapS.style.top = (300 + el.gCap.offsetHeight + 12) + 'px';
  setCaption(el.gCap2, '동대표 [' + gRows.length + '명] 🏅', '', 112);
  const r = gRep, jobE = (r.jobList && r.jobList[0]) || '', hobE = (r.hobList && r.hobList[0]) || '';
  el.gUnit.textContent = ND > 1 ? unitName(r.i) : unitName(r.i).replace(/^\d+동 /, '');
  el.gName.innerHTML = '<span class="id">@' + esc(r.id) + '</span><span class="nim"> 님</span>';
  fitLine(el.gName, TEXT_W - 8, 78, 22);   // 아이디는 자르지 않고 글자를 줄여요
  const chips = [[r.tags > 0 ? '👥' : '', r.tags > 0 ? '친구 태그 ' + r.tags + '명' : '선착순 입주'], [jobE, r.jobL], [hobE, r.hobL]].filter(c => c[1]);
  el.gChips.innerHTML = chips.map(c => '<span class="chip">' + esc((c[0] ? c[0] + ' ' : '') + c[1]) + '</span>').join('');
  el.gChips.querySelectorAll('.chip').forEach(n => { n.style.maxWidth = 'none'; fitLine(n, (el.gChips.clientWidth || TEXT_W - 70) - 8, 42, 22); n.style.maxWidth = ''; });
  const fs = gRows.length <= 8 ? 56 : gRows.length <= 12 ? 42 : 34;
  el.gRows.innerHTML = gRows.map(g => '<div class="grw"><span class="dn">' + (g.d + 1) + '동</span><span class="gid">@' + esc(g.r.id) + '</span><span class="gt">' + tagTxt(g.r) + '</span></div>').join('');
  el.gRows.querySelectorAll('.grw').forEach(n => { n.style.fontSize = fs + 'px'; });
  el.gRows.querySelectorAll('.gid').forEach(n => fitLine(n, 9999, fs, 20));
  el.gBoard.style.top = (300 + el.gCap2.offsetHeight + 30) + 'px';
}
function setCaptions(){
  if (OPEN) {   // 오픈 편 자막
    setCaption(el.cap1, '이 아파트,', '', BIG);
    setCaption(el.cap2, '아직 [아무도]', '안 살아요', BIG);
    setCaption(el.rule1, '댓글에 [직업 + 취미]를', '남기면');
    setCaption(el.rule2, '그 집에 [불이 켜지고]', '[방]이 공개돼요');
    setCaption(el.first, '선착순 [1호 입주자]는', '다음 화 [첫 장면 주인공]');
    setCaption(el.end, '댓글에 [직업 + 취미]', '다음 화에 [당신 방] 공개');
    return;
  }
  const [h1, h2 = ''] = HOOK_TXT.split(/\s*\/\s*/);
  setCaption(el.cap1, h1, h2, BIG, true);                                   // 0초부터 (끝에서 다시)
  if (OPC) {   // 첫 4초 'comment'
    setCaption(el.inCap, '내 방에 직접', '[들어갈] 수도 있어요 👀', 104, true);   // 2.75~4.3초 (방 안 → 창문 밖 · 🔗 칩·작은 줄은 뺐어요)
    setOcard();
    otagY = 300 + el.cap1.offsetHeight + 28;                                     // 이름표: 자막 바로 아래
    heroRect = { x0: 84, x1: 874, y0: otagY + otH + 26, y1: 1400 };               // 방: 이름표 아래 ~ 아래 25% 위 (글자 칸 가운데)
    cardCY = Math.round((heroRect.y0 + heroRect.y1) / 2);                          // 카드 = 방이 커져 나올 자리
  } else {
    setCaption(el.note1, '마지막에 [내 이름] 나와요 👀', '', SMALL);            // 1.5~3초
    setCaption(el.end, '댓글에 [직업 / 취미]', '→ 다음 편에 [내 방]', 104, true);   // 3~5초
  }
  if (PROMO) {   // 게임 맛보기
    setCaption(el.pCap, '내 방 직접 꾸미고', '이웃이랑 [수다] 🎨', 104, true);
    promoRect = { x0: 100, x1: 980, y0: 300 + el.pCap.offsetHeight + 36, y1: 1235 };
    el.pChat.style.top = '985px';
  }
  setCaption(el.note3b, '내 방은 [프로필 링크]에서 🔗', '', 54);
  if (TEASE) {   // 다음 편 예고: 큰 한 줄 + (/ 뒤) 작은 줄
    const [z1, z2 = ''] = TEASE.split(/\s*\/\s*/);
    setCaption(el.tease, z1, '', 104);
    setCaption(el.teaseS, z2, '', 54);
    el.teaseS.style.top = (300 + el.tease.offsetHeight + 12) + 'px';
  }
  if (GAMTU) setGamtu();
  if (EVENT) setEvent();
  if (GROW) setCaption(el.grow, SINCE_TXT, growLine, 112, true);
  if (miles.length) setCaption(el.opened, SINCE_TXT, openLine, 112, true);
  setCaption(el.note2, '이 방 마음에 들면 ❤️', '', SMALL);
  setCaption(el.rollHead, '빨라요! 멈춰서 [찾아보세요] 👀', '', 72);
  setCaption(el.note3, '이웃 될 [친구]에게 보내기 ✈️', '', 72);
  if (FUN_ON) {   // 재미 포인트: "이 아파트엔 / [대통령]이 2명 살아요" ({n} = 그런 주민 수)
    const [f1, f2 = ''] = String(FUNC.text).replace(/\{n\}/g, String(funList.length)).split(/\s*\/\s*/);
    setCaption(el.fun, f1, f2, 112, true);
  }
  if (nextGoal) {   // 다음 목표 게이지: "🎯 다음 목표: [1,000세대] 단지 축제" + 지금 ○세대 · [○세대] 남았어요
    el.nextGoal.innerHTML = '🎯 다음 목표: ' + em('[' + nextGoal.at.toLocaleString('ko-KR') + '세대] ' + nextGoal.name);
    fitLine(el.nextGoal, TEXT_W - 70, 48, 28);
  }
  el.stat.style.top = OPC ? (300 + el.inCap.offsetHeight + 24) + 'px' : ROLL_ON ? (300 + el.note1.offsetHeight + 18) + 'px' : '300px';   // 칩은 작은 자막 바로 아래 ('comment'는 방 안 자막 아래 · 작은 자막이 없으면 맨 위)
  setStat(FEW ? N : today.length, true);   // 칩 글자 크기는 마지막 숫자로 맞춰요
  el.note3b.style.top = (300 + el.note3.offsetHeight + 14) + 'px';
  if (PROMO) el.pPill.style.top = '1250px';
  hookTop = 300 + el.cap1.offsetHeight + 34;
  lastTop = 300 + el.note2.offsetHeight + 26;
}
// 다음 목표 게이지 숫자: "지금 508세대 · [492세대] 남았어요"
let nextShown = -1;
function setNextNum(n){
  if (n === nextShown) return;
  nextShown = n;
  el.nextNum.innerHTML = '지금 ' + n.toLocaleString('ko-KR') + '세대 · ' + em('[' + Math.max(0, nextGoal.at - n).toLocaleString('ko-KR') + '세대] 남았어요');
}
// 이번 편 칩: "🏠 오늘 입주 ○명 · 총 ○세대" (오늘 창문이 반짝일 때 숫자가 같이 올라가요) · 새 주민이 적은 편(FEW)은 "🏠 5일 만에 ○세대"
const DAYS_TXT = dayNo === 1 ? '하루' : dayNo + '일';
const STAT_TXT = FEW ? DAYS_TXT + ' 만에 ' + N.toLocaleString('ko-KR') + '세대' : '오늘 입주 ' + today.length + '명 · 총 ' + N + '세대';
let statFs = 50, statShown = -1;
function setStat(n, measure){
  if (!measure && n === statShown) return;
  statShown = n;
  el.stat.innerHTML = FEW ? '<span class="pill">🏠 ' + DAYS_TXT + ' 만에 <b>' + n.toLocaleString('ko-KR') + '세대</b></span>'
    : '<span class="pill">🏠 오늘 입주 <b>' + n.toLocaleString('ko-KR') + '명</b> · 총 <b>' + N.toLocaleString('ko-KR') + '세대</b></span>';
  const pill = el.stat.firstChild;
  if (measure) {
    const F0 = FEW && !OPC ? 80 : 50;   // FEW: 그 장면 글자가 칩 하나뿐이라 크게
    pill.style.fontSize = F0 + 'px';
    const w = pill.offsetWidth, pad = 84;   // 안쪽 여백 + 테두리
    statFs = w > TEXT_W ? Math.max(30, Math.floor(F0 * (TEXT_W - pad) / (w - pad))) : F0;
  }
  pill.style.fontSize = statFs + 'px';
}
setCaptions();
if (OPEN) el.stat.innerHTML = '<span class="pill">🏠 <b>' + dayNo + '일차</b> · 입주민 <b>0명</b></span>';
if (OPEN && nextGoal) {   // 오픈 편: 첫 목표, 게이지 0
  el.goalLab.textContent = '🎯 첫 목표';
  el.goalText.innerHTML = em('[' + nextGoal.at + '세대] 모이면') + '<br>' + esc(nextGoal.name + josa(nextGoal.name, '이', '가') + ' ' + nextGoal.verb);
  el.goalNum.textContent = '0 / ' + nextGoal.at.toLocaleString('ko-KR') + '세대';
}
el.cmtTxt.textContent = OPEN_EX.job + ' / ' + OPEN_EX.hobby;
el.hint.textContent = '▶ 화면을 누르면 ' + Math.round(DUR) + '초 장면이 시작돼요';

// 이름표: 순서(1/3) · 호수 · 🥇 1호 입주자 + "@아이디 님의 방" + 직업·취미 칩
const tagData = slots.map(s => {
  const r = s.r, jobE = (r.jobList && r.jobList[0]) || '', hobE = (r.hobList && r.hobList[0]) || '';
  const chips = [[jobE, r.jobL], [hobE, r.hobL]].filter(c => c[1]);
  if (OPEN) return { no: '', name: '예시', suffix: ' · 이런 방이 생겨요', chips };   // 오픈 편: 아이디 대신 "예시" (가짜 아이디는 안 써요)
  return { no: unitName(r.i), name: '@' + r.id, suffix: ' 님의 방', chips, seq: (s.k + 1) + '/' + nH, gold: isNo1(r) };
});
let tagShown = -1;
const tagH = [];
function showTag(k){
  if (tagShown === k) return;
  tagShown = k;
  if (k < 0) return;
  const d = tagData[k];
  el.tagNo.textContent = d.no;
  el.tagNo.style.display = d.no ? '' : 'none';
  el.tagSeq.textContent = d.seq || '';
  el.tagSeq.style.display = d.seq ? '' : 'none';
  el.tagGold.style.display = d.gold ? '' : 'none';
  el.tagTop.style.display = d.no || d.seq || d.gold ? '' : 'none';
  el.tagCard.classList.toggle('gold', !!d.gold);
  el.tagName.innerHTML = '<span class="id">' + esc(d.name) + '</span><span class="nim">' + esc(d.suffix) + '</span>';
  fitLine(el.tagName, TEXT_W - 8, 78, 22);   // 아이디는 자르지 않고 글자를 줄여요
  el.tagChips.innerHTML = d.chips.map(c => '<span class="chip">' + esc((c[0] ? c[0] + ' ' : '') + c[1]) + '</span>').join('');
  // 칩은 폭 제한을 잠깐 풀고 재요 (제한된 채로 재면 넘친 글자가 오른쪽 테두리에 닿아요)
  el.tagChips.querySelectorAll('.chip').forEach(n => { n.style.maxWidth = 'none'; fitLine(n, (el.tagChips.clientWidth || TEXT_W - 70) - 8, 42, 22); n.style.maxWidth = ''; });
  tagH[k] = el.tag.offsetHeight;
}
function measureTags(){ tagShown = -2; slots.forEach((s, k) => showTag(k)); tagShown = -2; }
const show = (node, a, dy = 24) => { node.style.opacity = a.toFixed(3); node.style.transform = 'translateY(' + ((1 - a) * dy).toFixed(1) + 'px)'; node.style.visibility = a > .001 ? 'visible' : 'hidden'; };
const hideEl = e => { e.style.visibility = 'hidden'; e.style.opacity = '0'; };

// 명단: 오늘 입주한 아이디 전체 (입주 순서, 하이라이트는 노란 글씨, 선착순 1호는 🥇)
// 30명까지 한 줄, 90명까지 두 줄, 200명까지 세 줄, 그 넘으면 네 줄로. 아이디는 자르지 않고 칸에 맞게 글자를 줄여요
const rollList = OPEN ? [] : today.slice().sort((a, b) => a.i - b.i);
const nRoll = rollList.length;
const ROLL_COLS = nRoll <= 30 ? 1 : nRoll <= 90 ? 2 : nRoll <= 200 ? 3 : 4, ROLL_FS = nRoll <= 12 ? 72 : [0, 58, 46, 36, 30][ROLL_COLS];
if (!OPEN) {
  el.rollIn.style.gridTemplateColumns = 'repeat(' + ROLL_COLS + ', minmax(0, 1fr))';
  if (ROLL_COLS >= 4) el.rollIn.style.columnGap = '16px';
  el.rollIn.innerHTML = rollList.map(r => '<div class="rid' + (hlSet.has(r) ? ' hl' : '') + '">' + (isNo1(r) ? '🥇 ' : '') + '@' + esc(r.id) + '</div>').join('');
}
const ROLL_BOT = 1410, FADE_T = 56, FADE_B = 84;   // 명단 칸 아래 끝 · 위아래가 흐려지는 폭 (reel.html #roll 과 같게)
let rollWin = 900, rollH = 0;
function measureRoll(){
  if (OPEN) return;
  const top = 300 + el.rollHead.offsetHeight + 30;   // 머리글 바로 아래부터
  rollWin = ROLL_BOT - top;
  el.roll.style.top = top + 'px'; el.roll.style.height = rollWin + 'px';
  el.rollIn.querySelectorAll('.rid').forEach(n => fitLine(n, 9999, ROLL_FS, 18));
  if (ROLL_COLS > 1) el.rollIn.querySelectorAll('.rid').forEach(n => { if (parseFloat(n.style.fontSize) < ROLL_FS * .72) { n.classList.add('wide'); fitLine(n, 9999, ROLL_FS, 18); } });   // 긴 아이디는 두 칸을 써요
  rollH = el.rollIn.offsetHeight;
}
function rollY(t){
  const short = rollH <= rollWin - FADE_T - FADE_B;
  const Y1 = short ? (rollWin - rollH) / 2 : rollWin - FADE_B - rollH;   // 끝: 짧으면 가운데, 길면 마지막 줄이 아래쪽에
  const Y0 = Math.max(Y1, FADE_T) + .45 * rollWin;                        // 처음: 아래에서 올라와요
  return lerp(Y0, Y1, trap(seg(t, ROLL0 + .05, ROLL_END - .15)));
}

// 재미 포인트 이름표: 금테 창문 위에 "🏛️ 204호" (아이디 대신 호수)
const funTags = (FUN_ON ? funList : []).map(r => {
  const e = document.createElement('div'); e.className = 'idtag';
  const m = (r.job || '').includes(funWho) ? (r.jobList || [])[0] : (r.hobList || [])[0];
  e.textContent = (m ? m + ' ' : '') + (ND > 1 ? unitName(r.i) : unitName(r.i).replace(/^\d+동 /, ''));
  stage.insertBefore(e, el.hint); return e;
});
const tagLift = new THREE.Vector3(0, .38, .1);
function funTagsAt(t, st){
  funTags.forEach((e, j) => {
    const a = easeOut(seg(t, FUN_POP[j] + .05, FUN_POP[j] + .3)) * (1 - seg(t, T_CTA - .05, T_CTA + .2));
    if (a <= .001) { hideEl(e); return; }
    const P = toScreen(winWorld(funList[j].i).add(tagLift), st), w = e.offsetWidth, h = e.offsetHeight;
    const x = clamp(P.x - w / 2, 64, 894 - w), y = clamp(P.y - h - 6, 290, 1420 - h);
    e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + (.85 + .15 * a).toFixed(3) + ')';
    e.style.opacity = a.toFixed(3); e.style.visibility = 'visible';
  });
}
// 다음 편 예고 (감투): 전경 위 동마다 지붕 위에 "👑 ?"가 하나씩 톡 (누가 동대표가 될까?)
const TP0 = ROLL_END + .12;   // 어두운 막이 걷히기 시작하면
const teaseTags = TEASE_GAMTU ? Array.from({ length: ND }, () => {
  const e = document.createElement('div'); e.className = 'idtag crown'; e.textContent = '👑 ?';
  stage.insertBefore(e, el.hint); return e;
}) : [];
const roofTop = d => dongPos(d).add(new THREE.Vector3(0, PL + FLOORS[d] * FH + .8, 0));
function teaseTagsAt(t, st){
  if (!teaseTags.length) return;
  const yMin = 300 + el.tease.offsetHeight + 12 + el.teaseS.offsetHeight + 14;   // 예고 자막 아래로만
  teaseTags.forEach((e, d) => {
    const t0 = TP0 + d * .08, a = easeOut(seg(t, t0, t0 + .25)) * (1 - seg(t, TZ1 - .22, TZ1 - .02));
    if (a <= .001) { hideEl(e); return; }
    const P = toScreen(roofTop(d), st), w = e.offsetWidth, h = e.offsetHeight;
    const x = clamp(P.x - w / 2, 64, 894 - w), y = clamp(P.y - h - 8, yMin, 1420 - h);
    e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + (.6 + .4 * backOut(seg(t, t0, t0 + .25))).toFixed(3) + ')';
    e.style.opacity = a.toFixed(3); e.style.visibility = 'visible';
  });
}
// 옥상 바베큐장 표시 (km_mj12 요청): 첫 장면 단지 전경 동안만, 카메라 쪽 동 파라솔 옆에 🍖 한 개 (글자 없이 · 자막 칩과 안 겹치게 오른쪽)
const BBQ0 = 3.9, BBQ1 = 4.9;
const bbqTag = document.createElement('div'); bbqTag.className = 'idtag crown'; bbqTag.textContent = '🍖';
stage.insertBefore(bbqTag, el.hint);
const bbqTop = () => dongPos(frontD).add(new THREE.Vector3(1.29, PL + FLOORS[frontD] * FH + 2.0, .42));   // 파라솔 꼭대기 근처 (addRooftopBBQ 와 같은 자리)
function bbqTagAt(t, st){
  const P = toScreen(bbqTop(), st), w = bbqTag.offsetWidth, h = bbqTag.offsetHeight;
  const inView = P.x > 64 && P.x < 894 && P.y > 300 && P.y < 1420;   // 옥상이 화면 안에 있을 때만 (카메라가 아직 움직이는 동안엔 숨겨요)
  const a = (inView ? 1 : 0) * easeOut(seg(t, BBQ0, BBQ0 + .25)) * (1 - seg(t, BBQ1 - .25, BBQ1));
  if (a <= .001) { hideEl(bbqTag); return; }
  const x = clamp(P.x + 40, 64, 894 - w), y = clamp(P.y - h / 2, 300, 1420 - h);
  bbqTag.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + (.6 + .4 * backOut(seg(t, BBQ0, BBQ0 + .25))).toFixed(3) + ')';
  bbqTag.style.opacity = a.toFixed(3); bbqTag.style.visibility = 'visible';
}
// 꽃가루: 🥇 선착순 1호 방이 열릴 때 · 목표 시설이 생길 때 (터지는 자리 = 그때 화면에 보이는 시설 지붕)
const CONF = [];
// life: 날아가는 시간 배율 · before: 이 글자 뒤에 깔아요 (카드 글자를 가리지 않게)
function burst(b, seed, n, cols, { life = 1, before = null } = {}){
  const R = core ? core.rng(seed) : Math.random;
  for (let j = 0; j < n; j++) {
    const e = document.createElement('i'); e.className = 'cf';
    e.style.width = (16 + R() * 18).toFixed(1) + 'px'; e.style.height = (9 + R() * 9).toFixed(1) + 'px'; e.style.background = cols[j % cols.length];
    if (before) stage.insertBefore(e, before); else stage.appendChild(e);
    const ang = (-170 + R() * 160) * deg, sp = 1000 + R() * 1400;
    CONF.push({ b, e, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, spin: (R() - .5) * 1500, rot: R() * 360, delay: R() * .15 * life, life: (1.5 + R() * .6) * life, on: false });
  }
}
if (!OPEN && isNo1(Ls.r)) burst({ t: Ls.p0 + .12, x: 540, y: 660 }, 4242, 70, ['#ffc061', '#ff7a45', '#ffe3a6', '#ffd98f', '#f4ae6e', '#a9c4ff']);
// 'comment': 방이 뽁 나올 때는 꽃가루를 안 써요 (꽃가루는 그 편의 큰 사건 — 🥇 · 감투 — 에만)
const facBursts = facs.filter(f => f.pop >= 0).map((f, k) => {
  const b = { t: f.pop + .08, x: 540, y: 900, at: null, P: f.P.clone().add(new THREE.Vector3(0, 1.1, 0)) };
  burst(b, 3030 + k * 17, miles.length > 1 ? 40 : 56, ['#ffc061', '#ff7a45', '#ffe3a6', '#e07f63', '#a9c4ff', '#3f8f63']);
  return b;
});
if (GAMTU) {   // 감투 발표: 왕관이 입주자대표 창문에 쿵 내려앉을 때
  const b = { t: GPOP + .03, x: 540, y: 1000, at: null, P: gWin.clone().add(new THREE.Vector3(0, .45, .32)) };
  burst(b, 6060, 52, ['#ffc061', '#ffe3a6', '#ff7a45', '#ffd98f', '#e07f63', '#a9c4ff']);
  facBursts.push(b);
}
function confetti(t){
  facBursts.forEach(b => { if (!b.at) { const q = toScreen(b.P, camEp(b.t, wideState(b.t))); b.x = q.x; b.y = q.y; b.at = 1; } });
  CONF.forEach(c => {
    const a = t - c.b.t - c.delay;
    if (a < 0 || a > c.life) { if (c.on) { hideEl(c.e); c.on = false; } return; }
    const dr = (1 - Math.exp(-1.8 * a)) / 1.8;   // 공기 저항
    const x = c.b.x + c.vx * dr, y = c.b.y + c.vy * dr + 1100 * a * a;   // 중력
    c.e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + (c.rot + c.spin * a).toFixed(1) + 'deg) scaleY(' + Math.cos(a * 9 + c.rot).toFixed(2) + ')';
    c.e.style.opacity = (1 - seg(a, c.life - .45, c.life)).toFixed(3);
    c.e.style.visibility = 'visible'; c.on = true;
  });
}

// 📢 오늘의 사건 글자·효과: 자막 "지난 편 [베스트 댓글] 💬" + 베스트 댓글 카드 (2초) → 카드가 뽁 → 사건 이름 자막 + 단지 위로 사건 이모지 (2.6초)
function setEvent(){
  setCaption(el.evCap, '지난 편 [베스트 댓글] 💬', '', 104);
  setCaption(el.evCapS, '좋아요 1등 댓글이 [진짜로] 일어나요', '', 54);
  el.evCapS.style.top = (300 + el.evCap.offsetHeight + 12) + 'px';
  const [t1, t2 = ''] = EV.title.split(/\s*\/\s*/);
  setCaption(el.evCap2, t1, t2, 112, true);
  setCaption(el.evCap2S, (EV.by ? '@' + EV.by + ' 님 ' : '') + '댓글 그대로 ✨', '', 54);
  el.evCap2S.style.top = (300 + el.evCap2.offsetHeight + 12) + 'px';
  const av = OC_AVS[(core ? core.hash('av|' + EV.by) : 0) % OC_AVS.length];
  el.evAv.style.background = 'linear-gradient(135deg,' + av[0] + ',' + av[1] + ')';
  el.evId.textContent = EV.by ? '@' + EV.by : '익명 주민';
  const ls = (EV.text || EV.title.replace(/[\[\]]/g, '')).split(/\s*\/\s*/).filter(Boolean);
  el.evTx.innerHTML = ls.map((l, j) => '<div>' + esc((j ? '' : '“') + l + (j === ls.length - 1 ? '”' : '')) + '</div>').join('');
  el.evCard.style.transform = 'none';
  const inner = 830 - 80 - 10;
  fitW(el.evId, inner - 92 - 40 - 290, 46, 24);   // '🏆 베스트 댓글' 칩 자리는 비워요
  const lines = [...el.evTx.children];
  lines.forEach(n => fitW(n, inner, 70, 34));
  if (lines.length) { const fs = Math.min(...lines.map(n => parseFloat(n.style.fontSize))); lines.forEach(n => { n.style.fontSize = fs + 'px'; }); }
  evW = el.evCard.offsetWidth; evH = el.evCard.offsetHeight;
  const top = 300 + el.evCap.offsetHeight + 12 + el.evCapS.offsetHeight + 40;
  evY = Math.max(top + evH / 2, Math.min(980, (top + 1400) / 2));   // 자막 아래 ~ 아래 25% 위 가운데
}
// 효과: 'burst' 다섯 군데서 쏘아 올려 터져요 · 'rain' 하늘에서 쏟아져요 · 'giant' 거대하게 쿵 + 둘레로 톡톡
const evFx = [];
if (EVENT) {
  const R = core ? core.rng(7070) : Math.random;
  const mk = (size, txt = EV.emoji) => { const e = document.createElement('div'); e.className = 'evfx'; e.textContent = txt; e.style.fontSize = size.toFixed(0) + 'px'; stage.insertBefore(e, el.evCap); return e; };
  const FW = ['#ffc061', '#ff7a45', '#ffe3a6', '#a9c4ff', '#e07f63', '#ffd98f'];   // 불꽃 색 (이모지 그림은 네모 배경이 있어서 불꽃 조각은 빛나는 점으로)
  const dot = (size, col) => { const e = mk(0, ''); e.classList.add('dot'); e.style.width = e.style.height = size.toFixed(0) + 'px'; e.style.background = col; e.style.boxShadow = '0 0 ' + (size * .9).toFixed(0) + 'px ' + (size * .35).toFixed(0) + 'px ' + col; return e; };
  const sparks = (bx, by, t0, n, sp0, sp1, size, col) => { for (let j = 0; j < n; j++) { const ang = j / n * 2 * Math.PI + R() * .4, sp = sp0 + R() * (sp1 - sp0);
    evFx.push({ k: 'spark', e: col ? dot(size * (.7 + R() * .5), col) : mk(size * (.8 + R() * .5)), bx, by, t0: t0 + R() * .06, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp }); } };
  if (EV.fx === 'rain') for (let j = 0; j < 36; j++) evFx.push({ k: 'rain', e: mk(64 + R() * 76), x: -30 + R() * 940, t0: FX0 + R() * 1.6, v: 700 + R() * 520, sw: 16 + R() * 36, ph: R() * 6, rot: (R() - .5) * 50 });
  else if (EV.fx === 'giant') { evFx.push({ k: 'giant', e: mk(520) }); sparks(COL_X, 1000, FX0 + .32, 12, 520, 760, 70); }
  else for (let k = 0; k < 5; k++) {
    const bx = 130 + k * 170 + (R() - .5) * 50, by = 700 + R() * 280, t0 = FX0 + .05 + k * .3;
    const col = FW[k % FW.length];
    evFx.push({ k: 'rocket', e: dot(20, col), bx, by, t0 });
    sparks(bx, by, t0 + .42, 22, 240, 430, 22, col);   // 펑: 빛나는 점 22개 (🎆 같은 이모지는 네모 배경이 보여서 안 써요)
  }
  if (EV.fx !== 'rain') burst({ t: FX0 + .02, x: COL_X, y: 980 }, 8080, 48, ['#ffc061', '#ff7a45', '#ffe3a6', '#ffd98f', '#e07f63', '#a9c4ff'], { before: el.evCap });
}
function evFxAt(t){
  const gOut = 1 - seg(t, EV1 - .3, EV1);
  evFx.forEach(p => {
    let x = 0, y = 0, sc = 1, rot = 0, a = 0;
    if (p.k === 'rain') { const d = t - p.t0; if (d >= 0) { x = p.x + Math.sin(p.ph + d * 3) * p.sw; y = -160 + p.v * d; rot = p.rot + Math.sin(p.ph + d * 2) * 15; a = y < 1480 ? 1 : 0; } }
    else if (p.k === 'rocket') { const d = seg(t, p.t0, p.t0 + .42); if (t >= p.t0 && t < p.t0 + .45) { x = p.bx; y = lerp(1420, p.by, easeOut(d)); a = 1; sc = .8; } }
    else if (p.k === 'spark') { const d = t - p.t0; if (d >= 0 && d < 1.4) { const dr = (1 - Math.exp(-2.2 * d)) / 2.2; x = p.bx + p.vx * dr; y = p.by + p.vy * dr + 260 * d * d; sc = .4 + .6 * easeOut(seg(d, 0, .25)); a = 1 - seg(d, .9, 1.4); } }
    else if (p.k === 'giant') { if (t >= FX0) { const d = t - FX0; x = COL_X; y = 1000 + Math.sin(d * 4) * 10; sc = backOut(seg(t, FX0, FX0 + .5)) * (1 + .03 * Math.sin(d * 6)); a = 1; } }
    a *= gOut;
    if (a <= .001 || t > EV1) { hideEl(p.e); return; }
    const w = p.e.offsetWidth, h = p.e.offsetHeight;
    p.e.style.transform = 'translate(' + (x - w / 2).toFixed(1) + 'px,' + (y - h / 2).toFixed(1) + 'px) rotate(' + rot.toFixed(1) + 'deg) scale(' + Math.max(.01, sc).toFixed(3) + ')';
    p.e.style.opacity = a.toFixed(3); p.e.style.visibility = 'visible';
  });
}
function evText(t){
  if (!EVENT) return 0;
  const a1 = fadeWin(t, EV0 + .1, FX0 + .1, .25, .2);
  show(el.evCap, a1, 24);
  show(el.evCapS, fadeWin(t, EV0 + .25, FX0 + .1, .25, .2), 16);
  const ca = t < FX0 ? easeOut(seg(t, EV0 + .2, EV0 + .5)) : 1 - smr(seg(t, FX0, FX0 + .22));   // 카드: 쏙 → 사건이 일어나는 순간 뽁
  if (ca <= .001) hideEl(el.evCard);
  else {
    const sc = t < FX0 ? lerp(.9, 1, backOut(seg(t, EV0 + .2, EV0 + .5))) : lerp(1, 1.12, easeOut(seg(t, FX0, FX0 + .22)));
    el.evCard.style.transform = 'translate(' + (COL_X - evW / 2).toFixed(1) + 'px,' + (evY - evH / 2).toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
    el.evCard.style.opacity = ca.toFixed(3); el.evCard.style.visibility = 'visible';
  }
  const a2 = fadeWin(t, FX0 + .05, EV1, .25, .25);
  show(el.evCap2, a2, 24);
  show(el.evCap2S, fadeWin(t, FX0 + .25, EV1, .25, .25), 16);
  evFxAt(t);
  return Math.max(a1, a2);
}


// 이번 편 글자: 위쪽 글자는 한 번에 하나씩 (겹치지 않게)
//   첫 자막 → 작은 자막 + 칩 → (재미 포인트) → 빈 창문 자막 → 단지 장면 자막 두 개 + 게이지 → ❤️ → 명단 머리글 → ✈️ → 다시 첫 자막
const CAP_OUT = OPC ? OC.lamp + .25 : HOOK_OUT + .12;   // 'comment': 첫 자막은 방 안 자막이 나오기 전에 걷혀요
const capA = t => Math.max(fadeWin(t, -1, CAP_OUT, .2, OPC ? .16 : .2), seg(t, DUR - .3, DUR - .04));   // 마지막 프레임에 첫 자막이 다 보여요 (루프)
// 'comment' 빛: 창문을 지나 밖으로 나갈 때(OC.cut) · 끝에서 주인공 창문으로 들어갈 때(END_FL) — 장면이 바뀌는 순간을 덮어요
const flashAt = t => !OPC ? 0 : t < (OC.cut + END_FL) / 2
  ? (t < OC.cut ? Math.pow(seg(t, OC.cut - .22, OC.cut), 1.5) : 1 - smr(seg(t, OC.cut, OC.cut + .25)))
  : (t < END_FL ? Math.pow(seg(t, END_FL - .22, END_FL), 1.5) : 1 - smr(seg(t, END_FL, DUR - .05)));
// 게임 맛보기 앞뒤: 짙은 남색으로 잠깐 (단지 ↔ 방 장면이 바뀌는 순간을 덮어요)
const dipAt = t => PROMO ? smr(clamp01(1 - Math.min(Math.abs(t - PROMO0), Math.abs(t - PROMO1)) / .16)) : 0;
// 댓글 카드: 0초부터 방이 나올 자리 가운데 → 0.3초 살짝 움츠렸다가 0.45초 뽁 → 작아지며 방 위 이름표 자리로 (이름표와 겹쳐 바뀌어요)
//   끝(END_FL~)에서 다시 나타나요 → 마지막 프레임 = 첫 프레임
function ocCardAt(t){
  let a = 0, y = cardCY, s = 1;
  if (t >= END_FL) { const k = seg(t, END_FL, DUR - .04); a = k; s = lerp(.92, 1, easeOut(k)); }
  else if (t < OC.pop + .36) {
    const mv = smr(seg(t, OC.pop + .08, OC.pop + .32));
    s = t < OC.pop ? 1 - .04 * smr(seg(t, OC.pop - .15, OC.pop))
      : t < OC.pop + .08 ? lerp(.96, 1.08, easeOut(seg(t, OC.pop, OC.pop + .08)))
      : lerp(1.08, Math.min(1, otW / Math.max(1, ocW)), mv);
    y = lerp(cardCY, otagY + otH / 2, mv);
    a = 1 - smr(seg(t, OC.pop + .13, OC.pop + .3));
  }
  if (a <= .001) hideEl(el.ocard);
  else {
    el.ocard.style.transform = 'translate(' + (COL_X - ocW / 2).toFixed(1) + 'px,' + (y - ocH / 2).toFixed(1) + 'px) scale(' + s.toFixed(3) + ')';
    el.ocard.style.opacity = a.toFixed(3); el.ocard.style.visibility = 'visible';
  }
  const ta = t >= END_FL ? 0 : smr(seg(t, OC.pop + .16, OC.pop + .3)) * (1 - smr(seg(t, OC.dive - .02, OC.dive + .12)));
  if (ta <= .001) hideEl(el.otag);
  else {
    const sc = lerp(.88, 1, easeOut(seg(t, OC.pop + .16, OC.pop + .36)));
    el.otag.style.transform = 'translate(' + (COL_X - otW / 2).toFixed(1) + 'px,' + otagY.toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
    el.otag.style.opacity = ta.toFixed(3); el.otag.style.visibility = 'visible';
  }
}
// 게임 맛보기 1.6초: ✅ 내 방 인증 → 🎨 내 방 꾸미기 (벽지·소품) → 💬 동네 수다 (가짜 표시 문구 말풍선만 · 진짜 아이디는 안 써요)
const ONLINE = /^\d+$/.test(String(RC.promoOnline == null ? '' : RC.promoOnline).trim()) ? '지금 ' + Number(RC.promoOnline).toLocaleString('ko-KR') + '명' : '지금 접속 중';
const PR = PROMO ? { c2: PROMO0 + 1.2, c3: PROMO0 + 2.4 } : null;   // 🧹 3: ✅ → 🎨 → 💬 세 단계가 각각 1.2초 (맛보기 3.6초)
let pillK = -1, stW = 0, stH = 0;
function promoText(t){
  if (!PROMO) return 0;
  const pA = fadeWin(t, PROMO0 + .04, PROMO1, .18, .12);
  show(el.pCap, pA, 24);
  const cut = t < PR.c2 ? 0 : t < PR.c3 ? 1 : 2, c0 = [PROMO0 + .1, PR.c2, PR.c3][cut];
  if (pillK !== cut) { pillK = cut; el.pPillTxt.textContent = ['✅ 내 방 인증', '🎨 내 방 꾸미기', '💬 동네 수다 · 🟢 ' + ONLINE][cut]; }
  const ppA = fadeWin(t, PROMO0 + .1, PROMO1, .12, .12);
  if (ppA <= .001) hideEl(el.pPill);
  else {
    el.pPill.style.opacity = ppA.toFixed(3); el.pPill.style.visibility = 'visible';
    el.pPill.style.transform = 'scale(' + (.86 + .14 * backOut(seg(t, c0, c0 + .2))).toFixed(3) + ')';
  }
  // ✅ 도장: 방 한가운데에 쾅
  const st = seg(t, PROMO0 + .1, PROMO0 + .3), sa = Math.min(1, st * 3) * (1 - smr(seg(t, PROMO0 + .42, PROMO0 + .56)));
  if (sa <= .001) hideEl(el.pStamp);
  else {
    if (!stW) { stW = el.pStamp.offsetWidth; stH = el.pStamp.offsetHeight; }
    const cy = (promoRect.y0 + promoRect.y1) / 2;
    el.pStamp.style.transform = 'translate(' + (540 - stW / 2).toFixed(1) + 'px,' + (cy - stH / 2).toFixed(1) + 'px) scale(' + (.3 + .7 * popOut(st)).toFixed(3) + ') rotate(' + (-14 + 14 * easeOut(st)).toFixed(1) + 'deg)';
    el.pStamp.style.opacity = sa.toFixed(3); el.pStamp.style.visibility = 'visible';
  }
  // 💬 말풍선이 하나씩 쏙
  const chatOn = t >= PR.c3 - .02 && t < PROMO1;
  el.pChat.style.visibility = chatOn ? 'visible' : 'hidden';
  [el.bub1, el.bub2].forEach((b, j) => {
    const k = chatOn ? easeOut(seg(t, PR.c3 + .04 + j * .16, PR.c3 + .26 + j * .16)) : 0;
    b.style.opacity = k.toFixed(3);
    b.style.transform = 'translateX(' + ((1 - k) * -50).toFixed(1) + 'px)';
  });
  return pA;
}
function epText(t){
  const a1 = capA(t);
  show(el.cap1, a1, 30);
  let n1 = 0, cA = 0, inA = 0, sA = 0;
  if (OPC) {   // 첫 4초 'comment'
    ocCardAt(t);
    inA = fadeWin(t, CAP_OUT + .05, OC.end - .2, .2, .2);   // 첫 자막이 걷힌 뒤 방 안 자막 (1.5초 이상 읽히게) · 🔗 칩·작은 줄은 안 나와요
    show(el.inCap, inA, 24);
    sA = fadeWin(t, OC.stat, OC.end - .02, .2, .2);
    show(el.stat, sA, 16);
  } else {
    const nEnd = FUN_ON ? FUN0 + .01 : T_CTA - .02;
    n1 = ROLL_ON ? fadeWin(t, HOOK_OUT + .1, nEnd, .2, .2) : 0;   // "마지막에 내 이름 나와요 👀" (명단이 있을 때만)
    show(el.note1, n1, 16);
    sA = fadeWin(t, HOOK_OUT + .18, nEnd, .2, .2);
    show(el.stat, sA, 16);
    cA = fadeWin(t, T_CTA, T3 + .1, .2, .25);
    show(el.end, cA, 24);
  }
  if (sA > 0) setStat(FEW ? Math.round(N * easeOut(seg(t, OPC ? OC.stat : HOOK_OUT + .18, SPK1))) : Math.max(1, todayAt(t)));   // FEW: 0 → 총 세대수로 올라가요
  const gA = GROW ? fadeWin(t, GROW0 + .05, GROW1 + .02, .22, .2) : 0;
  if (GROW) show(el.grow, gA, 24);
  const oA = miles.length ? fadeWin(t, OPEN0 + .02, PANO1 + .05, .22, .2) : 0;
  if (miles.length) show(el.opened, oA, 24);
  const hA = fadeWin(t, Ls.p1 - .15, Ls.q0 + .05, .25, .2);
  show(el.note2, hA, 16);
  if (FUN_ON) show(el.fun, fadeWin(t, FUN0, T_CTA + .15, .2, .25), 24);
  if (nextGoal && miles.length) {   // 다음 목표 게이지: 시설이 생기는 편에만 (🧹 4 · 동 증가 자막과 같이 뜨지 않게) · 나오면서 이번 편 전 세대수 → 지금 세대수로
    const [g0, g1] = [OPEN0 + .5, PANO1 + .05];
    const nA = fadeWin(t, g0, g1, .25, .2);
    show(el.next, nA, 30);
    if (nA > 0) {
      const k = easeOut(seg(t, g0 + .15, g0 + .85)), n = Math.round(lerp(Math.max(0, Nprev), N, k));
      el.nextFill.style.width = (100 * clamp01(n / nextGoal.at)).toFixed(1) + '%';
      setNextNum(n);
    }
  }
  const pA = promoText(t);
  const evA = evText(t);   // 📢 오늘의 사건
  // 감투 발표: 첫 감투 발표 👑 + 입주자대표 카드 → 동대표 표 (어두운 막 위로)
  let kA = 0, kB = 0, kV = 0;
  if (GAMTU) {
    kA = fadeWin(t, GAMTU0 + .05, GB0 + .02, .22, .18);
    show(el.gCap, kA, 24);
    show(el.gCapS, fadeWin(t, GAMTU0 + .2, GB0 + .02, .22, .18), 16);
    show(el.gCard, fadeWin(t, GPOP + .02, GB0 + .02, .25, .18), 50);
    kB = fadeWin(t, GB0 + .02, GAMTU1, .22, .2);
    show(el.gCap2, kB, 24);
    const bA = fadeWin(t, GB0 + .08, GAMTU1, .2, .22);
    if (bA <= .001) hideEl(el.gBoard);
    else {
      el.gBoard.style.visibility = 'visible'; el.gBoard.style.opacity = bA.toFixed(3);
      [...el.gRows.children].forEach((n, j) => {   // 한 줄씩 쏙
        const k = easeOut(seg(t, GB0 + .18 + j * .07, GB0 + .4 + j * .07));
        n.style.opacity = k.toFixed(3); n.style.transform = 'translateX(' + ((1 - k) * -40).toFixed(1) + 'px)';
      });
    }
    kV = .92 * smr(seg(t, GB0 - .12, GB0 + .18)) * (1 - smr(seg(t, GAMTU1 - .2, GAMTU1 + .2)));
  }
  // 명단 (어두운 막 위로) → 끝에 막이 걷히며 (다음 편 예고) → 첫 장면 방으로
  el.veil.style.opacity = Math.max(kV, ROLL_ON ? smr(seg(t, ROLL0 - .2, ROLL0 + .25)) * (1 - smr(seg(t, ROLL_END - .1, ROLL_END + .45))) : 0).toFixed(3);
  const rhA = ROLL_ON ? fadeWin(t, ROLL0 + .04, ROLL_END - .5, .25, .2) : 0;
  show(el.rollHead, rhA, 24);
  const rA = ROLL_ON ? fadeWin(t, ROLL0 + .04, ROLL_END - .12, .25, .3) : 0;   // 명단은 마지막 자막(프로필 링크)이 나오기 전에 다 걷혀요 (겹치지 않게)
  if (rA <= .001) hideEl(el.roll);
  else { el.roll.style.visibility = 'visible'; el.roll.style.opacity = rA.toFixed(3); el.rollIn.style.transform = 'translateY(' + rollY(t).toFixed(1) + 'px)'; }
  // 다음 편 예고 (명단이 걷히는 순간부터 · 전경 위 동마다 "👑 ?")
  const zA = TEASE ? fadeWin(t, TZ0, TZ1, .22, .18) : 0;
  if (TEASE) { show(el.tease, zA, 24); show(el.teaseS, fadeWin(t, ROLL_END - .02, TZ1, .22, .18), 16); }   // 작은 줄은 명단이 다 걷힌 뒤 (명단 윗줄과 안 겹치게)
  // 마지막 인사: 명단·예고가 다 걷힌 뒤(OUT0) 큰 줄 → 작은 줄 · 멈춘 전경에서 2초 읽힌 뒤 창문으로 (camEp)
  const s3 = fadeWin(t, OUT0 + .05, DUR - .5, .2, .2);
  show(el.note3, s3, 16);
  show(el.note3b, fadeWin(t, OUT0 + .5, DUR - .5, .22, .2), 16);   // 작게 "내 방은 프로필 링크에서 🔗" (이 줄은 여기 한 곳만)
  el.flash.style.opacity = flashAt(t).toFixed(3);
  el.fade.style.opacity = dipAt(t).toFixed(3);
  // 자막 뒤 위쪽을 살짝 어둡게 (밝은 벽 위에서도 자막이 또렷하게) — 마지막 프레임 = 첫 프레임
  el.scrim.style.opacity = Math.max(.5 * a1, .45 * n1, .7 * cA, .65 * gA, .65 * oA, .45 * hA, .55 * s3, .6 * inA, OPC ? .45 * sA : 0, .55 * pA,
    .6 * zA, .65 * kA, .5 * kB, .65 * evA, FUN_ON ? .6 * fadeWin(t, FUN0 - .05, T_CTA + .15, .25, .25) : 0).toFixed(3);
  confetti(t);
}

// 오픈 편 글자: 자막 · 칩 · 예시 댓글(아래에서 올라와 창문으로 날아가 붙어요) · 1호 자리 이름표 · 첫 목표
function openText(t, st){
  show(el.cap1, fadeWin(t, .15, 1.45, .22, .14), 30);
  show(el.cap2, fadeWin(t, 1.45, 3, .18, .3), 30);
  show(el.stat, fadeWin(t, O.stat[0], O.stat[1], .25, .3), 16);
  show(el.rule1, fadeWin(t, O.rule1[0], O.rule1[1], .25, .22), 24);
  show(el.rule2, fadeWin(t, O.rule2[0], O.rule2[1], .2, .25), 24);
  show(el.first, fadeWin(t, O.first[0], O.first[1], .3, .3), 24);
  show(el.goal, nextGoal ? fadeWin(t, O.goal[0], O.goal[1], .3, .3) : 0, 16);
  show(el.end, fadeWin(t, O.end + .1, 99, .25, .3), 24);
  // 창문 가까이 갔을 때만 위쪽을 살짝 어둡게 (밝은 벽 위 자막도 또렷하게)
  el.scrim.style.opacity = Math.max(fadeWin(t, 6, exSlot.p0 + .2, .9, .4), smr(seg(t, O.end + .1, O.end + .8))).toFixed(3);
  // 예시 댓글
  const cIn = easeOut(seg(t, O.cmtIn, O.cmtIn + .35)), fly = smr(seg(t, O.cmtFly, exSlot.won));
  if (cIn <= 0 || t >= exSlot.won) hideEl(el.cmt);
  else {
    const cw = el.cmt.offsetWidth, ch = el.cmt.offsetHeight, P = toScreen(exP, st);
    const x = lerp(W / 2, P.x, fly), y = lerp(1215 + (1 - cIn) * 40, P.y, fly) - Math.sin(Math.PI * fly) * 110;   // 살짝 위로 휘어서 날아가요
    const sEnd = Math.max(.1, .74 * Math.abs(Math.cos(st.az)) / pxK(st) / cw);   // 창문 크기까지 작아져요
    const sc = lerp(.92 + .08 * cIn, sEnd, fly);
    el.cmt.style.transform = 'translate(' + (x - cw / 2).toFixed(1) + 'px,' + (y - ch / 2).toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
    el.cmt.style.opacity = (cIn * (1 - smr(seg(fly, .7, 1)))).toFixed(3);
    el.cmt.style.visibility = 'visible';
  }
  // 1호 자리 이름표 (반짝임이 끝난 뒤, 그리고 마지막 장면)
  const late2 = t >= O.end, n0 = late2 ? O.end + .7 : O.no1[0];
  const nA = late2 ? fadeWin(t, n0, 99, .3, .3) : fadeWin(t, O.no1[0], O.no1[1], .2, .3);
  if (nA <= .001) hideEl(el.no1);
  else {
    const P = toScreen(no1P, st), k = pxK(st), w = el.no1.offsetWidth, h = el.no1.offsetHeight;
    const x = clamp(P.x - w / 2, 64, 894 - w), y = clamp(P.y - .28 * cE / k - 18 - h, 290, 1420 - h);
    const pop = .82 + .18 * easeOut(seg(t, n0, n0 + .18));
    el.no1.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + pop.toFixed(3) + ')';
    el.no1.style.opacity = nA.toFixed(3); el.no1.style.visibility = 'visible';
  }
}

/* ================= 한 장면 그리기 ================= */
let curT = 0, winsShown = 0;
// 🎥 화면 전환 느낌: 카메라가 빨리 움직이는 순간만 살짝 흐리게 (모션 블러) · 방이 열리거나 사건이 터지는 순간 화면이 '쿵' 하고 살짝 튀어요
//   (글자는 캔버스 밖이라 또렷해요 · 프레임은 화면째 찍으니 mp4에도 들어가요) · ?fx=0 → 끄기
const CAMFX = !OPEN && qs.get('fx') !== '0';
const BUMPS = CAMFX ? [...epSlots.map(s => s.p0), ...(DIVE ? [DV.pop] : []), ...(EVENT ? [FX0] : []), ...(GAMTU ? [GPOP] : [])] : [];
const WHIPS = CAMFX ? epSlots.map(s => [s.mv0, s.arrive]) : [];   // 블러는 방 → 방 '휙' 동안만 (천천히 줌할 때 흐리면 초점이 나간 것처럼 보여요)
let fxKey = '';
function camFx(t, st){
  if (!CAMFX) return;
  const t0 = Math.max(0, t - 1 / 30), w0 = wideState(t0), p = camEp(t0, w0), k = pxK(st), B = basis(st.az);
  const D = st.T.clone().sub(p.T), mv = Math.hypot(D.dot(B.r), D.dot(B.u)) / k + Math.abs(Math.log(st.H / p.H)) * 300 + Math.abs(st.az - p.az) * 700;   // 한 프레임에 화면이 움직인 px (줌은 덜 쳐요)
  const roomOn = slots.some(s => t >= s.p0 - .05 && t < s.q1) || (HK && t >= HK.p0 - .05 && t < HK.q1) || (HKo && t >= HKo.p0 - .05);   // 방이 나와 있으면 흐리지 않아요
  const blur = roomOn || !WHIPS.some(([a, b]) => t > a && t < b) ? 0 : clamp((mv - 22) * .1, 0, 4);
  let bump = 0;
  BUMPS.forEach(b => { const a = t - b; if (a >= 0 && a < .4) bump = Math.max(bump, Math.sin(Math.PI * Math.min(1, a / .12)) * (a < .12 ? 1 : Math.exp(-(a - .12) * 14)) ); });
  const sc = 1 + .035 * bump;
  const key = blur.toFixed(2) + '|' + sc.toFixed(4);
  if (key === fxKey) return;
  fxKey = key;
  canvas.style.filter = blur > .2 ? 'blur(' + blur.toFixed(2) + 'px)' : '';
  canvas.style.transform = sc > 1.0005 ? 'scale(' + sc.toFixed(4) + ')' : '';
}
function renderAt(tIn){
  const t = clamp(+tIn || 0, 0, DUR);
  curT = t;
  // 동·층 (단지 장면에선 지난 편 모습에서 쑥쑥 올라가요)
  let winTotal = 0;   // 지금 보이는 창문 수
  dongs.forEach((D, d) => {
    const s = riseState(d, t);
    D.g.visible = s.vis;
    if (D.grows) { D.base.scale.y = Math.max(.001, s.b); D.top.visible = s.b > .999; }
    else D.base.scale.y = 1;
    setFloors(D, s.f, G);
    if (s.vis) winTotal += clamp(Math.floor(s.f + .15), 0, FMAX) * PER;
  });
  decorList.forEach(o => { const D = dongs[o.d]; o.g.visible = D.g.visible && Math.floor(D.fl + .15) > o.f; });   // 아직 안 올라온 층의 창문 꾸미기는 숨겨요
  winsShown = winTotal;
  placeGround(ground, LAY);
  if (deco.builtFor !== ND) deco.build(ND);
  // 다음 목표 자리 (오픈 편 첫 목표) · 빈 창문 테두리 (오픈 편은 1호 자리, 이번 편은 3~5초 다음 입주 자리)
  const pm = OPEN ? smr(seg(t, O.goal[0] + .1, O.goal[0] + .7)) * (1 - seg(t, O.end - .2, O.end + .2)) : 0;
  plotMark.visible = pm > .01 && !!nextGoal; plotMark.scale.set(1, Math.max(.01, pm) * (1 + .25 * Math.sin(t * 6) * pm), 1);
  const eT = OPEN ? O.mark : T_CTA + .15, ph = t - eT;
  const ek = OPC ? 0 : smr(seg(t, eT, eT + .3)) * (OPEN ? 1 : 1 - smr(seg(t, T3, T3 + .3)));   // 'comment'는 빈 창문 장면이 없어요
  emptyMark.visible = ek > .01;
  emptyMark.scale.setScalar(Math.max(.01, ek) * (1 + .06 * Math.sin(ph * 7)));
  emptyMat.color.copy(GOLD).multiplyScalar(.75 + .25 * Math.sin(ph * 7));
  // 재미 포인트 금테 (하나씩 톡 튀어나왔다가 빈 창문 장면으로 갈 때 사라져요)
  funMarks.forEach((g, j) => {
    const k = popOut(seg(t, FUN_POP[j], FUN_POP[j] + .3)) * (1 - smr(seg(t, T_CTA + .1, T_CTA + .45)));
    g.visible = k > .01; if (g.visible) g.scale.setScalar(Math.max(.01, k) * (1 + .05 * Math.sin((t - FUN_POP[j]) * 8)));
  });
  if (funMarks.length) funMat.color.copy(GOLD).multiplyScalar(.85 + .15 * Math.sin(t * 7));
  // 목표 시설 (이번 편에 넘은 시설은 단지 장면에서 땅에서 뿅)
  facs.forEach(F => {
    if (F.pop < 0 || t < RESET_T) { F.group.visible = true; F.group.scale.set(1, 1, 1); return; }
    const k = seg(t, F.pop, F.pop + .45);
    F.group.visible = k > 0;
    if (k > 0) { const sxz = .6 + .4 * easeOut(k); F.group.scale.set(sxz, Math.max(.01, popOut(k)), sxz); }
  });
  // 감투 발표: 왕관이 위에서 쿵 → 살짝 튀었다가 천천히 흔들려요 · 입주자대표 창문 금테
  if (GAMTU) {
    const on = t >= GPOP - .32 && t < GAMTU1;
    gCrown.visible = on;
    if (on) {
      const f = seg(t, GPOP - .32, GPOP), a = t - GPOP;
      const y = f < 1 ? 1.9 * (1 - f * f) : .1 * Math.abs(Math.sin(a * 13)) * Math.exp(-a * 7);
      gCrown.position.copy(gWin).add(new THREE.Vector3(0, .3 + y, .32));
      const sq = a > 0 ? 1 - .18 * Math.exp(-a * 11) * Math.cos(a * 26) : 1;   // 내려앉을 때 살짝 납작
      gCrownIn.scale.set(.6 / Math.sqrt(sq), .6 * sq, .6 / Math.sqrt(sq));
      gCrown.rotation.set(0, .3 * Math.sin(t * 2.2) - .2, f < 1 ? .3 * (1 - f) : 0);
    }
    const mk = t >= GPOP ? popOut(seg(t, GPOP, GPOP + .3)) * (1 - smr(seg(t, GB0, GB0 + .25))) : 0;
    gMark.visible = mk > .01;
    if (gMark.visible) gMark.scale.setScalar(Math.max(.01, mk) * (1 + .05 * Math.sin((t - GPOP) * 8)));
    gMat.color.copy(GOLD).multiplyScalar(.85 + .15 * Math.sin(t * 7));
  }

  // 카메라
  const wide = wideState(t), st = OPEN ? camOpen(t, wide) : camEp(t, wide);
  applyCam(st);
  camFx(t, st);
  if (!OPEN) hideOccluders(st, wide, t);
  placeClouds(clouds, LAY, cloudT(t), Math.PI / 2 - st.az);   // 카메라 쪽 방향 (땅 위에서 잰 각도)

  // 방 튀어나오기 (그 창문에서 나와서 화면 가운데로). 이번 편 0~1.45초는 마지막 방이 이미 나와 있다가 창문으로 들어가고, 끝에서 다시 나와요
  let active = -1, act = null;
  slots.forEach((s, k) => { if (t >= s.p0 && t < s.q1) { active = k; act = s; } });
  if (HK && t >= HK.p0 && t < HK.q1) { active = HK.k; act = HK; }
  if (HKo && t >= HKo.p0) { active = HKo.k; act = HKo; }
  roomRect = null;
  rooms.forEach((rm, k) => { rm.group.visible = k === active; });
  if (active >= 0) {
    const rm = rooms[active], hook = act === HK || act === HKo;
    if (!tagH[active]) measureTags();
    const a = hook ? placeRoom(rm, act, st, t, HOOK_BOT + 34, hookTop)
      : placeRoom(rm, act, st, t, HPX - 530 - (tagH[active] || 320), act === Ls ? lastTop : 300);
    rm.group.visible = true;
    roomLight.position.copy(rm.group.localToWorld(rm.lamp.clone()));
    roomLight.intensity = 2.2 * clamp01(a); roomLight.distance = 7 * rm.group.scale.x;
    const B = basis(st.az), hw = st.H * W / HPX;
    dimPlane.position.copy(st.T).addScaledVector(B.d, 30); dimPlane.quaternion.copy(cam.quaternion);
    dimPlane.scale.set(hw * 2.4, st.H * 2.4, 1); dimMat.opacity = (hook ? .3 : .45) * clamp01(a); dimPlane.visible = true;
  } else { roomLight.intensity = 0; dimPlane.visible = false; }
  if (OPEN) updateOpenWindows(t); else updateWindows(t);
  // 불 켜진 창이 많을수록 번짐을 약하게 (빽빽한 창의 빛이 겹치면 하얗게 뭉개져요), 창문에 가까이 갈수록도 약하게
  const litN = OPEN ? (exLit(t) > .5 ? 1 : 0) : Math.min(N, winTotal);
  bloom.strength = bloomFor(litN, winTotal, Math.pow(clamp(st.H / wide.H, .12, 1), .7));

  // 실내 무대 ('comment' 첫 장면·끝 · 게임 맛보기): 같은 그림판에 방 장면을 그려요 (아니면 단지로 되돌려요)
  const mode = !rs ? '' : OPC && (t < OC.cut || t >= END_FL) ? 'hero' : PROMO && t >= PROMO0 && t < PROMO1 ? 'promo' : '';
  if (mode) roomAt(t, mode); else if (rs) rs.use(false, bloom);

  // 글자
  if (OPEN) openText(t, st); else { epText(t); funTagsAt(t, st); teaseTagsAt(t, st); bbqTagAt(t, st); }
  let tagA = 0, tagK = -1;
  slots.forEach((s, k) => { const a = easeOut(seg(t, s.tagIn, s.tagIn + .25)) * (1 - seg(t, s.q0 - .05, s.q0 + .2)); if (a > tagA) { tagA = a; tagK = k; } });
  if (tagK >= 0) showTag(tagK);
  show(el.tag, tagA, 50);   // 이름표는 방이 다 나오기 0.3초 전에 먼저 올라와요 (카드 아래 1390px + 50 → 올라오는 중에도 아래 25%에 안 걸려요)

  renderer.info.reset();
  composer.render();
  return t;
}

/* ================= 화면 크기 · 후처리 ================= */
const { composer, bloom } = createComposer(renderer, scene, cam, W, HPX);

/* ================= 실내 무대 ('comment' 첫 4초 · 게임 맛보기 — 게임 방 보기와 같은 방) ================= */
const rs = OPC || PROMO ? createRoomStage({ renderer, composer, core, sky: scene.background, ext: { scene, cam }, W, H: HPX, date: lastDate }) : null;
const hero = OPC ? rs.addSet(Ls.r, { unit: unitName(Ls.r.i), dayNo }) : null;   // 3/3 주인공 방
// 게임 맛보기 방: 진짜 주민이 아닌 보기용 방 (아이디·이름표는 안 나와요)
const PROMO_JOB = '학생', PROMO_HOB = '그림 그리기';
const promoR = PROMO ? Object.assign({ id: CFG.name, key: 'lanseon-promo', i: 0, tags: 0, date: '', job: PROMO_JOB, hobby: PROMO_HOB },
  core ? core.matchEmojis(PROMO_JOB, PROMO_HOB) : { jobList: [], hobList: [], jobL: PROMO_JOB, hobL: PROMO_HOB }) : null;
const promo = PROMO ? rs.addSet(promoR, { unit: CFG.name, dayNo }) : null;
const promoDeco = PROMO ? rs.makeDecorate(promo, core ? core.hash('promo|paper') : 7) : null;
const bufH = () => HPX * renderer.getPixelRatio();   // 먼지 알갱이 크기 (그림판 실제 높이)
// 'comment' 카메라: 방 밖(카드 자리에 꽉 차게, 천천히 돌아요) → 방 안 눈높이 (게임 '👀 방 안으로'와 같은 자리) → 창문 앞 (밖을 봐요)
const heroAz = t => (45 + 5 * t) * deg;
const HERO_LAMP = .6;   // 스탠드 밝기 (게임 1 · 릴스는 벽이 하얗게 타지 않게 조금 낮춰요)
const heroPose = t => rs.fitPose(hero, heroAz(t), 31 * deg, 30, heroRect);
// 방 안에서 고개를 창문 쪽으로 천천히 (커튼이 걷히는 게 잘 보이고, 창문으로 나가는 길이 곧게)
let winTurn = null;
function lookAt(t){
  if (!winTurn) {
    const L = hero.look, d = hero.parts.winPos.clone().sub(L.pos);
    let dy = Math.atan2(d.x, d.z) - L.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    winTurn = { yaw: dy, pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) - L.pitch };
  }
  const k = .75 * smr(seg(t, OC.diveEnd - .25, OC.out + .05));
  return rs.lookPose(hero, winTurn.yaw * k, winTurn.pitch * k);
}
function heroCam(t){
  if (t < OC.dive) return heroPose(t);
  if (t < OC.out) return rs.lerpPose(heroPose(t), lookAt(t), smr(seg(t, OC.dive, OC.diveEnd)));
  const x = seg(t, OC.out, OC.cut);
  return rs.lerpPose(lookAt(t), rs.windowPose(hero, .03, 50), x * x);   // 점점 빨라지며 창문으로 (OC.cut에 빛)
}
// 카메라가 방 상자 안에 들어오는 순간부터 벽이 올라오고 천장이 내려와요 (게임과 같아요)
let heroKey = '', T_IN = OC.diveEnd;
function heroPrep(){
  const k = heroRect.y0 + ',' + heroRect.y1;
  if (k === heroKey) return;
  heroKey = k; T_IN = OC.diveEnd;
  for (let x = OC.dive; x <= OC.diveEnd + 1e-6; x += .01) if (rs.insideRoom(heroCam(x).pos)) { T_IN = x; break; }
}
function roomAt(t, mode){
  if (mode === 'hero') {
    heroPrep();
    if (promo) promo.group.visible = false;
    const on = t >= OC.pop && t < OC.cut;   // 끝(END_FL~)은 첫 장면처럼 방 없이 하늘 + 댓글 카드
    hero.group.visible = on;
    rs.applyPose(heroCam(Math.min(t, OC.cut)));
    const b = rs.drive(hero, t, { lampK: HERO_LAMP, enclK: seg(t, T_IN - .05, T_IN + .35),
      curtain: OC_CURT * (1 - smr(seg(t, OC.lamp, OC.lamp + .35))), scale: on ? popOut(seg(t, OC.pop, OC.pop + .4)) : 0, bufH: bufH() });
    rs.use(true, bloom, b);
  } else {
    if (hero) hero.group.visible = false;
    promo.group.visible = true;
    rs.applyPose(rs.fitPose(promo, (32 + 18 * seg(t, PROMO0, PROMO1)) * deg, 31 * deg, 30, promoRect));
    promoDeco(t >= PR.c2 ? seg(t, PR.c2, PR.c2 + .35) : 0);
    rs.use(true, bloom, rs.drive(promo, t, { lampK: 1, bufH: bufH() }));
  }
}
function fit(){
  const vw = window.innerWidth, vh = window.innerHeight;
  const s = Math.min(vw / W, vh / HPX);
  stage.style.transform = 'translate(' + ((vw - W * s) / 2).toFixed(1) + 'px,' + ((vh - HPX * s) / 2).toFixed(1) + 'px) scale(' + s + ')';
  const pr = Math.max(.35, Math.min(window.devicePixelRatio || 1, 2) * s);
  renderer.setPixelRatio(pr); renderer.setSize(W, HPX, false);
  composer.setPixelRatio(pr); composer.setSize(W, HPX);
}

/* ================= 재생 ================= */
const tParam = qs.has('t') ? parseFloat(qs.get('t')) : NaN;
let playing = false, t0 = 0, from = 0;
function loop(now){
  if (!playing) return;
  const t = from + (now - t0) / 1000;
  renderAt(t);
  if (t >= DUR) { playing = false; return; }
  requestAnimationFrame(loop);
}
function play(){
  if (playing) return;
  from = curT >= DUR ? 0 : curT;   // 끝난 뒤 다시 누르면 처음부터
  playing = true; el.hint.style.display = 'none';
  t0 = performance.now(); requestAnimationFrame(loop);
}
stage.addEventListener('pointerdown', play);
window.addEventListener('keydown', e => { if (e.code === 'Space' || e.key === 'Enter') play(); });
window.addEventListener('resize', () => { fit(); renderAt(curT); });

window.renderAt = renderAt;
// 구간표 (나레이션 대본·확인용 — 장면에는 영향 없어요). 사람은 아이디 대신 호수·직업·취미로
const sections = OPEN ? [
  { from: 0, to: 3, what: '불 꺼진 1동 · "이 아파트, 아직 아무도 안 살아요"' },
  { from: 3, to: 6, what: '"' + dayNo + '일차 · 입주민 0명" 칩, 천천히 회전' },
  { from: 6, to: 16, what: '규칙 설명: 예시 댓글 "' + EX.job + ' / ' + EX.hobby + '"이 날아와 붙고 ' + unitName(EX.i) + ' 불이 켜지며 예시 방 공개' },
  { from: 16, to: 21, what: '다시 전경 · 1호~10호 창문이 한 칸씩 반짝 · "선착순 1호 입주자는 다음 화 첫 장면 주인공"' },
  { from: 21, to: O.end, what: nextGoal ? '첫 목표: ' + nextGoal.at + '세대 ' + nextGoal.name + ' (0/' + nextGoal.at + ')' : '전경' },
  { from: O.end, to: DUR, what: '1호 자리 확대 · "댓글에 직업 + 취미, 다음 화에 당신 방 공개"' }
] : [
  ...(OPC ? [
    { from: 0, to: OC.dive, what: '댓글 카드 (' + nH + '/' + nH + ' 주인공 ' + unitName(Ls.r.i) + ' · "' + OC_LINES.join(' / ') + '") + 자막 "' + HOOK_TXT.replace(/[\[\]]/g, '').replace(/\s*\/\s*/g, ' / ') + '"' +
      ' → ' + OC.pop + '초 카드가 뽁, 그 방(게임 실내 무대)이 카드 자리에서 커져요 · 카드는 방 위 이름표로 (' + OC.dive + '초까지)' },
    { from: OC.dive, to: OC.out, what: '방 안 눈높이로 들어가요 · ' + OC.lamp + '초 커튼이 걷혀요 · ' + (CAP_OUT + .05).toFixed(2) + '초부터 자막 "내 방에 직접 들어갈 수도 있어요 👀" (칩·작은 줄 없음)' },
    { from: OC.out, to: OC.end, what: '창문을 지나 밖으로 (빛) → ' + unitName(Ls.r.i) + ' 창문에서 단지 전경 · ' + OC.stat + '초 칩 "' + STAT_TXT + '" (' + (FEW ? '숫자가 올라가며 창문이 탁탁탁' : '오늘 창문이 탁탁탁') + ')' }
  ] : [
    ...(DIVE ? [
      { from: 0, to: DV.pop, what: '0초 단지 전경 + 자막 "' + HOOK_TXT.replace(/[\[\]]/g, '').replace(/\s*\/\s*/g, ' / ') + '" → 첫 프레임부터 ' + unitName(Ls.r.i) + ' 창문으로 휙 (마지막 ' + nH + '/' + nH + ' 주인공)' },
      { from: DV.pop, to: HOOK_OUT, what: DV.pop + '초 그 창문에서 방이 뽁 (이름은 아직 안 나와요 · 자막 그대로)' }
    ] : [{ from: 0, to: HOOK_OUT, what: '첫 장면: ' + unitName(Ls.r.i) + ' 방(마지막 ' + nH + '/' + nH + ' 주인공 · 이름은 아직 안 나와요)이 이미 크게 · 자막 "' + HOOK_TXT.replace(/[\[\]]/g, '').replace(/\s*\/\s*/g, ' / ') + '"' }]),
    { from: HOOK_OUT, to: FUN_ON ? FUN0 : T_CTA, what: '방에서 빠져나와 단지 전경 · ' + (ROLL_ON ? '작은 자막 "마지막에 내 이름 나와요 👀" · ' : '') + '칩 "' + STAT_TXT + '"' + (FEW ? ' (숫자가 올라가며 단지 곳곳 창문이 탁탁탁)' : ', 오늘 입주한 창문이 탁탁탁 반짝') },
    ...(FUN_ON ? [{ from: FUN0, to: T_CTA, what: '재미 포인트 "' + String(FUNC.text).replace(/\{n\}/g, String(funList.length)).replace(/[\[\]]/g, '').replace(/\s*\/\s*/g, ' ') + '"' +
      (funList.length ? ' · ' + funList.map(r => unitName(r.i)).join(' · ') + ' 창문 금테 반짝' : '') }] : []),
    { from: T_CTA, to: r2(T3), what: '다음 입주 자리 ' + unitName(emptyIdx) + ' 빈 창문 금테 · "댓글에 직업 / 취미 → 다음 편에 내 방"' }
  ]),
  ...slots.map(s => Object.assign({ from: r2(s.s0), to: r2(s.s0 + s.dur),
    what: '방 공개 ' + (s.k + 1) + '/' + nH + (isNo1(s.r) ? ' · 🥇 선착순 1호 입주자 (꽃가루)' : '') + (s === Ls ? ' · 0초 첫 장면의 그 방 · 작은 자막 "이 방 마음에 들면 ❤️"' : ''),
    unit: unitName(s.r.i), job: s.r.job || '', hobby: s.r.hobby || '' }, isNo1(s.r) ? { first: true } : {})),
  ...(GROW ? [{ from: r2(GROW0), to: r2(GROW1), what: '단지 전경: 지난 편 모습(' + Nprev + '세대)에서 동이 차례로 쑥쑥 · "' + SINCE_TXT + ' ' + growLine.replace(/[\[\]]/g, '') + '"' }] : []),
  ...(miles.length ? [{ from: r2(OPEN0), to: r2(PANO1), what: miles.map(g => g.name).join('·') + ' 뿅 (꽃가루) · "' + SINCE_TXT + ' ' + openLine.replace(/[\[\]]/g, '') + '"' +
    (nextGoal ? ' · 다음 목표 ' + nextGoal.at + '세대 ' + nextGoal.name + ' 게이지 (' + (nextGoal.at - N) + '세대 남음)' : '') }] : []),
  ...(PROMO ? [{ from: r2(PROMO0), to: r2(PROMO1), what: '게임 맛보기: ✅ 내 방 인증 → 🎨 내 방 꾸미기 (벽지·소품) → 💬 동네 수다 (🟢 ' + ONLINE + ' · 가짜 말풍선) · 자막 "내 방 직접 꾸미고 / 이웃이랑 수다 🎨"' }] : []),
  ...(EVENT ? [
    { from: r2(EV0), to: r2(FX0), what: '📢 오늘의 사건 ①: 자막 "지난 편 베스트 댓글 💬 / 좋아요 1등 댓글이 진짜로 일어나요" + 베스트 댓글 카드 (@' + EV.by + ' · "' + EV.text.replace(/\s*\/\s*/g, ' ') + '")' },
    { from: r2(FX0), to: r2(EV1), what: '📢 오늘의 사건 ②: 카드가 뽁 → 자막 "' + EV.title.replace(/[\[\]]/g, '').replace(/\s*\/\s*/g, ' ') + '" + 작게 "@' + EV.by + ' 님 댓글 그대로 ✨" · 단지 위로 ' + EV.emoji + ' ' + ({ burst: '불꽃처럼 터져요', rain: '하늘에서 쏟아져요', giant: '거대하게 쿵' })[EV.fx] }
  ] : []),
  ...(GAMTU ? [
    { from: r2(GAMTU0), to: r2(GB0), what: '👑 첫 감투 발표: 입주자대표 ' + unitName(gRep.i) + ' (친구 태그 ' + gRep.tags + '명) 창문에 왕관이 쿵 + 꽃가루 · 자막 "첫 감투 발표 👑 / 친구 태그 1등 → 입주자대표" · 아래 입주자대표 카드',
      unit: unitName(gRep.i), job: gRep.job || '', hobby: gRep.hobby || '' },
    { from: r2(GB0), to: r2(GAMTU1), what: '🏅 동대표 ' + gRows.length + '명 표 (어두운 막 위) · ' + gRows.map(g => (g.d + 1) + '동 ' + unitName(g.r.i).replace(/^\d+동 /, '') + ' ' + (g.r.job || g.r.hobby || '')).join(' · ') }
  ] : []),
  ...(ROLL_ON ? [{ from: r2(ROLL0), to: r2(ROLL_END), what: '오늘 입주 명단 ' + today.length + '명이 빠르게 흘러감 (' + ROLL_COLS + '열) · "빨라요! 멈춰서 찾아보세요 👀"' }] : []),
  ...(TEASE ? [{ from: r2(TZ0), to: r2(TZ1), what: '다음 편 예고: "' + TEASE.replace(/[\[\]]/g, '').replace(/\s*\/\s*/g, '" + 작게 "') + '"' + (TEASE_GAMTU ? ' · 전경 위 동마다 "👑 ?"' : '') }] : []),
  { from: r2(OUT0), to: r2(DUR), what: '"이웃 될 친구에게 보내기 ✈️" + 작게 "내 방은 프로필 링크에서 🔗" (' + OUT_HOLD + '초 멈춤) → ' +
    (OPC ? unitName(Ls.r.i) + ' 창문으로 들어가 빛 → 댓글 카드 (마지막 프레임 = 첫 프레임)' : DIVE ? '첫 장면 전경으로 천천히 돌아가며 첫 자막 (마지막 프레임 = 첫 프레임)' : '첫 장면 방으로 돌아가요 (마지막 프레임 = 첫 프레임)') }
].sort((a, b) => a.from - b.from);
// 🔊 효과음 자리 (scripts/bgm.mjs가 읽어요 · npm run render가 mp4 옆에 out/episode-날짜.json 으로 저장해요)
//   k: whoosh(d초 동안 휙 · soft = 작게) · pop(방이 뽁) · thud(쿵) · sparkle(반짝반짝) · tick(창문 탁) · chime(띵 · 마지막 글자)
const cues = OPEN ? [] : [
  ...(DIVE ? [{ t: 0, k: 'whoosh', d: DV.arrive }, { t: DV.pop, k: 'pop' }] : []),
  ...(OPC ? [{ t: OC.pop, k: 'pop' }, { t: OC.dive, k: 'whoosh', d: r2(OC.diveEnd - OC.dive), soft: 1 }, { t: OC.out, k: 'whoosh', d: r2(OC.cut - OC.out) }, { t: r2(END_FL - .5), k: 'whoosh', d: .5 }]
    : [{ t: HOOK_OUT, k: 'whoosh', d: r2(WIDE_AT - HOOK_OUT), soft: 1 }, { t: r2(T_CTA - .1), k: 'whoosh', d: .8, soft: 1 }]),
  ...[...new Set(spark.map(x => r2(x)))].slice(0, 12).map(x => ({ t: x, k: 'tick' })),   // 창문이 탁탁탁
  ...epSlots.flatMap(s => [{ t: r2(s.mv0), k: 'whoosh', d: r2(s.arrive - s.mv0) }, { t: r2(s.p0), k: 'pop' }]),
  ...(isNo1(Ls.r) ? [{ t: r2(Ls.p0 + .05), k: 'sparkle' }] : []),
  ...POP_AT.map(x => ({ t: r2(x), k: 'pop' })),
  ...(PROMO ? [{ t: r2(PROMO0 + .12), k: 'thud' }, { t: r2(PR.c2), k: 'tick' }, { t: r2(PR.c3), k: 'tick' }] : []),
  ...(EVENT ? [{ t: r2(FX0), k: EV.fx === 'giant' ? 'thud' : 'sparkle' }] : []),
  ...(GAMTU ? [{ t: r2(GAMTU0 - .05), k: 'whoosh', d: .65, soft: 1 }, { t: r2(GPOP), k: 'thud' }, { t: r2(GPOP + .04), k: 'sparkle' }, { t: r2(GB0 - .1), k: 'whoosh', d: .5, soft: 1 }] : []),
  ...(HKo ? [{ t: r2(HKo.p0), k: 'pop' }] : []),
  ...(TEASE ? [{ t: r2(TZ0 + .05), k: 'chime' }] : []),
  { t: r2(OUT0 + .05), k: 'chime' }
].filter(c => c.t >= 0 && c.t < DUR).sort((a, b) => a.t - b.t);
window.REEL = { duration: r2(DUR), demo: DEMO_ON ? DEMO : 0, cues, open: OPEN, opener: OPENER, gamePromo: PROMO, residents: N, newToday: newOnes.length, highlights: highlights.map(r => r.id), first: no1New ? no1.id : '',
  dongs: ND, dongsBefore: NDprev, floors: FLOORS.slice(), day: dayNo, nextGoal, nextLeft: nextGoal ? nextGoal.at - N : 0, newFrom: NEW_IDX >= 0 ? residents[NEW_IDX].id : NEW_FROM,
  emptyUnit: unitName(emptyIdx), opened: miles.map(g => g.name), sections, next: TEASE, event: EVENT ? Object.assign({}, EV) : null,
  gamtu: { date: GD, mode: GAMTU ? 'announce' : TEASE_GAMTU ? 'teaser' : '',
    rep: GAMTU ? { id: gRep.id, unit: unitName(gRep.i), tags: gRep.tags } : null,
    dongs: gRows.map(g => ({ dong: g.d + 1, id: g.r.id, unit: unitName(g.r.i), tags: g.r.tags })) },
  timeline: OPEN ? { slots: slots.map(s => ({ id: s.r.id, unit: unitName(s.r.i), roomFull: s.p1, tagIn: s.tagIn })) }
    : { hook: OPC ? [0, OC.end] : [0, HOOK_OUT], cta: OPC ? null : [T_CTA, r2(T3)],
      opener: OPC ? { card: [0, OC.pop], pop: OC.pop, dive: [OC.dive, OC.diveEnd], curtain: OC.lamp, out: [OC.out, OC.cut], wide: OC.wide, end: OC.end, loopIn: r2(END_FL) }
        : DIVE ? { dive: [0, DV.arrive], pop: DV.pop, back: DV.back, wide: WIDE_AT } : null,
      promo: PROMO ? [r2(PROMO0), r2(PROMO1)] : null, heroIn: () => r2(T_IN), slots: slots.map(s => ({ id: s.r.id, unit: unitName(s.r.i), seq: (s.k + 1) + '/' + nH, first: isNo1(s.r), from: r2(s.s0), roomFull: r2(s.p1), tagIn: r2(s.tagIn) })),
      pano: PANO_LEN ? { at: [r2(PANO0), r2(PANO1)], grow: GROW ? [r2(GROW0), r2(GROW1)] : null, open: miles.length ? [r2(OPEN0), r2(PANO1)] : null, pops: POP_AT.map(r2) } : null,
      gamtu: GAMTU ? { rep: [r2(GAMTU0), r2(GB0)], pop: r2(GPOP), dongs: [r2(GB0), r2(GAMTU1)] } : null,
      event: EVENT ? { card: [r2(EV0), r2(FX0)], fx: [r2(FX0), r2(EV1)] } : null,
      roll: ROLL_ON ? [r2(ROLL0), r2(ROLL_END)] : null, rollIds: rollList.length, rollCols: ROLL_COLS, tease: TEASE ? [r2(TZ0), r2(TZ1)] : null, outro: [r2(OUT0), r2(DUR)],
      fun: FUN_ON ? { at: [FUN0, T_CTA], units: funList.map(r => unitName(r.i)) } : null },
  roomRect: () => roomRect && { ...roomRect },
  info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, t: curT, playing, lit: litCount(), windows: winsShown }) };

(async () => {
  try { await Promise.all(['500', '700', '800', '900'].map(w => document.fonts.load(w + ' 60px Pretendard', '랜선아파트세대'))); } catch (e) {}
  fit();
  // 폰트가 늦게 오면 옆벽 글씨·자막을 다시 그려요
  dongs.forEach((D, d) => { D.label.material.map.dispose(); D.label.material.map = dongTexture((d + 1) + '동'); });
  facs.forEach(f => f.redraw());
  setCaptions();
  measureTags();
  measureRoll();
  renderAt(Number.isFinite(tParam) ? tParam : 0);
  if (Number.isFinite(tParam)) el.hint.style.display = 'none';
  document.body.classList.add('ready');
  window.REEL.ready = true;
})();
