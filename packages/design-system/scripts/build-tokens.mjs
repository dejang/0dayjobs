// tokens/tokens.json → CSS custom properties, one block per theme, type classes and @font-face rules.
import fs from 'node:fs';

export function tokensToCss(tokens, fontBase = './fonts/') {
  const themes = tokens.color.themes.map((t) => t.id);
  const first = themes[0];
  const val = (v) => (typeof v === 'string' && v.startsWith('{') ? `var(--${v.slice(1, -1)})` : v);
  const blocks = Object.fromEntries(themes.map((t) => [t, []]));
  for (const fam of ['color', 'shadow']) {
    for (const tok of tokens[fam]?.tokens ?? []) {
      if (typeof tok.value === 'string') blocks[first].push(`  --${tok.name}: ${val(tok.value)};`);
      else for (const t of themes) blocks[t].push(`  --${tok.name}: ${val(tok.value[t] ?? tok.value[first])};`);
    }
  }
  const out = [`:root, [data-theme="${first}"] {\n${blocks[first].join('\n')}\n}`];
  for (const t of themes.slice(1)) out.push(`[data-theme="${t}"] {\n${blocks[t].join('\n')}\n}`);
  const root = [];
  for (const [fam, body] of Object.entries(tokens)) {
    if (['color', 'shadow', 'type', 'name', 'version'].includes(fam) || !body?.tokens) continue;
    for (const tok of body.tokens) root.push(`  --${tok.name}: ${tok.value};`);
  }
  for (const [k, stack] of Object.entries(tokens.type.families)) root.push(`  --font-${k}: ${stack};`);
  out.push(`:root {\n${root.join('\n')}\n}`);
  for (const g of tokens.type.groups) {
    for (const s of g.styles) {
      const p = [`font-family: var(--font-${s.family ?? g.family})`, `font-size: ${s.fontSize}`, `line-height: ${s.lineHeight}`, `font-weight: ${s.fontWeight}`];
      if (s.letterSpacing) p.push(`letter-spacing: ${s.letterSpacing}`);
      out.push(`.${s.name} { ${p.join('; ')}; }`);
    }
  }
  for (const f of tokens.type.fonts) {
    const file = f.file.replace(/^fonts\//, '');
    out.push(
      `@font-face { font-family: "${f.family}"; src: url("${fontBase}${file}") format("woff2"); font-weight: ${f.weight}; font-style: ${f.style ?? 'normal'}; font-display: swap;${f.unicodeRange ? ` unicode-range: ${f.unicodeRange};` : ''} }`,
    );
  }
  return `/* Pane — generated from tokens.json */\n${out.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const tokens = JSON.parse(fs.readFileSync(new URL('../tokens/tokens.json', import.meta.url)));
  process.stdout.write(tokensToCss(tokens, process.argv[2] ?? './fonts/'));
}
