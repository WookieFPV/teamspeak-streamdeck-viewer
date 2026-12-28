import { config } from "~/config";
import { envVars } from "~/envVars";
import { getStreamdeck } from "~/streamdeck/getStreamdeck";
import { isShuttingDown, markShuttingDown } from "~/streamdeck/shutdown";
import { paintStatusScreen } from "~/streamdeck/status";
import { getTsBackend } from "~/teamspeak/BackendFactory";
import { TsDrawClients } from "~/teamspeak/tsDrawClients";
import { getPollingDelay } from "~/teamspeak/tsHelper";
import { createRepeatLogger, retryDelay } from "~/utils/errorBackoff";
import {
  TimeoutError,
  wait,
  waitForNetwork,
  withTimeout,
} from "~/utils/helper";
import { saveIncident } from "~/utils/incident";
import { logger } from "~/utils/logger";
import { startNetworkWatchdog } from "~/utils/networkWatchdog";
import { waitForRefresh } from "~/utils/refreshTrigger";
import { beat, setStage, startWatchdog } from "~/utils/watchdog";

const runTsViewer = async () => {
  logger.info("run runTsViewer");
  logger.info(`cwd: ${process.cwd()}`);
  // the deck itself is the very first thing brought up, so startup progress
  // can be shown on it as early as possible - just one status tile plus the
  // clock, since there is no client data to show yet
  const streamDeck = await getStreamdeck();
  const bootSteps = 3;
  await paintStatusScreen(streamDeck, "deck", "black", `1/${bootSteps}`);

  await paintStatusScreen(streamDeck, "network", "black", `2/${bootSteps}`);
  await waitForNetwork();
  startNetworkWatchdog(config.networkRebootAfterMs, config.networkCheckMs);

  // short label to fit the key - mirrors the [TS]/[WS] log prefixes used by each backend
  const backendLabel = envVars.BACKEND_TYPE === "customApi" ? "api" : "ts3";
  await paintStatusScreen(streamDeck, backendLabel, "black", `3/${bootSteps}`);
  const TsBackend = getTsBackend(envVars);

  beat();
  startWatchdog(config.watchdogStallMs, config.watchdogCheckMs, (reason) => {
    if (isShuttingDown()) return;
    markShuttingDown();
    logger.error(`watchdog: main loop wedged (${reason}), exiting for restart`);
    saveIncident(reason);
    process.exit(1);
  });

  let failures = 0;
  const errorLog = createRepeatLogger(
    (message) => logger.warn(message),
    config.errorRemindEvery,
  );

  while (true) {
    // a hung paint (HID/resvg) is what the watchdog exists for - it must not
    // be masked by the error handling below
    let paintHung = false;
    try {
      logger.debug("TsBackend.getClients()");
      setStage("fetch clients");
      const clients = await withTimeout(
        "getClients",
        // the backend's own (shorter) timeout fires first and drops the
        // connection; this is only the safety net behind it
        config.fetchTimeoutMs + 5000,
        TsBackend.getClients({}),
      );
      if (isShuttingDown()) break;
      setStage("paint");
      paintHung = true;
      await withTimeout(
        "TsDrawClients",
        config.paintTimeoutMs,
        TsDrawClients(clients),
      );
      paintHung = false;
      beat();
      failures = 0;
      errorLog.recovered();
      setStage("sleep");
      // interruptible: backend events wake the loop immediately instead of
      // waiting out the full polling delay (up to 5s)
      await waitForRefresh(getPollingDelay(clients));
    } catch (err) {
      if (isShuttingDown()) break;
      const errDetail =
        err instanceof Error ? (err.stack ?? err.message) : String(err);
      errorLog.error(String(err), `error in main loop: ${errDetail}`);
      failures++;
      let remaining = retryDelay(
        failures,
        config.errorRetryMinMs,
        config.errorRetryMaxMs,
      );
      while (remaining > 0 && !isShuttingDown()) {
        // a failed fetch means there is no trustworthy client list right now,
        // so replace whatever was on screen with an explicit error instead of
        // leaving stale client data showing
        setStage("error tile");
        await withTimeout(
          "error tile",
          config.paintTimeoutMs,
          paintStatusScreen(streamDeck, "err", "red", "fetch error"),
        ).catch((e: unknown) => {
          paintHung = paintHung || e instanceof TimeoutError;
          logger.warn(`error tile failed: ${e}`);
        });
        // fetch failures (refused, or a slow/dead server that the backend
        // handles by reconnecting) mean the loop is alive. Only a hung paint
        // counts as wedged: no beat, so the watchdog restarts us if it persists.
        if (!paintHung) beat();
        setStage("error sleep");
        const tick = Math.min(remaining, config.errorTickMs);
        remaining -= tick;
        // also interruptible: a reconnect event retries right away
        if (await waitForRefresh(tick)) break;
      }
    }
  }
};

runTsViewer().catch((error: unknown) => {
  // boot failures (bad env, missing fonts) are fail-fast by design - log the
  // reason and exit non-zero so systemd restarts us; the file transport keeps
  // the history across restarts
  logger.error(`fatal boot error: ${String(error)}`);
  process.exit(1);
});

// systemd stops the process with SIGTERM (Ctrl-C is SIGINT): without this
// the deck kept showing stale client data and in-flight work hung the exit.
// Clear the panel, close the device, then exit. The restart button keeps its
// own exit(1) path so systemd restarts the service.
const shutdown = async (signal: string) => {
  if (isShuttingDown()) return;
  markShuttingDown();
  logger.warn(`received ${signal}, clearing deck and exiting`);
  try {
    const streamDeck = await Promise.race([
      getStreamdeck(),
      wait(2000).then(() => {
        throw new Error("timed out waiting for streamdeck");
      }),
    ]);
    await streamDeck.clearPanel();
    await streamDeck.close();
  } catch (err) {
    logger.warn(`shutdown cleanup failed: ${err}`);
  }
  process.exit(0);
};

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (reason) =>
  logger.error(`unhandledRejection: ${reason}`),
);

/*
export const staticData = {
    clientOnDeck: new Array<TeamSpeakClient | undefined>(6),
    prevCid: ""
}*/
