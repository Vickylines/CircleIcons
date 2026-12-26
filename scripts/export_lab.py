"""Bundle the six sets of Android-rendered images as one offline desktop preview."""
import argparse
import base64
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ("paper", "orbit", "cloud", "flower", "ticket", "film")
ROLES = ("source", "launcher", "round", "glyph")


def main():
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--images", type=Path)
    group.add_argument("--serial", help="Emulator after LabTest.samplesAndTints has run")
    parser.add_argument("--out", type=Path, default=ROOT / "artifacts/icon-lab.html")
    args = parser.parse_args()

    def inline(filename):
        if args.images:
            image = (args.images / filename).read_bytes()
        else:
            image = subprocess.check_output([
                "adb", "-s", args.serial, "exec-out", "run-as",
                "com.yusd.circleicons.lab", "cat", "files/" + filename])
        if not image.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("Run the debug lab tests before exporting " + filename)
        return "data:image/png;base64," + base64.b64encode(image).decode("ascii")

    data = {name: {role: inline(f"{name}-{role}.png") for role in ROLES} for name in SAMPLES}
    html = (ROOT / "lab/preview.html").read_text(encoding="utf-8")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(html.replace("/* ANDROID_RENDERS */", json.dumps(data)), encoding="utf-8")
    print(args.out)


if __name__ == "__main__":
    main()
