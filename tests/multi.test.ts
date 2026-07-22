import { describe, expect, it } from "vitest";
import { createContainer, createInjectionToken } from "../src";
import { Auth, Cors, HOOKS, Middleware } from "./helpers";

describe("multi providers", () => {
  it("collects repeated registrations into an array", () => {
    const c = createContainer();
    c.register(
      { provide: HOOKS, useValue: "before", multi: true },
      { provide: HOOKS, useValue: "after", multi: true },
    );
    expect(c.get(HOOKS, { multi: true })).toEqual(["before", "after"]);
  });

  it("preserves registration order", () => {
    const c = createContainer();
    c.register({ provide: HOOKS, useValue: "1", multi: true });
    c.register({ provide: HOOKS, useValue: "2", multi: true });
    c.register({ provide: HOOKS, useValue: "3", multi: true });
    expect(c.get(HOOKS, { multi: true })).toEqual(["1", "2", "3"]);
  });

  it("returns an empty array for an unknown multi token", () => {
    const c = createContainer();
    expect(c.get(createInjectionToken("EMPTY"), { multi: true })).toEqual([]);
  });

  it("treats a token registered as multi as multi even without the option", () => {
    const c = createContainer();
    c.register({ provide: HOOKS, useValue: "only", multi: true });
    expect(c.get(HOOKS)).toEqual(["only"]);
  });

  it("supports the [Class] array sugar for class multi providers", () => {
    const c = createContainer();
    c.register({ provide: Middleware, useCreate: Cors, multi: true });
    c.register({ provide: Middleware, useCreate: Auth, multi: true });
    const found = c.get([Middleware]);
    expect(found).toHaveLength(2);
    expect(found.map((m) => m.name())).toEqual(["Cors", "Auth"]);
  });

  it("does not double-register a multi provider whose dependency is deferred", () => {
    const DEP = createInjectionToken<string>("DEP");
    const c = createContainer();
    // The multi provider is listed before the dependency it needs to build.
    c.register(
      {
        provide: HOOKS,
        useCreate: () => "made",
        multi: true,
      },
      { provide: DEP, useValue: "dep" },
    );
    expect(c.get(HOOKS, { multi: true })).toEqual(["made"]);
  });
});
