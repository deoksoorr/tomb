# 디자인별 모형 만들기 (옆모습 자리·높이를 옮겨 옴)
from boats import *


def glass_px(G, v, r, salt=0):
    return G[2] if r == 0 else (G[3] if (v + r * 2 + salt) % 15 == 0 else G[1])


def win_lit(v, r, salt):
    return WIN_LIT[0] if r == 0 else WIN_LIT[1] if hsh(v // 7, 3, salt) < 0.75 else None


def roof_paint(b, x0):
    roof = b.st["roof"]
    def f(c, lx):
        if c.fedge:
            return roof[0]
        if c.bedge:
            return roof[2]
        if (lx - x0) % 18 == 9:
            return 0xc6ccd3 if b.design == "modern" else roof[2]
        return roof[1] if (c.v * 3 + c.u * 5) % 7 else mix(roof[1], roof[2], 0.5)
    return f


def windshield(b, lx, uoff_a, uoff_b, hgt, G, frame, curve=3, z0=None):
    """앞 유리: 갑판 가로질러 휘고 뒤로 기운 유리판 (위 테 은색)"""
    M = b.M
    def f(c):
        if c.face == "top":
            return frame[0]
        k = c.z - (z0 if z0 is not None else b.zt(lx))
        if k >= hgt - 1:
            return frame[0]
        return G[3] if (c.u + k) % 7 == 0 else (G[2] if k <= 1 else G[1])
    m = M.mat(f, lambda c: None)
    ua, ub = b.U(uoff_a), b.U(uoff_b)
    um = (ua + ub) / 2; hwid = (ub - ua) / 2
    zb = z0 if z0 is not None else b.zt(lx)
    for u in range(int(round(ua)), int(round(ub)) + 1):
        t = (u - um) / max(1, hwid)
        vb = b.V(lx) - round(t * t * curve)
        for k in range(hgt):
            M.setp(vb - round(k * 0.5), u, zb + k, m)
            M.setp(vb - round(k * 0.5) - 1, u, zb + k, m)


def perimeter_rail(b, lx0, lx1, u0f, u1f, z0f, hgt=4, step=6, skip_aft=False):
    """윗층 지붕 둘레 난간"""
    M = b.M
    mp = M.mat(lambda c: STEEL[0] if c.face == "top" else toned(STEEL, c.tone, 1))
    for lx in range(lx0, lx1 + 1):
        z0 = z0f(lx)
        for u in (u0f(lx) + 0.6, u1f(lx) - 0.6):
            if lx % step == 0 or lx in (lx0, lx1):
                M.fill(b.V(lx), b.V(lx), u, u, z0, z0 + hgt, mp)
            else:
                M.setp(b.V(lx), u, z0 + hgt - 1, mp)
    for lx in ([lx1] if skip_aft else [lx0, lx1]):
        z0 = z0f(lx)
        for u in range(int(round(u0f(lx))), int(round(u1f(lx))) + 1):
            if u % step == 0:
                M.fill(b.V(lx), b.V(lx), u, u, z0, z0 + hgt, mp)
            else:
                M.setp(b.V(lx), u, z0 + hgt - 1, mp)


# ══ 모던 ══
def build_modern(tier, hull=None, accent=None, flag="yg_moon", frame=0):
    b = Boat("modern", tier, hull, accent, flag)
    HC, AC, st, S = b.HC, b.AC, b.st, b.S
    band = round(S * 0.34)
    win_spans = {2: [(58, 102)], 3: [(66, 110), (116, 146)]}.get(tier, [])
    rows = 3 if tier == 2 else 4
    def side(c, lx, r, fb):
        if c.nv < -0.6 and abs(c.nu) < 0.5:  # 고물 판 (뒷모습)
            if r == 0:
                return toned(STEEL, c.tone, 1)
            if fb == 0:
                return AC[3]
            if fb <= band:
                return AC[0] if fb == band else AC[1]
            if r == 1:
                return HC[0]
            return HC[1]
        if r == 0:
            return toned(STEEL, c.tone, 0 if lx % 11 == 5 else 1)
        if fb == 0:
            return AC[3]
        if fb <= band:
            return AC[2] if c.tone > 0 else (mix(AC[1], AC[0], 0.3) if fb == band else AC[1])
        for (a, bb) in win_spans:
            kk = r - 2
            if 0 <= kk < rows and a + (rows - 1 - kk) * 2 <= lx <= bb - kk * 2:
                return NAVY_GLASS[2] if kk == 0 else (NAVY_GLASS[3] if (lx + kk * 2) % 15 == 0 else NAVY_GLASS[1])
        if r == 1:
            return HC[0]
        return toned(HC, c.tone, 1)
    def side_lit(c):
        if c.face != "wall":
            return None
        lx = c.v - VS
        r = b.zt(lx) - 1 - c.z
        for (a, bb) in win_spans:
            kk = r - 2
            if 0 <= kk < rows and a + (rows - 1 - kk) * 2 <= lx <= bb - kk * 2 and hsh(lx >> 2, kk, 31) < 0.7:
                return WIN_LIT[0] if kk == 0 else WIN_LIT[1]
        return None
    swim = {1: 3, 2: 7, 3: 9}[tier]
    def deck(c, lx):
        if abs(c.u - b.uc) >= b.hw(lx) - 0.9:
            return 0xffffff
        if c.fedge:
            return 0xffffff
        if c.bedge:
            return 0xd0d5db
        if lx < swim:
            return 0xb4bac2 if c.v % 2 else 0xc6ccd3
        if lx == swim:
            return 0x9aa2ac
        if (lx - swim) % 18 == 0:
            return 0xc6ccd3
        return 0xdadfe4 if (c.v * 3 + c.u * 5) % 7 == 0 else 0xe7eaed
    b.build_hull(side, deck, side_lit)
    zt = b.zt
    hD = b.halfD
    if tier == 1:
        # 선외기 둘
        eng = b.M.mat(lambda c: (0x5a606a if c.fedge else 0x1e2026 if c.bedge else 0x34383f) if c.face == "top" else (AC[1] if c.z == zt(0) + 1 else (0x4a4f58 if c.z == zt(0) + 4 else toned([0x4a4f58, 0x2a2d33, 0x1a1c20, 0x121316], c.tone, 1))))
        for uo in (-6, 4):
            u = b.U(uo)
            b.M.fill(b.V(-8), b.V(-3), u - 2, u + 2, zt(0) - 3, zt(0) + 5, eng)
            b.M.fill(b.V(-6), b.V(-5), u - 1, u + 1, 1, zt(0) - 3, eng)
        b.rails(86, b.Lh - 2, 4, "rail")
        captain_chair(b, 64, -3, zt(64))
        console(b, 76, 84, -3, 8, zt(76), 7)
        wheel(b, 75, -3, zt(75) + 9)
        windshield(b, 89, -(hD(89) - 2), hD(89) - 2, 6, NAVY_GLASS, STEEL)
        cushion(b, 93, 101, b.U(-6), b.U(5), zt(97), 2, st["cush"])
        helm = (72, -3, zt(72))
        b.flagpole(1, b.U(-6), zt(1), 14, frame)
        b.person(*helm, "captain", "hood")
        b.person(30, -6, zt(30), "guest", "cat")
        b.person(44, 7, zt(44), "guest", "bun")
        b.person(102, 0, zt(102) + 2, "guest", "round")
        b.light(b.Lh - 12, -(hD(b.Lh - 12) - 1), zt(b.Lh - 12) + 2, NAV_RED, 4)
        b.light(b.Lh - 12, hD(b.Lh - 12) - 1, zt(b.Lh - 12) + 2, NAV_GREEN, 4)
        b.light(88, 0, zt(88) + 8, 0xfff6e0, 5)
        b.light(0, 0, zt(0) - 2, 0xfff6e0, 4)
        b.light(-1, -8, 1, UNDERWATER, 9)
        b.light(-1, 8, 1, UNDERWATER, 9)
        b.light(60, 0, zt(60) + 1, LAMP_WARM, 4)
        return b
    t2 = tier == 2
    x0, x1 = (52, 130) if t2 else (64, 162)
    rf = 100 if t2 else 136
    ys = 9 if t2 else 11
    H1 = 15
    nose = 7
    def rnd(lx):
        return round(max(0, (lx - (x1 - nose)) / nose) ** 2 * 3) / C
    u0 = lambda lx: b.U(-(hD(lx) - 2)) + rnd(lx)
    u1 = lambda lx: b.U(ys) - rnd(lx)
    h1 = lambda lx: H1 if lx <= rf else round(H1 - (H1 - 6) * min(1, (lx - rf) / max(1, x1 - rf)))
    z1 = lambda lx: zt(lx) + h1(lx)
    def roof1(c, lx):
        if lx > rf + 1:
            k = (lx - rf)
            return NAVY_GLASS[3] if (c.u + k) % 9 == 0 else (NAVY_GLASS[2] if c.fedge else NAVY_GLASS[1])
        return roof_paint(b, x0)(c, lx)
    def wall1(c, lx, r, hh):
        if c.nv < -0.5 and abs(c.nu) < 0.5:  # 뒤 벽: 유리 미닫이
            if r == 0:
                return st["wall"][2]
            if r == hh - 1:
                return st["wall"][3]
            if 2 <= r <= hh - 3:
                return STEEL[1] if round(c.u) % 7 == 0 else (NAVY_GLASS[2] if r == 2 else NAVY_GLASS[1])
            return toned(st["wall"], c.tone, 1)
        if lx > rf + 1 and c.nv > 0.3:  # 앞 유리 (기운 면)
            return NAVY_GLASS[2] if r <= 1 else NAVY_GLASS[1]
        if r == 0:
            return st["wall"][2]
        if r == hh - 1:
            return st["wall"][3]
        if r == 1:
            return toned(st["wall"], c.tone, 0)
        if 2 <= r <= hh - 4:
            return NAVY_GLASS[2] if r == 2 else (NAVY_GLASS[3] if (lx + r * 2) % 16 == 0 else NAVY_GLASS[1])
        if r == hh - 3:
            return toned(AC, c.tone, 1)
        return toned(st["wall"], c.tone, 1)
    def lit1(c, lx, r, hh):
        if lx > rf + 1 and c.nv > 0.3:
            return None
        if 2 <= r <= hh - 4 and hsh((lx if abs(c.nu) > 0.5 else round(c.u)) // 7, 3, 77) < 0.75:
            return WIN_LIT[0] if r == 2 else WIN_LIT[1]
        if c.nv < -0.5 and 2 <= r <= hh - 3 and round(c.u) % 7 != 0:
            return WIN_LIT[0] if r == 2 else WIN_LIT[1]
        return None
    b.box(x0, x1, u0, u1, zt, z1, roof1, wall1, lit1)
    # 뒤로 뻗은 지붕 (기둥 넷)
    ov0 = x0 - 8
    rmat = b.box(ov0, x0 - 1, lambda lx: u0(x0), lambda lx: u1(x0), lambda lx: zt(x0) + H1 - 1, lambda lx: zt(x0) + H1, roof_paint(b, x0), lambda c, lx, r, hh: st["wall"][2])
    pil = b.M.mat(lambda c: toned(STEEL, c.tone, 1))
    for lx in (ov0 + 1, x0 - 2):
        for u in (u0(x0) + 1, u1(x0) - 1):
            b.M.fill(b.V(lx), b.V(lx), u, u, zt(lx), zt(x0) + H1 - 1, pil)
    b.rails(2, b.Lh - 2, 4, "rail")
    if t2:
        F = H1
        cushion(b, 54, 68, b.U(-(hD(60) - 3)), b.U(-(hD(60) - 6)), zt(60) + F, 2, st["cush"])
        captain_chair(b, 81, 6, zt(81) + F)
        console(b, 94, 100, 6, 7, zt(94) + F, 5)
        wheel(b, 93, 6, zt(93) + F + 8)
        perimeter_rail(b, x0, 100, u0, u1, lambda lx: zt(lx) + F)
        mx, mz = radar(b, 74, -(hD(74) - 5), zt(74) + F, 14)
        hatch_lx = 136
        helm = (90, 6, zt(90) + F)
        b.flagpole(1, b.U(-(hD(1) - 3)), zt(1), 16, frame)
        guests = [(20, -8, "cat"), (34, 10, "bun"), (110, 13, "tall"), (60, -3, "round")]
        gz = {60: zt(60) + F}
    else:
        F = H1
        d2x0, d2x1 = 80, 150
        ins = 4 / C
        rf2 = 132
        H2 = 13
        def rnd2(lx):
            return round(max(0, (lx - (d2x1 - nose)) / nose) ** 2 * 3) / C
        v0 = lambda lx: u0(lx) + ins + rnd2(lx)
        v1 = lambda lx: u1(lx) - ins - rnd2(lx)
        h2 = lambda lx: H2 if lx <= rf2 else round(H2 - (H2 - 4) * min(1, (lx - rf2) / max(1, d2x1 - rf2)))
        def roof2(c, lx):
            if lx > rf2 + 1:
                return NAVY_GLASS[3] if (c.u + lx) % 9 == 0 else (NAVY_GLASS[2] if c.fedge else NAVY_GLASS[1])
            return roof_paint(b, d2x0)(c, lx)
        def wall2(c, lx, r, hh):
            if c.nv < -0.5 and abs(c.nu) < 0.5:
                if r == 0:
                    return st["wall"][2]
                if 1 <= r <= hh - 3:
                    return STEEL[1] if round(c.u) % 6 == 0 else (NAVY_GLASS[2] if r == 1 else NAVY_GLASS[1])
                return toned(st["wall"], c.tone, 1)
            if lx > rf2 + 1 and c.nv > 0.3:
                return NAVY_GLASS[2] if r <= 1 else NAVY_GLASS[1]
            if r == 0:
                return st["wall"][2]
            if r == hh - 1:
                return st["wall"][3]
            if 1 <= r <= hh - 3:
                return NAVY_GLASS[2] if r == 1 else (NAVY_GLASS[3] if (lx + r * 2) % 14 == 0 else NAVY_GLASS[1])
            return toned(st["wall"], c.tone, 1)
        def lit2(c, lx, r, hh):
            if lx > rf2 + 1 and c.nv > 0.3:
                return None
            if 1 <= r <= hh - 3 and hsh((lx if abs(c.nu) > 0.5 else round(c.u)) // 7, 3, 91) < 0.75:
                return WIN_LIT[0] if r == 1 else WIN_LIT[1]
            return None
        b.box(d2x0, d2x1, v0, v1, lambda lx: zt(lx) + h1(lx), lambda lx: zt(lx) + h1(lx) + h2(lx), roof2, wall2, lit2)
        T = H1 + H2
        tender(b, 66, -(hD(66) - 6), zt(66) + F)
        jacuzzi(b, 90, -4, zt(90) + T)
        cushion(b, 100, 106, b.U(-12), b.U(-5), zt(100) + T, 2, st["cush"])
        cushion(b, 100, 106, b.U(-2), b.U(5), zt(100) + T, 2, st["cush"])
        captain_chair(b, 113, 5, zt(113) + T)
        console(b, 126, 131, 5, 7, zt(126) + T, 5)
        wheel(b, 125, 5, zt(125) + T + 8)
        perimeter_rail(b, d2x0, 132, v0, v1, lambda lx: zt(lx) + T, skip_aft=False)
        perimeter_rail(b, x0, d2x0 - 1, u0, u1, lambda lx: zt(lx) + F, skip_aft=False)
        mx, mz = radar(b, 112, -12, zt(112) + T, 16)
        hatch_lx = 166
        helm = (122, 5, zt(122) + T)
        b.flagpole(1, b.U(-(hD(1) - 3)), zt(1), 18, frame)
        guests = [(18, -9, "cat"), (32, 11, "bun"), (140, 15, "tall"), (100, -8, "round"), (168, 0, "sheet")]
        gz = {100: zt(100) + T}
    # 수영 발판 (고물 뒤 낮은 판) + 사다리
    sp = b.M.mat(lambda c: (TEAK[0] if c.fedge else TEAK[2] if c.u % 3 == 0 else TEAK[1]) if c.face == "top" else toned([0xffffff, 0xe7eaed, 0xc6ccd3, 0x9aa2ac], c.tone, 1))
    zsp = round(S * 0.3)
    b.M.fill(b.V(-5), b.V(-1), b.uc - b.hw(0) * 0.9, b.uc + b.hw(0) * 0.9, zsp, zsp + 2, sp)
    lad = b.M.mat(lambda c: toned(STEEL, c.tone, 0 if c.z % 2 else 2))
    for uu in (b.U(8), b.U(12)):
        b.M.fill(b.V(-5), b.V(-5), uu, uu, 0, zsp, lad)
    for zz in range(1, zsp, 2):
        b.M.fill(b.V(-5), b.V(-5), b.U(8), b.U(12), zz, zz + 1, lad)
    # 해치
    hm = b.M.mat(lambda c: (GLASS[2] if c.fedge else GLASS[1]) if c.face == "top" else toned(st["wall"], c.tone, 1))
    b.M.fill(b.V(hatch_lx), b.V(hatch_lx + 6), b.uc - 4, b.uc + 4, zt(hatch_lx), zt(hatch_lx) + 1, hm)
    b.person(*helm, "captain", "hood")
    for (lx, uo, body) in guests:
        z = gz.get(lx, zt(lx))
        b.person(lx, uo, z, "guest", body)
    Lh = b.Lh
    b.light(Lh - 14, -(hD(Lh - 14) - 1), zt(Lh - 14) + 2, NAV_RED, 5)
    b.light(Lh - 14, hD(Lh - 14) - 1, zt(Lh - 14) + 2, NAV_GREEN, 5)
    b.light(0, 0, zt(0) - 3, 0xfff6e0, 4)
    for uo in (-10, 10):
        b.light(-1, uo, 1, UNDERWATER, 11)
    for lx in (40, 80, 120):
        b.light(lx, hD(lx) - 2, zt(lx) + 1, LAMP_WARM, 4)
        b.light(lx, -(hD(lx) - 2), zt(lx) + 1, LAMP_WARM, 4)
    return b
