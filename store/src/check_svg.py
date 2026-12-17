"""Render an SVG with Chromium and diff it against a PNG: python check_svg.py a.svg b.png diff.png"""
import sys, pathlib
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
svg, png, diff = sys.argv[1:4]
ref = Image.open(png).convert("RGB")
with sync_playwright() as p:
    b = p.chromium.launch(channel="chromium"); pg = b.new_page(viewport={"width": ref.width, "height": ref.height})
    pg.goto(pathlib.Path(svg).resolve().as_uri()); pg.wait_for_timeout(500); pg.screenshot(path=diff); b.close()
got = Image.open(diff).convert("RGB")
d = ImageChops.difference(got, ref).convert("L")
print("mean diff", round(sum(d.getdata()) / (d.width * d.height), 2))
Image.fromarray if False else None
side = Image.new("RGB", (ref.width, ref.height * 2)); side.paste(got, (0, 0)); side.paste(ref, (0, ref.height)); side.save(diff)
