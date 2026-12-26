import type { RaidrAgentClient, TokenGetter } from '@sudobility/raidr_agent_client';
import type { AgentIntent, FormField } from '@sudobility/raidr_agent_types';
import type { Coordinates } from '../stores/runFlowStore';
import { validCoordinates } from './resultLocation';

type PhotonProperties = Record<string, unknown>;
export interface PhotonPlace {
  point: Coordinates;
  properties: PhotonProperties;
}

export const photonProperty = (properties: PhotonProperties, key: string): string =>
  typeof properties[key] === 'string' ? properties[key].trim() : '';

export type PhotonLookup = (
  path: 'api' | 'reverse',
  parameters: Record<string, string>,
  signal?: AbortSignal
) => Promise<PhotonPlace[] | null>;

/** The signed-in API proxy attaches the operator's Photon key server-side. */
export function createPhotonLookup(apiRoot: string, getToken: TokenGetter): PhotonLookup {
  return async (path, parameters, signal) => {
    const token = await getToken();
    if (!token) return null;
    const query = Object.entries(parameters)
      .map(([key, value]) => key + '=' + encodeURIComponent(value))
      .join('&');
    const response = await fetch(apiRoot.replace(/\/$/, '') + '/photon/' + path + '?' + query, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!Array.isArray(data?.features)) return null;
    return data.features.flatMap((feature: {
      geometry?: { type?: string; coordinates?: unknown[] };
      properties?: PhotonProperties;
    } | null) => {
      if (feature?.geometry?.type !== 'Point' || !Array.isArray(feature.geometry.coordinates)) return [];
      const [longitude, latitude] = feature.geometry.coordinates;
      const point = { latitude, longitude };
      return validCoordinates(point) && feature.properties && typeof feature.properties === 'object'
        ? [{ point, properties: feature.properties }]
        : [];
    });
  };
}

export function agentPhoton(client: Pick<RaidrAgentClient, 'runsUrl'>, getToken: TokenGetter): PhotonLookup {
  return createPhotonLookup(client.runsUrl().replace(/\/runs$/, ''), getToken);
}

export function reversePhoton(lookup: PhotonLookup, position: Coordinates, signal?: AbortSignal) {
  if (!validCoordinates(position)) return Promise.resolve(null);
  return lookup('reverse', {
    lat: String(position.latitude), lon: String(position.longitude), limit: '3',
  }, signal);
}

export function photonCity(place: PhotonPlace): string {
  const { properties } = place;
  return photonProperty(properties, 'city') ||
    (['city', 'locality'].includes(photonProperty(properties, 'type')) ? photonProperty(properties, 'name') : '');
}

const cityLabel = /\b(?:city|town|locality|ville|stadt|ciudad|cidade|stad)\b|città|місто|город|都市|市区町村|城市|도시|เมือง|thành phố/iu;
const compoundLocation = /\bcity\s*(?:and|\/|,)\s*state\b|street address|postal code|postcode|zip code/i;

export function acceptsCity(field: FormField): boolean {
  if (compoundLocation.test(field.label)) return false;
  return /^(?:(?:event|venue)_)?city$/.test(field.name) ||
    (field.name === 'location' && cityLabel.test(field.label));
}

/** Prefill locality fields for searches using the permitted device location. */
export async function withCurrentSearchCity(
  fields: FormField[],
  intent: AgentIntent,
  lookup: PhotonLookup,
  position?: Coordinates,
  signal?: AbortSignal
): Promise<FormField[]> {
  if (!intent.location_needed || intent.where?.kind !== 'current' ||
      !validCoordinates(position)) return fields;
  const cityFields = fields.filter(field =>
    (field.type === 'text' || field.type === 'select') && acceptsCity(field));
  if (cityFields.length === 0) return fields;
  const knownCity = intent.where.places.find(place => place.role === 'area')?.name.split(',')[0]?.trim();
  const city = knownCity || (await reversePhoton(lookup, position, signal).catch(() => null))
    ?.map(photonCity).find(Boolean);
  return fields.map(field => {
    if (!cityFields.includes(field)) return field;
    if (field.type === 'text') return { ...field, default: city };
    const matching = city ? field.options?.filter(option =>
      option.label.trim().toLowerCase() === city.toLowerCase()) : undefined;
    return { ...field, default: matching?.length === 1 ? matching[0].value : undefined };
  });
}
