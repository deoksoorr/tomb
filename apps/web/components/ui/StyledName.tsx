"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { cssGradient, hex, nameColorSpec, namePlateSpec, nameStyleRef, type NameStyleRef } from "@/lib/nameStyle";
import { powerSaveOn } from "@/lib/deviceSettings";
import { cx } from "./cx";
import styles from "./StyledName.module.css";

// 화면(HTML)의 닉네임 꾸미기: 채팅 기록창·친구 목록·랭킹·레이스 시상대·상점 미리보기의 이름.
// 게임 이름표(game/entities/NameStyleView)와 같은 색(lib/nameStyle)을 CSS로 그린다:
//  - 단색 = 글자 색, 그라데이션·무지개·별가루·불꽃 = 글자 모양으로 자른 배경, 빛 테두리 = 글자 빛 그림자
//  - 움직임은 CSS 애니메이션 (prefers-reduced-motion이면 멈춘 그림)
//  - 바탕판은 작은 배경 판으로만 (판 위 글자는 게임처럼 어두운 외곽선을 둘러 어느 판에서도 읽힌다)
// 꾸미기가 없거나 이 화면이 모르는 id면 이름 글자만 그대로 낸다 (기존 모양 그대로).

type Props = {
  name: string;
  /** 착용 목록 (여기서 닉네임 꾸미기만 고른다) */
  look?: readonly string[] | null;
  /** 이미 고른 닉네임 꾸미기 (서버가 준 ns 등) */
  ns?: NameStyleRef | null;
  /** 바탕판은 빼고 글자 색만 (좁은 줄) */
  noPlate?: boolean;
  className?: string;
};

/** 서버 응답의 ns(["nc_sky","np_wood"] 처럼 id 목록)도 착용 목록과 같은 방법으로 읽는다 */
export default function StyledName({ name, look, ns, noPlate, className }: Props) {
  const ref = ns ?? nameStyleRef(look);
  const color = nameColorSpec(ref.color);
  const plate = noPlate ? null : namePlateSpec(ref.plate);
  const el = useRef<HTMLSpanElement>(null);
  const styleKey = `${ref.color ?? ""}|${noPlate ? "" : (ref.plate ?? "")}`;
  // 11/20 사용자 「같은 사람이 연달아 채팅하면 그라데이션 무늬가 줄마다 제각각」: CSS 애니메이션은 줄이 생긴 때부터 돌아서
  // 위상이 줄마다 달랐다 → 모든 이름의 움직임을 문서 시계 0에 맞춰 같은 꾸미기면 어느 줄이든 같은 무늬로 (::after 별·바탕판 포함)
  useLayoutEffect(() => {
    const node = el.current;
    if (!node || typeof node.getAnimations !== "function") return;
    for (const a of node.getAnimations({ subtree: true })) a.startTime = 0;
  }, [styleKey]);
  if (!color && !plate) return className ? <span className={className}>{name}</span> : <>{name}</>;

  const vars: Record<string, string> = {};
  let kind: string | undefined;
  if (color?.kind === "solid") {
    kind = "solid";
    vars["--ns-color"] = hex(color.color);
  } else if (color?.kind === "gradient") {
    kind = "grad";
    vars["--ns-grad"] = cssGradient(color.stops);
  } else if (color?.kind === "fx") {
    kind = color.fx;
    vars["--ns-color"] = hex(color.stops[0]);
    vars["--ns-grad"] = cssGradient(color.stops, color.fx === "rainbow");
    if (color.halo !== undefined) vars["--ns-halo"] = hex(color.halo);
  }
  // 12/17 반짝 공방 이름표 테마: 작은 판 + 글자 그라데이션·외곽선·광택 (판·장식 큰 그림은 게임 머리 위만). 이름표 바탕판과 같이 끼면 테마 판이 먼저
  const theme = color?.kind === "theme" ? color : null;
  if (theme) {
    kind = "theme";
    vars["--ns-grad"] = `linear-gradient(${theme.dir === "h" ? "90deg" : "180deg"}, ${theme.stops.map(hex).join(", ")})`;
    vars["--nt-fill"] = hex(theme.plate.fill);
    vars["--nt-light"] = hex(theme.plate.light);
    vars["--nt-edge"] = hex(theme.plate.edge);
    vars["--nt-edge2"] = hex(theme.plate.edge2);
    vars["--nt-out"] = hex(theme.outline);
    if (theme.halo !== undefined) vars["--ns-halo"] = hex(theme.halo);
  }
  // 12/17 2차 운영자 「티가 안 난다」: 테마 이름은 한 자씩 span으로 나눠 물결(차례로 출렁)·빛줄기를 글자마다 늦춰 흘린다 (이름 길이 제한 안 = 최대 NAME_MAX자 남짓)
  const chars = theme ? Array.from(name).slice(0, 24) : null;
  if (chars && chars.length < Array.from(name).length) chars.push(Array.from(name).slice(24).join(""));
  if (chars) vars["--n"] = String(chars.length);
  if (plate && !theme) {
    vars["--np-fill"] = hex(plate.fill);
    vars["--np-light"] = hex(plate.light);
    vars["--np-edge"] = hex(plate.edge);
    vars["--np-dot"] = hex(plate.dots[0] ?? plate.light);
  }
  return (
    <span ref={el} className={cx(styles.wrap, className)} data-plate={theme ? undefined : plate?.kind} data-theme={theme?.theme} data-grade={theme?.grade} data-still={theme && powerSaveOn() ? "" : undefined} data-fx={kind} style={vars as CSSProperties}>
      <span
        className={styles.text}
        data-kind={kind}
        data-grad={color?.kind === "fx" && color.fx === "glow" && color.stops.length > 1 ? "" : undefined}
        data-move={theme ? "" : undefined}
        data-flow={theme?.moving ? "" : undefined}
        data-glow={theme?.halo !== undefined ? "" : undefined}
        data-still={theme && powerSaveOn() ? "" : undefined}
        data-chars={chars ? "" : undefined}
      >
        {chars
          ? chars.map((ch, i) => (
              <span key={i} className={styles.ch} style={{ "--i": i } as CSSProperties}>
                {ch}
              </span>
            ))
          : name}
      </span>
    </span>
  );
}
