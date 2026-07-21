# -*- coding: utf-8 -*-
"""Generate the social-share card used by og:image / twitter:image.

    py tools/make_og_image.py   ->  assets/og-image.png  (1200x630)

Run it again after changing the wording. Needs Pillow and any CJK-capable
font (it searches a few common ones and falls back to the default font).
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'og-image.png')
W, H = 1200, 630

NAVY = (31, 78, 121)
NAVY_DK = (20, 52, 82)
WHITE = (255, 255, 255)
MUTED = (176, 201, 226)
GOLD = (240, 180, 41)

CJK_FONTS = [
    r'C:\Windows\Fonts\msjh.ttc',      # Microsoft JhengHei
    r'C:\Windows\Fonts\msyh.ttc',      # Microsoft YaHei
    r'C:\Windows\Fonts\simhei.ttf',
    '/System/Library/Fonts/PingFang.ttc',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
]
LATIN_FONTS = [
    r'C:\Windows\Fonts\segoeuib.ttf',
    r'C:\Windows\Fonts\arialbd.ttf',
    '/System/Library/Fonts/Helvetica.ttc',
]


def font(paths, size):
    for p in paths:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    img = Image.new('RGB', (W, H), NAVY)
    d = ImageDraw.Draw(img)

    # subtle vertical shade + a gold accent bar
    for y in range(H):
        k = y / float(H)
        d.line([(0, y), (W, y)],
               fill=(int(NAVY[0] + (NAVY_DK[0] - NAVY[0]) * k),
                     int(NAVY[1] + (NAVY_DK[1] - NAVY[1]) * k),
                     int(NAVY[2] + (NAVY_DK[2] - NAVY[2]) * k)))
    d.rectangle([0, 0, 14, H], fill=GOLD)

    f_zh = font(CJK_FONTS, 82)
    f_en = font(LATIN_FONTS, 46)
    f_tag = font(CJK_FONTS, 31)
    f_small = font(LATIN_FONTS, 26)

    x = 86
    d.text((x, 132), '頒獎典禮系統', font=f_zh, fill=WHITE)
    d.text((x, 240), 'Prize-Giving Console', font=f_en, fill=GOLD)

    for i, line in enumerate([
        '匯入名單 · 挑選上台代表 · 編排座位與拍照',
        '典禮當日七個崗位即時同步',
        '免費開源 · 單機離線或雲端部署',
    ]):
        d.text((x, 330 + i * 46), line, font=f_tag, fill=MUTED)

    d.text((x, 520), 'github.com/MrLamAi/prize-giving-console',
           font=f_small, fill=MUTED)
    d.text((x, 556), 'MIT licensed  ·  free and open source', font=f_small, fill=(120, 150, 182))

    img.save(OUT, 'PNG', optimize=True)
    print('Wrote', OUT, img.size)


if __name__ == '__main__':
    main()
