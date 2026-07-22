import { describe, expect, it } from "vitest";
import { createContainer } from "../src";
import { Config, Logger, ReportService, UserService } from "./helpers";

describe("class providers", () => {
  it("news the class on registration and caches the instance", () => {
    const c = createContainer();
    c.register(Logger);
    expect(c.get(Logger)).toBeInstanceOf(Logger);
  });

  it("returns the same instance every time (singleton)", () => {
    const c = createContainer();
    c.register(Logger);
    expect(c.get(Logger)).toBe(c.get(Logger));
  });

  it("injects a dependency declared through a field initializer", () => {
    const c = createContainer();
    c.register(UserService, Logger);
    expect(c.get(UserService).greet("world")).toBe("hello, world");
  });

  it("wires a chain of dependencies regardless of registration order", () => {
    const c = createContainer();
    c.register(ReportService, Config, UserService, Logger);
    expect(c.get(ReportService).build("ada")).toBe("hello, ada @ https://api.example.com");
  });

  it("resolves when the dependency is listed before the dependent (quick-start order)", () => {
    const c = createContainer();
    // The exact shape from the README quick start.
    c.register(UserService, Logger);
    expect(() => c.get(UserService).greet("x")).not.toThrow();
  });

  it("resolves the same across two separate register() calls", () => {
    const c = createContainer();
    c.register(UserService);
    c.register(Logger);
    expect(c.get(UserService).greet("y")).toBe("hello, y");
  });
});

describe("container.get outside registration", () => {
  it("returns undefined for an unknown token instead of throwing", () => {
    const c = createContainer();
    expect(c.get(Logger)).toBeUndefined();
  });
});
