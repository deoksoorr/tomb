import { afterEach, describe, expect, it, vi } from "vitest";
import { watchMoreBelow } from "./moreBelow";

// 12/1 스크롤 칸 흐림 표시: 아래에 더 있으면 data-more, 내려 본 뒤 위에 더 있으면 data-less (끝에 닿으면 없앤다)
afterEach(() => vi.unstubAllGlobals());

function fakeBox(scrollHeight: number, clientHeight: number) {
  const handlers: (() => void)[] = [];
  const el = {
    scrollHeight,
    clientHeight,
    scrollTop: 0,
    dataset: {} as Record<string, string>,
    addEventListener: (_: string, fn: () => void) => handlers.push(fn),
    removeEventListener: () => {},
  };
  return { el, scroll: (top: number) => ((el.scrollTop = top), handlers.forEach((f) => f())) };
}

describe("watchMoreBelow", () => {
  it("맨 위: 아래만 흐림 → 가운데: 위·아래 → 맨 아래: 위만, 짧으면 둘 다 없음", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal(
      "MutationObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => (f(), 0));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const { el, scroll } = fakeBox(1000, 300);
    const stop = watchMoreBelow(el as unknown as HTMLElement);
    expect(el.dataset).toEqual({ more: "" });
    scroll(300);
    expect(el.dataset).toEqual({ more: "", less: "" });
    scroll(700);
    expect(el.dataset).toEqual({ less: "" });
    scroll(0);
    expect(el.dataset).toEqual({ more: "" });
    stop?.();
    const short = fakeBox(200, 300);
    watchMoreBelow(short.el as unknown as HTMLElement);
    expect(short.el.dataset).toEqual({});
  });
});
