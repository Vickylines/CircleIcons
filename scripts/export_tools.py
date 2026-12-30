"""Package a small offline build kit. Each reference is a browser download."""
from argparse import ArgumentParser
from hashlib import sha256
from json import dumps, loads
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
MODULES = ("asset-changes", "asset-pack", "fixed-art", "fixed-encoding",
           "project-files", "sampling", "silhouettes", "workspace-file")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("editions", type=Path, help="Output from harbour.mjs, using fixed sampling")
    parser.add_argument("editor", type=Path, help="Output from fixed-workspace.mjs")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    entries = {}
    for name in ("LICENSE", "NOTICE.md", "browser/build/generated/teavm/js/renderer.js",
                 "browser/bin/build.mjs", "browser/bin/compare.mjs", "browser/bin/demo.mjs",
                 "browser/bin/similar.mjs",
                 *("browser/src/js/" + key + ".mjs" for key in MODULES)):
        entries[name] = (ROOT / name).read_bytes()
    entries["README.md"] = (ROOT / "docs/BUILD-KIT.md").read_bytes()
    inputs = [
        ("original", "初版", args.editions / "chromium-project-full"),
        ("revised", "修订版", args.editions / "chromium-revised"),
        ("edited", "逐格编辑版", args.editor / "chromium-edited"),
    ]
    projects = []
    for name, title, path in inputs:
        source = path.with_suffix(".circleicons").read_bytes()
        entries["samples/" + name + ".circleicons"] = source
        projects.append(dict(name=name, title=title, source=sha256(source).hexdigest(),
                             archive=sha256(path.with_suffix(".zip").read_bytes()).hexdigest()))
    ref = loads((args.editions / "chromium-harbour.json").read_text(encoding="utf-8"))
    report = {key: ref[key] for key in ("icons", "rows", "changed", "pixels")}
    entries["samples/outputs.json"] = (dumps(dict(projects=projects, results=report),
                                        ensure_ascii=False, indent=2) + "\n").encode()
    with TemporaryDirectory() as temp:
        bundle = Path(temp) / "CircleIcons-Tools.zip"
        with ZipFile(bundle, "w") as z:
            for path, data in sorted(entries.items()):
                z.writestr(ZipInfo(path), data, compress_type=ZIP_DEFLATED, compresslevel=9)
        with ZipFile(bundle) as z:
            z.extractall(temp)
        run(["node", "browser/bin/demo.mjs"], cwd=temp, check=True)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_bytes(bundle.read_bytes())
        print(args.output, len(entries), "entries", bundle.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
