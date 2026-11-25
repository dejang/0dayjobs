import type { Notice, NoticeKind } from './notice.js';

/** The names that fill a message: the provider it is about, and the other one. */
export interface ProviderNames {
  provider: string;
  other: string;
}

export interface LogInTemplates {
  title: string;
  help: string;
  continueWith: string;
  opening: string;
  lastUsed: string;
  /** Used when the failing provider is not known. */
  unknownProvider: string;
  notices: Record<NoticeKind, string>;
}

/** Every word on the log in screen. */
export class LogInCopy {
  readonly title: string;
  readonly help: string;

  constructor(private readonly templates: LogInTemplates, product: string) {
    this.title = fill(templates.title, { product });
    this.help = templates.help;
  }

  continueWith(provider: string): string {
    return fill(this.templates.continueWith, { provider });
  }

  opening(provider: string): string {
    return fill(this.templates.opening, { provider });
  }

  lastUsed(provider: string): string {
    return fill(this.templates.lastUsed, { provider });
  }

  notice(notice: Notice, names: ProviderNames | null): string {
    const template = this.templates.notices[notice.kind];
    if (names !== null) return fill(template, { ...names });
    return template.includes('{') ? this.templates.unknownProvider : template;
  }
}

export class LogInCopyBuilder {
  #product = 'Job Finder';
  #templates: LogInTemplates = {
    title: 'Log in to {product}',
    help: 'Your first log in creates your account.',
    continueWith: 'Continue with {provider}',
    opening: 'Opening {provider}…',
    lastUsed: 'You last used {provider} on this device.',
    unknownProvider: 'Log in did not finish. Try again, or choose another option.',
    notices: {
      cancelled: 'Log in was cancelled. Choose an option to try again.',
      failed: 'Log in with {provider} did not finish. Try again, or continue with {other}.',
      unverified: '{provider} did not confirm your email address. Continue with {other} instead.',
      ended: 'Your session ended. Log in to continue.',
    },
  };

  productName(name: string): this {
    this.#product = name;
    return this;
  }

  templates(templates: Partial<LogInTemplates>): this {
    this.#templates = { ...this.#templates, ...templates };
    return this;
  }

  build(): LogInCopy {
    return new LogInCopy(this.#templates, this.#product);
  }
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);
}
