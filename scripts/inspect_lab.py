"""Exercise the offline lab and load its exported resources in the Android probe."""
import argparse
from pathlib import Path
import subprocess
import tempfile

from check_batch import check
from check_pack import ROOT, run_device, verify
from check_project import verify_project
from diamond_example import check as check_diamond


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("html", type=Path)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--both", action="store_true", help="Exercise WebKit as well as Chromium")
    args = parser.parse_args()
    page = args.html.resolve()
    output = page.parent / "browser"
    for suite in ("lab", "batch", "project", "review", "workspace", "profile", "versions"):
        subprocess.run(["node", f"browser/test/{suite}.mjs", str(page), str(output),
                        "both" if args.both else "chromium"], check=True, cwd=ROOT)

    for engine in ("chromium", "webkit") if args.both else ("chromium",):
        check_diamond(output, engine)
        for name in ("circleicons-custom-android", "manual"):
            fixture = output / f"{engine}-{name}.zip"
            verify(fixture)
            run_device(fixture, args.serial)
        projects = ["project", "project-full", "review-chosen", "workspace-restored",
                    "ticket-restored", "ticket-reverted"]
        if args.both:
            projects.append("other-engine-restored")
        for suffix in projects:
            fixture = output / f"{engine}-{suffix}.zip"
            run_device(fixture, args.serial, verify_project(fixture))
        with tempfile.TemporaryDirectory() as folder:
            check(output / f"{engine}-proofs.zip", Path(folder), args.serial)
            check(output / f"{engine}-all-24.zip", Path(folder))


if __name__ == "__main__":
    main()
