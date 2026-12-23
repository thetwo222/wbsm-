#!/usr/bin/env python3
"""Generate the two semi-transparent grey panel backgrounds (exact pixel size).

Client Wasm nodes have no RGBA fill property: `Backdrop` only draws opaque
black under text, and Image nodes draw pictures at their native pixel size.
So each panel gets a matching-size RGBA PNG with a 1px lighter border.
"""

from __future__ import annotations

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MOD = Path("G:/VERA20K/Mods/ceshi")

PANELS = {
    "panel_bg.png": (260, 124),
    "panel_multi_bg.png": (340, 226),
}

FILL = (46, 46, 46, 190)     # semi-transparent dark grey (~75% opaque)
BORDER = (115, 115, 115, 215)  # subtle lighter grey 1px frame


def png_chunk(tag: bytes, data: bytes) -> bytes:
    return (
        struct.pack(">I", len(data))
        + tag
        + data
        + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    )


def make_png(width: int, height: int) -> bytes:
    rows = bytearray()
    for y in range(height):
        rows.append(0)  # PNG filter type 0
        for x in range(width):
            color = BORDER if (x == 0 or y == 0 or x == width - 1 or y == height - 1) else FILL
            rows.extend(color)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", zlib.compress(bytes(rows), 9))
        + png_chunk(b"IEND", b"")
    )


def main() -> None:
    for name, (w, h) in PANELS.items():
        data = make_png(w, h)
        (ROOT / name).write_bytes(data)
        if MOD.is_dir():
            (MOD / name).write_bytes(data)
        print(f"{name}: {w}x{h}, {len(data)} bytes")


if __name__ == "__main__":
    main()
