import { AVATAR_COLORS } from "@tomb/protocol";
import type { StorySpeaker } from "@/lib/story1";
import type { MapConcept } from "@/lib/mapConcept";
import { npcArt } from "../camp/campArt";
import { pangyo, POSE_NAMES, POSES } from "../chairman/chairmanPixels";
import { avatarFrameGrid } from "../sprites/avatar";

// 12/3 이야기 2·3·4장 대화 창 얼굴 (components/overlay/StoryTalk이 필요할 때만 불러온다 — 장면 없이 픽셀 그림에서 바로 굽는다).
// 맵 주민은 맵 그림과 같은 몸·색·모자 (조개 할매 game/sea/seaLifeData · 장작 아재 game/camp/campLifeData), 언젠가 씨·순이 할머니는 캠핑장 NPC 그림,
// 회장님은 회장님 독대 보스 그림 (chairmanPixels). 얼굴 칸 = 머리 위쪽을 가운데 맞춰 자른 것 (폭 20~26, 높이 0.85배)

const OCHRE = AVATAR_COLORS[3];
/** 마을 관리인 몸색 (game/world/PrologueWorld MANAGER_COLOR — 그 파일은 Phaser를 끌고 와서 숫자로) */
const MANAGER_COLOR = "#86a07a";

function crop(src: HTMLCanvasElement, opt: { w?: number; dy?: number } = {}): string | null {
  const x = src.getContext("2d");
  if (!x) return null;
  const d = x.getImageData(0, 0, src.width, src.height).data;
  let top = -1;
  for (let y = 0; y < src.height && top < 0; y++) for (let i = 0; i < src.width; i++) if (d[(y * src.width + i) * 4 + 3] > 0) { top = y; break; }
  if (top < 0) return null;
  let l = src.width;
  let r = 0;
  for (let y = top; y < Math.min(src.height, top + 16); y++)
    for (let i = 0; i < src.width; i++)
      if (d[(y * src.width + i) * 4 + 3] > 0) {
        l = Math.min(l, i);
        r = Math.max(r, i);
      }
  const fw = opt.w ?? Math.max(20, r - l + 5);
  const fh = Math.round(fw * 0.85);
  const o = document.createElement("canvas");
  o.width = fw;
  o.height = fh;
  const ox = o.getContext("2d");
  if (!ox) return null;
  ox.imageSmoothingEnabled = false;
  ox.drawImage(src, Math.round((fw - (r + l + 1)) / 2), -top + 2 + (opt.dy ?? 0));
  return o.toDataURL();
}

function frame0(c: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  const o = document.createElement("canvas");
  o.width = w;
  o.height = h;
  o.getContext("2d")?.drawImage(c, 0, 0, w, h, 0, 0, w, h);
  return o;
}

const cache = new Map<string, string | null>();

/** 말하는 사람 얼굴 data URL (마을 관리인은 월드가 굽는 것을 먼저 쓰고, 없을 때만 여기 — 같은 몸·색) */
export function storyFaceUrl(who: StorySpeaker, concept: MapConcept = "default"): string | null {
  const key = `${who}|${concept}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  let url: string | null = null;
  try {
    if (who === "clamgran") url = crop(avatarFrameGrid("bun", "down", 0, OCHRE, ["hat_straw"]).toCanvas());
    else if (who === "firewood") url = crop(avatarFrameGrid("hood", "down", 0, OCHRE, ["hat_beanie"]).toCanvas());
    else if (who === "soul") url = crop(avatarFrameGrid("tall", "down", 0, "#9aa6c0", []).toCanvas());
    else if (who === "manager") url = crop(avatarFrameGrid("tall", "down", 0, MANAGER_COLOR, []).toCanvas());
    else if (who === "keeper" || who === "suni") {
      const a = npcArt(who, concept);
      url = crop(frame0(a.grid.toCanvas(), a.frameW ?? a.grid.w, a.frameH ?? a.grid.h), { dy: 0 });
    } else if (who === "chairman") url = crop(pangyo(POSES[POSE_NAMES[0]], 0).g.toCanvas(), { w: 26, dy: 0 });
  } catch {
    url = null;
  }
  cache.set(key, url);
  return url;
}
