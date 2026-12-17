// 12/17 숨은 탭에서도 하트비트가 밀리지 않게: 크롬은 숨은 탭의 메인 스레드 타이머를 1분 단위로 몰아서 깨우지만(집중 제한),
// 전용 Worker 안의 타이머는 그대로 돈다. Worker가 똑딱 신호만 보내고, 할 일은 메인 스레드가 한다.
// Worker를 못 만드는 환경(시험·옛 브라우저·CSP)이면 보통 setInterval로 돌아간다.

export type IntervalHandle = { clear(): void };

const SRC = "let t=null;onmessage=(e)=>{if(t)clearInterval(t);t=null;if(e.data>0)t=setInterval(()=>postMessage(0),e.data);};";

export function workerInterval(fn: () => void, ms: number): IntervalHandle {
  if (typeof Worker !== "undefined" && typeof Blob !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    try {
      const url = URL.createObjectURL(new Blob([SRC], { type: "text/javascript" }));
      const w = new Worker(url);
      URL.revokeObjectURL(url);
      w.onmessage = () => fn();
      w.postMessage(ms);
      return {
        clear: () => {
          w.onmessage = null;
          w.terminate();
        },
      };
    } catch {
      // 아래로
    }
  }
  const t = setInterval(fn, ms);
  return { clear: () => clearInterval(t) };
}
