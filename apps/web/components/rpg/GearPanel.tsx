"use client";

import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import { GEAR, GEAR_SLOTS, gearById, KIND_LABELS, POTIONS, SLOT_LABELS, slotKind, type GearDef, type GearSlot } from "@/lib/rpg/catalog";
import { DROP_SELL_RATE, GEAR_INV_MAX, gearSaleSplit, gearSaleValue, pieceSaleBought, SELL_RATE, sellValue } from "@/lib/rpg/character";
import { rpgApi, type CharacterAction, type GearAction } from "@/lib/rpg/client";
import { DISASSEMBLE, sgSellValue } from "@/lib/rpg/enhance";
import { derive, type Derived } from "@/lib/rpg/formulas";
import {
  activeSets,
  baseGearId,
  decodeSg,
  enhOfId,
  isSgCode,
  MAT_IDS,
  MAT_INFO,
  MAT_KEY,
  optText,
  SG_INV_MAX,
  SG_GRADE_NAMES,
  SG_LEGENDS,
  SG_PIECE_KIND,
  SG_SET_INFO,
  SG_SETS,
  SG_EGG,
  eggKnown,
  SHOP_ENH_MAX,
  sgPieceOf,
  sgSetOf,
  sgUid,
  pieceUid,
  unenhanced,
  shopPieceOf,
  type SgSet,
} from "@/lib/rpg/setGear";
import type { RpgView } from "@/lib/rpg/types";
import { weaponStyleOf, weaponStyleText, WEAPON_DMG_LABEL, weaponDmgKind } from "@/lib/rpg/weapons";
import { errorMessage } from "@/lib/api";
import { meStore } from "@/lib/hooks/useMe";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { josa } from "@/lib/rpg/skillText";
import { DEEP_GEAR_DYES, deepDyeHex } from "@/lib/deep/gearDye";
import { cx } from "../ui/cx";
import { DollSlot, PaperDoll } from "../ui/PaperDoll";
import ui from "../ui/ui.module.css";
import { bonusText, pts } from "./format";
import {
  bagEntries,
  deltaText,
  equipTarget,
  gearDiff,
  gearGrade,
  sellAllPotions,
  sellWarning,
  sgGrade,
  slotAccepts,
  slotCandidates,
  slotGrade,
  type BagEntry,
  type BagTab,
  type StatDiff,
  statParts,
  TOTAL_ROWS,
} from "./gear";
import EnhanceDialog, { type EnhanceTab } from "./EnhanceDialog";
import HuntDoll from "./HuntDoll";
import EngravePanel from "../deep/EngravePanel";
import { decodeEg, EG_NAME, EG_TIER_COLORS, EG_TIER_NAMES, egText } from "@/lib/deep/engrave";
import RpgIcon from "./RpgIcon";
import { ExchangeDialog } from "./SetGearBag";
import { GradeTag, SetTag } from "./SgTags";
import s from "./rpg.module.css";
import g from "./gearPanel.module.css";

// 11/15 사냥 장비창 (정리판): 왼쪽 = 지금 낀 사냥 장비를 입은 인형·세트 효과·전투 능력, 오른쪽 = 가방 (부위·재료·물약 칸).
// 가방은 세트 장비(세트별, "야근 2/4") → 상점·주운 장비 순, 높은 직급·강화·레벨 먼저, 못 끼는 것은 흐리게 맨 아래.
// 누르면 그 자리에서 펼쳐져 지금 낀 것과 비교(오르면 초록, 내리면 빨강)·옵션·세트 효과·할 수 있는 일(장착·강화·옵션 굴리기·분해·팔기).

type Props = {
  view: RpgView;
  busy: boolean;
  onCharacter: (a: CharacterAction, ok?: string) => void;
  onSell: (id: string, count?: number) => void;
  /** 11/27 물약 모두 팔기 (종류마다 되팔기 API를 차례로) — 없으면 버튼이 안 보인다 */
  onSellAll?: (items: { id: string; count: number }[]) => void;
  /** 세트 장비·강화 요청이 돌려준 화면 정보 (없으면 강화·세트 장비 버튼이 안 보인다) */
  onView?: (v: RpgView) => void;
  figure: { color: string; body: string; look: readonly string[] };
};

const GEAR_AREAS = `". head ." "weapon fig armor" "acc1 fig acc2"`;
const GEAR_SILHOUETTE: Record<GearSlot, string> = {
  weapon: "w_ruler",
  armor: "a_hoodie",
  head: "h_cap",
  acc1: "c_ide_ring",
  acc2: "c_earphones",
};
const TABS: [BagTab, string][] = [
  // 11/26 부위별 칸 (낀 것 + 그 칸에 낄 수 있는 다른 장비) — 처음 여는 칸
  ["slots", "부위별"],
  ["all", "전체"],
  ["weapon", "무기"],
  ["armor", "갑옷"],
  ["head", "머리"],
  ["acc", "장신구"],
  ["mats", "재료"],
  ["potions", "물약"],
];

const enhTier = (e: number) => (e >= 15 ? 3 : e >= 13 ? 2 : e >= 10 ? 1 : 0);
const plusName = (name: string, e: number) => (e > 0 ? `${name} +${e}` : name);
type Dlg = { kind: "enhance"; sg?: number; shop?: string; piece?: number; tab: EnhanceTab } | { kind: "exchange" } | null;

export function GearPanel({ view, busy, onCharacter, onSell, onSellAll, onView, figure }: Props) {
  const c = view.character;
  const level = c.level;
  const [tab, setTab] = useState<BagTab>("slots");
  /** 11/26 부위별 칸에서 「더 보기」를 펼친 칸 */
  const [more, setMore] = useState<GearSlot[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [slotSel, setSlotSel] = useState<GearSlot | null>(null);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [gBusy, setGBusy] = useState(false);
  /** 12/5 슬롯 각인 패널을 연 칸 (PC는 가방 자리, 폰은 세트 칩 아래) */
  const [egSlot, setEgSlot] = useState<GearSlot | null>(null);
  const narrow = useMediaQuery("(max-width: 640px)");
  const working = busy || gBusy;
  const mats = { doc: 0, seal: 0, prot: 0, ...c.mats };
  const { sets, shop } = bagEntries(c, level, tab === "mats" || tab === "potions" || tab === "slots" ? "all" : tab);
  const all: BagEntry[] = [...sets.flatMap((x) => x.items), ...shop];
  const openEntry = all.find((x) => x.key === open) ?? null;
  const counts = activeSets(c.equip).counts;
  const sgTotal = c.sg?.length ?? 0;
  const shopTotal = Object.values(c.inv).reduce((a, b) => a + b, 0) + (c.si?.length ?? 0);
  // 11/15 전투 능력 중 강화로 붙은 몫 (강화를 뺀 장착 칸과 비교)
  const plain = derive(c.level, c.stats, unenhanced(c.equip), c.dp?.eg);
  const enhPart = (k: keyof Derived) => Math.round(((view.derived[k] as number) - (plain[k] as number)) * 100) / 100;

  /** 이 장비가 들어갈 칸: 칸을 먼저 골랐고 맞으면 그 칸, 아니면 빈 칸 먼저 */
  const targetOf = (gear: GearDef): GearSlot => (slotSel && slotAccepts(slotSel, gear.kind) ? slotSel : equipTarget(c, gear.kind));
  const idOf = (x: BagEntry) => (x.type === "sg" ? x.code : (x.piece?.code ?? x.gear.id));
  const wornSlot = (x: BagEntry): GearSlot | null =>
    x.type === "sg"
      ? x.slot
      : x.piece
        ? x.piece.slot
        : (GEAR_SLOTS.find((k) => c.equip[k] && !shopPieceOf(c.equip[k]) && baseGearId(c.equip[k]!) === x.gear.id) ?? null);
  const diffOf = (x: BagEntry): StatDiff[] => (wornSlot(x) && (x.type === "sg" || x.count - x.equipped < 1) ? [] : gearDiff(c, targetOf(x.gear), idOf(x)));
  const openDiff = openEntry ? diffOf(openEntry) : [];
  const deltaOf = new Map(openDiff.map((d) => [d.key, d.delta]));

  async function gear(a: GearAction, ok: string) {
    if (!onView) return;
    setGBusy(true);
    setMsg(null);
    try {
      onView(await rpgApi.gear(a));
      setMsg(ok);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setGBusy(false);
    }
  }

  /** 12/5 잠수 장비 색 바꾸기 (무료 · 다섯 부위 공통 — lib/deep/gearDye) */
  const deepDye = (set: SgSet) =>
    set === "deep" && onView ? { cur: c.dp?.gd ?? 0, busy: working, onPick: (n: number) => void gear({ type: "deepDye", dye: n }, `잠수 장비를 「${DEEP_GEAR_DYES[n].name}」(으)로 칠했어요.`) } : undefined;

  function pickSlot(slot: GearSlot) {
    // 11/26 부위별 칸에서는 그 칸으로 내려가 테두리만 (가방 거르기는 그대로)
    if (tab === "slots") {
      setSlotSel(slotSel === slot ? null : slot);
      document.getElementById(`gear-slot-${slot}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    if (slotSel === slot) {
      setSlotSel(null);
      setTab("all");
      return;
    }
    setSlotSel(slot);
    setTab(slotKind(slot));
    const id = c.equip[slot];
    if (id) setOpen(isSgCode(id) ? `sg${sgUid(id)}` : shopPieceOf(id) ? `si${pieceUid(id)}` : baseGearId(id));
  }

  function equipEntry(x: BagEntry, to?: GearSlot) {
    const slot = to ?? targetOf(x.gear);
    if (x.type === "sg" || x.piece)
      void gear({ type: "equip", slot, uid: x.type === "sg" ? x.it.u : x.piece!.u }, `${josa(x.gear.name, "을", "를")} ${SLOT_LABELS[slot]}에 꼈어요.`);
    else onCharacter({ type: "equip", slot, itemId: x.gear.id }, `${josa(x.gear.name, "을", "를")} ${SLOT_LABELS[slot]}에 꼈어요.`);
  }

  function unequip(slot: GearSlot) {
    const id = c.equip[slot];
    const name = id ? gearById(id)?.name : null;
    onCharacter({ type: "equip", slot, itemId: null }, name ? `${josa(name, "을", "를")} 뺐어요.` : undefined);
  }

  // 11/20 사용자: 산 장비는 50%(환불), 주운 장비는 25% — n개를 팔 때 산 것부터 판 것으로 치는 서버와 같은 계산
  function saleSplit(x: Extract<BagEntry, { type: "shop" }>, n: number) {
    if (!x.piece) return gearSaleSplit(c, x.gear.id, n);
    const b = pieceSaleBought(c, shopPieceOf(x.piece.code)!.id);
    return { bought: b, drop: 1 - b };
  }
  const saleValue = (x: Extract<BagEntry, { type: "shop" }>, n: number) => gearSaleValue(x.gear.price, saleSplit(x, n));

  function sell(x: Extract<BagEntry, { type: "shop" }>, n: number) {
    if (n < 1) return;
    if (confirm !== `sell:${x.key}` && sellWarning(c, x.gear, n)) {
      setConfirm(`sell:${x.key}`);
      // 11/20 카드에서 팔기를 누르면 확인은 카드 아래 펼친 자세히에 뜬다
      setOpen(x.key);
      return;
    }
    setConfirm(null);
    setQty((q) => ({ ...q, [x.key]: 0 }));
    if (x.count - x.equipped <= n) setOpen(null);
    // 11/15 강화한 한 개는 번호로 판다
    if (x.piece && onView) {
      const base = shopPieceOf(x.piece.code)!.id;
      setGBusy(true);
      rpgApi
        .sellPiece(base, x.piece.u)
        .then((v) => {
          onView(v);
          setMsg(v.sold ? `${josa(plusName(x.gear.name, x.enh), "을", "를")} ${pts(v.sold.value)}에 팔았어요.` : null);
        })
        .catch((e) => setMsg(errorMessage(e)))
        .finally(() => setGBusy(false));
      return;
    }
    onSell(x.gear.id, n);
  }

  // 11/27 세트 장비 판매 (분해 옆 [팔기] → 확인 → 서버가 값을 매겨 포인트로). 지갑 상한에 막혀 못 판 것은 서버가 가방에 되돌린다
  function sellSgEntry(x: Extract<BagEntry, { type: "sg" }>) {
    if (confirm !== `sgsell:${x.key}`) return setConfirm(`sgsell:${x.key}`);
    if (!onView) return;
    setConfirm(null);
    setOpen(null);
    setGBusy(true);
    setMsg(null);
    const name = sgLabel(x);
    rpgApi
      .gear({ type: "sell", uids: [x.it.u] })
      .then((v) => {
        onView(v);
        void meStore.refresh();
        const sold = v.gear?.sold;
        setMsg(
          !sold || sold.count <= 0
            ? `포인트를 더 받을 수 없어서 ${josa(name, "을", "를")} 팔지 못했어요. 가방에 그대로 있어요.`
            : sold.capped
              ? `${josa(name, "을", "를")} ${pts(sold.value)}에 팔았어요. 포인트를 더 받을 수 없어서 일부만 받았어요.`
              : `${josa(name, "을", "를")} ${pts(sold.value)}에 팔았어요.`,
        );
      })
      .catch((e) => setMsg(errorMessage(e)))
      .finally(() => setGBusy(false));
  }
  const sgConfirm = (x: BagEntry) => (confirm === `dis:${x.key}` ? "dis" : confirm === `sgsell:${x.key}` ? "sell" : null);

  // ── 11/26 부위별 칸: 칸마다 낀 장비(강조) + 그 칸에 낄 수 있는 다른 장비 (세트 장비 직급 순) — 낀 것과 비교 ▲▼ ──
  const wornIn = (slot: GearSlot): BagEntry | null => {
    const id = c.equip[slot];
    if (!id) return null;
    return (
      all.find((x) =>
        x.type === "sg" ? x.slot === slot : x.piece ? x.piece.slot === slot : !shopPieceOf(id) && !isSgCode(id) && baseGearId(id) === x.gear.id,
      ) ?? null
    );
  };
  const slotDetail = (x: BagEntry, slot: GearSlot, worn: boolean) => {
    const diff = worn ? [] : gearDiff(c, slot, idOf(x));
    if (x.type === "sg")
      return (
        <SgDetail
          x={x}
          set={sgSetOf(x.it)}
          count={counts[sgSetOf(x.it)]}
          egg={eggKnown(c.sgEgg, sgSetOf(x.it))}
          dye={deepDye(sgSetOf(x.it))}
          diff={diff}
          target={slot}
          cur={c.equip[slot]}
          busy={working}
          canGear={!!onView}
          confirming={sgConfirm(x)}
          onSell={() => sellSgEntry(x)}
          onEquip={() => equipEntry(x, slot)}
          onUnequip={() => x.slot && unequip(x.slot)}
          onEnhance={(t) => setDlg({ kind: "enhance", sg: x.it.u, tab: t })}
          onDisassemble={() => {
            if (confirm !== `dis:${x.key}`) return setConfirm(`dis:${x.key}`);
            setConfirm(null);
            setOpen(null);
            const got = DISASSEMBLE[x.it.g];
            void gear({ type: "disassemble", uids: [x.it.u] }, `분해해서 결재 서류 ${got.doc}장${got.seal ? `, 인감 도장 ${got.seal}개` : ""}를 받았어요.`);
          }}
          onCancel={() => setConfirm(null)}
        />
      );
    return (
      <div className={g.detail}>
        <p className={g.opts}>
          <EnhStats id={x.piece?.code ?? x.gear.id} />
        </p>
        <Compare diff={diff} target={slot} cur={c.equip[slot]} worn={worn} />
        <div className={g.actions}>
          {worn ? (
            <button type="button" className={ui.button} disabled={working} onClick={() => unequip(slot)}>
              빼기
            </button>
          ) : (
            <button type="button" className={cx(ui.button, ui.primary)} disabled={working || x.low} onClick={() => equipEntry(x, slot)}>
              장착
            </button>
          )}
          {onView && (
            <button
              type="button"
              className={ui.button}
              disabled={working || x.enh >= SHOP_ENH_MAX}
              onClick={() => setDlg(x.piece ? { kind: "enhance", piece: x.piece.u, tab: "enhance" } : { kind: "enhance", shop: x.gear.id, tab: "enhance" })}
            >
              {x.enh >= SHOP_ENH_MAX ? `강화 끝 +${SHOP_ENH_MAX}` : "강화"}
            </button>
          )}
        </div>
        <p className={g.note}>팔기는 [전체] 칸에서 해요.</p>
      </div>
    );
  };
  const slotBoard = () => (
    <div className={g.slotBoard}>
      {GEAR_SLOTS.map((slot) => {
        const worn = wornIn(slot);
        const curIt = worn?.type === "sg" ? worn.it : null;
        const alts = slotCandidates(all, slot);
        const showAll = more.includes(slot);
        const shown = showAll ? alts : alts.slice(0, SLOT_ALTS);
        const headKey = `@${slot}`;
        return (
          <section key={slot} id={`gear-slot-${slot}`} className={g.slotGroup} data-sel={slotSel === slot || undefined} aria-label={`${SLOT_LABELS[slot]} 칸`}>
            <div className={g.slotHead}>
              <span>{SLOT_LABELS[slot]}</span>
              <small>{alts.length ? `다른 장비 ${alts.length}개` : "다른 장비 없음"}</small>
            </div>
            {worn ? (
              <SlotRow x={worn} worn open={open === headKey} onToggle={() => setOpen(open === headKey ? null : headKey)}>
                {slotDetail(worn, slot, true)}
              </SlotRow>
            ) : (
              <p className={g.slotEmpty}>비어 있어요{alts.length ? ". 아래에서 골라 껴요." : ""}</p>
            )}
            {shown.length > 0 && (
              <ul className={g.slotAlts} aria-label={`${SLOT_LABELS[slot]}에 낄 수 있는 다른 장비`}>
                {shown.map((x) => {
                  const k = `${slot}:${x.key}`;
                  const diff = gearDiff(c, slot, idOf(x));
                  const higher = x.type === "sg" && !!curIt && x.it.g > curIt.g;
                  return (
                    <SlotRow
                      key={k}
                      x={x}
                      open={open === k}
                      diff={diff}
                      higher={higher}
                      onToggle={() => setOpen(open === k ? null : k)}
                      equip={x.low || (!onView && (x.type === "sg" || !!x.piece)) ? undefined : { busy: working, onClick: () => equipEntry(x, slot) }}
                    >
                      {slotDetail(x, slot, false)}
                    </SlotRow>
                  );
                })}
              </ul>
            )}
            {alts.length > SLOT_ALTS && (
              <button
                type="button"
                className={cx(ui.button, s.small, g.slotMore)}
                aria-expanded={showAll}
                onClick={() => setMore((m) => (showAll ? m.filter((x) => x !== slot) : [...m, slot]))}
              >
                {showAll ? "접기" : `${alts.length - SLOT_ALTS}개 더 보기`}
              </button>
            )}
          </section>
        );
      })}
      <p className={g.note}>세트 장비는 직급 높은 순이에요. 강화·옵션 굴리기·승계는 장비를 누르면 나와요.</p>
    </div>
  );

  /** 12/5 칸에 붙은 슬롯 각인 표시 (테두리·꼬리표). 효과 한 줄은 칸 아래 [슬롯 각인] 버튼 밑에 (12/6 늘 보이게) */
  const egMark = (slot: GearSlot) => {
    const e = decodeEg(c.dp?.eg?.[slot]);
    if (!e) return null;
    const t = EG_TIER_COLORS[e.tier];
    return { color: t.line, deep: t.deep, label: EG_TIER_NAMES[e.tier], strong: e.tier >= 2 };
  };
  const egLine = (slot: GearSlot) => {
    const e = decodeEg(c.dp?.eg?.[slot]);
    return e ? `${EG_TIER_NAMES[e.tier]} · ${egText(e)}` : null;
  };
  const egTone = (slot: GearSlot): CSSProperties | undefined => {
    const e = decodeEg(c.dp?.eg?.[slot]);
    return e ? { color: EG_TIER_COLORS[e.tier].line } : undefined;
  };
  // ── 왼쪽: 인형 ──
  const doll = (
    <PaperDoll
      areas={GEAR_AREAS}
      big
      label="사냥 장비 칸"
      figure={<HuntDoll equip={c.equip} color={figure.color} body={figure.body} look={figure.look} gd={c.dp?.gd} label="지금 낀 사냥 장비를 입은 내 캐릭터" />}
    >
      {GEAR_SLOTS.map((slot) => {
        const id = c.equip[slot];
        const def = id ? gearById(id) : undefined;
        const grade = slotGrade(id);
        const e = enhOfId(id);
        return (
          <DollSlot
            key={slot}
            area={slot}
            label={SLOT_LABELS[slot]}
            name={def ? plusName(def.name, e) : null}
            icon={def ? <SlotIcon art={def.art} e={e} color={grade?.color} sg={isSgCode(id) ? decodeSg(id)?.g : undefined} /> : null}
            silhouette={<RpgIcon art={gearById(GEAR_SILHOUETTE[slot])?.art ?? GEAR[0].art} size={32} />}
            sub={grade?.label ?? null}
            tone={grade?.color}
            tip={
              def
                ? {
                    title: plusName(def.name, e),
                    body: `${grade?.label ?? ""} · ${bonusText(def.bonus)}`,
                  }
                : {
                    title: `${SLOT_LABELS[slot]} 칸이 비어 있어요`,
                    body: "누르면 이 칸에 낄 장비만 보여요.",
                  }
            }
            selected={slotSel === slot}
            highlight={!!openEntry && !wornSlot(openEntry) && targetOf(openEntry.gear) === slot}
            ariaLabel={`${SLOT_LABELS[slot]} 칸, ${def ? `${plusName(def.name, e)} 끼는 중` : "비어 있음"}. 누르면 이 칸 장비만 보기`}
            onClick={() => pickSlot(slot)}
            mark={egMark(slot)}
            after={
              // 12/6 운영자: 칸을 누를 때만이 아니라 늘 보이게 — [슬롯 각인] 버튼 + 그 칸 각인 한 줄
              onView ? (
                <span className={g.egUnder}>
                  <button
                    type="button"
                    className={cx(ui.button, g.egBtn)}
                    aria-pressed={egSlot === slot}
                    aria-label={`${SLOT_LABELS[slot]} 칸 ${EG_NAME}${egLine(slot) ? ` — ${egLine(slot)}` : " — 비어 있음"}`}
                    onClick={() => setEgSlot(egSlot === slot ? null : slot)}
                  >
                    <span className={g.egDia} aria-hidden="true" />
                    {EG_NAME}
                  </button>
                  <span className={g.egSum} style={egTone(slot)}>
                    {egLine(slot) ?? "아직 없음"}
                  </span>
                </span>
              ) : null
            }
          />
        );
      })}
    </PaperDoll>
  );

  return (
    <div className={s.lobby}>
      <div className={g.wrap}>
        <div className={g.left}>
          {doll}
          <div className={g.sets} aria-label="세트 효과">
            {SG_SETS.map((set) => (
              <span
                key={set}
                className={g.setChip}
                data-on={counts[set] >= 2 || undefined}
                style={{ "--set": SG_SET_INFO[set].color } as CSSProperties}
                title={
                  SG_SET_INFO[set].fx
                    ? `${SG_SET_INFO[set].only}: ${SG_SET_INFO[set].fx!.map(([n, t]) => `${n}개 ${t}`).join(", ")}${SG_SET_INFO[set].link ? ` · 야근 빌딩·일반 사냥터 연계: ${SG_SET_INFO[set].link!.map(([n, t]) => `${n}개 ${t}`).join(", ")}` : ""}`
                    : `2개 끼면 ${SG_SET_INFO[set].two}, 4개 끼면 ${SG_SET_INFO[set].four}, 5개 끼면 ${eggKnown(c.sgEgg, set) ? SG_EGG[set].name : "???"}`
                }
              >
                {/* 11/19 4개를 넘으면 /5 — 숨겨진 5세트 효과가 있다는 귀띔. 12/5 심해 출장 패키지는 5부위 효과가 처음부터 보여 늘 /5 */}
                <b>{SG_SET_INFO[set].short}</b> {counts[set]}/{counts[set] >= 4 || SG_SET_INFO[set].fx ? 5 : 4}
              </span>
            ))}
          </div>
          <section className={cx(s.statPanel, g.statBox)} aria-labelledby="rpg-total">
            <h3 id="rpg-total" className={s.sectionTitle}>
              전투 능력 {openDiff.length > 0 && <span className={s.meta}>· 바꾸면</span>}
            </h3>
            <dl className={s.totals}>
              {TOTAL_ROWS.map(([k, label, f]) => {
                const d = deltaOf.get(k);
                return (
                  <div key={k}>
                    <dt>{label}</dt>
                    <dd>
                      {f(view.derived[k])}
                      {enhPart(k) > 0 && (
                        <span className={g.enhPart} title="강화로 더해진 몫">
                          {" "}
                          (+{f(enhPart(k)).replace("×", "")})
                        </span>
                      )}
                      {d !== undefined && <span className={d > 0 ? s.deltaUp : s.deltaDown}>{deltaText(d)}</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        </div>

        <div className={g.right}>
          {egSlot && onView ? (
            <EngravePanel key={egSlot} view={view} slot={egSlot} phone={narrow} onClose={() => setEgSlot(null)} onView={onView} />
          ) : (
            <>
              <div className={g.tabs} role="tablist" aria-label="가방 칸">
                {TABS.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    className={cx(ui.button, s.small)}
                    onClick={() => {
                      setTab(k);
                      setSlotSel(null);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className={g.mats} aria-label="강화 재료">
                {MAT_IDS.map((id) => (
                  <span key={id} className={g.mat} title={MAT_INFO[id].desc}>
                    <RpgIcon art={MAT_INFO[id].art} size={16} />
                    {MAT_INFO[id].name} <b>{mats[MAT_KEY[id]].toLocaleString("ko-KR")}</b>
                  </span>
                ))}
              </div>
              {msg && (
                <p className={g.note} role="status">
                  {msg}
                </p>
              )}

              {tab === "mats" ? (
                <ul className={g.list}>
                  {MAT_IDS.map((id) => (
                    <li key={id} className={g.row}>
                      <div className={g.pick}>
                        <span className={g.icon}>
                          <RpgIcon art={MAT_INFO[id].art} size={32} />
                        </span>
                        <span className={g.info}>
                          <span className={g.name}>{MAT_INFO[id].name}</span>
                          <span className={g.sub}>{MAT_INFO[id].desc}</span>
                        </span>
                        <span className={g.tag}>{mats[MAT_KEY[id]].toLocaleString("ko-KR")}</span>
                      </div>
                    </li>
                  ))}
                  <li className={g.note}>재료는 거래할 수 없어요. 쓰지 않는 세트 장비를 분해해도 얻을 수 있어요.</li>
                </ul>
              ) : tab === "potions" ? (
                <PotionList view={view} busy={working} qty={qty} setQty={setQty} onSell={onSell} onSellAll={onSellAll} />
              ) : tab === "slots" ? (
                slotBoard()
              ) : (
                <>
                  <div className={g.groupHead}>
                    <span>
                      세트 장비{" "}
                      <small>
                        {sgTotal}/{SG_INV_MAX}
                      </small>
                    </span>
                    {onView && sgTotal >= 3 && (
                      <button type="button" className={cx(ui.button, s.small)} onClick={() => setDlg({ kind: "exchange" })}>
                        바꾸기
                      </button>
                    )}
                  </div>
                  {sets.length === 0 && (
                    <p className={g.note}>{sgTotal ? "이 부위 세트 장비가 없어요." : "야근 빌딩 우두머리 상자에서 나와요. 레벨 50부터 낄 수 있어요."}</p>
                  )}
                  {sets.map(({ set, items }) => (
                    <div key={set} className={g.list}>
                      <div className={g.groupHead}>
                        <span style={{ color: SG_SET_INFO[set].color }}>
                          {SG_SET_INFO[set].name}{" "}
                          <small>
                            {counts[set]}/{counts[set] >= 4 ? 5 : 4} · {SG_SET_INFO[set].styles}
                          </small>
                        </span>
                      </div>
                      <ul className={g.list}>
                        {items.map((x) => (
                          <Row key={x.key} x={x} open={open === x.key} onToggle={() => setOpen(open === x.key ? null : x.key)}>
                            <SgDetail
                              x={x}
                              set={set}
                              count={counts[set]}
                              egg={eggKnown(c.sgEgg, set)}
                              dye={deepDye(set)}
                              diff={diffOf(x)}
                              target={targetOf(x.gear)}
                              cur={c.equip[targetOf(x.gear)]}
                              busy={working}
                              canGear={!!onView}
                              confirming={sgConfirm(x)}
                              onSell={() => sellSgEntry(x)}
                              onEquip={() => equipEntry(x)}
                              onUnequip={() => x.slot && unequip(x.slot)}
                              onEnhance={(t) => setDlg({ kind: "enhance", sg: x.it.u, tab: t })}
                              onDisassemble={() => {
                                if (confirm !== `dis:${x.key}`) return setConfirm(`dis:${x.key}`);
                                setConfirm(null);
                                setOpen(null);
                                const got = DISASSEMBLE[x.it.g];
                                void gear(
                                  { type: "disassemble", uids: [x.it.u] },
                                  `분해해서 결재 서류 ${got.doc}장${got.seal ? `, 인감 도장 ${got.seal}개` : ""}를 받았어요.`,
                                );
                              }}
                              onCancel={() => setConfirm(null)}
                            />
                          </Row>
                        ))}
                      </ul>
                    </div>
                  ))}

                  <div className={g.groupHead}>
                    <span>
                      상점·주운 장비{" "}
                      <small>
                        {shopTotal}/{GEAR_INV_MAX}
                      </small>
                    </span>
                  </div>
                  {shop.length === 0 && <p className={g.note}>{shopTotal ? "이 부위 장비가 없어요." : "상점에서 사거나 사냥터에서 주워요."}</p>}
                  {/* 11/20 운영자: 상점·주운 장비는 세로 카드 격자 (위 아이콘 → 이름 → 레벨 → 값 → 수량·팔기).
                  카드를 누르면 다음 줄 전체에 자세히(비교·장착·강화·팔기 확인)가 펼쳐진다 (dense라 같은 줄 뒤 카드는 제자리) */}
                  <ul className={g.cards}>
                    {shop.map((x) => {
                      const free = x.count - x.equipped;
                      const n = free > 1 ? Math.min(qty[x.key] ?? 0, free) : 1;
                      const isOpen = open === x.key;
                      const confirming = confirm === `sell:${x.key}`;
                      const split = free > 0 ? saleSplit(x, free) : null;
                      return (
                        <Fragment key={x.key}>
                          <GearCard
                            x={x}
                            open={isOpen}
                            onToggle={() => {
                              setOpen(isOpen ? null : x.key);
                              if (confirming) setConfirm(null);
                            }}
                          >
                            {free < 1 ? (
                              <p className={g.cardLock}>빼야 팔 수 있어요.</p>
                            ) : (
                              <>
                                <CardPrice one={saleValue(x, 1)} n={free > 1 ? n : 0} total={saleValue(x, n)} />
                                {free > 1 ? (
                                  <SellQty
                                    name={x.gear.name}
                                    max={free}
                                    valueOf={(k) => saleValue(x, k)}
                                    value={n}
                                    busy={working || confirming}
                                    onChange={(v) =>
                                      setQty((q) => ({
                                        ...q,
                                        [x.key]: Math.max(0, v),
                                      }))
                                    }
                                    onSell={() => sell(x, n)}
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    className={cx(ui.button, s.sellBtn, g.cardSell)}
                                    disabled={working || confirming}
                                    onClick={() => sell(x, 1)}
                                    aria-label={`${plusName(x.gear.name, x.enh)} 팔기, ${pts(saleValue(x, 1))}`}
                                  >
                                    팔기
                                  </button>
                                )}
                              </>
                            )}
                          </GearCard>
                          {isOpen && (
                            <li className={g.cardDetail}>
                              <div className={g.detail}>
                                {confirming && (
                                  <div className={g.confirm} role="alert">
                                    <p>{sellWarning(c, x.gear, n)}</p>
                                    <div className={g.actions}>
                                      <button type="button" className={cx(ui.button, s.sellBtn)} disabled={working} onClick={() => sell(x, n)}>
                                        {n > 1 ? `${n}개 ` : ""}
                                        {pts(saleValue(x, n))}에 팔기
                                      </button>
                                      <button type="button" className={ui.button} onClick={() => setConfirm(null)}>
                                        그만두기
                                      </button>
                                    </div>
                                  </div>
                                )}
                                <p className={g.opts}>
                                  <EnhStats id={x.piece?.code ?? x.gear.id} />
                                </p>
                                <Compare diff={diffOf(x)} target={targetOf(x.gear)} cur={c.equip[targetOf(x.gear)]} worn={free < 1} />
                                <p className={g.note}>
                                  {x.gear.desc}
                                  {x.gear.kind === "weapon" ? ` · ${weaponStyleText(x.gear)}` : ""}
                                </p>
                                <div className={g.actions}>
                                  {free < 1 ? (
                                    <button type="button" className={ui.button} disabled={working} onClick={() => unequip(wornSlot(x)!)}>
                                      빼기
                                    </button>
                                  ) : (
                                    <button type="button" className={cx(ui.button, ui.primary)} disabled={working || x.low} onClick={() => equipEntry(x)}>
                                      장착
                                    </button>
                                  )}
                                  {onView && (
                                    <button
                                      type="button"
                                      className={ui.button}
                                      disabled={working || x.enh >= SHOP_ENH_MAX}
                                      onClick={() =>
                                        setDlg(
                                          x.piece
                                            ? { kind: "enhance", piece: x.piece.u, tab: "enhance" }
                                            : { kind: "enhance", shop: x.gear.id, tab: "enhance" },
                                        )
                                      }
                                    >
                                      {x.enh >= SHOP_ENH_MAX ? `강화 끝 +${SHOP_ENH_MAX}` : "강화"}
                                    </button>
                                  )}
                                </div>
                                {!x.piece && x.count > 1 && <p className={g.note}>강화하면 한 개만 떼어 따로 올려요.</p>}
                                {split && <SaleNote split={split} />}
                              </div>
                            </li>
                          )}
                        </Fragment>
                      );
                    })}
                  </ul>
                  <p className={g.note}>
                    되팔면 산 장비는 구매가의 {pct(SELL_RATE)}, 드롭 장비는 상점가의 {pct(DROP_SELL_RATE)}를 받아요.
                  </p>
                </>
              )}
            </>
          )}
        </div>
      </div>
      {dlg?.kind === "enhance" && onView && (
        <EnhanceDialog
          view={view}
          target={dlg.sg !== undefined ? { sg: dlg.sg } : dlg.piece !== undefined ? { piece: dlg.piece } : { shop: dlg.shop! }}
          tab={dlg.tab}
          onClose={() => setDlg(null)}
          onView={onView}
        />
      )}
      {dlg?.kind === "exchange" && onView && <ExchangeDialog view={view} onClose={() => setDlg(null)} onView={onView} />}
    </div>
  );
}

/** 능력치 한 줄: 강화로 붙은 몫 (+N)만 강화 색(--enh) */
function EnhStats({ id }: { id: string }) {
  return (
    <>
      {statParts(id).map((p, i) => (
        <span key={p.k}>
          {i > 0 && " · "}
          {p.neg ? (
            <span className={g.down}>
              {p.label} {p.base}
            </span>
          ) : (
            <>
              {p.label} {p.base}
            </>
          )}
          {p.plus && <span className={g.enhPart}> (+{p.plus})</span>}
        </span>
      ))}
    </>
  );
}

/** 칸·목록 아이콘 (직급·등급 테 + 강화 수치) */
function SlotIcon({ art, e, color, sg }: { art: GearDef["art"]; e: number; color?: string; sg?: number }) {
  return (
    <span
      className={g.icon}
      data-sg={sg}
      style={
        {
          "--grade": color ?? "var(--text)",
          width: 36,
          height: 36,
        } as CSSProperties
      }
    >
      <RpgIcon art={art} size={32} />
      {e > 0 && (
        <span className={g.enh} data-tier={enhTier(e)}>
          +{e}
        </span>
      )}
    </span>
  );
}

/** 가방 한 줄 (누르면 펼친다) */
function Row({ x, open, onToggle, children }: { x: BagEntry; open: boolean; onToggle: () => void; children: ReactNode }) {
  const isSg = x.type === "sg";
  const grade = isSg ? sgGrade(x.it) : gearGrade(x.gear);
  const e = isSg ? x.it.e : x.enh;
  const worn = isSg ? !!x.slot : x.equipped > 0;
  const sub = isSg
    ? `${grade.label} · ${KIND_LABELS[SG_PIECE_KIND[sgPieceOf(x.it)]]}`
    : `${grade.label} · ${KIND_LABELS[x.gear.kind]} · Lv.${x.gear.reqLevel}${x.gear.kind === "weapon" ? ` · ${weaponStyleOf(x.gear).name} · ${WEAPON_DMG_LABEL[weaponDmgKind(weaponStyleOf(x.gear).id)]}` : ""}`;
  return (
    <li
      className={g.row}
      data-open={open || undefined}
      data-low={x.low || undefined}
      data-sg={isSg ? x.it.g : undefined}
      style={{ "--grade": grade.color } as CSSProperties}
    >
      <button
        type="button"
        className={g.pick}
        aria-expanded={open}
        onClick={onToggle}
        aria-label={`${plusName(x.gear.name, e)}, ${sub}${worn ? ", 끼는 중" : ""}${x.low ? ", 아직 못 껴요" : ""}`}
      >
        <EntryIcon x={x} />
        <span className={g.info}>
          <span className={g.name}>{plusName(x.gear.name, e)}</span>
          {isSg ? (
            <span className={g.tagLine}>
              <GradeTag g={x.it.g} />
              <span className={g.sub}>{KIND_LABELS[SG_PIECE_KIND[sgPieceOf(x.it)]]}</span>
            </span>
          ) : (
            <span className={g.sub}>{sub}</span>
          )}
          <span className={g.opts}>
            {isSg ? (
              x.it.o.map(([k, v]) => optText(k, v)).join(" · ") + (x.it.L ? ` · ${SG_LEGENDS[x.it.L].name}` : "")
            ) : (
              <EnhStats id={x.piece?.code ?? x.gear.id} />
            )}
          </span>
        </span>
        {worn ? (
          <span className={g.tag}>{isSg && x.slot ? SLOT_LABELS[x.slot] : "끼는 중"}</span>
        ) : x.low ? (
          <span className={g.sub}>Lv.{x.gear.reqLevel}부터</span>
        ) : null}
      </button>
      {open && children}
    </li>
  );
}

/** 11/26 가방·부위별 칸 아이콘: 직급(세트 장비)·등급 테 + 왼쪽 위 직급 딱지 + 강화 수치 (임원급은 금빛 테·반짝임·작은 별) */
function EntryIcon({ x }: { x: BagEntry }) {
  const isSg = x.type === "sg";
  const e = isSg ? x.it.e : x.enh;
  return (
    <span className={g.icon} data-sg={isSg ? x.it.g : undefined}>
      <RpgIcon art={x.gear.art} size={32} />
      {isSg && (
        <span className={g.badge}>
          <GradeTag g={x.it.g} short />
        </span>
      )}
      {e > 0 && (
        <span className={g.enh} data-tier={enhTier(e)}>
          +{e}
        </span>
      )}
      {!isSg && x.count > 1 && <span className={g.count}>×{x.count}</span>}
    </span>
  );
}

/** 11/26 비교 꼬리표 한 개 ("ATK ▲12") */
const diffChip = (d: StatDiff) => `${d.label} ${d.delta > 0 ? "▲" : "▼"}${deltaText(d.delta).slice(1)}`;
/** 부위별 칸에 보이는 다른 장비 수 (나머지는 「더 보기」) */
const SLOT_ALTS = 3;

/** 11/26 부위별 칸 한 줄: 낀 장비(강조) 또는 그 칸에 낄 수 있는 다른 장비 — 세트 이름표·직급 꼬리표·낀 것과 비교 ▲▼, 바로 [장착] */
function SlotRow({
  x,
  worn,
  open,
  diff,
  higher,
  equip,
  onToggle,
  children,
}: {
  x: BagEntry;
  worn?: boolean;
  open: boolean;
  diff?: StatDiff[];
  higher?: boolean;
  equip?: { busy: boolean; onClick: () => void };
  onToggle: () => void;
  children: ReactNode;
}) {
  const isSg = x.type === "sg";
  const grade = isSg ? sgGrade(x.it) : gearGrade(x.gear);
  const e = isSg ? x.it.e : x.enh;
  const ups = diff?.filter((d) => d.delta > 0) ?? [];
  const downs = diff?.filter((d) => d.delta < 0) ?? [];
  const chips = [...ups, ...downs].slice(0, 4);
  return (
    <li
      className={g.slotRow}
      data-worn={worn || undefined}
      data-open={open || undefined}
      data-low={x.low || undefined}
      data-sg={isSg ? x.it.g : undefined}
      style={{ "--grade": grade.color } as CSSProperties}
    >
      <div className={g.slotLine}>
        <button
          type="button"
          className={g.pick}
          aria-expanded={open}
          onClick={onToggle}
          aria-label={`${plusName(x.gear.name, e)}, ${grade.label}${worn ? ", 장착 중" : ""}${x.low ? ", 아직 못 껴요" : ""}`}
        >
          <EntryIcon x={x} />
          <span className={g.info}>
            <span className={g.name}>{plusName(x.gear.name, e)}</span>
            <span className={g.tagLine}>
              {isSg ? <SetTag set={sgSetOf(x.it)} /> : <span className={g.sub}>{x.low ? `Lv.${x.gear.reqLevel}부터` : "상점·주운 장비"}</span>}
              {isSg ? <GradeTag g={x.it.g} /> : <span className={g.sub}>{grade.label}</span>}
              {higher && <span className={g.higher}>더 높은 직급</span>}
              {worn && <span className={g.tag}>장착 중</span>}
            </span>
            {!worn && diff && (
              <span className={g.chips}>
                {chips.length === 0 ? (
                  <span className={g.note}>능력치가 같아요</span>
                ) : (
                  chips.map((d) => (
                    <span key={d.key} className={d.delta > 0 ? g.up : g.down}>
                      {diffChip(d)}
                    </span>
                  ))
                )}
                {ups.length + downs.length > chips.length && <span className={g.note}>…</span>}
              </span>
            )}
          </span>
        </button>
        {equip && !worn && (
          <button type="button" className={cx(ui.button, g.slotEquip)} disabled={equip.busy} onClick={equip.onClick}>
            장착
          </button>
        )}
      </div>
      {open && children}
    </li>
  );
}

/** 11/20 되팔기 카드 (상점·주운 장비): 위 아이콘(귀퉁이 ×개수·+강화) → 이름(직급 색) → 레벨·끼는 중 → children(값·수량·팔기). 위쪽을 누르면 자세히를 펼친다 */
function GearCard({ x, open, onToggle, children }: { x: Extract<BagEntry, { type: "shop" }>; open: boolean; onToggle: () => void; children: ReactNode }) {
  const grade = gearGrade(x.gear);
  const e = x.enh;
  const worn = x.equipped > 0;
  const sub = `${grade.label} · ${KIND_LABELS[x.gear.kind]} · Lv.${x.gear.reqLevel}${x.gear.kind === "weapon" ? ` · ${weaponStyleOf(x.gear).name} · ${WEAPON_DMG_LABEL[weaponDmgKind(weaponStyleOf(x.gear).id)]}` : ""}`;
  return (
    <li className={g.card} data-open={open || undefined} data-low={x.low || undefined} style={{ "--grade": grade.color } as CSSProperties}>
      <button
        type="button"
        className={g.cardPick}
        title={`${plusName(x.gear.name, e)} (${grade.label} ${KIND_LABELS[x.gear.kind]})`}
        aria-expanded={open}
        onClick={onToggle}
        aria-label={`${plusName(x.gear.name, e)}, ${sub}${worn ? ", 끼는 중" : ""}${x.low ? ", 아직 못 껴요" : ""}`}
      >
        <span className={cx(g.icon, g.cardIcon)}>
          <RpgIcon art={x.gear.art} size={32} />
          {e > 0 && (
            <span className={g.enh} data-tier={enhTier(e)}>
              +{e}
            </span>
          )}
          {x.count > 1 && <span className={g.count}>×{x.count}</span>}
        </span>
        <span className={g.cardName}>{plusName(x.gear.name, e)}</span>
        <span className={g.cardSub}>
          <span>{x.low ? `Lv.${x.gear.reqLevel}부터` : `Lv.${x.gear.reqLevel}`}</span>
          {worn && <span className={g.tag}>끼는 중</span>}
        </span>
      </button>
      <div className={g.cardFoot}>{children}</div>
    </li>
  );
}

/** 지금 그 칸에 낀 것과 비교 (오르면 초록, 내리면 빨강) */
function Compare({ diff, target, cur, worn }: { diff: StatDiff[]; target: GearSlot; cur: string | null; worn: boolean }) {
  if (worn) return <p className={g.note}>지금 끼고 있어요.</p>;
  const curDef = cur ? gearById(cur) : undefined;
  return (
    <>
      <p className={g.note}>{curDef ? `${SLOT_LABELS[target]}의 ${plusName(curDef.name, enhOfId(cur))} 대신 끼면` : `빈 ${SLOT_LABELS[target]} 칸에 끼면`}</p>
      {diff.length === 0 ? (
        <p className={g.note}>달라지는 능력치가 없어요.</p>
      ) : (
        <dl className={g.diff}>
          {diff.map((d) => (
            <div key={d.key}>
              <dt>{d.label}</dt>
              <dd className={d.delta > 0 ? g.up : g.down}>{deltaText(d.delta)}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

/** 세트 장비 이름 (직급·강화 포함 — 판매 확인·알림 줄) */
const sgLabel = (x: Extract<BagEntry, { type: "sg" }>) => `${SG_GRADE_NAMES[x.it.g]} ${plusName(x.gear.name, x.it.e)}`;

/** 11/27 팔기 전에 한 번 더 알릴 것: 과장급 이상 · 강화 +1 이상 · 전설 옵션 (없으면 null) */
function sellCaution(it: { g: number; e: number; L: number }): string | null {
  const why = [it.g >= 2 ? SG_GRADE_NAMES[it.g] : "", it.e > 0 ? `강화 +${it.e}` : "", it.L > 0 ? "전설 옵션" : ""].filter(Boolean);
  return why.length ? `${why.join(" · ")} 장비예요. 판 장비는 되돌릴 수 없어요.` : null;
}

function SgDetail({
  x,
  set,
  count,
  egg,
  diff,
  target,
  cur,
  busy,
  canGear,
  confirming,
  onEquip,
  onUnequip,
  onEnhance,
  onDisassemble,
  onSell,
  onCancel,
  dye,
}: {
  x: Extract<BagEntry, { type: "sg" }>;
  set: SgSet;
  count: number;
  /** 11/19 숨겨진 5세트 효과를 발견했나 (아니면 「???」) */
  egg: boolean;
  diff: StatDiff[];
  target: GearSlot;
  cur: string | null;
  busy: boolean;
  canGear: boolean;
  /** 펼친 확인: 분해(dis) · 11/27 판매(sell) */
  confirming: "dis" | "sell" | null;
  onEquip: () => void;
  onUnequip: () => void;
  onEnhance: (tab: EnhanceTab) => void;
  onDisassemble: () => void;
  onSell: () => void;
  onCancel: () => void;
  /** 12/5 잠수 장비 색 바꾸기 (심해 출장 패키지만) */
  dye?: { cur: number; busy: boolean; onPick: (n: number) => void };
}) {
  const info = SG_SET_INFO[set];
  const got = DISASSEMBLE[x.it.g];
  const price = sgSellValue(x.it);
  const precious = sellCaution(x.it);
  // 이 장비를 끼면 세트 몇 부위가 되나 (같은 세트의 같은 부위를 이미 끼고 있으면 그대로)
  const curIt = cur && isSgCode(cur) ? decodeSg(cur) : null;
  const after = x.slot ? count : count + (curIt && sgSetOf(curIt) === set ? 0 : 1);
  return (
    <div className={g.detail}>
      <Compare diff={diff} target={target} cur={cur} worn={!!x.slot} />
      <ul className={g.optList}>
        <li>
          기본 <EnhStats id={x.code} />
        </li>
        {x.it.o.map(([k, v]) => (
          <li key={k}>{optText(k, v)}</li>
        ))}
        {x.it.L > 0 && (
          <li className={g.legend}>
            {SG_LEGENDS[x.it.L].name} · {SG_LEGENDS[x.it.L].desc}
          </li>
        )}
      </ul>
      <div className={g.setFx}>
        <span>
          {/* 11/19 4개를 넘으면 /5 (숨겨진 5세트 효과) */}
          {info.name}{" "}
          {x.slot
            ? `${count}/${count >= 4 || info.fx ? 5 : 4}`
            : `${count}/${count >= 4 || info.fx ? 5 : 4}, 끼면 ${Math.min(5, after)}/${after >= 4 || info.fx ? 5 : 4}`}
        </span>
        {/* 12/5 심해 출장 패키지: 2·3·4·5개 효과 (심해 구역 안에서만) */}
        {info.fx?.map(([n, t]) => (
          <span key={n} data-on={count >= n || undefined}>
            {n}개 끼면 {t}
          </span>
        ))}
        {info.fx && <span className={g.note}>위 세트 효과는 「{info.only}」 켜져요.</span>}
        {/* 12/6 연계 효과 (야근 빌딩·일반 사냥터) */}
        {info.link?.map(([n, t]) => (
          <span key={`l${n}`} data-on={count >= n || undefined}>
            연계 {n}개 · {t}
          </span>
        ))}
        {info.link && <span className={g.note}>연계 효과는 야근 빌딩·일반 사냥터에서 켜져요 (우두머리 피해는 심해에서도).</span>}
        {dye && (
          <span className={g.deepDye} role="group" aria-label="잠수 장비 색 바꾸기">
            <b>색 바꾸기</b>
            {DEEP_GEAR_DYES.map((d, n) => {
              const [suit, brass] = deepDyeHex(n);
              return (
                <button
                  key={n}
                  type="button"
                  className={g.deepDyeChip}
                  aria-pressed={dye.cur === n}
                  disabled={dye.busy || dye.cur === n}
                  title={`${d.name} (무료 · 다섯 부위 같이)`}
                  aria-label={`${d.name}${dye.cur === n ? ", 지금 색" : ""}`}
                  onClick={() => dye.onPick(n)}
                >
                  <i style={{ background: `linear-gradient(135deg, ${brass} 0 50%, ${suit} 50% 100%)` }} />
                  {d.name}
                </button>
              );
            })}
          </span>
        )}
        {!info.fx && <span data-on={count >= 2 || undefined}>2개 끼면 {info.two}</span>}
        {!info.fx && <span data-on={count >= 4 || undefined}>4개 끼면 {info.four}</span>}
        {/* 11/19 숨겨진 5세트 효과: 판에서 처음 켜지기 전까지는 「???」 */}
        {!info.fx && (
          <span data-on={count >= 5 || undefined} data-egg={egg ? "known" : "hidden"}>
            5개 끼면{" "}
            {egg ? (
              <>
                <b>{SG_EGG[set].name}</b> · {SG_EGG[set].desc}
              </>
            ) : (
              "???"
            )}
          </span>
        )}
      </div>
      <p className={g.note}>
        {x.gear.desc}
        {x.gear.kind === "weapon" ? ` · ${weaponStyleText(x.gear)}` : ""}
      </p>
      {canGear && <p className={g.note}>판매 가격 {pts(price)}</p>}
      {confirming === "sell" ? (
        <div className={g.confirm} role="alert">
          <p>
            {josa(sgLabel(x), "을", "를")} {pts(price)}에 팔아요. 강화와 옵션은 판매 가격에 들어가지 않아요.
          </p>
          {precious && <p className={s.warn}>{precious}</p>}
          <div className={g.actions}>
            <button type="button" className={cx(ui.button, s.sellBtn)} disabled={busy} onClick={onSell}>
              {pts(price)}에 팔기
            </button>
            <button type="button" className={ui.button} onClick={onCancel}>
              그만두기
            </button>
          </div>
        </div>
      ) : confirming === "dis" ? (
        <div className={g.confirm} role="alert">
          <p>
            분해하면 결재 서류 {got.doc}장{got.seal ? `과 인감 도장 ${got.seal}개` : ""}를 받아요.
            {x.it.e > 0 ? ` 강화 +${x.it.e}도 사라져요.` : ""}
          </p>
          <div className={g.actions}>
            <button type="button" className={cx(ui.button, s.sellBtn)} disabled={busy} onClick={onDisassemble}>
              분해하기
            </button>
            <button type="button" className={ui.button} onClick={onCancel}>
              그만두기
            </button>
          </div>
        </div>
      ) : (
        <div className={g.actions}>
          {x.slot ? (
            <button type="button" className={ui.button} disabled={busy} onClick={onUnequip}>
              빼기
            </button>
          ) : (
            <button type="button" className={cx(ui.button, ui.primary)} disabled={busy || x.low || !canGear} onClick={onEquip}>
              장착
            </button>
          )}
          {canGear && (
            <>
              <button type="button" className={ui.button} disabled={busy || x.it.e >= 15} onClick={() => onEnhance("enhance")}>
                {x.it.e >= 15 ? "강화 끝 +15" : "강화"}
              </button>
              <button type="button" className={ui.button} disabled={busy} onClick={() => onEnhance("reroll")}>
                옵션 굴리기
              </button>
              <button type="button" className={ui.button} disabled={busy} onClick={() => onEnhance("inherit")}>
                강화 승계
              </button>
              <button type="button" className={ui.button} disabled={busy || !!x.slot} onClick={onDisassemble}>
                분해
              </button>
              <button type="button" className={cx(ui.button, s.sellBtn)} disabled={busy || !!x.slot} onClick={onSell} aria-label={`팔기, ${pts(price)}`}>
                팔기
              </button>
            </>
          )}
        </div>
      )}
      {x.low && <p className={s.warn}>레벨 50부터 낄 수 있어요.</p>}
    </div>
  );
}

function PotionList({
  view,
  busy,
  qty,
  setQty,
  onSell,
  onSellAll,
}: {
  view: RpgView;
  busy: boolean;
  qty: Record<string, number>;
  setQty: (f: (q: Record<string, number>) => Record<string, number>) => void;
  onSell: (id: string, count?: number) => void;
  onSellAll?: (items: { id: string; count: number }[]) => void;
}) {
  const c = view.character;
  // 단축키는 키보드 기기에서만 보인다 (터치는 사냥 화면의 물약 버튼)
  const coarse = useMediaQuery("(pointer: coarse)");
  const [askAll, setAskAll] = useState(false);
  const potions = POTIONS.flatMap((p) => ((c.potions[p.id] ?? 0) > 0 ? [{ p, count: c.potions[p.id] }] : []));
  if (!potions.length) return <p className={g.note}>물약이 없어요. 상점에서 사거나 사냥터에서 주워요.</p>;
  // 11/27 물약 모두 팔기: 확인 창에 종류별 개수와 합계 (야근 빌딩 60층부터는 물약을 못 마셔서 높은 층에서는 쌓이기만 한다).
  // 부활 쿠키는 빼고 마시는 물약만 (쿠키는 자기 카드의 팔기로 — 운영자)
  const drinks = sellAllPotions(potions);
  const total = drinks.reduce((a, x) => a + x.count, 0);
  const totalValue = drinks.reduce((a, { p, count }) => a + sellValue(p.price) * count, 0);
  // 11/20 운영자: 물약도 세로 카드 격자 (위 아이콘 → 이름 → 단축키 → 값 → 수량·팔기). 설명은 카드에 올리면(title)
  return (
    <>
      {onSellAll && total > 0 && (
        <>
          <div className={g.groupHead}>
            <span>
              마시는 물약 <small>{total.toLocaleString("ko-KR")}개</small>
            </span>
            <button type="button" className={cx(ui.button, s.sellBtn, g.sellAllBtn)} disabled={busy || askAll} onClick={() => setAskAll(true)}>
              모두 팔기
            </button>
          </div>
          {askAll && (
            <div className={g.confirm} role="alert">
              <p>
                {drinks.map(({ p, count }) => `${p.name} ${count}개`).join(", ")}를 모두 팔아요. 합계 {pts(totalValue)}예요.
                {drinks.length < potions.length ? " 부활 쿠키는 팔지 않아요." : ""}
              </p>
              <div className={g.actions}>
                <button
                  type="button"
                  className={cx(ui.button, s.sellBtn)}
                  disabled={busy}
                  onClick={() => {
                    setAskAll(false);
                    setQty(() => ({}));
                    onSellAll(drinks.map(({ p, count }) => ({ id: p.id, count })));
                  }}
                >
                  {pts(totalValue)}에 모두 팔기
                </button>
                <button type="button" className={ui.button} onClick={() => setAskAll(false)}>
                  그만두기
                </button>
              </div>
            </div>
          )}
        </>
      )}
      <ul className={g.cards}>
        {potions.map(({ p, count }) => {
          const price = sellValue(p.price);
          const valueOf = (k: number) => price * k;
          const n = count > 1 ? Math.min(qty[p.id] ?? 0, count) : 1;
          const sell = (k: number) => {
            if (k < 1) return;
            setQty((q) => ({ ...q, [p.id]: 0 }));
            onSell(p.id, k);
          };
          return (
            <li key={p.id} className={g.card}>
              <div className={g.cardPick} title={`${p.desc}. ${p.key ? (coarse ? "사냥 중 물약 버튼으로 먹어요" : `단축키 ${p.key}`) : "자동으로 먹어요"}`}>
                <span className={cx(g.icon, g.cardIcon)}>
                  <RpgIcon art={p.art} size={32} />
                  {count > 1 && <span className={g.count}>×{count}</span>}
                </span>
                <span className={g.cardName}>{p.name}</span>
                {/* 단축키는 키보드 기기에서만 (터치는 사냥 화면의 물약 버튼) */}
                {p.key && !coarse && <span className={g.cardSub}>단축키 {p.key}</span>}
              </div>
              <div className={g.cardFoot}>
                <CardPrice one={price} n={count > 1 ? n : 0} total={valueOf(n)} />
                {count > 1 ? (
                  <SellQty
                    name={p.name}
                    max={count}
                    valueOf={valueOf}
                    value={n}
                    busy={busy}
                    onChange={(v) => setQty((q) => ({ ...q, [p.id]: Math.max(0, v) }))}
                    onSell={() => sell(n)}
                  />
                ) : (
                  <button
                    type="button"
                    className={cx(ui.button, s.sellBtn, g.cardSell)}
                    disabled={busy}
                    onClick={() => sell(1)}
                    aria-label={`${p.name} 팔기, ${pts(price)}`}
                  >
                    팔기
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className={g.note}>되팔면 값의 50%를 받아요.</p>
    </>
  );
}

/** 11/20 카드의 값 한 줄: 고르기 전엔 한 개 값 「7P」, 여러 개 중 고르면 「3개 21P」 */
function CardPrice({ one, n, total }: { one: number; n: number; total: number }) {
  return <span className={g.cardPrice}>{n > 0 ? `${n}개 ${pts(total)}` : pts(one)}</span>;
}

const pct = (r: number) => `${Math.round(r * 100)}%`;

/** 11/20 산 장비·주운 장비 되팔기 값 안내 (팔 수 있는 것 전부 기준 — 산 것부터 판다) */
function SaleNote({ split }: { split: { bought: number; drop: number } }) {
  if (!split.bought) return null;
  return (
    <p className={g.note}>
      {split.drop
        ? `산 ${split.bought}개(${pct(SELL_RATE)})부터 팔고, 드롭 장비 ${split.drop}개는 ${pct(DROP_SELL_RATE)}를 받아요.`
        : `상점에서 산 장비라 ${pct(SELL_RATE)}를 돌려받아요.`}
    </p>
  );
}

/** 여러 개 되팔기: 0개부터 −/+·모두로 개수를 고르고, 팔기 버튼에 합계를 보여 준다 (11/20 valueOf = n개 판 값 — 산 것·주운 것 값이 달라서) */
export function SellQty({
  name,
  max,
  valueOf,
  value,
  busy,
  onChange,
  onSell,
}: {
  name: string;
  max: number;
  valueOf: (n: number) => number;
  value: number;
  busy: boolean;
  onChange: (n: number) => void;
  onSell: () => void;
}) {
  // 11/20 카드 아래: [− n/max +] / [모두|비우기][팔기] (고른 수 합계는 카드 값 줄에)
  const full = value >= max;
  return (
    <div className={g.cardQty} role="group" aria-label={`${name} 팔 개수 (최대 ${max}개)`}>
      <span className={g.cardStep}>
        <button type="button" className={ui.button} disabled={value <= 0} onClick={() => onChange(value - 1)} aria-label="1개 줄이기">
          −
        </button>
        <output className={g.cardCount} aria-live="polite">
          {value}
          <small>/{max}</small>
        </output>
        <button type="button" className={ui.button} disabled={full} onClick={() => onChange(value + 1)} aria-label="1개 늘리기">
          +
        </button>
      </span>
      <span className={g.cardBtns}>
        {/* 모두 고르기 ↔ 고른 것 비우기 (다 고르면 글자가 「비우기」, 수량 칸은 n/n 그대로) */}
        <button type="button" className={ui.button} onClick={() => onChange(full ? 0 : max)} aria-label={full ? "고른 것 비우기" : `모두(${max}개) 고르기`}>
          {full ? "비우기" : "모두"}
        </button>
        <button
          type="button"
          className={cx(ui.button, s.sellBtn, g.cardSell)}
          disabled={busy || value < 1}
          onClick={onSell}
          aria-label={`${name} ${value}개 팔기, 합계 ${valueOf(value)}포인트`}
        >
          팔기
        </button>
      </span>
    </div>
  );
}
