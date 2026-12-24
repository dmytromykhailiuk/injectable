import { describe, expect, expectTypeOf, it } from "vitest";
import {
  type TypedContainer,
  createContainer,
  createInjectionToken,
  inject,
  provideExisting,
  provideFactory,
  provideValue,
} from "../src";
import { API_URL, Config, HOOKS, Logger, NUMBERS, UserService } from "./helpers";

const ALIAS = createInjectionToken<Logger>("ALIAS");

describe("provide helpers build provider objects", () => {
  it("accept a token, a class and a string key", () => {
    const factory = () => "https://x";
    const logger = new Logger();

    expect(provideValue(API_URL, "https://x")).toStrictEqual({
      provide: API_URL,
      useValue: "https://x",
    });
    expect(provideValue(Logger, logger)).toStrictEqual({ provide: Logger, useValue: logger });
    expect(provideValue("NAME", 1)).toStrictEqual({ provide: "NAME", useValue: 1 });
    expect(provideFactory(API_URL, factory)).toStrictEqual({
      provide: API_URL,
      useCreate: factory,
    });
    expect(provideFactory(Logger, Logger)).toStrictEqual({ provide: Logger, useCreate: Logger });
    expect(provideFactory("NAME", factory)).toStrictEqual({ provide: "NAME", useCreate: factory });
    expect(provideExisting(ALIAS, Logger)).toStrictEqual({ provide: ALIAS, useExisting: Logger });
    expect(provideExisting(UserService, "USERS")).toStrictEqual({
      provide: UserService,
      useExisting: "USERS",
    });
    expect(provideExisting("NAME", API_URL)).toStrictEqual({
      provide: "NAME",
      useExisting: API_URL,
    });
  });

  it("omit multi unless it is passed", () => {
    expect(provideValue(API_URL, "x")).not.toHaveProperty("multi");
    expect(provideFactory(API_URL, () => "x")).not.toHaveProperty("multi");
    expect(provideExisting(ALIAS, Logger)).not.toHaveProperty("multi");

    expect(provideValue(API_URL, "x", { multi: true }).multi).toBe(true);
    expect(provideFactory(API_URL, () => "x", { multi: true }).multi).toBe(true);
    expect(provideExisting(ALIAS, Logger, { multi: true }).multi).toBe(true);
  });

  it("keep the type of the key", () => {
    expectTypeOf(provideValue(API_URL, "x").provide).toEqualTypeOf<typeof API_URL>();
    expectTypeOf(provideFactory("NAME", () => 1).provide).toEqualTypeOf<"NAME">();
    expectTypeOf(provideExisting(Logger, "OTHER").provide).toEqualTypeOf<typeof Logger>();
  });
});

describe("provide helpers at runtime", () => {
  it("register values, factories and aliases under every kind of key", () => {
    const logger = new Logger();
    const c = createContainer().register(
      provideValue(Logger, logger),
      provideValue("NAME", "app"),
      provideFactory(Config, Config),
      provideFactory(API_URL, () => `https://${inject<string>("NAME")}`),
      provideExisting(ALIAS, Logger),
      provideExisting("URL", API_URL),
    );

    expect(c.get(Logger)).toBe(logger);
    expect(c.get(ALIAS)).toBe(logger);
    expect(c.get(Config)).toBeInstanceOf(Config);
    expect(c.get(API_URL)).toBe("https://app");
    expect(c.get<string>("URL")).toBe("https://app");
  });

  it("collect multi values into an array for all three helpers", () => {
    const c = createContainer().register(
      provideValue("SOURCE", "aliased"),
      provideValue(HOOKS, "value", { multi: true }),
      provideFactory(HOOKS, () => "factory", { multi: true }),
      provideExisting(HOOKS, "SOURCE", { multi: true }),
    );

    expect(c.get(HOOKS, { multi: true })).toEqual(["value", "factory", "aliased"]);
  });

  it("build a factory that depends on inject()", () => {
    const c = createContainer().register(
      provideValue("NAME", "app"),
      provideFactory(API_URL, (name: string = inject<string>("NAME")) => `/${name}`),
    );

    expect(c.get(API_URL)).toBe("/app");
  });

  it("defer a factory until its dependency is registered", () => {
    const c = createContainer();
    c.register(provideFactory(API_URL, () => `${inject<string>("BASE")}/api`));
    expect(c.get(API_URL)).toBeUndefined();

    c.register(provideValue("BASE", "https://x"));
    expect(c.get(API_URL)).toBe("https://x/api");
  });

  it("defer an alias until its target is registered and reuse the instance", () => {
    const c = createContainer().register(provideExisting(ALIAS, Logger), Logger);

    expect(c.get(Logger)).toBeInstanceOf(Logger);
    expect(c.get(ALIAS)).toBe(c.get(Logger));
  });

  it("work with a register() call on its own line", () => {
    const c = createContainer();
    c.register(provideValue(API_URL, "x"));

    expectTypeOf(c.get(API_URL)).toEqualTypeOf<string>();
    expect(c.get(API_URL)).toBe("x");
  });
});

describe("provide helpers with a typed container", () => {
  const build = () =>
    createContainer().register(
      provideValue(API_URL, "x"),
      provideFactory("NAME", () => 1),
      provideExisting(ALIAS, Logger),
      Logger,
    );

  it("registers exactly the four keys", () => {
    const c = build();

    expectTypeOf(c).toEqualTypeOf<
      TypedContainer<typeof API_URL | "NAME" | typeof ALIAS | typeof Logger>
    >();
    expectTypeOf(c.get(API_URL)).toEqualTypeOf<string>();
    expectTypeOf(c.get<number>("NAME")).toEqualTypeOf<number>();
    expectTypeOf(c.get(ALIAS)).toEqualTypeOf<Logger>();
    expectTypeOf(c.get(Logger)).toEqualTypeOf<Logger>();
    expect(c.get(API_URL)).toBe("x");
    expect(c.get<number>("NAME")).toBe(1);
    expect(c.get(ALIAS)).toBe(c.get(Logger));
  });

  it("rejects other keys", () => {
    const c = build();

    // @ts-expect-error
    expect(c.get(NUMBERS)).toBeUndefined();
    // @ts-expect-error
    expect(c.get<string>("OTHER")).toBeUndefined();
    // @ts-expect-error
    expect(c.get(Config)).toBeUndefined();
  });
});

describe("provide helpers type checks", () => {
  it("reject mismatched values, factories, targets and unknown options", () => {
    const rejected = () => {
      // @ts-expect-error
      provideValue(NUMBERS, "text");
      // @ts-expect-error
      provideValue(Logger, new Config());
      // @ts-expect-error
      provideFactory(NUMBERS, () => "text");
      // @ts-expect-error
      provideFactory(Logger, () => new Config());
      // @ts-expect-error
      provideFactory(Logger, Config);
      // @ts-expect-error
      provideExisting(NUMBERS, API_URL);
      // @ts-expect-error
      provideExisting(Logger, Config);
      // @ts-expect-error
      provideValue(API_URL, "x", { mutli: true });
      // @ts-expect-error
      provideFactory(API_URL, () => "x", { mutli: true });
      // @ts-expect-error
      provideExisting(ALIAS, Logger, { mutli: true });
    };

    expect(rejected).not.toThrow();
  });
});
