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
