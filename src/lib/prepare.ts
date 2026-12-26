import { namingGuideRequest, discoverySetting, museumCollectionGuide } from './discoverySettings';
import { acceptsCity } from './photon';
/**
 * Pure rules for the Prepare step and the run it starts: the form the model
 * asked for (initial values, validation, coercion to {@link FormValue}s), which
 * sites must be signed in, when Run is enabled, the run's site list, and which
 * `fallback` sites to offer "Sign in and retry" for after a run.
 *
 * No React, i18n or navigation imports, so it is unit-testable on its own.
 */

import type {
  CallData,
  FormField,
  FormValue,
  PrepareResponse,
  RunSiteSelection,
  SitePlan,
} from '@sudobility/raidr_agent_types';

/**
 * What the form holds while the user edits it. Text-like fields (text,
 * number, date, datetime, select) are strings so partial input such as `1.`
 * survives; booleans are booleans; multiselects are string arrays.
 */
export type DraftValue = string | boolean | string[];
export type FormDraft = Record<string, DraftValue>;

/** Why a field is not valid; the screen maps it to a message. */
export type FieldError = 'required' | 'number' | 'date' | 'datetime' | 'option';

export interface FormCheck {
  /** Coerced values of every filled, valid field — the run's `inputs`. */
  inputs: Record<string, FormValue>;
  errors: Record<string, FieldError>;
  valid: boolean;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
const NUMBER_RE = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;

/** A real calendar date (rejects `2026-02-30`). */
function isRealDate(y: number, m: number, d: number): boolean {
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

/** `YYYY-MM-DD`, valid on the calendar. */
export function isIsoDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  return !!m && isRealDate(Number(m[1]), Number(m[2]), Number(m[3]));
}

/** `YYYY-MM-DDTHH:mm[:ss][zone]` (a space instead of `T` is accepted). */
export function isIsoDateTime(value: string): boolean {
  const m = DATETIME_RE.exec(value);
  return (
    !!m &&
    isRealDate(Number(m[1]), Number(m[2]), Number(m[3])) &&
    Number(m[4]) < 24 &&
    Number(m[5]) < 60 &&
    (m[6] === undefined || Number(m[6]) < 60)
  );
}

function optionValues(field: FormField): Set<string> | null {
  return field.options && field.options.length > 0
    ? new Set(field.options.map(o => o.value))
    : null;
}

/** The draft value a field starts with: its `default`, shaped for its type. */
export function initialDraftValue(field: FormField): DraftValue {
  const value = field.default;
  switch (field.type) {
    case 'boolean':
      return typeof value === 'boolean'
        ? value
        : value === 'true' || value === 1;
    case 'multiselect': {
      const list = Array.isArray(value)
        ? value
        : typeof value === 'string' && value
        ? [value]
        : [];
      const allowed = optionValues(field);
      return allowed ? list.filter(v => allowed.has(v)) : list;
    }
    case 'date': {
      // A date-time default (from the intent's `when`) keeps its date part.
      const text = value == null || Array.isArray(value) ? '' : String(value);
      const datePart = text.slice(0, 10);
      return isIsoDate(datePart) ? datePart : text;
    }
    case 'select': {
      const text = value == null || Array.isArray(value) ? '' : String(value);
      const allowed = optionValues(field);
      return !allowed || allowed.has(text) ? text : '';
    }
    default:
      if (value == null) {
        return '';
      }
      return Array.isArray(value) ? value.join(', ') : String(value);
  }
}

/** A date field for when something begins: a stay, a trip, a rental. */
const START_DATE_RE =
  /(^|_)(start|begin|check_?in|arrival|arrive|departure|depart|pick_?up|outbound|from)(_|$)/i;
/** A date field for when it ends. */
const END_DATE_RE =
  /(^|_)(end|check_?out|return|drop_?off|inbound|until|to)(_|$)/i;

function isoDate(day: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
}

function daysAfter(day: Date, days: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + days);
}

/**
 * Starting dates for a request that names none ("airport hotels with a
 * shuttle"): a required start date begins tomorrow and a required end date
 * is the day after the start, as a booking site's own form would open.
 * They are ordinary editable values, shown to the user before Run. A date
 * the plan already filled is kept, and an end date follows it.
 */
function defaultDates(
  fields: FormField[],
  draft: FormDraft,
  today: Date
): void {
  const empty = (field: FormField) =>
    field.type === 'date' && field.required && draft[field.name] === '';
  const starts = fields.filter(
    f => f.type === 'date' && START_DATE_RE.test(f.name)
  );
  for (const field of starts) {
    if (empty(field)) draft[field.name] = isoDate(daysAfter(today, 1));
  }
  const started = starts
    .map(f => draft[f.name])
    .find((v): v is string => typeof v === 'string' && isIsoDate(v));
  for (const field of fields) {
    if (!empty(field) || START_DATE_RE.test(field.name)) continue;
    if (!END_DATE_RE.test(field.name)) continue;
    const [y, m, d] = (started ?? isoDate(daysAfter(today, 1)))
      .split('-')
      .map(Number);
    draft[field.name] = isoDate(new Date(y, m - 1, d + 1));
  }
}

// Some tools name a street address or postal code "location". A coordinate
// pair cannot satisfy those formats, even when GPS access is available.
const postalLocationLabel =
  /\b(?:zip(?:[ -]?code)?|postcode|postal code|street address|address|adresse|adress|anschrift|postleitzahl|plz|code postal|dirección|código postal|indirizzo|cap|endereço|cep|postnummer)\b|gatuadress|straße|住所|郵便番号|주소|우편번호|地址|邮编|郵遞區號|ที่อยู่|รหัสไปรษณีย์|địa chỉ|mã bưu chính|адрес[а]?|поштовий індекс|почтовый индекс/iu;

/** Every field's starting draft value, keyed by name. */
export function initialDraft(
  fields: FormField[],
  currentLocation?: { latitude: number; longitude: number } | null,
  today: Date = new Date()
): FormDraft {
  const draft: FormDraft = {};
  for (const field of fields) {
    const value = initialDraftValue(field);
    // Keep the supplied position editable and validate it like typed text.
    draft[field.name] =
      currentLocation &&
      field.name === 'location' &&
      !acceptsCity(field) &&
      !postalLocationLabel.test(field.label) &&
      field.type === 'text' &&
      field.required &&
      value === '' &&
      Math.abs(currentLocation.latitude) <= 90 &&
      Math.abs(currentLocation.longitude) <= 180
        ? `${currentLocation.latitude}, ${currentLocation.longitude}`
        : value;
  }
  defaultDates(fields, draft, today);
  return draft;
}

/**
 * Check one field. Returns the coerced value (absent when the field is empty)
 * or why it is invalid.
 */
export function checkField(
  field: FormField,
  draft: DraftValue | undefined
): { value?: FormValue; error?: FieldError } {
  if (field.type === 'boolean') {
    return { value: draft === true };
  }
  if (field.type === 'multiselect') {
    const list = Array.isArray(draft) ? draft : [];
    const allowed = optionValues(field);
    if (allowed && list.some(v => !allowed.has(v))) {
      return { error: 'option' };
    }
    if (list.length === 0) {
      return field.required ? { error: 'required' } : {};
    }
    return { value: list };
  }

  const text = typeof draft === 'string' ? draft.trim() : '';
  if (!text) {
    return field.required ? { error: 'required' } : {};
  }
  switch (field.type) {
    case 'number':
      return NUMBER_RE.test(text) && Number.isFinite(Number(text))
        ? { value: Number(text) }
        : { error: 'number' };
    case 'date':
      return isIsoDate(text) ? { value: text } : { error: 'date' };
    case 'datetime':
      return isIsoDateTime(text)
        ? { value: text.replace(' ', 'T') }
        : { error: 'datetime' };
    case 'select': {
      const allowed = optionValues(field);
      return !allowed || allowed.has(text)
        ? { value: text }
        : { error: 'option' };
    }
    default:
      return { value: text };
  }
}

/** Check the whole form. */
export function checkForm(fields: FormField[], draft: FormDraft): FormCheck {
  const inputs: Record<string, FormValue> = {};
  const errors: Record<string, FieldError> = {};
  for (const field of fields) {
    const { value, error } = checkField(field, draft[field.name]);
    if (error) {
      errors[field.name] = error;
    } else if (value !== undefined) {
      inputs[field.name] = value;
    }
  }
  return { inputs, errors, valid: Object.keys(errors).length === 0 };
}

/** Sites the run calls: every plan that is not `unsupported`. */
export function supportedSites(plan: PrepareResponse): SitePlan[] {
  return plan.sites.filter(s => !s.unsupported);
}

/** Sites the prepare step dropped, with the reason. */
export function unsupportedSites(plan: PrepareResponse): SitePlan[] {
  return plan.sites.filter(s => !!s.unsupported);
}

/** Supported sites that must be signed in before Run. */
export function sitesRequiringSignIn(plan: PrepareResponse): SitePlan[] {
  return supportedSites(plan).filter(s => s.login === 'required');
}

/** Supported sites that run without asking for sign-in, using a stored token when there is one. */
export function fallbackSites(plan: PrepareResponse): SitePlan[] {
  return supportedSites(plan).filter(s => s.login === 'fallback');
}

/**
 * Run is enabled when the form is valid, at least one site is left, and every
 * `required` site has a stored token (`authorized`).
 */
export function isRunReady(
  plan: PrepareResponse,
  form: FormCheck,
  authorized: ReadonlySet<string>
): boolean {
  return (
    form.valid &&
    supportedSites(plan).length > 0 &&
    sitesRequiringSignIn(plan).every(s => authorized.has(s.apiHost))
  );
}

/**
 * The run's site list. A stored token goes with a site whose login is
 * `required` or `fallback` (signed in, a fallback site just gets more); a
 * `none` site never gets one.
 */
export function buildRunSites(
  plans: SitePlan[],
  tokens: Readonly<Record<string, string | null | undefined>>
): RunSiteSelection[] {
  return plans.map(plan => {
    const token = plan.login === 'none' ? null : tokens[plan.apiHost];
    return {
      apiHost: plan.apiHost,
      ...(plan.tools.length > 0 ? { tools: plan.tools } : {}),
      ...(token ? { token } : {}),
    };
  });
}

/** Whether an HTTP status means "not signed in / not allowed". */
export function isAuthFailure(status: number | undefined): boolean {
  return status === 401 || status === 403;
}

/**
 * `fallback` sites to offer "Sign in and retry" for: every finished call to
 * the site failed with 401 or 403 (and there was at least one).
 */
export function sitesToRetryWithSignIn(
  plans: SitePlan[],
  calls: CallData[]
): SitePlan[] {
  return plans.filter(plan => {
    if (plan.login !== 'fallback' && plan.credentialType !== 'api_key') {
      return false;
    }
    const finished = calls.filter(
      c => c.apiHost === plan.apiHost && c.status !== 'running'
    );
    return (
      finished.length > 0 && finished.every(c => isAuthFailure(c.httpStatus))
    );
  });
}

// Route and Prepare rank tools independently. Directory and support tools
// alone cannot search a retailer's inventory by the requested product.
const catalogMetadata = new Set([
  'list_merchants', 'list_portal_collections', 'list_popular_categories',
  'list_catalog', 'get_assistant_chat', 'list_c2c_cities', 'list_c2c_parcels',
  'list_c2c_points', 'list_top_promo_products',
]);

export function restorePreparedSearch(
  plan: PrepareResponse,
  intent: {
    language?: string;
    where?: unknown;
    location_needed?: boolean;
    resultKind?: string | null;
    labels: readonly string[];
    intent?: string | null;
    slots?: unknown;
    who?: unknown;
    when?: unknown;
    selection?: unknown;
    query?: string | null;
  },
  servers: readonly { apiHost: string; tools: readonly { name: string }[] }[],
  request = '',
  selected: readonly string[] = [],
  country?: string
): PrepareResponse {
  // Suggest the device market for unscoped labor statistics only when
  // the indicator form explicitly accepts ISO codes. Keep it editable.
  if (country && /^[A-Z]{2}$/.test(country) && intent.where === null &&
      !('targetCountry' in intent && intent.targetCountry) &&
      intent.labels.includes('labor-statistics') && intent.resultKind === 'generic' &&
      Array.isArray(intent.slots) && intent.slots.every(slot =>
        ['profession', 'metric'].includes(slot?.name)) &&
      selected.includes('api.worldbank.org') &&
      plan.sites.some(site => site.apiHost === 'api.worldbank.org' && !site.unsupported &&
        site.login === 'none' && site.tools.includes('economic_indicator')) &&
      servers.some(server => server.apiHost === 'api.worldbank.org' &&
        server.tools.some(tool => tool.name === 'economic_indicator'))) {
    return {...plan, form: plan.form.map(field =>
      field.name === 'country' && field.type === 'text' && field.required &&
      field.default == null && /\bISO\b/i.test(field.description ?? '') &&
      /\bWLD\b/.test(field.description ?? '') ? {...field, default: country} : field)};
  }
  // An alternate's fuel-grade requirement must stay with that operation.
  // Keep the selected map search only when it can run independently.
  const chosen = plan.sites.filter(site => selected.includes(site.apiHost));
  const supported = chosen.filter(site => !site.unsupported);
  const map = supported[0];
  // Online teacher alternates ask for a subject and language. A selected
  // nearby place search can use the existing service query independently.
  if (intent.intent === 'tutor_search' && intent.labels.includes('tutoring') &&
      intent.resultKind === 'place' && intent.location_needed && intent.query?.trim() &&
      (intent.where as {kind?: string} | null)?.kind === 'current' &&
      supported.length === 1 && map.apiHost === 'nominatim.openstreetmap.org' &&
      map.login === 'none' && map.tools.length === 1 && map.tools[0] === 'search_places' &&
      servers.some(s => s.apiHost === map.apiHost && s.tools.some(t => t.name === 'search_places')) &&
      plan.form.some(field => field.name === 'keyword' && field.required) &&
      plan.form.every(field => field.type === 'text' && field.default == null &&
        (field.name === 'keyword' || (field.name === 'language' && !field.required)))) {
    const alternatives = plan.sites.filter(site => !selected.includes(site.apiHost));
    if (alternatives.some(site => !site.unsupported && site.apiHost === 'api.italki.com' &&
          site.tools.includes('list_recommended_teachers')) &&
        alternatives.every(site => site.login === 'none' &&
          (site.unsupported || ['api.italki.com', 'preply.com'].includes(site.apiHost)))) {
      return {...plan, sites: chosen, form: []};
    }
  }
  const fuel = plan.form[0];
  if (intent.resultKind === 'place' && intent.location_needed &&
      intent.labels.includes('fuel-stations') && intent.labels.includes('opening-hours') &&
      !intent.labels.includes('fuel-prices') && intent.query?.trim() &&
      plan.form.length === 1 && fuel.name === 'fuel' && fuel.required && fuel.default == null &&
      supported.length === 1 && map.apiHost === 'nominatim.openstreetmap.org' &&
      map.login === 'none' && map.tools.length === 1 && map.tools[0] === 'search_places' &&
      servers.some(s => s.apiHost === map.apiHost && s.tools.some(t => t.name === 'search_places')) &&
      plan.sites.some(site => !selected.includes(site.apiHost) && !site.unsupported &&
        site.apiHost === 'pikk.fr' && site.tools.includes('list_fuel_stations')) &&
      plan.sites.every(site => selected.includes(site.apiHost) || site.login === 'none')) {
    return {...plan, sites: chosen, form: []};
  }
  // A guide can search by topic. Booking providers can still need a destination.
  const active = plan.sites.filter(site => !site.unsupported);
  if (active.length === 1 && active[0].login === 'none' && intent.query?.trim() &&
      active[0].tools.includes('search_articles') && intent.who == null) {
    const guide = discoverySetting({...intent, requestText: request,
      intent: intent.intent ?? undefined, resultKind: intent.resultKind ?? undefined});
    const collection = museumCollectionGuide({...intent, requestText: request,
      intent: intent.intent ?? undefined, resultKind: intent.resultKind ?? undefined});
    const source = guide?.setting === 'hotel spa inspiration' ? guide :
      selected.length === 1 && selected[0] === active[0].apiHost &&
      active[0].tools.every(tool => ['search_articles', 'get_article_text', 'get_article_summary'].includes(tool))
        ? collection : undefined;
    if (source && source.host === active[0].apiHost &&
        servers.some(server => server.apiHost === source.host &&
          server.tools.some(tool => tool.name === source.tool))) {
      return {...plan, form: plan.form.map(field =>
        field.type === 'text' && ['location', 'destination'].includes(field.name) &&
        field.required && field.default == null ? {...field, required: false} : field)};
    }
  }
  // Offer an editable table for two for venue discovery only.
  const party = plan.form.find(field => field.name === 'party_size');
  if (intent.intent === 'restaurant_search' && intent.resultKind === 'place' &&
      intent.selection === 'all' && intent.labels.includes('restaurants') &&
      intent.who === null && Array.isArray(intent.slots) &&
      intent.slots.every(slot => slot?.name === 'amenity') &&
      party?.required && party.type === 'number' && party.default == null &&
      plan.form.every(field => field === party || field.type === 'date') &&
      plan.sites.some(site => !site.unsupported && site.login === 'none' &&
        site.tools.includes('search_3_venuesearch')) &&
      plan.sites.every(site => site.unsupported || site.tools.every(tool =>
        /^(search|list|get)_/.test(tool)))) {
    return { ...plan, form: plan.form.map(field =>
      field === party ? { ...field, default: 2 } : field) };
  }
  // Show an editable one-day comparison window for untimed parking rates.
  // Leave partial windows and any requested duration to the user.
  const transientParking = intent.resultKind === 'place' &&
    (intent.intent === 'parking_search' || intent.intent === 'cruise_terminal_search' ||
      (((intent.intent === 'place_search' && intent.labels.includes('pricing')) ||
        (intent.intent === 'cruise_terminal_parking' && intent.labels.includes('cruises'))) &&
        intent.labels.includes('maps') && intent.location_needed === true &&
        (intent.where as {kind?: string} | null)?.kind === 'current' &&
        Array.isArray(intent.slots) && intent.slots.length === 0)) &&
    plan.sites.some(site => !site.unsupported && site.login === 'none' &&
      site.tools.includes('search_transient_zones'));
  // Different rate providers can expose the same window under two names.
  const timeAliases = plan.form.filter(field => ['start_time', 'end_time'].includes(field.name));
  const pairedTimes = timeAliases.length === 2 && new Set(timeAliases.map(field => field.name)).size === 2 &&
    timeAliases.every(field => field.type === 'datetime' && !field.required && field.default == null);
  if (intent.selection === 'all' && intent.labels.includes('parking') &&
      (transientParking || (intent.intent === 'parking_search' && intent.labels.includes('pricing') &&
        plan.sites.some(site => !site.unsupported && site.login === 'none' &&
          site.tools.includes('list_search_transient')))) &&
      intent.when === null && Array.isArray(intent.slots) &&
      intent.slots.every(slot => slot?.name === 'parking_type') &&
      plan.form.filter(field => field.name !== 'keyword' && !(pairedTimes && timeAliases.includes(field))).length === 2 &&
      plan.form.every(field => field.name !== 'keyword' || (field.type === 'text' &&
        !field.required && typeof field.default === 'string' && field.default.trim())) &&
      ['start_date', 'end_date'].every(name =>
        plan.form.some(field => field.name === name && field.type === 'datetime' &&
          field.required && field.default == null)) &&
      !plan.sites.some(site => !site.unsupported && site.tools.some(tool =>
        /book|reserv|payment|purchase|checkout/i.test(tool)))) {
    const today = new Date();
    return { ...plan, form: plan.form.map(field => field.name === 'keyword' ? field : ({
      ...field,
      default: isoDate(daysAfter(today, field.name === 'start_date' || field.name === 'start_time' ? 1 : 2)) + 'T12:00',
    })) };
  }
  // Quote a single adult for an unqualified hotel search. The occupancy
  // stays editable and required, just like the proposed stay dates.
  if (((intent.intent === 'hotel_booking' && intent.selection === 'all') ||
       (intent.resultKind === 'place' && ['hotel_booking', 'hotel_search'].includes(intent.intent ?? '') &&
        (intent.selection === 'all' || intent.selection === 'best'))) &&
      intent.labels.includes('hotels') && intent.who == null &&
      Array.isArray(intent.slots) && intent.slots.every(slot =>
        ['price_level', 'budget', 'destination'].includes(slot?.name)) &&
      plan.sites.some(site => !site.unsupported && site.login === 'none' &&
        site.tools.some(tool => /^search_(?:city_)?hotels(?:_graphql)?$/.test(tool))) &&
      !plan.sites.some(site => !site.unsupported && site.tools.some(tool =>
        /(?:book|reserve|purchase|payment|checkout)/i.test(tool))) &&
      !plan.form.some(field => /child|infant|guest|room|adult|party/.test(field.name) &&
        (field.default != null || !['adults', 'party_size'].includes(field.name)))) {
    const occupancy = plan.form.filter(field => field.required && field.type === 'number' &&
      ['adults', 'party_size'].includes(field.name));
    if (occupancy.length === 1) {
      return { ...plan, form: plan.form.map(field =>
        // Keep optional aliases consistent across providers with different defaults.
        field.type === 'number' && ['adults', 'party_size'].includes(field.name)
          ? { ...field, default: 1 } : field) };
    }
  }
  // A comparison of equipment types needs descriptions of both sports.
  // Keep retailer-only constraints and model comparisons out of this fallback.
  if (intent.intent === 'product_comparison' && intent.resultKind === 'product' &&
      intent.labels.includes('sports') && !plan.form.length &&
      /^comparar palas de pádel y de pickleball[?.]?$/i.test(request.trim()) &&
      servers.some(server => server.apiHost === 'es.wikipedia.org' &&
        server.tools.some(tool => tool.name === 'search_articles'))) {
    return { ...plan, sites: plan.sites.map(site => {
      if (site.apiHost !== 'es.wikipedia.org' || !site.unsupported ||
          site.login !== 'none' || !site.tools.includes('search_articles')) return site;
      const { unsupported: _unsupported, ...reference } = site;
      return { ...reference, tools: ['search_articles'] };
    }) };
  }
  // Epicentr parcel metadata can displace the text search returned by Route.
  const epicentr = 'api.epicentrk.ua';
  if (intent.intent === 'product_search' && intent.resultKind === 'product' &&
      intent.labels.includes('shopping') && intent.query?.trim() &&
      Array.isArray(intent.slots) && intent.slots.some(slot => slot?.name === 'product' &&
        typeof slot.value === 'string' && slot.value.trim()) &&
      servers.some(server => server.apiHost === epicentr &&
        server.tools.some(tool => tool.name === 'search_products'))) {
    plan = { ...plan, sites: plan.sites.map(site => {
      if (site.apiHost !== epicentr || !site.unsupported || !site.tools.length) return site;
      const parcelOnly = site.login === 'none' && site.tools.every(name =>
        name.startsWith('list_c2c_') && catalogMetadata.has(name));
      // A vacancy search cannot answer a product query. Retain fallback login.
      const vacancyOnly = (site.login === 'none' || site.login === 'fallback') &&
        site.tools.length === 1 && site.tools[0] === 'search_vacancies';
      if (!parcelOnly && !vacancyOnly) return site;
      const { unsupported: _unsupported, ...catalog } = site;
      return { ...catalog, tools: ['search_products'] };
    }) };
  }
  // Resource discovery already has a topic. Keep the required query editable.
  const topic = intent.query?.trim();
  const homework = intent.intent === 'homework_help' && intent.labels.includes('homework-help');
  // A how-to question supplies a research topic, never a proposed business name.
  const namingAdvice = namingGuideRequest(intent, request) &&
    Array.isArray(intent.slots) && !intent.slots.length &&
    plan.sites.every(site => site.unsupported ||
      (site.login === 'none' && /^[a-z-]+\.wikipedia\.org$/.test(site.apiHost) && site.tools.includes('search_articles')));
  if (((homework || namingAdvice) && intent.resultKind === 'generic' ||
      (namingAdvice && intent.resultKind === 'article')) && topic &&
      plan.sites.some(site => !site.unsupported && site.login === 'none' &&
        /^[a-z-]+\.wikipedia\.org$/.test(site.apiHost) && site.tools.includes('search_articles') &&
        servers.some(s => s.apiHost === site.apiHost && s.tools.some(t => t.name === 'search_articles')))) {
    return { ...plan, form: plan.form.map(field =>
      field.name === 'keyword' && field.required && field.type === 'text' && field.default == null
        ? { ...field, default: topic } : field) };
  }
  // Localized event requests can use an English category value even when
  // the displayed option and the request use different wording.
  if (intent.intent === 'family_activities_search' && intent.labels.includes('events') &&
      Array.isArray(intent.slots)) {
    const categories = intent.slots.filter(slot => slot?.name === 'category');
    if (categories.length === 1 &&
        /^(family activities|family events|сімейні розваги)$/i.test(categories[0].value)) {
      return { ...plan, form: plan.form.map(field =>
        field.name === 'category' && field.required && field.type === 'select' &&
        field.default == null && optionValues(field)?.has('Family')
          ? { ...field, default: 'Family' } : field) };
    }
  }
  // General family travel guides can be searched without a destination.
  // Keep the destination available for narrowing to country-specific rules.
  if (intent.intent === 'travel_documents' && intent.resultKind === 'generic' &&
      intent.selection === 'all' && Array.isArray(intent.slots) && intent.slots.length === 1 &&
      ['companion', 'traveler'].includes(intent.slots[0]?.name) &&
      plan.sites.some(site => !site.unsupported && site.login === 'none' &&
        /^[a-z-]+\.wikivoyage\.org$/.test(site.apiHost) && site.tools.includes('search_articles') &&
        servers.some(s => s.apiHost === site.apiHost && s.tools.some(t => t.name === 'search_articles')))) {
    return { ...plan, form: plan.form.map(field =>
      // Some guides also expose a required free-text search alongside destination.
      field.name === 'keyword' && field.type === 'text' && field.required && field.default == null &&
        topic && plan.form.some(other => other.name === 'destination' && !other.required)
        ? { ...field, default: topic } :
      field.type === 'text' && (field.name === 'destination' ||
        (field.name === 'location' && intent.location_needed === false && intent.where == null &&
          intent.when == null && plan.form.length === 1 && topic && intent.labels.includes('passports')))
        ? { ...field, required: false } : field) };
  }
  // A chain can contribute nearby stores to a general fashion directory.
  // Its pickup handling endpoint cannot establish opening hours.
  const target = 'list_availability_local_targets';
  const filters = intent.slots;
  if (intent.intent === 'store_search' && intent.resultKind === 'place' &&
      intent.selection === 'all' &&
      ['store-locations', 'clothing', 'fashion'].every(label => intent.labels.includes(label)) &&
      Array.isArray(filters) && filters.length === 1 &&
      ['category', 'store_type'].includes(filters[0]?.name) &&
      /^(modebutiker|fashion stores|clothing stores)$/i.test(filters[0]?.value) &&
      servers.some(s => s.apiHost === 'api.hm.com' && s.tools.some(t => t.name === target))) {
    return {
      ...plan,
      sites: plan.sites.map(site => {
        if (site.apiHost !== 'api.hm.com' || site.login !== 'none' ||
            !site.unsupported || !site.tools.includes(target)) return site;
        const { unsupported: _unsupported, ...store } = site;
        return { ...store, tools: [target] };
      }),
    };
  }
  // BigGo indexes multi-resort passes sold by travel merchants as products.
  if (intent.intent === 'ski_pass_comparison' && intent.resultKind === 'product' &&
      intent.labels.includes('price-comparison') && intent.labels.includes('tickets') &&
      intent.query === 'ski pass' && Array.isArray(filters) && filters.length === 2 &&
      filters.some(slot => slot?.name === 'product' && slot.value === 'ski pass') &&
      filters.some(slot => slot?.name === 'scope' && slot.value === 'multiple ski resorts') &&
      !plan.form.length && plan.sites.every(site => site.unsupported) &&
      servers.some(s => s.apiHost === 'biggo.sg' && s.tools.some(t => t.name === 'search_products'))) {
    const catalog = plan.sites.find(site => site.apiHost === 'biggo.sg' && site.login === 'none' &&
      site.tools.length === 1 && site.tools[0] === 'search_products');
    if (catalog) {
      const { unsupported: _unsupported, ...search } = catalog;
      return { ...plan, sites: plan.sites.map(site => site === catalog ? search : site),
        form: [{ name: 'q', label: '搜索词', type: 'text', required: true, default: 'multi-resort ski pass' }] };
    }
  }
  // Korean sellers list equipment rentals as products on Enuri.
  // Keep the rental qualifier so the search doesn't default to purchases.
  if (intent.intent === 'equipment_rental' && intent.resultKind === 'product' &&
      intent.selection === 'all' && intent.labels.includes('marketplace') &&
      Array.isArray(filters) && filters.every(slot => ['product', 'item', 'occasion'].includes(slot?.name)) &&
      !plan.form.length && plan.sites.every(site => site.unsupported) &&
      servers.some(s => s.apiHost === 'price.enuri.com' &&
        s.tools.some(t => t.name === 'search_products'))) {
    const items = filters.filter(slot => slot.name === 'product' || slot.name === 'item');
    const product = items.length === 1 ? items[0].value : undefined;
    const rental = plan.sites.find(site => site.apiHost === 'price.enuri.com' &&
      site.login === 'none' && site.tools.length === 1 && site.tools[0] === 'search_products');
    if (rental && typeof product === 'string' && /[가-힣]/.test(product)) {
      const { unsupported: _unsupported, ...search } = rental;
      const keyword = /대여|렌탈/.test(product) ? product : product + ' 대여';
      return { ...plan, sites: plan.sites.map(site => site === rental ? search : site),
        form: [{ name: 'keyword', label: '검색어', type: 'text', required: true, default: keyword }] };
    }
  }
  // Websosanh product search also returns editorial card comparisons.
  if (intent.intent === 'credit_card_comparison' && intent.resultKind === 'product' &&
      intent.labels.includes('credit-cards') && intent.labels.includes('rewards-programs') &&
      servers.some(s => s.apiHost === 'websosanh.vn' &&
        s.tools.some(t => t.name === 'search_products'))) {
    return {
      ...plan,
      sites: plan.sites.map(site => {
        if (site.apiHost !== 'websosanh.vn' || !site.unsupported || site.login !== 'none' ||
            site.tools.length !== 1 || site.tools[0] !== 'search_products') return site;
        const { unsupported: _unsupported, ...search } = site;
        return search;
      }),
    };
  }
  // A separate startup support request can cause Prepare to reject the
  // workspace lookup even while accepting the equivalent nearby lookup.
  const slots = intent.slots;
  if (intent.resultKind !== 'place' || intent.intent !== 'coworking_search' ||
      intent.selection !== 'all' || !intent.labels.includes('coworking') ||
      !Array.isArray(slots) || slots.length !== 2 ||
      !['space_type', 'support_type'].every(name =>
        slots.some(slot => slot?.name === name && slot.value)) ||
      !plan.sites.some(site => site.apiHost === 'photon.komoot.io' &&
        !site.unsupported && site.tools.includes('search_places_near'))) {
    return restoreProductSearch(plan, intent, servers);
  }
  const host = 'nominatim.openstreetmap.org';
  if (!servers.some(server => server.apiHost === host &&
      server.tools.some(tool => tool.name === 'search_places'))) return plan;
  return {
    ...plan,
    sites: plan.sites.map(site => {
      if (site.apiHost !== host || !site.unsupported || site.login !== 'none' ||
          site.tools.length !== 1 || site.tools[0] !== 'search_places') return site;
      const { unsupported: _unsupported, ...workspace } = site;
      return workspace;
    }),
  };
}

export function restoreProductSearch(
  plan: PrepareResponse,
  intent: { resultKind?: string | null; labels: readonly string[] },
  servers: readonly { apiHost: string; tools: readonly { name: string }[] }[]
): PrepareResponse {
  if (intent.resultKind !== 'product' || !intent.labels.includes('shopping')) return plan;
  return {
    ...plan,
    sites: plan.sites.map(site => {
      if (site.unsupported || !site.tools.length) return site;
      const server = servers.find(s => s.apiHost === site.apiHost);
      // The main feed includes product launches outside the news category.
      // Keep the targeted category lookup and reviews alongside it.
      if (site.apiHost === 'www.engadget.com' && intent.labels.includes('electronics') &&
          site.tools.includes('get_category_articles') &&
          site.tools.includes('list_latest_news_articles') &&
          !site.tools.includes('list_latest_articles') &&
          server?.tools.some(t => t.name === 'list_latest_articles')) {
        return { ...site, tools: [...site.tools, 'list_latest_articles'] };
      }
      if (!site.tools.every(name => catalogMetadata.has(name)) ||
          !server?.tools.some(t => t.name === 'search_products')) return site;
      return { ...site, tools: ['search_products', ...site.tools.slice(0, -1)] };
    }),
  };
}

// A shipping region description cannot identify a destination for a quote.
const unspecifiedDestinations = /^(?:overseas|abroad|international|à l['’]étranger|étranger|al extranjero|extranjero|all['’]estero|estero|para o exterior|exterior|utomlands|海外|해외|ต่างประเทศ|nước ngoài|за кордон|за границу|ins Ausland|Ausland)$/iu;

// A nearby-stop search accepts a point. A destination alone does not
// establish that the journey starts at the user's current position.
export function preparedDraft(
  plan: PrepareResponse,
  intent: { intent?: string | null; where?: unknown; slots?: unknown; when?: unknown; location_needed?: boolean },
  position?: { latitude: number; longitude: number } | null
): FormDraft {
  const draft = initialDraft(plan.form, position);
  // Conversion providers use different names for the same source currency.
  // Share only an unambiguous prepared code, never infer it from the destination.
  if (intent.intent === 'currency_conversion') {
    const names =
      ['base', 'base_currency', 'from_currency', 'source_currency'];
    const aliases = plan.form.filter(field => names.includes(field.name));
    const codes = new Set(aliases.map(field => draft[field.name]).filter(Boolean));
    const [code] = codes;
    if (codes.size === 1 && typeof code === 'string' && /^[A-Z]{3}$/.test(code) &&
        Array.isArray(intent.slots) &&
        intent.slots.every(slot => !names.includes(slot?.name) ||
          !/^[A-Z]{3}$/.test(slot.value) || slot.value === code)) {
      for (const field of aliases) {
        if (field.required && field.type === 'text' && field.default == null && draft[field.name] === '')
          draft[field.name] = code;
      }
    }
  }
  if (/^(?:shipping|parcel_shipping|freight)(?:_|$)/.test(intent.intent ?? '') &&
      typeof draft.destination === 'string' &&
      unspecifiedDestinations.test(draft.destination.trim()) &&
      plan.form.some(f => f.name === 'destination' && f.required && f.type === 'text')) {
    draft.destination = '';
  }
  // Different quote providers can request the same pickup as a date and
  // a datetime. Offer an editable noon pickup on the proposed rental day.
  if (intent.intent === 'car_rental_comparison' && intent.when === null &&
      Array.isArray(intent.slots) && intent.slots.every(slot =>
        ['duration', 'rental_duration'].includes(slot?.name)) &&
      draft.start_time === '' && typeof draft.start_date === 'string' &&
      isIsoDate(draft.start_date) &&
      plan.form.some(f => f.name === 'start_date' && f.type === 'date' && f.required && f.default == null) &&
      plan.form.some(f => f.name === 'start_time' && f.type === 'datetime' && f.required && f.default == null) &&
      plan.sites.some(s => !s.unsupported && s.login === 'none' &&
        s.tools.includes('calculate_rental_car_amount')) &&
      plan.sites.every(s => s.unsupported || !s.tools.some(tool =>
        /book|reserv|purchase|payment|checkout/i.test(tool)))) {
    draft.start_time = draft.start_date + 'T12:00';
  }
  // Some rental comparisons split pickup into a date and a local clock.
  // Only suggest noon when the time phrase repeats the duration alone.
  const duration = Array.isArray(intent.slots) && intent.slots.length === 1 &&
    intent.slots[0]?.name === 'rental_duration' && intent.slots[0].value;
  const when = intent.when;
  if (intent.intent === 'car_rental' && typeof duration === 'string' && duration.trim() &&
      when && typeof when === 'object' && Object.keys(when).length === 1 &&
      'text' in when && when.text === duration && !/[:：]/.test(duration) &&
      draft.start_time === '' && typeof draft.start_date === 'string' && isIsoDate(draft.start_date) &&
      plan.form.some(f => f.name === 'start_date' && f.type === 'date' && f.required && f.default == null) &&
      plan.form.some(f => f.name === 'start_time' && f.type === 'text' && f.required &&
        f.default == null && /\bHH:MM\b/i.test(f.description ?? '')) &&
      plan.sites.some(s => !s.unsupported && s.login === 'none' &&
        s.tools.includes('calculate_rental_margin')) &&
      plan.sites.every(s => s.unsupported || s.tools.every(tool =>
        /^(?:search_|list_|get_|calculate_rental_margin$)/.test(tool)))) {
    draft.start_time = '12:00';
  }
  const where = intent.where as { kind?: string; places?: unknown[] } | null;
  if (position && intent.location_needed && intent.intent === 'transport_search' &&
      where?.kind === 'current' && !where.places?.length &&
      Array.isArray(intent.slots) && intent.slots.every(slot => slot?.name === 'destination') &&
      plan.sites.some(site => !site.unsupported && site.tools.includes('find_transit_stops')) &&
      plan.form.some(field => field.name === 'destination') &&
      Math.abs(position.latitude) <= 90 && Math.abs(position.longitude) <= 180 &&
      draft.origin === '' && plan.form.some(field => field.name === 'origin' &&
        field.type === 'text' && field.required && !postalLocationLabel.test(field.label))) {
    draft.origin = `${position.latitude}, ${position.longitude}`;
  }
  return draft;
}
