"""Generate 4-frame animated Fake-3D Stone Golem Wizard sprite stacks."""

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

W, L, H = 30, 30, 36
CX, CY = 14.5, 14.5


def build_golem_frame(
    swing: float,
    cast_right: bool = False,
    cast_left: bool = False,
    sky_right: bool = False,
    sky_left: bool = False,
    lob_right: bool = False,
    lob_left: bool = False,
) -> tuple[np.ndarray, np.ndarray]:
    """Sculpt one frame of the Stone Golem Wizard at arm/leg swing in [-1, 1].

    Returns (vol, emissive_vol) of shape (H, L, W, 4), z=0 on ground, front = +y.
    """
    zz, yy, xx = np.mgrid[0:H, 0:L, 0:W].astype(np.float32)

    occ_stone = np.zeros((H, L, W), dtype=bool)
    occ_dark_stone = np.zeros((H, L, W), dtype=bool)
    occ_crystal_left = np.zeros((H, L, W), dtype=bool)
    occ_crystal_left_core = np.zeros((H, L, W), dtype=bool)
    occ_crystal_right = np.zeros((H, L, W), dtype=bool)
    occ_crystal_right_core = np.zeros((H, L, W), dtype=bool)
    occ_crystal_chest = np.zeros((H, L, W), dtype=bool)
    occ_crystal_chest_core = np.zeros((H, L, W), dtype=bool)
    occ_eye = np.zeros((H, L, W), dtype=bool)
    occ_hat = np.zeros((H, L, W), dtype=bool)
    occ_gold = np.zeros((H, L, W), dtype=bool)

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

    def add_capsule(
        target: np.ndarray,
        p0: tuple[float, float, float],
        p1: tuple[float, float, float],
        r0: float,
        r1: float,
    ) -> None:
        steps = 14
        for i in range(steps + 1):
            t = i / steps
            px = p0[0] + (p1[0] - p0[0]) * t
            py = p0[1] + (p1[1] - p0[1]) * t
            pz = p0[2] + (p1[2] - p0[2]) * t
            r = r0 + (r1 - r0) * t
            add_ellipsoid(target, px, py, pz, r, r, r)

    # 1) Chunky boulder feet/legs (step opposite to arms)
    # Left leg steps back when left arm swings forward (+swing)
    for side, leg_swing in ((-1.0, -swing), (1.0, swing)):
        lx = CX + side * 3.6
        ly = CY + leg_swing * 2.8
        lift = max(0.0, leg_swing) * 1.1
        # Foot + ankle boulder
        add_ellipsoid(occ_dark_stone, lx, ly + 0.6, 2.2 + lift, 2.4, 2.9, 2.3)
        add_ellipsoid(occ_stone, lx, ly, 5.0 + lift * 0.6, 2.3, 2.4, 3.0)

    # 2) Pelvis & narrowed stone waist (z = 6..11) -> gives heroic V-taper, not a box
    add_ellipsoid(occ_dark_stone, CX, CY, 7.2, 4.6, 3.6, 2.4)
    add_ellipsoid(occ_stone, CX, CY, 10.0, 5.2, 4.0, 2.8)

    # 3) Broad sculpted barrel chest (z = 11..20)
    add_ellipsoid(occ_stone, CX, CY - 0.2, 15.0, 6.8, 5.0, 5.2)
    # Upper back ridge / shoulder hump
    add_ellipsoid(occ_stone, CX, CY - 1.5, 17.2, 5.6, 3.6, 3.8)
    # Pectoral stone plates
    add_ellipsoid(occ_stone, CX - 2.6, CY + 2.4, 15.6, 3.2, 2.4, 3.0)
    add_ellipsoid(occ_stone, CX + 2.6, CY + 2.4, 15.6, 3.2, 2.4, 3.0)

    # 4) Recessed dark bezel + Chest Crystal Core (Shift Ability zone)
    add_ellipsoid(occ_dark_stone, CX, CY + 4.3, 14.5, 2.4, 1.4, 2.8)
    add_ellipsoid(occ_crystal_chest, CX, CY + 5.1, 14.5, 1.6, 1.5, 2.2)
    add_ellipsoid(occ_crystal_chest_core, CX, CY + 5.5, 14.5, 1.0, 1.0, 1.3)

    # 5) Broad stone pauldrons + angled shoulder crystal shards (Left/Right hand zones)
    for side in (-1.0, 1.0):
        px = CX + side * 7.0
        py = CY - 0.3
        pz = 17.5
        add_ellipsoid(occ_stone, px, py, pz, 3.0, 3.2, 2.6)
        add_ellipsoid(occ_dark_stone, px, py, pz - 1.2, 2.8, 3.0, 1.6)
        target_outer = occ_crystal_right if side < 0 else occ_crystal_left
        target_core = occ_crystal_right_core if side < 0 else occ_crystal_left_core
        # Main angled crystal shard sprouting up & outward past the hat brim
        c0 = (px + side * 0.4, py, pz + 1.2)
        c1 = (px + side * 2.5, py - 0.3, pz + 6.4)
        add_capsule(target_outer, c0, c1, 1.6, 1.25)
        add_capsule(target_core, (c0[0], c0[1], c0[2] + 1.2), c1, 1.0, 0.85)
        # Smaller secondary crystal shard beside it
        s0 = (px + side * 1.4, py + 1.0, pz + 0.8)
        s1 = (px + side * 3.1, py + 1.4, pz + 4.0)
        add_capsule(target_outer, s0, s1, 1.25, 1.1)

    # 6) Articulated Stone Arms + Big Boulder Fists
    # Facing +y: character's RIGHT arm is side = -1.0, character's LEFT arm is side = +1.0
    for side, arm_swing in ((-1.0, swing), (1.0, -swing)):
        sh_x = CX + side * 8.6
        sh_y = CY - 0.2
        sh_z = 16.5

        is_sky = (side < 0 and sky_right) or (side > 0 and sky_left)
        is_lob = (side < 0 and lob_right) or (side > 0 and lob_left)
        is_casting = (side < 0 and cast_right) or (side > 0 and cast_left)
        other_casting = (
            side < 0 and (cast_left or sky_left or lob_left) and not (cast_right or sky_right or lob_right)
        ) or (
            side > 0 and (cast_right or sky_right or lob_right) and not (cast_left or sky_left or lob_left)
        )

        if is_sky:
            # Arm raised straight up toward the sky for Sky Strike lightning calldown
            elbow_x = CX + side * 10.0
            elbow_y = CY + 0.8
            elbow_z = 22.0

            fist_x = CX + side * 9.0
            fist_y = CY + 1.4
            fist_z = 29.6

            add_capsule(occ_dark_stone, (sh_x, sh_y, sh_z), (elbow_x, elbow_y, elbow_z), 2.1, 2.0)
            add_capsule(occ_stone, (elbow_x, elbow_y, elbow_z), (fist_x, fist_y, fist_z), 2.1, 2.4)
            add_ellipsoid(occ_stone, fist_x, fist_y, fist_z, 2.4, 2.4, 2.3)
            add_ellipsoid(occ_dark_stone, fist_x, fist_y, fist_z - 0.8, 2.0, 2.0, 1.3)
            # Glowing knuckles facing upward on top of the sky-raised fist
            hand_outer = occ_crystal_right if side < 0 else occ_crystal_left
            hand_core = occ_crystal_right_core if side < 0 else occ_crystal_left_core
            add_ellipsoid(hand_outer, fist_x, fist_y, fist_z + 1.7, 1.6, 1.6, 1.4)
            add_ellipsoid(hand_core, fist_x, fist_y, fist_z + 2.1, 1.0, 1.0, 0.9)
        elif is_lob:
            # Arm cocked back behind the shoulder for overhand molten lob windup
            elbow_x = CX + side * 10.0
            elbow_y = CY - 4.4
            elbow_z = 18.4

            fist_x = CX + side * 9.2
            fist_y = CY - 8.2
            fist_z = 23.0

            add_capsule(occ_dark_stone, (sh_x, sh_y, sh_z), (elbow_x, elbow_y, elbow_z), 2.1, 2.0)
            add_capsule(occ_stone, (elbow_x, elbow_y, elbow_z), (fist_x, fist_y, fist_z), 2.1, 2.4)
            add_ellipsoid(occ_stone, fist_x, fist_y, fist_z, 2.4, 2.4, 2.3)
            add_ellipsoid(occ_dark_stone, fist_x, fist_y, fist_z - 0.9, 2.0, 2.0, 1.3)
            # Glowing crystal knuckles on the back/top of the cocked fist
            hand_outer = occ_crystal_right if side < 0 else occ_crystal_left
            hand_core = occ_crystal_right_core if side < 0 else occ_crystal_left_core
            add_ellipsoid(hand_outer, fist_x, fist_y - 1.3, fist_z + 1.1, 1.6, 1.5, 1.5)
            add_ellipsoid(hand_core, fist_x, fist_y - 1.7, fist_z + 1.4, 1.0, 0.9, 1.0)
        elif is_casting:
            # Arm raised forward & upward for spell cast
            elbow_x = CX + side * 8.8
            elbow_y = CY + 4.0
            elbow_z = 16.8

            fist_x = CX + side * 8.2
            fist_y = CY + 8.4
            fist_z = 17.5

            add_capsule(occ_dark_stone, (sh_x, sh_y, sh_z), (elbow_x, elbow_y, elbow_z), 2.1, 2.0)
            add_capsule(occ_stone, (elbow_x, elbow_y, elbow_z), (fist_x, fist_y, fist_z), 2.1, 2.5)
            add_ellipsoid(occ_stone, fist_x, fist_y, fist_z, 2.5, 2.6, 2.4)
            add_ellipsoid(occ_dark_stone, fist_x, fist_y, fist_z - 1.0, 2.1, 2.2, 1.2)
            # Glowing knuckles on the front tip of the raised fist (matches hand spell crystal channel)
            hand_outer = occ_crystal_right if side < 0 else occ_crystal_left
            hand_core = occ_crystal_right_core if side < 0 else occ_crystal_left_core
            add_ellipsoid(hand_outer, fist_x, fist_y + 1.6, fist_z + 0.2, 1.7, 1.4, 1.6)
            add_ellipsoid(hand_core, fist_x, fist_y + 2.0, fist_z + 0.3, 1.0, 0.9, 1.0)
        elif other_casting:
            # Opposite arm swings subtly while walking & bracing
            free_swing = arm_swing * 0.55
            elbow_x = CX + side * 9.6
            elbow_y = CY - 0.6 + free_swing * 1.4
            elbow_z = 12.6 + abs(free_swing) * 0.5

            fist_x = CX + side * 9.5
            fist_y = CY - 0.8 + free_swing * 2.8
            fist_z = 9.4 + max(0.0, free_swing) * 1.2

            add_capsule(occ_dark_stone, (sh_x, sh_y, sh_z), (elbow_x, elbow_y, elbow_z), 2.1, 1.9)
            add_capsule(occ_stone, (elbow_x, elbow_y, elbow_z), (fist_x, fist_y, fist_z), 2.1, 2.4)
            add_ellipsoid(occ_stone, fist_x, fist_y, fist_z, 2.4, 2.6, 2.4)
            add_ellipsoid(occ_dark_stone, fist_x, fist_y, fist_z - 1.0, 2.1, 2.2, 1.2)
        else:
            elbow_x = CX + side * 9.8
            elbow_y = CY + arm_swing * 2.2
            elbow_z = 12.2 + abs(arm_swing) * 0.8

            fist_x = CX + side * 9.5
            fist_y = CY + 0.6 + arm_swing * 4.8
            fist_z = 8.4 + max(0.0, arm_swing) * 2.0 + max(0.0, -arm_swing) * 1.0

            # Upper arm + forearm boulders
            add_capsule(occ_dark_stone, (sh_x, sh_y, sh_z), (elbow_x, elbow_y, elbow_z), 2.1, 1.9)
            add_capsule(occ_stone, (elbow_x, elbow_y, elbow_z), (fist_x, fist_y, fist_z), 2.1, 2.5)
            # Heavy stone fist
            add_ellipsoid(occ_stone, fist_x, fist_y, fist_z, 2.5, 2.7, 2.5)
            add_ellipsoid(occ_dark_stone, fist_x, fist_y, fist_z - 1.1, 2.2, 2.3, 1.3)

    # 7) Compact Stone Head + Glowing Rune Eyes (z = 18.5..24)
    add_ellipsoid(occ_dark_stone, CX, CY + 0.4, 21.0, 3.8, 3.7, 2.9)
    add_ellipsoid(occ_stone, CX, CY + 0.2, 21.6, 3.5, 3.5, 2.5)
    # Glowing cyan rune eyes clearly visible under the hat brim
    add_ellipsoid(occ_eye, CX - 1.5, CY + 3.6, 20.4, 1.0, 0.9, 1.0)
    add_ellipsoid(occ_eye, CX + 1.5, CY + 3.6, 20.4, 1.0, 0.9, 1.0)

    # 8) Classic Pointed Wizard Hat sitting cleanly on top (z = 24..35)
    # Brim (r = 5.8) leaves shoulder crystals and glowing rune eyes clearly visible!
    for z in (24, 25):
        r_brim = 5.8 if z == 24 else 5.4
        mask_brim = ((xx[z] - CX) ** 2 + (yy[z] - CY) ** 2) <= r_brim ** 2
        occ_hat[z, mask_brim] = True
    # Gold hatband (z = 26..27)
    for z in (26, 27):
        mask_band = ((xx[z] - CX) ** 2 + (yy[z] - (CY - 0.1)) ** 2) <= 4.3 ** 2
        occ_gold[z, mask_band] = True
    # Curved tapered hat cone leaning slightly backward (-y), tip >= 2x2
    for z in range(28, H):
        t = (z - 28) / (H - 1 - 28)
        rad = max(1.35, 4.1 * (1.0 - 0.68 * t))
        cy_tip = CY - 0.3 - 2.4 * (t ** 1.3)
        cx_tip = CX + 0.6 * (t ** 1.6)  # playful slight wizard-hat crook
        m = ((xx[z] - cx_tip) ** 2 + (yy[z] - cy_tip) ** 2) <= rad ** 2
        occ_hat[z, m] = True

    # Priority resolution into unified volume
    vol = np.zeros((H, L, W, 4), dtype=np.uint8)
    emis = np.zeros((H, L, W, 4), dtype=np.uint8)

    # Compute 3D normals on total solid stone occupancy for chiseled rock shading!
    stone_solid = occ_stone | occ_dark_stone
    stone_dummy = np.zeros((H, L, W, 4), dtype=np.uint8)
    stone_dummy[stone_solid] = (128, 128, 128, 255)
    normals = compute_normals(stone_dummy)
    nx = (normals[..., 0].astype(np.float32) / 255.0) * 2.0 - 1.0
    ny = (normals[..., 1].astype(np.float32) / 255.0) * 2.0 - 1.0
    nz = (normals[..., 2].astype(np.float32) / 255.0) * 2.0 - 1.0

    # Light coming from upper-front-left + slight crystal bounce
    lx_dir, ly_dir, lz_dir = -0.35, 0.55, 0.75
    n_len = math.sqrt(lx_dir ** 2 + ly_dir ** 2 + lz_dir ** 2)
    ndotl = (nx * lx_dir + ny * ly_dir + nz * lz_dir) / n_len

    # Subtle deterministic granite speckle
    speckle = (((xx.astype(np.int32) * 73 + yy.astype(np.int32) * 151 + zz.astype(np.int32) * 239) & 15) - 7) / 48.0
    height_ao = 0.78 + 0.22 * (zz / (H - 1))
    shade_val = np.clip(0.54 + 0.34 * ndotl + speckle, 0.15, 1.0) * height_ao

    # Map shaded stone into crisp cool slate palette
    stone_base = np.where(occ_dark_stone[..., None], np.array([58, 66, 92], dtype=np.float32), np.array([112, 126, 158], dtype=np.float32))
    stone_rgb = np.clip(stone_base * shade_val[..., None] * 1.35, 24, 210).astype(np.uint8)

    vol[stone_solid, :3] = stone_rgb[stone_solid]
    vol[stone_solid, 3] = 255

    # Hat shading (rich indigo-blue with lighter brim rim & fold)
    hat_light = np.clip(0.85 + 0.25 * (zz - 24) / 11.0 + 0.12 * (yy - CY) / 6.0, 0.65, 1.2)
    hat_rgb = np.clip(np.array([54, 78, 186], dtype=np.float32) * hat_light[..., None], 28, 235).astype(np.uint8)
    vol[occ_hat, :3] = hat_rgb[occ_hat]
    vol[occ_hat, 3] = 255

    # Hat brim bright highlight edge
    brim_rim = np.zeros((H, L, W), dtype=bool)
    for z in (24, 25):
        dist = np.sqrt((xx[z] - CX) ** 2 + (yy[z] - CY) ** 2)
        brim_rim[z] = occ_hat[z] & (dist >= 4.9)
    vol[brim_rim] = (92, 128, 238, 255)

    # Gold band
    vol[occ_gold] = (242, 193, 78, 255)
    vol[27, occ_gold[27]] = (196, 146, 44, 255)

    # Neutral dark crystal base in vol; RGB-keyed emissive mask drives live crystal colors
    all_outer = (
        (occ_crystal_right & ~occ_crystal_right_core)
        | (occ_crystal_left & ~occ_crystal_left_core)
        | (occ_crystal_chest & ~occ_crystal_chest_core)
    )
    all_core = occ_crystal_right_core | occ_crystal_left_core | occ_crystal_chest_core
    vol[all_outer] = (54, 62, 86, 255)
    vol[all_core] = (82, 94, 126, 255)
    vol[occ_eye] = (145, 252, 255, 255)

    # RGB-encoded emissive mask: Red = Right Hand, Green = Left Hand, Blue = Chest (Shift)
    emis[occ_crystal_right & ~occ_crystal_right_core] = (200, 0, 0, 255)
    emis[occ_crystal_right_core] = (255, 0, 0, 255)
    emis[occ_crystal_left & ~occ_crystal_left_core] = (0, 200, 0, 255)
    emis[occ_crystal_left_core] = (0, 255, 0, 255)
    emis[occ_crystal_chest & ~occ_crystal_chest_core] = (0, 0, 200, 255)
    emis[occ_crystal_chest_core] = (0, 0, 255, 255)

    return vol, emis


def save_strip(vol: np.ndarray, path: Path) -> None:
    strip = np.concatenate(list(vol), axis=1)
    Image.fromarray(strip).save(path)


def build_preview(frames: list[tuple[str, np.ndarray]], out_path: Path) -> None:
    by_name = dict(frames)
    renders = [
        ("f0 35deg", render_stack_image(by_name["f0"], 35, squash=0.5, spacing=1.0)),
        ("f0 135deg", render_stack_image(by_name["f0"], 135, squash=0.5, spacing=1.0)),
        ("castR f1 35deg", render_stack_image(by_name["cast_right_f1"], 35, squash=0.5, spacing=1.0)),
        ("castBoth f3 35deg", render_stack_image(by_name["cast_both_f3"], 35, squash=0.5, spacing=1.0)),
        ("f1 stepL 35deg", render_stack_image(by_name["f1"], 35, squash=0.5, spacing=1.0)),
        ("f1 stepL 90deg", render_stack_image(by_name["f1"], 90, squash=0.5, spacing=1.0)),
        ("f3 stepR 35deg", render_stack_image(by_name["f3"], 35, squash=0.5, spacing=1.0)),
        ("f3 stepR 90deg", render_stack_image(by_name["f3"], 90, squash=0.5, spacing=1.0)),
    ]
    scale = 4
    pad = 14
    cell_w = max(im.width * scale for _, im in renders) + pad
    cell_h = max(im.height * scale for _, im in renders) + pad + 20
    cols = 4
    rows = 2
    bg = Image.new("RGBA", (cols * cell_w + pad, rows * cell_h + pad), (240, 243, 248, 255))
    draw = ImageDraw.Draw(bg)

    for idx, (label, im) in enumerate(renders):
        c = idx % cols
        r = idx // cols
        up = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
        x0 = pad + c * cell_w
        y0 = pad + r * cell_h
        bg.paste(up, (x0 + (cell_w - pad - up.width) // 2, y0 + 18), up)
        draw.text((x0 + 4, y0), label, fill=(40, 48, 66, 255))

    bg.convert("RGB").save(out_path)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    poses = [
        ("f0", 0.0, False, False, False, False, False, False),
        ("f1", 1.0, False, False, False, False, False, False),
        ("f2", 0.0, False, False, False, False, False, False),
        ("f3", -1.0, False, False, False, False, False, False),
        ("cast_right_f0", 0.0, True, False, False, False, False, False),
        ("cast_right_f1", 1.0, True, False, False, False, False, False),
        ("cast_right_f3", -1.0, True, False, False, False, False, False),
        ("cast_left_f0", 0.0, False, True, False, False, False, False),
        ("cast_left_f1", 1.0, False, True, False, False, False, False),
        ("cast_left_f3", -1.0, False, True, False, False, False, False),
        ("cast_both_f0", 0.0, True, True, False, False, False, False),
        ("cast_both_f1", 1.0, True, True, False, False, False, False),
        ("cast_both_f3", -1.0, True, True, False, False, False, False),
        ("sky_right_f0", 0.0, False, False, True, False, False, False),
        ("sky_right_f1", 1.0, False, False, True, False, False, False),
        ("sky_right_f3", -1.0, False, False, True, False, False, False),
        ("sky_left_f0", 0.0, False, False, False, True, False, False),
        ("sky_left_f1", 1.0, False, False, False, True, False, False),
        ("sky_left_f3", -1.0, False, False, False, True, False, False),
        ("sky_both_f0", 0.0, False, False, True, True, False, False),
        ("sky_both_f1", 1.0, False, False, True, True, False, False),
        ("sky_both_f3", -1.0, False, False, True, True, False, False),
        ("lob_right_f0", 0.0, False, False, False, False, True, False),
        ("lob_right_f1", 1.0, False, False, False, False, True, False),
        ("lob_right_f3", -1.0, False, False, False, False, True, False),
        ("lob_left_f0", 0.0, False, False, False, False, False, True),
        ("lob_left_f1", 1.0, False, False, False, False, False, True),
        ("lob_left_f3", -1.0, False, False, False, False, False, True),
        ("lob_both_f0", 0.0, False, False, False, False, True, True),
        ("lob_both_f1", 1.0, False, False, False, False, True, True),
        ("lob_both_f3", -1.0, False, False, False, False, True, True),
    ]
    built: list[tuple[str, np.ndarray]] = []
    for name, swing, cast_right, cast_left, sky_right, sky_left, lob_right, lob_left in poses:
        vol, emis = build_golem_frame(
            swing,
            cast_right=cast_right,
            cast_left=cast_left,
            sky_right=sky_right,
            sky_left=sky_left,
            lob_right=lob_right,
            lob_left=lob_left,
        )
        runs = thin_runs(vol)
        if runs:
            print(f"warning [{name}]: thin_runs at slices {runs}")
        out_strip = OUT_DIR / f"golem_wizard_{name}.png"
        out_emis = OUT_DIR / f"golem_wizard_{name}_emissive.png"
        save_strip(vol, out_strip)
        save_strip(emis, out_emis)
        built.append((name, vol))
        print(f"wrote {vol.shape[0]} slices ({vol.shape[2]}x{vol.shape[1]}) -> {out_strip}")

    prev_path = OUT_DIR / "golem_wizard_preview.png"
    build_preview(built, prev_path)
    print(f"preview -> {prev_path}")


if __name__ == "__main__":
    main()
