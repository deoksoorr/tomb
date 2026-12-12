import { isYachtSeatId, seaFarmOfSpot } from "@tomb/protocol";
import { weekStartMs } from "../gameDay";
import { isOpenSeaSpecies, type Species } from "./catalog";

// 12/10 운영자 「낚시왕은 자동 낚시도 들어가게, 수동 하는 사람 없더라」·「먼바다에서 낚는 것도 가능하게 해 그냥」:
// 최대어 랭킹(물고기별·모든 물고기 × 주간·전체 — 주간 「모든 물고기」 판 1위 = 주간 낚시왕)에
//  - 자동 낚시로 낚은 것(마을·바닷가·캠핑장·좌대·양식장·요트 정박·연안·먼바다 — 걸린 시각 기준)도 넣고
//  - 먼바다 물고기도 「모든 물고기」 판에 넣는다 (그 전엔 물고기별 판에만)
// 이미 진행 중인 주(12/7 주)는 그대로 두고 다음 주간 초기화(12/14 월요일 새벽 5시)부터 — 주 시작 시각 스위치 하나.
// 클라이언트·서버 공용 (랭킹 창 안내 문구도 이 시각으로 바꾼다)

/** 바뀐 규칙이 시작되는 주 (월요일 YYYYMMDD — 주간 랭킹 키) */
export const FISH_RANK_OPEN_WEEK = "20261214";
/** 그 주가 시작하는 시각 (2026-12-14 한국 시간 새벽 5시) */
export const FISH_RANK_OPEN_AT = weekStartMs(FISH_RANK_OPEN_WEEK);
/** 화면 문구용 (스위치 전 안내) */
export const FISH_RANK_OPEN_TEXT = "12월 14일(월)";
/** at에 낚은 물고기가 바뀐 규칙(자동 포함·먼바다 포함)을 따르는지 */
export const fishRankOpen = (at: number): boolean => at >= FISH_RANK_OPEN_AT;
/**
 * 12/10 운영자 「A+B로 가자」: 자동 낚시가 순위에 들어가는 같은 시각부터 자동 낚시 결과도 바뀐다 (lib/forage/auto autoSize10 · openSea rollOpenSeaCatch).
 *  - 크기는 대물 선 아래에서만 (양식장·12/12 요트 갑판 빼고 — autoBigFree)
 *  - 먼바다 전설 4종·만타가오리는 조건 밖에서도 아주 드물게 (자동 합 1/5,000 · 직접은 자동의 2배 이상, 직접 낚시도 같은 시각부터 — lib/yacht/openSeaFish OPEN_SEA_AUTO_P). 순위·칭호 기록은 직접 낚은 것과 같이 들어간다
 * at = 그 시도가 걸린 시각. 자동 결과는 시드 + 번호로 결정적이라 그 전 시각의 시도는 예전 규칙 그대로 굴린다 (앞 세션 정산이 바뀌지 않게)
 */
export const autoFishCapOn = (at: number): boolean => fishRankOpen(at);
/**
 * 12/12 운영자 「양식장 + 요트에서 대물 제한 풀어」: 대물 「크기」 제한이 없는 자동 낚시 자리 — 요트 갑판 자리(f_y칸_자리: 정박·연안·먼바다, 선장·손님 모두)·양식장 좌대.
 * 크기만 푼다 (먼바다 전설·만타 자동 1/5,000 · 순위 포함 · 등급(대물·월척 값)은 직접 낚은 것만 — 그대로). 양식장은 원래 rollFarmCatch가 제한 없이 굴린다
 */
export const autoBigFree = (spot: string): boolean => isYachtSeatId(spot) || seaFarmOfSpot(spot) !== null;
/** 「모든 물고기」 판에도 올리는지 — 스위치 전 먼바다 물고기는 물고기별 판에만 */
export const fishRankAll = (sp: Pick<Species, "where"> | null | undefined, at: number): boolean => fishRankOpen(at) || !(sp && isOpenSeaSpecies(sp));
