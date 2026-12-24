import { requestLanguage } from './requestLanguage';

test.each([['近くで口コミのいい循環器科医', 'zh-Hans'], ['宝くじに当たったら税金はいくら？', 'zh-Hant']])(
  'recognizes Japanese grammar in %s', (text, language) => {
    const intent = {language};
    expect(requestLanguage(intent, text, 'ja-JP').language).toBe('ja');
    expect(requestLanguage(intent, text, 'zh-TW')).toBe(intent);
    expect(requestLanguage(intent, '東京医院', 'ja-JP')).toBe(intent);
  });

test.each([
  'Ferramenta aperte fino a tardi vicino a me',
  'Cerco una farmacia qui vicino',
  'Ristoranti aperti fino alle 23',
  'Migliori hotel nelle vicinanze',
])('corrects Portuguese classification with Italian grammar in %s', text => {
  const intent = {language: 'pt-BR', selection: 'explicit'};
  expect(requestLanguage(intent, text, 'it-IT')).toEqual({...intent, language: 'it'});
  expect(requestLanguage(intent, text, 'pt-BR')).toBe(intent);
});

test.each(['Lojas de ferragens abertas até tarde perto de mim', 'Ferramenta Roma',
  'Reservar no restaurante Qui Vicino', 'Trova il sito di Leroy Merlin'])(
  'preserves insufficient or Portuguese evidence in %s', text => {
    const intent = {language: 'pt'};
    expect(requestLanguage(intent, text, 'it-IT')).toBe(intent);
  });

test.each(['脚踝扭伤后如何恢复', '受伤后可以做哪些运动', '预约明天的门诊', '网络课程价格'])(
  'uses simplified script evidence in %s', text => {
    const intent = {language: 'zh-Hant', selection: 'explicit'};
    for (const locale of ['zh-SG', 'zh-CN', 'zh-Hans-SG']) {
      expect(requestLanguage(intent, text, locale)).toEqual({...intent, language: 'zh-Hans'});
    }
    expect(requestLanguage(intent, text, 'zh-Hant-SG')).toBe(intent);
    expect(requestLanguage(intent, text, 'zh-TW')).toBe(intent);
  });

test.each(['腳踝扭傷後最好做的運動', '東京医院', '车车', '請問运动時間', 'Singapore clinic'])(
  'keeps traditional or inconclusive text %s', text => {
    const intent = {language: 'zh-Hant'};
    expect(requestLanguage(intent, text, 'zh-SG')).toBe(intent);
  });
