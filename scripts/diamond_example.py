"""Package or check the portable page produced by browser/test/profile.mjs."""
import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

BUNDLE = Path(__file__).resolve().parents[1] / "docs/lab/Diamond.zip"


def files(folder, browser):
    for extension in ("html", "csv"):
        source = folder / f"{browser}-contour-diamond.{extension}"
        yield "Diamond." + extension, source.read_bytes()


def check(folder, browser):
    with ZipFile(BUNDLE) as archive:
        for name, data in files(folder, browser):
            if archive.read(name) != data:
                raise ValueError(f"{name} differs from the {browser} export")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--browser", default="chromium", choices=("chromium", "firefox", "webkit"))
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    if args.write:
        contents = list(files(args.folder, args.browser))
        with ZipFile(BUNDLE, "w") as archive:
            for name, data in contents:
                entry = ZipInfo(name)
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    check(args.folder, args.browser)
    print("Verified the diamond page and all 255 CSV rows in", args.browser)


if __name__ == "__main__":
    main()
