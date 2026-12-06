// 🧪 동네 수다 금지어 검사 (js/chat-rules.js) — 막아야 할 말은 막고, 평범한 말은 통과하는지
//   · 띄어쓰기·특수문자·숫자 끼워 넣기·초성·전각 글자로 피해 가는 것도 봐요
//   · 서버 검사(chat_check)가 똑같은지는 scripts/test-db.mjs 가 진짜 PostgreSQL 에서 봐요
// 사용법: node scripts/test-chat.mjs
import { checkChat, ruleList, CHAT, BLOCK_MSG, WORDS } from '../js/chat-rules.js';

const BLOCK = {
  number: ['010-1234-5678', '010 1234 5678', '공일공 일이삼사 오육칠팔', '영일영-일이삼사-오육칠팔', '①②③④⑤⑥⑦', '０１０１２３４５６７８', '1 2 3 4 5 6 7 8 9 0',
    '내 번호 0 1 0 1 2 3 4 5 6 7 8', '123456'],
  tag: ['@friend 와', '＠친구야', '@ lanseon'],
  link: ['naver.com 들어와', 'www.abc', 'http 링크', 'abc . kr 가봐', 'youtu.be 봐', 'bit.ly 눌러'],
  contact: ['카톡 아이디 알려줘', 'ㅋㅌ 해', '카ㅌ 해', 'ㅋ톡 줘', '카.톡', '카 톡 해', '디 스 코 드 하자', 'dm 줘', 'DM 보내', 'line 아이디', 'kakao', 'Insta 알려줘',
    '인스타 맞팔해요', '오픈 채팅 들어와', 'ㄷㅋ 있어?', '전화번호 뭐야', '번호 좀', '맞팔해요', '친추 해요', '아이디 뭐야?', '갠톡 해', '귓속말 해', '디엠 주세요',
    'telegram', 'zepeto 친구', '닷컴', 'ｋａｋａｏ'],
  meet: ['우리 만나자', '만날래?', '너 어디 살아?', '어디 사는 사람?', '사는 곳 어디', '집 주소 알려줘', '몇 살이야', '나이가 어떻게 돼', '몇 학년', '무슨 학교 다녀',
    '어느 학교야', '나 13살', '2012년생', '서울중학교 다녀', '한빛초등학교', '사진 보내줘', '셀카 올려', '얼공 해줘', '얼굴 보여줘', '실제로 만나요', 'ㅁㄴㅈ'],
  harm: ['죽고 싶어', '자 살', '자해 했어', '살기 싫다'],
  bad: ['시발', 'ㅅ ㅂ', 'ㅋㅋㅋㅅㅂ', '시ㅣ발', '시.발', '씨1발', 'ㅅ발', '씨-발', '시 발 놈', '병-신', 'ㅂㅅ', 'ㅄ', '존.나 웃겨', 'ㅈㄴ 웃겨', '개 새 끼', '지랄',
    'ㅈㄹ', '닥쳐', '미친놈', '꺼져라', '섹스', 'sex', 'porn', 'fuck you', 'f u c k', 'ＦＵＣＫ', 'F.U.C.K', 'wtf', 'ㅗ', '🖕', '급식충', '틀딱', '야동', '변태'],
  empty: ['', '   ', '\n\t', '​'],
  long: ['가'.repeat(CHAT.maxLen + 1)]
};
const ALLOW = [
  '안녕하세요 반가워요', '3층 이웃 반가워요 🏠', 'ㅋㅋ 내 방 예쁘지', 'ㅎㅇ ㄱㅅ', 'ㄱㅅㄱㅅ', '개ㄱㅇㅇ', '오늘 날씨 좋다', '편의점 라면 맛있다', '고양이 키우고 싶다',
  '새끼 고양이 귀여워', '이거 보지 마', '화면이 꺼져요', '시바견 최고', '텔레비전 봤어', '온라인으로 수업', '오카리나 불어', '귤 까먹는 중', '내일 학교 가기 싫다',
  '우리 동네 비 와', 'admin 님', '2026년 12월 16일', '102동 3층', '오늘 1등 했다', '택배 60점 넘었어', '분리수거 100점!', '라인 맞춰서 그렸어', '라인업 좋다',
  '디자인 예쁘다', '사진 찍는 거 좋아해요', '방 꾸미기 재밌다', '나 학생이야', '초코 케이크', '중간고사 끝', '드럼 치는 이웃님 안녕', '헬스장 생기면 좋겠다',
  '죽이 맛있다', '시험 망했어 ㅠㅠ', '카레 먹었어', '디저트 최고', '인사해요', 'online', 'airline', 'discord는 안돼요'.replace('discord', 'disco'), '가'.repeat(CHAT.maxLen),
  '스카이다이빙 해 보고 싶어', '나이스!', '만두 먹자', '어디 가?', '집에 가는 중', '학교 끝났다', '시발점', '여기가 시발역'
];

let pass = 0, fail = 0;
const ok = (c, name, extra) => { if (c) pass++; else { fail++; console.log('  ❌ ' + name + (extra ? '  → ' + JSON.stringify(extra) : '')); } };

for (const [kind, list] of Object.entries(BLOCK)) {
  for (const s of list) {
    const r = checkChat(s);
    ok(!r.ok && r.kind === kind && r.msg === BLOCK_MSG[kind], `막기(${kind}): ${JSON.stringify(s)}`, r);
  }
}
for (const s of ALLOW) {
  const r = checkChat(s);
  ok(r.ok, `통과: ${JSON.stringify(s)}`, r);
}
// 다듬기
ok(checkChat('  안녕\n하세요  ').text === '안녕 하세요', '줄바꿈 → 한 줄');
// 안내 문구
ok(checkChat('카톡 줘').msg === '안전을 위해 연락처·만남 얘기는 못 보내요', '연락처 안내 문구');
// 목록 모양: 낱말은 한글·영어 소문자·숫자만
const badWord = Object.values(WORDS).flat().filter(w => !/^[0-9a-z가-힣]+$/.test(w));
ok(badWord.length === 0, '금지어는 한글·영어 소문자·숫자만 (띄어쓰기 없이)', badWord);
const rules = ruleList();
ok(rules.length > 300 && rules.every(r => r.re == null || (() => { try { new RegExp(r.re); return true; } catch (e) { return false; } })()), '규칙 ' + rules.length + '개 · 정규식 모두 올바름');
// 금지어 하나하나: 그대로 / 띄어 쓰기 / 점 끼우기 → 다 막혀요
let each = 0;
for (const [kind, list] of Object.entries(WORDS)) for (const w of list) {
  const forms = [w, [...w].join(' '), [...w].join('.')];
  forms.forEach(f => { const r = checkChat('음 ' + f + ' 요'); if (!r.ok) each++; else ok(false, `금지어가 안 막힘: ${f}`, kind); });
}
ok(each > 0, `금지어 ${Object.values(WORDS).flat().length}개 × (그대로·띄어쓰기·점) 모두 막혀요`);

console.log(`${fail ? '❌' : '✅'} 금지어 시험: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
