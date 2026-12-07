# 다음에 할 일 (이어서 작업하는 Claude용)

> 2026-12-07(KST) 기준. 이 파일만 보고 이어서 할 수 있게 정리했어요. 끝나면 이 파일을 지우거나 고쳐 주세요.
> 사용자에게는 한국어(반말 요청)로 답해요. 댓글 원문은 저장소에 저장하지 않아요.

## 지금 상태 한눈에
- **main**: 4일차 편 데이터는 들어가 있어요.
  - `data/residents.js` 맨 아래에 새 주민 159명 (입주일 2026-12-07) → 총 667세대 · 4일차 · 7동.
  - `config.js`: `highlight: ['iui._.14', 'opp1010p', 'jjimyuhu']`, `newFrom: '2026-12-07'`, `hook`(숫자 자막) 새로, 4일차 `decor`, 그리고 새 설정 `reel.opener / hook2 / gamePromo / promoOnline` (main의 reel.js는 아직 이 새 설정을 몰라서 무시해요 → 지금 main은 **예전 구조**로 4일차 편이 나와요. `node scripts/render.mjs --info` 정상, 21.3초).
  - `scripts/narration.txt`, `scripts/caption.txt`: **새 구조** 기준으로 써 둠 (초는 새 구조가 완성되면 `--info`의 sections에 맞춰 다시 맞추기).
- **브랜치 `wip/opener-comment`**: 새 첫 4초(opener 'comment')·게임 맛보기 작업 중인 코드 (미완성, 아직 안 돌려 봄). 이어서 여기서 작업 → 완성되면 main에 합치기.
- 남은 일: 아래 '남은 작업' 1~6. mp4와 소리는 사용자가 따로 만들어요 (화면·대본·캡션·커밋까지만).

## 사용자 요청 (4일차 편) 요약 — 이게 기준
왜: 3일차 건너뛰기 52.8%(0~3초에 100%→45%, 그 뒤 평평), 반응의 60%가 비팔로워, 조회 60%가 릴스 탭. 첫 자막 숫자("3일 만에 508명")는 처음 보는 사람에게 뜻이 없고, 소리 없이 '댓글 → 방' 규칙이 안 보이고, 1.45초 느린 카메라, '마지막에 내 이름' 약속은 댓글 단 사람에게만 의미.
원칙: 첫 프레임은 소리 없이도 이해되게, 약속 하나를 바로, 설명보다 결과 먼저, 느린 카메라·긴 준비 빼기, 1.5~2초마다 눈에 보이는 변화.

**새 첫 4초 — `config.reel.opener = 'comment'` (기본)**
- 0~1.0초: 첫 프레임부터 화면 가운데 큰 '댓글 카드'(동그란 프로필 + @아이디 + 댓글 한두 줄 · 진짜 인스타 로고/UI 흉내 금지 · 우리 팔레트). 주인공 = 3/3 주민. 큰 두 줄 자막 `config.reel.hook2` 기본 "댓글 한 줄 썼더니 / [이런 방]이 생겼어요"(강조 #ffc061). 0.45초쯤 카드가 '뽁' 튀며 그 사람 방(게임 실내 무대 그대로: 꼬마전구·노을 창문·스탠드 빛)이 카드 자리에서 커지며 등장(꽃가루 조금), 카드는 작아져 방 위 이름표로.
- 1.0~2.4초: 카메라가 창문 높이로 쑥 들어가 눈높이 '방 안' 장면 (게임의 js/game/myroom.js buildRoomSet + interior.js · surfaces.js · post.js 사용). 1.7초쯤 스탠드가 딱 켜지거나 커튼이 걷히는 작은 변화. 자막 "내 방에 직접 [들어갈] 수도 있어요 👀" + 작은 칩 "🔗 프로필 링크".
- 2.4~4.0초: 창문을 통과해 밖으로 빠지며 그 창문이 있는 단지 전경(끊김 없이). 작은 칩 "오늘 입주 ○명 · 총 ○세대" + 오늘 입주 창문 탁탁탁 반짝. "댓글에 직업 / 취미 → 다음 편에 내 방"은 여기서 작게.
- 4.0초~ 1/3 방 공개 (예전 1)~3) 구간은 이 4초에 합쳐서 없앰).
- `opener: 'room'`(예전처럼 방부터, 자막 hook2) · `'numbers'`(예전 숫자 자막 = config.hook)도 고를 수 있게 남겨 둘 것. 다음 편부터 한 번에 하나만 바꿔 비교.

**나머지 구조**: 1/3 → 2/3 → (있으면 동·시설 장면) → '게임 맛보기' 1.6초(`config.reel.gamePromo`, 기본 true: ✅ 내 방 인증 → 🎨 꾸미기로 벽지·소품 바뀜 → 💬 동네 수다·🟢 지금 ○명 + 자막 "내 방 직접 꾸미고 / 이웃이랑 수다 🎨". 채팅 글자는 가짜 표시용 "방 예쁘다 ✨", "이웃 반가워요 👋"만, 실제 아이디 금지) → 3/3 → 명단("빨라요! 멈춰서 찾아보세요 👀") → 마지막 1.2초 "이웃 될 친구에게 보내기 ✈️" + 작게 "내 방은 프로필 링크에서 🔗". **마지막 프레임 = 첫 프레임(댓글 카드)**.
- 전체 22~24초. 모든 움직임(먼지·전구 반짝 포함)은 시간 t로만 (renderAt · ?t= 규칙). 화면 규칙(위 14%·아래 25%·오른쪽 15% 글자 금지), 팔레트, 링크 주소는 화면에 쓰지 말고 '프로필 링크'라고만.
- `config.hook`은 opener가 'numbers'일 때만.

**마무리 요청**: reel-episode 스킬과 CLAUDE.md 타임라인을 새 구조로 고치기. `?t=0, 0.5, 1.2, 2, 3, 5, 10, 15, 20, 끝` 캡처 + `node scripts/render.mjs --info`의 sections 보고. 0초 장면만 봐도 '댓글 → 방'이 이해되는지 스스로 확인. 게임(index.html) 동작은 바꾸지 않기. residents.js 줄 순서 유지. `git pull --rebase` 후 main에 커밋·푸시.

## 브랜치 `wip/opener-comment`에서 한 것 / 남은 것
한 것:
- `js/reel-room.js` (새): 실내 무대. 같은 renderer·composer를 쓰고 RenderPass의 scene/camera만 바꿔요(게임 main.js와 같은 방식). guard·grade 패스, makeEnv, 그림자. `addSet(r)` = buildRoomSet을 Math.random을 아이디로 고정한 채 호출, `fitPose`(밖에서 본 방을 화면 rect에 맞추는 원근 카메라 자리 + setViewOffset 세로 밀기), `lookPose`(게임의 눈높이 자리 set.look), `lerpPose`, `applyPose`, `insideRoom`, `drive(set, t, {lampK, enclK, open, scale, bufH})`(스탠드·벽/천장 올라오기·노을빛·빛줄기·먼지·꼬마전구·창밖 시차를 t로), `makeDecorate`(맛보기: 벽지 바꾸고 화분 뽁), `use(on, bloom, b)`(톤매핑·패스 켜고 끄기).
- `js/game/myroom.js`: buildRoomSet 결과에 `parts`(lamp·sun·shaft·dust·fairy·encl·wallsG·ceilG·walls·view…)만 더함. 게임은 안 써서 동작 그대로.
- `js/game/surfaces.js`: 꼬마전구 tick이 되감긴 시간에도 다시 그리게 (`now >= last` 조건 하나 · 게임은 시간이 늘 앞으로라 그대로).
- `reel.html`: 새 요소 `#ocard`(댓글 카드) `#otag`(방 위 이름표) `#inCap` `#linkChip` `#ctaS` `#flash`(창문 통과 빛) `#fade` `#pCap` `#pStamp` `#pChat/#bub1/#bub2` `#pPill` `#note3b` + 스타일.
- `js/reel.js`: `OPENER/OPC/PROMO`, `OC` 시간표(pop .45 · dive 1.0~1.9 · lamp 1.7 · out 2.4 · cut 2.75 · wide 3.45 · stat 2.85 · end 4.0), T3=4.0(OPC), 슬롯에 맛보기 끼우기(PROMO0~PROMO1, 3/3 mv0 = PROMO1), `OUT_ROOM = DUR-.45`, HK/HKo는 OPC면 null, 반짝임 2.95~3.7, 카메라 `winClose`(창문 가득) → 전경, focusAt, 자막 준비(setCaptions의 OPC 분기 · setOcard · ctaS/linkChip/note3b 위치).

남은 것 (reel.js):
1. **실내 무대 연결**: `createComposer` 뒤에 `createRoomStage({ renderer, composer, core, sky: scene.background })` → hero = `addSet(Ls.r, { unit, dayNo })`, 맛보기용 = `addSet(가짜 주민 { id:'promo', key:'lanseon-promo', job:'학생', hobby:'방꾸미기, 인형 모으기', ...core.matchEmojis(...) })` (실제 주민 방을 '인증'처럼 보이게 하지 않으려고 가짜 방) + `makeDecorate`. 눈높이로 들어갈 때 벽이 올라오는 시각 T_IN은 카메라 경로를 0.01초씩 훑어 `insideRoom`이 처음 참인 때로.
2. **renderAt**: `roomOn = OPC && (t < OC.cut || t >= OUT_ROOM) || PROMO && t ∈ [PROMO0, PROMO1)`. 켜지면 `stage.use(true…)` + `rp.scene/camera` 실내로, 아니면 단지(scene/cam)로 되돌리고 `use(false)`. 'comment' 실내 카메라: pop 전엔 방 숨김, pop~ `fitPose(set, 45°+4°·t, 31°, 30, {x0:140,x1:940,y0:680,y1:1380})` + 방 크기 popOut(0.4초), dive = lerpPose(D, lookPose, smr(1.0~1.9)), out = 창문 앞(winPos + winN·0.12, fov 50)으로 2.4~2.78. 스탠드는 1.7초에 0→1(0.1초). 끝(t ≥ OUT_ROOM)은 t=0 상태(방 숨김·하늘만)로 그려 마지막 프레임 = 첫 프레임. 맛보기: 가짜 방 fitPose(az 32°→52°), 0.55초에 꾸미기(벽지·화분), 1.07초부터 채팅 말풍선.
3. **epText OPC 분기**: cap1(0~1.05, 끝 DUR-.3~DUR에 다시), ocard(0~0.45 가운데(x 479, y 약 900) → 0.45~0.8 작아지며 otag 자리로) · otag(0.6~1.0, y≈575), inCap+linkChip(1.05~2.65), flash(2.63~2.95 정점 2.75), stat+ctaS(2.85~3.95), note1·end(예전 CTA)는 OPC면 숨김, 명단 막(veil)은 OPC면 OUT_ROOM까지 유지 후 DUR에 0, note3+note3b(모든 opener), 맛보기 pCap·pStamp·pPill('✅ 내 방 인증' → '🎨 내 방 꾸미기' → '💬 동네 수다 · 🟢 지금 접속 중' 또는 promoOnline 숫자)·말풍선, fade(맛보기 들어가고 나올 때 0.12초). pop 때 꽃가루 `burst({ t: OC.pop + .05, x: 540, y: 1000 }, …, 36, …)`.
4. **next 게이지**: OPC이고 단지 장면이 없으면 끄기. sections·window.REEL을 새 구조로 (opener, promo 구간 포함).
5. 캡처 확인: `node scripts/render.mjs --shots 0,0.5,1.2,2,3,5,10,15,20,<끝>` → out/shots/sheet.png. 0초만 봐도 '댓글 → 방'이 보이는지, 글자 금지 영역, 콘솔 오류 0, `?demo=30`·`?demo=0`(오픈 편)·opener 'room'/'numbers'도 예전처럼 되는지. 게임 index.html 방 보기가 그대로인지도 한 번.
6. 문서: `.claude/skills/reel-episode/SKILL.md` 4단계 표·첫 문장 규칙(첫 줄 "댓글 한 줄 썼더니 이런 방이 생겼어요!", 둘째 줄 "방 안에도 들어갈 수 있어요!", 숫자는 셋째 줄부터, 10줄 안쪽 15~16초 분량), 캡션 규칙(첫 줄 약속, 하이라이트 @멘션, 프로필 링크, 조건부 유도 금지, 해시태그 5개 이내), CLAUDE.md '이번 편 타임라인'을 새 구조로. 그 다음 narration.txt 초를 새 sections에 맞추고 main에 합쳐 푸시.

환경 메모: 캡처는 `npm i --no-save playwright` 후 `node scripts/render.mjs --shots …` (크로미움·ffmpeg 있으면 됨). 다른 스레드가 같은 저장소에서 게임 작업 중일 수 있으니 푸시 전 `git pull --rebase`.

## 4일차 주민 처리 결과 (원문 없이 아이디와 처리만)
- 받은 댓글 160명 → 넣음 159명, 뺌 1명.
- **뺌 (확인 필요)**: `ro.won5` — 직업·취미 없이 "ro.xon5의 부계정이니 다시 해 달라"는 내용. ro.xon5(도예가 / 펫샵 꾸미기)는 넣었어요. 사용자에게 어느 아이디로 살지 물어보기.
- **일반 말로 바꾼 것** (아이돌·연예인·캐릭터·브랜드·팀 이름 금지 규칙): kodugi_._i·y.0zoxu·hu_xz12·y2.x03·minju_oo12·mx._nju14·haon_495·engine__lotte0416·xoxooz21x_·xom_in5·_hv.xj1·hyun04042015·4e.ovs_·j.syeong_0507 → 아이돌 덕질/굿즈/포카/앨범/직캠 · plli_0404 → 버추얼 아이돌 굿즈 · y.xuaii_ → 연예인 덕질 · jeon9byeong.gaeyaral·s0x.3y·100scie·jang_hr29·seo.0_u·h4ein.z3·chioedaeun0705 → 애니 굿즈/애니 덕질/배구 애니 · hachiware_baby·dorocy.9·tenten66031·iiyui566·z1.xuo_123 → 귀여운 캐릭터 인형/오리 인형 · sumin_7906·becky_kang6024 → 야구 응원 · s0.1hnx → 축구선수 포스터 · goob_8888 → 스피커 모으기 · 2018sustod → 콘솔 게임 · jnkn._1213 → 우주 악당 · pimang_p.m → 스트리머 지망생 · jellyfish_00247 → 버튜버 덕질(창문 글씨 요청은 안 함) · 2e.u___ → 디저트 먹방.
- **다듬은 것**: x0vz_n "히키코모리" → "집콕러" · riany_1508 화장실 얘기 빼고 "음식 킬러 / 음식 뜯어먹기" · se.ynxl 이상한 취미 빼고 직업만(타투이스트 지망생) · dorocy.9·shk_2105 학년(고2·고3) 빼고 학생/지망생 · 친구태그는 본인 태그 빼고 셈(2345ty1284 = 0).
- **꾸미기(decor)**: uu.jxu 리본 · dontlet_world_change_yoursmile·shu031236·iiyui566·_r.ur1x 인형 가득 · only_your42 키치.

## 하이라이트 3명 (config.highlight)
- 1/3 `@iui._.14` — 7동 203호 · 클럽 디제이🎧 / 클럽: 헤드폰 + 디스코볼 소품으로 '클럽 방'이 확 보임.
- 2/3 `@opp1010p` — 6동 704호 · 맨날 망하는 요리사: 요리 소품, 직업 자체가 웃김.
- 3/3 `@jjimyuhu` — 7동 601호 · 공룡 먹이 / 강아지 가득한 방: 공룡(이불 속 공룡 꼬리) + 강아지 소품이 둘 다 나와 가장 웃기고 방이 달라 보임 → 첫 장면 댓글 카드 주인공.
- 후보였지만 뺌: ja0yong_lee(개구리 소품이 없어 액자만), eun_v12(공룡이 jjimyuhu와 겹침), what.the.who.are.you(로봇 → 노트북 소품만).
- 댓글 카드 글자는 원문 대신 직업·취미 칸으로 다시 써요: "직업: 공룡 먹이 🦖 / 강아지 가득한 방 🐶".
- '🟢 지금 ○명'은 확인 안 된 숫자라 기본은 '🟢 지금 접속 중'(config.reel.promoOnline에 숫자를 넣으면 그 숫자) — 사용자에게 한 줄로 알리기.

## 그 다음 (5일차부터)
- 편마다 opener를 하나만 바꿔 건너뛰기 비율 비교 ('comment' → 'room' → 'numbers' 순 등, 사용자와 정하기).
- 이번 편 요약: 새 주민 159명 / 총 667세대 / 4일차 / 하이라이트 3명.
