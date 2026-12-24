// Han characters are shared. Require multiple hiragana in the request itself
// before correcting a Chinese classification in a Japanese locale.
export function requestLanguage<T extends { language?: string | null }>(
  intent: T, text: string, locale?: string
): T {
  // Locale alone cannot distinguish scripts. Require two distinct simplified
  // spellings and abstain when the request also has traditional spellings.
  if (/^zh-(?:Hans|SG|CN)(?:-|$)/i.test(locale ?? '') &&
      /^zh-(?:Hant|TW|HK|MO)(?:-|$)/i.test(intent.language ?? '') &&
      !/[腳傷鍛煉讓變筆記電腦熱帶國線數據學課頂維費較訴車罰單運動醫藥體練習問時間價錢買賣網頁開關門點預約臺灣繁]/u.test(text) &&
      new Set(text.match(/[脚伤锻炼让变笔记电脑热带国线数据学课顶维费较诉车罚单运动医药体练习问时间价钱买卖网页开关门点预约台湾]/gu)).size >= 2) {
    return { ...intent, language: 'zh-Hans' };
  }
  // "Ferramenta" also occurs in Portuguese. Require Italian phrasing
  // around proximity or time as well as a separate Italian qualifier.
  if (/^it(?:-|$)/i.test(locale ?? '') && /^pt(?:-|$)/i.test(intent.language ?? '') &&
      /\b(?:vicin[ao] a me|nelle vicinanze|qui vicino|fino a tardi|fino alle)\b/iu.test(text) &&
      /\b(?:apert[aeio]|chiudono|negozi|cerco|trova(?:mi)?|miglior[ei])\b/iu.test(text)) {
    return { ...intent, language: 'it' };
  }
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
