---
title: Hauser guide
description: Choose Home Assistant or Apple Home, test a light, add a room photo and find help for iPhone, iPad and Android.
template: splash
hero:
  title: Hauser,<br><span class="guide-telling">step by step.</span>
  tagline: Start with the system you use. Switch one light, then put it in a picture of your room.
  image:
    html: '<figure class="guide-hero-image"><img src="/media/hero-rooms-detail.webp" width="740" height="808" alt="An actual iOS demo detail: illustrated room cards for the living room, kitchen, bedroom and bathroom." decoding="async"><figcaption>Your rooms at a glance · iOS demo detail</figcaption></figure>'
  actions:
    - text: Find your setup
      link: '#start-here'
    - text: Try the interactive room
      link: https://hauserhome.app/?lang=en#try
      variant: minimal
      icon: external
tableOfContents: false
---

## Start here

<div class="guide-paths not-content">
  <a class="guide-path" href="/docs/getting-started/requirements/#home-assistant">
    <span class="guide-path-label">Browser · iOS · Android</span>
    <strong>I use Home Assistant.</strong>
    <span>Run Hauser on Home Assistant OS or a Docker host. Open it in your browser and check one light before pairing a phone.</span>
    <span class="guide-path-link">Choose an installation <span aria-hidden="true">→</span></span>
  </a>
  <a class="guide-path" href="/docs/integrations/companion-app/#apple-home">
    <span class="guide-path-label">iPhone &amp; iPad</span>
    <strong>I use Apple Home.</strong>
    <span>Install the native app through TestFlight. Give it permission to use your Apple Home. No Hauser server is needed.</span>
    <span class="guide-path-link">Set up the iOS app <span aria-hidden="true">→</span></span>
  </a>
</div>

Just looking? [Try the interactive room](https://hauserhome.app/?lang=en#try)
or [explore all demo rooms](https://hauserhome.app/demo/#image).
The lights and blinds are simulated. The prepared styles use no pictures from your home.

Already installed? [Test one light](/docs/getting-started/first-setup/#test-one-light)
or [preview and restore room lighting](/docs/using/room-images/#updating-existing-rooms).
For help from an agent you already use, see [optional guided setup](/docs/getting-started/agent-guided-setup/).

## Make it yours

<div class="guide-topics not-content">
  <a href="/docs/using/rooms/"><span aria-hidden="true">01</span><div><strong>Bring your rooms together</strong><p>Arrange rooms, assign devices and choose what the household sees.</p></div><span aria-hidden="true">→</span></a>
  <a href="/docs/using/room-images/"><span aria-hidden="true">02</span><div><strong>Use pictures of your home</strong><p>Keep the defaults, upload a picture or compare the optional image providers.</p></div><span aria-hidden="true">→</span></a>
  <a href="/docs/getting-started/phones-and-panels/"><span aria-hidden="true">03</span><div><strong>Settle it onto your devices</strong><p>A panel for the hallway, a phone for the sofa, and the right setup for each.</p></div><span aria-hidden="true">→</span></a>
</div>

## Find what you need

| If you want to… | Go to… |
| --- | --- |
| Change a light, scene or room temperature | [Devices](/docs/using/devices/) · [Scenes](/docs/using/scenes/) · [Climate](/docs/using/climate/) |
| Make the resting panel useful | [Standby](/docs/using/standby/) · [Calendar](/docs/using/calendar/) · [Shopping list](/docs/using/shopping-list/) |
| Check whether a feature fits your setup | [Platforms](/docs/overview/platforms/) · [Feature status](/docs/overview/features/) |
| Update safely or fix a problem | [Updates and backups](/docs/getting-started/updates-and-backups/) · [Troubleshooting](/docs/reference/troubleshooting/) · [FAQ](/docs/reference/faq/) |
| Configure or contribute to the code | [Configuration](/docs/reference/configuration/) · [Developer setup](/docs/developers/setup/) |

<div class="guide-status not-content">
  <strong>A personal project, in public beta.</strong>
  <p>The server, native iOS app and Android companion have separate releases. Android loads your server’s web interface. Features depend on your platform and connection.</p>
  <p><a href="https://github.com/ralleur/hauser/releases">Release notes</a> · <a href="https://github.com/ralleur/hauser/blob/main/ROADMAP.md">Roadmap</a> · <a href="https://github.com/ralleur/hauser/issues/new/choose">Report a problem</a></p>
</div>
