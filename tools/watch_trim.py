"""Trim sheet for the patrol fleet (assets/flight/watch/trim.webp).

Upper half: R = shade (grooves, soot), G = marking ink, B = edge wear.
Lower half: tangent-space normals from the same height field.
Eight square cells in the first two rows, four 2:1 cells in the next two.
Run: python tools/watch_trim.py
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SIZE, CELL, SS = 1024, 256, 2
rng = np.random.default_rng(6317)


def fbm(w, h, octaves, seed):
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp = 1.0
    for n in octaves:
        g = r.random((max(2, h // n + 2), max(2, w // n + 2))).astype(np.float32)
        out += amp * np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC))
        amp *= .56
    out -= out.min()
    return out / out.max()


class Cell:
    """Height, ink and wear are drawn at twice the size and filtered down."""

    def __init__(self, w, h):
        self.w, self.h = w * SS, h * SS
        self.height = Image.new('F', (self.w, self.h), 0)
        self.ink = Image.new('L', (self.w, self.h), 0)
        self.shade = Image.new('L', (self.w, self.h), 255)
        self.metal = Image.new('L', (self.w, self.h), 0)

    def px(self, box):
        return [box[0] * self.w, box[1] * self.h, box[2] * self.w, box[3] * self.h]

    def raise_(self, box, z, soft=1.4, corner=0):
        m = Image.new('L', (self.w, self.h), 0)
        d = ImageDraw.Draw(m)
        b = self.px(box)
        if corner:
            c = corner * self.h
            x0, y0, x1, y1 = b
            d.polygon([(x0 + c, y0), (x1, y0), (x1, y1 - c), (x1 - c, y1), (x0, y1), (x0, y0 + c)], fill=255)
        else:
            d.rectangle(b, fill=255)
        m = m.filter(ImageFilter.GaussianBlur(soft * SS))
        a = np.asarray(self.height) + np.asarray(m, np.float32) / 255 * z
        self.height = Image.fromarray(a.astype(np.float32))
        return self

    def line(self, pts, width=2.2, z=-1.6, dark=.52):
        m = Image.new('L', (self.w, self.h), 0)
        ImageDraw.Draw(m).line([(x * self.w, y * self.h) for x, y in pts], fill=255, width=round(width * SS), joint='curve')
        m = m.filter(ImageFilter.GaussianBlur(.55 * SS))
        k = np.asarray(m, np.float32) / 255
        self.height = Image.fromarray((np.asarray(self.height) + k * z).astype(np.float32))
        s = np.asarray(self.shade, np.float32) * (1 - k * dark)
        self.shade = Image.fromarray(s.clip(0, 255).astype(np.uint8))
        return self

    def frame(self, inset=.055, **kw):
        a, b, c, d = inset * self.h / self.w, inset, 1 - inset * self.h / self.w, 1 - inset
        k = .10 * self.h / self.w
        return self.line([(a + k, b), (c, b), (c, d - .10), (c - k, d), (a, d), (a, b + .10), (a + k, b)], **kw)

    def bolt(self, x, y, r=.021):
        rx, ry = r * self.h / self.w, r
        for scale, z in ((1.5, -1.0), (1.0, 2.0), (.38, -1.2)):
            m = Image.new('L', (self.w, self.h), 0)
            ImageDraw.Draw(m).ellipse(self.px((x - rx * scale, y - ry * scale, x + rx * scale, y + ry * scale)), fill=255)
            m = m.filter(ImageFilter.GaussianBlur(.5 * SS))
            self.height = Image.fromarray((np.asarray(self.height) + np.asarray(m, np.float32) / 255 * z).astype(np.float32))
        d = ImageDraw.Draw(self.metal)
        d.ellipse(self.px((x - rx, y - ry, x + rx, y + ry)), fill=190)
        return self

    def dark(self, box, level):
        m = Image.new('L', (self.w, self.h), 0)
        ImageDraw.Draw(m).rectangle(self.px(box), fill=255)
        k = np.asarray(m.filter(ImageFilter.GaussianBlur(.8 * SS)), np.float32) / 255
        self.shade = Image.fromarray((np.asarray(self.shade, np.float32) * (1 - k * (1 - level))).astype(np.uint8))
        return self

    def louvre(self, box, count, vertical=False):
        x0, y0, x1, y1 = box
        self.raise_(box, -3.4, .8).dark(box, .52)
        for i in range(count):
            a, b = (i + .18) / count, (i + .74) / count
            r = (x0 + (x1 - x0) * a, y0 + .012, x0 + (x1 - x0) * b, y1 - .012) if vertical else \
                (x0 + .012, y0 + (y1 - y0) * a, x1 - .012, y0 + (y1 - y0) * b)
            self.raise_(r, 3.0, 1.5)
            m = Image.new('L', (self.w, self.h), 0)
            ImageDraw.Draw(m).rectangle(self.px(r), fill=150)
            s = np.asarray(self.shade, np.float32) + np.asarray(m, np.float32) * .55
            self.shade = Image.fromarray(s.clip(0, 255).astype(np.uint8))
        return self

    def stripes(self, box, count=6, slant=.10):
        x0, y0, x1, y1 = box
        m = Image.new('L', (self.w, self.h), 0)
        d = ImageDraw.Draw(m)
        w = (x1 - x0) / count
        for i in range(-2, count + 2):
            x = x0 + i * w
            d.polygon([(self.w * a, self.h * b) for a, b in
                       ((x + slant, y0), (x + slant + w * .52, y0), (x + w * .52, y1), (x, y1))], fill=255)
        clip = Image.new('L', m.size, 0)
        ImageDraw.Draw(clip).rectangle(self.px(box), fill=255)
        self.ink.paste(m, (0, 0), Image.fromarray(np.minimum(np.asarray(m), np.asarray(clip))))
        return self

    def band(self, box):
        ImageDraw.Draw(self.ink).rectangle(self.px(box), fill=255)
        return self

    def text(self, at, value, size, weight=True):
        for face in ('bahnschrift.ttf', 'arialbd.ttf', 'arial.ttf'):
            try:
                font = ImageFont.truetype(face, round(size * self.h))
                break
            except OSError:
                font = ImageFont.load_default()
        ImageDraw.Draw(self.ink).text((at[0] * self.w, at[1] * self.h), value, font=font, fill=255)
        return self

    def render(self, seed, relief=1.0, grime=1.0):
        w, h = self.w // SS, self.h // SS
        down = lambda im: np.asarray(im.resize((w, h), Image.BOX), np.float32)
        height, ink, shade, metal = down(self.height), down(self.ink) / 255, down(self.shade) / 255, down(self.metal) / 255
        dirt = fbm(w, h, (96, 44, 19, 8), seed)
        streak = fbm(w, h * 6, (60, 27, 11), seed + 9)[::6][:h]
        fine = fbm(w, h, (7, 4, 3), seed + 4)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        edge = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
        # Paint first fails at rims and raised edges. Chips are broad flakes, never single-pixel salt.
        gy, gx = np.gradient(height)
        ridge = np.clip((np.abs(gx) + np.abs(gy)) * .55, 0, 1)
        border = np.clip(1 - edge / 9., 0, 1)
        chips = np.clip((border * .72 + ridge * .40) + (dirt - .60) * 1.25 + (fine - .5) * .34 - .30, 0, 1)
        chips = np.clip(chips * 2.3, 0, 1)
        shade = shade * (1 - grime * (.20 * dirt + .10 * streak * np.linspace(.2, 1, h)[:, None]))
        shade *= 1 - .18 * np.clip(1 - edge / 3., 0, 1)
        wear = np.clip(np.maximum(chips * .86, metal), 0, 1)
        ink *= np.clip(1.15 - chips * 1.2 - (fine > .73) * .2, 0, 1)
        z = height + (fine - .5) * .16 * relief
        nx = (np.roll(z, 1, 1) - np.roll(z, -1, 1)) * .31 * relief
        ny = (np.roll(z, -1, 0) - np.roll(z, 1, 0)) * .31 * relief
        nx[:, [0, -1]] = 0
        ny[[0, -1]] = 0
        inv = 1 / np.sqrt(nx * nx + ny * ny + 1)
        top = np.stack([shade, ink, wear], -1)
        low = np.stack([nx * inv, ny * inv, inv], -1) * .5 + .5
        return top, low


def square(kind):
    c = Cell(CELL, CELL)
    if kind == 0:      # plain cover plate
        c.frame().line([(.055, .68), (.42, .68), (.50, .60), (.945, .60)], 1.7)
        c.bolt(.13, .145).bolt(.87, .855)
    elif kind == 1:    # service hatch
        c.frame().raise_((.26, .24, .74, .66), 1.7, 1.2, .07).line([(.26, .24), (.74, .24), (.74, .66), (.26, .66), (.26, .24)], 1.5)
        for x, y in ((.13, .13), (.87, .13), (.13, .87), (.87, .87), (.33, .31), (.67, .59)):
            c.bolt(x, y, .017)
        c.band((.30, .74, .52, .762)).band((.30, .785, .44, .800))
    elif kind == 2:    # grille
        c.frame().louvre((.17, .20, .83, .80), 6)
        c.bolt(.09, .5, .016).bolt(.91, .5, .016)
    elif kind == 3:    # machinery, no paint
        c.raise_((.08, .10, .42, .52), 3.4, 1.1).raise_((.50, .07, .93, .30), 2.4, 1.)
        c.raise_((.50, .38, .69, .93), 4., 1.2).raise_((.77, .38, .93, .72), 2.9, 1.)
        c.raise_((.08, .60, .42, .93), 2.4, 1.).line([(.46, .05), (.46, .95)], 4, -3.2, .7)
        c.line([(.05, .56), (.45, .56)], 3, -2.4, .6).line([(.73, .34), (.73, .95)], 3, -2.4, .6)
        c.bolt(.16, .19).bolt(.34, .43).bolt(.60, .48, .03).bolt(.60, .82, .03).bolt(.85, .55, .04)
        for i in range(4):
            c.raise_((.13, .66 + i * .062, .37, .688 + i * .062), 1.7, .8)
    elif kind == 4:    # bellows / tread
        for i in range(8):
            c.raise_((0, (i + .15) / 8, 1, (i + .66) / 8), 4.2, 2.4).dark((0, (i + .74) / 8, 1, (i + 1.06) / 8), .42)
    elif kind == 5:    # bore / fan rings
        d = np.hypot(*(np.mgrid[0:c.h, 0:c.w] / c.h - .5))
        c.height = Image.fromarray((np.sin(d * 58) * 1.4 - d * 5).astype(np.float32))
        c.shade = Image.fromarray(((.55 + .45 * np.clip(d * 2, 0, 1)) * 255).astype(np.uint8))
    elif kind == 6:    # clean enamel, only rim wear
        pass
    else:              # stencilled number plate
        c.frame().text((.16, .19), '07', .42).band((.17, .70, .80, .735)).band((.17, .765, .52, .782))
        c.bolt(.87, .13, .017).bolt(.13, .87, .017)
    return c.render(20 + kind, 1.05 if kind == 3 else .9, .55 if kind == 6 else 1)


def wide(kind):
    c = Cell(CELL * 2, CELL)
    if kind == 0:      # long split panel
        c.frame().line([(.36, .055), (.36, .50), (.42, .62), (.42, .945)], 1.8).line([(.42, .62), (.97, .62)], 1.5)
        for x, y in ((.055, .14), (.945, .14), (.055, .86), (.945, .86), (.70, .78)):
            c.bolt(x, y, .021)
        c.raise_((.50, .20, .86, .46), 1.6, 1.2, .08)
    elif kind == 1:    # hazard edge with a split
        c.frame().stripes((.06, .66, .94, .86), 9, .035).line([(.03, .60), (.97, .60)], 1.6)
        c.raise_((.10, .17, .44, .45), 1.6, 1.1).bolt(.55, .30, .02).bolt(.90, .30, .02)
        c.band((.60, .22, .82, .25)).band((.60, .29, .74, .315))
    elif kind == 2:    # long vent
        c.frame().louvre((.09, .24, .62, .76), 9, True).bolt(.69, .24, .02).bolt(.69, .76, .02)
        c.raise_((.75, .26, .92, .74), 1.8, 1.2, .07)
    else:              # band of role colour
        c.frame().band((.0, .30, .74, .66)).line([(.74, .06), (.74, .94)], 1.8)
        c.text((.79, .33), 'HX', .28).bolt(.055, .14, .02).bolt(.055, .86, .02)
    return c.render(40 + kind, .9)


def main():
    top = np.zeros((SIZE, SIZE, 3), np.float32)
    low = np.zeros_like(top)
    low[:] = (.5, .5, 1)
    for i in range(8):
        a, b = square(i)
        y, x = i // 4 * CELL, i % 4 * CELL
        top[y:y + CELL, x:x + CELL], low[y:y + CELL, x:x + CELL] = a, b
    for i in range(4):
        a, b = wide(i)
        y, x = (2 + i // 2) * CELL, i % 2 * CELL * 2
        top[y:y + CELL, x:x + 2 * CELL], low[y:y + CELL, x:x + 2 * CELL] = a, b
    sheet = np.concatenate([top, low]).clip(0, 1)
    out = ROOT / 'assets/flight/watch/trim.webp'
    Image.fromarray((sheet * 255 + .5).astype(np.uint8)).save(out, quality=88, method=6)
    print(out, out.stat().st_size)


if __name__ == '__main__':
    main()
