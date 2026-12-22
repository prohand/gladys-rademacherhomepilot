# Changelog

All notable changes to this integration are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[semantic versioning](https://semver.org/), bumped by the Release workflow.

## [Unreleased]

## [0.0.2] - 2026-12-22

- Maintenance release, no functional change.

## [0.0.1] - 2026-11-27

### Added

- First version of the Rademacher HomePilot integration, local network only (no cloud).
- Devices: roller shutters, awnings and blinds (state, position, slats), garage doors,
  switching actuators and plugs, dimmers and lights (brightness, colour), thermostats and
  radiator valves (set point, temperature, battery), sensors (weather, sun, door/window
  contact, motion, smoke, battery) and wall transmitters (one button per key, battery low).
- HomePilot classic API and newer `/hp` API detected automatically; optional password.
- Scene triggers: wall switch button pressed, shutter obstructed, HomePilot connection
  changed.
- Scene actions: run a HomePilot scene, enable or disable a HomePilot scene, automatic mode of
  a device, move all shutters.
- "HomePilot" dashboard widget: hub status, open shutters, open/close all, scene launcher.
- Configuration buttons: test the connection, list the scenes.
- English, French, German and Spanish texts and documentation.

[Unreleased]: https://github.com/prohand/gladys-rademacherhomepilot/compare/v0.0.2...HEAD
[0.0.2]: https://github.com/prohand/gladys-rademacherhomepilot/compare/v0.0.1...v0.0.2
[0.0.1]: https://github.com/prohand/gladys-rademacherhomepilot/releases/tag/v0.0.1
