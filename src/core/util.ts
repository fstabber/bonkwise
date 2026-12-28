/** Object.keys and Object.entries that remember the key type. Only for objects made in this app, which have no extra keys. */
// oxlint-disable typescript/no-unsafe-type-assertion -- true for such objects, but the compiler has to assume more keys
export const keysOf = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];
export const entriesOf = <K extends string, V>(o: Partial<Record<K, V>>) =>
  Object.entries(o) as [K, V][];
// oxlint-enable typescript/no-unsafe-type-assertion

/** For values that are always there, but not in a way the compiler can see. */
export function must<T>(value: T | null | undefined, what: string): T {
  if (value == null) throw new Error(`Missing: ${what}`);
  return value;
}

export const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** One byte of a picture. Outside the picture it is NaN, which no comparison accepts. */
export const byteAt = (bytes: Uint8Array, i: number) => bytes[i] ?? NaN;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
