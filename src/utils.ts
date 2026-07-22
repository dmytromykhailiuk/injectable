import type { ContainerResolver } from "./context";
import type {
  ConfigProvider,
  InjectOptions,
  Provider,
  ProviderClass,
  ProviderOption,
} from "./types";

/**
 * Distinguish an ES class from a plain function.
 *
 * A `class` has a non-writable `prototype`; a normal function's `prototype` is
 * writable, and an arrow function has none. This is what lets a provider be
 * either `new`-ed (class) or called (factory) without any decorator metadata.
 */
export const isClass = (value: unknown): value is ProviderClass =>
  Boolean(
    typeof value === "function" &&
      (value as { prototype?: unknown }).prototype &&
      !Object.getOwnPropertyDescriptor(value, "prototype")?.writable,
  );

/** The map key a provider resolves under: the symbol/string itself, or a class name. */
export const tokenOf = (provider: Provider | [ProviderClass]): string | symbol => {
  if (typeof provider === "symbol" || typeof provider === "string") {
    return provider;
  }
  if (Array.isArray(provider) && isClass(provider[0])) {
    return provider[0].name;
  }
  return (provider as ProviderClass).name;
};

/** The lookup key of a registration: its explicit `provide`, or the class itself. */
export const providerKey = (provider: ProviderOption): Provider =>
  (provider as ConfigProvider)?.provide ?? (provider as ProviderClass);

/**
 * Normalise a public `inject()` / `get()` call into the internal resolver call:
 * derive the token, and fold the array-sugar and options into `GetOptions`.
 */
export const resolveProviderArg = <T>(
  resolve: ContainerResolver,
  provider: Provider<T> | [ProviderClass<T>],
  throwError: boolean,
  options?: InjectOptions,
): T =>
  resolve<T>(tokenOf(provider), {
    host: Boolean(options?.host),
    skipSelf: Boolean(options?.skipSelf),
    multi: Boolean(options?.multi) || Array.isArray(provider),
    throwError,
  });
