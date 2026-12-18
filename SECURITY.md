# Security

## Reporting a vulnerability

**Keep the report private.** Do not open a public issue or post details in
a discussion, pull request or forum.

1. Check [Hauser’s GitHub Security page](https://github.com/ralleur/hauser/security).
   If you see **Report a vulnerability**, use that private form.
2. If the form is missing, sign in to the Home Assistant Community. If your
   account can send private messages and you see a message option on
   [the maintainer’s profile](https://community.home-assistant.io/u/ralleur),
   ask only “How can I contact you confidentially about Hauser?” Keep the
   report, personal data and attachments out of the forum, even in a private message.
3. Alternatively, in your own standard Hauser web installation, use the
   **?** button to ask the same question. Add a reply address, uncheck the
   error log if offered and include no details. [Feedback includes technical
   information](https://hauserhome.app/docs/reference/faq/#how-do-i-report-a-problem-or-make-a-suggestion).
   The demo sends nothing.

If you have no confirmed private channel, hold back the report. Private
messaging may be unavailable and a reply is not guaranteed.

In the private GitHub form or through a confidential channel confirmed by
the maintainer, share only the affected version, a brief description, minimal
steps to reproduce the problem and its impact. Remove credentials, tokens,
pairing codes, private addresses and household data first.

## Scope and expectations

Hauser is a self-hosted technical beta maintained as a personal hobby project.
It carries **no service level agreement, no guaranteed response time, and no
security support commitment**. Please calibrate your expectations accordingly
before deploying it anywhere that matters.

The Hauser server is designed for a trusted home network and a Home
Assistant instance you control. It has not been audited. Never forward its
web port to the internet. See the [remote access guide](https://hauserhome.app/docs/integrations/remote-access/)
for separate access options.

## Trust model

**By default the web port has no separate login.** Anyone who can reach it
can operate the home, including lights, heating and cameras. Keep untrusted
devices on a separate network. Browser origin checks help prevent cross-site
requests. They do not authenticate a device. Use mode and the edit PIN change
access to editing while everyday controls remain available.

- **Companion apps** [pair with the server](https://hauserhome.app/docs/integrations/companion-app/#home-assistant)
  on the home network using a one-time code. Each paired device gets its own
  revocable token. Pairing your phone alone leaves default browser access open.
- **[Limited displays](https://hauserhome.app/docs/using/edit-and-use-mode/#limited-displays)**
  require the Home Assistant App’s Supervisor connection. The server limits
  a display to viewing or switching selected individual lights. When you
  enable this feature, other unpaired browsers on the home network need a
  code. The current browser and paired private devices keep full access.
  Limited displays are unavailable with Docker Compose or in hotel mode.
- **[Hotel mode](https://hauserhome.app/docs/using/hotel-mode/)** is an
  experimental option for a dedicated guest panel in one holiday apartment.
  It is off by default. During a stay the server restricts guest access to
  the devices, actions and values you allow. Guests receive no Home Assistant
  token. Settings require a separate admin PIN session that expires after
  15 minutes of inactivity. You must also secure the tablet in kiosk mode.

## Home Assistant connection

- **Home Assistant OS** runs the Hauser App through the Supervisor. The
  browser connects to the Hauser gateway. The Supervisor token stays in
  the server process.
- **Docker Compose** uses the Home Assistant address and long-lived access
  token you enter in your own setup wizard. In normal use the browser connects
  directly to Home Assistant. Use a dedicated token you can revoke. Protect
  the `/data` volume and its backups as secrets.

## Things worth knowing

- The document view has a convenience PIN for shared tablets. It does not
  protect access to the rest of Hauser.
- The Compose container runs as an unprivileged user with a read-only root
  filesystem, dropped Linux capabilities and three writable persistent volumes.
- `GET /api/health` deliberately requires no authentication so the container
  runtime can probe it. It returns readiness metadata and the first config issue,
  never credentials or configuration values.
- [Optional services](https://hauserhome.app/docs/getting-started/requirements/#optional-services)
  such as weather, maps and room illustration can send data outside your network.
