export function boundedWithSelection<T>(values: T[], selected: T | undefined, limit = 100) {
  const bounded = values.slice(0, limit);
  if (selected !== undefined && !bounded.includes(selected)) bounded[limit - 1] = selected;
  return { values: bounded, truncated: values.length > limit };
}
