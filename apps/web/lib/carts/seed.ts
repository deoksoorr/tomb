import "server-only";

// 11/29 비밀 수레(붕어빵 수레 · 밤의 셀렉트숍) 일정 씨앗에 섞는 서버 비밀값. 서버 전용 — 화면 코드에서 부르지 않는다.
//  - 운영·테스트 서버(Vercel Production · Preview)에 CART_SEED_SECRET를 넣는다. 바꾸면 그 뒤 회차 자리·시각이 모두 바뀐다 (한 번 정하면 그대로 둔다)
//  - 운영에서 빠지면 아래 고정값으로 돌고 경고만 남긴다 (수레는 그대로 열린다 — 다만 이 코드를 아는 사람은 일정을 계산할 수 있다)
//  - 로컬 개발·테스트는 개발용 기본값

const DEV_SECRET = "dev-cart-seed";
const PROD_FALLBACK = "tomb-cart-seed-fallback";
let warned = false;

/** 비밀값을 씨앗에 섞기 시작하는 게임 날짜 (이전 회차 — 이미 지난 붕어빵 수레 자리·바퀴 자국은 예전 씨앗 그대로) */
export const CART_SECRET_FROM = "20261130";

export function cartSeedSecret(): string {
  const v = process.env.CART_SEED_SECRET?.trim();
  if (v) return v;
  if (process.env.NODE_ENV !== "production") return DEV_SECRET;
  if (!warned) {
    warned = true;
    console.warn("[carts] CART_SEED_SECRET 환경변수가 없어 고정 기본값으로 수레 일정을 정해요. Vercel 프로젝트 설정에 넣어 주세요.");
  }
  return PROD_FALLBACK;
}

/** 그 게임 날짜의 씨앗 문자열 (CART_SECRET_FROM부터 비밀값을 앞에 붙인다) */
export function cartSeed(day: string, base: string): string {
  return day >= CART_SECRET_FROM ? `${cartSeedSecret()}|${base}` : base;
}
