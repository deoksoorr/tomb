// 12/10 요트 4시간 자동 귀항 — 화면 쪽 작은 규칙 (순수 함수 · 시험: yachtBack.test). 서버 판정은 실시간 서버 yachts.ts, 시각·문구는 protocol yachtSail.

/**
 * 자동 귀항 뒤 정박한 갑판에서 자동 낚시를 다시 켤 자리: 저절로 귀항(au)이고, 귀항이 시작될 때 요트 낚시 자리(f_y…)에서 자동 낚시를 켜 두었을 때만 그 자리.
 * 손으로 던지던 중이었거나 자동 낚시가 다른 자리였으면 null (다시 켜지 않는다)
 */
export function resumeAfterAutoBack(au: boolean | undefined, fishingSpot: string | null, autoSpot: string | null | undefined): string | null {
  return au && fishingSpot && autoSpot === fishingSpot && fishingSpot.startsWith("f_y") ? fishingSpot : null;
}
