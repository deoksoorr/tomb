import type * as Phaser from "phaser";
import { DIG_ZONE, DIR, tideLineY, WORK_DX, WORK_FULL_MSG, WORK_TAKEN_MSG, workSpotById, workZoneOfSpot, workZonesOn, type Sid, type WelcomeMsg, type WorkSpot, type WorkZone, type WorkZoneId } from "@tomb/protocol";
import { ambienceAt, parseAmbienceOverride } from "@/lib/ambience";
import { isSnowy, type MapConcept } from "@/lib/mapConcept";
import { bridge } from "../../bridge";
import { DEPTH } from "../../config";
import type { Player } from "../../entities/Player";
import type { RemoteAvatar } from "../../entities/RemoteAvatar";
import type { RealtimeClient } from "../../net/RealtimeClient";
import { addCanvasTexture } from "../../assets/manifest";
import { handAnchor } from "../../sprites/avatarCore";
import { quarryOre, WORK_FH, WORK_FRAME_MS, WORK_FW, WORK_FX, WORK_FY, WORK_HAND_REF, workToolFrame, workZoneArt, type WorkPiece } from "../../sprites/workArt";
import { bulbGlowSheet, lightString, lightStringOrigin, snowCap } from "../../sprites/winterArt";
import { workSnowCap, workWinterGrid, workXmasKey, workXmasStrings } from "../../sprites/workWinter";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../../text/GlyphAtlas";
import { addTwinkle } from "../conceptLights";
import type { Interactable } from "../layout";
import type { Lighting } from "../Lighting";

// 11/30 자동 채집 일터 (바닷가 발굴 현장·채석장, 캠핑장 약초 텃밭 — protocol workZones). 낚시 자리(Foraging)와 같은 흐름:
//  E → 자리에 선다(서버 좌석 SPOT_KINDS.work, 한 자리 한 사람) → UI(WorkPanel)가 자동 채집을 켠다 → 서 있는 동안 도구 동작을 아바타 위에 얹는다.
//  움직이거나(조이스틱·방향키) 창에서 끄면 물러난다 (stand — 서 있기와 같은 상태라 MOVE만으로는 자리가 안 놓인다).
//  가방이 가득 차면 UI가 work:eject → 자리에서 물러나 일터 밖(eject)에 선다.
// 누가 선 자리(내 것·다른 사람)마다 도구 동작을 그리고, 빈자리엔 세워 둔 도구를 보인다. 이름표 아래 「빈자리 n」 (11/30 운영자: 「n/6」 대신 남은 수만, 없으면 「빈자리 없음」).

const NO_SEATS: ReadonlyMap<string, Sid> = new Map();
const TEX = (k: string) => `work-${k}`;
/** 자리에서 이만큼 벗어나면 물러난 것으로 본다 */
const LEAVE_PX = 4;

export type WorkZonesDeps = {
  scene: Phaser.Scene;
  map: "sea" | "camp";
  reduced: boolean;
  colliders: Phaser.Physics.Arcade.StaticGroup;
  player: () => Player;
  net: () => RealtimeClient;
  seats: () => ReadonlyMap<string, Sid>;
  remotes: () => ReadonlyMap<Sid, RemoteAvatar>;
  toast: (message: string) => void;
  /** 글자 지도 (이름표 글자를 미리 넣는다) */
  atlas: GlyphAtlas;
  /** 바닷가: 지금 물 높이 0..1 (발굴 현장 앞 밤 물보라 반짝이 자리) */
  tide?: () => number;
  /** 11/30 맵 컨셉 (겨울·크리스마스판 — 장면이 판을 바꾸면 setConcept) */
  concept: MapConcept;
};

type ZoneView = {
  zone: WorkZone;
  title: Phaser.GameObjects.BitmapText;
  count: Phaser.GameObjects.BitmapText;
  free: Map<number, Phaser.GameObjects.Image>;
  glows: Phaser.GameObjects.Image[];
  lastFree: number;
};

export class WorkZones {
  private readonly zones: ZoneView[] = [];
  private readonly tools = new Map<string, Phaser.GameObjects.Image>();
  private readonly offs: (() => void)[] = [];
  private working: WorkSpot | null = null;
  private serverKnows = false;
  private destroyed = false;
  private labelScale = 1;
  private night = 0;
  private nightAt = 0;
  private readonly override = typeof window === "undefined" ? {} : parseAmbienceOverride(window.location.search);
  /** 11/30 발굴 현장 앞 밤 물보라 반짝이 (작업등 빛에 거품이 반짝 — 물이 현장 가까이 찼을 때만) */
  private readonly spray: Phaser.GameObjects.Image[] = [];
  /** 11/30 판(겨울·크리스마스)마다 그림을 바꿔 끼우는 조각들 · 크리스마스 전구 줄 */
  private readonly placed: { img: Phaser.GameObjects.Image; p: WorkPiece }[] = [];
  private xmasObjs: Phaser.GameObjects.GameObject[] = [];
  private concept: MapConcept = "default";

  constructor(private readonly d: WorkZonesDeps) {
    const s = d.scene;
    d.atlas.ensure(workZonesOn(d.map).map((z) => z.title).join("") + "빈자리 없음0123456789/자동 채집하기다른 빈자리를 써요가 없어요");
    for (const zone of workZonesOn(d.map)) {
      const art = workZoneArt(zone.id);
      const add = (p: WorkPiece): Phaser.GameObjects.Image => {
        const img = s.add
          .image(p.x, p.y, this.pieceTex(p, d.concept))
          .setOrigin(p.ox / p.g.w, p.oy / p.g.h)
          // 바닥 그림: 바닷가는 물·물결(−46600대) 위 — 발굴 현장 가장자리를 만조 물결이 넘지 않고, 채석장 판석 턱은 물 위에. 캠핑장은 잔디(−49992) 위
          .setDepth(p.depth === "ground" ? (d.map === "sea" ? -46_000 : -49_000) : p.depth);
        this.placed.push({ img, p });
        return img;
      };
      for (const p of art.pieces) add(p);
      const free = new Map<number, Phaser.GameObjects.Image>();
      art.free.forEach((p, i) => free.set(zone.spots[i].n, add(p)));
      ensureGlowTexture(s);
      const glows = art.glows.map((g) => s.add.image(g.x, g.y, TEX("glow")).setDepth(DEPTH.lights).setBlendMode(1).setScale(g.s).setAlpha(0).setData("a", g.a));
      const title = s.add.bitmapText(zone.label.x, zone.label.y, FONT_KEY, zone.title, FONT_PX).setOrigin(0.5, 1).setTint(0xfff4d6).setDepth(DEPTH.labels - 1);
      const count = s.add.bitmapText(zone.label.x, zone.label.y + 9, FONT_KEY, "", FONT_PX).setOrigin(0.5, 1).setTint(0xa8f0a0).setDepth(DEPTH.labels - 1);
      this.zones.push({ zone, title, count, free, glows, lastFree: -1 });
      // 막는 상자(울타리·밧줄·벼랑)는 맵 충돌 목록이 같이 만든다 (seaStaticColliders · campStaticColliders — 걷기 격자·설 자리 판정도 같이 본다)
      // 도구 동작 프레임 (채석장은 자리마다 광석 빛깔)
      for (const sp of zone.spots) for (let i = 0; i < 6; i++) this.toolTexture(zone.id, sp.n, i);
    }
    this.concept = d.concept;
    this.buildXmas();
    if (d.map === "sea" && d.tide) {
      ensureSprayTexture(s);
      for (let i = 0; i < 7; i++) this.spray.push(s.add.image(DIG_ZONE.area.x + 10 + i * 31 + (i % 2) * 9, 0, TEX("spray")).setBlendMode(1).setDepth(DEPTH.lights + 1).setAlpha(0));
    }
    this.offs.push(
      bridge.on("work:leave", () => this.live() && this.leave()),
      bridge.on("work:eject", () => this.live() && this.eject()),
    );
  }

  /** 이 장면이 깨어 있는지 */
  private live(): boolean {
    return !this.destroyed && this.d.scene.sys.isActive();
  }

  private toolTexture(zone: WorkZoneId, n: number, i: number): string {
    const snow = isSnowy(this.concept);
    const key = TEX(`tool-${zone}-${zone === "quarry" ? n : 0}-${i}${snow ? "~w" : ""}`);
    if (!this.d.scene.textures.exists(key)) this.d.scene.textures.addCanvas(key, workToolFrame(zone, i, zone === "quarry" ? quarryOre(n) : undefined, snow).toCanvas());
    return key;
  }

  /** 그 판의 조각 그림 (처음 쓸 때 굽는다): 겨울은 바닥 눈(workWinterGrid) + 윗면 눈(winterArt.snowCap — 맵 소품과 같은 눈), 크리스마스는 팻말·등 장식을 더 */
  private pieceTex(p: WorkPiece, c: MapConcept): string {
    const s = this.d.scene;
    const xmas = c === "christmas" && workXmasKey(p.key);
    const key = TEX(isSnowy(c) ? `${p.key}~${xmas ? "x" : "w"}` : p.key);
    if (s.textures.exists(key)) return key;
    if (!isSnowy(c)) {
      s.textures.addCanvas(key, p.g.toCanvas());
      return key;
    }
    let canvas = workWinterGrid(p.key, p.g, xmas).toCanvas();
    const depth = workSnowCap(p.key);
    if (depth > 0) canvas = snowCap(canvas, { depth, maxY: p.g.h - 1, seed: p.key.length });
    s.textures.addCanvas(key, canvas);
    return key;
  }

  /** 판 바꾸기 (관리자가 판을 고르면 장면이 부른다): 조각 그림을 바꿔 끼우고 크리스마스 전구 줄을 다시 세운다 */
  setConcept(c: MapConcept): void {
    if (this.destroyed || c === this.concept) return;
    this.concept = c;
    for (const { img, p } of this.placed) if (img.active) img.setTexture(this.pieceTex(p, c));
    for (const img of this.tools.values()) img.setVisible(false);
    this.buildXmas();
  }

  /** 크리스마스: 작업등 머리 사이 전구 줄 (캠핑장·바닷가와 같은 winterArt.lightString + 반짝이는 빛 겹) */
  private buildXmas(): void {
    for (const o of this.xmasObjs.splice(0)) o.destroy();
    if (this.concept !== "christmas") return;
    const s = this.d.scene;
    for (const z of this.zones)
      workXmasStrings(z.zone.id).forEach(({ a, b, sag }, i) => {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const key = TEX(`xstr-${z.zone.id}-${i}`);
        if (!s.textures.exists(key)) {
          const ls = lightString(dx, dy, sag);
          addCanvasTexture(s, key, { canvas: ls.canvas });
          addCanvasTexture(s, `${key}~glow`, { canvas: bulbGlowSheet(ls.canvas.width, ls.canvas.height, ls.bulbs), frameW: ls.canvas.width, frameH: ls.canvas.height });
        }
        const o = lightStringOrigin(dx, dy);
        const x = a[0] - o.ox;
        const y = a[1] - o.oy;
        // 등 기둥보다 앞(아래 사람보다는 뒤): 줄 아래 끝 깊이
        this.xmasObjs.push(s.add.image(x, y, key).setOrigin(0, 0).setDepth(Math.max(a[1], b[1]) + 24));
        this.xmasObjs.push(addTwinkle(s, `${key}~glow`, x, y, 0, 0, { reduced: this.d.reduced, phase: i % 2, alpha: 0.9 }));
      });
  }

  /** 지금 일터 자리에 서 있는지 (벤치 상태 고르기 등이 본다) */
  get active(): boolean {
    return this.working !== null;
  }

  // ── 상호작용 ──

  /** (x,y)에서 가장 가까운 일터 자리 (반지름 안 · 내가 선 자리는 빼고) */
  nearest(x: number, y: number): Interactable | null {
    let best: Interactable | null = null;
    let bd = Infinity;
    for (const z of this.zones)
      for (const s of z.zone.spots) {
        if (this.working?.id === s.id) continue;
        const d = Math.hypot(s.x - x, s.y - y);
        if (d <= 16 && d < bd) {
          bd = d;
          best = { id: `work:${s.id}`, kind: "forage", forage: `work:${s.id}`, x: s.x, y: s.y, r: 16, ax: s.x, ay: s.y, label: this.labelOf(s) };
        }
      }
    return best;
  }

  private labelOf(s: WorkSpot): string {
    const owner = this.ownerOf(s.id);
    if (owner === null) return "자동 채집하기";
    return this.freeIn(workZoneOfSpot(s.id)!) > 0 ? "다른 빈자리를 써요" : "빈자리가 없어요";
  }

  private ownerOf(id: string): Sid | null {
    const net = this.d.net();
    if (!net.online) return null;
    const o = this.d.seats().get(id);
    return o === undefined || o === net.mySid ? null : o;
  }

  private freeIn(z: WorkZone): number {
    return z.spots.filter((s) => this.ownerOf(s.id) === null && this.working?.id !== s.id).length;
  }

  /** E: 그 자리에 선다 (누가 있으면 안내만) */
  use(o: Interactable): void {
    const id = o.forage?.startsWith("work:") ? o.forage.slice(5) : null;
    const spot = id ? workSpotById(id) : undefined;
    if (!spot || this.working) return;
    const zone = workZoneOfSpot(spot.id)!;
    if (this.ownerOf(spot.id) !== null) {
      this.d.toast(this.freeIn(zone) > 0 ? WORK_TAKEN_MSG : WORK_FULL_MSG);
      return;
    }
    const net = this.d.net();
    const pl = this.d.player();
    const now = this.d.scene.time.now;
    if (pl.sitting) pl.stand(now, null);
    pl.warp(spot.x, spot.y, now, null);
    pl.dir = DIR.right;
    pl.view.apply("idle", DIR.right, now);
    this.working = spot;
    pl.holdPlace = true;
    if (net.online && this.serverKnows) net.sit(spot.id);
    bridge.emit("forage:use", { kind: "work", spot: spot.id });
  }

  /** 물러나기 (UI 끄기·방향키) — 서 있기와 같은 상태라 서버 자리는 stand로 놓는다 */
  leave(): void {
    if (!this.working) return;
    this.drop();
  }

  /** 가방이 가득 찼다: 자리에서 물러나 일터 밖에 선다 */
  eject(): void {
    const spot = this.working;
    const zone = spot ? workZoneOfSpot(spot.id) : undefined;
    this.drop();
    if (!zone) return;
    const pl = this.d.player();
    const now = this.d.scene.time.now;
    pl.warp(zone.eject.x, zone.eject.y, now, null);
    pl.dir = DIR.down;
    pl.view.apply("idle", DIR.down, now);
  }

  private drop(): void {
    if (!this.working) return;
    const net = this.d.net();
    if (net.online && this.d.seats().get(this.working.id) === net.mySid) net.stand();
    this.working = null;
    this.d.player().holdPlace = false;
    bridge.emit("work:left");
  }

  private lost(): void {
    this.d.toast(WORK_TAKEN_MSG);
    this.drop();
  }

  // ── 서버 좌석 ──

  onWelcome(m: WelcomeMsg): void {
    this.serverKnows = m.spots === true;
    const w = this.working;
    if (!w || !this.serverKnows) return;
    const owner = m.seats[w.id];
    if (owner === undefined) this.d.net().sit(w.id);
    else if (owner !== m.sid) this.lost();
  }

  seatChanged(seatId: string, sid: Sid | null): void {
    if (!seatId.startsWith("g_")) return;
    if (sid !== null && this.working?.id === seatId && sid !== this.d.net().mySid) this.lost();
  }

  /** 내 일터 자리 요청이 거절됐으면 true (처리함) */
  seatDenied(seatId: string): boolean {
    if (this.working?.id !== seatId) return false;
    this.lost();
    return true;
  }

  // ── 매 프레임 ──

  update(now: number, view: Phaser.Geom.Rectangle, labelScale: number): void {
    if (this.destroyed) return;
    const net = this.d.net();
    const seats = net.online ? this.d.seats() : NO_SEATS;
    const me = net.online ? net.mySid : null;
    // 내가 자리에서 벗어났다 (조이스틱·순간이동·점프) → 물러난다
    const w = this.working;
    if (w) {
      const pl = this.d.player();
      if (Math.hypot(pl.x - w.x, pl.y - w.y) > LEAVE_PX || pl.sitting || pl.anchored || pl.inWater) this.drop();
    }
    if (labelScale !== this.labelScale) {
      this.labelScale = labelScale;
      for (const z of this.zones) {
        z.title.setScale(labelScale);
        z.count.setScale(labelScale);
      }
    }
    if (now >= this.nightAt) {
      this.nightAt = now + 5_000;
      const p = ambienceAt(Date.now(), this.override).phase;
      this.night = p === "night" ? 1 : p === "dusk" ? 0.6 : 0;
    }
    const used = new Set<string>();
    for (const z of this.zones) {
      const onScreen = view.x < z.zone.area.x + z.zone.area.w + 80 && view.x + view.width > z.zone.area.x - 80 && view.y < z.zone.area.y + z.zone.area.h + 80 && view.y + view.height > z.zone.area.y - 120;
      for (const g of z.glows) g.setAlpha(this.night * (g.getData("a") as number));
      let free = 0;
      for (const s of z.zone.spots) {
        const owner = seats.get(s.id);
        const mine = this.working?.id === s.id;
        const busy = mine || (owner !== undefined && owner !== me);
        if (!busy) free++;
        z.free.get(s.n)?.setVisible(!busy);
        if (!busy || !onScreen) continue;
        const body = mine ? this.d.player().view.bodyId : (this.d.remotes().get(owner!)?.view.bodyId ?? "hood");
        this.drawTool(z.zone.id, s, body, mine ? -1 : owner!, now);
        used.add(s.id);
      }
      if (free !== z.lastFree) {
        z.lastFree = free;
        z.count.setText(free > 0 ? `빈자리 ${free}` : "빈자리 없음").setTint(free > 0 ? 0xa8f0a0 : 0xff9a8a);
      }
    }
    for (const [id, img] of this.tools) if (!used.has(id)) img.setVisible(false);
    this.updateSpray(now);
  }

  /** 발굴 현장 밧줄 앞에서 부서지는 거품 위 반짝이 (밤 · 물이 밧줄 가까이 왔을 때) */
  private updateSpray(now: number): void {
    if (!this.spray.length) return;
    const line = tideLineY(this.d.tide?.() ?? 0);
    const foot = DIG_ZONE.area.y + DIG_ZONE.area.h + 3;
    const near = Math.max(0, 1 - Math.max(0, line - foot) / 36);
    const on = this.night * near;
    this.spray.forEach((img, i) => {
      if (on <= 0.01) return void img.setAlpha(0);
      const t = this.d.reduced ? 0.5 : (Math.sin(now / 260 + i * 1.9) + 1) / 2;
      const y = Math.max(line, foot) + 2 + ((i * 7) % 5);
      img.setY(y).setAlpha(on * (0.25 + 0.75 * t * t)).setScale(0.8 + 0.4 * t);
    });
  }

  /** 그 자리 도구 동작 (아바타 위 — 몸마다 손 자리 차이만큼 옮긴다). 사람마다 박자를 어긋나게 */
  private drawTool(zone: WorkZoneId, s: WorkSpot, body: string, sid: number, now: number): void {
    let img = this.tools.get(s.id);
    if (!img) {
      img = this.d.scene.add.image(0, 0, this.toolTexture(zone, s.n, 0)).setOrigin(WORK_FX / WORK_FW, WORK_FY / WORK_FH);
      this.tools.set(s.id, img);
    }
    const ms = WORK_FRAME_MS[zone];
    const loop = ms.reduce((a, b) => a + b, 0);
    let t = this.d.reduced ? 0 : (now + (sid < 0 ? 0 : sid * 271)) % loop;
    let i = 0;
    while (t >= ms[i]) t -= ms[i++];
    const h = handAnchor(body, "right");
    img
      .setTexture(this.toolTexture(zone, s.n, this.d.reduced ? 3 : i))
      .setPosition(s.x + Math.round(h.dx - WORK_HAND_REF.dx), s.y - Math.round(h.up - WORK_HAND_REF.up))
      .setDepth(s.y + 0.5)
      .setVisible(true);
  }

  /** 밤: 작업등·일터 빛 (어둠 구멍) */
  addLights(lit: Lighting): void {
    for (const z of this.zones) for (const l of workZoneArt(z.zone.id).lights) lit.add(l.x, l.y, l.r, l.a);
  }

  /** 일감 가운데 (찾았다 반짝 자리) */
  static targetOf(s: WorkSpot): { x: number; y: number } {
    const z = workZoneOfSpot(s.id)!;
    return { x: s.x + WORK_DX[z.id], y: s.y - (z.id === "quarry" ? 12 : 4) };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const off of this.offs.splice(0)) off();
    if (this.working) this.d.player().holdPlace = false;
    if (this.working) bridge.emit("work:left");
  }
}

function ensureSprayTexture(s: Phaser.Scene): void {
  if (s.textures.exists(TEX("spray"))) return;
  const c = document.createElement("canvas");
  c.width = c.height = 5;
  const x = c.getContext("2d")!;
  x.fillStyle = "rgba(255,255,255,0.95)";
  x.fillRect(2, 0, 1, 5);
  x.fillRect(0, 2, 5, 1);
  x.fillStyle = "rgba(220,240,255,1)";
  x.fillRect(2, 2, 1, 1);
  s.textures.addCanvas(TEX("spray"), c);
}

function ensureGlowTexture(s: Phaser.Scene): void {
  if (s.textures.exists(TEX("glow"))) return;
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
  g.addColorStop(0, "rgba(255,214,140,0.8)");
  g.addColorStop(0.35, "rgba(255,184,100,0.32)");
  g.addColorStop(1, "rgba(255,160,80,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 48, 48);
  s.textures.addCanvas(TEX("glow"), c);
}
