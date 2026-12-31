"""Makes the tab logo of each portal: the BALSONS mark on the portal's own colour. Run it again after a change of icons/icon-512.png or of a portal colour:
python3 tools/tab-icons.py (needs Pillow and numpy). The mark is white with its red part, because the teal of the logo cannot be seen on the darker colours."""
import re
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
COLOURS = re.findall(r'\[data-portal="(\w+)"\] \{ --c-900: (#\w{6})', (ROOT / 'balsons-ent-suite.css').read_text())
WHITE, RED = (255, 255, 255), (232, 69, 69)

a = np.asarray(Image.open(ROOT / 'icons/icon-512.png').convert('RGB')).astype(float)
r, g = a[..., 0], a[..., 1]
red = r > g + 3
ink = np.where(red, (255 - g) / (255 - g[red].min()), (255 - r) / (255 - r.min())).clip(0, 1)      # how much of each point the mark covers
ink[ink < .03] = 0
ys, xs = np.where(ink > .5)
box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


def icon(size, colour, margin, corner):
    s = size * 8
    w = round(s * (1 - 2 * margin))
    h = round(w * (box[3] - box[1]) / (box[2] - box[0]))
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle((0, 0, s - 1, s - 1), int(s * corner), fill=colour)
    for part, tone in ((~red, WHITE), (red, RED)):
        mask = Image.fromarray((ink * part * 255).astype('uint8')).crop(box).resize((w, h), Image.LANCZOS)
        im.paste(Image.new('RGBA', (w, h), tone + (255,)), ((s - w) // 2, (s - h) // 2), mask)
    return im.resize((size, size), Image.BOX)


for seat, colour in COLOURS:
    for size, margin in ((16, .03), (32, .05), (48, .06)):
        icon(size, colour, margin, .19).save(ROOT / f'icons/tab-{seat}-{size}.png', optimize=True)
    icon(192, colour, .12, 0).convert('RGB').save(ROOT / f'icons/touch-{seat}.png', optimize=True)      # for a phone's home screen; the phone cuts the corners itself
print(len(COLOURS), 'portals:', ', '.join(s + ' ' + c for s, c in COLOURS))
