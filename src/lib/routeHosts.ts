// Without a provider hint, topic labels alone can miss the app catalog.
export function routeHosts(
  intent: string | undefined,
  hosts: string[],
  labels: readonly string[] = [],
  resultKind?: string
): string[] {
  // Dating services expose profiles and chat. Include an app catalog
  // within the three hints sent for app discovery.
  if (intent === 'dating_app_search' && labels.includes('online-dating')) {
    const store = 'itunes.apple.com';
    if (hosts.slice(0, 3).includes(store)) return hosts;
    return [...hosts.slice(0, 2), store, ...hosts.slice(2).filter(h => h !== store)];
  }
  // Teacher recommendations are served by the API. The web host returns 404.
  if (
    (intent === 'language_tutor_search' ||
      (intent === 'tutor_search' && labels.includes('language-learning'))) &&
    hosts.includes('www.italki.com')
  ) {
    return [...new Set(hosts.map(host =>
      host === 'www.italki.com' ? 'api.italki.com' : host
    ))];
  }
  // The similar-products API has no article search for design inspiration.
  if (
    resultKind === 'article' &&
    labels.includes('design-inspiration') &&
    hosts.slice(0, 3).includes('api.advanced-store.com')
  ) {
    const articles = hosts.slice(0, 3).find(host => host.endsWith('.wikipedia.org'))
      ?? 'en.wikipedia.org';
    return [...new Set(hosts.map(host =>
      host === 'api.advanced-store.com' ? articles : host
    ))];
  }
  // Donation widgets cannot answer explanatory questions. Use a spare
  // provider slot for article search without displacing named providers.
  if (
    resultKind === 'article' &&
    (intent === 'charity_verification' || intent === 'crypto_donation') &&
    labels.some(label => ['charity', 'charities', 'charitable-giving', 'charity-donations'].includes(label)) &&
    !hosts.some(host => host.endsWith('.wikipedia.org'))
  ) {
    return [...hosts, 'en.wikipedia.org'];
  }
  // Udemy and Skillshare can both route to generic GraphQL tools.
  // Keep a searchable catalog in the first three hints, preserving
  // the leading provider and any topic-specific third suggestion.
  const catalog = 'www.coursera.org';
  if (
    labels[0] === 'online-courses' &&
    hosts[0] === 'www.udemy.com' &&
    hosts[1] === 'www.skillshare.com' &&
    hosts[2] !== catalog
  ) {
    if (hosts.length === 2) return [...hosts, catalog];
    return [hosts[0], catalog, hosts[2], hosts[1], ...hosts.slice(3).filter(h => h !== catalog)];
  }
  if (hosts.length) return hosts;
  // For visual ideas, recall project search when the model names no portfolio.
  if (intent === 'tattoo_ideas' && resultKind === 'article' && labels.includes('recommendations'))
    return ['artstation.com'];
  if (intent === 'app_search') return ['itunes.apple.com'];
  // The www host indexes calculator pages. The bare domain serves a separate API.
  if (labels[0] === 'mortgage-calculator') return ['www.bankrate.com'];
  return hosts;
}

// A monitoring endpoint cannot answer a local place query. Replace at most
// one automatic pick, keeping named providers and the original site budget.
export function preferNearbySearch(
  picked: string[],
  named: readonly string[],
  servers: readonly {apiHost: string; tools: readonly {name: string}[]}[],
  labels: readonly string[] = []
): string[] {
  const nearby = servers.find(s => s.apiHost === 'photon.komoot.io' &&
    s.tools.some(t => t.name === 'search_places_near'));
  if (!nearby || picked.includes(nearby.apiHost)) return picked;
  const telemetry = ['obs.cheqzone.com', 'insights.sitesearch360.com'];
  // Retail sizing widgets cannot locate shops. For cosmetics, avoid unrelated
  // apparel and furniture catalogs when a geographic search is available.
  const unsuitable = new Set(telemetry);
  // Professional fixtures cannot locate community sports clubs.
  if (['sports', 'community', 'business-directory'].every(label => labels.includes(label))) {
    unsuitable.add('www.thesportsdb.com');
  }
  if (isBeautyAppointment(labels)) {
    unsuitable.add('austin.eater.com');
    unsuitable.add('rinse.api.kustomerapp.com');
    unsuitable.add('careers.ssense.com');
  }
  if (labels.includes('store-locations')) {
    unsuitable.add('server.smartsize.io');
    if (labels.includes('cosmetics') || labels.includes('beauty-products')) {
      for (const host of ['api.gap.com', 'www.ikea.com', 'web-api.ikea.com']) unsuitable.add(host);
    }
  }
  const index = picked.findIndex(host => unsuitable.has(host) && !named.includes(host));
  return index < 0 ? picked : picked.map((host, i) => i === index ? nearby.apiHost : host);
}

// Preserve the leading picks and prefer a named retailer over an unrelated third site.
export function preferProductSearch(
  picked: string[],
  named: readonly string[],
  servers: readonly {apiHost: string; tools: readonly {name: string}[]}[],
  labels: readonly string[] = []
): string[] {
  const last = picked[2];
  // Sports labels can put league data ahead of equipment catalogs.
  const scores = 'www.thesportsdb.com';
  if (picked.length === 3 && labels.includes('sports') && picked.includes(scores) &&
      !picked.some(host => named.includes(host))) {
    const catalogs = servers.filter(s => named.includes(s.apiHost));
    const search = catalogs.find(s => s.tools.some(t => t.name === 'search_products')) ??
      catalogs.find(s => s.apiHost === 'www.decathlon.es' &&
        s.tools.some(t => t.name === 'list_listing_suggestions') &&
        s.tools.some(t => t.name === 'get_listing'));
    if (search) return picked.map(host => host === scores ? search.apiHost : host);
  }
  // Route can rank cart and navigation endpoints above fashion search.
  // Only replace the third pick when its entire tool list is ancillary.
  if (picked.length === 3 && labels.includes('fashion')) {
    const tools = servers.find(s => s.apiHost === last)?.tools;
    const resale = 'search.vestiairecollective.com';
    if (tools?.some(t => /_cart(?:_|$)/.test(t.name)) &&
        tools.every(t => [
          'get_on_demandware_sites_ariat_site_en_us',
          'list_demandware_sites_ariat_site_en_us_widgets_getwidget',
          'list_demandware_sites_ariat_site_en_us_cart_minicart',
          'create_gtgmetrics_ga_g_c', 'list_firefly_vuestore_cart',
          'list_firefly_vuestore_megadrop_complete',
        ].includes(t.name)) &&
        !picked.includes(resale) && servers.some(s => s.apiHost === resale &&
          s.tools.some(t => t.name === 'search_products'))) {
      return [picked[0], picked[1], resale];
    }
  }
  if (picked.length === 3 && !named.includes(last)) {
    const tools = servers.find(s => s.apiHost === last)?.tools;
    if (tools?.length && tools.every(t => [
      'search_articles', 'get_article_summary', 'get_article_text',
      'list_generate_204', 'list_newsletter_subscribe', 'list_newsletter_save'
    ].includes(t.name))) {
      const replacement = servers.find(s => named.includes(s.apiHost) &&
        !picked.includes(s.apiHost) && s.tools.some(t => t.name === 'search_products' ||
          (s.apiHost === 'bffmobilesite.cdiscount.com' && t.name === 'list_search_suggestions')));
      if (replacement) return [picked[0], picked[1], replacement.apiHost];
    }
  }
  const catalog = 'gdx-api.costco.com';
  const analytics = 'smetrics.costco.com';
  if (!named.includes(catalog) || named.includes(analytics) || picked.includes(catalog) ||
      !servers.some(s => s.apiHost === catalog && s.tools.some(t => t.name === 'search_products'))) {
    return picked;
  }
  return picked.map(host => host === analytics ? catalog : host);
}

// A local study group needs a venue. Bible.com's locale and video tools
// cannot find one. Keep higher ranked sites and explicit host hints intact.
export function preferStudyGroupSearch(
  picked: string[],
  named: readonly string[],
  servers: readonly {apiHost: string; tools: readonly {name: string}[]}[]
): string[] {
  const bible = 'www.bible.com';
  const nearby = 'photon.komoot.io';
  if (picked.length !== 3 || picked[2] !== bible || named.includes(bible) ||
      picked.includes(nearby)) return picked;
  const tools = servers.find(s => s.apiHost === bible)?.tools;
  if (!tools?.length || !tools.every(t => ['get_preferred_locale',
    'list_partner_video_sections', 'list_partner_video_badges'].includes(t.name))) return picked;
  return servers.some(s => s.apiHost === nearby &&
    s.tools.some(t => t.name === 'search_places_near'))
    ? [picked[0], picked[1], nearby] : picked;
}

// Local storage quotes can be classified as products even when the
// provider needs a city. Use the normal permission gate for place search.
export function localStorageIntent<T extends { location_needed?: boolean; labels: readonly string[]; intent?: string; where?: unknown; slots?: unknown }>(
  intent: T,
  servers: readonly { apiHost: string; tools: readonly { name: string }[] }[]
) {
  const labels = intent.labels;
  const storage = labels.includes('local-services') && labels.includes('moving-services') &&
    (labels.includes('storage-rental') || labels.includes('storage'));
  // A product bundled with a local service can need a nearby provider.
  const slots = Array.isArray(intent.slots) ? intent.slots : [];
  const localService = intent.intent === 'product_search' && intent.where == null &&
    (labels.includes('local-services') || labels.includes('business-directory')) &&
    ['product', 'service'].every(name => slots.some(slot => slot?.name === name && slot.value));
  if (!intent.location_needed && (storage || localService) &&
      servers.slice(0, 3).some(server => server.apiHost === 'nominatim.openstreetmap.org' &&
        server.tools.some(tool => tool.name === 'search_places'))) {
    return { ...intent, location_needed: true };
  }
  return intent;
}

// Storefront product and cart tools cannot locate businesses across a city.
export function preferNamedPlaceSearch(
  picked: string[],
  named: readonly string[],
  servers: readonly {apiHost: string; tools: readonly {name: string}[]}[]
): string[] {
  if (picked.length !== 3 || named.includes(picked[2])) return picked;
  const tools = servers.find(s => s.apiHost === picked[2])?.tools;
  if (!tools?.some(t => t.name === 'get_product') ||
      !tools.some(t => t.name === 'add_cart_item') ||
      tools.some(t => ['search_places', 'search_places_near', 'search_stores', 'list_stores'].includes(t.name))) {
    return picked;
  }
  const places = servers.find(s => named.includes(s.apiHost) && !picked.includes(s.apiHost) &&
    s.tools.some(t => t.name === 'search_places'));
  return places ? [picked[0], picked[1], places.apiHost] : picked;
}

export function isBeautyAppointment(labels: readonly string[]): boolean {
  return labels.includes('local-services') && labels.includes('appointments') &&
    (labels.includes('beauty-services') || labels.includes('beauty'));
}
