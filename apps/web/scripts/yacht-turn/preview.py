# 굽은 .bin 미리보기 (확인용): python3 preview.py modern1 out.png [hull accent]
import json, struct, sys, zlib, os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vox import cloth, woodTone, rgb  # noqa
from boats import DYE  # noqa

BULB = [0xff5a4a, 0x5ad86a, 0xffd04a, 0x5ab4ff]


def load(key):
    raw = zlib.decompress(open(os.path.join(HERE, "..", "..", "public", "yacht-turn", f"{key}.bin"), "rb").read())
    n = struct.unpack("<I", raw[:4])[0]
    head = json.loads(raw[4:4 + n])
    off = 4 + n
    off += off % 2
    for v in head["views"]:
        sz = v["w"] * v["h"]
        arrs = []
        for t in ("u16", "u16", "u16", "u16", "u8"):
            nb = sz * (2 if t == "u16" else 1)
            arrs.append(np.frombuffer(raw[off:off + nb], dtype="<u2" if t == "u16" else np.uint8).reshape(v["h"], v["w"]))
            off += nb
            off += off % 2
        v["b0"], v["b1"], v["l0"], v["l1"], v["sl"] = arrs
    return head


def palette(head, hull=None, accent=None):
    d = head["design"]
    h0, a0 = DYE[d]
    hc = hull if hull is not None else h0
    ac = accent if accent is not None else a0
    tones = (woodTone(hc) if d == "runabout" else cloth(hc)) + cloth(ac)
    tones = [rgb(t) for t in tones]
    out = [(0, 0, 0, 0)]
    for row in head["pal"]:
        a, r, g, b = row[:4]
        for i in range(4, len(row), 2):
            k, w = row[i], row[i + 1]
            r += w * tones[k][0]; g += w * tones[k][1]; b += w * tones[k][2]
        out.append((max(0, min(255, round(r))), max(0, min(255, round(g))), max(0, min(255, round(b))), a))
    return np.array(out, np.uint8)


def view_img(v, P, which="b0", xmas=False):
    im = P[v[which]]
    if xmas:
        im = im.copy()
        for (x, y, k) in v["bulbs"]:
            if 0 <= x < v["w"] and 0 <= y < v["h"]:
                im[y, x] = (*rgb(BULB[k]), 255)
    return Image.fromarray(im, "RGBA")


if __name__ == "__main__":
    key = sys.argv[1]
    out = sys.argv[2]
    hull = int(sys.argv[3], 16) if len(sys.argv) > 3 else None
    acc = int(sys.argv[4], 16) if len(sys.argv) > 4 else None
    head = load(key)
    P = palette(head, hull, acc)
    rows = []
    for which, xmas, bg in (("b0", False, (70, 140, 190, 255)), ("b1", True, (60, 110, 160, 255)), ("l0", False, (16, 22, 40, 255))):
        ims = [view_img(v, P, which, xmas) for v in head["views"]]
        W = sum(i.width for i in ims) + 8 * len(ims)
        H = max(i.height for i in ims)
        row = Image.new("RGBA", (W, H), bg)
        x = 0
        for i in ims:
            row.alpha_composite(i, (x, H - i.height))
            x += i.width + 8
        rows.append(row)
    W = max(r.width for r in rows); H = sum(r.height for r in rows) + 8 * len(rows)
    sheet = Image.new("RGBA", (W, H), (20, 20, 30, 255))
    y = 0
    for r in rows:
        sheet.alpha_composite(r, (0, y)); y += r.height + 8
    sheet = sheet.resize((sheet.width * 2, sheet.height * 2), Image.NEAREST)
    sheet.save(out)
    print(out, sheet.size)
