import { describe, expect, it } from 'vitest';
import {
  buildSteps,
  deploySteps,
  parseOptions,
  sourceProblems,
  type DeployOptions,
  type SourceState,
} from '../deploy-plan.mts';

const COMMIT = '0123456789abcdef0123456789abcdef01234567';
const passed = { event: 'push', status: 'completed', conclusion: 'success' };
const clean: SourceState = { changes: '', onMain: true, runs: [passed] };
const all: DeployOptions = {
  mode: 'production',
  workers: ['gateway', 'admin', 'web'],
  dryRun: false,
};

describe('parseOptions', () => {
  it('deploys every Worker unless told otherwise, the gateway first', () => {
    expect(parseOptions(['--mode', 'production'])).toEqual(all);
    expect(parseOptions(['--mode', 'staging', '--only', 'web,gateway', '--dry-run'])).toEqual({
      mode: 'staging',
      workers: ['gateway', 'web'],
      dryRun: true,
    });
  });

  it.each([[[]], [['--mode', 'development']], [['--mode', 'production', '--force']]])(
    'refuses %j',
    (argv) => {
      expect(parseOptions(argv)).toBeTypeOf('string');
    },
  );

  it.each(['api', '', 'web,'])('refuses --only "%s"', (only) => {
    expect(parseOptions(['--mode', 'production', '--only', only])).toBeTypeOf('string');
  });
});

describe('sourceProblems', () => {
  it('accepts a clean commit on main with green CI', () => {
    expect(sourceProblems('production', clean)).toEqual([]);
  });

  it('refuses a dirty tree in every environment', () => {
    const changes = ' M apps/web/src/app/page.tsx\n?? notes.txt\n';
    expect(sourceProblems('staging', { ...clean, changes })).toEqual([
      expect.stringContaining('2 uncommitted'),
    ]);
    expect(sourceProblems('production', { ...clean, changes })).toHaveLength(1);
  });

  it('refuses production from another branch, and without a finished green CI run', () => {
    const problem = (state: Partial<SourceState>) =>
      sourceProblems('production', { ...clean, ...state }).join();
    expect(problem({ onMain: false })).toContain('origin/main');
    expect(problem({ runs: [] })).toContain('not run');
    expect(problem({ runs: [{ ...passed, status: 'in_progress', conclusion: null }] })).toContain(
      'still running',
    );
    // The newest run decides: an older green one does not excuse it.
    expect(problem({ runs: [{ ...passed, conclusion: 'failure' }, passed] })).toContain('failure');
  });

  it('lets staging run a branch that CI has not seen', () => {
    expect(sourceProblems('staging', { changes: '', onMain: false, runs: [] })).toEqual([]);
  });
});

describe('steps', () => {
  it('uploads what was built, for the same mode, tagged with the commit', () => {
    expect(buildSteps(all).map((step) => step.command.join(' '))).toEqual([
      'pnpm run build:production',
      'pnpm run build:worker:production',
      'pnpm run build:worker:production',
    ]);
    expect(deploySteps(all, COMMIT).map((step) => [step.cwd, step.command.join(' ')])).toEqual(
      ['services/api-gateway', 'apps/admin', 'apps/web'].map((cwd) => [
        cwd,
        'pnpm exec cf deploy --mode production --prebuilt --tag sha-0123456789ab',
      ]),
    );
  });

  it('uploads nothing in a dry run', () => {
    for (const step of deploySteps({ ...all, dryRun: true }, COMMIT)) {
      expect(step.command).toContain('--dry-run');
    }
  });
});
