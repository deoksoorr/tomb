// 발밑이 물인지 → 보이는 헤엄 여부 (entities/Player가 프레임마다 묻는다). 순수 계산이라 테스트한다.
//
// 11/16 r18 사용자 「물가를 비스듬히 걸으면 튀어요」: 물가 경계에서 헤엄·걷기가 프레임마다 바뀌지 않게 새 값이 WET_HOLD_MS 이어져야 바꿨다.
// 11/29 운영자 「잔교에서 좌대 4~6으로 갈 때 처음 벗어날 때 수영이 바로 안 돼」: 그 기다림이 시간이라 걷는(56px/s)·달리는(101px/s) 사람은
// 잔교 끝을 9~16px 지나서야 헤엄쳤다 (돌아올 때는 헤엄 속도라 5px — 그래서 돌아오는 건 괜찮아 보였다).
// → 발이 경계에서 WET_DEEP_PX 넘게 들어가 둘레 네 점이 다 같은 쪽이면 기다리지 않고 바로 바꾼다. 경계를 따라 비스듬히 걷는 동안은
//   둘레 점이 섞여 지금처럼 시간으로 버틴다 (움찔거림 그대로 막는다). 나가는 쪽·들어오는 쪽이 같은 거리에서 바뀐다.

/** 경계에서 헤엄↔걷기가 바뀌기까지 (ms — 경계 가까이에서만) */
export const WET_HOLD_MS = 160;
/** 경계에서 이만큼(px) 넘게 들어가면 기다리지 않고 바로 바꾼다 */
export const WET_DEEP_PX = 2;

export class WetGate {
  private raw = false;
  private since = 0;
  private cur: boolean | null = null;

  /** 지금 보이는 헤엄 여부 (water = 발밑 물 판정, x·y = 발) */
  step(water: (x: number, y: number) => boolean, x: number, y: number, now: number): boolean {
    const raw = water(x, y);
    if (raw !== this.raw) {
      this.raw = raw;
      this.since = now;
    }
    if (this.cur !== raw && (this.cur === null || now - this.since >= WET_HOLD_MS || deepIn(water, x, y, raw))) this.cur = raw;
    return this.cur;
  }
}

/** 발 둘레 네 점(WET_DEEP_PX)이 다 raw 쪽인지 (경계에서 충분히 들어갔는지) */
function deepIn(water: (x: number, y: number) => boolean, x: number, y: number, raw: boolean): boolean {
  const d = WET_DEEP_PX;
  return water(x - d, y) === raw && water(x + d, y) === raw && water(x, y - d) === raw && water(x, y + d) === raw;
}
