"""Check the numbered lab resource trees, then optionally load them in Android."""
import argparse
import csv
import io
from pathlib import Path
import tempfile
import zipfile

from check_pack import verify, run_device


def check(archive, destination, serial=None, selected=None):
    with zipfile.ZipFile(archive) as batch:
        contents = batch.namelist()
        if len(contents) != len(set(contents)) or batch.testzip():
            raise ValueError("Expected unique and intact ZIP entries")
        with io.TextIOWrapper(batch.open("report.csv"), encoding="utf-8-sig", newline="") as stream:
            header, *rows = csv.reader(stream)
        if header[0] != "资源目录" or not 1 <= len(rows) <= 24 or len(contents) != 1 + 16 * len(rows):
            raise ValueError("Each row must describe one 16-entry resource tree")
        if selected is not None and not 1 <= selected <= len(rows):
            raise ValueError("Choose a row from the report")
        for number, row in enumerate(rows, 1):
            label = f"icon-{number:02}"
            if len(row) != len(header) or row[0] != label:
                raise ValueError(f"Expected a complete row for {label}")
            target = destination / (label + ".zip")
            with zipfile.ZipFile(target, "w") as pack:
                for name in contents:
                    if name.startswith(label + "/"):
                        pack.writestr(name[len(label) + 1:], batch.read(name))
            verify(target)
            if serial and (selected is None or selected == number):
                run_device(target, serial)
        print(f"PASS {len(rows)} resource trees, {len(contents)} entries and matching CSV rows")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("--serial", help="Install the probe on this test device")
    parser.add_argument("--row", type=int, help="Run the device check for one row, starting at 1")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        check(args.archive, Path(folder), args.serial, args.row)


if __name__ == "__main__":
    main()
