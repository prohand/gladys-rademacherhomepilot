// -----------------------------------------------------------------------------
// Manual timers for the sync loop: nothing fires until the test says so.
// -----------------------------------------------------------------------------

export function createFakeTimers() {
  let nextId = 1;
  const pending = new Map();
  return {
    setTimeout(callback, delay) {
      const id = nextId++;
      pending.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
    /** The delays of the timers still pending, sorted. */
    get delays() {
      return [...pending.values()].map(({ delay }) => delay).sort((a, b) => a - b);
    },
    /** Fire the pending timer of this delay (the first one found). */
    async fire(delay) {
      for (const [id, timer] of pending) {
        if (timer.delay === delay) {
          pending.delete(id);
          await timer.callback();
          return true;
        }
      }
      return false;
    },
  };
}
