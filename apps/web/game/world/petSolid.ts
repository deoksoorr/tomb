import type * as Phaser from "phaser";
import { PET_SOLID_KEY, type PetRect, type PetSolid } from "../sprites/petFollow";

// 12/11 펫 충돌: 장면의 정적 충돌 무리(플레이어가 부딪히는 것)를 펫 길찾기(sprites/petFollow)에 건넨다.
// 물리 세계의 정적 상자 나무(staticTree — 늘 지금 자리)로 둘레만 찾고, 그중 이 장면이 고른 무리의 몸만 쓴다
// (문 앞 감지 상자처럼 플레이어가 부딪히지 않는 정적 몸은 빼려고). 무리 구성은 몸 개수가 바뀌거나 1초마다 다시 센다.

type Groups = readonly (Phaser.Physics.Arcade.StaticGroup | null | undefined)[];
export type PetSolidGroups = { solid: Groups; low: Groups };

/** 나는 펫이 넘어 나는 낮은 물건으로 따로 표시한 몸 (담처럼 solid 무리에 섞인 것) */
const LOW_OBJECTS = new WeakSet<object>();
export function markPetLow(obj: object): void {
  LOW_OBJECTS.add(obj);
}

type TreeBody = { x: number; y: number; width: number; height: number; enable?: boolean };
type Tree = { search(b: { minX: number; minY: number; maxX: number; maxY: number }): TreeBody[] };

class ScenePetSolid implements PetSolid {
  /** 몸 → 낮은 물건인가 */
  private kinds = new Map<object, boolean>();
  private count = -1;
  private at = -Infinity;
  private frameAt = -1;
  private readonly box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private pool: PetRect[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly groups: () => PetSolidGroups,
  ) {}

  query(x: number, y: number, w: number, h: number, out: PetRect[]): void {
    out.length = 0;
    const tree = (this.scene.physics?.world as unknown as { staticTree?: Tree } | undefined)?.staticTree;
    if (!tree) return;
    this.refresh();
    if (!this.kinds.size) return;
    const b = this.box;
    b.minX = x;
    b.minY = y;
    b.maxX = x + w;
    b.maxY = y + h;
    const found = tree.search(b);
    for (const body of found) {
      const low = this.kinds.get(body);
      if (low === undefined || body.enable === false) continue;
      const r = (this.pool[out.length] ??= { x: 0, y: 0, w: 0, h: 0, low: false });
      r.x = body.x;
      r.y = body.y;
      r.w = body.width;
      r.h = body.height;
      r.low = low;
      out.push(r);
    }
  }

  private refresh(): void {
    const now = this.scene.game.loop.time;
    if (now === this.frameAt) return; // 한 프레임에 한 번만 센다 (펫 수만큼 불린다)
    this.frameAt = now;
    const g = this.groups();
    let n = 0;
    for (const grp of g.solid) n += grp?.children ? grp.getLength() : 0;
    for (const grp of g.low) n += grp?.children ? grp.getLength() : 0;
    if (n === this.count && now - this.at < 1000) return;
    this.count = n;
    this.at = now;
    const kinds = new Map<object, boolean>();
    const add = (grps: Groups, low: boolean) => {
      for (const grp of grps) {
        if (!grp?.children) continue;
        for (const o of grp.getChildren()) {
          const body = (o as { body?: object | null }).body;
          if (body) kinds.set(body, low || LOW_OBJECTS.has(o));
        }
      }
    };
    add(g.solid, false);
    add(g.low, true);
    this.kinds = kinds;
  }
}

/**
 * 이 장면의 펫 충돌 상자를 건다 (AvatarView 펫 — 내 펫·남의 펫 모두 CosmeticFxView가 scene.data에서 읽는다).
 * solid = 벽·건물·나무처럼 나는 펫도 막히는 무리, low = 가구·묘비·의자처럼 나는 펫은 넘어 나는 무리
 */
export function installPetSolid(scene: Phaser.Scene, groups: () => PetSolidGroups): void {
  scene.data.set(PET_SOLID_KEY, new ScenePetSolid(scene, groups));
}
