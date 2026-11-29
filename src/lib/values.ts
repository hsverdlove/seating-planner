export function sharedValue<T>(values: readonly T[]): { mixed: boolean; value: T | undefined } {
  if (values.length === 0) return { mixed: false, value: undefined };
  const value = values[0];
  return { mixed: values.some((item) => item !== value), value: values.every((item) => item === value) ? value : undefined };
}
