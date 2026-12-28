import {
  ClientType,
  QueryProtocol,
  TeamSpeak,
  type TeamSpeakClient,
} from "ts3-nodejs-library";
import type { EnvVars } from "~/envVars";
import { logger } from "~/utils/logger";

export type Ts3Vars = Extract<EnvVars, { BACKEND_TYPE: "ts3" }>;

export interface TsConnectionHooks {
  /** the query connection died; the cached instance must be dropped */
  onConnectionLost: () => void;
  /** clients changed server-side; the cached list must be refreshed */
  onClientsChanged: () => void;
}

/** other bots come and go all day; they are never shown, so ignore them */
const isPerson = (client: TeamSpeakClient): boolean =>
  client.type === ClientType.Regular;

export const connectTs = async (
  vars: Ts3Vars,
  hooks: TsConnectionHooks,
): Promise<TeamSpeak> => {
  const ts = await TeamSpeak.connect({
    host: vars.TS3_HOST,
    queryport: vars.TS3_QUERYPORT,
    serverport: vars.TS3_SERVERPORT,
    protocol: QueryProtocol.RAW,
    username: vars.TS3_USERNAME,
    nickname: vars.TS3_NICKNAME,
    password: vars.TS3_PASSWORD,
  });

  ts.on("error", (e) => {
    // a client (usually a bot) that left again before it could be looked up
    if (String(e).includes("could not fetch client")) return;
    logger.warn(`[TS] error: ${e}`);
  });
  ts.on("close", (error): void => {
    logger.warn(`[TS] connection closed${error ? `: ${error}` : ""}`);
    hooks.onConnectionLost();
  });
  ts.on("clientconnect", (e) => {
    if (!isPerson(e.client)) return;
    logger.info(`[TS] clientconnect: ${e.client.nickname}`);
    hooks.onClientsChanged();
  });
  ts.on("clientdisconnect", (e) => {
    if (!e.client || !isPerson(e.client)) return;
    logger.info(`[TS] clientdisconnect: ${e.client.nickname}`);
    hooks.onClientsChanged();
  });
  ts.on("clientmoved", (e) => {
    if (!isPerson(e.client)) return;
    logger.info(`[TS] clientmoved: ${e.client.nickname}`);
    hooks.onClientsChanged();
  });

  logger.info(`[TS] connected (${vars.TS3_HOST})`);
  return ts;
};
