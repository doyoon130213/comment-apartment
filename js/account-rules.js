/* 👤 간단 계정 규칙 — 닉네임 검사 · 캐릭터 고르기 · 신고 이유 (브라우저와 서버가 같이 써요)
   · 가입은 닉네임 + 비밀번호 두 칸만. 이메일·전화번호·실명·나이·학교는 절대 받지 않아요
   · Supabase Auth 는 이메일이 필요해서, 닉네임으로 만든 가짜 주소(u + 숫자·영어 32자 @users.lanseon.invalid)를 써요
     → 화면·표 어디에도 안 나오고, 다른 사람은 못 읽어요 (닉네임을 바꾸면 주소도 같이 바뀌어요)
   · 서버(Supabase 함수 nick_check, 이쪽이 기준)도 이 목록으로 검사해요. 고친 뒤에는:
       npm run sql  → supabase/002_accounts.sql 의 '자동 생성' 부분이 새로 만들어져요 → SQL 창에 다시 붙여넣기
   · 닉네임 검사 순서
     1) 모양: 2~12자 · 한글·영어·숫자·밑줄(_)만 · 숫자는 2개까지 (전화번호·생일처럼 보이지 않게)
     2) 사칭: 관리사무소·운영자·랜선(lanseon) 같은 이름
     3) 다른 앱 이름: 카톡·인스타·디코 … (연락처를 주고받는 길이 돼요)
     4) 말장난(시발점 …) · 학년·학교급(중2·중학생 …)
     5) 채팅 금지어 전부 (js/chat-rules.js · 관리자가 넣은 금지어까지 — 서버에서)
     6) (서버만) 인증한 인스타 아이디와 같은 닉네임 · 이미 있는 닉네임 (대소문자 구분 없이) */
import { checkChat, EXCEPT } from './chat-rules.js';

export const ACCOUNT = {
  nickMin: 2,          // 닉네임 최소 글자
  nickMax: 12,         // 닉네임 최대 글자
  nickDigits: 2,       // 닉네임 숫자 최대 개수
  pwMin: 6,            // 비밀번호 최소 글자 (Supabase 기본값과 같아요)
  renameHours: 24,     // 닉네임 바꾸기: 하루 1번
  signupsPerDay: 3,    // 같은 기기에서 하루 가입 3개까지
  failFree: 5,         // 비밀번호를 5번 틀리면
  failWaitSec: 60,     //   그다음부터는 1분씩 기다리기 (이 기기에서)
  reportHide: 3,       // 서로 다른 계정 3명이 신고하면 다른 사람 화면에서 숨김 + 관리자 확인 목록
  reportsPerDay: 20,   // 한 사람이 하루에 할 수 있는 계정 신고
  passHours: 3,        // 온라인 표시 통행증(서버 서명) 유효 시간 (게임이 끝나기 전에 새로 받아요)
  emailDomain: 'users.lanseon.invalid'   // 가짜 이메일 주소 뒷부분 (.invalid = 절대 메일이 가지 않는 주소)
};

// 캐릭터: 기본 도형으로 만든 동물 8종 (저작권 캐릭터 없이) + 팔레트 색
export const ANIMALS = [['cat', '고양이'], ['dog', '강아지'], ['rabbit', '토끼'], ['bear', '곰'], ['fox', '여우'], ['penguin', '펭귄'], ['frog', '개구리'], ['chick', '병아리']];
export const AVATAR_COLORS = ['orange', 'gold', 'coral', 'peach', 'cream', 'pale', 'lilac', 'blue', 'lg', 'plum', 'gray', 'brown'];
export const ANIMAL_IDS = ANIMALS.map(a => a[0]);
export const animalName = id => (ANIMALS.find(a => a[0] === id) || ANIMALS[0])[1];
export const avatarOk = (a, c) => ANIMAL_IDS.includes(a) && AVATAR_COLORS.includes(c);

// 계정 신고 이유 (글자 입력 없이 고르기만)
export const REPORT_REASONS = [['name', '닉네임이 나빠요'], ['follow', '자꾸 따라다녀요'], ['etc', '그 밖에 이상해요']];

/* ---------- 닉네임 금지 목록 ----------
   ko = 다듬은 닉네임(한글·영어 소문자·숫자만)에 들어 있으면 막아요
   en = 영어 낱말로 따로 있을 때만 막아요 (앞뒤가 영어 글자가 아닐 때 · 'admin_kim'은 막고 'badminton'은 통과) */
export const NICK_WORDS = {
  // 사칭 (관리사무소·운영자처럼 보이는 이름)
  fake: {
    ko: ['관리사무소', '관리소', '관리실', '관리자', '관리인', '관리팀', '운영자', '운영진', '운영팀', '공식', '공지', '랜선', '개발자', '경비실', '경비원',
      '입주자대표', '동대표', '시스템', '어드민', '스태프', '고객센터', '매니저', 'lanseon'],
    en: ['admin', 'administrator', 'staff', 'official', 'system', 'notice', 'moderator', 'mod', 'manager', 'operator', 'dev', 'developer', 'gm', 'support', 'help']
  },
  // 다른 앱 이름 (연락처를 주고받는 길)
  apps: {
    ko: ['카톡', '카카오', '인스타', '틱톡', '유튜브', '디코', '디스코드', '텔레그램', '페북', '페이스북', '트위터', '스냅챗', '위챗', '왓츠앱', '제페토', '로블록스', '로블'],
    en: ['kakao', 'kakaotalk', 'insta', 'instagram', 'tiktok', 'youtube', 'discord', 'telegram', 'facebook', 'fb', 'twitter', 'snapchat', 'snap', 'wechat', 'whatsapp',
      'zepeto', 'roblox', 'line', 'dm', 'ig', 'yt']
  },
  // 학년·학교급 (나이·학교가 드러나요) — re = 다듬은 닉네임에 쓰는 정규식 (브라우저·서버 같은 식)
  meet: {
    ko: ['초딩', '중딩', '고딩', '초등', '중학', '고등학', '여중생', '남중생', '여고생', '남고생', '학년'],
    re: ['(초|중|고)[1-6]']
  }
};

// 채팅에선 괜찮지만 닉네임으로는 말장난인 낱말 (js/chat-rules.js EXCEPT)
export const NICK_BAD = EXCEPT.slice();

// 걸렸을 때 안내 (kind별)
export const NICK_MSG = {
  empty: '닉네임을 써 주세요',
  short: '닉네임은 ' + ACCOUNT.nickMin + '글자 이상이에요',
  long: '닉네임은 ' + ACCOUNT.nickMax + '글자까지예요',
  chars: '한글·영어·숫자·밑줄(_)만 쓸 수 있어요 (띄어쓰기·특수문자는 안 돼요)',
  digits: '숫자는 ' + ACCOUNT.nickDigits + '개까지만 쓸 수 있어요 (전화번호·생일처럼 보이지 않게)',
  fake: '관리사무소·운영자처럼 보이는 이름이나 다른 사람 아이디는 쓸 수 없어요',
  contact: '연락처나 다른 앱 이름은 닉네임에 쓸 수 없어요',
  meet: '나이·학교·사는 곳이 드러나는 닉네임은 안 돼요',
  harm: '그 낱말은 닉네임에 쓸 수 없어요 · 힘든 일이 있으면 청소년 상담 1388에 이야기해 주세요 💛',
  bad: '고운 말로 지어 주세요 🙂',
  taken: '이미 누가 쓰고 있는 닉네임이에요'
};

/* ---------- 닉네임 다듬기 (서버 nick_key 와 똑같이) ---------- */
// 앞뒤 공백 빼기 → 한글 조합형을 완성형으로(NFC)
export const nickTrim = s => String(s == null ? '' : s).replace(/^\s+|\s+$/g, '').normalize('NFC');
// 중복 검사용 열쇠 (대소문자 구분 없이)
export const nickKey = s => nickTrim(s).toLowerCase();
const latinRe = w => new RegExp('(^|[^a-z])' + w + '([^a-z]|$)');

// 결과: { ok: true, nick, key } 또는 { ok: false, kind, msg }  (중복·인증 아이디는 서버가 봐요)
export function checkNick(raw){
  const t = nickTrim(raw);
  const no = kind => ({ ok: false, kind, msg: NICK_MSG[kind] || NICK_MSG.bad });
  if (!t) return no('empty');
  const len = [...t].length;
  if (len < ACCOUNT.nickMin) return no('short');
  if (len > ACCOUNT.nickMax) return no('long');
  if (!/^[가-힣A-Za-z0-9_]+$/.test(t) || /^_+$/.test(t)) return no('chars');
  if ((t.match(/[0-9]/g) || []).length > ACCOUNT.nickDigits) return no('digits');
  const k = t.toLowerCase(), n = k.replace(/[^0-9a-z가-힣]/g, ''), low = k.replace(/_/g, ' ');
  if (NICK_WORDS.fake.ko.some(w => n.includes(w)) || NICK_WORDS.fake.en.some(w => latinRe(w).test(low))) return no('fake');
  if (NICK_WORDS.apps.ko.some(w => n.includes(w)) || NICK_WORDS.apps.en.some(w => latinRe(w).test(low))) return no('contact');
  if (NICK_BAD.some(w => n.includes(w))) return no('bad');
  if (NICK_WORDS.meet.ko.some(w => n.includes(w)) || NICK_WORDS.meet.re.some(r => new RegExp(r).test(n))) return no('meet');
  const c = checkChat(t);
  if (!c.ok) return no(['number', 'tag', 'link'].includes(c.kind) ? 'contact' : c.kind);
  return { ok: true, nick: t, key: k };
}

// 비밀번호: 6자 이상 (글자 종류는 자유)
export const checkPw = pw => String(pw || '').length >= ACCOUNT.pwMin;

/* ---------- 가짜 이메일 주소 (Supabase Auth 로그인용 · 화면에는 절대 안 보여요) ----------
   u + sha256(닉네임 열쇠) 앞 32자 — 서버(acct_local)도 같은 식이에요 */
const prime = n => { for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
const PRIMES = []; for (let n = 2; PRIMES.length < 64; n++) if (prime(n)) PRIMES.push(n);
const frac32 = x => Math.floor((x - Math.floor(x)) * 0x100000000) >>> 0;
const K256 = new Uint32Array(PRIMES.map(p => frac32(Math.cbrt(p))));
const H256 = PRIMES.slice(0, 8).map(p => frac32(Math.sqrt(p)));
export function sha256hex(str){
  const bytes = new TextEncoder().encode(String(str));
  const l = bytes.length, words = new Uint32Array(((l + 9 + 63) >> 6) << 4);
  for (let i = 0; i < l; i++) words[i >> 2] |= bytes[i] << (24 - (i & 3) * 8);
  words[l >> 2] |= 0x80 << (24 - (l & 3) * 8);
  words[words.length - 1] = l * 8;
  const h = H256.slice(), w = new Uint32Array(64);
  for (let j = 0; j < words.length; j += 16) {
    for (let i = 0; i < 16; i++) w[i] = words[j + i];
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      w[i] = (w[i - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3)) + w[i - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0;
      const t2 = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
  }
  return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
export const acctLocal = nick => 'u' + sha256hex(nickKey(nick)).slice(0, 32);
export const acctEmail = (nick, domain) => acctLocal(nick) + '@' + (String(domain || '').trim() || ACCOUNT.emailDomain);
