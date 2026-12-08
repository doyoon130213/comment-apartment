/* 🔐 도어락 규칙 한 곳 (게임 화면 · 서버 supabase/007_doorlock.sql door_code_ok 와 같은 규칙 → test-db 가 비교해요)
   · 집 비밀번호는 게임 안의 '현관문' 비밀번호예요. 주인(✅ 인증 계정)만 걸고 바꾸고 풀어요.
   · 숫자 4~6자리만 · 너무 쉬운 번호(같은 숫자 · 1234 · 9876 · 1212 · 123123)는 안 돼요
   · ⚠️ 진짜 집 현관·휴대폰·은행 비밀번호는 절대 쓰지 않게 화면에서 늘 알려 줘요 (아이들이 많아요)
   · 비밀번호는 서버에 그대로 두지 않고 섞어서(해시) 저장해요 · 누구도 읽을 수 없어요 (관리자도)
   · 틀리면: 한 사람이 한 집에 10분 동안 5번까지 · 한 집에 1시간 동안 모두 합쳐 30번까지 (마구 눌러 맞히기 막기)
   · 잠긴 집도 창문으로 보는 '방 보기'(릴스에 나오는 단면)는 누구나 · 현관문으로 들어가기·👀 방 안으로만 비밀번호 */
export const DOOR = { min: 4, max: 6, tries: 5, triesMin: 10, houseTries: 30, houseMin: 60 };

// 쓸 수 있는 번호면 null · 아니면 이유 ('shape' = 숫자 4~6자리가 아니에요 · 'easy' = 너무 쉬워요)
export function doorCodeOk(code){
  const p = String(code ?? '');
  if (!new RegExp('^[0-9]{' + DOOR.min + ',' + DOOR.max + '}$').test(p)) return 'shape';
  if (/^(.)\1+$/.test(p)) return 'easy';
  let up = true, down = true;
  for (let i = 1; i < p.length; i++) { const d = p.charCodeAt(i) - p.charCodeAt(i - 1); if (d !== 1) up = false; if (d !== -1) down = false; }
  if (up || down) return 'easy';
  if (p.length === 4 && p.slice(0, 2) === p.slice(2)) return 'easy';
  if (p.length === 6 && ((p.slice(0, 2) === p.slice(2, 4) && p.slice(2, 4) === p.slice(4)) || p.slice(0, 3) === p.slice(3))) return 'easy';
  return null;
}
export const DOOR_MSG = { shape: '숫자 4~6자리로 만들어 주세요', easy: '너무 쉬운 번호예요 (같은 숫자·1234·1212 같은 건 안 돼요)' };
