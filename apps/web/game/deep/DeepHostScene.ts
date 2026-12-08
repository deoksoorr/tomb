import * as Phaser from "phaser";
import { errorMessage } from "@/lib/api";
import { rpgApi } from "@/lib/rpg/client";
import { DEEP_ZONES, SHIP_FLOOD_SEC, type DeepZoneId, type ShipResult } from "@/lib/deep/rules";
import type { RpgPlay } from "@/lib/rpg/types";
import { bridge } from "../bridge";
import type { GameContext } from "../scenes/context";
import type { AmbientLoop } from "../world/ambientLoop";
import { deepApi } from "./api";
import { armLeave, disarmLeave, runSnap } from "../runLeave";
import { deepAmbient, playDeep } from "./deepAudio";
import { floodMix } from "./deepSound";
import { mountDeepOverlay } from "./mountOverlay";
import { diveResultOf, startDiveAudio } from "./dive/diveHost";
import { prepIntro, waitIntro } from "./intro/sync";
import type { TrenchFinishResponse } from "@/lib/deep/trench";

// 12/5 달물결 심해 진입·결과를 맡는 보이지 않는 씬 (게임이 뜰 때부터 켜져 있다 — 회장님 독대 ChairmanHostScene과 같은 방식).
//  deep:enter {zone} (행선지 창 [잠수 시작]) → 판 시작(서버 티켓) → 잠수종 타고 내려가기(2초 — 어두워지며 깊이 숫자) → rpg:play(play.deep) → HuntScene이 유람선 판
//  판 끝(다 깸·쓰러짐·시간 끝·그만두기) → 서버에 판 끝 → deep:result (오버레이 결과 창)
//  deep:retry → 한 판 더 · deep:exit → 바닷가로 (판에 들어간 정류장 자리 그대로)
// 오버레이(층·물·할 일 판 + 사냥 HUD + 결과 창)는 여기서 document.body에 직접 띄운다. 환경음(배 삐걱·차오르는 물)도 여기서.

/** 12/6 입장 연출은 행선지마다 다른 3~4초 장면 (game/deep/intro — 소리도 연출이 튼다). 끝나거나 건너뛸 때까지 기다리고, 오버레이가 안 뜨면 이 시간 뒤엔 넘어간다 */
const INTRO_MAX_MS = 6500;
/** 12/6 입장 연출 아래 줄 (쉬운 말 한 줄 — 판 수 제한이 없어져 옛 「보상 판을 다 써서…」 줄은 뺐다) */
const DEEP_INTRO_SUB: Record<DeepZoneId, string> = {
  ship: "15분 안에 3층을 다 깨요",
  maze: "15분 안에 거점 3곳을 지켜요",
  dive: "산소가 다 떨어질 때까지 내려가요",
  boss: "혼자 5분 동안 주간 보스와 싸워요",
};

export class DeepHostScene extends Phaser.Scene {
  private busy = false;
  private inRun = false;
  private last: DeepZoneId | null = null;
  private cur: { ticket: string } | null = null;
  private unmount: (() => void) | null = null;
  private loops: { ship: AmbientLoop; flood: AmbientLoop } | null = null;

  constructor() {
    super({ key: "deep-host", active: true });
  }

  create(): void {
    const offs = [
      bridge.on("deep:enter", (p) => void this.enter(p.zone)),
      bridge.on("deep:retry", () => this.retry()),
      bridge.on("deep:exit", () => this.exit()),
      bridge.on("deep:hud", (h) => {
        if (!this.loops) return;
        // 물이 찰수록 차오르는 물소리가 커진다 (2분에 가득 — SHIP_FLOOD_SEC)
        this.loops.ship.set(0.85);
        this.loops.flood.set(floodMix(h.water * SHIP_FLOOD_SEC, SHIP_FLOOD_SEC).gain * (h.water > 0.001 ? 1 : 0));
      }),
      // 12/5 해구의 결재권자: 야근 모드 20초 동안 시계 똑딱 루프를 겹친다
      bridge.on("trench:hud", (h) => this.trenchLoops?.ot.set(h.overtimeMs > 0 ? 0.8 : 0)),
      bridge.on("rpg:ended", () => {
        if (!this.inRun) return;
        this.inRun = false;
        // 결과 없이 판이 닫혔으면(다른 길로 닫힘) 심해 화면도 닫는다
        if (this.cur) this.exit();
      }),
    ];
    const ctx = this.registry.get("ctx") as GameContext | undefined;
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      for (const o of offs) o();
      this.stopLoops();
      this.unmount?.();
      this.unmount = null;
    };
    ctx?.disposers.push(cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
    // 개발 서버에서만: 주소 ?deep=ship 이면 바로 들어간다 (화면 확인용)
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
      (window as unknown as { __deep?: (z?: DeepZoneId) => void }).__deep = (z = "ship") => bridge.emit("deep:enter", { zone: z });
      // 12/5 ?deep=coral (산호 미로 = maze)도 받는다
      // 12/5 ?deep=trench (해구의 결재권자 = boss)도 받는다
      const q = /[?&]deep=(ship|maze|coral|trench|boss|dive)\b/.exec(location.search);
      if (q) this.time.delayedCall(1500, () => bridge.emit("deep:enter", { zone: (q[1] === "coral" ? "maze" : q[1] === "trench" ? "boss" : q[1]) as DeepZoneId }));
    }
  }

  private async enter(zone: DeepZoneId): Promise<void> {
    if (this.busy || this.inRun) return;
    this.busy = true;
    this.last = zone;
    prepIntro(zone);
    this.unmount ??= mountDeepOverlay(zone);
    bridge.emit("deep:ui", { kind: "status", state: "starting" });
    try {
      const [view, res] = await Promise.all([rpgApi.view(), deepApi.start(zone)]);
      const ctx = this.registry.get("ctx") as GameContext | undefined;
      const c = view.character;
      this.cur = { ticket: res.ticket };
      const z = DEEP_ZONES[zone];
      // 12/6 입장 연출 (행선지마다 다른 장면 — 판 시작 응답을 기다리는 동안 오버레이가 미리 굽는다)
      bridge.emit("deep:ui", { kind: "intro", title: z.name, sub: DEEP_INTRO_SUB[zone] });
      bridge.emit("deep:ui", { kind: "status", state: "descending" });
      await waitIntro(INTRO_MAX_MS);
      const ticket = res.ticket;
      const play: RpgPlay = {
        game: "hunt",
        difficulty: "hell",
        seed: res.seed,
        timeLimitSec: res.timeLimitSec,
        level: c.level,
        derived: view.derived,
        skills: c.skills,
        ...(c.tSkills && Object.keys(c.tSkills).length ? { tSkills: c.tSkills } : {}),
        hotbar: c.hotbar,
        ...(c.hotAuto ? { hotAuto: c.hotAuto } : {}),
        potions: c.potions,
        equip: c.equip,
        ...(c.dp?.eg ? { eg: c.dp.eg } : {}),
        ...(c.dp?.gd ? { gd: c.dp.gd } : {}),
        ...(c.sgEgg ? { sgEgg: c.sgEgg } : {}),
        ...(res.food ? { food: res.food } : {}),
        // 12/8 소각 칭호 「공격력 +%」 (판 시작 응답 그대로 — HuntScene이 lib/rpg/foodRun withFood로 공격력에 얹는다)
        ...(res.titleAtk ? { titleAtk: res.titleAtk } : {}),
        noDrops: true,
        deep: {
          zone: zone === "maze" || zone === "boss" || zone === "dive" ? zone : "ship",
          // 12/5 해구의 결재권자: 보스 체력 · 판 안 주간 순위 칸 (lib/deep/trench)
          ...(res.trench ? { trench: res.trench } : {}),
          dm: res.dm,
          // 12/6 몬스터 세기 배율 (서버가 티켓에 실은 값 — lib/deep/power)
          mm: res.mm ?? 1,
          acct: ctx?.opts.name ?? "me",
          ended: (r, end) => void this.finishRun(ticket, zone, r, end),
        },
      };
      this.inRun = true;
      // 12/7 판 도중 창이 닫히면(새로고침·뒤로 가기·다른 사이트) 지금까지 상태로 「그만둔 판」을 보낸다 (game/runLeave — 판 안 [그만두기]와 같은 결과:
      // 잠수 = 구조선 · 유람선·산호 = 깬 층·지킨 거점까지 · 결재권자 = 그때까지 넣은 피해)
      armLeave(() => {
        const sn = runSnap();
        return sn?.kind === "deep" && this.cur?.ticket === ticket ? { path: "/api/deep/finish", body: { ticket, result: sn.result } } : null;
      });
      if (zone === "maze") this.startCoralLoop();
      else if (zone === "boss") this.startTrenchLoop();
      // 12/5 심해 잠수: 깊이 구간 5개마다 다른 환경음 (game/deep/dive/diveHost)
      else if (zone === "dive") this.diveAudio ??= startDiveAudio();
      else this.startLoops();
      bridge.emit("deep:ui", { kind: "status", state: "fight" });
      bridge.emit("rpg:play", play);
    } catch (e) {
      bridge.emit("deep:ui", { kind: "status", state: "error", message: errorMessage(e) });
    } finally {
      this.busy = false;
    }
  }

  private async finishRun(ticket: string, zone: DeepZoneId, r: ShipResult, end: "clear" | "died" | "time" | "quit"): Promise<void> {
    this.cur = null;
    disarmLeave();
    if (end !== "clear" && zone !== "boss" && zone !== "dive") playDeep(zone === "maze" ? "coral:fail" : "ship:fail");
    bridge.emit("deep:ui", { kind: "status", state: "sending" });
    const kills = Object.values(r.kills).reduce<number>((a, n) => a + (n ?? 0), 0);
    try {
      const res = await deepApi.finish(ticket, r);
      bridge.emit("deep:result", { zone, end, floors: r.floors, durationMs: r.durationMs, kills, killsBy: { ...r.kills }, reward: res.reward, pearls: res.pearls, ...("trench" in res ? { trench: (res as TrenchFinishResponse).trench } : {}), ...(zone === "dive" ? { dive: diveResultOf(r, res) } : {}) });
    } catch (e) {
      bridge.emit("deep:result", { zone, end, floors: r.floors, durationMs: r.durationMs, kills, killsBy: { ...r.kills }, reward: null, pearls: null, error: errorMessage(e), ...(zone === "dive" ? { dive: diveResultOf(r, null) } : {}) });
    }
  }

  private startLoops(): void {
    if (this.loops) return;
    this.loops = { ship: deepAmbient("ship", 0.9), flood: deepAmbient("shipFlood", 0.7) };
    this.loops.ship.set(0.85);
  }
  /** 12/5 해구의 결재권자 환경음 (해구 저음 · 형광등 지직) + 야근 모드 20초 동안 겹치는 시계 똑딱 */
  private trenchLoops: { base: AmbientLoop; ot: AmbientLoop } | null = null;
  private startTrenchLoop(): void {
    this.trenchLoops ??= { base: deepAmbient("trench", 0.9), ot: deepAmbient("trenchOt", 0.8) };
    this.trenchLoops.base.set(0.85);
    this.trenchLoops.ot.set(0);
  }
  /** 12/5 산호 미로 환경음 (오가는 물살 · 딱총새우 타닥 · 산호 딸랑) */
  private coralLoop: AmbientLoop | null = null;
  private startCoralLoop(): void {
    this.coralLoop ??= deepAmbient("coral", 0.9);
    this.coralLoop.set(0.85);
  }
  /** 12/5 심해 잠수 환경음 끄기 */
  private diveAudio: (() => void) | null = null;
  private stopLoops(): void {
    this.diveAudio?.();
    this.diveAudio = null;
    this.trenchLoops?.base.destroy();
    this.trenchLoops?.ot.destroy();
    this.trenchLoops = null;
    this.coralLoop?.destroy();
    this.coralLoop = null;
    this.loops?.ship.destroy();
    this.loops?.flood.destroy();
    this.loops = null;
  }

  /** 지금 판(결과만 남은) 닫기 → 바닷가가 다시 보인다 */
  private closeRun(): void {
    if (this.inRun) bridge.emit("rpg:quit");
    this.inRun = false;
  }

  private retry(): void {
    const z = this.last;
    if (!z) return;
    this.closeRun();
    this.stopLoops();
    void this.enter(z);
  }

  private exit(): void {
    const wasRun = this.inRun || !!this.cur;
    if (this.cur) disarmLeave();
    this.cur = null;
    this.closeRun();
    this.stopLoops();
    if (wasRun) playDeep(this.last === "maze" ? "coral:exit" : this.last === "boss" ? "trench:exit" : "ship:exit");
    this.unmount?.();
    this.unmount = null;
  }
}
