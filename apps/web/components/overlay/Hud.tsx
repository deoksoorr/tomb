"use client";

import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { QueueStatus } from "@tomb/protocol";
import { onTideShift, tideText } from "@/game/sea/tideClock";
import { bridge, type NetMode } from "@/game/bridge";
import { skyLabel, WEATHER_LABELS, type Weather } from "@/lib/ambience";
import { deviceSettings } from "@/lib/deviceSettings";
import { useAmbience } from "@/lib/hooks/useAmbience";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import { hudPlace } from "@/lib/placeName";
import { YACHT_PLACE_LABEL } from "@tomb/protocol";
import { showToast, type Toast } from "@/lib/hooks/useToasts";
import { cx } from "../ui/cx";
import { useLaneItem } from "./screenLanes";
import ui from "../ui/ui.module.css";
import styles from "./Hud.module.css";
import hc from "./HudChips.module.css";
import { TopLeftItem } from "./TopLeftCluster";
import { tideShort } from "@/lib/hud/tideShort";
import { SnackBar } from "../sea/GullSnacks";
import PointEventBadge, { usePointEvent } from "./PointEventBadge";

const MODE_TEXT: Record<Exclude<NetMode, "online">, string> = {
  connecting: "채널에 들어가는 중…",
  reconnecting: "다시 연결하는 중…",
  spectator: "관람 모드",
  queue: "대기 중",
  replaced: "연결 끊김",
  offline: "연결 끊김",
};

export function queueText(status: QueueStatus | undefined): string {
  if (status?.state === "waiting") {
    return `지금 마을이 꽉 찼어요. 내 차례는 ${status.position}번째예요. 자리가 나면 저절로 들어가요.`;
  }
  if (status?.state === "admitted") return "자리가 났어요. 곧 들어가요…";
  return "지금 마을이 꽉 찼어요. 자리가 나면 저절로 들어가요.";
}

/** 11/26 날씨 글자: 설정에서 날씨 효과를 끈 기기는 가로줄 (진짜 날씨는 그대로 보여 준다) */
function WeatherWord({ weather }: { weather: Weather }) {
  const on = useSyncExternalStore(deviceSettings.subscribe, deviceSettings.getSnapshot, deviceSettings.getServerSnapshot).weather;
  if (on) return <>{WEATHER_LABELS[weather]}</>;
  return (
    <span className={styles.weatherOff} title="날씨 효과 꺼짐 (설정)">
      {WEATHER_LABELS[weather]}
      <span className="visually-hidden"> (날씨 효과 꺼짐)</span>
    </span>
  );
}

/** 상단 가운데: 채널·인원, 시간대·날씨 (+ 포인트 2배 이벤트 중이면 그 아래 안내 띠). compact(터치 화면 위 가장자리 바)는 작은 한 줄 */
export default function Hud({ onOpenChannels, compact = false }: { onOpenChannels: () => void; compact?: boolean }) {
  const eventSnap = usePointEvent();
  const status = useBridgeValue("net:status");
  const ambience = useAmbience();
  const mode = status?.mode ?? "connecting";
  const channel = status?.channel ?? null;
  // 11/15 캠핑장: 같은 채널을 마을과 나눠 쓴다 → "3채널 캠핑장 · 12/40명" (인원은 맵 상관없이 채널 전체). 11/16 바닷가도 "3채널 바닷가"
  // 11/17 마을도 이름을 붙이고 넓은 화면은 정식 이름("3채널 기억숲 마을 · 12/60명"). 좁은 화면(모바일)은 채널만 ("3채널 12/60")
  // 12/9 요트 갑판 위(정박 중)면 「달물결 포구 · 마리나」
  const aboard = useBridgeValue("yacht:state");
  // 12/10 먼바다에 나가 있으면 「1채널 먼바다」 (폰 한 줄에도)
  const openSea = useBridgeValue("openSea:mini") != null && status?.map === "sea";
  const place = openSea ? "먼바다" : aboard && status?.map === "sea" && !compact ? YACHT_PLACE_LABEL : hudPlace(status?.map, compact);
  // 11/16 바닷가에 있는 동안만 물때 시계 (먼바다엔 물때가 없다)
  const tide = useTideText(status?.map === "sea" && !openSea);

  if (compact) {
    const where =
      mode === "online" && channel !== null
        ? `${channel}채널 ${openSea ? "먼바다 " : ""}${status?.count}/${status?.cap}`
        : MODE_TEXT[mode === "online" ? "connecting" : mode];
    const sky = ambience ? (
      <>
        {` · ${skyLabel(ambience)}·`}
        <WeatherWord weather={ambience.weather} />
      </>
    ) : null;
    // 12/01 물때는 칩 줄 [물때 썰물 40분] 칩 하나 (누르면 긴 문구를 아래 알림 줄에) — 예전 가운데 줄이 칩 묶음 아래 떠 있었다
    const tideChip = tide ? (
      <TopLeftItem kind="tide" overlay>
        <button type="button" className={hc.chip} style={{ "--chip-accent": "#5ab0d8" } as CSSProperties} onClick={() => showToast(tide, 4_000)} aria-label={`물때: ${tide}`}>
          <span className={hc.muted}>물때</span>
          {tideShort(tide)}
        </button>
      </TopLeftItem>
    ) : null;
    // 이벤트 띠는 바 아래에 띄운다 (바의 배치에 끼지 않는다)
    const line = mode === "online" && channel !== null ? (
      <button type="button" className={cx(ui.top, styles.line)} onClick={onOpenChannels} aria-haspopup="dialog" data-touch-line="">
        <span className={styles.live} aria-hidden="true" />
        <span className={styles.lineText}>
          {where}
          {sky}
        </span>
        <span className="visually-hidden">, 채널 이동</span>
      </button>
    ) : (
      <span className={cx(ui.top, styles.line)} data-mode={mode} role="status" data-touch-line="">
        <span className={styles.lineText}>
          {where}
          {sky}
        </span>
      </span>
    );
    // 12/01 칩 줄(TopLeftCluster)로: 물때 · 「2배」 · 과자(갈매기 곁에서 던질 수 있을 때만 오른쪽 아래에 펼친 칸)
    return (
      <>
        {line}
        {tideChip}
        <PointEventBadge compact map={status?.map} />
        {tide && <SnackBar compact />}
      </>
    );
  }

  return (
    <div className={styles.hud}>
      <div className={styles.row}>
        {mode === "online" && channel !== null ? (
          <button type="button" className={cx(ui.button, ui.top, styles.pill)} onClick={onOpenChannels} aria-haspopup="dialog">
            <span className={styles.live} aria-hidden="true" />
            {`${channel}채널 ${place} · ${status?.count}/${status?.cap}명`}
            {/* 11/17 r2 긴급: 시간·날씨를 다시 채널 줄 안으로 한 줄 (아래 줄로 내렸더니 긴급 의뢰 띠를 가렸다) */}
            {ambience && (
              <span className={styles.ambience} title="한국 시간 기준">
                {` · ${skyLabel(ambience)} · `}
                <WeatherWord weather={ambience.weather} />
              </span>
            )}
            <span className="visually-hidden">, 채널 이동</span>
          </button>
        ) : (
          <span className={cx(ui.top, styles.pill)} data-mode={mode} role="status">
            {mode === "reconnecting" && channel !== null && `${channel}채널 · `}
            {MODE_TEXT[mode === "online" ? "connecting" : mode]}
          </span>
        )}
        {mode !== "online" && ambience && (
          <span className={cx(ui.top, styles.ambience)} title="한국 시간 기준">
            {skyLabel(ambience)} · <WeatherWord weather={ambience.weather} />
          </span>
        )}
      </div>
      {/* 11/17 r2 긴급 의뢰 막대가 떠 있으면 그 높이만큼 비우고 아래 줄들을 그 밑으로 */}
      {(tide || eventSnap?.event) && <div className={styles.urgentGap} aria-hidden="true" />}
      {/* 11/16 바닷가 물때 시계: 채널 줄 아래 한 줄 (위 줄 단추들과 겹치지 않게) */}
      {tide && (
        <span className={cx(ui.top, styles.tide)} title="물때는 3시간마다 돌아요" role="status">
          {tide}
        </span>
      )}
      <PointEventBadge />
      {/* 11/17 r2 가진 갈매기 과자 · [과자 던지기] (물때 줄 아래) */}
      {tide && <SnackBar />}
    </div>
  );
}

/** 11/16 바닷가 물때 시계 글 (on일 때만, 20초마다·시험용 물때를 옮기면 바로 다시) */
function useTideText(on: boolean): string | null {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => tick((n) => n + 1), 20_000);
    const off = onTideShift(() => tick((n) => n + 1));
    return () => {
      clearInterval(id);
      off();
    };
  }, [on]);
  return on ? tideText().text : null;
}

/**
 * 알림. 위쪽에 두면 스폰 자리(맵 위 끝)에 선 내 캐릭터 이름표를 가리므로 아래 안내 줄에 쌓는다.
 * 12/11 운영자 결정: 좁은 PC 창(아래 가운데 칸이 채팅창에 닿는 html[data-lane-up])에서는 위쪽 가운데 줄(top — 채널·물때·포인트 띠 아래)에 쌓는다.
 *  둘 다 그려 두고 CSS가 하나만 보인다 (숨은 쪽은 display: none이라 읽는 기기도 한 번만 읽는다)
 */
export function ToastList({ toasts, top = false }: { toasts: Toast[]; top?: boolean }) {
  return (
    <ol className={cx(styles.toasts, top ? styles.toastsTop : styles.toastsBottom)} data-toasts={top ? "top" : "bottom"} aria-live="polite">
      {toasts.map((t) => (
        <li key={t.id} className={styles.toastRow}>
          <span className={styles.toast}>{t.message}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * 대기열·관람·연결 끊김 안내. 위쪽에 두면 맵 위 끝(스폰)에 선 내 캐릭터의 이름표를 가리므로
 * 아래쪽 버튼 줄 바로 위에 띄운다 (GameShell이 자리를 잡는다).
 */
export function StatusBanners() {
  const status = useBridgeValue("net:status");
  const queue = useBridgeValue("queue:status");
  const mode = status?.mode;
  // 12/11 아래 가운데 안내 (좁은 PC에서 펼친 이야기·첫 걸음 목록과 겹치면 목록을 접는다 — RetainHud)
  useLaneItem(mode === "queue" || mode === "spectator" || mode === "replaced" || mode === "offline");

  if (mode === "queue") {
    return (
      <p className={styles.banner} role="status" data-lane-item="">
        {queueText(queue)}
      </p>
    );
  }
  if (mode === "spectator") {
    return (
      <p className={styles.banner} role="status" data-lane-item="">
        지금 마을이 붐벼요. 자리가 나면 저절로 들어가요.
      </p>
    );
  }
  if (mode === "replaced" || mode === "offline") {
    return (
      <div className={cx(styles.banner, styles.disconnected)} role="alert" data-lane-item="">
        <p>{mode === "replaced" ? "다른 곳에서 입장해서 이 탭은 연결이 끊겼어요" : "이 탭은 연결이 끊겼어요"}</p>
        <button type="button" className={cx(ui.button, ui.primary)} onClick={() => bridge.emit("net:reconnect")}>
          여기서 다시 접속
        </button>
      </div>
    );
  }
  return null;
}
