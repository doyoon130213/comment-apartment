/* 💬 동네 수다 안전 규칙 — 금지어 목록은 이 파일 한 곳에서만 늘려요.
   · 브라우저(보내기 전)와 서버(Supabase 함수 chat_check, 이쪽이 기준)가 같은 목록으로 검사해요.
   · 목록을 고친 뒤에는:  npm run sql  → supabase/schema.sql 이 새로 만들어져요
     → Supabase SQL 창에 schema.sql 을 통째로 다시 붙여넣기 (글·방·인증 기록은 안 지워져요)
   · 관리자 화면(?admin)에서 넣은 금지어는 서버에만 있어요 (이 파일엔 안 생겨요)

   검사 순서
   1) 숫자: 숫자 6개 이상 연달아 · 글 전체에 숫자 9개 이상 · 한글 숫자(공일공…) 7개 이상 → 전화번호·숫자 나열
   2) @ (태그) · 링크·도메인 (http, www, ○○.com …)
   3) 단어: 띄어쓰기·특수문자·숫자를 끼워 넣어도, 글자 일부를 초성으로 바꿔도 (ㅅ발, 카ㅌ) 잡아요
   4) 초성만 쓴 말 (ㅅㅂ, ㅋㅌ …) · 짧은 영어 낱말 (dm, line …) */

// 채팅 숫자 규칙 (서버도 같은 값 — schema.sql 은 npm run sql 로 맞춰져요)
export const CHAT = {
  maxLen: 80,        // 한 줄 최대 글자 수
  gapSec: 10,        // 몇 초에 1번
  perDay: 100,       // 하루 최대 (한국 시간 자정 기준)
  keepHours: 24,     // 메시지가 지워지는 시간
  quiet: [0, 7],     // 쉬는 시간 (한국 시간 0시 ~ 7시)
  hideAt: 3,         // 서로 다른 인증 주민 3명이 신고하면 바로 숨김
  banHours: 24,      // 숨김 당한 사람은 24시간 채팅 금지
  strikes: 3         // 신고로 3번 숨김 당하면 영구 금지
};

// 걸렸을 때 안내 (kind별)
const SAFE = '안전을 위해 연락처·만남 얘기는 못 보내요';
export const BLOCK_MSG = {
  number: SAFE, tag: SAFE, link: SAFE, contact: SAFE, meet: SAFE,
  bad: '나쁜 말은 못 보내요 · 고운 말로 써 주세요 🙂',
  harm: '힘든 일이 있으면 가까운 어른이나 청소년 상담 1388에 이야기해 주세요 💛',
  empty: '할 말을 써 주세요',
  long: '한 줄에 ' + CHAT.maxLen + '자까지 쓸 수 있어요'
};

/* ---------- 금지어 ----------
   · 한글·영어 소문자·숫자만 써요 (띄어쓰기 없이). 검사할 때 글에서 띄어쓰기·특수문자·모음 낱자(ㅏ ㅣ …)를 빼고 비교해요
   · 두 글자 이상 한글 낱말은 앞 글자를 초성으로 바꾼 것도 잡아요 (시발 → ㅅ발, 카톡 → ㅋ톡). 초성만 쓴 것(ㅅㅂ)은 CHOSUNG에 따로 적어요
     ('개ㄱㅇㅇ'(개귀여워)처럼 첫 글자만 그대로 두는 줄임말은 흔해서, 첫 글자 말고 다른 글자가 하나는 그대로 있어야 해요)
   · 흔한 말과 겹치는 낱말은 빼 두었어요 (예: 새끼 고양이, 보지 마, 화면이 꺼져, 시바견, 텔레비전, 온라인으로, 오카리나) */
export const WORDS = {
  // 연락처 · 다른 앱 · 아이디 주고받기 · 친구 추가
  contact: [
    '카톡', '카카오톡', '카카오', '톡아이디', '톡아디', '갠톡', '개인톡', '오픈채팅', '오픈톡', '오픈챗', '오챗', '단톡방',
    '라인아이디', '라인아디', '라인친추', '라인친구', '디코', '디스코드', '디엠', '인스타디엠', '인스타아이디', '인스타아디',
    '인스타계정', '인스타주소', '인스타알려', '인스타맞팔', '인스타팔로우', '인스타친추', '인스타로와', '인스타로연락',
    '페메', '페북', '페이스북', '텔레그램', '틱톡아이디', '틱톡계정', '스냅챗', '위챗', '왓츠앱', '제페토', '로블친추', '로블록스친추',
    '전번', '전화번호', '폰번', '폰번호', '번호줘', '번호알려', '번호좀', '번호교환', '연락처', '연락해', '연락줘', '연락할게', '연락하자',
    '문자해', '문자줘', '문자보내', '전화해', '전화줘', '전화할게', '전화하자', '통화하', '영통', '페이스톡', '보이스톡',
    '아이디알려', '아이디줘', '아이디뭐', '아디알려', '아디줘', '아디뭐', '계정알려', '계정줘', '계정뭐', '닉네임알려', '닉알려',
    '친추', '친구추가', '맞팔', '선팔', '팔로우해', '팔로우하', '팔로해', '팔로하', 'dm줘', 'dm보내', 'dm해',
    '귓속말', '귓말', '따로얘기', '따로대화', '따로연락', '개인적으로연락', '비밀대화', '둘이서만',
    '이메일', '메일주소', '지메일', '네이버메일', '닷컴', '쩜컴', '점컴', '닷넷', '쩜넷', 'dotcom', 'dotnet'
  ],
  // 만남 · 사는 곳 · 나이 · 학교 · 사진
  meet: [
    '만나자', '만날래', '만날까', '만나실', '만나볼', '실제로만나', '직접만나', '따로만나', '밖에서만나', '현실에서만나', '오프라인',
    '오프에서만나', '오프로만나', '만남',
    '어디살아', '어디사는', '어디살', '어디사세', '어디사니', '어디사냐', '어디사심', '사는곳', '사는동네', '사는지역', '사는데어디',
    '무슨동네', '어느동네', '동네어디', '집어디', '집주소', '집이어디', '주소가어디', '주소알려', '주소줘', '우리집주소',
    '몇살', '나이가', '나이몇', '나이알려', '몇년생', '몇년도생', '몇학년', '무슨학교', '어느학교', '학교어디', '어디학교',
    '학교이름', '학교알려', '무슨중', '무슨초', '무슨고', '어디중', '어디초', '어디고등', '몇반', '무슨반',
    '사진보내', '사진줘', '사진보여', '셀카', '얼굴보여', '얼굴공개', '얼공', '얼굴사진', '몸사진', '데리러'
  ],
  // 자해 · 자살 (상담 안내가 떠요)
  harm: ['자살', '자해', '죽고싶', '살기싫', '뛰어내릴'],
  // 욕설 · 비하 · 성적인 말
  bad: [
    '시발', '씨발', '씨빨', '시빨', '씨바', '씨팔', '시팔', '씨벌', '시벌', '쌍욕', '씹새', '씹년', '병신', '븅신', '빙신', '병쉰', '등신',
    '개새', '개새끼', '쌔끼', '새끼야', '새끼들아', '니새끼', '저새끼', '그새끼야', '개색', '좆', '좃', '존나', '졸라', '존내', '개같', '개좆',
    '지랄', '염병', '엠창', '앰창', '느금', '니애미', '니애비', '니엄마', '니어미', '애미없', '애비없', '패드립', '닥쳐', '꺼져라', '닥치고꺼져',
    '미친놈', '미친년', '미친새', '또라이', '돌아이', '찐따', '멍청이', '호로새끼', '호로자식', '후레자식', '개년', '썅', '쌍년', '썅년', '개놈',
    '뒤져', '디져', '뒈져', '죽어라', '죽을래', '죽여', '쓰레기새', '애자', '앰생', '니미', '니기미', '개돼지',
    '섹스', '쎅스', '섹수', '야동', '야사', '야짤', '포르노', '자위', '성관계', '강간', '몸매', '변태', '알몸', '옷벗', '벗은사진',
    '가슴만져', '가슴보여', '엉덩이만져', '만져줘', '만지고싶', '꼬추',
    '급식충', '맘충', '한남충', '김치녀', '틀딱', '짱깨', '쪽바리', '흑형',
    'fuck', 'fck', 'fuk', 'shit', 'bitch', 'btch', 'sex', 'porn', 'dick', 'pussy', 'asshole', 'nude', 'boobs', 'penis', 'nigger', 'nigga', 'retard'
  ]
};

// 금지어가 들어 있지만 괜찮은 낱말 (검사 전에 빼요 · 다듬은 글 기준: 띄어쓰기 없이)
export const EXCEPT = ['시발점', '시발역', '디코딩', '디코더'];

// 초성만 쓴 말 (초성끼리 붙어 있을 때만 · 예: 'ㅋㅋㅅㅂ'). 'ㄱㅅ'(감사)·'ㅈㅂ'(제발)처럼 흔한 줄임말과 겹치는 건 빼요
export const CHOSUNG = {
  contact: ['ㅋㅌ', 'ㄷㅋ', 'ㄷㅅㅋㄷ', 'ㅇㅍㅊㅌ', 'ㅈㅎㅂㅎ'],
  meet: ['ㅁㄴㅈ', 'ㅁㄴㄹ', 'ㅇㄷㅅㅇ', 'ㅇㄷㅅㄴ'],
  bad: ['ㅅㅂ', 'ㅆㅂ', 'ㅂㅅ', 'ㅄ', 'ㅈㄹ', 'ㅅㄲ', 'ㄲㅈ', 'ㄷㅊ', 'ㅈㄴ', 'ㄴㄱㅁ', 'ㅅㅅ', 'ㅈㄲ']
};

// 짧은 영어 낱말 (앞뒤가 영어 글자가 아닐 때만 · 예: 'dm 줘'는 잡고 'admin'은 안 잡아요)
export const LATIN = {
  contact: ['dm', 'line', 'kakao', 'kakaotalk', 'ktalk', 'discord', 'insta', 'instagram', 'telegram', 'snapchat', 'wechat', 'whatsapp', 'tiktok', 'facebook', 'fb', 'email', 'gmail', 'zepeto'],
  bad: ['wtf', 'stfu', 'kys', 'fk']
};

/* ---------- 글자 다듬기 (서버 chat_norm 과 똑같이) ---------- */
// 전각·동그라미 숫자·전각 영어 → 보통 글자
const FW_FROM = '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ①②③④⑤⑥⑦⑧⑨⓪❶❷❸❹❺❻❼❽❾';
const FW_TO = '0123456789abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz1234567890123456789';
const KO_NUM_FROM = '공영일이삼사오육륙칠팔구', KO_NUM_TO = '001234566789';
export const NORM = { FW_FROM, FW_TO, KO_NUM_FROM, KO_NUM_TO };
const trans = (s, from, to) => { const F = [...from], T = [...to]; const m = new Map(F.map((c, i) => [c, T[i] ?? ''])); return [...s].map(c => m.has(c) ? m.get(c) : c).join(''); };

// 한 줄로 (줄바꿈·탭 → 띄어쓰기) + 앞뒤 공백 정리
export const oneLine = t => String(t ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[​-‏⁠﻿]/g, '').trim();
// low = 소문자 + 띄어쓰기 한 칸으로 (링크·영어 낱말 검사용)
export const lowOf = t => trans(oneLine(t), FW_FROM, FW_TO).toLowerCase().replace(/\s+/g, ' ');
// n = 한글·초성·영어 소문자·숫자만 (띄어쓰기·특수문자·모음 낱자 빼고)
export const normOf = t => lowOf(t).replace(/[^0-9a-z가-힣ㄱ-ㅎ]/g, '');

/* ---------- 낱말 → 검사식 ---------- */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const isSyl = c => c >= '가' && c <= '힣';
export const choOf = c => CHO[Math.floor((c.charCodeAt(0) - 0xac00) / 588)];
// 한글 두 글자 이상이면: 첫 글자 말고 한 글자는 그대로, 나머지는 그 글자나 초성 (시발 → (시|ㅅ)발, 개새끼 → (개|ㄱ)새(끼|ㄲ)|(개|ㄱ)(새|ㅅ)끼)
// loose(연락처·만남): 첫 글자만 그대로 둔 것도 잡아요 (카ㅌ, 만ㄴㅈ) — 안전이 먼저라서
export function wordPattern(w, loose = false){
  const cs = [...w], syl = cs.map(isSyl);
  const first = syl.indexOf(true);
  if (syl.filter(Boolean).length < 2) return cs.join('');
  const mix = c => isSyl(c) ? '(' + c + '|' + choOf(c) + ')' : c;
  const alts = [];
  cs.forEach((c, i) => { if (syl[i] && (i > first || loose)) alts.push(cs.map((d, j) => j === i ? d : mix(d)).join('')); });
  return '(' + alts.join('|') + ')';
}

/* 서버와 같이 쓰는 목록: { kind, target, word, re }
   target 'n' = 다듬은 글(n)과 숫자 뺀 글(l)에서 · 'low' = 소문자 글에서 · 'jamo' = 초성끼리 붙은 덩어리에서 (re 없이 그대로 찾기) */
export const KIND_ORDER = ['contact', 'meet', 'harm', 'bad'];
export function ruleList(){
  const out = [];
  KIND_ORDER.forEach(kind => {
    (WORDS[kind] || []).forEach(w => out.push({ kind, target: 'n', word: w, re: wordPattern(w, kind === 'contact' || kind === 'meet') }));
    (CHOSUNG[kind] || []).forEach(w => out.push({ kind, target: 'jamo', word: w, re: null }));
    (LATIN[kind] || []).forEach(w => out.push({ kind, target: 'low', word: w, re: '(^|[^a-z])' + w + '([^a-z]|$)' }));
  });
  return out;
}
// 숫자·태그·링크 (서버도 같은 식)
export const PAT = {
  run6: '[0-9]{6,}',
  koRun7: '[0-9]{7,}',
  digits: 9,          // 글 전체 숫자 개수 (이만큼 넘으면 막아요)
  at: '[@＠﹫]',
  link: '[a-z0-9-]+ ?[.。．] ?(com|net|org|kr|io|me|ly|gg|co|xyz|link|site|app|shop|tv|be|gl|to|cc|im|so|page|store|kakao)([^a-z]|$)',
  web: '(http|www)',
  rude: '(ㅗ|🖕)',
  age: '[0-9]{1,2}(살|년생)',
  school: '[가-힣]{2,}(초등학교|중학교|고등학교|여중|여고|남중|남고)'
};

/* ---------- 검사 ---------- */
let compiled = null;
function compile(){
  if (compiled) return compiled;
  compiled = ruleList().map(r => ({ ...r, rx: r.re ? new RegExp(r.re) : null }));
  return compiled;
}
// 결과: { ok: true } 또는 { ok: false, kind, msg }
export function checkChat(raw){
  const t = oneLine(raw);
  const no = kind => ({ ok: false, kind, msg: BLOCK_MSG[kind] || BLOCK_MSG.contact });
  if (!t) return no('empty');
  if ([...t].length > CHAT.maxLen) return no('long');
  const low = lowOf(t), n = EXCEPT.reduce((a, w) => a.split(w).join(''), normOf(t)), l = n.replace(/[0-9]/g, ''), k = trans(n, KO_NUM_FROM, KO_NUM_TO);
  if (new RegExp(PAT.run6).test(n) || (n.match(/[0-9]/g) || []).length >= PAT.digits || new RegExp(PAT.koRun7).test(k)) return no('number');
  if (new RegExp(PAT.at).test(t)) return no('tag');
  if (new RegExp(PAT.link).test(low) || new RegExp(PAT.web).test(n)) return no('link');
  if (new RegExp(PAT.rude, 'u').test(t)) return no('bad');
  if (new RegExp(PAT.age).test(n) || new RegExp(PAT.school).test(low)) return no('meet');
  const runs = n.match(/[ㄱ-ㅎ]+/g) || [];
  for (const r of compile()) {
    if (r.target === 'n' && (r.rx.test(n) || r.rx.test(l))) return no(r.kind);
    if (r.target === 'low' && r.rx.test(low)) return no(r.kind);
    if (r.target === 'jamo' && runs.some(x => x.includes(r.word))) return no(r.kind);
  }
  return { ok: true, text: t };
}
