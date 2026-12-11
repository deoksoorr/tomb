"use client";

import { useState } from "react";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import { meStore, useMe } from "@/lib/hooks/useMe";
import { readItem, writeItem } from "@/lib/storage";
import { openSeaGuideKey, openSeaGuideSteps } from "@/lib/yacht/openSeaGuide";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import styles from "../overlay/Tutorial.module.css";
import own from "./OpenSeaGuide.module.css";

// 12/11 운영자 「어군에서 낚시를 해야 할 의미를 줘야 할 것 같은데, 안내문 같은 거라도」: 먼바다에 처음 나가면 한 번 (계정마다 — 이 기기 저장소).
// 첫 방문 안내 카드(components/overlay/Tutorial)와 같은 모양·자리 (아래 가운데) — 어군 · 큰 어군 · 찾는 법 · 자동 낚시 네 장, [건너뛰기]·[확인]으로 닫는다.

/** 먼바다에 나가 있는 동안, 아직 안 봤으면 */
export default function OpenSeaGuide({ touch, blocked }: { touch: boolean; /** 다른 첫 안내(첫 방문 안내·프롤로그)가 떠 있으면 기다린다 */ blocked: boolean }) {
  const { me } = useMe();
  const atSea = useBridgeValue("openSea:mini") != null;
  const key = openSeaGuideKey(me?.accountId);
  const [done, setDone] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [steps] = useState(() => openSeaGuideSteps(touch));
  if (!me || !atSea || blocked || done === key || readItem(key)) return null;
  const step = steps[index];
  const last = index === steps.length - 1;
  const finish = () => {
    writeItem(openSeaGuideKey(meStore.getSnapshot().me?.accountId), "1");
    setDone(key);
  };
  return (
    <section className={cx(styles.card, own.lift)} aria-label="먼바다 안내">
      <div className={styles.head}>
        <h2 className={styles.title}>{step.title}</h2>
        <button type="button" className={styles.skip} onClick={finish}>
          건너뛰기
        </button>
      </div>
      <p className={styles.text} aria-live="polite">
        {step.text}
      </p>
      <div className={styles.foot}>
        <ol className={styles.dots} aria-label={`${steps.length}장 중 ${index + 1}장`}>
          {steps.map((s, i) => (
            <li key={s.title} className={styles.dot} data-on={i === index} data-done={i < index} />
          ))}
        </ol>
        <button type="button" className={cx(ui.button, ui.primary)} onClick={last ? finish : () => setIndex(index + 1)}>
          {last ? "확인" : "다음"}
        </button>
      </div>
    </section>
  );
}
