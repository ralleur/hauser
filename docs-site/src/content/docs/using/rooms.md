---
title: Rooms
description: Where rooms come from and how you change them.
sidebar:
  order: 2
---

Rooms are the backbone of Hauser. Everything hangs on a room: its picture, its devices, its scenes, its sensors.

## Where rooms come from

The [setup wizard](/docs/getting-started/first-setup/) turns Home Assistant Areas into rooms. Hauser only reads Areas. It never renames or deletes them.

## Editing rooms

In [Edit mode](/docs/using/edit-and-use-mode/), open **System → Home → Rooms & devices**. Find the room by name.

| Task | How |
|---|---|
| Rename or reorder rooms, add or delete rooms | Use the room list, then choose **Save changes**. |
| Add a device | Choose **Configure devices → Add device** in a saved room. Tap into the search field for type pills (Light, Switch, Climate, Sensor, Media, ...) or type a name. |
| Hide or rename a device, change its icon | Long-press the device tile, then open its settings. |
| Change the room picture | Tap the picture. See [Room pictures](/docs/using/room-images/). |
| Edit scenes | See [Scenes](/docs/using/scenes/). |
| Place lamps in the picture | See [placement and assignment](/docs/using/room-images/#devices-in-the-picture) for classic pictures and local lighting. |

Unfinished room edits survive leaving the section. A restored draft is marked and can be discarded on purpose.

## What a room shows

- **On the panel:** the stage picture, scenes and device tiles in the control surface, the room's climate tile, the windows and motion strip.
- **On the phone:** a room card with picture, name and light status. A tap opens a full-height room sheet. Swipe down closes it.

## The lightbulb indicator

The room tile and phone card count lights. New setups leave switches,
covers and vacuums out of that count. To check one specific lamp, look at
its [device tile](/docs/getting-started/first-setup/#test-one-light).

## Room pictures follow the room

Classic rooms use prepared day, evening and lights-off pictures. You can
[preview local lighting](/docs/using/room-images/#updating-existing-rooms)
to show individual lamps and mapped blinds. Activating one room leaves the
others as they were.

## Advanced room settings

A room's tile can show its current temperature and other status lines. The thermostat tile can show target, current or both. These live in the room's settings in **Rooms & devices** and in the tile's long-press settings.
