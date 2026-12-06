// 🧪 간단 계정 규칙 (js/account-rules.js) 시험 — 닉네임 검사 · 가짜 주소 · 캐릭터
//   서버(nick_check)와 똑같은지는 scripts/test-db.mjs 가 진짜 PostgreSQL 로 봐요
// 사용법: node scripts/test-account.mjs
import { createHash } from 'node:crypto';
import { checkNick, checkPw, nickKey, acctLocal, acctEmail, sha256hex, avatarOk, ANIMALS, AVATAR_COLORS, ACCOUNT, NICK_MSG, REPORT_REASONS } from '../js/account-rules.js';
import { COLOR_NAMES } from '../js/room-style.js';

let pass = 0, fail = 0;
function ok(cond, name, extra){
  if (cond) pass++;
  else { fail++; console.log('  ❌ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
const kind = n => { const r = checkNick(n); return r.ok ? 'ok' : r.kind; };

// 1) 막아야 하는 닉네임
const BLOCK = {
  empty: ['', '   '],
  short: ['가', 'a', '_'],
  long: ['가나다라마바사아자차카타파', 'abcdefghijklm'],
  chars: ['하늘 고양이', 'sky-cat', 'sky.cat', '고양이!', '😀고양이', 'こんにちは', 'Ｋａｋａｏ', '___', '하늘​고양이', 'ㅋㅋㅋ', 'ㅅㅂ', '０１０'],
  digits: ['민지2010', '010', '고양이123', 'a1b2c3'],
  fake: ['관리자', '관리사무소', '관리소장', '운영자', '운영진이야', '공식계정', '공지봇', '랜선지기', 'lanseon', 'LanSeon_fan', '어드민', '경비원', '동대표',
    '입주자대표님', 'admin', 'ADMIN', 'admin_kim', 'kim_admin', '고양이admin', 'staff', 'official_', 'system', 'mod', 'GM', 'gm_jin', 'dev', 'help_me', '고객센터', '매니저'],
  contact: ['카톡', '카톡친구', '카카오프렌즈', '인스타', '인스타하자', '틱톡커', '디코', '디스코드', '제페토', '로블록스', 'kakao', 'kakao_99', 'insta_love', 'instagram',
    'tiktok', 'discord', 'roblox', 'zepeto', 'line', 'line_me', 'dm', 'dm_me', 'ig', 'fb', 'yt', 'snap', '디코딩', 'gmail'],
  meet: ['3살', '중2', '초6', '고1토끼', '서울중학생', '중딩', '초등고양이', '여고생', '6학년', '만나자'],
  bad: ['시발', '씨발놈', '병신', 'fuck', 'sex', '시발점', '시발역', '디코더'],
  harm: ['죽고싶다', '자살']
};
for (const [k, list] of Object.entries(BLOCK)) for (const n of list) {
  const got = kind(n);
  // 디코딩·디코더: '디코'(다른 앱) 가 먼저 걸려요 · 시발역 등은 bad
  const want = n === '디코딩' || n === '디코더' ? 'contact' : k;
  ok(got === want, `막기(${k}): ${JSON.stringify(n)}`, got);
}
// 2) 통과해야 하는 닉네임 (비슷하지만 괜찮은 것)
const ALLOW = ['하늘고양이', 'SkyCat', 'sky_cat', '고양이99', '민지10', '토끼좋아', 'badminton', 'blueline', 'online', 'magma', 'model', '남고양이', '고등어', '집중', '중력', '초코', '최고', 'devil', 'helper',
  'instant', 'snapback', 'fbi', 'pig', 'Admln', '구름_토끼', '별빛', 'abc', '가나', '바보', '똥강아지', '라면왕', '드럼치는곰', '_a_'];
for (const n of ALLOW) ok(kind(n) === 'ok', '통과: ' + JSON.stringify(n), kind(n));
ok(checkNick('  하늘고양이  ').nick === '하늘고양이', '앞뒤 띄어쓰기는 빼요');
ok(checkNick('SkyCat').key === 'skycat' && nickKey('SKYCAT') === 'skycat', '중복 검사 열쇠 = 소문자');
ok(checkNick('하늘고양이'.normalize('NFD')).nick === '하늘고양이', '조합형 한글도 완성형으로 (NFC)');
ok(Object.values(BLOCK).flat().every(n => { const r = checkNick(n); return r.ok || (typeof r.msg === 'string' && r.msg.length > 3); }), '걸리면 안내 문구가 있어요');
ok(Object.keys(NICK_MSG).every(k => /[가-힣]/.test(NICK_MSG[k])), '안내 문구는 한국어');

// 3) 비밀번호
ok(!checkPw('') && !checkPw('12345') && checkPw('123456') && checkPw('비밀번호여섯'), '비밀번호 ' + ACCOUNT.pwMin + '자 이상');

// 4) 가짜 주소: sha256 = node crypto · 모양 · 대소문자
const S = ['', 'a', 'abc', '하늘고양이', 'skycat', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), '가'.repeat(40), '😀'];
for (const s of S) ok(sha256hex(s) === createHash('sha256').update(s, 'utf8').digest('hex'), 'sha256 = node crypto: ' + JSON.stringify(s.slice(0, 10)) + ' (' + s.length + ')');
ok(/^u[0-9a-f]{32}$/.test(acctLocal('하늘고양이')), '주소 앞부분 = u + 32자 (닉네임이 안 보여요)');
ok(acctLocal('SkyCat') === acctLocal('skycat') && acctLocal(' skycat ') === acctLocal('skycat'), '대소문자·띄어쓰기 상관없이 같은 주소');
ok(acctLocal('하늘고양이') !== acctLocal('구름고양이'), '닉네임이 다르면 주소도 달라요');
ok(acctEmail('하늘고양이') === acctLocal('하늘고양이') + '@users.lanseon.invalid' && acctEmail('a', 'example.org').endsWith('@example.org'), '기본 도메인 .invalid (설정으로 바꿀 수 있어요)');

// 5) 캐릭터: 동물 8종 · 색은 팔레트 안
ok(ANIMALS.length === 8 && new Set(ANIMALS.map(a => a[0])).size === 8, '동물 8종');
ok(AVATAR_COLORS.every(c => COLOR_NAMES[c]), '캐릭터 색은 꾸미기 팔레트(2단계 팔레트) 안에서', AVATAR_COLORS.filter(c => !COLOR_NAMES[c]));
ok(avatarOk('cat', 'orange') && !avatarOk('mouse', 'orange') && !avatarOk('cat', '#ff0000'), '캐릭터 모양 검사');
ok(REPORT_REASONS.length >= 2 && REPORT_REASONS.every(r => /^[a-z]+$/.test(r[0]) && /[가-힣]/.test(r[1])), '신고 이유는 고르기만');

console.log(`${fail ? '❌' : '✅'} 계정 규칙 시험: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
