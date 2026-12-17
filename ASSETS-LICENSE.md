# Asset license

The AGPL-3.0-only license in [LICENSE](LICENSE) applies to the source code,
tests, scripts, configuration examples, design tokens and technical
documentation in this repository. Original visual assets are licensed
separately as described here.

## CC BY 4.0 assets

The following paths are licensed under
[Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/):

| Path | Content |
|---|---|
| `app/public/hero/` | Room illustrations, `regions.json` with the areas detected in them, `designs/` with the room prints, textures, material sheets and transition masks, and `scene-*` thumbnails and precomputed light maps for the demo |
| `app/public/rooms/` | Room thumbnails |
| `app/public/energy/` | Energy background artwork |
| `app/public/notes/` | Notes background artwork |
| `app/public/backgrounds/` | Relief backgrounds behind the glass surfaces of the panel, one light and one dark, each also as a pre-blurred lite copy |
| `website/media/` | Public screenshots and presentation images |
| `app/public/wizard/` | Before/after example pair and the icons of the room-image wizard and its library |

You may use, adapt and redistribute these assets, including commercially, as
long as you give appropriate credit, link to the license and indicate whether
changes were made. A suitable credit is: `Hauser project, CC BY 4.0` with a link
to <https://github.com/ralleur/hauser>.

## Provenance

The room illustrations and background artwork are **AI-generated**. They were
produced for this project and depict stylized interiors; they are not
photographs and are not stock imagery.

The files in `website/media/` are screenshots or presentation images derived
from the Hauser interface — the panel, the phone layout and the iOS app. Some of them contain the AI-generated artwork above.

The `before` file in `app/public/wizard/` is an actual photograph of a private
home, contributed by the project author for this purpose; the `after` file next
to it is the AI-generated result produced from it. The same pair appears in
`website/media/`.

This is stated explicitly because provenance matters when you reuse assets: if
your project or jurisdiction has requirements around AI-generated material, or
if you need assets with a documented human-authored chain of title, these assets
may not be suitable and should be replaced.

## Not covered by CC BY 4.0

The following project-branding assets are not licensed under CC BY 4.0 or
AGPL-3.0-only:

- `app/public/brand/`
- `app/public/icons/`
- `website/favicon.png`
- `website/apple-touch-icon.png`
- `website/brand/`
- `docs-site/public/favicon.png` and `docs-site/src/assets/` (the same brand marks, used by the wiki)

See [TRADEMARKS.md](TRADEMARKS.md) for permitted brand references and the rules
for modified distributions. CC BY 4.0 reuse of screenshots does not grant any
right to present a modified product as an official Hauser release.

Fonts in `app/public/fonts/` and `website/fonts/` are third-party works licensed
under the SIL Open Font License. Material Design Icons are Apache-2.0. Their
licenses and attribution are listed in [NOTICE](NOTICE); neither category is
covered by this file.

Map extracts in `app/public/assets/ambient-maps/`, including the prepared
`demo-commute.json` regional map, are © OpenStreetMap contributors and
OpenMapTiles under ODbL 1.0. They are third-party data; see [NOTICE](NOTICE).

## Android package copies

The Android build copies the existing living-room illustrations from
`app/public/hero/` unchanged into APK `assets/`. They remain CC BY 4.0.
It also copies the existing OFL fonts and reserved Hauser brand/icon into the
APK, retaining their respective terms. These build outputs are not a new
media license class. Android ships the license texts and attribution in
`android/assets/NOTICE.txt`. Public APKs in `website/downloads/` are signed
compiled distributions; their source is `android/` at the matching release tag.
