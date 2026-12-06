"use client";

import { useState } from "react";
import { CHAMP_AURA_OFF } from "@tomb/protocol";
import { api, errorMessage } from "@/lib/api";
import { useMe } from "@/lib/hooks/useMe";
import { showToast } from "@/lib/hooks/useToasts";
import { applyStyle } from "./actions";
import styles from "./BagDialog.module.css";

/**
 * 코디 창의 "운영자 오라 보이기" (기본 켜짐) — 31번 운영자에게만 보인다. 끄면 운영자 오라가 내 화면·다른 사람 화면에서 숨는다.
 * 12/5 레이스 1위 오라는 아이템(꾸미기 [레이스 오라] 칸)이 되어 이 줄로 끄지 않는다 — 칸에서 벗고 낀다
 */
export default function ChampAuraToggle() {
  const { me } = useMe();
  const [pending, setPending] = useState(false);
  if (me?.staff !== true) return null;
  const on = !((me.champ ?? 0) & CHAMP_AURA_OFF);
  const toggle = async () => {
    setPending(true);
    try {
      applyStyle(await api.champAura(!on));
      showToast(on ? "운영자 오라를 숨겼어요." : "운영자 오라를 다시 켰어요.");
    } catch (e) {
      showToast(errorMessage(e));
    } finally {
      setPending(false);
    }
  };
  return (
    <label className={styles.champAura}>
      <input type="checkbox" checked={on} disabled={pending} onChange={() => void toggle()} />
      <span>
        운영자 오라 보이기 <span className={styles.champAuraNote}>(운영자 · 다른 사람 화면에도)</span>
      </span>
    </label>
  );
}
