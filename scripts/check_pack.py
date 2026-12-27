"""Verify a downloaded lab fixture as files and optionally as an Android application."""
import argparse
import os
from pathlib import Path
import struct
import subprocess
import zipfile
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
GRADLE = ROOT / ("gradlew.bat" if os.name == "nt" else "gradlew")
PROBE = ROOT / "browser/probe"
PACKAGE = "com.yusd.circleicons.probe"


DENSITIES = (("mdpi", 24), ("hdpi", 36), ("xhdpi", 48), ("xxhdpi", 72), ("xxxhdpi", 96))
LAYER_TAG = "{http://schemas.android.com/apk/res/android}drawable"


def verify_resources(pack, stem):
    """Validate a single icon in a resource tree and return its complete file set."""
    images = {f"res/drawable-nodpi/{stem}_{layer}.png": 432
              for layer in ("background", "foreground", "themed")}
    for density, size in DENSITIES:
        images[f"res/drawable-{density}/ic_{stem}_notification.png"] = size
        images[f"res/mipmap-{density}/ic_{stem}_launcher.png"] = size * 2
    layouts = {f"res/mipmap-anydpi-v{api}/ic_{stem}_launcher.xml": api for api in (26, 33)}
    for path, side in images.items():
        data = pack.read(path)
        if data[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack(">II", data[16:24]) != (side, side):
            raise ValueError(f"Expected a {side} px PNG in {path}")
    for path, api in layouts.items():
        xml = ElementTree.fromstring(pack.read(path))
        expected = [("background", f"@drawable/{stem}_background"),
                    ("foreground", f"@drawable/{stem}_foreground")]
        if api >= 33:
            expected.append(("monochrome", f"@drawable/{stem}_themed"))
        if xml.tag != "adaptive-icon" or [(x.tag, x.attrib[LAYER_TAG]) for x in xml] != expected:
            raise ValueError("Unexpected adaptive layers in " + path)
    return set(images) | set(layouts)


def verify_files(pack, expected):
    if len(pack.namelist()) != len(expected) or set(pack.namelist()) != expected or pack.testzip():
        raise ValueError(f"Expected {len(expected)} unique, intact ZIP entries")


def verify(archive):
    with zipfile.ZipFile(archive) as pack:
        verify_files(pack, verify_resources(pack, "ci") | {"README.txt"})
    print(archive.name, "PASS 13 PNG dimensions, two adaptive XML layouts and ZIP integrity")


def run_device(archive, serial, count=1):
    subprocess.run([str(GRADLE), "-p", str(PROBE), "--max-workers=2",
                    "-Ppack=" + str(archive.resolve()), "assembleDebug"], cwd=ROOT, check=True)
    apk, = (PROBE / "build/outputs/apk/debug").glob("*.apk")
    adb = ["adb", "-s", serial]
    subprocess.run([*adb, "install", "-r", str(apk)], check=True)
    log = subprocess.check_output([*adb, "shell", "am", "instrument", "-w", PACKAGE + "/.PackCheck"],
                                  text=True, encoding="utf-8", errors="replace")
    print(log)
    alpha_count = count * sum(side * side for _, side in DENSITIES)
    readings = {line.split(": ", 1)[-1] for line in log.splitlines()}
    if not {"resources=PASS", f"icons={count}", f"matchedAlphaPixels={alpha_count}"} <= readings:
        raise RuntimeError("The resource probe failed")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("--serial", help="Build the fixture and run the resource probe on this test device")
    args = parser.parse_args()
    verify(args.archive)
    if args.serial:
        run_device(args.archive, args.serial)


if __name__ == "__main__":
    main()
