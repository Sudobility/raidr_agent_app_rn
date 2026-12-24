# How the agent app handles intent

The app's one-shot retrieval flow goes from **Ask → Sites → Prepare → Results**. [`agentFlow.ts`](../src/lib/agentFlow.ts) sends Intent, Route, Prepare, and Run requests to `raidr_agent_api`. Local Claude Code or Codex in the app serves the separate autonomous agent loop. The E2E harness can point the same retrieval calls at a local API configured to use Claude Code.

## 1. Ask and understand the request

[AskScreen](../src/screens/AskScreen.tsx) trims the user's text, waits for sign-in if needed, and calls `POST /intent`. [Device context](../src/lib/deviceContext.ts) contributes country, locale, time zone, and the current time with its UTC offset when available. That context helps select providers and interpret requests such as “tonight.” Device coordinates are collected later if the flow requires them.

The API combines the site label vocabulary with topics from public APIs and connected free-plan providers before it calls the intent model. It also plans provider discovery and ranks potential sites using catalog labels, known providers, and web search when configured and selected for the request. The response includes a structured `AgentIntent` and candidate providers.

| Intent fields | How the flow uses them |
| --- | --- |
| `intent`, `what`, `query` | Represent the request category, the requested action, and a query suitable for search. |
| `labels`, `resultKind`, `selection` | Describe relevant catalog categories, the expected result type, and the selection preference. |
| `who`, `how`, `when`, `where`, `why`, `slots` | Carry entities, constraints, preferences, time, place, context, and structured values for later planning. |
| `location_needed` | Indicates that the flow needs current location. A named place can be carried in `where` without requiring the device's position. |
| `language` | Identifies the language of the request. Route uses it for recall and filtering, and subsequent steps use it for user-facing text. |

The type contract lives in [`raidr_agent_types/src/agent.ts`](../../raidr_agent_types/src/agent.ts). Intent describes what the user wants. The published site catalog and the reviewed provider definitions supply the executable tool schemas.

## 2. Route to sources

[Intent source selection](../src/lib/intentSources.ts) sends the host names of reviewed providers with a saved key to both `/intent` and `/route`. The device withholds credential values until execution. The API [matches providers](../../raidr_agent_api/src/services/intentProviders.ts) from the structured intent, query, labels, named hosts, request text, and country. A destination inferred during planning can differ from the device's region.

| Method shown on Choose sources | Execution |
| --- | --- |
| Site API | The existing catalog, planner and site connector handle the site's tools. |
| Site MCP | The agent server opens a reviewed MCP endpoint, checks advertised tools and invokes an allowed read operation. |
| Free API | The agent server calls a fixed provider adapter. Keyless services are available immediately. Keyed services appear when the user has saved a key. The built-in calendar converter also uses this path. |

The API returns the method on each intent candidate and routed server. The app preserves this when building the selection list. Older site-only results default to Site API. The server resolves the actual execution method from its own host registry. The user can combine sources, for example to check model specifications and compare store prices.

Ask sends the original request, structured intent, language, device country and optional destination to `POST /route`. Up to five site hints derived by [app routing rules](../src/lib/routeHosts.ts) are separate from matched MCP and free-API hosts. A timeout or server error in upstream site search can still return matching reviewed providers. Explicit database outages remain visible.

The API adds general sources where applicable, asks the catalog to rank relevant server tools, and combines the results with relevant known providers. It applies language and service-area filtering and demotes sites with a poor execution track record. The returned bundle includes ranked servers and their tools and auth information.

The app maps those servers into the Sites list and initializes the selection with up to eight ranked sites. The user can adjust the selection before continuing. The app keeps the request, intent, candidates, routed tool bundle, and later form data in the in-memory [run-flow store](../src/stores/runFlowStore.ts). It can update the location requirement for specific requests once it sees the routed tools, then prompts for location if needed.

**App versus E2E.** The app supports up to eight selected sites. The E2E harness defaults to five, with eight available as an explicit diagnostic option. Both supply the candidates ranked below the selection to Prepare as alternates. Pass `--no-alternates` to an E2E run to compare against older receipts, which sent none.

The agent API adds relevant [reviewed data providers and MCP tools](providers/README.md) to the ranked site results. Keyed providers require a matching saved host. Public APIs and read-only MCP servers can run without user credentials. The same Prepare and Run flow handles these sources. The external discovery indexes are separate from the executable provider list.

## 3. Prepare the selected sites

[PrepareScreen](../src/screens/PrepareScreen.tsx) sends the original request, structured intent, selected site hosts, optional location, and lower-ranked alternates to `POST /prepare`. Alternates are taken from below the last selected site in the ranking. The API loads each site's catalog context and the planner chooses tools and identifies the inputs and credentials needed.

The response contains a plan per site plus a merged form. Unsupported sites are reported and left out of the form. Given alternates, the planner tries them when fewer than three sites are supported. It checks at most 16 alternates. A plan can run anonymously, require credentials, or let the user optionally sign in for more functionality.

The app prepares defaults, checks required inputs and authorization, and saves coerced form values. A value already present in the request can be used when the plan exposes an appropriate supported input. If a truly required value is missing, the form collects it from the user.

## 4. Run and show results

[ResultsScreen](../src/screens/ResultsScreen.tsx) starts `POST /runs` through the agent transport. It supplies the request and intent, the runnable prepared sites with their tools and applicable credentials, the resolved inputs, and location when needed. The service executes tools and streams progress and result cards to the app. Results can be grouped or shown on a map where the intent and returned data support it.

## Chat and saved agents

Chat and conversational turns select from `/intent` directly. The [device connector](../src/lib/intentConnector.ts) loads each selected host's context and opens ordinary site APIs directly. It sends reviewed calls to the authenticated `POST /providers/call` endpoint so the same parameter mapping, credential rules and MCP negotiation apply in chat and structured runs. Saved autonomous agents keep their configured host. The assistant treats reviewed MCP lookups as reads even though MCP uses HTTP POST.

For Shovels, the server keeps only resolved address IDs in a short-lived per-user continuation. A process restart or a different replica can require a new address lookup. The app never supplies an endpoint URL or a provider execution method to the call endpoint.

## Where to diagnose a failure

| Symptom | Check first |
| --- | --- |
| Wrong action, query, result type, time, place, or language | Inspect the `/intent` output against the original request and context. Verify that the structured fields preserve the user's constraints. |
| A suitable tool exists but never appears among candidates | Check the manifest's description and labels, index availability, the request and `knownHosts` sent to Route, and ranking or locale filtering. |
| The right site appears but Prepare picks an unrelated tool or marks it unsupported | Compare the tool descriptions, schemas, and auth prerequisites with the request. Inspect the selected hosts, planned tools, and any alternates. |
| Prepare asks for a field that the request already supplies | Compare intent slots and constraints with the tool input schema and the generated form. Inspect the default and coercion before changing validation. |
| The right planned tool fails at Run | Compare actual arguments and wire encoding with the manifest and a successful observed call. Check the upstream response. If it contained items, inspect extraction. |
| No published tool covers the capability and locale | Queue a suitable source and retest after the relevant tool is published to the same catalog. See [the crawler guide](crawler.md). |

For implementation details, see the [agent API route handlers](../../raidr_agent_api/src/routes/agent.ts), [shared runner steps](../../raidr_agent_lib/src/business/runner/steps.ts), and [E2E fix-and-retest procedure](fixing.md).
