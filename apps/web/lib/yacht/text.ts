import { hasBanned, type TextCheck } from "../housing/text";
import { YACHT_NAME_MAX } from "./catalog";

// 12/9 배 이름 검사. 금칙어는 닉네임·집 이름과 같은 목록 (lib/housing/text hasBanned → @tomb/protocol checkName).
// 빈 이름 = 안 지음 (이름표엔 단계 이름 — catalog yachtDefaultName)

const INVISIBLE_RE = new RegExp("[\\u0000-\\u001f\\u007f\\u200b-\\u200f\\u2028-\\u202e\\u2060-\\u206f\\ufeff]", "g");
const NAME_RE = /^[가-힣A-Za-z0-9 _'·.,!?~&()-]+$/;

export function checkYachtName(raw: unknown): TextCheck {
  if (raw === undefined || raw === null) return { ok: true, text: "" };
  if (typeof raw !== "string") return { ok: false, reason: "배 이름을 다시 적어 주세요." };
  const text = raw.normalize("NFC").replace(INVISIBLE_RE, " ").replace(/\s+/g, " ").trim();
  if (!text) return { ok: true, text: "" };
  if ([...text].length > YACHT_NAME_MAX) return { ok: false, reason: `배 이름은 ${YACHT_NAME_MAX}자까지 지을 수 있어요.` };
  if (!NAME_RE.test(text)) return { ok: false, reason: "배 이름에는 한글, 영문, 숫자, 공백과 몇 가지 문장부호만 쓸 수 있어요." };
  if (hasBanned(text)) return { ok: false, reason: "쓸 수 없는 단어가 들어 있어요." };
  return { ok: true, text };
}
