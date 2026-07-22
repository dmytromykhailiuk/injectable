import { getActiveResolver } from "./context";
import { InjectOutOfContextError } from "./errors";
import type { InjectOptions, Provider, ProviderClass, Resolver } from "./types";
import { resolveProviderArg } from "./utils";

const injectImpl = <T>(provider: Provider<T> | [ProviderClass<T>], options?: InjectOptions): T => {
  const resolver = getActiveResolver();
  if (!resolver) {
    throw new InjectOutOfContextError();
  }
  return resolveProviderArg<T>(resolver, provider, !options?.optional, options);
};

/**
 * Pull a dependency out of the container that is currently registering.
 *
 * Valid only while a provider is being constructed — inside a class constructor
 * or a `useCreate` factory. Outside that window there is no ambient container,
 * so it throws {@link InjectOutOfContextError}. To resolve from application code
 * that holds a container, use `container.get()` instead.
 */
export const inject: Resolver = injectImpl as Resolver;
