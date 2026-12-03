import type { KeyProvider } from '@sudobility/raidr_agent_types';
import { indexByHost } from '../keyProviders';

const providers: KeyProvider[] = [
  {
    apiHost: 'api.weather.example',
    title: 'Weather',
    description: 'Weather data.',
    authStyle: 'query',
    keyUrl: 'https://weather.example/keys',
  },
  { apiHost: 'api.movies.example', title: 'Movies', authStyle: 'query' },
];

describe('indexByHost', () => {
  it('looks up providers case-insensitively and trims', () => {
    const byHost = indexByHost(providers);
    expect(byHost('API.WEATHER.EXAMPLE')?.title).toBe('Weather');
    expect(byHost('  api.movies.example ')?.title).toBe('Movies');
  });

  it('returns undefined for an unknown host', () => {
    expect(indexByHost(providers)('nope.example')).toBeUndefined();
    expect(indexByHost([])('api.weather.example')).toBeUndefined();
  });
});
