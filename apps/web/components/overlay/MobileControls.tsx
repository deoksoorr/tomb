"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { SNOWBALL_INTERVAL_MS } from "@tomb/protocol";
import { bridge } from "@/game/bridge";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import { cx } from "../ui/cx";
import FloatingStick, { tapCanvasAt } from "../ui/FloatingStick";
import PixelIcon from "../ui/PixelIcon";
import RideButton from "../zoo/RideButton";
import { ExprButton } from "./ExprRadial";
import { pressProps } from "./pressProps";
import { coolLabel, coolSec } from "@/game/world/snowCool";
import styles from "./MobileControls.module.css";

/**
 * 터치 기기 전용: 왼쪽 떠다니는 조이스틱(11/15 — 왼쪽 아무 데나 누르면 그 자리에, 짧은 탭은 아래 캔버스로 넘겨 소품·사람 누르기) + 우하단 [상호작용] [점프] [달리기] [앉기]
 * + 점프 왼쪽에 작은 [표현] (누르면 표현 창, 길게 누르면 즐겨찾기 원형 — 아래 바로 가기 줄이 없어져 여기로)
 * + 그 위 같은 크기 [채팅] (누르면 키보드 위 한 줄 입력칸, ChatSheet). 채팅 중에는 조이스틱·버튼을 숨긴다.
 * 11/18 캠핑장 눈덩이를 들고 있으면 [점프] 자리가 [굴리기]가 된다 (RollButton — 누르고 있는 동안 굴리기, 떼면 다시 안기).
 * 11/18 겨울판 마을·캠핑장 바깥에서 던질 수 있으면 [달리기] 위에 [눈 던지기](11/19 [앉기] 위는 채팅에 가려 옮김) (SnowButton — 게임이 snow:can으로 알려 준다).
 * 12/3 눈싸움 배틀존 선수(경기 중)면 [상호작용] 자리에 마을과 같은 [눈 던지기](12/4 — 게임이 배틀존 던지기로 받는다), [달리기]는 그대로 — [점프]·[앉기]·[타기]는 숨긴다 (12/4 퍼 담기 없앰·달리기 허용).
 */
export default function MobileControls({
  onSay,
  onRadial,
  onChat,
  chatOpen = false,
  viewing = false,
}: {
  onSay: () => void;
  onRadial: () => void;
  /** 없으면 [채팅] 버튼을 안 보인다 (상점·사냥터 등 말풍선이 없는 곳) */
  onChat?: () => void;
  chatOpen?: boolean;
  /** 11/16 r19 바라보는 장면 중: [채팅]만 남기고 행동 버튼을 숨겨요 (조이스틱은 움직여 나가기로 남아요) */
  viewing?: boolean;
}) {
  const [running, setRunning] = useState(false);
  // sticky라 마운트 전에 다가간 묘비·좌석도 바로 반영된다
  const nearGrave = useBridgeValue("grave:near") != null;
  // 11/19 문 앞이면 「들어가기」·「나가기」 (game/logic/doorHint)
  const door = useBridgeValue("door:near") ?? null;
  const nearSeat = useBridgeValue("seat:near");
  const inShop = useBridgeValue("scene:changed")?.scene === "shop";
  // 11/15 오리배 위에서는 점프 대신 꽥 (게임이 Space·점프를 꽥으로 받는다)
  const duck = useBridgeValue("boat:duck")?.riding === true;
  // 11/16 범퍼카 위에서도 점프 대신 빵빵
  const car = useBridgeValue("bumper:riding")?.riding === true;
  // 11/26 2인승 배에 같이 탔으면 [앉기] 자리가 [내리기] (E·[상호작용]은 낚시로 남는다)
  const passenger = useBridgeValue("boat:passenger")?.on === true;
  // 11/18 캠핑장 눈덩이를 들고 있으면 점프 대신 굴리기 (들고 있는 동안 점프는 막혀 있다)
  const snowball = useBridgeValue("camp:snowball")?.held === true;
  // 11/26 쌓다 만 내 눈덩이 앞이면 [앉기] 자리가 [허물기] (게임이 input:sit을 허물기로 받는다)
  const snowBreakNear = useBridgeValue("camp:snowBreak");
  const snowBreak = snowBreakNear?.near === true;
  // 11/26 다 세운 내 눈사람 앞이면 [허물기]를 길게 누른다 (누르는 동안 input:sitHold)
  const snowBreakHold = snowBreak && snowBreakNear?.hold === true;
  // 11/18 눈싸움: 바닷가·실내에서는 숨긴다 (장면이 바뀌는 사이 남은 값이 있어도)
  const map = useBridgeValue("map:changed")?.map;
  const scene = useBridgeValue("scene:changed")?.scene;
  const snowCan = useBridgeValue("snow:can")?.on === true && map !== "sea" && (scene === undefined || scene === "world");
  // 12/3 눈싸움 배틀존 선수 (마을 장면이 arena:hud로 알린다)
  const arena = useBridgeValue("arena:hud")?.fighter === true && (map === undefined || map === "village") && (scene === undefined || scene === "world");
  // 12/10 요트 키: 키 앞이면 [상호작용]이 금색 [키 잡기], 키를 잡았으면 [상호작용] 하나만 남기고(낚시하기) 점프·앉기·달리기·펫은 숨긴다 (조이스틱은 배를 몬다)
  const helmSt = useBridgeValue("yacht:helm");
  const helm = map === "sea" && (scene === undefined || scene === "world") && helmSt ? helmSt : null;
  // 12/10 요트 상황 버튼의 E 동작 (키 앞 연안 출항 · 키 잡기/놓기 · 낚시하기 · 트랩 내리기) — [상호작용]이 그 이름으로 (나머지는 아래 가운데 버튼 줄)
  const yachtActs = useBridgeValue("yacht:acts");
  const onSea = map === "sea" && (scene === undefined || scene === "world");
  const yAct = onSea ? (yachtActs?.acts.find((a) => a.key === "E") ?? null) : null;
  // 12/11 운영자 「상호작용은 연안이고 가운데 먼바다는 뭔데」: 폰은 맵 위에 요트 버튼을 띄우지 않는다 (components/sea/SeaViewHud는 PC만).
  //  키 앞 정박이면 [상호작용] = 「출항」 — 누르면 바로 위에 작은 [연안]·[먼바다]가 펼쳐진다. 키를 잡고 있으면 [달리기] 자리에 [키 놓기].
  //  [귀항]·[먼바다로/연안으로]·[귀항 그만두기]는 왼쪽 위 요트 칩 메뉴에서
  const sailPick = onSea && !!yachtActs?.acts.some((a) => a.id === "sailCoast") && !!yachtActs?.acts.some((a) => a.id === "sailOpen");
  const releaseAct = onSea && helm?.on ? (yachtActs?.acts.find((a) => a.id === "release") ?? null) : null;
  const [sailOpen, setSailOpen] = useState(false);
  // 키 앞을 떠나면 접는다
  const [sailFor, setSailFor] = useState(sailPick);
  if (sailFor !== sailPick) {
    setSailFor(sailPick);
    if (!sailPick) setSailOpen(false);
  }
  const sailMenu = sailPick && sailOpen;
  // 펼친 [연안]·[먼바다] 말고 다른 곳을 누르면 접는다
  useEffect(() => {
    if (!sailMenu) return;
    const off = (e: globalThis.PointerEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-yacht-sail]")) return;
      setSailOpen(false);
    };
    document.addEventListener("pointerdown", off, true);
    return () => document.removeEventListener("pointerdown", off, true);
  }, [sailMenu]);
  const pickSail = (id: "sailCoast" | "sailOpen") => {
    setSailOpen(false);
    bridge.emit("yacht:act", { id });
  };
  useTouchGuards();

  function toggleRun() {
    const on = !running;
    setRunning(on);
    bridge.emit("input:runToggle", { on });
  }
  const runButton = (
    <button type="button" className={styles.action} data-slot="run" aria-pressed={running} {...pressProps(toggleRun)}>
      달리기
    </button>
  );

  return (
    <>
      <FloatingStick className={styles.stickZone} hidden={chatOpen} onStick={(x, y) => bridge.emit("input:joystick", { x, y })} onTap={tapCanvasAt} />
      <div className={styles.actions} data-hidden={chatOpen || undefined} data-viewing={viewing || undefined}>
        {helm?.on ? (
          // 12/10 키 자리 E 규칙 하나: 키를 잡고 있으면 [상호작용] = 「낚시하기」(12/11 키 놓기는 [달리기] 자리 [키 놓기]). 키 자리 낚시 중엔 낚시 창과 같은 「일어나기」
          <>
            <button type="button" className={styles.action} data-slot="interact" data-near data-gold={yAct ? true : undefined} {...pressProps(() => bridge.emit("input:interact"))}>
              {yAct?.label ?? helm.busy ?? "일어나기"}
            </button>
            {releaseAct && (
              <button type="button" className={styles.action} data-slot="run" data-near {...pressProps(() => bridge.emit("yacht:act", { id: "release" }))}>
                {releaseAct.label}
              </button>
            )}
          </>
        ) : arena ? (
          <>
            {/* 12/4 운영자 「기존 던지는 거 똑같이」: 경기 중에도 마을과 같은 [눈 던지기] (엄지 큰 자리 — 게임이 F와 같은 배틀존 던지기로 받는다) */}
            <SnowButton slot="interact" />
            {runButton}
          </>
        ) : (
          <>
            <button
              type="button"
              className={styles.action}
              data-slot="interact"
              data-near={nearGrave || door !== null || helm?.near === true || !!yAct}
              data-gold={helm?.near || (!!yAct && !yAct.dim) || undefined}
              data-yacht-sail={sailPick || undefined}
              aria-expanded={sailPick ? sailMenu : undefined}
              {...pressProps(() => (sailPick ? setSailOpen(!sailOpen) : bridge.emit("input:interact")))}
            >
              {sailPick ? "출항" : yAct ? yAct.label : helm?.near ? "키 잡기" : (door ?? (inShop ? "말 걸기" : nearGrave ? "살펴보기" : "상호작용"))}
            </button>
            {sailMenu && (
              <>
                <button type="button" className={styles.action} data-slot="sailA" data-near data-yacht-sail {...pressProps(() => pickSail("sailCoast"))}>
                  연안
                </button>
                <button type="button" className={styles.action} data-slot="sailB" data-near data-yacht-sail {...pressProps(() => pickSail("sailOpen"))}>
                  먼바다
                </button>
              </>
            )}
            {snowball ? (
              <RollButton off={chatOpen || viewing} />
            ) : (
              <button
                type="button"
                className={styles.action}
                data-slot="jump"
                aria-label={duck ? "꽥! 오리배 경적" : car ? "빵빵! 범퍼카 경적" : undefined}
                {...pressProps(() => bridge.emit("input:jump"))}
              >
                {duck ? "꽥!" : car ? "빵빵!" : "점프"}
              </button>
            )}
            {snowBreakHold && !passenger ? (
              <HoldBreakButton off={chatOpen || viewing} />
            ) : (
              <button
                type="button"
                className={styles.action}
                data-slot="sit"
                data-near={nearSeat != null || passenger || snowBreak}
                // 같이 탔으면 [내리기]는 낚시 창이 열려 있어도(키가 막혀 있어도) 바로 내린다
                {...pressProps(() => (passenger ? bridge.emit("boat:moveOff") : bridge.emit("input:sit")))}
              >
                {passenger ? "내리기" : snowBreak ? "허물기" : nearSeat ? (nearSeat.kind === "bench" ? "벤치에 앉기" : "의자에 앉기") : "앉기"}
              </button>
            )}
            {!sailMenu && runButton}
          </>
        )}
        <ExprButton className={cx(styles.action, styles.expr)} onOpen={onSay} onRadial={onRadial}>
          <PixelIcon name="chat" />
          표현
        </ExprButton>
        {onChat && (
          <button
            type="button"
            className={cx(styles.action, styles.chat)}
            aria-label="채팅: 머리 위 말풍선으로 한마디"
            // pressProps(누르는 순간) 대신 click: iOS는 탭 처리 안에서 포커스해야 키보드를 띄운다.
            // flushSync로 입력칸을 바로 그려 같은 탭 안에서 포커스한다 (ChatInput autoFocus는 레이아웃 효과)
            onClick={() => flushSync(onChat)}
          >
            <PixelIcon name="type" />
            채팅
          </button>
        )}
        {!arena && snowCan && <SnowButton />}
        {/* 탈 수 있는 펫을 데리고 있을 때만 (달리기 위) — 12/3 배틀존 경기 중엔 없다 */}
        {!arena && !helm?.on && !sailMenu && <RideButton variant="touch" className={styles.action} />}
      </div>
    </>
  );
}

/**
 * 11/26 [허물기] (다 세운 내 눈사람 앞에서 [앉기] 자리): 누르고 있는 동안 input:sitHold on — 게임이 눈사람에 막대를 채우고 다 차면 허문다.
 * 떼거나 off(채팅 입력·바라보는 장면)·버튼이 사라지면 뗀 것으로 친다 ([굴리기]와 같은 손가락 붙잡기)
 */
function HoldBreakButton({ off }: { off: boolean }) {
  const [held, setHeld] = useState(false);
  const pointer = useRef<number | null>(null);

  function release() {
    if (pointer.current === null) return;
    pointer.current = null;
    setHeld(false);
    bridge.emit("input:sitHold", { on: false });
  }

  useEffect(() => {
    if (off) release();
  });
  useEffect(
    () => () => {
      if (pointer.current !== null) bridge.emit("input:sitHold", { on: false });
    },
    [],
  );

  function onDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (pointer.current !== null) return;
    e.preventDefault();
    pointer.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 붙잡지 못해도 pointerup·cancel로 뗀다
    }
    setHeld(true);
    bridge.emit("input:sitHold", { on: true });
  }

  function onUp(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerId === pointer.current) release();
  }

  return (
    <button
      type="button"
      className={styles.action}
      data-slot="sit"
      data-near
      data-held={held || undefined}
      aria-pressed={held}
      aria-label="허물기: 길게 누르면 내 눈사람을 허물어요"
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={onUp}
    >
      {held ? "허무는 중" : "허물기"}
    </button>
  );
}

/**
 * 11/18 [굴리기] (눈덩이를 들고 있을 때 [점프] 자리): 누르고 있는 동안 굴리기(input:roll on), 떼면 다시 안기.
 * 누른 손가락을 붙잡아(setPointerCapture) 버튼 밖으로 미끄러져도 뗄 때까지 굴린다. 누르는 동안은 눌린 모습에 덩이 그림이 돈다.
 * off(채팅 입력·바라보는 장면)이거나 버튼이 사라지면(내려놓음) 뗀 것으로 친다.
 */
function RollButton({ off }: { off: boolean }) {
  const [held, setHeld] = useState(false);
  const pointer = useRef<number | null>(null);

  function release() {
    if (pointer.current === null) return;
    pointer.current = null;
    setHeld(false);
    bridge.emit("input:roll", { on: false });
  }

  useEffect(() => {
    if (off) release();
  });
  // 내려놓아 버튼이 사라지면 뗀 것으로
  useEffect(
    () => () => {
      if (pointer.current !== null) bridge.emit("input:roll", { on: false });
    },
    [],
  );

  function onDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (pointer.current !== null) return;
    e.preventDefault();
    pointer.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 붙잡지 못해도 pointerup·cancel로 뗀다
    }
    setHeld(true);
    bridge.emit("input:roll", { on: true });
  }

  function onUp(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerId === pointer.current) release();
  }

  return (
    <button
      type="button"
      className={cx(styles.action, styles.roll)}
      data-slot="jump"
      data-held={held || undefined}
      aria-pressed={held}
      aria-label="굴리기: 누른 채 걸으면 눈덩이가 굴러가며 커져요"
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={onUp}
    >
      <span className={styles.rollIcon}>
        <PixelIcon name="snowball" size={18} />
      </span>
      {held ? "굴리는 중" : "굴리기"}
    </button>
  );
}

/**
 * 11/18 [눈 던지기]: 누르면 보는 쪽으로 던진다. 사용자 「쿨타임을 잡아서 막 못 던지게」 — 3초에 한 번,
 * 던진 뒤에는 게임이 알려 준 다시 던질 시각(snow:cool)까지 남은 시간을 시계처럼 어둡게 덮고 초를 보여 준다
 */
function SnowButton({ slot = "snow" }: { slot?: "snow" | "interact" }) {
  const cool = useBridgeValue("snow:cool");
  const until = cool?.until ?? 0;
  // 12/3 요리 버프로 짧아진 쿨타임이면 그 길이를 한 바퀴로
  const full = cool?.ms ?? SNOWBALL_INTERVAL_MS;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= until) clearInterval(id);
    }, 100);
    return () => clearInterval(id);
  }, [until]);
  const left = Math.min(full, Math.max(0, until - now));
  const cooling = left > 0;
  const turn = (left / full) * 360;
  return (
    <button
      type="button"
      className={cx(styles.action, styles.snow)}
      data-slot={slot}
      data-cool={cooling || undefined}
      aria-label={cooling ? `눈 던지기, ${coolLabel(left)}` : "눈 던지기, 보는 쪽으로 눈뭉치를 던져요"}
      {...pressProps(() => bridge.emit("input:snowball"))}
    >
      {cooling && <span className={styles.snowClock} style={{ background: `conic-gradient(rgba(8, 14, 22, 0.62) ${turn}deg, transparent 0)` }} aria-hidden="true" />}
      {/* 12/4 운영자 「쿨타임이면 쿨타임이라고」: 남은 초 + 「쿨타임」 (눌러도 게임이 「쿨타임이에요 (n초)」로 알려 준다) */}
      <span className={styles.snowIcon}>{cooling ? <b className={styles.snowLeft}>{coolSec(left)}</b> : <PixelIcon name="snowball" size={16} />}</span>
      {cooling ? "쿨타임" : "눈 던지기"}
    </button>
  );
}

/**
 * 터치 화면 기본 동작 막기: 길게 누르기 메뉴(contextmenu)·글자 선택 시작(selectstart)·이미지/캔버스 끌기(dragstart).
 * 이게 끼어들면 브라우저가 터치를 가져가(pointercancel) 조이스틱·버튼이 멈춘다. 입력칸은 그대로 둔다.
 */
function useTouchGuards() {
  useEffect(() => {
    // 입력칸·글자 선택을 일부러 허용한 곳(user-select가 none이 아닌 곳 — 계정 코드 등 대화창 글)은 그대로 둔다
    const allowed = (t: EventTarget | null) => {
      const el = t instanceof Element ? t : t instanceof Node ? t.parentElement : null;
      if (!el) return false;
      if (el.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return true;
      const cs = getComputedStyle(el);
      return (cs.userSelect || cs.webkitUserSelect) !== "none";
    };
    const block = (e: Event) => {
      if (!allowed(e.target)) e.preventDefault();
    };
    // 일부러 끌게 만든 것(가방 옷 끌어 입히기 등 draggable="true")만 빼고, 이미지·캔버스·글자 끌기는 막는다
    const onDrag = (e: DragEvent) => {
      if (!(e.target instanceof Element && e.target.closest('[draggable="true"]'))) e.preventDefault();
    };
    document.addEventListener("contextmenu", block);
    document.addEventListener("selectstart", block);
    document.addEventListener("dragstart", onDrag);
    return () => {
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("selectstart", block);
      document.removeEventListener("dragstart", onDrag);
    };
  }, []);
}
