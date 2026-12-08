# 🔁 인수인계: 랜선아파트 게임·서버 (2026-12-07 기준)

다른 Claude 계정에서 이어 할 때 이 파일부터 읽어요. 이 파일에는 키나 토큰을 적지 않아요.
릴스(4일차 편) 쪽 정리는 다른 작업에서 따로 해요. 매 편 만드는 법은 `.claude/skills/reel-episode/SKILL.md`에 있어요.

## 0. 새 계정에서 시작하기
- **저장소는 그대로 있어요.** 저장소는 GitHub 계정(doyoon130213)에 있어서 Claude 계정을 바꿔도 코드·커밋·GitHub Secrets는 사라지지 않아요.
- 새 Claude 계정에서 할 일은 두 가지예요.
  1. GitHub를 연결해요 (claude.ai → 설정 → 연결 → GitHub, 또는 https://claude.ai/connect-github).
  2. Claude GitHub App이 아래 두 저장소에 접근할 수 있게 해요.
     - `doyoon130213/comment-apartment` : 게임(index.html) · 릴스(reel.html) · Supabase SQL
     - `doyoon130213/-lanseon-inbox` : GitHub Actions로 인스타 댓글 모으기 · Claude 답글 · 내 방 인증 확인
- 예전 Claude 대화 기록과 프로젝트 메모는 넘어가지 않아요. 그래서 필요한 내용은 모두 저장소(이 파일, `CLAUDE.md`, 두 저장소의 `README.md`)에 적어 뒀어요.

## 1. 지켜야 할 규칙 (사용자가 정한 것)
- 대답은 **반말**로 해요.
- **키·토큰은 절대 출력하지 않아요.** 로그, 파일, 커밋, 채팅, 에러 메시지 어디에도 찍히면 안 돼요.
  - `IG_TOKEN`, `SUPABASE_SERVICE_KEY`는 -lanseon-inbox의 GitHub Secrets에만 있어요. Claude는 그 값을 보지 않아요.
  - 브라우저(config.js)에는 Supabase **공개(publishable/anon) 키**만 둬요. service_role(secret) 키는 이 저장소에 절대 넣지 않아요.
- -lanseon-inbox는 외부 패키지 없이 Node 20 기본 `fetch`만 써요.
- 워크플로 파일은 Claude가 직접 푸시할 수 없어요. 그래서 `setup/*.yml`에 넣어 두면 사용자가 `.github/workflows/`로 옮겨요.
- 게임 작업에서는 `data/residents.js`를 건드리지 않아요. 푸시하기 전에 `git pull --rebase`를 해요 (다른 작업이 '이번 편'을 올렸을 수 있어요).
- 그 밖의 게임·릴스 규칙은 `CLAUDE.md`를 따라요. reel.html 결과가 그대로인지 매번 확인하고, 콘솔 에러는 0개여야 해요.

## 2. 지금까지 끝난 것

### 릴스
- 3일차 편(12월 6일)까지 올렸어요. 새 주민 429명이 들어와 총 508세대예요.
- 4일차 편은 다른 작업에서 진행 중이에요. 첫 3초를 새로 바꾸는 작업이에요.

### 게임 (main)
- 1~4단계를 끝냈어요: 둘러보기, 내 집 찾기, 방 보기·공유, 미니게임 3개(택배·분리수거·길고양이), 단지 미션.
- 실내를 업그레이드했어요: 방 안 3D, 편의점 안에 들어가기, 관리사무소장실(`?id=lanseon.apt`).
- 게임 주소는 **https://lanseon.vercel.app/** 이에요. main에 푸시하면 Vercel이 다시 배포해요. GitHub Pages 주소도 남아 있어요.

### Supabase 주민 기능 (main, 커밋 dba7f40 ~ 67e0430)
- 넣은 기능
  - ✋ 내 방 인증: 인스타 댓글로 `인증 1234`를 달면 확인돼요.
  - 🎨 내 방 꾸미기: 인증한 계정만, 자기 방만 꾸밀 수 있어요.
  - 💬 동네 수다: 금지어 검사, 신고, 밤 12시~아침 7시에는 쓰기 쉬기.
  - 🛠️ 관리자 화면 (`?admin`).
  - 👤 간단 계정(닉네임 + 비밀번호), 🟢 온라인 표시, ☁️ 게임 기록 서버 저장.
- `?mock`, `?mock=me`, `?mock=me&admin`으로 붙이면 Supabase 없이 화면을 볼 수 있어요.
- SQL 파일
  - `supabase/schema.sql`과 `supabase/002_accounts.sql`, 두 개를 이 순서로 붙여넣어요.
  - 금지어는 `js/chat-rules.js`, 꾸미기 목록은 `js/room-style.js`, 닉네임 규칙은 `js/account-rules.js`에 있어요.
  - 셋 중 하나를 고치면 `npm run sql`로 SQL을 다시 만든 다음, SQL을 통째로 다시 붙여넣어요.
- 테스트는 `npm test`로 돌려요 (금지어 · 꾸미기 · 계정 · 기록 저장 · 로컬 PostgreSQL RLS).
- `config.js`에 Supabase 주소와 공개 키를 넣었어요 (커밋 a53bf9d).
- 2026-12-07 오전 확인 결과
  - 서버가 v2 · presence:true로 답해요. 두 SQL이 잘 들어갔고, 온라인 표시도 켜져 있어요.
  - 🛠️ 관리와 🟢 지금 ○명이 보여요.

### 코인 · 집 · 경제 (2026-12-07)
- 🪙 코인 · 📅 출석 · 🛍️ 상점 · 🏠 집 넓히기(원룸 → 베란다 정원, 5단계) · 🎨 집 꾸미기 v2(아이템 60개+ · 5세트) · 🏆 랭킹 · 🧪 모델하우스(인증 전 계정) · 방 안 눈높이 걷기 · 방에 놀러 온 사람 보이기 → `supabase/003_coins.sql`
- 🚶 단지 걷기: 둘러보기의 '🚶 걸어 보기'로 땅 위 눈높이에서 돌아다녀요 (`js/game/street.js`).
- 💰 경제: 💼 오늘 벌기(월세 · 일거리 · 구경 · 좋아요 · 바닥 동전) · 🏪 장터 · 🎰 행운 오락실(관리자 한도 조절) → `supabase/004_economy.sql` · 규칙 `js/econ-rules.js` · 화면 `js/game/econ.js`
- 🤝 주민 거래 제안(물건 ↔ 물건 · 물건 ↔ 코인 · 값 차이 50%까지 · 고르기만) · 🎁 관리사무소 코인 선물(관리자 → 한 명 · 모두 · ✅ 주민만) → `supabase/005_trade.sql` · 화면 `js/game/econ.js`(거래함·제안 만들기·선물함) · `js/game/social.js`(관리자 🪙 코인 탭 · 계정마다 🪙 코인 주기)
- 2026-12-07 사용자 요청: 걷기 화면을 손가락으로 끌 때 시점 방향을 반대로(단지 `street.js` · 방 안 `interior.js`) · 코인을 2~3배 더 받게(`coin-rules.js` · `econ-rules.js`) · 디테일(코인 칩 숫자 올라가기 · 코인 튀어 오르기 · 슬롯 릴이 하나씩 멈춤 · 대박이면 꽃가루 · 바닥 동전 반짝임과 줍는 연출 · 걷는 중 '오늘 동전 n/12' · 오늘 벌기 맨 위 '오늘 모은 코인 · 아직 더 받을 수 있는 코인')
- 2026-12-08 사용자 요청: 하루 코인 한도 없애기(게임 900·판 수·구경 15·좋아요 15/30 → 없음 · 바닥 동전은 1시간마다 새로 = econ_day.pick_hr·pick_cnt 열) · UI 업그레이드(index.html 맨 아래 '✨ UI 다듬기' CSS · 지갑 카드 · 거래 표 카드 · 오락실 테두리 · 금화 칩 · 아래 메뉴 · 꾸미기 물건 바닥 그림자 items3d.js) · .gbanner(게임 문제판)와 선물 띠가 같은 이름이라 게임 문제판이 한 줄로 찌그러지던 것 → 선물 띠를 .giftbar로 · 오락실 안내 .anote → .arnote
- 2026-12-08 사용자 요청 ②: 🔑 관리사무소장실 꾸미기(관리자만 · 장실 안 🎨 · `supabase/006_office.sql` office_save · social.js enterOfficeDecor · main.js makeOfficeSet/remountOffice) · 🎰 오락실 하루 한도 없음(econ-rules arcade dayBet·dayPlays 0 = 없음 · 004에 arcade_v 표시로 예전 기본값 1,000·60만 한 번 0으로)
- 2026-12-08 사용자 요청 ③: 🏢 동 안 걷기 + 🔐 도어락. 길(street)에서 동 정면 가운데로 가면 '🏢 n동 현관 들어가기' → 1층 현관(로비: 우편함·게시판·엘리베이터·계단) → 🛗 엘리베이터(층 고르기) / 🪜 계단(한 층씩) → 층 복도(집마다 현관문 · 문패 · @아이디 · 도어락 불빛) → 문 앞 '🚪 들어가기' → 잠긴 집이면 키패드 → 집 안(눈높이) · 뒤로 = 그 문 앞 복도. 무대 `js/game/lobby.js` buildBuildingSet · 연결 main.js showBuilding/enterBuilding/rideTo/knock/goHome/키패드(kp…) · 우리 집 이름표 🔐 → 비밀번호 걸기·바꾸기·풀기. 규칙 한 곳 `js/door-rules.js`(4~6자리 · 쉬운 번호 금지) = 서버 `supabase/007_doorlock.sql` door_code_ok (test-db가 비교). 서버는 해시만 저장 · door_open이 틀림 횟수 제한 · 주인은 늘 열림 · 관리자 admin_door_clear. 잠가도 창문으로 보는 방(밖에서 보기)은 그대로 보이고, 👀 방 안으로·현관문만 막아요. 동 안에서는 #inHint가 숨으니 insideArea가 #lookHint/#menu 위까지로 계산(안 그러면 카메라가 2배 확대돼 보였음).
- 2026-12-08 사용자 요청 ④: SQL 파일을 합치기 → 하나는 너무 길어서 반씩 둘로: `supabase/all-1.sql`(schema·002) · `all-2.sql`(003~007) (`npm run sql`이 만들고 `--check`·test-room이 원본과 같은지 봐요 · test-db가 두 번 붙이기 + 빈 DB에 all-1 → all-2만 붙이기 확인). 원래 파일 7개는 그대로 두고 고칠 때는 원래 파일을 고쳐요.
- 2026-12-08 사용자 요청 ⑤ '동 안에 온라인 표시·중요한 기능이 안 떠': 동 안·방 안에서도 위쪽 코인·🟢·👤 계정 버튼 · 같은 층 사람 캐릭터(online m 'bld') · 동 안에서 검색·내 집으로 바로 가면 나던 오류(placeState) 고침 · '가게 안' 버튼 글자 · 휴대폰이 예전 파일을 쓰던 문제 → `npm run stamp`(import map ?v=) + 들어올 때 새 버전이면 한 번 새로고침.
- 2026-12-08 사용자 요청 ⑥ '방을 넓히고 자유도·디테일' (뒤이어 '방이 좁다 · 아이템 말고 동물의숲처럼 자유도·디테일'): 집을 넓혔어요(거실 5×5 → 2단계부터 7.5×5 · 침실 7.5×3.5 · 베란다 1.8×5 · 치수 한 곳 `js/room-items.js` GEO). 저장된 예전 집은 'g' 키가 없어 예전 치수로 검사(서버 space_box1)되고, 불러올 때 upRoom2가 침실 +1.1(z)·베란다 +1.5(x)로 옮겨요(저장하면 g 2). 아이템 수 12/22/32/44/56. **🧸 3인칭 걷기**(기본 · 내 계정 캐릭터가 방 안을 걷고 카메라는 위에서 비스듬히 · 👁️ 버튼으로 눈높이와 바꿈 · interior.js set.camFor) · 캐릭터·눈높이 작게(ME_S .62 · EYE 1.22) · 🪑 의자·소파·침대 등 누르면 앉기(움직이면 일어남 · SEATS) · 🐈 반려동물이 걷다 쉬다 돌아다님 · 물건마다 누르면 반응(말풍선·소리·♪ 음표 · REACT · sfx piano·drum·woof·tune·bubble·sit) · 샹들리에·모닥불·벽난로·어항 등이 진짜 불빛(GLOW · 불은 일렁임). 새 아이템 60개(주방·욕실·음악·반려동물·앤티크·캠핑 · 3D는 `js/game/items3d2.js`).
- 2026-12-08 사용자 요청 ⑦ '온라인 표시 왜 꺼?': ① 도어락 작업 때 main.js에 `goHome`이 두 개 생겨(집 들어가기용이 첫 화면용을 덮어씀) 첫 화면이 '불러오는 중'에 멈춰 있었어요 → 집 들어가기는 `enterUnit`으로 이름을 바꿈 (첫 화면 큰 버튼 3개·코인·🟢 다시 나옴). ② index.html CSS가 방·실내·꾸미기·미니게임에서 위쪽 코인·🟢·👤를 숨기고 있었어요 → 어느 화면에서나 보이게 (꾸미기는 🟢만 · 미니게임은 점수판 줄에 작게 '🟢 17' · 방 안 눈높이에서도 '지금 ○명이 이 방 구경 중'). ③ 연결이 19초 넘게 안 되면 칩을 숨기던 것 → '🟡 다시 연결 중…'으로 보여 줌.
- 2026-12-08 사용자 요청 ⑧ '아파트 단지에 안 들어가져': 동 안으로 가는 길이 걷기 모드에서 정면 가운데 1m 칸뿐이라 찾기 어려웠어요 → 단지 화면에 동마다 '🚪 n동 들어가기' 이름표(main.js dongDoors · doorLabels · 앞 동에 가려지면 숨김 · 멀면 🚪만) + 동을 누르면 한 번 안내 토스트 + 걷기에서는 동 벽 1.6m 안 어디서나 버튼.
- 2026-12-08 사용자 요청 ⑨ '화면 돌리기 유연하게 · 피아노 칠 수 있게 · 꾸밀 요소 많이 · 아이템 하나하나 개성': 내 집 360° 돌려 보기 + 카메라 쪽 벽 숨기기(house.js cut) · 단지·방 보기·편의점·현관도 돌리는 폭·감도 넓힘 · 🎹🥁 누르면 직접 치는 건반·패드(piano.js) · 세트 5개(서재·아틀리에·스포츠·바다·우주) 아이템 41개(items3d3.js) · 아이템 174개마다 설명·말·소리·몸짓(persona.js). 아이템 목록이 바뀌어 supabase/all-2.sql 을 다시 붙여넣어야 해요.
- ⚠️ **사용자가 Supabase SQL Editor에 `003_coins.sql` → `004_economy.sql` → `005_trade.sql` → `006_office.sql` → `007_doorlock.sql`을 이 순서로 붙여넣어야** 이 기능들이 켜져요. 안 붙이면 그 화면만 숨어요. 코인 숫자를 올렸으니 이미 붙였더라도 **003 → 004 → 005를 다시** 붙여야 해요.

### -lanseon-inbox (main)
- 인스타 토큰을 연결했어요. Claude 답글 모드(`REPLY_MODE=claude`)가 켜져 있어요.
- 답글은 자동으로 나가요. 한 번에 25개까지, 1시간에 40개까지예요.
- 이상한 답글은 지우고 다시 쓰는 `redo` 기능이 있어요.
- `scripts/verify.mjs`
  - 내 방 인증 댓글을 확인해요. 확인이 끝난 인증 댓글은 숨겨요.
  - 새 채팅 신고는 하루 한 번 Issue로 묶어서 알려요.
  - 오래된 채팅을 지워요.
  - 가짜 서버로 하는 테스트도 있어요: `scripts/test-verify.mjs`.

## 3. 사용자가 직접 해야 할 일 (아직 확인 안 된 것)
1. **`setup/verify.yml`을 `.github/workflows/verify.yml`로 옮기기** (-lanseon-inbox)
   - 2026-12-07 기준으로 `.github/workflows/`에는 `collect.yml`만 있어요.
   - 이걸 옮기기 전까지 내 방 인증 확인이 돌지 않아요.
   - 방법은 -lanseon-inbox README의 '자동 실행 파일 넣기'에 있어요.
2. **-lanseon-inbox GitHub Secrets 넣기**
   - `SUPABASE_URL`: Supabase Project URL
   - `SUPABASE_SERVICE_KEY`: Supabase service_role 또는 secret 키. 여기에만 넣어요.
   - 넣었는지는 아직 확인 안 했어요. 없으면 인증 확인만 건너뛰어요.
3. **-lanseon-inbox Actions Variables 넣기**: `GAME_URL = https://lanseon.vercel.app/`
   - 안 넣으면 신고 Issue에 들어가는 관리자 링크가 예전 GitHub Pages 주소로 나가요.
4. **관리사무소장 계정(lanseon) 로그인 확인**
   - 12-07 오전에 가입 한도(같은 기기 하루 3개) 때문에 막혔어요.
   - `delete from public.signup_log;`로 가입 기록을 비우고, 새로 가입한 닉네임을 SQL로 `lanseon`으로 바꾸는 중이었어요.
   - 로그인되면 프로필에 ✅ 관리사무소장실이 보여요. 안 되면 README '5. 관리자 정하기'를 다시 봐요.
5. **Supabase에 `003_coins.sql` → `004_economy.sql` → `005_trade.sql` → `006_office.sql` 다시 붙여넣기** (2026-12-07 코인 숫자를 올렸고 🤝 거래 · 🎁 선물이 새로 생겼어요)
6. (선택) 꾸민 방을 릴스에도 쓰려면 `config.js`의 `reel.useCustomRooms`를 `true`로 바꿔요. 기본값은 `false`(댓글로 지어 준 원래 방)예요.

## 4. 다음에 할 것
- **매 편 릴스**: "이번 편 만들어줘"라고 하면 reel-episode 스킬대로 만들어요 (댓글 정리 → 주민 추가 → 하이라이트 → 대본·캡션 → mp4 → 커밋).
  - mp4는 `out/`에 만들어지고 커밋하지 않아요.
  - 댓글 원본과 캡처도 저장소에 넣지 않아요.
- **건너뛰기 비율 낮추기**: 첫 3초를 바꾸는 작업이 4일차 편에서 진행 중이에요.
  - 결과를 보고 한 번에 하나만 바꿔서 비교해요.
  - 비교는 매번 같은 시점(예: 올리고 24시간 뒤)의 건너뛰기 비율로 해요.
- **주민 기능 실제 운영 점검**: 위 3번을 끝낸 다음 아래를 확인해요.
  1. 휴대폰에서 ✋ 인증 → 인스타 댓글 → 10분 안에 ✅가 뜨는지
  2. 🎨 꾸미기를 저장하면 다른 기기에서도 보이는지
  3. 💬 신고 3명이면 숨김이 되는지
  4. 신고 Issue가 오는지
- **답글 대기열**: -lanseon-inbox의 `inbox/todo.json`, `inbox/replies.json`을 Actions가 계속 처리해요. 막힌 게 있으면 그 저장소의 Issue를 봐요.

## 5. 어디를 보면 되나
| 알고 싶은 것 | 파일 |
|---|---|
| 게임·릴스 전체 규칙과 단계 | `CLAUDE.md` |
| Supabase 만들기·관리자 정하기·mock 미리보기·안전장치 | `README.md` |
| 매 편 만드는 순서 | `.claude/skills/reel-episode/SKILL.md` |
| 설정 (계정·시작일·하이라이트·훅·채팅·온라인) | `config.js` |
| 주민 명단 / 제외 명단 | `data/residents.js` / `data/excluded.js` |
| 인스타 수집·답글·인증 확인, Secrets 넣는 법 | -lanseon-inbox `README.md` |
