import { describe, expect, it } from "vitest";
import { DINGHY_BEACH_PITCH, MARINA_ALL_BERTHS, isDinghyBeachBerth, isDinghyBerth } from "@tomb/protocol";
import { beachTagPos, beachTagRoom, marinaTagText } from "./marinaTag";

// 12/10 마리나 칸 이름표 (운영자 「몇 번 칸 ○○의 ○○○ 이런 식으로 부동산처럼」)
const measure = (s: string) => [...s].length * 12;

describe("마리나 칸 이름표", () => {
  it("빈 칸 「N번 칸 분양 중」 · 배 「N번 칸 · 주인의 배 이름」", () => {
    expect(marinaTagText({ n: 3 }, 999, measure)).toBe("3번 칸 분양 중");
    expect(marinaTagText({ n: 4, owner: "동상이", ship: "달빛호" }, 999, measure)).toBe("4번 칸 · 동상이의 달빛호");
  });

  it("내 배 「(내 요트)」 · 나가 있으면 「(항해 중)」 · 이름이 비면 「요트」", () => {
    expect(marinaTagText({ n: 1, owner: "a", ship: "b", mine: true }, 999, measure)).toBe("1번 칸 · a의 b (내 요트)");
    expect(marinaTagText({ n: 1, owner: "a", ship: "b", away: true }, 999, measure)).toBe("1번 칸 · a의 b (항해 중)");
    expect(marinaTagText({ n: 1, owner: "a", ship: "b", mine: true, away: true }, 999, measure)).toBe("1번 칸 · a의 b (내 요트) (항해 중)");
    expect(marinaTagText({ n: 2, owner: "a", ship: "" }, 999, measure)).toBe("2번 칸 · a의 요트");
  });

  it("칸 폭을 넘으면 배 이름부터 줄이고, 칸 번호·(내 요트)·(항해 중)은 남긴다", () => {
    const long = { n: 12, owner: "눈꽃왕자열두글자닉네임", ship: "열글자배이름입니다", mine: true, away: true };
    // 칸 폭 176px × 줌 1.8~2.3 (화면 px — 이 어림은 빈칸도 한 글자 폭이라 실제보다 넓게 잰다)
    for (const max of [320, 400]) {
      const t = marinaTagText(long, max, measure);
      expect(t.startsWith("12번 칸 · "), t).toBe(true);
      expect(t.endsWith(" (내 요트) (항해 중)"), t).toBe(true);
      expect(t).toContain("…");
    }
  });

  it("12/12 칸 번호는 절대 안 빠진다 (빈 칸은 좁으면 「N번 분양 중」, 아주 좁아도 번호는 남는다)", () => {
    expect(marinaTagText({ n: 5 }, 9 * 12, measure)).toBe("5번 칸 분양 중");
    expect(marinaTagText({ n: 5 }, 9 * 12 - 1, measure)).toBe("5번 분양 중");
    for (const n of [1, 2, 3, 4, 5, 6, 12])
      for (const max of [0, 10, 40, 80, 120, 200, 999]) {
        expect(marinaTagText({ n }, max, measure).startsWith(`${n}번 `)).toBe(true);
        expect(marinaTagText({ n, owner: "눈꽃왕자열두글자닉네임", ship: "열글자배이름입니다", mine: true }, max, measure).startsWith(`${n}번 칸 · `)).toBe(true);
      }
  });

  it("12/12 배 0척일 때도 빈 칸 글씨를 잰다 — 잰 글자만 아틀라스에 올라가 그려진다 (「분양 중」만 보이던 것)", () => {
    const seen = new Set<string>();
    const m = (s: string) => {
      for (const c of s) seen.add(c);
      return measure(s);
    };
    const t = marinaTagText({ n: 3 }, 999, m);
    for (const c of t) expect(seen.has(c), c).toBe(true);
    const seen2 = new Set<string>();
    const t2 = marinaTagText({ n: 4 }, 10, (s) => {
      for (const c of s) seen2.add(c);
      return measure(s);
    });
    for (const c of t2) expect(seen2.has(c), c).toBe(true);
  });

  it("12/17 쪽배 칸도 요트 칸과 같은 규칙 「쪽배 N · 주인의 배 이름 (내 쪽배) (항해 중)」 · 빈 칸 「쪽배 N 분양 중」", () => {
    const dl = { label: "쪽배 5", mineText: "(내 쪽배)" };
    expect(marinaTagText({ n: 15, ...dl }, 999, measure)).toBe("쪽배 5 분양 중");
    expect(marinaTagText({ n: 15, owner: "a", ship: "b", mine: true, away: true, ...dl }, 999, measure)).toBe("쪽배 5 · a의 b (내 쪽배) (항해 중)");
    expect(marinaTagText({ n: 11, owner: "a", ship: "", label: "쪽배 1", mineText: "(내 쪽배)" }, 999, measure)).toBe("쪽배 1 · a의 쪽배");
    const t = marinaTagText({ n: 12, owner: "눈꽃왕자열두글자닉네임", ship: "열글자배이름입니다", mine: true, label: "쪽배 2", mineText: "(내 쪽배)" }, 300, measure);
    expect(measure(t), t).toBeLessThanOrEqual(300);
    expect(t.startsWith("쪽배 2 · ") && t.endsWith(" (내 쪽배)"), t).toBe(true);
  });
});

// 12/17 운영자 신고: 해변 계류장 이름표가 한 줄로 이어져 겹쳤다 → 엇갈린 두 줄 · 마리나 쪽배·요트 칸도 좌표로 확인
describe("칸 이름표 상자끼리 겹치지 않는다", () => {
  type R = { x0: number; x1: number; y0: number; y1: number; n: number };
  const hit = (a: R, b: R) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const noOverlap = (rs: R[]) => {
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) expect(hit(rs[i], rs[j]), `${rs[i].n}·${rs[j].n}`).toBe(false);
  };
  const inkH = 10; // 넉넉히 (월드 px)

  it("해변 계류장 15~18: 최대 폭 이름표도 엇갈려 안 겹치고, 「…」 없이 「쪽배 N 분양 중」이 들어간다", () => {
    const room = beachTagRoom(DINGHY_BEACH_PITCH);
    expect(room).toBeGreaterThan(DINGHY_BEACH_PITCH);
    const beach = MARINA_ALL_BERTHS.filter((b) => isDinghyBeachBerth(b.n));
    expect(beach.length).toBe(4);
    const rs = beach.map((b, i) => {
      const p = beachTagPos(i, (b.box.x0 + b.box.x1) / 2, b.waterY + 3, inkH);
      return { n: b.n, x0: p.x - room / 2, x1: p.x + room / 2, y0: p.y, y1: p.y + inkH };
    });
    noOverlap(rs);
    // 줌 2 (화면 px = 월드 폭 × 2) · 한 글자 12px
    const max = room * 2;
    expect(marinaTagText({ n: 15, label: "쪽배 5" }, max, measure)).toBe("쪽배 5 분양 중");
    const t = marinaTagText({ n: 18, label: "쪽배 8", owner: "들쫑", ship: "고잉 메리호", away: true }, max, measure);
    expect(t.startsWith("쪽배 8 · ")).toBe(true);
    expect(t.endsWith(" (항해 중)")).toBe(true);
  });

  it("마리나 쪽배 11~14(칸 동쪽 물, 폭 170)·요트 칸(칸 폭 안)은 원래 안 겹친다", () => {
    const rs: R[] = [];
    for (const b of MARINA_ALL_BERTHS) {
      if (isDinghyBeachBerth(b.n)) continue;
      if (isDinghyBerth(b.n)) rs.push({ n: b.n, x0: b.box.x1 + 4, x1: b.box.x1 + 4 + 170, y0: b.waterY - 15, y1: b.waterY - 15 + inkH });
      else rs.push({ n: b.n, x0: b.box.x0 + 7, x1: b.box.x1 - 7, y0: b.waterY + 4 - 3, y1: b.waterY + 4 + 4 + inkH });
    }
    noOverlap(rs);
  });
});
