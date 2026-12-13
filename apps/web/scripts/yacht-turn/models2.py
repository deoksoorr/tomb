# 런어바웃·카타마란·트롤러·파티 3단계 모형
from models import *


def std_lights(b, uw_u=10, bow_back=14):
    Lh, hD, zt = b.Lh, b.halfD, b.zt
    b.light(Lh - bow_back, -(hD(Lh - bow_back) - 1), zt(Lh - bow_back) + 2, NAV_RED, 5)
    b.light(Lh - bow_back, hD(Lh - bow_back) - 1, zt(Lh - bow_back) + 2, NAV_GREEN, 5)
    b.light(0, 0, zt(0) - 3, 0xfff6e0, 4)
    for uo in (-uw_u, uw_u):
        b.light(-1, uo, 1, UNDERWATER, 11)
    for lx in (40, 80, 120):
        if b.halfD(lx) > 3:
            b.light(lx, b.halfD(lx) - 2, zt(lx) + 1, LAMP_WARM, 4)
            b.light(lx, -(b.halfD(lx) - 2), zt(lx) + 1, LAMP_WARM, 4)


# ══ 클래식 런어바웃 3단계 ══
def build_runabout(tier=3, hull=None, accent=None, flag="yg_moon", frame=0):
    b = Boat("runabout", tier, hull, accent, flag)
    HC, AC, st, S, D = b.HC, b.AC, b.st, b.S, b.D
    SEAM = 0xf2e2bc
    LEATHER = [AC[0], AC[1], AC[2]]
    def side(c, lx, r, fb):
        if r == 0:
            return 0xffffff if lx % 9 == 4 else STEEL[0]
        if r == 1:
            return STEEL[2]
        if fb == 0:
            return HC[3]
        if fb == 1:
            return 0xf4efe6
        if fb == 2:
            return HC[2]
        rr = r - 2
        if rr % 3 == 2:
            return mix(HC[1], HC[3], 0.45)
        tone = hsh((lx + rr * 13) // 29, rr // 3, 7)
        cc = mix(HC[1], HC[2], 0.18) if tone < 0.3 else mix(HC[1], HC[0], 0.2) if tone > 0.75 else HC[1]
        if c.tone < 0:
            cc = mix(cc, HC[0], 0.3)
        elif c.tone > 0:
            cc = mix(cc, HC[2], 0.45)
        return cc
    def deck(c, lx):
        if abs(c.u - b.uc) >= b.hw(lx) - 0.9:
            return HC[3]
        if c.fedge:
            return mix(HC[2], HC[3], 0.4)
        d = (c.u - b.uc) * C
        ad = int(abs(d))
        if ad == 0:
            return mix(HC[1], HC[0], 0.32)
        if ad % 3 == 1:
            return mix(SEAM, HC[1], 0.3)
        tone = hsh((lx + ad * 17) // 23, ad, 4)
        return mix(HC[1], HC[2], 0.15) if tone < 0.3 else mix(HC[1], HC[0], 0.25) if tone > 0.7 else HC[1]
    b.build_hull(side, deck)
    zt, hD = b.zt, b.halfD
    M = b.M
    cw = round(D / 2) - 7
    chrome = M.mat(lambda c: STEEL[0] if c.face == "top" else toned(STEEL, c.tone, 1))
    def cockpit(lx0, lx1, bench):
        """움푹한 조종석 (깎아 내림 · 크롬 테 · 뒤쪽 벤치+등받이)"""
        pit = M.mat(lambda c: (HC[3] if c.bedge else (mix(HC[2], HC[3], 0.5) if c.u % 4 == 0 else HC[2])) if c.face == "top" else toned(HC, c.tone, 2))
        for lx in range(lx0, lx1 + 1):
            v = b.V(lx)
            for u in range(int(round(b.U(-cw))), int(round(b.U(cw))) + 1):
                M.vox[v, u, zt(lx) - 3:zt(lx)] = 0
                M.vox[v, u, zt(lx) - 4] = pit
        for lx in (lx0 - 1, lx1 + 1):
            M.fill(b.V(lx), b.V(lx), b.U(-cw), b.U(cw), zt(lx), zt(lx) + 1, chrome)
        cushion(b, lx0 + 2, lx0 + 6, b.U(-cw + 1), b.U(cw - 1), zt(lx0) - 3, 3, bench)
        cushion(b, lx0, lx0 + 1, b.U(-cw + 1), b.U(cw - 1), zt(lx0) - 3, 7, bench)
    IVORY = [0xfbf6ec, 0xe8dcc4, 0xb8a888]
    CAPT = [st["captain"][0], st["captain"][1], st["captain"][2]]
    if tier == 1:
        cockpit(40, 54, LEATHER)
        cockpit(58, 74, CAPT)
        wheel_lx, ws_lx, rail0, vent1 = 71, 78, 82, 12
    elif tier == 2:
        cockpit(54, 70, LEATHER)
        cockpit(74, 92, CAPT)
        wheel_lx, ws_lx, rail0, vent1 = 89, 96, 100, 16
        hm = M.mat(lambda c: (MAHOG[0] if c.fedge else MAHOG[1]) if c.face == "top" else toned(MAHOG, c.tone, 2))
        M.fill(b.V(118), b.V(124), b.U(-3), b.U(2), zt(118), zt(118) + 1, hm)
    else:
        cockpit(62, 84, LEATHER)
        wheel_lx, ws_lx, rail0, vent1 = 81, 88, 142, 20
    wheel(b, wheel_lx, -2, zt(wheel_lx) + 3, IVORY)
    windshield(b, ws_lx, -(hD(ws_lx) - 2), hD(ws_lx) - 2, 5, GLASS, STEEL, 5)
    if tier == 3:
        # 낮고 둥근 선실 (크림 지붕 · 크롬 타원 창)
        x0, x1, rf = 90, 140, 128
        nose = 10
        def rnd(lx):
            return round(max(0, (lx - (x1 - nose)) / nose) ** 2 * 3) / C
        def back(lx):
            return round(max(0, (96 - lx) / 6) ** 2 * 3) / C
        yS = round(D / 2) - 6
        u0 = lambda lx: max(b.U(-(hD(lx) - 5)), b.U(-yS)) + rnd(lx) + back(lx)
        u1 = lambda lx: b.U(yS) - rnd(lx) - back(lx)
        hh = lambda lx: 9 if lx <= rf else round(9 - 4 * ((lx - rf) / (x1 - rf)) ** 2)
        def roof(c, lx):
            if c.fedge:
                return 0xfffaf0
            if c.bedge:
                return 0xc8bca4
            if (c.u % 6 == 0) and c.v % 2 == 0:
                return STEEL[1]
            return 0xe4dac6 if (lx - x0) % 12 == 6 else 0xf4efe4
        def wall(c, lx, r, h):
            if r == 0:
                return STEEL[1]
            if r == h - 1:
                return HC[3]
            along = lx if abs(c.nu) > 0.5 else round(c.u)
            px = along % 9
            if 2 <= r <= 4 and 2 <= px <= 5:
                return GLASS[1] if r == 3 and 3 <= px <= 4 else (STEEL[1] if (px in (2, 5) and r == 3) else (GLASS[2] if r == 3 else STEEL[0 if px <= 3 else 2]))
            return toned(HC, c.tone, 1) if (r + along // 11) % 3 else mix(HC[1], HC[3], 0.3)
        def wlit(c, lx, r, h):
            along = lx if abs(c.nu) > 0.5 else round(c.u)
            return WIN_LIT[1] if r == 3 and 3 <= along % 9 <= 4 else None
        b.box(x0, x1, u0, u1, zt, lambda lx: zt(lx) + hh(lx), roof, wall, wlit)
        cushion(b, 146, 160, b.U(-cw), b.U(cw - 1), zt(153), 2, LEATHER)
    # 통풍구
    for lx in range(4, vent1 + 1, 3):
        for dy in (-4, 3):
            M.fill(b.V(lx), b.V(lx + 1), b.U(dy), b.U(dy), zt(lx), zt(lx) + 1, chrome)
    b.rails(rail0, b.Lh - 2, 2, "low", step=4)
    b.flagpole(1, b.uc, zt(1), 14, frame)
    bl = M.mat(lambda c: 0xffffff)
    M.fill(b.V(b.Lh - 4), b.V(b.Lh - 4), b.uc, b.uc, zt(b.Lh - 4), zt(b.Lh - 4) + 4, chrome)
    M.setp(b.V(b.Lh - 4), b.uc, zt(b.Lh - 4) + 4, bl)
    b.person(76, -2, zt(76) - 3, "captain", "hood")
    b.person(66, 6, zt(66) - 3, "guest", "bun")
    b.person(30, -5, zt(30), "guest", "cat")
    b.person(152, 3, zt(152) + 2, "guest", "round")
    std_lights(b, 7)
    b.light(b.Lh - 4, 0, zt(b.Lh - 4) + 4, 0xfff6e0, 5)
    return b


# ══ 카타마란 3단계 ══
def build_catamaran(tier=3, hull=None, accent=None, flag="yg_moon", frame=0):
    b = Boat("catamaran", tier, hull, accent, flag)
    HC, AC, st, S, D = b.HC, b.AC, b.st, b.S, b.D
    cat = b.cat
    hb = cat["hb"]
    cushA = [mix(AC[0], 0xffffff, 0.45), mix(AC[1], 0xffffff, 0.35), AC[2]]
    def side(c, lx, r, fb):
        if r == 0:
            return toned(STEEL, c.tone, 0 if lx % 11 == 5 else 1)
        if fb == 0:
            return HC[3]
        if fb == 1:
            return HC[2]
        if r == 1:
            return HC[0]
        sideH = b.zt(lx) - b.zb(lx)
        c0 = round(sideH * 0.5 + math.sin(lx / 7) * 1.3)
        if r == c0 or r == c0 + 1:
            return (AC[0] if r == c0 else AC[1]) if c.tone <= 0 else AC[2]
        if r == c0 + 3:
            return mix(AC[1], HC[1], 0.55)
        return toned(HC, c.tone, 1)
    teakEnd = cat["bridgeEnd"] if tier == 1 else (40 if tier == 2 else 50)
    def deck(c, lx):
        h = b.hw(lx)
        du = abs(c.u - b.uc)
        if du >= h - 0.9:
            return 0xffffff
        if c.fedge:
            return 0xffffff
        if c.bedge:
            return 0xd2d9de
        inner = du < h - hb / C
        if lx < teakEnd and inner:
            row = int((c.u - b.uc) * C + 99) // 3
            inRow = int((c.u - b.uc) * C + 99) % 3
            base = TEAK[2] if hsh((lx + row * 7) // 17, row, 3) < 0.4 else TEAK[1]
            return TEAK[3] if inRow == 2 or (lx + row * 7) % 17 == 0 else base
        return 0xe2e8ec if (c.v * 3 + c.u * 5) % 7 == 0 else 0xeef2f4
    b.build_hull(side, deck)
    b.net()
    zt, hD = b.zt, b.halfD
    M = b.M
    ysS = round(D / 2 - hb) + 1
    if tier == 1:
        hy = 3
        captain_chair(b, 28, hy - 1, zt(28))
        console(b, 40, 47, hy - 1, 8, zt(40), 6)
        wheel(b, 39, hy - 1, zt(39) + 8)
        windshield(b, 48, hy - 5, hy + 4, 4, GLASS, STEEL, 1, z0=zt(48) + 6)
        pole = M.mat(lambda c: toned(STEEL, c.tone, 1))
        M.fill(b.V(44), b.V(44), b.U(hy - 1), b.U(hy - 1), zt(44) + 6, zt(44) + 15, pole)
        b.light(44, hy - 1, zt(44) + 15, 0xfff6e0, 6)
        cushion(b, 6, 20, b.U(-6), b.U(5), zt(6), 2, cushA)
        cushion(b, 6, 7, b.U(-6), b.U(5), zt(6), 5, cushA)
        b.rails(2, b.Lh - 2, 4, "rail")
        b.flagpole(1, b.U(-(hD(1) - 3)), zt(1), 18, frame)
        std_lights(b, 16)
        return b
    t2 = tier == 2
    x0, x1, rf = (40, 94, 82) if t2 else (50, 114, 102)
    H1 = 14 if t2 else 15
    nose = 7
    def rnd(lx):
        return round(max(0, (lx - (x1 - nose)) / nose) ** 2 * 3) / C
    u0 = lambda lx: b.U(-(hD(lx) - 2)) + rnd(lx)
    u1 = lambda lx: b.U(ysS) - rnd(lx)
    rt = 8 if t2 else 9
    h1 = lambda lx: H1 if lx <= rf else round(H1 - (H1 - rt) * min(1, (lx - rf) / (x1 - rf)))
    def roof(c, lx):
        if lx > rf + 1:
            return GLASS[3] if (c.u + lx) % 9 == 0 else (GLASS[2] if c.fedge else GLASS[1])
        roof = st["roof"]
        return roof[0] if c.fedge else roof[2] if c.bedge else roof[1]
    def wall(c, lx, r, hh):
        if r == 0:
            return st["wall"][2]
        if r == hh - 1:
            return st["wall"][3]
        if lx > rf + 1 and c.nv > 0.3:
            return GLASS[2] if r <= 1 else GLASS[1]
        along = lx if abs(c.nu) > 0.5 else round(c.u)
        if 2 <= r <= hh - 4:
            return toned(st["wall"], c.tone, 1) if along % 11 == 0 else (GLASS[2] if r == 2 else GLASS[3] if (along + r) % 13 == 0 else GLASS[1])
        if r == hh - 3:
            return toned(AC, c.tone, 1)
        return toned(st["wall"], c.tone, 1)
    def wlit(c, lx, r, hh):
        along = lx if abs(c.nu) > 0.5 else round(c.u)
        return (WIN_LIT[0] if r == 2 else WIN_LIT[1]) if 2 <= r <= hh - 4 and hsh(along // 7, 3, 63) < 0.75 else None
    b.box(x0, x1, u0, u1, zt, lambda lx: zt(lx) + h1(lx), roof, wall, wlit)
    F = H1
    if t2:
        cushion(b, 42, 54, b.U(-(hD(48) - 3)), b.U(-(hD(48) - 6)), zt(48) + F, 2, cushA)
        captain_chair(b, 64, ysS - 2, zt(64) + F)
        console(b, 75, 80, ysS - 2, 7, zt(75) + F, 5)
        wheel(b, 74, ysS - 2, zt(74) + F + 8)
        radar(b, 58, -4, zt(58) + F, 14)
        perimeter_rail(b, x0, 82, u0, u1, lambda lx: zt(lx) + F)
    else:
        # 하드톱 (기둥 위 지붕)
        ht0, ht1 = 52, 76
        rp = roof_paint(b, ht0)
        b.box(ht0, ht1, lambda lx: u0(lx) + 2 / C, lambda lx: u1(lx) - 4 / C, lambda lx: zt(lx) + F + 13, lambda lx: zt(lx) + F + 14, rp, lambda c, lx, r, hh: st["wall"][2])
        pil = M.mat(lambda c: toned(STEEL, c.tone, 1))
        for lx in (ht0 + 1, ht1 - 1):
            for u in (u0(lx) + 2 / C + 1, u1(lx) - 4 / C - 1):
                M.fill(b.V(lx), b.V(lx), u, u, zt(lx) + F, zt(lx) + F + 13, pil)
        cushion(b, 54, 72, b.U(-(hD(60) - 3)), b.U(-(hD(60) - 6)), zt(60) + F, 2, cushA)
        captain_chair(b, 84, ysS - 2, zt(84) + F)
        console(b, 95, 100, ysS - 2, 7, zt(95) + F, 5)
        wheel(b, 94, ysS - 2, zt(94) + F + 8)
        radar(b, 66, -4, zt(66) + F + 14, 10)
        perimeter_rail(b, x0, 102, u0, u1, lambda lx: zt(lx) + F)
    b.rails(2, b.Lh - 2, 4, "rail")
    b.flagpole(1, b.U(-(hD(1) - 3)), zt(1), 18, frame)
    std_lights(b, 16)
    return b


# ══ 익스페디션 트롤러 3단계 ══
def build_trawler(tier=3, hull=None, accent=None, flag="yg_moon", frame=0):
    b = Boat("trawler", tier, hull, accent, flag)
    HC, AC, st, S, D = b.HC, b.AC, b.st, b.S, b.D
    matte = mix(HC[1], HC[0], 0.45)
    portR = 5
    def side(c, lx, r, fb):
        if r <= 1:
            return RUBBER[0] if r == 0 else RUBBER[1]
        if fb == 0:
            return AC[3]
        if fb <= 2:
            return (AC[0] if fb == 2 else AC[1]) if c.tone <= 0 else AC[2]
        if fb == 3:
            return HC[2]
        if r == 2:
            return matte
        along = lx if abs(c.nu) > 0.5 else round(c.u)
        if abs(r - portR) <= 1 and abs((along - 12) % 12 - 6) <= 1 and (abs(c.nu) > 0.5 or c.nv < -0.5):
            pr = (along - 12) % 12 - 6
            return GLASS[1] if (r == portR and pr == 0) else (STEEL[0] if r < portR else STEEL[1] if r == portR else STEEL[3])
        cc = HC[1]
        if c.tone < 0:
            cc = mix(HC[1], HC[0], 0.25)
        elif c.tone > 0:
            cc = HC[2]
        return cc
    def deck(c, lx):
        if abs(c.u - b.uc) >= b.hw(lx) - 0.9:
            return 0x8a939c
        if c.fedge:
            return 0x8a939c
        if c.bedge:
            return 0x6a737c
        if lx <= 1:
            return 0xf2c230 if (c.u >> 1) % 2 else 0x2a2c30
        if lx % 24 == 0:
            return 0x737c86
        x, y = c.v, c.u
        d = (x % 4 == 0 and y % 2 == 0) or (x % 4 == 2 and y % 2 == 1)
        ds = (x % 4 == 1 and y % 2 == 0) or (x % 4 == 3 and y % 2 == 1)
        return 0xb4bcc4 if d else 0x868f98 if ds else 0x9aa3ab
    b.build_hull(side, deck)
    zt, hD = b.zt, b.halfD
    M = b.M
    b.rails(2, b.Lh - 1, 4, "bulwark", stern=True)
    def house(x0, x1, u0, u1, z0, hh, rr, k0, k1, ports, salt):
        def roof(c, lx):
            roof = st["roof"]
            return roof[0] if c.fedge else roof[2] if c.bedge else roof[1]
        def wall(c, lx, r, h):
            if r == 0:
                return st["wall"][2]
            if r == h - 1:
                return st["wall"][3]
            if r == 1:
                return toned(AC, c.tone, 1)
            along = lx if abs(c.nu) > 0.5 else round(c.u)
            if k0 <= r <= k1:
                return st["wall"][2] if along % 6 == 0 else GLASS[2] if r == k0 else GLASS[3] if (along + r) % 9 == 0 else GLASS[0]
            if ports and r == k1 + 3 and along % 8 == 4:
                return GLASS[1]
            return toned(st["wall"], c.tone, 1)
        def wlit(c, lx, r, h):
            along = lx if abs(c.nu) > 0.5 else round(c.u)
            return (WIN_LIT[0] if r == k0 else WIN_LIT[1]) if k0 <= r <= k1 and along % 6 and hsh(along // 7, 3, salt) < 0.75 else None
        # 앞 창이 앞으로 기운 조타실 — 앞쪽 rr칸에서 위가 앞으로 나온다
        def ztop(lx):
            return z0(lx) + hh
        def zbot(lx):
            cut = round((lx - (x1 - rr)) / rr * (hh - 2)) if lx > x1 - rr else 0
            return z0(lx) + cut
        return b.box(x0, x1, u0, u1, zbot, ztop, roof, wall, wlit)
    mm = M.mat(lambda c: st["wall"][0] if c.face == "top" else toned(st["wall"], c.tone, 1))
    def mast(lx, mu, zb, hgt):
        M.fill(b.V(lx), b.V(lx + 1), mu, mu + 1, zb, zb + hgt, mm)
        M.fill(b.V(lx), b.V(lx + 1), mu - 9, mu + 10, zb + round(hgt * 0.6), zb + round(hgt * 0.6) + 1, mm)
        M.fill(b.V(lx - 1), b.V(lx + 2), mu - 1, mu + 2, zb + hgt, zb + hgt + 3, mm)
        b.light(lx, (mu - b.uc) * C, zb + hgt + 3, 0xfff6e0, 6)
    cr = M.mat(lambda c: AC[0] if c.face == "top" else toned(AC, c.tone, 1))
    def crane(n):
        cu = b.U(-(hD(4) - 4))
        M.fill(b.V(4), b.V(7), cu - 2, cu + 2, zt(4), zt(4) + 7, cr)
        for i in range(n):
            M.fill(b.V(5) + i * 0.75, b.V(5) + i * 0.75, cu + i * 0.25, cu + i * 0.25 + 1, zt(4) + 7 + i * 0.6, zt(4) + 8 + i * 0.6, cr)
    u0 = lambda lx: b.U(-(hD(lx) - 2))
    if tier == 1:
        wu1 = lambda lx: b.U(7)
        house(58, 86, u0, wu1, zt, 18, 6, 3, 8, False, 95)
        tender(b, 60, -(hD(60) - 6), zt(60) + 18, 13)
        captain_chair(b, 42, 2, zt(42))
        console(b, 53, 57, 2, 7, zt(53), 7)
        wheel(b, 52, 2, zt(52) + 9)
        crane(14)
        mast(80, b.U(-((hD(80) - 2) - 7) / 2), zt(80) + 18, 16)
    else:
        t2 = tier == 2
        dx0, dx1 = (50, 122) if t2 else (62, 150)
        u1 = lambda lx: b.U(10 if t2 else 11)
        house(dx0, dx1, u0, u1, zt, 15, 4, 3, 6, True, 95)
        F = 15
        ins = 3 / C
        wx0 = 86 if t2 else 100
        house(wx0, dx1, lambda lx: u0(lx) + ins, lambda lx: u1(lx) - ins, lambda lx: zt(lx) + F, 14, 6 if t2 else 7, 3, 8, False, 133)
        T = F + 14
        hx = 76 if t2 else 90
        if not t2:
            hp = M.mat(lambda c: c_heli(c, b, 124, T))
            for dv in range(-13, 14):
                for du in range(-16, 17):
                    rr = math.hypot(dv / 13, du / (9 / C))
                    if rr <= 1:
                        M.setp(b.V(124) + dv, b.U(-((hD(124) - 2) - 11) / 2) + du, zt(124) + T, hp)
        else:
            tender(b, 92, -((hD(92) - 2) - 6), zt(92) + T, 12)
        tender(b, dx0 + 3, -(hD(dx0 + 3) - 6), zt(dx0 + 3) + F, 14)
        captain_chair(b, hx - 8, 9, zt(hx - 8) + F)
        console(b, hx + 3, hx + 8, 9, 7, zt(hx + 3) + F, 5)
        wheel(b, hx + 2, 9, zt(hx + 2) + F + 8)
        perimeter_rail(b, dx0, wx0, u0, u1, lambda lx: zt(lx) + F, skip_aft=False)
        ml = 114 if t2 else 144
        mast(ml, b.U(-((hD(ml) - 2) - (10 if t2 else 11)) / 2), zt(ml) + T, 18 if t2 else 20)
        crane(18 if t2 else 22)
    b.flagpole(1, b.U(hD(1) - 4), zt(1) + 4, 16, frame)
    std_lights(b, 10)
    return b


def c_heli(c, b, lx, T):
    rr = math.hypot((c.v - b.V(lx)) / 13, (c.u - b.U(-((b.halfD(lx) - 2) - 11) / 2)) / (9 / C))
    if rr > 0.86:
        return 0xf2c230
    if rr > 0.8:
        return 0x3a3e44
    du = c.u - b.U(-((b.halfD(lx) - 2) - 11) / 2)
    dv = c.v - b.V(lx)
    if abs(dv) <= 4 and (abs(abs(du) - 4) < 0.6) or (abs(du) <= 4 and dv == 0):
        return 0xffffff
    return 0x4a4f56


# ══ 네온 파티 보트 3단계 ══
def build_party(tier=3, hull=None, accent=None, flag="yg_moon", frame=0):
    b = Boat("party", tier, hull, accent, flag)
    HC, AC, st, S, D = b.HC, b.AC, b.st, b.S, b.D
    NEON2 = 0x3af0ff
    N2 = NEON2
    def side(c, lx, r, fb):
        if r == 0:
            return HC[0]
        if r <= 2:
            return toned(HC, c.tone, 1)
        if r == 3:
            return AC[1] if c.tone <= 0 else AC[2]
        if r == 4:
            return 0x2a3440
        if fb == 0:
            return 0x6a7480
        sideH = b.zt(lx) - b.zb(lx)
        u = (r - 5) / max(1, sideH - 5)
        cc = 0xf4f6f8 if u < 0.2 else 0xdde2e7 if u < 0.45 else 0xc0c8d0 if u < 0.7 else 0x97a1ab
        return mix(cc, 0x6a7480, 0.25) if c.tone > 0 else cc
    def side_lit(c):
        if c.face != "wall":
            return None
        r = b.zt(c.v - VS) - 1 - c.z
        return AC[0] if r == 3 else None
    def deck(c, lx):
        h = b.hw(lx)
        du = abs(c.u - b.uc)
        if du >= h - 0.9 or c.fedge:
            return 0xffffff
        if c.bedge:
            return 0xc8dcdc
        e = h - du
        if 3.2 <= e < 4.6:
            return AC[1]
        if 6 <= e < 7.3 and c.v % 3:
            return mix(N2, 0xffffff, 0.35)
        if round((c.u - b.uc) * C) % 4 == 0:
            return 0xcfe8e6
        return 0xd6eeec if (c.v + c.u) % 9 == 0 else 0xe2f4f2
    def deck_lit(c):
        if c.face == "wall":
            return side_lit(c)
        lx = c.v - VS
        if lx < 0 or lx >= b.Lh:
            return None
        e = b.hw(lx) - abs(c.u - b.uc)
        if 3.2 <= e < 4.6:
            return AC[0]
        if 6 <= e < 7.3 and c.v % 3:
            return N2
        return None
    b.build_hull(side, deck, deck_lit)
    zt, hD = b.zt, b.halfD
    M = b.M
    b.rails(2, b.Lh - 2, 4, "panel", stern=False)
    cushN = [mix(AC[0], 0xffffff, 0.6), mix(AC[1], 0xffffff, 0.45), AC[2]]
    if tier == 1:
        # 줄무늬 캐노피 (기둥 넷 위 천 지붕)
        cz = lambda lx: zt(lx) + 23
        cu0 = lambda lx: b.U(-(hD(lx) - 3))
        cu1 = lambda lx: b.U(2)
        def croof(c, lx):
            if c.fedge:
                return AC[2]
            return mix(AC[0], 0xffffff, 0.35) if (int((c.u - cu0(lx)) * C) >> 2) % 2 else 0xffffff
        b.box(28, 62, cu0, cu1, cz, lambda lx: cz(lx) + 1, croof, lambda c, lx, r, hh: AC[1], lambda c, lx, r, hh: AC[0] if c.face == "wall" else None)
        pole = M.mat(lambda c: toned(STEEL, c.tone, 1))
        for lx in (29, 61):
            for u in (cu0(lx) + 1, cu1(lx) - 1):
                M.fill(b.V(lx), b.V(lx), u, u, zt(lx), cz(lx), pole)
        cushion(b, 28, 60, b.U(-(hD(30) - 2)), b.U(-(hD(30) - 5)), zt(30), 2, cushN)
        captain_chair(b, 66, 3, zt(66))
        console(b, 78, 84, 2, 7, zt(78), 7)
        wheel(b, 77, 3, zt(77) + 9)
        cw = round(D / 2) - 4
        cushion(b, 90, 100, b.U(-cw + 1), b.U(-cw + 4), zt(90), 2, cushN)
        cushion(b, 90, 100, b.U(cw - 5), b.U(cw - 2), zt(90), 2, cushN)
        cushion(b, 99, 101, b.U(-cw + 5), b.U(cw - 6), zt(99), 2, cushN)
        b.flagpole(1, b.U(-(hD(1) - 3)), zt(1) + 4, 18, frame)
        std_lights(b, 10)
        return b
    t2 = tier == 2
    x0, x1, rf = (44, 116, 112) if t2 else (50, 142, 138)
    H1 = 15 if t2 else 16
    def rnd(lx):
        return round(max(0, (lx - (x1 - 7)) / 7) ** 2 * 3) / C
    u0 = lambda lx: b.U(-(hD(lx) - 2)) + rnd(lx)
    u1 = lambda lx: b.U(10 if t2 else 11) - rnd(lx)
    h1 = lambda lx: H1 if lx <= rf else round(H1 - (H1 - 12) * min(1, (lx - rf) / (x1 - rf)))
    def roof(c, lx):
        roof = st["roof"]
        return 0xffffff if c.fedge else roof[2] if c.bedge else roof[1]
    def wall(c, lx, r, hh):
        if r == 0:
            return st["wall"][2]
        if r == 1:
            return AC[1]
        if r == hh - 1:
            return st["wall"][3]
        if r == hh - 2:
            return N2
        along = lx if abs(c.nu) > 0.5 else round(c.u)
        if 3 <= r <= hh - 4:
            return toned(st["wall"], c.tone, 1) if along % 9 == 0 else GLASS[2] if r == 3 else GLASS[3] if (along + r) % 11 == 0 else GLASS[1]
        return toned(st["wall"], c.tone, 1)
    def wlit(c, lx, r, hh):
        if r == 1:
            return AC[0]
        if r == hh - 2:
            return N2
        along = lx if abs(c.nu) > 0.5 else round(c.u)
        return (WIN_LIT[0] if r == 3 else WIN_LIT[1]) if 3 <= r <= hh - 4 and hsh(along // 7, 3, 21) < 0.75 else None
    b.box(x0, x1, u0, u1, zt, lambda lx: zt(lx) + h1(lx), roof, wall, wlit)
    F = H1
    if t2:
        da0, da1, p0, p1, dj0, chx, cox, whx = 50, 78, 48, 80, 86, 95, 106, 105
    else:
        jacuzzi(b, 60, -3, zt(60) + F, 8, 6)
        da0, da1, p0, p1, dj0, chx, cox, whx = 72, 104, 70, 106, 110, 123, 133, 132
    # 댄스 플로어 (LED 칸)
    LED = [0xff3ad8, 0x3af0ff, 0xffe04a, 0x7aff7a, 0xffffff, 0xff8a3a]
    led = M.mat(lambda c: LED[int(hsh(c.v // 3, c.u // 4, 5) * 6)] if (c.v % 3 and c.u % 4) else 0x2a2d34,
                lambda c: LED[int(hsh(c.v // 3, c.u // 4, 5) * 6)] if (c.v % 3 and c.u % 4 and c.face == "top") else None, snow=False)
    dn0 = lambda lx: u0(lx) + 3 / C
    ds0 = lambda lx: u1(lx) - 3 / C
    for lx in range(da0, da1 + 1):
        M.fill(b.V(lx), b.V(lx), dn0(lx), ds0(lx), zt(lx) + F, zt(lx) + F + 1, led)
    # 전구 기둥 + 전구줄
    pole = M.mat(lambda c: toned(STEEL, c.tone, 1))
    BUL = [0xff5a4a, 0x5ad86a, 0xffd04a, 0x5ab4ff, 0xff7ae8]
    for lx in (p0, p1):
        for u in (dn0(lx), ds0(lx)):
            M.fill(b.V(lx), b.V(lx), u, u, zt(lx) + F, zt(lx) + F + 22, pole)
    bul = M.mat(lambda c: BUL[(c.v + c.u) % 5], lambda c: BUL[(c.v + c.u) % 5], snow=False)
    n = p1 - p0
    for u in (dn0((p0 + p1) // 2), ds0((p0 + p1) // 2)):
        for i in range(n + 1):
            lx = p0 + i
            sag = 4 * math.sin(math.pi * i / n)
            M.setp(b.V(lx), u, zt(lx) + F + 21 - sag, bul if i % 3 == 0 else pole)
    # DJ 부스
    djz = zt(dj0) + F
    dj = M.mat(lambda c: (0x4a4e5a if c.fedge else 0x2a2d34) if c.face == "top" else (AC[1] if c.z == djz + 3 else 0x24272d),
               lambda c: AC[0] if c.face == "wall" and c.z == djz + 3 else None)
    # 12/12 손그림 DJ 부스와 같은 발자국 (가운데 줄 ±2px)
    M.fill(b.V(dj0), b.V(dj0 + 9), b.U(-2), b.U(2), djz, djz + 6, dj)
    captain_chair(b, chx, 9, zt(chx) + F)
    console(b, cox, cox + 4, 9, 7, zt(cox) + F, 5)
    wheel(b, whx, 9, zt(whx) + F + 8)
    perimeter_rail(b, x0, x1 - 2, u0, u1, lambda lx: zt(lx) + F)
    b.flagpole(1, b.U(-(hD(1) - 3)), zt(1) + 4, 18, frame)
    b.person(130, 9, zt(130) + F, "captain", "hood")
    b.person(84, -2, zt(84) + F, "guest", "cat")
    b.person(94, 6, zt(94) + F, "guest", "bun")
    b.person(22, -6, zt(22), "guest", "tall")
    b.person(160, 2, zt(160), "guest", "round")
    std_lights(b, 10)
    for lx in (p0, p1):
        b.light(lx, 0, zt(lx) + F + 18, 0xffd04a, 10)
    return b


# ══ 12/13 운영자 어업지도단속선 (단속정 — 1단계 한 장) ══
# 옆모습 yachtArt drawPatrol과 같은 자리·색 (PATROL_PARTS): 흰 선체 · 남색 고무 띠·흘수 띠 · 뱃머리 쪽 남색·주황 사선 · 고물 쪽 양 옆구리 「단속」 ·
# 조타실 34~78 (남색 창 띠 · 주황·남색 띠 · 지붕 노란 원 H) · 경광등 바 · 서치라이트 · 확성기 · 레이더 마스트 · 앞 갑판 물대포 · 고물 조명탄 통
P_NAVY = [0x3a5aa8, 0x22397a, 0x182a5c, 0x0f1c40]
P_ORNG = [0xffb070, 0xf47a22, 0xc85a14, 0x8a3c10]
P_TXT = [
    "#####..#......#....",
    "#......#.....#.#...",
    "#......##..##...##.",
    "#......#......#....",
    "#####..#..#########",
    ".......#...........",
    ".#.........#######.",
    ".#...............#.",
    ".#######.........#.",
]


def build_patrol(tier=1, hull=None, accent=None, flag="yg_moon", frame=0):
    b = Boat("patrol", 1, hull, accent, flag)
    HC, st, D = b.HC, b.st, b.D
    T0, TW = 9, len(P_TXT[0])

    def side(c, lx, r, fb):
        if r == 0:
            return toned(P_NAVY, c.tone, 1)
        if r == 1:
            return P_NAVY[2]
        if fb == 0:
            return P_NAVY[3]
        if fb == 1:
            return P_NAVY[2]
        if 2 <= r < 2 + len(P_TXT) and abs(c.nu) > 0.5:
            tx = (lx - T0) if c.nu > 0 else (T0 + TW - 1 - lx)
            if 0 <= tx < TW and P_TXT[r - 2][tx] == "#":
                return P_NAVY[1]
        sv = lx - 0.8 * fb
        if 60 <= sv < 71:
            return P_NAVY[0] if sv < 61 else toned(P_NAVY, c.tone, 1)
        if 73 <= sv < 77:
            return toned(P_ORNG, c.tone, 1)
        if r == 2:
            return HC[0]
        return toned(HC, c.tone, 1)

    def deck(c, lx):
        if abs(c.u - b.uc) >= b.hw(lx) - 0.9:
            return 0xffffff
        if c.fedge:
            return 0xffffff
        if c.bedge:
            return 0x8e98a4
        if lx <= 1:
            return 0x6a7480
        x, y = c.v, c.u
        d = (x % 4 == 0 and y % 2 == 0) or (x % 4 == 2 and y % 2 == 1)
        return 0xc4ccd4 if d else 0xaab4be if lx % 16 == 0 else 0xb8c2cc
    b.build_hull(side, deck)
    zt, hD = b.zt, b.halfD
    M = b.M
    CY = (D - 1) / 2
    cyoff = round(CY) - CY  # 옆모습 cyI − CY
    b.rails(3, b.Lh - 2, 4, "rail")
    # ── 조타실 (옆모습 layer(34, 78, yS = cyI + 7, h 15, rakeFrom 70 → 9)) ──
    # 12/13 갑판 점검: 조타실은 남쪽 뱃전에 붙고 걷는 통로·낚시 자리는 북쪽 (옆모습 yachtArt drawPatrol mir — 예전 자리를 배 가운데 줄로 뒤집음).
    #  지붕 위 붙이(경광등·서치라이트·레이더·안테나·확성기)도 u를 뒤집는다 (물대포는 가운데 그대로)
    X0, X1, NOSE = 34, 77, 7
    rnd = lambda lx: round(max(0, (lx - (X1 - NOSE)) / NOSE) ** 2 * 3)
    hh = lambda lx: 15 if lx <= 70 else round(15 - 6 * min(1, (lx - 70) / max(1, X1 - 70)))
    u0 = lambda lx: b.U(-(7 + cyoff + b.lift(lx) - rnd(lx)))
    u1 = lambda lx: b.U(hD(lx) - 2 - rnd(lx) - 0.5)

    def roof(c, lx):
        if c.fedge:
            return st["roof"][0]
        if c.bedge:
            return st["roof"][2]
        dx = lx - 52
        dy = (c.u - (u0(52) + u1(52)) / 2) * C
        rr = math.hypot(dx / 8, dy / 6)
        if 0.82 <= rr < 1:
            return 0xffd23a
        if (abs(dx) == 2 and abs(dy) <= 3) or (abs(dx) < 2 and abs(dy) < 0.6):
            return 0xffd23a
        return st["roof"][1]

    def wall(c, lx, r, h):
        if r == 0:
            return st["wall"][2]
        if r == h - 1:
            return st["wall"][3]
        along = lx if abs(c.nu) > 0.5 else round(c.u)
        if 2 <= r <= 5:
            return st["wall"][1] if along % 8 == 0 else NAVY_GLASS[3] if (along + r) % 9 == 0 else NAVY_GLASS[2] if r == 2 else NAVY_GLASS[1]
        if r == 7:
            return toned(P_ORNG, c.tone, 1)
        if r == 8:
            return toned(P_NAVY, c.tone, 1)
        return toned(st["wall"], c.tone, 1)

    def wlit(c, lx, r, h):
        along = lx if abs(c.nu) > 0.5 else round(c.u)
        return (WIN_LIT[0] if r == 2 else WIN_LIT[1]) if 2 <= r <= 5 and along % 8 and hsh(along // 7, 3, 41) < 0.75 else None
    b.box(X0, X1, u0, u1, zt, lambda lx: zt(lx) + hh(lx), roof, wall, wlit)
    roofz = lambda lx: zt(lx) + hh(lx)
    # 경광등 바 (파랑 46~49 · 빨강 56~59 — 남쪽으로 −4..−1)
    mred = M.mat(lambda c: 0xff5a5a if c.face == "top" else toned([0xff8a8a, 0xe82a2a, 0xb01a1a, 0x700a0a], c.tone, 1), lambda c: 0xff6a6a)
    mblu = M.mat(lambda c: 0x5a9aff if c.face == "top" else toned([0x8ab8ff, 0x2a6ae8, 0x1a4ab0, 0x0a2a70], c.tone, 1), lambda c: 0x6aa8ff)
    M.fill(b.V(46), b.V(49), b.U(1 - cyoff), b.U(4 - cyoff), roofz(46), roofz(46) + 3, mblu)
    M.fill(b.V(56), b.V(59), b.U(1 - cyoff), b.U(4 - cyoff), roofz(56), roofz(56) + 3, mred)
    b.light(47.5, 2.5, roofz(46) + 3, 0x4a8aff, 16)
    b.light(57.5, 2.5, roofz(56) + 3, 0xff4a4a, 16)
    # 서치라이트 (지붕 앞 끝 남쪽)
    msl = M.mat(lambda c: 0xfff4b0 if (c.face == "wall" and c.v >= b.V(73)) else toned([0xd6dce2, 0xb8c2cc, 0x96a2ae, 0x6a7480], c.tone, 1), lambda c: 0xfff0a0 if c.face == "wall" and c.v >= b.V(73) else None)
    M.fill(b.V(70), b.V(73), b.U(-5), b.U(-2), roofz(70), roofz(70) + 3, msl)
    b.light(74, -3.5, roofz(70) + 2, 0xfff0a0, 8)
    # 레이더 마스트 (37 · 지붕 위) · 꼭대기 노란 등 · 안테나 둘
    tx, tz = radar(b, 37, 2 - cyoff, roofz(37), 17, [0xffffff, 0xe6eaee, 0xb8c2cc, 0x8e98a4])
    mtop = M.mat(lambda c: 0xffd23a, lambda c: 0xffe070)
    M.setp(b.V(tx), b.U(2 - cyoff), tz + 1, mtop)
    mant = M.mat(lambda c: 0x3a3e48)
    M.fill(b.V(31), b.V(31), b.U(8), b.U(8), roofz(36), roofz(36) + 22, mant)
    M.fill(b.V(43), b.V(43), b.U(-3), b.U(-3), roofz(39), roofz(39) + 12, mant)
    # 확성기 (62 · 북쪽 기둥 위 — 앞을 보는 흰 나팔)
    mpost = M.mat(lambda c: STEEL[0] if c.face == "top" else toned(STEEL, c.tone, 1))
    mhorn = M.mat(lambda c: 0xffffff if c.face == "top" else (P_ORNG[1] if c.v >= b.V(68) else toned(st["wall"], c.tone, 1)))
    hu = b.U(8 - cyoff)
    hz = roofz(62) + 9
    M.fill(b.V(62), b.V(62), hu, hu, roofz(62), hz - 2, mpost)
    for k in range(7):
        rr = 0.6 + k * 0.45
        for du in range(-3, 4):
            for dz in range(-3, 4):
                if du * du + dz * dz <= rr * rr:
                    M.setp(b.V(62 + k), hu + du, hz + dz, mhorn)
    # 물대포 (조타실 지붕 앞 64~67 받침 · 노즐 66~76 — 옆모습 PATROL_PARTS gunLx·nozzleLx)
    mmb = M.mat(lambda c: 0xd6dce2 if c.face == "top" else toned([0xd6dce2, 0xb8c2cc, 0x96a2ae, 0x6a7480], c.tone, 1))
    mmn = M.mat(lambda c: 0xff5a3a if c.face == "top" else toned([0xff8a6a, 0xe83a22, 0xb02a18, 0x701810], c.tone, 1))
    gz = roofz(64)
    M.fill(b.V(64), b.V(67), b.U(-1 + cyoff), b.U(2 + cyoff), gz, gz + 3, mmb)
    for k in range(11):
        M.fill(b.V(66 + k), b.V(66 + k), b.U(-0.5 + cyoff), b.U(1.5 + cyoff), gz + 3 + k * 0.25, gz + 5 + k * 0.25, mmn)
    # 구명환 (조타실 양옆 벽 40)
    for side_u, z in ((u1(40) + 0.6, zt(40) + 7), (u0(40) - 0.6, zt(40) + 7)):
        mr = M.mat(lambda c: 0xffffff if (c.v + c.z) % 3 == 0 else P_ORNG[1])
        for a in range(16):
            th = a / 16 * 2 * math.pi
            M.setp(b.V(40) + round(math.cos(th) * 2.6), side_u, z + round(math.sin(th) * 2.6), mr)
    # 조명탄 통 둘 (고물 북쪽 10~12)
    mfl = M.mat(lambda c: 0xffa040 if c.face == "top" else toned(P_ORNG, c.tone, 1))
    for dy in (-11, -8):
        M.fill(b.V(10), b.V(12), b.U(dy - 1 + cyoff), b.U(dy + cyoff), zt(10), zt(10) + 5, mfl)
    # 키 (조타실 뒤 열린 갑판 — 옆모습 helm 26, cyI + 3)
    hy = 3 + cyoff
    captain_chair(b, 18, hy - 1, zt(18))
    console(b, 29, 33, hy - 1, 7, zt(29), 7)
    wheel(b, 28, hy, zt(28) + 9)
    b.flagpole(2, b.U(0), zt(2), 20, frame)
    # 항해등 · 고물등 (경광등·서치라이트는 위에서)
    b.light(70, -(hD(70) - 1), zt(70) + 5, NAV_RED, 5)
    b.light(70, hD(70) - 1, zt(70) + 5, NAV_GREEN, 5)
    b.light(0, 0, zt(0) + 2, 0xfff6e0, 4)
    return b
