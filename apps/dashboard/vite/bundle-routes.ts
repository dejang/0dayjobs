import type { Connect, Plugin } from 'vite';
import { pageFor, type Bundle } from './bundles.js';

/** Opens every bundle at its address, in the dev server and in preview. */
export function bundleRoutes(bundles: readonly Bundle[]): Plugin {
  const route: Connect.NextHandleFunction = (request, _response, next) => {
    request.url = pageFor(request.url ?? '', bundles) ?? request.url;
    next();
  };
  return {
    name: 'bundle-routes',
    configureServer: ({ middlewares }) => void middlewares.use(route),
    configurePreviewServer: ({ middlewares }) => void middlewares.use(route),
  };
}
