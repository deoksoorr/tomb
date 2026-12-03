# 12/3 눈싸움장 그림 묶기 (판마다 같은 모양): 작은 그림 여럿 → 아틀라스 PNG 한 장 + Phaser 아틀라스 JSON, 바닥은 따로 PNG.
# 자리·원점·깊이·빛은 TS 데이터(game/arena/arenaArt<Skin>.ts)로 — 게임은 JSON을 따로 받지 않고 이 모듈을 import 한다.
import hashlib, json, os, shutil
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.normpath(os.path.join(HERE, '..', '..'))
PAD = 2  # 아틀라스 그림 사이 빈칸 (줌·소수 카메라 위치에서 옆 그림이 번지지 않게)
MAX_W = 512


def shelf_pack(items):
    """items: [(name, Image)] → ({name: (x, y)}, (W, H)). 키 큰 것부터 줄 채우기"""
    order = sorted(items, key=lambda t: (-t[1].height, -t[1].width, t[0]))
    pos, x, y, row_h, W = {}, PAD, PAD, 0, 0
    for name, im in order:
        if x + im.width + PAD > MAX_W:
            x, y, row_h = PAD, y + row_h + PAD, 0
        pos[name] = (x, y)
        x += im.width + PAD
        row_h = max(row_h, im.height)
        W = max(W, x)
    H = y + row_h + PAD
    pw = 1
    while pw < W: pw *= 2
    ph = 1
    while ph < H: ph *= 2
    return pos, (pw, ph)


def spr(d):
    o = {'f': d['key'], 'x': d['x'], 'y': d['y'], 'ox': round(d['ox'], 4), 'oy': d['oy'], 'depth': d['depth']}
    return o


def build(skin, work, M):
    out = os.path.join(WEB, 'public', 'game', 'arena', skin)
    os.makedirs(out, exist_ok=True)
    groups = ['fence', 'lamps', 'bunting', 'bases', 'walls', 'piles']
    names = set()
    for g in groups:
        for d in M[g]:
            names.add(d['key'])
            for st in d.get('states', []): names.add(st)
    names.add(M['arch']['key']); names.add(M['board']['key'])
    items = [(n, Image.open(os.path.join(work, n + '.png')).convert('RGBA')) for n in sorted(names)]
    pos, (W, H) = shelf_pack(items)
    atlas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    frames = {}
    for n, im in items:
        x, y = pos[n]
        atlas.alpha_composite(im, (x, y))
        frames[n] = {'frame': {'x': x, 'y': y, 'w': im.width, 'h': im.height}, 'rotated': False, 'trimmed': False,
                     'spriteSourceSize': {'x': 0, 'y': 0, 'w': im.width, 'h': im.height}, 'sourceSize': {'w': im.width, 'h': im.height}}
    atlas.save(os.path.join(out, 'atlas.png'), optimize=True)
    json.dump({'frames': frames, 'meta': {'image': 'atlas.png', 'format': 'RGBA8888', 'size': {'w': W, 'h': H}, 'scale': '1'}},
              open(os.path.join(out, 'atlas.json'), 'w'), separators=(',', ':'))
    Image.open(os.path.join(work, 'ground.png')).save(os.path.join(out, 'ground.png'), optimize=True)
    h = hashlib.sha1()
    for f in ('atlas.png', 'atlas.json', 'ground.png'):
        h.update(open(os.path.join(out, f), 'rb').read())
    ver = h.hexdigest()[:8]

    g = M['ground']
    gim = Image.open(os.path.join(work, 'ground.png'))
    data = {
        'skin': skin,
        'ver': ver,
        'ground': {'x': g['x'], 'y': g['y'], 'w': gim.width, 'h': gim.height},
        'fence': [spr(d) for d in M['fence']],
        'lamps': [spr(d) for d in M['lamps']],
        'bunting': [spr(d) for d in M['bunting']],
        'arch': spr(M['arch']),
        'board': spr(M['board']),
        'bases': [spr(d) for d in M['bases']],
        'walls': [{**spr(d), 'states': d['states'], 'foot': d['foot']} for d in M['walls']],
        'piles': [{**spr(d), 'foot': d['foot']} for d in M['piles']],
        'holes': M['holes'],
        'glows': M['glows'],
    }
    Skin = skin[0].upper() + skin[1:]
    ts = os.path.join(WEB, 'game', 'arena', f'arenaArt{Skin}.ts')
    body = json.dumps(data, ensure_ascii=False, separators=(', ', ': '))
    with open(ts, 'w', encoding='utf-8') as f:
        f.write('// 자동 생성 — 손으로 고치지 말 것. scripts/arena-art/art_%s.py → pack.py (그림: public/game/arena/%s/)\n' % (skin, skin))
        f.write('import type { ArenaArt } from "./arenaArt";\n\n')
        f.write('export const ARENA_ART_%s: ArenaArt = %s;\n' % (skin.upper(), body))
    print('packed', skin, 'atlas', W, 'x', H, len(items), 'frames, ver', ver)
