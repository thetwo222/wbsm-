#!/usr/bin/env python3
"""Generate the bitmap assets used by ui.wasm.

Small pixel icons (pickaxe, lightning, up/down triangle toggle), clickable
row outlines, and semi-transparent panel backdrops are external PNGs; all
labels are plain text glyphs drawn by the engine's font.
"""

from __future__ import annotations

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent

PALETTE = {
    ".": (0, 0, 0, 0),          # transparent
    "K": (115, 115, 115, 215),  # panel border
    "F": (46, 46, 46, 190),     # panel fill
    "R": (111, 184, 255, 210),  # clickable row outline (matches blue labels)
    "G": (255, 208, 56, 255),   # gold icon body
    "W": (255, 240, 160, 255),  # gold highlight
    "D": (170, 125, 30, 255),   # gold shadow
    "B": (168, 116, 62, 255),   # wooden handle
    "S": (108, 72, 38, 255),    # handle shadow
}

PICK_ICON = [
    "................",
    "................",
    "..GGG......GGG..",
    ".GWWWG....GWWWG.",
    ".GGWWGGGGGGWWGG.",
    "..DDD..BB..DDD..",
    ".......BB.......",
    ".......BB.......",
    ".......BS.......",
    "......BSB.......",
    "......BS........",
    ".....BSB........",
    ".....BS.........",
    "....BSB.........",
    "....BS..........",
    "................",
]

BOLT_ICON = [
    "....GGGG....",
    "...GWWWG....",
    "..GWWWG.....",
    "..GWWG......",
    ".GWWGGGGGG..",
    ".GWWWWWWWG..",
    "...GGGGWWG..",
    "......GWWG..",
    ".....GWWG...",
    "....GWWG....",
    "...GWWG.....",
    "..GWWG......",
    "..GGG.......",
    "............",
]


def png_chunk(kind: bytes, data: bytes) -> bytes:
    return (
        struct.pack(">I", len(data))
        + kind
        + data
        + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    )


def write_png(path: Path, rows: list[str], palette: dict[str, tuple[int, int, int, int]]) -> None:
    h = len(rows)
    w = len(rows[0])
    assert h > 0 and all(len(r) == w for r in rows)
    raw = bytearray()
    for row in rows:
        raw.append(0)  # filter: None
        for ch in row:
            raw.extend(palette[ch])
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + png_chunk(b"IEND", b"")
    )


def solid_panel(w: int, h: int) -> list[str]:
    return [
        "".join("K" if (x in (0, w - 1) or y in (0, h - 1)) else "F"
                for x in range(w))
        for y in range(h)
    ]


def outline_box(w: int, h: int) -> list[str]:
    return [
        "".join("R" if (x in (0, w - 1) or y in (0, h - 1)) else "."
                for x in range(w))
        for y in range(h)
    ]


ARROW_DOWN = [
    "..................",
    "..................",
    ".GGGGGGGGGGGGGGGG.",
    ".GWWWWWWWWWWWWWWG.",
    "..GWWWWWWWWWWWWG..",
    "..GWWWWWWWWWWWWG..",
    "...GWWWWWWWWWWG...",
    "...GWWWWWWWWWWG...",
    "....GWWWWWWWWG....",
    "....GWWWWWWWWG....",
    ".....GWWWWWWG.....",
    ".....GWWWWWWG.....",
    "......GWWWWG......",
    "......GWWWWG......",
    ".......GWWG.......",
    "........GG........",
    "..................",
    "..................",
]

ARROW_UP = list(reversed(ARROW_DOWN))


if __name__ == "__main__":
    write_png(ROOT / "panel_bg.png", solid_panel(260, 124), PALETTE)
    write_png(ROOT / "stats_bg.png", solid_panel(220, 172), PALETTE)
    write_png(ROOT / "row_box_3.png", outline_box(50, 14), PALETTE)
    write_png(ROOT / "row_box_4.png", outline_box(64, 14), PALETTE)
    write_png(ROOT / "pick_icon.png", PICK_ICON, PALETTE)
    write_png(ROOT / "bolt_icon.png", BOLT_ICON, PALETTE)
    write_png(ROOT / "arrow_down.png", ARROW_DOWN, PALETTE)
    write_png(ROOT / "arrow_up.png", ARROW_UP, PALETTE)
    print("Generated panel_bg.png, stats_bg.png, row_box_3.png, row_box_4.png, "
          "pick_icon.png, bolt_icon.png, arrow_down.png, arrow_up.png")
