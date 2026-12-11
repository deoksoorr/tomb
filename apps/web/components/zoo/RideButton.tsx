"use client";

import { isRideablePet, itemById } from "@tomb/protocol";
import type { MouseEvent } from "react";
import { bridge } from "@/game/bridge";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import { pressProps } from "../overlay/pressProps";
import { cx } from "../ui/cx";
import PixelIcon from "../ui/PixelIcon";
import s from "./zoo.module.css";

/**
 * 타는 펫 타기·내리기 버튼. 탈 수 있는 펫(isRideablePet)을 데리고 메인 맵에 있을 때만 보인다 (타는 중이면 "내리기").
 * 데스크톱은 아래 바로 가기 줄 폭죽 옆(R 키와 같다), 터치는 행동 버튼 묶음 안 (MobileControls). 모양은 className으로 받는다.
 * 상태는 게임의 ride:state(sticky)
 */
export default function RideButton({ variant, className }: { variant: "desktop" | "touch"; className?: string }) {
  const ride = useBridgeValue("ride:state");
  const scene = useBridgeValue("scene:changed")?.scene ?? "world";
  const pet = ride?.pet && isRideablePet(ride.pet) ? ride.pet : null;
  if (!ride || !pet || scene !== "world") return null;
  const name = itemById(pet)?.name ?? "펫";
  return (
    <button
      type="button"
      className={cx(variant === "desktop" ? s.rideDesk : s.rideTouch, className)}
      data-slot={variant === "touch" ? "ride" : undefined}
      aria-pressed={ride.riding}
      // 12/10 요트 위처럼 까닭이 있으면 흐리게만 두고 누르면 안내 (게임이 토스트로 「요트 위에서는 탈 수 없어요.」)
      disabled={!ride.riding && !ride.can && !ride.why}
      data-blocked={!ride.riding && ride.why ? "" : undefined}
      // 터치: 조이스틱을 잡은 채로도 눌리게 누르는 순간 반응 (overlay/pressProps — 멀티터치)
      {...(variant === "touch"
        ? pressProps(() => bridge.emit("input:ride"))
        : {
            onClick: (e: MouseEvent<HTMLButtonElement>) => {
              e.currentTarget.blur();
              bridge.emit("input:ride");
            },
          })}
      aria-label={ride.riding ? `${name}에서 내리기` : `${name}에 올라타기`}
      title={ride.riding ? "내리기 (R)" : ride.why ? ride.why : ride.can ? "올라타기 (R)" : "지금은 탈 수 없어요. 물이나 자리, 놀이기구에서 먼저 나와 주세요"}
    >
      {variant === "desktop" && <PixelIcon name="paw" />}
      {ride.riding ? "내리기" : "타기"}
      {variant === "desktop" && <kbd>R</kbd>}
    </button>
  );
}
