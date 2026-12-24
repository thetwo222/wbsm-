#!/usr/bin/env python3
"""Build ui.wasm from AssemblyScript and adapt it to VERA20K's Wasm rules.

VERA20K rejects a Wasm `start` section, so asc is invoked with
`--exportStart __as_start` and this script injects `call __as_start` at the
entry of client_init / client_on_start / client_on_render instead.
"""

from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "ui.raw.wasm"
OUT = ROOT / "ui.wasm"
# Auto-deploy every build into the active mod folder (replaces ui.wasm + assets).
DEPLOY_DIR = Path(r"G:\VERA20K\Mods\ceshi")
ASSETS = ("ui.wasm", "panel_bg.png", "stats_bg.png", "row_box_3.png", "row_box_4.png",
          "pick_icon.png", "bolt_icon.png", "arrow_down.png", "arrow_up.png")
# Retired assets (auto-removed from the mod folder on build).
RETIRED_ASSETS = ("row_box.png",)

# `client_on_events` delivers click events; the delivery area must fit one
# record (32 bytes) plus the largest event data (256 bytes).
DELIVERY_NAME = b"vera.delivery"
DELIVERY_OFFSET = 4096
DELIVERY_BYTES = 288


def read_leb(b: bytes, i: int) -> tuple[int, int]:
    result = 0
    shift = 0
    while True:
        x = b[i]
        i += 1
        result |= (x & 0x7F) << shift
        shift += 7
        if not (x & 0x80):
            return result, i


def write_leb(n: int) -> bytes:
    out = bytearray()
    while True:
        x = n & 0x7F
        n >>= 7
        if n:
            out.append(x | 0x80)
        else:
            out.append(x)
            return bytes(out)


def read_name(b: bytes, i: int) -> tuple[str, int]:
    n, i = read_leb(b, i)
    return b[i : i + n].decode("utf-8"), i + n


def parse(b: bytes) -> tuple[list[tuple[int, bytes]], int]:
    """Return (section_id, payload) pairs and number of imported functions."""
    assert b[:8] == b"\x00asm\x01\x00\x00\x00", "not a wasm module"
    i = 8
    sections: list[tuple[int, bytes]] = []
    imported_funcs = 0
    while i < len(b):
        sid = b[i]
        i += 1
        size, i = read_leb(b, i)
        payload = b[i : i + size]
        i += size
        sections.append((sid, payload))
        if sid == 2:
            count, j = read_leb(payload, 0)
            for _ in range(count):
                _, j = read_name(payload, j)
                _, j = read_name(payload, j)
                kind = payload[j]
                j += 1
                if kind == 0:
                    _, j = read_leb(payload, j)
                    imported_funcs += 1
                elif kind == 1:
                    j += 1
                    _, j = read_leb(payload, j)
                elif kind == 2:
                    _, j = read_leb(payload, j)
                    j += 1
                    _, j = read_leb(payload, j)
                elif kind == 3:
                    j += 2
    return sections, imported_funcs


def exports_of(payload: bytes) -> dict[str, int]:
    count, j = read_leb(payload, 0)
    out: dict[str, int] = {}
    for _ in range(count):
        name, j = read_name(payload, j)
        kind = payload[j]
        j += 1
        idx, j = read_leb(payload, j)
        if kind == 0:
            out[name] = idx
    return out


def patch(b: bytes) -> bytes:
    sections, imported_funcs = parse(b)
    exports = {}
    for sid, payload in sections:
        if sid == 7:
            exports = exports_of(payload)
    start_idx = exports["__as_start"]
    targets = {"client_init", "client_on_start", "client_on_events", "client_on_render"}
    target_bodies = {exports[name] - imported_funcs for name in targets if name in exports}

    call_bytes = b"\x10" + write_leb(start_idx)
    patched_sections: list[bytes] = []
    for sid, payload in sections:
        if sid == 10:
            count, j = read_leb(payload, 0)
            bodies = []
            for idx in range(count):
                size, j = read_leb(payload, j)
                body = payload[j : j + size]
                j += size
                if idx in target_bodies:
                    # Skip the locals vector to reach the first instruction.
                    local_groups, k = read_leb(body, 0)
                    for _ in range(local_groups):
                        _, k = read_leb(body, k)
                        k += 1  # valtype
                    body = body[:k] + call_bytes + body[k:]
                bodies.append(write_leb(len(body)) + body)
            payload = write_leb(count) + b"".join(bodies)
        patched_sections.append(bytes([sid]) + write_leb(len(payload)) + payload)
    delivery = (
        b"\x01"
        + DELIVERY_OFFSET.to_bytes(4, "little")
        + DELIVERY_BYTES.to_bytes(4, "little")
    )
    custom = write_leb(len(DELIVERY_NAME)) + DELIVERY_NAME + delivery
    patched_sections.append(b"\x00" + write_leb(len(custom)) + custom)
    return b"\x00asm\x01\x00\x00\x00" + b"".join(patched_sections)


def main() -> int:
    cmd = [
        "cmd", "/c", "npx", "asc", "assembly/index.ts", "--target", "release",
        "--noAssert", "--runtime", "stub", "--initialMemory", "2",
        "--exportStart", "__as_start", "--use", "abort=",
        "-o", str(RAW),
    ]
    subprocess.run(cmd, cwd=ROOT, check=True)
    OUT.write_bytes(patch(RAW.read_bytes()))
    RAW.unlink()
    print(f"Built {OUT} ({OUT.stat().st_size} bytes)")
    if DEPLOY_DIR.is_dir():
        for name in ASSETS:
            src = OUT if name == "ui.wasm" else ROOT / name
            if src.is_file():
                shutil.copyfile(src, DEPLOY_DIR / name)
                print(f"Deployed {DEPLOY_DIR / name}")
        for name in RETIRED_ASSETS:
            for path in (DEPLOY_DIR / name, ROOT / name):
                if path.is_file():
                    path.unlink()
                    print(f"Removed retired {path}")
        return 0
    print(f"Deploy skipped: {DEPLOY_DIR} not found", file=sys.stderr)
    return 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
