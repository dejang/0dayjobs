import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

interface WebManifest {
  /** Each `src` is a file beside the manifest. */
  icons: Array<{ src: string }>;
}

type VersionHash = (content: string | Buffer) => string;

const defaultVersion: VersionHash = (content) => createHash('sha256').update(content).digest('hex').slice(0, 8);

/**
 * Links the web app manifest from every page. A build puts the manifest and its icons into the bundle,
 * under names that change with their content, so a cache never holds an old one.
 */
export function webManifest(file: string, version: VersionHash = defaultVersion): Plugin {
  const pages: ResolvedConfig[] = [];
  return {
    name: 'web-manifest',
    configResolved: (config) => void pages.push(config),
    buildStart() {
      if (pages[0]?.command !== 'build') return;
      const { manifest, icons } = publish(file, version);
      for (const { name, source } of [manifest, ...icons]) {
        this.emitFile({ type: 'asset', fileName: path.posix.join(pages[0].build.assetsDir, name), source });
      }
    },
    // After Vite's own pass over the page, which would look for the link's target in the source.
    transformIndexHtml: {
      order: 'post',
      handler: () => pages.slice(0, 1).map((config) => ({ tag: 'link', attrs: { rel: 'manifest', href: address(file, config, version) }, injectTo: 'head' as const })),
    },
  };
}

function address(file: string, config: ResolvedConfig, version: VersionHash): string {
  const published = path.posix.join(config.build.assetsDir, publish(file, version).manifest.name);
  return config.base + (config.command === 'build' ? published : path.relative(config.root, file).split(path.sep).join('/'));
}

function publish(file: string, version: VersionHash): { manifest: { name: string; source: string }; icons: Array<{ name: string; source: Buffer }> } {
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8')) as WebManifest;
  const icons = manifest.icons.map(({ src }) => {
    const source = fs.readFileSync(path.join(path.dirname(file), src));
    return { name: versioned(src, version(source)), source };
  });
  const versionedIcons = manifest.icons.map((icon, index) => Object.assign({}, icon, { src: icons[index]?.name }));
  const text = JSON.stringify({ ...manifest, icons: versionedIcons });
  return { manifest: { name: versioned(path.basename(file), version(text)), source: text }, icons };
}

function versioned(name: string, version: string): string {
  const { name: stem, ext } = path.parse(name);
  return `${stem}-${version}${ext}`;
}
