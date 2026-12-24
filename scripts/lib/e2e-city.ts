import locales from '../e2e/scenarios-10000/locales.json';
import type { FormField } from '@sudobility/raidr_agent_types';
import type { FormUser } from './e2e-form-fill';

// Only answer prompts that explicitly accept a city. Never reverse-geocode
// arbitrary positions or treat a departure city as a missing destination.
const city = /\b(?:city|stadt|ville|ciudad|cidade|stad)\b|città|місто|город|都市|市区町村|城市|도시|เมือง|thành phố/iu;
// A city of residence cannot establish a travel or shipping jurisdiction.
const jurisdiction = /visa|shipping|freight|customs|remittance|money_transfer|passport/;
const specific = /postal|postcode|zip code|city and state|street address|postleitzahl|código postal|郵便番号|邮编|郵遞區號|우편번호|รหัสไปรษณีย์|поштовий індекс/iu;

// A city in an example does not make a property address optional.
const address = /\b(?:address|adresse|anschrift|dirección|domicilio|indirizzo|endereço|adress|gatuadress)\b|адрес|ที่อยู่|주소|住所|地址|địa chỉ/iu;

export function scenarioCity(user: Pick<FormUser, 'country' | 'lang' | 'location'>,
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
  const local = (field.name === 'location' || eventCity) && !!intent.intent &&
    !jurisdiction.test(intent.intent) &&
    (!where || (where.kind === 'current' && !where.places?.length)) &&
    !slots.some(s => /destination|city|place|address|airport/.test(s?.name));
  if (!departure && !local) return;
  const match = locales.find(l => l.lang === user.lang && l.country === user.country &&
    l.latitude === user.location.latitude && l.longitude === user.location.longitude);
  if (!match || (departure && [match.city, match.cityLocal].includes(where?.places?.[0].name ?? ''))) return;
  if (eventCity) {
    const options = field.options?.filter(option =>
      [match.cityLocal, match.city].includes(option.label.trim()));
    return options?.length === 1 ? options[0].value : undefined;
  }
  return match.cityLocal;
}
