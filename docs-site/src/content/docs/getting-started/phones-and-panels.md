---
title: Phones and panels
description: Opening Hauser on a wall panel, a tablet and a phone.
sidebar:
  order: 5
---

This page covers the **web interface** on a Hauser server. On iPhone or iPad, you can also use the [native app](/docs/integrations/companion-app/) — directly with Apple Home or paired to that server.

The wizard ends by showing the address Hauser was opened through. The same address is always available under **System → Connections → Services → Address for phone and tablet**, with a copy button and a QR code.

## Wall panel or tablet

1. Open the address in the tablet's browser.
2. Put the browser into full-screen or kiosk mode. On iPadOS, *Guided Access* keeps the panel on Hauser. Android kiosk browsers work too.
3. Hauser draws its own header, so the system status bar can stay hidden.
4. [Use mode](/docs/using/edit-and-use-mode/) hides configuration shortcuts.
   For selected lights only, check [limited displays](/docs/using/edit-and-use-mode/#limited-displays).

Landscape is the panel layout. Portrait works as well: the room tiles take the upper band, the controls the full width below.

## Phone

1. Open the address in the phone's browser.
2. Add Hauser to the home screen. It then runs standalone as a web app, with the [phone layout](/docs/using/phone/).
3. For an app connection, use the separate [iOS pairing code](/docs/integrations/companion-app/#pairing-with-a-qr-code)
   or [Android pairing](/docs/integrations/companion-app/#android-app).
   The address QR code only opens the browser.

## Several devices

Full-access devices share one household. Some settings belong to the device, not the household: the appearance mode, the standby switch, the city map switch, the phone bottom bar order, rooms per row and edit or use mode. You can leave a panel in Use mode and change settings on your phone.

## Offline behaviour

When Home Assistant is unreachable the room picture stays, the controls dim and the title bar shows one word: *Disconnected*. A tap retries. Hauser never replaces a failed connection with fake data.

When the Hauser server itself is unreachable, the panel shows the time, the date and the coming days in the standby style, with one sentence about the cause and a reload button.
