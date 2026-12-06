import { cvs, disc, hex, rect, type C2 } from "./kit";

// 12/6 입장 연출의 잠수부 (놋쇠 헬멧 + 캔버스 잠수복 — 오른쪽을 본다). 16×22 칸, 한 번 굽는다.

export type DiverPose = "stand" | "crouch" | "arms" | "float0" | "float1" | "land";

const BR = { hi: hex("#ffe39a"), mid: hex("#d6a23c"), sh: hex("#8c5c1e"), dk: hex("#4e300e") };
const SU = { hi: hex("#9fb8c2"), mid: hex("#6c8594"), sh: hex("#44586a"), dk: hex("#2a3644") };
const GL = { dk: hex("#0f1a24"), mid: hex("#1f3c4e"), hi: hex("#9ff0ff") };
const BOOT = hex("#24242c");
const BELT = hex("#33303a");

const cache = new Map<string, HTMLCanvasElement>();

function helmet(x: C2, cx: number, cy: number): void {
  disc(x, cx, cy, 4.6, BR.dk);
  disc(x, cx, cy, 4.0, BR.sh);
  disc(x, cx - 0.4, cy - 0.4, 3.4, BR.mid);
  rect(x, cx - 2, cy - 3, 2, 1, BR.hi);
  rect(x, cx - 3, cy - 2, 1, 2, BR.hi);
  // 앞 유리 (오른쪽)
  disc(x, cx + 2, cy + 0.2, 2.3, BR.dk);
  disc(x, cx + 2, cy + 0.2, 1.7, GL.dk);
  rect(x, cx + 1, cy, 2, 1, GL.mid);
  rect(x, cx + 2, cy - 1, 1, 1, GL.hi);
  // 뒤 호스 꼭지
  rect(x, cx - 5, cy - 1, 2, 2, BR.sh);
  rect(x, cx - 5, cy - 1, 1, 1, BR.mid);
  // 리벳
  rect(x, cx - 1, cy + 3, 1, 1, BR.hi);
  rect(x, cx + 1, cy - 4, 1, 1, BR.hi);
}

/** 잠수부 그림 (가운데 = 몸 가운데) */
export function diverImg(pose: DiverPose): HTMLCanvasElement {
  let c = cache.get(pose);
  if (c) return c;
  const [cv, x] = cvs(18, 24);
  const crouch = pose === "crouch" || pose === "land";
  const dy = crouch ? 3 : 0;
  // 다리·장화
  if (crouch) {
    rect(x, 4, 17, 4, 3, SU.sh);
    rect(x, 9, 17, 4, 3, SU.mid);
    rect(x, 3, 20, 5, 2, BOOT);
    rect(x, 9, 20, 5, 2, BOOT);
    rect(x, 13, 20, 1, 2, BR.sh);
  } else if (pose === "float0" || pose === "float1") {
    const k = pose === "float0" ? 0 : 1;
    rect(x, 5, 16, 3, 4 + k, SU.sh);
    rect(x, 9, 16, 3, 5 - k, SU.mid);
    rect(x, 4, 20 + k, 4, 2, BOOT);
    rect(x, 9, 21 - k, 4, 2, BOOT);
    rect(x, 12, 21 - k, 1, 2, BR.sh);
  } else {
    rect(x, 5, 16, 3, 4, SU.sh);
    rect(x, 9, 16, 3, 4, SU.mid);
    rect(x, 10, 16, 1, 4, SU.hi);
    rect(x, 4, 20, 4, 2, BOOT);
    rect(x, 9, 20, 4, 2, BOOT);
    rect(x, 12, 20, 1, 2, BR.sh);
  }
  // 몸통
  rect(x, 4, 10 + dy, 9, 6, SU.mid);
  rect(x, 4, 10 + dy, 2, 6, SU.sh);
  rect(x, 11, 11 + dy, 1, 4, SU.hi);
  rect(x, 4, 15 + dy, 9, 1, BELT);
  rect(x, 9, 15 + dy, 2, 1, BR.mid);
  // 납 추
  rect(x, 5, 13 + dy, 2, 2, SU.dk);
  // 팔
  if (pose === "arms") {
    rect(x, 11, 3, 2, 8, SU.mid);
    rect(x, 12, 3, 1, 7, SU.hi);
    rect(x, 11, 1, 2, 2, BR.sh);
    rect(x, 4, 4, 2, 7, SU.sh);
    rect(x, 4, 2, 2, 2, BR.dk);
  } else if (pose === "float0" || pose === "float1") {
    const k = pose === "float0" ? 0 : 1;
    rect(x, 12, 11 - k, 3, 2, SU.mid);
    rect(x, 15, 10 - k, 2, 2, BR.sh);
    rect(x, 1, 12 + k, 3, 2, SU.sh);
    rect(x, 0, 12 + k, 1, 2, BR.dk);
  } else {
    rect(x, 12, 11 + dy, 2, 5, SU.mid);
    rect(x, 13, 11 + dy, 1, 4, SU.hi);
    rect(x, 12, 16 + dy, 2, 1, BR.sh);
    rect(x, 3, 11 + dy, 2, 5, SU.sh);
    rect(x, 3, 16 + dy, 2, 1, BR.dk);
  }
  // 놋쇠 가슴판 + 헬멧
  rect(x, 3, 9 + dy, 11, 2, BR.sh);
  rect(x, 4, 9 + dy, 9, 1, BR.mid);
  rect(x, 6, 9 + dy, 2, 1, BR.hi);
  helmet(x, 8.5, 4.6 + dy);
  c = cv;
  cache.set(pose, c);
  return c;
}

/** 헬멧 뒤 호스 꼭지 자리 (그림 왼쪽 위 기준) */
export const HOSE_AT = { x: 3, y: 4 } as const;
