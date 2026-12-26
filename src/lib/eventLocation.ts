import type { AgentIntent, ResultItem } from '@sudobility/raidr_agent_types';
import type { Coordinates } from '../stores/runFlowStore';
import { hasResultCoordinates, validCoordinates } from './resultLocation';
import { photonCity, photonProperty, reversePhoton, type PhotonLookup } from './photon';

const DEFAULT_NEARBY_EVENT_KM = 80;

const eventLabel = /^(?:events?|local-events|live-(?:music|events)|music-events|concerts?|concert-tickets|event-tickets|ticketed-events|festivals|performances)$/;
const eventIntent = /(?:^|[-_])(?:concerts?|events?|live[-_]music|festival|gig)(?:[-_]|$)/;

export function isEventSearch(intent: AgentIntent | null | undefined): boolean {
  return !!intent && (intent.resultKind === 'generic' || intent.resultKind === 'place') &&
    (intent.labels.some(label => eventLabel.test(label)) || eventIntent.test(intent.intent));
}

export function isNearbyEventSearch(intent: AgentIntent | null | undefined): boolean {
  return !!intent?.location_needed && intent.where?.kind !== 'place' &&
    intent.where?.kind !== 'places' && isEventSearch(intent);
}

export function nearbyEventRadiusKm(intent: AgentIntent | null | undefined): number {
  const radiusSlot = intent?.slots.find(slot => /^(?:search_)?radius$/.test(slot.name))?.value;
  const distance = radiusSlot?.match(/^(\d+(?:\.\d+)?)\s*(km|kilomet(?:er|re)s?|mi|miles?)\b/i) ??
    [intent?.how, intent?.query].join(' ').match(
      /\b(?:within|radius(?: of)?)\s+(\d+(?:\.\d+)?)\s*(km|kilomet(?:er|re)s?|mi|miles?)\b/i
    );
  if (!distance || Number(distance[1]) <= 0) return DEFAULT_NEARBY_EVENT_KM;
  const inKm = Number(distance[1]) * (/^mi/i.test(distance[2]) ? 1.609344 : 1);
  return Number.isFinite(inKm) ? inKm : DEFAULT_NEARBY_EVENT_KM;
}

export async function groundEventIntent(
  lookup: PhotonLookup,
  intent: AgentIntent,
  position: Coordinates | undefined,
  signal?: AbortSignal
): Promise<AgentIntent> {
  if (!isNearbyEventSearch(intent) || !validCoordinates(position)) return intent;

  const places = intent.where?.places ?? [];
  let area = places.find(place => place.role === 'area')?.name;
  if (!area) {
    const found = await reversePhoton(lookup, position, signal).catch(() => null);
    for (const place of found ?? []) {
      const { properties } = place;
      const city = photonCity(place);
      if (!city) continue;
      area = [...new Set([city, photonProperty(properties, 'state'), photonProperty(properties, 'country')].filter(Boolean))]
        .join(', ').slice(0, 120);
      break;
    }
  }
  const constraint = `Search within ${nearbyEventRadiusKm(intent)} km of the device location. Include the venue name, street address, city, and venue coordinates when available.`;
  const suffix = area ? ` near ${area}` : '';
  const query = intent.query.replace(/\s+(?:nearby|near me|around me)[.!?]?$/i, '');
  const how = [intent.how, constraint].filter(Boolean).join(' ');
  return {
    ...intent,
    query: suffix && !intent.query.endsWith(suffix)
      ? query.slice(0, 300 - suffix.length) + suffix
      : intent.query,
    how: intent.how?.includes(constraint) || how.length > 300 ? intent.how : how,
    where: { kind: 'current', places: area ? [{ name: area, role: 'area' }] : [] },
  };
}

const labels = {
  venue: /^(?:(?:event|concert) )?(?:venue(?: name)?|location name|lieu|recinto|veranstaltungsort|会場|场馆|場館)$/iu,
  address: /^(?:(?:event|venue|street|full) )?(?:address|adresse|direcci[oó]n|anschrift|住所|地址)$/iu,
  location: /^(?:(?:event|concert) )?(?:location|place|ubicaci[oó]n|emplacement|ort|地点|地點|場所)$/iu,
  city: /^(?:venue )?(?:city|town|locality|ciudad|ville|stadt|城市|市区町村)$/iu,
  region: /^(?:state|region|province|state province|county)$/i,
  country: /^(?:country|country code)$/i,
};
const normalize = (value: string) =>
  value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export interface VenueLookup {
  query: string;
  name: string;
  address: string;
  city: string;
  region: string;
  country: string;
}

/** City-only listings can describe an area, but cannot identify a venue pin. */
export function venueLookup(item: ResultItem, area?: string): VenueLookup | null {
  const field = (pattern: RegExp) => item.fields.find(entry =>
    pattern.test(normalize(entry.label)) && !!entry.value.trim())?.value.trim() ?? '';
  const venue = field(labels.venue);
  const address = field(labels.address);
  const location = field(labels.location);
  const city = field(labels.city);
  const region = field(labels.region);
  const country = field(labels.country);
  const name = (venue || (!address && normalize(location) !== normalize(city) ? location : ''))
    .split(',')[0].trim();
  if (!name && !address) return null;
  const addressQuery = address || venue || location;
  const query = [...new Set([addressQuery, city, region, country, !city && !region && !country ? area : '']
    .filter((part): part is string => !!part))]
    .join(', ').slice(0, 300);
  return { query, name, address, city, region, country };
}


const streetAbbreviations: Record<string, string> = {
  ave: 'avenue', blvd: 'boulevard', dr: 'drive', hwy: 'highway', ln: 'lane',
  rd: 'road', st: 'street', ct: 'court', pl: 'place', pkwy: 'parkway',
};

function normalizeStreet(value: string): string {
  return normalize(value).split(' ').map(word => streetAbbreviations[word] ?? word).join(' ');
}

export async function locateVenue(
  lookup: PhotonLookup,
  venue: VenueLookup,
  signal?: AbortSignal,
  near?: Coordinates | null
): Promise<Coordinates | null> {
  const bias: Record<string, string> = validCoordinates(near) && !venue.city && !venue.region && !venue.country
    ? { lat: near.latitude.toFixed(2), lon: near.longitude.toFixed(2) }
    : {};
  const places = await lookup('api', { q: venue.query, limit: '5', ...bias }, signal);
  const matches = (places ?? []).filter(({ properties }) => {
    const matchesField = (expected: string, ...keys: string[]) => !expected ||
      keys.some(key => normalize(photonProperty(properties, key)) === normalize(expected));
    if (!matchesField(venue.city, 'city', 'locality', 'district') ||
        !matchesField(venue.region, 'state', 'county', 'district') ||
        !matchesField(venue.country, 'country', 'countrycode')) return false;
    const type = photonProperty(properties, 'type');
    if (['city', 'locality', 'district', 'county', 'state', 'country', 'street'].includes(type)) return false;
    const name = normalize(photonProperty(properties, 'name'));
    const street = normalizeStreet(photonProperty(properties, 'street'));
    const number = normalize(photonProperty(properties, 'housenumber'));
    const address = ` ${normalizeStreet(venue.address)} `;
    const matchesAddress = number && street &&
      (address.includes(` ${number} ${street} `) || address.includes(` ${street} ${number} `));
    const hasStreetNumber = /^\d+[a-z]?\s/i.test(venue.address.trim());
    return matchesAddress || (!hasStreetNumber && name && name === normalize(venue.name));
  });
  const first = matches[0];
  // Distinct venues that match the same evidence are ambiguous.
  return first && matches.every(match => distanceKm(first.point, match.point) <= 0.5)
    ? first.point
    : null;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

function distanceKm(from: Coordinates, to: Coordinates): number {
  const lat = radians(to.latitude - from.latitude);
  const lon = radians(to.longitude - from.longitude);
  const h = Math.sin(lat / 2) ** 2 +
    Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(lon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function nearbyEventResults(
  items: ResultItem[],
  position: Coordinates,
  radiusKm = DEFAULT_NEARBY_EVENT_KM
): ResultItem[] {
  return items.filter(item =>
    hasResultCoordinates(item) && distanceKm(position, item.location) <= radiusKm);
}
