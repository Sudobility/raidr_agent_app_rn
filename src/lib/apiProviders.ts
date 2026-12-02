/**
 * Well-known API providers whose tools raidr can run with the user's own key.
 *
 * raidr's catalog builds the tools from each provider's API documentation; the
 * key itself is the user's, stored only in this device's Keychain (see
 * {@link ./toolApiKeys}) and sent per call, never to a raidr server. This table
 * is purely for the UI: it gives each `apiHost` a friendly name, a one-line
 * blurb, and a link where the user signs up for their own key — so the API Keys
 * screen can offer the common providers up front and, when a run needs a key
 * for a host, point the user straight at where to get one.
 *
 * `apiHost` must match the catalog manifest's host exactly (it is the key both
 * {@link ./toolApiKeys} and the prepared plan use). Signup URLs are the
 * provider's own developer console / key page.
 */

export type ApiProviderCategory =
  | 'dining'
  | 'places'
  | 'events'
  | 'weather'
  | 'media'
  | 'news';

export interface ApiProvider {
  /** Catalog API host; the Keychain key is stored under this. */
  apiHost: string;
  /** Friendly name shown in the UI. */
  name: string;
  /** One line on what the key unlocks. */
  blurb: string;
  /** The provider's page where the user creates/finds their key. */
  keyUrl: string;
  category: ApiProviderCategory;
}

/**
 * Curated common providers. Restaurant/review and places sources come first
 * (the home screen's most common ask), then the other common consumer APIs.
 * Add a provider here the moment its tools are in the catalog.
 */
export const API_PROVIDERS: readonly ApiProvider[] = [
  {
    apiHost: 'api.yelp.com',
    name: 'Yelp Fusion',
    blurb: 'Business search and reviews — restaurants, bars, local services.',
    keyUrl: 'https://www.yelp.com/developers/v3/manage_app',
    category: 'dining',
  },
  {
    apiHost: 'places.googleapis.com',
    name: 'Google Places',
    blurb: 'Place search, details, ratings and reviews across the globe.',
    keyUrl:
      'https://developers.google.com/maps/documentation/places/web-service/get-api-key',
    category: 'places',
  },
  {
    apiHost: 'api.foursquare.com',
    name: 'Foursquare Places',
    blurb: 'Venue search and place details with categories and tips.',
    keyUrl: 'https://location.foursquare.com/developer/',
    category: 'places',
  },
  {
    apiHost: 'api.content.tripadvisor.com',
    name: 'Tripadvisor Content',
    blurb: 'Locations, ratings and reviews for restaurants, hotels and attractions.',
    keyUrl: 'https://www.tripadvisor.com/developers',
    category: 'dining',
  },
  {
    apiHost: 'app.ticketmaster.com',
    name: 'Ticketmaster Discovery',
    blurb: 'Concerts, sports and events with dates, venues and ticket links.',
    keyUrl: 'https://developer.ticketmaster.com/',
    category: 'events',
  },
  {
    apiHost: 'api.openweathermap.org',
    name: 'OpenWeather',
    blurb: 'Current weather and forecasts by city or coordinates.',
    keyUrl: 'https://home.openweathermap.org/api_keys',
    category: 'weather',
  },
  {
    apiHost: 'api.themoviedb.org',
    name: 'TMDB',
    blurb: 'Movies and TV — search, details, ratings and recommendations.',
    keyUrl: 'https://www.themoviedb.org/settings/api',
    category: 'media',
  },
  {
    apiHost: 'newsapi.org',
    name: 'NewsAPI',
    blurb: 'Headlines and article search across thousands of sources.',
    keyUrl: 'https://newsapi.org/register',
    category: 'news',
  },
];

const BY_HOST = new Map(API_PROVIDERS.map(p => [p.apiHost, p]));

/** The known provider for an API host, or null for an unlisted one. */
export function providerForHost(apiHost: string): ApiProvider | null {
  return BY_HOST.get(apiHost.trim().toLowerCase()) ?? null;
}
