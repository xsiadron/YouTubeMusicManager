"""Screenshot the real extension popup: python capture_popup.py out.png"""
import pathlib, sys, tempfile, time
from playwright.sync_api import sync_playwright
EXT = str(pathlib.Path(__file__).resolve().parents[2])
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(prefix="ymm-pop-"), headless=True, channel="chromium",
        args=["--mute-audio", f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"],
        viewport={"width": 420, "height": 600}, device_scale_factor=2)
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    sw.evaluate("chrome.storage.sync.set({barStyle: 'glass', workerEnabled: true})")
    ext_id = sw.url.split("/")[2]
    page = ctx.new_page()
    page.goto(f"chrome-extension://{ext_id}/popup.html")
    time.sleep(1.5)
    page.add_style_tag(content="body{width:360px} #dev-badge,#footer-version{display:none !important}")
    time.sleep(0.5)
    page.locator("body").screenshot(path=sys.argv[1])
    ctx.close()
