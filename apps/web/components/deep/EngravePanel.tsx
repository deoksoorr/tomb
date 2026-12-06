"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { request, errorMessage } from "@/lib/api";
import {
  decodeEg,
  EG_CARVE_PEARLS,
  EG_KIND_LABEL,
  EG_NAME,
  EG_SLOT_LABEL,
  EG_TIER_COLORS,
  EG_TIER_NAMES,
  EG_TIER_ODDS,
  EG_TIERS,
  EG_UP_ODDS,
  EG_UP_SEALS,
  egUpSeals,
  egKindOf,
  egOdds,
  egRangeText,
  egSlotOptsText,
  egText,
  egValText,
  type EgAction,
  type EgKind,
  type EgSlot,
  type EgTier,
  type Engrave,
} from "@/lib/deep/engrave";
import type { EngraveResponse } from "@/lib/deep/engraveService";
import { gearById } from "@/lib/rpg/catalog";
import type { RpgView } from "@/lib/rpg/types";
import { playDeep } from "@/game/deep/deepAudio";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import s from "./engrave.module.css";

// 12/5 슬롯 각인 패널 (사냥 장비창 칸 아래 [슬롯 각인]). 시안 deepsea-v3 engrave_slot_pc·engrave_slot_pick_pc·engrave_odds_pc(폰 포함) 틀 그대로.
// PC는 가방 자리(오른쪽)를, 폰은 세트 칩 아래를 이 패널이 채운다. 굴림은 서버(app/api/deep/engrave) — 화면은 결과만 보여 준다.
//  - 지금 슬롯 각인 카드 → 등급 확률 막대 → [새기기/다시 새기기 진주 150] [등급 올리기 인장 1 (60·30·10%, 실패하면 인장만)]
//  - 다시 새기기 결과: 지금 VS 새 것 → [이전 것 그대로 둘게요] [새 것으로 바꿀게요] (창을 닫으면 「이전 것 그대로」)
//  - [확률 보기]: 칸 탭 4개, 옵션 × 등급 확률 표 그대로 (lib/deep/engrave egOdds) + 등급 올리기 확률
//  - 12/6 효과 바꾸기는 없앴다 (그때 만든 각인은 그대로)

const post = (data: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
const call = (a: EgAction) => request<EngraveResponse>("/api/deep/engrave", post(a));
const fmt = (n: number) => n.toLocaleString("ko-KR");
/** 새 각인을 보여 주기 전 「?」 시간 (등급마다 조금씩 길게 — 심연은 붉게, 해구는 금빛으로 달아오른 뒤 터진다) */
const REVEAL_MS = [650, 850, 1300, 1700] as const;
/** 등급 올리기 두근 시간 (성공·실패를 보여 주기 전) */
const UP_MS = 900;
const pctOf = (p: number) => `${Math.round(p * 100)}%`;

export function Pearl({ r = 7 }: { r?: number }) {
  return <span className={s.pearl} style={{ width: r * 2, height: r * 2 }} aria-hidden="true" />;
}
/** 결재권자의 인장 (보라 손잡이 · 붉은 도장면) */
export function Seal({ h = 16 }: { h?: number }) {
  return (
    <svg className={s.seal} width={(h * 7) / 8} height={h} viewBox="0 0 7 8" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="0" width="3" height="1" fill="#b8a0f0" />
      <rect x="1" y="1" width="5" height="4" fill="#6a4cc0" />
      <rect x="2" y="1" width="1" height="3" fill="#9a82e8" />
      <rect x="1" y="5" width="5" height="1" fill="#2e2050" />
      <rect x="0" y="6" width="7" height="2" fill="#8a1c2c" />
      <rect x="3" y="6" width="1" height="1" fill="#f2c64a" />
    </svg>
  );
}

function Chip({ tier, big }: { tier: number; big?: boolean }) {
  return (
    <span className={s.chip} data-tier={tier} data-big={big || undefined}>
      {EG_TIER_NAMES[tier]}
    </span>
  );
}

const tierStyle = (tier: number) =>
  ({ "--t": EG_TIER_COLORS[tier].line, "--tg": EG_TIER_COLORS[tier].glow, "--td": EG_TIER_COLORS[tier].deep }) as CSSProperties;

function Card({
  tag,
  e,
  extra,
  fresh,
  fx,
}: {
  tag: string;
  e: Engrave;
  /** 예전 칸 옵션 줄 자리 (지금은 막대 아래 한 번만 — 안 쓴다) */
  slot?: EgSlot;
  phone?: boolean;
  extra?: ReactNode;
  fresh?: boolean;
  fx?: "up" | "fail" | null;
}) {
  return (
    <div className={s.card} data-tier={e.tier} data-fresh={fresh || undefined} data-fx={fx || undefined} style={tierStyle(e.tier)}>
      <div className={s.cardTop}>
        <span className={s.cardTag}>{tag}</span>
        <Chip tier={e.tier} />
      </div>
      <div className={s.cardMain}>
        <b className={s.eff}>{egText(e)}</b>
        {extra}
      </div>
      <div className={s.range}>{egRangeText(e.opt)}</div>
      {(fresh || fx === "up") && e.tier >= 2 && (
        <span className={s.stamp} data-tier={e.tier} aria-hidden="true">
          {EG_TIER_NAMES[e.tier]}
        </span>
      )}
    </div>
  );
}

function OddsIcon() {
  return (
    <span className={s.oddsIc} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

/** [확률 보기] 창 — 칸 탭 4개, 옵션 × 등급 확률 (게임에 그대로 공개) + 등급 올리기 확률 */
export function EngraveOdds({ kind: kind0, phone, onClose }: { kind: EgKind; phone: boolean; onClose: () => void }) {
  const [kind, setKind] = useState<EgKind>(kind0);
  const rows = egOdds(kind);
  const W = rows.reduce((a, r) => a + r.weight, 0);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);
  return (
    <div className={s.oddsOv} data-phone={phone || undefined} onClick={onClose}>
      <section role="dialog" aria-label={`${EG_NAME} 확률`} className={s.oddsBox} onClick={(e) => e.stopPropagation()}>
        <div className={s.head}>
          <b className={s.title}>{EG_NAME} 확률</b>
          <button type="button" className={cx(ui.button, s.close)} onClick={onClose}>
            닫기
          </button>
        </div>
        <div className={s.note}>
          옵션은 칸마다 무게가 달라요(센 옵션일수록 드물어요).{phone ? <br /> : " "}등급은{" "}
          {EG_TIERS.map((t) => (
            <span key={t}>
              <span style={{ color: EG_TIER_COLORS[t].line }}>
                {EG_TIER_NAMES[t]} {pctOf(EG_TIER_ODDS[t])}
              </span>
              {t < 3 ? " · " : ""}
            </span>
          ))}
        </div>
        <div role="tablist" aria-label="슬롯 각인 칸" className={s.oddsTabs}>
          {(Object.keys(EG_KIND_LABEL) as EgKind[]).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={k === kind} className={cx(ui.button, s.oddsTab)} onClick={() => setKind(k)}>
              {EG_KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <div className={s.oddsTable}>
          <div className={s.oddsCap}>
            <b>{EG_KIND_LABEL[kind]} 칸</b>
            <span>
              {kind === "acc" ? "장신구 1 · 2 두 칸 각각 · " : ""}옵션 {rows.length}개
            </span>
          </div>
          <div className={s.oddsRow} data-head>
            <span className={s.oddsName}>옵션 (이 옵션 합계)</span>
            {EG_TIERS.map((t) => (
              <span key={t} className={s.oddsCell}>
                <Chip tier={t} big />
              </span>
            ))}
          </div>
          {rows.map((r) => (
            <div key={r.opt} className={s.oddsRow} data-life={r.group === "life" || undefined}>
              <span className={s.oddsName}>
                <b>{r.name}</b>
                <small>
                  {r.group === "life" ? "생활 · " : ""}
                  {r.total}
                  {!phone && ` (무게 ${r.weight}/${W})`}
                </small>
              </span>
              {EG_TIERS.map((t) => (
                <span key={t} className={s.oddsCell}>
                  <span style={{ color: EG_TIER_COLORS[t].line }}>{egValText(r.opt, t)}</span>
                  <b>{r.pct[t]}</b>
                </span>
              ))}
            </div>
          ))}
        </div>
        <div className={s.upOdds}>
          <b>등급 올리기</b>
          <span>{EG_UP_ODDS.map((p, i) => `${EG_TIER_NAMES[i]}→${EG_TIER_NAMES[i + 1]} ${pctOf(p)} (인장 ${EG_UP_SEALS[i]})`).join(" · ")}</span>
          <span>실패하면 인장만 사라지고 등급은 그대로예요.</span>
        </div>
        <p className={s.foot}>
          생활 옵션은 여러 칸에 새겨도 해구 한 칸 값까지만 더해져요.{phone ? <br /> : " "}받는 피해·쿨타임 감소는 세트 장비와 합쳐 40%까지예요.
        </p>
      </section>
    </div>
  );
}

type Mode = "main" | "pick";

export default function EngravePanel({
  view,
  slot,
  phone,
  onClose,
  onView,
}: {
  view: RpgView;
  slot: EgSlot;
  phone: boolean;
  onClose: () => void;
  onView: (v: RpgView) => void;
}) {
  const c = view.character;
  const dp = c.dp;
  const cur = decodeEg(dp?.eg?.[slot]);
  const pend = dp?.ep && dp.ep.s === slot ? decodeEg(dp.ep.v) : null;
  const pearls = dp?.pr ?? 0;
  const seals = dp?.sl ?? 0;
  const [mode, setMode] = useState<Mode>(pend ? "pick" : "main");
  const [odds, setOdds] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  /** 새 결과를 「?」로 가렸다가 보여 주는 중 */
  const [hide, setHide] = useState(false);
  /** 등급 올리기 두근 → 성공(up)·실패(fail) */
  const [upFx, setUpFx] = useState<"wait" | "up" | "fail" | null>(null);
  const [toast, setToast] = useState<{ e: Engrave; kind: "new" | "up" | "fail" } | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);
  // 다른 칸으로 바꾸면 처음 화면 — 부모가 key={칸}으로 새로 만든다
  const kind = egKindOf(slot);
  const wid = c.equip[slot];
  const worn = wid ? gearById(wid)?.name : null;

  const after = (t: number, f: () => void) => {
    timers.current.push(window.setTimeout(f, t));
  };
  const showToast = (e: Engrave, k: "new" | "up" | "fail", ms = 2600) => {
    setToast({ e, kind: k });
    after(ms, () => setToast(null));
  };

  async function run(a: EgAction, ok?: (r: EngraveResponse) => void): Promise<boolean> {
    setBusy(true);
    setMsg(null);
    try {
      const r = await call(a);
      ok?.(r);
      onView(r.view);
      return true;
    } catch (e) {
      setMsg(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const reveal = (e: Engrave) => {
    setHide(true);
    playDeep("rw:reroll");
    after(REVEAL_MS[e.tier], () => {
      setHide(false);
      playDeep(e.tier === 3 ? "rw:engraveTrench" : e.tier === 2 ? "rw:engraveAbyss" : e.tier === 1 ? "rw:engraveDeep" : "rw:engraveShallow");
      if (e.tier >= 2) showToast(e, "new");
    });
  };

  const carve = () =>
    run({ type: "carve", slot }, (r) => {
      if (!r.result) return;
      if (r.pending) setMode("pick");
      reveal(r.result);
    });
  const upgrade = () => {
    setUpFx("wait");
    void run({ type: "up", slot }, (r) => {
      const e = r.result;
      after(UP_MS, () => {
        if (!e) return setUpFx(null);
        setUpFx(r.failed ? "fail" : "up");
        playDeep(r.failed ? "rw:upFail" : e.tier === 3 ? "rw:engraveTrench" : "rw:upgrade");
        showToast(e, r.failed ? "fail" : "up", r.failed ? 2200 : 2600);
        after(1400, () => setUpFx(null));
      });
    }).then((ok) => {
      if (!ok) setUpFx(null);
    });
  };
  const close = () => {
    // 고르기 전에 닫으면 「이전 것 그대로」 (서버 대기 결과를 버린다)
    if (pend)
      void call({ type: "pick", slot, keep: "old" })
        .then((r) => onView(r.view))
        .catch(() => undefined);
    onClose();
  };

  const head = (
    <>
      <div className={s.head}>
        <b className={s.title}>{mode === "pick" ? `${EG_SLOT_LABEL[slot]} 칸 · 다시 새기기 결과` : `${EG_SLOT_LABEL[slot]} 칸 ${EG_NAME}`}</b>
        <button type="button" className={cx(ui.button, s.close)} onClick={close}>
          닫기
        </button>
      </div>
      <div className={s.wallet}>
        <span className={s.worn}>{worn ? `지금 낀 장비: ${worn}` : "지금 낀 장비 없음"}</span>
        <Pearl />
        <b>진주 {fmt(pearls)}</b>
        <span className={s.sealN}>
          <Seal />
          <b>결재권자의 인장 {fmt(seals)}</b>
        </span>
      </div>
      <div className={s.info}>
        <span className={s.dia} aria-hidden="true" />
        {EG_NAME}은 칸에 붙어요 · 장비를 바꿔 껴도 그대로예요
      </div>
    </>
  );

  const oddsBtn = (
    <button type="button" className={cx(ui.button, s.oddsBtn)} data-on={odds || undefined} onClick={() => setOdds(true)}>
      <OddsIcon />
      확률 보기
    </button>
  );

  const bar = (
    <div>
      <div className={s.barHead}>
        <span>새기기·다시 새기기 등급 확률</span>
        {phone && oddsBtn}
      </div>
      <div className={s.bar} aria-hidden="true">
        {EG_TIER_ODDS.map((p, i) => (
          <span key={i} style={{ flex: p * 100, background: EG_TIER_COLORS[i].line }} />
        ))}
      </div>
      <div className={s.barText}>
        {EG_TIER_ODDS.map((p, i) => (
          <span key={i} style={{ color: EG_TIER_COLORS[i].line }}>
            {EG_TIER_NAMES[i]} {pctOf(p)}
          </span>
        ))}
      </div>
      <div className={s.opts}>{egSlotOptsText(slot)}</div>
    </div>
  );

  let body: ReactNode;
  if (mode === "pick" && pend) {
    const changed = cur ? [cur.tier !== pend.tier ? "등급" : null, cur.opt !== pend.opt ? "옵션" : null].filter(Boolean) : [];
    const better = cur && pend.tier > cur.tier;
    body = (
      <>
        <div className={s.pickTitle}>
          <b>어느 {EG_NAME}을 남길까요?</b>
          <span>새 결과와 이전 것 중 하나만 남아요</span>
        </div>
        {cur && <Card tag={`지금 ${EG_NAME}`} e={cur} slot={slot} phone={phone} />}
        <div className={s.vs}>VS</div>
        {hide ? (
          <div className={s.mystery} data-tier={pend.tier}>
            <span>?</span>
          </div>
        ) : (
          <Card
            tag={`새 ${EG_NAME}`}
            e={pend}
            slot={slot}
            phone={phone}
            fresh
            extra={
              changed.length ? (
                <b className={s.changed} data-up={better || undefined}>
                  {better ? `▲ ${EG_TIER_NAMES[pend.tier]}` : `${changed.join("·")} 바뀜`}
                </b>
              ) : (
                <b className={s.same}>지금과 같아요</b>
              )
            }
          />
        )}
        <div className={s.two}>
          <button
            type="button"
            className={cx(ui.button, s.btn)}
            disabled={busy || hide}
            onClick={() => run({ type: "pick", slot, keep: "old" }, () => setMode("main"))}
          >
            이전 것 그대로 둘게요
          </button>
          <button
            type="button"
            className={cx(ui.button, s.btn, s.primary)}
            disabled={busy || hide}
            onClick={() => run({ type: "pick", slot, keep: "new" }, () => setMode("main"))}
          >
            새 것으로 바꿀게요
          </button>
        </div>
        <p className={s.foot} data-center>
          진주 {EG_CARVE_PEARLS}은 이미 냈어요 · 창을 닫으면 「이전 것 그대로」로 남아요
        </p>
      </>
    );
  } else {
    const upTo = cur && cur.tier < 3 ? ({ opt: cur.opt, tier: (cur.tier + 1) as EgTier } as Engrave) : null;
    const upP = cur && cur.tier < 3 ? EG_UP_ODDS[cur.tier] : 0;
    const carveLabel = cur ? "다시 새기기" : "새기기";
    const carveSub = cur
      ? phone
        ? "새 것·이전 것\n중 골라요"
        : "새 결과와 이전 것 중 골라요"
      : phone
        ? "옵션·등급\n무게대로"
        : "그 칸 옵션 중 하나와 등급이 무게대로 나와요";
    const upLabel = upTo ? `등급 올리기${phone ? "" : `  ${EG_TIER_NAMES[cur!.tier]} → ${EG_TIER_NAMES[upTo.tier]}`}` : "등급 올리기";
    const upSub = upTo
      ? phone
        ? `${EG_TIER_NAMES[cur!.tier]} → ${EG_TIER_NAMES[upTo.tier]} ${pctOf(upP)}\n실패하면 인장만`
        : `${egText(cur!)} → ${egValText(upTo.opt, upTo.tier)} · 성공 ${pctOf(upP)} · 실패하면 인장만 사라져요`
      : cur
        ? "이미 해구예요"
        : "먼저 새겨요";
    const upNeed = egUpSeals(cur?.tier ?? 0);
    const acts: { key: "carve" | "up"; label: string; sub: string; cost: ReactNode; primary?: boolean; dis: boolean }[] = [
      {
        key: "carve",
        label: carveLabel,
        sub: carveSub,
        cost: (
          <>
            <Pearl r={phone ? 6 : 7} /> {EG_CARVE_PEARLS}
          </>
        ),
        primary: true,
        dis: busy || !!upFx || pearls < EG_CARVE_PEARLS,
      },
      {
        key: "up",
        label: upLabel,
        sub: upSub,
        cost: (
          <>
            <Seal h={phone ? 15 : 16} /> {upNeed}
          </>
        ),
        dis: busy || !!upFx || !upTo || seals < upNeed,
      },
    ];
    const act = (k: "carve" | "up") => (k === "carve" ? void carve() : upgrade());
    body = (
      <>
        {cur ? (
          upFx === "wait" ? (
            <div className={s.mystery} data-tier={cur.tier} data-up>
              <span>?</span>
            </div>
          ) : (
            <Card tag={`지금 ${EG_NAME}`} e={cur} slot={slot} phone={phone} fx={upFx === "up" || upFx === "fail" ? upFx : null} />
          )
        ) : (
          <div className={s.emptyCard}>
            <span className={s.cardTag}>지금 {EG_NAME}</span>
            <b>아직 새기지 않았어요</b>
          </div>
        )}
        {bar}
        {phone ? (
          <div className={s.three} data-n="2">
            {acts.map((a) => (
              <button key={a.key} type="button" className={cx(ui.button, s.actS, a.primary && s.primary)} disabled={a.dis} onClick={() => act(a.key)}>
                <b>{a.label}</b>
                <span>{a.sub}</span>
                <b className={s.cost}>{a.cost}</b>
              </button>
            ))}
          </div>
        ) : (
          <div className={s.acts}>
            {acts.map((a, i) => {
              const btn = (
                <button key={a.key} type="button" className={cx(ui.button, s.act, a.primary && s.primary)} disabled={a.dis} onClick={() => act(a.key)}>
                  <span className={s.actText}>
                    <b>{a.label}</b>
                    <span>{a.sub}</span>
                  </span>
                  <b className={s.cost}>{a.cost}</b>
                </button>
              );
              return i === 0 ? (
                <div key={a.key} className={s.firstRow}>
                  {btn}
                  {oddsBtn}
                </div>
              ) : (
                btn
              );
            })}
          </div>
        )}
        <p className={s.foot}>
          아직 안 새긴 칸은 [새기기] · 진주 {EG_CARVE_PEARLS}이에요. 등급 올리기는{" "}
          {EG_UP_ODDS.map((p, i) => `${EG_TIER_NAMES[i]}→${EG_TIER_NAMES[i + 1]} ${pctOf(p)}`).join(" · ")}.
        </p>
      </>
    );
  }

  const toastText = (t: NonNullable<typeof toast>) =>
    t.kind === "fail"
      ? "등급 올리기에 실패했어요"
      : t.kind === "up"
        ? `${EG_TIER_NAMES[t.e.tier]} 등급으로 올랐어요!`
        : `${EG_TIER_NAMES[t.e.tier]} ${EG_NAME}이 나왔어요!`;
  return (
    <section className={s.panel} data-phone={phone || undefined} aria-label={`${EG_SLOT_LABEL[slot]} 칸 ${EG_NAME}`}>
      {head}
      {body}
      {msg && (
        <p className={s.msg} role="status">
          {msg}
        </p>
      )}
      {toast && (
        <div className={s.toast} role="status" data-tier={toast.e.tier} data-kind={toast.kind}>
          <span className={s.toastRow}>
            <span className={s.toastChip}>
              {toast.kind === "fail" ? "인장 −1" : toast.kind === "up" ? "등급 올리기" : `${EG_TIER_NAMES[toast.e.tier]} ${pctOf(EG_TIER_ODDS[toast.e.tier])}`}
            </span>
            <b>{toastText(toast)}</b>
          </span>
          <span>{toast.kind === "fail" ? `인장만 사라지고 ${egText(toast.e)} (${EG_TIER_NAMES[toast.e.tier]}) 그대로예요` : egText(toast.e)}</span>
        </div>
      )}
      {odds && <EngraveOdds kind={kind} phone={phone} onClose={() => setOdds(false)} />}
    </section>
  );
}
