/**
 * The most labels an intent may carry. The server turns down a longer list
 * (`agentIntentSchema` in raidr_agent_lib), and with it the whole Route,
 * Prepare or Run call the intent is sent in.
 */
export const MAX_INTENT_LABELS = 6;

/**
 * `intent` with no more labels than the server takes. The rules that
 * reshape an intent on the device add labels to a list the model may already
 * have filled, and a seventh label failed the next call ("crochet patterns"
 * came back from Route as an invalid request). A label a rule added is there
 * to steer routing, so it stays; the model's last labels make room. Order is
 * kept: the first label is the request's main subject.
 */
export function withinLabelLimit<T extends { labels: string[] }>(
  intent: T,
  fromModel: readonly string[] | undefined
): T {
  if (!Array.isArray(intent.labels)) return intent;
  const labels = [...new Set(intent.labels)];
  if (labels.length <= MAX_INTENT_LABELS) {
    return labels.length === intent.labels.length ? intent : { ...intent, labels };
  }
  const model = new Set(fromModel ?? []);
  const added = labels.filter(label => !model.has(label)).slice(0, MAX_INTENT_LABELS);
  const kept = new Set([
    ...added,
    ...labels.filter(label => model.has(label)).slice(0, MAX_INTENT_LABELS - added.length),
  ]);
  return { ...intent, labels: labels.filter(label => kept.has(label)) };
}
