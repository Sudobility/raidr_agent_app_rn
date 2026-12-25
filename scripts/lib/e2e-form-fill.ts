/**
 * The user's side of the Prepare form in E2E.
 *
 * In the app a required field the request left open is asked on the Prepare
 * screen, and the user types the answer before Run. E2E has no user, so a
 * case used to fail there ("hotels with a roll-in shower" needs a city). This
 * answers the open fields as the scenario's user would: the local Claude Code
 * CLI is told who is asking (their request, country, time zone, position and
 * date) and replies with the values that person would type. Each answer is
 * then checked by the app's own form rules; one that does not pass stays
 * unanswered and the case fails as before.
 */
import type { FormField } from '@sudobility/raidr_agent_types';
import { askClaude } from './e2e-judge';

export interface FormUser {
  intent?: string | null;
  request: string;
  /** Language the request was asked in (BCP 47 or a suite language key). */
  lang: string;
  country: string;
  timeZone: string;
  location: { latitude: number; longitude: number };
  /** The user's local date, `YYYY-MM-DD`. */
  today: string;
}

export type FormAnswers = Record<string, string | boolean | string[]>;

function describe(field: FormField): string {
  const options = field.options?.length
    ? ` Options (answer with the value): ${field.options.map(o => `${JSON.stringify(o.value)} (${o.label})`).join(', ')}.`
    : '';
  return `- ${JSON.stringify(field.name)} (${field.type}): ${field.label}.${field.description ? ` ${field.description}` : ''}${options}`;
}

export function fillPrompt(user: FormUser, fields: FormField[]): string {
  return [
    'You are standing in for a person using an assistant app. They asked the request below, and the',
    'app now shows a short form with the required fields their request left open. Answer each field',
    'the way this person most plausibly would, so the search can run.',
    '',
    `Request: ${user.request}`,
    `Their language: ${user.lang}. Their country: ${user.country}. Their time zone: ${user.timeZone}.`,
    `They are at latitude ${user.location.latitude}, longitude ${user.location.longitude}. Today is ${user.today} for them.`,
    '',
    'Fields:',
    ...fields.map(describe),
    '',
    'Rules:',
    ...(['origin', 'destination'].every(name => fields.some(field => field.name === name))
      ? [
          '- For a flexible route search or rate comparison, answer origin and destination together. Preserve stated endpoints, direction, dates and constraints. Use the current location only as a default origin. Choose a plausible distinct destination within the requested area for an unspecified flexible search. Match each field’s units and options.',
          '- Never invent an existing itinerary, personal address, transaction details or consent. Leave unknown private details open.',
        ]
      : fields.length === 1 && fields[0].name === 'destination' &&
      ['flight_booking', 'flight_search', 'bus_ticket_search', 'train_ticket_search'].includes(user.intent ?? '')
      ? ['- For an open-ended ticket search, choose a plausible served destination distinct from the departure city. Preserve any stated destination, region, date and direction. Never guess a home address, existing itinerary or booking detail. Leave it open if constrained and unknown.']
      : ['- A place they did not name is where they are: the city at their position, written in their language.']),
    ...(['exchange_rate', 'currency_conversion'].includes(user.intent ?? '') &&
      fields.every(f => ['base_currency', 'from_currency', 'to_currency'].includes(f.name))
      ? ['- For a rate lookup use ISO 4217 codes. Keep stated currencies and direction. For an explicitly flexible pair of major currencies choose two distinct major currencies. For the user’s local currency use their country’s currency if unambiguous. Use the same source for base_currency and from_currency even when it matches the target. Never assume an account currency or invent a transfer.']
      : []),
    '- A keyword or subject is taken from the request, in its own words and language.',
    '- date is YYYY-MM-DD, datetime is YYYY-MM-DDTHH:MM, both in the near future; number is digits only.',
    ...(fields.length === 1 && fields[0].type === 'date' &&
      ['start_date', 'departure_date'].includes(fields[0].name)
      ? [`- Answer only ${fields[0].name} as a local YYYY-MM-DD date. Preserve explicit dates and resolve relative dates from their local today. For a flexible search with no date specified, choose a plausible upcoming date within any requested season or time window. Do not add a return date or assume a date for an existing reservation.`]
      : []),
    ...(['start_date', 'end_date'].every(name =>
      fields.some(field => field.name === name && field.type === 'date'))
      ? ['- Answer start_date and end_date together as a single search window. Respect explicit dates and duration, including nights across month boundaries. If dates are flexible, choose a realistic upcoming window. Never reverse the dates.']
      : []),
    '- select takes one option value, multiselect a list of option values, boolean true or false.',
    '- Leave out a field only a real person could know (an order number, an account, a name).',
    '',
    'Reply with one JSON object and nothing else, keyed by field name:',
    '{"<field name>": <value>, ...}',
  ].join('\n');
}

/** The first balanced `{...}` in `text`, or null. */
function firstObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

/** The answers in a model reply for `fields`, as draft values. Unknown names are dropped. */
export function parseAnswers(text: string, fields: FormField[]): FormAnswers {
  const json = firstObject(text);
  if (!json) return {};
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
  const answers: FormAnswers = {};
  for (const field of fields) {
    const value = raw?.[field.name];
    if (value === null || value === undefined || value === '') continue;
    if (field.type === 'boolean') {
      if (typeof value === 'boolean') answers[field.name] = value;
    } else if (field.type === 'multiselect') {
      const list = (Array.isArray(value) ? value : [value]).filter(
        (v): v is string => typeof v === 'string' && !!v.trim());
      if (list.length) answers[field.name] = list;
    } else if (typeof value === 'string' || typeof value === 'number') {
      answers[field.name] = String(value).trim().slice(0, 200);
    }
  }
  return answers;
}

/** What the scenario's user would type into `fields`; empty when the CLI gives no usable reply. */
export async function answerForm(
  user: FormUser,
  fields: FormField[],
  ask: (prompt: string, timeoutMs: number) => Promise<string> = askClaude,
  timeoutMs = 60_000
): Promise<FormAnswers> {
  if (fields.length === 0) return {};
  try {
    return parseAnswers(await ask(fillPrompt(user, fields), timeoutMs), fields);
  } catch {
    return {};
  }
}

/**
 * The second question for fields the first answer left open because only the
 * person could know them (their phone model, their street, a parcel number).
 * The app would wait for the user here; E2E has none, so the stand-in gives
 * what a typical person in that place would have, which lets the run go ahead.
 * A yes/no field is a consent or a choice and is never answered this way.
 */
export function examplePrompt(user: FormUser, fields: FormField[]): string {
  return [
    'You are standing in for a person using an assistant app in a test. They asked the request below.',
    'The app needs the fields listed to run the search, and each is a personal detail the request did',
    'not give. Give a realistic example for each, the value a typical person in their place would have:',
    'a widely sold phone or car model in their country, a real street address or station near their',
    'position, a popular destination from their city, a correctly formatted reference number for a',
    'carrier or office that serves their country. Keep everything the request does state.',
    '',
    `Request: ${user.request}`,
    `Their language: ${user.lang}. Their country: ${user.country}. Their time zone: ${user.timeZone}.`,
    `They are at latitude ${user.location.latitude}, longitude ${user.location.longitude}. Today is ${user.today} for them.`,
    '',
    'Fields:',
    ...fields.map(describe),
    '',
    'Rules:',
    '- Places are written in their language. date is YYYY-MM-DD in the near future; number is digits only.',
    '- select takes one option value, multiselect a list of option values.',
    '',
    'Reply with one JSON object and nothing else, keyed by field name:',
    '{"<field name>": <value>, ...}',
  ].join('\n');
}

/** Example values for the personal fields the first answer left open; never a yes/no field. */
export async function exampleAnswers(
  user: FormUser,
  fields: FormField[],
  ask: (prompt: string, timeoutMs: number) => Promise<string> = askClaude,
  timeoutMs = 60_000
): Promise<FormAnswers> {
  const open = fields.filter(field => field.type !== 'boolean');
  if (open.length === 0) return {};
  try {
    return parseAnswers(await ask(examplePrompt(user, open), timeoutMs), open);
  } catch {
    return {};
  }
}
