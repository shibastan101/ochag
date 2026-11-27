from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

SCALE = 4
SIZE = 512
image = Image.new("RGBA", (SIZE * SCALE, SIZE * SCALE), (0, 0, 0, 0))
draw = ImageDraw.Draw(image)
s = SCALE


def rect(xy, radius, fill):
    draw.rounded_rectangle([v * s for v in xy], radius=radius * s, fill=fill)


def line(points, fill, width):
    draw.line([(x * s, y * s) for x, y in points], fill=fill, width=width * s, joint="curve")


def ellipse(xy, fill):
    draw.ellipse([v * s for v in xy], fill=fill)


# Deep forest field with a warm paper rim, matching the in-app logo mark.
rect((0, 0, SIZE, SIZE), 116, "#2D5B45")
rect((18, 18, SIZE - 18, SIZE - 18), 100, "#274D3B")
line([(142, 244), (256, 134), (370, 244)], "#F6F0E3", 22)
line([(166, 228), (166, 372), (346, 372), (346, 228)], "#F6F0E3", 22)
line([(256, 134), (256, 372)], "#F6F0E3", 0)

# A soft flame-heart at the centre of the house.
ellipse((212, 252, 276, 316), "#E8A85C")
ellipse((260, 252, 324, 316), "#E8A85C")
draw.polygon([(204 * s, 292 * s), (332 * s, 292 * s), (268 * s, 384 * s)], fill="#E8A85C")

image = image.resize((SIZE, SIZE), Image.LANCZOS)
image.save(OUT / "icon-512.png")
image.resize((192, 192), Image.LANCZOS).save(OUT / "icon-192.png")
image.resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png")

maskable = Image.new("RGBA", (SIZE, SIZE), "#2D5B45")
maskable.alpha_composite(image)
maskable.save(OUT / "icon-maskable-512.png")
print(f"icons written to {OUT}")
