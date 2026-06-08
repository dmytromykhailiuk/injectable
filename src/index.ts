export const createInjectionToken = (id: string) => Symbol(id);

const isClass = (value: unknown): boolean =>
  Boolean(
    typeof value === "function" &&
      (value as { prototype?: unknown }).prototype &&
      !Object.getOwnPropertyDescriptor(value, "prototype")?.writable
  );

class MissingProviderError extends Error {
  constructor(public readonly token: string | symbol) {
    super(`Provider not registered: ${token.toString()}`);
  }
}

type ProviderClass<T = unknown> = new (...args: any[]) => T;
type ProviderFn<T = unknown> = (...args: any[]) => T;
type Provider<T = unknown> = symbol | string | ProviderClass<T>;

interface ProviderRegisteredEvent {
  type: "provider-registered";
  token: string | symbol;
}

interface ContainerDestroyedEvent {
  type: "container-destroyed";
}

type ContainerEvent = ProviderRegisteredEvent | ContainerDestroyedEvent;

interface ProviderOptionBase {
  multi?: boolean;
}

interface UseValueProvider<T = unknown> extends ProviderOptionBase {
  useValue: T;
  provide: Provider;
}

interface UseExistingProvider<T = unknown> extends ProviderOptionBase {
  useExisting: Provider<T>;
  provide: Provider;
}

interface UseCreateProvider<T = unknown> extends ProviderOptionBase {
  useCreate: ProviderClass<T> | ProviderFn<T>;
  provide: Provider;
}

type ConfigProvider<T = unknown> =
  | UseValueProvider<T>
  | UseExistingProvider<T>
  | UseCreateProvider<T>;

interface InjectOptions {
  host?: boolean;
  skipSelf?: boolean;
  multi?: boolean;
  optional?: boolean;
}

type Inject = {
  <T>(provider: symbol | string | ProviderClass<T>, options?: InjectOptions): T;
  <T>(provider: [ProviderClass<T>], options?: InjectOptions): T[];
};

type GetOptions = {
  multi: boolean;
  host: boolean;
  skipSelf: boolean;
  throwError: boolean;
};

type ProviderOption<T = unknown> = ProviderClass<T> | ConfigProvider<T>;

interface Container {
  get: Inject;
  register(...providers: ProviderOption[]): void;
  destroy: () => void;
  subscribe: (fn: (event: ContainerEvent) => void) => () => void;
}

type ContainerResolver = <T>(token: string | symbol, options: GetOptions) => T;

let activeContainerResolver: ContainerResolver | null = null;

export const registerProvider = <T = unknown>(
  provider: ProviderOption<T>
): void => {};

const tokenOf = <T>(
  provider: symbol | string | ProviderClass<T> | [ProviderClass<T>]
): string | symbol => {
  if (typeof provider === "symbol" || typeof provider === "string") {
    return provider;
  }
  if (Array.isArray(provider) && isClass(provider[0])) {
    return provider[0].name;
  }
  return (provider as ProviderClass).name;
};

const providerKey = (
  provider: ProviderOption
): symbol | string | ProviderClass =>
  (provider as ConfigProvider)?.provide || (provider as ProviderClass);

const resolveProviderArg = <T>(
  resolve: ContainerResolver,
  provider: symbol | string | ProviderClass<T> | [ProviderClass<T>],
  throwError: boolean,
  options?: InjectOptions
) =>
  resolve<T>(tokenOf(provider), {
    host: Boolean(options?.host),
    skipSelf: Boolean(options?.skipSelf),
    multi: options?.multi || Array.isArray(provider),
    throwError,
  });

const injectImpl = <T>(
  provider: symbol | string | ProviderClass<T> | [ProviderClass<T>],
  options?: InjectOptions
): T | T[] => {
  if (!activeContainerResolver) {
    throw new Error("Inject must be used in scope of Injectable entity!");
  }

  return resolveProviderArg(
    activeContainerResolver,
    provider,
    !options?.optional,
    options
  );
};

export const inject: Inject = injectImpl as Inject;

export const createContainer = (parent?: Container): Container => {
  const instanceByToken = new Map<symbol | string, any>();
  const pendingByMissingToken = new Map<symbol | string, ProviderOption[]>();
  const subscribers = new Set<(event: ContainerEvent) => void>();
  const multiTokens = new Set<symbol | string>();
  let unsubscribeFromParent: (() => void) | null = null;
  let useOnlyHost = false;

  const resolveToken = <T>(token: string | symbol, options: GetOptions): T => {
    let output: T | undefined = undefined;
    const multi = options.multi || multiTokens.has(token);

    if (options.skipSelf && options.host) {
      return (options.multi ? [] : output) as T;
    }

    const host = options.host || useOnlyHost;

    if (!options.skipSelf && instanceByToken.has(token)) {
      output = instanceByToken.get(token);
    }

    if (multi && output && Array.isArray(output) && parent && !host) {
      const parentOutput = parent.get<T>(token, { multi });

      if (parentOutput) {
        if (Array.isArray(parentOutput)) {
          output = [...output, ...parentOutput] as T;
        } else {
          throw new Error(`Provider "${token.toString()}" is not multi!`);
        }
      }
    }

    if (output === undefined && parent && !host) {
      output = parent.get<T>(token, { multi });
    }

    if (options.throwError && output === undefined) {
      throw new MissingProviderError(token);
    }

    if (output !== undefined && multi && !Array.isArray(output)) {
      throw new Error(`Provider "${token.toString()}" is not multi!`);
    }

    if (output ?? multi) {
      return [] as T;
    }

    return output as T;
  };

  const storeInstance = <T>(
    token: string | symbol,
    data: T,
    multi: boolean
  ) => {
    if (multi) {
      instanceByToken.set(token, [...(instanceByToken.get(token) || []), data]);
      multiTokens.add(token);
    } else {
      instanceByToken.set(token, data);
    }
  };

  const instantiateProvider = <T>(
    provider: ProviderClass<T> | UseCreateProvider<T>
  ): T => {
    if (isClass(provider)) {
      return new (provider as ProviderClass<T>)();
    }
    const factory = (provider as UseCreateProvider<T>).useCreate;
    if (isClass(factory)) {
      return new (factory as ProviderClass<T>)();
    }
    return (factory as ProviderFn<T>)();
  };

  function handleDependetProviders(token: string | symbol) {
    if (pendingByMissingToken.has(token)) {
      const waitingProviders = pendingByMissingToken.get(token);
      pendingByMissingToken.delete(token);
      waitingProviders?.forEach((provider) => registerOne(provider));
    }
  }

  function emitProviderRegistered(token: string | symbol) {
    handleDependetProviders(token);

    subscribers.forEach((sub) =>
      sub({
        type: "provider-registered",
        token,
      })
    );
  }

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

  function registerOne(provider: ProviderOption) {
    activeContainerResolver = resolveToken;
    let registered = false;
    const token = tokenOf(providerKey(provider));
    const multi = Boolean((provider as ConfigProvider)?.multi);

    if (token === "") {
      throw new Error("Provide must not be an empty string!");
    }

    if (!multi && instanceByToken.has(token)) {
      throw new Error(`Provider "${token.toString()}" already registered!`);
    }

    try {
      if (isClass(provider) || "useCreate" in provider) {
        const data = instantiateProvider(
          provider as UseCreateProvider | ProviderClass
        );
        storeInstance(token, data, multi);
      } else if ("useExisting" in provider) {
        const data = inject(provider.useExisting);
        storeInstance(token, data, multi);
      } else {
        storeInstance(token, (provider as UseValueProvider).useValue, multi);
      }

      registered = true;
      emitProviderRegistered(token);
    } catch (error) {
      if (error instanceof MissingProviderError) {
        const missingToken = error.token;
        pendingByMissingToken.set(missingToken, [
          ...(pendingByMissingToken.get(missingToken) || []),
          provider,
        ]);
      } else {
        throw error;
      }
    }

    activeContainerResolver = null;
    return { registered, token, provider };
  }

  return Object.freeze({
    register: (...providers: ProviderOption[]): void => {
      useOnlyHost = true;
      const results = providers.map(registerOne);
      useOnlyHost = false;
      results.forEach(({ registered, token, provider }) => {
        if (!registered) {
          registerOne(provider);
        } else {
          handleDependetProviders(token);
        }
      });
    },
    get: <T>(
      provider: symbol | string | ProviderClass<T> | [ProviderClass<T>],
      options?: InjectOptions
    ): T | [T] => resolveProviderArg<T>(resolveToken, provider, false, options),
    destroy: () => {
      instanceByToken.clear();
      subscribers.forEach((sub) =>
        sub({
          type: "container-destroyed",
        })
      );
      subscribers.clear();
      pendingByMissingToken.clear();
      multiTokens.clear();
      unsubscribeFromParent?.();
    },
    subscribe: (fn: (event: ContainerEvent) => void) => {
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },
  });
};
