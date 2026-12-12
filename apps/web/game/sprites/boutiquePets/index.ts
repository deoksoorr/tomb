import { mountArtDef } from "../mountArt";
import { Grid } from "../pixel";
import { PET_DIRS, type PetDef } from "./kit";
import { DEFS as SEA_PETS } from "./seaPets";
import { DEFS as CAMP_PETS } from "./campPets";
import { BOUTIQUE_RIDE_IDS, BOUTIQUE_RIDES, type BoutiqueRideId } from "./rides";

// 12/12 부티크 펫·탈것 30종 게임 연결 (protocol boutiquePets — 바닷가 「마리나 부티크」 · 캠핑장 「트레일 부티크」 상인 창 「펫·탈것」).
// 그림은 시안(~/Desktop/목요일작업/펫탈것_1212/스크립트/art) 그대로 — 이 폴더 seaPets·seaRides·seaShellcart·campPets·campRides (도구 kit.ts).
//  펫 = 멍냥 분양소 품종 펫과 같은 14장 시트 (옆 걷기·멈춤·동작 + 앞·뒤 걷기·멈춤 — dirs). 나는 펫(hover > 0)은 petFollow 나는 규칙 그대로
//  탈것 = mountArt 타는 펫과 같은 시트 (MountKind = 아이템 id). 끝에 닿은 칠은 좌우·위 1칸 여백을 두고 테로 닫는다 (artPad — 발밑·가운데 기준이라 자리는 그대로)
// cosmeticFx가 FX_ART · COSMETIC_FX에 섞는다 (selectPets와 같은 방식). 잘림 검사 boutiquePets.test · petEdge.test

export const BOUTIQUE_PET_IDS = ["mp_seal", "mp_octo", "mp_turtle", "mp_hermit", "mp_seahorse", "mp_puffer", "mp_puffin", "mp_clown", "mp_star", "tp_squirrel", "tp_fawn", "tp_boar", "tp_beaver", "tp_frog", "tp_marten", "tp_wildcat", "tp_tit", "tp_mole"] as const;
export type BoutiquePetId = (typeof BOUTIQUE_PET_IDS)[number];

const PETS = Object.fromEntries(
  BOUTIQUE_PET_IDS.map((id) => {
    const d = [...SEA_PETS, ...CAMP_PETS].find((p) => p.id === id);
    if (!d) throw new Error(`부티크 펫 그림 없음: ${id}`);
    return [id, d];
  }),
) as Readonly<Record<BoutiquePetId, PetDef>>;

type ArtDef = { w: number; h: number; frames: number; build: () => Grid };
type BoutiqueArtId = BoutiquePetId | BoutiqueRideId;

/** 그림 (FX_ART 키 = 아이템 id) */
export const BOUTIQUE_PET_ART = {
  ...(Object.fromEntries(BOUTIQUE_PET_IDS.map((id) => [id, { w: PETS[id].w, h: PETS[id].h, frames: PETS[id].frames, build: PETS[id].build }])) as Record<BoutiquePetId, ArtDef>),
  ...(Object.fromEntries(BOUTIQUE_RIDE_IDS.map((id) => [id, mountArtDef(id, { x: 1, top: 1 })])) as Record<BoutiqueRideId, ArtDef & { pad: { x: number; top: number } }>),
} satisfies Record<BoutiqueArtId, ArtDef>;

type Pose = { idle: readonly number[]; act: readonly number[]; actMs: number; every: number; lift?: readonly number[] };
type Spec = { kind: "pet"; art: BoutiqueArtId; hover: number; fps: number; idleFps: number; far: number; pose: Pose; dirs?: typeof PET_DIRS; mount?: BoutiqueRideId };

/** 아이템 → 연출 (cosmeticFx COSMETIC_FX에 섞인다). 걸음 빠르기·거리·멈춤 동작은 시안 값 그대로 */
export const BOUTIQUE_PET_FX: Readonly<Record<BoutiqueArtId, Spec>> = {
  ...(Object.fromEntries(
    BOUTIQUE_PET_IDS.map((id) => {
      const d = PETS[id];
      return [id, { kind: "pet", art: id, hover: d.hover, fps: d.fps, idleFps: d.idleFps, far: d.far, pose: d.pose, dirs: PET_DIRS } satisfies Spec];
    }),
  ) as Record<BoutiquePetId, Spec>),
  ...(Object.fromEntries(
    BOUTIQUE_RIDE_IDS.map((id) => {
      const d = BOUTIQUE_RIDES[id];
      return [id, { kind: "pet", art: id, hover: 0, fps: d.fps, idleFps: d.idleFps, far: d.far, pose: d.pose, mount: id } satisfies Spec];
    }),
  ) as Record<BoutiqueRideId, Spec>),
};

export const isBoutiquePetArt = (id: string): id is BoutiqueArtId => Object.prototype.hasOwnProperty.call(BOUTIQUE_PET_FX, id);

/** 프레임 f의 칠한 칸 상자 (없으면 null) */
function bbox(src: Grid, W: number, H: number, f: number): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (src.px[y * src.w + f * W + x] & 255) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

/**
 * 데리고 다니는 펫 아이콘 16×16: 옆 멈춤(2)이 칸에 그대로 들어가면 그것, 아니면 앞 멈춤(8), 둘 다 크면 옆 멈춤을 줄여 담는다.
 * 타는 펫은 null (cosmeticFx가 다른 타는 펫처럼 옆모습을 줄여 담는다)
 */
export function boutiquePetIconGrid(id: string): Grid | null {
  if (!(BOUTIQUE_PET_IDS as readonly string[]).includes(id)) return null;
  const d = PETS[id as BoutiquePetId];
  const src = d.build();
  const g = new Grid(16, 16);
  const boxes = [2, 8].map((f) => [f, bbox(src, d.w, d.h, f)] as const);
  const fit = boxes.find(([, b]) => b && b.x1 - b.x0 + 1 <= 16 && b.y1 - b.y0 + 1 <= 16);
  const [f, b] = fit ?? boxes[0];
  if (!b) return g;
  const bw = b.x1 - b.x0 + 1;
  const bh = b.y1 - b.y0 + 1;
  const k = Math.max(1, bw / 16, bh / 16);
  const ow = Math.round(bw / k);
  const oh = Math.round(bh / k);
  const ox = Math.floor((16 - ow) / 2);
  const oy = 16 - oh;
  for (let y = 0; y < oh; y++)
    for (let x = 0; x < ow; x++) {
      const sx = b.x0 + Math.min(bw - 1, Math.floor((x + 0.5) * k));
      const sy = b.y0 + Math.min(bh - 1, Math.floor((y + 0.5) * k));
      const v = src.px[sy * src.w + f * d.w + sx];
      if (v & 255) g.px[(oy + y) * 16 + ox + x] = v;
    }
  return g;
}
