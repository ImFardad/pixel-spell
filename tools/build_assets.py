"""Generate Fake-3D sprite-stacked assets for SpellStack using vendor/sprite-stacking."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SLICER = ROOT / "vendor" / "sprite-stacking" / "skills" / "sprite-stacking" / "scripts" / "views_to_slices.py"
OUT_DIR = ROOT / "public" / "assets" / "slices"
RAW_DIR = ROOT / "tools" / "raw_sheets"


def build_wizard_4view() -> Path:
    """Build a crisp, strictly centered 4-view orthographic pixel-art sheet (TOP, SIDE, FRONT, BACK)."""
    W, L, H = 26, 26, 36
    cx, cy = 12.5, 12.5  # exact geometric center of 26x26

    T = (0, 0, 0, 0)
    ROBE_DARK = (32, 43, 108, 255)
    ROBE_MID = (48, 68, 160, 255)
    ROBE_LIGHT = (76, 106, 214, 255)
    HAT_DARK = (27, 36, 94, 255)
    HAT_MID = (42, 59, 145, 255)
    HAT_LIGHT = (82, 116, 232, 255)
    GOLD = (242, 193, 78, 255)
    GOLD_DARK = (186, 138, 42, 255)
    BOOT = (34, 28, 52, 255)
    FACE = (26, 22, 46, 255)
    EYE = (130, 250, 255, 255)
    WOOD = (128, 80, 46, 255)
    WOOD_DARK = (88, 52, 30, 255)
    ORB_MID = (56, 204, 245, 255)
    ORB_BRIGHT = (165, 252, 255, 255)
    ORB_CORE = (255, 255, 255, 255)
    CAPE = (92, 40, 132, 255)
    CAPE_LIGHT = (130, 62, 182, 255)

    vol = np.zeros((H, L, W, 4), dtype=np.uint8)
    yy, xx = np.mgrid[0:L, 0:W]

    def paint_ellipse(z_slice: int, cx0: float, cy0: float, rx: float, ry: float, col: tuple[int, int, int, int]) -> None:
        mask = ((xx - cx0) / rx) ** 2 + ((yy - cy0) / ry) ** 2 <= 1.0
        vol[z_slice, mask] = col

    # 1) Boots / base (z = 0..2)
    for z in range(0, 3):
        paint_ellipse(z, cx, cy, 5.2, 5.0, BOOT)
        paint_ellipse(z, cx - 2.0, cy + 2.2, 1.8, 2.0, BOOT)
        paint_ellipse(z, cx + 2.0, cy + 2.2, 1.8, 2.0, BOOT)

    # 2) Robe body (z = 2..15)
    for z in range(2, 16):
        t = (z - 2) / 13.0
        rx = 5.6 - 1.3 * t
        ry = 5.4 - 1.2 * t
        paint_ellipse(z, cx, cy, rx, ry, ROBE_MID if z >= 5 else ROBE_DARK)
        # Front highlight fold
        mask_front = (((xx - cx) / (rx * 0.42)) ** 2 + ((yy - (cy + ry * 0.55)) / 1.8) ** 2) <= 1.0
        vol[z, mask_front] = ROBE_LIGHT
        # Back cloak/cape
        if z >= 4:
            mask_cape = (((xx - cx) / (rx * 0.92)) ** 2 + ((yy - (cy - ry * 0.48)) / 2.2) ** 2) <= 1.0
            vol[z, mask_cape] = CAPE_LIGHT if z > 11 else CAPE

    # Gold hem & belt
    for z in (3, 4):
        hem = (((xx - cx) / 5.5) ** 2 + ((yy - cy) / 5.3) ** 2 <= 1.0) & (
            ((xx - cx) / 4.2) ** 2 + ((yy - cy) / 4.0) ** 2 >= 1.0
        )
        vol[z, hem] = GOLD
    for z in (11, 12):
        paint_ellipse(z, cx, cy, 4.7, 4.5, GOLD_DARK)
        buckle = (np.abs(xx - cx) <= 1.3) & (yy >= cy + 3.0) & (yy <= cy + 4.8)
        vol[z, buckle] = GOLD

    # 3) Shoulders & cape collar (z = 13..16)
    for z in range(13, 17):
        paint_ellipse(z, cx, cy - 0.2, 5.9, 4.2, CAPE_LIGHT if z >= 15 else ROBE_MID)

    # 4) Head & glowing eyes (z = 17..20)
    for z in range(17, 21):
        paint_ellipse(z, cx, cy, 3.6, 3.6, FACE)
    for z in (18, 19):
        vol[z, 15:17, 10:12] = EYE
        vol[z, 15:17, 14:16] = EYE

    # 5) Wide symmetric hat brim (z = 21..22) -> spans x=4..21, y=4..21 (centered at 12.5, 12.5!)
    for z in (21, 22):
        paint_ellipse(z, cx, cy, 8.6, 8.6, HAT_MID if z == 22 else HAT_DARK)
        rim = (((xx - cx) / 8.6) ** 2 + ((yy - cy) / 8.6) ** 2 <= 1.0) & (
            ((xx - cx) / 7.2) ** 2 + ((yy - cy) / 7.2) ** 2 >= 1.0
        )
        vol[z, rim] = HAT_LIGHT

    # Gold hatband (z = 23..24)
    for z in (23, 24):
        paint_ellipse(z, cx, cy, 5.0, 5.0, GOLD if z == 23 else GOLD_DARK)

    # Pointed wizard hat cone (z = 25..35), tip stays >= 2x2 around cx, leaning slightly back
    for z in range(25, H):
        t = (z - 25) / (H - 1 - 25)
        rad = max(1.4, 4.6 * (1.0 - 0.68 * t))
        cy_tip = cy - 0.3 - 2.6 * (t ** 1.25)
        paint_ellipse(z, cx, cy_tip, rad, rad, HAT_LIGHT if z % 4 == 0 else HAT_MID)

    # 6) Staff held front-right INSIDE the 4..21 bounding box, outside the circular brim!
    # At (x=19..20, y=18..19): dist from (12.5, 12.5) is sqrt(7^2 + 6^2) = 9.2 > 8.6 brim radius,
    # AND x<=20, y<=19 stays strictly inside the brim's [4..21] bounding box!
    # Arm/sleeve connecting shoulder to staff (2x2 thick everywhere)
    for z in (13, 14, 15):
        for step in range(8):
            u = step / 7.0
            ax = int(round(17 + 2 * u))
            ay = int(round(13 + 5 * u))
            vol[z, ay : ay + 2, ax : ax + 2] = ROBE_LIGHT if z == 15 else ROBE_MID

    # Solid 2x2 staff shaft from z = 1..22 (zero 1px thin runs!)
    for z in range(1, 23):
        vol[z, 18:20, 19:21] = WOOD if z % 2 == 0 else WOOD_DARK

    # Gold collar (z = 23..24)
    for z in (23, 24):
        vol[z, 18:20, 19:21] = GOLD

    # Glowing cyan crystal (2x2 core or 4x4 mid, no 1px tails) at z = 25..28
    for z in range(25, 29):
        if z in (26, 27):
            vol[z, 17:21, 18:22] = ORB_BRIGHT
            vol[z, 18:20, 19:21] = ORB_CORE
        else:
            vol[z, 18:20, 19:21] = ORB_MID

    # Project 4 orthographic views
    def project_top() -> np.ndarray:
        img = np.zeros((L, W, 4), dtype=np.uint8)
        for z in range(H):
            m = vol[z, ..., 3] > 0
            img[m] = vol[z, m]
        return img

    def project_front() -> np.ndarray:
        img = np.zeros((H, W, 4), dtype=np.uint8)
        for y in range(L):
            for z in range(H):
                m = vol[z, y, :, 3] > 0
                img[H - 1 - z, m] = vol[z, y, m]
        return img

    def project_back() -> np.ndarray:
        img = np.zeros((H, W, 4), dtype=np.uint8)
        for y in range(L - 1, -1, -1):
            for z in range(H):
                row = vol[z, y, ::-1]
                mr = row[:, 3] > 0
                img[H - 1 - z, mr] = row[mr]
        return img

    def project_side_left() -> np.ndarray:
        img = np.zeros((H, L, 4), dtype=np.uint8)
        for x in range(W):
            for z in range(H):
                col_px = vol[z, ::-1, x]
                m = col_px[:, 3] > 0
                img[H - 1 - z, m] = col_px[m]
        return img

    top_v = project_top()
    side_v = project_side_left()
    front_v = project_front()
    back_v = project_back()

    pad = 12
    sheet_h = max(top_v.shape[0], side_v.shape[0], front_v.shape[0], back_v.shape[0]) + pad * 2
    sheet_w = top_v.shape[1] + side_v.shape[1] + front_v.shape[1] + back_v.shape[1] + pad * 5
    sheet = Image.new("RGBA", (sheet_w, sheet_h), T)

    x_cur = pad
    for v in (top_v, side_v, front_v, back_v):
        im = Image.fromarray(v)
        y_cur = sheet_h - pad - im.height
        sheet.paste(im, (x_cur, y_cur), im)
        x_cur += im.width + pad

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    out_raw = RAW_DIR / "wizard_blue_4view.png"
    sheet.save(out_raw)
    return out_raw


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw_sheet = build_wizard_4view()
    out_strip = OUT_DIR / "wizard_blue.png"
    out_emis = OUT_DIR / "wizard_blue_emissive.png"
    out_prev = OUT_DIR / "wizard_blue_preview.png"

    cmd = [
        sys.executable,
        str(SLICER),
        str(raw_sheet),
        str(out_strip),
        "--order",
        "reading",
        "--top-nose",
        "down",
        "--side-nose",
        "left",
        "--slices",
        "36",
        "--shade",
        "0.22",
        "--colours",
        "0",
        "--dark-thresh",
        "0",
        "--emissive",
        str(out_emis),
        "--preview",
        str(out_prev),
    ]
    print("Running:", " ".join(cmd))
    subprocess.run(cmd, check=True)


if __name__ == "__main__":
    main()
