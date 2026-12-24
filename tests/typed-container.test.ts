import { describe, expect, expectTypeOf, it } from "vitest";
import {
  type Container,
  type InjectionToken,
  MultiProviderConflictError,
  ProviderAlreadyRegisteredError,
  type ProviderOption,
  type TypedContainer,
  createContainer,
  createInjectionToken,
  inject,
} from "../src";
import {
  API_URL,
  Auth,
  Config,
  Cors,
  HOOKS,
  Logger,
  Middleware,
  NUMBERS,
  UserService,
} from "./helpers";

class Unregistered {
  readonly missing = true;
}

describe("register() return value", () => {
  it("is the same container", () => {
    const c = createContainer();
    expect(c.register(Logger)).toBe(c);
    expect(c.register()).toBe(c);
  });

  it("is the same container along a chain", () => {
    const c = createContainer();
    expect(c.register(Logger).register(Config).register({ provide: "NAME", useValue: "app" })).toBe(
      c,
    );
  });

  it("is the child, not the parent, when called on a child", () => {
    const parent = createContainer().register(Logger);
    const child = createContainer(parent);
    expect(child.register(Config)).toBe(child);
    expect(parent.has(Config)).toBe(false);
  });

  it("stays frozen", () => {
    expect(Object.isFrozen(createContainer().register(Logger))).toBe(true);
  });
});

describe("runtime behaviour of a chain", () => {
  it("builds a parked provider once a later call supplies its dependency", () => {
    const parked = createContainer().register(UserService);
    expect(parked.get(UserService)).toBeUndefined();

    const c = parked.register(Logger);
    expect(c.get(UserService).greet("ada")).toBe("hello, ada");
    expect(c.get(Logger).logs).toEqual(["hello, ada"]);
  });

  it("resolves inject() in a factory from an earlier call", () => {
    const c = createContainer()
      .register({ provide: API_URL, useValue: "https://x" })
      .register({ provide: "USERS_URL", useCreate: () => `${inject(API_URL)}/users` });
    expect(c.get<string>("USERS_URL")).toBe("https://x/users");
  });

  it("still throws registration errors", () => {
    const c = createContainer().register(Logger);
    expect(() => c.register(Logger)).toThrow(ProviderAlreadyRegisteredError);
    expect(() => c.register({ provide: Logger, useCreate: Logger, multi: true })).toThrow(
      MultiProviderConflictError,
    );
  });
});

describe("typed get() of registered keys", () => {
  it("resolves a class to its instance type", () => {
    const c = createContainer().register(Logger);
    const logger = c.get(Logger);
    expectTypeOf(logger).toEqualTypeOf<Logger>();
    expect(logger).toBeInstanceOf(Logger);
  });

  it("resolves a class used as the `provide` key", () => {
    const fake = new Logger();
    const c = createContainer().register({ provide: Logger, useValue: fake });
    const logger = c.get(Logger);
    expectTypeOf(logger).toEqualTypeOf<Logger>();
    expect(logger).toBe(fake);
  });

  it("resolves a token to its value type", () => {
    const c = createContainer().register({ provide: API_URL, useValue: "https://x" });
    const url = c.get(API_URL);
    expectTypeOf(url).toEqualTypeOf<string>();
    expect(url).toBe("https://x");
  });

  it("resolves an aliased key", () => {
    const ALIAS = createInjectionToken<Logger>("ALIAS");
    const c = createContainer().register(Logger, { provide: ALIAS, useExisting: Logger });
    const logger = c.get(ALIAS);
    expectTypeOf(logger).toEqualTypeOf<Logger>();
    expect(logger).toBe(c.get(Logger));
  });

  it("lets the caller choose the value type of a string key", () => {
    const c = createContainer().register({ provide: "NAME", useValue: "app" });
    const name = c.get<string>("NAME");
    expectTypeOf(name).toEqualTypeOf<string>();
    expect(name).toBe("app");
    expectTypeOf(c.get("NAME")).toEqualTypeOf<unknown>();
  });

  it("types the [Class] sugar as an array", () => {
    const c = createContainer().register(
      { provide: Middleware, useCreate: Cors, multi: true },
      { provide: Middleware, useCreate: Auth, multi: true },
    );
    const found = c.get([Middleware]);
    expectTypeOf(found).toEqualTypeOf<Middleware[]>();
    expect(found.map((m) => m.name())).toEqual(["Cors", "Auth"]);
  });

  it("widens the result with undefined for { optional: true }", () => {
    const c = createContainer().register(
      Logger,
      { provide: API_URL, useValue: "https://x" },
      { provide: "NAME", useValue: "app" },
    );

    const logger = c.get(Logger, { optional: true });
    expectTypeOf(logger).toEqualTypeOf<Logger | undefined>();
    expect(logger).toBeInstanceOf(Logger);

    const url = c.get(API_URL, { optional: true });
    expectTypeOf(url).toEqualTypeOf<string | undefined>();
    expect(url).toBe("https://x");

    const name = c.get<string>("NAME", { optional: true });
    expectTypeOf(name).toEqualTypeOf<string | undefined>();
    expect(name).toBe("app");
  });

  it("types { multi: true } as an array", () => {
    const c = createContainer().register(
      { provide: HOOKS, useValue: "before", multi: true },
      { provide: HOOKS, useValue: "after", multi: true },
      { provide: Middleware, useCreate: Cors, multi: true },
      { provide: "PORTS", useValue: 80, multi: true },
    );

    const hooks = c.get(HOOKS, { multi: true });
    expectTypeOf(hooks).toEqualTypeOf<string[]>();
    expect(hooks).toEqual(["before", "after"]);

    const middlewares = c.get(Middleware, { multi: true });
    expectTypeOf(middlewares).toEqualTypeOf<Middleware[]>();
    expect(middlewares.map((m) => m.name())).toEqual(["Cors"]);

    const ports = c.get<number>("PORTS", { multi: true });
    expectTypeOf(ports).toEqualTypeOf<number[]>();
    expect(ports).toEqual([80]);
  });
});

describe("typed get() of unregistered keys", () => {
  const c = createContainer().register(
    Logger,
    { provide: API_URL, useValue: "https://x" },
    { provide: "NAME", useValue: "app" },
  );

  it("rejects a class", () => {
    // @ts-expect-error
    expect(c.get(Unregistered)).toBeUndefined();
  });

  it("rejects a [Class]", () => {
    // @ts-expect-error
    expect(c.get([Unregistered])).toEqual([]);
  });

  it("rejects a token of another type", () => {
    // @ts-expect-error
    expect(c.get(NUMBERS)).toBeUndefined();
  });

  it("rejects a string", () => {
    // @ts-expect-error
    expect(c.get("OTHER")).toBeUndefined();
  });

  it("rejects a class with { optional: true }", () => {
    // @ts-expect-error
    expect(c.get(Unregistered, { optional: true })).toBeUndefined();
  });

  it("accepts all of them again through a Container variable", () => {
    const plain: Container = c;
    expect(plain.get(Unregistered)).toBeUndefined();
    expect(plain.get([Unregistered])).toEqual([]);
    expect(plain.get(NUMBERS)).toBeUndefined();
    expect(plain.get("OTHER")).toBeUndefined();
    expect(plain.get(Unregistered, { optional: true })).toBeUndefined();
  });
});

describe("key accumulation", () => {
  it("accepts the keys of every call in a chain", () => {
    const c = createContainer().register(Logger).register(Config);
    expectTypeOf(c).toEqualTypeOf<TypedContainer<typeof Logger | typeof Config>>();
    expectTypeOf(c.get(Logger)).toEqualTypeOf<Logger>();
    expect(c.get(Logger)).toBeInstanceOf(Logger);
    expectTypeOf(c.get(Config)).toEqualTypeOf<Config>();
    expect(c.get(Config)).toBeInstanceOf(Config);
    // @ts-expect-error
    expect(c.get(Unregistered)).toBeUndefined();
  });

  it("does not add keys to the variable a chain started from", () => {
    const first = createContainer().register(Logger);
    first.register(Config);
    // @ts-expect-error
    expect(first.get(Config)).toBeInstanceOf(Config);
  });

  it("accepts any key after a spread ProviderOption[]", () => {
    const dynamic: ProviderOption[] = [Logger, { provide: API_URL, useValue: "https://x" }];
    const c = createContainer().register(...dynamic);

    expectTypeOf(c.get(Logger)).toEqualTypeOf<Logger>();
    expect(c.get(Logger)).toBeInstanceOf(Logger);
    expectTypeOf(c.get(API_URL)).toEqualTypeOf<string>();
    expect(c.get(API_URL)).toBe("https://x");
    expectTypeOf(c.get(Unregistered)).toEqualTypeOf<Unregistered>();
    expect(c.get(Unregistered)).toBeUndefined();
    expect(c.get([Unregistered])).toEqual([]);
    expect(c.get("OTHER")).toBeUndefined();

    const child = createContainer(c);
    expectTypeOf(child).toEqualTypeOf<Container>();
    expect(child.get(Logger)).toBe(c.get(Logger));
  });
});

describe("child containers", () => {
  it("inherit the keys of a typed parent and add their own", () => {
    const parent = createContainer().register(Logger);
    const child = createContainer(parent);
    expectTypeOf(child).toEqualTypeOf<TypedContainer<typeof Logger>>();
    expectTypeOf(child.get(Logger)).toEqualTypeOf<Logger>();
    expect(child.get(Logger)).toBe(parent.get(Logger));
    // @ts-expect-error
    expect(child.get(Config)).toBeUndefined();

    const extended = child.register(Config);
    expectTypeOf(extended.get(Logger)).toEqualTypeOf<Logger>();
    expect(extended.get(Logger)).toBe(parent.get(Logger));
    expectTypeOf(extended.get(Config)).toEqualTypeOf<Config>();
    expect(extended.get(Config)).toBeInstanceOf(Config);
    // @ts-expect-error
    expect(extended.get(Unregistered)).toBeUndefined();
  });

  it("of a plain parent are plain", () => {
    const parent = createContainer();
    parent.register(Logger);
    const child = createContainer(parent);
    expectTypeOf(child).toEqualTypeOf<Container>();
    expect(child.get(Logger)).toBe(parent.get(Logger));
    expect(child.get(Unregistered)).toBeUndefined();
  });

  it("of a plain parent know only their own keys once typed", () => {
    const parent = createContainer();
    parent.register(Logger);
    const child = createContainer(parent).register(Config);
    expect(child.get(Config)).toBeInstanceOf(Config);
    // @ts-expect-error
    expect(child.get(Logger)).toBe(parent.get(Logger));
  });
});

describe("passing a typed container around", () => {
  it("is assignable to Container", () => {
    const typed = createContainer().register(Logger);
    const plain: Container = typed;
    expect(plain).toBe(typed);

    const registerConfig = (c: Container): void => {
      c.register(Config);
    };
    registerConfig(typed);
    expect(typed.has(Config)).toBe(true);

    expect(createContainer(typed).get(Logger)).toBe(typed.get(Logger));
  });

  it("satisfies a parameter that requires some of its keys", () => {
    const readLogger = (c: TypedContainer<typeof Logger>): Logger => c.get(Logger);

    const exact = createContainer().register(Logger);
    expect(readLogger(exact)).toBe(exact.get(Logger));

    const wider = createContainer().register(Logger, Config, { provide: "NAME", useValue: "app" });
    expect(readLogger(wider)).toBe(wider.get(Logger));

    const withoutLogger = createContainer().register(Config);
    // @ts-expect-error
    expect(readLogger(withoutLogger)).toBeUndefined();

    const plain = createContainer();
    // @ts-expect-error
    expect(readLogger(plain)).toBeUndefined();
  });
});

describe("named tokens", () => {
  const A = createInjectionToken<string, "A">("A");
  const B = createInjectionToken<string, "B">("B");
  const UNNAMED = createInjectionToken<string>("A");

  it("are plain symbols described by their id", () => {
    expectTypeOf(A).toEqualTypeOf<InjectionToken<string, "A">>();
    expect(typeof A).toBe("symbol");
    expect(A.description).toBe("A");
    expect(createInjectionToken<string, "A">("A")).not.toBe(A);
  });

  it("must be created with the id they are typed with", () => {
    // @ts-expect-error
    expect(createInjectionToken<string, "A">("B").description).toBe("B");
  });

  it("are told apart despite an equal value type", () => {
    const c = createContainer().register({ provide: A, useValue: "a" });
    expectTypeOf(c.get(A)).toEqualTypeOf<string>();
    expect(c.get(A)).toBe("a");
    // @ts-expect-error
    expect(c.get(B)).toBeUndefined();
  });

  it("reject an unnamed token where a named one is registered", () => {
    const c = createContainer().register({ provide: A, useValue: "a" });
    // @ts-expect-error
    expect(c.get(UNNAMED)).toBeUndefined();
  });

  it("are assignable to an unnamed token type", () => {
    const token: InjectionToken<string> = A;
    const c = createContainer();
    c.register({ provide: token, useValue: "a" });
    expect(c.get(A)).toBe("a");
  });
});
