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


def verify(archive):
    images = {f"res/drawable-nodpi/ci_{layer}.png": 432
              for layer in ("background", "foreground", "themed")}
    for density, size in (("mdpi", 24), ("hdpi", 36), ("xhdpi", 48), ("xxhdpi", 72), ("xxxhdpi", 96)):
        images[f"res/drawable-{density}/ic_ci_notification.png"] = size
        images[f"res/mipmap-{density}/ic_ci_launcher.png"] = size * 2
    layouts = {f"res/mipmap-anydpi-v{api}/ic_ci_launcher.xml": api for api in (26, 33)}
    expected = set(images) | set(layouts) | {"README.txt"}
    with zipfile.ZipFile(archive) as pack:
        if len(pack.namelist()) != len(expected) or set(pack.namelist()) != expected or pack.testzip():
            raise ValueError("Expected 16 intact resources and instructions")
        for path, side in images.items():
            data = pack.read(path)
            if data[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack(">II", data[16:24]) != (side, side):
                raise ValueError(f"Expected a {side} px PNG in {path}")
        for path, api in layouts.items():
            xml = ElementTree.fromstring(pack.read(path))
            parts = {"background": "ci_background", "foreground": "ci_foreground"}
            if api >= 33:
                parts["monochrome"] = "ci_themed"
            refs = {item.tag: item.attrib["{http://schemas.android.com/apk/res/android}drawable"] for item in xml}
            if xml.tag != "adaptive-icon" or refs != {k: "@drawable/" + v for k, v in parts.items()}:
                raise ValueError("Unexpected adaptive layers in " + path)
    print(archive.name, "PASS 13 PNG dimensions, two adaptive XML layouts and ZIP integrity")


def run_device(archive, serial):
    subprocess.run([str(GRADLE), "-p", str(PROBE), "--max-workers=2",
                    "-Ppack=" + str(archive.resolve()), "assembleDebug"], cwd=ROOT, check=True)
    apk, = (PROBE / "build/outputs/apk/debug").glob("*.apk")
    adb = ["adb", "-s", serial]
    subprocess.run([*adb, "install", "-r", str(apk)], check=True)
    log = subprocess.check_output([*adb, "shell", "am", "instrument", "-w", PACKAGE + "/.PackCheck"],
                                  text=True, encoding="utf-8", errors="replace")
    print(log)
    if "resources=PASS" not in log or "matchedAlphaPixels=18576" not in log:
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
