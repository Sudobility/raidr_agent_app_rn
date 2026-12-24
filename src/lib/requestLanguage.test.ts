import { requestLanguage } from './requestLanguage';

test.each([['近くで口コミのいい循環器科医', 'zh-Hans'], ['宝くじに当たったら税金はいくら？', 'zh-Hant']])(
  'recognizes Japanese grammar in %s', (text, language) => {
    const intent = {language};
    expect(requestLanguage(intent, text, 'ja-JP').language).toBe('ja');
    expect(requestLanguage(intent, text, 'zh-TW')).toBe(intent);
    expect(requestLanguage(intent, '東京医院', 'ja-JP')).toBe(intent);
  });
