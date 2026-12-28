// Calls functions of the operating system. The compiler can't look into C libraries, so this is the one place
// where a type is taken on trust: it has to match the C declaration beside it.
// oxlint-disable typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-parameters
import koffi from 'koffi';
import type { LibraryHandle } from 'koffi';

declare const native: unique symbol;
/** An address that is only handed back to the library it came from. */
export interface Pointer {
  readonly [native]: true;
}
/** Window and drawing handles. Large ones arrive as bigint. */
export type Handle = number | bigint;

export function declare<F extends (...args: never[]) => unknown>(
  library: LibraryHandle,
  declaration: string,
): F {
  return library.func(declaration) as unknown as F;
}

/** Reads a struct at an address. */
export function decodeStruct<T extends object>(at: Pointer, struct: string): T {
  return koffi.decode(at, struct) as T;
}
/** Reads bytes at an address. */
export function decodeBytes(at: Pointer, length: number): Uint8Array {
  return koffi.decode(at, 'uint8_t', length) as Uint8Array;
}
