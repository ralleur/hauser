---
title: Room pictures
description: Use the bundled illustrations, upload your own pictures, or turn a room photo into an illustration with an optional provider.
sidebar:
  order: 20
---

Open **Settings → Home → Rooms & devices → Room and exterior pictures**.
The top of the page shows your picture mode. Each room shows its next step
or the progress of a running job.

## Updating existing rooms

Updating Hauser keeps your pictures, crops, controls and active lighting.
It does not start image generation. Classic rooms continue using their
prepared day, evening and lights-off pictures until you choose to switch.

1. Choose **Set up now** beside a room with a daylight picture. To work
   through several rooms, use the update button above the room list.
2. Check the preview. Mark each lamp opening and window as needed, then
   match them to the right devices. Previewing sends no device commands.
3. Choose **Continue to activation** and **Enable for this room**. You can
   leave before confirming and keep the room as it was.

To undo the switch, open the room, choose **Try lighting on the current
picture** and confirm **Restore previous picture**. The server keeps one
previous assignment for this step.

## Creating art styles

Connect your ChatGPT subscription for the recommended setup. An OpenAI
API key also works. Choose the rooms and styles, check the number of pictures
and confirm the job. OpenAI receives the selected daylight pictures. Charges
or usage limits may apply. You can close the dialog and check progress
per room. If a job fails, retry the missing styles.

Tap the palette to change styles. Hold it to choose which available styles
to cycle through. Switching to manual setup on this device keeps the pictures
you already have. Manual uploads and local lighting work without an external
image service.

## Choose how to make yours

<dl class="guide-options not-content">
  <div><dt>Keep the defaults</dt><dd>Nothing extra to connect. The illustrations come bundled with Hauser.</dd></div>
  <div><dt>Upload a picture</dt><dd>Use your own JPEG, PNG, WebP or AVIF. Hauser stores it on your server and derives the darker variants locally.</dd></div>
  <div><dt>OpenAI</dt><dd>Connect your own API or ChatGPT access. Your selected photo and prompts go to OpenAI; provider charges or plan limits apply.</dd></div>
  <div><dt>Cloudflare Workers AI</dt><dd>Connect your Cloudflare account and API token. Cloudflare processes the photo under its own allowance and limits; Hauser derives darker variants locally.</dd></div>
  <div><dt>A service you choose</dt><dd>Take the wizard’s prompt to an image service you use, then upload the finished versions. That service determines the cost and where processing happens.</dd></div>
</dl>

Hauser does not charge for the wizard. It cannot promise that a provider is
free, available or included in your existing plan. Generation is optional;
everyday room control works without it. The hosted demo does not generate
pictures.

## 1. Keep the defaults

The bundled illustrations come from the maker’s home. Hauser selects a default
for each room by name. You can replace it later or restore it after removing
a custom picture.

## 2. Upload your own

In **Room and exterior pictures**, tap the room’s picture and upload
a JPEG, PNG, WebP or AVIF. Hauser derives darker evening and lights-off
versions plus a locally muted overcast version, without an AI call. Missing
overcast versions of older uploads are filled in after an update; supplied
versions are preserved. An upload does not recreate the room or find its windows; use the
editor if you want to mark window areas for weather effects.

## Adjust an existing picture

Under **Set up image → Image framing**, choose **Phone** or **Wall panel**
and move the horizontal and vertical sliders. The preview shows the selected
crop. Both choices are saved separately for the room, including bundled
pictures. The native iOS app uses the same settings. Window effects and
device touch zones follow the chosen crop.

Open the room’s picture settings. Once a custom picture is assigned, the
overview shows its preview and creation method, followed by **Windows** and
the lighting variants. Mark or adjust the windows here, without reopening
the wizard. Draw a rectangle over each pane, then drag its corners to fit
slanted or perspective windows. Existing polygon markings keep their shape.
Tap inside a marking to remove it. On a phone, draw directly on the image.

For uploaded pictures, replace individual variants or derive them again from
the day picture, including **Overcast**. The local overcast version mutes the
colours and brightness; it does not redraw sunlight or shadows already in the
illustration. For manually created pictures, the prompts are available
with each variant. Generated sets show their available versions. Older
pictures without a recorded method use a general source label.

Choose **Upload picture** or **Choose from library** to replace the current
picture. With a provider connected, you can also create a new picture.

The native iOS app offers the same overview. Changes to Home Assistant room
pictures are saved to the shared server; Apple Home pictures stay on the device.

## 3. Let the wizard draw it

The wizard turns a selected photo into an illustration in Hauser’s style.
The example below is the existing source photo and the illustration used for
the demo living room. Generated results need your review.

<div class="guide-comparison">
  <figure><a href="https://hauserhome.app/media/wizard-input-raw-1100.webp"><img src="/media/wizard-input-raw-1100.webp" width="1100" height="825" loading="lazy" decoding="async" alt="The original living-room photo, with a sofa, dining table, balcony door and toys." /></a><figcaption>Source photo · the maker’s living room.</figcaption></figure>
  <figure><a href="https://hauserhome.app/media/room-light-1100.webp"><img src="/media/room-light-1100.webp" width="1100" height="778" loading="lazy" decoding="async" alt="The same living room as Hauser’s bundled illustration, retaining the sofa, table and balcony door." /></a><figcaption>The illustration used in Hauser. Select either image to enlarge.</figcaption></figure>
</div>

1. Open **Room and exterior pictures**.
2. Connect your provider and choose a room. Open **Create a new picture**.
3. Select the room and photo, then choose the crop and focus point.
4. Create and review the variants. OpenAI generates the lighting variants and
   analyses visible surfaces. With Cloudflare, Hauser derives darker variants
   from the day image; you mark the windows yourself.
5. Publish the reviewed set. Hauser activates it together and derives the
   smaller phone images.

An overcast variant can support rainy-day scenes. **Outside (energy)** is
also a target: a house picture becomes the stage of the
[energy screen](/docs/using/energy/).

:::caution[Before sending a photo]
With OpenAI or Cloudflare, the photo you select leaves your home. Provider
credentials are stored on the Hauser server. The wizard explains the upload;
OpenAI steps also show confirmations and a provider-call count, which is not
a bill estimate. Check your provider’s access and usage terms before starting.
See [OpenAI access](/docs/integrations/openai/) for that connection.
:::

## 4. Draw it yourself

Choose **you draw it yourself** to use the image service you prefer. That
service determines any cost and how your photo is handled. Hauser provides a
workbench with one card per variant: day, evening, lights-off and overcast.

1. Download the input image for the pass: the original photo for day, or the
   accepted day illustration for later variants.
2. Copy the prompt and use it with that image in your chosen service.
3. Upload the finished image to its matching card. Review which variants are
   supplied, derived from day, or still missing.

Under **Windows**, mark each pane so that rain and snow stay inside those
areas. This also works for sets generated with Cloudflare. Hauser does not
send a photo to the service for you in this manual path.

## The library

Finished sets stay in the library under **Rooms & devices**. Assign a set to a
room, switch between sets or delete an old one. Assigning a set updates that
room’s picture.

## Devices in the picture

In the room configuration, **Assign devices** gives every device of the room a
spot in its picture. A lamp gets a light zone: drag the corners to stretch it
into an ellipse and the handle on top to turn it, so it can follow a lampshade
or the table it lights. Every other device gets a point.

Tap a lamp to switch it or tap a blind at the height you want. Hold the
lamp or blind to open its slider, then tap the three dots for more controls.
A camera brings its image to the front. In the **Image control** view of the
[home screen](/docs/using/home-screen/#three-views), the picture is the
only control.

With local lighting active, each lamp fades in and out independently.
The room uses stored light maps. Switching a light never starts an image
generation job.

## In the native iOS app

The [native app](/docs/integrations/companion-app/) has its own image
workflow and provider availability. Apple Intelligence image generation is
experimental and depends on the OS, hardware and beta build; do not rely on it
as part of the standard setup. Local model support for the web server remains
roadmap work.
