import { REALTIME_HTTP_URL } from "./realtime";

// 서버 전용 환경변수. 모듈 로드 시점이 아니라 사용할 때 읽는다.
// → 빌드 단계에 시크릿이 없어도 되고, 테스트에서 process.env를 바꿔 끼울 수 있다.

const isProd = () => process.env.NODE_ENV === "production";

function read(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

/** 운영에서 빠지면 사용 시점에 실패시킨다(500 + 로그). 로컬에서는 계정 없이 돌도록 개발용 기본값을 쓴다. */
function required(name: string, devFallback: string): string {
  const v = read(name);
  if (v) return v;
  if (isProd()) throw new Error(`[env] ${name} 환경변수가 없습니다. Vercel 프로젝트 설정에 추가하세요.`);
  return devFallback;
}

export const env = {
  isProd,
  sessionSecret: () => required("SESSION_SECRET", "dev-session-secret-change-me"),
  /** realtime(wrangler dev)의 개발용 기본값과 같아야 로컬 입장이 된다 */
  joinSecret: () => required("JOIN_SECRET", "dev-join-secret-change-me"),
  adminKey: () => required("ADMIN_KEY", "dev-admin"),

  /** Vercel Marketplace(KV_*)와 Upstash 콘솔(UPSTASH_*) 두 이름을 모두 받는다 */
  redis(): { url: string; token: string } | null {
    const url = read("KV_REST_API_URL") ?? read("UPSTASH_REDIS_REST_URL");
    const token = read("KV_REST_API_TOKEN") ?? read("UPSTASH_REDIS_REST_TOKEN");
    return url && token ? { url, token } : null;
  },
  /** 12/11 로컬 개발: 이 컴퓨터의 도커 Redis(scripts/dev-redis.sh)를 쓰는 중인지. 운영·외부 Redis면 false → 로컬 운영자 심기 같은 개발 편의만 켠다 */
  localRedis(): boolean {
    const conn = env.redis();
    if (!conn || isProd()) return false;
    try {
      return ["localhost", "127.0.0.1", "[::1]", "::1"].includes(new URL(conn.url).hostname);
    } catch {
      return false;
    }
  },

  // ── Vercel Blob: 두 연결 방식을 모두 받는다 ──
  // 1) 읽기쓰기 토큰 BLOB_READ_WRITE_TOKEN (`vercel_blob_rw_<storeId>_<secret>`)
  // 2) OIDC: BLOB_STORE_ID(`store_<storeId>`) + 런타임에 Vercel이 주는 OIDC 토큰 (SDK가 알아서 읽는다)
  /** 있으면 SDK 호출에 명시적으로 넘기고, 없으면 넘기지 않아 SDK가 OIDC로 인증하게 둔다 */
  blobToken: () => read("BLOB_READ_WRITE_TOKEN"),
  /** 스토어 id. @vercel/blob과 같은 규칙: 토큰의 네 번째 조각, 또는 BLOB_STORE_ID에서 `store_` 접두사를 뗀 값 */
  blobStoreId(): string | undefined {
    const id = read("BLOB_READ_WRITE_TOKEN")?.split("_")[3] || read("BLOB_STORE_ID");
    return id?.replace(/^store_/, "") || undefined;
  },
  blobEnabled: (): boolean => !!env.blobStoreId(),
  blobWebhookKey: () => read("BLOB_WEBHOOK_PUBLIC_KEY"),

  /** 브라우저가 접속할 실시간 서버 주소. 운영에서 빠지면 입장 토큰의 wsUrl이 localhost가 되므로 실패시킨다 */
  realtimePublicUrl: () => required("NEXT_PUBLIC_REALTIME_URL", REALTIME_HTTP_URL).replace(/\/$/, ""),
  realtimeWsUrl: (): string => env.realtimePublicUrl().replace(/^http/, "ws"),
  /** 서버에서 로비를 조회할 주소. 내부망 주소가 따로 있으면 REALTIME_INTERNAL_URL로 덮어쓴다 */
  realtimeHttpUrl: (): string => read("REALTIME_INTERNAL_URL")?.replace(/\/$/, "") ?? env.realtimePublicUrl(),

  /** 관리자 화면·API에 들어올 수 있는 IP 목록 (쉼표 구분, CIDR 가능). 규칙은 lib/ipAllow.ts */
  adminAllowedIps: () => read("ADMIN_ALLOWED_IPS"),
  /**
   * 12/17 관리자 화면 비밀 경로 (앞 / 없이, 영문 소문자·숫자·하이픈 8자 이상). 있으면 그 경로가 관리자 화면이 되고
   * /admin은 일반 404로 숨긴다 (proxy.ts). 형식이 틀리거나 없으면 null — 예전처럼 /admin. 관리자 API 경로는 그대로
   */
  adminPath: (): string | null => {
    const v = read("ADMIN_PATH")?.trim();
    return v && /^[a-z0-9-]{8,}$/.test(v) && v !== "admin" ? v : null;
  },
  /**
   * 12/15 관리자 IP 검사 방식. require(기본 — 지금처럼 ADMIN_ALLOWED_IPS 필수) / off(패스키만).
   * off여도 패스키가 켜져 있고(ADMIN_PASSKEY=on) 하나 이상 등록돼 있을 때만 IP 검사를 건너뛴다 (lib/adminPasskeyGate)
   */
  adminIpMode: (): "require" | "off" => (read("ADMIN_IP_MODE")?.toLowerCase() === "off" ? "off" : "require"),
  /** 12/15 관리자 로그인 패스키(WebAuthn). on일 때만 켜진다 (기본 off) */
  adminPasskey: (): boolean => read("ADMIN_PASSKEY")?.toLowerCase() === "on",
  /** 패스키 RP ID = 도메인 (로컬 localhost, 실서버 myproject.rip). IP 주소는 RP ID가 될 수 없다 */
  adminPasskeyRpId: () => required("ADMIN_PASSKEY_RP_ID", "localhost"),
  /** 패스키를 받을 출처 (쉼표로 여러 개). 로컬 기본값 http://localhost:<WEB_PORT> */
  adminPasskeyOrigins: (): string[] =>
    required("ADMIN_PASSKEY_ORIGIN", `http://localhost:${read("WEB_PORT") ?? "3000"}`)
      .split(",")
      .map((o) => o.trim().replace(/\/$/, ""))
      .filter(Boolean),

  /** 배포 식별자 (next.config.ts의 NEXT_PUBLIC_APP_VERSION과 같은 규칙). 클라이언트가 자기 빌드 값과 비교해 새 버전을 안내한다 */
  appVersion: () => read("VERCEL_DEPLOYMENT_ID") ?? read("VERCEL_GIT_COMMIT_SHA") ?? "dev",

  /** 문의 → GitHub 이슈. 둘 다 있어야 켜진다. 토큰은 그 저장소의 Issues 읽기·쓰기만 있는 fine-grained PAT */
  github(): { token: string; repo: string } | null {
    const token = read("GITHUB_TOKEN");
    const repo = read("GITHUB_INQUIRY_REPO");
    return token && repo && /^[\w.-]+\/[\w.-]+$/.test(repo) ? { token, repo } : null;
  },

  /**
   * 구글 계정 연결·로그인 (lib/googleAuth.ts). 둘 다 있어야 켜진다 — 없으면 구글 단추·경로를 모두 숨긴다(지금처럼 코드만).
   * 운영·테스트 서버(Vercel Production / Preview staging)에 각각 넣는다
   */
  google(): { clientId: string; clientSecret: string } | null {
    const clientId = read("GOOGLE_CLIENT_ID");
    const clientSecret = read("GOOGLE_CLIENT_SECRET");
    return clientId && clientSecret ? { clientId, clientSecret } : null;
  },
  /** 로컬 개발 전용 모의 구글 (GOOGLE_MOCK=1). 운영 빌드(NODE_ENV=production — Vercel 미리보기 포함)에서는 절대 켜지지 않는다 */
  googleMock: (): boolean => !isProd() && read("GOOGLE_MOCK") === "1",

  /** MemoryStore가 처음 뜰 때 심는 목업 묘비 수 */
  mockGraves(): number {
    const n = Number(read("MOCK_GRAVES") ?? 30);
    return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), 5000) : 30;
  },
};
