import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { dirname } from 'node:path';

interface CapturedPlan {
  kind: 'raidr-e2e-plan-v1';
  key: string;
  now: string;
  steps: Record<string, { request: string; data: unknown }>;
}

/** Local upstream inputs for a single short debugging session. */
export function openPlanFixture(file: string, key: string, mode: 'record' | 'reuse' | 'replay') {
  const offline = mode === 'replay';
  const fresh: CapturedPlan = {
    kind: 'raidr-e2e-plan-v1',
    key,
    now: new Date().toISOString(),
    steps: {},
  };
  const saved: CapturedPlan | undefined = mode !== 'record' && existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : undefined;
  if (saved !== undefined && saved?.kind !== fresh.kind)
    throw new Error(`Expected an E2E plan fixture in ${file}`);
  if (offline && saved?.key !== key)
    throw new Error(`No matching recorded scenario in ${file}`);
  const age = saved ? Date.now() - Date.parse(saved.now) : NaN;
  const plan =
    saved?.key === key && (offline || (age >= 0 && age < 600_000))
      ? saved
      : fresh;
  let changed = mode === 'record';
  return {
    now: plan.now,
    recordedRequest<T>(path: string): T | undefined {
      const step = plan.steps[path];
      return step ? JSON.parse(step.request) as T : undefined;
    },
    read(path: string, body: unknown) {
      const step = plan.steps[path];
      return mode !== 'record' && step && step.request === JSON.stringify(body)
        ? step.data
        : undefined;
    },
    capture(path: string, body: unknown, data: unknown) {
      plan.steps[path] = { request: JSON.stringify(body), data };
      changed = true;
    },
    commit() {
      if (!changed) return;
      mkdirSync(dirname(file), { recursive: true });
      const temp = file + '.' + process.pid + '.tmp';
      writeFileSync(temp, JSON.stringify(plan), { mode: 0o600 });
      renameSync(temp, file);
      changed = false;
    },
  };
}
