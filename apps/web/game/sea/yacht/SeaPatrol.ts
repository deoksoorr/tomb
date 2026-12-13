import * as Phaser from "phaser";
import {
  PATROL_FLARE_COOL_MS,
  PATROL_FLARE_LIGHT_MS,
  PATROL_FLARE_R,
  PATROL_FLARE_RISE_MS,
  PATROL_FLARE_UP,
  PATROL_JET_COOL_MS,
  PATROL_SPLASH_TEXT,
  PATROL_WET_MS,
  isPatrolBerth,
  type Sid,
} from "@tomb/protocol";
import { reportMove } from "@/lib/moveReport";
import { bridge, type YachtChipState } from "../../bridge";
import { DEPTH } from "../../config";
import { isTouchUi } from "../../input/keyHint";
import type { RealtimeClient } from "../../net/RealtimeClient";
import type { Sfx } from "../../world/Sfx";

// 12/13 운영자 어업지도단속선 (단속정) — 물대포·조명탄 (판정·숫자는 protocol patrol, 서버는 실시간 channel patrolFx).
//  - 선장(운영자)이 키 앞(키를 잡았거나 키 E 자리)에서만: 칩·PC 요트 버튼 줄 [물대포 F]·[조명탄 G] (맵 위 새 요소 없음 — components/yacht/YachtChip·components/sea/yachtDock).
//  - 누르면 내 화면 쿨타임을 먼저 걸고 서버로 (서버가 거절하면 남은 시간으로 맞춘다).
//  - 방송을 받으면 모두의 화면에: 노즐 끝 → 떨어진 곳까지 물줄기 · 물보라, 맞은 사람 머리 위 3초 물방울 + 짧은 「첨벙」(말풍선 없음), 맞은 배는 선체에 물 튐.
//    낚시·이동은 끊지 않는다 (재미 연출만). 조명탄은 하늘로 올라가 터지고 몇 초 둘레를 밝힌다 (밤엔 어둠을 크게 걷는다).

type Avatar = { x: number; y: number; visible?: boolean; away?: boolean };

export type SeaPatrolDeps = {
  scene: Phaser.Scene;
  net: () => RealtimeClient;
  toast: (m: string) => void;
  reduced: boolean;
  sfx: Sfx;
  /** 내가 탄 배 · 내가 선장인지 · 칸 */
  aboard: () => { id: string; own: boolean; b: number } | null;
  /** 지금 칩 항해 상태 (키 잡음·키 앞·단계 — SeaYachtSail chipExtra) */
  sailState: (id: string, b: number) => Pick<YachtChipState, "ph" | "helm" | "nearHelm" | "nav"> | null;
  /** 맞은 사람 (sid → 그 사람 자리 — 나는 me) */
  avatar: (sid: Sid) => Avatar | null;
  mySid: () => Sid | null;
  me: () => Avatar;
  /** 물보라 한 번 (월드) */
  splash: (x: number, y: number) => void;
};

type Jet = { x0: number; y0: number; x1: number; y1: number; t0: number; land: boolean; g: Phaser.GameObjects.Graphics };
type Wet = { sid: Sid; t0: number; next: number; text: Phaser.GameObjects.Text | null };
type Drop = { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; t0: number; life: number };
type Flare = { x: number; y: number; t0: number; trail: Phaser.GameObjects.Graphics; core: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; halo: Phaser.GameObjects.Image; burst: boolean };

const GLOW = "patrol-glow";
const DROP = "patrol-drop";
/** 물줄기: 뻗어 나가는 시간 · 보이는 시간 · 높이 (화면 px — 가운데가 이만큼 솟는다) */
const JET_GROW_MS = 260;
const JET_SHOW_MS = 720;
const JET_ARC = 26;
const FLARE_FADE_MS = 1_400;
const NEAR_PX = 900;

const ease = (k: number) => 1 - (1 - Math.max(0, Math.min(1, k))) ** 2;

export class SeaPatrol {
  private jetAt = 0;
  private flareAt = 0;
  private readonly jets: Jet[] = [];
  private readonly wets = new Map<Sid, Wet>();
  private readonly drops: Drop[] = [];
  private readonly flares: Flare[] = [];
  private readonly offs: (() => void)[] = [];

  constructor(private readonly d: SeaPatrolDeps) {
    this.makeTex();
    this.offs.push(
      bridge.on("yacht:jet", () => this.fire("jet")),
      bridge.on("yacht:flare", () => this.fire("flare")),
      bridge.on("yacht:jetFx", (m) => this.onJet(m)),
      bridge.on("yacht:flareFx", (m) => this.onFlare(m)),
      // 12/13 [초대] (운영자 계정은 친구 기능이 꺼져 있다 → 같은 채널 접속자 목록에서 고른다 — 서버가 같은 채널 접속자인지 다시 본다)
      bridge.on("yacht:pplAsk", () => {
        if (this.captain()) this.d.net().yPpl();
      }),
      bridge.on("yacht:inviteSid", ({ sid, name }) => {
        const a = this.captain();
        if (!a) return;
        this.d.net().yInvP(sid);
        reportMove({ m: "yachtInv", via: "yachtInvite", tgt: `${this.d.net().channel || "?"}채널 마리나 ${a.b}번 칸 → ${name}`.slice(0, 40) });
      }),
      bridge.on("yacht:fxNo", ({ k, left }) => {
        // 서버 쿨타임에 맞춘다 (left 0 = 지금은 못 쓰는 때 — 출항·귀항 연출 중)
        const at = Date.now() + left;
        if (k === "jet") this.jetAt = left ? at : 0;
        else this.flareAt = left ? at : 0;
        if (!left) this.d.toast("출항·귀항 중엔 쓸 수 없어요.");
      }),
    );
  }

  private makeTex(): void {
    const t = this.d.scene.textures;
    if (!t.exists(GLOW)) {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 64;
      const x = cv.getContext("2d")!;
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,0.95)");
      gr.addColorStop(0.3, "rgba(255,255,255,0.4)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gr;
      x.fillRect(0, 0, 64, 64);
      t.addCanvas(GLOW, cv);
    }
    if (!t.exists(DROP)) {
      // 물방울 3×4 (밝은 하늘색 · 흰 빛 · 짙은 테)
      const cv = document.createElement("canvas");
      cv.width = 3;
      cv.height = 4;
      const x = cv.getContext("2d")!;
      const px = (c: string, a: number, b: number) => {
        x.fillStyle = c;
        x.fillRect(a, b, 1, 1);
      };
      px("#9ed8ff", 1, 0);
      px("#6abcf0", 0, 1);
      px("#ffffff", 1, 1);
      px("#6abcf0", 2, 1);
      px("#3a8ad0", 0, 2);
      px("#6abcf0", 1, 2);
      px("#3a8ad0", 2, 2);
      px("#2a6aa8", 1, 3);
      t.addCanvas(DROP, cv);
    }
  }

  /** 어업지도단속선 선장으로 타 있으면 그 배 (운영자 계정만) */
  private captain(): { id: string; own: boolean; b: number } | null {
    const a = this.d.aboard();
    return a?.own && isPatrolBerth(a.b) && bridge.last("me:staff")?.on === true ? a : null;
  }

  /** 지금 쏠 수 있는 자리인지 (운영자 어업지도단속선 선장 · 키 앞 · 정박이거나 운전 중) */
  active(): boolean {
    const a = this.d.aboard();
    if (!a?.own || !isPatrolBerth(a.b) || bridge.last("me:staff")?.on !== true) return false;
    const s = this.d.sailState(a.id, a.b);
    if (!s || !(s.helm || s.nearHelm)) return false;
    return !s.ph || s.ph === "sail" || (s.ph === "return" && s.nav === true);
  }

  /** 칩에 싣는 상태 (선장일 때만 — 쿨타임 끝나는 때) */
  chip(): YachtChipState["patrol"] | undefined {
    const a = this.d.aboard();
    if (!a?.own || !isPatrolBerth(a.b)) return undefined;
    return { on: this.active(), jetAt: this.jetAt, flareAt: this.flareAt };
  }

  /** 버튼·F·G (쿨타임이면 남은 초 안내) */
  fire(k: "jet" | "flare"): boolean {
    if (!this.active()) return false;
    const now = Date.now();
    const at = k === "jet" ? this.jetAt : this.flareAt;
    if (now < at) {
      this.d.toast(`${k === "jet" ? "물대포" : "조명탄"}는 ${Math.ceil((at - now) / 1000)}초 뒤에 다시 쓸 수 있어요.`);
      return true;
    }
    const net = this.d.net();
    if (!net.online) {
      this.d.toast("연결이 돌아오면 다시 해 주세요.");
      return true;
    }
    if (k === "jet") {
      this.jetAt = now + PATROL_JET_COOL_MS;
      net.yJet();
    } else {
      this.flareAt = now + PATROL_FLARE_COOL_MS;
      net.yFlare();
    }
    return true;
  }

  // ── 물대포 ──

  private onJet(m: { x: number; y: number; tx: number; ty: number; hit: Sid[]; boats: [string, number, number][] }): void {
    const s = this.d.scene;
    const me = this.d.me();
    const far = Math.hypot(m.x - me.x, m.y - me.y);
    const g = s.add.graphics().setDepth(Math.min(DEPTH.worldMax, Math.max(m.y, m.ty) + 40));
    this.jets.push({ x0: m.x, y0: m.y, x1: m.tx, y1: m.ty, t0: s.time.now, land: false, g });
    if (far < NEAR_PX) this.d.sfx.splash(Math.max(0.15, 0.55 * (1 - far / NEAR_PX)));
    const now = s.time.now;
    for (const sid of m.hit) {
      const w = this.wets.get(sid);
      if (w) {
        w.t0 = now + JET_GROW_MS;
        continue;
      }
      this.wets.set(sid, { sid, t0: now + JET_GROW_MS, next: now + JET_GROW_MS, text: null });
    }
    // 맞은 배: 선체에 물 튐 (물줄기가 닿을 때)
    for (const [, x, y] of m.boats) s.time.delayedCall(JET_GROW_MS, () => this.d.splash(x, y));
    if (m.hit.includes(this.d.mySid() ?? -1)) s.time.delayedCall(JET_GROW_MS, () => this.d.toast(isTouchUi() ? "물대포에 맞았어요!" : "어업지도단속선 물대포에 맞았어요! (피해는 없어요)"));
  }

  /** 물줄기 한 프레임 (노즐 → 떨어지는 곳, 가운데가 솟는 포물선 · 흰 거품 테 · 끝에 물보라) */
  private drawJet(j: Jet, now: number): boolean {
    const t = now - j.t0;
    if (t > JET_SHOW_MS) {
      j.g.destroy();
      return false;
    }
    const grow = ease(t / JET_GROW_MS);
    const fade = t > JET_SHOW_MS - 220 ? (JET_SHOW_MS - t) / 220 : 1;
    const tail = t > JET_SHOW_MS - 260 ? (t - (JET_SHOW_MS - 260)) / 260 : 0;
    const g = j.g;
    g.clear();
    const at = (k: number) => {
      const x = j.x0 + (j.x1 - j.x0) * k;
      const y = j.y0 + (j.y1 - j.y0) * k - JET_ARC * 4 * k * (1 - k);
      return { x, y };
    };
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = tail + ((grow - tail) * i) / n;
      const b = tail + ((grow - tail) * (i + 1)) / n;
      if (b <= a) continue;
      const p = at(a);
      const q = at(b);
      const w = 1.6 + 1.6 * (i / n);
      g.lineStyle(w + 1.4, 0x2a6aa8, 0.55 * fade);
      g.lineBetween(p.x, p.y, q.x, q.y);
      g.lineStyle(w, 0x9ed8ff, 0.95 * fade);
      g.lineBetween(p.x, p.y, q.x, q.y);
      g.lineStyle(1, 0xffffff, 0.9 * fade);
      g.lineBetween(p.x, p.y - 0.6, q.x, q.y - 0.6);
    }
    // 물줄기 둘레 작은 물방울
    if (!this.d.reduced && grow > 0.15 && t < JET_SHOW_MS - 200 && Math.random() < 0.6) {
      const k = tail + Math.random() * (grow - tail);
      const p = at(k);
      this.drop(p.x + (Math.random() - 0.5) * 4, p.y, (Math.random() - 0.5) * 30, -10 - Math.random() * 25, 420);
    }
    if (!j.land && grow >= 0.999) {
      j.land = true;
      this.d.splash(j.x1, j.y1);
      for (let i = 0; i < (this.d.reduced ? 3 : 8); i++) this.drop(j.x1 + (Math.random() - 0.5) * 8, j.y1 - 2, (Math.random() - 0.5) * 60, -30 - Math.random() * 40, 520);
    }
    return true;
  }

  private drop(x: number, y: number, vx: number, vy: number, life: number, depth?: number): void {
    const s = this.d.scene;
    const img = s.add.image(x, y, DROP).setOrigin(0.5, 0.5).setDepth(depth ?? Math.min(DEPTH.worldMax, y + 60));
    this.drops.push({ img, x, y, vx, vy, t0: s.time.now, life });
  }

  /** 젖은 사람: 3초 머리 위에서 물방울이 떨어지고, 맞은 순간 짧은 「첨벙」 (말풍선 없음 — 위로 떠오르며 흐려진다) */
  private wetStep(w: Wet, now: number): boolean {
    const av = this.d.avatar(w.sid);
    if (now - w.t0 > PATROL_WET_MS || !av || av.away) {
      w.text?.destroy();
      return false;
    }
    if (now < w.t0) return true;
    const s = this.d.scene;
    const k = (now - w.t0) / 800;
    if (!w.text && k < 1) {
      w.text = s.add
        .text(av.x, av.y - 34, PATROL_SPLASH_TEXT, { fontFamily: '"Galmuri11", "Galmuri9", monospace', fontSize: "10px", color: "#bfe8ff", stroke: "#14223a", strokeThickness: 3, resolution: 3 })
        .setOrigin(0.5, 1)
        .setDepth(DEPTH.labels - 2);
      this.d.splash(av.x, av.y - 4);
    }
    if (w.text) {
      if (k >= 1) {
        w.text.destroy();
        w.text = null;
      } else w.text.setPosition(av.x, av.y - 34 - 12 * ease(k)).setAlpha(k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
    }
    if (now >= w.next && av.visible !== false) {
      w.next = now + (this.d.reduced ? 260 : 120);
      const left = 1 - (now - w.t0) / PATROL_WET_MS;
      if (Math.random() < 0.4 + 0.6 * left) this.drop(av.x + (Math.random() - 0.5) * 12, av.y - 20 - Math.random() * 6, (Math.random() - 0.5) * 8, 10 + Math.random() * 20, 380, Math.min(DEPTH.worldMax, av.y + 2));
    }
    return true;
  }

  // ── 조명탄 ──

  private onFlare(m: { x: number; y: number }): void {
    const s = this.d.scene;
    const me = this.d.me();
    const far = Math.hypot(m.x - me.x, m.y - me.y);
    if (far < NEAR_PX * 1.5) this.d.sfx.whistle(Math.max(0.12, 0.45 * (1 - far / (NEAR_PX * 1.5))), PATROL_FLARE_RISE_MS / 1000);
    const trail = s.add.graphics().setDepth(DEPTH.worldMax - 2);
    const core = s.add.image(m.x, m.y, GLOW).setDepth(DEPTH.lights + 5).setBlendMode(Phaser.BlendModes.ADD).setScale(0.18).setTint(0xfff0c0);
    const glow = s.add.image(m.x, m.y, GLOW).setDepth(DEPTH.lights + 4).setBlendMode(Phaser.BlendModes.ADD).setScale(0).setTint(0xffd0a0).setAlpha(0);
    const halo = s.add.image(m.x, m.y, GLOW).setDepth(DEPTH.lights + 3).setBlendMode(Phaser.BlendModes.ADD).setScale(0).setTint(0xffc890).setAlpha(0);
    this.flares.push({ x: m.x, y: m.y, t0: s.time.now, trail, core, glow, halo, burst: false });
  }

  /** 조명탄 위치 (오르는 중 · 터진 뒤엔 천천히 내려온다) */
  private flarePos(f: Flare, t: number): { x: number; y: number } {
    if (t < PATROL_FLARE_RISE_MS) {
      const k = ease(t / PATROL_FLARE_RISE_MS);
      return { x: f.x + Math.sin(k * 3) * 2, y: f.y - PATROL_FLARE_UP * k };
    }
    const u = (t - PATROL_FLARE_RISE_MS) / 1000;
    return { x: f.x + Math.sin(u * 1.3) * 4, y: f.y - PATROL_FLARE_UP + u * 5 };
  }

  /** 지금 밝기 (0~1 — 터진 뒤 PATROL_FLARE_LIGHT_MS 동안, 끝에서 흐려진다) */
  private flareLevel(t: number): number {
    if (t < PATROL_FLARE_RISE_MS) return 0;
    const u = t - PATROL_FLARE_RISE_MS;
    const on = Math.min(1, u / 160);
    const off = u > PATROL_FLARE_LIGHT_MS - FLARE_FADE_MS ? Math.max(0, (PATROL_FLARE_LIGHT_MS - u) / FLARE_FADE_MS) : 1;
    // 타는 불꽃처럼 조금 깜빡
    return on * off * (0.9 + 0.1 * Math.sin(u / 47) * Math.sin(u / 113));
  }

  private flareStep(f: Flare, now: number, dark: number): boolean {
    const t = now - f.t0;
    if (t > PATROL_FLARE_RISE_MS + PATROL_FLARE_LIGHT_MS) {
      f.trail.destroy();
      f.core.destroy();
      f.glow.destroy();
      f.halo.destroy();
      return false;
    }
    const p = this.flarePos(f, t);
    f.trail.clear();
    // 연기 꼬리 (오를 때 — 터진 뒤 천천히 흐려진다)
    const tailA = t < PATROL_FLARE_RISE_MS ? 0.75 : Math.max(0, 0.75 - (t - PATROL_FLARE_RISE_MS) / 1500);
    if (tailA > 0) {
      const top = Math.min(t, PATROL_FLARE_RISE_MS);
      for (let i = 0; i < 18; i++) {
        const a = this.flarePos(f, (top * i) / 18);
        const b = this.flarePos(f, (top * (i + 1)) / 18);
        f.trail.lineStyle(2, 0xfff0d8, tailA * (0.25 + (0.75 * i) / 18));
        f.trail.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
    const lv = this.flareLevel(t);
    if (!f.burst && t >= PATROL_FLARE_RISE_MS) {
      f.burst = true;
      const me = this.d.me();
      const far = Math.hypot(p.x - me.x, p.y - me.y);
      if (far < NEAR_PX * 1.5) this.d.sfx.ppyong(Math.max(0.1, 0.4 * (1 - far / (NEAR_PX * 1.5))));
      for (let i = 0; i < (this.d.reduced ? 8 : 22); i++) {
        const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
        const v = 30 + Math.random() * 40;
        this.drop(p.x, p.y, Math.cos(a) * v, Math.sin(a) * v - 10, 900 + Math.random() * 500, DEPTH.lights + 6);
        const d = this.drops[this.drops.length - 1];
        d.img.setTexture(GLOW).setScale(0.06).setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0b0);
      }
    }
    // 밤엔 크게 · 낮엔 작게 번진다
    const night = Math.min(1, dark * 1.6);
    f.core.setPosition(p.x, p.y).setScale(t < PATROL_FLARE_RISE_MS ? 0.14 : 0.32 + 0.06 * lv).setAlpha(t < PATROL_FLARE_RISE_MS ? 1 : Math.max(0.15, lv));
    f.glow.setPosition(p.x, p.y).setScale((1.2 + 2.2 * night) * lv).setAlpha((0.55 + 0.35 * night) * lv);
    f.halo.setPosition(p.x, p.y + 60).setScale((3 + 6 * night) * lv, (2 + 3.5 * night) * lv).setAlpha(0.12 + 0.18 * night * lv);
    return true;
  }

  /** 밤 어둠을 걷는 정도 (0~1 — 장면 어둠 세기에 곱한다) */
  get lift(): number {
    let k = 0;
    const now = this.d.scene.time.now;
    for (const f of this.flares) k = Math.max(k, this.flareLevel(now - f.t0));
    return k;
  }

  /** 밤 어둠 구멍 (터진 조명탄 둘레 크게) */
  addLights(lit: { add(x: number, y: number, r: number, a: number): void }): void {
    const now = this.d.scene.time.now;
    for (const f of this.flares) {
      const lv = this.flareLevel(now - f.t0);
      if (lv <= 0.01) continue;
      const p = this.flarePos(f, now - f.t0);
      lit.add(p.x, p.y + 90, PATROL_FLARE_R * lv, 0.95 * lv);
      lit.add(p.x, p.y, 110 * lv, lv);
    }
  }

  update(now: number, dark: number): void {
    for (let i = this.jets.length - 1; i >= 0; i--) if (!this.drawJet(this.jets[i], now)) this.jets.splice(i, 1);
    for (const [sid, w] of this.wets) if (!this.wetStep(w, now)) this.wets.delete(sid);
    for (let i = this.flares.length - 1; i >= 0; i--) if (!this.flareStep(this.flares[i], now, dark)) this.flares.splice(i, 1);
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const p = this.drops[i];
      const t = now - p.t0;
      if (t > p.life) {
        p.img.destroy();
        this.drops.splice(i, 1);
        continue;
      }
      const u = t / 1000;
      p.img.setPosition(p.x + p.vx * u, p.y + p.vy * u + 90 * u * u).setAlpha(1 - t / p.life);
    }
  }

  destroy(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
    for (const j of this.jets) j.g.destroy();
    for (const w of this.wets.values()) w.text?.destroy();
    for (const p of this.drops) p.img.destroy();
    for (const f of this.flares) for (const o of [f.trail, f.core, f.glow, f.halo]) o.destroy();
    this.jets.length = 0;
    this.wets.clear();
    this.drops.length = 0;
    this.flares.length = 0;
  }
}
