---
title: Hauser for iPhone, iPad and Android
description: Use Apple Home on iOS, pair with your Home Assistant server, or install and update the signed Android APK.
sidebar:
  label: iOS and Android apps
  order: 8
---

On iPhone or iPad, use [Apple Home](#apple-home) directly or
[pair with a Hauser server](#home-assistant) for Home Assistant.
The [Android app](#android-app) loads your server’s web interface.
You can also open the [web interface in a browser](/docs/getting-started/phones-and-panels/).

## Get the beta

1. Install Apple’s **TestFlight** app on your iPhone or iPad.
2. [Open the Hauser invitation](https://testflight.apple.com/join/WPcA1eE1), accept it and install Hauser.
3. Open Hauser and choose the connection for your home.

The native app requires **iOS or iPadOS 17 or newer**. TestFlight builds
expire. Update through TestFlight independently of your Hauser server.

## Apple Home

First [install the TestFlight beta](#get-the-beta). Choose **Apple Home** during onboarding and allow access when iOS asks. Hauser
reads your rooms and supported accessories directly through HomeKit. There is
no Hauser server to install, and Home Assistant is not required.

Shopping lists and reminders use Apple Reminders in this mode. Device calendars
and other native features may ask for their own permissions. Home Assistant
integrations such as its energy sensors do not become available just because
the app is connected to Apple Home.

## Home Assistant

First install Hauser as a [Home Assistant App](/docs/getting-started/home-assistant-app/)
or with [Docker Compose](/docs/getting-started/docker-compose/) and
[test a light in the web interface](/docs/getting-started/first-setup/#test-one-light). Then choose Home Assistant in the native app and pair it with that installation. Rooms, devices and the supported household data come from your
Hauser server.

### Pairing with a QR code

1. Open the Hauser web interface on your home network.
2. In Edit mode open **System → Connections → Services → Hauser app**.
   Choose **Pair phone** (or **Private** when LAN pairing is required).
   Use this one-time code, separate from the browser address QR code.
3. Scan it with the native app on your home network. The code is valid for
   five minutes. The paired device receives its own token.

On the same phone, choose **Open in the app on this device** when shown.
If that link is absent, open the code on a second screen.

Only a hash of the device token is stored on the server. For [remote access](/docs/integrations/remote-access/),
Hauser’s experimental Funnel route requires pairing for protected requests.
Private Tailscale connections also allow browsers on permitted devices.

## A room in your hand

<figure class="guide-phone">
  <a href="https://hauserhome.app/media/ios-room.webp"><img src="/media/ios-room.webp" width="804" height="1748" loading="lazy" decoding="async" alt="The actual native iOS demo: the living-room picture, Cozy, Bright and Off scenes, and individual light controls." /></a>
  <figcaption>Native iOS demo. Choose a scene or operate one light in the room.</figcaption>
</figure>

On iPhone, a grid of rooms leads to the controls for one room. On iPad, the
native app uses the panel layout. It draws its own interface in SwiftUI; it
is not the web page inside an app wrapper.

## What differs from the web interface

| Area | Native app |
| --- | --- |
| Connection | Apple Home directly, or a paired Hauser server for Home Assistant. |
| iOS features | Widgets, Siri shortcuts, shopping-list sharing and device calendars. Availability depends on the feature and permissions. |
| Appearance | Native glass surfaces on iOS 26; the app also supports earlier iOS versions. |
| Apple Intelligence | Optional features require compatible hardware and OS support. They are not needed for everyday room control. |
| Notifications | With Home Assistant the app mirrors `hauser_` notifications. With Apple Home it shows events and states observed by the app. See [notifications](/docs/using/notifications/). |
| Room pictures | Picture tools depend on the app build and connection. The [web editor](/docs/using/room-images/) uses a Hauser server. |

For the browser-based phone interface, see
[Phones and panels](/docs/getting-started/phones-and-panels/).

## Android app

The signed Android beta is available from [the Android download page](https://hauserhome.app/android/). It requires Android 11 or newer and an up-to-date Android System WebView. It uses your existing Hauser server web interface. Apple Home is not offered on Android.

1. Set up your [Home Assistant server](/docs/getting-started/requirements/#home-assistant)
   and [test a light](/docs/getting-started/first-setup/#test-one-light).
2. Install the signed APK and choose Home Assistant. Pair on your trusted
   home network. A local HTTP connection needs confirmation.
3. Scan the complete [pairing QR code](#pairing-with-a-qr-code) or enter
   the Hauser address and eight-character code manually. Check that the
   room and the lamp’s reported state match your browser.

Install each new signed APK **over the existing app** to keep pairing.
The download page lists the package hash and signing certificate. A server
update changes the web interface independently of the APK.

Android Back at the root opens the app menu, including reload, change connection and fullscreen. Insets are handled natively once. Xiaomi multitasking-handle spacing is optional and off by default. Uploads use the system document picker. Web camera/microphone permissions and browser blob-download exports are not implemented by this wrapper.

A remote HTTPS route requires Hauser server 0.50.3 or newer with the Android web-session endpoint and must permit device-token requests and WebSocket upgrades. A proxy redirecting to its own identity login is not bypassed. Older trusted-LAN servers retain their existing browser access behavior. Server health or a painted room is not proof of a working live socket. See the [Android source and connection details](https://github.com/ralleur/hauser/tree/main/android).
