// 12/5 해변 가운데 「수족관 문어」 자리 (Phaser 없음 — game/sea/seaLayout이 상호작용·충돌로 쓴다). 기획서 「문어 자리는 해변 가운데 (852, 386)」

/** 문어 발 (판매대 그림 아래 가운데) */
export const AQUA_OCTO_SPOT = { x: 852, y: 386 } as const;
/** 막는 상자 (문어 다리 + 어항 받침) */
export const AQUA_OCTO_COLLIDER = { x: AQUA_OCTO_SPOT.x - 18, y: AQUA_OCTO_SPOT.y - 5, w: 38, h: 5 } as const;
