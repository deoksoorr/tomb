// web 안에서 공유하는 데이터 타입과 API 응답 형태 (계약). 바꿀 때는 모든 사용처를 같이 고친다.

import type { ChairPerk } from "./chairPerks";
import type { PathGift, RetainView, TodoTick } from "./retain";
import { itemById, type AvatarDye, type ChampBoard, type MegaPin } from "@tomb/protocol";

export const CAUSE_TAGS = [
  "time",
  "interest",
  "better_idea",
  "already_exists",
  "technical",
  "server_cost",
  "team_split",
  "no_users",
  "other",
] as const;
export type CauseTag = (typeof CAUSE_TAGS)[number];

export const CAUSE_LABELS: Record<CauseTag, string> = {
  time: "시간 부족",
  interest: "흥미 상실",
  better_idea: "더 재밌는 게 생김",
  already_exists: "누가 이미 하고 있었음",
  technical: "생각보다 어려움",
  server_cost: "돈이 너무 듦",
  team_split: "같이 하던 사람이 떠남",
  no_users: "보여 줬지만 아무도 관심 없음",
  other: "기타",
};

/** Redis(graves:meta)에 저장되는 원본. ownerTokenHash는 절대 클라이언트로 내보내지 않는다. */
export type Grave = {
  id: string;
  name: string;
  epitaph: string;
  bornAt: string; // YYYY-MM-DD
  diedAt: string; // YYYY-MM-DD
  ageDays: number;
  lastTask?: string;
  causes: CauseTag[];
  causeDetail?: string;
  links?: string[];
  stack?: string[];
  imageUrl?: string;
  mourner: string;
  createdAt: number;
  /**
   * 11/18 성불 기간을 세기 시작한 시각 (없으면 createdAt). 성황당에서 되살리면 자리를 맨 뒤로 하려고 createdAt만 새로 정하고
   * 이 값은 처음 세운 때로 남긴다 — 이장했다 되살리기를 반복해 성불을 피하지 못하게
   */
  ageFrom?: number;
  hidden?: boolean;
  ownerTokenHash: string; // sha256(ownerToken). 원문은 저장하지 않음
  /** 세운 계정 (계정 개편 이후 묘비). 이 계정으로 들어오면 어느 기기에서든 수정·삭제할 수 있다 */
  ownerAccountId?: string;
  decor?: GraveDecor[];
  /** 묘비 디자인 (@tomb/protocol GRAVE_STYLES). 없으면 "auto"(생존 기간 규칙) */
  style?: string;
  /** 세운 채널 1..MAX_CHANNELS. 채널마다 묘지가 따로다. 예전 묘비(값 없음)는 1채널로 본다 */
  channel?: number;
  /** 상주의 한마디 (한 줄, 100자) */
  comment?: string;
  /** 12/2 영구 묘비 (관리자가 지정 — 운영자 묘비 「내일은 꼭 칼퇴근을…」). 기간·정원·1인 1묘비로 성불하지 않는다 */
  permanent?: boolean;
};

/** 묘비 꾸미기 (상점 아이템, 7일 유지) */
export type GraveDecor = { itemId: string; until: number };

/** 클라이언트로 내보내는 묘비 */
export type PublicGrave = Omit<Grave, "ownerTokenHash" | "hidden" | "ownerAccountId" | "channel"> & {
  /** 이 묘비가 있는 채널 (채널마다 묘지가 따로다) */
  channel: number;
  flowers: number;
  /**
   * @deprecated 살려주세요는 49번에서 없어졌다. 저장된 수는 보관만 하고 화면에는 내보내지 않는다 → 항상 0
   * (옛 클라이언트·맵 코드가 읽어도 깨지지 않게 필드만 남긴다)
   */
  revives: number;
  /** 만료되지 않은 꾸미기만 */
  decor?: GraveDecor[];
  /** 이 시각(epoch ms)이 지나면 성불한다 (묘역이 가득 차면 더 일찍 성불할 수 있다). 목록·상세에서 채운다 */
  passAt?: number;
};

// ── API 응답 ──

/**
 * GET /api/graves?channel=N — 그 채널의 묘비만, 등록 순(오래된 것 먼저) = 그 채널 격자 배치 순서. channel이 없으면 1채널.
 */
export type GraveListResponse = {
  channel: number;
  graves: PublicGrave[];
  /** @deprecated 살려주세요(다시 피어날 자리)는 49번에서 없어졌다 → 항상 빈 배열 */
  reviveTop: string[];
  /** 이 채널에서 최근(PASSED_RECENT_MS 안에) 성불한 묘비 id. 클라이언트가 아직 그 묘비를 그리고 있으면 빛 연출 뒤에 지운다 */
  passed?: string[];
  generatedAt: number;
};

/** GET /api/graves/[id] */
export type GraveDetailResponse = {
  grave: PublicGrave;
  /** 오늘 이미 헌화했는지 */
  myFlowerToday: boolean;
  /** 내 계정이 세운 묘비인지 (ownerToken이 없어도 수정·삭제·꾸미기 가능) */
  isMine: boolean;
};

/** POST /api/graves 와 PATCH /api/graves/[id] 의 입력 */
export type GraveInput = {
  name: string;
  epitaph: string;
  bornAt: string;
  diedAt: string;
  lastTask?: string;
  causes: CauseTag[];
  causeDetail?: string;
  links?: string[];
  stack?: string[];
  imageUrl?: string;
  /** 상주 = 등록한 유저이름 */
  mourner: string;
  /** 묘비 디자인 (생략하면 기존 디자인 유지, 유료 디자인으로 바꾸면 디자인권 1개 소모) */
  style?: string;
  /** 상주의 한마디 (선택, 100자) */
  comment?: string;
};

export type CreateGraveResponse = { grave: PublicGrave; ownerToken: string; earned: number };

/** 간단 묘비 세우기: "얼마나 살았나요" 선택지 (탄생일 = 오늘 - days + 1, 사망일 = 오늘) */
export const LIFESPAN_PRESETS = [
  { id: "day", label: "하루", days: 1 },
  { id: "week", label: "일주일", days: 7 },
  { id: "month", label: "한 달", days: 30 },
  { id: "season", label: "석 달", days: 90 },
  { id: "half", label: "반년", days: 180 },
  { id: "year", label: "1년", days: 365 },
  { id: "years", label: "몇 년", days: 730 },
] as const;
export type LifespanId = (typeof LIFESPAN_PRESETS)[number]["id"];

/**
 * POST /api/graves 의 간단 입력 (세우기 폼은 이것만 쓴다).
 * 묘비명이 비면 서버가 `향년 {N}일, 조용히 별세`를 넣는다. 사인을 안 고르면 "other". 상주는 세션 계정의 이름.
 * PATCH(수정)는 기존 GraveInput 전체 교체도 계속 받는다.
 */
export type QuickGraveInput = {
  name: string;
  lived: LifespanId;
  cause?: CauseTag;
  epitaph?: string;
  mourner: string;
  /** 묘비 디자인. 무료가 아니면 가방의 "gs_{style}" 디자인권 1개를 소모한다(없으면 409 NO_ITEM) */
  style?: string;
  /** 세울 채널 = 지금 들어가 있는 채널 (관람·오프라인이면 1) */
  channel: number;
  /** 상주의 한마디 (선택, 100자) */
  comment?: string;
};
export type UpdateGraveResponse = { grave: PublicGrave };
/** 반응 응답의 earned = 이번에 쌓인 포인트 (한도에 걸리면 0) */
export type FlowerResponse = { count: number; earned: number; todo?: TodoTick };
export type ReportResponse = { ok: true };

/**
 * POST /api/session { fresh?: boolean } — fresh면 기존 쿠키를 버리고 새 계정으로 시작("새로 시작").
 * POST /api/me/logout — 세션 쿠키를 지운다(코드가 없으면 그 계정으로 다시 못 들어온다는 안내는 UI가).
 */
export type SessionResponse = { visitorId: string };

/** POST /api/join 입력 */
export type JoinRequest = {
  channel: number | "auto";
  name: string;
  color: string;
  /** AVATAR_BODIES id */
  body?: string;
  /** 11/26 이번 접속 유입 (그 탭의 첫 입장 요청에만 — 리퍼러 호스트·utm, lib/signupSourceClient) */
  src?: { r?: string; us?: string; um?: string; uc?: string };
};

/**
 * POST /api/join 응답.
 * channel 모드: wsUrl은 `ws(s)://.../ch/{n}?t={token}` 형태. 클라이언트가 `&x=..&y=..`(스폰 위치)를 붙여 연결한다.
 * spectator 모드: 전체 상한 도달 → 관람 모드.
 */
export type JoinResponse =
  /** campOpen = 11/15 이 서버는 캠핑장 버스가 다닌다 (토큰에도 허락이 들어 있다). 없으면 정류장은 "준비 중" */
  /** seaOpen = 11/16 이 서버는 바닷가 버스가 다닌다 (토큰에 sea 허락) */
  | { mode: "channel"; channel: number; token: string; wsUrl: string; campOpen?: true; seaOpen?: true }
  /** 전체 400명이 차서 대기열. queueUrl을 QUEUE_POLL_MS마다 GET하면 QueueStatus가 온다(토큰 10분 유효) */
  | { mode: "queue"; queueUrl: string }
  | { mode: "spectator" };

// ── 계정·포인트·상점 ──
// 방문자 쿠키(vid) = 계정 id. 처음 오면 자동으로 익명 계정이 생긴다.
// "개인 코드"를 발급받아 두면 다른 기기에서 그 코드로 같은 계정에 들어올 수 있다.

/** GET /api/me (세션 필요) */
export type Me = {
  accountId: string;
  /** 마지막으로 쓴 유저이름 (코드 로그인한 기기의 입장 화면에 미리 채움) */
  name: string | null;
  /** 저장된 아바타 색·몸 모양 (코드로 시작·이어서 들어가기에선 그대로 쓰고 채널만 고른다) */
  color: string | null;
  body: string | null;
  /** 지금까지 모은 포인트 합계 (쓰더라도 줄지 않음, 포인트 랭킹 기준) */
  lifetimePoints: number;
  /** 안 읽은 내 소식 수 */
  activityUnread: number;
  /** 다음 닉네임 변경 가능 시각(0이면 지금 가능)과 다음 변경 비용 */
  nameChange: { nextAllowedAt: number; cost: number };
  /** 첫 방문 안내를 끝냈는지 (계정 기준 — 기기를 바꿔도 다시 안 뜬다) */
  tutorialDone: boolean;
  /** 12/2 프롤로그(첫 가입 애니메이션)를 봤는지 — lib/prologue */
  prologueSeen?: boolean;
  /** 12/2 이야기 1장 (lib/story1): seen = 본 장면 비트, done = 1장 완료(첫 걸음 큰 선물 받음). 예전 서버 응답에는 없을 수 있다 */
  story1?: { seen: number; done: boolean };
  /** 12/3 이야기 2·3·4장 (lib/story StoryView). 예전 서버 응답에는 없을 수 있다 */
  story?: import("./story").StoryView;
  points: number;
  /** 오늘(새벽 5시 기준) 모은 포인트 (출석 달력 보상·접속 시간 보너스 빼고 — 한도는 없다) */
  todayEarned: number;
  /**
   * today = 오늘 출석 도장을 받았는지, stayMinutes = 오늘 머문 시간(분, 10분 단위 — 60분이면 오늘 칸을 받을 수 있다),
   * bonusClaimed = 오늘 받은 접속 시간 보너스 구간 수 (lib/stayBonus.ts)
   */
  attendance: { today: boolean; streak: number; stayMinutes: number; bonusClaimed: number };
  /** 개인 코드를 발급받은 적이 있는지 (원문은 발급 때 한 번만 보여 준다) */
  hasCode: boolean;
  /** 가방: itemId → 개수 */
  inventory: Record<string, number>;
  /** 착용 중인 꾸미기 (만료 전, 부위마다 하나). 칭호 id가 있으면 그게 「보이는 칭호」 (머리 위·이름 옆) */
  equipped: { itemId: string; until: number }[];
  /** 12/9 능력 칭호 (효과만 — null = 비움). 예전 서버 응답에는 없다 → 보이는 칭호가 능력도 (lib/titles mePerkTitle) */
  perkTitle?: string | null;
  /** 벗어 둔 꾸미기 (만료 전). 남은 시간은 벗어 둔 동안에도 흐른다. POST /api/me/wear로 다시 입는다 */
  stash: { itemId: string; until: number }[];
  /** 11/22 포인트를 내고 영구로 산 꾸미기 id (되팔기는 이것만 — 선물·보상으로 받은 건 「판매 불가」). 없으면 빈 것 */
  bought?: string[];
  /** 내 계정이 세운 묘비 id */
  graves: string[];
  /** 46번: 염색한 부위 색 (없으면 color 하나 — 머리 = 몸, 포인트는 몸마다 원래 색) */
  dye?: AvatarDye;
  /** 11/22 아이템마다 색 보관함: colors = 커스텀 칸(빈 칸 null), sel = 지금 입는 칸 (-1 = 원래 색). 염색한 적 없는 아이템은 없다 */
  itemDyes?: Record<string, { colors: (string | null)[]; sel: number }>;
  /** 31번 운영자 계정 (관리자 화면에서 지정). 포인트가 줄지 않고 확성기가 무료, 묘비 상세에 운영자 삭제 버튼 */
  staff?: boolean;
  /** 25번: 선택권으로 영구 해금한 프리미엄 외형 id (PREMIUM_BODIES). 없으면 처음 6종만 */
  bodies?: string[];
  /** 휴면(90일 넘게 안 들어옴)에서 돌아왔다 → 닉네임을 다시 정해야(POST /api/names) 마을에 들어갈 수 있다 */
  renameRequired?: true;
  /** 주간 랭킹 1위 (지난주 1위인 랭킹 비트 + 본인이 오라를 껐으면 CHAMP_AURA_OFF — @tomb/protocol). 1위가 아니면 없음 */
  champ?: number;
  /** 11/24 회장님 독대 지난주 1위 혜택 갈래 (lib/chairPerks — 노멀 1위 normal · 헬 1위 hell · 2관왕 duo). 아니면 없음 */
  chair?: ChairPerk;
  /** 11/16 매니저 (관리자가 임명 — 전용 칭호·채팅 딱지뿐). 아니면 없음 */
  manager?: true;
  /** 11/18 새 이웃 꾸러미·첫 걸음 미션·오늘의 할 일 (lib/retain). 예전 서버 응답에는 없을 수 있다 */
  retain?: RetainView;
};

/**
 * POST /api/me/retain (lib/retain.ts): 새 이웃 꾸러미 받기 → { me, gift } · 첫 걸음 미션 한 칸 → { mask, step } ·
 * 첫 걸음 큰 선물·오늘의 할 일 받기 → { me, text }. text = 받은 것 글귀 (토스트)
 */
export type RetainResponse = { me?: Me; gift?: PathGift; gifts?: PathGift[]; mask?: number; text?: string; points?: number; ok?: true };

/** 휴면 계정이 돌아왔을 때 (입장 화면 안내·입장 거절 문구) */
export const DORMANT_RENAME_MESSAGE = "오래 접속하지 않아 휴면 계정이 되었어요. 닉네임을 다시 정해 주세요";

/** GET /api/names?name= → 쓸 수 있는 이름인지 (규칙 + 다른 계정이 쓰는지). 내 계정이 이미 쓰는 이름이면 ok */
export type NameCheckResponse = { ok: true; name: string } | { ok: false; reason: string };
/**
 * POST /api/names { name } → 이 계정 이름 등록 (이름이 아직 없을 때 · 휴면 재설정). 무료, 대기 기간 없음.
 * 다른 계정이 쓰는 이름이면 409 NAME_TAKEN, 이미 이름이 있으면 409 NAME_ALREADY_SET (바꾸기는 /api/me/name)
 */
export type NameClaimResponse = { me: Me };

/**
 * POST /api/me/wear `{ itemId }` → 벗어 둔 꾸미기를 다시 입기 (같은 부위에 입던 것은 벗어 둔 쪽으로)
 * POST /api/me/unequip `{ slot }` → 그 부위 벗기
 * 둘 다 바뀐 착용 상태의 증서를 같이 준다 (게임이 실시간 서버로 보낸다). 없으면 409 NO_ITEM
 */
export type WearResponse = { me: Me; lookGrant: string };
/**
 * GET /api/me/titles: 얻은 칭호 id(@tomb/protocol TITLE_IDS)와 지금 낀 칭호 (없으면 null). 이름·얻는 방법은 lib/titles.
 * fresh = 새로 알릴 칭호 (알림 창), unseen = 가방 [칭호] 칸에서 아직 안 본 칭호 ("NEW"·가방 점), first = 처음 확인 (이미 얻어 둔 칭호를 묶어 알린다)
 */
export type TitlesResponse = {
  earned: string[];
  /** 보이는 칭호 (머리 위·이름 옆) */
  equipped: string | null;
  /** 12/9 능력 칭호 (효과만). 예전 서버 응답에는 없다 */
  perk?: string | null;
  fresh: string[];
  unseen: string[];
  first: boolean;
  /** 진행 수치 (lib/titles TitleMetric → 값, 가방 칭호 칸 진행도) */
  progress: Record<string, number>;
  /** 운영자 계정: 모든 칭호를 쓸 수 있다 (진행도 대신 "운영자") */
  staff?: true;
  /** 12/5 희귀 휘장 칭호 id → 가진 사람 수 (칭호 창 「희귀 · n명」 — lib/titlesServer titleHolderCounts) */
  holders?: Record<string, number>;
  /** 12/17 즐겨찾기 칭호 (누른 순서 · 가진 것만, 최대 5) — 옛 서버면 없다 */
  favs?: string[];
};

/** POST /api/me/attend → 출석 처리 (입장할 때 호출, 하루 1번만 지급) */
/** look = 지금 착용 증서 (GET /api/me/look과 같은 값. 입장 때 따로 부르지 않게 같이 준다 — 옛 서버면 없다) */
export type AttendResponse = { me: Me; earned: number; look?: LookGrantResponse };
/** POST /api/me/code → 개인 코드 발급(재발급하면 이전 코드는 무효) */
export type CodeResponse = { code: string };
/** POST /api/me/login { code } → 이 기기를 그 계정으로 전환 (세션 쿠키 교체) */
export type CodeLoginResponse = { me: Me };
/** GET·DELETE /api/me/google → 이 계정의 구글 연결 (구글 설정이 없으면 404) */
export type GoogleStatusResponse = { linked: boolean; linkedAt: number | null };
/** POST /api/auth/google/claim → 구글로 새로 만든 계정에 연결. code = 새로 만든 개인 코드 (이미 있던 계정이면 null, 원문은 이때 한 번만) */
export type GoogleClaimResponse = { me: Me; code: string | null };
/** POST /api/shop/buy { itemId } */
export type BuyResponse = { me: Me };
/**
 * POST /api/shop/use { itemId, graveId? }
 *  - firework → grant(폭죽 증서, 60초) : 게임이 실시간 서버로 보낸다
 *  - cosmetic → lookGrant(착용 증서) : 게임이 실시간 서버로 보내 다른 사람에게도 보이게 한다
 *  - decor(graveId 필수, 내 묘비만) → grave(꾸미기가 반영된 묘비)
 */
export type UseItemResponse = { me: Me; grant?: string; lookGrant?: string; grave?: PublicGrave };
/** GET /api/me/look → 지금 착용 상태의 증서 (재접속 때) */
/** dye·body = 46·25번 지금 염색·몸 모양 (게임이 내 아바타에 입힌다) */
export type LookGrantResponse = { look: string[]; lookGrant: string; dye?: AvatarDye; body?: string | null; /** 주간 1위 값 (0 = 아님) */ champ?: number; /** 11/16 매니저 (1 = 매니저, 0 = 아님, 옛 응답엔 없음) */ mgr?: 0 | 1 };
/** GET /api/version → 배포 식별자. 다르면 새 버전 안내 */
/** version = 배포 id (다르면 평소 패치 배너), minClient = 이 배포가 요구하는 최소 클라이언트 버전 (내 CLIENT_VERSION보다 크면 강제 업데이트 창) */
export type VersionResponse = { version: string; minClient: number };

/**
 * GET /api/upload — 업로드 방식 안내 (Blob 토큰이 없으면 로컬 대체 경로).
 * prefix: 이 방문자 전용 업로드 경로 (`graves/{방문자 해시}/`). blob 모드에서는 반드시 `${prefix}${랜덤}.webp`로 올린다.
 * 서버는 묘비 생성/수정 때 imageUrl이 요청한 방문자의 prefix 아래에 있는지 확인한다(남의 이미지를 가져다 지우는 것 방지).
 */
export type UploadModeResponse = { mode: "blob" | "local"; prefix: string };
/** POST /api/upload/local (multipart, field "file") 응답 */
export type LocalUploadResponse = { url: string };

export type ApiError = { error: { code: string; message: string } };

// ── 클라이언트 localStorage 키 ──
export const LS = {
  name: "tomb.name",
  color: "tomb.color",
  volume: "tomb.volume",
  muted: "tomb.muted",
  /** 11/23 마지막으로 고른 배경음악 목록 (새로고침해도 그 목록으로 시작) */
  bgmPlaylist: "tomb.bgmPlaylist",
  playlist: "tomb.playlist",
  lastChannel: "tomb.lastChannel",
  /** { [graveId]: ownerToken } */
  ownerTokens: "tomb.ownerTokens",

} as const;

// ── 공지사항·문의 ──

/** GET /api/notices → 활성 공지(고정 먼저, 최신 순, 최대 20). 관리자: GET/POST /api/admin/notices, PATCH/DELETE /api/admin/notices/[id] */
export type Notice = {
  id: string;
  title: string;
  /** 본문. 개발자 노트 편집기로 쓴 글은 첫 문단만 (무거운 꼭지는 NoticeDoc으로 따로) */
  body: string;
  createdAt: number;
  pinned: boolean;
  /** 11/20 개발자 노트 편집기로 쓴 글: 한 줄 요약 */
  summary?: string;
  /** 11/20 개발자 노트 편집기로 쓴 글: 대표 이미지 주소 */
  hero?: string;
  /** 11/20 꼭지·맺음말(NoticeDoc)이 따로 저장돼 있다 (공지 목록 응답이 무거워지지 않게) */
  rich?: true;
  /** 마지막으로 고친 시각 */
  updatedAt?: number;
};
/** 개발자 노트 본문 블록: 소제목 · 글(빈 줄로 문단, 줄바꿈 그대로) · 이미지 */
export type NoticeBlock = { t: "h"; text: string } | { t: "p"; text: string } | { t: "img"; src: string };
/** 개발자 노트 본문(무거운 쪽). 공지 목록에는 싣지 않고 글 보기에서만 읽는다 */
export type NoticeDoc = {
  blocks: NoticeBlock[];
  outro: string;
  /** 「먼저 알려 드릴 것」 상자 */
  callout?: string;
  /** 11/20 정적 글을 편집기로 덮어쓸 때, 같은 id로 있던 예전 공지(글만) 원문. 「원본으로 되돌리기」가 이걸로 되살린다 */
  backup?: { title: string; body: string; pinned: boolean };
};
export type NoticeListResponse = { notices: Notice[] };
export type NoticeInput = { title: string; body: string; pinned?: boolean };

export const INQUIRY_CATEGORIES = [
  { id: "bug", label: "버그 신고" },
  { id: "idea", label: "제안" },
  { id: "account", label: "계정·포인트" },
  { id: "grave", label: "부적절한 묘비" },
  { id: "other", label: "기타" },
] as const;
export type InquiryCategory = (typeof INQUIRY_CATEGORIES)[number]["id"];

/**
 * POST /api/inquiry → 우리 문의함(관리자 문의 탭)에 저장된다. GitHub 설정(GITHUB_INQUIRY_REPO)이 있으면 이슈로도 보낸다.
 * message 10~1000자, contact(답장 받을 이메일 등)는 100자 — 게임 계정이 있으면 선택, 11/20 계정 없는 손님(개발자 노트)은 필수.
 * GitHub 저장소가 공개면 문의 내용이 공개되므로 UI는 `GET /api/inquiry` → { enabled, public }을 보고 안내한다.
 */
/** 11/20 문의를 보낸 곳 (없으면 게임 안 문의 창) */
export const INQUIRY_SOURCES = ["game", "devnote"] as const;
export type InquirySource = (typeof INQUIRY_SOURCES)[number];
export type InquiryInput = {
  category: InquiryCategory;
  message: string;
  contact?: string;
  /** 문의 당시 채널 (관리자 문의 탭·이슈에 표시) */
  channel?: number;
  source?: InquirySource;
  /** 11/20 봇 거르기 숨은 칸. 사람은 비워 두고, 채워 오면 접수한 척만 한다 */
  homepage?: string;
};
export type InquiryResponse = { ok: true };
/**
 * enabled는 이제 늘 true (예전 클라이언트용으로 남긴다). public = GitHub으로도 보내고 그 저장소가 공개일 때만 true.
 * signedIn = 11/20 게임 계정 쿠키가 있는지 (없으면 손님 — 연락처를 꼭 받는다)
 */
export type InquiryInfoResponse = { enabled: boolean; public: boolean; signedIn?: boolean };

// ── v3: 성황당·포인트 랭킹·머무르기 ──

/**
 * 성황당: 내가 이장(삭제)한 묘비는 30일 동안 성황당에 모셔지고 다시 모실(복구) 수 있다.
 * GET /api/shrine → 내 계정이 이장한 묘비들, POST /api/shrine/{id}/restore → 원래 채널 맨 뒤 자리로 복구.
 */
export const SHRINE_KEEP_DAYS = 30;
export type ShrineEntry = { grave: PublicGrave; removedAt: number; expiresAt: number };
export type ShrineListResponse = { entries: ShrineEntry[] };
/** POST /api/shrine/{id}/restore → 복구된 묘비 (원래 채널 맨 뒤 자리) */
export type ShrineRestoreResponse = { grave: PublicGrave };

/** GET /api/rank/points → 모은 포인트(lifetimePoints) 상위 50명과 내 순위 */
export type PointRankRow = { rank: number; name: string; points: number; me: boolean };
/** staff: 보는 사람이 운영자 (운영자는 순위에 들지 않는다) */
export type PointRankResponse = { rows: PointRankRow[]; mine: PointRankRow | null; staff?: true };

/** POST /api/me/presence (화면이 켜져 있는 동안 10분마다) → 머무르기 포인트 */
export const PRESENCE_INTERVAL_MS = 10 * 60_000;
/** 숨긴 탭은 이만큼마다 한 번만 보내고 서버가 몰아서 센다 (lib/store/types.ts presenceCatchup). 돌아오면 바로 한 번 */
export const PRESENCE_HIDDEN_INTERVAL_MS = 30 * 60_000;
/** 머무르기로 바뀐 내 정보 (POST /api/me/presence?lite=1): 잔액·모은 포인트·오늘 쌓은 포인트·오늘 머문 시간(분) */
export type PresenceTickInfo = { points: number; lifetimePoints: number; todayEarned: number; stayMinutes: number };
/**
 * lite=1(지금 화면): 계정 전체(me) 대신 바뀐 값만 tick으로 (너무 일러 적립하지 않았으면 tick 없음. 운영자는 지갑 채우기 때문에 me).
 * lite가 없는 옛 화면은 예전처럼 me 전체
 */
export type PresenceResponse = { earned: number; me?: Me; tick?: PresenceTickInfo };
/** POST /api/me/stay-bonus → 접속 시간 보너스 받기 (earned = 실제 들어온 포인트, count = 받은 구간 수) */
export type StayBonusResponse = { earned: number; count: number; me: Me };

// ── v4: 방 입장·소식·닉네임·오류·경제 ──

/** POST /api/join/room { room } → 방(마을·집·사냥터) 입장 토큰. wsUrl = `${REALTIME_WS_URL}/room/${encodeURIComponent(room)}?t=...` */
export type RoomJoinRequest = { room: string };
export type RoomJoinResponse = { room: string; token: string; wsUrl: string };

/**
 * 내 소식 (자리를 비운 사이 내 묘비·집에 생긴 일). GET /api/me/activity?since=epochMs → 최신 순 50개.
 * POST /api/me/activity/seen { at } → 여기까지 읽음. me.activityUnread로 안 읽은 수를 HUD에 띄운다.
 */
/**
 * revive는 49번 이전에 쌓인 소식 (API가 걸러 내고 보여 주지 않는다). passed = 내 묘비가 성불함 (who는 빈 문자열).
 * champ = 지난주 랭킹 1위 보상을 받음 (targetId = 그 주 월요일 YYYYMMDD, targetName = "포인트왕" · "2관왕(포인트왕·낚시왕)", who는 빈 문자열)
 */
export type ActivityKind = "flower" | "revive" | "houseLike" | "guestbook" | "restore" | "passed" | "champ";
export type ActivityItem = { id: string; kind: ActivityKind; at: number; who: string; targetId: string; targetName: string };
export type ActivityResponse = { items: ActivityItem[]; unread: number; lastSeenAt: number };

/** POST /api/me/name { name } → 닉네임 변경. 첫 변경 무료, 이후 NAME_CHANGE_PRICE 포인트, NAME_CHANGE_COOLDOWN_DAYS일에 한 번 */
export const NAME_CHANGE_PRICE = 300;
export const NAME_CHANGE_COOLDOWN_DAYS = 7;
export type NameChangeResponse = { me: Me; cost: number; nextAllowedAt: number };

/** POST /api/errors (세션 없어도 됨, 레이트리밋) — 클라이언트 오류 보고. 관리자 화면 "오류" 탭에서 본다 */
export type ErrorReport = { message: string; stack?: string; url: string; kind: "error" | "unhandledrejection" | "react" | "api"; ua?: string };

/** 관리자: GET /api/admin/economy?days=14 → 날짜별 적립(항목별)·사용(사유별) 합계 */
/** granted = 12/2 관리자 선물로 준 재료(mat)·요리(food) 개수 (포인트 아님, 있을 때만) */
/** bag = 12/10 가방이 가득 차서 못 넣은 수 (lib/forage/store BagStatField — autoFish·autoGather·hand·gatherEnd, 운영자 계정 제외) */
export type EconomyDay = { date: string; earned: Record<string, number>; spent: Record<string, number>; granted?: Record<string, number>; bag?: Record<string, number> };
/** totals는 `?totals=1`일 때만 (계정마다 Redis 명령이 들어 화면은 잔액 보기 API를 쓴다) */
export type EconomyResponse = { days: EconomyDay[]; totals?: { wallets: number; accounts: number } };

// ── 49번: 성불·1인 1묘비·랭킹 ──

/** 성불 기간 기본값 (관리자 설정으로 바꾼다) */
export const DEFAULT_PASS_DAYS = 14;
export const MIN_PASS_DAYS = 1;
export const MAX_PASS_DAYS = 365;
/** 목록 응답의 passed(빛 연출)에 넣는 최근 성불 기간 */
export const PASSED_RECENT_MS = 10 * 60_000;

/** 왜 성불했나: 기간이 다 됨 / 묘역이 가득 차 앞당겨짐 / 1인 1묘비 정리(새 묘비·옛 계정 정리) */
export type PassReason = "time" | "full" | "one";

/** 성불한 이야기 (성불 리스트 한 줄). 숨김 묘비는 공개 목록에 나오지 않는다 */
export type PassedEntry = {
  id: string;
  name: string;
  epitaph: string;
  mourner: string;
  bornAt: string;
  diedAt: string;
  ageDays: number;
  style?: string;
  comment?: string;
  channel: number;
  flowers: number;
  createdAt: number;
  passedAt: number;
};
/** GET /api/graves/passed?q=&offset= → 최신 성불 순 한 쪽. next가 있으면 offset=next로 다음 쪽 */
export type PassedListResponse = { entries: PassedEntry[]; next: number | null; total: number };

/**
 * GET /api/me/grave → 내 계정의 지금 묘비 (1인 1묘비). active가 있으면 새로 쓸 수 없고 active.passAt에 성불한다.
 * passDays = 지금 성불 기간 설정
 */
export type MyGraveStatusResponse = { active: PublicGrave | null; passDays: number };

/** 랭킹 (49번: 포인트·사냥 중심). huntKills = 사냥터 처치 수 합계, huntBest = 사냥터(zone)별 최단 클리어 시간(ms, 작을수록 위) */
/** house = 하우징 꾸밈 점수 (F11: 주간 = 이번 주에 꾸민 집, 전체 = 모든 집) */
/** look = 외형 꾸미기 점수 (지금 착용 중인 코디 파츠 가격대 점수 합, 기간 구분 없음 — lib/lookScore.ts) */
/** huntLevel = 사냥터 캐릭터 레벨 (같으면 경험치, 기간 구분 없음 — lib/huntLevelRank.ts) */
/** tower = 11/15 야근 빌딩 최고 층 (이번 주·전체, 층 높은 순 → 그 층에 먼저 도달한 순. value = 층, sub = 도달한 시각 — lib/towerRank.ts) */
export const RANK_BOARDS = ["points", "huntKills", "huntBest", "house", "fish", "look", "huntLevel", "tower", "stay"] as const;
export type RankBoard = (typeof RANK_BOARDS)[number];
/** week = 이번 주(월요일 새벽 5시부터, lib/gameDay), all = 전체 */
export type RankPeriod = "week" | "all";
/**
 * sub: 보조 줄 (house 랭킹은 "번지 · 주인 이름"). items: look 랭킹의 지금 착용 파츠 전부 (부위 순, 프리미엄 외형은 "body:{id}" — lib/lookScore.wornParts). gear: huntLevel 랭킹의 장착 무기 id.
 * ns: 그 사람의 닉네임 꾸미기 id (이름 글자·이름표, 만료 전 착용만 — lib/nameStyleRank). 없거나 집 랭킹이면 없다 (옛 화면은 무시한다)
 */
/** star: 11/15 사냥 레벨 랭킹의 초월 레벨 표시 (★51..★100, 레벨 50만) */
export type RankRow = { rank: number; name: string; value: number; me: boolean; sub?: string; items?: string[]; gear?: string; ns?: string[]; star?: number };
/** GET /api/rank?board=&period=&zone=&me=1 */
export type RankResponse = {
  board: RankBoard;
  period: RankPeriod;
  /** huntBest의 사냥터 id (11/16 사냥터별 — 난이도 id로 물어도 그 난이도 첫 사냥터 id로 돌려준다) */
  zone?: string;
  /** fish(최대어)의 물고기 id, 모든 물고기면 "all" */
  fish?: string;
  rows: RankRow[];
  mine: RankRow | null;
  /** 보는 사람이 운영자 (운영자는 순위에 들지 않는다 — 내 순위 대신 안내) */
  staff?: true;
};

// ── 주간 랭킹 1위 보상 · 이번 주 레이스 (lib/weeklyChamp) ──

/** 시상대·지난주 1위에 그리는 캐릭터 모습 */
export type ChampAvatar = { color: string; body: string; look: string[]; dye?: AvatarDye };
/** 한 주 1위 한 줄 (value = 포인트 P · 처치 수 · 크기 cm×10, sub = 낚시면 물고기 이름) */
export type ChampWinnerView = { board: ChampBoard; name: string; value: number; sub?: string; me?: true };
/** 명예의 전당 한 주 */
export type ChampWeekView = { week: string; winners: ChampWinnerView[] };
/**
 * GET /api/champ (?me=1): 지난주 1위(모습 포함)·명예의 전당(최근 주부터).
 * me=1이면 mine: 지금 1위 값(bits, 0 = 아님)·오라 끔·아직 안 본 1위 알림(unseen)
 */
export type ChampResponse = {
  /** 지난주 (월요일 YYYYMMDD) */
  week: string;
  last: (ChampWinnerView & { avatar: ChampAvatar })[];
  hall: ChampWeekView[];
  /** 1위 보상 포인트 (랭킹 하나당) */
  points: number;
  mine?: { bits: number; auraOff: boolean; unseen: ChampUnseenView | null };
};
/** 아직 안 본 1위 알림 (week = 그 주 월요일 또는 시험 지급 id "test:…", test = 테스트 서버 운영자 시험 지급) */
export type ChampUnseenView = { week: string; boards: ChampBoard[]; test?: true };
/** GET /api/champ/me: 접속 중인 화면이 가볍게 확인하는 내 1위 상태 (bits 0 = 아님) */
/** until = 지금 자격(배지·전용 오라)이 끝나는 시각 (ms, 1위가 아니면 0) */
export type ChampMeResponse = { bits: number; unseen: ChampUnseenView | null; points: number; until: number };
/** 이번 주 레이스 시상대 한 칸 */
export type RaceRow = { rank: number; name: string; value: number; sub?: string; me: boolean; avatar: ChampAvatar };
/** GET /api/champ/race: 이번 주 랭킹 3개의 1~3등 · 마감 시각 · 내 순위와 1위와의 차이 */
export type RaceResponse = {
  week: string;
  /** 마감 (다음 월요일 새벽 5시 한국 시간, ms) */
  endsAt: number;
  boards: { board: ChampBoard; top: RaceRow[]; mine: { rank: number; value: number; gap: number } | null }[];
  /** 보는 사람이 운영자 (순위에 들지 않는다) */
  staff?: true;
};

// ── 10번 출석 달력 · 11번 선물함 · 23번 확성기 ──

/** 출석 달력 한 칸 상태: stamped = 도장, missed = 못 받고 지난 날(회색), today = 오늘(받을 수 있으면 claimable), future = 아직 */
export type CalendarDayState = "stamped" | "missed" | "today" | "future";
/**
 * GET /api/me/calendar?month=YYYYMM (없으면 이번 달, 이번 달~2달 전까지) → 한 달 달력.
 * days[i] = (i+1)일. points = 그날 받은 포인트(도장만 있으면 0)
 */
export type CalendarResponse = {
  month: string;
  /** 오늘 (게임 날짜 YYYYMMDD, 한국 시간 새벽 5시에 바뀐다) */
  today: string;
  /** 1일의 요일 (0 = 일요일) */
  firstWeekday: number;
  days: { day: number; state: CalendarDayState; points: number }[];
  /** 오늘 칸을 지금 받을 수 있는지 (그날 정해진 시간만큼 머묾 + 아직 안 받음) */
  claimable: boolean;
  stayMinutes: number;
  needMinutes: number;
  streak: number;
  /** 한 달 개근 보상을 받았으면 그 포인트 */
  monthBonus: number | null;
  /** 11/19 보상 글귀 (사냥 아이템 — lib/calendar ATTEND_GIFT 등) */
  rewards: { daily: string; streak: string; streakEvery: number; monthly: string };
  /** 이번 달 보상 길: 출석 구간(3·7·14·21·28일)마다 코디 1개 (lib/attendTiers.ts) */
  tiers: AttendTierView[];
};
/** 보상 길 한 칸. itemId = 받은(또는 받을) 꾸미기 (후보가 없으면 null), termDays = 이용 기간 (null = 영구) */
export type AttendTierView = { days: number; termDays: number | null; itemId: string | null; received: boolean };
/** 출석 도장을 찍으면서 받은 구간 코디 */
export type AttendTierGrant = { days: number; itemId: string; termDays: number | null };
/** POST /api/me/calendar/claim → 오늘 칸 받기. 머문 시간이 모자라면 409 NOT_YET, 이미 받았으면 409 ALREADY */
export type CalendarClaimResponse = {
  calendar: CalendarResponse;
  me: Me;
  earned: { daily: number; streak: number; monthly: number };
  /** 11/19 이번 도장으로 받은 사냥 아이템 (매일·7일 연속·한 달 개근 — 사냥 가방에 들어간다) */
  gifts: { daily: string; streak: string | null; monthly: string | null };
  /** 이번 도장으로 닿은 구간 코디 보상 (없으면 빈 배열) */
  tierRewards: AttendTierGrant[];
};

/**
 * 선물 기간 (캐릭터 꾸미기만): 3일·7일·30일·영구. 없으면 기본 — 가방에 이용권으로 들어가 쓸 때부터 그 아이템 기본 기간(24시간).
 * 기간을 고르면 받는 즉시 벗어 둔 꾸미기(입고 있으면 그 자리)에 그 기간만큼 늘어난다. 영구는 30번 영구 소장과 같다
 */
export const GIFT_TERMS = {
  "3d": { label: "3일", ms: 3 * 86_400_000 },
  "7d": { label: "7일", ms: 7 * 86_400_000 },
  "30d": { label: "30일", ms: 30 * 86_400_000 },
  perm: { label: "영구", ms: null },
} as const;
/**
 * 12/12 운영자 「모든 아이템을 기간 정해 보낼 수 있게」: 3·7·30일 말고도 1~365일 아무 날 수 ("14d" 꼴) + 영구.
 * GIFT_TERMS는 자주 쓰는 고르기 목록으로 그대로 둔다 (옛 선물의 term 값도 그대로 읽힌다)
 */
export type GiftTerm = "perm" | `${number}d`;
export const GIFT_TERM_DAYS_MAX = 365;
const TERM_DAYS_RE = /^([1-9]\d{0,2})d$/;
/** 날 수 기간이면 그 날 수 (영구·잘못된 값은 null) */
export const giftTermDays = (t: unknown): number | null => {
  const m = typeof t === "string" ? TERM_DAYS_RE.exec(t) : null;
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= GIFT_TERM_DAYS_MAX ? n : null;
};
export const isGiftTerm = (t: unknown): t is GiftTerm => t === "perm" || giftTermDays(t) !== null;
/** 기간 길이 (영구 = null) */
export const giftTermMs = (t: GiftTerm): number | null => (t === "perm" ? null : (giftTermDays(t) ?? 0) * 86_400_000);
/** 「7일」·「영구」 */
export const giftTermLabel = (t: GiftTerm): string => (t === "perm" ? "영구" : `${giftTermDays(t) ?? 0}일`);
/** 기간을 고를 수 있는 선물 아이템: 부위가 있는 캐릭터 꾸미기 (묘비 꾸미기는 놓을 때 기간이 정해져 기본만) */
export const giftHasTerm = (id: string) => {
  const it = itemById(id);
  return it?.kind === "cosmetic" && !!it.slot;
};
/** 한 선물에 넣는 아이템 종류 수·개수 상한 (관리자 화면과 서버 검증 공용) */
export const GIFT_MAX_ITEMS = 10;
export const GIFT_MAX_COUNT = 99;
/** 여러 계정에 한 번에 보낼 때 최대 계정 수 (접속 중 알림 notifyMe도 한 번에 50명까지) */
export const GIFT_MAX_TARGETS = 50;

/** 선물 아이템 (카탈로그 아이템 id × 개수). term = 기간 (꾸미기만, 이때 개수는 1) — 옛 선물엔 없다 */
export type GiftItem = { itemId: string; count: number; term?: GiftTerm };
/** 내 선물함 한 통. claimedAt = 받은 시각 (없으면 아직), expiresAt = 이때까지 안 받으면 사라짐 */
export type GiftEntry = {
  id: string;
  from: string;
  note: string;
  points: number;
  items: GiftItem[];
  createdAt: number;
  expiresAt: number;
  claimedAt: number | null;
};
/** GET /api/gifts → 내 선물함 (최신 먼저). unclaimed = 아직 안 받은 선물 수 (빨간 점) */
/** notice = 이번 응답에서 한 번만 띄울 알림 (오래 비운 집을 정리해 낸 포인트를 선물로 넣었을 때) */
export type GiftListResponse = { gifts: GiftEntry[]; unclaimed: number; notice?: string };
/** POST /api/gifts/{id} → 받기 (한 번만). DELETE /api/gifts/{id} → 지우기 (안 받은 선물을 지우면 버려진다) */
export type GiftClaimResponse = { gift: GiftEntry; me: Me; points: number };

/** 확성기 기록 한 줄 */
/** staff = 운영자 계정이 외친 것 (서버가 계정으로 판별 → 이름 금색) */
export type MegaphoneEntry = { id: string; name: string; text: string; scope: "channel" | "all"; ch: number; at: number; staff?: true; /** 마을 공지(주간 1위 소식 등) 줄 — 금색이지만 "운영자" 딱지는 없다 */ system?: true; /** 11/15 이 줄로 바꿔 끼운 앞 공지 id (긴급 의뢰 끝 공지 → 시작 공지를 뺀다) */ replaces?: string; /** 11/16 매니저 계정이 외친 것 → "매니저" 딱지 */ mgr?: true };
/** GET /api/megaphone?channel=N → 그 채널에서 보이는 최근 확성기 (모든 채널 확성기 포함, 숨긴 것 빼고, 오래된 것 먼저 최대 20개) */
/** pins = 11/17 확성기 창 맨 위 고정 공지 (그 채널 것 먼저, 모든 채널 것 다음, 최대 2개. 옛 서버는 없다) */
export type MegaphoneListResponse = { entries: MegaphoneEntry[]; pins?: MegaPin[] };
/** POST·DELETE /api/megaphone/pin → 운영자가 고정 공지를 쓰거나 지운 뒤 그 채널에서 보이는 고정 공지 */
export type MegaPinResponse = { pins: MegaPin[] };
/** POST /api/megaphone { itemId, text, channel } → 확성기 1개를 쓰고 증서를 받는다 (게임이 실시간 서버로 보낸다) */
export type MegaphoneUseResponse = { entry: MegaphoneEntry; grant: string; me: Me };
