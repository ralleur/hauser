---
title: Install as a Home Assistant App
description: Install Hauser on Home Assistant OS, open the web interface and check your first light.
sidebar:
  order: 2
---

Use this path on **Home Assistant OS**. The Supervisor connects Hauser
to Home Assistant. You do not need a token or a server address.
For Home Assistant Container, [use Docker Compose](/docs/getting-started/docker-compose/).

:::caution[Before you start]
Hauser opens port `4173` on the host. By default anyone who can reach it
can operate your home without a separate login. Use a trusted network
and never forward this port to the internet.
:::

## Steps

1. In Home Assistant open **Settings → Apps → App Store → Repositories** and add:
   ```text
   https://github.com/ralleur/hauser
   ```
   Or [add the repository in Home Assistant](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fralleur%2Fhauser).
2. Select **Hauser**, choose **Install**, then **Start**.
3. Choose **Open Web UI**. In the wizard, choose **Scan rooms and devices**.
   You should see your Home Assistant Areas under **Rooms found**.
4. [Check the room and test one light](/docs/getting-started/first-setup/).
   Scanning alone sends no device commands.

## What the App does

- Declares `homeassistant_api` and talks to Home Assistant Core through the Supervisor. The token stays in the server process. It is never written to disk or sent to the browser.
- Publishes port `4173` directly on the host. It does **not** use Ingress, so a wall panel loads Hauser alone, without the Home Assistant frame.
- Keeps all state in `/data`, so Home Assistant backups include Hauser.
- Supports `amd64` and `aarch64`.

## Updates

[Back up Hauser](/docs/getting-started/updates-and-backups/#home-assistant-app) before using the Home Assistant app update flow. Read the App changelog for your version.

## Security boundary

For a shared screen, see [limited displays](/docs/using/edit-and-use-mode/#limited-displays).
Use mode alone leaves devices operable. The App has no option for custom
browser origins. Compose lets you set your own.

## Full packaging details

The add-on documentation in the repository covers persistence, health, backups and limits in full: [`hauser/DOCS.md`](https://github.com/ralleur/hauser/blob/main/hauser/DOCS.md).
