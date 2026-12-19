import { DINGHY_STAY_ADD_MS, YACHT_BACK_SOON_CAPTAIN, YACHT_BACK_SOON_GUEST, YACHT_STAY_BTN } from "@tomb/protocol";
import { bridge, type YachtAct, type YachtActs, type YachtChipState } from "@/game/bridge";
import { showToast } from "@/lib/hooks/useToasts";

// 12/10 PC 아래 가운데 요트 버튼 묶음 (components/sea/SeaViewHud) — 어떤 버튼을 어떤 순서로 둘지

/**
 * 12/11 운영자 「친구 아무도 안 탔는데 1/3 나오는데?」: 초대 인원은 손님 수 기준 (선장 1명을 뺀다 — 1단계 0/2 · 2단계 0/4 · 3단계 0/6).
 * 탑승 표시(칩 정보 줄)는 「탑승 1/3 (선장 포함)」
 */
export function yachtInviteLabel(st: Pick<YachtChipState, "n" | "max" | "patrol">): string {
  // 12/13 운영자 어업지도단속선은 같은 채널 손님을 초대한다 (운영자 계정은 친구 기능이 꺼져 있다)
  return `${st.patrol ? "손님" : "친구"} 초대 ${Math.max(0, st.n - 1)}/${Math.max(0, st.max - 1)}`;
}

/** 아래 가운데 요트 버튼 하나 (게임 상황 버튼 yacht:acts + PC는 칩에만 있던 요트 행동) */
export type DockBtn = { id: string; label: string; key?: YachtAct["key"]; warn?: boolean; dim?: boolean; run: () => void };

/** 12/10 PC: 한 줄에 이만큼까지 — 넘으면 앞의 (이것 − 1)개 + [더보기 ▾] */
export const PC_ROW_MAX = 5;

/** 자주 쓰는 순서 (작을수록 앞): 좀 더 머물기 → E → Q → Space → 출항·귀항·바다 바꾸기·내려 달라고 하기 → 친구 초대 → 꾸미기 */
function rank(b: DockBtn): number {
  if (b.id === "stay") return 0;
  // 12/13 운영자 어업지도단속선 물대포·조명탄 (키 앞 — 맨 앞에)
  if (b.id === "jet" || b.id === "flare") return 0.5;
  if (b.key === "E") return 1;
  if (b.key === "Q") return 2;
  if (b.key === "Space") return 3;
  if (b.id === "fishSeat") return 3.5;
  if (b.id === "invite") return 6;
  if (b.id === "deck") return 7;
  return 4;
}

/**
 * 12/10 운영자 「PC에서 배 버튼은 가운데에 몰아 줬으면 좋겠는데, 좌상단에 있으니까 안 보여」: PC는 배에 타 있는 동안
 * 왼쪽 위 요트 칩을 펼쳐야 보이던 행동을 이 묶음에 같이 둔다 (칩 펼침 메뉴도 그대로 — 두 곳에 같은 기능).
 *  - 선장 정박: [연안 출항]·[먼바다 출항](키 앞이면 E·Q)·[친구 초대]·[꾸미기] · [내리기 E]는 트랩 앞에서만 (게임 규칙 그대로)
 *  - 선장 항해: [귀항]·[먼바다로/연안으로](키 앞·키 잡으면 Q 등 게임 버튼)·[키 잡기/놓기]·[낚시하기](게임)·[친구 초대](흐리게)·5분 전 [좀 더 머물기]
 *  - 손님: 12/12부터 갑판 어디서든 게임 버튼 — 정박 [내리기 E] · 항해 [내려 달라고 하기 E](보냈으면 「요청함」) (game/sea/yacht/SeaYachtSail computeActs)
 *  [친구 초대]는 버튼 줄 바로 위에 친구 목록을 펼친다 (onInvite — 칩 목록과 같은 YachtInviteList)
 *  게임 버튼과 같은 동작이면 게임 것(단축키 표시)을 쓴다. 폰은 그대로 (칩·[상호작용]이 맡는다)
 */
/** 12/16 쪽배 [좀 더 머물기] 한 번에 더하는 시간 */
const DINGHY_STAY_HOURS = Math.round(DINGHY_STAY_ADD_MS / 3_600_000);
export function pcYachtDock(st: YachtChipState | null, acts0: YachtActs | null, onInvite: () => void = () => {}, patrolLeft?: { jet: number; flare: number }): { btns: DockBtn[]; note?: string } {
  const game: DockBtn[] = (acts0?.acts ?? []).map((a) => ({ ...a, run: () => bridge.emit("yacht:act", { id: a.id }) }));
  if (!st) return { btns: game, ...(acts0?.note ? { note: acts0.note } : {}) };
  const has = new Set(game.map((b) => b.id));
  const docked = !st.ph;
  const sailing = st.ph === "sail";
  const soon = st.soon === true && sailing;
  const extra: DockBtn[] = [];
  const add = (b: DockBtn) => {
    if (!has.has(b.id)) extra.push(b);
  };
  // 12/17 [낚시하기] 가장 가까운 빈 낚시 매트 (선장·손님 · 요트만 — 쪽배는 가운데 자리 게임 버튼)
  if (st.fishOk && !st.dinghy) add({ id: "fishSeat", label: "낚시하기", run: () => bridge.emit("yacht:fishSeat") });
  if (st.own) {
    if (soon) add({ id: "stay", label: `${YACHT_STAY_BTN} (+${st.dinghy ? DINGHY_STAY_HOURS : 4}시간)`, run: () => bridge.emit("yacht:stay") });
    // 12/13 운영자 어업지도단속선 (키 앞) — 쿨타임이면 남은 초 (left — SeaViewHud가 0.25초마다 다시 센다)
    if (st.patrol?.on) {
      const jl = patrolLeft?.jet ?? 0;
      const fl = patrolLeft?.flare ?? 0;
      add({ id: "jet", label: jl > 0 ? `물대포 ${jl}초` : "물대포", ...(jl > 0 ? { dim: true } : { key: "F" as const }), run: () => bridge.emit("yacht:jet") });
      add({ id: "flare", label: fl > 0 ? `조명탄 ${fl}초` : "조명탄", ...(fl > 0 ? { dim: true } : { key: "G" as const }), run: () => bridge.emit("yacht:flare") });
    }
    // 12/16 쪽배: 초대·꾸미기 없음 · 12/17 출항·바다 바꾸기는 요트와 같다 (연안·먼바다)
    const dinghy = st.dinghy === true;
    if (docked) {
      add({ id: "sailCoast", label: "연안 출항", run: () => bridge.emit("yacht:sail", { m: "coast" }) });
      add({ id: "sailOpen", label: "먼바다 출항", run: () => bridge.emit("yacht:sail", { m: "open" }) });
    }
    if (sailing) {
      add({ id: "home", label: "귀항", run: () => bridge.emit("yacht:return") });
      if (st.mode === "open") add({ id: "toCoast", label: "연안으로", run: () => bridge.emit("yacht:sail", { m: "coast" }) });
      else add({ id: "toOpen", label: "먼바다로", run: () => bridge.emit("yacht:sail", { m: "open" }) });
    }
    if ((docked || sailing) && !dinghy) {
      const full = st.n >= st.max;
      // 12/10 QA: 항해 중 초대는 받은 사람이 부잔교에 와도 탈 수 없다 → 흐리게, 누르면 안내 (칩과 같은 규칙)
      add({
        id: "invite",
        label: yachtInviteLabel(st),
        dim: st.atSea || full,
        run: () => (st.atSea ? showToast("배가 마리나에 있을 때 초대할 수 있어요.") : full ? showToast("배가 꽉 찼어요.") : onInvite()),
      });
    }
    if (docked && !dinghy) add({ id: "deck", label: "꾸미기", run: () => bridge.emit("yacht:deck:open") });
  } else if (st.atSea) {
    add({ id: "askOff", label: "내려 달라고 하기", run: () => bridge.emit("yacht:askOff") });
  }
  const btns = [...game, ...extra].map((b, i) => ({ b, i })).sort((x, y) => rank(x.b) - rank(y.b) || x.i - y.i).map((x) => x.b);
  const soonNote = soon ? (st.own ? YACHT_BACK_SOON_CAPTAIN : YACHT_BACK_SOON_GUEST) : undefined;
  const note = [soonNote, acts0?.note].filter(Boolean).join(" · ");
  return { btns, ...(note ? { note } : {}) };
}
