"""Batch-convert lightweight EU5 UI .dds icons to compressed WebP files."""
import json
import os
import sys
from pathlib import Path
from PIL import Image

ICON_CATEGORIES = [
    "societal_values",
    "laws",
    "government_reforms",
    "policies",
    "privileges",
    "modifiers",
    "resources",
    "age",
    "situations",
    "disasters",
]

MAX_SIZE = 64


def main() -> None:
    if len(sys.argv) < 3:
        print("Usage: python convert_icons.py <game_dir> <output_icons_dir>", file=sys.stderr)
        sys.exit(1)

    game_dir = Path(sys.argv[1])
    out_dir = Path(sys.argv[2])
    out_dir.mkdir(parents=True, exist_ok=True)

    icon_roots = [
        game_dir / "main_menu" / "gfx" / "interface" / "icons",
        game_dir / "in_game" / "gfx" / "interface" / "icons",
    ]
    dlc_root = game_dir / "dlc"
    if dlc_root.exists():
        for dlc_dir in sorted(dlc_root.iterdir()):
            if dlc_dir.is_dir():
                icon_roots.append(dlc_dir / "main_menu" / "gfx" / "interface" / "icons")
                icon_roots.append(dlc_dir / "in_game" / "gfx" / "interface" / "icons")

    manifest: dict[str, dict[str, str]] = {}
    total_converted = 0
    total_skipped = 0
    total_bytes = 0

    for category in ICON_CATEGORIES:
        cat_map: dict[str, str] = {}
        cat_out = out_dir / category
        cat_out.mkdir(parents=True, exist_ok=True)

        for root in icon_roots:
            src_dir = root / category
            if not src_dir.exists():
                continue

            for dds_path in src_dir.glob("*.dds"):
                stem = dds_path.stem.lower()
                if stem in cat_map:
                    continue

                out_path = cat_out / f"{stem}.webp"
                rel_web_path = f"icons/{category}/{stem}.webp"

                try:
                    if not out_path.exists() or out_path.stat().st_mtime < dds_path.stat().st_mtime:
                        with Image.open(dds_path) as im:
                            rgba = im.convert("RGBA")
                            if rgba.width > MAX_SIZE or rgba.height > MAX_SIZE:
                                rgba.thumbnail((MAX_SIZE, MAX_SIZE), Image.Resampling.LANCZOS)
                            rgba.save(out_path, "WEBP", quality=85, method=4)
                        total_converted += 1
                    else:
                        total_skipped += 1

                    total_bytes += out_path.stat().st_size
                    cat_map[stem] = rel_web_path
                except Exception as exc:
                    print(f"[warn] Failed converting {dds_path.name}: {exc}", file=sys.stderr)

        manifest[category] = cat_map

    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    total_icons = sum(len(v) for v in manifest.values())
    mb = total_bytes / (1024 * 1024)
    print(
        f"Icons ready: {total_icons} total ({total_converted} converted, {total_skipped} cached), {mb:.2f} MB"
    )


if __name__ == "__main__":
    main()
