import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import { getForageStore } from "../forage/store";
import { titlePerk } from "../titles";
import { forgetTitles, titleStatus, wornPerk } from "../titlesServer";
import { getAccounts } from ".";
import { kstDay, loadMe } from "./accounts";

// 12/9 능력 칭호 칸 (계정 해시 "ptitle", 비움 = "-") — 보이는 칭호는 착용 해시 "title" 그대로.
// 칸이 없는 옛 계정은 보이는 칭호가 능력도, 처음 읽을 때(loadMe · 칭호 확인) 칸을 채운다.
// 메모리 저장소와 실제 Redis(`npm run test:redis -w web`)가 같은 규칙

const conn = env.redis();

describe(`능력 칭호 칸 (${conn ? "실제 Redis" : "메모리"})`, () => {
  const accounts = getAccounts();
  const make = async () => {
    const id = nanoid();
    await accounts.enter(id, { name: "칭호", color: "#9fc5a8", body: "hood" }, Date.now() - 60_000);
    return id;
  };

  it("칸 없음 → 보이는 칭호가 능력 (raw undefined), 쓰면 따로 · 비움은 null", async () => {
    const now = Date.now();
    const a = await make();
    await accounts.setTitle(a, "t_fish50");
    expect(await accounts.perkTitle(a, now)).toEqual({ id: "t_fish50", raw: undefined });
    expect((await accounts.get(a, kstDay(now), now)).perkTitle).toBeUndefined();
    await accounts.setPerkTitle(a, "t_fish100");
    expect(await accounts.perkTitle(a, now)).toEqual({ id: "t_fish100", raw: "t_fish100" });
    expect((await accounts.get(a, kstDay(now), now)).perkTitle).toBe("t_fish100");
    expect(await accounts.wornTitle(a, now)).toBe("t_fish50");
    await accounts.setPerkTitle(a, null);
    expect(await accounts.perkTitle(a, now)).toEqual({ id: null, raw: null });
    expect((await accounts.get(a, kstDay(now), now)).perkTitle).toBeNull();
  });

  it("loadMe가 옛 계정 칸을 채운다 (보이는 칭호를 능력에도), 능력 기억도 능력 칸", async () => {
    const now = Date.now();
    const a = await make();
    await accounts.setTitle(a, "t_fish50");
    forgetTitles(a);
    const me = await loadMe(accounts, a, now);
    expect(me.perkTitle).toBe("t_fish50");
    expect((await accounts.perkTitle(a, now)).raw).toBe("t_fish50");
    await accounts.setPerkTitle(a, null);
    forgetTitles(a);
    expect(await wornPerk(a, now)).toEqual(titlePerk(null));
    expect((await loadMe(accounts, a, now)).perkTitle).toBeNull();
  });

  it("칭호 확인(titleStatus)도 칸을 채우고 두 칸을 따로 돌려준다", async () => {
    const now = Date.now();
    const a = await make();
    await getForageStore().markDexTitles(a, ["fish:50", "fish:100"], kstDay(now));
    await accounts.setTitle(a, "t_fish100");
    forgetTitles(a);
    expect(await titleStatus(a, now)).toMatchObject({ equipped: "t_fish100", perk: "t_fish100" });
    expect((await accounts.perkTitle(a, now)).raw).toBe("t_fish100");
    await accounts.setTitle(a, "t_fish50");
    forgetTitles(a);
    expect(await titleStatus(a, now)).toMatchObject({ equipped: "t_fish50", perk: "t_fish100" });
    expect(await wornPerk(a, now)).toEqual(titlePerk("t_fish100"));
  });
});
