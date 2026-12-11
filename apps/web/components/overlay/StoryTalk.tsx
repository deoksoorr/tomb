"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { bridge } from "@/game/bridge";
import { npcPortraitUrl } from "@/game/world/forage/art";
import { api } from "@/lib/api";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { meStore, useMe } from "@/lib/hooks/useMe";
import { currentMapConcept } from "@/lib/mapConceptClient";
import { PRO_CPS, typed } from "@/lib/prologue";
import {
  pendingBeats,
  SPEAKER_NAME,
  STORY1_BEAT_LABEL,
  STORY1_BEATS,
  STORY1_BIT,
  STORY1_PAGES,
  STORY1_TITLE,
  STORY1_TITLE_NAME,
  seenHas,
  type Story1Beat,
  type StoryPage,
} from "@/lib/story1";
import { FIRST_STEPS } from "@/lib/retain";
import { onApiJson } from "@/lib/api";
import { setStoryCampLock, setStoryGuide, setStoryTalkHook } from "@/lib/storyHook";
import { CAMP_CAMPFIRES, CAMP_GRILLS, CAMP_SCOPES, SEA_BREAKWATER, SEA_PIER } from "@tomb/protocol";
import { clearPendingSeen, markPendingSeen, readPendingSeen } from "@/lib/storySeenMerge";
import { managerStage, managerTalk } from "@/lib/storyManager";
import {
  pageTaps,
  pendingStory,
  STORY_BEAT_LABEL,
  STORY_BEATS,
  STORY_CHS,
  STORY_PLACE,
  STORY_TITLE,
  STORY_TOWER_LV,
  STORY_CAMP_LOCK_MSG,
  STORY2_REWARD_NAME,
  STORY3_TITLE_NAME,
  STORY4_TITLE_NAME,
  storyClaimed,
  storyBit,
  storyActive,
  storyOpened,
  storyMustWait,
  storyOrder,
  storyPages,
  storyDone,
  storySeen,
  storySteps,
  storyChain,
  storyGuide,
  storyTodo,
  STORY_GRAN_REMIND,
  type StoryPlaceSet,
  type StoryBeat,
  type StoryCh,
  type StoryNpc,
  type StoryReadCh,
  type StoryStep,
  type StoryView,
} from "@/lib/story";
import type { StorySpeaker } from "@/lib/story1";
import type { Me } from "@/lib/types";
import { cx } from "../ui/cx";
import { InfoCard } from "../ui/InfoBlocks";
import ui from "../ui/ui.module.css";
import styles from "./StoryTalk.module.css";
import StoryCine, { type CineReq } from "./StoryCine";
import { StoryTodoLines } from "./StoryTodoLines";

/** 조건을 채운 뒤 대화 창을 띄우기까지 (낚시 끝 연출·앉는 동작이 먼저 보이게) */
const SHOW_DELAY_MS = 1_200;
/**
 * 12/3 창이 뜬 직후 이만큼은 누르기(click)를 받지 않는다: 폰 [상호작용]은 누르는 순간(pointerdown) 말을 걸어
 * 같은 탭의 click이 막 뜬 창 위에 떨어졌다 (첫 쪽 글자가 저절로 다 채워짐 — 마을 관리인 말 걸기). Enter·Space는 그대로
 */
const GHOST_TAP_MS = 400;

/** 묘비 얼굴 (픽셀 묘비 20×17) */
const GRAVE_FACE =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="17" shape-rendering="crispEdges"><rect width="20" height="17" fill="#3a2c20"/><rect x="6" y="3" width="8" height="12" fill="#8a8698"/><rect x="7" y="2" width="6" height="1" fill="#8a8698"/><rect x="8" y="6" width="4" height="1" fill="#5a5668"/><rect x="8" y="8" width="4" height="1" fill="#5a5668"/><rect x="4" y="15" width="12" height="2" fill="#4a6a3a"/></svg>`,
  );

type Show = {
  pages: StoryPage[];
  replay: boolean;
  /** 12/9 마지막 쪽 아래 남기는 「할 일: …」 (그 장을 하는 중일 때) */
  todo?: string[];
  /** 옛 계정 도감 읽기: 끝까지 넘기면 그 장 보상 받기 */
  claim?: StoryReadCh;
  /** 12/4 2·3·4장은 장면(영상)으로 (components/overlay/StoryCine) — 그림을 못 불러오면 pages 대화 창으로 */
  cine?: CineReq;
};
/** 보여 줄 장면 하나 (1장 = lib/story1, 2·3·4장 = lib/story) */
type Next = { ch: 1; beat: Story1Beat } | { ch: StoryCh; beat: StoryBeat };

/** 2·3·4장 진행을 다시 읽을 행동 (응답 뒤 GET /api/me/story — 그 장을 하는 중일 때만) */
const STORY_PATHS: Readonly<Record<StoryCh, readonly string[]>> = {
  2: ["/api/forage/fish/reel"],
  3: ["/api/cook/make", "/api/camp/bbq", "/api/rpg/run/finish"],
  4: ["/api/rpg/run/finish", "/api/chairman/finish"],
};

/** 12/9 이야기 할 일 장소 (맵 위 방향 화살표 — game/story/StoryGuide): 2장 낚시(선착장·방파제 가운데) · 3장 모닥불·그릴·망원경 */
const STORY_PLACES: StoryPlaceSet = {
  fish: [
    { x: SEA_PIER.x + SEA_PIER.w / 2, y: 620 },
    { x: SEA_BREAKWATER.x + SEA_BREAKWATER.w / 2, y: 580 },
  ],
  fire: CAMP_CAMPFIRES.map((f) => ({ x: f.x, y: f.y })),
  grill: CAMP_GRILLS.map((g) => ({ x: g.x, y: g.y + 14 })),
  scope: CAMP_SCOPES.map((c) => ({ x: c.x, y: c.y })),
};

/** 옛 계정 도감 읽기 보상 이름 */
export const STORY_REWARD_TEXT: Readonly<Record<StoryReadCh, string>> = {
  1: `칭호 「${STORY1_TITLE_NAME}」`,
  2: `꾸미기 「${STORY2_REWARD_NAME}」 (선물함)`,
  3: `칭호 「${STORY3_TITLE_NAME}」`,
  4: `칭호 「${STORY4_TITLE_NAME}」`,
};

/** 내 정보 사본에 2·3·4장 본 장면 표시 */
function withStorySeen(v: StoryView, ch: StoryCh, bits: number): StoryView {
  const seen = [...v.seen] as [number, number, number];
  seen[ch - 2] |= bits;
  return { ...v, seen };
}

/** 1장 장면 조건에 쓰는 내 정보 (Me → lib/story1 Story1State) */
function stateOf(me: Me, nearGrave: boolean) {
  return {
    fresh: !!me.prologueSeen,
    tutorialDone: me.tutorialDone,
    seen: me.story1?.seen ?? 0,
    done: !!me.story1?.done,
    mask: me.retain?.first?.mask ?? 0,
    nearGrave,
  };
}

/** 도감 읽기 쪽 (그 장 전부 — 2·3·4장은 lib/story, 1장은 lib/story1) */
function allPages(ch: StoryReadCh): StoryPage[] {
  if (ch === 1) return STORY1_BEATS.flatMap((b) => STORY1_PAGES[b]);
  return storyOrder(ch).flatMap((b) => storyPages(ch, b, null));
}

/**
 * 12/2 이야기 대화 창 (1장 lib/story1 · 12/3 2·3·4장 lib/story). 새 계정(프롤로그를 본 계정)만 장면이 저절로 뜬다.
 * 장면은 계정마다 한 번: 띄우는 순간 서버에 표시(POST /api/me/story)하고 내 정보 사본도 바로 바꾼다.
 * active = 지금 띄워도 되는 때 (마을·바닷가·캠핑장 화면, 프롤로그·첫 방문 안내가 없을 때 — GameShell). 도감 [이야기]의 읽기는 bridge story:replay
 * 옛 계정은 장면·잠금이 없고, 도감에서 장을 끝까지 읽으면 그 장 보상을 한 번 받는다
 */
export default function StoryTalk({ active, onBusy }: { active: boolean; /** 12/10 QA: 대화 창이 떠 있거나 곧 뜰 차례 (GameShell intro:on — 맵 이름 카드가 기다린다) */ onBusy?: (on: boolean) => void }) {
  const { me } = useMe();
  const [pc] = useState(() => typeof window !== "undefined" && window.innerWidth >= 700);
  const [show, setShow] = useState<Show | null>(null);
  const [page, setPage] = useState(0);
  const [n, setN] = useState(0);
  const [taps, setTaps] = useState(0);
  const [nearGrave, setNearGrave] = useState(false);
  const mgrFace = useBridgeValue("story:face")?.url ?? null;
  const startRef = useRef(0);
  // 12/3 2·3·4장: 지금 맵 · 이번 접속에 말 건 이야기 NPC · 다른 사람 얼굴 (필요할 때 game/story/storyFaces를 불러 굽는다)
  const map = useBridgeValue("map:changed")?.map ?? null;
  const [talked, setTalked] = useState<ReadonlySet<StoryNpc>>(() => new Set());
  const [faces, setFaces] = useState<Partial<Record<StorySpeaker, string | null>>>({});
  const lunchRef = useRef(false);
  /** 12/9 다음 장면은 기다리지 않고 바로 (순이 할머니에게 말 건 뒤 도시락 장면 — 할 일을 다 하고 말 걸면 그 자리에서 이어진다) */
  const instantRef = useRef(false);
  /** 지금 맵·말 건 NPC (장면을 띄우는 순간 읽는다) */
  const envRef = useRef<{ map: string | null; talked: ReadonlySet<StoryNpc> }>({ map, talked });
  useLayoutEffect(() => {
    envRef.current = { map, talked };
  }, [map, talked]);
  const shownAt = useRef(0);
  const fresh = !!me?.prologueSeen;

  // 묘역 언덕: 묘비 가까이 처음 간 때 (이번 접속 안에서)
  useBridgeEvent("grave:near", (p) => {
    if (p) setNearGrave(true);
  });

  useEffect(() => {
    if (!bridge.last("story:face")?.url) bridge.emit("story:faceReq");
  }, [show]);

  // 지금 볼 장면 (안 본 것만 — 새 계정만)
  const pending = useMemo(() => (me ? pendingBeats(stateOf(me, nearGrave)) : []), [me, nearGrave]);
  const pending2 = useMemo(() => (me?.story && me.prologueSeen ? pendingStory(me.story, { map, talked }) : []), [me, map, talked]);
  const nextOne: Next | undefined = pending.length ? { ch: 1, beat: pending[0] } : pending2[0];
  const nextKey = nextOne ? `${nextOne.ch}:${nextOne.beat}` : "";
  const next = active && !show ? nextKey : "";
  // 12/10 QA: 떠 있거나 SHOW_DELAY_MS 뒤에 뜰 차례면 「안내 중」 (첫 접속 맵 이름 카드가 대화 뒤에 뜨게)
  useEffect(() => {
    onBusy?.(!!show || !!next);
  }, [show, next, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);
  useEffect(() => {
    if (!next) return;
    let t = 0;
    const tryShow = () => {
      // 다른 창(새 이웃 꾸러미·도감 등 모달)이 떠 있으면 닫힐 때까지 기다린다 — 모달이 맨 위라 대화 창이 가려진다.
      // 12/3 캠핑장 NPC 말 상자(처음 도착 인사 등 camp:talk)가 떠 있어도 기다린다 (두 창이 겹쳤다)
      // 12/3 눈싸움 경기 중(선수)·준비 확인 중에도 기다린다 (대화 창이 키를 막아 경기가 멈췄다)
      if (
        storyMustWait({
          dialogOpen: !!document.querySelector("dialog[open]"),
          campTalk: !!bridge.last("camp:talk"),
          fighter: !!bridge.last("arena:hud")?.fighter,
          arenaCheck: !!bridge.last("arena:check"),
        })
      ) {
        t = window.setTimeout(tryShow, 700);
        return;
      }
      const cur = meStore.getSnapshot().me;
      const [c, b] = next.split(":");
      const nx = (c === "1" ? { ch: 1, beat: b } : { ch: Number(c), beat: b }) as Next;
      if (!cur) return;
      setPage(0);
      setN(0);
      setTaps(0);
      // 한 번만: 띄우는 순간 표시 (서버 실패해도 이번 접속엔 다시 안 뜬다 — 다음 접속에 한 번 더 뜰 수는 있다)
      // 12/3 이 기기에도 적어 둔다 → 서버 표시 전에 새로고침해도·늦은 /api/me가 와도 다시 안 뜬다 (서버가 받으면 지운다 — lib/storySeenMerge)
      if (nx.ch === 1) {
        const bit = STORY1_BIT[nx.beat];
        markPendingSeen(cur.accountId, 1, bit);
        meStore.set({ ...cur, story1: { seen: (cur.story1?.seen ?? 0) | bit, done: !!cur.story1?.done } });
        api
          .seeStory1(nx.beat)
          .then(() => clearPendingSeen(cur.accountId, 1, bit))
          .catch(() => {
            // 이 기기에 남겨 두고 다음 접속 때 다시 보낸다
          });
        setShow({ pages: [...STORY1_PAGES[nx.beat]], replay: false });
        return;
      }
      if (!cur.story) return;
      // 12/9 같은 장의 이어진 장면은 한 번에 (2장 고기 → 끝 장면: 창을 닫았다 다시 열지 않고 같은 연출 안에서 바로)
      const ch = nx.ch;
      const env = envRef.current;
      const beats = storyChain(cur.story, ch, nx.beat, env);
      let bits = 0;
      for (const b of beats) {
        const bit = storyBit(ch, b);
        bits |= bit;
        markPendingSeen(cur.accountId, ch, bit);
        api
          .seeStory(ch, b)
          .then(() => clearPendingSeen(cur.accountId, ch, bit))
          .catch(() => {
            // 이 기기에 남겨 두고 다음 접속 때 다시 보낸다
          });
      }
      const after = withStorySeen(cur.story, ch, bits);
      meStore.set({ ...cur, story: after });
      const todo = storyTodo(after, ch, env.map);
      setShow({
        pages: beats.flatMap((b) => storyPages(ch, b, { rec: cur.story!.p })),
        replay: false,
        cine: { ch, beats, live: { rec: cur.story.p }, ...(todo.length ? { todo } : {}) },
        ...(todo.length ? { todo } : {}),
      });
    };
    t = window.setTimeout(tryShow, instantRef.current ? 0 : SHOW_DELAY_MS);
    instantRef.current = false;
    return () => window.clearTimeout(t);
  }, [next]);

  // 12/3 지난 접속에 띄웠는데 서버 표시가 끊긴 장면 (새로고침 등) → 계정마다 한 번 다시 보낸다 (화면 사본에는 useMe가 이미 합쳐 둔다)
  const acct = me?.accountId ?? null;
  const resent = useRef<string | null>(null);
  useEffect(() => {
    if (!acct || resent.current === acct) return;
    resent.current = acct;
    const left = readPendingSeen(acct);
    STORY1_BEATS.forEach((b) => {
      const bit = STORY1_BIT[b];
      if (left.s1 & bit) void api.seeStory1(b).then(() => clearPendingSeen(acct, 1, bit)).catch(() => undefined);
    });
    for (const ch of STORY_CHS) {
      for (const b of STORY_BEATS[ch] as readonly StoryBeat[]) {
        const bit = storyBit(ch, b);
        if (left.s[ch - 2] & bit) void api.seeStory(ch, b).then(() => clearPendingSeen(acct, ch, bit)).catch(() => undefined);
      }
    }
  }, [acct]);

  // 도감 [이야기] 읽기: 새 계정은 본 장면만 (끝낸 장은 전부), 옛 계정은 그 장 전부 + 끝까지 넘기면 보상 한 번
  useBridgeEvent("story:replay", (p) => {
    const cur = meStore.getSnapshot().me;
    if (!cur) return;
    const ch: StoryReadCh = p?.ch ?? 1;
    setPage(0);
    setN(0);
    setTaps(0);
    if (!cur.prologueSeen) {
      const claimed = cur.story ? storyClaimed(cur.story, ch) : false;
      if (!claimed)
        api.storyRead(ch).catch(() => {
          // 읽기 시작을 못 남기면 끝에서 못 받을 뿐이다 (다시 읽으면 된다)
        });
      const pages = allPages(ch);
      setShow({ pages, replay: true, ...(claimed ? {} : { claim: ch }), ...(ch !== 1 ? { cine: { ch, beats: [...storyOrder(ch)], live: null } } : {}) });
      return;
    }
    if (ch !== 1) {
      const v = cur.story;
      if (!v) return;
      const done = storyDone(v.p, ch);
      const beats = storyOrder(ch).filter((b) => done || storySeen(v, ch, b));
      if (!beats.length) return;
      const pages = beats.flatMap((b) => storyPages(ch, b, null));
      setShow({ pages, replay: true, cine: { ch, beats, live: null } });
      return;
    }
    const seen = cur.story1?.seen ?? 0;
    const beats = STORY1_BEATS.filter((b) => seenHas(seen, b) || (cur.story1?.done && seen === 0));
    if (!beats.length) return;
    setShow({ pages: beats.flatMap((b) => STORY1_PAGES[b]), replay: true });
  });

  // 12/3 광장 마을 관리인에게 말 걸기 (game/world/ManagerView): 이야기 진행에 맞는 한마디 — 다시 읽기처럼 표시·보상 없이 보여 주기만.
  // 다른 장면이 떠 있으면 그 장면이 먼저다 (말 걸기는 무시)
  const mgrLast = useRef(-1);
  useBridgeEvent("story:manager", () => {
    const cur = meStore.getSnapshot().me;
    if (!cur || show) return;
    const t = managerTalk(managerStage(!!cur.prologueSeen, !!cur.story1?.done, cur.story?.p), Math.random(), mgrLast.current);
    mgrLast.current = t.index;
    setPage(0);
    setN(0);
    setTaps(0);
    setShow({ pages: t.pages, replay: true });
  });

  // 12/3 2장·3장 시작: 달물결 포구·언젠가 캠핑장에 들어오면 (새 계정만, 처음 한 번 — 이미 시작했으면 안 보낸다)
  const opening = useRef(new Set<number>());
  useEffect(() => {
    const ch = map === "sea" ? 2 : map === "camp" ? 3 : 0;
    const v = me?.story;
    if (!ch || !v || !fresh || storyOpened(v.p, ch) || opening.current.has(ch)) return;
    opening.current.add(ch);
    api
      .storyOpen(ch)
      .then((r) => meStore.set(r.me))
      .catch(() => opening.current.delete(ch));
  }, [map, me, fresh]);

  // 12/9 이야기 안내 (맵 위 「!」·방향 화살표·할매 제자리 서기·작은 지도 — game/story/StoryGuide): 새 계정, 그 장을 하는 동안만
  const story = me?.story;
  useEffect(() => {
    setStoryGuide(fresh && story ? storyGuide(story, map, STORY_PLACES) : null);
  }, [fresh, story, map]);
  useEffect(() => () => setStoryGuide(null), []);

  // 12/9 2장 바지락 단계를 없앴다: 낚시는 했는데 바지락을 기다리던 옛 진행은 한 번 마무리 (op clams — 끝 장면·목걸이로 이어진다)
  const legacyRef = useRef(false);
  const legacy2 = fresh && !!story && storyActive(story.p, 2) && !!story.p.s2f;
  useEffect(() => {
    if (!legacy2 || legacyRef.current) return;
    legacyRef.current = true;
    api
      .storyDo("clams")
      .then((r) => meStore.set(r.me))
      .catch(() => {
        legacyRef.current = false;
      });
  }, [legacy2]);

  // 12/3 캠핑장 잠금 안내 (새 계정, 2장 끝나기 전 — 정류장·친구한테 가기가 lib/storyHook으로 묻는다). 2장을 끝내면 새 입장 토큰(캠핑장 허락)으로 다시 접속
  const s2d = !!me?.story?.p.s2d;
  const lockOn = fresh && !!me?.story && !s2d;
  useEffect(() => {
    setStoryCampLock(lockOn ? STORY_CAMP_LOCK_MSG : null);
    return () => setStoryCampLock(null);
  }, [lockOn]);
  const wasLocked = useRef(false);
  useEffect(() => {
    if (lockOn) wasLocked.current = true;
    else if (wasLocked.current && s2d) {
      wasLocked.current = false;
      bridge.emit("net:reconnect");
    }
  }, [lockOn, s2d]);

  // 12/3 이야기 NPC 말 걸기 (맵 장면이 먼저 묻는다 — lib/storyHook): 조개 할매 첫 만남 · 언젠가 씨 첫 만남 · 순이 할머니 도시락 (새 계정만)
  useEffect(() => {
    setStoryTalkHook((npc) => {
      const cur = meStore.getSnapshot().me;
      const v = cur?.story;
      if (!v || !cur?.prologueSeen) return false;
      if ((npc === "clamgran" && storyActive(v.p, 2) && !storySeen(v, 2, "meet")) || (npc === "keeper" && storyActive(v.p, 3) && !storySeen(v, 3, "start"))) {
        instantRef.current = true;
        setTalked((s) => new Set([...s, npc]));
        return true;
      }
      // 12/9 첫 만남 뒤 다시 말 걸면: 지금 할 일을 다시 말해 준다 (대사를 외우지 않아도 되게)
      if (npc === "clamgran" && storyActive(v.p, 2) && !v.p.s2f) {
        setShow((sh) => sh ?? { pages: [...STORY_GRAN_REMIND], replay: true, todo: storyTodo(v, 2, "sea") });
        setPage(0);
        setN(0);
        setTaps(0);
        return true;
      }
      if (npc === "suni" && storyActive(v.p, 3) && v.p.s3c && v.p.s3b && v.p.s3s) {
        if (!lunchRef.current) {
          lunchRef.current = true;
          instantRef.current = true;
          api
            .storyDo("lunch")
            .then((r) => meStore.set(r.me))
            .catch(() => undefined)
            .finally(() => {
              lunchRef.current = false;
            });
        }
        return true;
      }
      return false;
    });
    return () => setStoryTalkHook(null);
  }, []);

  // 12/3 행동 뒤 진행 다시 읽기 (그 장을 하는 중이고 그 장 행동일 때만 — 몰아서 한 번)
  useEffect(() => {
    let t = 0;
    const off = onApiJson((path, body, init) => {
      const cur = meStore.getSnapshot().me;
      const v = cur?.story;
      if (!v || !cur?.prologueSeen) return;
      // 4장 시작: 사냥터 입장(GET /api/rpg)에서 서버가 Lv.50이면 연다 → 아직 안 열린 것으로 알고 있으면 다시 읽는다
      const lv = (body as { character?: { level?: number } } | null)?.character?.level ?? 0;
      const want4 = path === "/api/rpg" && !storyOpened(v.p, 4) && lv >= STORY_TOWER_LV;
      if (!want4) {
        if ((init?.method ?? "GET") !== "POST") return;
        if (!STORY_CHS.some((ch) => storyActive(v.p, ch) && STORY_PATHS[ch].some((x) => path.startsWith(x)))) return;
      }
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        api
          .storyMe()
          .then((r) => meStore.set(r.me))
          .catch(() => undefined);
      }, 600);
    });
    return () => {
      off();
      window.clearTimeout(t);
    };
  }, []);

  // 12/3 얼굴 (관리인·묘비·수집가 말고는 픽셀 그림에서 굽는다 — 처음 필요할 때 한 번)
  const whoNow = show?.pages[page]?.who;
  useEffect(() => {
    if (!whoNow || whoNow === "grave" || whoNow === "collector" || faces[whoNow] !== undefined) return;
    if (whoNow === "manager" && mgrFace) return;
    let live = true;
    void import("@/game/story/storyFaces").then(({ storyFaceUrl }) => {
      if (live) setFaces((f) => ({ ...f, [whoNow]: storyFaceUrl(whoNow, currentMapConcept()) }));
    });
    return () => {
      live = false;
    };
  }, [whoNow, faces, mgrFace]);

  // 다른 창(모달)이 위에 뜨면 잠깐 숨었다가 닫히면 이어서 (새 이웃 꾸러미처럼 늦게 저절로 열리는 창에 가려지지 않게)
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    // 12/4 장면(영상)은 가려짐을 보지 않는다 (장면 겹 자체가 모달 dialog)
    if (!show || show.cine) return;
    // 12/3 눈싸움 경기 중(선수)·준비 확인 중에도 숨었다가 끝나면 이어서 (말 상자가 키·화면을 막았다)
    const check = () => setCovered(!!document.querySelector("dialog[open]") || !!bridge.last("arena:hud")?.fighter || !!bridge.last("arena:check"));
    check();
    const iv = window.setInterval(check, 400);
    return () => window.clearInterval(iv);
  }, [show]);

  // 창이 뜬(다시 보인) 때 — 같은 탭의 따라오는 click을 거른다 (GHOST_TAP_MS)
  const visible = !!show && !covered;
  useLayoutEffect(() => {
    if (visible) shownAt.current = performance.now();
  }, [visible, show]);

  // 타자기
  const cur = show?.pages[page];
  const len = cur ? cur.lines.reduce((k, l) => k + [...l].length, 0) : 0;
  useEffect(() => {
    if (!cur || covered || show?.cine) return;
    startRef.current = performance.now() - (n / PRO_CPS) * 1000;
    let raf = 0;
    const tick = () => {
      const k = Math.floor(((performance.now() - startRef.current) / 1000) * PRO_CPS);
      setN(Math.min(len, k));
      if (k < len) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // n은 시작 자리만 (가렸다 다시 보일 때 이어서)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, len, covered]);

  /** 창 닫기 (done = 끝까지 넘김 — Esc는 false) */
  function close(done: boolean) {
    const sh = show;
    setShow(null);
    if (!sh) return;
    if (sh.claim && done) {
      const ch = sh.claim;
      api
        .storyClaim(ch)
        .then((r) => {
          meStore.set(r.me);
          bridge.emit("toast", { message: `${STORY_REWARD_TEXT[ch]}을 받았어요.` });
        })
        .catch(() => undefined);
    }
  }

  function advance() {
    if (!show || !cur) return;
    if (n < len) {
      // 글자 먼저 다 채우기
      startRef.current = -1e9;
      setN(len);
      return;
    }
    // 눌러서 하는 쪽 (바지락 캐기): 정해진 만큼 눌러야 다음 (12/4 도감 다시 읽기도 처음처럼 눌러서)
    if (taps + 1 < pageTaps(cur)) {
      setTaps(taps + 1);
      return;
    }
    setTaps(0);
    if (page + 1 < show.pages.length) {
      setPage(page + 1);
      setN(0);
    } else close(true);
  }

  /** 누르기(탭·클릭) — 창이 막 떴을 때 따라온 click은 버린다 */
  function tapAdvance() {
    if (performance.now() - shownAt.current < GHOST_TAP_MS) return;
    advance();
  }

  /**
   * 바깥 겹 누르기: 12/3 겹 아래에 깔린 또렷한 HUD 칩([data-undim] — 모닥불 나눠먹기 [먹기])의 버튼 자리를 누른 것이면 그 버튼을 대신 누른다
   * (겹이 화면 전체를 덮어 칩을 못 눌렀다). 그 밖은 다음 쪽
   */
  function onLayerClick(e: MouseEvent) {
    const btn = document
      .elementsFromPoint(e.clientX, e.clientY)
      .map((el) => el.closest<HTMLButtonElement>("[data-undim] button"))
      .find((b): b is HTMLButtonElement => !!b && !b.disabled);
    if (btn) {
      btn.click();
      return;
    }
    tapAdvance();
  }

  // Enter·Space = 다음, Esc = 닫기 (떠 있을 때만 — 채팅창 Enter보다 먼저 받는다)
  useEffect(() => {
    if (!show || covered || show.cine) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        advance();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close(false);
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  });

  // 12/4 2·3·4장 장면(영상): 끝나면(건너뛰기 포함) 대화 창을 끝까지 넘긴 것과 같다 (바지락·물때 되돌리기·도감 읽고 받기)
  if (show?.cine)
    return (
      <StoryCine
        key={`${show.cine.ch}:${show.cine.beats.join(",")}`}
        req={show.cine}
        onDone={(done) => close(done)}
        onFail={() => setShow((sh) => (sh ? { ...sh, cine: undefined } : sh))}
      />
    );
  if (!show || !cur || covered) return null;
  // 자막 쪽 (검은 화면 가운데 큰 글씨 — 「한 시간 뒤…」)
  if (cur.caption)
    return (
      <div className={styles.caption} data-pc={pc ? "" : undefined} data-story-talk="" onClick={onLayerClick} role="presentation">
        <p aria-live="polite">{cur.caption}</p>
        <span className={styles.captionHint}>{pc ? "클릭·Enter로 계속" : "눌러서 계속"}</span>
      </div>
    );
  const face =
    cur.who === "grave" ? GRAVE_FACE : cur.who === "collector" ? npcPortraitUrl("collector", 2, currentMapConcept()) : cur.who === "manager" ? (mgrFace ?? faces.manager ?? null) : (faces[cur.who] ?? null);
  const last = page + 1 >= show.pages.length;
  const tapping = pageTaps(cur) > 0 && n >= len;
  return (
    <div className={styles.layer} data-pc={pc ? "" : undefined} data-story-talk="" onClick={onLayerClick} role="presentation">
      <section className={styles.talk} aria-label={`${SPEAKER_NAME[cur.who]}의 말`} aria-live="polite">
        {face ? (
          // 얼굴은 월드가 구운 data URL (next/image 최적화 대상 아님)
          // eslint-disable-next-line @next/next/no-img-element
          <img className={styles.face} src={face} alt="" width={20} height={17} />
        ) : (
          <span className={styles.face} />
        )}
        <div className={styles.body}>
          <span className={styles.name} data-who={cur.who}>
            {SPEAKER_NAME[cur.who]}
          </span>
          <p className={styles.line} data-who={cur.who}>
            {typed(cur.lines, n)}
          </p>
          {cur.title && n >= len && <span className={styles.title}>칭호 「{STORY1_TITLE_NAME}」 획득</span>}
          {cur.reward && n >= len && <span className={styles.title}>{cur.reward}</span>}
          {last && n >= len && !!show.todo?.length && <StoryTodoLines todo={show.todo} />}
          <div className={styles.foot}>
            <span className={styles.page}>{show.pages.length > 1 ? `${page + 1}/${show.pages.length}` : ""}</span>
            <button
              type="button"
              className={cx(ui.button, ui.primary, styles.next)}
              onClick={(e) => {
                e.stopPropagation();
                tapAdvance();
              }}
            >
              {tapping ? `호미질 ${taps}/${cur.tap}` : last && n >= len ? "닫기" : "다음 ▸"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/** 옛 계정 칸 아래: 읽고 받기 안내 · 받음 표시 */
function ClaimHint({ ch }: { ch: StoryReadCh }) {
  const { me } = useMe();
  const got = me?.story ? storyClaimed(me.story, ch) : false;
  return <p className={ui.hint}>{got ? `받았어요: ${STORY_REWARD_TEXT[ch]}` : `끝까지 읽으면 ${STORY_REWARD_TEXT[ch]}을 받아요 (한 번).`}</p>;
}

function readButton(ch: StoryReadCh, label: string, disabled: boolean, onClose: () => void) {
  return (
    <button
      type="button"
      className={cx(ui.button, ui.primary)}
      disabled={disabled}
      onClick={() => {
        onClose();
        bridge.emit("story:replay", { ch });
      }}
    >
      {label}
    </button>
  );
}

/**
 * 12/2 도감 [이야기] 탭의 1장 칸. 새 계정: 완료 여부 · 본 장면 · [다시 읽기] (본 장면만).
 * 12/3 옛 계정(프롤로그 없음): [읽기] — 끝까지 넘기면 칭호 「출근 첫날부터 퇴근함」 한 번 (옛 계정 자동 지급은 없앴다)
 */
export function Story1Card({ onClose }: { onClose: () => void }) {
  const { me } = useMe();
  const fresh = !!me?.prologueSeen;
  const done = !!me?.story1?.done;
  const seen = me?.story1?.seen ?? 0;
  const mask = me?.retain?.first?.mask ?? 0;
  const stepsDone = FIRST_STEPS.filter((s) => (mask & s.bit) !== 0).length;
  const readable = STORY1_BEATS.filter((b) => seenHas(seen, b) || (done && seen === 0));
  if (!fresh)
    return (
      <InfoCard title={STORY1_TITLE} aside="읽기">
        <p className={ui.hint}>마을 관리인의 입주 교육 이야기예요.</p>
        <ClaimHint ch={1} />
        {readButton(1, "1장 읽기", false, onClose)}
      </InfoCard>
    );
  return (
    <InfoCard title={STORY1_TITLE} aside={done ? "완료" : `진행 중 ${stepsDone}/${FIRST_STEPS.length}`}>
      <p className={ui.hint}>
        첫 걸음 미션을 끝내면 칭호 「{STORY1_TITLE_NAME}」을 받아요.
      </p>
      <p className={ui.hint}>{readable.length ? `읽은 장면: ${readable.map((b) => STORY1_BEAT_LABEL[b]).join(" · ")}` : "아직 읽은 장면이 없어요."}</p>
      {readButton(1, "1장 다시 읽기", !readable.length, onClose)}
    </InfoCard>
  );
}

const STORY_HOW: Readonly<Record<StoryCh, string>> = {
  2: "달물결 포구에 처음 가면 시작해요.",
  3: "2장을 끝내고 캠핑장에 가면 시작해요.",
  4: `사냥터 Lv.${STORY_TOWER_LV}이 되면 시작해요.`,
};

/** 12/3 도감 [이야기] 2·3·4장 칸: 새 계정 = 진행 · 본 장면 · 다시 읽기, 옛 계정 = 읽기 + 끝까지 읽으면 보상 한 번 */
export function StoryChapterCard({ ch, onClose }: { ch: StoryCh; onClose: () => void }) {
  const { me } = useMe();
  const v = me?.story;
  const fresh = !!me?.prologueSeen;
  if (!v) return null;
  if (!fresh)
    return (
      <InfoCard title={STORY_TITLE[ch]} aside="읽기">
        <p className={ui.hint}>{STORY_PLACE[ch]} 이야기예요.</p>
        <ClaimHint ch={ch} />
        {readButton(ch, `${ch}장 읽기`, false, onClose)}
      </InfoCard>
    );
  const done = storyDone(v.p, ch);
  const opened = storyOpened(v.p, ch);
  const beats = storyOrder(ch).filter((b) => done || storySeen(v, ch, b));
  const labels = STORY_BEAT_LABEL[ch] as Readonly<Record<string, string>>;
  return (
    <InfoCard title={STORY_TITLE[ch]} aside={done ? "완료" : opened ? "진행 중" : "아직"}>
      <p className={ui.hint}>{STORY_HOW[ch]}</p>
      {opened && <p className={ui.hint}>{beats.length ? `읽은 장면: ${beats.map((b) => labels[b]).join(" · ")}` : "아직 읽은 장면이 없어요."}</p>}
      {readButton(ch, `${ch}장 다시 읽기`, !beats.length, onClose)}
    </InfoCard>
  );
}

/** 12/9 이야기 할 일 목록 (✓ 했음 · ▸ 지금 할 것 · 진행 · 어디서) — 오늘 미션 창 맨 위 카드와 데스크톱 이야기 칩 펼침이 같이 쓴다 */
export function StoryStepList({ ch, steps }: { ch: StoryCh; steps: readonly StoryStep[] }) {
  // 지금 할 것: 2·4장은 차례대로 다음 하나, 3장은 남은 셋 (다 했으면 순이 할머니)
  const left = steps.filter((x) => !x.done);
  const now = new Set(ch === 3 ? (left.length > 1 ? left.filter((x) => x !== steps[3]) : left) : left.slice(0, 1));
  return (
    <ul className={styles.steps}>
      {steps.map((st) => (
        <li key={st.label} data-done={st.done ? "" : undefined} data-now={now.has(st) ? "" : undefined}>
          {st.done ? "✓ " : now.has(st) ? "▸ " : "· "}
          {st.label}
          {st.prog && <span className={styles.stepProg}>{st.prog}</span>}
          {st.where && <span className={styles.stepWhere}>{st.where}</span>}
        </li>
      ))}
    </ul>
  );
}

/** 지금 하고 있는 이야기 장들의 할 일 (새 계정만) */
export function useStorySteps(): { ch: StoryCh; steps: StoryStep[] }[] {
  const { me } = useMe();
  const map = useBridgeValue("map:changed")?.map ?? null;
  const v = me?.story;
  if (!v || !me?.prologueSeen) return [];
  return STORY_CHS.map((ch) => storySteps(v, ch, map)).filter((x): x is NonNullable<typeof x> => !!x);
}

/** 12/3 오늘 미션 창 맨 위: 하고 있는 이야기 장의 할 것 (새 계정만 — 새 떠 있는 칸 없이 있는 창 안에). 12/9 할 일마다 어디서 하는지 */
export function StoryTodoCard() {
  const list = useStorySteps();
  if (!list.length) return null;
  return (
    <>
      {list.map(({ ch, steps }) => (
        <InfoCard key={ch} title={`이야기 ${STORY_TITLE[ch]}`} aside={`${steps.filter((x) => x.done).length}/${steps.length}`}>
          <StoryStepList ch={ch} steps={steps} />
        </InfoCard>
      ))}
    </>
  );
}
