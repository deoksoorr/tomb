"use client";

import { nameThemeOf } from "@tomb/protocol";
import NameThemeCanvas from "../ui/NameThemeCanvas";
import styles from "./SparkShopDialog.module.css";

// 12/17 반짝 공방 이름표 미리 보기: 게임 머리 위와 같은 굽기(components/ui/NameThemeCanvas — 같은 프레임·밤 빛)로 내 이름을 실제 크기(1배)로 보여 준다.
// 가방 미리보기도 같은 컴포넌트를 쓴다

export default function NameThemePreview({ itemId, name, zoom = 1 }: { itemId: string; name: string; zoom?: number }) {
  const row = nameThemeOf(itemId);
  return (
    <div className={styles.preview}>
      {row && <NameThemeCanvas theme={row.theme} name={name || "내 이름"} className={styles.canvas} zoom={zoom} label={`${row.name} 미리 보기`} />}
    </div>
  );
}
