// 12/3 이야기 2·3·4장 (1장은 lib/story1). 대본 ~/Desktop/목요일작업/이야기/2장.md·3장.md·4장.md
//  - 2장 「물때를 기다리는 법」 (조개 할매, 달물결 포구): 할매에게 말 걸기 → 바닷가 낚시 1마리 (낚는 순간 끝) → 꾸미기 「조개껍데기 목걸이」 (선물함, 영구)
//  - 3장 「언젠가는 오늘」 (언젠가 캠핑장): 모닥불 요리 · 바베큐 · 별자리 1개 (순서 상관없음) → 순이 할머니 도시락 → 칭호 「연차 소진 완료」
//  - 4장 「회장님의 퇴근」 (야근 빌딩): 야근 빌딩 판에서 퇴근 도장 5개 (4장 중에만 서버가 굴림) → 회장님 독대 한 판 (승패 무관) → 칭호 「사직서 수리 완료」
// 12/3 운영자 확정:
//  - 새 계정(프롤로그를 본 계정 — 계정 해시 prologueSeen)만 장을 직접 한다. 2장 = 달물결 포구에 처음 들어올 때 · 3장 = 언젠가 캠핑장에 처음 들어올 때 ·
//    4장 = 사냥터 Lv.50 (다음 사냥터 입장 GET /api/rpg). 캠핑장은 2장을 끝내야 열린다 (입장 토큰 camp — app/api/join, storyCampLocked)
//  - 12/9 운영자: 2장 바지락 단계(「한 시간 뒤…」)를 없앴다. 바닷가 낚시 1마리(op fish)가 곧 2장 끝 — 고기 장면에서 끝 장면(목걸이)으로 바로 이어진다.
//    옛 진행(s2f=1인데 s2d 없음 — 바지락 대기 중이던 계정)은 화면이 op clams를 한 번 보내 끝낸다 (clams = 옛 진행 마무리)
//  - 옛 계정(prologueSeen 없음)은 장면·잠금이 하나도 없다. 도감 [이야기]에서 1~4장을 읽고 끝까지 넘기면 그 장 보상을 한 번 받는다
//    (read = 읽기 시작 시각 srt<장>, claim = 끝까지 읽음 → sr<장>="1" — 읽기 시작 뒤 STORY_READ_MIN_MS가 지나야, 계정마다 한 번)
// 진행은 계정 해시 칸 (STORY_FIELDS — redis·memory 같은 규칙 applyStory, redis는 STORY_LUA), 본 장면은 st<장>_<장면>="1".
// 화면은 components/overlay/StoryTalk (대화 창) · RetainHud 오늘 미션 창 맨 위 카드 · 도감 [이야기].

import type { StoryPage } from "./story1";

export type StoryCh = 2 | 3 | 4;
export const STORY_CHS: readonly StoryCh[] = [2, 3, 4];

/** 계정 해시 진행 칸 (모두 숫자, 없으면 0) */
/** s<장>o = 그 장 시작함 · s<장>d = 그 장 끝 */
export type StoryRec = { s2o: number; s2f: number; s2c: number; s2d: number; s3o: number; s3c: number; s3b: number; s3s: number; s3d: number; s4o: number; s4n: number; s4d: number };
export const STORY_FIELDS = ["s2o", "s2f", "s2c", "s2d", "s3o", "s3c", "s3b", "s3s", "s3d", "s4o", "s4n", "s4d"] as const satisfies readonly (keyof StoryRec)[];
export const EMPTY_STORY: StoryRec = { s2o: 0, s2f: 0, s2c: 0, s2d: 0, s3o: 0, s3c: 0, s3b: 0, s3s: 0, s3d: 0, s4o: 0, s4n: 0, s4d: 0 };

export const STORY_CLAMS = 3;
export const STORY_DOCS = 5;
/** 4장 퇴근 도장: 야근 빌딩 판 하나(1층 이상 깬 판)에서 한 개 나올 확률, 5층 이상 깼으면 한 개 더 나올 확률 (판당 0~2개 — 평균 8~10판) */
export const STORY_DOC_P1 = 0.4;
export const STORY_DOC_P2 = 0.15;
/** 야근 빌딩 입장 레벨 · 회장님 독대 입장 층 (lib/rpg/tower TOWER_MIN_LEVEL · lib/chairman/rules CHAIR_MIN_FLOOR — 화면 번들을 가볍게 두려고 숫자로, story.test가 같은지 본다) */
export const STORY_TOWER_LV = 50;
export const STORY_CHAIR_FLOOR = 100;
/**
 * 12/9 조개 할매 이야기 자리 (2장 동안 늘 여기 선다 — game/sea/seaLifeData · 작은 지도 「!」). 운영자: 자동 채집 자리·팻말·발굴 현장 어느 것과도 안 겹치는 빈 마른 모래.
 * 발굴 현장(1090~1302 · 484~541) 왼쪽, 아래 선베드 두 줄 사이 길 — 팻말(1072,508) 위·바위(1003~1040 · 508~535) 오른쪽 위, 선베드와 안 겹친다
 */
export const STORY_GRAN_SPOT = { x: 1048, y: 476 } as const;
/** 할매 자리 안내 (할 일 칸 · 시작 대사 한 줄) */
export const STORY_GRAN_WHERE = "발굴 현장 왼쪽 백사장";
const STORY_GRAN_WHERE_LINE = "발굴 현장 왼쪽 백사장,";

/** open = 장 시작 (n = 장 번호) */
export type StoryOp = "open" | "fish" | "clams" | "cook" | "bbq" | "star" | "lunch" | "docs" | "boss";
export const STORY_OPS: readonly StoryOp[] = ["open", "fish", "clams", "cook", "bbq", "star", "lunch", "docs", "boss"];
/** 옛 계정 읽고 받기: 읽기 시작 뒤 이만큼은 지나야 「끝까지 읽음」으로 친다 */
export const STORY_READ_MIN_MS = 4_000;
export type StoryReadCh = 1 | StoryCh;

/** 그 장을 시작했고 아직 안 끝냈는지 */
export function storyActive(r: StoryRec, ch: StoryCh): boolean {
  return ch === 2 ? !!r.s2o && !r.s2d : ch === 3 ? !!r.s3o && !r.s3d : !!r.s4o && !r.s4d;
}
export const storyOpened = (r: StoryRec, ch: StoryCh): boolean => !!(ch === 2 ? r.s2o : ch === 3 ? r.s3o : r.s4o);
export const storyDone = (r: StoryRec, ch: StoryCh): boolean => !!(ch === 2 ? r.s2d : ch === 3 ? r.s3d : r.s4d);
/** 지금 하는 장들 (시작했고 안 끝낸 것) */
export const activeChapters = (r: StoryRec): StoryCh[] => STORY_CHS.filter((ch) => storyActive(r, ch));

/**
 * 진행 한 번 (순수 — 메모리 저장소가 그대로 쓰고, redis STORY_LUA가 같은 규칙). 그 장을 시작했고 아직 안 끝냈을 때만 센다.
 * fresh = 새 계정(prologueSeen) — 장 시작은 새 계정만
 * done = 이번에 끝낸 장 (한 번만 — 보상은 이 값으로 준다)
 */
export function applyStory(fresh: boolean, r: StoryRec, op: StoryOp, n = 1): { rec: StoryRec; changed: boolean; done: 0 | StoryCh } {
  const x = { ...r };
  let done: 0 | StoryCh = 0;
  if (op === "open") {
    if (!fresh) return { rec: x, changed: false, done };
    if (n === 2) x.s2o = 1;
    if (n === 3) x.s3o = 1;
    if (n === 4) x.s4o = 1;
  } else if (op === "fish" || op === "clams") {
    if (storyActive(r, 2)) {
      // 12/9 낚시 1마리 = 2장 끝 · clams = 옛 진행(낚시는 했는데 바지락 대기 중) 마무리
      if (op === "fish" || x.s2f) {
        x.s2f = 1;
        x.s2d = 1;
        done = 2;
      }
    }
  } else if (op === "docs" || op === "boss") {
    if (storyActive(r, 4)) {
      if (op === "docs" && n > 0) x.s4n = Math.min(STORY_DOCS, x.s4n + Math.floor(n));
      if (op === "boss" && x.s4n >= STORY_DOCS) {
        x.s4d = 1;
        done = 4;
      }
    }
  } else if (storyActive(r, 3)) {
    if (op === "cook") x.s3c = 1;
    if (op === "bbq") x.s3b = 1;
    if (op === "star") x.s3s = 1;
    if (op === "lunch" && x.s3c && x.s3b && x.s3s) {
      x.s3d = 1;
      done = 3;
    }
  }
  const changed = STORY_FIELDS.some((k) => x[k] !== r[k]);
  return { rec: x, changed, done };
}

/** redis: 계정 해시에서 같은 규칙 (KEYS[1] = 계정 해시, ARGV = op, n). 돌려줌 {바뀜 0/1, 끝낸 장 0/2/3/4} */
export const STORY_LUA = `
local k = KEYS[1]
local op = ARGV[1]
local n = math.floor(tonumber(ARGV[2]) or 0)
local v = redis.call('HMGET', k, 's2o', 's2f', 's2c', 's2d', 's3o', 's3c', 's3b', 's3s', 's3d', 's4o', 's4n', 's4d', 'prologueSeen')
local function num(x) return tonumber(x) or 0 end
local s2o, s2f, s2c, s2d = num(v[1]), num(v[2]), num(v[3]), num(v[4])
local s3o, s3c, s3b, s3s, s3d = num(v[5]), num(v[6]), num(v[7]), num(v[8]), num(v[9])
local s4o, s4n, s4d = num(v[10]), num(v[11]), num(v[12])
local changed, done = 0, 0
local function set1(f) redis.call('HSET', k, f, '1'); changed = 1 end
if op == 'open' then
  if v[13] ~= '1' then return {0, 0} end
  if n == 2 and s2o == 0 then set1('s2o') end
  if n == 3 and s3o == 0 then set1('s3o') end
  if n == 4 and s4o == 0 then set1('s4o') end
elseif op == 'fish' or op == 'clams' then
  if s2o == 1 and s2d == 0 then
    if op == 'fish' or s2f == 1 then
      if s2f == 0 then set1('s2f') end
      set1('s2d'); done = 2
    end
  end
elseif op == 'docs' or op == 'boss' then
  if s4o == 1 and s4d == 0 then
    if op == 'docs' and s4n < ${STORY_DOCS} and n > 0 then s4n = math.min(${STORY_DOCS}, s4n + n); redis.call('HSET', k, 's4n', tostring(s4n)); changed = 1 end
    if op == 'boss' and s4n >= ${STORY_DOCS} then set1('s4d'); done = 4 end
  end
elseif s3o == 1 and s3d == 0 then
  if op == 'cook' and s3c == 0 then s3c = 1; set1('s3c') end
  if op == 'bbq' and s3b == 0 then s3b = 1; set1('s3b') end
  if op == 'star' and s3s == 0 then s3s = 1; set1('s3s') end
  if op == 'lunch' and s3c == 1 and s3b == 1 and s3s == 1 then set1('s3d'); done = 3 end
end
return {changed, done}
`;

/** redis 옛 계정 읽고 받기 (KEYS[1] = 계정 해시, ARGV = 장, 지금 ms). 새 계정·읽기 시작 없음·너무 빠름·이미 받음이면 0, 받으면 1 */
export const STORY_CLAIM_LUA = `
local k = KEYS[1]
local ch = ARGV[1]
local now = tonumber(ARGV[2]) or 0
local v = redis.call('HMGET', k, 'prologueSeen', 'srt' .. ch, 'sr' .. ch)
if v[1] == '1' or v[3] == '1' then return 0 end
local at = tonumber(v[2])
if not at or now - at < ${STORY_READ_MIN_MS} then return 0 end
redis.call('HSET', k, 'sr' .. ch, '1')
return 1
`;

/** 순수: 옛 계정 읽고 받기 (메모리 저장소) */
export function canClaimStory(fresh: boolean, readAt: number | undefined, claimed: boolean, now: number): boolean {
  return !fresh && !claimed && readAt !== undefined && now - readAt >= STORY_READ_MIN_MS;
}

// ── 장면 ──

export type StoryBeat2 = "start" | "meet" | "fish" | "dig" | "end";
export type StoryBeat3 = "start" | "cook" | "bbq" | "star" | "lunch";
export type StoryBeat4 = "start" | "doc" | "done" | "ready";
export const STORY_BEATS = {
  2: ["start", "meet", "fish", "dig", "end"] as const,
  3: ["start", "cook", "bbq", "star", "lunch"] as const,
  // 12/3 ready(도장 다 모음)는 나중에 붙여서 비트는 맨 끝 — 저장된 비트(메모리 저장소·이 기기 기록)가 밀리지 않게. 읽는 순서는 STORY_ORDER
  4: ["start", "doc", "done", "ready"] as const,
} satisfies Record<StoryCh, readonly string[]>;
export type StoryBeat = (typeof STORY_BEATS)[StoryCh][number];
export const isStoryBeat = (ch: StoryCh, b: unknown): b is StoryBeat => typeof b === "string" && (STORY_BEATS[ch] as readonly string[]).includes(b);
/** 이야기 순서 (장면이 뜨는 순서 · 도감 다시 읽기 · 읽은 장면 목록) — 비트 순서(STORY_BEATS)와 다를 수 있다 */
export const STORY_ORDER: { readonly [C in StoryCh]: readonly (typeof STORY_BEATS)[C][number][] } = {
  // 12/9 dig(바지락)는 비트만 남기고 순서에서 뺐다
  2: ["start", "meet", "fish", "end"],
  3: STORY_BEATS[3],
  4: ["start", "doc", "ready", "done"],
};
export const storyOrder = (ch: StoryCh): readonly StoryBeat[] => STORY_ORDER[ch];
/** 장면 비트 (STORY_BEATS 안에서 순서대로 1, 2, 4, …) */
export const storyBit = (ch: StoryCh, b: StoryBeat): number => 1 << (STORY_BEATS[ch] as readonly string[]).indexOf(b);

export const STORY_TITLE: Readonly<Record<StoryCh, string>> = { 2: "2장 물때를 기다리는 법", 3: "3장 언젠가는 오늘", 4: "4장 회장님의 퇴근" };
export const STORY_PLACE: Readonly<Record<StoryCh, string>> = { 2: "달물결 포구", 3: "언젠가 캠핑장", 4: "야근 빌딩" };
export const STORY2_REWARD_ID = "neck_seashell";
export const STORY2_REWARD_NAME = "조개껍데기 목걸이";
export const STORY3_TITLE_ID = "t_story3";
export const STORY3_TITLE_NAME = "연차 소진 완료";
export const STORY4_TITLE_ID = "t_story4";
export const STORY4_TITLE_NAME = "사직서 수리 완료";
export const STORY_DOC_NAME = "퇴근 도장"; // 12/3 「퇴근 결재서」→「퇴근 도장」 (일일 미션 보상 「결재 서류」와 헷갈려서 — id·저장 키는 그대로 docs·s4n)

/** 화면이 장면을 고를 때 물때 쪽 (2장 할매 대사: 물 찼을 때·빠졌을 때 다른 쪽) */
export type StoryTidePage = StoryPage & {
  /** 다음 장 예고 쪽: 그 장을 아직 시작 안 했을 때만 (다시 읽기는 늘) */
  teaser?: StoryCh;
  /** 12/4 장면(영상)에서는 대화 창 대신 끝 카드 아래 한마디로 (lib/storyCine) */
  outro?: true;
};

export const STORY_PAGES: { readonly [C in StoryCh]: Readonly<Record<(typeof STORY_BEATS)[C][number], readonly StoryTidePage[]>> } = {
  2: {
    start: [
      { who: "manager", lines: ["이번 일은 바닷가 출장…", "아니, 나들이예요."] },
      { who: "manager", lines: ["포구 조개 할매가", "일손을 찾는대요."] },
      { who: "manager", lines: [STORY_GRAN_WHERE_LINE, "조개 할매에게 말 걸어 봐요."] },
    ],
    meet: [
      { who: "clamgran", lines: ["왔어? 호미 들고 바로", "뛰어들면 안 돼."] },
      { who: "clamgran", lines: ["바다는 결재가 아니라", "물때로 돌아가."] },
      { who: "clamgran", lines: ["급할 거 없어.", "가만 앉아서 낚시나 혀."] },
      { who: "clamgran", lines: ["선착장이든 방파제든", "고기 한 마리 낚아 와."] },
    ],
    fish: [{ who: "clamgran", lines: ["봐, 가만있으니까 고기가 오잖여.", "회사에선 가만있으면 일만 왔지?"] }],
    // 12/9 바지락 단계(「한 시간 뒤…」)는 없앴다 — 비트 자리(STORY_BEATS)만 남는다 (저장된 비트가 밀리지 않게). 이야기 순서(STORY_ORDER)에는 없다
    dig: [],
    end: [
      { who: "clamgran", lines: ["이거, 손주 졸업식 날", "걸어 주려고 꿴 거여."] },
      { who: "clamgran", lines: ["근데 그날도 물때", "맞춘다고 못 갔어."] },
      { who: "clamgran", lines: ["물때는 기다리면서,", "갈 때는 몰랐네."] },
      { who: "clamgran", lines: ["너는 갈 데 있으면 그냥 가.", "알았지?"] },
      { who: "clamgran", lines: ["이건 너 해. 목에 걸고 다니면", "바닷바람이 좀 덜 차."], reward: `「${STORY2_REWARD_NAME}」 획득 (선물함)` },
      { who: "manager", lines: ["다음은 캠핑장이에요. 언젠가 씨가", "'언젠가' 말고 '오늘' 하재요."], teaser: 3 },
    ],
  },
  3: {
    start: [
      { who: "keeper", lines: ["캠핑은 언젠가 제대로", "해 보려고 했는데요."] },
      { who: "keeper", lines: ["그 언젠가가", "벌써 백 년째예요."] },
      { who: "keeper", lines: ["그래서 오늘 해 보려고요. 오늘!", "…근데 오늘은 뭐부터 하는 거예요?"] },
      { who: "keeper", lines: ["모닥불 요리, 바베큐, 별자리 하나.", "다 하면 순이 할머니한테 가 봐요."] },
    ],
    cook: [
      { who: "firewood", lines: ["불은 큰 나무보다", "잔가지로 살려."] },
      { who: "firewood", lines: ["회의도 그래. 큰 사람 말고", "막내가 살려."] },
      { who: "firewood", lines: ["라면은 불멍 하면서", "먹어야 제맛이야."] },
      { who: "firewood", lines: ["업무 메일 보면서 먹으면", "그건 사료고."] },
    ],
    bbq: [
      { who: "keeper", lines: ["바베큐는 꼭 해 봐야 한대요.", "오늘!"] },
      { who: "keeper", lines: ["제 몫까지 두 번 구워 주시면", "더 좋고요."] },
    ],
    star: [{ who: "keeper", lines: ["별자리는요, 점 몇 개 이어 놓고", "국자라고 우기는 거래요. 좋죠?"] }],
    lunch: [
      { who: "suni", lines: ["배고프지? 이거 먹어.", "내가 싼 거여."] },
      { who: "suni", lines: ["애들 소풍 때 싸 주려던", "도시락이여."] },
      { who: "suni", lines: ["일 나가느라", "한 번도 같이 못 갔지."] },
      { who: "suni", lines: ["그래서 오늘은", "너랑 먹을라고."] },
      { who: "keeper", lines: ["와, 저 오늘 진짜 다 했어요. 오늘!", "내일은… 아니에요."] },
      { who: "keeper", lines: ["내일 걱정은 내일."], reward: `칭호 「${STORY3_TITLE_NAME}」 획득` },
      { who: "manager", lines: ["야근 빌딩에 퇴근 못 한 넋들이", "있대요. 이번엔 회장님이에요."], teaser: 4 },
    ],
  },
  4: {
    start: [
      { who: "manager", lines: ["야근 빌딩 넋들이 퇴근 결재를", "못 받았대요."] },
      { who: "manager", lines: ["결재란에 도장 찍을 분이…", "한 분뿐이라서요."] },
      { who: "manager", lines: [`야근 빌딩에서 ${STORY_DOC_NAME} ${STORY_DOCS}개,`, "그다음 회장님 독대 한 판이에요."] },
      { who: "manager", lines: ["독대는 「판교의 등대」에서 해요.", `야근 빌딩 ${STORY_CHAIR_FLOOR}층을 넘으면 열려요.`] },
    ],
    doc: [
      { who: "soul", lines: ["퇴근… 결재… 올렸는데…", "반려… 사유: 분위기…"] },
      { who: "soul", lines: ["이거 주시면", "저희 대신 올려 주세요."] },
      { who: "soul", lines: ["참고로 회장님은 결재 대신", "텀블러를 던져요."] },
    ],
    // 12/3 퇴근 도장을 다 모은 판 바로 뒤 (사냥 결과에서 돌아오면) — 다음에 할 일을 알려 준다
    ready: [
      { who: "manager", lines: [`${STORY_DOC_NAME} 다섯 개, 다 모으셨네요.`, "이제 회장님 독대 한 판이면 돼요."] },
      { who: "manager", lines: ["「판교의 등대」로 가세요.", `${STORY_CHAIR_FLOOR}층을 넘으면 독대가 열려요.`] },
      { who: "manager", lines: ["이기든 지든", "끝까지만 가 보세요."] },
    ],
    done: [
      { who: "chairman", lines: ["퇴근? 퇴근이라는 단어는", "우리 회사에 없어."] },
      { who: "chairman", lines: ["사전에서도 내가 뺐어."] },
      { who: "chairman", lines: ["헉… 헉… 자네, 그 도장 뭐야.", "퇴근 도장? 5개나?"] },
      { who: "chairman", lines: ["감히 묶음으로?"] },
      { who: "chairman", lines: ["…나도 퇴근을 안 해 봐서 몰라.", "집에 가면 뭘 하는 건지."] },
      { who: "chairman", lines: ["회장실 불 끄는 법도 몰라서", "삼십 년을 켜 놨지 뭔가."] },
      { who: "chairman", lines: ["흠흠. 다들 내일은 일찍…", "아니, 모레."] },
      { who: "chairman", lines: ["그럼… 나도 오늘은", "일찍 갈까."] },
      { who: "manager", lines: ["결재 완료. 오늘 빌딩 불,", "처음 꺼졌어요."] },
      { who: "manager", lines: ["…회장님 텀블러는", "두고 갔네요. 일부러."], reward: `칭호 「${STORY4_TITLE_NAME}」 획득` },
      { who: "manager", lines: ["진짜 퇴근이 뭔지,", "이제 조금 알 것 같죠?"], outro: true },
      { who: "manager", lines: ["다음 이야기는", "조금 천천히 올게요."], outro: true },
    ],
  },
};

export const STORY_BEAT_LABEL: { readonly [C in StoryCh]: Readonly<Record<(typeof STORY_BEATS)[C][number], string>> } = {
  2: { start: "바닷가 나들이", meet: "조개 할매", fish: "첫 고기", dig: "(없앰)", end: "조개껍데기 목걸이" },
  3: { start: "언젠가 씨", cook: "모닥불", bbq: "바베큐", star: "별자리", lunch: "도시락" },
  4: { start: "퇴근 결재", doc: "넋", ready: "도장 다섯 개", done: "회장님의 퇴근" },
};

/** 장면 쪽 고르기: 다시 읽기(live 없음)는 전부, 지금 보는 것은 아직 시작 안 한 장의 예고만 */
export function storyPages(ch: StoryCh, beat: StoryBeat, live: { rec: StoryRec } | null): StoryPage[] {
  const all = (STORY_PAGES[ch] as Record<string, readonly StoryTidePage[]>)[beat] ?? [];
  return all.filter((p) => !live || !p.teaser || !storyOpened(live.rec, p.teaser));
}

/**
 * 12/4 도감 [이야기] 다시 읽기도 처음 볼 때와 같은 연출로: 「한 시간 뒤…」 물 빠짐(fx lowTide)·호미질(tap)을 그대로 한다.
 * 물 빠짐을 쓰는 쪽이 있으면 창을 닫을 때 화면 물때를 되돌린다 (tideBack — 처음 볼 때는 끝 장면이 되돌린다)
 */
export function replayFx(pages: readonly StoryPage[]): { tideBack?: true } {
  return pages.some((p) => p.fx === "lowTide") ? { tideBack: true } : {};
}
/** 그 쪽에서 눌러야 하는 횟수 (처음·다시 읽기 같다 — 12/9 지금은 쓰는 쪽이 없다) */
export const pageTaps = (p: StoryPage) => p.tap ?? 0;

// ── 화면 상태 ──

/** 내 정보(Me.story)로 오는 것: p = 진행 칸, seen = [2장, 3장, 4장] 본 장면 비트, claimed = 옛 계정 읽고 받은 장 비트 (1장 = 2, 2장 = 4 … — 1 << 장) */
export type StoryView = { p: StoryRec; seen: [number, number, number]; claimed: number };
export const storyClaimed = (v: StoryView, ch: StoryReadCh) => (v.claimed & (1 << ch)) !== 0;
/** 새 계정 캠핑장 잠금 (2장 끝나기 전) — 화면 안내용. 진짜 막기는 입장 토큰 (app/api/join) */
export const storyCampLocked = (fresh: boolean, r: StoryRec) => fresh && !r.s2d;
/** 12/3 이야기가 나온 날 (KST 0시) — 이 전에 만든 계정은 프롤로그를 안 봤으면 늘 옛 계정 (튜토리얼을 안 끝냈어도 캠핑장을 막지 않는다) */
export const STORY_LAUNCH_AT = Date.parse("2026-12-03T00:00:00+09:00");
/** 12/9 캠핑장 잠금 대상 새 계정: 프롤로그를 봤거나, 이야기 뒤에 가입해 아직 프롤로그 전 (옛 계정 = 튜토리얼 안 끝냈어도 아님) */
export const storyFreshAcct = (prologueSeen: boolean, tutorialDone: boolean, createdAt: number) =>
  prologueSeen || (!tutorialDone && createdAt >= STORY_LAUNCH_AT);
export const STORY_CAMP_LOCK_MSG = "캠핑장은 아직이에요. 바닷가 할매 일부터 도와드리고 오세요. 달물결 포구행 버스는 옛 묘역 아래 정류장이에요.";
export const seenOf = (v: StoryView, ch: StoryCh) => v.seen[ch - 2] ?? 0;
export const storySeen = (v: StoryView, ch: StoryCh, b: StoryBeat) => (seenOf(v, ch) & storyBit(ch, b)) !== 0;

/** 대화를 거는 이야기 NPC (맵 장면이 lib/storyHook으로 먼저 물어본다) */
export type StoryNpc = "clamgran" | "keeper" | "suni";

export type StoryEnv = {
  /** 지금 맵 (village·sea·camp …) */
  map: string | null;
  /** 이번 접속에 말 건 이야기 NPC */
  talked: ReadonlySet<StoryNpc>;
};

/** 지금 보여 줄 장면 (조건을 채웠는데 아직 안 본 것, 장·이야기 순서대로). 장을 끝냈으면 그 장 중간 장면은 건너뛴다 */
export function pendingStory(v: StoryView, env: StoryEnv): { ch: StoryCh; beat: StoryBeat }[] {
  const out: { ch: StoryCh; beat: StoryBeat }[] = [];
  const p = v.p;
  const push = (ch: StoryCh, want: Record<string, boolean>, keep: readonly string[]) => {
    if (!storyOpened(p, ch)) return;
    const done = storyDone(p, ch);
    for (const b of storyOrder(ch)) if (want[b] && !storySeen(v, ch, b) && (!done || keep.includes(b))) out.push({ ch, beat: b });
  };
  push(
    2,
    {
      start: true,
      // 12/9 할매에게 말 걸었을 때만 (말 안 걸고 먼저 낚았으면 건너뛴다 — 장을 끝내면 keep에 없어 빠진다)
      meet: env.talked.has("clamgran"),
      fish: !!p.s2f,
      end: !!p.s2d,
    },
    // 12/9 낚는 순간 장이 끝나므로 고기 장면도 남긴다 (고기 → 끝 장면을 한 번에 — StoryTalk storyChain)
    ["start", "fish", "end"],
  );
  push(3, { start: true, cook: !!p.s3c, bbq: !!p.s3b, star: !!p.s3s, lunch: !!p.s3d }, ["start", "lunch"]);
  push(4, { start: true, doc: p.s4n > 0, ready: p.s4n >= STORY_DOCS, done: !!p.s4d }, ["start", "done"]);
  return out;
}

/** 장면을 지금 띄우면 안 되는 때 → 닫힐 때까지 기다린다 (components/overlay/StoryTalk): 다른 창(모달) · 캠핑장 NPC 말 상자 · 눈싸움 경기 중(선수) · 준비 확인 중 */
export function storyMustWait(s: { dialogOpen: boolean; campTalk: boolean; fighter: boolean; arenaCheck: boolean }): boolean {
  return s.dialogOpen || s.campTalk || s.fighter || s.arenaCheck;
}

/** 할 일 칸: 지금 장의 할 것 (done = 했음 · prog = 진행 · where = 어디서 하는지 한 줄). 12/9 운영자: 할 일마다 어디서 하는지까지 */
export type StoryStep = { label: string; done: boolean; prog?: string; where?: string };
export function storySteps(v: StoryView, ch: StoryCh, map: string | null = null): { ch: StoryCh; steps: StoryStep[] } | null {
  if (!storyActive(v.p, ch)) return null;
  const p = v.p;
  if (ch === 2)
    return {
      ch,
      steps: [
        { label: "조개 할매에게 말 걸기", where: `달물결 포구 ${STORY_GRAN_WHERE}`, done: storySeen(v, 2, "meet") || !!p.s2f },
        {
          label: "바닷가에서 물고기 1마리 낚기",
          prog: `${p.s2f ? 1 : 0}/1`,
          where: `${map === "sea" ? "" : "달물결 포구 "}선착장·방파제 어디서든 (낚으면 그 자리에서 이야기가 이어져요)`,
          done: !!p.s2f,
        },
      ],
    };
  if (ch === 3)
    return {
      ch,
      steps: [
        { label: "모닥불에서 요리 1번", where: "캠핑장 캠프파이어 모닥불 (E → 요리하기)", done: !!p.s3c },
        { label: "바베큐 그릴에서 한 접시", where: "캠핑장 바베큐 그릴 (E → 사 먹기·요리하기 둘 다 돼요)", done: !!p.s3b },
        { label: "별자리 하나 잇기", where: "캠핑장 별바라기 망원경 (밤이 아니어도 돼요)", done: !!p.s3s },
        { label: "순이 할머니에게 말 걸기", where: "캠핑장 왼쪽 위 촌캉스 — 위 셋을 다 하면", done: false },
      ],
    };
  if (ch === 4)
    return {
      ch,
      steps: [
        { label: `${STORY_DOC_NAME} ${STORY_DOCS}개 모으기`, done: p.s4n >= STORY_DOCS, prog: `${p.s4n}/${STORY_DOCS}`, where: "야근 빌딩(사냥터) 판을 깨면 가끔 나와요 — 1층 이상" },
        { label: "회장님 독대 한 판 (승패 무관)", where: `판교의 등대 — 야근 빌딩 ${STORY_CHAIR_FLOOR}층을 넘으면 열려요`, done: false },
      ],
    };
  return null;
}

/**
 * 12/9 지금 할 일 (대화 창 끝 「할 일: …」 · 할매 다시 말 걸기): 2·4장은 차례대로 다음 하나, 3장은 남은 셋(순서 상관없음) — 셋 다 했으면 순이 할머니.
 * 장이 끝났거나 안 열렸으면 빈 목록
 */
export function storyTodo(v: StoryView, ch: StoryCh, map: string | null = null): string[] {
  const st = storySteps(v, ch, map);
  if (!st) return [];
  const left = st.steps.filter((x) => !x.done);
  const pick = ch === 3 ? (left.length > 1 ? left.filter((x) => x !== st.steps[3]) : left) : left.slice(0, 1);
  return pick.map((x) => `${x.label}${x.prog ? ` (${x.prog})` : ""}${x.where ? ` — ${x.where}` : ""}`);
}

/** 12/9 이야기 안내 (맵 위 「!」·방향 화살표·작은 지도 표시 — game/story/StoryGuide · components/overlay/Minimap) */
export type StoryGuide = {
  map: "sea" | "camp";
  /** 맵을 떠나지 않고 제자리에 서 있을 이야기 NPC (2장 동안 조개 할매) */
  stay: StoryNpc[];
  /** 머리 위 「!」 */
  bang: StoryNpc[];
  /** 화살표를 받을 NPC (말 걸 차례) — 없으면 places 중 가장 가까운 곳 */
  npc: StoryNpc | null;
  /** 할 일 장소 (가장 가까운 곳을 가리킨다) */
  places: { x: number; y: number; label: string }[];
};

/** 지금 장소들 (맵 좌표 — 화면이 채운다: 2장 낚시 자리·3장 모닥불·그릴·망원경) */
export type StoryPlaceSet = { fish: readonly { x: number; y: number }[]; fire: readonly { x: number; y: number }[]; grill: readonly { x: number; y: number }[]; scope: readonly { x: number; y: number }[] };

/** 새 계정이 그 맵에서 받을 이야기 안내 (없으면 null) */
export function storyGuide(v: StoryView, map: string | null, places: StoryPlaceSet): StoryGuide | null {
  const p = v.p;
  if (map === "sea" && storyActive(p, 2)) {
    const meet = !storySeen(v, 2, "meet") && !p.s2f;
    return { map, stay: ["clamgran"], bang: ["clamgran"], npc: meet ? "clamgran" : null, places: meet ? [] : places.fish.map((x) => ({ ...x, label: "낚시" })) };
  }
  if (map === "camp" && storyActive(p, 3) && storySeen(v, 3, "start")) {
    if (p.s3c && p.s3b && p.s3s) return { map, stay: [], bang: ["suni"], npc: "suni", places: [] };
    const out: StoryGuide["places"] = [];
    if (!p.s3c) out.push(...places.fire.map((x) => ({ ...x, label: "모닥불 요리" })));
    if (!p.s3b) out.push(...places.grill.map((x) => ({ ...x, label: "바베큐 그릴" })));
    if (!p.s3s) out.push(...places.scope.map((x) => ({ ...x, label: "망원경" })));
    return { map, stay: [], bang: [], npc: null, places: out };
  }
  return null;
}

/** 12/9 2장 할매에게 다시 말 걸기 (첫 만남 뒤 · 아직 안 낚음): 할 일을 다시 말해 준다 */
export const STORY_GRAN_REMIND: readonly StoryPage[] = [{ who: "clamgran", lines: ["선착장이든 방파제든", "고기 한 마리 낚아 와."] }];

/** 12/9 처음 볼 장면 first와 같은 장에서 바로 이어 볼 장면들 (지금 다 볼 수 있는 것 — 2장 고기 → 끝 장면을 한 연출로) */
export function storyChain(v: StoryView, ch: StoryCh, first: StoryBeat, env: StoryEnv): StoryBeat[] {
  const list = pendingStory(v, env);
  const i = list.findIndex((x) => x.ch === ch && x.beat === first);
  const out: StoryBeat[] = [first];
  if (i < 0) return out;
  for (let k = i + 1; k < list.length && list[k].ch === ch; k++) out.push(list[k].beat);
  return out;
}
