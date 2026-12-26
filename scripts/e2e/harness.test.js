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
  fs.mkdirSync(path.join(data, 'scenarios-10000'), { recursive: true });
  for (const file of [
    'e2e.ts',
    'e2e-suite.ts',
    'lib/env-helper.ts',
    'lib/e2e-plan-fixture.ts',
    'lib/e2e-judge.ts',
    'lib/e2e-form-fill.ts',
    'lib/e2e-city.ts',
    'e2e/scenarios-10000/locales.json',
  ]) {
    fs.copyFileSync(path.join(scripts, file), path.join(root, 'scripts', file));
  }
  fs.mkdirSync(path.join(root, 'src/lib'), { recursive: true });
  for (const file of ['photon.ts', 'eventLocation.ts', 'resultLocation.ts']) {
    fs.copyFileSync(path.resolve(scripts, '../src/lib', file), path.join(root, 'src/lib', file));
  }
  fs.copyFileSync(path.resolve(scripts, '../src/lib/craftIntent.ts'), path.join(root, 'src/lib/craftIntent.ts'));
  fs.copyFileSync(path.resolve(scripts, '../src/lib/resultLinks.ts'), path.join(root, 'src/lib/resultLinks.ts'));
  fs.copyFileSync(path.resolve(scripts, '../src/lib/siteBudget.json'), path.join(root, 'src/lib/siteBudget.json'));
  fs.copyFileSync(path.resolve(scripts, '../src/lib/discoverySettings.ts'), path.join(root, 'src/lib/discoverySettings.ts'));
  fs.copyFileSync(path.resolve(scripts, '../src/lib/historyRange.ts'), path.join(root, 'src/lib/historyRange.ts'));
  fs.copyFileSync(path.resolve(scripts, '../src/lib/intentLimits.ts'), path.join(root, 'src/lib/intentLimits.ts'));
  fs.copyFileSync(path.resolve(scripts, '../src/lib/requestLanguage.ts'), path.join(root, 'src/lib/requestLanguage.ts'));
  fs.copyFileSync(
    path.resolve(scripts, '../src/lib/prepare.ts'),
    path.join(root, 'src/lib/prepare.ts')
  );
  fs.copyFileSync(
    path.resolve(scripts, '../src/lib/routeHosts.ts'),
    path.join(root, 'src/lib/routeHosts.ts')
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
      const body = init?.body ? JSON.parse(init.body) : undefined;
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

it.each([
  [[], 5, 'events', 1],
  [[], 5, 'self-publishing', 1, 'platform_comparison'],
  [[], 5, 'charity', 1, 'charity_verification'],
  [[], 5, 'mortgage-calculator', 1],
  [[], 5, 'health', 17, 'app_search'],
  [[], 5, 'meditation', 17, 'meditation_app_search'],
  [[], 5, 'meditation', 17, 'app_recommendation'],
  [[], 5, 'meditation', 1, 'meditation_search'],
  [[], 5, 'software-downloads', 17],
  [['--site-budget=3'], 3, 'events', 1],
  [['--site-budget=1'], 1, 'software-downloads', 1],
  [['--site-budget=8'], 8, 'events', 1],
])('selects sites within budget for %j (%i, %s)', (flags, budget, label, second, intent = '') => {
  const bodyFile = path.join(root, 'prepare.json');
  const report = path.join(root, 'report.json');
  fixtures(
    [{ id: 'events', request: 'Events near me' }],
    `
    if (path.endsWith('/intent')) return ok({intent: {intent: '${intent}', labels: ['${label}'], language: 'en', resultKind: 'article'}});
    if (path.endsWith('/route') && ['charity', 'self-publishing'].includes('${label}') &&
        body.knownHosts?.[0] !== 'en.wikipedia.org') return ok({servers: []});
    if (path.endsWith('/route') && '${label}' === 'mortgage-calculator' &&
        body.knownHosts?.[0] !== 'www.bankrate.com') return ok({servers: []});
    if (path.endsWith('/route') && '${intent}' === 'app_search' &&
        body.knownHosts?.[0] !== 'itunes.apple.com') return ok({servers: []});
    if (path.endsWith('/route')) return ok({servers: Array.from({length: 20}, (_, i) =>
      ({apiHost: 'site' + i + '.test', tools: i === 17 ? [{name: 'search_apps'}] : i === 2 ? [{name: 'search_tags'}] : []}))});
    if (path.endsWith('/prepare')) {
      require('node:fs').writeFileSync(${JSON.stringify(bodyFile)}, JSON.stringify(body));
      return ok({sites: body.sites.map(apiHost => ({apiHost, tools: ['events']})), form: []});
    }
    `
  );
  const result = run('e2e.ts', '--id=events', '--through=prepare', '--report=' + report, ...flags);
  expect(result.status).toBe(0);
  const body = JSON.parse(fs.readFileSync(bodyFile));
  const expected = Array.from({length: 20}, (_, i) => i);
  if (second === 17) expected[1] = 17;
  expect(body.sites).toEqual(expected.slice(0, budget).map(i => `site${i}.test`));
  // Like the app, live runs offer the lower-ranked candidates as alternates.
  expect(body.alternates).toEqual(
    Array.from({length: 20}, (_, i) => `site${i}.test`).filter(host => !body.sites.includes(host)));
  expect(JSON.parse(fs.readFileSync(report)).siteBudget).toBe(budget);
});

it.each([
  ['career_guidance', 'article', 3, 'articles.test'],
  ['career_guidance', 'article', 2, 'articles.test'],
  ['career_guidance', 'course', 3, 'jobs.test'],
  ['job_search', 'article', 3, 'jobs.test'],
])('career article selection for %s, %s, rank index %i', (intent, kind, index, last) => {
  const file = path.join(root, 'sites.json');
  fixtures([{id: 'career', request: 'Changing careers'}], `
    if (path.endsWith('/intent')) return ok({intent: {intent: '${intent}', labels: ['careers'],
      language: 'en', resultKind: '${kind}', location_needed: false}});
    if (path.endsWith('/route')) {
      const hosts = ['courses.test', 'education.test', 'jobs.test'];
      hosts.splice(${index}, 0, 'articles.test');
      return ok({servers: hosts.map(apiHost => ({apiHost, tools:
        [{name: apiHost === 'articles.test' ? 'search_articles' : 'list_entries'}]}))});
    }
    if (path.endsWith('/prepare')) {
      require('node:fs').writeFileSync(${JSON.stringify(file)}, JSON.stringify(body.sites));
      return ok({sites: body.sites.map(apiHost => ({apiHost, tools: ['search']})), form: []});
    }
  `);
  expect(run('e2e.ts', '--id=career', '--site-budget=3', '--through=prepare').status).toBe(0);
  expect(JSON.parse(fs.readFileSync(file))).toEqual(['courses.test', 'education.test', last]);
});

it.each([false, true])('selects medical articles over duplicate maps only without location (location=%s)', location => {
  const bodyFile = path.join(root, 'prepare.json');
  fixtures([{ id: 'health', request: 'Health information' }], `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['medical-information'], language: 'en', location_needed: ${location}}});
    if (path.endsWith('/route')) return ok({servers:
      ['health.test', 'photon.komoot.io', 'nominatim.openstreetmap.org', 'articles.test'].map((apiHost, i) =>
        ({apiHost, tools: i === 3 ? [{name: 'search_articles'}] : []}))});
    if (path.endsWith('/prepare')) {
      require('node:fs').writeFileSync(${JSON.stringify(bodyFile)}, JSON.stringify(body.sites));
      return ok({sites: body.sites.map(apiHost => ({apiHost, tools: ['search']})), form: []});
    }
  `);
  expect(run('e2e.ts', '--id=health', '--site-budget=3', '--through=prepare').status).toBe(0);
  expect(JSON.parse(fs.readFileSync(bodyFile))).toEqual([
    'health.test', 'photon.komoot.io', location ? 'nominatim.openstreetmap.org' : 'articles.test',
  ]);
});

it.each([
  [{ unsupported: 'Unrelated site', login: 'none' }, 'a selected site supports the request'],
  [{ login: 'required' }, 'a site can run without signing in'],
])('separates unsupported selections from sign-in requirements', (site, check) => {
  const report = path.join(root, 'report.json');
  fixtures([{ id: 'events', request: 'Events near me' }], `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['events'], language: 'en'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    if (path.endsWith('/prepare')) return ok({sites: [{apiHost: 'example.test', tools: ['events'], ...${JSON.stringify(site)}}], form: []});
  `);
  expect(run('e2e.ts', '--id=events', '--through=prepare', '--report=' + report).status).toBe(1);
  expect(JSON.parse(fs.readFileSync(report)).failedChecks).toEqual([check]);
});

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

it.each([
  ['claude prepare exited 1', 'engine process exited'],
  ['ShapeShyft prepare-site failed (HTTP 522): <none>', 'provider gateway unavailable'],
])('pauses the batch when the provider fails during prepare (%s)', (message, outage) => {
  const report = path.join(root, 'report.json');
  fixtures(
    [{ id: 'blocked', request: 'Events near me' }],
    `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['events'], language: 'en'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    return fail(502, ${JSON.stringify(message)});
    `
  );
  const result = run('e2e.ts', '--id=blocked', '--batch-retry', '--report=' + report);
  expect(result.status).toBe(3);
  expect(result.stdout).not.toContain('retrying POST /prepare');
  expect(JSON.parse(fs.readFileSync(report))).toMatchObject({
    stage: 'infrastructure',
    infrastructure: `/prepare: ${outage} (HTTP 502, attempts: 1)`,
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
  const savedPlan = JSON.parse(fs.readFileSync(capture));
  const prepareRequest = JSON.parse(savedPlan.steps['/prepare'].request);
  savedPlan.steps['/prepare'].request = JSON.stringify({
    ...prepareRequest,
    alternates: ['old-alternate.test'],
  });
  fs.writeFileSync(capture, JSON.stringify(savedPlan));
  fs.writeFileSync(path.join(root, 'api.js'), 'globalThis.fetch = () => { throw new Error("network forbidden"); };');
  const replay = ['--id=events', '--through=prepare', '--replay-plan=' + capture];
  const saved = run('e2e.ts', ...replay);
  expect(saved.status).toBe(1);
  expect(saved.stdout).toContain('replaying captured /prepare');
  expect(saved.stdout).toContain('the form needs nothing typed before Run');
  savedPlan.steps['/prepare'].request = JSON.stringify({
    ...prepareRequest,
    alternates: [],
  });
  fs.writeFileSync(capture, JSON.stringify(savedPlan));
  expect(run('e2e.ts', ...replay).stdout).toContain('replaying captured /prepare');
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
  ['ShapeShyft extract-results failed (HTTP 522): <none>', 3, 'infrastructure'],
  ['The site returned HTTP 402', 0, 'run'],
  ['The site returned HTTP 522', 0, 'run'],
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

it('retries an interrupted API stream without scoring it as a site failure', () => {
  const report = path.join(root, 'report.json');
  fixtures(
    [{ id: 'events', request: 'Events near me' }],
    `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['events'], language: 'en'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    if (path.endsWith('/prepare')) return ok({sites: [{apiHost: 'example.test', tools: ['events']}], form: []});
    if (path.endsWith('/runs')) return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"type":"data-call","data":{"apiHost":"example.test","tool":"events","status":"running","arguments":{"q":"private query"}}}\\n\\n'));
        setTimeout(() => controller.error(new Error('The socket connection was closed unexpectedly.')), 30);
      }
    }));
    `
  );
  const result = run('e2e.ts', '--id=events', '--batch-retry', '--report=' + report);
  expect(result.status).toBe(3);
  expect(result.stdout).toContain('"tool":"events","status":"running","argumentNames":["q"]');
  expect(result.stdout).not.toContain('private query');
  expect(JSON.parse(fs.readFileSync(report))).toMatchObject({
    stage: 'infrastructure',
    infrastructure: expect.stringContaining('/runs: The socket connection was closed'),
  });
});

it('names failed sites alongside successful empty calls without changing the run outcome', () => {
  const report = path.join(root, 'report.json');
  fixtures(
    [{ id: 'events', request: 'Events near me' }],
    `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['events'], language: 'en'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'good.test', tools: []}, {apiHost: 'example.test', tools: []}]});
    if (path.endsWith('/prepare')) return ok({sites: [{apiHost: 'good.test', tools: ['events']}, {apiHost: 'example.test', tools: ['events']}], form: []});
    if (path.endsWith('/runs')) return new Response([
      {type: 'data-site-status', data: {apiHost: 'example.test', status: 'failed', message: 'Denied'}},
      {type: 'data-site-status', data: {apiHost: 'good.test', status: 'done'}},
      {type: 'data-call', id: 'call:1', data: {apiHost: 'good.test', tool: 'events', status: 'running'}},
      {type: 'data-call', id: 'call:1', data: {apiHost: 'good.test', tool: 'events', httpStatus: 200,
        status: 'ok', arguments: {q: 'private query', limit: 2}, durationMs: 23}},
      {type: 'data-run', data: {status: 'done'}},
    ].map(part => 'data: ' + JSON.stringify(part) + '\\n\\n').join(''));
    `
  );
  const result = run('e2e.ts', '--id=events', '--batch-retry', '--report=' + report);
  expect(result.status).toBe(0);
  expect(JSON.parse(fs.readFileSync(report))).toMatchObject({
    stage: 'run',
    results: 0,
    stageDetail: 'sites ran but returned 0 items (calls 200×1) — failed sites: example.test',
    callDetails: [{ apiHost: 'good.test', tool: 'events', status: 'ok', httpStatus: 200,
                    argumentNames: ['limit', 'q'], durationMs: 23 }],
  });
  expect(fs.readFileSync(report, 'utf8')).not.toContain('private query');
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

it.each([
  ['it', '10K run La corsa su 10 km è una gara su strada molto diffusa tra i non professionisti. La pagina non indica un tempo med', true],
  ['es', '10K run La corsa su 10 km è una gara su strada molto diffusa tra i non professionisti. La pagina non indica un tempo med', false],
  ['it', 'La carrera de 10 km es una prueba para los corredores en su ciudad', false],
  ['it', 'Carlo La Barbera Ottica', true],
  ['en', 'FOSTER GRANT SUNGLASSES MSRP $22.99 POLARIZED', true],
  ['fr', 'Cabinet de kinésithérapie à Paris 12e. Les données ne précisent pas de spécialité en blessures', true],
  ['es', 'Cabinet de kinésithérapie à Paris 12e. Les données ne précisent pas de spécialité en blessures', false],
  ['pt', 'Travesseiro antialérgico de suporte firme para dormir', true],
  ['fr', 'Travesseiro antialérgico de suporte firme para dormir', false],
  ['pt', 'La almohada de espuma para dormir en casa', false],
  ['pt', 'Equipamento de áudio usado à venda por perto', true],
  ['es', 'Equipamento de áudio usado à venda por perto', false],
  ['pt', 'Equipo de audio usado a la venta por aquí', false],
  ['pt', 'Caixa de Som Portátil Bluetooth AIWA Boombox Plus BBS-01-B 200W IP66 Preto', true],
  ['fr', 'Carte SDHC UHS-II 32 Go de Transcend, proposée à un prix de lancement de 50 €.', true],
  ['es', 'Carte SDHC UHS-II 32 Go de Transcend, proposée à un prix de lancement de 50 €.', false],
  ['fr', 'Pour une bonne sonnette connectée à prix abordable, privilégiez...', true],
  ['es', 'Kit de cámara sin espejo y accesorios modelo ZV-E10K con lente zoom', true],
])('checks %s product language for %s', (lang, title, matches) => {
  fixtures([{ id: 'item', request: 'Camera', lang }], `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['shopping'], language: '${lang}'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    if (path.endsWith('/prepare')) return ok({sites: [{apiHost: 'example.test', tools: ['search']}], form: []});
    if (path.endsWith('/runs')) return new Response([
      {type: 'data-result', data: {apiHost: 'example.test', title: ${JSON.stringify(title)}, fields: []}},
      {type: 'data-run', data: {status: 'done'}},
    ].map(part => 'data: ' + JSON.stringify(part) + '\\n\\n').join(''));
  `);
  const result = run('e2e.ts', '--id=item');
  expect(result.stdout).toContain(`${matches ? '✓' : '✗'} results are in ${lang}`);
});

it('captures live comparisons for offline analysis without reusing earlier responses', () => {
  const report = path.join(root, 'case.json');
  const plan = path.join(root, 'case.plan.json');
  fixtures([{ id: 'records', request: 'Records' }], `
    if (path.endsWith('/intent')) return ok({intent:{labels:['records'], language:'en'}});
    if (path.endsWith('/route')) return ok({servers:[]});
  `);
  const live = ['--id=records', '--batch-retry', '--report=' + report];
  for (let i = 0; i < 2; i++) {
    const result = run('e2e.ts', ...live);
    expect(result.stdout).toContain('POST /intent');
    expect(result.stdout).not.toContain('replaying captured');
    expect(JSON.parse(fs.readFileSync(plan)).steps['/route'].data.servers).toEqual([]);
  }
  const replay = run('e2e.ts', '--id=records', '--through=route', '--replay-plan=' + plan);
  expect(replay.stdout).toContain('replaying captured /route');
});

it('replays empty routes offline and retries them live', () => {
  const capture = path.join(root, 'empty.json');
  fixtures([{ id: 'records', request: 'Records' }], `
    if (path.endsWith('/intent')) return ok({intent:{labels:['records'], language:'en'}});
    if (path.endsWith('/route')) return ok({servers:[]});
  `);
  const live = ['--id=records', '--through=run', '--reuse-plan=' + capture];
  expect(run('e2e.ts', ...live).status).toBe(1);
  const replay = run('e2e.ts', '--id=records', '--through=route', '--replay-plan=' + capture);
  expect(replay.status).toBe(1);
  expect(replay.stdout).toContain('replaying captured /route');
  expect(replay.stdout + replay.stderr).toContain('✗ candidates routed');
  const retry = run('e2e.ts', ...live);
  expect(retry.stdout).toContain('replaying captured /intent');
  expect(retry.stdout).not.toContain('replaying captured /route');
  expect(retry.stdout + retry.stderr).toContain('✗ candidates routed');
});

it('keeps a searchable course catalog within the three provider hints', () => {
  const { routeHosts } = require('../../src/lib/routeHosts');
  const hints = hosts => routeHosts(undefined, hosts, ['online-courses']).slice(0, 3);
  const pair = ['www.udemy.com', 'www.skillshare.com'];
  const catalog = 'www.coursera.org';
  expect(hints(pair)).toEqual([...pair, catalog]);
  expect(hints([...pair, 'domestika.org', catalog])).toEqual([pair[0], catalog, 'domestika.org']);
  for (const hosts of [[catalog, ...pair], ['domestika.org', pair[0], catalog], [...pair, catalog]]) {
    expect(hints(hosts)).toEqual(hosts);
  }
  expect(routeHosts(undefined, pair, ['education'])).toEqual(pair);
});

test('language tutor hints use the teacher API in either provider position', () => {
  const { routeHosts } = require('../../src/lib/routeHosts');
  const web = 'www.italki.com';
  const api = 'api.italki.com';
  const other = 'preply.com';
  const labels = ['language-learning'];
  expect(routeHosts('language_tutor_search', [web, other])).toEqual([api, other]);
  expect(routeHosts('tutor_search', [other, web], labels)).toEqual([other, api]);
  expect(routeHosts('tutor_search', [api, web, other], labels)).toEqual([api, other]);
  expect(routeHosts('event_search', [web], labels)).toEqual([web]);
  expect(routeHosts('tutor_search', [web], ['education'])).toEqual([web]);
});

it.each([
  ['place', true, 'photon.komoot.io'],
  ['place', false, 'shop.test'],
  ['product', true, 'shop.test'],
])('nearby search for %s with Photon suggested %s', (kind, suggested, last) => {
  const file = path.join(root, 'sites.json');
  fixtures([{id: 'nearby', request: 'Coworking in Miami'}], `
    const hosts = ['workspace.test', 'nominatim.openstreetmap.org', 'shop.test', 'photon.komoot.io'];
    if (path.endsWith('/intent')) return ok({intent: {labels: ['maps'], language: 'en',
      resultKind: '${kind}'}, candidates: ${suggested} ? [{apiHost: hosts[3]}] : []});
    if (path.endsWith('/route')) return ok({servers: hosts.map(apiHost =>
      ({apiHost, tools: [{name: 'search'}]}))});
    if (path.endsWith('/prepare')) {
      require('node:fs').writeFileSync(${JSON.stringify(file)}, JSON.stringify(body.sites));
      return ok({sites: body.sites.map(apiHost => ({apiHost, tools: ['search']})), form: []});
    }
  `);
  expect(run('e2e.ts', '--id=nearby', '--site-budget=3', '--through=prepare').status).toBe(0);
  expect(JSON.parse(fs.readFileSync(file))).toEqual(['workspace.test', 'nominatim.openstreetmap.org', last]);
});

it.each([
  ['obs.cheqzone.com', 'photon.komoot.io'],
  ['insights.sitesearch360.com', 'photon.komoot.io'],
  ['zdbb.net', 'zdbb.net'],
  ['photon.komoot.io', 'photon.komoot.io'],
])('local place selection with %s', (third, expected) => {
  const file = path.join(root, 'sites.json');
  fixtures([{id: 'local', request: 'Find a lactation consultant'}], `
    const hosts = ['provider.test', 'nominatim.openstreetmap.org', '${third}', 'photon.komoot.io'];
    if (path.endsWith('/intent')) return ok({intent: {labels: ['health'], language: 'en',
      resultKind: 'place', location_needed: true}, candidates: []});
    if (path.endsWith('/route')) return ok({servers: hosts.map(apiHost =>
      ({apiHost, tools: [{name: apiHost === 'photon.komoot.io' ? 'search_places_near' : 'search'}]}))});
    if (path.endsWith('/prepare')) {
      require('node:fs').writeFileSync(${JSON.stringify(file)}, JSON.stringify(body.sites));
      return ok({sites: body.sites.map(apiHost => ({apiHost, tools: ['search']})), form: []});
    }
  `);
  expect(run('e2e.ts', '--id=local', '--site-budget=3', '--through=prepare').status).toBe(0);
  expect(JSON.parse(fs.readFileSync(file))).toEqual(['provider.test', 'nominatim.openstreetmap.org', expected]);
});

test('dating app search keeps the app catalog within the hint cap', () => {
  const { routeHosts } = require('../../src/lib/routeHosts');
  const hints = hosts => routeHosts('dating_app_search', hosts, ['online-dating']);
  const store = 'itunes.apple.com';
  expect(hints([])).toEqual([store]);
  expect(hints(['boo.world'])).toEqual(['boo.world', store]);
  expect(hints(['a','b','c',store])).toEqual(['a','b',store,'c']);
  expect(hints([store])).toEqual([store]);
  expect(routeHosts('dating_profile_advice', [], ['online-dating'])).toEqual([]);
});

test('product selection swaps analytics only for a routed named catalog', () => {
  const { preferProductSearch } = require('../../src/lib/routeHosts');
  const catalog = 'gdx-api.costco.com';
  const picked = ['first', 'smetrics.costco.com', 'third'];
  const servers = [{apiHost: catalog, tools: [{name: 'search_products'}]}];
  expect(preferProductSearch(picked, [catalog], servers)).toEqual(['first', catalog, 'third']);
  expect(preferProductSearch(picked, [], servers)).toEqual(picked);
  expect(preferProductSearch(picked, [catalog], [])).toEqual(picked);
  expect(preferProductSearch([catalog, ...picked], [catalog], servers)).toEqual([catalog, ...picked]);
});

test('local study groups can replace a locale-only third site with nearby search', () => {
  const { preferStudyGroupSearch } = require('../../src/lib/routeHosts');
  const bible = 'www.bible.com';
  const photon = 'photon.komoot.io';
  const picked = ['nominatim.openstreetmap.org', 'sxodim.com', bible];
  const servers = [
    { apiHost: bible, tools: [{ name: 'get_preferred_locale' }] },
    { apiHost: photon, tools: [{ name: 'search_places_near' }] },
  ];
  expect(preferStudyGroupSearch(picked, [], servers)).toEqual([...picked.slice(0, 2), photon]);
  expect(preferStudyGroupSearch(picked, [bible], servers)).toEqual(picked);
  expect(preferStudyGroupSearch(picked, [], servers.slice(0, 1))).toEqual(picked);
  servers[0].tools.push({ name: 'search_groups' });
  expect(preferStudyGroupSearch(picked, [], servers)).toEqual(picked);
});

test.each([
  ['search_articles', 'www.elektra.mx', 'search_products'],
  ['list_newsletter_save', 'bffmobilesite.cdiscount.com', 'list_search_suggestions'],
])('product selection replaces a third site limited to %s', (tool, host, search) => {
  const { preferProductSearch } = require('../../src/lib/routeHosts');
  const picked = ['first', 'second', 'third'];
  const servers = [
    {apiHost: 'third', tools: [{name: tool}]},
    {apiHost: host, tools: [{name: search}]},
  ];
  expect(preferProductSearch(picked, [host], servers)).toEqual(['first', 'second', host]);
  expect(preferProductSearch(picked, [], servers)).toEqual(picked);
  expect(preferProductSearch(picked, ['third', host], servers)).toEqual(picked);
  servers[0].tools.push({name: 'search_products'});
  expect(preferProductSearch(picked, [host], servers)).toEqual(picked);
});

test('design articles use article search in place of the similar-products API', () => {
  const { routeHosts } = require('../../src/lib/routeHosts');
  const store = 'api.advanced-store.com';
  const wiki = 'en.wikipedia.org';
  const labels = ['design-inspiration', 'articles'];
  const hints = (hosts, kind = 'article') =>
    routeHosts('lighting_ideas', hosts, labels, kind).slice(0, 3);
  expect(hints(['a', store, 'b'])).toEqual(['a', wiki, 'b']);
  expect(hints([store, 'a', 'b', wiki])).toEqual([wiki, 'a', 'b']);
  expect(hints(['a', 'b', 'c', store])).toEqual(['a', 'b', 'c']);
  expect(hints([store], 'product')).toEqual([store]);
  expect(hints(['a'])).toEqual(['a']);
});

it.each(['search_articles', 'list_events'])('Vietnamese article alternative with %s', tool => {
  const file = path.join(root, 'sites.json');
  fixtures([{id: 'news', lang: 'vi', request: 'Dấu hiệu mối mọt'}], `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['articles'],
      language: 'vi', resultKind: 'article', location_needed: false}});
    if (path.endsWith('/route')) return ok({servers:
      ['thanhnien.vn','en.wikipedia.org','vi.wikipedia.org','vietnamnet.vn'].map(apiHost =>
        ({apiHost, tools: [{name: apiHost === 'vietnamnet.vn' ? '${tool}' : 'search_articles'}]}))});
    if (path.endsWith('/prepare')) {
      require('node:fs').writeFileSync(${JSON.stringify(file)}, JSON.stringify(body.sites));
      return ok({sites: body.sites.map(apiHost => ({apiHost, tools: ['search']})), form: []});
    }
  `);
  expect(run('e2e.ts', '--id=news', '--site-budget=3', '--through=prepare').status).toBe(0);
  expect(JSON.parse(fs.readFileSync(file))).toEqual(['thanhnien.vn',
    tool === 'search_articles' ? 'vietnamnet.vn' : 'en.wikipedia.org', 'vi.wikipedia.org']);
});

test('city place search keeps a named map provider over a third storefront', () => {
  const { preferNamedPlaceSearch } = require('../../src/lib/routeHosts');
  const picked = ['first', 'second', 'shop'];
  const servers = [
    { apiHost: 'shop', tools: [{ name: 'get_product' }, { name: 'add_cart_item' }] },
    { apiHost: 'map', tools: [{ name: 'search_places' }] },
  ];
  const select = (named, sites = picked) => preferNamedPlaceSearch(sites, named, servers);
  expect(select(['map'])).toEqual(['first', 'second', 'map']);
  expect(select([])).toEqual(picked);
  expect(select(['map', 'shop'])).toEqual(picked);
  expect(select(['map'], ['map', 'second', 'shop'])).toEqual(['map', 'second', 'shop']);
  expect(select(['map'], picked.slice(0, 2))).toEqual(picked.slice(0, 2));
  servers[0].tools.push({ name: 'search_stores' });
  expect(select(['map'])).toEqual(picked);
});

test('fashion search replaces a cart-only third pick when a searchable catalog is routed', () => {
  const { preferProductSearch } = require('../../src/lib/routeHosts');
  const picked = ['first', 'second', 'third'];
  const catalog = 'search.vestiairecollective.com';
  const cart = { apiHost: 'third', tools: [{ name: 'list_firefly_vuestore_cart' }] };
  const servers = [cart, { apiHost: catalog, tools: [{ name: 'search_products' }] }];
  const select = (labels = ['fashion']) => preferProductSearch(picked, picked, servers, labels);
  expect(select()).toEqual(['first', 'second', catalog]);
  expect(select(['electronics'])).toEqual(picked);
  cart.tools.push({ name: 'search_products' });
  expect(select()).toEqual(picked);
});

it('recalls project search for tattoo ideas only when provider hints are missing', () => {
  const { routeHosts } = require('../../src/lib/routeHosts');
  const labels = ['articles', 'recommendations', 'community', 'search'];
  expect(routeHosts('tattoo_ideas', [], labels, 'article')).toEqual(['artstation.com']);
  expect(routeHosts('tattoo_ideas', ['www.behance.net'], labels, 'article')).toEqual(['www.behance.net']);
  expect(routeHosts('tattoo_price', [], labels, 'article')).toEqual([]);
  expect(routeHosts('tattoo_ideas', [], labels, 'place')).toEqual([]);
});

test('community sports directory searches trade unnamed fixtures for nearby search', () => {
  const { preferNearbySearch } = require('../../src/lib/routeHosts');
  const fixtures = 'www.thesportsdb.com';
  const nearby = 'photon.komoot.io';
  const servers = [{ apiHost: nearby, tools: [{ name: 'search_places_near' }] }];
  const labels = ['sports', 'community', 'business-directory'];
  const picks = ['first', fixtures, 'third'];
  expect(preferNearbySearch(picks, ['third'], servers, labels)).toEqual(['first', nearby, 'third']);
  expect(preferNearbySearch(picks, [fixtures], servers, labels)).toEqual(picks);
  expect(preferNearbySearch(picks, [], servers, ['sports'])).toEqual(picks);
  expect(preferNearbySearch(picks, [], [], labels)).toEqual(picks);
});

test('sports products use a named catalog when the shortlist missed every hint', () => {
  const { preferProductSearch } = require('../../src/lib/routeHosts');
  const picked = ['www.thesportsdb.com', 'second', 'third'];
  for (const [apiHost, names] of [
    ['www.billiger.de', ['search_products']],
    ['www.decathlon.es', ['list_listing_suggestions', 'get_listing']],
  ]) {
    const servers = [{apiHost, tools: names.map(name => ({name}))}];
    const select = named => preferProductSearch(picked, named, servers, ['sports']);
    expect(select([apiHost])).toEqual([apiHost, 'second', 'third']);
    expect(select([])).toEqual(picked);
    expect(select(['third', apiHost])).toEqual(picked);
    expect(preferProductSearch(picked, [apiHost], servers)).toEqual(picked);
    servers[0].tools.pop();
    expect(select([apiHost])).toEqual(picked);
  }
});

test('named product autocomplete replaces an article-only deals widget', () => {
  const { preferProductSearch } = require('../../src/lib/routeHosts');
  const widget = 'hawk.digitalcameraworld.com';
  const picked = [widget, 'second', 'third'];
  const servers = [
    { apiHost: widget, tools: [{ name: 'get_product_deals_widget' }] },
    { apiHost: 'allo.ua', tools: [{ name: 'list_ua_catalogsearch_ajax_suggest' }] },
  ];
  const select = named => preferProductSearch(picked, named, servers);
  expect(select(['allo.ua'])).toEqual(['allo.ua', 'second', 'third']);
  expect(select([])).toEqual(picked);
  expect(select([widget, 'allo.ua'])).toEqual(picked);
  servers[0].tools.push({ name: 'search_products' });
  expect(select(['allo.ua'])).toEqual(picked);
});

test('photo app discovery includes app search within the three route hints', () => {
  const { routeHosts } = require('../../src/lib/routeHosts');
  const store = 'itunes.apple.com';
  const hints = (intent, hosts, what) =>
    routeHosts(intent, hosts, ['photo-editing'], 'product', what).slice(0, 3);
  const editors = ['www.photopea.com', 'www.iloveimg.com', 'pictorx.com'];
  expect(hints('photo_editing', editors, 'trovare le migliori app per modificare foto'))
    .toEqual([store, ...editors.slice(0, 2)]);
  expect(hints('app_search', ['www.tecmundo.com.br'], 'encontrar aplicativos'))
    .toEqual([store, 'www.tecmundo.com.br']);
  expect(hints('photo_editing', editors, 'modificare foto')).toEqual(editors);
  expect(hints('app_search', [store, 'pixlr.com'])).toEqual([store, 'pixlr.com']);
});

test('place search replaces LibraryThing activity tools only with routed nearby search', () => {
  const { preferNamedPlaceSearch } = require('../../src/lib/routeHosts');
  const catalog = 'www.librarything.com';
  const nearby = 'photon.komoot.io';
  const picked = ['map', catalog, 'portal'];
  const activity = { apiHost: catalog, tools: [{ name: 'create_ajax_index_recent_activity' }] };
  const servers = [activity, { apiHost: nearby, tools: [{ name: 'search_places_near' }] }];
  expect(preferNamedPlaceSearch(picked, ['portal'], servers)).toEqual(['map', nearby, 'portal']);
  expect(preferNamedPlaceSearch(picked, [catalog], servers)).toEqual(picked);
  expect(preferNamedPlaceSearch(picked, [], [activity])).toEqual(picked);
  activity.tools.push({ name: 'search_places' });
  expect(preferNamedPlaceSearch(picked, [], servers)).toEqual(picked);
});

it('preserves marketplace discovery and supplied publishing providers', () => {
  const { routeHosts } = require('../../src/lib/routeHosts');
  const hints = (hosts, labels, kind = 'article') =>
    routeHosts('platform_comparison', hosts, labels, kind);
  const labels = ['self-publishing', 'ebooks', 'publishing', 'books'];
  expect(hints([], [...labels, 'audiobooks', 'marketplace'])).toEqual([]);
  expect(hints(['example.org'], labels)).toEqual(['example.org']);
  expect(hints([], labels, 'product')).toEqual([]);
  expect(hints([], ['trading-cards', 'articles', 'knowledge-base', 'card-games', 'shopping', 'product-catalog'])).toEqual([]);
});

it('carries structured intent and all three source methods into planning', () => {
  const file = path.join(root, 'mixed.json');
  fixtures([{ id: 'mixed', request: 'Compare data sources' }], `
    if (path.endsWith('/intent')) return ok({
      intent: {intent:'compare', labels:['economic-indicators'], language:'en', query:'GDP'},
      targetCountry:'GB',
      candidates:[
        {apiHost:'learn.microsoft.com',executionMethod:'site_mcp'},
        {apiHost:'api.worldbank.org',executionMethod:'free_api'},
        {apiHost:'one.example',executionMethod:'site_api'},
        {apiHost:'two.example',executionMethod:'site_api'}
      ]
    });
    if (path.endsWith('/route')) {
      require('node:fs').writeFileSync(${JSON.stringify(file)},JSON.stringify(body));
      return ok({servers:body.knownHosts.map(apiHost=>({apiHost,tools:[{name:'lookup'}]}))});
    }
    if (path.endsWith('/prepare')) return ok({sites:body.sites.map(apiHost=>({apiHost,tools:['lookup']})),form:[]});
  `);
  const res=run('e2e.ts','--id=mixed','--through=prepare');
  expect(res.status).toBe(0);
  expect(JSON.parse(fs.readFileSync(file,'utf8'))).toMatchObject({
    intent:{query:'GDP'},targetCountry:'GB',
    knownHosts:['one.example','two.example','learn.microsoft.com','api.worldbank.org'],
  });
});

test.each(['de', 'fr', 'es', 'it', 'pt', 'ko', 'zh-hant', 'zh', 'th', 'vi', 'uk', 'ru', 'en', 'sv', 'ja'])(
  'reports insecure results beyond the sample without URL secrets in %s', lang => {
  fixtures([{ id: 'item', request: 'Camera', lang }], `
    if (path.endsWith('/intent')) return ok({intent: {labels: ['shopping'], language: '${lang}'}});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    if (path.endsWith('/prepare')) return ok({sites: [{apiHost: 'example.test', tools: ['search']}], form: []});
    if (path.endsWith('/runs')) return new Response([
      ...Array.from({length: 6}, (_, i) => ({type: 'data-result', data: {
        apiHost: 'example.test', title: 'Camera', fields: [],
        source: {callId: 'c1', tool: 'search', endpoint: 'GET /private', itemPath: 'items[5]'},
        pageUrl: i === 5 ? 'http://example.test/private?token=secret' : '',
      }})),
      {type: 'data-run', data: {status: 'done'}},
    ].map(part => 'data: ' + JSON.stringify(part) + '\\n\\n').join(''));
  `);
  const result = run('e2e.ts', '--id=item');
  expect(result.stdout).toContain('✗ page URLs are https');
  expect(result.stdout).toContain('"resultIndex":5,"origin":"http://example.test","sourceTool":"search"');
  expect(result.stdout).not.toContain('token=secret');
});

it.each([true, false])('uses Photon for concert locality and venue pins (available: %s)', available => {
  const report = path.join(root, 'report.json');
  fixtures([{ id: 'concert', request: 'Find concerts near me', location: { latitude: 37.78, longitude: -122.42 } }], `
    const feature = properties => ({geometry: {type: 'Point', coordinates: [-122.43, 37.78]}, properties});
    if (path.endsWith('/intent')) return ok({intent: {
      intent: 'concert_search', labels: ['concerts'], slots: [], resultKind: 'generic', selection: 'all',
      query: 'concerts nearby', what: 'Find concerts', how: null, when: null, who: null, why: null,
      where: {kind: 'current', places: []}, location_needed: true, language: 'en'
    }});
    if (path.endsWith('/route')) return ok({servers: [{apiHost: 'example.test', tools: []}]});
    if (path.endsWith('/photon/reverse')) {
      const query = new URL(url).searchParams;
      if (query.get('lat') !== '37.78' || query.get('lon') !== '-122.42' ||
          new Headers(init.headers).get('Authorization') !== 'Bearer offline-test')
        throw new Error('Invalid Photon reverse lookup');
      return ${available} ? Response.json({features: [feature({city: 'San Francisco'})]}) : fail(503, 'Photon unavailable');
    }
    if (path.endsWith('/prepare')) {
      if (${available} && body.intent.where.places[0]?.name !== 'San Francisco')
        throw new Error('Prepare did not receive the Photon locality');
      return ok({sites: [{apiHost: 'example.test', tools: ['concerts']}], form: [
        {name: 'city', type: 'text', label: 'City', required: true, default: 'New York'}
      ]});
    }
    if (path.endsWith('/runs')) {
      if (body.inputs.city !== 'San Francisco') throw new Error('Run did not receive the Photon city');
      return new Response([
        {type: 'data-result', data: {id: '1', apiHost: 'example.test', title: 'A live concert in San Francisco',
          summary: 'A local music event', fields: [{label: 'Venue', value: 'The Fillmore'}], pageUrl: ''}},
        {type: 'data-run', data: {status: 'done'}},
      ].map(part => 'data: ' + JSON.stringify(part) + '\\n\\n').join(''));
    }
    if (path.endsWith('/photon/api')) {
      if (new URL(url).searchParams.get('q') !== 'The Fillmore, San Francisco')
        throw new Error('Unexpected venue lookup');
      return Response.json({features: [feature({name: 'The Fillmore', city: 'San Francisco', type: 'house'})]});
    }
    if (path.endsWith('/context')) return ok({manifest: {siteOrigins: []}});
  `);
  const result = run('e2e.ts', '--id=concert', '--report=' + report);
  if (result.status !== (available ? 0 : 1)) throw new Error(result.stdout + result.stderr);
  const outcome = JSON.parse(fs.readFileSync(report));
  if (available) expect(outcome.mapPins).toBe(1);
  else expect(outcome.formAsks).toEqual(['city']);
});
