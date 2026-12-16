#!/usr/bin/env python3
"""Deterministic i하루 launcher, splash, and notification marks.

Cream #FFFBF2 field, ink #0F1419 sun. No wordmark, gradient, or shadow.
Run from the repo root: python3 scripts/render-brand-assets.py
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"

SIZE = 1024
SCALE = 8
CREAM = (255, 251, 242, 255)
INK = (15, 20, 25, 255)
WHITE = (255, 255, 255, 255)
CLEAR = (0, 0, 0, 0)
# Symbol diameter as a fraction of the canvas. Stays inside the 66% adaptive safe zone.
SYMBOL = 0.56


def draw_sun(draw: ImageDraw.ImageDraw, cx: float, cy: float, unit: float, fill) -> None:
    radius = 0.16 * unit
    draw.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=fill)
    inner = 0.195 * unit
    outer = 0.268 * unit
    half = 0.034 * unit
    width = max(2, int(round(half * 2)))
    cap = width / 2
    for index in range(8):
        angle = math.radians(index * 45 - 90)
        ux, uy = math.cos(angle), math.sin(angle)
        x1, y1 = cx + ux * inner, cy + uy * inner
        x2, y2 = cx + ux * outer, cy + uy * outer
        draw.line([(x1, y1), (x2, y2)], fill=fill, width=width)
        draw.ellipse([x1 - cap, y1 - cap, x1 + cap, y1 + cap], fill=fill)
        draw.ellipse([x2 - cap, y2 - cap, x2 + cap, y2 + cap], fill=fill)


def render(canvas: int, background, fill, fraction: float) -> Image.Image:
    big = canvas * SCALE
    image = Image.new("RGBA", (big, big), background)
    reach = 0.268 + 0.034
    unit = (fraction * canvas / (2 * reach)) * SCALE
    draw_sun(ImageDraw.Draw(image), big / 2, big / 2, unit, fill)
    return image.resize((canvas, canvas), Image.Resampling.LANCZOS)


def save_rgb(image: Image.Image, path: Path) -> None:
    image.convert("RGB").save(path, "PNG")


def save_rgba(image: Image.Image, path: Path) -> None:
    image.save(path, "PNG")


def main() -> None:
    ASSETS.mkdir(exist_ok=True)
    light = render(SIZE, CREAM, INK, SYMBOL)
    save_rgb(light, ASSETS / "icon.png")

    # Dark appearance: the same sun, drawn in cream on the ink field. Opaque, no alpha.
    dark = render(SIZE, INK, CREAM, SYMBOL)
    save_rgb(dark, ASSETS / "icon-dark.png")

    # iOS tinted and Android monochrome: one solid silhouette the system can recolor.
    mask = render(SIZE, CLEAR, (0, 0, 0, 255), SYMBOL)
    save_rgba(mask, ASSETS / "icon-tinted.png")
    save_rgba(mask, ASSETS / "adaptive-icon-monochrome.png")

    # Adaptive foreground sits on the cream background configured in app.json.
    save_rgba(render(SIZE, CLEAR, INK, SYMBOL), ASSETS / "adaptive-icon.png")

    # Splash art is the symbol alone. The cream field comes from the splash background.
    save_rgba(render(SIZE, CLEAR, INK, 0.72), ASSETS / "splash-icon.png")

    notification = render(96, CLEAR, WHITE, 0.72)
    save_rgba(notification, ASSETS / "notification-icon.png")

    save_rgb(light.resize((48, 48), Image.Resampling.LANCZOS), ASSETS / "favicon.png")


if __name__ == "__main__":
    main()
