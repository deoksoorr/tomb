"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ARENA_THROW_CD_MS } from "@tomb/protocol";
import { arenaThrowing, fighterOf } from "@/game/arena/ArenaClientModel";
import { dragAim } from "@/game/arena/arenaAim";
import { bridge } from "@/game/bridge";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import { cx } from "../ui/cx";
import PixelIcon from "../ui/PixelIcon";
import styles from "../overlay/MobileControls.module.css";
import s from "./arena.module.css";

// 12/3 눈싸움 배틀존 폰 단추 (경기 선수일 때 MobileControls의 [상호작용] 자리 — [달리기]는 그대로 남는다).
//  [던지기] (엄지 큰 자리): 짧게 누르면 걷는 쪽(멈춰 있으면 보는 쪽) 90° 안 가장 가까운 상대에게 (마을 눈싸움과 같은 겨누기), 누른 채 끌면 끈 쪽 점선이 나오고 떼면 그쪽으로.
//           던진 뒤 쿨타임만큼 시계처럼 어둡게 덮는다. 12/4 눈덩이는 무제한 (든 눈덩이 수·[퍼 담기] 없앰).

export function ArenaThrowButton({ off }: { off: boolean }) {
  const st = useBridgeValue("arena:state");
  const cd = useBridgeValue("arena:hud")?.cd ?? 0;
  const me = fighterOf(st?.s, st?.me);
  const live = arenaThrowing(st?.s) && !!me && !me.out;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (cd <= Date.now()) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= cd) clearInterval(t);
    }, 50);
    return () => clearInterval(t);
  }, [cd]);
  const left = Math.max(0, cd - now);
  const drag = useRef<{ id: number; x: number; y: number; a: number | null } | null>(null);
  const [aiming, setAiming] = useState(false);

  function end(throwIt: boolean) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setAiming(false);
    bridge.emit("input:arAim", { a: null });
    if (throwIt) bridge.emit("input:arThrow", d.a === null ? {} : { a: d.a });
  }
  useEffect(() => {
    if (off) end(false);
  });
  useEffect(
    () => () => {
      if (drag.current) bridge.emit("input:arAim", { a: null });
    },
    [],
  );

  function onDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (drag.current) return;
    e.preventDefault();
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, a: null };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 붙잡지 못해도 pointerup·cancel로 끝낸다
    }
  }
  function onMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const a = dragAim(e.clientX - d.x, e.clientY - d.y);
    if (a === d.a) return;
    d.a = a;
    setAiming(a !== null);
    bridge.emit("input:arAim", { a });
  }
  function onUp(e: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id === e.pointerId) end(true);
  }
  function onCancel(e: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id === e.pointerId) end(false);
  }

  const turn = (left / ARENA_THROW_CD_MS) * 360;
  return (
    <button
      type="button"
      className={cx(styles.action, styles.snow, s.throwBtn)}
      data-slot="interact"
      data-cool={left > 0 || undefined}
      data-held={aiming || undefined}
      aria-label="던지기. 짧게 누르면 가는 쪽 가까운 상대에게, 끌면 그쪽으로 던져요"
      aria-disabled={!live || undefined}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onLostPointerCapture={onCancel}
      onClick={(e) => {
        // 키보드(Enter·Space)로 누른 것만 (터치는 pointerup이 던진다)
        if (e.detail === 0) bridge.emit("input:arThrow", {});
      }}
    >
      {left > 0 && <span className={styles.snowClock} style={{ background: `conic-gradient(rgba(8, 14, 22, 0.62) ${turn}deg, transparent 0)` }} aria-hidden="true" />}
      <span className={styles.snowIcon}>
        <PixelIcon name="snowball" size={18} />
      </span>
      {aiming ? "떼면 던지기" : "던지기"}
    </button>
  );
}
