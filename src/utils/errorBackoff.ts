/** wait before retry number `attempt` (1-based): doubles up to a maximum */
export const retryDelay = (
  attempt: number,
  minMs: number,
  maxMs: number,
): number => Math.min(minMs * 2 ** (attempt - 1), maxMs);

/**
 * Logs an error in full once, then only a count while the same one repeats
 * (every `remindEvery` times and when it ends). An outage used to write
 * several lines per retry, for days.
 */
export const createRepeatLogger = (
  log: (message: string) => void,
  remindEvery: number,
) => {
  let lastKey: string | undefined;
  let repeats = 0;
  const flush = () => {
    if (repeats % remindEvery !== 0) {
      log(`previous error repeated ${repeats}x: ${lastKey}`);
    }
  };
  return {
    error: (key: string, detail: string) => {
      if (key === lastKey) {
        repeats++;
        if (repeats % remindEvery === 0) {
          log(`error repeated ${repeats}x so far: ${key}`);
        }
        return;
      }
      flush();
      lastKey = key;
      repeats = 0;
      log(detail);
    },
    recovered: () => {
      if (lastKey === undefined) return;
      flush();
      log("recovered from error");
      lastKey = undefined;
      repeats = 0;
    },
  };
};
