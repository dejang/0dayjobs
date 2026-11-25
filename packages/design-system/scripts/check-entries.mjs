// Asserts dist/ is honest, after any change to src/ or package.json "exports". Run after build, and in CI.
//
//   pnpm check:entries
//
// The public API is `dist/<layer>/<file>.js` behind a wildcard per layer, so a stale or stray file in
// dist/ is a published file nobody asked for. tsc never deletes, which makes this worth checking.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (...p) => path.join(root, ...p);
const has = (...p) => fs.existsSync(rel(...p));
const LAYERS = ['atoms', 'molecules', 'organisms', 'templates'];
const named = { provider: 'provider/PaneProvider', platform: 'provider/platform' };

let failed = 0;
const fail = (msg) => {
  console.error('  ✗ ' + msg);
  failed++;
};

const jsFiles = (dir) =>
  has(dir)
    ? fs
        .readdirSync(rel(dir), { recursive: true })
        .filter((f) => String(f).endsWith('.js'))
        .map((f) => path.join(dir, f.toString()))
    : [];
const emitted = jsFiles('dist');

// 1. Every emitted module has types and a source map next to it.
for (const file of emitted) {
  const base = file.replace(/\.js$/, '');
  for (const ext of ['.d.ts', '.js.map']) {
    if (!has(base + ext)) fail(`${file} has no ${ext} — check tsconfig.build.json`);
  }
}

// 2. Every emitted module came from a file in src/: tsc does not clean dist/, so a component that was
//    renamed or deleted would still be published through the wildcard.
for (const file of emitted) {
  const tsx = file.replace(/^dist/, 'src').replace(/\.js$/, '');
  if (!has(tsx + '.tsx') && !has(tsx + '.ts')) fail(`${file} has no src/ counterpart — stale output, run a clean build`);
}

// 2b. And the reverse: every component in src/ was built. A file that fails to compile would otherwise
//     silently disappear from the published surface.
for (const layer of LAYERS)
  for (const f of fs.readdirSync(rel('src', layer))) {
    if (!f.endsWith('.tsx')) continue;
    if (!has('dist', layer, f.replace(/\.tsx$/, '.js'))) fail(`src/${layer}/${f} was not built into dist/${layer}/ — tsc skipped or failed on it`);
  }

// 3. Every public subpath resolves through the exports map, to a file that exists. Node lets a package
//    with "exports" import itself by name, so this uses the real resolver rather than a copy of its
//    rules. Note import.meta.resolve only applies the patterns — it never stats the target — so check
//    the file too, or a wildcard happily "resolves" a component that was never built.
const specifiers = [...LAYERS.flatMap((l) => jsFiles('dist/' + l).map((f) => `pane-ui/${l}/${path.basename(f, '.js')}`)), ...Object.keys(named).map((k) => 'pane-ui/' + k)];
for (const specifier of specifiers) {
  let url;
  try {
    url = import.meta.resolve(specifier);
  } catch (e) {
    fail(`${specifier} does not resolve (${e.code || e.message}) — check package.json "exports"`);
    continue;
  }
  if (!fs.existsSync(fileURLToPath(url))) fail(`${specifier} resolves to ${path.relative(root, fileURLToPath(url))}, which does not exist`);
}

// 3b. And nothing else is reachable: no barrel at the root, no internals, no traversal.
for (const specifier of ['pane-ui', 'pane-ui/cx', 'pane-ui/internal/icons', 'pane-ui/package.json/../dist']) {
  try {
    import.meta.resolve(specifier);
    fail(`${specifier} is reachable but should not be — it is internal wiring, not API`);
  } catch {
    /* expected: ERR_PACKAGE_PATH_NOT_EXPORTED */
  }
}

// 4. TypeScript resolves every public subpath to its declarations. Nothing else walks the individual
//    paths: the exports map is wildcards, so a wrong pattern is a silent typo until an app fails to build.
const checkDir = rel('node_modules', '.cache', 'pane-entries');
fs.mkdirSync(checkDir, { recursive: true });
const fixture = specifiers.map((s, i) => `import * as e${i} from '${s}';\nexport const v${i} = e${i};`).join('\n');
const fixtureFile = path.join(checkDir, 'index.ts');
fs.writeFileSync(fixtureFile, fixture + '\n');
try {
  execSync(`pnpm exec tsc --ignoreConfig --noEmit --strict --skipLibCheck --module nodenext --target es2022 ${fixtureFile}`, { cwd: root, stdio: 'pipe' });
} catch (e) {
  fail('tsc could not resolve every entry:\n' + String(e.stdout || e.message).trim());
}

if (failed) {
  console.error(`\ncheck:entries — ${failed} problem${failed === 1 ? '' : 's'}`);
  process.exit(1);
}
console.log(`check:entries — ${specifiers.length} entry points resolve at runtime and in tsc, with types and maps, and dist/ holds nothing stale`);
