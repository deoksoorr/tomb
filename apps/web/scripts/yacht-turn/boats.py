# 디자인별 3D 도트 모형 (옆모습 yachtArt.ts 의 Geo·구조물 자리·색을 그대로 옮김)
import math
from vox import *

GEO = {
    "modern": {
        1: dict(L=112, D=30, S=14, rig=30, bowStart=0.5, bowExp=1, sheer=3, sheerStart=0.55, rake=15, rakeExp=1),
        2: dict(L=150, D=38, S=18, rig=46, bowStart=0.55, bowExp=1, sheer=4, sheerStart=0.55, rake=20, rakeExp=1),
        3: dict(L=180, D=46, S=22, rig=58, bowStart=0.58, bowExp=1, sheer=5, sheerStart=0.55, rake=24, rakeExp=1),
    },
    "runabout": {
        1: dict(L=112, D=24, S=10, rig=24, sternR=9, bowStart=0.5, bowExp=1.7, sheer=4, sheerStart=0.5, rake=24, rakeExp=0.55, sternRake=9),
        2: dict(L=150, D=30, S=12, rig=28, sternR=11, bowStart=0.5, bowExp=1.7, sheer=5, sheerStart=0.5, rake=30, rakeExp=0.55, sternRake=11),
        3: dict(L=180, D=36, S=14, rig=36, sternR=12, bowStart=0.55, bowExp=1.7, sheer=6, sheerStart=0.5, rake=34, rakeExp=0.55, sternRake=12),
    },
    "catamaran": {
        1: dict(L=104, D=46, S=12, rig=32, bowStart=0.62, bowExp=1.4, sheer=3, rake=6, cat=dict(hb=12, bridgeEnd=54, netEnd=78)),
        2: dict(L=144, D=58, S=14, rig=44, bowStart=0.66, bowExp=1.4, sheer=4, rake=7, cat=dict(hb=14, bridgeEnd=94, netEnd=112)),
        3: dict(L=176, D=64, S=16, rig=48, bowStart=0.68, bowExp=1.4, sheer=4, rake=8, cat=dict(hb=15, bridgeEnd=116, netEnd=138)),
    },
    "trawler": {
        1: dict(L=108, D=32, S=17, rig=40, sternR=3, bowStart=0.6, bowExp=1.6, sheer=8, sheerStart=0.35, rake=3, rakeExp=0.75),
        2: dict(L=148, D=40, S=21, rig=52, sternR=3, bowStart=0.6, bowExp=1.6, sheer=10, sheerStart=0.35, rake=3, rakeExp=0.75),
        3: dict(L=178, D=46, S=22, rig=56, sternR=3, bowStart=0.6, bowExp=1.6, sheer=12, sheerStart=0.35, rake=3, rakeExp=0.75),
    },
    "party": {
        1: dict(L=108, D=34, S=15, rig=40, sternR=4, bowStart=0.86, bowExp=2, bowTip=0.55, sheer=1, rake=16, rakeExp=0.5),
        2: dict(L=148, D=42, S=18, rig=54, sternR=4, bowStart=0.88, bowExp=2, bowTip=0.55, sheer=1, rake=18, rakeExp=0.5),
        3: dict(L=178, D=48, S=19, rig=60, sternR=5, bowStart=0.88, bowExp=2, bowTip=0.55, sheer=1, rake=19, rakeExp=0.5),
    },
    # 12/13 운영자 어업지도단속선 (1단계만 — 옆모습 yachtArt PATROL_GEO와 같다)
    "patrol": {
        1: dict(L=112, D=30, S=16, rig=46, bowStart=0.58, bowExp=1.5, sheer=6, sheerStart=0.5, rake=20, rakeExp=0.7),
    },
    # 12/16 1인 쪽배 3안 (1단계만 — 옆모습 yachtArt DINGHY_GEO와 같다. S = 배 안 바닥(뗏목은 통나무 윗면)에서 물까지 · 뱃전은 바닥 위 DH_RIM)
    "skiff": {
        1: dict(L=38, D=10, S=3, rig=22, bowStart=0.62, bowExp=1.7, sheer=3, sheerStart=0.6, rake=5, rakeExp=0.75),
    },
    "lograft": {
        1: dict(L=34, D=14, S=3, rig=22, bowStart=0.97, bowExp=1, bowTip=0.9, sheer=0, rake=2, rakeExp=1),
    },
    "sloop": {
        1: dict(L=38, D=10, S=3, rig=46, bowStart=0.55, bowExp=1.6, sheer=3, sheerStart=0.55, rake=5, rakeExp=0.75),
    },
}
# 12/16 쪽배 (1인 작은 배 — 굽기·낚시 매트 없음)
DINGHY = ("skiff", "lograft", "sloop")
# 선체 명암이 나무 결(woodTone)인 디자인 (옆모습 yachtArt yachtWoodHull과 같다)
WOOD_HULL = ("runabout", "skiff", "lograft")
DYE = {
    "modern": (0xf6f7f8, 0x2c3442),
    "runabout": (0x8e3e1e, 0xf4eee2),
    "catamaran": (0xf4f6f8, 0x1fa8b8),
    "trawler": (0x4e5862, 0xf07a28),
    "party": (0xf6f7f9, 0xff3ad8),
    "patrol": (0xf4f6f8, 0x22397a),
    "skiff": (0xc99a62, 0x3aa8a8),
    "lograft": (0xb88a58, 0xf07a28),
    "sloop": (0xf4ead8, 0xe0503a),
}
STYLE = {
    "modern": dict(wall=[0xffffff, 0xf1f2f4, 0xd6dae0, 0xaeb4bc], roof=[0xffffff, 0xeceff2, 0xcdd2d9], cush=[0xf7f8f9, 0xe3e6ea, 0x9aa3b0], captain=[0x6a7080, 0x3a3e48, 0x22252c]),
    "runabout": dict(wall=[0xe8b07a, 0xc8844c, 0xa06434, 0x6e3e20], roof=[0xe8a86a, 0xc47e48, 0x9a5a32], cush=[0xfbf6ec, 0xeee4d2, 0xc8b89c], captain=[0x7a9ad8, 0x4a6ab0, 0x2a4070]),
    "catamaran": dict(wall=[0xffffff, 0xf0f3f5, 0xd2d9de, 0xa8b2ba], roof=[0xffffff, 0xeaeef1, 0xcad2d8], cush=[0xf2fafb, 0xdcecef, 0x7ab8c4], captain=[0xff9a7a, 0xe8664a, 0xb04030]),
    "trawler": dict(wall=[0xf6f6f2, 0xe6e6e0, 0xcacbc6, 0xa6a8a6], roof=[0xeeeeea, 0xd6d7d4, 0xb2b4b2], cush=[0xe0d8bc, 0xc4bb9a, 0x8e8668], captain=[0x6a8ac0, 0x3a5a98, 0x243c6a]),
    "party": dict(wall=[0xffffff, 0xf2f4f6, 0xd8dde2, 0xb2b8c0], roof=[0xdaf4f4, 0xc4e8ea, 0x9ccfd4], cush=[0xffffff, 0xeef0f4, 0xb8c0cc], captain=[0x5a5e6a, 0x33363e, 0x1d1f24]),
    "patrol": dict(wall=[0xffffff, 0xf4f6f8, 0xdde2e8, 0xb4bcc6], roof=[0xffffff, 0xeef1f4, 0xcfd5dc], cush=[0xf4f6f8, 0xdde2e8, 0x9aa4b0], captain=[0x3a5aa8, 0x22397a, 0x182a5c]),
}
for _d in DINGHY:
    STYLE[_d] = dict(wall=[0xe8c08a, 0xc99a62, 0xa8784a, 0x7c5434], roof=[0xe8c08a, 0xc99a62, 0xa8784a], cush=[0xe8c86a, 0xc8a048, 0xa07830], captain=[0xb0845a, 0x8a6240, 0x6a462c])

# 12/12 동쪽 손그림 표식 (scripts/gen-yacht-marks.ts → marks.json): 낚시 깃발 기둥·고물 깃대를 손그림과 같은 갑판 자리에 세운다.
# bake.py가 채운다 — 키 = 디자인+단계 → { "hb": [x, y, w, h], id: (x, y, z) } (그림 좌표 · 갑판 위 높이)
MARKS = {}

VS = 8   # 고물 뒤 여유 (발판·선외기)
VB = 6   # 뱃머리 앞 여유
SIDE = 5  # 좌우 여유


def toned(p4, tone, base=1):
    """벽 명암: 왼쪽 빛(−1) 한 단계 밝게 · 정면(0) 그대로 · 오른쪽(+1) 한 단계 어둡게"""
    i = max(0, min(3, base + tone))
    return p4[i]


class Boat:
    def __init__(self, design, tier, hull=None, accent=None, flag="yg_moon"):
        self.design, self.tier = design, tier
        g = GEO[design][tier]
        self.g = g
        L, D, S = g["L"], g["D"], g["S"]
        self.Lh, self.D, self.S = L, D, S
        B = int(round(D / C)) + SIDE * 2
        Z = S + g["sheer"] + g["rig"] + 12
        self.M = Model(VS + L + VB, B, Z)
        M = self.M
        h0, a0 = DYE[design]
        hc = hull if hull is not None else h0
        ac = accent if accent is not None else a0
        # 염색: 기본 색 명암은 밝기 판단용, 그림에는 조리법(Sym)으로 남긴다
        Sym.DEF = (woodTone(hc) if design in WOOD_HULL else cloth(hc)) + cloth(ac)
        self.HC = [Sym.slot(i) for i in range(4)]
        self.AC = [Sym.slot(4 + i) for i in range(4)]
        self.boxes = []
        self.flag_top = None
        self.st = STYLE[design]
        self.flag_id = flag
        cat = g.get("cat")
        self.cat = cat
        # 평면 반폭 (u 단위)
        bs, be, bt = g["bowStart"], g["bowExp"], g.get("bowTip", 0)
        def taper(t):
            return 1 if t <= bs else 1 - (1 - bt) * ((t - bs) / (1 - bs)) ** be
        def sternCut(lx):
            r = g.get("sternR", 0)
            if r > 0 and lx < r:
                return r - math.sqrt(max(0, r * r - (r - lx) ** 2))
            return (2 - lx) * 0.7 if lx < 2 else 0
        self.taper = taper
        def halfD(lx):
            if lx < 0 or lx > L - 1:
                return -1
            tp = taper(lx / (L - 1))
            if cat:
                return D / 2 - cat["hb"] / 2 + (cat["hb"] / 2) * tp - sternCut(lx)
            return (D / 2) * tp - sternCut(lx)
        self.halfD = halfD
        s0 = g.get("sheerStart", 0.62)
        def lift(lx):
            t = lx / (L - 1)
            return round(g["sheer"] * ((t - s0) / (1 - s0)) ** 2) if t > s0 else (1 if t < 0.04 else 0)
        self.lift = lift
        rake, rexp, srake = g["rake"], g.get("rakeExp", 0.75), g.get("sternRake", 0)
        def kBow(lx):
            return min(1, max(0, (L - 1 - lx) / rake)) ** rexp
        def kSt(lx):
            return min(1, (lx + 1) / srake) ** 0.7 if srake > 0 else 1
        self.zt = lambda lx: S + lift(lx)                     # 갑판 윗면 높이
        self.zb = lambda lx: round(S * (1 - min(kBow(lx), kSt(lx))))  # 선체 밑 (흘수선 위로 들린 만큼)
        self.uc = M.uc
        self.lights = M.lights
        M.deck_z = S + g["sheer"]

    # 좌표 변환
    def V(self, lx):
        return VS + lx
    def U(self, yoff):
        """옆모습 갑판 가운데에서 남쪽(오른쪽 뱃전)으로 yoff px → u"""
        return self.uc + yoff / C
    def hw(self, lx):
        """반폭 (u 단위)"""
        return self.halfD(lx) / C
    def deckZ(self, lx):
        return self.zt(lx)

    def build_hull(self, side_paint, deck_paint, side_lit=None):
        M, L = self.M, self.Lh
        zt, zb = self.zt, self.zb
        cat = self.cat
        uc = self.uc
        def hullf(c):
            lx = c.v - VS
            if c.face == "top":
                return deck_paint(c, lx)
            r = zt(lx) - 1 - c.z
            fb = c.z - zb(lx)
            return side_paint(c, lx, r, fb)
        m = M.mat(hullf, side_lit)
        self.m_hull = m
        for lx in range(L):
            h = self.hw(lx)
            if h < 0.4:
                continue
            v = self.V(lx)
            if cat:
                hb = cat["hb"] / C
                tp = self.taper(lx / (L - 1))
                hbh = hb / 2 * tp
                # 바깥 선체 둘 (반폭 h 바깥 끝에서 안쪽으로 hbh*2)
                for sgn in (-1, 1):
                    outer = uc + sgn * h
                    inner = outer - sgn * hbh * 2
                    a, b = sorted((outer, inner))
                    M.fill(v, v, a, b, zb(lx), zt(lx), m)
                if lx < cat["bridgeEnd"]:
                    M.fill(v, v, uc - h, uc + h, zt(lx) - 4, zt(lx), m)
            else:
                M.fill(v, v, uc - h, uc + h, zb(lx), zt(lx), m)

    def net(self):
        cat = self.cat
        M = self.M
        def netf(c):
            a = (c.v + c.u) % 4 == 0
            b = (c.v - c.u + 1000) % 4 == 0
            return NET[1] if a and b else NET[0]
        m = M.mat(netf, snow=False)
        hb = cat["hb"] / C
        for lx in range(cat["bridgeEnd"], cat["netEnd"] + 1):
            v = self.V(lx)
            h = self.hw(lx)
            tp = self.taper(lx / (self.Lh - 1))
            a = self.uc - h + hb * tp
            b = self.uc + h - hb * tp
            z = self.zt(lx) - 1
            for u in range(int(round(a)), int(round(b)) + 1):
                if (lx + u) % 4 == 0 or (lx - u + 1000) % 4 == 0:
                    M.setp(v, u, z, m)
        # 앞 빔
        lx = cat["netEnd"]
        steel = M.mat(lambda c: toned(STEEL, c.tone, 1) if c.face == "wall" else STEEL[0])
        h = self.hw(lx)
        M.fill(self.V(lx), self.V(lx) + 1, self.uc - h, self.uc + h, self.zt(lx) - 2, self.zt(lx), steel)

    def rails(self, lx0, lx1, hgt=4, kind="rail", stern=False, step=6):
        """뱃전 난간: rail 은색 기둥+윗줄 · bulwark 높은 뱃전 벽 · panel 판(파티) · low 낮은 크롬 턱"""
        M = self.M
        HC, AC = self.HC, self.AC
        if kind == "rail":
            mpost = M.mat(lambda c: STEEL[0] if c.face == "top" else toned(STEEL, c.tone, 1))
            mtop = M.mat(lambda c: STEEL[0] if c.face == "top" else toned(STEEL, c.tone, 0))
        elif kind == "low":
            mpost = mtop = M.mat(lambda c: STEEL[0] if c.face == "top" else toned(STEEL, c.tone, 1))
        elif kind == "bulwark":
            def bw(c):
                if c.face == "top":
                    return AC[0] if c.fedge else AC[1]
                return toned(HC, c.tone, 1) if c.z < self.zt(c.v - VS) + hgt - 1 else toned(AC, c.tone, 1)
            mpost = mtop = M.mat(bw)
        else:  # panel
            def pn(c):
                if c.face == "top":
                    return STEEL[0]
                top = self.zt(c.v - VS) + hgt - 1
                if c.z == top:
                    return toned(STEEL, c.tone, 0)
                if c.z == top - 2:
                    return toned(AC, c.tone, 1)
                return toned([0xffffff, 0xeef4f8, 0xd2dce4, 0xa8b4c0], c.tone, 1)
            mpost = mtop = M.mat(pn, lambda c: (0xff7ae8 if c.face == "wall" and c.z == self.zt(c.v - VS) + hgt - 3 else None))
        uc = self.uc
        for lx in range(lx0, lx1 + 1):
            h = self.hw(lx)
            if h < 0.5:
                continue
            v = self.V(lx)
            z0 = self.zt(lx)
            for sgn in (-1, 1):
                u = uc + sgn * (h - 0.6)
                solidwall = kind in ("bulwark", "panel")
                if solidwall or lx % step == 0 or lx == lx0 or lx == lx1:
                    M.fill(v, v, u, u, z0, z0 + hgt, mpost)
                else:
                    M.setp(v, u, z0 + hgt - 1, mtop)
                    if kind == "low":
                        M.setp(v, u, z0, mpost)
            # 뱃머리 끝: 좌우 난간 사이 채움
        if stern:
            lx = lx0
            h = self.hw(lx)
            v = self.V(lx)
            z0 = self.zt(lx)
            for u in range(int(round(uc - h)), int(round(uc + h)) + 1):
                if kind in ("bulwark", "panel") or (u - int(uc)) % step == 0:
                    M.fill(v, v, u, u, z0, z0 + hgt, mpost)
                else:
                    M.setp(v, u, z0 + hgt - 1, mtop)

    def box(self, lx0, lx1, u0, u1, z0, z1, roof, wall, lit=None, bulbs=True):
        """구조물: roof(c, info) · wall(c, r=위에서 몇째 줄, hh) — u0/u1/z0/z1 은 lx 함수 가능"""
        M = self.M
        zfn = (lambda lx: z1(lx)) if callable(z1) else (lambda lx: z1)
        zfn0 = (lambda lx: z0(lx)) if callable(z0) else (lambda lx: z0)
        def f(c):
            lx = c.v - VS
            if c.face == "top":
                return roof(c, lx)
            top = zfn(lx)
            return wall(c, lx, top - 1 - c.z, top - zfn0(lx))
        def lf(c):
            lx = c.v - VS
            top = zfn(lx)
            return lit(c, lx, top - 1 - c.z, top - zfn0(lx)) if c.face == "wall" else None
        m = M.mat(f, lf if lit else None)
        for lx in range(int(lx0), int(lx1) + 1):
            a = u0(lx) if callable(u0) else u0
            b = u1(lx) if callable(u1) else u1
            M.fill(self.V(lx), self.V(lx), a, b, zfn0(lx), zfn(lx), m)
        if bulbs:
            self.boxes.append((int(lx0), int(lx1), u0, u1, zfn))
        return m

    def art_mark(self, mid):
        """12/12 손그림 표식 → (lx, u, 갑판 z, 높이) — 없으면 None"""
        mk = MARKS.get(f"{self.design}{self.tier}")
        if not mk or mid not in mk:
            return None
        hb = mk["hb"]
        x, y, z = mk[mid]
        lx = x - hb[0]
        li = max(0, min(self.Lh - 1, int(round(lx))))
        CY = hb[1] + (self.D - 1) / 2
        return lx, self.U(y - CY + self.lift(li)), self.zt(li), z

    def flagpole(self, lx, u, z0, hgt=16, frame=0):
        """고물 깃대 (깃발은 화면이 선박용품 깃발 그림을 꼭대기에 얹는다 — flag_top). 12/12 손그림 표식이 있으면 그 자리·높이 (갑판 가운데)"""
        mk = self.art_mark("staff")
        if mk:
            lx, u, z0, hgt = mk[0], int(round(mk[1])), mk[2], mk[3]
        M = self.M
        pole = M.mat(lambda c: STEEL[0] if c.face == "top" else toned(STEEL, c.tone, 1), snow=False)
        M.fill(self.V(lx), self.V(lx), u, u, z0, z0 + hgt, pole)
        gold = M.mat(lambda c: GOLD[1], snow=False)
        M.setp(self.V(lx), u, z0 + hgt, gold)
        self.flag_top = (u, self.V(lx), z0 + hgt + 1)

    def person(self, lx, uoff, z, kind="guest", body="hood", face=None):
        self.M.people.append(dict(u=self.U(uoff), v=self.V(lx), z=z, kind=kind, body=body, face=face))

    def light(self, lx, uoff, z, col, r):
        self.M.lights.append((self.U(uoff), self.V(lx), z, col, r))

    def art_to_model(self, ax, ay, hb):
        """옆모습 그림 좌표 (갑판 위 발 자리) → (v, u, 갑판 높이 z)"""
        lx = ax - hb[0]
        CY = hb[1] + (self.D - 1) / 2
        li = max(0, min(self.Lh - 1, int(round(lx))))
        yoff = ay - CY + self.lift(li)
        return self.V(lx), self.U(yoff), self.zt(li)

    def fish_spots(self, seats, hb):
        """갑판 낚시 자리 (옆모습 seats 그대로): 매트 · 꽂힌 낚싯대 · 주황 낚시 깃발 — 앞·뒷모습·돌기에도 보이게"""
        M = self.M
        for si, (sx, sy, fc) in enumerate(seats):
            facing = ("down", "right", "up", "left")[fc]
            v0, u0, z0 = self.art_to_model(sx, sy, hb)
            lx0 = sx - hb[0]
            w = 4 if facing == "right" else 7
            CY = hb[1] + (self.D - 1) / 2
            if facing == "down":
                ya, yb = sy - 4, sy
            elif facing == "up":
                ya, yb = sy - 2, sy + 2
            else:
                ya, yb = sy - 3, sy + 2
            ua = self.U(ya - CY + self.lift(int(lx0)))
            ub = self.U(yb - CY + self.lift(int(lx0)))
            va, vb = self.V(lx0 - w), self.V(lx0 + w)
            fv, fu = (va + vb) / 2, (ua + ub) / 2
            def matf(c, va=va, vb=vb, ua=ua, ub=ub, fv=fv, fu=fu):
                if c.face != "top":
                    return FISH_RIM
                ex = c.v <= va or c.v >= vb
                ey = c.u <= round(ua) or c.u >= round(ub)
                if ex or ey:
                    return FISH_RIM
                dv, du = c.v - fv, c.u - fu
                if -1.5 <= dv <= 1.5 and -1 <= du <= 0.8:
                    return FISH_RIM if (abs(dv - 1) < 0.6 and abs(du + 0.5) < 0.6) else FISH_PAD[2]
                if -3 <= dv <= -2 and (abs(du + 1.5) < 0.7 or abs(du - 1) < 0.7):
                    return FISH_PAD[2]
                if c.u == round(ua) + 1:
                    return FISH_PAD[0]
                return FISH_PAD[3] if int(c.v - va) % 4 == 0 else FISH_PAD[1]
            mm = M.mat(matf, snow=False)
            for v in range(int(round(va)), int(round(vb)) + 1):
                for u in range(int(round(ua)), int(round(ub)) + 1):
                    if not (0 <= v < M.L and 0 <= u < M.B):
                        continue
                    if (v == round(va) or v == round(vb)) and (u == round(ua) or u == round(ub)):
                        continue
                    t = M.topz(v, u)
                    if t > 0 and abs(t - self.zt(max(0, min(self.Lh - 1, v - VS)))) <= 1 and M.vox[v, u, t - 1] == self.m_hull:
                        M.vox[v, u, t - 1] = mm
            # 낚싯대 (뱃전 거치대에서 비스듬히 높이) · 깃발 기둥
            if facing == "right":
                rl, fl = lx0 + 4, lx0 - 5
                ru = fu = self.uc
                out = 0
            else:
                rl, fl = lx0 + 8, lx0 - 9
                sgn = 1 if facing == "down" else -1
                ri = max(0, min(self.Lh - 1, int(rl)))
                fi = max(0, min(self.Lh - 1, int(fl)))
                ru = self.uc + sgn * (self.hw(ri) - 1.2)
                fu = self.uc + sgn * (self.hw(fi) - 1.0)
                out = sgn
            # 12/12 깃발 기둥은 손그림 표식 자리 그대로 (동쪽 그림 = 원본 — 16각 어디서나 같은 갑판 자리)
            mk = self.art_mark(f"f{si}")
            if mk:
                fl, fu = mk[0], mk[1]
            ri = max(0, min(self.Lh - 1, int(rl)))
            fi = max(0, min(self.Lh - 1, int(fl)))
            zr = self.zt(ri)
            holder = M.mat(lambda c: STEEL[1] if c.face == "top" else STEEL[3], snow=False)
            M.fill(self.V(rl), self.V(rl), ru, ru, zr, zr + 3, holder)
            rodm = M.mat(lambda c: ROD[0], snow=False)
            tipm = M.mat(lambda c: ROD[1], snow=False)
            band = M.mat(lambda c: ROD[2], snow=False)
            a = (self.V(rl), ru, zr + 3)
            b = (self.V(rl + 5), ru + out * 3, zr + 21)
            M.line3(a, b, rodm)
            M.setp(*b, tipm)
            M.setp(b[0], b[1], b[2] - 1, tipm)
            M.setp(a[0] + 2.5, a[1] + out * 1.5, a[2] + 9, band)
            # 주황 낚시 깃발 (기둥 16 · 깃발 8×6 — 가로질러 55° 비스듬히: 앞·뒷모습·옆 모두 폭이 보인다)
            zf = mk[2] if mk else self.zt(fi)
            pole = M.mat(lambda c: STEEL[0] if c.face == "top" else toned(STEEL, c.tone, 1), snow=False)
            M.fill(self.V(fl), self.V(fl), fu, fu, zf, zf + 17, pole)
            topm = M.mat(lambda c: STEEL[0], snow=False)
            M.setp(self.V(fl), fu, zf + 17, topm)
            cols = {}
            def ff(c, cols=cols):
                return cols.get((c.v, c.u, c.z), FISH_FLAG[1])
            fm = M.mat(ff, lambda c: 0xffe0a0 if cols.get((c.v, c.u, c.z)) == 0xffffff else None, snow=False)
            ang = math.radians(55)
            dirn = -1 if (facing == "down") else 1
            for i in range(1, 9):
                for sub in (0, 0.5):
                    t = i + sub - 0.5
                    dv = math.cos(ang) * t  # 12/12 손그림처럼 뱃머리 쪽으로 (옆모습 0°와 같은 쪽 — 돌 때 천이 뒤집히지 않게)
                    du = dirn * math.sin(ang) * t
                    for j in range(6):
                        if i == 8 and j in (0, 5):
                            continue
                        vv = int(round(self.V(fl) + dv)); uu = int(round(fu + du)); zz = zf + 16 - j
                        if not (0 <= vv < M.L and 0 <= uu < M.B and 0 <= zz < M.Z):
                            continue
                        col = FISH_FLAG[0] if j == 0 else FISH_FLAG[2] if j == 5 else FISH_FLAG[1]
                        if (3 <= i <= 6 and j in (2, 3)) or (i == 2 and j in (1, 4)):
                            col = 0xffffff
                        if i == 5 and j == 2:
                            col = FISH_FLAG[2]
                        M.vox[vv, uu, zz] = fm
                        cols[(vv, uu, zz)] = col

    def bulb_points(self):
        """크리스마스 전구 자리 (구조물 지붕 테 · 뱃전) — (u, v, z)"""
        pts = []
        for (lx0, lx1, u0, u1, zf) in self.boxes:
            for lx in range(lx0, lx1 + 1, 3):
                a = u0(lx) if callable(u0) else u0
                b = u1(lx) if callable(u1) else u1
                z = zf(lx) - 0.3
                pts.append((a, self.V(lx), z))
                pts.append((b, self.V(lx), z))
            for lx in (lx0, lx1):
                a = u0(lx) if callable(u0) else u0
                b = u1(lx) if callable(u1) else u1
                uu = a
                while uu <= b:
                    pts.append((uu, self.V(lx), zf(lx) - 0.3))
                    uu += 3
        for lx in range(2, self.Lh - 2, 4):
            h = self.hw(lx)
            if h < 1:
                continue
            for sgn in (-1, 1):
                pts.append((self.uc + sgn * (h - 0.4), self.V(lx), self.zt(lx) + 0.6))
        return pts


# ── 공용 조각 ──
def captain_chair(b, lx, uoff, z0):
    st = b.st
    cp = st["captain"]
    m = b.M.mat(lambda c: (cp[0] if c.fedge else cp[1]) if c.face == "top" else toned(cp, c.tone, 1))
    u = b.U(uoff)
    # 12/12 손그림 선장 의자 자리 (등받이 가운데 줄 · 높이) 그대로 — 16각 어디서나 같은 갑판 자리
    mk = b.art_mark("helm")
    if mk:
        lx = int(round(mk[0] - 0.5))
        u = int(round(mk[1]))
        z0 = mk[2] + mk[3] - 9
    b.M.fill(b.V(lx), b.V(lx + 3), u - 2, u + 2, z0, z0 + 3, m)
    b.M.fill(b.V(lx), b.V(lx), u - 2, u + 2, z0 + 3, z0 + 9, m)
    mp = b.M.mat(lambda c: STEEL[2])
    b.M.fill(b.V(lx + 1), b.V(lx + 2), u, u, z0, z0 + 1, mp)


def console(b, lx0, lx1, uoff, w, z0, h):
    AC = b.AC
    wall = b.st["wall"]
    def f(c):
        if c.face == "top":
            return DASH[0] if c.fedge else DASH[1]
        r = z0 + h - 1 - c.z
        if c.nv < -0.5:  # 조종석 쪽 (뒤) — 화면
            if 1 <= r <= 2 and abs(c.u - b.U(uoff)) <= w / 2 - 1:
                return SCREEN[0] if (c.u + r) % 3 else SCREEN[1]
        if r == 0:
            return toned(wall, c.tone, 0)
        if r == 2:
            return toned(AC, c.tone, 1)
        return toned(wall, c.tone, 1)
    def lf(c):
        if c.face == "wall" and c.nv < -0.5:
            r = z0 + h - 1 - c.z
            if 1 <= r <= 2 and abs(c.u - b.U(uoff)) <= w / 2 - 1:
                return SCREEN[0]
        return None
    m = b.M.mat(f, lf)
    u = b.U(uoff)
    b.M.fill(b.V(lx0), b.V(lx1), u - w / 2, u + w / 2, z0, z0 + h, m)


def wheel(b, lx, uoff, zc, rim=STEEL):
    """키 (u-z 평면의 고리 — 앞·뒷모습에서 정면으로 보인다)"""
    M = b.M
    m = M.mat(lambda c: rim[0] if c.z > zc + 1 else (rim[1] if c.z > zc - 2 else rim[2]))
    hub = M.mat(lambda c: b.st["captain"][0])
    u0 = b.U(uoff)
    v = b.V(lx)
    for a in range(48):
        ang = a / 48 * math.pi * 2
        M.setp(v, u0 + math.cos(ang) * 3.4, zc + math.sin(ang) * 3.4, m)
    for d in (-3, -2, -1, 1, 2, 3):
        M.setp(v, u0 + d, zc, m)
    M.setp(v, u0, zc, hub)
    M.setp(v, u0, zc + 1, m); M.setp(v, u0, zc - 1, m)


def cushion(b, lx0, lx1, u0, u1, z0, h, c3):
    def f(c):
        if c.face == "top":
            if c.fedge:
                return c3[0]
            if c.bedge:
                return c3[1]
            return mix(c3[1], c3[2], 0.4) if (c.v % 4 == 3 or c.u % 5 == 4) else c3[1]
        return mix(c3[1], c3[2], 0.25) if c.z > z0 else c3[2]
    m = b.M.mat(f)
    b.M.fill(b.V(lx0), b.V(lx1), u0, u1, z0, z0 + h, m)


def radar(b, lx, uoff, z0, hgt, body=None):
    """레이더 마스트: 기둥 (뒤로 기움) · 가로 막대 · 돔 · 꼭대기 흰 등"""
    M = b.M
    body = body or b.st["wall"]
    m = M.mat(lambda c: body[0] if c.face == "top" else toned(body, c.tone, 1))
    u = b.U(uoff)
    for j in range(hgt + 1):
        off = -round(j * 0.35)
        w = 2 if j < hgt * 0.5 else 1
        M.fill(b.V(lx + off), b.V(lx + off + 1), u - w, u + w, z0 + j, z0 + j + 1, m)
    tx = lx - round(hgt * 0.35)
    M.fill(b.V(tx), b.V(tx + 1), u - 7, u + 7, z0 + hgt, z0 + hgt + 1, m)   # 가로 막대 (좌우로)
    M.fill(b.V(tx - 1), b.V(tx + 1), u - 1, u + 1, z0 + hgt + 1, z0 + hgt + 3, m)  # 돔
    b.light(tx, (u - b.uc) * C, z0 + hgt + 3, 0xfff6e0, 6)
    return tx, z0 + hgt + 3


def jacuzzi(b, lx, uoff, z0, rv=7, ru=5):
    M = b.M
    roof = b.st["roof"]
    def f(c):
        rr = math.hypot((c.v - b.V(lx)) / rv, (c.u - b.U(uoff)) / (ru / C))
        if rr > 0.74:
            return roof[0] if c.fedge else roof[2] if c.bedge else roof[1]
        return 0xc8f4ff if (c.v + c.u * 3) % 7 == 0 else 0x5ac8e0
    def lf(c):
        rr = math.hypot((c.v - b.V(lx)) / rv, (c.u - b.U(uoff)) / (ru / C))
        return 0x7af0ff if rr <= 0.74 and c.face == "top" else None
    m = M.mat(f, lf, snow=False)
    u0 = b.U(uoff)
    for dv in range(-rv, rv + 1):
        for du in range(-int(ru / C) - 1, int(ru / C) + 2):
            if math.hypot(dv / rv, du / (ru / C)) <= 1.02:
                M.setp(b.V(lx) + dv, u0 + du, z0 - 1, m)
    b.light(lx, uoff, z0, UNDERWATER, 10)


def tender(b, lx, uoff, z0, w=12):
    """고무보트 — 지붕 위 (길이는 v 방향)"""
    M = b.M
    tube = [0x9aa2ae, 0x6e7682]
    m = M.mat(lambda c: (tube[0] if c.face == "top" else toned([0xc0c6d0] + tube + [0x50565e], c.tone, 1)))
    inner = M.mat(lambda c: 0xe8eaee)
    u0 = b.U(uoff)
    for i in range(w):
        nose = max(0, i - (w - 4))
        hw = 3.5 - nose / 1.4
        if hw <= 0:
            continue
        M.fill(b.V(lx + i), b.V(lx + i), u0 - hw / C * 0.75, u0 + hw / C * 0.75, z0, z0 + 2, m)
        if hw > 1.5 and 0 < i < w - 3:
            M.fill(b.V(lx + i), b.V(lx + i), u0 - (hw - 1.4) / C * 0.75, u0 + (hw - 1.4) / C * 0.75, z0 + 1, z0 + 2, inner)
    ob = M.mat(lambda c: 0x2a2c32 if c.face == "wall" else 0x5a5e68)
    M.fill(b.V(lx - 2), b.V(lx - 1), u0 - 1, u0 + 1, z0, z0 + 3, ob)
