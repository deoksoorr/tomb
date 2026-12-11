import { notFound } from "next/navigation";
import YachtUiPreview from "./YachtUiPreview";

// 12/9 달물결 마리나 창 시안 (개발 확인용 — 실서버 404): ?view=buy 요트 분양 창(분양 사무소 창 모양 그대로) · ?view=shop 선박용품점 창(상점 창 모양 그대로).
// 서버·저장 없음 — 그림과 칸 자리만. 실제 구현 때 HousingOffice·ShopDialog에 붙인다.
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <YachtUiPreview />;
}
