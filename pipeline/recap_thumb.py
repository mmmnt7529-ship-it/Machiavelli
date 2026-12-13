"""Write a recap thumbnail config. usage: python3 recap_thumb.py <out.json> <pct e.g. -2.52> "<line1>" "<stamp>" """
import json, sys
out, pct, l1, stamp = sys.argv[1], float(sys.argv[2]), sys.argv[3], sys.argv[4]
up = pct > 0; col = "#22d36b" if up else "#ff3b4a"
pts = "620,470 760,560 860,520 1000,680 1100,640 1300,860" if not up else "620,900 760,800 860,840 1000,660 1100,700 1300,470"
html = f"""
<svg width="1920" height="1080" style="position:absolute;left:0;top:0;z-index:4"><polyline points="{pts}" fill="none" stroke="#111" stroke-width="62" stroke-linejoin="round" stroke-linecap="round"/><polyline points="{pts}" fill="none" stroke="{col}" stroke-width="38" stroke-linejoin="round" stroke-linecap="round" style="filter:drop-shadow(0 0 20px {col})"/></svg>
<div style="position:absolute;right:60px;top:40px;text-align:right;z-index:6">
 <div class="rk" style="font-size:150px;line-height:1.1">{l1}</div>
 <div class="big" style="font-size:330px;line-height:1;color:{col};-webkit-text-stroke:16px #111;filter:drop-shadow(0 0 50px {col})" dir="ltr">{'+' if up else ''}{pct:.2f}%</div>
</div>
<div style="position:absolute;right:80px;bottom:50px;z-index:6;font-family:Rakkas;font-size:120px;line-height:1.25;padding:0 40px 16px;border-radius:26px;background:var(--y);border:10px solid #111;box-shadow:14px 14px 0 #111;transform:rotate(-4deg)">{stamp}</div>"""
bg = ("radial-gradient(ellipse at 65% 45%,#1f7a45 0%,#0a2a17 60%,#020a05 100%)" if up else
      "radial-gradient(ellipse at 65% 45%,#8a1426 0%,#2a0509 60%,#0d0103 100%)")
json.dump({"bg": bg, "face": "shock", "pose": "point", "mouth": .55, "html": html}, open(out, "w"), ensure_ascii=False)
