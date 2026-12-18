---
title: OpenAI (room pictures)
description: Connect your own OpenAI access for room illustrations, with external photo processing and provider usage limits.
sidebar:
  order: 3
---

OpenAI is one optional provider for the [room-image wizard](/docs/using/room-images/).
It is not needed for everyday control. Hauser only uses it after you connect
your own access and choose that provider. Your access plan, costs and usage
limits are set by OpenAI; Hauser’s call count is not a billing estimate.

The wizard can also use Cloudflare, accept pictures made in another service,
or keep your uploaded and bundled images. Compare these paths in the
[room-picture guide](/docs/using/room-images/).

## Access

In Edit mode open **System → Home → Rooms & devices → Room and exterior pictures**.
Use **Connect ChatGPT · Recommended** to see available providers. If a
connection already exists, open **Manage connection → Change provider**.
Choose one of the following options.

- an **API key** (`YOUR_API_KEY`), or
- a **ChatGPT sign-in** through the device flow.

Both stay on the server in `room-image-auth.json` inside the data volume, the same file that holds a Cloudflare account ID and token if you chose that way instead. Enter keys only in your own trusted setup. The status shows when a sign-in has expired.

## What is sent

An illustration can send the selected photo crop, prompts and intermediate
images to OpenAI. Later steps may send the daylight image for lighting
variants or surface detection. For [art styles](/docs/using/room-images/#creating-art-styles)
OpenAI receives the selected daytime pictures.

## Privacy

Review each confirmation before starting or retrying. The hosted demo uses prepared pictures. Manual uploads and local lighting do not require OpenAI.

## Errors

An expired sign-in, an exhausted quota and a refused photo each get their own sentence with what to do next.
