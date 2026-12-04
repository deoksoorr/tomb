import type { IngLine } from "@/lib/cooking/view";
import { cx } from "../ui/cx";
import fc from "./FoodCard.module.css";

// 12/4 재료 칸마다 한 줄: 「볼락 · 바다 낚시」 · 「어떤 뿌리 · 숲 채집」 (모르는 레시피 힌트) · 「고등어 ×3 · 바다 낚시」 (아는 레시피).
// 레시피 북 카드(요리 창)와 도감 [요리] 자세히가 같이 쓴다. 얻는 곳은 이끼색으로 이어 쓰고, 넘치면 둘째 줄부터 들여 쓴다.

export default function IngLines({ lines, className }: { lines: readonly IngLine[]; className?: string }) {
  return (
    <ul className={cx(fc.ingLines, className)}>
      {lines.map((l, i) => (
        <li key={i} data-group={l.exact ? undefined : ""}>
          <span>
            {l.label}
            {l.qty ? ` ×${l.qty}` : ""}
          </span>
          <span className={fc.ingMaps}>{l.src}</span>
        </li>
      ))}
    </ul>
  );
}
