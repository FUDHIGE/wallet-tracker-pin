#!/usr/bin/env python3
"""把一张 LOGO 图片转成插件需要的图标：icon16/32/48/128.png 和 logo.png。
用法：python3 tools/make-icons.py 你的图片.png
- 自动裁掉四周的白边 / 透明边，白底变透明
- 放到正方形画布中间，留一点边距
- 像素风图片用「最近邻」缩放，保持边缘清晰；16px 小图用平滑缩放，避免细节糊成一团
"""
import sys
from pathlib import Path
from PIL import Image

src = Path(sys.argv[1]).expanduser()
out = Path(__file__).resolve().parent.parent
im = Image.open(src).convert('RGBA')

# 接近白色的像素变透明（原图是白底）
px = im.load()
w, h = im.size
for y in range(h):
    for x in range(w):
        r, g, b, a = px[x, y]
        if (a and r > 235 and g > 235 and b > 235) or a <= 40:   # 白底、半透明噪点都当背景
            px[x, y] = (0, 0, 0, 0)

bbox = im.getbbox()
if bbox:
    im = im.crop(bbox)
w, h = im.size
side = int(max(w, h) * 1.08)
canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
canvas.paste(im, ((side - w) // 2, (side - h) // 2), im)

# 小尺寸（工具栏 16/32、扩展页 48）只截眼睛 + 眉骨，去掉左边鼻子、右边背、下面水纹，让眼睛占满
cw, ch = im.size
eye = im.crop((int(cw * 0.23), 0, int(cw * 0.86), int(ch * 0.83)))
ew, eh = eye.size
es = int(max(ew, eh) * 1.04)
small = Image.new('RGBA', (es, es), (0, 0, 0, 0))
small.paste(eye, ((es - ew) // 2, (es - eh) // 2), eye)

for s in (16, 32, 48, 128):
    base = small if s <= 48 else canvas
    method = Image.LANCZOS if s <= 32 else Image.NEAREST
    base.resize((s, s), method).save(out / f'icon{s}.png')
# 设置界面左上角用横版原图（高 128，宽按比例）
im.resize((round(w * 128 / h), 128), Image.NEAREST).save(out / 'logo.png')
print('已生成：icon16/32/48/128.png、logo.png →', out)
