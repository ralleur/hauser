#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Check public links in documentation, site sources and App entry points offline."""
import os
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
OBSOLETE = re.compile(
    r"""//(?:ralleur\.github\.io|hauserhome\.app)/hauser(?=$|[/?#\s"'`<>)\]}]|[.,;:!](?=\s|$))""",
    re.IGNORECASE,
)
TEXT = {'.md', '.mdx', '.astro', '.html', '.css', '.js', '.mjs', '.ts', '.svelte',
        '.json', '.xml', '.txt', '.yaml', '.yml', '.java', '.webmanifest'}
SKIP = {'node_modules', 'build', 'dist', 'backups', 'paraglide', 'coverage'}


def sources():
    yield from ROOT.glob('*.md')
    for name in ('repository.yaml', 'docs-site/astro.config.mjs', 'docs-site/AGENTS.md',
                 'scripts/build-website.py', 'android/prepare-release.py', 'android/README.md',
                 'app/index.html'):
        yield ROOT / name
    for name in ('.github', 'docs', 'docs-site/src', 'hauser', 'website',
                 'android/src', 'app/src', 'app/messages'):
        base = ROOT / name
        if base.is_symlink() or base.parent.is_symlink():
            continue
        for folder, dirs, files in os.walk(base):
            dirs[:] = [d for d in dirs if d not in SKIP and not d.startswith(('.', 'dist-'))]
            for file in files:
                if not file.startswith('.') and Path(file).suffix.lower() in TEXT:
                    yield Path(folder) / file


def main():
    # A checkout can contain private or ignored files. A clean export has no Git metadata.
    tracked = None
    if (ROOT / '.git').exists():
        tracked = set(subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0'))
    failed = False
    for path in sources():
        name = path.relative_to(ROOT).as_posix()
        if tracked is not None and name not in tracked:
            continue
        if path.is_symlink() or path.parent.is_symlink() or not path.is_file():
            continue
        with path.open(encoding='utf-8') as source:
            for number, line in enumerate(source, 1):
                if OBSOLETE.search(line):
                    print(f'{name}:{number}', file=sys.stderr)
                    failed = True
    if failed:
        return 1
    print('public_url_contract=PASS')
    return 0


if __name__ == '__main__':
    sys.exit(main())
