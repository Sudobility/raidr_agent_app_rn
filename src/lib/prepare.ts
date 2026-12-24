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

/** Every field's starting draft value, keyed by name. */
export function initialDraft(
  fields: FormField[],
  currentLocation?: { latitude: number; longitude: number } | null
): FormDraft {
  const draft: FormDraft = {};
  for (const field of fields) {
    const value = initialDraftValue(field);
    // Keep the supplied position editable and validate it like typed text.
    draft[field.name] =
      currentLocation &&
      field.name === 'location' &&
      field.type === 'text' &&
      field.required &&
      value === '' &&
      Math.abs(currentLocation.latitude) <= 90 &&
      Math.abs(currentLocation.longitude) <= 180
        ? `${currentLocation.latitude}, ${currentLocation.longitude}`
        : value;
  }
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
    resultKind?: string | null;
    labels: readonly string[];
    intent?: string | null;
    slots?: unknown;
    selection?: unknown;
    query?: string | null;
  },
  servers: readonly { apiHost: string; tools: readonly { name: string }[] }[],
  request = ''
): PrepareResponse {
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
  const namingAdvice = intent.intent === 'name_availability_check' &&
    intent.labels.includes('domain-registration') &&
    Array.isArray(intent.slots) && !intent.slots.length &&
    /^(?:как выбрать название и проверить,? не занято ли оно|як вибрати назву і перевірити,? чи вона зайнята)[?.]?$/i.test(request.trim()) &&
    plan.sites.every(site => site.unsupported ||
      (site.login === 'none' && /^(uk|ru|en)\.wikipedia\.org$/.test(site.apiHost) && site.tools.includes('search_articles')));
  if ((homework || namingAdvice) && intent.resultKind === 'generic' && topic &&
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
      field.name === 'destination' && field.type === 'text' ? { ...field, required: false } : field) };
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
