import { describe, expect, it } from "vitest";
import { createContainer, inject } from "../src";

class Db {
  query(): string {
    return "rows";
  }
}
class UserRepo {
  private db = inject(Db);
  all(): string {
    return this.db.query();
  }
}

describe("deferred registration", () => {
  it("parks a provider whose dependency is not registered yet", () => {
    const c = createContainer();
    c.register(UserRepo); // Db missing — parked, not thrown
    expect(c.get(UserRepo)).toBeUndefined();
  });

  it("re-runs a parked provider once its dependency arrives", () => {
    const c = createContainer();
    c.register(UserRepo);
    c.register(Db);
    expect(c.get(UserRepo).all()).toBe("rows");
  });

  it("resolves a three-provider cascade registered in reverse order", () => {
    class A {
      value = "a";
    }
    class B {
      a = inject(A);
      value = `b:${this.a.value}`;
    }
    class C {
      b = inject(B);
      value = `c:${this.b.value}`;
    }
    const c = createContainer();
    c.register(C);
    c.register(B);
    c.register(A);
    expect(c.get(C).value).toBe("c:b:a");
  });

  it("waits across the parent/child boundary for a token the parent registers", () => {
    const root = createContainer();
    const child = createContainer(root);
    child.register(UserRepo); // needs Db, which the parent has not registered yet
    expect(child.get(UserRepo)).toBeUndefined();
    root.register(Db);
    expect(child.get(UserRepo).all()).toBe("rows");
  });
});
