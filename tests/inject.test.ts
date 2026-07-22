import { describe, expect, it } from "vitest";
import { InjectOutOfContextError, createContainer, createInjectionToken, inject } from "../src";
import { Logger } from "./helpers";

describe("inject()", () => {
  it("throws when called outside of a provider factory or constructor", () => {
    expect(() => inject(Logger)).toThrow(InjectOutOfContextError);
    expect(() => inject(Logger)).toThrow("Inject must be used in scope of Injectable entity!");
  });

  it("resolves against the container currently registering", () => {
    const c = createContainer();
    let resolved: Logger | undefined;
    c.register(Logger, {
      provide: "PROBE",
      useCreate: () => {
        resolved = inject(Logger);
        return true;
      },
    });
    c.get("PROBE");
    expect(resolved).toBe(c.get(Logger));
  });

  it("returns undefined for a missing optional dependency", () => {
    const c = createContainer();
    let value: unknown = "sentinel";
    c.register({
      provide: "OPT",
      useCreate: () => {
        value = inject("MISSING", { optional: true });
        return true;
      },
    });
    c.get("OPT");
    expect(value).toBeUndefined();
  });

  it("supports the optional-with-fallback idiom", () => {
    const c = createContainer();
    c.register({
      provide: "WITH_FALLBACK",
      useCreate: () => inject<string>("NOPE", { optional: true }) ?? "fallback",
    });
    expect(c.get<string>("WITH_FALLBACK")).toBe("fallback");
  });

  it("parks the dependent when a required dependency is missing", () => {
    const TOKEN = createInjectionToken<string>("NEEDS");
    const c = createContainer();
    c.register({
      provide: TOKEN,
      useCreate: () => inject<string>("LATER"),
    });
    // Parked, not thrown: nothing resolves yet.
    expect(c.get(TOKEN)).toBeUndefined();
  });
});
