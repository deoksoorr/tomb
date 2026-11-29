import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CAMP_FISHING_SPOTS, CAMP_POOL_ROCKS, CAMP_POOL_ROCK_TOP, DIR, campFishSpotReach, campPoolD, campPoolRockAt, campWet } from "@tomb/protocol";
import { campStandable } from "./campLayout";
import { FISHROCK, fishRockArt } from "./valleyExtraArt";

/**
 * 11/29 운영자 「폭포 앞 6개 낚시 자리 바위에 올라가는 영역 + 낚시 가능 뜨는 범위가 좀 이상한 듯;; 물가 안에 있어서 더 그런가」:
 * - 걷는 곳이 그림보다 8px 아래 원이라 바위 윗면(의자 쪽)은 헤엄치고, 바위 앞 물 위를 걸었다
 * - 셋(왼쪽 아래·오른쪽 가운데·오른쪽 아래)은 물가와 8~18px 물로 떨어져 헤엄쳐야만 올라갔다
 * - 위 둘은 윗면 뒤쪽이 절벽 막이에 깔렸고, 오른쪽 위는 물가 쪽 돌 막이에 옆길이 막혔다
 * - 「E 낚시하기」는 자리에서 반지름 16 원이라 물가에서도·헤엄치면서도 떴다 (헤엄 중 E는 잠수)
 */
const spotOf = (r: (typeof CAMP_POOL_ROCKS)[number]) => CAMP_FISHING_SPOTS.find((f) => f.id === r.spot)!;
const ok = (x: number, y: number) => campStandable(x, y) && !campWet(x, y);
/** 그림 픽셀 (gx, gy) → 맵 좌표 (CampMap: 받침 (x, y+2)에 아래 가운데, 오른쪽 바위는 뒤집는다) */
const artToWorld = (r: (typeof CAMP_POOL_ROCKS)[number], gx: number, gy: number) => ({
  x: r.side > 0 ? r.x + FISHROCK.w / 2 - gx - 0.5 : r.x - FISHROCK.w / 2 + gx + 0.5,
  y: r.y + 2 - FISHROCK.h + gy + 0.5,
});

describe("11/29 달그늘 소 낚시 바위 여섯 — 올라가는 곳·낚시하기 안내", () => {
  it("자리 id는 옮기기 전 그대로 (서버 좌석·로그)", () => {
    expect(CAMP_POOL_ROCKS.map((r) => r.spot)).toEqual(["f_484_238", "f_478_268", "f_488_298", "f_796_238", "f_802_268", "f_792_298"]);
    for (const r of CAMP_POOL_ROCKS) expect(spotOf(r).water).toBe("pool");
  });

  for (const r of CAMP_POOL_ROCKS) {
    const s = spotOf(r);
    const name = `바위 ${r.spot} (${r.x},${r.y})`;

    it(`${name}: 걷는 곳이 그림의 바위 윗면과 맞는다 — 윗면은 마른 땅, 바위 앞·뒤 물은 물`, () => {
      const T = CAMP_POOL_ROCK_TOP;
      const cx = r.x + r.side * T.dx;
      const cy = r.y + T.dy;
      // 윗면 전부 설 수 있다 (절벽 막이·돌 막이에 깔리지 않는다)
      let top = 0;
      let stand = 0;
      for (let y = Math.floor(cy - T.ry); y <= cy + T.ry; y++)
        for (let x = Math.floor(cx - T.rx); x <= cx + T.rx; x++)
          if (campPoolRockAt(x, y) === r) {
            top++;
            if (ok(x, y)) stand++;
          }
      expect(stand / top, `${stand}/${top}`).toBeGreaterThanOrEqual(0.97);
      // 걷는 곳은 그림 바위 안 (그림 바위 픽셀 밖 물 위를 걷지 않는다)
      const art = fishRockArt(0);
      for (let y = Math.floor(cy - T.ry); y <= cy + T.ry; y++)
        for (let x = Math.floor(cx - T.rx); x <= cx + T.rx; x++) {
          if (campPoolRockAt(x, y) !== r) continue;
          const gx = r.side > 0 ? Math.floor(r.x + FISHROCK.w / 2 - x) : Math.floor(x - (r.x - FISHROCK.w / 2));
          const gy = Math.floor(y - (r.y + 2 - FISHROCK.h));
          expect(art.filled(gx, gy), `걷는 곳 (${x},${y})은 그림 바위 위`).toBe(true);
        }
      // 바위 바로 앞(아래 6px)·물 쪽 옆은 물이다 (전에는 바위 앞 물 위를 걸었다)
      if (campPoolD(r.x, r.y + 6) <= 1) expect(campWet(r.x, r.y + 6), "바위 앞").toBe(true);
      // 물 쪽 옆 (오른쪽 위 바위는 절벽 밑 좁은 물가에 올라앉아 몇 px 더 가야 물)
      expect([3, 6, 9].some((d) => campWet(cx - r.side * (T.rx + d), cy)), "물 쪽 옆").toBe(true);
    });

    it(`${name}: 물가에서 물을 안 지나고 걸어 올라가 자리에 닿는다 (물가 쪽 옆으로)`, () => {
      // 물가 쪽으로 40px 떨어진 땅에서 출발 → 걸어서(마른 곳만) 자리까지 (1px 칸)
      let st: { x: number; y: number } | null = null;
      for (let d = 0; d < 30 && !st; d++) for (const dy of [d, -d]) if (!st && ok(r.x + r.side * 40, r.y - 6 + dy)) st = { x: r.x + r.side * 40, y: r.y - 6 + dy };
      expect(st).not.toBeNull();
      const key = (x: number, y: number) => (y + 100) * 4000 + x;
      const seen = new Set([key(st!.x, st!.y)]);
      const q = [st!];
      let hit = false;
      while (q.length && !hit) {
        const c = q.shift()!;
        if (c.x === s.x && c.y === s.y) hit = true;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const x = c.x + dx;
          const y = c.y + dy;
          if (Math.abs(x - r.x) > 60 || Math.abs(y - r.y) > 60 || seen.has(key(x, y)) || !ok(x, y)) continue;
          seen.add(key(x, y));
          q.push({ x, y });
        }
      }
      expect(hit, "걸어서 자리에 닿는다").toBe(true);
      // 물가 쪽 옆에서 곧장 걸어 들어가도 물을 안 밟는다: 바위 가운데 줄을 따라 물가 쪽 땅 → 자리
      const T = CAMP_POOL_ROCK_TOP;
      const cy = Math.round(r.y + T.dy);
      for (let x = r.x + r.side * 30; x !== s.x; x -= r.side) expect(campWet(x, cy), `(${x},${cy}) 물가 쪽에서 바위로 곧장`).toBe(false);
    });

    it(`${name}: 자리는 바위 위 마른 곳이고 물을 보며, 찌·그림 낚싯대 끝은 물에 떨어진다`, () => {
      expect(campPoolRockAt(s.x, s.y)).toBe(r);
      expect(ok(s.x, s.y)).toBe(true);
      expect(s.facing).toBe(r.side < 0 ? DIR.right : DIR.left);
      const dx = r.side < 0 ? 1 : -1;
      // 꽂아 둔 찌·던진 찌 (campForage CAST · Foraging CAST_DIST 24, 찌는 자리보다 2 위)
      expect(campWet(s.x + dx * 24, s.y - 2), "찌").toBe(true);
      expect(campPoolRockAt(s.x + dx * 24, s.y - 2)).toBeNull();
      // 바위 그림의 낚싯대 끝 빨간 찌 (그림 (32,1)·(33,6)) — 왼쪽 위·오른쪽 위 바위는 절벽 밑 물가라 물가 안쪽만 본다
      for (const [gx, gy] of [
        [32, 1],
        [33, 6],
      ]) {
        const p = artToWorld(r, gx, gy);
        expect(campPoolD(p.x, p.y), `그림 찌 (${p.x},${p.y})`).toBeLessThanOrEqual(r.y < 260 ? 1.12 : 1);
      }
    });

    it(`${name}: 「E 낚시하기」는 그 바위 윗면에 올라섰을 때만 (물가·물속·옆 바위에서는 안 뜬다)`, () => {
      const T = CAMP_POOL_ROCK_TOP;
      const cx = r.x + r.side * T.dx;
      const cy = r.y + T.dy;
      // 자리 둘레 반지름 16(화면 반지름) 안 1px 칸 전부
      let on = 0;
      for (let y = s.y - 16; y <= s.y + 16; y++)
        for (let x = s.x - 16; x <= s.x + 16; x++) {
          if (Math.hypot(x - s.x, y - s.y) > 16) continue;
          const reach = campFishSpotReach(s.id, x, y);
          if (campWet(x, y)) expect(reach, `물속 (${x},${y})`).toBe(false);
          if (campPoolRockAt(x, y) !== r) expect(reach, `바위 밖 (${x},${y})`).toBe(false);
          else {
            expect(reach).toBe(true);
            on++;
          }
        }
      expect(on).toBeGreaterThan(150);
      // 물가 쪽 땅 (바위 끝에서 3px 밖)에서는 안 뜬다
      expect(campFishSpotReach(s.id, cx + r.side * (T.rx + 3), cy)).toBe(false);
      // 다른 낚시 자리(계곡 둑·저수지)는 그대로 반지름만
      expect(campFishSpotReach(CAMP_FISHING_SPOTS.find((f) => f.water === "valley")!.id, 0, 0)).toBe(true);
    });
  }

  it("헤엄치는 동안은 낚시 자리 안내를 띄우지 않는다 (CampScene — E는 잠수)", () => {
    const src = readFileSync(new URL("./CampScene.ts", import.meta.url), "utf8");
    expect(src).toMatch(/!pl\.anchored && !pl\.inWater \? this\.forage\.nearest\(pl\.x, pl\.y\)/);
    const fg = readFileSync(new URL("./campForage.ts", import.meta.url), "utf8");
    expect(fg).toContain("campFishSpotReach(");
  });
});
