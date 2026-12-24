// A rolling year can be collapsed to today by date resolution. Keep the
// provider's local end date and offset, including across leap years.
export function historyRange<T extends {
  intent?: string
  when?: {text?: string | null; start?: string | null; end?: string | null} | null
}>(intent: T, request: string): T {
  // Require a rolling duration in both the resolved phrase and the request.
  // Calendar years and single anniversaries have different boundaries.
  const rolling = /^(?:the (?:last|past) (?:year|12 months)|past (?:year|12 months)|(?:die )?letzten (?:12 monate|zwölf monate|jahres)|(?:la )?dernière année|(?:el )?último año|ultimo anno|último ano|(?:det )?senaste året|過去(?:1|一)年間?|过去(?:1|一)年|지난\s*(?:1년|한 해)간?|ย้อนหลัง(?:หนึ่ง|1)ปี|năm qua|останній рік|последний год)$/iu;
  const phrase = intent.when?.text?.trim() ?? '';
  const {start, end} = intent.when ?? {};
  if (!/^exchange_rate_(history|trend)$/.test(intent.intent ?? '') ||
      !rolling.test(phrase) || !request.toLowerCase().includes(phrase.toLowerCase()) ||
      /(?:\bago\b|anniversary|年前|년 전|назад|тому|trước|ก่อน)|\b(?:19|20)\d{2}\b/iu.test(request) ||
      !start || !end || start.slice(0, 10) !== end.slice(0, 10) ||
      !/^\d{4}-\d{2}-\d{2}(T|$)/.test(start) || !Number.isFinite(Date.parse(start))) return intent;
  const year = Number(start.slice(0, 4)) - 1;
  const day = start.slice(4, 10) === '-02-29' ? '-02-28' : start.slice(4, 10);
  return {...intent, when: {...intent.when, start: year + day + start.slice(10)}};
}
