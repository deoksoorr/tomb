import { getFriends } from "./store";

// 12/19 집·요트·쪽배 주인 이름은 그 기록을 만들 때(분양·정박 때) 닉네임으로 저장돼 있어, 닉네임을 바꿔도 옛 이름이 보였다.
// 저장된 기록은 그대로 두고, 읽을 때 계정의 지금 닉네임으로 덮는다.
//  - 여러 명을 한 번에 읽는다 (Redis 파이프라인 HGET — getFriends().names)
//  - 인스턴스가 OWNER_NAME_MS 동안 기억한다. 닉네임을 바꾼 인스턴스는 바로 잊는다 (forgetOwnerName)
//  - 계정 이름이 없거나(순찰선 등 계정 아님) 읽기에 실패하면 저장된 이름 그대로

export const OWNER_NAME_MS = 30_000;
const cache = new Map<string, { at: number; name: string | null }>();

export type NameReader = (ids: string[]) => Promise<(string | null)[]>;
const defaultReader: NameReader = (ids) => getFriends().names(ids);

/** 닉네임을 바꾼 계정: 이 인스턴스의 기억을 지운다 */
export function forgetOwnerName(id: string): void {
  cache.delete(id);
}

/** 시험용: 기억을 모두 지운다 */
export function clearOwnerNames(): void {
  cache.clear();
}

/** 계정 id들의 지금 닉네임 (모르면 null) */
export async function liveNames(ids: readonly string[], now = Date.now(), read: NameReader = defaultReader): Promise<Map<string, string | null>> {
  const uniq = [...new Set(ids)];
  const missing = uniq.filter((id) => {
    const c = cache.get(id);
    return !c || now - c.at >= OWNER_NAME_MS;
  });
  if (missing.length) {
    try {
      const got = await read(missing);
      if (cache.size > 20_000) cache.clear();
      missing.forEach((id, i) => cache.set(id, { at: now, name: got[i] ?? null }));
    } catch (e) {
      console.error("[ownerNames] 이름 읽기 실패", e);
    }
  }
  return new Map(uniq.map((id) => [id, cache.get(id)?.name ?? null]));
}

type Owned = { owner: string; ownerName: string };

/** 기록들의 ownerName을 지금 닉네임으로 (새 객체로 바꿔 돌려준다 — 저장소 안 객체는 건드리지 않는다) */
export async function withLiveOwnerNames<T extends Owned>(rows: T[], read?: NameReader): Promise<T[]> {
  if (!rows.length) return rows;
  const names = await liveNames(
    rows.map((r) => r.owner),
    Date.now(),
    read,
  );
  return rows.map((r) => {
    const n = names.get(r.owner);
    return n && n !== r.ownerName ? { ...r, ownerName: n } : r;
  });
}

const isOwned = (v: unknown): v is Owned => !!v && typeof v === "object" && typeof (v as Owned).owner === "string" && typeof (v as Owned).ownerName === "string";

/**
 * 저장소를 감싸 기록을 돌려주는 읽기(methods)의 ownerName을 지금 닉네임으로 바꾼다.
 * 다른 메서드는 원래 저장소에 묶어 그대로 부른다 (instanceof도 그대로)
 */
const wrapped = new WeakMap<object, object>();
export function liveOwnerStore<S extends object>(store: S, methods: readonly string[]): S {
  const hit = wrapped.get(store);
  if (hit) return hit as S;
  const set = new Set(methods);
  const proxy = new Proxy(store, {
    get(target, prop, recv) {
      const v = Reflect.get(target, prop, recv);
      if (typeof v !== "function") return v;
      if (typeof prop !== "string" || !set.has(prop)) return v.bind(target);
      return async (...args: unknown[]) => {
        const out: unknown = await v.apply(target, args);
        if (Array.isArray(out)) return out.every(isOwned) ? withLiveOwnerNames(out as Owned[]) : out;
        if (isOwned(out)) return (await withLiveOwnerNames([out]))[0];
        return out;
      };
    },
  });
  wrapped.set(store, proxy);
  return proxy;
}
