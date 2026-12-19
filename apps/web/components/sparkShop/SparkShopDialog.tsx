"use client";

import { useState } from "react";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { SPARK_COPY, SPARK_TERM_DAYS } from "@/lib/sparkShop/catalog";
import { sparkApi } from "@/lib/sparkShop/client";
import type { SparkAt } from "@/lib/sparkShop/service";
import CartShopDialog, { type CartShopConfig } from "../bungeo/CartShopDialog";
import BubblePreview from "./BubblePreview";
import styles from "./SparkShopDialog.module.css";
import NameThemePreview from "./NameThemePreview";

// 12/17 마을 「반짝 공방」 꾸밈샵 창 (반짝 씨에게 말 걸기 → bridge "spark:open" — game/scenes/WorldScene).
//  새 창을 만들지 않고 부티크·수레 상점 창 틀 그대로 (CartShopDialog). 서버 /api/spark (lib/sparkShop/service)
//  - [말풍선] 탭 = 10일 기간제 (다시 사면 연장) · [이름표] 탭 = 12/17 이름표 테마 영구 소장 (이름 글자 칸). 둘 다 되팔기 불가

const CONFIG: CartShopConfig = {
  title: SPARK_COPY.title,
  hello: SPARK_COPY.hello,
  closed: "",
  loading: SPARK_COPY.loading,
  listLabel: SPARK_COPY.listLabel,
  api: sparkApi,
  bodyDesc: () => "",
  setOf: {},
  tabs: SPARK_COPY.tabs,
  term: { days: SPARK_TERM_DAYS, note: "가방 꾸미기 [말풍선] 칸에 끼우면 머리 위 말풍선이 바뀌어요." },
  notice: "움직임이 멈춰 보이면 설정 → 움직임 줄이기를 확인해 주세요",
  preview: (id, ctx) => <SparkPreview id={id} name={ctx.name} />,
  className: styles.window,
};

// 12/19 미리보기: 실제 크기(1배)가 기본, [크게 보기]를 누르면 2배 (창을 닫았다 열어도 기억)
let bigPref = false;
function SparkPreview({ id, name }: { id: string; name: string }) {
  const [big, setBig] = useState(bigPref);
  const zoom = big ? 2 : 1;
  return (
    <div className={styles.previewWrap}>
      {id.startsWith("nt_") ? <NameThemePreview itemId={id} name={name} zoom={zoom} /> : <BubblePreview itemId={id} zoom={zoom} />}
      <button
        type="button"
        className={styles.zoomBtn}
        aria-pressed={big}
        onClick={() => {
          bigPref = !big;
          setBig(!big);
        }}
      >
        {big ? "실제 크기" : "크게 보기"}
      </button>
    </div>
  );
}

export default function SparkShopLayer({ avatar }: { avatar?: { color: string; body?: string } }) {
  const [open, setOpen] = useState<{ at: SparkAt | null } | null>(null);
  useBridgeEvent("spark:open", (e) => setOpen({ at: e.at }));
  if (!open) return null;
  return <CartShopDialog onClose={() => setOpen(null)} at={open.at} avatar={avatar} config={CONFIG} />;
}
