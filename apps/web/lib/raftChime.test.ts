import { describe, expect, it, vi } from "vitest";
import { createRaftChimer } from "./raftChime";

// 11/29 좌대 연장 알림음: 입장권(끝나는 시각)마다 연장 칸이 처음 뜰 때 한 번만

describe("좌대 연장 알림음", () => {
  it("연장 칸이 처음 뜰 때 한 번 · 내려갔다 다시 올라와도(같은 입장권) 또 울리지 않는다", () => {
    const play = vi.fn();
    const chime = createRaftChimer(play);
    const U = 1_800_000_000_000;
    expect(chime(null)).toBe(false); // 창 밖·좌대 밖
    expect(chime(U)).toBe(true); // 창이 열렸다 (또는 창 안에 처음 올라왔다)
    expect(chime(U)).toBe(false); // 매 프레임 그대로
    expect(chime(null)).toBe(false); // 마루에서 내려갔다
    expect(chime(U)).toBe(false); // 다시 올라왔다
    expect(play).toHaveBeenCalledTimes(1);
  });
  it("다른 입장권(끝나는 시각이 다르면)은 다시 한 번", () => {
    const play = vi.fn();
    const chime = createRaftChimer(play);
    chime(1000);
    chime(null);
    chime(2000);
    chime(2000);
    expect(play).toHaveBeenCalledTimes(2);
  });
});
