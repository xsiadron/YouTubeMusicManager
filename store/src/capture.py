"""Capture real YouTube Music screenshots, with and without the extension.

python capture.py <with|without> <style: glass|classic> <out-prefix> [width height dpr]
Audio is always muted (--mute-audio + muted media elements).
"""
import pathlib, sys, tempfile, time
from playwright.sync_api import sync_playwright

EXT = str(pathlib.Path(__file__).resolve().parents[2])
mode, style, prefix = sys.argv[1], sys.argv[2], sys.argv[3]
W, H, DPR = (int(sys.argv[4]), int(sys.argv[5]), float(sys.argv[6])) if len(sys.argv) > 6 else (1280, 800, 1)
TRACK = sys.argv[7] if len(sys.argv) > 7 else "AJQeBWnTpmM"

# --mute-audio silences the whole browser; media elements stay "unmuted" so
# the player UI shows a normal volume icon.
MUTE = "() => 0"

args = ["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--lang=en-US"]
if mode == "with":
    args += [f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"]

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(
        tempfile.mkdtemp(prefix="ymm-cap-"), headless=True, channel="chromium", args=args,
        viewport={"width": W, "height": H}, device_scale_factor=DPR, locale="en-US",
        user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
    )
    if mode == "with":
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
        sw.evaluate(f"chrome.storage.sync.set({{barStyle: '{style}', glassNoticeSeen: true}})")
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    page.add_init_script("""localStorage.setItem('yt-player-volume', JSON.stringify({data: JSON.stringify({volume: 10, muted: false}), expiration: Date.now() + 864e5, creation: Date.now()}));""")
    page.goto(f"https://music.youtube.com/watch?v={TRACK}&hl=en", wait_until="domcontentloaded")
    for _ in range(40):
        if 'consent.' in page.url or page.query_selector('ytmusic-player-bar[slot="player-bar"]'): break
        time.sleep(1)
    page.screenshot(path=f"{prefix}-debug.png")
    time.sleep(3)
    if "consent." in page.url:
        page.get_by_role("button", name="Reject all").first.click()
        page.wait_for_url("**music.youtube.com/**", timeout=20000)
        time.sleep(3)
    page.evaluate(MUTE)
    # Skip ads, wait for the real track.
    for _ in range(30):
        page.evaluate(MUTE)
        ad = page.evaluate("""() => { const pb = document.querySelector('ytmusic-player-bar[slot="player-bar"]');
            const v = document.querySelector('video'); const isAd = !pb || pb.hasAttribute('is-advertisement') || !pb.querySelector('.title')?.textContent;
            if (isAd && v && v.duration) v.currentTime = v.duration - 0.1; return isAd; }""")
        if not ad:
            break
        time.sleep(1)
    time.sleep(1)
    # Collapse the player page so the home feed shows behind the bar.
    page.evaluate("""() => { const b = document.querySelector('ytmusic-player-bar[slot="player-bar"] .toggle-player-page-button');
        if (document.querySelector('ytmusic-app-layout')?.getAttribute('player-ui-state') === 'PLAYER_PAGE_OPEN') b?.click(); }""")
    time.sleep(4)
    page.add_style_tag(content="html,body,*{scrollbar-width:none !important} ::-webkit-scrollbar{display:none !important} ytmusic-player[player-ui-state=MINIPLAYER]{visibility:hidden !important} .ymm-marquee{animation:none !important} ytmusic-player-bar[slot=player-bar]{right:0 !important;width:auto !important;left:0 !important} ytmusic-player-bar #play-pause-button[hidden]{display:block !important} ytmusic-player-bar .spinner-container{display:none !important}")
    page.evaluate("""() => { const api = document.querySelector('ytmusic-player-bar')?.playerApi || document.querySelector('#movie_player'); api?.setVolume?.(35); const sl = document.querySelector('ytmusic-player-bar[slot="player-bar"] #volume-slider'); if (sl) { sl.value = 35; sl.dispatchEvent(new CustomEvent('change', {bubbles: true})); }
        const v = document.querySelector('video'); if (v) { v.currentTime = Math.min(81, v.duration * 0.4); v.play(); } }""")
    time.sleep(4)
    page.evaluate("() => document.querySelector('video')?.pause()")
    time.sleep(2.5)
    page.mouse.move(W / 2, 200)
    # Scroll so the bar's top edge lands in a gap, not through a row of titles.
    dy = page.evaluate("""() => {
      const top = document.querySelector('ytmusic-player-bar[slot="player-bar"]').getBoundingClientRect().top;
      const els = [...document.querySelectorAll('#contents yt-formatted-string, #contents img, #contents h2, #contents .title, #contents a')]
        .map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
      for (let d = 0; d < 500; d += 2) {
        const line = top + d, m = 10;
        if (!els.some(r => r.top - m < line && r.bottom + m > line)) { window.scrollBy(0, d); return d; }
      }
      return -1;
    }""")
    print("scroll", dy)
    time.sleep(1.5)
    page.screenshot(path=f"{prefix}.png")
    bar = page.evaluate("""() => { const r = document.querySelector('ytmusic-player-bar[slot="player-bar"]').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }""")
    print("bar", bar, "url", page.url)
    import json; pathlib.Path(f"{prefix}.json").write_text(json.dumps({"bar": bar, "dpr": DPR}))
    page.evaluate("() => document.querySelectorAll('video,audio').forEach(m => { m.pause(); m.muted = true; })")
    ctx.close()
