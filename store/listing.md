# Chrome Web Store listing

## Summary (max 132 characters)

A Glass player bar for YouTube Music, exact volume in percent, and auto-pause when another tab plays sound.

## Description

Your YouTube Music player bar, upgraded.

• Glass player bar: tinted by the cover, with views and likes
• Volume in percent, with a slider that's always visible
• Auto-Pause: music pauses when another tab plays sound, then resumes
• Prefer the original look? Switch to Classic in one click

No account, no ads, no data collected. Open source.

Not affiliated with YouTube or Google.

## Assets (in out/)

| File | Use | Size |
|---|---|---|
| icon-store-128.png | Store icon (96 px artwork, 16 px padding) | 128×128 |
| icon-16/32/48/128.png | Extension icons (icon.png = icon-128) | 16–128 |
| screenshot-1.png | Real YouTube Music page with the Glass bar | 1280×800 |
| screenshot-2.png | Full bars: before, Classic, Glass (same song, same moment) | 1280×800 |
| screenshot-3.png | Real extension popup: style switch, Auto-Pause | 1280×800 |
| screenshot-4.png | Real YouTube Music page with Classic + volume % | 1280×800 |
| promo-small-440x280.png | Small promo tile | 440×280 |
| promo-marquee-1400x560.png | Marquee promo tile | 1400×560 |

Screenshots come from the real extension on music.youtube.com (headless Chromium, audio muted):

    python src/capture.py with glass cap/glass2x 1440 900 2 fHI8X4OXluQ
    python src/capture.py with classic cap/classic2x 1440 900 2 fHI8X4OXluQ
    python src/capture.py without classic cap/before2x 1440 900 2 fHI8X4OXluQ
    python src/capture_popup.py cap/popup2x.png

Then compose: `python src/render.py <page> <WxH> <out.png> [t]` (pages: storeicon, icon16, s1–s4, promo, marquee; `t` = transparent).

## Editable files (affinity/)

Layered SVGs for Affinity: File → Open the .svg. Text stays editable (font: Segoe UI), and every screenshot is a full capture inside a clipping group, so it can be moved or re-cropped. Export from Affinity at the sizes above as PNG.

Regenerate: `python src/export_svg.py <page> <WxH> affinity/<name>.svg`.
