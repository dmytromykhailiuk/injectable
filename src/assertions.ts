import { ProvidersNotRegisteredError } from "./errors";
import type { Container, Provider } from "./types";
import { tokenOf } from "./utils";

export const assertTokensRegistered = (container: Container, tokens: readonly Provider[]): void => {
  const missing = tokens.filter((token) => !container.has(token));
  if (missing.length > 0) {
    throw new ProvidersNotRegisteredError(missing.map(tokenOf));
  }
};
