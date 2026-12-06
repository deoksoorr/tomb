"use client";

import { useEffect, useRef, useState } from "react";
import { errorMessage, request } from "@/lib/api";
import { MATE_COLORS, MATE_FISH, MATE_SCALE_COLOR_COST, MATE_SPECIES, mateItemId, type MateSpecies } from "@/lib/deep/mates";
import type { MateDexResponse, MateRecolorResponse } from "@/lib/deep/mateService";
import { mateFishFrame, mateGlowColor, mateLightAt } from "@/game/sprites/mateFish";
import { css } from "@/game/sprites/pixel";
import { applyStyle, takeOff, wearStashed } from "../account/actions";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import st from "./MateDex.module.css";

// 12/5 도감 [동료 물고기] 탭 (시안 fish_cards.png 카드 5장 모양): 가진 종은 그림·이름·한 줄·나오는 곳·확률(판당)·효과 + 색 칸 4개,
// 못 만난 종은 그림자. 가진 색을 누르면 그 색으로 끼우고, 없는 색은 비늘 10개로 연다 (서버 /api/deep/mate — 연 색은 바로 끼운다).

const pct = (p: number) => `${Math.round(p * 1000) / 10}%`;

/** 물고기 그림 칸 (바다 바탕 + 정수 배율, 해파리·초롱아귀는 빛 번짐) */
function FishBox({ species, color, sil, k }: { species: MateSpecies; color: number; sil: boolean; k: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const glowy = !!mateGlowColor(species, 0);
  useEffect(() => {
    const c = ref.current;
    const x = c?.getContext("2d");
    if (!c || !x) return;
    const W = c.width;
    const H = c.height;
    x.imageSmoothingEnabled = false;
    const gr = x.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, glowy ? "#0e1a3a" : "#1f5a7a");
    gr.addColorStop(1, glowy ? "#060a1c" : "#0e2a48");
    x.fillStyle = gr;
    x.fillRect(0, 0, W, H);
    // 물속 작은 점
    for (let i = 0; i < 14; i++) {
      const s = Math.sin(i * 127.1 + species.length * 31.7) * 43758.5453;
      const t = Math.sin(i * 311.7 + species.length * 17.3) * 12543.123;
      x.fillStyle = "rgba(220,248,255,0.35)";
      x.fillRect(4 + (s - Math.floor(s)) * (W - 8), 4 + (t - Math.floor(t)) * (H - 8), 2, 2);
    }
    const g = mateFishFrame(species, color, 1);
    const sx = Math.round((W - g.w * k) / 2);
    const sy = Math.round((H - g.h * k) / 2);
    const glow = mateGlowColor(species, color);
    const la = mateLightAt(species, 1);
    if (!sil && glow !== null && la) {
      const gx = sx + la[0] * k;
      const gy = sy + la[1] * k;
      const r = Math.max(W, H) * 0.45;
      const rg = x.createRadialGradient(gx, gy, 0, gx, gy, r);
      rg.addColorStop(0, css(glow, 0.45));
      rg.addColorStop(0.4, css(glow, 0.18));
      rg.addColorStop(1, css(glow, 0));
      x.fillStyle = rg;
      x.fillRect(0, 0, W, H);
    }
    const tmp = g.toCanvas();
    if (sil) {
      const t2 = tmp.getContext("2d")!;
      t2.globalCompositeOperation = "source-atop";
      t2.fillStyle = "#0a1420";
      t2.fillRect(0, 0, tmp.width, tmp.height);
      x.globalAlpha = 0.85;
    }
    x.drawImage(tmp, sx, sy, g.w * k, g.h * k);
    x.globalAlpha = 1;
  }, [species, color, sil, k, glowy]);
  return <canvas ref={ref} className={st.box} width={292} height={150} role="img" aria-label={sil ? "아직 못 만난 동료 물고기" : `${MATE_FISH[species].name} 그림`} />;
}

export default function MateDex() {
  const [data, setData] = useState<MateDexResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<Partial<Record<MateSpecies, number>>>({});
  const [note, setNote] = useState<string | null>(null);
  const load = () =>
    request<MateDexResponse>("/api/deep/mate", { cache: "no-store" })
      .then((d) => {
        setData(d);
        setErr(null);
      })
      .catch((e) => setErr(errorMessage(e)));
  useEffect(() => {
    void load();
  }, []);

  const run = async (task: () => Promise<void>, done: string) => {
    setBusy(true);
    setNote(null);
    try {
      await task();
      setNote(done);
      await load();
    } catch (e) {
      setNote(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <p className={err ? ui.error : ui.hint}>{err ?? "도감을 펼치는 중…"}</p>;
  const have = data.fish.filter((f) => f.colors.includes(0)).length;
  return (
    <div className={st.wrap}>
      <div className={st.head}>
        <span>
          동료 물고기 {have}/{MATE_SPECIES.length}
        </span>
        <span className={st.scales}>
          비늘 <b>{data.scales}</b>
        </span>
      </div>
      <p className={st.sub}>꾸미기 창 [펫] 칸 아래 「동료 물고기」 줄 · 펫과 함께 낄 수 있어요 · 한 번에 한 마리 · 효과는 끼운 한 마리만</p>
      {note && (
        <p className={ui.hint} role="status">
          {note}
        </p>
      )}
      <ul className={st.cards}>
        {data.fish.map((f) => {
          const d = MATE_FISH[f.species];
          const own = f.colors.includes(0);
          const show = pick[f.species] ?? f.worn ?? 0;
          const shown = f.colors.includes(show) ? show : 0;
          const locked = !f.colors.includes(show);
          return (
            <li key={f.species} className={st.card} data-own={own || undefined} data-worn={f.worn !== null || undefined}>
              <span className={st.no}>No.{String(d.no).padStart(2, "0")}</span>
              {f.worn !== null && <span className={st.wornTag}>끼운 중</span>}
              <FishBox species={f.species} color={locked ? show : shown} sil={!own} k={f.species === "turtle" || f.species === "angler" ? 6 : 7} />
              <b className={st.name}>{d.name}</b>
              <span className={st.line}>{d.line}</span>
              <dl className={st.facts}>
                <div>
                  <dt>나오는 곳</dt>
                  <dd>{d.where}</dd>
                </div>
                <div>
                  <dt>확률(판당)</dt>
                  <dd className={st.odds}>{pct(d.p)}</dd>
                </div>
              </dl>
              <div className={st.eff}>
                <span>효과</span>
                <b>{d.eff}</b>
              </div>
              {own ? (
                <div className={st.colors}>
                  <div className={st.swatches} role="group" aria-label={`${d.name} 색`}>
                    {Array.from({ length: MATE_COLORS }, (_, c) => {
                      const has = f.colors.includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          className={st.swatch}
                          data-has={has || undefined}
                          aria-pressed={show === c}
                          title={`${d.colors[c]}${has ? "" : " · 비늘 10개"}`}
                          aria-label={`${d.colors[c]}${has ? (f.worn === c ? ", 끼운 중" : "") : ", 아직 없음"}`}
                          onClick={() => setPick((p) => ({ ...p, [f.species]: c }))}
                        >
                          <SwatchIcon species={f.species} color={c} dim={!has} />
                        </button>
                      );
                    })}
                  </div>
                  <span className={st.colorName}>
                    {d.colors[show]}
                    {locked ? " · 아직 없는 색" : f.worn === show ? " · 끼운 중" : ""}
                  </span>
                  {locked ? (
                    <button
                      type="button"
                      className={cx(ui.button, ui.primary, st.act)}
                      disabled={busy || data.scales < MATE_SCALE_COLOR_COST}
                      onClick={() =>
                        void run(async () => {
                          const res = await request<MateRecolorResponse>("/api/deep/mate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ species: f.species, color: show }) });
                          applyStyle(res);
                        }, `${d.name} ${d.colors[show]}을(를) 열고 끼웠어요. 비늘 ${MATE_SCALE_COLOR_COST}개를 썼어요.`)
                      }
                    >
                      {data.scales < MATE_SCALE_COLOR_COST ? `비늘이 모자라요 (${data.scales}/${MATE_SCALE_COLOR_COST})` : `비늘 ${MATE_SCALE_COLOR_COST}개로 이 색 열기`}
                    </button>
                  ) : f.worn === show ? (
                    <button type="button" className={cx(ui.button, st.act)} disabled={busy} onClick={() => void run(() => takeOff("mate"), `${d.name}을(를) 뺐어요.`)}>
                      빼기
                    </button>
                  ) : (
                    <button type="button" className={cx(ui.button, ui.primary, st.act)} disabled={busy} onClick={() => void run(() => wearStashed(mateItemId(f.species, show)), `${d.name}(${d.colors[show]})을(를) 끼웠어요.`)}>
                      이 색으로 끼우기
                    </button>
                  )}
                </div>
              ) : (
                <p className={st.never}>아직 못 만났어요</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className={st.sub}>같은 종이 또 나오면 「비늘 1개」 · 비늘 {MATE_SCALE_COLOR_COST}개로 색 바꾸기</p>
    </div>
  );
}

function SwatchIcon({ species, color, dim }: { species: MateSpecies; color: number; dim: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const x = c?.getContext("2d");
    if (!c || !x) return;
    x.clearRect(0, 0, c.width, c.height);
    const g = mateFishFrame(species, color, 1);
    x.globalAlpha = dim ? 0.4 : 1;
    x.drawImage(g.toCanvas(), Math.floor((c.width - g.w) / 2), Math.floor((c.height - g.h) / 2));
  }, [species, color, dim]);
  return <canvas ref={ref} width={24} height={20} className={st.swatchCanvas} aria-hidden="true" />;
}
