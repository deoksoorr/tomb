import { HttpError } from "../http";
import { RpgError } from "../rpg/character";
import { skillById, isMagicBranch, type SkillId } from "../rpg/skillTree";
import { gearById } from "../rpg/catalog";
import { weaponDmgKind } from "../rpg/weapons";
import { rpgView } from "../rpg/service";
import { getRpgStore } from "../rpg/store";
import type { CharacterState, RpgView } from "../rpg/types";
import { applyEngrave, EgError, egMainSide, rollEngrave, type EgAction, type Engrave } from "./engrave";
import { emptyDeep } from "./state";
import { forgetEgLife } from "./engraveLife";

// 12/5 슬롯 각인 서버 (API: app/api/deep/engrave). 굴림은 여기서만 (화면은 결과를 받는다).
// 진주·인장·각인은 캐릭터 저장 칸(dp)에 같이 있어 캐릭터 저장 한 번으로 끝난다 (따로 읽고 쓰는 키 없음).

export type EngraveResponse = { view: RpgView; result: Engrave | null; pending: boolean; /** 등급 올리기 실패 (인장만 사라지고 그대로) */ failed?: boolean };

const rnd = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
};

/** 주력 쪽 (장신구 「물공·마공 피해」): 스킬 트리에 찍은 포인트가 많은 쪽. 없으면 낀 무기 종류 */
export function mainSideOf(c: Pick<CharacterState, "skills" | "equip">): "phys" | "mag" {
  let magic = 0;
  let phys = 0;
  for (const [id, n] of Object.entries(c.skills ?? {}) as [SkillId, number][]) {
    const def = skillById(id);
    if (!def || !n) continue;
    if (isMagicBranch(def.branch)) magic += n;
    else phys += n;
  }
  const w = c.equip.weapon ? gearById(c.equip.weapon) : undefined;
  return egMainSide(magic, phys, !!w?.style && weaponDmgKind(w.style) === "magic");
}

export async function engraveAction(acct: string, a: EgAction, now = Date.now()): Promise<EngraveResponse> {
  const store = getRpgStore();
  let out: { result: Engrave | null; pending: boolean; failed?: boolean } = { result: null, pending: false };
  let state: CharacterState;
  try {
    const r = await store.update(acct, (s) => {
      const side = mainSideOf(s);
      const done = applyEngrave(s.dp ?? emptyDeep(), a, () => rollEngrave(a.slot, side, rnd(), rnd()), rnd);
      return { state: { ...s, dp: done.dp }, result: { result: done.result, pending: done.pending, ...(done.failed ? { failed: true } : {}) } };
    });
    state = r.state;
    forgetEgLife(acct);
    out = r.result;
  } catch (e) {
    if (e instanceof EgError) throw new HttpError(e.code === "NO_PENDING" ? 409 : 400, e.code, e.message);
    if (e instanceof RpgError) throw new HttpError(e.status, e.code, e.message);
    throw e;
  }
  return { view: await rpgView(acct, store, now, state), ...out };
}
