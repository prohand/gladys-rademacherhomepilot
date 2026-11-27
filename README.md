# Rademacher HomePilot for Gladys Assistant

External integration for [Gladys Assistant](https://gladysassistant.com) that controls the
devices paired with a **Rademacher HomePilot** hub (HomePilot 9496, Start2Smart, HomePilot
bridge), **on the local network only** — no Rademacher cloud account, nothing leaves the house.

Built with the JavaScript SDK
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js),
from the official [template](https://github.com/GladysAssistant/integration-template-js).

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) ·
[Español](docs/es.md).

## Features

| HomePilot device                    | Gladys features                                              |
| ----------------------------------- | ------------------------------------------------------------ |
| Roller shutters, awnings, blinds    | Shutter state (open / stop / close), position, slat position |
| Garage door openers                 | Shutter state, position                                      |
| Switching actuators, plugs          | Switch on/off                                                |
| Dimmers, lights                     | Light on/off, brightness, colour                             |
| Thermostats, radiator valves        | Set point, temperature, battery                              |
| Weather / sun sensors               | Temperature, wind speed, brightness, sun angles, rain        |
| Door/window contacts, motion, smoke | Opening, motion and smoke sensors, battery                   |
| Wall transmitters, remote controls  | One button per key, battery low                              |

On top of the devices (Gladys 5.1+ capabilities):

| Capability     | Manifest key                     | What it does                                         |
| -------------- | -------------------------------- | ---------------------------------------------------- |
| Scene trigger  | `remote_button_pressed`          | A key of a wall transmitter / remote was pressed     |
| Scene trigger  | `cover_obstruction`              | A shutter stopped on an obstacle / motor blocked     |
| Scene trigger  | `connection_changed`             | The HomePilot stopped answering, or answers again    |
| Scene action   | `run_homepilot_scene`            | Start a HomePilot scene by name or number            |
| Scene action   | `set_homepilot_scene_enabled`    | Enable / disable the automatic triggering of a scene |
| Scene action   | `set_automatic_mode`             | Turn the HomePilot automations of a device on / off  |
| Scene action   | `move_all_covers`                | Open / close / stop every shutter (not garage doors) |
| Widget         | `homepilot_overview`             | Hub status, open shutters, open/close all, scenes    |
| Config buttons | `test_connection`, `list_scenes` | Check the link, list the scenes Gladys can start     |

Catalog metadata: `transports: ["local"]` (local badge per device, `unreachable` when the hub
or the device does not answer), `countries` (DE, AT, CH, NL, BE, LU, FR, IT, DK, PL),
`keywords`, categories `protocols`, `climate`, `lighting`. All texts in English, French,
German and Spanish. Requires **Gladys ≥ 5.3.0**.

## How it works

HomePilot exposes the JSON API its own web interface uses (classic firmware at `/`, newer
firmware at `/hp`, both detected). There is no push channel, so one loop reads every state at
the configured interval (3 requests for the whole house) and publishes only what changed.
Wall transmitter presses and shutter obstacles are read from the per-device event
timestamps. See [CLAUDE.md](CLAUDE.md) for the architecture and the invariants.

## Project structure

```
.
├─ index.js                       # SDK bootstrap
├─ src/
│  ├─ app.js                      # every SDK handler
│  ├─ homepilot/                  # HTTP client, device model, sync loop
│  ├─ devices/                    # one file per device kind
│  ├─ capabilities/               # actions, scene actions/triggers, widget
│  ├─ config.js · i18n.js · messages.js
├─ docs/{en,fr,de,es}.md          # user documentation (re-hosted by Gladys)
├─ test/                          # node --test, fake Gladys + in-memory HomePilot
├─ gladys-assistant-integration.json
├─ Dockerfile                     # Node 24 Alpine, non-root, read-only rootfs ready
├─ CHANGELOG.md · SECURITY.md · CLAUDE.md
└─ .github/                       # CI, Release, Build, GitHub releases, Dependabot
```

## Development

```bash
npm install
npm test               # unit tests (no network, no hardware)
npm run lint           # ESLint
npm run format:check   # Prettier
npx --yes github:GladysAssistant/integration-store --skip-image-check .   # store checks
```

Run against a real hub:

```bash
GLADYS_HOST_API_URL="http://localhost:1443" \
GLADYS_INTEGRATION_TOKEN="<token>" \
GLADYS_INTEGRATION_SELECTOR="rademacher-homepilot" \
LOG_LEVEL=debug \
npm start
```

## Workflows

Same workflows as [prohand/gladys-devmel](https://github.com/prohand/gladys-devmel):

- **CI** (`ci.yml`): Prettier, ESLint, tests on Node 22 and 24; on pull requests, the store
  admission checks and a Docker build.
- **Release** (`release.yml`, Actions → Release → patch / minor / major): bumps the version
  everywhere, moves `[Unreleased]` of the changelog under the new version, tags, builds the
  multi-arch image (`ghcr.io/prohand/gladys-rademacherhomepilot:<version>` + `latest`), runs
  the full store checks and publishes the GitHub Release.
- **Build** (`build.yml`): multi-arch image on a tag, or a test image from any branch by hand.
- **GitHub releases** (`github-release.yml`): one Release per version tag.
- **Dependabot**: weekly npm, monthly GitHub Actions and Docker base image.

The first release: run **Release** with **major** to publish 1.0.0. Then add the GitHub topic
`gladys-assistant-integration` to the repository so the store indexes it, and turn on
**Private vulnerability reporting** (see [SECURITY.md](SECURITY.md)).

## License

Apache-2.0
