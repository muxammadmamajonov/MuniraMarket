#!/usr/bin/env node
// Low-compute check: lint, typecheck and test only the workspace packages with uncommitted changes
// (plus the packages that import a changed shared package), one at a time, then run
// `prettier --check` on the changed files. See `infra/launch/low-compute-working-plan.md`.
//
//   node scripts/check-changed.mjs                 # packages inferred from `git status`
//   node scripts/check-changed.mjs apps/web        # named packages (by directory)
//   node scripts/check-changed.mjs --dry-run       # print the plan, run nothing
//   node scripts/check-changed.mjs --skip-tests    # lint, typecheck and prettier only
//
// Runs nothing that needs a database, a secret or the network.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Workspace package directories (pnpm-workspace.yaml) that have a package.json. */
const PACKAGE_DIRS = [
  'apps/web',
  'apps/admin',
  'packages/contracts',
  'packages/ui',
  'services/telegram',
  'services/api-gateway',
  'services/core-api-function',
  'infra/cloudflare',
];

/** A change in the key also needs the checks of every package listed (they import it). */
const DEPENDENTS = {
  'packages/contracts': ['apps/web', 'apps/admin', 'services/core-api-function'],
  'packages/ui': ['apps/web', 'apps/admin'],
};

const SCRIPTS = ['lint', 'typecheck', 'test'];

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const skipTests = args.includes('--skip-tests');
const named = args.filter((arg) => !arg.startsWith('--'));

function git(...gitArgs) {
  return execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8' });
}

/** Paths with uncommitted changes (staged, unstaged, untracked), repo-relative. */
function changedFiles() {
  const out = git('status', '--porcelain', '-z', '--untracked-files=all');
  const files = [];
  const entries = out.split('\0').filter(Boolean);
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const status = entry.slice(0, 2);
    files.push(entry.slice(3));
    if (status.includes('R') || status.includes('C')) i += 1; // skip the rename source
  }
  return files;
}

function packageOf(file) {
  return PACKAGE_DIRS.find((dir) => file === dir || file.startsWith(`${dir}/`));
}

function readPackage(dir) {
  return JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'));
}

const files = changedFiles();
const selected = new Set();
if (named.length > 0) {
  for (const dir of named) {
    const normalized = dir.replace(/\/+$/, '');
    if (!PACKAGE_DIRS.includes(normalized)) {
      console.error(`Unknown package directory: ${dir}\nKnown: ${PACKAGE_DIRS.join(', ')}`);
      process.exit(2);
    }
    selected.add(normalized);
  }
} else {
  for (const file of files) {
    const dir = packageOf(file);
    if (dir !== undefined) selected.add(dir);
  }
}
for (const dir of [...selected]) for (const extra of DEPENDENTS[dir] ?? []) selected.add(extra);

const plan = [];
for (const dir of PACKAGE_DIRS.filter((candidate) => selected.has(candidate))) {
  const pkg = readPackage(dir);
  for (const script of SCRIPTS) {
    if (script === 'test' && skipTests) continue;
    if (pkg.scripts?.[script] !== undefined) {
      plan.push({
        label: `${dir}: ${script}`,
        command: 'pnpm',
        args: ['--filter', pkg.name, 'run', script],
      });
    }
  }
}

// Deleted files still select their package above, but there is nothing to format.
const formatTargets = (named.length > 0 ? [] : files).filter(
  (file) =>
    /\.(ts|tsx|mts|js|mjs|json|md|css|yml|yaml)$/.test(file) && existsSync(join(root, file)),
);
if (formatTargets.length > 0) {
  plan.push({
    label: `prettier --check (${formatTargets.length} changed files)`,
    command: 'pnpm',
    args: ['exec', 'prettier', '--check', '--ignore-unknown', '--', ...formatTargets],
  });
}

if (plan.length === 0) {
  console.log('Nothing to check: no uncommitted changes in a workspace package.');
  process.exit(0);
}

console.log(`Packages: ${[...selected].join(', ') || '(none)'}`);
for (const step of plan) console.log(`  - ${step.label}`);
if (dryRun) process.exit(0);

const failures = [];
for (const step of plan) {
  console.log(`\n$ ${step.label}`);
  const result = spawnSync(step.command, step.args, { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) failures.push(step.label);
}

if (failures.length > 0) {
  console.error(`\nFAILED:\n${failures.map((label) => `  - ${label}`).join('\n')}`);
  process.exit(1);
}
console.log('\nAll checks passed.');
