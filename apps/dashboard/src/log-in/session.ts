export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** The person's session with the backend. */
export class Session {
  constructor(
    private readonly url: string,
    private readonly fetcher: Fetcher,
  ) {}

  /** True while the person is logged in. */
  async isOpen(): Promise<boolean> {
    const response = await this.fetcher(this.url, { credentials: 'include' });
    return response.ok;
  }
}

export class SessionBuilder {
  #url = '/auth/session';
  #fetcher: Fetcher = (url, init) => fetch(url, init);

  url(url: string): this {
    this.#url = url;
    return this;
  }

  fetcher(fetcher: Fetcher): this {
    this.#fetcher = fetcher;
    return this;
  }

  build(): Session {
    return new Session(this.#url, this.#fetcher);
  }
}
