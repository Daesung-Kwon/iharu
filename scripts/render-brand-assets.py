#!/usr/bin/env python3
"""Rasterize i하루 launcher, splash, and favicon marks from haruSunGeometry.ts.

B-plan smiling sun: gold body, eight detached amber pill rays, ink eyes + smile.
Light field #FFFBF2, dark field #16181C. Run from the repo root:

    python3 scripts/render-brand-assets.py
"""

from __future__ import annotations

import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
IOS_ICONSET = ROOT / "ios/i/Images.xcassets/AppIcon.appiconset"
GEOMETRY = ROOT / "src/components/icons/haruSunGeometry.ts"

SIZE = 1024
CREAM = (255, 251, 242, 255)
DARK_BG = (22, 24, 28, 255)  # #16181C
WHITE = (255, 255, 255, 255)
CLEAR = (0, 0, 0, 0)
# Adaptive foreground stays inside the Android 66% safe zone.
ADAPTIVE_SCALE = 0.910


def _read_geometry() -> dict:
    text = GEOMETRY.read_text(encoding="utf8")

    def num(pattern: str) -> float:
        match = re.search(pattern, text)
        if not match:
            raise SystemExit(f"missing geometry {pattern}")
        return float(match.group(1))

    def hex_color(pattern: str) -> str:
        match = re.search(pattern, text)
        if not match:
            raise SystemExit(f"missing color {pattern}")
        return match.group(1)

    smile = re.search(
        r"\{ tag: 'path', d: '([^']+)', fill: 'none', stroke: ink, strokeWidth: ([0-9.]+) \}",
        text,
    )
    if not smile:
        raise SystemExit("missing B-plan smile path")
    eyes = re.findall(
        r"\{ tag: 'circle', cx: ([0-9.]+), cy: ([0-9.]+), r: ([0-9.]+), fill: ink \}",
        text,
    )
    if len(eyes) < 2:
        raise SystemExit("missing B-plan eyes")
    angles = re.search(r"angles: \[([^\]]+)\]", text)
    if not angles:
        raise SystemExit("missing ray angles")

    return {
        "viewbox": num(r"HARU_VIEWBOX = ([0-9.]+)"),
        "body_color": hex_color(r"body: '(#[0-9A-Fa-f]{6})'"),
        "ray_color": hex_color(r"ray: '(#[0-9A-Fa-f]{6})'"),
        "ink": hex_color(r"ink: '(#[0-9A-Fa-f]{6})'"),
        "cx": num(r"export const HARU_BODY = \{\n  cx: ([0-9.]+)"),
        "cy": num(r"export const HARU_BODY = \{\n  cx: [0-9.]+,\n  cy: ([0-9.]+)"),
        "body_r": num(r"export const HARU_BODY = \{\n  cx: [0-9.]+,\n  cy: [0-9.]+,\n  r: ([0-9.]+)"),
        "ray_x": num(r"export const HARU_RAY = \{\n  x: ([0-9.]+)"),
        "ray_y": num(r"export const HARU_RAY = \{\n  x: [0-9.]+,\n  y: ([0-9.]+)"),
        "ray_w": num(r"width: ([0-9.]+),\n  height:"),
        "ray_h": num(r"height: ([0-9.]+),\n  rx:"),
        "ray_rx": num(r"rx: ([0-9.]+),\n  origin:"),
        "origin": num(r"origin: ([0-9.]+),"),
        "angles": [int(part.strip()) for part in angles.group(1).split(",")],
        "eye_l": tuple(float(v) for v in eyes[0]),
        "eye_r": tuple(float(v) for v in eyes[1]),
        "smile_d": smile.group(1),
        "smile_w": float(smile.group(2)),
    }


GEO = _read_geometry()


def sun_svg(
    *,
    body: str,
    ray: str,
    ink: str,
    background: str | None,
    scale: float = 1.0,
    face: bool = True,
) -> str:
    vb = GEO["viewbox"]
    rays = "\n".join(
        (
            f'    <rect x="{GEO["ray_x"]}" y="{GEO["ray_y"]}" width="{GEO["ray_w"]}" '
            f'height="{GEO["ray_h"]}" rx="{GEO["ray_rx"]}" fill="{ray}" '
            f'transform="rotate({angle} {GEO["origin"]} {GEO["origin"]})"/>'
        )
        for angle in GEO["angles"]
    )
    face_svg = ""
    if face:
        elx, ely, elr = GEO["eye_l"]
        erx, ery, err = GEO["eye_r"]
        face_svg = f"""
    <circle cx="{elx}" cy="{ely}" r="{elr}" fill="{ink}"/>
    <circle cx="{erx}" cy="{ery}" r="{err}" fill="{ink}"/>
    <path d="{GEO["smile_d"]}" fill="none" stroke="{ink}" stroke-width="{GEO["smile_w"]}" stroke-linecap="round"/>"""
    bg = f'  <rect width="{vb}" height="{vb}" fill="{background}"/>\n' if background else ""
    origin = GEO["origin"]
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {vb} {vb}">
{bg}  <g transform="translate({origin} {origin}) scale({scale}) translate({-origin} {-origin})">
{rays}
    <circle cx="{GEO["cx"]}" cy="{GEO["cy"]}" r="{GEO["body_r"]}" fill="{body}"/>{face_svg}
  </g>
</svg>
"""


def rasterize(svg: str) -> Image.Image:
    with tempfile.TemporaryDirectory() as tmp:
        svg_path = Path(tmp) / "mark.svg"
        png_path = Path(tmp) / "mark.png"
        svg_path.write_text(svg, encoding="utf8")
        subprocess.check_call(
            ["rsvg-convert", "-w", str(SIZE), "-h", str(SIZE), "-o", str(png_path), str(svg_path)]
        )
        return Image.open(png_path).convert("RGBA")


def save_rgb(image: Image.Image, path: Path) -> None:
    image.convert("RGB").save(path, "PNG")


def save_rgba(image: Image.Image, path: Path) -> None:
    image.save(path, "PNG")


def zero_alpha_rgb(image: Image.Image, rgb: tuple[int, int, int]) -> Image.Image:
    """Keep fully transparent pixels on the cream canvas color, matching existing splash/adaptive masters."""
    pixels = image.load()
    width, height = image.size
    for y in range(height):
        for x in range(width):
            r, g, b, a = pixels[x, y]
            if a == 0:
                pixels[x, y] = (*rgb, 0)
    return image


def tinted_from_knockout(image: Image.Image) -> Image.Image:
    """White silhouette; punched eyes/smile and field become transparent."""
    src = image.convert("RGBA")
    out = Image.new("RGBA", src.size, CLEAR)
    sp, op = src.load(), out.load()
    width, height = src.size
    for y in range(height):
        for x in range(width):
            r, g, b, _a = sp[x, y]
            luma = (r + g + b) / 3
            alpha = int(round(luma))
            op[x, y] = (255, 255, 255, alpha) if alpha else CLEAR
    return out


def copy_ios(src: Path, dest_name: str) -> None:
    shutil.copyfile(src, IOS_ICONSET / dest_name)


def main() -> None:
    if shutil.which("rsvg-convert") is None:
        raise SystemExit("rsvg-convert is required (librsvg2-bin)")

    ASSETS.mkdir(exist_ok=True)
    body, ray, ink = GEO["body_color"], GEO["ray_color"], GEO["ink"]

    light = rasterize(sun_svg(body=body, ray=ray, ink=ink, background="#FFFBF2"))
    save_rgb(light, ASSETS / "icon.png")

    # Dark appearance keeps the gold sun, swapping body/ray so the disk stays lighter on #16181C.
    dark = rasterize(sun_svg(body=ray, ray=body, ink=ink, background="#16181C"))
    save_rgb(dark, ASSETS / "icon-dark.png")

    knockout = rasterize(
        sun_svg(body="#FFFFFF", ray="#FFFFFF", ink="#000000", background="#000000")
    )
    tinted = tinted_from_knockout(knockout)
    save_rgba(tinted, ASSETS / "icon-tinted.png")
    save_rgba(tinted, ASSETS / "adaptive-icon-monochrome.png")

    adaptive = rasterize(
        sun_svg(body=body, ray=ray, ink=ink, background=None, scale=ADAPTIVE_SCALE)
    )
    save_rgba(zero_alpha_rgb(adaptive, CREAM[:3]), ASSETS / "adaptive-icon.png")

    adaptive_dark = rasterize(
        sun_svg(body=ray, ray=body, ink=ink, background=None, scale=ADAPTIVE_SCALE)
    )
    save_rgba(zero_alpha_rgb(adaptive_dark, DARK_BG[:3]), ASSETS / "adaptive-icon-dark.png")

    splash = rasterize(sun_svg(body=body, ray=ray, ink=ink, background=None))
    save_rgba(zero_alpha_rgb(splash, CREAM[:3]), ASSETS / "splash-icon.png")

    save_rgb(light.resize((48, 48), Image.Resampling.LANCZOS), ASSETS / "favicon.png")

    copy_ios(ASSETS / "icon.png", "App-Icon-1024x1024@1x.png")
    copy_ios(ASSETS / "icon-dark.png", "App-Icon-dark-1024x1024@1x.png")
    copy_ios(ASSETS / "icon-tinted.png", "App-Icon-tinted-1024x1024@1x.png")


if __name__ == "__main__":
    main()
