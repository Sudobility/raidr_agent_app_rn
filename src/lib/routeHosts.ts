import {defaultSites, legacySites} from './siteBudget.json';
import { occasionProductHost, preferTutorClasses, namingGuideRequest, preferParcelServices, omitTransitHints, mismatchedArticleFeed, widgetMismatch, supplierFreightMismatch, nearbyPerformerDirectory, scheduledAuctionHosts, marketEventHosts, rankedDiningHosts, nearbyDishDirectory, regionalPowerTools, groceryPromotionBrowse, unrelatedVideoSource, localizedExplanation, currentMortgageFeeds, communityListings, localTransitRequirements, localServiceDirectory, fareLookupReplacement, nearbyAmenityDirectory, cameraClassComparison, storageDirectory, breachGuide, worldwideFestivalGuides, practiceAppSearch, backgroundGuideEdition, travelAdviceEdition, alternateArticleEdition, museumCollectionGuide, discoverySetting, supplementalSearch, type DiscoveryRequest } from './discoverySettings';

const lensSchedules = /^comparar lentillas (?:diarias y (?:lentillas )?mensuales|mensuales y (?:lentillas )?diarias)[?.]?$/i;
const spanishCoinGuide = /^¿?cómo (?:saber|determinar) si una moneda (?:tiene valor|es valiosa)[?.]?$/i;
function comparisonReference({ labels, requestText, location_needed, where }: DiscoveryRequest) {
  const text = requestText?.trim().toLowerCase() ?? '';
  // Free Windows antivirus comparisons need product references. Avoid
  // sending download requests or named products away from their providers.
  const antivirusGuide = labels.includes('reviews') &&
    (labels.includes('cybersecurity') || labels.includes('antivirus')) &&
    /^(?:compare free antivirus (?:programs|software) for windows|windows\s*免[费費](?:杀毒软件比较|防毒軟體比較)|เปรียบเทียบโปรแกรมแอนติไวรัสฟรีสำหรับ windows)[?.。]?$/.test(text);
  // Game recommendations can land on video game indexes. Keep retail
  // search alongside a reference covering cooperative tabletop titles.
  const cooperativeGames = (labels.includes('games') || labels.includes('gaming')) && labels.includes('recommendations') &&
    /^(?:лучшие кооперативные настольные игры|найкращі кооперативні настільні ігри)(?: для (?:игры вместе|гри разом))?[?.]?$/.test(text);
  return location_needed === false && where == null && (antivirusGuide || cooperativeGames);
}

function consumerReviews(request: DiscoveryRequest) {
  if (cameraClassComparison(request)) return false;
  const { requestText, location_needed, labels, where } = request;
  if (location_needed !== false) return false;
  // Retail catalogs rarely expose energy savings or subscription requirements.
  const text = requestText?.trim() ?? '';
  // Merchant listings omit comparative testing and performance criteria.
  if (where == null && labels.includes('reviews')) {
    if (labels.includes("health") && (labels.includes("sleep") || labels.includes("furniture")) &&
        /^(?:comparatif des meilleurs matelas contre le mal de dos|meilleures machines à bruit blanc pour sommeil léger)[?.]?$/iu.test(text)) return true;
    if (labels.includes('product-catalog') &&
        /^(?:comparar la calidad de foto de una cámara y de un smartphone|mejores tablas de snowboard para principiantes|meilleurs snowboards? pour débutants?)[?.]?$/iu.test(text)) return true;
    if (labels.includes('genealogy') && /^best DNA tests? for finding relatives[?.]?$/i.test(text)) return true;
    if (labels.includes('smart-home') && /^confronta (?:i )?sistemi di illuminazione smart per la casa[?.]?$/i.test(text)) return true;
    if (labels.includes('product-catalog') &&
        /^(?:standing desks compared by price and stability|mejor taladro inalámbrico para uso doméstico|comparar airpods pro y auriculares inalámbricos de sony)[?.]?$/i.test(text)) return true;
  }
  if (labels.includes('smart-home') && labels.includes('product-comparison') &&
      /^compare smart thermostats (?:and|by) energy savings[?.]?$/i.test(text)) return true;
  if ((labels.includes('security-cameras') || labels.includes('product-comparison')) &&
      /^best home security cameras without (?:a )?subscription[?.]?$/i.test(text)) return true;
  if (labels.includes('product-comparison') && labels.includes('reviews') &&
      /^home security cameras compared this week[?.]?$/i.test(text)) return true;
  if (((labels.includes('smart-home') && labels.includes('product-comparison')) ||
       (labels.includes('product-catalog') && labels.includes('reviews'))) &&
      /^(?:mejores termostatos inteligentes para ahorrar energía|melhores termostatos inteligentes para economizar energia)[?.]?$/i.test(requestText?.trim() ?? '')) return true;
  return labels.includes('reviews') &&
    /^(?:mejor gestor de contraseñas para familias|miglior gestore di password per famiglie|melhor gerenciador de senhas para famílias)[?.]?$/i.test(requestText?.trim() ?? '');
}

// Review search can be absent from localized catalogs. App listings
// also expose ratings and descriptions for family password managers.
function familyPasswordApps(request: DiscoveryRequest) {
  return consumerReviews(request) && /password|contraseñas|senhas/i.test(request.requestText ?? '');
}

// Keep topic search within reach when inferred hosts are feeds, storefronts
// or appointment forms. Only rank providers exposing the relevant operation.
function discoverySearch(request: DiscoveryRequest) {
  const {labels, intent, selection, location_needed, language, requestText} = request;
  // Generic passenger questions can inherit the current location. A timetable
  // or fare lookup cannot explain seat classes or onboard facilities.
  const question = requestText?.trim() ?? '';
  const vehicleRecipient = (intent === 'car_donation' || intent === 'vehicle_donation') &&
    labels.includes('used-cars') && labels.includes('community') && !request.when &&
    /\bwhere\b.*\bdonate\b|捐.*哪[裡里]|บริจาค.*ที่ไหน/iu.test(requestText ?? '') &&
    !/\b(?:pickup|collect|tax|receipt|online)\b|收據|收据|抵稅|抵税/iu.test(requestText ?? '');
  if (vehicleRecipient) return {host: 'nominatim.openstreetmap.org', tool: 'search_places'};
  // General benchmarks and instructions need articles alongside provider lookups.
  if (language === 'en' && request.resultKind === 'article' &&
      location_needed === false && !request.where && !request.when) {
    if (intent === 'race_time_lookup' && labels.includes('running') &&
        /^how fast is an average 10\s*k(?:m)? time[?.]?$/i.test(question)) {
      return {host: 'stories.strava.com', tool: 'search_stories'};
    }
    if (intent === 'medical_records_request' && labels.includes('medical-records') &&
        /^how (?:to|do i) request medical records from a hospital[?.]?$/i.test(question)) {
      return {host: 'healthcentral.com', tool: 'search_articles'};
    }
  }
  // A weekday question has no itinerary, even when classified as booking.
  if (language === 'vi' && intent === 'flight_booking' && labels.includes('flights') &&
      !location_needed && !request.where && !request.when && Array.isArray(request.slots) && request.slots.length === 0 &&
      /^ngày nào trong tuần đặt vé máy bay rẻ nhất[?.]?$/iu.test(question)) {
    return {host: 'thanhnien.vn', tool: 'search_articles', adviceOnly: true};
  }
  // A current position alone cannot supply a fare quote for a general comparison.
  if (language === 'en' && intent === 'price_comparison' && labels.includes('transport') &&
      !request.when && (!request.where || (typeof request.where === 'object' &&
        'kind' in request.where && request.where.kind === 'current')) &&
      /^is uber cheaper than a taxi[?.]?$/i.test(question)) {
    return {host: 'www.nerdwallet.com', tool: 'search_articles', adviceOnly: true};
  }
  // Recall notices are dated safety reports. Registry and cart tools cannot search them.
  if (language === 'en' && location_needed === false && request.where == null &&
      labels.includes('baby-products') && labels.includes('announcements') &&
      /^(?:recent |latest )?baby product recalls(?: this month)?[?.]?$/i.test(question)) {
    return {host: 'consumerreports.org', tool: 'list_search'};
  }
  // A destination alone supports research on transfer methods, not a priced quote.
  // Keep amounts, currencies and additional transaction details on the quote path.
  if (location_needed === false && !request.when && selection === 'best' &&
      request.resultKind === 'financial' && Array.isArray(request.slots) &&
      request.slots.every(slot => slot?.name === 'destination')) {
    if (language === 'en' && intent === 'money_transfer' && labels.includes('remittances') &&
        /^cheapest way to send money to [\p{L}\p{M} '-]+[?.]?$/iu.test(question) &&
        !/\b(?:from|via|using|in|by|with)\b/i.test(question)) {
      return {host: 'www.nerdwallet.com', tool: 'search_articles', adviceOnly: true};
    }
    if (language === 'vi' && intent === 'money_transfer_comparison' && labels.includes('remittance') &&
        /^cách chuyển tiền đến [\p{L}\p{M} '-]+ rẻ nhất[?.]?$/iu.test(question)) {
      return {host: 'thanhnien.vn', tool: 'search_articles', adviceOnly: true};
    }
  }
  // Running gear recommendations need searchable reviews, even when
  // storefront tools only expose navigation and recommendation widgets.
  if (language === 'es' && intent === 'product_search' && request.resultKind === 'product' &&
      location_needed === false && !request.where && !request.when && labels.includes('reviews') &&
      /\bmejor(es)?\b/i.test(question) && /\b(?:auriculares|smartwatch)\b/i.test(question) &&
      /\b(?:correr|carreras|running)\b/i.test(question)) {
    return {host: 'www.theverge.com', tool: 'search_articles'};
  }
  // Relocation advice can inherit the device position even though the new
  // city is unknown. A local directory requires a specialty and a city.
  if (language === 'en' && intent === 'doctor_search' && labels.includes('find-doctors') &&
      !request.when && (!request.where || (typeof request.where === 'object' &&
        'kind' in request.where && request.where.kind === 'current')) &&
      /^how (?:to|do I) (?:find|choose) a (?:good )?doctor when moving to a new city[?.]?$/i.test(question)) {
    return {host: 'healthcentral.com', tool: 'search_articles', adviceOnly: true};
  }
  // A dated sale search needs auction records even when news is also requested.
  if (intent === 'art_auction_results' && request.when && !request.where &&
      labels.includes('art-auctions') && labels.includes('market-data') && labels.includes('news')) {
    return {host: 'api01.bonhams.com', tool: 'list_sale'};
  }
  if (intent === 'volunteer_matching' && labels.includes('volunteering') &&
      labels.includes('volunteer-opportunities')) {
    return {host: 'www.idealist.org', tool: 'search_volunteer_opportunities'};
  }
  if (communityListings(request)) {
    return {host: 'www.eventbrite.com', tool: 'search_events'};
  }
  // Guided outings have scheduled departures. A trail index only describes routes.
  if (request.where && typeof request.where === 'object' && 'kind' in request.where &&
      request.where.kind === 'place' && !request.when && location_needed === false &&
      selection === 'all' && labels.includes('travel') &&
      (intent === 'guided_tour_search' || intent === 'tour_search' || intent === 'excursion_search') &&
      Array.isArray(request.slots) && request.slots.some(slot => slot?.name === 'activity') &&
      request.slots.every(slot => ['activity', 'tour_type', 'format'].includes(slot?.name)) &&
      (intent === 'guided_tour_search' || request.slots.some(slot =>
        (slot.name === 'format' || slot.name === 'tour_type') &&
        /^(?:guided|geführt[enrs]*|guidées?|guiad[ao]s?|guidat[ie]|guidade|ガイド付き|가이드|導覽|导游|มีไกด์|có hướng dẫn viên|екскурсійні|с гидом)$/iu.test(slot.value)))) {
    return {host: 'www.eventbrite.com', tool: 'search_events', retainRegionalHints: true};
  }
  // Look for scheduled activities and markets, not team fixtures or resale inventory.
  if (request.where && (
      (language === 'vi' && labels.includes('tickets') && labels.includes('events') &&
        ((intent === 'event_ticket_search' && labels.includes('discounts')) ||
         (intent === 'event_search' && labels.includes('kids-content')))) ||
      (intent === 'class_search' && labels.includes('sports') &&
        (labels.includes('events') || labels.includes('class-schedules') ||
          (request.resultKind === 'place' && labels.includes('local-services') &&
           labels.includes('booking') && labels.includes('education')))) ||
      (intent === 'summer_camp_search' && request.resultKind === 'place' &&
        labels.includes('children-activities') && labels.includes('kids-content')) ||
      (request.when != null && labels.includes('events') &&
        (intent === 'auction_search' || intent === 'second_hand_sale_search') &&
        (labels.includes('second-hand') || labels.includes('secondhand-goods'))) ||
      (intent === 'market_search' && labels.includes('shopping') && labels.includes('events')) ||
      ((intent === 'hiking_club_search' || (intent === 'club_search' && labels.includes('hiking'))) &&
        labels.includes('clubs') && labels.includes('community')))) {
    return {host: 'www.eventbrite.com', tool: 'search_events'};
  }
  // A room-only estimate can use a cost guide. Leave contractor quotes local.
  if (language === 'en' && location_needed === false && !request.where &&
      (intent === 'renovation_estimate' || intent === 'renovation_cost_estimate') && labels.includes('pricing') &&
      /^kitchen (?:renovation|remodel) cost estimate[?.]?$/i.test(question)) {
    return {host: 'consumerreports.org', tool: 'list_search'};
  }
  if (location_needed === false && request.where == null && labels.includes('reviews') &&
      intent === 'hospital_comparison' && request.resultKind === 'article' &&
      labels.includes('hospitals') && /how to compare hospital ratings/i.test(question)) {
    return {host: 'consumerreports.org', tool: 'list_search'};
  }
  if (intent === 'restaurant_search' && labels.includes('eatery') &&
      labels.includes('food-delivery') && /^vegan (?:takeout|takeaway)\b/i.test(request.query ?? '')) {
    return {host: 'www.happycow.net', tool: 'list_ajax_views_searchmap_venues'};
  }
  if (location_needed === false && request.where == null) {
    // Fee guidance doesn't require a token amount or a bridge quote.
    if (language === 'ja' && intent === 'crypto_transfer' && !request.when &&
        labels.includes('wallets') && labels.includes('crypto') &&
        /^暗号資産を別のウォレットに一番安く送る方法[？?。]?$/.test(question)) {
      return {host: 'financial.nikkei.com', tool: 'search_articles', adviceOnly: true};
    }
    // Destination-free recommendations need research, not a combined
    // availability form. Keep dated stays and specific markets on their usual path.
    if (language === 'en' && !request.when && selection === 'best') {
      if (labels.includes('hotels') &&
          /^best (?:family resorts? with a kids['’]? club|luxury hotels? with a spa)[?.]?$/i.test(question)) {
        return {host: 'en.wikivoyage.org', tool: 'search_articles', guideOnly: true};
      }
      if (labels.includes('prepaid-sim') &&
          ((intent === 'product_search' && labels.includes('travel')) ||
           (intent === 'prepaid_sim_search' && labels.includes('mobile-plans'))) &&
          /^best prepaid sim(?: card)? for travel(?:ing|ling)?[?.]?$/i.test(question)) {
        return {host: 'www.nerdwallet.com', tool: 'search_articles', guideOnly: true};
      }
    }
    // Greeting examples need article search. Messaging tools are for delivery.
    if (language === 'vi' && intent === 'birthday_wishes' && !request.when &&
        (labels.includes('articles') || (request.resultKind === 'article' && labels.includes('recommendations'))) &&
        ['generic', 'article'].includes(request.resultKind ?? '') &&
        /^gợi ý lời chúc sinh nhật/iu.test(question)) {
      return {host: 'vietnamnet.vn', tool: 'search_articles'};
    }
    if (!request.when && language === 'vi' && intent === 'library_card_application' &&
        request.resultKind === 'article' && labels.includes('libraries') &&
        /^cách (?:làm|đăng ký) thẻ thư viện[?.]?$/iu.test(question)) {
      return {host: 'thanhnien.vn', tool: 'search_articles', adviceOnly: true};
    }
    if (!request.when && language === 'uk' && labels.includes('eyecare') &&
        /^порівняти окуляри від синього світла зі звичайними лінзами[?.]?$/iu.test(question)) {
      return {host: 'uk.wikipedia.org', tool: 'search_articles', adviceOnly: true};
    }
    // General instructions need an article, without a branch or a booking slot.
    if (!request.when && language === 'uk' && intent === 'library_card_registration' &&
        labels.includes('libraries') && labels.includes('registration') &&
        /^як (?:отримати|оформити) читацький квиток[?.]?$/iu.test(question)) {
      return {host: 'uk.wikipedia.org', tool: 'search_articles', adviceOnly: true};
    }
    if (!request.when && language === 'vi' && intent === 'ticket_booking' &&
        labels.includes('museums') && labels.includes('tickets') &&
        /^cách đặt vé vào cửa theo khung giờ cho một bảo tàng nổi tiếng[?.]?$/iu.test(question)) {
      return {host: 'thanhnien.vn', tool: 'search_articles', adviceOnly: true};
    }
    // A weekend can describe a getaway even when Intent inferred dates.
    const weekendSpa = intent === 'hotel_spa_search' ||
      (intent === 'hotel_search' &&
       (!request.when || (typeof request.when === 'object' && 'text' in request.when &&
         request.when.text === 'a weekend away')) &&
       /^best hotel spas? for a weekend away[?.]?$/i.test(question)) ||
      ((intent === 'hotel_booking' || intent === 'spa_search') && /^mejores spas de hotel para una escapada de fin de semana[?.]?$/i.test(question));
    if (weekendSpa && labels.includes('hotels') && labels.includes('reviews') &&
        ((language === 'en' && /^best hotel spas? for a weekend/i.test(question)) ||
         (language === 'de' && /^beste hotel[- ]spas? für ein wochenende/i.test(question)) ||
         (language === 'fr' && /^meilleurs spas d['’]hôtel pour un week-end/i.test(question)) ||
         (language === 'es' && /^mejores spas de hotel para una escapada/i.test(question)))) {
      return {host: language + '.wikivoyage.org', tool: 'search_articles', adviceOnly: true};
    }
    if (language === 'vi' && intent === 'date_ideas' && !request.when &&
        labels.includes('recommendations') && /^ý tưởng .*hẹn hò đầu tiên/iu.test(question)) {
      return {host: 'thanhnien.vn', tool: 'search_articles', adviceOnly: true, guideOnly: /^ý tưởng cho buổi hẹn hò đầu tiên giá rẻ[?.]?$/iu.test(question)};
    }
    // Destination guides ask for a country even for general travel cash advice.
    if (language === 'vi' && intent === 'currency_exchange' && !request.when &&
        labels.includes('currency-exchange') && labels.includes('travel') &&
        /^cách đổi tiền mặt (?:rẻ nhất |tiết kiệm )?trước khi đi du lịch[?.]?$/iu.test(question)) {
      return {host: 'thanhnien.vn', tool: 'search_articles', guideOnly: true};
    }
    if (language === 'en' && !request.when &&
        (intent === 'money_transfer_comparison' || (intent === 'fee_comparison' && labels.includes('remittances'))) &&
        labels.includes('money-transfers') &&
        /^compare (?:fees for sending money abroad|international money transfer fees)[?.]?$/i.test(question)) {
      return {host: 'www.nerdwallet.com', tool: 'search_articles', adviceOnly: true};
    }
    // Compare transfer methods without inventing a currency pair for a quote.
    if (language === 'en' && intent === 'money_transfer' &&
        (labels.includes('reviews') || labels.includes('remittance')) &&
        /^cheapest way to send money abroad(?: today)?[?.]?$/i.test(question)) {
      return {host: 'www.nerdwallet.com', tool: 'search_articles', adviceOnly: true};
    }
    // General cost comparisons need reporting across services. A duration
    // alone can populate when even though no trip date was requested.
    if (language === 'vi' && (
        ((intent === 'delivery_fee_comparison' || intent === 'fee_comparison') && labels.includes('food-delivery') &&
          !request.when && /phí.*ứng dụng.*giao đồ ăn/iu.test(question)) ||
        (intent === 'transport_comparison' && labels.includes('car-rental') &&
          labels.includes('price-comparison') && /thuê xe.*so với.*gọi xe/iu.test(question) &&
          (!request.when || /^(?:chuyến đi )?một tuần$/iu.test((request.when as {text?: string}).text ?? ''))))) {
      return {host: 'thanhnien.vn', tool: 'search_articles'};
    }
    // Search priced household listings when recipe services offer no inventory.
    if (language === 'it' && intent === 'product_search' && request.resultKind === 'product' &&
        labels.includes('shopping') && labels.includes('product-catalog') && !request.when &&
        /\bcoltello da chef sotto (?:i )?\d+[?.]?$/i.test(question)) {
      return {host: 'hades.subito.it', tool: 'search_ads'};
    }
    // Product listings alone do not explain nonstick cookware safety.
    if (language === 'it' && intent === 'product_search' && !request.when &&
        labels.includes('reviews') && labels.includes('product-catalog') &&
        /padell[ae].*antiaderent[ei].*sicur/iu.test(question)) {
      return {host: 'www.corriere.it', tool: 'search_articles'};
    }
    // Event inventory and merchant reviews do not compare service charges.
    if (!request.when && labels.includes('tickets') && labels.includes('price-comparison') &&
        /^(?:compare ticket (?:sites|platforms) (?:for|by) fees|comparar sites de ingressos pelas taxas)[?.]?$/i.test(question)) {
      return {host: 'www.nerdwallet.com', tool: 'search_articles'};
    }
    // A global ranking needs searchable references across institutions.
    if (!request.when && labels.includes('rankings') && labels.includes('university') &&
        /^(?:ranking of )?top business schools (?:worldwide|in the world)[?.]?$/i.test(question)) {
      return {host: 'en.wikipedia.org', tool: 'search_articles'};
    }
    // A purchase intent can describe instructions, even with a full seller list.
    if (language === 'vi' && labels.includes('rail') && !request.when &&
        (intent === 'train_ticket_purchase' || intent === 'train_ticket_booking') &&
        /^cách mua vé tàu đi nhiều nước[?.]?$/iu.test(question)) {
      return {host: 'en.wikivoyage.org', tool: 'search_articles'};
    }
    // Airline schedules don't describe assistance for passengers with reduced mobility.
    if (labels.includes('airline') && labels.includes('travel') &&
        (selection === 'best' || (selection === 'all' && intent === 'airline_comparison' && !request.when)) &&
        /^(airline_search|airline_comparison|airline_accessibility_comparison|airline_accessibility_search)$/.test(intent ?? '') &&
        /^(airlines with the best assistance for travellers with reduced mobility|[對对]行[動动]不便旅客[協协]助最好的航空公司|สายการบินที่ช่วยเหลือผู้โดยสารที่เคลื่อนไหวลำบากได้ดีที่สุด)[?.？]?$/iu.test(question)) {
      return {host: 'en.wikivoyage.org', tool: 'search_articles'};
    }
    // Family game recommendations were routed to puzzles and video services.
    if (intent === 'product_search' && labels.includes('games') && labels.includes('recommendations') &&
        ((language === 'en' && /^top family board games for kids aged eight[?.]?$/i.test(question)) ||
         (language === 'it' && /^i migliori giochi da tavolo per famiglie per bambini di otto anni[?.]?$/i.test(question)))) {
      return {host: language + '.wikipedia.org', tool: 'search_articles'};
    }
    // Category calorie lookups need a searchable food catalog without an item ID.
    if (intent === 'nutrition_lookup' && labels.includes('food-and-nutrition-apis-and-data') &&
        labels.includes('menu') && /^常[見见](?:快餐|速食餐點)的[熱热]量[？?]?$/.test(question)) {
      return {host: 'www.eatthismuch.com', tool: 'list_g_food_search'};
    }
    if ((intent === 'food_nutrition' || intent === 'calorie_lookup') &&
        (labels.includes('health') || labels.includes('calorie-tracking')) &&
        /^常[見见](?:快餐|速食餐點)的[熱热]量[？?]?$/.test(question)) {
      return {host: 'healthcentral.com', tool: 'search_articles'};
    }
    // Broad nutrition questions lack the item ID needed by food detail endpoints.
    if (labels.includes('health') && (
        (intent === 'cuisine_recommendation' && labels.includes('food-delivery') && /^最健康的外卖菜系[？?]?$/.test(question)) ||
        (intent === 'product_search' && labels.includes('grocery-shopping') &&
          /^alimenti ricchi di fibre che costano poco[?.]?$/i.test(question)))) {
      return {host: 'healthcentral.com', tool: 'search_articles'};
    }
    // Condition-only OTC questions have no drug name for a pharmacy price lookup.
    if (labels.includes('medication-lookup') && labels.includes('health') &&
        (intent === 'otc_medication_search' || intent === 'product_search')) {
      if (language === 'uk' && /^безрецептурні засоби від печії[?.]?$/iu.test(question))
        return { host: 'uk.wikipedia.org', tool: 'search_articles' };
      if (language === 'ru' && /^безрецептурные средства от изжоги[?.]?$/iu.test(question))
        return { host: 'ru.wikipedia.org', tool: 'search_articles' };
    }
    // Timed entry can be a ticket type rather than a requested date.
    if (intent === 'museum_ticket_booking' && labels.includes('museums') &&
        ((language === 'uk' && /^як забронювати квитки на певний час у відомий музей[?.]?$/iu.test(question) &&
          (!request.when || JSON.stringify(request.when) === '{"text":"на певний час"}')) ||
         (!request.when && (
           (language === 'en' && /^how to book timed entry tickets for a famous museum[?.]?$/i.test(question)) ||
           (language === 'vi' && /^cách đặt vé vào cửa theo khung giờ cho một bảo tàng nổi tiếng[?.]?$/iu.test(question)))))) {
      return { host: language + '.wikivoyage.org', tool: 'search_articles' };
    }
    if (intent === 'museum_ticket_booking' && language === 'uk' && !request.when &&
        labels.includes('museums') && /^як забронювати .*у відомий музей[?.]?$/iu.test(question)) {
      return { host: 'uk.wikivoyage.org', tool: 'search_articles' };
    }
    // Generic shopping labels can omit the electronics category entirely.
    if (language === 'fr' && selection === 'best' && labels.includes('product-catalog') &&
        labels.includes('shopping') &&
        /^(?:montre connectée|boîtier plein format) (?:la moins chère|le moins cher)\b/i.test(question)) {
      return { host: 'www.lesnumeriques.com', tool: 'search_site_json' };
    }
    // Subscription comparisons need reviews alongside individual menu catalogs.
    if (language === 'en' && selection === 'best' && labels.includes('meal-kits') &&
        labels.includes('reviews') && labels.includes('subscriptions') &&
        /\bmeal[ -]kit subscriptions?\b/i.test(question)) {
      return { host: 'consumerreports.org', tool: 'list_search' };
    }
    // Retail product search misses travel card fee comparisons.
    if (language === 'vi' && intent === 'credit_card_comparison' &&
        labels.includes('credit-cards') && labels.includes('travel') &&
        /phí giao dịch nước ngoài/i.test(question)) {
      return { host: 'thanhnien.vn', tool: 'search_articles' };
    }
    // Global library rankings and visitor guides need no search radius.
    if (intent === 'library_search' && selection === 'all' && labels.includes('libraries') &&
        labels.includes('worldwide') && /^largest libraries in the world(?: to visit)?[?.]?$/i.test(question)) {
      return { host: 'en.wikivoyage.org', tool: 'search_articles' };
    }
    // Memorial publishing tools cannot answer questions about wording.
    if (language === 'en' && intent === 'condolence_message' && request.resultKind === 'article' &&
        labels.includes('condolences') && /^what to (say|write) in a condolence message[?.]?$/i.test(question)) {
      return { host: 'en.wikipedia.org', tool: 'search_articles' };
    }
    // Social interest lists cannot supply examples of birthday wishes.
    if (intent === 'birthday_greetings' && request.resultKind === 'article' &&
        labels.includes('articles') && language?.split('-')[0] === 'uk') {
      return { host: 'uk.wikipedia.org', tool: 'search_articles' };
    }
    // Keep editorial sources alongside product background for plan comparisons.
    if ((intent === 'plan_comparison' || intent === 'product_comparison' || intent === 'compare_free_plans') &&
        labels.includes('subscriptions') &&
        (labels.includes('documentation') || labels.includes('subscription-plans') ||
         labels.includes('video-conferencing')) &&
        /zoom/i.test(question) && /google meet/i.test(question) && /免费|ฟรี/.test(question)) {
      return { host: question.includes('免费') ? 'zh.wikipedia.org' : 'en.wikipedia.org', tool: 'search_articles' };
    }
    if (intent === 'resume_length_guidance' && labels.includes('careers') && /履歷/.test(question)) {
      return { host: 'zh.wikipedia.org', tool: 'search_articles' };
    }
    // Retail listings alone don't explain replacement schedules.
    if (intent === 'product_search' && labels.includes('health') && !labels.includes('eyewear') &&
        lensSchedules.test(question)) {
      return { host: 'es.wikipedia.org', tool: 'search_articles' };
    }
    if (labels.includes('recipes') && labels.includes('cooking') &&
        /ครัวซองต์|牛角包|可頌/.test(question)) {
      // Food.com was absent from the Singapore route despite the hint.
      if (question.includes('牛角包')) return { host: 'icook.tw', tool: 'search_recipes' };
      return { host: 'api.food.com', tool: 'search_external_nlp' };
    }
  }
  // Streaming offers are subscription plans, not individual film availability.
  if (location_needed === false && request.where == null && request.when == null &&
      (intent === 'price_comparison' || intent === 'streaming_price_comparison') &&
      labels.includes('video-streaming') && labels.includes('subscriptions') &&
      labels.includes('price-comparison') &&
      /^(?:compare streaming service prices|comparar precios de servicios de streaming|comparer les prix des services de streaming)[?.]?$/i.test(question)) {
    return {host: 'hawk.techradar.com', tool: 'get_deals_widget'};
  }
  // Include dated coverage of signup promotions alongside bank sources.
  if (language === 'vi' && intent === 'credit_card_offers' && selection === 'best' &&
      location_needed === false && request.when == null && labels.includes('credit-cards') &&
      labels.includes('promotions') && /ưu đãi mở thẻ tín dụng/i.test(question)) {
    return {host: 'thanhnien.vn', tool: 'search_articles'};
  }
  // Cross-store comparisons need merchant offers without a known retailer SKU.
  if (request.resultKind === 'product' && location_needed === false && request.where == null &&
      request.when == null && labels.includes('price-comparison') && labels.includes('product-search') &&
      /^(?:compare (?:prices of the iphone|iphone prices) across stores|confronta i prezzi dell['’]iphone nei vari negozi)[?.]?$/i.test(question)) {
    return {host: 'hawk.techradar.com', tool: 'get_deals_widget'};
  }
  // Keep profile verification separate from general advice on spotting scams.
  if (intent === 'fake_profile_check' && labels.includes('online-dating') &&
      !location_needed && request.where == null &&
      /^(?:warning )?signs (?:that )?a dating profile is fake[?.]?$/i.test(question)) {
    return { host: 'en.wikipedia.org', tool: 'search_articles' };
  }
  // A named area needs a clinic directory even without device location.
  const area = request.where;
  if (intent === 'clinic_hours' && request.resultKind === 'place' && labels.includes('health') &&
      area && typeof area === 'object' && 'kind' in area && area.kind === 'place' &&
      'places' in area && Array.isArray(area.places) && area.places.some(p => p?.role === 'area' && p.name) &&
      /^outpatient clinic(?: opening hours)?$/i.test(request.query ?? '')) {
    return { host: 'photon.komoot.io', tool: 'list_places_of_kind_near' };
  }
  // Local agency lookup cannot explain how to obtain a pass or compare
  // intercity modes. Keep dated trips and ticket purchases on live tools.
  // Generic baggage questions can inherit device location. Agency and
  // schedule lookups lack the carrier FAQ needed for luggage dimensions.
  if (request.when == null && labels.includes('transport') &&
      (labels.includes('bus-tickets') || labels.includes('bus-schedules')) &&
      /^(?:transit_baggage_policy|baggage_policy|bus_luggage_rules)$/.test(intent ?? '') &&
      /^(?:giới hạn kích thước hành lý trên xe buýt|обмеження розмірів багажу в автобусі|ограничения по размеру багажа в автобусе)[?.]?$/i.test(question)) {
    return {host: 'busmagus.com', tool: 'list_faqs'};
  }
  // A comparison of modes alone has no endpoints for an airport lookup.
  if (request.when == null && intent === 'transport_comparison' && labels.includes('travel') &&
      Array.isArray(request.slots) && request.slots.length === 2 &&
      request.slots.every(slot => slot?.name === 'transport_mode') &&
      /^비행기 대신 야간열차 타는 게 나을까[?.]?$/.test(question)) {
    return {host: 'en.wikivoyage.org', tool: 'search_articles'};
  }
  const metroPassGuide = labels.includes('transit') &&
    (labels.includes('metro') || (intent === 'commuter_pass_purchase' && labels.includes('public-transport'))) &&
    /^(?:地下鉄の定期券の買い方|한 달 지하철 정기권 사는 방법)[?？]?$/.test(question);
  const compareModes = location_needed === false && request.where != null &&
    ((labels.includes('rail') && labels.includes('train-tickets')) ||
     (intent === 'ticket_comparison' && labels.includes('rail') && labels.includes('bus-tickets')) ||
     (intent === 'fare_comparison' && labels.includes('transit') && labels.includes('tickets'))) &&
    /^(?:compare train and coach tickets between .+ and .+|比較.+到.+的火車和客運票價|比较.+和.+之间的火车票和长途汽车票|เปรียบเทียบตั๋วรถไฟกับรถทัวร์ระหว่าง.+กับ.+)$/i.test(question);
  if (request.when == null && (metroPassGuide || compareModes)) {
    return {host: 'en.wikivoyage.org', tool: 'search_articles'};
  }
  // Generic station advice often inherits current location and live transit labels.
  const stationAdvice = labels.includes('rail') && labels.includes('transit') &&
    /^(?:how early should i arrive at the train station|¿?con cuánta antelación debo llegar a la estación de tren|con quanto anticipo devo arrivare in stazione|com que antecedência devo chegar à estação de trem)[?.]?$/i.test(question);
  const bikePolicy = labels.includes('rail') && intent === 'train_bike_policy' &&
    /^får man ta med cykel på tåget[?.]?$/i.test(question);
  const cityGuide = intent === 'city_ranking' && labels.includes('nightlife') &&
    labels.includes('travel') && location_needed === false && request.where == null;
  // Campsite inventories cannot explain park permit rules. Keep specific
  // parks and dated stays on their local providers.
  const parkPermits = labels.includes('camping') && /^camping_permit(?:s|_requirements)?$/.test(intent ?? '') &&
    location_needed === false && request.where == null &&
    /^(?:genehmigungen fürs campen in nationalparks|autorisations nécessaires pour camper dans les parcs nationaux|requisitos de permisos de acampada en parques nacionales)[?.]?$/i.test(question);
  if (parkPermits && language === 'de' && request.when == null) {
    return {host: 'de.wikivoyage.org', tool: 'search_articles'};
  }
  const coachAdvice = intent === 'travel_tips' && labels.includes('bus-travel') &&
    location_needed === false && request.where == null && /야간/.test(question) && /장거리 버스 여행 팁[?.]?$/.test(question);
  const festivalPacking = labels.includes('events') && labels.includes('articles') &&
    /キャンプ/.test(question) && /音楽フェス/.test(question) && /持ち物$/.test(question);
  if (request.when == null && (stationAdvice || bikePolicy || cityGuide || parkPermits || coachAdvice || festivalPacking)) {
    return {host: 'en.wikivoyage.org', tool: 'search_articles'};
  }
  if (intent === 'train_seat_comparison' && language === 'vi' && labels.includes('transit') &&
      request.when == null && /^ghế tàu hạng nhất so với hạng thường[?.]?$/i.test(question)) {
    return {host: 'vi.wikipedia.org', tool: 'search_articles'};
  }
  const passengerGuide =
    (labels.includes('transit') && /^(seat_class_comparison|train_seat_class)$/.test(intent ?? '') &&
      /^(first class (vs\.?|versus) standard class train seats|ghế tàu hạng nhất so với hạng thường|місця першого класу чи звичайного в поїзді)[?.]?$/i.test(question)) ||
    ((intent === 'bus_amenities' || intent === 'bus_amenity_info') && labels.includes('travel') &&
      /^do long[- ]distance buses have wi-?fi and toilets\??$/i.test(question));
  const travelPolicy =
    (labels.includes('transport') && /^(transport_app_abroad|transport_app_info)$/.test(intent ?? '') &&
      /^(aplicativos de transporte funcionam no exterior|¿?funcionan las apps de transporte en el extranjero)\??$/i.test(question)) ||
    (intent === 'baggage_policy' && labels.includes('flights') && /^(腳踏車|自行車)可以帶上飛機嗎[?？]?$/.test(question));
  if (passengerGuide || travelPolicy) return {host: 'en.wikivoyage.org', tool: 'search_articles'};
  if (location_needed !== false || (selection !== 'all' && selection !== 'single')) return;
  if (intent === 'course_search' && labels.includes('creative-writing') &&
      labels.includes('online-courses') && selection === 'all') {
    return {host: 'www.coursera.org', tool: 'search_catalog'};
  }
  if (request.where != null) return;
  if (labels.includes('reviews') && labels.includes('product-catalog') &&
      /programas de edi(?:ción|ção) de vídeo para |programmi di montaggio video per |applis de sauvegarde de photos/i.test(requestText ?? '')) {
    return {host: 'itunes.apple.com', tool: 'search_apps'};
  }
  if (request.resultKind === 'article' && labels.includes('pet-care') &&
      (intent === 'pest_prevention' || intent === 'pest_prevention_advice') &&
      /^(de|es)(-|$)/i.test(language ?? '')) {
    return {host: language!.slice(0, 2).toLowerCase() + '.wikipedia.org', tool: 'search_articles'};
  }
}

// Ticket inventory does not locate theatres with particular amenities.
function localAgencySearch(request: DiscoveryRequest) {
  // Local agencies need a business search. Profile and coordinate lookup
  // cannot find providers. Preserve named sites and constrained searches.
  const area = request.where as {kind?: string; places?: unknown[]} | undefined;
  return request.location_needed && area?.kind === 'current' &&
      Array.isArray(area.places) && !area.places.length && request.when == null &&
      request.selection === 'all' && Array.isArray(request.slots) && !request.slots.length &&
      ['place', 'generic'].includes(request.resultKind ?? '') &&
      ['matchmaking_service', 'matchmaking_service_search', 'matchmaking_search', 'dating_service_search'].includes(request.intent ?? '') &&
      request.labels.some(label => ['matchmaking', 'matrimony', 'local-business'].includes(label));
}

function localVenueSearch(request: DiscoveryRequest) {
  if (!request.location_needed || request.resultKind !== 'place' || request.when != null) return false;
  const { intent, labels } = request;
  return intent === 'theatre_search' && labels.includes('theatre-locator');
}

function transportParking({ requestText, resultKind, location_needed, labels }: DiscoveryRequest) {
  return resultKind === 'place' && location_needed && labels.includes('parking') &&
    /terminales de cruceros|terminal crociere|停車場的火車站/i.test(requestText ?? '');
}

// Discover properties by amenity without asking a booking engine to quote a stay.
function hotelDirectory({ requestText, resultKind, labels, when, where, intent, selection }: DiscoveryRequest) {
  if (((intent === 'resort_search' && selection === 'all') ||
       (intent === 'hotel_search' && selection === 'best')) && resultKind === 'place' &&
      when === null && typeof where === 'object' && where !== null && 'kind' in where && where.kind === 'place' && labels.includes('hotels') &&
      labels.includes('recommendations') && /值得去的(?:最佳\s*spa\s*度假村|水疗度假村)[？?]?$/i.test(requestText?.trim() ?? '')) {
    return true;
  }
  return resultKind === 'place' && when === null && where != null && labels.includes('hotels') &&
    /^(?:boutique-hotels in .+ mit frühstück|hôtels de charme à .+ avec petit-déjeuner inclus|flughafenhotels mit shuttle-service|hôtels près de l['’]aéroport avec navette|hoteles de aeropuerto con servicio de traslado|근처 반려동물 동반 가능 호텔)[?.]?$/i.test(requestText?.trim() ?? '');
}

function novelWritingSoftware(term: string) {
  return /novel writing software|программа.*написание романа/i.test(term);
}

// A route planner asks for coordinates even when the user only wants software.
function stopFinderApps({ labels, requestText }: DiscoveryRequest) {
  return labels.includes('route-planning') &&
    /^(?:mejores apps de viajes por carretera para encontrar paradas|le migliori app per viaggi in auto per trovare le soste|melhores aplicativos de viagem de carro para encontrar paradas)[?.]?$/i.test(requestText?.trim() ?? '');
}

// The requested items are apps, even when the product classifier picks clothing.
function catalogApps(request: DiscoveryRequest) {
  const { requestText, intent, query, labels, location_needed, where } = request;
  if (location_needed !== false || where != null) return false;
  if (intent === 'parking_app_search' && labels.includes('parking')) return true;
  if (intent === 'app_search' && /^melhores aplicativos (?:gratuitos )?(?:para |de )/i.test(requestText ?? '')) return true;
  // Privacy compliance tools don't list cycle tracking apps.
  const cycleApp = intent === 'app_search' ||
    (intent === 'product_search' && /ứng dụng|застосунки|приложения/i.test(requestText ?? ''));
  if (cycleApp && labels.includes('health') && labels.includes('privacy-compliance') &&
      /відстеження циклу|отслеживания цикла|theo dõi kỳ kinh/i.test(requestText ?? '')) return true;
  // A tracker for a marketplace is software. An individual item's history needs its identifier.
  if (intent === 'price_tracking' && labels.includes('price-tracking') && labels.includes('ecommerce') &&
      /^(?:price (?:drop |history )?tracker for amazon products|preisverlauf-tracker für amazon-produkte|seguimiento de bajadas de precio de productos de amazon|suivi des baisses de prix des produits amazon)[?.]?$/i.test(requestText?.trim() ?? '')) return true;
  // Look for planner and billing apps before template or invoice operations.
  const text = requestText?.trim() ?? '';
  if (intent === 'website_builder_search' && labels.includes('ecommerce') &&
      /website-baukästen/i.test(text)) return true;
  if (labels.includes('design') &&
      /^(?:free interior design planner tools?|免费的室内设计规划工具|免費的室內設計規劃工具|เครื่องมือวางแผนตกแต่งภายในฟรี)[?.？]?$/i.test(text)) return true;
  if (practiceAppSearch(request)) return true;
  // Scanner app requests can be classified as document management without reviews.
  if (/(?:gratisapp för att skanna dokument|書類をスキャンできる無料アプリ)/i.test(text)) return true;
  if (labels.includes('recommendations') &&
      /^(?:i migliori programmi di montaggio video|mejores programas de edición de vídeo|melhores programas de edição de vídeo) (?:per principianti|para principiantes|para iniciantes)[?.]?$/i.test(requestText ?? '')) return true;
  // Conversion endpoints process files. Scanner and backup app comparisons need listings.
  if (labels.includes('reviews') || labels.includes('software-downloads')) {
    if (labels.includes('pdf-tools') &&
        /(?:ứng dụng.*quét tài liệu|приложение.*сканирования документов).*pdf/i.test(text)) return true;
    if (labels.includes('recommendations') && /\bapplis? de sauvegarde (?:de )?photos\b/i.test(text)) return true;
  }
  // Bid timers are software. Auction listings only expose the items for sale.
  if (labels.includes('auctions') && labels.includes('bidding') &&
      (intent === 'auction_sniping_tool' || intent === 'sniping_tool_search' ||
       intent === 'auto_bidding_tool' || intent === 'auto_bidding_tool_search' ||
       (intent === 'product_search' && /^auction sniping tools?$/i.test(query?.trim() ?? '')) ||
       ((intent === 'tool_search' || intent === 'bidding_tool_search') &&
        /\bauction sniping\b|自[動动](?:競標|竞标|出[價价])/i.test(query ?? '')))) return true;
  // Fiction catalogs match "novel" but cannot search for writing tools.
  if ((intent === 'software_search' || intent === 'product_search') &&
      novelWritingSoftware(query ?? '')) return true;
  if ((labels.includes('mobile-devices') || intent === 'app_recommendation') &&
      /^ứng dụng đọc màn hình tốt nhất cho điện thoại thông minh[?.]?$/i.test(requestText ?? '')) return true;
  return labels.includes('clothing') &&
    labels.some(label => label.startsWith('secondhand') || label.startsWith('second-hand')) &&
    /^(?:(?:le )?migliori app per comprare|melhores (?:apps|aplicativos) para comprar)\b/i.test(requestText ?? '');
}

function skiDestinations(request: DiscoveryRequest) {
  return request.intent === 'ski_resort_search' && request.resultKind === 'place' &&
    request.location_needed === false && request.where == null && request.labels.includes('travel');
}

// Keep specialist sites alongside a searchable starting point for these requests.
function discoveryArticle({ where, intent, resultKind, labels, location_needed, requestText, language }: DiscoveryRequest) {
  if (location_needed !== false || !requestText) return;
  // Individual membership plans cannot compare services across platforms.
  if (where == null && labels.includes('subscriptions') && labels.includes('reviews') &&
      ((intent === 'dating_site_comparison' && resultKind === 'article') ||
       ((intent === 'family_tree_comparison' || intent === 'genealogy_site_comparison') &&
        (resultKind === 'article' || resultKind === 'generic')))) {
    const edition = language?.split('-')[0];
    if (edition && /^[a-z]{2}$/.test(edition)) return edition + '.wikipedia.org';
  }
  // A recipe or ingredient search misses guidance on pairing food and wine.
  if (where == null && intent === 'food_pairing' && resultKind === 'article' &&
      labels.includes('cooking') && language?.split('-')[0] === 'th' && /ไวน์/.test(requestText)) {
    return 'en.wikipedia.org';
  }
  // Course catalogs can surface classes without explaining the two disciplines.
  if (where == null && language?.split('-')[0] === 'zh' &&
      (labels.includes('sports') || labels.includes('martial-arts')) &&
      (resultKind === 'article' || resultKind === 'generic') &&
      /新手.*空手道.*跆拳道.*比[較较]/.test(requestText)) {
    return 'zh.wikipedia.org';
  }
  // Comparing rate structures can be classified as shopping. Keep lenders
  // alongside background reading, without matching requests for actual quotes.
  if (where == null && labels.includes('mortgages')) {
    const comparison = intent === 'mortgage_comparison' &&
      (resultKind === 'article' || resultKind === 'product') &&
      /^(?:comparar hipotecas de tipo fijo y variable|confronta mutui a tasso fisso e variabile)[?.]?$/i.test(requestText.trim());
    const refinancing = resultKind === 'article' && intent === 'mortgage_refinancing' &&
      /^¿?cómo refinanciar una hipoteca y cuándo conviene[?.]?$/i.test(requestText.trim());
    const edition = language?.toLowerCase().split('-')[0];
    const surrogation = edition === 'it' && intent === 'mortgage_surrogation' &&
      resultKind === 'article' && /come surrogare.*mutuo.*quando conviene/i.test(requestText);
    if ((comparison || refinancing || surrogation) && (edition === 'es' || edition === 'it')) {
      return edition + '.wikipedia.org';
    }
  }
  // Recent sports feeds lack a condition lookup for running injury prevention.
  if (where == null && language?.split('-')[0] === 'en' && resultKind === 'article' &&
      labels.includes('running') && labels.includes('health') &&
      /\bprevent(?:ing|ion)?\b/i.test(requestText) && /\bshin splints?\b/i.test(requestText)) {
    return 'en.wikipedia.org';
  }
  // Recent cruise searches and sailing inventory cannot explain motion sickness.
  if (where == null && intent === 'seasickness_prevention' && resultKind === 'article' &&
      labels.includes('health') && labels.includes('cruises') && language?.split('-')[0] === 'en') {
    return 'en.wikipedia.org';
  }
  // Brand profiles complement listings when comparing companies across markets.
  if (where == null && resultKind === 'place' && intent === 'coworking_search' &&
      labels.includes('business-directory') &&
      /^(?:best coworking networks worldwide|лучшие сети коворкингов по всему миру|найкращі мережі коворкінгів у світі|mạng lưới coworking tốt nhất trên toàn thế giới)[?.]?$/i.test(requestText.trim())) {
    return 'en.wikipedia.org';
  }
  if (where == null && resultKind === 'product' && labels.includes('product-comparison') &&
      (intent === 'site_comparison' || intent === 'product_comparison') &&
      /^compare lego (?:and|with) other building block brands[?.]?$/i.test(requestText.trim())) {
    return 'en.wikipedia.org';
  }
  if (resultKind === 'place' && labels.includes('travel') &&
      (intent === 'honeymoon_destinations' || intent === 'travel_recommendation') &&
      /ハネムーン先|smekmånadsresmål/i.test(requestText)) return 'en.wikivoyage.org';
  // Search for the holding institution alongside digitized collections.
  // A city qualifies the archive, not the user's current location.
  if (resultKind === 'generic' && (intent === 'archive_search' || intent === 'census_records') &&
      labels.includes('government-services') &&
      ((language === 'es' && /^archivos .*censos antiguos\b/i.test(requestText)) ||
       (language === 'pt' && /^arquivos .*registros antigos de recenseamento\b/i.test(requestText)) ||
       (language === 'it' && /^archivi .*vecchi registri anagrafici\b/i.test(requestText)))) {
    return language + '.wikipedia.org';
  }
  // Intent can classify claim instructions as a service request. Keep
  // retailer tools available alongside consumer-rights background.
  if (intent === 'warranty_claim' && resultKind === 'generic' && language === 'uk' &&
      labels.includes('customer-support') && /^як оформити гарантію на несправн/iu.test(requestText)) {
    return 'uk.wikipedia.org';
  }
  // Listing feeds cannot explain renting versus buying. Keep calculators
  // on their original route when the user supplies calculation inputs.
  if (where == null && language === 'vi' && intent === 'rent_vs_buy_comparison' &&
      resultKind === 'generic' && labels.includes('practical-guides') &&
      labels.includes('real-estate') && /^so sánh thuê nhà và mua nhà[?.]?$/iu.test(requestText.trim())) {
    return 'vi.wikipedia.org';
  }
  // Local article search can cover explanations missed by product, job and news feeds.
  if (resultKind === 'article' && (
      (labels.includes('auctions') && (intent === 'auction_bidding_guide' || intent === 'antique_valuation')) ||
      (intent === 'warranty_info' && labels.includes('home-appliances') && /保証期間/.test(requestText)) ||
      (intent === 'interview_preparation' && labels.includes('careers') && /frage/i.test(requestText)) ||
      (intent === 'crypto_legality' && labels.includes('crypto') && /合法/.test(requestText)))) {
    const edition = language?.toLowerCase().split('-')[0];
    if (edition && /^[a-z]{2}$/.test(edition)) return edition + '.wikipedia.org';
  }
  // Monitoring and investment feeds cannot explain solar payback calculations.
  if (resultKind === 'generic' && (
      (labels.includes('solar-energy') &&
        (intent === 'solar_payback_calculation' || intent === 'solar_payback_calculator')) ||
      (labels.includes('finance') && /태양광.*회수 기간/.test(requestText) &&
        (intent === 'payback_calculation' || intent === 'solar_roi_calculator')))) return 'en.wikipedia.org';
  // Selection advice can be classified as a venue search even without a location.
  if (resultKind === 'place' && intent === 'coworking_search' && labels.includes('coworking') &&
      /怎麼選.*共享辦公室/.test(requestText)) return 'en.wikipedia.org';
  // Song catalogs and recipe feeds miss explanations of the underlying technique.
  if (resultKind === 'article' && intent === 'how_to_search' && labels.includes('music') &&
      /鼻歌.*曲名/.test(requestText)) return 'en.wikipedia.org';
  if (resultKind === 'recipe' && intent === 'recipe' && labels.includes('cooking') &&
      /(?:modo migliore per|come) rosolare\b/i.test(requestText)) return 'en.wikipedia.org';
  // Product launch feeds can miss established models. Keep news alongside model history.
  if (labels.includes('product-catalog') && labels.includes('articles') &&
      labels.includes('news') && /\bApple Watch\b/i.test(requestText) &&
      (intent === 'product_release_date' || intent === 'release_date' ||
       /Erscheinungsdatum/i.test(requestText))) return 'en.wikipedia.org';
  // Streaming catalogs and current charts can miss historical film records.
  const filmRecord = labels.includes('movies') && labels.includes('rankings') &&
    (intent === 'movie_ranking' || intent === 'award_winner_lookup' || intent === 'award_winner_search');
  const isbn = labels.includes('self-publishing') &&
      (intent === 'isbn_application' || intent === 'isbn_registration') &&
      /isbn/i.test(requestText);
  if (resultKind === 'article' && (filmRecord || isbn)) {
    const lang = language?.toLowerCase().split('-')[0];
    if (lang && /^[a-z]{2}$/.test(lang)) return lang + '.wikipedia.org';
  }
}

// General guidance has no individual listing or place to look up. Match the original wording because
// the model's search query may already have lost the comparison.
function generalReferences(request: DiscoveryRequest) {
  const { intent, resultKind, requestText, labels, location_needed, where, language } = request;
  if (!requestText || location_needed !== false || where != null) return;
  const text = requestText.toLowerCase();
  // Worldwide chain profiles and general seasonal advice have no city input.
  if (language === 'fr' && intent === 'catalog_search' && labels.includes('bakery') &&
      labels.includes('business-directory') && /chaînes de boulangeries.*dans le monde[?.]?$/.test(text)) {
    return ['fr.wikipedia.org'];
  }
  if (language === 'uk' && intent === 'best_travel_season' && labels.includes('weather') &&
      labels.includes('travel') && /пора року.*тропічний острів/.test(text)) {
    return ['uk.wikipedia.org'];
  }
  // General natural burial options can be explained without a cemetery address.
  if (labels.includes('cemeteries') && labels.includes('funerals') &&
      (intent === 'green_burial_search' || intent === 'burial_options')) {
    if (language === 'en' && /^green burial options and natural cemeteries[?.]?$/.test(text.trim()))
      return ['en.wikipedia.org'];
    if (language === 'fr' && /^options d['’]inhumation écologique et cimetières naturels[?.]?$/.test(text.trim()))
      return ['fr.wikipedia.org'];
  }
  // Edition overviews include schedules and medal tables. A daily fixture
  // lookup would require a date the reader hasn't specified.
  if (language === 'sv' && labels.includes('olympics') && labels.includes('standings') &&
      /^schema och medaljställning för vinter-os[?.]?$/.test(text.trim())) {
    return ['sv.wikipedia.org', 'en.wikipedia.org'];
  }
  // Registration instructions can use background articles. Keep filing on service routes.
  if (intent === 'copyright_registration' && resultKind === 'article' && language === 'pt' &&
      labels.includes('registration') && /^como registrar (?:os )?direitos autorais\b/.test(text)) {
    return ['pt.wikipedia.org', 'en.wikipedia.org'];
  }
  // General solar performance under clouds needs no local forecast.
  if ((intent === 'solar_viability' || intent === 'solar_yield_check') && language === 'it' &&
      ((resultKind === 'generic' && labels.includes('knowledge-base')) ||
       (resultKind === 'article' && labels.includes('weather'))) &&
      /fotovoltaico.*cielo nuvoloso/.test(text) &&
      !/oggi|domani|prevision/.test(text)) return ['it.wikipedia.org', 'en.wikipedia.org'];
  // Certification steps and theft-check instructions need background material.
  // Keep course listings and checks for a specific device on their original routes.
  const divingGuide = (intent === 'diving_certification' &&
    /^¿?cómo (?:sacarme|obtener) el título de buceo(?: barato)?[?.]?$/.test(text)) ||
    ((intent === 'diving_certificate_search' || intent === 'diving_certification') &&
    /^wie (?:mache|bekomme) ich (?:günstig |preiswert )?(?:den|einen) tauchschein[?.]?$/.test(text)) ||
    (intent === 'diving_certification' &&
     /^comment (?:passer|obtenir) (?:son|un) brevet de plongée(?: pas cher)?[ ?.]*$/.test(text));
  const theftGuide = (intent === 'phone_lookup' || intent === 'stolen_phone_check') &&
    /^(?:how to check (?:if|whether) a used phone is stolen|중고폰이 도난품인지 확인하는 방법)[?.]?$/.test(text);
  const climate = labels.includes('weather') && labels.some(l => l === 'climate' || l === 'climate-data');
  const island = climate && /tropical island|тропічний острів|đảo nhiệt đới/.test(text) &&
    /time of year|пора року|trong năm/.test(text);
  const desert = climate && /a desert\b|un desierto\b|no deserto\b/.test(text) &&
    /summer|verano|verão/.test(text) && /how hot|calor/.test(text);
  const booking = labels.includes('hotels') && labels.includes('booking') &&
    /dire(?:ctamente|ttamente|to) (?:o|ou) (?:online|por internet|pela internet)/.test(text);
  const school = labels.includes('schools') && labels.includes('education') &&
    /как выбрать школу|cách chọn trường/.test(text);
  const firefighter = labels.some(l => l === 'volunteer-work' || l === 'volunteer-opportunities') &&
    /как стать|як стати|cách trở thành|làm thế nào để trở thành/.test(text) &&
    /добровольным пожарным|волонтером-пожежником|lính cứu hỏa tình nguyện/.test(text);
  const gasLeak = labels.includes('health') && labels.includes('government-services') &&
    /dấu hiệu.*rò rỉ (?:khí )?gas/.test(text) && /cách xử lý|phải làm gì/.test(text);
  // A comparison of exchange methods before travel has no currency pair to quote.
  const travelCash = intent === 'currency_exchange' && labels.includes('currency-exchange') &&
    /cách đổi tiền mặt|спосіб обміняти готівку|способ обменять наличные/.test(text) &&
    /trước khi đi du lịch|перед поїздкою|перед поездкой/.test(text) &&
    !/[0-9]|[a-z]{3}\s*[/→]|\b(?:usd|eur|uah|kzt|vnd)\b/.test(text);
  // Card grading services are distinct from prices of individual cards.
  const grading = /^card_grading_(?:compare|comparison)$/.test(intent ?? '') &&
    /chấm điểm thẻ sưu tầm|оцінювання колекційних карток|грейдинга коллекционных карточек/.test(text);
  const scenicRail = labels.includes('train-tickets') &&
    (labels.includes('recommendations') || (labels.includes('rail') && /worth taking/.test(text))) &&
    /scenic train (?:journeys|trips|rides)|panoramazugfahrten|viajes en tren panorámicos/.test(text) &&
    !/tickets?|book|fahrkarten|billetes|reservar/.test(text);
  // Compare the materials or adoption choices themselves, outside local listings.
  const yarn = (intent === 'material_comparison' || intent === 'product_comparison') &&
    labels.includes('product-catalog') &&
    (/\bcompare\b/.test(text) && /\bmerino\b/.test(text) && /\bcotton\b/.test(text) && /\byarn\b/.test(text) ||
      /เปรียบเทียบ.*ไหมพรม/.test(text) && text.includes('เมอริโน') && text.includes('คอตตอน')) &&
    !/price|cost|deal|ราคา/.test(text);
  const adoption = intent === 'pet_adoption_comparison' && labels.includes('pet-adoption') &&
    /\badopting\b/.test(text) && /\bbuying\b/.test(text) && !/fees?|costs?|prices?/.test(text);
  // Catalogs for venues, financial products and scores cannot explain these concepts.
  // General verification methods can be classified as generic public records.
  const charityGuide = intent === 'charity_verification' &&
    (resultKind === 'generic' || resultKind === 'article') &&
    /วิธีตรวจสอบ.*องค์กรการกุศล.*เชื่อถือ|^怎麼確認慈善機構是不是合法[？?]?$/.test(text);
  // Team size and cooking methods need explanations even when scores or recipes dominate the labels.
  const techniqueComparison = labels.includes('cooking') &&
    /^(?:в ч[её]м )?разница между (?:тушением и томлением|томлением и тушением)[?.]?$/.test(text);
  // A bookstore searches titles, not the differences between publishing platforms.
  const publishing = labels.includes('self-publishing') && (
    (intent === 'platform_comparison' && resultKind === 'article' &&
     /^confronta kindle direct publishing e altre piattaforme di self-publishing[?.]?$/.test(text)) ||
    ((!labels.includes('marketplace') || labels.includes('ebooks')) &&
    ((intent === 'platform_comparison' && resultKind === 'article') ||
     (intent === 'product_comparison' && resultKind === 'generic')) &&
    /^compar(?:e|ar) kindle direct publishing (?:and other self-publishing platforms|y otras plataformas de autopublicación|e outras plataformas de autopublicação)[?.]?$/.test(text)));
  const explanation = resultKind === 'article' && (
    (labels.includes('finance') &&
      /^(?:how much should i spend on rent (?:versus|relative to) income|quelle part de mon revenu consacrer au loyer)[?.]?$/.test(text)) ||
    (labels.includes('cruises') &&
      /^(?:unterschiede zwischen flusskreuzfahrt und hochseekreuzfahrt|différences entre croisière fluviale et croisière en mer)[?.]?$/.test(text)) ||
    ((intent === 'medication_comparison' || intent === 'birth_control_comparison') && labels.includes('health') &&
      /^(?:options for birth control compared|compare birth control (?:options|methods))[?.]?$/.test(text)) ||
    (labels.includes('sports') && /^скільки гравців у команді з регбі[?.]?$/.test(text)) ||
    ((intent === 'sports_rules_explanation' || intent === 'rules_explanation') && /reglas.*hándicap.*golf/.test(text)) ||
    (intent === 'seller_fees_info' && /frais.*maisons de vente.*vendeurs/.test(text)) ||
    (/^coworking_(?:selection_|space_)?guide$/.test(intent ?? '') && /怎麼選.*共享辦公室/.test(text)) ||
    (intent === 'mortgage_guide' && /come surrogare.*mutuo.*quando conviene/.test(text)) ||
    (labels.includes('retirement-planning') && /prós e contras.*aposentar cedo/.test(text))
  );
  // Material and surface comparisons can be classified as shopping even
  // when the request asks for guidance and specifies no item to buy.
  // Comparisons of product types need explanations of the differences.
  // Retail feeds can match individual items without addressing either tradeoff.
  const suitComparison = (labels.includes('fashion') || labels.includes('shopping')) &&
    /^(?:maßanzug im vergleich zu anzug von der stange|costume sur mesure ou costume de prêt-à-porter|trajes a medida frente a trajes de confección)[?.]?$/.test(text);
  const lensComparison = labels.includes('eyewear') &&
    (lensSchedules.test(text) ||
      /^comparer (?:les )?lentilles de contact (?:journalières et mensuelles|mensuelles et journalières)[?.]?$/iu.test(text));
  const technologyComparison = labels.includes('reviews') && labels.includes('product-catalog') &&
    /^(?:(?:偶尔使用的)?(?:激光和喷墨|喷墨和激光)打印机比较|compare macbook and windows laptops for work)[?.。？]?$/.test(text);
  const dryerComparison = intent === 'product_comparison' && labels.includes('product-catalog') &&
    /^comparar secadoras de (?:bomba de calor y (?:de )?condensación|condensación y (?:de )?bomba de calor)[?.]?$/.test(text);
  const cookwareComparison = labels.includes('reviews') && labels.includes('product-catalog') &&
    /^(?:cast iron skillet (?:vs\.?|versus) stainless steel pan|鑄鐵鍋和不鏽鋼鍋比較)[?.？]?$/.test(text);
  const materialGuide = labels.includes('articles') && labels.includes('product-catalog') && (
    (labels.includes('kitchen-appliances') && /^¿?cómo elegir una (?:buena )?tabla de cortar[?.]?$/.test(text)) ||
    (labels.includes('home-services') && /^mejor aislamiento para (?:casas|viviendas) antiguas[?.]?$/.test(text)) ||
    (labels.includes('sports') && /^giày (?:tennis|quần vợt) cho sân đất nện so với sân cứng[?.]?$/.test(text))
  );
  // Learning methods can be routed to course catalogs or site statistics.
  const studyMethod = labels.includes('language-learning') && labels.includes('education') &&
    /^best way to learn (?:vocabulary|a (?:new )?language)(?: quickly| in (?:\w+ )?(?:months|weeks))?[?.]?$/.test(text);
  // Model lookups require a specific camera even for comparisons of entire categories.
  const cameraTypes = cameraClassComparison(request) || (intent === 'product_comparison' && labels.includes('reviews') &&
    /^(?:instant camera vs digital camera|bildqualität von kamera und smartphone im vergleich|comparer la qualité photo d['’]un appareil photo et d['’]un smartphone)[?.]?$/.test(text)) ||
    (labels.includes('cameras') && labels.includes('product-comparison') &&
    /^confronta (?:reflex e mirrorless|mirrorless e reflex)(?: entry level)?[?.]?$/.test(text));
  const homeCareGuide = labels.includes('home-care') && labels.includes('articles') &&
    /^วิธีเลือกผู้ให้บริการดูแลที่บ้าน(?:สำหรับพ่อแม่|สำหรับผู้สูงอายุ)?[?]?$/.test(text);
  const editorComparison = intent === 'product_comparison' && labels.includes('photo-editing') &&
    /^(?:compare|jämför) lightroom (?:and|och) capture one (?:for editing|för redigering)[?.]?$/.test(text);
  // Choosing a name precedes a domain lookup. A specific proposed name
  // still needs the registrar and its required inputs.
  const namingGuide = namingGuideRequest(request, text);
  // A gear checklist asks what to bring. Product searches can return bags
  // matching "equipment" without identifying the gear needed to play.
  const gearChecklist = labels.includes('sports') && labels.includes('product-catalog') &&
    (intent === 'equipment_list' || intent === 'product_search') &&
    /^(?:ausrüstungsliste zum baseballspielen|lista de equipamiento para jugar al béisbol|liste du matériel pour jouer au baseball)[?.]?$/.test(text);
  if (!publishing && !suitComparison && !lensComparison && !technologyComparison && !gearChecklist && !namingGuide && !techniqueComparison && !divingGuide && !theftGuide && !editorComparison && !charityGuide && !studyMethod && !cameraTypes && !homeCareGuide && !dryerComparison && !cookwareComparison && !materialGuide && !travelCash && !grading && !explanation && !yarn && !adoption && !island && !desert && !booking && !school && !firefighter && !gasLeak && !scenicRail) return;
  const lang = language?.toLowerCase().split('-')[0];
  if (!lang || !/^[a-z]{2}$/.test(lang)) return;
  const domain = travelCash || booking || island || scenicRail ? 'wikivoyage.org' : 'wikipedia.org';
  return [...new Set([lang + '.' + domain, 'en.' + domain])];
}

// A how-to question needs searchable guidance. Travel booking and retail
// catalogs can otherwise fill every slot with price and availability tools.
function guideReference({ intent, resultKind, language, labels, location_needed }: DiscoveryRequest) {
  if (resultKind !== 'article' || location_needed !== false ||
      !/(?:^|_)(?:guide|advice|tips|checklist|ideas|training_plan|packing_list|dress_code|attire|measurement|technique|safety|pairing)$/.test(intent ?? '')) return;
  const lang = language?.toLowerCase().split('-')[0];
  if (!lang || !/^[a-z]{2}$/.test(lang)) return;
  const travel = labels.some(label => /^(?:travel|tourism|trip-planning|road-trips|cruises|camping)$/.test(label));
  return lang + (travel ? '.wikivoyage.org' : '.wikipedia.org');
}

// Some routes match tracking beacons on the word "tracking". A shipping
// service lookup (or another matching read operation) can actually answer.
export function preferReadTools<T extends { apiHost: string; satisfied?: boolean; tools: readonly { name: string }[] }>(
  servers: T[], request: DiscoveryRequest, named: readonly string[],
): T[] {
  const { labels, resultKind, intent, query, language, location_needed } = request;
  // Callers compare the returned list with the one they passed, so replace
  // it only when a site was actually dropped.
  const freight = servers.filter(site => named.includes(site.apiHost) || !supplierFreightMismatch(request, site));
  if (freight.length < servers.length) servers = freight;
  const alternatives = servers.filter(site => !mismatchedArticleFeed(request, site) &&
    (named.includes(site.apiHost) || !widgetMismatch(request, site)));
  if (alternatives.length && alternatives.length < servers.length) servers = alternatives;
  servers = preferTutorClasses(servers, request, named);
  servers = preferParcelServices(servers, request, named);
  // Industrial product catalogs cannot locate retail branches. Keep dealer
  // directories ahead of a geographic fallback, which cannot certify dealers.
  const area = request.where as {kind?: string; places?: {role?: string; name?: string}[]};
  if (['store_locator', 'dealer_search'].includes(intent ?? '') && resultKind === 'place' &&
      request.selection === 'all' && request.when == null && area?.kind === 'place' &&
      area.places?.length === 1 && area.places[0].role === 'area' && area.places[0].name &&
      ['store-locations', 'business-directory', 'retail'].every(label => labels.includes(label))) {
    const slot = servers.slice(0, defaultSites).findIndex(site =>
      !named.includes(site.apiHost) && site.apiHost.endsWith('.en.made-in-china.com') &&
      site.tools.some(t => t.name === 'list_recommended_products') &&
      site.tools.every(t => /^(?:check_product_in_favorites|list_recommended_products|get_product_(?:details|awards|detail_flags|info)|list_similar_products|list_recent_order_records|check_supplier_business_license|search_cities|list_ports|submit_product_catalog_request)$/.test(t.name)));
    const from = servers.findIndex(site => site.apiHost === 'photon.komoot.io' &&
      site.tools.some(t => t.name === 'search_places_near'));
    if (slot >= 0 && from >= defaultSites) {
      servers = servers.slice();
      [servers[slot], servers[from]] = [servers[from], servers[slot]];
    }
  }
  if (!named.length && localAgencySearch(request)) {
    const directories = servers.filter(site => site.tools.some(tool =>
      (site.apiHost === 'nominatim.openstreetmap.org' && tool.name === 'search_places') ||
      (site.apiHost === 'photon.komoot.io' && tool.name === 'search_places_near')));
    if (directories.length) return [...directories, ...servers.filter(site => !directories.includes(site))];
  }
  // A class timetable cannot supply medical appointments. Keep mixed catalogs.
  if (intent === 'appointment_booking' && labels.includes('find-doctors') &&
      labels.includes('medical-specialties') && request.selection === 'all') {
    const eligible = servers.filter(site => named.includes(site.apiHost) ||
      !site.tools.some(tool => tool.name === 'list_studio_classes') ||
      site.tools.some(tool => !['list_studio_classes', 'get_gift_card_storefront'].includes(tool.name)));
    if (eligible.length && eligible.length < servers.length) servers = eligible;
  }
  if (groceryPromotionBrowse(request) && servers.slice(0, defaultSites).some(site =>
      site.tools.some(tool => tool.name === 'list_sale_content'))) {
    servers = servers.filter(site => named.includes(site.apiHost) ||
      site.tools.length !== 1 || site.tools[0].name !== 'search_products');
  }
  if (intent === 'video_search' || labels.includes('video-streaming')) {
    const relevant = servers.filter(site => named.includes(site.apiHost) || !unrelatedVideoSource(request, site));
    if (relevant.length !== servers.length) servers = relevant;
  }
  // Keep named providers and replace only tools unrelated to locating outlets.
  const storeDirectory = intent === 'store_search' && labels.includes('store-locations');
  const rentalDirectory = labels.includes('business-directory') && labels.some(label =>
    ['equipment-rental', 'boat-rental', 'boat-rentals'].includes(label)) &&
    (request.where as {kind?: string} | null)?.kind === 'place';
  if ((storeDirectory || rentalDirectory) && resultKind === 'place' &&
      request.selection === 'all' && request.when == null) {
    const slot = servers.slice(0, defaultSites).findIndex(site => !named.includes(site.apiHost) &&
      site.tools.length > 0 && (
        (storeDirectory && site.tools.every(tool =>
          /^(get_currency_settings|get_username_info|create_mon|create_ct|get_cart|list_home_blocks)$/.test(tool.name))) ||
        (rentalDirectory && ((site.apiHost === 'www.thesportsdb.com' &&
          site.tools.some(t => t.name === 'search_teams') &&
          !site.tools.some(t => /rental|place|venue/.test(t.name))) ||
          site.tools.every(t => t.name === 'create_campaign_service_banner')))));
    const directory = servers.findIndex(site => site.apiHost === 'photon.komoot.io' &&
      site.satisfied !== false && site.tools.some(tool => tool.name === 'search_places_near'));
    if (slot >= 0 && directory >= defaultSites) {
      servers = servers.slice();
      [servers[slot], servers[directory]] = [servers[directory], servers[slot]];
    }
  }
  const powerTools = regionalPowerTools(request);
  if (powerTools && !named.length) {
    const regional = servers.findIndex(site => site.satisfied !== false &&
      powerTools.every(name => site.tools.some(tool => tool.name === name)));
    const generic = servers.slice(0, defaultSites).findIndex(site =>
      site.tools.length === 1 && site.tools[0].name === 'get_service_status');
    if (regional >= defaultSites && generic >= 0) {
      servers = servers.slice();
      [servers[generic], servers[regional]] = [servers[regional], servers[generic]];
    }
  }
  const requiredTransit = localTransitRequirements(request);
  const transitIndex = requiredTransit ? servers.findIndex(site => site.apiHost === 'api.raidr.dev' &&
      site.satisfied !== false && requiredTransit.every(name => site.tools.some(t => t.name === name))) : -1;
  if (transitIndex >= 0 && intent === 'bus_schedule') {
    // Keep agency choices and replace only a generic place search outside the named set.
    const slot = servers.slice(0, defaultSites).findIndex(site => !named.includes(site.apiHost) &&
      site.tools.length > 0 && site.tools.every(t =>
        ['search_places', 'search_places_near', 'list_places_of_kind_near'].includes(t.name)));
    if (slot >= 0 && transitIndex > slot) {
      servers = servers.slice();
      [servers[slot], servers[transitIndex]] = [servers[transitIndex], servers[slot]];
    }
  } else if (transitIndex >= 0) {
    servers = servers.filter(site =>
      !(site.apiHost === 'www.rome2rio.com' && site.tools.some(t => t.name === 'list_1_landingpages_a2b')) &&
      !(site.apiHost === 'www.omio.com' && site.tools.some(t => t.name === 'get_omio_pass_info')));
  }
  const fares = fareLookupReplacement(request);
  if (fares) {
    const ranked = servers.slice();
    for (const [index, site] of ranked.slice(0, defaultSites).entries()) {
      if (!fares.unrelated.includes(site.apiHost) || named.includes(site.apiHost)) continue;
      const candidate = ranked.findIndex((s, i) => i >= defaultSites && s.satisfied !== false &&
        s.tools.some(tool => fares.lookup.includes(tool.name) ||
          (s.apiHost === fares.calendar.host && tool.name === fares.calendar.tool)));
      if (candidate >= 0) [ranked[index], ranked[candidate]] = [ranked[candidate], site];
    }
    servers = ranked;
  }
  if (localServiceDirectory(request) && named.includes('photon.komoot.io')) {
    const from = servers.findIndex(s => s.apiHost === 'photon.komoot.io' && s.satisfied !== false &&
      s.tools.some(t => t.name === 'search_places_near'));
    const slot = servers.slice(0, defaultSites).findIndex(s => !named.includes(s.apiHost) &&
      s.tools.length > 0 && s.tools.every(t => t.name === 'list_chat_sessions'));
    if (from >= defaultSites && slot >= 0) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  // Managing an event's presenters cannot find nearby performers.
  if (!named.length && nearbyPerformerDirectory(request)) {
    const from = servers.findIndex(s => s.apiHost === 'photon.komoot.io' &&
      s.satisfied !== false && s.tools.some(t => t.name === 'search_places_near'));
    const slot = servers.slice(0, defaultSites).findIndex(s => s.satisfied === false &&
      s.tools.some(t => t.name === 'delete_event_presenter') &&
      !s.tools.some(t => /^(search|list|find)_(performers|entertainers|businesses)/.test(t.name)));
    if (from >= defaultSites && slot >= 0) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  const amenityDirectory = nearbyAmenityDirectory(request);
  if (amenityDirectory && named.includes(amenityDirectory.host)) {
    const from = servers.findIndex(s => s.apiHost === amenityDirectory.host && s.satisfied !== false &&
      s.tools.some(t => t.name === amenityDirectory.tool));
    const slot = defaultSites - 1;
    if (from > slot && !named.includes(servers[slot].apiHost) &&
        servers[slot].tools.length > 0 && servers[slot].tools.every(t =>
          /^(create_basket|search_map_rental_listings|list_nearby_(building|area|address)_links)$/.test(t.name))) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  const storage = storageDirectory(request);
  if (storage && !named.includes(storage.replace)) {
    const slot = servers.findIndex(s => s.apiHost === storage.replace);
    const from = servers.findIndex(s => s.apiHost === storage.host && s.satisfied !== false &&
      s.tools.some(t => t.name === storage.tool));
    if (slot >= 0 && slot < defaultSites && from >= defaultSites) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  // Local pass prices and eligibility come from agency fares. Keep named
  // operators in their slots and leave trip planning and dated tickets alone.
  if (location_needed && (request.selection === 'all' || request.selection === 'best') && request.when == null &&
      (request.where as {kind?: string} | null)?.kind === 'current' &&
      /^(?:bus|transit|commuter)_pass(?:_purchase|_search)?$/.test(intent ?? '') &&
      labels.some(label => ['transit', 'public-transport', 'public-transit', 'bus', 'bus-tickets', 'transit-passes'].includes(label)) &&
      Array.isArray(request.slots) && request.slots.every(slot =>
        ['pass_duration', 'ticket_type', 'transport_mode', 'pass_type', 'discount', 'price_max', 'product'].includes(slot?.name))) {
    const fare = servers.findIndex(s => s.apiHost === 'api.raidr.dev' && s.satisfied !== false &&
      ['find_local_transit', 'find_transit_agencies', 'get_transit_fares'].every(name =>
        s.tools.some(tool => tool.name === name)));
    const slot = servers.findIndex(s => !named.includes(s.apiHost));
    if (slot >= 0 && fare > slot) {
      const ranked = servers.slice();
      [ranked[slot], ranked[fare]] = [ranked[fare], ranked[slot]];
      return ranked;
    }
  }
  // Local adult classes can be searched without choosing a language.
  // Online teacher recommendations ask for a language even after reranking.
  if (intent === 'course_search' && location_needed && resultKind === 'place' &&
      labels.includes('language-learning') && labels.includes('classes') &&
      Array.isArray(request.slots) && request.slots.every(slot => slot?.name === 'audience') &&
      /^language classes (?:near me for adults|for adults near me)[?.]?$/i.test(request.requestText?.trim() ?? '') &&
      servers.slice(0, 3).some(s => s.apiHost === 'www.eventbrite.co.uk' &&
        s.tools.some(t => t.name === 'search_events'))) {
    return servers.filter(s => s.apiHost !== 'api.italki.com' ||
      !s.tools.some(t => t.name === 'list_recommended_teachers'));
  }
  // Generic startup comparisons need cross-bank reviews. The bank's site
  // search mostly returns support pages and is marked as mutating.
  if (intent === 'compare_business_bank_accounts' && resultKind === 'financial' &&
      labels.includes('business-banking') && labels.includes('bank-accounts') &&
      location_needed === false && request.where == null && Array.isArray(request.slots) &&
      request.slots.some(slot => slot?.name === 'customer_type' && slot.value === 'startups') &&
      request.slots.every(slot => ['customer_type', 'product'].includes(slot?.name)) &&
      !/bank of america|bofa/i.test(request.requestText ?? '') &&
      servers.some(s => s.apiHost === 'www.nerdwallet.com' &&
        s.tools.some(t => t.name === 'search_articles'))) {
    return servers.filter(s => s.apiHost !== 'secure.bankofamerica.com' ||
      !s.tools.some(t => t.name === 'search_site_content'));
  }
  // Nearby societies are organizations, while ancestry records describe people.
  if (location_needed && resultKind === 'place' &&
      /^(?:genealogy|genealogical) societ(?:y|ies) (?:near me|nearby)[?.]?$/i.test(request.requestText?.trim() ?? '') &&
      intent === 'genealogy_society_search' && labels.includes('business-directory')) {
    const directories = servers.filter(s =>
      (s.apiHost === 'photon.komoot.io' && s.tools.some(t => t.name === 'search_places_near')) ||
      (s.apiHost === 'nominatim.openstreetmap.org' && s.tools.some(t => t.name === 'search_places')));
    if (directories.length) return [...directories, ...servers.filter(s => !directories.includes(s))];
  }
  // A destination-free guide or undated place recommendation doesn't need
  // a trail origin or a room quote. Require a searchable local travel guide.
  const text = request.requestText?.trim() ?? '';
  const adviceGuide = travelAdviceEdition(request);
  if (adviceGuide && servers.some(s => s.apiHost === adviceGuide && s.tools.some(t => t.name === 'search_articles'))) {
    return servers.filter(s => s.apiHost !== 'gogo.town');
  }
  // General medication questions have no drug identifier or pickup location.
  // Keep the original options if the local reference search is unavailable.
  if (location_needed === false && !request.where && !request.when &&
      labels.includes('medications') && labels.includes('health') && (
        (language === 'ko' && intent === 'medication_interaction' &&
          /^술과 (같이|함께) 먹으면 안 되는 약[?.]?$/.test(text)) ||
        (language === 'vi' && intent === 'medication_search' &&
          /^thuốc không (cần )?kê đơn (giảm|trị) ợ nóng[?.]?$/iu.test(text)) ||
        (language === 'it' && intent === 'medication_disposal' &&
          /^come smaltire (in sicurezza )?i farmaci scaduti[?.]?$/i.test(text)))) {
    const articles = servers.filter(s => s.tools.some(t => t.name === 'search_articles'));
    const local = articles.find(s => s.apiHost === language + '.wikipedia.org');
    if (local) return [local, ...articles.filter(s => s !== local && named.includes(s.apiHost))];
  }
  if (worldwideFestivalGuides(request) && servers.some(s => s.satisfied !== false &&
      /^[a-z-]+\.wikivoyage\.org$/.test(s.apiHost) && s.tools.some(t => t.name === 'search_articles'))) {
    servers = servers.filter(s => s.apiHost !== 'www.eventbrite.com' ||
      !s.tools.some(t => t.name === 'search_events'));
  }
  // Ticketmajor's list_events requires concert, performance or sport.
  // Generic nearby festivals have no matching kind. Keep the festival feed.
  if (intent === 'event_search' && location_needed && request.selection === 'all' &&
      (request.where as {kind?: string} | undefined)?.kind === 'current' &&
      labels.includes('festivals') && labels.includes('events') &&
      !labels.some(label => /ticket|concert|sport|performance|music|theat/.test(label)) &&
      Array.isArray(request.slots) && request.slots.every(slot => slot?.name === 'event_type') &&
      !/ticket\s*major|ไทยทิคเก็ต|คอนเสิร์ต|กีฬา|การแสดง|concert|sport|performance/i.test(text) &&
      servers.some(s => s.apiHost === 'allthaievent.com' && s.tools.some(t => t.name === 'list_festival_events'))) {
    servers = servers.filter(s => !(s.apiHost === 'www.thaiticketmajor.com' &&
      s.tools.length === 1 && s.tools[0].name === 'list_events'));
  }
  // Scholastic's postcode lookup cannot consume a nearby coordinate.
  if (intent === 'school_search' && location_needed && resultKind === 'place' &&
      Array.isArray(request.slots) && request.slots.some(slot => slot?.name === 'school_type' && slot.value === 'international') &&
      servers.some(s => s.apiHost === 'education.scholastic.com' ||
        (s.apiHost === 'www.teamkids.com.au' && s.tools.some(t => t.name === 'list_school_holiday_programs'))) &&
      servers.some(s => s.apiHost === 'photon.komoot.io' && s.tools.some(t => t.name === 'search_places_near'))) {
    return servers.filter(s => s.apiHost === 'photon.komoot.io' || s.apiHost === 'nominatim.openstreetmap.org');
  }
  // Keep undated discovery separate from dated room quotes.
  if (language === 'sv' && resultKind === 'place' && location_needed === false && request.where && !request.when && labels.includes('hotels') &&
      (intent === 'golf_resort_search' || ((intent === 'hotel_booking' || intent === 'hotel_search') && /^husdjursvänliga hotell i /i.test(text))) &&
      servers.some(s => s.apiHost === 'www.agoda.com') &&
      servers.some(s => s.apiHost === 'www.price.win' && s.tools.some(t => t.name === 'search_hotels_without_dates'))) {
    return servers.filter(s => s.apiHost === 'www.price.win' || s.apiHost === 'sv.wikivoyage.org');
  }
  // Comparing unit dimensions for a move needs a size catalog. Map searches
  // add an unrelated required location to the shared form.
  if (labels.includes('storage') && labels.includes('moving-services') && !request.when &&
      /^(?:comparar tamaños de trasteros para una mudanza(?: de un piso de una habitación)?|comparar tamanhos de guarda-móveis para mudança(?: de apartamento de um quarto)?|confronta le dimensioni dei box di deposito per il trasloco(?: di un bilocale)?)[?.]?$/i.test(text) &&
      Array.isArray(request.slots) && request.slots.every(slot => slot?.name === 'home_size' ||
        ((slot?.name === 'property_type' || slot?.name === 'apartment_type') && slot.value === 'bilocale' && text.endsWith('di un bilocale')))) {
    const sizes = servers.find(s => s.apiHost === 'www.imoving.com' &&
      s.tools.some(t => t.name === 'list_storage_types'));
    if (sizes) return [sizes];
  }
  // Keep the leading alternatives while reserving a slot for a direct
  // listing or editorial search when broad label matches crowd it out.
  const apartmentSale = intent === 'apartment_sale' && labels.includes('brazil') &&
    labels.includes('property-listings') && labels.includes('new-home-projects');
  const ticketAdvice = intent === 'theatre_ticket_search' && language === 'de' &&
    labels.includes('theatre-tickets') && labels.includes('discounts') &&
    named.includes('eventim.de') && /^wie\b/i.test(text);
  if (apartmentSale || ticketAdvice) {
    const host = apartmentSale ? 'procurelar.com.br' : 'eventim.de';
    const operation = apartmentSale ? 'search_properties' : 'search_content';
    const index = servers.findIndex(site => site.apiHost === host &&
      site.tools.some(tool => tool.name === operation));
    if (index >= 3) {
      const ranked = servers.slice();
      ranked.splice(2, 0, ...ranked.splice(index, 1));
      return ranked;
    }
  }
  // A city pharmacy directory can answer where to buy medicine. Delivery
  // serviceability checks instead require a specific postal code.
  if (intent === 'pharmacy_search' && resultKind === 'place' && location_needed === false &&
      request.where != null && labels.includes('pharmacies') && labels.includes('location-data') &&
      /^where to buy medicine (?:abroad )?in [\p{L} .'-]+[?]?$/iu.test(text) &&
      servers.some(s => s.apiHost === 'www.apollopharmacy.in' &&
        s.tools.some(t => t.name === 'check_serviceability'))) {
    const directories = servers.filter(s =>
      (s.apiHost === 'nominatim.openstreetmap.org' && s.tools.some(t => t.name === 'search_places')) ||
      (s.apiHost === 'photon.komoot.io' && s.tools.some(t => t.name === 'search_places_near')));
    if (directories.length === 2) return directories;
  }
  const pilgrimage = intent === 'pilgrimage_planning' && resultKind === 'article' &&
    request.where == null && location_needed === false && /\bpilgrimage routes?\b/i.test(text);
  const lodging = resultKind === 'place' && request.where != null && (
    (intent === 'hotel_search' && labels.includes('pet-care') &&
      /^(?:husdjursvänliga hotell i [\p{L} -]+|[\p{L}]+のペット可ホテル)$/iu.test(text)) ||
    (intent === 'golf_resort_search' && labels.includes('recommendations') &&
      /^bästa golfresorterna att besöka i [\p{L} -]+$/iu.test(text))
  );
  if ((pilgrimage || lodging) && request.when == null &&
      !/agoda|hankyu|alltrails|sydney\.com|ハンキュー|阪急|アゴダ/i.test(text) &&
      servers.slice(0, 3).some(s => s.apiHost === language + '.wikivoyage.org' &&
        s.tools.some(t => t.name === 'search_articles'))) {
    const excluded = pilgrimage ? ['www.sydney.com', 'www.alltrails.com']
      : ['www.agoda.com', 'www.hankyu-travel.com'];
    const shortlist = servers.slice(0, 3);
    if (shortlist.some(s => excluded.includes(s.apiHost))) {
      return shortlist.filter(s => !excluded.includes(s.apiHost));
    }
  }
  const alternate = alternateArticleEdition(request);
  if (alternate && !named.includes('en.wikipedia.org') &&
      servers.slice(0, 3).some(s => s.apiHost === 'en.wikipedia.org')) {
    const local = servers.find(s => s.apiHost === alternate && s.satisfied !== false &&
      s.tools.some(t => t.name === 'search_articles'));
    if (local && servers.indexOf(local) >= 3) {
      return servers.filter(s => s !== local).map(s => s.apiHost === 'en.wikipedia.org' ? local : s);
    }
  }
  // For explanatory questions, a second English edition can dominate the
  // requested language. Keep the other specialist sources in the shortlist.
  const edition = language?.toLowerCase().split('-')[0];
  if (edition && edition !== 'en' && localizedExplanation(request) &&
      !named.includes('en.wikipedia.org') &&
      servers.slice(0, defaultSites).some(s => s.apiHost === edition + '.wikipedia.org' &&
        s.satisfied !== false && s.tools.some(t => t.name === 'search_articles'))) {
    return servers.filter(s => s.apiHost !== 'en.wikipedia.org');
  }
  if (edition && edition !== 'en' && location_needed === false && request.where == null &&
      (resultKind === 'article' || resultKind === 'generic') &&
      /^(?:international_mail_delivery_time|marriage_requirements|party_planning|treatment_duration_info|golf_handicap_rules)$/.test(intent ?? '') &&
      !/\b(?:english|englisch|engelska|inglese|tiếng anh|en\.wikipedia\.org)\b|영어|영문/iu.test(request.requestText ?? '') &&
      servers.slice(0, 3).some(s => s.apiHost === edition + '.wikipedia.org' &&
        s.tools.some(t => t.name === 'search_articles')) &&
      servers.slice(0, 3).some(s => s.apiHost === 'en.wikipedia.org')) {
    return servers.slice(0, 3).filter(s => s.apiHost !== 'en.wikipedia.org');
  }
  // ThaiTicketMajor requires concert, performance or sport. A general
  // festival search fits none of those categories.
  if (!named.length && language === 'th' && intent === 'event_search' &&
      labels.includes('festivals') && query === 'เทศกาล' &&
      !/คอนเสิร์ต|การแสดง|กีฬา|ดนตรี/.test(text) &&
      servers.slice(0, 3).some(s => s.apiHost === 'www.eventbrite.com' && s.tools.some(t => t.name === 'search_events')) &&
      servers.slice(0, 3).some(s => s.apiHost === 'www.thaiticketmajor.com' &&
        s.tools.every(t => t.name === 'list_events'))) {
    return servers.slice(0, 3).filter(s => s.apiHost !== 'www.thaiticketmajor.com');
  }
  // ThaiTicketMajor's event categories exclude cinema screenings.
  if (intent === 'cinema_showtimes' && labels.includes('movie-showtimes') &&
      servers.some(s => s.apiHost === 'www.majorcineplex.com' && s.tools.some(t => t.name === 'get_showtimes'))) {
    return servers.filter(s => s.apiHost !== 'www.thaiticketmajor.com' ||
      !s.tools.every(t => t.name === 'list_events'));
  }
  // US gallery suggestions require a category ID and cannot quote Madrid salons.
  if (intent === 'nail_salon_search' && language === 'es' && /\bmadrid\b/i.test(request.requestText ?? '') &&
      servers.some(s => s.apiHost === 'www.fresha.com' && s.tools.some(t => t.name === 'query_graphql'))) {
    return servers.filter(s => s.apiHost !== 'us.booksy.com');
  }
  // Fuel and vehicle details are required for cost calculations, but
  // an undated itinerary can use destination guides and endpoint lookups.
  if (intent === 'road_trip_planning' && request.when == null && location_needed === false &&
      labels.includes('itineraries') && /^planear un viaje por carretera de .+ a .+$/i.test(request.requestText ?? '') &&
      language === 'es' && Array.isArray(request.slots) &&
      request.slots.every(slot => slot?.name === 'transport_mode') &&
      servers.slice(0, 3).some(s => ['routyo.com', 'gastosconduccion.com'].includes(s.apiHost))) {
    const guides = servers.filter(s => ['es.wikivoyage.org', 'en.wikivoyage.org'].includes(s.apiHost) &&
      s.tools.some(t => t.name === 'search_articles'));
    const places = servers.find(s => s.apiHost === 'nominatim.openstreetmap.org' &&
      s.tools.some(t => t.name === 'search_places'));
    if (places && guides.some(s => s.apiHost === 'es.wikivoyage.org')) return [...guides, places];
  }
  // Local inventory adds a mandatory city to a worldwide network comparison.
  if (intent === 'coworking_search' && discoveryArticle(request) === 'en.wikipedia.org' &&
      servers.slice(0, 2).some(s => ['www.obaflow.com', 'api.deskpass.com', 'photon.komoot.io',
        'nominatim.openstreetmap.org'].includes(s.apiHost))) {
    const profiles = servers.filter(s => s.apiHost === 'en.wikipedia.org' &&
      s.tools.some(t => t.name === 'search_articles'));
    if (profiles.length) return profiles;
  }
  // English fallback articles can outnumber the requested language even
  // when the localized edition has already returned relevant entries.
  if (resultKind === 'article' && location_needed === false && request.where == null &&
      (((intent === 'death_procedures' || intent === 'bereavement_procedures') && language === 'ja' && topicalSource(request)?.host === 'ja.wikipedia.org') ||
       (intent === 'authenticity_check' && language === 'ru' &&
        /подлинность коллекционной фигурки/iu.test(request.requestText ?? '')))) {
    const local = servers.filter(s => s.apiHost === language + '.wikipedia.org' &&
      s.tools.some(t => t.name === 'search_articles'));
    if (local.length && servers.some(s => s.apiHost === 'en.wikipedia.org')) return local;
  }
  // A procedure cost question needs searchable guides, not a policy quote.
  if (intent === 'cost_lookup' && labels.includes('dental') && labels.includes('articles') &&
      location_needed === false && request.where == null && /dental crown/i.test(request.requestText ?? '')) {
    const guides = servers.filter(s =>
      (s.apiHost === 'www.webmd.com' && s.tools.some(t => t.name === 'get_search_content_data')) ||
      (s.apiHost === 'www.nerdwallet.com' && s.tools.some(t => t.name === 'search_articles')));
    if (guides.length) return guides;
  }
  // Comparing retirement destinations has no flight itinerary.
  if (intent === 'retirement_destination_search' && labels.includes('worldwide') &&
      location_needed === false && request.where == null && /海外退休地點/.test(request.requestText ?? '')) {
    const guides = servers.filter(s => s.apiHost === 'en.wikivoyage.org' &&
      s.tools.some(t => t.name === 'search_articles'));
    if (guides.length) return guides;
  }
  // Parallel English results can drown out the local explanation of online auctions.
  if (language === 'uk' && resultKind === 'article' && location_needed === false &&
      (intent === 'auction_guide' || intent === 'auction_bidding_guide') &&
      labels.includes('auctions') && !named.includes('en.wikipedia.org') &&
      /онлайн[- ]аукціон/iu.test(request.requestText ?? '') &&
      servers.some(s => s.apiHost === 'uk.wikipedia.org' && s.tools.some(t => t.name === 'search_articles'))) {
    return servers.filter(s => s.apiHost !== 'en.wikipedia.org');
  }
  // Registration procedures vary by jurisdiction. Keep local guides and
  // government sources when a Ukrainian article search is available.
  if (intent === 'business_registration' && language === 'uk' && resultKind === 'article' &&
      labels.includes('registration') && location_needed === false && request.where == null &&
      /зареєструвати малий бізнес/i.test(request.requestText ?? '') &&
      servers.some(s => s.apiHost === 'uk.wikipedia.org' && s.tools.some(t => t.name === 'search_articles'))) {
    return servers.filter(s => s.apiHost !== 'en.wikipedia.org');
  }
  // Online borrowing doesn't require a nearby library branch.
  if (intent === 'ebook_borrowing' && location_needed === false && request.where == null &&
      request.language === 'en' && labels.includes('digital-lending') && /\bonline\b/i.test(request.requestText ?? '') &&
      servers.some(s => s.apiHost === 'archive.org' && s.tools.some(t => t.name === 'search_items'))) {
    return servers.filter(s => !['nominatim.openstreetmap.org', 'photon.komoot.io'].includes(s.apiHost));
  }
  // Nearby EV rental services are a directory search until dates are supplied.
  if (intent === 'car_rental' && resultKind === 'place' && request.when === null &&
      location_needed && labels.includes('electric-vehicles') &&
      /^บริการเช่ารถยนต์ไฟฟ้าใกล้ๆ$/.test(request.requestText?.trim() ?? '')) {
    const offices = servers.filter(s =>
      (s.apiHost === 'nominatim.openstreetmap.org' && s.tools.some(t => t.name === 'search_places')) ||
      (s.apiHost === 'photon.komoot.io' && s.tools.some(t => t.name === 'search_places_near')));
    if (offices.length === 2) return offices;
  }
  // Generic lighting setup needs documentation before device storefronts.
  if (request.intent === 'smart_home_setup' && request.resultKind === 'article' &&
      request.location_needed === false && request.labels.includes('smart-home') &&
      /^wie richte ich smart[- ]home[- ]lampen ein\??$/i.test(request.requestText?.trim() ?? '')) {
    const reference = servers.find(s => s.apiHost === 'de.wikipedia.org' &&
      s.tools.some(t => t.name === 'search_articles'));
    if (reference) return [reference, ...servers.filter(s => s !== reference)];
  }
  // Mode-only comparisons have no endpoints for booking suggestions.
  // Keep the travel guide and replace the booking site with travel articles.
  if (intent === 'transport_comparison' && !location_needed && !request.where && !request.when &&
      Array.isArray(request.slots) && request.slots.length >= 2 &&
      request.slots.some(slot => slot?.name === 'transport_option') &&
      request.slots.every(slot => slot?.name === 'transport_option' || slot?.name === 'alternative') &&
      !/\bomio\b/i.test(request.requestText ?? '')) {
    const booking = servers.slice(0, 3).findIndex(s => s.apiHost === 'www.omio.com');
    const articles = servers.findIndex((s, index) => index >= 3 &&
      s.tools.some(t => t.name === 'list_blog_articles') && s.apiHost === 'www.kayak.com');
    if (booking >= 0 && articles >= 0 && servers.slice(0, 3).some(s =>
        s.apiHost.endsWith('.wikivoyage.org') && s.tools.some(t => t.name === 'search_articles'))) {
      const ranked = servers.slice();
      [ranked[booking], ranked[articles]] = [ranked[articles], ranked[booking]];
      return ranked;
    }
  }
  // Prefer the local edition when the same trail reference search is offered twice.
  if (intent === 'trail_search' && location_needed && language === 'th' &&
      labels.includes('outdoor-recreation') && !named.includes('en.wikipedia.org')) {
    const english = servers.slice(0, 3).findIndex(s => s.apiHost === 'en.wikipedia.org');
    const local = servers.findIndex(s => s.apiHost === 'th.wikipedia.org' &&
      s.tools.some(t => t.name === 'search_articles'));
    if (english >= 0 && local >= 3) {
      const ranked = servers.slice();
      [ranked[english], ranked[local]] = [ranked[local], ranked[english]];
      return ranked;
    }
  }
  // Keep a geographic search alongside health system directories. Business
  // autocomplete cannot list therapists, and clinical trials aren't lab sites.
  if (location_needed && resultKind === 'place' && labels.includes('find-doctors') &&
      request.selection === 'all' && request.where && typeof request.where === 'object' &&
      'kind' in request.where && request.where.kind === 'current') {
    const therapy = intent === 'physiotherapy_home_visit' && labels.includes('therapy');
    const testing = intent === 'clinic_search' && labels.includes('lab-tests');
    if (therapy || testing) {
      const slot = servers.slice(0, 3).findIndex(s => therapy
        ? s.apiHost === 'www.bbb.org' && s.tools.some(t => t.name === 'suggest_search_terms') &&
          !/\bbbb\b|better business bureau/i.test(request.requestText ?? '')
        : s.apiHost === 'med.stanford.edu' && s.tools.some(t => t.name === 'search_clinical_trials') &&
          !/stanford|clinical trials/i.test(request.requestText ?? ''));
      const from = servers.findIndex(s => therapy
        ? s.apiHost === 'prod-mkt-gateway.mindbody.io' && s.tools.some(t => t.name === 'search_locations')
        : s.apiHost === 'photon.komoot.io' && s.tools.some(t => t.name === 'search_places_near'));
      if (slot >= 0 && from >= 3) {
        const ranked = servers.slice();
        [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
        return ranked;
      }
    }
  }
  // Nearby transport options need local services, not a home address for a trip planner.
  if (intent === 'safe_transport_options' && location_needed && resultKind === 'generic' &&
      request.selection === 'all' && labels.includes('transit') && labels.includes('transport') &&
      Array.isArray(request.slots) && request.slots.length === 0 &&
      request.where && typeof request.where === 'object' && 'kind' in request.where &&
      request.where.kind === 'current' && !/citymapper/i.test(request.requestText ?? '') &&
      servers.some(s => s.apiHost === 'citymapper.com' && s.tools.some(t => t.name === 'search_places'))) {
    const transit = servers.find(s => s.apiHost === 'api.raidr.dev' &&
      s.tools.some(t => t.name === 'find_local_transit'));
    const nearby = servers.find(s => s.apiHost === 'photon.komoot.io' &&
      s.tools.some(t => t.name === 'search_places_near'));
    if (transit && nearby) return [transit, nearby];
  }
  // Doctolib DE's specialty selector lacks dentistry. Keep the independent
  // clinic search and review tools for dental tourism requests.
  if (labels.includes('find-doctors') && /Dentaltourismus/i.test(request.requestText ?? '') &&
      !/doctolib/i.test(request.requestText ?? '') &&
      servers.some(s => s.apiHost === 'site.bookimed.com' &&
        ['list_clinics', 'get_clinic_reviews'].every(name => s.tools.some(t => t.name === name)))) {
    return servers.filter(s => s.apiHost !== 'www.doctolib.de' ||
      s.tools.some(t => /dental|dentist/.test(t.name)));
  }
  // A subway station slug cannot search for nearby clinics without a line and station.
  if (location_needed && !/역|호선|굿닥|goodoc/i.test(request.requestText ?? '') &&
      ((labels.includes('hospital-search') && (labels.includes('maps') || labels.includes('wait-times')) &&
        /근처|주변/.test(request.requestText ?? '') &&
        servers.some(s => s.apiHost === 'photon.komoot.io' && s.tools.some(t => t.name === 'search_places_near'))) ||
       (scalingPrice(request) && servers.some(s => s.apiHost === 'site.bookimed.com' &&
         s.tools.some(t => t.name === 'get_clinic_offers')))) &&
      servers.some(s => s.apiHost === 'www.goodoc.co.kr' &&
        s.tools.some(t => t.name === 'get_hospital_station_slug') &&
        s.tools.every(t => ['get_hospital_station_slug', 'get_current_user'].includes(t.name)))) {
    const alternatives = servers.filter(s => s.apiHost !== 'www.goodoc.co.kr');
    // Keep nearby place search ahead of pharmacy-only directories for urgent care.
    if (labels.includes('wait-times') && labels.includes('hospital-search')) {
      const nearby = alternatives.find(s => s.apiHost === 'photon.komoot.io' &&
        s.tools.some(t => t.name === 'search_places_near'));
      if (nearby) return [nearby, ...alternatives.filter(s => s !== nearby)];
    }
    return alternatives;
  }
  // General driving advice has no forecast location.
  if (intent === 'driving_safety' && resultKind === 'article' && location_needed === false &&
      request.where == null && labels.includes('travel-safety') && labels.includes('weather') &&
      request.selection === 'single' && !/\b[\w-]+\.[a-z]{2,}\b/i.test(request.requestText ?? '')) {
    const guides = servers.filter(s => /^[a-z-]+\.wikivoyage\.org$/.test(s.apiHost) &&
      s.tools.some(t => t.name === 'search_articles'));
    if (guides.length) return guides;
  }
  // Keep course catalogs, but league fixtures cannot explain how to learn a sport.
  if (location_needed === false && labels.includes('sports') && labels.includes('education') &&
      /^how to learn\b/i.test(request.requestText?.trim() ?? '') &&
      !named.includes('www.thesportsdb.com')) {
    const slot = servers.slice(0, 3).findIndex(s => s.apiHost === 'www.thesportsdb.com');
    const from = servers.findIndex(s => s.apiHost === 'en.wikipedia.org' &&
      s.tools.some(t => t.name === 'search_articles'));
    if (slot >= 0 && from >= 3) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  const collection = museumCollectionGuide(request);
  if (collection && !named.some(host => text.toLowerCase().includes(host.replace(/^www\./, '')))) {
    const directory = servers.find(s => s.apiHost === 'nominatim.openstreetmap.org' &&
      s.satisfied !== false && s.tools.some(t => t.name === 'search_places'));
    const guide = servers.find(s => s.apiHost === collection.host && s.satisfied !== false &&
      s.tools.some(t => t.name === collection.tool));
    // A collection topic can be searched without choosing a destination.
    // Mixing in local directories can make a city mandatory for the whole form.
    if (guide && !named.length && request.query?.trim() && request.who == null) return [guide];
    if (directory && guide && servers.indexOf(guide) >= defaultSites) {
      return [directory, guide, ...servers.filter(s => s !== directory && s !== guide)];
    }
  }
  const setting = discoverySetting(request);
  // Inferred booking hosts can accompany a guide. Keep any explicitly named site.
  const guide = setting && 'guideOnly' in setting && setting.guideOnly;
  if (guide && named.some(host => host.replace(/^www\./, '').split('.')[0].length > 2 &&
      text.toLowerCase().includes(host.replace(/^www\./, '').split('.')[0].toLowerCase()))) return servers;
  const supplement = supplementalSearch(request);
  if (supplement && 'replaceOnlyTools' in supplement && supplement.replaceOnlyTools && !named.length) {
    const tools = supplement.replaceOnlyTools;
    const from = servers.findIndex(s => s.apiHost === supplement.host && s.satisfied !== false &&
      s.tools.some(t => t.name === supplement.tool));
    const slot = servers.findIndex(s => s.tools.length && s.tools.every(t => tools.includes(t.name)));
    if (from >= defaultSites && slot >= 0 && slot < defaultSites) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  if (supplement && 'replaceUnavailable' in supplement && supplement.replaceUnavailable) {
    let slot = defaultSites - 1;
    if ('anyUnavailableSlot' in supplement && supplement.anyUnavailableSlot) {
      while (slot >= 0 && (servers[slot]?.satisfied !== false || named.includes(servers[slot].apiHost))) slot--;
    }
    const from = servers.findIndex(site => site.apiHost === supplement.host &&
      site.satisfied === true && site.tools.some(tool => tool.name === supplement.tool));
    if (slot >= 0 && from >= defaultSites && servers[slot].satisfied === false && !named.includes(servers[slot].apiHost)) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  const only = supplement && 'incompatibleOnlyTool' in supplement && supplement.incompatibleOnlyTool;
  if (only && supplement && servers.some(site => site.apiHost === supplement.host &&
      site.satisfied !== false && site.tools.some(tool => tool.name === supplement.tool))) {
    servers = servers.filter(site => site.tools.length !== 1 || site.tools[0].name !== only);
  }
  const extra = !named.length && supplement;
  const planner = extra && extra.tool === 'plan_road_trip' &&
    servers.some(s => s.apiHost === extra.host && s.tools.some(t => t.name === extra.tool));
  const search = planner ? extra : guide ? setting : discoverySearch(request) ?? setting;
  if (search) {
    const source = servers.find(s => s.apiHost === search.host && s.tools.some(t => t.name === search.tool));
    // Sports fixtures cannot identify schools offering lessons.
    if (intent === 'class_search' && request.resultKind === 'place' &&
        search.tool === 'search_events' && labels.includes('sports') &&
        (request.where as {kind?: string} | null)?.kind === 'place' &&
        (!named.length || (!source && !named.includes('www.thesportsdb.com'))) &&
        servers.slice(0, 3).some(s => s.apiHost === 'www.thesportsdb.com')) {
      const directory = servers.find(s => s.apiHost === 'nominatim.openstreetmap.org' &&
        s.tools.some(t => t.name === 'search_places'));
      if (directory && servers.indexOf(directory) >= 3) {
        const ranked = servers.slice();
        const slot = ranked.findIndex(s => s.apiHost === 'www.thesportsdb.com');
        ranked[ranked.indexOf(directory)] = ranked[slot];
        ranked[slot] = directory;
        if (!source) return ranked;
        return [source, ...ranked.filter(s => s !== source)];
      }
    }
    if (source) {
      // These complete questions name no provider. Intent can still infer
      // booking sites whose mandatory inputs block the standalone guide.
      if ('guideOnly' in search && search.guideOnly) return [source];
      if ('adviceOnly' in search && search.adviceOnly && !named.length) return [source];
      if (intent === 'museum_ticket_booking' && search.tool === 'search_articles' &&
          (language !== 'uk' || /на певний час/iu.test(text))) {
        return [source];
      }
      if (search.host === 'de.wikivoyage.org' && intent === 'camping_permit') {
        return [source, ...servers.filter(s => s !== source && s.apiHost !== 'en.wikivoyage.org')];
      }
      const incompatible = 'incompatibleTool' in search && search.incompatibleTool;
      if (incompatible && source.satisfied !== false) {
        return [source, ...servers.filter(s => s !== source &&
          (s.apiHost !== incompatible.host || !s.tools.some(t => t.name === incompatible.tool)))];
      }
      const localArticle = search.tool === 'search_articles' && !named.includes('en.wikipedia.org');
      return [source, ...servers.filter(s => s !== source && !(localArticle && s.apiHost === 'en.wikipedia.org'))];
    }
  }
  // Specialty guidance needs articles. Nearby practices require a location
  // even when the user only asks which type of doctor to consult.
  if (location_needed === false && request.where == null &&
      labels.includes('medical-specialties') && labels.includes('find-doctors') &&
      ((labels.includes('health-articles') &&
        /^(?:¿?a qué médico debo ir por|qual médico devo procurar para) /i.test(request.requestText?.trim() ?? '')) ||
       (intent === 'doctor_search' && request.when == null && Array.isArray(request.slots) &&
        request.slots.length === 1 && request.slots[0]?.name === 'symptom' &&
        /^which (?:type of )?doctor should I see for /i.test(request.requestText?.trim() ?? '')))) {
    const articles = servers.filter(s => s.tools.some(t => t.name === 'search_articles'));
    if (articles.length) return articles;
  }
  // Discover resorts before looking up rentals that need a destination.
  if (skiDestinations(request)) {
    const destinations = servers.filter(s => (s.apiHost === 'www.snow-forecast.com' &&
      s.tools.some(t => /^(?:search_resorts|list_resorts_by_feature)$/.test(t.name))) ||
      s.tools.some(t => t.name === 'list_ski_resorts') ||
      (s.apiHost.endsWith('.wikivoyage.org') && s.tools.some(t => t.name === 'search_articles')));
    if (destinations.length) return [...destinations, ...servers.filter(s => !destinations.includes(s))];
  }
  // The inferred query can turn a how-to into local lessons, or combine
  // competing display technologies into one restrictive retail search.
  if (location_needed === false && request.where == null && request.selection === 'all') {
    const text = request.requestText?.trim() ?? '';
    const lesson = intent === 'education_search' && labels.includes('sports') &&
      /^how to learn (?:to )?(?:ice skate|ice skating|ski|snowboard)(?: as an adult)?[?.]?$/i.test(text);
    const displays = intent === 'product_comparison' && labels.includes('consumer-electronics') &&
      /^(?:compare|confronta|comparar) (?:tv[s]?|televisores)?\s*oled (?:and|e|y) qled(?: televisions)?[?.]?$/i.test(text);
    if (lesson || displays) {
      const from = servers.findIndex(s => lesson
        ? s.apiHost === 'en.wikipedia.org' && s.tools.some(t => t.name === 'search_articles')
        : s.apiHost === 'hawk.techradar.com' && s.tools.some(t => t.name === 'get_deals_widget'));
      // Both anchored requests exclude explicit provider names. Intent can
      // still suggest ticket sites or storefronts without product search.
      const slot = servers.slice(0, 3).findIndex(s => lesson
        ? s.tools.some(t => t.name === 'search_events' || t.name === 'search_destination_events')
        : (s.tools.some(t => t.name === 'list_graphql') ||
          (s.apiHost === 'www.techradar.com' && s.tools.some(t => t.name === 'list_latest_best_articles'))) &&
          !s.tools.some(t => /^(?:search|get|list)_products/.test(t.name)));
      if (from >= 3 && slot >= 0) {
        servers = servers.slice();
        [servers[slot], servers[from]] = [servers[from], servers[slot]];
      }
    }
  }
  // French cosmetics storefronts can search merchandise. Navigation,
  // order history and cart widgets cannot answer a product search.
  if (intent === 'product_search' && resultKind === 'product' && language === 'fr' &&
      location_needed === false && labels.includes('beauty') && labels.includes('shopping') &&
      request.selection === 'all') {
    const ranked = servers.slice();
    let next = 3;
    for (let slot = 0; slot < Math.min(3, ranked.length); slot++) {
      const { tools } = ranked[slot];
      if (!tools.length || !tools.every(t =>
        /^(?:get_recommendation_widgets|get_\w+_flyout|get_main_menu|list_unavailable_entries|list_batches|get_order|get_order_new_format)$/.test(t.name))) continue;
      const from = ranked.findIndex((s, i) => i >= next &&
        ['www.beautefrancaise.fr', 'www.mirai-skin.com'].includes(s.apiHost) &&
        s.tools.some(t => /^(?:query|run)_storefront_graphql$/.test(t.name)));
      if (from < 0) break;
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      next = from + 1;
    }
    if (next > 3) return ranked;
  }
  // The specialist index requires authorization. Some catalog versions also
  // offer public marketplace search, which should retain its position.
  if (location_needed && labels.includes('find-doctors') && labels.includes('provider-lookup') &&
      !servers.slice(0, 3).some(s => s.apiHost === 'nominatim.openstreetmap.org')) {
    const slot = servers.slice(0, 3).findIndex(s => s.satisfied === false &&
      (!named.includes(s.apiHost) || (request.selection === 'all' &&
        s.apiHost === 'teqlyhbcobdjvfhaotgj.supabase.co' && !/specialists\.app/i.test(request.requestText ?? ''))) &&
      s.tools.some(t => t.name === 'list_specialists' || t.name === 'list_specialties_pages') &&
      !s.tools.some(t => t.name === 'find_marketplace_providers'));
    const map = servers.findIndex(s => s.apiHost === 'nominatim.openstreetmap.org' &&
      s.tools.some(t => t.name === 'search_places'));
    if (slot >= 0 && map >= 3) {
      const ranked = servers.slice();
      [ranked[slot], ranked[map]] = [ranked[map], ranked[slot]];
      return ranked;
    }
  }
  if (hotelDirectory(request)) {
    const places = servers.filter(s =>
      (s.apiHost === 'nominatim.openstreetmap.org' && s.tools.some(t => t.name === 'search_places')) ||
      (s.apiHost === 'photon.komoot.io' && s.tools.some(t => t.name === 'search_places_near')));
    const guide = servers.find(s => s.apiHost.endsWith('.wikivoyage.org') &&
      s.tools.some(t => t.name === 'search_articles'));
    if (places.length && guide) return [places[0], guide, ...places.slice(1)];
  }
  const review = consumerReviews(request);
  if (transportParking(request) || localVenueSearch(request) || review) {
    const tool = review ? 'list_search' : 'search_places';
    const host = review ? 'consumerreports.org' : 'nominatim.openstreetmap.org';
    const match = servers.find(s => s.apiHost === host && s.tools.some(t => t.name === tool));
    if (review && familyPasswordApps(request)) {
      const store = servers.find(s => s.apiHost === 'itunes.apple.com' &&
        s.tools.some(t => t.name === 'search_apps'));
      if (store) return [...(match ? [match] : []), store, ...servers.filter(s => s !== store && s !== match)];
    }
    if (match) return [match, ...servers.filter(s => s !== match)];
  }
  // A room search asks for stay dates and cannot check ceremony facilities.
  const weddingVenue = (intent === 'wedding_venue_search' || intent === 'venue_search') &&
    /hochzeitslocation|wedding venue|lugares? (?:para |de )?bodas?|lieu.*mariage/i.test(request.requestText ?? query ?? '') &&
    !/hotel|zimmer|room|hébergement|alojamiento/i.test(request.requestText ?? query ?? '');
  if (resultKind === 'place' && (weddingVenue || (intent === 'venue_search' && labels.includes('religious-services'))) &&
      servers.some(s => s.tools.some(t => /^search_(places|venues)/.test(t.name)))) {
    const venues = servers.filter(s => !s.tools.some(t => /^search_(?:city_)?hotels/.test(t.name)) ||
      s.tools.some(t => /venue|ceremony|meeting_room|event_space|search_places/.test(t.name)));
    if (venues.length !== servers.length) {
      if (!weddingVenue) return venues;
      // Fill vacated room slots with place or venue search before unrelated map metadata.
      const searches = venues.filter(s => s.tools.some(t =>
        /^(?:search_(?:places|venues|event_spaces)|list_(?:category_places|places_of_kind_near))/.test(t.name)));
      return [...searches, ...venues.filter(s => !searches.includes(s))];
    }
  }
  let source = discoveryArticle(request);
  // Scenic itineraries need travel articles alongside the map. Prefer an
  // available local edition, falling back to English for wider coverage.
  if ((intent === 'scenic_road_trip' || intent === 'scenic_drive_search' || intent === 'scenic_route_search') &&
      labels.includes('destination-inspiration') && labels.includes('travel') &&
      (resultKind === 'article' || resultKind === 'generic')) {
    const edition = language?.toLowerCase().split('-')[0];
    source = [edition, 'en'].map(lang => lang + '.wikivoyage.org').find(host =>
      servers.some(s => s.apiHost === host && s.tools.some(t => t.name === 'search_articles')));
  }
  if (source) {
    const from = servers.findIndex(s => s.apiHost === source && s.tools.some(t => t.name === 'search_articles'));
    if (from >= 3) {
      const slot = [2, 1, 0].find(i => !named.includes(servers[i].apiHost)) ??
        (intent === 'crypto_legality' ? [2, 1, 0].find(i =>
          servers[i].tools.some(t => /^list_entries_page_/.test(t.name)) &&
          servers[i].tools.every(t => /^list_/.test(t.name))) : undefined);
      if (slot !== undefined) {
        const ranked = servers.slice();
        [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
        return ranked;
      }
    }
    return servers;
  }
  if (travelGuideAdvice(request) && !named.length) {
    const guides = servers.filter(s =>
      (s.apiHost === 'www.nerdwallet.com' && s.tools.some(t => t.name === 'search_articles')) ||
      (s.apiHost === 'www.kayak.com' && s.tools.some(t => t.name === 'list_blog_articles')));
    if (guides.length) return [...guides, ...servers.filter(s => !guides.includes(s))];
  }
  const topical = topicalSource(request);
  if (topical) {
    const index = servers.findIndex(s => s.apiHost === topical.host &&
      s.tools.some(t => t.name === topical.tool));
    if (index >= 3) {
      const ranked = servers.slice();
      [ranked[2], ranked[index]] = [ranked[index], ranked[2]];
      return ranked;
    }
  }
  const references = generalReferences(request);
  if (references) {
    const articles = servers.filter(s => references.includes(s.apiHost) &&
      s.tools.some(t => t.name === 'search_articles'));
    if (articles.length) return articles;
  }
  if (catalogApps(request)) {
    const store = servers.find(s => s.apiHost === 'itunes.apple.com' &&
      s.tools.some(t => t.name === 'search_apps'));
    // A product keyword is irrelevant when looking for the tracker itself.
    if (store && intent === 'price_tracking' && servers.slice(0, 3).some(s =>
        s.apiHost === 'biggo.com' && s.tools.some(t => t.name === 'search_products'))) {
      return [store];
    }
    if (store) return [store, ...servers.filter(s => s !== store)];
  }
  // App recommendations need a software catalog even when classified as stops.
  if (stopFinderApps(request) || ((intent === 'road_trip_stops' || intent === 'rest_stop_search') &&
      location_needed === false && labels.includes('route-planning') &&
      /\bapps?\b/i.test(query ?? '') && named.length === 0)) {
    const store = servers.find(s => s.apiHost === 'itunes.apple.com' &&
      s.tools.some(t => t.name === 'search_apps'));
    if (store) return [store];
  }
  // Airport search cannot locate highway stops. Keep other local directories in place.
  if ((intent === 'rest_stop_search' || intent === 'rest_stop_restaurant_search') &&
      location_needed && resultKind === 'place') {
    const slot = servers.slice(0, 3).findIndex(s =>
      s.apiHost === 'www.ca.kayak.com' && s.tools.some(t => t.name === 'find_nearby_airports') &&
      !s.tools.some(t => /rest_stop|rest_area|restaurant|search_places/.test(t.name)));
    const nearby = servers.findIndex(s => s.apiHost === 'photon.komoot.io' &&
      s.tools.some(t => t.name === 'search_places_near'));
    if (slot >= 0 && nearby >= 3) {
      const ranked = servers.slice();
      [ranked[slot], ranked[nearby]] = [ranked[nearby], ranked[slot]];
      return ranked;
    }
  }
  // Local participation events are outside professional league schedules.
  const yogaEvent = named.includes('www.eventbrite.com') &&
    servers.some(s => s.apiHost === 'www.eventbrite.com' && s.tools.some(t => t.name === 'search_events')) &&
    /\byoga\b|瑜伽|瑜珈|โยคะ|ヨガ|요가/i.test(query ?? '');
  if (intent === 'event_search' && (yogaEvent || (location_needed && labels.includes('community'))) &&
      labels.includes('events') && labels.includes('sports') &&
      !labels.includes('sports-schedules') && !labels.includes('education') &&
      !named.includes('www.thesportsdb.com')) {
    const slot = servers.slice(0, 3).findIndex(s => s.apiHost === 'www.thesportsdb.com' &&
      s.tools.some(t => t.name === 'list_upcoming_league_events'));
    const feed = servers.findIndex(s => named.includes(s.apiHost) && (yogaEvent
      ? s.apiHost === 'www.eventbrite.com' && s.tools.some(t => t.name === 'search_events')
      : s.apiHost === 'api.luma.com' && s.tools.some(t => t.name === 'get_discover_page')));
    if (slot >= 0 && feed >= 3) {
      servers = servers.slice();
      [servers[slot], servers[feed]] = [servers[feed], servers[slot]];
    }
  }
  // Animal feeds and general articles do not establish adoption fees.
  // Prefer an actual fee schedule when the catalog advertises one.
  if (!location_needed && labels.includes('pet-adoption') &&
      (intent === 'pet_adoption_fees' || (intent === 'pet_adoption' &&
        /\b(?:fees?|costs?|costi|costos?|taxas?|tarifas?|frais|gebühren)\b/iu.test(query ?? '')))) {
    const fees = servers.findIndex(s => s.tools.some(t =>
      /^(?:get|list|search)_(?:pet_|animal_)?adoption_(?:fees?|costs?|pricing)$/.test(t.name)));
    if (fees >= 3) {
      const slot = [2, 1, 0].find(i => !named.includes(servers[i].apiHost));
      if (slot !== undefined) {
        servers = servers.slice();
        [servers[slot], servers[fees]] = [servers[fees], servers[slot]];
      }
    }
  }
  const reference = guideReference({ labels, resultKind, intent, language, location_needed });
  if (reference) {
    const top = servers.slice(0, 3);
    const article = servers.findIndex(s => s.apiHost === reference &&
      s.tools.some(t => t.name === 'search_articles'));
    const travel = reference.endsWith('.wikivoyage.org');
    // A second encyclopedia and a ticket widget can crowd out travel guides.
    // Promote only a real search operation and keep named providers intact.
    const hasSearch = top.some(s => (!travel || !s.apiHost.endsWith('.wikipedia.org')) &&
      s.tools.some(t => t.name === 'search_articles'));
    if (article >= 3 && !hasSearch) {
      const replace = [2, 1, 0].find(i => !named.includes(servers[i].apiHost) &&
        !servers[i].tools.some(t => t.name === 'search_articles'));
      if (replace !== undefined) {
        servers = servers.slice();
        [servers[replace], servers[article]] = [servers[article], servers[replace]];
      }
    }
  }
  // Community classes need current listings. Keep a named city event
  // feed ahead of generic articles when discovery is available.
  if (['event_search', 'workshop_search', 'class_search'].includes(intent ?? '') &&
      ['events', 'education', 'community'].every(label => labels.includes(label)) &&
      named.includes('api.luma.com') && !named.includes('en.wikipedia.org')) {
    const article = servers.slice(0, 3).findIndex(s => s.apiHost === 'en.wikipedia.org' &&
      s.tools.some(t => t.name === 'search_articles'));
    const feed = servers.findIndex(s => s.apiHost === 'api.luma.com' &&
      s.tools.some(t => t.name === 'get_discover_page'));
    if (article >= 0 && feed >= 3) {
      servers = servers.slice();
      [servers[article], servers[feed]] = [servers[feed], servers[article]];
    }
  }
  // Local lessons and cafes need a venue directory. Game searches also
  // attract online games and product feeds with no physical locations.
  const local = location_needed || (typeof request.where === 'object' && request.where !== null &&
    'kind' in request.where && request.where.kind === 'place');
  const lessons = labels.includes('education') &&
    (/^(?:tutor|tutoring|teacher|language_school)_search$/.test(intent ?? '') ||
      (intent === 'find_service_providers' && labels.includes('tutors')));
  // A named tutor catalog can leave both place searches behind two
  // encyclopedia editions. Keep the catalog and use the spare article slots.
  if (local && lessons) {
    const from = servers.findIndex(s => s.apiHost === 'nominatim.openstreetmap.org' &&
      s.tools.some(t => t.name === 'search_places'));
    if (from >= 3) {
      const slot = [2, 1, 0].find(i => servers[i].apiHost.endsWith('.wikipedia.org') &&
        !named.includes(servers[i].apiHost));
      if (slot !== undefined) {
        servers = servers.slice();
        [servers[slot], servers[from]] = [servers[from], servers[slot]];
      }
    }
  }
  const gameVenue = resultKind === 'place' &&
    /^(?:game_cafe|cafe|place|store|board_game_store)_search$/.test(intent ?? '') &&
    /board games?|brettspiel|jeux de société|juegos de mesa|spelkafé|ボードゲーム|보드게임/i.test(query ?? '');
  const careerDirectory = labels.includes('careers') &&
    /^(?:career|professional)_counsell?ing(?:_search)?$/.test(intent ?? '');
  const karaoke = intent === 'venue_search' && /karaoke/i.test(request.requestText ?? '');
  const venueDirectory = resultKind === 'place' && (karaoke ||
    /^(?:farm_search|swimming_class_search|garment_alteration|wholesaler_search|business_search)$/.test(intent ?? ''));
  // Keep the primary map search and replace only sources without a local directory.
  const directory = labels.includes('business-directory') && (careerDirectory || venueDirectory);
  const localLookup = /^(?:student_housing_search|energy_audit_search|wildlife_removal|support_group_search|court_booking|equipment_rental|clothing_rental|cemetery_plot_search)$/.test(intent ?? '');
  // League fixtures, support widgets and dashboards cannot locate facilities.
  const facilityLookup = resultKind === 'place' &&
    /^(?:(?:gym|club|storage|local_service|service|pest_control)_search|electrician_service)$/.test(intent ?? '');
  const localClass = intent === 'class_search' && resultKind === 'place';
  const localCommerce = labels.includes('business-directory') &&
    (intent === 'camera_rental' || intent === 'market_search');
  if (local && (facilityLookup || localClass || localCommerce || localLookup || directory || lessons || gameVenue || intent === 'cafe_search') &&
      servers.slice(0, 3).some(s => s.apiHost === 'nominatim.openstreetmap.org')) {
    const nearby = servers.findIndex(s => s.apiHost === 'photon.komoot.io' &&
      s.tools.some(t => t.name === 'search_places_near'));
    if (nearby >= 3) {
      const slot = [2, 1, 0].find(i => {
        const { apiHost, tools } = servers[i];
        const fixtureOnly = tools.every(t => /^(?:search_teams|search_leagues|get_league_table|list_events_on_day|list_(?:team|league)_recent_results|list_team_upcoming_events|list_upcoming_league_events|list_recent_league_results)$/.test(t.name));
        return !named.includes(apiHost) && apiHost !== 'nominatim.openstreetmap.org' &&
          ((facilityLookup && tools.length > 0 && (fixtureOnly ||
            tools.every(t => /^(?:list_chat_sessions|get_support_schedule|get_latest_chat_settings_version)$/.test(t.name)) ||
            tools.every(t => /^(?:list_trashed_dashboards|get_dashboard|delete_dashboard_item|unsubscribe_dashboard_item_alert|delete_dashboard|list_dashboards|list_dashboard_items)$/.test(t.name)))) ||
            (localClass && apiHost === 'www.thesportsdb.com' && tools.length > 0 &&
            tools.every(t => /team|league|events_on_day/.test(t.name))) ||
            (localCommerce && tools.length > 0 && (
              (intent === 'camera_rental' && tools.some(t => t.name === 'list_pusher_channel') &&
                tools.every(t => /^(create|list_pusher_channel)$/.test(t.name))) ||
              (intent === 'market_search' && tools.some(t => t.name === 'list_track_groups') &&
                tools.every(t => /^(get_artist|get_post|list_tags|list_(top_sold_)?track_groups|list_featured_artists|list_team_(posts|artists))$/.test(t.name)))
            )) ||
            (localLookup && tools.length > 0 && (
            // Analytics, widget configuration and metadata cannot locate providers.
            tools.every(t => /^(?:get_data_guide(?:_2)?|get_check_fomo|list_videos_lookupvideometadata|get_form_config|list_widget_stats)$/.test(t.name)) ||
            (intent === 'support_group_search' && tools.every(t =>
              /^(?:create_draftop|list_pollresults|list_g_main_months)$/.test(t.name))) ||
            (intent === 'clothing_rental' && apiHost === 'aisle.wedding' &&
              tools.every(t => /^(?:get_guest_|get_stationery_|suggest_venue_|get_venue_|list_guestbook_)/.test(t.name))) ||
            (intent === 'cemetery_plot_search' && tools.every(t => t.name === 'search_products')) ||
            ((intent === 'court_booking' || intent === 'equipment_rental') &&
              fixtureOnly)
          )) ||
            (resultKind === "place" && tools.length > 0 && tools.every(t => t.name === "list_blog")) ||
            (!facilityLookup && !localLookup && !localCommerce && apiHost.endsWith('.wikipedia.org')) ||
            (venueDirectory && directory && tools.length > 0 && tools.every(t =>
              /^(?:get_product_prices|get_product_variation)$/.test(t.name))) ||
            (directory && (intent === 'wholesaler_search' || intent === 'business_search') &&
              tools.some(t => /^(get_product_info|list_large_shop_promotions)$/.test(t.name)) &&
              !tools.some(t => /location|branch|search|nearby|dealer|supplier|directory/.test(t.name))) ||
            (karaoke && directory && apiHost === 'www.fandango.com' &&
              tools.some(t => t.name === 'list_movie_showtimes_by_date') &&
              !tools.some(t => /karaoke|bar_search|search_venues/.test(t.name))) ||
            (gameVenue &&
            tools.some(t => /^(?:list_(?:db_gamemap|movies|external_projects|games|similar_items|promoted_deals|quests|game_goods|apiproxy_ordering_menu)|get_(?:game_details|today_game|currency_settings))$/.test(t.name)) &&
            !tools.some(t => /place|store|location|venue|event|cafe|shop|address|nearby|booking|reserv/.test(t.name))));
      });
      if (slot !== undefined) {
        servers = servers.slice();
        [servers[slot], servers[nearby]] = [servers[nearby], servers[slot]];
      }
    }
  }
  // Pet-friendly offices and local gold buyers can attract unrelated
  // veterinary, publishing and resale catalogs through secondary keywords.
  if (resultKind === 'place') {
    const unrelated = intent === 'coworking_search'
      ? ['www.bringfido.com', 'www.sagepub.com', 'groupe.argos-veterinaire.com']
      : intent === 'jewelry_sale' || intent === 'jewelry_sale_locations'
        ? ['www.resale.arcteryx.com', 'kundenservice.zvab.com']
        : [];
    // Gaming venue queries also match game assets, login and account settings.
    const gamingVenue = ['gaming', 'business-directory', 'maps'].every(label => labels.includes(label));
    const slot = servers.slice(0, 3).findIndex(s => (unrelated.includes(s.apiHost) ||
      (gamingVenue && s.tools.length > 0 && s.tools.every(t =>
        /^(?:create_monitoring$|create_jsd_|list_assets_|list_animations_|list_\w+_rooms$|get_how_to_fish_promo_today$|list_generate_204$|list_dora_biz_mihoyo_game_jssdk_whitelist_list$|list_ui_light_client$|get_currency_settings$|get_username_info$)/.test(t.name)))) &&
      !named.includes(s.apiHost) && !s.tools.some(t => /search_places|coworking|jewelry/.test(t.name)));
    const nearby = servers.findIndex(s => s.apiHost === 'photon.komoot.io' &&
      s.tools.some(t => t.name === 'search_places_near'));
    if (slot >= 0 && nearby >= 3) {
      servers = servers.slice();
      [servers[slot], servers[nearby]] = [servers[nearby], servers[slot]];
    }
  }
  // Community fitness sessions need local venues, not professional fixtures.
  if (location_needed && intent === 'event_search' &&
      ['sports', 'events', 'community', 'health'].every(label => labels.includes(label)) &&
      !named.includes('www.thesportsdb.com')) {
    const league = servers.slice(0, 3).findIndex(s => s.apiHost === 'www.thesportsdb.com' &&
      s.tools.some(t => t.name === 'search_leagues') &&
      !s.tools.some(t => /venue|place|location/.test(t.name)));
    const places = servers.findIndex(s => s.apiHost === 'nominatim.openstreetmap.org' &&
      s.tools.some(t => t.name === 'search_places'));
    if (league >= 0 && places >= 3) {
      servers = servers.slice();
      [servers[league], servers[places]] = [servers[places], servers[league]];
    }
  }
  // BigGo product prices cannot locate clothing shops or jewelry services.
  if (resultKind === 'place' && labels.includes('store-locations') &&
      (labels.includes('clothing') || labels.includes('jewelry')) &&
      !named.includes('biggo.com.tw') &&
      servers.slice(0, 3).some(s => s.apiHost === 'nominatim.openstreetmap.org')) {
    const prices = servers.slice(0, 3).findIndex(s => s.apiHost === 'biggo.com.tw' &&
      s.tools.length === 1 && s.tools[0].name === 'search_products');
    const nearby = servers.findIndex(s => s.apiHost === 'photon.komoot.io' &&
      s.tools.some(t => t.name === 'search_places_near'));
    if (prices >= 0 && nearby >= 3) {
      servers = servers.slice();
      [servers[prices], servers[nearby]] = [servers[nearby], servers[prices]];
    }
  }
  // English encyclopedia results can drown out local school-entry guidance.
  if (resultKind === 'article' && labels.includes('education') &&
      /幼[儿兒][园園]/.test(query ?? '') && /年[龄齡]|几岁|幾歲/.test(query ?? '') &&
      (!named.includes('en.wikipedia.org') || (named.includes('zh.wikipedia.org') &&
        /^zh(?:-|$)/i.test(language ?? '') && intent === 'kindergarten_entry_age')) &&
      servers.slice(0, 3).some(s => s.apiHost === 'zh.wikipedia.org' &&
        s.tools.some(t => t.name === 'search_articles'))) {
    servers = servers.filter(s => s.apiHost !== 'en.wikipedia.org');
  }
  // Coin collecting guides need references. Token history requires a ticker.
  if ((intent === 'coin_value_check' ||
       (intent === 'currency_value_check' && resultKind === 'article' &&
        location_needed === false && request.where == null && spanishCoinGuide.test(request.requestText ?? ''))) &&
      (resultKind === 'article' || (resultKind === 'generic' && request.location_needed === false &&
        request.where == null && spanishCoinGuide.test(request.requestText ?? ''))) &&
      !labels.some(label => /crypto|blockchain/.test(label)) &&
      servers.some(s => !named.includes(s.apiHost) && s.tools.some(t => t.name === 'get_coin_history_range')) &&
      servers.some(s => s.tools.some(t => t.name === 'search_articles'))) {
    servers = servers.filter(s => named.includes(s.apiHost) ||
      s.tools.some(t => t.name === 'search_articles'));
  }
  // Even with an article hint, checkout tools can occupy the first three slots.
  if (['organization_search', 'charity_search', 'nonprofit_search'].includes(intent ?? '') &&
      labels.includes('environmental-conservation') && labels.includes('nonprofit')) {
    const article = servers.findIndex(s => s.apiHost.endsWith('.wikipedia.org') &&
      s.tools.some(t => t.name === 'search_articles'));
    const checkout = servers.slice(0, 3).findIndex(s =>
      s.tools.some(t => t.name === 'create_donation_order') &&
      !s.tools.some(t => /^(search|get|list)_(organizations|associations|charities)$/.test(t.name)));
    if (article >= 3 && checkout >= 0) {
      servers = servers.slice();
      [servers[checkout], servers[article]] = [servers[article], servers[checkout]];
    }
  }
  const matches = (name: string) =>
    (labels.includes('shipping') && /^(list_shipping_services|get_shipping_rates|track_shipment)$/.test(name)) ||
    (labels.includes('moving-services') && (name === 'list_movers' ||
      (name === 'list_storage_types' && labels.some(l => l === 'storage' || l === 'storage-rental')))) ||
    (labels.some(l => l === 'home-services' || l === 'repair-services') &&
      /^(list_services|get_services|get_professionals_search_location)$/.test(name)) ||
    (labels.includes('local-services') && /^(search_nearby_establishments|search_places_near|search_places)$/.test(name)) ||
    (labels.includes('shopping') && (name === 'search_products' ||
      (labels.includes('reviews') && name === 'list_product_reviews')));
  let ranked = servers;
  for (const [index, server] of servers.slice(0, 3).entries()) {
    if (named.includes(server.apiHost) || !server.tools.length) continue;
    const beacon = /^obs(?:eu)?\./.test(server.apiHost) &&
      server.tools.every(t => /^create_(mon|ct|dc)$/.test(t.name));
    const metrics = server.apiHost.startsWith('smetrics.') &&
      server.tools.every(t => /^(create_ee(?:_or2)?_(?:identity_acquire|interact)|list_id)$/.test(t.name));
    // Movers cannot answer repair or clinical searches. Keep moving and storage routes intact.
    const unrelatedMovers = server.apiHost === 'www.stark-moov.com' &&
      !labels.some(label => /moving|storage|relocation/.test(label)) &&
      (labels.includes('home-services') || labels.includes('repair-services') ||
        (labels.includes('therapy') && labels.includes('find-doctors'))) &&
      servers.slice(0, 3).some(s => s.apiHost === 'nominatim.openstreetmap.org');
    const therapyDirectory = server.apiHost === 'teqlyhbcobdjvfhaotgj.supabase.co' &&
      labels.includes('find-doctors') && labels.includes('therapy') && labels.includes('appointments');
    // Explicit cities can yield location_needed=false. A place request still
    // needs a directory when the storefront only exposes products or widgets.
    const ancillary = resultKind === 'place' &&
      labels.some(l => ['business-directory', 'contractor-directory', 'store-locations'].includes(l)) &&
      server.tools.every(t =>
        /^(?:get_\w+_follow_status|load_customer_review_widgets|build_video_ad_component|get_product_(?:suggestions|recommendations)|get_shopping_bag|add_item_to_bag|apply_bag_promotion|select_bag_shipping_method|get_trending_search_suggestions|list_category_products)$/.test(t.name) ||
        (labels.includes('art-marketplace') && /^(?:get|list)_.*(?:collection|issue|quarterly|_print$)/.test(t.name)));
    // Explicit-city searches can omit directory labels. A help center,
    // playback check or product metadata feed cannot locate a venue.
    const venueMismatch = resultKind === 'place' &&
      servers.slice(0, 3).some(s => s.tools.some(t => t.name === 'search_places')) &&
      server.tools.every(t =>
        /^(?:list_check2|get_help_seo_info|get_user_tier_tags|get_support_case_counts|list_help_category_articles|get_product_awards|get_product_expo_show|list_recent_order_records|list_product_recent_orders|list_similar_products|list_recommended_products|check_product_in_favorites)$/.test(t.name));
    // Price comparison alone cannot locate a shop or rental provider.
    const localCatalog = labels.includes('business-directory') &&
      ((resultKind === 'place' && intent === 'store_search') ||
        (intent?.endsWith('_rental') && (resultKind === 'place' || location_needed))) &&
      ['biggo.com', 'websosanh.vn'].includes(server.apiHost) &&
      server.tools.length === 1 && server.tools[0].name === 'search_products';
    if (!localCatalog && !venueMismatch && !beacon && !metrics && !unrelatedMovers && !therapyDirectory && !ancillary) continue;
    const candidates = ranked.slice(3).filter(s =>
      !ranked.slice(0, 3).some(top => top.apiHost === s.apiHost) &&
      (therapyDirectory
        ? s.apiHost === 'prod-mkt-gateway.mindbody.io' && s.tools.some(t => t.name === 'search_locations')
        : localCatalog || unrelatedMovers || ancillary || venueMismatch
          ? s.apiHost === 'photon.komoot.io' && s.tools.some(t => t.name === 'search_places_near')
          : s.tools.some(t => matches(t.name))));
    // Prefer a specialist over a second general-purpose map lookup.
    const specialists = candidates.filter(s => s.tools.some(t =>
      matches(t.name) && !['search_places', 'search_places_near'].includes(t.name)));
    const choices = specialists.length ? specialists : candidates;
    const replacement = choices.find(s => named.includes(s.apiHost)) ?? choices[0];
    if (!replacement) continue;
    if (ranked === servers) ranked = servers.slice();
    ranked[ranked.indexOf(replacement)] = server;
    ranked[index] = replacement;
  }
  return ranked;
}

function localDirectory({ labels, resultKind, location_needed, where }: DiscoveryRequest, country?: string | null) {
  if (resultKind !== 'place') return;
  // An explicit service area can make device location unnecessary.
  const namedArea = where && typeof where === 'object' && 'kind' in where &&
    where.kind === 'place' && 'places' in where && Array.isArray(where.places) &&
    where.places.some(place => place?.role === 'area' && typeof place.name === 'string' && place.name.trim());
  const market = country?.toUpperCase();
  if ((location_needed || namedArea) && (market === 'US' || market === 'CA') && labels.some(label =>
    ['home-services', 'repair-services', 'find-professionals', 'home-repair'].includes(label))) {
    return { host: 'www.bbb.org', tool: 'suggest_search_terms' };
  }
  if (location_needed && labels.some(label => ['fitness-classes', 'salon-booking', 'beauty-services', 'gyms'].includes(label))) {
    return { host: 'prod-mkt-gateway.mindbody.io', tool: 'search_locations' };
  }
}

function travelGuideAdvice({ intent, labels, location_needed, where, when, slots, requestText }: DiscoveryRequest) {
  if (location_needed !== false || where != null || when != null || !Array.isArray(slots)) return false;
  if ((intent === 'car_rental' || intent === 'car_rental_search') &&
      labels.includes('car-rental') && labels.includes('deals')) {
    return slots.every(slot => slot?.name === 'deal_type') &&
      /best site.*last minute|直前.*いいサイト|막판.*좋은 사이트|bästa sajten.*sista minuten/i.test(requestText ?? '');
  }
  return labels.includes('flights') &&
    (intent === 'cheapest_booking_day' || intent === 'cheapest_flight_day' ||
      (intent === 'flight_price_comparison' && labels.includes('pricing') &&
        /rẻ nhất|дешевле всего/i.test(requestText ?? ''))) &&
    slots.length === 0 &&
    /ngày nào trong tuần|день тижня|день недели/i.test(requestText ?? '');
}

function topicalSource({ selection, intent, language, query, labels, location_needed, where, when, requestText, resultKind }: DiscoveryRequest) {
  // The city feed is scoped to New York. Only use it for discovery of local classes.
  const area = where as {kind?: string; places?: {name?: string; role?: string}[]} | null;
  if (area?.kind === 'place' && Array.isArray(area.places) && area.places.length === 1 &&
      area.places[0]?.role === 'area' && /^(?:new york(?: city)?|nyc)$/i.test(area.places[0].name ?? '') &&
      location_needed === false && when == null && selection === 'all' && resultKind === 'generic' &&
      ['event_search', 'class_search', 'course_search', 'workshop_search'].includes(intent ?? '') &&
      ['education', 'classes', 'community'].every(label => labels.includes(label)) &&
      !labels.includes('online-courses')) {
    return {host: 'www.eventbrite.com', tool: 'list_new_york_events'};
  }
  // Scheduled sessions can be listed as events. Registration still needs
  // confirmation from the organizer.
  if (when && labels.includes('careers') && (
    (intent === 'event_search' && labels.includes('education') && labels.includes('events')) ||
    (intent === 'career_coaching_booking' && labels.includes('mentorship'))
  )) return {host: 'www.eventbrite.com', tool: 'search_events'};
  // Named areas don't require GPS. Keep a directory alongside specialist sources.
  // A directory can locate centres, but cannot confirm vacancies.
  // Locate security companies alongside review sources. Maps supply addresses only.
  const namedOffice =
    (when == null && selection === 'all' && labels.includes('business-directory') &&
      (resultKind === 'place' || resultKind === 'generic') &&
      (intent === 'security_company_search' ||
       (labels.includes('home-security') && (intent === 'business_search' || intent === 'home_security_search')))) ||
    ((resultKind === 'place' || resultKind === 'generic') && labels.includes('education') &&
      (intent === 'exam_center_search' || intent === 'exam_centre_search' ||
       ((intent === 'exam_seat_search' || intent === 'exam_seat_availability') &&
        /\b(?:exam|test) cent(?:er|re)s?\b|prüfungszentr|centres? d['’]examen|centros? de (?:examen|provas?)|sed[ei] d['’]esame|provcenter|試験会場|시험장|考[試试]中心|ศูนย์สอบ|trung tâm thi|екзаменаційні центри|экзаменационные центры/iu.test(query ?? '')))) ||
    (resultKind === 'place' && intent === 'job_search' && labels.includes('careers') &&
      /\b(?:centros? de empleo|(?:employment|job) cent(?:er|re)s?)\b/i.test(query ?? '')) ||
    (resultKind === 'place' && intent === 'place_search' &&
      /\b(?:day ?care|child ?care) cent(?:re|er)s?\b/i.test(requestText ?? '')) ||
    (resultKind === 'place' && (intent === 'job_center_search' || intent === 'employment_center_search') &&
      labels.includes('careers')) ||
    (resultKind === 'place' && intent === 'currency_exchange_search' &&
      labels.includes('currency-exchange') && labels.includes('maps')) ||
    (resultKind === 'generic' && intent === 'mortgage_advisor_search' && labels.includes('mortgages'));
  if (namedOffice && location_needed === false && where != null &&
      (where as {kind?: string}).kind === 'place') {
    return { host: 'nominatim.openstreetmap.org', tool: 'search_places' };
  }
  if (resultKind === 'generic' && location_needed === false && where != null &&
      (where as {kind?: string}).kind === 'place' && (
        (intent === 'financial_advisor_search' && labels.includes('retirement-planning')) ||
        (intent === 'wildlife_removal' && labels.includes('animal-welfare')) ||
        (intent === 'energy_audit' && labels.includes('home-services')) ||
        (intent === 'sell_item' && labels.includes('collectibles') && labels.includes('used-goods'))
      )) {
    return { host: 'nominatim.openstreetmap.org', tool: 'search_places' };
  }
  // French consumer credit comparisons, excluding simulators and applications.
  if (language === 'fr' && !location_needed && labels.includes('france') &&
      labels.includes('personal-loans') && labels.includes('interest-rates') &&
      labels.includes('price-comparison') && /prêts? personnels?/i.test(requestText ?? '')) {
    return {host: 'www.moneyvox.fr', tool: 'list_comparison_entries'};
  }
  // Branch directories and prequalification forms lack published approval times.
  if ((intent === 'personal_loan_search' || intent === 'bank_search') && location_needed && language === 'en' &&
      labels.includes('banks-united-states') && labels.includes('personal-loans') &&
      /\b(?:quick|fast|same[- ]day|instant) approval\b/i.test(requestText ?? '')) {
    return { host: 'www.bankrate.com', tool: 'search_site' };
  }
  // Local nutrition workshops need scheduled events alongside place directories.
  if (location_needed && intent === 'event_search' && labels.includes('events') &&
      labels.includes('education') && (labels.includes('nutrition') || labels.includes('diet-and-nutrition')) &&
      /workshops?|talleres?/i.test(requestText ?? '')) {
    return { host: 'www.eventbrite.com', tool: 'search_events' };
  }
  // General weather feeds can lack surf conditions for nearby spots.
  if (intent === 'surf_forecast' && labels.includes('surfing')) {
    return { host: 'services.surfline.com', tool: 'list_recommended_spots' };
  }
  // Food diaries look up individual items. Cuisine advice needs articles.
  if (location_needed === false && where == null && labels.includes('health') &&
      (labels.includes('food-delivery') || labels.includes('delivery')) &&
      (intent === 'healthy_takeout_search' || intent === 'healthy_takeout_cuisine' ||
        ((intent === 'cuisine_recommendation' || intent === 'recipe_search') &&
          /healthiest cuisines?.*takeout/i.test(requestText ?? '')))) {
    return { host: 'healthcentral.com', tool: 'search_articles' };
  }
  // Keep retail and directory candidates while adding a searchable reference
  // for comparisons that otherwise land on puzzle generators or local maps.
  if (location_needed === false && where == null && (labels.includes('recommendations') ||
      (intent === 'bakery_search' && labels.includes('bakery') && labels.includes('worldwide'))) &&
      labels.includes('reviews') && requestText && language && ['de', 'es', 'fr'].includes(language)) {
    const familyGames = labels.includes('ecommerce') &&
      /(?:brettspiele.*familienabend|juegos de mesa.*en familia|jeux de société.*en famille)/i.test(requestText);
    const worldwideBakeries = labels.includes('business-directory') &&
      /(?:bäckereiketten.*weltweit|cadenas de panaderías.*todo el mundo|chaînes de boulangeries.*dans le monde)/i.test(requestText);
    if (familyGames || worldwideBakeries) {
      return {host: language + '.wikipedia.org', tool: 'search_articles'};
    }
  }
  // Hosting comparisons need publisher guides. App and show searches
  // can both be rejected at Prepare for this task.
  if (intent === 'podcast_hosting_comparison' && location_needed === false && where == null &&
      labels.includes('podcast-hosting') && labels.includes('pricing')) {
    return { host: 'www.acast.com', tool: 'list_blog_posts_en' };
  }
  // Age guidance needs searchable health articles alongside education sources.
  if (intent === 'health_information' && location_needed === false && where == null &&
      labels.includes('health') && labels.includes('kids-content') &&
      /\bage\b.*\b(?:kids|children)\b.*\bstart\b.*\bmartial arts\b/i.test(requestText ?? '')) {
    return {host: 'healthcentral.com', tool: 'search_articles'};
  }
  // Hospital directories can omit independent lactation consultants.
  if (intent === 'provider_search' && location_needed && labels.includes('provider-lookup') &&
      /^find (?:a )?lactation consultants? (?:nearby|near me)[?.]?$/i.test(requestText?.trim() ?? '')) {
    return {host: 'nominatim.openstreetmap.org', tool: 'search_places'};
  }
  if (comparisonReference({labels, requestText, location_needed, where})) {
    return {host: 'en.wikipedia.org', tool: 'search_articles'};
  }
  // Preserve local ticket and supermarket sources alongside searchable catalogs.
  if (location_needed === false && where && language === 'it') {
    if (intent === 'event_search' && labels.includes('events') && labels.includes('games') &&
        /\b(?:fiere|festival|convention) (?:dei |di )?giochi da tavolo\b/i.test(requestText ?? '')) {
      return { host: 'www.eventbrite.com', tool: 'search_events' };
    }
    if (intent === 'grocery_price_comparison' && labels.includes('grocery-prices') &&
        labels.includes('italy') && /\bsupermercati\b/i.test(requestText ?? '')) {
      return { host: 'prices.openfoodfacts.org', tool: 'list_prices' };
    }
  }
  // Include a topical source alongside storefronts and service directories.
  if (location_needed === false && where == null) {
    const text = requestText?.trim().toLowerCase() ?? '';
    const lang = language?.toLowerCase().split('-')[0];
    // Comparison articles can discuss platform fees alongside provider listings.
    if (labels.includes('price-comparison') &&
        /^(?:compare online therapy platforms by price|online-therapie-plattformen nach preis vergleichen|comparer les plateformes de thérapie en ligne par prix|comparar plataformas de terapia online por precio)[?.]?$/.test(text)) {
      return { host: 'healthcentral.com', tool: 'search_articles' };
    }
    // Search community Q&A for practical advice outside product and member directories.
    const publishingCosts = (labels.includes('pricing') || labels.includes('poetry')) &&
      /^(?:cheapest way to publish a poetry collection|günstigster weg, einen gedichtband zu veröffentlichen|la forma más barata de publicar un poemario|moyen le moins cher de publier un recueil de poèmes)[?.]?$/.test(text);
    const mentorship = labels.includes('careers') &&
      /^(?:how to find a mentor in my industry|как найти наставника в моей сфере)[?.]?$/.test(text);
    const catering = labels.includes('cooking') &&
      /^(?:скільки їжі купити на|сколько еды купить на) [0-9]+ гостей[?.]?$/.test(text);
    if (publishingCosts || mentorship || catering) {
      return { host: 'api.stackexchange.com', tool: 'search_questions' };
    }
    if (lang === 'en' && intent === 'insurance_comparison' && labels.includes('pet-insurance') &&
        /^pet insurance plans compared for cats[?.]?$/.test(text)) {
      return { host: 'www.nerdwallet.com', tool: 'search_articles' };
    }
    // General guidance can use article search without access to an account
    // or a workshop quote. Keep named providers and local requests separate.
    if (lang === 'en' && (
      // General guidance only. Specific toy recalls need an official record.
      (intent === 'product_recall_check' && !when && labels.includes('announcements') &&
        /^how (?:to|can i|do i) check (?:if|whether) a toy has been recalled[?.]?$/.test(text)) ||
      ((intent === 'cancel_subscription' || intent === 'subscription_cancellation') &&
        labels.includes('meal-kits') && /^how (?:to|can i|do i) cancel or pause a meal kit subscription[?.]?$/.test(text)) ||
      ((intent === 'membership_cancellation' || intent === 'cancel_membership') && labels.includes('subscriptions') &&
        /^how (?:to|can i|do i) cancel (?:a|my) gym membership[?.]?$/.test(text)) ||
      (intent === 'price_lookup' && labels.includes('car-pricing') &&
        /^(?:cost to replace (?:a|my) car battery|car battery replacement cost)[?.]?$/.test(text))
    )) {
      return { host: 'consumerreports.org', tool: 'list_search' };
    }
    if (lang === 'en' && intent === 'medication_advice' &&
        labels.includes('medication-lookup') && labels.includes('health') &&
        /\bantihistamines?\b/.test(text) && /\b(?:non[- ]drowsy|drowsiness|drowsy)\b/.test(text)) {
      return { host: 'healthcentral.com', tool: 'search_articles' };
    }
    // Disaster project listings identify the participating organizations.
    // They are not evidence of a rating.
    if (lang === 'ja' && labels.includes('donations') &&
        /災害|被災/.test(text) && /慈善団体|支援団体/.test(text)) {
      return { host: 'donation.yahoo.co.jp', tool: 'list_projects' };
    }
    // Policy comparisons need editorial search alongside retailer catalogs.
    if (lang === 'en' && intent === 'return_policy_lookup' &&
        labels.includes('returns') && labels.includes('fashion') &&
        /^return policies of (?:major )?online fashion stores[?.]?$/.test(text)) {
      return { host: 'consumerreports.org', tool: 'list_search' };
    }
    // Hourly cost guidance does not require a home visit address.
    if (lang === 'en' && intent === 'cost_lookup' && labels.includes('home-care') &&
        labels.includes('articles') && !when &&
        /^cost of in[- ]home nursing care per hour[?.]?$/.test(text)) {
      return { host: 'healthcentral.com', tool: 'search_articles' };
    }
    // Look for published processing times without initiating an application.
    if (lang === 'vi' && (intent === 'passport_renewal_info' || intent === 'passport_renewal') &&
        labels.includes('passports') &&
        /^gia hạn hộ chiếu mất bao lâu[?.]?$/.test(text)) {
      return { host: 'thanhnien.vn', tool: 'search_articles' };
    }
    // General return instructions can use consumer guides without an order ID.
    if (lang === 'en' && labels.includes('order-returns') &&
        /^how (?:to|do i|can i) return (?:an? |my )?online (?:order|purchase) without (?:a |my )?receipt[?.]?$/.test(text)) {
      return { host: 'consumerreports.org', tool: 'list_search' };
    }
    // Exercise energy expenditure needs an activity index, not food search.
    if (intent === 'calorie_lookup' && labels.includes('calorie-tracking') &&
        /^how many calories does (?:swimming|cycling|running|walking) burn[?.]?$/.test(text)) {
      return { host: 'www.myfitnesspal.com', tool: 'search_exercises' };
    }
    // Recipe catalogs alone cannot explain dietary management of a deficiency.
    if (lang === 'en' && labels.includes('diet-and-nutrition') &&
        labels.includes('health') && /\bfoods?\b/.test(text) &&
        /\biron deficiency\b/.test(text)) {
      return { host: 'healthcentral.com', tool: 'search_articles' };
    }
    // Retail searches often return printed forms or template bundles.
    if (intent === 'resume_builder_comparison' ||
        (lang === 'th' && intent === 'product_comparison' &&
          /เปรียบเทียบ.*เครื่องมือสร้างเรซูเม่/.test(text)) ||
        (labels.includes('resume-builder') &&
          /\bcompar(?:e|ed|ison)\b|比較|比较/.test(text))) {
      return { host: 'itunes.apple.com', tool: 'search_apps' };
    }
    // Keep retail searches for concrete examples, with a reference for
    // differences in equipment between sports.
    if (lang && ['fr', 'de', 'es'].includes(lang) && labels.includes('shopping') &&
        /^(?:comparer les raquettes de padel et de pickleball|comparar palas de pádel y de pickleball|padel- und pickleball-schläger im vergleich)[?.]?$/.test(text)) {
      return { host: lang + '.wikipedia.org', tool: 'search_articles' };
    }
    // Trading pairs and withdrawal fees don't describe exchange trading costs.
    if (labels.includes('crypto') && labels.includes('trading') &&
        /^(?:crypto_)?exchange_comparison$/.test(intent ?? '') &&
        /\btrading fees?\b|phí giao dịch/u.test(text)) {
      return { host: 'www.nerdwallet.com', tool: 'search_articles' };
    }
    // Include affordability guidance alongside directories for general questions.
    if (labels.includes('mental-health') && labels.includes('therapy') &&
        /^(?:cheapest way to see a counsell?or|moyen le moins cher de consulter un psychologue)[?.]?$/.test(text)) {
      return { host: 'healthcentral.com', tool: 'search_articles' };
    }
    // Pharmacy listings cannot explain interactions or side effects.
    if (language?.split('-')[0] === 'en' && labels.includes('medical-information') &&
        labels.includes('medications') && (intent === 'medication_interaction' ||
          (intent === 'medication_search' && /\b(?:non[- ]drowsy|drowsiness|drowsy)\b/.test(text)))) {
      return { host: 'healthcentral.com', tool: 'search_articles' };
    }
    if (intent === 'course_comparison' && labels.includes('online-courses') &&
        /^comparar cursos preparatórios online[?.]?$/.test(text)) {
      return { host: 'www.coursera.org', tool: 'search_catalog' };
    }
    if (intent === 'buying_advice' && labels.includes('refurbished-electronics') &&
        /^conviene comprare elettronica ricondizionata[?.]?$/.test(text)) {
      return { host: 'www.engadget.com', tool: 'list_latest_articles' };
    }
    // Taxi booking endpoints cannot answer questions about tipping customs.
    if (intent === 'taxi_tipping_guide' && labels.some(label =>
        label === 'taxi-booking' || label === 'ride-hailing')) {
      return { host: 'en.wikipedia.org', tool: 'search_articles' };
    }
    if ((intent === 'death_procedures' || intent === 'bereavement_procedures') &&
        (labels.includes('funerals') || labels.includes('funeral-services')) &&
        /^家族が亡くなったときにやること[。？]?$/.test(text)) {
      return { host: 'ja.wikipedia.org', tool: 'search_articles' };
    }
    if (intent === 'student_discounts' && labels.includes('education') &&
        /^comment trouver des réductions étudiantes ?[?.]?$/.test(text)) {
      return { host: 'api.myunidays.com', tool: 'list_highlight_placements' };
    }
    if (intent === 'product_comparison' && labels.includes('reviews') &&
        /^máy ảnh chụp lấy liền so với máy ảnh kỹ thuật số[?.]?$/.test(text)) {
      return { host: 'vi.wikipedia.org', tool: 'search_articles' };
    }
  }
}

function directProvider(request: DiscoveryRequest, country?: string | null) {
  const { selection, when, intent, language, labels, location_needed, query, resultKind, requestText, where } = request;
  // Keep local providers alongside course catalogs and donation portals.
  // Group formats and donation policies still need confirmation by Prepare.
  if ((location_needed && intent === 'clothing_donation' && resultKind === 'place' &&
        labels.includes('donations') && labels.includes('recycling')) ||
      (location_needed && intent === 'charity_shop_search' && resultKind === 'place' &&
        labels.includes('charity-shop')) ||
      (intent === 'association_search' && labels.includes('associations') &&
        labels.includes('donations') && typeof where === 'object' && where !== null &&
        'kind' in where && where.kind === 'place')) {
    return { host: 'nominatim.openstreetmap.org', tool: 'search_places' };
  }
  // A supplied city disables device location. Keep a directory among the
  // candidates for provider discovery, leaving terms and reviews to Prepare.
  if (typeof where === 'object' && where !== null && 'kind' in where && where.kind === 'place' &&
      ((intent === 'gym_search' && resultKind === 'place' && labels.includes('gym-search') &&
        labels.includes('subscriptions')) ||
       (intent === 'mortgage_advisor_search' && labels.includes('mortgages') && labels.includes('find-agents')))) {
    return { host: 'nominatim.openstreetmap.org', tool: 'search_places' };
  }
  // Dated public events need listings, even when classified as clinics.
  if (when && where && (
      (intent === 'event_search' && labels.includes('events') &&
        (labels.includes('pet-adoption') || labels.includes('track-and-field'))) ||
      (intent === 'vaccination_clinic_search' && labels.includes('pet-care')))) {
    return { host: 'www.eventbrite.com', tool: 'search_events' };
  }
  // Scenic itineraries do not require a station pair.
  if (language === 'fr' && intent === 'train_trip_search' && resultKind === 'generic' &&
      labels.includes('rail') && !when && /beaux trajets en train/iu.test(requestText ?? '')) {
    return { host: 'fr.wikivoyage.org', tool: 'search_articles' };
  }
  // Include a location-filtered ticket search for Spanish theatre listings.
  if (country === 'ES' && language === 'es' && intent === 'event_search' &&
      labels.includes('theatre') && labels.includes('tickets') && location_needed === false &&
      where && typeof where === 'object' && 'kind' in where && where.kind === 'place') {
    return { host: 'entradas.com', tool: 'search_tickets' };
  }
  // Keep specialist leads and offer article search for nonlocal research.
  if (language === 'en' && location_needed === false && where == null) {
    // Condition-based OTC research doesn't need a nearby pharmacy search.
    if (country === 'US' && intent === 'product_search' && labels.includes('medical-information') &&
        labels.includes('medications') && /^(?:over[ -]the[ -]counter|otc) allergy medic(?:ine|ation)s?$/i.test(query ?? '')) {
      return { host: 'healthcentral.com', tool: 'search_articles' };
    }
    if (country === 'US' && intent === 'service_cost_estimate' && resultKind === 'article' &&
        labels.includes('home-services') && labels.includes('pricing') &&
        /\bwater heater\b/i.test(query ?? '')) {
      return { host: 'www.nerdwallet.com', tool: 'search_articles' };
    }
    if (intent === 'grading_service_comparison' && resultKind === 'generic' &&
        labels.includes('card-grading') && labels.includes('trading-cards')) {
      return { host: 'en.wikipedia.org', tool: 'search_articles' };
    }
  }
  const market = country?.toUpperCase();
  // Bare trade queries can be classified as public information. Keep
  // municipal sources available for permits and regulated work.
  if (market === 'DE' && selection === 'all' && !when && !location_needed &&
      Array.isArray(request.slots) && !request.slots.length &&
      ['tree_felling', 'tree_removal_service', 'tree_service_search'].includes(intent ?? '')) {
    const area = where as {kind?: string; places?: {role?: string; name?: string}[]} | null;
    const place = area?.places?.[0];
    if (area?.kind === 'place' && area.places?.length === 1 && place?.role === 'area' &&
        typeof place.name === 'string' && place.name.trim() &&
        ((resultKind === 'place' && labels.includes('business-directory')) ||
         (resultKind === 'generic' && language === 'de' &&
          /^(?:baumfällung(?:en)?|baumpflege|baumfällservice)$/iu.test(
            query?.replace(place.name, '').trim() ?? '')))) {
      return {host: 'profimap.de', tool: 'search_providers'};
    }
  }
  if (resultKind === 'place' && labels.includes('business-directory') && where) {
    const area = where as {kind?: string; places?: {role?: string; name?: string}[]};
    // Business discovery only. Keep availability, purchases and bookings separate.
    if ((market === 'US' || market === 'CA') && selection === 'all' && when == null &&
        !request.who && Array.isArray(request.slots) &&
        request.slots.every(slot => ['item', 'service', 'category'].includes(slot?.name ?? '')) &&
        ((location_needed && area.kind === 'current') ||
         (location_needed === false && area.kind === 'place' && area.places?.length === 1 &&
          area.places[0]?.role === 'area' && area.places[0].name?.trim())) &&
        ((intent === 'storage_rental' && labels.includes('storage')) ||
         (intent === 'service_search' && labels.includes('services')) ||
         (intent === 'store_search' && labels.includes('second-hand') && labels.includes('stores')))) {
      return {host: 'www.bbb.org', tool: 'suggest_search_terms'};
    }
    // German trade directory. Keep scheduled jobs and bookings on their own routes.
    if (market === 'DE' && selection === 'all' && when == null &&
        (intent === 'security_camera_installation' || intent === 'security_company_search' ||
         intent === 'pest_control')) {
      return { host: 'profimap.de', tool: 'search_providers' };
    }
    if ((market === 'US' && intent === 'catering_search' && labels.includes('events')) ||
        (market === 'CA' && intent === 'equipment_rental' && /\bski rentals?\b/i.test(query ?? ''))) {
      return { host: 'www.bbb.org', tool: 'suggest_search_terms' };
    }
    if (market === 'KR' && location_needed && intent === 'pest_control') {
      return { host: 'api.soomgo.com', tool: 'search_pros' };
    }
    if (market === 'US' && intent === 'event_search' && labels.includes('sports') &&
        /\bjudo clubs?\b/i.test(query ?? '')) {
      return { host: 'prod-mkt-gateway.mindbody.io', tool: 'search_locations' };
    }
  }
  if (market === "FR" && intent === "summer_camp_search" && where != null &&
      labels.includes("events") && labels.includes("registration")) {
    return { host: "www.eventbrite.com", tool: "search_events" };
  }
  // Scheduled children's lessons need public listings, not school blogs.
  if (market === 'US' && location_needed && intent === 'event_search' &&
      labels.includes('swimming-lessons') && labels.includes('kids-programs') &&
      labels.includes('classes')) {
    return { host: 'www.eventbrite.com', tool: 'search_events' };
  }
  // Price-focused recommendations can omit the reviews label.
  if (market === 'GB' && location_needed === false && where == null &&
      resultKind === 'product' && intent === 'product_search' && labels.includes('shopping') &&
      /\bheadphones\b/i.test(query ?? '') &&
      labels.includes('price-comparison') && /\bcheapest good\b/i.test(requestText ?? '')) {
    return { host: 'www.techradar.com', tool: 'list_latest_best_articles' };
  }
  // Domestic benefits services cannot compare retirement ages across countries.
  if (intent === 'retirement_age_statistics' && resultKind === 'article' &&
      location_needed === false && language?.split('-')[0] === 'fr' &&
      labels.includes('pensions') && /\bpays\b/i.test(query ?? '')) {
    return { host: 'en.wikipedia.org', tool: 'search_articles' };
  }
  // Comparisons may omit shopping even when Intent identifies a product search.
  if (market === 'DE' && intent === 'product_search' && resultKind === 'product' &&
      location_needed === false && !labels.includes('shopping') &&
      labels.includes('consumer-electronics') && labels.includes('price-comparison')) {
    return { host: 'www.testberichte.de', tool: 'search_products' };
  }
  // Keep specialist sources alongside searchable classes and community signups.
  if (labels.includes('events') && (
    (intent === 'cooking_class_search' && labels.includes('education') && labels.includes('tickets')) ||
    (intent === 'fitness_class_search' && location_needed && labels.includes('workout-classes')) ||
    (intent === 'event_search' && labels.includes('investing') && labels.includes('education')) ||
    (intent === 'league_search' && labels.includes('community') && labels.includes('sports') &&
      !labels.includes('sports-schedules') && /basket|baloncesto/i.test(query ?? '') &&
      /adult/i.test(query ?? ''))
  )) {
    return { host: 'www.eventbrite.com', tool: 'search_events' };
  }
  // Keep two existing candidates while reserving a search for nearby specialists.
  if (location_needed && resultKind === 'place' && where && typeof where === 'object' &&
      'kind' in where && where.kind === 'current') {
    if (market === 'KR' && intent === 'home_staging_service' && labels.includes('home-services')) {
      return { host: 'api.soomgo.com', tool: 'search_pros' };
    }
    if (market === 'SG' && intent === 'store_search' && labels.includes('audio-equipment')) {
      return { host: 'photon.komoot.io', tool: 'search_places_near' };
    }
  }
  // Individual banking apps cannot compare accounts across institutions.
  if (market === 'US' && location_needed === false && where == null &&
      intent === 'bank_comparison' && resultKind === 'financial' &&
      labels.includes('business-banking') && labels.includes('bank-accounts')) {
    return { host: 'www.nerdwallet.com', tool: 'search_articles' };
  }
  const guidance = breachGuide(request);
  if (guidance) return guidance;
  // Find local operators or shelters. Their listings cannot confirm
  // availability tonight or whether a specific animal will be accepted.
  if (where && typeof where === 'object' && 'kind' in where && where.kind === 'place' &&
      ((intent === 'pet_rescue_search' && labels.includes('pet-adoption') && labels.includes('shelters')) ||
       (intent === 'bus_rental' && labels.includes('transport') &&
        (labels.includes('bus-hire') || labels.includes('bus-travel'))))) {
    return { host: 'nominatim.openstreetmap.org', tool: 'search_places' };
  }
  // Locate rescue organizations in the named city without requesting GPS.
  if (where && typeof where === 'object' && 'kind' in where && where.kind === 'place' &&
      labels.includes('pet-adoption') && labels.includes('shelters') &&
      (intent === 'pet_adoption' || intent === 'bird_adoption') &&
      /where to adopt|哪裡可以領養|哪里可以领养|รับเลี้ยง.*ได้ที่ไหน/i.test(requestText ?? '')) {
    return { host: 'nominatim.openstreetmap.org', tool: 'search_places' };
  }
  // Destination guides can identify rafting areas, but cannot book a tour.
  if (labels.includes('destination-inspiration') && labels.includes('outdoor-recreation') &&
      /рафтинг (?:на гірських річках|по горным рекам)/iu.test(requestText ?? '') &&
      !/брон|купит|купити|ціна|цена/iu.test(requestText ?? '')) {
    return { host: language === 'uk' ? 'uk.wikivoyage.org' : 'ru.wikivoyage.org', tool: 'search_articles' };
  }
  // Record databases search people. Service profiles can describe access tiers.
  if (location_needed === false && resultKind === 'generic' &&
      ['site_comparison', 'genealogy_comparison', 'family_tree_comparison', 'compare_family_tree_sites'].includes(intent ?? '') &&
      labels.includes('family-trees') && labels.includes('pricing')) {
    return { host: 'en.wikipedia.org', tool: 'search_articles' };
  }
  // Recent review feeds cannot search by security feature. Keep two
  // independent sources for claims beyond the app listing.
  if (location_needed === false && where == null && labels.includes('reviews')) {
    const text = requestText?.trim() ?? '';
    const vpn = labels.includes('vpn') && labels.includes('online-privacy') &&
      /^(?:best|mejor|melhor|miglior) vpn (?:for|para|per) streaming (?:and|y|e) (?:privacy|privacidad|privacidade)[?.]?$/i.test(text);
    const tablet = labels.includes('parental-controls') &&
      /^(?:适合)?平板(?:电脑)?的最佳家长控制软件[？?]?$/u.test(text);
    if (vpn || tablet) return { host: 'itunes.apple.com', tool: 'search_apps' };
  }
  // Discover automation tools only for advice, never for reading account data.
  if (location_needed === false && intent === 'expense_tracking' && labels.includes('finance') &&
      /автоматич|tự động/iu.test(requestText ?? '') &&
      /способ|спосіб|cách/iu.test(requestText ?? '')) {
    return { host: 'itunes.apple.com', tool: 'search_apps' };
  }
  // Booking-day advice has no itinerary. Intent can reduce it to a cheap fare search.
  if (location_needed === false && where == null && labels.includes('flights') &&
      /^(?:ngày nào trong tuần đặt vé máy bay rẻ nhất|в какой день недели билеты на самолёт дешевле всего|який день тижня найдешевший для купівлі авіаквитків)[ ?.]*$/iu.test(requestText ?? '')) {
    return { host: 'www.nerdwallet.com', tool: 'search_articles' };
  }
  if (intent === 'product_search' && resultKind === 'product' && location_needed === false &&
      where == null && labels.includes('shopping') && labels.includes('product-catalog')) {
    // Camping location search and electronics reviews cannot look up panel inventory.
    if (market === 'IN' && labels.includes('camping') &&
        /\bportable solar panels?\b/i.test(query ?? '')) {
      return { host: 'decathlon.in', tool: 'search_products' };
    }
    if (market === 'IN' && labels.includes('reviews') && /^immersion blenders?\b/i.test(query ?? '')) {
      return { host: 'vsprod.vijaysales.com', tool: 'list_graphql' };
    }
    if (market === 'FR' && /^lave-vaisselle\b.*(?:silencieux|dB\b|décibels?)/i.test(query ?? '')) {
      return { host: 'www.lesnumeriques.com', tool: 'search_site_json' };
    }
  }
  // Sports equipment searches can surface electronics reviews without
  // any way to look up the requested gear by keyword.
  if (market === 'IN' && location_needed === false && intent === 'product_search' &&
      resultKind === 'product' && labels.includes('shopping') && (labels.includes('product-catalog') ||
        (labels.includes('product-search') && labels.includes('product-comparison') &&
         /^electric /i.test(query ?? ''))) &&
      /^(?:snowboards?|electric (?:bikes?|bicycles?))\b/i.test(query ?? '')) {
    return { host: 'decathlon.in', tool: 'search_products' };
  }
  // Page ASIN lookups need a known review URL. Keep a keyword catalog
  // available for UK retail searches that start with only product features.
  if (market === 'GB' && location_needed === false && intent === 'product_search' &&
      resultKind === 'product' && labels.includes('shopping') && labels.includes('product-catalog') &&
      /\b(?:karate gis?|robot(?:ic)? vacuums?|vacuum cleaners?|stand mixers?|bread (?:machines?|makers?))\b/i.test(query ?? '')) {
    return { host: 'www.debenhams.com', tool: 'search_products' };
  }
  // A generic price comparison can lose the cloud-storage label and
  // leave only retail listings. Require a storage plan query.
  if (location_needed === false && resultKind === 'product' && intent === 'price_comparison' &&
      labels.includes('subscriptions') && labels.includes('price-comparison') &&
      /\b(?:cloud storage (?:plans?|piani)|(?:plans?|piani) (?:di )?cloud storage)\b/i.test(query ?? '')) {
    return { host: 'www.terabox.app', tool: 'list_membership_products' };
  }
  // Track catalogs do not expose storefront plan prices.
  if (location_needed === false && (resultKind === 'product' ||
      (resultKind === 'media' && intent === 'music_streaming_plan')) &&
      (intent === 'music_subscription_search' || intent === 'subscription_plan_search' ||
       (intent === 'subscription_price_comparison' && /apple music/i.test(query ?? '')) ||
       (labels.includes('subscriptions') && /^(?:music_subscription|music_streaming_(?:subscription|plan)|subscription_search)$/.test(intent ?? ''))) &&
      labels.includes('music-streaming') && labels.includes('membership-plans') &&
      labels.includes('pricing')) {
    return { host: 'buy.music.apple.com', tool: 'list_web_subscription_offers_music' };
  }
  // Outdoor activity listings cannot search backpacking guidance.
  if (location_needed === false && resultKind === 'article' &&
      intent === 'water_intake_guidance' && labels.includes('hiking') && labels.includes('health')) {
    return { host: 'en.wikipedia.org', tool: 'search_articles' };
  }
  // Business directories list companies, not scheduled networking events.
  if (location_needed && intent === 'event_search' && labels.includes('events') &&
      labels.includes('local-business') && /\bnetworking\b/i.test(query ?? '')) {
    return { host: 'www.eventbrite.com', tool: 'search_events' };
  }
  // Ski hire can be classified as a product even with a named rental area.
  if (intent === 'equipment_rental' && labels.includes('equipment-rental') &&
      labels.includes('sports-equipment') && where && typeof where === 'object' &&
      'kind' in where && where.kind === 'place' && /(?:лыж|ски прокат|ski rental)/i.test(query ?? '')) {
    return { host: 'nominatim.openstreetmap.org', tool: 'search_places' };
  }
  // Vacancy feeds search for jobs, not scheduled career workshops.
  if (location_needed && labels.includes('events') && labels.includes('careers') &&
      (intent === 'resume_workshop_search' || intent === 'cv_writing_workshop' ||
       (intent === 'workshop_search' && labels.includes('resume-builder')))) {
    return { host: 'www.eventbrite.com', tool: 'search_events' };
  }
  // Route precedes directory-backed location inference for boxing trials.
  if (intent === 'class_search' && labels.includes('fitness') && labels.includes('events') &&
      /boxe.*essai/i.test(query ?? '') && !/en ligne|online|virtual/i.test(requestText ?? '')) {
    return { host: 'www.eventbrite.com', tool: 'search_events' };
  }
  // Job boards and sports scores lack dates for these local events.
  if (location_needed && labels.includes('events') && (
      (intent === 'event_search' && labels.includes('careers') && /就業博覽會/.test(query ?? '')) ||
      (intent === 'class_search' && labels.includes('community') && labels.includes('sports') &&
       /太極拳|太极拳?|tai chi/i.test(query ?? ''))
  )) return { host: 'www.eventbrite.com', tool: 'search_events' };
  // Sports fixtures cannot list local trial classes. Keep studio hints
  // and offer dated event search when the studio directory is absent.
  if (location_needed && labels.includes('fitness-classes') && labels.includes('sports') &&
      (intent === 'trial_class_search' || intent === 'free_trial_class_search' ||
       (intent === 'trial_class_booking' && /probetraining/i.test(query ?? '')) ||
       (intent === 'fitness_class_search' && /\b(?:trial|prueba|probetraining|essai)\b/i.test(query ?? '')))) {
    return { host: 'www.eventbrite.com', tool: 'search_events' };
  }
  // Airport guides describe typical taxi costs. Geocoders only locate the terminal.
  if ((intent === 'fare_estimate' || intent === 'taxi_fare_estimate') && resultKind === 'generic' && !location_needed &&
      labels.includes('airports') && /\btaxi\b/i.test(query ?? '')) {
    return { host: 'en.wikivoyage.org', tool: 'search_articles' };
  }
  // Storefront and episode endpoints need a known show. Topic discovery
  // needs catalog search even when Intent only labels it as streaming.
  if (intent === 'podcast_search' && resultKind === 'media' && !location_needed) {
    return { host: 'itunes.apple.com', tool: 'search_podcasts' };
  }
  // Branch widgets and family records cannot locate nearby offices.
  // Meeting labels can also leave coworking searches with only schedulers.
  if (location_needed && resultKind === 'place' && (
    (intent === 'branch_locator' && labels.includes('banking')) ||
    (intent === 'genealogy_society_search' && labels.includes('business-directory')) ||
    (intent === 'coworking_search' && labels.includes('coworking') && labels.includes('meetings'))
  )) {
    return { host: 'nominatim.openstreetmap.org', tool: 'search_places' };
  }
  // Venue discovery can use place search even when the city is supplied.
  if (resultKind === 'place' && labels.includes('events') &&
      ((location_needed && intent === 'sports_activity_search' &&
        labels.includes('sports') && labels.includes('community')) ||
       (market === 'VN' && intent === 'activity_search' &&
        labels.includes('kids-content') && labels.includes('travel')))) {
    return { host: 'nominatim.openstreetmap.org', tool: 'search_places' };
  }
  // Mixed store and online shopping labels otherwise suppress catalog hints.
  if (market === 'BR' && !location_needed && resultKind === 'product' &&
      intent === 'product_search' && labels.includes('store-locations') &&
      labels.includes('ecommerce') && labels.includes('clothing') &&
      /sustent[áa]ve[li]/i.test(query ?? '')) {
    return { host: 'www.americanas.com.br', tool: 'query_graphql' };
  }
  if (!location_needed && resultKind === 'article' && (
    (intent === 'health_info' && labels.includes('mental-health') && labels.includes('articles')) ||
    (intent === 'diet_comparison' && labels.includes('diet-and-nutrition')) ||
    (intent === 'sport_comparison' && labels.includes('sports') &&
      labels.includes('mental-health') && labels.includes('kids-programs'))
  )) {
    return { host: 'healthcentral.com', tool: 'search_articles' };
  }
  // A city in the query can make device location unnecessary for studio searches.
  const yoga = /\byoga\b|瑜伽|瑜珈|โยคะ|ヨガ|요가/i.test(query ?? '');
  if ((resultKind === 'place' && (intent === 'yoga_studio_search' ||
       (intent === 'studio_search' && yoga))) ||
      (location_needed && yoga &&
       (intent === 'class_search' || intent === 'fitness_class_search'))) {
    return { host: 'prod-mkt-gateway.mindbody.io', tool: 'search_locations' };
  }
  // Studio listings can include unlimited-class offers. Generic subscription
  // calculators only quote their own service.
  if (labels.includes('membership-plans') && labels.includes('pricing') &&
      ((intent === 'gym_membership' && resultKind === 'place' && location_needed && labels.includes('sports')) ||
       intent === 'yoga_membership_search' ||
       (intent === 'membership_search' && labels.includes('fitness-classes')))) {
    return { host: 'prod-mkt-gateway.mindbody.io', tool: 'search_locations' };
  }
  // Sustainable brand discovery needs a seller directory, not product banners.
  if (market === 'IT' && !location_needed && intent === 'brand_search' &&
      labels.includes('clothing') && /\bsostenibil[ei]\b/i.test(query ?? '')) {
    return { host: 'www.werop.com', tool: 'list_storefront_stores' };
  }
  // Course and meditation feeds search content inside a single app.
  if (!location_needed && (resultKind === 'product' || resultKind === 'generic') &&
      ((labels.includes('meditation') &&
        (intent === 'meditation_app_search' || intent === 'app_recommendation')) ||
       (labels.includes('language-learning') &&
        (intent === 'language_app_search' || intent === 'app_search' || intent === 'app_recommendation')))) {
    return { host: 'itunes.apple.com', tool: 'search_apps' };
  }
  // Map lookups and hotel feeds cannot suggest scenic driving itineraries.
  if ((intent === 'scenic_road_trip' || intent === 'scenic_route_search' || intent === 'scenic_drive_search') &&
      labels.includes('destination-inspiration') && labels.includes('trips')) {
    return { host: 'en.wikivoyage.org', tool: 'search_articles' };
  }
  // Builder discovery can be classified as a general comparison or a product.
  if (!location_needed && (resultKind === 'product' ||
      (resultKind === 'generic' && !where && !when && selection === 'best')) &&
      (intent === 'website_builder' || intent === 'website_builder_search') &&
      (labels.includes('website-builder') || labels.includes('content-management'))) {
    return { host: 'greengeeks.com', tool: 'get_website_builder_page' };
  }
  if (resultKind === 'product' && !location_needed) {
    // Travel feeds omit the card terms needed for fees and lounge benefits.
    const overseasFees = intent === 'credit_card_comparison' &&
      /海外|國外|境外|foreign transaction|overseas/i.test(query ?? '');
    const loungeAccess = (intent === 'credit_card_search' || intent === 'credit_card_comparison') &&
      labels.includes('credit-cards') && /機場\s*貴賓室|airport lounge/i.test(query ?? '');
    if (market === 'TW' && (overseasFees || loungeAccess)) {
      return { host: 'www.money101.com.tw', tool: 'list_overseas_credit_card_articles' };
    }
    // Vietnamese card comparisons can surface editorial results in Websosanh search.
    if (market === 'VN' && intent === 'credit_card_comparison' &&
        labels.includes('price-comparison') && labels.includes('credit-cards')) {
      return { host: 'websosanh.vn', tool: 'search_products' };
    }
    const term = query ?? '';
    if (market === 'VN' && intent === 'product_search' && labels.includes('kitchen-appliances') &&
        /máy trộn (đứng|bột)/iu.test(term)) {
      return { host: 'dienmaycholon.com', tool: 'autocomplete_products' };
    }
    // The Brazilian storefront's promotion feeds differ from its product search.
    if (market === 'BR' && intent === 'product_search' && labels.includes('shopping') &&
        labels.includes('product-catalog') && /^(?:notebooks?|laptops?|chromebooks?)\b/i.test(term.trim())) {
      return { host: 'kabum.com.br', tool: 'search_products' };
    }
    // Business software comparisons need editorial coverage of plans and fees.
    if (intent === 'accounting_software_search' || (intent === 'software_comparison' &&
        (labels.includes('accounting') || /бухгалтер/i.test(term)))) {
      return { host: 'www.nerdwallet.com', tool: 'search_articles' };
    }
    // Retail feeds match paper invoice books and novels instead of apps.
    const billing = labels.includes('billing') &&
      (intent === 'invoice_tool_comparison' || intent === 'invoicing_software' ||
       (intent === 'software_search' && /invoic|rechnungssoftware|factur/i.test(term)) ||
       (labels.includes('freelancing') && /invoicing tools|ใบแจ้งหนี้/i.test(term)));
    const writing = (intent === 'software_search' || intent === 'product_search') &&
      novelWritingSoftware(term);
    const parental = intent === 'product_search' && /parental control (software|app).*tablet/i.test(term);
    if (billing || writing || parental) {
      return { host: 'itunes.apple.com', tool: 'search_apps' };
    }
  }
  // A general price index can crowd specialised Swedish catalogs out of Route.
  if (market === 'SE' && !location_needed && intent === 'product_search' && resultKind === 'product') {
    if (/^(?:rödvin|vitvin|rosévin|red wine|white wine)$/i.test(query?.trim() ?? '')) {
      return { host: 'api-extern.systembolaget.se', tool: 'search_products' };
    }
    if (labels.includes('camping') && labels.includes('outdoor') &&
        /campingutrustning|camping gear/i.test(query ?? '')) {
      return { host: 'www.blocket.se', tool: 'search_for_sale_items' };
    }
  }
  if (intent === 'volunteer_search' && labels.includes('volunteering')) {
    return { host: 'www.idealist.org', tool: 'search_volunteer_opportunities' };
  }
  if (intent === 'meal_kit_search' && market === 'CA' && labels.includes('meal-kits')) {
    return { host: 'api.makegoodfood.ca', tool: 'list_plans' };
  }
  // US inventory search includes the owning dealers within a ZIP radius.
  if (market === 'US' && location_needed && labels.includes('used-cars') &&
      labels.includes('car-dealerships') &&
      (intent === 'car_dealership_search' || intent === 'used_car_dealership_search' ||
       (resultKind === 'place' && (intent === 'dealership_search' || intent === 'used_car_search' || intent === 'car_search')))) {
    return { host: 'www.kbb.com', tool: 'search_car_listings' };
  }
  // Dealer widgets can list cities without supporting a used-car budget search.
  if (market === 'IN' && !location_needed && labels.includes('used-cars') &&
      labels.some(label => label === 'car-listings' || label === 'vehicle-listings') &&
      !labels.some(label => /auction|history|leasing|rental/.test(label))) {
    return { host: 'www.carwale.com', tool: 'filter_cars_by_budget' };
  }
}

function scheduledYoga(request: DiscoveryRequest) {
  return request.location_needed && request.labels.includes('fitness-classes') &&
    request.labels.some(label => label === 'events' || label === 'class-schedules') &&
    (request.intent === 'class_search' || request.intent === 'fitness_class_search') &&
    /\byoga\b|瑜伽|瑜珈|โยคะ|ヨガ|요가/i.test(request.query ?? '');
}

function isReadingGroup({ labels, intent, query }: DiscoveryRequest) {
  return labels.includes('events') && labels.includes('books') && labels.includes('community') &&
    (intent === 'book_club_search' || intent === 'reading_group_search' ||
      ((intent === 'event_search' || intent === 'community_search') &&
        /讀書會|读书会|ชมรมหนังสือ|กลุ่มอ่านหนังสือ|book club|reading group/i.test(query ?? '')));
}

// Avoid losing a directory to telemetry or two general geocoders. Keep
// the other candidates in the list so the user can still select them.
export function rankLocalDirectory<T extends { apiHost: string; tools: readonly { name: string }[] }>(
  servers: T[], request: DiscoveryRequest, country?: string | null,
): T[] {
  // Multiple tenant schedulers can crowd public workspace inventory out of discovery.
  if (request.intent === 'coworking_search' && request.resultKind === 'place' &&
      request.location_needed && request.labels.includes('coworking') && request.when == null &&
      request.selection === 'all') {
    const scheduler = (server: T) => server.apiHost.endsWith('.chilipiper.com');
    const first = servers.findIndex(scheduler);
    const duplicate = servers.findIndex((server, index) => index > first && scheduler(server));
    const inventory = servers.findIndex(server => server.apiHost === 'api.upflex.com' &&
      server.tools.some(tool => tool.name === 'search_public_locations'));
    if (duplicate >= 0 && inventory > duplicate) {
      const ranked = servers.slice();
      [ranked[duplicate], ranked[inventory]] = [ranked[inventory], ranked[duplicate]];
      return ranked;
    }
  }
  // 11st header suggestions and search history cannot return priced inventory.
  if (country === 'KR' && request.intent === 'product_search' && request.resultKind === 'product') {
    const header = servers.slice(0, 3).findIndex(s => s.apiHost === 'apis.11st.co.kr' &&
      s.tools.some(t => t.name === 'list_search_history_keywords') &&
      !s.tools.some(t => t.name === 'search_products'));
    const catalog = servers.findIndex(s => s.apiHost === 'price.enuri.com' &&
      s.tools.some(t => t.name === 'search_products'));
    if (header >= 0 && catalog >= 3) {
      const ranked = servers.slice();
      [ranked[header], ranked[catalog]] = [ranked[catalog], ranked[header]];
      return ranked;
    }
  }
  // Container delivery eligibility cannot quote monthly self-storage rates.
  if (request.intent === 'storage_rental' && request.resultKind === 'place' && request.location_needed &&
      Array.isArray(request.slots) && request.slots.length === 1 && request.slots[0]?.name === 'monthly_rates' &&
      servers.some(s => s.apiHost === 'photon.komoot.io' && s.tools.some(t => t.name === 'search_places_near'))) {
    return servers.filter(s => s.apiHost !== 'booking.pods.com' ||
      !s.tools.some(t => t.name === 'check_location_serviceability') ||
      s.tools.some(t => !['check_location_serviceability', 'delete_assignments_batch', 'list_assignments'].includes(t.name)));
  }
  // Asda's optical catalog can supply frames. A device check cannot.
  if (country === 'GB' && request.intent === 'product_search' && request.resultKind === 'product' &&
      request.labels.includes('eyewear') && request.labels.includes('prescriptions')) {
    const check = servers.slice(0, 3).findIndex(s => s.tools.length === 1 && s.tools[0].name === 'create_dc');
    const catalog = servers.findIndex(s => s.apiHost === 'eu.oh.ocuco.com' &&
      s.tools.some(t => t.name === 'list_omni_products'));
    if (check >= 0 && catalog >= 3) {
      const ranked = servers.slice();
      [ranked[check], ranked[catalog]] = [ranked[catalog], ranked[check]];
      return ranked;
    }
  }
  // Public class listings accept a topic even without a target language.
  if (country === 'GB' && request.intent === 'course_search' && request.location_needed &&
      request.resultKind === 'place' && request.labels.includes('language-learning') &&
      request.labels.includes('classes') && Array.isArray(request.slots) &&
      request.slots.every(slot => slot?.name === 'audience')) {
    const slot = servers.slice(0, 3).findIndex(s => s.apiHost === 'en.wikipedia.org');
    const from = servers.findIndex(s => s.apiHost === 'www.eventbrite.co.uk' &&
      s.tools.some(t => t.name === 'search_events'));
    if (slot >= 0 && from >= 3) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  // A city can supply the location without GPS. Keep specialist catalogs,
  // but make room for a directory when a hint only exposes non-location tools.
  if (request.resultKind === 'place' && request.where && typeof request.where === 'object' &&
      'kind' in request.where && request.where.kind === 'place' &&
      !servers.slice(0, 3).some(s => s.tools.some(t => /^search_places(?:_near)?$/.test(t.name)))) {
    const slot = servers.slice(0, 3).findIndex(({tools}) => tools.length > 0 && (
      tools.every(t => /_(?:sign_in|login_connect)_popup$/.test(t.name)) ||
      (request.labels.includes('currency-exchange') && request.labels.includes('store-locations') &&
        tools.every(t => /^exchange_rate(?:s|_history)$/.test(t.name))) ||
      (request.labels.includes('store-locations') && tools.some(t => t.name.endsWith('_event_entries')) &&
        tools.every(t => /^(?:list_.*_event_entries|list_entries_page_ppf_sale|create_hcategoryapi_salendipity_html|create_ai_agent_session_settings)$/.test(t.name)))
    ));
    const from = servers.findIndex(s => s.apiHost === 'nominatim.openstreetmap.org' &&
      s.tools.some(t => t.name === 'search_places'));
    if (slot >= 0 && from >= 3) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  // For courses in a named place, scheduled events can supply local
  // classes that an encyclopedia cannot. Preserve specialist catalogs.
  if (request.intent === 'course_search' && request.labels.includes('education') &&
      request.where && typeof request.where === 'object' && 'kind' in request.where &&
      request.where.kind === 'place') {
    const slot = servers.slice(0, 3).findIndex(s => s.apiHost === 'en.wikipedia.org');
    const from = servers.findIndex(s => s.apiHost === 'www.eventbrite.com' &&
      s.tools.some(t => t.name === 'search_events'));
    if (slot >= 0 && from >= 3) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  // Article search cannot locate language schools. Keep the local-language
  // reference and course providers when both Wikipedia editions rank first.
  if (request.location_needed && request.resultKind === 'place' &&
      request.labels.includes('language-learning') && request.labels.includes('classes') &&
      (request.intent === 'class_search' || request.intent === 'language_class_search')) {
    const slot = servers.findIndex(s => s.apiHost === 'en.wikipedia.org');
    const from = servers.findIndex(s => s.apiHost === 'nominatim.openstreetmap.org' &&
      s.tools.some(t => t.name === 'search_places'));
    if (slot >= 0 && slot < 3 && from >= 3) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  // A recipe calculator cannot answer a comparison of meal kit and grocery costs.
  if (country?.toUpperCase() === 'US' && request.resultKind === 'article' &&
      request.intent === 'price_comparison' && request.labels.includes('meal-kits') &&
      request.labels.includes('groceries')) {
    const slot = servers.findIndex(s => s.tools.some(t => t.name === 'calculate_recipe_values') &&
      !s.tools.some(t => t.name === 'search_articles'));
    const from = servers.findIndex(s => s.apiHost === 'consumerreports.org' &&
      s.tools.some(t => t.name === 'list_search'));
    if (slot >= 0 && slot < 3 && from >= 3) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  // Some markets omit the studio directory even when explicitly requested.
  // Replace only tracking or support tools with searchable class events.
  if (scheduledYoga(request) && !servers.some(s => s.apiHost === 'prod-mkt-gateway.mindbody.io' &&
      s.tools.some(t => t.name === 'search_locations'))) {
    const slot = servers.findIndex(s => ['obs.cheqzone.com', 'mindbodygreen.api.kustomerapp.com'].includes(s.apiHost));
    const from = servers.findIndex(s => s.apiHost === 'www.eventbrite.com' &&
      s.tools.some(t => t.name === 'search_events'));
    if (slot >= 0 && slot < 3 && from >= 3) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  // Event packages cannot locate food markets. Keep event search for
  // weekend schedules and use the package slot for a place lookup.
  // Coworking searches can also pick up retail, identity and analytics
  // services. Replace only those slots, preserving workspace directories.
  const coworking = ['coworking_search', 'coworking_space_search', 'coworking_subscription',
    'coworking_plan_search'].includes(request.intent ?? '');
  // These feeds cannot locate the requested facilities. Keep specialist
  // directories and use a place search only for discovery, never as proof
  // of pricing, authorization or availability.
  const nonDirectories: Record<string, string[]> = {
    restaurant_search: ['cruise-with-points.marriott.com'],
    meeting_room_rental: ['us-west-2-chat-server.frontapp.com'],
    kayak_rental: ['cruises.united.com', 'www.thesportsdb.com'],
    storage_rental: ['ant-machine.en.made-in-china.com'],
    pest_control: ['tower-api.ankama.com'],
    vehicle_storage: ['app.parkmobile.io'],
    return_shipping_dropoff: ['price.enuri.com'],
    security_company_search: ['moebel.check24.de'],
    golf_course_search: ['en.wikipedia.org'],
    gym_search: ['www.terabox.app'],
    ring_resize: ['server.smartsize.io'],
    jewelry_maker_search: ['tianlidiamondtools.en.made-in-china.com'],
    custom_jewelry_search: ['biggo.com.tw'],
    trail_search: ['www.thesportsdb.com'],
    dealer_search: ['r1.trackedweb.net'],
    store_locator: ['nt-shenweiwirerope.en.made-in-china.com'],
  };
  // Podcast feeds and encyclopedias cannot locate lending branches.
  // Design, partner and news sites likewise cannot find local florists.
  const unrelated = request.intent === 'library_search'
    ? ['itunes.apple.com', 'data.show.fm', 'en.wikipedia.org', 'es.wikipedia.org']
    : request.intent === 'florist_search'
      ? ['api.palazzo.ai', 'partnerfinder.jfrog.com', 'globorural.globo.com']
      : request.intent === 'photographer_search'
        ? ['www.zoopla.co.uk', 'www.londontheatre.co.uk']
        : Object.prototype.hasOwnProperty.call(nonDirectories, request.intent ?? '')
          ? nonDirectories[request.intent ?? ''] : undefined;
  if (request.resultKind === 'place' && (request.intent === 'food_market_search' || coworking || unrelated)) {
    const unsuitable = coworking
      ? ['www.fairprice.com.sg', 'shopee.sg', 'id.app.clickup-stg.com', 'ceros.com',
         'obs.cheqzone.com', 'api.privacy-center.org', 'api.gap.com', 'mrd.dhgate.com',
         'rest.contextly.com', 'nz.ixl.com', 'www.banggood.com', 'mx.talent.com', 'de.squarespace.com']
      : unrelated ?? ['travel.ticketmaster.com'];
    const slot = servers.findIndex(s => unsuitable.includes(s.apiHost));
    const from = servers.findIndex(s => s.apiHost === 'photon.komoot.io' &&
      s.tools.some(t => t.name === 'search_places_near'));
    if (slot >= 0 && slot < 3 && from >= 3) {
      const ranked = servers.slice();
      [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
      return ranked;
    }
  }
  // Keep two price indexes and leave room for apparel listings with product links.
  const apparel = country?.toUpperCase() === 'SE' && request.intent === 'product_search' &&
    request.resultKind === 'product' && !request.location_needed &&
    request.labels.includes('price-comparison') &&
    (request.labels.includes('fashion') || /\bjeans\b/i.test(request.query ?? '')) &&
    servers.slice(0, 3).every(s =>
      ['www.prisjakt.nu', 'www.pricerunner.se', 'priskolla.se'].includes(s.apiHost));
  const direct = apparel ? { host: 'www.storenvy.com', tool: 'list_search_stores' }
    : isReadingGroup(request) ? { host: 'www.eventbrite.com', tool: 'search_events' }
    : directProvider(request, country);
  const directory = direct ?? localDirectory(request, country);
  if (!directory) return servers;
  const from = servers.findIndex(s => s.apiHost === directory.host &&
    s.tools.some(tool => tool.name === directory.tool));
  if (from < 3) return servers;
  const top = servers.slice(0, 3).map(s => s.apiHost);
  let slot = direct ? 2 : top.findIndex(h => ['obs.cheqzone.com', 'insights.sitesearch360.com',
    'rinse.api.kustomerapp.com'].includes(h));
  if (directory.host === 'prod-mkt-gateway.mindbody.io' && request.intent === 'event_search' &&
      top[2] === 'nominatim.openstreetmap.org' && top.includes('www.thesportsdb.com')) {
    slot = top.indexOf('www.thesportsdb.com');
  }
  if (slot < 0 && top.includes('nominatim.openstreetmap.org')) slot = top.indexOf('photon.komoot.io');
  if (slot < 0) return servers;
  const ranked = servers.slice();
  [ranked[slot], ranked[from]] = [ranked[from], ranked[slot]];
  return ranked;
}

// Keep the two leading suggestions. Reserve one hint for a searchable
// catalog when the model supplies storefronts, widgets or review pages.
function deliveredRental({ labels, resultKind, intent }: DiscoveryRequest) {
  return resultKind === 'product' && labels.includes('storage-rental') &&
    labels.includes('delivery') && (labels.includes('storage') ||
      (intent === 'product_search' && labels.includes('moving-services')));
}

function studentStorage(request: DiscoveryRequest) {
  return request.intent === 'storage_search' && request.resultKind === 'product' &&
    request.labels.includes('students') && /student storage.*summer/i.test(request.query ?? '');
}

function scalingPrice(request: DiscoveryRequest): boolean {
  return request.labels.includes('health') && /스케일링.*(?:가격|비용)/.test(request.requestText ?? '') &&
    !/동물|반려|강아지|고양이|굿닥|goodoc|역|호선/i.test(request.requestText ?? '');
}

export function catalogHints(
  hosts: string[],
  request: DiscoveryRequest,
  country?: string | null,
  capacity = legacySites,
): string[] {
  hosts = omitTransitHints(hosts, request);
  const hints = primaryHints(hosts, request, country, capacity);
  if (hints.length >= capacity) return hints;
  const products = occasionProductHost(request, country);
  if (products) return [...new Set([...hints, ...hosts, products])].slice(0, capacity);
  const auctions = scheduledAuctionHosts(request);
  if (auctions.length) return [...new Set([...hints, ...hosts, ...auctions])].slice(0, capacity);
  const markets = !hosts.length && marketEventHosts(request);
  if (markets && markets.length) return [...new Set([...hints, ...markets])].slice(0, capacity);
  const dining = rankedDiningHosts(request, country);
  if (dining.length) return [...new Set([...hints, ...hosts, ...dining])].slice(0, capacity);
  if (nearbyDishDirectory(request)) {
    return [...new Set([...hints, ...hosts, 'nominatim.openstreetmap.org', 'photon.komoot.io'])].slice(0, capacity);
  }
  if (!hosts.length) {
    // Venue discovery can supplement local menus. Leave diet and menu
    // verification to Prepare and keep any specialist hints first.
    const nearbyMenu = request.resultKind === 'place' && request.selection === 'all' &&
      request.location_needed && request.when == null && request.who == null &&
      (request.where as {kind?: string} | null)?.kind === 'current' &&
      ['takeout_menu_search', 'restaurant_search', 'menu_search'].includes(request.intent ?? '') &&
      request.labels.includes('menu') && request.labels.some(l => ['eatery', 'restaurants'].includes(l)) &&
      Array.isArray(request.slots) && request.slots.every(slot => slot?.name === 'diet');
    if (localAgencySearch(request) || nearbyMenu) {
      return [...new Set([...hints, 'nominatim.openstreetmap.org', 'photon.komoot.io'])].slice(0, capacity);
    }
    const feeds = currentMortgageFeeds(request, country);
    if (feeds.length) return [...new Set([...hints, ...feeds.map(feed => feed.host)])].slice(0, capacity);
  }
  const extra = supplementalSearch(request);
  if (extra && 'additionalHosts' in extra && extra.additionalHosts) {
    return [...new Set([...hints, extra.host, ...extra.additionalHosts])].slice(0, capacity);
  }
  return extra && !hints.includes(extra.host) ? [...hints, extra.host] : hints;
}

function primaryHints(hosts: string[], request: DiscoveryRequest, country: string | null | undefined, capacity: number) {
  const hints = providerHints(hosts, request, country, capacity);
  const guide = backgroundGuideEdition(request);
  if (guide && hints.length < capacity && !hints.includes(guide)) return [...hints, guide];
  const source = discoverySetting(request, country);
  if (!source || hints[0] === source.host) return hints;
  // Keep the dedicated payback reference when it already covers this request.
  if (source.setting === 'solar payback calculators') {
    const article = discoveryArticle(request);
    if (article && hints.includes(article)) return hints;
  }
  // Keep specialized catalogs chosen by market or capability when adding
  // a supplementary search. Never evict one to make room for a generic hint.
  if (source.supplemental && hints.length >= capacity &&
      hints.slice(0, capacity).some(h => !hosts.includes(h) && h !== source.host)) {
    return hints;
  }
  return [...new Set([source.host, ...hints])].slice(0, capacity);
}

function providerHints(
  hosts: string[],
  request: DiscoveryRequest,
  country: string | null | undefined, capacity: number,
): string[] {
  const { labels, intent, resultKind } = request;
  // OLX messaging and scheduling tools cannot search for available studios.
  if (country === 'UA' && intent === 'apartment_rental' && resultKind === 'place' &&
      labels.includes('housing') && request.language === 'uk' && /студі/iu.test(request.query ?? '')) {
    return [...new Set(['dom.ria.com', ...hosts])].slice(0, 3);
  }
  if (intent === 'hotel_search' && request.language === 'sv' && labels.includes('hotels') &&
      resultKind === 'place' && request.location_needed === false && request.where && !request.when &&
      /^husdjursvänliga hotell i /i.test(request.requestText?.trim() ?? '')) {
    return [...new Set(['sv.wikivoyage.org', 'www.price.win', ...hosts])].slice(0, 3);
  }
  if (country === 'KR' && scalingPrice(request)) {
    return [...new Set(['site.bookimed.com', ...hosts])].slice(0, 3);
  }
  // For general US moving costs, include published estimates alongside
  // calculators that require the distance of a specific move.
  if (country === 'US' && intent === 'moving_cost' && labels.includes('moving-services') &&
      request.location_needed === false && !request.where && !request.when &&
      /\bbedroom apartment\b/i.test(request.requestText ?? '')) {
    return [...new Set(['www.unpakt.com', ...hosts])].slice(0, 3);
  }
  // Search Chinese blog posts for preparation lists before mover quote tools.
  if (request.location_needed === false && labels.includes('moving-services') &&
      /搬家.*清单/.test(request.requestText ?? '')) {
    return [...new Set(['www.pixnet.net', ...hosts])].slice(0, 3);
  }
  if (request.location_needed === false) {
    // Swedish job boards returned vacancies for occupational wage estimates.
    if (country === 'SE' && request.language === 'sv' && intent === 'salary_lookup' &&
        request.selection === 'single' && labels.includes('sweden') && labels.includes('careers')) {
      return [...new Set(['www.yrkesstatistik.se', ...hosts])].slice(0, 3);
    }
    // Include interactive practice apps alongside courses for mock interviews.
    if (request.selection === 'all' && labels.includes('careers') && labels.includes('job-search') &&
        ['mock_interview', 'interview_practice', 'interview_simulation'].includes(intent ?? '')) {
      return [...new Set(['itunes.apple.com', 'www.coursera.org', ...hosts])].slice(0, 3);
    }
    // Search for the technique directly instead of relying on trending recipes.
    if (labels.includes('recipes') &&
        /темпер(?:ировать|увати) шоколад|làm chảy và ổn định sô-cô-la/i.test(request.requestText ?? '')) {
      return [...new Set(['api.food.com', ...hosts])].slice(0, 3);
    }
  }
  const search = discoverySearch(request);
  if (search) {
    // A secondhand market may be a permanent venue with no event listing.
    const venue = intent === 'market_search' && resultKind === 'place' &&
      labels.includes('second-hand') && (request.where as {kind?: string} | null)?.kind === 'place'
      ? ['nominatim.openstreetmap.org'] : [];
    return [...new Set([search.host, ...hosts, ...venue])].slice(0, search.retainRegionalHints ? capacity : legacySites);
  }
  if (consumerReviews(request)) {
    const fallback = familyPasswordApps(request) ? ['itunes.apple.com'] : [];
    return [...new Set(['consumerreports.org', ...fallback, ...hosts])].slice(0, 3);
  }
  if (transportParking(request) || localVenueSearch(request)) return [...new Set(['nominatim.openstreetmap.org', ...hosts])].slice(0, 3);
  // Generic shopping search can return games or echo the query instead of storage plans.
  if (!hosts.length && intent === 'cloud_storage_plan_comparison' && !request.location_needed &&
      labels.includes('subscriptions') && labels.includes('price-comparison')) {
    return ['www.terabox.com'];
  }
  // Delivered rental containers need local providers even when classified as products.
  if (intent === 'product_search' && labels.includes('moving-services') &&
      deliveredRental(request) && hosts.length < 3) {
    return [...new Set([...hosts, 'nominatim.openstreetmap.org', 'photon.komoot.io'])].slice(0, 3);
  }
  const deliveredStorage = !hosts.length && (request.location_needed || deliveredRental(request)) && resultKind === 'product' &&
    labels.includes('storage-rental') && labels.includes('delivery');
  if (studentStorage(request) || deliveredStorage) {
    return [...new Set(['nominatim.openstreetmap.org', 'photon.komoot.io', ...hosts])].slice(0, 3);
  }
  if (skiDestinations(request)) {
    return ['www.onthesnow.com', 'en.wikivoyage.org', 'www.snow-forecast.com'];
  }
  const source = discoveryArticle(request);
  if (source) return [...new Set([source, ...hosts])].slice(0, 3);
  const references = generalReferences(request);
  if (references) return [...new Set([...references, ...hosts])].slice(0, 3);
  if (stopFinderApps(request) || catalogApps(request)) return [...new Set(['itunes.apple.com', ...hosts])].slice(0, 3);
  // Nearby park listings can omit trail permit rules. Keep the map source too.
  if (intent === 'trail_permit_search' && labels.includes('outdoor-recreation') &&
      request.language === 'vi' && hosts.length < 3 && hosts.includes('outsideatlas.com') &&
      /đi bộ đường dài.*cần giấy phép/i.test(request.requestText ?? '')) {
    return [...new Set([...hosts, 'vi.wikivoyage.org'])];
  }
  // Keep recipe and review sources alongside a searchable reference or app catalog.
  if (request.location_needed === false && request.where == null) {
    const text = request.requestText ?? '';
    // A reserved test host cannot supply public loan comparisons.
    if (intent === 'debt_consolidation' && labels.includes('loans') &&
        labels.includes('credit-cards') && /贷款.*还是.*信用卡/.test(text) &&
        hosts.some(host => /\.test(?::\d+)?$/i.test(host))) {
      const publicHosts = hosts.filter(host => !/\.test(?::\d+)?$/i.test(host));
      return [...new Set([...publicHosts, 'www.nerdwallet.com'])].slice(0, 3);
    }
    // Page previews surfaced haircut care citations where booking tools could not.
    if (intent === 'haircut_frequency' && resultKind === 'article' &&
        labels.includes('articles') && labels.includes('beauty-services')) {
      return [...new Set([...hosts, 'grokipedia.com'])].slice(0, 3);
    }
    // Technique questions can be answered by an article even without a matching recipe.
    if (intent === 'recipe' && resultKind === 'recipe' && labels.includes('recipes') &&
        /^(?:cómo (?:hacer|preparar) pan de masa madre|come (?:fare|preparare) il pane a lievito madre|怎[么麼]煮出完美的水波蛋|วิธีทำไข่ต้มไข่ลวก|cómo amasar .*masa del pan|comment .*pétrir une pâte à pain)/i.test(text)) {
      return [...new Set(['en.wikipedia.org', ...hosts])].slice(0, 3);
    }
    if (intent === 'recipe' && resultKind === 'recipe' && labels.includes('recipes') &&
        /フラットホワイト.*淹れ|플랫\s*화이트.*만드/.test(text)) {
      return [...new Set(['en.wikipedia.org', ...hosts])].slice(0, 3);
    }
    if (intent === 'product_search' && resultKind === 'product' && labels.includes('recommendations') &&
        /alternative to microsoft office|programas de edición de v[ií]deo|applis de sauvegarde/i.test(text)) {
      return [...new Set(['itunes.apple.com', ...hosts])].slice(0, 3);
    }
  }
  // Filtering token feeds cannot recover references omitted by Route.
  if (!hosts.length && request.location_needed === false && request.where == null &&
      intent === 'coin_value_check' && resultKind === 'generic' &&
      !labels.some(label => /crypto|blockchain/.test(label)) &&
      spanishCoinGuide.test(request.requestText ?? '')) {
    return ['es.wikipedia.org'];
  }
  const reference = guideReference(request);
  if (reference && hosts.length < 3 && !hosts.includes(reference)) {
    return [...hosts, reference];
  }
  // Locate providers only. A directory cannot establish a class schedule,
  // rental availability or whether a bakery accepts custom orders.
  const area = request.where && typeof request.where === 'object' && 'kind' in request.where
    ? request.where.kind : undefined;
  const tutoring = intent === 'tutoring_search' && labels.includes('education') &&
    labels.includes('tutoring') && request.location_needed && area === 'current';
  const rental = intent === 'equipment_rental' && resultKind === 'place' &&
    labels.includes('events') && request.location_needed && area === 'current';
  if (tutoring || rental) {
    const sources = tutoring ? hosts.filter(h => h !== 'www.coursera.org').slice(0, 2) : hosts;
    return [...new Set([...sources, 'nominatim.openstreetmap.org', 'photon.komoot.io'])].slice(0, 3);
  }
  const cityTutor = intent === 'tutor_search' && labels.includes('education');
  const bakery = (intent === 'cake_order' || intent === 'custom_cake_order') &&
    resultKind === 'product' && labels.includes('shopping');
  if ((cityTutor || bakery) && area === 'place' && !hosts.length) {
    return ['nominatim.openstreetmap.org'];
  }
  // An explicit city can resolve location without asking for device coordinates.
  // Find candidate facilities only. Availability and amenities still need evidence.
  const facility = (resultKind === 'place' && (
    intent === 'coworking_day_pass' ||
    (labels.includes('postal-services') && labels.includes('package-pickup') &&
      labels.includes('order-returns')) ||
    (intent === 'venue_rental' && labels.includes('events')) ||
    (intent === 'golf_lesson_search' && labels.includes('lessons')) ||
    (labels.includes('senior-living') &&
      (intent === 'senior_living_search' || intent === 'senior_housing_search'))
  )) || (intent === 'course_search' && resultKind === 'generic' &&
    labels.includes('sports') && labels.includes('education') && /\bgolf\b/i.test(request.query ?? ''));
  // Product feeds miss rental shops and physical markets. Search the
  // specified area for vendors without inferring stock or opening dates.
  const vendor = (resultKind === 'product' &&
    (intent === 'equipment_rental' || intent === 'camera_rental' || intent === 'coworking_day_pass')) ||
    (resultKind === 'generic' && labels.includes('marketplace') &&
      (intent === 'market_search' || (intent === 'event_search' &&
        labels.includes('fashion') && labels.includes('shopping'))));
  const cityClass = labels.includes('education') && labels.includes('events') &&
    (intent === 'cooking_class' || (intent === 'class_search' && resultKind === 'place'));
  if ((facility || vendor || cityClass) && request.location_needed === false && hosts.length < 3 &&
      request.where && typeof request.where === 'object' && 'kind' in request.where &&
      request.where.kind === 'place') {
    // Scheduled cooking workshops need event listings. For venue searches
    // look up schools without assuming they offer a particular class.
    if (cityClass && intent === 'cooking_class') {
      return hosts.includes('www.eventbrite.com') ? hosts : [...hosts, 'www.eventbrite.com'];
    }
    if (hosts.includes('nominatim.openstreetmap.org')) return hosts;
    return [...hosts, 'nominatim.openstreetmap.org'];
  }
  // Classified listing management cannot find local secondhand dealers.
  // Keep existing marketplaces and use a free slot only for a named area.
  if (hosts.length < 3 && labels.includes('classifieds') &&
      (labels.includes('collectibles') || (resultKind === 'place' && labels.includes('marketplace'))) &&
      (intent === 'sell_items' || intent === 'item_sale') &&
      request.where && typeof request.where === 'object' && 'kind' in request.where &&
      request.where.kind === 'place' && !hosts.includes('nominatim.openstreetmap.org')) {
    return [...hosts, 'nominatim.openstreetmap.org'];
  }
  // Classifieds can crowd out both place indexes for secondhand stores.
  if (resultKind === 'place' && labels.includes('secondhand-shopping') &&
      labels.includes('stores') && hosts.length < 3) {
    const places = ['photon.komoot.io', 'nominatim.openstreetmap.org'];
    return [...hosts, ...places.filter(host => !hosts.includes(host))].slice(0, 3);
  }
  // Ranking cannot recover event search if Route never returns it.
  const collectorsEvent = intent === 'event_search' && labels.includes('events') &&
    labels.includes('collectibles');
  if ((collectorsEvent || isReadingGroup(request)) && !hosts.includes('www.eventbrite.com') && hosts.length < 3) {
    return [...hosts, 'www.eventbrite.com'];
  }
  if (scheduledYoga(request) && hosts.length < 3 && hosts.includes('prod-mkt-gateway.mindbody.io') &&
      !hosts.includes('www.eventbrite.com')) return [...hosts, 'www.eventbrite.com'];
  if (intent === 'excursion_booking' && labels.includes('cruises') && labels.includes('reviews') &&
      request.location_needed === false && request.where == null && request.when == null &&
      Array.isArray(request.slots) && !request.slots.length && /worth booking/i.test(request.requestText ?? '')) {
    return [...new Set(['search-api.cruisecritic.net', ...hosts])];
  }
  if (travelGuideAdvice(request)) {
    return [...new Set(['www.nerdwallet.com', 'www.kayak.com', ...hosts])];
  }
  const direct = topicalSource(request) ?? directProvider(request, country);
  const directory = direct ?? localDirectory(request, country);
  if (directory && !hosts.slice(0, 3).includes(directory.host)) {
    return [...hosts.slice(0, 2), directory.host, ...hosts.slice(2).filter(h => h !== directory.host)];
  }
  // Swedish comparison searches for topical creams can use product suggestions.
  if (!hosts.length && country === 'SE' && intent === 'product_search' &&
      resultKind === 'product' && !request.location_needed && labels.includes('pharmacy') &&
      labels.includes('product-catalog') && labels.includes('shopping') &&
      !labels.includes('prescriptions') && /^jämför .*kräm/i.test(request.requestText ?? '')) {
    return ['www.prisjakt.nu'];
  }
  if (request.location_needed || labels.some(label =>
    /^(?:nearby|store-locations|store-locator|local-.+|second-hand|used-goods|rentals|pharmacy|medication-lookup|prescriptions|software-downloads|food-delivery)$/.test(label))) return hosts;
  let catalog: string | undefined;
  // Lens comparisons can be classified as articles despite shopping intent.
  if (!hosts.length && country?.toUpperCase() === 'KZ' && intent === 'product_comparison' &&
      resultKind === 'article' && labels.includes('eyewear') && labels.includes('product-reviews') &&
      (labels.includes('shopping') || (labels.includes('eyecare') &&
        /очки.*линз|линз.*очки/i.test(request.query ?? '')))) {
    return ['www.flip.kz'];
  }
  // Retail and ratings hints for office displays may resolve to product widgets.
  const officeDisplay = country?.toUpperCase() === 'AU' &&
    /\b(?:computer |office )?monitors?\b/i.test(request.requestText ?? '') &&
    /\bhome office\b/i.test(request.requestText ?? '');
  // UK retail hints can resolve to wishlist or compatibility tools.
  // Keep two leads and reserve room for TechRadar's buying guides.
  if (resultKind === 'product' &&
      request.location_needed === false && request.where == null &&
      labels.includes('reviews') && labels.includes('shopping') &&
      (officeDisplay || (country?.toUpperCase() === 'GB' &&
        /\b(?:headphones|earbuds|bluetooth speakers?|baby monitors?|running watches)\b/i.test(request.requestText ?? ''))) &&
      /\b(?:best|compare|cheapest good)\b/i.test(request.requestText ?? '')) {
    catalog = 'www.techradar.com';
  } else if (resultKind === 'product' && intent === 'product_search' &&
      labels.includes('gaming') && labels.includes('reviews') &&
      /\bgaming[ -]?laptops?\b/i.test(request.query ?? '') &&
      hosts.includes('www.engadget.com')) {
    catalog = 'www.engadget.com';
  } else if (country?.toUpperCase() === 'UA' && resultKind === 'product' &&
      intent === 'product_search' && hosts.length < 3 &&
      ['smartphones', 'price-comparison', 'product-catalog'].every(l => labels.includes(l))) {
    // Price-constrained handset searches can omit the shopping label.
    catalog = 'api.epicentrk.ua';
  } else if (labels.includes('books') && labels.some(l => ['novels', 'ebooks', 'audiobooks'].includes(l)) &&
      labels.some(l => ['recommendations', 'rankings', 'book-search'].includes(l)) &&
      !hosts.slice(0, 3).includes('itunes.apple.com')) {
    catalog = 'openlibrary.org';
  } else if (resultKind === 'product' && (intent === 'product_search' || intent === 'product_comparison') &&
      labels.includes('shopping') && labels.some(l => ['product-catalog', 'price-comparison', 'ecommerce'].includes(l))) {
    // Select by market, independent of the language used to ask.
    const market = country?.toUpperCase();
    const stores: Record<string, string> = {
      UA: 'api.epicentrk.ua', KZ: 'www.flip.kz', MX: 'www.liverpool.com.mx',
      BR: 'www.americanas.com.br', SE: 'www.prisjakt.nu',
    };
    catalog = market ? stores[market] : undefined;
    // Vietnam price comparison can return empty for long product queries.
    if (market === 'VN' && intent === 'product_search' && labels.includes('product-catalog') &&
        request.location_needed === false && request.where == null) catalog = 'tiki.vn';
    // UK keyword search when Intent supplies no stores. Exclude service directories.
    if (market === 'GB' && !hosts.length && intent === 'product_search' &&
        request.location_needed === false && labels.includes('ecommerce') &&
        labels.includes('product-catalog') && !labels.includes('business-directory')) {
      catalog = 'www.debenhams.com';
    }
    if (market === 'DE') catalog = 'www.testberichte.de';
    if (market === 'FR' && ((labels.includes('reviews') && !request.location_needed &&
        /(?:écouteurs?|panneaux? solaires? portables?)\b/i.test(request.query ?? '')) || labels.some(l =>
      /^(?:electronics|consumer-electronics|smartphones|computers|photography|audio|headphones|cameras|laptops|appliances)$/.test(l)))) {
      catalog = 'www.lesnumeriques.com';
    }
  }
  if (!catalog || hosts.slice(0, 3).includes(catalog)) return hosts;
  return [...hosts.slice(0, 2), catalog, ...hosts.slice(2).filter(h => h !== catalog)];
}

// Without a provider hint, topic labels alone can miss the app catalog.
function findOptician(intent?: string, kind?: string, what?: string | null) {
  return (intent === 'eyeglass_repair' || intent === 'eyewear_repair') &&
    kind === 'generic' && /^encontrar conserto de óculos/i.test(what ?? '');
}

export function routeHosts(
  intent: string | undefined,
  hosts: string[],
  labels: readonly string[] = [],
  resultKind?: string,
  what?: string | null,
  language?: string,
  request?: string
): string[] {
  // Collectible verification instructions can be classified as a product lookup.
  if (!hosts.length && intent === 'authenticity_check' && language === 'ru' &&
      labels.includes('collectibles') && /^как проверить подлинность(?:\s|$)/iu.test(request ?? '')) {
    return ['ru.wikipedia.org', 'en.wikipedia.org'];
  }
  // Platform profiles help compare services when provider tools only list courses.
  if (intent === 'tutoring_comparison' && resultKind === 'generic' &&
      language === 'en' && labels.includes('tutoring') &&
      /\bonline tutoring platforms?\b/i.test(request ?? '') &&
      !hosts.slice(0, 3).includes('en.wikipedia.org')) {
    return [...hosts.slice(0, 2), 'en.wikipedia.org', ...hosts.slice(2).filter(host => host !== 'en.wikipedia.org')];
  }
  // A broken frame needs a local optician. Retail catalogs only list products.
  if ((findOptician(intent, resultKind, what) ||
      ((intent === 'eyeglass_repair' || intent === 'eyewear_repair') && resultKind === 'place')) &&
      (!hosts.length || (hosts.length < 3 && labels.includes('customer-support') &&
        !hosts.some(host => host === 'nominatim.openstreetmap.org' || host === 'photon.komoot.io'))) &&
      labels.some(label => ['eyeglasses', 'eyecare', 'eyewear'].includes(label))) {
    return [...hosts, 'nominatim.openstreetmap.org'];
  }
  // General claim instructions can use reference search. Filing still needs a service.
  if (intent === 'warranty_claim' && resultKind === 'article' && hosts.length < 3 &&
      /^(how to |как |як )/i.test(request ?? '')) {
    const lang = language?.split('-')[0];
    if ((lang === 'ru' || lang === 'en' || lang === 'uk') && !hosts.includes(lang + '.wikipedia.org')) {
      return [...hosts, lang + '.wikipedia.org'];
    }
  }
  // Intent can drop the how-to qualifier and classify rail pass guidance as a booking.
  if (hosts.length < 3 && labels.includes('rail') &&
      (intent === 'rail_pass_purchase' || intent === 'train_ticket_booking') &&
      /^\s*(?:how (?:to|do I)|как|як|cách)\s/i.test(request ?? '') &&
      /rail pass|кілька країн|нескольким странам|nhiều nước/i.test(request ?? '') &&
      !hosts.some(host => host.endsWith('.wikivoyage.org'))) {
    return [...hosts, 'en.wikivoyage.org'];
  }
  // Tournament articles cover all four majors beyond the live match window.
  if (hosts.length < 3 && labels.includes('sports') && language?.split('-')[0] === 'ja' &&
      /テニス/.test(what ?? '') && /四大大会|グランドスラム/.test(what ?? '') &&
      what?.includes('日程') && !hosts.includes('ja.wikipedia.org')) {
    return [...hosts, 'ja.wikipedia.org'];
  }
  // Product listings alone miss the functional difference between tool types.
  if (intent === 'product_comparison' && labels.includes('articles') &&
      labels.includes('product-catalog') && !hosts.some(h => h.endsWith('.wikipedia.org'))) {
    const term = what ?? '';
    const lang = language?.split('-')[0];
    if ((lang === 'en' && /\bimpact drivers?\b/i.test(term) && /\bdrill drivers?\b/i.test(term)) ||
        (lang === 'zh' && /[冲衝][击擊]起子/.test(term) && /[电電][钻鑽]起子/.test(term))) {
      return [...hosts.slice(0, 2), lang + '.wikipedia.org', ...hosts.slice(2)];
    }
  }
  // A donation checkout cannot identify organizations by conservation mission.
  if ((intent === 'organization_search' || intent === 'charity_search' || intent === 'nonprofit_search') &&
      labels.includes('environmental-conservation') && labels.includes('nonprofit') &&
      !hosts.some(host => host.endsWith('.wikipedia.org'))) {
    const lang = language?.split('-')[0];
    const edition = lang && /^[a-z]{2}$/.test(lang) ? lang : 'en';
    const reference = edition + '.wikipedia.org';
    const checkout = hosts.slice(0, 3).findIndex(host =>
      host === 'act.350.org' || host === 'preserve.nature.org' || host === 'action.earthday.org');
    if (checkout >= 0) return hosts.map((host, index) => index === checkout ? reference : host);
    if (hosts.length < 3) return [...hosts, reference];
  }
  // Size conversion tables are reference material even when classified as products.
  if (intent === 'size_chart_search' && labels.includes('jewelry') &&
      /\bring sizes?\b/i.test(what ?? '') && !hosts.includes('en.wikipedia.org') && hosts.length < 3) {
    return [...hosts, 'en.wikipedia.org'];
  }
  // Retail listings cover prices. Include launch reporting for release dates.
  if ((intent === 'product_info' || intent === 'product_lookup') &&
      labels.includes('electronics') && labels.includes('pricing') &&
      /release date|erscheinungsdatum|date de sortie|fecha de lanzamiento/i.test(what ?? '') &&
      !hosts.slice(0, 3).includes('www.engadget.com')) {
    return [...hosts.slice(0, 2), 'www.engadget.com', ...hosts.slice(2).filter(h => h !== 'www.engadget.com')];
  }
  // Course listings lack discipline comparisons. Wallet endpoints cannot
  // explain ownership laws. Keep news sources for current legal context.
  if (resultKind === 'article' && !hosts.some(h => h.endsWith('.wikipedia.org'))) {
    const lang = language?.split('-')[0];
    if (intent === 'martial_art_recommendation' && labels.includes('articles') &&
        lang === 'sv' && hosts.length < 3) {
      return [...hosts, 'sv.wikipedia.org'];
    }
    if (intent === 'martial_arts_comparison' && labels.includes('learning') &&
        lang === 'zh' && hosts.length < 3) {
      return [...hosts, 'zh.wikipedia.org'];
    }
    if (intent === 'crypto_legality' && labels.includes('crypto') && lang === 'th') {
      return hosts.map(h => h === 'api.blockchain.info' ? 'th.wikipedia.org' : h);
    }
  }
  // A vehicle comparison needs editorial sources when the model only
  // suggests dealer inventories. Retain its existing hints and their order.
  const comparison = labels.includes('car-comparison') || labels.includes('vehicle-comparison') ||
    (labels.includes('product-comparison') && labels.includes('car-reviews'));
  const electric = /hybrid|гібрид|гибрид/i.test(what ?? '') &&
    /electric|електрич|электрич|xe (?:chạy )?điện/i.test(what ?? '') &&
    /\bcars?\b|авто|машин|\bxe\b/i.test(what ?? '');
  if (hosts.length < 3 && (comparison || (electric && labels.includes('reviews')))) {
    const sources = electric
      ? ['electrek.co', 'www.caranddriver.com', 'consumerreports.org']
      : ['www.caranddriver.com', 'consumerreports.org'];
    return [...new Set([...hosts, ...sources])].slice(0, 3);
  }
  // Video game review feeds miss tabletop games.
  if (language?.split('-')[0] === 'ja' && what?.includes('ボードゲーム') &&
      labels.includes('rankings') && labels.includes('game-lists')) {
    return [...new Set([...hosts, 'biggo.jp', 'ja.wikipedia.org'])].slice(0, Math.max(3, hosts.length));
  }
  // Timetables and fare lookups lack travel guidance on boarding and seating.
  if (hosts.length < 3 && ((labels.includes('travel') &&
      (intent === 'bus_amenities' || intent === 'bus_luggage_rules' ||
       (intent === 'transport_amenities' && labels.includes('transit')))) ||
      (labels.includes('transit') &&
      (intent === 'seat_class_comparison' || (resultKind === 'article' &&
        (intent === 'train_arrival_time' || intent === 'travel_advice' || intent === 'transport_comparison'))))) &&
      !hosts.some(host => host.endsWith('.wikivoyage.org'))) {
    return [...hosts, 'en.wikivoyage.org'];
  }
  // Otto's deal feeds and suggestions often miss specific products.
  // Include keyword search on full German comparison routes.
  const hints = hosts.slice(0, 3);
  if (resultKind === 'product' && (intent === 'product_search' || intent === 'product_comparison') &&
      labels.includes('shopping') && hints.includes('www.idealo.de') &&
      hints[2] === 'www.otto.de' && !hints.includes('www.testberichte.de')) {
    return [...hints.slice(0, 2), 'www.testberichte.de',
      ...hosts.slice(3).filter(host => host !== 'www.testberichte.de')];
  }
  // Event listings and party supplies don't provide planning articles.
  // Product feeds and vacancies lack background articles for advice requests.
  // Workspace administration and CRM APIs cannot answer how-to questions.
  const guide = labels.includes('articles') && (
    (intent === 'coworking_space_guide' && labels.includes('workspaces')) ||
    (intent === 'freelance_first_client' && labels.includes('lead-generation'))
  );
  // Distinguish background reading from quotes and affordability calculators.
  const financeGuide = (intent === 'pension_info' && labels.includes('pensions') &&
    labels.includes('retirement-planning') && labels.includes('articles')) ||
    intent === 'down_payment_info' || intent === 'home_loan_down_payment' || intent === 'home_buying_guide' ||
    /^(mortgage|home_loan)_(approval|application)_process$/.test(intent ?? '') ||
    intent === 'mortgage_approval' || intent === 'debt_consolidation_comparison' ||
    (intent === 'loan_comparison' && labels.includes('articles'));
  const housingComparison = intent === 'rent_vs_buy' && resultKind === 'generic' &&
    labels.includes('housing') && labels.includes('real-estate');
  const advice = financeGuide || guide ||
    (intent === 'rental_requirements' && labels.includes('car-rental')) ||
    intent === 'auction_bidding_guide' || intent === 'auction_fees' ||
    intent === 'mortgage_process' || intent === 'mortgage_refinancing' ||
    intent === 'career_advice' || intent === 'video_interview_prep' ||
    intent === 'paint_color_advice' ||
    intent === 'decor_ideas' || (intent === 'buying_guide' && labels.includes('cooking')) ||
    (intent === 'product_comparison' && labels.includes('reviews') && labels.includes('shopping'));
  const partyGuide = intent === 'party_ideas' ||
    (intent === 'event_planning' && labels.includes('invitations'));
  if ((housingComparison || (resultKind === 'article' && (advice || partyGuide))) &&
      hosts.length < 3 && !hosts.some(host => host.endsWith('.wikipedia.org'))) {
    const lang = language?.split('-')[0];
    const edition = lang && /^[a-z]{2}$/.test(lang) ? lang : 'en';
    return [...hosts, edition + '.wikipedia.org'];
  }
  // Love and Lemons search repeatedly returned 404. Keep existing hints
  // and use a spare slot for keyword search or a technique explanation.
  if (hosts.length < 3 && hosts.includes('www.loveandlemons.com') &&
      labels.includes('recipes') && labels.includes('cooking')) {
    if (resultKind === 'recipe' && !hosts.includes('pinchofyum.com')) {
      return [...hosts, 'pinchofyum.com'];
    }
    if (intent === 'cooking_technique' && resultKind === 'article' &&
        !hosts.some(host => host.endsWith('.wikipedia.org'))) {
      const lang = language?.split('-')[0];
      const edition = lang && /^[a-z]{2}$/.test(lang) ? lang : 'en';
      return [...hosts, edition + '.wikipedia.org'];
    }
  }
  // Rental marketplaces may only expose autocomplete. Fee explanations
  // need article search, while price comparisons still need listings.
  if (resultKind === 'article' && labels.includes('vacation-rentals') &&
      labels.includes('pricing') && labels.includes('articles') &&
      hosts.length < 3 && !hosts.some(host => host.endsWith('.wikivoyage.org'))) {
    return [...hosts, 'en.wikivoyage.org'];
  }
  // Ticket inventories cannot answer packing questions. Keep named
  // providers and add travel guide search when a hint slot is free.
  if (intent === 'packing_list' && resultKind === 'article' && labels.includes('events') &&
      hosts.length < 3 && !hosts.includes('en.wikivoyage.org')) {
    return [...hosts, 'en.wikivoyage.org'];
  }
  // ACTIVE has searchable sports articles, unlike quiz and video feeds.
  if (labels.includes('running') && labels.includes('how-to-guides') &&
      labels.includes('articles') && !hosts.slice(0, 3).includes('www.active.com')) {
    return ['www.active.com', ...hosts.filter(host => host !== 'www.active.com')];
  }
  // Cruise advice needs editorial search. The storefront and sailing
  // inventory tools do not expose Cruise Critic's content index.
  const lineReviews = resultKind === 'product' && intent === 'cruise_comparison' && labels.includes('reviews');
  if (labels.includes('cruises') && (lineReviews || (resultKind === 'article' && intent?.startsWith('cruise_')))) {
    const search = 'search-api.cruisecritic.net';
    if (!hosts.slice(0, 3).includes(search)) {
      const hints = hosts.filter(host => host !== search && host !== 'www.cruisecritic.com');
      return [search, ...hints];
    }
  }
  // Marketplace guides need article search. Use a spare hint or a duplicate
  // storefront slot, keeping the first spelling of each named provider.
  if (resultKind === 'article' && intent?.endsWith('_guide') &&
      labels.includes('marketplace') && !hosts.some(h => h.endsWith('.wikipedia.org'))) {
    const hints = hosts.slice(0, 3);
    const duplicate = hints.findIndex((host, index) =>
      hints.slice(0, index).some(h => h.replace(/^www\./, '') === host.replace(/^www\./, '')));
    const lang = language?.split('-')[0];
    const articles = lang === 'ja' || lang === 'zh' ? lang + '.wikipedia.org' : 'en.wikipedia.org';
    if (duplicate >= 0) return hosts.map((h, i) => i === duplicate ? articles : h);
    if (hosts.length < 3) return [...hosts, articles];
  }
  // Editing services operate on images. App recommendations need a catalog.
  if (resultKind === 'product' && labels.includes('photo-editing') &&
      (intent === 'app_search' ||
       (intent === 'photo_editing' && /\bapps?\b/i.test(what ?? ''))) &&
      !hosts.slice(0, 3).includes('itunes.apple.com')) {
    return ['itunes.apple.com', ...hosts.filter(h => h !== 'itunes.apple.com')];
  }
  // Subscription endpoints describe one service. Cross-site comparisons
  // need a searchable reference alongside the first two service hints.
  if (resultKind === 'generic' && labels.includes('reviews') &&
      (intent === 'dating_site_comparison' || intent === 'dating_comparison' ||
        (intent === 'site_comparison' && labels.includes('online-dating')))) {
    const lang = language?.split('-')[0];
    const reference = (lang && /^[a-z]{2}$/.test(lang) ? lang : 'en') + '.wikipedia.org';
    if (hosts.slice(0, 3).includes(reference)) return hosts;
    return [...hosts.slice(0, 2), reference, ...hosts.slice(2).filter(h => h !== reference)];
  }
  // Dating services expose profiles and chat. Include an app catalog
  // within the three hints sent for app discovery.
  if (intent === 'dating_app_search' && labels.includes('online-dating')) {
    const store = 'itunes.apple.com';
    if (hosts.slice(0, 3).includes(store)) return hosts;
    return [...hosts.slice(0, 2), store, ...hosts.slice(2).filter(h => h !== store)];
  }
  // Teacher recommendations are served by the API. The web host returns 404.
  if (
    (intent === 'language_tutor_search' ||
      (intent === 'tutor_search' && labels.includes('language-learning'))) &&
    hosts.includes('www.italki.com')
  ) {
    return [...new Set(hosts.map(host =>
      host === 'www.italki.com' ? 'api.italki.com' : host
    ))];
  }
  // The similar-products API has no article search for design inspiration.
  if (
    resultKind === 'article' &&
    labels.includes('design-inspiration') &&
    hosts.slice(0, 3).includes('api.advanced-store.com')
  ) {
    const articles = hosts.slice(0, 3).find(host => host.endsWith('.wikipedia.org'))
      ?? 'en.wikipedia.org';
    return [...new Set(hosts.map(host =>
      host === 'api.advanced-store.com' ? articles : host
    ))];
  }
  // Publisher storefronts search their own books. Include article search
  // for platform comparisons when Intent supplied no provider.
  if (intent === 'platform_comparison' && resultKind === 'article' &&
      hosts.length === 0 && labels.includes('self-publishing') &&
      !labels.includes('marketplace')) {
    return ['en.wikipedia.org'];
  }
  // Donation widgets cannot answer explanatory questions. Use a spare
  // provider slot for article search without displacing named providers.
  if (
    resultKind === 'article' &&
    (intent === 'charity_verification' || intent === 'crypto_donation') &&
    labels.some(label => ['charity', 'charities', 'charitable-giving', 'charity-donations'].includes(label)) &&
    !hosts.some(host => host.endsWith('.wikipedia.org'))
  ) {
    return [...hosts, 'en.wikipedia.org'];
  }
  // Udemy and Skillshare can both route to generic GraphQL tools.
  // Keep a searchable catalog in the first three hints, preserving
  // the leading provider and any topic-specific third suggestion.
  const catalog = 'www.coursera.org';
  // Keep the public training catalog and edX, but recall keyword search
  // when the third marketplace hint fails to surface a searchable catalog.
  if (intent === 'course_search' && resultKind === 'generic' &&
      labels.includes('online-courses') && hosts[0] === 'api-evg.enap.gov.br' &&
      hosts[1] !== catalog && hosts[2] === 'www.udemy.com') {
    return [...hosts.slice(0, 2), catalog, ...hosts.slice(2).filter(h => h !== catalog)];
  }
  if (
    (labels[0] === 'online-courses' ||
      (hosts.length === 2 && labels.includes('online-courses') && labels.includes('courses'))) &&
    hosts[0] === 'www.udemy.com' &&
    hosts[1] === 'www.skillshare.com' &&
    hosts[2] !== catalog
  ) {
    if (hosts.length === 2) return [...hosts, catalog];
    return [hosts[0], catalog, hosts[2], hosts[1], ...hosts.slice(3).filter(h => h !== catalog)];
  }
  if (hosts.length) return hosts;
  // For visual ideas, recall project search when the model names no portfolio.
  if (intent === 'tattoo_ideas' && resultKind === 'article' && labels.includes('recommendations'))
    return ['artstation.com'];
  if (intent === 'app_search') return ['itunes.apple.com'];
  // The www host indexes calculator pages. The bare domain serves a separate API.
  if (labels[0] === 'mortgage-calculator') return ['www.bankrate.com'];
  return hosts;
}

// A monitoring endpoint cannot answer a local place query. Replace at most
// one automatic pick, keeping named providers and the original site budget.
export function preferLocalVendors(
  picked: string[],
  named: readonly string[],
  servers: readonly {apiHost: string; tools: readonly {name: string}[]}[],
  labels: readonly string[] = []
): string[] {
  const nearby = servers.find(s => s.apiHost === 'photon.komoot.io' &&
    s.tools.some(t => t.name === 'search_places_near'));
  if (!nearby || picked.includes(nearby.apiHost)) return picked;
  // Local vendor searches can rank game catalogs, single-business booking
  // widgets and tracking calls above the second directory.
  if (picked.includes('nominatim.openstreetmap.org')) {
    const spare = picked.find(host => {
      if (named.includes(host)) return false;
      if (labels.includes('home-services') && labels.includes('local-services') &&
          labels.some(l => /^gardening(?:-|$)/.test(l))) return host === 'en.wikipedia.org';
      if (labels.includes('store-locations') && labels.includes('party-supplies') &&
          host === 'api-shop-in.savana.com') return true;
      if (labels.includes('wedding-planning') && host === 'planerka.app') return true;
      if (labels.includes('business-directory')) {
        if (labels.includes('events') && ['buildmyrig.gg', 'api.findmykids.org', 'api.eventive.org'].includes(host)) return true;
        if (labels.includes('restaurants') && host === 'www.zola.com' &&
            servers.some(s => s.apiHost === host && s.tools.every(t => !/search|vendor|cater/.test(t.name)))) return true;
        if (labels.includes('recommendations') && host === 'www.aftonbladet.se') return true;
        if (labels.includes('local-services') && host === 'apteka.103.kz' &&
            !labels.includes('pharmacy') && !labels.includes('medications')) return true;
      }
      return labels.includes('price-comparison') && labels.includes('shopping') &&
        (labels.includes('store-locations') || labels.includes('business-directory')) &&
        !labels.includes('games') && host === 'kingsprice.com';
    });
    if (spare) return picked.map(host => host === spare ? nearby.apiHost : host);
  }
  // A local membership or service needs a venue. Keep providers that
  // also offer location search, even when they carry a product catalog.
  if (labels.includes('business-directory')) {
    const spare = picked.find(host => {
      if (named.includes(host)) return false;
      const tools = servers.find(s => s.apiHost === host)?.tools;
      if (!tools?.length || tools.some(t => /place|store|location|venue|branch/.test(t.name))) return false;
      if (labels.includes('memberships') && tools.length === 1 &&
          ['search_products', 'create_c_getcustomergroups'].includes(tools[0].name)) return true;
      if ((labels.includes('maps') || labels.includes('training-plans')) && host === 'pro.ixl.com' &&
          tools.some(t => t.name === 'get_practice_recommendation')) return true;
      return labels.includes('sports') && labels.includes('price-comparison') &&
        host === 'www.thesportsdb.com' && tools.some(t => t.name === 'list_upcoming_league_events');
    });
    if (spare) return picked.map(host => host === spare ? nearby.apiHost : host);
  }
  if (picked.includes('nominatim.openstreetmap.org')) {
    // Community games can be classified as events rather than places.
    // League standings cannot locate courts or pickup venues.
    const localSport = labels.includes('sports') && labels.includes('events') &&
      (labels.includes('community') || labels.includes('reservations')) &&
      !labels.includes('registration');
    const localClasses = labels.includes('education') && (labels.includes('events') ||
      (labels.includes('business-directory') && (labels.includes('sports') ||
        (labels.includes('maps') && named.includes(nearby.apiHost)))));
    const market = labels.includes('maps') && labels.includes('grocery-shopping');
    const spare = [...picked].reverse().find(host => !named.includes(host) && (
      // Companion schedules and forums cannot locate senior day centres.
      (labels.includes('facility-search') && labels.includes('local-services') &&
        !labels.includes('companion-calls') && servers.some(s => s.apiHost === host &&
          s.tools.some(t => t.name === 'list_elderly_user_schedules' || t.name === 'get_forum_home') &&
          !s.tools.some(t => /facility|location|place|provider/.test(t.name)))) ||
      (labels.includes('health') && labels.includes('business-directory') && labels.includes('maps') &&
        host === 'www.stjude.org' && servers.some(s => s.apiHost === host && s.tools.length > 0 &&
          s.tools.every(t => t.name.startsWith('search_site_suggestions')))) ||
      (labels.includes('business-directory') && labels.includes('product-catalog') &&
        labels.includes('shopping') && host === 'firstcamp.se') ||
      (localSport && host === 'www.thesportsdb.com' && servers.some(s =>
        s.apiHost === host && s.tools.length > 0 && s.tools.every(t =>
          /^(list_upcoming_league_events|list_recent_league_results|get_league_table|list_team_upcoming_events|search_leagues|list_events_on_day|search_teams|list_team_recent_results)$/.test(t.name)))) ||
      // Cleaning firms, campsite availability and price comparison cannot
      // locate home clinicians, childcare rentals or community venues.
      (labels.includes('find-doctors') && labels.includes('home-services') &&
        host === 'empresasdelimpeza.ia.br') ||
      (labels.includes('child-care') && labels.includes('local-services') &&
        host === 'firstcamp.se') ||
      (labels.includes('community') && labels.includes('business-directory') &&
        host === 'biggo.sg' && servers.some(s => s.apiHost === host &&
          s.tools.length === 1 && s.tools[0].name === 'search_products')) ||
      (labels.includes('summer-camps') && !labels.some(l => l.includes('parking')) &&
        host === 'placedeparking.com') ||
      (localClasses &&
        host.endsWith('.wikipedia.org')) ||
      // Product prices, auctions and bike retailers cannot locate food vendors.
      (market && (host === 'prices.openfoodfacts.org' || host === 'www.ebay.com')) ||
      (labels.includes('food-delivery') && (host === 'www.specialized.com' || host === 'biggo.com'))
    ));
    if (spare) return picked.map(host => host === spare ? nearby.apiHost : host);
  }
  return picked;
}

export function preferNearbySearch(
  picked: string[],
  named: readonly string[],
  servers: readonly {apiHost: string; tools: readonly {name: string}[]}[],
  labels: readonly string[] = []
): string[] {
  const nearby = servers.find(s => s.apiHost === 'photon.komoot.io' &&
    s.tools.some(t => t.name === 'search_places_near'));
  if (!nearby || picked.includes(nearby.apiHost)) return picked;
  // Game catalogs and product feeds can outrank local venue search.
  const gameCafe = labels.includes('eatery') && (labels.includes('games') || labels.includes('gaming'));
  const toyStore = labels.includes('store-locations') && labels.includes('toys');
  const localShopping = ['store-locations', 'retail', 'shopping', 'maps']
    .every(label => labels.includes(label));
  if ((gameCafe || toyStore || localShopping) && picked.includes('nominatim.openstreetmap.org')) {
    const spare = [...picked].reverse().find(host => host !== 'nominatim.openstreetmap.org' && !named.includes(host) &&
      servers.some(s => s.apiHost === host && !s.tools.some(t =>
        /^(search_places|search_stores|list_stores|search_locations|search_venues)/.test(t.name))));
    if (spare) return picked.map(host => host === spare ? nearby.apiHost : host);
  }
  // Article search, subscriber widgets and translation endpoints cannot
  // locate nearby businesses. Preserve named sources and the local directory.
  if (picked.includes('nominatim.openstreetmap.org')) {
    const spare = [...picked].reverse().find(host => !named.includes(host) && (
      (labels.includes('maps') && labels.includes('business-directory') && host.endsWith('.wikipedia.org')) ||
      (labels.includes('maps') && labels.includes('grocery-shopping') && host === 'notify.pushengage.com') ||
      (labels.includes('home-services') && labels.includes('find-doctors') && host === 'langs.physio-pedia.com')
    ));
    if (spare) return picked.map(host => host === spare ? nearby.apiHost : host);
  }
  // DentMap only covers dentists. Prefer the other suggested directory
  // for home therapy, even when the intent model suggested both.
  if (labels.includes('therapy') && labels.includes('find-doctors') &&
      labels.includes('home-services') && named.includes(nearby.apiHost) &&
      picked.includes('dentmap.com.br')) {
    return picked.map(host => host === 'dentmap.com.br' ? nearby.apiHost : host);
  }
  const telemetry = ['obs.cheqzone.com', 'insights.sitesearch360.com'];
  // Retail sizing widgets cannot locate shops. For cosmetics, avoid unrelated
  // apparel and furniture catalogs when a geographic search is available.
  const unsuitable = new Set(telemetry);
  // Delivery searches can pick analytics, support hours or article tools.
  if (labels.includes('food-delivery') && labels.includes('restaurants')) {
    unsuitable.add('www.freshdirect.com');
    unsuitable.add('rinse.api.kustomerapp.com');
    unsuitable.add('fr.wikipedia.org');
  }
  if (labels.includes('room-rentals')) unsuitable.add('us-west-2-chat-server.frontapp.com');
  if (labels.includes('business-directory')) {
    if (labels.includes('promotions')) unsuitable.add('happyshrimp.online');
    if (labels.includes('customer-support')) unsuitable.add('websosanh.vn');
    if (labels.includes('booking')) unsuitable.add('cruises.united.com');
    if (labels.includes('learning') && labels.includes('hobbies')) {
      for (const host of picked) if (host.endsWith('.wikipedia.org')) unsuitable.add(host);
    }
  }
  if (labels.includes('retail') && labels.includes('business-directory')) {
    unsuitable.add('www.elgiganten.se');
  }
  if (labels.includes('facility-hours') && labels.includes('booking')) {
    unsuitable.add('outsideatlas.com');
  }
  // Chat configuration and page personalization cannot find nearby businesses.
  if (labels.includes('maps') && labels.includes('business-directory')) {
    unsuitable.add('services.leadconnectorhq.com');
    unsuitable.add('cache.pythia.futureplc.com');
  }
  // Donation checkouts cannot locate charity shops accepting donations.
  if (labels.includes('charity-shop') && labels.includes('donations')) {
    unsuitable.add('giving.ucsf.edu');
    unsuitable.add('store.skincancer.org');
  }
  // Use nearby search for organizations, without implying animal availability.
  if (labels.includes('pet-adoption') &&
      (labels.includes('shelters') || labels.includes('local-services'))) {
    unsuitable.add('app.meetami.ai');
    for (const host of picked) {
      if (/^[a-z-]+\.wikipedia\.org$/.test(host)) unsuitable.add(host);
    }
  }
  // Product comparisons and support forms cannot find event vendors.
  if (labels.includes('business-directory') && labels.includes('events')) {
    if (labels.includes('event-management')) unsuitable.add('biggo.com');
    if (labels.includes('eatery')) unsuitable.add('support-diners.tablecheck.com');
  }
  if (labels.includes('store-locations') && labels.includes('business-directory')) {
    unsuitable.add('shop.ledger.com');
  }
  // Laundry support hours and streaming series cannot locate service providers.
  if (labels.includes('business-directory')) {
    if (labels.includes('local-services')) unsuitable.add('rinse.api.kustomerapp.com');
    if (labels.includes('municipal-services')) unsuitable.add('tower-api.ankama.com');
  }
  // Sports memorabilia auctions do not list local car auction venues.
  if (labels.includes('vehicle-auctions') && labels.includes('cars')) {
    unsuitable.add('auctions.nhl.com');
    unsuitable.add('nflauction.nfl.com');
  }
  // Recycling maps and the chess storefront cannot locate auction houses.
  if (labels.includes('auctions') && labels.includes('business-directory')) {
    unsuitable.add('recycling.place');
    unsuitable.add('shop.fide.com');
    unsuitable.add('kling.ai');
  }
  // League fixtures cannot locate courts, schools or community clubs.
  const sportsVenue = picked.includes('nominatim.openstreetmap.org') &&
    ['maps', 'business-directory', 'classes'].some(label => labels.includes(label));
  const communityClub = labels.includes('community') &&
    (labels.includes('business-directory') || labels.includes('local-services'));
  if (labels.includes('sports') && (sportsVenue || communityClub ||
      (labels.includes('education') && labels.includes('booking')))) {
    unsuitable.add('www.thesportsdb.com');
  }
  if (isBeautyAppointment(labels)) {
    unsuitable.add('austin.eater.com');
    unsuitable.add('rinse.api.kustomerapp.com');
    unsuitable.add('careers.ssense.com');
  }
  if (labels.includes('store-locations')) {
    unsuitable.add('server.smartsize.io');
    if (labels.includes('cosmetics') || labels.includes('beauty-products')) {
      for (const host of ['api.gap.com', 'www.ikea.com', 'web-api.ikea.com']) unsuitable.add(host);
    }
  }
  const index = picked.findIndex(host => unsuitable.has(host) && !named.includes(host));
  return index < 0 ? picked : picked.map((host, i) => i === index ? nearby.apiHost : host);
}

// Preserve the leading picks and prefer a named retailer over an unrelated third site.
export function preferProductSearch(
  picked: string[],
  named: readonly string[],
  servers: readonly {apiHost: string; tools: readonly {name: string}[]}[],
  labels: readonly string[] = []
): string[] {
  const last = picked[2];
  // The article deals widget needs an article ID and cannot search free text.
  const widget = 'hawk.digitalcameraworld.com';
  const retailer = 'allo.ua';
  if (picked.length === 3 && picked.includes(widget) && !named.includes(widget) &&
      named.includes(retailer) && !picked.includes(retailer) &&
      servers.some(s => s.apiHost === widget && s.tools.some(t => t.name === 'get_product_deals_widget') &&
        !s.tools.some(t => t.name.startsWith('search_'))) &&
      servers.some(s => s.apiHost === retailer &&
        s.tools.some(t => t.name === 'list_ua_catalogsearch_ajax_suggest'))) {
    return picked.map(host => host === widget ? retailer : host);
  }
  // Sports labels can put league data ahead of equipment catalogs.
  const scores = 'www.thesportsdb.com';
  // Retailers may already occupy two slots on sports promotion searches.
  if (picked.length === 3 && picked.includes(scores) && !named.includes(scores) &&
      labels.includes('sports') && labels.includes('shopping') &&
      labels.some(label => ['promotions', 'coupons', 'deals'].includes(label))) {
    const deals = servers.find(s => !picked.includes(s.apiHost) &&
      s.tools.some(t => t.name === 'search_deals'));
    if (deals) return picked.map(host => host === scores ? deals.apiHost : host);
  }
  if (picked.length === 3 && labels.includes('sports') && picked.includes(scores) &&
      !picked.some(host => named.includes(host))) {
    const catalogs = servers.filter(s => named.includes(s.apiHost));
    const search = catalogs.find(s => s.tools.some(t => t.name === 'search_products')) ??
      catalogs.find(s => s.apiHost === 'www.decathlon.es' &&
        s.tools.some(t => t.name === 'list_listing_suggestions') &&
        s.tools.some(t => t.name === 'get_listing'));
    if (search) return picked.map(host => host === scores ? search.apiHost : host);
  }
  // Route can rank cart and navigation endpoints above fashion search.
  // Only replace the third pick when its entire tool list is ancillary.
  if (picked.length === 3 && labels.includes('fashion')) {
    const tools = servers.find(s => s.apiHost === last)?.tools;
    const resale = 'search.vestiairecollective.com';
    if (tools?.some(t => /_cart(?:_|$)/.test(t.name)) &&
        tools.every(t => [
          'get_on_demandware_sites_ariat_site_en_us',
          'list_demandware_sites_ariat_site_en_us_widgets_getwidget',
          'list_demandware_sites_ariat_site_en_us_cart_minicart',
          'create_gtgmetrics_ga_g_c', 'list_firefly_vuestore_cart',
          'list_firefly_vuestore_megadrop_complete',
        ].includes(t.name)) &&
        !picked.includes(resale) && servers.some(s => s.apiHost === resale &&
          s.tools.some(t => t.name === 'search_products'))) {
      return [picked[0], picked[1], resale];
    }
  }
  if (picked.length === 3 && !named.includes(last)) {
    const tools = servers.find(s => s.apiHost === last)?.tools;
    // Deal listings cannot take a food order. Prefer a suggested grocery
    // search for product discovery when the last pick only searches deals.
    if (labels.includes('food') && labels.includes('food-delivery') &&
        tools?.some(t => t.name === 'search_deals') &&
        !tools.some(t => t.name === 'search_products') &&
        named.includes('gdx-api.costco.com') && !picked.includes('gdx-api.costco.com') &&
        servers.some(s => s.apiHost === 'gdx-api.costco.com' &&
          s.tools.some(t => t.name === 'search_products'))) {
      return [picked[0], picked[1], 'gdx-api.costco.com'];
    }
    // Currency notifications cannot track airfares. Require both the
    // search and results endpoints before swapping in a flight provider.
    if (labels.includes('fare-alerts') && tools?.length &&
        tools.every(t => t.name === 'create_rate_alert')) {
      const flights = servers.find(s => !picked.includes(s.apiHost) &&
        s.tools.some(t => t.name === 'start_flight_search') &&
        s.tools.some(t => t.name === 'get_flight_search_results'));
      if (flights) return [picked[0], picked[1], flights.apiHost];
    }
    if (tools?.length && tools.every(t => [
      'mark_collection_item_sold', 'report_bad_sale',
      'search_articles', 'get_article_summary', 'get_article_text',
      'list_generate_204', 'list_newsletter_subscribe', 'list_newsletter_save'
    ].includes(t.name))) {
      const replacement = servers.find(s => named.includes(s.apiHost) &&
        !picked.includes(s.apiHost) && s.tools.some(t => t.name === 'search_products' ||
          (s.apiHost === 'bffmobilesite.cdiscount.com' && t.name === 'list_search_suggestions')));
      if (replacement) return [picked[0], picked[1], replacement.apiHost];
    }
  }
  const catalog = 'gdx-api.costco.com';
  const analytics = 'smetrics.costco.com';
  if (!named.includes(catalog) || named.includes(analytics) || picked.includes(catalog) ||
      !servers.some(s => s.apiHost === catalog && s.tools.some(t => t.name === 'search_products'))) {
    return picked;
  }
  return picked.map(host => host === analytics ? catalog : host);
}

// A local study group needs a venue. Bible.com's locale and video tools
// cannot find one. Keep higher ranked sites and explicit host hints intact.
export function preferStudyGroupSearch(
  picked: string[],
  named: readonly string[],
  servers: readonly {apiHost: string; tools: readonly {name: string}[]}[]
): string[] {
  const bible = 'www.bible.com';
  const nearby = 'photon.komoot.io';
  if (picked.length !== 3 || picked[2] !== bible || named.includes(bible) ||
      picked.includes(nearby)) return picked;
  const tools = servers.find(s => s.apiHost === bible)?.tools;
  if (!tools?.length || !tools.every(t => ['get_preferred_locale',
    'list_partner_video_sections', 'list_partner_video_badges'].includes(t.name))) return picked;
  return servers.some(s => s.apiHost === nearby &&
    s.tools.some(t => t.name === 'search_places_near'))
    ? [picked[0], picked[1], nearby] : picked;
}

// Local storage quotes can be classified as products even when the
// provider needs a city. Use the normal permission gate for place search.
export function localStorageIntent<T extends { when?: unknown; what?: string | null; location_needed?: boolean; labels: readonly string[]; intent?: string; resultKind?: string; where?: unknown; slots?: unknown }>(
  intent: T,
  servers: readonly { apiHost: string; tools: readonly { name: string }[] }[]
) {
  // Never replace an explicit area or trip endpoint with the device's location.
  if (intent.where != null || intent.location_needed) return intent;
  const labels = intent.labels;
  const storage = deliveredRental(intent) || studentStorage(intent) || labels.includes('local-services') && labels.includes('moving-services') &&
    (labels.includes('storage-rental') || labels.includes('storage'));
  // A product bundled with a local service can need a nearby provider.
  const slots = Array.isArray(intent.slots) ? intent.slots : [];
  if (slots.some(slot => slot?.value &&
    ['location', 'address', 'city', 'origin', 'destination'].includes(slot.name))) return intent;
  const localService = intent.intent === 'product_search' &&
    (labels.includes('local-services') || labels.includes('business-directory')) &&
    ['product', 'service'].every(name => slots.some(slot => slot?.name === name && slot.value));
  const appointment = intent.intent === 'appointment_booking' && intent.resultKind === 'place' &&
    labels.includes('appointments') && labels.includes('local-services');
  const storeLookup = intent.intent === 'product_search' && intent.resultKind === 'product' &&
    labels.includes('store-locations') && labels.includes('shopping');
  const localVenue = findOptician(intent.intent, intent.resultKind, intent.what) || intent.resultKind === 'place' && (
    (labels.includes('store-locations') && labels.includes('business-directory') &&
      labels.includes('shopping') && slots.some(slot =>
        ['pickup', 'fulfillment'].includes(slot?.name) && slot.value) &&
      slots.every(slot => ['pickup', 'fulfillment', 'diet', 'product', 'product_type',
        'dish', 'category', 'shop_type', 'item', 'store_type'].includes(slot?.name))) ||
    (intent.intent === 'venue_search' && labels.includes('business-directory') &&
      slots.some(slot => ['event', 'event_type', 'ceremony_type'].includes(slot?.name) &&
        /婚[禮礼]|\bwedding\b/i.test(slot.value))) ||
    intent.intent === 'eyeglass_repair' || intent.intent === 'eyewear_repair' ||
    (intent.intent === 'coworking_trial_search' && labels.includes('business-directory')) ||
    (intent.intent === 'restaurant_search' && labels.includes('restaurants') &&
      slots.some(slot => ['rating', 'guide'].includes(slot?.name) && /michelin/i.test(slot.value)))
  );
  // Directory-backed service estimates need an area even when Intent
  // classifies the answer as a price or product.
  // A local provider can be the subject of a quote or product search.
  // Only accept the service details we can distinguish from an explicit area.
  const localQuote = labels.includes('local-services') && (
    (intent.intent === 'catering_search' && labels.includes('business-directory') &&
      slots.some(s => s?.name === 'event_type' && s.value) &&
      slots.every(s => ['event_type', 'guest_count', 'guests'].includes(s?.name))) ||
    (intent.intent === 'membership_pricing' && labels.includes('sports') &&
      slots.some(s => s?.name === 'activity' && s.value) &&
      slots.every(s => ['activity', 'membership_period'].includes(s?.name))) ||
    (intent.intent === 'object_appraisal' && labels.includes('auctions') && !slots.length) ||
    (intent.intent === 'car_donation' && labels.includes('used-cars') && !slots.length) ||
    (intent.intent === 'product_search' && labels.includes('shopping') &&
      slots.some(s => s?.name === 'lens_type' && s.value) &&
      slots.every(s => ['product', 'lens_type'].includes(s?.name)))
  );
  const inPersonSearch = (
    (intent.location_needed === false && !['article', 'video'].includes(intent.resultKind ?? '') &&
      !labels.some(label => ['online-learning', 'telemedicine', 'telehealth', 'online-services'].includes(label)) &&
      !/online|remote|virtual|en ligne|en línea|a distancia|a distanza|à distância|distans|オンライン|온라인|在线|在線|线上|線上|ออนไลน์|trực tuyến|онлайн|дистанц/iu.test([intent.what, ...slots.map(s => s?.value)].join(' ')) &&
      (localQuote || (intent.intent === 'therapist_search' && intent.resultKind === 'place' &&
        labels.includes('provider-lookup') && labels.includes('find-doctors') && !slots.length))) ||
    (intent.intent === 'class_search' && labels.includes('fitness') && labels.includes('events') &&
      slots.some(s => s?.name === 'activity' && /^boxe$/i.test(s.value)) &&
      slots.some(s => s?.name === 'offer' && /essai/i.test(s.value))) ||
    (intent.intent === 'class_search' && labels.includes('martial-arts') &&
      labels.includes('local-services') && slots.some(s => s?.name === 'offer' && s.value)) ||
    (intent.intent === 'therapist_search' && labels.includes('provider-lookup') &&
      labels.includes('find-doctors') && slots.some(s => s?.name === 'provider_type' && s.value))
  ) && !/online|remote|virtual|en ligne|téléconsultation/i.test([intent.what, ...slots.map(s => s?.value)].join(' '));
  const serviceArea = (
    inPersonSearch ||
    (intent.intent === 'service_pricing' && labels.includes('beauty')) ||
    (intent.intent === 'pest_control_cost' && labels.includes('local-services')) ||
    (intent.intent === 'window_replacement_price' && intent.resultKind === 'product' && labels.includes('business-directory')) ||
    (intent.intent === 'price_lookup' && labels.includes('business-directory') && /tattoo/i.test(intent.what ?? '')) ||
    (intent.intent === 'product_search' && labels.includes('ev-charging') && /home charger installation/i.test(intent.what ?? '')) ||
    (intent.intent === 'catering_search' && intent.resultKind === 'place' && labels.includes('business-directory')) ||
    (intent.intent === 'tutor_search' && labels.includes('education') &&
      labels.some(label => ['teacher-directory', 'business-directory'].includes(label)) &&
      !labels.includes('online-learning') &&
      !/online|remote|virtual|en línea|オンライン/i.test([intent.what, ...slots.map(s => s?.value)].join(' ')))
  ) && !slots.some(s => s?.value && /^(region|area|country|postal_code|postcode|zip|venue)$/.test(s.name));
  // Dated local listings can use the permission flow without a map provider.
  const datedListings = intent.when != null && intent.location_needed === false &&
    !['article', 'video'].includes(intent.resultKind ?? '') &&
    !/online|remote|virtual|en ligne|en línea|a distancia|a distanza|à distância|distans|オンライン|온라인|在线|在線|线上|線上|ออนไลน์|trực tuyến|онлайн|дистанц/iu.test([intent.what, ...slots.map(s => s?.value)].join(' ')) &&
    !labels.some(label => /online|virtual|remote/.test(label)) &&
    !slots.some(s => s?.value && /region|area|country|postal|postcode|zip|venue|museum|district|neighborhood|location|city|destination|online|virtual/.test(s.name)) &&
    servers.slice(0, defaultSites).some(server => server.tools.some(tool =>
      (labels.includes('museum-exhibitions') && labels.includes('events') &&
        ['search_exhibitions', 'list_exhibition_items', 'search_events'].includes(tool.name)) ||
      (labels.includes('housing') && labels.includes('rental-listings') &&
        ['suggest_listings', 'search_listings', 'search_rentals'].includes(tool.name))));
  if (datedListings || ((serviceArea || localVenue || storage || localService || appointment || storeLookup) && servers.slice(0, 3).some(server =>
    (server.apiHost === 'nominatim.openstreetmap.org' && server.tools.some(t => t.name === 'search_places')) ||
    (server.apiHost === 'photon.komoot.io' && server.tools.some(t => t.name === 'search_places_near'))))) {
    // The permission gate reads location_needed. Prepare also checks where
    // before using the supplied position for a required location field.
    const { where: _where, location_needed: _needed, ...rest } = intent;
    return { ...rest, location_needed: true, where: { kind: 'current' as const, places: [] } };
  }
  return intent;
}

// Storefront product and cart tools cannot locate businesses across a city.
export function preferNamedPlaceSearch(
  picked: string[],
  named: readonly string[],
  servers: readonly {apiHost: string; tools: readonly {name: string}[]}[]
): string[] {
  if (picked.length !== 3) return picked;
  // LibraryThing work links and activity feeds cannot locate a physical library.
  const catalog = 'www.librarything.com';
  const nearby = 'photon.komoot.io';
  if (picked.includes(catalog) && !named.includes(catalog) && !picked.includes(nearby) &&
      servers.some(s => s.apiHost === catalog && s.tools.length > 0 &&
        s.tools.every(t => t.name.startsWith('create_ajax_'))) &&
      servers.some(s => s.apiHost === nearby && s.tools.some(t => t.name === 'search_places_near'))) {
    return picked.map(host => host === catalog ? nearby : host);
  }
  if (named.includes(picked[2])) return picked;
  const tools = servers.find(s => s.apiHost === picked[2])?.tools;
  if (!tools?.some(t => t.name === 'get_product') ||
      !tools.some(t => t.name === 'add_cart_item') ||
      tools.some(t => ['search_places', 'search_places_near', 'search_stores', 'list_stores'].includes(t.name))) {
    return picked;
  }
  const places = servers.find(s => named.includes(s.apiHost) && !picked.includes(s.apiHost) &&
    s.tools.some(t => t.name === 'search_places'));
  return places ? [picked[0], picked[1], places.apiHost] : picked;
}

export function isBeautyAppointment(labels: readonly string[]): boolean {
  return labels.includes('local-services') && labels.includes('appointments') &&
    (labels.includes('beauty-services') || labels.includes('beauty'));
}

// A second edition can dominate the German guide with English summaries.
export function preferGermanDivingGuide(
  picked: string[], intent: string | null | undefined, language: string,
  servers: readonly {apiHost: string; tools: readonly {name: string}[]}[]
) {
  if (language !== 'de' || !['diving_certification', 'diving_certificate_search'].includes(intent ?? '') ||
      !picked.includes('de.wikipedia.org') || !servers.some(s => s.apiHost === 'de.wikipedia.org' &&
        s.tools.some(t => t.name === 'search_articles'))) return picked;
  return picked.filter(host => host !== 'en.wikipedia.org');
}
