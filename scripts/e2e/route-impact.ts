// Compare the same archived requests before and after a routing change.
// Never issue a live request or infer a result from a changed route.
import { instructionIntent } from '../../src/lib/discoverySettings';
import {readFileSync} from 'node:fs';
import {catalogHints, preferReadTools, rankLocalDirectory, routeHosts} from '../../src/lib/routeHosts';
import {defaultSites} from '../../src/lib/siteBudget.json';
import {requestLanguage} from '../../src/lib/requestLanguage';
import {historyRange} from '../../src/lib/historyRange';
import {craftIntent} from '../../src/lib/craftIntent';

type Input = {
  id: string; request: string; lang: string; country: string;
  passed: boolean; evidence: 'partial' | 'plan';
  intent: Parameters<typeof catalogHints>[1] & {what?: string; when?: {start?: string; end?: string}};
  hosts: string[];
  servers: {apiHost: string; tools: {name: string}[]}[];
};

function route(row: Input) {
  const {hosts, country, request} = row;
  const intent = requestLanguage(historyRange(instructionIntent(craftIntent(row.intent, request), request), request), request, row.lang);
  const input = {...intent, requestText: request};
  const hints = catalogHints(routeHosts(intent.intent, hosts, intent.labels, intent.resultKind,
    intent.what, intent.language, request), input, country, defaultSites).slice(0, defaultSites);
  const selected = preferReadTools(rankLocalDirectory(row.servers, intent, country), input, hosts)
    .slice(0, defaultSites).map(s => s.apiHost);
  return {hints, selected};
}

const [input, baseline] = process.argv.slice(2);
const cases: Input[] = JSON.parse(readFileSync(input, 'utf8'));
const earlier = baseline && JSON.parse(readFileSync(baseline, 'utf8'));
const results = cases.map(row => ({id: row.id, ...route(row)}));
if (!earlier) {
  process.stdout.write(JSON.stringify(results));
} else {
  if (earlier.length !== results.length) throw Error('Use the same inputs for both runs');
  const changes = results.flatMap((after, index) => {
    const before = earlier[index];
    if (before.id !== after.id) throw Error('Route input order changed');
    if (JSON.stringify(before) === JSON.stringify(after)) return [];
    const {id, passed, evidence, request} = cases[index];
    return [{id, passed, evidence, request, before, after}];
  });
  process.stdout.write(JSON.stringify(changes, null, 2));
}
