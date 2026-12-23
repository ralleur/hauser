<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="app/public/brand/hauser-logo-dark.svg">
  <img src="app/public/brand/hauser-logo-light.svg" alt="Hauser" width="240">
</picture>

<a id="less-interface-more-home"></a>

# Your room is the switch.

Which lamp is “Living Room 3”? Tap the one beside the sofa in a picture of your room.
Hauser turns a photo into a Home Assistant dashboard. Try it with simulated lights.

**Free · Open source · Public beta**

[**Try the interactive room →**](https://hauserhome.app/?lang=en#try) · [Install with Home Assistant](https://hauserhome.app/#install) · [Use Apple Home](https://hauserhome.app/docs/integrations/companion-app/#apple-home)

</div>

<a id="why-it-exists"></a>

<a id="meet-the-hauser-room-engine"></a>

## From a photo to your first light

Mark the shade in a daylight photo and link it to your Home Assistant light.
Preview the result, then enable it for that room. Tap to switch the lamp or
hold and drag to dim a dimmable light. The other lamps keep their settings.

| Floor lamp off | Floor lamp on |
|---|---|
| ![The shade beside the sofa is dark.](website/media/room-engine-before.jpg) | ![The same lamp lights the sofa and wall.](website/media/room-engine-after.jpg) |

[Explore all demo rooms](https://hauserhome.app/demo/#image) with simulated
devices and prepared art styles. The demo has no connection to your home.

<a id="what-it-does"></a>

## Choose your setup

| What you use | What you need |
|---|---|
| Home Assistant OS | [Hauser App](https://hauserhome.app/docs/getting-started/home-assistant-app/) and a browser |
| Home Assistant Container, NAS or Docker host | [Docker Compose](https://hauserhome.app/docs/getting-started/docker-compose/) and a browser |
| iPhone or iPad with Home Assistant | Hauser server first, then [pair the TestFlight app](https://hauserhome.app/docs/integrations/companion-app/#home-assistant) |
| Android with Home Assistant | Hauser server and a browser, or the [signed Android beta](https://hauserhome.app/android/) on Android 11+ with a current System WebView |
| Apple Home | [TestFlight app](https://hauserhome.app/docs/integrations/companion-app/#apple-home) on iOS or iPadOS 17+ with Home permission. No server required. |

**Keep the server on a trusted network.** By default, anyone who can reach
its web port can operate the home without a separate login. Never forward
that port to the internet. [Network and access rules](https://hauserhome.app/docs/getting-started/requirements/#network-rules)

Hauser needs no subscription or Hauser account. You can use tiles, a bundled
illustration or a daylight photo on your own server. Optional image services
receive the pictures you approve and may charge or apply usage limits.
[Compare the options](https://hauserhome.app/docs/using/room-images/#choose-how-to-make-yours)

<a id="screenshots"></a>

<details>
<summary><strong>On the wall and in your hand — two more real views</strong></summary>

![The web standby screen: a large clock, the week ahead, notes and a shopping list over a faint neighbourhood map.](website/media/lockscreen-1100.webp)

*Standby on the web panel. The optional map uses OpenStreetMap data.*

<img src="website/media/ios-room.webp" width="280" height="609" alt="The native iOS living-room screen: Cozy, Bright and Off scenes above the room’s individual light controls.">

*The native iOS demo. [App guide and requirements](https://hauserhome.app/docs/integrations/companion-app/).*

</details>

## Installation

<a id="as-a-home-assistant-app"></a>
<a id="with-docker-compose"></a>

### I use Home Assistant

- **Home Assistant OS** — [Add the repository](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fralleur%2Fhauser),
  install and start **Hauser**, then choose **Open Web UI**. The App connects
  through the Supervisor.
- **Docker Compose** — Follow the [first start commands](https://hauserhome.app/docs/getting-started/docker-compose/#first-start).
  Enter your Home Assistant address and token in your own setup wizard.

Check the proposed room and [test one light from its tile](https://hauserhome.app/docs/getting-started/first-setup/#test-one-light).
Then [place the lamp in a room picture](https://hauserhome.app/docs/using/room-images/).
Home Assistant continues to manage devices and automations.

### I use Apple Home

[Join the iOS beta in TestFlight](https://testflight.apple.com/join/WPcA1eE1),
open Hauser, choose **Apple Home** and allow access to your home.
The native app has its own features and release schedule.

<a id="beta-status"></a>

## Status and expectations

The server source in this tree targets **v0.104.2**. Check
[published releases](https://github.com/ralleur/hauser/releases) for installable
versions and [changes by version](CHANGELOG.md). The
[feature index](https://hauserhome.app/docs/overview/features/) and
[roadmap](ROADMAP.md) distinguish everyday and experimental features.

### Already using Hauser?

[Back up before updating](https://hauserhome.app/docs/getting-started/updates-and-backups/).
Classic room pictures stay in place. You can [preview local lighting in one room](https://hauserhome.app/docs/using/room-images/#updating-existing-rooms)
and [restore the previous room picture](https://hauserhome.app/docs/using/room-images/#restore-previous-picture).
That restores one assignment only. Keep the full backup for a server rollback.

## Documentation

[Hauser guide](https://hauserhome.app/docs/) · [Phones and panels](https://hauserhome.app/docs/getting-started/phones-and-panels/)
· [Remote access](https://hauserhome.app/docs/integrations/remote-access/)
· [FAQ](https://hauserhome.app/docs/reference/faq/) · [Troubleshooting](https://hauserhome.app/docs/reference/troubleshooting/)

Hauser is a personal project in public beta. Support has no guaranteed response time.
[Check your setup](https://hauserhome.app/docs/getting-started/requirements/),
then choose [Installation report or Bug report](https://github.com/ralleur/hauser/issues/new/choose).
Include your device, app build or browser, server version if applicable,
the step you reached and the expected and actual results. These forms are
public. Omit tokens, pairing codes, private addresses and household data.
[Report vulnerabilities privately](SECURITY.md#reporting-a-vulnerability).

<a id="architecture"></a>
<a id="integration-status"></a>
<a id="advanced-configuration"></a>

For the implementation, see [architecture](https://hauserhome.app/docs/developers/architecture/),
[configuration](https://hauserhome.app/docs/reference/configuration/)
and the [technical documents](docs/). This repository contains the web app,
server, Android companion, documentation and shared design tokens. The native SwiftUI app is
maintained separately.

## Running the developer build

```bash
git clone https://github.com/ralleur/hauser.git
cd hauser
npm ci --prefix app
npm run dev --prefix app
```

This opens the real interface with simulated devices. For an isolated Home
Assistant setup, use the [development pilot](docs/09-dev-pilot.md).

<a id="building-the-demo"></a>

The web app uses Svelte 5, Vite and TypeScript. [Developer setup](https://hauserhome.app/docs/developers/setup/)
covers the static demo build; [tests and checks](https://hauserhome.app/docs/developers/tests-and-checks/)
explains validation. Contributions follow [CONTRIBUTING.md](CONTRIBUTING.md)
and the [CLA](CLA.md).

## License

Code, design tokens and technical documentation: [AGPL-3.0-only](LICENSE).
Original illustrations and public screenshots: [CC BY 4.0](ASSETS-LICENSE.md).
The Hauser name and logos are covered by the [trademark policy](TRADEMARKS.md).
Fonts and other third-party assets retain their own licences; see [NOTICE](NOTICE).

<details>
<summary id="licensing-history">Licensing history</summary>

Releases through `v0.4.0-beta.6` remain MIT. `v0.4.0-beta.7` was published as
AGPL-3.0-or-later; releases from `v0.4.0-beta.8` use AGPL-3.0-only.
Earlier releases have not been withdrawn or retagged.

</details>

Hauser is an independent project, not affiliated with Home Assistant, Apple or Jellyfin.
