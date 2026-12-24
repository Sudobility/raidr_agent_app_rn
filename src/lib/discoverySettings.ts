/** Searchable sources for nonlocal research. Each group of labels requires
 * at least one match. Rules are ordered from more specific to more general. */
export type DiscoveryRequest = {
  slots?: unknown;
  selection?: unknown;
  where?: unknown;
  when?: unknown;
  requestText?: string;
  language?: string;
  query?: string | null;
  intent?: string;
  resultKind?: string;
  labels: readonly string[];
  location_needed?: boolean;
};

const sources = {
  technology: {host: 'www.theverge.com', tool: 'search_articles'},
  healthResources: {host: 'healthcentral.com', tool: 'search_articles'},
  groceryPrices: {host: 'prices.openfoodfacts.org', tool: 'list_prices'},
  travelAdvice: {host: 'www.nerdwallet.com', tool: 'search_articles'},
  sportsIndia: {host: 'decathlon.in', tool: 'search_products'},
  italianListings: {host: 'hades.subito.it', tool: 'search_ads'},
  applications: {host: 'itunes.apple.com', tool: 'search_apps'},
  reviews: {host: 'consumerreports.org', tool: 'list_search'},
};

type DiscoverySetting = {
  name: string;
  kinds?: readonly string[];
  market?: string;
  researchMarkets?: readonly string[];
  areaSearch?: boolean | 'research';
  language?: string;
  source: keyof typeof sources;
  // An editorial supplement must not displace an existing specialist.
  supplemental?: boolean;
  labels: readonly (readonly string[])[];
  intents: readonly string[];
  // Some intent responses include labels but no operation name.
  allowMissingIntent?: boolean;
  substance?: RegExp;
  concept: keyof typeof vocabulary;
  qualifier?: keyof typeof vocabulary;
  exclude?: RegExp;
  genericProduct?: RegExp;
  allowedSlots?: readonly string[];
  // Relative editorial freshness is different from a booked date or deadline.
  freshness?: RegExp;
};

const businessSoftware = [
  'software_search', 'software_recommendation', 'software_comparison', 'app_search',
  'product_search', 'product_comparison', 'invoice_tool_comparison', 'accounting_software_search',
  'invoicing_software', 'invoicing_software_search', 'invoice_software_search',
];

// Match concepts, never a complete example sentence. Each row represents an
// alternative expression for the same capability, including mixed-language input.
const alcohol = /^(?:alcohol|alkohol|alcool|alcol|álcool|술|알코올|酒精?|お酒|アルコール|แอลกอฮอล์|rượu(?: bia)?|алкогол(?:ем|ь)?)$/iu;
const vocabulary = {
  livingCosts: [/\b(?:cost of living|living costs?|living expenses)\b/iu],
  instructionsForRecords: [/^(?:how|wie|comment|cómo|come|como|hur|cách|як|как)\s|方法|방법|^怎[么麼]|^วิธี/iu],
  extensions: [/\b(?:extensions?|erweiterungen|extensiones|estensioni|extensões|add-ons?)\b|webbläsartillägg|拡張|확장|擴充|扩展|ส่วนขยาย|tiện ích|розширення|расширения/iu],
  couponCodes: [/coupon|gutschein|codes? promo|cup[oó]n|codici sconto|cupons|rabattkod|クーポン|쿠폰|優惠碼|优惠码|โค้ดส่วนลด|mã giảm giá|промокод/iu],
  medicines: [/\b(?:medicines?|medications?|drugs?|medikamente|médicaments?|medicamentos?|farmaci|remédios?|läkemedel)\b|약|藥|药|薬|ยา|thuốc|ліки|лекарств/iu],
  drinking: [/\b(?:alcohol|alkohol|alcool|alcol)\b|álcool|술|알코올|酒|アルコール|แอลกอฮอล์|rượu|алкогол/iu],
  meetingApp: [/\bzoom\b/iu, /google\s+meet/iu, /microsoft\s+teams/iu, /webex/iu],
  freeTier: [/\bfree\b|kostenlos|gratuit|gratis|無料|무료|免[费費]|ฟรี|miễn phí|безкоштов|бесплат/iu],
  skiPass: [/\b(?:ski|lift)[ -]?pass(?:es)?\b/iu],
  multipleResorts: [/\b(?:multi(?:ple)?[ -](?:resorts?|mountains?)|(?:several|different) (?:resorts|mountains))\b/iu],
  budgetSheet: [/\bbudget(?:ing)?\b/iu],
  worksheet: [/\b(?:templates?|worksheets?|spreadsheets?)\b/iu],
  supportLine: [/\b(?:help[ -]?lines?|hotlines?|support lines?)\b/iu],
  supermarket: [
    /\b(?:supermarkets?|supermärkten?|supermarchés?|supermercados?|supermercati|livsmedelsbutiker)\b/iu,
    /スーパー|마트|超市|ซูเปอร์มาร์เก็ต|siêu thị|супермаркет/iu,
  ],
  directBooking: [
    /\b(?:direct(?:ly|ement|amente|o)?|direto|direttamente|direkt)\b|直接|직접|โดยตรง|trực tiếp|напрям/iu,
  ],
  onlineBooking: [
    /\bonline\b|en ligne|internet|オンライン|온라인|網路|网上|ออนไลน์|trực tuyến|онлайн|интернет/iu,
  ],
  tennisRacket: [
    /\b(?:tennis[ -]?rac(?:k|qu)ets?(?:ar)?|tennisschläger|raquettes? de tennis|raquetas? de tenis|racchett[ae] da tennis|raquetes? de tênis|vợt tennis)\b/iu,
    /テニスラケット|테니스\s*라켓|[网網]球拍|ไม้เทนนิส|тен(?:іс|нис)н\p{L}* ракетк|ракетк\p{L}* для (?:великого |большого )?тен[ін]/iu,
  ],
  recall: [
    /recall|zurückgerufen|rückruf|rappel|retirad|richiam|recolhid|återkall/iu,
    /リコール|리콜|召回|เรียกคืน|thu hồi|відкликан|отозван/iu,
  ],
  instructions: [
    /^(?:how\b|wie\b|comment\b|cómo\b|come\b|como\b|hur\b|cách\b|як |как )/iu,
    /方法|방법|如何|วิธี/iu,
  ],
  resume: [/\b(?:cv|résumé|resume|curr[ií]cul(?:um|o))(?=$|[\s-])|lebenslauf|履歴書|履歷|简历|이력서|เรซูเม่|резюме/iu],
  template: [/templates?|vorlag|mod[eè]les?|plantillas?|modelli|modelos?|mallar|テンプレート|範本|模板|템플릿|เทมเพลต|mẫu|шаблон/iu],
  party: [
    /party|parties|fête|fiesta|festa|fest\b|誕生日会|パーティ|派[對对]|วันเกิด|tiệc|вечірк|вечеринк|파티/iu,
  ],
  checklist: [
    /check[- ]?list|lista de tareas|チェックリスト|清[單单]|เช็กลิสต์|danh sách kiểm tra|чек[- ]?л[іи]ст|체크리스트/iu,
  ],
  deliveryApps: [
    /\b(?:apps?|applis?|applications?|aplicativos?)\b|matleveransappar|アプリ|앱|外送平台|外卖平台|应用|應用|แอป|ứng dụng|застосунк|приложени/iu,
  ],
  furniture: [/\b(?:scrivani[ae]|tavol[oi]|sedi[ae]|divan[oi]|armadi[oi]?)\b/iu],
  affordable: [/\b(?:economic[oi]|economich[ea]|economica|convenient[ei]|a buon prezzo)\b/iu],
  solar: [
    /solar|photovolta|photovoltaïque|solair|solcell|fotovolta|太陽光|太陽能|太阳能|ソーラー|태양광|โซลาร์|แสงอาทิตย์|mặt trời|соняч|солнеч/iu,
  ],
  paybackTool: [
    /calculator|calculadora|calcolatore|calculateur|rechner|kalkylator|калькулятор|máy tính|เครื่องคำนวณ|计算器|計算機|試算機|計算ツール|シミュレータ|계산기/iu,
  ],
  calculator: [
    /\b(?:calculator|calculadora|calcolatore|simulador|simulateur)\b|(?:kredit|hypotheken|baufinanzierungs|renten|spar)rechner|kalkylator/iu,
    /калькулятор|công cụ tính|máy tính (?:khoản|lãi)|เครื่อง(?:คิดเลข|คำนวณ)/iu,
    /计算器|計算器|試算機|试算工具|計算機|シミュレータ|계산기/iu,
  ],
  billing: [
    /\b(?:invoicing|invoice) (?:software|tools?|apps?)\b|rechnungssoftware|fakturaprogram/iu,
    /software (?:de facturación|di fatturazione|de (?:faturação|emissão de notas fiscais))|logiciel de facturation/iu,
    /(?:програм\p{L}*|ПО) для (?:виставлення рахунків|выставления счетов)|phần mềm (?:lập |xuất )?hóa đơn/iu,
    /(?:发票|开票|發票)(?:工具|软件|軟體)|請求書(?:作成)?ソフト|청구서\s*(?:발행\s*)?(?:앱|소프트웨어)|(?:โปรแกรม|เครื่องมือ)ออกใบแจ้งหนี้/iu,
  ],
  accounting: [
    /accounting (?:software|tools?|apps?)|logiciel de comptabilité|buchhaltungssoftware|bokföringsprogram/iu,
    /software (?:de contabilidad(?:e)?|di contabilità)|бухгалтерск\p{L}* программ|бухгалтерськ\p{L}* програм|phần mềm kế toán/iu,
    /会計ソフト|회계\s*(?:앱|소프트웨어)|會計軟體|会计软件|โปรแกรมบัญชี/iu,
  ],
  review: [
    /\b(?:best|top[- ]rated|reviews?|reviewed|compared|longest battery life|recommendations?)\b/iu,
    /\b(?:beste[nrs]?|meilleure?s?|mejor(?:es)?|miglior[ei]?|melhor(?:es)?|bästa|comparatif|comparar|confronta|vergleichen|jämför)\b/iu,
    /лучш|найкращ|tốt nhất|so sánh|ที่ดีที่สุด|ที่ดีสำหรับ|แนะนำ/iu,
    /最[好佳適]|最[适適]合|比較|比较|おすすめ|一番いい|評判|추천|최고|비교/iu,
  ],
  feature: [
    /月額料金なし|月額不要|구독료? 없|不需訂閱|無需訂閱|无需订阅|不需订阅|ไม่ต้องสมัครสมาชิก|không cần (?:phí )?đăng ký/iu,
    /\b(?:for|with|without|reviews?|compared|battery life|non[ -]alcoholic|für|zum|mit|ohne|pour|avec|sans|para|con|sin|per|senza|com|sem|för|med|utan)\b/iu,
    /для |без |để |cho |สำหรับ|เหมาะกับ|[适適]合|[用向]け|のに|用途|위한|좋은|용\s/iu,
  ],
};

export const discoverySettings: readonly DiscoverySetting[] = [
  {
    name: 'hospital records instructions', source: 'healthResources', supplemental: true,
    intents: ['medical_records_request'], labels: [['medical-records', 'patient-records']],
    concept: 'instructionsForRecords', allowedSlots: [], kinds: ['article'],
    exclude: /https?:|www\.|\p{N}|mychart|login|sign in|portal|download|upload|登录|登入|下載|下载|\b(?:hospital|clinic|medical cent(?:er|re))\s+(?:in(?!\s+person\b)|near)\s/iu,
  },
  {
    name: 'coupon extension reviews', source: 'technology', supplemental: true,
    intents: ['coupon_extension_search', 'browser_extension_search'],
    labels: [['coupons', 'discounts']], concept: 'extensions', qualifier: 'couponCodes',
    allowedSlots: ['product_type', 'feature'], kinds: ['product', 'generic', 'article'],
    exclude: /https?:|www\.|\p{N}|install|download|instal|télécharg|herunterlad|chrome|firefox|safari|edge\b|honey|coupert|rakuten|安装|安裝|インストール|설치|ติดตั้ง|cài đặt|встанов|установ/iu,
  },
  {
    name: 'general medication and alcohol articles', source: 'healthResources', supplemental: true,
    intents: ['drug_interaction_lookup', 'medication_interactions', 'drug_interaction_search'],
    labels: [['medication-lookup', 'medications', 'health-articles', 'medical-information']],
    concept: 'medicines', qualifier: 'drinking', substance: alcohol,
    exclude: /https?:|www\.|\p{N}|\b(?:buy|price|order|refill|webmd|medscape|drugs\.com)\b/iu,
  },
  {
    name: 'meeting app free plan descriptions', source: 'applications', supplemental: true,
    intents: ['compare_plans', 'plan_comparison', 'software_comparison', 'app_comparison'],
    labels: [['subscriptions', 'subscription-plans', 'pricing'], ['video-conferencing', 'product-catalog']],
    concept: 'meetingApp', qualifier: 'freeTier', allowedSlots: ['product', 'plan', 'app'],
    exclude: /https?:|\p{Sc}|(?:login|cancel|upgrade|download|install)/iu,
  },
  {
    name: 'multi-resort pass guides', source: 'travelAdvice', supplemental: true,
    language: 'en', intents: ['ski_pass_comparison', 'lift_pass_comparison', 'product_comparison'],
    labels: [['skiing', 'ski-resorts'], ['tickets', 'pricing', 'price-comparison']],
    concept: 'skiPass', qualifier: 'multipleResorts', allowedSlots: [],
    exclude: /https?:|\p{N}|\p{Sc}|\b(?:buy|book|reserve|renew|today|tomorrow|weekend|epic|ikon|on|from|near|in)\b/iu,
  },
  {
    name: 'US city living cost guides', source: 'travelAdvice', supplemental: true,
    areaSearch: 'research', researchMarkets: ['US'], language: 'en',
    intents: ['cost_of_living', 'cost_of_living_search'],
    labels: [['finance', 'cost-of-living', 'consumer-prices']], concept: 'livingCosts',
    allowedSlots: [],
    exclude: /https?:|www\.|\p{N}|\p{Sc}|\b(?:calculator|calculate|salary|rent|quote|numbeo|expatistan|zillow|today|now|on|from)\b/iu,
  },
  {
    name: 'budget worksheet guides', source: 'travelAdvice', supplemental: true,
    researchMarkets: ['US', 'CA'], language: 'en', labels: [['finance', 'budgeting']],
    intents: ['template_search', 'budget_template'], concept: 'budgetSheet', qualifier: 'worksheet',
    allowedSlots: ['template_type', 'audience'],
    exclude: /https?:|\b(?:excel|google|numbers|notion|etsy|download|xlsx|pdf)\b/iu,
  },
  {
    name: 'US mental health resource articles', source: 'healthResources', supplemental: true,
    researchMarkets: ['US'], language: 'en', labels: [['mental-health']],
    intents: ['helpline_search'], concept: 'supportLine', allowedSlots: ['condition'],
    exclude: /https?:|\p{N}|\b(?:call|dial|text|chat|now|today|nearby|local|emergency|urgent|samhsa|nami)\b/iu,
  },
  {
    name: 'supermarket price records', source: 'groceryPrices', areaSearch: true,
    intents: ['price_comparison', 'grocery_price_comparison'],
    labels: [['grocery-shopping', 'grocery-prices'], ['price-comparison']],
    concept: 'supermarket', allowedSlots: ['product_category', 'store_type'],
    exclude: /https?:|\p{N}|\p{Sc}|\b(?:aldi|lidl|tesco|carrefour|costco|kroger|rewe|target|auchan|mercadona)\b/iu,
  },
  {
    name: 'hotel booking channel advice',
    source: 'travelAdvice',
    supplemental: true,
    labels: [['hotels'], ['booking']],
    intents: ['hotel_booking', 'hotel_booking_comparison', 'booking_comparison'],
    concept: 'directBooking',
    qualifier: 'onlineBooking',
    allowedSlots: [],
    exclude: /\p{N}|\p{Sc}|https?:|www\.|\b(?:booking\.com|agoda|expedia|marriott|hilton|hyatt|kayak|cancel|refund)\b/iu,
  },
  {
    name: 'Indian tennis racket inventory',
    market: 'IN',
    source: 'sportsIndia',
    intents: ['product_search', 'product_comparison'],
    labels: [['product-catalog'], ['shopping', 'product-recommendations']],
    concept: 'tennisRacket',
    allowedSlots: ['product', 'skill_level', 'budget', 'max_price', 'price', 'brand'],
    exclude: /\b(?:table tennis|repair|strings?|covers?|bags?|rental|flipkart|myntra)\b|卓球|乒乓|탁구/iu,
  },
  {
    name: 'general product recall guidance',
    source: 'reviews',
    supplemental: true,
    labels: [['government-services', 'consumer-safety']],
    intents: ['product_recall_check'],
    concept: 'recall',
    qualifier: 'instructions',
    allowedSlots: ['product_type', 'category'],
    // Intent sometimes puts a bare category in product, which can also hold a model.
    genericProduct: /^(?:toys?|spielzeug|jouets?|juguetes?|giocattol[oi]|brinquedos?|leksak(?:er)?|おもちゃ|玩具|장난감|ของเล่น|đồ chơi|іграшк[аи]|игрушк[аи])$/iu,
    exclude: /\p{N}|https?:|www\.|\b(?:my|this|model|serial|VIN|barcode|today|latest|recent|on|FDA|CPSC|IKEA|LEGO)\b|型号|型號|型番|모델|серийн/iu,
  },
  {
    name: 'affordable furniture listings',
    source: 'italianListings',
    language: 'it',
    labels: [['home-goods', 'furniture'], ['shopping', 'product-catalog']],
    intents: ['product_search', 'furniture_search'],
    allowMissingIntent: true,
    concept: 'furniture',
    qualifier: 'affordable',
    allowedSlots: ['item', 'product', 'category', 'feature', 'budget'],
    exclude: /\b(?:nuov[aoie]|ikea|mondo convenienza|noleggio|vendere|montaggio|riparazione|oggi|domani|vicino|presso)\b/iu,
  },
  {
    name: 'food delivery app comparisons',
    source: 'applications',
    // App descriptions can identify services, but cannot quote an order fee.
    supplemental: true,
    labels: [['food-delivery']],
    intents: ['food_delivery_comparison', 'food_delivery_compare', 'delivery_app_comparison',
      'delivery_fee_comparison', 'fee_comparison', 'commission_comparison', 'food_delivery_commission_comparison',
      'app_comparison', 'software_comparison'],
    concept: 'deliveryApps',
    allowedSlots: ['category', 'criteria', 'metric', 'feature'],
    exclude: /\p{N}|\p{Sc}|%|uber|doordash|deliveroo|glovo|baemin|배민|出前館/iu,
  },
  {
    name: 'solar payback calculators',
    source: 'applications',
    supplemental: true,
    labels: [['solar-energy', 'energy-equipment', 'finance']],
    intents: ['solar_payback_calculation', 'solar_payback_calculator', 'payback_calculation', 'payback_calculator', 'solar_roi_calculator'],
    concept: 'solar',
    qualifier: 'paybackTool',
    allowedSlots: ['tool', 'tool_type', 'item'],
    exclude: /\p{N}|\p{Sc}|%|https?:|www\.|\b(?:my|our|quote|install|tesla|solaredge|pvwatts)\b/iu,
  },
  {
    name: 'party checklist planners',
    source: 'applications',
    supplemental: true,
    labels: [['events', 'event-management']],
    intents: ['party_planning', 'party_checklist', 'event_planning'],
    concept: 'party',
    qualifier: 'checklist',
    allowedSlots: ['occasion', 'party_type', 'party_style'],
    exclude: /https?:|www\.|\p{N}|\p{Sc}|\b(?:pdf|print|download|canva|google|partiful|book|venue|android)\b/iu,
  },
  {
    name: 'resume template builders',
    source: 'applications',
    supplemental: true,
    labels: [['resume-builder', 'resume', 'careers', 'career-related', 'job-search']],
    intents: ['resume_template', 'resume_templates', 'cv_template_search', 'resume_template_search',
      'cv_templates', 'template_search', 'resume_builder_search'],
    allowMissingIntent: true,
    concept: 'resume',
    qualifier: 'template',
    allowedSlots: ['document', 'template_type', 'audience', 'price', 'candidate_level'],
    exclude: /https?:|www\.|\p{Sc}|\p{N}|\b(?:canva|word|pdf|docx?|google|linkedin|download|print|edit|upload|write|android|web)\b/iu,
  },
  {
    name: 'financial calculators',
    source: 'applications',
    labels: [['mortgage-calculator', 'savings-plan-calculator', 'financial-calculators',
      'loans', 'mortgages', 'finance', 'retirement-planning']],
    intents: ['mortgage_calculator', 'mortgage_calculation', 'loan_calculator', 'loan_simulation',
      'loan_calculation', 'retirement_savings_calculator', 'retirement_calculator',
      'pension_calculator', 'savings_calculator', 'investment_calculator'],
    concept: 'calculator',
    // Searches for tools need no personal figures. Even an amount expressed
    // in words or supplied in a separate slot belongs on the calculation path.
    allowedSlots: ['goal', 'purpose', 'tool', 'tool_type'],
    exclude: /\p{N}|\p{Sc}|%|\b(?:my|our|apply|quote|million|thousand|hundred|mille|mil|millón|tausend)\b/iu,
  },
  {
    name: 'invoicing software',
    source: 'applications',
    labels: [['billing', 'invoicing', 'accounting']],
    intents: businessSoftware,
    allowMissingIntent: true,
    concept: 'billing',
    exclude: /\b(?:send|pay|issue|create|print|download|login)\b/iu,
  },
  {
    name: 'accounting software',
    source: 'applications',
    labels: [['accounting', 'billing'], ['reviews', 'small-business', 'pricing', 'recommendations']],
    intents: businessSoftware,
    allowMissingIntent: true,
    concept: 'accounting',
  },
  {
    name: 'product reviews by use or feature',
    source: 'reviews',
    supplemental: true,
    labels: [['product-catalog'], ['reviews', 'product-recommendations']],
    intents: ['product_review', 'product_search', 'product_comparison'],
    concept: 'review',
    qualifier: 'feature',
    freshness: /^(?:this (?:year|month|week)|recently)$/i,
    exclude: /\p{N}|\p{Sc}|附近|附近的|附近で|근처|ใกล้ฉัน|рядом|поруч|gần đây|\b(?:kaufen|acheter|comprar|acquistare|köpa|software|apps?|in|near|nearby|under|below|budget|cheapest|deals?|coupons?|discount|stock|delivery|order|buy|rent|sale|used|amazon|ebay|walmart)\b/iu,
    allowedSlots: ['product', 'product_type', 'feature', 'features', 'use', 'use_case', 'activity',
      'purpose', 'audience', 'user_type', 'device', 'skill_level', 'skin_type', 'face_shape',
      'concern', 'setting', 'subscription', 'ink_cost', 'preference', 'criteria', 'temperature_rating',
      'category', 'alcohol_content', 'attribute', 'technique', 'pet', 'style', 'gender'],
  },
];

export function discoverySetting(request: DiscoveryRequest, country?: string | null) {
  if (request.location_needed !== false) return;
  const area = request.where as {kind?: string; places?: {role?: string; name?: string}[]} | null;
  if (area != null && (area.kind !== 'place' || !Array.isArray(area.places) ||
      area.places.length !== 1 || area.places[0]?.role !== 'area' || !area.places[0].name)) return;
  const text = request.requestText?.trim();
  if (!text || /\b(?:amazon|ebay|walmart|aliexpress|rakuten|cdiscount|mercado libre|shopee)\b|(?:淘宝|淘寶|京东|京東|楽天市場|쿠팡)/iu.test(text)) return;
  const when = request.when;
  // Destination inspiration can use a guide without collecting room quote inputs.
  const edition = request.language?.toLowerCase().split('-')[0];
  if (area == null && request.intent === 'hotel_spa_search' && request.resultKind === 'place' &&
      request.selection === 'all' && request.labels.includes('hotels') &&
      request.labels.includes('recommendations') && Array.isArray(request.slots) &&
      request.slots.every(slot => slot?.name === 'amenity') &&
      (when == null || (edition === 'de' && typeof when === 'object' && 'text' in when &&
        when.text === 'für ein Wochenende')) &&
      !/\p{N}|\p{Sc}|\b(?:book|reserve|booking|agoda|expedia|marriott|hilton|hyatt|kayak|buchen|réserver|reservar)\b/iu.test(text) &&
      edition && ['en','de','fr','es','it','pt','sv','ja','zh','vi','uk','ru'].includes(edition)) {
    return {host: edition + '.wikivoyage.org', tool: 'search_articles', setting: 'hotel spa inspiration',
      guideOnly: true, supplemental: false};
  }
  const setting = discoverySettings.find(rule =>
    (!rule.kinds || rule.kinds.includes(request.resultKind ?? '')) &&
    (rule.areaSearch === 'research' ? area != null :
      rule.areaSearch ? area != null && request.resultKind === 'product' &&
      (request.selection == null || request.selection === 'all' || request.selection === 'best')
      : area == null) &&
    (!rule.researchMarkets || (rule.researchMarkets.includes(country?.toUpperCase() ?? '') &&
      request.resultKind === 'generic' && Array.isArray(request.slots) &&
      (request.selection === 'all' || (rule.areaSearch === 'research' && request.selection === 'single')))) &&
    (!rule.market || (rule.market === country?.toUpperCase() && request.resultKind === 'product' &&
      (request.selection == null || request.selection === 'all'))) &&
    (!rule.language || rule.language === request.language) &&
    (when == null || (typeof when === 'object' && 'text' in when &&
      typeof when.text === 'string' && rule.freshness?.test(when.text))) &&
    (request.intent ? rule.intents.includes(request.intent) : rule.allowMissingIntent) &&
    rule.labels.every(group => group.some(label => request.labels.includes(label))) &&
    vocabulary[rule.concept].some(term => term.test(text)) &&
    (!rule.qualifier || vocabulary[rule.qualifier].some(term => term.test(text))) &&
    !rule.exclude?.test(text) &&
    (!rule.substance || (Array.isArray(request.slots) &&
      ['generic', 'article'].includes(request.resultKind ?? '') &&
      request.slots.every(slot => slot?.name === 'substance' && typeof slot.value === 'string' &&
        rule.substance?.test(slot.value.trim())))) &&
    (!rule.allowedSlots || request.slots == null || (Array.isArray(request.slots) &&
      request.slots.every(slot => rule.allowedSlots?.includes(slot?.name) ||
        (slot?.name === 'product' && typeof slot.value === 'string' &&
          rule.genericProduct?.test(slot.value.trim())))))
  );
  if (setting) return {...sources[setting.source], setting: setting.name, supplemental: setting.supplemental};
}

// Only replace an inferred English fallback for untimed explanatory searches.
export function alternateArticleEdition(request: DiscoveryRequest) {
  const edition = request.language?.toLowerCase().split('-')[0];
  if (!edition || edition === 'en' || request.when != null ||
      request.location_needed !== false || request.where != null ||
      !['article', 'generic'].includes(request.resultKind ?? '') ||
      !['international_mail_delivery_time', 'marriage_requirements', 'party_planning',
        'treatment_duration_info', 'golf_handicap_rules'].includes(request.intent ?? '') ||
      /english|englisch|engelska|inglese|ingl[eéê]s|anglais|англ|tiếng anh|en\.wikipedia\.org|영어|영문|英语|英語|英文|ภาษาอังกฤษ/iu.test(request.requestText ?? '')) return;
  return edition + '.wikipedia.org';
}

// Go Go Town's English article lists also return Thai titles. Only replace
// that feed when the route actually contains a searchable matching edition.
export function travelAdviceEdition(request: DiscoveryRequest) {
  const language = request.language?.toLowerCase().split('-')[0];
  if (!language || language === 'th' || request.location_needed !== false ||
      request.where || request.resultKind !== 'article' ||
      (request.selection != null && request.selection !== 'all') ||
      !['travel_tips', 'bus_travel_tips', 'coach_travel_tips', 'overnight_coach_travel_tips'].includes(request.intent ?? '') ||
      /go[ .-]*go[ .-]*town|https?:/i.test(request.requestText ?? '')) return;
  const {slots, when} = request;
  if (slots != null && (!Array.isArray(slots) || slots.some(s =>
      !['travel_mode', 'transport_mode', 'transport', 'trip_type'].includes(s?.name)))) return;
  // "Overnight" can describe the mode itself, even when Intent also
  // assigns it a date range. Keep independent time constraints intact.
  if (when != null && !(typeof when === 'object' && 'text' in when &&
      typeof when.text === 'string' && /^overnight$/i.test(when.text) &&
      Array.isArray(slots) && slots.some(s => /\bovernight\b/i.test(s.value)))) return;
  return language + '.wikivoyage.org';
}

// Consumer rights background can supplement service catalogs for instructions.
export function warrantyGuideEdition(request: DiscoveryRequest) {
  const language = request.language?.toLowerCase().split('-')[0];
  if (!language || !['en','de','fr','es','it','pt','sv','ja','ko','zh','th','vi','uk','ru'].includes(language) ||
      request.intent !== 'warranty_claim' || request.resultKind !== 'article' ||
      request.location_needed !== false || request.where || request.when ||
      !Array.isArray(request.slots) || request.slots.some(slot =>
        !['product', 'issue', 'product_type', 'problem'].includes(slot?.name))) return;
  const text = request.requestText?.trim() ?? '';
  if (/https?:|\b(?:amazon|ebay|walmart|apple|samsung|sony)\b/iu.test(text)) return;
  if (/^(?:how (?:to|do I|can I)|wie|comment|cómo|come|como|hur|cách|як|как)\s|方法|방법|如何|怎样|怎麼|^วิธี/iu.test(text))
    return language + '.wikipedia.org';
}
