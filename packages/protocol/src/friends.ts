// 친구: 웹 API·실시간 서버·클라이언트가 함께 쓰는 규칙.
// 포인트·아이템 보상은 없다 (부계정으로 친구를 늘려 얻을 것이 없게).

/** 한 계정의 친구 수 상한 */
export const FRIEND_MAX = 50;
/** 보낸 신청·받은 신청 각각의 상한 (아직 답하지 않은 것) */
export const FRIEND_PENDING_MAX = 30;
/** 답하지 않은 신청은 이만큼 지나면 사라진다 */
export const FRIEND_REQUEST_KEEP_DAYS = 14;

/**
 * 월드 채널에서 실내(하위 장면)에 들어가 있을 때 어디인지 (away 이벤트의 p). 친구 창에 "집 안"·"사냥터"처럼 보여 준다.
 * 옛 클라이언트는 보내지 않는다 → 그냥 "실내"
 */
export const AWAY_PLACES = ["shop", "house", "village", "hunt", "game", "bus"] as const;
export type AwayPlace = (typeof AWAY_PLACES)[number];
export const isAwayPlace = (v: unknown): v is AwayPlace => typeof v === "string" && (AWAY_PLACES as readonly string[]).includes(v);
export const AWAY_PLACE_LABEL: Record<AwayPlace, string> = {
  shop: "잡화점",
  house: "집 안",
  village: "분양 마을",
  hunt: "사냥터",
  game: "놀이 중",
  // 11/15 마을 ↔ 캠핑장 버스를 타고 가는 중 (몇 초)
  bus: "버스 안",
};

/** 실내가 집이면 그 집 id (away 이벤트의 h) — 친구가 그 집으로 따라 들어간다 */
export const AWAY_HOUSE_RE = /^[A-Za-z0-9_-]{4,24}$/;

/** 실시간 서버가 아는 한 사람의 자리 (내부 요청 /internal/where 응답). 좌표는 서버 위치. house = 들어가 있는 집 id */
export type PeerWhere = { ch: number; sid: number; x: number; y: number; /** 11/20 닉네임 (실시간 서버 안·운영자 목록에만. 친구 창은 쓰지 않는다) */ name?: string; away?: true; place?: AwayPlace; house?: string; /** 11/15 캠핑장에 있으면 "camp", 11/16 바닷가면 "sea" (없으면 마을) */ map?: "camp" | "sea"; /** 12/9 마리나 요트 갑판 위 (b = 칸, nm = 배 이름, n = 타 있는 사람 수, own = 주인). 이때 x·y는 그 칸 앞 부잔교 (친구 창 [이동하기]는 배에 태우지 않는다) */ yacht?: PeerYacht };
/** 12/9 친구 위치의 요트 (PeerWhere.yacht) */
export type PeerYacht = { b: number; nm: string; n: number; own?: true; sea?: true; /** 12/10 항해 중 닻을 내려 멈춤 (선상 그릴·낚시 — yachts 표 sl.anc와 같은 값) */ anc?: true; /** 12/10 먼바다에 나가 있음 (0 어장 밖 · 1 어장 위에 닻 · 2 큰 어군 위에 닻 — 웹 낚시가 먼바다 표를 고른다, protocol openSea) */ os?: 0 | 1 | 2 };

/**
 * 12/12 운영자 「요트 타고 먼바다로 갔을 때 … 아예 막아버려」: 친구가 요트에 타 있으면(정박 중 갑판 포함) 친구한테 가기·운영자 순간이동을 막는다.
 * 화면(친구 창·운영자 명단·장면)과 서버(웹 친구 위치·실시간 tp)가 같은 문구
 */
export const FRIEND_ON_YACHT_MSG = "친구가 요트에 타 있어서 갈 수 없어요.";
/** 폰(터치) 안내 띠는 짧게 — 한 줄에 들어가게 */
export const FRIEND_ON_YACHT_SHORT = "친구가 요트에 타 있어 못 가요.";
/** 친구한테 가기 막힘 안내: 터치면 짧게 */
export const friendOnYachtMsg = (touch: boolean): string => (touch ? FRIEND_ON_YACHT_SHORT : FRIEND_ON_YACHT_MSG);

/**
 * 친구 퇴장 알림 유예: 연결이 끊기거나 채널을 나간 뒤 이 안에 다시 들어오면(새로고침·채널 이동·잠깐 끊김) 알리지 않는다
 */
export const FRIEND_LEAVE_GRACE_MS = 5_000;
/** 친구 키 모양 (웹 서버의 HMAC 16자) */
export const FRIEND_KEY_RE = /^[A-Za-z0-9_-]{16}$/;

/** 실시간 서버가 채널별 접속자 자리를 기억해 두는 시간 (위치 조회를 가볍게) */
export const WHERE_CACHE_MS = 10_000;
/** 위치 조회 한 번에 물을 수 있는 계정 수 (친구 상한 + 여유) */
export const WHERE_MAX_IDS = 60;
