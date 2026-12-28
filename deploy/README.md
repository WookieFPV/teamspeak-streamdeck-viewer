# Deployment

The app is a long-running process; on the production device it is managed by systemd.

`streamdeck-ts-viewer.service` assumes the checkout lives in `/home/pi/streamdeck-ts-viewer`, runs
as user `pi`, and runs the executable from `bun run build-aot`. Adjust
`User`/`Group`/`WorkingDirectory` if your device differs.

## Install

```sh
sudo cp deploy/streamdeck-ts-viewer.service /etc/systemd/system/
sudo cp deploy/streamdeck-ts-viewer.logrotate /etc/logrotate.d/streamdeck-ts-viewer
sudo systemctl daemon-reload
sudo systemctl enable --now streamdeck-ts-viewer
```

If the app was previously started from a `@reboot` crontab entry, remove that line — otherwise both
would start a copy after a reboot and the second one fails to claim the Stream Deck.

## Day to day

```sh
sudo systemctl restart streamdeck-ts-viewer   # after a `bun run build-aot`
sudo systemctl status streamdeck-ts-viewer
tail -f ~/streamdeck.log                      # the app's own log (appended, not truncated)
journalctl -u streamdeck-ts-viewer            # stdout mirror + start/stop/crash noise
```

Logs: stdout is appended to `~/streamdeck.log` (rotated at
10MB by `streamdeck-ts-viewer.logrotate`) and the
app additionally writes a self-rotating file via winston
(`src/utils/logger.ts`, `streamdeck.log` + 5x 1MB in the working directory,
override with `LOG_FILE`). Either way history now survives restarts - the old
`>` redirect truncated the log on every start.

`dist/` is not in git, so a deployment is `git pull && bun install --frozen-lockfile`, stop the
service (the compiler needs the RAM), `bun run build-aot`, start it again.
