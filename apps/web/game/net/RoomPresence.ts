import type * as Phaser from "phaser";
import { cookFxOfBuffs } from "../entities/CookFxView";
import { DIR, isAvatarBody, isEmoId, maskChat, normalizeChat, sanitizeDye, STATE, type ActKind, type DirId, type HuntAct, type PeerInfo, type Sid, type StateId } from "@tomb/protocol";
import { avatarColorSpec } from "../sprites/avatar";
import { nameStyleIds } from "@/lib/nameStyle";
import { bridge } from "../bridge";
import type { AvatarView } from "../entities/AvatarView";
import { RemoteAvatar } from "../entities/RemoteAvatar";
import { phraseOf } from "../entities/SpeechBubble";
import type { GlyphAtlas } from "../text/GlyphAtlas";
import { EMO_COOLDOWN_MS, EMO_SHOW_MS, emoIcon } from "../logic/emoBoard";
import { LabelLayout } from "../world/LabelLayout";
import { MeScreen } from "../world/MeScreen";
import { RoomClient, type RoomClientOptions, type RoomStatus } from "./RoomClient";
import type { NetPose } from "./sendThrottle";
import { huntPeerLook, villageLook } from "../sprites/setGearWear";

// 방(마을·집·사냥터)에 같이 있는 사람들을 씬에 그려 주는 재사용 모듈.
// RoomClient(연결) + RemoteAvatar(보간·몸·꾸미기·점프 포물선·몸짓·말풍선)를 묶는다. 좌석은 없다.
//
//   // create()
//   this.presence = new RoomPresence(this, { atlas, room: "village", getPose: () => this.myPose(), me: this.me.view });
//   // update(time, delta)
//   this.presence.update(performance.now(), this.cameras.main.worldView, 1 / this.cameras.main.zoom);
//   // 말풍선·몸짓: this.presence.say("hi") / this.presence.act("wave")
//   // shutdown: this.presence.destroy()

export type RoomPose = { x: number; y: number; state: StateId; dir: DirId };

export type RoomPresenceOptions = {
  /** 이름표 글자 (씬이 하나 가지고 있는 GlyphAtlas — 같은 텍스처를 쓰므로 새로 만들지 말고 넘겨받은 것을 쓴다) */
  atlas: GlyphAtlas;
  /** ROOM_ID_RE 형식: "village" | "house:{id}" | "hunt:{zone}:{difficulty}" */
  room: string;
  /** 내 발밑 위치·상태·방향 (매 프레임 읽는다) */
  getPose: () => RoomPose;
  /** 내 아바타: say()로 내 말풍선을 바로 띄우고 act() 몸짓을 한다 (없으면 보내기만) */
  me?: AvatarView;
  /** 원격 아바타 depth를 y 정렬 대신 고정하고 싶을 때 (예: 위에서 본 실내가 아니라 옆에서 본 사냥터) */
  depth?: number;
  /** 상태 변화 (HUD 인원 표시 등) */
  onStatus?: (s: RoomStatus) => void;
  /** 다른 사람의 몸짓 (씬이 소리·효과를 더하고 싶을 때). 아바타 몸짓은 이미 재생된다 */
  onAct?: (sid: Sid, kind: ActKind, x: number, y: number) => void;
  /** 다른 사람의 말풍선 (소리 등). 말풍선은 이미 뜬다 */
  onSay?: (sid: Sid, text: string) => void;
  /** 3번 집 안 1인 자리: 내 점유 요청이 거절됐다 / 점유표가 바뀌었다 */
  onSeatDenied?: (seatId: string) => void;
  onSeats?: () => void;
  /** 3번 다른 사람이 가구를 썼다 */
  onUse?: (sid: Sid, u: string, a: number) => void;
  /** 11/13 사냥터 방: 같은 방 사람의 공격·스킬 동작 (그 사람이 화면에 보일 때만) */
  onHunt?: (r: RemoteAvatar, h: HuntAct) => void;
  /**
   * 표현 창(T)·즐겨찾기 원형 목록(Y)의 말풍선·이모티콘을 이 방에서 받는다 (bridge input:say·input:emo)
   * + 원형 목록이 열려 있으면 내 화면 위치를 UI에 알린다. 마을·집처럼 월드 HUD 대신 쓰는 방에서 켠다 (몸짓은 씬의 키 처리가 받는다)
   */
  expressions?: boolean;
  /**
   * 11/15 사냥터 방: 착용 목록을 사냥 화면 규칙으로 (다른 사람 = 서버가 서명한 사냥 장비 표시 → 같은 자리 꾸미기를 이긴다,
   * 나 = 꾸미기를 바꿔도 낀 사냥 장비를 다시 얹는다). 없으면(마을·집) 사냥 장비 표시를 뺀다
   */
  huntGear?: { me: (look: string[]) => string[] };
  /** 테스트·디버그 */
  client?: RoomClientOptions;
};

/** 내 말풍선 연타 간격 (서버 SAY_INTERVAL_MS보다 짧으면 서버가 버린다 — 월드와 같은 1초로 내 화면만 묶는다) */
const SAY_COOLDOWN_MS = 1000;

/** 인원 불일치 확인 주기 (어긋나면 sync 1회, 서버는 깨우지 않는다) */
const PEER_CHECK_MS = 5000;

export class RoomPresence {
  readonly client: RoomClient;
  readonly remotes = new Map<Sid, RemoteAvatar>();
  private readonly labelLayout = new LabelLayout();
  private peerCheckAt = 0;
  private destroyed = false;
  private offLook: (() => void) | null = null;
  private readonly offs: (() => void)[] = [];
  private meScreen: MeScreen | null = null;
  private sayAt = -Infinity;
  private emoAt = -Infinity;
  /** 3번 집 안 1인 자리 점유표 (seatId → sid, 나 포함) */
  readonly seats = new Map<string, Sid>();
  /** 서버가 집 안 자리를 판정한다 (welcome spots). false면 이전 서버 → 혼자 앉는다 */
  spots = false;
  /** 11/13 사냥터 방: 자리 비움인 사람 (탭을 숨겼거나 판을 멈춤 — 그 사람 화면이 멈춰 있다) */
  readonly away = new Set<Sid>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly o: RoomPresenceOptions,
  ) {
    const pose = (out: NetPose): NetPose => {
      const p = o.getPose();
      out.x = p.x;
      out.y = p.y;
      out.state = p.state;
      out.dir = p.dir;
      return out;
    };
    this.client = new RoomClient(
      {
        getPose: pose,
        onWelcome: (m) => {
          this.clear();
          this.spots = m.spots;
          for (const p of m.peers) this.add(p);
          this.setSeats(m.seats);
        },
        onSeat: (seatId, sid) => {
          const prev = this.seats.get(seatId);
          if (sid === null) this.seats.delete(seatId);
          else this.seats.set(seatId, sid);
          if (prev !== undefined && prev !== sid) {
            const r = this.remotes.get(prev);
            if (r?.seatId === seatId) r.seatId = null;
          }
          if (sid !== null) {
            const r = this.remotes.get(sid);
            if (r) r.seatId = seatId;
          }
          o.onSeats?.();
        },
        onSeatDenied: (seatId) => o.onSeatDenied?.(seatId),
        onUse: (sid, u, a) => o.onUse?.(sid, u, a),
        onHunt: (sid, h) => {
          const r = this.remotes.get(sid);
          if (r?.visible) o.onHunt?.(r, h);
        },
        onAway: (sid, on) => {
          if (on) this.away.add(sid);
          else this.away.delete(sid);
        },
        onJoin: (p) => this.add(p),
        onLeave: (sid) => {
          this.remotes.get(sid)?.destroy();
          this.remotes.delete(sid);
          this.away.delete(sid);
        },
        onSnapshot: (entries, t) => {
          const me = this.client.mySid;
          for (const e of entries) if (e.sid !== me) this.remotes.get(e.sid)?.push(t, e.x, e.y, e.state, e.dir);
        },
        // 12/1 요리 꾸미기 버프 (같은 방 사람 — 내 것은 요리 API가 바로 알린다)
        onCook: (sid, ck) => {
          if (sid !== this.client.mySid) this.remotes.get(sid)?.view.setCook(ck);
        },
        onLook: (sid, look, extra) => {
          this.remotes.get(sid)?.view.changeLook(this.peerLook(look), extra);
        },
        onAct: (sid, kind, x, y) => {
          const r = this.remotes.get(sid);
          if (r?.visible) r.view.playAct(kind, performance.now());
          o.onAct?.(sid, kind, x, y);
        },
        onSay: (sid, id) => {
          const text = phraseOf(id);
          if (!text) return;
          this.remotes.get(sid)?.view.say(text, performance.now());
          o.onSay?.(sid, text);
        },
        onEmo: (sid, id) => {
          const r = this.remotes.get(sid);
          if (!r || !isEmoId(id)) return;
          r.view.emote(emoIcon(id), performance.now(), EMO_SHOW_MS);
        },
        onChat: (sid, text, key, meta) => {
          const r = this.remotes.get(sid);
          if (!r) return;
          r.view.chat(text, performance.now());
          const ns = nameStyleIds(r.view.wearing);
          // 11/22 새싹: 서버가 붙인 표시 (옛 서버면 화면이 아는 값)
          const nb = meta?.nb === true || r.view.sprout;
          bridge.emit("chat:line", { name: r.name, text, mine: false, ...(key ? { key } : {}), ...(r.view.staff ? { staff: true as const } : {}), ...(r.view.manager ? { mgr: true as const } : {}), ...(ns ? { ns } : {}), ...(nb ? { nb: true as const } : {}) });
        },
        // 이 방의 최근 1분 채팅 → 채팅창에 합친다
        // 지난 채팅에도 지금 방에 있는 사람(나 포함)이면 닉네임 꾸미기를 붙인다
        onChatLog: (lines) => {
          const byName = new Map<string, readonly string[]>();
          for (const r of this.remotes.values()) byName.set(r.name, r.view.wearing);
          if (this.o.me) byName.set(this.o.me.label.text, this.o.me.wearing);
          bridge.emit("chat:log", {
            lines: lines.map((l) => {
              const ns = l.staff ? undefined : nameStyleIds(byName.get(l.name));
              return ns ? { ...l, ns } : l;
            }),
          });
        },
        onPeers: (peers, seats) => {
          // 목록에 내 항목도 오므로(월드가 내 벤치 상태를 맞추는 데 씀) 방에서는 나를 뺀다
          this.reconcile(peers.filter((p) => p.sid !== this.client.mySid));
          this.setSeats(seats);
        },
        onReset: () => this.clear(),
        onStatus: (s) => o.onStatus?.(s),
      },
      o.client,
    );
    this.client.joinRoom(o.room);
    // 방 안에서 꾸미기를 바꾸면 내 아바타에 바로 입히고 방 사람들에게도 알린다
    // 주간 1위 배지·전용 오라: 내 아바타를 Player가 아닌 AvatarView로 만든 장면(사냥터)도 마지막 착용 증서 값으로 시작
    o.me?.setChamp(bridge.last("look:set")?.champ);
    // 11/16 매니저 표시(칭호)도 마지막 착용 증서 값으로
    o.me?.setMgr(bridge.last("look:set")?.mgr === 1);
    // 11/22 새싹: 내 아바타를 Player 없이 만든 장면(사냥터)도 마지막 값으로 (방 welcome이 다시 알려 준다). Player면 Player가 듣는다
    o.me?.setSprout(bridge.last("me:sprout")?.until);
    this.offs.push(bridge.on("me:sprout", ({ until }) => o.me?.setSprout(until)));
    // 12/1 요리 꾸미기 버프: 내 아바타(사냥터처럼 Player 없이 만든 장면)에도, 먹은 뒤 증서는 방 사람들에게도
    o.me?.setCook(cookFxOfBuffs(bridge.last("me:cookBuffs")?.buffs));
    this.offs.push(bridge.on("me:cookBuffs", ({ buffs }) => o.me?.setCook(cookFxOfBuffs(buffs))));
    this.offs.push(bridge.on("cook:grant", ({ grant }) => this.client.cook(grant)));
    // 31번 운영자 표시(저승사자 차림·운영자 오라)도 — 사냥터처럼 Player 없이 내 아바타를 만든 장면에서
    if (o.me && !o.me.staff && bridge.last("me:staff")?.on === true) o.me.setStaff(true);
    this.offLook = bridge.on("look:set", ({ look, lookGrant, dye, body, champ, mgr }) => {
      const clean = Array.isArray(look) ? look.filter((x): x is string => typeof x === "string") : [];
      o.me?.changeLook(o.huntGear ? o.huntGear.me(clean) : clean, { dye, body, champ, mgr });
      if (lookGrant) this.client.look(lookGrant);
    });
    if (o.expressions) {
      this.meScreen = new MeScreen(scene);
      this.offs.push(
        bridge.on("input:say", ({ id }) => this.say(id)),
        bridge.on("input:emo", ({ id }) => this.emo(id)),
        bridge.on("input:chat", ({ text }) => this.chat(text)),
      );
    }
  }

  /** 나를 포함한 방 인원 (접속 전이면 1) */
  get count(): number {
    return this.client.status.count;
  }

  get status(): RoomStatus {
    return this.client.status;
  }

  /** 3번 집 안 1인 자리: 점유표를 통째로 맞춘다 (welcome·sync) */
  private setSeats(seats: Record<string, Sid>): void {
    this.seats.clear();
    for (const r of this.remotes.values()) r.seatId = null;
    for (const [id, sid] of Object.entries(seats)) {
      this.seats.set(id, sid);
      const r = this.remotes.get(sid);
      if (r) r.seatId = id;
    }
    this.o.onSeats?.();
  }

  /** 3번 집 안 1인 자리 점유 요청 / 일어나기 / 가구 쓰기 (내 화면은 부르는 쪽이 먼저 반영한다) */
  sit(seatId: string): void {
    this.client.sit(seatId);
  }
  stand(): void {
    this.client.stand();
  }
  use(u: string, a: number): void {
    this.client.use(u, a);
  }

  /** 11/13 사냥터 방: 내 공격·스킬 동작을 같은 방 사람에게 (혼자면 안 보낸다) */
  hunt(h: HuntAct): void {
    if (!this.destroyed) this.client.hunt(h);
  }

  /** 11/13 사냥터 방: 판을 멈췄다·이어 한다 (탭 숨김은 RoomClient가 더한다) */
  setAway(on: boolean): void {
    if (!this.destroyed) this.client.setAway(on);
  }

  /** 다른 방으로 (같은 씬에서 사냥터 난이도를 바꾸는 등) */
  switchRoom(room: string): void {
    this.client.joinRoom(room);
  }

  /** 정해진 문장 말풍선: 내 머리 위에 바로 띄우고 방에 보낸다 */
  say(id: string): void {
    const text = phraseOf(id);
    const now = performance.now();
    if (!text || this.destroyed || now - this.sayAt < SAY_COOLDOWN_MS) return;
    this.sayAt = now;
    this.o.me?.say(text, performance.now());
    this.client.say(id);
  }

  /** 5번 이모티콘: 내 머리 위에 바로 띄우고 방에 보낸다 (연타는 EMO_COOLDOWN_MS로 묶는다 — 서버도 같은 간격) */
  emo(id: string): void {
    const now = performance.now();
    if (!isEmoId(id) || this.destroyed || now - this.emoAt < EMO_COOLDOWN_MS) return;
    this.emoAt = now;
    this.o.me?.emote(emoIcon(id), now, EMO_SHOW_MS);
    this.client.emo(id);
  }

  /** 말풍선 자유 채팅: 내 머리 위에 가린 글을 바로 띄우고 방에 보낸다 (도배 제한은 입력칸과 서버) */
  chat(raw: string): void {
    const text = normalizeChat(raw);
    if (!text || this.destroyed) return;
    const shown = maskChat(text);
    this.o.me?.chat(shown, performance.now());
    this.client.chat(text);
    // 채팅 기록창: 내 글도 바로 (이름은 내 이름표 그대로)
    const ns = nameStyleIds(this.o.me?.wearing);
    if (this.o.me) bridge.emit("chat:line", { name: this.o.me.label.text, text: shown, mine: true, ...(this.o.me.staff ? { staff: true as const } : {}), ...(this.o.me.manager ? { mgr: true as const } : {}), ...(ns ? { ns } : {}), ...(this.o.me.sprout ? { nb: true as const } : {}) });
  }

  /** 몸짓 (손 흔들기·환호 등): 내 아바타가 바로 하고 방에 보낸다 */
  act(kind: ActKind): void {
    this.o.me?.playAct(kind, performance.now());
    this.client.act(kind);
  }

  /**
   * 매 프레임. now = performance.now() (보간 시계), view = 화면(월드 좌표, 컬링용 — 없으면 컬링 안 함),
   * labelScale = 이름표 배율 (보통 1/zoom)
   */
  update(now: number, view: Phaser.Geom.Rectangle | null, labelScale: number): void {
    if (this.destroyed) return;
    this.client.tick(now);
    const depth = this.o.depth;
    for (const r of this.remotes.values()) {
      r.update(now, view, labelScale);
      if (depth !== undefined) r.view.sprite.setDepth(depth);
    }
    this.declutter(now, labelScale);
    const me = this.o.me?.sprite;
    if (this.meScreen && me) this.meScreen.update(me.x, me.y);
    if (this.client.online && now >= this.peerCheckAt) {
      this.peerCheckAt = now + PEER_CHECK_MS;
      if (this.remotes.size !== this.client.peerCount) this.client.requestSync();
    }
  }

  /** 이름표·말풍선 겹침 풀기 (LabelLayout — 이름표 묶음은 통째로, 내 것은 제자리, 말풍선은 이름표를 피해 위로) */
  private declutter(now: number, labelScale: number): void {
    const lay = this.labelLayout;
    lay.begin();
    const me = this.o.me;
    if (me) lay.add(me, true, now);
    for (const r of this.remotes.values()) lay.add(r.view, false, now);
    lay.finish(labelScale);
  }

  /** 다른 사람 착용 목록: 사냥터 방이면 사냥 장비 규칙, 아니면 사냥 장비 표시를 뺀다 */
  private peerLook(look: readonly string[]): string[] {
    return this.o.huntGear ? huntPeerLook(look) : villageLook(look);
  }

  private add(p: PeerInfo): void {
    if (p.sid === this.client.mySid) return;
    this.remotes.get(p.sid)?.destroy();
    const body = isAvatarBody(p.body) ? p.body : "hood";
    const r = new RemoteAvatar(this.scene, this.o.atlas, p.sid, p.name, avatarColorSpec(p.color, sanitizeDye(p.dye)), p, performance.now(), this.peerLook(p.look ?? []), body);
    r.view.setStaff(p.staff === true); // 31번 운영자 차림
    r.view.setChamp(p.champ); // 주간 랭킹 1위 배지·오라
    r.view.setMgr(p.mgr === true); // 11/16 매니저 칭호
    r.view.setSprout(p.nb); // 11/22 새싹 (끝나는 시각까지)
    this.remotes.set(p.sid, r);
    if (p.away) this.away.add(p.sid);
    else this.away.delete(p.sid);
    for (const [id, sid] of this.seats) if (sid === p.sid) r.seatId = id;
  }

  /** sync 응답에 맞춘다 (없는 사람 추가, 사라진 사람 제거, 이름·색·몸 바뀌면 다시) */
  private reconcile(peers: PeerInfo[]): void {
    const keep = new Set<Sid>();
    for (const p of peers) {
      keep.add(p.sid);
      if (p.away) this.away.add(p.sid);
      else this.away.delete(p.sid);
      const r = this.remotes.get(p.sid);
      const body = isAvatarBody(p.body) ? p.body : "hood";
      if (!r || r.name !== p.name || r.view.colorSpec !== avatarColorSpec(p.color, sanitizeDye(p.dye)) || r.view.bodyId !== body) this.add(p);
      else {
        r.view.setLook(this.peerLook(p.look ?? []));
        r.view.setChamp(p.champ);
        r.view.setMgr(p.mgr === true);
        r.view.setSprout(p.nb);
        r.view.setCook(p.ck); // 12/1 요리 꾸미기 버프
      }
    }
    for (const [sid, r] of this.remotes) {
      if (keep.has(sid)) continue;
      r.destroy();
      this.remotes.delete(sid);
      this.away.delete(sid);
    }
  }

  private clear(): void {
    for (const r of this.remotes.values()) r.destroy();
    this.remotes.clear();
    this.away.clear();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.offLook?.();
    this.offLook = null;
    for (const off of this.offs.splice(0)) off();
    this.meScreen?.destroy();
    this.meScreen = null;
    this.client.leave();
    this.clear();
  }
}

/** 기본 상태 (씬이 아직 플레이어를 만들기 전에 getPose가 불릴 때) */
export const IDLE_POSE: RoomPose = { x: 0, y: 0, state: STATE.idle, dir: DIR.down };
