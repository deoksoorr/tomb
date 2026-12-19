import { describe, expect, it, vi } from "vitest";
import { AVATAR_BODIES, DIR, ITEMS, sanitizeLook, tierPriceOf } from "@tomb/protocol";
import { AV_H, AV_W, avatarArtTop, avatarFrameGrid, handAnchor, lookKey, SPRITE_COSMETICS } from "./avatar";
import { GEAR_HEAD, GEAR_SHEET_IDS } from "./avatarGear";
import { COSMETIC_FX, COSMETIC_FX_IDS, CosmeticFxSim, FX_ART, fxIconGrid, petSinkTarget, type FxCmd, type FxInput } from "./cosmeticFx";
import { hasItemIcon } from "./itemIcons";

// F8 캐릭터 꾸미기 추가분: 시트 그림(6몸 × 앞·옆·뒤)·따로 그리는 연출(CosmeticFxSim)·아이콘·원격 착용(sanitizeLook)

const F8 = ITEMS.filter((i) => i.kind === "cosmetic" && (GEAR_SHEET_IDS.includes(i.id) || i.id in COSMETIC_FX));
const COLOR = "#9fb8d8";

function diff(a: ReturnType<typeof avatarFrameGrid>, b: ReturnType<typeof avatarFrameGrid>): number {
  let n = 0;
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) n++;
  return n;
}

describe("F8 catalog", () => {
  it("adds 30+ cosmetics over every slot, all drawable, priced 60–480 (I0d: ×4)", () => {
    expect(F8.length).toBeGreaterThanOrEqual(30);
    for (const slot of ["head", "neck", "hand", "back", "feet", "aura", "pet"]) expect(F8.some((i) => i.slot === slot), slot).toBe(true);
    for (const it of F8) {
      expect(SPRITE_COSMETICS as readonly string[]).toContain(it.id);
      expect(hasItemIcon(it.id), it.id).toBe(true);
      if (it.slot === "pet") continue; // 펫은 동물원 사육사가 영구로만 판다 (값은 ZOO_PETS, zoo.test.ts)
      if (it.slot === "mate") continue; // 12/5 동료 물고기는 심해 판에서만 나온다 (값 0 — lib/deep/mates)
      if (it.staff || it.champ || it.chair || it.deepRace || it.urgent) continue; // 12/5 심해 레이스 1위(deepRace)도 · 31번 운영자 전용·주간 1위 전용은 값 0 (운영자만 영구로 받는다 / 1위만 빌려 입는다)
      if (it.seasonSet) continue; // 11/19 계절 한정 세트는 코디 기획안 값 사다리(하루권 120~2,600)를 따른다 (seasonSet.test.ts)
      if (it.alley) continue; // 11/22 골목 붕어빵 수레 한정은 수레 값(영구 값 ÷ 4)을 따른다 (lib/bungeo)
      if (it.select) continue; // 11/28 비밀 수레 「밤의 셀렉트숍」 한정은 영구 값 ÷ 4 (selectPrice — selectGear.test.ts)
      if (it.boutique) continue; // 12/12 하이엔드 코디(마리나·트레일 부티크)는 영구 값 ÷ 4 (boutiquePrice — highEndGear·highEndFx.test.ts)
      if (it.stargaze) continue; // 11/20 별자리 잇기 전용 전설 유성우 오라 (팔지 않는다 — 값은 꾸미기 점수용, lib/rpg/meteorDrop)
      // 12/18 잡화점 값 올리기 전 값(tierPrice) 기준
      expect(tierPriceOf(it)).toBeGreaterThanOrEqual(60);
      expect(tierPriceOf(it)).toBeLessThanOrEqual(480);
    }
    // 시트 그림과 따로 그리는 연출은 겹치지 않는다
    for (const id of GEAR_SHEET_IDS) expect(COSMETIC_FX_IDS).not.toContain(id);
  });

  it("remote look validation accepts the new ids (one per slot)", () => {
    expect(sanitizeLook(["hat_crown", "neck_tie", "hand_umbrella", "back_cape", "feet_hearts", "aura_zzz", "pet_cat", "hat_cap"])).toEqual([
      "hat_crown",
      "neck_tie",
      "hand_umbrella",
      "back_cape",
      "feet_hearts",
      "aura_zzz",
      "pet_cat",
    ]);
  });
});

describe("F8 sheet gear fits all 6 bodies", () => {
  it("every sheet item changes the front/side frame of every body (and the texture key)", () => {
    for (const id of GEAR_SHEET_IDS) {
      expect(lookKey([id])).toBe(id);
      for (const b of AVATAR_BODIES)
        for (const view of ["down", "side"] as const) {
          const plain = avatarFrameGrid(b.id, view, 0, COLOR);
          const worn = avatarFrameGrid(b.id, view, 0, COLOR, [id]);
          expect(diff(plain, worn), `${id} ${b.id} ${view}`).toBeGreaterThan(0);
        }
    }
  }, 120_000);

  it("head gear is never clipped at the top of the frame (sitting and standing)", () => {
    for (const id of GEAR_HEAD)
      for (const b of AVATAR_BODIES) {
        // 12/12 레인저 사슴 유령은 맨몸의 뿔 끝 등급 테가 맨 위 줄에 닿는다 (모자를 써도 그보다 높아지지 않으면 된다)
        expect(avatarArtTop(b.id, [id]), `${id} ${b.id}`).toBeLessThanOrEqual(Math.max(AV_H - 2, avatarArtTop(b.id, [])));
        for (const view of ["down", "side", "up"] as const)
          for (const col of [0, 1, 12, 13]) {
            const g = avatarFrameGrid(b.id, view, col, COLOR, [id]);
            const bare = avatarFrameGrid(b.id, view, col, COLOR, []);
            let topRow = 0;
            for (let x = 0; x < AV_W; x++) if (g.filled(x, 0) && g.get(x, 0) !== bare.get(x, 0)) topRow++;
            expect(topRow, `${id} ${b.id} ${view} ${col}`).toBe(0);
          }
      }
    // 12/12 몸 23종 · 맨몸 비교까지 — 전체 시험과 함께 돌면 5초를 넘긴다
  }, 60_000);

  // 11/22 손 꾸미기 뒷모습(몸 뒤 반대편 손에 삐져나온다)은 heldGear.test.ts

  it("back gear shows on the back view", () => {
    for (const id of ["back_backpack", "back_cape"])
      for (const b of AVATAR_BODIES) expect(diff(avatarFrameGrid(b.id, "up", 0, COLOR), avatarFrameGrid(b.id, "up", 0, COLOR, [id])), `${id} ${b.id}`).toBeGreaterThan(4);
  });

  it("hand anchor is beside the body and mirrored for left/back", () => {
    for (const b of AVATAR_BODIES) {
      const down = handAnchor(b.id, "down");
      expect(down.dx).toBeGreaterThan(2);
      expect(handAnchor(b.id, "up").dx).toBe(-down.dx);
      expect(handAnchor(b.id, "left").dx).toBe(-handAnchor(b.id, "right").dx);
      expect(down.up).toBeGreaterThan(3);
    }
  });
});

describe("F8 effects (CosmeticFxSim)", () => {
  const input = (o: Partial<FxInput> = {}): FxInput => ({
    now: 1000,
    dt: 16,
    x: 100,
    y: 200,
    headY: 200,
    dir: DIR.down,
    moving: false,
    hidden: false,
    artTop: 18,
    shoulder: 7,
    hand: { dx: 5.5, up: 6 },
    reduced: false,
    ...o,
  });

  const valid = (c: FxCmd) => {
    const a = FX_ART[c.art];
    expect(c.frame).toBeGreaterThanOrEqual(0);
    expect(c.frame).toBeLessThan(a.frames);
    for (const v of [c.x, c.y, c.alpha, c.sx, c.sy, c.rot, c.depth]) expect(Number.isFinite(v)).toBe(true);
  };

  it("11/16 커진 몸(scale): 날개·우산·풍선은 원래 크기 그림을 발밑 기준으로 키운다, scale 1은 그대로", () => {
    for (const id of ["hand_umbrella", "hand_balloon", "back_wings_angel", "q_back_kite"]) {
      const run = (o: Partial<FxInput>) => {
        const sim = new CosmeticFxSim();
        sim.setLook([id]);
        const out: FxCmd[] = [];
        sim.step(input({ reduced: true, dir: DIR.right, ...o }), out);
        return out;
      };
      const base = run({});
      expect(run({ scale: 1 }), id).toEqual(base);
      // AvatarView는 artTop·shoulder에 이미 배율을 곱해 넘긴다
      const big = run({ scale: 2.5, artTop: 18 * 2.5, shoulder: 7 * 2.5 });
      expect(big.length, id).toBe(base.length);
      expect(big.length, id).toBeGreaterThan(0);
      big.forEach((c, i) => {
        const b = base[i];
        expect(c.art).toBe(b.art);
        expect(c.x, id).toBeCloseTo(100 + (b.x - 100) * 2.5, 6);
        expect(c.y, id).toBeCloseTo(200 + (b.y - 200) * 2.5, 6);
        expect(c.sx, id).toBeCloseTo(b.sx * 2.5, 6);
        expect(c.sy, id).toBeCloseTo(b.sy * 2.5, 6);
      });
    }
  });

  it("every effect item draws something (walking, a few seconds), with valid frames", () => {
    for (const id of COSMETIC_FX_IDS) {
      const sim = new CosmeticFxSim();
      sim.setLook([id]);
      let drawn = 0;
      for (let i = 0; i < 120; i++) {
        const out: FxCmd[] = [];
        sim.step(input({ now: 1000 + i * 33, dt: 33, x: 100 + i, moving: true, dir: DIR.right }), out);
        for (const c of out) valid(c);
        drawn = Math.max(drawn, out.length);
      }
      expect(drawn, id).toBeGreaterThan(0);
    }
  }, 120_000);

  it("art sheets match their frame size", () => {
    for (const [k, a] of Object.entries(FX_ART)) {
      const g = a.build();
      expect([g.w, g.h], k).toEqual([a.w * a.frames, a.h]);
      let n = 0;
      for (let i = 0; i < g.px.length; i++) if (g.px[i] & 255) n++;
      expect(n, k).toBeGreaterThan(0);
    }
  });

  it("footprints stay on the ground where they were left and fade", () => {
    const sim = new CosmeticFxSim();
    sim.setLook(["feet_prints"]);
    const out: FxCmd[] = [];
    for (let i = 0; i < 30; i++) {
      out.length = 0;
      sim.step(input({ now: 1000 + i * 33, x: 100 + i * 2, moving: true, dir: DIR.right }), out);
    }
    expect(out.length).toBeGreaterThan(3);
    expect(out.every((c) => c.layer === "ground")).toBe(true);
    // 멈춰 서도 남아 있다가 몇 초 뒤 사라진다
    out.length = 0;
    sim.step(input({ now: 2100, x: 160 }), out);
    expect(out.length).toBeGreaterThan(0);
    out.length = 0;
    sim.step(input({ now: 9000, x: 160 }), out);
    expect(out).toHaveLength(0);
  });

  it("walking down, trails never cover the body (staff_steps 저승길 발자국 · sparkles · prints)", () => {
    for (const id of ["staff_steps", "feet_sparkle", "feet_stars", "feet_prints", "feet_paws"]) {
      const sim = new CosmeticFxSim();
      sim.setLook([id]);
      let behind = 0;
      for (let i = 0; i < 60; i++) {
        const out: FxCmd[] = [];
        const y = 200 + i * 2;
        sim.step(input({ now: 1000 + i * 33, y, headY: y, moving: true, dir: DIR.down }), out);
        for (const c of out) {
          // 발자국류는 언제나 바닥 층 (몸 밑)
          if (!COSMETIC_FX[id] || !("light" in COSMETIC_FX[id] && COSMETIC_FX[id].light)) expect(c.layer, id).toBe("ground");
          const a = FX_ART[c.art];
          const top = c.y - a.h * c.sy * c.oy;
          const over = Math.abs(c.x - 100) < 7 + (a.w * c.sx) / 2 && top < y - 1 && top + a.h * c.sy > y - 18;
          // 몸과 겹치는 빛 입자는 몸 뒤 (몸 depth보다 아래, 더해 그리기)
          if (over && c.layer !== "ground") {
            expect(c.layer, id).toBe("body");
            expect(c.depth, id).toBeLessThan(y);
            expect(c.add, id).toBe(true);
            behind++;
          }
        }
      }
      if (id === "staff_steps" || id === "feet_sparkle") expect(behind, id).toBeGreaterThan(0);
    }
  });

  it("new footprints land behind the feet (where the avatar came from)", () => {
    const sim = new CosmeticFxSim();
    sim.setLook(["feet_prints"]);
    const out: FxCmd[] = [];
    for (let i = 0; i < 30; i++) {
      out.length = 0;
      sim.step(input({ now: 1000 + i * 33, y: 200 + i * 2, headY: 200 + i * 2, moving: true, dir: DIR.down }), out);
    }
    expect(out.length).toBeGreaterThan(0);
    for (const c of out) expect(c.y).toBeLessThan(200 + 29 * 2 - 1);
  });

  it("pets trail behind and catch up", () => {
    const sim = new CosmeticFxSim();
    sim.setLook(["pet_cat"]);
    const out: FxCmd[] = [];
    sim.step(input(), out);
    const start = out.find((c) => c.art === "petCat")!;
    expect(start.x).toBeLessThan(100);
    let x = 100;
    for (let i = 0; i < 60; i++) {
      out.length = 0;
      x += 2;
      sim.step(input({ now: 1000 + i * 33, dt: 33, x, moving: true, dir: DIR.right }), out);
    }
    const pet = out.find((c) => c.art === "petCat")!;
    expect(pet.x).toBeLessThan(x);
    expect(x - pet.x).toBeLessThan(40);
    expect(pet.flip).toBe(false); // 오른쪽으로 걷는 주인을 본다
  });

  it("pets follow their owner into the water: half sunk while swimming, under the surface while diving; flying pets stay up", () => {
    const step = (sim: CosmeticFxSim, water: FxInput["water"], n = 40) => {
      let out: FxCmd[] = [];
      for (let i = 0; i < n; i++) {
        out = [];
        sim.step(input({ now: 1000 + i * 33, dt: 33, water, hidden: !!water }), out);
      }
      return out;
    };
    const sim = new CosmeticFxSim();
    sim.setLook(["pet_dog"]);
    const dry = step(sim, null).find((c) => c.art === "petDog")!;
    expect(dry.crop ?? 0).toBe(0);
    const swim = step(sim, "swim");
    const dog = swim.find((c) => c.art === "petDog")!;
    expect(dog.crop).toBe(petSinkTarget("swim", 0, FX_ART.petDog.h));
    expect(dog.crop!).toBeLessThan(FX_ART.petDog.h);
    expect(swim.some((c) => c.art === "petRipple")).toBe(true);
    const dive = step(sim, "dive");
    expect(dive.some((c) => c.art === "petDog")).toBe(false); // 수면 아래
    expect(dive.some((c) => c.art === "petBubble")).toBe(true);
    for (const c of dive) valid(c);
    // 물에서 나오면 다시 보인다
    expect(step(sim, null).find((c) => c.art === "petDog")!.crop ?? 0).toBe(0);
    // 나는 펫(새)은 물 위를 그대로 난다
    const bird = new CosmeticFxSim();
    bird.setLook(["pet_bird"]);
    const b = step(bird, "dive").find((c) => c.art === "petBird")!;
    expect(b.crop ?? 0).toBe(0);
  });

  it("umbrella, rain cloud and wings lift the name tag; hidden states hide body effects", () => {
    const sim = new CosmeticFxSim();
    sim.setLook(["hand_umbrella"]);
    expect(sim.labelTop(18, 7)).toBeGreaterThan(18);
    sim.setLook(["aura_raincloud"]);
    expect(sim.labelTop(18, 7)).toBeGreaterThan(18);
    sim.setLook(["back_wings_bat"]);
    expect(sim.labelTop(18, 7)).toBe(16);
    sim.setLook(["pet_dog"]);
    expect(sim.labelTop(18, 7)).toBe(0);
    for (const id of ["hand_umbrella", "aura_snow", "back_wings_butterfly"]) {
      sim.setLook([id]);
      const out: FxCmd[] = [];
      sim.step(input({ hidden: true }), out);
      expect(out, id).toHaveLength(0);
    }
  });

  it("wings follow the avatar's overridden depth (sitting at a piano/bench): over the body from behind, under it otherwise", () => {
    const sim = new CosmeticFxSim();
    sim.setLook(["back_wings_angel"]);
    // 앉으면 몸 depth = 자리 y + 1 인데 그림 y는 3px 들어 올린다 → 날개는 덮어쓴 depth 기준이어야 한다
    const body = 204;
    for (const dir of [DIR.up, DIR.down, DIR.left, DIR.right]) {
      const out: FxCmd[] = [];
      sim.step(input({ y: 200, dir, depth: body }), out);
      const w = out.find((c) => c.art === "wingsAngel")!;
      if (dir === DIR.up) expect(w.depth, "뒷모습이면 몸 위").toBeGreaterThan(body);
      else expect(w.depth, `dir ${dir}이면 몸 뒤`).toBeLessThan(body);
    }
  });

  it("still preview (reduced motion) is deterministic and pre-seeds trails while walking", () => {
    const a = new CosmeticFxSim();
    const b = new CosmeticFxSim();
    for (const s of [a, b]) s.setLook(["feet_leaves"]);
    const oa: FxCmd[] = [];
    const ob: FxCmd[] = [];
    a.step(input({ still: true, moving: true, now: 5 }), oa);
    b.step(input({ still: true, moving: true, now: 99999 }), ob);
    expect(oa.length).toBe(3);
    expect(oa.map((c) => [c.x, c.y])).toEqual(ob.map((c) => [c.x, c.y]));
  });

  it("bag icons for effect items are filled 16×16 grids", () => {
    for (const id of COSMETIC_FX_IDS) {
      if (id === "back_wings") continue; // 11/22 작은 날개는 연출만 이쪽으로 옮겼고 아이콘은 예전 그대로 (itemIcons backWings)
      const g = fxIconGrid(id)!;
      expect(g, id).not.toBeNull();
      // 12/5 동료 물고기(mf_*)는 32칸 (itemIconBase)
      expect([g.w, g.h]).toEqual(id.startsWith("mf_") ? [32, 32] : [16, 16]);
      let n = 0;
      for (let i = 0; i < g.px.length; i++) if (g.px[i] & 255) n++;
      expect(n, id).toBeGreaterThan(12);
    }
  });
});

describe("회장님 독대 1위 보상 연출 (chairFx)", () => {
  // 가장 어려운 보상이라 화려하지만 가볍게: 한 사람에 그림 수 상한 · 화면 밖이면 오라는 안 그린다 · 움직임 줄이기면 더 적고 같은 모습
  const input = (o: Partial<FxInput> = {}): FxInput => ({
    now: 1000,
    dt: 16,
    x: 100,
    y: 200,
    headY: 200,
    dir: DIR.down,
    moving: false,
    hidden: false,
    artTop: 20,
    shoulder: 7,
    hand: { dx: 5.5, up: 6 },
    reduced: false,
    ...o,
  });
  const run = (look: string[], o: Partial<FxInput> = {}, n = 200) => {
    const sim = new CosmeticFxSim();
    sim.setLook(look, "hood");
    let max = 0;
    const all: FxCmd[][] = [];
    for (let i = 0; i < n; i++) {
      const out: FxCmd[] = [];
      sim.step(input({ now: 1000 + i * 41, face: { dx: 0, up: 10, top: 17 }, ...o }), out);
      max = Math.max(max, out.length);
      all.push(out);
    }
    return { max, all };
  };

  it("한 벌을 다 입어도 그림 수가 상한 안이고, 연출 그림은 모두 FX_ART에 있다", () => {
    for (const look of [["chair_crown", "chair_aura_gold"], ["chair_band", "chair_aura_ember"], ["chair_duo_crown", "chair_aura_stamp"]]) {
      const { max, all } = run(look);
      expect(max, look.join()).toBeLessThanOrEqual(40);
      for (const out of all) for (const c of out) expect(FX_ART[c.art], c.art).toBeDefined();
    }
  });

  it("11/24 밤(빛 층 겹그림이 느는 때)에도 한 벌 그림 수가 상한 40 안 — 2관왕은 쿵 순간까지", () => {
    vi.useFakeTimers();
    // 한국 시간 새벽 3시 (밤)
    vi.setSystemTime(new Date(Date.UTC(2026, 10, 20, 18, 0)));
    try {
      for (const look of [["chair_crown", "chair_aura_gold"], ["chair_band", "chair_aura_ember"], ["chair_duo_crown", "chair_aura_stamp"]])
        for (const top of [14, 17, 18, 21]) expect(run(look, { face: { dx: 0, up: 10, top } }, 500).max, `${look.join()} ${top}`).toBeLessThanOrEqual(40);
    } finally {
      vi.useRealTimers();
    }
  });

  it("화면 밖이면 오라는 그리지 않고, 움직임 줄이기면 시각과 무관하게 같은 모습", () => {
    for (const aura of ["chair_aura_gold", "chair_aura_ember", "chair_aura_stamp"]) {
      expect(run([aura], { offscreen: true }, 20).max).toBe(0);
      const a = run([aura], { reduced: true, now: 5 }, 1).all[0];
      const b = run([aura], { reduced: true, now: 77777 }, 1).all[0];
      expect(a.map((c) => [c.art, c.frame, c.x, c.y])).toEqual(b.map((c) => [c.art, c.frame, c.x, c.y]));
      expect(a.length).toBeLessThan(run([aura]).max);
    }
  });
});
