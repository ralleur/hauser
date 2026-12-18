---
title: Choose your setup
description: Choose Home Assistant OS, Docker Compose or Apple Home and check browser, iOS and Android requirements.
sidebar:
  label: Choose your setup
  order: 1
---

Hauser is free and in public beta. No Hauser subscription or image service
is required. To try it without installing anything, [try the interactive room](https://hauserhome.app/?lang=en#try)
or [explore all demo rooms](https://hauserhome.app/demo/#image). Both use
simulated devices and prepared pictures.

## Home Assistant

You need a working Home Assistant, a place to run the Hauser server
(`amd64` or `aarch64`) and a current browser on your trusted home network.
**By default the web port has no separate login.** Keep it off the internet.

| Where you run Hauser | How to connect |
| --- | --- |
| [Home Assistant OS](/docs/getting-started/home-assistant-app/) | Install the Hauser App and choose **Open Web UI**. The Supervisor connects it to Home Assistant. |
| [Docker Compose](/docs/getting-started/docker-compose/) | For Home Assistant Container, a NAS or a separate Docker host. Keep all three volumes. Enter the Home Assistant address and a dedicated long-lived token only in your own wizard. |

Pick a light you can see. Check its Area in Home Assistant, then
[review the room and test the light](/docs/getting-started/first-setup/).
You can [add a room photo](/docs/using/room-images/) locally later.

### Phones and tablets

- **Browser** — open the [server address](/docs/getting-started/phones-and-panels/)
  on a trusted device. The address QR code opens the web interface.
- **iPhone or iPad** — install the TestFlight beta on iOS or iPadOS 17+.
  [Pair to the server](/docs/integrations/companion-app/#pairing-with-a-qr-code)
  with a one-time code. On the same phone, use **Open in the app on this device**.
- **Android** — use a browser or [pair the signed APK](/docs/integrations/companion-app/#android-app).
  The app needs Android 11+ and a current Android System WebView. It loads your
  server’s web interface. Install updates manually over the existing app.
  Android does not connect to Apple Home.

## Apple Home

Use an iPhone or iPad with iOS or iPadOS 17+ and a configured Apple Home.
[Install the native app through TestFlight](/docs/integrations/companion-app/#apple-home)
and grant Home permission. This connection works without Home Assistant or
a Hauser server. The web picture editor described in this guide runs on a
Hauser server.

## Network rules

Anyone who can reach the default web port can operate the household.
Do not forward it through your router. [Edit and Use](/docs/using/edit-and-use-mode/)
change which settings appear on a device. A PIN for editing does not limit
which lights it can switch.

The Home Assistant App also offers [a limited display](/docs/using/edit-and-use-mode/#limited-displays)
with specific light permissions. For [remote access](/docs/integrations/remote-access/),
private Tailscale connections allow browsers on permitted devices. Hauser’s
experimental Funnel route requires a paired device for protected requests.

## Optional services

None of these is required to switch a light or open a room. Enable only the
services you want to use; their availability also depends on your platform.

| Service | What it adds | What to know |
| --- | --- | --- |
| [Jellyfin](/docs/integrations/jellyfin/) | Film and series library | A reachable Jellyfin server and your login. |
| [Paperless-ngx](/docs/integrations/paperless/) | Private documents | Optional bridge with extra host requirements; see its guide before installing. |
| [Notion](/docs/integrations/notion/) | Alternative shopping-list source | An external cloud service with its own account and integration token. |
| [Room-image providers](/docs/using/room-images/) | Illustrations from your photos | Your own provider access; selected photos are processed externally. Costs and limits depend on the provider. |
| [Weather](/docs/integrations/open-meteo/) and [street map](/docs/integrations/openstreetmap/) | Weather information and an optional standby map | Requests to external public-data services, without a Hauser account. |

You can keep the supplied illustrations or upload existing pictures without
connecting an image provider.

## Before you begin

Check [published releases](https://github.com/ralleur/hauser/releases) and
[back up an existing installation](/docs/getting-started/updates-and-backups/).
If you want help from your own AI agent, [follow the optional setup guide](/docs/getting-started/agent-guided-setup/).
