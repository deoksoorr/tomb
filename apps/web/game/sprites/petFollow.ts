// 12/11 따라다니는 펫 충돌 (운영자 「나는 막혀서 돌아가는데 펫은 뚫고 온다 — 펫도 통과 못 하게」).
// 펫 발밑 상자가 플레이어와 같은 정적 충돌 상자(벽·건물·울타리·나무·가구·묘비 …)를 지나가지 못하게 한다:
//   - 주인 뒤 자리까지 곧게 갈 수 있으면 예전처럼 느긋하게 따라간다 (같은 지연)
//   - 곧게 못 가면 주인이 지나온 발자취(4px마다 찍은 점)를 따라 장애물을 돌아온다
//   - 주인 뒤 자리가 벽 속이면 더 가까운 자리·옆·앞으로 (그것도 안 되면 주인 발치)
//   - 주인이 순간 이동했거나(한 프레임에 48px 넘게) 너무 멀거나(120px) 1.2초 넘게 길이 막히면 주인 옆으로 다시 나타난다
// 나는 펫(hover)은 낮은 물건(가구·묘비·의자·담)은 넘어 날고 벽·건물·나무는 막힌다.
// 화면과 무관한 순수 계산이라 테스트할 수 있다 (장면은 PetSolid로 상자만 건넨다 — game/world/petSolid)

/** 펫을 막는 상자 (x, y = 왼쪽 위). low = 낮은 물건 (나는 펫은 넘어 난다) */
export type PetRect = { x: number; y: number; w: number; h: number; low: boolean };

/** 장면이 주는 충돌 상자 찾기: 이 영역과 겹치는 상자를 out에 채운다 (out은 비우고 쓴다) */
export interface PetSolid {
  query(x: number, y: number, w: number, h: number, out: PetRect[]): void;
}

/** 장면 data 키 (scene.data.set(PET_SOLID_KEY, solid)) */
export const PET_SOLID_KEY = "petSolid";

/** 펫 발밑 상자 높이 (플레이어 몸 상자 5px보다 낮게 — 주인이 지나간 길은 펫도 지나간다) */
export const PET_BOX_H = 3;
/** 펫 발밑 상자 반폭: 그림 폭의 1/4 (2~4px — 플레이어 몸 상자 반폭 4px을 넘지 않는다) */
export function petBoxHalf(artW: number): number {
  return Math.max(2, Math.min(4, Math.round(artW / 4)));
}

/** 발자취 점 간격·개수 (4px × 64 = 256px 길) */
const CRUMB_STEP = 4;
const CRUMBS = 64;
/** 주인이 한 프레임에 이만큼 넘게 옮기면 순간 이동 (발자취를 버리고 펫도 옆으로) */
export const PET_WARP_PX = 48;
/** 펫이 주인에게서 이만큼 넘게 떨어지면 옆으로 다시 나타난다 */
export const PET_FAR_PX = 120;
/** 길이 막혀 이만큼 못 다가가면 옆으로 다시 나타난다 */
export const PET_STUCK_MS = 1200;
/** 이 거리 안이면 「멈춰 있음」이 끼임이 아니다 (주인 옆에 앉아 있는 것) */
const NEAR_PX = 18;
const EPS = 0.01;

type Pt = { x: number; y: number };

export class PetPath {
  private readonly cx = new Float64Array(CRUMBS);
  private readonly cy = new Float64Array(CRUMBS);
  /** 다음에 쓸 칸, 찍힌 개수 */
  private head = 0;
  private n = 0;
  private ox = NaN;
  private oy = NaN;
  private stuck = 0;
  /** 쉬는 중 빠른 길: 지난 프레임 목표·뒤 자리 */
  private rest = false;
  private restN = 0;
  private gx = 0;
  private gy = 0;
  private rtx = NaN;
  private rty = NaN;
  private readonly rects: PetRect[] = [];
  private hw = 3;
  private fly = false;
  /** 시험용: 마지막 프레임에 다시 나타났나 · 왜 (warp 순간 이동 · far 멀어짐 · inside 벽 속 · stuck 끼임) */
  snapped = false;
  snapWhy = "";

  /** 펫을 새로 세울 때 (입기·내리기·미리보기) */
  clear(): void {
    this.rest = false;
    this.n = 0;
    this.head = 0;
    this.ox = this.oy = NaN;
    this.stuck = 0;
  }

  /** 주인 발자취만 찍는다 (충돌을 안 보는 프레임 — 화면 밖 남의 펫) */
  record(ox: number, oy: number): void {
    if (!Number.isNaN(this.ox) && Math.hypot(ox - this.ox, oy - this.oy) > PET_WARP_PX) this.n = 0;
    this.ox = ox;
    this.oy = oy;
    if (this.n > 0) {
      const j = (this.head + CRUMBS - 1) % CRUMBS;
      if (Math.hypot(ox - this.cx[j], oy - this.cy[j]) < CRUMB_STEP) return;
    }
    this.cx[this.head] = ox;
    this.cy[this.head] = oy;
    this.head = (this.head + 1) % CRUMBS;
    if (this.n < CRUMBS) this.n++;
  }

  /**
   * 한 프레임: p(펫 발밑)를 o(주인 발밑) 뒤 자리 t 쪽으로 옮긴다. k = 이번 프레임 따라가기 비율 (1 - e^(-dt/지연)).
   * alts = t가 막혔을 때 차례로 볼 다른 자리 (주인 기준 오프셋). 돌려주는 값: 막힘을 무시하고 예전처럼 따라갔나 (갈 곳이 없음)
   */
  step(p: Pt, o: Pt, t: Pt, alts: readonly (readonly [number, number])[], k: number, dt: number, solid: PetSolid, hw: number, fly: boolean): boolean {
    this.snapped = false;
    // 쉬는 중 (주인·뒤 자리가 그대로이고 펫이 이미 목표에 와 있다): 상자를 다시 찾지 않는다 — 60명 채널은 대부분 서 있다.
    // 가구가 새로 놓이는 경우를 위해 30프레임마다 한 번은 제대로 본다
    if (this.rest && o.x === this.ox && o.y === this.oy && t.x === this.rtx && t.y === this.rty && Math.abs(p.x - this.gx) < 0.25 && Math.abs(p.y - this.gy) < 0.25 && ++this.restN % 30 !== 0) {
      p.x += (this.gx - p.x) * k;
      p.y += (this.gy - p.y) * k;
      return false;
    }
    this.rest = false;
    const warped = !Number.isNaN(this.ox) && Math.hypot(o.x - this.ox, o.y - this.oy) > PET_WARP_PX;
    this.record(o.x, o.y);
    this.hw = hw;
    this.fly = fly;
    // 주인·뒤 자리·펫 둘레 상자 (다른 자리 후보까지 들어가게 넉넉히)
    const x0 = Math.min(p.x, o.x, t.x) - 16;
    const y0 = Math.min(p.y, o.y, t.y) - 16;
    const x1 = Math.max(p.x, o.x, t.x) + 16;
    const y1 = Math.max(p.y, o.y, t.y) + 16;
    solid.query(x0, y0, x1 - x0, y1 - y0, this.rects);
    const goal = this.pickGoal(o, t, alts);
    if (!goal) {
      // 주인도 막힌 자리(벤치 위 등)라 갈 곳이 없다 → 예전처럼
      this.stuck = 0;
      p.x += (t.x - p.x) * k;
      p.y += (t.y - p.y) * k;
      return true;
    }
    const gap = Math.hypot(p.x - o.x, p.y - o.y);
    if (warped || gap > PET_FAR_PX || this.blockedAt(p.x, p.y)) {
      this.snap(p, goal, warped ? "warp" : gap > PET_FAR_PX ? "far" : "inside");
      return false;
    }
    if (this.segClear(p.x, p.y, goal.x, goal.y)) {
      p.x += (goal.x - p.x) * k;
      p.y += (goal.y - p.y) * k;
      this.stuck = 0;
      this.rest = true;
      this.gx = goal.x;
      this.gy = goal.y;
      this.rtx = t.x;
      this.rty = t.y;
      return false;
    }
    // 곧게 못 간다 → 발자취를 따라 (발자취 상자를 다시 찾는다)
    let bx0 = p.x;
    let by0 = p.y;
    let bx1 = p.x;
    let by1 = p.y;
    for (let i = 0; i < this.n; i++) {
      const j = (this.head + CRUMBS - 1 - i) % CRUMBS;
      bx0 = Math.min(bx0, this.cx[j]);
      by0 = Math.min(by0, this.cy[j]);
      bx1 = Math.max(bx1, this.cx[j]);
      by1 = Math.max(by1, this.cy[j]);
    }
    bx0 = Math.min(bx0, goal.x);
    by0 = Math.min(by0, goal.y);
    bx1 = Math.max(bx1, goal.x);
    by1 = Math.max(by1, goal.y);
    solid.query(bx0 - 8, by0 - 8, bx1 - bx0 + 16, by1 - by0 + 16, this.rects);
    // 가장 최근(주인에 가까운) 점 중 곧게 보이는 것
    let seen = -1;
    for (let i = 0; i < this.n; i++) {
      const j = (this.head + CRUMBS - 1 - i) % CRUMBS;
      if (this.segClear(p.x, p.y, this.cx[j], this.cy[j])) {
        seen = i;
        break;
      }
    }
    if (seen < 0) {
      // 보이는 발자취가 없다 (남의 펫: 주인 자리가 보간으로 모퉁이를 스쳐 발자취가 벽 끝에 붙었을 때 등) →
      // 플레이어처럼 가로·세로 따로 미끄러지며 목표 쪽으로 (벽을 따라 끝까지 가면 다시 보인다). 주인에게 못 다가가면 끼임으로 센다
      const before = Math.hypot(p.x - o.x, p.y - o.y);
      const m = Math.min(Math.hypot(goal.x - p.x, goal.y - p.y) * k, 3);
      const d = Math.hypot(goal.x - p.x, goal.y - p.y) || 1;
      const nx = p.x + ((goal.x - p.x) * m) / d;
      if (this.segClear(p.x, p.y, nx, p.y)) p.x = nx;
      const ny = p.y + ((goal.y - p.y) * m) / d;
      if (this.segClear(p.x, p.y, p.x, ny)) p.y = ny;
      if (Math.hypot(p.x - o.x, p.y - o.y) < before - 0.05) this.stuck = 0;
      else this.stuck += dt;
      if (this.stuck > PET_STUCK_MS) this.snap(p, goal, "stuck");
      return false;
    }
    // 남은 길 = 펫 → 그 점 → … → 가장 최근 점 → 목표. 예전 따라가기와 같은 비율로 그 길을 줄인다
    const at = (i: number): Pt => {
      const j = (this.head + CRUMBS - 1 - i) % CRUMBS;
      return { x: this.cx[j], y: this.cy[j] };
    };
    let len = 0;
    let prev: Pt = p;
    for (let i = seen; i >= 0; i--) {
      const c = at(i);
      len += Math.hypot(c.x - prev.x, c.y - prev.y);
      prev = c;
    }
    len += Math.hypot(goal.x - prev.x, goal.y - prev.y);
    let move = len * k;
    const sx = p.x;
    const sy = p.y;
    prev = { x: p.x, y: p.y };
    for (let i = seen; i >= -1 && move > 0; i--) {
      const c = i >= 0 ? at(i) : goal;
      // 다음 점까지 곧게 못 가면 여기서 멈춘다 (발자취 사이가 막힌 드문 경우 — 다음 프레임에 다시 고른다)
      if (i < seen && !this.segClear(prev.x, prev.y, c.x, c.y)) break;
      const d = Math.hypot(c.x - prev.x, c.y - prev.y);
      if (d <= move) {
        prev = c;
        move -= d;
      } else {
        prev = { x: prev.x + ((c.x - prev.x) * move) / d, y: prev.y + ((c.y - prev.y) * move) / d };
        move = 0;
      }
    }
    p.x = prev.x;
    p.y = prev.y;
    // 발자취를 따라 움직이고 있으면 끼임이 아니다 (돌아오는 동안 잠깐 멀어질 수 있다)
    if (Math.hypot(p.x - sx, p.y - sy) > 0.05 || Math.hypot(p.x - o.x, p.y - o.y) < NEAR_PX) this.stuck = 0;
    else {
      this.stuck += dt;
      if (this.stuck > PET_STUCK_MS) this.snap(p, goal, "stuck");
    }
    return false;
  }

  /** 뒤 자리 → 다른 자리 후보 → 주인 발치 중 처음으로 비어 있고 주인에게서 곧게 닿는 곳 (없으면 null) */
  private pickGoal(o: Pt, t: Pt, alts: readonly (readonly [number, number])[]): Pt | null {
    if (!this.blockedAt(t.x, t.y) && this.segClear(o.x, o.y, t.x, t.y, true)) return t;
    for (const [dx, dy] of alts) {
      const x = o.x + dx;
      const y = o.y + dy;
      if (!this.blockedAt(x, y) && this.segClear(o.x, o.y, x, y, true)) return { x, y };
    }
    return this.blockedAt(o.x, o.y) ? null : o;
  }

  private snap(p: Pt, goal: Pt, why: string): void {
    p.x = goal.x;
    p.y = goal.y;
    this.stuck = 0;
    this.snapped = true;
    this.snapWhy = why;
  }

  /** 펫 발밑 상자 (가운데 x, 바닥 y)가 막힌 상자와 겹치나 */
  blockedAt(x: number, y: number): boolean {
    const hw = this.hw;
    for (const r of this.rects) {
      if (this.fly && r.low) continue;
      if (x + hw > r.x + EPS && x - hw < r.x + r.w - EPS && y > r.y + EPS && y - PET_BOX_H < r.y + r.h - EPS) return true;
    }
    return false;
  }

  /**
   * 펫 발밑 상자가 a → b로 곧게 미끄러질 때 막힌 상자에 닿지 않나 (상자를 펫 크기만큼 키우고 선분과 겹침 검사).
   * fromInside = a에서 이미 겹친 상자는 무시 (주인이 벤치에 앉아 몸이 상자 안일 때 — 자리 고르기에만)
   */
  private segClear(ax: number, ay: number, bx: number, by: number, fromInside = false): boolean {
    const hw = this.hw;
    const dx = bx - ax;
    const dy = by - ay;
    for (const r of this.rects) {
      if (this.fly && r.low) continue;
      // 펫 발밑 상자가 겹치는 발 자리 = (r.x - hw, r.x + r.w + hw) × (r.y, r.y + r.h + 상자 높이)
      const minX = r.x - hw + EPS;
      const maxX = r.x + r.w + hw - EPS;
      const minY = r.y + EPS;
      const maxY = r.y + r.h + PET_BOX_H - EPS;
      if (fromInside && ax > minX && ax < maxX && ay > minY && ay < maxY) continue;
      let t0 = 0;
      let t1 = 1;
      if (Math.abs(dx) < 1e-9) {
        if (ax <= minX || ax >= maxX) continue;
      } else {
        let u0 = (minX - ax) / dx;
        let u1 = (maxX - ax) / dx;
        if (u0 > u1) [u0, u1] = [u1, u0];
        t0 = Math.max(t0, u0);
        t1 = Math.min(t1, u1);
        if (t0 >= t1) continue;
      }
      if (Math.abs(dy) < 1e-9) {
        if (ay <= minY || ay >= maxY) continue;
      } else {
        let v0 = (minY - ay) / dy;
        let v1 = (maxY - ay) / dy;
        if (v0 > v1) [v0, v1] = [v1, v0];
        t0 = Math.max(t0, v0);
        t1 = Math.min(t1, v1);
        if (t0 >= t1) continue;
      }
      return false;
    }
    return true;
  }
}
