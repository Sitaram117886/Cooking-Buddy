"""Deterministic local culinary background pattern builder for Cooking Buddy.

Reads the immutable approved culinary line-art master from
`docs/design-assets/culinary-background-master.jpg`, extracts anti-aliased alpha
linework in the exact approved dark warm orange-brown ink (#7a4a2d) without redrawing,
segments intact motifs (excluding only the clipped right-edge fragment), packs them
into a 1440x1440 toroidal seamless tile with spring relaxation, and encodes a single
lossless WebP asset to `public/assets/backgrounds/culinary-pattern.webp`.

Uses only the Python 3 standard library, macOS `sips`, and `cwebp`.
Preserves all recipe illustrations (`public/assets/illustrations/`), source CSV,
and recipe chunks untouched.
"""

from __future__ import annotations

import collections
import math
import pathlib
import random
import struct
import subprocess
import tempfile
import zlib

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
MASTER_PATH = REPO_ROOT / "docs" / "design-assets" / "culinary-background-master.jpg"
OUTPUT_WEBP = REPO_ROOT / "public" / "assets" / "backgrounds" / "culinary-pattern.webp"

TILE_SIZE = 1440
INK_RGB = (122, 74, 45)  # #7a4a2d — exact measured ink colour from approved master
RNG_SEED = 777


def write_rgba_png(path: pathlib.Path, width: int, height: int, pixels: bytes | bytearray) -> None:
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(pixels[y * stride : (y + 1) * stride])

    def chunk(ctype: bytes, payload: bytes) -> bytes:
        body = ctype + payload
        return struct.pack(">I", len(payload)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 6))
        + chunk(b"IEND", b"")
    )
    path.write_bytes(png)


def decode_bmp_alpha(bmp_path: pathlib.Path) -> tuple[int, int, list[list[int]]]:
    data = bmp_path.read_bytes()
    offset = struct.unpack_from("<I", data, 10)[0]
    width, h_signed = struct.unpack_from("<ii", data, 18)
    height = abs(h_signed)
    top_down = h_signed < 0
    bpp = struct.unpack_from("<H", data, 28)[0]
    bytes_pp = bpp // 8
    stride = ((width * bpp + 31) // 32) * 4

    alpha_grid = [[0] * width for _ in range(height)]
    for row_idx in range(height):
        y = row_idx if top_down else (height - 1 - row_idx)
        base = offset + row_idx * stride
        for x in range(width):
            p = base + x * bytes_pp
            b, g, r = data[p], data[p + 1], data[p + 2]
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum < 232.0:
                a = max(0.0, min(1.0, (232.0 - lum) / (232.0 - 92.0)))
                alpha_grid[y][x] = int(round(a * 255))
    return width, height, alpha_grid


def segment_intact_motifs(
    width: int, height: int, alpha_grid: list[list[int]]
) -> tuple[list[dict[str, object]], list[dict[str, object]], int]:
    ink_mask = [[alpha_grid[y][x] >= 45 for x in range(width)] for y in range(height)]
    rad = 3

    horiz = [[False] * width for _ in range(height)]
    for y in range(height):
        cnt = sum(1 for x in range(min(rad + 1, width)) if ink_mask[y][x])
        for x in range(width):
            horiz[y][x] = cnt > 0
            if x + rad + 1 < width and ink_mask[y][x + rad + 1]:
                cnt += 1
            if x - rad >= 0 and ink_mask[y][x - rad]:
                cnt -= 1

    dil = [[False] * width for _ in range(height)]
    for x in range(width):
        cnt = sum(1 for y in range(min(rad + 1, height)) if horiz[y][x])
        for y in range(height):
            dil[y][x] = cnt > 0
            if y + rad + 1 < height and horiz[y + rad + 1][x]:
                cnt += 1
            if y - rad >= 0 and horiz[y - rad][x]:
                cnt -= 1

    vis = [[False] * width for _ in range(height)]
    raw_comps: list[dict[str, object]] = []
    for y in range(height):
        for x in range(width):
            if dil[y][x] and not vis[y][x]:
                q = collections.deque([(x, y)])
                vis[y][x] = True
                pts: list[tuple[int, int, int]] = []
                x0 = x1 = x
                y0 = y1 = y
                touches_edge = False
                while q:
                    cx, cy = q.popleft()
                    a = alpha_grid[cy][cx]
                    if a > 0:
                        pts.append((cx, cy, a))
                        if cx < x0:
                            x0 = cx
                        if cx > x1:
                            x1 = cx
                        if cy < y0:
                            y0 = cy
                        if cy > y1:
                            y1 = cy
                        if cx <= 1 or cx >= width - 2 or cy <= 1 or cy >= height - 2:
                            touches_edge = True
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < width and 0 <= ny < height and dil[ny][nx] and not vis[ny][nx]:
                            vis[ny][nx] = True
                            q.append((nx, ny))
                if len(pts) >= 25:
                    raw_comps.append(
                        {"x0": x0, "y0": y0, "x1": x1, "y1": y1, "pts": pts, "edge": touches_edge}
                    )

    def bbox_dist(a: dict[str, object], b: dict[str, object]) -> float:
        ax0, ay0, ax1, ay1 = int(a["x0"]), int(a["y0"]), int(a["x1"]), int(a["y1"])  # type: ignore[arg-type]
        bx0, by0, bx1, by1 = int(b["x0"]), int(b["y0"]), int(b["x1"]), int(b["y1"])  # type: ignore[arg-type]
        dx = max(0, max(ax0 - bx1, bx0 - ax1))
        dy = max(0, max(ay0 - by1, by0 - ay1))
        return math.hypot(dx, dy)

    # Merge only genuine detached sub-parts (steam wisps, utensil pairs, chopsticks, tomato slice)
    merged = True
    while merged:
        merged = False
        for i in range(len(raw_comps)):
            for j in range(i + 1, len(raw_comps)):
                a, b = raw_comps[i], raw_comps[j]
                apts: list[tuple[int, int, int]] = a["pts"]  # type: ignore[assignment]
                bpts: list[tuple[int, int, int]] = b["pts"]  # type: ignore[assignment]
                small, big = (a, b) if len(apts) < len(bpts) else (b, a)
                spts: list[tuple[int, int, int]] = small["pts"]  # type: ignore[assignment]
                bgpts: list[tuple[int, int, int]] = big["pts"]  # type: ignore[assignment]
                d = bbox_dist(a, b)
                if (len(spts) < 180 and len(bgpts) > 900 and d <= 14) or (
                    len(spts) < 650 and d <= 6
                ):
                    bgpts.extend(spts)
                    big["x0"] = min(int(big["x0"]), int(small["x0"]))  # type: ignore[arg-type]
                    big["y0"] = min(int(big["y0"]), int(small["y0"]))  # type: ignore[arg-type]
                    big["x1"] = max(int(big["x1"]), int(small["x1"]))  # type: ignore[arg-type]
                    big["y1"] = max(int(big["y1"]), int(small["y1"]))  # type: ignore[arg-type]
                    big["edge"] = bool(big["edge"]) or bool(small["edge"])
                    raw_comps.remove(small)
                    merged = True
                    break
            if merged:
                break

    intact = [c for c in raw_comps if not c["edge"]]
    clipped_count = sum(1 for c in raw_comps if c["edge"])

    dishes: list[dict[str, object]] = []
    leaves: list[dict[str, object]] = []
    for idx, c in enumerate(intact):
        x0, y0, x1, y1 = int(c["x0"]), int(c["y0"]), int(c["x1"]), int(c["y1"])  # type: ignore[arg-type]
        pts_list: list[tuple[int, int, int]] = c["pts"]  # type: ignore[assignment]
        mw = x1 - x0 + 1
        mh = y1 - y0 + 1
        is_leaf = mw <= 35 and mh <= 35 and len(pts_list) < 350
        local_pts = [(px - x0, py - y0, pa) for (px, py, pa) in pts_list]
        cx_m, cy_m = mw / 2.0, mh / 2.0
        radius = max(math.hypot(px - cx_m, py - cy_m) for px, py, pa in local_pts if pa >= 80) * 0.94
        sprite = {
            "id": idx,
            "w": mw,
            "h": mh,
            "r": radius,
            "leaf": is_leaf,
            "pts": local_pts,
        }
        if is_leaf:
            leaves.append(sprite)
        else:
            dishes.append(sprite)

    return dishes, leaves, clipped_count


def tor_delta(x1: float, y1: float, x2: float, y2: float) -> tuple[float, float]:
    dx = x1 - x2
    dy = y1 - y2
    if dx > TILE_SIZE / 2:
        dx -= TILE_SIZE
    elif dx < -TILE_SIZE / 2:
        dx += TILE_SIZE
    if dy > TILE_SIZE / 2:
        dy -= TILE_SIZE
    elif dy < -TILE_SIZE / 2:
        dy += TILE_SIZE
    return dx, dy


def build_toroidal_alpha(
    dishes: list[dict[str, object]], leaves: list[dict[str, object]]
) -> bytearray:
    rng = random.Random(RNG_SEED)
    dishes_sorted = sorted(dishes, key=lambda s: -float(s["r"]))  # type: ignore[arg-type]
    medium_dishes = dishes_sorted[14:]

    to_place: list[dict[str, object]] = []
    to_place.extend(dishes_sorted)
    p2_list = list(dishes_sorted)
    rng.shuffle(p2_list)
    to_place.extend(p2_list)
    p3_list = list(medium_dishes)
    rng.shuffle(p3_list)
    to_place.extend(p3_list)
    if leaves:
        for k in range(18):
            to_place.append(leaves[k % len(leaves)])

    placed: list[list[object]] = []
    for sprite in to_place:
        best: list[object] | None = None
        best_score = -1e9
        is_leaf = bool(sprite["leaf"])
        sr = float(sprite["r"])  # type: ignore[arg-type]
        sid = int(sprite["id"])  # type: ignore[arg-type]
        pad = 14.0 if is_leaf else 16.0
        min_twin_dist = 260.0 if is_leaf else 560.0

        for _ in range(420):
            cx = rng.uniform(0, TILE_SIZE)
            cy = rng.uniform(0, TILE_SIZE)
            ok = True
            min_clear = 1e9
            twin_penalty = 0.0
            for px_o, py_o, ps_o in placed:
                px, py = float(px_o), float(py_o)  # type: ignore[arg-type]
                ps: dict[str, object] = ps_o  # type: ignore[assignment]
                dx, dy = tor_delta(cx, cy, px, py)
                d = math.hypot(dx, dy)
                req = sr + float(ps["r"]) + pad  # type: ignore[arg-type]
                if d < req:
                    ok = False
                    break
                if int(ps["id"]) == sid:  # type: ignore[arg-type]
                    if d < min_twin_dist:
                        ok = False
                        break
                    if abs(dx) < 160 or abs(dy) < 160:
                        twin_penalty += 25.0
                if is_leaf and bool(ps["leaf"]) and d < 240.0:
                    ok = False
                    break
                clear = d - req
                if clear < min_clear:
                    min_clear = clear
            if ok:
                score = min(min_clear, 55.0) - twin_penalty
                if score > best_score:
                    best_score = score
                    best = [cx, cy, sprite]
                    if score >= 36.0:
                        break
        if best is not None:
            placed.append(best)

    # 40 iterations of gentle toroidal spring relaxation for balanced breathing room
    for it in range(40):
        step_scale = 0.28 * (1.0 - it / 45.0)
        forces = [[0.0, 0.0] for _ in placed]
        for i in range(len(placed)):
            xi, yi = float(placed[i][0]), float(placed[i][1])  # type: ignore[arg-type]
            si: dict[str, object] = placed[i][2]  # type: ignore[assignment]
            sir = float(si["r"])  # type: ignore[arg-type]
            for j in range(i + 1, len(placed)):
                xj, yj = float(placed[j][0]), float(placed[j][1])  # type: ignore[arg-type]
                sj: dict[str, object] = placed[j][2]  # type: ignore[assignment]
                sjr = float(sj["r"])  # type: ignore[arg-type]
                dx, dy = tor_delta(xi, yi, xj, yj)
                d = math.hypot(dx, dy) + 1e-6
                ideal = sir + sjr + (28.0 if (sir > 50 or sjr > 50) else 22.0)
                if d < ideal:
                    push = (ideal - d) * 0.55
                    fx, fy = (dx / d) * push, (dy / d) * push
                    forces[i][0] += fx
                    forces[i][1] += fy
                    forces[j][0] -= fx
                    forces[j][1] -= fy
                if int(si["id"]) == int(sj["id"]) and d < 540.0:  # type: ignore[arg-type]
                    push = (540.0 - d) * 0.08
                    fx, fy = (dx / d) * push, (dy / d) * push
                    forces[i][0] += fx
                    forces[i][1] += fy
                    forces[j][0] -= fx
                    forces[j][1] -= fy
        for i in range(len(placed)):
            placed[i][0] = (float(placed[i][0]) + forces[i][0] * step_scale) % TILE_SIZE  # type: ignore[arg-type]
            placed[i][1] = (float(placed[i][1]) + forces[i][1] * step_scale) % TILE_SIZE  # type: ignore[arg-type]

    tile_alpha = bytearray(TILE_SIZE * TILE_SIZE)
    for cx_o, cy_o, s_o in placed:
        cx, cy = float(cx_o), float(cy_o)  # type: ignore[arg-type]
        s: dict[str, object] = s_o  # type: ignore[assignment]
        ox = int(round(cx - float(s["w"]) / 2.0))  # type: ignore[arg-type]
        oy = int(round(cy - float(s["h"]) / 2.0))  # type: ignore[arg-type]
        pts: list[tuple[int, int, int]] = s["pts"]  # type: ignore[assignment]
        for lx, ly, a in pts:
            tx = (ox + lx) % TILE_SIZE
            ty = (oy + ly) % TILE_SIZE
            idx = ty * TILE_SIZE + tx
            if a > tile_alpha[idx]:
                tile_alpha[idx] = a

    print(f"Placed {len(placed)} motifs cleanly on {TILE_SIZE}x{TILE_SIZE} toroidal tile.")
    return tile_alpha


def main() -> int:
    if not MASTER_PATH.exists():
        raise FileNotFoundError(f"Approved master artwork missing: {MASTER_PATH}")

    OUTPUT_WEBP.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="cb-bg-") as tmp_dir:
        tmp = pathlib.Path(tmp_dir)
        bmp_path = tmp / "master.bmp"
        png_path = tmp / "tile.png"

        subprocess.check_call(
            ["sips", "-s", "format", "bmp", str(MASTER_PATH), "--out", str(bmp_path)],
            stdout=subprocess.DEVNULL,
        )
        width, height, alpha_grid = decode_bmp_alpha(bmp_path)
        dishes, leaves, clipped = segment_intact_motifs(width, height, alpha_grid)
        print(
            f"Segmented {len(dishes)} intact dishes/tools + {len(leaves)} leaves "
            f"(discarded {clipped} clipped edge fragment)."
        )

        tile_alpha = build_toroidal_alpha(dishes, leaves)
        tile_rgba = bytearray(TILE_SIZE * TILE_SIZE * 4)
        for i, a in enumerate(tile_alpha):
            p = i * 4
            tile_rgba[p] = INK_RGB[0]
            tile_rgba[p + 1] = INK_RGB[1]
            tile_rgba[p + 2] = INK_RGB[2]
            tile_rgba[p + 3] = a

        write_rgba_png(png_path, TILE_SIZE, TILE_SIZE, tile_rgba)
        subprocess.check_call(
            ["cwebp", "-quiet", "-lossless", "-z", "9", str(png_path), "-o", str(OUTPUT_WEBP)]
        )

    size_kb = OUTPUT_WEBP.stat().st_size / 1024.0
    print(f"Wrote {OUTPUT_WEBP.relative_to(REPO_ROOT)} ({TILE_SIZE}x{TILE_SIZE} lossless WebP, {size_kb:.1f} KB).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
