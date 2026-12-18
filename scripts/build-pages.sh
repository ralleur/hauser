#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

python3 scripts/verify-public-urls.py
python3 scripts/build-website.py

npm run build:pages-demo --prefix app
node scripts/build-presentation.mjs
# Paraglide can finish with an empty catalogue if its message plugin is
# unavailable. The room then never opens, even though Vite built both apps.
node --input-type=module <<'JS'
import { accessSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { m } from './app/src/paraglide/messages.js';
import { copy } from './website/experience/copy.js';
for (const locale of Object.keys(copy)) {
  const messages = JSON.parse(readFileSync(`app/messages/${locale}.json`, 'utf8'));
  if (!messages.demo_room_wohnzimmer ||
      m.demo_room_wohnzimmer?.({}, { locale }) !== messages.demo_room_wohnzimmer) {
    throw new Error(`Missing demo translations for ${locale}. Check the Paraglide message plugin.`);
  }
  for (const step of ['mark', 'link', 'preview', 'activate']) {
    accessSync(`website/media/first-light/${locale}-${step}.webp`);
  }
}
const asset = name => readFileSync('website/media/first-light/' + name);
const digest = name => createHash('sha256').update(asset(name)).digest('hex');
const scene = JSON.parse(asset('scene.json'));
if (scene.source !== 'local' || scene.version !== 2 ||
    scene.master !== digest('day.webp') || scene.geometry.master !== scene.master ||
    scene.lights.length !== 4 || new Set(scene.lights.map(light => light.pass)).size !== 4) {
  throw new Error('Invalid first-light scene or daylight image.');
}
for (const id of ['read', 'table', 'tv', 'globe']) {
  if (scene.lights.find(light => light.id === id)?.pass !== digest(id + '.png')) {
    throw new Error('Missing or mismatched first-light pass for ' + id);
  }
}
console.log('presentation_languages_and_images=PASS');
JS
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
from html.parser import HTMLParser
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

# Starlight adds the guide base once. Match whole path segments on our site.
bad_base = re.compile(r'^(?:(?i:https?:)?//(?i:hauserhome\.app))?/(?:hauser|docs/docs)(?:[/?#]|$)')

class GuideLinks(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ('href', 'src') and value and bad_base.match(value.strip()):
                raise SystemExit(f'{page}:{self.getpos()[0]}')

docs_root = Path('.pages/docs')
if not (docs_root / 'index.html').is_file():
    raise SystemExit('Wiki build missing: .pages/docs/index.html')
for page in docs_root.rglob('*.html'):
    parser = GuideLinks()
    parser.feed(page.read_text(encoding='utf-8'))
    parser.close()
print('wiki_base_path_contract=PASS')
PY

printf 'pages_root=%s\nlanding=index.html\ndemo=demo/index.html\nwiki=docs/index.html\n' "$ROOT/.pages"
