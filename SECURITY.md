# Security policy

## Supported versions

Only the latest release of the Rademacher HomePilot integration receives security fixes.
Update the integration from the Gladys store before reporting an issue.

| Version      | Supported |
| ------------ | --------- |
| 1.x (latest) | Yes       |
| older        | No        |

## Reporting a vulnerability

Please do **not** open a public issue for a security problem.

Report it privately through GitHub: open the **Security** tab of
[prohand/gladys-rademacherhomepilot](https://github.com/prohand/gladys-rademacherhomepilot/security),
then **Report a vulnerability**.

Include, when you can:

- the version of the integration, of Gladys and the HomePilot firmware;
- what an attacker can do, and the steps to reproduce it;
- any log line that helps (remove passwords, cookies and addresses first).

You should get a first answer within 7 days. A fix is released as a new version of the
integration, and the advisory is published once users can update.

## Scope

In scope: the code of this repository and the Docker image it publishes.

Out of scope: Gladys Assistant itself (report to
[GladysAssistant/Gladys](https://github.com/GladysAssistant/Gladys/security)), the HomePilot
firmware and the Rademacher apps and services (report to Rademacher).

## How the integration handles your data

- It only talks to the HomePilot address you configure, on your local network, over the
  HomePilot's own HTTP API. Nothing is sent to the Rademacher cloud or to any third party.
- The HomePilot password is stored by Gladys in a secret field. The integration sends only
  its salted hash, as the HomePilot web interface does, and never writes the password, the
  salt or the session cookie to the logs.
- The container runs as a non-root user on a read-only file system and writes no file.

## Good practices for users

- Set a password on the HomePilot web interface, and keep the hub on a trusted network.
- Give the HomePilot a fixed address, so Gladys never talks to another device by mistake.
- Keep Gladys, the integration and the HomePilot firmware up to date.
