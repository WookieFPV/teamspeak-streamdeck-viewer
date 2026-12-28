export const config = {
  // how often to poll the teamspeak server for updates (events should always update immediately)
  idleTimeNoUserMs: 5 * 1000,
  idleTimeMainUserOnlineMs: 1 * 1000,
  idleTimeWithRandomUsers: 5 * 1000,

  // after an error: retry quickly at first, then back off to once a minute
  errorRetryMinMs: 2 * 1000,
  errorRetryMaxMs: 60 * 1000,
  // the wait is sliced so the clock and the watchdog stay up to date
  errorTickMs: 10 * 1000,
  // log a repeating error again after this many repeats (~10min)
  errorRemindEvery: 10,

  // a hung await must not freeze the deck: every fetch/paint step is bounded
  // and, as the backstop, the process exits (systemd restarts it) when no
  // fetch+paint cycle completed for watchdogStallMs
  fetchTimeoutMs: 30 * 1000,
  // the ts3 query normally answers within 100ms; reconnect when it doesn't
  ts3ReplyTimeoutMs: 5 * 1000,
  paintTimeoutMs: 15 * 1000,
  watchdogStallMs: 60 * 1000,
  watchdogCheckMs: 5 * 1000,

  // wifi that dropped and never came back needed a power cycle: reboot the pi
  // when the network stays unreachable this long (see utils/networkWatchdog.ts)
  networkRebootAfterMs: 15 * 60 * 1000,
  networkCheckMs: 60 * 1000,

  // a red dot on the clock's ":" shows watchdog incidents (see utils/incident.ts)
  // younger than this - it fades out on its own once nobody needed to look
  incidentIndicatorDays: 7,

  minIdleTimeMins: 5, // time when user is shown as idle/afk

  // websocket handling of the customApi backend
  ws: {
    reconnectMinDelayMs: 5 * 1000,
    reconnectMaxDelayMs: 60 * 1000,
    // how often the connection is checked for silence
    watchdogIntervalMs: 10 * 1000,
    // the api server sends a heartbeat every 30s, allow 2.5 of them to be lost
    // before treating the connection as dead (half open tcp, sleeping wifi, ...)
    staleAfterMs: 75 * 1000,
  },

  // the clock occupies the last row of keys (hours, ":", minutes)
  clockKeyCount: 3,
  // only show the clock while at most this many clients are on the deck
  maxClientsWithClock: 3,
};
