import { isProviderId, type ProviderId } from './provider-id.js';

/**
 * The provider that last logged someone in on this device. An attempt counts only once a session
 * proves it worked. Without storage there is simply no hint.
 */
export class LastProvider {
  constructor(
    private readonly storage: () => Storage,
    private readonly keys: { used: string; attempt: string },
  ) {}

  read(): ProviderId | null {
    return this.get(this.keys.used);
  }

  /** The person left for this provider. */
  begin(provider: ProviderId): void {
    this.change((storage) => storage.setItem(this.keys.attempt, provider));
  }

  /** There is a session, so the attempt worked. */
  confirm(): void {
    const provider = this.get(this.keys.attempt);
    if (provider !== null) this.change((storage) => storage.setItem(this.keys.used, provider));
    this.abandon();
  }

  /** The attempt did not log anyone in. */
  abandon(): void {
    this.change((storage) => storage.removeItem(this.keys.attempt));
  }

  private get(key: string): ProviderId | null {
    try {
      const value = this.storage().getItem(key);
      return isProviderId(value) ? value : null;
    } catch {
      return null;
    }
  }

  private change(write: (storage: Storage) => void): void {
    try {
      write(this.storage());
    } catch {
      // Storage is blocked or full.
    }
  }
}

export class LastProviderBuilder {
  #storage = () => window.localStorage;
  #keys = { used: 'log-in.last-provider', attempt: 'log-in.attempt' };

  storage(storage: () => Storage): this {
    this.#storage = storage;
    return this;
  }

  keys(keys: { used: string; attempt: string }): this {
    this.#keys = keys;
    return this;
  }

  build(): LastProvider {
    return new LastProvider(this.#storage, this.#keys);
  }
}
