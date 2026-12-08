"use client";

import { useEffect, useState, type FormEvent } from "react";
import { channelStatus, type ChannelInfo, type ChannelStatus, type MapId } from "@tomb/protocol";
import { bridge } from "@/game/bridge";
import { lastChannel } from "@/lib/channelHistory";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { isChannelSelectable, useLobby, visibleChannels } from "@/lib/hooks/useLobby";
import { useMyHouseChannel } from "@/lib/hooks/useMyHouseChannel";
import { aloneLine, elsewhereCount, elsewhereLine, hereLabel } from "@/lib/peerPreview";
import { useStaffPeople } from "@/lib/hooks/useStaffPeople";
import { channelPlaceNames, otherMapNames } from "@/lib/staffPeople";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import { InfoCard, TipList } from "../ui/InfoBlocks";
import { watchMoreBelow } from "../ui/moreBelow";
import PixelIcon from "../ui/PixelIcon";
import ui from "../ui/ui.module.css";
import styles from "./ChannelMenu.module.css";

const STATUS_TEXT: Record<ChannelStatus, string> = { ok: "여유", busy: "혼잡", full: "만석" };
/** 같이 있는 사람 목록을 다시 묻는 간격 */
const PEERS_POLL_MS = 5_000;

type Props = {
  onClose: () => void;
  /** 내 묘비가 있는 채널들 (묘비마다 하나, 겹칠 수 있다) */
  graveChannels?: readonly number[];
};

/** staff = names 중 운영자 수 (채널 인원에 없다) */
type Peers = { names: string[]; map: MapId; staff: number };

/** 지금 맵에 보이는 사람들 닉네임과 그 맵 (게임에 물어본다) */
function usePeerNames(): Peers | null {
  const [peers, setPeers] = useState<Peers | null>(null);
  useBridgeEvent("peers:list", (p) => setPeers({ names: p.names, map: p.map ?? "village", staff: p.staff ?? 0 }));
  useEffect(() => {
    bridge.emit("peers:ask");
    const t = setInterval(() => bridge.emit("peers:ask"), PEERS_POLL_MS);
    return () => clearInterval(t);
  }, []);
  return peers;
}

/**
 * 게임 안 채널 이동. 캐릭터 위치는 게임이 유지한다.
 * 채널마다 큰 카드(인원 막대·혼잡도·지금 여기/마지막에 있던 채널/내 집/내 묘비, 지금 채널은 같이 있는 사람 미리보기)와 채널 안내
 */
export default function ChannelMenu({ onClose, graveChannels = [] }: Props) {
  const lobby = useLobby();
  const status = useBridgeValue("net:status");
  const current = status?.channel ?? null;
  const [choice, setChoice] = useState<number | null>(null);
  const [previous] = useState(() => lastChannel(current));
  const houseCh = useMyHouseChannel();
  const peers = usePeerNames();
  // 11/20 운영자에게만: 이 채널 다른 맵(·실내)에 있는 사람 이름 전부 (일반 유저는 「이 맵이 아닌 곳에 N명」만)
  const staff = !!useBridgeValue("me:staff")?.on;
  const staffPeople = useStaffPeople(staff, 10_000).data;
  // 평소에는 채널 몇 개만 열려 있다(붐비면 자동으로 더 열린다). 닫힌 채널이라도 내 집·내 묘비·지금 채널은 보여 준다
  // 12/7 운영자는 사람이 있는 채널도 (닫혔어도 — 명단은 모든 채널)
  const staffList = staff && staffPeople?.reached ? staffPeople.people : null;
  const mine = [houseCh, current, ...graveChannels, ...(staffList ?? []).map((p) => p.ch)];

  // 골라 둔 채널이 그사이 가득 차면 선택을 푼다
  if (choice !== null && lobby.lobby && !isChannelSelectable(lobby.lobby, choice, mine, staff)) setChoice(null);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (choice === null) return;
    bridge.emit("channel:switch", { channel: choice });
    onClose();
  }

  const channels = visibleChannels(lobby.lobby, mine);
  const threshold = lobby.lobby?.threshold;
  const graveCount = (id: number) => graveChannels.filter((c) => c === id).length;

  function card(ch: ChannelInfo) {
    const st = channelStatus(ch, threshold);
    const here = ch.id === current;
    // 11/20 운영자는 정원 밖: 만석 채널도 고른다
    const disabled = (st === "full" && !staff) || here;
    const fill = ch.cap > 0 ? Math.min(100, Math.round((ch.count / ch.cap) * 100)) : 0;
    const graves = graveCount(ch.id);
    const left = Math.max(0, ch.cap - ch.count);
    return (
      <label key={ch.id} className={styles.card} data-status={st} data-here={here || undefined} data-disabled={disabled || undefined}>
        <input
          type="radio"
          name="channel"
          className="visually-hidden"
          checked={choice === ch.id}
          disabled={disabled}
          onChange={() => setChoice(ch.id)}
        />
        <span className={styles.top}>
          <span className={styles.chName}>{ch.id}채널</span>
          <span className={styles.status} data-status={here ? "here" : st}>
            {here ? "지금 여기" : STATUS_TEXT[st]}
          </span>
        </span>
        <span className={styles.meter} aria-hidden="true">
          <span className={styles.meterFill} data-status={st} style={{ width: `${fill}%` }} />
        </span>
        <span className={styles.count}>
          {ch.count}/{ch.cap}명 · {st === "full" ? (staff ? "꽉 찼지만 운영자는 들어가요" : "자리가 없어요") : `${left}자리 남음`}
        </span>
        {(previous === ch.id || houseCh === ch.id || graves > 0) && (
          <span className={styles.badges}>
            {previous === ch.id && <span className={styles.badge}>마지막에 있던 채널</span>}
            {houseCh === ch.id && (
              <span className={styles.badge} data-kind="house">
                <PixelIcon name="house" size={10} /> 내 집
              </span>
            )}
            {graves > 0 && (
              <span className={styles.badge} data-kind="grave">
                <PixelIcon name="grave" size={10} /> 내 묘비{graves > 1 ? ` ${graves}` : ""}
              </span>
            )}
          </span>
        )}
        {here && <PeerPreview peers={peers} channelCount={ch.count} meStaff={staff} others={staffList && peers ? otherMapNames(staffList, ch.id, peers.map) : null} />}
        {/* 12/7 운영자: 다른 채널 카드에도 그 채널 사람을 곳마다 전부 */}
        {!here && staffList && <StaffChannelPeers groups={channelPlaceNames(staffList, ch.id)} />}
      </label>
    );
  }

  return (
    <Dialog title="채널 이동" onClose={onClose}>
      <form className={styles.form} onSubmit={submit}>
        <div ref={watchMoreBelow} className={cx(styles.scroll, "more-fade")}>
          <div className={styles.legend}>
            {lobby.lobby && (
              <span className={styles.total}>
                전체 접속 {lobby.lobby.total}명 · 열린 채널 {lobby.lobby.channels.filter((c) => c.open).length}개
              </span>
            )}
          </div>
          {lobby.status === "loading" && !lobby.lobby && <p className={styles.note}>채널 목록을 불러오는 중…</p>}
          {lobby.status === "unreachable" && <p className={styles.note}>지금은 채널 정보를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>}
          <fieldset className={styles.cards}>
            <legend className="visually-hidden">채널</legend>
            {channels.map(card)}
          </fieldset>

          {/* 11/24 채널 안내는 꼭 알아야 할 두 줄만 (자동으로 열리는 채널·혼잡/만석 뜻·자리 유지는 화면만 봐도 안다) */}
          <InfoCard title="채널 안내" icon="info">
            <TipList
              tips={[
                "채팅은 같은 채널이면 마을, 캠핑장, 바닷가, 사냥터 어디서든 함께 봐요.",
                "내 집, 포구 오두막, 내 묘비는 만든 채널에만 있어요.",
              ]}
            />
          </InfoCard>
        </div>
        <div className={styles.footer}>
          <button type="submit" className={cx(ui.button, ui.primary, styles.go)} disabled={choice === null}>
            {choice !== null ? `${choice}채널로 이동` : "옮길 채널을 골라 주세요"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** 지금 채널 카드 안: 같이 있는 사람 닉네임 전부와 총 인원 */
function PeerPreview({ peers, channelCount, meStaff, others }: { peers: Peers | null; channelCount: number; meStaff: boolean; /** 운영자만: 다른 맵·실내 이름 */ others: { label: string; names: string[] }[] | null }) {
  if (peers === null) return <span className={styles.peers}>같이 있는 사람을 살펴보는 중…</span>;
  const { names, map } = peers;
  // 11/17 게임은 지금 맵에 보이는 사람만 안다 → 채널 인원과 견줘 다른 곳에 있는 사람도 알려 준다
  // 11/20 채널 인원엔 운영자가 없다 → 나(운영자)를 더하고, 보이는 운영자는 빼고 견준다
  const elsewhere = elsewhereCount(channelCount + (meStaff ? 1 : 0), names.length - peers.staff);
  if (others) return <StaffPeers names={names} map={map} others={others} />;
  if (names.length === 0) return <span className={styles.peers}>{aloneLine(map, elsewhere)}</span>;
  const more = elsewhereLine(elsewhere);
  return (
    <span className={styles.peers}>
      <span className={styles.peersLabel}>{hereLabel(map, names.length)}</span>
      <span className={styles.names}>
        {names.map((n, i) => (
          <span key={`${n}-${i}`} className={styles.peerName}>
            {n}
          </span>
        ))}
      </span>
      {more && <span className={styles.more}>{more}</span>}
    </span>
  );
}

/** 12/7 운영자: 다른 채널 카드 — 그 채널 사람을 곳(맵·실내)마다 전부 (운영자 명단, 10초마다) */
function StaffChannelPeers({ groups }: { groups: { label: string; names: string[] }[] }) {
  if (!groups.length) return <span className={styles.peers}>지금 이 채널엔 아무도 없어요.</span>;
  return (
    <span className={styles.peers}>
      {groups.map((g) => (
        <span key={g.label} className={styles.peerGroup}>
          <span className={styles.peersLabel}>
            {g.label} {g.names.length}명
          </span>
          <span className={styles.names}>
            {g.names.map((n, i) => (
              <span key={`${n}-${i}`} className={styles.peerName}>
                {n}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}

/** 11/20 운영자: 지금 맵 사람과 다른 맵·실내 사람을 곳마다 전부 (외 몇 명으로 줄이지 않는다) */
function StaffPeers({ names, map, others }: { names: string[]; map: MapId; others: { label: string; names: string[] }[] }) {
  const groups = [...(names.length ? [{ label: hereLabel(map, names.length), names }] : []), ...others.map((g) => ({ label: `${g.label} ${g.names.length}명`, names: g.names }))];
  if (!groups.length) return <span className={styles.peers}>지금은 이 채널에 나 혼자 있어요.</span>;
  return (
    <span className={styles.peers}>
      {groups.map((g) => (
        <span key={g.label} className={styles.peerGroup}>
          <span className={styles.peersLabel}>{g.label}</span>
          <span className={styles.names}>
            {g.names.map((n, i) => (
              <span key={`${n}-${i}`} className={styles.peerName}>
                {n}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
