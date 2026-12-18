---
title: FAQ
description: Questions a Hauser user is likely to ask.
sidebar:
  order: 4
---

### Do I need Home Assistant?

For the web interface, yes. The native iPhone and iPad app also works directly with **Apple Home**, without Home Assistant or a Hauser server. See [Choose your setup](/docs/getting-started/requirements/).

### Does Hauser replace Home Assistant?

Hauser provides the everyday controls. With Home Assistant, integrations and automations stay there; with Apple Home, the native app uses your existing HomeKit home.

### Can I run it as a Home Assistant Container user?

Yes, with [Docker Compose](/docs/getting-started/docker-compose/). Container has no app store.

### Can I use it on an iPad or an Android tablet?

Yes. Open the server address in a [browser](/docs/getting-started/phones-and-panels/).
You can also use [TestFlight on iPad](/docs/integrations/companion-app/#get-the-beta)
or the [Android companion](/docs/integrations/companion-app/#android-app).

### Can I install it as a PWA?

Yes. Add it to the home screen. It starts standalone and caches for offline start.

### Where is the configuration stored?

In the volumes, as JSON. See [Configuration reference](/docs/reference/configuration/). Some choices such as the appearance state are per device and stay in the browser.

### Does Hauser need cloud services?

Everyday room control needs no Hauser cloud account. Optional features can contact external services: weather and maps request public data, Notion is a cloud service, and image providers receive the photo you choose. Those services have their own accounts, costs and limits. See [requirements](/docs/getting-started/requirements/) and [room pictures](/docs/using/room-images/).

### How are room pictures made?

Keep the bundled illustration or [upload a room photo locally](/docs/using/room-images/).
You can [link a lamp and preview lighting](/docs/using/room-images/#updating-existing-rooms)
before enabling it. [Restore previous picture](/docs/using/room-images/#restore-previous-picture)
returns to the previous lighting assignment for that picture.

### Will the room-image wizard become free?

Hauser does not charge for it. Manual uploads and local lighting work
without an image service. [Optional providers](/docs/using/room-images/#choose-how-to-make-yours)
have their own costs and limits.

### What happens when Home Assistant is unreachable?

The room picture stays, the controls dim, the title bar says *Disconnected*. Hauser reconnects on its own and never shows fake data.

### Can several people use Hauser?

Yes. Full-access devices share one household. Residents come from Home Assistant persons and get their own notes and colour.

### Is there a login?

The default web port has no separate login and belongs on a trusted network. Read about [limited displays and LAN pairing](/docs/using/edit-and-use-mode/#limited-displays) before sharing access. Native Apple Home access uses iOS permissions instead.

For [remote access](/docs/integrations/remote-access/), a browser can use
a private Tailscale connection if your network policy allows it. Hauser’s
experimental Funnel route requires a paired device for protected requests.

### How do I update?

[Back up before updating](/docs/getting-started/updates-and-backups/). Server, TestFlight and Android APK updates are separate.

### Does the demo talk to my home?

No. [Try the interactive room](https://hauserhome.app/?lang=en#try) or [explore all demo rooms](https://hauserhome.app/demo/#image). Both use simulated devices and prepared pictures.

### How do I report a problem or make a suggestion?

For a suspected vulnerability, [follow the private reporting instructions](https://github.com/ralleur/hauser/blob/main/SECURITY.md#reporting-a-vulnerability).
For public feedback, [choose a GitHub issue form](https://github.com/ralleur/hauser/issues/new/choose).
Keep credentials, pairing codes and household data out of reports and attachments.

Without a GitHub account, tap **?** in the web interface. Choose **Something
is wrong** or **I would like …** and write a short message. A reply address
is optional. The demo sends nothing.

When you choose **Send**, the standard installation forwards your message,
category and any reply address to the project’s feedback inbox. It includes
the Hauser version and revision, Home Assistant connection mode, language,
browser user agent, viewport size and pixel ratio, current screen and
connection status.

If the server’s error log has entries, **the attachment is selected by
default**. Open **What gets sent** to review them. Uncheck the box to omit
them from your message. The server attaches up to 20 entries when selected.

### What licence is it under?

AGPL-3.0-only. Every running instance shows its licence, version and source link under **Status & Updates**.
