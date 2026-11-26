"""Generate Fake-3D sprite-stacked Straw Training Dummy asset."""

from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SLICER_DIR = ROOT / "vendor" / "sprite-stacking" / "skills" / "sprite-stacking" / "scripts"
sys.path.insert(0, str(SLICER_DIR))

from views_to_slices import compute_normals, render_stack_image, thin_runs  # noqa: E402

OUT_DIR = ROOT / "public" / "assets" / "slices"

W, L, H = 30, 30, 34
CX, CY = 14.5, 14.5


def build_straw_dummy() -> np.ndarray:
    """Sculpt a 3D Straw Training Dummy (z=0 on ground, front=+y)."""
    zz, yy, xx = np.mgrid[0:H, 0:L, 0:W].astype(np.float32)

    occ_wood = np.zeros((H, L, W), dtype=bool)
    occ_straw = np.zeros((H, L, W), dtype=bool)
    occ_rope = np.zeros((H, L, W), dtype=bool)
    occ_target_red = np.zeros((H, L, W), dtype=bool)
    occ_target_white = np.zeros((H, L, W), dtype=bool)
    occ_eye = np.zeros((H, L, W), dtype=bool)

    def add_ellipsoid(
        target: np.ndarray,
        x0: float,
        y0: float,
        z0: float,
        rx: float,
        ry: float,
        rz: float,
    ) -> None:
        m = ((xx - x0) / rx) ** 2 + ((yy - y0) / ry) ** 2 + ((zz - z0) / rz) ** 2 <= 1.0
        target |= m

    # 1) Cross-timber wooden stand base (z = 0..2)
    for z in range(0, 3):
        bar_x = (np.abs(xx[z] - CX) <= 5.8) & (np.abs(yy[z] - CY) <= 1.35)
        bar_y = (np.abs(yy[z] - CY) <= 5.8) & (np.abs(xx[z] - CX) <= 1.35)
        occ_wood[z] |= bar_x | bar_y

    # 2) Central vertical wooden post (z = 2..27, >= 2x2 thick)
    for z in range(2, 28):
        m = ((xx[z] - CX) ** 2 + (yy[z] - CY) ** 2) <= 1.75 ** 2
        occ_wood[z] |= m

    # 3) Horizontal wooden crossbar arms (z = 16..18)
    for z in range(16, 19):
        dz = abs(z - 17.0)
        half_y = 1.45 if dz < 0.5 else 1.25
        arm = (np.abs(xx[z] - CX) <= 8.8) & (np.abs(yy[z] - CY) <= half_y)
        occ_wood[z] |= arm

    # 4) Plump golden straw torso (z = 7..20)
    add_ellipsoid(occ_straw, CX, CY, 13.5, 5.1, 4.4, 6.7)
    # Slightly cinched waist + rope belt (z = 11..12)
    for z in (11, 12):
        belt = ((xx[z] - CX) / 4.8) ** 2 + ((yy[z] - CY) / 4.1) ** 2 <= 1.0
        occ_rope[z] |= belt

    # 5) Fluffy straw tufts at arm ends (z = 15..19, x = CX ± 8.5..10.5)
    for side in (-1.0, 1.0):
        add_ellipsoid(occ_straw, CX + side * 9.3, CY, 17.0, 2.3, 2.1, 2.3)
        add_ellipsoid(occ_rope, CX + side * 7.6, CY, 17.0, 1.2, 1.8, 1.9)

    # 6) Crimson & cream painted bullseye target on chest front (+y)
    # Placed on front surface of torso (y >= CY + 2.6)
    front_face = occ_straw & (yy >= CY + 2.5)
    d_target = np.sqrt((xx - CX) ** 2 + (zz - 15.2) ** 2)
    occ_target_red |= front_face & (d_target <= 3.1)
    occ_target_white |= front_face & (d_target <= 1.95)
    occ_target_red |= front_face & (d_target <= 0.95)

    # 7) Neck tie rope & round burlap/straw head (z = 21..29)
    for z in (20, 21):
        neck = ((xx[z] - CX) / 3.0) ** 2 + ((yy[z] - CY) / 2.9) ** 2 <= 1.0
        occ_rope[z] |= neck
    add_ellipsoid(occ_straw, CX, CY, 25.2, 3.9, 3.8, 4.1)

    # 8) Straw crown tuft on top of head (z = 29..33, >= 2x2 thick)
    add_ellipsoid(occ_straw, CX, CY, 30.8, 2.8, 2.8, 2.4)
    add_ellipsoid(occ_straw, CX - 0.8, CY + 0.4, 32.0, 1.6, 1.6, 1.6)
    add_ellipsoid(occ_straw, CX + 0.9, CY - 0.3, 31.8, 1.6, 1.6, 1.6)

    # 9) Stitched dark button eyes on front (+y)
    add_ellipsoid(occ_eye, CX - 1.5, CY + 3.4, 25.6, 0.85, 0.85, 0.9)
    add_ellipsoid(occ_eye, CX + 1.5, CY + 3.4, 25.6, 0.85, 0.85, 0.9)

    # Combine solid occupancy & compute 3D normals for organic shading
    all_solid = occ_wood | occ_straw | occ_rope | occ_target_red | occ_target_white | occ_eye
    dummy = np.zeros((H, L, W, 4), dtype=np.uint8)
    dummy[all_solid] = (128, 128, 128, 255)
    normals = compute_normals(dummy)
    nx = (normals[..., 0].astype(np.float32) / 255.0) * 2.0 - 1.0
    ny = (normals[..., 1].astype(np.float32) / 255.0) * 2.0 - 1.0
    nz = (normals[..., 2].astype(np.float32) / 255.0) * 2.0 - 1.0

    lx, ly, lz = -0.35, 0.55, 0.75
    n_len = math.sqrt(lx ** 2 + ly ** 2 + lz ** 2)
    ndotl = (nx * lx + ny * ly + nz * lz) / n_len

    # Straw fiber grain + height AO
    grain = (((xx.astype(np.int32) * 37 + yy.astype(np.int32) * 89 + zz.astype(np.int32) * 193) & 7) - 3) / 30.0
    height_ao = 0.8 + 0.2 * (zz / (H - 1))
    shade = np.clip(0.62 + 0.32 * ndotl + grain, 0.25, 1.1) * height_ao

    vol = np.zeros((H, L, W, 4), dtype=np.uint8)

    # Paint layers in priority order
    wood_rgb = np.clip(np.array([128, 86, 52], dtype=np.float32) * shade[..., None] * 1.15, 28, 210).astype(np.uint8)
    vol[occ_wood, :3] = wood_rgb[occ_wood]
    vol[occ_wood, 3] = 255

    straw_rgb = np.clip(np.array([224, 178, 78], dtype=np.float32) * shade[..., None] * 1.12, 65, 250).astype(np.uint8)
    vol[occ_straw, :3] = straw_rgb[occ_straw]
    vol[occ_straw, 3] = 255

    rope_rgb = np.clip(np.array([164, 118, 66], dtype=np.float32) * shade[..., None], 42, 200).astype(np.uint8)
    vol[occ_rope, :3] = rope_rgb[occ_rope]
    vol[occ_rope, 3] = 255

    vol[occ_target_red] = (196, 48, 52, 255)
    vol[occ_target_white] = (238, 232, 214, 255)
    # Re-apply center bullseye dot over white
    bull_center = front_face & (d_target <= 0.95)
    vol[bull_center] = (206, 52, 56, 255)

    vol[occ_eye] = (26, 22, 32, 255)
    return vol


def build_preview(vol: np.ndarray, out_path: Path) -> None:
    renders = [
        ("35 deg", render_stack_image(vol, 35, squash=0.5, spacing=1.0)),
        ("135 deg", render_stack_image(vol, 135, squash=0.5, spacing=1.0)),
        ("225 deg", render_stack_image(vol, 225, squash=0.5, spacing=1.0)),
        ("315 deg", render_stack_image(vol, 315, squash=0.5, spacing=1.0)),
    ]
    scale = 4
    pad = 14
    cell_w = max(im.width * scale for _, im in renders) + pad
    cell_h = max(im.height * scale for _, im in renders) + pad + 20
    bg = Image.new("RGBA", (len(renders) * cell_w + pad, cell_h + pad), (240, 243, 248, 255))
    draw = ImageDraw.Draw(bg)

    for i, (label, im) in enumerate(renders):
        up = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
        x0 = pad + i * cell_w
        y0 = pad
        bg.paste(up, (x0 + (cell_w - pad - up.width) // 2, y0 + 18), up)
        draw.text((x0 + 4, y0), label, fill=(40, 48, 66, 255))

    bg.convert("RGB").save(out_path)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    vol = build_straw_dummy()
    runs = thin_runs(vol)
    if runs:
        print(f"warning: thin_runs at slices {runs}")
    out_strip = OUT_DIR / "straw_dummy.png"
    strip = np.concatenate(list(vol), axis=1)
    Image.fromarray(strip).save(out_strip)
    print(f"wrote {vol.shape[0]} slices ({vol.shape[2]}x{vol.shape[1]}) -> {out_strip}")

    prev_path = OUT_DIR / "straw_dummy_preview.png"
    build_preview(vol, prev_path)
    print(f"preview -> {prev_path}")


if __name__ == "__main__":
    main()
