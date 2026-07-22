import { describe, expect, it } from "vitest";
import { createContainer } from "../src";
import { HOOKS, Logger } from "./helpers";

describe("nested containers", () => {
  it("inherits a provider from the parent", () => {
    const root = createContainer();
    root.register(Logger);
    const child = createContainer(root);
    expect(child.get(Logger)).toBe(root.get(Logger));
  });

  it("lets the child override the parent (child wins)", () => {
    const root = createContainer();
    root.register({ provide: "API_URL", useValue: "https://prod" });
    const child = createContainer(root);
    child.register({ provide: "API_URL", useValue: "http://localhost" });
    expect(child.get<string>("API_URL")).toBe("http://localhost");
    expect(root.get<string>("API_URL")).toBe("https://prod");
  });

  it("merges multi arrays across the boundary, child first", () => {
    const root = createContainer();
    root.register({ provide: HOOKS, useValue: "root", multi: true });
    const child = createContainer(root);
    child.register({ provide: HOOKS, useValue: "child", multi: true });
    expect(child.get(HOOKS, { multi: true })).toEqual(["child", "root"]);
  });

  it("resolves multi from the parent when the child has none", () => {
    const root = createContainer();
    root.register({ provide: HOOKS, useValue: "root", multi: true });
    const child = createContainer(root);
    expect(child.get(HOOKS, { multi: true })).toEqual(["root"]);
  });

  it("resolves through more than one level", () => {
    const root = createContainer();
    root.register({ provide: "DEEP", useValue: "root" });
    const mid = createContainer(root);
    const leaf = createContainer(mid);
    expect(leaf.get<string>("DEEP")).toBe("root");
  });

  it("prefers a locally-registered token over the same token upstream", () => {
    const root = createContainer();
    root.register(Logger);
    const child = createContainer(root);
    child.register(Logger);
    expect(child.get(Logger)).not.toBe(root.get(Logger));
  });
});
