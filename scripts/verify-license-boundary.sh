#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

python3 - <<'PY'
from pathlib import Path
import hashlib
import json
import zipfile

required = [
    Path('LICENSE'),
    Path('COPYRIGHT'),
    Path('CLA.md'),
    Path('ASSETS-LICENSE.md'),
    Path('TRADEMARKS.md'),
    Path('NOTICE'),
]
missing = [str(path) for path in required if not path.is_file() or path.stat().st_size == 0]
if missing:
    raise SystemExit(f'Missing required license files: {missing}')

license_bytes = Path('LICENSE').read_bytes()
license_sha256 = hashlib.sha256(license_bytes).hexdigest()
expected_agpl_sha256 = '0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0'
if license_sha256 != expected_agpl_sha256:
    raise SystemExit('LICENSE is not the unchanged GNU AGPL-3.0 license text.')

# AGPL section 13 only works if the running instance can show its own license.
# The copy below app/public/ is what the built frontend serves same-origin, so
# it must be byte-identical to the project LICENSE.
served_license = Path('app/public/legal/agpl-3.0.txt')
if not served_license.is_file():
    raise SystemExit(f'Missing in-app license text served with the build: {served_license}')
if hashlib.sha256(served_license.read_bytes()).hexdigest() != expected_agpl_sha256:
    raise SystemExit(f'{served_license} is not the unchanged GNU AGPL-3.0 license text.')

copyright_text = Path('COPYRIGHT').read_text(encoding='utf-8')
# The project notice must declare the current license, keep the project
# copyright separate from the FSF's copyright on the license document, and
# never re-assert a superseded license identifier.
for phrase in (
    'SPDX-License-Identifier: AGPL-3.0-only',
    'Free Software Foundation',
    'CLA.md',
):
    if phrase not in copyright_text:
        raise SystemExit(f'COPYRIGHT is missing the required statement: {phrase}')
for phrase in ('MIT', 'AGPL-3.0-or-later'):
    if phrase in copyright_text:
        raise SystemExit(f'COPYRIGHT states a superseded license: {phrase}')

asset_text = Path('ASSETS-LICENSE.md').read_text(encoding='utf-8')
trademark_text = Path('TRADEMARKS.md').read_text(encoding='utf-8')
notice_text = Path('NOTICE').read_text(encoding='utf-8')

cc_roots = (
    Path('app/public/hero'),
    Path('app/public/rooms'),
    Path('app/public/energy'),
    Path('app/public/notes'),
    Path('app/public/backgrounds'),
    Path('app/public/wizard'),
    Path('website/media'),
)
brand_roots = (
    Path('app/public/brand'),
    Path('app/public/icons'),
    Path('website/brand'),
)
third_party_roots = (
    Path('app/public/mdi-icons'),
    # Beispielkarten für Einrichtung und Pendelweg: aus OpenStreetMap-Daten
    # abgeleitet und damit ODbL, nicht unser eigenes CC-BY-Material.
    Path('app/public/assets/ambient-maps'),
)
brand_files = {Path('website/favicon.png'), Path('website/apple-touch-icon.png')}
third_party_files = {
    # Hausers Handschrift (R48): Alegreya Sans und Alegreya, OFL, siehe NOTICE.
    # Die Landingpage trägt dieselben Dateien wie das Panel.
    *(
        Path(root) / name
        for root in ('app/public/fonts', 'website/fonts')
        for name in (
            'AlegreyaSans-Regular-subset.woff2',
            'AlegreyaSans-Medium-subset.woff2',
            'AlegreyaSans-Bold-subset.woff2',
            'Alegreya-subset.woff2',
        )
    ),
    # Handschrift der Demo-Tipps, OFL, siehe NOTICE.
    Path('app/public/fonts/Caveat-latin.woff2'),
    Path('app/public/fonts/Caveat-latin-ext.woff2'),
}

blueprint_root = Path('app/public/blueprints')
blueprint_yaml = sorted(
    path
    for path in blueprint_root.rglob('*')
    if path.is_file() and path.suffix.lower() in {'.yaml', '.yml'}
)
if not blueprint_yaml:
    raise SystemExit(f'No technical Blueprint YAML found below {blueprint_root}.')
for path in blueprint_yaml:
    if path.stat().st_size == 0:
        raise SystemExit(f'Empty technical Blueprint YAML: {path}')
    try:
        first_line = path.read_text(encoding='utf-8').splitlines()[0]
    except (UnicodeDecodeError, IndexError) as error:
        raise SystemExit(f'Invalid technical Blueprint YAML: {path}: {error}') from error
    if first_line != '# SPDX-License-Identifier: AGPL-3.0-only':
        raise SystemExit(
            f'Technical Blueprint YAML lacks the exact first-line AGPL SPDX header: {path}'
        )

for path in cc_roots:
    if f'`{path}/`' not in asset_text:
        raise SystemExit(f'ASSETS-LICENSE.md does not declare CC BY path: {path}/')
for path in brand_roots:
    if f'`{path}/`' not in trademark_text:
        raise SystemExit(f'TRADEMARKS.md does not declare reserved brand path: {path}/')
for path in brand_files:
    if f'`{path}`' not in trademark_text:
        raise SystemExit(f'TRADEMARKS.md does not declare reserved brand file: {path}')
for path in third_party_roots:
    if f'`{path}/`' not in notice_text:
        raise SystemExit(f'NOTICE does not declare third-party path: {path}/')

required_notices = (
    'SIL Open Font License 1.1', 'Material Design Icons', 'Apache License 2.0',
    'Sculta 0.4.6 — GPL-3.0-or-later', 'Jolteon 0.1.0 — MIT', 'js-sha256',
    # Die Beispielkarte und der Standby-Stadtplan stammen aus OpenStreetMap.
    'Open Database License',
)
for phrase in required_notices:
    if phrase not in notice_text:
        raise SystemExit(f'NOTICE is missing third-party license text: {phrase}')

# Only the six public illustrations and their declared maps may supply the demo.
hero = Path('app/public/hero')
examples = json.loads(Path('app/src/lib/demo/demo-scenes.json').read_text())
lamps = {
    'wohnzimmer': {'globe', 'read', 'table', 'tv'},
    'kinderzimmer': {'ceiling', 'night'},
    'schlafzimmer': {'woven-pendant', 'bedside-lamp'},
    'kueche': {'cabinet-strip'},
    'bad': {'mirror'},
    'flur': {'mirror-led', 'ceiling', 'spot-left', 'spot-right', 'console', 'shelf'},
}
if examples.keys() != lamps.keys() or '`scene-*`' not in asset_text or '`designs/`' not in asset_text:
    raise SystemExit('Unexpected demo rooms or missing CC BY declaration.')
media = {}
designs = hero / 'designs'
styles = json.loads(Path('app/server/room-art.json').read_text())
prints = set()
for room, example in examples.items():
    scene = example['scene']
    if scene['source'] != 'hauser' or {light['id'] for light in scene['lights']} != lamps[room]:
        raise SystemExit(f'Unexpected scene or missing light in {room}')
    panes = {'wohnzimmer': ['left', 'middle', 'right'], 'bad': []}.get(room, ['left'])
    if [pane['id'] for pane in scene['windows']] != panes:
        raise SystemExit(f'Unexpected demo window layout in {room}')
    master = scene['master']
    neutral = room in ('bad', 'flur')
    source = f'scene-{master}.avif' if neutral else f'{room}-light.avif'
    if example['file'] != source or hashlib.sha256((hero / source).read_bytes()).hexdigest() != master:
        raise SystemExit(f'Wrong daylight illustration for {room}')
    if neutral:
        media[hero / source] = master
    tile = example['tiles'][master]
    media[hero / f'scene-{tile}.avif'] = tile
    for light in scene['lights']:
        key = light['pass']
        media[hero / f'scene-{key}.png'] = key
    for style in styles:
        layout = designs / f'art-layout{style}-{master}.json'
        registration = json.loads(layout.read_text())
        if not registration or len(registration['lights']) != len(scene['lights']) or len(registration['windows']) != len(panes):
            raise SystemExit(f'Missing demo controls for {room}/{style}')
        prints.update((layout, designs / f'art-guard{style}-{master}.webp',
                       designs / f'art-{style}-{master}.webp', designs / f'art-{style}-{master}-tile.webp'))
if len(media) != 24 or set(hero.glob('scene-*')) != media.keys():
    raise SystemExit('Incomplete or unexpected scene media in hero/')
for path, digest in media.items():
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise SystemExit(f'Incorrect demo image hash: {path}')
if set(designs.glob('art-*-*')) != prints or any(not path.stat().st_size for path in prints):
    raise SystemExit('Incomplete or unexpected room artwork in hero/designs/')
print(f'scene_media={len(examples)} rooms, 16 lights, 7 blinds, {len(examples)*len(styles)} prints PASS')

asset_suffixes = {
    '.avif', '.eot', '.gif', '.ico', '.jpeg', '.jpg', '.m4a', '.mov', '.mp3',
    '.mp4', '.ogg', '.otf', '.png', '.svg', '.ttf', '.wav', '.webm', '.webp',
    '.woff', '.woff2',
}
scan_roots = (Path('app/public'), Path('website'), Path('android/assets'))
unknown = []


def below(path: Path, root: Path) -> bool:
    return path == root or root in path.parents


for scan_root in scan_roots:
    if not scan_root.exists():
        continue
    for path in sorted(scan_root.rglob('*')):
        if not path.is_file() or path.suffix.lower() not in asset_suffixes:
            continue
        if path in brand_files or path in third_party_files:
            continue
        if any(below(path, root) for root in cc_roots + brand_roots + third_party_roots):
            continue
        unknown.append(str(path))

if unknown:
    formatted = '\n'.join(f'  - {path}' for path in unknown)
    raise SystemExit(
        'Unclassified media assets found. Add each path to ASSETS-LICENSE.md, '
        'TRADEMARKS.md or NOTICE and update this verifier:\n' + formatted
    )

# Android packages may contain only the declared release artifact, never a
# development keystore, device evidence or arbitrary private download files.
android_metadata = Path('website/downloads/release.json')
if not android_metadata.is_file():
    raise SystemExit('Missing Android release metadata.')
metadata = json.loads(android_metadata.read_text())
apk = android_metadata.parent / metadata['file']
if apk.parent != android_metadata.parent or apk.suffix != '.apk':
    raise SystemExit('Android release path is outside downloads/.')
pages_copy = Path('.pages/downloads') / apk.name
packages = set(Path('.').rglob('*.apk'))
if apk not in packages or packages - {apk, pages_copy}:
    raise SystemExit('Missing production APK or unexpected Android packages.')
for package_path in packages:
    if hashlib.sha256(package_path.read_bytes()).hexdigest() != metadata['sha256']:
        raise SystemExit(f'Android APK hash does not match release metadata: {package_path}')
if metadata['debuggable'] is not False or metadata['package'] != 'de.ralleur.hauser':
    raise SystemExit('Android release metadata is not the public production package.')
if metadata['signerSha256'] != Path('android/signer-sha256.txt').read_text().strip():
    raise SystemExit('Android release signer metadata is unexpected.')
with zipfile.ZipFile(apk) as package:
    names = package.namelist()
    if any(name.endswith(('.keystore', '.jks', '.p12')) or '/device-tests/' in name for name in names):
        raise SystemExit('Android APK includes private signing or device-test material.')
    for required in ('assets/LICENSE.txt', 'assets/LICENSE-Alegreya-OFL.txt', 'assets/LICENSE-ZXing.txt', 'assets/NOTICE.txt'):
        if required not in names:
            raise SystemExit(f'Android APK missing bundled notice: {required}')
print('android_distribution_boundary=PASS')

print('license_files=PASS')
print('media_asset_boundary=PASS')
print(f'blueprint_yaml_agpl_technical={len(blueprint_yaml)} files PASS')
print('blueprint_yaml_cc_by_media_classification=NOT_APPLICABLE')
PY
