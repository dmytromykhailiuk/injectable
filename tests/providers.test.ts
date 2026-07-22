import { describe, expect, it, vi } from "vitest";
import { createContainer, createInjectionToken, inject } from "../src";
import { Logger } from "./helpers";

describe("useValue", () => {
  it("binds a static value under a symbol token", () => {
    const TOKEN = createInjectionToken<string>("URL");
    const c = createContainer();
    c.register({ provide: TOKEN, useValue: "https://x" });
    expect(c.get(TOKEN)).toBe("https://x");
  });

  it("binds a static value under a string token", () => {
    const c = createContainer();
    c.register({ provide: "URL", useValue: "https://x" });
    expect(c.get<string>("URL")).toBe("https://x");
  });

  it("stores an explicit undefined value", () => {
    const c = createContainer();
    c.register({ provide: "MAYBE", useValue: undefined });
    // Registered, but resolves to undefined — indistinguishable from missing by value.
    expect(c.get("MAYBE")).toBeUndefined();
  });
});

describe("useCreate", () => {
  it("news a class factory", () => {
    class Mailer {}
    const c = createContainer();
    c.register({ provide: Mailer, useCreate: Mailer });
    expect(c.get(Mailer)).toBeInstanceOf(Mailer);
  });

  it("calls a plain factory function", () => {
    const c = createContainer();
    c.register({ provide: "NOW", useCreate: () => 42 });
    expect(c.get<number>("NOW")).toBe(42);
  });

  it("wires dependencies through inject() inside the factory", () => {
    const c = createContainer();
    c.register(Logger, {
      provide: "GREETER",
      useCreate: () => {
        const logger = inject(Logger);
        return (name: string) => {
          logger.log(name);
          return `hi ${name}`;
        };
      },
    });
    const greeter = c.get<(n: string) => string>("GREETER");
    expect(greeter("sam")).toBe("hi sam");
    expect(c.get(Logger).logs).toEqual(["sam"]);
  });

  it("wires dependencies through inject() as a default parameter", () => {
    const c = createContainer();
    c.register(Logger, {
      provide: "X",
      useCreate: (logger = inject(Logger)) => {
        logger.log("via default");
        return logger.logs.length;
      },
    });
    expect(c.get<number>("X")).toBe(1);
  });

  it("instantiates a factory exactly once", () => {
    const spy = vi.fn(() => ({}));
    const c = createContainer();
    c.register({ provide: "ONCE", useCreate: spy });
    c.get("ONCE");
    c.get("ONCE");
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("useExisting", () => {
  it("aliases an existing provider to the same instance", () => {
    const c = createContainer();
    c.register(Logger);
    c.register({ provide: "AppLogger", useExisting: Logger });
    expect(c.get("AppLogger")).toBe(c.get(Logger));
  });

  it("parks until the aliased target is registered", () => {
    const c = createContainer();
    c.register({ provide: "AppLogger", useExisting: Logger });
    expect(c.get("AppLogger")).toBeUndefined();
    c.register(Logger);
    expect(c.get("AppLogger")).toBe(c.get(Logger));
  });
});
