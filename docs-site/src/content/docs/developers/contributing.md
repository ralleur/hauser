---
title: Contributing
description: What helps most during the beta and how to send it.
sidebar:
  order: 7
---

Hauser is a personal open-source project. Focused contributions are welcome and reviewed as capacity allows.

## Most useful right now

- Installation reports from real Linux, Docker, `amd64` and `arm64` environments.
- Home Assistant topology findings: Areas, entity names, reconnects.
- Small fixes for setup, migration, persistence and advertised controls.
- Documentation that removes ambiguity.
- Translation reviews by native speakers.
- Accessibility: keyboard, focus, contrast, reduced motion.

## Before writing code

A small, self-contained fix can go straight to a pull request. Open a **contribution proposal** issue first for a new integration, a configuration-contract change, a redesign, new persistent data or a dependency with runtime impact.

## Pull requests

Run `npm test`, `npm run check` and `npm run build` in `app/`. Run `npm run build:demo` when the UI changes. The workflow repeats them. Contributions need the CLA, which a bot asks for on the first pull request.

## Issues

[Check which setup you use](/docs/getting-started/requirements/), then
[choose an issue form](https://github.com/ralleur/hauser/issues/new/choose).
Use **Installation report** for setup feedback or **Bug report** for a fault.
There are also forms for documentation, translations and proposals.
Write in English or German. Keep tokens, pairing codes, private addresses
and household data out of public reports and attachments.

[Report vulnerabilities privately](https://github.com/ralleur/hauser/blob/main/SECURITY.md#reporting-a-vulnerability).
See the [contribution guidelines](https://github.com/ralleur/hauser/blob/main/CONTRIBUTING.md)
and [code of conduct](https://github.com/ralleur/hauser/blob/main/CODE_OF_CONDUCT.md).
