# Installation and operation

[Try the interactive room](https://hauserhome.app/?lang=en#try) or
[explore all demo rooms](https://hauserhome.app/demo/#image) with simulated
devices. [Choose your system](https://hauserhome.app/#install) before installing.
On Home Assistant OS use the [Hauser App](#home-assistant-os-app). For Home
Assistant Container, a NAS or a Docker host, use [Compose](#first-start).
[Apple Home on iPhone or iPad](https://hauserhome.app/docs/integrations/companion-app/#apple-home)
works without this server.

This tree targets the Hauser `v0.104.1` beta. Use a
[published release](https://github.com/ralleur/hauser/releases) with its
matching container image. For example, the `v0.101.0` release uses
`ghcr.io/ralleur/hauser:v0.101.0`. The source-build overlay is optional.

## Tested platform

The current path is qualified on Linux containers through Docker Desktop on
Apple Silicon. Other Docker Engine and CPU combinations are expected to work
because the pinned Node base is multi-architecture, but they are not yet part of
a tested support matrix.

Prerequisites:

- Docker Engine with Docker Compose v2 (`docker compose`);
- network access to GHCR, or Buildx when deliberately building from source;
- a browser that can reach the published port;
- later, a reachable Home Assistant instance and a dedicated long-lived token.

## Room lighting beta

**Before installing**, restrict port 4173 to devices you trust with the whole
household. Anyone who can reach the direct LAN interface can operate it.
Origin checks and hiding controls do not give a shared screen separate access
rights. Keep this port off the public internet.

**Before updating**, note the running image and save all three volumes with
[`scripts/backup.sh`](#backup). Keep the archive and the old image together.
For Home Assistant OS, include Hauser in a cold Home Assistant backup and
retain the previous App version. Protect backups like the original household.

**After updating**, check the classic room first. Existing pictures, crops
and controls stay in place. The update does not request new illustrations.
[Test one real light from its tile](https://hauserhome.app/docs/getting-started/first-setup/#test-one-light)
before [previewing local lighting](https://hauserhome.app/docs/using/room-images/#updating-existing-rooms).
The preview sends no device commands. **Enable for this room** activates the
lighting for that room.

**Recovery.** [Restore previous picture](https://hauserhome.app/docs/using/room-images/#restore-previous-picture)
restores one previous lighting assignment on the same room picture. For a
full [rollback](#rollback), restore the matching pre-update backup and server
image. This replaces changes made since the backup.

**Privacy.** Local uploads and light maps stay on your Hauser server.
[Optional illustration services](https://hauserhome.app/docs/using/room-images/#choose-how-to-make-yours)
receive approved photos and intermediate pictures and may charge or apply
usage limits.

**Scope.** Start with a current desktop or mobile browser and the packaged
Linux server. The renderer runs one job at a time. The reference test used
two CPU cores and a 512 MiB container with one example picture on arm64 and
emulated amd64. This is a measurement, not a minimum for every photo or host.
Allow extra memory and writable space for variants, maps and backups. If
image preparation is busy, let it finish before retrying. Small HA hosts and
native amd64 hardware have not been qualified.

The [Android companion](https://hauserhome.app/docs/integrations/companion-app/#android-app)
loads the server UI in Android System WebView. Memory and frame times vary by
device. The native iOS app has its own TestFlight builds. Direct Apple Home
does not use this server renderer.

## First start

```bash
cp .env.example .env
docker compose pull
docker compose up -d
docker compose ps
docker compose exec hauser node container/healthcheck.mjs
```

When deliberately building the checked-out source instead of pulling a release,
use the explicit override:

```bash
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

Open <http://localhost:4173> on the Docker host. A fresh config volume starts
the restricted setup runtime. Enter the Home Assistant address and long-lived
token in your own wizard. Home Assistant must be reachable from the setup
browser and container. [Review the proposed rooms and test one light](https://hauserhome.app/docs/getting-started/first-setup/).
Activation writes the validated household to `/config/household.json`.
Changes to the proposed rooms leave Home Assistant Areas intact.

By default Hauser is reachable only from the Docker host. To allow access
on your trusted network, edit `.env`. Replace the documentation placeholder
`192.0.2.20` with the Docker host’s LAN address in both `HAUSER_BIND_ADDRESS`
and `HMI_ALLOWED_ORIGINS`.

```dotenv
HAUSER_BIND_ADDRESS=192.0.2.20
HAUSER_PORT=4173
HMI_ALLOWED_ORIGINS=http://192.0.2.20:4173
```

Run `docker compose up -d` again and open the listed origin. Never forward
the port to the internet.
For [remote access](https://hauserhome.app/docs/integrations/remote-access/),
private Tailscale connections allow browsers on permitted devices. Hauser’s
experimental Funnel route requires a paired device for protected requests.

## What the stack persists

Compose creates three project-scoped named volumes:

| Container path | Content | Backup requirement |
|---|---|---|
| `/config` | Active `household.json` (`schemaVersion: 4`) plus migration backups | Required |
| `/data` | Home Assistant/Jellyfin connection settings, shared household data, generated song catalogue/audio and — when hotel mode is used — the private `hotel-mode.json` with the admin PIN verifier | Required; contains credentials |
| `/assets` | Room pictures, lighting data and map assets | Required |

The image does not seed a household configuration. A missing
`/config/household.json` is the explicit first-run marker. The wizard writes the
file atomically with mode `0600`; later image updates do not overwrite it.

The root filesystem is read-only. The service runs as the unprivileged `node`
user, drops Linux capabilities, enables `no-new-privileges`, and can write only
to the three volumes and its temporary in-memory filesystem.

## Automatic configuration migration

On active startup, Hauser reads the schema version before exposing productive
APIs. A deployed v1 document is migrated deterministically to v2. Before the
atomic replacement, the exact original bytes are written with mode `0600` next
to the active file, for example:

```text
/config/household.json.backup-v1-20260729T094500000Z
```

The migrated document must pass the current parser and productive runtime
projection before any backup or replacement is written. Unsupported old versions,
future versions, invalid migrated data, a failed backup or a failed final rename
keep the original activation marker unchanged. The production process exits with a
non-zero status and a stable `HOUSEHOLD_CONFIG_*` log code before opening its
listener, so the orchestrator cannot route productive traffic to a partially
migrated installation.

To roll back the document after an upgrade, stop the service and copy the selected
backup over the active file. The old application image must be restored as well
when it does not support the newer schema:

```bash
docker compose stop hauser
docker compose run --rm --no-deps --entrypoint sh hauser -c \
  'ls -1 /config/household.json.backup-*'
docker compose run --rm --no-deps --entrypoint sh hauser -c \
  'cp /config/household.json.backup-v1-<timestamp> /config/household.json && chmod 600 /config/household.json'
docker compose start hauser
```

Replace `<timestamp>` with an actual backup name listed from the protected config
volume. Do not guess it, and preserve the complete `/config` volume backup before
a destructive restore.

## Replace the household configuration manually

Export the current file, edit it using the contract in
[`07-configuration.md`](07-configuration.md), and copy it back:

```bash
docker compose cp hauser:/config/household.json ./household.json
# edit and review ./household.json
docker compose stop hauser
docker compose cp ./household.json hauser:/config/household.json
docker compose start hauser
docker compose ps
```

Startup validates the complete document with the same validator used by the
browser runtime. Invalid JSON or schema data makes the service fail closed; it
does not silently load another household. Inspect the exact first issue with:

```bash
docker compose logs --tail=100 hauser
```

The wizard stores the Home Assistant URL and token in `/data/config.json`, not
in the image or Git. Manual config replacement does not alter those credentials.
To change the room list later, open **System → Home → Rooms & devices**
in Edit mode. Review the draft before choosing **Save changes**.

## Home Assistant OS App

On Home Assistant OS the packaged App is the supported path; the Docker and
Compose instructions above apply to Home Assistant Container and to plain Docker
hosts. Add `https://github.com/ralleur/hauser` under **Settings → Apps → App
Store → Repositories**, then install and start **Hauser**. Choose **Open Web UI**
and [check your first light](https://hauserhome.app/docs/getting-started/first-setup/).
See [App packaging and backups](../hauser/DOCS.md).

Three properties differ from the Compose path and matter when diagnosing a start
failure:

- The App runs in `supervisor` connection mode (`HMI_HA_CONNECTION_MODE`). The
  server reaches Home Assistant Core over the internal Supervisor endpoints and
  keeps `SUPERVISOR_TOKEN` inside the server process; the browser talks to a
  same-origin WebSocket on the Hauser server instead of to Home Assistant. The
  setup wizard therefore asks for no URL and no token, and an installation that
  previously stored a Long-Lived Access Token has it removed from
  `/data/config.json` on the first start in App mode. Compose keeps the
  `direct` mode and its wizard unchanged. A missing or rejected internal access
  fails closed — there is no fallback to a stored token.

- The Supervisor provides a single persistent directory, `/data`, owned by root.
  The container entrypoint therefore starts as root, creates every directory
  named in `HMI_REQUIRED_WRITABLE_DIRS`, hands them to the unprivileged runtime
  user and only then serves. Compose instead runs as `node` from the start,
  because its named volumes already carry the right ownership.
- The Supervisor resolves the image as `<image>:<version>` from the App
  manifest. A manifest version without a matching published image tag makes the
  App uninstallable, so `scripts/verify-release-metadata.sh` fails the release
  when manifest and package version drift apart.

## Health and startup errors

`GET /api/health` is the readiness contract used by Docker. A healthy response
is HTTP 200:

```json
{
  "ok": true,
  "status": "ready",
  "householdConfigMode": "active",
  "schemaVersion": 4
}
```

Readiness returns HTTP 503 with a stable code when the frontend bundle, active
configuration or writable runtime directories are invalid. A deliberately
missing active configuration is different: it returns HTTP 200 and keeps Docker
healthy while exposing only health, static setup assets and setup activation:

```json
{
  "ok": true,
  "status": "setup_required",
  "householdConfigMode": "active",
  "schemaVersion": null
}
```

All regular API and proxy paths return `503 SETUP_REQUIRED` in this state.
Relevant fail-closed codes are:

- `APP_BUNDLE_NOT_FOUND`
- `HOUSEHOLD_CONFIG_NOT_CONFIGURED`
- `HOUSEHOLD_CONFIG_INVALID_JSON`
- `HOUSEHOLD_CONFIG_INVALID`
- `HOUSEHOLD_CONFIG_VERSION_INVALID`
- `HOUSEHOLD_CONFIG_VERSION_UNSUPPORTED`
- `HOUSEHOLD_CONFIG_VERSION_TOO_NEW`
- `HOUSEHOLD_CONFIG_MIGRATION_INVALID`
- `HOUSEHOLD_CONFIG_MIGRATION_BACKUP_FAILED`
- `HOUSEHOLD_CONFIG_MIGRATION_WRITE_FAILED`
- `RUNTIME_DIRECTORY_NOT_WRITABLE`

The Docker healthcheck calls this endpoint from inside the container; it does
not treat an open TCP port as sufficient.

## Versioned local images

A clean checkout can be built into a commit-bound local tag:

```bash
./scripts/build-image.sh
```

The script refuses a dirty tree and produces a tag such as
`hauser:sha-<12-character-commit>`, with the full revision stored as an OCI
label. It also normalizes build timestamps to the commit timestamp and disables
provenance metadata. Two clean no-cache builds from the same checkout therefore
produce the same image ID in the same BuildKit/platform environment. This is not
a claim that different CPU architectures share one image ID. Set the exact tag
in `.env` before starting it:

```dotenv
HAUSER_IMAGE_TAG=sha-<12-character-commit>
```

Registry publication is controlled by the tag-gated release workflow. It
requires the Git tag,
`app/package.json`, `app/package-lock.json`, the Docker image version and dated
changelog entry to agree before it can publish a multi-architecture image.

## Backup

The backup helper stops Hauser briefly to get a coherent snapshot, archives all
three volumes plus image metadata, and restores the previous running state:

```bash
./scripts/backup.sh
# or choose the destination explicitly
./scripts/backup.sh backups/before-update.tar.gz
```

Treat the archive as a secret: `/data/config.json` can contain access tokens.
Store it with restricted permissions and encryption appropriate to your threat
model.

## Restore

Restore is intentionally explicit and destructive for the current volumes:

```bash
./scripts/restore.sh --yes backups/before-update.tar.gz
```

The helper rejects unsafe archive paths and archives without
`config/household.json`, stops the service, replaces all three volume contents,
and restarts only if the service had been running before the restore.

## Update

### Being told that a new version exists

Every release is published as a GitHub release. Use **Watch → Custom →
Releases** on this repository to be notified; the release notes carry the
changelog section for that version. Installations that run as a Home Assistant
add-on do not need this — the Supervisor shows the update and its changelog
inside Home Assistant.

### Choosing a version

`compose.yaml` pins an exact version on purpose, so an update is something you
decide. If you prefer to follow the newest release instead, set the moving tag
in `.env`:

```dotenv
HAUSER_IMAGE_TAG=latest
```

`latest` always points at the most recent published release; pre-releases are
excluded. Combine it with `pull_policy: always` only if you accept that a
`docker compose up -d` can then bring in a new version unattended — while
Hauser is below 1.0, pinning stays the recommendation.

For a published beta, set the intended version in `.env`, then pull before
recreating the service:

```bash
./scripts/backup.sh backups/before-update.tar.gz
git pull --ff-only
docker compose pull
docker compose up -d
docker compose ps
docker compose exec hauser node container/healthcheck.mjs
```

For a source build, use `docker compose -f compose.yaml -f compose.build.yaml
build --pull=false` and start with the same two-file Compose command. The pinned
base-image digest and `package-lock.json` prevent mutable dependency resolution
during that build. A source update can still intentionally change either pin.
Use `./scripts/build-image.sh` when the exact commit-bound local image identity
matters.

## Rollback

Keep the previous immutable release reference or commit-tagged local image. To
roll the application back without rebuilding:

1. Set `HAUSER_IMAGE_TAG` in `.env` to the previous published tag or a retained local `sha-...` tag.
2. Run `docker compose up -d --no-build`.
3. Verify health and the core UI.
4. If the newer version changed persistent data incompatibly, restore the backup
   taken before the update.

Automatic configuration migration currently covers schema v1 to v2. Image
update and rollback nevertheless remain an operator-controlled transaction:
take a backup first, keep the previous immutable image reference, and restore
both image and data when reverting across an incompatible schema change.

## Stop and remove

```bash
docker compose down
```

That removes containers and the network but keeps all volumes. The following is
destructive and deletes configuration, data and assets:

```bash
docker compose down -v
```
