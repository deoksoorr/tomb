"use client";

import { useEffect, useState } from "react";
import { bridge } from "@/game/bridge";
import { errorMessage } from "@/lib/api";
import { FOOD_STACK_MAX, FOOD_TOTAL_MAX, foodName, NO_COOK_PERK } from "@/lib/cooking/catalog";
import { eatWarn, foodRows, foodTotal } from "@/lib/cooking/hudView";
import { buffNamesText, descOf, eatCopy, sellCopy } from "@/lib/cooking/copy";
import { buffDurationMs, foodSellPrice, liveBuffs } from "@/lib/cooking/rules";
import { buffIconFood, buffShort, clock, foodGradeText, minutesText } from "@/lib/cooking/view";
import { orderedFoods, type CookOrder } from "@/lib/cooking/orders";
import { meStore } from "@/lib/hooks/useMe";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import f from "../forage/forage.module.css";
import { cookStore, useCook } from "./cookStore";
import FoodIcon from "./FoodIcon";
import s from "./FoodBag.module.css";

// 12/1 가방 [요리] 칸 (BagDialog 안): 요리 칸(종류마다 20 · 모두 100)의 요리·탄 요리, 눌러서 먹기·팔기.
// 맨 위에 지금 걸린 버프(그림 · 이름 · 남은 시간) — 폰은 위 칩이 작아 여기서 한눈에 본다.
// 먹으면 같은 칸 꾸미기·넘친 버프가 빠지는지 먼저 알려 준다 (lib/cooking/view eatNotice — 서버와 같은 규칙).

export default function FoodBag() {
  const { state, error } = useCook();
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    void cookStore.refresh();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const rows = foodRows(state?.food);
  const total = foodTotal(state?.food);
  const full = total >= FOOD_TOTAL_MAX;
  const sel = rows.find((r) => r.id === pick) ?? null;
  const buffs = state ? liveBuffs(state.buffs, now) : [];
  // 12/3 오늘의 주문에 있는 요리 (아직 안 낸 것) — 칸에 작은 「주문」 표, 고르면 한 줄 안내
  const ordered = orderedFoods(state?.orders);

  async function eat(id: string) {
    setBusy(true);
    setNotice(null);
    try {
      const r = await cookStore.eat(id);
      setNotice(eatCopy(id, r.added, r.until - Date.now()));
      if (!r.state.food[id]) setPick(null);
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setBusy(false);
      setNow(Date.now());
    }
  }

  async function sell(id: string, n: number) {
    setBusy(true);
    setNotice(null);
    try {
      const r = await cookStore.sell({ [id]: n });
      meStore.set(r.me);
      const count = Object.values(r.sold).reduce((a, k) => a + k, 0);
      if (count > 0) bridge.emit("forage:coin");
      setNotice(`${count ? `${foodName(id)} ` : ""}${sellCopy(count, r.earned, r.capped)}`);
      if (!r.state.food[id]) setPick(null);
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="요리" className={s.wrap}>
      {buffs.length > 0 && (
        <ul className={s.buffs} aria-label="걸린 요리 버프">
          {buffs.map((b) => (
            <li key={b.id} title={buffShort(b.id)}>
              <FoodIcon foodId={buffIconFood(b.id)} size={16} />
              <span className={s.buffName}>{buffShort(b.id)}</span>
              <span className={s.buffTime}>{clock(b.until - now)}</span>
            </li>
          ))}
        </ul>
      )}
      {state && (
        <p className={f.bagCount} data-full={full || undefined}>
          <span>요리 칸</span>
          <strong>
            {total} / {FOOD_TOTAL_MAX}
          </strong>
          {full ? <em>가득 찼어요. 먹거나 팔면 다시 담을 수 있어요</em> : <span>종류마다 {FOOD_STACK_MAX}개까지 담겨요</span>}
        </p>
      )}
      {!state ? (
        <p className={error ? ui.error : ui.hint}>{error ?? "불러오는 중…"}</p>
      ) : rows.length === 0 ? (
        <p className={ui.hint}>아직 요리가 없어요. 모닥불·바베큐 그릴·내 집 부엌에서 E를 눌러 채집한 재료로 만들어 보세요.</p>
      ) : (
        <div className={f.bagGrid} role="listbox" aria-label="요리 칸">
          {rows.map(({ id, n }) => (
            <button
              key={id}
              type="button"
              role="option"
              aria-selected={pick === id}
              className={cx(f.bagItem, s.item)}
              onClick={() => setPick(pick === id ? null : id)}
              title={`${foodName(id)} · ${descOf(id)}`}
            >
              <b>{n}</b>
              {ordered.has(id) && (
                <span className={f.gradeBadge} title="오늘의 주문">
                  주문
                </span>
              )}
              <FoodIcon foodId={id} size={32} />
              <span>{foodName(id)}</span>
            </button>
          ))}
        </div>
      )}
      {sel && state && (
        <FoodCard id={sel.id} n={sel.n} warn={eatWarn(state.buffs, sel.id, now)} order={ordered.get(sel.id) ?? null} busy={busy} onEat={() => void eat(sel.id)} onSell={(k) => void sell(sel.id, k)} />
      )}
      {notice && (
        <p className={s.notice} role="status">
          {notice}
        </p>
      )}
      <p className={cx(ui.hint, s.foot)}>꾸미기 버프는 칸마다 하나씩, 한 번에 4개까지 걸려요. 기능 버프는 서로 다른 것 2개까지예요.</p>
    </section>
  );
}

function FoodCard({
  id,
  n,
  warn,
  order,
  busy,
  onEat,
  onSell,
}: {
  id: string;
  n: number;
  warn: string | null;
  /** 12/3 오늘의 주문에 있는 요리면 그 주문 */
  order: CookOrder | null;
  busy: boolean;
  onEat: () => void;
  onSell: (n: number) => void;
}) {
  const price = foodSellPrice(id);
  return (
    <div className={s.card}>
      <FoodIcon foodId={id} size={48} className={s.cardIcon} />
      <div className={s.cardMain}>
        <h4 className={s.cardName}>{foodName(id)}</h4>
        <p className={s.grade}>{foodGradeText(id)}</p>
        <dl className={s.facts}>
          <dt>버프</dt>
          <dd>{buffNamesText(id)}</dd>
          <dt>효과</dt>
          <dd className={s.desc}>{descOf(id)}</dd>
          <dt>지속 시간</dt>
          <dd>{minutesText(buffDurationMs(id, NO_COOK_PERK))}</dd>
          <dt>판매가</dt>
          <dd>{price}P</dd>
          <dt>가진 수</dt>
          <dd>
            {n} / {FOOD_STACK_MAX}
          </dd>
        </dl>
        {order && <p className={s.order}>오늘의 주문 요리예요. 의뢰 게시판에 내면 {order.reward}P를 받아요.</p>}
        {warn && <p className={s.warn}>{warn}</p>}
        <div className={s.btns}>
          <button type="button" className={cx(ui.button, ui.primary)} disabled={busy} onClick={onEat}>
            먹기
          </button>
          <button type="button" className={ui.button} disabled={busy} onClick={() => onSell(1)}>
            팔기 {price}P
          </button>
          {n > 1 && (
            <button type="button" className={ui.button} disabled={busy} onClick={() => onSell(n)}>
              모두 팔기 {price * n}P
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
