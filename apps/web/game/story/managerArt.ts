// 12/4 마을 관리인 그림 (Phaser 없이 — 프롤로그 월드·이야기 장면 game/story/cineStage 같이 쓴다)

const FW = 20;
const FH = 28;
const hexRgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] as const;

/** 관리인 시트: 키다리 몸 시트(src)에 남색 모자+금띠·목걸이 명찰·노란 완장 (실루엣 안에서만 칠한다 → 잘림 없음) */
export function managerSheetCanvas(src: CanvasImageSource & { width: number; height: number }): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const x = c.getContext("2d")!;
  x.drawImage(src, 0, 0);
  const id = x.getImageData(0, 0, c.width, c.height),
    d = id.data,
    CW = c.width;
  const A = (px: number, py: number) => d[(py * CW + px) * 4 + 3];
  const lum = (px: number, py: number) => {
    const i = (py * CW + px) * 4;
    return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  };
  const tan = (px: number, py: number) => {
    const i = (py * CW + px) * 4;
    return d[i + 3] > 0 && d[i] > 150 && d[i + 1] > 125 && d[i + 2] < 160 && d[i] - d[i + 2] > 30;
  };
  const set = (px: number, py: number, h: string) => {
    const i = (py * CW + px) * 4;
    const [r, g, b] = hexRgb(h);
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = 255;
  };
  const cols = Math.floor(src.width / FW);
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < cols; col++) {
      const X = col * FW,
        Y = row * FH;
      const op = (xx: number, yy: number) => xx >= 0 && xx < FW && yy >= 0 && yy < FH && A(X + xx, Y + yy) > 0;
      let top = -1;
      for (let yy = 0; yy < FH && top < 0; yy++)
        for (let xx = 0; xx < FW; xx++)
          if (op(xx, yy)) {
            top = yy;
            break;
          }
      if (top < 0) continue;
      const edges = (yy: number) => {
        let l = -1,
          r = -1;
        for (let xx = 0; xx < FW; xx++)
          if (op(xx, yy)) {
            if (l < 0) l = xx;
            r = xx;
          }
        return [l, r] as const;
      };
      // 모자: 고깔 윗부분을 남색, 아래 한 줄은 금띠
      const capB = top + 6;
      for (let yy = top; yy <= capB; yy++)
        for (let xx = 0; xx < FW; xx++) {
          if (!op(xx, yy)) continue;
          const L = lum(X + xx, Y + yy);
          if (L < 60) continue;
          if (yy === capB) set(X + xx, Y + yy, L > 120 ? "#e2bb57" : "#a8822f");
          else set(X + xx, Y + yy, L > 150 ? "#52669a" : L > 105 ? "#3a4a78" : "#2a3558");
        }
      {
        const [l, r] = edges(top + 4);
        const ex = row === 1 ? l + 2 : row === 2 ? r - 2 : (l + r) >> 1;
        if (row !== 3 && op(ex, top + 4) && lum(X + ex, Y + top + 4) >= 40) set(X + ex, Y + top + 4, "#ffd76a");
      }
      // 목걸이 명찰 (뒷모습은 끈만)
      let cb = -1;
      for (let yy = 12; yy < 20 && cb < 0; yy++) {
        let n = 0;
        for (let xx = 0; xx < FW; xx++) if (tan(X + xx, Y + yy)) n++;
        if (n >= 3) cb = yy;
      }
      if (cb < 0) cb = 15;
      const [l1, r1] = edges(cb + 2);
      const bx = row === 0 ? (l1 + r1) >> 1 : row === 1 ? l1 + 3 : r1 - 3;
      const put = (xx: number, yy: number, h: string) => {
        if (op(xx, yy)) set(X + xx, Y + yy, h);
      };
      if (row === 0) {
        put(bx - 2, cb + 1, "#c8443c");
        put(bx + 2, cb + 1, "#c8443c");
        put(bx - 1, cb + 2, "#c8443c");
        put(bx + 1, cb + 2, "#c8443c");
      } else if (row !== 3) {
        const sg = row === 1 ? 1 : -1;
        put(bx + sg, cb + 1, "#c8443c");
        put(bx + sg, cb + 2, "#c8443c");
      }
      if (row !== 3) {
        for (let xx = -1; xx <= 1; xx++) {
          put(bx + xx, cb + 3, "#4f86d8");
          put(bx + xx, cb + 4, "#f4f1e6");
          put(bx + xx, cb + 5, "#f4f1e6");
        }
        put(bx, cb + 4, "#6d7890");
        for (let xx = -1; xx <= 1; xx++) put(bx + xx, cb + 6, "#3a3f52");
      } else {
        for (let xx = 0; xx < FW; xx++) if (tan(X + xx, Y + cb)) set(X + xx, Y + cb, "#c8443c");
      }
      // 완장 (노랑 + 빨간 줄)
      const ay = cb + 3;
      const [la, ra] = edges(ay);
      const ax = row === 2 || row === 3 ? la + 1 : ra - 3;
      for (let xx = 0; xx < 3; xx++) {
        put(ax + xx, ay, "#f0c93e");
        put(ax + xx, ay + 1, "#c9a12a");
      }
      put(ax + 1, ay, "#d6402f");
    }
  x.putImageData(id, 0, 0);
  return c;
}

/** 클립보드 (7×9) */
export function boardCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 7;
  c.height = 9;
  const x = c.getContext("2d")!;
  const r = (a: number, b: number, w: number, h: number, col: string) => {
    x.fillStyle = col;
    x.fillRect(a, b, w, h);
  };
  r(0, 1, 7, 8, "#2a1a10");
  r(1, 2, 5, 6, "#9a6a3a");
  r(1, 3, 5, 5, "#ece6d6");
  r(2, 4, 3, 1, "#8a8a9a");
  r(2, 6, 2, 1, "#8a8a9a");
  r(2, 0, 3, 2, "#2a1a10");
  r(3, 1, 1, 1, "#c8ccd8");
  return c;
}
