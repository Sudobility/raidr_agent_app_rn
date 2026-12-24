import { judgePrompt, judgeRelevance, parseVerdict } from '../e2e-judge';

const results = Array.from({ length: 12 }, (_, i) => ({
  site: 'shop.example.com',
  title: `Item ${i + 1}`,
  summary: 'x'.repeat(400),
}));

describe('judgePrompt', () => {
  it('shows the request and at most eight shortened results', () => {
    const prompt = judgePrompt('Cheap stand mixers', results);
    expect(prompt).toContain('Request: Cheap stand mixers');
    expect(prompt).toContain('8. [shop.example.com] Item 8');
    expect(prompt).not.toContain('Item 9');
    expect(prompt).not.toContain('x'.repeat(241));
  });
});

describe('parseVerdict', () => {
  it('reads the verdict out of a chatty reply and bounds the count', () => {
    expect(parseVerdict('Sure:\n{"answers": true, "relevant": 11, "reason": "All mixers."}', 8))
      .toEqual({ answers: true, relevant: 8, of: 8, reason: 'All mixers.' });
  });

  it('gives nothing for a reply without one', () => {
    expect(parseVerdict('I cannot tell.', 3)).toBeNull();
    expect(parseVerdict('{"answers": "yes"}', 3)).toBeNull();
  });
});

describe('judgeRelevance', () => {
  it('returns the verdict, or the reason there is none', async () => {
    await expect(judgeRelevance('q', results.slice(0, 2),
      async () => '{"answers": false, "relevant": 0, "reason": "Articles only."}'))
      .resolves.toEqual({ answers: false, relevant: 0, of: 2, reason: 'Articles only.' });
    await expect(judgeRelevance('q', results, async () => { throw new Error('timed out'); }))
      .resolves.toEqual({ error: 'timed out' });
    await expect(judgeRelevance('q', results, async () => 'no json'))
      .resolves.toEqual({ error: 'The judge gave no verdict' });
  });
});
