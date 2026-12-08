/* 💰 경제 규칙 한 곳 (게임 화면 · 서버 supabase/004_economy.sql 이 같은 숫자를 써요 → 고치면 npm run sql)
   · 코인은 게임 안에서만 써요. 진짜 돈·결제·현금으로 바꾸기 없음 · 코인 보내기(선물)도 없음 (아이들끼리 돈처럼 주고받지 않게)
   · 벌기: 🎮 미니게임(js/coin-rules.js) · 📅 출석 · 📋 오늘의 일거리 · 🏠 월세 · 👀 이웃 방 구경 · 👍 좋아요 받기 · 🪙 단지 동전 줍기 · 💰 되팔기 · 🎁 관리사무소 선물
   · 2026-12-07 사용자 요청으로 받는 코인을 2~3배로 올렸어요
   · 2026-12-08 사용자 요청: 하루에 벌 수 있는 코인 한도 없음 (구경·좋아요는 방마다 하루 한 번 · 단지 동전은 1시간마다 새로 생겨요)
   · 🏪 장터: 가방 아이템을 다른 주민에게 팔아요 (값은 상점 값의 50~150% 안에서만 · 수수료 10%)
   · 🎰 행운 오락실: 한 판 걸 수 있는 코인(10~100)만 정해져 있어요 · 2026-12-08 사용자 요청으로 하루 걸기·하루 판 수 한도 없음 (0 = 없음 · 관리자가 ?admin 에서 다시 걸거나 끌 수 있어요)
     모든 판은 평균하면 조금씩 잃게 돼 있어요 (돌려받는 비율 약 92~95%) → 많이 할수록 코인이 줄어드는 곳 = 한도 없이 버는 코인을 거둬 가는 곳 (코인 균형) */
export const ECON = {
  visit: { coin: 6 },                                // 👀 이웃 방 구경: 처음 보는 방마다 +6 (같은 방은 하루 한 번 · 내 방·모델하우스 빼고)
  like: { give: 3, get: 12 },                        // 👍 좋아요: 누른 사람 +3 · 받은 ✅ 주인 +12 (한 방에 하루 한 번씩)
  rent: { base: 30, perLv: 40 },                     // 🏠 월세 (하루 한 번): 30 + 집 단계 × 40 (✅ 인증한 집 · 인증 전 계정은 30)
  pickup: { n: 12, coin: 10 },                       // 🪙 단지 동전 줍기 (🚶 걸어 다니며 · 1시간마다 새 동전 12개 · 자리도 그때마다 바뀌어요)
  sell: 50,                                          // 💰 되팔기: 산 값의 50% (꾸민 집에 놓인 건 못 팔아요)
  questsPerDay: 3,                                   // 📋 오늘의 일거리 (날짜로 3개를 골라요 · 모두 같은 일거리)
  quests: [
    { id: 'parcel', emoji: '📦', title: '택배 배달 한 판', kind: 'run:parcel', n: 1, coin: 50 },
    { id: 'recycle', emoji: '♻️', title: '분리수거 한 판', kind: 'run:recycle', n: 1, coin: 50 },
    { id: 'cats', emoji: '🐈', title: '길고양이 찾기 한 판', kind: 'run:cats', n: 1, coin: 60 },
    { id: 'runs3', emoji: '🎮', title: '미니게임 3판', kind: 'run:any', n: 3, coin: 80 },
    { id: 'visit3', emoji: '👀', title: '이웃 방 3곳 구경', kind: 'visit', n: 3, coin: 50 },
    { id: 'like2', emoji: '👍', title: '이웃 방에 좋아요 2번', kind: 'like', n: 2, coin: 40 },
    { id: 'pick3', emoji: '🪙', title: '단지에서 동전 3개 줍기', kind: 'pick', n: 3, coin: 50 },
    { id: 'attend', emoji: '📅', title: '출석하기', kind: 'attend', n: 1, coin: 30 }
  ],
  market: { min: 50, max: 150, fee: 10, maxList: 5, days: 3, buysPerDay: 10 },   // 값 범위(상점 값의 %) · 수수료(%) · 한 사람 올리기 · 며칠 · 하루 사기
  // 🤝 주민끼리 거래 제안 (supabase/005_trade.sql · 글자 입력 없이 고르기만)
  //   한쪽에 물건 4개·코인 2,000까지 · 적어도 한쪽에 물건 1개 · 두 쪽 값(상점 값 + 코인)이 서로 50% 안 (코인 선물·사기 막기)
  //   한 사람이 동시에 5개까지 제안 · 같은 사람에게는 하나씩 · 하루 20번 보내기 · 하루 10번 거래 · 24시간 지나면 없어져요
  trade: { maxItems: 4, maxCoins: 2000, fair: 50, open: 5, perDay: 10, sendPerDay: 20, hours: 24 },
  // 🎁 관리사무소 선물 (관리자가 한 사람 · 모두에게 코인 주기 → 받는 사람은 '🎁 선물함'에서 받기)
  gift: { max: 10000, reasonMax: 30 },
  // 🎰 기본값 (서버 app_settings 에 처음 한 번 들어가요 · 그 뒤로는 ?admin 오락실 관리에서 바꿔요)
  arcade: { on: true, minBet: 10, maxBet: 100, dayBet: 0, dayPlays: 0 },   // dayBet·dayPlays 0 = 하루 한도 없음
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
// 한국 날짜 (YYYY-MM-DD) · 한국 시각 (0~23) · 동전 자리 이름 ('YYYY-MM-DD 14')
export const kstDay = (ms = Date.now()) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
export const kstHour = (ms = Date.now()) => new Date(ms + 9 * 3600e3).getUTCHours();
export const coinSlot = (ms = Date.now()) => kstDay(ms) + ' ' + kstHour(ms);

/* ---------- 🤝 거래 제안 (서버 trade_check 와 같은 규칙) ----------
   한쪽 = { items: { 열쇠: 개수 }, coins: n } */
export const tradeItems = side => Object.values((side && side.items) || {}).reduce((a, n) => a + (n | 0), 0);
export const tradeValue = (side, price) => ((side && side.coins) | 0) + Object.entries((side && side.items) || {}).reduce((a, [k, n]) => a + (price(k) || 0) * (n | 0), 0);
// → null (괜찮아요) · 'items' · 'coins' · 'noitem' · 'empty' · 'fair'
export function tradeCheck(give, want, price){
  const T = ECON.trade;
  for (const s of [give, want]) {
    if (tradeItems(s) > T.maxItems) return 'items';
    const c = (s && s.coins) | 0;
    if (c < 0 || c > T.maxCoins) return 'coins';
  }
  if (tradeItems(give) + tradeItems(want) === 0) return 'noitem';
  const vg = tradeValue(give, price), vw = tradeValue(want, price);
  if (!vg || !vw) return 'empty';
  if (Math.min(vg, vw) * 100 < Math.max(vg, vw) * T.fair) return 'fair';
  return null;
}
