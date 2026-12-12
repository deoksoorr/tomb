import { assertPointAmount } from "./pointAmount";
import type { Redis } from "@upstash/redis";
import { redisClient } from "../redisUsage";
import { CHAMP_ITEM_IDS, itemById, MAX_DECOR_PER_GRAVE, nameKey, PERMANENT_UNTIL, type CosmeticSlot } from "@tomb/protocol";
import { CALENDAR_TTL_SEC, legacyAttendDays, type AttendClaim, type CalendarMonthRecord } from "../calendar";
import { earnRule, hasDailyMax, WALLET_MAX, type EarnSource } from "../economy";
import { questFromEarn, TODO_BONUS_BIT, TODO_CLAIM_FIELD } from "../retain";
import { STORY1_BEATS, STORY1_BIT, type Story1Beat } from "../story1";
import { STORY_BEATS, STORY_CHS, STORY_CLAIM_LUA, STORY_FIELDS, STORY_LUA, storyBit, storyFreshAcct, type StoryBeat, type StoryCh, type StoryOp, type StoryReadCh, type StoryRec } from "../story";
import { stayBonusAmounts, STAY_BONUS_EVERY_TICKS } from "../stayBonus";
import { STAY_TICK_MINUTES, stayFillDays } from "../stayTime";
import type { ActivityItem, Grave, GraveDecor } from "../types";
import { econKeyFor, kstDay, rankValue, WEEK_RANK_TTL_SEC, WEEK_TIE_SCALE, weekOfDay } from "./accounts";
import { huntDiffOf, DEFAULT_HUNT_ZONE, legacyHuntBoard } from "./huntBoards";
import { chKeys, DECOR, K } from "./keys";
import { earnBoost } from "./pointEvent";
import { askOf, earnTerms } from "../pointEvent";
import { encode } from "./redis";
import {
  ACTIVITY_KEEP,
  DORMANT_MS,
  NAME_HIST_KEEP,
  ECON_TTL_SEC,
  PRESENCE_CATCHUP_MAX_TICKS,
  PRESENCE_CATCHUP_WINDOW_MS,
  PRESENCE_MIN_GAP_MS,
  PRESENCE_TICK_MS,
  PRESENCE_TICK_SLACK_MS,
  spendCategory,
  type NameChangeBy,
  type NameChangeResult,
  type NameClaimResult,
  type NameHistEntry,
  type VisitResult,
  type AccountReadOpts,
  type AccountAppearance,
  type AccountRecord,
  type AccountStore,
  type AccountSummary,
  type EarnOptions,
  type EquippedItem,
  type PathClaim,
  type PathGrant,
  type PresenceTick,
  type Profile,
  type RankEntry,
  type WalletRent,
} from "./types";

// 포인트·가방은 모두 Lua 스크립트 하나로 바꾼다. 스크립트 실행 중에는 다른 명령이 끼어들 수 없으므로
// 잔액 확인과 차감, 한도 확인과 적립 사이에 경쟁이 생기지 않는다 (동시 구매로 잔액이 음수가 되지 않는다).
// 스크립트가 건드리는 키는 모두 KEYS로 넘긴다.

/** 오늘 적립 기록은 날짜가 지나면 필요 없다 (새벽 5시 경계 여유로 2일) */
const EARN_TTL_SEC = 2 * 86_400;

/** 12/3 프롤로그 봤음: 첫 방문 안내를 끝냈거나(옛 계정) 도감 읽고 받기(sr1~4)를 한 계정은 새 계정으로 바꾸지 않는다 (accounts-memory와 같은 규칙) */
const PROLOGUE_SEEN_LUA = `
local v = redis.call('HMGET', KEYS[1], 'tutorialDone', 'sr1', 'sr2', 'sr3', 'sr4')
for i = 1, 5 do if v[i] == '1' then return 0 end end
redis.call('HSET', KEYS[1], 'prologueSeen', '1')
return 1
`;

/**
 * 주간 랭킹(포인트·사냥 처치) 더하기. 동점이면 먼저 달성한 사람이 위 (주간 1위 보상 — lib/weeklyChamp):
 * 점수 = 정수 합계 + 달성 시각 소수부(lib/store/accounts.ts weekTieFrac — 이른 시각일수록 크다, 늘 0과 1 사이).
 * 읽을 때는 소수부를 버린다(rankValue). now가 없으면(옛 호출) 예전처럼 정수만 더한다
 */
const WEEK_FN = `
local function weekAdd(key, id, amount, now)
  if not now then return redis.call('ZINCRBY', key, amount, id) end
  local cur = math.floor(tonumber(redis.call('ZSCORE', key, id) or '0'))
  -- 새로 들어간 사람이면 1 (적립이 만료를 그때만 걸게)
  return redis.call('ZADD', key, string.format('%.17g', cur + amount + (${WEEK_TIE_SCALE} - now) / ${WEEK_TIE_SCALE}), id)
end
`;

/**
 * 적립: 지갑 상한(사실상 없음) 안에서, 횟수 규칙이 남은 항목(헌화 등 — dailyMax가 숫자)이면 그 하루 최대 안에서 더하고
 * 모은 포인트(lifetime)와 포인트 랭킹을 같이 올린다. 개편 전 계정의 모은 포인트는 지금 잔액에서 시작한다.
 * 경제 통계(econ:{날짜})의 earn:{source}와 그 주에 모은 포인트(주간 랭킹, c.week)도 함께 올린다.
 * 11/19 놀아서 버는 항목은 한도가 없어(dailyMax = nil) 오늘 적립 해시의 항목 칸을 읽지도 쓰지도 않는다 (적립마다 명령 2개 줄었다).
 * 하루 전체 한도와 1위 혜택 레이스 몫(`_r:{항목}`)도 없앴다. 오늘 모은 포인트(`_total`)만 센다.
 * MemoryAccounts.credit과 같은 규칙. c = { acct, earn, rank, econ, week, id, balanceCap, ttl, now, outsideTotal?, earnTtlSet? }
 */
const CREDIT_FN = `${WEEK_FN}
-- Upstash는 스크립트 안 redis.call도 하나씩 과금한다 → 같은 해시는 HMGET 한 번으로 읽고, 이미 아는 값은 다시 읽지 않는다.
-- 부른 쪽이 쓰라고 c.points(잔액)·c.lifetime(모은 포인트, 기록 없으면 nil)·c.total(오늘 _total, 더했을 때만)을 적립 뒤 값으로 남긴다.
-- c.earnTtlSet: 부른 쪽이 이미 c.earn 만료를 걸었으면 다시 걸지 않는다
local function credit(c, source, points, dailyMax)
  local got = 0
  if dailyMax then got = tonumber(redis.call('HGET', c.earn, source) or '0') end
  local a = redis.call('HMGET', c.acct, 'points', 'lifetime')
  local bal = tonumber(a[1] or '0')
  c.points = bal
  c.lifetime = tonumber(a[2] or '')
  local amount = math.min(points, c.balanceCap - bal)
  if dailyMax then amount = math.min(amount, dailyMax - got) end
  if amount <= 0 then return 0 end
  -- 만료는 그 칸이 처음 생길 때만 건다 (더한 뒤 값 == 더한 값). 키가 처음 생길 때는 늘 칸도 처음이라 만료가 빠지지 않는다
  local first = false
  if dailyMax then first = redis.call('HINCRBY', c.earn, source, amount) == amount end
  -- c.outsideTotal: 오늘 모은 포인트(_total)에 더하지 않는다 (접속 보너스)
  if not c.outsideTotal then
    c.total = redis.call('HINCRBY', c.earn, '_total', amount)
    first = first or c.total == amount
  end
  if first and not c.earnTtlSet then redis.call('EXPIRE', c.earn, c.ttl) end
  c.points = redis.call('HINCRBY', c.acct, 'points', amount)
  -- 개편 전 계정: 모은 포인트가 없으면 지금 잔액에서 시작 (예전 HSETNX와 같다 — 위에서 없음을 확인했다)
  if not a[2] then redis.call('HSET', c.acct, 'lifetime', bal) end
  c.lifetime = redis.call('HINCRBY', c.acct, 'lifetime', amount)
  redis.call('ZADD', c.rank, c.lifetime, c.id)
  if weekAdd(c.week, c.id, amount, c.now) == 1 or not c.now then redis.call('EXPIRE', c.week, ${WEEK_RANK_TTL_SEC}) end
  if redis.call('HINCRBY', c.econ, 'earn:' .. source, amount) == amount then redis.call('EXPIRE', c.econ, ${ECON_TTL_SEC}) end
  return amount
end
`;

/** 가방에서 1개 꺼내기. 없으면 false */
const TAKE_FN = `
local function take(inv, item)
  if tonumber(redis.call('HGET', inv, item) or '0') < 1 then return false end
  if redis.call('HINCRBY', inv, item, -1) <= 0 then redis.call('HDEL', inv, item) end
  return true
end
`;

/**
 * 캐릭터 꾸미기 착용 도우미. look = HASH 부위 → `${itemId}|${만료 ms}`, stash = HASH itemId → 만료 ms.
 *  - prune: 만료된 착용품·벗어 둔 꾸미기를 지운다
 *  - puton: 그 부위에 입힌다. 입던 것은 stash로 (같은 아이템이면 새 것이 대신하므로 버린다),
 *    입는 아이템은 stash에서 지운다 → 한 아이템은 look과 stash 중 한 곳에만 있다. MemoryAccounts.putOn과 같은 규칙
 */
const LOOK_FN = `
local function prune(look, stash, now)
  local l = redis.call('HGETALL', look)
  for i = 1, #l, 2 do
    local untilMs = tonumber(string.match(l[i + 1], '|(.+)$') or '0')
    if not untilMs or untilMs <= now then redis.call('HDEL', look, l[i]) end
  end
  local s = redis.call('HGETALL', stash)
  for i = 1, #s, 2 do
    if (tonumber(s[i + 1]) or 0) <= now then redis.call('HDEL', stash, s[i]) end
  end
end
local function puton(look, stash, slot, item, untilMs)
  local old = redis.call('HGET', look, slot)
  if old then
    local oldItem, oldUntil = string.match(old, '^([^|]+)|(.+)$')
    if oldItem and oldItem ~= item then redis.call('HSET', stash, oldItem, oldUntil) end
  end
  redis.call('HDEL', stash, item)
  redis.call('HSET', look, slot, item .. '|' .. untilMs)
end
`;

// KEYS: acct, earn, rank, econ, week  ARGV: id, source, points, dailyMax('' = 한도 없음), balanceCap, ttl, now,
//   [11/18 오늘의 할 일 진행 칸(lib/retain todoField) — 있으면 같은 스크립트에서 1 올리고 {적립, 진행}을 돌려준다. 칸이 처음 생기면 만료도]
const EARN_LUA = `${CREDIT_FN}
local q = nil
if ARGV[8] and ARGV[8] ~= '' then
  q = redis.call('HINCRBY', KEYS[2], ARGV[8], 1)
  if q == 1 then redis.call('EXPIRE', KEYS[2], ARGV[6]) end
end
local c = { acct = KEYS[1], earn = KEYS[2], rank = KEYS[3], econ = KEYS[4], week = KEYS[5], id = ARGV[1], balanceCap = tonumber(ARGV[5]), ttl = ARGV[6], now = tonumber(ARGV[7]) }
local got = credit(c, ARGV[2], tonumber(ARGV[3]), tonumber(ARGV[4]))
if q then return {got, q} end
return got
`;

// ── 11/18 둘째 날 다시 오게 (lib/retain.ts) — 받기는 모두 원자적으로 한 번. 11/19 포인트 없음 (가방·영구 꾸미기만, 사냥 가방 몫은 서버가 따로) ──

// 새 이웃 꾸러미 받기 (11/19 밀린 것까지 한꺼번에): 받은 수가 expect와 다르면 {-2, 받은 수}, 받으면 {1}.
// 기간제 꾸미기는 입고 있으면 그 자리를 until까지(더 길면 그대로), 아니면 벗어 둔 꾸미기(stash)에 until까지 (MemoryAccounts.claimGiftPath와 같은 규칙)
// KEYS: acct, inv, look, stash
// ARGV: day, expect, count, until, pend('' = 사냥 가방 몫 없음, 아니면 꾸러미 번호들 쉼표), 꾸미기 수 w, (item, slot) × w, (itemId, count)...
const PATH_LUA = `
local got = tonumber(redis.call('HGET', KEYS[1], 'gp') or '0') or 0
if got ~= tonumber(ARGV[2]) then return {-2, got} end
redis.call('HSET', KEYS[1], 'gp', got + tonumber(ARGV[3]), 'gpDay', ARGV[1])
if ARGV[5] ~= '' then redis.call('HSET', KEYS[1], 'gpPot', ARGV[5]) end
local untilMs = tonumber(ARGV[4])
local w = tonumber(ARGV[6])
for j = 0, w - 1 do
  local item = ARGV[7 + j * 2]
  local slot = ARGV[8 + j * 2]
  local cur = redis.call('HGET', KEYS[3], slot)
  local ci, cu = nil, nil
  if cur then ci, cu = string.match(cur, '^([^|]+)|(.*)$') end
  if ci == item then
    if (tonumber(cu) or 0) < untilMs then redis.call('HSET', KEYS[3], slot, item .. '|' .. ARGV[4]) end
  else
    local had = tonumber(redis.call('HGET', KEYS[4], item) or '0') or 0
    if had < untilMs then redis.call('HSET', KEYS[4], item, ARGV[4]) end
  end
end
for i = 7 + w * 2, #ARGV, 2 do redis.call('HINCRBY', KEYS[2], ARGV[i], tonumber(ARGV[i + 1])) end
return {1, 0}
`;

// 첫 걸음 미션 한 칸 (비트 ARGV[1]). 큰 선물까지 받았으면 {-1}, 아니면 {새 마스크, 이번에 처음 켰으면 1}
// KEYS: acct
const FIRST_STEP_LUA = `
local a = redis.call('HMGET', KEYS[1], 'fs', 'fsDone')
if a[2] then return {-1, 0} end
local m = tonumber(a[1] or '0') or 0
local b = tonumber(ARGV[1])
if math.floor(m / b) % 2 == 1 then return {m, 0} end
redis.call('HSET', KEYS[1], 'fs', m + b)
return {m + b, 1}
`;

// 첫 걸음 큰 선물: 이미 받았으면 -1, 미션(ARGV[1] 마스크)을 다 안 했으면 -2, 받으면 1
// KEYS: acct, inv  ARGV: all, itemId, count
const FIRST_CLAIM_LUA = `
local a = redis.call('HMGET', KEYS[1], 'fs', 'fsDone')
if a[2] then return -1 end
-- 11/29 지금 칸(ARGV[1]) 비트가 모두 켜졌는지만 본다 — 뺀 칸(별자리 512)이 켜진 옛 계정도 받게 (같다(==)로 보면 영영 「아직」)
local m = tonumber(a[1] or '0') or 0
local all = tonumber(ARGV[1])
local b = 1
while b <= all do
  if math.floor(all / b) % 2 == 1 and math.floor(m / b) % 2 == 0 then return -2 end
  b = b * 2
end
redis.call('HSET', KEYS[1], 'fsDone', '1')
redis.call('HINCRBY', KEYS[2], ARGV[2], tonumber(ARGV[3]))
return 1
`;

// 오늘의 할 일 받기: ARGV[1] 0..2 = 그 칸(진행 칸 ARGV[2]가 ARGV[3] 이상), 3 = 셋 다(0..2 비트가 모두 있을 때 — 도장 +1).
// 이미 받았으면 -1, 아직이면 -2, 받으면 1. 받은 비트는 오늘 적립 해시 _qc
// KEYS: acct, earn  ARGV: which, field, need, ttl
const TODO_LUA = `
local bits = {1, 2, 4, ${TODO_BONUS_BIT}}
local w = tonumber(ARGV[1])
local b = bits[w + 1]
local e = redis.call('HMGET', KEYS[2], '${TODO_CLAIM_FIELD}', ARGV[2])
local mask = tonumber(e[1] or '0') or 0
if math.floor(mask / b) % 2 == 1 then return -1 end
if w == 3 then
  if mask % 8 ~= 7 then return -2 end
elseif (tonumber(e[2] or '0') or 0) < tonumber(ARGV[3]) then
  return -2
end
redis.call('HSET', KEYS[2], '${TODO_CLAIM_FIELD}', mask + b)
redis.call('EXPIRE', KEYS[2], ARGV[4])
if w == 3 then return redis.call('HINCRBY', KEYS[1], 'todoStamps', 1) end
return 1
`;

// 머무르기: 직전 지급 후 gap이 지났을 때만 (아니면 -1). 같은 화면(sid)의 연달은 기록이면 흐른 시간만큼 몰아서
// (lib/store/types.ts presenceCatchup과 같은 규칙: 창 window 안·10분(tick) 단위·slack 여유·최대 maxTicks, 다음 기준 = 센 만큼만 앞으로)
// KEYS: acct, earn, rank, econ, week, rankStay  ARGV: id, now, gap, points(기록 1번 값, 이벤트 배수까지), balanceCap, ttl, sid, tick, slack, maxTicks, window
const PRESENCE_LUA = `${CREDIT_FN}
local now = tonumber(ARGV[2])
local pv = redis.call('HMGET', KEYS[1], 'presenceAt', 'presenceSid')
local last = tonumber(pv[1] or '0') or 0
local elapsed = now - last
if elapsed < tonumber(ARGV[3]) then return -1 end
local sid = ARGV[7]
local ticks = 1
local nextAt = now
if sid ~= '' and pv[2] == sid and last > 0 and elapsed <= tonumber(ARGV[11]) then
  local tick = tonumber(ARGV[8])
  ticks = math.max(1, math.min(tonumber(ARGV[10]), math.floor((elapsed + tonumber(ARGV[9])) / tick)))
  nextAt = math.min(now, last + ticks * tick)
end
if sid ~= '' then
  redis.call('HSET', KEYS[1], 'presenceAt', tostring(nextAt), 'presenceSid', sid)
else
  redis.call('HSET', KEYS[1], 'presenceAt', tostring(nextAt))
  redis.call('HDEL', KEYS[1], 'presenceSid')
end
-- 10번: 머문 기록은 포인트 한도와 상관없이 센다 (출석 도장 조건)
local stay = redis.call('HINCRBY', KEYS[2], '_stay', ticks)
-- 총 접속 시간: 센 기록 수 × 기록 길이(분)를 계정 해시 stayMin과 접속 시간 랭킹에 (lib/stayTime.ts)
redis.call('ZADD', KEYS[6], redis.call('HINCRBY', KEYS[1], 'stayMin', ticks * math.floor(tonumber(ARGV[8]) / 60000)), ARGV[1])
redis.call('EXPIRE', KEYS[2], ARGV[6])
local c = { acct = KEYS[1], earn = KEYS[2], rank = KEYS[3], econ = KEYS[4], week = KEYS[5], id = ARGV[1], balanceCap = tonumber(ARGV[5]), ttl = ARGV[6], now = now, earnTtlSet = true }
local amount = credit(c, 'presence', tonumber(ARGV[4]) * ticks)
-- 화면이 바로 쓸 값도 같이 (머무르기 응답이 계정 전체를 다시 읽지 않게): 적립, 센 기록 수, 잔액, 모은 포인트, 오늘 쌓은 포인트, 오늘 머문 기록 수.
-- 적립(credit)이 읽고 쓴 값을 그대로 쓴다 (다시 읽지 않는다)
local points = tonumber(c.points) or 0
-- 지갑이 가득 차 0P면 _total을 더하지 않았으니 그때만 읽는다
local total = c.total or tonumber(redis.call('HGET', KEYS[2], '_total') or '0')
return { amount, ticks, points, tonumber(c.lifetime) or points, tonumber(total) or 0, tonumber(stay) or 0 }
`;

// 접속 시간 보너스: 오늘 머문 기록(_stay)으로 열린 구간 중 안 받은 구간(_bonus 다음부터)을 한 번에. 없으면 -1.
// 받은 구간 수를 먼저 올리므로 동시에 눌러도 한 번만 나간다. lib/stayBonus.ts·MemoryAccounts.claimStayBonus와 같은 규칙.
// 11/19 하루 구간 상한을 없앴다: n번째를 넘는 구간은 마지막 값으로 (stayBonusAt)
// KEYS: acct, earn, rank, econ, week  ARGV: id, every(기록 수/구간), balanceCap, ttl, now, 구간 수 n, 구간별 보너스 n개(이벤트 배수까지)
const STAY_BONUS_LUA = `${CREDIT_FN}
local n = tonumber(ARGV[6])
local tiers = math.floor(tonumber(redis.call('HGET', KEYS[2], '_stay') or '0') / tonumber(ARGV[2]))
local claimed = tonumber(redis.call('HGET', KEYS[2], '_bonus') or '0')
if tiers <= claimed then return {-1, 0} end
local sum = 0
for i = claimed + 1, tiers do sum = sum + tonumber(ARGV[6 + math.min(i, n)]) end
redis.call('HSET', KEYS[2], '_bonus', tiers)
redis.call('EXPIRE', KEYS[2], ARGV[4])
local c = { acct = KEYS[1], earn = KEYS[2], rank = KEYS[3], econ = KEYS[4], week = KEYS[5], id = ARGV[1], balanceCap = tonumber(ARGV[3]), ttl = ARGV[4], outsideTotal = true, earnTtlSet = true, now = tonumber(ARGV[5]) }
return { credit(c, 'stayBonus', sum), tiers - claimed }
`;

// 입장 기록: 이름·색·몸 모양·처음 입장 시각은 계정에 값이 없을 때만 저장한다
// KEYS: acct  ARGV: name, color, body, now
const ENTER_LUA = `
if ARGV[1] ~= '' then redis.call('HSETNX', KEYS[1], 'name', ARGV[1]) end
if ARGV[2] ~= '' then redis.call('HSETNX', KEYS[1], 'color', ARGV[2]) end
if ARGV[3] ~= '' then redis.call('HSETNX', KEYS[1], 'body', ARGV[3]) end
return redis.call('HSETNX', KEYS[1], 'createdAt', ARGV[4])
`;

// 10번: 달력 개편 전 출석을 도장으로 옮긴다 (한 번만). 읽은 뒤 마지막 출석일이 바뀌었으면(그 사이 도장) 0 → 다시 읽어 시도.
// KEYS: acct, cal(달)... ARGV: lastAttend(''=없음), ttl, 그다음 KEYS[i+1]마다 그 달의 DD 목록을 쉼표로
const CAL_INIT_LUA = `
if redis.call('HEXISTS', KEYS[1], 'calInit') == 1 then return 1 end
if (redis.call('HGET', KEYS[1], 'lastAttend') or '') ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'calInit', '1')
for i = 2, #KEYS do
  for dd in string.gmatch(ARGV[i + 1], '[^,]+') do redis.call('HSETNX', KEYS[i], dd, '0') end
  redis.call('EXPIRE', KEYS[i], ARGV[2])
end
return 1
`;

// 10번 출석 달력 오늘 칸 받기. {-1}(오늘 이미 받음) | {-2, 머문 기록 수} | {1, 출석, 7일 연속, 한 달 개근, 연속 일수}
// 달력 보상은 항목 하루 최대·지갑 상한만 본다 — MemoryAccounts.claimAttend와 같은 규칙
// KEYS: acct, earn, attendIp, rank, econ, week, cal
// ARGV: id, day, yesterday, perIp, ttl, attendPts, attendMax, streakPts, streakMax, monthlyPts, monthlyMax, balanceCap, needTicks, dd, monthDays, calTtl, now
const CLAIM_LUA = `${CREDIT_FN}
local last = redis.call('HGET', KEYS[1], 'lastAttend')
if last == ARGV[2] then
  redis.call('HSETNX', KEYS[7], ARGV[14], '0')
  redis.call('EXPIRE', KEYS[7], ARGV[16])
  return {-1, 0, 0, 0, 0}
end
local ticks = tonumber(redis.call('HGET', KEYS[2], '_stay') or '0')
if ticks < tonumber(ARGV[13]) then return {-2, ticks, 0, 0, 0} end
local streak = 1
if last == ARGV[3] then streak = tonumber(redis.call('HGET', KEYS[1], 'streak') or '0') + 1 end
redis.call('HSET', KEYS[1], 'lastAttend', ARGV[2], 'streak', streak)
-- 11/18 같은 IP에서 포인트 받는 계정 수 한도는 없앴다 (KEYS[3]·ARGV[4]는 자리만 남는다)
local paid = true
local c = { acct = KEYS[1], earn = KEYS[2], rank = KEYS[4], econ = KEYS[5], week = KEYS[6], id = ARGV[1], balanceCap = tonumber(ARGV[12]), ttl = ARGV[5], now = tonumber(ARGV[17]) }
local a, s, m = 0, 0, 0
if paid then
  a = credit(c, 'attend', tonumber(ARGV[6]), tonumber(ARGV[7]))
  if streak % 7 == 0 then s = credit(c, 'streak', tonumber(ARGV[8]), tonumber(ARGV[9])) end
end
redis.call('HSET', KEYS[7], ARGV[14], a + s)
if paid and redis.call('HEXISTS', KEYS[7], '_month') == 0 then
  local n = 0
  for _, f in ipairs(redis.call('HKEYS', KEYS[7])) do
    if string.sub(f, 1, 1) ~= '_' then n = n + 1 end
  end
  if n >= tonumber(ARGV[15]) then
    m = credit(c, 'monthly', tonumber(ARGV[10]), tonumber(ARGV[11]))
    redis.call('HSET', KEYS[7], '_month', m)
  end
end
redis.call('EXPIRE', KEYS[7], ARGV[16])
return {1, a, s, m, streak}
`;

// 출석 구간 코디 보상 (그달 구간마다 한 번). 달력 해시의 `_r{구간 일수}` = 받은 꾸미기 id (도장 수를 셀 때 `_` 필드는 빠진다).
// 꾸미기: 입고 있으면 그 자리(look), 아니면 벗어 둔 꾸미기(stash)의 만료 시각을 늘린다 — lib/store/gifts.ts GIFT_CLAIM_LUA,
// MemoryAccounts.grantAttendTier, lib/attendTiers.ts tierUntil과 같은 규칙. 'perm'이면 영구 소장
// KEYS: cal, look, stash  ARGV: field, tierDays, itemId, slot, 기간 ms|'perm', now, 영구 만료 ms, calTtl  → 1 줌 | 0 이미 받음·도장 모자람
const TIER_LUA = `
if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 1 then return 0 end
local n = 0
for _, f in ipairs(redis.call('HKEYS', KEYS[1])) do
  if string.sub(f, 1, 1) ~= '_' then n = n + 1 end
end
if n < tonumber(ARGV[2]) then return 0 end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[3])
redis.call('EXPIRE', KEYS[1], ARGV[8])
local id, slot, now, perm = ARGV[3], ARGV[4], tonumber(ARGV[6]), tonumber(ARGV[7])
local cur = redis.call('HGET', KEYS[2], slot)
local curItem, curUntil = nil, 0
if cur then
  local ci, cu = string.match(cur, '^([^|]+)|(.+)$')
  curItem, curUntil = ci, tonumber(cu) or 0
end
local wearing = curItem == id and curUntil > now
local had = curUntil
if not wearing then
  had = tonumber(redis.call('HGET', KEYS[3], id) or '0')
  if had <= now then had = 0 end
end
local u = perm
if ARGV[5] ~= 'perm' then u = math.min(perm, math.max(had, now) + tonumber(ARGV[5])) end
if u > had then
  if wearing then redis.call('HSET', KEYS[2], slot, id .. '|' .. u) else redis.call('HSET', KEYS[3], id, u) end
end
return 1
`;

// 주간 랭킹 1위 보상 (mark = `${주}:${랭킹}`마다 한 번). 지급 표시 HSETNX가 먼저라 동시에 불려도 한 번만 준다.
// 꾸미기: 입고 있으면 그 자리, 아니면 벗어 둔 꾸미기의 만료 시각을 until로 늘린다 (이미 더 길면 그대로 — 연속 1위면 이어진다).
// 포인트: 지갑에만 (지갑 상한, 모은 포인트·전체/주간 포인트 랭킹엔 넣지 않는다), 경제 통계 earn:champ, 들어간 양은 champ:wallet에. MemoryAccounts.grantChamp와 같은 규칙
// 전용 모자는 늘 지금 자격에 맞는 것 하나만: 다른 전용 꾸미기(ARGV[9..])는 가방·벗어 둔 꾸미기·착용 칸에서 거두고,
// 그걸 입고 있었으면 새 모자를 그 칸에 입힌다
// KEYS: paid(champ:paid), acct, look, stash, wallet(champ:wallet), econ, inv  ARGV: mark, 계정, itemId, slot, until, points, balanceCap, now, 다른 전용 꾸미기 id...  → 1 줌 | 0 이미 줌
const CHAMP_LUA = `
if redis.call('HSETNX', KEYS[1], ARGV[1], ARGV[2]) == 0 then return 0 end
local id, slot, target, now = ARGV[3], ARGV[4], tonumber(ARGV[5]), tonumber(ARGV[8])
local others = {}
for i = 9, #ARGV do
  if ARGV[i] ~= id then
    others[ARGV[i]] = true
    redis.call('HDEL', KEYS[7], ARGV[i])
    redis.call('HDEL', KEYS[4], ARGV[i])
  end
end
local cur = redis.call('HGET', KEYS[3], slot)
local curItem, curUntil = nil, 0
if cur then
  local ci, cu = string.match(cur, '^([^|]+)|(.+)$')
  curItem, curUntil = ci, tonumber(cu) or 0
end
local swapIn = curItem ~= nil and others[curItem] == true
local wearing = curItem == id and curUntil > now
local had = curUntil
if not wearing then
  had = tonumber(redis.call('HGET', KEYS[4], id) or '0')
  if had <= now then had = 0 end
end
if swapIn then
  redis.call('HSET', KEYS[3], slot, id .. '|' .. math.max(target, had))
  redis.call('HDEL', KEYS[4], id)
elseif target > had then
  if wearing then redis.call('HSET', KEYS[3], slot, id .. '|' .. target) else redis.call('HSET', KEYS[4], id, target) end
end
local pts = tonumber(ARGV[6])
local got = 0
if pts > 0 then
  local before = tonumber(redis.call('HGET', KEYS[2], 'points') or '0')
  local bal = math.min(tonumber(ARGV[7]), before + pts)
  if bal > before then
    got = bal - before
    redis.call('HSET', KEYS[2], 'points', bal)
    -- 지갑에만: 모은 포인트는 그대로 (개편 전 계정은 지금 잔액에서 시작하도록 먼저 고정)
    redis.call('HSETNX', KEYS[2], 'lifetime', before)
    redis.call('HINCRBY', KEYS[6], 'earn:champ', got)
    redis.call('EXPIRE', KEYS[6], ${ECON_TTL_SEC})
  end
end
redis.call('HSET', KEYS[5], ARGV[1], got)
return 1
`;

// 11/20 지갑 전용 지급 (회장님 독대 — lib/chairman). 꾸미기: 입고 있으면 그 자리, 아니면 벗어 둔 꾸미기의 만료를 until로 늘린다 (이미 더 길면 그대로).
// 포인트: 지갑에만 (지갑 상한, 모은 포인트·전체/주간 포인트 랭킹엔 넣지 않는다), 경제 통계 ARGV[3]. MemoryAccounts.walletGrant와 같은 규칙
// KEYS: acct, econ, look, stash  ARGV: points, balanceCap, stat, now, (itemId, slot, until)... → 지갑에 들어간 포인트
export const WALLET_GRANT_LUA = `
local now = tonumber(ARGV[4])
for i = 5, #ARGV, 3 do
  local id, slot, target = ARGV[i], ARGV[i + 1], tonumber(ARGV[i + 2])
  local cur = redis.call('HGET', KEYS[3], slot)
  local wearing, had = false, 0
  if cur then
    local ci, cu = string.match(cur, '^([^|]+)|(.+)$')
    if ci == id and (tonumber(cu) or 0) > now then wearing, had = true, tonumber(cu) end
  end
  if not wearing then
    had = tonumber(redis.call('HGET', KEYS[4], id) or '0')
  end
  if target > had then
    if wearing then redis.call('HSET', KEYS[3], slot, id .. '|' .. target) else redis.call('HSET', KEYS[4], id, target) end
  end
end
local pts = tonumber(ARGV[1])
if pts <= 0 then return 0 end
local before = tonumber(redis.call('HGET', KEYS[1], 'points') or '0')
local bal = math.min(tonumber(ARGV[2]), before + pts)
if bal <= before then return 0 end
redis.call('HSET', KEYS[1], 'points', bal)
redis.call('HSETNX', KEYS[1], 'lifetime', before)
redis.call('HINCRBY', KEYS[2], ARGV[3], bal - before)
redis.call('EXPIRE', KEYS[2], ${ECON_TTL_SEC})
return bal - before
`;

// 전용 꾸미기 거두기 (시험 해제): 가방·벗어 둔 꾸미기에서 지우고, 착용 칸에 있으면 벗긴다
// KEYS: inv, stash, look  ARGV: itemId...
const REVOKE_CHAMP_LUA = `
local drop = {}
for i = 1, #ARGV do
  drop[ARGV[i]] = true
  redis.call('HDEL', KEYS[1], ARGV[i])
  redis.call('HDEL', KEYS[2], ARGV[i])
end
local l = redis.call('HGETALL', KEYS[3])
for i = 1, #l, 2 do
  local item = string.match(l[i + 1], '^([^|]+)|')
  if item and drop[item] then redis.call('HDEL', KEYS[3], l[i]) end
end
return 1
`;

// 구매. unique('1')면 가방에 있거나 지금 착용 중이거나 벗어 둔 것(만료 전)이 있을 때 -1. 잔액 부족은 0
// KEYS: acct, inv, look, econ, stash  ARGV: itemId, price, unique, now
const BUY_LUA = `
if ARGV[3] == '1' then
  if tonumber(redis.call('HGET', KEYS[2], ARGV[1]) or '0') > 0 then return -1 end
  if tonumber(redis.call('HGET', KEYS[5], ARGV[1]) or '0') > tonumber(ARGV[4]) then return -1 end
  for _, v in ipairs(redis.call('HVALS', KEYS[3])) do
    local item, untilMs = string.match(v, '^([^|]+)|(.+)$')
    if item == ARGV[1] and tonumber(untilMs) > tonumber(ARGV[4]) then return -1 end
  end
end
local price = tonumber(ARGV[2])
if tonumber(redis.call('HGET', KEYS[1], 'points') or '0') < price then return 0 end
redis.call('HINCRBY', KEYS[1], 'points', -price)
redis.call('HINCRBY', KEYS[2], ARGV[1], 1)
redis.call('HINCRBY', KEYS[4], 'spend:shop', price)
redis.call('EXPIRE', KEYS[4], ${ECON_TTL_SEC})
return 1
`;

// 11/15 기간 이용권 넣기 (야근 빌딩 상자 꾸미기): 입고 있으면 그 자리, 아니면 벗어 둔 꾸미기의 만료 시각을 늘린다 (GIFT_CLAIM_LUA와 같은 규칙).
// 이미 영구면 -1 (그대로)
// KEYS: look, stash  ARGV: itemId, slot, ms, now, 영구 만료 ms
const GRANT_TERM_LUA = `
local cur = redis.call('HGET', KEYS[1], ARGV[2])
local curItem, curUntil = nil, 0
if cur then
  local ci, cu = string.match(cur, '^([^|]+)|(.+)$')
  curItem, curUntil = ci, tonumber(cu) or 0
end
local now, perm = tonumber(ARGV[4]), tonumber(ARGV[5])
local wearing = curItem == ARGV[1] and curUntil > now
local had = curUntil
if not wearing then had = tonumber(redis.call('HGET', KEYS[2], ARGV[1]) or '0') end
if had >= perm then return -1 end
local u = math.min(perm, math.max(had, now) + tonumber(ARGV[3]))
if wearing then redis.call('HSET', KEYS[1], ARGV[2], ARGV[1] .. '|' .. u) else redis.call('HSET', KEYS[2], ARGV[1], u) end
return 1
`;

// 돌려주기: 잔액만 (지갑 상한에서 잘림), 모은 포인트·랭킹은 그대로
// KEYS: acct, ledger, econ  ARGV: amount, balanceCap, entryJson
const REFUND_LUA = `
local before = tonumber(redis.call('HGET', KEYS[1], 'points') or '0')
redis.call('HSETNX', KEYS[1], 'lifetime', before)
local bal = math.min(tonumber(ARGV[2]), before + tonumber(ARGV[1]))
redis.call('HSET', KEYS[1], 'points', bal)
redis.call('LPUSH', KEYS[2], ARGV[3])
redis.call('LTRIM', KEYS[2], 0, 99)
redis.call('HINCRBY', KEYS[3], 'refund', bal - before)
redis.call('EXPIRE', KEYS[3], ${ECON_TTL_SEC})
return bal
`;

// 11/22 꾸미기 되팔기: KEYS acct, look, stash, ledger, econ, bought  ARGV item, permUntil, amount, walletMax, entry
// → -2 입는 중 | -1 영구로 벗어 둔 게 없음 | -3 산 기록 없음(선물·보상) | 새 잔액. 팔면 산 기록도 지운다
const SELL_LUA = `
for _, v in ipairs(redis.call('HVALS', KEYS[2])) do
  if string.sub(v, 1, #ARGV[1] + 1) == ARGV[1] .. '|' then return -2 end
end
if tonumber(redis.call('HGET', KEYS[3], ARGV[1]) or '0') < tonumber(ARGV[2]) then return -1 end
if redis.call('SISMEMBER', KEYS[6], ARGV[1]) == 0 then return -3 end
redis.call('HDEL', KEYS[3], ARGV[1])
redis.call('SREM', KEYS[6], ARGV[1])
local before = tonumber(redis.call('HGET', KEYS[1], 'points') or '0')
redis.call('HSETNX', KEYS[1], 'lifetime', before)
local bal = math.min(tonumber(ARGV[4]), before + tonumber(ARGV[3]))
redis.call('HSET', KEYS[1], 'points', bal)
redis.call('LPUSH', KEYS[4], ARGV[5])
redis.call('LTRIM', KEYS[4], 0, 99)
redis.call('HINCRBY', KEYS[5], 'resell', bal - before)
redis.call('EXPIRE', KEYS[5], ${ECON_TTL_SEC})
return bal
`;

// 11/22 되팔기 전부터 가진 꾸미기의 산 기록 채우기 (계정마다 한 번): KEYS acct, bought  ARGV 산 것으로 칠 꾸미기 id들 → 1 채움 | 0 이미 채움·계정 없음
const FILL_BOUGHT_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 or redis.call('HEXISTS', KEYS[1], 'boughtFill') == 1 then return 0 end
if #ARGV > 0 then redis.call('SADD', KEYS[2], unpack(ARGV)) end
redis.call('HSET', KEYS[1], 'boughtFill', '1')
return 1
`;

// 11/22 옷(back)·등(pack) 칸 나눔: 예전 back 칸에 입혀 둔 등 꾸미기를 pack 칸으로 옮긴다 (pack 칸이 비어 있을 때만)
// KEYS look  ARGV from, to → 1 옮김 | 0
// 11/22 옷(back) 칸에 남은 등 꾸미기를 등(pack) 칸으로. 등 칸이 이미 차 있으면 벗어 둔 꾸미기(stash)로 (남은 시간 그대로, 더 긴 쪽)
// KEYS: look, stash  ARGV: from, to
/** 옮기는 칸 (예전 칸 → 새 칸): 11/22 옷 → 등, 12/5 오라 → 레이스 오라 */
const MOVED_SLOTS: readonly (readonly [string, CosmeticSlot])[] = [
  ["back", "pack"],
  ["aura", "raceAura"],
];
const SLOT_MOVE_LUA = `
local v = redis.call('HGET', KEYS[1], ARGV[1])
if not v then return 0 end
redis.call('HDEL', KEYS[1], ARGV[1])
if redis.call('HEXISTS', KEYS[1], ARGV[2]) == 0 then
  redis.call('HSET', KEYS[1], ARGV[2], v)
  return 1
end
local item, untilMs = string.match(v, '^([^|]+)|(.+)$')
if item then
  local old = tonumber(redis.call('HGET', KEYS[2], item) or '0')
  if tonumber(untilMs) > old then redis.call('HSET', KEYS[2], item, untilMs) end
end
return 2
`;

// 포인트 쓰기 (다른 기능 공용). 모자라면 -1, 아니면 남은 잔액
// KEYS: acct, ledger, econ  ARGV: amount, entryJson, 통계 필드(spend:{분류})
const SPEND_LUA = `
local amount = tonumber(ARGV[1])
if tonumber(redis.call('HGET', KEYS[1], 'points') or '0') < amount then return -1 end
local left = redis.call('HINCRBY', KEYS[1], 'points', -amount)
redis.call('LPUSH', KEYS[2], ARGV[2])
redis.call('LTRIM', KEYS[2], 0, 99)
redis.call('HINCRBY', KEYS[3], ARGV[3], amount)
redis.call('EXPIRE', KEYS[3], ${ECON_TTL_SEC})
return left
`;

// KEYS: inv  ARGV: itemId
const CONSUME_LUA = `${TAKE_FN}
if take(KEYS[1], ARGV[1]) then return 1 end
return 0
`;

// 가방에서 꺼내 입기 (입던 것은 stash로)
// KEYS: inv, look, stash  ARGV: itemId, slot, until(지금 + 이용 기간), now, permUntil → 1 이용권을 써서 입음 | 2 이미 영구로 가짐(이용권은 그대로, 영구로 입음) | 0 이용권 없음
// 11/22 이미 영구로 가진 꾸미기면 이용권을 쓰지 않고 영구 그대로 입힌다 (예전엔 이용권으로 덮어써 영구가 24시간짜리가 됐다)
// 11/22 기간제로 가진 꾸미기(입었든 벗어 뒀든)면 남은 기간에 이용 기간을 더한다 (관리자 기간 선물과 같은 규칙 — 기간이 줄지 않는다)
const EQUIP_LUA = `${TAKE_FN}${LOOK_FN}
prune(KEYS[2], KEYS[3], tonumber(ARGV[4]))
local perm = tonumber(ARGV[5])
local cur = redis.call('HGET', KEYS[2], ARGV[2])
if cur then
  local ci, cu = string.match(cur, '^([^|]+)|(.+)$')
  if ci == ARGV[1] and (tonumber(cu) or 0) >= perm then return 2 end
end
local had = redis.call('HGET', KEYS[3], ARGV[1])
if had and (tonumber(had) or 0) >= perm then
  puton(KEYS[2], KEYS[3], ARGV[2], ARGV[1], had)
  return 2
end
if not take(KEYS[1], ARGV[1]) then return 0 end
local now, u = tonumber(ARGV[4]), tonumber(ARGV[3])
local left = tonumber(had or '0') or 0
if cur then
  local ci, cu = string.match(cur, '^([^|]+)|(.+)$')
  if ci == ARGV[1] then left = math.max(left, tonumber(cu) or 0) end
end
if left > now then u = math.min(perm, left + (u - now)) end
puton(KEYS[2], KEYS[3], ARGV[2], ARGV[1], string.format('%d', u))
return 1
`;

// 벗어 둔 꾸미기 다시 입기 (남은 시간 그대로, 입던 것은 stash로). stash에 없으면(만료 포함) 0
// KEYS: look, stash  ARGV: itemId, slot, now
const WEAR_LUA = `${LOOK_FN}
prune(KEYS[1], KEYS[2], tonumber(ARGV[3]))
local untilMs = redis.call('HGET', KEYS[2], ARGV[1])
if not untilMs then return 0 end
puton(KEYS[1], KEYS[2], ARGV[2], ARGV[1], untilMs)
return 1
`;

// 그 부위 벗기 (stash로, 남은 시간 그대로). 입은 게 없으면(만료 포함) 0
// KEYS: look, stash  ARGV: slot, now
const UNEQUIP_LUA = `${LOOK_FN}
prune(KEYS[1], KEYS[2], tonumber(ARGV[2]))
local cur = redis.call('HGET', KEYS[1], ARGV[1])
if not cur then return 0 end
local item, untilMs = string.match(cur, '^([^|]+)|(.+)$')
redis.call('HDEL', KEYS[1], ARGV[1])
if item then redis.call('HSET', KEYS[2], item, untilMs) end
return 1
`;

// 묘비 꾸미기는 ZSET(`${itemId}|${nonce}` → 만료 ms)으로 관리하고, 목록이 HGETALL 한 번으로 읽도록
// graves:meta의 `decor:{id}` 필드에 JSON을 다시 써 둔다 (아이템 id는 카탈로그의 [a-z_]라 손으로 만들어도 안전하다).
// KEYS: meta, inv, decor  ARGV: graveId, itemId, until, now, max, nonce
const DECOR_LUA = `${TAKE_FN}
if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 then return nil end
if not take(KEYS[2], ARGV[2]) then return '' end
redis.call('ZREMRANGEBYSCORE', KEYS[3], '-inf', ARGV[4])
while redis.call('ZCARD', KEYS[3]) >= tonumber(ARGV[5]) do redis.call('ZPOPMIN', KEYS[3]) end
redis.call('ZADD', KEYS[3], ARGV[3], ARGV[2] .. '|' .. ARGV[6])
local all = redis.call('ZRANGE', KEYS[3], 0, -1, 'WITHSCORES')
local parts = {}
for i = 1, #all, 2 do
  parts[#parts + 1] = '{"itemId":"' .. string.match(all[i], '^[^|]+') .. '","until":' .. all[i + 1] .. '}'
end
local json = '[' .. table.concat(parts, ',') .. ']'
redis.call('HSET', KEYS[1], '${DECOR}' .. ARGV[1], json)
return json
`;

// 유료 디자인 묘비 저장: 디자인권 차감과 묘비 저장(RedisStore.put과 같은 세 명령)을 한 번에
// KEYS: inv, meta, created, graveChannel  ARGV: itemId, graveId, json, createdAt, channel
const PUT_WITH_ITEM_LUA = `${TAKE_FN}
if ARGV[6] == '1' and redis.call('HEXISTS', KEYS[2], ARGV[2]) == 0 then return -1 end
if not take(KEYS[1], ARGV[1]) then return 0 end
redis.call('HSET', KEYS[2], ARGV[2], ARGV[3])
redis.call('ZADD', KEYS[3], ARGV[4], ARGV[2])
redis.call('HSET', KEYS[4], ARGV[2], ARGV[5])
return 1
`;

// 관리자 조정. 지갑만 바꾼다 (모은 포인트·포인트 랭킹엔 넣지 않는다 — 개편 전 계정은 지금 잔액에서 시작하도록 먼저 고정). 계정 해시가 없으면 -1
// KEYS: acct, econ  ARGV: delta, balanceCap
const ADJUST_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return -1 end
local before = tonumber(redis.call('HGET', KEYS[1], 'points') or '0')
local bal = math.max(0, math.min(tonumber(ARGV[2]), before + tonumber(ARGV[1])))
redis.call('HSET', KEYS[1], 'points', bal)
if bal > before then
  redis.call('HSETNX', KEYS[1], 'lifetime', before)
  redis.call('HINCRBY', KEYS[2], 'earn:admin', bal - before)
elseif bal < before then
  redis.call('HINCRBY', KEYS[2], 'spend:admin', before - bal)
end
redis.call('EXPIRE', KEYS[2], ${ECON_TTL_SEC})
return bal
`;

// 한 번짜리 랭킹 정리 (계정마다 한 번): 모은 포인트에서 amount를 빼고(0 아래로는 안 내려감) 전체 포인트 랭킹을 맞춘다 (0이면 랭킹에서 뺀다).
// 이미 한 계정이면 {-1, 0}. 계정 해시가 없으면 표시만 남기고 {0, 0}. 아니면 {뺀 앞, 뺀 뒤}
// KEYS: acct, rank, done(fix:{tag}:acct)  ARGV: id, amount
const UNRANK_LUA = `
if redis.call('HEXISTS', KEYS[3], ARGV[1]) == 1 then return {-1, 0} end
if redis.call('EXISTS', KEYS[1]) == 0 then
  redis.call('HSET', KEYS[3], ARGV[1], 0)
  return {0, 0}
end
local life = tonumber(redis.call('HGET', KEYS[1], 'lifetime') or '')
if not life then life = tonumber(redis.call('HGET', KEYS[1], 'points') or '0') or 0 end
local after = math.max(0, life - math.max(0, tonumber(ARGV[2])))
redis.call('HSET', KEYS[1], 'lifetime', after)
if redis.call('ZSCORE', KEYS[2], ARGV[1]) then
  if after > 0 then redis.call('ZADD', KEYS[2], after, ARGV[1]) else redis.call('ZREM', KEYS[2], ARGV[1]) end
end
redis.call('HSET', KEYS[3], ARGV[1], life - after)
return {life, after}
`;

// ── 닉네임 중복 금지: 이름 색인(names: 비교 키 → 계정 id) Lua 공용 함수 ──
// 점유자 계정 키는 TS가 먼저 읽어 KEYS로 넘기고(expected), Lua 안에서 그대로인지 다시 본다 → 바뀌었으면 -9(다시 읽고 시도)
const NAME_FNS = `
-- 마지막 접속 = seenAt·presenceAt·createdAt 중 가장 늦은 것 (0 = 기록 없음 → 휴면으로 보지 않는다)
local function dormant(acct, now, ms)
  local v = redis.call('HMGET', acct, 'seenAt', 'presenceAt', 'createdAt')
  local last = 0
  for i = 1, 3 do
    local n = tonumber(v[i] or '0') or 0
    if n > last then last = n end
  end
  return last > 0 and now - last > ms
end
-- id가 그 키를 가질 수 있나: 1 = 비었거나 내 것이거나 점유자가 휴면, 0 = 다른 계정이 쓰는 중, -9 = 점유자가 바뀜
local function canTake(names, key, id, expected, ownerAcct, now, ms)
  local owner = redis.call('HGET', names, key)
  if not owner or owner == id then return 1 end
  if owner ~= expected then return -9 end
  if dormant(ownerAcct, now, ms) then return 1 end
  return 0
end
-- id가 그 키를 차지한다: 내 옛 키는 풀고, 휴면 점유자에게서 가져오면 그 계정의 nameKey를 지운다
local function take(acct, names, key, id, ownerAcct)
  local old = redis.call('HGET', acct, 'nameKey')
  if old and old ~= key and redis.call('HGET', names, old) == id then redis.call('HDEL', names, old) end
  local owner = redis.call('HGET', names, key)
  if owner and owner ~= id and redis.call('HGET', ownerAcct, 'nameKey') == key then redis.call('HDEL', ownerAcct, 'nameKey') end
  redis.call('HSET', names, key, id)
  redis.call('HSET', acct, 'nameKey', key)
  redis.call('HDEL', acct, 'nameDup', 'renameRequired')
end
-- 12/12 닉네임 변경 이력: 이름이 실제로 바뀔 때만 한 줄 (최신 먼저 ${NAME_HIST_KEEP}개). from이 없으면(false) 칸을 빼고, adminName은 관리자일 때만
local function histPush(hist, at, from, to, by, adminName)
  if from == to then return end
  local e = {at = tonumber(at), to = to, by = by}
  if from then e['from'] = from end
  if adminName and adminName ~= '' then e['adminName'] = adminName end
  redis.call('LPUSH', hist, cjson.encode(e))
  redis.call('LTRIM', hist, 0, ${NAME_HIST_KEEP - 1})
end
`;

// 이름 등록 (이름이 없거나 휴면 재설정 중일 때). 1 = 등록(또는 이미 이 이름), 0 = 다른 계정이 씀, 2 = 이미 이름이 있음, -9 = 다시 시도
// KEYS: acct, names, ownerAcct, nameHist  ARGV: id, name, key, expected, now, dormantMs, onlyEmpty('1' = 휴면 재설정도 하지 않음)
// 12/12 이력: 이름이 없던 계정 = init, 휴면 뒤 다시 정함 = self
const CLAIM_NAME_LUA = `${NAME_FNS}
local old = redis.call('HGET', KEYS[1], 'name')
if old and (ARGV[7] == '1' or redis.call('HGET', KEYS[1], 'renameRequired') ~= '1') then
  if redis.call('HGET', KEYS[1], 'nameKey') == ARGV[3] then return 1 end
  return 2
end
local c = canTake(KEYS[2], ARGV[3], ARGV[1], ARGV[4], KEYS[3], tonumber(ARGV[5]), tonumber(ARGV[6]))
if c ~= 1 then return c end
take(KEYS[1], KEYS[2], ARGV[3], ARGV[1], KEYS[3])
redis.call('HSET', KEYS[1], 'name', ARGV[2], 'seenAt', ARGV[5])
histPush(KEYS[4], ARGV[5], old, ARGV[2], old and 'self' or 'init', '')
return 1
`;

// 입장·계정 확인: 휴면이면 재설정 표시 + 내 이름 색인 해제, 아니면(touch) 마지막 입장 시각. {휴면 재설정 중 1/0, 색인 채울 필요 1/0, 이름}
// KEYS: acct, names  ARGV: id, now, dormantMs, touch('1')
const VISIT_LUA = `${NAME_FNS}
local name = redis.call('HGET', KEYS[1], 'name')
local again = redis.call('HGET', KEYS[1], 'renameRequired') == '1'
if name and not again and dormant(KEYS[1], tonumber(ARGV[2]), tonumber(ARGV[3])) then
  again = true
  local old = redis.call('HGET', KEYS[1], 'nameKey')
  if old and redis.call('HGET', KEYS[2], old) == ARGV[1] then redis.call('HDEL', KEYS[2], old) end
  redis.call('HDEL', KEYS[1], 'nameKey', 'nameDup')
  redis.call('HSET', KEYS[1], 'renameRequired', '1')
end
if not again and ARGV[4] == '1' then redis.call('HSET', KEYS[1], 'seenAt', ARGV[2]) end
local need = 0
if name and not again and not redis.call('HGET', KEYS[1], 'nameKey') then need = 1 end
return { again and 1 or 0, need, name or '' }
`;

// 옛 계정 이름을 색인에 채운다. 1 = 채움(또는 이미 있음), 2 = 다른 계정이 차지 → nameDup 표시만, 3 = 그 사이 이름이 바뀜, -9 = 다시 시도
// KEYS: acct, names, ownerAcct  ARGV: id, name(읽은 이름), key, expected, now, dormantMs
const INDEX_NAME_LUA = `${NAME_FNS}
if redis.call('HGET', KEYS[1], 'name') ~= ARGV[2] or redis.call('HGET', KEYS[1], 'renameRequired') == '1' then return 3 end
if redis.call('HGET', KEYS[1], 'nameKey') then return 1 end
local c = canTake(KEYS[2], ARGV[3], ARGV[1], ARGV[4], KEYS[3], tonumber(ARGV[5]), tonumber(ARGV[6]))
if c == -9 then return -9 end
if c == 0 then redis.call('HSET', KEYS[1], 'nameDup', '1'); return 2 end
take(KEYS[1], KEYS[2], ARGV[3], ARGV[1], KEYS[3])
return 1
`;

// 닉네임 변경: 쿨다운 → 중복 → (두 번째부터) 비용 차감 → 이름 색인·이름·시각·횟수.
// {-2, 다음 가능 시각} | {-3, 0}(다른 계정이 쓰는 이름) | {-9, 0}(점유자가 바뀜, 다시 시도) | {-1, 0}(포인트 부족) | {비용, 0}
// KEYS: acct, ledger, econ, names, ownerAcct, nameHist  ARGV: name, now, price, cooldownMs, entryJson, key, expected, dormantMs, id, by(self|admin), adminName
const NAME_LUA = `${NAME_FNS}
local now = tonumber(ARGV[2])
local changed = tonumber(redis.call('HGET', KEYS[1], 'nameChangedAt') or '0')
if changed > 0 and now < changed + tonumber(ARGV[4]) then return {-2, changed + tonumber(ARGV[4])} end
local can = canTake(KEYS[4], ARGV[6], ARGV[9], ARGV[7], KEYS[5], now, tonumber(ARGV[8]))
if can == 0 then return {-3, 0} end
if can == -9 then return {-9, 0} end
local cost = 0
if tonumber(redis.call('HGET', KEYS[1], 'nameChanges') or '0') > 0 then cost = tonumber(ARGV[3]) end
if cost > 0 then
  if tonumber(redis.call('HGET', KEYS[1], 'points') or '0') < cost then return {-1, 0} end
  redis.call('HINCRBY', KEYS[1], 'points', -cost)
  redis.call('LPUSH', KEYS[2], ARGV[5])
  redis.call('LTRIM', KEYS[2], 0, 99)
  redis.call('HINCRBY', KEYS[3], 'spend:name', cost)
  redis.call('EXPIRE', KEYS[3], ${ECON_TTL_SEC})
end
take(KEYS[1], KEYS[4], ARGV[6], ARGV[9], KEYS[5])
histPush(KEYS[6], now, redis.call('HGET', KEYS[1], 'name'), ARGV[1], ARGV[10], ARGV[11])
redis.call('HSET', KEYS[1], 'name', ARGV[1], 'nameChangedAt', now)
redis.call('HINCRBY', KEYS[1], 'nameChanges', 1)
return {cost, 0}
`;

// 읽음 시각은 앞으로만 간다. KEYS: acct  ARGV: at
const SEEN_LUA = `
local cur = tonumber(redis.call('HGET', KEYS[1], 'activitySeen') or '0')
if tonumber(ARGV[1]) > cur then redis.call('HSET', KEYS[1], 'activitySeen', ARGV[1]); return tonumber(ARGV[1]) end
return cur
`;

// 코드 교체. 읽은 뒤 바뀌었으면(동시에 재발급) 0을 돌려 다시 시도하게 한다 → 옛 코드가 살아남지 않는다.
// KEYS: acct, oldCode(없으면 newCode와 같게), newCode  ARGV: oldHash('' = 없음), newHash, id
const SET_CODE_LUA = `
if (redis.call('HGET', KEYS[1], 'codeHash') or '') ~= ARGV[1] then return 0 end
if ARGV[1] ~= '' then redis.call('DEL', KEYS[2]) end
redis.call('HSET', KEYS[1], 'codeHash', ARGV[2])
redis.call('SET', KEYS[3], ARGV[3])
return 1
`;

// 사냥 기록 (49번 랭킹). 처치 수는 전체·그 주에 더하고, 클리어 시간은 더 짧을 때만 바꾼다 (ZADD LT와 같은 뜻을 Lua로)
// KEYS: killsAll, killsWeek, bestAll, bestWeek  ARGV: id, kills, clearMs(''=클리어 못 함), weekTtl, now (주간 처치 수 동점은 먼저 달성한 사람이 위)
const HUNT_LUA = `${WEEK_FN}
local weekly = ARGV[6] ~= '0'
if tonumber(ARGV[2]) > 0 then
  redis.call('ZINCRBY', KEYS[1], ARGV[2], ARGV[1])
  if weekly then
    weekAdd(KEYS[2], ARGV[1], tonumber(ARGV[2]), tonumber(ARGV[5]))
    redis.call('EXPIRE', KEYS[2], ARGV[4])
  end
end
if ARGV[3] ~= '' then
  for i = 3, weekly and 4 or 3 do
    local cur = redis.call('ZSCORE', KEYS[i], ARGV[1])
    if not cur or tonumber(ARGV[3]) < tonumber(cur) then redis.call('ZADD', KEYS[i], ARGV[3], ARGV[1]) end
  end
  if weekly then redis.call('EXPIRE', KEYS[4], ARGV[4]) end
  -- 11/16 칭호용 난이도 판 (그 난이도 어느 사냥터든)
  if ARGV[7] == '1' then
    local cur = redis.call('ZSCORE', KEYS[5], ARGV[1])
    if not cur or tonumber(ARGV[3]) < tonumber(cur) then redis.call('ZADD', KEYS[5], ARGV[3], ARGV[1]) end
  end
end
return 1
`;

/**
 * 11/16 옛 난이도 최단 클리어 판(얼린 판)을 그 난이도 첫 사냥터 판에 합친다 (계정마다 더 짧은 기록. 몇 번 합쳐도 같다).
 * KEYS[1] = 사냥터 판, KEYS[2] = 옛 판. ARGV[1] = 주간 판이면 TTL(초), 아니면 ''
 */
const HUNT_LEGACY_LUA = `
if redis.call('EXISTS', KEYS[2]) == 0 then return 0 end
redis.call('ZUNIONSTORE', KEYS[1], 2, KEYS[1], KEYS[2], 'AGGREGATE', 'MIN')
if ARGV[1] ~= '' then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return 1
`;
/** 11/16 이 인스턴스에서 이미 옛 판을 합친 사냥터 판 키 (한 번만 — 옛 판은 더 바뀌지 않는다) */
const huntLegacyDone = () => ((globalThis as typeof globalThis & { __tombHuntLegacy?: Set<string> }).__tombHuntLegacy ??= new Set());

function pairs(flat: string[] | null): Map<string, string> {
  const m = new Map<string, string>();
  for (let i = 0; flat && i < flat.length; i += 2) m.set(flat[i], flat[i + 1]);
  return m;
}

export class RedisAccounts implements AccountStore {
  private redis: Redis;

  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "accounts");
  }

  async get(id: string, day: string, now: number, opts: AccountReadOpts = {}): Promise<AccountRecord> {
    // 오늘 적립 기록은 HGETALL 하나로 (합계·머문 기록·보너스 구간)
    // 11/22 산 기록(bought)은 부른 쪽이 원할 때만 (내 정보·되팔기) — 이름·가방만 보는 읽기마다 SMEMBERS가 붙지 않게
    const p = this.redis
      .pipeline()
      .hgetall(K.acct(id))
      .hgetall(K.inv(id))
      .hgetall(K.look(id))
      .smembers(K.acctGraves(id))
      .hgetall(K.earn(id, day))
      .lrange(K.activity(id), 0, -1)
      .hgetall(K.stash(id));
    if (opts.bought) p.smembers(K.bought(id));
    const [acct, inv, look, graves, earnToday, activity, stashRaw, bought] = await p.exec<
      [string[] | null, string[] | null, string[] | null, string[], unknown, string[], string[] | null, string[] | null | undefined]
    >();
    const earnMap = hashEntries(earnToday);
    const [today, stay, bonus] = [earnMap.get("_total"), earnMap.get("_stay"), earnMap.get("_bonus")];
    const a = pairs(acct);
    // 옷 칸에 남은 등 꾸미기를 옮겼으면 (등 칸이 차 있어 벗어 둔 경우도) 이번 응답부터 맞게 다시 읽는다
    const moved = await this.fixLookSlots(id, pairs(look));
    const [lookNow, stashNow] = moved
      ? await this.redis.pipeline().hgetall(K.look(id)).hgetall(K.stash(id)).exec<[string[] | null, string[] | null]>()
      : [look, stashRaw];
    const equipped: EquippedItem[] = [...pairs(lookNow).values()].flatMap((v) => {
      const [itemId, until] = v.split("|");
      return Number(until) > now ? [{ itemId, until: Number(until) }] : [];
    });
    const stash: EquippedItem[] = [...pairs(stashNow)]
      .map(([itemId, until]) => ({ itemId, until: Number(until) }))
      .filter((e) => e.until > now)
      .sort((x, y) => x.until - y.until || x.itemId.localeCompare(y.itemId));
    return {
      points: Number(a.get("points") ?? 0),
      lifetimePoints: Number(a.get("lifetime") ?? a.get("points") ?? 0),
      name: a.get("name") ?? null,
      color: a.get("color") ?? null,
      body: a.get("body") ?? null,
      streak: Number(a.get("streak") ?? 0),
      lastAttend: a.get("lastAttend") ?? null,
      stayTicks: Number(stay ?? 0),
      bonusClaimed: Number(bonus ?? 0),
      createdAt: Number(a.get("createdAt") ?? 0),
      hasCode: a.has("codeHash"),
      inventory: Object.fromEntries([...pairs(inv)].map(([k, v]) => [k, Number(v)])),
      equipped,
      stash,
      ...(opts.bought ? { bought: (bought ?? []).map(String) } : {}),
      boughtFilled: a.get("boughtFill") === "1",
      // 12/9 능력 칭호 (같은 계정 해시 — 명령 추가 없음. 칸이 없으면 아직 나누기 전 계정)
      ...(a.has("ptitle") ? { perkTitle: a.get("ptitle") === "-" ? null : (a.get("ptitle") ?? null) } : {}),
      graves,
      todayEarned: Number(today ?? 0),
      activityUnread: activity.filter((raw) => {
        const item = JSON.parse(raw) as ActivityItem;
        return item.kind !== "revive" && item.at > Number(a.get("activitySeen") ?? 0);
      }).length,
      nameChangedAt: Number(a.get("nameChangedAt") ?? 0),
      nameChanges: Number(a.get("nameChanges") ?? 0),
      tutorialDone: a.get("tutorialDone") === "1",
      prologueSeen: a.get("prologueSeen") === "1",
      story1: STORY1_BEATS.reduce((m, b) => (a.get(`st1_${b}`) === "1" ? m | STORY1_BIT[b] : m), 0),
      // 12/3 이야기 2·3·4장 (같은 계정 해시에서 — 명령 추가 없음)
      story: Object.fromEntries(STORY_FIELDS.map((f) => [f, Number(a.get(f) ?? 0) || 0])) as StoryRec,
      storyClaimed: [1, 2, 3, 4].reduce((m, ch) => (a.get(`sr${ch}`) === "1" ? m | (1 << ch) : m), 0),
      storySeen: STORY_CHS.map((ch) => (STORY_BEATS[ch] as readonly StoryBeat[]).reduce((m, b) => (a.get(`st${ch}_${b}`) === "1" ? m | storyBit(ch, b) : m), 0)) as [number, number, number],
      renameRequired: a.get("renameRequired") === "1",
      // 11/18 리텐션: 계정 해시·오늘 적립 해시에서 같이 (읽기 명령 그대로)
      retain: {
        gp: Number(a.get("gp") ?? 0),
        gpDay: a.get("gpDay") ?? null,
        gpPot: a.get("gpPot") ?? null,
        gpSeen: a.get("gpSeen") ?? null,
        fs: Number(a.get("fs") ?? 0),
        fsDone: a.get("fsDone") === "1",
        stamps: Number(a.get("todoStamps") ?? 0),
        ...questFromEarn(earnMap),
      },
    };
  }

  async earn(id: string, source: EarnSource, day: string, opts: EarnOptions = {}): Promise<number> {
    const rule = earnRule(source);
    // 포인트 배수 이벤트: 고른 항목이면 적립이 배수, 횟수 규칙이 남은 항목은 하루 최대도 배수 (Lua는 그대로, 넘기는 값만 — lib/pointEvent)
    const boost = opts.boost ?? (await earnBoost());
    const t = earnTerms(boost, source);
    const base = opts.amount ?? rule.points;
    const keys = [K.acct(id), K.earn(id, day), K.rankPoints, await econKeyFor(id, day), K.rankPointsWeek(weekOfDay(day))];
    // 11/18 같은 IP 합계 한도는 없앴다 (회사·집에서 여럿이 한 IP로 한다 — 사용자)
    const r = await this.redis.eval<string[], number | number[]>(EARN_LUA, keys, [
      id,
      source,
      String(askOf(base, t.m100)),
      hasDailyMax(source) ? String(t.dailyMax) : "",
      String(WALLET_MAX),
      String(EARN_TTL_SEC),
      String(Date.now()),
      ...(opts.quest ? [opts.quest.field] : []),
    ]);
    // 11/18 할 일 진행 칸을 같이 올렸으면 {적립, 진행}
    if (Array.isArray(r)) {
      if (opts.quest) opts.quest.have = Number(r[1]) || 0;
      return Number(r[0]) || 0;
    }
    return Number(r);
  }

  async spend(id: string, amount: number, reason: string, now: number): Promise<number | null> {
    assertPointAmount(amount);
    const entry = JSON.stringify({ at: now, amount: -amount, reason });
    const r = Number(
      await this.redis.eval<string[], number>(SPEND_LUA, [K.acct(id), K.ledger(id), await econKeyFor(id, kstDay(now))], [
        String(amount),
        entry,
        `spend:${spendCategory(reason)}`,
      ]),
    );
    return r < 0 ? null : r;
  }

  async refund(id: string, amount: number, reason: string, now: number): Promise<number> {
    assertPointAmount(amount);
    const entry = JSON.stringify({ at: now, amount, reason });
    return Number(
      await this.redis.eval<string[], number>(REFUND_LUA, [K.acct(id), K.ledger(id), await econKeyFor(id, kstDay(now))], [
        String(amount),
        String(WALLET_MAX),
        entry,
      ]),
    );
  }

  async sellPermanent(id: string, itemId: string, amount: number, reason: string, now: number): Promise<number | "worn" | "none" | "gift"> {
    assertPointAmount(amount);
    const entry = JSON.stringify({ at: now, amount, reason });
    const r = Number(
      await this.redis.eval<string[], number>(SELL_LUA, [K.acct(id), K.look(id), K.stash(id), K.ledger(id), await econKeyFor(id, kstDay(now)), K.bought(id)], [
        itemId,
        String(PERMANENT_UNTIL),
        String(amount),
        String(WALLET_MAX),
        entry,
      ]),
    );
    return r === -2 ? "worn" : r === -1 ? "none" : r === -3 ? "gift" : r;
  }

  async fillBought(id: string, items: readonly string[]): Promise<boolean> {
    return Number(await this.redis.eval<string[], number>(FILL_BOUGHT_LUA, [K.acct(id), K.bought(id)], [...items])) === 1;
  }

  async ledger(id: string): Promise<{ at: number; amount: number; reason: string }[]> {
    const rows = await this.redis.lrange<unknown>(K.ledger(id), 0, 99);
    return rows.flatMap((r) => {
      try {
        const e = (typeof r === "string" ? JSON.parse(r) : r) as { at?: unknown; amount?: unknown; reason?: unknown };
        return typeof e?.reason === "string" ? [{ at: Number(e.at) || 0, amount: Number(e.amount) || 0, reason: e.reason }] : [];
      } catch {
        return [];
      }
    });
  }

  /**
   * 11/22 칸 이름과 아이템 칸이 다른 착용(예전 back 칸의 등 꾸미기)을 제 칸으로 옮긴다 — 옮긴 게 있으면 true (부르는 쪽이 착용·stash를 다시 읽는다).
   * 12/5 예전 aura 칸에 입혀 둔 회장님 독대 오라는 레이스 오라(raceAura) 칸으로 (그 칸이 차 있으면 벗어 둔 꾸미기로). 옮길 게 없으면 Redis 명령 0
   */
  private async fixLookSlots(id: string, look: Map<string, string>): Promise<boolean> {
    let moved = false;
    for (const [field, v] of look) {
      const slot = itemById(v.split("|")[0])?.slot;
      if (slot && slot !== field && MOVED_SLOTS.some(([a, b]) => a === field && b === slot))
        moved = Number(await this.redis.eval<string[], number>(SLOT_MOVE_LUA, [K.look(id), K.stash(id)], [field, slot])) > 0 || moved;
    }
    return moved;
  }

  async appearance(id: string, now: number): Promise<AccountAppearance> {
    // 11/22 새싹 판정(stayMin·createdAt)도 같은 HMGET에 (명령 수 그대로)
    const [nb, look] = await this.redis
      .pipeline()
      .hmget(K.acct(id), "name", "color", "body", "stayMin", "createdAt")
      .hgetall(K.look(id))
      .exec<[unknown, string[] | null]>();
    const [name, color, body, stayMin, createdAt] = hmgetList(nb, ["name", "color", "body", "stayMin", "createdAt"]);
    const equipped: EquippedItem[] = [...pairs(look).values()].flatMap((v) => {
      const [itemId, until] = v.split("|");
      return Number(until) > now ? [{ itemId, until: Number(until) }] : [];
    });
    return { name: name ?? null, color: color ?? null, body: body ?? null, equipped, stayMin: Number(stayMin ?? 0) || 0, createdAt: Number(createdAt ?? 0) || 0 };
  }

  async presence(id: string, day: string, now: number): Promise<number | null> {
    return (await this.presenceTick(id, day, now))?.earned ?? null;
  }

  async presenceTick(id: string, day: string, now: number, sid = ""): Promise<PresenceTick | null> {
    const rule = earnRule("presence");
    const t = earnTerms(await earnBoost(now), "presence");
    const r = await this.redis.eval<string[], number | number[]>(
      PRESENCE_LUA,
      [K.acct(id), K.earn(id, day), K.rankPoints, await econKeyFor(id, day), K.rankPointsWeek(weekOfDay(day)), K.rankStay],
      [
        id,
        String(now),
        String(PRESENCE_MIN_GAP_MS),
        String(askOf(rule.points, t.m100)),
        String(WALLET_MAX),
        String(EARN_TTL_SEC),
        sid,
        String(PRESENCE_TICK_MS),
        String(PRESENCE_TICK_SLACK_MS),
        String(PRESENCE_CATCHUP_MAX_TICKS),
        String(PRESENCE_CATCHUP_WINDOW_MS),
      ],
    );
    // 너무 이르면 -1 (배열이 아니다)
    if (!Array.isArray(r)) return null;
    const [earned, ticks, points, lifetimePoints, todayEarned, stayTicks] = r.map((x) => Number(x) || 0);
    return { earned, ticks, points, lifetimePoints, todayEarned, stayTicks };
  }

  async claimStayBonus(id: string, day: string, bonus = 0): Promise<{ earned: number; count: number } | null> {
    const t = earnTerms(await earnBoost(), "stayBonus");
    // 11/16 단 칭호의 머무르기 보상 + (구간 값이 커진다). 구간 값 × 이벤트 배수를 구간마다 반올림
    const pay = stayBonusAmounts(bonus).map((n) => askOf(n, t.m100));
    const [earned, count] = await this.redis.eval<string[], [number, number]>(
      STAY_BONUS_LUA,
      [K.acct(id), K.earn(id, day), K.rankPoints, await econKeyFor(id, day), K.rankPointsWeek(weekOfDay(day))],
      [id, String(STAY_BONUS_EVERY_TICKS), String(WALLET_MAX), String(EARN_TTL_SEC), String(Date.now()), String(pay.length), ...pay.map(String)],
    );
    return Number(earned) < 0 ? null : { earned: Number(earned), count: Number(count) };
  }

  /** ZRANGE 1회 + (상위 limit명 이름, 내 순위·점수) 파이프라인 1회. asc면 점수가 작을수록 위 (최단 기록) */
  private async board(key: string, limit: number, me: string | null, asc = false): Promise<{ rows: RankEntry[]; mine: RankEntry | null }> {
    const flat = await this.redis.zrange<string[]>(key, 0, limit - 1, { rev: !asc, withScores: true });
    const top = [...pairs(flat)];
    const p = this.redis.pipeline();
    for (const [id] of top) p.hget(K.acct(id), "name");
    if (me) (asc ? p.zrank(key, me) : p.zrevrank(key, me)).zscore(key, me).hget(K.acct(me), "name");
    const r = top.length || me ? await p.exec<(string | number | null)[]>() : [];
    const rows = top.map(([accountId, score], i) => ({
      accountId,
      name: (r[i] as string | null) ?? null,
      points: rankValue(score),
      rank: i + 1,
    }));
    const [myRank, myScore, myName] = r.slice(top.length);
    const mine =
      me && myRank !== null && myRank !== undefined
        ? { accountId: me, name: (myName as string | null) ?? null, points: rankValue(myScore), rank: Number(myRank) + 1 }
        : null;
    return { rows, mine };
  }

  pointRank(limit: number, me: string | null, week?: string): Promise<{ rows: RankEntry[]; mine: RankEntry | null }> {
    return this.board(week ? K.rankPointsWeek(week) : K.rankPoints, limit, me);
  }

  stayRank(limit: number, me: string | null): Promise<{ rows: RankEntry[]; mine: RankEntry | null }> {
    return this.board(K.rankStay, limit, me);
  }

  /** HGET _stay를 계정 × 날짜만큼 파이프라인 한 번으로 */
  async stayTicksOn(ids: readonly string[], days: readonly string[]): Promise<number[][]> {
    if (!ids.length || !days.length) return ids.map(() => days.map(() => 0));
    const p = this.redis.pipeline();
    for (const id of ids) for (const d of days) p.hget(K.earn(id, d), "_stay");
    const r = await p.exec<(string | null)[]>();
    return ids.map((_, i) => days.map((__, j) => Number(r[i * days.length + j] ?? 0) || 0));
  }

  /** SCAN acct:* (해시만) → 계정마다 남은 날짜별 머무르기 기록 합계로 총 접속 시간을 올린다 (Lua 한 번에 이번 계정들 전부) */
  async backfillStay(cursor: string, count: number, now: number): Promise<{ next: string; raised: number; minutes: number }> {
    const [next, keys] = await this.redis.scan(cursor, { match: "acct:*", count, type: "hash" });
    const ids = keys.filter((k) => /^acct:[^:]+$/.test(k)).map((k) => k.slice("acct:".length));
    if (!ids.length) return { next: String(next), raised: 0, minutes: 0 };
    const days = stayFillDays(now);
    const [raised, minutes] = await this.redis.eval<string[], [number, number]>(
      STAY_FILL_LUA,
      [K.rankStay, ...ids.flatMap((id) => [K.acct(id), ...days.map((d) => K.earn(id, d))])],
      [String(STAY_TICK_MINUTES), String(days.length), ...ids],
    );
    return { next: String(next), raised: Number(raised) || 0, minutes: Number(minutes) || 0 };
  }

  async recordHunt(id: string, zone: string, run: { kills: number; clearMs: number | null }, week: string, weekly = true): Promise<void> {
    const diff = huntDiffOf(zone);
    await this.redis.eval<string[], number>(
      HUNT_LUA,
      [K.rankHuntKills, K.rankHuntKillsWeek(week), K.rankHuntBest(zone), K.rankHuntBestWeek(zone, week), K.rankHuntClear(diff ?? zone)],
      [
        id,
        String(Math.max(0, Math.floor(run.kills))),
        run.clearMs === null ? "" : String(Math.round(run.clearMs)),
        String(WEEK_RANK_TTL_SEC),
        String(Date.now()),
        weekly ? "1" : "0",
        diff ? "1" : "0",
      ],
    );
  }

  async huntRank(
    board: "kills" | "best",
    limit: number,
    me: string | null,
    opts: { zone?: string; week?: string },
  ): Promise<{ rows: RankEntry[]; mine: RankEntry | null }> {
    if (board === "kills") return this.board(opts.week ? K.rankHuntKillsWeek(opts.week) : K.rankHuntKills, limit, me);
    const zone = opts.zone ?? DEFAULT_HUNT_ZONE;
    const key = opts.week ? K.rankHuntBestWeek(zone, opts.week) : K.rankHuntBest(zone);
    // 11/16 난이도 첫 사냥터: 옛 난이도 판을 (인스턴스마다 한 번) 합쳐 둔다. 실패해도 판은 읽는다 (다음에 다시)
    const legacy = legacyHuntBoard(zone);
    if (legacy && !huntLegacyDone().has(key)) {
      try {
        await this.redis.eval<string[], number>(
          HUNT_LEGACY_LUA,
          [key, opts.week ? K.rankHuntBestWeek(legacy, opts.week) : K.rankHuntBest(legacy)],
          [opts.week ? String(WEEK_RANK_TTL_SEC) : ""],
        );
        huntLegacyDone().add(key);
      } catch (e) {
        console.warn("[rank] 옛 사냥 최단 기록 합치기 실패", e);
      }
    }
    return this.board(key, limit, me, true);
  }

  async huntCleared(id: string, difficulty: string): Promise<boolean> {
    const [legacy, now] = (await this.redis.pipeline().zscore(K.rankHuntBest(difficulty), id).zscore(K.rankHuntClear(difficulty), id).exec()) as unknown[];
    return (legacy !== null && legacy !== undefined) || (now !== null && now !== undefined);
  }

  async enter(id: string, profile: Profile, now: number): Promise<boolean> {
    // 이름은 이름 색인과 함께 등록한다 (다른 계정이 쓰는 이름이면 저장하지 않는다). 휴면 재설정은 여기서 하지 않는다
    if (profile.name) await this.claim(id, profile.name, now, true);
    // 11/26 1 = 처음 입장한 시각을 이번에 처음 남겼다 (새 계정)
    return Number(await this.redis.eval<string[], number>(ENTER_LUA, [K.acct(id)], ["", profile.color ?? "", profile.body ?? "", String(now)])) === 1;
  }

  /** 달력 개편 전 출석을 도장으로 옮긴다 (한 번만, 경합하면 다시 읽어 시도) */
  private async initCalendar(id: string): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt++) {
      // automaticDeserialization: false라 필드 순서대로의 배열이 온다
      const raw = (await this.redis.hmget(K.acct(id), "calInit", "lastAttend", "streak")) as unknown as (string | null)[] | null;
      const [init, last, streak] = raw ?? [null, null, null];
      if (init) return;
      const byMonth = new Map<string, string[]>();
      for (const d of legacyAttendDays(last, Number(streak ?? 0))) byMonth.set(d.slice(0, 6), [...(byMonth.get(d.slice(0, 6)) ?? []), d.slice(6)]);
      const months = [...byMonth];
      const ok = await this.redis.eval<string[], number>(
        CAL_INIT_LUA,
        [K.acct(id), ...months.map(([m]) => K.cal(id, m))],
        [last ?? "", String(CALENDAR_TTL_SEC), ...months.map(([, dds]) => dds.join(","))],
      );
      if (Number(ok) === 1) return;
    }
  }

  async attendCalendar(id: string, month: string): Promise<CalendarMonthRecord> {
    await this.initCalendar(id);
    const m = pairs((await this.redis.hgetall<Record<string, string>>(K.cal(id, month))) as unknown as string[] | null);
    return {
      days: Object.fromEntries([...m].filter(([k]) => !k.startsWith("_")).map(([k, v]) => [k, Number(v)])),
      monthBonus: m.has("_month") ? Number(m.get("_month")) : null,
      tiers: Object.fromEntries([...m].filter(([k]) => /^_r\d+$/.test(k)).map(([k, v]) => [k.slice(2), v])),
    };
  }

  async grantAttendTier(id: string, month: string, tierDays: number, itemId: string, slot: CosmeticSlot, termMs: number | null, now: number): Promise<boolean> {
    await this.initCalendar(id);
    const r = await this.redis.eval<string[], number>(
      TIER_LUA,
      [K.cal(id, month), K.look(id), K.stash(id)],
      [`_r${tierDays}`, String(tierDays), itemId, slot, termMs === null ? "perm" : String(termMs), String(now), String(PERMANENT_UNTIL), String(CALENDAR_TTL_SEC)],
    );
    return Number(r) === 1;
  }

  async grantChamp(id: string, mark: string, itemId: string, slot: CosmeticSlot, until: number, points: number, now: number): Promise<boolean> {
    const r = await this.redis.eval<string[], number>(
      CHAMP_LUA,
      [K.champPaid, K.acct(id), K.look(id), K.stash(id), K.champWallet, await econKeyFor(id, kstDay(now)), K.inv(id)],
      [mark, id, itemId, slot, String(until), String(points), String(WALLET_MAX), String(now), ...CHAMP_ITEM_IDS],
    );
    return Number(r) === 1;
  }

  async walletGrant(id: string, points: number, stat: string, now: number, rent: readonly WalletRent[] = []): Promise<number> {
    if (points <= 0 && !rent.length) return 0;
    const r = await this.redis.eval<string[], number>(
      WALLET_GRANT_LUA,
      [K.acct(id), await econKeyFor(id, kstDay(now)), K.look(id), K.stash(id)],
      [String(Math.max(0, Math.floor(points))), String(WALLET_MAX), stat, String(now), ...rent.flatMap((x) => [x.itemId, x.slot, String(x.until)])],
    );
    return Number(r) || 0;
  }

  async revokeChamp(id: string, itemIds: readonly string[]): Promise<void> {
    if (!itemIds.length) return;
    await this.redis.eval<string[], number>(REVOKE_CHAMP_LUA, [K.inv(id), K.stash(id), K.look(id)], [...itemIds]);
  }

  async champPaid(marks: readonly string[]): Promise<(string | null)[]> {
    if (!marks.length) return [];
    const r = (await this.redis.hmget(K.champPaid, ...marks)) as unknown as (string | null)[] | null;
    return marks.map((_, i) => r?.[i] ?? null);
  }

  async legacyChampMarks(): Promise<{ mark: string; accountId: string }[]> {
    const [paid, wallet] = await this.redis.pipeline().hgetall(K.champPaid).hgetall(K.champWallet).exec<[string[] | null, string[] | null]>();
    const walletOnly = new Set(pairs(wallet).keys());
    return [...pairs(paid)].filter(([mark]) => !walletOnly.has(mark)).map(([mark, accountId]) => ({ mark, accountId }));
  }

  async unrankOnce(tag: string, id: string, amount: number): Promise<{ before: number; after: number } | null> {
    const [before, after] = await this.redis.eval<string[], [number, number]>(UNRANK_LUA, [K.acct(id), K.rankPoints, K.onceAcct(tag)], [id, String(Math.max(0, Math.floor(amount)))]);
    return Number(before) < 0 ? null : { before: Number(before), after: Number(after) };
  }

  async onceGet(tag: string): Promise<string | null> {
    return (await this.redis.get<string>(K.once(tag))) ?? null;
  }

  async onceBegin(tag: string, ttlSec: number): Promise<string | null> {
    if ((await this.redis.set(K.once(tag), "running", { nx: true, ex: ttlSec })) === "OK") return null;
    return (await this.onceGet(tag)) ?? "running";
  }

  async onceEnd(tag: string, value: string | null): Promise<void> {
    if (value === null) await this.redis.del(K.once(tag));
    else await this.redis.set(K.once(tag), value);
  }

  async claimAttend(id: string, ipHash: string, day: string, yesterday: string, monthDays: number, needTicks: number): Promise<AttendClaim> {
    await this.initCalendar(id);
    const [attend, streak, monthly] = [earnRule("attend"), earnRule("streak"), earnRule("monthly")];
    const r = (
      await this.redis.eval<string[], number[]>(
        CLAIM_LUA,
        [K.acct(id), K.earn(id, day), K.attendIp(ipHash, day), K.rankPoints, await econKeyFor(id, day), K.rankPointsWeek(weekOfDay(day)), K.cal(id, day.slice(0, 6))],
        [
          id,
          day,
          yesterday,
          "0",
          String(EARN_TTL_SEC),
          String(attend.points),
          String(attend.dailyMax),
          String(streak.points),
          String(streak.dailyMax),
          String(monthly.points),
          String(monthly.dailyMax),
          String(WALLET_MAX),
          String(needTicks),
          day.slice(6),
          String(monthDays),
          String(CALENDAR_TTL_SEC),
          String(Date.now()),
        ],
      )
    ).map(Number);
    if (r[0] === -1) return { ok: false, reason: "already" };
    if (r[0] === -2) return { ok: false, reason: "stay", stayTicks: r[1] };
    return { ok: true, earned: { daily: r[1], streak: r[2], monthly: r[3] }, streak: r[4] };
  }

  async setCode(id: string, codeHash: string): Promise<void> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const old = (await this.redis.hget<string>(K.acct(id), "codeHash")) ?? "";
      const ok = await this.redis.eval<string[], number>(
        SET_CODE_LUA,
        [K.acct(id), K.code(old || codeHash), K.code(codeHash)],
        [old, codeHash, id],
      );
      if (Number(ok) === 1) return;
    }
    throw new Error("[accounts] 개인 코드 교체가 계속 경합합니다");
  }

  async findByCode(codeHash: string): Promise<string | null> {
    return (await this.redis.get<string>(K.code(codeHash))) ?? null;
  }

  async buy(
    id: string,
    itemId: string,
    price: number,
    opts: { unique?: boolean; now?: number } = {},
  ): Promise<"ok" | "insufficient" | "owned"> {
    const r = Number(
      await this.redis.eval<string[], number>(BUY_LUA, [K.acct(id), K.inv(id), K.look(id), await econKeyFor(id, kstDay(opts.now ?? Date.now())), K.stash(id)], [
        itemId,
        String(price),
        opts.unique ? "1" : "0",
        String(opts.now ?? Date.now()),
      ]),
    );
    return r === 1 ? "ok" : r === 0 ? "insufficient" : "owned";
  }

  async grantTerm(id: string, itemId: string, ms: number, now: number): Promise<"ok" | "owned"> {
    const slot = itemById(itemId)?.slot;
    if (!slot) return "owned";
    const r = await this.redis.eval<string[], number>(GRANT_TERM_LUA, [K.look(id), K.stash(id)], [itemId, slot, String(ms), String(now), String(PERMANENT_UNTIL)]);
    return Number(r) === 1 ? "ok" : "owned";
  }

  async consume(id: string, itemId: string): Promise<boolean> {
    return Number(await this.redis.eval<string[], number>(CONSUME_LUA, [K.inv(id)], [itemId])) === 1;
  }

  async equip(id: string, itemId: string, slot: CosmeticSlot, until: number, now: number): Promise<boolean> {
    const r = await this.redis.eval<string[], number>(EQUIP_LUA, [K.inv(id), K.look(id), K.stash(id)], [
      itemId,
      slot,
      String(until),
      String(now),
      String(PERMANENT_UNTIL),
    ]);
    return Number(r) >= 1;
  }

  async wear(id: string, itemId: string, slot: CosmeticSlot, now: number): Promise<boolean> {
    const r = await this.redis.eval<string[], number>(WEAR_LUA, [K.look(id), K.stash(id)], [itemId, slot, String(now)]);
    return Number(r) === 1;
  }

  async setTitle(id: string, titleId: string | null): Promise<void> {
    // 착용 해시의 "title" 필드 (만료 없음 = PERMANENT_UNTIL). 읽기·만료 정리는 다른 착용품과 같다
    if (titleId) await this.redis.hset(K.look(id), { title: `${titleId}|${PERMANENT_UNTIL}` });
    else await this.redis.hdel(K.look(id), "title");
  }

  async wornTitle(id: string, now: number): Promise<string | null> {
    const v = await this.redis.hget<string>(K.look(id), "title");
    if (typeof v !== "string") return null;
    const [itemId, until] = v.split("|");
    return itemId && Number(until) > now ? itemId : null;
  }

  async setPerkTitle(id: string, titleId: string | null): Promise<void> {
    await this.redis.hset(K.acct(id), { ptitle: titleId ?? "-" });
  }

  async perkTitle(id: string, now: number): Promise<{ id: string | null; raw: string | null | undefined }> {
    const [p, t] = (await this.redis.pipeline().hget(K.acct(id), "ptitle").hget(K.look(id), "title").exec()) as [unknown, unknown];
    if (typeof p === "string" && p) {
      const raw = p === "-" ? null : p;
      return { id: raw, raw };
    }
    const [itemId, until] = typeof t === "string" ? t.split("|") : [];
    return { id: itemId && Number(until) > now ? itemId : null, raw: undefined };
  }

  async unequip(id: string, slot: CosmeticSlot, now: number): Promise<boolean> {
    const r = await this.redis.eval<string[], number>(UNEQUIP_LUA, [K.look(id), K.stash(id)], [slot, String(now)]);
    return Number(r) === 1;
  }

  async placeDecor(
    id: string,
    graveId: string,
    channel: number,
    itemId: string,
    until: number,
    now: number,
  ): Promise<GraveDecor[] | "no_item" | null> {
    const nonce = Math.random().toString(36).slice(2, 10);
    const r = await this.redis.eval<string[], string | null>(
      DECOR_LUA,
      [chKeys(channel).meta, K.inv(id), K.decor(graveId)],
      [graveId, itemId, String(until), String(now), String(MAX_DECOR_PER_GRAVE), nonce],
    );
    if (r === null) return null;
    return r === "" ? "no_item" : (JSON.parse(r) as GraveDecor[]);
  }

  async putGraveUsing(id: string, itemId: string, grave: Grave, mustExist = false): Promise<boolean | "gone"> {
    const channel = grave.channel ?? 1;
    const k = chKeys(channel);
    const r = await this.redis.eval<string[], number>(
      PUT_WITH_ITEM_LUA,
      [K.inv(id), k.meta, k.created, K.graveChannel],
      [itemId, grave.id, encode({ ...grave, channel }), String(grave.createdAt), String(channel), mustExist ? "1" : "0"],
    );
    if (Number(r) === -1) return "gone";
    return Number(r) === 1;
  }

  async adjustPoints(id: string, delta: number): Promise<number | null> {
    const r = Number(
      await this.redis.eval<string[], number>(ADJUST_LUA, [K.acct(id), await econKeyFor(id, kstDay())], [String(delta), String(WALLET_MAX)]),
    );
    return r < 0 ? null : r;
  }

  async addGrave(id: string, graveId: string): Promise<void> {
    await this.redis.sadd(K.acctGraves(id), graveId);
  }

  async removeGrave(id: string, graveId: string): Promise<void> {
    await this.redis.srem(K.acctGraves(id), graveId);
  }

  async pushActivity(id: string, item: ActivityItem): Promise<void> {
    // 파이프라인으로 (MULTI·EXEC 2개 절약). 동시에 들어와도 LTRIM이 곧 개수를 맞춘다
    await this.redis.pipeline().lpush(K.activity(id), JSON.stringify(item)).ltrim(K.activity(id), 0, ACTIVITY_KEEP - 1).exec();
  }

  async activity(id: string): Promise<{ items: ActivityItem[]; lastSeenAt: number }> {
    const [items, seen] = await this.redis
      .pipeline()
      .lrange(K.activity(id), 0, -1)
      .hget(K.acct(id), "activitySeen")
      .exec<[string[], string | null]>();
    return { items: items.map((raw) => JSON.parse(raw) as ActivityItem), lastSeenAt: Number(seen ?? 0) };
  }

  async seeActivity(id: string, at: number): Promise<number> {
    return Number(await this.redis.eval<string[], number>(SEEN_LUA, [K.acct(id)], [String(at)]));
  }

  async nameHistory(id: string): Promise<NameHistEntry[]> {
    const raw = await this.redis.lrange(K.nameHist(id), 0, NAME_HIST_KEEP - 1);
    return raw.flatMap((r) => {
      try {
        const e = (typeof r === "string" ? JSON.parse(r) : r) as Partial<NameHistEntry>;
        if (typeof e.at !== "number" || typeof e.to !== "string") return [];
        const by = e.by === "admin" || e.by === "init" ? e.by : "self";
        return [{ at: e.at, from: typeof e.from === "string" ? e.from : null, to: e.to, by, ...(by === "admin" && e.adminName ? { adminName: String(e.adminName) } : {}) }];
      } catch {
        return [];
      }
    });
  }

  async changeName(id: string, name: string, now: number, price: number, cooldownMs: number, by?: NameChangeBy): Promise<NameChangeResult> {
    const entry = JSON.stringify({ at: now, amount: -price, reason: "name" });
    const key = nameKey(name);
    const econ = await econKeyFor(id, kstDay(now));
    const [code, next] = await this.withOwner(
      key,
      id,
      async (expected, ownerAcct) =>
        (
          await this.redis.eval<string[], [number, number]>(NAME_LUA, [K.acct(id), K.ledger(id), econ, K.names, ownerAcct, K.nameHist(id)], [
            name,
            String(now),
            String(price),
            String(cooldownMs),
            entry,
            key,
            expected,
            String(DORMANT_MS),
            id,
            by ? "admin" : "self",
            by?.admin ?? "",
          ])
        ).map(Number),
      ([c]) => c === -9,
    );
    if (code === -2) return { ok: false, reason: "cooldown", nextAllowedAt: next };
    if (code === -3 || code === -9) return { ok: false, reason: "taken" };
    if (code === -1) return { ok: false, reason: "points" };
    return { ok: true, cost: code };
  }

  // ── 닉네임 중복 금지 (이름 색인) ──

  /** 이름 색인 Lua를 지금 점유자(expected, 그 계정 키)와 함께 부른다. 그 사이 점유자가 바뀌면 다시 읽어 시도 */
  private async withOwner<T>(key: string, id: string, run: (expected: string, ownerAcct: string) => Promise<T>, again: (r: T) => boolean): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const owner = (await this.redis.hget<string>(K.names, key)) ?? "";
      const r = await run(owner, K.acct(owner || id));
      if (!again(r) || attempt >= 4) return r;
    }
  }

  async nameOwner(key: string, now: number): Promise<string | null> {
    const owner = await this.redis.hget<string>(K.names, key);
    if (!owner) return null;
    const v = (await this.redis.hmget(K.acct(owner), "seenAt", "presenceAt", "createdAt")) as unknown as (string | null)[] | null;
    const last = Math.max(0, ...(v ?? []).map((x) => Number(x ?? 0) || 0));
    return last > 0 && now - last > DORMANT_MS ? null : owner;
  }

  private async claim(id: string, name: string, now: number, onlyEmpty: boolean): Promise<NameClaimResult> {
    const key = nameKey(name);
    const r = await this.withOwner(
      key,
      id,
      async (expected, ownerAcct) =>
        Number(
          await this.redis.eval<string[], number>(CLAIM_NAME_LUA, [K.acct(id), K.names, ownerAcct, K.nameHist(id)], [
            id,
            name,
            key,
            expected,
            String(now),
            String(DORMANT_MS),
            onlyEmpty ? "1" : "0",
          ]),
        ),
      (c) => c === -9,
    );
    return r === 1 ? "ok" : r === 2 ? "has" : "taken";
  }

  claimName(id: string, name: string, now: number): Promise<NameClaimResult> {
    return this.claim(id, name, now, false);
  }

  /** 옛 계정 이름을 색인에 채운다: indexed = 채움, dup = 다른 계정이 이미 차지(nameDup 표시만), none = 할 일 없음 */
  private async indexName(id: string, name: string, now: number): Promise<"indexed" | "dup" | "none"> {
    const key = nameKey(name);
    const r = await this.withOwner(
      key,
      id,
      async (expected, ownerAcct) =>
        Number(
          await this.redis.eval<string[], number>(INDEX_NAME_LUA, [K.acct(id), K.names, ownerAcct], [id, name, key, expected, String(now), String(DORMANT_MS)]),
        ),
      (c) => c === -9,
    );
    return r === 1 ? "indexed" : r === 2 || r === -9 ? "dup" : "none";
  }

  async visit(id: string, now: number, touch: boolean): Promise<VisitResult> {
    const [again, need, name] = await this.redis.eval<string[], [number, number, string]>(VISIT_LUA, [K.acct(id), K.names], [
      id,
      String(now),
      String(DORMANT_MS),
      touch ? "1" : "0",
    ]);
    if (Number(need) === 1 && name) await this.indexName(id, String(name), now);
    return { renameRequired: Number(again) === 1 };
  }

  async reindexNames(cursor: string, count: number, now: number): Promise<{ next: string; indexed: number; dup: number }> {
    const [next, keys] = await this.redis.scan(cursor, { match: "acct:*", count, type: "hash" });
    const ids = keys.filter((k) => /^acct:[^:]+$/.test(k)).map((k) => k.slice("acct:".length));
    let indexed = 0;
    let dup = 0;
    for (const id of ids) {
      const v = (await this.redis.hmget(K.acct(id), "name", "nameKey", "renameRequired")) as unknown as (string | null)[] | null;
      const [name, key, again] = v ?? [null, null, null];
      if (!name || key || again === "1") continue;
      const r = await this.indexName(id, name, now);
      if (r === "indexed") indexed++;
      else if (r === "dup") dup++;
    }
    return { next: String(next), indexed, dup };
  }

  async setTutorialDone(id: string): Promise<void> {
    await this.redis.hset(K.acct(id), { tutorialDone: "1" });
  }

  async setPrologueSeen(id: string): Promise<void> {
    // 12/3 보안: 첫 방문 안내를 끝냈거나 도감 읽고 받기를 한 옛 계정은 새 계정으로 바뀌지 않는다 (2장 목걸이를 또 받거나 스스로 캠핑장을 잠그지 않게)
    await this.redis.eval<string[], number>(PROLOGUE_SEEN_LUA, [K.acct(id)], []);
  }

  async setStory1Beat(id: string, beat: Story1Beat): Promise<void> {
    await this.redis.hset(K.acct(id), { [`st1_${beat}`]: "1" });
  }

  async setStoryBeat(id: string, ch: StoryCh, beat: StoryBeat): Promise<void> {
    await this.redis.hset(K.acct(id), { [`st${ch}_${beat}`]: "1" });
  }

  async storyOp(id: string, op: StoryOp, n = 1): Promise<{ changed: boolean; done: 0 | StoryCh }> {
    const r = await this.redis.eval<string[], number[]>(STORY_LUA, [K.acct(id)], [op, String(n)]);
    const [changed, done] = Array.isArray(r) ? r.map(Number) : [0, 0];
    return { changed: changed === 1, done: done === 2 || done === 3 || done === 4 ? done : 0 };
  }

  async storyRead(id: string, ch: StoryReadCh, now: number): Promise<void> {
    await this.redis.hset(K.acct(id), { [`srt${ch}`]: String(now) });
  }

  async storyClaim(id: string, ch: StoryReadCh, now: number): Promise<boolean> {
    return Number(await this.redis.eval<string[], number>(STORY_CLAIM_LUA, [K.acct(id)], [String(ch), String(now)])) === 1;
  }

  async storyCampLocked(id: string): Promise<boolean> {
    const r = (await this.redis.hmget(K.acct(id), "prologueSeen", "tutorialDone", "s2d", "createdAt")) as unknown;
    // HMGET은 배열(또는 옛 클라이언트에선 객체)로 온다
    const o = r && typeof r === "object" && !Array.isArray(r) ? (r as Record<string, unknown>) : null;
    const [ps, td, s2d, ca] = Array.isArray(r) ? r : o ? [o.prologueSeen, o.tutorialDone, o.s2d, o.createdAt] : [null, null, null, null];
    // 막 가입해 프롤로그 전인 계정(안내 전)도 새 계정 — 입장 토큰은 프롤로그보다 먼저 받는다. 12/9 이야기 전에 만든 옛 계정은 튜토리얼을 안 끝냈어도 막지 않는다
    return storyFreshAcct(String(ps) === "1", String(td) === "1", Number(ca) || 0) && String(s2d) !== "1";
  }

  // ── 11/18 리텐션 받기 (명령: 스크립트 1번 — 안에서 HMGET·HSET 몇 개. 11/19 포인트 없음) ──

  async claimGiftPath(id: string, day: string, expect: number, grant: PathGrant, now: number): Promise<PathClaim> {
    void now;
    const r = await this.redis.eval<string[], [number, number]>(
      PATH_LUA,
      [K.acct(id), K.inv(id), K.look(id), K.stash(id)],
      [
        day,
        String(expect),
        String(grant.count),
        String(grant.until),
        grant.pend.join(","),
        String(grant.wear.length),
        ...grant.wear.flatMap(([item, slot]) => [item, slot]),
        ...grant.items.flatMap((it) => [it.itemId, String(it.count)]),
      ],
    );
    const code = Number(r[0]) || 0;
    if (code === -2) return { ok: false, reason: "stale" };
    return { ok: true };
  }

  async markPathSeen(id: string, day: string): Promise<void> {
    await this.redis.hset(K.acct(id), { gpSeen: day });
  }

  async clearPathPotions(id: string): Promise<void> {
    await this.redis.hdel(K.acct(id), "gpPot");
  }

  async markFirstStep(id: string, bit: number): Promise<{ mask: number; fresh: boolean } | null> {
    const r = await this.redis.eval<string[], [number, number]>(FIRST_STEP_LUA, [K.acct(id)], [String(bit)]);
    const mask = Number(r[0]);
    return mask < 0 ? null : { mask, fresh: Number(r[1]) === 1 };
  }

  async claimFirstSteps(id: string, day: string, all: number, item: { itemId: string; count: number }, now: number): Promise<number> {
    void day;
    void now;
    return Number(await this.redis.eval<string[], number>(FIRST_CLAIM_LUA, [K.acct(id), K.inv(id)], [String(all), item.itemId, String(item.count)]));
  }

  async claimTodo(id: string, day: string, which: number, field: string, need: number, now: number): Promise<number> {
    void now;
    return Number(await this.redis.eval<string[], number>(TODO_LUA, [K.acct(id), K.earn(id, day)], [String(which), field, String(need), String(EARN_TTL_SEC)]));
  }

  async economy(days: string[]): Promise<{ date: string; fields: Record<string, number> }[]> {
    if (!days.length) return [];
    const p = this.redis.pipeline();
    for (const d of days) p.hgetall(K.econ(d));
    const r = await p.exec<(string[] | null)[]>();
    return days.map((date, i) => ({ date, fields: Object.fromEntries([...pairs(r[i])].map(([k, v]) => [k, Number(v)])) }));
  }

  /** 랭킹에 오른 계정(포인트를 모은 적 있는 계정)의 잔액 합계 (exclude 계정은 뺀다 — 운영자). 관리자 화면에서만 부른다 */
  async walletTotals(exclude: string | null = null): Promise<{ wallets: number; accounts: number }> {
    const ids = (await this.redis.zrange<string[]>(K.rankPoints, 0, -1)).filter((id) => id !== exclude);
    if (!ids.length) return { wallets: 0, accounts: 0 };
    const p = this.redis.pipeline();
    for (const id of ids) p.hget(K.acct(id), "points");
    const pts = await p.exec<(string | null)[]>();
    return { wallets: pts.reduce((n, v) => n + Number(v ?? 0), 0), accounts: ids.length };
  }

  /** 계정 해시 HMGET 한 번씩을 파이프라인 한 번으로 (관리자 회원 목록) */
  async summaries(ids: readonly string[]): Promise<(AccountSummary | null)[]> {
    if (!ids.length) return [];
    const p = this.redis.pipeline();
    for (const id of ids) p.hmget(K.acct(id), ...SUMMARY_FIELDS);
    const rows = await p.exec<((string | null)[] | null)[]>();
    return ids.map((id, i) => summaryOf(id, rows[i]));
  }

  /** SCAN acct:* (해시만) → 계정 해시(acct:{id})만 골라 요약. 부속 키(acct:{id}:inv 등)는 거른다 */
  async scanAccounts(cursor: string, count: number): Promise<{ next: string; accounts: AccountSummary[] }> {
    const { next, ids } = await this.scanIds(cursor, count);
    const rows = await this.summaries(ids);
    return { next, accounts: rows.filter((r): r is AccountSummary => r !== null) };
  }

  async scanIds(cursor: string, count: number): Promise<{ next: string; ids: string[] }> {
    const [next, keys] = await this.redis.scan(cursor, { match: "acct:*", count, type: "hash" });
    return { next: String(next), ids: keys.filter((k) => /^acct:[^:]+$/.test(k)).map((k) => k.slice("acct:".length)) };
  }
}

// 총 접속 시간 채우기: 계정마다 남은 날짜별 머무르기 기록(_stay) 합계 × 기록 길이(분)가 지금 stayMin보다 크면 그 값으로 (작으면 그대로).
// 머무르기(PRESENCE_LUA)가 _stay와 stayMin을 같은 스크립트에서 함께 올리므로, 배포 뒤 센 기록은 늘 합계 안에 들어 있다 → 큰 쪽을 쓰면 두 번 세지 않는다
// KEYS: rankStay, 그 뒤 계정마다 [acct, earn(날짜 n개)…]  ARGV: tickMin, n, 계정 id…
const STAY_FILL_LUA = `
local tickMin = tonumber(ARGV[1])
local n = tonumber(ARGV[2])
local raised, minutes = 0, 0
for i = 3, #ARGV do
  local acct = KEYS[2 + (i - 3) * (n + 1)]
  local sum = 0
  for d = 1, n do sum = sum + (tonumber(redis.call('HGET', KEYS[2 + (i - 3) * (n + 1) + d], '_stay') or '0') or 0) end
  local want = sum * tickMin
  local cur = tonumber(redis.call('HGET', acct, 'stayMin') or '0') or 0
  if want > cur and redis.call('EXISTS', acct) == 1 then
    redis.call('HSET', acct, 'stayMin', want)
    redis.call('ZADD', KEYS[1], want, ARGV[i])
    raised = raised + 1
    minutes = minutes + want - cur
  end
end
return { raised, minutes }
`;

/** HGETALL 결과 → Map (automaticDeserialization: false면 [필드, 값, …] 배열, 혹시 객체로 와도) */
function hashEntries(got: unknown): Map<string, string> {
  if (Array.isArray(got)) return pairs(got as string[]);
  return new Map(Object.entries((got ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)]));
}

/** HMGET 결과 → 필드 순서 값 (automaticDeserialization: false면 배열, 혹시 객체로 와도) */
function hmgetList(got: unknown, fields: readonly string[]): (string | null)[] {
  if (Array.isArray(got)) return fields.map((_, i) => (got[i] as string | null) ?? null);
  const o = (got ?? {}) as Record<string, string | null>;
  return fields.map((f) => o[f] ?? null);
}

const SUMMARY_FIELDS = ["name", "createdAt", "seenAt", "presenceAt", "points", "renameRequired", "codeHash", "stayMin", "lifetime"] as const;

/** HMGET 결과 → 요약. 필드가 하나도 없으면 없는 계정 */
function summaryOf(accountId: string, v: (string | null)[] | null): AccountSummary | null {
  if (!v || v.every((x) => x === null || x === undefined)) return null;
  const [name, createdAt, seenAt, presenceAt, points, again, code, stayMin, lifetime] = v;
  const created = Number(createdAt ?? 0) || 0;
  return {
    accountId,
    name: name ?? null,
    createdAt: created,
    lastSeenAt: Math.max(Number(seenAt ?? 0) || 0, Number(presenceAt ?? 0) || 0, created),
    points: Number(points ?? 0) || 0,
    renameRequired: again === "1",
    hasCode: !!code,
    stayMinutes: Number(stayMin ?? 0) || 0,
    lifetimePoints: Number(lifetime ?? points ?? 0) || 0,
  };
}
