import { checkMegaphoneText } from "@/lib/megaphone";
import { SIGN_TEXT_MAX, signLen } from "./rules";

// 12/18 전광판 문구 검사 (서버 bookSign과 창이 같이 쓴다 — 창은 입력하는 동안 미리 알려 준다).
// 검사 자체는 확성기와 같다 (lib/megaphone checkMegaphoneText). 이유 문구만 전광판에 맞게 바꾼다.

export type SignTextCheck = { ok: true; text: string } | { ok: false; reason: string };

export function checkSignText(raw: unknown): SignTextCheck {
  if (signLen(raw) > SIGN_TEXT_MAX) return { ok: false, reason: `${SIGN_TEXT_MAX}자까지예요.` };
  const c = checkMegaphoneText(raw);
  if (c.ok) return c;
  const r = c.reason;
  if (r.startsWith("외칠 말을")) return { ok: false, reason: "전광판 문구를 적어 주세요." };
  if (r.startsWith("링크")) return { ok: false, reason: "링크는 걸 수 없어요." };
  if (r.startsWith("같은 글자")) return { ok: false, reason: "같은 글자는 7번까지 이어 쓸 수 있어요." };
  if (r.startsWith("쓸 수 없는")) return { ok: false, reason: "쓸 수 없는 말이 들어 있어요." };
  return { ok: false, reason: r };
}
