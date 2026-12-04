"use client";

import { FIRST_STEPS } from "@/lib/retain";
import type { StaffDexView } from "@/lib/staffDex";
import {
  STORY_BEAT_LABEL,
  STORY_CHS,
  STORY_PLACE,
  STORY_TITLE,
  STORY2_REWARD_NAME,
  STORY3_TITLE_NAME,
  STORY4_TITLE_NAME,
  storyClaimed,
  storyDone,
  storyOpened,
  storyOrder,
  storySeen,
  storySteps,
  type StoryCh,
} from "@/lib/story";
import { seenHas, STORY1_BEAT_LABEL, STORY1_BEATS, STORY1_TITLE, STORY1_TITLE_NAME } from "@/lib/story1";
import { InfoCard } from "../ui/InfoBlocks";
import ui from "../ui/ui.module.css";
import styles from "../overlay/StoryTalk.module.css";

// 12/4 운영자가 남의 도감 [이야기] 칸을 볼 때 (읽기만 — 다시 읽기·받기 버튼 없음). 내 칸은 overlay/StoryTalk의 Story1Card·StoryChapterCard.

const REWARD: Readonly<Record<1 | StoryCh, string>> = {
  1: `칭호 「${STORY1_TITLE_NAME}」`,
  2: `꾸미기 「${STORY2_REWARD_NAME}」`,
  3: `칭호 「${STORY3_TITLE_NAME}」`,
  4: `칭호 「${STORY4_TITLE_NAME}」`,
};

export default function StaffStoryView({ story }: { story: StaffDexView["story"] }) {
  const { prologueSeen: fresh, story1, view: v } = story;
  const readable1 = STORY1_BEATS.filter((b) => seenHas(story1.seen, b));
  const firstDone = FIRST_STEPS.filter((s) => (story1.firstMask & s.bit) !== 0).length;
  const claim = (ch: 1 | StoryCh) => (storyClaimed(v, ch) ? `읽고 받음: ${REWARD[ch]}` : `읽고 받기 안 함 (${REWARD[ch]})`);
  return (
    <>
      <InfoCard title="프롤로그 · 퇴근하지 못한 밤" aside={fresh ? "봄" : "안 봄"}>
        <p className={ui.hint}>
          {fresh ? "프롤로그를 본 새 계정이에요. 장면이 저절로 떠요." : "프롤로그 전 옛 계정이에요. 도감에서 장마다 읽고 보상을 한 번 받아요."}
        </p>
      </InfoCard>
      <InfoCard title={STORY1_TITLE} aside={story1.done ? "완료" : fresh ? `진행 중 ${firstDone}/${FIRST_STEPS.length}` : "옛 계정"}>
        <p className={ui.hint}>{readable1.length ? `본 장면: ${readable1.map((b) => STORY1_BEAT_LABEL[b]).join(" · ")}` : "본 장면이 없어요."}</p>
        {!story1.done && fresh && (
          <p className={ui.hint}>
            {firstDone
              ? `끝낸 첫 걸음: ${FIRST_STEPS.filter((s) => (story1.firstMask & s.bit) !== 0)
                  .map((s) => s.label)
                  .join(" · ")}`
              : "끝낸 첫 걸음이 없어요."}
          </p>
        )}
        {(!fresh || storyClaimed(v, 1)) && <p className={ui.hint}>{claim(1)}</p>}
      </InfoCard>
      {STORY_CHS.map((ch) => {
        const done = storyDone(v.p, ch);
        const opened = storyOpened(v.p, ch);
        const labels = STORY_BEAT_LABEL[ch] as Readonly<Record<string, string>>;
        const beats = storyOrder(ch).filter((b) => storySeen(v, ch, b));
        const steps = storySteps(v, ch);
        return (
          <InfoCard key={ch} title={STORY_TITLE[ch]} aside={done ? "완료" : opened ? "진행 중" : "아직"}>
            <p className={ui.hint}>
              {STORY_PLACE[ch]} · {beats.length ? `본 장면: ${beats.map((b) => labels[b]).join(" · ")}` : "본 장면이 없어요."}
            </p>
            {steps && (
              <ul className={styles.steps}>
                {steps.steps.map((st) => (
                  <li key={st.label} data-done={st.done ? "" : undefined}>
                    {st.done ? "✓ " : "· "}
                    {st.label}
                    {st.prog && <span className={styles.stepProg}>{st.prog}</span>}
                  </li>
                ))}
              </ul>
            )}
            {(!fresh || storyClaimed(v, ch)) && <p className={ui.hint}>{claim(ch)}</p>}
          </InfoCard>
        );
      })}
    </>
  );
}
