import { createServer, type Plugin, type PluginOption, type ResolvedConfig, type ViteDevServer } from 'vite';

export interface PrerenderOptions {
  /** The page to fill, as an address under the root. */
  page: string;
  /** The module that draws it: its default export returns the HTML. */
  module: string;
  /** The element that receives the HTML, exactly as the page has it. */
  slot: string;
  /** What the module needs in order to load. */
  plugins: PluginOption[];
}

interface Drawing {
  default: () => string;
}

/** Puts a page's first render into its HTML, so it can be read before its code runs, or without it. */
export function prerender({ page, module, slot, plugins }: PrerenderOptions): Plugin {
  const configs: ResolvedConfig[] = [];
  const servers: ViteDevServer[] = [];

  async function draw(): Promise<string> {
    const running = servers[0];
    if (running) return render(running);
    const server = await createServer({
      root: configs[0]?.root,
      configFile: false,
      logLevel: 'error',
      appType: 'custom',
      publicDir: false,
      plugins,
      // The drawing is app code, so '@/' means its src/ here too: this server reads no config file.
      resolve: { alias: { '@': configs[0]?.root ?? process.cwd() } },
      server: { middlewareMode: true, ws: false, watch: null },
      optimizeDeps: { noDiscovery: true },
    });
    try {
      return await render(server);
    } finally {
      await server.close();
    }
  }

  async function render(server: ViteDevServer): Promise<string> {
    return ((await server.ssrLoadModule(module)) as Drawing).default();
  }

  return {
    name: 'prerender',
    configResolved: (config) => void configs.push(config),
    configureServer: (server) => void servers.push(server),
    transformIndexHtml: async (html, { path }) => {
      if (path !== page) return html;
      const [before, after, ...rest] = html.split(slot);
      if (before === undefined || after === undefined || rest.length > 0) throw new Error(`${page} must have ${slot} once.`);
      const close = slot.indexOf('></') + 1;
      return before + slot.slice(0, close) + (await draw()) + slot.slice(close) + after;
    },
  };
}
