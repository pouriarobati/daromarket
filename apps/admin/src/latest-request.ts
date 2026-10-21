/** Only the newest read may publish data or errors. Mutations are never replayed. */
export function createLatestRequest() {
  let generation = 0;
  return {
    invalidate() {
      generation++;
    },
    async run<T>(load: () => Promise<T>, publish: (value: T) => void): Promise<void> {
      const request = ++generation;
      try {
        const value = await load();
        if (request === generation) publish(value);
      } catch (error) {
        if (request === generation) throw error;
      }
    },
  };
}
