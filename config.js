/* ⚙️ 랜선아파트 설정 — 이름·인스타 계정·시작일·목표 같은 설정은 이 파일 한 곳에서만 바꿔요.
   따옴표 안의 글자와 숫자만 고치면 돼요. (index.html 게임 · reel.html 릴스 장면 · classic.html 예전 앱 화면이 같이 써요) */
window.APT_CONFIG = {
  name: '랜선아파트',   // 아파트 이름 (제목·옥상 간판)
  dong: '1동',          // 동 이름 (classic.html 예전 앱 화면)
  instagram: 'lanseon.apt',   // 인스타 계정 아이디 (@ 빼고) → "인스타 댓글로 입주 신청 → @계정" 안내와 링크에 쓰여요. 비워두면 계정 없이 안내만 나와요
  perFloor: 3,          // classic.html 예전 앱 화면: 한 층에 몇 집? (2~5)

  startDate: '2026-12-04',   // 1일차 날짜 = 첫 영상 올린 날 (YYYY-MM-DD). 릴스의 "○일차"는 이 날부터 가장 최근 입주일까지, 게임은 오늘까지 세요

  // 공동 목표: 세대수가 at 이 되면 시설이 생겨요 (verb를 비우면 "생겨요")
  milestones: [
    { at: 30, name: '편의점' },
    { at: 100, name: '놀이터' },
    { at: 200, name: '헬스장' },
    { at: 1000, name: '단지 축제', verb: '열려요' }
  ],

  // 감투 발표일 (YYYY-MM-DD): 친구태그 많은 순으로 입주자대표 1명 · 동대표(동마다 1명). 비워두면 "발표일은 곧 공지할게요"
  //   릴스: 발표일 전 편은 끝부분에 "다음 편: 첫 감투 발표 👑" 예고 (하루보다 멀면 "12월 ○일: …"),
  //   발표일이 든 편(지난 편 다음 날 ~ 이번 편 날짜)은 게임 맛보기 자리에 감투 발표 (입주자대표 창문에 왕관 → 동대표 표)
  //   게임: 관리사무소 공지판에 "👑 감투 발표 · 12월 ○일 D-○"
  gamtuDate: '2026-12-08',

  // 릴스에서 방을 공개할 주민 인스타 아이디 (최대 3명, 순서대로). 비워두면 이번 편 새 주민 중 친구태그 많은 순
  // 선착순 1호(명단 첫 줄)가 이번 편 새 주민이면 어디에 적어도 마지막(3/3)에 🥇로 나와요. 마지막(3/3) 방이 0초 첫 장면이에요
  highlight: ['soyul10_', 's.eun_0212', 'hireu755'],

  // 이번 편 새 주민 → "오늘 입주 ○명" 칩 · 반짝이는 창문 · 마지막 명단 · 🥇 1호 · 단지가 쑥쑥 올라가는 장면. 편마다 새로 적어요
  //   날짜(YYYY-MM-DD) = 그 날짜부터 입주한 주민 (비워두면 가장 최근 입주일 하루만)
  //   아이디 = 명단에서 그 주민부터 아래 전부 (지난 편 주민과 입주일이 겹칠 때: 이번 편 첫 주민 아이디를 적어요)
  newFrom: '2026-12-20',

  // 릴스 첫 자막 — reel.opener 가 'numbers' 일 때만 써요: / 는 줄 바꿈, [ ]는 노란 글씨, {day} = ○일차, {n} = 총 입주민 수. 비워두면 "댓글 한 줄이면 / 내 방이 생겨요"
  hook: '{day}일 만에 [{n}명] 입주 🏢 / [공룡 먹이]까지 🦖',

  // 재미 포인트 (비워두면 없음 · 첫 4초가 'room'·'numbers'일 때만 나와요): 직업·취미에 who 가 든 주민 수가 {n} 에 들어가고, 그 집 창문이 금테로 반짝여요. [ ]는 노란 글씨, / 는 줄 바꿈
  //   예) fun: { text: '이 아파트엔 / [대통령]이 {n}명 살아요', who: '대통령' }
  fun: null,

  // 댓글로 약속한 꾸미기 (아이디: [꾸미기, ...]) — 릴스·게임 방에 같이 나와요
  //   ribbon = 창문 리본 (건물 밖에서도 보여요) · plush = 인형 가득 · kitsch = 알록달록 키치 방
  //   bag = 창턱에 손가방 장식 (건물 밖에서도 보여요) + 방에 가방 더미 (로고 없이)
  //   tent = 방 안 바닥의 캠핑 텐트 (릴스·게임 같이 · 5일차 편 km_mj12·gnoeyrez)
  decor: {
    gohyane1205: ['ribbon', 'plush'],
    gimjiyu161210: ['kitsch'],
    // 3일차 편
    wereisceieiivv: ['bag'],
    oeyx01n: ['ribbon'], dkly_1235: ['ribbon'], yuju14_0708: ['ribbon'],
    '9i.yen1': ['kitsch'],
    cxan_6in: ['plush'], hxr1n15: ['plush'], so_yuj: ['plush'], juah_0904: ['plush'], '_s1y.xxn': ['plush'], cnar1m: ['plush'],
    'y.2uxnn': ['plush'], 'sjdj.f2': ['plush'], 'a.9so1_': ['plush'], 'lee.soyul0819': ['plush'], s0y1_33: ['plush'], k_yej1: ['plush'],
    jsusu84740197: ['plush'], axuzrm: ['plush'], sings_ongi: ['plush'], jis09_13: ['plush'], bxhkuo: ['plush'],
    // 4일차 편
    'uu.jxu': ['ribbon'], dontlet_world_change_yoursmile: ['plush'], shu031236: ['plush'], iiyui566: ['plush'], '_r.ur1x': ['plush'], only_your42: ['kitsch'],
    // 5일차 편
    km_mj12: ['tent'], gnoeyrez: ['tent']
  },

  // 릴스 장면 단지: 한 동 = 최대 20층 × 한 층 5세대. 처음엔 1동이 주민 수에 맞게 낮게 시작해서
  // 주민이 늘면 층이 올라가고, 꽉 차면 다음 동이 지어져요 (불 켜진 창이 늘 절반 이상)
  // useCustomRooms: true 면 릴스에도 주민이 게임에서 꾸민 방이 나와요 (기본 false = 댓글로 지어 준 원래 방)
  //   opener = 첫 장면 모양 (한 편에 하나만 바꿔서 비교해요)
  //     'dive' (2026-12-20 다시 만든 편~) = 0초 단지 전경 + 첫 자막 → 첫 프레임부터 주인공 창문으로 휙 → 0.74초 그 창문에서 방이 뽁
  //     'comment' (5일차 · 건너뛰기 63.2%) = 댓글 카드 → 그 사람 방이 뽁 → 방 안으로 쑥 → 창문 밖으로 단지 전경
  //     'room' = 예전처럼 마지막 주인공 방부터 (자막은 hook2) · 'numbers' = 예전처럼 방부터 + 숫자 자막(hook)
  //   hook2 = 'dive'·'comment'·'room' 첫 자막 (/ 는 줄 바꿈, [ ]는 노란 글씨)
  //   gamePromo = 2/3과 3/3 사이 3.6초 '게임 맛보기' (✅ 인증 → 🎨 꾸미기 → 💬 수다) · promoOnline = 맛보기 '🟢 지금 ○명' 숫자 (비우면 '🟢 지금 접속 중')
  //   next = 끝부분 '다음 편 예고' 한 줄 (명단 뒤 약 1.5초 · [ ]는 노란 글씨, / 뒤는 작은 둘째 줄) · 비우면 감투 발표일(gamtuDate) 전 편에 저절로 감투 예고 · 'off' = 예고 없음
  //     예) next: '다음 편: [단지 축제] 오픈 🎉 / 1,000세대가 되는 날'
  //   next 를 비우면 끝부분 예고는 "다음 편 사건은 [댓글]로 정해요 💬 / 좋아요 1등 댓글이 진짜로 일어나요" (감투 예고 편만 감투 예고)
  //   event = 📢 오늘의 사건: 주민 댓글 하나가 이번 편에 진짜로 일어나요 · 없으면 null
  //     🏗️ 방 짓기 릴스(build.html · 기본): fx 'wreath' = 마지막 방 앞 5초 — 댓글 카드 → 그 주민이 사는 동 외벽에 대왕 크리스마스 리스가 쿵 + 첫눈
  //        (마지막 방 창밖에도 눈 · 끝 단지 장면까지 리스·눈 그대로) · 카드 칩은 "📢 오늘의 사건" (좋아요 수를 못 보니 '베스트 댓글'이라 하지 않아요)
  //        title = 쿵 한 뒤 자막 ([ ] 노란 글씨 · / 줄 바꿈) · small = 그 아래 작은 줄 (비우면 "@아이디 님 댓글 그대로 ✨")
  //     예전 reel.html: fx 'burst' 불꽃처럼 터져요 · 'rain' 하늘에서 쏟아져요 (emoji가 비처럼) · 'giant' emoji가 단지에 거대하게 쿵 ('wreath'는 예전 형식에 안 나와요)
  //       예) event: { by: '아이디', text: '옥상에서 단지 불꽃놀이 해요! / 다 같이 보게', title: '[단지 불꽃놀이] 🎆', emoji: '🎆', fx: 'burst' }
  //   2026-12-22 편: 5동 1101호 helly._0217 님의 12월 6일 댓글 (크리스마스 사흘 전이라 리스 + 첫눈)
  reel: { floors: 20, perFloor: 5, useCustomRooms: false, opener: 'dive', hook2: '댓글 한 줄 썼더니 / [이런 방]이 생겼어요', gamePromo: false, promoOnline: '', next: '',
    event: { by: 'helly._0217', text: '밖에 리본처럼 / 대왕 크리스마스 리스 / 달아주세요! ❤️', title: '[대왕 리스]가 / 진짜 걸렸어요 🎄', emoji: '🎄', fx: 'wreath' } },

  // 동네 수다(채팅) · 내 방 인증 · 내 방 꾸미기 · 👤 간단 계정 · 🟢 온라인 표시 — Supabase 무료 프로젝트 (README의 'Supabase 만들기' 참고)
  //   url = Project URL (https://○○○.supabase.co), anonKey = anon public 키. 둘 다 비어 있으면 이 기능들은 숨고 게임은 지금처럼 돌아요
  //   ⚠️ service_role 키는 절대 여기(저장소)에 넣지 않아요. 브라우저에는 anon 키만!
  //   (고칠 일 거의 없음) emailDomain: '' → 계정마다 만드는 가짜 이메일의 끝부분. 비우면 users.lanseon.invalid (화면엔 절대 안 나와요)
  supabase: { url: 'https://lxnzemrtbaovggocyfbi.supabase.co', anonKey: 'sb_publishable_9fQxMPxLm2UtORzQ1VOWKg__ezh6CKR' },
  // 동네 수다 글쓰기: verifiedOnly true = ✅ 인스타 인증한 주민 계정만 (기본) · false = 로그인한 계정이면 누구나
  //   바꾸면 관리자 화면(?admin)을 한 번 열어 주세요 → 서버 규칙도 똑같이 맞춰져요
  chat: { verifiedOnly: true },
  // 🟢 온라인 표시 (Supabase Realtime): on: false = 끄기 · max = 단지에 보이는 다른 사람 캐릭터 수 (가까운 순, 최대 60)
  //   everySec = 내 위치를 보내는 간격(초, 1 이상) · minMove = 이만큼(m) 움직였을 때만 새 자리 보내기 (무료 메시지 아끼기)
  //   급할 땐 관리자 화면(?admin) 👥 계정 탭의 '전체 끄기'로 모두에게서 바로 꺼요
  online: { on: true, max: 30, everySec: 1, minMove: 2 },
  // 인증 댓글을 다는 곳 안내 (비워두면 instagram 계정)
  verifyAt: ''
};
