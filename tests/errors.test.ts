import { describe, expect, it } from "vitest";
import {
  EmptyTokenError,
  InjectOutOfContextError,
  MissingProviderError,
  MultiProviderConflictError,
  ProviderAlreadyRegisteredError,
  createContainer,
  createInjectionToken,
  inject,
} from "../src";
import { Logger } from "./helpers";

describe("ProviderAlreadyRegisteredError", () => {
  it("is thrown when a non-multi token is registered twice", () => {
    const c = createContainer();
    c.register(Logger);
    expect(() => c.register(Logger)).toThrow(ProviderAlreadyRegisteredError);
    expect(() => c.register(Logger)).toThrow('Provider "Logger" already registered!');
  });

  it("carries the offending token", () => {
    const c = createContainer();
    c.register({ provide: "DUP", useValue: 1 });
    try {
      c.register({ provide: "DUP", useValue: 2 });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ProviderAlreadyRegisteredError);
      expect((error as ProviderAlreadyRegisteredError).token).toBe("DUP");
    }
  });
});

describe("EmptyTokenError", () => {
  it("is thrown for an empty string token", () => {
    const c = createContainer();
    expect(() => c.register({ provide: "", useValue: 1 })).toThrow(EmptyTokenError);
    expect(() => c.register({ provide: "", useValue: 1 })).toThrow(
      "Provide must not be an empty string!",
    );
  });
});

describe("MultiProviderConflictError", () => {
  it("is thrown when a token is registered both multi and non-multi", () => {
    const c = createContainer();
    c.register({ provide: "MIX", useValue: "solo" });
    expect(() => c.register({ provide: "MIX", useValue: "again", multi: true })).toThrow(
      MultiProviderConflictError,
    );
  });

  it("is thrown when reading a non-multi value as multi", () => {
    const c = createContainer();
    c.register({ provide: "SOLO", useValue: "one" });
    expect(() => c.get("SOLO", { multi: true })).toThrow(MultiProviderConflictError);
  });
});

describe("InjectOutOfContextError", () => {
  it("is thrown when inject runs with no active container", () => {
    expect(() => inject(Logger)).toThrow(InjectOutOfContextError);
  });
});

describe("MissingProviderError", () => {
  it("is thrown from a required inject during registration and parks the provider", () => {
    const c = createContainer();
    const TOKEN = createInjectionToken("T");
    // Not surfaced to the caller — the provider is parked. Prove it another way:
    let caught: unknown;
    c.register({
      provide: TOKEN,
      useCreate: () => {
        try {
          inject("DEFINITELY_MISSING");
        } catch (error) {
          caught = error;
          throw error; // re-throw so it parks
        }
      },
    });
    expect(caught).toBeInstanceOf(MissingProviderError);
    expect((caught as MissingProviderError).token).toBe("DEFINITELY_MISSING");
  });
});
