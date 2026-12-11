// 12/9 마리나 시안: 먼바다 물 타일 (넓힌 아래 바다 · 요트 분양 창 미리보기 배경이 같이 쓴다 — Phaser 없이)

/** 먼바다 물 (512 타일 — 바닷가 맨 아래 먼바다 색 #345f8b 근처 세 톤 디더 + 짧은 밝은 물결 줄 + 드문 흰 물마루) */
export function oceanCanvas(): HTMLCanvasElement {
  const N = 512;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const x = c.getContext("2d")!;
  const id = x.createImageData(N, N);
  const h = (a: number, b: number, s: number) => {
    let v = (a * 374761393 + b * 668265263 + s * 2246822519) >>> 0;
    v = Math.imul(v ^ (v >>> 13), 1274126177) >>> 0;
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (px: number, py: number, sc: number, s: number) => {
    const fx = px / sc;
    const fy = py / sc;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const m = N / sc;
    const v = (a: number, b: number) => h(((a % m) + m) % m, ((b % m) + m) % m, s);
    const a = v(ix, iy) + (v(ix + 1, iy) - v(ix, iy)) * tx;
    const b = v(ix, iy + 1) + (v(ix + 1, iy + 1) - v(ix, iy + 1)) * tx;
    return a + (b - a) * ty;
  };
  const TONES = [0x2f5583, 0x345f8b, 0x3a638e, 0x3c6996];
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let py = 0; py < N; py++)
    for (let px = 0; px < N; px++) {
      const n = smooth(px, py, 64, 1) * 0.6 + smooth(px, py, 16, 2) * 0.4;
      const t = n * 3;
      const i = Math.floor(t);
      const f = t - i;
      const th = BAYER[(py & 3) * 4 + (px & 3)] / 16;
      let col = TONES[Math.min(3, i + (f > th ? 1 : 0))];
      const k = (py * N + px) * 4;
      id.data[k] = (col >> 16) & 255;
      id.data[k + 1] = (col >> 8) & 255;
      id.data[k + 2] = col & 255;
      id.data[k + 3] = 255;
      col = 0;
    }
  const set = (px: number, py: number, c: number, a: number) => {
    const k = ((((py % N) + N) % N) * N + (((px % N) + N) % N)) * 4;
    id.data[k] = id.data[k] * (1 - a) + ((c >> 16) & 255) * a;
    id.data[k + 1] = id.data[k + 1] * (1 - a) + ((c >> 8) & 255) * a;
    id.data[k + 2] = id.data[k + 2] * (1 - a) + (c & 255) * a;
  };
  for (let i = 0; i < 520; i++) {
    const px = Math.floor(h(i, 1, 9) * N);
    const py = Math.floor(h(i, 2, 9) * N);
    const len = 3 + Math.floor(h(i, 3, 9) * 7);
    for (let j = 0; j < len; j++) set(px + j, py, 0x6a96c0, 0.55);
  }
  for (let i = 0; i < 46; i++) {
    const px = Math.floor(h(i, 4, 9) * N);
    const py = Math.floor(h(i, 5, 9) * N);
    set(px, py, 0xe8f4fa, 0.9);
    set(px + 1, py, 0xe8f4fa, 0.7);
    set(px - 1, py + 1, 0xc8dcea, 0.5);
  }
  x.putImageData(id, 0, 0);
  return c;
}
