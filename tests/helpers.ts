import { createInjectionToken, inject } from "../src";

/** A leaf service with observable side effects, for asserting construction. */
export class Logger {
  public readonly logs: string[] = [];
  log(message: string): void {
    this.logs.push(message);
  }
}

/** A plain value object used as a class provider. */
export class Config {
  readonly retries = 3;
  readonly baseUrl = "https://api.example.com";
}

/** Depends on {@link Logger} through a field initializer — the constructor path. */
export class UserService {
  private logger = inject(Logger);
  greet(name: string): string {
    this.logger.log(`hello, ${name}`);
    return `hello, ${name}`;
  }
}

/** Two-level dependency: needs both a leaf and another service. */
export class ReportService {
  private users = inject(UserService);
  private config = inject(Config);
  build(name: string): string {
    return `${this.users.greet(name)} @ ${this.config.baseUrl}`;
  }
}

export const API_URL = createInjectionToken<string>("API_URL");
export const CONFIG = createInjectionToken<{ retries: number }>("CONFIG");
export const HOOKS = createInjectionToken<string>("HOOKS");
export const NUMBERS = createInjectionToken<number>("NUMBERS");

/** A class hierarchy, to pin down multi + class-name token behavior. */
export class Middleware {
  name(): string {
    return this.constructor.name;
  }
}
export class Cors extends Middleware {}
export class Auth extends Middleware {}
