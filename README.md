# 랜선아파트

인스타 댓글 한 줄이면 내 방이 생기는 아파트. 릴스로 보고, 게임으로 들어와요.

| 주소 | 무엇 |
|---|---|
| `index.html` | 게임 — 3D 단지 둘러보기 · 내 집 찾기 · 방 보기 · 미니게임 · 동네 수다 · 내 방 꾸미기 |
| `reel.html` | 릴스 장면 (화면 녹화용 · `node scripts/render.mjs` 로 mp4) |
| `classic.html` | 예전 앱 화면 (더블클릭으로도 열려요) |

- 주민 명단은 `data/residents.js`, 설정은 `config.js` 한 곳에서 바꿔요.
- 처음 받았으면 `npm install` → `npm run vendor`를 실행해요. 외부 CDN 없이 `vendor/`에서 불러와요.
- 시험은 `npm test`로 해요. 금지어 · 꾸미기 · Supabase 규칙(RLS)을 확인해요.
  - DB 시험은 이 컴퓨터에 PostgreSQL이 있어야 돌아요. 없으면 건너뛰어요.

---

## 🏘️ 동네 수다 · ✋ 내 방 인증 · 🎨 내 방 꾸미기 (Supabase)

`config.js`의 `supabase` 칸이 비어 있으면 이 기능들은 숨어요. 게임은 지금처럼 돌아요.
채우면 아래 메뉴에 **💬 동네 수다**가 생기고, 방 보기에 **✋ 내 방이에요 / 🎨 내 방 꾸미기**가 나와요.

Supabase 무료 요금제로 충분해요. 아래를 순서대로 한 번만 하면 돼요.

### 🔑 먼저: 키는 두 종류예요

| 키 | 어디에 | 비고 |
|---|---|---|
| **anon / publishable 키** (`eyJ…` 또는 `sb_publishable_…`) | `config.js` (공개돼도 괜찮아요) | 이 키로는 정해 둔 규칙(RLS)과 함수로만 읽고 쓸 수 있어요 |
| **service_role / secret 키** (`sb_secret_…`) | **-lanseon-inbox의 GitHub Secrets에만** | ⚠️ 이 저장소 · config.js · 채팅 · Issue 어디에도 붙여넣지 마세요 |

- 실수로 비밀 키를 `config.js`에 넣으면 게임이 알아채고 동네 수다·꾸미기를 꺼요.
- 그래도 이미 올렸다면 Supabase에서 그 키를 바로 새로 만들어(재발급) 주세요.

### 1. 프로젝트 만들기

1. https://supabase.com 에 가입하고 **New project**를 눌러요.
2. 다음처럼 채워요.
   - **Name**: `lanseon-apt` 같은 아무 이름
   - **Database Password**: 긴 비밀번호 (따로 적어 두기만 하고 어디에도 넣지 않아요)
   - **Region**: `Northeast Asia (Seoul)`
   - 요금제: **Free**
3. **Create new project**를 누르고 1~2분 기다려요.

### 2. `supabase/schema.sql` 붙여넣기

1. 왼쪽 메뉴에서 **SQL Editor** → **New query**를 눌러요.
2. 이 저장소의 `supabase/schema.sql` 파일 내용을 **통째로** 복사해서 붙여넣어요.
3. **Run**을 눌러요. 아래쪽에 `Success. No rows returned`가 나오면 끝이에요.

여러 번 다시 붙여넣어도 괜찮아요.
- 글 · 꾸민 방 · 인증 기록 · 관리자가 넣은 금지어는 그대로 남아요.
- 함수 · 규칙 · 파일 금지어만 새로 고쳐져요.

### 3. 익명 로그인 켜기

1. 왼쪽 메뉴에서 **Authentication** → **Sign In / Providers**로 가요.
2. **Allow anonymous sign-ins**를 켜고 **Save**를 눌러요.

게임은 회원가입 없이 기기마다 '익명 손님' 한 명으로 로그인해요. 이 손님이 인스타 댓글로 인증하면 그 아이디의 주인이 돼요.
- 다른 휴대폰이나 다른 브라우저에서는 다시 인증해야 해요.
- 익명 로그인은 Supabase가 IP당 시간 제한을 걸어 둬요 (**Authentication → Rate Limits**). 그대로 두면 돼요.

### 4. 주소와 anon 키를 `config.js`에

1. 프로젝트 화면 위쪽의 **Connect** 버튼, 또는 **Project Settings → Data API**에서 **Project URL**을 복사해요.
2. **Project Settings → API Keys**에서 **anon public** 키(또는 **Publishable key**)를 복사해요.
3. `config.js`를 이렇게 바꾸고 main에 올려요.

```js
supabase: { url: 'https://abcdefgh.supabase.co', anonKey: 'eyJhbGciOi…' },
```

GitHub Pages가 1~2분 안에 새로 올라가면 💬 동네 수다가 보여요.

### 5. 관리자 정하기 (처음 한 번)

1. 내 휴대폰으로 게임 주소 끝에 `?admin`을 붙여 열어요. 예: `https://○○.github.io/comment-apartment/index.html?admin`
2. 오른쪽 위 **🛠️ 관리자**를 누르면 "이 기기는 아직 관리자가 아니에요"와 함께 **이 기기 번호**와 SQL 한 줄이 나와요.
3. **📋 SQL 복사**를 누르고, Supabase **SQL Editor**에 붙여넣은 뒤 **Run**을 눌러요.
   ```sql
   insert into public.owners (uid, role) values ('이-기기-번호', 'admin')
   on conflict (uid) do update set role = 'admin';
   ```
4. 게임을 새로고침하면 관리자 화면이 열려요.

관리자 화면에서 할 수 있는 것:
- 최근 메시지와 신고된 메시지 보기
- 메시지 숨기기 · 지우기
- 사람 24시간 금지 · 영구 금지 · 풀기
- **🔒 전체 잠그기**: 채팅 전체 잠금
- 금지어 추가 · 빼기

브라우저 데이터를 지우거나 기기를 바꾸면 기기 번호가 바뀌어요. 그때는 3번을 다시 해요.
관리자를 빼려면 이렇게 해요: `update public.owners set role = null where uid = '기기-번호';`

### 6. 인증 확인 연결 (-lanseon-inbox)

- 주민이 **✋ 내 방이에요**를 누르면 `인증 4821` 같은 코드가 나와요. 주민은 최신 릴스에 그 코드를 댓글로 달아요.
- 그 댓글은 **-lanseon-inbox** 저장소의 GitHub Actions(`verify.yml`, 10분마다)가 확인해요. 확인되면 `owners`에 적고, 게임에 바로 "✅ 인증됐어요!"가 떠요.
- -lanseon-inbox의 Secrets에 아래 두 값을 넣어요. 넣는 법은 그쪽 README에 있어요.
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_KEY` (service_role / secret 키)
- 무료 프로젝트는 일주일 동안 아무도 안 쓰면 잠들어요. 10분마다 도는 확인 작업이 깨워 둬요.

### 금지어 늘리기

1. `js/chat-rules.js`의 `WORDS` 목록에 낱말을 더해요. 한글·영어 소문자·숫자만, 띄어쓰기 없이 써요.
   - 띄어쓰기 · 점 · 초성 · 전각 글자로 피해 가는 것은 저절로 막혀요.
   - 막으면 안 되는 낱말(예: `시발점`)은 `EXCEPT` 목록에 넣어요.
2. `npm test`로 확인해요.
3. `npm run sql`을 실행해요. `supabase/schema.sql`의 '자동 생성' 부분이 새로 만들어져요.
4. Supabase SQL Editor에 `schema.sql`을 다시 통째로 붙여넣고 **Run**을 눌러요.

급하면 관리자 화면 **🔤 금지어** 탭에서 바로 넣어도 돼요. 넣는 즉시 서버에서 막혀요.

### Supabase 없이 미리 보기 (`?mock`)

주소 끝에 붙이면 가짜 서버로 화면을 볼 수 있어요. 아무것도 저장되지 않아요.

| 주소 끝 | 보이는 것 |
|---|---|
| `?mock` | 아직 인증 안 한 손님 (채팅은 읽기만) |
| `?mock=me&id=아이디` | 그 아이디로 인증된 상태 (꾸미기 · 채팅 쓰기) |
| `?mock=code&id=아이디` | 인증 코드 `4821`, 6초 뒤 자동으로 "인증됐어요" |
| `?mock=wait` | 인증 코드가 확인되지 않고 계속 기다림 |
| `?mock=me&admin` | 관리자 화면 (신고 · 금지 예시 포함) |
| `?mock=me,night` / `?mock=me,locked` / `?mock=me,banned` | 밤 쉬는 시간 / 전체 잠금 / 금지된 사람 |

### 안전장치 요약 (주민 중 초·중학생이 많아요)

**쓰기 규칙**
- 모든 쓰기는 서버의 규칙(RLS)과 함수로만 돼요. 브라우저는 anon 키만 가져요.
- 채팅은 내 방 인증을 한 주민만 쓸 수 있어요. 읽기는 누구나 해요.
- 한 줄 80자, 10초에 1번, 하루 100번까지 쓸 수 있어요.
- 밤 12시~아침 7시(한국 시간)에는 쓸 수 없어요.
- 메시지는 24시간 뒤 지워져요.
- 1:1 채팅 · 귓속말 · 친구 추가는 없어요.

**보내기 전 검사** (브라우저와 서버 둘 다. 기준은 서버)
- 막는 것: 전화번호와 숫자 나열, 링크, @태그, 다른 앱 아이디, 만나자·사는 곳·나이·학교·사진 얘기, 욕설·비하·성적인 말
- 띄어쓰기 · 특수문자 · 초성으로 피해 가도 막혀요.

**신고**
- 메시지를 길게 누르면 신고할 수 있어요.
- 서로 다른 인증 주민 3명이 신고하면 그 메시지는 바로 숨겨지고, 쓴 사람은 24시간 금지돼요.
- 이렇게 3번 쌓이면 영구 금지예요.

**그 밖에**
- 남의 방은 꾸밀 수 없어요 (그 아이디로 인증한 기기만).
- 꾸민 방은 정해진 모양의 선택지만 저장돼요. 글자 입력은 없어요.
- 릴스(`reel.html`)는 늘 댓글로 지어 준 원래 방을 써요. `config.reel.useCustomRooms: true`일 때만 꾸민 방이 나와요.
