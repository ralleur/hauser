# Roadmap

## Where the project is today

Hauser is in public beta. The [server release notes](https://github.com/ralleur/hauser/releases)
identify installable versions. This source tree targets `v0.104.1`.
The [changelog](CHANGELOG.md) records changes by version.

| Platform | How it works |
| --- | --- |
| [Web and server](https://hauserhome.app/docs/getting-started/requirements/#home-assistant) | Run the Home Assistant App on Home Assistant OS or use Docker Compose. Open Hauser in a browser. |
| [iPhone and iPad](#ios-app) | Native TestFlight beta. Connect directly to Apple Home or pair with a Hauser server for Home Assistant. |
| [Android](#android-companion) | Signed beta APK. Pair with a Hauser server and use its web interface. |

The tables describe the **Home Assistant web interface** unless a platform
is named. The two apps have separate release schedules. Future items have
no promised delivery date.

| Status | Meaning |
|---|---|
| **Live** | Used daily on the author’s panel |
| **Built** | Implemented, with less day-to-day use |
| **Experimental** | Opt-in or still being tested on devices |
| **Planned** | Intended for later work |
| **Maybe** | Under consideration |
| **Not planned** | Outside the project’s scope |

## Rooms and control

| Item | Status |
|---|---|
| Design tokens, motion system, own typeface (Alegreya Sans and Alegreya) | **Live** |
| The room picture is the state: light, dusk, weather in the windows | **Live** |
| Device tiles and detail controls based on reported capabilities | **Live** |
| Immediate feedback, reconciliation with Home Assistant and reconnection handling | **Live** |
| Day/night theming driven by `sun.sun`, five-state appearance cycle | **Live** |
| Device management in the UI — add, hide, assign to room, drag to reorder | **Live** |
| Layout menu on the stage, all-rooms tile view, swipe the control surface away | **Live** |
| Phone: room grid, quick bar with four fields of your choice, room sheet configured in place | **Live** |
| Thermostat as a tile, one central climate control for the house | **Live** |
| Devices follow their Home Assistant area without reloading | **Built** |
| Room tiles show presence while a sensor reports someone, and whether the room has a camera | **Built** |
| Blinds, shutters and awnings as a household role; stop a moving blind with a tap | **Built** |
| Scenes with a colour per lamp | **Built** |
| Camera streams with still images as fallback | **Built** |
| Hotel mode: a panel as a guest surface for one holiday apartment | **Experimental** |
| Automatically add newly created Home Assistant Areas after initial setup | **Planned** |
| Swipe navigation between screens | **Maybe** |
| A combined tile for several devices | **Maybe** |

## Room pictures

The [0.101.0 beta](https://github.com/ralleur/hauser/releases/tag/v0.101.0)
lets you review existing rooms and preview local lighting before switching
one room. Start with [one light](https://hauserhome.app/docs/getting-started/first-setup/#test-one-light)
or [explore all demo rooms](https://hauserhome.app/demo/#image) with
simulated devices and prepared styles.

| Item | Status |
|---|---|
| Classic day, evening and lights-off pictures, local uploads and the bundled illustrations | **Live** |
| Separate framing for phone and panel, with controls placed in the picture | **Built** |
| [Local lighting](https://hauserhome.app/docs/using/room-images/#updating-existing-rooms) with individual lamp markers, blind assignments, preview and one previous assignment per room picture | **Experimental** |
| [Optional illustrations](https://hauserhome.app/docs/using/room-images/#choose-how-to-make-yours) through OpenAI or Cloudflare, or import from another tool | **Built** |
| Additional art styles from selected daylight pictures with ChatGPT access or an OpenAI API key | **Built** |

Local lighting runs on your server. External illustration services receive
the pictures you approve and may charge or apply usage limits.

## Everyday screens

| Item | Status |
|---|---|
| Standby with clock, week strip, notes, shopping list, weather and moments | **Live** |
| Optional street map of your own surroundings behind the standby screen | **Built** |
| Calendar as one sheet of paper from your Home Assistant calendars | **Built** |
| Shopping list: one Home Assistant to-do list per shop (Bring! works through its integration), Notion as an alternative, shops can be renamed | **Built** |
| Phone shopping list as a checklist: tap to tick, undo, done items stay a day | **Built** |
| Reminders as sticky notes per person | **Built** |
| Presence and moments: greeting the first person home, birthdays, the first snow | **Built** |
| Document access via Paperless-ngx, PIN protected | **Built** |
| Mark Home Assistant to-do items complete from the reminder menu | **Built** |
| Film and episode dates from Radarr and Sonarr in the calendar | **Maybe** |

<a id="next-a-place-for-what-the-house-wants-to-say"></a>

## Notifications

| Item | Status |
|---|---|
| Configure rules in Hauser, run the automations in Home Assistant and see active messages on the panel | **Built** |
| Guided laundry setup and notifications from automations using a `hauser_` ID | **Built** |
| Scrollable panel sidebar and a full list of current messages, including the **+N** count on phones | **Built** |
| Rule history from the Home Assistant logbook in notification settings | **Built** |
| Native iOS list with Home Assistant notifications through a paired server, or locally observed events with Apple Home | **Built** |
| Shared notification history and quiet hours | **Planned** |

[Opening a message](https://hauserhome.app/docs/using/notifications/#how-notifications-appear)
leaves it active. Dismissing a mirrored Home Assistant notification clears it
at the source. Rule history is separate from the active list.

## Energy

| Item | Status |
|---|---|
| Live load, solar and grid as notes pinned into a picture of your own house | **Live** |
| Graceful empty states when PV or grid sensors are absent | **Live** |
| Phone: watts now, a period with its curve and yesterday for comparison, the biggest consumers | **Built** |
| Today's balance and the sun's arc above the house | **Built** |

## Media

| Item | Status |
|---|---|
| Jellyfin library, shelves, detail view | **Live** |
| HLS playback with resume and progress | **Live** |
| Player controls: audio track and subtitle language | **Built** |
| Room audio via Home Assistant media players | **Experimental** |
| Player volume control | **Planned** |
| Request and recommendation integration | **Maybe** |

## iOS app

The native SwiftUI app ships through [TestFlight](https://testflight.apple.com/join/WPcA1eE1)
for iOS and iPadOS 17 or newer. It is developed separately. The
[connection guide](https://hauserhome.app/docs/integrations/companion-app/)
explains which system supplies your rooms.

| Item | Status |
|---|---|
| Apple Home directly with Home permission | **Built** |
| Home Assistant through a paired Hauser server | **Built** |
| Phone layout on iPhone, panel layout on iPad | **Built** |
| Widgets, Siri shortcuts and shopping-list sharing | **Built** |
| An Apple Watch app | **Planned** |

## Android companion

The [signed Android beta](https://hauserhome.app/android/) needs Android 11+
and a current Android System WebView. Pairing connects
to your own Home Assistant installation through Hauser. The server version
determines which web features are available. Apple Home is unavailable.
Install APK updates manually over the current app to keep its pairing.

## Installation and operation

| Item | Status |
|---|---|
| Home Assistant App: Supervisor-managed, no Home Assistant token in the browser | **Live** |
| Docker Compose for Container, NAS and plain Docker hosts | **Built** |
| Guided setup wizard for Home Assistant and optional Jellyfin | **Live** |
| Versioned household configuration with migration and fail-closed start | **Live** |
| Persistent config, data and asset volumes; backup, restore, manual rollback | **Built** |
| Multi-architecture images (`amd64`, `aarch64`), a GitHub release per version | **Built** |
| The question mark in the title bar sends a problem or a wish, no account needed | **Live** |
| Companion app pairing with a one-time code and device tokens | **Built** |
| [Limited displays](https://hauserhome.app/docs/using/edit-and-use-mode/#limited-displays) for selected lights in the Home Assistant App | **Experimental** |
| [Remote access](https://hauserhome.app/docs/integrations/remote-access/) via private Tailscale allows browsers on permitted devices. Funnel requires pairing for protected requests. | **Funnel is experimental** |

---

## Path from private development to v1

The first public release was `v0.4.0-beta.1`. No alpha was published.
From `v0.5.0` onward, server releases below `v1.0.0` remain beta even
without the `-beta.N` suffix.

| Stage | What matters |
|---|---|
| Public beta | Install and update on different hosts. Keep a working backup and a path back to the previous version. |
| Release candidate | On fresh Home Assistant OS and Docker Compose installations, upgrade between published versions, restore a backup and return to the previous version. Verify room assignments, pictures and saved data at each step. |
| Stable release | Verify the published packages from the final release candidate. |

Maintainers run these checks on isolated installations with sample
households. They measure whether updates preserve your setup. Reports
from people running Hauser at home provide separate evidence about
everyday use.

## Internationalisation

The [web interface](https://hauserhome.app/docs/using/languages/) supports
eight languages. German, English, French, Italian, Portuguese, Polish, Dutch
and Spanish are available without a page reload. Your room, device and scene
names come from your home. Android displays the server interface. Native iOS
localisation is part of the separate app release.

Dutch was contributed by [@pservais](https://github.com/pservais)
([#26](https://github.com/ralleur/hauser/issues/26)).
[Translation corrections](https://hauserhome.app/docs/developers/translations/) are welcome.

## Known gaps

- A successful Compose test covers that installation path only. The
  Home Assistant App needs its own Supervisor update and recovery test.
- The [installation notes](docs/08-installation.md#tested-platform) describe
  the hardware tested so far. The available container architectures do not
  establish performance on every host or wall panel.

---

## Not planned

| Item | Why |
|---|---|
| A Lovelace card version | Hauser runs as a standalone interface. See [architecture](docs/00-architecture.md). |
| Cloud accounts or hosted service | Local-first is a design constraint, not a stage |
| Telemetry or analytics in the app | Same |
| A separate Bring! connection | Bring! already reaches Hauser as a Home Assistant to-do list per shop |
| Grocy | Pantry, best-before dates and recipes are outside what Hauser shows |
| Support for backends the author cannot test against | Cannot be maintained honestly |
| Gating features behind a paid tier in the public build | Every feature in the public repository stays available under the AGPL |

> **Changed after v0.4.0-beta.6:** an earlier version of this table promised that Hauser
> would stay MIT licensed. It moved to the GNU Affero General Public License
> instead, starting with v0.4.0-beta.7, and the project's license identifier is
> `AGPL-3.0-only` from v0.4.0-beta.8 onwards. AGPL is still an
> OSI-approved open source license and everything released up to and including
> v0.4.0-beta.6 remains MIT, but the earlier wording was a commitment and
> withdrawing it belongs in the open rather than in a quiet edit.
