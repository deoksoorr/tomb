import * as Phaser from "phaser";
import { faceAnchor } from "../../sprites/avatar";

// 12/6 심해 잠수 내 캐릭터 잠수 차림 (시안 dive_realtime: 머리를 덮는 유리 방울 헬멧 + 목 금빛 고리) + 운영자 「산소 줄이 몸에 붙어 위로 이어져야」:
//  산소 줄은 헬멧 뒤 꼭대기(등 쪽)에서 나와 수면(화면 위) 쪽으로 늘어진다. 매 프레임(씬 postupdate — 걷기·달리기·구르기·공격 자세가 다 정해진 뒤)
//  내 그림의 얼굴 자리(AvatarView.faceAt — 몸 17가지 · 보는 방향 · 키운 몸 · 띄운 높이 반영)에서 다시 잡고, 구를 때 몸이 도는 각도(sprite.angle)대로 같이 돈다.
//  앞·옆을 보면 줄은 몸 뒤(그림 아래 층), 뒤를 보면 등에서 나오는 게 보이게 몸 앞 층.

export type Facing = "down" | "left" | "right" | "up";
/** 내 캐릭터 그림 중 여기서 쓰는 것 (game/entities/AvatarView) */
export type SuitAvatar = {
  readonly sprite: Phaser.GameObjects.Sprite;
  faceAt(out: { x: number; y: number }): { x: number; y: number };
  /** 12/6 머리 위 산소 막대 자리 (이름표 · 이름표를 위로 띄우는 높이 — AvatarView) */
  readonly label?: Phaser.GameObjects.BitmapText;
  readonly unit?: { lift: number };
};

/** 산소 줄 색 (고무 줄 — 진한 테 + 노란 줄 + 밝은 결) */
const HOSE_EDGE = 0x1a1410;
const HOSE = 0xd89a32;
const HOSE_HI = 0xffd88a;
/** 줄 16마디 중 몸 층에 그리는 마디 수 (헬멧에서 약 1/8) */
const HOSE_NEAR = 2;
/** 줄 위쪽 층: 잠수 판 벽·물 바탕(DiveArena −1010~−990) 바로 위 — 몬스터·숫자·말풍선·방울(y 깊이)보다 아래 */
const HOSE_FAR_DEPTH = -980;

export type SuitPose = { cx: number; cy: number; r: number; ax: number; ay: number; ringY: number; front: boolean };

/** 헬멧 가운데·반지름 · 줄이 붙는 자리 (월드 좌표) — 시험이 몸 17가지 × 4방향으로 이 값을 잰다 */
export function suitPose(av: SuitAvatar, body: string, facing: Facing, big = 1): SuitPose {
  const s = av.sprite;
  const f = av.faceAt({ x: 0, y: 0 });
  const fa = faceAnchor(body, facing);
  const r = Phaser.Math.Clamp(fa.top - fa.up + 4, 7, 15) * big;
  // 얼굴 가운데에서 조금 위가 헬멧 가운데 (모자·귀까지 덮게)
  const ox = f.x - s.x;
  const oy = f.y - s.y - 1 * big;
  // 줄 자리: 머리 뒤 꼭대기 (옆모습은 보는 쪽 반대 · 앞뒤는 정수리)
  const back = facing === "left" ? 1 : facing === "right" ? -1 : 0;
  const hx = ox + back * r * 0.62;
  const hy = oy - r * (back ? 0.78 : 0.98);
  const a = Phaser.Math.DegToRad(s.angle || 0);
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const rot = (x: number, y: number) => ({ x: s.x + x * cos - y * sin, y: s.y + x * sin + y * cos });
  const c = rot(ox, oy);
  const h = rot(hx, hy);
  const ring = rot(ox, oy + r * 0.82);
  return { cx: c.x, cy: c.y, r, ax: h.x, ay: h.y, ringY: ring.y, front: facing === "up" };
}

export class DiveSuit {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  /** 12/6 마지막 확인: 줄 대부분(몸에서 떨어진 위쪽)은 바닥 바로 위 층 — 몬스터·피해 숫자·말풍선·공기 방울 위로 지나가던 것 */
  private readonly far: Phaser.GameObjects.Graphics;
  private lastX = 0;
  private lag = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reduced: boolean,
  ) {
    this.back = scene.add.graphics();
    this.front = scene.add.graphics();
    this.far = scene.add.graphics().setDepth(HOSE_FAR_DEPTH);
  }

  /** 한 프레임 그리기. topY = 줄이 이어지는 위 끝 (수면 또는 화면 위 밖) */
  draw(av: SuitAvatar, body: string, facing: Facing, now: number, topY: number, big = 1): SuitPose {
    const p = suitPose(av, body, facing, big);
    const s = av.sprite;
    const d = s.depth;
    // 움직이면 줄이 뒤로 끌린다 (부드럽게 따라온다)
    const vx = p.ax - this.lastX;
    this.lastX = p.ax;
    this.lag = this.lag * 0.9 + Phaser.Math.Clamp(-vx * 3, -24, 24) * 0.1;
    const t = now / 1000;
    const sway = this.reduced ? 0 : Math.sin(t * 0.9) * 5;
    const hose = p.front ? this.front : this.back;
    const other = p.front ? this.back : this.front;
    this.back.clear().setDepth(d - 0.5);
    this.front.clear().setDepth(d + 0.6);
    this.far.clear();
    void other;
    // 산소 줄: 붙는 자리에서 위로 살짝 뒤로 휘었다가 늘어지며 위로 (2차 곡선 — 16마디)
    const top = Math.min(topY, p.ay - 4);
    const ex = p.ax + this.lag * 2 + sway * 2;
    const cx = p.ax + this.lag + sway + (facing === "left" ? 10 : facing === "right" ? -10 : 0);
    const cy = p.ay - Math.min(60, (p.ay - top) * 0.35);
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const x = (1 - u) * (1 - u) * p.ax + 2 * (1 - u) * u * cx + u * u * ex;
      const y = (1 - u) * (1 - u) * p.ay + 2 * (1 - u) * u * cy + u * u * top;
      pts.push(new Phaser.Math.Vector2(x, y));
    }
    // 몸에 붙은 끝 몇 마디만 몸 층(앞·뒤), 나머지는 바닥 바로 위 층 (이음새가 안 보이게 한 마디 겹친다)
    const near = pts.slice(0, HOSE_NEAR + 1);
    const rest = pts.slice(HOSE_NEAR);
    for (const [gr, ps] of [[hose, near], [this.far, rest]] as const) {
      gr.lineStyle(3.2 * big, HOSE_EDGE, 0.9).strokePoints(ps, false);
      gr.lineStyle(1.6 * big, HOSE, 1).strokePoints(ps, false);
      gr.lineStyle(0.6 * big, HOSE_HI, 0.9).strokePoints(ps.map((v) => new Phaser.Math.Vector2(v.x - 0.5, v.y)), false);
    }
    // 줄 끝 놋쇠 이음쇠 (헬멧에 붙는 자리)
    hose.fillStyle(0x8a6a2a, 1).fillRect(p.ax - 1.5 * big, p.ay - 1.5 * big, 3 * big, 3 * big);
    hose.fillStyle(0xf0c860, 1).fillRect(p.ax - 1 * big, p.ay - 1.5 * big, 1 * big, 1 * big);
    // 유리 방울 헬멧 (몸 앞 층 — 비치는 유리 + 테 + 반짝임) · 목 금빛 고리
    const g = this.front;
    g.fillStyle(0xbff0ff, 0.12).fillCircle(p.cx, p.cy, p.r);
    g.lineStyle(1, 0xe8fcff, 0.85).strokeCircle(p.cx, p.cy, p.r);
    g.lineStyle(1, 0xffffff, 0.9).beginPath().arc(p.cx, p.cy, p.r - 2, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(245)).strokePath();
    g.fillStyle(0xffffff, 0.9).fillRect(p.cx - p.r * 0.55, p.cy - p.r * 0.5, 1.5, 1.5);
    g.fillStyle(0xc8962a, 1).fillRect(p.cx - p.r * 0.85, p.ringY - 1, p.r * 1.7, 2.5);
    g.fillStyle(0xffe08a, 1).fillRect(p.cx - p.r * 0.85, p.ringY - 1, p.r * 1.7, 1);
    // 앞모습이면 이음쇠는 정수리 뒤 — 몸 앞 층 헬멧 위로 한 번 더 (방울에 가리지 않게)
    if (!p.front && facing === "down") g.fillStyle(0x8a6a2a, 1).fillRect(p.ax - 1.5 * big, p.ay - 1.5 * big, 3 * big, 2 * big);
    return p;
  }

  setVisible(v: boolean): void {
    this.back.setVisible(v);
    this.front.setVisible(v);
    this.far.setVisible(v);
  }

  destroy(): void {
    this.back.destroy();
    this.front.destroy();
    this.far.destroy();
  }
}
