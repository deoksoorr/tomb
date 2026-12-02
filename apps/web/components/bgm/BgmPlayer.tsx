"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { bridge } from "@/game/bridge";
import { chatChime } from "@/lib/chatChime";
import { soundMix, type SoundBus } from "@/lib/soundMix";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import PixelIcon from "../ui/PixelIcon";
import ui from "../ui/ui.module.css";
import { bgm, currentTrack, INITIAL_BGM_STATE } from "./engine";
import { ALL_PLAYLIST_ID, needsAttribution, type Playlist } from "./manifest";
import styles from "./BgmPlayer.module.css";

/**
 * 좌상단 미니 플레이어. 음원이 없으면 무음 자리표시로 동작한다.
 * compact(터치 화면): 음악 아이콘 하나만 두고, 재생·다음 곡은 펼친 패널 안에.
 * inline(12/01 폰 설정 창 안): 지금 곡·재생 단추·목록을 펼친 채로 (위쪽 줄 음악 단추 대신)
 */
export default function BgmPlayer({ compact = false, inline = false }: { compact?: boolean; inline?: boolean }) {
  const state = useSyncExternalStore(bgm.subscribe, bgm.getSnapshot, () => INITIAL_BGM_STATE);
  // 13번: 환경음·효과음 따로 (기기에 저장, 게임에는 audio:mix로)
  const mix = useSyncExternalStore(soundMix.subscribe, soundMix.getSnapshot, soundMix.getServerSnapshot);
  // 다른 사람이 채팅하면 작은 "톡" (효과음 볼륨을 따른다)
  const chime = useSyncExternalStore(chatChime.subscribe, chatChime.getSnapshot, chatChime.getServerSnapshot);
  useEffect(() => {
    if (!bridge.last("audio:mix")) bridge.emit("audio:mix", soundMix.getSnapshot());
  }, []);
  const [expanded, setExpanded] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const track = currentTrack(state);
  const title = track?.title ?? (state.loaded ? "음원 준비 중" : "불러오는 중…");

  const transport = (
    <>
      {/* 11/17 이전 곡 (재생 단추 앞) */}
      <button
        type="button"
        className={cx(ui.button, ui.quiet, ui.icon)}
        onClick={() => bgm.prev()}
        disabled={!state.hasPrev}
        aria-label="이전 곡"
      >
        <PixelIcon name="prev" />
      </button>
      <button
        type="button"
        className={cx(ui.button, ui.quiet, ui.icon)}
        onClick={() => bgm.toggle()}
        aria-label={state.playing ? "일시정지" : "재생"}
      >
        <PixelIcon name={state.playing ? "pause" : "play"} />
      </button>
      <button
        type="button"
        className={cx(ui.button, ui.quiet, ui.icon)}
        onClick={() => bgm.next()}
        disabled={!track}
        aria-label="다음 곡"
      >
        <PixelIcon name="next" />
      </button>
    </>
  );

  const lists = (
    <>
          {/* 목록은 단추로: 누를 때마다(같은 목록을 다시 눌러도) 그 목록의 아무 곡부터 튼다 */}
          <div className={styles.listBlock} role="group" aria-label="음악 목록">
            <span className={styles.rowLabel}>목록</span>
            <div className={styles.lists}>
              {state.playlists.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={cx(ui.button, p.id === state.playlistId && ui.primary, styles.listButton, p.id === ALL_PLAYLIST_ID && styles.listAll)}
                  onClick={() => {
                    bgm.setPlaylist(p.id);
                    if (!bgm.getSnapshot().playing) bgm.play();
                  }}
                  disabled={p.tracks.length === 0}
                  aria-pressed={p.id === state.playlistId}
                  title={p.id === ALL_PLAYLIST_ID ? `모든 목록 ${p.tracks.length}곡을 섞어서 들어요` : `${p.title} · ${p.tracks.length}곡 (누를 때마다 다른 곡부터)`}
                  data-playlist={p.id}
                >
                  {p.id === ALL_PLAYLIST_ID ? `전곡 섞어 듣기 · ${p.tracks.length}곡` : p.title}
                  {p.isNew && <span className={styles.newTag}>NEW</span>}
                </button>
              ))}
            </div>
          </div>
    </>
  );

  // 12/01 폰 설정 창 안 「음악」 칸 (위쪽 줄 음악 단추를 설정 안으로 옮겼다 — 소리 크기는 설정 창의 소리 칸에)
  if (inline)
    return (
      <section className={styles.inline} aria-label="배경 음악">
        <div className={styles.row}>
          <p className={cx(styles.now, styles.grow)}>{track ? `♪ ${track.title}` : "음원을 준비하고 있어요"}</p>
          {transport}
          <button type="button" className={cx(ui.button, ui.quiet, ui.icon)} onClick={() => setCreditsOpen(true)} aria-label="음원 정보">
            <PixelIcon name="info" />
          </button>
        </div>
        {lists}
        {creditsOpen && <BgmCredits playlists={state.playlists} now={track?.title ?? null} nowFile={state.playing ? (track?.file ?? null) : null} onClose={() => setCreditsOpen(false)} />}
      </section>
    );

  function collapse() {
    setExpanded(false);
    toggleRef.current?.focus();
  }

  return (
    <section className={cx(styles.player, compact && styles.compact)} aria-label="배경 음악">
      <div className={styles.bar}>
        {!compact && transport}
        <button
          ref={toggleRef}
          type="button"
          className={cx(ui.button, ui.quiet, styles.titleButton)}
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls={panelId}
          aria-label={`음악 설정, 지금: ${title}`}
        >
          <PixelIcon name="note" />
          {!compact && (
            <span className={styles.title} aria-hidden="true">
              {title}
            </span>
          )}
        </button>
      </div>

      {expanded && (
        <div
          id={panelId}
          className={cx(ui.panel, styles.panel)}
          onKeyDown={(e) => {
            if (e.key === "Escape") collapse();
          }}
        >
          {compact && <div className={styles.row}>{transport}</div>}
          {lists}
          <div className={styles.row}>
            <span className={styles.busLabel}>배경음악</span>
            <button
              type="button"
              className={cx(ui.button, ui.quiet, ui.icon)}
              onClick={() => bgm.toggleMute()}
              aria-pressed={state.muted}
              aria-label="배경음악 끄기"
            >
              <PixelIcon name={state.muted ? "mute" : "sound"} />
            </button>
            <input
              type="range"
              className={styles.volume}
              min={0}
              max={100}
              value={state.muted ? 0 : Math.round(state.volume * 100)}
              onChange={(e) => bgm.setVolume(Number(e.target.value) / 100)}
              aria-label="배경음악 볼륨"
              data-bus="bgm"
            />
          </div>
          {BUSES.map(([bus, label, hint]) => {
            const b = mix[bus];
            return (
              <div key={bus} className={styles.row} title={hint}>
                <span className={styles.busLabel}>{label}</span>
                <button
                  type="button"
                  className={cx(ui.button, ui.quiet, ui.icon)}
                  onClick={() => soundMix.set(bus, { muted: !b.muted })}
                  aria-pressed={b.muted}
                  aria-label={`${label} 끄기`}
                  data-bus-mute={bus}
                >
                  <PixelIcon name={b.muted ? "mute" : "sound"} />
                </button>
                <input
                  type="range"
                  className={styles.volume}
                  min={0}
                  max={100}
                  value={b.muted ? 0 : Math.round(b.volume * 100)}
                  onChange={(e) => soundMix.set(bus, { volume: Number(e.target.value) / 100, muted: false })}
                  aria-label={`${label} 볼륨`}
                  data-bus={bus}
                />
              </div>
            );
          })}
          <div className={styles.row} title="다른 사람이 채팅하면 작은 소리 (효과음 볼륨을 따라요)">
            <span className={styles.chimeLabel}>채팅 알림음</span>
            <button
              type="button"
              className={cx(ui.button, ui.quiet, ui.icon)}
              onClick={() => chatChime.set(!chime)}
              aria-pressed={chime}
              aria-label="채팅 알림음 켜기"
              data-chat-chime
            >
              <PixelIcon name={chime ? "sound" : "mute"} />
            </button>
          </div>
          <div className={styles.row}>
            <p className={cx(styles.now, styles.grow)}>{track ? `♪ ${track.title}` : "음원을 준비하고 있어요"}</p>
            <button
              type="button"
              className={cx(ui.button, ui.quiet, ui.icon)}
              onClick={() => setCreditsOpen(true)}
              aria-label="음원 정보"
            >
              <PixelIcon name="info" />
            </button>
          </div>
        </div>
      )}

      {creditsOpen && <BgmCredits playlists={state.playlists} now={track?.title ?? null} nowFile={state.playing ? (track?.file ?? null) : null} onClose={() => setCreditsOpen(false)} />}
    </section>
  );
}

/** 13번 소리 갈래: [버스, 이름, 설명] */
const BUSES: readonly [SoundBus, string, string][] = [
  ["amb", "환경음", "비·천둥·모닥불·물소리"],
  ["sfx", "효과음", "폭죽·종·놀거리·낚시·채집·사냥 등"],
];

/** CC BY 계열만 저작자·출처를 밝힌다. 그 밖의 곡은 제목과 라이선스만 */
function BgmCredits({ playlists, now, nowFile, onClose }: { playlists: Playlist[]; now: string | null; nowFile: string | null; onClose: () => void }) {
  // 「전곡」은 다른 목록을 모은 것이라 음원 정보에서는 뺀다
  const withTracks = playlists.filter((p) => p.tracks.length > 0 && p.id !== ALL_PLAYLIST_ID);
  const total = withTracks.reduce((n, p) => n + p.tracks.length, 0);
  // 11/18 갈래마다 접기: 처음엔 지금 나오는 곡이 있는 갈래만 펼친다 (없으면 모두 접힘)
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(withTracks.filter((p) => p.tracks.some((t) => t.file === nowFile)).map((p) => p.id)));
  const toggle = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <Dialog title="음원 정보" onClose={onClose}>
      {withTracks.length === 0 ? (
        <p className={styles.creditsEmpty}>아직 음원을 준비하고 있어요. 지금은 조용히 머물러 주세요.</p>
      ) : (
        <div className={styles.credits}>
          <div className={styles.creditsSummary}>
            <p className={styles.creditsNow}>
              <PixelIcon name="note" /> {now ? `지금 재생 중 · ${now}` : "지금은 음악이 멈춰 있어요"}
            </p>
            <p className={styles.creditsMeta}>
              {withTracks.length}개 갈래에 모두 {total}곡이 있어요. 곡을 누르면 그 곡부터 나오고, 같은 갈래 곡이 섞여서 이어져요. 저작자 표시가 필요한 곡은
              저작자와 출처를 함께 적었어요.
            </p>
          </div>
          {withTracks.map((p) => (
            <section key={p.id}>
              <h3 className={styles.creditsHeading}>
                <button type="button" className={styles.creditsFold} onClick={() => toggle(p.id)} aria-expanded={open.has(p.id)}>
                  <span aria-hidden="true">{open.has(p.id) ? "▾" : "▸"}</span> {p.title} <span className={styles.creditsMeta}>{p.tracks.length}곡</span>
                </button>
              </h3>
              {open.has(p.id) && (
              <ul className={styles.creditsList}>
                {p.tracks.map((t, i) => (
                  <li key={t.file} data-now={t.file === nowFile || undefined}>
                    {/* 11/18 곡을 누르면 그 곡부터 틀고 같은 갈래를 섞어서 이어 튼다 */}
                    <button type="button" className={styles.creditsPick} onClick={() => bgm.playTrack(p.id, i)} aria-label={`${t.title} 틀기`}>
                      <PixelIcon name={t.file === nowFile ? "note" : "play"} />
                      <span className={styles.creditsTitle}>{t.title}</span>
                    </button>
                    {needsAttribution(t.license) ? (
                      <span className={styles.creditsMeta}>
                        {t.artist} · {t.license}
                        {t.sourceUrl && (
                          <>
                            {" · "}
                            <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer">
                              출처
                            </a>
                          </>
                        )}
                      </span>
                    ) : (
                      <span className={styles.creditsMeta}>{t.license}</span>
                    )}
                  </li>
                ))}
              </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </Dialog>
  );
}
