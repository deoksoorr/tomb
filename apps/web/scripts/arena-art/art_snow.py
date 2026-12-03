# 12/3 눈싸움장 그림 (skin "snow") — 사용자 확인을 받은 시안 그림(목요일작업/배틀존/스크립트/art.py) 그대로. 게임과 같은 1배 픽셀, 월드 좌표 기준.
# 실행: python3 apps/web/scripts/arena-art/art_snow.py  → apps/web/public/game/arena/snow/{atlas.png,atlas.json,ground.png}
#   + apps/web/game/arena/arenaArtSnow.ts (자리·원점·깊이·빛 — pack.py가 쓴다)
# 그림 순서·난수(R = Random(7))를 바꾸면 확인받은 그림이 달라진다 — 새 그림(눈벽 금 간 것·무너진 것)은 맨 끝에 따로 난수로 그린다.
# 다른 판(예: 물풍선장 "balloon")은 art_balloon.py를 만들어 같은 pack.build(skin, ...)로 넘기면 된다.
import json, math, random, os, sys, tempfile
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pack

OUT = tempfile.mkdtemp(prefix='arena-snow-')
R = random.Random(7)

# ── 팔레트 (게임 겨울 바닥·소품에서 뽑은 색) ──
OL = (40, 32, 44, 255)          # 외곽선
SNOW = [(246, 249, 252), (236, 241, 246), (230, 237, 243), (226, 233, 239), (218, 226, 234), (209, 218, 228), (202, 214, 226)]
SH1 = (196, 208, 222, 255); SH2 = (176, 192, 210, 255); SH3 = (150, 168, 192, 255)
ICE = (196, 224, 238); ICE_L = (212, 234, 245); ICE_LL = (230, 243, 250); ICE_D = (178, 210, 228); ICE_DD = (158, 194, 216)
CRK = (112, 156, 188, 255); CRK_L = (246, 251, 255, 255)
W1 = (88, 58, 42, 255); W2 = (120, 82, 54, 255); W3 = (152, 108, 68, 255); W4 = (182, 136, 88, 255)
RED = [(120, 26, 38, 255), (178, 42, 48, 255), (214, 70, 64, 255), (238, 118, 100, 255)]
BLU = [(30, 50, 116, 255), (48, 88, 178, 255), (80, 128, 220, 255), (132, 176, 240, 255)]
GOLD = [(150, 98, 40, 255), (214, 160, 64, 255), (246, 206, 110, 255), (255, 240, 180, 255)]
WHITE = (250, 252, 255, 255)
WHT = [(170, 180, 196, 255), (236, 240, 246, 255), (250, 252, 255, 255)]

def rgba(c, a=255):
    return (c[0], c[1], c[2], a)

def img(w, h):
    return Image.new('RGBA', (w, h), (0, 0, 0, 0))

def px(im, x, y, c):
    if 0 <= x < im.width and 0 <= y < im.height:
        im.putpixel((int(x), int(y)), c if len(c) == 4 else rgba(c))

def rect(im, x0, y0, x1, y1, c):
    for y in range(int(y0), int(y1) + 1):
        for x in range(int(x0), int(x1) + 1):
            px(im, x, y, c)

def outline(im, c=OL):
    """투명 아닌 픽셀 둘레에 1px 외곽선"""
    src = im.copy(); w, h = im.size
    for y in range(h):
        for x in range(w):
            if src.getpixel((x, y))[3] == 0:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    xx, yy = x + dx, y + dy
                    if 0 <= xx < w and 0 <= yy < h and src.getpixel((xx, yy))[3] > 200:
                        im.putpixel((x, y), c); break
    return im

def snow_noise(x, y):
    r = R.random()
    if r < 0.05: return SNOW[0]
    if r < 0.30: return SNOW[1]
    if r < 0.62: return SNOW[2]
    if r < 0.86: return SNOW[3]
    if r < 0.96: return SNOW[4]
    return SNOW[5]

# ═════════════ 바닥 (G) ═════════════
GX, GY, GW, GH = 336, 784, 376, 224      # 월드 336..712 × 784..1008
FX0, FY0, FX1, FY1 = 356, 822, 692, 1000  # 울타리
G = img(GW, GH)
gp = G.load()
def gset(wx, wy, c):
    x, y = int(wx - GX), int(wy - GY)
    if 0 <= x < GW and 0 <= y < GH:
        gp[x, y] = c if len(c) == 4 else rgba(c)
def gget(wx, wy):
    return gp[int(wx - GX), int(wy - GY)]

# 1) 눈 바닥 전체 (게임 눈 타일처럼 잔 점무늬)
for y in range(GH):
    for x in range(GW):
        gp[x, y] = rgba(snow_noise(x, y))
# 오른쪽 끝 범퍼카 돌바닥과 만나는 곳: 들쭉날쭉 눈 가장자리 (704..712 투명 섞기)
for y in range(GH):
    edge = 704 + int(3 * math.sin(y * 0.37) + 2 * math.sin(y * 0.11 + 1))
    for wx in range(edge, GX + GW):
        gp[wx - GX, y] = (0, 0, 0, 0)
    gset(edge - 1, y + GY, SH1)

# 2) 얼음 (울타리 안 — 가장자리는 눈 둑, 양 끝 진지는 다진 눈)
ICX0, ICX1, ICY0, ICY1 = 398, 650, 840, 984
def ice_shape(wx, wy):
    # 둥근 모서리 사각 + 물결 둑
    cx, cy = (ICX0 + ICX1) / 2, (ICY0 + ICY1) / 2
    hx, hy = (ICX1 - ICX0) / 2, (ICY1 - ICY0) / 2
    wob = 3 * math.sin(wy * 0.21) + 2 * math.sin(wx * 0.17 + 2) + 1.5 * math.sin((wx + wy) * 0.09)
    dx = max(0, abs(wx - cx) - (hx - 26)); dy = max(0, abs(wy - cy) - (hy - 26))
    return math.hypot(dx, dy) < 26 + wob
for wy in range(FY0, FY1):
    for wx in range(FX0, FX1):
        if ice_shape(wx, wy):
            n = R.random()
            c = ICE if n < 0.7 else (ICE_L if n < 0.93 else ICE_D)
            gset(wx, wy, c)
# 얼음 큰 얼룩 (밝은 판·어두운 판) — 게임 얼음 연못 그림처럼 넓은 조각
for _ in range(46):
    cx, cy = R.uniform(ICX0, ICX1), R.uniform(ICY0, ICY1)
    rx, ry = R.uniform(8, 22), R.uniform(5, 12)
    col = R.choice([ICE_L, ICE_L, ICE_D, ICE_LL])
    for wy in range(int(cy - ry), int(cy + ry) + 1):
        for wx in range(int(cx - rx), int(cx + rx) + 1):
            if ((wx - cx) / rx) ** 2 + ((wy - cy) / ry) ** 2 <= 1 and ice_shape(wx, wy) and ice_shape(wx + 2, wy) and ice_shape(wx - 2, wy):
                gset(wx, wy, col)
# 빛 반사 사선 (게임 얼음과 같은 짧은 흰 사선)
for _ in range(70):
    sx, sy = R.uniform(ICX0, ICX1), R.uniform(ICY0, ICY1)
    L = R.randint(3, 7)
    for i in range(L):
        for t in (0, 1):
            wx, wy = sx + i + t, sy - i
            if ice_shape(wx, wy) and ice_shape(wx + 4, wy) and ice_shape(wx - 4, wy):
                gset(wx, wy, ICE_LL if t == 0 else ICE_L)
# 얼음 둑 테두리 (얼음 바깥 1px 그늘 + 안쪽 1px 밝은 선)
for wy in range(FY0, FY1):
    for wx in range(FX0, FX1):
        inside = ice_shape(wx, wy)
        if inside and (not ice_shape(wx, wy - 1)):
            gset(wx, wy, SH2); gset(wx, wy + 1, rgba(ICE_DD))
        elif inside and (not ice_shape(wx, wy + 1)):
            gset(wx, wy, rgba(ICE_LL))
        elif inside and (not ice_shape(wx - 1, wy) or not ice_shape(wx + 1, wy)):
            gset(wx, wy, rgba(ICE_DD))
# 금 (가지 치는 갈라짐, 한쪽에 흰 결)
def crack(x, y, ang, n, depth=0):
    for i in range(n):
        ang += R.uniform(-0.55, 0.55)
        x += math.cos(ang) * 1.2; y += math.sin(ang) * 1.2
        if not ice_shape(x, y) or not ice_shape(x + 3, y + 3) or not ice_shape(x - 3, y - 3):
            return
        gset(x, y, CRK); gset(x + 1, y + 1, CRK_L)
        if depth < 2 and R.random() < 0.07:
            crack(x, y, ang + R.choice([-1, 1]) * R.uniform(0.6, 1.2), int(n * 0.5), depth + 1)
for (cx, cy) in [(470, 900), (560, 930), (520, 880), (440, 950), (600, 880), (510, 960), (585, 960), (455, 860)]:
    for k in range(R.randint(3, 4)):
        crack(cx, cy, R.uniform(0, math.tau), R.randint(10, 22))
# 스케이트 긁힌 자국 (가는 호)
for _ in range(9):
    cx, cy, r = R.uniform(430, 620), R.uniform(860, 965), R.uniform(14, 30)
    a0 = R.uniform(0, math.tau)
    for i in range(int(r * 1.6)):
        a = a0 + i / r
        wx, wy = cx + math.cos(a) * r, cy + math.sin(a) * r * 0.55
        if ice_shape(wx, wy) and ice_shape(wx + 3, wy) and ice_shape(wx - 3, wy) and R.random() < 0.8:
            gset(wx, wy, rgba(ICE_LL))
# 가운데 선 (눈가루로 그은 점선) — 편 가르는 선
for wy in range(ICY0 + 6, ICY1 - 5):
    if (wy // 4) % 2 == 0:
        for wx in (523, 524, 525):
            if ice_shape(wx, wy):
                gset(wx, wy, SNOW[0] if wx == 524 else SNOW[2])
# 진지 쪽 얼음 위 엷은 팀 색 (빨강·파랑 물든 눈가루 — 너무 진하지 않게)
for wy in range(FY0, FY1):
    for wx in range(FX0, FX1):
        if not ice_shape(wx, wy):
            continue
        c = gget(wx, wy)
        for tx, col in ((404, (236, 150, 150)), (644, (140, 170, 236))):
            d = abs(wx - tx)
            if d < 22 and R.random() < (22 - d) / 60:
                gset(wx, wy, (int(c[0] * 0.8 + col[0] * 0.2), int(c[1] * 0.8 + col[1] * 0.2), int(c[2] * 0.8 + col[2] * 0.2)))
# 얼음 위 흩어진 눈 덩이 자국 (작은 눈 조각)
for _ in range(60):
    wx, wy = R.uniform(ICX0, ICX1), R.uniform(ICY0, ICY1)
    if ice_shape(wx, wy) and ice_shape(wx + 3, wy + 2):
        gset(wx, wy, SNOW[0]); gset(wx + 1, wy, SNOW[2])
        if R.random() < 0.5: gset(wx, wy + 1, SNOW[3])
# 울타리 안쪽 눈 둑: 울타리 따라 1~2px 그늘 (안쪽에 쌓인 눈)
for wx in range(FX0, FX1 + 1):
    for k, c in ((1, SH1), (2, rgba(SNOW[4]))):
        gset(wx, FY0 + k, c)
for wy in range(FY0, FY1):
    gset(FX0 + 1, wy, SH1); gset(FX1 - 1, wy, SH1)
# 울타리 밖 아래쪽(담 앞) 눈 그늘
for wx in range(GX, 704):
    for k in range(3):
        if R.random() < 0.8 - k * 0.25:
            gset(wx, 1007 - k, SH1 if k == 0 else rgba(SNOW[5]))

# 3) 발자국 (오솔길 → 입구, 입구 → 진지, 구경석 앞)
def foot(wx, wy, dirx, diry, deep=False):
    c = SH2 if deep else SH1
    gset(wx, wy, c); gset(wx + 1, wy, c); gset(wx, wy + 1, rgba(SNOW[5])); gset(wx + 1, wy + 1, rgba(SNOW[6]))
def trail(pts, step=5, side=2, seed=0, deep=False):
    rr = random.Random(seed)
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        d = math.hypot(bx - ax, by - ay); n = int(d / step)
        ux, uy = (bx - ax) / d, (by - ay) / d
        for i in range(n):
            s = 1 if i % 2 else -1
            wx = ax + ux * i * step - uy * side * s + rr.uniform(-0.5, 0.5)
            wy = ay + uy * i * step + ux * side * s + rr.uniform(-0.5, 0.5)
            if not ice_shape(wx, wy):
                foot(wx, wy, ux, uy, deep)
trail([(520, 786), (522, 812), (524, 830), (470, 846), (410, 880), (392, 905)], seed=1)
trail([(528, 788), (530, 812), (528, 832), (586, 846), (640, 880), (656, 908)], seed=2)
trail([(380, 960), (400, 978), (432, 990), (470, 996)], seed=3)
trail([(668, 960), (650, 980), (618, 992), (580, 996)], seed=4)
trail([(560, 790), (600, 798), (640, 806), (676, 812)], seed=5)
trail([(498, 790), (470, 800), (430, 808), (396, 812)], seed=6)
trail([(694, 830), (698, 900), (700, 990)], seed=7, side=1)
# 진지 둘레 많이 밟힌 눈 (다져진 회청색)
for (cx, cy) in ((382, 912), (666, 912)):
    for _ in range(260):
        a = R.uniform(0, math.tau); r = R.uniform(4, 28)
        wx, wy = cx + math.cos(a) * r, cy + math.sin(a) * r * 1.6
        if FX0 + 3 < wx < FX1 - 3 and FY0 + 4 < wy < FY1 - 2 and not ice_shape(wx, wy):
            gset(wx, wy, rgba(SNOW[5]) if R.random() < 0.7 else SH1)
# 눈 더미 둘레 퍼 간 자국 (삽질 자국)
PILES = [(414, 852), (414, 972), (634, 852), (634, 972), (524, 911)]
for (cx, cy) in PILES:
    for _ in range(40):
        a = R.uniform(0, math.tau); r = R.uniform(10, 18)
        wx, wy = cx + math.cos(a) * r, cy + 2 + math.sin(a) * r * 0.5
        gset(wx, wy, SNOW[0]); gset(wx + 1, wy, SNOW[1])
G.save(f'{OUT}/ground.png')

# ═════════════ 울타리 ═════════════
# 나무 말뚝 + 가로대 두 줄 + 눈 얹힘. 가로 조각(위·아래)은 말뚝 사이 24px 단위로 잘라 깊이를 따로 준다
def post(im, x, top, bot, cap=True, tall=False):
    rect(im, x, top, x + 2, bot, W2); rect(im, x, top, x, bot, W3); rect(im, x + 2, top, x + 2, bot, W1)
    if cap:
        rect(im, x - 1, top - 2, x + 3, top - 1, SNOW[0] + (255,)); px(im, x + 1, top - 3, SNOW[1] + (255,))
def hfence(w, with_bunting=None):
    """가로 울타리 한 칸 묶음: 폭 w, 높이 18 (발 = 아래 줄)"""
    H = 18
    im = img(w + 4, H + 4)
    # 가로대
    for ry in (6, 12):
        rect(im, 0, ry, w + 3, ry + 1, W3); rect(im, 0, ry + 2, w + 3, ry + 2, W1)
        for x in range(0, w + 4):
            if R.random() < 0.85: px(im, x, ry - 1, SNOW[0] + (255,))
            if R.random() < 0.35: px(im, x, ry - 2, SNOW[2] + (255,))
    for x in range(1, w + 2, 12):
        post(im, x, 3, H + 1)
    return im
# 위·아래 울타리를 24px 칸으로
FENCE = []
def add_hrun(x0, x1, y, key):
    x = x0
    i = 0
    while x < x1:
        w = min(24, x1 - x)
        im = hfence(w)
        im = outline(im)
        k = f'{key}{i}'
        im.save(f'{OUT}/{k}.png')
        FENCE.append({'key': k, 'x': x - 2, 'y': y + 2, 'ox': 0, 'oy': 1, 'depth': y})
        x += w; i += 1
add_hrun(FX0, 510, FY0, 'fN_l'); add_hrun(538, FX1 + 1, FY0, 'fN_r'); add_hrun(FX0, FX1 + 1, FY1, 'fS')
# 세로 울타리 (말뚝 + 세로대), 12px 칸마다 깊이
def vseg(h):
    im = img(8, h + 8)
    rect(im, 3, 0, 4, h + 6, W3); rect(im, 5, 0, 5, h + 6, W1)
    for y in range(0, h + 6, 2):
        if R.random() < 0.6: px(im, 2, y, SNOW[0] + (255,))
    post(im, 2, 2, 12)
    return outline(im)
for side, x in (('fW', FX0), ('fE', FX1)):
    for i, y in enumerate(range(FY0 + 12, FY1, 12)):
        im = vseg(12); k = f'{side}{i}'; im.save(f'{OUT}/{k}.png')
        FENCE.append({'key': k, 'x': x, 'y': y + 2, 'ox': 0.5, 'oy': 1, 'depth': y})

# ═════════════ 모서리·입구 등불 기둥 ═════════════
def lamp_post(color):
    im = img(14, 38)
    rect(im, 6, 12, 8, 36, W2); rect(im, 6, 12, 6, 36, W3); rect(im, 8, 12, 8, 36, W1)
    rect(im, 4, 35, 10, 37, W1)
    # 등 (사각 등롱)
    rect(im, 3, 3, 11, 12, (60, 44, 40, 255)); rect(im, 4, 5, 10, 11, GOLD[2]); rect(im, 5, 6, 9, 10, GOLD[3])
    rect(im, 4, 8, 10, 8, GOLD[1])
    rect(im, 2, 2, 12, 3, (70, 50, 42, 255)); rect(im, 2, 0, 12, 1, SNOW[0] + (255,)); px(im, 7, 13, GOLD[0])
    # 팀 리본
    rect(im, 5, 14, 9, 16, color[1]); px(im, 5, 17, color[2]); px(im, 9, 17, color[0])
    return outline(im)
LAMPS = []
for nm, (x, y, col) in {'lpNW': (FX0, FY0, RED), 'lpSW': (FX0, FY1, RED), 'lpNE': (FX1, FY0, BLU), 'lpSE': (FX1, FY1, BLU), 'lpS1': (476, FY1, [WHT[0], WHT[1], WHT[2]]), 'lpS2': (572, FY1, [WHT[0], WHT[1], WHT[2]])}.items():
    lamp_post(col).save(f'{OUT}/{nm}.png'); LAMPS.append({'key': nm, 'x': x, 'y': y + 2, 'ox': 0.5, 'oy': 1, 'depth': y + 1, 'light': [x, y - 30]})

# ═════════════ 깃발 줄 (빨강·하양·파랑 삼각기) ═════════════
def bunting(w, sag, cols):
    im = img(w, sag + 12)
    pts = []
    for x in range(w):
        t = x / (w - 1)
        y = 1 + sag * 4 * t * (1 - t)
        pts.append(y); px(im, x, int(y), (70, 54, 50, 255))
    i = 0
    for x in range(3, w - 4, 7):
        c = cols[i % len(cols)]; i += 1
        y0 = int(pts[x]) + 1
        for r in range(6):
            for dx in range(-2 + r // 2, 3 - (r + 1) // 2):
                px(im, x + dx, y0 + r, c[1] if dx < 1 else c[2])
        px(im, x - 2, y0, c[0]); px(im, x + 2, y0, c[0])
    return im
BUNT = []
for k, (x0, x1, y) in {'bnNl': (FX0, 510, FY0), 'bnNr': (538, FX1, FY0), 'bnSl': (FX0, 524, FY1), 'bnSr': (524, FX1, FY1)}.items():
    cols = [RED, WHT, BLU] if not k.startswith('bnS') else [BLU, WHT, RED]
    bunting(x1 - x0, 7 if x1 - x0 < 200 else 9, cols).save(f'{OUT}/{k}.png')
    BUNT.append({'key': k, 'x': x0, 'y': y - 27, 'ox': 0, 'oy': 0, 'depth': y + 3})

# ═════════════ 입구 아치 + 간판 ═════════════
def font(sz, bold=True):
    p = os.path.join(HERE, '..', '..', 'assets', 'fonts', 'Galmuri11-Bold.ttf')
    return ImageFont.truetype(p, sz)
def text_mask(t, sz):
    f = font(sz)
    bb = f.getbbox(t)
    m = Image.new('L', (bb[2] - bb[0] + 2, bb[3] - bb[1] + 2), 0)
    d = ImageDraw.Draw(m); d.fontmode = '1'
    d.text((-bb[0] + 1, -bb[1] + 1), t, font=f, fill=255)
    return m
def arch():
    W, H = 64, 50
    im = img(W, H)
    # 기둥 둘 (통나무 + 눈)
    for x in (4, W - 9):
        rect(im, x, 14, x + 4, H - 1, W2); rect(im, x, 14, x, H - 1, W3); rect(im, x + 4, 14, x + 4, H - 1, W1)
        for y in range(18, H - 2, 6): rect(im, x + 1, y, x + 3, y, W1)
        rect(im, x - 1, H - 3, x + 5, H - 1, W1)
    # 간판 판
    rect(im, 1, 2, W - 2, 16, W1); rect(im, 2, 3, W - 3, 15, (238, 232, 220, 255))
    rect(im, 2, 3, 6, 15, RED[1]); rect(im, W - 7, 3, W - 3, 15, BLU[1])
    rect(im, 2, 3, 6, 3, RED[2]); rect(im, W - 7, 3, W - 3, 3, BLU[2])
    # 글씨
    m = text_mask('눈싸움장', 12)
    tx = (W - m.width) // 2; ty = 3 + (13 - m.height) // 2 + 1
    for y in range(m.height):
        for x in range(m.width):
            if m.getpixel((x, y)):
                px(im, tx + x, ty + y, (54, 40, 52, 255))
    # 눈 얹힘 + 고드름
    for x in range(0, W):
        if R.random() < 0.95: px(im, x, 1, SNOW[0] + (255,))
        if 2 < x < W - 3 and R.random() < 0.7: px(im, x, 0, SNOW[1] + (255,))
        if 3 < x < W - 4 and R.random() < 0.18:
            for k in range(R.randint(1, 3)): px(im, x, 17 + k, (200, 228, 244, 255))
    # 눈덩이 장식 (양 기둥 위)
    for cx in (6, W - 7):
        for dy in range(-3, 1):
            for dx in range(-3, 4):
                if dx * dx + dy * dy * 2 <= 9: px(im, cx + dx, 1 + dy, SNOW[0] + (255,))
    # 작은 등 둘 (간판 아래)
    for x in (12, W - 14):
        rect(im, x, 17, x + 2, 21, GOLD[2]); px(im, x + 1, 19, GOLD[3]); rect(im, x, 22, x + 2, 22, (60, 44, 40, 255))
    return outline(im)
arch().save(f'{OUT}/arch.png')
ARCH = {'key': 'arch', 'x': 524, 'y': FY0 + 3, 'ox': 0.5, 'oy': 1, 'depth': FY0 + 2}

# ═════════════ 줄 서기 게시판 ═════════════
def board():
    W, H = 40, 40
    im = img(W, H)
    for x in (5, W - 8):
        rect(im, x, 22, x + 2, H - 1, W2); rect(im, x + 2, 22, x + 2, H - 1, W1)
    rect(im, 1, 4, W - 2, 27, W1); rect(im, 2, 5, W - 3, 26, W3); rect(im, 3, 6, W - 4, 25, (204, 168, 116, 255))
    # 머리 띠: 빨강 | 파랑
    rect(im, 3, 6, W // 2 - 1, 10, RED[1]); rect(im, W // 2, 6, W - 4, 10, BLU[1])
    rect(im, 3, 6, W // 2 - 1, 6, RED[2]); rect(im, W // 2, 6, W - 4, 6, BLU[2])
    # 종이 줄: 양쪽 4칸 (이름 쓴 쪽지)
    for i in range(4):
        y = 12 + i * 3
        for (x0, c) in ((5, RED[2]), (W // 2 + 2, BLU[2])):
            filled = i < (3 if c == RED[2] else 2)
            rect(im, x0, y, x0 + 12, y + 1, (246, 242, 230, 255) if filled else (226, 210, 180, 255))
            if filled:
                px(im, x0, y, c); rect(im, x0 + 2, y, x0 + 2 + R.randint(5, 9), y, (110, 96, 90, 255))
    # 가운데 VS
    rect(im, W // 2 - 1, 11, W // 2, 24, W2)
    # 아래 압정 쪽지 (규칙)
    rect(im, 13, 22, 26, 25, (250, 250, 244, 255)); rect(im, 15, 23, 24, 23, (150, 140, 140, 255)); px(im, 19, 22, RED[1])
    # 지붕 + 눈
    rect(im, 0, 2, W - 1, 4, W2); rect(im, 0, 1, W - 1, 1, W3)
    for x in range(0, W):
        px(im, x, 0, SNOW[0] + (255,));
        if R.random() < 0.6: px(im, x, 1, SNOW[1] + (255,))
    # 아래에 걸린 눈 뭉치 바구니 (눈뭉치 3개)
    for (cx, cy) in ((W - 12, 34), (W - 9, 33), (W - 6, 34)):
        rect(im, cx - 1, cy - 1, cx + 1, cy + 1, SNOW[0] + (255,)); px(im, cx + 1, cy + 1, SH1)
    rect(im, W - 14, 35, W - 4, 38, W2); rect(im, W - 14, 35, W - 4, 35, W3)
    return outline(im)
board().save(f'{OUT}/board.png')
BOARD = {'key': 'board', 'x': 470, 'y': 814, 'ox': 0.5, 'oy': 1, 'depth': 814}

# ═════════════ 눈벽 (낮은 눈 벽돌 벽) ═════════════
def snow_wall(w=28, var=0):
    H = 17
    im = img(w + 2, H + 3)
    # 벽돌 두 줄 + 윗단 둥글게
    top = 5
    rect(im, 1, top, w, H, SNOW[2] + (255,))
    for y in range(top, H + 1):
        for x in range(1, w + 1):
            r = R.random()
            if r < 0.2: px(im, x, y, SNOW[1] + (255,))
            elif r < 0.3: px(im, x, y, SNOW[3] + (255,))
    # 벽돌 줄눈
    for row, y in enumerate((top + 5, top + 10)):
        rect(im, 1, y, w, y, SH1)
    for row, (y0, y1) in enumerate(((top, top + 4), (top + 6, top + 9), (top + 11, H))):
        off = 0 if row % 2 == 0 else 5
        for x in range(1 + off, w + 1, 10):
            rect(im, x, y0, x, y1, SH1)
    # 아래 그늘 (앞면 아래쪽)
    rect(im, 1, H - 1, w, H, SH2)
    # 윗단 눈 덮임 (둥근 볼록)
    for x in range(1, w + 1):
        bump = int(1.5 + 1.2 * math.sin(x * 0.7 + var))
        for k in range(bump + 1):
            px(im, x, top - k, SNOW[0] + (255,))
    if var == 1:  # 눈뭉치 쌓아 둔 벽
        for (cx, cy) in ((w - 6, 2), (w - 3, 2), (w - 4, 0)):
            rect(im, cx - 1, cy - 1, cx + 1, cy + 1, WHITE); px(im, cx + 1, cy + 1, SH1)
    if var == 2:  # 금 간 벽
        for (x, y) in ((8, 7), (9, 8), (9, 9), (10, 10), (11, 10), (12, 11)):
            px(im, x, y, SH3)
    if var == 3:  # 꽂힌 작은 깃발 (빨강)
        rect(im, 5, 0, 5, 6, W2); rect(im, 6, 0, 9, 2, RED[1]); px(im, 6, 0, RED[2])
    if var == 4:
        rect(im, w - 5, 0, w - 5, 6, W2); rect(im, w - 9, 0, w - 6, 2, BLU[1]); px(im, w - 6, 0, BLU[2])
    RAW_WALLS.append((im.copy(), w, var))  # 금 간 그림은 외곽선 전 그림에서 (맨 끝 wall_damage)
    return wall_finish(im, w)
RAW_WALLS = []
def wall_finish(im, w, H=17):
    im = outline(im, (92, 106, 130, 255))
    # 바닥 그림자 (아래 2줄 반투명)
    sh = img(w + 2, H + 3)
    for x in range(2, w + 1):
        px(sh, x, H + 1, (120, 140, 170, 90)); px(sh, x + 1, H + 2, (120, 140, 170, 50))
    sh.alpha_composite(im)
    return sh
WALLS = []
for i, (x, y, v) in enumerate([(452, 868, 3), (452, 954, 2), (596, 868, 4), (596, 954, 1), (524, 852, 0), (524, 970, 1)]):
    snow_wall(28, v).save(f'{OUT}/wall{i}.png')
    WALLS.append({'key': f'wall{i}', 'x': x, 'y': y + 3, 'ox': 0.5, 'oy': 1, 'depth': y, 'foot': [x - 14, y - 4, 28, 6]})

# ═════════════ 진지 (반원 눈 성벽 + 팀 깃발 + 현수막) ═════════════
def fort(col, flip):
    W, H = 30, 58
    im = img(W, H)
    # 깃대 + 큰 깃발
    fx = 8 if not flip else W - 9
    rect(im, fx, 4, fx + 1, H - 2, (90, 90, 100, 255)); px(im, fx, 4, (160, 160, 170, 255))
    rect(im, fx - 1, 1, fx + 2, 3, GOLD[2]); px(im, fx, 1, GOLD[3])
    d = 1 if not flip else -1
    for yy in range(12):
        L = 15 - abs(yy - 6) // 3
        for k in range(L):
            x = fx + 2 + k if d == 1 else fx - 1 - k
            wave = int(1.2 * math.sin(k * 0.6 + 1))
            c = col[1] if yy + wave < 9 else col[0]
            if yy + wave < 2: c = col[2]
            px(im, x, 5 + yy + wave, c)
    # 깃발 가운데 눈송이 무늬
    cx = fx + 9 * d if d == 1 else fx - 9
    for (dx, dy) in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (2, 2), (-2, -2), (2, -2), (-2, 2)):
        px(im, cx + dx, 11 + dy, WHITE)
    # 반원 눈 성벽 (적 쪽 — 빨강은 오른쪽, 파랑은 왼쪽에 벽)
    for y in range(32, H):
        for x in range(W):
            # 성벽 모양: 깃대 앞(적 쪽) 활 모양 벽
            ex = (W - 6) if not flip else 5
            ux = (x - (fx)) * (1 if not flip else -1)
            if 12 <= ux <= 20 and abs(y - 46) <= 12 - max(0, ux - 16) * 2:
                px(im, x, y, SNOW[2] + (255,))
    # 성벽 톱니 + 앞면 그늘 + 줄눈
    out = outline(im, (92, 106, 130, 255))
    return out
def fort_wall(flip):
    """진지 활 모양 눈 성벽 (세로로 긴 낮은 벽: 위·가운데·아래 셋)"""
    w, h = 12, 46
    im = img(w, h)
    for y in range(4, h - 2):
        t = (y - 4) / (h - 6)
        cx = 6 + (1 if not flip else -1) * int(-3 + 6 * math.sin(t * math.pi))
        for x in range(cx - 3, cx + 4):
            r = R.random()
            px(im, x, y, (SNOW[1] if r < 0.3 else SNOW[2] if r < 0.85 else SNOW[3]) + (255,))
        if y % 6 == 0:
            rect(im, cx - 3, y, cx + 3, y, SH1)
        px(im, cx - 3 if not flip else cx + 3, y, SH1)
        # 톱니
        if y % 8 < 4: px(im, cx, y - 1, SNOW[0] + (255,))
    im = outline(im, (92, 106, 130, 255))
    sh = img(w + 2, h + 2)
    for y in range(6, h):
        px(sh, w, y, (120, 140, 170, 70)); px(sh, w + 1, y + 1, (120, 140, 170, 40))
    sh.alpha_composite(im)
    return sh
def flag(col, flip):
    W, H = 22, 44
    im = img(W, H)
    fx = 3 if not flip else W - 5
    rect(im, fx, 4, fx + 1, H - 3, (96, 98, 112, 255)); rect(im, fx, 4, fx, H - 3, (150, 152, 166, 255))
    rect(im, fx - 1, 1, fx + 2, 3, GOLD[2]); px(im, fx, 1, GOLD[3])
    # 받침 눈무덤
    for y in range(H - 5, H):
        for x in range(fx - 4, fx + 6):
            if (x - fx - 0.5) ** 2 / 25 + (y - H + 1) ** 2 / 16 <= 1: px(im, x, y, SNOW[2] + (255,))
    d = 1 if not flip else -1
    for yy in range(12):
        L = 15 - abs(yy - 6) // 3
        for k in range(L):
            x = fx + 2 + k if d == 1 else fx - 1 - k
            wave = int(round(1.3 * math.sin(k * 0.55 + 0.5)))
            yv = 5 + yy + wave
            c = col[1]
            if yy < 2: c = col[2]
            elif yy > 9: c = col[0]
            px(im, x, yv, c)
    cx = fx + 2 + 6 if d == 1 else fx - 1 - 6
    for (dx, dy) in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (2, 2), (-2, -2), (2, -2), (-2, 2)):
        px(im, cx + dx, 11 + dy, WHITE)
    # 깃대에 매단 작은 등
    ly = 22
    rect(im, fx + (2 if d == 1 else -3), ly, fx + (4 if d == 1 else -1), ly + 4, GOLD[2]); px(im, fx + (3 if d == 1 else -2), ly + 2, GOLD[3])
    return outline(im)
def banner(col):
    """울타리에 거는 팀 현수막 (세로)"""
    W, H = 12, 26
    im = img(W, H)
    rect(im, 0, 0, W - 1, 1, W2)
    rect(im, 1, 2, W - 2, H - 5, col[1]); rect(im, 1, 2, 1, H - 5, col[2]); rect(im, W - 2, 2, W - 2, H - 5, col[0])
    for x in range(1, W - 1):
        if x % 3 != 1: rect(im, x, H - 5, x, H - 4, col[1])
    for (dx, dy) in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (2, 2), (-2, -2), (2, -2), (-2, 2), (0, 2), (0, -2), (2, 0), (-2, 0)):
        px(im, W // 2 + dx - 1, 11 + dy, WHITE)
    rect(im, 3, 18, W - 4, 18, GOLD[2])
    for x in range(0, W):
        px(im, x, 0, SNOW[0] + (255,))
    return outline(im)
def crate(col):
    """팀 눈뭉치 상자"""
    W, H = 16, 12
    im = img(W, H)
    rect(im, 0, 4, W - 1, H - 1, W2); rect(im, 0, 4, W - 1, 4, W3); rect(im, 0, 8, W - 1, 8, W1)
    rect(im, 2, 6, W - 3, 6, col[1])
    for (cx, cy) in ((3, 3), (6, 2), (9, 3), (12, 2), (5, 0), (10, 0)):
        rect(im, cx - 1, cy, cx + 1, cy + 2, WHITE); px(im, cx + 1, cy + 2, SH1)
    return outline(im)
BASES = []
for side, (fx, col, flip, wx) in {'R': (374, RED, False, 398), 'B': (674, BLU, True, 650)}.items():
    flag(col, flip).save(f'{OUT}/flag{side}.png')
    BASES.append({'key': f'flag{side}', 'x': fx, 'y': 913, 'ox': (3.5 / 22) if not flip else ((22 - 4.5) / 22), 'oy': 1, 'depth': 910, 'light': [fx + (4 if not flip else -3), 893]})
    fw = fort_wall(flip); fw.save(f'{OUT}/fort{side}.png')
    BASES.append({'key': f'fort{side}', 'x': wx, 'y': 935, 'ox': 0.5, 'oy': 1, 'depth': 932, 'foot': [wx - 4, 892, 8, 42]})
    banner(col).save(f'{OUT}/banner{side}.png')
    crate(col).save(f'{OUT}/crate{side}.png')
    cx = 384 if side == 'R' else 664
    BASES.append({'key': f'crate{side}', 'x': cx, 'y': 945, 'ox': 0.5, 'oy': 1, 'depth': 944, 'foot': [cx - 8, 940, 16, 5]})
# 현수막: 서쪽·동쪽 울타리에 둘씩
for side, x in (('R', FX0 + 2), ('B', FX1 - 1)):
    for y in (870, 950):
        BASES.append({'key': f'banner{side}', 'x': x, 'y': y, 'ox': 0.5, 'oy': 1, 'depth': y + 1})

# ═════════════ 눈 더미 (눈뭉치 퍼 오는 곳) ═════════════
def pile(var):
    W, H = 22, 14
    im = img(W, H)
    for y in range(H):
        for x in range(W):
            dx, dy = (x - 10.5) / 10.5, (y - 12) / 11
            if dx * dx + dy * dy <= 1 and y <= 12:
                shade = SNOW[0] if (x < 9 and y < 8) else SNOW[1] if x < 14 else SNOW[3]
                if y > 9: shade = SNOW[4]
                px(im, x, y, shade + (255,))
    # 퍼 간 홈
    for (x, y) in ((13, 6), (14, 6), (15, 7), (14, 7), (13, 7)):
        px(im, x, y, SH1)
    if var == 0:  # 꽂힌 삽
        rect(im, 16, 0, 16, 7, W3); rect(im, 15, 0, 17, 0, W2); rect(im, 15, 7, 17, 9, (150, 160, 176, 255))
    if var == 1:  # 앞에 뭉쳐 둔 눈뭉치
        for (cx, cy) in ((3, 11), (6, 12)):
            rect(im, cx - 1, cy - 1, cx + 1, cy + 1, WHITE); px(im, cx + 1, cy + 1, SH1)
    if var == 2:  # 양동이
        rect(im, 1, 8, 5, 12, RED[1]); rect(im, 1, 8, 5, 8, RED[2]); rect(im, 2, 7, 4, 7, WHITE)
    im = outline(im, (92, 106, 130, 255))
    sh = img(W + 2, H + 2)
    for x in range(2, W):
        px(sh, x, H, (120, 140, 170, 80)); px(sh, x + 1, H + 1, (120, 140, 170, 40))
    sh.alpha_composite(im)
    return sh
PILE = []
for i, ((x, y), v) in enumerate(zip(PILES, (0, 1, 1, 0, 2))):
    pile(v).save(f'{OUT}/pile{i}.png')
    PILE.append({'key': f'pile{i}', 'x': x, 'y': y + 3, 'ox': 0.5, 'oy': 1, 'depth': y, 'foot': [x - 9, y - 3, 18, 5]})

# ═════════════ 12/3 눈벽 부서짐 (맞은 만큼): 금 1단계(1번 맞음) · 금 2단계(2번 맞음) · 무너짐(3번) ═════════════
# 확인받은 그림을 건드리지 않게 따로 난수. 같은 캔버스 크기·원점 → 게임은 텍스처만 바꾼다
D = random.Random(1203)
CRK_D = (98, 118, 150, 255)
def crack_line(im, x, y, steps, dx):
    for _ in range(steps):
        if 0 <= x < im.width and 0 <= y < im.height and im.getpixel((x, y))[3] > 0:
            px(im, x, y, CRK_D)
            if 0 <= x + 1 < im.width and im.getpixel((x + 1, y))[3] > 0 and im.getpixel((x + 1, y))[:3] != CRK_D[:3]: px(im, x + 1, y, WHITE)
        y += 1; x += dx if D.random() < 0.55 else 0
def bite(im, cx, cy, r):
    for y in range(im.height):
        for x in range(im.width):
            if (x - cx) ** 2 + ((y - cy) * 1.3) ** 2 <= r * r: im.putpixel((x, y), (0, 0, 0, 0))
def chunk(im, cx, cy):
    rect(im, cx - 1, cy - 1, cx + 1, cy, SNOW[1] + (255,)); px(im, cx + 1, cy, SH1)
def wall_damage(raw, w, var, stage):
    im = raw.copy()
    if stage >= 1:  # 금 하나 + 윗단 눈 한 입
        crack_line(im, w // 2 + D.randint(-3, 3), 5, 8, D.choice([-1, 1]))
        bite(im, w // 2 + 6 if var != 4 else 8, 4, 2.2)
    if stage >= 2:  # 금 둘 더 + 모서리가 떨어져 나감 + 발치에 떨어진 조각
        crack_line(im, 5 + D.randint(0, 3), 6, 10, 1)
        crack_line(im, w - 6 - D.randint(0, 3), 7, 9, -1)
        bite(im, 1, 5, 4.2 if var != 3 else 3)
        bite(im, w + 1, 9, 3.6)
        for (cx, cy) in ((3, 16), (w - 2, 16), (w - 5, 17)):
            chunk(im, cx, cy)
    return wall_finish(im, w)
def wall_rubble(w, var):
    H = 17
    im = img(w + 2, H + 3)
    # 낮은 눈 더미 (벽 자리 그대로, 높이 4~5)
    for x in range(1, w + 1):
        t = (x - 0.5) / w
        top = H - int(3 + 1.6 * math.sin(t * math.pi) + D.uniform(-0.5, 0.7))
        for y in range(top, H + 1):
            r = D.random()
            c = SNOW[0] if y == top else SNOW[1] if r < 0.3 else SNOW[2] if r < 0.85 else SNOW[3]
            px(im, x, y, c + (255,))
        px(im, x, H, SH2); px(im, x, H - 1, SH1 if D.random() < 0.6 else SNOW[3] + (255,))
    # 무너진 벽돌 (줄눈 그늘 테두리 네모, 서로 기대어 쌓였다)
    def brick(bx, by, bw, bh=4):
        rect(im, bx, by, bx + bw - 1, by + bh - 1, SNOW[2] + (255,))
        rect(im, bx, by, bx + bw - 1, by, SNOW[0] + (255,))
        rect(im, bx, by + bh - 1, bx + bw - 1, by + bh - 1, SH2)
        rect(im, bx + bw - 1, by + 1, bx + bw - 1, by + bh - 1, SH1)
        rect(im, bx, by + 1, bx, by + bh - 2, SH1)
    for (bx, by, bw) in ((2, 11, 7), (20, 11, 7), (8, 9, 8), (15, 10, 6), (11, 6, 7), (5, 13, 5), (22, 14, 5)):
        brick(min(bx, w - bw), by, bw)
    # 흩어진 눈 조각
    for (cx, cy) in ((1, 16), (w, 16), (w // 2 + 6, 8)):
        chunk(im, cx, cy)
    if var == 3:  # 쓰러진 작은 깃발 (빨강)
        rect(im, 3, 9, 9, 9, W2); rect(im, 0, 8, 2, 10, RED[1]); px(im, 0, 8, RED[2])
    if var == 4:
        rect(im, w - 8, 9, w - 2, 9, W2); rect(im, w - 1, 8, w + 1, 10, BLU[1]); px(im, w + 1, 8, BLU[2])
    return wall_finish(im, w)
for i, (raw, w, var) in enumerate(RAW_WALLS):
    wall_damage(raw, w, var, 1).save(f'{OUT}/wall{i}c1.png')
    wall_damage(raw, w, var, 2).save(f'{OUT}/wall{i}c2.png')
    wall_rubble(w, var).save(f'{OUT}/wall{i}r.png')
    WALLS[i]['states'] = [f'wall{i}', f'wall{i}c1', f'wall{i}c2', f'wall{i}r']

# ═════════════ 밤 빛 (시안 그대로) ═════════════
# holes = 어둠 구멍 [x, y, 반지름, 세기] (game/world/Lighting), glows = 밤에만 켜는 가산 빛 [x, y, 가로 배율, 세로 배율, 세기] (fx-glow 64px)
HOLES, GLOWS = [], []
for d in LAMPS:
    lx, ly = d['light']
    HOLES.append([lx, ly + 8, 62, 0.9])
    GLOWS.append([lx, ly, 0.55, 0.55, 0.9]); GLOWS.append([lx, ly + 30, 1.4, 0.5, 0.35])
HOLES += [[440, 880, 70, 0.45], [608, 880, 70, 0.45], [440, 950, 70, 0.45], [608, 950, 70, 0.45], [524, 915, 80, 0.4]]  # 얼음판에 번진 등빛
HOLES += [[512, 798, 30, 0.7], [536, 798, 30, 0.7]]  # 아치 등
GLOWS += [[513, 799, 0.3, 0.3, 0.9], [535, 799, 0.3, 0.3, 0.9]]
for d in BASES:
    if 'light' in d:
        HOLES.append([d['light'][0], d['light'][1] + 4, 40, 0.8]); GLOWS.append([d['light'][0], d['light'][1], 0.35, 0.35, 0.9])
HOLES.append([470, 790, 26, 0.5])  # 게시판
for d in BUNT:  # 깃발 줄 작은 전구 (삼각기 사이)
    w = 168 if d['key'].startswith('bnS') else 154
    for x in range(6, w, 14):
        GLOWS.append([d['x'] + x, round(d['y'] + 3 + 7 * 4 * (x / w) * (1 - x / w), 1), 0.12, 0.12, 0.8])

manifest = {'holes': HOLES, 'glows': GLOWS, 'ground': {'key': 'ground', 'x': GX, 'y': GY}, 'fence': FENCE, 'lamps': LAMPS, 'bunting': BUNT, 'arch': ARCH, 'board': BOARD,
            'walls': WALLS, 'bases': BASES, 'piles': PILE}
pack.build('snow', OUT, manifest)
print('ok', OUT)
