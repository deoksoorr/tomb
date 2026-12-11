// 12/9 요트 갑판 자리표 만들기: game/sea/yacht/yachtArt(그림)에서 걷는 줄(deckSpan)·낚시 자리(seats)·오르는 곳(board)을 뽑아
// packages/protocol/src/yachtDeckGeom.ts로 쓴다 (실시간 서버가 그림 코드를 부르지 않고 같은 판정을 하게).
// 그림이 바뀌면 다시 돌린다: `npx tsx apps/web/scripts/gen-yacht-deck.ts` (game/sea/yacht/yachtDeck.test.ts가 어긋나면 알려 준다)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { yachtDeckGeomTable } from "../game/sea/yacht/yachtDeckGen";

const out = fileURLToPath(new URL("../../../packages/protocol/src/yachtDeckGeom.ts", import.meta.url));
const table = yachtDeckGeomTable();
const lines = Object.entries(table).map(([k, g]) => `  ${k}: ${JSON.stringify(g)},`);
writeFileSync(
  out,
  [
    "// 12/9 자동 생성 (apps/web/scripts/gen-yacht-deck.ts) — 손으로 고치지 말 것. 그림 game/sea/yacht/yachtArt에서 뽑은 갑판 자리표.",
    "// 키 = 디자인 + 단계. w·h = 그림 크기, hb = 선체 상자 [x, y, w, h], x0 = 걷는 줄 첫 x, sp = 걷는 칸 [같은 줄 수, 토막 수 k, 북1, 남1, … 북k, 남k] 줄여 쓰기 (k = 0 못 걷는 줄 — 12/11 한 줄에 여러 토막),",
    "// seats = 낚시 자리 [x, y, 보는 쪽 0 아래·1 오른쪽(뱃머리)·2 위·3 왼쪽], board = 오르는 곳 [x, y], helm = 키 [x, y, 들어 올림]. 좌표는 그림 왼쪽 위 기준 (고물 왼쪽 · 뱃머리 오른쪽)",
    "import type { YachtGeomRaw } from \"./yachtDeck\";",
    "",
    "export const YACHT_GEOM_RAW: Record<string, YachtGeomRaw> = {",
    ...lines,
    "};",
    "",
  ].join("\n"),
);
console.log(`yacht deck geom → ${out} (${lines.length})`);
