import { execFile } from "node:child_process";
import { isOnline } from "~/utils/helper";
import { saveIncident } from "~/utils/incident";
import { logger } from "~/utils/logger";

/**
 * The pi's wifi can drop and never come back on its own (only a power cycle
 * fixed it): the deck then shows "err fetch error" forever. When the network
 * stays unreachable for `offlineMs`, reboot the device. Only armed under
 * systemd (INVOCATION_ID is set for services), so a dev machine never reboots.
 */
export const startNetworkWatchdog = (offlineMs: number, checkMs: number) => {
  if (!process.env.INVOCATION_ID) return;
  let lastOnline = Date.now();
  const timer = setInterval(async () => {
    if (await isOnline()) {
      lastOnline = Date.now();
      return;
    }
    const offlineFor = Date.now() - lastOnline;
    logger.warn(`network unreachable for ${Math.round(offlineFor / 1000)}s`);
    if (offlineFor < offlineMs) return;
    clearInterval(timer);
    const reason = `network unreachable for ${Math.round(offlineFor / 1000)}s, rebooting device`;
    logger.error(`network watchdog: ${reason}`);
    saveIncident(reason);
    execFile("sudo", ["-n", "systemctl", "reboot"], (err) => {
      if (err) logger.error(`network watchdog: reboot failed: ${err}`);
    });
  }, checkMs);
  timer.unref();
};
