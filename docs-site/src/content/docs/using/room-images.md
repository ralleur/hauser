---
title: Room pictures
description: Add a local room photo, match a lamp to its device, preview lighting and restore the previous picture.
sidebar:
  order: 20
---

These steps cover the Hauser web interface with Home Assistant.
[Test one light from its tile](/docs/getting-started/first-setup/#test-one-light)
first. You can keep using tiles without setting up a picture.

In [Edit mode](/docs/using/edit-and-use-mode/), open **System → Home →
Rooms & devices → Room and exterior pictures**. Choose the room with the
lamp you tested. No image service is needed for the steps below.

## Start with a daylight picture

- **Bundled illustration** — keep it and [place a control](#devices-in-the-picture).
  A room can show a default while the list still says **No room picture**.
  Local lighting needs a daylight picture assigned to that room.
- **Your own room photo** — open the room, choose **Upload picture → Choose
  photo**, and select a JPEG, PNG, WebP or AVIF. Use daylight and leave blinds
  open so you can see the window edges. Review the photo, then choose
  **Apply to** followed by the room name. This changes the room picture now.
  Your server derives the darker versions locally.
- **Existing picture set** — keep the current assignment or choose **Choose
  from library**. If the upload screen shows several versions, use the
  [individual picture controls](#2-upload-your-own).

## Updating existing rooms

A server update leaves classic rooms on their prepared day, evening and
lights-off pictures. It keeps existing crops, controls and active lighting.
It does not start image generation. [Back up before updating](/docs/getting-started/updates-and-backups/).

To try independent lighting, choose **Set up now** beside a room marked
**Image setup incomplete**. A room marked **No room picture** needs a picture
first. Work on one room so you can check what changes.

### Mark the lamp and check the device

1. If you see a comparison, open **Adjust picture**, **Mark lights** or
   **Assign devices**, whichever appears. With no markers, the editor can
   open straight away.
2. In **Light markers**, tap the opening of the floor lamp’s shade. If Hauser
   offers an old position, select the lamp name to reuse it. Drag the numbered
   marker onto the opening if it’s off centre. Choose **Floor** if asked where
   this lamp is mounted.
3. In **Devices**, select that number and choose the floor lamp by name and
   entity ID. If it says **No device** or names the wrong lamp, change the
   selection here. **Missing from the picture** lists lights without a marker.
   They remain available on their tiles.
4. For a window, check **Window frame** and **Visible glass**. In **Devices**,
   match the window to its blind and shade type, or leave the device empty
   with **No shade**. For **Group and device overlap**, use either the group
   or its individual lights.

### Preview and activate

Choose **Preview**. Compare **Current room image** with **New lighting**.
Try **Day**, **Evening with lights** and **Night without lights**.
**Device state** uses the readings from your home. The preview sends no
commands, even when you move the **Shades** slider.

1. Choose **Continue to activation**. Check the room and linked lamp names.
   Use **Back** to make corrections or close the assistant to keep the current
   lighting. This won’t undo a photo you already applied.
2. Choose **Enable for this room**. When **The new lighting is active.** appears,
   choose **Done**. Other rooms keep their settings.
3. Open the room. When you want the real lamp to switch, tap its shade once.
   Check the lamp itself and its reported state. Tap again to put it back.

### Fix a position or assignment

In Edit mode, hold the room in the bottom bar and choose **Room image**.
You can also open the room in **Room and exterior pictures**. For active lighting, choose
**Edit lighting and windows** to move a marker, or **Assign devices** to
change the lamp linked to it. Preview and enable the correction for this room.

If the lamp is absent from the device list, [check its Area and add it to the room](/docs/getting-started/first-setup/#what-gets-discovered).
If the preview fails, close it and use the existing tiles. Retry after the
server finishes preparing the picture. [Troubleshooting](/docs/reference/troubleshooting/#room-pictures-do-not-load)

## Restore previous picture

Open the same room and choose **Try lighting on the current picture**.
Choose **Restore previous picture**, check the room name, then confirm
**Restore previous picture**. Reopen the room and check the earlier lighting
and device assignments.

The server keeps **one previous lighting assignment for that picture and room**.
Another activation replaces that saved step. Restoring uses it up. It cannot
recover an overwritten upload or roll back the server. For that, use a
[matching backup](/docs/getting-started/updates-and-backups/).

## Devices in the picture

With a **classic picture**, open **Set up picture → Devices & light zones**.
Select the floor lamp, then tap where it stands. **Position set** confirms
the placement. Tap a new spot to move it. To correct a mix-up, select the
wrong device, choose **Remove placement**, then place the correct device.
For active local lighting, [edit the numbered markers instead](#fix-a-position-or-assignment).

In [Image control](/docs/using/home-screen/#three-views), tap an empty spot
once to see names and states. Choose **All devices** for tiles.
Tap empty space again to hide the labels. On a phone, the eye button
also hides or shows the controls.

### What changes in the room?

These controls are available in the web interface when the
device supports them. A tap in the live room can operate a real device.

| Control | Effect |
| --- | --- |
| Hold a dimmable lamp and drag vertically in image control | Changes that light’s **Brightness** on release. The picture uses stored lighting. No new illustration is requested. |
| Hold the tile, or use the three dots beside the slider | **Colour temperature** changes the lamp’s white tone. **Colour** selects a colour. The glow in 0.101.0 may differ from the actual lamp. |
| Tap a mapped blind at the desired height | Moves that blind if it supports positioning and reports a position. A blind without position control can open or close instead. Hold for the position slider and use the three dots for details. |
| **Shades** in the lighting preview | Simulates how far the coverings are closed in this preview only. |

Use **Light glow in room pictures** to adjust the glow in all rooms on this
device. Your actual lights keep their brightness. If the setting is missing,
check your server version against the [published releases](https://github.com/ralleur/hauser/releases).

## Adjust an existing picture

Under **Set up picture → Image framing**, select **Phone** or **Wall panel**.
Adjust the horizontal and vertical crop until the lamp is visible. The two
views save separately. For classic pictures use **Windows & weather** to
mark panes and preview rain or snow.

**Use default illustration** returns to the bundled picture. It is a different
action from [restoring a lighting assignment](#restore-previous-picture).

## Choose how to make yours

### 1. Keep the defaults

Bundled pictures work without an account. Their [asset licence](https://github.com/ralleur/hauser/blob/main/ASSETS-LICENSE.md)
covers the project’s illustrations. Use only photos and artwork you have
permission to use or share.

### 2. Upload your own

When replacing an existing set, open **Upload picture**. Check **Day**,
**Evening with lights**, **Night without lights** and **Overcast**. You can
replace individual versions or open the three-dot menu on a darker version
and choose **Derive from the day picture again**. Review all versions before
applying them. Keep your originals separately.

### 3. Let the wizard draw it

<div class="guide-comparison">
  <figure><a href="https://hauserhome.app/media/wizard-input-raw-1100.webp"><img src="/media/wizard-input-raw-1100.webp" width="1100" height="825" loading="lazy" decoding="async" alt="The original living-room photo, with a sofa, dining table, balcony door and toys." /></a><figcaption>Source photo · the maker’s living room.</figcaption></figure>
  <figure><a href="https://hauserhome.app/media/room-light-1100.webp"><img src="/media/room-light-1100.webp" width="1100" height="778" loading="lazy" decoding="async" alt="The same living room as Hauser’s bundled illustration, retaining the sofa, table and balcony door." /></a><figcaption>The illustration used in Hauser. Select either image to enlarge.</figcaption></figure>
</div>

Choose a provider under **Room and exterior pictures**, then open the room
and choose **Create a new picture**. Check the photo crop, room and provider
before approving each step. Remove people and sensitive details first.

| Optional provider | What leaves your server |
| --- | --- |
| [OpenAI](/docs/integrations/openai/) with ChatGPT access or an API key | The selected crop and prompts, intermediate images for illustration and the selected daylight image for later views and supported surface detection. |
| Cloudflare Workers AI with your own account ID and token | A resized reference and intermediate image with prompts for the initial illustration. Hauser derives darker and overcast versions locally. |

Both services may charge or apply limits. Review the confirmation before
starting or retrying. Call counts are not price estimates. The hosted demo
uses prepared pictures.

### 4. Draw it yourself

In the manual editor, choose **Prepare with AI** on a version to copy its
prompt and download a reference. You decide whether to share them with
another service. Its own terms and costs apply. Bring the finished picture
back with **Upload finished picture**.

## Creating art styles

For additional styles in 0.101.0, use ChatGPT access or an OpenAI API key.
Select the rooms and styles and check the count before confirming. OpenAI
receives the selected daytime pictures. You can close the dialog and check
progress in **Room and exterior pictures**.

Tap the palette to switch between available styles. Hold it to choose which
ones to cycle through. **Manage connection → Switch to manual** changes the
mode on this device and keeps existing pictures and styles.

## The library

Open **Manage picture library** to see saved sets. In a room, **Choose from
library** lets you assign one. Keep a backup before replacing pictures.

## In the native iOS app

The [native app](/docs/integrations/companion-app/) has its own releases.
Apple Home connects directly and does not use this server’s lighting editor.
