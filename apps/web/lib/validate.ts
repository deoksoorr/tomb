import { checkName, isAvatarBody, isAvatarColor, isGraveStyle, isShopListed, isStarterBody, itemById, ROOM_ID_RE, type CosmeticSlot } from "@tomb/protocol";
import { SrcInputSchema } from "./signupSource";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { BALANCE_CAP, CODE_RE, normalizeCode } from "./economy";
import { GRAVE_CHANNELS } from "./store/channels";
import { ageDays, parseYmd, suggestEpitaph, todayKst } from "./epitaph";
import { isAllowedImageUrl } from "./blob";
import { REPORT_REASONS } from "./reports";
import { HttpError } from "./http";
import {
  CAUSE_TAGS,
  INQUIRY_CATEGORIES,
  INQUIRY_SOURCES,
  LIFESPAN_PRESETS,
  MAX_PASS_DAYS,
  MIN_PASS_DAYS,
  type InquiryCategory,
  type LifespanId,
} from "./types";

// 따로 메시지를 달지 않은 오류(타입 불일치 등)도 한국어로 나오게 한다
z.config(z.locales.ko());

/** 글자 수는 코드포인트 기준 (suggestEpitaph와 같은 기준) */
const within = (max: number) => (s: string) => [...s].length <= max;
const oneLine = (s: string) => s.replace(/\s+/g, " ");
const dedupe = <T>(a: T[]) => [...new Set(a)];

const requiredLine = (max: number, empty: string, tooLong: string) =>
  z.string().trim().overwrite(oneLine).min(1, empty).refine(within(max), tooLong);

/** 빈 문자열·null은 "입력 안 함"으로 본다 */
const optional = <T extends z.ZodType<string | string[]>>(schema: T) =>
  schema.nullish().transform((v) => (v && v.length ? v : undefined));

const ymd = z.string().refine((s) => !Number.isNaN(parseYmd(s)), "날짜는 YYYY-MM-DD 형식으로 적어 주세요.");

function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

const tagList = (item: z.ZodString, max: number, tooMany: string) =>
  z
    .array(item)
    .max(max, tooMany)
    .transform((a) => dedupe(a.filter(Boolean)));

/** 묘비 디자인 (GRAVE_STYLES). 유료 디자인의 디자인권 확인·소모는 라우트가 저장과 함께 한다 */
const graveStyle = z.string().refine((s) => isGraveStyle(s), "알 수 없는 묘비 디자인이에요.").optional();

/** 상주의 한마디 (선택, 한 줄 100자) */
const graveComment = optional(z.string().trim().overwrite(oneLine).refine(within(100), "한마디는 100자까지 적을 수 있어요."));
const avatarColor = z.string().refine(isAvatarColor, "고를 수 있는 색이 아니에요.");
// 입장·출석 때 보내는 몸: 아는 몸이면 받되(이미 프리미엄 외형인 계정의 입장 화면도 보낸다), 계정에 새로 저장되는 건 처음 6종뿐
// (프리미엄·운영자 외형은 상점 외형 바꾸기로만 — 모르는 값은 거절, 프리미엄 값은 버린다)
const avatarBody = z
  .string()
  .refine(isAvatarBody, "고를 수 있는 모양이 아니에요.")
  .transform((b) => (isStarterBody(b) ? b : undefined));

/** 묘비를 세울 채널 (채널마다 묘지가 따로다) */
export const graveChannel = z.number("채널 번호가 올바르지 않아요.").int().min(1, `채널은 1~${GRAVE_CHANNELS} 중 하나예요.`).max(GRAVE_CHANNELS, `채널은 1~${GRAVE_CHANNELS} 중 하나예요.`);

/** 유저이름 규칙(@tomb/protocol checkName)을 그대로 쓰고, 정규화된 이름을 돌려준다 */
const userName = z.string().transform((s, ctx) => {
  const r = checkName(s);
  if (r.ok) return r.name;
  ctx.addIssue({ code: "custom", message: r.reason });
  return z.NEVER;
});

export const GraveInputSchema = z
  .object({
    name: requiredLine(40, "그만둔 것의 이름을 적어 주세요.", "이름은 40자까지 적을 수 있어요."),
    epitaph: requiredLine(30, "묘비명을 적어 주세요.", "묘비명은 30자까지 적을 수 있어요."),
    bornAt: ymd,
    diedAt: ymd,
    lastTask: optional(
      z.string().trim().overwrite(oneLine).refine(within(20), "마지막으로 하던 일은 20자까지 적을 수 있어요."),
    ),
    causes: z
      .array(z.enum(CAUSE_TAGS, "알 수 없는 사인이에요."))
      .min(1, "사인을 하나 이상 골라 주세요.")
      .transform(dedupe),
    causeDetail: optional(z.string().trim().refine(within(200), "사인 상세는 200자까지 적을 수 있어요.")),
    links: optional(
      tagList(z.string().trim().max(500, "링크가 너무 길어요."), 3, "링크는 3개까지 넣을 수 있어요.").refine(
        (a) => a.every(isHttpUrl),
        "링크는 http:// 또는 https:// 주소만 넣을 수 있어요.",
      ),
    ),
    stack: optional(
      tagList(
        z.string().trim().refine(within(20), "기술 스택 태그는 20자까지 적을 수 있어요."),
        5,
        "기술 스택은 5개까지 넣을 수 있어요.",
      ),
    ),
    imageUrl: optional(z.string().trim().refine((s) => !s || isAllowedImageUrl(s), "업로드한 이미지만 쓸 수 있어요.")),
    mourner: userName,
    style: graveStyle,
    comment: graveComment,
    /** 세울 채널. 수정(PATCH)에서는 무시한다 (묘비는 채널을 옮기지 않는다) */
    channel: graveChannel.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.diedAt < v.bornAt)
      ctx.addIssue({ code: "custom", path: ["diedAt"], message: "사망일은 탄생일보다 빠를 수 없어요." });
    if (v.diedAt > todayKst())
      ctx.addIssue({ code: "custom", path: ["diedAt"], message: "미래 날짜는 고를 수 없어요." });
  })
  // 향년은 클라이언트 값을 믿지 않고 서버가 계산한다
  .transform((v) => ({ ...v, ageDays: ageDays(v.bornAt, v.diedAt) }));

export type ParsedGraveInput = z.output<typeof GraveInputSchema>;

/** 간단 입력의 "얼마나 살았나요" → 날짜 (KST 오늘이 사망일, 향년 = 고른 날수) */
export function quickLifespan(lived: LifespanId, today = todayKst()): { bornAt: string; diedAt: string; ageDays: number } {
  const days = LIFESPAN_PRESETS.find((p) => p.id === lived)!.days;
  const bornAt = new Date(parseYmd(today) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  return { bornAt, diedAt: today, ageDays: days };
}

const LIFESPAN_IDS = LIFESPAN_PRESETS.map((p) => p.id) as [LifespanId, ...LifespanId[]];

/**
 * 간단 묘비 세우기 (QuickGraveInput) → 전체 입력과 같은 모양으로 바꾼다.
 * 묘비명이 비면 `향년 {N}일, 조용히 별세`, 사인을 안 고르면 기타.
 */
export const QuickGraveInputSchema = z
  .object({
    name: requiredLine(40, "그만둔 것의 이름을 적어 주세요.", "이름은 40자까지 적을 수 있어요."),
    lived: z.enum(LIFESPAN_IDS, "얼마나 살았는지 골라 주세요."),
    cause: z.enum(CAUSE_TAGS, "알 수 없는 사인이에요.").optional(),
    epitaph: optional(z.string().trim().overwrite(oneLine).refine(within(30), "묘비명은 30자까지 적을 수 있어요.")),
    mourner: userName,
    style: graveStyle,
    comment: graveComment,
    channel: graveChannel,
  })
  .transform(({ name, lived, cause, epitaph, mourner, style, comment, channel }): ParsedGraveInput => {
    const life = quickLifespan(lived);
    const none = { lastTask: undefined, causeDetail: undefined, links: undefined, stack: undefined, imageUrl: undefined };
    const epitaphOrDefault = epitaph ?? suggestEpitaph(life.ageDays);
    return { ...none, name, mourner, style, comment, channel, ...life, causes: [cause ?? "other"], epitaph: epitaphOrDefault };
  });

/** POST /api/graves: `lived`가 있으면 간단 입력, 아니면 전체 입력 */
export const createGraveSchema = (raw: unknown) =>
  raw && typeof raw === "object" && "lived" in raw ? QuickGraveInputSchema : GraveInputSchema;

export const JoinRequestSchema = z.object({
  channel: z.union([z.literal("auto"), z.number().int().min(1).max(99)], "채널 번호가 올바르지 않아요."),
  name: userName,
  color: avatarColor,
  /** 없으면 계정에 저장된 몸 모양 */
  body: avatarBody.optional(),
  /** 11/26 이번 접속 유입 (그 탭의 첫 입장 요청에만, lib/signupSource). 모양이 틀리면 없는 것으로 */
  src: SrcInputSchema.catch(undefined),
});

/** 신고 사유는 선택. 본문이 없거나 사유가 없으면 "other" */
export const ReportRequestSchema = z.object({
  reason: z.enum(REPORT_REASONS, "알 수 없는 신고 사유예요.").default("other"),
});

export const ADMIN_ACTIONS = ["hide", "unhide", "delete", "resetReports", "permanent", "unpermanent"] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];
const adminAction = z.enum(ADMIN_ACTIONS, "action은 hide, unhide, delete, resetReports, permanent, unpermanent 중 하나여야 해요.");

export const AdminActionSchema = z.object({ action: adminAction });
/** 관리자: 성불 기간(일) */
export const GraveSettingsSchema = z.object({ passDays: z.number().int().min(MIN_PASS_DAYS).max(MAX_PASS_DAYS) });

export const AdminBulkSchema = z.object({
  ids: z
    .array(z.string().refine((id) => isGraveId(id), "묘비 id 형식이 올바르지 않아요."))
    .min(1, "묘비를 하나 이상 골라 주세요.")
    .max(100, "한 번에 100개까지 처리할 수 있어요.")
    .transform(dedupe),
  action: adminAction,
});

/** 출석 때 입장 화면의 이름·색·몸 모양을 함께 보낸다 (계정에 값이 없을 때만 저장). 11/26 src = 처음 방문 유입 (이번에 계정이 만들어졌을 때만 저장, lib/signupSource) */
export const AttendSchema = z.object({ name: userName.optional(), color: avatarColor.optional(), body: avatarBody.optional(), src: SrcInputSchema.catch(undefined) });

/** 클라이언트 오류 보고. 너무 긴 값은 자른다 (거절하지 않는다) */
const clip = (max: number) => z.string().transform((s) => s.slice(0, max));
export const ErrorReportSchema = z.object({
  message: clip(500).refine((s) => s.trim().length > 0, "메시지가 비었어요."),
  stack: clip(4000).optional(),
  url: clip(500),
  kind: z.enum(["error", "unhandledrejection", "react", "api"], "알 수 없는 오류 종류예요."),
  ua: clip(300).optional(),
});

/** 11/26 오류 여러 개를 한 번에 (lib/hooks/errorReporting ERROR_BATCH_MAX). 옛 화면은 하나만 보낸다 */
export const ErrorBatchSchema = z.union([z.object({ reports: z.array(ErrorReportSchema).min(1).max(5) }), ErrorReportSchema.transform((r) => ({ reports: [r] }))]);

export const RoomJoinSchema = z.object({ room: z.string().max(60).regex(ROOM_ID_RE, "들어갈 수 없는 방이에요.") });

export const ActivitySeenSchema = z.object({ at: z.number().int().min(0) });
export const NameChangeSchema = z.object({ name: userName });

/** POST /api/session — fresh면 기존 쿠키를 버리고 새 계정으로 시작 */
/** 11/26 src는 옛 화면이 보내던 값 (받기만 하고 쓰지 않는다 — 가입 유입은 첫 입장 기록 /api/me/attend에서 저장) */
export const SessionSchema = z.object({ fresh: z.boolean().optional(), src: SrcInputSchema.catch(undefined) });

export const CodeLoginSchema = z.object({
  code: z
    .string()
    .max(40)
    .transform(normalizeCode)
    .refine((c) => CODE_RE.test(c), "코드는 XXXX-XXXX-XXXX 모양이에요."),
});

const shopItem = z.string().refine((id) => !!itemById(id), "없는 아이템이에요.");
/** 상점에서 사기: 펫은 팔지 않는다 (동물원 사육사에게서 영구로만 — /api/zoo/buy). 이미 가진 펫 이용권은 그대로 쓸 수 있다 (ShopUseSchema) */
/** 12/10 상점 가방 확장 사기 (화면이 본 지금 단계 — lib/forage/bagShop) */
export const BagExpandSchema = z.object({ level: z.number().int().min(0).max(9) });

export const ShopBuySchema = z.object({
  itemId: shopItem
    .refine((id) => itemById(id)?.slot !== "pet", "펫은 동물원 사육사에게서만 데려올 수 있어요.")
    .refine((id) => !itemById(id)?.staff, "운영자 전용 꾸미기는 살 수 없어요.")
    .refine((id) => !itemById(id)?.champ, "주간 1위 전용 꾸미기는 살 수 없어요.")
    .refine((id) => !itemById(id)?.chair, "회장님 독대 1위 전용 꾸미기는 살 수 없어요.")
    .refine((id) => !itemById(id)?.deepRace, "심해 레이스 1위 전용 꾸미기는 살 수 없어요.")
    .refine((id) => !itemById(id)?.quest, "수집 의뢰 보상은 도장 교환소에서만 받을 수 있어요.")
    .refine((id) => !itemById(id)?.urgent, "긴급 의뢰 보상은 살 수 없어요.")
    .refine((id) => !itemById(id)?.ghost, "유령선 한정은 토요일 밤 유령선 장터에서만 팔아요.")
    .refine((id) => !itemById(id)?.event, "크리스마스 한정은 선물상자에서만 나와요.")
    .refine((id) => !itemById(id)?.invite, "친구 초대 한정은 친구를 데려오면 받아요.")
    .refine((id) => !itemById(id)?.stargaze, "유성우 오라는 망원경에서만 나와요.")
    .refine((id) => !itemById(id)?.story, "이야기 보상은 그 장을 끝내면 받아요.")
    .refine((id) => !itemById(id)?.raft, "좌대 전용 코디는 좌대 자동 낚시에서만 나와요.")
    .refine((id) => !itemById(id)?.farm, "양식장 전용 코디는 양식장 자동 낚시에서만 나와요.")
    .refine((id) => !itemById(id)?.seasonSet, "계절 한정은 계절 보따리상에서만 팔아요.")
    // 11/28 골목 수레 한정은 상점으로 살 수 없다 (영구 구매는 permanentPrice가 이미 막지만 하루짜리 사기가 열려 있었다)
    .refine((id) => !itemById(id)?.alley, "수레에서만 살 수 있어요.")
    // 11/28 비밀 수레 「밤의 셀렉트숍」 한정도 상점으로는 못 산다
    .refine((id) => !itemById(id)?.select, "수레에서만 살 수 있어요.")
    // 12/12 하이엔드 코디는 그 맵 부티크(마리나·트레일)에서 영구로만 판다 (lib/boutique)
    .refine((id) => !itemById(id)?.boutique, "바닷가·캠핑장 상인에게서만 살 수 있어요.")
    // 12/17 말풍선 테마는 마을 반짝 공방에서 영구로만 판다 (lib/sparkShop)
    .refine((id) => !itemById(id)?.spark, "반짝 공방에서만 살 수 있어요.")
    // 11/28 폭죽은 상점에서 내렸다 (가진 것은 그대로 쏜다 — SHOP_KINDS)
    .refine((id) => itemById(id)?.kind !== "firework", "폭죽은 이제 팔지 않아요.")
    // 11/21 확성기는 「마을 소식」으로 바뀌어 더 팔지 않는다 (상점 목록에서도 빠짐)
    .refine((id) => itemById(id)?.kind !== "megaphone", "확성기는 이제 팔지 않아요.")
    // 11/29 마지막 그물: 위 줄들은 막는 목록이라 새 한정 표시를 빠뜨리면 하루짜리로 샀다 (붕어빵 수레 사건).
    //  상점 목록에 나오는 것(isShopListed)과 묘비 꾸미기(F8 — 목록에서만 숨김, 사기는 그대로)만 판다
    .refine((id) => {
      const it = itemById(id);
      return !!it && (isShopListed(it) || it.kind === "decor");
    }, "상점에서 파는 물건이 아니에요."),
});
export const ShopUseSchema = z.object({
  itemId: shopItem,
  graveId: z.string().refine((id) => isGraveId(id), "묘비 id 형식이 올바르지 않아요.").optional(),
});

/** 캐릭터 꾸미기 부위 (빠진 부위가 있으면 타입 오류가 난다) */
const COSMETIC_SLOTS: Record<CosmeticSlot, true> = { head: true, hand: true, aura: true, raceAura: true, neck: true, back: true, pack: true, pet: true, feet: true, nameColor: true, namePlate: true, mate: true, bubble: true };
const cosmeticItem = z.string().refine((id) => itemById(id)?.kind === "cosmetic", "캐릭터 꾸미기 아이템이 아니에요.");
/** POST /api/me/wear: 벗어 둔 꾸미기 다시 입기 */
export const WearSchema = z.object({ itemId: cosmeticItem });
/** POST /api/me/unequip: 그 부위 벗기 */
export const UnequipSchema = z.object({
  slot: z.string().refine((s): s is CosmeticSlot => Object.hasOwn(COSMETIC_SLOTS, s), "알 수 없는 부위예요."),
});

/** 관리자 포인트 조정: 개인 코드 또는 계정 id 중 하나 + 정수 증감 */
/** 관리자: 닉네임 색인 일괄 채우기 (cursor = 이전 응답의 next, 처음은 "0") */
export const AdminNameReindexSchema = z.object({
  cursor: z.string().max(40).regex(/^\d+$/, "cursor가 올바르지 않아요.").default("0"),
  count: z.number().int().min(1).max(500).default(200),
});
/** 관리자: 총 접속 시간 채우기 (닉네임 색인 채우기와 같은 커서·개수) */
export const AdminStayFillSchema = AdminNameReindexSchema;

/** 관리자: 랭킹 기존 기록 다시 채우기 (board = 사냥 레벨·꾸미기, cursor = 이전 응답의 next, 처음은 "0") */
export const AdminRankFillSchema = z.object({
  board: z.enum(["huntLevel", "look"]),
  cursor: z.string().max(40).regex(/^\d+$/, "cursor가 올바르지 않아요.").default("0"),
  count: z.number().int().min(1).max(500).default(200),
});

export const AdminPointsSchema = z
  .object({
    code: z.string().max(40).transform(normalizeCode).optional(),
    accountId: z.string().regex(/^[A-Za-z0-9_-]{21}$/, "계정 id 형식이 올바르지 않아요.").optional(),
    delta: z.number().int("정수로 적어 주세요.").min(-BALANCE_CAP).max(BALANCE_CAP).refine((d) => d !== 0, "0이 아닌 값을 적어 주세요."),
    /** 11/16 요청 번호 (같은 번호는 한 번만 지급한다) */
    requestId: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/).optional(),
  })
  .refine((v) => !!v.code !== !!v.accountId, "개인 코드와 계정 id 중 하나만 적어 주세요.")
  .refine((v) => !v.code || CODE_RE.test(v.code), "코드는 XXXX-XXXX-XXXX 모양이에요.");

// ── 공지사항 (관리자) ──
const noticeTitle = z.string().trim().overwrite(oneLine).min(1, "제목을 적어 주세요.").refine(within(60), "제목은 60자까지 적을 수 있어요.");
const noticeBody = z.string().trim().min(1, "본문을 적어 주세요.").refine(within(10000), "본문은 10000자까지 적을 수 있어요.");
export const NoticeInputSchema = z.object({ title: noticeTitle, body: noticeBody, pinned: z.boolean().optional() });
/** 수정: 바꿀 것만 (고정 토글만 보내도 된다) */
export const NoticePatchSchema = z
  .object({ title: noticeTitle.optional(), body: noticeBody.optional(), pinned: z.boolean().optional() })
  .refine((v) => v.title !== undefined || v.body !== undefined || v.pinned !== undefined, "바꿀 내용을 보내 주세요.");

// ── 문의 ──
const INQUIRY_IDS = INQUIRY_CATEGORIES.map((c) => c.id) as [InquiryCategory, ...InquiryCategory[]];
export const InquirySchema = z.object({
  category: z.enum(INQUIRY_IDS, "문의 종류를 골라 주세요."),
  message: z
    .string()
    .trim()
    .refine((s) => [...s].length >= 10, "문의 내용을 10자 이상 적어 주세요.")
    .refine(within(1000), "문의 내용은 1000자까지 적을 수 있어요."),
  contact: optional(z.string().trim().overwrite(oneLine).refine(within(100), "연락처는 100자까지 적을 수 있어요.")),
  /** 문의를 보낸 채널 (계약에는 없지만 UI가 보내면 운영자가 상황을 보기 쉽다) */
  channel: graveChannel.optional(),
  /** 11/20 보낸 곳 (개발자 노트·게임) */
  source: z.enum(INQUIRY_SOURCES).optional(),
  /** 11/20 봇 거르기 숨은 칸 (채워 오면 라우트가 저장하지 않는다) */
  homepage: z.string().max(500).optional(),
});

/** 12/15 브라우저 패스키 응답(@simplewebauthn/browser가 만든 JSON). 모양만 거르고 내용은 lib/adminPasskey가 확인한다 */
const b64url = z.string().min(1).max(4096).regex(/^[A-Za-z0-9_-]+$/);
const passkeyResponseBase = {
  id: b64url.max(1024),
  rawId: b64url.max(1024),
  type: z.literal("public-key"),
  authenticatorAttachment: z.enum(["platform", "cross-platform"]).optional(),
  clientExtensionResults: z.looseObject({}),
};
export const PasskeyAuthResponseSchema = z.object({
  ...passkeyResponseBase,
  response: z.looseObject({
    clientDataJSON: b64url,
    authenticatorData: b64url,
    signature: b64url,
    userHandle: b64url.max(512).optional(),
  }),
});
export const PasskeyRegResponseSchema = z.object({
  ...passkeyResponseBase,
  response: z.looseObject({
    clientDataJSON: b64url,
    attestationObject: b64url.max(16_384),
    transports: z.array(z.string().max(32)).max(10).optional(),
  }),
});

export const AdminLoginSchema = z.object({
  key: z.string().min(1, "관리자 키를 입력해 주세요.").max(500),
  /** 12/15 패스키가 필요할 때 두 번째 요청에 같이 보낸다 */
  passkey: PasskeyAuthResponseSchema.optional(),
});

/** 12/15 패스키 등록: response가 없으면 등록 옵션(챌린지)을 받고, 있으면 확인해 저장한다 */
export const PasskeyRegisterSchema = z.object({
  name: z.string().trim().max(30, "이름은 30자까지예요.").optional(),
  response: PasskeyRegResponseSchema.optional(),
});

/** @vercel/blob/client uploadPresigned()가 보내는 presigned URL 요청. 업로드 완료 콜백은 쓰지 않으므로 그 이벤트는 받지 않는다 */
export const BlobUploadRequestSchema = z.object({
  type: z.literal("blob.generate-presigned-url", "업로드 요청 형식이 올바르지 않아요."),
  payload: z.looseObject({ pathname: z.string().min(1).max(200) }),
});

const GRAVE_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
export const isGraveId = (id: string) => GRAVE_ID_RE.test(id);

/** JSON 본문. 빈 본문은 `{}`로 본다. 형식이 깨졌으면 400 INVALID_INPUT */
export async function readJson(req: NextRequest): Promise<unknown> {
  try {
    const text = await req.text();
    return text.trim() ? JSON.parse(text) : {};
  } catch {
    throw new HttpError(400, "INVALID_INPUT", "요청 형식이 올바르지 않아요.");
  }
}

/** 검증 실패면 400 INVALID_INPUT (첫 번째 문제의 메시지) */
export function parseWith<S extends z.ZodType>(schema: S, raw: unknown): z.output<S> {
  const r = schema.safeParse(raw);
  if (!r.success) throw new HttpError(400, "INVALID_INPUT", r.error.issues[0]?.message ?? "입력값을 확인해 주세요.");
  return r.data;
}

export async function readBody<S extends z.ZodType>(req: NextRequest, schema: S): Promise<z.output<S>> {
  return parseWith(schema, await readJson(req));
}
