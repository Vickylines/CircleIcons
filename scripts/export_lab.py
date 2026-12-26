"""Bundle Android samples and the compiled renderer as one offline icon lab."""
import argparse
import base64
from html import escape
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
    parser.add_argument("--kernel", type=Path,
                        default=ROOT / "browser/build/generated/teavm/js/renderer.js")
    parser.add_argument("--api", type=int, help="Device API of a saved PNG set")
    args = parser.parse_args()
    if not args.kernel.is_file():
        parser.error("Build the browser renderer with ./gradlew -p browser generateJavaScript")

    api = args.api
    if args.serial:
        api = int(subprocess.check_output(["adb", "-s", args.serial, "shell",
                                           "getprop", "ro.build.version.sdk"]))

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
    folder = ROOT / "browser/src/js"
    files = {"KERNEL": args.kernel, "LAB_CSS": folder / "lab.css",
             "STUDIO": folder / "studio.js", "RESOURCES": folder / "resources.js",
             "CONTROLS": folder / "controls.js"}
    for marker, path in files.items():
        code = path.read_text(encoding="utf-8").replace("</script", r"<\/script")
        html = html.replace("/* " + marker + " */", code)
    html = html.replace("/* ANDROID_RENDERS */", json.dumps(data, separators=(",", ":")))
    html = html.replace("<!-- ANDROID_VERSION -->", f"API {api}" if api else "设备")
    notice = "\n".join((ROOT / name).read_text(encoding="utf-8") for name in ("NOTICE.md", "LICENSE"))
    html = html.replace("<!-- NOTICE -->", escape(notice))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_bytes(html.encode("utf-8"))
    print(args.out)


if __name__ == "__main__":
    main()
