"""Compare two inspection builds on one emulator, using the identical test APK."""
import argparse
import json
from pathlib import Path
from statistics import median
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BUILDS = ROOT / "app/build/outputs/apk"
PACKAGE = "com.yusd.circleicons.inspection"
TESTS = BUILDS / "androidTest/inspection/debug/app-inspection-debug-androidTest.apk"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--serial", required=True)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--pairs", type=int, default=7)
    args = parser.parse_args()
    current = BUILDS / "inspection/debug/app-inspection-debug.apk"

    def adb(*parts):
        return subprocess.check_output(["adb", "-s", args.serial, *parts], text=True, encoding="utf-8")

    def trial(apk):
        adb("install", "-r", str(apk))
        result = adb("shell", "am", "instrument", "-w", "-e", "class",
                     "com.yusd.circleicons.NormalizationBenchmark",
                     PACKAGE + ".test/androidx.test.runner.AndroidJUnitRunner")
        if "OK (1 test)" not in result:
            raise RuntimeError(result)
        return json.loads(adb("exec-out", "run-as", PACKAGE, "cat", "files/normalization.json"))

    if args.pairs < 1:
        parser.error("--pairs must be positive")
    adb("install", "-r", str(current))
    adb("install", "-r", str(TESTS))
    apks = {"baseline": args.baseline, "current": current}
    samples = {key: [] for key in apks}
    for i in range(args.pairs):
        for key in list(apks)[::1 if i % 2 == 0 else -1]:
            samples[key].append(trial(apks[key]))
    if args.pairs % 2 == 0:
        adb("install", "-r", str(current))
    summary = {
        key: {stat: median(t[stat] for t in trials)
              for stat in ("medianBatchMs", "medianArtBytesPerIcon")}
        for key, trials in samples.items()
    }
    print(json.dumps({"summary": summary, "runs": samples}, indent=2))


if __name__ == "__main__":
    main()
