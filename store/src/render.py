"""Render store assets with headless Chrome: python render.py page WxH out.png [transparent]"""
import subprocess, sys, pathlib, tempfile
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
here = pathlib.Path(__file__).resolve().parent
page, size, out = sys.argv[1], sys.argv[2], sys.argv[3]
w, h = size.split("x")
url = (here / "store.html").as_uri() + "?p=" + page
args = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
        f"--window-size={w},{h}", f"--screenshot={pathlib.Path(out).resolve()}",
        "--virtual-time-budget=1500", f"--user-data-dir={tempfile.gettempdir()}\\ymm-store-render"]
if len(sys.argv) > 4: args.append("--default-background-color=00000000")
subprocess.run(args + [url], check=True, capture_output=True)
