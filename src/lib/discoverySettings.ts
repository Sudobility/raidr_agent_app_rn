/** Searchable sources for nonlocal research. Each group of labels requires
 * at least one match. Rules are ordered from more specific to more general. */
export type DiscoveryRequest = {
  who?: unknown;
  how?: unknown;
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

// Intent candidates can include an inferred blog even when the user never
// named it. Its fixed Thai feed has no language parameter.
export function mismatchedArticleFeed(request: DiscoveryRequest, site: {
  apiHost: string; tools: readonly {name: string}[];
}) {
  const language = request.language?.toLowerCase().split(/[-_]/)[0];
  return site.apiHost === 'capywedding.com' && !!language && language !== 'th' &&
    request.resultKind === 'article' && request.selection === 'all' &&
    !!request.requestText && !/capy[ .-]*wedding/iu.test(request.requestText) &&
    site.tools.some(t => t.name === 'list_entries_page_blog') &&
    site.tools.every(t => ['list_entries_page_blog', 'create_order'].includes(t.name));
}

export function widgetMismatch(request: DiscoveryRequest, site: {
  apiHost: string; tools: readonly {name: string}[];
}) {
  // This editorial feed filters by topic but has no edition selector.
  // Preserve other UCI operations such as race schedules and rankings.
  const edition = request.language?.toLowerCase().split(/[-_]/)[0];
  if (edition && edition !== 'fr' && request.resultKind === 'article' &&
      request.labels.includes('news') && site.apiHost === 'fr.uci.org' &&
      site.tools.some(tool => tool.name === 'list_news')) return true;

  // A dealer location cannot satisfy an inventory search with product filters.
  if (request.resultKind === 'product' && request.selection === 'all' &&
      ['used_car_search', 'used_vehicle_search'].includes(request.intent ?? '') &&
      request.labels.some(label => ['used-cars', 'car-listings', 'vehicle-listings'].includes(label)) &&
      ['photon.komoot.io', 'nominatim.openstreetmap.org'].includes(site.apiHost) &&
      site.tools.length && site.tools.every(t =>
        ['search_places', 'search_places_near', 'list_places_of_kind_near'].includes(t.name))) return true;

  // These invitations grant app access. The blog endpoint needs an app hash.
  if (request.resultKind === 'article' && request.labels.includes('wedding-invitations') &&
      site.apiHost === 'indoor.flycomm.co' && site.tools.some(t => t.name === 'get_invite_link') &&
      site.tools.every(t => ['list_blog_posts', 'get_app_login_info', 'get_invite_link',
        'join_via_invite_link', 'get_invitation_auth_routing', 'create_stripe_checkout_session',
        'get_file', 'get_app_public_settings'].includes(t.name))) return true;

  const resumeServices = {
    intents: ['resume_writing_service_search', 'resume_writing_service', 'resume_service'],
    labels: ['careers', 'job-search', 'marketplace'],
  };
  const broadband = {
    intents: ['internet_provider_comparison', 'broadband_comparison', 'internet_provider_search'],
    labels: ['search', 'reviews', 'broadband', 'internet-providers'],
  };
  const deliveryLabels = ['food-delivery', 'food-ordering', 'grocery-shopping', 'groceries', 'meal-kits'];
  const rentalLabels = ['rental-listings', 'housing-search', 'room-rentals', 'property-listings'];
  const conventionalRates = request.labels.includes('interest-rates') &&
    !request.labels.some(l => ['crypto', 'defi', 'cryptocurrency'].includes(l));
  const showtimes = ['cinema-showtimes', 'movie-showtimes', 'showtimes', 'cinema-listings'];
  const rules = [
    {host: 'chargebee-infra.api.trainn.co', labels: showtimes,
      tools: ['get_video_xku3pzqp_subtitles', 'get_video_cwoqjgmz_subtitles', 'get_video_7fhah9qg_subtitles',
        'get_video_dier2fve_subtitles', 'get_video_nzsl87kn_subtitles', 'get_video_dier2fve_feedback',
        'get_video_7fhah9qg_feedback', 'get_video_nzsl87kn_feedback']},
    {host: 'www.movieboxpro.app', labels: showtimes, tools: ['create_index_index_srt_translate']},
    {host: 'opensubtitles.org', labels: showtimes, tools: ['list_anubis_static_locales_manifest']},
    {host: 'booking.bajaferries.com.mx', labels: ['train-tickets', 'bus-schedules', 'rail', 'bus-tickets'],
      intents: ['train_ticket_search', 'train_booking', 'bus_search', 'bus_ticket_search'],
      tools: ['create_es_book_journey_booking_journeysearch', 'create_es', 'create_es_2']},
    {host: 'api.autorefresh.io', labels: ['product-catalog', 'shopping'],
      intents: ['coffee_subscription', 'subscription_purchase'],
      tools: ['list_subscription_plans', 'get_account', 'validate_coupon', 'change_subscription_plan']},
    // Meeting configuration and attempts do not list physical rooms.
    {host: 'ceros.com', labels: ['room-booking', 'room-rentals', 'meeting-rooms'],
      tools: ['get_meeting_attempt', 'get_meeting_config', 'get_guest_meeting_config', 'list_meeting_attempts']},
    {host: 'chargeplanner.retailsonar.com', labels: ['room-booking', 'room-rentals', 'meeting-rooms'],
      tools: ['get_meeting']},
    // Store configuration and fit chats contain no product inventory.
    {host: 'cache-essential-apps.cc', labels: ['price-comparison', 'product-catalog', 'shopping'],
      tools: ['list_config_ecoflow_europe_myshopify']},
    {host: 'v2.sizeguides.eastsideco.io', labels: ['second-hand', 'product-catalog', 'price-comparison'],
      tools: ['get_assistant_suggestions', 'create_conversation']},
    ...(conventionalRates ? [
      {host: 'proxy.sky.money', tools: ['create', 'create_indexer']},
      {host: 'api.liquity.org', tools: ['list_website_borrow_rates', 'list_ethereum']},
    ] : [])
      .map(rule => ({...rule, intents: ['loan_search', 'loan_comparison'],
        labels: ['loans', 'personal-loans']})),
    ...[
      {host: 'accomapi.assistcard.com', tools: ['list_destinations', 'list_plan_modalities', 'list_residence_countries']},
      {host: '2.rome.api.flipkart.com', tools: ['suggest_flight_locations']},
      {host: 'compare.buyhatke.com', tools: ['get_flights', 'resolve_hotel_static_content']},
      {host: 'fly-cruises.com', tools: ['list_entries_page_compare', ...['en', 'ko', 'ja', 'zh'].map(lang => `list_entries_page_${lang}_compare`)]},
    ].map(rule => ({...rule, intents: ['ski_pass_comparison', 'ski_pass_search'],
      labels: ['ski-resorts', 'skiing', 'tickets']})),
    {host: 'bff-user.591.com.tw', labels: rentalLabels, tools: ['list_bank_latest_expired_unused']},
    {host: 'www.591.com.tw', labels: rentalLabels, tools: ['check_mobile_registered']},
    {host: 'swoo.cwa.gov.tw', labels: rentalLabels, tools: ['get_space_weather_indices_5min']},
    {host: 'api.sprig.com', labels: rentalLabels, tools: ['save_basic_information']},
    {host: 'parkshare-backend-production.up.railway.app', labels: ['bike-sharing', 'bike-rental', 'station-status'],
      tools: ['list_payments_config']},
    {host: 'www.trainingpeaks.com', labels: ['mobile-plans', 'telecom', 'broadband'],
      tools: ['search_training_plans', 'get_training_plan_price_stats', 'get_language_names']},
    {host: 'kundenservice.zvab.com', labels: ['auctions', 'collectibles', 'market-data'],
      tools: ['call_buying_help_aura_action', 'call_selling_help_aura_action', 'get_buying_help_aura_data', 'get_selling_help_aura_data']},
    {host: 'mirlo.space', labels: ['auctions', 'art-and-collectibles'], tools: ['list_top_sold_track_groups']},
    // Software licence prices and help articles cannot compare retail goods.
    {host: 'benchmarks.ul.com', labels: ['home-appliances', 'groceries', 'clothing', 'furniture', 'household-goods'],
      tools: ['list_cooltown_ajax_prices', 'list_generate_204', 'list_mktoutil_lpdomain']},
    {host: 'support.google.com', labels: ['home-appliances', 'groceries', 'clothing', 'furniture', 'household-goods'],
      intents: ['price_comparison', 'price_comparison_sites', 'product_comparison', 'product_price_comparison'],
      tools: ['list_search', 'list_render', 'create_logjourney']},
    {host: 'support.google.com', labels: ['auctions'], tools: ['list_search', 'list_render']},
    {host: 'api.knock.app', labels: ['auctions'], intents: ['auction_comparison', 'auction_site_comparison'], tools: ['place_bid']},
    {host: 'theplacetodeal.fr', labels: ['wellness', 'beauty-services'],
      tools: ['list_cgp_demo_slots', 'match_cgp_demo', 'start_cgp_demo', 'book_cgp_demo_slot']},
    {host: 'www.castorama.fr', labels: ['wellness', 'beauty-services'],
      tools: ['get_promotions_info', 'get_kitchen_appointment', 'list_sponsored_products', 'list_recommended_products',
        'list_frequently_bought_together', 'list_recently_viewed_products', 'list_fulfilment_options']},
    {host: 'www.beautefrancaise.fr', labels: ['deals', 'promotions'], tools: ['get_cart']},
    {host: 'mindbody.chilipiper.com', labels: ['wellness', 'beauty-services', 'deals'],
      tools: ['get_workspace_location_settings', 'select_conversation', 'get_widget_appearance']},
    {host: 'app.convertbox.com', labels: ['movie-showtimes', 'cinema', 'showtimes', 'event-tickets', 'events'],
      tools: ['get_embed_boxes', 'log_embed_box_view']},
    {host: 'kilolab.fr', labels: [...deliveryLabels, 'delivery'],
      intents: ['grocery_delivery', 'food_delivery', 'grocery_delivery_search', 'food_delivery_search'],
      tools: ['perform_stripe_action', 'get_order', 'transfer_washer_referral', 'create_instagram_coupon_code',
        'refund_stripe_payment', 'sign_up_user', 'list_catalog_tables', 'list_available_washers', 'list_catalog_namespaces']},
    {host: 'business.bookdelivery.com', labels: [...deliveryLabels, 'delivery'],
      intents: ['grocery_delivery', 'food_delivery', 'grocery_delivery_search', 'food_delivery_search'],
      tools: ['list_tienda_oficial', 'list_i18n_all', 'list_i18n_session_language']},
    {host: 'www.freshdirect.com', labels: deliveryLabels, intents: ['food_delivery', 'grocery_delivery', 'grocery_shopping'],
      tools: ['create_rb_bf98404ocs', 'list_analytics_session_api']},
    {host: 'www.seamless.com', labels: deliveryLabels,
      tools: ['list_eat_static_content', 'list_eat_static_content_unauth']},
    {host: 'auto.ria.com', labels: ['couch', 'furniture', 'home-furniture'],
      tools: ['search_cars']},
    {host: 'www.comparitech.com', intents: ['product_search', 'price_comparison'], labels: ['shopping', 'product-catalog', 'ecommerce'],
      tools: ['create', 'list_wp_admin_admin_ajax']},
    {host: 'www.expansion.com', intents: ['product_search', 'price_comparison'], labels: ['shopping', 'product-catalog', 'ecommerce'],
      tools: ['list_app_fondos_listacategoriasjson']},
    {host: 'comparador.expansion.com', intents: ['product_search', 'price_comparison'], labels: ['shopping', 'product-catalog', 'ecommerce'],
      tools: ['list_composer_logexecutionstats', 'list_anon_datatrans_applepay_config']},
    {host: 'rtings.com', intents: ['product_search', 'price_comparison'], labels: ['shopping', 'product-catalog', 'ecommerce'],
      tools: ['update_user_preferences', 'create_subscriptions_subscribe_non_user']},
    {host: 'www.lacucinaitaliana.it', intents: ['pattern_search'], labels: ['articles', 'knowledge-base', 'blogging'],
      tools: ['create_com_yv8', 'list_latest_articles_feed', 'create_associations', 'list_editor_picks', 'list_notices_served', 'create_payment_entitlement', 'list_privacy_experience', 'get_games']},
    {host: 'justrecipes.net', intents: ['pattern_search'], labels: ['articles', 'knowledge-base', 'blogging'],
      tools: ['list_recipes', 'list_comfort_food_dinner_collection_fr', 'list_latest_recipe_articles', 'list_curated_collections_fr', 'list_curated_collections_en']},
    ...[
      {host: 'biggo.jp', tools: ['search_products']},
      {host: 'login.blackrock.com', tools: ['get_registration_form']},
      {host: 'businessregistration.travelers.com', tools: ['create_user_profile', 'list_business_info_options']},
      {host: 'www.ringcentral.com', tools: ['get_account', 'get_account_business_address']},
      {host: 'lending.api.sui-prod.bluefin.io', tools: ['get_springsui_historical_rates', 'get_strategy_historical_tvl', 'get_springsui_lst_info', 'get_markets_state', 'list_unclaimed_rewards']},
      {host: 'app.usual.money', tools: ['get_protocol_stats', 'list_tokens', 'get_fungible_price', 'get_deposit_sync_chart', 'get_convert_gas_price', 'get_token_price', 'get_account_balance', 'get_about_info', 'get_profile_account']},
      {host: 'api.hyperlend.finance', tools: ['list_protocol_transactions', 'get_native_staking_apy', 'get_interest_rate_history', 'get_user_points', 'get_user_value_change', 'list_referrals', 'set_leaderboard_name', 'set_referred_by', 'register_referral_code']},
      {host: 'app.hyperlend.finance', tools: ['get_staking_rewards', 'get_account_balances', 'get_swap_quotes', 'list_account_transactions', 'get_swap_gas_price', 'get_token_allowance', 'get_deposit_status']},
      {host: 'entry-gateway.backend-prod.api.uniswap.org', tools: ['get_token_prices']},
      {host: 'prices.curve.finance', tools: ['get_crvusd_savings_statistics', 'list_dao_fee_settlements', 'get_crvusd_yield_basis_supply', 'list_lending_chains', 'get_token_usd_price']},
      {host: 'www.xe.com', tools: ['get_charting_rates', 'get_midmarket_rates', 'list_popular_currency_pairs', 'create_rate_alert', 'sign_up_currency_emails']},
      {host: 'data.beefy.finance', tools: ['get_vault_ranges', 'list_vault_average_apys', 'list_weekly_platform_stats']},
      {host: 'www.finder.com', tools: ['list_active_rewards']},
      {host: 'eu-data.kameleoon.io', tools: ['list_geolocation', 'list_ip', 'list_visit_visitor']},
      {host: 'me-qr.com', tools: ['list_currencies', 'list_plans']},
      {host: 'handytarife.check24.de', tools: ['apply_sim_filter', 'get_data_volume_widget', 'get_default_gratification_bar', 'get_handytarife_promotion', 'get_landingpage_gratification_bar', 'get_prepaid_promotion', 'list_bundle_popular_tariffs', 'list_provider_popular_tariffs']},
    ].map(site => ({...site, intents: ['bank_account_comparison', 'bank_account_search', 'savings_rate_comparison', 'mortgage_rates', 'credit_card_search', 'credit_card_comparison'],
      labels: ['banking', 'savings', 'mortgages', 'credit-cards', 'bank-accounts']})),
    ...[
      {host: 'rest.budgetair.com', tools: ['list_popular_airports', 'search_airports', 'search_low_price_flights']},
      {host: 'backend.leadconnectorhq.com', tools: ['list_calendar']},
      {host: 'www.fi.kayak.com', tools: ['get_trip', 'search_nearby_airports']},
    ].map(site => ({...site, intents: ['airport_parking', 'parking_search', 'parking_reservation'],
      labels: ['parking', 'parking-reservations']})),
    ...[
      {host: 'bonbanh.com', tools: ['search_cars']},
      {host: 'twgholidays.com', tools: ['list_resort_prices']},
      {host: 'www.discovercars.com', tools: ['create_llm_car_recommendations', 'create_offer_change_time', 'create_recent_searches', 'create_search_by_flight']},
      {host: '2.rome.api.flipkart.com', tools: ['fetch_page_content', 'suggest_flight_locations']},
    ].map(site => ({...site, intents: ['ride_search', 'carpool_search', 'ride_price_comparison'],
      labels: ['transport', 'carpools', 'ride-hailing']})),
    ...[
      {host: 'api.waqi.info', tools: ['get_current_location', 'refresh_air_quality_data', 'subscribe_mailing_list']},
      {host: 'consent.app.relyance.ai', tools: ['get_consent_banner', 'get_consent_config', 'get_consent_locale', 'get_visitor_location', 'list_consent_behaviors', 'list_processing_activities', 'list_request_urls_by_purpose', 'list_script_data_by_purpose']},
    ].map(site => ({...site, intents: ['internet_service_availability', 'broadband_comparison'],
      labels: ['internet', 'broadband', 'internet-providers', 'internet-access']})),
    {host: 'www.habitat.org', intents: ['apartment_rental', 'room_rental_search', 'room_rental', 'student_accommodation'],
      labels: ['rental-listings', 'housing', 'room-rentals'], tools: ['list_country_code', 'list_default_files_icons_icon_select_map', 'create_sitewide_alert_load']},
    {host: 'main--petplace--hlxsites.aem.live', intents: ['apartment_rental', 'room_rental_search', 'room_rental', 'student_accommodation'],
      labels: ['rental-listings', 'housing', 'room-rentals'], tools: ['list_pet_adoption_placeholders', 'list_placeholders']},
    {host: 'api.pawprint.dev', intents: ['apartment_rental', 'room_rental_search', 'room_rental', 'student_accommodation'],
      labels: ['rental-listings', 'housing', 'room-rentals'], tools: ['list_service_available_slots', 'get_platform_fees', 'get_service', 'list_directory']},
    {host: 'buy.garmin.com', intents: ['free_giveaways'],
      labels: ['community', 'promotions', 'deals'], tools: ['get_priced_cart', 'remove_promotion_from_cart', 'remove_cart_item', 'list_recent_media', 'search_customer_categories']},
    {host: 'ccgw.oncehub.com', intents: ['helpline_search', 'mental_health_counseling', 'youth_mental_health_hotline'],
      labels: ['mental-health', 'crisis-support'], tools: ['create_co_start', 'list_co_bots_display_settings']},
    {host: 'main--petplace--hlxsites.aem.live', intents: ['pet_insurance_comparison'], labels: ['pet-insurance'],
      tools: ['list_pet_adoption_placeholders']},
    {host: 'beoecomapi.bang-olufsen.com', intents: ['product_search'], labels: ['grocery-shopping'],
      tools: ['create_stockoperation_skuavailability', 'list_ecomoperations_cart_emptycartpreviewpage']},
    {host: 'tienda.consum.es', intents: ['meal_box_search'], labels: ['meal-kits'],
      tools: ['list_languages', 'calculate_cart_for_zone', 'get_home_top_carousel_content', 'get_shipping_config']},
    {host: 'www.physiology.org', intents: ['telehealth_session_search'], labels: ['telehealth'],
      tools: ['list_rest_api_rd_login_status_fullname']},
    {host: 'ucla.api.geckoengage.com', intents: ['tutor_search'], labels: ['entrance-exams'],
      tools: ['create_workflows_trigger', 'list_chat_widgets']},
    {host: 'utk.api.geckoengage.com', intents: ['tutor_search'], labels: ['entrance-exams'],
      tools: ['create_workflows_trigger', 'list_chat_widgets']},
    {host: 'www.aircreebec.ca', intents: ['trip_search'], labels: ['travel'],
      tools: ['create_jsd_oneshot_b9d4778be3d9_0_626646970207069_1795803923_y_z']},
    {host: 'api.reservations.aircreebec.ca', intents: ['trip_search'], labels: ['travel'],
      tools: ['create_sessions_initialize']},
    {host: 'noibu.com', intents: ['conversation_topics'], labels: ['articles'],
      tools: ['list_recommended_questions', 'create_chat_session', 'mark_thread_message_read']},
    {host: 'seller.alibaba.com', intents: ['apartment_rental'], labels: ['vacation-rentals'],
      tools: ['list_banners']},
    {host: 'jomashop.com', intents: ['product_search'], labels: ['shopping'],
      tools: ['create_shipping_offer_quote', 'create_warranty_customer', 'get_cart', 'get_shipping_offers_config']},
    {host: 'www.tomshardware.com', intents: ['product_search'], labels: ['shopping'],
      tools: ['create_events_handler_future_ecomtech_hawk_widgets_v1', 'create_events_handler_future_ecomtech_hawk_widgets_v1_2']},
    {host: 'artistalley.org', intents: ['birthday_wishes'],
      labels: ['articles', 'community', 'recommendations'], tools: ['get_search_suggestions', 'get_inbox_pulse', 'get_organize_link']},
    // Card offers are distinct from payment methods, store rewards and vehicle financing.
    ...[
      {host: 'www.pricecharting.com', tools: ['search_products_autocomplete']},
      {host: 'cashback.opera.com', tools: ['update_cashback_user', 'get_cashback_balances', 'get_cashback_program_join_info', 'get_cashback_balance_limit', 'get_cashback_program_user', 'list_purchasable_items', 'list_payout_requests', 'get_cashback_user_status', 'get_payout_settings']},
      {host: 'cardsrelay.com', tools: ['get_quote', 'list_catalogue_countries', 'list_catalogue', 'list_coins']},
      {host: 'stats.cardsrelay.com', tools: ['create_checkout', 'get_coin_rate']},
      {host: 'coupert.com', tools: ['list_cashback_clicks', 'list_cashback_activity_stores', 'list_store_coupons', 'get_member_gift_card_stats', 'list_price_drop_products', 'list_price_drop_percentages', 'list_all_products']},
      {host: 'creditapplication.harley-davidson.com', tools: ['get_dealer', 'search_address_post', 'search_address_get', 'search_dealers', 'schedule_appointment', 'submit_application', 'send_protection_products_list', 'check_duplicate_application']},
      {host: 'www.cardbenefits.citi.com', tools: ['list_delivery']},
      {host: 'checkout.com', tools: ['get_phone_validation_settings', 'get_payment_method_merchant_token', 'get_shipping_address', 'list_authentication_hints', 'get_payment_method_billing_address', 'respond_to_authentication_challenge', 'list_authentication_challenges', 'list_shipping_addresses']},
      {host: 'uptodate.com', tools: ['evaluate_cme_redemption']},
      {host: 'api.gocardless.com', tools: ['list_supported_countries']},
      {host: 'producer.opus.pro', tools: ['get_credits', 'redeem_promo_code', 'create_credit_pack_checkout']},
      {host: 'gocardless.com', tools: ['get_available_slots', 'get_recover_failed_payments_info', 'get_international_payments_info', 'get_distribution_draft', 'get_credentials', 'list_credentials', 'list_tenant_distribution']},
    ].map(site => ({...site, intents: ['credit_card_search', 'credit_card_comparison'],
      labels: ['credit-cards', 'finance', 'banking']})),
    {host: 'cruises.united.com', intents: ['credit_card_search', 'credit_card_comparison'],
      labels: ['credit-cards', 'banking', 'finance'], tools: ['get_site_config', 'list_cruise_lines', 'search_cruise_filter_options', 'make_payment', 'get_booking', 'list_redeemable_bonus_offers', 'get_invoice', 'list_states']},
    {host: 'cruise-with-points.marriott.com', intents: ['credit_card_search', 'credit_card_comparison'],
      labels: ['credit-cards', 'banking', 'finance'], tools: ['list_departure_ports', 'list_cruise_lines', 'get_cruise_filter_options_extended', 'get_cruise_filter_options', 'get_destination_typeahead_config']},
    {host: 'www.nz.kayak.com', intents: ['credit_card_search', 'credit_card_comparison'],
      labels: ['credit-cards', 'banking', 'finance'], tools: ['list_trending_flight_destinations', 'get_active_trip', 'get_trip_data', 'get_data_sharing_opt_out', 'list_direct_flights', 'find_nearby_airports', 'list_trending_hotel_destinations', 'list_nearby_hotels']},
    {host: 'www.za.kayak.com', intents: ['credit_card_search', 'credit_card_comparison'],
      labels: ['credit-cards', 'banking', 'finance'], tools: ['list_suggested_flight_destinations', 'get_active_trip', 'get_trip_data', 'get_data_sharing_opt_out', 'get_trending_flight_destinations', 'find_nearby_airports', 'get_direct_flight_destinations', 'get_trending_hotel_destinations', 'get_nearby_hotels', 'get_curated_stays']},
    // Employment and applicant operations cannot find paid resume writers.
    {...resumeServices, host: 'hh.kz', tools: ['search_jobs']},
    {...resumeServices, host: 'remotive.com', tools: ['search_remote_jobs']},
    {...resumeServices, host: 'careers.docusign.com',
      tools: ['list_jobs', 'search_keywords', 'upload_resume_for_matching', 'find_similar_jobs']},
    {...resumeServices, host: 'careers.epam.com', tools: ['list_jobs_search_careers_i18n', 'create_logs_public_ui']},
    {...resumeServices, host: 'outsource.api.2gis.com',
      tools: ['list_vacancy_map_markers', 'list_vacancies', 'list_vacancy_category_aliases']},
    // Chat sockets and feature flags provide no network plans.
    {...broadband, host: 'socket.idoctor.kz', tools: ['list_socket', 'create_socket']},
    {...broadband, host: 'livechat-02.chat2desk.kz', tools: ['create_start', 'list_packs_manifest']},
    // Activity previews lack rail fares. Parking zones lack housing inventory.
    {host: 'fareharbor.com', labels: ['rail', 'train-tickets', 'train-travel'], intents: ['train_booking', 'train_ticket_search'],
      tools: ['get_next_available_date', 'list_bookability', 'list_price_preview_per_availability', 'list_price_preview_per_date_range', 'list_price_preview_per_day', 'list_price_preview_per_item']},
    {host: 'app.parkmobile.io', labels: ['property-listings', 'housing-listings', 'rental-listings', 'apartment-rentals'],
      tools: ['end_parking', 'get_zone_details', 'list_nearby_venue_pois', 'list_parking_sessions', 'list_venues', 'search_transient_zones', 'search_zones']},
    {host: 'tires.costco.com', labels: ['property-listings', 'housing-listings', 'rental-listings', 'apartment-rentals'],
      tools: ['search_warehouses_by_location']},
    {host: 'parkmobile.io', labels: ['property-listings', 'housing-listings', 'rental-listings', 'apartment-rentals'],
      tools: ['list_parking_zones_map']},
    {host: 'spothero.com', labels: ['property-listings', 'housing-listings', 'rental-listings', 'apartment-rentals'],
      tools: ['list_airports', 'search_guest_recent_facilities', 'list_favorite_facilities', 'list_user_recent_facilities', 'get_destination_parking_rates', 'get_city_parking_rates', 'list_category_parking', 'list_guest_recent_facilities']},
    // Product and subscription prices lack desk rates. Calendar meetings lack physical rooms.
    {host: 'voip.ms', labels: ['price-comparison', 'pricing-comparison', 'subscriptions'], intents: ['coworking_pricing_comparison', 'coworking_price_comparison', 'coworking_pricing'],
      tools: ['get_smarter_spending_fax_pricing', 'get_smarter_spending_pricing', 'get_smarter_spending_sip_trunk_pricing', 'get_smarter_spending_tollfree_fax_pricing']},
    {host: 'it.squarespace.com', labels: ['price-comparison', 'pricing-comparison', 'subscriptions'], intents: ['coworking_pricing_comparison', 'coworking_price_comparison', 'coworking_pricing'],
      tools: ['get_pricing_plan', 'get_subscription_price', 'list_billing_subscriptions', 'list_domain_plans', 'list_financing_offers_2', 'list_pricing_rates', 'list_quota', 'list_series']},
    {host: 'kingsprice.com', labels: ['price-comparison', 'pricing-comparison', 'subscriptions'], intents: ['coworking_pricing_comparison', 'coworking_price_comparison', 'coworking_pricing'],
      tools: ['get_push_subscription_status']},
    {host: 'biggo.com.tw', labels: ['price-comparison', 'pricing-comparison', 'subscriptions'], intents: ['coworking_pricing_comparison', 'coworking_price_comparison', 'coworking_pricing'],
      tools: ['search_products']},
    {host: 'biggo.co.th', labels: ['price-comparison', 'pricing-comparison', 'subscriptions'], intents: ['coworking_pricing_comparison', 'coworking_price_comparison', 'coworking_pricing'],
      tools: ['search_products']},
    {host: 'formstack.com', labels: ['booking', 'reservations', 'appointments'], intents: ['meeting_room_booking', 'meeting_room_search'],
      tools: ['get_guest_meeting_config', 'get_meeting_attempt', 'get_meeting_config', 'get_ownership_scheduling_link', 'get_workspace', 'list_meeting_attempts']},
    {host: 'go.openvpn.net', labels: ['booking', 'reservations', 'appointments'], intents: ['meeting_room_booking', 'meeting_room_search'],
      tools: ['get_group_scheduling_links', 'get_meeting', 'get_meeting_attempt', 'get_meeting_type', 'get_scheduling_draft', 'get_tenant', 'get_tenant_workspace_meeting_type', 'list_custom_drafts', 'list_suggested_slots', 'list_users', 'list_workspace_meeting_types', 'list_workspaces']},
    {host: 'fareharbor.com', labels: ['booking', 'reservations', 'appointments'], intents: ['meeting_room_booking', 'meeting_room_search'],
      tools: ['list_price_preview_per_day']},
    // A vendor directory doesn't compare residential internet plans.
    {host: 'service-provider.zyxel.com', labels: ['internet-providers', 'broadband', 'internet-service'],
      tools: ['list_service_provider']},
    // Transit stops and event calendars have no parking inventory or rates.
    ...[
      {host: 'ksrtc.in', tools: ['list_dropoffs_by_city', 'list_pickups_by_city']},
      {host: 'www.palast.berlin', tools: ['list_shows_and_tickets', 'list_shows_and_tickets_russian',
        'list_shows_and_tickets_french', 'list_shows_and_tickets_dutch', 'get_spooky_show_page',
        'get_blinded_by_delight_show_page', 'list_shows_and_tickets_danish', 'list_shows_and_tickets_english']},
      {host: 'dayt.events', tools: ['list_courses', 'list_berlin_comedy_events',
        'list_berlin_theater_events', 'list_events', 'list_courses_english']},
    ].map(site => ({...site, labels: ['parking', 'parking-reservations', 'find-parking']})),
    {host: 'comparemylaundry.co.uk', labels: ['energy-comparison', 'energy-providers', 'energy-tariffs'],
      tools: ['list_offers', 'list_offers_mine', 'list_offer_packages', 'list_cleaner_services',
        'get_cleaner_quote_results', 'get_cleaner', 'set_collection_delivery_offering', 'list_cleaners']},
    // ISCorp's own appointment calendar has no municipal, clinic or parking inventory.
    {host: 'iscorp.com', labels: ['government-services', 'municipal-services', 'find-doctors',
      'healthcare-professionals', 'parking-reservations'],
      tools: ['get_appointment', 'get_appointment_meta', 'get_appointment_type_availability',
        'list_settings', 'list_appointment_types']},
    {...broadband, host: 'detmir.kz', tools: ['get_eval', 'create_features']},
    // Marketing identity and hotel claims cannot verify prospective roommates.
    {host: 'us.api.userled.io', intents: ['roommate_search'], labels: ['identity-verification'],
      tools: ['create_inbound_campaigns_match', 'create_identify']},
    {host: 'onboard.triptease.io', intents: ['roommate_search'], labels: ['identity-verification'],
      tools: ['list_identity', 'list_claim']},
    {host: 'somni.accenture.com', intents: ['roommate_search'], labels: ['identity-verification'],
      tools: ['create_ee_or2_interact', 'create_ee_or2_identity_acquire', 'create_ee_or2_privacy_set_consent']},
    // Emissions tables and service history make lists contain no inventory.
    {host: 'ce.lamborghini.com', labels: ['used-cars', 'car-listings', 'vehicle-listings'],
      intents: ['used_car_search', 'used_vehicle_search'],
      tools: ['get_huracan_sto_consumption_emissions', 'get_revuelto_consumption_emissions',
        'get_revuelto_and_temerario_consumption_emissions', 'get_temerario_consumption_emissions']},
    {host: 'server.popbrain.ai', labels: ['used-cars', 'car-listings', 'vehicle-listings'],
      intents: ['used_car_search', 'used_vehicle_search'], tools: ['list_service_history_makes']},
    {host: 'la.ixl.com', labels: ['fitness-classes'],
      tools: ['get_family_subscription_price', 'get_signin_info', 'end_focus_zone', 'get_focus_zone_status', 'change_account_edition']},
    {host: 'essential.classdojo.com', labels: ['fitness-classes'],
      tools: ['get_announcement', 'create_checkout_session', 'create_payment_update_session', 'create_billing_portal_session', 'update_subscription']},
    {host: 'api.sumii.art', labels: ['card-grading'],
      tools: ['create_batch_online_payment', 'calculate_generation_cost', 'list_membership_prices', 'list_agents',
        'list_image_to_image_models', 'list_image_to_video_models', 'list_text_to_video_models']},
    {host: 'www.jabra.com', labels: ['card-grading'], tools: ['list_product_reviews']},
    {host: 'www.citi.com', labels: ['card-grading'],
      tools: ['get_credit_card_offer_pricing', 'get_credit_card_offer_pricing_positioning', 'get_bank_rates']},
    {host: 'pro.ixl.com', labels: ['fitness-classes'],
      tools: ['pose_practice_question', 'get_practice_recommendation', 'get_family_subscription_price', 'get_signin_info', 'calculate_family_sales_tax']},
    {host: 'classdojo-for-districts.ghost.io', labels: ['fitness-classes'], tools: ['list_ghost_content_tiers']},
    {host: 'setapp.com', labels: ['fitness-classes'], tools: ['get_minimum_membership_price', 'get_app_previews']},
    {host: 'dvc-lightcycle-api.wdprapps.disney.com', labels: ['fitness-classes'],
      tools: ['calculate_membership_cost', 'list_offers', 'list_club_resort', 'list_blt_resort', 'list_bcv_resort', 'list_akv2_resort',
        'get_resort_details', 'list_vwl_resort', 'list_bwalk_resort']},
    {host: 'blog.pricecharting.com', labels: ['card-grading'], tools: ['list', 'list_search_label_sets']},
    {host: 'us.api.userled.io', labels: ['flatshare', 'room-rentals', 'housing', 'real-estate'],
      tools: ['create_inbound_campaigns_match', 'create_identify']},
    {host: 'onboard.triptease.io', labels: ['flatshare', 'room-rentals', 'housing', 'real-estate'],
      tools: ['list_identity', 'list_claim']},
    {host: 'data.eu.pendo.io', labels: ['student-housing', 'housing', 'rental-listings'],
      tools: ['get_data_guide', 'get_data_guide_2']},
    {host: 'us-west-2-chat-server.frontapp.com', labels: ['phone-buyback', 'used-phones', 'device-valuation', 'used-goods-selling'],
      tools: ['get_conversation_messages', 'initialize_chat_session']},
    {host: 'e9a53e6a1515ea5aa010fd276844ce.0b.environment.api.powerplatform.com',
      labels: ['education', 'scholarships', 'financial-aid', 'university'],
      tools: ['list_powervirtualagents_bots_directline_botdetails', 'list_powervirtualagents_regionalchannelsettings',
        'list_powervirtualagents_botsbyschema_crd9c_eddieaienabled_canvas']},
    {host: 'clutch.co', labels: ['home-services', 'laundry-services', 'cleaning'],
      tools: ['get_hiring_recommended_providers', 'get_pricing_recommended_providers',
        'get_here_now_films_portfolio', 'list_directory_facets', 'get_connections', 'list_articles']},
    {host: 'www.bigbasket.com', labels: ['subscriptions', 'product-search'],
      tools: ['get_user_header_info', 'get_cart', 'get_delivery_area_info', 'get_site_footer_links', 'list_categories']},
    {host: 'www.kinguin.net', labels: ['product-search', 'price-comparison'],
      tools: ['list_badge_banners', 'get_current_basket', 'list_product_ingame_filter_categories']},
    {host: 'retailing.jp.yamaha.com', labels: ['product-search', 'price-comparison', 'shopping'],
      tools: ['list_generate_204', 'list_mktoutil_lpdomain']},
    {host: 'consensus.app', labels: ['funeral-services', 'rental-listings', 'housing-search', 'coworking'],
      tools: ['list_pricing_plans', 'get_churnkey_user_hash']},
    {host: 'quickbooks.intuit.com', labels: ['funeral-services', 'rental-listings', 'housing-search', 'coworking'],
      tools: ['list_au_billing_offers', 'list_sg_billing_offers', 'get_us_supernova_pricing_features', 'get_us_pricing_features', 'list_us_billing_offers']},
    {host: 'ultahost.com', labels: ['funeral-services', 'rental-listings', 'housing-search', 'coworking'],
      tools: ['get_currency_rates']},
    {host: 'cost-calculator.skuad.io', labels: ['funeral-services', 'rental-listings', 'housing-search', 'coworking'],
      tools: ['list_cost_calculator_active_country_list', 'create_cost_calculator_pdf']},
    {host: 'marketplace.roll20.net', labels: ['funeral-services', 'rental-listings', 'housing-search', 'coworking'],
      tools: ['get_bundle_price', 'get_recommendations']},
    {host: 'riverside.com', labels: ['funeral-services', 'rental-listings', 'housing-search', 'coworking'],
      tools: ['get_pricing_plans', 'get_plans_pricing', 'list_plans']},
    {host: 'www.hostgator.com', labels: ['home-services', 'live-music', 'funeral-services', 'rental-listings', 'housing-search', 'coworking'],
      tools: ['get_wordpress_pro_price', 'get_wordpress_choice_plus_price', 'get_wordpress_plus_price',
        'get_vps_dedicated_plan_tables', 'get_dedicated_nvme_32_cpanel_price', 'get_vps_nvme_4_cpanel_price',
        'get_wordpress_enterprise_price']},
    {host: 'api.musicfyai.com', labels: ['home-services', 'live-music', 'funeral-services', 'rental-listings', 'housing-search', 'coworking'],
      tools: ['get_site_config', 'get_usage_policy']},
    {host: 'www.cargurus.com', labels: ['phone-buyback', 'phone-resale'],
      tools: ['get_sales_tax_info', 'list_recent_searches', 'create_ai_discovery_conversation',
        'submit_finance_lead', 'estimate_postal_code', 'generate_compare_ai_summary']},
    {host: 'dmarket.com', labels: ['phone-buyback', 'phone-resale'],
      tools: ['create_offers', 'update_offers', 'create_instant_sale', 'appraise_targets', 'appraise_offers',
        'calculate_favorites_notification', 'update_favorites_notification', 'delete_favorites_notification',
        'list_market_product_min_prices', 'claim_reward', 'list_sell_promo_end', 'get_deals']},
    ...['guardians.auctions.mlb.com', 'dbacks.auctions.mlb.com', 'astros.auctions.mlb.com'].map(host => ({
      host, labels: ['phone-buyback', 'phone-resale'],
      tools: ['list_isynapp_viewauction_referencetime', 'list_isynapp_allproduct', 'list_isynapp_showpage_jsview'],
    })),
    {host: 'www.zvab.com', labels: ['phone-buyback', 'phone-resale'], tools: ['get_book_pricing']},
    ...['cut-off-wheels.en.made-in-china.com', 'changhongtool.en.made-in-china.com',
      'worlds-valves.en.made-in-china.com'].map(host => ({
      host, intents: ['product_search', 'product_comparison'], labels: ['shopping', 'product-catalog'],
      tools: ['list_recent_order_records', 'list_similar_products', 'get_product_detail', 'get_product_awards',
        'list_recommended_videos', 'list_countries_for_freight', 'estimate_sea_freight_fee', 'search_ports',
        'list_product_recent_orders', 'estimate_freight_fare', 'get_product_quick_price_info', 'list_all_countries',
        'list_ports', 'get_product_expo_show', 'get_product_info'],
    })),
    {host: 'api.privacy-center.org', labels: ['pet-adoption'],
      tools: ['get_food_near_me', 'get_home', 'list_resources_global_finder', 'use_fifty_fifty_joker',
        'check_can_call_recipient', 'list_resources_content', 'set_country_code', 'get_new_request_form',
        'initiate_channel', 'list_available_actions', 'list_user_activities']},
    {host: 'app.meetami.ai', labels: ['pet-adoption'], tools: ['create_chats_enabled']},
    {host: 'www.iberlibro.com', labels: ['phone-buyback', 'phone-resale'],
      tools: ['get_book_pricing', 'update_shopping_basket']},
    {host: 'auctions.nhl.com', labels: ['phone-buyback', 'phone-resale'],
      tools: ['get_auction_bid_updates', 'get_auction_reference_time', 'get_auction_detail', 'get_product_detail']},
    {host: 'ring.com', intents: ['product_search', 'product_comparison'], labels: ['shopping', 'product-catalog'],
      tools: ['create_cart', 'estimate_delivery', 'upload_customer_review_media', 'check_proinstall_availability',
        'check_sidewalk_coverage', 'submit_customer_review', 'submit_product_rating']},
    {host: 'kimi.ai', intents: ['product_search', 'product_comparison'], labels: ['shopping', 'product-catalog'],
      tools: ['get_shared_conversation', 'get_kimiplus_assistant', 'list_bots']},
    {host: 'api.dmarket.com', labels: ['phone-buyback', 'phone-resale'],
      tools: ['list_exchange_market_items', 'list_marketing_main_page_category_best_prices',
        'list_currency_rate_rates']},
    {host: 'www.sudoku-online.org', labels: ['board-games', 'gaming', 'games'],
      intents: ['game_ratings'],
      tools: ['get_classic_sudoku', 'get_mega_sudoku', 'get_extreme_sudoku', 'get_killer_sudoku', 'get_page_vote_counts']},
    {host: 'play.chessbase.com', labels: ['ratings', 'board-games', 'reviews'],
      intents: ['game_ratings', 'board_game_search', 'game_recommendation', 'game_recommendations'],
      tools: ['list_slow_rankings', 'list_bullet_rankings', 'list_blitz_rankings', 'list_tournament_calendar', 'get_platform_statistics']},
    {host: 'shop.rtings.com', labels: ['shopping', 'product-comparison', 'price-comparison'],
      intents: ['product_search', 'product_comparison'],
      tools: ['get_cart', 'get_offer', 'get_one_click_checkout_settings', 'get_recommendations']},
    // Dogin commerce operations were catalogued under the Places API origin.
    {host: 'places.googleapis.com', labels: ['shopping', 'product-catalog'],
      tools: ['get_product_size_recommendation', 'submit_pet_measurements', 'list_product_sizes',
        'update_product_sizes', 'list_brands_admin', 'get_order', 'autocomplete_place', 'list_public_presale_gps',
        'list_categories', 'list_productos_mias', 'get_catalog', 'delete_product', 'delete_seller_integration',
        'delete_product_image', 'remove_cart_item', 'list_my_integrations']},
    {host: 'legoeducation.23video.com', labels: ['shopping', 'product-catalog'],
      tools: ['list_concatenate', 'list_photo_subtitle_list', 'list_photo_subtitle_data']},
    {host: 'magiclayer.bose.com', labels: ['shopping', 'product-catalog'],
      tools: ['get_poll_widget_detail_report', 'get_poll_widget_summary_report',
        'get_widget_user_sentiment_summary_report', 'get_chapter_summary_report',
        'get_experience_stream_report', 'get_project_stream_report', 'get_signin_widget_detail_report',
        'get_project_engagement_summary_report']},
    {host: 'www.rendertool.lighting.philips.com', labels: ['shopping', 'product-catalog'],
      tools: ['list_languages', 'get_english_translations', 'list_ral_colors', 'list_heights']},
    {host: 'search-api.dev.au-se1.gcp.finder.com', labels: ['loans', 'personal-loans', 'credit-cards', 'mortgages', 'savings'],
      tools: ['send_passwordless_email']},
    {host: 'customers.mattermost.com', labels: ['food-delivery', 'groceries'],
      tools: ['list_products']},
    {host: 'api-v2.spark.finance', labels: ['savings', 'bank-accounts', 'loans', 'personal-loans'],
      tools: ['list_ip_status', 'list_savings_rate', 'list_spark_savings']},
    {host: 'docs.pendle.finance', labels: ['loans', 'personal-loans'],
      tools: ['list_generate_204', 'list_indicators']},
    {host: 'www.hopper.com', labels: ['credit-cards', 'loans', 'personal-loans'],
      tools: ['search_airports', 'get_ai_user_context', 'get_published_flash_sale', 'get_deal_tiles', 'get_flash_sale_user_claim']},
    {host: 'clerk.consensus.app', labels: ['credit-cards'],
      tools: ['get_credits', 'get_generation', 'get_spend_report']},
    {host: 'across.hyperlend.finance', labels: ['savings', 'interest-rates'],
      tools: ['list_swap_chains', 'list_swap_tokens']},
    {host: 'rest.budgetair.com', intents: ['bus_ticket_booking', 'bus_ticket_search', 'bus_ticket_comparison'],
      labels: ['bus-tickets', 'bus-travel', 'highway-buses'],
      tools: ['search_low_price_flights', 'search_airports', 'list_popular_airports']},
    {host: 'cp-api.v-app.vn', labels: ['pharmacies', 'pharmacy', 'drugstores'],
      tools: ['get_policy_sdk_cookie_consents_online_vinmec_com', 'list_policy_sdk_cookie_consents_online_vinmec_com']},
    {host: 'cvsh-tv.qumucloud.com', labels: ['pharmacies', 'pharmacy', 'drugstores'],
      tools: ['list_2_widgets_5jasnpbdrkbeppurgu6fvo']},
    {host: 'resdirekt.se', labels: ['car-rental'],
      tools: ['list_daily_prices', 'list_currency_rates', 'search_places', 'get_search_results']},
    {host: 'backend.leadconnectorhq.com', labels: ['car-rental'],
      tools: ['list_calendar', 'list_properties', 'get_prices', 'check_availabilities']},
    {host: 'www.thesportsdb.com', intents: ['product_search', 'product_comparison'],
      labels: ['shopping', 'product-catalog'],
      tools: ['list_upcoming_league_events', 'list_recent_league_results', 'search_leagues',
        'list_team_recent_results', 'list_team_upcoming_events', 'get_league_table', 'search_teams', 'list_events_on_day']},
    {host: 'kingsprice.com', labels: ['pharmacy', 'medications', 'prescription-drugs', 'car-rental'],
      tools: ['search_site', 'get_push_subscription_status', 'list_products_price_history', 'list_news_comments', 'list_saved_articles']},
    {host: 'www.rentalcars.com', labels: ['car-rental'],
      tools: ['list_sink', 'create_event_publisher_publish_web_actionevent']},
    {host: 'scripts.stay22.com', labels: ['car-rental'],
      tools: ['classify_article_destination', 'extract_article_location_links', 'get_contextual_hyperlinks']},
    {host: 'neo-wp.cartrawler.com', labels: ['moving-services', 'car-rental'],
      tools: ['create_campaign_service_banner', 'list_config_service_init']},
    ...['kyiv.karabas.com', 'kharkiv.karabas.com', 'lviv.karabas.com'].map(host => ({
      host, labels: ['camera-rental', 'equipment-rental', 'camera-gear'], tools: ['list_events'],
    })),
    ...['kyiv.karabas.com', 'kharkiv.karabas.com', 'lviv.karabas.com'].map(host => ({
      host, intents: ['camera_rental', 'equipment_rental'], labels: ['marketplace', 'product-catalog'],
      tools: ['list_events'],
    })),
    {host: 'klconcert.com', labels: ['flights', 'airline', 'flight-search'],
      tools: ['list_concerts', 'list_past_concerts', 'list_singapore_concerts', 'list_concerts_december_2026',
        'list_comedy_events', 'get_event_tip_status']},
    {host: 'api.hyperlend.finance', labels: ['personal-loans', 'mortgages', 'home-loans'],
      tools: ['get_interest_rate_history', 'get_native_staking_apy', 'get_whlp_market_apy',
        'list_protocol_transactions', 'get_user_points', 'get_user_value_change', 'list_referrals', 'get_user_value_change',
        'get_user_transaction_history', 'set_referred_by', 'set_leaderboard_name', 'register_referral_code']},
    {host: 'pricing-context-service.personalization.vpsvc.com', labels: ['clothing-shopping', 'suits', 'dresses'],
      tools: ['get_pricingcontext_vistaprint_us', 'get_pricingcontext_vistaprint_us_2']},
    {host: 'auth.deriv.com', labels: ['savings', 'bank-accounts'],
      tools: ['submit_registration_flow', 'submit_recovery_flow', 'submit_settings_flow',
        'get_fedcm_parameters', 'start_recovery_flow', 'get_recovery_flow']},
    {host: 'compare.porsche.com', labels: ['energy-providers', 'ride-hailing', 'transit'],
      tools: ['get_dealers', 'get_dealers_region', 'list_user_information']},
    {host: 'danawa.com', labels: ['energy-providers'],
      tools: ['generate_qr_code']},
    {host: 'grants.nih.gov', labels: ['energy-assistance'],
      tools: ['list_generate_204']},
    {host: 'www.congstar.de', labels: ['package-tracking', 'parcel-tracking', 'shipment-tracking'],
      tools: ['get_cart_state']},
    {host: 'developers.partners.airalo.com', labels: ['package-tracking', 'parcel-tracking', 'shipment-tracking'],
      tools: ['create_raiz5jee8eiph0eefoov_user_trackings']},
    {host: 'gepi.global-e.com', labels: ['shipping-rates', 'parcel-shipping'],
      tools: ['get_market_localization', 'get_pricing_localization']},
    {host: 'www.viator.com', labels: ['government-services', 'document-requirements'],
      tools: ['get_contact_options', 'save_cookie_consent_preferences']},
    {host: 'vap.expedia.com', labels: ['government-services', 'document-requirements'],
      tools: ['create_vaclog_log', 'list_vacservice_channelorigins_10029_220083_c3_148_aggregateconf']},
    {host: 'teams.skillshare.com', labels: ['meal-kits', 'meal-plans'],
      tools: ['get_subscription_coupon']},
    {host: 'join.skillshare.com', labels: ['meal-kits', 'meal-plans'],
      tools: ['get_subscription_coupon']},
    {host: 'api.statsigcdn.com', labels: ['meal-kits', 'meal-plans'],
      tools: ['get_checkout_status', 'list_my_programs', 'register_account', 'start_passwordless_login']},
    {host: 'ubereats.com', labels: ['meal-kits', 'meal-plans'],
      tools: ['get_cart_summary']},
    {host: 'cooking.nytimes.com', labels: ['meal-kits', 'meal-plans'],
      tools: ['create_dismiss', 'create_displayed']},
    {host: 'bf02182chf.bf.dynatrace.com', labels: ['personal-loans', 'loans'],
      tools: ['list_bf']},
    {host: 'pay.kaspi.kz', labels: ['credit-cards'],
      tools: ['list_artery_dismiss_password_change']},
    {host: 'smetrics.marriott.com', labels: ['credit-cards'],
      tools: ['create_ee_or2_interact']},
    {host: 'smetrics.fcbarcelona.cat', labels: ['donations', 'charitable-giving'],
      tools: ['list_id']},
    {host: 'widget-backend.tgbwidget.com', labels: ['donations', 'charitable-giving'],
      tools: ['create_currencies_list', 'create_initialize']},
    {host: 'www.ee.t.kyoto-u.ac.jp', labels: ['university', 'admissions'],
      tools: ['list_generate_204']},
    {host: 'us01.rec.mouseflow.com', labels: ['careers', 'job-search'],
      tools: ['create_dom', 'create_html', 'list_init']},
    {host: 'careers.doofinder.com', labels: ['golf', 'golf-courses'],
      tools: ['confirm_interview_schedule', 'update_interview_schedule_status']},
    {host: 'calendar.fide.com', labels: ['golf', 'golf-courses'],
      tools: ['create_calendar_edit', 'create_calendar_server']},
    {host: 'app.meetami.ai', labels: ['pet-adoption'],
      tools: ['create_chats_chat', 'create_chats_enabled', 'list_agents_get_integration_agents_false']},
    {host: 'main--petplace--hlxsites.aem.live', labels: ['pet-adoption'],
      tools: ['list_pet_adoption_placeholders']},
    {host: 'subscriptions.elsevier.com', labels: ['subscriptions'],
      tools: ['get_banner_content']},
    {host: 'alamy-ltd.ewrvdi.net', labels: ['product-catalog'],
      tools: ['create_xc', 'create_xur']},
    {host: 'api.europe-west1.gcp.commercetools.com', labels: ['product-catalog'],
      tools: ['create_alamy_prod_me_carts', 'list_alamy_prod_me_carts']},
    {host: 'ushmm.org', labels: ['funds-directory', 'scholarships'],
      tools: ['get_checkout_goals', 'get_default_frequency', 'resolve_legacy_fundraiser', 'get_campaign_recommendation', 'search_goals']},
    {host: 'academy.rebuyengine.com', labels: ['scholarships', 'financial-aid'],
      tools: ['list_me', 'create_progress', 'list_progress']},
    {host: 'account.webpros.com', labels: ['scholarships', 'financial-aid'],
      tools: ['list_accounts_me', 'list_accounts_user_locale']},
    {host: 'www.timeshighereducation.com', labels: ['funds-directory', 'scholarships'],
      tools: ['get_the_traffic_drivers', 'get_the_jobs']},
    {host: 'fairs.timeshighereducation.com', labels: ['funds-directory', 'scholarships'],
      tools: ['list_api_hub_gethomepage']},
    {host: 'healthychildren.org', labels: ['pediatric-health', 'baby-products'],
      tools: ['get_donor_feedback', 'get_campaign_recommendation', 'resolve_legacy_fundraiser', 'get_fee_covering_suggestion', 'search_goals', 'search_fundraisers', 'get_fundraiser', 'verify_email']},
    {host: 'kidshealth.org', labels: ['pediatric-health', 'baby-products'],
      tools: ['create_identity_settings', 'update_secret_forced_segmentations', 'update_secret_segmentation_state']},
    {host: 'apteka.103.kz', labels: ['energy-tariffs', 'electricity-rates'],
      tools: ['search_medicine_prices']},
    {host: 'www.hopper.com', labels: ['energy-tariffs', 'electricity-rates'],
      tools: ['get_published_flash_sale', 'get_flash_sale_user_claims', 'get_deal_tiles', 'get_calendar_deals', 'get_flight_deals_page']},
    {host: 'www.sermonaudio.com', labels: ['sermons'],
      tools: ['list_i18n_3f6e4bbe_en_messages']},
    {host: 'api.waqi.info', labels: ['prayer-times'],
      tools: ['get_current_location', 'refresh_air_quality_data', 'subscribe_mailing_list']},
    {host: 'openweathermap.org', labels: ['prayer-times'],
      tools: ['get_hourly_forecast', 'get_onecall_weather']},
    {host: 'notify.pushengage.com', labels: ['meal-kits', 'food-delivery'],
      tools: ['create_instacart_shopping_list', 'add_subscriber_to_segments']},
    {host: 'www.avis.com', labels: ['tolls', 'toll-roads', 'transit'],
      tools: ['create_js', 'get_customer_personalization', 'list_phone_codes']},

    {host: 'area-codes.cybo.com', labels: ['mobile-network-coverage'],
      tools: ['list_geo_iso', 'list_area_codes', 'list_phone_countries', 'search_addresses', 'submit_removal_request']},
    {host: 'default534253fcdfb6462fb5cacbe81939f5.ee.environment.api.powerplatform.com', labels: ['mobile-network-coverage'],
      tools: ['list_powervirtualagents_regionalchannelsettings', 'list_powervirtualagents_bots_directline_botdetails', 'list_powervirtualagents_botsbyschema_copilots_header_7e9ca_canva']},
    {host: 'twgholidays.com', labels: ['mobile-plans'],
      tools: ['list_activities_es', 'list_activities_en', 'list_activities_pt', 'list_activities_fr', 'list_activities_de', 'list_activities_it', 'list_activities_ja', 'list_activities_zh']},
    {host: 'www.abebooks.de', labels: ['printing-services'],
      tools: ['get_book_pricing', 'get_recommendations', 'get_book_series', 'update_shopping_basket']},
    {host: 'www.abebooks.fr', labels: ['printing-services'],
      tools: ['get_book_pricing', 'get_book_recommendations', 'add_to_shopping_basket', 'search_autosuggest']},
    {host: 'shop.unesco.org', labels: ['secondhand-shopping', 'second-hand'],
      tools: ['get_product_recommendations', 'get_cart', 'get_variant_stock', 'get_product_tasse_paix', 'get_product_noguchi_in_paris']},
    {host: 'store.kyivindependent.com', labels: ['secondhand-shopping', 'second-hand'],
      tools: ['get_product_variant', 'list_product_reviews', 'start_accelerated_checkout', 'get_cart', 'list_review_translations']},
    {host: 'creditapplication.harley-davidson.com', labels: ['mortgages', 'home-loans'],
      tools: ['list_vehicles', 'get_vehicle', 'schedule_appointment', 'get_application_decision',
        'submit_application', 'get_default_dealer', 'check_duplicate_application', 'get_non_hd_vehicle']},
    {host: 'app.hyperlend.finance', labels: ['mortgages', 'home-loans'],
      tools: ['get_swap_gas_price', 'get_name_suggestions', 'get_deposit_status']},
    {host: 'apiv1.guinnessworldrecords.com', labels: ['product-catalog', 'shopping', 'price-comparison'],
      tools: ['list_keywords_country_en']},
    {host: 'payment-iframe.ticket2attraction.com', labels: ['train-tickets', 'bus-tickets', 'rail'],
      tools: ['get_discount_tickets', 'create_services_cartservice_ticketcart']},
    {host: 'travel.ticketmaster.com', labels: ['train-tickets', 'bus-tickets', 'rail'],
      tools: ['list_attractions']},
    {host: 'eu-data.kameleoon.io', labels: ['mortgages', 'personal-loans', 'loans', 'savings', 'interest-rates'],
      tools: ['list_geolocation', 'list_ip', 'list_visit_visitor']},
    {host: 'obseu.netgreencolumn.com', labels: ['delivery', 'shipping-rates', 'parcel-shipping', 'package-forwarding', 'international-shipping'],
      tools: ['create_mon', 'create_dc']},
    {host: '511.org', intents: ['vacation_rental', 'vacation_rental_search'],
      labels: ['vacation-rentals', 'rentals', 'accommodation'],
      tools: ['get_map_layer_data']},
    {host: 'carsandstays.delta.com', intents: ['vacation_rental', 'vacation_rental_search'],
      labels: ['vacation-rentals', 'rentals', 'accommodation'],
      tools: ['list_vacation_destinations_for_origin', 'list_location_suggestions', 'get_booking', 'list_vacation_origins']},
    {host: 'maps.campendium.com', intents: ['vacation_rental', 'vacation_rental_search'],
      labels: ['vacation-rentals', 'rentals', 'accommodation'],
      tools: ['list_pois_campers_choice', 'search_pois']},
    {host: 'saleslink.aa.com', intents: ['vacation_rental', 'vacation_rental_search'],
      labels: ['vacation-rentals', 'rentals', 'accommodation'],
      tools: ['get_san_francisco_weather_advisory_nov_23']},
    {host: 'www.zooplus.es', intents: ['spa_day_search', 'spa_day_pass_deals'],
      labels: ['deals', 'discounts', 'promotions', 'spa', 'wellness'],
      tools: ['list_products', 'get_bonus_points_texts', 'list_home_recommendations', 'get_personalized_content', 'list_reward_shop_articles']},
    {host: 'ca.dinahosting.com', intents: ['spa_day_search', 'spa_day_pass_deals'],
      labels: ['deals', 'discounts', 'promotions', 'spa', 'wellness'],
      tools: ['list_notifications', 'list_domain_prices', 'list_minimum_domain_prices', 'get_cart_id', 'get_active_promotion']},
    {host: 'data.diariovasco.com', intents: ['spa_day_search', 'spa_day_pass_deals'],
      labels: ['deals', 'discounts', 'promotions', 'spa', 'wellness'],
      tools: ['create_ee_or2_interact', 'create_ee_interact']},
    {host: 'creations.mattel.com', intents: ['website_builder_search', 'website_builder_comparison'],
      labels: ['website-builder', 'web-hosting'],
      tools: ['get_product']},
    {host: 'kling.ai', intents: ['website_builder_search', 'website_builder_comparison'],
      labels: ['website-builder', 'web-hosting'],
      tools: ['list_followed_creatives', 'list_products', 'list_assets_creatives', 'get_publish_drafts_count', 'download_creative', 'publish_template_creative', 'get_shared_work_author', 'list_creation_materials']},
    {host: 'www.ebay.com', intents: ['website_builder_search', 'website_builder_comparison'],
      labels: ['website-builder', 'web-hosting'],
      tools: ['list_deal_listings']},
    {host: 'shipping-bar.conversionbear.com', labels: ['shipping-rates', 'parcel-shipping', 'package-forwarding', 'international-shipping'],
      tools: ['list_location', 'list_settings', 'create_save_user_activity']},
  ];
  return site.tools.length > 0 && rules.some(rule => site.apiHost === rule.host &&
    (!rule.intents || rule.intents.includes(request.intent ?? '')) &&
    request.labels.some(label => rule.labels.includes(label)) &&
    site.tools.every(tool => rule.tools.includes(tool.name)));
}

// A class listing can filter by audience. Media and app searches cannot find tutors.
export function preferTutorClasses<T extends {apiHost: string; tools: readonly {name: string}[]}>(
  sites: T[], request: DiscoveryRequest, named: readonly string[],
): T[] {
  if (!['tutor_search', 'tutoring_search'].includes(request.intent ?? '') ||
      request.selection !== 'all' || !request.labels.includes('tutoring') ||
      request.location_needed || request.where || request.when || !Array.isArray(request.slots) ||
      !request.slots.some(slot => slot?.name === 'subject' && slot.value) ||
      !request.slots.some(slot => ['audience', 'student_age_group', 'student_age'].includes(slot?.name) && slot.value) ||
      request.slots.some(slot => !['subject', 'audience', 'student_age_group', 'student_age'].includes(slot?.name))) return sites;
  const media = sites.findIndex(site => !named.includes(site.apiHost) && site.tools.length > 0 &&
    site.tools.every(tool => ['search_podcasts', 'search_books_films_music', 'search_apps'].includes(tool.name)));
  if (media < 0) return sites;
  const classes = sites.findIndex(site => site.tools.some(tool => tool.name === 'search_class_listings'));
  if (classes <= media) return sites;
  const ordered = sites.slice();
  [ordered[media], ordered[classes]] = [ordered[classes], ordered[media]];
  return ordered;
}

// Keep the existing order except where a parcel service can replace telemetry.
export function preferParcelServices<T extends {apiHost: string; tools: readonly {name: string}[]}>(
  sites: T[], request: DiscoveryRequest, named: readonly string[],
): T[] {
  if (!parcelQuote(request)) return sites;
  const beacon = sites.findIndex(site => !named.includes(site.apiHost) && site.tools.length > 0 &&
    site.tools.every(t => /^create_(mon|dc)$/.test(t.name)));
  if (beacon < 0) return sites;
  const service = sites.findIndex((site, index) => index > beacon && !named.includes(site.apiHost) &&
    site.tools.some(t => ['list_shipping_services', 'quote_parcel'].includes(t.name)));
  if (service < 0) return sites;
  const ordered = sites.slice();
  [ordered[beacon], ordered[service]] = [ordered[service], ordered[beacon]];
  return ordered;
}

function parcelQuote(request: DiscoveryRequest) {
  return ['shipping_quote', 'shipping_cost_quote', 'shipping_price_comparison', 'shipping_cost_estimate',
    'parcel_shipping', 'shipping_rate_comparison'].includes(request.intent ?? '') &&
    request.labels.some(label => ['shipping', 'parcel-shipping', 'shipping-rates', 'delivery-cost-calculator'].includes(label));
}

// Supplier storefronts calculate freight for their own merchandise only.
export function supplierFreightMismatch(request: DiscoveryRequest, site: {
  apiHost: string; tools: readonly {name: string}[];
}) {
  return site.apiHost.endsWith('.en.made-in-china.com') &&
    ['shipping_quote', 'shipping_cost_quote', 'shipping_price_comparison', 'shipping_cost_estimate', 'parcel_shipping', 'shipping_rate_comparison',
      'freight_quote', 'freight_forwarding_search', 'package_forwarding'].includes(request.intent ?? '') &&
    request.labels.some(label => ['shipping', 'parcel-shipping', 'international-shipping',
      'package-forwarding', 'delivery-cost-calculator'].includes(label)) &&
    !request.labels.some(label => ['product-search', 'wholesale', 'suppliers'].includes(label)) &&
    !site.tools.some(tool => ['get_shipping_rates', 'list_shipping_services', 'quote_parcel'].includes(tool.name));
}

const sources = {
  cardGraders: {host: 'thatsit.cards', tool: 'list_grading_companies'},
  spanishFurniture: {host: 'www.kubu.es', tool: 'search_products'},
  mobilityScooters: {host: 'www.foldscoot.com', tool: 'list_foldable_scooters'},
  ukApparel: {host: 'www.debenhams.com', tool: 'search_products'},
  ukrainianRentals: {host: 'dom.ria.com', tool: 'search_realty'},
  kazakhRetail: {host: 'www.flip.kz', tool: 'search_products'},
  roadTrips: {host: 'www.qeeq.com', tool: 'plan_road_trip'},
  technology: {host: 'www.theverge.com', tool: 'search_articles'},
  healthResources: {host: 'healthcentral.com', tool: 'search_articles'},
  groceryPrices: {host: 'prices.openfoodfacts.org', tool: 'list_prices'},
  familyTravel: {host: 'en.wikivoyage.org', tool: 'search_articles'},
  schoolTopics: {host: 'www.khanacademy.org', tool: 'list_learn_menu_topics'},
  travelAdvice: {host: 'www.nerdwallet.com', tool: 'search_articles'},
  athleticFootwear: {host: 'www.nike.com', tool: 'search_products'},
  sportsIndia: {host: 'decathlon.in', tool: 'search_products'},
  italianListings: {host: 'hades.subito.it', tool: 'search_ads'},
  applications: {host: 'itunes.apple.com', tool: 'search_apps'},
  reviews: {host: 'consumerreports.org', tool: 'list_search'},
};

type DiscoverySetting = {
  name: string;
  kinds?: readonly string[];
  market?: string;
  allowBest?: boolean;
  selections?: readonly string[];
  terms?: RegExp;
  researchMarkets?: readonly string[];
  areaSearch?: boolean | 'research';
  language?: string;
  source: keyof typeof sources;
  // An editorial supplement must not displace an existing specialist.
  supplemental?: boolean;
  guideOnly?: boolean;
  incompatibleTool?: {host: string; tool: string};
  labels: readonly (readonly string[])[];
  intents: readonly string[];
  // Some intent responses include labels but no operation name.
  allowMissingIntent?: boolean;
  substance?: RegExp;
  concept?: keyof typeof vocabulary;
  qualifier?: keyof typeof vocabulary;
  exclude?: RegExp;
  genericProduct?: RegExp;
  genericService?: RegExp;
  genericAdviceWords?: Record<string, RegExp>;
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
  recoveryTime: [/recover(?:y|ing)?|heal(?:ing)?|erholung|genesung|récupération|convalescence|recuper|återhämt|回復|恢复|恢復|복구|회복|พักฟื้น|hồi phục|phục hồi|відновлен|восстановлен/iu],
  seating: [/sof[aá]|couch|armchair|sill[oó]n|butaca|canapé|divan|soff[ao]|ソファ|소파|沙發|沙发|โซฟา|диван/iu],
  mobilityScooter: [/scooters?|elscootrar|スクーター|스쿠터|代步[車车]|สกูตเตอร์|скутер/iu],
  seniorAudience: [/senior|older adults|personas mayores|anziani|idosos|äldre|シニア|노인|長者|老年人|ผู้สูงอายุ|người cao tuổi|літніх|пожилых/iu],
  homeCare: [/\b(?:in[ -]home|home) (?:health |nursing |health aide )?care\b|\bnursing (?:care )?at home\b/iu],
  carePricing: [/\b(?:costs?|rates?|prices?|pricing|how much)\b/iu],
  businessLoans: [/\b(?:business|startup) loans?\b/iu],
  newBusinesses: [/\b(?:new (?:business )?owners?|new businesses|startups?)\b/iu],
  cryptoExchange: [/exchanges?|kryptobörsen|plateformes|kryptobörser|取引所|거래소|交易所|เว็บเทรด|sàn|криптобірж|криптобирж/iu],
  tradingFees: [/fees|handelsgebühren|frais|comisiones|commissioni|taxas|handelsavgifter|手数料|수수료|手續費|交易费|ค่าธรรมเนียม|phí|комісі|комисси/iu],
  gymMembership: [/\b(?:gym|fitness club)\b/iu],
  cancellationAdvice: [/\b(?:how (?:to|can I|do I)|steps to|guide to)\b.*\b(?:cancel(?:ling)?|end(?:ing)?|quit(?:ting)?)\b/iu],
  creditCard: [/\bcredit cards?\b/iu],
  welcomeOffer: [/\b(?:sign[ -]?up|welcome|new cardholder) (?:bonus(?:es)?|offers?)\b/iu],
  choosingDoctor: [/\b(?:how (?:to|can I|do I|should I)|tips for) (?:find|choos|select)(?:e|ing)? (?:a )?(?:good |new |primary care )?(?:doctor|physician|gp)\b/iu],
  relocation: [/\b(?:mov(?:e|ing|ed)|relocat(?:e|ing|ion)|new (?:city|town))\b/iu],
  retirementDestination: [
    /\bretir(?:e|ement|ing)\b|rentner|ruhestand|retraite|jubilar|jubilación|pensione|aposenta|pension|老後|退職|은퇴|เกษียณ|nghỉ hưu|пенсі|пенси|退休/iu,
  ],
  abroad: [
    /\babroad\b|overseas|ausland|étranger|extranjero|estero|exterior|utomlands|海外|国外|國外|해외|ต่างประเทศ|nước ngoài|за кордон|за границ/iu,
  ],
  gifts: [/\b(?:gifts?|presents?|geschenke?|cadeaux?|regalos?|regali?|presentes?|gåvor|presenter)\b|プレゼント|ギフト|선물|禮物|礼物|ของขวัญ|quà|подар(?:к|ок|ун)/iu],
  drivingExam: [/driving theory|driver.s licen[cs]e|Fahrprüfung|Führerschein|permis de conduire|carn[ée] de conducir|patente|direção|körkort|運転免許|운전면허|駕照|驾照|ขับรถ|lái xe|водіння|вождению|ПДД/iu],
  endurance: [
    /battery (?:life|runtime)|akkulaufzeit|autonomie|batería|batteria|bateria|batteritid|バッテリー|배터리|續航|续航|แบตเตอรี่|батареи|\bpin\b|часом роботи/iu,
  ],
  enduranceRanking: [
    /\b(?:best|longest|longest[- ]lasting|compare|längsten?|plus longue|más duradera|più duratura|maior duração|längst)\b|最長|가장 긴|最长|ทนที่สุด|самым долгим|lâu nhất|найдовшим/iu,
  ],
  livingCosts: [/\b(?:cost of living|living costs?|living expenses)\b/iu],
  instructionsForRecords: [/^(?:how|wie|comment|cómo|come|como|hur|cách|як|как)\s|方法|방법|^怎[么麼]|^วิธี/iu],
  extensions: [/\b(?:extensions?|erweiterungen|extensiones|estensioni|extensões|add-ons?)\b|webbläsartillägg|拡張|확장|擴充|扩展|ส่วนขยาย|tiện ích|розширення|расширения/iu],
  homeworkSites: [/sitios|siti|websites?|sites?|nätet|サイト|웹사이트|網站|网站|trang web|сайти|сайты|เว็บไซต์/iu],
  noCost: [/free|kostenlos|gratuit|gratis|無料|무료|免費|免费|miễn phí|безкоштов|бесплат|ฟรี/iu],
  couponCodes: [/coupon|gutschein|codes? promo|cup[oó]n|codici sconto|cupons|rabattkod|クーポン|쿠폰|優惠碼|优惠码|โค้ดส่วนลด|mã giảm giá|промокод/iu],
  medicines: [/\b(?:medicines?|medications?|drugs?|medikamente|médicaments?|medicamentos?|farmaci|remédios?|läkemedel)\b|약|藥|药|薬|ยา|thuốc|ліки|лекарств/iu],
  drinking: [/\b(?:alcohol|alkohol|alcool|alcol)\b|álcool|술|알코올|酒|アルコール|แอลกอฮอล์|rượu|алкогол/iu],
  podcastHosting: [/podcast|ポッドキャスト|팟캐스트|播客|พอดแคสต์|подкаст/iu],
  meetingApp: [/\bzoom\b/iu, /google\s+meet/iu, /microsoft\s+teams/iu, /webex/iu],
  freeTier: [/\bfree\b|kostenlos|gratuit|gratis|無料|무료|免[费費]|ฟรี|miễn phí|безкоштов|бесплат/iu],
  skiPass: [/\b(?:ski|lift)[ -]?pass(?:es)?\b/iu],
  multipleResorts: [/\b(?:multi(?:ple)?[ -](?:resorts?|mountains?)|(?:several|different) (?:resorts|mountains))\b/iu],
  personalBudget: [
    /budget|presupuesto|orçamento|家計簿|가계부|預算|预算|งบประมาณ|ngân sách|бюджет/iu,
  ],
  budgetForm: [
    /templates?|vorlage|mod[eè]le|plantilla|modell[oi]|modelo|budgetmall|テンプレート|範本|模板|템플릿|แม่แบบ|เทมเพลต|mẫu|шаблон/iu,
  ],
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
  frenchSneakers: [/\bbaskets\b/iu],
  sneakers: [
    /\b(?:sneakers?|trainers|zapatillas deportivas|tênis)\b/iu,
    /スニーカー|운동화|運動鞋|运动鞋|รองเท้าผ้าใบ|кросівки|кроссовки/iu,
  ],
  mealKitService: [
    /meal[- ]?kits?|kits? (?:repas|de comida|pasto|de refeição)|matkass|ミールキット|밀키트|食材包|มีลคิท|набори продуктів для готування|наборы для готовки|bộ nguyên liệu nấu ăn/iu,
  ],
  mealKitDiet: [
    /vegan|végan|vegetari|végétari|kalorienarm|low[- ]calorie|hypocalori|baj[ao]s? en calorías|ipocaloric|lågkalori/iu,
    /ベジタリアン|ヴィーガン|低カロリー|채식|비건|저칼로리|素食|純素|纯素|低卡|มังสวิรัติ|วีแกน|แคลอรีต่ำ|ăn chay|thuần chay|ít calo|вегетар|веган|низ[ь]?кокалор/iu,
  ],
  winterOuterwear: [
    /\bwinter (?:coats?|jackets?|parkas?)\b|winter(?:mantel|mäntel|jacke)|vinterjack|vinterkapp/iu,
    /(?:manteaux?|vestes?) d[’']hiver|abrigos? de invierno|(?:cappott|giubbott)[oi] invernal|casacos? de inverno/iu,
    /冬用?(?:の)?(?:コート|ジャケット|外套)|冬(?:天|季)外套|겨울\s*(?:코트|재킷)|เสื้อกันหนาว|เสื้อโค้ทฤดูหนาว|áo khoác mùa đông/iu,
    /зим(?:ов[іае]|ние|нее|няя) (?:пальт[оа]|куртк)/iu,
  ],
  tennisRacket: [
    /\b(?:tennis[ -]?rac(?:k|qu)ets?(?:ar)?|tennisschläger|raquettes? de tennis|raquetas? de tenis|racchett[ae] da tennis|raquetes? de tênis|vợt tennis)\b/iu,
    /テニスラケット|테니스\s*라켓|[网網]球拍|ไม้เทนนิส|тен(?:іс|нис)н\p{L}* ракетк|ракетк\p{L}* для (?:великого |большого )?тен[ін]/iu,
  ],
  recall: [
    /recall|zurückgerufen|rückruf|rappel|retirad|richiam|recolhid|återkall/iu,
    /リコール|리콜|召回|เรียกคืน|thu hồi|відкликан|отозван/iu,
  ],
  mattressDisposal: [/\b(?:recycle|dispose of|discard)\b.*\bmattress(?:es)?\b/i],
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
  healthyMeals: [/healthy|gesund|sains?|saludable|sani|saudáveis|hälsosam|ヘルシー|건강|健康|สุขภาพ|lành mạnh|здоров/iu],
  mealDelivery: [/deliver|liefer|livraison|entrega|consegna|leverans|デリバリー|배달|宅配|配送|ส่ง|giao|достав/iu],
  deliveryApps: [
    /\b(?:apps?|applis?|applications?|aplicativos?)\b|matleveransappar|アプリ|앱|外送平台|外卖平台|应用|應用|แอป|ứng dụng|застосунк|приложени/iu,
  ],
  modelComparison: [/\b(?:confronta(?:re)?|confronto|compara(?:re)?|comparazione)\b/iu],
  furniture: [/\b(?:scrivani[ae]|tavol[oi]|sedi[ae]|divan[oi]|armadi[oi]?)\b/iu],
  priceCeiling: [/\b(?:sotto|entro|fino a|massimo|meno di)\s+(?:(?:i|a)\s+)?€?\s*\d+/iu],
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
  weightComparison: [
    /\b(?:comparer|compare|comparar|confronta|vergleichen|jämför)\b|сравни|порівня|so sánh|เปรียบเทียบ|比較|比较|비교/iu,
  ],
  surveillanceCamera: [
    /security cameras?|surveillance cameras?|heimkameras?|überwachungskameras?|caméras? de (?:sécurité|surveillance)|telecamere di sicurezza|övervakningskameror|防犯カメラ|보안 카메라|監視器|安防摄像头|กล้องรักษาความปลอดภัย|camera an ninh|камери відеоспостереження|камеры видеонаблюдения|cámaras? de seguridad|câmeras? de segurança/iu,
  ],
  subscriptionFree: [
    /without (?:a )?subscription|no subscription|no monthly fees?|subscription[- ]free|ohne abo|sans abonnement|senza abbonamento|utan abonnemang|月額料金なし|구독료 없는|不需訂閱|无需订阅|ไม่ต้องสมัครสมาชิก|không cần phí đăng ký|без підписки|без подписки|sin suscripción|sem assinatura/iu,
  ],
  productWeight: [
    /\b(?:by weight|nach gewicht|par poids|por peso|per peso|efter vikt)\b|по весу|за вагою|theo trọng lượng|ตามน้ำหนัก|重量|무게/iu,
  ],
  footwear: [
    /\b(?:shoes?|sneakers?|trainers?|\w*schuhe|chaussures?|zapatillas?|scarpe|tênis|\w*skor)\b|シューズ|러닝화|운동화|跑鞋|运动鞋|運動鞋|รองเท้า|giày|кросівк|кроссовк/iu,
  ],
  footShape: [
    /flat[ -](?:feet|foot)|low arches|plattfü|pieds? plats?|pies? planos?|pied[ei] piatt[oi]|pés? chat[oa]s?|platta fötter|[偏扁]平足|평발|เท้าแบน|chân bẹt|плоскостоп/iu,
  ],
  review: [
    /mieux noté|più apprezzat|mais bem avaliad|högst betygsatt|найвище оцінен|высоко оцен[её]н/iu,
    /高評価|평점 높은|評價最高|评价最高|คะแนนสูงสุด|đánh giá cao/iu,
    /\b(?:best|top[- ]rated|reviews?|reviewed|compared|longest battery life|recommendations?)\b/iu,
    /\b(?:beste[nrs]?|meilleure?s?|mejor(?:es)?|miglior[ei]?|melhor(?:es)?|bästa|comparatif|comparar|confronta|vergleichen|jämför)\b/iu,
    /лучш|найкращ|tốt nhất|so sánh|ที่ดีที่สุด|ที่ดีสำหรับ|แนะนำ/iu,
    /最[好佳適]|最[适適]合|比較|比较|おすすめ|一番いい|評判|추천|최고|비교/iu,
  ],
  feature: [
    /月額料金なし|月額不要|구독료? 없|不需訂閱|無需訂閱|无需订阅|不需订阅|ไม่ต้องสมัครสมาชิก|không cần (?:phí )?đăng ký/iu,
    /\b(?:for|with|without|reviews?|compared|battery life|non[ -]alcoholic|für|zum|mit|ohne|pour|avec|sans|para|con|sin|per|senza|com|sem|för|med|utan)\b/iu,
    /для |без |để |cho |สำหรับ|เหมาะกับ|[适適]合|[用向]け|のに|用途|[調调]酒|위한|좋은|용\s/iu,
  ],
};

const productReviewExclusions = /https?:|www\.|\p{N}|\p{Sc}|附近|附近的|附近で|근처|ใกล้ฉัน|рядом|поруч|gần đây|\b(?:kaufen|acheter|comprar|acquistare|köpa|software|apps?|in|near|nearby|under|below|budget|cheapest|deals?|coupons?|discount|stock|delivery|order|buy|rent|sale|used|amazon|ebay|walmart)\b/iu;

export const discoverySettings: readonly DiscoverySetting[] = [
  {
    name: 'senior mobility scooter research', source: 'mobilityScooters', supplemental: true,
    intents: ['product_search', 'product_comparison'], kinds: ['product'], selections: ['best', 'all'],
    labels: [['shopping', 'product-catalog'], ['reviews', 'recommendations', 'senior-care']],
    concept: 'mobilityScooter', qualifier: 'seniorAudience', allowedSlots: ['product', 'audience', 'target_user', 'user_type'],
    // Restrict cross-market model research to general comparisons without purchase or delivery terms.
    terms: /beste?|compare|top|recommended|mobility|foldable|electric|scooters?|for|senioren|seniors?|older adults|elektro|für|meilleurs?|de|mobilité|pour|mejores|movilidad|para|personas mayores|migliori|per|mobilità|anziani|melhores|mobilidade|idosos|bästa|elscootrar|för|äldre|シニア|向け|電動(?:代步車)?|スクーター|おすすめ|노인용|전동|스쿠터|추천|xe|y tế|tốt nhất|cho|người cao tuổi|найкращі|електроскутери|для|літніх людей|лучшие|скутеры|пожилых|с ограниченной подвижностью|适合|適合|長者|老年人|的|最佳|电动代步车|สกูตเตอร์ไฟฟ้า|ที่ดีที่สุด|สำหรับ|ผู้สูงอายุ/giu,
  },
  {
    name: 'Spanish furniture catalog', source: 'spanishFurniture', supplemental: true,
    market: 'ES', kinds: ['product'], intents: ['product_search', 'product_comparison'],
    labels: [['furniture'], ['shopping', 'ecommerce']], allowBest: true,
    selections: ['all', 'best'], allowedSlots: ['product', 'price_max', 'max_price', 'budget'],
    // Restrict free text to seating and budget terms, leaving named stores and used items alone.
    concept: 'seating',
    terms: /\d+|€|euros?|eur|sofas?|sofás?|couches|couch|armchairs?|sillones|sillón|butacas?|canapés?|divan[io]|soffor|soffa|ソファー?|소파|沙發|沙发|โซฟา|ghế|дивани|диваны|диван|cheap|affordable|budget|under|below|less than|compare|find|buscar?|comparar?|económic[oa]s?|barat[oa]s?|por|menos|de|hasta|máximo|pas chers?|à moins|günstige|unter|economici|sotto|abaixo|billiga|以下|の安い|이하|저렴한|的便宜|ราคาถูก|ไม่เกิน|rẻ|dưới|triệu|дешеві|недорогие|до/giu,
  },
  {
    name: 'UK clothing catalog', source: 'ukApparel', supplemental: true,
    market: 'GB', kinds: ['product'], intents: ['product_search', 'product_comparison'],
    labels: [['clothing'], ['shopping'], ['ecommerce']], allowBest: true,
    selections: ['all', 'best'], allowedSlots: ['product', 'price_max', 'size', 'color', 'colour'],
    exclude: /https?:|www\.|\b(?:asos|revolve|snatchfy|next|zara|primark|vinted|used|secondhand|rental)\b/iu,
  },
  {
    name: 'free school learning resources', source: 'schoolTopics', supplemental: true,
    intents: ['homework_help', 'homework_help_search'], kinds: ['generic'], selections: ['all'],
    labels: [['homework-help'], ['kids-education', 'children-education']],
    concept: 'homeworkSites', qualifier: 'noCost', allowedSlots: ['audience', 'price'],
    terms: /free|homework|help|websites?|sites?|for|kids|children|find|resources|kostenlose|hausaufgabenhilfe|websites|für|kinder|d['’]aide|aux|devoirs|gratuits|pour|enfants|sitios|gratuitos|de|ayuda|compiti|casa|crianças|con|la|tarea|para|niños|siti|gratuiti|per|aiutare|i|bambini|ajuda|com|lição|gratis|läxhjälp|på|nätet|för|barn|子ども向け|無料|宿題|サポート|サイト|아이들을|위한|무료|숙제|도움|웹사이트|給|给|孩子|的|免費|免费|作業|作业|輔導|辅导|網站|网站|trang web|hỗ trợ|bài tập|về nhà|miễn phí|cho|trẻ em|безкоштовні|сайти|завданнями|з|допомогою|домашніми|для|дітей|бесплатные|сайты|с|помощью|по|домашке|детей|เว็บไซต์|ช่วย|ทำการบ้าน|ฟรี|สำหรับ|เด็ก/giu,
  },
  {
    name: 'US home care cost guides', source: 'travelAdvice', supplemental: true,
    researchMarkets: ['US'], language: 'en',
    intents: ['home_care_cost', 'home_care_cost_estimate', 'home_health_care_cost'],
    labels: [['home-care', 'senior-care']], concept: 'homeCare', qualifier: 'carePricing',
    allowedSlots: ['care_type'],
    exclude: /https?:|www\.|\p{N}|\p{Sc}|\b(?:hire|book|quote|calculator|apply|near|today|tomorrow|from|nerdwallet|medicare|medicaid|insurance)\b/iu,
  },
  {
    // Exchange tickers cannot compare trading fee schedules across platforms.
    name: 'crypto exchange fee guides', source: 'travelAdvice', supplemental: true,
    kinds: ['generic', 'financial', 'article'], selections: ['all', 'best'],
    intents: ['crypto_exchange_comparison', 'exchange_comparison', 'cryptocurrency_exchange_comparison'],
    labels: [['crypto', 'cryptocurrency'], ['trading', 'price-comparison', 'pricing']],
    concept: 'cryptoExchange', qualifier: 'tradingFees',
    allowedSlots: ['criteria', 'comparison_metric', 'criterion', 'sort', 'sort_by'],
    terms: /compare[r]?|comparison|by|of|crypto(?:currency)?|exchanges?|trading|fees|kryptobörsen|nach|handelsgebühren|vergleichen|les|plateformes|selon|frais|de|comparación|criptomonedas|por|comisiones|confronta|per|commissioni|di|comparar|criptomoedas|taxas|negociação|jämför|kryptobörser|efter|handelsavgifter|取引手数料|で|比較する|暗号資産|取引所|거래소|거래|수수료|기준|가상화폐|비교|依|交易手續費|比較|加密貨幣|交易所|按|交易费|比较|加密货币|เปรียบเทียบ|เว็บเทรด|คริปโต|ตาม|ค่าธรรมเนียม|การซื้อขาย|so sánh|các|sàn|tiền mã hóa|theo|phí giao dịch|порівняти|криптобіржі|за|комісіями|сравнить|криптобиржи|по|комиссиям|торговлю/giu,
  },
  {
    name: 'choosing a doctor after relocation', source: 'healthResources', guideOnly: true,
    language: 'en', intents: ['doctor_search', 'medical_information'],
    kinds: ['place', 'article', 'generic'], labels: [['find-doctors', 'doctor-search', 'medical-information']],
    concept: 'choosingDoctor', qualifier: 'relocation', allowedSlots: [],
    terms: /\b(?:how|to|can|do|should|I|tips|for|find|finding|choose|choosing|select|selecting|a|good|primary|care|doctor|physician|gp|when|after|before|moving|move|moved|relocating|relocation|in|new|city|town)\b/giu,
  },
  {
    // Editorial coverage can address recovery, without establishing a local quote.
    name: 'procedure recovery information', source: 'healthResources', supplemental: true,
    intents: ['procedure_price_search', 'medical_procedure_cost', 'procedure_cost_search'],
    labels: [['health', 'medical-information', 'medical-specialties'], ['pricing', 'price-comparison']],
    kinds: ['generic', 'article'], selections: ['best', 'all'], allowedSlots: ['procedure'],
    concept: 'recoveryTime',
    exclude: /https?:|www\.|\p{L}\.\p{L}|\p{N}|\p{Sc}|\b(?:book|appointment|clinic|nearby)\b/iu,
  },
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
    name: 'podcast hosting plan descriptions', source: 'applications', supplemental: true,
    intents: ['podcast_hosting_comparison', 'hosting_platform_comparison'],
    labels: [['podcast-hosting', 'audio-hosting'], ['pricing', 'subscription-plans']],
    concept: 'podcastHosting', qualifier: 'freeTier', allowedSlots: ['price', 'price_type'],
    kinds: ['generic', 'product'], selections: ['all', 'best'],
    exclude: /https?:|www\.|\p{Sc}|\p{N}|\b(?:spotify|acast|buzzsprout|podigee|install|login|upload|cancel|download)\b/iu,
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
    name: 'retirement abroad guides', source: 'travelAdvice', supplemental: true,
    kinds: ['article'], selections: ['all'], allowedSlots: [],
    intents: ['retirement_abroad_research', 'retirement_destinations', 'retirement_destination_search'],
    labels: [['articles', 'recommendations'], ['travel', 'retirement-planning']],
    concept: 'retirementDestination', qualifier: 'abroad',
    exclude: /https?:|www\.|\p{N}|\p{Sc}|\b(?:book|visa|apply|transfer|calculator|nerdwallet|today|tomorrow|on|from)\b/iu,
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
    name: 'gym cancellation instructions', source: 'travelAdvice', supplemental: true,
    researchMarkets: ['US', 'CA'], language: 'en', labels: [['memberships', 'subscriptions']],
    intents: ['membership_cancellation', 'subscription_cancellation'],
    concept: 'gymMembership', qualifier: 'cancellationAdvice',
    allowedSlots: ['service_type', 'service'],
    terms: /\b(?:how|to|can|do|I|steps|guide|cancel(?:ling)?|end(?:ing)?|quit(?:ting)?|my|a|the|gym|fitness|club|membership|subscription)\b/giu,
  },
  {
    name: 'new business financing guides', source: 'travelAdvice', supplemental: true,
    market: 'CA', language: 'en', selections: ['all'],
    kinds: ['product', 'generic'], labels: [['loans', 'finance']],
    intents: ['business_loan_search', 'business_loan_comparison'],
    concept: 'businessLoans', qualifier: 'newBusinesses',
    allowedSlots: ['borrower_type', 'loan_type', 'business_stage'],
    terms: /\b(?:compare|find|show|me|the|what|are|my|small|business|businesses|loans?|options|for|new|owners?|startups?|available|to|canadian)\b/giu,
  },
  {
    name: 'bank card welcome offer comparisons', source: 'travelAdvice', supplemental: true,
    market: 'CA', areaSearch: true, language: 'en', allowBest: true,
    labels: [['credit-cards'], ['banks-and-brokers-canada']],
    intents: ['credit_card_search', 'credit_card_comparison'],
    concept: 'creditCard', qualifier: 'welcomeOffer', allowedSlots: ['bonus_type'],
    terms: /\b(?:banks?|in|with|the|best|compare|top|highest|credit|cards?|sign|up|signup|welcome|new|cardholder|bonus(?:es)?|offers?|for|canadian)\b/giu,
  },
  {
    name: 'single budget worksheet guide', source: 'travelAdvice', supplemental: true,
    researchMarkets: ['US', 'CA'], language: 'en', labels: [['finance', 'budgeting']],
    intents: ['budget_template'], concept: 'budgetSheet', qualifier: 'worksheet',
    selections: ['single'], allowedSlots: ['template', 'template_type', 'audience'],
    terms: /\b(?:a|an|the|for|student[s]?|college|university|personal|monthly|family|household|simple|free|find|show|me|budget(?:ing)?|templates?|worksheets?|spreadsheets?)\b/giu,
  },
  {
    name: 'budget worksheet guides', source: 'travelAdvice', supplemental: true,
    researchMarkets: ['US', 'CA'], language: 'en', labels: [['finance', 'budgeting']],
    intents: ['template_search', 'budget_template'], concept: 'budgetSheet', qualifier: 'worksheet',
    allowedSlots: ['template_type', 'audience'],
    exclude: /https?:|\b(?:excel|google|numbers|notion|etsy|download|xlsx|pdf)\b/iu,
  },
  {
    name: 'personal budget template builders',
    source: 'applications', supplemental: true, kinds: ['product', 'generic'],
    labels: [['finance', 'budgeting']], intents: ['budget_template', 'template_search'],
    concept: 'personalBudget', qualifier: 'budgetForm', selections: ['all'],
    allowedSlots: ['template_type', 'audience', 'document_type'],
    exclude: /https?:|www\.|\p{N}|\p{Sc}|excel|google|numbers|notion|etsy|canva|android|xlsx?|pdf|csv|download|print|파일|다운로드|ダウンロード|下载|下載|скач|завантаж|télécharg|descarg|herunterlad|baixa|scaric|ladda ner|ดาวน์โหลด|tải xuống/iu,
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
    name: 'Kazakhstan gift shopping',
    market: 'KZ',
    source: 'kazakhRetail',
    intents: ['gift_search', 'gift_recommendation', 'gift_ideas'],
    labels: [['gifting', 'gift-ideas'], ['shopping', 'product-catalog']],
    concept: 'gifts',
    allowBest: true,
    allowedSlots: ['occasion', 'recipient', 'price', 'price_max', 'budget', 'age'],
    exclude: /https?:|www\.|kaspi|wildberries|ozon|cards?|voucher|delivery|gutschein|livraison|carte|tarjeta|entrega|buono|cartão|presentkort|カード|카드|禮品卡|礼品卡|บัตร|thẻ|сертиф|карт|достав/iu,
  },
  ...(['frenchSneakers', 'sneakers'] as const).map((concept): DiscoverySetting => ({
    name: 'Australian sneaker price comparisons',
    market: 'AU', source: 'athleticFootwear', supplemental: true, allowBest: true,
    intents: ['product_comparison', 'product_search'],
    labels: [['shopping'], ['sneakers', 'shoes', 'footwear'], ['price-comparison', 'product-comparison']],
    concept, language: concept === 'frenchSneakers' ? 'fr' : undefined,
    allowedSlots: ['product', 'price_max', 'max_price', 'budget'],
    exclude: /https?:|www\.|\b(?:adidas|puma|asics|reebok|goat|stockx|used|repair|delivery|tomorrow|nearby|vintage|kids|basketball)\b/iu,
  })),
  ...(['frenchSneakers', 'sneakers'] as const).map((concept): DiscoverySetting => ({
    name: 'French sneaker catalog',
    market: 'FR', source: 'athleticFootwear', supplemental: true,
    intents: ['product_comparison', 'product_search'],
    labels: [['shopping'], ['product-search', 'product-catalog', 'shoes', 'footwear']],
    concept, language: concept === 'frenchSneakers' ? 'fr' : undefined,
    allowedSlots: ['product', 'price_max', 'max_price', 'budget', 'size'],
    exclude: /https?:|www\.|\b(?:amazon|adidas|puma|asics|reebok|zalando|decathlon|occasion|used|repair|basketball|tennis|personal|gift|laundry)\b|répar|seconde main/iu,
  })),
  {
    name: 'Indian winter outerwear inventory',
    market: 'IN',
    source: 'sportsIndia',
    allowBest: true,
    intents: ['product_search', 'product_comparison'],
    labels: [['shopping'], ['clothing', 'fashion', 'product-catalog']],
    concept: 'winterOuterwear',
    allowedSlots: ['product', 'item', 'size', 'gender', 'price_max', 'max_price', 'budget'],
    exclude: /https?:|www\.|\b(?:repair|rental|used|secondhand|amazon|flipkart|myntra|ebay|dry clean|donate|patterns?)\b/iu,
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
    name: 'mattress recycling guides',
    source: 'reviews', supplemental: true, language: 'en',
    kinds: ['article'], intents: ['how_to', 'waste_disposal'],
    labels: [['articles', 'knowledge-base', 'recycling', 'waste-recycling']],
    concept: 'mattressDisposal', qualifier: 'instructions',
    allowedSlots: ['item', 'category'],
    terms: /\b(?:how|do|can|should|i|we|to|recycle|dispose|of|discard|a|an|old|used|mattress(?:es)?|safely|properly)\b/gi,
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
    // Intent can infer an area even for general instructions. Only supplement
    // when every word describes the check itself or the generic product.
    genericAdviceWords: {
      en: /^(?:how|can|do|i|to|check|verify|whether|if|a|toys?|has|been|recalled)$/iu,
      de: /^(?:wie|prüfe|ich|ob|ein|spielzeug|zurückgerufen|wurde)$/iu,
      fr: /^(?:comment|vérifier|si|un|jouet|a|été|rappelé)$/iu,
      es: /^(?:cómo|saber|si|un|juguete|ha|sido|retirado|del|mercado)$/iu,
      it: /^(?:come|verificare|se|un|giocattolo|è|stato|richiamato)$/iu,
      pt: /^(?:como|verificar|se|um|brinquedo|foi|recolhido)$/iu,
      sv: /^(?:hur|kontrollerar|jag|om|en|leksak|har|återkallats)$/iu,
      vi: /^(?:cách|kiểm|tra|đồ|chơi|có|bị|thu|hồi|không)$/iu,
      uk: /^(?:як|перевірити|чи|не|відкликана|іграшка)$/iu,
      ru: /^(?:как|проверить|отозвана|ли|игрушка|не)$/iu,
      ja: /^(?:おもちゃ|の|リコール|対象|か|どう|確認|する|方法)+$/u,
      ko: /^(?:장난감|리콜|여부|확인|방법)+$/u,
      zh: /^(?:如何|查詢|查询|玩具|是否|曾|被|召回)+$/u,
      th: /^(?:วิธี|ตรวจสอบ|ว่า|ของเล่น|ถูก|เรียกคืน|หรือไม่)+$/u,
    },
    genericProduct: /^(?:toys?|spielzeug|jouets?|juguetes?|giocattol[oi]|brinquedos?|leksak(?:er)?|おもちゃ|玩具|장난감|ของเล่น|đồ chơi|іграшк[аи]|игрушк[аи])$/iu,
    exclude: /\p{N}|https?:|www\.|\b(?:my|this|model|serial|VIN|barcode|today|latest|recent|on|FDA|CPSC|IKEA|LEGO)\b|型号|型號|型番|모델|серийн/iu,
  },
  {
    name: 'Italian furniture model comparisons',
    source: 'italianListings', market: 'IT', language: 'it', supplemental: true,
    intents: ['product_comparison', 'furniture_comparison'],
    labels: [['product-catalog', 'shopping'], ['product-specifications', 'price-comparison']],
    concept: 'furniture', qualifier: 'modelComparison', allowedSlots: [],
    terms: /\b(?:confronta(?:re)?|confronto|compara(?:re)?|comparazione|tra|di|i|le|in|da|per|ufficio|modell[oi]|scrivani[ae]|tavol[oi]|sedi[ae]|divan[oi]|armadi[oi]?|regolabil[ei]|altezza|ergonomic[oa]|ergonomiche|elettric[oa]|elettriche)\b/giu,
  },
  {
    name: 'price-capped furniture listings',
    source: 'italianListings',
    language: 'it', market: 'IT', allowBest: true, supplemental: true,
    labels: [['home-goods', 'furniture', 'price-comparison', 'deals'], ['shopping', 'product-catalog']],
    intents: ['product_search', 'furniture_search'],
    allowMissingIntent: true,
    concept: 'furniture',
    qualifier: 'priceCeiling',
    allowedSlots: ['item', 'product', 'category', 'feature', 'budget', 'price_max'],
    exclude: /\b(?:usato garantito|nuov[aoie]|consegna|cm|mm|kg|ore|giorni|solo|jysk|leroy merlin|ikea|mondo convenienza|noleggio|vendere|montaggio|riparazione|oggi|domani|vicino|presso)\b/iu,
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
    // Service descriptions can identify subscription options, not stock or allergen safety.
    // Discover service providers only. App prices cannot quote a subscription.
    name: 'meal kit subscription providers',
    source: 'applications', supplemental: true,
    intents: ['meal_kit_subscription', 'meal_kit_comparison', 'subscription_comparison', 'product_comparison'],
    kinds: ['product', 'generic'], selections: ['all', 'best'],
    labels: [['meal-kits', 'meal-plans'], ['subscriptions']], concept: 'mealKitService',
    allowedSlots: ['product', 'product_type'],
    terms: /meal[- ]?kits?|subscriptions?|compare[rd]?|the|best[e]?|abonnements|abos?|vergleichen|les|meilleurs|de |kits?|repas|comparar|las|mejores|suscripciones|comida|confronto|tra|i |migliori|abbonamenti|a |pasto|assinaturas|as|melhores|refeição|jämför|de|bästa|matkassprenumerationer(?:na)?|おすすめ|の|ミールキット|サブスク|を|比較|최고의|밀키트|구독|서비스|비교|比较|最佳|最好的|食材包|訂閱|订阅|服務|服务|เปรียบเทียบ|บริการ|มีลคิท|ที่ดีที่สุด|порівняти|найкращі|підписки|набори|продуктів|для|готування|сравнить|лучшие|подписки|наборы|на|готовки|so sánh|các|gói|đăng ký|bộ nguyên liệu|nấu ăn|tốt nhất/giu,
  },
  {
    name: 'meal kit services by diet',
    source: 'applications', supplemental: true,
    intents: ['meal_kit_search', 'meal_box_search', 'meal_kit_comparison'],
    kinds: ['product', 'generic'], selections: ['all', 'best'],
    labels: [['meal-kits']], concept: 'mealKitDiet',
    allowedSlots: ['diet', 'diet_type', 'diet_goal', 'product', 'product_type', 'goal',
      'quality', 'meal_type', 'calorie_level', 'health_focus'],
    terms: /vegetari(?:aner|anos?|ani|ans?|er)|vegan(?:s|er|os?|i)?|hypocaloriques?|низькокалорійні|низкокалорийные|meal[- ]?kits?|low[- ]calorie|viktminskning|вегетаріанців|вегетарианцев|kalorienarme|végétariens?|lågkaloriska|приготування|weight loss|saludables?|ipocalorici|nguyên liệu|hälsosamma|มังสวิรัติ|thuần chay|services?|adelgazar|dimagrire|saudáveis|emagrecer|matkassar|แคลอรีต่ำ|ลดน้ำหนัก|набор[иы]|схуднення|похудения|options?|abnehmen|véganes?|calorías|refeição|giảm cân|полезные|healthy|compare|gesunde|cocinar|ăn chay|ít calo|веганів|веганов|здорові|sains?|perdre|cajas?|comida|bajas?|ベジタリアン|ミールキット|มีลคิท|สำหรับ|สุขภาพ|nấu ăn|kits?|repas|poids|ヴィーガン|低カロリー|채식주의자|วีแกน|เพื่อ|người|страв|best|pour|para|sani|体重管理|ヘルシー|저칼로리|素食者?|純素者?|纯素者?|for|and|zum|für|und|per|för|och|밀키트|食材包|และ|cho|для|du|et|de|en|向け|비건|위한|체중|감량|건강|適合|适合|減重|减重|有助|低卡|健康|bộ|và|để|y|e|・|の|와|을|與|和|的|і|и/giu,
  },
  {
    name: 'healthy meal delivery services',
    source: 'applications',
    supplemental: true,
    labels: [['food-delivery'], ['meal-kits', 'meal-plans', 'health']],
    intents: ['meal_delivery', 'food_delivery', 'food_delivery_search', 'meal_delivery_search', 'food_delivery_comparison'],
    selections: ['all', 'best'],
    concept: 'healthyMeals',
    qualifier: 'mealDelivery',
    allowedSlots: ['diet', 'food_type'],
    // Restrict app discovery to general recommendations even if slots omit a vendor or deadline.
    terms: /beste?|healthy|meals?|food|delivery|services?|options?|apps?|gesunde|mahlzeiten|lieferdienste|meilleures|livraison|repas|sains|de|mejores|opciones|entrega|comida|saludable|migliori|opzioni|di|consegna|pasti|sani|melhores|opções|refeições|saudáveis|bästa|hälsosamma|matlådeleveranser|おすすめ|の|ヘルシー|な|ミール|デリバリー|최고의|건강|식단|배달|옵션|最佳|健康|餐|宅配|配送|選擇|选择|ตัวเลือก|บริการ|ส่ง|มื้ออาหาร|เพื่อ|สุขภาพ|ที่ดีที่สุด|dịch vụ|giao|đồ ăn|lành mạnh|tốt nhất|найкращі|варіанти|доставки|здорової|їжі|лучшие|сервисы|здоровой|еды/giu,
  },
  {
    name: 'food delivery app comparisons',
    source: 'applications',
    // App descriptions can identify services, but cannot quote an order fee.
    supplemental: true,
    labels: [['food-delivery']],
    intents: ['food_delivery_comparison', 'food_delivery_compare', 'delivery_app_comparison',
      'compare_delivery_commissions', 'delivery_fee_comparison', 'fee_comparison', 'commission_comparison', 'food_delivery_commission_comparison',
      'app_comparison', 'software_comparison'],
    concept: 'deliveryApps',
    // A service class is safe here, a named delivery service is not.
    genericService: /^(?:food delivery apps?|meal delivery apps?|lieferdienst-apps?|applis de livraison de repas|apps de entrega de comida|app di consegna cibo|aplicativos de delivery de comida|matleveransappar|フードデリバリーアプリ|(?:음식 )?배달 앱|外送平台|外卖平台|แอปส่งอาหาร|ứng dụng giao đồ ăn|застосунки доставки їжі|приложения доставки еды)$/iu,
    allowedSlots: ['category', 'criteria', 'metric', 'feature'],
    exclude: /\p{N}|\p{Sc}|%|uber|doordash|deliveroo|glovo|baemin|배민|出前館/iu,
  },
  {
    name: 'solar payback calculators',
    // Finding a calculator does not require submitting annual usage.
    incompatibleTool: {host: 'designer.solaredge.com', tool: 'get_consumption_data'},
    source: 'applications',
    supplemental: true,
    labels: [['solar-energy', 'energy-equipment', 'finance']],
    intents: ['solar_payback_calculation', 'solar_payback_calculator', 'payback_calculation', 'payback_calculator', 'solar_roi_calculator'],
    concept: 'solar',
    qualifier: 'paybackTool',
    allowedSlots: ['tool', 'tool_type', 'item'],
    exclude: /\p{N}|\p{Sc}|%|https?:|www\.|\b(?:my|our|quote|install|tesla|solar[ -]?edge|pvwatts)\b/iu,
  },
  {
    name: 'party checklist planners',
    source: 'applications',
    supplemental: true,
    labels: [['events', 'event-management']],
    intents: ['party_planning', 'party_checklist', 'event_planning'],
    concept: 'party',
    qualifier: 'checklist',
    allowedSlots: ['occasion', 'event_type', 'party_type', 'party_style'],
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
    name: 'product comparisons by weight',
    source: 'reviews',
    supplemental: true,
    kinds: ['product'],
    labels: [['product-catalog'], ['reviews', 'product-recommendations', 'comparison', 'product-comparison']],
    intents: ['product_review', 'product_search', 'product_comparison'],
    concept: 'weightComparison',
    qualifier: 'productWeight',
    allowedSlots: ['product', 'category', 'criteria', 'attribute', 'compare_by'],
    exclude: productReviewExclusions,
  },
  {
    name: 'footwear reviews by foot shape',
    source: 'reviews',
    supplemental: true,
    kinds: ['product'],
    labels: [['product-catalog', 'footwear', 'shoes', 'sneakers', 'running-shoes'],
      ['reviews', 'product-recommendations', 'product-comparison']],
    intents: ['product_review', 'product_search', 'product_comparison'],
    concept: 'footwear',
    qualifier: 'footShape',
    selections: ['best', 'all'],
    allowedSlots: ['product', 'category', 'foot_type', 'use_case', 'feature', 'activity'],
    exclude: productReviewExclusions,
  },
  {
    name: 'product reviews by use or feature',
    source: 'reviews',
    supplemental: true,
    labels: [['product-catalog', 'footwear', 'shoes'], ['reviews', 'product-recommendations']],
    intents: ['product_review', 'product_search', 'product_comparison'],
    concept: 'review',
    qualifier: 'feature',
    freshness: /^(?:this (?:year|month|week)|recently)$/i,
    exclude: productReviewExclusions,
    allowedSlots: ['product', 'product_type', 'feature', 'features', 'use', 'use_case', 'activity',
      'purpose', 'audience', 'user_type', 'device', 'skill_level', 'skin_type', 'face_shape',
      'concern', 'setting', 'subscription', 'ink_cost', 'preference', 'criteria', 'temperature_rating',
      'category', 'alcohol_content', 'attribute', 'technique', 'pet', 'style', 'gender'],
  },
];

const practiceApps: readonly DiscoverySetting[] = [{
  name: 'driving theory practice apps',
  source: 'applications',
  kinds: ['generic'],
  labels: [['education', 'practice-exercises', 'test-sessions']],
  intents: ['practice_test', 'driving_theory_mock_exam', 'driving_theory_test_practice', 'exam_practice', 'driving_theory_mock_test', 'driving_theory_practice_test', 'driving_theory_practice_tests'],
  concept: 'drivingExam',
  allowedSlots: ['exam', 'exam_type', 'price'],
  exclude: /https?:|www\.|\p{N}|\p{Sc}|\b(?:pdf|printable|book|official|android|website|dvsa|dmv|quizlet|youtube)\b/iu,
}];

export function practiceAppSearch(request: DiscoveryRequest) {
  if (request.intent && practiceApps[0].intents.includes(request.intent))
    return matchSetting(practiceApps, {...request, resultKind: request.resultKind ?? 'generic'});
}

const supplementalSearches: readonly DiscoverySetting[] = [{
  name: 'subscription-free camera reviews',
  source: 'technology',
  kinds: ['product', 'article', 'generic'],
  intents: ['product_review', 'product_search', 'product_comparison', 'buying_advice'],
  labels: [['security-cameras', 'cameras', 'electronics', 'home-security'], ['reviews', 'product-recommendations', 'product-comparison']],
  concept: 'surveillanceCamera',
  qualifier: 'subscriptionFree',
  allowedSlots: ['product', 'product_type', 'feature', 'features', 'subscription', 'category'],
  exclude: /\p{N}|\p{Sc}|https?:|www\.|\b(?:amazon|flipkart|ebay|buy|install|repair|near|under|budget|today|tomorrow|price|delivery|in stock)\b/iu,
}, {
  name: 'electronics battery comparisons',
  source: 'technology',
  kinds: ['product', 'article', 'generic'],
  labels: [['electronics', 'wearables', 'smartphones', 'laptops'], ['reviews', 'product-recommendations', 'product-comparison']],
  intents: ['product_review', 'product_search', 'product_comparison', 'buying_advice'],
  concept: 'endurance',
  qualifier: 'enduranceRanking',
  freshness: /^(?:this year|in diesem Jahr|cette année|este año|quest'anno|este ano|i år|今年|올해|ปีนี้|в этом году|năm nay|цього року)$/iu,
  allowedSlots: ['product', 'product_type', 'feature', 'features', 'category', 'criteria', 'attribute', 'device'],
  exclude: /\p{N}|\p{Sc}|https?:|www\.|\b(?:flipkart|samsung|apple|garmin|fitbit|buy|repair|replace|replacement|charge|charger|health|near|under|budget|today|tomorrow|price|delivery|in stock)\b/iu,
}];

// A transit label can accompany an explicit driving itinerary. Add a
// planning option only when both endpoints and a road-trip mode are bound.
function drivingItinerary(request: DiscoveryRequest) {
  const area = request.where as {kind?: string; places?: {name?: string; role?: string}[]} | null;
  // Dedicated road-trip intents bind the mode implicitly and may put
  // both endpoints exclusively in where.
  if (request.intent === 'road_trip_planning') {
    const places = area?.places;
    if (request.location_needed !== false || request.when != null ||
        request.resultKind !== 'generic' || request.selection !== 'all' ||
        !request.labels.includes('travel-planning') || !request.labels.includes('itineraries') ||
        !Array.isArray(request.slots) || request.slots.length !== 0 ||
        area?.kind !== 'places' || !Array.isArray(places) || places.length !== 2) return false;
    const origin = places.find(p => p?.role === 'origin')?.name;
    const destination = places.find(p => p?.role === 'destination')?.name;
    return typeof origin === 'string' && typeof destination === 'string' &&
      !!origin.trim() && !!destination.trim() && origin.trim() !== destination.trim();
  }
  if (request.location_needed !== false || request.when != null ||
      request.intent !== 'route_planning' || request.resultKind !== 'generic' ||
      !request.labels.includes('route-planning') || !request.labels.includes('public-transit-info') ||
      area?.kind !== 'places' || !Array.isArray(area.places) || area.places.length !== 2 ||
      !Array.isArray(request.slots) || request.slots.length !== 3) return false;
  const slots = request.slots;
  const mode = slots.find(slot => slot?.name === 'travel_mode')?.value;
  return typeof mode === 'string' &&
    /^(?:road[ -]?trip|viaje por carretera|viaggio in auto|viagem de carro|ロードトリップ|로드트립|公路旅行|ขับรถทริป|chuyến đi đường bộ|автомандрівка|на машине)$/iu.test(mode.trim()) &&
    ['origin', 'destination'].every(role => {
      const place = area.places?.find(p => p?.role === role);
      return typeof place?.name === 'string' && place.name.trim() &&
        slots.some(slot => slot?.name === role && slot.value === place.name);
    });
}

// A shelter directory can identify organizations to contact, never dated openings.
const animalShelter = /\b(?:animal shelters?|animal rescues?|tierheim\w*|refuges? pour animaux|refugios? de animales|abrigos? de animais|djurhem|canile|canili)\b|動物保護施設|동물\s*보호소|動物收容所|动物收容所|ศูนย์พักพิงสัตว์|cứu hộ động vật|притулк\S* для тварин|приют\S* для животных/iu;

// Store descriptions can identify delivery services, never quote a basket
// or confirm address coverage. Require a generic comparison with no other terms.
const compareServices = /comparer?|comparison|comparar|vergleich(?:en)?|confronta|jämför|比較|比较|비교|เปรียบเทียบ|so sánh|порівняти|сравнить/giu;
const groceryTerms = /groceries|grocery|lebensmittel|courses|compra|spesa|supermercado|matleverans|食料品|식료품|生鮮|买菜|ของชำ|tạp hóa|продукт[іо]в/giu;
const deliveryTerms = /delivery|lieferdienste|livraison|domicilio|consegna|entrega|matleverans|宅配|配送|배달|ส่ง|giao|доставки/giu;
const serviceWords = /services?|apps?|servicios?|servizi|serviços|tjänster|für|im|les|di|de(?:lla)?|a|サービス|서비스|服務|服务|网上|บริการ|các|dịch vụ|đồ|сервіси|сервисы/giu;

function groceryComparison(r: DiscoveryRequest) {
  if (r.selection !== 'all' || r.when || (r.slots != null && (!Array.isArray(r.slots) || r.slots.length)) ||
      (r.intent && !['grocery_delivery_comparison', 'delivery_service_comparison', 'service_comparison'].includes(r.intent)) ||
      !r.labels.some(l => ['delivery', 'grocery-delivery', 'food-delivery'].includes(l)) ||
      !r.labels.some(l => ['groceries', 'grocery-shopping', 'grocery-delivery', 'shopping'].includes(l))) return;
  const text = r.requestText ?? '';
  if (!text.match(compareServices) || !text.match(groceryTerms) || !text.match(deliveryTerms) ||
      /[^\s?,.-]/u.test(text.replace(compareServices, '').replace(groceryTerms, '')
        .replace(deliveryTerms, '').replace(serviceWords, ''))) return;
  return {...sources.applications, setting: 'grocery delivery services', supplemental: true};
}

// Platform descriptions may advertise verification. They cannot verify a
// particular person or establish room availability.
const platformTerms = /\b(?:websites?|sites?|platforms?|apps?|webs|siti|sajter)\b|suchportale|サイト|사이트|網站|网站|เว็บไซต์|trang|сервіси|сайты/iu;
const verificationTerms = /verif|verifiz|vérif|本人確認|신원|身分驗證|核实|ยืนยันตัวตน|xác minh|перевір|проверк/iu;

// Current product feeds cover published rates only. Keep lender choices,
// dated forecasts and personalised quotes out of market-wide discovery.
const currentRateFeeds = [
  {market: 'AU', host: 'www.ing.com.au', tool: 'list_productservice_json_interestrates_currenteffective'},
  {market: 'AU', host: 'www.commbank.com.au', tool: 'get_interest_rates_and_fees_page_data'},
];
const currentDay = /^(?:today|hoy|oggi|hoje|idag|i dag|今日|本日|오늘|今天|今日的|วันนี้|hôm nay|сьогодні|сегодня|heute|aujourd['’]hui)$/iu;

export function currentMortgageFeeds(request: DiscoveryRequest, country?: string | null) {
  const date = request.when as {text?: unknown} | null;
  if (!['mortgage_rate_comparison', 'mortgage_comparison', 'home_loan_rate_comparison',
        'interest_rate_comparison'].includes(request.intent ?? '') ||
      request.selection !== 'all' || request.location_needed !== false || request.where || request.who ||
      !Array.isArray(request.slots) || request.slots.length ||
      !request.labels.includes('interest-rates') ||
      !request.labels.some(label => ['mortgage', 'mortgages', 'home-loans'].includes(label)) ||
      (date != null && (typeof date.text !== 'string' || !currentDay.test(date.text.trim())))) return [];
  return currentRateFeeds.filter(feed => feed.market === country?.toUpperCase());
}

export function supplementalSearch(request: DiscoveryRequest) {
  // Search service descriptions only for open-ended comparisons or discovery.
  // Keep bookings, named providers and individual valuations on their own paths.
  if (request.selection === 'all' && request.location_needed === false &&
      !request.where && !request.who && !request.when && Array.isArray(request.slots) &&
      ['generic', 'product'].includes(request.resultKind ?? '') &&
      !/https?:|www[.]|\p{Sc}/iu.test(request.requestText ?? '')) {
    const slots = request.slots;
    if (['tutor_search', 'tutoring_search', 'teacher_search'].includes(request.intent ?? '') &&
        request.labels.some(label => ['tutoring', 'tutors', 'online-courses'].includes(label)) &&
        slots.some(slot => slot?.name === 'subject' && typeof slot.value === 'string' && slot.value.trim()) &&
        slots.every(slot => ['subject', 'level', 'mode', 'format', 'service_type', 'audience',
          'student_age_group', 'student_age'].includes(slot?.name)) &&
        !/\b(?:preply|italki|classdojo|outschool|superprof)\b/iu.test(request.requestText ?? '')) {
      return {...sources.applications, setting: 'subject tutoring platforms', supplemental: true};
    }
    if (['grading_comparison', 'service_comparison', 'card_grading_comparison',
          'collectible_card_appraisal'].includes(request.intent ?? '') &&
        request.labels.some(label => ['comparison-sites', 'price-comparison', 'card-grading'].includes(label)) &&
        slots.every(slot => slot?.name === 'item') &&
        /trading cards?|sammelkarten|cartes à collectionner|cromos coleccionables|carte da collezione|cartas colecionáveis|samlarkort|トレーディングカード|트레이딩\s*카드|收藏卡|交易卡|การ์ดสะสม|thẻ sưu tầm|колекційних карток|коллекционных карточек/iu.test(request.requestText ?? '') &&
        !/\p{N}|\b(?:psa|beckett|cgc)\b/iu.test(request.requestText ?? '')) {
      return {...sources.cardGraders, setting: 'card grading services', supplemental: true};
    }
  }

  // App listings can surface valuation services, but cannot quote a specific lot.
  if (['item_appraisal', 'object_appraisal', 'item_valuation', 'object_valuation'].includes(request.intent ?? '') &&
      request.selection === 'best' && request.resultKind === 'generic' &&
      request.labels.includes('auctions') && request.labels.includes('collectibles') &&
      request.location_needed === false && !request.where && !request.when && !request.who &&
      Array.isArray(request.slots) && !request.slots.length &&
      !/[\p{N}\p{Sc}]|https?:|www\./iu.test(request.requestText ?? '')) {
    return {...sources.applications, setting: 'auction appraisal services', supplemental: true};
  }
  const payment = busPaymentGuide(request);
  if (payment) return payment;
  // Campus calendars and public event listings can complement one another.
  const range = request.when as {start?: string; end?: string} | null;
  if (request.intent === 'event_search' && request.selection === 'all' &&
      ['generic', 'event'].includes(request.resultKind ?? '') &&
      ['events', 'education', 'university'].every(label => request.labels.includes(label)) &&
      request.location_needed && (request.where as {kind?: string} | null)?.kind === 'current' &&
      range?.start && range.end && request.who == null && request.how == null &&
      Array.isArray(request.slots) && request.slots.every(slot =>
        ['institution_type', 'event_type'].includes(slot?.name))) {
    return {host: 'www.eventbrite.com', tool: 'search_events', setting: 'nearby university events', supplemental: true};
  }
  // Supplement document checklists with family travel guidance. Leave
  // destination, deadline and application-specific searches alone.
  if (request.intent === 'travel_documents' && request.resultKind === 'article' &&
      request.location_needed === false && !request.where && !request.when && !request.how &&
      (request.selection == null || ['single', 'all'].includes(String(request.selection))) &&
      request.labels.some(label => ['travel', 'international-travel', 'passports'].includes(label)) &&
      Array.isArray(request.slots) && request.slots.every(s =>
        ['traveler', 'traveller', 'passenger', 'traveler_type'].includes(s?.name)) &&
      /\b(?:child(?:ren)?|kids?|minors?|kind(?:ern?)?|enfants?|menor(?:es)?|niños?|bambin[oi]|minori|crianças?|barn)\b|子ども|子供|아이|어린이|孩童|儿童|兒童|孩子|เด็ก|реб[её]н|дет(?:ьми|ей)|дитин|дітьми|trẻ em/iu.test(request.requestText ?? '') &&
      !/https?:|www\.|\p{N}|\b(?:renew|apply|appointment|fees?|visa)\b/iu.test(request.requestText ?? '')) {
    return {...sources.familyTravel, setting: 'family travel documents', supplemental: true};
  }
  if (['roommate_search', 'roommate_finder', 'flatmate_search'].includes(request.intent ?? '') &&
      request.selection === 'all' && !request.location_needed && !request.where && !request.when &&
      request.labels.includes('identity-verification') && Array.isArray(request.slots) &&
      request.slots.every(s => s?.name === 'verification') &&
      platformTerms.test(request.requestText ?? '') && verificationTerms.test(request.requestText ?? '') &&
      !/https?:|www\.|\p{N}|\p{Sc}/u.test(request.requestText ?? '')) {
    return {...sources.applications, setting: 'roommate platform verification', supplemental: true};
  }
  const area = request.where as {kind?: string; places?: {role?: unknown; name?: unknown}[]} | null;
  // Place search supplies leads only. Preserve service and subject constraints in Prepare.
  if (request.resultKind === 'place' && request.selection === 'all' && !request.when &&
      !request.who && Array.isArray(request.slots) && request.slots.length &&
      !/https?:|www[.]|[a-z0-9-]+[.][a-z]{2,}/iu.test(request.requestText ?? '')) {
    const gameShop = ['business_search', 'store_search', 'board_game_shop_search'].includes(request.intent ?? '') &&
      request.labels.includes('business-directory') &&
      request.labels.some(label => ['board-games', 'gaming', 'games'].includes(label)) &&
      area?.kind === 'place' && area.places?.length === 1 && area.places[0]?.role === 'area' &&
      typeof area.places[0].name === 'string' && area.places[0].name.trim() &&
      request.slots.some(s => s?.name === 'service' || s?.name === 'rental_library') &&
      request.slots.every(s => ['service', 'rental_library', 'city', 'product'].includes(s?.name ?? ''));
    const tutor = ['tutor_search', 'tutoring_search', 'teacher_search'].includes(request.intent ?? '') &&
      request.location_needed && area?.kind === 'current' && !area.places?.length &&
      request.labels.some(label => ['tutoring', 'tutors'].includes(label)) &&
      request.slots.every(s => s?.name === 'subject' && typeof s.value === 'string' && s.value.trim());
    if (gameShop || tutor) {
      return {host: 'photon.komoot.io', tool: 'search_places_near', setting: 'local service contacts',
        supplemental: true, replaceUnavailable: true, anyUnavailableSlot: true};
    }
  }
  // Find lending locations only. Inventory and reservations require a catalogue.
  if (request.intent === 'tool_library_search' && request.resultKind === 'place' &&
      request.selection === 'all' && !request.when && !request.who && !request.how &&
      request.labels.includes('libraries') && request.labels.includes('business-directory') &&
      Array.isArray(request.slots) && !request.slots.length &&
      area?.kind === 'place' && area.places?.length === 1 && area.places[0]?.role === 'area' &&
      typeof area.places[0].name === 'string' && area.places[0].name.trim() &&
      !/https?:|www[.]|[a-z0-9-]+[.][a-z]{2,}/iu.test(request.requestText ?? '')) {
    return {host: 'photon.komoot.io', tool: 'search_places_near', setting: 'tool lending locations', supplemental: true, replaceUnavailable: true};
  }
  const performerSlots = request.slots;
  // Ticket listings cannot locate entertainers for private events.
  if (['entertainer_booking', 'entertainer_search', 'performer_search'].includes(request.intent ?? '') &&
      request.selection === 'all' && request.location_needed && area?.kind === 'current' &&
      !area.places?.length && !request.when && !request.who && !request.how &&
      ['local-services', 'business-directory'].every(label => request.labels.includes(label)) &&
      Array.isArray(performerSlots) && performerSlots.length === 2 &&
      ['entertainer_type', 'event_type'].every(name => performerSlots.some(slot =>
        slot?.name === name && typeof slot.value === 'string' && slot.value.trim())) &&
      request.requestText && !/https?:|www\.|\p{L}\.\p{L}|[\p{N}\p{Sc}]/iu.test(request.requestText)) {
    return {host: 'photon.komoot.io', tool: 'search_places_near', setting: 'local entertainer contacts',
      supplemental: true, replaceOnlyTools: ['list_events']};
  }
  // Nearby performers are contacts only. Keep price and booking checks in Prepare.
  if (['dj_hire', 'dj_rental', 'dj_booking'].includes(request.intent ?? '') &&
      request.selection === 'all' && request.location_needed && !request.when && !request.who &&
      area?.kind === 'current' && !area.places?.length && request.labels.includes('events') &&
      request.labels.some(label => ['pricing', 'price-comparison'].includes(label)) &&
      Array.isArray(request.slots) && request.slots.some(s => s?.name === 'service') &&
      request.slots.some(s => ['event', 'event_type'].includes(s?.name)) &&
      request.slots.every(s => ['service', 'event', 'event_type'].includes(s?.name)) &&
      !/https?:|www[.]|[a-z0-9-]+[.][a-z]{2,}|[\p{Sc}\p{N}]/iu.test(request.requestText ?? '')) {
    return {host: 'photon.komoot.io', tool: 'search_places_near', setting: 'nearby DJ contacts', supplemental: true};
  }
  // A local agency can supply a quote later. Directory hits alone cannot establish price.
  if (['vehicle_rental', 'campervan_rental', 'rv_rental', 'car_rental'].includes(request.intent ?? '') &&
      request.resultKind === 'product' && ['all', 'best'].includes(String(request.selection ?? '')) &&
      request.location_needed === false && !request.when && !request.who &&
      request.labels.some(label => ['travel', 'car-rental', 'camping'].includes(label)) &&
      area?.kind === 'place' && Array.isArray(area.places) && area.places.length === 1 &&
      area.places[0]?.role === 'area' && typeof area.places[0].name === 'string' && area.places[0].name.trim() &&
      Array.isArray(request.slots) && request.slots.some(s => ['vehicle', 'vehicle_type'].includes(s?.name)) &&
      request.slots.every(s => s?.name === 'location' ? s.value === area.places?.[0]?.name :
        ['vehicle', 'vehicle_type'].includes(s?.name) && typeof s.value === 'string' &&
        /^(?:rv|motorhome|camper(?:[ -]?van)?|wohnmobil|camping-car|autocaravana(?: camper)?|van de camping|husbil|キャンピングカー|캠핑카|露營車|房车|รถแคมเปอร์แวน|xe camper|кемпер(?:а|вэн|вэна)?)$/iu.test(s.value.trim())) &&
      !/https?:|www\.|\p{L}\.\p{L}/iu.test(request.requestText ?? '')) {
    return {host: 'nominatim.openstreetmap.org', tool: 'search_places', setting: 'camper rental contacts', supplemental: true};
  }
  // Ticket sellers cannot locate party hire companies. Supplement with local contacts.
  if (['party_hire', 'party_supply_rental', 'party_supply_rental_search'].includes(request.intent ?? '') &&
      request.resultKind === 'place' && request.selection === 'all' && request.location_needed === false &&
      !request.when && !request.who && !request.how && request.labels.includes('business-directory') &&
      area?.kind === 'place' && Array.isArray(area.places) && area.places.length === 1 &&
      area.places[0]?.role === 'area' && typeof area.places[0].name === 'string' && area.places[0].name.trim() &&
      Array.isArray(request.slots) && request.slots.some(s => ['item', 'product_type', 'business_type'].includes(s?.name)) &&
      request.slots.every(s => ['item', 'product_type', 'business_type', 'service_type', 'location'].includes(s?.name) &&
        typeof s.value === 'string' && s.value.trim() && (s.name !== 'location' || s.value === area.places?.[0]?.name)) &&
      !/https?:|www\.|\p{L}\.\p{L}/iu.test(request.requestText ?? '')) {
    return {host: 'photon.komoot.io', tool: 'search_places_near', setting: 'party rental contacts', supplemental: true,
      replaceOnlyTools: ['list_ip', 'create_widget', 'create_views']};
  }
  // Local outfitters can supplement inventory listings for undated rentals.
  if (['watersports_rental', 'equipment_rental', 'kayak_rental'].includes(request.intent ?? '') &&
      ['product', 'place'].includes(request.resultKind ?? '') && request.selection === 'all' &&
      request.location_needed === false && !request.when && !request.who && !request.how &&
      request.labels.some(l => ['equipment-rental', 'boat-rentals', 'boat-rental', 'local-services', 'business-directory'].includes(l)) &&
      area?.kind === 'place' && Array.isArray(area.places) && area.places.length === 1 &&
      area.places[0]?.role === 'area' && typeof area.places[0].name === 'string' && area.places[0].name.trim() &&
      Array.isArray(request.slots) && request.slots.length &&
      request.slots.every(s => s?.name === 'equipment' && typeof s.value === 'string' && s.value.trim()) &&
      !/https?:|www\.|\p{L}\.\p{L}/iu.test(request.requestText ?? '')) {
    return {host: 'nominatim.openstreetmap.org', tool: 'search_places', setting: 'equipment rental contacts', supplemental: true,
      additionalHosts: ['photon.komoot.io']};
  }
  // Directory contacts can supplement venue discovery. Availability and
  // suitability for the occasion still require provider evidence.
  if (request.intent === 'venue_search' && request.resultKind === 'place' &&
      request.selection === 'all' && !request.when && !request.who && !request.how &&
      request.labels.includes('business-directory') && request.labels.includes('events') &&
      area?.kind === 'place' && Array.isArray(area.places) && area.places.length === 1 &&
      area.places[0]?.role === 'area' && typeof area.places[0].name === 'string' && area.places[0].name.trim() &&
      Array.isArray(request.slots) && request.slots.some(s => ['occasion', 'event_type'].includes(s?.name)) &&
      request.slots.every(s => ['occasion', 'event_type', 'city'].includes(s?.name)) &&
      !/https?:|www\.|\p{L}\.\p{L}/iu.test(request.requestText ?? '')) {
    return {host: 'nominatim.openstreetmap.org', tool: 'search_places', setting: 'event venue contacts', supplemental: true};
  }
  // Regional app listings can identify forwarding services, but cannot
  // quote, track or redirect a particular shipment.
  if (['package_forwarding', 'parcel_forwarding', 'package_forwarding_search', 'parcel_forwarding_search',
       'freight_forwarding_search'].includes(request.intent ?? '') &&
      request.selection === 'all' && request.location_needed === false &&
      !request.where && !request.when && !request.who && !request.how &&
      request.labels.some(label => ['shipping', 'international-shipping', 'package-forwarding'].includes(label)) &&
      Array.isArray(request.slots) && (!request.slots.length ||
        (request.intent === 'freight_forwarding_search' && request.labels.includes('package-forwarding') &&
          request.slots.length === 1 && request.slots[0]?.name === 'service')) &&
      !/https?:|www\.|[\p{Sc}\p{N}]/iu.test(request.requestText ?? '')) {
    return {...sources.applications, setting: 'parcel forwarding services', supplemental: true};
  }
  // Regional app descriptions can identify pharmacy delivery services.
  // Keep medicine orders, address checks and timed deliveries on their own tools.
  if (['pharmacy_delivery', 'pharmacy_delivery_search', 'pharmacy_delivery_service'].includes(request.intent ?? '') &&
      request.selection === 'all' && !request.when && !request.who && request.location_needed === false &&
      request.labels.some(label => ['pharmacy', 'pharmacies', 'online-pharmacy'].includes(label)) &&
      request.labels.includes('delivery') && Array.isArray(request.slots) && !request.slots.length &&
      area?.kind === 'place' && Array.isArray(area.places) && area.places.length === 1 &&
      area.places[0]?.role === 'area' && typeof area.places[0].name === 'string' && area.places[0].name.trim() &&
      !/https?:|www\.|[\p{Sc}\p{N}]/iu.test(request.requestText ?? '')) {
    // Intent may infer a price engine even for generic delivery discovery.
    // Preserve any extra words (provider, medicine, address or constraint).
    const remainder = (request.requestText ?? '').replace(area.places[0].name, '')
      .replace(/(?<!\p{L})(?:pharmacy|delivery|services?|in|apotheken|lieferdienst|de|livraison|pharmacie|à|servicio|entrega|a|domicilio|farmacia|en|servizio|di|consegna|farmaci|serviço|farmácia|em|apotek|med|hemleverans|i)(?!\p{L})|薬局|の|配達|サービス|약국|배달|서비스|藥局|外送|服務|药房|送药|服务|บริการ|จัดส่ง|จาก|ร้านขายยา|ยา|ใน|dịch vụ|giao|thuốc|tận nhà|ở|(?<!\p{L})(?:доставка|аптеки|из|[зув])(?!\p{L})/giu, '');
    const generic = request.requestText?.includes(area.places[0].name) &&
      /^[\s?.,-]*$/u.test(remainder);
    return {...sources.applications, setting: 'pharmacy delivery services', supplemental: true,
      incompatibleOnlyTool: generic ? 'search_medicine_prices' : undefined};
  }
  // Identify local coworking operators for membership enquiries. A place
  // search cannot supply a quote or confirm availability.
  // Pool contacts can supplement membership offers, never establish a price.
  if (request.intent === 'pool_membership' && request.location_needed === true &&
      area?.kind === 'current' && !area.places?.length && !request.when && !request.who &&
      ['best', 'all'].includes(String(request.selection ?? '')) && request.resultKind === 'product' &&
      request.labels.includes('sports') && request.labels.includes('pricing') &&
      Array.isArray(request.slots) && request.slots.some(s => s?.name === 'facility') &&
      request.slots.every(s => ['activity', 'facility'].includes(s?.name)) &&
      !/https?:|www[.]|[\p{Sc}\p{N}]/iu.test(request.requestText ?? '')) {
    return {host: 'photon.komoot.io', tool: 'search_places_near', setting: 'pool membership contacts', supplemental: true};
  }
  if (['coworking_subscription', 'coworking_membership', 'coworking_search'].includes(request.intent ?? '') &&
      request.resultKind === 'place' && request.selection === 'all' && !request.when &&
      request.location_needed === false && request.labels.includes('coworking') &&
      area?.kind === 'place' && Array.isArray(area.places) && area.places.length === 1 &&
      area.places[0]?.role === 'area' && typeof area.places[0].name === 'string' && area.places[0].name.trim() &&
      Array.isArray(request.slots) && ((request.slots.length === 1 &&
      ['billing_period', 'membership_type', 'rental_period', 'subscription_period'].includes(request.slots[0]?.name)) ||
      (!request.slots.length && !request.who && request.intent !== 'coworking_search' &&
        typeof request.how === 'string' &&
        /^(?:monthly|monatlich|mensuel(?:le)?s?|mensual(?:es)?|mensil[ei]|mensal|mensais|månadsvis|月額|월별|월 회원권|月租|月度|รายเดือน|theo tháng|hàng tháng|щомісяця|ежемесячно)$/iu.test(request.how.trim()))) &&
      !/https?:|www\.|we[ -]?work|deskpass|regus|[\p{Sc}\p{N}]/iu.test(request.requestText ?? '')) {
    return {host: 'nominatim.openstreetmap.org', tool: 'search_places',
      setting: 'coworking membership contacts', supplemental: true};
  }
  // A named-area library lookup can use a place directory for contacts.
  // Dated swaps need event inventory.
  if (request.intent === 'toy_library_search' && request.resultKind === 'place' &&
      request.selection === 'all' && request.labels.includes('community') && !request.when &&
      area?.kind === 'place' && area.places?.length === 1 &&
      Array.isArray(request.slots) && request.slots.every(slot => slot?.name === 'item')) {
    const place = area.places[0] as {role?: string; name?: unknown} | null;
    if (place?.role === 'area' && typeof place.name === 'string' && place.name.trim())
      return {host: 'nominatim.openstreetmap.org', tool: 'search_places', setting: 'toy library contacts', supplemental: true};
  }
  if (request.location_needed && area?.kind === 'current' && area.places?.length === 0) {
    // Branch contacts can supplement bank locators. Card applications
    // and appointments still require a bank operation.
    if (['bank_branch_search', 'branch_locator'].includes(request.intent ?? '') &&
        request.selection === 'all' && request.resultKind === 'place' &&
        request.labels.includes('banking') && request.labels.includes('credit-cards') &&
        request.labels.includes('branch-locator') && !request.when && !request.who &&
        Array.isArray(request.slots) && request.slots.every(slot => slot?.name === 'product') &&
        !/https?:|www\.|\p{L}\.\p{L}/iu.test(request.requestText ?? '')) {
      return {host: 'photon.komoot.io', tool: 'search_places_near', setting: 'bank branch contacts', supplemental: true};
    }
    // A directory can locate nearby auction houses. Public admission
    // still needs verification and dated lots require inventory.
    if (['vehicle_auction_search', 'auction_search'].includes(request.intent ?? '') &&
        request.selection === 'all' && request.labels.includes('vehicle-auctions') &&
        ['product', 'place', 'generic'].includes(request.resultKind ?? '') &&
        !request.when && !request.who && Array.isArray(request.slots) &&
        request.slots.every(slot => ['vehicle', 'access'].includes(slot?.name)) &&
        !/https?:|www\.|\p{L}\.\p{L}/iu.test(request.requestText ?? '')) {
      return {host: 'photon.komoot.io', tool: 'search_places_near', setting: 'nearby vehicle auction houses', supplemental: true};
    }
    const extra = railAirAdvice(request) ?? rentalModeAdvice(request) ?? groceryComparison(request);
    if (extra) return extra;
  }
  if (request.location_needed && request.selection === 'all' && !request.when &&
      (request.where as {kind?: string} | undefined)?.kind === 'current' &&
      (!request.intent || ['volunteer_search', 'volunteer_matching', 'volunteer_opportunities'].includes(request.intent)) &&
      request.labels.includes('animal-welfare') &&
      request.labels.some(label => ['volunteering', 'volunteer-opportunities', 'volunteer-matching'].includes(label)) &&
      !(Array.isArray(request.slots) && request.slots.length) &&
      animalShelter.test(request.requestText ?? '')) {
    return {host: 'photon.komoot.io', tool: 'search_places_near', setting: 'local shelter contacts', supplemental: true};
  }
  if (drivingItinerary(request)) {
    return {...sources.roadTrips, setting: 'driving itinerary', supplemental: true};
  }
  return matchSetting(supplementalSearches, request);
}

// Limit unstructured advice to generic terms so names and pickup points stay on their original route.
const taxiAdviceWords = new Set(`
how can do i to book reserve schedule a taxi in advance ahead for early morning wie bestelle
reserviere ich ein im voraus für frühmorgens comment réserver commander un à l avance en pour tôt
le matin cómo pedir reservar con antelación para primera hora de la come prenotare ordinare
anticipo per mattina presto como agendar com o da hur bokar beställer man jag förväg för tidig
morgon mañana táxi antecedência início manhã cách đặt gọi trước cho buổi sáng sớm як замовити
викликати таксі заздалегідь на ранок как заранее заказать вызвать такси раннее утро
`.trim().split(/\s+/u));

// A how-to question can inherit current location and an unanchored
// time of day from the booking classifier. Keep the booking tools too.
// City guides can explain payment methods alongside the local fare service.
function busPaymentGuide(request: DiscoveryRequest) {
  const {where, slots, intent, labels, selection} = request;
  const edition = request.language?.toLowerCase().split('-')[0];
  const text = request.requestText?.trim() ?? '';
  if (!edition || !['en','de','fr','es','it','pt','sv','ja','zh','vi','uk','ru'].includes(edition) ||
      !['bus_fare_payment', 'bus_ticket_payment', 'transit_fare_payment'].includes(intent ?? '') ||
      !labels.includes('public-transport') || !labels.some(l => ['bus', 'bus-tickets'].includes(l)) ||
      !['generic', 'article'].includes(request.resultKind ?? '') ||
      !['single', 'all'].includes(String(selection)) || request.who || request.how || request.when ||
      !where || typeof where !== 'object' || !('kind' in where) || where.kind !== 'current' ||
      !('places' in where) || !Array.isArray(where.places) || where.places.length ||
      !Array.isArray(slots) || slots.some(slot => slot?.name !== 'transport_mode') ||
      !/^(?:¿?(?:how|wie|comment|cómo|come|como|hur|cách|як|как)\s|如何|怎么|怎麼)|払い方|支払い方法/iu.test(text) ||
      !/b[uú]s|ônibus|xe buýt|автобус|バス|公車|公交|巴士/iu.test(text) ||
      /\p{N}|https?:|www\./iu.test(text)) return;
  const residual = text.toLowerCase()
    .replace(/市内|バス|料金|払い方|支払い方法|の|如何|怎么|怎麼|支付|市區|市区|城市|公車|公交|巴士|车费|車資/gu, '')
    .split(/[\s?,¿？’.'-]+/u);
  const words = new Set(('how do i can to pay for a the city local bus fare ticket on wie bezahle ich das stadtbusticket ' +
    'comment payer son le ticket de urbain cómo pagar el billete del autobús urbano come si paga il biglietto dell autobus ' +
    'como passagem do ônibus no hur betalar man för bussbiljett i stan cách thanh toán tiền vé xe buýt nội thành ' +
    'як сплатити проїзд у міському автобусі как оплатить проезд в городском автобусе').split(' '));
  if (residual.some(word => word && !words.has(word))) return;
  return {host: edition + '.wikivoyage.org', tool: 'search_articles', setting: 'city bus payment advice', supplemental: true};
}

function taxiGuide(request: DiscoveryRequest) {
  const {where, when, slots} = request;
  const edition = request.language?.toLowerCase().split('-')[0];
  const text = request.requestText?.trim() ?? '';
  if (!edition || !['en','de','fr','es','it','pt','sv','ja','zh','vi','uk','ru'].includes(edition) ||
      request.intent !== 'taxi_booking' || !request.labels.includes('taxi-booking') ||
      !['generic', 'article'].includes(request.resultKind ?? '') ||
      !Array.isArray(slots) || !slots.every(slot => slot?.name === 'time_of_day' ||
        (slot?.name === 'service' && /^taxi$/i.test(slot.value))) ||
      (where != null && !(typeof where === 'object' && 'kind' in where && where.kind === 'current' &&
        'places' in where && Array.isArray(where.places) && !where.places.length)) ||
      (when != null && !(typeof when === 'object' && 'text' in when &&
        Object.keys(when).every(key => key === 'text'))) ||
      !/^(?:¿?(?:how|wie|comment|cómo|come|como|hur|cách|як|как)\s|如何|怎么|怎麼)|方法/iu.test(text) ||
      !/taxi|táxi|таксі|такси|タクシー|出租车|計程車/iu.test(text) ||
      !/advance|ahead|voraus|avance|antelación|anticipo|antecedência|förväg|事前|提前|trước|заздалегідь|заранее/iu.test(text) ) return;
  const words = text.toLowerCase()
    .replace(/早朝|の|タクシー|を|事前|予約|する|方法|に|頼む|如何|怎么|怎麼|提前|預約|预约|清晨|計程車|的|出租车|叫/gu, ' ')
    .split(/[\s?,¿’.'-]+/u);
  if (words.some(word => word && !taxiAdviceWords.has(word))) return;
  return {host: edition + '.wikivoyage.org', tool: 'search_articles', setting: 'advance taxi booking advice', supplemental: true};
}

// Public guidance only. Never send account identifiers to article search.
export function breachGuide(request: DiscoveryRequest) {
  const text = request.requestText ?? '';
  const language = request.language?.toLowerCase().split('-')[0] ?? 'en';
  if (request.location_needed !== false || request.where != null || request.when != null ||
      !['generic', 'article'].includes(request.resultKind ?? '') ||
      !request.labels.includes('breach-monitoring') ||
      !request.labels.some(label => ['email-security', 'password-breach-check'].includes(label)) ||
      (request.intent && !['breach_check', 'data_breach_check'].includes(request.intent)) ||
      (request.slots != null && (!Array.isArray(request.slots) ||
        !request.slots.every(slot => ['data_type', 'check_type'].includes(slot?.name)))) ||
      /[@＠]|https?:|\w+\.\w+|have\s*i\s*been\s*pwned|hibp|mozilla|google|outlook|gmail/iu.test(
        [text, request.query, JSON.stringify(request.slots)].join(' ')) ||
      !/^(?:how\b|wie\b|comment\b|c[oó]mo\b|come\b|hur\b|如何|怎么|怎麼|วิธี|làm sao|cách |як |как )|方法|調べ方|방법/iu.test(text.trim()) ||
      !/e[- ]?mail|correo|e-post|メール|이메일|郵件|邮箱|信箱|อีเมล|пошт|почт/iu.test(text) ||
      !/breach|leak|datenleck|fuit|violation|filtraci|violazione|vaz|dataintrång|漏えい|漏洩|流出|유출|外洩|泄露|泄漏|รั่ว|rò rỉ|витік|утеч/iu.test(text) ||
      !['en','de','fr','es','it','pt','sv','ja','ko','zh','th','vi','uk','ru'].includes(language)) return;
  return {host: language + '.wikipedia.org', tool: 'search_articles'};
}

export function cameraClassComparison(request: DiscoveryRequest) {
  // Model deal widgets require a SKU even for comparisons of device classes.
  const language = request.language?.split('-')[0];
  const text = request.requestText ?? '';
  return request.location_needed === false && request.where == null &&
    request.intent === 'product_comparison' && request.when == null &&
      request.labels.includes('reviews') && language && /^[a-z]{2}$/.test(language) &&
      Array.isArray(request.slots) && request.slots.every(slot =>
        /^(?:product(?:_[ab])?|criterion|comparison_(?:criterion|aspect))$/.test(slot?.name)) &&
      /camera|c[áâ]mara|câmera|kamera|appareil photo|カメラ|카메라|相[机機]|กล้อง|máy ảnh|камер/iu.test(text) &&
      /smartphone|スマートフォン|스마트폰|手機|手机|สมาร์ทโฟน|điện thoại|смартфон/iu.test(text) &&
      /quality|qualit[éà]|qualidade|calidad|bildqualität|bildkvalitet|画質|화질|畫質|画质|คุณภาพ|chất lượng|якість|качество/iu.test(text) &&
      !/[^\s?,.？]/u.test(text.replace(/comparer|compare|comparar|confronta|jämför|camera|cámara|câmera|fotocamera|kamera|appareil photo|smartphone|photo|image|quality|qualit[éà]|qualidade|calidad|bildqualität|bildkvalitet|foto|and|vs|versus|delle|de|und|una?|la|y|d['’]|et|di|e|mellan|och|von|im|vergleich|カメラ|と|スマートフォン|の|写真|画質|を|比較|카메라|와|스마트폰|사진|화질|비교|相[机機]|與|智慧型手機|的|照片|畫質|比较|和|手机|拍照|画质|เปรียบเทียบ|คุณภาพ|ภาพถ่าย|กล้อง|กับ|สมาร์ทโฟน|so sánh|chất lượng|ảnh|máy ảnh|và|điện thoại|порівняти|сравнить|якість|качество|фото|на|камеру|та|и|смартфон/giu, ''));
}

// Require both modes and reject extra constraints even when slots omit them.
const nightRail = /night train|sleeper train|nachtzug|train de nuit|tren nocturno|treno notturno|trem noturno|nattåget|夜行列車|夜車|夜班火车|tàu đêm|нічного поїзда|ночной поезд/iu;
const airTravel = /flying|flights?|fliegen|avion|avión|aereo|voar|flyga|飛行機|飛機|飞机|máy bay|літаком|перелетом/iu;
const modeTerms = /(?:att|compare(?:d)?|versus|vs|and|is|the|a|worth|it|to|lohnt|sich|der|im|vergleich|zum|le|vaut|il|coup|par|rapport|à|l|merece|la|pena|el|frente|al|conviene|rispetto|all|vale|pegar|o|em|vez|det|de|är|värt|jämfört|med)(?!\p{L})|と|比べて|は|乗る|価値|ある|比|搭|划算|嗎|和|值得|坐|吗|có|đáng|hơn|so|với|đi|không|чи|варте|порівняно|з|стоит|ли|того|по|сравнению|с/giu;

function railAirAdvice(request: DiscoveryRequest) {
  const text = request.requestText ?? '';
  const edition = request.language?.split('-')[0];
  if (!edition || !/^(en|de|fr|es|it|pt|sv|ja|zh|vi|uk|ru)$/.test(edition) ||
      !['trip_comparison', 'transport_comparison', 'travel_comparison'].includes(request.intent ?? '') ||
      !request.labels.includes('travel') || request.when || request.who ||
      !['generic', 'article'].includes(request.resultKind ?? '') ||
      !Array.isArray(request.slots) || request.slots.length !== 2 ||
      !request.slots.every(slot => ['transport', 'transport_option', 'transport_mode', 'alternative_mode', 'alternative'].includes(slot?.name) &&
        typeof slot.value === 'string' && [nightRail, airTravel].some(mode => slot.value.match(mode)?.[0] === slot.value)) ||
      !request.slots.some(slot => nightRail.test(slot.value)) || !request.slots.some(slot => airTravel.test(slot.value)) ||
      !nightRail.test(text) || !airTravel.test(text) ||
      /[^\s?？，¿’'.,-]/u.test(text.replace(nightRail, '').replace(airTravel, '').replace(modeTerms, ''))) return;
  return {host: edition + '.wikivoyage.org', tool: 'search_articles', setting: 'rail and air travel advice',
    guideOnly: true, supplemental: false};
}

// Compare transport modes for a trip of unspecified dates. A duration alone
// is not a pickup date, and neither mode has been chosen for booking.
const rentalMode = /rental car|car rental|Mietwagen|location de voiture|alquiler de coche|noleggio auto|aluguel de carro|hyrbil|レンタカー|租[車车]|thuê xe|орендоване авто|арендованная машина|аренда авто/iu;
const hiredMode = /ride[ -]hailing|taxiapp|taxi|Mitfahrdienst|VTC|aplicativo de transporte|ライドシェア|叫車服務|网约车|gọi xe công nghệ|такс[іи]/iu;
const choice = /versus|vs|\bor\b|oder|ou|\bo\b|eller|どちら|與|还是|so với|чи|или/iu;
const tripWords = /weeks?|trips?|for|app|a|one|für|eine|Wochenreise|pour|una|un[e]?|voyage|d'une|semaine|para|viaje|de|semana|per|di|viaggio|settimana|viagem|uma|för|en|veckas|resa|1週間|の|旅行|なら|と|がいいか|一[週周]|比較|更划算|cho|chuyến đi|một|tuần|для|поїздки|на|тиждень|неделю|поездки/giu;

function rentalModeAdvice(request: DiscoveryRequest) {
  const edition = request.language?.split('-')[0];
  const text = request.requestText ?? '';
  if (!edition || !/^(en|de|fr|es|it|pt|sv|ja|zh|vi|uk|ru)$/.test(edition) ||
      !['car_rental', 'transport_comparison', 'travel_comparison', 'trip_comparison'].includes(request.intent ?? '') ||
      !request.labels.includes('car-rental') || request.selection !== 'best' || request.who || request.how ||
      !['generic', 'product', 'article'].includes(request.resultKind ?? '') ||
      !Array.isArray(request.slots) || !request.slots.every(slot =>
        ['duration', 'trip_duration', 'options'].includes(slot?.name) && typeof slot.value === 'string' &&
        slot.value.split(/,\s*/).every((part: string) => part && text.toLowerCase().includes(part.toLowerCase()))) ||
      (request.when != null && !(typeof request.when === 'object' && 'text' in request.when &&
        typeof request.when.text === 'string' && text.includes(request.when.text) &&
        Object.keys(request.when).length === 1)) ||
      !rentalMode.test(text) || !hiredMode.test(text) || !choice.test(text) ||
      /[^\s?？.,-]/u.test(text.replace(rentalMode, '').replace(hiredMode, '').replace(choice, '').replace(tripWords, ''))) return;
  return {host: edition + '.wikivoyage.org', tool: 'search_articles', setting: 'rental and hired transport comparison',
    guideOnly: true, supplemental: false};
}

export function discoverySetting(request: DiscoveryRequest, country?: string | null) {
  if (request.location_needed === false && request.where == null) {
    const extra = railAirAdvice(request) ?? rentalModeAdvice(request) ?? groceryComparison(request);
    if (extra) return extra;
  }
  return taxiGuide(request) ?? matchSetting(discoverySettings, request, country);
}

// A closed vocabulary keeps airport names, quote and booking constraints
// out of generic comparisons even when Intent omits them from slots.
const parkingTerms: Record<string, readonly [RegExp, RegExp, RegExp]> = {
  en: [/short[ -]?(?:stay|term)/iu, /long[ -]?(?:stay|term)/iu, /airport|parking|compare|comparison|between|and|versus|vs|the|of|at|difference|options/giu],
  de: [/kurzzeit/iu, /langzeit/iu, /flughafen|parkplätze|parken|vergleich(?:en)?|und/giu],
  fr: [/courte/iu, /longue/iu, /comparer|parking|aéroport|durée|et|de/giu],
  es: [/corta/iu, /larga/iu, /comparar|parking|aparcamiento|del|de|aeropuerto|estancia|y/giu],
  it: [/breve/iu, /lunga/iu, /parcheggio|aeroporto|confronta|sosta|e/giu],
  pt: [/curta/iu, /longa/iu, /estacionamento|no|aeroporto|comparar|duração|e/giu],
  sv: [/korttid/iu, /långtid/iu, /jämför|flygplatsparkering|för|och/giu],
  ja: [/短期/u, /長期/u, /空港|駐車場|を|比較|と/gu],
  zh: [/短期/u, /长期|長期/u, /比較|比较|機場|机场|與|和|停車|停车/gu],
  vi: [/ngắn/iu, /dài/iu, /so sánh|đỗ xe|sân bay|ngày|và/giu],
  uk: [/короткострокове/iu, /довгострокове/iu, /порівняти|паркування|аеропорту|в|і/giu],
  ru: [/краткосрочная/iu, /долгосрочная/iu, /сравнить|парковку|аэропорту|в|и/giu],
};

function parkingComparison(request: DiscoveryRequest, text: string, edition: string) {
  const terms = Object.prototype.hasOwnProperty.call(parkingTerms, edition) && parkingTerms[edition];
  const slots = request.slots;
  if (!terms || request.intent !== 'parking_compare' || !request.labels.includes('parking') ||
      !request.labels.includes('airports') || !Array.isArray(slots) ||
      slots.length !== 2 || !slots.every(s =>
        ['parking_type', 'stay_duration'].includes(s?.name) && typeof s.value === 'string')) return false;
  const [short, long, vocabulary] = terms;
  return short.test(text) && long.test(text) &&
    [short, long].every(term => slots.some(s => term.test(s.value))) &&
    !text.replace(short, '').replace(long, '').replace(vocabulary, '').match(/[^\s,:?（）()–-]/u);
}

// A generic weekend can acquire inferred dates. Accept only inspiration
// vocabulary so explicit dates, destinations and named properties stay intact.
const getawayWords: Record<string, RegExp> = {
  en: /best|top|recommended|hotel|spas?|for|away|a|weekend|getaway|relaxing/giu,
  de: /beste|empfohlene|hotel|spas?|für|ein|wochenende|erholung/giu,
  fr: /meilleurs?|spas?|détente|d|hôtels?|pour|un|week-end/giu,
  es: /mejores|spas?|de|hotel|para|una|escapada|fin|semana/giu,
  it: /migliori|spa|in|hotel|per|un|weekend|fuori/giu,
  pt: /melhores|spas?|de|hotéis|para|um|fim|semana|fora/giu,
  sv: /bästa|hotellspa|för|en|helgresa/giu,
  ja: /週末|旅行|に|おすすめ|の|ホテル|スパ/gu,
  zh: /週末|周末|短途游|小旅行|最適合|最佳|的|飯店|酒店|spa|水疗/giu,
  vi: /spa|khách sạn|tốt nhất|cho|kỳ nghỉ|cuối tuần/giu,
  uk: /найкращі|spa|вихідних|в|готелях|для|поїздки/giu,
  ru: /лучшие|спа|при|отелях|для|выходных/giu,
};

function matchSetting(settings: readonly DiscoverySetting[], request: DiscoveryRequest, country?: string | null) {
  if (request.location_needed !== false) return;
  const area = request.where as {kind?: string; places?: {role?: string; name?: string}[]} | null;
  if (area != null && (area.kind !== 'place' || !Array.isArray(area.places) ||
      area.places.length !== 1 || area.places[0]?.role !== 'area' || !area.places[0].name)) return;
  const text = request.requestText?.trim();
  if (!text || /\b(?:amazon|ebay|walmart|aliexpress|rakuten|cdiscount|mercado libre|shopee)\b|(?:淘宝|淘寶|京东|京東|楽天市場|쿠팡)/iu.test(text)) return;
  const when = request.when;
  // Search yields IDs. Prepare still needs listing details for constraints
  // such as shared occupancy, which cannot be inferred from those IDs.
  if (country === 'UA' && area && request.intent === 'apartment_rental' &&
      request.resultKind === 'place' && request.selection === 'all' && when == null &&
      !request.who && Array.isArray(request.slots) && request.slots.every(slot =>
        ['property_type', 'rental_type'].includes(slot?.name) &&
        typeof slot.value === 'string' && slot.value.trim()) &&
      request.labels.some(label => ['marketplace', 'housing', 'apartment-rentals', 'rental-listings'].includes(label)) &&
      !/https?:|www\.|\p{L}\.\p{L}{2,}|\bolx\b|\p{N}|\p{Sc}/iu.test(text)) {
    return {...sources.ukrainianRentals, setting: 'Ukrainian apartment listings', supplemental: true};
  }
  // Destination inspiration can use a guide without collecting room quote inputs.
  const edition = request.language?.toLowerCase().split('-')[0];
  if (area == null && when == null && edition && parkingComparison(request, text, edition)) {
    return {host: edition + '.wikivoyage.org', tool: 'search_articles', setting: 'airport parking types',
      guideOnly: true, supplemental: false};
  }
  const slots = Array.isArray(request.slots) ? request.slots : undefined;
  const getawayTerms = edition && Object.prototype.hasOwnProperty.call(getawayWords, edition) && getawayWords[edition];
  // A trip description can repeat the vague weekend phrase. Keep
  // concrete dates and additional booking inputs on the original route.
  const describedTrip = request.labels.includes('recommendations') &&
    slots?.length === 2 && when && typeof when === 'object' && 'text' in when &&
    !('start' in when || 'end' in when) &&
    slots.some(slot => slot?.name === 'trip_type' && slot.value === when.text);
  const spaAmenity = slots?.find(slot => slot?.name === 'amenity');
  const getaway = getawayTerms && area == null && request.resultKind === 'place' &&
    ['hotel_search', 'hotel_spa_search', 'spa_search'].includes(request.intent ?? '') &&
    request.labels.includes('hotels') && (describedTrip || request.labels.includes('reviews')) &&
    ['all', 'best'].includes(request.selection as string) &&
    (describedTrip || slots?.length === 1) && spaAmenity &&
    /^(spa|spas? d['’]hôtel|hotel[- ]spas?|спа|スパ|水療|水疗)$/iu.test(spaAmenity.value) &&
    (request.intent !== 'spa_search' || /h[oô]tel|ホテル|酒店|飯店|отел|готел|khách sạn/iu.test(text)) &&
    /best|top|recommended|empfohlene|meilleur|mejor|miglior|melhor|bästa|おすすめ|最適合|最佳|tốt nhất|найкращ|лучш/iu.test(text) &&
    /week[ -]?end|wochenende|fi[mn] de semana|helgresa|週末|周末|cuối tuần|вихідних|выходных/iu.test(text) &&
    !/[^\s?'’–-]/u.test(text.replace(getawayTerms, '')) &&
    (when == null || (typeof when === 'object' && 'text' in when &&
      typeof when.text === 'string' && !!when.text.trim() && text.includes(when.text)));
  if (getaway) return {host: edition + '.wikivoyage.org', tool: 'search_articles',
    setting: 'hotel spa inspiration', guideOnly: true, supplemental: false};
  const spa = request.intent === 'hotel_spa_search' && request.selection === 'all' &&
    request.labels.includes('recommendations') && slots?.every(slot => slot?.name === 'amenity');
  // Some classifiers describe inspiration as booking even without stay details.
  const resort = request.intent === 'resort_search' && request.labels.includes('resorts');
  const amenity = slots?.find(slot => slot?.name === 'amenity')?.value;
  const inspiration = when == null && typeof amenity === 'string' &&
    (request.selection === 'best' || (request.selection === 'all' &&
      /best|beste|meilleur|mejor|miglior|melhor|bästa|最高|おすすめ|최고|頂級|顶级|ดีที่สุด|tốt nhất|найкращ|лучш/iu.test(text))) &&
    (resort ? /^(?:kids?['’]? club|kinderclub|club enfants|club infantil|miniclub|clube infantil|barnklubb|キッズクラブ|儿童俱乐部|兒童俱樂部|câu lạc bộ trẻ em|дитячий клуб|детский клуб)$/iu.test(amenity) &&
      slots?.every(slot => ['amenity','property_type','trip_type','audience'].includes(slot?.name))
    : (request.intent === 'hotel_search' || request.intent === 'hotel_booking') &&
      /^(?:spa|спа|スパ|水療|水疗)$/iu.test(amenity) &&
      slots?.some(slot => ['category','hotel_class'].includes(slot?.name)) &&
      slots.every(slot => ['amenity','category','hotel_class'].includes(slot?.name)));
  if (area == null && (spa || inspiration) && request.resultKind === 'place' && request.labels.includes('hotels') &&
      (when == null || (edition === 'de' && typeof when === 'object' && 'text' in when &&
        when.text === 'für ein Wochenende')) &&
      !/\p{N}|\p{Sc}|\b(?:book|reserve|booking|agoda|expedia|marriott|hilton|hyatt|kayak|buchen|réserver|reservar)\b/iu.test(text) &&
      edition && ['en','de','fr','es','it','pt','sv','ja','zh','vi','uk','ru'].includes(edition)) {
    return {host: edition + '.wikivoyage.org', tool: 'search_articles', setting: resort ? 'family resort inspiration' : 'hotel spa inspiration',
      guideOnly: true, supplemental: false};
  }
  const areaName = area?.places?.[0]?.name;
  if (request.selection === 'explicit') return;
  const setting = settings.find(rule =>
    (!rule.kinds || rule.kinds.includes(request.resultKind ?? '')) &&
    (rule.areaSearch === 'research' ? area != null :
      rule.areaSearch ? area != null && request.resultKind === 'product' &&
      (request.selection == null || request.selection === 'all' || request.selection === 'best')
      : area == null || (rule.genericAdviceWords && slots?.length === 1 &&
        ['product_type', 'category', 'product'].includes(slots[0]?.name) &&
        typeof slots[0].value === 'string' && rule.genericProduct?.test(slots[0].value.trim()) &&
        edition && Object.prototype.hasOwnProperty.call(rule.genericAdviceWords, edition) &&
        text.split(/[\s,?？.]+/u).every(word => !word || rule.genericAdviceWords?.[edition]?.test(word)))) &&
    (!rule.researchMarkets || (rule.researchMarkets.includes(country?.toUpperCase() ?? '') &&
      request.resultKind === 'generic' && Array.isArray(request.slots) &&
      (request.selection === 'all' || ((rule.areaSearch === 'research' || rule.selections?.includes('single')) && request.selection === 'single')))) &&
    (!rule.market || (rule.market === country?.toUpperCase() && (rule.kinds || request.resultKind === 'product') &&
      (request.selection == null || request.selection === 'all' || (rule.allowBest && request.selection === 'best')))) &&
    (!rule.language || rule.language === request.language) &&
    (when == null || (typeof when === 'object' && 'text' in when &&
      typeof when.text === 'string' && rule.freshness?.test(when.text))) &&
    (request.intent ? rule.intents.includes(request.intent) : rule.allowMissingIntent) &&
    rule.labels.every(group => group.some(label => request.labels.includes(label))) &&
    (!rule.concept || vocabulary[rule.concept].some(term => term.test(text))) &&
    (!rule.qualifier || vocabulary[rule.qualifier].some(term => term.test(text))) &&
    (!rule.selections || (typeof request.selection === 'string' && rule.selections.includes(request.selection))) &&
    (!rule.terms || !/[^\s?,.-]/u.test(
      (rule.areaSearch && typeof areaName === 'string' ? text.replace(areaName, '') : text).replace(rule.terms, ''))) &&
    !rule.exclude?.test(text) &&
    (!rule.substance || (Array.isArray(request.slots) &&
      ['generic', 'article'].includes(request.resultKind ?? '') &&
      request.slots.every(slot => slot?.name === 'substance' && typeof slot.value === 'string' &&
        rule.substance?.test(slot.value.trim())))) &&
    (!rule.allowedSlots || request.slots == null || (Array.isArray(request.slots) &&
      request.slots.every(slot => rule.allowedSlots?.includes(slot?.name) ||
        (slot?.name === 'service' && typeof slot.value === 'string' &&
          rule.genericService?.test(slot.value.trim())) ||
        (slot?.name === 'product' && typeof slot.value === 'string' &&
          rule.genericProduct?.test(slot.value.trim())))))
  );
  if (setting) return {...sources[setting.source], setting: setting.name, ...(setting.incompatibleTool && {incompatibleTool: setting.incompatibleTool}), ...(setting.guideOnly && {guideOnly: true}), supplemental: setting.supplemental};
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
  // A current-location hint can accompany mode-only advice. Keep the
  // location and all local tools while filtering the mixed-language feed.
  const area = request.where as {kind?: string; places?: unknown[]} | null;
  const modeAdvice = area?.kind === 'current' && Array.isArray(area.places) &&
    area.places.length === 0 && request.labels.includes('travel') &&
    Array.isArray(request.slots) && request.slots.some(slot =>
      ['travel_mode', 'transport_mode', 'transport'].includes(slot?.name) &&
      typeof slot.value === 'string' && slot.value.trim());
  if (!language || language === 'th' ||
      (!modeAdvice && (request.location_needed !== false || request.where)) ||
      request.resultKind !== 'article' ||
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

// Supplement instructions with background only for informational requests.
export function backgroundGuideEdition(request: DiscoveryRequest) {
  const language = request.language?.toLowerCase().split('-')[0];
  if (!language || !['en','de','fr','es','it','pt','sv','ja','ko','zh','th','vi','uk','ru'].includes(language) ||
      request.location_needed !== false || request.where || request.when ||
      !Array.isArray(request.slots)) return;
  // Auction catalogs usually describe current lots. Historical record sales
  // also need reference sources, while preserving any named auction house.
  if (request.labels.includes('rankings') &&
      request.labels.some(label => ['comics', 'collectibles', 'auctions'].includes(label)) &&
      request.slots.every(slot => ['item', 'sort', 'category'].includes(slot?.name))) {
    const text = request.requestText ?? '';
    const subject = /comic|cómic|bandes? dessinées?|fumett|gibis?|serietidning|コミック|만화|漫畫|漫画|การ์ตูน|truyện tranh|комікс|комикс/iu;
    const historical = /ever sold|all.time|jemals|jamais|jamás|mai vendut|já vendid|någonsin|これまで|歴代|역대|史上|ตลอดกาล|từng được bán|коли-небудь|когда-либо/iu;
    const value = /valuable|expensive|highest.price|record price|wertvoll|teuerst|chères?|valiosos?|preziosi|värdefull|高く|最高額|비싸|최고가|最高|值钱|ราคาสูงสุด|đắt giá|цінніші|дорогие/iu;
    if (subject.test(text) && historical.test(text) && value.test(text) &&
        !/https?:|www\.|\p{N}|\p{Sc}|@|ebay|amazon|catawiki|\b(?:buy|bid|reserve|near|today)\b/iu.test(text))
      return language + '.wikipedia.org';
  }
  if (request.intent === 'nightclub_guest_list' &&
      (request.selection === 'single' || (request.selection === 'all' &&
        request.resultKind === 'article' && request.labels.includes('nightlife'))) &&
      ['article', 'generic'].includes(request.resultKind ?? '') &&
      request.labels.includes('events') && request.slots.every(slot => slot?.name === 'venue_type')) {
    const question = request.requestText?.trim() ?? '';
    // Background only for general admission advice, never a reservation.
    if (/^¿?(?:how|wie|comment|cómo|come|como|hur|cách|làm sao|як|как)\s|方法|방법|如何|怎样|怎麼|^วิธี/iu.test(question) &&
        /guest ?list|gästeliste|liste d.invités|lista (?:de (?:invitados|convidados)|in (?:una )?(?:discoteca|club))|gästlist|ゲストリスト|게스트리스트|賓客名單|嘉宾名单|รายชื่อแขก|danh sách khách mời|гостьовий список|гостевой список/iu.test(question) &&
        !/https?:|www\.|\p{N}|@|\b(?:tonight|today|tomorrow|book|reserve|tickets|eventbrite|wikipedia)\b/iu.test(question))
      return language + '.wikipedia.org';
  }
  if (request.resultKind !== 'article') return;
  // Supplement general explanations only. Keep applications and specific
  // eligibility, fee and provider lookups on their dedicated routes.
  const advice = request.requestText?.trim() ?? '';
  if (advice && !/https?:|www\.|\p{N}|\p{Sc}|@|\.gov|wikipedia|appointment|status|submit|download|official|book|fee|apply|formulario|予約|申請書|예약|신청서|预约|預約/iu.test(advice)) {
    if (request.intent === 'passport_renewal' && request.selection === 'single' &&
        request.labels.includes('passports') &&
        request.slots.every(slot => ['document', 'speed'].includes(slot?.name)) &&
        /^(?:how|wie|comment|cómo|come|como|hur|cách|як|как)\s|方法|방법|^如何|^วิธี|^reisepass\s/iu.test(advice) &&
        /renew|verlänger|renouvel|renov|rinnov|förny|更新|갱신|換發|换发|ต่ออายุ|gia hạn|понов|обнов/iu.test(advice))
      return language + '.wikipedia.org';
    if (request.intent === 'loan_alternatives' && request.selection === 'all' &&
        request.labels.includes('loans') && request.slots.every(slot => slot?.name === 'loan_type') &&
        /avoid|meid|éviter|evitar|evitare|undvik|避け|피하|避開|避开|หลีกเลี่ยง|tránh|уникну|не попасть/iu.test(advice) &&
        /predatory|loan sharks?|unseriös|abusif|abusivo|predatori|predatóri|ockrar|悪質|불법|高利貸|高利贷|นอกระบบ|cắt cổ|хижих|недобросовест/iu.test(advice))
      return language + '.wikipedia.org';
  }
  // Background on emergency passports abroad, never a consular transaction.
  if (['passport_reissue', 'passport_replacement'].includes(request.intent ?? '') &&
      request.selection === 'single' && request.labels.some(l => ['passports', 'passport-services'].includes(l)) &&
      request.slots.every(slot => ['document', 'situation'].includes(slot?.name))) {
    const question = request.requestText ?? '';
    if (/lost|losing|verlor|perdu|perdid|smarrit|borttapp|tappat|紛失|なくし|분실|잃어|遺失|遗失|丢失|ทำหาย|mất|втрачен|загуб|утерян|потер/iu.test(question) &&
        /abroad|overseas|ausland|étranger|extranjero|estero|exterior|utomlands|海外|해외|ต่างประเทศ|nước ngoài|за кордоном|за границей/iu.test(question) &&
        !/https?:|www\.|\p{N}|@|\.gov|wikipedia|appointment|status|submit|download|official|book|fee|formulario|予約|申請書|예약|신청서|预约|預約/iu.test(question))
      return language + '.wikipedia.org';
    return;
  }
  if (['pension_claim', 'pension_claim_procedure', 'pension_benefit_application'].includes(request.intent ?? '')) {
    const question = request.requestText ?? '';
    if (request.selection === 'single' && request.labels.includes('government-services') &&
        request.slots.every(slot => slot?.name === 'benefit') &&
        /state pension|gesetzliche rente|pension de retraite|pensión estatal|pensione statale|aposentadoria|statlig pension|公的年金|국민연금|國民年金|退休金|บำนาญ|lương hưu|державну пенсію|государственную пенсию/iu.test(question) &&
        !/https?:|www\.|\p{N}|\b(?:login|submit|status|download|official|gov|wikipedia)\b/iu.test(question))
      return language + '.wikipedia.org';
    return;
  }
  if (request.intent !== 'warranty_claim' || request.slots.some(slot =>
        !['product', 'issue', 'product_type', 'problem'].includes(slot?.name))) return;
  const text = request.requestText?.trim() ?? '';
  if (/https?:|\b(?:amazon|ebay|walmart|apple|samsung|sony)\b/iu.test(text)) return;
  if (/^(?:how (?:to|do I|can I)|wie|comment|cómo|come|como|hur|cách|як|как)\s|方法|방법|如何|怎样|怎麼|^วิธี/iu.test(text))
    return language + '.wikipedia.org';
}

// Eventbrite searches one place at a time. Worldwide festival inspiration
// can use a travel guide without introducing a mandatory city.
export function worldwideFestivalGuides(r: DiscoveryRequest): boolean {
  return ['festival_search', 'event_search', 'festival_discovery'].includes(r.intent ?? '') &&
    r.resultKind === 'generic' && r.selection === 'all' && r.location_needed === false &&
    r.where == null && r.when == null && r.labels.includes('festivals') &&
    r.labels.some(label => ['travel-guides', 'destinations', 'tourism'].includes(label)) &&
    !r.labels.some(label => /ticket|booking|price|deal|calendar|eventbrite/.test(label)) &&
    Array.isArray(r.slots) && r.slots.every(slot => slot?.name === 'event_type') &&
    !/event[\s.-]*brite/i.test([r.requestText, r.query].join(' '));
}

// Transient zone quotes require a time window and do not list storage facilities.
export function storageDirectory(request: DiscoveryRequest) {
  if (request.resultKind !== 'place' || request.selection !== 'all' || request.when != null ||
      !['car_storage', 'vehicle_storage'].includes(request.intent ?? '') ||
      (request.where != null && (request.where as {kind?: string}).kind !== 'current') ||
      (request.slots != null && (!Array.isArray(request.slots) ||
        request.slots.some(slot => slot?.name !== 'storage_duration'))) ||
      /park\s*mobile|https?:/iu.test(request.requestText ?? '')) return;
  return {replace: 'app.parkmobile.io', host: 'photon.komoot.io', tool: 'search_places_near'};
}

// An amenity is a constraint on the requested place, not a separate service.
export function nearbyPerformerDirectory(r: DiscoveryRequest) {
  return ['performer_search', 'entertainer_search'].includes(r.intent ?? '') &&
    r.selection === 'all' && r.location_needed && r.when == null &&
    (r.where as {kind?: string} | null)?.kind === 'current' &&
    r.labels.includes('business-directory') &&
    r.labels.some(label => ['performers', 'entertainers'].includes(label)) &&
    Array.isArray(r.slots) && r.slots.every(slot => ['event_type', 'service'].includes(slot?.name));
}

export function nearbyAmenityDirectory(r: DiscoveryRequest) {
  if (r.resultKind === 'place' && r.selection === 'all' && r.when == null &&
      r.location_needed && (r.where as {kind?: string} | null)?.kind === 'current' &&
      r.labels.includes('business-directory') && r.labels.includes('maps') &&
      /^(place|coworking|venue)_search$/.test(r.intent ?? '') &&
      Array.isArray(r.slots) && r.slots.length === 1 && r.slots[0]?.name === 'amenity') {
    return {host: 'photon.komoot.io', tool: 'search_places_near'};
  }
}

// Token and exchange-rate alerts cannot monitor airfares. A fare lookup
// can supply the price, but Prepare must still check alert support.
export function fareLookupReplacement(request: DiscoveryRequest) {
  if (!request.labels.some(label => /^(?:flights(?:-[a-z]+)?|flight-booking|airfare)$/.test(label)) ||
      !request.labels.some(label => ['alerts', 'fare-alerts', 'price-alerts'].includes(label)) ||
      request.labels.some(label => /crypto|currency|forex/.test(label)) ||
      /clanker|\bxe\b/i.test([request.requestText, request.query].join(' '))) return;
  return {
    calendar: {host: 'flightconnections.com', tool: 'get_price_calendar'},
    unrelated: ['www.clanker.world', 'www.xe.com'],
    lookup: ['search_low_price_flights', 'search_flight_fares', 'search_lowest_price_flight_deals'],
  };
}

// Support chat history cannot locate nearby service providers.
export function localServiceDirectory(r: DiscoveryRequest) {
  return r.location_needed && r.selection === 'all' && r.when == null &&
    (r.where as {kind?: string} | null)?.kind === 'current' &&
    ['place', 'generic'].includes(r.resultKind ?? '') && r.labels.includes('local-services') &&
    Array.isArray(r.slots) && r.slots.every(s => s?.name === 'service') &&
    !/chat|support|https?:/i.test([r.intent, r.requestText, r.query].join(' '));
}

// Journey alternates can add mandatory endpoints to a local agency lookup.
export function localTransitRequirements(request: DiscoveryRequest) {
  const where = request.where as {kind?: string; places?: unknown[]} | undefined;
  if (!request.location_needed || where?.kind !== 'current' || where.places?.length ||
      !request.labels.includes('transit') || !Array.isArray(request.slots) ||
      !request.requestText ||
      /rome\s*2\s*rio|omio|https?:|www\./iu.test(request.requestText)) return;
  if (request.intent === 'bus_schedule' && request.selection === 'all' &&
      request.when == null && !request.who && request.labels.includes('transit-schedules') &&
      request.slots.every(slot => request.labels.includes('stops') && slot?.name === 'transport_type')) {
    return ['find_local_transit', 'find_transit_stops', 'list_transit_routes', 'get_transit_departures'];
  }
  if (!request.slots.length) return;
  if (request.intent === 'transit_fare_search' && request.selection === 'single' &&
      request.when == null && request.labels.includes('fares') &&
      request.slots.every(s => s?.name === 'ticket_type')) {
    return ['find_local_transit', 'find_transit_agencies', 'get_transit_fares'];
  }
  if (request.intent === 'transit_search' && request.selection === 'all' &&
      request.labels.includes('transit-schedules') && request.labels.includes('stops') &&
      request.slots.every(s => s?.name === 'bus_type')) {
    return ['find_local_transit', 'find_transit_stops', 'list_transit_routes', 'get_transit_departures'];
  }
}

// Scheduled community activities can be tagged as local services even
// when Intent omits the events label. Keep age and date filters for Prepare.
export function communityListings(r: DiscoveryRequest) {
  const has = (label: string) => r.labels.includes(label);
  // Public open houses have a viewing window. Private appointments need a booking tool.
  if (r.selection === 'all' && !r.who && r.location_needed === true &&
      r.where && typeof r.where === 'object' && 'kind' in r.where && r.where.kind === 'current' &&
      r.when && typeof r.when === 'object' && 'start' in r.when && r.when.start &&
      Array.isArray(r.slots) && !r.slots.length && has('real-estate') && !has('booking') &&
      ((has('events') && ['open_house_search', 'open_house_viewing'].includes(r.intent ?? '')) ||
       (r.intent === 'property_viewing' && /^open house( viewing)?$/i.test(r.query ?? '')))) return true;
  // Local meetings and estate sales may have no fixed date yet.
  if (r.selection === 'all' && !r.who && !r.when && r.location_needed === false &&
      r.where && typeof r.where === 'object' && 'kind' in r.where &&
      r.where.kind === 'place' && 'places' in r.where && Array.isArray(r.where.places) &&
      r.where.places.length === 1 && r.where.places[0]?.name && Array.isArray(r.slots)) {
    if (has('marketplace') && (has('auctions') || has('events')) &&
        !has('market-data') && !has('pricing') && !r.slots.length && r.resultKind === 'place' &&
        ['property_auction_search', 'real_estate_auction_search'].includes(r.intent ?? '')) return true;
    if (has('community') && (has('events') || has('health')) &&
        ['support_group_search', 'community_meeting_search'].includes(r.intent ?? '') &&
        r.slots.every(s => ['topic', 'format'].includes(s?.name) && s.value)) return true;
    if (has('marketplace') && !has('market-data') && !has('pricing') &&
        ((r.intent === 'estate_clearance_auction' && !r.slots.length) ||
         (r.intent === 'auction_search' && has('auctions') && r.slots.length === 1 &&
          ['sale_type', 'asset_type'].includes(r.slots[0]?.name) && r.slots[0].value))) return true;
  }
  // Scheduled public auctions can be listed as events. Inventory and
  // historical sale prices need different operations.
  if (r.intent === 'auction_search' && r.selection === 'all' && !r.who &&
      r.location_needed === false && r.when && r.where && typeof r.where === 'object' &&
      'kind' in r.where && r.where.kind === 'place' && 'places' in r.where &&
      Array.isArray(r.where.places) && r.where.places.length === 1 &&
      r.where.places[0]?.name && has('marketplace') &&
      (has('events') || (has('auctions') && has('collectibles'))) &&
      !has('market-data') && Array.isArray(r.slots) && r.slots.length === 1 &&
      ['category', 'item'].includes(r.slots[0]?.name) && r.slots[0].value) return true;
  if (r.intent === 'league_search' && r.where && !r.when &&
      has('sports') && has('community') && has('local-services') &&
      !has('sports-schedules') && !has('tickets') && r.selection === 'all' &&
      Array.isArray(r.slots) && r.slots.some(s => s?.name === 'age_group' && s.value) &&
      r.slots.every(s => ['age_group', 'sport'].includes(s?.name))) return true;
  return (r.intent === 'summer_camp_search' || r.intent === 'camp_search') &&
    (r.resultKind === 'place' || r.resultKind === 'generic') &&
    has('children-activities') && has('summer-camps') &&
    (has('events') || has('booking')) && Boolean(r.where || r.when);
}

// Pair venue search with a guide that can describe the collections on display.
export function museumCollectionGuide(r: DiscoveryRequest) {
  if (r.intent !== 'museum_search' || r.resultKind !== 'place' ||
      r.selection !== 'all' || r.location_needed !== false || r.where != null ||
      r.when != null || !r.labels.includes('museums') ||
      !Array.isArray(r.slots) || !r.slots.length ||
      !r.slots.every(s => ['museum_type', 'collection', 'exhibits', 'exhibit_type',
        'topic', 'subject'].includes(s?.name) && typeof s.value === 'string' && s.value.trim()) ||
      !r.slots.some(s => ['collection', 'exhibits', 'exhibit_type', 'subject'].includes(s.name)) ||
      /https?:|www\./i.test(r.requestText ?? '')) return;
  const edition = r.language?.toLowerCase().split('-')[0];
  if (edition && /^(en|de|es|fr|it|pt|sv|ja|zh|vi|uk|ru)$/.test(edition)) {
    return {host: edition + '.wikivoyage.org', tool: 'search_articles'};
  }
}

// Instructions for making a reservation need a guide. Preserve the original
// query, constraints and named providers for the guide search.
const bookingInstructions = /^(?:how (?:to|do i|can i) (?:book|reserve|schedule)|wie (?:buche|bestelle|reserviere) ich|comment réserver|cómo reservar|come prenotare|como (?:reservar|agendar)|hur bokar (?:man|jag)|cách đặt|як (?:забронювати|замовити)|как (?:заранее )?(?:забронировать|заказать))\s|^(?:如何(?:提前)?(?:預約|预约|预订|預訂)|วิธีจอง)|(?:予約(?:する)?方法|예약(?:하는)? 방법)[?？]?$/iu;

// A generic gym category adds no account or provider scope.
const gymCategory = /^(?:gym|fitness club|fitnessstudio|salle de sport|gimnasio|academia|palestra|ジム|헬스장|健身房|ฟิตเนส|phòng gym|спортзал)$/iu;
const subscriptionInstructions = /^(?:how (?:to|do i|can i) (?:cancel|pause)|wie (?:kündige|pausiere)|comment (?:résilier|suspendre)|cómo (?:cancelar|pausar|dar(?:me|se) de baja)|come (?:annullare|sospendere|disdire)|como (?:cancelar|pausar)|hur (?:avslutar|pausar)|cách (?:hủy|tạm dừng)|як (?:скасувати|призупинити)|как (?:отменить|приостановить))\s|^(?:如何(?:取消|暫停|暂停)|วิธี(?:ยกเลิก|พัก))|(?:キャンセル|一時停止|解約)(?:する|하는)? ?方法[?？]?$|(?:취소|일시정지|해지)(?:하는)? 방법[?？]?$/iu;

// A default GPS hint can accompany a general question. Match only a
// selection method and an unqualified caregiver, leaving local requests intact.
const caregiverMethods = [
  /^(?:how (?:to|can i|do i) (?:find|choose|vet) (?:a )?(?:reliable|trustworthy) (?:babysitter|nanny)|wie (?:finde|wähle) ich eine[n]? zuverlässige[n]? (?:babysitter|nanny))$/iu,
  /^(?:comment (?:trouver|choisir) une? baby-?sitter fiable|cómo (?:encontrar|elegir) una niñera (?:confiable|fiable)|come (?:trovare|scegliere) una babysitter affidabile|como (?:encontrar|escolher) uma babá confiável|hur hittar (?:man|jag) en pålitlig barnvakt)$/iu,
  /^(?:信頼できるベビーシッターの(?:探し|選び)方|믿을 수 있는 베이비시터 (?:찾는|고르는) 방법|(?:如何|怎麼|怎么)(?:找到?|挑選|挑选|選擇|选择)(?:可靠|可信賴|可信赖)的(?:保母|保姆|育兒嫂|育儿嫂))$/u,
  /^(?:วิธี(?:หา|เลือก)พี่เลี้ยงเด็กที่ไว้ใจได้|cách (?:tìm|chọn) người trông trẻ đáng tin cậy|як (?:знайти|вибрати) надійну няню|как (?:найти|выбрать) над[её]жную няню)$/iu,
];

// Cross-service postal address advice has no single account to edit.
const addressMethod = /^(?:how (?:to|can i|do i)|wie (?:ändere|aktualisiere)|comment |cómo |come |como |hur |วิธี|cách |як |как |如何|怎麼|怎么)|(?:方法|やり方|방법)[?？]?$/iu;
const acrossServices = /(?:all (?:my )?(?:services|providers)|allen (?:diensten|anbietern)|tous (?:mes|les) services|todos (?:mis|los) servicios|tutti i servizi|todos os serviços|alla tjänster|すべてのサービス|全サービス|모든 서비스|所有服[務务]|ทุกบริการ|tất cả (?:các )?dịch vụ|всіх сервісах|всех сервисах)/iu;
const postalAddress = /(?:\baddress\b|adresse|domicilio|dirección|indirizzo|endereço|adress|住所|주소|地址|ที่อยู่|địa chỉ|адрес)/iu;
const electronicAddress = /e-?mail|correo|courriel|메일|メール|郵件|邮件|信箱|邮箱|อีเมล|почт|пошт|thư điện tử/iu;

const refundMethod = /^(?:how (?:to|do i|can i)|wie (?:kann|prüfe|überprüfe) ich|comment |cómo |come |como |hur |如何|怎[麼么]|วิธี|cách |làm thế nào|як |как )|(?:確認(?:する)?|調べる)方法|확인\s*방법/iu;
const renewalMethod = /\b(?:how (?:to|can i|do i) renew|wie (?:man|kann ich)|comment renouveler|cómo renovar|come rinnovare|como renovar|hur man förnyar)|更新方法|연장\s*방법|怎[麼么]續借|怎么续借|วิธีต่ออายุ|cách gia hạn|як продовжити|как продлить/iu;

const ticketMethod = /^(?:how (?:to|do i|can i) (?:get|find|buy)|wie (?:komme ich an|bekomme ich|finde ich)|comment (?:avoir|obtenir|trouver)|cómo (?:conseguir|obtener|comprar)|come (?:ottenere|trovare)|como (?:conseguir|obter)|hur får (?:man|jag)|cách mua|як отримати|как получить)\s|^如何|^วิธีซื้อ|(?:入れる方法|買う方法|구하는 방법|사는 방법)[?？]?$/iu;
const ticketSavings = /discount|half.price|vergünstigt|ermäßigt|réduit|réduction|descuento|scontat|desconto|rabatt|割引|할인|折扣|ลดราคา|giảm giá|знижен|знижк|скидк/iu;

// A recommendation for a comparison site has no pickup or return dates.
// Require a platform preference as well as the rental and discount labels.
const platformPreference = /\b(?:best|recommended|top) (?:web)?sites?\b|\b(?:beste seite|meilleur site|mejor sitio|miglior sito|melhor site|bästa sajten|trang web tốt nhất)\b|最佳网[站頁]|最佳網站|เว็บไซต์ที่ดีที่สุด|(?:найкращий|лучший) сайт|(?:いい|おすすめの)サイト|좋은 사이트/iu;
function rentalSiteAdvice(request: DiscoveryRequest, text: string) {
  return ['car_rental', 'car_rental_search', 'car_rental_deals'].includes(request.intent ?? '') &&
    request.labels.includes('car-rental') && request.labels.includes('deals') &&
    request.location_needed === false && request.where == null && request.when == null &&
    request.who == null && Array.isArray(request.slots) &&
    request.slots.every(slot => slot?.name === 'deal_type') &&
    platformPreference.test(text) &&
    !/https?:|www\.|\p{L}\.\p{L}|\p{N}|\p{Sc}|\b(?:book|reserve|today|tomorrow|near|airport|pickup|kayak|hertz|avis|qeeq|expedia|enterprise)\b/iu.test(text);
}

// agentIntentSchema accepts six labels. Reserve space for the guide
// capabilities while retaining the highest-priority topic labels.
function guideLabels(topics: readonly string[], ...guides: string[]) {
  const labels = [...new Set([...topics, ...guides])];
  if (labels.length <= 6) return labels;
  return [...labels.filter(label => !guides.includes(label)).slice(0, 6 - guides.length), ...guides];
}

export function omitTransitHints(hosts: string[], request: DiscoveryRequest) {
  if (request.intent !== 'tee_time_search' || request.selection !== 'all' ||
      !request.labels.includes('golf-course-booking') || !request.requestText ||
      /moovit|citymapper/iu.test(request.requestText)) return hosts;
  return hosts.filter(host => !['moovitapp.com', 'citymapper.com'].includes(host));
}

// A selection guide has no proposed name to send to a registrar.
export function namingGuideRequest(r: Pick<DiscoveryRequest, "labels" | "where" | "when" | "who" | "location_needed" | "slots"> & {intent?: string | null}, text: string) {
  if (!['name_availability', 'name_availability_check', 'naming_guide'].includes(r.intent ?? '') ||
      !r.labels.includes('domain-registration') || r.where || r.when || r.who || r.location_needed ||
      (r.slots != null && (!Array.isArray(r.slots) || r.slots.length)) ||
      /(?:^|\s)'|[.“”"«»:@/]|\d|\b(?:via|using|on|today|godaddy|namecheap)\b/iu.test(text.trim().replace(/\.$/, ''))) return false;
  const question = /^(?:how\b|wie\b|firmennamen\b|comment\b|c[oó]mo\b|come\b|hur\b|วิธี|cách\s|як\s|как\s)|方法|방법|如何|怎样|怎樣/iu;
  const choose = /pick|choos|select|wähl|choisir|elegir|escoger|scegli|escolh|välj|決め|選び|정하|고르|取名|取公司|挑选|選擇|选择|ตั้งชื่อ|chọn|выбра|подобра|вибра|обра/iu;
  const name = /namen?|nom\b|nombre|nome|namn|事業名|社名|상호|이름|名[称稱字]?|ชื่อ|tên|назван|назв[уа]/iu;
  return question.test(text.trim()) && choose.test(text) && name.test(text);
}

export function instructionIntent<T extends Pick<DiscoveryRequest, 'intent' | 'labels' | 'location_needed' | 'where'>>(input: T, text: string): T {
  // An intent reply without labels has nothing for these rules to read.
  if (!Array.isArray(input.labels)) return input;
  const area = input.where as {kind?: string; places?: unknown[]} | null;
  const details = input as DiscoveryRequest;
  if (input.location_needed === false && details.resultKind === 'generic' &&
      Array.isArray(details.slots) && namingGuideRequest(details, text)) {
    return {...input, intent: 'naming_guide', what: text, resultKind: 'article',
      labels: [...new Set([...input.labels, 'articles', 'knowledge-base'])]};
  }
  // Paper sketchbooks share a search term with drawing software. Use the
  // product slot so a sketchbook mentioned only as a use case cannot qualify.
  const paperPad = /^(?:sketch ?(?:books?|pads?)|skizzenb(?:uch|ücher)|carnets? de (?:croquis|dessin)|cuadernos? de dibujo|blocco da disegno|caderno de desenho|skissblock|スケッチブック|스케치북|素描本|速寫本|速写本|สมุดสเก็ตช์|sổ vẽ|скетчбук[иі]?)$/iu;
  if (['product_search', 'product_review', 'product_comparison'].includes(input.intent ?? '') &&
      details.resultKind === 'product' && details.selection === 'best' &&
      input.location_needed === false && !area && !details.when && !details.who &&
      input.labels.includes('product-catalog') && input.labels.includes('shopping') &&
      !input.labels.some(label => ['software', 'apps', 'office-supplies'].includes(label)) &&
      !/https?:|www\.|autodesk|digital|ipad|android/iu.test(text) &&
      Array.isArray(details.slots) && details.slots.some(slot =>
        ['product', 'product_type', 'producto'].includes(slot?.name) &&
        typeof slot.value === 'string' && paperPad.test(slot.value.trim())) &&
      details.slots.every(slot => ['product', 'product_type', 'producto', 'use', 'use_case', 'medium', 'technique', 'técnica'].includes(slot?.name))) {
    return {...input, labels: ['office-supplies', ...input.labels].slice(0, 6)};
  }
  // A category-only recall question needs instructions, not a barcode lookup.
  if (input.intent === 'product_recall_check' && details.resultKind === 'product' &&
      !area && !details.when && !details.who && !details.how &&
      ['single', 'all'].includes(String(details.selection ?? '')) &&
      Array.isArray(details.slots) && details.slots.length === 1 &&
      discoverySetting({...details, requestText: text})) {
    const edition = details.language?.toLowerCase().split('-')[0];
    const rule = discoverySettings.find(r => r.intents.includes(input.intent!) && r.genericAdviceWords);
    const words = edition && rule?.genericAdviceWords?.[edition];
    if (words && rule?.genericProduct?.test(details.slots[0]?.value ?? '') &&
        text.trim().split(/[\s,?？.]+/u).every(word => !word || words.test(word))) {
      return {...input, resultKind: 'article', query: text, what: text,
        labels: guideLabels(['government-services', 'consumer-safety', 'opendata'],
          'articles', 'knowledge-base', 'help-center')};
    }
  }
  // Household spending is a statistic. Keep individual items, shopping
  // lists and dated or local price checks on their existing routes.
  if (input.location_needed === false && !area && !details.when && !details.how &&
      ['grocery_cost_estimate', 'cost_of_living', 'cost_of_living_search'].includes(input.intent ?? '') &&
      details.resultKind === 'generic' && (details.who as {kind?: string} | null)?.kind === 'party' &&
      Array.isArray(details.slots) && !details.slots.length &&
      input.labels.includes('grocery-prices') && input.labels.includes('cost-of-living') &&
      !input.labels.some(label => ['delivery', 'shopping', 'grocery-shopping', 'deals'].includes(label)) &&
      !/https?:|www\.|@|\p{Sc}/iu.test(text)) {
    return {...input, labels: guideLabels(['statistics', 'cost-of-living', 'consumer-prices',
      'grocery-prices', 'regional-price-data', 'opendata'])};
  }
  // Bare "extensions" also matches software. A second product can
  // disambiguate the category without changing a price comparison into a booking.
  if (input.location_needed === false && !area && !details.when && !details.who && !details.how &&
      ['price_comparison', 'product_search'].includes(input.intent ?? '') &&
      details.resultKind === 'product' && details.selection === 'all' &&
      input.labels.includes('pricing') && input.labels.includes('product-catalog') &&
      !input.labels.some(label => ['booking', 'availability', 'appointments'].includes(label)) &&
      !/https?:|www\.|@|[\p{N}\p{Sc}]/iu.test(text) &&
      Array.isArray(details.slots) && details.slots.length === 2 &&
      details.slots.every(slot => ['product', 'comparison'].includes(slot?.name) && typeof slot.value === 'string')) {
    const products = details.slots.map(slot => String(slot.value).trim());
    if (products.some(value => /^(?:wigs?|perücken?|perruques?|pelucas?|parrucc(?:a|he)|perucas?|peruk(?:er)?|ウィッグ|가발|假[髮发]|วิกผม|tóc giả|перук(?:и|ами|а)|парик(?:и|ов)?)$/iu.test(value)) &&
        products.some(value => /^(?:(?:hair )?extensions?(?: de cheveux)?|extensiones de (?:pelo|cabello)|alongamento de cabelo|hårförlängning|ヘアエクステ(?:ンション)?|헤어\s*익스텐션|接[髮发]|ต่อ(?:เติม)?ผม|nối tóc|нарощування волосся|наращивани[ея] волос)$/iu.test(value))) {
      return {...input, labels: guideLabels(['beauty', 'pricing', 'price-comparison', ...input.labels])};
    }
  }
  // A golf start slot can be misclassified as a transit departure.
  // Require both sports context and a generic course, never a named destination.
  if (input.intent === 'departure_times' && input.labels.includes('sports') &&
      input.location_needed && area?.kind === 'current' && !area.places?.length &&
      details.selection === 'all' && details.when && !details.who && !details.how &&
      Array.isArray(details.slots) && details.slots.length === 1 &&
      details.slots[0]?.name === 'destination' &&
      /^(?:golf(?: course|platz)?|campo d(?:a|e) golf[e]?|ゴルフ場?|골프장|高[尔爾]夫球[场場]|สนามกอล์ฟ|sân golf|поле для гольф[ау])$/iu.test(details.slots[0].value) &&
      /golf|ゴルフ|골프|高[尔爾]夫|กอล์ฟ|гольф/iu.test(text) &&
      /tee times?|startzeiten|départs? au golf|salida en el campo|partenz[ae] (?:al|sul) campo|horários livres|starttider|スタート時間|티타임|[开開]球[时時]段|ทีออฟ|phát bóng|стартові часи|время стартов/iu.test(text) &&
      !/https?:|www\.|\b(?:bus|train|metro|transit|shuttle|tram|autobus|treno|taxi|pullman|navetta|fermata|zug|bahn|tren|ônibus|buss|tåg|autocar|from|verso)\b|バス|電車|버스|기차|公交|巴士|地[铁鐵]|รถบัส|รถไฟ|xe buýt|автобус|поїзд|поезд/iu.test(text)) {
    return {...input, intent: 'tee_time_search', what: text, query: text, slots: [],
      labels: ['golf-course-booking', 'golf', 'golf-courses', 'sports', 'reservations']};
  }
  // A dated activity forecast needs a forecast point even without a named destination.
  if (input.intent === 'weather_forecast' && input.location_needed === false &&
      !area && details.when && details.resultKind === 'generic' &&
      input.labels.includes('weather-forecast') && Array.isArray(details.slots) &&
      details.slots.length === 1 && details.slots[0]?.name === 'activity') {
    return {...input, location_needed: true};
  }
  // Seller fees are published policies. Event inventories require a show or date.
  if (['ticket_fee_comparison', 'compare_ticket_fees'].includes(input.intent ?? '') &&
      input.location_needed === false && !area && !details.when && !details.who &&
      Array.isArray(details.slots) && (!details.slots.length ||
        (input.labels.includes('fees') && details.slots.length === 1 &&
          details.slots[0]?.name === 'comparison_criteria')) &&
      (details.selection === 'best' || details.selection === 'all') &&
      input.labels.includes('tickets') && input.labels.includes('price-comparison') &&
      !input.labels.some(label => ['booking', 'flights', 'transport', 'availability'].includes(label)) &&
      !/https?:|www\.|\p{L}\.\p{L}|[\p{N}\p{Sc}]|ticketmaster|eventbrite|sympla|stubhub|\b(?:buy|book|refund|today|tomorrow)\b/iu.test(text)) {
    return {...input, resultKind: 'article', query: text, what: text,
      labels: guideLabels(['tickets', 'pricing', 'price-comparison'], 'help-center', 'articles')};
  }
  // Keep the requested capability ahead of broad catalog matches.
  if (!details.when && !details.who && Array.isArray(details.slots)) {
    if (input.intent === 'crime_statistics' && !input.labels.includes('statistics') && area?.kind === 'place' &&
        input.labels.includes('opendata') && input.labels.includes('government-services') &&
        details.slots.every(slot => slot?.name === 'region')) {
      return {...input, labels: guideLabels(['statistics', ...input.labels])};
    }
    if (input.intent === 'lesson_pricing' && input.location_needed && area?.kind === 'current' &&
        details.resultKind === 'product' && input.labels.includes('sports') &&
        input.labels.includes('pricing') && details.slots.some(slot => slot?.name === 'activity') &&
        details.slots.some(slot => slot?.name === 'price_unit') &&
        details.slots.every(slot => ['activity', 'price_unit'].includes(slot?.name))) {
      return {...input, labels: guideLabels(['sports-coaching', 'instructors', 'pricing', ...input.labels])};
    }
    // Registration instructions do not require an available exam session.
    if (input.intent === 'certification_registration' && details.resultKind === 'article' &&
        !area && !input.location_needed && !details.how && !details.slots.length &&
        input.labels.includes('certification-exams') && input.labels.includes('registration')) {
      return {...input, labels: guideLabels(input.labels.filter(label => label !== 'test-sessions'),
        'help-center', 'articles')};
    }
  }
  // Decoration inspiration needs editorial examples, even when the
  // materials also matched stores and ticket sellers.
  if (['decoration_ideas', 'party_decoration_ideas'].includes(input.intent ?? '') &&
      details.resultKind === 'article' && details.selection === 'all' &&
      input.location_needed === false && !area && !details.when && !details.who && !details.how &&
      input.labels.includes('shopping') && Array.isArray(details.slots) &&
      details.slots.some(slot => slot?.name === 'decoration') &&
      details.slots.every(slot => ['decoration', 'occasion'].includes(slot?.name))) {
    return {...input, labels: guideLabels(['design-inspiration', 'articles', 'blogging'],
      'recommendations', 'community', 'forums')};
  }
  // A bare season describes the climate of a terrain. A calendar interval
  // inferred from it would ask forecast tools for a particular year.
  const season = (details.when as {text?: string} | null)?.text;
  if (['climate_info', 'climate_temperature', 'climate_lookup'].includes(input.intent ?? '') &&
      input.labels.includes('climate-data') && details.resultKind === 'generic' &&
      details.selection === 'single' && input.location_needed === false && !area &&
      Array.isArray(details.slots) && details.slots.some(s => s?.name === 'terrain') &&
      details.slots.every(s => ['terrain', 'season'].includes(s?.name)) &&
      typeof season === 'string' &&
      /^(?:in summer|im sommer|en été|en verano|d[’']estate|no verão|på sommaren|夏|여름|夏天|ช่วงฤดูร้อน|vào mùa hè|влітку|летом)$/iu.test(season) &&
      text.toLowerCase().includes(season.toLowerCase()) &&
      !/https?:|www\.|\p{N}|forecast|next|this summer|próximo|este verano|previs|vorhersage|prévision|予報|예보|预报|預報|прогноз|พยากรณ์|dự báo/iu.test(text)) {
    return {...input, resultKind: 'article', what: text, when: null,
      labels: guideLabels(input.labels.filter(label => !label.includes('forecast')), 'articles', 'knowledge-base')};
  }
  // General lifestyle guidance has no financial inputs for a calculator.
  if (['retirement_planning', 'retirement_savings'].includes(input.intent ?? '') &&
      input.labels.includes('retirement-planning') && details.resultKind === 'generic' &&
      details.selection === 'single' && input.location_needed === false && !area &&
      details.when == null && details.who == null && Array.isArray(details.slots) && details.slots.length === 0 &&
      /retir|rente|retraite|jubilar|pension|aposentar|老後|은퇴|退休|เกษียณ|nghỉ hưu|пенсію|пенсию/iu.test(text) &&
      /comfort|komfort|confort|cómod|serenamente|bekvämt|ゆとり|여유|舒適|舒适|สบาย|thoải mái|комфорт/iu.test(text) &&
      /how much|wie viel|combien|cuánto|quanti|quanto|hur mycket|いくら|얼마|多少|เท่าไหร่|bao nhiêu|скільки|сколько/iu.test(text) &&
      !/https?:|www\.|\p{L}\.\p{L}|\p{N}|\p{Sc}|calculator|calculate|vanguard|fidelity|\b(?:in(?! (?:Rente|pensione)\b)|at|by|today|tomorrow|using|with)\b/iu.test(text)) {
    return {...input, intent: 'retirement_savings_guide', resultKind: 'article', query: text, what: text,
      labels: guideLabels(['retirement-planning', 'finance', 'savings'], 'articles', 'guides')};
  }
  // Published artist announcements require coverage, not ticket inventory.
  if (['event_search', 'festival_search', 'festival_discovery'].includes(input.intent ?? '') &&
      details.resultKind === 'generic' && details.selection === 'all' && !area &&
      input.location_needed === false && !details.when && !details.who &&
      input.labels.some(label => ['music', 'live-music', 'concerts', 'artists'].includes(label)) &&
      !input.labels.some(label => ['tickets', 'booking'].includes(label)) &&
      Array.isArray(details.slots) && details.slots.every(slot => ['genre', 'event_type'].includes(slot?.name)) &&
      /line[ -]?up|cartel|ラインナップ|라인업|陣容|阵容|รายชื่อศิลปิน|danh sách nghệ sĩ|склад|состав/iu.test(text) &&
      /announc|reveal|veröffentlicht|bekanntgegeben|annonc|anunci|annunci|släppt|発表|발표|公布|ประกาศ|công bố|оголош|объяв/iu.test(text) &&
      !/https?:|www\.|\p{N}|\p{Sc}|ticket|booking|billet|entrada|bigliett|ingresso|biljett|チケット|티켓|票|ตั๋ว|mua vé|квитк|билет/iu.test(text)) {
    return {...input, intent: 'lineup_announcement', resultKind: 'article', query: text, what: text,
      labels: guideLabels(['music', 'concerts', 'festivals'], 'news', 'announcements', 'articles')};
  }
  // A general trial policy question needs published terms. A local
  // workspace search still needs actual venues and available offers.
  if (['workspace_trial', 'coworking_trial_search', 'coworking_search'].includes(input.intent ?? '') &&
      input.location_needed === false && !area && details.when == null && details.who == null &&
      details.resultKind === 'place' && (details.selection === 'single' || details.selection === 'all') &&
      ((input.labels.some(label => ['workspaces', 'business-directory'].includes(label)) &&
        !input.labels.includes('booking')) ||
       (input.labels.includes('coworking') && details.selection === 'all' &&
        Array.isArray(details.slots) && details.slots.length === 1 && details.slots[0]?.name === 'offer' &&
        !/^(?:can |можно )|заброни|予約|예약|預約|预约|จอง|đặt|reserv|buchen|bokning|prenot|броню/iu.test(text))) && Array.isArray(details.slots) &&
      details.slots.some(slot => ['offer', 'amenity'].includes(slot?.name)) &&
      details.slots.every(slot => ['offer', 'amenity', 'space_type'].includes(slot?.name)) &&
      /co[- ]?working|コワーキング|코워킹|共享辦公|共享办公|โคเวิร์ก|коворк[иі]нг/iu.test(text) &&
      /trial|probetag|essai|prueba|prova|teste|provdag|体験|체험|試用|试用|ทดลอง|dùng thử|пробн/iu.test(text) &&
      /^(?:do |can |are |bieten |les |¿?los |gli |coworkings? |erbjuder |không gian |есть ли |чи )|ある[？?]?$|여부$|嗎[？?]?$|是否|ไหม[？?]?$/iu.test(text) &&
      !/https?:|www\.|\p{L}\.\p{L}|\p{N}|\p{Sc}|wework|regus|spacesworks|\b(?:book|reserve|today|nearby|near|in|at|tomorrow|signup)\b/iu.test(text)) {
    return {...input, intent: 'workspace_trial_guide', resultKind: 'article', query: text, what: text,
      labels: guideLabels(['workspaces', 'memberships'], 'articles', 'help-center')};
  }
  const parkingAppeal = ['parking_ticket_appeal', 'parking_fine_appeal'].includes(input.intent ?? '');
  const parkingPermit = ['parking_permit_application', 'disability_parking_permit'].includes(input.intent ?? '');
  // A request for instructions can inherit transactional labels from the
  // subject. Keep the original jurisdiction, applicant and subject slots.
  if (input.location_needed === false && !area && !details.when &&
      (!details.who || (details.who as {kind?: string}).kind === 'self') &&
      (details.selection === 'single' || details.selection === 'all') &&
      Array.isArray(details.slots) && (details.slots.length || parkingAppeal || parkingPermit || input.intent === 'mentor_search') &&
      !/https?:|www\.|[;；@\p{Sc}]|\p{L}\.\p{L}|\b(?:today|nearby|submit|book|appointment|track|via|using)\b/iu.test(text) &&
      !input.labels.some(label => ['booking', 'tracking', 'appointments'].includes(label))) {
    const howTo = /^(?:how\b|wie\b|comment\b|c[oó]mo\b|come\b|hur\b|วิธี|cách\s|як\s|как\s)|方法|방법|如何|怎样|怎樣/iu.test(text.trim());
    // Credit history can be the only constraint in a borrowing guide.
    if (howTo && input.intent === 'loan_search' && details.resultKind === 'generic' &&
        input.labels.includes('loans') && details.slots.length === 1 &&
        details.slots[0]?.name === 'credit_history' &&
        !input.labels.some(l => ['application', 'applications', 'calculator'].includes(l)) &&
        !/\p{N}|%|％|\b(?:compare|rates?|apply now)\b|金利|比較|申込/iu.test(text)) {
      return {...input, resultKind: 'article', query: text, what: text,
        labels: guideLabels(['loans', 'banking', ...input.labels.filter(l => l === 'credit-cards')],
          'articles', 'knowledge-base', 'help-center')};
    }
    // Asking how to find a mentor needs career guidance. Leave matching,
    // introductions and searches within a named network to their own tools.
    if (input.intent === 'mentor_search' && details.resultKind === 'generic' && !details.how &&
        input.labels.some(l => ['mentorship', 'mentoring', 'mentor-matching'].includes(l)) &&
        details.slots.every(s => s?.name === 'industry') &&
        (howTo || /見つけ方|探し方|어떻게|怎麼|怎么/iu.test(text)) &&
        /find|trouver|encontrar|trovare|hitta|найти|знайти|見つけ|探し|찾|找|หา|tìm/iu.test(text) &&
        /mentor|наставник|メンター|멘토|[导導][师師]|ที่ปรึกษา|cố vấn/iu.test(text) &&
        !/\p{N}|linkedin|adplist|isaca|asce|\b(?:on|through|at|contact|schedule|join|near|tomorrow)\b|через|сегодня|завтра|записат|связат/iu.test(text)) {
      return {...input, resultKind: 'article', query: text, what: text,
        labels: guideLabels(['careers', 'career-guidance', 'mentorship'], 'articles', 'knowledge-base', 'help-center')};
    }
    if (parkingAppeal && details.resultKind === 'article' &&
        (howTo || /怎么|怎麼/u.test(text)) && !details.how && !/\p{N}/u.test(text) &&
        details.slots.every(s => s?.name === 'document') &&
        ['parking', 'government-services', 'penalties'].every(label => input.labels.includes(label))) {
      return {...input, labels: guideLabels(input.labels.filter(label =>
        !['parking-fees', 'forms', 'customer-support'].includes(label)), 'articles', 'help-center')};
    }
    const permit = (parkingPermit || ['permit_application', 'government_service'].includes(input.intent ?? '')) &&
      input.labels.includes('government-services') && input.labels.includes('accessibility') &&
      details.resultKind === 'generic' && !details.how &&
      ((parkingPermit && !details.slots.length && !/\p{N}/u.test(text)) ||
        details.slots.some(s => ['permit', 'permit_type', 'credential'].includes(s?.name))) &&
      details.slots.every(s => ['permit', 'permit_type', 'credential', 'beneficiary'].includes(s?.name)) &&
      /parking|park(?:ausweis|ering)|stationnement|aparcamiento|parcheggio|vaga|駐車|주차|停[車车]|จอดรถ|đỗ xe|паркуван|парков/iu.test(text);
    if (permit && howTo) {
      return {...input, resultKind: 'article', query: text, what: text,
        labels: guideLabels(['government-services', 'accessibility', ...input.labels.filter(l => l.startsWith('country-'))],
          'articles', 'knowledge-base', 'help-center')};
    }
    // Requirements are informational even when phrased as a noun phrase.
    if (input.intent === 'loan_requirements' && details.resultKind === 'article' &&
        input.labels.includes('documentation') && input.labels.includes('loans') &&
        !input.labels.some(label => ['application', 'applications', 'interest-rates'].includes(label)) &&
        details.slots.every(slot => slot?.name === 'loan_type')) {
      return {...input, labels: guideLabels(input.labels.filter(label =>
        ['personal-loans', 'loans', 'documentation'].includes(label)), 'articles', 'knowledge-base', 'help-center')};
    }
    const rules = [
      {intent: 'card_loan_search', kind: 'article', label: 'loans',
        slots: ['credit_history', 'loan_type'], topics: ['loans', 'credit-cards', 'banking']},
      {intent: 'passport_application', kind: 'generic', label: 'passports',
        slots: ['age_group', 'applicant_age', 'document', 'applicant', 'application_type'], topics: ['passports', 'government-services', 'government']},
      {intent: 'driving_permit_application', kind: 'article', label: 'government-services',
        slots: ['document'], topics: ['government-services', 'documentation', 'licenses']},
      {intent: 'business_licence_application', kind: 'generic', label: 'government-services',
        slots: ['business_type', 'document_type'], topics: ['government-services', 'documentation', 'registration']},
      {intent: 'product_authentication', kind: 'article', label: 'product-catalog',
        slots: ['item', 'product'], topics: ['reviews', 'education', 'forums']},
      {intent: 'landlord_trust_check', kind: 'article', label: 'business-directory',
        slots: ['counterparty'], topics: ['government-services', 'forums', 'reviews']},
    ];
    const guideSlots = details.slots;
    const rule = rules.find(r => r.intent === input.intent && r.kind === details.resultKind &&
      input.labels.includes(r.label) && guideSlots.every(slot => r.slots.includes(slot?.name)));
    const applicationGuide = rule?.intent === 'driving_permit_application' && /怎[么麼]申[请請]/u.test(text);
    if (rule && (howTo || applicationGuide) &&
        (rule.intent !== 'card_loan_search' || (input.labels.includes('articles') &&
          guideSlots.some(slot => slot?.name === 'credit_history')))) {
      return {...input, resultKind: 'article', query: text, what: text,
        labels: guideLabels(rule.topics, 'articles', 'knowledge-base', 'help-center')};
    }
  }
  // Compare published passenger assistance policies without initiating a flight search.
  if (['airline_assistance_search', 'airline_assistance_comparison', 'airline_comparison'].includes(input.intent ?? '') &&
      details.resultKind === 'generic' && (details.selection === 'all' || details.selection === 'best') &&
      input.location_needed === false && !area && !details.when && !details.who &&
      input.labels.includes('airline') && !input.labels.some(label => ['booking', 'tickets', 'availability'].includes(label)) &&
      Array.isArray(details.slots) && details.slots.length &&
      details.slots.every(slot => ['passenger_need', 'accessibility_need', 'passenger_type'].includes(slot?.name) &&
        (slot.name !== 'passenger_type' || input.intent !== 'airline_comparison') &&
        typeof slot.value === 'string' && slot.value.trim()) &&
      !/https?:|www\.|\p{L}\.\p{L}|@|\p{N}/iu.test(text)) {
    return {...input, intent: 'airline_assistance_guide', resultKind: 'article', what: text, query: text,
      labels: guideLabels(input.labels.filter(label => !['flights', 'airports'].includes(label)), 'articles', 'help-center')};
  }
  // Project estimates and publishing methods need explanatory sources.
  // Keep scoped quotes, scheduled work and manuscript submissions intact.
  if (input.location_needed === false && !area && !details.when && !details.who &&
      Array.isArray(details.slots) && details.slots.length &&
      details.slots.every(slot => typeof slot?.value === 'string' && slot.value.trim()) &&
      !input.labels.some(label => ['booking', 'quotes', 'availability', 'orders'].includes(label)) &&
      !/https?:|www\.|@|\p{L}\.\p{L}|[\p{N}\p{Sc}]/iu.test(text)) {
    const estimate = !input.labels.includes('local-services') &&
      /^(?:\w+_)?renovation_(?:cost_)?estimate$/.test(input.intent ?? '') &&
      details.selection === 'all' && details.resultKind === 'generic' && !details.how &&
      input.labels.some(label => ['pricing', 'price-comparison'].includes(label)) &&
      details.slots.every(slot => ['room', 'project'].includes(slot.name));
    const method = input.intent === 'book_publishing' && details.selection === 'best' &&
      details.resultKind === 'product' && input.labels.includes('books') &&
      // Editing directories can accompany ebook research even without a local request.
      (!input.labels.includes('local-services') ||
        (input.labels.includes('ebooks') && input.labels.includes('manuscript-editing'))) &&
      details.slots.every(slot => ['genre', 'book_type', 'work_type'].includes(slot.name)) &&
      /\b(?:way|method|weg|moyen|forma|modo|sättet)\b|方法|방법|วิธี|cách|спосіб|способ/iu.test(text) &&
      /cheapest|least expensive|günstigst|moins cher|más barat|più economic|mais barat|billigast|最も安|가장 저렴|最省錢|最便宜|ประหยัดที่สุด|rẻ nhất|найдешев|самый деш[её]в/iu.test(text);
    if (estimate || method) {
      return {...input, intent: estimate ? 'service_cost_guide' : 'publishing_guide',
        resultKind: 'article', what: text, query: text,
        labels: guideLabels(estimate ? ['renovation', 'home-services'] : ['publishing', 'creative-writing'],
          'articles', 'guides')};
    }
  }
  // Prescription lens estimates include fitting and options absent from frame listings.
  if (['product_search', 'product_price', 'price_lookup'].includes(input.intent ?? '') &&
      details.resultKind === 'product' && details.selection === 'all' &&
      input.location_needed === false && !area && !details.when && !details.who && !details.how &&
      input.labels.includes('pricing') && input.labels.includes('health') &&
      !input.labels.some(label => ['booking', 'delivery', 'quotes', 'availability', 'local-services'].includes(label)) &&
      Array.isArray(details.slots) && details.slots.length === 1 && details.slots[0]?.name === 'product') {
    const lens = /(?:progressive|multifocal|bifocal) lenses|gleitsichtgläser|verres progressifs|lentes progresivas|lenti progressive|lentes multifocais|progressiva glas|累進レンズ|다초점 렌즈|漸進式鏡片|渐进式镜片|เลนส์โปรเกรสซีฟ|tròng kính đa tròng|прогресивні лінзи|прогрессивные линзы/iu;
    const remainder = text.replace(lens, '').trim();
    if (remainder !== text.trim() && lens.test(details.slots[0].value ?? '') &&
        /^(?:how much (?:do|would)\s+cost|(?:(?:average|typical) )?(?:price|cost) (?:of|for)|was kosten|combien coûtent les|¿?cuánto cuestan las|quanto costano le|prezzo delle|quanto custam|hur mycket kostar|の値段はいくら|가격은 얼마인가요|多少錢|多少钱|ราคาเท่าไหร่|giá bao nhiêu|скільки коштують|сколько стоят)\s*[?？]?$/iu.test(remainder)) {
      return {...input, intent: 'service_cost_guide', resultKind: 'article', what: text, query: text,
        labels: guideLabels(['health'], 'articles')};
    }
  }
  // Bespoke cake estimates depend on the design. Keep actual orders and quotes local.
  if (['price_lookup', 'product_search'].includes(input.intent ?? '') &&
      details.resultKind === 'product' && details.selection === 'all' &&
      input.location_needed === false && !area && !details.when && !details.who && !details.how &&
      input.labels.includes('product-catalog') &&
      !input.labels.some(l => ['quotes', 'local-services', 'delivery', 'booking'].includes(l)) &&
      Array.isArray(details.slots) && details.slots.some(s => ['cake', 'product'].includes(s?.name)) &&
      details.slots.every(s => ['cake', 'product', 'tiers'].includes(s?.name)) &&
      /wedding cake|hochzeitstorte|gâteau de mariage|tarta de boda|torta nuziale|bolo de casamento|bröllopstårta|ウェディングケーキ|웨딩케이크|婚[禮礼]蛋糕|เค้กแต่งงาน|bánh cưới|весільн\p{L}* торт|свадебн\p{L}* торт/iu.test(text) &&
      /^(?:cost|price|how much|kosten|prix|¿?cuánto cuesta|costo|custo|kostnad|ราคา|giá|скільки коштує|сколько стоит)|費用|가격|價[格錢]|价格/iu.test(text) &&
      !/https?:|www\.|@|\p{Sc}|\p{L}\.\p{L}|\b(?:order|near|today|tomorrow|from|at|delivery|buy|quote)\b/iu.test(text)) {
    return {...input, intent: 'service_cost_guide', resultKind: 'article', what: text, query: text,
      labels: guideLabels(['wedding-planning', 'occasions'], 'articles')};
  }
  // A billing period or payment qualifier belongs in a cost article query.
  // Keep local inventory, named providers and appointments on their own paths.
  if (input.location_needed === false && !area && !details.when && !details.who &&
      ['all', 'single', 'best'].includes(String(details.selection)) &&
      !input.labels.some(label => ['booking', 'appointments', 'availability', 'quotes', 'provider-lookup'].includes(label)) &&
      Array.isArray(details.slots) &&
      !/[;；@\p{N}\p{Sc}]|https?:|www\.|\p{L}\.\p{L}/iu.test(text.replace(/(?<!\p{N})1(?:回|회)/u, ''))) {
    const slots = details.slots;
    const monthly = /\b(?:monthly|per month|mensuel(?:le)?|mensual|mensile|mensalidade|por mês|per månad|hàng tháng)\b|monatlich|månads|月額|月費|月费|月会员|월 회원|รายเดือน|місячн|месячн/iu;
    const sports = ['membership_pricing', 'membership_price'].includes(input.intent ?? '') &&
      details.resultKind === 'product' && input.labels.includes('sports') &&
      slots.some(slot => ['sport', 'activity'].includes(slot?.name)) &&
      slots.every(slot => ['sport', 'activity', 'membership_period'].includes(slot?.name) ||
        (['plan', 'membership_type'].includes(slot?.name) && typeof slot.value === 'string' && monthly.test(slot.value))) &&
      (!input.labels.includes('local-services') || (input.labels.includes('pricing') &&
        slots.some(slot => ['plan', 'membership_type'].includes(slot?.name)))) &&
      monthly.test(text) &&
      (!details.how || (typeof details.how === 'string' && text.toLowerCase().includes(details.how.toLowerCase())));
    const treatment = !input.labels.includes('local-services') && ['service_price', 'treatment_price'].includes(input.intent ?? '') &&
      details.resultKind === 'generic' && input.labels.includes('health') &&
      /without insurance|uninsured|ohne versicherung|sans mutuelle|sin seguro|senza assicurazione|sem plano de saúde|utan försäkring|保険なし|보험 없이|沒有保險|没有保险|ไม่มีประกัน|không có bảo hiểm|без страховки/iu.test(text) &&
      slots.length === 2 && slots.some(slot => ['service', 'treatment'].includes(slot?.name)) &&
      slots.some(slot => ['insurance', 'payment'].includes(slot?.name) && slot.value && slot.value === details.how);
    if (sports || treatment) {
      const topics = input.labels.filter(label => !['pricing', 'membership-plans', 'subscriptions', 'local-services',
        'find-doctors', 'business-directory'].includes(label));
      return {...input, intent: 'service_cost_guide', resultKind: 'article', what: text, query: text,
        labels: guideLabels(topics, 'articles')};
    }
  }
  // Average service prices need published estimates even when directory
  // and appointment labels accompany the price lookup.
  const averageService = /^service_price_(?:lookup|search)$/.test(input.intent ?? '') &&
    input.labels.some(label => ['pricing', 'consumer-prices'].includes(label)) &&
    /average (?:price|cost)|typical cost|durchschnittspreis|prix moyen|precio (?:medio|promedio)|prezzo medio|preço médio|genomsnittligt pris|平均|평균|เฉลี่ย|trung bình|середня ціна|средняя цена/iu.test(text) &&
    !/\b(?:near|at|today|tomorrow|book|reserve|online|in|chez|presso|hoy|oggi|hoje)\b|附近|附近の|近く|근처|рядом|поруч/iu.test(text) &&
    Array.isArray(details.slots) && details.slots.some(slot => ['service', 'servizio'].includes(slot?.name));
  // Published service costs can include labour that product listings omit.
  const serviceCost = /^(?:\w+_)?(?:replacement_cost|installation_cost|alteration_price|pest_control_pricing|pest_control_price|service_price|repair_cost_estimate)$/.test(input.intent ?? '') ||
    (input.intent === 'price_lookup' && Array.isArray(details.slots) && details.slots.some(slot => slot?.name === 'service'));
  if ((averageService || (serviceCost && input.labels.includes('pricing'))) &&
      ['generic', 'product'].includes(details.resultKind ?? '') &&
      typeof details.selection === 'string' && ['all', 'single', 'best'].includes(details.selection) &&
      input.location_needed === false && !area && !details.when && !details.who && !details.how &&
      !input.labels.some(label => ['booking', 'quotes', 'provider-lookup', 'availability'].includes(label)) &&
      Array.isArray(details.slots) && details.slots.length &&
      details.slots.every(slot => averageService
        ? ['service', 'servizio', 'client', 'destinatario', 'metric', 'misura'].includes(slot?.name)
        : /^(service|metric|pest|treatment|garment|appliance|product|vehicle|installation_site)$/.test(slot?.name ?? '')) &&
      !/[;；@\p{N}\p{Sc}]|https?:|www\.|\p{L}\.\p{L}/iu.test(text)) {
    const topics = input.labels.filter(label => !(averageService && label === 'appointments') && !['pricing', 'price-comparison', 'business-directory',
      'local-services', 'product-catalog', 'shopping', 'deals', 'reviews', 'energy-comparison'].includes(label));
    return {...input, intent: 'service_cost_guide', resultKind: 'article', what: text, query: text,
      labels: guideLabels(topics, 'articles')};
  }
  // A generic care-cost comparison can carry a directory label instead of pricing.
  const regionalCosts = input.intent === 'care_cost_comparison' && details.resultKind === 'generic' &&
    input.location_needed === true && area?.kind === 'current' && area.places?.length === 0 &&
    Array.isArray(details.slots) && details.slots.length === 2 &&
    ['care_option_1', 'care_option_2'].every(name =>
      Array.isArray(details.slots) && details.slots.some(slot => slot?.name === name && slot.value));
  const careCosts = ['care_cost_comparison', 'senior_care_cost_comparison'].includes(input.intent ?? '') &&
    details.resultKind === 'generic' &&
    !details.how && Array.isArray(details.slots) && details.slots.length >= 2;
  const elderCosts = input.intent === 'elder_care_cost_comparison' && details.resultKind === 'generic' &&
    !details.how && Array.isArray(details.slots) && details.slots.length === 0 && !input.labels.includes('local-services') &&
    /cost|kosten|coût|custos|kostnad|費用|费用|비용|ค่าใช้จ่าย|chi phí|вартіст|вартост|стоимост/iu.test(text);
  if ((regionalCosts || elderCosts || careCosts || ['elder_care_comparison', 'cost_comparison', 'care_cost_comparison'].includes(input.intent ?? '')) &&
      ['generic', 'place'].includes(details.resultKind ?? '') && details.selection === 'all' &&
      (regionalCosts || (input.location_needed === false && !area)) && !details.when && !details.who &&
      ['home-care', 'nursing-homes'].every(label => input.labels.includes(label)) &&
      (regionalCosts || elderCosts || careCosts || (input.labels.some(label => ['pricing', 'price-comparison'].includes(label)) &&
        !input.labels.includes('local-services'))) &&
      !input.labels.some(label => ['provider-lookup', 'booking', 'quotes', 'availability'].includes(label)) &&
      Array.isArray(details.slots) && details.slots.every(slot =>
        regionalCosts || slot?.name === 'care_option' || (careCosts && slot?.name === 'care_type')) &&
      !/[;；@\p{N}\p{Sc}]|https?:|www\.|\p{L}\.\p{L}/iu.test(text)) {
    return {...input, intent: 'care_cost_guide', resultKind: 'article', what: text, query: text,
      labels: guideLabels([...(input.intent === 'senior_care_cost_comparison' ? ['home-care', 'nursing-homes'] : []),
        ...input.labels.filter(label => !['price-comparison', 'pricing', 'local-services'].includes(label))],
        'health-articles', 'articles')};
  }
  // Preserve jurisdiction for procedural guidance, including current-area requests.
  if (details.selection === 'single' && !details.when && !details.who &&
      Array.isArray(details.slots) && !/[;；@\p{N}\p{Sc}]|https?:|www\.|\p{L}\.\p{L}/iu.test(text)) {
    if (!area && input.location_needed === false && !details.how && details.resultKind === 'generic' &&
        ['passport_renewal_time', 'passport_replacement_time', 'passport_renewal'].includes(input.intent ?? '') &&
        input.labels.includes('passports') &&
        input.labels.includes('government-services') && !input.labels.includes('booking') &&
        !/\b(?:today|tomorrow|appointment|status|apply)\b/iu.test(text) &&
        details.slots.every(slot => ['document', 'procedure'].includes(slot?.name)) &&
        /how long|processing time|wie lange|combien de temps|cuánto tarda|quanto tempo|hur lång tid|期間|얼마나|多久|多长时间|นานเท่าไร|bao lâu|скільки триває|сколько занимает/iu.test(text))
      return {...input, resultKind: 'article', labels: guideLabels(['passports', 'government-services', 'government'], 'articles', 'guides')};
    if (input.intent === 'camping_regulations' && details.resultKind === 'article' &&
        !area && !details.how && input.location_needed === false &&
        details.slots.length && details.slots.every(s => s?.name === 'site_type') &&
        ['camping', 'government-services'].every(label => input.labels.includes(label))) {
      return {...input, labels: guideLabels(input.labels.filter(label =>
        !['permits-and-licensing', 'campsites'].includes(label)), 'articles', 'travel-guides', 'legal-policies')};
    }
    // For return instructions, search help content instead of order records.
    if (['product_return', 'return_order', 'order_return'].includes(input.intent ?? '') &&
        details.resultKind === 'article' && input.location_needed === false && !area &&
        input.labels.includes('ecommerce') && input.labels.includes('customer-support') &&
        !input.labels.includes('articles') && details.slots.every(slot => slot?.name === 'receipt') &&
        (!input.labels.includes('returns') || input.labels.includes('order-management'))) {
      const topics = input.labels.filter(label => !['orders', 'order-management'].includes(label));
      return {...input, labels: guideLabels(topics, 'returns', 'help-center', 'articles')};
    }
    if (['birth_registration', 'government_procedure_requirements'].includes(input.intent ?? '') &&
        input.labels.includes('government-services') && input.labels.includes('documentation') &&
        details.resultKind === 'generic' && (!area || (area.kind === 'current' && !area.places?.length)) &&
        details.slots.some(slot => slot?.name === 'procedure') &&
        details.slots.every(slot => ['procedure', 'document_type'].includes(slot?.name)) &&
        /documents?|document[io]s?|dokument|unterlagen|書類|서류|文件|材料|เอกสาร|giấy tờ|документ/iu.test(text) &&
        /needed|required|nécessair|necesari|necessari|necessári|benötigt|behövs|必要|필요|需要|所需|ต้องใช้|cần|для|нужны/iu.test(text)) {
      return {...input, resultKind: 'article',
        labels: guideLabels(input.labels, 'knowledge-base', 'help-center', 'articles')};
    }
    if (['outfit_styling', 'style_guide'].includes(input.intent ?? '') &&
        input.location_needed === false && !area && details.resultKind === 'article' &&
        input.labels.includes('articles') && input.labels.includes('shopping') &&
        details.slots.some(slot => slot?.name === 'garment') &&
        details.slots.every(slot => ['garment', 'style'].includes(slot?.name))) {
      return {...input, labels: [...new Set(['fashion', 'style-content', 'articles',
        ...input.labels.filter(label => label !== 'shopping'), 'outfit-coordinates', 'magazines'])].slice(0, 6)};
    }
  }
  if (rentalSiteAdvice(details, text)) {
    return {...input, resultKind: 'article', query: text,
      what: text, labels: guideLabels(input.labels, 'articles', 'travel-guides')};
  }
  // General discount advice can be classified as local ticket inventory.
  if (input.labels.some(label => ['theatre-tickets', 'theater-tickets', 'event-tickets', 'concert-tickets'].includes(label)) &&
      input.labels.includes('discounts') && details.selection === 'all' &&
      (!area || (area.kind === 'current' && area.places?.length === 0)) &&
      !details.when && !details.who && Array.isArray(details.slots) &&
      details.slots.every(slot => ['event_type', 'ticket_type', 'price'].includes(slot?.name) ||
        (slot?.name === 'discount' && typeof slot.value === 'string' && ticketSavings.test(slot.value) &&
          !/https?:|www\.|[\p{N}\p{Sc}]/iu.test(slot.value))) &&
      !/https?:|www\.|\p{N}|\p{Sc}|[;；]/iu.test(text) &&
      ticketMethod.test(text.trim()) && ticketSavings.test(text)) {
    return {...input, intent: 'ticket_discount_guide', location_needed: false, where: null,
      resultKind: 'article', what: text, query: text, labels: guideLabels(input.labels, 'articles')};
  }
  if (['childcare_search', 'caregiver_search', 'babysitter_search', 'nanny_search'].includes(input.intent ?? '') &&
      input.labels.some(label => ['babysitting', 'babysitters', 'nannies', 'childcare'].includes(label)) &&
      (!area || (area.kind === 'current' && area.places?.length === 0)) &&
      !details.when && details.selection === 'all' && Array.isArray(details.slots) &&
      details.slots.every(slot => slot?.name === 'service') &&
      caregiverMethods.some(pattern => pattern.test(text.trim().replace(/[?？]$/, '')))) {
    return {...input, intent: 'caregiver_selection_guide', location_needed: false, where: null,
      resultKind: 'article', what: text, query: text, labels: ['childcare', 'parenting', 'articles']};
  }
  if (input.location_needed !== false || input.where != null || /https?:|www\.|[;；]/i.test(text)) return input;
  // A public explanation of a procedure needs no access to the reader's account.
  const refund = input.intent === 'tax_refund_status' && input.labels.includes('tax-refunds');
  const renewal = ['library_fine_and_renewal', 'library_fines_and_renewal'].includes(input.intent ?? '') &&
    input.labels.some(label => ['libraries', 'library-services'].includes(label));
  if ((refund || renewal) && details.selection === 'single' && !details.when &&
      (!details.who || (details.who as {kind?: string}).kind === 'self') &&
      ['financial', 'generic'].includes(details.resultKind ?? '') &&
      Array.isArray(details.slots) && !details.slots.length &&
      !/[\p{N}@]|\b[\w-]+\.[a-z]{2,}\b/iu.test(text) &&
      (refund ? refundMethod : renewalMethod).test(text.trim())) {
    return {...input, intent: refund ? 'tax_refund_guide' : 'library_renewal_guide',
      what: text, query: text, resultKind: 'article',
      labels: [...(refund ? ['tax-refunds', 'tax-administration', 'government-services']
        : ['libraries', 'loan-renewals', 'fines']), 'articles', 'help-center']};
  }
  // Timing advice for a type of market needs articles, even when maps
  // were suggested. Keep venue, opening-hours and dated searches intact.
  if (input.intent === 'best_time_to_shop' && input.labels.includes('shopping') &&
      details.resultKind === 'generic' && !details.when && !details.who &&
      ['single', 'all'].includes(String(details.selection)) &&
      Array.isArray(details.slots) && details.slots.length === 1 &&
      details.slots[0]?.name === 'market_type' && details.slots[0].value &&
      !input.labels.some(label => /hours|booking|tickets|delivery/.test(label)) &&
      !/\b[\w-]+\.[a-z]{2,}\b/i.test(text)) {
    return {...input, intent: 'shopping_advice', resultKind: 'article',
      labels: ['shopping', 'articles', 'knowledge-base', 'recommendations']};
  }
  if (['change_of_address', 'change_address', 'address_change'].includes(input.intent ?? '') &&
      input.labels.some(label => ['change-of-address', 'account-management'].includes(label)) &&
      details.selection === 'all' && !details.when && Array.isArray(details.slots) &&
      details.slots.every(slot => slot?.name === 'scope' && acrossServices.test(slot.value)) &&
      addressMethod.test(text.trim()) && acrossServices.test(text) && postalAddress.test(text) &&
      !electronicAddress.test(text)) {
    return {...input, intent: 'address_change_guide', resultKind: 'article', what: text, query: text,
      labels: ['moving-services', 'government-services', 'help-center', 'knowledge-base', 'articles']};
  }
  // Occupational earnings need statistics, even when a role also matched recruiting.
  if (['salary_info', 'salary_lookup', 'salary_research', 'salary_statistics', 'hourly_rate_lookup'].includes(input.intent ?? '') &&
      input.location_needed === false && !area && !details.when && !details.who && !details.how &&
      ['single', 'all'].includes(String(details.selection)) &&
      ['generic', 'article'].includes(details.resultKind ?? '') &&
      input.labels.includes('careers') && input.labels.includes('job-search') &&
      !input.labels.some(label => ['applications', 'job-applications', 'job-listings'].includes(label)) &&
      Array.isArray(details.slots) && details.slots.some(slot => ['role', 'profession', 'occupation'].includes(slot?.name)) &&
      details.slots.every(slot => ['role', 'profession', 'occupation', 'metric', 'employment_type'].includes(slot?.name) &&
        typeof slot.value === 'string' && slot.value.trim())) {
    const topics = input.labels.filter(label => !['job-search', 'recruitment', 'jobs', 'jobs-en'].includes(label));
    return {...input, labels: guideLabels(['labor-statistics', 'statistics', ...topics], 'reports')};
  }
  // Document examples are career guidance even when the subject is a job.
  if (['cover_letter_examples', 'resume_examples', 'cv_examples'].includes(input.intent ?? '') &&
      details.resultKind === 'article' && !details.when && input.labels.includes('careers') &&
      input.labels.some(label => ['job-search', 'job-listings'].includes(label))) {
    const topics = input.labels.filter(label => !['jobs', 'employment', 'job-search', 'job-listings'].includes(label));
    return {...input, labels: guideLabels(topics, 'articles', 'knowledge-base')};
  }
  const booking = ['museum_ticket_booking', 'taxi_booking', 'ticket_booking', 'ride_booking'].includes(input.intent ?? '') &&
    input.labels.some(label => ['museums', 'tickets', 'ride-hailing', 'taxi-booking'].includes(label)) &&
    bookingInstructions.test(text.trim());
  // Verb-first intents can also represent account actions. Only normalize
  // unscoped how-to questions with no transaction parameters.
  const alias = ['cancel_membership', 'cancel_subscription'].includes(input.intent ?? '') &&
    details.selection === 'single' && details.resultKind === 'generic' &&
    !details.when && Array.isArray(details.slots) && details.slots.length === 0 &&
    (!details.who || (details.who as {kind?: string}).kind === 'self');
  const cancellation = (alias || ['subscription_cancellation', 'membership_cancellation'].includes(input.intent ?? '')) &&
    (input.intent === 'subscription_cancellation' || !details.when) &&
    input.labels.includes('subscriptions') && subscriptionInstructions.test(text.trim());
  if (!booking && !cancellation) return input;
  return {...input, intent: booking ? 'booking_guide' :
      alias ? (input.intent === 'cancel_membership' || input.labels.includes('memberships')
        ? 'membership_cancellation' : 'subscription_guide') :
      // Preserve membership-specific research settings and their market checks.
      input.intent === 'membership_cancellation' || input.labels.includes('fitness-classes')
        ? input.intent : 'subscription_guide',
    resultKind: 'article', what: text,
    labels: guideLabels(alias || (cancellation && input.intent === 'membership_cancellation' &&
      details.selection === 'single' && Array.isArray(details.slots) && details.slots.every(slot =>
        slot?.name === 'service_type' && typeof slot.value === 'string' &&
        gymCategory.test(slot.value.trim()))) ? input.labels.filter(label =>
      !['account-management', 'member-portal', 'gym-directory', 'membership-plans'].includes(label))
      : input.labels, 'help-center', 'articles')};
}

// General explanations can use one searchable edition. Preserve scoped lookups.
export function localizedExplanation(r: DiscoveryRequest) {
  const technique = r.labels.includes('sports') && r.labels.includes('education') &&
    /^(?:swimming_technique|technique_guide)$/.test(r.intent ?? '') && !r.how &&
    (!r.who || (typeof r.who === 'object' && 'kind' in r.who && r.who.kind === 'self')) &&
    Array.isArray(r.slots) && r.slots.every(s => ['stroke', 'goal', 'sport', 'technique', 'topic'].includes(s?.name));
  const explanation = r.labels.includes('knowledge-base') &&
    ((r.labels.includes('education') && /(?:_explainer$|^how_.+_works?$)/.test(r.intent ?? '')) ||
      (r.labels.includes('articles') && !r.how &&
        /^(?:electrical_safety_info|electrical_fault_signs|wiring_fault_signs)$/.test(r.intent ?? ''))) &&
    !r.who && Array.isArray(r.slots) && r.slots.every(s => ['topic', 'level', 'audience'].includes(s?.name));
  return (technique || explanation) && r.resultKind === 'article' && r.location_needed === false &&
    !r.where && !r.when && ['all', 'single'].includes(String(r.selection)) &&
    !/https?:|wikipedia|english|englisch|anglais|inglés|inglese|inglês|engelska|англ|英語|英语|英文|영어|อังกฤษ|tiếng anh/iu.test(r.requestText ?? '');
}

// These operations return IP metadata or save session fields, even though
// the catalog labels the site as a video source.
const unrelatedVideoTools = new Map([
  ['www.grannytube.net', new Set(['list', 'create_atg_save_9a43bb80'])],
]);

// Recommendations, player assets and generic AJAX actions cannot identify
// expiring licenses. Keep mixed catalogs when a new operation appears.
const unrelatedExpiryTools = new Set([
  'list_recommended_videos', 'list_models', 'list_widget_videos', 'get_brand_recommendations',
  'create_nft_sign_and_link', 'list_related_videos', 'post_admin_ajax_action', 'get_admin_ajax_action',
  'get_video_dash_manifest', 'get_video_transcript', 'list_rendition', 'list_subtitles',
  'get_addon_user_info', 'get_homepage_carousel',
]);

export function unrelatedVideoSource(request: DiscoveryRequest, site: {
  apiHost: string; tools: readonly {name: string}[];
}) {
  if (['streaming_leaving_list', 'streaming_leaving_soon'].includes(request.intent ?? '') &&
      request.labels.includes('video-streaming')) {
    return site.tools.length > 0 && site.tools.every(tool => unrelatedExpiryTools.has(tool.name));
  }
  if (request.intent !== 'video_search' || request.resultKind !== 'media' ||
      !request.labels.some(label => label === 'videos' || label === 'video-streaming')) return false;
  const unrelated = unrelatedVideoTools.get(site.apiHost);
  return !!unrelated && site.tools.length > 0 && site.tools.every(tool => unrelated.has(tool.name));
}

// A store category identifies which promotions to browse, not a product
// keyword. Keep the original area and validity window for Prepare.
export function groceryPromotionBrowse(request: DiscoveryRequest) {
  return ['coupon_search', 'deal_search', 'promotion_search'].includes(request.intent ?? '') &&
    request.selection === 'all' && request.resultKind === 'product' &&
    !request.who && !request.how && request.labels.includes('grocery-shopping') &&
    request.labels.some(label => ['coupons', 'promotions', 'deals'].includes(label)) &&
    Array.isArray(request.slots) && request.slots.length === 1 &&
    request.slots[0]?.name === 'store_type' && !!request.slots[0].value;
}

// A service status page cannot answer a regional electricity outage query.
// Require regional lookup, since near-me alone may refer to the server's IP.
export function regionalPowerTools(request: DiscoveryRequest) {
  if (!['power_outage', 'power_outage_check', 'power_outage_status'].includes(request.intent ?? '') ||
      (request.where as {kind?: string} | null)?.kind !== 'place' ||
      request.selection !== 'all' || !Array.isArray(request.slots) || request.slots.length) return null;
  return ['get_power_outage_near_me', 'get_outages_by_region'];
}

// Locate candidate restaurants only. A directory cannot verify price or delivery.
export function nearbyDishDirectory(r: DiscoveryRequest) {
  return r.resultKind === 'place' && r.selection === 'all' &&
    r.location_needed && (r.where as {kind?: string} | null)?.kind === 'current' &&
    r.when == null && r.who == null &&
    ['food_delivery', 'food_delivery_search', 'restaurant_search'].includes(r.intent ?? '') &&
    r.labels.includes('food-delivery') && r.labels.some(l => ['eatery', 'restaurants'].includes(l)) &&
    Array.isArray(r.slots) && r.slots.some(s => s?.name === 'dish' && s.value) &&
    r.slots.every(s => s?.name === 'dish' || s?.name === 'price_max');
}

// Supplement ranked venue discovery only. Prepare still checks service and area.
export function rankedDiningHosts(r: DiscoveryRequest, country?: string | null) {
  const area = r.where as {kind?: string; places?: {role?: string; name?: string}[]} | null;
  if (country?.toUpperCase() !== 'TH' || r.intent !== 'restaurant_search' ||
      r.resultKind !== 'place' || r.selection !== 'best' || r.when != null || r.who != null ||
      !r.labels.some(label => ['eatery', 'restaurants'].includes(label)) ||
      area?.kind !== 'place' || !Array.isArray(area.places) || area.places.length !== 1 ||
      area.places[0]?.role !== 'area' || !area.places[0].name ||
      !Array.isArray(r.slots) || !r.slots.some(s => s?.name === 'cuisine' && s.value) ||
      !r.slots.every(s => ['cuisine', 'rating', 'service', 'audience'].includes(s?.name))) return [];
  return ['eatigo.com'];
}

// Dated markets can be advertised as events. Keep venue and date checks in Prepare.
export function marketEventHosts(r: DiscoveryRequest) {
  const area = r.where as {kind?: string; places?: {role?: string; name?: string}[]} | null;
  const dates = r.when as {start?: string; end?: string} | null;
  if (!['market_search', 'food_market_search', 'farmers_market_search', 'flea_market_search'].includes(r.intent ?? '') ||
      !r.labels.includes('events') || r.selection !== 'all' || r.who != null ||
      !['place', 'event'].includes(r.resultKind ?? '') || !dates?.start || !dates.end ||
      area?.kind !== 'place' || !Array.isArray(area.places) || area.places.length !== 1 ||
      area.places[0]?.role !== 'area' || !area.places[0].name ||
      !Array.isArray(r.slots) || !r.slots.every(s => ['venue_type', 'market_type'].includes(s?.name))) return [];
  return ['www.eventbrite.com'];
}

// Public auctions can also be advertised as dated events. Keep lot searches,
// bidding, named venues and undated inventory on the auction providers.
export function scheduledAuctionHosts(r: DiscoveryRequest) {
  const area = r.where as {kind?: string; places?: {role?: string; name?: string}[]} | null;
  const dates = r.when as {start?: string; end?: string} | null;
  if (r.intent !== 'auction_search' || r.selection !== 'all' || r.resultKind !== 'product' ||
      r.location_needed !== false || r.who != null || !dates?.start || !dates.end ||
      !r.labels.some(label => ['events', 'auctions'].includes(label)) ||
      area?.kind !== 'place' || !Array.isArray(area.places) || area.places.length !== 1 ||
      area.places[0]?.role !== 'area' || !area.places[0].name ||
      !Array.isArray(r.slots) || !r.slots.some(s => ['item', 'item_type'].includes(s?.name) && s.value) ||
      !r.slots.every(s => ['item', 'item_type', 'condition'].includes(s?.name))) return [];
  return ['www.eventbrite.com'];
}

// Supplement inspiration sources with purchasable examples in covered markets.
export function occasionProductHost(r: DiscoveryRequest, country?: string | null) {
  if (!['decoration_ideas', 'party_decoration_ideas'].includes(r.intent ?? '') ||
      r.selection !== 'all' || r.location_needed !== false || r.who || r.how ||
      r.where || r.when || !r.labels.includes('design-inspiration') || !Array.isArray(r.slots)) return;
  const slots = r.slots;
  if (!['occasion', 'decoration'].every(name => slots.some(s => s?.name === name && s.value)) ||
      slots.some(s => !['occasion', 'decoration'].includes(s?.name))) return;
  const markets: Record<string, string> = {
    TH: 'biggo.co.th', TW: 'biggo.com.tw', SG: 'biggo.sg', JP: 'biggo.jp',
    HK: 'biggo.hk', ID: 'biggo.id',
  };
  return markets[country?.toUpperCase() ?? ''];
}
