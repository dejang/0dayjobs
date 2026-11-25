import type { ProviderId } from '../shared/provider-id.js';
import googleMark from './assets/google-g.svg';
import linkedInMark from './assets/linkedin-in-blue.png';
import linkedInMarkOnDark from './assets/linkedin-in-white.png';

export interface Provider {
  id: ProviderId;
  name: string;
  /** Where log in starts: a full URL or a path on this site. */
  url: string;
  /** The official logo, for light and for dark buttons. */
  mark: { light: string; dark: string };
}

/** The log in options, in the order they are shown. */
export class ProvidersBuilder {
  #names: Record<ProviderId, string> = { linkedin: 'LinkedIn', google: 'Google' };
  #marks: Record<ProviderId, Provider['mark']> = {
    linkedin: { light: linkedInMark, dark: linkedInMarkOnDark },
    google: { light: googleMark, dark: googleMark },
  };
  #order: readonly ProviderId[] = ['linkedin', 'google'];
  #urls: Record<ProviderId, string> = { linkedin: '/auth/linkedin', google: '/auth/google' };

  urls(urls: Record<ProviderId, string>): this {
    this.#urls = urls;
    return this;
  }

  order(order: readonly ProviderId[]): this {
    this.#order = order;
    return this;
  }

  build(): Provider[] {
    return this.#order.map((id) => ({ id, name: this.#names[id], url: this.#urls[id], mark: this.#marks[id] }));
  }
}
