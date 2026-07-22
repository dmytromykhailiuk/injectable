import { describe, expect, it, vi } from "vitest";
import { createContainer } from "../src";
import { Logger } from "./helpers";

describe("subscribe", () => {
  it("emits provider-registered with the token", () => {
    const c = createContainer();
    const events: unknown[] = [];
    c.subscribe((e) => events.push(e));
    c.register(Logger);
    expect(events).toContainEqual({ type: "provider-registered", token: "Logger" });
  });

  it("emits provider-registered for symbol tokens", () => {
    const c = createContainer();
    const seen: (string | symbol)[] = [];
    c.subscribe((e) => {
      if (e.type === "provider-registered") seen.push(e.token);
    });
    c.register({ provide: "API", useValue: 1 });
    expect(seen).toEqual(["API"]);
  });

  it("stops notifying after unsubscribe", () => {
    const c = createContainer();
    const fn = vi.fn();
    const off = c.subscribe(fn);
    off();
    c.register(Logger);
    expect(fn).not.toHaveBeenCalled();
  });

  it("emits container-destroyed on destroy", () => {
    const c = createContainer();
    const fn = vi.fn();
    c.subscribe(fn);
    c.destroy();
    expect(fn).toHaveBeenCalledWith({ type: "container-destroyed" });
  });
});

describe("destroy", () => {
  it("clears every instance", () => {
    const c = createContainer();
    c.register(Logger);
    c.destroy();
    expect(c.get(Logger)).toBeUndefined();
  });

  it("lets the token be registered again after destroy", () => {
    const c = createContainer();
    c.register(Logger);
    c.destroy();
    expect(() => c.register(Logger)).not.toThrow();
    expect(c.get(Logger)).toBeInstanceOf(Logger);
  });

  it("detaches from the parent so later parent events are ignored", () => {
    const root = createContainer();
    const child = createContainer(root);
    const fn = vi.fn();
    child.subscribe(fn);
    child.destroy();
    fn.mockClear();
    root.register(Logger);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("parent notifications", () => {
  it("propagates a parent registration to child subscribers", () => {
    const root = createContainer();
    const child = createContainer(root);
    const seen: (string | symbol)[] = [];
    child.subscribe((e) => {
      if (e.type === "provider-registered") seen.push(e.token);
    });
    root.register(Logger);
    expect(seen).toContain("Logger");
  });
});
