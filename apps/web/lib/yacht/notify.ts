import { runAfter } from "@/lib/analyticsService";
import { homesNotify } from "@/lib/ban";

// 12/9 마리나 칸 바뀜 알림: 분양·단계·디자인·염색·이름·칸 옮기기·휴면 정리가 끝나면 그 채널에 한 번 (집 바뀜 알림 homes 경로 그대로 — zone "marina").
// 실시간 서버 /internal/homes → 그 채널 화면들이 같은 v로 /api/yacht/berths?ch&v=를 다시 받는다. 응답 뒤에 보내고, 실패해도 저장은 그대로 (5분 주기에 보인다)

export function notifyMarina(ch: number | null | undefined, now = Date.now()): void {
  if (!ch || !Number.isInteger(ch) || ch < 1) return;
  runAfter(() => homesNotify(ch, "marina", now));
}
