"use client";

import { ALLEY_BODIES } from "@tomb/protocol";
import { BUNGEO_TITLE } from "@/lib/bungeo/cart";
import { bungeoApi } from "@/lib/bungeo/client";
import type { BungeoAt } from "@/lib/bungeo/service";
import CartShopDialog, { type CartShopConfig } from "./CartShopDialog";

// 11/22 「골목 붕어빵 수레」 창 (이스터에그 한정 상점 — 밤에 가끔 나오는 수레 앞에서 E). 서버 /api/bungeo (lib/bungeo/service).
//  - 영구 소장만 · 값 고정. 묶음: 외형 · 캠퍼스 후드핏 · 겨울 데이트룩 · 낱개 겉옷 (세트는 다 입으면 칭호 덤)
//  - 11/29 창 틀은 셀렉트숍과 같이 쓴다 (CartShopDialog) — 문구·API만 여기서

const CONFIG: CartShopConfig = {
  title: BUNGEO_TITLE,
  hello: "어서 와요, 갓 구운 붕어빵 냄새 맡고 왔죠? 여기 물건은 이 수레에서만 팔아요. 모두 영구 소장이에요.",
  closed: "수레가 떠나고 빈자리엔 김만 조금 남았어요. 언젠가 밤에 또 올지도 몰라요.",
  loading: "붕어빵 굽는 중이에요…",
  listLabel: "수레 물건",
  api: bungeoApi,
  bodyDesc: (id) => ALLEY_BODIES.find((b) => b.id === id)?.desc ?? "",
  setOf: { "캠퍼스 후드핏": "campus-hoodie", "겨울 데이트룩": "winter-date" },
};

/** at = 수레에 말을 건 맵·자리 (11/23 서버가 그 회차 수레 가까이인지 본다 — 멀면 「수레 가까이에서 살 수 있어요」) */
type Props = {
  onClose: () => void;
  at?: BungeoAt | null;
  avatar?: { color: string; body?: string };
};

export default function BungeoCartDialog({ onClose, at = null, avatar }: Props) {
  return <CartShopDialog onClose={onClose} at={at} avatar={avatar} config={CONFIG} />;
}
