import { floorTExp, towerMonsterStats } from "../rpg/tower";
import { DEEP_GEAR_ZONE_ODDS } from "./diveGear";
import { DEEP_FINISH_SLACK_MS, DEEP_TICKET_MS, deepRunDone } from "./rules";

// 12/5 달물결 심해 「해구의 결재권자」(★67+, 주 3판) 규칙 — Phaser 없음: 서버·게임·창·테스트가 같은 표를 쓴다.
// 기준: ~/Desktop/목요일작업/심해구현/기획서.md 「4. 해구의 결재권자」·「결재권자 피해 상자」. 숫자는 기획서 처음 값 그대로.
//  - 혼자 5분. 넣은 피해량이 점수 (주간 레이스 「결재권자 피해량」 — 그 주 가장 높은 한 판)
//  - 12/6 운영자 「높게」: 체력 5,000만 고정 (1위 배수·상한·하한 없음)
//  - 단계는 시간으로: 0:00~1:40 1단계 · 1:40~3:20 2단계 · 3:20~5:00 3단계(분노 — 두 패턴을 한꺼번에). 필살기 「전결 처리합니다」는 2:30·4:00에 한 번씩
//  - 피해 구간 상자는 피해량으로: 200만·500만·1,000만·2,000만·3,500만 — 진주 5·5·5·5·10 · 상자마다 20P. 처치하면 다섯 개 다
//  - 12/6 운영자 「허들 없애기」: 인장은 피해 상자에서 빼고 「2분 30초 버틸 때마다 인장 1개」만 (2:30에 1개 · 5:00까지 버티면 1개 더 — 한 판 최대 2개 · 처치하면 2개)
//    잠수 장비는 피해 상자 확률 대신 판이 끝나면 15% 한 번 (쓰러져도 — 시작 직후 그만두기만 빼고) + 처치하면 15% 한 번 더 (판당 최대 2개)

/** 판 길이 5분 */
export const TRENCH_RUN_SEC = 300;
/**
 * 12/6 실측 (로컬, 보스 바로 앞에서 쉬지 않고 평타 + 자동 스킬, 패턴 멈춤) — 기준 캐릭터 = 입장 ★67 무렵 현실 캐릭터
 * (회의 세트 과장급 +10, 옵션 범위 아래쪽 — lib/devGear manager10 · app/api/dev/deep real): 보스 상대 초당 약 13,600 (5분 순수 약 407만).
 * 같은 때 ★100 로컬 운영자는 초당 약 176,000 (5분 순수 약 5,276만). 야근 연장 결재서 체력이 이 값을 쓴다
 */
export const TRENCH_REF_DPS = 13_600;
/** 보스 체력 5,000만 고정 (12/6 운영자 「높게」 — 순위는 피해량 순, 잡으면 처치 시간 순) */
export const TRENCH_HP = 50_000_000;
/** 야근 빌딩으로 치면 (보스 방어·공격·부하 세기 · 초월 경험치 분당 기준) — 심해 잠수 0m = 110층, 산호 미로 100→130층 위 */
export const TRENCH_EQ_FLOOR = 130;
/** 단계 경계 (판 시작부터 지난 초): 1:40부터 2단계 · 3:20부터 3단계(분노) */
export const TRENCH_PHASE_SEC = [100, 200] as const;
/** 필살기 「전결 처리합니다」 (판 시작부터 지난 초): 2:30 · 4:00 */
export const TRENCH_FINAL_SEC = [150, 240] as const;
/** 단계 전환 멈춤 (보스가 한 마디 하고 기술을 쉰다) */
export const TRENCH_PHASE_PAUSE_MS = 2400;
/** 단계 대사 · 단계 카드 */
export const TRENCH_PHASES = [
  { n: 1, name: "1단계", sub: "패턴 무작위 + 부하 소환", line: "결재 올라온 거 다 가져와요." },
  { n: 2, name: "2단계", sub: "더 빨라져요 · 2:30 필살기", line: "야근 각이네요." },
  { n: 3, name: "3단계 · 분노", sub: "두 패턴 한꺼번에 · 4:00 필살기", line: "이제부터 제가 직접 봅니다." },
] as const;

/** 판 시작부터 지난 시간(ms) → 단계 0·1·2 */
export const trenchPhaseAt = (elapsedMs: number) => (elapsedMs < TRENCH_PHASE_SEC[0] * 1000 ? 0 : elapsedMs < TRENCH_PHASE_SEC[1] * 1000 ? 1 : 2);

// ── 패턴 8개 (기획서 「이름과 효과 맞추기 · 처음 볼 때 안내」 그대로) ──

export const KYUL_PAT_IDS = ["approve", "reject", "press", "final", "overtime", "meeting", "transfer", "line"] as const;
export type KyulPatId = (typeof KYUL_PAT_IDS)[number];
export const KYUL_PATS: Record<KyulPatId, { n: number; name: string; line: string; how: string; fx: string }> = {
  approve: { n: 1, name: "결재 들어갑니다", line: "결재. 결재. ...결재!", how: "빨간 원이 뜨면 원 밖으로 피해요. 마지막 도장은 커요", fx: "빨간 「결재」 도장 그림자 3번 → 도장이 쾅, 마지막은 큰 도장" },
  reject: { n: 2, name: "전부 반려입니다", line: "다시 해 와요. 전부 다.", how: "서류가 도는 틈으로 따라 돌아요", fx: "빨간 「반려」 도장이 찍힌 서류가 보스에게서 나선으로 쏟아져요" },
  press: { n: 3, name: "압박 면담", line: "요즘 좀 힘들죠? 잠깐 면담 좀 하죠.", how: "면담 의자 둘레로 들어가요. 다 좁혀지면 원이 움직여요", fx: "판 가장자리부터 시커먼 수압 벽이 조여 오고, 면담 의자 둘레 작은 원만 남아요. 다 좁혀지면 원이 천천히 움직여요. 벽 안은 산소·HP가 깎여요" },
  final: { n: 4, name: "전결 처리합니다", line: "이건 전결로 가죠.", how: "초록 서류함 위로 달려가요", fx: "판 위에 거대한 「전결」 도장이 내려오며 바닥 전체가 빨개지고, 초록 서류함 몇 개만 안전" },
  overtime: { n: 5, name: "오늘 야근 연장이요", line: "오늘까지 끝내고 가요~", how: "결재서를 빨리 때려 부숴요", fx: "「야근 연장 결재서」가 떠요. 부수면 끝. 못 부수면 보스가 20초 「야근 모드」(눈 밑 다크서클·커피, 공격 피해 ×1.5)" },
  meeting: { n: 6, name: "잠깐 회의 좀 할까요?", line: "다들 5분만 모여 봐요. 금방 끝나요.", how: "바깥으로 구르거나 걸어 나와요(끌려가는 동안 이동 −50%)", fx: "둥근 회의 테이블과 의자가 깔리고 「회의 중」 팻말, 테이블 쪽으로 끌려가며 안에서는 계속 피해" },
  transfer: { n: 7, name: "인사 발령 났습니다", line: "○○팀만 남으세요.", how: "발령문에 적힌 초록 칸으로 가요. 나머지는 전부 터져요", fx: "판 곳곳에 영업·인사·총무·심해 파견 칸이 깔리고 발령문이 떠요. 3초 뒤 발령난 초록 칸만 안전, 판 나머지는 전부 폭발" },
  line: { n: 8, name: "결재 라인 타세요", line: "결재 라인 다 거쳐서 올려요.", how: "빛줄이 끊긴 초록 빈칸에 서 있거나 빛줄 사이 틈을 따라 돌아요", fx: "보스 이마 초롱에서 담당→팀장→부장→결재권자 결재 칸이 이어진 빛줄 두 가닥이 판을 쓸어요. 빛줄마다 끊긴 빈칸(초록 점선)이 모두 2~3개" },
};
/** 12/6 운영자 2차로 모양이 바뀐 패턴 — 「처음 보는 기술」을 한 번 더 띄운다 (계정마다 본 기술 기억 열쇠에 붙인다) */
export const KYUL_PAT_VER: Partial<Record<KyulPatId, number>> = { press: 2, transfer: 2, line: 2 };
/** 「처음 보는 기술」 본 기술 기억 열쇠 */
export const kyulSeenKey = (id: KyulPatId) => `kyul-${id}${KYUL_PAT_VER[id] ? `-v${KYUL_PAT_VER[id]}` : ""}`;
/**
 * 12/6 운영자 「처음부터 패턴 전부 섞여 나오게, 같은 것만 계속 나오지 않게」:
 * 패턴은 단계와 상관없이 필살기를 뺀 7개를 주머니에 넣고 섞어 하나씩 꺼낸다 (회장님 판 「중복 안 나오게」 판 전체 주머니와 같은 방식 —
 * 주머니가 비면 다시 섞고, 새 주머니 첫 패턴이 바로 전 패턴과 같으면 바꾼다). 단계는 세기만 바꾼다:
 *  1단계 — 패턴 사이 쉬는 시간 길게 · 2단계 — 더 빨라짐(쉬는 시간↓·도장 원·서류 갈래↑) · 3단계(분노) — 두 패턴 한꺼번에
 * 필살기 「전결 처리합니다」는 주머니에 없다 — 2:30·4:00에만 한 번씩 (12/6 운영자 — 처음엔 체력 40%·20%) (한 판 최대 2번 — 12/6 2차 검증: 주머니에도 한 장 있어
 * 한 판에 3~4번 나왔다)
 */
/** 주머니에 넣는 패턴 (필살기 빼고 7개) */
export const KYUL_BAG_IDS: readonly KyulPatId[] = KYUL_PAT_IDS.filter((id) => id !== "final");
export class KyulBag {
  private bag: KyulPatId[] = [];
  /** 바로 전 시전 (3단계 짝·큐 필살기 포함) — 이번 시전은 이것과 겹치지 않게 (12/6 검증: 짝 뒤·큐 필살기 뒤에 같은 패턴이 연달아 나왔다) */
  private prev: KyulPatId[] = [];
  /** 지금 시전 */
  private cur: KyulPatId[] = [];
  constructor(private readonly rng: () => number = Math.random) {}
  private shuffled(): KyulPatId[] {
    const b = [...KYUL_BAG_IDS];
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  }
  /** 주머니 맨 뒤부터 ok인 첫 장을 뺀다 (없으면 null) */
  private takeIdx(ok: (id: KyulPatId) => boolean): KyulPatId | null {
    for (let i = this.bag.length - 1; i >= 0; i--)
      if (ok(this.bag[i])) return this.bag.splice(i, 1)[0];
    return null;
  }
  /** 하나 꺼내기 (새 시전의 첫 패턴 — 바로 전 시전에 나온 것은 건너뛴다) */
  next(): KyulPatId {
    this.prev = this.cur;
    const ok = (id: KyulPatId) => !this.prev.includes(id);
    if (!this.bag.length) this.bag = this.shuffled();
    let id = this.takeIdx(ok);
    // 남은 장이 전부 바로 전 것이면 새 주머니를 밑에 깔고 거기서 (남은 장은 그대로 다음 차례)
    if (!id) {
      this.bag = [...this.shuffled(), ...this.bag];
      id = this.takeIdx(ok)!;
    }
    this.cur = [id];
    return id;
  }
  /** a와 한꺼번에 쓸 수 있는 것 하나 (주머니에서 — 비어 있으면 새 주머니에서, 그래도 없으면 null). 바로 전 시전에 나온 것은 빼고 */
  nextWith(a: KyulPatId): KyulPatId | null {
    if (!this.bag.length) this.bag = this.shuffled();
    const b = this.takeIdx((x) => x !== a && kyulPairOk(a, x) && !this.prev.includes(x));
    if (b) this.cur = [...this.cur, b];
    return b;
  }
  /** 바로 전 시전에 id가 있었나 (큐 필살기를 한 차례 미룰 때) */
  justCast(id: KyulPatId): boolean {
    return this.cur.includes(id);
  }
  /** 주머니 밖에서 낸 시전 (피해 구간 필살기 큐) — 다음 꺼내기가 이것과 겹치지 않게 */
  skip(ids: readonly KyulPatId[]): void {
    this.prev = this.cur;
    this.cur = [...ids];
  }
}
/**
 * 판 하나의 패턴 고르기 (게임 TrenchRun이 쓴다 — 테스트도 같은 것): 주머니(필살기 뺀 7개) + 시간 필살기.
 * 필살기 「전결 처리합니다」는 판 시간 2:30·4:00이 지나면 하나씩 줄 세워 다음 차례에 낸다 (한 판 최대 2번).
 * 한꺼번에 둘 다 지나면 둘을 줄 세우되 연달아 두 번은 안 낸다 (바로 전이 필살기면 한 차례 미룬다)
 */
export class KyulPicker {
  readonly bag: KyulBag;
  private fired = new Set<number>();
  private pending = 0;
  /** 이번 판 낸 필살기 수 */
  finals = 0;
  constructor(rng: () => number = Math.random) {
    this.bag = new KyulBag(rng);
  }
  /** 판 시간(ms)이 흐를 때마다 */
  time(elapsedMs: number): void {
    for (const at of TRENCH_FINAL_SEC)
      if (elapsedMs >= at * 1000 && !this.fired.has(at)) {
        this.fired.add(at);
        this.pending++;
      }
  }
  /** 낼 필살기가 줄 서 있나 (개발 「패턴 멈춤」 중에도 필살기는 낸다) */
  get queued(): boolean {
    return this.pending > 0;
  }
  /** 다음 시전 (phase = 단계 0·1·2 — 3단계는 짝이 되는 것을 하나 더) */
  pick(phase: number): KyulPatId[] {
    if (this.pending > 0 && !this.bag.justCast("final")) {
      this.pending--;
      this.finals++;
      this.bag.skip(["final"]);
      return ["final"];
    }
    const a = this.bag.next();
    const b = phase >= 2 ? this.bag.nextWith(a) : null;
    return b ? [a, b] : [a];
  }
}
/** 3단계 「두 패턴을 한꺼번에」 — 필살기는 늘 혼자, 서로 자리를 다투는 것(압박 면담·인사 발령·회의)끼리는 짝짓지 않는다 */
const KYUL_SOLO: readonly KyulPatId[] = ["final"];
const KYUL_CLASH: readonly (readonly [KyulPatId, KyulPatId])[] = [
  ["press", "transfer"],
  ["press", "meeting"],
  ["transfer", "meeting"],
];
export const kyulPairOk = (a: KyulPatId, b: KyulPatId) => a !== b && !KYUL_SOLO.includes(a) && !KYUL_SOLO.includes(b) && !KYUL_CLASH.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
/** 단계마다 패턴 사이 쉬는 시간 (ms) — 단계가 오를수록 빨라진다 */
export const KYUL_GAP_MS = [1800, 1300, 1000] as const;

/** 인사 발령 부서 4칸 (왼쪽 위 → 오른쪽 위 → 왼쪽 아래 → 오른쪽 아래) */
export const KYUL_DEPTS = ["영업", "인사", "총무", "심해 파견"] as const;
/** 「○○팀만 남으세요.」 — 안전한 칸에 따라 바뀐다 */
export const transferLine = (safe: number) => `${KYUL_DEPTS[safe] ?? KYUL_DEPTS[0]}팀만 남으세요.`;
/**
 * 12/6 패턴 피해 = 내 최대 HP 비율 (피할 수 있는 것 — 낙법으로 피함). 피할 수 없는 것: 수압 0.5초마다 2.5% · 발령 폭발 30% · 필살기 45%.
 * 야근 모드 ×1.5. 부하 「결재 대기 서류 유령」 물기는 최대 HP의 약 4%
 */
export const KYUL_DMG = { approve: 0.1, approveBig: 0.18, paper: 0.04, meeting: 0.04, line: 0.06, ghostBite: 0.04, press: 0.025, transfer: 0.3, final: 0.45 } as const;
/** 인사 발령: 발령문을 읽고 이만큼 뒤 폭발 */
export const KYUL_TRANSFER_MS = 3000;
/** 야근 연장 결재서: 이 시간 안에 못 부수면 야근 모드 */
export const KYUL_OT_DOC_MS = 8000;
/** 결재서 체력: 기준 캐릭터(★67)가 약 3.5초에 부순다 (방어·회피는 보스와 같다 — 3~5초) */
export const KYUL_OT_DOC_HP = Math.round(TRENCH_REF_DPS * 3.5);
/** 야근 모드 20초 · 공격 피해 ×1.5 (기획서 — 시간 감소는 없다) */
export const KYUL_OT_MS = 20_000;
export const KYUL_OT_MUL = 1.5;
/** 12/6 운영자 확정(마지막 확인 추천안): 3단계(분노, 3:20~)에는 보스 패턴 피해 −20% — 현실 캐릭터(★58·★67)·★100이 4:05~4:41에 다 쓰러졌다. 1·2단계·부하 물기는 그대로 */
export const KYUL_RAGE_DMG_MUL = 0.8;
/** 보스 패턴 피해 배율 (phase 0·1·2 · 야근 모드) */
export const kyulDmgMul = (phase: number, overtime: boolean): number => (overtime ? KYUL_OT_MUL : 1) * (phase >= 2 ? KYUL_RAGE_DMG_MUL : 1);
/** 잠깐 회의: 끌려가는 동안 이동 −50% (구르기 쿨타임은 그대로 6초) */
export const KYUL_MEET_SLOW = 0.5;
/** 부하 「결재 대기 서류 유령」 소환 간격 · 마릿수 (단계마다) */
// 12/6 운영자 방침: 소환 간격 1.4배(18초 → 25.2초) · 판에 동시에 최대 6마리 (★67 현실 캐릭터가 5분 버티게 — 부하가 10~12마리 쌓여 쓰러졌다)
// 12/6 운영자 2차 「몬스터가 너무 덜 나옴」: 한 번에 부르는 수·판에 동시에 있는 수를 약 2배로 (6 → 12), 판 가장자리 사방에서 나온다 (kyulGhostSpot)
export const KYUL_GHOST_EVERY_MS = 25_200;
export const KYUL_GHOSTS = [12, 14, 16] as const;
export const KYUL_GHOST_MAX = 12;

// ── 12/6 운영자 2차: 패턴 자리 (판 전체에 고르게 — 캐릭터 자리 기준 + 판 전체 무작위를 섞는다) ──
// Phaser 없는 순수 함수 (게임 TrenchRun · 테스트가 같은 것). 좌표는 판 월드 px, 바닥 = TrenchArena.floor

export type KyulPt = { x: number; y: number };
export type KyulFloor = { x0: number; x1: number; y0: number; y1: number };
export type KyulRect = { x: number; y: number; w: number; h: number };
/** 바닥 위 아무 데나 (가장자리 여백 mx·my) */
export function kyulAnySpot(f: KyulFloor, rng: () => number, mx = 20, my = 16): KyulPt {
  const x0 = f.x0 + mx;
  const x1 = Math.max(x0, f.x1 - mx);
  const y0 = f.y0 + my;
  const y1 = Math.max(y0, f.y1 - my);
  return { x: x0 + rng() * (x1 - x0), y: y0 + rng() * (y1 - y0) };
}
/** 캐릭터에서 dMin~dMax 떨어진 바닥 위 자리 (20번 굴려 못 찾으면 바닥 아무 데나) */
export function kyulSpotNear(f: KyulFloor, p: KyulPt, rng: () => number, dMin: number, dMax: number, mx = 20, my = 16): KyulPt {
  for (let i = 0; i < 20; i++) {
    const a = rng() * Math.PI * 2;
    const d = dMin + rng() * (dMax - dMin);
    const q = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d * 0.62 };
    if (q.x >= f.x0 + mx && q.x <= f.x1 - mx && q.y >= f.y0 + my && q.y <= f.y1 - my) return q;
  }
  return kyulAnySpot(f, rng, mx, my);
}
/** 섞기: 확률 near로 캐릭터 둘레(dMax 안), 아니면 판 전체 아무 데나 */
export function kyulMixSpot(f: KyulFloor, p: KyulPt, rng: () => number, near: number, dMax: number, mx = 20, my = 16): KyulPt {
  return rng() < near ? kyulSpotNear(f, p, rng, 0, dMax, mx, my) : kyulAnySpot(f, rng, mx, my);
}
/** 부하가 나오는 자리: 판 가장자리 사방(왼쪽·오른쪽·아래·위 책상 옆) 중 캐릭터에서 90px 넘게 떨어진 곳 */
export function kyulGhostSpot(f: KyulFloor, p: KyulPt, rng: () => number): KyulPt {
  let q: KyulPt = { x: f.x0 + 10, y: f.y0 + 10 };
  for (let i = 0; i < 12; i++) {
    const side = Math.floor(rng() * 4);
    const t = rng();
    q =
      side === 0
        ? { x: f.x0 + 10, y: f.y0 + 10 + t * (f.y1 - f.y0 - 20) }
        : side === 1
          ? { x: f.x1 - 10, y: f.y0 + 10 + t * (f.y1 - f.y0 - 20) }
          : side === 2
            ? { x: f.x0 + 14 + t * (f.x1 - f.x0 - 28), y: f.y1 - 8 }
            : { x: f.x0 + 14 + t * (f.x1 - f.x0 - 28), y: f.y0 + 6 };
    if (Math.hypot(q.x - p.x, q.y - p.y) > 90) return q;
  }
  return q;
}

/**
 * 인사 발령 칸 (12/6 운영자 2차 「초록 칸을 더 좁게, 나머지 화면 전체가 빨간 블록」): 부서 칸 4개를 판 네 귀퉁이 구역에 하나씩 흩어 깔고
 * (구역 안 자리는 판마다 무작위), 발령난 칸 하나만 안전 — 그 밖 판 전체가 폭발. 칸은 예전(약 104×52)의 절반 넓이
 */
export const KYUL_TRANSFER_CELL = { w: 74, h: 37 } as const;
/** 발령문을 읽고 3초 안에 달려갈 수 있는 거리 (★67 이동 속도 약 81px/초 × 3초에서 읽는 시간을 뺀 값) — 안전 칸은 이 안에서 고른다 */
export const KYUL_TRANSFER_REACH = 190;
export function kyulTransferCells(f: KyulFloor, rng: () => number): KyulRect[] {
  const W = f.x1 - f.x0;
  const H = f.y1 - f.y0;
  const cw = Math.max(40, Math.min(KYUL_TRANSFER_CELL.w, W / 2 - 16));
  const ch = Math.max(22, Math.min(KYUL_TRANSFER_CELL.h, H / 2 - 8));
  const mx = f.x0 + W / 2;
  const my = f.y0 + H / 2;
  // 위 줄은 보스 발밑 패턴 이름 띠 아래로 (바닥이 낮으면 여백을 줄인다)
  const topPad = Math.max(2, Math.min(22, H / 2 - ch - 6));
  const pick = (a: number, b: number) => (b > a ? a + rng() * (b - a) : (a + b) / 2);
  const cell = (col: number, row: number): KyulRect => {
    const xa = col ? mx + 6 : f.x0 + 6;
    const xb = (col ? f.x1 - 6 : mx - 6) - cw;
    const ya = row ? my + 4 : f.y0 + topPad;
    const yb = (row ? f.y1 - 4 : my - 4) - ch;
    return { x: Math.round(pick(xa, xb)), y: Math.round(pick(ya, yb)), w: cw, h: ch };
  };
  return [cell(0, 0), cell(1, 0), cell(0, 1), cell(1, 1)];
}
/** 칸 가장자리까지 거리 (안이면 0) */
export const kyulRectDist = (c: KyulRect, p: KyulPt) => Math.hypot(Math.max(c.x - p.x, 0, p.x - (c.x + c.w)), Math.max(c.y - p.y, 0, p.y - (c.y + c.h)));
/**
 * 안전 칸 고르기: 캐릭터가 닿을 수 있는 칸(KYUL_TRANSFER_REACH 안) 중 무작위 — 그중 화면에 보이는 칸(seen)이 있으면 그 안에서
 * (폰은 판 일부만 보여서 안전 칸이 화면 밖일 수 있었다), 닿는 칸이 없으면 가장 가까운 칸
 */
export function kyulTransferSafe(cells: readonly KyulRect[], p: KyulPt, rng: () => number, reach = KYUL_TRANSFER_REACH, seen?: (c: KyulRect) => boolean): number {
  const near = cells.map((c, i) => [i, kyulRectDist(c, p)] as const).filter(([, d]) => d <= reach);
  const vis = seen ? near.filter(([i]) => seen(cells[i])) : [];
  const ok = vis.length ? vis : near;
  if (ok.length) return ok[Math.floor(rng() * ok.length)][0];
  let best = 0;
  cells.forEach((c, i) => {
    if (kyulRectDist(c, p) < kyulRectDist(cells[best], p)) best = i;
  });
  return best;
}
/** 발령 칸 안인가 (판정 — 캐릭터 발 기준, 아래로 4px 여유) */
export const kyulInCell = (c: KyulRect, p: KyulPt) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h + 4;

/**
 * 결재 라인 빈칸 (12/6 운영자 2차 「피할 구멍 몇 개」): 빛줄 두 가닥이 같은 자리에서 끊긴 빈칸 2~3개 (판마다 자리 무작위).
 * 빈칸 = 초롱에서 거리 d 둘레 — 빛줄이 지나가도 그 거리(바닥의 초록 점선 둘레)에 서 있으면 안 맞는다. dMin~dMax = 바닥 위를 지나는 거리
 */
export const KYUL_LINE_HOLE = 24;
/** 판정은 그림보다 조금 안쪽 (몸이 빈칸 가장자리에 걸치면 맞는다) */
export const KYUL_LINE_HOLE_SAFE = 18;
/** 빈칸끼리 사이 (빈칸 둘이 붙어 하나로 보이지 않게) */
const HOLE_GAP = KYUL_LINE_HOLE * 2 + 12;
export function kyulLineHoles(rng: () => number, dMin: number, dMax: number): number[] {
  const lo = dMin + KYUL_LINE_HOLE * 0.5;
  const hi = Math.max(lo, dMax - KYUL_LINE_HOLE * 0.5);
  const want = rng() < 0.5 ? 2 : 3;
  // 바닥이 낮아 다 못 들어가면 들어가는 만큼 (적어도 2개 — 그래도 안 되면 고르게 나눠 붙인다)
  const fit = Math.floor((hi - lo) / HOLE_GAP) + 1;
  const n = Math.max(2, Math.min(want, fit));
  if (fit < n) return Array.from({ length: n }, (_, i) => Math.round(lo + ((hi - lo) * i) / Math.max(1, n - 1)));
  // 빈칸 사이를 HOLE_GAP씩 띄우고 남는 길이를 무작위로 나눠 준다
  const slack = hi - lo - HOLE_GAP * (n - 1);
  const cuts = Array.from({ length: n }, () => rng() * slack).sort((a, b) => a - b);
  return cuts.map((c, i) => Math.round(lo + c + HOLE_GAP * i));
}
export const kyulInHole = (holes: readonly number[], along: number) => holes.some((h) => Math.abs(along - h) <= KYUL_LINE_HOLE_SAFE);

/**
 * 압박 면담 (12/6 운영자 2차 「더 좁게, 다 좁혀진 뒤에는 패턴이 이동」): 남는 원 반지름 96 → 64, 다 좁혀진 뒤 3초 동안 원이 천천히 움직인다
 * (★67 이동 속도 약 81px/초의 3분의 1쯤 — 따라 걸으면 된다). 원 자리는 캐릭터 둘레·판 전체를 섞는다
 */
export const KYUL_PRESS_SAFE_R = 64;
export const KYUL_PRESS_MOVE = 28;
/** 판 시작부터: 조이기 2.6초 · 좁힌 채 움직이기 3초 · 다시 풀기 1.2초 */
export const KYUL_PRESS_MS = { close: 2600, hold: 5600, end: 6800 } as const;

// ── 체력 ──

/** 보스 방어·회피 (야근 빌딩 TRENCH_EQ_FLOOR층 세기) */
export const kyulStats = () => towerMonsterStats("ds_kyul", TRENCH_EQ_FLOOR);
/** 보스 체력 (12/6 5,000만 고정 — leader(1위 기록)는 더 안 쓴다) */
export const trenchBossHp = (): number => TRENCH_HP;

// ── 피해 구간 상자 ──

export type TrenchBox = { dmg: number; pearls: number; points: number };
/**
 * 12/6 운영자 확정 (심해 포인트를 야근 빌딩처럼 진행에 따라 — 시간당 약 1,200P 수준): 상자 하나 열 때마다 20P (다섯 개 100P)
 * + 버틴 2:30마다 40P (5:00까지 80P) · 처치하면 상자 다섯 개 + 버팀 80P + 처치 150P (최대 330P)
 */
export const TRENCH_BOX_POINTS = 20;
/** 12/6 「심해에는 문턱 없이」 — 5:00 버팀 80P 한 번 대신 2:30마다 40P (인장과 같은 구간 · 최대 80P) */
export const TRENCH_SURVIVE_POINTS = 80;
export const TRENCH_HOLD_POINTS = 40;
export const TRENCH_KILL_POINTS = 150; // 12/6 처치(250P)가 3,500만 넣고 버티기(180P)보다 늘 많게
/** 피해량 200만·500만·1,000만·2,000만·3,500만 (넘친 피해는 빼고 — 처치하면 다섯 개 다). 12/6 허들 없애기: 상자는 진주·포인트만 (인장·잠수 장비는 뺐다) */
export const TRENCH_BOXES: readonly TrenchBox[] = [
  { dmg: 2_000_000, pearls: 5, points: TRENCH_BOX_POINTS },
  { dmg: 5_000_000, pearls: 5, points: TRENCH_BOX_POINTS },
  { dmg: 10_000_000, pearls: 5, points: TRENCH_BOX_POINTS },
  { dmg: 20_000_000, pearls: 5, points: TRENCH_BOX_POINTS },
  { dmg: 35_000_000, pearls: 10, points: TRENCH_BOX_POINTS },
];
/** 12/6 잠수 장비: 끝난 판 15% 한 번 + 처치하면 15% 한 번 더 (네 곳 중 가장 높게 — 다른 곳 한 판 약 9%) */
export const TRENCH_GEAR_RUN = DEEP_GEAR_ZONE_ODDS.trenchRun;
export const TRENCH_GEAR_KILL = DEEP_GEAR_ZONE_ODDS.trenchKill;
/** 「200만」「1,000만」「3,500만」 (만 단위 — 상자 칸·결과 창·알림 같은 글) */
export const trenchMan = (n: number) => {
  const man = Math.round(n / 10_000);
  return man >= 1 ? `${man.toLocaleString("ko-KR")}만` : Math.round(n).toLocaleString("ko-KR");
};
/** 깎은 체력 % (0..100 — 넘친 피해는 빼고) */
export const trenchPct = (damage: number, hp: number) => (hp > 0 ? Math.min(100, (Math.max(0, damage) / hp) * 100) : 0);
/** 연 상자 (넣은 피해가 넘은 구간 · 처치하면 다 — 피해는 체력에서 자른 값) */
export const trenchBoxesOf = (damage: number, killed = false): TrenchBox[] => (killed ? [...TRENCH_BOXES] : TRENCH_BOXES.filter((b) => damage >= b.dmg));
/** 5:00까지 버텼나 (쓰러지지도·그만두지도·처치하지도 않고 판 시간이 다 됐다 — 시계 오차 1.5초 봐준다. 판 시간은 checkTrenchFinish가 실제 시간과 맞춘다) */
export const trenchSurvived = (r: Pick<TrenchResult, "durationMs" | "died" | "quit" | "killed">) => !r.killed && !r.died && !r.quit && r.durationMs >= TRENCH_RUN_SEC * 1000 - 1500;
/** 12/6 운영자 확정 「2분 30초 버틸 때마다 인장 1개」 — 구간 길이 2:30 · 한 판 최대 2개 (2:30 · 5:00) */
export const TRENCH_HOLD_SEC = 150;
export const TRENCH_HOLD_MAX = 2;
/**
 * 버틴 구간 인장: 판 시작부터 2:30마다 1개 (최대 2). 처치하면 남은 구간까지 다 (2개) · 5:00 버팀(trenchSurvived — 시계 오차 1.5초)도 2개.
 * 쓰러지거나 그만둔 판은 그때까지 지난 구간만. 판 시간은 checkTrenchFinish가 서버 시계와 맞추고, 쓰러진 판은 게임이 쓰러진 순간으로 낸다 (game/rpg/HuntScene trenchReport)
 */
export const trenchHoldSeals = (r: Pick<TrenchResult, "durationMs" | "died" | "quit" | "killed">): number =>
  r.killed || trenchSurvived(r) ? TRENCH_HOLD_MAX : Math.min(TRENCH_HOLD_MAX, Math.floor(Math.max(0, r.durationMs) / (TRENCH_HOLD_SEC * 1000)));
/** 판 포인트 (보상 판만): 연 상자 × 20P + 버틴 2:30 구간마다 40P + 처치 150P */
export function trenchPoints(damage: number, killed: boolean, holds: number): { boxes: number; survive: number; kill: number; total: number } {
  const boxes = trenchBoxesOf(damage, killed).reduce((a, b) => a + b.points, 0);
  const kill = killed ? TRENCH_KILL_POINTS : 0;
  // 버틴 구간마다 40P (2:30 · 5:00 — 처치하면 trenchHoldSeals가 2구간)
  const survive = Math.max(0, Math.min(TRENCH_HOLD_MAX, holds)) * TRENCH_HOLD_POINTS;
  return { boxes, survive, kill, total: boxes + survive + kill };
}
/**
 * 판 보상 합: 상자 진주 + 버틴 구간 인장 + 잠수 장비 확률들 (굴림은 서버가 판 드롭 시드로 lib/deep/rewards rollDeepGearMany, 판당 최대 2개).
 * r = 판 결과 (처치 · 판 시간 · 쓰러짐/그만두기). 잠수 장비는 끝난 판(deepRunDone — 시작 직후 그만두기만 뺀다) 15% + 처치 15%
 */
export function trenchLoot(damage: number, r: Partial<Pick<TrenchResult, "durationMs" | "died" | "quit" | "killed">> = {}): { boxes: number[]; pearls: number; seals: number; gearChances: number[] } {
  const killed = !!r.killed;
  const durationMs = r.durationMs ?? 0;
  const bx = trenchBoxesOf(damage, killed);
  const gearChances: number[] = [];
  if (deepRunDone(durationMs, killed)) gearChances.push(TRENCH_GEAR_RUN);
  if (killed) gearChances.push(TRENCH_GEAR_KILL);
  const seals = trenchHoldSeals({ durationMs, died: !!r.died, quit: !!r.quit, killed });
  return { boxes: bx.map((b) => b.dmg), pearls: bx.reduce((a, b) => a + b.pearls, 0), seals, gearChances };
}

/** 초월 경험치: 야근 빌딩과 같은 분당 기준 (1분 = TRENCH_EQ_FLOOR층 한 층). 보상 판을 다 쓴 판은 절반 */
export function trenchTExp(durationMs: number, reward: boolean): number {
  const min = Math.max(0, Math.min(TRENCH_RUN_SEC * 1000, durationMs)) / 60_000;
  const n = floorTExp(TRENCH_EQ_FLOOR) * min;
  return Math.round(reward ? n : n / 2);
}

// ── 판 끝 검증 ──

/** 피해 상한 여유 (야근 빌딩·회장님 독대와 같은 ×3 — lib/rpg/dealCap MARGIN) */
export const TRENCH_DEAL_MARGIN = 3;
/** 한 판 처치 수 상한 (부하 소환 + 결재서 넉넉히) */
export const TRENCH_KILL_CAP = 300;
export const trenchDamageCap = (dm: number, durationMs: number) => dm * TRENCH_DEAL_MARGIN * (Math.max(0, durationMs) / 1000);

export type TrenchResult = {
  /** 보스에게 넣은 피해 (넘친 피해 포함 — 서버가 체력에서 자른다) */
  damage: number;
  durationMs: number;
  /** 보스 체력을 다 깎았다 (처치) */
  killed: boolean;
  died: boolean;
  quit?: boolean;
  kills: Partial<Record<string, number>>;
  potionsUsed?: Record<string, number>;
};
export type TrenchVerdict = { ok: true } | { ok: false; why: string };

/** 결과 검증 (판 시간 · 피해 상한(dealCap) · 처치 · 처치 수). ageMs = 서버 시계로 판 시작부터 지난 시간 */
export function checkTrenchFinish(r: TrenchResult, a: { ageMs: number; dm: number; hp: number }): TrenchVerdict {
  if (!Number.isFinite(r.damage) || r.damage < 0) return { ok: false, why: `피해 ${r.damage}` };
  if (!Number.isFinite(r.durationMs) || r.durationMs < 0 || r.durationMs > TRENCH_RUN_SEC * 1000 + DEEP_FINISH_SLACK_MS) return { ok: false, why: `판 시간 ${r.durationMs}` };
  if (a.ageMs < -DEEP_FINISH_SLACK_MS || a.ageMs > DEEP_TICKET_MS) return { ok: false, why: `티켓 나이 ${a.ageMs}` };
  if (r.durationMs > a.ageMs + DEEP_FINISH_SLACK_MS) return { ok: false, why: `판 시간이 실제보다 김 ${r.durationMs} > ${a.ageMs}` };
  const cap = trenchDamageCap(a.dm, r.durationMs);
  if (r.damage > cap) return { ok: false, why: `피해 상한 ${Math.round(r.damage)} > ${Math.round(cap)}` };
  if (r.killed && r.damage < a.hp * 0.999) return { ok: false, why: `처치인데 피해 모자람 ${Math.round(r.damage)} < ${a.hp}` };
  let kills = 0;
  for (const [id, n] of Object.entries(r.kills ?? {})) {
    if (!/^ds_/.test(id) || !Number.isInteger(n) || (n ?? 0) < 0) return { ok: false, why: `처치 기록 ${id}` };
    kills += n ?? 0;
  }
  if (kills > TRENCH_KILL_CAP) return { ok: false, why: `처치 수 ${kills}` };
  return { ok: true };
}

// ── 주간 레이스 「결재권자 피해량」 순위 (12/6 운영자) ──

/** 레이스 한 줄 (score = 피해 · killMs = 처치한 판이면 처치 시간 ms) */
export type TrenchRankRec = { score: number; killMs?: number };
const killed = (r: TrenchRankRec) => r.killMs !== undefined && r.killMs !== null && Number.isFinite(r.killMs);
/**
 * 순위 비교 (음수 = a가 위, 0 = 같음): 처치한 판은 처치 못 한 판보다 늘 위 · 처치끼리는 처치 시간 짧은 순 · 처치 못 한 판끼리는 피해 큰 순.
 * 서버 저장소(lib/deep/race)·레이스 탭·판 안 순위 칸·결과 창이 모두 이것으로 줄 세운다
 */
export function trenchRankCmp(a: TrenchRankRec, b: TrenchRankRec): number {
  const ka = killed(a);
  const kb = killed(b);
  if (ka !== kb) return ka ? -1 : 1;
  if (ka) return (a.killMs as number) - (b.killMs as number);
  return b.score - a.score;
}
/** 둘 중 순위에 남는 기록 (같으면 먼저 것 a — 이번 주 기록은 더 좋을 때만 바뀐다) */
export const trenchBetterOf = <T extends TrenchRankRec>(a: T | null, b: T | null): T | null => (!a ? b : !b ? a : trenchRankCmp(b, a) < 0 ? b : a);

/**
 * 이번 판이 들어갈 이번 주 순위 (rows = 다른 사람 포함 위 몇 줄, 내 줄은 me · mine = 이번 주 내 기록 · live = 이번 판) — 판 안 「이대로면 이번 주 n위」.
 * 내 줄은 이번 주 기록과 이번 판 중 순위가 좋은 쪽. 나보다 확실히 위인 다른 사람 수 + 1
 */
export function trenchLiveRank(rows: readonly (TrenchRankRec & { me: boolean })[], mine: TrenchRankRec | null, live: TrenchRankRec): number {
  const best = trenchBetterOf(mine && mine.score > 0 ? mine : null, live) ?? live;
  return rows.filter((r) => !r.me && trenchRankCmp(r, best) < 0).length + 1;
}
