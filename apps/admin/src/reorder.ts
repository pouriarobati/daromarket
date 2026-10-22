// Returns a new array with one item shifted by one place; out-of-range moves return the input unchanged.
export function move<T>(values: T[], index: number, direction: -1 | 1): T[] {
  return moveTo(values, index, index + direction);
}

export function moveTo<T>(values: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= values.length || to >= values.length)
    return values;
  const next = [...values];
  const [item] = next.splice(from, 1);
  if (item === undefined) return values;
  next.splice(to, 0, item);
  return next;
}
