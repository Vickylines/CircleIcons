"""Run the real-Android rendering and interface checks on one explicitly selected device."""
import argparse
from pathlib import Path
import re
import subprocess

from check_pack import verify

parser = argparse.ArgumentParser()
parser.add_argument('--serial', required=True)
parser.add_argument('--adb', default='adb')
parser.add_argument('--apk-dir', type=Path)
parser.add_argument('--with-lab', action='store_true', help='Also run the standalone icon lab checks')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
output = root / 'artifacts'
output.mkdir(exist_ok=True)

def adb(*command):
    return subprocess.check_output([args.adb, '-s', args.serial, *command], text=True, encoding='utf-8', errors='replace')

api = int(adb('shell', 'getprop', 'ro.build.version.sdk').strip())


def run_suite(label, target, application, tests, inspect_system=False,
              runner='androidx.test.runner.AndroidJUnitRunner'):
    for path in (application, tests):
        apk = args.apk_dir / path.name if args.apk_dir else path
        print(adb('install', '-r', str(apk)), end='')
    command = ['shell', 'am', 'instrument']
    if inspect_system and api >= 28:
        command.append('--no-hidden-api-checks')
    command.extend(['-w', target + '.test/' + runner])
    result = adb(*command)
    (output / f'{label}-api{api}.txt').write_text(result.strip() + '\n', encoding='utf-8')
    print(result)
    # am instrument may exit zero even when JUnit fails.
    if not re.search(r'OK \(\d+ tests?\)', result) or 'FAILURES!!!' in result:
        raise SystemExit(f'{label} failed on API {api}')


app = root / 'app/build/outputs/apk'
run_suite('inspection', 'com.yusd.circleicons.inspection',
          app / 'inspection/debug/app-inspection-debug.apk',
          app / 'androidTest/inspection/debug/app-inspection-debug-androidTest.apk',
          inspect_system=True)
print(adb('logcat', '-d', '-s', 'CircleIconsInspection:I', '*:S'))
if args.with_lab:
    lab = root / 'lab/build/outputs/apk'
    run_suite('lab', 'com.yusd.circleicons.lab',
              lab / 'debug/lab-debug.apk',
              lab / 'androidTest/debug/lab-debug-androidTest.apk',
              runner='com.yusd.circleicons.LabRunner')
    def read_file(name):
        return subprocess.check_output([
            args.adb, '-s', args.serial, 'exec-out', 'run-as', 'com.yusd.circleicons.lab',
            'cat', 'files/' + name])

    for source, label in (('android-resources', 'lab-resources'),
                          ('adjusted-launcher', 'lab-fitted'), ('adjusted-glyph', 'lab-small'),
                          ('all-densities', 'lab-density')):
        archive = output / f'{label}-api{api}.zip'
        archive.write_bytes(read_file(source + '.zip'))
        verify(archive)
    (output / f'lab-density-api{api}.csv').write_bytes(read_file('notification-check.csv'))
    for name in ('all-densities', 'orbit-xxxhdpi', 'rotated', 'proof-orbit', 'proof-ticket', 'chosen-glyph', 'chosen-launcher',
                 'compact-en-0', 'compact-en-1', 'compact-zh-0', 'compact-zh-1',
                 'contours-24', 'contours-rotated', 'contours-en', 'contours-zh',
                 'pixels-24', 'pixels-96', 'pixels-mask', 'pixels-rotated', 'pixels-en', 'pixels-zh', 'pixel-edits',
                 'zoom-en', 'zoom-zh', 'zoom-en-free', 'zoom-zh-free',
                 'paper-zh', 'proof-orbit-zh', 'proof-ticket-zh',
                 'paper-en', 'proof-orbit-en', 'proof-ticket-en', 'actions-en', 'actions-zh'):
        (output / f'{name}-api{api}.png').write_bytes(read_file(name + '.png'))
