# 12/10 요트 앞·뒷모습·돌기 그림 굽기 → apps/web/public/yacht-turn/{디자인}{단계}.bin
# 실행: python3 apps/web/scripts/yacht-turn/bake.py [modern1 runabout2 ...]   (numpy · 3D 도트 모형: boats.py · models.py · models2.py)
# 화면(game/sea/yacht/yachtTurnArt.ts)이 읽는다: 색은 「조리법」 번호(염색 4단계 명암을 그 자리에서 섞음), 판 2벌(기본 · 눈), 밤 불빛 층 2벌,
# 갑판 길이 방향 조각 번호(사람·가구와 깊이 정렬), 점광원·크리스마스 전구·깃대 끝·이름판·물살 자리.
import json, math, os, re, struct, sys, time, zlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from models2 import *  # noqa

ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
OUT = os.path.join(ROOT, "apps", "web", "public", "yacht-turn")
GEOM_TS = os.path.join(ROOT, "packages", "protocol", "src", "yachtDeckGeom.ts")

VIEWS = [("f", 90.0), ("b", 270.0), ("d1", 22.5), ("d2", 45.0), ("d3", 67.5), ("u1", -22.5), ("u2", -45.0), ("u3", -67.5)]
# 12/11 반대쪽 돌기 (운영자 「360도 돌리면 분홍 천막이 왼쪽 오른쪽 왔다갔다」): 서쪽 옆모습은 동쪽 옆모습의 거울(갑판 자리도 거울)이라
# 앞·뒷모습에서 거울로 바꾸면 비대칭 구조물(천막·선실·키)이 좌우로 튄다. 그래서 돌기 동안은 처음 옆모습 쪽(원래 또는 거울) 그대로 실제로 돌린 그림을 쓰고
# 거울 ↔ 원래는 반대 옆모습에 닿을 때만 바꾼다 (game/sea/yacht/yachtTurnStep yachtSeenView). 그때 쓰는 「원래 모형을 서쪽 쪽으로 돌린」 장:
#  p1~p3 앞모습 너머(157.5·135·112.5°) · q1~q3 뒷모습 너머(202.5·225·247.5°)
VIEWS += [("p1", 157.5), ("p2", 135.0), ("p3", 112.5), ("q1", 202.5), ("q2", 225.0), ("q3", 247.5)]
DMY = 3  # 조각 두께 (지도 u 단위)
BUILD = {"modern": build_modern, "runabout": build_runabout, "catamaran": build_catamaran, "trawler": build_trawler, "party": build_party, "patrol": build_patrol, "skiff": build_skiff, "lograft": build_lograft, "sloop": build_sloop}
# 1단계 한 장만 굽는 배 (12/13 어업지도단속선 · 12/16 쪽배 3안)
ONE_TIER = ("patrol",) + DINGHY
# 옆모습 불 색 → 테마 가능한 색 (yachtShopArt yachtLightTheme가 알아보는 색)
NAV_LIGHT = {NAV_RED: (0xff8a7a, 0xff6a5a), NAV_GREEN: (0x9affb0, 0x7aff9a)}


def geom_raw():
    t = open(GEOM_TS, encoding="utf-8").read()
    out = {}
    for m in re.finditer(r"^\s+(\w+): (\{.*\}),\s*$", t, re.M):
        out[m.group(1)] = json.loads(m.group(2))
    return out


class Pal:
    def __init__(self):
        self.idx = {}
        self.rows = []

    def get(self, c, a=255):
        if c is None:
            return 0
        if isinstance(c, Sym):
            k = (c.key(), a)
            if k not in self.idx:
                row = [a, *[round(v, 2) for v in c.c]]
                for i, w in sorted(c.k.items()):
                    if abs(w) > 1e-5:
                        row += [i, round(w, 4)]
                self.idx[k] = len(self.rows) + 1
                self.rows.append(row)
            return self.idx[k]
        k = (("i", int(c)), a)
        if k not in self.idx:
            r, g, b = rgb(c)
            self.idx[k] = len(self.rows) + 1
            self.rows.append([a, r, g, b])
        return self.idx[k]


def blend_lit(lit, x, y, c, a):
    """밤 불빛 층에 알파 섞기 (이미 더 진한 불이 있으면 그대로)"""
    H, W = len(lit), len(lit[0])
    if not (0 <= x < W and 0 <= y < H) or a <= 0:
        return
    cur = lit[y][x]
    if cur is None or cur[1] < a:
        lit[y][x] = (c, min(255, int(a)))


MARKS_JSON = os.path.join(HERE, "marks.json")


def load_marks(geo):
    """12/12 손그림 표식 (gen-yacht-marks.ts) → boats.MARKS"""
    import boats
    if not os.path.exists(MARKS_JSON):
        return
    raw = json.load(open(MARKS_JSON, encoding="utf-8"))
    for k, lst in raw.items():
        if k in geo:
            boats.MARKS[k] = {"hb": geo[k]["hb"], **{m["id"]: (m["x"], m["y"], m["z"]) for m in lst}}


def bake_one(design, tier, geo):
    t0 = time.time()
    load_marks(geo)
    b = BUILD[design](tier)
    M = b.M
    g = geo[f"{design}{tier}"]
    hb = g["hb"]
    # 12/16 쪽배는 낚시 매트·깃발·수중등이 없다 (옆모습 drawDinghy와 같다)
    if design not in DINGHY:
        b.fish_spots(g["seats"], hb)
    # 옆구리 수중등 (옆모습 uw처럼 — 앞·뒷모습에선 양쪽 물빛)
    for t in (() if design in DINGHY else (0.22, 0.52, 0.82)):
        lx = round(b.Lh * t)
        if b.halfD(lx) > 2:
            for sg in (-1, 1):
                b.light(lx, sg * (b.halfD(lx) + 1), 0.5, UNDERWATER, 12)
    bulb_pts = b.bulb_points()
    pal = Pal()
    views = []
    blobs = []
    piv = (M.uc, VS + b.Lh / 2, 0.0)
    for (name, phi) in VIEWS:
        r = render(M, phi)
        tone_outline(r, key="col")
        tone_outline(r, key="cols", setmy=False)
        info = r["info"]
        H, W = info["H"], info["W"]
        col, cols, lit, lits, myv, zbuf = r["col"], r["cols"], r["lit"], r["lits"], r["my"], r["zbuf"]
        f, s = basis(phi)
        def vis_at(u, v, z, slack=2.5):
            X, Y = screen_of(M, info, u, v, z)
            xi, yi = int(round(X)), int(round(Y))
            my = map_y(M, phi, u, v)
            zs = C * my + info["oy"] - yi
            return X, Y, (0 <= xi < W and 0 <= yi < H and zs >= zbuf[yi, xi] - slack)
        lights = []
        for (u, v, z, c, rr) in M.lights:
            X, Y, vis = vis_at(u, v, z)
            kind = c
            lc = c
            if c in NAV_LIGHT:
                kind, lc = NAV_LIGHT[c]
            if vis:
                for L_ in (lit, lits):
                    blend_lit(L_, int(round(X)), int(round(Y)), lc, 255)
            if c == UNDERWATER and v < VS + b.Lh:  # 물빛 타원 (물 위 칸만)
                for dy in range(-3, 5):
                    for dx in range(-10, 11):
                        rq = math.hypot(dx / 10, dy / 5)
                        if rq > 1:
                            continue
                        xx, yy = int(round(X)) + dx, int(round(Y)) + 3 + dy
                        if 0 <= xx < W and 0 <= yy < H and col[yy][xx] is None:
                            a = round((1 - rq) ** 1.5 * 150)
                            for L_ in (lit, lits):
                                blend_lit(L_, xx, yy, UNDERWATER, a)
            lights.append([round(X, 1), round(Y, 1), kind, rr, 1 if vis else 0])
        bulbs = []
        seen = set()
        for i, (u, v, z) in enumerate(bulb_pts):
            X, Y, vis = vis_at(u, v, z, 1.6)
            if not vis:
                continue
            key = (int(round(X)) // 2, int(round(Y)) // 2)
            if key in seen:
                continue
            seen.add(key)
            bulbs.append([int(round(X)), int(round(Y)), len(bulbs) % 4])
        # 잘라 낼 상자 (배 그림 ∪ 밤 불빛)
        ys_, xs_ = [], []
        for y in range(H):
            for x in range(W):
                if col[y][x] is not None or lit[y][x] is not None or lits[y][x] is not None:
                    ys_.append(y); xs_.append(x)
        cx0, cx1 = max(0, min(xs_) - 1), min(W - 1, max(xs_) + 1)
        cy0, cy1 = max(0, min(ys_) - 1), min(H - 1, max(ys_) + 1)
        w, h = cx1 - cx0 + 1, cy1 - cy0 + 1
        mys = [myv[y][x] for y in range(H) for x in range(W) if myv[y][x] is not None and col[y][x] is not None]
        my0 = math.floor(min(mys))
        a_b0 = np.zeros(w * h, np.uint16); a_b1 = np.zeros(w * h, np.uint16)
        a_l0 = np.zeros(w * h, np.uint16); a_l1 = np.zeros(w * h, np.uint16)
        a_sl = np.zeros(w * h, np.uint8)
        for y in range(cy0, cy1 + 1):
            for x in range(cx0, cx1 + 1):
                i = (y - cy0) * w + (x - cx0)
                if col[y][x] is not None:
                    a_b0[i] = pal.get(col[y][x])
                    a_b1[i] = pal.get(cols[y][x])
                    m = myv[y][x]
                    a_sl[i] = max(1, min(255, int((m - my0) // DMY) + 1)) if m is not None else 1
                if lit[y][x] is not None:
                    a_l0[i] = pal.get(lit[y][x][0], lit[y][x][1])
                if lits[y][x] is not None:
                    a_l1[i] = pal.get(lits[y][x][0], lits[y][x][1])
        px, py = screen_of(M, info, *piv)
        sx = lambda p: [round(p[0] - cx0, 1), round(p[1] - cy0, 1)]
        ft = b.flag_top
        V = dict(
            n=name, phi=phi, w=int(w), h=int(h), ax=round(px - cx0, 2), ay=round(py - cy0, 2), my0=my0, dmy=DMY,
            lights=[[round(l[0] - cx0, 1), round(l[1] - cy0, 1), l[2], l[3], l[4]] for l in lights],
            bulbs=[[x - cx0, y - cy0, k] for (x, y, k) in bulbs],
            flag=sx(screen_of(M, info, ft[0], ft[1], ft[2])) if ft else None,
            plate=sx(screen_of(M, info, M.uc, VS - 0.5, b.S * 0.55)),
            stern=sx(screen_of(M, info, M.uc, VS - 1, 0)),
            bow=sx(screen_of(M, info, M.uc, VS + b.Lh - 1, 0)),
        )
        for arr in (a_b0, a_b1, a_l0, a_l1, a_sl):
            blobs.append(arr.tobytes())
        views.append(V)
    head = dict(v=1, design=design, tier=tier, L=b.Lh, D=b.D, S=b.S, C=C, pal=pal.rows, views=views, hw2=round(b.hw(2), 2))
    hj = json.dumps(head, separators=(",", ":")).encode("utf-8")
    body = bytearray(struct.pack("<I", len(hj)) + hj)
    while len(body) % 2:
        body.append(0)
    for bl in blobs:
        body += bl
        while len(body) % 2:
            body.append(0)
    os.makedirs(OUT, exist_ok=True)
    data = zlib.compress(bytes(body), 9)
    open(os.path.join(OUT, f"{design}{tier}.bin"), "wb").write(data)
    print(f"{design}{tier}: pal {len(pal.rows)} · {len(data) // 1024}KB · {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    geo = geom_raw()
    # 12/13 어업지도단속선(patrol)은 1단계 한 장
    want = sys.argv[1:] or [f"{d}{t}" for d in BUILD for t in ((1,) if d in ONE_TIER else (1, 2, 3))]
    for k in want:
        bake_one(k[:-1], int(k[-1]), geo)
