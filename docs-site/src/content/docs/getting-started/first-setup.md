---
title: First setup and your first light
description: Scan Home Assistant Areas, check a device, test one real light from its tile and optionally place it in a room photo.
sidebar:
  order: 4
---

Open the web interface of your [Home Assistant App](/docs/getting-started/home-assistant-app/)
or [Docker Compose server](/docs/getting-started/docker-compose/).
For Apple Home, use the [iPhone and iPad guide](/docs/integrations/companion-app/#apple-home).

Pick **one individual light you can see**, such as the floor lamp beside the
sofa. Check its name, entity ID, Area and current state in Home Assistant.
Scanning and saving the configuration won’t switch it.

## The steps

1. Choose your language.
2. In the **Home Assistant App**, choose **Scan rooms and devices**.
   With **Compose**, enter your Home Assistant address and a dedicated
   long-lived access token, then choose **Test connection and scan rooms**.
   Use only your own trusted setup screen for the token.
3. Under **Rooms found**, expand the room. Match the lamp to its Home Assistant
   entity. If it is in the wrong room, change its room in the list. These edits
   leave Home Assistant Areas unchanged.
4. You can leave **Use Jellyfin** off. If offered, check **Turn on the city map**.
   It’s optional and sends an approximate area to a map service.
5. Choose **Confirm configuration and open dashboard**. Look for **Hauser is set up**.
   The address and QR code here open the web interface. [App pairing](/docs/integrations/companion-app/#pairing-with-a-qr-code)
   uses a separate code.

## Test one light

Under **My first light in the picture**, select the room and check the lamp’s
name and entity ID. Choose **Skip and open room** for a tile test. If the
wizard offers **Open Hauser** instead, open the room yourself.

1. If the panel shows only a picture, tap an empty spot once and choose
   **All devices**. On a phone, you can also use the eye button to show
   the controls. Find the floor lamp’s tile and check its reported state.
2. **Tap the tile once when you want the real lamp to switch.** The tile
   reacts immediately. Wait for the lamp itself to change and check that
   Home Assistant reports the new state. Only the chosen lamp should change.
3. If both agree, tap once more to return it to its original state and check
   again. You can keep using tiles or [add a room photo](/docs/using/room-images/).

If another lamp responds, stop and check the entity and any group membership
in Home Assistant. If the tile shows **Waiting**, let it settle. For **Timed out** or
**Mismatch**, check the lamp and its state in Home Assistant before trying again.
[Find connection help](/docs/reference/troubleshooting/).

### If you chose Set up picture instead

This optional shortcut appears at the end of first setup for individual
lights. Check the selected entity before choosing **Set up picture**.

1. Expand **Manual mode**. Pick **Default illustration**, or use **Choose custom
   image → Choose photo** and apply your daylight picture to the named room.
   The photo goes to your Hauser server.
2. Tap the lamp in the picture. Check the crop and tap again to move the
   marker. Choose **Save position and framing**. This saves the marker and
   framing for phone and panel without switching the lamp.
3. Check the lamp name. **Turn on** or **Turn off** sends the real command.
   Wait for **Confirmed** and check the physical lamp. Use **Open picture
   controls** to operate it from the picture. **Show controls** takes you
   back to the tiles if you haven’t run the test.

This shortcut places a control. [Local lighting](/docs/using/room-images/#updating-existing-rooms)
has its own preview and activation step.

## What gets discovered

The scan proposes rooms from Areas and devices such as lights, switches,
covers, thermostats, cameras and sensors. Without Areas it can infer rooms
from entity names.

**Lamp missing?** Check the Area of the light entity first, then its parent
device. An entity’s own Area takes precedence. If you have Areas, unassigned
entities are left out. Check that the entity is enabled, visible and reports
a state. Scan again before editing the proposed rooms. A switch or a group
can have a tile without appearing in the first-light picker.

## Changing things later

In [Edit mode](/docs/using/edit-and-use-mode/), open **System → Home → Rooms & devices**.
Use **Configure devices** for the room to [add a missing device](/docs/using/rooms/#editing-rooms).
If you use **Reload from Home Assistant**, it replaces the current draft.
Review the rooms before choosing **Save changes**.

## Where the result lives

The wizard saves `household.json` in `/config` on Compose or `/data` in the
App. Credentials are separate. See [Household configuration](/docs/reference/household-config/).
