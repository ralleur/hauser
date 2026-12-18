---
title: Devices
description: Which device types Hauser shows and what each one can do.
sidebar:
  order: 3
---

A device tile represents a Home Assistant entity in a room. Hold it for details. The controls depend on what the device reports. [Test a light](/docs/getting-started/first-setup/#test-one-light) before placing it in a picture.

## Supported types

| Type | Tap | Long press |
|---|---|---|
| Light | On or off | Brightness, colour temperature or colour where supported. The symbol carries the brightness in its colour. |
| Switch, plug | On or off | Details |
| Climate | Opens the thermostat sheet | Current, setpoint with minus and plus, every mode the device reports, fan, preset and swing. See [Climate](/docs/using/climate/). |
| Fan | On or off | Speed as a tick scale, presets (breeze, sleep, turbo, ...), oscillation, direction. The symbol turns while the fan runs. |
| Cover (window, blind, shutter, awning) | Use the tile buttons if present. A plain tile can move the cover. | Open, stop, close, position, tilt and optional **Confirm movement** per device. Stop is sent immediately. |
| Valve | Opens the sheet | Open, stop, close and position |
| Vacuum | Start or pause | Return to dock, suction level |
| Lock | Opens the device sheet | Device controls |
| Humidifier, water heater | On or off | Target and operating mode |
| Lawn mower | Mow or pause | Dock |
| Alarm panel | Opens the device sheet | Arm or disarm, with a code if required |
| Number, select, button | Set, choose, press | |
| Timer | Opens the sheet | Enter a duration in minutes or leave it blank to use the Home Assistant default. Resume a paused timer, cancel it or check the remaining time. |
| Sensor | Shows the value | Details. A sensor without a symbol picks one from its device class, unit or name. |
| Binary sensor (window, door, motion) | Feeds the [windows and motion](/docs/using/windows-and-motion/) strip | |
| Camera | Shows the live picture | Movable pop-out. See [Cameras](/docs/using/cameras/). |
| Media player | Room audio. See [Media](/docs/using/media/). | |
| Scene, script | Runs it | See [Scenes](/docs/using/scenes/). |

## Instant feedback

The light icon reacts to a tap immediately. The text shows the reported state.
Wait for **Waiting** to clear and check the physical lamp. If you see
**Timed out** or **Mismatch**, check the entity in Home Assistant before
sending another command.

**Brightness**, **Colour temperature** and **Colour** operate the actual
lamp. See [picture controls](/docs/using/room-images/#what-changes-in-the-room)
for the difference between a device setting and a visual preview.

## Sensor tiles

A sensor tile shows only its reading, not its name. The device sheet has a switch **Name on the tile** for the cases where the name matters.

## Managing devices

Add, hide, rename, assign to a room and reorder devices under **System → Home → Rooms & devices**. Long device names shrink to fit instead of being cut off.

## Vacuum note

The vacuum path follows Home Assistant's documented service set and has not been verified on real hardware yet.
