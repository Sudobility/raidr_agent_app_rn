import type { AgentIntent, ResultItem } from '@sudobility/raidr_agent_types';

/** A place result or a request whose answer depends on a named or current place. */
export function isLocationIntent(intent: AgentIntent | null | undefined): boolean {
  return intent?.resultKind === 'place' || intent?.where != null;
}

/** Reject malformed points so a bad extractor or geocoder answer cannot move the map. */
export function validCoordinates(
  point: { latitude: unknown; longitude: unknown } | null | undefined
): point is { latitude: number; longitude: number } {
  return point != null &&
    typeof point.latitude === 'number' &&
    typeof point.longitude === 'number' &&
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    Math.abs(point.latitude) <= 90 &&
    Math.abs(point.longitude) <= 180;
}

export function hasResultCoordinates(
  item: ResultItem
): item is ResultItem & { location: { latitude: number; longitude: number } } {
  return validCoordinates(item.location);
}

/** Show the source's address or place name, then coordinates if no text exists. */
export function resultLocationText(item: ResultItem): string | null {
  const findField = (pattern: RegExp) => item.fields.find(({ label, value }) =>
    pattern.test(label.trim()) && value.trim().length > 0
  );
  const field = findField(/^(?:venue(?: name)?|location name)$/i) ??
    findField(/^(?:(?:venue |street )?address|location|place|city|neighbou?rhood|coordinates?)$/i);
  if (field) return field.value.trim();
  if (hasResultCoordinates(item)) {
    return `${item.location.latitude.toFixed(5)}, ${item.location.longitude.toFixed(5)}`;
  }
  return null;
}
