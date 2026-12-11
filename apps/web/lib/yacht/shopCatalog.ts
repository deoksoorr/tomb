// 12/9 달물결 마리나 「선박용품점」 판매 목록 (기획 시안 — 아직 게임·서버에 연결하지 않았다).
// 그림은 game/sea/yacht/yachtShopArt.ts (id가 같다). 요트 꾸미기는 여기서만 판다 (기획서 「선박용품점」).
//
// 종류 (상점 창 탭 순서):
//  furniture 갑판 가구 · paint 도장(선체 염색) · flag 깃발 · decal 선체 무늬 · plate 이름판 · navLight 항해등 · deckLight 갑판 조명
//  · underLight 수중등 · horn 뱃고동 · wake 엔진 물살
// 값 기준 (12/9 운영자 「처음 기준보다 3~4배」): 캠핑장 전용 가구 600~2,080P의 약 3.5배 → 2,100~8,000P대, 귀한 것은 더 위로.
//  요트 50,000 / +100,000 / +200,000P (그대로). 바닷가 자동 낚시 시간당 약 230P, 먼바다 약 460P.
//  - 가구 1칸짜리 소품 2,100~4,200P · 앉고 눕는 큰 가구 4,900~6,300P · 귀한 것: 청새치 박제 9,800 · 미니 자쿠지 12,000P.
//  - 깃발·이름판·항해등·갑판 조명·뱃고동 2,800~6,800P · 수중등 4,800~6,500P · 선체 무늬 6,300~9,800P · 엔진 물살 9,500P.
//  - 드롭 한정(drop)은 먼바다 닻 내린 어장에서 낚을 때 아주 낮은 확률로 상자처럼 나온다 (좌대·양식장 전용 코디와 같은 구조). 팔지 않는다.
//  - 계절(season)은 그 달에만 상점에 뜬다 (12월 크리스마스 · 12~2월 겨울). 산 것은 계절이 지나도 그대로 쓴다.
// 산 것은 계정에 남는다 (요트 단계를 올리거나 칸을 옮겨도, 디자인을 바꿔도 그대로). 가구는 「가방」이 아니라 「요트 보관함」에 들어가 갑판 칸에 놓는다.

export type YachtShopKind = "furniture" | "paint" | "flag" | "decal" | "plate" | "navLight" | "deckLight" | "underLight" | "horn" | "wake";
export type YachtShopGrade = "common" | "fine" | "rare" | "legend";
/** shop 상점 판매 · drop 먼바다 낚시 드롭 한정 · season 계절 한정 판매 · free 처음부터 가진 기본 */
export type YachtShopSource = "shop" | "drop" | "season" | "free";

export type YachtShopRow = {
  id: string;
  kind: YachtShopKind;
  name: string;
  /** 상점 값 (P). drop·free는 0 */
  price: number;
  grade: YachtShopGrade;
  source: YachtShopSource;
  desc: string;
  /** 가구: 방향 수 (4 = 앞·왼쪽·뒤·오른쪽 돌리기, 1 = 돌리기 없음) */
  dirs?: 1 | 4;
  /** 가구: 차지하는 갑판 칸 (2 = 붙은 두 칸 — 앞·뒤로 놓으면 가로 두 칸, 옆으로 놓으면 세로 두 칸) */
  slots?: 1 | 2;
  /** 가구: E로 하는 것 (앉기·눕기·켜기·서서 쓰기) */
  act?: string;
  /** 밤에 빛나는가 (불빛 점광원 있음) */
  glow?: boolean;
  /** 천 부분 염색 (기본 염색 가능 규칙 — 장식·나무·쇠는 고정) */
  dye?: boolean;
  /** 이 단계부터 놓을 수 있음 (자쿠지처럼 무거운 것) */
  minTier?: 2 | 3;
  /** 계절 한정 판매 달 (season) */
  season?: "winter" | "christmas";
  /** 드롭 한정 설명 (drop) */
  dropNote?: string;
};

const DROP_FAR = "먼바다 닻 내린 어장에서 아주 낮은 확률 (큰 어군에서 조금 더)";

// ═════════════ 갑판 가구 30종 (갑판 가구 칸 4 / 8 / 12) ═════════════
// 낚시 자리(단풍나무 발판 · 남색 테 · 빨강 끝 낚싯대 · 밧줄 원)·키와 헷갈리지 않게: 가구 바닥엔 밧줄 원·남색 테를 쓰지 않고,
// 낚싯대가 들어간 가구(낚싯대 진열장)는 유리 장 안에 눕혀 둔다.
const FURNITURE: YachtShopRow[] = [
  { id: "yf_sunbed", kind: "furniture", name: "선베드", price: 4900, grade: "fine", source: "shop", dirs: 4, slots: 2, act: "눕기", dye: true, desc: "등받이를 세운 티크 선베드. 줄무늬 쿠션은 염색할 수 있어요." },
  { id: "yf_parasol", kind: "furniture", name: "비치 파라솔", price: 3200, grade: "common", source: "shop", dirs: 1, slots: 1, dye: true, desc: "술 장식이 달린 줄무늬 파라솔. 천을 염색할 수 있어요." },
  { id: "yf_bar", kind: "furniture", name: "바 테이블", price: 5200, grade: "fine", source: "shop", dirs: 4, slots: 1, act: "칵테일 들기", desc: "높은 원목 테이블에 레몬 칵테일 두 잔. E를 누르면 한 잔 들어요." },
  { id: "yf_grill", kind: "furniture", name: "선상 그릴", price: 5600, grade: "fine", source: "shop", dirs: 4, slots: 1, act: "요리하기", glow: true, desc: "빨간 둥근 케틀 그릴. E로 요리 창을 열어요. 선상 요리는 여기서만 만들 수 있고, 밤엔 숯불이 빛나요." },
  { id: "yf_hammock", kind: "furniture", name: "해먹 스탠드", price: 6300, grade: "rare", source: "shop", dirs: 4, slots: 2, act: "눕기", dye: true, desc: "나무 활 받침에 건 줄무늬 해먹. 누우면 물결 따라 살랑살랑 흔들려요." },
  { id: "yf_jacuzzi", kind: "furniture", name: "미니 자쿠지", price: 12000, grade: "rare", source: "shop", dirs: 1, slots: 2, act: "덮개 열기 · 앉기", glow: true, minTier: 2, desc: "덮개를 열면 거품이 올라오는 2인 온수 욕조. 밤엔 물빛이 은은해요. 2단계부터." },
  { id: "yf_sofa", kind: "furniture", name: "쿠션 소파", price: 6000, grade: "fine", source: "shop", dirs: 4, slots: 2, act: "앉기 (2명)", dye: true, desc: "등받이 쿠션이 푹신한 2인 갑판 소파. 쿠션을 염색할 수 있어요." },
  { id: "yf_palm", kind: "furniture", name: "야자 화분", price: 2100, grade: "common", source: "shop", dirs: 1, slots: 1, desc: "테라코타 화분에 심은 작은 야자. 크리스마스엔 전구를 감아요." },
  { id: "yf_hydrangea", kind: "furniture", name: "수국 화분", price: 2500, grade: "common", source: "shop", dirs: 1, slots: 1, desc: "하늘색·보라 수국이 소복한 흰 도자기 화분." },
  { id: "yf_lightpole", kind: "furniture", name: "전구 줄 기둥", price: 3900, grade: "fine", source: "shop", dirs: 1, slots: 2, act: "켜기", glow: true, desc: "두 나무 기둥 사이에 건 전구 줄. 밤에 켜면 갑판이 따뜻해져요." },
  { id: "yf_cooler", kind: "furniture", name: "아이스박스", price: 2500, grade: "common", source: "shop", dirs: 4, slots: 1, act: "음료 꺼내기", desc: "얼음 가득한 하늘색 아이스박스. 열면 시원한 병 음료를 하나 꺼내요." },
  { id: "yf_rodcase", kind: "furniture", name: "낚싯대 진열장", price: 4900, grade: "fine", source: "shop", dirs: 4, slots: 1, desc: "마호가니 유리장에 아끼는 낚싯대 넷을 눕혀 둬요. 낚시 자리가 아니라 장식이에요." },
  { id: "yf_lifering", kind: "furniture", name: "구명환 장식", price: 2100, grade: "common", source: "shop", dirs: 1, slots: 1, desc: "나무 받침대에 건 빨강·흰 구명환과 밧줄." },
  { id: "yf_anchor", kind: "furniture", name: "닻 장식", price: 2800, grade: "common", source: "shop", dirs: 1, slots: 1, desc: "밧줄을 감은 무쇠 닻을 나무 받침에 세웠어요." },
  { id: "yf_surfrack", kind: "furniture", name: "서핑보드 거치대", price: 4600, grade: "fine", source: "shop", dirs: 4, slots: 1, dye: true, desc: "알록달록 서핑보드 셋을 세워 둔 거치대. 보드 색을 염색할 수 있어요." },
  { id: "yf_trophy", kind: "furniture", name: "청새치 박제", price: 9800, grade: "rare", source: "shop", dirs: 4, slots: 1, desc: "마호가니 받침 위에 튀어 오르는 청새치. 먼바다 단골의 자랑." },
  { id: "yf_trophy_gold", kind: "furniture", name: "황금 청새치 박제", price: 0, grade: "legend", source: "drop", dirs: 4, slots: 1, glow: true, dropNote: DROP_FAR, desc: "온몸이 금빛인 청새치 박제. 밤에도 반짝여요. 팔지 않아요." },
  { id: "yf_telescope", kind: "furniture", name: "망원경", price: 4200, grade: "fine", source: "shop", dirs: 4, slots: 1, act: "멀리 보기", desc: "놋쇠 망원경. E를 누르면 화면이 잠깐 멀리까지 넓어져요." },
  { id: "yf_bench", kind: "furniture", name: "티크 벤치", price: 3200, grade: "common", source: "shop", dirs: 4, slots: 2, act: "앉기 (2명)", desc: "등받이 없는 긴 티크 벤치. 둘이 나란히 앉아요." },
  { id: "yf_beanbag", kind: "furniture", name: "빈백", price: 2800, grade: "common", source: "shop", dirs: 1, slots: 1, act: "앉기", dye: true, desc: "털썩 앉으면 푹 꺼지는 방수 빈백. 염색할 수 있어요." },
  { id: "yf_flamingo", kind: "furniture", name: "플라밍고 튜브", price: 3200, grade: "common", source: "shop", dirs: 1, slots: 1, desc: "바람을 빵빵하게 넣은 분홍 플라밍고 튜브. 갑판 장식용이에요." },
  { id: "yf_bell", kind: "furniture", name: "선박 종", price: 3500, grade: "fine", source: "shop", dirs: 1, slots: 1, act: "종 치기", desc: "놋쇠 종. E를 누르면 「땡—」 하고 배 위 모두에게 들려요." },
  { id: "yf_globe", kind: "furniture", name: "항해 지구본", price: 3900, grade: "fine", source: "shop", dirs: 1, slots: 1, act: "돌리기", desc: "놋쇠 자오선 링을 두른 옛 지구본. E를 누르면 빙글 돌아요." },
  { id: "yf_tiki", kind: "furniture", name: "티키 횃불", price: 2800, grade: "common", source: "shop", dirs: 1, slots: 1, act: "켜기", glow: true, desc: "대나무 횃불. 밤에 켜면 불꽃이 일렁여요." },
  { id: "yf_mat", kind: "furniture", name: "피크닉 매트", price: 2100, grade: "common", source: "shop", dirs: 1, slots: 2, act: "앉기", dye: true, desc: "갑판에 깔아 두는 체크 매트와 과일 바구니. 매트를 염색할 수 있어요." },
  { id: "yf_crabpot", kind: "furniture", name: "통발 더미", price: 2500, grade: "common", source: "shop", dirs: 1, slots: 1, desc: "그물 통발 둘과 부표. 꽃게 한 마리가 기어 나와요." },
  { id: "yf_bollard", kind: "furniture", name: "갈매기 계선주", price: 3200, grade: "fine", source: "shop", dirs: 1, slots: 1, desc: "밧줄 감긴 쇠 계선주에 갈매기 한 마리가 앉아 졸아요. 가끔 고개를 돌려요." },
  { id: "yf_phono", kind: "furniture", name: "축음기", price: 5600, grade: "fine", source: "shop", dirs: 1, slots: 1, act: "음악 켜기", desc: "나팔 달린 축음기. 켜 두면 음표가 떠오르고 배 위에 잔잔한 노래가 흘러요." },
  { id: "yf_xmastree", kind: "furniture", name: "갑판 크리스마스 트리", price: 4200, grade: "fine", source: "season", season: "christmas", dirs: 1, slots: 1, glow: true, desc: "통에 심은 작은 전나무에 전구와 별. 12월에만 팔아요." },
  { id: "yf_snowman", kind: "furniture", name: "갑판 눈사람", price: 2800, grade: "common", source: "season", season: "winter", dirs: 1, slots: 1, desc: "선장 모자를 쓴 꼬마 눈사람. 겨울(12~2월)에만 팔아요." },
];

// ═════════════ 도장 (선체 염색) — 기존 염색권 체계 그대로 ═════════════
// 요트에 부위 두 개가 더 생긴다: yacht_hull 선체 · yacht_accent 포인트 띠 (클래식 세일은 돛). 상점·가방의 염색권(무작위 8종·색 확정·특수색)을
// 캐릭터·꾸미기처럼 그대로 쓴다 (염색 대상 목록에 「내 요트 · 선체」 「내 요트 · 포인트 띠」가 붙는다). 선박용품점은 요트 전용 확정 도장권만 더 판다.
// 12/9 운영자: 선체 염색은 기존 염색권 체계 그대로(염색권 값 그대로) — 요트 전용 유료 도장권은 팔지 않는다.
// 장식(크롬·금 테·창·나무 갑판)은 고정이고, 띠 색이 선체 색과 너무 비슷하면 그림이 띠를 자동으로 밝게/어둡게 밀어 구분한다 (yachtShopArt contrastAccent).
const PAINT: YachtShopRow[] = [
  { id: "yp_ticket", kind: "paint", name: "가진 염색권으로 칠하기", price: 0, grade: "common", source: "free", desc: "가방의 염색권(무작위 8종·색 확정·특수색)을 선체나 포인트 띠에 그대로 써요. 염색권 값·확률은 캐릭터 염색과 같아요." },
  { id: "yp_special", kind: "paint", name: "특수 도장권", price: 0, grade: "legend", source: "drop", dropNote: DROP_FAR, desc: "금빛 광택·반짝이·무지개·야광 중 하나를 골라 선체나 띠에 입혀요. 요트 전용." },
  { id: "yp_reset", kind: "paint", name: "기본색 되돌리기", price: 150, grade: "common", source: "shop", desc: "선체나 띠를 디자인 기본색으로 되돌려요 (염색 되돌리기와 같은 값)." },
];

// ═════════════ 깃발 12종 (레이더 마스트 · 1단계는 앞 유리 위 기둥) ═════════════
// 서쪽 칸은 배를 좌우로 뒤집어 그리므로 글자·한쪽 방향 그림은 넣지 않는다 (물고기·닻처럼 뒤집혀도 자연스러운 것만).
const FLAGS: YachtShopRow[] = [
  { id: "yg_moon", kind: "flag", name: "달물결 깃발", price: 0, grade: "common", source: "free", desc: "남색 바탕에 금빛 달과 물결. 마리나 기본 깃발이에요." },
  { id: "yg_pirate", kind: "flag", name: "해적 고양이 깃발", price: 4200, grade: "fine", source: "shop", desc: "검은 바탕에 고양이 해골과 뼈다귀 X. 무섭지 않아요." },
  { id: "yg_rainbow", kind: "flag", name: "무지개 깃발", price: 3200, grade: "common", source: "shop", desc: "일곱 빛 줄무늬 깃발." },
  { id: "yg_signal", kind: "flag", name: "만선기 줄", price: 5600, grade: "rare", source: "shop", desc: "마스트에서 뱃머리까지 이어진 알록달록 신호기 줄. 만선의 표시예요." },
  { id: "yg_fish", kind: "flag", name: "물고기 깃발", price: 3200, grade: "common", source: "shop", desc: "하늘색 바탕에 주황 물고기 한 마리." },
  { id: "yg_check", kind: "flag", name: "체크 레이스 깃발", price: 3500, grade: "fine", source: "shop", desc: "흑백 체크. 달리면 펄럭임이 빨라져요." },
  { id: "yg_heart", kind: "flag", name: "하트 깃발", price: 3200, grade: "common", source: "shop", desc: "분홍 바탕에 빨간 하트." },
  { id: "yg_star", kind: "flag", name: "별밤 깃발", price: 3500, grade: "fine", source: "shop", desc: "남보라 바탕에 별 셋. 밤엔 별이 살짝 빛나요." },
  { id: "yg_sakura", kind: "flag", name: "벚꽃 깃발", price: 3500, grade: "fine", source: "shop", desc: "연분홍 바탕에 흰 벚꽃 둘." },
  { id: "yg_anchor", kind: "flag", name: "닻 깃발", price: 3200, grade: "common", source: "shop", desc: "흰 바탕에 빨간 닻. 클래식 요트 클럽 느낌." },
  { id: "yg_trophy", kind: "flag", name: "금빛 트로피 깃발", price: 0, grade: "legend", source: "drop", dropNote: DROP_FAR, desc: "금실로 수놓은 트로피와 월계수. 밤에도 반짝여요." },
  { id: "yg_xmas", kind: "flag", name: "크리스마스 깃발", price: 3200, grade: "fine", source: "season", season: "christmas", desc: "초록 바탕에 빨간 리본과 금 방울. 12월에만 팔아요." },
];

// ═════════════ 선체 무늬 (데칼) 12종 — 선체 색 위, 포인트 띠 아래 ═════════════
// 무늬 색은 선체 색과 자동 대비 (선체가 무늬 색과 비슷하면 무늬를 밝게/어둡게). 선체 명암(4단계)을 그대로 따라 칠한다.
const DECALS: YachtShopRow[] = [
  { id: "yd_wave", kind: "decal", name: "물결 줄무늬", price: 6300, grade: "common", source: "shop", desc: "옆구리를 따라 흐르는 두 줄 물결." },
  { id: "yd_flame", kind: "decal", name: "불꽃", price: 8400, grade: "fine", source: "shop", desc: "뱃머리에서 고물로 번지는 주황·노랑 불꽃." },
  { id: "yd_stars", kind: "decal", name: "별 뿌리기", price: 7000, grade: "fine", source: "shop", desc: "고물 쪽으로 갈수록 성기게 흩어진 작은 별들." },
  { id: "yd_shark", kind: "decal", name: "상어 입", price: 9800, grade: "rare", source: "shop", desc: "뱃머리에 그린 상어 이빨과 눈. 전투기 노즈 아트처럼." },
  { id: "yd_rainbow", kind: "decal", name: "무지개 띠", price: 8400, grade: "fine", source: "shop", desc: "옆구리 아래를 감싸는 일곱 빛 띠." },
  { id: "yd_scale", kind: "decal", name: "물고기 비늘", price: 7700, grade: "fine", source: "shop", desc: "선체 전체에 겹겹이 비늘. 옅은 반짝임이 있어요." },
  { id: "yd_hibiscus", kind: "decal", name: "히비스커스", price: 7700, grade: "fine", source: "shop", desc: "옆구리에 커다란 히비스커스 꽃 셋과 잎." },
  { id: "yd_check", kind: "decal", name: "레이싱 체크", price: 7000, grade: "fine", source: "shop", desc: "뱃머리 쪽을 감싸는 흑백 체크." },
  { id: "yd_bolt", kind: "decal", name: "번개", price: 7000, grade: "fine", source: "shop", desc: "옆구리를 가로지르는 노란 번개 한 줄기." },
  { id: "yd_dots", kind: "decal", name: "물방울 도트", price: 6300, grade: "common", source: "shop", desc: "크고 작은 물방울 도트." },
  { id: "yd_ribbon", kind: "decal", name: "선물 리본", price: 7000, grade: "fine", source: "season", season: "christmas", desc: "배 전체를 선물처럼 묶은 빨간 리본. 12월에만 팔아요." },
  { id: "yd_goldvine", kind: "decal", name: "금박 덩굴", price: 0, grade: "legend", source: "drop", dropNote: DROP_FAR, desc: "옆구리를 감는 금박 덩굴무늬. 밤에 은은히 빛나요." },
];

// ═════════════ 이름판 5종 (배 이름은 게임 글자로 따로 얹는다 — 서쪽 칸에서도 안 뒤집힌다) ═════════════
const PLATES: YachtShopRow[] = [
  { id: "yn_white", kind: "plate", name: "흰 이름판", price: 0, grade: "common", source: "free", desc: "남색 글자의 흰 판. 기본 이름판이에요." },
  { id: "yn_chrome", kind: "plate", name: "크롬 이름판", price: 3500, grade: "common", source: "shop", desc: "볼트로 박은 은빛 크롬 판에 검은 글자." },
  { id: "yn_wood", kind: "plate", name: "금박 나무판", price: 4900, grade: "fine", source: "shop", desc: "니스 칠한 마호가니에 금박 글자." },
  { id: "yn_rope", kind: "plate", name: "밧줄 테 이름판", price: 4200, grade: "fine", source: "shop", desc: "밧줄을 두른 크림색 판. 클래식 요트 느낌." },
  { id: "yn_neon", kind: "plate", name: "네온 이름판", price: 6800, grade: "rare", source: "shop", glow: true, desc: "밤이면 분홍·하늘 네온 글자가 켜져요." },
  { id: "yn_pearl", kind: "plate", name: "진주 조개 이름판", price: 0, grade: "legend", source: "drop", dropNote: DROP_FAR, desc: "자개처럼 빛나는 판. 글자가 무지갯빛으로 흘러요." },
];

// ═════════════ 조명 (밤) — 항해등 · 갑판 조명 · 수중등 각각 한 가지씩 끼운다 ═════════════
const NAV: YachtShopRow[] = [
  { id: "yl_nav_classic", kind: "navLight", name: "항해등 · 클래식", price: 0, grade: "common", source: "free", desc: "마스트 흰 등과 뱃머리 빨강·초록. 기본이에요." },
  { id: "yl_nav_ice", kind: "navLight", name: "항해등 · 얼음 파랑", price: 3200, grade: "common", source: "shop", desc: "마스트등과 뱃머리 등을 차가운 파랑으로." },
  { id: "yl_nav_gold", kind: "navLight", name: "항해등 · 금빛", price: 3500, grade: "fine", source: "shop", desc: "모든 항해등을 따뜻한 금빛으로." },
  { id: "yl_nav_sakura", kind: "navLight", name: "항해등 · 벚꽃", price: 3500, grade: "fine", source: "shop", desc: "연분홍 항해등." },
  { id: "yl_nav_rainbow", kind: "navLight", name: "항해등 · 무지개", price: 0, grade: "legend", source: "drop", dropNote: DROP_FAR, desc: "천천히 색이 바뀌는 항해등." },
];
const DECK: YachtShopRow[] = [
  { id: "yl_deck_warm", kind: "deckLight", name: "갑판 조명 · 전구색", price: 0, grade: "common", source: "free", desc: "따뜻한 전구색 발밑등. 기본이에요." },
  { id: "yl_deck_moon", kind: "deckLight", name: "갑판 조명 · 달빛", price: 2800, grade: "common", source: "shop", desc: "푸른빛이 도는 흰 달빛." },
  { id: "yl_deck_lavender", kind: "deckLight", name: "갑판 조명 · 라벤더", price: 3500, grade: "fine", source: "shop", desc: "은은한 연보라." },
  { id: "yl_deck_mint", kind: "deckLight", name: "갑판 조명 · 민트", price: 3500, grade: "fine", source: "shop", desc: "시원한 민트빛." },
  { id: "yl_deck_candle", kind: "deckLight", name: "갑판 조명 · 촛불", price: 4200, grade: "fine", source: "shop", desc: "주황 촛불빛이 살짝 일렁여요." },
];
const UNDER: YachtShopRow[] = [
  { id: "yl_under_aqua", kind: "underLight", name: "수중등 · 아쿠아", price: 0, grade: "common", source: "free", desc: "배 밑 물을 청록으로. 기본이에요." },
  { id: "yl_under_deep", kind: "underLight", name: "수중등 · 심해 파랑", price: 4800, grade: "fine", source: "shop", desc: "짙고 깊은 파랑 물빛." },
  { id: "yl_under_violet", kind: "underLight", name: "수중등 · 보라", price: 4800, grade: "fine", source: "shop", desc: "보랏빛 물." },
  { id: "yl_under_coral", kind: "underLight", name: "수중등 · 산호", price: 4800, grade: "fine", source: "shop", desc: "분홍 산호빛 물." },
  { id: "yl_under_gold", kind: "underLight", name: "수중등 · 금빛", price: 6500, grade: "rare", source: "shop", desc: "배 밑이 금빛으로 일렁여요." },
  { id: "yl_under_aurora", kind: "underLight", name: "수중등 · 오로라", price: 0, grade: "legend", source: "drop", dropNote: DROP_FAR, desc: "초록·청록·보라가 천천히 흐르는 물빛." },
];

// ═════════════ 뱃고동 (소리 — 출항·어장 도착·[뱃고동] 칩에서 울림) ═════════════
const HORNS: YachtShopRow[] = [
  { id: "yh_basic", kind: "horn", name: "기본 뱃고동", price: 0, grade: "common", source: "free", desc: "낮고 둥근 「부우웅—」 한 번 (1.2초)." },
  { id: "yh_ferry", kind: "horn", name: "여객선 두 음", price: 3500, grade: "common", source: "shop", desc: "「뿌— 우웅」 높고 낮은 두 음. 큰 배가 들어오는 느낌 (1.8초)." },
  { id: "yh_steam", kind: "horn", name: "증기 기적", price: 4900, grade: "fine", source: "shop", desc: "「삐이익—」 날카로운 기적 뒤에 「칙칙」 김 빠지는 소리. 굴뚝에서 김이 퐁 올라요 (1.5초)." },
  { id: "yh_cat", kind: "horn", name: "고양이 뱃고동", price: 4200, grade: "fine", source: "shop", desc: "뱃고동 끝이 「냐아옹—」으로 올라가요. 낮게 시작해 높게 끝나는 웃긴 소리 (1.4초)." },
  { id: "yh_chime", kind: "horn", name: "오르골 차임", price: 4900, grade: "fine", source: "shop", desc: "「딩 동 댕 동」 맑은 오르골 네 음. 조용한 밤바다에 어울려요 (1.6초)." },
  { id: "yh_whale", kind: "horn", name: "고래 노래", price: 0, grade: "legend", source: "drop", dropNote: DROP_FAR, desc: "길고 깊은 혹등고래 노래 「우우-웅~」. 울리면 배 옆에 물기둥이 한 번 솟아요 (2.4초)." },
];

// ═════════════ 엔진 물살 (달릴 때 고물 뒤 물자국) ═════════════
const WAKES: YachtShopRow[] = [
  { id: "yw_basic", kind: "wake", name: "흰 물거품", price: 0, grade: "common", source: "free", desc: "고물 뒤 V자로 퍼지는 흰 물거품. 기본이에요." },
  { id: "yw_star", kind: "wake", name: "별가루 물살", price: 9500, grade: "fine", source: "shop", desc: "물거품 사이에 작은 별가루가 반짝이며 남아요." },
  { id: "yw_petal", kind: "wake", name: "꽃잎 물살", price: 9500, grade: "fine", source: "shop", desc: "분홍 꽃잎이 물살 따라 흩날려 떠가요." },
  { id: "yw_rainbow", kind: "wake", name: "무지개 물살", price: 0, grade: "legend", source: "drop", dropNote: DROP_FAR, desc: "물자국이 일곱 빛 띠로 길게 남아요." },
];

export const YACHT_SHOP: readonly YachtShopRow[] = [...FURNITURE, ...PAINT, ...FLAGS, ...DECALS, ...PLATES, ...NAV, ...DECK, ...UNDER, ...HORNS, ...WAKES];

/** 상점 창 탭 (조명 세 종류는 한 탭 「조명」, 뱃고동·물살은 「소리·물살」) */
export const YACHT_SHOP_TABS: readonly { key: string; label: string; kinds: readonly YachtShopKind[] }[] = [
  { key: "furniture", label: "갑판 가구", kinds: ["furniture"] },
  { key: "paint", label: "도장", kinds: ["paint"] },
  { key: "flag", label: "깃발", kinds: ["flag"] },
  { key: "decal", label: "선체 무늬", kinds: ["decal"] },
  { key: "plate", label: "이름판", kinds: ["plate"] },
  { key: "light", label: "조명", kinds: ["navLight", "deckLight", "underLight"] },
  { key: "sound", label: "소리·물살", kinds: ["horn", "wake"] },
];

export const YACHT_SHOP_GRADE_NAMES: Record<YachtShopGrade, string> = { common: "일반", fine: "고급", rare: "희귀", legend: "전설" };
export const YACHT_SHOP_SOURCE_NAMES: Record<YachtShopSource, string> = { shop: "상점", drop: "먼바다 드롭", season: "계절 한정", free: "기본" };

/** 도장 미리보기 대표 색 8가지 (견본 40색 DYE_PICK_SWATCHES 안에서 고름) */
export const YACHT_PAINT_SWATCHES: readonly { name: string; c: number }[] = [
  { name: "빨강", c: 0xa8282e },
  { name: "산호", c: 0xff9a3a },
  { name: "레몬", c: 0xfff2a8 },
  { name: "에메랄드", c: 0x1e6a40 },
  { name: "하늘", c: 0xb8e8f4 },
  { name: "남색", c: 0x26307a },
  { name: "라벤더", c: 0xdcc8ff },
  { name: "먹색", c: 0x34343c },
];

export const yachtShopRow = (id: string): YachtShopRow | undefined => YACHT_SHOP.find((r) => r.id === id);
export const yachtShopOf = (kind: YachtShopKind): YachtShopRow[] => YACHT_SHOP.filter((r) => r.kind === kind);
