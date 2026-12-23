"""Builds the free static gold app (site/) from live/gold.html + live/static_shim.js. Run after editing either:
python live/build_static.py — then push site/ to the gh-pages branch (see CLAUDE.md)."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent / "site"
html = (ROOT / "gold.html").read_text()
shim = (ROOT / "static_shim.js").read_text()
html = html.replace('href="/manifest.json"', 'href="manifest.json"').replace('href="/icon.svg"', 'href="icon.svg"')
i = html.index("<script>")
html = html[:i] + "<script>\n" + shim + "</script>\n" + html[i:]
OUT.mkdir(exist_ok=True)
(OUT / "index.html").write_text(html)
(OUT / ".nojekyll").write_text("")
(OUT / "icon.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#14110a"/>'
    '<path d="M20 70 L32 46 H68 L80 70 Z" fill="#e2b23a"/><path d="M32 46 L40 30 H60 L68 46 Z" fill="#f6d77a"/></svg>')
(OUT / "manifest.json").write_text(json.dumps(
    {"name": "مكتب الدهب", "short_name": "الدهب", "start_url": "./", "scope": "./", "display": "standalone",
     "orientation": "portrait", "lang": "ar", "dir": "rtl", "background_color": "#14110a", "theme_color": "#14110a",
     "icons": [{"src": "icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any"}]}, ensure_ascii=False))
print("built", OUT)
