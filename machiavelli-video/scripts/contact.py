import sys
from PIL import Image, ImageDraw
files = sys.argv[2:]; out = sys.argv[1]
W, H = 360, 640; cols = 4; rows = -(-len(files) // cols)
sheet = Image.new("RGB", (cols * W, rows * (H + 24)), "white"); d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f).convert("RGB")
    dr = ImageDraw.Draw(im); dr.rectangle([80, 220, 920, 1600], outline=(0, 200, 255), width=3)
    im = im.resize((W, H)); x, y = (i % cols) * W, (i // cols) * (H + 24)
    sheet.paste(im, (x, y + 24)); d.text((x + 6, y + 4), f.split("/")[-1], fill="black")
sheet.save(out)
