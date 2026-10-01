// Deduplicate simultaneous health probes only; never cache a completed result.
export function singleFlight(work) {
  let pending;
  return () => {
    if (!pending)
      pending = Promise.resolve()
        .then(work)
        .finally(() => {
          pending = undefined;
        });
    return pending;
  };
}
