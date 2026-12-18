---
title: Install with Docker Compose
description: For Home Assistant Container, NAS boxes and plain Docker hosts.
sidebar:
  order: 3
---

The release Compose file pulls the versioned image from GHCR and starts it with three persistent volumes.

## Prerequisites

- Docker Engine with Compose v2 (`docker compose`).
- Network access to `ghcr.io`.
- A Home Assistant address reachable from the host and the setup browser.
- A dedicated long-lived access token. Create it in Home Assistant under
  **Profile → Security → Long-Lived Access Tokens**. Enter it only in your own
  setup wizard. Keep it out of screenshots and support requests.
- A trusted network. The web port has no separate login. Never forward it
  to the internet. Keep the three volumes below together for backups.

## First start

```bash
git clone https://github.com/ralleur/hauser.git
cd hauser
cp .env.example .env
docker compose pull
docker compose up -d
docker compose ps
docker compose exec hauser node container/healthcheck.mjs
```

On the Docker host, open `http://localhost:4173`. If you are using another
device, set up LAN access below and open the host’s address there. A fresh
installation shows **Connect Home Assistant**.

:::tip[Make it reachable in your LAN]
By default Hauser is reachable only from the Docker host. To allow access
on your trusted network, edit `.env`. Replace the documentation placeholder
`192.0.2.20` with the Docker host’s LAN address in both `HAUSER_BIND_ADDRESS`
and `HMI_ALLOWED_ORIGINS`.

```dotenv
HAUSER_BIND_ADDRESS=192.0.2.20
HAUSER_PORT=4173
HMI_ALLOWED_ORIGINS=http://192.0.2.20:4173
```

Run `docker compose up -d` again and open the listed origin in the browser.
An origin list is not a login.
:::

Enter your Home Assistant address and token. Choose **Test connection and
scan rooms**. Once the room list appears, [check the assignment and test one light](/docs/getting-started/first-setup/).

## What is persisted

| Volume | Content |
|---|---|
| `/config` | The active `household.json` and migration backups |
| `/data` | Home Assistant and Jellyfin settings, reminders, notification rules, room-image credentials, hotel-mode data |
| `/assets` | Room-image sets and the standby map |

The container runs read-only as the unprivileged `node` user with all capabilities dropped.

## Building from source

Only when you deliberately want the checked-out source instead of a release:

```bash
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

## Health

```bash
curl -fsS http://localhost:4173/api/health
```

A fresh install answers `"status": "setup_required"`. After the wizard it answers `"status": "ready"`. See [API and health](/docs/reference/api/).

## Update, backup, rollback

See [Updates and backups](/docs/getting-started/updates-and-backups/). The complete operations contract is in [`docs/08-installation.md`](https://github.com/ralleur/hauser/blob/main/docs/08-installation.md).
