"""Prepare the SIES ambulance photo used by the health post cards (/postas).

Steps:
  1. Erase the large "107" on the side panel. The digits are cut-outs in the
     orange wrap that show the white body, so each digit pixel is refilled with
     a red-orange-yellow gradient fitted to the surrounding wrap, then
     multiplied by the digit's own shading (white_luma / white_model) so the
     door seams and body mouldings that crossed the digits stay visible.
  2. Remove the grey studio background with rembg (isnet-general-use).
  3. Crop to 3:2 around the vehicle and export WebP 1x (360 px) and 2x
     (720 px), plus PNG fallbacks, into public/postas/.
  4. Measure the four corners of the zone the "107" occupied, in the final
     image, and fit the CSS transform that maps the number box onto it.
     The values are printed and written to panel-transform.json; copy them
     into AMBULANCE_PANEL in src/components/PostaCard.tsx.

Run from the repository root:
  python -m venv .venv-images
  .venv-images/Scripts/python -m pip install -r scripts/ambulance-card/requirements.txt
  .venv-images/Scripts/python scripts/ambulance-card/prepare_ambulance.py [--debug DIR]
The first run downloads the rembg model (~180 MB) into ~/.u2net or ~/.rembg.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from rembg import new_session, remove

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(__file__).with_name("ambulance-sies-source.jpg")
OUT_DIR = ROOT / "public" / "postas"
TRANSFORM_JSON = Path(__file__).with_name("panel-transform.json")

# Measured on the 1280x905 source with a coordinate grid. The envelope is a
# generous outline of the side wrap; the bottom line is the lower edge of the
# wrap, which closes the digits that touch it; the rail is the sliding door
# track that must keep its chrome colour.
PANEL_ENVELOPE = np.array(
    [(196, 236), (555, 192), (566, 205), (512, 446), (196, 450)], dtype=np.int32
)
PANEL_BOTTOM = ((196, 442), (512, 434))
DOOR_RAIL = (286, 428, 404, 446)  # x0, y0, x1, y1

OUTPUT_WIDTHS = {"1x": 360, "2x": 720}
ASPECT = 3 / 2
WEBP_QUALITY = 82
WEBP_1X_BUDGET = 60 * 1024


def poly_terms(x: np.ndarray, y: np.ndarray, degree: int) -> np.ndarray:
    return np.stack([x**i * y**j for i in range(degree + 1) for j in range(degree + 1 - i)], -1)


def fit_surface(xs, ys, values, degree, shape):
    """Least-squares polynomial surface over normalised coordinates."""
    h, w = shape
    terms = poly_terms(xs / w, ys / h, degree)
    coef, *_ = np.linalg.lstsq(terms, values, rcond=None)
    gy, gx = np.mgrid[0:h, 0:w]
    return poly_terms(gx.ravel() / w, gy.ravel() / h, degree) @ coef


def side_masks(bgr: np.ndarray):
    h, w = bgr.shape[:2]
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    sat, val = hsv[..., 1], hsv[..., 2]

    envelope = np.zeros((h, w), np.uint8)
    cv2.fillPoly(envelope, [PANEL_ENVELOPE], 255)
    (bx0, by0), (bx1, by1) = PANEL_BOTTOM
    below = np.zeros((h, w), np.uint8)
    cv2.fillPoly(below, [np.array([(bx0, by0), (bx1, by1), (bx1, h), (bx0, h)])], 255)
    envelope[below > 0] = 0

    wrap = ((sat > 110) & (val > 110) & (envelope > 0)).astype(np.uint8) * 255
    closed = wrap.copy()
    cv2.line(closed, PANEL_BOTTOM[0], PANEL_BOTTOM[1], 255, 3)
    closed = cv2.morphologyEx(closed, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    filled = closed.copy()
    flood = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(filled, flood, (0, 0), 255)
    panel = (closed | cv2.bitwise_not(filled)) & envelope

    digits = ((panel > 0) & (sat < 95)).astype(np.uint8) * 255
    x0, y0, x1, y1 = DOOR_RAIL
    digits[y0:y1, x0:x1] = 0
    digits = cv2.morphologyEx(digits, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return panel, wrap, digits


def erase_digits(bgr: np.ndarray, debug: Path | None):
    h, w = bgr.shape[:2]
    panel, wrap, digits = side_masks(bgr)
    img = bgr.astype(np.float32)
    luma = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)

    # Gradient model of the wrap, sampled across its whole width: a smooth
    # polynomial for the red-orange-yellow ramp, plus the wrap's own
    # low-frequency shading (roof curve, mouldings) carried in from the
    # surrounding wrap by normalised convolution.
    wrap_core = cv2.erode(wrap, np.ones((5, 5), np.uint8)) > 0
    wrap_core &= ~(cv2.dilate(digits, np.ones((13, 13), np.uint8)) > 0)
    ys, xs = np.nonzero(wrap_core)
    gradient = np.stack(
        [fit_surface(xs, ys, img[ys, xs, c], 4, (h, w)) for c in range(3)], -1
    ).reshape(h, w, 3)
    weight = wrap_core.astype(np.float32)
    residual = (img - gradient) * weight[..., None]
    sigma = 14
    smooth_weight = cv2.GaussianBlur(weight, (0, 0), sigma)[..., None]
    residual = cv2.GaussianBlur(residual, (0, 0), sigma) / np.maximum(smooth_weight, 1e-3)
    gradient = gradient + residual

    # Fine shading carried by the white body inside the digits (door seams).
    # Only the high-frequency part is kept, so the wrap shading is not counted
    # twice. It is sampled well inside the digits: their anti-aliased edges
    # mix white and orange and would otherwise outline the old numbers.
    core = cv2.erode(digits, np.ones((7, 7), np.uint8)) > 0
    core_w = core.astype(np.float32)
    luma_core = luma * core_w
    local_white = cv2.GaussianBlur(luma_core, (0, 0), 6) / np.maximum(
        cv2.GaussianBlur(core_w, (0, 0), 6), 1e-3
    )
    ratio = np.ones((h, w), np.float32)
    ratio[core] = np.clip(luma[core] / np.maximum(local_white[core], 1), 0.35, 1.0)
    ring = (cv2.dilate(digits, np.ones((11, 11), np.uint8)) > 0) & ~core
    ratio_u8 = np.clip(ratio * 200, 0, 255).astype(np.uint8)
    ratio_u8 = cv2.inpaint(ratio_u8, ring.astype(np.uint8) * 255, 5, cv2.INPAINT_TELEA)
    ratio = cv2.medianBlur(ratio_u8, 3).astype(np.float32) / 200

    # Hard fill over the digits plus a four-pixel ring: the JPEG halo around
    # each digit is that wide, and any of it left behind outlines the number.
    region = cv2.dilate(digits, np.ones((9, 9), np.uint8)) > 0
    region &= panel > 0
    rng = np.random.default_rng(107)
    grain = rng.normal(0, 1.6, (h, w, 1)).astype(np.float32)
    fill = gradient * ratio[..., None] + grain
    alpha = cv2.GaussianBlur(region.astype(np.float32), (3, 3), 0)[..., None]
    out = img * (1 - alpha) + fill * alpha

    if debug:
        cv2.imwrite(str(debug / "mask-panel.png"), panel)
        cv2.imwrite(str(debug / "mask-digits.png"), digits)
        cv2.imwrite(str(debug / "gradient.png"), np.clip(gradient, 0, 255).astype(np.uint8))
    return np.clip(out, 0, 255).astype(np.uint8), digits


def digit_quad(digits: np.ndarray) -> np.ndarray:
    """Corners of the old "107" zone: vertical sides at its extreme columns,
    top and bottom edges fitted to the digits' upper and lower envelopes, so
    the quad follows the panel's perspective while the font keeps its italic."""
    ys, xs = np.nonzero(digits)
    x_min, x_max = xs.min(), xs.max()
    cols = np.arange(x_min, x_max + 1)
    tops, bottoms, keep = [], [], []
    for x in cols:
        column = ys[xs == x]
        if column.size > 8:
            tops.append(column.min())
            bottoms.append(column.max())
            keep.append(x)
    keep, tops, bottoms = map(np.asarray, (keep, tops, bottoms))
    # Each envelope line rests on the digits' extreme points (robust to the
    # italic tops of single strokes): lowest quantile for tops, highest for bottoms.
    top_sel = tops <= np.quantile(tops, 0.25) + 6
    bottom_sel = bottoms >= np.quantile(bottoms, 0.75) - 6
    top = np.polyfit(keep[top_sel], tops[top_sel], 1)
    bottom = np.polyfit(keep[bottom_sel], bottoms[bottom_sel], 1)
    at = lambda line, x: float(np.polyval(line, x))
    return np.array(
        [
            (x_min, at(top, x_min)),
            (x_max, at(top, x_max)),
            (x_max, at(bottom, x_max)),
            (x_min, at(bottom, x_min)),
        ],
        dtype=np.float64,
    )


def crop_box(alpha: np.ndarray):
    ys, xs = np.nonzero(alpha > 24)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    width = (x1 - x0) * 1.05
    height = max(width / ASPECT, (y1 - y0) * 1.06)
    width = height * ASPECT
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    return cx - width / 2, cy - height / 2, width, height


def css_transform(quad: np.ndarray, size: tuple[float, float]):
    """Fit the box -> quad mapping. Returns the box in percent of the image and
    an affine matrix(a, b, c, d, 0, 0) about the box's top-left corner, plus the
    exact homography as matrix3d for reference."""
    w, h = size
    tl, tr, br, bl = quad
    box_w = (tr[0] - tl[0] + br[0] - bl[0]) / 2
    box_h = (bl[1] - tl[1] + br[1] - tr[1]) / 2
    src = np.array([(0, 0), (box_w, 0), (box_w, box_h), (0, box_h)], dtype=np.float64)
    dst = quad - tl
    # Affine least squares over the four corners.
    a_x, *_ = np.linalg.lstsq(src, dst[:, 0], rcond=None)
    a_y, *_ = np.linalg.lstsq(src, dst[:, 1], rcond=None)
    linear = np.array([a_x, a_y])
    residual = np.linalg.norm(src @ linear.T - dst, axis=1).max()
    homography = cv2.getPerspectiveTransform(src.astype(np.float32), dst.astype(np.float32))
    H = homography / homography[2, 2]
    matrix3d = [H[0, 0], H[1, 0], 0, H[2, 0], H[0, 1], H[1, 1], 0, H[2, 1], 0, 0, 1, 0, H[0, 2], H[1, 2], 0, 1]
    return {
        "image": {"width": w, "height": h},
        "cornersPx": [[round(x, 1), round(y, 1)] for x, y in quad],
        "cornersPercent": [[round(100 * x / w, 2), round(100 * y / h, 2)] for x, y in quad],
        "box": {
            "leftPercent": round(100 * tl[0] / w, 2),
            "topPercent": round(100 * tl[1] / h, 2),
            "widthPercent": round(100 * box_w / w, 2),
            "heightPercent": round(100 * box_h / h, 2),
        },
        "affine": [round(float(v), 4) for v in (linear[0, 0], linear[1, 0], linear[0, 1], linear[1, 1])],
        "skewYDeg": round(math.degrees(math.atan2(linear[1, 0], linear[0, 0])), 2),
        "affineMaxResidualPx": round(float(residual), 2),
        "matrix3dAt720": [round(float(v), 6) for v in matrix3d],
    }


def export(rgba: Image.Image):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for label, width in OUTPUT_WIDTHS.items():
        height = round(width / ASPECT)
        image = rgba.resize((width, height), Image.LANCZOS)
        suffix = "" if label == "1x" else "@2x"
        webp = OUT_DIR / f"ambulancia-sies{suffix}.webp"
        png = OUT_DIR / f"ambulancia-sies{suffix}.png"
        image.save(webp, "WEBP", quality=WEBP_QUALITY, method=6, alpha_quality=90)
        image.save(png, "PNG", optimize=True)
        sizes[webp.name] = webp.stat().st_size
        sizes[png.name] = png.stat().st_size
    if sizes["ambulancia-sies.webp"] > WEBP_1X_BUDGET:
        raise SystemExit(f"1x WebP is {sizes['ambulancia-sies.webp']} bytes, over the 60 KB budget")
    return sizes


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--debug", type=Path, help="folder for intermediate masks")
    args = parser.parse_args()
    if args.debug:
        args.debug.mkdir(parents=True, exist_ok=True)

    bgr = cv2.imread(str(SOURCE))
    edited, digits = erase_digits(bgr, args.debug)
    quad_source = digit_quad(digits)

    rgb = Image.fromarray(cv2.cvtColor(edited, cv2.COLOR_BGR2RGB))
    cutout = remove(rgb, session=new_session("isnet-general-use"))
    alpha = np.array(cutout.getchannel("A"))
    alpha[alpha < 12] = 0
    cutout.putalpha(Image.fromarray(alpha))

    left, top, width, height = crop_box(alpha)
    final_w, final_h = OUTPUT_WIDTHS["2x"], OUTPUT_WIDTHS["2x"] / ASPECT
    canvas = Image.new("RGBA", (round(width), round(height)), (0, 0, 0, 0))
    canvas.alpha_composite(cutout, (round(-left), round(-top)))
    scale = final_w / canvas.width
    quad_final = (quad_source - (round(left), round(top))) * scale
    if args.debug:
        canvas.save(args.debug / "crop.png")

    sizes = export(canvas)
    transform = css_transform(quad_final, (final_w, final_h))
    TRANSFORM_JSON.write_text(json.dumps(transform, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"sizes": sizes, "transform": transform}, indent=2))


if __name__ == "__main__":
    main()
