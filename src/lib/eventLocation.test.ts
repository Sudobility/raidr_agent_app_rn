import { agentPhoton, withCurrentSearchCity } from './photon';
import type { RaidrAgentClient } from '@sudobility/raidr_agent_client';
import type { AgentIntent, ResultItem } from '@sudobility/raidr_agent_types';
import {
  groundEventIntent,
  locateVenue,
  nearbyEventResults,
  nearbyEventRadiusKm,
  venueLookup,
} from './eventLocation';

const client = {
  runsUrl: () => 'https://agent.example/api/v1/runs',
} as RaidrAgentClient;
const getToken = async () => 'test-token';
const position = { latitude: 37.78, longitude: -122.42 };
const intent: AgentIntent = {
  intent: 'concert_search', labels: ['music', 'concerts'], slots: [],
  what: 'find concerts', query: 'concerts nearby', location_needed: true,
  where: { kind: 'current', places: [] }, resultKind: 'generic',
  selection: 'all', when: null, who: null, how: null, why: null,
};
const result: ResultItem = {
  id: 'concert', apiHost: 'events.example', siteTitle: 'Events',
  title: 'Concert', summary: '', sourceUrl: '', pageUrl: '', imageUrl: '',
  recipe: null,
  fields: [{ label: 'Venue Name', value: 'The Fillmore' }, { label: 'City', value: 'San Francisco' }],
};

const feature = (longitude: number, latitude: number, properties: Record<string, string>) => ({
  geometry: { type: 'Point', coordinates: [longitude, latitude] },
  properties,
});
const reply = (...features: ReturnType<typeof feature>[]) =>
  ({ ok: true, json: async () => ({ features }) } as Response);
const oldFetch = global.fetch;
const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});
afterEach(() => {
  global.fetch = oldFetch;
});

test('grounds the nearby concert query in the permitted device location before searching', async () => {
  fetchMock.mockResolvedValue(reply(feature(-122.42, 37.78, {
    city: 'San Francisco', state: 'California', country: 'United States',
  })));
  const grounded = await groundEventIntent(agentPhoton(client, getToken), intent, position);
  expect(fetchMock).toHaveBeenCalledWith(
    'https://agent.example/api/v1/photon/reverse?lat=37.78&lon=-122.42&limit=3',
    expect.objectContaining({ headers: { Authorization: 'Bearer test-token' } })
  );
  expect(grounded).toMatchObject({
    location_needed: true,
    query: 'concerts near San Francisco, California, United States',
    where: { kind: 'current', places: [{ name: 'San Francisco, California, United States', role: 'area' }] },
    how: expect.stringContaining('venue name'),
  });
  expect(await groundEventIntent(agentPhoton(client, getToken), grounded, position)).toEqual(grounded);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect((await withCurrentSearchCity([
    { name: 'city', label: 'City', type: 'text', required: true },
    { name: 'venue_city', label: 'Venue city', type: 'text', required: false, default: 'Oakland' },
    { name: 'location', label: 'City or area', type: 'select', required: true, default: 'nyc',
      options: [{ label: 'San Francisco', value: 'sf' }, { label: 'New York', value: 'nyc' }] },
  ], grounded, agentPhoton(client, getToken), position)).map(field => field.default)).toEqual([
    'San Francisco', 'San Francisco', 'sf',
  ]);
});

test('explicit named searches and runs without a permitted fix do not reverse-geocode', async () => {
  const named: AgentIntent = {
    ...intent, location_needed: false, where: { kind: 'place', places: [{ name: 'Paris' }] },
  };
  expect(await groundEventIntent(agentPhoton(client, getToken), named, position)).toBe(named);
  expect(await groundEventIntent(agentPhoton(client, getToken), intent, undefined)).toBe(intent);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('geocodes the venue and rejects a similarly named venue in the wrong city', async () => {
  fetchMock.mockResolvedValue(reply(
    feature(-118.29, 34.05, { name: 'The Fillmore', city: 'Los Angeles', type: 'house' }),
    feature(-122.43, 37.78, { name: 'The Fillmore', city: 'San Francisco', type: 'house' })
  ));
  const venue = venueLookup(result);
  expect(venue?.query).toBe('The Fillmore, San Francisco');
  expect(await locateVenue(agentPhoton(client, getToken), venue!))
    .toEqual({ latitude: 37.78, longitude: -122.43 });
});

test('uses a matching street address when a venue has no name', async () => {
  const venue = venueLookup({ ...result, fields: [
    { label: 'Venue Address', value: '1805 Geary Blvd' },
    { label: 'City', value: 'San Francisco' },
  ] })!;
  fetchMock.mockResolvedValue(reply(feature(-122.43, 37.78, {
    street: 'Geary Boulevard', housenumber: '1805', city: 'San Francisco', type: 'house',
  })));
  expect(await locateVenue(agentPhoton(client, getToken), venue)).toEqual({ latitude: 37.78, longitude: -122.43 });
});

test('rejects city centroids and ambiguous venue matches', async () => {
  const venue = venueLookup({ ...result, fields: [{ label: 'Venue', value: 'The Fillmore' }] })!;
  fetchMock.mockResolvedValueOnce(reply(feature(-122.42, 37.78, { name: 'The Fillmore', type: 'city' })));
  expect(await locateVenue(agentPhoton(client, getToken), venue)).toBeNull();
  fetchMock.mockResolvedValueOnce(reply(
    feature(-118.29, 34.05, { name: 'The Fillmore', type: 'house' }),
    feature(-122.43, 37.78, { name: 'The Fillmore', type: 'house' })
  ));
  expect(await locateVenue(agentPhoton(client, getToken), venue)).toBeNull();
  expect(venueLookup({ ...result, fields: [{ label: 'City', value: 'San Francisco' }] })).toBeNull();
});

test('nearby answers keep local pins and exclude distant and unverified events', () => {
  const local = { ...result, location: { latitude: 37.78, longitude: -122.43 } };
  const remote = { ...result, id: 'remote', location: { latitude: 51.50, longitude: -0.12 } };
  expect(nearbyEventResults([result, local, remote], position)).toEqual([local]);
});

test('uses an explicit distance in place of the default nearby range', () => {
  const radius = nearbyEventRadiusKm({ ...intent, how: 'within 5 miles' });
  expect(radius).toBeCloseTo(8.04672);
  const local = { ...result, location: { latitude: 37.78, longitude: -122.43 } };
  const acrossTheBay = { ...result, id: 'bay', location: { latitude: 37.8, longitude: -122.27 } };
  expect(nearbyEventResults([local, acrossTheBay], position, radius)).toEqual([local]);
});
