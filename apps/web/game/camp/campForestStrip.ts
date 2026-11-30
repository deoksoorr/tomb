import type * as Phaser from "phaser";
import { CAMP_HEIGHT, CAMP_WIDTH } from "@tomb/protocol";
import { isSnowy, type MapConcept } from "@/lib/mapConcept";
import { CAMP_TEX } from "./campArt";
import { campSkin } from "./CampConceptDecor";

// 11/30 폰 화면: 캠핑장 아래 끝(약초 텃밭·숲 가)이 화면 버튼(조이스틱·점프·상호작용)에 깔리지 않게 카메라를 맵 아래로 더 내린다 (CameraRig.setBottomPad).
// 그만큼 보이는 맵 밖은 빈 검정 대신 숲 띠로 채운다 — 걸어 들어갈 수 없는 그림만 (충돌·좌석 없음). 이미 맵에 쓰인 나무 그림을 다시 쓴다.

/** 폰에서 맵 아래로 더 내려 보는 px (월드) */
export const CAMP_PHONE_BOTTOM_PAD = 120;

/** 11/30 판(겨울·크리스마스)이면 맵 나무와 같은 눈 덮인 그림(campSkin)·눈밭 바닥으로. 판이 바뀌면 setConcept로 다시 세운다 */
export function addCampForestStrip(scene: Phaser.Scene, concept: MapConcept, pad = CAMP_PHONE_BOTTOM_PAD): { setConcept(c: MapConcept): void } {
  const objs: Phaser.GameObjects.GameObject[] = [];
  let cur: MapConcept | null = null;
  const build = (c: MapConcept) => {
    if (c === cur) return;
    cur = c;
    for (const o of objs.splice(0)) o.destroy();
    const y0 = CAMP_HEIGHT - 2;
    const g = scene.add.graphics().setDepth(-99_990);
    g.fillStyle(isSnowy(c) ? 0xdfe7ee : 0x6e6034, 1);
    g.fillRect(-40, y0, CAMP_WIDTH + 80, pad + 60);
    objs.push(g);
    const keys = [CAMP_TEX.spruce(0), CAMP_TEX.spruce(1), CAMP_TEX.pine(0), CAMP_TEX.pine(1), CAMP_TEX.fir(0), CAMP_TEX.fir(1), CAMP_TEX.mapleO(0), CAMP_TEX.yellow(0), CAMP_TEX.maple(0)].filter((k) => scene.textures.exists(k));
    if (!keys.length) return;
    let r = 9_301;
    const rnd = () => (r = (r * 16_807) % 2_147_483_647) / 2_147_483_647;
    for (let y = CAMP_HEIGHT + 14, row = 0; y < CAMP_HEIGHT + pad + 56; y += 15, row++)
      for (let x = -10 + (row % 2) * 12; x < CAMP_WIDTH + 20; x += 20 + Math.floor(rnd() * 8)) {
        // 늘푸른나무를 더 많이 (가을 단풍은 드문드문 — 겨울판은 앙상한 나무)
        const k = keys[rnd() < 0.78 ? Math.floor(rnd() * Math.min(6, keys.length)) : Math.floor(rnd() * keys.length)];
        objs.push(
          scene.add
            .image(Math.round(x + rnd() * 6), Math.round(y + rnd() * 5), campSkin(scene, k, c))
            .setOrigin(0.5, 1)
            .setDepth(y),
        );
      }
  };
  build(concept);
  return { setConcept: build };
}
