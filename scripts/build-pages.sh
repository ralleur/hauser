#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

python3 scripts/build-website.py

npm run build:pages-demo --prefix app
node scripts/build-presentation.mjs
npm run build --prefix docs-site

rm -rf .pages
mkdir -p .pages/demo .pages/docs .pages/presentation .pages/design-tokens
cp -R website/. .pages/
cp -R app/dist-pages-demo/. .pages/demo/
cp -R app/dist-pages-presentation/assets/. .pages/demo/assets/
cp app/dist-pages-presentation/index.html .pages/presentation/index.html
cp design-tokens/tokens.css .pages/design-tokens/tokens.css
cp -R docs-site/dist/. .pages/docs/
touch .pages/.nojekyll

python3 - <<'PY'
from pathlib import Path
import json
import re

root = Path('.pages/demo')
html = (root / 'index.html').read_text()
refs = re.findall(r'(?:src|href)="([^"]+)"', html)
outside_base = [ref for ref in refs if ref.startswith('/') and not ref.startswith('/demo/')]
if outside_base:
    raise SystemExit(f'Demo HTML contains root-relative references outside /demo/: {outside_base}')

manifest = json.loads((root / 'manifest.webmanifest').read_text())
for field in ('id', 'start_url', 'scope'):
    if manifest.get(field) != './':
        raise SystemExit(f'Demo manifest field {field!r} must be relative, got {manifest.get(field)!r}')
icon_sources = [icon.get('src') for icon in manifest.get('icons', [])]
if not icon_sources or any(not isinstance(src, str) or src.startswith('/') for src in icon_sources):
    raise SystemExit(f'Demo manifest icon paths must be relative: {icon_sources}')

print('pages_base_path_contract=PASS')

presentation = Path('.pages/presentation/index.html').read_text()
for ref in re.findall(r'(?:src|href)="([^"]+)"', presentation):
    if ref.startswith('/') and not Path('.pages' + ref).is_file():
        raise SystemExit(f'Presentation entry references a missing shared asset: {ref}')
for locale in ('', 'de/'):
    entry = Path('.pages') / locale / 'index.html'
    if 'data-demo-src="/presentation/?presentation=1' not in entry.read_text():
        raise SystemExit(f'Homepage does not use the presentation entry: {entry}')
print('presentation_shared_assets_contract=PASS')

# The wiki is built with base /docs. Since the site moved to its own domain it
# is served from the domain root, so no reference may still carry the old
# /hauser prefix.
docs_root = Path('.pages/docs')
if not (docs_root / 'index.html').is_file():
    raise SystemExit('Wiki build missing: .pages/docs/index.html')
bad = []
for page in docs_root.rglob('*.html'):
    for ref in re.findall(r'(?:src|href)="([^"]+)"', page.read_text()):
        if ref.startswith(('/hauser', '/docs/docs/')):
            bad.append((str(page.relative_to(docs_root)), ref))
if bad:
    raise SystemExit(f'Wiki HTML contains an obsolete or doubled base path: {bad[:10]}')
print('wiki_base_path_contract=PASS')
PY

printf 'pages_root=%s\nlanding=index.html\ndemo=demo/index.html\nwiki=docs/index.html\n' "$ROOT/.pages"
