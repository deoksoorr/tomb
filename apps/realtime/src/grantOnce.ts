// 11/29 증서 한 번만 (채널을 건너): 폭죽·바베큐·좌대 증서 nonce를 로비 DO 한 곳에 적는다.
// 채널 DO마다 따로 적던 것(ChannelDO claimNonce)만으로는 같은 증서를 60초 안에 다른 채널에서 또 쓸 수 있었다.
// 증서는 만료(exp, 발급 60초) 뒤엔 검증에서 걸러지므로 그때까지만 기억한다.

/** 로비 storage 키 앞붙임 */
export const GRANT_ONCE_PREFIX = "go:";
/** 기억 상한 (증서 수명보다 길게 적혀 와도 이만큼만) */
export const GRANT_ONCE_MAX_MS = 10 * 60_000;
/** 지난 기록 정리 간격 */
const SWEEP_MS = 60_000;
const KEY_RE = /^[a-z]:[A-Za-z0-9_-]{1,32}$/;

export type GrantOnceKv = {
  get(key: string): number | undefined;
  put(key: string, until: number): void;
  delete(key: string): void;
  list(prefix: string): Iterable<[string, number]>;
};

export class GrantOnce {
  private sweepAt = 0;
  constructor(private readonly kv: GrantOnceKv) {}

  /** key를 until(ms)까지 「쓴 증서」로 적는다. 이미 적혀 있으면 false. 모양이 이상한 key는 막지 않는다(true — 채널 DO 기록이 남는다) */
  claim(key: string, until: number, now = Date.now()): boolean {
    if (typeof key !== "string" || !KEY_RE.test(key) || typeof until !== "number" || !Number.isFinite(until)) return true;
    const k = GRANT_ONCE_PREFIX + key;
    const prev = this.kv.get(k);
    if (prev !== undefined && prev > now) return false;
    this.kv.put(k, Math.min(Math.max(until, now + 1_000), now + GRANT_ONCE_MAX_MS));
    if (now >= this.sweepAt) {
      this.sweepAt = now + SWEEP_MS;
      for (const [kk, exp] of this.kv.list(GRANT_ONCE_PREFIX)) if (exp <= now) this.kv.delete(kk);
    }
    return true;
  }
}
