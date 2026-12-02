import { API_PROVIDERS, providerForHost } from '../apiProviders';

describe('apiProviders registry', () => {
  it('covers Yelp and Google Places', () => {
    expect(providerForHost('api.yelp.com')?.name).toBe('Yelp Fusion');
    expect(providerForHost('places.googleapis.com')?.name).toBe(
      'Google Places'
    );
  });

  it('has a unique, normalized host and an https key link for every provider', () => {
    const hosts = new Set<string>();
    for (const p of API_PROVIDERS) {
      expect(p.apiHost).toBe(p.apiHost.toLowerCase());
      expect(hosts.has(p.apiHost)).toBe(false);
      hosts.add(p.apiHost);
      expect(p.keyUrl.startsWith('https://')).toBe(true);
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.blurb.length).toBeGreaterThan(0);
    }
  });

  it('matches hosts case-insensitively and returns null for unknown hosts', () => {
    expect(providerForHost('API.YELP.COM')?.apiHost).toBe('api.yelp.com');
    expect(providerForHost('example.com')).toBeNull();
  });
});
