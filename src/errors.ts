/**
 * Every error the container throws is one of these classes, so callers can
 * discriminate with `instanceof` instead of matching on message strings.
 * The messages are preserved verbatim from earlier versions for compatibility.
 */

/** Thrown by `inject()` when a token cannot be resolved and the call is not optional. */
export class MissingProviderError extends Error {
  constructor(public readonly token: string | symbol) {
    super(`Provider not registered: ${token.toString()}`);
    this.name = "MissingProviderError";
  }
}

/** Thrown when `inject()` runs outside of a provider factory or constructor. */
export class InjectOutOfContextError extends Error {
  constructor() {
    super("Inject must be used in scope of Injectable entity!");
    this.name = "InjectOutOfContextError";
  }
}

/** Thrown when a non-multi token is registered twice in the same container. */
export class ProviderAlreadyRegisteredError extends Error {
  constructor(public readonly token: string | symbol) {
    super(`Provider "${token.toString()}" already registered!`);
    this.name = "ProviderAlreadyRegisteredError";
  }
}

/** Thrown when the same token is registered both as multi and non-multi. */
export class MultiProviderConflictError extends Error {
  constructor(public readonly token: string | symbol) {
    super(`Provider "${token.toString()}" is not multi!`);
    this.name = "MultiProviderConflictError";
  }
}

/** Thrown when a provider is registered under an empty string token. */
export class EmptyTokenError extends Error {
  constructor() {
    super("Provide must not be an empty string!");
    this.name = "EmptyTokenError";
  }
}

export class ProvidersNotRegisteredError extends Error {
  readonly _tag = "ProvidersNotRegisteredError" as const;

  constructor(public readonly tokens: readonly (string | symbol)[]) {
    const names = tokens.map((token) => (typeof token === "symbol" ? token.description : token));
    super(`Missing DI providers: ${names.join(", ")}`);
    this.name = "ProvidersNotRegisteredError";
  }
}
