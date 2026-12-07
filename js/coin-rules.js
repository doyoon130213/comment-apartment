/* 🪙 코인 규칙 한 곳 (게임 화면 · 서버 supabase/003_coins.sql 이 같은 숫자를 써요 → 고치면 npm run sql)
   · 코인은 게임 안에서만 써요. 진짜 돈·결제·현금으로 바꾸기 없음. 계정 로그인(닉네임 + 비밀번호)한 사람만 모아요.
   · 미니게임 한 판 = 점수에 따라 코인 (한 판 최대 60) · 하루에 게임으로 900까지 · 출석 하루 한 번 50~110
   · 2026-12-07 사용자 요청으로 많이 올렸어요 (예전의 2~3배) · 2단계 집(150) = 첫날 · 5단계(모두 2,550) ≈ 3~4일 */
export const COIN = {
  perDay: 900,          // 하루(한국 날짜)에 게임으로 벌 수 있는 코인
  runsPerDay: 150,      // 하루에 코인 받는 판 수
  gapSec: 3,            // 판 시작 간격 (초)
  attend: 50,           // 출석 코인 (첫날)
  streakStep: 10,       // 이어서 출석하면 하루에 +10
  streakMax: 7,         // 7일째부터는 같아요 (최대 110)
  games: {
    // per: 점수 몇 점에 1코인 · max: 한 판 최대 · dur: 게임 시간(초) · cap: 말이 되는 가장 큰 점수 · minSec: 이보다 빨리 끝나면 코인 없음
    parcel: { per: 4, max: 60, dur: 40, cap: 1000, minSec: 37 },
    recycle: { per: 5, max: 60, dur: 45, cap: 1100, minSec: 42 },
    cats: { per: 25, max: 60, dur: 90, cap: 1700, minSec: 8 }
  }
};
export const GAME_IDS = Object.keys(COIN.games);
// 한 판 코인 (오늘 남은 만큼만 · 서버도 같은 식)
export function coinsFor(game, score, todayLeft = COIN.perDay){
  const g = COIN.games[game];
  if (!g || !(score > 0)) return 0;
  return Math.max(0, Math.min(g.max, Math.floor(Math.min(score, g.cap) / g.per), todayLeft));
}
// 출석 코인 (연속 n일째)
export const attendCoins = streak => COIN.attend + COIN.streakStep * (Math.min(Math.max(1, streak), COIN.streakMax) - 1);
// 숫자 보기 좋게 (1,240)
export const fmtCoin = n => (Math.max(0, n | 0)).toLocaleString('ko-KR');
