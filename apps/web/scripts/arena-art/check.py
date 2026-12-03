# 12/3 눈싸움장 그림 자리 검사 (시안 때 쓴 것 — 게임 쪽 같은 검사는 game/arena/arenaLayout.test.ts가 진짜 충돌 데이터로 한다)
# 실행: python3 apps/web/scripts/arena-art/check.py [skin]  (생성된 game/arena/arenaArt<Skin>.ts를 읽는다)
import json, itertools, os, sys
SKIN = sys.argv[1] if len(sys.argv) > 1 else 'snow'
TS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'arena', 'arenaArt%s.ts' % (SKIN[0].upper() + SKIN[1:]))
src = open(TS, encoding='utf-8').read()
M = json.loads(src[src.index('= ') + 2:src.rindex(';')])
obs = []
for g in ('walls', 'piles', 'bases'):
    for d in M[g]:
        if 'foot' in d: obs.append((d['f'], *d['foot']))
obs.append(('flagR', 372, 909, 6, 4)); obs.append(('flagB', 672, 909, 6, 4))
FX0, FY0, FX1, FY1 = 356, 822, 692, 1000
fence = [('fN_l', FX0, FY0 - 3, 510 - FX0, 5), ('fN_r', 538, FY0 - 3, FX1 - 538, 5), ('fS', FX0, FY1 - 3, FX1 - FX0, 5), ('fW', FX0 - 2, FY0, 4, FY1 - FY0), ('fE', FX1 - 2, FY0, 4, FY1 - FY0)]
outside = [('board', 452, 809, 36, 5), ('arch-postL', 494, 818, 6, 5), ('arch-postR', 549, 818, 6, 5), ('benchW', 397, 797, 46, 6), ('benchE', 625, 797, 46, 6), ('bench584(기존)', 561, 797, 46, 6),
           ('collector(기존)', 330, 795, 40, 18), ('bush381(기존)', 376, 799, 10, 5), ('ginkgo(기존)', 366, 790, 8, 5), ('deadTree(기존)', 334, 846, 8, 5), ('zooFence(기존)', 302, 784, 4, 224),
           ('rinkW(새)', 716, 816, 6, 180), ('lamps', 0, 0, 0, 0)]
def gap(a, b):
    _, ax, ay, aw, ah = a; _, bx, by, bw, bh = b
    dx = max(bx - (ax + aw), ax - (bx + bw), 0); dy = max(by - (ay + ah), ay - (by + bh), 0)
    return max(dx, dy) if (dx == 0 or dy == 0) else (dx * dx + dy * dy) ** 0.5
bad = []
allo = obs + fence + outside[:-1]
for a, b in itertools.combinations(allo, 2):
    g = gap(a, b)
    if g == 0 and not (a[0].startswith('f') and b[0].startswith('f')) and not ({a[0], b[0]} & {'fW', 'fE'} and ('banner' in a[0] + b[0])):
        bad.append(('겹침', a[0], b[0]))
    elif 0 < g < 14 and not (a[0].startswith('f') or b[0].startswith('f')):
        bad.append(('좁음 %.0fpx' % g, a[0], b[0]))
print('장애물', len(obs), '겹침/좁음', bad)
# 걷기 연결: 4px 칸, 캐릭터 발 반지름 5
C = 4; R = 5
W, H = (FX1 - FX0) // C, (FY1 - FY0) // C
blk = set()
for i in range(W):
    for j in range(H):
        x, y = FX0 + i * C + 2, FY0 + j * C + 2
        if x < FX0 + 2 + R or x > FX1 - 2 - R or y < FY0 + 2 + R or y > FY1 - 2 - R: blk.add((i, j)); continue
        for (_, ox, oy, ow, oh) in obs:
            if ox - R <= x <= ox + ow + R and oy - R <= y <= oy + oh + R: blk.add((i, j)); break
start = ((524 - FX0) // C, (FY0 + 10 - FY0) // C)
seen = {start}; st = [start]
while st:
    c = st.pop()
    for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        n = (c[0] + d[0], c[1] + d[1])
        if 0 <= n[0] < W and 0 <= n[1] < H and n not in blk and n not in seen: seen.add(n); st.append(n)
free = W * H - len(blk)
print('입구에서 닿는 칸 %d / 빈 칸 %d' % (len(seen), free))
for nm, (x, y) in {'빨강 진지 뒤': (366, 912), '파랑 진지 뒤': (682, 912), '가운데 더미 옆': (524, 925), '남쪽 끝': (524, 990)}.items():
    c = ((x - FX0) // C, (y - FY0) // C); print(nm, c in seen)
print('경기장 %dx%d px = %.1fx%.1f 타일, 넓이 %d' % (FX1 - FX0, FY1 - FY0, (FX1 - FX0) / 16, (FY1 - FY0) / 16, (FX1 - FX0) * (FY1 - FY0)))
