import type * as Phaser from "phaser";

// 12/13 운영자 「배끼리 박을 때 화면 제일 끝쪽 사각 라인이 다 갑자기 밝아짐」: Phaser 카메라 흔들림(shake)은 카메라 행렬을 통째로 옮겨서
// 화면에 붙은 층(scrollFactor 0 — 밤 어둠·비네트·화면 빛)도 같이 밀린다. 화면 크기에 딱 맞춘 층은 밀린 만큼 반대쪽 가장자리가 비어
// 어둠이 안 덮인 띠가 번쩍 밝아 보였다. 층마다 둘 중 하나로 맞춘다
//  - 월드에 붙어야 하는 층(빛 구멍이 등불 자리와 맞아야 하는 밤 어둠·고른 화면 빛): 흔들리는 동안만 흔들림 폭만큼 더 크게 (shakeSlack)
//  - 화면에 붙어야 하는 층(비네트·화면 테두리 빛·레터박스): 흔들린 만큼 거꾸로 옮겨 제자리에 (shakeOffset)
// 단위는 둘 다 카메라 안 좌표(월드 px — 화면 px = 값 × 줌). Phaser는 흔들림 세기 × 화면 크기 × 줌만큼 옮긴다 (Shake.update · Camera.preRender)

type ShakeFx = Phaser.Cameras.Scene2D.Effects.Shake & { _offsetX?: number; _offsetY?: number };

/** 흔들리는 동안 화면 고정 층이 밀릴 수 있는 가장 큰 폭 (월드 px, 여유 1px 포함). 안 흔들리면 0 */
export function shakeSlack(cam: Phaser.Cameras.Scene2D.Camera): { x: number; y: number } {
  const s = cam.shakeEffect;
  if (!s?.isRunning) return { x: 0, y: 0 };
  return { x: Math.ceil(Math.abs(s.intensity.x) * cam.width * cam.zoom) + 1, y: Math.ceil(Math.abs(s.intensity.y) * cam.height * cam.zoom) + 1 };
}

/** 이번 프레임 흔들림이 화면 고정 층을 민 만큼 (월드 px). 위치에서 빼면 화면에 그대로 붙어 있다 */
export function shakeOffset(cam: Phaser.Cameras.Scene2D.Camera): { x: number; y: number } {
  const s = cam.shakeEffect as ShakeFx | undefined;
  if (!s?.isRunning) return { x: 0, y: 0 };
  return { x: s._offsetX ?? 0, y: s._offsetY ?? 0 };
}
