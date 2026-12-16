import type { Redis } from "@upstash/redis";
import { redisClient } from "../redisUsage";
import { env } from "../env";

// 12/15 관리자 패스키(WebAuthn) 저장소. ADMIN_PASSKEY=on일 때만 쓴다 (lib/adminPasskey).
// Redis 키:
//  - admin:passkeys  HASH credential id(base64url) → JSON {publicKey(base64url COSE), counter, name, createdAt, lastUsedAt, transports}
//  - admin:passkey:chal:<reg|auth>:<challenge>  문자열 "1", 5분 뒤 사라짐. 확인할 때 DEL로 지워 한 번만 쓴다

export const PASSKEYS_KEY = "admin:passkeys";
export const CHALLENGE_TTL_SEC = 5 * 60;
const challengeKey = (kind: ChallengeKind, challenge: string) => `admin:passkey:chal:${kind}:${challenge}`;

export type ChallengeKind = "reg" | "auth";

export type PasskeyRecord = {
  id: string;
  publicKey: string;
  counter: number;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
  transports?: string[];
};

export interface PasskeyStore {
  /** 등록한 순서 */
  list(): Promise<PasskeyRecord[]>;
  get(id: string): Promise<PasskeyRecord | null>;
  count(): Promise<number>;
  put(rec: PasskeyRecord): Promise<void>;
  /** 없었으면 false */
  remove(id: string): Promise<boolean>;
  saveChallenge(kind: ChallengeKind, challenge: string): Promise<void>;
  /** 있으면 지우고 true (한 번만). 없거나 5분이 지났으면 false */
  takeChallenge(kind: ChallengeKind, challenge: string): Promise<boolean>;
}

const byCreated = (a: PasskeyRecord, b: PasskeyRecord) => a.createdAt - b.createdAt || a.id.localeCompare(b.id);

export class MemoryPasskeys implements PasskeyStore {
  private map = new Map<string, PasskeyRecord>();
  private challenges = new Map<string, number>();
  constructor(private now: () => number = Date.now) {}
  async list(): Promise<PasskeyRecord[]> {
    return [...this.map.values()].map((r) => ({ ...r })).sort(byCreated);
  }
  async get(id: string): Promise<PasskeyRecord | null> {
    const r = this.map.get(id);
    return r ? { ...r } : null;
  }
  async count(): Promise<number> {
    return this.map.size;
  }
  async put(rec: PasskeyRecord): Promise<void> {
    this.map.set(rec.id, { ...rec });
  }
  async remove(id: string): Promise<boolean> {
    return this.map.delete(id);
  }
  async saveChallenge(kind: ChallengeKind, challenge: string): Promise<void> {
    const t = this.now();
    for (const [k, exp] of this.challenges) if (exp <= t) this.challenges.delete(k);
    this.challenges.set(challengeKey(kind, challenge), t + CHALLENGE_TTL_SEC * 1000);
  }
  async takeChallenge(kind: ChallengeKind, challenge: string): Promise<boolean> {
    const k = challengeKey(kind, challenge);
    const exp = this.challenges.get(k);
    this.challenges.delete(k);
    return exp !== undefined && exp > this.now();
  }
}

function parse(id: string, raw: unknown): PasskeyRecord | null {
  try {
    const r = (typeof raw === "string" ? JSON.parse(raw) : raw) as Partial<PasskeyRecord> | null;
    if (!r || typeof r.publicKey !== "string") return null;
    return {
      id,
      publicKey: r.publicKey,
      counter: Number(r.counter) || 0,
      name: typeof r.name === "string" ? r.name : "패스키",
      createdAt: Number(r.createdAt) || 0,
      lastUsedAt: typeof r.lastUsedAt === "number" ? r.lastUsedAt : null,
      ...(Array.isArray(r.transports) ? { transports: r.transports.filter((t): t is string => typeof t === "string") } : {}),
    };
  } catch {
    return null;
  }
}

export class RedisPasskeys implements PasskeyStore {
  private redis: Redis;
  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "adminPasskeys");
  }
  async list(): Promise<PasskeyRecord[]> {
    const raw = (await this.redis.hgetall(PASSKEYS_KEY)) as unknown;
    const out: PasskeyRecord[] = [];
    // redisClient의 HGETALL은 [키, 값, …] 배열로 올 수 있다 (객체여도 받는다)
    if (Array.isArray(raw)) {
      for (let i = 0; i + 1 < raw.length; i += 2) {
        const r = parse(String(raw[i]), raw[i + 1]);
        if (r) out.push(r);
      }
    } else if (raw && typeof raw === "object") {
      for (const [k, v] of Object.entries(raw)) {
        const r = parse(k, v);
        if (r) out.push(r);
      }
    }
    return out.sort(byCreated);
  }
  async get(id: string): Promise<PasskeyRecord | null> {
    const raw = (await this.redis.hget(PASSKEYS_KEY, id)) as unknown;
    return raw == null ? null : parse(id, raw);
  }
  async count(): Promise<number> {
    return Number(await this.redis.hlen(PASSKEYS_KEY)) || 0;
  }
  async put(rec: PasskeyRecord): Promise<void> {
    const { id, ...rest } = rec;
    await this.redis.hset(PASSKEYS_KEY, { [id]: JSON.stringify(rest) });
  }
  async remove(id: string): Promise<boolean> {
    return Number(await this.redis.hdel(PASSKEYS_KEY, id)) > 0;
  }
  async saveChallenge(kind: ChallengeKind, challenge: string): Promise<void> {
    await this.redis.set(challengeKey(kind, challenge), "1", { ex: CHALLENGE_TTL_SEC });
  }
  async takeChallenge(kind: ChallengeKind, challenge: string): Promise<boolean> {
    // DEL은 원자적이라 같은 챌린지를 두 요청이 동시에 써도 하나만 1을 받는다
    return Number(await this.redis.del(challengeKey(kind, challenge))) === 1;
  }
}

const g = globalThis as typeof globalThis & { __tombAdminPasskeys?: PasskeyStore };

/** 계정 저장소와 같은 백엔드 (Redis가 있으면 Redis, 없으면 메모리) */
export function getPasskeyStore(): PasskeyStore {
  const cur = g.__tombAdminPasskeys;
  const conn = env.redis();
  if (conn) return cur instanceof RedisPasskeys ? cur : (g.__tombAdminPasskeys = new RedisPasskeys(conn));
  if (cur instanceof MemoryPasskeys) return cur;
  // 개발 중 모듈을 다시 불러와도(또는 proxy와 라우트가 따로 불러와도) 같은 Map을 이어 쓴다
  return (g.__tombAdminPasskeys = cur ? Object.assign(new MemoryPasskeys(), cur) : new MemoryPasskeys());
}
