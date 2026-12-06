"use client";

import { useEffect, useRef } from "react";
import { CHAMP_BOARDS, CHAMP_HAT, CHAMP_TITLE, champHatOf, DIR, itemName, raceAuraOf, type ChampBoard } from "@tomb/protocol";
import { CHAMP_BADGE_ONLY, champBoardPerkLines } from "@/lib/champPerks";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { OutfitStage, STAGE_H, STAGE_W } from "../shop/outfitStage";
import ItemIcon from "../ui/ItemIcon";
import styles from "./WeeklyRace.module.css";

// 레이스 창의 1위 보상 그림: 전용 모자(아이템 아이콘) + 전용 오라 미리보기(상점 입어 보기 무대에 그 랭킹 색 오라) + "지난주 ○○왕" 배지 (다음 주 한 주 동안 다는 배지) + 포인트.
// 오라 미리보기는 은은히 움직이고(초당 약 20장), 움직임 줄이기면 멈춘 그림 한 장.

/** 랭킹별 레이스 1위 오라 (레이스 오라 칸 아이템 — protocol RACE_AURA.weekly) */
const champAura = (boards: readonly ChampBoard[]) => raceAuraOf("weekly", boards) ?? "race_points";
/** 랭킹별 전용 오라 이름 (아이템 이름) */
export const CHAMP_AURA_NAME: Record<ChampBoard, string> = { points: itemName(champAura(["points"])), huntKills: itemName(champAura(["huntKills"])), fish: itemName(champAura(["fish"])) };
/** 미리보기 유령 색 (뼛빛) */
const GHOST = "#e8d9b0";
const FRAME_MS = 50;

/** 전용 오라 미리보기 (작은 캔버스). look = 입힐 꾸미기 (12/5 레이스 오라도 아이템이라 look에) */
export function AuraPreview({ look, label, scale = 1, staff = false }: { look: readonly string[]; label: string; scale?: number; /** 31번 운영자 오라 */ staff?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const key = look.join(",");
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const stage = new OutfitStage();
    const l = { color: GHOST, body: "hood", look: key ? key.split(",") : [], staff };
    const pose = { dir: DIR.down, walking: false };
    if (reduced) {
      stage.draw(ctx, 0, pose, l, true);
      return;
    }
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      last = now;
      stage.draw(ctx, now, pose, l, false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key, reduced, staff]);
  return <canvas ref={ref} className={styles.auraCanvas} width={STAGE_W} height={STAGE_H} style={scale === 1 ? undefined : { width: STAGE_W * scale, height: STAGE_H * scale }} role="img" aria-label={label} />;
}

/**
 * 한 랭킹 1위 보상 칸: 「1위 보상」 제목 + 오라 미리보기 · 모자 · 배지 · 포인트 (아래에 짧은 이름).
 * 11/17 1주일 혜택은 순위 칸 높이가 들쭉날쭉해지지 않게 칸 밖 따로 된 상자(ChampPerksBox)에 둔다
 */
export function ChampReward({ board, points }: { board: ChampBoard; points: number }) {
  const hat = CHAMP_HAT[board];
  return (
    <div className={styles.rewardBox}>
      <span className={styles.rewardHead}>1위 보상</span>
      <div className={styles.rewardRow} aria-label={`1위 보상: ${itemName(hat)}, ${CHAMP_AURA_NAME[board]}, 지난주 ${CHAMP_TITLE[board]} 배지, ${points.toLocaleString("ko-KR")}P`}>
        <AuraPreview look={[hat, champAura([board])]} label={`${CHAMP_AURA_NAME[board]} 미리보기`} />
        <div className={styles.rewardItems}>
          <span className={styles.rewardHat}>
            <ItemIcon itemId={hat} size={24} />
            <span className={styles.rewardName}>{itemName(hat)}</span>
          </span>
          <span className={styles.badge} data-board={board}>
            ♛ 지난주 {CHAMP_TITLE[board]}
          </span>
          <span className={styles.rewardPoints}>+{points.toLocaleString("ko-KR")}P</span>
          <span className={styles.rewardCaption}>
            {itemName(hat)} · {CHAMP_AURA_NAME[board]}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * 11/17 1위 1주일 혜택 상자 (레이스 칸들 아래, 명예의 전당 위): 랭킹마다 한 칸, 순위 칸과 같은 3열.
 * 1위 한 사람만 받는 개인 혜택이라는 안내를 맨 위에 (11/19 포인트 혜택은 없앴다 — lib/champPerks)
 */
export function ChampPerksBox() {
  return (
    <section className={styles.hallBox} aria-label="1위 1주일 혜택">
      {/* 11/25 운영자: 설명 문장 대신 한 줄 제목 */}
      <h3 className={styles.title}>
        1위 1주일 혜택 <span className={styles.perkWhen}>다음 주 월요일 새벽 5시부터</span>
      </h3>
      <div className={`${styles.boards} ${styles.perkGrid}`}>
        {CHAMP_BOARDS.map((board) => (
          <div key={board} className={styles.perkCol}>
            <span className={styles.badge} data-board={board}>
              {CHAMP_TITLE[board]}
            </span>
            <ul>
              {(champBoardPerkLines(board).length ? champBoardPerkLines(board) : [CHAMP_BADGE_ONLY]).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** 여러 랭킹 1위면 다관왕 오라 하나 + 다관왕 전용 모자: 2관왕 세 조합(2관왕 쌍둥이 고리 오라 · 조합마다 쌍둥이 왕관) + 3관왕(무지개 오라 · 삼관왕 대관) */
const COMBOS: readonly { boards: ChampBoard[]; name: string }[] = [
  { boards: ["points", "huntKills"], name: "포인트왕+사냥왕" },
  { boards: ["points", "fish"], name: "포인트왕+낚시왕" },
  { boards: ["huntKills", "fish"], name: "사냥왕+낚시왕" },
  { boards: ["points", "huntKills", "fish"], name: "3관왕 무지개" },
];

export function ComboAuras() {
  return (
    <ul className={styles.combo}>
      {COMBOS.map((c) => (
        <li key={c.name}>
          <AuraPreview look={[champHatOf(c.boards), champAura(c.boards)]} label={`${c.name} 오라 미리보기`} />
          <span className={styles.rewardCaption}>
            {c.name}
            <br />
            {itemName(champHatOf(c.boards))} · {itemName(champAura(c.boards))}
          </span>
        </li>
      ))}
    </ul>
  );
}
