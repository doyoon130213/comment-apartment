/* 💰 경제 규칙 한 곳 (게임 화면 · 서버 supabase/004_economy.sql 이 같은 숫자를 써요 → 고치면 npm run sql)
   · 코인은 게임 안에서만 써요. 진짜 돈·결제·현금으로 바꾸기 없음 · 코인 보내기(선물)도 없음 (아이들끼리 돈처럼 주고받지 않게)
   · 벌기: 🎮 미니게임(js/coin-rules.js) · 📅 출석 · 📋 오늘의 일거리 · 🏠 월세 · 👀 이웃 방 구경 · 👍 좋아요 받기 · 🪙 단지 동전 줍기 · 💰 되팔기
   · 🏪 장터: 가방 아이템을 다른 주민에게 팔아요 (값은 상점 값의 50~150% 안에서만 · 수수료 10%)
   · 🎰 행운 오락실: 한 판 걸 수 있는 코인 · 하루에 걸 수 있는 코인 · 하루 판 수에 한도 (관리자가 ?admin 에서 바로 바꿔요 · 끄기도)
     모든 판은 평균하면 조금씩 잃게 돼 있어요 (돌려받는 비율 약 92~95%) → 코인을 줄이는 곳이기도 해요 */
export const ECON = {
  visit: { coin: 2, max: 10 },                       // 👀 이웃 방 구경: 방마다 +2 · 하루 10곳까지 (내 방·모델하우스 빼고)
  like: { give: 1, get: 5, maxGive: 10, maxGet: 20 }, // 👍 좋아요: 누른 사람 +1 (하루 10번) · 받은 ✅ 주인 +5 (하루 20번까지)
  rent: { base: 10, perLv: 15 },                     // 🏠 월세 (하루 한 번): 10 + 집 단계 × 15 (✅ 인증한 집 · 인증 전 계정은 10)
  pickup: { n: 8, coin: 4 },                         // 🪙 단지 동전 줍기 (🚶 걸어 다니며 · 하루 8개 · 자리는 날마다 바뀌어요)
  sell: 50,                                          // 💰 되팔기: 산 값의 50% (꾸민 집에 놓인 건 못 팔아요)
  questsPerDay: 3,                                   // 📋 오늘의 일거리 (날짜로 3개를 골라요 · 모두 같은 일거리)
  quests: [
    { id: 'parcel', emoji: '📦', title: '택배 배달 한 판', kind: 'run:parcel', n: 1, coin: 20 },
    { id: 'recycle', emoji: '♻️', title: '분리수거 한 판', kind: 'run:recycle', n: 1, coin: 20 },
    { id: 'cats', emoji: '🐈', title: '길고양이 찾기 한 판', kind: 'run:cats', n: 1, coin: 25 },
    { id: 'runs3', emoji: '🎮', title: '미니게임 3판', kind: 'run:any', n: 3, coin: 30 },
    { id: 'visit3', emoji: '👀', title: '이웃 방 3곳 구경', kind: 'visit', n: 3, coin: 20 },
    { id: 'like2', emoji: '👍', title: '이웃 방에 좋아요 2번', kind: 'like', n: 2, coin: 15 },
    { id: 'pick3', emoji: '🪙', title: '단지에서 동전 3개 줍기', kind: 'pick', n: 3, coin: 20 },
    { id: 'attend', emoji: '📅', title: '출석하기', kind: 'attend', n: 1, coin: 10 }
  ],
  market: { min: 50, max: 150, fee: 10, maxList: 5, days: 3, buysPerDay: 10 },   // 값 범위(상점 값의 %) · 수수료(%) · 한 사람 올리기 · 며칠 · 하루 사기
  // 🎰 기본값 (서버 app_settings 에 처음 한 번 들어가요 · 그 뒤로는 ?admin 오락실 관리에서 바꿔요)
  arcade: { on: true, minBet: 5, maxBet: 30, dayBet: 300, dayPlays: 40 },
  games: {
    coin: { emoji: '🪙', name: '동전 앞뒤', pay: 190 },   // 맞히면 건 코인의 1.9배 (돌려받는 비율 95%)
    // 슬롯: 1000번 중 몇 번 · 몇 배(%) — 👑👑👑 25배 · 같은 그림 셋 6배 · 둘 1.5배 (돌려받는 비율 92.5%)
    slot: { emoji: '🎰', name: '행운 슬롯', table: [[10, 2500, 'jack'], [50, 600, 'three'], [250, 150, 'two']], icons: ['👑', '🏠', '🌙', '⭐', '🍀', '🔔'] },
    // 룰렛 8칸 (배 %) — 평균 93.75%
    wheel: { emoji: '🎡', name: '행운 룰렛', slots: [0, 50, 0, 150, 0, 200, 50, 300] }
  }
};
export const ARCADE_IDS = Object.keys(ECON.games);
export const QUEST_IDS = ECON.quests.map(q => q.id);

// 오늘의 일거리 (한국 날짜 'YYYY-MM-DD' → 3개 · 서버 quests_of 와 같은 식)
export function questsOf(day){
  let h = 0;
  for (const ch of String(day)) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
  const ids = ECON.quests.map(q => q.id), out = [];
  for (let k = 0; out.length < ECON.questsPerDay && k < ids.length * 2; k++) {
    const i = (h + k * 5) % ids.length;
    if (!out.includes(ids[i])) out.push(ids[i]);
  }
  return out.map(id => ECON.quests.find(q => q.id === id));
}
// 장터 값 범위 (상점 값 → [최소, 최대])
export const marketRange = price => [Math.ceil(price * ECON.market.min / 100), Math.floor(price * ECON.market.max / 100)];
// 팔 때 받는 코인 (수수료 빼고)
export const marketNet = price => price - Math.ceil(price * ECON.market.fee / 100);
export const sellPrice = price => Math.floor(price * ECON.sell / 100);
export const rentOf = lv => ECON.rent.base + (lv > 0 ? ECON.rent.perLv * lv : 0);
// 한국 날짜 (YYYY-MM-DD)
export const kstDay = (ms = Date.now()) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
