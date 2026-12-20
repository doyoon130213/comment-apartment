/* 🏠 랜선아파트 공통 도구 — index.html(앱 화면)과 reel.html(릴스 장면)이 같이 써요.
   주민 명단 한 줄 읽기 + 직업·취미 글자 → 이모지 사전. 사전을 고치면 두 화면에 함께 반영돼요.
   (일반 <script>라서 더블클릭(file://)으로 연 index.html에서도 동작해요) */
(function(){
'use strict';
const lower = s => String(s || '').toLowerCase();
const pad2 = n => String(n).padStart(2, '0');
const idNorm = s => lower(s).trim().replace(/^@+/, '').replace(/\s+/g, '');
const readList = v => typeof v === 'string' ? v : Array.isArray(v) ? v.join('\n') : '';
function hash(str){ let h = 2166136261; for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
// 같은 아이디면 언제나 같은 순서로 나오는 주사위
function rng(seed){
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ================= 주민 명단 한 줄 읽기 =================
   한 줄 = 인스타아이디 / 직업 / 취미 / 친구태그 수 / 입주일(YYYY-MM-DD)
   (태그 수·입주일은 없어도 돼요) */
const DATE_RE = /^(\d{4})[-.](\d{1,2})[-.](\d{1,2})\.?$/;
const TAG_RE = /^\+?(\d{1,5})\s*(?:명|개|회)?$/;
function splitFields(s){
  if (s.includes('\t')) return s.split(/\t+/);
  if (/[|｜]/.test(s)) return s.split(/\s*[|｜]\s*/);
  const spaced = s.match(/\s[\/／]\s/g);
  if (spaced && spaced.length >= 2) return s.split(/\s[\/／](?=\s)/);   // "디자이너/작가" 처럼 붙여 쓴 / 는 그대로 두기 · "아이디 /  / 취미"처럼 빈 칸도 한 칸으로
  if (/[\/／]/.test(s)) return s.split(/\s*[\/／]\s*/);
  if (/[,，]/.test(s)) return s.split(/\s*[,，]\s*/);
  if (/[·ㆍ・]/.test(s)) return s.split(/\s*[·ㆍ・]\s*/);
  if (/\s-\s/.test(s)) return s.split(/\s+-\s+/);
  return null;
}
function parseLine(raw){
  let s = String(raw || '').replace(/[ 　]/g, ' ').trim();
  if (!s || s.startsWith('#') || s.startsWith('//')) return null;
  s = s.replace(/^(?:[-*•]|\d{1,3}[.)])\s+/, '');
  let parts = splitFields(s);
  const byWords = !parts;
  if (byWords) parts = s.split(/\s+/);
  parts = parts.map(p => p.trim());
  const id = (parts.shift() || '').replace(/^@+/, '').replace(/\s+/g, '').slice(0, 40);
  if (!id) return null;
  while (parts.length && !parts[parts.length - 1]) parts.pop();
  let date = '', tags = 0, m;
  if (parts.length && (m = DATE_RE.exec(parts[parts.length - 1]))) { parts.pop(); date = m[1] + '-' + pad2(m[2]) + '-' + pad2(m[3]); }
  if (parts.length && (m = TAG_RE.exec(parts[parts.length - 1]))) { parts.pop(); tags = +m[1]; }
  return { id, job: parts[0] || '', hobby: parts.slice(1).filter(Boolean).join(byWords ? ' ' : ', '), tags, date };
}

/* ================= 이모지 사전 (긴 단어부터 맞춰요) ================= */
// [이모지, '키워드|키워드', 흔한직업?]  — 흔한 직업(학생·회사원 등)은 더 구체적인 단어가 있으면 뒤로 밀려요
const JOB_DICT = [
  ['🦷','치과|치위생'],['🐾','수의|동물병원|펫시터|애견|훈련사|트리머|사육사'],['💊','약사|약국|제약'],
  ['💉','간호|조무사|nurse'],['🩺','의사|한의사|의대|전문의|레지던트|병원|의료|물리치료|방사선|임상|doctor'],
  ['🔬','연구|과학자|실험|바이오|화학|scientist|researcher'],['🎮','게이머|게임|e스포츠|이스포츠|gamer'],
  ['🤖','인공지능|머신러닝|딥러닝|로봇|ai'],['📊','데이터|통계|애널리스트|analyst|data'],
  ['💻','개발|프로그래머|코딩|코더|엔지니어|백엔드|프론트|퍼블리셔|소프트웨어|it|developer|engineer|dev|sw'],
  ['✂️','헤어|미용|바버|이발|hair'],['💅','네일|메이크업|뷰티|피부|에스테틱|속눈썹|화장품|beauty'],
  ['👗','패션|모델|스타일리스트|의류|옷가게|쇼핑몰|fashion|model'],['🖍️','웹툰|만화|애니메이터|캐릭터'],
  ['🎨','디자|일러스트|화가|미술|예술|그림|아티스트|페인터|ux|ui|designer|artist'],['📷','사진|포토|photographer'],
  ['📰','기자|언론|신문|journalist'],['📖','사서|도서관|출판|작가|소설|시인|에디터|카피라이터|writer|author'],
  ['🎬','감독|영상|편집|촬영|연출|방송|피디|pd'],['📹','유튜버|크리에이터|스트리머|인플루언서|틱톡|bj|creator|youtuber|influencer'],
  ['🥁','드러머|drummer'],['🎸','기타리스트|베이시스트|guitarist'],['🎻','바이올리니스트|첼리스트|violinist'],
  ['🎤','가수|아이돌|연예인|셀럽|보컬|래퍼|아나운서|성우|쇼호스트|mc|singer'],['🎹','작곡|뮤지션|음악|피아니스트|연주|밴드|dj|프로듀서|musician'],
  ['🎭','배우|연기|뮤지컬|연극|개그|코미디|actor'],['💃','댄서|안무|무용|발레|dancer'],
  ['🍗','치킨'],['🍕','피자'],['🍣','초밥|스시'],['🥐','제빵|파티시|베이커|빵|제과|baker'],
  ['☕','바리스타|카페|커피|barista'],['🍸','바텐더|소믈리에|bartender'],['🍳','요리|셰프|쉐프|조리|호텔조리|조리과|주방|식당|chef|cook'],
  ['📈','마케|광고|홍보|브랜딩|주식|투자|트레이더|증권|marketer|marketing'],['🏦','은행|회계|세무|경리|재무|금융|보험|banker|accountant'],
  ['⚖️','변호사|법무|판사|검사|법률|노무사|변리사|lawyer'],['🏛️','대통령|국회의원|장관|총리|공무원|주무관|공공기관|공기업|구청|시청|군청'],
  ['🚓','경찰|형사|순경|police'],['🚒','소방|구급|firefighter'],['🎖️','군인|장교|부사관|군무원|해병|해군|육군|공군|병장|상병|일병|이병|soldier'],['🕶️','킬러|용병|요원|스파이|첩보|특수부대|해결사|경호원|보디가드|agent|spy'],
  ['✈️','승무원|파일럿|조종사|항공|공항|pilot'],['🚀','우주|천문'],
  ['🔧','기계|정비|수리|설비|전기|용접|배관|기술자|mechanic'],['🚕','택시'],['🚌','버스'],['🚆','기관사|철도|지하철|역무원'],
  ['🚚','택배|배달|기사|운송|물류|트럭|운전|delivery|driver'],['🏗️','건축|건설|현장|시공|토목|인테리어|목수|architect'],
  ['🌾','농부|농사|농업|귀농|과수원|farmer'],['🎣','어부|선장|어업|수산'],['💐','플로리스트|꽃집|꽃|화훼|florist'],
  ['⚽','축구'],['⚾','야구'],['🏀','농구'],['🎾','테니스'],['⛳','골프'],['🎳','볼링'],['🥋','태권도|유도|합기도|주짓수|가라테|공수도|사범|품새'],
  ['🏋️','트레이너|코치|헬스|필라테스|요가|체육|운동|선수|pt|trainer|coach'],
  ['🌐','번역|통역|translator'],['💬','상담|심리|사회복지|복지사|카운슬러|코칭|counselor'],['🧹','청소|환경미화'],
  ['🏨','호텔|리조트|관광|가이드|여행사'],['🙏','목사|신부|수녀|스님|전도사'],['🏠','공인중개|부동산|중개사'],
  ['🎩','마술|마법'],['📮','우체국|집배원'],['🏺','도예|도자기|도공|공예가'],['🦖','공룡|티라노|랩터|브라키오|트리케라|dinosaur'],
  ['🛒','판매|영업|알바|아르바이트|캐셔|점원|세일즈|sales',1],['🏪','편의점|자영업|가게|마트|점장|매장|사장|소상공',1],
  ['📋','기획|pm|po|planner',1],['🎓','대학생|대학원|교수|박사|석사|연구생|조교|새내기|휴학|졸업|대딩',1],
  ['📝','취준|취업|고시|공시|준비생|임용|수험',1],['🎒','학생|고딩|중딩|초딩|재수|student',1],
  ['📚','선생|교사|쌤|강사|과외|학원|교육|유치원|어린이집|보육|teacher',1],['🍼','육아|아기|주부|살림|전업|엄마|아빠|맘',1],
  ['🛋️','백수|무직|쉬는|휴직|퇴사|은퇴|자유인|한량|백조',1],['🎧','프리랜서|콜센터|음향|사운드|freelancer',1],
  ['💼','회사|직장|사무|대리|과장|부장|차장|사원|인사|총무|경영|컨설|대표|임원|비서|ceo|office|manager',1]
];
const HOB_DICT = [
  ['🪴','식물 집사|식물집사|식집사|식물|화분|가드닝|다육|플랜테리어|원예|텃밭|분재'],['🐈','고양이|냥이|냥|집사|캣|cat'],
  ['🐶','강아지|댕댕|멍멍이|반려견|강쥐|dog'],['🐹','햄스터|햄찌'],['🦔','고슴도치'],['🐰','토끼'],['🐢','거북'],['🦜','앵무'],
  ['🐠','물고기|어항|물생활|열대어|아쿠아'],['🦎','도마뱀|파충류'],['🐾','반려동물|동물|펫'],['🎣','낚시'],
  ['⛺','캠핑|차박|글램핑|백패킹'],['⛰️','등산|산행|트레킹|하이킹|등반'],['🌳','산책|공원|숲|자연|걷기|피크닉'],
  ['🏃','러닝|달리기|조깅|마라톤|런닝|뛰기|러너|running'],['🚴','자전거|라이딩|사이클|싸이클|따릉이'],['🏊','수영|swim'],
  ['🏄','서핑'],['🤿','스쿠버|다이빙|스노클|잠수'],['🧗','클라이밍|암벽|볼더링'],['🏂','스노보드|보드'],['⛷️','스키'],
  ['⛸️','스케이트|피겨'],['🧘','요가|필라테스|명상|스트레칭'],['🏋️','헬스|웨이트|운동|근력|크로스핏|오운완|pt|gym'],
  ['⚽','축구|풋살'],['⚾','야구|직관'],['🏀','농구'],['🏐','배구'],['🎾','테니스'],['🏸','배드민턴'],['🏓','탁구'],
  ['⛳','골프'],['🎳','볼링'],['🥊','복싱|권투|킥복싱|격투'],['🥋','태권도|유도|합기도|주짓수|가라테|공수도|무술|품새'],
  ['🎲','보드게임|보겜|마작|주사위|trpg'],['🧩','퍼즐|큐브|방탈출'],['🧱','레고|조립|프라모델|건담'],['♟️','체스|바둑|장기'],
  ['🎮','게임|컴퓨터 게임|pc 게임|pc게임|공포 게임|동물 섬 게임|동물섬|동물의 숲|동숲|닌텐도|플스|스위치|오버워치|배그|fps|game'],['📚','독서|책|북클럽|소설|웹소설|book'],
  ['✍️','글쓰기|일기|필사|블로그|캘리|시쓰기|글'],['🎬','영화|시네마|movie'],
  ['🍿','넷플릭스|넷플|ott|왓챠|티빙|디즈니|정주행'],['📺','드라마|예능|티비|tv|애니|만화|웹툰|유튜브'],
  ['🎧','음악|플리|노래듣기|노래 듣기|음악 듣기|힙합|kpop|케이팝|팝송|lp|음감|music'],['🎸','기타|베이스|우쿨렐레|밴드'],['🎹','피아노|건반'],
  ['🥁','드럼'],['🎻','바이올린|첼로|비올라'],['🎷','색소폰|섹소폰|재즈'],['🎤','노래|노래방|코노|보컬|랩|가요|sing'],
  ['💃','춤|댄스|발레|클럽|디스코|dance'],['💖','덕질|아이돌|여돌|남돌|보컬로이드|응원봉|콘서트|팬질|최애|입덕|포카'],
  ['🎨','그림|드로잉|미술|수채화|유화|페인팅|색칠|일러스트|스케치|예술|그리기|웹툰 그리기|웹툰그리기|만화 그리기'],['📷','사진|카메라|필름|출사|포토|photo'],
  ['🧶','뜨개|코바늘|자수|퀼트'],['🧵','바느질|재봉|미싱'],['🕯️','향초|캔들|디퓨저|향수'],['🏺','도자기|공예|물레'],
  ['🍳','요리|쿠킹|집밥|레시피|cook'],['🧁','베이킹|쿠키|마카롱|머핀|제과'],['🍞','빵|빵지순례|베이글'],
  ['🍰','디저트|케이크|케잌'],['☕','커피|카페|핸드드립|라떼|coffee'],['🧋','버블티|흑당|밀크티'],['🍵','녹차|홍차|다도|티타임'],
  ['🍗','치킨|치맥'],['🍕','피자'],['🍣','초밥|스시'],['🍢','떡볶이|어묵|분식'],
  ['🍪','간식|과자|먹을 거|먹을거|먹을것|먹거리|군것질|야식|스낵|snack'],['🍜','라면|맛집|먹방|먹기|먹는|미식|마라탕|국밥|냉면|음식|식도락'],['🍦','아이스크림'],['🍫','초콜릿|초코'],
  ['🥗','다이어트|샐러드|식단'],['🍷','와인'],['🍸','칵테일|위스키|하이볼'],['🍺','맥주|술|소주|혼술|막걸리|beer'],
  ['✈️','여행|해외|비행기|트립|travel'],['🌊','바다|해변|물놀이'],['🔭','별 보기|별보기|별|천체|우주|천문'],
  ['🚗','자동차|드라이브|세차'],['🏍️','오토바이|바이크'],['🚆','기차|열차|철도'],['🛍️','쇼핑|아이쇼핑|옷|구경'],
  ['💄','화장|메이크업|뷰티|코스메틱'],['💅','네일'],['👗','패션|코디'],['🧸','인형|말랑이|스퀴시|피규어|수집|키링|모으기|굿즈|캐릭터|포켓몬|피카츄|산리오|쿠로미|시나모롤|마이멜로디|헬로키티|짱구|도라에몽|스누피|미피|리락쿠마|춘식이|카카오프렌즈|잔망루피|몰랑이|케로로|디지몬|가챠|인형뽑기|랜덤박스|나루토|귀멸|주술회전|하이큐|슬램덩크|지브리|토토로|마블|스파이더맨|해리포터'],
  ['🌸','꽃|벚꽃|플라워'],['💐','신혼|웨딩|결혼'],['🍼','아기|육아|조카'],['😴','잠|낮잠|꿀잠|수면|취침|침대|이불'],
  ['📝','공부|자기계발|외국어|영어|일본어|중국어|자격증|독학|study'],['💻','코딩|개발|컴퓨터|프로그래밍|coding'],
  ['📱','인스타|sns|릴스|틱톡|핸드폰|폰'],['🔥','불멍'],['☁️','멍때리기|멍'],['🎯','다트|양궁'],['🎩','마술|마법'],['🦖','공룡|티라노|랩터'],['🍊','귤|감귤|한라봉|천혜향|레드향|오렌지'],
  ['🐴','망아지|조랑말|포니|승마'],['👜','가방|핸드백|명품|클러치'],['🍨','민초|민트초코']
];
const JOB_FB = ['💼', '🧰', '📎', '🗂️', '🖊️', '📌'];
const HOB_FB = ['⭐', '🎈', '🌈', '🍀', '🎀', '✨', '🎵', '💫'];

function compile(dict){
  const kws = [];
  dict.forEach(([emoji, words, generic], order) => words.split('|').forEach(w0 => {
    const w = w0.toLowerCase();
    kws.push({ w, emoji, order, generic: generic ? 1 : 0, re: /^[a-z0-9]+$/.test(w) ? new RegExp('(^|[^a-z0-9])' + w + '(?=$|[^a-z0-9])', 'g') : null });
  }));
  return kws.sort((a, b) => b.w.length - a.w.length || a.order - b.order);
}
const JOB_KW = compile(JOB_DICT), HOB_KW = compile(HOB_DICT);

function findEmojis(text, kws, preferSpecific){
  const t = lower(text);
  if (!t.trim()) return [];
  const used = new Uint8Array(t.length), hits = [];
  const tryHit = (s, k) => {
    for (let i = s; i < s + k.w.length; i++) if (used[i]) return;
    for (let i = s; i < s + k.w.length; i++) used[i] = 1;
    hits.push({ pos: s, emoji: k.emoji, generic: k.generic, order: k.order });
  };
  for (const k of kws) {
    if (k.re) { k.re.lastIndex = 0; let m; while ((m = k.re.exec(t))) { tryHit(m.index + m[1].length, k); if (k.re.lastIndex === m.index) k.re.lastIndex++; } }
    else { let from = 0, idx; while ((idx = t.indexOf(k.w, from)) !== -1) { tryHit(idx, k); from = idx + 1; } }
  }
  hits.sort((a, b) => (preferSpecific ? a.generic - b.generic : 0) || a.pos - b.pos || a.order - b.order);
  const out = [];
  hits.forEach(h => { if (!out.includes(h.emoji)) out.push(h.emoji); });
  return out;
}
const EMOJI_RE = /(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*)*)/gu;
const directEmojis = s => { const m = String(s || '').match(EMOJI_RE); return m ? [...new Set(m)] : []; };
const stripEmoji = s => String(s || '').replace(EMOJI_RE, '').replace(/️/g, '').replace(/\s{2,}/g, ' ').trim();

// 직업·취미 글자 → 이모지 목록 (직업 쪽은 구체적인 직업 먼저)
function matchEmojis(job, hobby){
  const jd = directEmojis(job), hd = directEmojis(hobby);
  const jobs = jd.length ? jd : findEmojis(job, JOB_KW, true);
  const hobs = hd.length ? hd : findEmojis(hobby, HOB_KW, false);
  return {
    jobList: jobs.length ? jobs : findEmojis(job, HOB_KW, false),
    hobList: hobs.length ? hobs : findEmojis(hobby, JOB_KW, true),
    jobL: stripEmoji(job) || String(job || '').trim(),
    hobL: stripEmoji(hobby) || String(hobby || '').trim()
  };
}

// data/residents.js 명단 읽기: 제외 명단(data/excluded.js) 빼고, 같은 아이디는 친구태그 수만 더하기
function loadResidents(){
  const excl = new Set(readList(window.EXCLUDED).split(/\r?\n/).map(l => { const p = parseLine(l); return p ? idNorm(p.id) : ''; }).filter(Boolean));
  const all = [], byKey = Object.create(null);
  readList(window.RESIDENTS).split(/\r?\n/).map(parseLine).filter(Boolean).forEach(x => {
    const key = idNorm(x.id);
    if (!key || excl.has(key)) return;
    if (byKey[key]) { byKey[key].tags += Math.max(0, parseInt(x.tags, 10) || 0); return; }
    const r = { id: key, job: String(x.job || ''), hobby: String(x.hobby || ''), tags: Math.max(0, parseInt(x.tags, 10) || 0), date: String(x.date || ''), key };
    byKey[key] = r; all.push(r);
  });
  all.forEach((r, i) => { r.i = i; Object.assign(r, matchEmojis(r.job, r.hobby)); });
  return all;
}

window.AptCore = { DATE_RE, TAG_RE, splitFields, parseLine, JOB_DICT, HOB_DICT, JOB_FB, HOB_FB, compile, JOB_KW, HOB_KW, findEmojis, EMOJI_RE, directEmojis, stripEmoji, lower, pad2, idNorm, readList, hash, rng, matchEmojis, loadResidents };
})();
