"""Package two real lab exports as the offline Harbour exhibit."""
from argparse import ArgumentParser
from pathlib import Path
from shutil import copyfile
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent


def export(source, output, comparison):
    summary = source / "chromium-harbour.json"
    output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as folder:
        run(["node", "browser/fixtures/build-harbour.mjs", source, folder], cwd=ROOT, check=True)
        run(["node", "browser/test/harbour-view.mjs", Path(folder) / "Harbour.html",
             summary, "chromium", folder], cwd=ROOT, check=True)
        with ZipFile(output / "Harbour.zip", "w") as archive:
            for root, names in ((Path(folder), ("Harbour.html", "Harbour.pdf")),
                                (comparison, ("Sampling.html", "Sampling.csv"))):
                for name in names:
                    archive.writestr(ZipInfo(name), (root / name).read_bytes(),
                                     compress_type=ZIP_DEFLATED, compresslevel=9)
        copyfile(Path(folder) / "harbour.png", output / "harbour.png")
        copyfile(comparison / "chromium-ferry.png", output / "sampling.png")
        for engine in ("chromium", "firefox", "webkit"):
            copyfile(source / (engine + "-harbour.json"), output / ("harbour-" + engine + ".json"))


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Chromium output of browser/test/harbour.mjs")
    parser.add_argument("output", type=Path, help="Destination for the archive, image and record")
    parser.add_argument("comparison", type=Path, help="Output of build-sampling.mjs and sampling-view.mjs")
    args = parser.parse_args()
    export(args.source.resolve(), args.output.resolve(), args.comparison.resolve())
