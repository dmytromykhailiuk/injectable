import { type ContainerResolver, runWithResolver } from "./context";
import {
  EmptyTokenError,
  MissingProviderError,
  MultiProviderConflictError,
  ProviderAlreadyRegisteredError,
} from "./errors";
import type {
  ConfigProvider,
  Container,
  ContainerEvent,
  GetOptions,
  InjectOptions,
  Provider,
  ProviderClass,
  ProviderOption,
  TypedContainer,
  UseCreateProvider,
  UseValueProvider,
} from "./types";
import { isClass, providerKey, resolveProviderArg, tokenOf } from "./utils";

/**
 * Create a dependency-injection container.
 *
 * Pass a `parent` to build a hierarchy: a child resolves from itself first, then
 * falls back to its ancestors. Multi-provider arrays merge across the boundary
 * (child values first). Registration is order-independent — a provider whose
 * dependency is not registered yet is parked and re-run once it arrives.
 */
export function createContainer<Keys extends Provider>(
  parent: TypedContainer<Keys>,
): Provider extends Keys ? Container : TypedContainer<Keys>;
export function createContainer(parent?: Container): Container;
export function createContainer(parent?: Container): Container {
  const instanceByToken = new Map<string | symbol, unknown>();
  const pendingByMissingToken = new Map<string | symbol, ProviderOption[]>();
  const subscribers = new Set<(event: ContainerEvent) => void>();
  const multiTokens = new Set<string | symbol>();
  // Provider objects that have already stored their instance. Used to make a
  // deferred re-run idempotent without mistaking a genuine duplicate for one.
  const registeredProviders = new Set<ProviderOption>();
  let unsubscribeFromParent: (() => void) | null = null;

  // While `register()` runs its first pass, resolution is confined to this
  // container so that a token defined locally wins over the same token upstream.
  let useOnlyHost = false;

  const getFromParent = <T>(token: string | symbol, multi: boolean): T | undefined =>
    parent
      ? (parent.get as unknown as (t: string | symbol, o?: InjectOptions) => T)(token, {
          multi,
        })
      : undefined;

  const resolveToken: ContainerResolver = <T>(token: string | symbol, options: GetOptions): T => {
    let output: T | undefined;
    const multi = options.multi || multiTokens.has(token);

    if (options.skipSelf && options.host) {
      return (options.multi ? [] : output) as T;
    }

    const host = options.host || useOnlyHost;

    if (!options.skipSelf && instanceByToken.has(token)) {
      output = instanceByToken.get(token) as T;
    }

    if (multi && output && Array.isArray(output) && parent && !host) {
      const parentOutput = getFromParent<T>(token, multi);
      if (parentOutput) {
        if (Array.isArray(parentOutput)) {
          output = [...output, ...parentOutput] as T;
        } else {
          throw new MultiProviderConflictError(token);
        }
      }
    }

    if (output === undefined && parent && !host) {
      output = getFromParent<T>(token, multi);
    }

    if (options.throwError && output === undefined) {
      throw new MissingProviderError(token);
    }

    if (output !== undefined && multi && !Array.isArray(output)) {
      throw new MultiProviderConflictError(token);
    }

    if (output === undefined && multi) {
      return [] as T;
    }

    return output as T;
  };

  const storeInstance = (token: string | symbol, data: unknown, multi: boolean): void => {
    if (multi) {
      const existing = instanceByToken.get(token);
      if (existing !== undefined && !Array.isArray(existing)) {
        throw new MultiProviderConflictError(token);
      }
      instanceByToken.set(token, [...((existing as unknown[]) ?? []), data]);
      multiTokens.add(token);
    } else {
      instanceByToken.set(token, data);
    }
  };

  const instantiateProvider = (provider: ProviderClass | UseCreateProvider): unknown => {
    if (isClass(provider)) {
      return new provider();
    }
    const factory = provider.useCreate;
    if (isClass(factory)) {
      return new factory();
    }
    return factory();
  };

  const handleDependentProviders = (token: string | symbol): void => {
    if (pendingByMissingToken.has(token)) {
      const waitingProviders = pendingByMissingToken.get(token) ?? [];
      pendingByMissingToken.delete(token);
      // These are re-runs of already-parked providers, so `isRerun` is true:
      // if one was satisfied earlier in this cascade it is skipped, not re-added.
      for (const provider of waitingProviders) {
        registerOne(provider, true);
      }
    }
  };

  const emitProviderRegistered = (token: string | symbol): void => {
    handleDependentProviders(token);
    for (const sub of subscribers) {
      sub({ type: "provider-registered", token });
    }
  };

  if (parent) {
    unsubscribeFromParent = parent.subscribe((event) => {
      if (event.type === "provider-registered") {
        emitProviderRegistered(event.token);
      }
      if (event.type === "container-destroyed") {
        unsubscribeFromParent?.();
      }
    });
  }

  const registerOne = (
    provider: ProviderOption,
    isRerun = false,
  ): { registered: boolean; token: string | symbol; provider: ProviderOption } =>
    runWithResolver(resolveToken, () => {
      let registered = false;
      const token = tokenOf(providerKey(provider));
      const multi = Boolean((provider as ConfigProvider).multi);

      if (token === "") {
        throw new EmptyTokenError();
      }

      // A provider that already stored its instance must not run twice. This
      // happens legitimately when a parked provider is satisfied during the same
      // cascade and then revisited by the second pass — skip it silently.
      if (isRerun && registeredProviders.has(provider)) {
        return { registered: true, token, provider };
      }

      if (!multi && instanceByToken.has(token)) {
        // Only a fresh registration of an occupied token is a real conflict; a
        // re-run whose token is already filled was simply resolved out of order.
        if (isRerun) {
          return { registered: true, token, provider };
        }
        throw new ProviderAlreadyRegisteredError(token);
      }

      try {
        if (isClass(provider) || "useCreate" in provider) {
          const data = instantiateProvider(provider as ProviderClass | UseCreateProvider);
          storeInstance(token, data, multi);
        } else if ("useExisting" in provider) {
          // Resolve the aliased token now and store the same instance. `throwError`
          // is true so a not-yet-registered target parks this provider, exactly as
          // `inject()` would from inside a factory.
          const data = resolveProviderArg(resolveToken, provider.useExisting, true);
          storeInstance(token, data, multi);
        } else {
          storeInstance(token, (provider as UseValueProvider).useValue, multi);
        }

        registeredProviders.add(provider);
        registered = true;
        emitProviderRegistered(token);
      } catch (error) {
        if (error instanceof MissingProviderError) {
          const missingToken = error.token;
          pendingByMissingToken.set(missingToken, [
            ...(pendingByMissingToken.get(missingToken) ?? []),
            provider,
          ]);
        } else {
          throw error;
        }
      }

      return { registered, token, provider };
    });

  const container = Object.freeze<Container>({
    register: ((...providers: readonly ProviderOption[]): Container => {
      useOnlyHost = true;
      const results = providers.map((provider) => registerOne(provider));
      useOnlyHost = false;
      for (const { registered, token, provider } of results) {
        if (!registered) {
          registerOne(provider, true);
        } else {
          handleDependentProviders(token);
        }
      }
      return container;
    }) as Container["register"],
    get: ((provider: Provider | [ProviderClass], options?: InjectOptions) =>
      resolveProviderArg(resolveToken, provider, false, options)) as Container["get"],
    has: (provider: Provider | [ProviderClass]): boolean => {
      const token = tokenOf(provider);
      if (instanceByToken.has(token)) {
        return true;
      }
      return parent ? (parent.has as (t: string | symbol) => boolean)(token) : false;
    },
    destroy: (): void => {
      instanceByToken.clear();
      for (const sub of subscribers) {
        sub({ type: "container-destroyed" });
      }
      subscribers.clear();
      pendingByMissingToken.clear();
      multiTokens.clear();
      registeredProviders.clear();
      unsubscribeFromParent?.();
    },
    subscribe: (fn: (event: ContainerEvent) => void): (() => void) => {
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },
  });

  return container;
}
