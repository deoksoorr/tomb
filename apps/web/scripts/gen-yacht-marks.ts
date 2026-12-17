// 12/12 요트 표식 (돌기 그림 굽기용): 동쪽 손그림(game/sea/yacht/yachtArt — 원본)의 낚시 깃발 기둥·고물 깃대·선장 의자 자리를
// scripts/yacht-turn/marks.json으로 쓴다. 굽기(scripts/yacht-turn/bake.py)가 3D 모형의 깃발·깃대를 이 자리에 세워
// 16각 어디서나 손그림과 같은 갑판 자리를 실제로 돌린 곳에 나오게 한다 (검증: game/sea/yacht/yachtTurnMarks.test.ts).
// 그림이 바뀌면 다시 돌리고 다시 굽는다: `npx tsx apps/web/scripts/gen-yacht-marks.ts && python3 apps/web/scripts/yacht-turn/bake.py`
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DINGHY_ART_DESIGNS, yachtArt, type YachtDesign } from "../game/sea/yacht/yachtArt";

const out = fileURLToPath(new URL("./yacht-turn/marks.json", import.meta.url));
const table: Record<string, { id: string; x: number; y: number; z: number }[]> = {};
for (const d of ["modern", "runabout", "catamaran", "trawler", "party"] as YachtDesign[])
  for (const t of [1, 2, 3] as const) table[`${d}${t}`] = (yachtArt(t, { design: d }).marks ?? []).filter((m) => m.id === "staff" || m.id === "helm" || /^f\d$/.test(m.id));
// 12/13 운영자 어업지도단속선 (1단계 한 장)
table.patrol1 = (yachtArt(1, { design: "patrol" }).marks ?? []).filter((m) => m.id === "staff" || m.id === "helm" || /^f\d$/.test(m.id));
// 12/16 1인 쪽배 3안 (1단계 한 장씩 — staff = 고물 등불 꼭대기)
for (const d of DINGHY_ART_DESIGNS) table[`${d}1`] = (yachtArt(1, { design: d }).marks ?? []).filter((m) => m.id === "staff" || m.id === "helm" || /^f\d$/.test(m.id));
writeFileSync(out, `${JSON.stringify(table, null, 1)}\n`);
console.log(`yacht marks → ${out}`);
