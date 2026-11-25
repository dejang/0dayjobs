// Removes everything this package produces. node_modules is left alone — pnpm owns that.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

for (const target of ['dist', 'playground/dist', 'node_modules/.cache']) {
  const abs = path.join(root, target);
  if (!fs.existsSync(abs)) continue;
  fs.rmSync(abs, { recursive: true, force: true });
  console.log('removed ' + target + '/');
}
