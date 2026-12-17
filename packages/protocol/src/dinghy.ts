import { isDinghyBerth } from "./seaMarina";

// 12/16 운영자 1인 쪽배 (기획 ~/Desktop/목요일작업/조각배_1216 — 운영자 확정): 요트 시스템에 「쪽배」 갈래를 얹는다 (새 시스템이 아님).
//  - 이름 「쪽배」 · 값 35,000P · 12/17 채널마다 한 척 · 요트 주인도 산다 (따로 센다 — 웹 저장소가 요트와 따로: lib/yacht dinghy 저장소)
//  - 정박: 마리나 손가락 B 동쪽 넷째 줄 쪽배 4칸 (seaMarina DINGHY_BERTHS — 칸 번호 11~14)
//  - 1명만 탄다 (주인 — 초대 없음) · 12/17 연안·먼바다 모두 요트와 같은 흐름 ([연안 출항]·[먼바다 출항]·[연안으로]·[먼바다로])
//  - 자동 귀항 2시간 · 5분 전 [좀 더 머물기] +2시간 · 노 젓는 속도는 요트 1단계보다 느리게
//  - 낚시는 요트 갑판 규칙에서 선장 보너스만 뺀다 (대물은 요트처럼) · 가구 0개 · 판매·7일 휴면 회수는 요트와 같다
// 갈래 표시 = 디자인 (요트 표·증서·자리표가 디자인으로 쪽배인지 안다 — 같은 채널 요트와 쪽배가 섞여 엉뚱한 배가 잡히지 않게 칸 번호·배 id도 따로).

/** 쪽배 디자인 3안 (나무 쪽배 · 통나무 뗏목 · 돛단 쪽배) — 1단계 한 장씩 (갑판 자리표 yachtDeckGeom skiff1 … · 돌기 그림 public/yacht-turn/skiff1.bin …) */
export const DINGHY_DESIGNS = ["skiff", "lograft", "sloop"] as const;
export type DinghyDesign = (typeof DINGHY_DESIGNS)[number];
export const isDinghyDesign = (s: unknown): s is DinghyDesign => typeof s === "string" && (DINGHY_DESIGNS as readonly string[]).includes(s);
export const DINGHY_DEFAULT_DESIGN: DinghyDesign = "skiff";
/** 쪽배는 1단계만 */
export const DINGHY_TIER = 1 as const;
/** 타는 사람 (주인 혼자) */
export const DINGHY_RIDERS = 1;
/** 자동 귀항 · [좀 더 머물기] 한 번에 더하는 시간 (요트 4시간의 절반) */
export const DINGHY_SAIL_LIMIT_MS = 2 * 3_600_000;
export const DINGHY_STAY_ADD_MS = DINGHY_SAIL_LIMIT_MS;
/** 먼바다 노 젓는 빠르기 (px/s — 요트 1단계 60보다 느리게) */
export const DINGHY_SAIL_SPEED = 45;

/** 쪽배 칸·디자인인지 (둘 다 쪽배여야 한다 — 증서·표 검증) */
export const isDinghyBoat = (b: { b: number; d: string }): boolean => isDinghyBerth(b.b) && isDinghyDesign(b.d);

export const DINGHY_NAME = "쪽배";
export const DINGHY_STAY_DONE = "2시간 더 머물러요.";
export const DINGHY_AUTO_BACK = "2시간이 지나 마리나로 돌아가요.";
/** 쪽배에서 초대를 누르면 (서버도 거절) */
export const DINGHY_NO_INVITE = "쪽배는 혼자 타는 배라 초대할 수 없어요.";
