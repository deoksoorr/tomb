"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { bridge } from "@/game/bridge";
import { aqMiniCanvas } from "@/game/housing/aquariumArt";
import { errorMessage } from "@/lib/api";
import { aquaApi } from "@/lib/deep/aquaClient";
import { AQ_DEFS, AQ_FISH, AQ_MINIS, AQ_MOB_IDS, aqEncode, aqFishMini, aqMini, aqSizeNote, isAqId, type AqId } from "@/lib/deep/aquaCatalog";
import type { AquaShopStatus, AquaTankView } from "@/lib/deep/aquarium";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { useMe } from "@/lib/hooks/useMe";
import type { NpcFurnRow } from "@/lib/housing/npcFurnShop";
import { houseKnown, NoHouseTalk, rememberHouse } from "../noHouse/NoHouseTalk";
import { NO_HOUSE_BROWSING } from "../noHouse/noHouseText";
import NpcFurniturePanel from "../npcShop/NpcFurniturePanel";
import shop from "../shop/ShopDialog.module.css";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import s from "./aqua.module.css";

// 12/5 달물결 심해 수족관 UI (GameShell이 게임이 뜨면 붙인다 — DeepLayer 옆):
//  - 해변 수족관 문어 E(deep:aqua:shop) → 판매 창: 총무팀 문대리 창과 같은 NPC 가구 상점 판(components/npcShop)에 값만 진주로.
//    집이 없으면 거절 대사 뒤 [그래도 구경만] (사기 단추는 꺼짐) — 시안 v4 aquarium_shop_pc·_nohouse·_phone
//  - 집 안 수조 E(deep:aqua:tank) → 들여다보기 창: 잡은 심해 몬스터 n종 / 전체, 수조에 넣은 미니어처 n/칸, 눌러서 넣기·빼기 (집주인만).
//    PC는 가운데 창, 폰은 아래 시트 + 탭 [수조 n/칸]·[잡은 몬스터 n/전체] — 시안 v3 aquarium_ui

const SHOP_HELLO = "뻐끔. 심해 친구들이 살 집, 골라 가요.";
const SHOP_FOOT = "집이 있어야 살 수 있어요 · 산 가구는 가구 가방으로 들어가요";
const pearlFmt = { fmt: (n: number) => `진주 ${n.toLocaleString("ko-KR")}`, aria: (n: number) => `진주 ${n}개` };

export default function AquaLayer() {
  const [shopOpen, setShopOpen] = useState(false);
  const [tank, setTank] = useState<{ house: string; u: string; item: AqId; mine: boolean } | null>(null);
  useBridgeEvent("deep:aqua:shop", () => setShopOpen(true));
  useBridgeEvent("deep:aqua:tank", (e) => {
    if (isAqId(e.item)) setTank({ house: e.house, u: e.u, item: e.item, mine: e.mine });
  });
  return (
    <>
      {shopOpen && <AquaShopDialog onClose={() => setShopOpen(false)} />}
      {tank && <AquaTankDialog key={`${tank.house}:${tank.u}`} {...tank} onClose={() => setTank(null)} />}
    </>
  );
}

// ── 판매 창 ──

function AquaShopDialog({ onClose }: { onClose: () => void }) {
  const { me } = useMe();
  const [status, setStatus] = useState<AquaShopStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [browse, setBrowse] = useState(false);
  const [waited, setWaited] = useState(false);

  const load = useCallback(
    (live: () => boolean = () => true) =>
      aquaApi
        .shop()
        .then((r) => {
          if (!live()) return;
          setStatus(r);
          rememberHouse(r.house);
          setLoadError(null);
        })
        .catch((e: unknown) => {
          if (live()) setLoadError(errorMessage(e));
        }),
    [],
  );
  useEffect(() => {
    let live = true;
    void load(() => live);
    const t = window.setTimeout(() => setWaited(true), 600);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [load]);

  async function buy(row: NpcFurnRow) {
    setPending(row.id);
    setNotice(null);
    try {
      const r = await aquaApi.buy(row.id);
      setStatus(r);
      bridge.emit("forage:coin");
      setNotice(`${r.got} 하나를 가구 가방에 넣었어요. 집에서 꺼내 놓아요.`);
    } catch (e) {
      setNotice(errorMessage(e));
      void load();
    } finally {
      setPending(null);
    }
  }

  const house = status ? status.house : houseKnown();
  const noHouse = house === false;
  if (noHouse && !browse) return <NoHouseTalk who="octo" onBrowse={() => setBrowse(true)} onClose={onClose} />;
  if (house === null && !loadError && !waited) return null;
  const pearls = status?.pearls ?? null;
  return (
    <Dialog title="수족관 문어" onClose={onClose} className={shop.window}>
      <div className={shop.shop}>
        <div className={shop.top}>
          <p className={shop.balance}>
            내 진주 <strong>{pearls === null ? "–" : pearls.toLocaleString("ko-KR")}</strong>
          </p>
          <p className={shop.topHint}>{noHouse ? NO_HOUSE_BROWSING : SHOP_HELLO}</p>
        </div>
        {loadError && !status && <p className={ui.error}>{loadError}</p>}
        <NpcFurniturePanel
          rows={status?.furn ?? (loadError ? [] : null)}
          points={pearls}
          signedIn={!!me}
          noHouse={noHouse}
          pending={pending}
          onBuy={(r) => void buy(r)}
          onPick={() => setNotice(null)}
          listLabel="파는 수족관"
          loadingText="수족관을 꺼내 오는 중…"
          money={pearlFmt}
          notes={(id) => (isAqId(id) ? [aqSizeNote(id)] : [])}
        />
        <p className={shop.notice} role="status">
          {notice ?? SHOP_FOOT}
        </p>
      </div>
    </Dialog>
  );
}

// ── 들여다보기 창 ──

/** 미니어처 그림 (못 잡은 것은 그림자) */
function Mini({ id, scale, sil }: { id: string; scale: number; sil?: boolean }) {
  const url = useMemo(() => aqMiniCanvas(id, scale, sil ? 0x34362e : undefined)?.toDataURL() ?? null, [id, scale, sil]);
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element -- 캔버스로 만든 dataURL 픽셀아트
  return <img src={url} alt="" className={s.miniImg} draggable={false} />;
}

function AquaTankDialog({ house, u, item, mine, onClose }: { house: string; u: string; item: AqId; mine: boolean; onClose: () => void }) {
  const phone = useMediaQuery("(max-width: 560px)");
  const def = AQ_DEFS[item];
  const [view, setView] = useState<AquaTankView | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<0 | 1>(0);

  useEffect(() => {
    let live = true;
    aquaApi
      .tank(house, u)
      .then((v) => {
        if (!live) return;
        setView(v);
        setPicks(v.picks);
      })
      .catch((e: unknown) => live && setErr(errorMessage(e)));
    return () => {
      live = false;
    };
  }, [house, u]);

  const caught = view?.caught ?? [];
  const fish = view?.fish ?? [];
  const canEdit = !!view?.mine && mine;
  const total = AQ_MOB_IDS.length;
  const has = (id: string) => (aqMini(id)?.kind === "fish" ? fish.includes(id.slice(3)) : caught.includes(id));

  function toggle(id: string) {
    if (!canEdit || !has(id)) return;
    if (picks.includes(id)) {
      setMsg(null);
      setPicks(picks.filter((x) => x !== id));
    } else if (picks.length >= def.minis) setMsg("칸이 다 찼어요. 넣은 미니어처를 눌러 빼고 넣어요.");
    else {
      setMsg(null);
      setPicks([...picks, id]);
    }
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const v = await aquaApi.fill(house, u, picks);
      bridge.emit("deep:aqua:filled", { u, value: aqEncode(v.picks) });
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const slots = (
    <div className={s.slots} role="list" aria-label="수조에 넣은 미니어처">
      {Array.from({ length: def.minis }, (_, i) => {
        const id = picks[i];
        return (
          <button
            key={i}
            type="button"
            role="listitem"
            className={s.slot}
            disabled={!canEdit}
            aria-label={id ? `${aqMini(id)?.name ?? id}, 눌러서 빼기` : "빈 칸"}
            onClick={() => (id ? toggle(id) : phone && canEdit && setTab(1))}
          >
            {id ? <Mini id={id} scale={phone ? 3 : 4} /> : <span className={s.plus}>+</span>}
          </button>
        );
      })}
    </div>
  );
  const cell = (id: string) => {
    const m = aqMini(id)!;
    const got = has(id);
    const on = picks.includes(id);
    return (
      <li key={id}>
        <button
          type="button"
          className={s.cell}
          data-got={got || undefined}
          aria-pressed={on}
          disabled={!canEdit || !got}
          aria-label={got ? `${m.name}${on ? ", 넣음" : ""}` : "아직 못 잡은 몬스터"}
          onClick={() => toggle(id)}
        >
          {on && <span className={s.check}>✓</span>}
          {got && m.kind === "boss" && <span className={s.boss}>★보스</span>}
          <span className={s.cellArt}>
            <Mini id={id} scale={phone ? 2 : 3} sil={!got} />
          </span>
          <span className={s.cellName}>{got ? m.name : "???"}</span>
        </button>
      </li>
    );
  };
  const fishIds = AQ_FISH.map((f) => aqFishMini(f.key));
  const grid = (
    <>
      <p className={s.label}>{canEdit ? "잡은 심해 몬스터 (눌러서 넣기·빼기)" : "집주인이 잡은 심해 몬스터"}</p>
      <ul className={s.grid}>{AQ_MINIS.filter((m) => m.kind !== "fish").map((m) => cell(m.id))}</ul>
      <p className={s.label}>동료 물고기</p>
      <ul className={s.grid}>{fishIds.map(cell)}</ul>
      <p className={s.hint}>{phone ? "눌러서 넣기·빼기 · 못 잡은 몬스터는 그림자만 보여요" : "못 잡은 몬스터는 그림자만 보여요"}</p>
    </>
  );
  const buttons = canEdit && (
    <div className={s.actions}>
      <button type="button" className={ui.button} disabled={busy || !picks.length} onClick={() => setPicks([])}>
        모두 빼기
      </button>
      <button type="button" className={cx(ui.button, s.keep)} disabled={busy} onClick={() => void save()}>
        {busy ? "넣는 중…" : "이대로 두기"}
      </button>
    </div>
  );
  const progress = (
    <div className={s.progress}>
      <div className={s.progLine}>
        <b>
          {canEdit ? "지금까지 잡은 심해 몬스터" : "집주인이 잡은 심해 몬스터"} {caught.length}종
        </b>
        <span>/ 전체 {total}종</span>
      </div>
      <span className={s.bar} aria-hidden="true">
        <span style={{ width: `${Math.round((caught.length / Math.max(1, total)) * 100)}%` }} />
      </span>
    </div>
  );

  return (
    <Dialog title={`${def.name} · ${def.w}×${def.h}, 미니어처 ${def.minis}`} onClose={onClose} className={cx(s.tank, phone && s.sheet)} fitHeight>
      <div className={s.wrap}>
        {err && <p className={ui.error}>{err}</p>}
        {!view && !err && <p className={s.hint}>수조 안을 들여다보는 중…</p>}
        {view && !phone && (
          <>
            {progress}
            <p className={s.label} data-strong>
              수조에 넣은 미니어처 {picks.length}/{def.minis}
            </p>
            {slots}
            {canEdit && grid}
            {!canEdit && <p className={s.hint}>집주인이 고른 미니어처가 헤엄치고 있어요.</p>}
          </>
        )}
        {view && phone && (
          <>
            <div className={s.tabs} role="tablist" aria-label="들여다보기">
              <button type="button" role="tab" aria-selected={tab === 0} className={s.tab} onClick={() => setTab(0)}>
                수조 {picks.length}/{def.minis}
              </button>
              <button type="button" role="tab" aria-selected={tab === 1} className={s.tab} onClick={() => setTab(1)}>
                {canEdit ? "잡은 몬스터" : "집주인 기록"} {caught.length}/{total}
              </button>
            </div>
            {tab === 0 ? (
              <>
                {slots}
                <p className={s.hint}>{canEdit ? "빈 칸을 누르면 [잡은 몬스터]에서 골라요" : "집주인이 고른 미니어처가 헤엄치고 있어요."}</p>
              </>
            ) : (
              <div className={s.scroll}>{canEdit ? grid : progress}</div>
            )}
          </>
        )}
        {msg && (
          <p className={s.msg} role="status">
            {msg}
          </p>
        )}
        {view && (!phone || tab === 0 || canEdit) && buttons}
      </div>
    </Dialog>
  );
}
