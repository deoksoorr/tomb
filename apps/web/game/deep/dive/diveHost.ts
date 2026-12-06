import type { DiveFinishResponse } from "@/lib/deep/dive";
import { diveBag, type DiveResult } from "@/lib/deep/diveRules";
import type { DeepFinishResponse } from "@/lib/deep/service";
import { bridge } from "../../bridge";
import { deepAmbient } from "../deepAudio";
import { DIVE_ZONE_LOOPS } from "../deepSound";
import type { DeepResultEv } from "../types";

// 12/5 심해 잠수 — 진입·결과 씬(DeepHostScene)이 잠수 판에서만 부르는 것 (그 씬은 여러 행선지가 같이 고치는 곳이라 잠수 몫은 여기 모은다).

/** 환경음: 깊이 구간 5개마다 다른 루프 (얕은 바다 → 심연) — 구간이 바뀌면 1.5초에 걸쳐 바꿔 낀다. 돌려준 함수로 끈다 */
export function startDiveAudio(): () => void {
  const loops = DIVE_ZONE_LOOPS.map((id) => deepAmbient(id, 0.85));
  let cur = -1;
  const set = (z: number) => {
    if (z === cur) return;
    cur = z;
    loops.forEach((l, i) => l.set(i === z ? 0.85 : 0));
  };
  set(0);
  const off = bridge.on("deep:dive", (h) => set(h.zone));
  return () => {
    off();
    for (const l of loops) l.destroy();
  };
}

/** 판 끝 결과 창에 싣는 잠수 몫 (깊이·가방·끝 모양 + 서버 응답) */
export function diveResultOf(r: Pick<DiveResult, "kills"> & Partial<Pick<DiveResult, "depth" | "surfaced" | "gateMs">>, res: DeepFinishResponse | null): NonNullable<DeepResultEv["dive"]> {
  const depth = Math.floor(r.depth ?? 0);
  return { info: (res as DiveFinishResponse | null)?.dive ?? null, end: r.surfaced ? "surface" : "rescue", depth, bag: diveBag({ depth, gates: r.gateMs?.length ?? 0, kills: r.kills ?? {} }).total };
}
