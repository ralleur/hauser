---
title: Languages
description: Eight web interface languages, the language of demo content, and how to switch without a reload.
sidebar:
  order: 23
---

The web interface supports **German, English, French, Italian, Portuguese, Polish, Dutch and Spanish**.

- It follows the browser language unless you choose one under **System → Appearance → Interface & controls → Interface language**.
- Switching happens without a reload. The panel keeps its connection.
- Dates, times and numbers follow the chosen language.
- Room, device and scene names are **not** translated. They come from your configuration.

## Demo, mobile apps and documentation

The [interactive room](https://hauserhome.app/?lang=en#try) and
[free demo](https://hauserhome.app/demo/#image) use translated sample names.
Changing the language there keeps the current device states. In your own
household, names stay as you configured them.

Android displays the languages of your server’s web interface. Its pairing
screens and the native iOS app ship separately. The guide you’re reading is
in English.

## Honest caveats

German and English are first-hand. French, Italian, Portuguese and Polish were written carefully but not reviewed by native speakers. Dutch was contributed by [@pservais](https://github.com/pservais); texts added after that contribution have not been reviewed yet. Corrections are welcome, see the [open translation issues](https://github.com/ralleur/hauser/issues?q=is%3Aissue+is%3Aopen+label%3Atranslation).

To add a language, register its locale and supply a message catalogue. See [Translations](/docs/developers/translations/).
