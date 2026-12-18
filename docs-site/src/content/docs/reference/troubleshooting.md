---
title: Troubleshooting
description: Symptoms, likely causes and what to check.
sidebar:
  order: 5
---

### Hauser does not start

- **Check:** `curl -fsS http://localhost:4173/api/health`, then `docker compose logs --tail=100 hauser` or the App log.
- **Configuration invalid or too new.** The log names a `HOUSEHOLD_CONFIG_*` code and the first issue. Restore the backup next to the file, or the previous image.
- **Directory not writable.** `RUNTIME_DIRECTORY_NOT_WRITABLE`. Check volume permissions. The App entrypoint creates the directories in `HMI_REQUIRED_WRITABLE_DIRS` itself.
- **Room-image job store refuses to load.** The server still starts. Health shows `selfCheck.roomImageJobStore`. The wizard is off until the named job is fixed.

### The page loads but nothing works

- The browser origin is not in `HMI_ALLOWED_ORIGINS` (Compose). Add the exact origin you use, including the port.
- You opened Hauser through a reverse proxy with another hostname in the App. Not supported there; use Compose.

### Home Assistant cannot be reached

- **Compose:** the URL must be reachable from the browser *and* from the container. `localhost` inside the container is the container itself.
- **Token rejected:** create a new long-lived token and use **Renew access token**.
- **Stuck on Connecting:** since 0.8.0 the handshake times out after 20 seconds and retries. Check `GET /api/ha/connection`.

### No devices or the wrong room

- [Check the light’s Area](/docs/getting-started/first-setup/#what-gets-discovered)
  in Home Assistant. Look for its name under the expected room after scanning.
  For an existing installation, [add the device](/docs/using/rooms/#editing-rooms)
  in **Rooms & devices**.

### A different lamp switches

Stop using that picture control. Use **Show devices** on the panel or the eye
button on the phone. Check the [tile and entity](/docs/getting-started/first-setup/#test-one-light)
first. If the tile is correct, [change the marker’s device](/docs/using/room-images/#fix-a-position-or-assignment).
Preview again and check the lamp name before activation.

### Room pictures do not load

- **No room picture** means there is no assigned picture. Keep the default
  illustration for tile control or [upload a daylight photo](/docs/using/room-images/).
- If **Preview unavailable** appears, the existing lighting stays in place.
  Close the assistant and use the tiles. If the problem started after
  activation, [restore the previous assignment](/docs/using/room-images/#restore-previous-picture).
- For a provider error, check the selected connection and quota before
  retrying. You can continue with manual pictures.

### The layout looks wrong on the phone

- Add Hauser to the home screen for the standalone layout with safe areas.
- Check the browser's reduced-motion or zoom settings.

### The panel is dark or empty at night

- Deep night dims the screen between 22:00 and 06:00. Switch it under **Ambient & standby**.
- When every resident is away, standby goes dark if presence dimming is on.

### The clock or the weather stopped

- The weather keeps the last reading if Open-Meteo does not answer. The clock catches up when the panel becomes visible again. If it stays frozen, reload from **Maintenance → Reload app** and [report the problem](#where-to-ask).

### Updates do not apply

- The web app offers a waiting update with a hint. Tap it, or reload. Wall panels update while idle.
- The App: check the manifest version matches a published image; the release gate refuses drift.

### Docker container keeps restarting

- Health fails closed. Read the first `HOUSEHOLD_CONFIG_*` or `RUNTIME_DIRECTORY_*` code in the log.

### Where to ask

[Check your setup](/docs/getting-started/requirements/), then choose
[Installation report or Bug report](https://github.com/ralleur/hauser/issues/new/choose).
Include your device, app build or browser, server version if applicable,
the step that failed and what you expected and saw. These forms are public.
Omit tokens, pairing codes, private addresses, photos and household data.
[Report vulnerabilities privately](https://github.com/ralleur/hauser/blob/main/SECURITY.md#reporting-a-vulnerability).
