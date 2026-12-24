import { describe, expect, expectTypeOf, it } from "vitest";
import {
  type Container,
  type InjectionToken,
  type ProviderOption,
  createContainer,
  createInjectionToken,
  inject,
} from "../src";
import { API_URL, CONFIG, Config, HOOKS, Logger, Middleware, UserService } from "./helpers";

class Unregistered {
  readonly missing = true;
}

const MISSING = createInjectionToken<number>("MISSING");

describe("legacy usage: a single container", () => {
  it("reads registrations made by separate register() statements", () => {
    const c = createContainer();
    c.register(Logger);
    c.register({ provide: API_URL, useValue: "https://x" });
    c.register({ provide: "NAME", useValue: "app" });

    expectTypeOf(c).toEqualTypeOf<Container>();

    const logger = c.get(Logger);
    expectTypeOf(logger).toEqualTypeOf<Logger>();
    expect(logger).toBeInstanceOf(Logger);

    const url = c.get(API_URL);
    expectTypeOf(url).toEqualTypeOf<string>();
    expect(url).toBe("https://x");

    const name = c.get<string>("NAME");
    expectTypeOf(name).toEqualTypeOf<string>();
    expect(name).toBe("app");

    const untyped = c.get("NAME");
    expectTypeOf(untyped).toEqualTypeOf<unknown>();
    expect(untyped).toBe("app");
  });

  it("allows get() of keys that were never registered", () => {
    const c = createContainer();
    c.register(Logger);

    const missingClass = c.get(Unregistered);
    expectTypeOf(missingClass).toEqualTypeOf<Unregistered>();
    expect(missingClass).toBeUndefined();

    const missingToken = c.get(MISSING);
    expectTypeOf(missingToken).toEqualTypeOf<number>();
    expect(missingToken).toBeUndefined();

    const missingString = c.get<string>("NOPE");
    expectTypeOf(missingString).toEqualTypeOf<string>();
    expect(missingString).toBeUndefined();
  });

  it("types the [Class] sugar as an array", () => {
    const c = createContainer();
    c.register({ provide: Middleware, useCreate: Middleware, multi: true });

    const found = c.get([Middleware]);
    expectTypeOf(found).toEqualTypeOf<Middleware[]>();
    expect(found).toHaveLength(1);
    expect(found[0]).toBeInstanceOf(Middleware);
  });

  it("widens the result with undefined for { optional: true }", () => {
    const c = createContainer();
    c.register(Logger);
    c.register({ provide: API_URL, useValue: "https://x" });

    const logger = c.get(Logger, { optional: true });
    expectTypeOf(logger).toEqualTypeOf<Logger | undefined>();
    expect(logger).toBeInstanceOf(Logger);

    const url = c.get(API_URL, { optional: true });
    expectTypeOf(url).toEqualTypeOf<string | undefined>();
    expect(url).toBe("https://x");

    const name = c.get<string>("NAME", { optional: true });
    expectTypeOf(name).toEqualTypeOf<string | undefined>();
    expect(name).toBeUndefined();

    const missing = c.get(Unregistered, { optional: true });
    expectTypeOf(missing).toEqualTypeOf<Unregistered | undefined>();
    expect(missing).toBeUndefined();
  });

  it("keeps the value type for { multi: true }", () => {
    const c = createContainer();
    c.register({ provide: HOOKS, useValue: "before", multi: true });
    c.register({ provide: HOOKS, useValue: "after", multi: true });

    const hooks = c.get(HOOKS, { multi: true });
    expectTypeOf(hooks).toEqualTypeOf<string>();
    expect(hooks).toEqual(["before", "after"]);
  });

  it("works through a `let` variable typed as Container", () => {
    let c: Container;
    c = createContainer();
    c.register(Logger);

    expectTypeOf(c.get(Logger)).toEqualTypeOf<Logger>();
    expect(c.get(Logger)).toBeInstanceOf(Logger);

    c = createContainer();
    c.register({ provide: CONFIG, useValue: { retries: 1 } });

    expectTypeOf(c.get(CONFIG)).toEqualTypeOf<{ retries: number }>();
    expect(c.get(CONFIG)).toEqual({ retries: 1 });
    expect(c.get(Logger)).toBeUndefined();
  });

  it("accepts a spread ProviderOption[]", () => {
    const providers: ProviderOption[] = [Logger, { provide: API_URL, useValue: "https://x" }];
    const c = createContainer();
    c.register(...providers);

    expectTypeOf(c.get(Logger)).toEqualTypeOf<Logger>();
    expect(c.get(Logger)).toBeInstanceOf(Logger);
    expectTypeOf(c.get(API_URL)).toEqualTypeOf<string>();
    expect(c.get(API_URL)).toBe("https://x");
  });

  it("accepts a factory with an inject() default next to another provider", () => {
    const c = createContainer();
    c.register(Logger, {
      provide: "GREETER",
      useCreate: (logger = inject(Logger)) => {
        return (name: string): string => {
          logger.log(name);
          return `hi ${name}`;
        };
      },
    });

    const greet = c.get<(name: string) => string>("GREETER");
    expectTypeOf(greet).toEqualTypeOf<(name: string) => string>();
    expect(greet("sam")).toBe("hi sam");
    expect(c.get(Logger).logs).toEqual(["sam"]);
  });
});

describe("legacy usage: parent containers", () => {
  it("types a child as Container and reads both levels", () => {
    const parent = createContainer();
    parent.register(Logger);
    const child = createContainer(parent);
    child.register(UserService);

    expectTypeOf(child).toEqualTypeOf<Container>();
    expectTypeOf(child.get(Logger)).toEqualTypeOf<Logger>();
    expect(child.get(Logger)).toBe(parent.get(Logger));
    expectTypeOf(child.get(UserService)).toEqualTypeOf<UserService>();
    expect(child.get(UserService).greet("ada")).toBe("hello, ada");
    expect(child.get(Unregistered)).toBeUndefined();
  });

  it("accepts an optional parent", () => {
    const build = (parent: Container | undefined): Container => {
      const child = createContainer(parent);
      expectTypeOf(child).toEqualTypeOf<Container>();
      child.register({ provide: "NAME", useValue: "child" });
      return child;
    };

    const root = createContainer();
    root.register(Logger);

    const nested = build(root);
    expect(nested.get<string>("NAME")).toBe("child");
    expect(nested.get(Logger)).toBe(root.get(Logger));

    const orphan = build(undefined);
    expect(orphan.get<string>("NAME")).toBe("child");
    expect(orphan.get(Logger)).toBeUndefined();
  });

  it("types createContainer(undefined) as Container", () => {
    const c = createContainer(undefined);
    c.register(Logger);

    expectTypeOf(c).toEqualTypeOf<Container>();
    expectTypeOf(c.get(Logger)).toEqualTypeOf<Logger>();
    expect(c.get(Logger)).toBeInstanceOf(Logger);
    expect(c.get(Unregistered)).toBeUndefined();
  });

  it("stays loose when the parent is typed any", () => {
    class Foo {
      readonly foo = 1;
    }
    const build = (parent: any): Container => {
      const child = createContainer(parent);
      expectTypeOf(child).toEqualTypeOf<Container>();
      child.register(Foo);

      const foo = child.get<Foo>(Foo);
      expectTypeOf(foo).toEqualTypeOf<Foo>();
      expect(foo).toBeInstanceOf(Foo);

      const url = child.get<string>(API_URL);
      expectTypeOf(url).toEqualTypeOf<string>();
      expect(url).toBe("https://parent");
      return child;
    };

    const root = createContainer();
    root.register({ provide: API_URL, useValue: "https://parent" });

    expect(build(root).has(Foo)).toBe(true);
  });

  it("keeps ReturnType<typeof createContainer> equal to Container", () => {
    expectTypeOf<ReturnType<typeof createContainer>>().toEqualTypeOf<Container>();
  });
});

describe("legacy usage: functions and tokens", () => {
  it("registers inside a function returning void", () => {
    const setup = (c: Container): void => {
      c.register(Logger);
    };
    const c = createContainer();
    setup(c);

    expectTypeOf(c.get(Logger)).toEqualTypeOf<Logger>();
    expect(c.get(Logger)).toBeInstanceOf(Logger);
  });

  it("accepts register() as the result of a () => void callback", () => {
    const run = (callback: () => void): void => callback();
    const c = createContainer();
    run(() => c.register(Logger));

    expectTypeOf(c.get(Logger)).toEqualTypeOf<Logger>();
    expect(c.get(Logger)).toBeInstanceOf(Logger);
  });

  it("reads a token inside a generic helper", () => {
    const provide = <T>(c: Container, token: InjectionToken<T>, value: T): T => {
      c.register({ provide: token, useValue: value });
      return c.get(token);
    };
    const c = createContainer();

    const url = provide(c, API_URL, "https://x");
    expectTypeOf(url).toEqualTypeOf<string>();
    expect(url).toBe("https://x");
  });

  it("types a token without a type argument as InjectionToken<unknown>", () => {
    const token = createInjectionToken("a");
    expectTypeOf(token).toEqualTypeOf<InjectionToken<unknown>>();

    const c = createContainer();
    c.register({ provide: token, useValue: 1 });
    expectTypeOf(c.get(token)).toEqualTypeOf<unknown>();
    expect(c.get(token)).toBe(1);
  });

  it("infers the token type from the declared variable", () => {
    const token: InjectionToken<string> = createInjectionToken("a");
    const c = createContainer();
    c.register({ provide: token, useValue: "value" });

    expectTypeOf(c.get(token)).toEqualTypeOf<string>();
    expect(c.get(token)).toBe("value");
  });

  it("allows reassigning a `let` token", () => {
    let token = createInjectionToken("a");
    const first = token;
    token = createInjectionToken("b");

    expectTypeOf(token).toEqualTypeOf<InjectionToken<unknown>>();
    expect(token).not.toBe(first);
    expect(token.description).toBe("b");
  });

  it("types a config class registration", () => {
    const c = createContainer();
    c.register(Config);

    expectTypeOf(c.get(Config)).toEqualTypeOf<Config>();
    expect(c.get(Config).retries).toBe(3);
  });
});
