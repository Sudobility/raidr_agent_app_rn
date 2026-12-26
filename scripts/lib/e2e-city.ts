import type { AgentIntent, FormField } from '@sudobility/raidr_agent_types';
import { photonCity, photonProperty, type PhotonPlace } from '../../src/lib/photon';

// Only use the current city for fields that explicitly accept it.
const city = /\b(?:city|stadt|ville|ciudad|cidade|stad)\b|città|місто|город|都市|市区町村|城市|도시|เมือง|thành phố/iu;
// A city of residence cannot establish a travel or shipping jurisdiction.
const jurisdiction = /visa|shipping|freight|customs|remittance|money_transfer|passport/;
const specific = /postal|postcode|zip code|city and state|street address|postleitzahl|código postal|郵便番号|邮编|郵遞區號|우편번호|รหัสไปรษณีย์|поштовий індекс/iu;

// A city in an example does not make a property address optional.
const address = /\b(?:address|adresse|anschrift|dirección|domicilio|indirizzo|endereço|adress|gatuadress)\b|адрес|ที่อยู่|주소|住所|地址|địa chỉ/iu;

type City = { city: string; cityLocal?: string };

export function scenarioCity(match: City | undefined,
  intent: { intent?: string | null; where?: unknown; labels?: readonly string[]; slots?: unknown },
  field: FormField): string | undefined {
  const eventCity = field.type === 'select' && field.name === 'city' &&
    field.default === undefined && intent.labels?.includes('events');
  const stayArea = field.name === 'location' &&
    ['accommodation_search', 'vacation_rental', 'hotel_booking'].includes(intent.intent ?? '') &&
    /城市、地区或地点|สถานที่ที่ต้องการพัก/u.test(field.label + ' ' + (field.description ?? ''));
  if (intent.labels?.includes('worldwide') || specific.test(field.label) ||
      (field.type !== 'text' && !eventCity) || !field.required ||
      (address.test(field.label) && !city.test(field.label)) ||
      !stayArea && !city.test(field.label + ' ' + (field.description ?? ''))) return;
  const where = intent.where as { kind?: string; places?: {role?: string; name?: string}[] } | null;
  const slots = intent.slots;
  if (!Array.isArray(slots) || slots.some(s =>
    /origin|location|pickup|departure_airport|departure_city/.test(s?.name))) return;
  const railOrBusFare = /^(fare_comparison|transport_price_comparison)$/.test(intent.intent ?? '') &&
    intent.labels?.some(label => label === 'train-tickets' || label === 'bus-tickets') &&
    where?.kind === 'place' && !!where.places?.[0]?.name?.trim() &&
    !slots.some(s => /station|address|airport|^from$/.test(s?.name));
  const departure = field.name === 'origin' &&
    (railOrBusFare || /^flight_(search|booking)$/.test(intent.intent ?? '')) &&
    where?.places?.length === 1 && where.places[0].role === 'destination';
  const local = (/^(?:location|city|event_city|venue_city)$/.test(field.name) || eventCity) && !!intent.intent &&
    !jurisdiction.test(intent.intent) &&
    (!where || where.kind === 'current') &&
    !slots.some(s => /destination|city|place|address|airport/.test(s?.name));
  if (!departure && !local) return;
  if (!match || (departure && [match.city, match.cityLocal].includes(where?.places?.[0].name ?? ''))) return;
  if (eventCity) {
    const options = field.options?.filter(option =>
      [match.cityLocal, match.city].includes(option.label.trim()));
    return options?.length === 1 ? options[0].value : undefined;
  }
  return match.cityLocal ?? match.city;
}

const geographicName = /(?:^|_)(?:location|city|town|place|venue|address|street|postal|postcode|zip|latitude|longitude|lat|lng|lon|coordinates|origin|destination|airport|station|country|countrycode|region|state|province|district|neighbou?rhood)(?:_|$)/i;
const geographicLabel = /\b(?:country|state|province|airport|station|coordinates|origin|destination|postal code|postcode|zip code|street|venue|city or area)\b/i;
const generalPlaceLabel = /^(?:(?:search|current|event|venue) )?(?:location|place)\b/i;

export function isPlaceField(field: FormField): boolean {
  return (geographicName.test(field.name) && !/(?:^|_)currency(?:_|$)/i.test(field.name)) ||
    city.test(field.label) || address.test(field.label) || geographicLabel.test(field.label) ||
    generalPlaceLabel.test(field.label.trim());
}

/** Use a named endpoint from the request directly. A type-specific field still needs its own evidence. */
function namedPlace(intent: AgentIntent, field: FormField): string | undefined {
  if (field.type !== 'text' || !/^(?:city|location|place|origin|destination|departure_city|arrival_city)$/.test(field.name) ||
      address.test(field.label) || specific.test(field.label)) return;
  const role = /^(?:origin|departure_city)$/.test(field.name) ? 'origin' :
    /^(?:destination|arrival_city)$/.test(field.name) ? 'destination' : 'area';
  const place = intent.where?.places.find(value => value.role === role) ??
    (role === 'area' && intent.where?.kind === 'place' && intent.where.places.length === 1 &&
      !intent.where.places[0].role ? intent.where.places[0] : undefined);
  return intent.where?.kind === 'current' ? undefined : place?.name;
}

/** Fill geographic fields from the typed request or a Photon fix. Unknown fields stay open. */
export function scenarioPlace(
  places: PhotonPlace[],
  intent: AgentIntent,
  field: FormField
): string | undefined {
  const named = namedPlace(intent, field);
  if (named) return named;
  const cityName = places.map(photonCity).find(Boolean) ??
    (intent.where?.kind === 'current'
      ? intent.where.places.find(place => place.role === 'area')?.name.split(',')[0]?.trim()
      : undefined);
  const cityValue = scenarioCity(cityName ? { city: cityName } : undefined, intent, field);
  if (cityValue) return cityValue;
  if (field.type !== 'text' || intent.where?.kind !== 'current' || jurisdiction.test(intent.intent)) return;
  let key: string | undefined;
  if (/^(?:zip(?:_code)?|post_?code|postal_code)$/.test(field.name)) key = 'postcode';
  if (/^(?:state|region|province)$/.test(field.name)) key = 'state';
  if (field.name === 'country') key = 'country';
  if (field.name === 'country_code') key = 'countrycode';
  if (key) {
    const property = key;
    const value = places.map(place => photonProperty(place.properties, property)).find(Boolean);
    return property === 'countrycode' ? value?.toUpperCase() : value;
  }
  if (/(?:^|_)(?:home|billing|mailing|residential|shipping|delivery|property)(?:_|$)/i.test(field.name) ||
      /\b(?:home|billing|mailing|residential|shipping|delivery|property) address\b/i.test(field.label)) return;
  if (/^(?:street|street_address|address)$/.test(field.name)) {
    for (const place of places) {
      const street = photonProperty(place.properties, 'street');
      const number = photonProperty(place.properties, 'housenumber');
      if (!street) continue;
      if (field.name === 'street') return street;
      if (number) return `${number} ${street}`;
    }
  }
}
