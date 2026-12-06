import { PERMANENT_UNTIL } from "@tomb/protocol";
import { env } from "../env";
import { HttpError } from "../http";
import { recordLook } from "../lookRank";
import { getAccounts } from "../store";
import { lookGrant, lookOf, loadMe } from "../store/accounts";
import { getStyleStore } from "../store/style";
import { getRpgStore } from "../rpg/store";
import { RpgError } from "../rpg/character";
import type { Me } from "../types";
import { emptyDeep } from "./state";
import { MATE_COLORS, MATE_FISH, MATE_SCALE_MAX, mateItemId, mateOfItem, mateRecolorCheck, type MateSpecies } from "./mates";

// 12/5 달물결 심해 동료 물고기 서버 (지급·비늘 색 바꾸기). 표·굴림·효과는 lib/deep/mates (Phaser·저장소 없음).
//  - 물고기 = 꾸미기 아이템 (칸 mate, 영구). 지급은 영구 꾸미기 구매와 같은 원자적 확인을 0P로 (이미 그 종 기본색을 가졌으면 "owned")
//  - 비늘 = 캐릭터 저장 칸 dp.fs (진주·인장과 같은 칸 — 따로 읽고 쓰는 키가 없다)

export type MateGrant = { kind: "new" | "scale"; species: MateSpecies; scales: number };

const http = async <T>(p: Promise<T>): Promise<T> => {
  try {
    return await p;
  } catch (e) {
    if (e instanceof RpgError) throw new HttpError(e.status, e.code, e.message);
    throw e;
  }
};

/** 비늘 더하기 (상한에서 자른다) — 캐릭터 저장 1번 */
async function addScales(acct: string, n: number): Promise<number> {
  const r = await http(
    getRpgStore().update(acct, (s) => {
      const dp = s.dp ?? emptyDeep();
      const fs = Math.max(0, Math.min(MATE_SCALE_MAX, (dp.fs ?? 0) + n));
      return { state: { ...s, dp: { ...dp, fs } }, result: fs };
    }),
  );
  return r.result;
}

/**
 * 판 보상 동료 물고기 지급 (각 심해 판 끝이 rollMateFish로 한 마리가 나왔을 때 부른다): 처음 만난 종이면 기본색을 영구 꾸미기로
 * (벗어 둔 꾸미기에 들어간다 — 꾸미기 창 [펫] 칸 아래 「동료 물고기」에서 끼운다), 이미 그 종이 있으면 비늘 +1.
 * 저장소: 처음이면 꾸미기 확인·넣기 1번, 또 나오면 그것 + 캐릭터 저장 1번
 */
export async function grantMateFish(acct: string, species: MateSpecies, now = Date.now()): Promise<MateGrant> {
  const r = await getStyleStore(getAccounts()).buyPermanent(acct, mateItemId(species), "mate", 0, PERMANENT_UNTIL, `deep:동료 물고기 ${species}`, now);
  if (r === "ok") {
    const me = await loadMe(getAccounts(), acct, now);
    await recordLook(acct, me, { now }).catch(() => undefined);
    const c = await getRpgStore().get(acct);
    return { kind: "new", species, scales: c.dp?.fs ?? 0 };
  }
  return { kind: "scale", species, scales: await addScales(acct, 1) };
}

/** 가진 물고기 아이템 (착용 중·벗어 둔 것 — 영구) */
export function ownedMateIds(me: Pick<Me, "equipped" | "stash">, now = Date.now()): string[] {
  return [...me.equipped, ...me.stash].filter((e) => e.until > now && mateOfItem(e.itemId)).map((e) => e.itemId);
}
/** 종마다 가진 색 번호 */
export function ownedColors(ids: readonly string[], species: MateSpecies): number[] {
  return ids.flatMap((id) => {
    const m = mateOfItem(id);
    return m && m.species === species ? [m.color] : [];
  });
}

export type MateRecolorResponse = { me: Me; lookGrant: string; scales: number; itemId: string };

/**
 * 비늘 10개로 그 종의 새 색을 영구로 연다 (도감 [동료 물고기] 탭). 비늘을 먼저 빼고, 꾸미기 넣기가 실패하면 되돌린다.
 * 연 색은 바로 끼운다 (지금 끼운 물고기는 벗어 둔 쪽으로)
 */
export async function recolorMate(acct: string, species: MateSpecies, color: number, now = Date.now()): Promise<MateRecolorResponse> {
  const accounts = getAccounts();
  const me0 = await loadMe(accounts, acct, now);
  const owned = ownedColors(ownedMateIds(me0, now), species);
  const c0 = await getRpgStore().get(acct);
  const v = mateRecolorCheck(species, color, owned, c0.dp?.fs ?? 0);
  if (!v.ok) throw new HttpError(409, v.code, v.message);
  // 비늘 빼기 (그사이 줄었으면 거절)
  const paid = await http(
    getRpgStore().update(acct, (s) => {
      const dp = s.dp ?? emptyDeep();
      const fs = dp.fs ?? 0;
      if (fs < v.cost) return { state: s, result: false };
      return { state: { ...s, dp: { ...dp, fs: fs - v.cost } }, result: true };
    }),
  );
  if (!paid.result) throw new HttpError(409, "NO_SCALES", `비늘이 모자라요.`);
  const itemId = mateItemId(species, color);
  const r = await getStyleStore(accounts).buyPermanent(acct, itemId, "mate", 0, PERMANENT_UNTIL, `deep:동료 물고기 색 ${itemId}`, now);
  if (r !== "ok") {
    await addScales(acct, v.cost);
    throw new HttpError(409, "HAVE_COLOR", "이미 가진 색이에요.");
  }
  // 바로 끼운다 (벗어 둔 꾸미기에 들어갔다)
  await accounts.wear(acct, itemId, "mate", now);
  const me = await loadMe(accounts, acct, now);
  await recordLook(acct, me, { now }).catch(() => undefined);
  return { me, lookGrant: await lookGrant(env.joinSecret(), acct, lookOf(me), now, me), scales: paid.state.dp?.fs ?? 0, itemId };
}

export type MateDexEntry = { species: MateSpecies; colors: number[]; worn: number | null };
export type MateDexResponse = { scales: number; fish: MateDexEntry[] };

/** 도감 [동료 물고기] 탭: 가진 종·색·끼운 색·비늘 */
export async function mateDex(acct: string, now = Date.now()): Promise<MateDexResponse> {
  const [me, c] = await Promise.all([loadMe(getAccounts(), acct, now), getRpgStore().get(acct)]);
  const ids = ownedMateIds(me, now);
  const worn = me.equipped.find((e) => e.until > now && mateOfItem(e.itemId));
  const wm = worn ? mateOfItem(worn.itemId) : null;
  return {
    scales: c.dp?.fs ?? 0,
    fish: (Object.keys(MATE_FISH) as MateSpecies[]).map((s) => ({ species: s, colors: ownedColors(ids, s).sort((a, b) => a - b), worn: wm && wm.species === s ? wm.color : null })),
  };
}

/** 로컬 도우미: 물고기 지급 (처음이면 기본색, 이미 있으면 비늘 — 판 보상과 같은 길) */
export async function devGrantMates(acct: string, species: readonly MateSpecies[], now = Date.now()): Promise<MateGrant[]> {
  const out: MateGrant[] = [];
  for (const s of species) out.push(await grantMateFish(acct, s, now));
  return out;
}
/** 로컬 도우미: 비늘 넣기 */
export const devScales = (acct: string, n: number) => addScales(acct, n);
export const MATE_COLOR_COUNT = MATE_COLORS;
