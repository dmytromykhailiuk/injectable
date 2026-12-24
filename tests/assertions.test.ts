import { describe, expect, expectTypeOf, it } from "vitest";
import {
  type Container,
  type InjectionToken,
  MissingProviderError,
  ProvidersNotRegisteredError,
  assertTokensRegistered,
  createContainer,
  inject,
  provideFactory,
  provideValue,
} from "../src";
import { API_URL, CONFIG, Config, Logger, NUMBERS } from "./helpers";

const failureOf = (
  container: Container,
  tokens: Parameters<typeof assertTokensRegistered>[1],
): ProvidersNotRegisteredError => {
  try {
    assertTokensRegistered(container, tokens);
  } catch (error) {
    if (error instanceof ProvidersNotRegisteredError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected assertTokensRegistered to throw");
};

describe("assertTokensRegistered", () => {
  it("passes when every key is registered here or in a parent", () => {
    const parent = createContainer().register(provideValue(API_URL, "x"), Logger);
    const child = createContainer(parent).register(provideValue("NAME", "app"));

    expect(() => assertTokensRegistered(child, [API_URL, Logger, "NAME"])).not.toThrow();
  });

  it("passes for an empty list", () => {
    expect(() => assertTokensRegistered(createContainer(), [])).not.toThrow();
  });

  it("reports every missing key in list order", () => {
    const c = createContainer().register(Logger);
    const error = failureOf(c, [API_URL, Logger, Config, "NAME"]);

    expect(error.message).toBe("Missing DI providers: API_URL, Config, NAME");
    expect(error.tokens).toEqual([API_URL, "Config", "NAME"]);
  });

  it("throws an error that can be discriminated by class, name and _tag", () => {
    const error = failureOf(createContainer(), [API_URL]);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(MissingProviderError);
    expect(error.name).toBe("ProvidersNotRegisteredError");
    expect(error._tag).toBe("ProvidersNotRegisteredError");
    expect(Object.prototype.hasOwnProperty.call(error, "_tag")).toBe(true);
    expectTypeOf(error._tag).toEqualTypeOf<"ProvidersNotRegisteredError">();
  });

  it("treats a parked provider as missing until it is built", () => {
    const c = createContainer();
    c.register(provideFactory(API_URL, () => `${inject<string>("BASE")}/api`));

    expect(failureOf(c, [API_URL]).message).toBe("Missing DI providers: API_URL");

    c.register(provideValue("BASE", "x"));
    expect(() => assertTokensRegistered(c, [API_URL])).not.toThrow();
  });

  it("treats keys of a destroyed container as missing", () => {
    const c = createContainer().register(Logger);
    c.destroy();

    expect(failureOf(c, [Logger]).message).toBe("Missing DI providers: Logger");
  });

  it("accepts plain and typed containers and a list of tokens", () => {
    const tokens: InjectionToken<unknown>[] = [API_URL, CONFIG, NUMBERS];
    const typed = createContainer().register(provideValue(API_URL, "x"));
    const plain: Container = typed;

    expect(failureOf(typed, tokens).message).toBe("Missing DI providers: CONFIG, NUMBERS");
    expect(failureOf(plain, tokens).tokens).toEqual([CONFIG, NUMBERS]);
  });
});
