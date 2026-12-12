// 12/12 부티크 펫·탈것 30종 (바닷가 「마리나 부티크」 디자이너 마레 · 캠핑장 「트레일 부티크」 산들 실장 — 상인 창 「펫·탈것」 묶음).
//  맵마다 데리고 다니는 펫 9 + 타는 펫 6. 영구로만 · 값 고정 (펫 10,000~20,000P · 탈것 25,000~45,000P · 맵 대표 탈것 60,000P).
//  items.ts가 이 표로 꾸미기 줄(boutique, slot pet)을 만들고, 타는 펫은 BOUTIQUE_RIDES(속도 — 1.35 이하 규칙)에 들어간다.
//  그림 web game/sprites/boutiquePets (시안 ~/Desktop/목요일작업/펫탈것_1212 그대로). 되팔기는 부티크 규칙(못 판다) 그대로.

/**
 * 바닷가 「거대 해마」 자리 그림: "a" = 다시 그린 거대 해마 · "b" = 해마 조개 마차 (운영자 선택 대기).
 * 여기 한 곳만 바꾸면 이름·설명·그림·탄 높이가 같이 바뀐다 (아이템 id는 mr_seahorse 그대로)
 */
export const SEA_SEAHORSE_RIDE = "b" as "a" | "b";

export type BoutiquePetRow = {
  id: string;
  map: "sea" | "camp";
  name: string;
  desc: string;
  /** 영구 값 (P) */
  value: number;
  /** 타는 펫이면 타고 걷는 속도 배율 */
  ride?: number;
};

const SEAHORSE_A = { name: "거대 해마", desc: "산호빛 몸에 금빛 배 마디를 한 커다란 해마예요. 목 뒤 안장에 앉아 고삐를 잡으면 말린 꼬리로 통통 튀며 달려요. (타고 다닐 수 있어요)" };
const SEAHORSE_B = { name: "해마 조개 마차", desc: "작은 해마 둘이 고삐를 매고 끄는 가리비 조개 마차예요. 조개 안에 앉으면 물결 거품을 타고 통통 달려요. (타고 다닐 수 있어요)" };

export const BOUTIQUE_PET_ROWS: readonly BoutiquePetRow[] = [
  // ── 바닷가 펫 ──
  { id: "mp_seal", map: "sea", name: "솜털 아기 물범", value: 18000, desc: "하얀 솜털이 보송보송한 아기 물범이에요. 배로 꿈틀꿈틀 따라오다가 가끔 고개를 들고 지느러미로 박수를 쳐요." },
  { id: "mp_octo", map: "sea", name: "꼬마 문어", value: 14000, desc: "산호빛 꼬마 문어가 다리를 꼼지락거리며 따라와요. 기분이 좋으면 하트 모양 먹물을 퐁 뿜어요." },
  { id: "mp_turtle", map: "sea", name: "새끼 바다거북", value: 15000, desc: "연두빛 등껍질에 육각 무늬가 또렷한 새끼 바다거북이에요. 엉금엉금 따라오다가 가끔 등껍질 속에 쏙 숨었다 빼꼼 나와요." },
  { id: "mp_hermit", map: "sea", name: "소라게", value: 10000, desc: "분홍 줄무늬 소라 껍데기를 메고 다니는 소라게예요. 집게를 짝짝 맞부딪치다가 부끄러우면 껍데기 속에 쏙 숨어요." },
  { id: "mp_seahorse", map: "sea", name: "꼬마 해마", value: 16000, desc: "노란 꼬마 해마가 둥실둥실 떠서 따라와요. 등지느러미를 하늘하늘 흔들다가 가끔 빙글 재주를 부려요." },
  { id: "mp_puffer", map: "sea", name: "복어", value: 13000, desc: "동글동글한 복어가 둥실둥실 떠서 따라와요. 깜짝 놀라면 빵빵하게 부풀어 가시 공이 돼요." },
  { id: "mp_puffin", map: "sea", name: "퍼핀", value: 20000, desc: "알록달록한 줄무늬 부리가 매력인 바다오리예요. 뒤뚱뒤뚱 따라오다가 날개를 파닥이고 작은 물고기를 물어 와요." },
  { id: "mp_clown", map: "sea", name: "흰동가리", value: 12000, desc: "주황 몸에 하얀 띠 세 줄을 두른 흰동가리예요. 둥실둥실 따라오다가 꼬리를 흔들며 빙글 돌아요." },
  { id: "mp_star", map: "sea", name: "꼬마 불가사리", value: 10000, desc: "산호빛 꼬마 불가사리가 두 다리로 통통 기우뚱 따라와요. 가끔 별처럼 반짝 빛나요." },
  // ── 바닷가 탈것 (산호 정원 바다거북 = 대표) ──
  { id: "mr_turtle", map: "sea", name: "산호 정원 바다거북", value: 60000, ride: 1.35, desc: "등껍질 위에 산호와 말미잘이 자란 커다란 바다거북이에요. 가끔 산호 사이로 작은 물고기가 빼꼼 얼굴을 내밀어요. (타고 다닐 수 있어요)" },
  { id: "mr_dolphin", map: "sea", name: "물결 돌고래", value: 38000, ride: 1.3, desc: "늘 웃는 얼굴의 돌고래예요. 등에 타면 물결 위를 미끄러지듯 달리고, 쉴 때는 꼬리로 물을 튀겨요. (타고 다닐 수 있어요)" },
  { id: "mr_manta", map: "sea", name: "별무늬 만타가오리", value: 45000, ride: 1.35, desc: "남색 등에 흰 별무늬가 박힌 만타가오리예요. 땅 위를 낮게 날며 넓은 날개를 천천히 펄럭여요. (타고 다닐 수 있어요)" },
  { id: "mr_sealion", map: "sea", name: "바다사자", value: 28000, ride: 1.25, desc: "매끈한 갈색 털의 바다사자예요. 앞지느러미로 성큼성큼 달리고, 쉴 때는 코끝에 비치볼을 올려 균형을 잡아요. (타고 다닐 수 있어요)" },
  { id: "mr_seahorse", map: "sea", ...(SEA_SEAHORSE_RIDE === "b" ? SEAHORSE_B : SEAHORSE_A), value: 32000, ride: 1.3 },
  { id: "mr_orca", map: "sea", name: "범고래", value: 42000, ride: 1.3, desc: "까만 몸에 하얀 무늬가 또렷한 범고래예요. 물결 위를 묵직하게 미끄러지고, 쉴 때는 숨구멍으로 물을 뿜어요. (타고 다닐 수 있어요)" },
  // ── 캠핑장 펫 ──
  { id: "tp_squirrel", map: "camp", name: "도토리 다람쥐", value: 12000, desc: "등에 줄무늬가 선명한 다람쥐가 볼을 빵빵하게 채우고 따라와요. 쉬면 도토리를 꺼내 오물오물 먹어요." },
  { id: "tp_fawn", map: "camp", name: "아기 꽃사슴", value: 18000, desc: "흰 점박이 아기 꽃사슴이 가는 다리로 사뿐사뿐 따라와요. 기분이 좋으면 제자리에서 폴짝 뛰어요." },
  { id: "tp_boar", map: "camp", name: "아기 멧돼지", value: 13000, desc: "수박 줄무늬 아기 멧돼지가 종종걸음으로 따라와요. 쉴 때는 코로 땅을 파며 킁킁거려요." },
  { id: "tp_beaver", map: "camp", name: "꼬마 비버", value: 14000, desc: "넓적한 꼬리를 끌며 꼬마 비버가 뒤뚱뒤뚱 따라와요. 쉴 때는 나뭇가지를 두 손에 들고 갉작갉작 갉아요." },
  { id: "tp_frog", map: "camp", name: "토란잎 청개구리", value: 10000, desc: "토란잎 우산을 쓴 청개구리가 폴짝폴짝 따라와요. 가끔 목 풍선을 빵빵하게 부풀려요." },
  { id: "tp_marten", map: "camp", name: "노란목도리담비", value: 16000, desc: "샛노란 목도리를 두른 담비가 날렵하게 따라와요. 가끔 뒷발로 벌떡 서서 두리번거려요." },
  { id: "tp_wildcat", map: "camp", name: "아기 삵", value: 17000, desc: "점박이 무늬에 굵은 줄무늬 꼬리를 가진 아기 삵이 살금살금 따라와요. 가끔 몸을 낮추고 엉덩이를 씰룩거려요." },
  { id: "tp_tit", map: "camp", name: "흰머리 오목눈이", value: 20000, desc: "눈송이처럼 하얗고 동그란 오목눈이가 어깨 높이로 포르르 날아 따라와요. 가끔 날개를 쫙 펴고 콩콩 뛰어요." },
  { id: "tp_mole", map: "camp", name: "꼬마 두더지", value: 11000, desc: "분홍 별 코를 씰룩이며 꼬마 두더지가 종종 따라와요. 쉬다가 흙을 파고 쏙 들어갔다가 빼꼼 얼굴을 내밀어요." },
  // ── 캠핑장 탈것 (백두산 호랑이 = 대표) ──
  { id: "tr_tiger", map: "camp", name: "백두산 호랑이", value: 60000, ride: 1.35, desc: "이마에 王 무늬를 새긴 백두산 호랑이예요. 등에 타면 산길을 성큼성큼 달리고, 쉴 때는 크게 하품해요. (타고 다닐 수 있어요)" },
  { id: "tr_bear", map: "camp", name: "반달곰", value: 30000, ride: 1.25, desc: "가슴에 하얀 반달 무늬를 단 반달곰이에요. 등이 넓어 든든하고, 쉴 때는 뒷발로 서서 앞발을 흔들어요. (타고 다닐 수 있어요)" },
  { id: "tr_wolf", map: "camp", name: "회색늑대", value: 35000, ride: 1.3, desc: "은회색 털에 호박색 눈을 가진 회색늑대예요. 날렵하게 숲길을 달리고, 쉴 때는 고개를 들어 아우~ 하고 울어요. (타고 다닐 수 있어요)" },
  { id: "tr_elk", map: "camp", name: "큰뿔 엘크", value: 40000, ride: 1.35, desc: "넓게 갈라진 큰 뿔과 짙은 목갈기를 가진 엘크예요. 긴 다리로 성큼성큼 달리고, 가끔 고개를 들어 길게 울어요. (타고 다닐 수 있어요)" },
  { id: "tr_eagle", map: "camp", name: "검독수리", value: 45000, ride: 1.35, desc: "금빛 목덜미를 가진 검독수리예요. 등에 타면 땅 위를 낮게 날아 미끄러지듯 나아가요. (타고 다닐 수 있어요)" },
  { id: "tr_bison", map: "camp", name: "산악 들소", value: 38000, ride: 1.25, desc: "어깨에 큰 혹과 덥수룩한 털을 두른 산악 들소예요. 묵직하게 산길을 달리고, 쉴 때는 앞발로 땅을 긁으며 콧김을 뿜어요. (타고 다닐 수 있어요)" },
];

/**
 * 옛 화면용 비슷한 펫 (PET_FALLBACK — 다른 사람에게 보낼 때만 덧붙인다). 11/17 묶음 전부터 있던 펫으로, 타는 펫은 타는 펫으로
 */
export const BOUTIQUE_PET_FALLBACK: Readonly<Record<string, string>> = {
  mp_seal: "q_pet_penguin",
  mp_octo: "pet_slime",
  mp_turtle: "pet_ham",
  mp_hermit: "pet_ham",
  mp_seahorse: "q_pet_goldfish",
  mp_puffer: "q_pet_goldfish",
  mp_puffin: "q_pet_penguin",
  mp_clown: "q_pet_goldfish",
  mp_star: "pet_slime",
  mr_turtle: "pet_hound",
  mr_dolphin: "q_ride_carp",
  mr_manta: "q_ride_carp",
  mr_sealion: "pet_hound",
  mr_seahorse: "pet_deer",
  mr_orca: "q_ride_carp",
  tp_squirrel: "pet_ham",
  tp_fawn: "pet_fox",
  tp_boar: "pet_dog",
  tp_beaver: "pet_ham",
  tp_frog: "pet_slime",
  tp_marten: "pet_fox",
  tp_wildcat: "pet_cat",
  tp_tit: "pet_bird",
  tp_mole: "pet_ham",
  tr_tiger: "pet_deer",
  tr_bear: "pet_hound",
  tr_wolf: "pet_hound",
  tr_elk: "pet_deer",
  tr_eagle: "pet_goose",
  tr_bison: "pet_hound",
};
