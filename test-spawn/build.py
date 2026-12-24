#!/usr/bin/env python3
"""Build the standalone `test_spawn.wasm` co-pilot from AssemblyScript.

Same VERA20K Wasm rules as the main panel: no `start` section, `__as_start`
injected at the entry of each exported callback. In addition this module
declares a `vera.delivery` area so it can receive `client_on_events`.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "test_spawn.raw.wasm"
OUT = ROOT / "test_spawn.wasm"

sys.path.insert(0, str(ROOT.parent))
from build import read_leb, write_leb, read_name, parse, exports_of  # noqa: E402

DELIVERY_NAME = b"vera.delivery"
# 32-byte ClientEventRecord + 256-byte MAX_NOTIFY_BYTES, 8-byte aligned.
DELIVERY_OFFSET = 4096
DELIVERY_BYTES = 288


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
                    local_groups, k = read_leb(body, 0)
                    for _ in range(local_groups):
                        _, k = read_leb(body, k)
                        k += 1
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
    return 0


if __name__ == "__main__":
    sys.exit(main())
