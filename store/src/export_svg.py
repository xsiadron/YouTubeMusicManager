"""Export store pages to layered SVG for Affinity (editable text, vector icon,
embedded screenshots in clip groups).

python export_svg.py <page> <WxH> <out.svg>
"""
import base64, html, pathlib, re, sys
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
page_name, size, out = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
W, H = map(int, size.split("x"))

COLLECT = r"""() => {
  const out = [];
  const px = v => parseFloat(v) || 0;
  const visible = el => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0'; };
  function clipOf(el) {           // nearest ancestor with overflow hidden (crop boxes)
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const pcs = getComputedStyle(p); if (p.classList.contains('crop') || (pcs.webkitMaskImage || '').includes('gradient')) { const r = p.getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height, r: px(getComputedStyle(p).borderTopLeftRadius)}; }
    }
    return null;
  }
  function walk(el, depth) {
    if (!visible(el)) return;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const label = (el.className && typeof el.className === 'string' ? el.className.split(' ')[0] : el.tagName.toLowerCase());
    const bg = cs.backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && r.width && r.height)
      out.push({t: 'rect', x: r.x, y: r.y, w: r.width, h: r.height, r: px(cs.borderTopLeftRadius), fill: bg, name: label});
    if (cs.borderTopStyle !== 'none' && px(cs.borderTopWidth) > 0)
      out.push({t: 'rect', x: r.x, y: r.y, w: r.width, h: px(cs.borderTopWidth), r: 0, fill: cs.borderTopColor, name: 'divider'});
    if (/0px 0px 0px 1px/.test(cs.boxShadow)) {
      const m = cs.boxShadow.match(/rgba?\([^)]*\)/);
      out.push({t: 'outline', x: r.x, y: r.y, w: r.width, h: r.height, r: px(cs.borderTopLeftRadius), stroke: m ? m[0] : 'rgba(255,255,255,.1)', name: label + ' outline', after: true});
    }
    if (el.tagName === 'IMG') {
      out.push({t: 'img', src: el.getAttribute('src'), x: r.x, y: r.y, w: r.width, h: r.height, clip: clipOf(el),
                r: px(cs.borderTopLeftRadius), shadow: /\d\dpx \d\dpx/.test(cs.boxShadow), name: el.getAttribute('src').split('/').pop()});
      return;
    }
    const mask = cs.webkitMaskImage || cs.maskImage;
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.textContent.trim()) {
        // Split into visual lines by word positions.
        const words = [...n.textContent.matchAll(/\S+/g)];
        const lines = [];
        for (const w of words) {
          const range = document.createRange(); range.setStart(n, w.index); range.setEnd(n, w.index + w[0].length);
          const rr = range.getClientRects()[0]; if (!rr) continue;
          const last = lines[lines.length - 1];
          if (last && Math.abs(last.top - rr.top) < 2) { last.text += ' ' + w[0]; last.right = rr.right; }
          else lines.push({text: w[0], top: rr.top, left: rr.left, right: rr.right, h: rr.height});
        }
        for (const l of lines) out.push({t: 'text', text: l.text, x: l.left, top: l.top, h: l.h,
          size: px(cs.fontSize), weight: cs.fontWeight, color: cs.color, ls: cs.letterSpacing === 'normal' ? 0 : px(cs.letterSpacing), name: l.text.slice(0, 40)});
      } else if (n.nodeType === 1) walk(n, depth + 1);
    }
    if (mask && mask.includes('linear-gradient')) out.push({t: 'fade', x: r.x, y: r.y, w: r.width, h: r.height, name: 'fade'});
  }
  walk(document.querySelector('#root'), 0);
  return out;
}"""

def rgba(c):
    m = re.match(r"rgba?\(([^)]+)\)", c)
    p = [x.strip() for x in m.group(1).split(",")]
    col = "#%02x%02x%02x" % tuple(int(float(v)) for v in p[:3])
    return col, (float(p[3]) if len(p) > 3 else 1.0)

def data_uri(path):
    data = path.read_bytes()
    return "data:image/png;base64," + base64.b64encode(data).decode()

with sync_playwright() as p:
    b = p.chromium.launch(channel="chromium")
    pg = b.new_page(viewport={"width": W, "height": H})
    pg.goto((here / "store.html").as_uri() + "?p=" + page_name)
    pg.wait_for_timeout(800)
    items = pg.evaluate(COLLECT)
    b.close()

esc = lambda s: html.escape(s, quote=True)
defs, body, after = [], [], []
icon_src = (here / "icon.svg").read_text(encoding="utf-8") if (here / "icon.svg").exists() else ""
n = 0
for it in items:
    n += 1
    name = esc(it.get("name", ""))
    if it["t"] == "rect":
        col, a = rgba(it["fill"])
        body.append(f'<rect id="r{n}" inkscape:label="{name}" x="{it["x"]:.2f}" y="{it["y"]:.2f}" width="{it["w"]:.2f}" height="{it["h"]:.2f}" rx="{it["r"]:.2f}" fill="{col}" fill-opacity="{a:.3f}"/>')
    elif it["t"] == "outline":
        col, a = rgba(it["stroke"])
        after.append(f'<rect id="o{n}" x="{it["x"]+.5:.2f}" y="{it["y"]+.5:.2f}" width="{it["w"]-1:.2f}" height="{it["h"]-1:.2f}" rx="{it["r"]:.2f}" fill="none" stroke="{col}" stroke-opacity="{a:.3f}"/>')
    elif it["t"] == "fade":
        defs.append(f'<linearGradient id="fade{n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f0f0f"/><stop offset="0.6" stop-color="#0f0f0f" stop-opacity="0"/></linearGradient>')
        body.append(f'<rect id="fade{n}r" x="{it["x"]:.2f}" y="{it["y"]:.2f}" width="{it["w"]:.2f}" height="{it["h"]:.2f}" fill="url(#fade{n})"/>')
    elif it["t"] == "img":
        src = it["src"]
        if src.endswith(".svg"):
            inner = re.sub(r"^.*?<svg[^>]*>|</svg>\s*$", "", icon_src, flags=re.S)
            inner = re.sub(r'id="([^"]+)"', lambda m: f'id="i{n}{m.group(1)}"', inner)
            inner = re.sub(r'url\(#([^)]+)\)', lambda m: f'url(#i{n}{m.group(1)})', inner)
            s = it["w"] / 128
            body.append(f'<g id="icon{n}" transform="translate({it["x"]:.2f} {it["y"]:.2f}) scale({s:.4f})">{inner}</g>')
            continue
        path = (here / src).resolve()
        img = f'<image id="img{n}" x="{it["x"]:.2f}" y="{it["y"]:.2f}" width="{it["w"]:.2f}" height="{it["h"]:.2f}" preserveAspectRatio="none" href="{data_uri(path)}"/>'
        c = it["clip"] or ({"x": it["x"], "y": it["y"], "w": it["w"], "h": it["h"], "r": it["r"]} if it["r"] else None)
        if c:
            defs.append(f'<clipPath id="c{n}"><rect x="{c["x"]:.2f}" y="{c["y"]:.2f}" width="{c["w"]:.2f}" height="{c["h"]:.2f}" rx="{c["r"]:.2f}"/></clipPath>')
            body.append(f'<g id="screenshot{n}" clip-path="url(#c{n})">{img}</g>')
        else:
            body.append(img)
        if it.get("shadow"):
            defs.append(f'<filter id="sh{n}" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="30" stdDeviation="40" flood-color="#000" flood-opacity="0.6"/></filter>')
            body.insert(len(body) - 1, f'<rect x="{it["x"]:.2f}" y="{it["y"]:.2f}" width="{it["w"]:.2f}" height="{it["h"]:.2f}" rx="{it["r"]:.2f}" fill="#202020" filter="url(#sh{n})"/>')
    elif it["t"] == "text":
        col, a = rgba(it["color"])
        base = it["top"] + (it["h"] - 1.33 * it["size"]) / 2 + 1.079 * it["size"]   # Segoe UI ascent 1.079, descent 0.251
        body.append(f'<text x="{it["x"]:.2f}" y="{base:.2f}" font-family="Segoe UI" font-size="{it["size"]}" font-weight="{it["weight"]}" '
                    f'letter-spacing="{it["ls"]:.2f}" fill="{col}" fill-opacity="{a:.3f}" xml:space="preserve">{esc(it["text"])}</text>')

svg = (f'<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
       f'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="{W}" height="{H}" viewBox="0 0 {W} {H}">\n'
       f'<defs>{"".join(defs)}</defs>\n' + "\n".join(body + after) + "\n</svg>\n")
out.write_text(svg, encoding="utf-8")
print(out, round(out.stat().st_size / 1e6, 2), "MB")
