---
title: Edit and use mode
description: Hide configuration controls or pair a limited display for selected lights in the Home Assistant App.
sidebar:
  order: 8
---

Tap the **h** in the title bar to switch between Edit and Use on this device. These modes change the interface. Both allow everyday control of the household.

| | |
|---|---|
| ![Title bar in edit mode: the Hauser h with its gold dot.](/media/mode-edit.webp) | ![Title bar in use mode: the h on its own.](/media/mode-use.webp) |
| **Edit** – the gold dot sits on the h. A long press opens configuration. | **Use** – the h on its own. Every control keeps working. |

## Edit mode

Long presses open configuration: the layout menu, the room device editor, the scene editor, the central climate settings.

## Use mode

Use mode hides configuration shortcuts and the **System** screen. Lights,
scenes, climate and blinds stay operable. Holding a light still opens its
controls. Use mode and the edit PIN do not restrict access to individual devices.

If a locked long-press is tried twice within thirty seconds, a line under the mark explains where the switch is. Once might have been an accident.

## Automatic lock and PIN

Open **System → Appearance → Interface & controls** in Edit mode.

- **Return to use mode automatically** sets how long the panel waits before it falls back into use mode.
- **Protect edit mode with a PIN** guards the way back to editing.

## Per device

The mode belongs to the device, not the household. The hallway panel can be locked while your own phone keeps configuring.


## Limited displays

The **Home Assistant App** can restrict a separate display to selected
individual lights. This option requires the Supervisor connection and
is unavailable with Docker Compose or in hotel mode.

1. On a private device, open **System → Connections → Services → Hauser app**.
   Choose **Pair a limited display**.
2. For each light, choose **Hide**, **View only** or **View and switch**.
3. Read the network confirmation before proceeding. The first time you
   enable this feature, **other browsers on your home network will need a
   pairing code**. The current browser and paired private devices retain
   full access.
4. Generate the code and enter it on the separate display. Check that it
   lists only the chosen rooms and lights. A **View only** light cannot be switched there.

Keep the [web port on a trusted network](/docs/getting-started/requirements/#network-rules).
