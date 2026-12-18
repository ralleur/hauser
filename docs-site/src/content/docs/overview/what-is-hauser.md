---
title: What is Hauser?
description: An everyday interface for your smart home, with rooms and their controls together.
sidebar:
  order: 1
---

Hauser is an everyday interface for your smart home. You choose a room, see its
picture and use the lights, scenes or heating in that space. It is made for the
people who live there, including those who did not set up the smart home.

<figure>
  <a href="https://hauserhome.app/media/hero-home.webp"><img src="/media/hero-home-1100.webp" width="1100" height="623" alt="The Hauser web demo: a sunlit living room beside its rooms, scenes, lights and heating controls." decoding="async" /></a>
  <figcaption>The actual web demo. Select the image to view it at full size.</figcaption>
</figure>

## The idea

The room is the starting point. Its controls stay together. Classic pictures
change between prepared lighting states. With [local lighting](/docs/using/room-images/),
a tap on a mapped lamp operates it and changes the light in the picture.

A wall panel has a different job while nobody is touching it.
[Standby](/docs/using/standby/) shows the clock and household information;
on a phone, the room grid leads to the controls for one room at a time.

When you operate a device, Hauser shows feedback immediately, then reconciles
it with the connected system. That feedback is not a guarantee that the device
has already responded. A failed command is reported rather than left looking
successful.

## Choose your connection

| Your home | How Hauser fits |
| --- | --- |
| **Home Assistant** | Install the Hauser server as a Home Assistant App or with Docker Compose. Open it in a browser on a panel, tablet or phone; the iOS and Android apps can pair with it too. Home Assistant keeps managing integrations and automations. |
| **Apple Home** | Use the native iPhone or iPad app. It reads your rooms and supported accessories directly through HomeKit. No Home Assistant or Hauser server is required. |
| **Just looking** | [Try the interactive room](https://hauserhome.app/?lang=en#try) or [explore all demo rooms](https://hauserhome.app/demo/#image) with simulated devices. |

The native app and the web interface are separate implementations. Their
available features depend on the connection and platform; see
[platforms](/docs/overview/platforms/) and the
[iOS app guide](/docs/integrations/companion-app/).

## Accounts, cost and data

Hauser is free software with no Hauser account or subscription for everyday
control. A Home Assistant installation runs on your own hardware. Apple Home
uses the permissions and services of your Apple setup.

Optional features can use external services: image providers receive the photo
you choose, weather and maps request public data, and Notion is a cloud service.
Their access requirements and limits are separate from Hauser. See
[requirements](/docs/getting-started/requirements/) before enabling them.

## Start with your home

Choose [Apple Home on iOS](/docs/integrations/companion-app/#apple-home)
or [a Home Assistant installation](/docs/getting-started/requirements/#home-assistant).
Hauser is in public beta; the [feature index](/docs/overview/features/)
distinguishes implemented and experimental features.
