# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) and to human contributors when
working with code in this repository.

## What this is

A Gladys Assistant **external integration** (Node 22+, ESM, no build step, one runtime
dependency: `@gladysassistant/integration-sdk`) for the **Rademacher HomePilot** hub
(HomePilot 9496, Start2Smart, HomePilot bridge) and the DuoFern / Z-Wave / Zigbee devices
paired with it: shutters, awnings, garage doors, switches, plugs, dimmers, lights,
thermostats, radiator valves, sensors and wall transmitters. Requires Gladys 5.3+ (manifest
`keywords` and `countries`). Started from the official JavaScript template
(GladysAssistant/integration-template-js); CI and release workflows mirror prohand/gladys-devmel.

Local network only: the integration talks HTTP to the hub, there is no Rademacher cloud API.
The manifest declares `"transports": ["local"]`.

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/sync.test.js             # one file
node --test --test-name-pattern "scene"   # tests whose name matches
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx --yes github:GladysAssistant/integration-store --skip-image-check .   # store checks
```

The CI (`.github/workflows/ci.yml`) runs `format:check`, `lint` and `test` on Node 22 and 24;
on pull requests it also runs the store admission checks and builds the Docker image.
Releases: **Actions → Release** only (bumps `package.json`, manifest `version` +
`docker_image`, rolls `CHANGELOG.md`, tags, builds amd64 + arm64, publishes the GitHub Release).

## Architecture

```
index.js                     creates the SDK client, registerHandlers(), connect()
src/app.js                   every SDK handler (scan, setValue, actions, scenes, widget, config)
src/config.js                DEFAULT_CONFIG (mirrors the manifest defaults) + normalization
src/i18n.js                  LANGUAGES = en, fr, de, es; pick / localize
src/messages.js              connection error messages (4 languages)
src/homepilot/client.js      HTTP client: API flavour ('' or '/hp'), salted login, cookie, endpoints
src/homepilot/model.js       capabilities -> device kind (DEVICE_TYPE_LOC) and features
src/homepilot/sync.js        the loop: discover, read states, events, orders, connection status
src/devices/<kind>.js        one kind per file: features(), states(), command()
src/capabilities/            manifest actions, scene actions, scene triggers, dashboard widget
docs/{en,fr,de,es}.md        user documentation, re-hosted by Gladys (en + fr mandatory)
test/helpers/fakeHomePilot.js in-memory HomePilot behind a fetch-compatible function
```

### HomePilot API (what the code relies on)

- `POST /authentication/password_salt`: 500 (error 5007) = no password set; 200 = salt.
  Login: `POST /authentication/login { password: sha256(salt + sha256(pwd)), password_salt }`,
  then the session cookie. The newer firmware prefixes everything with `/hp`.
- `GET /devices` → `payload.devices[].capabilities[]` (identity, commands, event timestamps).
- `GET /v4/devices?devtype=Actuator|Sensor|Transmitter` → `devices` / `meters` /
  `transmitters`, with `statusesMap` (actuators), `readings` (sensors), `batteryStatus`,
  `batteryLow`, `statusValid`.
- `PUT /devices/{did} { name, value? }`: `POS_UP_CMD`, `POS_DOWN_CMD`, `STOP_CMD`,
  `GOTO_POS_CMD`, `SET_SLAT_POS_CMD`, `TURN_ON_CMD`, `TURN_OFF_CMD`, `SET_RGB_CMD`,
  `TARGET_TEMPERATURE_CFG`, `AUTO_MODE_CFG`.
- `GET /scenes`, `POST /scenes/{id}/actions` (`EXECUTESCENE` / `SWITCHSCENE`).

### Invariants worth knowing

- **Positions are mirrored.** HomePilot: 0 = open (top), 100 = closed. Gladys: 100 = open.
  Shutter state: 1 open, 0 stopped/in between, -1 closed.
- **Thermostats speak tenths**: `Position` 215 = 21.5 °C set point, `acttemperatur` the
  measure. The set point is written in degrees, rounded to 0.5, within the capability bounds.
- **Opening sensors**: Gladys 1 = closed, 0 = open; a tilted window is open.
- **External ids are forever**: `gladys.externalIds('device', 'uid-<PROT_ID_DEVICE_LOC>')`
  (the radio address, which survives a hub reset), `did-<did>` only when there is none. One
  `device` namespace for every kind, so a reclassification never changes an id. Feature keys,
  manifest keys (config, actions, triggers, scene actions, widget) are stored by users: never
  rename them.
- **No push from the hub**: one loop reads the states at `refresh_interval`, publishes them with
  `publishChangedStates` (30 min heartbeat), and reads `GET /devices/{did}` only for wall
  transmitters (`KEY_PUSH_CH<n>_EVT` timestamps) and shutters with obstacle detection. The
  first value seen is only recorded: a press before the start is never replayed.
- **After an order**, two extra reads at 2 s and 10 s. Laps never overlap.
- **Every feature declares `name`, `min`, `max`, `read_only`, `has_feedback`** (NOT NULL in
  Gladys). `test/devices.test.js` checks it against the SDK's fake Gladys.
- **Never log** the password, the salt or the cookie. The container writes nothing (rootfs
  read-only, only `/data` writable).
- `move_all_covers` and the widget buttons never move garage doors (group 8).

### Manifest

`test/manifest.test.js` keeps `gladys-assistant-integration.json` in sync with the code:
config defaults, action / scene action / widget handlers, fired triggers and their data keys,
4 languages on every text, `gladys_version >=5.3.0`, `transports`, `countries`, `keywords`,
version = `package.json` = `docker_image` tag.

## Conventions

- **Versions belong to the Release workflow**: never edit `version` or the `docker_image` tag
  by hand.
- **Changelog**: every user-visible change adds a line under `## [Unreleased]` in
  `CHANGELOG.md` (`### Added`, `Changed`, `Fixed`, `Removed`, `Security`). Never write a
  version heading.
- **User-facing text** is `{ en, fr, de, es }` (built with `src/i18n.js`); the four
  `docs/*.md` are kept in sync.
- Prettier formats, ESLint catches mistakes. Comments explain **why**, in English. Tests never
  touch the network.
