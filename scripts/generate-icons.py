"""Generate the extension icon set without any external image assets."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "extension" / "icons"
SIZE = 1024
OUT.mkdir(parents=True, exist_ok=True)


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size, top_left, bottom_right):
    image = Image.new("RGB", (size, size))
    pixels = image.load()
    for y in range(size):
        for x in range(size):
            t = (x * 0.42 + y * 0.58) / size
            pixels[x, y] = lerp(top_left, bottom_right, t)
    return image.convert("RGBA")


def rounded_mask(size, box, radius):
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle(box, radius=radius, fill=255)
    return mask


canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))

# Outer rounded square with a gentle diagonal gradient.
outer_mask = rounded_mask(SIZE, (44, 44, SIZE - 44, SIZE - 44), 222)
background = gradient(SIZE, (19, 158, 134), (7, 85, 71))
glow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
glow_draw = ImageDraw.Draw(glow)
glow_draw.ellipse((510, -160, 1120, 450), fill=(160, 255, 228, 76))
glow = glow.filter(ImageFilter.GaussianBlur(42))
background = Image.alpha_composite(background, glow)
canvas.paste(background, (0, 0), outer_mask)

# A soft inset rim catches the light on the upper-left edge.
rim = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
rim_draw = ImageDraw.Draw(rim)
rim_draw.rounded_rectangle(
    (55, 55, SIZE - 55, SIZE - 55), radius=212, outline=(212, 255, 241, 78), width=8
)
canvas = Image.alpha_composite(canvas, rim)

# Paper sheet, with the top-right corner cut away for the amber fold.
PAGE_BOX = (234, 160, 790, 852)
page_mask = Image.new("L", (SIZE, SIZE), 0)
page_draw = ImageDraw.Draw(page_mask)
page_draw.rounded_rectangle(PAGE_BOX, radius=84, fill=255)
cut_polygon = [(610, 130), (825, 430), (830, 130)]
page_draw.polygon(cut_polygon, fill=0)

shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
shadow_draw = ImageDraw.Draw(shadow)
shadow_draw.bitmap((0, 0), page_mask, fill=(0, 43, 35, 185))
shadow = shadow.filter(ImageFilter.GaussianBlur(34))
shadow_layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
shadow_layer.paste(shadow, (0, 24), shadow)
canvas = Image.alpha_composite(canvas, shadow_layer)

page = Image.new("RGBA", (SIZE, SIZE), (255, 253, 247, 255))
canvas.paste(page, (0, 0), page_mask)
page_layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
page_draw_layer = ImageDraw.Draw(page_layer)

# Fold triangle.
page_draw_layer.polygon([(610, 160), (790, 340), (610, 340)], fill=(255, 207, 136, 255))
page_draw_layer.line([(610, 160), (610, 340), (790, 340)], fill=(12, 95, 78, 255), width=16, joint="curve")
page_draw_layer.line([(610, 160), (790, 340)], fill=(12, 95, 78, 255), width=16)
page_layer = Image.alpha_composite(page_layer, Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0)))
canvas = Image.alpha_composite(canvas, page_layer)

# Subtle inner border around the sheet for crispness at large sizes.
outline = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
outline_draw = ImageDraw.Draw(outline)
outline_draw.rounded_rectangle(PAGE_BOX, radius=84, outline=(16, 95, 79, 255), width=18)
outline_draw.polygon([(616, 142), (814, 368), (820, 142)], fill=(0, 0, 0, 0))
# Keep only the border pixels that belong to the clipped page.
outline.putalpha(Image.composite(outline.getchannel("A"), Image.new("L", (SIZE, SIZE), 0), page_mask))
canvas = Image.alpha_composite(canvas, outline)

draw = ImageDraw.Draw(canvas)

# Waveform: three strong rounded bars that stay legible down to 16 px.
bar_color = (13, 139, 118, 255)
draw.rounded_rectangle((342, 456, 410, 718), radius=34, fill=bar_color)
draw.rounded_rectangle((440, 384, 508, 790), radius=34, fill=bar_color)
draw.rounded_rectangle((538, 422, 606, 752), radius=34, fill=bar_color)

# Short lines at the top of the sheet suggest a title without visual noise.
draw.rounded_rectangle((332, 276, 514, 304), radius=14, fill=(174, 208, 195, 255))
draw.rounded_rectangle((332, 326, 436, 348), radius=11, fill=(215, 232, 224, 255))

# A small amber notification dot hints at reference-answer audio.
dot_shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
dot_draw = ImageDraw.Draw(dot_shadow)
dot_draw.ellipse((630, 676, 850, 896), fill=(0, 38, 30, 115))
dot_shadow = dot_shadow.filter(ImageFilter.GaussianBlur(24))
canvas = Image.alpha_composite(canvas, dot_shadow)
draw = ImageDraw.Draw(canvas)
draw.ellipse((626, 662, 850, 886), fill=(255, 207, 136, 255), outline=(255, 238, 208, 255), width=12)
draw.ellipse((692, 728, 784, 820), fill=(13, 104, 86, 255))

canvas = canvas.resize((256, 256), Image.Resampling.LANCZOS)
for size in (128, 48, 32, 16):
    canvas.resize((size, size), Image.Resampling.LANCZOS).save(OUT / f"icon{size}.png", optimize=True)
canvas.save(OUT / "icon256.png", optimize=True)

print("Generated icons in", OUT)
