/** One independently built part of the app: its folder under src/ and dist/, and where it opens. */
export interface Bundle {
  name: string;
  path: string;
}

/** The app's bundles, in build order. */
export class BundlesBuilder {
  #bundles: readonly Bundle[] = [
    { name: 'log-in', path: '/log-in' },
    { name: 'dashboard', path: '/' },
  ];

  bundles(bundles: readonly Bundle[]): this {
    this.#bundles = bundles;
    return this;
  }

  build(): readonly Bundle[] {
    return this.#bundles;
  }
}

/** The file that answers an address, or null when the address is not a bundle's page. */
export function pageFor(url: string, bundles: readonly Bundle[]): string | null {
  const [pathname = '', ...query] = url.split('?');
  const bundle = bundles.find((candidate) => trimEnd(candidate.path) === trimEnd(pathname));
  return bundle ? ['/' + bundle.name + '/index.html', ...query].join('?') : null;
}

function trimEnd(path: string): string {
  return path.replace(/\/+$/, '');
}
