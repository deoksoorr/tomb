import type { Redis } from "@upstash/redis";
import type { PendingReclaim } from "../housing/store";
import { redisClient } from "../redisUsage";
import { K } from "../store/keys";
import { isAnyYachtDesign, isMarinaChannel, isYachtTier, YACHT_DEFAULT_DESIGN_ID, type YachtDesignId, type YachtDyePart, type YachtKind, type YachtTierId } from "./catalog";
import type {
  DeckSaveResult,
  NewYacht,
  YachtCreateResult,
  YachtMoveInput,
  YachtMoveResult,
  YachtReclaimInput,
  YachtReclaimResult,
  YachtRecord,
  YachtStore,
} from "./store";
import { cleanGear, type YachtGear } from "./gear";
import type { DeckPlaced } from "./types";

// 12/9 요트 Redis 저장소 (집 store-redis와 같은 짜임 — 칸 배정·이사·정리는 Lua 하나씩)
//  yacht:{id}             HASH owner, ownerName, name, ch, berth, tier, design, hull, accent, deck(JSON), paid, createdAt, updatedAt, movedAt
//                         (hull·accent가 ''이면 디자인 기본색. id = 계정 id의 HMAC — 계정 id는 키에도 응답에도 없다)
//  yachts:berths:{ch}     HASH 칸 번호(1..6) → 요트 id (채널마다 마리나가 따로. 칸 배정은 HEXISTS 확인과 HSET을 Lua 하나로)
//  yachts:all             ZSET 분양 시각 → id (휴면 정리·관리자)
//  yachts:owner:{계정}    HASH 채널 → 요트 id (12/10 채널마다 한 척 — 분양·칸 옮기기 Lua가 「그 채널에 내 배 없음」·「본 척수 그대로」를 같이 본다)
//  yacht:{key}:reclaimed  HASH `r:{비운 시각}` → {points, label} JSON (휴면 정리로 비운 요트 — 선물함으로 보내면 그 칸을 지운다).
//                         key = 계정 단위 pendingKey (service yachtOwnerKey — 12/9 한 척 시절 요트 id와 같은 HMAC이라 옛 기록도 그대로 읽힌다)
//  yachts:reclaim:lock    STRING 정리 잠금 (SET NX PX)
export const YK = {
  meta: (id: string) => `yacht:${id}`,
  berths: (ch: number) => `yachts:berths:${ch}`,
  all: "yachts:all",
  owner: (owner: string) => `yachts:owner:${owner}`,
  reclaimed: (key: string) => `yacht:${key}:reclaimed`,
  reclaimLock: "yachts:reclaim:lock",
};
// 12/16 쪽배 저장소 (요트와 같은 짜임 · 다른 키 — 12/17 채널마다 한 척 — dinghies:owner:{계정}은 채널 → 쪽배 id)
//  dinghy:{id} · dinghies:berths:{ch} (칸 11~14) · dinghies:all · dinghies:owner:{계정} · dinghy:{key}:reclaimed · dinghies:reclaim:lock
export const DINGHY_YK: typeof YK = {
  meta: (id: string) => `dinghy:${id}`,
  berths: (ch: number) => `dinghies:berths:${ch}`,
  all: "dinghies:all",
  owner: (owner: string) => `dinghies:owner:${owner}`,
  reclaimed: (key: string) => `dinghy:${key}:reclaimed`,
  reclaimLock: "dinghies:reclaim:lock",
};

const FIELDS = ["owner", "ownerName", "name", "ch", "berth", "tier", "design", "hull", "accent", "deck", "paid", "createdAt", "updatedAt", "movedAt", "gear"] as const;

// 분양: 이 계정 요트가 그 채널에 없고, 본 척수(others) 그대로이고, 칸이 비었을 때만 (같은 칸 동시 분양은 하나만 된다 — HEXISTS와 HSET이 같은 Lua)
// KEYS: meta, berths(ch), all, owner  ARGV: id, owner, ownerName, name, ch, berth, design, paid, now, others
// 반환: 1 ok, -1 이미 있음, -2 칸 찼음, -3 그 채널에 내 배 있음, -4 그 사이 척수가 바뀜 (두 번째 배 값)
const CREATE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 1 then return -1 end
if redis.call('HEXISTS', KEYS[4], ARGV[5]) == 1 then return -3 end
if redis.call('HLEN', KEYS[4]) ~= tonumber(ARGV[10]) then return -4 end
if redis.call('HEXISTS', KEYS[2], ARGV[6]) == 1 then return -2 end
redis.call('HSET', KEYS[2], ARGV[6], ARGV[1])
redis.call('HSET', KEYS[4], ARGV[5], ARGV[1])
redis.call('HSET', KEYS[1], 'owner', ARGV[2], 'ownerName', ARGV[3], 'name', ARGV[4], 'ch', ARGV[5], 'berth', ARGV[6], 'tier', 1,
  'design', ARGV[7], 'hull', '', 'accent', '', 'deck', '[]', 'paid', ARGV[8], 'createdAt', ARGV[9], 'updatedAt', ARGV[9])
redis.call('ZADD', KEYS[3], ARGV[9], ARGV[1])
return 1
`;

// 낡은 칸 정리 (집 CLEAR_STALE_LOT_LUA와 같다): 칸이 가리키는 요트가 이제 없거나 다른 칸에 있으면 비운다
// KEYS: berths(ch), meta(칸의 요트)  ARGV: berth, 칸의 요트 id, ch
const CLEAR_STALE_LUA = `
if redis.call('HGET', KEYS[1], ARGV[1]) ~= ARGV[2] then return 0 end
if redis.call('EXISTS', KEYS[2]) == 1 then
  local v = redis.call('HMGET', KEYS[2], 'ch', 'berth')
  if v[1] == ARGV[3] and v[2] == ARGV[1] then return 0 end
end
redis.call('HDEL', KEYS[1], ARGV[1])
return 1
`;

// 12/10 낡은 주인 색인 칸 정리: 칸이 가리키는 요트가 이제 없거나, 주인이 다르거나, 다른 채널에 있으면 비운다
// KEYS: owner, meta(칸의 요트)  ARGV: ch, 칸의 요트 id, owner
const CLEAR_OWNER_LUA = `
if redis.call('HGET', KEYS[1], ARGV[1]) ~= ARGV[2] then return 0 end
if redis.call('EXISTS', KEYS[2]) == 1 then
  local v = redis.call('HMGET', KEYS[2], 'ch', 'owner')
  if v[1] == ARGV[1] and v[2] == ARGV[3] then return 0 end
end
redis.call('HDEL', KEYS[1], ARGV[1])
return 1
`;

// KEYS: meta  ARGV: from, to, now, price  반환: 1 바꿈, 0 아님
const UPGRADE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 or redis.call('HGET', KEYS[1], 'tier') ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'tier', ARGV[2], 'updatedAt', ARGV[3])
redis.call('HINCRBY', KEYS[1], 'paid', ARGV[4])
return 1
`;

// KEYS: meta  ARGV: from, to, now
const DESIGN_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 or redis.call('HGET', KEYS[1], 'design') ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'design', ARGV[2], 'updatedAt', ARGV[3])
return 1
`;

// KEYS: meta  ARGV: field(hull|accent|name), value, now  반환: {바꾸기 전 값}, 없으면 nil
const SET_FIELD_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return false end
local prev = redis.call('HGET', KEYS[1], ARGV[1]) or ''
redis.call('HSET', KEYS[1], ARGV[1], ARGV[2], 'updatedAt', ARGV[3])
return { prev }
`;

// 갑판 저장  KEYS: meta  ARGV: deck(JSON), now, base('' = 안 봄)  반환: 1 ok, -1 없음, -2 그 사이 다른 저장
const DECK_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return -1 end
local cur = tonumber(redis.call('HGET', KEYS[1], 'updatedAt') or '0') or 0
if ARGV[3] ~= '' and tostring(cur) ~= ARGV[3] then return -2 end
local now = tonumber(ARGV[2])
if now <= cur then now = cur + 1 end
redis.call('HSET', KEYS[1], 'deck', ARGV[1], 'updatedAt', now)
return 1
`;

// 칸 옮기기 (집 MOVE_HOUSE_LUA와 같다): 요트가 읽은 자리 그대로이고, 마지막 옮기기에서 cooldown이 지났고, 새 칸이 비었고,
// 12/10 다른 채널이면 그 채널에 내 배가 없을 때만 옛 칸 비우기 + 새 칸 넣기 (주인 색인도 채널을 옮긴다)
// KEYS: meta, oldBerths, newBerths, owner  ARGV: id, fromCh, fromBerth, toCh, toBerth, now, cooldownMs, owner
// 반환: 1 옮김, -1 없음, -2 새 칸에 다른 배, -3 자리가 이미 바뀜, -4 옮긴 지 얼마 안 됨, -5 그 채널에 내 배 있음
const MOVE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return -1 end
local v = redis.call('HMGET', KEYS[1], 'ch', 'berth', 'movedAt', 'updatedAt', 'owner')
if v[1] ~= ARGV[2] or v[2] ~= ARGV[3] or v[5] ~= ARGV[8] then return -3 end
local moved = tonumber(v[3] or '0') or 0
if moved > 0 and tonumber(ARGV[6]) - moved < tonumber(ARGV[7]) then return -4 end
if ARGV[4] ~= ARGV[2] then
  local o = redis.call('HGET', KEYS[4], ARGV[4])
  if o and o ~= ARGV[1] then return -5 end
end
local cur = redis.call('HGET', KEYS[3], ARGV[5])
if cur and cur ~= ARGV[1] then return -2 end
if redis.call('HGET', KEYS[2], ARGV[3]) == ARGV[1] then redis.call('HDEL', KEYS[2], ARGV[3]) end
redis.call('HSET', KEYS[3], ARGV[5], ARGV[1])
if redis.call('HGET', KEYS[4], ARGV[2]) == ARGV[1] then redis.call('HDEL', KEYS[4], ARGV[2]) end
redis.call('HSET', KEYS[4], ARGV[4], ARGV[1])
local now = tonumber(ARGV[6])
local up = tonumber(v[4] or '0') or 0
if now <= up then now = up + 1 end
redis.call('HSET', KEYS[1], 'ch', ARGV[4], 'berth', ARGV[5], 'movedAt', ARGV[6], 'updatedAt', now)
return 1
`;

// 삭제: owner가 ''이 아니면 주인이 같을 때만. 칸(이 요트일 때만)·기록·목록을 지운다.
// 칸 색인 키는 읽어 둔 채널(ARGV[3])의 것 — 그 사이 채널이 바뀌었으면 -9 (호출자가 다시 읽고 한 번 더)
// KEYS: meta, all, berths(ch), owner(읽어 둔 주인의 색인)  ARGV: id, owner, ch, 읽어 둔 주인  반환: {paid, ch, berth}, 없으면 nil
const REMOVE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return false end
local v = redis.call('HMGET', KEYS[1], 'owner', 'paid', 'ch', 'berth')
if ARGV[2] ~= '' and v[1] ~= ARGV[2] then return false end
if v[3] ~= ARGV[3] or v[1] ~= ARGV[4] then return -9 end
if v[4] and redis.call('HGET', KEYS[3], v[4]) == ARGV[1] then redis.call('HDEL', KEYS[3], v[4]) end
if redis.call('HGET', KEYS[4], v[3]) == ARGV[1] then redis.call('HDEL', KEYS[4], v[3]) end
redis.call('DEL', KEYS[1])
redis.call('ZREM', KEYS[2], ARGV[1])
return { v[2] or '0', v[3] or '0', v[4] or '0' }
`;

// 휴면 정리 (집 RECLAIM_LUA와 같은 규칙 — 주인 계정의 seenAt·presenceAt·createdAt 중 가장 늦은 것이 cutoff 이전일 때만)
// KEYS: meta, berths(ch), all, acct(주인), reclaimed(계정 단위), owner(주인 색인)  ARGV: id, owner, tier, cutoff, now, entryJson, since
// 돌려줄 기록 필드 r:{now} — 12/10 여러 척이 같은 시각에 빠지면 1ms씩 미룬다 (메모리와 같다)
// 반환: 1 비움, -1 없음·주인 다름, -2 단계 바뀜, -3 주인이 돌아옴(또는 접속 기록 없음)
const RECLAIM_LUA = `
if redis.call('HGET', KEYS[1], 'owner') ~= ARGV[2] then return -1 end
if redis.call('HGET', KEYS[1], 'tier') ~= ARGV[3] then return -2 end
local v = redis.call('HMGET', KEYS[4], 'seenAt', 'presenceAt', 'createdAt')
local last = 0
for i = 1, 3 do
  local n = tonumber(v[i] or '0') or 0
  if n > last then last = n end
end
if last == 0 then return -3 end
local since = tonumber(ARGV[7] or '0') or 0
if since > last then last = since end
if last > tonumber(ARGV[4]) then return -3 end
local pos = redis.call('HMGET', KEYS[1], 'ch', 'berth')
local berth = pos[2]
if berth and redis.call('HGET', KEYS[2], berth) == ARGV[1] then redis.call('HDEL', KEYS[2], berth) end
if pos[1] and redis.call('HGET', KEYS[6], pos[1]) == ARGV[1] then redis.call('HDEL', KEYS[6], pos[1]) end
redis.call('DEL', KEYS[1])
redis.call('ZREM', KEYS[3], ARGV[1])
local at = tonumber(ARGV[5])
while redis.call('HEXISTS', KEYS[5], 'r:' .. at) == 1 do at = at + 1 end
redis.call('HSET', KEYS[5], 'r:' .. at, ARGV[6])
return 1
`;

/** HMGET 결과 (redisClient는 이름 없는 배열, 혹시 객체로 와도 받는다) → 필드 → 값 */
function hmgetMap(got: unknown, fields: readonly string[]): Map<string, string> {
  const m = new Map<string, string>();
  fields.forEach((f, i) => {
    const v = Array.isArray(got) ? got[i] : (got as Record<string, unknown> | null)?.[f];
    if (v !== null && v !== undefined) m.set(f, String(v));
  });
  return m;
}

function pairs(flat: string[] | null): Map<string, string> {
  const m = new Map<string, string>();
  for (let i = 0; flat && i < flat.length; i += 2) m.set(flat[i], flat[i + 1]);
  return m;
}

/** 12/9 가구 천 염색 색 모양 (dyeHex 바탕 + 특수색 꼬리) */
const DECK_DYE_RE = /^#[0-9a-f]{6}(~[a-z])?$/i;

function parseDeck(raw: string | undefined): DeckPlaced[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return v
      .filter((p): p is DeckPlaced => !!p && typeof p === "object" && typeof (p as DeckPlaced).u === "string" && typeof (p as DeckPlaced).i === "string")
      .map((p) => ({ u: p.u, i: p.i, x: Number(p.x) || 0, y: Number(p.y) || 0, r: (Number(p.r) || 0) & 3, ...(typeof p.c === "string" && DECK_DYE_RE.test(p.c) ? { c: p.c } : {}) }));
  } catch {
    return [];
  }
}

/** 12/9 선박용품점 장착 (JSON — 모르는 값은 버린다, 비었으면 필드 없음) */
function gearField(raw: string | undefined): { gear?: YachtGear } {
  if (!raw) return {};
  try {
    const g = cleanGear(JSON.parse(raw));
    return Object.keys(g).length ? { gear: g } : {};
  } catch {
    return {};
  }
}

function toRecord(id: string, m: Map<string, string>): YachtRecord | null {
  if (!m.has("owner")) return null;
  const tier = Number(m.get("tier") ?? 1);
  const design = m.get("design");
  const ch = Number(m.get("ch") ?? 1);
  const color = (k: string) => {
    const v = m.get(k);
    return v ? v : null;
  };
  return {
    id,
    owner: m.get("owner")!,
    ownerName: m.get("ownerName") ?? "",
    name: m.get("name") ?? "",
    ch: isMarinaChannel(ch) ? ch : 1,
    berth: Number(m.get("berth") ?? 0),
    tier: (isYachtTier(tier) ? tier : 1) as YachtTierId,
    design: isAnyYachtDesign(design) ? design : YACHT_DEFAULT_DESIGN_ID,
    hull: color("hull"),
    accent: color("accent"),
    deck: parseDeck(m.get("deck")),
    ...gearField(m.get("gear")),
    paid: Number(m.get("paid") ?? 0) || 0,
    createdAt: Number(m.get("createdAt") ?? 0),
    updatedAt: Number(m.get("updatedAt") ?? 0),
    ...(Number(m.get("movedAt")) > 0 ? { movedAt: Number(m.get("movedAt")) } : {}),
  };
}

export class RedisYachtStore implements YachtStore {
  private redis: Redis;

  private readonly k: typeof YK;
  constructor(
    conn: { url: string; token: string },
    readonly kind: YachtKind = "yacht",
  ) {
    this.redis = redisClient(conn, kind === "dinghy" ? "yacht/dinghy" : "yacht/store");
    this.k = kind === "dinghy" ? DINGHY_YK : YK;
  }

  async get(id: string) {
    return toRecord(id, hmgetMap(await this.redis.hmget(this.k.meta(id), ...FIELDS), FIELDS));
  }

  private async records(ids: readonly string[]): Promise<YachtRecord[]> {
    if (!ids.length) return [];
    const p = this.redis.pipeline();
    for (const id of ids) p.hmget(this.k.meta(id), ...FIELDS);
    const res = await p.exec<unknown[]>();
    return ids.map((id, i) => toRecord(id, hmgetMap(res[i], FIELDS))).filter((r): r is YachtRecord => !!r);
  }

  /** 칸이 낡았으면(가리키는 배가 없거나 다른 칸) 먼저 비운다 */
  private async clearStale(ch: number, berth: number): Promise<void> {
    const holder = await this.redis.hget<string>(this.k.berths(ch), String(berth));
    if (holder) await this.redis.eval<string[], number>(CLEAR_STALE_LUA, [this.k.berths(ch), this.k.meta(String(holder))], [String(berth), String(holder), String(ch)]);
  }

  async create(n: NewYacht): Promise<YachtCreateResult> {
    await this.clearStale(n.ch, n.berth);
    const r = Number(
      await this.redis.eval<string[], number>(
        CREATE_LUA,
        [this.k.meta(n.id), this.k.berths(n.ch), this.k.all, this.k.owner(n.owner)],
        [n.id, n.owner, n.ownerName, n.name, String(n.ch), String(n.berth), n.design, String(n.paid), String(n.now), String(n.others)],
      ),
    );
    return r === 1 ? "ok" : r === -1 ? "exists" : r === -3 ? "channel_owned" : r === -4 ? "price_changed" : "berth_taken";
  }

  /** 12/10 주인 색인 (채널 → id) 중 기록과 맞는 것만. 낡은 칸(지운 배·다른 채널로 간 배)은 비운다 */
  async mine(owner: string) {
    const flat = (await this.redis.hgetall(this.k.owner(owner))) as unknown as string[] | null;
    const idx = pairs(flat);
    const list = await this.records([...new Set(idx.values())]);
    const ok = list.filter((y) => y.owner === owner && idx.get(String(y.ch)) === y.id);
    for (const [ch, id] of idx) if (!ok.some((y) => y.id === id && String(y.ch) === ch)) await this.redis.eval(CLEAR_OWNER_LUA, [this.k.owner(owner), this.k.meta(id)], [ch, id, owner]);
    return ok.sort((a, b) => a.ch - b.ch || a.createdAt - b.createdAt);
  }

  async marina(ch: number) {
    const flat = (await this.redis.hgetall(this.k.berths(ch))) as unknown as string[] | null;
    const ids = [...new Set([...pairs(flat).values()])];
    // 칸 색인과 기록이 맞는 것만 (삭제 도중·낡은 칸은 빠진다)
    return (await this.records(ids)).filter((y) => y.ch === ch && pairs(flat).get(String(y.berth)) === y.id).sort((a, b) => a.berth - b.berth);
  }

  async listAll() {
    const ids = await this.redis.zrange<string[]>(this.k.all, 0, 1999, { rev: true });
    return this.records(ids);
  }

  async upgrade(id: string, from: YachtTierId, to: YachtTierId, now: number, price: number) {
    return Number(await this.redis.eval<string[], number>(UPGRADE_LUA, [this.k.meta(id)], [String(from), String(to), String(now), String(Math.max(0, Math.floor(price)))])) === 1;
  }

  async setDesign(id: string, from: YachtDesignId, to: YachtDesignId, now: number) {
    return Number(await this.redis.eval<string[], number>(DESIGN_LUA, [this.k.meta(id)], [from, to, String(now)])) === 1;
  }

  private async setField(id: string, field: "hull" | "accent" | "name", value: string, now: number): Promise<string | null> {
    const r = (await this.redis.eval(SET_FIELD_LUA, [this.k.meta(id)], [field, value, String(now)])) as unknown;
    return Array.isArray(r) ? String(r[0] ?? "") : null;
  }

  async setDye(id: string, part: YachtDyePart, color: string | null, now: number) {
    return (await this.setField(id, part, color ?? "", now)) !== null;
  }

  async setName(id: string, name: string, now: number) {
    return this.setField(id, "name", name, now);
  }

  async setGear(id: string, gear: YachtGear, now: number) {
    const r = (await this.redis.eval(SET_FIELD_LUA, [this.k.meta(id)], ["gear", JSON.stringify(gear), String(now)])) as unknown;
    return Array.isArray(r);
  }

  async saveDeck(id: string, deck: DeckPlaced[], now: number, base?: number): Promise<DeckSaveResult> {
    const r = Number(await this.redis.eval<string[], number>(DECK_LUA, [this.k.meta(id)], [JSON.stringify(deck), String(now), base === undefined ? "" : String(base)]));
    return r === 1 ? "ok" : r === -1 ? "no_yacht" : "conflict";
  }

  async move(id: string, m: YachtMoveInput): Promise<YachtMoveResult> {
    await this.clearStale(m.ch, m.berth);
    const owner = await this.redis.hget<string>(this.k.meta(id), "owner");
    if (owner === null || owner === undefined) return "no_yacht";
    const r = Number(
      await this.redis.eval<string[], number>(
        MOVE_LUA,
        [this.k.meta(id), this.k.berths(m.fromCh), this.k.berths(m.ch), this.k.owner(String(owner))],
        [id, String(m.fromCh), String(m.fromBerth), String(m.ch), String(m.berth), String(m.now), String(m.cooldownMs), String(owner)],
      ),
    );
    return r === 1 ? "ok" : r === -1 ? "no_yacht" : r === -2 ? "taken" : r === -4 ? "cooldown" : r === -5 ? "channel_owned" : "changed";
  }

  private async drop(id: string, owner: string): Promise<{ paid: number; ch: number; berth: number } | null> {
    for (let i = 0; i < 3; i++) {
      const v = hmgetMap(await this.redis.hmget(this.k.meta(id), "ch", "owner"), ["ch", "owner"]);
      const ch = v.get("ch");
      const who = v.get("owner") ?? "";
      if (ch === undefined) return null;
      const r = (await this.redis.eval(REMOVE_LUA, [this.k.meta(id), this.k.all, this.k.berths(Number(ch)), this.k.owner(who)], [id, owner, String(ch), who])) as unknown;
      if (Number(r) === -9) continue;
      if (!Array.isArray(r)) return null;
      return { paid: Number(r[0]) || 0, ch: Number(r[1]) || 0, berth: Number(r[2]) || 0 };
    }
    return null;
  }

  async remove(id: string) {
    await this.drop(id, "");
  }

  async reclaim(id: string, r: YachtReclaimInput): Promise<YachtReclaimResult> {
    const code = Number(
      await this.redis.eval<string[], number>(
        RECLAIM_LUA,
        [this.k.meta(id), this.k.berths(r.ch), this.k.all, K.acct(r.owner), this.k.reclaimed(r.pendingKey), this.k.owner(r.owner)],
        [id, r.owner, String(r.tier), String(r.cutoff), String(r.now), JSON.stringify({ points: r.points, label: r.label }), String(r.since)],
      ),
    );
    if (code === -1) return "gone";
    if (code === -2) return "changed";
    if (code === -3) return "active";
    return { points: r.points };
  }

  async pendingReclaims(key: string): Promise<PendingReclaim[]> {
    const flat = (await this.redis.hgetall(this.k.reclaimed(key))) as unknown as string[] | null;
    const out: PendingReclaim[] = [];
    for (const [field, raw] of pairs(flat)) {
      const at = Number(field.slice(2));
      try {
        const v = JSON.parse(raw) as { points?: unknown; label?: unknown };
        if (field.startsWith("r:") && at > 0) out.push({ at, points: Number(v.points) || 0, label: String(v.label ?? "") });
      } catch {
        // 깨진 칸은 건너뛴다
      }
    }
    return out.sort((a, b) => a.at - b.at);
  }

  async settleReclaim(key: string, at: number) {
    await this.redis.hdel(this.k.reclaimed(key), `r:${at}`);
  }

  async lockReclaim(ttlMs: number) {
    return (await this.redis.set(this.k.reclaimLock, "1", { nx: true, px: ttlMs })) !== null;
  }
}
