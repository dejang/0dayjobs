#!/usr/bin/env node
/**
 * One-command release for the 0dayjobs monorepo.
 *
 * The repo has a single version shared by everything:
 *   - Cargo.toml            [workspace.package] version, inherited by every crate
 *   - Cargo.lock            the [[package]] stanza of each workspace crate
 *   - package.json          the workspace root
 *   - packages and apps     every package.json listed in pnpm-workspace.yaml
 *
 * `pnpm release <bump>` bumps all of them, commits, tags, and pushes. Pushing the `v*` tag is what
 * triggers .github/workflows/release.yml, which verifies with CI and then deploys to Cloud Run and
 * Cloudflare.
 *
 * Examples:
 *   pnpm release patch              0.1.2 -> 0.1.3, commit, tag, push (deploys)
 *   pnpm release minor --dry-run    print the plan, change nothing
 *   pnpm release 0.3.0 --no-push    bump + commit + tag locally
 *   pnpm release prerelease         0.3.0 -> 0.3.1-rc.1
 *   pnpm release --check            report drift between manifests and the latest tag
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline/promises';

const USAGE = `
Usage: pnpm release <bump | version> [options]
       pnpm release --check

  bump            major | minor | patch | premajor | preminor | prepatch | prerelease
  version         an explicit version, with or without the leading "v" (e.g. 0.3.0)

Options:
  --check         print the version of every manifest and exit non-zero on drift
  --dry-run       show the plan and exit without touching any file
  --no-push       commit and tag locally, do not push (nothing gets deployed)
  --verify        run "pnpm run lint" before committing
  --yes, -y       skip the confirmation prompt (needed when stdin is not a TTY)
  --branch <name> branch the release must be cut from (default: main)
  --no-verify     never run lint (default; CI gates the tag push anyway)
  --no-fetch      do not contact the remote before releasing
  --allow-dirty   commit even if the working tree has unrelated changes
  --preid <id>    prerelease identifier for pre* bumps (default: rc)
  --tag-prefix <p> tag prefix (default: v)
  --help, -h      this message
`.trim();

const BUMPS = new Set(['major', 'minor', 'patch', 'premajor', 'preminor', 'prepatch', 'prerelease']);

/** Placeholders for manifests that inherit the version (`version.workspace = true`) or lack one. */
const INHERITED = 'inherited';
const MISSING = 'missing';

/* ------------------------------------------------------------------ semver -- */

const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/** @param {string} input @returns {{major:number,minor:number,patch:number,prerelease:string[]}|null} */
function parseVersion(input) {
  const match = SEMVER_RE.exec(String(input).trim().replace(/^v/, ''));
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

/** @param {ReturnType<typeof parseVersion>} version */
function formatVersion(version) {
  const pre = version.prerelease.length > 0 ? `-${version.prerelease.join('.')}` : '';
  return `${version.major}.${version.minor}.${version.patch}${pre}`;
}

function compareIdentifiers(a, b) {
  const aNumeric = /^\d+$/.test(a);
  const bNumeric = /^\d+$/.test(b);
  if (aNumeric && bNumeric) return Number(a) - Number(b);
  if (aNumeric) return -1;
  if (bNumeric) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareVersions(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] - b[key];
  }
  // A version without a prerelease outranks one with a prerelease.
  if (a.prerelease.length === 0 || b.prerelease.length === 0) {
    return b.prerelease.length - a.prerelease.length;
  }
  for (let i = 0; i < Math.min(a.prerelease.length, b.prerelease.length); i += 1) {
    const delta = compareIdentifiers(a.prerelease[i], b.prerelease[i]);
    if (delta !== 0) return delta;
  }
  return a.prerelease.length - b.prerelease.length;
}

/** Build a version from a partial, defaulting the missing parts to zero. */
function makeVersion(over) {
  return { major: 0, minor: 0, patch: 0, prerelease: [], ...over };
}

/** @param {NonNullable<ReturnType<typeof parseVersion>>} current */
function bumpVersion(current, bump, preid) {
  const { major, minor, patch, prerelease } = current;
  switch (bump) {
    case 'major':
      return makeVersion({ major: major + 1 });
    case 'minor':
      return makeVersion({ minor: minor + 1, major });
    case 'patch':
      if (prerelease.length > 0) return makeVersion({ major, minor, patch });
      return makeVersion({ major, minor, patch: patch + 1 });
    case 'premajor':
      return makeVersion({ major: major + 1, prerelease: [preid, '1'] });
    case 'preminor':
      return makeVersion({ major, minor: minor + 1, prerelease: [preid, '1'] });
    case 'prepatch':
      return makeVersion({ major, minor, patch: patch + 1, prerelease: [preid, '1'] });
    case 'prerelease': {
      if (prerelease.length === 0) {
        return makeVersion({ major, minor, patch: patch + 1, prerelease: [preid, '1'] });
      }
      const last = prerelease.at(-1);
      const carried = prerelease.slice(0, -1);
      if (/^\d+$/.test(last)) {
        return makeVersion({ major, minor, patch, prerelease: [...carried, String(Number(last) + 1)] });
      }
      // Switching identifier (for example beta.4 -> beta.5 would have hit the branch above, so this
      // is a non-numeric tail such as -rc.next): start a fresh counter under the new identifier.
      return makeVersion({ major, minor, patch, prerelease: [...prerelease, '1'] });
    }
    default:
      throw new Error(`unknown bump "${bump}"`);
  }
}

/* --------------------------------------------------------------------- git -- */

/** @param {string[]} args */
function git(args, { allowFailure = false } = {}) {
  const run = spawnSync('git', args, { cwd: state.root, encoding: 'utf8' });
  const stdout = (run.stdout ?? '').trim();
  if (run.status !== 0 && !allowFailure) {
    const detail = (run.stderr || run.stdout || '').trim();
    fail(`git ${args.join(' ')} failed${detail ? `\n${detail}` : ''}`);
  }
  return stdout;
}

function fail(message) {
  console.error(`\nrelease aborted: ${message}\n`);
  process.exit(1);
}

/* --------------------------------------------------------------- manifests -- */

/** Expand a workspace glob such as "packages/*" (or a plain path) into directory names. */
function expandGlob(pattern) {
  const full = path.join(state.root, pattern);
  if (!pattern.includes('*')) return fs.existsSync(full) ? [pattern] : [];
  const dir = path.dirname(full);
  if (!fs.existsSync(dir)) return [];
  const tail = pattern.split('/').at(-1);
  const prefix = tail === '*' ? '' : tail.split('*')[0];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(prefix))
    .map((entry) => path.join(path.relative(state.root, dir), entry.name))
    .toSorted();
}

/** Read `key = "value"` from a `[section]` table in a TOML file. Naive but enough here. */
function readTomlValue(text, section, key) {
  let current = '';
  for (const line of text.split('\n')) {
    const header = /^\[([^\]]+)\]\s*$/.exec(line);
    if (header) {
      current = header[1];
      continue;
    }
    if (current !== section) continue;
    const entry = new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"\\s*$`).exec(line);
    if (entry) return entry[1];
  }
  return null;
}

/**
 * The version a TOML manifest carries: a semver string, INHERITED when it defers to the workspace
 * (`version.workspace = true`), or MISSING when there is no version key at all.
 */
function readTomlVersion(text, section) {
  const explicit = readTomlValue(text, section, 'version');
  if (explicit !== null) return explicit;
  let current = '';
  for (const line of text.split('\n')) {
    const header = /^\[([^\]]+)\]\s*$/.exec(line);
    if (header) {
      current = header[1];
      continue;
    }
    if (current !== section) continue;
    if (/^\s*version\s*(?:\.\s*workspace\s*=\s*true|=\s*\{\s*workspace\s*=\s*true\s*\})\s*$/.test(line)) {
      return INHERITED;
    }
  }
  return MISSING;
}

/** Rewrite `key = "value"` inside `[section]`, returning null when the key is absent or inherited. */
function writeTomlValue(text, section, key, value) {
  let current = '';
  let changed = false;
  const lines = text.split('\n').map((line) => {
    const header = /^\[([^\]]+)\]\s*$/.exec(line);
    if (header) {
      current = header[1];
      return line;
    }
    if (current !== section) return line;
    const match = new RegExp(`^(\\s*${key}\\s*=\\s*")([^"]*)("\\s*)$`).exec(line);
    if (!match) return line;
    changed = true;
    return `${match[1]}${value}${match[3]}`;
  });
  return changed ? { text: lines.join('\n'), from: readTomlValue(text, section, key) } : null;
}

/**
 * Rewrite the `version` line of each named `[[package]]` stanza in Cargo.lock. In lock format v4 the
 * version always sits directly below the name, and dependency lists are plain string arrays, so this
 * cannot touch third-party packages.
 */
function writeLockVersions(text, versions) {
  const lines = text.split('\n');
  const from = new Map();
  for (let i = 0; i < lines.length - 1; i += 1) {
    const name = /^name\s*=\s*"([^"]+)"\s*$/.exec(lines[i]);
    const version = /^version\s*=\s*"([^"]*)"\s*$/.exec(lines[i + 1]);
    if (!name || !version || !versions.has(name[1])) continue;
    from.set(name[1], version[1]);
    lines[i + 1] = `version = "${versions.get(name[1])}"`;
  }
  return { text: lines.join('\n'), from };
}

/** Rewrite the top-level "version" of a package.json, keeping formatting unless it would churn. */
function writePackageJson(text, value) {
  const parsed = JSON.parse(text);
  const from = typeof parsed.version === 'string' ? parsed.version : null;
  const pretty = `${JSON.stringify({ ...parsed, version: value }, null, 2)}\n`;
  if (`${JSON.stringify(parsed, null, 2)}\n` === text) return { text: pretty, from };
  // Formatting differs from JSON.stringify; fall back to a surgical string swap.
  const needle = `"version": ${JSON.stringify(from)}`;
  if (from === null || !text.includes(needle)) {
    fail(`could not find a top-level "version" field to rewrite in a package.json`);
  }
  return { text: text.replace(needle, `"version": ${JSON.stringify(value)}`), from };
}

/** Every manifest that carries the version, as { file, kind, section?, name? }. */
function discoverManifests() {
  const manifests = [];

  const rootCargoFile = 'Cargo.toml';
  const rootCargo = fs.readFileSync(path.join(state.root, rootCargoFile), 'utf8');
  const members = readArray(rootCargo, 'members');
  manifests.push({ file: rootCargoFile, kind: 'toml', section: 'workspace.package' });
  for (const member of members.flatMap(expandGlob)) {
    const file = `${member}/Cargo.toml`;
    const absolute = path.join(state.root, file);
    if (!fs.existsSync(absolute)) fail(`${file} is listed in [workspace] members but does not exist`);
    manifests.push({ file, kind: 'toml', section: 'package' });
  }

  manifests.push({ file: 'package.json', kind: 'json' });
  const workspaceFile = 'pnpm-workspace.yaml';
  const workspace = fs.existsSync(path.join(state.root, workspaceFile))
    ? fs.readFileSync(path.join(state.root, workspaceFile), 'utf8')
    : '';
  const blocks = /(^|\n)packages:\n((?:[ \t]*-\s*.*\n?)+)/.exec(workspace);
  const patterns = blocks
    ? [...blocks[2].matchAll(/^\s*-\s*['"]?([^'"\n]+?)['"]?\s*$/gm)].map((match) => match[1].trim())
    : ['packages/*', 'apps/*'];
  for (const pattern of patterns) {
    for (const dir of expandGlob(pattern)) {
      const file = `${dir}/package.json`;
      if (!fs.existsSync(path.join(state.root, file))) continue;
      manifests.push({ file, kind: 'json' });
    }
  }

  return manifests;
}

/** Read an inline TOML array of strings, for example `members = ["crates/*"]`. */
function readArray(text, key) {
  const array = new RegExp(`^\\s*${key}\\s*=\\s*\\[([^\\]]*)\\]`, 'm').exec(text);
  return array ? [...array[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]) : [];
}

/** @returns {Map<string, string>} file -> version, INHERITED, or MISSING */
function readManifests(manifests) {
  const versions = new Map();
  for (const manifest of manifests) {
    const text = fs.readFileSync(path.join(state.root, manifest.file), 'utf8');
    if (manifest.kind === 'json') {
      const parsed = JSON.parse(text);
      versions.set(manifest.file, typeof parsed.version === 'string' ? parsed.version : MISSING);
    } else {
      versions.set(manifest.file, readTomlVersion(text, manifest.section));
    }
  }
  return versions;
}

/** Crate names, so Cargo.lock stanzas can be matched without parsing the whole lockfile. */
function crateNames(manifests) {
  const names = new Set();
  for (const manifest of manifests) {
    if (manifest.kind !== 'toml') continue;
    const text = fs.readFileSync(path.join(state.root, manifest.file), 'utf8');
    const name = readTomlValue(text, 'package', 'name');
    if (name) names.add(name);
  }
  return names;
}

/* --------------------------------------------------------------------- cli -- */

function parseArgs(argv) {
  const options = {
    target: null,
    check: false,
    dryRun: false,
    push: true,
    verify: false,
    yes: false,
    branch: 'main',
    fetch: true,
    allowDirty: false,
    preid: 'rc',
    tagPrefix: 'v',
    help: false,
  };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case '--check':
        options.check = true;
        break;
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--no-push':
        options.push = false;
        break;
      case '--verify':
        options.verify = true;
        break;
      case '--no-verify':
        options.verify = false;
        break;
      case '--yes':
      case '-y':
        options.yes = true;
        break;
      case '--no-fetch':
        options.fetch = false;
        break;
      case '--allow-dirty':
        options.allowDirty = true;
        break;
      case '--branch':
      case '--preid':
      case '--tag-prefix': {
        const value = argv[i + 1];
        if (!value || value.startsWith('-')) fail(`${arg} needs a value`);
        i += 1;
        if (arg === '--branch') options.branch = value;
        else if (arg === '--preid') options.preid = value;
        else options.tagPrefix = value;
        break;
      }
      case '--help':
      case '-h':
        options.help = true;
        break;
      default:
        if (arg.startsWith('-')) fail(`unknown option ${arg}\n\n${USAGE}`);
        positional.push(arg);
    }
  }
  if (positional.length > 1) fail(`expected at most one version argument, got: ${positional.join(' ')}`);
  options.target = positional[0] ?? null;
  return options;
}

async function confirm(question) {
  if (!process.stdin.isTTY) {
    fail('this is not an interactive terminal; re-run with --yes to go ahead');
  }
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const answer = await rl.question(`${question} [y/N] `);
    return /^y(es)?$/i.test(answer.trim());
  } catch (error) {
    if (error?.code === 'ABORT_ERR' || error?.code === 'ERR_USE_AFTER_CLOSE') {
      return false;
    }
    throw error;
  } finally {
    rl.close();
  }
}

/* -------------------------------------------------------------------- main -- */

const state = { root: process.cwd() };

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  state.root = git(['rev-parse', '--show-toplevel']);
  const manifests = discoverManifests();
  const versions = readManifests(manifests);

  if (options.check) {
    process.exit(check(versions, options.tagPrefix) ? 0 : 1);
  }

  const target = resolveTarget(options.target);
  if (target === null) fail(`expected a bump or an explicit version\n\n${USAGE}`);

  const current = currentVersion(versions);
  const latestTag = latestTagVersion(options.tagPrefix);

  // Tags are the source of truth for what has already shipped, so never plan a version at or below
  // one. This also heals drift when files were left behind by a manual release.
  let base = current;
  if (target.kind === 'bump' && latestTag && compareVersions(latestTag.parsed, current) > 0) {
    console.log(
      `note: ${options.tagPrefix}${formatVersion(latestTag.parsed)} is already tagged but the files say ` +
        `${formatVersion(current)}; bumping from the tag instead.`,
    );
    base = latestTag.parsed;
  }

  const next =
    target.kind === 'explicit' ? target.parsed : bumpVersion(base, target.value, options.preid);
  const tag = `${options.tagPrefix}${formatVersion(next)}`;

  if (latestTag && compareVersions(next, latestTag.parsed) <= 0) {
    fail(`${tag} already exists; pass a higher version or a different bump`);
  }
  if (git(['rev-parse', '-q', '--verify', `refs/tags/${tag}`], { allowFailure: true }) !== '') {
    fail(`tag ${tag} exists locally but was not read as semver; delete it or pick another version`);
  }

  const plan = buildPlan(manifests, versions, formatVersion(next));
  report(base, next, tag, plan, options);

  if (options.dryRun) {
    console.log('dry run: nothing was written.\n');
    return;
  }

  requireCleanTree(options);
  requireExpectedBranch(options);
  requireUpToDate(options);

  if (
    !options.yes &&
    !(await confirm(
      `Commit ${tag}, tag it, and ${options.push ? 'push (this deploys)' : 'tag locally'}?`,
    ))
  ) {
    fail('declined');
  }

  if (options.verify) {
    console.log('\n> pnpm run lint');
    const run = spawnSync('pnpm', ['run', 'lint'], { cwd: state.root, stdio: 'inherit' });
    if (run.status !== 0) fail('lint failed; nothing was committed');
  }

  applyPlan(plan);
  const written = readManifests(manifests);
  const stragglers = [...written].filter(
    ([, value]) => value !== formatVersion(next) && value !== INHERITED,
  );
  if (stragglers.length > 0) {
    fail(`version check after writing failed for:\n${stragglers.map(([f]) => `  ${f}`).join('\n')}`);
  }

  const touched = plan.map((entry) => entry.file);
  git(['add', '--', ...touched]);
  const staged = git(['diff', '--cached', '--name-only']);
  if (staged === '') fail('no files changed; nothing to commit');
  git(['commit', '-m', `Release ${tag}`]);
  git(['tag', '-a', tag, '-m', `Release ${tag}`]);
  console.log(`\ncommitted and tagged ${tag}`);

  if (!options.push) {
    console.log(`push it when ready:\n  git push --atomic origin ${git(['rev-parse', '--abbrev-ref', 'HEAD'])} ${tag}\n`);
    return;
  }

  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  git(['push', '--atomic', 'origin', branch, tag]);
  console.log(`pushed ${branch} and ${tag}; release.yml now verifies and deploys.\n`);
}

/** Files that would change, with the value they hold now and the value they will hold. */
function buildPlan(manifests, versions, next) {
  const plan = [];
  for (const manifest of manifests) {
    const current = versions.get(manifest.file);
    if (current === MISSING) {
      fail(`${manifest.file} has no version field; add one or drop it from the release`);
    }
    if (current === INHERITED || current === next) continue;
    plan.push({ ...manifest, from: current, to: next });
  }

  const lockFile = 'Cargo.lock';
  const lockPath = path.join(state.root, lockFile);
  if (fs.existsSync(lockPath)) {
    const names = crateNames(manifests);
    if (names.size > 0) {
      const text = fs.readFileSync(lockPath, 'utf8');
      const wanted = new Map([...names].map((name) => [name, next]));
      const { from } = writeLockVersions(text, wanted);
      const stale = [...from].filter(([, value]) => value !== next);
      if (stale.length > 0) {
        plan.push({ file: lockFile, kind: 'lock', crates: stale.map(([name]) => name), from: 'mixed', to: next });
      }
    }
  }
  return plan;
}

function applyPlan(plan) {
  for (const entry of plan) {
    const absolute = path.join(state.root, entry.file);
    const text = fs.readFileSync(absolute, 'utf8');
    let result = null;
    if (entry.kind === 'toml') result = writeTomlValue(text, entry.section, 'version', entry.to);
    else if (entry.kind === 'json') result = writePackageJson(text, entry.to);
    else if (entry.kind === 'lock') {
      result = writeLockVersions(text, new Map(entry.crates.map((name) => [name, entry.to])));
    }
    if (result === null) fail(`failed to rewrite ${entry.file}`);
    fs.writeFileSync(absolute, result.text);
    console.log(`  ${entry.file}: ${entry.from} -> ${entry.to}`);
  }
}

function report(base, next, tag, plan, options) {
  console.log(`\nbase version   ${formatVersion(base)}`);
  console.log(`next version   ${formatVersion(next)}`);
  console.log(`tag            ${tag}`);
  console.log(`branch         ${git(['rev-parse', '--abbrev-ref', 'HEAD'])}`);
  console.log(`push           ${options.push ? 'yes (triggers release.yml -> production)' : 'no'}`);
  console.log(`\nfiles to update (${plan.length}):`);
  if (plan.length === 0) console.log('  none, everything already matches');
  for (const entry of plan) console.log(`  ${entry.file}  ${entry.from} -> ${entry.to}`);
  console.log('');
}

function currentVersion(versions) {
  const unique = new Map();
  for (const [file, value] of versions) {
    if (value === INHERITED) continue;
    if (value === MISSING) fail(`${file} has no version field`);
    if (!unique.has(value)) unique.set(value, []);
    unique.get(value).push(file);
  }
  if (unique.size === 0) fail('no version found in any manifest');
  if (unique.size > 1) {
    const lines = [...unique].map(([value, files]) => `  ${value}  ${files.join(', ')}`).join('\n');
    fail(`the manifests disagree about the version:\n${lines}\nreconcile them, or run with --check for details`);
  }
  const [value] = [...unique.keys()];
  const parsed = parseVersion(value);
  if (parsed === null) fail(`"${value}" is not a valid semver version`);
  return parsed;
}

function latestTagVersion(prefix) {
  const tags = git(['tag', '--list', `${prefix}*`]).split('\n').filter(Boolean);
  let best = null;
  for (const tag of tags) {
    const parsed = parseVersion(tag.slice(prefix.length));
    if (parsed === null) continue;
    if (best === null || compareVersions(parsed, best.parsed) > 0) best = { tag, parsed };
  }
  return best;
}

function resolveTarget(target) {
  if (target === null) return null;
  if (BUMPS.has(target)) return { kind: 'bump', value: target };
  const parsed = parseVersion(target);
  if (parsed === null) fail(`"${target}" is neither a bump (${[...BUMPS].join('|')}) nor a version`);
  return { kind: 'explicit', parsed };
}

function requireCleanTree(options) {
  const status = git(['status', '--porcelain']);
  if (status !== '' && !options.allowDirty) {
    fail(`working tree is not clean:\n${status}\ncommit or stash first, or pass --allow-dirty`);
  }
}

function requireExpectedBranch(options) {
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branch !== options.branch) {
    fail(`HEAD is on "${branch}", expected "${options.branch}" (override with --branch ${branch})`);
  }
}

function requireUpToDate(options) {
  if (!options.fetch) return;
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  const remote = git(['rev-parse', '--abbrev-ref', '--symbolic', 'HEAD@{upstream}'], { allowFailure: true });
  if (remote === '') {
    console.log(`note: ${branch} has no upstream; skipping the up-to-date check`);
    return;
  }
  git(['fetch', '--quiet', '--tags', 'origin', branch]);
  const local = git(['rev-parse', 'HEAD']);
  const upstream = git(['rev-parse', remote], { allowFailure: true });
  if (upstream === '') fail(`cannot resolve upstream ${remote}`);
  if (local !== upstream) {
    fail(`${branch} (${local.slice(0, 8)}) does not match ${remote} (${upstream.slice(0, 8)}); pull or push first`);
  }
}

/** `--check`: report every manifest plus the newest tag, and flag drift. */
function check(versions, prefix) {
  const values = [...versions.values()];
  const missing = values.filter((value) => value === MISSING).length;
  const unique = new Set(values.filter((value) => value !== MISSING && value !== INHERITED));
  const latest = latestTagVersion(prefix);

  console.log('');
  for (const [file, value] of versions) console.log(`  ${value.padEnd(10)} ${file}`);
  console.log(`  ${latest ? latest.tag.padEnd(10) : 'none'.padEnd(10)} latest tag`);

  const ok = missing === 0 && unique.size === 1 && latest !== null && unique.has(latest.tag.slice(prefix.length));
  console.log(
    ok
      ? `\nin sync at ${[...unique][0]}\n`
      : `\nout of sync: every manifest should carry one version, matching the latest tag\n`,
  );
  return ok;
}

await main();
