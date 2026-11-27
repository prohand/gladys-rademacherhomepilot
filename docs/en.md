# Rademacher HomePilot

Control the Rademacher devices paired with your **HomePilot** hub (HomePilot
9496, Start2Smart, HomePilot bridge) from Gladys: roller shutters and awnings,
garage doors, switches and plugs, dimmers and lights, thermostats and radiator
valves, sensors, and wall transmitters.

Gladys talks to the hub **directly on your local network**, with the same API
as the HomePilot web interface. No Rademacher cloud account is needed, and
nothing leaves your home.

## Prerequisites

- A HomePilot already set up with the Rademacher app, with your devices paired.
- The HomePilot and Gladys on the **same local network**.
- The **IP address** of the HomePilot. You find it in the HomePilot app
  (Settings > Network) or in the device list of your router. Give it a
  **fixed address** in your router (DHCP reservation), so it does not change.
- The **password** of the HomePilot web interface, only if you set one.

## Configuration

1. Open the **Configuration** tab of the integration.
2. Fill in the **HomePilot address**, e.g. `192.168.1.20` (a host name or
   `http://192.168.1.20:80` work too).
3. Fill in the **password** only if the web interface of the hub asks for one.
4. Optional: change the **refresh interval** (30 seconds by default, 5 seconds
   at least). It is how often Gladys reads the states of your devices.
5. Save. The status at the top of the page turns to "Connected", and your
   devices appear in the **Discovery** tab: add the ones you want.

Use the **Test the connection** button to check the link: it says how many
devices and scenes were found, and the hub firmware version.

## What you get in Gladys

| HomePilot device                                | In Gladys                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| Roller shutter, awning, blind (RolloTron, tube) | Shutter: open / close / stop, position 0–100 % (100 = open)        |
| Shutter with slats                              | Same, plus the slat position                                       |
| Garage door opener                              | Shutter (open / close / stop, position when available)             |
| Switching actuator, smart plug                  | Switch on/off                                                      |
| Dimmer, light                                   | Light on/off, brightness, colour (colour lights)                   |
| Thermostat, radiator valve                      | Set point (°C), measured temperature, battery                      |
| Weather / sun sensor                            | Temperature, wind speed, brightness, sun elevation and angle, rain |
| Door/window contact                             | Opening sensor (a tilted window counts as open), battery           |
| Motion detector                                 | Motion sensor, battery                                             |
| Smoke alarm                                     | Smoke sensor, battery                                              |
| Wall transmitter, remote control                | One button per key, battery low                                    |

Each device shows a **local** badge while the hub answers, and **unreachable**
when the hub (or the device, for the hub) cannot be reached.

## Scenes

### Triggers

- **Wall switch button pressed**: a key of a DuoFern wall transmitter or
  remote control was pressed. Filter on the transmitter and the button
  number; the scene can read `device_name` and `channel`. The press is seen
  at the next refresh: keep the refresh interval short (5–10 s) if you use it.
  Several presses between two reads count as one.
- **Shutter obstructed**: a shutter stopped on an obstacle, or its motor is
  blocked (only for the motors that report it).
- **HomePilot connection changed**: the hub stopped answering (`lost`), or
  answers again (`restored`). Handy to get a notification.

### Actions

- **Run a HomePilot scene**: starts a scene stored in the HomePilot, by its
  name (as in the app) or its number. Use **List the scenes** in the
  Configuration tab to see them. By default, only the scenes allowed for a
  "manual start" in the HomePilot app can be started; turn on **Allow every
  HomePilot scene** to start the others too. Output: `executed`, `scene_name`.
- **Enable or disable a HomePilot scene**: turns the automatic triggering of a
  scene on or off (e.g. disable "Wake up" during the holidays).
- **Automatic mode of a device**: turns the HomePilot automations of one device
  (timers, sun, dusk, dawn…) on or off. Output `applied` is `false` when the
  device has no automatic mode.
- **Move all shutters**: opens, closes or stops every shutter at once. Garage
  doors are never moved by this action. Outputs: `moved`, `failed`.

## Dashboard widget

The **HomePilot** widget shows whether the hub is reachable, the number of
devices, how many shutters are open and the firmware version. Its buttons
open or close every shutter, and run a HomePilot scene (type its name or
number).

## Troubleshooting

- **"The HomePilot cannot be reached"**: check the IP address, that the hub is
  powered on, and that you can open `http://<address>` in a browser from the
  same network as Gladys.
- **"The HomePilot refused the password"**: type the password of the web
  interface of the hub again. It is not your Rademacher account password.
- **"This address answers, but not like a HomePilot"**: another device uses
  this address; check it in your router.
- **A device is missing**: only the device families listed above are shown.
  A device paired after the start appears in the Discovery tab within 10
  minutes, or at once with **Test the connection**.
- **A shutter position lags**: HomePilot reports the position of a moving
  motor with a delay. Gladys reads it again 2 and 10 seconds after each order,
  then at every refresh.
- **Logs**: in Gladys, open the integration's logs. Passwords are never
  written there.
