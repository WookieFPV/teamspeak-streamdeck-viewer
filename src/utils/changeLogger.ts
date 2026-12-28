/**
 * Logs a value only when it differs from the previous one. The client list is
 * polled every second; logging every poll wrote ~1.5MB/day to the SD card.
 * `reset()` makes the next value log again even if unchanged.
 */
export const createChangeLogger = (log: (message: string) => void) => {
  let last: string | undefined;
  return {
    log: (message: string) => {
      if (message === last) return;
      last = message;
      log(message);
    },
    reset: () => {
      last = undefined;
    },
  };
};
