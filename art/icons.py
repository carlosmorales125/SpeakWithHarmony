"""Makes every icon for the app and the website from the four pictures in art/icons/. Needs Pillow.

Run `python3 art/icons.py`. Pass a folder to write somewhere else, for a preview.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent
SOURCES = Path(sys.argv[2]) if len(sys.argv) > 2 else HERE / "icons"
BIG = 1024


def picture(name):
    return Image.open(SOURCES / f"harmony-{name}.png").convert("RGB")


def mask(draw_shape):
    """A see-through mask with smooth edges, drawn at four times the size."""
    image = Image.new("L", (BIG * 4, BIG * 4))
    draw_shape(ImageDraw.Draw(image), 4)
    return image.resize((BIG, BIG), Image.LANCZOS)


def cut_circle(image, inset):
    """Cuts out the round picture. `inset` is the white margin around its ring, plus one pixel."""
    image = image.crop((inset, inset, BIG - inset, BIG - inset)).resize((BIG, BIG), Image.LANCZOS)
    image.putalpha(mask(lambda draw, k: draw.ellipse((2 * k, 2 * k, (BIG - 2) * k, (BIG - 2) * k), fill=255)))
    return image


def rounded(image, radius):
    image = image.convert("RGB")
    image.putalpha(mask(lambda draw, k: draw.rounded_rectangle((0, 0, BIG * k - 1, BIG * k - 1), radius * k, fill=255)))
    return image


def gold():
    """Brass backing, so rounding the Mac icon's corners doesn't cut into the picture."""
    stops = [(0, "#f3dc97"), (0.2, "#a97f35"), (0.42, "#e3bf6b"), (0.6, "#8d6526"), (0.8, "#dcb45c"), (1, "#7c5520")]
    colors = [(at, tuple(int(c[i : i + 2], 16) for i in (1, 3, 5))) for at, c in stops]
    row = Image.new("RGB", (BIG * 2, 1))
    for x in range(BIG * 2):
        t = x / (BIG * 2 - 1)
        (a, ca), (b, cb) = next(pair for pair in zip(colors, colors[1:]) if t <= pair[1][0])
        row.putpixel((x, 0), tuple(round(p + (q - p) * (t - a) / (b - a)) for p, q in zip(ca, cb)))
    wide = row.resize((BIG * 2, BIG))
    # Slanted: each row starts one pixel further along.
    return wide.transform((BIG, BIG), Image.AFFINE, (1, 1, 0, 0, 0, 0), Image.BILINEAR)


def small_copy(image, size):
    if size == image.width:
        return image
    copy = image.resize((size, size), Image.LANCZOS)
    alpha = copy.getchannel("A")
    copy = copy.convert("RGB").filter(ImageFilter.UnsharpMask(radius=0.6, percent=60, threshold=0))
    copy.putalpha(alpha)
    return copy


def with_dot(image, size):
    """The red "listening" dot, drawn for the size it is used at."""
    copy = small_copy(image, size).resize((size * 16, size * 16), Image.NEAREST)
    k = size * 16 / 1000
    ImageDraw.Draw(copy).ellipse([v * k for v in (540, 540, 1000, 1000)], fill="#ffffff")
    ImageDraw.Draw(copy).ellipse([v * k for v in (605, 605, 935, 935)], fill="#e0213c")
    return copy.resize((size, size), Image.BOX)


framed = picture("app-icon").resize((BIG, BIG), Image.LANCZOS)
app = rounded(framed, 64)
backed = gold()
backed.paste(framed.resize((900, 900), Image.LANCZOS), (62, 62))
mac_shape = rounded(backed, 230)
mac = Image.new("RGBA", (BIG, BIG))
mac.paste(mac_shape.resize((824, 824), Image.LANCZOS), (100, 100))  # macOS wants this margin.
face = cut_circle(picture("small-icon"), 20)
rose = cut_circle(picture("tray-icon"), 0)


def icon(size):
    # Her face blurs under 48 pixels, so the rose takes over.
    return small_copy(rose if size < 48 else face if size <= 64 else app, size)


def save(image, path, **options):
    path = OUT / path
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, **options)


for size in (16, 32, 48, 64, 128, 256, 512, 1024):
    save(icon(size), f"build/icons/{size}x{size}.png")
save(app, "build/icon.png")
save(mac, "build/icon-mac.png")
save(small_copy(app, 512), "build/resources/window.png")
save(small_copy(rose, 16), "build/resources/tray.png")
save(small_copy(rose, 32), "build/resources/tray@2x.png")
save(with_dot(rose, 16), "build/resources/tray-listening.png")
save(with_dot(rose, 32), "build/resources/tray-listening@2x.png")

badge = mask(lambda draw, k: draw.ellipse((22 * k, 22 * k, 1002 * k, 1002 * k), fill=255))
dot = Image.new("RGB", (BIG, BIG), "#4a2356")
ImageDraw.Draw(dot).ellipse((124, 124, 900, 900), fill="#e3bf6b")
dot.putalpha(badge)
save(dot.resize((32, 32), Image.LANCZOS), "build/resources/badge.png")

ico = [icon(size) for size in (16, 32, 48, 64, 128, 256)]
save(ico[-1], "build/icon.ico", sizes=[i.size for i in ico], append_images=ico[:-1])
sizes = [icon(32), icon(64)] + [small_copy(mac, size) for size in (128, 256, 512)]
save(mac, "build/icon.icns", append_images=sizes)

for size in (32, 48, 96):
    save(small_copy(rose, size), f"site/public/favicon-{size}.png")
tab = [small_copy(rose, size) for size in (16, 32, 48)]
save(tab[-1], "site/public/favicon.ico", sizes=[i.size for i in tab], append_images=tab[:-1])
save(small_copy(framed.convert("RGBA"), 180).convert("RGB"), "site/public/apple-touch-icon.png")
save(small_copy(app, 192), "site/public/icon-192.png")
save(small_copy(app, 512), "site/public/icon-512.png")

link = picture("link-preview")
height = round(link.width * 630 / 1200)
top = (link.height - height) // 2
save(link.crop((0, top, link.width, top + height)).resize((1200, 630), Image.LANCZOS), "site/public/og.jpg", quality=92)
print("Wrote the icons.")
