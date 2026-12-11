import { YACHT_ABOARD_BLOCKED, YACHT_AT_SEA_BLOCKED } from "@tomb/protocol";

// 11/16 탈것에 탄 채로 다른 장면(사냥터·야근 빌딩·미니게임·집)으로 가지 않게 하는 규칙 (순수 함수 — lib/rideGate가 쓴다).
// 예전엔 오리배·조각배에 탄 채 [사냥]을 누르면 바로 사냥터로 갔다가, 끝나고 돌아오면 다시 배 위였다.
//  - 탈것(배·범퍼카·관람차·열기구·회전목마·시소·트램펄린·타는 펫·버스, 앞으로 생길 튜브·제트스키 같은 새 자세도): 막는다 → 내린 다음에
//  - 자리(의자·벤치·바닥·그네·나무·해먹·침대·책·욕조): 저절로 일어난 다음 간다
//  - 그 밖(서기·걷기·달리기·점프·수영·잠수): 그대로 간다

/** 12/10 운영자: 요트 위(정박·연안·먼바다)에서는 타는 펫·튜브·제트스키·카약을 못 타요 (타고 있었으면 탈 때 저절로 내려요) */
export const YACHT_NO_RIDE = "요트 위에서는 탈 수 없어요.";
/** 12/10 운영자 「탈것으로 양식장 못 들어오게」: 양식장 판(부잔교·관리 마루·좌대 발판) 위에서는 타는 펫·튜브·제트스키·카약을 못 타요 (타고 있었으면 저절로 내려요) */
export const FARM_NO_RIDE = "양식장에서는 탈 수 없어요.";

/** 바닷가에서 지금 자리 때문에 못 타는 까닭 (요트 위 · 양식장 판 위 — 없으면 null). 타는 펫(Riding blocked)·놀거리(E 타기)가 같이 쓴다 */
export function seaNoRideReason(o: { onYacht: boolean; onFarm: boolean }): string | null {
  if (o.onYacht) return YACHT_NO_RIDE;
  if (o.onFarm) return FARM_NO_RIDE;
  return null;
}

export type RideKind =
  "boat" | "bumper" | "ferris" | "balloon" | "carousel" | "seesaw" | "trampoline" | "pet" | "bus" | "tube" | "jetski" | "kayak" | "yacht" | "other";

/** 내 캐릭터가 지금 탄 것 (ride, 없으면 null)과 자리에 앉았는지 (seated) — 장면이 bridge "player:ride"로 알린다 */
export type RideStatus = { ride: RideKind | null; seated: boolean };

export const NOT_RIDING: RideStatus = { ride: null, seated: false };

/** 자세(Player.state) → 탈것 */
const RIDE_STATES: Readonly<Record<string, RideKind>> = {
  boat: "boat",
  bumper: "bumper",
  ferris: "ferris",
  balloon: "balloon",
  carousel: "carousel",
  seesaw: "seesaw",
  trampoline: "trampoline",
};
/** 일어나기만 하면 되는 자리 */
const SEAT_STATES: ReadonlySet<string> = new Set(["sitGround", "sitChair", "hang", "swing", "hammock", "lie", "read", "bath"]);
/** 아무것도 타지 않은 자세 */
const FREE_STATES: ReadonlySet<string> = new Set(["idle", "walk", "run", "jump", "swim", "dive"]);

const NOUN: Readonly<Record<RideKind, string>> = {
  boat: "배",
  bumper: "범퍼카",
  ferris: "관람차",
  balloon: "열기구",
  carousel: "회전목마",
  seesaw: "시소",
  trampoline: "트램펄린",
  pet: "펫",
  bus: "버스",
  // 11/16 r13 바닷가 튜브·제트스키 (자세는 조각배와 같은 boat — seaRide로 따로 알려요)
  tube: "튜브",
  jetski: "제트스키",
  kayak: "카약",
  // 12/10 항해 중인 요트 (출항 뒤 — 선장님이 내려 주거나 선착장에 돌아와야 내린다)
  yacht: "요트",
  other: "탈것",
};

export type PlayerRideInput = {
  /** Player.state */
  state: string;
  /** 조각배·오리배 자리 (Player.inBoat) */
  inBoat: boolean;
  /** 범퍼카 자리 (Player.inCar) */
  inCar: boolean;
  /** 타는 펫에 올라타 있다 (Riding.on) */
  pet: boolean;
  /** 11/16 r13 바닷가 튜브·제트스키에 탔다 (SeaRides — 자세는 boat라 이름만 따로) */
  seaRide?: "tube" | "jetski" | "kayak" | "yacht" | null;
};

/** 내 캐릭터 상태 → 탄 것·앉은 자리. 모르는 새 자세는 탈것으로 본다 (새 놀이기구가 생겨도 기본은 막기) */
export function rideStatusOf(p: PlayerRideInput): RideStatus {
  if (p.seaRide) return { ride: p.seaRide, seated: false };
  if (p.inBoat) return { ride: "boat", seated: false };
  if (p.inCar) return { ride: "bumper", seated: false };
  const r = RIDE_STATES[p.state];
  if (r) return { ride: r, seated: false };
  if (SEAT_STATES.has(p.state)) return { ride: null, seated: true };
  if (!FREE_STATES.has(p.state)) return { ride: "other", seated: false };
  return p.pet ? { ride: "pet", seated: false } : NOT_RIDING;
}

export function sameRide(a: RideStatus | null | undefined, b: RideStatus): boolean {
  return !!a && a.ride === b.ride && a.seated === b.seated;
}

/**
 * 다른 장면으로 가도 되는지: 막히면 안내 문구, 가도 되면 null.
 * todo = 하려는 일 ("사냥터에 갈"·"곤충 채집을 할" …, 없으면 "갈") → 「배에서 내린 다음에 사냥터에 갈 수 있어요.」
 * bus = 마을 ↔ 캠핑장·바닷가 버스 안
 */
export function rideBlockReason(st: RideStatus | null | undefined, bus = false, todo = "갈"): string | null {
  const kind: RideKind | null = bus ? "bus" : (st?.ride ?? null);
  if (!kind) return null;
  if (kind === "yacht") return YACHT_AT_SEA_BLOCKED;
  return `${NOUN[kind]}에서 내린 다음에 ${todo} 수 있어요.`;
}

/** 11/22 입구에서 막혔을 때 화면 가운데 알림 (components/overlay/RideStopDialog) */
export type RideStopNotice = { title: string; text: string; hint: string | null; dismount: boolean };

/**
 * 11/22 운영자: 「펫을 타고는 못 들어가요」가 아래 작은 글씨로만 떠서 손님이 잘 몰랐다 → 창을 닫고 가운데에 크게 알린다.
 * todo = 하려는 일 ("사냥터에 들어갈"·"곤충 채집을 할" … — rideGate와 같은 말), touch = 화면 버튼(폰)이면 [내리기] 버튼, 컴퓨터면 R 키로 안내해요.
 * 타는 펫만 그 자리에서 내릴 수 있어서 dismount(=[내리고 들어가기])는 펫일 때만 켜요 (배·놀이기구는 내리는 곳이 정해져 있어요)
 */
export function rideStopNotice(kind: RideKind, todo: string, touch: boolean): RideStopNotice {
  // 12/10 항해 중인 요트: 어디로도 못 가요 (기획 확정 문구)
  if (kind === "yacht") return { title: "항해 중이에요", text: YACHT_AT_SEA_BLOCKED, hint: null, dismount: false };
  const pet = kind === "pet";
  return {
    title: `${NOUN[kind]}에서 내려 주세요`,
    text: `${NOUN[kind]}에서 내린 뒤에 ${todo} 수 있어요.`,
    hint: pet ? (touch ? "직접 내리려면 [내리기] 버튼을 눌러요." : "직접 내리려면 R 키를 눌러요.") : null,
    dismount: pet,
  };
}

/**
 * 12/10 운영자 「배에 타 있을 때 친구한테 이동하기 작동하면 안 되게」: 요트에 타 있으면(선장·손님, 정박 중이어도) 친구한테 가기·초대 수락 이동을 막는다.
 * st = bridge yacht:state (탄 배가 없으면 null) → 막히면 안내 문구 (항해 중 · 정박 중), 아니면 null
 */
export function yachtTravelBlock(st: { atSea?: boolean } | null | undefined): string | null {
  if (!st) return null;
  return st.atSea ? YACHT_AT_SEA_BLOCKED : YACHT_ABOARD_BLOCKED;
}
