/** 12/01 폰 칩 줄 물때 칩 짧은 글: 「물 빠지는 중 · 갯벌 열림까지 40분」 → 「썰물 40분」 (긴 글은 칩을 누르면 아래 알림 줄에) */
export function tideShort(text: string): string {
  return text
    .replace(/^물 빠지는 중 · 갯벌 열림까지 /, "썰물 ")
    .replace(/^간조 · 갯벌 닫힘까지 /, "간조 ")
    .replace(/^물 들어오는 중$/, "밀물");
}
