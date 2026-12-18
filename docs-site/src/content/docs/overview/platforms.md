---
title: Supported platforms
description: Compare Home Assistant OS, Docker Compose, iPhone, iPad and Android requirements.
sidebar:
  order: 4
---

[Choose your setup](/docs/getting-started/requirements/) by connection.
The browser and Android companion use the server’s web interface for Home
Assistant. The native iOS app can pair with the server or use Apple Home directly.

## Native iPhone and iPad app

| Connection | What you need |
| --- | --- |
| **Apple Home** | iOS or iPadOS 17 or newer, your configured Apple Home and permission to access it. No Hauser server. |
| **Home Assistant** | iOS or iPadOS 17 or newer and a Hauser server installed using one of the paths below. [Pair with a one-time code](/docs/integrations/companion-app/#pairing-with-a-qr-code). |

The native app is available through [TestFlight](/docs/integrations/companion-app/).
iPhone uses a room grid and room controls; iPad uses the panel layout. Optional
Apple Intelligence features need additional hardware and OS support.

## Android companion beta

The [signed Android APK](https://hauserhome.app/android/) runs on Android 11 or newer with a current Android System WebView. It loads your own Hauser server web interface after [pairing](/docs/integrations/companion-app/#android-app). Install signed APK updates over the existing app to preserve pairing. It does not connect to Apple Home. Android versions are independent of server versions. Remote HTTPS requires Hauser server 0.50.3 or newer and a route permitting paired-device sessions and WebSockets. Older trusted-LAN servers retain their existing browser access behavior.

## Where the server runs

| Platform | Installation | Architecture |
| --- | --- | --- |
| Home Assistant OS | [Home Assistant App](/docs/getting-started/home-assistant-app/) | `amd64`, `aarch64` |
| Home Assistant Container | [Docker Compose](/docs/getting-started/docker-compose/) | `amd64`, `aarch64` |
| NAS or another Docker host | [Docker Compose](/docs/getting-started/docker-compose/) | `amd64`, `aarch64` |

Both packages use the same Hauser server and guided setup. Home Assistant
Container has no App store, so it needs the Compose path.

## What shows the web interface

- **Wall panels and tablets:** a current browser, usually in full-screen or kiosk mode.
- **Phones:** open the server address in a browser, or add it to the home screen for the web app layout.
- **Desktop browsers:** useful for initial setup and arranging rooms.

See [Phones and panels](/docs/getting-started/phones-and-panels/) for the
steps. Room pictures have fallback formats for devices that cannot decode AVIF.

## Network

By default, the server’s web port has no separate login and belongs on a trusted home
network. Do not forward it to the internet. The
[remote-access guide](/docs/integrations/remote-access/) covers the
separate path for paired devices.
