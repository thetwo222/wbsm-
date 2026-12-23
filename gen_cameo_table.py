#!/usr/bin/env python3
"""Generate assembly/cameo_table.ts from the game's and the mod's artmd.ini.

The Wasm host's client_rules_get only exposes the merged rules INI, not the
art INI where TechnoType `Cameo=` lives. Baking the resolved cameo ids into
the module lets the panel show the exact sidebar cameo without any external
PNG or custom exe.

Resolution mirrors `ArtData::resolve_declared_cameo_id` in the engine:
  base_art_id = rules [TYPE] Image= (if present and not XX), else TYPE
  cameo = art [base_art_id] Cameo=, else art [TYPE] Cameo=, else XXICON

Section headers in artmd.ini may carry trailing comments (`[GI] ; GI`), and
Cameo values may be `NAME.SHP` or `AAA;BBB`; both are handled here.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SOURCES = [
    ROOT / "artmd-stock.ini" / "extract" / "artmd.ini",
    Path("G:/VERA20K/Mods/ceshi/artmd.ini"),
]
RULES = Path("G:/VERA20K/Mods/ceshi/rulesmd.ini")
TYPE_LISTS = (
    "BUILDINGTYPES", "INFANTRYTYPES", "VEHICLETYPES",
    "AIRCRAFTTYPES", "NAVALTYPES",
)
IDENT = re.compile(r"[A-Z0-9_\-]{2,32}")


def parse_ini(path: Path) -> dict[str, dict[str, str]]:
    """Parse an INI into {SECTION: {KEY: VALUE}}, tolerating trailing comments."""
    out: dict[str, dict[str, str]] = {}
    section = ""
    for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith(";") or line.startswith("#"):
            continue
        m = re.match(r"^\[([^\]]+)\]", line)
        if m:
            section = m.group(1).strip().upper()
            if section.startswith("#"):
                section = ""
            else:
                out.setdefault(section, {})
            continue
        if not section or "=" not in line:
            continue
        key, value = line.split("=", 1)
        out[section][key.strip().upper()] = value.split(";", 1)[0].strip()
    return out


def clean_id(value: str) -> str:
    stem = value.strip().upper()
    if stem.endswith(".SHP"):
        stem = stem[:-4]
    return stem if IDENT.fullmatch(stem) else ""


def fnv1a(text: str) -> int:
    h = 0x811C9DC5
    for b in text.encode("ascii"):
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return h or 1


def u32(v: int) -> list[int]:
    return [v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >> 24) & 0xFF]


def u16(v: int) -> list[int]:
    return [v & 0xFF, (v >> 8) & 0xFF]


def main() -> None:
    rules = parse_ini(RULES)
    art: dict[str, dict[str, str]] = {}
    for path in SOURCES:
        if path.exists():
            for section, values in parse_ini(path).items():
                art.setdefault(section, {}).update(values)

    cameo_of: dict[str, str] = {}
    for section, values in art.items():
        stem = clean_id(values.get("CAMEO", ""))
        if stem:
            cameo_of[section] = stem

    types: set[str] = set()
    for list_section in TYPE_LISTS:
        for raw in rules.get(list_section, {}).values():
            for item in raw.split(","):
                name = item.strip().upper()
                if IDENT.fullmatch(name):
                    types.add(name)
    # Also include art sections that declare Cameo= even when the INI lists do
    # not reference them (e.g. unused/alternate buildings like GARADR).
    types.update(cameo_of.keys())

    items: list[tuple[str, str]] = []
    for type_id in sorted(types):
        image = clean_id(rules.get(type_id, {}).get("IMAGE", ""))
        base = image if image and image != "XX" else type_id
        stem = cameo_of.get(base) or cameo_of.get(type_id) or "XXICON"
        items.append((type_id, stem))

    # Compact static binary blob, placed in Wasm linear memory via memory.data:
    #   u32 count
    #   count * 12 bytes, sorted by hash:
    #     u32 hash, u16 sec_off, u16 stem_off, u8 sec_len, u8 stem_len, u16 pad
    #   pool: deduplicated uppercase section names + cameo stems
    pool = bytearray()
    offsets: dict[str, int] = {}

    def intern(text: str) -> int:
        if text not in offsets:
            offsets[text] = len(pool)
            pool.extend(text.encode("ascii"))
        return offsets[text]

    records: list[tuple[int, int, int, int, int]] = []
    for section, stem in items:
        sec_off = intern(section)
        stem_off = intern(stem)
        records.append((fnv1a(section), sec_off, stem_off, len(section), len(stem)))
    records.sort(key=lambda r: r[0])

    blob = bytearray(u32(len(records)))
    for h, sec_off, stem_off, sec_len, stem_len in records:
        blob.extend(u32(h))
        blob.extend(u16(sec_off))
        blob.extend(u16(stem_off))
        blob.append(sec_len)
        blob.append(stem_len)
        blob.extend(u16(0))
    blob.extend(pool)

    # Print a byte array as a TypeScript literal (16 bytes per line).
    lines = [", ".join(str(b) for b in blob[i:i + 16]) for i in range(0, len(blob), 16)]
    text = (
        "// Generated by gen_cameo_table.py from artmd.ini (stock + mod).\n"
        "// Static binary blob in linear memory: O(log n) binary search by FNV-1a hash,\n"
        "// no UTF-16 string runtime calls in the per-frame hot path.\n"
        "export const CAMEO_COUNT: i32 = " + str(len(records)) + ";\n"
        "export const CAMEO_BLOB: usize = memory.data<u8>([\n  "
        + ",\n  ".join(lines)
        + "\n], 4);\n"
    )
    (ROOT / "assembly" / "cameo_table.ts").write_text(text, encoding="utf-8")
    distinct = len(set(v for _, v in items))
    print(f"Wrote {len(items)} TechnoType cameos ({distinct} distinct), {len(blob)} bytes of static data")


if __name__ == "__main__":
    main()
