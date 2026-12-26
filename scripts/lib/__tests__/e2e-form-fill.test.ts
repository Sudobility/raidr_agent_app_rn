import { answerForm, exampleAnswers, fillPrompt, parseAnswers } from '../e2e-form-fill';

const user = {
  request: 'ロールインシャワー付きの車いす対応ホテル',
  lang: 'ja',
  country: 'JP',
  timeZone: 'Asia/Tokyo',
  location: { latitude: 35.6762, longitude: 139.6503 },
  today: '2026-12-24',
};
const field = (name: string, type: string, extra: object = {}) =>
  ({ name, label: name, type, required: true, ...extra }) as never;

describe('e2e form fill', () => {
  it('tells the stand-in who is asking and which fields are open', () => {
    const prompt = fillPrompt(user, [
      field('location', 'text'),
      field('sort', 'select', { options: [{ value: 'price', label: 'Price' }] }),
    ]);
    expect(prompt).toContain(user.request);
    expect(prompt).toContain('Asia/Tokyo');
    expect(prompt).toContain('"location" (text)');
    expect(prompt).toContain('"price" (Price)');
  });

  it('reads answers by field type and drops unknown names', () => {
    const fields = [
      field('location', 'text'),
      field('party_size', 'number'),
      field('pets', 'boolean'),
      field('amenities', 'multiselect'),
    ];
    expect(
      parseAnswers(
        '```json\n{"location":" 東京 ","party_size":2,"pets":false,"amenities":["wifi"],"extra":"x"}\n```',
        fields
      )
    ).toEqual({ location: '東京', party_size: '2', pets: false, amenities: ['wifi'] });
  });

  it('leaves a field open when the stand-in has no answer', () => {
    expect(parseAnswers('{"location":null,"order_number":""}', [
      field('location', 'text'),
      field('order_number', 'text'),
    ])).toEqual({});
    expect(parseAnswers('I cannot say.', [field('location', 'text')])).toEqual({});
  });

  it('asks once, and answers nothing when the CLI fails', async () => {
    const asked: string[] = [];
    const answers = await answerForm(user, [field('location', 'text'), field('keyword', 'text')], async prompt => {
      asked.push(prompt);
      return '{"location":"東京","keyword":"ホテル"}';
    });
    expect(answers).toEqual({ keyword: 'ホテル' });
    expect(asked).toHaveLength(1);
    expect(asked[0]).not.toContain('"location" (text)');
    expect(await answerForm(user, [field('keyword', 'text')], async () => {
      throw new Error('not logged in');
    })).toEqual({});
    expect(await answerForm(user, [], async () => {
      throw new Error('never asked');
    })).toEqual({});
  });
});

it('coordinates open date pairs without requesting a replacement for a supplied date', () => {
  const start = field('start_date', 'date');
  const end = field('end_date', 'date');
  expect(fillPrompt(user, [end, start])).toContain('Respect explicit dates and duration');
  expect(fillPrompt(user, [start])).not.toContain('single search window');
  expect(fillPrompt(user, [end])).not.toContain('single search window');
  expect(fillPrompt(user, [field('start_date', 'datetime'), end])).not.toContain('single search window');
});

describe('single search dates', () => {
  for (const name of ['start_date', 'departure_date']) {
    it('anchors ' + name + ' to local today and respects time constraints', () => {
      const prompt = fillPrompt({...user, request: '来週の東京発の便'}, [field(name, 'date')]);
      expect(prompt).toContain('Answer only ' + name);
      expect(prompt).toContain(user.today);
      expect(prompt).toContain('Preserve explicit dates');
      expect(prompt).toContain('existing reservation');
    });
  }
  it('keeps other inputs and date ranges separate', () => {
    for (const fields of [[field('birth_date', 'date')], [field('start_date', 'datetime')],
      [field('start_date', 'date'), field('destination', 'text')],
      [field('start_date', 'date'), field('end_date', 'date')]]) {
      expect(fillPrompt(user, fields)).not.toContain('Answer only');
    }
  });
});

test('does not ask AI to fill an origin, destination, postal code or address', async () => {
  const fields = ['origin', 'destination', 'postal_code', 'property_address'].map(name => field(name, 'text'));
  const ask = jest.fn(async () => '{"origin":"Tokyo","destination":"Osaka"}');
  expect(await answerForm(user, fields, ask)).toEqual({});
  expect(await exampleAnswers(user, fields, ask)).toEqual({});
  expect(ask).not.toHaveBeenCalled();
});

test('currency aliases share a source only on rate forms', () => {
  const fields = ['base_currency', 'from_currency'].map(name => field(name, 'text'));
  expect(fillPrompt({ ...user, intent: 'currency_conversion' }, fields)).toContain('same source');
  expect(fillPrompt({ ...user, intent: 'money_transfer' }, fields)).not.toContain('same source');
});

test('gives an example for a personal detail, never for a yes/no field', async () => {
  const asked: string[] = [];
  const answers = await exampleAnswers(
    user,
    [field('model_code', 'text'), field('agree', 'boolean')],
    async prompt => {
      asked.push(prompt);
      return '{"model_code":"iPhone 15","agree":true}';
    }
  );
  expect(answers).toEqual({ model_code: 'iPhone 15' });
  expect(asked[0]).toContain('"model_code" (text)');
  expect(asked[0]).not.toContain('"agree"');
  expect(await exampleAnswers(user, [field('agree', 'boolean')], async () => '{"agree":true}')).toEqual({});
});
