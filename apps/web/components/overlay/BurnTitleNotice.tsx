"use client";

import { burnNeedText, perkShort, type BurnTitleDef } from "@/lib/titles";
import BurnPlate from "../account/BurnPlate";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import styles from "./BurnTitleNotice.module.css";

// 12/7 평생 소각 칭호 얻음 알림 (TitleNotice가 서버의 새 칭호 fresh 중 소각 칭호를 찾으면 이 창으로 — 한 번에 여러 단계를 넘었으면 가장 높은 것).
// 판이 불타는 무대 위에 크게(2배) 서고, 창 테가 불빛으로 일렁이며, 불똥이 오른다. 1만은 성냥불처럼 수수하게, 5만부터 불길, 100만은 태양빛.

/** 받침 있으면 을, 없으면 를 */
const eulReul = (s: string) => {
  const c = s.charCodeAt(s.length - 1) - 0xac00;
  return c >= 0 && c <= 11171 && c % 28 ? "을" : "를";
};

export default function BurnTitleNotice({ def, pending, onWear, onClose }: { def: BurnTitleDef; pending: boolean; onWear: () => void; onClose: () => void }) {
  const perk = perkShort(def);
  return (
    <Dialog kind="confirm" title="새 칭호" onClose={onClose}>
      <div className={styles.body} data-tier={def.tier}>
        <div className={styles.stage} aria-hidden="true">
          {Array.from({ length: def.tier === 1 ? 0 : 4 + def.tier * 2 }, (_, i) => (
            <i
              key={i}
              className={styles.ember}
              style={{
                left: `${8 + ((i * 37) % 84)}%`,
                animationDelay: `${-(i * 0.37) % 2.4}s`,
                animationDuration: `${1.6 + ((i * 13) % 9) / 10}s`,
              }}
            />
          ))}
          <BurnPlate tier={def.tier} name={def.name} scale={2} className={styles.plate} />
        </div>
        <p className={styles.lead}>
          새 칭호 <b className={styles.name}>「{def.name}」</b>
          {eulReul(def.name)} 얻었어요!
        </p>
        <p className={styles.how}>포인트 소각 레이스에서 평생 {burnNeedText(def.need)}를 태웠어요</p>
        {perk && (
          <p className={styles.perk}>
            <b>칭호 능력</b> {perk}
          </p>
        )}
        <p className={styles.note}>가방 [칭호]에서 언제든 바꿔 달 수 있어요. 달고 있는 칭호는 이름표 위에 떠요.</p>
        <div className={styles.actions}>
          <button type="button" className={cx(ui.button, ui.primary)} disabled={pending} onClick={onWear}>
            지금 달기
          </button>
          <button type="button" className={ui.button} onClick={onClose}>
            나중에
          </button>
        </div>
      </div>
    </Dialog>
  );
}
