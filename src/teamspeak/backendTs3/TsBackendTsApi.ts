import type { TeamSpeak } from "ts3-nodejs-library";
import { config } from "~/config";
import type { EnvVars } from "~/envVars";
import { createChangeLogger } from "~/utils/changeLogger";
import { TimeoutError } from "~/utils/helper";
import { logger } from "~/utils/logger";
import { requestRefresh } from "~/utils/refreshTrigger";
import { Store } from "~/utils/store";
import type { TsBackend } from "../BackendFactory";
import type { TeamSpeakClient } from "../teamspeakTypes";
import { connectTs } from "./getTsInstance";
import { filterAndMapTs3Clients } from "./ts3ClientMapper";

export class TsBackendTsApi implements TsBackend {
  private readonly tsStore = new Store<TeamSpeak>();
  private readonly clientStore = new Store<TeamSpeakClient[]>();

  constructor(
    private readonly vars: Extract<EnvVars, { BACKEND_TYPE: "ts3" }>,
  ) {
    logger.info("BACKEND_TYPE: TS3");
  }

  private readonly clientListLog = createChangeLogger((message) =>
    logger.info(message),
  );

  async getClients({
    forceRefresh,
  }: {
    forceRefresh?: boolean;
  } = {}): Promise<TeamSpeakClient[]> {
    const ts = await this.tsStore.fetch(
      () => {
        // log the list again after a reconnect, as a sign of recovery
        this.clientListLog.reset();
        return connectTs(this.vars, {
          onConnectionLost: () => this.tsStore.invalidate(),
          // Only invalidate + wake: the main loop is the sole painter and
          // repaints immediately on wake. Painting directly from here used
          // to race the main loop with no ordering guarantee.
          onClientsChanged: () => {
            this.clientStore.invalidate();
            requestRefresh();
          },
        });
      },
      { staleMs: Number.POSITIVE_INFINITY, timeoutMs: config.fetchTimeoutMs },
    );
    // Always fetch fresh: the main loop's polling delay is the throttle. A
    // long staleTime here used to make polling return cached data (up to a
    // day old) while still sleeping between polls.
    return this.clientStore
      .fetch(
        async () => {
          const rawClients = await ts.clientList();
          const clients = filterAndMapTs3Clients(rawClients);
          this.clientListLog.log(
            `[TS] clients: ${JSON.stringify(clients.map((c) => c.clientNickname))}`,
          );
          return clients;
        },
        { forceRefresh, staleMs: 0, timeoutMs: config.fetchTimeoutMs },
      )
      .catch((error: unknown) => {
        // no reply in time: the query connection is slow or half-open dead.
        // Drop it so the next poll reconnects, instead of restarting the
        // whole process (which would hit the same server anyway).
        if (error instanceof TimeoutError) {
          logger.warn("[TS] clientlist got no reply, dropping the connection");
          ts.forceQuit();
          this.tsStore.invalidate();
        }
        throw error;
      });
  }
}
