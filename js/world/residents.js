/* 👪 주민 — data/residents.js(apt-core의 loadResidents) 또는 ?demo=150 가짜 주민.
   가짜 주민 아이디엔 '-'를 넣어서 실제 인스타 계정과 겹치지 않아요. 실제 명단은 건드리지 않아요. */
import { attachDecor } from './decor.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const dayMs = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) : NaN; };

// opts.nNew = 오늘 입주한 가짜 주민 수 (없으면 8% 정도, 최소 3명)
export function makeDemo(n, core, CFG, opts = {}){
  const R = core.rng(7919 * n + 13), pick = a => a[Math.floor(R() * a.length)];
  const A = ['sunny', 'mint', 'cloud', 'moon', 'blue', 'tiny', 'happy', 'lazy', 'soft', 'cozy', 'pink', 'lemon', 'honey', 'night', 'dawn', 'star', 'snow', 'maple', 'peach', 'mango', 'cocoa', 'berry', 'misty', 'salty', 'sweet', 'olive', 'coral', 'jelly', 'pine', 'rainy', 'windy', 'sleepy', 'fluffy', 'lucky', 'silver', 'golden', 'purple', 'velvet', 'paper', 'tofu'];
  const B = ['cat', 'bear', 'fox', 'otter', 'panda', 'whale', 'rabbit', 'owl', 'duck', 'tiger', 'frog', 'toast', 'latte', 'mochi', 'cookie', 'pudding', 'bagel', 'noodle', 'pickle', 'turtle', 'koala', 'penguin', 'hamster', 'puppy', 'donut', 'muffin', 'dumpling', 'waffle', 'squid', 'seal', 'deer', 'sparrow', 'lamb', 'kiwi', 'plum', 'bean', 'cheese', 'taco', 'ramen', 'cactus'];
  const JOBS = ['디자이너', '개발자', '간호사', '바리스타', '초등학교 선생님', '대학생', '회사원', '헬스 트레이너', '택배 기사', '사진작가', '요리사', '승무원', '공무원', '마케터', '웹툰 작가', '수의사', '약사', '경찰', '소방관', '연구원', '유튜버', '피아니스트', '드러머', '제빵사', '플로리스트', '농부', '취준생', '프리랜서', '영상 편집자', '회계사', '변호사', '미용사', '배우', '댄서', '치위생사', '기관사', '건축가', '작곡가', '파일럿', '사서'];
  const HOBS = ['캠핑', '고양이 집사', '식물 키우기', '달리기', '낚시', '보드게임', '넷플릭스 정주행', '사진 찍기', '별 보기', '피아노', '기타', '드럼', '요가', '헬스', '자전거', '게임', '독서', '베이킹', '요리', '커피', '뜨개질', '강아지 산책', '등산', '서핑', '노래방', '그림 그리기', '와인', '여행', '레고', '축구', '농구', '테니스', '골프', '볼링', '어항 꾸미기', '바이올린', '향초 만들기', '춤', '영화', '복싱'];
  const day0 = dayMs(CFG.startDate) || Date.UTC(2026, 11, 1);
  const nNew = Number.isFinite(opts.nNew) ? clamp(Math.round(opts.nNew), 1, n) : Math.min(n, Math.max(3, Math.round(n * .08))), days = clamp(Math.ceil(n / 11), 2, 40);
  const used = new Set(), out = [];
  for (let i = 0; i < n; i++) {
    let id = pick(A) + '-' + pick(B);
    while (used.has(id)) id = pick(A) + '-' + pick(B) + '-' + Math.floor(R() * 90 + 10);
    used.add(id);
    const day = i >= n - nNew ? days - 1 : Math.floor(i / Math.max(1, n - nNew) * (days - 1));
    const job = pick(JOBS), hobby = pick(HOBS);
    out.push(Object.assign({ id, key: id, job, hobby, tags: Math.floor(R() * R() * 9), date: new Date(day0 + day * 864e5).toISOString().slice(0, 10), i }, core.matchEmojis(job, hobby)));
  }
  return out;
}

// 주소의 ?demo=N 을 보고 주민 명단을 골라요 (?demo=0 → 주민 0명, ?demo=30&new=30 → 30명 모두 오늘 입주)
export function pickResidents(qs, core, CFG){
  const demoOn = qs.has('demo');
  const demo = demoOn ? (v => clamp(Number.isFinite(v) ? v : 150, 0, 2000))(parseInt(qs.get('demo'), 10)) : 0;
  const nNew = qs.has('new') ? parseInt(qs.get('new'), 10) : NaN;
  const residents = demoOn ? (core && demo ? makeDemo(demo, core, CFG, { nNew }) : []) : core ? core.loadResidents() : [];
  if (!demoOn) attachDecor(residents, CFG, core);   // 댓글로 약속한 꾸미기 (config.decor)
  return { residents, demoOn, demo };
}
