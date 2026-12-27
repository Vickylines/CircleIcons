"""Validate a complete CircleIcons project, then optionally compile and load it on Android."""
import argparse
import csv
from html.parser import HTMLParser
import io
from pathlib import Path
import re
import zipfile

from check_pack import DENSITIES, run_device, verify_files, verify_resources


class Sheet(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.images = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "a":
            self.links.append(attributes["href"])
        if tag == "img":
            self.images.append((attributes["src"], int(attributes["width"]), int(attributes["height"])))


def read_report(pack):
    with io.TextIOWrapper(pack.open("report.csv"), encoding="utf-8-sig", newline="") as stream:
        header, *rows = csv.reader(stream)
    group = len(DENSITIES)
    if header[:3] != ["资源名", "桌面图标", "通知图标"] or len(header) != 18:
        raise ValueError("Expected the project CSV header")
    if len(rows) % group or not group <= len(rows) <= group * 24:
        raise ValueError("Each resource needs five density rows")
    stems = []
    for pos in range(0, len(rows), group):
        key = rows[pos][0]
        stem = "ci_" + key
        if not re.fullmatch("[a-z][a-z0-9_]{0,31}", key) or stem in stems:
            raise ValueError(f"Invalid or repeated resource name: {key}")
        stems.append(stem)
        for row, (density, size) in zip(rows[pos:pos + group], DENSITIES):
            expected = [key, f"ic_{stem}_launcher", f"ic_{stem}_notification", density, str(size)]
            if len(row) != len(header) or row[:5] != expected:
                raise ValueError(f"Incorrect CSV entry for {key} {density}")
            if row[5] not in ("已修正", "原始缩图", "逐格编辑") or (row[5] == "逐格编辑" and size != 24):
                raise ValueError(f"Unexpected edit for {key} {density}")
            if any(not field.isdecimal() for field in row[6:16]):
                raise ValueError(f"Expected integer readings for {key} {density}")
            if row[5] == "原始缩图" and (row[8:10] != row[10:12] or row[12:16:2] != row[13:16:2]):
                raise ValueError(f"Unedited counts changed for {key} {density}")
    return stems


def verify_project(archive):
    with zipfile.ZipFile(archive) as pack:
        stems = read_report(pack)
        paths = {"README.txt", "report.csv", "index.html"}
        guide = pack.read("README.txt").decode("utf-8")
        sheet = Sheet()
        sheet.feed(pack.read("index.html").decode("utf-8"))
        sheet.close()
        images = []
        for stem in stems:
            paths.update(verify_resources(pack, stem))
            if f"@mipmap/ic_{stem}_launcher" not in guide or f"R.drawable.ic_{stem}_notification" not in guide:
                raise ValueError(f"Missing integration snippet for {stem}")
            images.append((f"res/mipmap-xxxhdpi/ic_{stem}_launcher.png", 78, 78))
            images.extend((f"res/drawable-{label}/ic_{stem}_notification.png", side, side)
                          for label, side in DENSITIES)
        if sheet.images != images or sheet.links != ["report.csv", "README.txt", *(x[0] for x in images)]:
            raise ValueError("Sample sheet links or pixel sizes differ from the resources")
        verify_files(pack, paths)
    print(archive.name, f"PASS {len(stems)} icons in one res tree, {len(paths)} entries, CSV, guide and samples")
    return len(stems)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("--serial", help="Install the resource probe on this test device")
    args = parser.parse_args()
    count = verify_project(args.archive)
    if args.serial:
        run_device(args.archive, args.serial, count)


if __name__ == "__main__":
    main()
