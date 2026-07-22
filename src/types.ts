/**
 * Phantom brand used to attach the resolved type to an injection token without
 * ever materialising a runtime property. `createInjectionToken<T>()` stamps it,
 * `inject()` / `container.get()` read it back to infer `T` with no manual generic.
 */
declare const INJECTION_TOKEN_TYPE: unique symbol;

/**
 * A symbol-based key that also carries, at the type level, the value it resolves
 * to. Produced by {@link createInjectionToken}. It is a real `symbol` at runtime,
 * so it works anywhere a `symbol` does.
 */
export type InjectionToken<T = unknown> = symbol & {
  readonly [INJECTION_TOKEN_TYPE]?: T;
};

/** A constructor usable as a provider or a lookup key. */
export type ProviderClass<T = unknown> = new (...args: any[]) => T;

/** A zero-argument factory. Arguments are supplied through `inject()` defaults. */
export type ProviderFn<T = unknown> = (...args: any[]) => T;

/** Anything that can be used to look a value up in a container. */
export type Provider<T = unknown> = InjectionToken<T> | string | ProviderClass<T>;

export interface ProviderOptionBase {
  /** Register the same token several times and collect the values into an array. */
  multi?: boolean;
}

/** Bind a token to a ready-made value. */
export interface UseValueProvider<T = unknown> extends ProviderOptionBase {
  provide: Provider<T>;
  useValue: T;
}

/** Alias a token to another already-registered token. */
export interface UseExistingProvider<T = unknown> extends ProviderOptionBase {
  provide: Provider<T>;
  useExisting: Provider<T>;
}

/** Bind a token to a class or a factory, instantiated once on registration. */
export interface UseCreateProvider<T = unknown> extends ProviderOptionBase {
  provide: Provider<T>;
  useCreate: ProviderClass<T> | ProviderFn<T>;
}

export type ConfigProvider<T = unknown> =
  | UseValueProvider<T>
  | UseExistingProvider<T>
  | UseCreateProvider<T>;

/** Everything accepted by {@link Container.register}. */
export type ProviderOption<T = unknown> = ProviderClass<T> | ConfigProvider<T>;

export interface InjectOptions {
  /** Resolve only from this container, ignoring parents. */
  host?: boolean;
  /** Skip this container, resolve from the parent chain only. */
  skipSelf?: boolean;
  /** Treat the result as a multi-provider array. */
  multi?: boolean;
  /** Return `undefined` instead of throwing when the token is missing. */
  optional?: boolean;
}

/** `InjectOptions` narrowed to the optional case, used to widen the return type. */
export interface OptionalInjectOptions extends InjectOptions {
  optional: true;
}

/**
 * The shared call shape of both `inject()` and `container.get()`.
 *
 * - a class or token resolves to its value,
 * - a `[Class]` tuple resolves to an array (multi sugar),
 * - `{ optional: true }` widens the result with `undefined`.
 */
export interface Resolver {
  <T>(provider: [ProviderClass<T>], options?: InjectOptions): T[];
  <T>(provider: InjectionToken<T>, options: OptionalInjectOptions): T | undefined;
  <T>(provider: ProviderClass<T>, options: OptionalInjectOptions): T | undefined;
  <T = unknown>(provider: string, options: OptionalInjectOptions): T | undefined;
  <T>(provider: InjectionToken<T>, options?: InjectOptions): T;
  <T>(provider: ProviderClass<T>, options?: InjectOptions): T;
  <T = unknown>(provider: string, options?: InjectOptions): T;
}

export interface ProviderRegisteredEvent {
  type: "provider-registered";
  token: string | symbol;
}

export interface ContainerDestroyedEvent {
  type: "container-destroyed";
}

export type ContainerEvent = ProviderRegisteredEvent | ContainerDestroyedEvent;

export interface Container {
  /** Resolve a provider out of the container. Never throws — missing tokens read as `undefined`. */
  get: Resolver;
  /** Instantiate and cache one or more providers. Order-independent. */
  register(...providers: ProviderOption[]): void;
  /** Whether a token resolves in this container or any ancestor. */
  has(provider: Provider | [ProviderClass]): boolean;
  /** Clear every instance, drop subscribers, and emit `container-destroyed`. */
  destroy(): void;
  /** Observe registrations and destruction. Returns an unsubscribe function. */
  subscribe(fn: (event: ContainerEvent) => void): () => void;
}

/** Internal resolution options carried between a container and its parents. */
export interface GetOptions {
  multi: boolean;
  host: boolean;
  skipSelf: boolean;
  throwError: boolean;
}
