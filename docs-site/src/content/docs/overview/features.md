---
title: Features
description: Compare web controls, local room lighting, optional services and mobile apps by platform and status.
sidebar:
  order: 3
---

This index describes the **Home Assistant web interface** unless a row names another platform. Apple Home has a different data source and does not include every Home Assistant integration. Start with the [iOS app guide](/docs/integrations/companion-app/) for that path.

Status words follow the [roadmap](https://github.com/ralleur/hauser/blob/main/ROADMAP.md): **Live** runs daily on the author’s panel, **Built** has less day-to-day use and **Experimental** is opt-in or still being tested on devices.

## Rooms and control

| Feature | Idea | Status |
|---|---|---|
| [Home screen](/docs/using/home-screen/) | One room picture plus its controls. Or all rooms as tiles. | Live |
| [Rooms](/docs/using/rooms/) | Rooms come from Home Assistant Areas. Rename, reorder, add devices in the app. | Live |
| [Devices](/docs/using/devices/) | Lights, switches, climate, fans, blinds, sensors, locks, vacuums and more. Details depend on reported capabilities. | Live |
| [Scenes](/docs/using/scenes/) | Bright, Cozy and Off per room, plus your own. Import scenes from Home Assistant. | Live |
| [Climate](/docs/using/climate/) | Room thermostat as a tile, one central control for the whole house. | Live |
| [Classic room pictures](/docs/using/room-images/) | Keep prepared day, evening and lights-off views or upload your own picture locally. | Live |
| [Devices in the picture](/docs/using/room-images/#devices-in-the-picture) | Place a control, tap a light or move a supported blind. | Built |
| [Local lighting](/docs/using/room-images/#updating-existing-rooms) | Match light markers and blinds, preview a room, enable it and restore its previous assignment. | Experimental |
| [Illustrations and styles](/docs/using/room-images/#choose-how-to-make-yours) | Optional external illustration services. Additional styles use OpenAI. | Built |
| [Image framing](/docs/using/room-images/#adjust-an-existing-picture) | Separate phone and wall-panel crops. | Built |
| Undo instead of confirm | After "everything off" or a scene, a five-second Undo toast. | Live |

## Everyday screens

| Feature | Idea | Status |
|---|---|---|
| [Standby](/docs/using/standby/) | Clock, week strip, notes and shopping list when the panel rests. Optional street map and weather. | Live |
| [Custom weather sources](/docs/integrations/open-meteo/) | Choose an HA weather provider and optional sensors for current outdoor readings. | Built |
| [Calendar](/docs/using/calendar/) | Home Assistant calendars as one sheet of paper. | Built |
| [Shopping list](/docs/using/shopping-list/) | Home Assistant to-do lists, one per shop. Notion as an alternative. | Built |
| [Reminders and notes](/docs/using/reminders-and-notes/) | Sticky notes per person on a pinboard. | Built |
| [Energy](/docs/using/energy/) | Live load, solar and grid as notes pinned into a picture of your house. | Live |
| [Notifications](/docs/using/notifications/) | Active messages in the sidebar and phone list. Rule history from the Home Assistant logbook. | Built |
| [Windows and motion](/docs/using/windows-and-motion/) | Contacts and detectors feed a status strip per room. | Built |
| [Presence and moments](/docs/using/presence-and-moments/) | Greet the first person home, birthdays with confetti, the first snow. | Built |
| [Cameras](/docs/using/cameras/) | Live HLS streams with still images as fallback, movable pop-outs. | Built |
| [Media](/docs/using/media/) | Room audio through Home Assistant players, Jellyfin library with playback. | Live (Jellyfin), Experimental (room audio) |
| [Documents](/docs/using/documents/) | PIN-gated Paperless-ngx search, preview and import. | Built, disabled in the container (PIN needs a host keychain) |

## Interface

| Feature | Idea | Status |
|---|---|---|
| [Phone layout](/docs/using/phone/) | A one-handed layout with a floating bottom bar, not a squeezed panel. | Live |
| [Appearance](/docs/using/appearance/) | Follows the sun by default. Five explicit states. Glass or standard cards. | Live |
| [Edit and use mode](/docs/using/edit-and-use-mode/) | Hide configuration shortcuts, optionally with an edit PIN. | Built |
| [Limited displays](/docs/using/edit-and-use-mode/#limited-displays) | In the Home Assistant App, restrict a separate display to viewing or switching selected individual lights. | Experimental |
| [Languages](/docs/using/languages/) | German, English, French, Italian, Portuguese, Polish, Dutch, Spanish. | Built |
| [Hotel mode](/docs/using/hotel-mode/) | A panel as a guest surface for one holiday apartment. | Experimental |
| [Say something](/docs/reference/faq/#how-do-i-report-a-problem-or-make-a-suggestion) | The question mark in the title bar sends a problem or a wish to the author, no account needed. | Live |

## Installation

| Feature | Idea | Status |
|---|---|---|
| [Home Assistant App](/docs/getting-started/home-assistant-app/) | On Home Assistant OS the Supervisor supplies the connection. | Live |
| [Docker Compose](/docs/getting-started/docker-compose/) | Versioned image, three volumes, backup and restore scripts. | Built |
| [Setup wizard](/docs/getting-started/first-setup/) | Review Areas and devices, activate the configuration and test one light. | Live |
| [iOS app and pairing](/docs/integrations/companion-app/) | A native app for iPhone and iPad, with Apple Home or Home Assistant. Pair a phone with a QR code. | Built, in TestFlight |
| [Android companion](/docs/integrations/companion-app/#android-app) | Signed APK for Android 11+ with a current System WebView. Pair with a Hauser server for Home Assistant. | Built, in beta |
| [Remote access](/docs/integrations/remote-access/) | Private Tailscale access allows browsers on permitted devices. Funnel requires pairing for protected requests. | Funnel is experimental |

## Not planned

A Lovelace card version, cloud accounts, telemetry, and paid tiers. See the [roadmap](https://github.com/ralleur/hauser/blob/main/ROADMAP.md#not-planned).
