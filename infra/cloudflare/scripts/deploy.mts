#!/usr/bin/env node
/**
 * The one way to deploy the Workers (gateway, admin, web). Export the deploy variables first
 * (deploy-env.example); migrations and the Core API Function go before it (README.md, "Deploy
 * order").
 *
 *   node infra/cloudflare/scripts/deploy.mts --mode production --dry-run
 *   node infra/cloudflare/scripts/deploy.mts --mode production
 *   node infra/cloudflare/scripts/deploy.mts --mode production --only admin,web
 *
 * It refuses a dirty tree and an incomplete deploy environment; for production also a commit that
 * is not on origin/main or has no green CI. Then it builds every Worker, deploys them in order, and
 * runs the smoke test. `--dry-run` does all of it except uploading (and the smoke test); there the
 * source checks are only reported.
 *
 * The launch gate is shown before every production deploy but does not stop it: the shop is live, and
 * what the gate still waits for (the approved legal texts) must not hold back a fix.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateDeployEnv } from '../deploy-env.mts';
import {
  buildSteps,
  deploySteps,
  parseOptions,
  sourceProblems,
  type Step,
  type WorkflowRun,
} from '../deploy-plan.mts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

function stop(title: string, problems: readonly string[] = []): never {
  console.error(`Not deployed: ${title}`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

const read = (command: string, args: string[]): string =>
  execFileSync(command, args, { cwd: ROOT, encoding: 'utf8' }).trim();

function run({ title, cwd, command }: Step): void {
  console.log(`\n==> ${title}`);
  const [file = '', ...args] = command;
  const { status } = spawnSync(file, args, { cwd: join(ROOT, cwd), stdio: 'inherit' });
  if (status !== 0) stop(`"${title}" failed`);
}

const options = parseOptions(process.argv.slice(2));
if (typeof options === 'string') {
  console.error(options);
  console.error(
    'usage: deploy.mts --mode staging|production [--only gateway,admin,web] [--dry-run]',
  );
  process.exit(2);
}
const { mode, dryRun } = options;
const commit = read('git', ['rev-parse', 'HEAD']);
console.log(`${mode}: ${options.workers.join(', ')} from ${commit.slice(0, 12)}`);

function isOnMain(): boolean {
  read('git', ['fetch', '--quiet', 'origin', 'main']);
  const args = ['merge-base', '--is-ancestor', commit, 'FETCH_HEAD'];
  return spawnSync('git', args, { cwd: ROOT }).status === 0;
}

function ciRuns(): WorkflowRun[] {
  const fields = 'event,status,conclusion';
  const args = ['run', 'list', '--workflow', 'ci.yml', '--commit', commit, '--json', fields];
  return JSON.parse(read('gh', args)) as WorkflowRun[];
}

const production = mode === 'production';
const source = sourceProblems(mode, {
  changes: read('git', ['status', '--porcelain']),
  onMain: production && isOnMain(),
  runs: production ? ciRuns() : [],
});
if (source.length > 0 && !dryRun) stop('this checkout is not releasable', source);
for (const problem of source) console.warn(`would refuse: ${problem}`);

const environment = validateDeployEnv(mode, process.env);
if (environment.length > 0) {
  stop(
    'the deploy environment is incomplete',
    environment.map(({ variable, message }) => `${variable} ${message}`),
  );
}
if (production) {
  const gate = ['infra/cloudflare/scripts/launch-gate.mts'];
  const { status } = spawnSync('node', gate, { cwd: ROOT, stdio: 'inherit' });
  if (status !== 0) console.warn('The launch gate is still open (above); deploying anyway.');
}

for (const step of buildSteps(options)) run(step);
for (const step of deploySteps(options, commit)) run(step);

if (dryRun) {
  console.log('\nDry run finished: nothing was uploaded.');
} else {
  const host = (name: string) => `https://${process.env[name]?.trim() ?? ''}`;
  run({
    title: 'smoke test',
    cwd: '.',
    command: [
      ...['node', 'infra/cloudflare/scripts/smoke.mts'],
      ...['--web', host('MM_WEB_HOSTNAME')],
      ...['--admin', host('MM_ADMIN_HOSTNAME')],
      ...['--api', host('MM_API_HOSTNAME')],
    ],
  });
  console.log(`\nDeployed ${commit.slice(0, 12)} to ${mode}.`);
}
