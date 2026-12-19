"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { DINGHY_NO_INVITE, DINGHY_STAY_ADD_MS, YACHT_BACK_SOON_CAPTAIN, YACHT_BACK_SOON_GUEST, YACHT_STAY_ADD_MS, YACHT_STAY_BTN, type Sid } from "@tomb/protocol";
import { bridge, type YachtChipState } from "@/game/bridge";
import { isTouchUi } from "@/game/input/keyHint";
import { errorMessage } from "@/lib/api";
import type { FriendEntry } from "@/lib/friendTypes";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { friendsApi, isOnline } from "@/lib/hooks/useFriends";
import { showToast } from "@/lib/hooks/useToasts";
import hc from "../overlay/HudChips.module.css";
import { TopLeftItem, TopLeftPop, useTopLeftOn, useTopPop } from "../overlay/TopLeftCluster";
import { OPEN_SEA_SPOT_TEXT, openSeaSpotOf } from "@/lib/yacht/openSeaGuide";
import { yachtInviteLabel } from "../sea/yachtDock";
import { YACHT_FISH_TIP, yachtFishTipOnce } from "@/game/sea/yacht/yachtFishSeat";
import { useMe } from "@/lib/hooks/useMe";
import { cx } from "../ui/cx";
import styles from "./YachtChip.module.css";

// 12/9 요트 1차 배 위 칩 (폰 최소 UI — 칩 하나 [달물결호 2/3], 누르면 펼침). 장면(game/sea/yacht/SeaYachtDeck)이 yacht:state로 알린다.
//  - 선장: [초대] → 접속 중인 친구 목록 → 누르면 초대 (인원이 차면 잠금) · [꾸미기] (갑판 배치 — yacht:deck:open) · 탑승자 [내려 주기] · [내리기] (내리면 손님 모두 부잔교로)
//  - 손님: [내리기] (정박 중에만 — 2차 출항 중엔 막힘)
// 12/10 요트 2차 운전: 선장 [출항] → [연안 항해]·[먼바다로] · 키 잡기/놓기 · [닻 내리기]/[닻 올리기](낚시 중이면 한 번 묻기) · [귀항](한 번 더 묻기).
//  손님은 항해 중 [내리기] 대신 [내려 달라고 하기] (선장이 5분 넘게 비우면 바로 선착장으로). 선장에게 「○○님이 내려 달라고 해요」.
// 12/10 4시간 귀항 5분 전: 칩이 금색으로 깜빡이고, 펼치면 맨 위에 선장 「5분 뒤 마리나로 돌아가요 · [좀 더 머물기]」 · 손님 「5분 뒤 귀항해요」 (폰도 칩 안에서만 — 떠 있는 단추 없음)
// 12/10 운영자 「운항할 방법도 없네? 내리는 건?」: 조작은 키 앞·트랩 앞 상황 버튼(components/sea/SeaViewHud)이 맡고, 칩은 줄였다 —
//  정박 중 [출항(연안/먼바다)]·[친구 초대]·[꾸미기]·[내리기], 항해 중 [귀항]·[먼바다로/연안으로]·[친구 초대]·탑승자 [내려 주기]. 닻은 저절로 (버튼 없음).
//  칩 글씨에 지금 할 일·상태 (선장 정박 「정박 · 출항」 · 항해 「연안」·「먼바다」·「큰 어군 위」) — 폰은 배 이름 대신 상태만 (칩 크기 그대로)
// 폰은 왼쪽 위 칩 줄(TopLeftItem), 데스크톱은 냄비 칩 옆 같은 자리.
// 12/13 운영자 어업지도단속선: 운영자 계정은 친구 기능이 꺼져 있어 [손님 초대] 목록은 「지금 같은 채널에 접속 중인 사람」 (실시간 yPpl·yInvP — 서버도 같은 채널 접속자만 받는다). 나머지는 친구 초대와 같다.

const INV_DENY_TEXT: Record<string, string> = {
  notAboard: "배 위에 있을 때만 초대할 수 있어요.",
  full: "배가 꽉 찼어요.",
  off: "그 친구는 지금 접속하지 않았어요.",
  nf: "친구 목록에 있는 사람만 초대할 수 있어요.",
  here: "이미 배에 타 있어요.",
  busy: "방금 초대했어요. 잠시 뒤 다시 해 주세요.",
  err: "지금은 초대를 보낼 수 없어요. 잠시 뒤 다시 해 주세요.",
  solo: DINGHY_NO_INVITE,
};

/** 12/13 어업지도단속선 초대에서 다르게 말하는 것 (나머지는 INV_DENY_TEXT) */
const PATROL_INV_DENY_TEXT: Record<string, string> = {
  off: "그 손님은 지금 이 채널에 없어요.",
  nf: "어업지도단속선 선장만 초대할 수 있어요.",
};

/** 작은 픽셀 돛단배 */
function BoatGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#f4f1e8" d="M4 0h1v5H4zM2 2h2v3H2zM1 4h1v1H1z" />
      <path fill="#c9962e" d="M5 1h1v4H5zM6 3h1v2H6z" />
      <path fill="#2c3442" d="M0 5h8v1H7v1H1V6H0z" />
      <path fill="#5ab0d8" d="M0 7h8v1H0z" />
    </svg>
  );
}

export default function YachtChip() {
  const st = useBridgeValue("yacht:state") ?? null;
  const map = useBridgeValue("map:changed")?.map ?? "village";
  const scene = useBridgeValue("scene:changed")?.scene;
  useBridgeEvent("yacht:invR", (r) => {
    // 12/13 어업지도단속선(같은 채널 손님 초대)은 「친구」 대신 「손님」·「이 채널」로
    const patrol = bridge.last("yacht:state")?.patrol !== undefined;
    if (r.ok) showToast(`${r.name ?? (patrol ? "손님" : "친구")}님에게 초대를 보냈어요.`);
    else showToast((patrol && PATROL_INV_DENY_TEXT[r.why ?? "err"]) || (INV_DENY_TEXT[r.why ?? "err"] ?? INV_DENY_TEXT.err));
  });
  useBridgeEvent("yacht:ask", ({ name }) => showToast(isTouchUi() ? `${name}님이 내려 달라고 해요` : `${name}님이 내려 달라고 해요. 칩에서 [내려 주기]를 누르면 부잔교로 가요.`));
  const acct = useMe().me?.accountId ?? null;
  const tipFor = st && !st.dinghy && map === "sea" ? st.id : null;
  // 12/17 그 요트에 처음 탔을 때 한 번 (계정·배별) — 처음 탈 때 배 안내(SeaYachtDeck firstTip) 뒤에
  useEffect(() => {
    if (!tipFor || !acct) return;
    const t = window.setTimeout(() => {
      let store: Storage | null = null;
      try {
        store = window.localStorage;
      } catch {
        store = null;
      }
      if (bridge.last("yacht:state")?.id === tipFor && yachtFishTipOnce(acct, tipFor, store)) showToast(YACHT_FISH_TIP);
    }, 4_000);
    return () => window.clearTimeout(t);
  }, [tipFor, acct]);
  if (!st || map !== "sea" || (scene !== undefined && scene !== "world")) return null;
  // 배마다 새로 (내렸다 다시 타면 펼친 칸·친구 목록이 처음부터)
  return <Chip key={st.id} st={st} />;
}

/** 12/13 쿨타임 남은 초 (0 = 지금 쓸 수 있음) — 어업지도단속선 선장인 동안 0.25초마다 다시 센다 */
export function usePatrolLeft(p: YachtChipState["patrol"] | undefined): { jet: number; flare: number } {
  const [now, setNow] = useState(() => Date.now());
  const on = !!p;
  useEffect(() => {
    if (!on) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [on]);
  const left = (at: number) => Math.max(0, Math.ceil((at - now) / 1000));
  return { jet: p ? left(p.jetAt) : 0, flare: p ? left(p.flareAt) : 0 };
}

/** 12/13 운영자 어업지도단속선 [물대포 F]·[조명탄 G] (선장 키 앞만 — 쿨타임이면 남은 초를 흐리게) */
function PatrolRow({ p, touch }: { p: NonNullable<YachtChipState["patrol"]>; touch: boolean }) {
  const left = usePatrolLeft(p);
  const one = (k: "jet" | "flare", name: string, key: string) => {
    const s = left[k];
    return (
      <button type="button" className={cx(styles.btn, styles.patrol)} data-dim={s > 0 || undefined} aria-label={s > 0 ? `${name} (${s}초 뒤)` : `${name} (${key})`} onClick={() => bridge.emit(k === "jet" ? "yacht:jet" : "yacht:flare")}>
        {name}
        {s > 0 ? <span className={styles.key}>{s}초</span> : !touch && <span className={styles.key}>{key}</span>}
      </button>
    );
  };
  return (
    <div className={styles.row2}>
      {one("jet", "물대포", "F")}
      {one("flare", "조명탄", "G")}
    </div>
  );
}

/**
 * 접속 중인 친구 목록 + [초대] (요트 칩 [친구 초대] · 12/10 PC 아래 가운데 [친구 초대] 둘 다 이것 — components/sea/SeaViewHud).
 * 열릴 때마다 친구 목록을 새로 받는다. 초대를 보내면 onDone
 */
export function YachtInviteList({ onDone, patrol = false }: { onDone: () => void; patrol?: boolean }) {
  if (patrol) return <PatrolInviteList onDone={onDone} />;
  return <FriendInviteList onDone={onDone} />;
}

/** 12/13 운영자 어업지도단속선 [초대] 목록: 지금 같은 채널에 접속 중인 사람 (운영자 계정은 친구 기능이 꺼져 있다 — 나는 서버가 뺀다). 열릴 때마다 새로 받는다 */
function PatrolInviteList({ onDone }: { onDone: () => void }) {
  const [ppl, setPpl] = useState<{ sid: Sid; name: string }[] | null>(null);
  useBridgeEvent("yacht:ppl", ({ l }) => setPpl(l));
  useEffect(() => {
    bridge.emit("yacht:pplAsk");
    // 방금 닫았다 다시 열면 서버가 1초 안 요청을 버린다 → 한 번 더
    const t = window.setTimeout(() => bridge.emit("yacht:pplAsk"), 1_200);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <ul className={styles.list} aria-label="초대할 같은 채널 손님">
      {ppl === null && <li className={hc.muted}>같은 채널 손님을 불러오는 중…</li>}
      {ppl !== null && ppl.length === 0 && <li className={hc.muted}>지금 같은 채널에 다른 손님이 없어요.</li>}
      {(ppl ?? []).map((q) => (
        <li key={q.sid} className={styles.row}>
          <span className={styles.name}>{q.name}</span>
          <button
            type="button"
            className={styles.act}
            onClick={() => {
              bridge.emit("yacht:inviteSid", { sid: q.sid, name: q.name });
              onDone();
            }}
          >
            초대
          </button>
        </li>
      ))}
    </ul>
  );
}

function FriendInviteList({ onDone }: { onDone: () => void }) {
  const [friends, setFriends] = useState<FriendEntry[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    friendsApi.list().then(
      (r) => live && setFriends(r.friends),
      (e: unknown) => live && setLoadErr(errorMessage(e)),
    );
    return () => {
      live = false;
    };
  }, []);
  const online = (friends ?? []).filter((f) => isOnline(f.where));
  return (
    <ul className={styles.list} aria-label="초대할 친구">
      {loadErr && <li className={hc.muted}>{loadErr}</li>}
      {!loadErr && friends === null && <li className={hc.muted}>친구 목록을 불러오는 중…</li>}
      {friends !== null && online.length === 0 && <li className={hc.muted}>지금 접속한 친구가 없어요.</li>}
      {online.map((f) => (
        <li key={f.key} className={styles.row}>
          <span className={styles.name}>{f.name}</span>
          <button
            type="button"
            className={styles.act}
            onClick={() => {
              bridge.emit("yacht:inviteKey", { key: f.key, name: f.name });
              onDone();
            }}
          >
            초대
          </button>
        </li>
      ))}
    </ul>
  );
}

function Chip({ st }: { st: YachtChipState }) {
  const [open, setOpen] = useTopPop("yacht");
  const [pcOpen, setPcOpen] = useState(false);
  const touch = useTopLeftOn();
  const shown = touch ? open : pcOpen;
  const toggle = () => (touch ? setOpen(!open) : setPcOpen(!pcOpen));
  const [picking, setPicking] = useState(false);
  /** 12/10 한 번 더 묻기: 출항 고르기 · 귀항 */
  const [ask, setAsk] = useState<"sail" | "home" | null>(null);
  /** [친구 초대]: 펼치면 목록(YachtInviteList)이 친구 목록을 새로 받는다 */
  const pick = () => setPicking(!picking);
  const full = st.n >= st.max;
  /** 12/10 먼바다 어장 위 (운전 중) — 1 평범 · 2 큰 어군 (표시만 — 닻은 멈추면 저절로) */
  const ground = st.ground && st.ph === "sail" && st.mode === "open" ? st.ground : undefined;
  /** 12/10 4시간 귀항 5분 전 */
  const soon = st.soon === true && st.ph === "sail";
  const title = st.nm || (st.dinghy ? "쪽배" : "요트");
  // 12/16 쪽배: [출항] = 바로 먼바다 · 먼바다에선 [귀항]만 · 초대·꾸미기 없음 · 머물기 +2시간
  const dinghy = st.dinghy === true;
  const stayH = Math.round((dinghy ? DINGHY_STAY_ADD_MS : YACHT_STAY_ADD_MS) / 3_600_000);
  const close = () => (touch ? setOpen(false) : setPcOpen(false));
  // 12/10 항해 단계 (없으면 정박)
  const ph = st.ph;
  const docked = !ph;
  const sailing = ph === "sail";
  // 12/10 연안 귀항 자동 항해 「귀항 중 · 마리나로 가는 중」 · 12/10 운전 중(닻 안 내림)은 「연안 · 운전」 (연안 출항은 칸 자리에서 바로 운전)
  // 12/11 운영자 「어군에서 낚시를 해야 할 의미를」: 먼바다에 멈추면 자리 문구 (어군 밖 · 바닷가 물고기 / 어군 위 · 먼바다 물고기 / 큰 어군 · 전용 물고기 — lib/yacht/openSeaGuide)
  const seaSpot = openSeaSpotOf(st);
  const status =
    ph === "warn"
      ? "곧 출항"
      : ph === "depart"
        ? "출항 중"
        : ph === "return"
          ? st.nav
            ? "귀항 중 · 마리나로 가는 중"
            : "귀항 중"
          : seaSpot
            ? OPEN_SEA_SPOT_TEXT[seaSpot].short
            : sailing
              ? (ground ? (ground === 2 ? "큰 어군 위" : "어군 위") : st.mode === "open" ? "먼바다" : "연안") + (st.anc ? " · 멈춤" : ground ? "" : " · 운전")
              : "정박";
  /** 칩 글씨 (지금 할 일 — 선장 정박이면 「정박 · 출항」) */
  const chipText = soon ? "5분 뒤 귀항" : docked && st.own ? "정박 · 출항" : status;
  const go = (fn: () => void) => () => {
    fn();
    setAsk(null);
    close();
  };
  const sailBox = st.own ? (
    <>
      {docked && ask !== "sail" && (
        <button type="button" className={cx(styles.btn, styles.sail)} onClick={() => setAsk("sail")}>
          출항
        </button>
      )}
      {docked && ask === "sail" && (
        <div className={styles.row2}>
          <button type="button" className={cx(styles.btn, styles.sail)} onClick={go(() => bridge.emit("yacht:sail", { m: "coast" }))}>
            연안 출항
          </button>
          <button type="button" className={cx(styles.btn, styles.sail)} onClick={go(() => bridge.emit("yacht:sail", { m: "open" }))}>
            먼바다 출항
          </button>
        </div>
      )}
      {ph === "warn" && (
        <button type="button" className={styles.btn} onClick={go(() => bridge.emit("yacht:return"))}>
          출항 그만두기
        </button>
      )}
      {/* 12/10 연안 귀항 자동 항해: 그 자리에서 직접 운전 (선장이 나가 서버가 모는 배는 없음) */}
      {ph === "return" && st.nav && !st.cg && (
        <button type="button" className={cx(styles.btn, styles.sail)} onClick={go(() => bridge.emit("yacht:returnStop"))}>
          귀항 그만두기
        </button>
      )}
      {sailing &&
        (ask === "home" ? (
          <div className={styles.confirm}>
            <span>선착장 내 칸으로 돌아갈까요?</span>
            <div className={styles.row2}>
              <button type="button" className={cx(styles.btn, styles.sail)} onClick={go(() => bridge.emit("yacht:return"))}>
                귀항
              </button>
              <button type="button" className={styles.btn} onClick={() => setAsk(null)}>
                그만두기
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.row2}>
            <button type="button" className={styles.btn} onClick={() => setAsk("home")}>
              귀항
            </button>
            <button type="button" className={cx(styles.btn, styles.sail)} onClick={go(() => bridge.emit("yacht:sail", { m: st.mode === "open" ? "coast" : "open" }))}>
              {st.mode === "open" ? "연안으로" : "먼바다로"}
            </button>
          </div>
        ))}
    </>
  ) : null;

  const pop = (
    <div className={cx(hc.pop, styles.pop)} role="group" aria-label={`${title} 요트`}>
      {/* 12/11 운영자 「모바일 글씨 짧게」: 폰은 한 줄 「배 이름 · 1/3 · 정박」 (긴 이름은 말줄임, 선장 표시·「(선장 포함)」은 뺀다) */}
      {touch ? (
        <div className={cx(styles.head, styles.headOne)}>
          <b>{title}</b>
          <span className={hc.muted}>
            · {st.n}/{st.max} · {ph === "return" ? "귀항 중" : status}
          </span>
        </div>
      ) : (
        <div className={styles.head}>
          <b>{title}</b>
          <span className={hc.muted}>
            {st.own ? "선장" : `${st.owner}님 배`} · 탑승 {st.n}/{st.max} (선장 포함) · {status}
          </span>
        </div>
      )}
      {soon &&
        (st.own ? (
          <div className={styles.confirm}>
            <span className={styles.soonNote}>{YACHT_BACK_SOON_CAPTAIN}</span>
            <button type="button" className={cx(styles.btn, styles.sail)} onClick={go(() => bridge.emit("yacht:stay"))}>
              {YACHT_STAY_BTN} (+{stayH}시간)
            </button>
          </div>
        ) : (
          <span className={styles.soonNote}>{YACHT_BACK_SOON_GUEST}</span>
        ))}
      {st.own && st.patrol?.on && <PatrolRow p={st.patrol} touch={touch} />}
      {/* 12/17 운영자 「낚시 포인트를 잘 못 찾는 듯」: 가장 가까운 빈 낚시 매트에 앉는다 (선장·손님 — 쪽배는 가운데 자리 흐름 그대로) */}
      {st.fishOk && !dinghy && (
        <button type="button" className={styles.btn} onClick={go(() => bridge.emit("yacht:fishSeat"))}>
          낚시하기
        </button>
      )}
      {sailBox}
      {st.own && !dinghy && (
        <>
          {/* 12/10 QA: 항해 중 초대는 받은 사람이 부잔교에 와도 탈 수 없다 → 흐리게, 누르면 안내 */}
          <button
            type="button"
            className={styles.btn}
            disabled={full}
            aria-disabled={st.atSea || undefined}
            data-dim={st.atSea || undefined}
            aria-expanded={picking && !st.atSea}
            onClick={st.atSea ? () => showToast("배가 마리나에 있을 때 초대할 수 있어요.") : pick}
          >
            {full ? (touch ? "초대 꽉 참" : "꽉 찼어요 (초대 잠금)") : touch ? yachtInviteLabel(st).replace(/^(친구|손님) 초대/, "초대") : yachtInviteLabel(st)}
          </button>
          {picking && !full && !st.atSea && <YachtInviteList patrol={st.patrol !== undefined} onDone={() => setPicking(false)} />}
          {/* 12/9 갑판 꾸미기 (선장만 — components/yacht/DeckEditor 자유 배치 편집기). 12/10 정박 중에만 */}
          {docked && <button
            type="button"
            className={styles.btn}
            onClick={() => {
              bridge.emit("yacht:deck:open");
              if (touch) setOpen(false);
              else setPcOpen(false);
            }}
          >
            꾸미기
          </button>}
          {st.guests.length > 0 && (
            <ul className={styles.list} aria-label="탑승자">
              {st.guests.map((g) => (
                <li key={g.sid} className={styles.row}>
                  <span className={styles.name}>{g.name}</span>
                  <button type="button" className={styles.act} onClick={() => bridge.emit("yacht:kick", { sid: g.sid, name: g.name })}>
                    내려 주기
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {/* 12/10 항해 중: 선장은 [귀항]으로, 손님은 [내려 달라고 하기] (선장이 5분 넘게 비우면 바로 선착장으로) */}
      {!st.own && st.atSea ? (
        <button type="button" className={cx(styles.btn, styles.leave)} onClick={go(() => bridge.emit("yacht:askOff"))}>
          내려 달라고 하기
        </button>
      ) : (
        (docked || !st.own) && (
          <button type="button" className={cx(styles.btn, styles.leave)} onClick={go(() => bridge.emit("yacht:leave"))}>
            {st.own && st.guests.length ? (touch ? "내리기 (손님도)" : "내리기 (손님도 같이 부잔교로)") : "내리기"}
          </button>
        )
      )}
    </div>
  );

  return (
    <>
      <TopLeftItem kind="yacht">
        <span className={styles.anchor}>
          <button
            type="button"
            className={cx(hc.chip, soon && styles.soonChip)}
            style={{ "--chip-accent": soon || ground ? "#ffc83a" : "#5ab0d8" } as CSSProperties}
            onClick={toggle}
            aria-expanded={shown}
            aria-label={soon ? `${title} ${dinghy ? "쪽배" : "요트"}, ${st.own ? YACHT_BACK_SOON_CAPTAIN : YACHT_BACK_SOON_GUEST}` : `${title} 요트, ${status}, 탑승 ${st.n}/${st.max}명(선장 포함)`}
          >
            <BoatGlyph />
            {!touch && <span className={hc.clip}>{title}</span>}
            <span className={soon ? undefined : hc.muted}>{chipText}</span>
          </button>
          {!touch && shown && <div className={styles.pcPop}>{pop}</div>}
        </span>
      </TopLeftItem>
      {touch && shown && <TopLeftPop kind="yacht">{pop}</TopLeftPop>}
    </>
  );
}
