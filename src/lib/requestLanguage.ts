// Han characters are shared. Require multiple hiragana in the request itself
// before correcting a Chinese classification in a Japanese locale.
export function requestLanguage<T extends { language?: string | null }>(
  intent: T, text: string, locale?: string
): T {
  // French and Italian share terms like "golf" and "handicap". Require
  // Italian grammar and a distinct Italian content word in the user's text.
  if (/^it(?:-|$)/i.test(locale ?? '') && /^fr(?:-|$)/i.test(intent.language ?? '') &&
      /\b(?:dell['’]|nel\b|nella\b|degli\b|delle\b)/iu.test(text) &&
      /\b(?:regole|spiegat[aeio]|spiegazione|funziona|significato)\b/iu.test(text)) {
    return { ...intent, language: 'it' };
  }
  // German compound spelling disambiguates otherwise English studio names.
  if (/^de(?:-|$)/i.test(locale ?? '') && intent.language === 'en' &&
      /\b[\w-]+-Studios in [A-ZÄÖÜ]/.test(text)) return { ...intent, language: 'de' };
  if (!/^ja(?:-|$)/i.test(locale ?? '') || !/^zh(?:-|$)/i.test(intent.language ?? '') ||
      !/[ぁ-ゖ]{2}/.test(text)) return intent;
  return { ...intent, language: 'ja' };
}
