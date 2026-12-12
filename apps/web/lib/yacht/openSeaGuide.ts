import { YACHT_TOGETHER_SPEED } from "@tomb/protocol";
import { RAFT_SPEED_TEXT } from "../forage/auto";
import { autoFishCapOn, FISH_RANK_OPEN_TEXT } from "../forage/fishRankRule";
import { OPEN_SEA_FISH } from "../forage/openSeaData";
import { YACHT_CAPTAIN } from "./captain";
import { OPEN_SEA_AUTO_P } from "./openSeaFish";

// 12/11 운영자 「어군에서 낚시를 해야 할 의미를 줘야 할 것 같은데, 안내문 같은 거라도」: 규칙은 그대로 두고 손님이 알게 (화면 공용 순수 함수).
// 규칙 (서버 lib/forage/yachtFish yachtOpenGround · lib/forage/openSea · lib/yacht/openSeaFish 그대로):
//  - 먼바다에서 배가 어군 위에 멈추면(닻) 먼바다 물고기 표, 큰 어군(금빛)이면 큰 어군 표 (전용 물고기 + 희귀 몫이 두껍다), 어군 밖에 멈추면 바닷가 일반 낚시
//  - 자동 낚시: 어군 위면 좌대와 같은 속도(RAFT_SPEED_TEXT)로 그 표, 어군 밖이면 보통 자동 낚시 (켤 때·닻이 다시 내려갈 때 그 자리로 정한다)
//  - 선장 보너스 (lib/yacht/captain): 어군 위 입질·희귀 open, 그 밖 coast · 함께 낚시(2명 이상) +10%

/** 먼바다에서 멈춘 자리: 어군 밖 · 어군 위 · 큰 어군 */
export type OpenSeaSpot = "off" | "school" | "big";

/** 요트 칩 상태(yacht:state)에서 먼바다 멈춘 자리 (먼바다 항해 중 닻을 내렸을 때만 — 아니면 null) */
export function openSeaSpotOf(st: { ph?: string; mode?: string; anc?: boolean; ground?: 1 | 2 } | null | undefined): OpenSeaSpot | null {
  if (!st || st.ph !== "sail" || st.mode !== "open" || !st.anc) return null;
  return st.ground === 2 ? "big" : st.ground === 1 ? "school" : "off";
}

/** 자동 낚시 세션 표시(AutoFishStatus.os — 1 어군 · 2 큰 어군)로 자리 (먼바다 세션이 아니면 null) */
export const openSeaSpotOfAuto = (os: 1 | 2 | undefined): OpenSeaSpot | null => (os === 2 ? "big" : os === 1 ? "school" : null);

/**
 * 자리 문구: pc = PC 아래 가운데 안내 줄·낚시 창, short = 칩(폰·PC 같은 칩 글씨)
 * 큰 어군은 「전용 물고기 + 희귀 확률↑」 (12/11 PC 자동 낚시 작은 창에서 두 줄로 꺾이지 않게 짧게) — 전설은 조건(시간·날씨·계절)이 맞아야 해서 자리 문구에 넣지 않는다 (첫 안내에서 따로)
 */
export const OPEN_SEA_SPOT_TEXT: Record<OpenSeaSpot, { pc: string; short: string }> = {
  off: { pc: "어군 밖 · 바닷가 물고기만 낚여요", short: "어군 밖 · 바닷가 물고기" },
  school: { pc: "어군 위 · 먼바다 물고기가 낚여요", short: "어군 위 · 먼바다 물고기" },
  big: { pc: "큰 어군 위 · 전용·희귀 물고기가 잘 낚여요", short: "큰 어군 · 전용 물고기" },
};

/** 움직이는 중 어군 위를 지날 때 (PC 안내 줄 — 멈추면 닻이 저절로 내려간다) */
export const openSeaPassText = (big: boolean): string => (big ? "큰 어군 위 · 멈추면 전용 물고기가 낚여요" : "어군 위 · 멈추면 먼바다 물고기가 낚여요");

const pct = (v: number) => `${Math.round(v * 100)}%`;
const COUNT = {
  all: OPEN_SEA_FISH.length,
  big: OPEN_SEA_FISH.filter((f) => f.bigOnly && f.group === "big").length,
};
/** 자동 낚시에서 전설 4종·만타가오리가 걸리는 확률 합 (12/14 주부터 — 1/5,000) */
const AUTO_RARE_ONE_IN = Math.round(1 / Object.values(OPEN_SEA_AUTO_P).reduce((n, p) => n + p, 0));

/** 먼바다 자동 낚시를 켰을 때 한 줄 (알림·낚시 창). spot = 켠 자리 */
export function openSeaAutoOnText(spot: OpenSeaSpot, touch: boolean): string {
  if (spot === "off") return touch ? "자동 낚시 켬 · 어군 밖이라 바닷가 물고기" : "자동 낚시를 켰어요. 어군 밖이라 바닷가 물고기가 낚여요";
  const what = spot === "big" ? "큰 어군 물고기" : "먼바다 물고기";
  return touch ? `자동 낚시 켬 · ${what} · ${RAFT_SPEED_TEXT}` : `자동 낚시를 켰어요. ${what} · ${RAFT_SPEED_TEXT} · 배가 움직이면 잠깐 멈추고, 멈추면 다시 이어져요`;
}

/** [자동 낚시 켜기] 도움말 (PC 올리면 보이는 글 — 요트 갑판 먼바다에서만 앞에 붙인다) */
export function openSeaAutoTip(now = Date.now()): string {
  const c = YACHT_CAPTAIN;
  const rare = autoFishCapOn(now) ? ` 전설·만타가오리는 자동으로도 1/${AUTO_RARE_ONE_IN.toLocaleString("ko-KR")} 확률로 낚여요.` : ` ${FISH_RANK_OPEN_TEXT}부터 전설·만타가오리가 자동으로도 1/${AUTO_RARE_ONE_IN.toLocaleString("ko-KR")} 확률로 낚여요.`;
  return (
    `먼바다 어군 위에서는 ${RAFT_SPEED_TEXT}로 먼바다 물고기를, 어군 밖에서는 보통 속도로 바닷가 물고기를 낚아요.` +
    ` 배가 움직이면 잠깐 멈추고, 멈추면 그 자리 규칙으로 다시 이어져요. 4시간이 지나 저절로 귀항해도 갑판에서 이어서 낚아요.` +
    ` 선장은 어군 위에서 입질 속도 +${pct(c.open.speed)} · 희귀 확률 +${pct(c.open.rare)}, 2명 이상 타면 함께 낚시 +${pct(YACHT_TOGETHER_SPEED)}예요.` +
    rare
  );
}

/** 먼바다 첫 안내 (기존 첫 방문 안내 카드 모양 — components/yacht/OpenSeaGuide). 한 장씩 */
export function openSeaGuideSteps(touch: boolean, now = Date.now()): { title: string; text: string }[] {
  const c = YACHT_CAPTAIN;
  const rare = autoFishCapOn(now)
    ? `요트에서는 자동 낚시도 대물 크기가 나와요(대물·월척 값은 직접 낚을 때만). 전설·만타가오리는 자동으로도 1/${AUTO_RARE_ONE_IN.toLocaleString("ko-KR")} 확률이에요.`
    : `대물·월척은 직접 낚을 때만 나와요.`;
  return [
    {
      title: "어군에서 낚시해요",
      text: touch
        ? `물새 떼가 모여 물이 끓는 곳이 어군이에요. 어군 위에 멈추면 먼바다 물고기(${COUNT.all}종), 어군 밖에 멈추면 바닷가 물고기가 낚여요.`
        : `물새 떼가 모여 물이 끓는 곳이 어군이에요. 어군 위에 배를 멈추면 먼바다 물고기(${COUNT.all}종)가 낚이고, 어군 밖에 멈추면 바닷가 물고기만 낚여요.`,
    },
    {
      title: "금빛 큰 어군",
      text: touch
        ? `금빛으로 반짝이는 큰 어군에서만 전용 물고기 ${COUNT.big}종이 나오고 희귀 확률도 높아요. 전설은 시간·날씨가 맞을 때 나와요.`
        : `금빛으로 반짝이는 큰 어군에서만 전용 물고기 ${COUNT.big}종이 나오고, 희귀 확률도 높아요. 전설 물고기는 시간·날씨·계절이 맞을 때 나와요.`,
    },
    {
      title: "어군 찾기",
      text: touch
        ? "화면 가장자리 물새 표시가 어군 쪽을 가리켜요(금빛 판은 큰 어군). 작은 지도의 금빛 점이 어군, 크고 밝은 점이 큰 어군이에요."
        : "화면 가장자리의 물새 표시가 가까운 어군 쪽을 가리켜요(금빛 판은 큰 어군). 작은 지도에서는 금빛 점이 어군, 크고 밝은 점이 큰 어군이에요.",
    },
    {
      title: "자동 낚시",
      text: touch
        ? `어군 위에서 켜면 ${RAFT_SPEED_TEXT}예요. 배가 움직이면 잠깐 멈추고 멈추면 다시 이어져요. 선장은 입질 +${pct(c.open.speed)}·희귀 +${pct(c.open.rare)}, 2명 이상이면 +${pct(YACHT_TOGETHER_SPEED)}. ${rare}`
        : `어군 위에서 켜면 ${RAFT_SPEED_TEXT}로 낚아요. 배가 움직이면 잠깐 멈추고, 멈추면 그 자리 규칙으로 다시 이어져요. 4시간이 지나 저절로 귀항해도 갑판에서 이어서 낚아요. 선장은 어군 위에서 입질 속도 +${pct(c.open.speed)} · 희귀 확률 +${pct(c.open.rare)}, 2명 이상 타면 함께 낚시 +${pct(YACHT_TOGETHER_SPEED)}예요. ${rare}`,
    },
  ];
}

/** 첫 안내를 본 표시 (계정마다 — 이 기기 저장소) */
export const openSeaGuideKey = (accountId: string | null | undefined): string => `tomb.ui.openSeaGuide.${accountId || "anon"}`;
