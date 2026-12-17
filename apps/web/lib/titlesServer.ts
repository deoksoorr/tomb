import type { Redis } from "@upstash/redis";
import { redisClient } from "./redisUsage";
import { champBoards, isPermanentUntil, FARM_SET_IDS, MANAGER_TITLE_ID, RAFT_SET_IDS, SELECT_VIP_TITLES, TITLE_IDS, titleOfLook, type AvatarDye, type ChampBoard } from "@tomb/protocol";
import { env } from "./env";
import { DEX_CATS, dexIdsOf, isShellSpecies, speciesOf } from "./forage/catalog";
import { titlesOf } from "./forage/dexReward";
import { getForageStore } from "./forage/store";
import { cookStore } from "./cooking/store";
import { cookTitlesReached } from "./cooking/rules";
import { getHouseStore, houseIdsOf } from "./housing/service";
import { lookScore, wornSeasonSets } from "./lookScore";
import { MAX_LEVEL } from "./rpg/formulas";
import { getRpgStore } from "./rpg/store";
import { chairHolders } from "./chairman/settle";
import { CHAIR_TITLE_IDS } from "./chairman/rewards";
import { arenaHolders } from "./arena/service";
import { ARENA_WEEK_TITLE_IDS } from "./arena/rules";
import { deepHolders } from "./deep/raceSettle";
import { DEEP_TITLE_IDS } from "./deep/raceRewards";
import { getTowerStore } from "./rpg/towerStore";
import { towerScore } from "./rpg/tower";
import { prevWeek } from "./gameDay";
import { isSuperHunter, testServerEnv } from "./rpg/superHunter";
import { isManager } from "./managers";
import { isStaff } from "./staff";
import { getAccounts } from "./store";
import { kstDay, kstWeek, lookOf, perkTitleOf } from "./store/accounts";
import { getChamp, type ChampWeek } from "./store/champ";
import { K } from "./store/keys";
import { getStyleStore, styleKey } from "./store/style";
import { getTitleMarks, type TitleMarks } from "./store/titleMarks";
import { getReferrals } from "./store/referrals";
import { getTitleStats } from "./store/titleStats";
import { getStatueStore } from "./statue/store";
import type { EquippedItem } from "./store/types";
import { earnedTitleIds, titleDef, titlePerk, titleRare, TITLE_RECHECK, TITLES, type TitleFacts, type TitleMetric, type TitlePerk } from "./titles";
import { putLeftNoteSafe } from "./runLeftNote";
import { forgetWornTitle, recallWornTitle, rememberWornTitle } from "./wornTitle";

// 칭호를 얻었는지 서버에서 확인 (가방 [칭호] 칸 목록·진행도·착용 검증·새 칭호 알림). 읽기에 실패한 갈래는 "아직 없음"으로 본다
// (그 갈래 칭호를 잠깐 못 낄 뿐, 이미 낀 칭호는 그대로). 한 번 알린 칭호는 기록이 내려가도 얻은 것으로 남는다.
// 운영자 계정은 모든 칭호를 얻은 것으로 보고, 새 칭호 알림은 띄우지 않는다.
//
// Redis 명령 아끼기 (11/14):
//  - 계정마다 읽은 결과(진행 수치·알림 기록·단 칭호)를 이 인스턴스 메모리에 FACTS_TTL_MS 동안 기억한다.
//    칭호를 달거나 빼고, 알림·본 기록을 남기면 그 계정 기억을 지운다 (forgetTitles). 도감 등록·1위 지급 결과는 길어야 FACTS_TTL_MS 늦게 보인다.
//  - 명예의 전당(주간 1위 기록)은 모든 계정이 같이 쓰므로 HALL_TTL_MS 동안 한 번만 읽는다.
//  - 계정 기록은 필요한 칸만 (연속 출석·몸·착용·염색 — 3명령), 사냥 처치·어려움/지옥 완주는 점수 하나씩만 (3명령).
//  - 한 번 새로 읽기 = 도감 3 + 집 2 + 사냥 캐릭터 1 + 계정 3 + 사냥 기록 5 + 접속 시간 1 + 추천 1 + 알림 기록 2 ≈ 18명령 (예전 약 46. 11/16 사냥터별 랭킹으로 완주 판 +2).

/** 명예의 전당에서 훑는 주 수 (10년) */
const HALL_WEEKS = 520;
/** 계정마다 칭호 사실을 기억하는 시간 */
export const FACTS_TTL_MS = 5 * 60_000;
/** 명예의 전당을 기억하는 시간 */
const HALL_TTL_MS = 10 * 60_000;

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

type Light = { streak: number; body: string | null; equipped: EquippedItem[]; perk: string | null | undefined; dye: AvatarDye; kills: number; hard: number; hell: number; grad: number; story1: number; story3: number; story4: number };

const g = globalThis as typeof globalThis & {
  __tombTitleFacts?: Map<string, { at: number; facts: TitleFacts; marks: TitleMarks; equipped: string | null; perk: string | null; perkRaw: string | null | undefined }>;
  __tombTitleHall?: { at: number; hall: ChampWeek[] };
  __tombTowerTitles?: { at: number; holders: Map<string, string> };
  __tombTitleRedis?: Redis;
  __tombTitleHolders?: { at: number; counts: Record<string, number> };
};
const memo = () => (g.__tombTitleFacts ??= new Map());

/** 그 계정의 칭호 기억을 지운다 (칭호 달기·빼기, 알림·본 기록, 시험) */
export function forgetTitles(accountId?: string): void {
  if (accountId) memo().delete(accountId);
  else memo().clear();
  // 11/16 칭호 능력용 단 칭호 기억도 (lib/wornTitle — 다음 loadMe·wornTitle이 새로 적는다)
  forgetWornTitle(accountId);
}

/** 12/10 「가장 큰 물고기」 칭호 문턱 중 가장 낮은 것 (mm — 50cm) */
const BIG_TITLE_MIN = Math.min(...TITLES.filter((t) => t.metric === "big").map((t) => t.need ?? Infinity));

/**
 * 12/10 QA: 잡은 물고기가 그 종 최대 크기를 새로 바꿨고 「가장 큰 물고기」 칭호 문턱(50cm~) 이상이면 칭호 기억을 지운다
 * (5m 넘는 물고기를 잡자마자 칭호 탭을 열면 FACTS_TTL_MS 동안 「아직 못 얻었어요」가 남았다). 직접 낚시·자동 낚시 정산이 부른다
 */
export function forgetTitlesOnBigFish(accountId: string, got: readonly { size: number; isNew: boolean; record: boolean }[] | null | undefined): void {
  if (got?.some((g) => (g.isNew || g.record) && g.size >= BIG_TITLE_MIN)) forgetTitles(accountId);
}

/** 11/15 신화 칭호 주인을 기억하는 시간 (서버 최초·꼭대기 층 주인·지난주 최고층 1위 — 모든 계정이 같이 쓴다) */
const TOWER_TITLES_TTL_MS = 2 * 60_000;

/** 신화 칭호 주인 기억을 지운다 (이 인스턴스에서 주인이 바뀌었을 때 — lib/rpg/service) */
export function forgetTowerTitles(): void {
  delete g.__tombTowerTitles;
}

/** 신화 칭호 id → 지금 주인 계정 (명령 3개를 TOWER_TITLES_TTL_MS에 한 번) */
async function towerHolders(now: number): Promise<Map<string, string>> {
  const c = g.__tombTowerTitles;
  if (c && now - c.at < TOWER_TITLES_TTL_MS) return c.holders;
  const store = getTowerStore();
  const [firsts, top, week, chair, arena, deep] = await Promise.all([
    store.firsts(),
    store.topHolder(),
    store.top(1, prevWeek(kstWeek(now))),
    // 11/20 회장님 독대 지난주 1위 칭호 (lib/chairman/settle — 정리 기록 하나, 프로세스 캐시)
    chairHolders(now).catch(() => new Map<string, string>()),
    // 12/3 눈싸움 지난주 1~3위 칭호 (lib/arena/service — 정리 기록 하나, 프로세스 캐시)
    arenaHolders(now).catch(() => new Map<string, string>()),
    // 12/5 심해 레이스 지난주 1위 칭호 (lib/deep/raceSettle — 정리 기록 하나, 프로세스 캐시)
    deepHolders(now).catch(() => new Map<string, string>()),
  ]);
  const holders = new Map([...Object.entries(firsts), ...chair, ...arena, ...deep]);
  if (top) holders.set("t_topFloor", top.accountId);
  if (week[0]) holders.set("t_weekFloor", week[0].accountId);
  g.__tombTowerTitles = { at: now, holders };
  return holders;
}

async function hall(now: number): Promise<ChampWeek[]> {
  const c = g.__tombTitleHall;
  if (c && now - c.at < HALL_TTL_MS) return c.hall;
  const h = await getChamp().hall(HALL_WEEKS);
  g.__tombTitleHall = { at: now, hall: h };
  return h;
}

/** 계정 기록에서 칭호에 필요한 칸만 + 사냥 기록 점수 (Redis면 파이프라인 8명령, 메모리면 저장소 함수) */
async function light(accountId: string, now: number): Promise<Light> {
  const conn = env.redis();
  if (!conn) {
    const accounts = getAccounts();
    const [a, style, kills, hard, hell] = await Promise.all([
      accounts.get(accountId, kstDay(now), now),
      getStyleStore(accounts).get(accountId),
      accounts.huntRank("kills", 1, accountId, {}).then((r) => r.mine?.points ?? 0),
      accounts.huntCleared(accountId, "hard").then((x) => (x ? 1 : 0)),
      accounts.huntCleared(accountId, "hell").then((x) => (x ? 1 : 0)),
    ]);
    return { streak: a.streak, body: a.body, equipped: a.equipped, perk: a.perkTitle, dye: style.dye, kills, hard, hell, grad: a.retain.gp,
      // 12/3 이야기 칭호: 새 계정은 직접 끝낸 장, 옛 계정은 도감에서 읽고 받은 장 (lib/story storyClaimed — 1 << 장)
      story1: (a.prologueSeen && a.retain.fsDone) || a.storyClaimed & 2 ? 1 : 0,
      story3: a.story.s3d || a.storyClaimed & 8 ? 1 : 0,
      story4: a.story.s4d || a.storyClaimed & 16 ? 1 : 0,
    };
  }
  const redis = (g.__tombTitleRedis ??= redisClient(conn, "titlesServer"));
  // 11/16 어려움·지옥 완주: 옛 난이도 판 + 사냥터별로 바뀐 뒤의 난이도 판 (lib/store/huntBoards)
  const [acct, look, style, kills, hardOld, hardNew, hellOld, hellNew] = (await redis
    .pipeline()
    // 11/18 gp = 새 이웃 꾸러미 받은 수 (같은 HMGET에 칸만 하나 — 명령 그대로)
    // 12/2 fsDone = 첫 걸음 큰 선물 받음 → 이야기 1장 칭호 (같은 HMGET에 칸만 하나)
    // 12/3 s3d·s4d = 이야기 3장·4장 끝 (같은 HMGET)
    // 12/9 ptitle = 능력 칭호 (같은 HMGET에 칸만 하나 — 명령 그대로)
    .hmget(K.acct(accountId), "streak", "body", "gp", "fsDone", "s3d", "s4d", "prologueSeen", "sr1", "sr3", "sr4", "ptitle")
    .hgetall(K.look(accountId))
    .hgetall(styleKey(accountId))
    .zscore(K.rankHuntKills, accountId)
    .zscore(K.rankHuntBest("hard"), accountId)
    .zscore(K.rankHuntClear("hard"), accountId)
    .zscore(K.rankHuntBest("hell"), accountId)
    .zscore(K.rankHuntClear("hell"), accountId)
    .exec()) as unknown[];
  const has = (...xs: unknown[]) => (xs.some((x) => x !== null && x !== undefined) ? 1 : 0);
  const pairs = (raw: unknown): [string, string][] => {
    if (Array.isArray(raw)) {
      const out: [string, string][] = [];
      for (let i = 0; i + 1 < raw.length; i += 2) out.push([String(raw[i]), String(raw[i + 1])]);
      return out;
    }
    return raw && typeof raw === "object" ? Object.entries(raw).map(([k, v]) => [k, String(v)]) : [];
  };
  const a = Array.isArray(acct) ? acct : acct && typeof acct === "object" ? Object.values(acct) : [];
  const equipped = pairs(look).flatMap(([, v]) => {
    const [itemId, until] = v.split("|");
    return itemId && Number(until) > now ? [{ itemId, until: Number(until) }] : [];
  });
  const st = Object.fromEntries(pairs(style));
  const dye: AvatarDye = {};
  for (const p of ["head", "body", "accent"] as const) if (st[p]) dye[p] = st[p];
  return {
    streak: Number(a[0]) || 0,
    body: a[1] === null || a[1] === undefined ? null : String(a[1]),
    equipped,
    perk: typeof a[10] === "string" && a[10] ? (a[10] === "-" ? null : a[10]) : undefined,
    dye,
    kills: Math.floor(Number(kills) || 0),
    hard: has(hardOld, hardNew),
    hell: has(hellOld, hellNew),
    grad: Number(a[2]) || 0,
    // 12/3 1장 칭호: 새 계정(프롤로그)이 첫 걸음을 끝냈거나, 옛 계정이 도감에서 1장을 읽고 받았을 때 (옛 계정 자동 지급은 없앴다)
    story1: (String(a[6]) === "1" && String(a[3]) === "1") || String(a[7]) === "1" ? 1 : 0,
    story3: String(a[4]) === "1" || String(a[8]) === "1" ? 1 : 0,
    story4: String(a[5]) === "1" || String(a[9]) === "1" ? 1 : 0,
  };
}

/** 계절 한정 세트 id → 칭호 진행 수치 이름 (titles.ts STEP_ROWS t_ss*) */
const SEASON_SET_METRIC: Readonly<Record<string, TitleMetric>> = {
  "snow-commute": "ssSnow",
  "santa-intern": "ssSanta",
  "overtime-fairy": "ssOvertime",
  "fog-keeper": "ssFog",
  "seollal-magpie": "ssMagpie",
  "giri-choco": "ssGiri",
  "spring-picnic": "ssPicnic",
  "sports-day": "ssSports",
  "year-end": "ssYearEnd",
  "sunrise-hike": "ssSunrise",
  resolution: "ssResol",
  "smelt-fest": "ssSmelt",
  "frost-yard": "ssFrost",
  // 11/22 골목 붕어빵 수레 두 벌 (protocol ALLEY_SETS)
  "campus-hoodie": "ssCampus",
  "winter-date": "ssDate",
  // 11/28 비밀 수레 「밤의 셀렉트숍」 두 벌 (protocol SELECT_SETS)
  "winter-runway": "ssRunway",
  "ski-resort": "ssPowder",
  // 11/29 2차 두 벌
  "hotel-lounge": "ssLounge",
  "yacht-club": "ssYacht",
};

/** 11/19 계절 한정 세트 칭호 진행 수치 (지금 한 벌을 다 입었으면 1) */
function seasonSetMetrics(equipped: readonly EquippedItem[], now: number): Partial<Record<TitleMetric, number>> {
  const worn = new Set(wornSeasonSets({ equipped }, now).map((s) => s.id));
  const out: Partial<Record<TitleMetric, number>> = {};
  for (const [set, metric] of Object.entries(SEASON_SET_METRIC)) out[metric] = worn.has(set) ? 1 : 0;
  return out;
}

/** 칭호 사실 새로 읽기 (기억 없이) */
async function readFacts(accountId: string, now: number): Promise<{ facts: TitleFacts; equipped: string | null; perkRaw: string | null | undefined }> {
  const safe = <T,>(p: Promise<T>, fb: T) => p.catch(() => fb);
  const [forage, champ, house, rpg, sup, l, stats, holders, refs, cook, burn] = await Promise.all([
    safe(getForageStore().dex(accountId), null),
    safe(
      Promise.all([hall(now), testServerEnv() ? getChamp().test(accountId, now) : Promise.resolve(null)]).then(([weeks, test]) => {
        const set = new Set<ChampBoard>(champBoards(test?.bits));
        let n = 0;
        for (const w of weeks)
          for (const x of w.winners)
            if (x.accountId === accountId) {
              set.add(x.board);
              n++;
            }
        return { boards: [...set], count: Math.max(n, set.size) };
      }),
      { boards: [] as ChampBoard[], count: 0 },
    ),
    // 11/20 「내 집」 꾸밈 점수 = 마을 집과 포구 오두막 중 높은 쪽 (두 채를 다 가져도 더하지 않는다). 11/26 캠핑장 집까지 셋 중 높은 쪽
    safe(
      Promise.all(houseIdsOf(accountId).map((id) => getHouseStore().get(id))).then((hs) => Math.max(0, ...hs.map((h) => h?.score ?? 0))),
      0,
    ),
    safe(getRpgStore().get(accountId), null),
    safe(isSuperHunter(accountId), false),
    safe(light(accountId, now), null),
    safe(getTitleStats().get(accountId), { stay: 0, quests: 0, qking: 0, urgKing: 0, urgLast: 0 }),
    safe(towerHolders(now), new Map<string, string>()),
    // 추천 코드 칭호: 데려온 이웃 중 조건을 넘긴 수 (ZSCORE 1명령)
    safe(getReferrals().credited(accountId), 0),
    // 12/1 요리 칭호: 경험치·만든 요리 (요리 기록 HGETALL 1명령)
    safe(cookStore().stat(accountId), null),
    // 12/7 평생 소각 칭호: 포인트 소각 레이스 평생 누적 소각량 (statue:given HGET 1명령 — 줄지 않는 값, lib/statue/store)
    safe(getStatueStore(env.redis()).lifetime(accountId), 0),
  ]);
  const cookReached = cook ? cookTitlesReached(cook) : [];
  const dex = forage?.dex ?? {};
  const has = (id: string) => (dex[id]?.n ?? 0) > 0;
  const metrics: Partial<Record<TitleMetric, number>> = {
    lv: sup ? MAX_LEVEL : (rpg?.level ?? 1),
    // 11/15 사냥 끝판: 초월 레벨·야근 빌딩 최고 층·개척자 번호(와 받은 시각 — 칭호 카드 표시용). 사냥 캐릭터에서 같이 읽는다 (명령 추가 없음)
    tlv: rpg?.tLevel ?? 0,
    floor: rpg?.fBest ?? 0,
    pioneer: rpg?.pioneer?.n ?? 0,
    // 11/15 세트 장비: 4세트 처음 완성(비트) · 가장 높은 강화 (사냥 캐릭터에서 같이 읽는다 — 명령 추가 없음)
    sgOvertime: (rpg?.sgDone ?? 0) & 1 ? 1 : 0,
    sgApproval: (rpg?.sgDone ?? 0) & 2 ? 1 : 0,
    sgMeeting: (rpg?.sgDone ?? 0) & 4 ? 1 : 0,
    sgTrip: (rpg?.sgDone ?? 0) & 8 ? 1 : 0,
    enh: rpg?.enhMax ?? 0,
    ...(rpg?.pioneer ? { pioneerAt: rpg.pioneer.at } : {}),
    kills: l?.kills ?? 0,
    hard: l?.hard ?? 0,
    hell: l?.hell ?? 0,
    fishn: sum(speciesOf("fish").filter((s) => !s.junk).map((s) => dex[s.id]?.n ?? 0)),
    // 12/10 운영자 확정: 먼바다 물고기(고래상어 8~12m·대왕오징어 5~10m·만타 3~6m …)도 「가장 큰 물고기」에 넣는다 (위로 5m·10m 두 단계 — lib/titles)
    big: Math.max(0, ...speciesOf("fish").filter((s) => !s.junk).map((s) => dex[s.id]?.max ?? 0)),
    gath: sum((["bug", "herb", "ore", "dig"] as const).flatMap((c) => speciesOf(c).map((s) => dex[s.id]?.n ?? 0))),
    // 12/5 채집 종류별 누적 (같은 도감 마릿수에서 — 명령 추가 없음, 예전 기록도 그대로 들어간다). 갯벌 = 발굴품 칸 중 갯벌에서만 나오는 것
    gOre: sum(speciesOf("ore").map((s) => dex[s.id]?.n ?? 0)),
    gBug: sum(speciesOf("bug").map((s) => dex[s.id]?.n ?? 0)),
    gHerb: sum(speciesOf("herb").map((s) => dex[s.id]?.n ?? 0)),
    gDig: sum(speciesOf("dig").filter((s) => !isShellSpecies(s)).map((s) => dex[s.id]?.n ?? 0)),
    gShell: sum(speciesOf("dig").filter(isShellSpecies).map((s) => dex[s.id]?.n ?? 0)),
    streak: l?.streak ?? 0,
    stay: stats.stay,
    // 11/15 수집 의뢰: 끝낸 수 · 수집가 유령 외형 받음 (칭호 누적 해시에서 같이 읽는다 — 명령 추가 없음)
    quests: stats.quests,
    qking: stats.qking,
    look: l ? lookScore({ equipped: l.equipped, body: l.body, dye: l.dye }, now) : 0,
    champ: champ.count,
    house,
    refs,
    grad: l?.grad ?? 0,
    story1: l?.story1 ?? 0,
    story3: l?.story3 ?? 0,
    story4: l?.story4 ?? 0,
    // 11/19 계절 한정 세트: 지금 만료 전 착용품으로 한 벌을 다 입었는지 (내 정보에서 같이 읽는다 — 명령 추가 없음)
    ...seasonSetMetrics(l?.equipped ?? [], now),
    // 11/27 좌대 입장권: 산 수·산 시간(분)은 칭호 누적 해시에서 같이 읽고, 좌대 영구 한 벌 넷 영구 착용은 내 정보에서 (명령 추가 없음)
    rafts: stats.rafts ?? 0,
    raftMin: stats.raftMin ?? 0,
    raftSet: RAFT_SET_IDS.every((id) => (l?.equipped ?? []).some((e) => e.itemId === id && isPermanentUntil(e.until))) ? 1 : 0,
    // 12/9 양식장 입장권: 좌대와 같은 길 (산 수·산 시간은 칭호 누적 해시 farms·farmMin, 영구 한 벌 넷 영구 착용은 내 정보에서)
    farms: stats.farms ?? 0,
    farmMin: stats.farmMin ?? 0,
    farmSet: FARM_SET_IDS.every((id) => (l?.equipped ?? []).some((e) => e.itemId === id && isPermanentUntil(e.until))) ? 1 : 0,
    cookXp: cook?.xp ?? 0,
    cookChef: cookReached.includes("t_cook1200") ? 1 : 0,
    cookStar: cookReached.includes("t_cook3000") ? 1 : 0,
    // 12/3 눈싸움 센 승 (칭호 누적 해시에서 같이 읽는다 — 명령 추가 없음)
    arenaW: stats.arenaW ?? 0,
    // 12/5 심해 평생 기록 (칭호 누적 해시에서 같이 읽는다 — 명령 추가 없음, lib/deep/feats)
    deepM: stats.deepM ?? 0,
    deepBoss: stats.deepBoss ?? 0,
    burn,
  };
  for (const cat of DEX_CATS) metrics[`dex_${cat}`] = dexIdsOf(cat).filter(has).length;
  return {
    facts: {
      dexTitleNames: forage ? titlesOf(forage.dex, forage.claims, forage.pay.marks) : [],
      champBoards: champ.boards,
      metrics,
      // 11/15 신화: 지금 이 계정이 주인인 칭호 (운영자는 랭킹·최초에 들어가지 않는다 — lib/rpg/service)
      mythic: [...holders].filter(([, a]) => a === accountId).map(([id]) => id),
      // 11/15 긴급 의뢰 칭호: 받은 때부터 하루 (칭호 누적 해시에서 같이 읽는다 — 명령 추가 없음)
      timed: [
        ...(stats.urgKing > now ? ["t_urgKing"] : []),
        ...(stats.urgLast > now ? ["t_urgLast"] : []),
        // 11/20 회장님 독대 1위 칭호는 한 주 동안만 — 정의가 「기간」이어도 「주인」이어도 붙게 둘 다에 싣는다
        ...[...holders].filter(([id, a]) => a === accountId && CHAIR_TITLE_IDS.includes(id)).map(([id]) => id),
        // 12/3 눈싸움 지난주 1~3위 칭호도 한 주 동안만
        ...[...holders].filter(([id, a]) => a === accountId && ARENA_WEEK_TITLE_IDS.includes(id)).map(([id]) => id),
        // 12/5 심해 레이스 지난주 1위 칭호도 한 주 동안만
        ...[...holders].filter(([id, a]) => a === accountId && DEEP_TITLE_IDS.includes(id)).map(([id]) => id),
      ],
    },
    equipped: titleOfLook((l?.equipped ?? []).map((e) => e.itemId)),
    perkRaw: l?.perk,
  };
}

/** 칭호 사실 + 알림 기록 + 단 칭호 (FACTS_TTL_MS 동안 기억) */
async function cached(accountId: string, now: number) {
  const hit = memo().get(accountId);
  if (hit && now - hit.at < FACTS_TTL_MS) return hit;
  const [{ facts, equipped, perkRaw }, marks] = await Promise.all([readFacts(accountId, now), getTitleMarks().get(accountId)]);
  // 11/29 「셀렉트숍 VIP」: 셀렉트숍 한 벌 칭호 넷을 모두 얻었는지 (지금 입은 것으로 닿았거나 예전에 알린 것 — 한 벌 칭호는 한 번 얻으면 남으니 같은 규칙)
  const reached = new Set<string>(earnedTitleIds(facts));
  facts.metrics.ssVip = SELECT_VIP_TITLES.every((id) => reached.has(id) || marks.announced.includes(id)) ? 1 : 0;
  // 12/9 능력 칭호 칸이 없는 옛 계정은 보이는 칭호가 능력도 (titleStatus가 칸을 채운다)
  const entry = { at: now, facts, marks, equipped, perk: perkRaw === undefined ? equipped : perkRaw, perkRaw };
  memo().set(accountId, entry);
  // 오래된 기억 정리 (인스턴스 메모리가 끝없이 늘지 않게)
  if (memo().size > 2000) for (const [k, v] of memo()) if (now - v.at >= FACTS_TTL_MS) memo().delete(k);
  return entry;
}

export async function titleFacts(accountId: string, now = Date.now()): Promise<TitleFacts> {
  return (await cached(accountId, now)).facts;
}

export type TitleStatus = {
  earned: string[];
  fresh: string[];
  unseen: string[];
  first: boolean;
  /** 지금 단 보이는 칭호 (머리 위·이름 옆) */
  equipped: string | null;
  /** 12/9 지금 단 능력 칭호 (효과만) */
  perk: string | null;
  /** 진행 수치 (가방 [칭호] 칸 진행도) */
  progress: Partial<Record<TitleMetric, number>>;
  /** 운영자 계정 (모든 칭호를 쓸 수 있다) */
  staff?: true;
  /** 12/17 즐겨찾기 칭호 (누른 순서 · 지금 가진 것만) */
  favs: string[];
};

/** 운영자 계정이 얻은 것으로 보는 칭호: 전부 — 매니저 전용은 매니저일 때만. 12/7 운영자 「B」: 평생 소각 칭호도 확인용으로 다 열어 둔다 (운영자는 소각·순위·동상에서는 빠진다) */
const staffTitleIds = (manager: boolean): string[] => TITLE_IDS.filter((id) => manager || id !== MANAGER_TITLE_ID);

/** 12/11 기준이 올라 빠진 칭호 알림 한 줄 */
export function recheckNote(id: string): string {
  const t = titleDef(id);
  return `야근 빌딩이 쉬워져 층 칭호 기준이 올라갔어요. 「${t?.name ?? id}」 칭호는 ${t?.need ?? 0}층을 깨면 다시 받을 수 있어서 끼고 있던 칸을 비웠어요.`;
}

/**
 * 칭호 상태: 얻은 칭호(지금 기록으로 닿은 것 ∪ 예전에 알린 것), 새로 알릴 칭호(fresh = 얻었는데 아직 알림 창을 안 띄운 것),
 * 가방에서 아직 안 본 칭호(unseen), first = 이 계정을 처음 확인 (기능 전에 얻어 둔 칭호를 "칭호가 n개 생겼어요"로 묶어 알린다), 진행 수치
 */
export async function titleStatus(accountId: string, now = Date.now()): Promise<TitleStatus> {
  // 11/16 매니저인지는 칭호 기억(몇 분)에 넣지 않고 매번 본다 (매니저 목록은 인스턴스가 1분 기억 — 해제가 빨리 반영되게)
  const [staff, manager] = await Promise.all([isStaff(accountId).catch(() => false), isManager(accountId, now)]);
  if (staff) {
    const accounts = getAccounts();
    const { equipped, perk } = await accounts
      .get(accountId, kstDay(now), now)
      .then(async (a) => {
        // 12/9 능력 칭호 칸 게으른 이관 (운영자 계정도 지금 낀 칭호를 두 칸 모두에)
        if (a.perkTitle === undefined) await accounts.setPerkTitle(accountId, titleOfLook(lookOf(a))).catch(() => undefined);
        return { equipped: titleOfLook(lookOf(a)), perk: perkTitleOf(a) };
      })
      .catch(() => ({ equipped: null, perk: null }));
    // 운영자도 매니저 전용 칭호는 매니저로 임명됐을 때만. 12/7 평생 소각 칭호는 빼고 (운영자 계정은 소각이 막혀 있다)
    const earned = staffTitleIds(manager);
    const favs = (await getTitleMarks().get(accountId).catch(() => null))?.favs.filter((id) => earned.includes(id)) ?? [];
    return { earned, fresh: [], unseen: [], first: false, equipped, perk, progress: {}, staff: true, favs };
  }
  const hit = await cached(accountId, now);
  const { facts, marks } = hit;
  let { equipped, perk } = hit;
  // 12/9 능력 칭호 칸 게으른 이관: 칸이 없는 옛 계정은 지금 낀 칭호를 능력 칸에도 넣는다 (처음 읽을 때 한 번)
  if (hit.perkRaw === undefined) {
    await getAccounts()
      .setPerkTitle(accountId, equipped)
      .then(() => (hit.perkRaw = equipped))
      .catch(() => undefined);
  }
  const reached = new Set<string>(earnedTitleIds({ ...facts, manager }));
  // 한 번 알린 칭호는 기록이 내려가도 남는다 (연속 출석이 끊기거나 집·꾸미기 점수가 내려가도).
  // 11/15 꼭대기 층 주인·이번 주 최고층은 지금 주인일 때만 — 뺏기면 끼고 있던 것도 뺀다 (이 확인은 입장·칭호 창을 열 때)
  // 11/18 보안: 신화(서버에 한 사람 — holder)는 알림 기록으로 남기지 않는다 (지금 주인 기록으로만). 알림 기록은 marks 경로가 닿은 칭호만 적는다
  // 12/11 TITLE_RECHECK(야근 빌딩 기준 층을 올린 칭호)도 알림 기록 대신 지금 기록으로만
  const earned = TITLE_IDS.filter((id) => reached.has(id) || (marks.announced.includes(id) && !titleDef(id)?.transient && !titleDef(id)?.holder && !TITLE_RECHECK.has(id)));
  // 12/9 두 칸 모두 같은 규칙 (보이는 칭호 · 능력 칭호 따로 뺀다)
  const lost = (id: string | null) => !!id && (!!titleDef(id)?.transient || TITLE_RECHECK.has(id)) && !(earned as readonly string[]).includes(id);
  const [dropLook, dropPerk] = [lost(equipped), lost(perk)];
  if (dropLook || dropPerk) {
    const accounts = getAccounts();
    await Promise.all([dropLook ? accounts.setTitle(accountId, null) : undefined, dropPerk ? accounts.setPerkTitle(accountId, null) : undefined])
      .then(() => forgetTitles(accountId))
      .catch(() => undefined);
    // 12/11 기준 층을 올린 칭호를 끼고 있었으면 다음 접속에 한 줄 알림 (lib/runLeftNote — 판 알림과 같은 칸)
    const re = [dropLook ? equipped : null, dropPerk ? perk : null].find((id): id is string => !!id && TITLE_RECHECK.has(id));
    if (re) await putLeftNoteSafe(accountId, recheckNote(re));
    if (dropLook) equipped = null;
    if (dropPerk) perk = null;
  }
  return {
    earned,
    fresh: earned.filter((id) => !marks.announced.includes(id)),
    unseen: earned.filter((id) => !marks.seen.includes(id)),
    first: !marks.init,
    equipped,
    perk,
    progress: facts.metrics,
    // 12/17 잃은 칭호(회수·기간 끝)는 즐겨찾기에서 저절로 빠진다 (저장은 그대로 — 다음 저장 때 정리)
    favs: marks.favs.filter((id: string) => (earned as readonly string[]).includes(id)),
  };
}

/**
 * 11/18 보안: 지금 기록으로 닿은 칭호 id (알림 기록은 빼고 — 운영자는 전부). 알림 기록(marks)에는 이것만 적는다
 * (예전에는 아무 칭호 id나 「알렸음」으로 적고 그걸로 착용할 수 있었다)
 */
export async function reachedTitles(accountId: string, now = Date.now()): Promise<string[]> {
  const [staff, manager] = await Promise.all([isStaff(accountId).catch(() => false), isManager(accountId, now)]);
  if (staff) return staffTitleIds(manager);
  const { facts } = await cached(accountId, now);
  return earnedTitleIds({ ...facts, manager });
}

/** 얻은 칭호 id (운영자는 전부) */
export async function earnedTitles(accountId: string, now = Date.now()): Promise<string[]> {
  return (await titleStatus(accountId, now)).earned;
}

/**
 * 11/16 지금 단 칭호 (칭호 능력용). 12/9부터 「능력 칭호」 칸 (머리 위에 보이는 칭호와 따로 — 칸이 없는 옛 계정은 보이는 칭호).
 * Redis 명령 아끼기: ① 능력 칭호 기억(lib/wornTitle — loadMe가 적는다) ② 칭호 사실 기억 ③ 둘 다 없을 때만
 * 계정 해시 "ptitle" + 착용 해시 "title" HGET 2번 (계정마다 인스턴스당 WORN_TTL_MS에 많아야 한 번). 읽기에 실패하면 칭호 없음
 */
export async function wornTitle(accountId: string, now = Date.now()): Promise<string | null> {
  const known = recallWornTitle(accountId, now);
  if (known !== undefined) return known;
  const hit = memo().get(accountId);
  if (hit && now - hit.at < FACTS_TTL_MS) return hit.perk;
  try {
    const { id } = await getAccounts().perkTitle(accountId, now);
    rememberWornTitle(accountId, id, now);
    return id;
  } catch {
    return null;
  }
}

/** 11/16 단 칭호의 능력 (서버가 정하는 보상·확률·할인 — lib/titles titlePerk) */
export async function wornPerk(accountId: string, now = Date.now()): Promise<TitlePerk> {
  return titlePerk(await wornTitle(accountId, now));
}

/** 단 칭호의 상점·염색 할인율 (패션 갈래 칭호만 — 읽기에 실패하면 0) */
export async function titleDiscount(accountId: string, now = Date.now()): Promise<number> {
  return (await wornPerk(accountId, now)).discount;
}

/** 12/5 희귀 칭호 가진 사람 수를 기억하는 시간 (모든 계정이 같이 쓴다 — HGETALL 1명령을 이 시간에 한 번) */
export const HOLDERS_TTL_MS = 45_000;

/**
 * 12/5 희귀 휘장 칭호마다 가진 사람 수 (칭호 창 「희귀 · n명」). 알림 기록에 처음 들어갈 때 센 수(lib/store/titleMarks titles:holders).
 * 서버에 한 사람(holder)·지금 주인일 때만인 1위 칭호(회장님 독대·눈싸움 지난주)는 지금 주인이 있으면 1
 */
export async function titleHolderCounts(now = Date.now()): Promise<Record<string, number>> {
  const c = g.__tombTitleHolders;
  if (c && now - c.at < HOLDERS_TTL_MS) return c.counts;
  const [raw, holders] = await Promise.all([getTitleMarks().holders().catch(() => ({}) as Record<string, number>), towerHolders(now).catch(() => new Map<string, string>())]);
  const counts: Record<string, number> = {};
  // 12/11 기준 층을 올린 층 칭호(TITLE_RECHECK)는 알림 기록 수가 아니라 지금 그 층을 넘은 사람 수 (야근 빌딩 전체 랭킹 — 확인된 최고 층)
  const recheck = new Map<string, number>();
  await Promise.all(
    [...TITLE_RECHECK].map(async (id) => {
      const need = titleDef(id)?.need;
      if (need) recheck.set(id, await getTowerStore().countAbove(towerScore(need, Number.MAX_SAFE_INTEGER) - 1).catch(() => raw[id] ?? 0));
    }),
  );
  for (const t of TITLES) {
    if (!titleRare(t)) continue;
    if (recheck.has(t.id)) {
      counts[t.id] = recheck.get(t.id)!;
      continue;
    }
    counts[t.id] = t.holder || CHAIR_TITLE_IDS.includes(t.id) || ARENA_WEEK_TITLE_IDS.includes(t.id) || DEEP_TITLE_IDS.includes(t.id) ? (holders.has(t.id) ? 1 : 0) : (raw[t.id] ?? 0);
  }
  g.__tombTitleHolders = { at: now, counts };
  return counts;
}

/** 시험·관리자 채우기 뒤: 가진 사람 수 기억을 지운다 */
export function forgetTitleHolders(): void {
  delete g.__tombTitleHolders;
}
