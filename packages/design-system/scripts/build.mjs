// Builds pane-ui with the TypeScript compiler: dist/ mirrors src/ one file at a time
// (js + .d.ts + maps), plus dist/styles.css, dist/tokens.css and dist/fonts/.
// The public import path is the file path: src/atoms/button.tsx → pane-ui/atoms/button.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tokensToCss } from './build-tokens.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = (...p) => path.join(root, ...p);

// 1. Tokens → CSS. The copy in src/styles keeps the source tree complete and is imported directly by
//    the playground, so its font URLs are relative to src/styles/; the dist copy is relative to dist/.
const tokens = JSON.parse(fs.readFileSync(r('tokens', 'tokens.json'), 'utf8'));
fs.writeFileSync(r('src', 'styles', 'tokens.css'), tokensToCss(tokens, '../fonts/'));
const tokensCss = tokensToCss(tokens, './fonts/');

// 2. TypeScript → dist/. tsc does not clean up, so remove the old output first: a leftover file from a
//    renamed component would still be published (the exports map has wildcards).
fs.rmSync(r('dist'), { recursive: true, force: true });
execSync('pnpm exec tsc -p tsconfig.build.json', { cwd: root, stdio: 'inherit' });

// 3. Styles and fonts.
const components = fs.readFileSync(r('src', 'styles', 'components.css'), 'utf8');
fs.writeFileSync(r('dist', 'tokens.css'), tokensCss);
fs.writeFileSync(r('dist', 'styles.css'), tokensCss + '\n' + components);
fs.mkdirSync(r('dist', 'fonts'), { recursive: true });
for (const f of fs.readdirSync(r('fonts'))) fs.copyFileSync(r('fonts', f), r('dist', 'fonts', f));

const built = fs.readdirSync(r('dist'), { recursive: true }).filter((f) => f.endsWith('.js')).length;
console.log(`built ${built} modules into dist/ (esm + types + maps), plus styles.css, tokens.css, fonts/`);
