import type { StoryRec } from "./story";
import type { StoryPage } from "./story1";

// 12/3 광장 큰 모닥불 옆 「마을 관리인」에게 말 걸면 (game/world/ManagerView → bridge story:manager → components/overlay/StoryTalk).
// 이야기 진행에 맞는 짧은 한마디 (말투는 프롤로그·1장 관리인 그대로 — 존댓말, 회사 농담, 끝은 다정하게). 진행은 바꾸지 않는다 (다시 읽기처럼 표시·보상 없음).
//  - 새 계정(프롤로그를 본 계정): 끝낸 장 중 가장 뒤 장으로 고른다 (프롤로그만 → 1장 끝 → 2장 끝 → 3장 끝 → 4장 끝)
//  - 옛 계정(프롤로그 없음): 늘 같은 갈래 (이야기 안내 없이 인사만)
// 한 쪽 = 두 줄까지, 줄마다 한글 17자 너비 안 (lib/story1 StoryPage — 폰 390px 창에서 줄이 안 꺾이게)

export type ManagerStage = "old" | "pro" | "s1" | "s2" | "s3" | "s4";

/** 갈래마다 몇 가지 (말 걸 때마다 바로 앞과 다른 것을 고른다) */
export const MANAGER_LINES: Readonly<Record<ManagerStage, readonly (readonly StoryPage[])[]>> = {
  old: [
    [{ who: "manager", lines: ["마을 관리인입니다.", "여기선 야근 금지예요."] }],
    [{ who: "manager", lines: ["불 쬐다 가요.", "난방비는 안 받습니다."] }],
    [{ who: "manager", lines: ["오늘도 천천히", "쉬다 가요."] }],
  ],
  pro: [
    [
      { who: "manager", lines: ["교육은 할 만해요?", "첫 걸음은 미션 창에 있어요."] },
      { who: "manager", lines: ["천천히 해요.", "여긴 마감이 없거든요."] },
    ],
    [{ who: "manager", lines: ["모르는 건 물어봐요.", "저도 모르면… 같이 모르죠."] }],
    [{ who: "manager", lines: ["가만히 앉아 있는 것도", "교육 과정이에요. 진짜로요."] }],
  ],
  s1: [
    [
      { who: "manager", lines: ["교육 수료, 축하해요.", "수료증은… 마음속에 있어요."] },
      { who: "manager", lines: ["조개 할매가 기다려요.", "바닷가행 버스는 묘역 아래예요."] },
    ],
    [{ who: "manager", lines: ["물때는 기다려 주지 않아요.", "저는 기다려 드리지만요."] }],
  ],
  s2: [
    [{ who: "manager", lines: ["목걸이 잘 어울려요.", "바닷바람 냄새가 나네요."] }],
    [
      { who: "manager", lines: ["캠핑장 언젠가 씨가", "또 '오늘!' 하던데요."] },
      { who: "manager", lines: ["오늘 안에 가 주면", "좋아할 거예요."] },
    ],
  ],
  s3: [
    [
      { who: "manager", lines: ["연차 소진, 축하합니다.", "인사팀엔 비밀로 할게요."] },
      { who: "manager", lines: ["야근 빌딩은 사냥터", "Lv.50부터예요. 천천히요."] },
    ],
    [{ who: "manager", lines: ["순이 할머니 도시락,", "저는 아직 못 얻어먹었어요."] }],
  ],
  s4: [
    [{ who: "manager", lines: ["요즘 빌딩 불이", "일찍 꺼져요. 덕분이에요."] }],
    [{ who: "manager", lines: ["회장님 텀블러는", "분실물 보관함에 잘 있어요."] }],
    [{ who: "manager", lines: ["다음 이야기는 준비 중이에요.", "퇴근 시간 맞춰서 올게요."] }],
  ],
};

/** 내 정보에서 갈래 고르기 (fresh = 프롤로그를 본 새 계정) */
export function managerStage(fresh: boolean, story1Done: boolean, rec: Pick<StoryRec, "s2d" | "s3d" | "s4d"> | null | undefined): ManagerStage {
  if (!fresh) return "old";
  if (rec?.s4d) return "s4";
  if (rec?.s3d) return "s3";
  if (rec?.s2d) return "s2";
  if (story1Done) return "s1";
  return "pro";
}

/** 이번에 할 말 (r = [0,1) 난수, last = 바로 앞에 고른 번호 — 같은 갈래에 둘 이상이면 겹치지 않게) */
export function managerTalk(stage: ManagerStage, r: number, last = -1): { pages: StoryPage[]; index: number } {
  const list = MANAGER_LINES[stage];
  let i = Math.min(list.length - 1, Math.floor(r * list.length));
  if (list.length > 1 && i === last) i = (i + 1) % list.length;
  return { pages: [...list[i]], index: i };
}
