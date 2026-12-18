---
title: Updates and backups
description: How to update, back up, restore and roll back.
sidebar:
  order: 6
---

Check [published server versions](https://github.com/ralleur/hauser/releases)
and record your running version before updating. Keep its image and matching
backup. Read the [changes by version](https://github.com/ralleur/hauser/blob/main/CHANGELOG.md).

A server update leaves classic pictures in place. [Preview lighting in one room](/docs/using/room-images/#updating-existing-rooms)
when you’re ready. [Restore previous picture](/docs/using/room-images/#restore-previous-picture)
only restores one lighting assignment. It cannot replace a full backup.

## Home Assistant App

- **Update:** through Home Assistant's normal app update flow. Data is kept.
- **Backup:** create a Home Assistant backup that includes Hauser. The manifest declares a cold backup, so Home Assistant stops the App while it snapshots `/data`.
- **Restore:** through Home Assistant's backup UI. Then start Hauser, check the health endpoint and open the Web UI.

## Docker Compose

Keep `/config`, `/data` and `/assets` together. If `HAUSER_IMAGE_TAG` is set
in `.env`, it overrides the version in Compose. After backing up, choose
the intended published tag before pulling the image.

```bash
./scripts/backup.sh backups/before-update.tar.gz
```

Then update the checkout and recreate the service.

```bash
git pull --ff-only
docker compose pull
docker compose up -d
docker compose ps
docker compose exec hauser node container/healthcheck.mjs
```

The backup script stops Hauser briefly, archives all three volumes plus image metadata and restarts if Hauser was running.

:::caution
Treat the archive as a secret. `/data/config.json` can contain access tokens.
:::

Restore is explicit and replaces the current volumes:

```bash
./scripts/restore.sh --yes backups/before-update.tar.gz
```

## Rollback

For Docker Compose, use the previous published image. Restoring a backup
replaces changes made since that backup.

1. Put the previous image tag in `.env` (`HAUSER_IMAGE_TAG=v0.x.y`).
2. `docker compose up -d --no-build`
3. Check health and the core screens.
4. If the newer version changed the data format, restore the backup you took before the update.

## Configuration migrations

Hauser migrates the household configuration on start when the schema version changed. Before it replaces the file it writes the original next to it, for example `household.json.backup-v1-<timestamp>`. A failed migration keeps the old file and stops the server with a clear code, so it never starts half-migrated.

## In-app updates

The web app itself caches for offline start. When a new version is waiting, Hauser shows a quiet hint and applies it when you tap. A wall panel updates on its own while idle.


## Phone app updates

Update the native iPhone or iPad app through [TestFlight](/docs/integrations/companion-app/#get-the-beta).
On Android, install the [new signed APK over the existing app](/docs/integrations/companion-app/#android-app)
to keep its pairing. These updates are separate from the server.
