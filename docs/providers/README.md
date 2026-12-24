# Data providers

In **Settings → AI & API keys**, select a category under **Free plans**. Check the free limits, open the provider's signup page, then use **Add key** on the same card. A single account can cover multiple services. RealtyAPI currently needs the same key saved under each market you want to use.

Use a free account without a payment method, paid features or automatic top-ups. Limits change, and some providers meter each result or share a quota across products. RaidR cannot check your subscription or guarantee a zero bill on a paid account. AI engine and RaidR credit usage are separate. **Other sites** lists discovered site integrations with unverified pricing.

## Choosing a source

Free-plan details were checked on 2026-12-22. Keyed integrations were exercised with test credentials and simulated responses. Confirm the current plan and exact endpoint coverage before relying on them.

| Request | Provider and access | How to interpret results |
| --- | --- | --- |
| Compare device specifications | [MobileAPI](https://mobileapi.dev/) offers 50 requests per month, five per minute | [Look up one device at a time](https://mobileapi.dev/docs/). Compare exact models, storage, and variants. A launch price is historical. |
| Compare merchant prices | [SerpApi](https://serpapi.com/pricing) offers 250 searches per month across engines | [Google Shopping](https://serpapi.com/google-shopping-api) supplies store offers. Match country, currency, model, condition and storage. Missing shipping or tax is unknown. Check the seller before buying. |
| Find a lot and its recorded owner in the US | [PropertyLayer](https://propertylayer.com/api) offers 100 monthly credits | Supply a full address including the unit. The API returns parcel and assessor data where available. Multiple parcels may match. A recorded owner may be an entity. [Use restrictions](https://propertylayer.com/terms) apply. |
| Check recent US permits and property details | [Shovels](https://www.shovels.ai/pricing/) offers 500 monthly record credits, one year of history and ten results per query | Resolve the address first. Use only a matching address ID for lot, owner or permit queries. Coverage, reporting delays and result limits mean an empty search is inconclusive. Verify against the issuing municipality. |
| Search property listings | [RealtyAPI](https://www.realtyapi.io/pricing) offers 250 shared monthly requests | Uses the markets from MogulGame for US, Canada, UK, UAE, Spain and Australia. Listings are distinct from public records. |
| Find places and driving routes | [TomTom Freemium](https://docs.tomtom.com/platform/documentation/my-tomtom/plans-balance-and-top-ups) and [Geoapify](https://www.geoapify.com/pricing/) | TomTom uses product quotas. Geoapify offers 3,000 credits a day and requires attribution. Routing needs coordinates. |
| Geocode addresses | [Geocodio](https://www.geocod.io/pricing/) offers 2,500 free daily lookups in the US and Canada | [US Census](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html) and [UK Postcodes.io](https://api.postcodes.io/docs/overview/) are keyless. |
| Check weather | [WeatherAPI](https://www.weatherapi.com/pricing.aspx) and [OpenWeather](https://openweathermap.org/price) | Use free current conditions and forecast products. The OpenWeather adapter avoids One Call. |
| Search foods by name | [USDA FoodData Central](https://fdc.nal.usda.gov/api-guide/) offers a [free key](https://fdc.nal.usda.gov/api-key-signup/) | Match preparation and units. The default rate limit is per IP and may be shared by users on the same server. |
| Read a packaged food label | [Open Food Facts](https://openfoodfacts.github.io/openfoodfacts-server/api/) needs no key | Supply the printed barcode including leading zeros. Distinguish per serving from per 100 g. Community records may be incomplete. |
| Compare economic indicators | [World Bank](https://datahelpdesk.worldbank.org/knowledgebase/articles/889392), [BLS](https://www.bls.gov/developers/api_faqs.htm) and [Frankfurter](https://frankfurter.dev/) need no key | Use World Bank for annual indicators, BLS for US monthly series and Frankfurter for daily exchange rates. BLS allows 25 unregistered queries daily. Preserve units and reference dates. |
| List public holidays | [Nager.Holidays](https://nagerholidays.com/api) needs no key | Supply country and year. Respect regional restrictions and the returned holiday type. |
| Convert a date | Built-in server conversion using [Intl calendars](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/supportedValuesOf) and the keyless [Hebcal converter](https://www.hebcal.com/home/219/hebrew-date-converter-rest-api) | Gregorian dates convert to Chinese, Korean, Hebrew, Persian, Islamic civil, Umm al-Qura and other supported calendars. Reverse conversion is implemented for Hebrew dates. UTC civil dates can differ from local sunset or lunar observance. |
| Find transit connections | [Swiss public transport](https://transport.opendata.ch/docs.html) and [Boston MBTA](https://api-v3.mbta.com/) need no key for these lookups | Swiss station search and connections, Boston stops and departures. Public quotas apply. |
| Search papers or documentation | [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/access-and-authentication), [Microsoft Learn MCP](https://github.com/MicrosoftDocs/mcp) and [DeepWiki MCP](https://mcp.deepwiki.com/) | Keyless scholarly search, Microsoft documentation and public repository questions. Send public information only. |

The [Google Maps demo key](https://developers.google.com/maps/demo-key) is for prototypes. Ordinary billing-enabled Maps keys and products with mandatory overages are excluded from the free recommendations.

## Execution and credentials

The [reviewed operations](../../../raidr_agent_api/src/services/intentProviders.ts) define the available hosts, schemas, quota guidance and supported regions. The [session implementation](../../../raidr_agent_api/src/services/providerSession.ts) executes fixed GET endpoints, local date conversion, or named read-only tools over the MCP SDK. It rejects unexpected parameters and redirects, suppresses repeated calls in one session and stops after HTTP 402 or 429. Budgeting spans more than a single session, so these checks cannot enforce a monthly limit.

The app saves keys using the device Keychain with a session-memory fallback. The router receives only the names of connected reviewed providers. The selected key travels through the RaidR agent server for the run and is attached to its matching provider request. Returned data may be processed by the selected AI engine and appear in history. Do not include secrets in search text.

## Discovery indexes

The compressed JSON Lines files are developer reference material. The app does not load them. The [APIs.guru directory](https://apis.guru/about) supplies OpenAPI metadata and the [official MCP Registry](https://modelcontextprotocol.io/registry/about) supplies active, latest-version remote HTTPS entries supporting Streamable HTTP. A server can have multiple endpoints. Listing is no assurance of ownership, license, pricing, privacy or compatibility. Verify each provider's terms, tool schema, signup flow and hard spending limits before enabling any operation.

Run these commands from the app root to search offline or rebuild from public metadata.

```sh
python3 scripts/providers/search.py --source apis weather
python3 scripts/providers/search.py --source mcp --site learn.microsoft.com
python3 scripts/providers/refresh.py
```

Refresh reads the two public directories. It does not visit listed providers, install packages or execute catalog tools. The snapshot excludes URL credentials, query strings, templates and some opaque remote paths. Keep these files outside application imports.
