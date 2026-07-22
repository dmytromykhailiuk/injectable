import { describe, expect, it } from "vitest";
import { createContainer, createInjectionToken } from "../src";

describe("createInjectionToken", () => {
  it("returns a unique symbol", () => {
    const a = createInjectionToken("SAME");
    const b = createInjectionToken("SAME");
    expect(typeof a).toBe("symbol");
    expect(a).not.toBe(b);
  });

  it("uses the id only as a description", () => {
    const token = createInjectionToken("CONFIG");
    expect(token.toString()).toBe("Symbol(CONFIG)");
  });

  it("resolves the value it was registered with", () => {
    const CONFIG = createInjectionToken<{ retries: number }>("CONFIG");
    const c = createContainer();
    c.register({ provide: CONFIG, useValue: { retries: 3 } });
    expect(c.get(CONFIG).retries).toBe(3);
  });

  it("keeps two same-named tokens fully independent", () => {
    const a = createInjectionToken<string>("DUP");
    const b = createInjectionToken<string>("DUP");
    const c = createContainer();
    c.register({ provide: a, useValue: "a" }, { provide: b, useValue: "b" });
    expect(c.get(a)).toBe("a");
    expect(c.get(b)).toBe("b");
  });
});

describe("has", () => {
  it("reports a locally registered token", () => {
    const c = createContainer();
    c.register({ provide: "X", useValue: 1 });
    expect(c.has("X")).toBe(true);
    expect(c.has("Y")).toBe(false);
  });

  it("reports a token inherited from the parent", () => {
    const root = createContainer();
    root.register({ provide: "X", useValue: 1 });
    const child = createContainer(root);
    expect(child.has("X")).toBe(true);
  });

  it("works with class and [Class] keys", () => {
    class Svc {}
    const c = createContainer();
    c.register(Svc);
    expect(c.has(Svc)).toBe(true);
    expect(c.has([Svc])).toBe(true);
  });
});
