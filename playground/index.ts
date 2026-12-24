import {
  type Container,
  ProvidersNotRegisteredError,
  type TypedContainer,
  assertTokensRegistered,
  createContainer,
  createInjectionToken,
  inject,
  provideExisting,
  provideFactory,
  provideValue,
} from "../src";

/* A runnable tour of the container. Run it with:
 *
 *   npm run playground
 *   npm run playground:watch
 */

const line = (title: string) =>
  console.log(`\n── ${title} ${"─".repeat(Math.max(0, 44 - title.length))}`);

/* 1. Classes as providers, with constructor injection ─────────────────── */
line("class providers");

class Logger {
  log(message: string) {
    console.log(`  [log] ${message}`);
  }
}

class UserService {
  private logger = inject(Logger);
  greet(name: string) {
    this.logger.log(`hello, ${name}`);
    return name;
  }
}

const app = createContainer();
// Registration order does not matter — UserService is listed before its dependency.
app.register(UserService, Logger);
app.get(UserService).greet("world");

/* 2. Tokens for things that are not classes ───────────────────────────── */
line("injection tokens");

interface AppConfig {
  apiUrl: string;
  retries: number;
}
const CONFIG = createInjectionToken<AppConfig>("CONFIG");

app.register({
  provide: CONFIG,
  useValue: { apiUrl: "https://api.example.com", retries: 3 },
});
console.log("  config.retries =", app.get(CONFIG).retries); // typed as number, no generic needed

/* 3. Factories, choosing a dependency at build time ───────────────────── */
line("useCreate factory");

class BrowserStorage {
  readonly kind = "browser";
}
class MemoryStorage {
  readonly kind = "memory";
}
const STORAGE = createInjectionToken<{ kind: string }>("STORAGE");
const IS_SERVER = createInjectionToken<boolean>("IS_SERVER");

app.register(
  { provide: IS_SERVER, useValue: true },
  BrowserStorage,
  MemoryStorage,
  {
    provide: STORAGE,
    useCreate: () =>
      inject(IS_SERVER) ? inject(MemoryStorage) : inject(BrowserStorage),
  }
);
console.log("  active storage =", app.get(STORAGE).kind);

/* 4. Multi-providers ──────────────────────────────────────────────────── */
line("multi providers");

const HOOKS = createInjectionToken<string>("HOOKS");
app.register(
  { provide: HOOKS, useValue: "audit", multi: true },
  { provide: HOOKS, useValue: "metrics", multi: true }
);
console.log("  hooks =", app.get(HOOKS, { multi: true }));

/* 5. Deferred registration — order really does not matter ─────────────── */
line("deferred registration");

class Db {
  rows() {
    return [1, 2, 3];
  }
}
class Repo {
  private db = inject(Db);
  count() {
    return this.db.rows().length;
  }
}

const late = createContainer();
late.register(Repo); // Db missing — parked, not thrown
console.log("  before Db:", late.get(Repo)); // undefined
late.register(Db); // re-runs Repo automatically
console.log("  after Db: count =", late.get(Repo)?.count());

/* 6. Nested containers: per-request scope and test overrides ──────────── */
line("nested containers");

const root = createContainer();
root.register(
  { provide: CONFIG, useValue: { apiUrl: "https://prod", retries: 5 } },
  Logger
);

function handleRequest(id: string): void {
  const scope = createContainer(root);
  scope.register({ provide: "REQ_ID", useValue: id });
  try {
    // Logger is inherited; REQ_ID is request-local.
    scope
      .get(Logger)
      .log(
        `serving ${scope.get<string>("REQ_ID")} against ${
          scope.get(CONFIG).apiUrl
        }`
      );
  } finally {
    scope.destroy();
  }
}
handleRequest("req-1");
handleRequest("req-2");

/* 7. Swap a real service for a fake in a child scope ──────────────────── */
line("test override");

class Mailer {
  send() {
    return "real email";
  }
}
root.register(Mailer);

const underTest = createContainer(root);
underTest.register({ provide: Mailer, useValue: { send: () => "fake email" } });
console.log("  prod   :", root.get(Mailer).send());
console.log("  test   :", underTest.get(Mailer).send());

/* 8. Group registrations as a module ──────────────────────────────────── */
line("module grouping");

const AUTH = createInjectionToken<{ login: () => string }>("AUTH");
function registerAuthModule(c: Container): void {
  class TokenIssuer {
    issue() {
      return "jwt-123";
    }
  }
  c.register(TokenIssuer, {
    provide: AUTH,
    useCreate: () => {
      const issuer = inject(TokenIssuer);
      return { login: () => `logged in with ${issuer.issue()}` };
    },
  });
}
registerAuthModule(app);
console.log(" ", app.get(AUTH).login());

/* 9. Lifecycle events ─────────────────────────────────────────────────── */
line("subscribe / destroy");

const observed = createContainer();
const unsubscribe = observed.subscribe((event) => {
  if (event.type === "provider-registered") {
    console.log("  registered:", event.token.toString());
  } else {
    console.log("  container destroyed");
  }
});
observed.register(Logger);
unsubscribe();
observed.destroy();

/* 10. Typed containers: a chain remembers its keys ───────────────────── */
line("chained registration");

const typed = createContainer()
  .register(Logger)
  .register({
    provide: CONFIG,
    useValue: { apiUrl: "https://typed", retries: 2 },
  })
  .register(Repo, Db);

typed.get(Logger).log(`config.apiUrl = ${typed.get(CONFIG).apiUrl}`);
console.log("  repo count =", typed.get(Repo).count());
// @ts-expect-error Mailer was never registered in this chain
console.log("  unregistered Mailer =", typed.get(Mailer));

/* 11. A typed child, and a function that requires keys ───────────────── */
line("typed child and parameters");

function describeService(
  c: TypedContainer<typeof Logger | typeof CONFIG>
): void {
  c.get(Logger).log(`retries = ${c.get(CONFIG).retries}`);
}

const tenant = createContainer(typed).register(Mailer);
describeService(tenant);
console.log("  inherited repo count =", tenant.get(Repo).count());
console.log("  own mailer           =", tenant.get(Mailer).send());

/* 12. Statement style stays unchecked, next to the typed one ─────────── */
line("statement vs typed");

const plain = createContainer();
plain.register(Logger);
console.log("  plain get(Mailer)   =", plain.get(Mailer));

const widened: Container = typed;
console.log("  widened get(Mailer) =", widened.get(Mailer));
console.log("  same object         =", widened === typed);

/* 13. Typed provider helpers ─────────────────────────────────────────── */
line("provide helpers");

const PORT = createInjectionToken<number>("PORT");
const ORIGIN = createInjectionToken<string>("ORIGIN");
const APP_LOGGER = createInjectionToken<Logger>("APP_LOGGER");

const helped = createContainer().register(
  Logger,
  provideValue(PORT, 8080),
  provideFactory(ORIGIN, () => `http://localhost:${inject(PORT)}`),
  provideExisting(APP_LOGGER, Logger),
  provideValue(HOOKS, "audit", { multi: true }),
  provideValue(HOOKS, "tracing", { multi: true })
);

helped.get(APP_LOGGER).log(`listening on ${helped.get(ORIGIN)}`);
console.log(
  "  alias is the same Logger =",
  helped.get(APP_LOGGER) === helped.get(Logger)
);
console.log("  hooks =", helped.get(HOOKS, { multi: true }));

// @ts-expect-error PORT holds a number, not a string
const wrongPort = provideValue(PORT, "8080");
console.log("  rejected at compile time, useValue =", wrongPort.useValue);

/* 14. Check providers at startup ─────────────────────────────────────── */
line("assertTokensRegistered");

assertTokensRegistered(helped, [Logger, PORT, ORIGIN, APP_LOGGER, HOOKS]);
console.log("  all required providers are registered");

try {
  assertTokensRegistered(helped, [Logger, CONFIG, Mailer, "REQ_ID"]);
} catch (error) {
  if (error instanceof ProvidersNotRegisteredError) {
    console.log("  tag     =", error._tag);
    console.log("  missing =", error.tokens.map(String).join(", "));
  } else {
    throw error;
  }
}

console.log("\nDone.\n");
