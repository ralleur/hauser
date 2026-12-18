# Installation and operation

This tree targets the Hauser `v0.101.1` beta. Once its tag passes
the release workflow, the release package uses
`ghcr.io/ralleur/hauser:v0.101.1`. An explicit source-build overlay remains
available for development and source-level verification. Neither path comes with
a support promise.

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

1. Update the server and reload the web client. Existing pictures, crops and
   controls stay in place. Check the classic room first. A bundled picture
   or a photo on your own server works for the first light. Only use the test
   button when you intend to switch the real lamp.
2. In Settings, open **Room and exterior pictures**. Choose **Set up now**
   next to a room with an assigned daylight picture. Reuse
   a position or tap the lamp and assign its device. Resolve overlapping groups.
   Lights without a marker remain available on their tiles.
3. Preview day and night. **Continue to activation** leaves the current room in place.
   Close the assistant to cancel. **Enable for this room** changes just that
   room after confirmation. The preview sends no device commands.
4. To undo, open the room, choose **Try lighting on the current picture**
   and confirm **Restore previous picture**.
   This restores one previous assignment, including its light maps and device
   bindings. The classic variants, focus, regions and control positions stay
   intact. Check a lamp and the other rooms after reloading. A failed preview
   can be retried while keeping the classic controls.
5. For a full rollback, stop the service, select the saved previous image and
   [restore the matching pre-update archive](#restore) before restarting it.
   This replaces all three volumes and loses changes made since the backup.
   For the App, restore Hauser from the matching Home Assistant backup. Check
   health, pictures and device assignments before resuming use.

**Where pictures go.** Local photos and light maps stay on your Hauser
server. No account, external model or GPU is required for local lighting.
For an optional illustration the server sends the photo and, depending on
the step, derived pictures to the selected service (OpenAI or Cloudflare).
Check the image for people and private details. Review each consent prompt
before starting or retrying. Calls may cost money or count against a quota.

**Art styles.** Connecting your ChatGPT subscription is the recommended way
to create new illustrations. An OpenAI API key works too. Choose rooms and
styles, review the number of pictures and confirm before sending the selected
daylight pictures to OpenAI. You can close the dialog and check progress in
**Room and exterior pictures**. Hold the palette to choose your rotation.
Switching to manual setup keeps existing pictures and styles. The update
itself never requests a new illustration.

**Scope.** Start with a current desktop or mobile browser and the packaged
Linux server. The renderer runs one job at a time. The reference test used
two CPU cores and a 512 MiB container with one example picture on arm64 and
emulated amd64. This is a measurement, not a minimum for every photo or host.
Allow extra memory and writable space for variants, maps and backups. If
image preparation is busy, let it finish before retrying. Small HA hosts and
native amd64 hardware have not been qualified.

Android 1.0.0-beta.4 loads the server UI. WebView memory and frame times
still limit tablet recommendations. Older clients can continue to show
classic pictures. Paired iOS needs a separately distributed compatible build,
tested to date in the simulator. Direct Apple Home keeps its local picture
workflow without this server renderer. No external household upgrade has
been verified for this beta.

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

Open <http://localhost:4173>. A fresh config volume starts the restricted setup
runtime. Enter a Home Assistant URL and long-lived token; Hauser verifies the
connection from both browser and server, reads the HA area/device/entity
registries, proposes rooms and relevant entities, validates the result and only
then activates `/config/household.json`. Before activation, rooms can be created,
renamed, reordered and deliberately deleted. Deleting a populated room requires
moving its compatible entities and room references to another room or explicitly
omitting them from Hauser. Entity names can be corrected, individual entities can
be omitted, and compatible entities can be moved between rooms. These edits affect
Hauser's configuration only — the wizard never creates, renames or deletes Home
Assistant Areas. Ambiguous singleton roles are not offered as invalid moves.

The default binding is deliberately loopback-only.
To make Hauser reachable on a trusted home LAN, set exact values in `.env`, for
example:

```dotenv
HAUSER_BIND_ADDRESS=0.0.0.0
HAUSER_PORT=4173
HMI_ALLOWED_ORIGINS=http://localhost:4173,http://hauser-host.local:4173
```

Do not expose this directly to the public internet. Put authentication and TLS
in front of it if traffic crosses an untrusted network.

## What the stack persists

Compose creates three project-scoped named volumes:

| Container path | Content | Backup requirement |
|---|---|---|
| `/config` | Active `household.json` (`schemaVersion: 4`) plus migration backups | Required |
| `/data` | Home Assistant/Jellyfin connection settings, shared household data, generated song catalogue/audio and — when hotel mode is used — the private `hotel-mode.json` with the admin PIN verifier | Required; contains credentials |
| `/assets` | User-owned assets reserved for installation-specific media | Required when used |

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
An active installation can reopen the guided editor from **System → Services →
Edit setup**. Opening or cancelling does not write anything; only a confirmed,
validated change atomically replaces `/config/household.json`.

## Home Assistant OS App

On Home Assistant OS the packaged App is the supported path; the Docker and
Compose instructions above apply to Home Assistant Container and to plain Docker
hosts. Add `https://github.com/ralleur/hauser` under **Settings → Apps → App
Store → Repositories**, then install and start **Hauser**. `hauser/DOCS.md`
documents that packaging in full.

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

1. Put its previous `sha-...` tag in `.env`.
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
