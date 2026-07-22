import type { GetOptions } from "./types";

/**
 * A container's low-level resolver. `inject()` dispatches through whichever one
 * is active while a provider is being constructed.
 */
export type ContainerResolver = <T>(token: string | symbol, options: GetOptions) => T;

/**
 * The resolver in effect for the provider currently being instantiated.
 *
 * It is module-global on purpose: `inject()` takes no container argument, so it
 * has to read the ambient one. Registration is synchronous and single-threaded,
 * so at most one resolver is ever active at a time.
 */
let activeResolver: ContainerResolver | null = null;

export const getActiveResolver = (): ContainerResolver | null => activeResolver;

/**
 * Run `fn` with `resolver` active, restoring the previous resolver afterwards.
 *
 * Restoring (rather than clearing) is what keeps nested registration correct:
 * when registering one provider triggers a dependent provider's registration,
 * the outer resolver is still in place once the inner one returns.
 */
export const runWithResolver = <R>(resolver: ContainerResolver, fn: () => R): R => {
  const previous = activeResolver;
  activeResolver = resolver;
  try {
    return fn();
  } finally {
    activeResolver = previous;
  }
};
