import type { LobbyInfo } from "@tomb/protocol";

// 실시간 서버 주소. 로컬 기본값은 wrangler dev(8787).
// 12/17 로컬: 폰·다른 기기가 http://(컴퓨터 IP):3123 으로 들어오면 localhost는 그 기기 자신이라, 브라우저에서는 지금 연 주소의 호스트로 바꾼다 (IP가 바뀌어도 그대로 된다)
const localRealtime = (): string =>
  typeof window !== "undefined" && window.location.hostname !== "localhost" ? `http://${window.location.hostname}:8787` : "http://localhost:8787";
//  dev-web.sh가 켤 때의 IP를 NEXT_PUBLIC_REALTIME_URL에 넣지만, 켜 둔 동안 IP가 바뀌면 끊겨서 개발 중 브라우저에선 늘 지금 주소를 쓴다
//  (서버 쪽은 같은 컴퓨터라 localhost)
const dev = process.env.NODE_ENV !== "production";
export const REALTIME_HTTP_URL = (dev ? localRealtime() : process.env.NEXT_PUBLIC_REALTIME_URL || localRealtime()).replace(/\/$/, "");
export const REALTIME_WS_URL = REALTIME_HTTP_URL.replace(/^http/, "ws");

/** GET {realtime}/lobby. 실패하면 null */
export async function fetchLobby(signal?: AbortSignal): Promise<LobbyInfo | null> {
  try {
    const res = await fetch(`${REALTIME_HTTP_URL}/lobby`, { signal, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as LobbyInfo;
  } catch {
    return null;
  }
}
