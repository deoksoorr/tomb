# 요트 앞·뒷모습·돌기 그림 굽기 — 3D 도트(복셀) 모형을 비스듬한 위 시점으로 찍는다 (12/10 시안 vox.py에서 이어 옴).
# 좌표: v = 고물(0) → 뱃머리(L-1), u = 왼쪽 뱃전 port(0) → 오른쪽 뱃전 starboard(B-1), z = 흘수선 위 높이 (px)
# 화면: X = 지도 x, Y = C·지도 y − z  (C = 세로 눌림 — 옆모습의 갑판 깊이 D = C·B)
# 방향 φ: 0 = 뱃머리 오른쪽(옆모습), 90 = 뱃머리 아래(앞모습), 270 = 뱃머리 위(뒷모습)
# 염색: 선체·포인트 색은 Sym(명암 4단계 × 2 — 바탕 색은 화면이 고른다)으로 들고 다녀, 굽는 그림엔 「색 조리법」 번호만 남긴다.
import math
import numpy as np

C = 0.75


class Sym:
    """염색 색 조리법: c(고정 rgb 실수) + Σ w·tone[i]  (i 0~3 선체 명암 · 4~7 포인트 명암)"""
    __slots__ = ("k", "c")
    DEF = [0] * 8  # 기본 염색 명암 (밝기 판단용 — 굽는 배마다 바꾼다)

    def __init__(self, k, c):
        self.k = k
        self.c = c

    @staticmethod
    def slot(i):
        return Sym({i: 1.0}, (0.0, 0.0, 0.0))

    def ev(self):
        r, g, b = self.c
        for i, w in self.k.items():
            t = Sym.DEF[i]
            r += w * ((t >> 16) & 255); g += w * ((t >> 8) & 255); b += w * (t & 255)
        cl = lambda v: max(0, min(255, int(round(v))))
        return (cl(r) << 16) | (cl(g) << 8) | cl(b)

    def key(self):
        return ("s", tuple(sorted((i, round(w, 4)) for i, w in self.k.items() if abs(w) > 1e-5)), tuple(round(v, 2) for v in self.c))


def rgb(c):
    if isinstance(c, Sym):
        c = c.ev()
    return ((c >> 16) & 255, (c >> 8) & 255, c & 255)


def _sym(c):
    if isinstance(c, Sym):
        return c
    return Sym({}, tuple(float(x) for x in rgb(c)))


def mix(a, b, t):
    if isinstance(a, Sym) or isinstance(b, Sym):
        A, B = _sym(a), _sym(b)
        k = {}
        for i, w in A.k.items():
            k[i] = k.get(i, 0) + w * (1 - t)
        for i, w in B.k.items():
            k[i] = k.get(i, 0) + w * t
        return Sym(k, tuple(A.c[j] + (B.c[j] - A.c[j]) * t for j in range(3)))
    ra, ga, ba = rgb(a); rb, gb, bb = rgb(b)
    return (round(ra + (rb - ra) * t) << 16) | (round(ga + (gb - ga) * t) << 8) | round(ba + (bb - ba) * t)


def lum(c):
    r, g, b = rgb(c)
    return (r * 0.3 + g * 0.55 + b * 0.15) / 255


W_HI = 0xfff8ea
SHADE = 0x262a4a
def cloth(c):
    l = lum(c)
    hiT = 0.6 if l > 0.85 else 0.36
    return [mix(c, W_HI, hiT), c, mix(c, SHADE, 0.13 if l > 0.85 else 0.24), mix(c, SHADE, 0.3 if l > 0.85 else 0.46)]

def woodTone(c):
    return [mix(c, 0xffd8a0, 0.42), c, mix(c, 0x2a0e06, 0.28), mix(c, 0x1a0804, 0.5)]

def hsh(x, y, s=0):
    h = (x * 374761393 + y * 668265263 + s * 2246822519) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffffff) / 4294967296


def vn(x, y, sc, salt):
    """부드러운 값 잡음 (yachtArt 눈과 같은 꼴)"""
    gx = x / sc; gy = y / sc
    x0 = math.floor(gx); y0 = math.floor(gy)
    fx = gx - x0; fy = gy - y0
    sx = fx * fx * (3 - 2 * fx); sy = fy * fy * (3 - 2 * fy)
    a = hsh(x0, y0, salt); b = hsh(x0 + 1, y0, salt); c = hsh(x0, y0 + 1, salt); d = hsh(x0 + 1, y0 + 1, salt)
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy


# ── 게임과 같은 고정 색 (yachtArt.ts) ──
TEAK = [0xe8bf88, 0xdaad74, 0xca9962, 0xb3824e, 0x8e6238]
STEEL = [0xf4f6f8, 0xc9d1da, 0x9aa4b0, 0x6a7280]
GOLD = [0xffe9a0, 0xf2c45a, 0xc8913a, 0x8e6428]
VARNISH = [0xd89a58, 0xb87840, 0x8e5a2e]
GLASS = [0x161d2a, 0x26324a, 0x4a6484, 0x9cc2de]
NAVY_GLASS = [0x0d1830, 0x1a2c52, 0x38568a, 0x9cc4ec]
WIN_LIT = [0xffe8b0, 0xffd07a, 0xe8a858]
UNDERWATER = 0x5ae6ff
DASH = [0x3a404c, 0x262a34, 0x1a1d24]
SCREEN = [0x7af0ff, 0x4ab8d8, 0x9aff9a, 0xffd060]
MAHOG = [0xe0a066, 0xc47e48, 0xa8663a, 0x7a4426]
ORANGE = [0xffb070, 0xf07a28, 0xc05a18, 0x8a3c10]
RUBBER = [0x4a4e56, 0x2c2f35]
NET = [0xe4ecf0, 0xffffff]
LAMP_WARM = 0xffd890
NAV_RED = 0xff4a3a
NAV_GREEN = 0x4aff7a
FISH_PAD = [0xeefaff, 0x9ed8ff, 0xffffff, 0x6abcf0]
FISH_RIM = 0x163a6a
FISH_FLAG = [0xffb35a, 0xff7a1e, 0xc8520e]
BAIT = [0xff9a4a, 0xd8662a]
ROD = [0x3a2a22, 0xe8483a, 0xf4f4ee]
SNOW = 0xf6fbff
SNOW_S = 0xd6e4f2
SNOW_NIGHT = 0xa8c4ec
BULB = [0xff5a4a, 0x5ad86a, 0xffd04a, 0x5ab4ff]


class Ctx:
    __slots__ = ("u", "v", "z", "face", "nu", "nv", "tone", "fedge", "bedge", "ao", "toward")


class Model:
    def __init__(self, L, B, Z):
        self.L, self.B, self.Z = L, B, Z
        self.vox = np.zeros((L, B, Z), np.int16)
        self.mats = [None]
        self.lits = [None]
        self.snowy = [False]
        self.lights = []  # (u, v, z, color, r, kind)
        self.bulbs = []   # (u, v, z) 크리스마스 전구 후보
        self.people = []
        self.shadow = True
        self.uc = (B - 1) / 2
        self.vc = (L - 1) / 2

    def mat(self, f, lit=None, snow=True):
        self.mats.append(f)
        self.lits.append(lit)
        self.snowy.append(snow)
        return len(self.mats) - 1

    def fill(self, v0, v1, u0, u1, z0, z1, m):
        """v0..v1, u0..u1 포함, z0 ≤ z < z1 (함수 받음: u0(v), u1(v), z0(v,u), z1(v,u))"""
        for v in range(max(0, int(math.floor(v0))), min(self.L - 1, int(math.ceil(v1))) + 1):
            a = u0(v) if callable(u0) else u0
            b = u1(v) if callable(u1) else u1
            if b < a:
                continue
            for u in range(max(0, int(round(a))), min(self.B - 1, int(round(b))) + 1):
                za = z0(v, u) if callable(z0) else z0
                zb = z1(v, u) if callable(z1) else z1
                za = max(0, int(round(za))); zb = min(self.Z, int(round(zb)))
                if zb > za:
                    self.vox[v, u, za:zb] = m

    def setp(self, v, u, z, m):
        v, u, z = int(round(v)), int(round(u)), int(round(z))
        if 0 <= v < self.L and 0 <= u < self.B and 0 <= z < self.Z:
            self.vox[v, u, z] = m

    def line3(self, a, b, m, thick=0):
        n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1]), abs(b[2] - a[2]), 1) * 2)
        for i in range(n + 1):
            t = i / n
            p = [a[k] + (b[k] - a[k]) * t for k in range(3)]
            self.setp(p[0], p[1], p[2], m)
            if thick:
                self.setp(p[0] + 1, p[1], p[2], m)

    def solid(self, v, u, z):
        return 0 <= v < self.L and 0 <= u < self.B and 0 <= z < self.Z and self.vox[v, u, z] != 0

    def topz(self, v, u):
        col = np.nonzero(self.vox[int(round(v)), int(round(u)), :])[0]
        return int(col.max()) + 1 if len(col) else 0


def basis(phi):
    a = math.radians(phi)
    f = (math.cos(a), math.sin(a))
    s = (math.cos(a + math.pi / 2), math.sin(a + math.pi / 2))
    return f, s


def to_screen(M, phi, u, v, z):
    f, s = basis(phi)
    dv, du = v - M.vc, u - M.uc
    mx = f[0] * dv + s[0] * du
    my = f[1] * dv + s[1] * du
    return mx, C * my - z


def map_y(M, phi, u, v):
    f, s = basis(phi)
    return f[1] * (v - M.vc) + s[1] * (u - M.uc)


def render(M, phi, pad=6, sub=4, shadow=True):
    """→ dict(col, lit, my, zbuf, done, info). col[y][x] = 색(int·Sym) 또는 None, lit = (색, 알파) 또는 None, my = 칸 지도 깊이(u 단위)"""
    f, s = basis(phi)
    L, B, Z = M.L, M.B, M.Z
    xs, ys = [], []
    for v in (0, L - 1):
        for u in (0, B - 1):
            for z in (0, Z):
                X, Y = to_screen(M, phi, u, v, z)
                xs.append(X); ys.append(Y)
    x0 = math.floor(min(xs)) - pad; x1 = math.ceil(max(xs)) + pad
    y0 = math.floor(min(ys)) - pad; y1 = math.ceil(max(ys)) + pad
    W, H = x1 - x0 + 1, y1 - y0 + 1
    Xg, Yg = np.meshgrid(np.arange(x0, x1 + 1, dtype=np.float64), np.arange(y0, y1 + 1, dtype=np.float64))
    hitz = np.full((H, W), -1e9)
    hv = np.zeros((H, W), np.int32); hu = np.zeros((H, W), np.int32); hk = np.zeros((H, W), np.int32)
    first = np.zeros((H, W), bool)
    done = np.zeros((H, W), bool)
    vox = M.vox
    for k in range(Z - 1, -1, -1):
        for j in range(sub):
            zs = k + 1 - (j + 0.5) / sub
            mx = Xg
            my = (Yg + zs) / C
            v = M.vc + f[0] * mx + f[1] * my
            u = M.uc + s[0] * mx + s[1] * my
            vi = np.floor(v + 0.5).astype(np.int32)
            ui = np.floor(u + 0.5).astype(np.int32)
            ok = (~done) & (vi >= 0) & (vi < L) & (ui >= 0) & (ui < B)
            if not ok.any():
                continue
            m = np.zeros((H, W), np.int16)
            m[ok] = vox[vi[ok], ui[ok], k]
            hit = ok & (m != 0)
            if hit.any():
                hv[hit] = vi[hit]; hu[hit] = ui[hit]; hk[hit] = k
                hitz[hit] = zs
                first[hit] = (j == 0)
                done |= hit
    col = [[None] * W for _ in range(H)]
    cols = [[None] * W for _ in range(H)]
    lits = [[None] * W for _ in range(H)]
    litc = [[None] * W for _ in range(H)]
    myv = [[None] * W for _ in range(H)]
    camd = (s[1], f[1])
    ctx = Ctx()
    occ = vox != 0
    lmx, lmy = -0.75, -0.66
    lu = s[0] * lmx + s[1] * lmy
    lv = f[0] * lmx + f[1] * lmy
    for (yy, xx) in zip(*np.nonzero(done)):
        v, u, k = int(hv[yy, xx]), int(hu[yy, xx]), int(hk[yy, xx])
        mid = int(vox[v, u, k])
        top = first[yy, xx] and not (k + 1 < Z and occ[v, u, k + 1])
        ctx.u, ctx.v, ctx.z = u, v, k
        if top:
            ctx.face = "top"; ctx.nu = ctx.nv = 0; ctx.tone = 0
            du, dv = camd
            fu, fv = int(round(u + du)), int(round(v + dv))
            bu, bv = int(round(u - du)), int(round(v - dv))
            ctx.fedge = not M.solid(fv, fu, k)
            ctx.bedge = not M.solid(bv, bu, k)
            ctx.ao = any(M.solid(v + dv2, u + du2, k + 1) for du2, dv2 in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        else:
            ctx.face = "wall"
            gu = gv = 0.0
            for dv2 in range(-2, 3):
                for du2 in range(-2, 3):
                    if (du2 or dv2) and M.solid(v + dv2, u + du2, k):
                        w = 1 / (du2 * du2 + dv2 * dv2)
                        gu -= du2 * w; gv -= dv2 * w
            n = math.hypot(gu, gv)
            if n < 1e-6:
                gu, gv = camd[0], camd[1]; n = math.hypot(gu, gv)
            gu /= n; gv /= n
            ctx.nu, ctx.nv = gu, gv
            nx = f[0] * gv + s[0] * gu
            ctx.tone = -1 if nx < -0.45 else (1 if nx > 0.45 else 0)
            ctx.fedge = ctx.bedge = False
            ctx.ao = False
        c = M.mats[mid](ctx)
        lc = None
        lf = M.lits[mid]
        if lf is not None:
            l0 = lf(ctx)
            if l0 is not None:
                lc = (l0, 255)
        # 눈 (겨울·크리스마스 판): 지붕·갑판 윗면 — 지도 좌표 잡음이라 돌기 그림끼리 같은 자리
        cs, lcs = c, lc
        if top and M.snowy[mid]:
            gx, gy = v, u * C
            n = vn(gx, gy * 1.6, 7, 41) * 0.75 + vn(gx, gy, 3, 42) * 0.25
            hi = k > getattr(M, "deck_z", 0) + 2
            if n > (0.30 if hi else 0.44):
                cs = SNOW_S if ctx.fedge else (0xffffff if ctx.bedge else SNOW)
                lcs = (SNOW_NIGHT, 40 if ctx.fedge else 105)
        sh = 0
        if top and ctx.ao:
            sh = 0.16
        out = []
        for cc in (c, cs):
            if top and ctx.ao:
                cc = mix(cc, SHADE, 0.16)
            out.append(cc)
        c, cs = out
        if shadow and M.shadow:
            if top:
                pu, pv, pz = u, v, k + 1.05
            else:
                pu, pv, pz = u + ctx.nu * 0.7, v + ctx.nv * 0.7, k + 0.5
            for t in range(1, 9):
                su = pu + lu * t; sv = pv + lv * t; sz = pz + 1.25 * t
                if M.solid(int(round(sv)), int(round(su)), int(sz)):
                    c = mix(c, SHADE, 0.26)
                    cs = mix(cs, SHADE, 0.26)
                    break
        col[yy][xx] = c
        cols[yy][xx] = cs
        litc[yy][xx] = lc
        lits[yy][xx] = lcs
        myv[yy][xx] = f[1] * (v - M.vc) + s[1] * (u - M.uc)
    zbuf = np.where(done, hitz, -1e9)
    return dict(col=col, cols=cols, lit=litc, lits=lits, my=myv, zbuf=zbuf, done=done, info=dict(ox=-x0, oy=-y0, x0=x0, y0=y0, W=W, H=H, phi=phi))


def tone_outline(r, k=0.45, key="col", setmy=True):
    """yachtArt toneOutline: 바깥 테 = 가장 어두운 이웃 색을 더 어둡게 (테의 깊이 = 그 이웃의 깊이)"""
    col, myv = r[key], r["my"]
    H, W = r["info"]["H"], r["info"]["W"]
    add = []
    for y in range(H):
        row = col[y]
        for x in range(W):
            if row[x] is not None:
                continue
            best = None; bl = 9; bm = None
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and col[ny][nx] is not None:
                    c = col[ny][nx]
                    l = lum(c)
                    if l < bl:
                        bl = l; best = c; bm = myv[ny][nx]
            if best is not None:
                add.append((y, x, mix(mix(best, 0, k), 0x16121a, 0.3), bm))
    for (y, x, c, m) in add:
        col[y][x] = c
        if setmy:
            myv[y][x] = m


def screen_of(M, info, u, v, z):
    X, Y = to_screen(M, info["phi"], u, v, z)
    return X + info["ox"], Y + info["oy"]
