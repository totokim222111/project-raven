"""Trim sheet for the patrol fleet (assets/flight/watch/trim.webp).

Upper half: R = shade (grooves, soot), G = marking ink, B = failed paint: rust bloom up to .46, bare steel above.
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


def soft(a, r):
    """Gaussian blur of a float field. Pillow only blurs whole numbers."""
    n = max(1, int(np.ceil(r * 2.6)))
    k = np.exp(-.5 * (np.arange(-n, n + 1) / r) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        pad = [(n, n) if i == axis else (0, 0) for i in (0, 1)]
        a = np.apply_along_axis(np.convolve, axis, np.pad(a, pad, 'edge'), k, 'valid')
    return a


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

    def ring(self, x, y, r):
        """Harbour service mark: a jib crane over water inside a broken ring."""
        d, h = ImageDraw.Draw(self.ink), self.h
        at = lambda px, py: (x * self.w + px * r * h, y * h + py * r * h)
        box = [*at(-1, -1), *at(1, 1)]
        for a in range(0, 360, 60):
            d.arc(box, a + 5, a + 55, fill=255, width=max(2, round(.13 * r * h)))
        thick = max(2, round(.13 * r * h))
        d.line([at(-.34, .28), at(-.22, -.18), at(.48, -.52)], fill=255, width=thick, joint='curve')
        d.line([at(-.22, -.18), at(-.52, .02)], fill=255, width=thick)
        d.line([at(.48, -.52), at(.48, .06)], fill=255, width=max(1, thick // 2))
        d.rectangle([*at(-.52, .24), *at(-.04, .38)], fill=255)
        for k in (.52, .70):
            d.line([at(-.56 + i * .112, k + (.05 if i % 2 else -.05)) for i in range(11)], fill=255, width=max(2, thick * 2 // 3))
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
        # Grease and soot settle where a plate steps down and along every groove.
        pit = np.clip((soft(height, 5) - height) * .55, 0, 1)
        settle = np.clip(soft(pit, 3.2) * 1.9, 0, 1) * (.55 + .75 * dirt)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        edge = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
        # Paint first fails at rims and raised edges. Chips are broad flakes, never single-pixel salt.
        gy, gx = np.gradient(height)
        ridge = np.clip((np.abs(gx) + np.abs(gy)) * .55, 0, 1)
        border = np.clip(1 - edge / 9., 0, 1)
        field = (border * .66 + ridge * .52) + (dirt - .57) * 1.35 + (fine - .5) * .46 - .27
        chips = np.clip(field * 5.2, 0, 1)
        # Rust creeps out from under the broken paint before the next flake lets go.
        bloom = np.clip(soft(chips, 3.4) * 1.55 * (.45 + .9 * fine), 0, 1)
        shade = shade * (1 - grime * (.34 * dirt ** 1.4 + .12 * streak * np.linspace(.2, 1, h)[:, None]))
        shade = shade * (1 - .46 * grime * np.clip(settle, 0, 1)) * (1 - .20 * np.clip(1 - edge / 3., 0, 1))
        wear = np.clip(np.maximum(np.where(chips > .55, .62 + .38 * chips, .44 * np.maximum(bloom, chips)), metal), 0, 1)
        ink *= np.clip(1.12 - chips * 1.3 - bloom * .35 - (fine > .66) * .34, 0, 1)
        z = height + (fine - .5) * .16 * relief
        # Paint has a thickness: every flake leaves a step.
        z = z - np.clip(soft(chips, .7), 0, 1) * .85
        nx = (np.roll(z, 1, 1) - np.roll(z, -1, 1)) * .36 * relief
        ny = (np.roll(z, -1, 0) - np.roll(z, 1, 0)) * .36 * relief
        nx[:, [0, -1]] = 0
        ny[[0, -1]] = 0
        inv = 1 / np.sqrt(nx * nx + ny * ny + 1)
        top = np.stack([shade, ink, wear], -1)
        low = np.stack([nx * inv, ny * inv, inv], -1) * .5 + .5
        return top, low


def square(kind):
    c = Cell(CELL, CELL)
    if kind == 0:      # plain cover plate
        c.frame(width=2.8, z=-2.6).line([(.055, .68), (.42, .68), (.50, .60), (.945, .60)], 2.4, -2.4)
        # A bolted doubler over the upper bay, a slotted inspection cover below.
        c.raise_((.15, .17, .60, .50), 2.6, 1.0, .06).line([(.36, .17), (.36, .50)], 1.6, -1.8)
        c.raise_((.67, .15, .88, .34), -2.4, .9).raise_((.69, .17, .86, .32), 1.7, .8)
        for y in (.205, .245, .285):
            c.line([(.71, y), (.84, y)], 2.2, -1.8, .55)
        c.raise_((.16, .755, .46, .875), 1.9, 1., .05).line([(.60, .70), (.60, .945)], 1.8, -2.)
        for x, y in ((.19, .215), (.56, .215), (.19, .455), (.56, .455), (.20, .815), (.42, .815)):
            c.bolt(x, y, .013)
        for x in (.68, .755, .83, .905):
            c.bolt(x, .885, .014)
        c.band((.68, .44, .86, .458)).band((.68, .476, .79, .49))
        c.bolt(.105, .10, .016).bolt(.90, .10, .016)
    elif kind == 1:    # service hatch
        c.frame(width=2.8, z=-2.6).raise_((.21, .19, .79, .69), -2.6, .9, .07).raise_((.235, .215, .765, .665), 3.6, 1.0, .07)
        # Two hinges on the high edge, a pull handle in its own well.
        for x in (.32, .60):
            c.raise_((x, .165, x + .09, .25), 2.6, .8)
        c.raise_((.42, .50, .60, .60), -3.4, .8).raise_((.44, .533, .58, .565), 3.8, .7)
        c.line([(.235, .40), (.765, .40)], 1.5, -1.5)
        for x, y in ((.12, .12), (.88, .12), (.12, .88), (.88, .88), (.285, .28), (.715, .28), (.285, .60), (.715, .60)):
            c.bolt(x, y, .015)
        c.band((.27, .76, .52, .782)).band((.27, .800, .43, .814)).stripes((.60, .755, .86, .82), 4, .02)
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
    elif kind == 6:    # clean enamel: rim wear and one weld bead
        c.line([(.0, .52), (1., .52)], 1.3, .8, .18)
    else:              # stencilled number plate
        c.frame(width=2.8, z=-2.6).ring(.36, .335, .215).text((.60, .14), '07', .25)
        c.band((.62, .43, .87, .452)).band((.62, .472, .77, .486))
        c.line([(.055, .60), (.945, .60)], 2.2, -2.3).raise_((.12, .68, .52, .87), 2.2, 1., .05)
        c.raise_((.62, .67, .88, .88), -2.6, .9)
        for y in (.71, .755, .80, .845):
            c.raise_((.635, y - .012, .865, y + .014), 2.6, .7)
        for x, y in ((.92, .10), (.08, .54), (.155, .715), (.485, .715), (.155, .835), (.485, .835)):
            c.bolt(x, y, .013)
    return c.render(20 + kind, 1.05 if kind == 3 else .9, .55 if kind == 6 else 1)


def wide(kind):
    c = Cell(CELL * 2, CELL)
    if kind == 0:      # long split panel
        c.frame(width=2.8, z=-2.6).line([(.36, .055), (.36, .50), (.42, .62), (.42, .945)], 2.4, -2.4).line([(.42, .62), (.97, .62)], 2.2, -2.2)
        for x, y in ((.055, .14), (.945, .14), (.055, .86), (.945, .86), (.70, .78)):
            c.bolt(x, y, .019)
        c.raise_((.50, .18, .86, .48), 2.8, 1.1, .08).line([(.68, .18), (.68, .48)], 1.6, -1.8)
        c.raise_((.09, .24, .30, .56), 2.2, 1.0, .07).raise_((.10, .68, .36, .84), -2.6, .9)
        for i in range(5):
            c.raise_((.112 + i * .048, .70, .112 + i * .048 + .028, .82), 2.7, .8)
        for x, y in ((.525, .235), (.835, .235), (.525, .425), (.835, .425), (.115, .30), (.275, .30), (.115, .50), (.275, .50), (.50, .72), (.90, .72), (.50, .86), (.90, .70)):
            c.bolt(x, y, .013)
        c.band((.50, .53, .62, .552)).band((.50, .568, .58, .582))
    elif kind == 1:    # hazard edge with a split
        c.frame(width=2.8, z=-2.6).stripes((.06, .66, .94, .86), 9, .035).line([(.03, .60), (.97, .60)], 2.4, -2.4)
        c.raise_((.10, .15, .44, .47), 2.6, 1.0, .07).line([(.27, .15), (.27, .47)], 1.6, -1.8)
        for x, y in ((.125, .20), (.415, .20), (.125, .42), (.415, .42), (.55, .14), (.93, .14), (.55, .50), (.93, .50)):
            c.bolt(x, y, .014)
        c.ring(.86, .32, .15).band((.58, .24, .74, .27)).band((.58, .31, .69, .33))
    elif kind == 2:    # long vent
        c.frame(width=2.8, z=-2.6).louvre((.09, .24, .62, .76), 9, True).bolt(.69, .24, .017).bolt(.69, .76, .017)
        c.raise_((.75, .24, .92, .76), 2.8, 1.0, .07).line([(.75, .50), (.92, .50)], 1.6, -1.8)
        for x, y in ((.775, .30), (.895, .30), (.775, .70), (.895, .70), (.07, .14), (.35, .14), (.62, .14), (.07, .87), (.35, .87), (.62, .87)):
            c.bolt(x, y, .013)
    else:              # band of role colour
        c.frame(width=2.8, z=-2.6).band((.0, .30, .74, .66)).line([(.74, .06), (.74, .94)], 2.4, -2.4)
        c.raise_((.10, .74, .44, .90), 2.2, .9, .05).line([(.36, .06), (.36, .74)], 1.8, -2.)
        c.text((.79, .33), 'HX', .28)
        for x, y in ((.055, .14), (.055, .86), (.70, .14), (.70, .86), (.13, .79), (.41, .79), (.79, .14), (.93, .14), (.79, .86), (.93, .86)):
            c.bolt(x, y, .014)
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
    # Three unrelated masks share the channels: a lossy file would smear them into each other.
    steps = np.concatenate([np.round(top.clip(0, 1) * 42) / 42, np.round(low.clip(0, 1) * 85) / 85])
    Image.fromarray((steps * 255 + .5).astype(np.uint8)).save(out, lossless=True, quality=60, method=4)
    print(out, out.stat().st_size)


if __name__ == '__main__':
    main()
