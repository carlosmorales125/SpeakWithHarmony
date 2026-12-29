"""Packs the PNGs from art/icons.js into Windows and macOS icon files. Needs Pillow."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
png = lambda size: Image.open(root / f"build/icons/{size}x{size}.png").convert("RGBA")

ico = [png(s) for s in (16, 32, 48, 64, 128, 256)]
ico[-1].save(root / "build/icon.ico", sizes=[i.size for i in ico], append_images=ico[:-1])
ico[2].save(root / "site/public/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=ico[:2])

mac = Image.open(root / "build/icon-mac.png").convert("RGBA")
sizes = [png(32), png(64)] + [mac.resize((s, s), Image.LANCZOS) for s in (128, 256, 512)]
mac.save(root / "build/icon.icns", append_images=sizes)
print("Wrote icon.ico, icon.icns and favicon.ico.")
