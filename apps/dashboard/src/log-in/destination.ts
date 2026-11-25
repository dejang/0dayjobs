/** Reads where to go after log in, and accepts only paths inside the app. */
export class Destination {
  constructor(
    private readonly origin: string,
    private readonly param: string,
    private readonly startPage: string,
    private readonly logInPaths: readonly string[],
  ) {}

  from(search: string): string {
    const asked = new URLSearchParams(search).get(this.param);
    if (!asked?.startsWith('/') || !URL.canParse(asked, this.origin)) return this.startPage;
    const url = new URL(asked, this.origin);
    const path = url.pathname + url.search + url.hash;
    // "/.//other.site" stays on this origin but reads as another site when used as a link.
    if (url.origin !== this.origin || path.startsWith('//')) return this.startPage;
    if (this.logInPaths.includes(url.pathname.replace(/\/+$/, ''))) return this.startPage;
    return path;
  }
}

export class DestinationBuilder {
  #origin = '';
  #param = 'to';
  #startPage = '/';
  #logInPaths: readonly string[] = ['/log-in', '/log-in.html'];

  origin(origin: string): this {
    this.#origin = origin;
    return this;
  }

  param(param: string): this {
    this.#param = param;
    return this;
  }

  startPage(path: string): this {
    this.#startPage = path;
    return this;
  }

  logInPaths(paths: readonly string[]): this {
    this.#logInPaths = paths;
    return this;
  }

  build(): Destination {
    return new Destination(this.#origin, this.#param, this.#startPage, this.#logInPaths);
  }
}
