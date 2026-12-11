import { DurableObject } from "cloudflare:workers";
import { CLOSE, LOBBY_DEBOUNCE_MS, PING, PONG, ROOM_CAPACITY, TICK_MS, connDeviceOf, isHuntRoom, signGrant, verifyGrant, type ArenaResultBody, type ConnActExtra, type HomesZone, type MapCause, type MapId, type S2C } from "@tomb/protocol";
import { arenaResultWeb, arenaStartWeb } from "./arenaWeb";
import { TICKET_HEADER, decodeTicket, rejectSocket } from "./auth";
import { ChannelCore, type PeerRecord, type Reservation } from "./channel";
import { type Env, channelStub, lobbyStub, readConfig } from "./config";

// Channel DO (채널마다 하나, idFromName("ch-N")). 방(마을·집·사냥터)도 같은 클래스를 방 모드로 쓴다(idFromName("room:{id}")).
// 판정은 ChannelCore(channel.ts)가 하고, 여기서는 Hibernation WebSocket·storage·타이머만 이어 준다.
//
// 저장 위치
// - 접속자 위치·상태·좌석: 메모리. hibernate 뒤 깨어나면 소켓 attachment로 복원한다.
//   attachment는 입장 때와 틱 루프가 멈출 때(= hibernate 가능해지기 직전)만 갱신한다. MOVE마다 쓰지 않는다.
// - 재연결 유예 예약: storage("r:<sid>") + 알람. 소켓이 없으니 attachment에 둘 수 없고, hibernate 중에도 만료돼야 한다.
// - 채널 번호: storage("channel"). 소켓이 하나도 없을 때 깨어난 알람도 로비에 보고할 수 있게.
// - 쓴 폭죽 nonce: storage("n:<nonce>") → 증서 만료 시각. hibernate 뒤에도 같은 증서를 다시 쏘지 못하게.
//   23번 확성기도 같은 곳("n:m:<nonce>")에 둔다. 모든 채널 확성기는 로비가 아는 열린 채널에 RPC(megaphoneRelay)로 전한다.
// - 접속자 스냅샷: storage("live") = 접속 중인 사람 전체(PeerRecord[])를 키 하나에 묶어 쓴다(쓰기 1건 = 행 1개).
//   실시간 서버를 재배포하면 DO가 재시작되며 소켓이 모두 끊기고 attachment도 사라진다. 그때 이 스냅샷으로
//   모두를 유예 예약(RESTART_GRACE_MS)으로 되살려, 다시 붙는 클라이언트가 같은 sid·좌석을 이어받게 한다(takeOver).
//   쓰기 비용을 아끼려고 입장·퇴장·좌석·꾸미기 변화는 LIVE_DEBOUNCE_MS로 묶어 쓰고, 위치만 바뀐 것은
//   LIVE_POS_MIN_MS에 한 번 정도만 쓴다(복귀하는 클라이언트가 어차피 자기 좌표를 다시 알려 준다). 방(room)은 쓰지 않는다.
//
// - 최근 채팅: storage("chat:village"·"chat:camp") = 맵별 최근 CHAT_STORE_MAX줄(키 하나에 묶어 쓰기 1건 = 행 1개).
//   서버가 잠들었다 깨거나 재배포돼도 늦게 들어온 사람에게 최근 대화를 보낸다. 줄마다 쓰지 않고 CHAT_SAVE_MS로 모아 쓴다
//   (대기 중인 타이머가 DO를 깨워 두므로 잠들기 전에 쓴다). 그 맵 기록을 처음 쓸 때 한 번 읽는다(ChannelCore.chatsOf). 방(room)은 쓰지 않는다.
//
// 알람 하나로 두 가지를 한다: 재연결 유예 만료, 그리고 연결이 있는 동안 5분마다 유령 연결 정리(reap).

const RES_PREFIX = "r:";
const CHANNEL_KEY = "channel";
/** 방 모드면 방 id ("room:{id}" 이름의 DO). 채널 DO에는 없다 */
const ROOM_KEY = "room";
const NONCE_PREFIX = "n:";
const LIVE_KEY = "live";
/** 22번 황금 고블린: 다음 등장 시각 + 지금 나와 있는 고블린(잡혔는지까지). 등장·잡힘·사라짐 때만 쓴다 */
const GOBLIN_KEY = "goblin";
/** 11/17 캠핑장 눈사람 목록 (세움·넘쳐 녹음 때만 쓴다 — 잠들었다 깨어나도 그대로 서 있게) */
const SNOW_KEY = "snow";
/** 11/18 캠핑장 쌓는 중인 덩이 (내려놓기·올리기·다시 들기 때 쓴다 — 잠들었다 깨어나도 그대로 놓여 있게) */
const SNOW_STACK_KEY = "snowStack";
/** 11/26 구역별 마지막 집 바뀜 v { village?, sea?, camp? } (집 저장 알림 때만 쓴다 — 늦게 들어온 사람에게 입장 때 보낸다) */
const HOMES_KEY = "homesV";
/** 11/27 좌대 입장권 주인 표 (rafts.ts RaftBoard 스냅샷) */
const RAFT_KEY = "rafts";
/** 12/9 바닷가 양식장 입장권 주인 표 (좌대와 같은 RaftBoard 스냅샷, 따로 된 키) */
const FARM_KEY = "farms";
/** 12/9 마리나 갑판 위 배 표 (yachts.ts YachtDecks 스냅샷 — 잠들었다 깨도 탄 사람이 배 위에 남게) */
const YACHT_KEY = "yachts";
/**
 * 12/3 눈싸움 배틀존: 웹에 아직 다 보내지 못한 경기 결과 ("arena:<판 번호>" → { b, fin }).
 * 시작하면 무효 결과(fin=false)를 적어 두고, 끝나면 진짜 결과(fin=true)로 바꾸고, 웹이 받으면 지운다.
 * 경기 중에 DO가 재시작(재배포)되면 경기는 메모리와 함께 사라지므로, 깨어날 때 남은 것을 보낸다 (무효 → 건 포인트 돌려받기)
 */
const ARENA_PREFIX = "arena:";
type ArenaOpen = { b: ArenaResultBody; fin: boolean };
/** 맵별 최근 채팅 저장 키 접두어 (+ "village" | "camp". 11/16 지금은 "village" 하나에 모든 맵 줄) */
const CHAT_PREFIX = "chat:";
/** 채팅이 바뀐 뒤 저장하기까지 모으는 시간 (그 사이 줄은 한 번에 쓴다 — 맵마다 이 간격에 최대 한 번) */
const CHAT_SAVE_MS = 5_000;
/** 11/18 캠핑장 눈덩이 목록을 모아 쓰는 간격 */
const SNOW_STACK_SAVE_MS = 3_000;
/** 좌석·입퇴장 변화를 저장하기까지 모으는 시간 */
const LIVE_DEBOUNCE_MS = 500;
/** 위치만 바뀐 경우 저장 최소 간격 (틱 루프가 멈출 때 이만큼 지났으면 쓴다) */
const LIVE_POS_MIN_MS = 30_000;
/** 계속 움직이는 사람이 있어 틱 루프가 멈추지 않을 때의 위치 저장 간격 */
const LIVE_POS_MAX_MS = 60_000;
/**
 * 재시작(재배포) 뒤 스냅샷으로 되살린 사람을 기다리는 시간. 평소 유예(20초)보다 길게 둔다 —
 * 숨겨 둔 탭은 브라우저가 타이머를 1분 단위로 묶어 재접속이 그만큼 늦을 수 있다.
 */
const RESTART_GRACE_MIN_MS = 60_000;
/** 새 방문자 입장 때 로비에 묻는 시간 상한. 넘기면(로비 장애) 받아 준다 — 순서보다 입장 가능성이 우선 */
const ADMIT_TIMEOUT_MS = 3_000;
/** 11/27 다른 채널에서 맵을 찾는 데 기다리는 최대 시간 (넘으면 모르는 것으로) */
const KNOWN_TIMEOUT_MS = 1_500;
/** 연결이 있는 동안 유령 연결을 확인하는 알람 주기. DO가 이미 깨어 있을 때(틱 루프가 멈출 때)도 확인한다 */
const REAP_INTERVAL_MS = 5 * 60_000;

export class ChannelDO extends DurableObject<Env> {
  private core: ChannelCore<WebSocket>;
  private channel: number;
  /** 방 모드(마을·집·사냥터)면 방 id. 월드 채널이면 null */
  private room: string | null;
  private ticking = false;
  private nextTickAt = 0;
  private reportTimer: ReturnType<typeof setTimeout> | null = null;
  /** 11/26 묶어 둔 집 바뀜 알림을 보낼 타이머 (homesRelay) */
  private homesTimer: ReturnType<typeof setTimeout> | null = null;
  private alarmAt: number | null = null;
  private reapDueAt: number | null = null;
  /** 로비 보고에 붙이는 단조 증가 번호. 시각 기반이라 hibernate 뒤 새 인스턴스에서도 앞선 번호보다 크다 */
  private seq = 0;
  private liveTimer: ReturnType<typeof setTimeout> | null = null;
  /** 위치만 바뀌어 아직 저장하지 않은 변화가 있다 */
  private livePosDirty = false;
  private liveSavedAt = 0;
  /** 맵별 최근 채팅 저장 대기 타이머 */
  private readonly chatTimers = new Map<MapId, ReturnType<typeof setTimeout>>();
  /** 11/18 모아 쓸 눈덩이 목록 (null = 쓸 것 없음) */
  private snowStackPending: unknown = null;
  private snowStackTimer: ReturnType<typeof setTimeout> | null = null;
  /** 11/26 접속 기록의 기기 종류 (방문자 → "phone·카카오톡" 등). 입장 때 User-Agent로 정하고 최종 퇴장 때 지운다 (잠들었다 깨면 비어 있을 수 있다) */
  private readonly devices = new Map<string, string>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // heartbeat("ping"→"pong")는 런타임이 직접 답한다. DO를 깨우지 않고 요금도 들지 않는다.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));

    // 생성자는 처음 만들 때와 hibernate에서 깨어날 때마다 돈다. 메모리가 비어 있으므로
    // 소켓 attachment + 저장된 유예 예약으로 다시 세운다. SQLite 백엔드의 동기 KV라 여기서 바로 읽힌다.
    this.channel = ctx.storage.kv.get<number>(CHANNEL_KEY) ?? 0;
    this.room = ctx.storage.kv.get<string>(ROOM_KEY) ?? null;
    this.core = this.makeCore();
    const active: [WebSocket, PeerRecord][] = [];
    for (const ws of ctx.getWebSockets()) {
      // 닫히는 중인 소켓은 TCP 정리 전까지 목록에 남는다 → 열린 것만. attachment가 null이면 교체·추방·퇴장한 소켓
      const rec = ws.readyState === WebSocket.READY_STATE_OPEN ? (ws.deserializeAttachment() as PeerRecord | null) : null;
      if (rec) active.push([ws, rec]);
    }
    const reserved = Array.from(ctx.storage.kv.list<Reservation>({ prefix: RES_PREFIX }), ([, r]) => r);
    const live = this.room === null ? (ctx.storage.kv.get<PeerRecord[]>(LIVE_KEY) ?? []) : [];
    const { graceMs } = readConfig(env);
    // 12/9 요트 표는 사람을 되살리기 전에 (갑판 낚시 자리 좌석을 되살릴 때 배 자리표를 본다)
    if (this.room === null) this.core.restoreYachts(ctx.storage.kv.get(YACHT_KEY));
    const revived = this.core.restore(active, reserved, Date.now(), Array.isArray(live) ? live : [], Math.max(graceMs, RESTART_GRACE_MIN_MS));
    this.liveSavedAt = Date.now();
    if (this.room === null) this.core.restoreGoblin(ctx.storage.kv.get(GOBLIN_KEY));
    if (this.room === null) this.core.restoreSnowmen(ctx.storage.kv.get(SNOW_KEY));
    if (this.room === null) this.core.restoreSnowStacks(ctx.storage.kv.get(SNOW_STACK_KEY));
    if (this.room === null) this.core.restoreHomes(ctx.storage.kv.get(HOMES_KEY));
    if (this.room === null) this.core.sweepYachts();
    if (this.room === null) this.core.restoreRafts(ctx.storage.kv.get(RAFT_KEY));
    if (this.room === null) this.core.restoreFarms(ctx.storage.kv.get(FARM_KEY));
    if (this.room === null) this.flushArenaLeftovers();
    if (revived > 0) {
      console.log(`channel ${this.channel}: restored ${revived} peer(s) from live snapshot`);
      this.scheduleReport();
    }
  }

  /**
   * 판정 로직(ChannelCore)과 이 DO를 잇는다. 방 모드(this.room)면 정원은 ROOM_CAPACITY이고,
   * 로비 보고·채널 간 중복 정리(레지스트리)를 하지 않는다.
   */
  private makeCore(): ChannelCore<WebSocket> {
    const { ctx, env } = this;
    const { capacity, graceMs } = readConfig(env);
    const room = this.room !== null;
    return new ChannelCore<WebSocket>(
      { capacity: room ? ROOM_CAPACITY : capacity, graceMs, room, hunt: isHuntRoom(this.room), ...devYachtLimit(env) },
      {
        send: (ws, data) => {
          try {
            ws.send(data);
          } catch {
            // 닫히는 중인 소켓. 곧 webSocketClose가 온다.
          }
        },
        close: (ws, code, reason) => {
          try {
            ws.close(code, reason);
          } catch {
            // 이미 닫힘
          }
        },
        persist: (ws, rec) => {
          try {
            ws.serializeAttachment(rec);
          } catch {
            // 이미 닫힘
          }
        },
        saveReservation: (r) => {
          ctx.storage.kv.put(RES_PREFIX + r.sid, r);
          this.scheduleAlarm();
        },
        dropReservation: (sid) => {
          ctx.storage.kv.delete(RES_PREFIX + sid);
        },
        requestTick: () => this.startTicking(),
        liveChanged: (urgent) => {
          if (room) return;
          if (urgent) this.scheduleLiveSave();
          else this.livePosDirty = true;
        },
        countChanged: () => {
          // 11/12: 사냥터 방도 인원을 로비에 알린다 (사냥터 고르는 화면의 "n명 사냥 중")
          if (!room || isHuntRoom(this.room)) this.scheduleReport();
        },
        lastPing: (ws) => ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0,
        visitorJoined: (visitorId, at, info) => {
          if (room) return; // 방은 월드 채널과 동시에 붙어 있을 수 있다 → 레지스트리에 올리지 않는다
          lobbyStub(env)
            .claimVisitor(visitorId, this.channel, at, this.devices.get(visitorId), info)
            .catch((e) => console.error("claimVisitor failed", e));
        },
        // 11/27 서버가 맵을 옮김 → 접속 기록 한 줄 (로비가 모아 웹으로)
        mapMoved: (visitorId: string, from: MapId, to: MapId, cause: MapCause) => {
          if (room) return;
          lobbyStub(env)
            .logMapMove(visitorId, this.channel, from, to, cause, this.devices.get(visitorId))
            .catch((e) => console.error("logMapMove failed", e));
        },
        // 11/28 탈것 타고 내림·좌대에서 내려보냄 → 접속 기록 "r" 줄 (한 사람 1분 상한 안에서만 — rideLog.ts)
        actLogged: (visitorId: string, x: ConnActExtra) => {
          if (room) return;
          lobbyStub(env)
            .logAct(visitorId, this.channel, x, this.devices.get(visitorId))
            .catch((e) => console.error("logAct failed", e));
        },
        visitorLeft: (visitorId, code) => {
          if (room) return;
          const dev = this.devices.get(visitorId);
          this.devices.delete(visitorId);
          lobbyStub(env)
            .releaseVisitor(visitorId, this.channel, code, dev)
            .catch((e) => console.error("releaseVisitor failed", e));
        },
        visitorDropped: (visitorId) => {
          if (room) return; // 친구 들고 남은 월드 채널 연결로만 본다 (집·사냥터 방은 월드 연결과 함께 붙어 있다)
          lobbyStub(env)
            .visitorDropped(visitorId, this.channel)
            .catch((e) => console.error("visitorDropped failed", e));
        },
        verifyGrant: (token) => (env.JOIN_SECRET ? verifyGrant(env.JOIN_SECRET, token).catch(() => null) : Promise.resolve(null)),
        claimNonce: (nonce, until) => {
          const kv = ctx.storage.kv;
          if (kv.get(NONCE_PREFIX + nonce) !== undefined) return false;
          kv.put(NONCE_PREFIX + nonce, until);
          // 만료된 nonce 정리 (폭죽은 드물어 목록이 짧다)
          const now = Date.now();
          for (const [key, exp] of kv.list<number>({ prefix: NONCE_PREFIX })) if (exp <= now) kv.delete(key);
          return true;
        },
        // 11/29 폭죽·바베큐·좌대 증서는 로비에도 적어 채널을 건너 한 번만 (grantOnce.ts). 로비에 닿지 못하면 막지 않는다 (채널 기록은 남는다)
        claimGlobal: (key, until) =>
          lobbyStub(env)
            .claimGrant(key, until)
            .catch((e) => {
              console.error("claimGrant failed", e);
              return true;
            }),
        // 22번 황금 고블린 (월드 채널만 — 방은 ChannelCore가 끈다)
        signGrant: (g) => (env.JOIN_SECRET ? signGrant(env.JOIN_SECRET, g).catch(() => null) : Promise.resolve(null)),
        // 23번 확성기
        channelNo: () => this.channel,
        relayMegaphone: (nonce, until, data) => {
          if (room) return;
          const self = this.channel;
          const work = lobbyStub(env)
            .liveChannels()
            .then((ids) =>
              Promise.all(ids.filter((id) => id !== self).map((id) => channelStub(env, id).megaphoneRelay(nonce, until, data))),
            )
            .catch((e) => console.error("megaphone relay failed", e));
          ctx.waitUntil(work);
        },
        loadChats: (map) => {
          if (room) return null;
          try {
            return ctx.storage.kv.get(CHAT_PREFIX + map) ?? null;
          } catch (e) {
            console.error("chat log load failed", e);
            return null;
          }
        },
        chatsChanged: (map) => {
          if (!room) this.scheduleChatSave(map);
        },
        snowmenChanged: (list) => {
          if (room) return;
          try {
            ctx.storage.kv.put(SNOW_KEY, list);
          } catch (e) {
            console.error("snowman save failed", e);
          }
        },
        // 11/18 보안: 덩이 목록은 바뀔 때마다 쓰지 않고 SNOW_STACK_SAVE_MS로 모아 마지막 목록만 쓴다 (채팅 저장과 같다 — 대기 중인 타이머가 있으면 DO는 잠들지 않는다)
        homesChanged: (snap) => {
          if (!room) ctx.storage.kv.put(HOMES_KEY, snap);
        },
        snowStacksChanged: (list) => {
          if (room) return;
          this.snowStackPending = list;
          if (this.snowStackTimer !== null) return;
          this.snowStackTimer = setTimeout(() => {
            this.snowStackTimer = null;
            this.saveSnowStacks();
          }, SNOW_STACK_SAVE_MS);
        },
        raftsChanged: (snap) => {
          if (room) return;
          try {
            ctx.storage.kv.put(RAFT_KEY, snap);
          } catch (e) {
            console.error("raft save failed", e);
          }
          this.scheduleAlarm();
        },
        yachtsChanged: (snap) => {
          if (room) return;
          try {
            if (Array.isArray(snap) && snap.length === 0) ctx.storage.kv.delete(YACHT_KEY);
            else ctx.storage.kv.put(YACHT_KEY, snap);
          } catch (e) {
            console.error("yacht save failed", e);
          }
          // 12/10 4시간 자동 귀항 시각이 바뀌었을 수 있다 (출항·[좀 더 머물기]·귀항)
          this.scheduleAlarm();
        },
        // 12/9 요트 초대: 로비가 친구 키로 받는 사람·채널을 찾고, 그 채널 DO가 알림을 보낸다 (이 채널이면 바로)
        yachtFriend: (from, key) => (room ? Promise.resolve({ why: "nf" as const }) : lobbyStub(env).yachtFriend(from, key)),
        yachtDeliver: async (ch, to, msg) => {
          if (room) return false;
          const one = (id: number) => (id === this.channel ? Promise.resolve(this.core.yachtInviteDeliver(to, msg)) : channelStub(env, id).yachtInviteDeliver(to, msg).catch(() => false));
          if (ch >= 1 && (await one(ch))) return true;
          // 로비 등록이 늦었거나 그 사이 채널을 옮겼다 → 사람이 있는 채널마다 (받는 사람은 한 곳에만 있다)
          const ids = await lobbyStub(env).liveChannels().catch(() => [] as number[]);
          const sent = await Promise.all(ids.filter((id) => id !== ch).map(one));
          return sent.some(Boolean);
        },
        farmsChanged: (snap) => {
          if (room) return;
          try {
            ctx.storage.kv.put(FARM_KEY, snap);
          } catch (e) {
            console.error("farm save failed", e);
          }
          this.scheduleAlarm();
        },
        // 12/3 눈싸움 배틀존 (월드 채널만 — 방은 ChannelCore가 배틀존을 만들지 않는다)
        arenaStart: async (b) => {
          const r = await arenaStartWeb(env, b);
          if (r.ok) {
            const now = Date.now();
            this.putArena({ b: { ...b, win: -1, sc: [0, 0], why: "void", rounds: [], at: now, end: now }, fin: false });
          }
          return r;
        },
        arenaResult: (b) => {
          this.putArena({ b, fin: true });
          const work = arenaResultWeb(env, b).then(({ reply, done }) => {
            if (done) this.dropArena(b.id);
            return reply;
          });
          ctx.waitUntil(work.catch(() => null));
          return work;
        },
        goblinChanged: (s) => {
          if (room) return;
          try {
            ctx.storage.kv.put(GOBLIN_KEY, s);
          } catch (e) {
            console.error("goblin save failed", e);
          }
          this.scheduleAlarm();
        },
      },
    );
  }

  // ── 12/3 눈싸움 배틀존 결과 저장 ──

  private putArena(o: ArenaOpen): void {
    try {
      this.ctx.storage.kv.put(ARENA_PREFIX + o.b.id, o);
    } catch (e) {
      console.error("arena save failed", e);
    }
  }

  private dropArena(id: string): void {
    try {
      this.ctx.storage.kv.delete(ARENA_PREFIX + id);
    } catch (e) {
      console.error("arena drop failed", e);
    }
  }

  /** 깨어남·재시작: 남아 있는 경기 결과를 웹에 (끝나지 않은 경기는 지금 끝난 무효로) */
  private flushArenaLeftovers(): void {
    let left: [string, ArenaOpen][];
    try {
      left = Array.from(this.ctx.storage.kv.list<ArenaOpen>({ prefix: ARENA_PREFIX }));
    } catch {
      return;
    }
    for (const [, o] of left) {
      if (!o || !o.b || typeof o.b.id !== "string") continue;
      const b: ArenaResultBody = o.fin ? o.b : { ...o.b, end: Math.max(o.b.at, Date.now()) };
      console.log(`channel ${this.channel}: arena leftover ${b.id} (${o.fin ? "result" : "void"})`);
      this.ctx.waitUntil(
        arenaResultWeb(this.env, b)
          .then(({ done }) => {
            if (done) this.dropArena(b.id);
          })
          .catch((e) => console.error("arena leftover failed", e)),
      );
    }
  }

  /** Worker가 Origin·토큰을 검증한 뒤 넘긴 업그레이드 요청 */
  async fetch(req: Request): Promise<Response> {
    const ticket = decodeTicket(req.headers.get(TICKET_HEADER));
    if (!ticket || req.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("bad request", { status: 400 });
    }
    if (ticket.room !== undefined && ticket.room !== this.room) {
      // 처음 들어온 방 입장: 이 DO("room:{id}")를 방 모드로 굳힌다. 이름이 채널과 겹치지 않으므로 처음 한 번뿐이고, 아직 아무도 없다
      if (this.core.size > 0) return new Response("bad request", { status: 400 });
      this.room = ticket.room;
      this.ctx.storage.kv.put(ROOM_KEY, ticket.room);
      this.core = this.makeCore();
    }
    if (ticket.channel !== this.channel) {
      this.channel = ticket.channel;
      this.ctx.storage.kv.put(CHANNEL_KEY, ticket.channel);
    }
    // 만석이면 hibernation 소켓으로 받지 않고 바로 닫는다. hibernation 소켓으로 받은 직후 닫으면
    // 클로징 핸드셰이크가 DO가 다음에 깨어날 때까지(로컬에서 약 10초) 끝나지 않아 클라이언트의 재시도가 늦어진다.
    // 11/20 운영자는 정원 밖 (꽉 찬 채널에도 들어가고, 로비 대기열·잡아 둔 자리와도 상관없다)
    const staff = ticket.staff === true;
    if (!this.core.admits(ticket.visitorId, staff)) return rejectSocket(CLOSE.CHANNEL_FULL, "channel full");
    // 11/18 보안: 정상 종료로 나갔다 들어오기를 거듭하면 로비에 묻거나 입장 방송을 하기 전에 4008로 거절 (웹은 잠깐 기다렸다 다시 붙는다)
    if (this.core.rejoinBlocked(ticket.visitorId, Date.now())) return rejectSocket(CLOSE.RATE_LIMITED, "rejoin too fast");
    // 새 방문자는 로비의 대기열 순서를 따른다(줄이 있으면 새치기 불가, 잡아 둔 자리는 그 사람만). 기다리는 사이
    // 다른 요청이 끼어들 수 있으므로 돌아와서 상한을 다시 본다.
    if (this.room === null && !staff && !this.core.has(ticket.visitorId)) {
      if (!(await this.lobbyAdmits(ticket.visitorId)) || !this.core.admits(ticket.visitorId)) {
        return rejectSocket(CLOSE.CHANNEL_FULL, "channel full");
      }
    }
    // 11/27 이 채널에 처음 자리를 잡는 사람: 다른 채널에 있거나(다른 채널 탭·채널 옮기기) 방금 나갔으면 그 맵으로 (주소의 m보다 서버 기록).
    // Worker가 넘긴 known은 믿지 않고 여기서 다시 정한다
    delete ticket.known;
    if (this.room === null && !this.core.has(ticket.visitorId)) {
      const known = await this.knownElsewhere(ticket.visitorId);
      if (known) ticket.known = known;
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    if (this.room === null) {
      this.devices.set(ticket.visitorId, connDeviceOf(req.headers.get("User-Agent")));
      if (this.devices.size > 4_000) this.devices.delete(this.devices.keys().next().value!);
    }
    this.core.join(server, ticket, Date.now());
    this.core.goblinCheck(Date.now()); // 22번: 사람이 생겼다 → 고블린 일정 확인
    this.scheduleAlarm(); // 연결이 생겼다 → 유령 연결 정리 알람
    return new Response(null, { status: 101, webSocket: client });
  }

  /** 개발용 훅(/dev/goblin, DEV_HOOKS=1일 때만): 황금 고블린을 지금 나오게 한다 (RPC). map = 11/26 맵을 정해서 */
  devGoblin(map?: MapId): { id: string; seed: number; at: number; until: number; points: number; m?: string } | null {
    const c = this.core.forceGoblin(Date.now(), map);
    this.scheduleAlarm();
    return c ? { id: c.id, seed: c.seed, at: c.at, until: c.until, points: c.points, ...(c.m ? { m: c.m } : {}) } : null;
  }

  /** 23번: 다른 채널의 모든 채널 확성기 (RPC). 같은 nonce는 이 채널에 한 번만 */
  megaphoneRelay(nonce: string, until: number, data: string): boolean {
    return this.core.relayedMegaphone(nonce, until, data);
  }

  /** 11/17 확성기 창 고정 공지가 바뀌었다 (Worker의 /internal/pin, RPC). 이 채널 모두에게 보낸다 */
  pinRelay(data: string): boolean {
    return this.core.relayedPin(data);
  }

  /** 11/26 집 목록이 바뀌었다 (Worker의 /internal/homes, RPC). 구역마다 10초에 한 번만 보내고 그 사이 알림은 묶어 뒤에 보낸다 */
  homesRelay(zone: HomesZone, v: number): boolean {
    const r = this.core.relayHomes(zone, v, Date.now());
    if (r.flushIn !== null) this.scheduleHomes(r.flushIn);
    return r.ok;
  }

  private scheduleHomes(ms: number): void {
    if (this.homesTimer !== null) return;
    // 기다리는 타이머가 DO를 잠깐(최대 10초) 깨어 있게 한다 — 묶인 알림이 있을 때만
    this.homesTimer = setTimeout(() => {
      this.homesTimer = null;
      const next = this.core.flushHomes(Date.now());
      if (next !== null) this.scheduleHomes(next);
    }, ms);
  }

  /** Lobby DO가 상태를 다시 맞출 때 부른다 (RPC) */
  getCount(): { count: number; seq: number; staff: number } {
    return { count: this.core.count, seq: this.nextSeq(), staff: this.core.staffCount };
  }

  /** 47번: Worker의 /internal/kick → 이 채널·방에 있는 그 방문자들을 code로 내보낸다. 내보낸 수 (RPC) */
  expel(visitorIds: string[], code: number): number {
    const reason = code === CLOSE.BANNED ? "banned" : "kicked";
    let n = 0;
    for (const v of visitorIds) if (this.core.expel(v, code, reason)) n++;
    return n;
  }

  /** 11/26 점검 시작: Worker의 /internal/maint → 운영자가 아닌 모든 접속을 4013으로 정리한다. 정리한 수 (RPC) */
  expelForMaintenance(): number {
    return this.core.expelForMaintenance();
  }

  /** Worker의 /internal/me → 이 채널에 접속 중인 그 방문자들에게 "내 정보 새로 받기". 보낸 수 (RPC) */
  nudgeMe(visitorIds: string[]): number {
    let n = 0;
    for (const v of visitorIds) if (this.core.nudgeMe(v)) n++;
    return n;
  }

  /** 47번: Worker의 /internal/peer → sid의 방문자 (유저 신고 대상 확인, RPC) */
  peerAt(sid: number): { visitorId: string; name: string } | null {
    return this.core.peerAt(sid);
  }

  /** 친구 들고 남 (Lobby DO가 사람이 있는 채널마다 부른다): 접속 중인 그 친구들에게만 알린다 (RPC) */
  friendNotice(to: string[], key: string, name: string, on: boolean): number {
    return this.core.friendNotice(to, key, name, on);
  }

  /** 12/9 요트 초대 알림 (다른 채널 DO가 부른다): 이 채널에 접속 중인 to에게 yInvite. 보냈으면 true (RPC) */
  yachtInviteDeliver(to: string, msg: Extract<S2C, { t: "yInvite" }>): boolean {
    if (this.room !== null || typeof to !== "string" || !msg || msg.t !== "yInvite") return false;
    return this.core.yachtInviteDeliver(to, msg);
  }

  /** 친구 위치 (Worker의 /internal/where가 채널마다 묻는다). 이 채널 접속자 전부 — 웹 서버가 친구만 골라 낸다 */
  roster(): ReturnType<ChannelCore<WebSocket>["roster"]> {
    return this.core.roster();
  }

  /** Lobby DO → 같은 방문자가 claimedAt에 다른 채널에 들어갔다. 여기 자리(접속·유예 예약)를 4002로 정리한다 (RPC) */
  kick(visitorId: string, claimedAt: number): void {
    this.core.evict(visitorId, claimedAt);
  }

  /** 11/27 다른 채널 DO → 이 채널에서 이 방문자의 맵 (자리가 있거나 방금 나갔으면, 아니면 null) (RPC) */
  visitorMap(visitorId: string): MapId | null {
    return this.room === null ? this.core.visitorMap(visitorId) : null;
  }

  /**
   * 11/27 다른 채널에서 이 방문자의 맵: 로비가 등록해 둔 채널을 먼저, 등록이 없으면(로비가 다시 떴다·방금 나감) 사람이 있는 채널들에 묻는다.
   * 늦으면(KNOWN_TIMEOUT_MS) 모르는 것으로 — 그때는 새로 들어온 사람 규칙(캠핑장·바닷가는 정류장에서)
   */
  private async knownElsewhere(visitorId: string): Promise<MapId | null> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeout = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), KNOWN_TIMEOUT_MS)));
    const ask = async (): Promise<MapId | null> => {
      const lobby = lobbyStub(this.env);
      const reg = await lobby.channelOfVisitor(visitorId);
      const ids = typeof reg === "number" && reg !== this.channel ? [reg] : await lobby.liveChannels();
      const others = ids.filter((id) => id !== this.channel);
      const found = await Promise.all(others.map((id) => channelStub(this.env, id).visitorMap(visitorId).catch(() => null)));
      return found.find((m): m is MapId => m === "village" || m === "camp" || m === "sea") ?? null;
    };
    try {
      return await Promise.race([ask(), timeout]);
    } catch (e) {
      console.error("knownElsewhere failed", e);
      return null;
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  private async lobbyAdmits(visitorId: string): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeout = new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(true), ADMIT_TIMEOUT_MS)));
    try {
      const ask = lobbyStub(this.env).admit(visitorId, this.channel, this.core.count, this.nextSeq());
      return await Promise.race([ask, timeout]);
    } catch (e) {
      console.error("lobby admit failed — admitting", e);
      return true;
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    this.core.message(ws, message, Date.now());
  }

  // compatibility_date ≥ 2026-04-07이라 상대의 close 프레임에는 런타임이 자동으로 답한다(web_socket_auto_reply_to_close).
  webSocketClose(ws: WebSocket, code: number): void {
    this.core.disconnect(ws, code, Date.now());
  }

  webSocketError(ws: WebSocket): void {
    // 11/26 1011 = 접속 기록의 「오류」 (유예는 끊김과 같다)
    this.core.disconnect(ws, 1011, Date.now());
  }

  /** 재연결 유예 만료 + 유령 연결 정리 */
  alarm(): void {
    const now = Date.now();
    this.alarmAt = null;
    this.core.expire(now);
    this.core.goblinCheck(now); // 22번: 고블린 등장·사라짐
    this.core.raftCheck(now); // 11/27 좌대 입장권이 끝났으면 내려보낸다
    this.core.farmCheck(now); // 12/9 양식장 입장권도
    this.core.yachtCheck(now); // 12/10 요트 4시간 자동 귀항
    if (this.reapDueAt !== null && now >= this.reapDueAt) {
      this.reapDueAt = null;
      this.core.reap(now);
      // 어차피 깨어난 김에 인원을 push한다 → 로비의 5분 재확인이 이 채널을 건너뛴다(유휴 채널을 두 번 깨우지 않게)
      if (this.room === null || isHuntRoom(this.room)) this.reportNow();
    }
    this.scheduleAlarm();
  }

  /** 다음 알람 = min(가장 이른 유예 만료, 연결이 있으면 다음 유령 연결 확인) */
  private scheduleAlarm(): void {
    if (this.core.online === 0) this.reapDueAt = null;
    else this.reapDueAt ??= Date.now() + REAP_INTERVAL_MS;
    const expiry = this.core.nextExpiry();
    let at = expiry === null ? this.reapDueAt : this.reapDueAt === null ? expiry : Math.min(expiry, this.reapDueAt);
    // 22번 황금 고블린: 사람이 있으면 다음 등장 시각, 나와 있으면 사라질 시각에 깨운다
    const goblin = this.core.goblinDue();
    if (goblin !== null) at = at === null ? goblin : Math.min(at, goblin);
    // 11/27 좌대 입장권: 가장 이른 끝 + 여유에 깨워 내려보낸다
    const raft = this.core.raftDue();
    if (raft !== null) at = at === null ? raft : Math.min(at, raft);
    // 12/9 양식장 입장권도 (둘 중 이른 쪽)
    const farm = this.core.farmDue();
    if (farm !== null) at = at === null ? farm : Math.min(at, farm);
    // 12/10 요트 4시간 자동 귀항 (가장 이른 배)
    const yacht = this.core.yachtDue();
    if (yacht !== null) at = at === null ? yacht : Math.min(at, yacht);
    if (at === this.alarmAt) return;
    this.alarmAt = at;
    const op = at === null ? this.ctx.storage.deleteAlarm() : this.ctx.storage.setAlarm(at);
    op.catch((e) => console.error("channel alarm failed", e));
  }

  // ── 틱 루프 ──
  // 100ms 틱은 storage 알람이 아니라 setTimeout으로 돌린다.
  // - 알람은 호출마다 과금되는 storage 쓰기이고 정밀도도 거칠어 10Hz 루프에 맞지 않는다.
  // - 대기 중인 타이머는 DO를 깨어 있게 하지만, 루프는 "바뀐 사람"이 있을 때만 돌고 없으면 바로 멈춘다.
  //   즉 누군가 움직이는 동안에만 깨어 있고, 모두 멈추면 타이머가 사라져 hibernate된다(명세의 "alarm 해제"와 같은 효과).
  // - 다음 틱 시각을 누적해서 잡아 타이머 지연이 쌓이지 않게 한다(평균 10Hz 유지).

  private startTicking(): void {
    if (this.ticking) return;
    this.ticking = true;
    this.nextTickAt = Date.now() + TICK_MS;
    setTimeout(this.onTick, TICK_MS);
  }

  private readonly onTick = (): void => {
    const now = Date.now();
    if (!this.core.tick(now)) {
      this.ticking = false;
      this.core.reap(now); // 어차피 깨어 있는 김에 유령 연결을 정리한다(정리되면 유예 처리로 틱이 다시 돈다)
      // 곧 hibernate될 수 있다 → 위치 변화가 쌓였고 마지막 저장에서 충분히 지났으면 한 번 쓴다
      if (this.livePosDirty && now - this.liveSavedAt >= LIVE_POS_MIN_MS) this.saveLive();
      return;
    }
    if (this.livePosDirty && now - this.liveSavedAt >= LIVE_POS_MAX_MS) this.saveLive();
    this.nextTickAt += TICK_MS;
    if (this.nextTickAt <= now) this.nextTickAt = now + TICK_MS; // 크게 밀렸으면 따라잡지 말고 다시 맞춘다
    setTimeout(this.onTick, this.nextTickAt - now);
  };

  // ── 접속자 스냅샷 (재배포 대비) ──

  private scheduleLiveSave(): void {
    if (this.liveTimer !== null) return;
    this.liveTimer = setTimeout(() => {
      this.liveTimer = null;
      this.saveLive();
    }, LIVE_DEBOUNCE_MS);
  }

  /** 접속 중인 사람 전체를 키 하나에 쓴다. 아무도 없으면 지운다 */
  private saveLive(): void {
    if (this.liveTimer !== null) {
      clearTimeout(this.liveTimer);
      this.liveTimer = null;
    }
    this.livePosDirty = false;
    this.liveSavedAt = Date.now();
    const recs = this.core.liveRecords();
    try {
      if (recs.length > 0) this.ctx.storage.kv.put(LIVE_KEY, recs);
      else this.ctx.storage.kv.delete(LIVE_KEY);
    } catch (e) {
      console.error("live snapshot save failed", e);
    }
  }

  // ── 11/18 캠핑장 눈덩이 목록 저장 (모아 쓰기) ──

  private saveSnowStacks(): void {
    const list = this.snowStackPending;
    this.snowStackPending = null;
    if (list === null) return;
    try {
      this.ctx.storage.kv.put(SNOW_STACK_KEY, list);
    } catch (e) {
      console.error("snow stack save failed", e);
    }
  }

  // ── 최근 채팅 저장 ──

  private scheduleChatSave(map: MapId): void {
    if (this.chatTimers.has(map)) return;
    this.chatTimers.set(
      map,
      setTimeout(() => {
        this.chatTimers.delete(map);
        this.saveChats(map);
      }, CHAT_SAVE_MS),
    );
  }

  /** 그 맵의 최근 CHAT_STORE_MAX줄을 키 하나에 쓴다. 남은 줄이 없으면 지운다 */
  private saveChats(map: MapId): void {
    try {
      const lines = this.core.chatSnapshot(map, Date.now());
      if (lines.length > 0) this.ctx.storage.kv.put(CHAT_PREFIX + map, lines);
      else this.ctx.storage.kv.delete(CHAT_PREFIX + map);
    } catch (e) {
      console.error("chat log save failed", e);
    }
  }

  // ── 로비 보고 ──
  // 인원이 바뀌면 1초 뒤 한 번 보고한다(그 사이 변화는 합친다). 보고가 유실돼도 로비가 5분마다 다시 물어 본다.

  private scheduleReport(): void {
    if (this.reportTimer !== null) return;
    this.reportTimer = setTimeout(() => {
      this.reportTimer = null;
      this.reportNow();
    }, LOBBY_DEBOUNCE_MS);
  }

  private reportNow(): void {
    if (this.room !== null) {
      if (!isHuntRoom(this.room)) return;
      lobbyStub(this.env)
        .reportRoom(this.room, this.core.count, this.nextSeq())
        .catch((e) => console.error("lobby room report failed", e));
      return;
    }
    lobbyStub(this.env)
      .report(this.channel, this.core.count, this.nextSeq(), this.core.staffCount)
      .catch((e) => console.error("lobby report failed", e));
  }

  private nextSeq(): number {
    this.seq = Math.max(Date.now(), this.seq + 1);
    return this.seq;
  }
}

/** 12/10 개발용: 요트 자동 귀항 시간을 줄인다 (로컬 wrangler dev에서 --var DEV_HOOKS:1 --var YACHT_SAIL_LIMIT_SEC:360 — 안내는 그 1/6, 최대 5분). 운영엔 두지 않는다 */
function devYachtLimit(env: Env): { yachtLimitMs?: number; yachtWarnMs?: number } {
  const sec = Number(env.YACHT_SAIL_LIMIT_SEC);
  if (env.DEV_HOOKS !== "1" || !Number.isFinite(sec) || sec < 30) return {};
  const ms = Math.round(sec * 1000);
  return { yachtLimitMs: ms, yachtWarnMs: Math.min(5 * 60_000, Math.round(ms / 6)) };
}
