import { seeded } from "../rpg/formulas";
import { floorTExp } from "../rpg/tower";
import type { DsMonsterId } from "./shipMonsters";

// 12/5 달물결 심해 — 초월 전용 사냥터 규칙 (Phaser 없음: 서버·게임·창·테스트가 같은 표를 쓴다).
// 기준: ~/Desktop/목요일작업/심해구현/기획서.md. 숫자는 기획서 「처음 값」 그대로.
//  - 입장 ★ = 50 + 초월 레벨. 유람선 ★51 · 산호 미로 ★58 · 심해 잠수 ★62 · 해구의 결재권자 ★67
//  - 보상 판: 유람선·미로 하루 3판, 잠수 하루 2판, 결재권자 주 3판. 다 쓰면 들어갈 수는 있고 초월 경험치만 절반 (진주·포인트·드롭·레이스 없음)
//  - 진주·인장·판 수는 캐릭터 저장 칸(CharacterState.dp)에 같이 싣는다 (따로 읽고 쓰지 않는다 — 기획서 「서버 비용」)
//  - 서버는 판 시작·끝만 본다 (판 시작 = 서명한 티켓, 판 끝 = 티켓 + 결과 검증). 1단계는 유람선만 열려 있다 (나머지는 창에 「준비 중」)

export * from "./state";
import { DEEP_ZONES } from "./state";

// ── 침몰한 회사 유람선 ──

export const SHIP_FLOORS = 3;
/** 판 길이 15분 */
export const SHIP_RUN_SEC = 15 * 60;
/** 층마다 물이 가득 차는 시간 (12/6 운영자 2차: 3분 → 2분) */
export const SHIP_FLOOD_SEC = 120;
/** 물이 차면 이동 −50% · 산소 피해 (초당 최대 HP 비율) */
export const SHIP_FLOOD_SLOW = 0.5;
export const SHIP_O2_DMG = 0.04;
/** 밸브를 돌리는 시간 (밸브 위에 서 있으면 돈다) */
export const SHIP_VALVE_MS = 2000;
/** 층 이름 (갑판 → 객실 → 기관실) */
export const SHIP_FLOOR_NAMES = ["갑판", "객실", "기관실"] as const;
/** 층마다 야근 빌딩으로 치면 (1층 80층 → 3층 100층 — 기획서 「몬스터 세기」) */
export const SHIP_EQ_FLOOR = [80, 90, 100] as const;
/** 층 보스 */
export const SHIP_BOSSES: readonly DsMonsterId[] = ["ds_lifeguard", "ds_janitor", "ds_bujang"];
/** 층 웨이브 (보스 전) 몬스터 */
export const SHIP_POOL: readonly DsMonsterId[] = ["ds_paper_ghost", "ds_jelly_intern", "ds_cooler_golem", "ds_vest_ghost"];
export const SHIP_ELITE: DsMonsterId = "ds_barnacle_lead";
/** 층마다 웨이브 마릿수 (보스 웨이브는 보스 + 호위) — 한 화면 15~30마리 */
export const SHIP_WAVES = [[18, 22], [20, 24], [22, 26]] as const;
export const SHIP_BOSS_ESCORT = [8, 10, 12] as const;
/** 층마다 정예(따개비 영업팀장) 수 */
export const SHIP_ELITES = [1, 2, 2] as const;
/**
 * 판 끝 검증: 한 판 처치 수 상한 — 판 시간 비례 (산호 미로 coralKillCap과 같은 방식: 60 + 초당 3, 15분 상한).
 * 12/6 2차 검증: 정직한 판이 다 깨고 약 180마리(3분 20~40초 — 초당 약 0.9). 웨이브·호위는 정해져 있지만 회식 부장 「끝까지 마셔」 인턴 해파리(4초쯤마다 3)는
 * 부장 판이 길어질수록 늘어 400 고정이면 오래 버틴 판이 걸릴 수 있었다. 짧은 판은 더 촘촘히 막는다 (1분 판 240)
 */
export const SHIP_KILL_RATE = 3;
export const SHIP_KILL_CAP = 60 + SHIP_KILL_RATE * SHIP_RUN_SEC;
export const shipKillCap = (durationMs: number) => Math.min(SHIP_KILL_CAP, 60 + Math.ceil((SHIP_KILL_RATE * Math.max(0, durationMs)) / 1000));

export type ShipWave = { ids: DsMonsterId[]; elites: number };
/** 층 f(0..2)의 웨이브 (판 시드로 — 게임이 같은 계획으로 낸다) */
export function shipWaves(seed: number, f: number): ShipWave[] {
  const r = seeded((seed ^ Math.imul(f + 1, 0x9e3779b1)) >>> 0);
  const pool = SHIP_POOL.slice(0, 2 + Math.min(2, f + 1));
  return SHIP_WAVES[f].map((n, i) => ({
    ids: Array.from({ length: n }, () => pool[Math.floor(r() * pool.length)]),
    elites: i === 1 ? SHIP_ELITES[f] : 0,
  }));
}

/**
 * 층 보스 체력 (12/6 운영자 「★100인데도 못 잡겠다」 — 예전엔 내 최대 초당 피해 × 10~20초라 실제 피해의 50배 넘게 컸다).
 * 실제로 잰 피해 기준 고정값: 입장 ★51 현실 캐릭터(회의 세트 과장급 +10, 옵션 범위 아래쪽 — dev/deep real)가
 * 보스 옆에서 기본 공격 + 스킬 자동으로 초당 약 1.0~1.1만(실측) → 중간 보스 약 36·38초, 회식 부장 약 75초 (목표 30~45초 · 60~90초).
 * 센 캐릭터는 그만큼 빨리 잡는다.
 * 서버 층 최소 시간 검사(shipFloorMinMs)와 게임이 같은 값을 쓴다
 */
export const SHIP_BOSS_HP = [380_000, 400_000, 800_000] as const;
export const shipBossHp = (f: number) => SHIP_BOSS_HP[Math.max(0, Math.min(SHIP_FLOORS - 1, f))];

/** 층마다 진주 1~3개 (다 깨면 3~9 — 12/6 강점 정리: 진주는 심해 잠수가 가장 많게, 예전 2~4). 쓰러지면 깬 층까지 */
export function shipPearls(seed: number, floors: number): number {
  const r = seeded((seed ^ 0x5045524c) >>> 0);
  let n = 0;
  for (let i = 0; i < SHIP_FLOORS; i++) {
    const k = 1 + Math.floor(r() * 3);
    if (i < floors) n += k;
  }
  return n;
}
/**
 * 12/6 운영자 「심해 포인트도 야근 빌딩처럼 진행에 따라 (시간당 약 1,200P)」: 판 포인트 90P (깬 층마다 30P — 쓰러지면 깬 층까지) + 보관실 상자마다 SHIP_VAULT_POINTS.
 * 12/6 강점 정리: 유람선 = 포인트·재료 (층마다 25P → 30P)
 */
export const shipPoints = (floors: number) => Math.round((DEEP_ZONES.ship.points * Math.max(0, Math.min(SHIP_FLOORS, floors))) / SHIP_FLOORS);
/**
 * 초월 경험치: 야근 빌딩과 같은 분당 기준 — 야근 빌딩은 1분에 한 층(TOWER_FLOOR_SEC 60초) 꼴이라,
 * 유람선 한 층은 같은 세기 층 3개 몫 (물 차는 시간을 12/6 2분으로 줄였어도 경험치는 그대로). 보상 판을 다 쓴 판은 절반
 */
export const SHIP_FLOOR_MIN = 3;
export function shipTExp(floors: number, reward: boolean): number {
  let n = 0;
  for (let i = 0; i < Math.min(SHIP_FLOORS, floors); i++) n += floorTExp(SHIP_EQ_FLOOR[i]) * SHIP_FLOOR_MIN;
  return Math.round(reward ? n : n / 2);
}

// ── 판 끝 검증 ──

/** 끝 요청 여유 (전송 지연·시계 차) */
export const DEEP_FINISH_SLACK_MS = 5_000;
/** 12/6 판 끝 보상(잡화점 코디 · 결재권자 잠수 장비)을 굴리는 판: 판 시간 1분 이상이거나 다 깬(처치한) 판 — 시작 직후 그만두기만 뺀다 */
export const DEEP_DONE_MIN_MS = 60_000;
export const deepRunDone = (durationMs: number, cleared = false): boolean => cleared || (Number.isFinite(durationMs) && durationMs >= DEEP_DONE_MIN_MS);
/** 티켓 수명: 판 길이 + 멈춤·결과 창을 넉넉히 (40분) */
export const DEEP_TICKET_MS = 40 * 60_000;
/** 층 하나를 깨는 최소 시간: 보스 체력 ÷ 최대 초당 피해(티켓 dm, 10% 여유) + 밸브 + 웨이브, 최소 20초 */
export const SHIP_MIN_FLOOR_MS = 20_000;
export const shipFloorMinMs = (f: number, dm: number) => Math.max(SHIP_MIN_FLOOR_MS, Math.ceil((shipBossHp(f) / Math.max(1, dm)) * 900) + SHIP_VALVE_MS);

export type ShipResult = {
  /** 깬 층 수 0..3 */
  floors: number;
  /** 층마다 깬 시각 (판 시작부터 게임 ms, 오름차순 — floors개) */
  floorMs: number[];
  durationMs: number;
  kills: Partial<Record<string, number>>;
  died: boolean;
  quit?: boolean;
  potionsUsed?: Record<string, number>;
  /** 12/5 연 「성과급 보관실」 층 (0..2 — 층마다 하나) */
  vaults?: number[];
  /** 12/5 사원증 유령을 쓰러뜨린 층 (0..2 — 층마다 하나, kills.ds_idcard_ghost와 수가 같아야 한다) */
  idFloors?: number[];
};

/** 「성과급 보관실」 상자 진주 (층마다 하나 — 판당 최대 +6. 12/6 강점 정리 3 → 2) */
export const SHIP_VAULT_PEARLS = 2;
/**
 * 12/6 강점 정리 「유람선 = 포인트·재료」: 층 상자의 강화 재료(결재 서류·인감 도장) 개수 배율.
 * 1배면 80·90·100층 상자 세 개(서류 33장)라 산호 미로(100~112층 상자 네 개 — 서류 50장 + 도장 3개)보다 적었다 → 2배 (서류 66장)
 */
export const SHIP_MAT_MUL = 2;
/** 12/6 「성과급 보관실」 상자 포인트 (층마다 하나 — 판당 최대 +15P) */
export const SHIP_VAULT_POINTS = 5;
/**
 * 인정하는 보관실 수: 사원증 유령은 층마다 하나뿐이다. 사원증 유령을 쓰러뜨린 층(idFloors)이 처치 수(kills.ds_idcard_ghost)와 같고 들어간 층 안이며,
 * 보관실을 연 층(vaults)이 모두 깬 층 안이면서 그 층에서 사원증 유령을 쓰러뜨렸을 때만. 하나라도 맞지 않으면 0 (거짓 보고)
 */
const floorList = (v: unknown, max: number): number[] | null => {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > SHIP_FLOORS || new Set(v).size !== v.length) return null;
  return v.every((f) => Number.isInteger(f) && f >= 0 && f < max) ? (v as number[]) : null;
};
export function shipVaults(r: Pick<ShipResult, "floors" | "kills" | "vaults" | "idFloors">): number {
  const v = floorList(r.vaults, r.floors);
  if (!v || !v.length) return 0;
  const ids = floorList(r.idFloors, Math.min(SHIP_FLOORS, r.floors + 1));
  if (!ids || ids.length !== (r.kills.ds_idcard_ghost ?? 0)) return 0;
  return v.every((f) => ids.includes(f)) ? v.length : 0;
}

export type DeepVerdict = { ok: true } | { ok: false; why: string };
/** 유람선 결과 검증 (판 시간·층 시간·처치 수). ageMs = 서버 시계로 판 시작부터 지난 시간 */
export function checkShipFinish(r: ShipResult, a: { ageMs: number; dm: number }): DeepVerdict {
  if (!Number.isInteger(r.floors) || r.floors < 0 || r.floors > SHIP_FLOORS) return { ok: false, why: `층 수 ${r.floors}` };
  if (!Array.isArray(r.floorMs) || r.floorMs.length !== r.floors) return { ok: false, why: "층 시각 수가 맞지 않음" };
  if (!Number.isFinite(r.durationMs) || r.durationMs < 0 || r.durationMs > SHIP_RUN_SEC * 1000 + DEEP_FINISH_SLACK_MS) return { ok: false, why: `판 시간 ${r.durationMs}` };
  if (a.ageMs < -DEEP_FINISH_SLACK_MS || a.ageMs > DEEP_TICKET_MS) return { ok: false, why: `티켓 나이 ${a.ageMs}` };
  // 게임 시간은 서버 시계보다 길 수 없다 (멈춘 시간만큼 짧다)
  if (r.durationMs > a.ageMs + DEEP_FINISH_SLACK_MS) return { ok: false, why: `판 시간이 실제보다 김 ${r.durationMs} > ${a.ageMs}` };
  let prev = 0;
  for (let i = 0; i < r.floors; i++) {
    const t = r.floorMs[i];
    if (!Number.isFinite(t) || t < prev) return { ok: false, why: `층 시각 순서 ${i}` };
    const min = shipFloorMinMs(i, a.dm);
    if (t - prev < min) return { ok: false, why: `${i + 1}층을 너무 빨리 깸 ${t - prev}ms < ${min}ms` };
    if (t > r.durationMs + 500) return { ok: false, why: `층 시각이 판 시간보다 늦음 ${i}` };
    prev = t;
  }
  let kills = 0;
  for (const [id, n] of Object.entries(r.kills ?? {})) {
    if (!/^ds_/.test(id) || !Number.isInteger(n) || (n ?? 0) < 0) return { ok: false, why: `처치 기록 ${id}` };
    kills += n ?? 0;
  }
  if (kills > shipKillCap(r.durationMs)) return { ok: false, why: `처치 수 ${kills} > ${shipKillCap(r.durationMs)}` };
  return { ok: true };
}

// ── 보스 패턴 안내 (판교 회장님 판처럼: 말풍선 대사 + 이름, 처음 볼 때 이름 + 피하는 법) ──

export type ShipPatId = "lg_tube" | "lg_whistle" | "jn_mop" | "bj_toast" | "bj_round2" | "bj_mic" | "bj_drink";
export const SHIP_PATS: Record<ShipPatId, { name: string; line: string; how: string }> = {
  lg_tube: { name: "구명튜브 던지기", line: "구명조끼 착용! 삐익—", how: "날아오는 구명튜브 세 개를 옆으로 피해요" },
  lg_whistle: { name: "집합 호루라기", line: "삐이익! 다들 갑판에 집합!", how: "퍼지는 고리가 오기 전에 빨간 원 밖으로 나가요" },
  jn_mop: { name: "밀걸레 휩쓸기", line: "물기 있는 데 밟지 말랬지!", how: "반원 경고 밖으로 비켜요. 두 번 휩쓸어요" },
  bj_toast: { name: "건배 제의", line: "자, 다들 잔 채워! 건배!", how: "술잔 사이 빈틈으로, 충격파는 빨간 고리 밖으로 피해요" },
  bj_round2: { name: "2차 가자!", line: "2차 가자! 다들 따라와!", how: "돌진 줄 밖으로 비켜요. 엎어진 테이블 장판은 밟지 마요" },
  bj_mic: { name: "노래방 마이크", line: "내 18번 한 곡 들어 봐!", how: "소리파 부채꼴 밖으로 나가요. 맞으면 잠깐 기절해요" },
  bj_drink: { name: "끝까지 마셔", line: "아직 안 끝났어! 끝까지 마셔!", how: "소주병 사이로 피하고 취기 장판은 밟지 마요. 밟으면 3초 동안 방향키가 반대예요" },
};
/** 부장 「끝까지 마셔」는 체력 30%부터 */
export const BUJANG_DRINK_AT = 0.3;
/** 취기: 방향키 반대 3초 */
export const BUJANG_DRUNK_MS = 3000;
/** 노래방 마이크 기절 */
export const BUJANG_STUN_MS = 1200;
