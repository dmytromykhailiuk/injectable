import { describe, expect, it } from "vitest";
import { type Container, createContainer, createInjectionToken, inject } from "../src";
import { Logger } from "./helpers";

describe("factory forms", () => {
  it("distinguishes an arrow-function factory from a class", () => {
    const c = createContainer();
    c.register({ provide: "ARROW", useCreate: () => ({ kind: "arrow" }) });
    expect(c.get<{ kind: string }>("ARROW").kind).toBe("arrow");
  });

  it("distinguishes a named function factory from a class", () => {
    function make() {
      return { kind: "fn" };
    }
    const c = createContainer();
    c.register({ provide: "FN", useCreate: make });
    expect(c.get<{ kind: string }>("FN").kind).toBe("fn");
  });

  it("news a class passed directly as a provider", () => {
    class Service {
      readonly ok = true;
    }
    const c = createContainer();
    c.register(Service);
    expect(c.get(Service).ok).toBe(true);
  });

  it("selects a dependency at build time inside a factory", () => {
    class Platform {
      constructor(public readonly isServer: boolean) {}
    }
    const c = createContainer();
    const SERVER = createInjectionToken<Platform>("SERVER");
    const BROWSER = createInjectionToken<Platform>("BROWSER");
    const ACTIVE = createInjectionToken<Platform>("ACTIVE");
    c.register(
      { provide: SERVER, useValue: new Platform(true) },
      { provide: BROWSER, useValue: new Platform(false) },
      {
        provide: ACTIVE,
        useCreate: () => (inject(SERVER).isServer ? inject(SERVER) : inject(BROWSER)),
      },
    );
    expect(c.get(ACTIVE).isServer).toBe(true);
  });
});

describe("documented patterns", () => {
  it("supports a disposable per-request child scope", () => {
    const root = createContainer();
    root.register(Logger);

    const handle = (req: string): string => {
      const scope = createContainer(root);
      scope.register({ provide: "REQ", useValue: req });
      try {
        return `${scope.get<string>("REQ")}:${scope.get(Logger) === root.get(Logger)}`;
      } finally {
        scope.destroy();
      }
    };

    expect(handle("r1")).toBe("r1:true");
  });

  it("swaps a real service for a fake in a child scope", () => {
    class Mailer {
      send(): string {
        return "real";
      }
    }
    const app = createContainer();
    app.register(Mailer);

    const test = createContainer(app);
    test.register({ provide: Mailer, useValue: { send: () => "fake" } });

    expect(test.get(Mailer).send()).toBe("fake");
    expect(app.get(Mailer).send()).toBe("real");
  });

  it("groups registrations behind a plain module function", () => {
    const TOKEN = createInjectionToken<string>("MODULE");
    const registerModule = (c: Container): void => {
      c.register(Logger, {
        provide: TOKEN,
        useCreate: () => {
          inject(Logger).log("module up");
          return "ready";
        },
      });
    };
    const c = createContainer();
    registerModule(c);
    expect(c.get(TOKEN)).toBe("ready");
    expect(c.get(Logger).logs).toEqual(["module up"]);
  });
});

describe("resolver isolation", () => {
  it("keeps inject working for later dependencies after a nested cascade", () => {
    class A {
      value = "a";
    }
    class B {
      a = inject(A);
      value = `b:${this.a.value}`;
    }
    // C injects B (which was parked and resolved via cascade) and then A again,
    // proving the active resolver is intact after the nested registration.
    class C {
      b = inject(B);
      a = inject(A);
      value = `${this.b.value}:${this.a.value}`;
    }
    const c = createContainer();
    c.register(C, B, A);
    expect(c.get(C).value).toBe("b:a:a");
  });

  it("is frozen — its methods cannot be replaced", () => {
    const c = createContainer();
    expect(Object.isFrozen(c)).toBe(true);
  });
});

describe("parent lifecycle", () => {
  it("detaches cleanly when the parent is destroyed and stays usable", () => {
    const root = createContainer();
    const child = createContainer(root);
    expect(() => root.destroy()).not.toThrow();
    child.register(Logger);
    expect(child.get(Logger)).toBeInstanceOf(Logger);
  });
});

describe("deferred conflicts", () => {
  it("drops a parked provider whose token was filled meanwhile, without throwing", () => {
    const c = createContainer();
    // The first provider for "T" parks (its factory needs "M"); the second fills
    // "T" directly. When "M" finally arrives, the parked re-run finds "T" taken
    // and is silently dropped — the value that actually resolved first wins.
    c.register(
      { provide: "T", useCreate: () => inject<number>("M") },
      { provide: "T", useValue: "direct" },
    );
    expect(c.get<string>("T")).toBe("direct");
    expect(() => c.register({ provide: "M", useValue: 1 })).not.toThrow();
    expect(c.get<string>("T")).toBe("direct");
  });
});
