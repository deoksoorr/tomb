import * as Phaser from "phaser";
import { bridge } from "../bridge";
import { raceBoardArt, STATION_X0 as X0, STATION_Y0 as Y0, stationArt, type StationArt } from "./stationArt";
import { DIVE_BOARD } from "./station";
import type { DeepRaceResponse } from "@/lib/deep/raceRank";

// 12/5 달물결 심해 잠수 정류장 (바닷가 맵 — SeaScene이 만든다). 그림은 stationArt(시안 station2), 자리·충돌은 game/deep/station.
//  - 낮·밤: 등불·잠수 구멍·표지판·전구 빛이 어둠(darkness)에 따라 밝아지고, 밤엔 어둠 구멍(addLights)을 낸다
//  - 크리스마스 맵 컨셉이면 눈·선물 상자·트리·전구 그림 (setConcept)
//  - 행선지 창 [잠수 시작](deep:enter) → 잠수종이 내려와 문이 열린다 (판에서 돌아오면 다시 올라가 닫힌다)

const GLOW = "deep-st-glow";
const tex = (xmas: boolean, k: string) => `deep-st-${xmas ? "x" : "n"}-${k}`;
/** 게시판 글을 띄우는 거리 · 레이스 1위를 다시 읽는 간격 (가까이 갈 때만 — 바닷가 화면에서 요청이 늘지 않게) */
const BOARD_NEAR = 64;
const BOARD_TTL_MS = 60_000;
let boardCache: { at: number; lines: [string, string] } | null = null;
let boardLoading = false;
const fmtN = (n: number) => Math.round(n).toLocaleString("ko-KR");
/** 이번 주 1위 두 명 (GET /api/deep/race — 레이스 창과 같은 응답, 서버 30초 캐시) */
async function loadBoard(): Promise<[string, string]> {
  const r = await fetch("/api/deep/race", { cache: "no-store" });
  if (!r.ok) throw new Error(String(r.status));
  const b = (await r.json()) as DeepRaceResponse;
  const d = b.boards?.dive?.rows?.[0];
  const t = b.boards?.trench?.rows?.[0];
  return [d ? `깊이 1위 ${d.name} · ${fmtN(d.score)}m` : "깊이 1위 · 아직 없어요", t ? `결재권자 1위 ${t.name} · ${fmtN(t.score)}` : "결재권자 1위 · 아직 없어요"];
}

const PARTS = ["floor", "gantry", "sign", "tree", "rack", "lampPosts", "bellClosed", "bellOpen"] as const;

export class DiveStop {
  private xmas: boolean;
  private art: StationArt;
  private readonly imgs: Record<"floor" | "gantry" | "sign" | "tree" | "rack" | "lampPosts", Phaser.GameObjects.Image>;
  private readonly bell: Phaser.GameObjects.Image;
  private readonly chain: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private glows: { img: Phaser.GameObjects.Image; day: number; night: number; kind: "lamp" | "pool" | "bulb" | "sign" | "warn" }[] = [];
  private bulbs: Phaser.GameObjects.Image[] = [];
  private bellDrop = 0;
  private bellTarget = 0;
  private open = false;
  private readonly off: (() => void)[] = [];
  private dark = 0;
  private readonly board: Phaser.GameObjects.Image;
  private readonly boardText: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly deckDepth: number,
    xmas: boolean,
    private readonly reduced: boolean,
  ) {
    this.xmas = xmas;
    this.art = this.bake(xmas);
    const s = scene;
    if (!s.textures.exists(GLOW)) {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 64;
      const x = cv.getContext("2d")!;
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,0.9)");
      gr.addColorStop(0.35, "rgba(255,255,255,0.35)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gr;
      x.fillRect(0, 0, 64, 64);
      s.textures.addCanvas(GLOW, cv);
    }
    const img = (k: string, d: number) => s.add.image(X0, Y0, tex(xmas, k)).setOrigin(0, 0).setDepth(d);
    // 발판은 물 위 데크 층 (부잔교처럼 선착장 판보다 낮게), 나머지는 발 y로 사람과 겹친다
    this.imgs = {
      floor: img("floor", deckDepth - 2),
      gantry: img("gantry", Y0 + 70),
      sign: img("sign", Y0 + 54),
      tree: img("tree", Y0 + 57),
      rack: img("rack", Y0 + 95),
      lampPosts: img("lampPosts", Y0 + 94),
    };
    this.bell = s.add.image(X0 + 72, Y0 + 64, tex(xmas, "bellClosed")).setOrigin(0.5, 1).setDepth(Y0 + 90);
    this.chain = s.add.graphics().setDepth(Y0 + 71);
    this.label = s.add
      .text(X0 + this.art.signC[0], Y0 - 2, "잠수 정류장", { fontFamily: '"Galmuri11", "Galmuri9", monospace', fontSize: "13px", color: "#bfe8ff", stroke: "#14101a", strokeThickness: 3, resolution: 3 })
      .setOrigin(0.5, 1)
      .setDepth(109_500);
    // 12/5 레이스 게시판 (이번 주 1위 두 명 — 가까이 가면 판 위에 글)
    if (!s.textures.exists(tex(xmas, "board"))) s.textures.addCanvas(tex(xmas, "board"), raceBoardArt(xmas));
    this.board = s.add.image(DIVE_BOARD.x, DIVE_BOARD.y, tex(xmas, "board")).setOrigin(0.5, 1).setDepth(DIVE_BOARD.y);
    this.boardText = s.add
      .text(DIVE_BOARD.x - 4, DIVE_BOARD.y - 30, "", { fontFamily: '"Galmuri11", "Galmuri9", monospace', fontSize: "12px", color: "#ffe9a8", stroke: "#14101a", strokeThickness: 3, align: "center", resolution: 3, backgroundColor: "rgba(14,22,40,0.78)", padding: { x: 5, y: 3 } })
      // 짧은 두 줄을 게시판 위 가운데에서 조금 왼쪽으로 (「잠수 정류장」 이름표와 겹치지 않게)
      .setOrigin(0.62, 1)
      .setDepth(109_400)
      .setVisible(false);
    this.makeGlows();
    this.off.push(
      bridge.on("deep:enter", () => this.lower(true)),
      bridge.on("deep:exit", () => this.lower(false)),
    );
  }

  private bake(xmas: boolean): StationArt {
    const a = stationArt(xmas);
    const t = this.scene.textures;
    for (const k of PARTS) if (!t.exists(tex(xmas, k))) t.addCanvas(tex(xmas, k), a[k]);
    return a;
  }

  private makeGlows(): void {
    for (const g of this.glows) g.img.destroy();
    this.glows = [];
    const s = this.scene;
    const A = this.art;
    const G = (x: number, y: number, sc: number, tint: number, day: number, night: number, kind: (typeof this.glows)[number]["kind"]) => {
      const img = s.add.image(x, y, GLOW).setDepth(100_100).setBlendMode(Phaser.BlendModes.ADD).setScale(sc).setTint(tint).setAlpha(day);
      this.glows.push({ img, day, night, kind });
      return img;
    };
    for (const [lx, ly] of A.lamps) {
      G(X0 + lx, Y0 + ly, 0.9, 0xffc878, 0.18, 0.85, "lamp");
      G(X0 + lx, Y0 + ly, 0.22, 0xfff0c8, 0.3, 0.9, "lamp");
    }
    G(X0 + A.pool[0], Y0 + A.pool[1], 0.75, 0x3ab8ff, 0.25, 0.6, "pool");
    G(X0 + A.pool[0], Y0 + A.pool[1], 0.32, 0x9af0ff, 0.25, 0.6, "pool");
    this.bulbs = A.bulbs.map(([bx, by, col]) => G(X0 + bx, Y0 + by, 0.12, col, 0.35, 0.95, "bulb"));
    G(X0 + A.signC[0], Y0 + A.signC[1], 0.45, 0x6ab0ff, 0.12, 0.5, "sign");
    G(X0 + 48, Y0 + 18, 0.18, 0xff4a3a, 0, 0.45, "warn");
    G(X0 + 96, Y0 + 18, 0.18, 0xff4a3a, 0, 0.45, "warn");
  }

  /** 맵 컨셉 (크리스마스면 눈·선물·트리·전구) */
  setConcept(xmas: boolean): void {
    if (xmas === this.xmas) return;
    this.xmas = xmas;
    this.art = this.bake(xmas);
    for (const k of Object.keys(this.imgs) as (keyof typeof this.imgs)[]) this.imgs[k].setTexture(tex(xmas, k));
    this.bell.setTexture(tex(xmas, this.open ? "bellOpen" : "bellClosed"));
    if (!this.scene.textures.exists(tex(xmas, "board"))) this.scene.textures.addCanvas(tex(xmas, "board"), raceBoardArt(xmas));
    this.board.setTexture(tex(xmas, "board"));
    this.makeGlows();
  }

  /** 잠수종 내리기(문 열림)·올리기 */
  private lower(down: boolean): void {
    this.bellTarget = down ? 18 : 0;
    if (!down) this.open = false;
  }

  /** 게시판: 가까이 있을 때만 1위 글 (처음 가까워질 때·1분 지나면 한 번 읽는다) */
  private stepBoard(player: { x: number; y: number } | undefined, labelScale: number): void {
    const near = !!player && Math.hypot(player.x - DIVE_BOARD.x, player.y - DIVE_BOARD.y) < BOARD_NEAR;
    if (!near) {
      this.boardText.setVisible(false);
      return;
    }
    const fresh = boardCache && Date.now() - boardCache.at < BOARD_TTL_MS;
    if (!fresh && !boardLoading) {
      boardLoading = true;
      void loadBoard()
        .then((lines) => (boardCache = { at: Date.now(), lines }))
        .catch(() => (boardCache = { at: Date.now() - BOARD_TTL_MS + 15_000, lines: ["심해 레이스 게시판", "잠시 뒤 다시 와요"] }))
        .finally(() => (boardLoading = false));
    }
    const text = boardCache ? `이번 주 심해 레이스\n${boardCache.lines[0]}\n${boardCache.lines[1]}` : "이번 주 심해 레이스\n불러오는 중…";
    if (this.boardText.text !== text) this.boardText.setText(text);
    this.boardText.setVisible(true).setScale(labelScale);
  }

  update(now: number, dt: number, darkness: number, labelScale: number, player?: { x: number; y: number }): void {
    this.stepBoard(player, labelScale);
    this.dark = darkness;
    const t = now / 1000;
    // 종: 내려오면 문이 열린다
    const k = this.reduced ? 1 : Math.min(1, dt * 3);
    this.bellDrop += (this.bellTarget - this.bellDrop) * k;
    if (Math.abs(this.bellTarget - this.bellDrop) < 0.3) this.bellDrop = this.bellTarget;
    const opened = this.bellTarget > 0 && this.bellDrop >= this.bellTarget - 0.5;
    if (opened !== this.open) {
      this.open = opened;
      this.bell.setTexture(tex(this.xmas, opened ? "bellOpen" : "bellClosed"));
    }
    const bob = this.reduced || this.bellTarget > 0 ? 0 : Math.round(Math.sin(t * 1.3));
    const bottom = Y0 + 64 + this.bellDrop + bob;
    this.bell.setY(Math.round(bottom));
    // 사슬 (도르래 → 종 꼭대기)
    const ch = this.chain.clear();
    const px = X0 + 72;
    const py = Y0 + 29;
    const top = bottom - 34 + 1;
    for (let y = py; y < Math.min(top, Y0 + 78); y++) {
      ch.fillStyle((y - py) % 3 ? 0x8a8a98 : 0x5a5a68, 1);
      ch.fillRect(px + ((y >> 1) % 2) - 1, y, 1, 1);
    }
    // 빛: 낮엔 은은하게, 밤엔 밝게 · 잠수 구멍은 일렁이고 · 전구는 차례로 반짝 · 종이 움직이면 경고등 깜빡
    const pul = 0.5 + 0.5 * Math.sin(t * 3.2);
    const moving = Math.abs(this.bellTarget - this.bellDrop) > 0.5;
    let bi = 0;
    for (const g of this.glows) {
      const base = g.day + (g.night - g.day) * darkness;
      if (g.kind === "pool") g.img.setAlpha(base + pul * 0.15);
      else if (g.kind === "bulb") g.img.setAlpha(base * ((Math.floor(t * 2.5) + bi++) % 3 ? 1 : 0.35));
      else if (g.kind === "warn") g.img.setAlpha(moving ? (Math.floor(t * 4) % 2 ? 0.9 : 0.15) : base);
      else if (g.kind === "lamp" && !this.reduced) g.img.setAlpha(base * (0.92 + 0.08 * Math.sin(t * 7 + g.img.x)));
      else g.img.setAlpha(base);
    }
    this.label.setScale(labelScale);
  }

  /** 밤 어둠 구멍 (GhostShip.addLights와 같은 자리) */
  addLights(lit: { add(x: number, y: number, r: number, a: number): void }): void {
    if (this.dark <= 0.01) return;
    const A = this.art;
    for (const [lx, ly] of A.lamps) lit.add(X0 + lx, Y0 + ly + 6, 34, 0.75);
    lit.add(X0 + A.pool[0], Y0 + A.pool[1], 38, 0.8);
    lit.add(X0 + A.signC[0], Y0 + A.signC[1] + 6, 26, 0.5);
    lit.add(X0 + 72, Y0 + 26, 30, 0.5);
    lit.add(X0 + 40, Y0 + 60, 28, 0.55);
    lit.add(DIVE_BOARD.x, DIVE_BOARD.y - 14, 20, 0.5);
    if (this.open) lit.add(X0 + 72, Y0 + 64 + this.bellDrop - 10, 30, 0.9);
  }

  destroy(): void {
    for (const o of this.off) o();
    for (const i of Object.values(this.imgs)) i.destroy();
    for (const g of this.glows) g.img.destroy();
    this.bell.destroy();
    this.chain.destroy();
    this.label.destroy();
    this.board.destroy();
    this.boardText.destroy();
  }
}
