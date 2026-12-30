"""Bundle Android samples and the compiled renderer as one offline icon lab."""
import argparse
import base64
from html import escape
import json
from pathlib import Path
import re
import subprocess
import zipfile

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
    parser.add_argument("--zip", type=Path, help="Also package the standalone HTML for download")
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
    for section in ("batch", "project", "ballot", "review", "profile", "versions", "similar"):
        template = (folder / (section + ".html")).read_text(encoding="utf-8")
        html = html.replace("<!-- " + section.upper() + " -->", template)
    files = {"KERNEL": args.kernel, "LAB_CSS": folder / "lab.css",
             "SAMPLING": folder / "sampling.mjs", "FIXED_ENCODING": folder / "fixed-encoding.mjs",
             "PNG_SOURCE": folder / "png-source.mjs", "FIXED_ART": folder / "fixed-art.mjs",
             "FIXED_PREVIEW": folder / "fixed-preview.js", "EXPORT_JOBS": folder / "export-jobs.js",
             "STUDIO": folder / "studio.js", "PROOF": folder / "proof.js", "RESOURCES": folder / "resources.js",
             "CONTROLS": folder / "controls.js", "BATCH_CSS": folder / "batch.css",
             "PROOF_VIEW": folder / "proof-view.js",
             "INSPECTOR_CSS": folder / "inspector.css", "INSPECTOR_JS": folder / "inspector.js",
             "BALLOT_JS": folder / "ballot.js", "BALLOT_CSS": folder / "ballot.css",
             "REVIEW_CSS": folder / "review.css", "REVIEW_VIEW": folder / "review.js",
             "REVIEW_MODEL": folder / "review-model.js", "REVIEW_SHEET": folder / "review-sheet.js",
             "PROFILE_CSS": folder / "profile.css", "PROFILE_PLAYER": folder / "profile-player.js",
             "PROFILE_JS": folder / "profile.js",
             "ASSET_PACK": folder / "asset-pack.mjs", "ASSET_CHANGES": folder / "asset-changes.mjs",
             "VERSIONS_JS": folder / "versions.js", "VERSIONS_CSS": folder / "versions.css",
             "ASSET_PLAYER": folder / "asset-player.js", "ASSET_STYLE": folder / "asset-player.css",
             "PIER": folder / "pier.mjs",
             "SILHOUETTES": folder / "silhouettes.mjs", "SIMILAR_JS": folder / "similar.js",
             "SIMILAR_CSS": folder / "similar.css",
             "PROJECT_CSS": folder / "project.css", "PROJECT_JS": folder / "project.js",
             "PROJECT_PACK": folder / "project-pack.js", "PROJECT_FILES": folder / "project-files.mjs",
             "WORKSPACE_FILE": folder / "workspace-file.mjs", "WORKSPACE": folder / "workspace.js",
             "PIXEL_EDITOR": folder / "editor.js", "BATCH_JS": folder / "batch.js"}
    for marker, path in files.items():
        code = path.read_text(encoding="utf-8").replace("</script", r"<\/script")
        if path.suffix == ".mjs":
            code = re.sub(r"^export ", "", code, flags=re.MULTILINE)
        html = html.replace("/* " + marker + " */", code)
    example = ROOT / "docs/lab/boat-ticket.circleicons"
    ticket = example.read_bytes()
    html = html.replace("/* BOAT_TICKET */", json.dumps([base64.b64encode(ticket).decode(), len(ticket)]))
    html = html.replace("/* ANDROID_RENDERS */", json.dumps(data, separators=(",", ":")))
    html = html.replace("<!-- ANDROID_VERSION -->", f"API {api}" if api else "设备")
    notice = "\n".join((ROOT / name).read_text(encoding="utf-8") for name in ("NOTICE.md", "LICENSE"))
    html = html.replace("<!-- NOTICE -->", escape(notice))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    data = html.encode("utf-8")
    args.out.write_bytes(data)
    print(args.out)
    if args.zip:
        args.zip.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(args.zip, "w") as bundle:
            for name, payload in (("CircleIcons.html", data), (example.name, ticket)):
                entry = zipfile.ZipInfo(name)
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                bundle.writestr(entry, payload, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        print(args.zip)


if __name__ == "__main__":
    main()
