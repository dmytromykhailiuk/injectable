import { describe, expect, it } from "vitest";
import { createContainer } from "../src";
import { Logger } from "./helpers";

describe("host", () => {
  it("resolves only from the container itself, ignoring the parent", () => {
    const root = createContainer();
    root.register(Logger);
    const child = createContainer(root);
    expect(child.get(Logger, { host: true })).toBeUndefined();
    expect(child.get(Logger)).toBe(root.get(Logger));
  });
});

describe("skipSelf", () => {
  it("skips the container itself and resolves from the parent", () => {
    const root = createContainer();
    root.register({ provide: "V", useValue: "parent" });
    const child = createContainer(root);
    child.register({ provide: "V", useValue: "child" });
    expect(child.get<string>("V", { skipSelf: true })).toBe("parent");
    expect(child.get<string>("V")).toBe("child");
  });

  it("returns undefined with skipSelf when there is no parent", () => {
    const c = createContainer();
    c.register({ provide: "V", useValue: "self" });
    expect(c.get("V", { skipSelf: true })).toBeUndefined();
  });

  it("returns an empty array for a multi token with both skipSelf and host", () => {
    const c = createContainer();
    expect(c.get("V", { skipSelf: true, host: true, multi: true })).toEqual([]);
    expect(c.get("V", { skipSelf: true, host: true })).toBeUndefined();
  });
});
