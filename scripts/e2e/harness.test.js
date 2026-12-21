/** Exercise both Bun entry points against deterministic API responses. */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const scripts = path.resolve(__dirname, '..');
let root;
let data;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'raidr-e2e-test-'));
  data = path.join(root, 'scripts/e2e');
  fs.mkdirSync(path.join(data, 'translations'), { recursive: true });
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  for (const file of [
    'e2e.ts',
    'e2e-suite.ts',
    'lib/env-helper.ts',
    'lib/e2e-plan-fixture.ts',
  ]) {
    fs.copyFileSync(path.join(scripts, file), path.join(root, 'scripts', file));
  }
  fs.mkdirSync(path.join(root, 'src/lib'), { recursive: true });
  fs.copyFileSync(
    path.resolve(scripts, '../src/lib/prepare.ts'),
    path.join(root, 'src/lib/prepare.ts')
  );
  fs.symlinkSync(
    path.resolve(scripts, '../node_modules'),
    path.join(root, 'node_modules'),
    'dir'
  );
  fs.writeFileSync(path.join(root, 'bunfig.toml'), 'preload = ["./api.js"]\n');
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

function fixtures(scenarios, handler) {
  const rows = scenarios.map(s => ({
    country: 'US',
    timeZone: 'UTC',
    category: 'test',
    location: { latitude: 0, longitude: 0 },
    ...s,
  }));
  fs.writeFileSync(path.join(data, 'scenarios.json'), JSON.stringify(rows));
  fs.writeFileSync(
    path.join(root, 'api.js'),
    `
    let calls = 0;
    const ok = data => Response.json({success: true, data});
    const fail = (status, error) => Response.json({success: false, error}, {status});
    globalThis.fetch = async (url, init) => {
      const path = new URL(url).pathname;
      if (path === '/health') return new Response('ok');
      calls++;
      const body = JSON.parse(init.body);
      ${handler}
      throw new Error('Unexpected fixture request: ' + path);
    };
  `
  );
}

function run(script, ...args) {
  const result = spawnSync('bun', ['run', 'scripts/' + script, ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: 20000,
    env: { PATH: process.env.PATH, E2E_ID_TOKEN: 'offline-test' },
  });
  if (result.error) throw result.error;
  return result;
}

function suite(...args) {
  const processResult = run('e2e-suite.ts', ...args);
  const results = path.join(data, 'results');
  const out = path.join(results, fs.readdirSync(results)[0]);
  const summary = JSON.parse(
    fs.readFileSync(path.join(out, 'summary.json'), 'utf8')
  );
  return { status: processResult.status, summary, out };
}

it('runs only the selected stage and reuses matching upstream inputs on a repeated fix check', () => {
  const trace = path.join(root, 'trace');
  const report = path.join(root, 'report.json');
  const capture = path.join(root, 'plan.json');
  const handler = `
    const fs = require('node:fs');
    fs.appendFileSync(${JSON.stringify(trace)}, path + '\\n');
    if (path.endsWith('/intent')) return ok({intent: {labels: ['events'], language: 'en'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    if (path.endsWith('/prepare')) return ok({sites: [{apiHost: 'example.test', tools: ['events']}],
      form: fs.existsSync('broken') ? [{name: 'place', type: 'string', required: true}] : []});
  `;
  fixtures([{ id: 'events', request: 'Events near me' }], handler);
  const probe = [
    '--id=events',
    '--through=prepare',
    '--reuse-plan=' + capture,
    '--report=' + report,
  ];
  const paths = () =>
    fs
      .readFileSync(trace, 'utf8')
      .trim()
      .split('\n')
      .map(p => p.split('/').pop());
  expect(run('e2e.ts', ...probe).status).toBe(0);
  expect(paths()).toEqual(['intent', 'route', 'prepare']);
  expect(JSON.parse(fs.readFileSync(report))).toMatchObject({
    stage: 'partial',
    through: 'prepare',
  });
  fs.writeFileSync(path.join(root, 'broken'), '');
  fs.writeFileSync(trace, '');
  expect(run('e2e.ts', ...probe).status).toBe(1);
  expect(paths()).toEqual(['prepare']);
  fixtures([{ id: 'events', request: 'Events tomorrow' }], handler);
  fs.writeFileSync(trace, '');
  expect(run('e2e.ts', ...probe).status).toBe(1);
  expect(paths()).toEqual(['intent', 'route', 'prepare']);
  const aged = JSON.parse(fs.readFileSync(capture, 'utf8'));
  aged.now = new Date(Date.now() - 11 * 60_000).toISOString();
  fs.writeFileSync(capture, JSON.stringify(aged));
  fs.writeFileSync(trace, '');
  expect(run('e2e.ts', ...probe).status).toBe(1);
  expect(paths()).toEqual(['intent', 'route', 'prepare']);
  for (const [stage, expected] of [
    ['intent', ['intent']],
    ['route', ['intent', 'route']],
  ]) {
    fs.writeFileSync(trace, '');
    expect(run('e2e.ts', '--id=events', '--through=' + stage).status).toBe(0);
    expect(paths()).toEqual(expected);
  }
  expect(run('e2e.ts', '--id=events', '--reuse-plan=' + capture).status).toBe(
    2
  );
});

it('makes one failed engine call when the batch owns the retry', () => {
  fixtures(
    [{ id: 'blocked', request: 'test' }],
    "return fail(502, 'claude understand exited 1');"
  );
  const result = run('e2e.ts', '--id=blocked', '--batch-retry');
  expect(result.status).toBe(3);
  expect(result.stdout).toContain('attempts: 1');
  expect(result.stdout).not.toContain('retrying POST /intent');
});

it('stops both single-process and suite dispatch on the shared database error', () => {
  const trace = path.join(root, 'trace');
  const report = path.join(root, 'report.json');
  fixtures(
    [{ id: 'first', request: 'Events near me' }, { id: 'second', request: 'More events' }],
    `
    require('node:fs').appendFileSync(${JSON.stringify(trace)}, path + '\\n');
    return Response.json({success: false, code: 'DATABASE_UNAVAILABLE',
      error: 'The service cannot connect to its database.'}, {status: 503});
    `
  );
  expect(run('e2e.ts', '--report=' + report).status).toBe(4);
  expect(JSON.parse(fs.readFileSync(report, 'utf8'))).toMatchObject({
    id: 'first', infrastructureCode: 'DATABASE_UNAVAILABLE', stage: 'infrastructure',
  });
  fs.writeFileSync(trace, '');
  const result = run('e2e-suite.ts', '--concurrency=1');
  expect(result.status).toBe(4);
  expect(fs.readFileSync(trace, 'utf8').trim().split('\n')).toHaveLength(1);
});

it('reuses prepare for a Run retest and makes a new plan when the sites change', () => {
  const trace = path.join(root, 'trace');
  const capture = path.join(root, 'plan.json');
  fixtures(
    [{ id: 'events', request: 'Events near me' }],
    `
    require('node:fs').appendFileSync(${JSON.stringify(trace)}, path.split('/').pop() + '\\n');
    if (path.endsWith('/intent')) return ok({intent: {labels: ['events'], language: 'en'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    if (path.endsWith('/prepare')) return ok({sites: [{apiHost: body.sites[0], tools: ['events']}], form: []});
    if (path.endsWith('/runs')) return new Response('data: {"type":"data-run","data":{"status":"done"}}\\n\\n');
    `
  );
  const probe = ['--id=events', '--through=run', '--reuse-plan=' + capture];
  for (const [args, expected] of [
    [probe, 'intent\nroute\nprepare\nruns\n'],
    [probe, 'runs\n'],
    [[...probe, '--refresh-from=route'], 'route\nprepare\nruns\n'],
    [[...probe, '--sites=other.test'], 'prepare\nruns\n'],
  ]) {
    fs.writeFileSync(trace, '');
    expect(run('e2e.ts', ...args).status).toBe(0);
    expect(fs.readFileSync(trace, 'utf8')).toBe(expected);
  }
});

it('pauses the batch when the provider fails during prepare', () => {
  const report = path.join(root, 'report.json');
  fixtures(
    [{ id: 'blocked', request: 'Events near me' }],
    `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['events'], language: 'en'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    return fail(502, 'claude prepare exited 1');
    `
  );
  const result = run('e2e.ts', '--id=blocked', '--batch-retry', '--report=' + report);
  expect(result.status).toBe(3);
  expect(result.stdout).not.toContain('retrying POST /prepare');
  expect(JSON.parse(fs.readFileSync(report))).toMatchObject({
    stage: 'infrastructure',
    infrastructure: '/prepare: engine process exited (HTTP 502, attempts: 1)',
  });
});

it('reports a Prepare failure without running sites when the app form is invalid', () => {
  const report = path.join(root, 'report.json');
  const capture = path.join(root, 'plan.json');
  fixtures(
    [{ id: 'events', request: 'Events near me' }],
    `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['events'], language: 'en'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    if (path.endsWith('/prepare')) return ok({sites: [{apiHost: 'example.test', tools: ['events']}],
      form: [{name: 'location', type: 'string', required: true},
        {name: 'start_date', type: 'date', required: true, default: '2030-02-30'}]});
    `
  );
  const result = run('e2e.ts', '--id=events', '--through=run',
    '--reuse-plan=' + capture, '--report=' + report);
  expect(result.status).toBe(1);
  expect(JSON.parse(fs.readFileSync(report))).toMatchObject({
    stage: 'prepare',
    stageDetail: 'form needs user input: location, start_date',
    failedChecks: ['the form needs nothing typed before Run'],
  });
  fs.writeFileSync(path.join(root, 'api.js'), 'globalThis.fetch = () => { throw new Error("network forbidden"); };');
  const replay = ['--id=events', '--through=prepare', '--replay-plan=' + capture];
  const saved = run('e2e.ts', ...replay);
  expect(saved.status).toBe(1);
  expect(saved.stdout).toContain('replaying captured /prepare');
  expect(saved.stdout).toContain('the form needs nothing typed before Run');
  const mismatch = run('e2e.ts', ...replay, '--sites=other.test');
  expect(mismatch.status).toBe(1);
  expect(mismatch.stdout).toContain('No matching recorded response for /prepare');
  expect(mismatch.stdout).not.toContain('network forbidden');
});

it('sends the local calendar date of the scenario to Intent', () => {
  fixtures(
    [{ id: 'events', request: 'Events tonight', timeZone: 'America/Los_Angeles' }],
    `
    if (path.endsWith('/intent') && body.now === '2026-12-20T21:30:00-08:00') {
      return ok({intent: {labels: ['events'], language: 'en'}});
    }
    `
  );
  fs.appendFileSync(
    path.join(root, 'api.js'),
    '\nDate.now = () => Date.parse("2026-12-21T05:30:00Z");\n'
  );
  expect(run('e2e.ts', '--id=events', '--through=intent').status).toBe(0);
});

it.each([
  ['ShapeShyft extract failed (HTTP 402): insufficient balance', 3, 'infrastructure'],
  ['The site returned HTTP 402', 0, 'run'],
])('distinguishes a provider outage from a site failure during Run (%s)', (message, code, stage) => {
  const report = path.join(root, 'report.json');
  fixtures(
    [{ id: 'events', request: 'Events near me' }],
    `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['events'], language: 'en'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    if (path.endsWith('/prepare')) return ok({sites: [{apiHost: 'example.test', tools: ['events']}], form: []});
    if (path.endsWith('/runs')) return new Response([
      {type: 'data-site-status', data: {apiHost: 'example.test', status: 'failed', message: ${JSON.stringify(message)}}},
      {type: 'data-run', data: {status: 'done'}},
    ].map(part => 'data: ' + JSON.stringify(part) + '\\n\\n').join(''));
    `
  );
  const result = run('e2e.ts', '--id=events', '--batch-retry', '--report=' + report);
  expect(result.status).toBe(code);
  expect(result.stdout).toContain(`site example.test: failed (${message})`);
  expect(JSON.parse(fs.readFileSync(report)).stage).toBe(stage);
});

it('preserves answered baselines through upstream outages and still reports product regressions', () => {
  const ids = [
    'engine',
    'quota',
    'subscription',
    'timeout',
    'recovered',
    'product',
    'validation',
  ];
  fixtures(
    ids.map(id => ({ id, request: id })),
    `
    if (path.endsWith('/intent')) {
      if (body.request === 'engine' || (body.request === 'recovered' && calls === 1))
        return fail(502, 'claude understand exited 1: zero tokens');
      if (body.request === 'quota') return fail(502, 'Insufficient balance');
      if (body.request === 'subscription') return fail(502, "claude understand exited 1: You've hit your limit · resets at 10am");
      if (body.request === 'product') return fail(500, 'Internal server error');
      if (body.request === 'validation') return fail(400, 'Timeout field must be 1 to 402');
      return ok({intent: {labels: ['events'], language: 'en'}});
    }
    if (path.endsWith('/route')) return body.request === 'timeout'
      ? fail(504, 'Upstream request timed out') : ok({servers: []});
  `
  );
  const before = { results: 5, sites: ['source.example'] };
  const baselineFile = path.join(data, 'baseline.json');
  fs.writeFileSync(
    baselineFile,
    JSON.stringify(Object.fromEntries(ids.map(id => [id, before])))
  );
  const { summary, out, status } = suite('--update-baseline');
  expect(status).toBe(1);
  expect(summary.infrastructureFailures).toEqual([
    'engine',
    'quota',
    'subscription',
    'timeout',
  ]);
  expect(summary.regressions).toEqual(['recovered', 'product', 'validation']);
  expect(summary.scored).toBe(3);
  const baseline = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
  const retries = {
    engine: 1,
    quota: 0,
    subscription: 0,
    timeout: 1,
    recovered: 1,
    product: 2,
    validation: 0,
  };
  for (const id of ids) {
    const log = fs.readFileSync(path.join(out, 'en', id + '.log'), 'utf8');
    expect((log.match(/retrying /g) ?? []).length).toBe(retries[id]);
    expect(baseline[id]).toEqual(
      summary.infrastructureFailures.includes(id)
        ? before
        : { results: 0, sites: [] }
    );
  }
});

it.each([
  [[], ['ja:tokyo', 'fr:paris', 'original']],
  [['--lang=ja'], ['ja:tokyo', 'ja:original']],
  [
    ['--lang=all'],
    ['ja:tokyo', 'fr:paris', 'original', 'ja:original', 'fr:original'],
  ],
])(
  'sends the fixture language to intent and route for %j',
  (args, expected) => {
    fixtures(
      [
        { id: 'tokyo', lang: 'ja', request: '日本語' },
        { id: 'paris', lang: 'fr', request: 'français' },
        { id: 'original', request: 'English' },
      ],
      `
    const lang = {'日本語':'ja','français':'fr','English':'en','訳文':'ja','traduit':'fr'}[body.request];
    if (path.endsWith('/intent') && body.locale === lang + '-US') return ok({intent:{labels:['test'],language:lang}});
    if (path.endsWith('/route') && body.language === lang) return ok({servers:[]});
  `
    );
    for (const [lang, original] of [
      ['fr', 'traduit'],
      ['ja', '訳文'],
    ]) {
      fs.writeFileSync(
        path.join(data, 'translations', lang + '.json'),
        JSON.stringify({ original })
      );
    }
    const { summary, status } = suite(...args);
    expect(status).toBe(0);
    expect(Object.keys(summary.scenarios).sort()).toEqual(
      expected.slice().sort()
    );
    for (const record of Object.values(summary.scenarios))
      expect(record.failedChecks).toEqual(['candidates routed']);
    if (!args.length) {
      const direct = run('e2e.ts', '--only=test');
      expect(direct.status).toBe(1);
      expect((direct.stdout.match(/✓ intent language is/g) ?? []).length).toBe(
        3
      );
    }
  }
);

it('reports an empty selection before authentication or baseline updates', () => {
  fixtures([{ id: 'other', request: 'English' }], '');
  for (const script of ['e2e.ts', 'e2e-suite.ts']) {
    const result = run(script, '--only=absent');
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('No scenarios match');
  }
  expect(fs.existsSync(path.join(data, 'results'))).toBe(false);
});
