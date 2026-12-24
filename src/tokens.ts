import type { InjectionToken } from "./types";

/**
 * Create a typed, identity-based injection token.
 *
 * The `<T>` you pass rides along on the returned token, so `inject(TOKEN)` and
 * `container.get(TOKEN)` infer the value type with no second generic:
 *
 * ```ts
 * const API_URL = createInjectionToken<string>("API_URL");
 * container.get(API_URL); // string
 * ```
 *
 * The `id` is only a human-readable label — two tokens with the same `id` are
 * still distinct, because symbols are compared by identity.
 */
export function createInjectionToken<T = unknown>(id: string): InjectionToken<T>;
export function createInjectionToken<T, Id extends string>(id: Id): InjectionToken<T, Id>;
export function createInjectionToken(id: string): InjectionToken {
  return Symbol(id) as InjectionToken;
}
