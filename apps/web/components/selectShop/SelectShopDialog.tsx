"use client";

import { SELECT_BODIES } from "@tomb/protocol";
import { SELECT_COPY } from "@/lib/selectShop/cart";
import { selectShopApi } from "@/lib/selectShop/client";
import { selectSetText, selectVipText } from "@/lib/selectShop/setText";
import type { SelectAt } from "@/lib/selectShop/service";
import CartShopDialog, { type CartShopConfig } from "../bungeo/CartShopDialog";
import SelectSetPreview, { SELECT_VIP_PICK } from "./SelectSetPreview";
import styles from "./SelectShopDialog.module.css";

// 11/29 비밀 수레 「밤의 셀렉트숍」 창 (밤에 가끔 어딘가에 서는 수레 앞, 선글라스 낀 고양이 주인에게 E). 서버 /api/selectshop (lib/selectShop/service).
//  - 붕어빵 수레 창 틀을 그대로 쓴다 (CartShopDialog — 운영자 규칙 「있는 창 다시 쓰기」), 색만 밤 부티크 (SelectShopDialog.module.css)
//  - 영구 소장만 · 값 고정. 묶음: 외형 · 펫 · 네 벌(겨울 런웨이 · 스키 리조트 · 호텔 라운지 · 요트 클럽) · 등 (세트는 다 입으면 칭호·연출 덤).
//    11/29 운영자 「리스트 다 보여주자 — 상시판매」: 목록은 늘 전부 같다 (한정이라 하지 않는다 — 수레가 드물 뿐)
//  - 11/29 세트마다 「한 벌 입어 보기」 + 맨 위 「네 벌 모두 (셀렉트숍 VIP)」: 게임 화면 그대로 다섯 점·칭호 판·연출 (SelectSetPreview)
//  - 문을 닫은 뒤에 열면 「닫았어요」만 (언제 오는지는 말하지 않는다)

const CONFIG: CartShopConfig = {
  // 문구는 모두 lib/selectShop/cart SELECT_COPY 한곳에서
  title: SELECT_COPY.title,
  hello: SELECT_COPY.subtitle,
  closed: SELECT_COPY.closed,
  loading: SELECT_COPY.loading,
  bought: SELECT_COPY.bought,
  // 한 벌 덤 안내에 칭호 등급·능력까지 (lib/titles에서 — 2차 세트도 같다)
  setText: selectSetText,
  listLabel: "셀렉트숍 물건",
  api: selectShopApi,
  bodyDesc: (id) => SELECT_BODIES.find((b) => b.id === id)?.desc ?? "",
  setOf: { "겨울 런웨이": "winter-runway", "스키 리조트": "ski-resort", "호텔 라운지": "hotel-lounge", "요트 클럽": "yacht-club" },
  className: styles.luxury,
  setPreview: {
    render: (pick, ctx) => <SelectSetPreview pick={pick} ctx={ctx} />,
    all: { id: SELECT_VIP_PICK, label: "네 벌 모두 (셀렉트숍 VIP)", text: selectVipText() },
  },
};

/** at = 수레에 말을 건 맵·자리 (서버가 그 회차 수레 가까이인지 본다) */
type Props = {
  onClose: () => void;
  at?: SelectAt | null;
  avatar?: { color: string; body?: string };
};

export default function SelectShopDialog({ onClose, at = null, avatar }: Props) {
  return <CartShopDialog onClose={onClose} at={at} avatar={avatar} config={CONFIG} />;
}
