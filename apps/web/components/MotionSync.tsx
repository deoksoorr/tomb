"use client";

import { useEffect } from "react";
import { installMotionAttr } from "@/lib/motion";

/** 12/17 움직임 줄이기 설정 → html[data-reduce-motion] (lib/motion). 그리는 것은 없다 */
export default function MotionSync() {
  useEffect(installMotionAttr, []);
  return null;
}
