import type { TeamSpeak } from "ts3-nodejs-library";
import { config } from "~/config";
import { createChangeLogger } from "~/utils/changeLogger";
import { TimeoutError } from "~/utils/helper";
import { logger } from "~/utils/logger";
import { requestRefresh } from "~/utils/refreshTrigger";
import { Store } from "~/utils/store";
import type { TsBackend } from "../BackendFactory";
import type { TeamSpeakClient } from "../teamspeakTypes";
import { connectTs, type Ts3Vars } from "./getTsInstance";
import { filterAndMapTs3Clients } from "./ts3ClientMapper";

export class TsBackendTsApi implements TsBackend {
  private readonly tsStore = new Store<TeamSpeak>();
  private readonly clientStore = new Store<TeamSpeakClient[]>();
  private readonly clientListLog = createChangeLogger((message) =>
    logger.info(message),
  );
  /**
   * Incremented for every connection made or dropped. A superseded connection
   * can still report its close much later (half-open tcp), which must not
   * throw away the connection that replaced it.
   */
  private generation = 0;

  constructor(
    private readonly vars: Ts3Vars,
    /** overridable for tests */
    private readonly opts = {
      connect: connectTs,
      timeoutMs: config.ts3ReplyTimeoutMs,
    },
  ) {
    logger.info("BACKEND_TYPE: TS3");
  }

  private async connect(): Promise<TeamSpeak> {
    const generation = ++this.generation;
    const isCurrent = () => generation === this.generation;
    // log the list again after a reconnect, as a sign of recovery
    this.clientListLog.reset();
    const ts = await this.opts.connect(this.vars, {
      onConnectionLost: () => {
        if (isCurrent()) this.dropConnection();
      },
      // Only invalidate + wake: the main loop is the sole painter and
      // repaints immediately on wake. Painting directly from here used
      // to race the main loop with no ordering guarantee.
      onClientsChanged: () => {
        if (!isCurrent()) return;
        this.clientStore.invalidate();
        requestRefresh();
      },
    });
    // connected only after the caller gave up: don't leave it open unused
    if (!isCurrent()) ts.forceQuit();
    return ts;
  }

  private dropConnection() {
    this.generation++;
    this.tsStore.invalidate();
  }

  async getClients({
    forceRefresh,
  }: {
    forceRefresh?: boolean;
  } = {}): Promise<TeamSpeakClient[]> {
    const { timeoutMs } = this.opts;
    let ts: TeamSpeak | undefined;
    try {
      const connection = await this.tsStore.fetch(() => this.connect(), {
        staleMs: Number.POSITIVE_INFINITY,
        timeoutMs,
      });
      ts = connection;
      // Always fetch fresh: the main loop's polling delay is the throttle. A
      // long staleTime here used to make polling return cached data (up to a
      // day old) while still sleeping between polls.
      return await this.clientStore.fetch(
        async () => {
          const clients = filterAndMapTs3Clients(await connection.clientList());
          this.clientListLog.log(
            `[TS] clients: ${JSON.stringify(clients.map((c) => c.clientNickname))}`,
          );
          return clients;
        },
        { forceRefresh, staleMs: 0, timeoutMs },
      );
    } catch (error) {
      // no reply in time: the query connection is slow or half-open dead.
      // Drop it so the next poll reconnects, instead of restarting the
      // whole process (which would hit the same server anyway).
      if (error instanceof TimeoutError) {
        logger.warn("[TS] no reply in time, dropping the connection");
        this.dropConnection();
        ts?.forceQuit();
      }
      throw error;
    }
  }
}
