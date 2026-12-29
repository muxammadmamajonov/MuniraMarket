/**
 * What `scripts/deploy.mts` checks and runs, as pure functions, so the rules can be tested without
 * git, GitHub or Cloudflare.
 */
import type { DeployedEnvironment } from './environments.mts';

/** Always in this order: the apps bind to the gateway by name, so it goes first. */
export const WORKERS = ['gateway', 'admin', 'web'] as const;
export type Worker = (typeof WORKERS)[number];

export interface DeployOptions {
  mode: DeployedEnvironment;
  workers: Worker[];
  dryRun: boolean;
}

/** The options, or the reason they are not usable. */
export function parseOptions(argv: readonly string[]): DeployOptions | string {
  let mode: string | undefined;
  let only: string | undefined;
  let dryRun = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--mode') mode = argv[(i += 1)];
    else if (arg === '--only') only = argv[(i += 1)] ?? '';
    else if (arg === '--dry-run') dryRun = true;
    else return `unknown argument: ${String(arg)}`;
  }
  if (mode !== 'staging' && mode !== 'production') return '--mode must be staging or production';
  const names = only === undefined ? [...WORKERS] : only.split(',');
  const unknown = names.filter((name) => !(WORKERS as readonly string[]).includes(name));
  if (unknown.length > 0) return `--only knows ${WORKERS.join(', ')}; got "${unknown.join(',')}"`;
  return { mode, workers: WORKERS.filter((worker) => names.includes(worker)), dryRun };
}

export interface WorkflowRun {
  event: string;
  status: string;
  conclusion: string | null;
}

export interface SourceState {
  /** `git status --porcelain`: empty when what is deployed is exactly the commit. */
  changes: string;
  /** Whether the commit is on `origin/main`. */
  onMain: boolean;
  /** CI runs of exactly this commit, newest first. */
  runs: readonly WorkflowRun[];
}

/** Why this checkout may not be deployed; empty when it may. */
export function sourceProblems(mode: DeployedEnvironment, state: SourceState): string[] {
  const problems: string[] = [];
  if (state.changes.trim() !== '') {
    const count = state.changes.trim().split('\n').length;
    problems.push(`${count} uncommitted or untracked file(s): commit or remove them first`);
  }
  if (mode === 'production') {
    if (!state.onMain) problems.push('the commit is not on origin/main');
    const newest = state.runs[0];
    if (newest === undefined) problems.push('CI has not run for this commit');
    else if (newest.status !== 'completed') problems.push('CI is still running for this commit');
    else if (newest.conclusion !== 'success') {
      problems.push(`CI did not pass for this commit (${newest.conclusion ?? 'no result'})`);
    }
  }
  return problems;
}

export interface Step {
  title: string;
  /** Relative to the repository root. */
  cwd: string;
  command: string[];
}

const DIRECTORY: Readonly<Record<Worker, string>> = {
  gateway: 'services/api-gateway',
  admin: 'apps/admin',
  web: 'apps/web',
};

/** Everything is built before anything is deployed: a broken build must not leave half a release. */
export function buildSteps({ mode, workers }: DeployOptions): Step[] {
  return workers.map((worker) => ({
    title: `build ${worker}`,
    cwd: DIRECTORY[worker],
    command:
      worker === 'gateway'
        ? ['pnpm', 'run', `build:${mode}`]
        : // Also fails when the bundle does not use the CORE_API binding.
          ['pnpm', 'run', mode === 'production' ? 'build:worker:production' : 'build:worker'],
  }));
}

/** Uploads exactly what `buildSteps` built, tagged with the commit. */
export function deploySteps({ mode, workers, dryRun }: DeployOptions, commit: string): Step[] {
  return workers.map((worker) => ({
    title: `${dryRun ? 'check' : 'deploy'} ${worker}`,
    cwd: DIRECTORY[worker],
    command: [
      ...['pnpm', 'exec', 'cf', 'deploy', '--mode', mode, '--prebuilt'],
      ...['--tag', `sha-${commit.slice(0, 12)}`],
      ...(dryRun ? ['--dry-run'] : []),
    ],
  }));
}
