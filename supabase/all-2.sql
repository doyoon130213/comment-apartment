-- 랜선아파트 Supabase 2/2 (자동 생성 · npm run sql) — all-1.sql 을 먼저, 그다음 all-2.sql 을 SQL 창에 통째로 붙여넣고 Run
-- 고칠 때는 이 파일이 아니라 아래 원래 파일을 고치고 npm run sql 로 다시 만들어요 · 몇 번을 다시 붙여도 글·방·계정·코인 기록은 그대로예요
-- 이 파일에 든 것: 003_coins.sql → 004_economy.sql → 005_trade.sql → 006_office.sql → 007_doorlock.sql

-- ==================== 003_coins.sql ====================
-- 🪙 랜선아파트 Supabase 설정 3 — 코인 · 상점(가방) · 집 넓히기(5단계) · 꾸민 집 v2 · 미니게임 랭킹
--
-- 쓰는 법: schema.sql → 002_accounts.sql 다음에 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 코인·가방·집 단계·점수·꾸민 방은 그대로 두고 함수·규칙만 새로 고쳐요.
--   · ⚠️ schema.sql 이나 002_accounts.sql 을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 (순서: schema → 002 → 003)
--   · 아이템 목록·가격(js/room-items.js)이나 코인 규칙(js/coin-rules.js)을 고쳤으면 먼저 `npm run sql` → 아래 '자동 생성' 부분이 바뀌어요.
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 안전 설계 (주민 중 초·중학생이 많아요)
--   · 코인은 게임 안에서만 써요. 진짜 돈·결제·현금으로 바꾸기 없음. 개인정보도 새로 받지 않아요
--   · 계정 로그인(닉네임 + 비밀번호 · 익명 아님)한 사람만 코인을 모으고 써요 · 정지 중이면 못 벌고 못 써요
--   · 표(wallets·runs·scores·bag·houses)는 브라우저가 직접 못 읽고 못 써요 → 아래 함수(RPC)로만 (안에서 다시 확인)
--   · 미니게임: 시작할 때 서버가 시각을 적고(run_start) 끝날 때(run_finish) 시간·점수가 말이 되는지 봐요 · 한 판 한 번 · 하루 코인 한도
--   · 랭킹: 닉네임 · 캐릭터 · ✅ · 점수만 (신고 3명으로 숨겨진 계정 · 정지한 계정은 빼요)
--   · 집 넓히기·꾸민 집(v2)은 ✅ 인증한 내 방만 · 가진 아이템과 산 집 단계 안에서만 저장돼요 (rooms 표에 직접 써도 트리거가 막아요)
--   · 탈퇴하면 코인·가방·점수·집 단계도 같이 지워져요 (profiles 를 지우면 따라 지워져요)

-- ============================================================================================
-- 0. 먼저 schema.sql · 002_accounts.sql 이 있어야 해요
-- ============================================================================================
do $f$
begin
  if to_regclass('public.rooms') is null or to_regclass('public.profiles') is null then
    raise exception '먼저 supabase/schema.sql → 002_accounts.sql 을 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

-- ============================================================================================
-- 1. 규칙 (자동 생성 — 손으로 고치지 말고 js/coin-rules.js · js/room-items.js 를 고친 뒤 npm run sql)
-- ============================================================================================
-- ▼ 자동 생성 (npm run sql): coins
-- 코인 숫자 규칙 (js/coin-rules.js COIN)
create or replace function public.coin_conf(k text) returns int language sql immutable as $f$
  select ('{"gap_sec":3,"attend":50,"streak_step":10,"streak_max":7}'::jsonb ->> k)::int
$f$;
-- 게임마다: per 점수 몇 점에 1코인 · max 한 판 최대 · dur 게임 시간 · cap 가장 큰 점수 · min_sec 이보다 빨리 끝나면 코인 없음 (없는 게임 = null)
create or replace function public.coin_game(g text, k text) returns int language sql immutable as $f$
  select ('{"parcel":{"per":4,"max":60,"dur":40,"cap":1000,"min_sec":37},"recycle":{"per":5,"max":60,"dur":45,"cap":1100,"min_sec":42},"cats":{"per":25,"max":60,"dur":90,"cap":1700,"min_sec":8}}'::jsonb -> g ->> k)::int
$f$;
-- ▲ 자동 생성 끝: coins

-- ▼ 자동 생성 (npm run sql): items
-- 상점 (js/room-items.js SHOP · 188가지) — 값(코인) · 가질 수 있는 수 (팔지 않는 것 = null)
create or replace function public.shop_price(k text) returns int language sql immutable as $f$
  select ('{"xtree":{"p":120,"c":5},"gifts":{"p":30,"c":5},"fireplace":{"p":300,"c":2},"snowman":{"p":60,"c":5},"stockings":{"p":20,"c":5},"snowglobe":{"p":40,"c":5},"xwreath":{"p":30,"c":5},"sled":{"p":80,"c":5},"reindeer":{"p":50,"c":5},"ginger":{"p":40,"c":5},"garland":{"p":25,"c":5},"xbell":{"p":30,"c":5},"cocoa":{"p":15,"c":5},"hsofa":{"p":250,"c":2},"canopy":{"p":200,"c":2},"hmirror":{"p":60,"c":5},"ribbon":{"p":20,"c":5},"bunny":{"p":40,"c":5},"neonheart":{"p":80,"c":5},"starlights":{"p":50,"c":5},"dessert":{"p":150,"c":5},"farch":{"p":180,"c":5},"balloons":{"p":30,"c":5},"cloudlamp":{"p":60,"c":5},"musicbox":{"p":90,"c":5},"bowchair":{"p":80,"c":5},"ctable":{"p":100,"c":5},"espresso":{"p":220,"c":2},"cupshelf":{"p":70,"c":5},"pendant":{"p":80,"c":5},"radio":{"p":50,"c":5},"turntable":{"p":160,"c":5},"bookshelf":{"p":180,"c":5},"rattan":{"p":90,"c":5},"menuboard":{"p":40,"c":5},"showcase":{"p":200,"c":2},"candlewarm":{"p":30,"c":5},"monstera":{"p":70,"c":5},"dripset":{"p":40,"c":5},"gchair":{"p":150,"c":5},"gdesk":{"p":300,"c":2},"arcade":{"p":400,"c":2},"beanbag":{"p":60,"c":5},"rgbbar":{"p":50,"c":5},"figshelf":{"p":200,"c":2},"poster":{"p":20,"c":5},"claw":{"p":350,"c":2},"headset":{"p":30,"c":5},"retrotv":{"p":120,"c":5},"keyboard":{"p":40,"c":5},"rocket":{"p":50,"c":5},"gacha":{"p":180,"c":5},"olive":{"p":90,"c":5},"cactus":{"p":25,"c":5},"hangplant":{"p":40,"c":5},"veggie":{"p":120,"c":5},"gbench":{"p":150,"c":5},"fountain":{"p":260,"c":2},"wcan":{"p":15,"c":5},"sunflower":{"p":50,"c":5},"fence":{"p":40,"c":5},"birdhouse":{"p":40,"c":5},"glights":{"p":50,"c":5},"hammock":{"p":220,"c":2},"mushlamp":{"p":45,"c":5},"grassmat":{"p":60,"c":5},"fridge":{"p":160,"c":5},"stove":{"p":140,"c":5},"ksink":{"p":120,"c":5},"dtable":{"p":110,"c":5},"dchair":{"p":40,"c":5},"mwave":{"p":50,"c":5},"kettle":{"p":15,"c":5},"fruitbowl":{"p":20,"c":5},"toaster":{"p":25,"c":5},"spicerack":{"p":30,"c":5},"pots":{"p":35,"c":5},"tub":{"p":260,"c":2},"basin":{"p":120,"c":5},"laundry":{"p":180,"c":5},"bmirror":{"p":50,"c":5},"towel":{"p":20,"c":5},"duck":{"p":10,"c":5},"bamboo":{"p":30,"c":5},"bmat":{"p":15,"c":5},"basket":{"p":25,"c":5},"upiano":{"p":380,"c":2},"drumkit":{"p":320,"c":2},"eguitar":{"p":90,"c":5},"amp":{"p":60,"c":5},"micstand":{"p":30,"c":5},"cello":{"p":150,"c":5},"jukebox":{"p":300,"c":2},"speaker":{"p":80,"c":5},"metronome":{"p":20,"c":5},"vinylwall":{"p":30,"c":5},"petcat":{"p":120,"c":5},"petdog":{"p":120,"c":5},"catree":{"p":160,"c":5},"dogbed":{"p":50,"c":5},"doghouse":{"p":140,"c":5},"aquarium":{"p":220,"c":2},"birdcage":{"p":80,"c":5},"hamster":{"p":40,"c":5},"petbowl":{"p":10,"c":5},"yarnball":{"p":10,"c":5},"grandclock":{"p":250,"c":2},"globe":{"p":40,"c":5},"phono":{"p":140,"c":5},"typewriter":{"p":25,"c":5},"chandelier":{"p":260,"c":2},"armchair":{"p":130,"c":5},"trunk":{"p":70,"c":5},"candelabra":{"p":30,"c":5},"wclock":{"p":30,"c":5},"cabinet":{"p":160,"c":5},"camptent":{"p":240,"c":2},"campfire":{"p":90,"c":5},"campchair":{"p":50,"c":5},"lantern":{"p":20,"c":5},"cooler":{"p":35,"c":5},"stump":{"p":25,"c":5},"logpile":{"p":50,"c":5},"flagline":{"p":20,"c":5},"scope":{"p":90,"c":5},"hikepack":{"p":30,"c":5},"gpiano":{"p":500,"c":2},"chalkbd":{"p":40,"c":5},"readlamp":{"p":45,"c":5},"bookcart":{"p":60,"c":5},"bkladder":{"p":180,"c":5},"studydesk":{"p":90,"c":5},"pencilcup":{"p":10,"c":5},"hourglass":{"p":25,"c":5},"certif":{"p":20,"c":5},"worldmap":{"p":35,"c":5},"artease":{"p":70,"c":5},"paintcan":{"p":15,"c":5},"sculpt":{"p":110,"c":5},"palwall":{"p":25,"c":5},"wheel":{"p":130,"c":5},"artrack":{"p":80,"c":5},"spotlamp":{"p":50,"c":5},"canvases":{"p":30,"c":5},"runmachine":{"p":220,"c":2},"gymball":{"p":20,"c":5},"hoop":{"p":70,"c":5},"skateboard":{"p":35,"c":5},"surfboard":{"p":90,"c":5},"pingpong":{"p":260,"c":2},"trophy":{"p":40,"c":5},"yogamat":{"p":20,"c":5},"beachchair":{"p":60,"c":5},"parasol":{"p":70,"c":5},"sandcastle":{"p":40,"c":5},"shells":{"p":10,"c":5},"lifering":{"p":25,"c":5},"anchor":{"p":25,"c":5},"boatmodel":{"p":35,"c":5},"buoylamp":{"p":40,"c":5},"planetlamp":{"p":90,"c":5},"moonlamp":{"p":60,"c":5},"starproj":{"p":70,"c":5},"ufo":{"p":80,"c":5},"satellite":{"p":45,"c":5},"meteor":{"p":30,"c":5},"astrodoll":{"p":50,"c":5},"paper:dot":{"p":30,"c":1},"paper:heart":{"p":40,"c":1},"paper:star":{"p":40,"c":1},"paper:check":{"p":40,"c":1},"paper:cloud":{"p":50,"c":1},"paper:leaf":{"p":50,"c":1},"paper:snow":{"p":50,"c":1},"paper:brick":{"p":60,"c":1},"floor:checker":{"p":50,"c":1},"floor:pastel":{"p":50,"c":1},"floor:herring":{"p":60,"c":1},"floor:grass":{"p":60,"c":1},"floor:marble":{"p":80,"c":1},"rug:heart":{"p":30,"c":1},"rug:cloud":{"p":30,"c":1},"rug:star":{"p":30,"c":1},"rug:rainbow":{"p":40,"c":1},"view:night":{"p":80,"c":1},"view:snow":{"p":100,"c":1},"view:blossom":{"p":100,"c":1},"view:aurora":{"p":150,"c":1}}'::jsonb -> k ->> 'p')::int
$f$;
create or replace function public.shop_cap(k text) returns int language sql immutable as $f$
  select ('{"xtree":{"p":120,"c":5},"gifts":{"p":30,"c":5},"fireplace":{"p":300,"c":2},"snowman":{"p":60,"c":5},"stockings":{"p":20,"c":5},"snowglobe":{"p":40,"c":5},"xwreath":{"p":30,"c":5},"sled":{"p":80,"c":5},"reindeer":{"p":50,"c":5},"ginger":{"p":40,"c":5},"garland":{"p":25,"c":5},"xbell":{"p":30,"c":5},"cocoa":{"p":15,"c":5},"hsofa":{"p":250,"c":2},"canopy":{"p":200,"c":2},"hmirror":{"p":60,"c":5},"ribbon":{"p":20,"c":5},"bunny":{"p":40,"c":5},"neonheart":{"p":80,"c":5},"starlights":{"p":50,"c":5},"dessert":{"p":150,"c":5},"farch":{"p":180,"c":5},"balloons":{"p":30,"c":5},"cloudlamp":{"p":60,"c":5},"musicbox":{"p":90,"c":5},"bowchair":{"p":80,"c":5},"ctable":{"p":100,"c":5},"espresso":{"p":220,"c":2},"cupshelf":{"p":70,"c":5},"pendant":{"p":80,"c":5},"radio":{"p":50,"c":5},"turntable":{"p":160,"c":5},"bookshelf":{"p":180,"c":5},"rattan":{"p":90,"c":5},"menuboard":{"p":40,"c":5},"showcase":{"p":200,"c":2},"candlewarm":{"p":30,"c":5},"monstera":{"p":70,"c":5},"dripset":{"p":40,"c":5},"gchair":{"p":150,"c":5},"gdesk":{"p":300,"c":2},"arcade":{"p":400,"c":2},"beanbag":{"p":60,"c":5},"rgbbar":{"p":50,"c":5},"figshelf":{"p":200,"c":2},"poster":{"p":20,"c":5},"claw":{"p":350,"c":2},"headset":{"p":30,"c":5},"retrotv":{"p":120,"c":5},"keyboard":{"p":40,"c":5},"rocket":{"p":50,"c":5},"gacha":{"p":180,"c":5},"olive":{"p":90,"c":5},"cactus":{"p":25,"c":5},"hangplant":{"p":40,"c":5},"veggie":{"p":120,"c":5},"gbench":{"p":150,"c":5},"fountain":{"p":260,"c":2},"wcan":{"p":15,"c":5},"sunflower":{"p":50,"c":5},"fence":{"p":40,"c":5},"birdhouse":{"p":40,"c":5},"glights":{"p":50,"c":5},"hammock":{"p":220,"c":2},"mushlamp":{"p":45,"c":5},"grassmat":{"p":60,"c":5},"fridge":{"p":160,"c":5},"stove":{"p":140,"c":5},"ksink":{"p":120,"c":5},"dtable":{"p":110,"c":5},"dchair":{"p":40,"c":5},"mwave":{"p":50,"c":5},"kettle":{"p":15,"c":5},"fruitbowl":{"p":20,"c":5},"toaster":{"p":25,"c":5},"spicerack":{"p":30,"c":5},"pots":{"p":35,"c":5},"tub":{"p":260,"c":2},"basin":{"p":120,"c":5},"laundry":{"p":180,"c":5},"bmirror":{"p":50,"c":5},"towel":{"p":20,"c":5},"duck":{"p":10,"c":5},"bamboo":{"p":30,"c":5},"bmat":{"p":15,"c":5},"basket":{"p":25,"c":5},"upiano":{"p":380,"c":2},"drumkit":{"p":320,"c":2},"eguitar":{"p":90,"c":5},"amp":{"p":60,"c":5},"micstand":{"p":30,"c":5},"cello":{"p":150,"c":5},"jukebox":{"p":300,"c":2},"speaker":{"p":80,"c":5},"metronome":{"p":20,"c":5},"vinylwall":{"p":30,"c":5},"petcat":{"p":120,"c":5},"petdog":{"p":120,"c":5},"catree":{"p":160,"c":5},"dogbed":{"p":50,"c":5},"doghouse":{"p":140,"c":5},"aquarium":{"p":220,"c":2},"birdcage":{"p":80,"c":5},"hamster":{"p":40,"c":5},"petbowl":{"p":10,"c":5},"yarnball":{"p":10,"c":5},"grandclock":{"p":250,"c":2},"globe":{"p":40,"c":5},"phono":{"p":140,"c":5},"typewriter":{"p":25,"c":5},"chandelier":{"p":260,"c":2},"armchair":{"p":130,"c":5},"trunk":{"p":70,"c":5},"candelabra":{"p":30,"c":5},"wclock":{"p":30,"c":5},"cabinet":{"p":160,"c":5},"camptent":{"p":240,"c":2},"campfire":{"p":90,"c":5},"campchair":{"p":50,"c":5},"lantern":{"p":20,"c":5},"cooler":{"p":35,"c":5},"stump":{"p":25,"c":5},"logpile":{"p":50,"c":5},"flagline":{"p":20,"c":5},"scope":{"p":90,"c":5},"hikepack":{"p":30,"c":5},"gpiano":{"p":500,"c":2},"chalkbd":{"p":40,"c":5},"readlamp":{"p":45,"c":5},"bookcart":{"p":60,"c":5},"bkladder":{"p":180,"c":5},"studydesk":{"p":90,"c":5},"pencilcup":{"p":10,"c":5},"hourglass":{"p":25,"c":5},"certif":{"p":20,"c":5},"worldmap":{"p":35,"c":5},"artease":{"p":70,"c":5},"paintcan":{"p":15,"c":5},"sculpt":{"p":110,"c":5},"palwall":{"p":25,"c":5},"wheel":{"p":130,"c":5},"artrack":{"p":80,"c":5},"spotlamp":{"p":50,"c":5},"canvases":{"p":30,"c":5},"runmachine":{"p":220,"c":2},"gymball":{"p":20,"c":5},"hoop":{"p":70,"c":5},"skateboard":{"p":35,"c":5},"surfboard":{"p":90,"c":5},"pingpong":{"p":260,"c":2},"trophy":{"p":40,"c":5},"yogamat":{"p":20,"c":5},"beachchair":{"p":60,"c":5},"parasol":{"p":70,"c":5},"sandcastle":{"p":40,"c":5},"shells":{"p":10,"c":5},"lifering":{"p":25,"c":5},"anchor":{"p":25,"c":5},"boatmodel":{"p":35,"c":5},"buoylamp":{"p":40,"c":5},"planetlamp":{"p":90,"c":5},"moonlamp":{"p":60,"c":5},"starproj":{"p":70,"c":5},"ufo":{"p":80,"c":5},"satellite":{"p":45,"c":5},"meteor":{"p":30,"c":5},"astrodoll":{"p":50,"c":5},"paper:dot":{"p":30,"c":1},"paper:heart":{"p":40,"c":1},"paper:star":{"p":40,"c":1},"paper:check":{"p":40,"c":1},"paper:cloud":{"p":50,"c":1},"paper:leaf":{"p":50,"c":1},"paper:snow":{"p":50,"c":1},"paper:brick":{"p":60,"c":1},"floor:checker":{"p":50,"c":1},"floor:pastel":{"p":50,"c":1},"floor:herring":{"p":60,"c":1},"floor:grass":{"p":60,"c":1},"floor:marble":{"p":80,"c":1},"rug:heart":{"p":30,"c":1},"rug:cloud":{"p":30,"c":1},"rug:star":{"p":30,"c":1},"rug:rainbow":{"p":40,"c":1},"view:night":{"p":80,"c":1},"view:snow":{"p":100,"c":1},"view:blossom":{"p":100,"c":1},"view:aurora":{"p":150,"c":1}}'::jsonb -> k ->> 'c')::int
$f$;
-- 집 단계 (js/room-items.js HOUSE): 그 단계로 넓히는 값 · 꾸미기 아이템 수
create or replace function public.house_price(lv int) returns int language sql immutable as $f$
  select (array[0, 150, 400, 800, 1200])[lv]
$f$;
create or replace function public.house_max(lv int) returns int language sql immutable as $f$
  select (array[12, 22, 32, 44, 56])[lv]
$f$;
-- ▲ 자동 생성 끝: items

-- ▼ 자동 생성 (npm run sql): room2
-- 아이템 자리 범위 [x0, x1, z0, z1] (js/room-items.js spaceBox · 넓힌 집 g 2 · 그 단계에 없는 공간 = null)
create or replace function public.space_box(s text, lv int) returns numeric[] language sql immutable as $f$
  select case
    when 'main' = s and lv = 1 then array[-1.8, 2.8, -1.8, 2.8]::numeric[]
    when 'main' = s and lv = 2 then array[-1.8, 5.3, -1.8, 2.8]::numeric[]
    when 'main' = s and lv = 3 then array[-1.8, 5.3, -1.8, 2.8]::numeric[]
    when 'main' = s and lv = 4 then array[-1.8, 5.3, -1.8, 2.8]::numeric[]
    when 'main' = s and lv = 5 then array[-1.8, 5.3, -1.8, 2.8]::numeric[]
    when 'loft' = s and lv = 3 then array[-1.8, 5.3, -1.8, -0.25]::numeric[]
    when 'loft' = s and lv = 4 then array[-1.8, 5.3, -1.8, -0.25]::numeric[]
    when 'loft' = s and lv = 5 then array[-1.8, 5.3, -1.8, -0.25]::numeric[]
    when 'bed' = s and lv = 4 then array[-1.8, 5.3, 3.3, 6.4]::numeric[]
    when 'bed' = s and lv = 5 then array[-1.8, 5.3, 3.3, 6.4]::numeric[]
    when 'bal' = s and lv = 5 then array[5.8, 7.28, -1.8, 2.8]::numeric[]
    else null end
$f$;
-- 예전 치수 (g 없는 방 · js/room-items.js spaceBox1 · 저장해 둔 예전 방도 그대로 맞아요)
create or replace function public.space_box1(s text, lv int) returns numeric[] language sql immutable as $f$
  select case
    when 'main' = s and lv = 1 then array[-1.8, 1.8, -1.8, 1.8]::numeric[]
    when 'main' = s and lv = 2 then array[-1.8, 3.8, -1.8, 1.8]::numeric[]
    when 'main' = s and lv = 3 then array[-1.8, 3.8, -1.8, 1.8]::numeric[]
    when 'main' = s and lv = 4 then array[-1.8, 3.8, -1.8, 1.8]::numeric[]
    when 'main' = s and lv = 5 then array[-1.8, 3.8, -1.8, 1.8]::numeric[]
    when 'loft' = s and lv = 3 then array[-1.8, 3.8, -1.8, -0.25]::numeric[]
    when 'loft' = s and lv = 4 then array[-1.8, 3.8, -1.8, -0.25]::numeric[]
    when 'loft' = s and lv = 5 then array[-1.8, 3.8, -1.8, -0.25]::numeric[]
    when 'bed' = s and lv = 4 then array[-1.8, 3.8, 2.2, 4.8]::numeric[]
    when 'bed' = s and lv = 5 then array[-1.8, 3.8, 2.2, 4.8]::numeric[]
    when 'bal' = s and lv = 5 then array[4.25, 5.35, -1.8, 1.8]::numeric[]
    else null end
$f$;
-- 꾸민 집 v2 JSON 모양 검사 (js/room-items.js checkRoom2 와 같아요)
create or replace function public.room_ok2(j jsonb) returns boolean language plpgsql immutable set search_path = public, pg_temp as $f$
declare p jsonb; ks text; lv int; deco int := 0; bx numeric[]; base jsonb := '{}'::jsonb; k text; n int; x numeric; z numeric; r numeric; g2 boolean;
begin
  if j is null or jsonb_typeof(j) is distinct from 'object' then return false; end if;
  if octet_length(j::text) > 10000 then return false; end if;
  select string_agg(t, ',' order by t collate "C") into ks from jsonb_object_keys(j) t;
  g2 := j ? 'g';
  if ks is distinct from (case when g2 then 'bed,curtain,fairy,fairyc,floor,floor2,floorc,floorc2,g,items,lamp,lv,paper,paper2,rug,rugc,v,view,wall,wall2,win,winc' else 'bed,curtain,fairy,fairyc,floor,floor2,floorc,floorc2,items,lamp,lv,paper,paper2,rug,rugc,v,view,wall,wall2,win,winc' end) then return false; end if;
  if g2 and (j->'g') is distinct from '2'::jsonb then return false; end if;
  if (j->'v') is distinct from '2'::jsonb then return false; end if;
  if jsonb_typeof(j->'lv') is distinct from 'number' or (j->>'lv')::numeric not in (1, 2, 3, 4, 5) then return false; end if;
  lv := (j->>'lv')::numeric::int;
  if jsonb_typeof(j->'fairy') is distinct from 'boolean' then return false; end if;
  if jsonb_typeof(j->'paper') is distinct from 'string' or not ((j->>'paper') = any (array['plaster', 'stripe', 'diamond', 'wainscot', 'dot', 'heart', 'star', 'check', 'cloud', 'leaf', 'snow', 'brick'])) then return false; end if;
  if jsonb_typeof(j->'paper2') is distinct from 'string' or not ((j->>'paper2') = any (array['plaster', 'stripe', 'diamond', 'wainscot', 'dot', 'heart', 'star', 'check', 'cloud', 'leaf', 'snow', 'brick'])) then return false; end if;
  if jsonb_typeof(j->'floor') is distinct from 'string' or not ((j->>'floor') = any (array['wood', 'tile', 'carpet', 'checker', 'pastel', 'herring', 'grass', 'marble'])) then return false; end if;
  if jsonb_typeof(j->'floor2') is distinct from 'string' or not ((j->>'floor2') = any (array['wood', 'tile', 'carpet', 'checker', 'pastel', 'herring', 'grass', 'marble'])) then return false; end if;
  if jsonb_typeof(j->'rug') is distinct from 'string' or not ((j->>'rug') = any (array['round', 'rect', 'none', 'heart', 'cloud', 'star', 'rainbow'])) then return false; end if;
  if jsonb_typeof(j->'view') is distinct from 'string' or not ((j->>'view') = any (array['sunset', 'night', 'snow', 'blossom', 'aurora'])) then return false; end if;
  if jsonb_typeof(j->'win') is distinct from 'string' or not ((j->>'win') = any (array['none', 'ribbon', 'star', 'heart', 'wreath'])) then return false; end if;
  if jsonb_typeof(j->'wall') is distinct from 'string' or not ((j->>'wall') = any (array['cream', 'mold', 'pale', 'peach', 'coral', 'gold', 'plum', 'lilac', 'indigo', 'green', 'lg', 'blue', 'gray'])) then return false; end if;
  if jsonb_typeof(j->'wall2') is distinct from 'string' or not ((j->>'wall2') = any (array['cream', 'mold', 'pale', 'peach', 'coral', 'gold', 'plum', 'lilac', 'indigo', 'green', 'lg', 'blue', 'gray'])) then return false; end if;
  if jsonb_typeof(j->'floorc') is distinct from 'string' or not ((j->>'floorc') = any (array['brown', 'mold', 'cream', 'gray', 'lilac', 'coral', 'peach', 'plum', 'green', 'indigo', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'floorc2') is distinct from 'string' or not ((j->>'floorc2') = any (array['brown', 'mold', 'cream', 'gray', 'lilac', 'coral', 'peach', 'plum', 'green', 'indigo', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'rugc') is distinct from 'string' or not ((j->>'rugc') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'lilac', 'lg', 'indigo', 'pale', 'peach', 'blue', 'cream'])) then return false; end if;
  if jsonb_typeof(j->'bed') is distinct from 'string' or not ((j->>'bed') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'indigo', 'lilac', 'peach', 'lg', 'pale', 'blue', 'cream', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'curtain') is distinct from 'string' or not ((j->>'curtain') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'indigo', 'lilac', 'peach', 'lg', 'pale', 'blue', 'cream', 'dark'])) then return false; end if;
  if jsonb_typeof(j->'fairyc') is distinct from 'string' or not ((j->>'fairyc') = any (array['mix', 'gold', 'pale', 'peach', 'coral', 'orange', 'blue', 'lilac', 'lg'])) then return false; end if;
  if jsonb_typeof(j->'lamp') is distinct from 'string' or not ((j->>'lamp') = any (array['warm', 'warm2', 'gold', 'pale', 'peach', 'coral', 'blue', 'lilac'])) then return false; end if;
  if jsonb_typeof(j->'winc') is distinct from 'string' or not ((j->>'winc') = any (array['coral', 'gold', 'orange', 'pale', 'plum', 'blue', 'lg', 'cream'])) then return false; end if;
  if jsonb_typeof(j->'items') is distinct from 'array' then return false; end if;
  for p in select value from jsonb_array_elements(j->'items') loop
    if jsonb_typeof(p) is distinct from 'object' then return false; end if;
    select string_agg(t, ',' order by t collate "C") into ks from jsonb_object_keys(p) t;
    if ks is distinct from 'c,k,r,s,x,z' then return false; end if;
    if jsonb_typeof(p->'k') is distinct from 'string' or jsonb_typeof(p->'s') is distinct from 'string' or jsonb_typeof(p->'c') is distinct from 'string' then return false; end if;
    if jsonb_typeof(p->'x') is distinct from 'number' or jsonb_typeof(p->'z') is distinct from 'number' or jsonb_typeof(p->'r') is distinct from 'number' then return false; end if;
    k := p->>'k'; x := (p->>'x')::numeric; z := (p->>'z')::numeric; r := (p->>'r')::numeric;
    if not (k = any (array['bed', 'desk', 'lamp', 'shelf', 'frame', 'sofa', 'table', 'xtree', 'gifts', 'fireplace', 'snowman', 'stockings', 'snowglobe', 'xwreath', 'sled', 'reindeer', 'ginger', 'garland', 'xbell', 'cocoa', 'hsofa', 'canopy', 'hmirror', 'ribbon', 'bunny', 'neonheart', 'starlights', 'dessert', 'farch', 'balloons', 'cloudlamp', 'musicbox', 'bowchair', 'ctable', 'espresso', 'cupshelf', 'pendant', 'radio', 'turntable', 'bookshelf', 'rattan', 'menuboard', 'showcase', 'candlewarm', 'monstera', 'dripset', 'gchair', 'gdesk', 'arcade', 'beanbag', 'rgbbar', 'figshelf', 'poster', 'claw', 'headset', 'retrotv', 'keyboard', 'rocket', 'gacha', 'olive', 'cactus', 'hangplant', 'veggie', 'gbench', 'fountain', 'wcan', 'sunflower', 'fence', 'birdhouse', 'glights', 'hammock', 'mushlamp', 'grassmat', 'fridge', 'stove', 'ksink', 'dtable', 'dchair', 'mwave', 'kettle', 'fruitbowl', 'toaster', 'spicerack', 'pots', 'tub', 'basin', 'laundry', 'bmirror', 'towel', 'duck', 'bamboo', 'bmat', 'basket', 'upiano', 'drumkit', 'eguitar', 'amp', 'micstand', 'cello', 'jukebox', 'speaker', 'metronome', 'vinylwall', 'petcat', 'petdog', 'catree', 'dogbed', 'doghouse', 'aquarium', 'birdcage', 'hamster', 'petbowl', 'yarnball', 'grandclock', 'globe', 'phono', 'typewriter', 'chandelier', 'armchair', 'trunk', 'candelabra', 'wclock', 'cabinet', 'camptent', 'campfire', 'campchair', 'lantern', 'cooler', 'stump', 'logpile', 'flagline', 'scope', 'hikepack', 'gpiano', 'chalkbd', 'readlamp', 'bookcart', 'bkladder', 'studydesk', 'pencilcup', 'hourglass', 'certif', 'worldmap', 'artease', 'paintcan', 'sculpt', 'palwall', 'wheel', 'artrack', 'spotlamp', 'canvases', 'runmachine', 'gymball', 'hoop', 'skateboard', 'surfboard', 'pingpong', 'trophy', 'yogamat', 'beachchair', 'parasol', 'sandcastle', 'shells', 'lifering', 'anchor', 'boatmodel', 'buoylamp', 'planetlamp', 'moonlamp', 'starproj', 'ufo', 'satellite', 'meteor', 'astrodoll', 'laptop', 'office', 'books', 'chalkboard', 'backpack:school', 'mortarboard', 'telescope', 'microscope', 'guitar', 'piano', 'drums', 'violin', 'violin:sax', 'mic', 'headphones', 'disco', 'easel', 'camera', 'camera:video', 'game', 'tv', 'boardgame', 'yarn', 'fandom', 'goods', 'plushpile', 'teddy', 'vanity', 'rack', 'bags', 'tent', 'fishing', 'bicycle', 'bicycle:moto', 'board', 'board:snow', 'ball', 'ball:basket', 'ball:base', 'ball:volley', 'ball:tennis', 'ball:golf', 'ball:bowl', 'dumbbell', 'treadmill', 'yoga', 'punch', 'dojang', 'backpack', 'suitcase', 'cat', 'dog', 'fishtank', 'pony', 'plant', 'plant:wheat', 'flowers', 'candles', 'coffee', 'coffee:tea', 'coffee:bubble', 'cake', 'cooking', 'tangerine', 'mintchoco', 'medical', 'medical:tooth', 'parcels', 'toolbox'])) then return false; end if;
    if not ((p->>'c') = '' or (p->>'c') = any (array['orange', 'gold', 'green', 'plum', 'coral', 'indigo', 'lilac', 'peach', 'lg', 'pale', 'blue', 'cream', 'dark'])) then return false; end if;
    if r <> trunc(r) or r < 0 or r > 7 then return false; end if;
    bx := case when g2 then public.space_box(p->>'s', lv) else public.space_box1(p->>'s', lv) end;
    if bx is null or x < bx[1] or x > bx[2] or z < bx[3] or z > bx[4] then return false; end if;
    if k = any (array['bed', 'desk', 'lamp', 'shelf', 'frame', 'sofa', 'table']) then
      n := coalesce((base->>k)::int, 0) + 1;
      if n > 3 then return false; end if;
      base := base || jsonb_build_object(k, n);
    else
      deco := deco + 1;
    end if;
  end loop;
  if deco > public.house_max(lv) then return false; end if;
  return true;
end $f$;
-- ▲ 자동 생성 끝: room2

-- ============================================================================================
-- 2. 테이블 (이미 있으면 그대로 · 지우지 않아요)
-- ============================================================================================
-- 🪙 지갑 (계정마다 하나)
create table if not exists public.wallets (
  uid uuid primary key references public.profiles (uid) on delete cascade,
  coins int not null default 0 check (coins >= 0),
  total int not null default 0,                -- 지금까지 모은 코인
  day date,                                     -- '오늘' (한국 날짜) — 바뀌면 아래 둘을 0 으로
  day_coins int not null default 0,             -- 오늘 게임으로 모은 코인
  day_runs int not null default 0,              -- 오늘 시작한 판
  attend_day date,                              -- 마지막 출석한 날
  streak int not null default 0,                -- 이어서 출석한 날 수
  updated_at timestamptz not null default now()
);
-- 🎮 판 (시작 → 끝 한 번 · 하루 지나면 지워요)
create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  uid uuid not null references public.profiles (uid) on delete cascade,
  game text not null,
  started_at timestamptz not null default now(),
  done boolean not null default false
);
create index if not exists runs_uid_idx on public.runs (uid, started_at desc);
-- 🏆 점수 (게임마다 · 이번 주(월요일, 한국) · 역대(2000-01-03))
create table if not exists public.scores (
  uid uuid not null references public.profiles (uid) on delete cascade,
  game text not null,
  wk date not null,
  best int not null check (best >= 0),
  at timestamptz not null default now(),
  primary key (uid, game, wk)
);
create index if not exists scores_rank_idx on public.scores (game, wk, best desc);
-- 🛍️ 가방 (산 아이템 · 벽지 등은 'paper:heart' 처럼)
create table if not exists public.bag (
  uid uuid not null references public.profiles (uid) on delete cascade,
  item text not null check (char_length(item) between 1 and 40),
  n int not null default 1 check (n between 0 and 9),
  at timestamptz not null default now(),
  primary key (uid, item)
);
-- 🏠 집 단계 (✅ 인증한 방 아이디마다 · 넓힌 계정이 탈퇴하면 처음(1단계)으로)
create table if not exists public.houses (
  handle text primary key check (handle ~ '^[a-z0-9._]{1,30}$'),
  lv int not null default 1 check (lv between 1 and 5),
  uid uuid references public.profiles (uid) on delete cascade,
  at timestamptz not null default now()
);

-- ============================================================================================
-- 3. 꾸민 방 검사를 v1(schema.sql room_ok) + v2(room_ok2) 로 넓혀요
--    (schema.sql 을 다시 붙여도 표는 그대로라서 이 검사도 그대로 남아요 · 이 파일을 붙일 때마다 다시 걸어요)
-- ============================================================================================
create or replace function public.room_ok_any(j jsonb) returns boolean language sql immutable as $f$
  select case when (j -> 'v') = '2'::jsonb then public.room_ok2(j) else public.room_ok(j) end
$f$;
alter table public.rooms drop constraint if exists rooms_data_ok;
alter table public.rooms add constraint rooms_data_ok check (public.room_ok_any(data)) not valid;
do $f$
begin
  alter table public.rooms validate constraint rooms_data_ok;
exception when others then
  raise notice '예전 모양의 방이 있어서 검사는 새로 쓰는 방부터 해요';
end $f$;

-- ============================================================================================
-- 4. 도우미 함수
-- ============================================================================================
create or replace function public.kst_day() returns date language sql stable as $f$
  select (now() at time zone 'Asia/Seoul')::date
$f$;
create or replace function public.kst_week() returns date language sql stable as $f$
  select date_trunc('week', now() at time zone 'Asia/Seoul')::date
$f$;
-- 역대 기록 칸
create or replace function public.all_time() returns date language sql immutable as $f$
  select date '2000-01-03'
$f$;
-- 코인을 모으는 사람 = 계정 로그인(익명 아님) · 프로필 있음 · 정지 아님 → uid (아니면 null)
create or replace function public.coin_uid() returns uuid language sql stable security definer set search_path = public, pg_temp as $f$
  select p.uid from public.profiles p
  where p.uid = auth.uid() and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
    and (p.suspended_until is null or p.suspended_until <= now())
$f$;
-- 왜 못 모으는지 (login · suspended)
create or replace function public.coin_why() returns text language sql stable security definer set search_path = public, pg_temp as $f$
  select case when exists (select 1 from public.profiles p where p.uid = auth.uid() and p.suspended_until > now()) then 'suspended' else 'login' end
$f$;
-- 지갑 (없으면 만들고 · 날짜가 바뀌었으면 오늘 칸을 0 으로)
create or replace function public.wallet_of(p_uid uuid) returns public.wallets language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare w public.wallets; d date := public.kst_day();
begin
  insert into public.wallets (uid, day) values (p_uid, d) on conflict (uid) do nothing;
  select * into w from public.wallets where uid = p_uid for update;
  if w.day is distinct from d then
    update public.wallets set day = d, day_coins = 0, day_runs = 0 where uid = p_uid returning * into w;
  end if;
  return w;
end $f$;
-- 출석 코인 (연속 n일째 · js/coin-rules.js attendCoins 와 같아요)
create or replace function public.attend_coins(st int) returns int language sql immutable as $f$
  select public.coin_conf('attend') + public.coin_conf('streak_step') * (least(greatest(1, st), public.coin_conf('streak_max')) - 1)
$f$;
-- 랭킹에 보이는 계정 (신고로 숨겨지지 않았고 · 정지 아님)
create or replace function public.rank_visible(p public.profiles) returns boolean language sql stable as $f$
  select p.flagged_at is null and (p.suspended_until is null or p.suspended_until <= now())
$f$;
-- 꾸민 집(v2)을 저장할 수 있는지: 집 단계 · 가방 (null = 괜찮아요 · '#lv' = 집 단계가 모자라요 · 그 밖 = 모자란 아이템)
--   늘 '지금 로그인한 사람' 기준 (남의 가방은 못 봐요)
create or replace function public.house_missing(p_handle text, p_data jsonb) returns text language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); lv int; need jsonb := '{}'::jsonb; k text; n int; have int; p jsonb;
begin
  if (p_data -> 'v') is distinct from '2'::jsonb then return null; end if;
  select coalesce((select x.lv from public.houses x where x.handle = p_handle), 1) into lv;
  if (p_data ->> 'lv')::numeric > lv then return '#lv'; end if;
  for p in select value from jsonb_array_elements(p_data -> 'items') loop
    k := p ->> 'k';
    if public.shop_price(k) is not null then need := need || jsonb_build_object(k, coalesce((need ->> k)::int, 0) + 1); end if;
  end loop;
  foreach k in array array['paper:' || (p_data ->> 'paper'), 'paper:' || (p_data ->> 'paper2'), 'floor:' || (p_data ->> 'floor'), 'floor:' || (p_data ->> 'floor2'),
                           'rug:' || (p_data ->> 'rug'), 'view:' || (p_data ->> 'view')] loop
    if public.shop_price(k) is not null then need := need || jsonb_build_object(k, 1); end if;
  end loop;
  for k, n in select key, value::int from jsonb_each_text(need) loop
    select coalesce((select b.n from public.bag b where b.uid = me and b.item = k), 0) into have;
    if have < n then return k; end if;
  end loop;
  return null;
end $f$;

-- 꾸민 방(v2)을 rooms 표에 직접 써도 가방·집 단계를 넘지 못하게 (관리자 SQL · GitHub Actions 는 그대로)
create or replace function public.rooms_coins() returns trigger language plpgsql security definer set search_path = public, pg_temp as $f$
declare miss text;
begin
  if auth.uid() is null or (new.data -> 'v') is distinct from '2'::jsonb or not public.room_ok_any(new.data) then return new; end if;   -- 모양이 틀리면 CHECK 가 막아요
  miss := public.house_missing(new.handle, new.data);
  if miss is not null then raise exception 'house %', miss using errcode = 'P0003'; end if;
  return new;
end $f$;
drop trigger if exists rooms_coins on public.rooms;
create trigger rooms_coins before insert or update on public.rooms for each row execute function public.rooms_coins();

-- ============================================================================================
-- 5. RLS — 정책 없음 = 브라우저는 표를 직접 못 읽고 못 써요 (함수로만)
-- ============================================================================================
alter table public.wallets enable row level security;
alter table public.runs enable row level security;
alter table public.scores enable row level security;
alter table public.bag enable row level security;
alter table public.houses enable row level security;

-- ============================================================================================
-- 6. 코인 함수 (브라우저에서 부르는 RPC)
-- ============================================================================================
-- 내 지갑: { ok, coins, total, today, cap, attend{ done, streak, next }, bag{ 열쇠: 개수 }, house{ handle, lv } | null }
create or replace function public.coin_status() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); w public.wallets; h text; lv int; bg jsonb; d date := public.kst_day(); st int; nx int;
begin
  if me is null then return jsonb_build_object('ok', false, 'err', public.coin_why(), 'v', 1); end if;
  w := public.wallet_of(me);
  select o.handle into h from public.owners o where o.uid = me;
  if h is not null then select coalesce((select x.lv from public.houses x where x.handle = h), 1) into lv; end if;
  select coalesce(jsonb_object_agg(b.item, b.n), '{}'::jsonb) into bg from public.bag b where b.uid = me and b.n > 0;
  st := case when w.attend_day >= d - 1 then w.streak else 0 end;
  nx := public.attend_coins(case when w.attend_day = d - 1 then w.streak + 1 when w.attend_day = d then w.streak else 1 end);
  return jsonb_build_object('ok', true, 'v', 1, 'coins', w.coins, 'total', w.total, 'today', w.day_coins,
    'attend', jsonb_build_object('done', w.attend_day is not distinct from d, 'streak', st, 'next', nx),
    'bag', bg, 'house', case when h is null then null else jsonb_build_object('handle', h, 'lv', lv) end);
end $f$;

-- 📅 출석 (하루 한 번 · 이어서 오면 조금씩 더)
create or replace function public.attend() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); w public.wallets; d date := public.kst_day(); st int; got int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  w := public.wallet_of(me);
  if w.attend_day is not distinct from d then return jsonb_build_object('ok', false, 'err', 'done', 'coins', w.coins, 'streak', w.streak); end if;
  st := case when w.attend_day = d - 1 then w.streak + 1 else 1 end;
  got := public.attend_coins(st);
  update public.wallets set coins = coins + got, total = total + got, attend_day = d, streak = st, updated_at = now() where uid = me returning * into w;
  return jsonb_build_object('ok', true, 'got', got, 'coins', w.coins, 'streak', st);
end $f$;

-- 🎮 미니게임 시작 → 판 번호 (3초에 한 번 · 하루 판 수 한도 없음 · 2026-12-08)
create or replace function public.run_start(p_game text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); w public.wallets; last timestamptz; rid uuid;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if public.coin_game(p_game, 'per') is null then return public.j(false, 'game'); end if;
  w := public.wallet_of(me);
  select max(r.started_at) into last from public.runs r where r.uid = me;
  if last > now() - make_interval(secs => public.coin_conf('gap_sec')) then return public.j(false, 'slow'); end if;
  delete from public.runs r where r.uid = me and r.started_at < now() - interval '1 day';
  insert into public.runs (uid, game) values (me, p_game) returning id into rid;
  update public.wallets set day_runs = day_runs + 1 where uid = me;
  return jsonb_build_object('ok', true, 'id', rid);
end $f$;

-- 🏁 미니게임 끝 → 코인 + 점수 (이번 주 · 역대) + 이번 주 순위
create or replace function public.run_finish(p_id uuid, p_score int) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); r public.runs; w public.wallets; sec numeric; g text; got int := 0;
  wk_ date := public.kst_week(); bw int; ba int; nw boolean := false; na boolean := false; rk int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into r from public.runs where id = p_id and uid = me for update;
  if r.id is null then return public.j(false, 'run'); end if;
  if r.done then return public.j(false, 'done'); end if;
  update public.runs set done = true where id = p_id;
  g := r.game;
  sec := extract(epoch from now() - r.started_at);
  if p_score is null or p_score < 0 or p_score > public.coin_game(g, 'cap') then return public.j(false, 'score'); end if;
  if sec < public.coin_game(g, 'min_sec') or sec > 1800 then return public.j(false, 'time'); end if;
  w := public.wallet_of(me);
  if p_score > 0 then got := greatest(0, least(public.coin_game(g, 'max'), p_score / public.coin_game(g, 'per'))); end if;
  if got > 0 then
    update public.wallets set coins = coins + got, total = total + got, day_coins = day_coins + got, updated_at = now() where uid = me returning * into w;
  end if;
  select s.best into bw from public.scores s where s.uid = me and s.game = g and s.wk = wk_;
  select s.best into ba from public.scores s where s.uid = me and s.game = g and s.wk = public.all_time();
  if p_score > 0 and (bw is null or p_score > bw) then
    insert into public.scores (uid, game, wk, best) values (me, g, wk_, p_score) on conflict (uid, game, wk) do update set best = excluded.best, at = now();
    bw := p_score; nw := true;
  end if;
  if p_score > 0 and (ba is null or p_score > ba) then
    insert into public.scores (uid, game, wk, best) values (me, g, public.all_time(), p_score) on conflict (uid, game, wk) do update set best = excluded.best, at = now();
    ba := p_score; na := true;
  end if;
  if bw is not null then
    select 1 + count(*) into rk from public.scores s join public.profiles p on p.uid = s.uid
      where s.game = g and s.wk = wk_ and s.best > bw and public.rank_visible(p);
  end if;
  return jsonb_build_object('ok', true, 'got', got, 'coins', w.coins, 'today', w.day_coins,
    'week', bw, 'all', ba, 'new_week', nw, 'new_all', na, 'rank', rk);
end $f$;

-- 🛍️ 사기 (가방에 하나 더 · 아이템마다 가질 수 있는 수가 있어요)
create or replace function public.buy(p_item text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); pr int := public.shop_price(p_item); cp int := public.shop_cap(p_item); w public.wallets; n int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if pr is null then return public.j(false, 'item'); end if;
  select coalesce((select b.n from public.bag b where b.uid = me and b.item = p_item), 0) into n;
  if n >= cp then return public.j(false, 'cap'); end if;
  w := public.wallet_of(me);
  if w.coins < pr then return jsonb_build_object('ok', false, 'err', 'coins', 'coins', w.coins); end if;
  update public.wallets set coins = coins - pr, updated_at = now() where uid = me returning * into w;
  insert into public.bag (uid, item, n) values (me, p_item, 1) on conflict (uid, item) do update set n = public.bag.n + 1, at = now();
  return jsonb_build_object('ok', true, 'coins', w.coins, 'item', p_item, 'n', n + 1);
end $f$;

-- 🏠 집 넓히기 (✅ 인증한 내 방 · 한 단계씩 · 5단계까지)
create or replace function public.house_up() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); h text; lv int; pr int; w public.wallets;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select o.handle into h from public.owners o where o.uid = me;
  if h is null then return public.j(false, 'owner'); end if;
  select coalesce((select x.lv from public.houses x where x.handle = h), 1) into lv;
  if lv >= 5 then return public.j(false, 'max'); end if;
  pr := public.house_price(lv + 1);
  w := public.wallet_of(me);
  if w.coins < pr then return jsonb_build_object('ok', false, 'err', 'coins', 'coins', w.coins, 'price', pr); end if;
  update public.wallets set coins = coins - pr, updated_at = now() where uid = me returning * into w;
  insert into public.houses (handle, lv, uid) values (h, lv + 1, me) on conflict (handle) do update set lv = excluded.lv, uid = excluded.uid, at = now();
  return jsonb_build_object('ok', true, 'lv', lv + 1, 'coins', w.coins, 'handle', h);
end $f$;

-- 🎨 꾸민 집 저장 (v1·v2 · security invoker → RLS 가 '주인만' · CHECK 가 모양 · 여기서 가방·집 단계)
create or replace function public.save_house(p_handle text, p_data jsonb) returns jsonb language plpgsql volatile security invoker set search_path = public, pg_temp as $f$
declare miss text;
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  if not public.owns(p_handle) then return public.j(false, 'owner'); end if;
  if not public.room_ok_any(p_data) then return public.j(false, 'shape'); end if;
  miss := public.house_missing(p_handle, p_data);
  if miss = '#lv' then return public.j(false, 'level'); end if;
  if miss is not null then return jsonb_build_object('ok', false, 'err', 'bag', 'item', miss); end if;
  insert into public.rooms (handle, data) values (p_handle, p_data)
    on conflict (handle) do update set data = excluded.data;
  return public.j(true);
exception when sqlstate 'P0001' then return public.j(false, 'slow');
end $f$;

-- 🏡 집 단계 목록 (단지 화면 창가 꽃상자 · 누구나) → { 아이디: 단계 } (2단계 이상만)
create or replace function public.house_levels() returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select coalesce(jsonb_object_agg(handle, lv), '{}'::jsonb) from public.houses where lv >= 2
$f$;

-- 🏆 랭킹 (게임마다 · 이번 주 / 역대 · 위 20명 + 내 순위) — 누구나 볼 수 있어요
create or replace function public.ranks(p_game text, p_week boolean default true) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare wk_ date := case when p_week then public.kst_week() else public.all_time() end; me uuid := auth.uid(); list jsonb; mine jsonb;
begin
  if public.coin_game(p_game, 'per') is null then return public.j(false, 'game'); end if;
  with v as (
    select s.uid, s.best, s.at, p.nickname, p.animal, p.color, p.pid,
      exists (select 1 from public.owners o where o.uid = s.uid and o.handle is not null) as ok
    from public.scores s join public.profiles p on p.uid = s.uid
    where s.game = p_game and s.wk = wk_ and public.rank_visible(p)
  ), r as (
    select v.*, rank() over (order by v.best desc) as rk, row_number() over (order by v.best desc, v.at asc) as rn from v
  )
  select coalesce(jsonb_agg(jsonb_build_object('rank', r.rk, 'nick', r.nickname, 'animal', r.animal, 'color', r.color, 'pid', r.pid, 'v', r.ok, 'score', r.best,
      'me', me is not null and r.uid = me) order by r.rn), '[]'::jsonb)
    into list from r where r.rn <= 20;
  with v as (
    select s.uid, s.best from public.scores s join public.profiles p on p.uid = s.uid
    where s.game = p_game and s.wk = wk_ and public.rank_visible(p)
  )
  select jsonb_build_object('rank', 1 + (select count(*) from v x where x.best > v.best), 'score', v.best) into mine from v where me is not null and v.uid = me;
  return jsonb_build_object('ok', true, 'game', p_game, 'week', p_week, 'list', list, 'me', mine);
end $f$;

-- ============================================================================================
-- 7. 관리자 (?admin) — 코인 지우기 (장난으로 모은 것 같을 때) · 관리자만
-- ============================================================================================
create or replace function public.admin_coins(p_uid uuid, p_coins int) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if not exists (select 1 from public.profiles where uid = p_uid) then return public.j(false, 'account'); end if;
  perform public.wallet_of(p_uid);
  update public.wallets set coins = greatest(0, least(coalesce(p_coins, 0), 1000000)), updated_at = now() where uid = p_uid;
  if coalesce(p_coins, 0) = 0 then delete from public.scores where uid = p_uid; end if;   -- 0 으로 = 랭킹에서도 빼요
  return public.j(true);
end $f$;

-- ============================================================================================
-- 8. 권한 — 표·함수마다 누가 쓸 수 있는지 (Supabase 기본값보다 좁게)
-- ============================================================================================
revoke all on table public.wallets, public.runs, public.scores, public.bag, public.houses from anon, authenticated;
grant all on table public.wallets, public.runs, public.scores, public.bag, public.houses to service_role;

revoke all on function public.coin_conf(text), public.coin_game(text, text), public.shop_price(text), public.shop_cap(text), public.house_price(int), public.house_max(int),
  public.space_box(text, int), public.space_box1(text, int), public.room_ok2(jsonb), public.room_ok_any(jsonb),
  public.kst_day(), public.kst_week(), public.all_time(), public.coin_uid(), public.coin_why(), public.wallet_of(uuid), public.attend_coins(int), public.rank_visible(public.profiles),
  public.house_missing(text, jsonb), public.rooms_coins(),
  public.coin_status(), public.attend(), public.run_start(text), public.run_finish(uuid, int), public.buy(text), public.house_up(), public.save_house(text, jsonb),
  public.house_levels(), public.ranks(text, boolean), public.admin_coins(uuid, int)
  from public, anon, authenticated;
-- 누구나 (로그인 전에도): 랭킹 · 집 단계 목록(꽃상자) · 숫자 규칙
grant execute on function public.ranks(text, boolean), public.house_levels(), public.coin_conf(text), public.coin_game(text, text),
  public.kst_week(), public.all_time(), public.rank_visible(public.profiles) to anon, authenticated;
-- 로그인한 사람 (안에서 계정인지 다시 봐요): 지갑 · 출석 · 판 · 사기 · 집 넓히기 · 꾸민 집 저장 · 관리자
--   room_ok_any · room_ok2 · space_box(1) · house_max · shop_price · house_missing · rooms_coins 는 표 검사(CHECK)·트리거·save_house(security invoker)에서 써요
grant execute on function public.coin_status(), public.attend(), public.run_start(text), public.run_finish(uuid, int), public.buy(text), public.house_up(),
  public.save_house(text, jsonb), public.admin_coins(uuid, int),
  public.room_ok_any(jsonb), public.room_ok2(jsonb), public.space_box(text, int), public.space_box1(text, int), public.house_max(int), public.shop_price(text), public.house_missing(text, jsonb), public.rooms_coins()
  to authenticated;

-- ==================== 004_economy.sql ====================
-- 💰 랜선아파트 Supabase 설정 4 — 경제: 오늘의 일거리 · 월세 · 이웃 방 구경 · 👍 좋아요 · 단지 동전 줍기 · 되팔기 · 🏪 장터(주민끼리 거래) · 🎰 행운 오락실
--
-- 쓰는 법: schema.sql → 002_accounts.sql → 003_coins.sql 다음에 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 코인·장터 물건·좋아요 기록은 그대로 두고 함수·규칙만 새로 고쳐요.
--   · ⚠️ 앞 파일(schema · 002 · 003)을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 (순서: schema → 002 → 003 → 004)
--   · 숫자 규칙(js/econ-rules.js)을 고쳤으면 먼저 `npm run sql` → 아래 '자동 생성' 부분이 바뀌어요.
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 안전 설계 (주민 중 초·중학생이 많아요)
--   · 코인은 게임 안에서만 써요. 진짜 돈·결제·현금으로 바꾸기 없음 · 코인을 남에게 보내는 기능은 없어요
--   · 장터: 값은 상점 값의 50~150% 안에서만 · 사고팔 때 대화 없음 (닉네임·캐릭터만) · 신고로 숨겨진 계정·정지 계정 물건은 안 보여요
--   · 오락실: 한 판·하루 건 코인·하루 판 수 한도 · 관리자가 끌 수 있어요 · 결과는 서버가 정해요 (화면은 보여 주기만)
--   · 표는 브라우저가 직접 못 읽고 못 써요 → 아래 함수(RPC)로만 (안에서 다시 확인) · 탈퇴하면 같이 지워져요

-- ============================================================================================
-- 0. 먼저 schema.sql · 002_accounts.sql · 003_coins.sql 이 있어야 해요
-- ============================================================================================
do $f$
begin
  if to_regclass('public.wallets') is null or to_regclass('public.bag') is null or to_regclass('public.app_settings') is null then
    raise exception '먼저 supabase/schema.sql → 002_accounts.sql → 003_coins.sql 을 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

-- ============================================================================================
-- 1. 규칙 (자동 생성 — 손으로 고치지 말고 js/econ-rules.js 를 고친 뒤 npm run sql)
-- ============================================================================================
-- ▼ 자동 생성 (npm run sql): econ
-- 경제 숫자 규칙 (js/econ-rules.js ECON)
create or replace function public.econ_conf(k text) returns int language sql immutable as $f$
  select ('{"visit_coin":6,"like_give":3,"like_get":12,"rent_base":30,"rent_per_lv":40,"pickup_n":12,"pickup_coin":10,"sell_pct":50,"quests_per_day":3,"market_min":50,"market_max":150,"market_fee":10,"market_list":5,"market_days":3,"market_buys":10,"arcade_on":1,"arcade_min":10,"arcade_max":100,"arcade_day":0,"arcade_plays":0}'::jsonb ->> k)::int
$f$;
-- 오늘의 일거리 (순서 그대로 · 받은 일거리 비트도 이 순서)
create or replace function public.econ_quest_ids() returns text[] language sql immutable as $f$
  select array['parcel', 'recycle', 'cats', 'runs3', 'visit3', 'like2', 'pick3', 'attend']::text[]
$f$;
create or replace function public.econ_quest(id text) returns jsonb language sql immutable as $f$
  select '{"parcel":{"kind":"run:parcel","n":1,"coin":50},"recycle":{"kind":"run:recycle","n":1,"coin":50},"cats":{"kind":"run:cats","n":1,"coin":60},"runs3":{"kind":"run:any","n":3,"coin":80},"visit3":{"kind":"visit","n":3,"coin":50},"like2":{"kind":"like","n":2,"coin":40},"pick3":{"kind":"pick","n":3,"coin":50},"attend":{"kind":"attend","n":1,"coin":30}}'::jsonb -> id
$f$;
-- 🎰 오락실 게임 (동전 배율 · 슬롯 표[1000번 중, 배%, 종류] · 룰렛 칸 배%)
create or replace function public.econ_game(g text) returns jsonb language sql immutable as $f$
  select '{"coin":{"pay":190},"slot":{"table":[[10,2500,"jack"],[50,600,"three"],[250,150,"two"]],"icons":["👑","🏠","🌙","⭐","🍀","🔔"]},"wheel":{"slots":[0,50,0,150,0,200,50,300]}}'::jsonb -> g
$f$;
-- ▲ 자동 생성 끝: econ

-- ============================================================================================
-- 2. 테이블 (이미 있으면 그대로 · 지우지 않아요)
-- ============================================================================================
-- 📋 오늘 한 것 (계정 · 한국 날짜마다 한 줄 · 7일 지나면 지워요)
create table if not exists public.econ_day (
  uid uuid not null references public.profiles (uid) on delete cascade,
  day date not null,
  visits int not null default 0,          -- 코인 받은 이웃 방 구경
  gave int not null default 0,            -- 누른 좋아요
  got int not null default 0,             -- 받은 좋아요 (코인 받은 것)
  picks int not null default 0,           -- 주운 동전 (비트)
  rent boolean not null default false,    -- 월세 받음
  claimed int not null default 0,         -- 받은 일거리 (비트 · ECON.quests 순서)
  bet int not null default 0,             -- 오락실에 건 코인
  plays int not null default 0,           -- 오락실 판 수
  buys int not null default 0,            -- 장터에서 산 수
  primary key (uid, day)
);
-- 🪙 단지 동전은 1시간마다 새로 (2026-12-08 · picks = 그 시간에 주운 동전 비트)
alter table public.econ_day add column if not exists pick_hr int not null default -1;   -- picks 가 어느 시간(한국 0~23) 것인지
alter table public.econ_day add column if not exists pick_cnt int not null default 0;   -- 오늘 주운 동전 수 (일거리용)
-- 👀 오늘 구경한 방 (같은 방은 하루 한 번만 코인)
create table if not exists public.econ_visits (
  uid uuid not null references public.profiles (uid) on delete cascade,
  day date not null,
  handle text not null check (handle ~ '^[a-z0-9._]{1,30}$'),
  primary key (uid, day, handle)
);
-- 👍 좋아요 (한 사람이 한 방에 하루 한 번 · 방마다 모두 몇 개인지 보여요)
create table if not exists public.room_likes (
  uid uuid not null references public.profiles (uid) on delete cascade,
  handle text not null check (handle ~ '^[a-z0-9._]{1,30}$'),
  day date not null,
  at timestamptz not null default now(),
  primary key (uid, handle, day)
);
create index if not exists room_likes_handle_idx on public.room_likes (handle);
-- 🏪 장터 (올린 물건은 가방에서 빠져서 맡겨져요 · 팔리면 산 사람 가방으로 · 기한이 지나면 내 가방으로)
create table if not exists public.market (
  id bigserial primary key,
  seller uuid not null references public.profiles (uid) on delete cascade,
  item text not null check (char_length(item) between 1 and 40),
  price int not null check (price between 1 and 100000),
  at timestamptz not null default now(),
  ends timestamptz not null,
  buyer uuid references public.profiles (uid) on delete set null,
  sold_at timestamptz,
  back boolean not null default false     -- 내 가방으로 돌아옴 (취소·기한 끝)
);
create index if not exists market_open_idx on public.market (item, price) where sold_at is null and not back;
create index if not exists market_seller_idx on public.market (seller, at desc);
-- 🎰 오락실 기록 (관리자 확인용 · 30일 지나면 지워요)
create table if not exists public.arcade_log (
  id bigserial primary key,
  uid uuid not null references public.profiles (uid) on delete cascade,
  game text not null,
  bet int not null,
  win int not null,
  at timestamptz not null default now()
);
create index if not exists arcade_log_at_idx on public.arcade_log (at desc);
-- 🎰 오락실 스위치·한도 (관리자가 ?admin 에서 바꿔요 · 처음 값은 js/econ-rules.js)
alter table public.app_settings add column if not exists arcade_on boolean;
alter table public.app_settings add column if not exists arcade_min int;
alter table public.app_settings add column if not exists arcade_max int;
alter table public.app_settings add column if not exists arcade_day int;
alter table public.app_settings add column if not exists arcade_plays int;
update public.app_settings set arcade_on = coalesce(arcade_on, public.econ_conf('arcade_on') = 1), arcade_min = coalesce(arcade_min, public.econ_conf('arcade_min')),
  arcade_max = coalesce(arcade_max, public.econ_conf('arcade_max')), arcade_day = coalesce(arcade_day, public.econ_conf('arcade_day')),
  arcade_plays = coalesce(arcade_plays, public.econ_conf('arcade_plays')) where id = 1;
-- 2026-12-07: 받는 코인을 올리면서 오락실 기본 한도도 올렸어요 → 예전 기본값(5·30·300·40) 그대로인 서버만 새 값으로 (관리자가 바꾼 값은 그대로)
update public.app_settings set arcade_min = public.econ_conf('arcade_min'), arcade_max = public.econ_conf('arcade_max'), arcade_day = public.econ_conf('arcade_day'), arcade_plays = public.econ_conf('arcade_plays')
  where id = 1 and arcade_min = 5 and arcade_max = 30 and arcade_day = 300 and arcade_plays = 40;
-- 2026-12-08: 오락실 하루 한도 없음 (0 = 없음) → 예전 기본값(하루 1,000 · 60판) 그대로인 서버만 한 번 0으로 (관리자가 바꾼 값·나중에 다시 건 한도는 그대로)
alter table public.app_settings add column if not exists arcade_v int not null default 0;
update public.app_settings set arcade_day = 0, arcade_plays = 0 where id = 1 and arcade_v < 2 and arcade_day = 1000 and arcade_plays = 60;
update public.app_settings set arcade_v = 2 where id = 1 and arcade_v < 2;

alter table public.econ_day enable row level security;
alter table public.econ_visits enable row level security;
alter table public.room_likes enable row level security;
alter table public.market enable row level security;
alter table public.arcade_log enable row level security;

-- ============================================================================================
-- 3. 도우미
-- ============================================================================================
-- 한국 시각 (0~23) · 켜진 비트 수 (2026-12-08 · 단지 동전 1시간마다)
create or replace function public.kst_hour() returns int language sql stable as $f$
  select extract(hour from now() at time zone 'Asia/Seoul')::int
$f$;
create or replace function public.bit_n(p int) returns int language sql immutable as $f$
  select coalesce(length(replace((p::bit(32))::text, '0', '')), 0)
$f$;
-- 오늘 한 것 (없으면 만들어요 · 오래된 줄 정리)
create or replace function public.econ_of(p_uid uuid) returns public.econ_day language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare e public.econ_day; d date := public.kst_day();
begin
  insert into public.econ_day (uid, day) values (p_uid, d) on conflict (uid, day) do nothing;
  select * into e from public.econ_day where uid = p_uid and day = d for update;
  if random() < .02 then
    delete from public.econ_day where day < d - 7;
    delete from public.econ_visits where day < d - 1;
    delete from public.arcade_log where at < now() - interval '30 days';
  end if;
  return e;
end $f$;
-- 오늘의 일거리 (날짜 → 일거리 id 3개 · js/econ-rules.js questsOf 와 같은 식)
create or replace function public.quests_of(p_day date) returns text[] language plpgsql immutable as $f$
declare s text := to_char(p_day, 'YYYY-MM-DD'); h bigint := 0; ids text[] := public.econ_quest_ids(); n int := array_length(public.econ_quest_ids(), 1); out_ text[] := '{}'; k int := 0; i int; c text;
begin
  foreach c in array regexp_split_to_array(s, '') loop h := (h * 31 + ascii(c)) % 1000003; end loop;
  while coalesce(array_length(out_, 1), 0) < public.econ_conf('quests_per_day') and k < n * 2 loop
    i := ((h + k * 5) % n) + 1;
    if not (ids[i] = any(out_)) then out_ := out_ || ids[i]; end if;
    k := k + 1;
  end loop;
  return out_;
end $f$;
-- 일거리 진행 (지금까지 몇 번)
create or replace function public.quest_count(p_uid uuid, p_kind text) returns int language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare d date := public.kst_day(); t0 timestamptz := (public.kst_day()::timestamp at time zone 'Asia/Seoul'); e public.econ_day; n int := 0; b int;
begin
  select * into e from public.econ_day where uid = p_uid and day = d;
  if p_kind like 'run:%' then
    select count(*) into n from public.runs r where r.uid = p_uid and r.done and r.started_at >= t0 and (p_kind = 'run:any' or r.game = substr(p_kind, 5));
  elsif p_kind = 'visit' then n := coalesce(e.visits, 0);
  elsif p_kind = 'like' then n := coalesce(e.gave, 0);
  elsif p_kind = 'pick' then n := greatest(coalesce(e.pick_cnt, 0), public.bit_n(coalesce(e.picks, 0)));
  elsif p_kind = 'attend' then select case when w.attend_day = d then 1 else 0 end into n from public.wallets w where w.uid = p_uid;
  end if;
  return coalesce(n, 0);
end $f$;
-- 코인 더하기 (번 코인 · total 도) → 남은 코인
create or replace function public.coin_add(p_uid uuid, p_n int) returns int language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare w public.wallets;
begin
  perform public.wallet_of(p_uid);
  update public.wallets set coins = greatest(0, coins + p_n), total = total + greatest(0, p_n), updated_at = now() where uid = p_uid returning * into w;
  return w.coins;
end $f$;
-- 꾸민 집(저장된 것)에 놓인 수 — 팔거나 장터에 올릴 수 있는지 볼 때
create or replace function public.used_in_house(p_uid uuid, p_item text) returns int language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare h text; d jsonb; n int := 0; p jsonb; kind text := split_part(p_item, ':', 1); val text := split_part(p_item, ':', 2);
begin
  select o.handle into h from public.owners o where o.uid = p_uid;
  if h is null then return 0; end if;
  select r.data into d from public.rooms r where r.handle = h;
  if d is null or (d -> 'v') is distinct from '2'::jsonb then return 0; end if;
  if strpos(p_item, ':') > 0 then
    if kind = 'paper' and (d ->> 'paper' = val or d ->> 'paper2' = val) then return 1; end if;
    if kind = 'floor' and (d ->> 'floor' = val or d ->> 'floor2' = val) then return 1; end if;
    if kind in ('rug', 'view') and d ->> kind = val then return 1; end if;
    return 0;
  end if;
  for p in select value from jsonb_array_elements(d -> 'items') loop
    if p ->> 'k' = p_item then n := n + 1; end if;
  end loop;
  return n;
end $f$;
-- 가방에서 빼도 되는 수 (가진 수 - 꾸민 집에 놓인 수)
create or replace function public.bag_free(p_uid uuid, p_item text) returns int language sql stable security definer set search_path = public, pg_temp as $f$
  select greatest(0, coalesce((select b.n from public.bag b where b.uid = p_uid and b.item = p_item), 0) - public.used_in_house(p_uid, p_item))
$f$;
-- 오락실 설정 (관리자가 바꾼 값)
create or replace function public.arcade_set() returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select jsonb_build_object('on', coalesce(s.arcade_on, true), 'min', coalesce(s.arcade_min, public.econ_conf('arcade_min')), 'max', coalesce(s.arcade_max, public.econ_conf('arcade_max')),
    'day', coalesce(s.arcade_day, public.econ_conf('arcade_day')), 'plays', coalesce(s.arcade_plays, public.econ_conf('arcade_plays')))
  from public.app_settings s where s.id = 1
$f$;

-- ============================================================================================
-- 4. 경제 함수 (브라우저에서 부르는 RPC)
-- ============================================================================================
-- 오늘 벌기 현황: { ok, day, visits{n,coin}, likes{gave,got}, picks(이번 시간 비트), pick_hr, pick_cnt, rent{done,coin}, quests:[{id,n,need,coin,claimed}], arcade{on,min,max,day,used,plays,max_plays}, market{buys,max} }
create or replace function public.econ_status() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; qs jsonb := '[]'::jsonb; q text; i int; a jsonb := public.arcade_set(); lv int; h text; hr int := public.kst_hour();
begin
  if me is null then return jsonb_build_object('ok', false, 'err', public.coin_why(), 'arcade', a); end if;
  e := public.econ_of(me);
  foreach q in array public.quests_of(public.kst_day()) loop
    i := array_position(public.econ_quest_ids(), q) - 1;
    qs := qs || jsonb_build_object('id', q, 'n', least(public.quest_count(me, public.econ_quest(q) ->> 'kind'), (public.econ_quest(q) ->> 'n')::int),
      'need', (public.econ_quest(q) ->> 'n')::int, 'coin', (public.econ_quest(q) ->> 'coin')::int, 'claimed', (e.claimed >> i) & 1 = 1);
  end loop;
  select o.handle into h from public.owners o where o.uid = me;
  lv := case when h is null then 0 else coalesce((select x.lv from public.houses x where x.handle = h), 1) end;
  return jsonb_build_object('ok', true, 'day', public.kst_day(),
    'visits', jsonb_build_object('n', e.visits, 'coin', public.econ_conf('visit_coin')),
    'likes', jsonb_build_object('gave', e.gave, 'got', e.got),
    'picks', case when e.pick_hr = hr then e.picks else 0 end, 'pick_hr', hr, 'pick_cnt', greatest(e.pick_cnt, public.bit_n(e.picks)), 'pick_n', public.econ_conf('pickup_n'), 'pick_coin', public.econ_conf('pickup_coin'),
    'rent', jsonb_build_object('done', e.rent, 'coin', public.econ_conf('rent_base') + public.econ_conf('rent_per_lv') * lv),
    'quests', qs,
    'arcade', a || jsonb_build_object('used', e.bet, 'plays_used', e.plays),
    'market', jsonb_build_object('buys', e.buys, 'max', public.econ_conf('market_buys')));
end $f$;

-- 👀 이웃 방 구경 (내 방 빼고 · 같은 방은 하루 한 번 · 하루 한도 없음)
create or replace function public.visit_room(p_handle text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; d date := public.kst_day(); c int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if p_handle is null or p_handle !~ '^[a-z0-9._]{1,30}$' then return public.j(false, 'handle'); end if;
  if exists (select 1 from public.owners o where o.uid = me and o.handle = p_handle) then return public.j(false, 'mine'); end if;
  e := public.econ_of(me);
  insert into public.econ_visits (uid, day, handle) values (me, d, p_handle) on conflict do nothing;
  if not found then return public.j(false, 'done'); end if;
  update public.econ_day set visits = visits + 1 where uid = me and day = d;
  c := public.coin_add(me, public.econ_conf('visit_coin'));
  return jsonb_build_object('ok', true, 'got', public.econ_conf('visit_coin'), 'coins', c, 'n', e.visits + 1);
end $f$;

-- 👍 좋아요 (한 방에 하루 한 번 · 누른 사람 +like_give · ✅ 주인 +like_get · 하루 한도 없음)
create or replace function public.like_room(p_handle text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; d date := public.kst_day(); own uuid; oe public.econ_day; g1 int := 0; c int; total int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if p_handle is null or p_handle !~ '^[a-z0-9._]{1,30}$' then return public.j(false, 'handle'); end if;
  select o.uid into own from public.owners o where o.handle = p_handle limit 1;
  if own = me then return public.j(false, 'mine'); end if;
  e := public.econ_of(me);
  insert into public.room_likes (uid, handle, day) values (me, p_handle, d) on conflict do nothing;
  if not found then return public.j(false, 'done'); end if;
  update public.econ_day x set gave = x.gave + 1 where x.uid = me and x.day = d;
  g1 := public.econ_conf('like_give'); c := public.coin_add(me, g1);
  if own is not null and exists (select 1 from public.profiles p where p.uid = own and (p.suspended_until is null or p.suspended_until <= now())) then
    oe := public.econ_of(own);
    update public.econ_day x set got = x.got + 1 where x.uid = own and x.day = d;
    perform public.coin_add(own, public.econ_conf('like_get'));
  end if;
  select count(*) into total from public.room_likes where handle = p_handle;
  return jsonb_build_object('ok', true, 'got', g1, 'coins', c, 'likes', total);
end $f$;

-- 👍 방 좋아요 수 + 내가 오늘 눌렀는지 (누구나)
create or replace function public.room_likes_of(p_handle text) returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select jsonb_build_object('ok', true, 'likes', (select count(*) from public.room_likes where handle = p_handle),
    'mine', exists (select 1 from public.room_likes where handle = p_handle and uid = auth.uid() and day = public.kst_day()))
$f$;

-- 🏠 월세 (하루 한 번 · 10 + 집 단계 × 15 · ✅ 집이 없으면 10)
create or replace function public.collect_rent() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; h text; lv int := 0; got int; c int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  e := public.econ_of(me);
  if e.rent then return public.j(false, 'done'); end if;
  select o.handle into h from public.owners o where o.uid = me;
  if h is not null then lv := coalesce((select x.lv from public.houses x where x.handle = h), 1); end if;
  got := public.econ_conf('rent_base') + public.econ_conf('rent_per_lv') * lv;
  update public.econ_day set rent = true where uid = me and day = public.kst_day();
  c := public.coin_add(me, got);
  return jsonb_build_object('ok', true, 'got', got, 'coins', c, 'lv', lv);
end $f$;

-- 🪙 단지 동전 줍기 (0 ~ n-1 번 동전 · 1시간마다 새 동전 · 그 시간에 한 번씩)
create or replace function public.pick_coin(p_i int) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; c int; hr int := public.kst_hour(); pk int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if p_i is null or p_i < 0 or p_i >= public.econ_conf('pickup_n') then return public.j(false, 'coin'); end if;
  e := public.econ_of(me);
  pk := case when e.pick_hr = hr then e.picks else 0 end;
  if (pk >> p_i) & 1 = 1 then return public.j(false, 'done'); end if;
  update public.econ_day set picks = pk | (1 << p_i), pick_hr = hr, pick_cnt = greatest(pick_cnt, public.bit_n(picks)) + 1 where uid = me and day = public.kst_day();
  c := public.coin_add(me, public.econ_conf('pickup_coin'));
  return jsonb_build_object('ok', true, 'got', public.econ_conf('pickup_coin'), 'coins', c, 'picks', pk | (1 << p_i), 'pick_hr', hr);
end $f$;

-- 📋 일거리 받기 (오늘 일거리 · 다 했을 때 · 한 번)
create or replace function public.quest_claim(p_id text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); e public.econ_day; q jsonb := public.econ_quest(p_id); i int; got int; c int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if q is null or not (p_id = any(public.quests_of(public.kst_day()))) then return public.j(false, 'quest'); end if;
  e := public.econ_of(me);
  i := array_position(public.econ_quest_ids(), p_id) - 1;
  if (e.claimed >> i) & 1 = 1 then return public.j(false, 'done'); end if;
  if public.quest_count(me, q ->> 'kind') < (q ->> 'n')::int then return public.j(false, 'todo'); end if;
  update public.econ_day set claimed = claimed | (1 << i) where uid = me and day = public.kst_day();
  got := (q ->> 'coin')::int; c := public.coin_add(me, got);
  return jsonb_build_object('ok', true, 'got', got, 'coins', c);
end $f$;

-- 💰 되팔기 (상점에 · 산 값의 50% · 꾸민 집에 놓인 건 못 팔아요)
create or replace function public.sell_item(p_item text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); pr int := public.shop_price(p_item); got int; c int; left_ int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if pr is null then return public.j(false, 'item'); end if;
  if public.bag_free(me, p_item) < 1 then return public.j(false, 'used'); end if;
  update public.bag b set n = b.n - 1 where b.uid = me and b.item = p_item returning b.n into left_;
  delete from public.bag b where b.uid = me and b.item = p_item and b.n <= 0;
  got := pr * public.econ_conf('sell_pct') / 100;
  c := public.coin_add(me, got);
  return jsonb_build_object('ok', true, 'got', got, 'coins', c, 'n', left_);
end $f$;

-- 🏪 장터: 물건 목록 (팔리는 중 · 기한 안 · 숨겨진 계정 빼고 · 아이템 고르면 그것만 · 싼 순)
create or replace function public.market_browse(p_item text default null) returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select jsonb_build_object('ok', true, 'list', coalesce(jsonb_agg(x.j order by x.price, x.at), '[]'::jsonb)) from (
    select m.price, m.at, jsonb_build_object('id', m.id, 'item', m.item, 'price', m.price, 'ends', m.ends, 'nick', p.nickname, 'animal', p.animal, 'color', p.color, 'pid', p.pid,
      'v', exists (select 1 from public.owners o where o.uid = m.seller and o.handle is not null), 'mine', m.seller = auth.uid()) as j
    from public.market m join public.profiles p on p.uid = m.seller
    where m.sold_at is null and not m.back and m.ends > now() and public.rank_visible(p) and (p_item is null or m.item = p_item)
    order by m.price, m.at limit 60
  ) x
$f$;

-- 기한이 지난 내 물건 → 내 가방으로 (가방이 꽉 찼으면 장터에 그대로 둬요 · 다른 사람은 못 사요)
create or replace function public.market_sweep(p_uid uuid) returns int language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare m record; cnt int := 0; have int;
begin
  for m in select * from public.market where seller = p_uid and sold_at is null and not back and ends <= now() for update loop
    select coalesce((select b.n from public.bag b where b.uid = p_uid and b.item = m.item), 0) into have;
    if have >= coalesce(public.shop_cap(m.item), 1) then continue; end if;
    insert into public.bag (uid, item, n) values (p_uid, m.item, 1) on conflict (uid, item) do update set n = public.bag.n + 1, at = now();
    update public.market set back = true where id = m.id;
    cnt := cnt + 1;
  end loop;
  return cnt;
end $f$;

-- 🏪 내 장터 (올린 것 · 팔린 것 최근 20개)
create or replace function public.market_mine() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); back_ int; list jsonb;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  back_ := public.market_sweep(me);
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'item', m.item, 'price', m.price, 'ends', m.ends, 'sold', m.sold_at is not null, 'back', m.back,
      'net', m.price - ceil(m.price * public.econ_conf('market_fee') / 100.0)::int) order by m.at desc), '[]'::jsonb)
    into list from (select * from public.market where seller = me order by at desc limit 20) m;
  return jsonb_build_object('ok', true, 'list', list, 'returned', back_,
    'open', (select count(*) from public.market where seller = me and sold_at is null and not back));
end $f$;

-- 🏪 올리기 (가방에서 빼서 맡겨요 · 값 범위 · 한 사람 5개까지 · 3일)
create or replace function public.market_list(p_item text, p_price int) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); pr int := public.shop_price(p_item); lo int; hi int; id_ bigint;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if pr is null then return public.j(false, 'item'); end if;
  lo := ceil(pr * public.econ_conf('market_min') / 100.0)::int; hi := floor(pr * public.econ_conf('market_max') / 100.0)::int;
  if p_price is null or p_price < lo or p_price > hi then return jsonb_build_object('ok', false, 'err', 'price', 'min', lo, 'max', hi); end if;
  perform public.market_sweep(me);
  if (select count(*) from public.market where seller = me and sold_at is null and not back) >= public.econ_conf('market_list') then return public.j(false, 'full'); end if;
  if public.bag_free(me, p_item) < 1 then return public.j(false, 'used'); end if;
  update public.bag b set n = b.n - 1 where b.uid = me and b.item = p_item;
  delete from public.bag b where b.uid = me and b.item = p_item and b.n <= 0;
  insert into public.market (seller, item, price, ends) values (me, p_item, p_price, now() + make_interval(days => public.econ_conf('market_days'))) returning id into id_;
  return jsonb_build_object('ok', true, 'id', id_);
end $f$;

-- 🏪 내리기 (아직 안 팔렸으면 내 가방으로)
create or replace function public.market_cancel(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); m public.market; have int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into m from public.market where id = p_id and seller = me for update;
  if m.id is null then return public.j(false, 'gone'); end if;
  if m.sold_at is not null or m.back then return public.j(false, 'sold'); end if;
  select coalesce((select b.n from public.bag b where b.uid = me and b.item = m.item), 0) into have;
  if have >= coalesce(public.shop_cap(m.item), 1) then return public.j(false, 'cap'); end if;
  insert into public.bag (uid, item, n) values (me, m.item, 1) on conflict (uid, item) do update set n = public.bag.n + 1, at = now();
  update public.market set back = true where id = p_id;
  return public.j(true);
end $f$;

-- 🏪 사기 (내 물건 · 팔린 것 · 기한 지난 것 · 가방이 꽉 찬 것 · 코인 모자람 · 하루 10번)
create or replace function public.market_buy(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); m public.market; e public.econ_day; w public.wallets; have int; net_ int; sp public.profiles;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into m from public.market where id = p_id for update;
  if m.id is null or m.back or m.ends <= now() then return public.j(false, 'gone'); end if;
  if m.sold_at is not null then return public.j(false, 'sold'); end if;
  if m.seller = me then return public.j(false, 'mine'); end if;
  select * into sp from public.profiles where uid = m.seller;
  if sp.uid is null or not public.rank_visible(sp) then return public.j(false, 'gone'); end if;
  e := public.econ_of(me);
  if e.buys >= public.econ_conf('market_buys') then return public.j(false, 'max'); end if;
  select coalesce((select b.n from public.bag b where b.uid = me and b.item = m.item), 0) into have;
  if have >= coalesce(public.shop_cap(m.item), 1) then return public.j(false, 'cap'); end if;
  w := public.wallet_of(me);
  if w.coins < m.price then return jsonb_build_object('ok', false, 'err', 'coins', 'coins', w.coins); end if;
  update public.wallets set coins = coins - m.price, updated_at = now() where uid = me returning * into w;
  net_ := m.price - ceil(m.price * public.econ_conf('market_fee') / 100.0)::int;
  perform public.coin_add(m.seller, net_);
  insert into public.bag (uid, item, n) values (me, m.item, 1) on conflict (uid, item) do update set n = public.bag.n + 1, at = now();
  update public.market set buyer = me, sold_at = now() where id = p_id;
  update public.econ_day set buys = buys + 1 where uid = me and day = public.kst_day();
  return jsonb_build_object('ok', true, 'coins', w.coins, 'item', m.item, 'n', have + 1);
end $f$;

-- 🎰 오락실 한 판 (결과는 서버가 정해요) → { ok, game, bet, win, coins, result{…}, used, plays }
--   coin: p_pick 'h'(앞) · 't'(뒤) · slot: 세 칸 그림 · wheel: 멈춘 칸
create or replace function public.arcade_play(p_game text, p_bet int, p_pick text default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); a jsonb := public.arcade_set(); g jsonb := public.econ_game(p_game); e public.econ_day; w public.wallets;
  win int := 0; res jsonb; r numeric; k int; t jsonb; icons text[]; i1 text; i2 text; i3 text; ic int; side text; cum int := 0; kind text := 'lose'; pay int := 0;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  if not (a ->> 'on')::boolean then return public.j(false, 'off'); end if;
  if g is null then return public.j(false, 'game'); end if;
  if p_bet is null or p_bet < (a ->> 'min')::int or p_bet > (a ->> 'max')::int then return jsonb_build_object('ok', false, 'err', 'bet', 'min', (a ->> 'min')::int, 'max', (a ->> 'max')::int); end if;
  e := public.econ_of(me);
  -- 하루 한도는 0이면 없음 (2026-12-08 기본) · 관리자가 숫자를 넣으면 그만큼
  if (a ->> 'plays')::int > 0 and e.plays >= (a ->> 'plays')::int then return public.j(false, 'plays'); end if;
  if (a ->> 'day')::int > 0 and e.bet + p_bet > (a ->> 'day')::int then return jsonb_build_object('ok', false, 'err', 'day', 'left', greatest(0, (a ->> 'day')::int - e.bet)); end if;
  w := public.wallet_of(me);
  if w.coins < p_bet then return jsonb_build_object('ok', false, 'err', 'coins', 'coins', w.coins); end if;
  r := random();
  if p_game = 'coin' then
    if p_pick is null or p_pick not in ('h', 't') then return public.j(false, 'pick'); end if;
    side := case when r < .5 then 'h' else 't' end;
    if side = p_pick then win := p_bet * (g ->> 'pay')::int / 100; end if;
    res := jsonb_build_object('side', side, 'pick', p_pick);
  elsif p_game = 'slot' then
    icons := array(select jsonb_array_elements_text(g -> 'icons')); ic := array_length(icons, 1);
    k := floor(r * 1000)::int;
    for t in select value from jsonb_array_elements(g -> 'table') loop
      cum := cum + (t ->> 0)::int;
      if k < cum then kind := t ->> 2; pay := (t ->> 1)::int; exit; end if;
    end loop;
    if kind = 'jack' then i1 := icons[1]; i2 := i1; i3 := i1;
    elsif kind = 'three' then i1 := icons[2 + floor(random() * (ic - 1))::int]; i2 := i1; i3 := i1;
    elsif kind = 'two' then   -- 같은 그림 둘 + 다른 그림 하나 (다른 그림 자리는 아무 데나)
      i1 := icons[1 + floor(random() * ic)::int];
      loop side := icons[1 + floor(random() * ic)::int]; exit when side <> i1; end loop;
      k := floor(random() * 3)::int;
      i2 := i1; i3 := i1;
      if k = 0 then i1 := side; elsif k = 1 then i2 := side; else i3 := side; end if;
    else
      i1 := icons[1 + floor(random() * ic)::int];
      loop i2 := icons[1 + floor(random() * ic)::int]; exit when i2 <> i1; end loop;
      loop i3 := icons[1 + floor(random() * ic)::int]; exit when i3 <> i1 and i3 <> i2; end loop;
    end if;
    win := p_bet * pay / 100;
    res := jsonb_build_object('reels', jsonb_build_array(i1, i2, i3), 'kind', kind);
  else
    k := floor(r * jsonb_array_length(g -> 'slots'))::int;
    win := p_bet * ((g -> 'slots') ->> k)::int / 100;
    res := jsonb_build_object('slot', k);
  end if;
  update public.wallets set coins = coins - p_bet + win, total = total + greatest(0, win - p_bet), updated_at = now() where uid = me returning * into w;
  update public.econ_day set bet = bet + p_bet, plays = plays + 1 where uid = me and day = public.kst_day();
  insert into public.arcade_log (uid, game, bet, win) values (me, p_game, p_bet, win);
  return jsonb_build_object('ok', true, 'game', p_game, 'bet', p_bet, 'win', win, 'coins', w.coins, 'result', res, 'used', e.bet + p_bet, 'plays', e.plays + 1);
end $f$;

-- 🎰 관리자: 오락실 켜기·끄기 · 한도 바꾸기 (null = 그대로) → 지금 설정 + 오늘 통계
create or replace function public.admin_arcade(p_on boolean default null, p_min int default null, p_max int default null, p_day int default null, p_plays int default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare st jsonb;
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  update public.app_settings set
    arcade_on = coalesce(p_on, arcade_on),
    arcade_min = coalesce(least(greatest(p_min, 1), 1000), arcade_min),
    arcade_max = coalesce(least(greatest(p_max, 1), 1000), arcade_max),
    arcade_day = coalesce(least(greatest(p_day, 0), 100000), arcade_day),
    arcade_plays = coalesce(least(greatest(p_plays, 0), 1000), arcade_plays),
    updated_at = now() where id = 1;
  update public.app_settings set arcade_max = greatest(arcade_max, arcade_min) where id = 1;
  select jsonb_build_object('plays', count(*), 'bet', coalesce(sum(bet), 0), 'win', coalesce(sum(win), 0), 'people', count(distinct uid)) into st
    from public.arcade_log where at >= (public.kst_day()::timestamp at time zone 'Asia/Seoul');
  return jsonb_build_object('ok', true, 'set', public.arcade_set(), 'today', st);
end $f$;

-- ============================================================================================
-- 5. 권한 — 표·함수마다 누가 쓸 수 있는지 (Supabase 기본값보다 좁게)
-- ============================================================================================
revoke all on table public.econ_day, public.econ_visits, public.room_likes, public.market, public.arcade_log from anon, authenticated;
grant all on table public.econ_day, public.econ_visits, public.room_likes, public.market, public.arcade_log to service_role;
revoke all on sequence public.market_id_seq, public.arcade_log_id_seq from anon, authenticated;

revoke all on function public.econ_conf(text), public.econ_quest_ids(), public.econ_quest(text), public.econ_game(text),
  public.econ_of(uuid), public.quests_of(date), public.quest_count(uuid, text), public.coin_add(uuid, int), public.used_in_house(uuid, text), public.bag_free(uuid, text),
  public.arcade_set(), public.market_sweep(uuid),
  public.econ_status(), public.visit_room(text), public.like_room(text), public.room_likes_of(text), public.collect_rent(), public.pick_coin(int), public.quest_claim(text),
  public.sell_item(text), public.market_browse(text), public.market_mine(), public.market_list(text, int), public.market_cancel(bigint), public.market_buy(bigint),
  public.arcade_play(text, int, text), public.admin_arcade(boolean, int, int, int, int)
  from public, anon, authenticated;
-- 누구나 (로그인 전에도): 숫자 규칙 · 방 좋아요 수 · 장터 구경 · 오락실 설정
grant execute on function public.econ_conf(text), public.econ_quest_ids(), public.econ_quest(text), public.econ_game(text), public.quests_of(date),
  public.room_likes_of(text), public.market_browse(text), public.arcade_set() to anon, authenticated;
-- 로그인한 사람 (안에서 계정인지 다시 봐요)
grant execute on function public.econ_status(), public.visit_room(text), public.like_room(text), public.collect_rent(), public.pick_coin(int), public.quest_claim(text),
  public.sell_item(text), public.market_mine(), public.market_list(text, int), public.market_cancel(bigint), public.market_buy(bigint),
  public.arcade_play(text, int, text), public.admin_arcade(boolean, int, int, int, int) to authenticated;

-- ==================== 005_trade.sql ====================
-- 🤝 랜선아파트 Supabase 설정 5 — 주민끼리 거래 제안 · 🎁 관리사무소 선물 (관리자가 코인 주기)
--
-- 쓰는 법: schema.sql → 002_accounts.sql → 003_coins.sql → 004_economy.sql 다음에 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 거래·선물 기록은 그대로 두고 함수·규칙만 새로 고쳐요.
--   · ⚠️ 앞 파일을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 (순서: schema → 002 → 003 → 004 → 005)
--   · 숫자 규칙(js/econ-rules.js ECON.trade · ECON.gift)을 고쳤으면 먼저 `npm run sql` → 아래 '자동 생성' 부분이 바뀌어요.
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 안전 설계 (주민 중 초·중학생이 많아요)
--   · 거래 제안은 고르기만 해요 (글자 입력·대화 없음) · 닉네임·캐릭터만 보여요
--   · 두 쪽 값(상점 값 + 코인)이 서로 50% 안이어야 해요 → 코인만 주는 '선물'이나 한쪽만 손해 보는 사기를 막아요
--   · 적어도 한쪽에 물건이 있어야 해요 (코인 ↔ 코인 불가) · 꾸민 집에 놓인 물건은 못 내놓아요
--   · 동시에 5개 · 같은 사람에게는 하나씩 · 하루 20번 보내기 · 하루 10번 거래 · 24시간 지나면 없어져요 · 신고로 숨겨진 계정·정지 계정과는 거래 안 돼요
--   · 🎁 선물은 관리자만 보내요 (한 사람 · 모두 · ✅ 주민만) · 받는 사람이 '받기'를 눌러야 들어와요
--   · 표는 브라우저가 직접 못 읽고 못 써요 → 아래 함수(RPC)로만 · 탈퇴하면 같이 지워져요

-- ============================================================================================
-- 0. 먼저 schema.sql · 002 · 003 · 004 가 있어야 해요
-- ============================================================================================
do $f$
begin
  if to_regclass('public.wallets') is null or to_regclass('public.bag') is null or to_regclass('public.econ_day') is null then
    raise exception '먼저 supabase/schema.sql → 002_accounts.sql → 003_coins.sql → 004_economy.sql 을 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

-- ============================================================================================
-- 1. 규칙 (자동 생성 — 손으로 고치지 말고 js/econ-rules.js 를 고친 뒤 npm run sql)
-- ============================================================================================
-- ▼ 자동 생성 (npm run sql): trade
-- 거래·선물 숫자 규칙 (js/econ-rules.js ECON.trade · ECON.gift)
create or replace function public.trade_conf(k text) returns int language sql immutable as $f$
  select ('{"max_items":4,"max_coins":2000,"fair":50,"open":5,"per_day":10,"send_per_day":20,"hours":24,"gift_max":10000,"gift_reason":30}'::jsonb ->> k)::int
$f$;
-- ▲ 자동 생성 끝: trade

-- ============================================================================================
-- 2. 테이블 (이미 있으면 그대로 · 지우지 않아요)
-- ============================================================================================
-- 🤝 거래 제안: give = 보낸 사람이 주는 것 · want = 받고 싶은 것 ({ items: { 열쇠: 개수 }, coins: n })
create table if not exists public.trades (
  id bigint generated always as identity primary key,
  from_uid uuid not null references public.profiles (uid) on delete cascade,
  to_uid uuid not null references public.profiles (uid) on delete cascade,
  give jsonb not null,
  want jsonb not null,
  status text not null default 'open' check (status in ('open', 'done', 'no', 'cancel', 'gone')),
  why text,                               -- gone 이유: time(기한) · short(물건이 없어짐) · coins · cap(가방이 꽉 참)
  at timestamptz not null default now(),
  ends timestamptz not null,
  done_at timestamptz,
  seen boolean not null default false     -- 보낸 사람이 결과를 봤는지
);
create index if not exists trades_to_idx on public.trades (to_uid, status);
create index if not exists trades_from_idx on public.trades (from_uid, at desc);
-- 🎁 관리사무소 선물 (한 사람마다 한 줄 · batch = 한 번에 보낸 묶음)
create sequence if not exists public.coin_gift_batch;
create table if not exists public.coin_gifts (
  id bigint generated always as identity primary key,
  uid uuid not null references public.profiles (uid) on delete cascade,
  amount int not null check (amount between 1 and 100000),
  reason text not null default '' check (char_length(reason) <= 60),
  batch bigint not null,
  by_uid uuid,
  at timestamptz not null default now(),
  claimed_at timestamptz
);
create index if not exists coin_gifts_open_idx on public.coin_gifts (uid) where claimed_at is null;
create index if not exists coin_gifts_batch_idx on public.coin_gifts (batch);

alter table public.trades enable row level security;
alter table public.coin_gifts enable row level security;

-- ============================================================================================
-- 3. 도우미
-- ============================================================================================
-- 숫자 (정수 · 범위 안) 인지
create or replace function public.trade_int(v jsonb, lo numeric, hi numeric) returns boolean language sql immutable as $f$
  select v is not null and jsonb_typeof(v) = 'number' and (v::text)::numeric = trunc((v::text)::numeric) and (v::text)::numeric between lo and hi
$f$;
-- 한쪽 모양 검사 → null (괜찮아요) · 'shape' · 'coins' · 'item' · 'items'
create or replace function public.trade_side_ok(s jsonb) returns text language plpgsql immutable as $f$
declare k text; v jsonb; cnt int := 0;
begin
  if s is null or jsonb_typeof(s) <> 'object' then return 'shape'; end if;
  if exists (select 1 from jsonb_object_keys(s) x where x not in ('items', 'coins')) then return 'shape'; end if;
  if s ? 'coins' and not public.trade_int(s -> 'coins', 0, public.trade_conf('max_coins')) then return 'coins'; end if;
  if s ? 'items' then
    if jsonb_typeof(s -> 'items') <> 'object' then return 'shape'; end if;
    for k, v in select e.key, e.value from jsonb_each(s -> 'items') e loop
      if public.shop_price(k) is null or not public.trade_int(v, 1, 9) then return 'item'; end if;
      cnt := cnt + (v::text)::int;
    end loop;
  end if;
  if cnt > public.trade_conf('max_items') then return 'items'; end if;
  return null;
end $f$;
-- 물건 수 · 값 (상점 값 + 코인) — 모양 검사를 지난 것만
create or replace function public.trade_items(s jsonb) returns int language sql immutable as $f$
  select coalesce((select sum((e.value::text)::int) from jsonb_each(coalesce(s -> 'items', '{}'::jsonb)) e), 0)::int
$f$;
create or replace function public.trade_value(s jsonb) returns int language sql immutable as $f$
  select (coalesce((s ->> 'coins')::int, 0) + coalesce((select sum(public.shop_price(e.key) * (e.value::text)::int) from jsonb_each(coalesce(s -> 'items', '{}'::jsonb)) e), 0))::int
$f$;
-- 깔끔한 모양으로 ({ items, coins } 만)
create or replace function public.trade_clean(s jsonb) returns jsonb language sql immutable as $f$
  select jsonb_build_object('items', coalesce((select jsonb_object_agg(e.key, (e.value::text)::int) from jsonb_each(coalesce(s -> 'items', '{}'::jsonb)) e), '{}'::jsonb),
    'coins', coalesce((s ->> 'coins')::int, 0))
$f$;
-- 거래 규칙 (js/econ-rules.js tradeCheck 와 같아요) → null · 'shape' · 'item' · 'items' · 'coins' · 'noitem' · 'empty' · 'fair'
create or replace function public.trade_check(p_give jsonb, p_want jsonb) returns text language plpgsql immutable as $f$
declare e text; vg int; vw int;
begin
  e := public.trade_side_ok(p_give); if e is not null then return e; end if;
  e := public.trade_side_ok(p_want); if e is not null then return e; end if;
  if public.trade_items(p_give) + public.trade_items(p_want) = 0 then return 'noitem'; end if;
  vg := public.trade_value(p_give); vw := public.trade_value(p_want);
  if vg = 0 or vw = 0 then return 'empty'; end if;
  if least(vg, vw) * 100 < greatest(vg, vw) * public.trade_conf('fair') then return 'fair'; end if;
  return null;
end $f$;
-- 이 사람이 내놓을 수 있는지 (꾸민 집에 놓인 건 빼고) → null · 'short' · 'coins'
create or replace function public.trade_has(p_uid uuid, s jsonb) returns text language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare k text; v jsonb; c int;
begin
  for k, v in select e.key, e.value from jsonb_each(coalesce(s -> 'items', '{}'::jsonb)) e loop
    if public.bag_free(p_uid, k) < (v::text)::int then return 'short'; end if;
  end loop;
  select w.coins into c from public.wallets w where w.uid = p_uid;
  if coalesce(c, 0) < coalesce((s ->> 'coins')::int, 0) then return 'coins'; end if;
  return null;
end $f$;
-- 받은 뒤 가방에 들어가는지 (내놓는 것 빼고 · 받는 것 더해서 아이템마다 최대 수) → null · 'cap'
create or replace function public.trade_fits(p_uid uuid, p_out jsonb, p_in jsonb) returns text language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare k text; v jsonb; have int;
begin
  for k, v in select e.key, e.value from jsonb_each(coalesce(p_in -> 'items', '{}'::jsonb)) e loop
    select coalesce((select b.n from public.bag b where b.uid = p_uid and b.item = k), 0) into have;
    if have - coalesce((p_out -> 'items' ->> k)::int, 0) + (v::text)::int > coalesce(public.shop_cap(k), 1) then return 'cap'; end if;
  end loop;
  return null;
end $f$;
-- 옮기기 (물건 · 코인) — 확인을 다 한 뒤에만
create or replace function public.trade_move(p_from uuid, p_to uuid, s jsonb) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare k text; v jsonb; nn int; c int := coalesce((s ->> 'coins')::int, 0);
begin
  for k, v in select e.key, e.value from jsonb_each(coalesce(s -> 'items', '{}'::jsonb)) e loop
    nn := (v::text)::int;
    update public.bag b set n = b.n - nn where b.uid = p_from and b.item = k;
    delete from public.bag b where b.uid = p_from and b.item = k and b.n <= 0;
    insert into public.bag (uid, item, n) values (p_to, k, nn) on conflict (uid, item) do update set n = public.bag.n + excluded.n, at = now();
  end loop;
  if c > 0 then
    update public.wallets set coins = coins - c, updated_at = now() where uid = p_from;
    update public.wallets set coins = coins + c, updated_at = now() where uid = p_to;
  end if;
end $f$;
-- 오늘(한국) 끝난 거래 수
create or replace function public.trade_done_today(p_uid uuid) returns int language sql stable security definer set search_path = public, pg_temp as $f$
  select count(*)::int from public.trades where status = 'done' and done_at >= (public.kst_day()::timestamp at time zone 'Asia/Seoul') and (from_uid = p_uid or to_uid = p_uid)
$f$;
-- 프로필 → 화면에 보여 줄 것 (닉네임 · 캐릭터 · pid · ✅)
create or replace function public.trade_who(p public.profiles) returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select jsonb_build_object('nick', p.nickname, 'animal', p.animal, 'color', p.color, 'pid', p.pid,
    'v', exists (select 1 from public.owners o where o.uid = p.uid and o.handle is not null))
$f$;

-- ============================================================================================
-- 4. 거래 함수 (브라우저에서 부르는 RPC)
-- ============================================================================================
-- 거래 상대 가방 + 내 가방 (내놓을 수 있는 것만: 꾸민 집에 놓인 건 빼고)
create or replace function public.trade_bag(p_pid text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); tp public.profiles;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into tp from public.profiles where pid = p_pid;
  if tp.uid is null or not public.rank_visible(tp) then return public.j(false, 'who'); end if;
  if tp.uid = me then return public.j(false, 'self'); end if;
  return jsonb_build_object('ok', true, 'who', public.trade_who(tp),
    'theirs', coalesce((select jsonb_object_agg(b.item, public.bag_free(tp.uid, b.item)) from public.bag b where b.uid = tp.uid and public.bag_free(tp.uid, b.item) > 0), '{}'::jsonb),
    'mine', coalesce((select jsonb_object_agg(b.item, public.bag_free(me, b.item)) from public.bag b where b.uid = me and public.bag_free(me, b.item) > 0), '{}'::jsonb),
    'coins', (select w.coins from public.wallets w where w.uid = me));
end $f$;

-- 거래 제안 보내기
create or replace function public.trade_offer(p_pid text, p_give jsonb, p_want jsonb) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); tp public.profiles; e text; id_ bigint;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into tp from public.profiles where pid = p_pid;
  if tp.uid is null or not public.rank_visible(tp) then return public.j(false, 'who'); end if;
  if tp.uid = me then return public.j(false, 'self'); end if;
  e := public.trade_check(p_give, p_want);
  if e is not null then return public.j(false, e); end if;
  perform public.wallet_of(me);
  e := public.trade_has(me, p_give);
  if e is not null then return public.j(false, e); end if;
  if (select count(*) from public.trades where from_uid = me and status = 'open' and ends > now()) >= public.trade_conf('open') then return public.j(false, 'full'); end if;
  if exists (select 1 from public.trades where from_uid = me and to_uid = tp.uid and status = 'open' and ends > now()) then return public.j(false, 'pair'); end if;
  if (select count(*) from public.trades where from_uid = me and at >= (public.kst_day()::timestamp at time zone 'Asia/Seoul')) >= public.trade_conf('send_per_day') then return public.j(false, 'many'); end if;
  insert into public.trades (from_uid, to_uid, give, want, ends)
    values (me, tp.uid, public.trade_clean(p_give), public.trade_clean(p_want), now() + make_interval(hours => public.trade_conf('hours'))) returning id into id_;
  return jsonb_build_object('ok', true, 'id', id_);
end $f$;

-- 거래함: 받은 제안(열린 것) · 보낸 제안(최근 15개 · 새로 끝난 건 new) · 오늘 거래 수
create or replace function public.trade_box() returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); inl jsonb; outl jsonb;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  update public.trades set status = 'gone', why = 'time', done_at = now() where status = 'open' and ends <= now() and (from_uid = me or to_uid = me);
  select coalesce(jsonb_agg(public.trade_who(p) || jsonb_build_object('id', t.id, 'give', t.give, 'want', t.want, 'ends', t.ends, 'at', t.at) order by t.at desc), '[]'::jsonb) into inl
    from public.trades t join public.profiles p on p.uid = t.from_uid where t.to_uid = me and t.status = 'open' and public.rank_visible(p);
  select coalesce(jsonb_agg(x.j order by x.at desc), '[]'::jsonb) into outl from (
    select t.at, public.trade_who(p) || jsonb_build_object('id', t.id, 'give', t.give, 'want', t.want, 'ends', t.ends, 'status', t.status, 'why', t.why,
      'done_at', t.done_at, 'new', not t.seen and t.status <> 'open') as j
    from public.trades t join public.profiles p on p.uid = t.to_uid where t.from_uid = me order by t.at desc limit 15) x;
  update public.trades set seen = true where from_uid = me and not seen and status <> 'open';
  return jsonb_build_object('ok', true, 'in', inl, 'out', outl, 'done', public.trade_done_today(me), 'max', public.trade_conf('per_day'),
    'open', (select count(*) from public.trades where from_uid = me and status = 'open'));
end $f$;

-- 받은 제안 수락 (그 순간 두 사람 가방·코인을 다시 확인하고 한 번에 바꿔요)
create or replace function public.trade_accept(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); t public.trades; sp public.profiles; e text; c int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  select * into t from public.trades where id = p_id and to_uid = me for update;
  if t.id is null then return public.j(false, 'gone'); end if;
  if t.status <> 'open' then return public.j(false, 'done'); end if;
  if t.ends <= now() then update public.trades set status = 'gone', why = 'time', done_at = now() where id = t.id; return public.j(false, 'gone'); end if;
  select * into sp from public.profiles where uid = t.from_uid;
  if sp.uid is null or not public.rank_visible(sp) then return public.j(false, 'gone'); end if;
  if public.trade_done_today(me) >= public.trade_conf('per_day') or public.trade_done_today(t.from_uid) >= public.trade_conf('per_day') then return public.j(false, 'max'); end if;
  perform public.wallet_of(least(me, t.from_uid)); perform public.wallet_of(greatest(me, t.from_uid));   -- 지갑 잠그기 (늘 같은 순서)
  e := public.trade_has(t.from_uid, t.give);
  if e is not null then update public.trades set status = 'gone', why = e, done_at = now() where id = t.id; return public.j(false, 'their'); end if;
  e := public.trade_has(me, t.want);
  if e is not null then return public.j(false, e); end if;   -- 내가 모자라요 (제안은 그대로 남아요)
  if public.trade_fits(me, t.want, t.give) is not null then return public.j(false, 'cap'); end if;
  if public.trade_fits(t.from_uid, t.give, t.want) is not null then update public.trades set status = 'gone', why = 'cap', done_at = now() where id = t.id; return public.j(false, 'their'); end if;
  perform public.trade_move(t.from_uid, me, t.give);
  perform public.trade_move(me, t.from_uid, t.want);
  update public.trades set status = 'done', done_at = now() where id = t.id;
  select w.coins into c from public.wallets w where w.uid = me;
  return jsonb_build_object('ok', true, 'coins', c);
end $f$;

-- 받은 제안 거절
create or replace function public.trade_reject(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid();
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  update public.trades set status = 'no', done_at = now() where id = p_id and to_uid = me and status = 'open';
  if not found then return public.j(false, 'gone'); end if;
  return public.j(true);
end $f$;

-- 보낸 제안 취소
create or replace function public.trade_cancel(p_id bigint) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid();
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  update public.trades set status = 'cancel', done_at = now(), seen = true where id = p_id and from_uid = me and status = 'open';
  if not found then return public.j(false, 'gone'); end if;
  return public.j(true);
end $f$;

-- ============================================================================================
-- 5. 🎁 선물 · 알림
-- ============================================================================================
-- 알림 (위 띠 🪙 칩 빨간 점 · 선물 카드): 받은 거래 제안 수 · 새로 끝난 보낸 제안 수 · 안 받은 선물
create or replace function public.econ_news() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid();
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  return jsonb_build_object('ok', true,
    'trades_in', (select count(*) from public.trades t join public.profiles p on p.uid = t.from_uid where t.to_uid = me and t.status = 'open' and t.ends > now() and public.rank_visible(p)),
    'trades_new', (select count(*) from public.trades where from_uid = me and not seen and status <> 'open'),
    'gifts', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'amount', g.amount, 'reason', g.reason, 'at', g.at) order by g.at) from public.coin_gifts g where g.uid = me and g.claimed_at is null), '[]'::jsonb));
end $f$;

-- 선물 받기 (p_id 없으면 전부)
create or replace function public.gift_claim(p_id bigint default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := public.coin_uid(); s int; cnt int; c int;
begin
  if me is null then return public.j(false, public.coin_why()); end if;
  with x as (update public.coin_gifts g set claimed_at = now() where g.uid = me and g.claimed_at is null and (p_id is null or g.id = p_id) returning g.amount)
    select coalesce(sum(amount), 0)::int, count(*)::int into s, cnt from x;
  if cnt = 0 then return public.j(false, 'gone'); end if;
  c := public.coin_add(me, s);
  return jsonb_build_object('ok', true, 'got', s, 'n', cnt, 'coins', c);
end $f$;

-- 관리자: 한 사람에게 코인 주기 (이유는 받는 사람에게 보여요 · 30자)
create or replace function public.admin_give(p_uid uuid, p_amount int, p_reason text default null) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare b bigint; r text := left(btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]', ' ', 'g')), public.trade_conf('gift_reason'));
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if p_amount is null or p_amount < 1 or p_amount > public.trade_conf('gift_max') then return jsonb_build_object('ok', false, 'err', 'amount', 'max', public.trade_conf('gift_max')); end if;
  if not exists (select 1 from public.profiles where uid = p_uid) then return public.j(false, 'account'); end if;
  b := nextval('public.coin_gift_batch');
  insert into public.coin_gifts (uid, amount, reason, batch, by_uid) values (p_uid, p_amount, r, b, auth.uid());
  return jsonb_build_object('ok', true, 'batch', b, 'n', 1);
end $f$;

-- 관리자: 모두에게 (p_verified = ✅ 주민 계정만) · 신고로 숨겨진·정지된 계정은 빼요
create or replace function public.admin_give_all(p_amount int, p_reason text default null, p_verified boolean default false) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare b bigint; cnt int; r text := left(btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]', ' ', 'g')), public.trade_conf('gift_reason'));
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if p_amount is null or p_amount < 1 or p_amount > public.trade_conf('gift_max') then return jsonb_build_object('ok', false, 'err', 'amount', 'max', public.trade_conf('gift_max')); end if;
  b := nextval('public.coin_gift_batch');
  insert into public.coin_gifts (uid, amount, reason, batch, by_uid)
    select p.uid, p_amount, r, b, auth.uid() from public.profiles p
    where public.rank_visible(p) and (not coalesce(p_verified, false) or exists (select 1 from public.owners o where o.uid = p.uid and o.handle is not null));
  get diagnostics cnt = row_count;
  return jsonb_build_object('ok', true, 'batch', b, 'n', cnt);
end $f$;

-- 관리자: 최근 보낸 선물 (묶음마다) · 최근 거래 (지켜보기용)
create or replace function public.admin_gifts() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  return jsonb_build_object('ok', true,
    'gifts', coalesce((select jsonb_agg(x order by x.at desc) from (
      select g.batch, min(g.amount) as amount, min(g.reason) as reason, count(*) as n, count(g.claimed_at) as claimed, min(g.at) as at,
        case when count(*) = 1 then (select p.nickname from public.profiles p where p.uid = min(g.uid::text)::uuid) end as nick
      from public.coin_gifts g group by g.batch order by min(g.at) desc limit 20) x), '[]'::jsonb),
    'trades', coalesce((select jsonb_agg(x order by x.done_at desc) from (
      select t.id, t.give, t.want, t.done_at, a.nickname as from_nick, b.nickname as to_nick
      from public.trades t join public.profiles a on a.uid = t.from_uid join public.profiles b on b.uid = t.to_uid
      where t.status = 'done' order by t.done_at desc limit 30) x), '[]'::jsonb),
    'today', jsonb_build_object('trades', (select count(*) from public.trades where status = 'done' and done_at >= (public.kst_day()::timestamp at time zone 'Asia/Seoul')),
      'gifts', (select coalesce(sum(amount), 0) from public.coin_gifts where at >= (public.kst_day()::timestamp at time zone 'Asia/Seoul'))));
end $f$;

-- ============================================================================================
-- 6. 권한 — 표·함수마다 누가 쓸 수 있는지 (Supabase 기본값보다 좁게)
-- ============================================================================================
revoke all on table public.trades, public.coin_gifts from anon, authenticated;
grant all on table public.trades, public.coin_gifts to service_role;
revoke all on sequence public.coin_gift_batch from anon, authenticated;

revoke all on function public.trade_conf(text), public.trade_int(jsonb, numeric, numeric), public.trade_side_ok(jsonb), public.trade_items(jsonb), public.trade_value(jsonb),
  public.trade_clean(jsonb), public.trade_check(jsonb, jsonb), public.trade_has(uuid, jsonb), public.trade_fits(uuid, jsonb, jsonb), public.trade_move(uuid, uuid, jsonb),
  public.trade_done_today(uuid), public.trade_who(public.profiles),
  public.trade_bag(text), public.trade_offer(text, jsonb, jsonb), public.trade_box(), public.trade_accept(bigint), public.trade_reject(bigint), public.trade_cancel(bigint),
  public.econ_news(), public.gift_claim(bigint), public.admin_give(uuid, int, text), public.admin_give_all(int, text, boolean), public.admin_gifts()
  from public, anon, authenticated;
-- 누구나: 숫자 규칙 · 로그인한 사람: 모양 검사 (상점 값 shop_price 를 쓰는 003 과 같은 범위)
grant execute on function public.trade_conf(text) to anon, authenticated;
grant execute on function public.trade_int(jsonb, numeric, numeric), public.trade_side_ok(jsonb), public.trade_items(jsonb), public.trade_value(jsonb),
  public.trade_check(jsonb, jsonb) to authenticated;
-- 로그인한 사람 (안에서 계정인지 다시 봐요)
grant execute on function public.trade_bag(text), public.trade_offer(text, jsonb, jsonb), public.trade_box(), public.trade_accept(bigint), public.trade_reject(bigint), public.trade_cancel(bigint),
  public.econ_news(), public.gift_claim(bigint), public.admin_give(uuid, int, text), public.admin_give_all(int, text, boolean), public.admin_gifts() to authenticated;

-- ==================== 006_office.sql ====================
-- 🔑 랜선아파트 Supabase 설정 6 — 관리사무소장실 꾸미기 (관리자만)
--
-- 쓰는 법: schema.sql → 002_accounts.sql → 003_coins.sql → 004_economy.sql → 005_trade.sql 다음에 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 꾸민 관리사무소장실은 그대로 두고 함수만 새로 고쳐요.
--   · ⚠️ 앞 파일을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 (순서: schema → 002 → 003 → 004 → 005 → 006)
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 꾸민 모양은 주민 방과 같은 rooms 표의 'lanseon.apt' 줄에 저장해요 (모양 검사 room_ok 그대로 · 누구나 읽기)
--   · 쓰기·지우기는 관리자(is_admin)만, 아래 함수로만 · 'lanseon.apt' 는 주민 명단에 없어서 주민 인증으로는 못 써요

do $f$
begin
  if to_regclass('public.rooms') is null or to_regprocedure('public.is_admin()') is null or to_regprocedure('public.room_ok(jsonb)') is null then
    raise exception '먼저 supabase/schema.sql → 002 → 003 → 004 → 005 를 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

-- 💾 관리사무소장실 저장 (p_data = 꾸민 방 JSON · null 이면 처음 모양으로)
create or replace function public.office_save(p_data jsonb) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  if p_data is null or p_data = 'null'::jsonb then
    delete from public.rooms where handle = 'lanseon.apt';
    return public.j(true);
  end if;
  if not public.room_ok(p_data) or (p_data -> 'v') is distinct from '1'::jsonb then return public.j(false, 'shape'); end if;
  insert into public.rooms (handle, data) values ('lanseon.apt', p_data)
    on conflict (handle) do update set data = excluded.data;
  return public.j(true);
exception when sqlstate 'P0001' then return public.j(false, 'slow');
end $f$;

revoke all on function public.office_save(jsonb) from public, anon, authenticated;
grant execute on function public.office_save(jsonb) to authenticated;

-- ==================== 007_doorlock.sql ====================
-- 🔐 랜선아파트 Supabase 설정 7 — 집 현관 도어락 (비밀번호)
--
-- 쓰는 법: schema.sql → 002 → 003 → 004 → 005 → 006 다음에 이 파일 전체를 SQL Editor 에 붙여넣고 Run
--   · 여러 번 다시 붙여넣어도 괜찮아요. 걸어 둔 비밀번호는 그대로 두고 함수만 새로 고쳐요.
--   · ⚠️ 앞 파일을 다시 붙여넣었으면 이 파일도 꼭 이어서 다시 (순서: schema → 002 → 003 → 004 → 005 → 006 → 007)
--   · ⚠️ service_role 키는 이 저장소·브라우저 어디에도 넣지 않아요. 브라우저(config.js)에는 anon 키만.
--
-- 규칙은 js/door-rules.js 와 같아요 (test-db 가 비교):
--   · 비밀번호는 그 집 주인(✅ 인증 계정 = owns)만 걸고 바꾸고 풀어요 · 숫자 4~6자리 · 너무 쉬운 번호 안 돼요
--   · 저장은 섞어서(소금 + sha256) · 표는 브라우저가 못 읽어요 (관리자도 번호는 못 봐요 · 관리자는 풀어 주기만)
--   · 틀리면: 한 사람이 한 집에 10분 동안 5번 · 한 집에 1시간 동안 모두 합쳐 30번까지
--   · 잠긴 집도 창문으로 보는 방 보기는 누구나 (현관문으로 들어가기 · 👀 방 안으로만 잠겨요)

do $f$
begin
  if to_regprocedure('public.owns(text)') is null or to_regprocedure('public.is_admin()') is null or to_regprocedure('public.j(boolean, text)') is null then
    raise exception '먼저 supabase/schema.sql → 002 → 003 → 004 → 005 → 006 을 붙여넣고 Run 해 주세요 (그다음 이 파일)';
  end if;
end $f$;

create table if not exists public.door_locks (
  handle text primary key,
  salt text not null,
  hash text not null,
  set_by uuid,
  updated_at timestamptz not null default now()
);
-- 한 사람이 한 집에 틀린 횟수 (10분마다 처음부터)
create table if not exists public.door_tries (
  uid uuid not null,
  handle text not null,
  n int not null default 0,
  since timestamptz not null default now(),
  primary key (uid, handle)
);
-- 한 집에 모두 합쳐 틀린 횟수 (1시간마다 처음부터)
create table if not exists public.door_fails (
  handle text primary key,
  n int not null default 0,
  since timestamptz not null default now()
);
alter table public.door_locks enable row level security;
alter table public.door_tries enable row level security;
alter table public.door_fails enable row level security;
revoke all on table public.door_locks, public.door_tries, public.door_fails from anon, authenticated;
grant all on table public.door_locks, public.door_tries, public.door_fails to service_role;

-- 쓸 수 있는 번호면 null · 아니면 'shape' · 'easy' (js/door-rules.js doorCodeOk 와 같아요)
create or replace function public.door_code_ok(p text) returns text language plpgsql immutable set search_path = public, pg_temp as $f$
declare up boolean := true; dn boolean := true; d int; i int; n int;
begin
  if p is null or p !~ '^[0-9]{4,6}$' then return 'shape'; end if;
  if p ~ '^(.)\1+$' then return 'easy'; end if;
  n := length(p);
  for i in 2..n loop
    d := ascii(substr(p, i, 1)) - ascii(substr(p, i - 1, 1));
    if d <> 1 then up := false; end if;
    if d <> -1 then dn := false; end if;
  end loop;
  if up or dn then return 'easy'; end if;
  if n = 4 and substr(p, 1, 2) = substr(p, 3, 2) then return 'easy'; end if;
  if n = 6 and ((substr(p, 1, 2) = substr(p, 3, 2) and substr(p, 3, 2) = substr(p, 5, 2)) or substr(p, 1, 3) = substr(p, 4, 3)) then return 'easy'; end if;
  return null;
end $f$;

create or replace function public.door_hash(p_code text, p_salt text) returns text language sql immutable set search_path = public, pg_temp as $f$
  select encode(sha256(convert_to('lanseon-door|' || p_salt || '|' || p_code, 'UTF8')), 'hex')
$f$;

-- 이 집 현관 상태 → { ok, locked, mine } (누구나 · 번호는 절대 안 알려 줘요)
create or replace function public.door_state(p_handle text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if p_handle is null or length(p_handle) > 40 then return public.j(false, 'handle'); end if;
  return jsonb_build_object('ok', true, 'locked', exists (select 1 from public.door_locks where handle = p_handle),
    'mine', auth.uid() is not null and public.owns(p_handle));
end $f$;

-- 🔐 비밀번호 걸기·바꾸기 (p_code = null 이면 풀기) — 그 집 주인만
create or replace function public.door_set(p_handle text, p_code text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare err text; s text;
begin
  if auth.uid() is null then return public.j(false, 'login'); end if;
  if p_handle is null or not public.owns(p_handle) then return public.j(false, 'owner'); end if;
  if p_code is null then
    delete from public.door_locks where handle = p_handle;
    delete from public.door_tries where handle = p_handle;
    delete from public.door_fails where handle = p_handle;
    return jsonb_build_object('ok', true, 'locked', false);
  end if;
  err := public.door_code_ok(p_code);
  if err is not null then return public.j(false, err); end if;
  s := md5(random()::text || clock_timestamp()::text || p_handle);
  insert into public.door_locks (handle, salt, hash, set_by, updated_at) values (p_handle, s, public.door_hash(p_code, s), auth.uid(), now())
    on conflict (handle) do update set salt = excluded.salt, hash = excluded.hash, set_by = excluded.set_by, updated_at = now();
  delete from public.door_tries where handle = p_handle;
  delete from public.door_fails where handle = p_handle;
  return jsonb_build_object('ok', true, 'locked', true);
end $f$;

-- 🚪 문 열기 → { ok, open } · 틀리면 { err: 'wrong', left } · 너무 많이 틀리면 { err: 'wait', sec }
create or replace function public.door_open(p_handle text, p_code text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
declare me uuid := auth.uid(); L public.door_locks; t public.door_tries; f public.door_fails; w int;
begin
  if me is null then return public.j(false, 'login'); end if;
  if p_handle is null or length(p_handle) > 40 then return public.j(false, 'handle'); end if;
  select * into L from public.door_locks where handle = p_handle;
  if not found then return jsonb_build_object('ok', true, 'open', true, 'locked', false); end if;
  if public.owns(p_handle) then return jsonb_build_object('ok', true, 'open', true, 'mine', true); end if;
  insert into public.door_tries (uid, handle) values (me, p_handle) on conflict (uid, handle) do nothing;
  update public.door_tries set n = 0, since = now() where uid = me and handle = p_handle and since < now() - interval '10 minutes';
  select * into t from public.door_tries where uid = me and handle = p_handle;
  insert into public.door_fails (handle) values (p_handle) on conflict (handle) do nothing;
  update public.door_fails set n = 0, since = now() where handle = p_handle and since < now() - interval '60 minutes';
  select * into f from public.door_fails where handle = p_handle;
  if t.n >= 5 then
    w := greatest(1, ceil(extract(epoch from (t.since + interval '10 minutes' - now())))::int);
    return jsonb_build_object('ok', false, 'err', 'wait', 'sec', w);
  end if;
  if f.n >= 30 then
    w := greatest(1, ceil(extract(epoch from (f.since + interval '60 minutes' - now())))::int);
    return jsonb_build_object('ok', false, 'err', 'wait', 'sec', w);
  end if;
  if p_code is not null and p_code ~ '^[0-9]{4,6}$' and public.door_hash(p_code, L.salt) = L.hash then
    delete from public.door_tries where uid = me and handle = p_handle;
    return jsonb_build_object('ok', true, 'open', true);
  end if;
  update public.door_tries set n = n + 1 where uid = me and handle = p_handle returning * into t;
  update public.door_fails set n = n + 1 where handle = p_handle;
  return jsonb_build_object('ok', false, 'err', 'wrong', 'left', greatest(0, 5 - t.n));
end $f$;

-- 🛠️ 관리자: 잠긴 집 풀어 주기 (주인이 탈퇴했거나 번호를 잊었을 때 · 번호는 관리자도 못 봐요)
create or replace function public.admin_door_clear(p_handle text) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $f$
begin
  if not public.is_admin() then return public.j(false, 'admin'); end if;
  delete from public.door_locks where handle = p_handle;
  delete from public.door_tries where handle = p_handle;
  delete from public.door_fails where handle = p_handle;
  return public.j(true);
end $f$;

revoke all on function public.door_code_ok(text), public.door_hash(text, text), public.door_state(text), public.door_set(text, text), public.door_open(text, text), public.admin_door_clear(text) from public, anon, authenticated;
grant execute on function public.door_code_ok(text), public.door_state(text) to anon, authenticated;
grant execute on function public.door_set(text, text), public.door_open(text, text), public.admin_door_clear(text) to authenticated;
