<?php
/**
 * Zabilo Scoped CORS & Mobile App REST API Endpoints (zabilo/v1/*)
 */

if (!defined('ABSPATH')) {
  exit;
}

// 1. Scoped CORS headers for Zabilo Mobile App & Capacitor WebView
add_action('rest_api_init', function () {
  remove_filter('rest_pre_serve_request', 'rest_send_cors_headers');
  add_filter('rest_pre_serve_request', function ($value) {
    $origin = isset($_SERVER['HTTP_ORIGIN']) ? trim((string) wp_unslash($_SERVER['HTTP_ORIGIN'])) : '';
    if ($origin !== '' && zabilo_is_allowed_origin($origin)) {
      header('Access-Control-Allow-Origin: ' . $origin);
      header('Vary: Origin');
      header('Access-Control-Allow-Credentials: true');
    }
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Authorization, X-Zabilo-Token, Content-Type, X-WP-Nonce, X-Requested-With');
    return $value;
  });
}, 15);

// 2. Register Secure REST API Endpoints for Zabilo Mobile App
add_action('rest_api_init', function () {
  // Public app configuration (Banners, Delivery Rules, Version Control, OTP Enabled Flag - NO secrets!)
  register_rest_route('zabilo/v1', '/config', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      $s = zabilo_get_settings();
      $cold = array_values(array_filter(array_map('trim', explode(',', (string) $s['cold_chain_categories']))));
      $sched = array_values(array_filter(array_map('trim', explode(',', (string) $s['scheduled_only_categories']))));

      $tehran_now = zabilo_tehran_today_info(0);
      $tehran_tomorrow = zabilo_tehran_today_info(1);
      $enriched_slots = array();
      foreach ((array) $s['slots'] as $sl) {
        if (!is_array($sl)) continue;
        $is_same_day = !empty($sl['isSameDay']);
        $date_info = $is_same_day ? $tehran_now : $tehran_tomorrow;
        $max_orders = max(0, (int) ($sl['maxOrders'] ?? 0));
        $booked = zabilo_count_slot_orders((string) ($sl['id'] ?? ''), $date_info['ymd']);
        $remaining = $max_orders > 0 ? max(0, $max_orders - $booked) : null;

        $enriched_slots[] = array_merge($sl, array(
          'maxOrders'         => $max_orders,
          'bookedOrders'      => $booked,
          'remainingCapacity' => $remaining,
          'deliveryDate'      => $date_info['ymd'],
          'deliveryDateJalali'=> $date_info['jalali'],
          'deliveryDateLabel' => $date_info['jalali_label'],
        ));
      }

      $active_bundles = zabilo_get_active_bundles_for_app($s);
      $static_catalog_url = zabilo_get_static_catalog_url();

      $config_resp = rest_ensure_response(array(
        'pluginDetected'        => true,
        'otpEnabled'            => !empty($s['otp_enabled']) && !empty($s['faraz_api_key']) && !empty($s['faraz_pattern_code']),
        'supportPhone'          => (string) $s['support_phone'],
        'expressBannerTitle'    => (string) $s['express_banner_title'],
        'expressBannerSubtitle' => (string) $s['express_banner_subtitle'],
        'banners'               => is_array($s['banners']) ? array_values($s['banners']) : array(),
        'payment'               => call_user_func(function () use ($s) {
          $ap_ready = zabilo_aqayepardakht_is_ready($s);
          $zp_ready = zabilo_zarinpal_is_ready($s);
          $bp_ready = zabilo_behpardakht_is_ready($s);
          $ap_title = sanitize_text_field((string) ($s['aqayepardakht_title'] ?? 'درگاه پرداخت آنلاین آقای پرداخت')) ?: 'درگاه پرداخت آنلاین آقای پرداخت';
          $zp_title = sanitize_text_field((string) ($s['zarinpal_title'] ?? 'درگاه پرداخت آنلاین زرین‌پال')) ?: 'درگاه پرداخت آنلاین زرین‌پال';
          $bp_title = sanitize_text_field((string) ($s['behpardakht_title'] ?? 'درگاه پرداخت آنلاین به‌پرداخت ملت')) ?: 'درگاه پرداخت آنلاین به‌پرداخت ملت';
          $default_provider = $ap_ready ? 'aqayepardakht' : ($zp_ready ? 'zarinpal' : ($bp_ready ? 'behpardakht' : 'aqayepardakht'));
          $default_title = $default_provider === 'zarinpal' ? $zp_title : ($default_provider === 'behpardakht' ? $bp_title : $ap_title);
          $default_sandbox = $default_provider === 'zarinpal' ? !empty($s['zarinpal_sandbox']) : ($default_provider === 'behpardakht' ? false : !empty($s['aqayepardakht_sandbox']));
          return array(
            'onlineEnabled' => ($ap_ready || $zp_ready || $bp_ready),
            'provider'      => $default_provider,
            'title'         => $default_title,
            'sandbox'       => $default_sandbox,
            'gateways'      => array(
              array(
                'id'      => 'aqayepardakht',
                'enabled' => $ap_ready,
                'title'   => $ap_title,
                'sandbox' => !empty($s['aqayepardakht_sandbox']),
              ),
              array(
                'id'      => 'zarinpal',
                'enabled' => $zp_ready,
                'title'   => $zp_title,
                'sandbox' => !empty($s['zarinpal_sandbox']),
              ),
              array(
                'id'      => 'behpardakht',
                'enabled' => $bp_ready,
                'title'   => $bp_title,
                'sandbox' => false,
              ),
            ),
          );
        }),
        'delivery'              => array(
          'freeShippingThreshold'   => (int) $s['free_shipping_threshold'],
          'standardDeliveryFee'     => (int) $s['standard_delivery_fee'],
          'expressDeliveryFee'      => (int) $s['express_delivery_fee'],
          'expressEnabled'          => !empty($s['express_enabled']),
          'coldChainCategories'     => $cold,
          'scheduledOnlyCategories' => $sched,
          'sameDayCutoffHour'       => (int) $s['same_day_cutoff_hour'],
          'serverHourTehran'        => (int) $tehran_now['hour'],
          'serverMinuteTehran'      => (int) $tehran_now['minute'],
          'serverDateTehran'        => $tehran_now['ymd'],
          'serverDateJalali'        => $tehran_now['jalali'],
          'slots'                   => $enriched_slots,
        ),
        'appUpdate'             => zabilo_build_app_update_payload($s),
        'ota'                   => function_exists('zabilo_build_ota_manifest_payload') ? zabilo_build_ota_manifest_payload() : array('ok' => true, 'enabled' => false),
        'bundles'               => $active_bundles,
        'bundleProducts'        => zabilo_get_bundle_products_for_app($active_bundles),
        'personalBundle'        => array(
          'enabled'         => !empty($s['personal_bundle_enabled']),
          'discountPercent' => min(50, max(0, (int) ($s['personal_bundle_discount_percent'] ?? 0))),
        ),
        'cashback'              => zabilo_build_cashback_config(),
        'loyalty'               => function_exists('zabilo_build_loyalty_public_config') ? zabilo_build_loyalty_public_config() : array('enabled' => false),
        'crm'                   => function_exists('zabilo_build_crm_public_config') ? zabilo_build_crm_public_config() : array('enabled' => false),
        'aiAssistant'           => array(
          'enabled'    => function_exists('zabilo_is_ai_assistant_ready') && zabilo_is_ai_assistant_ready(),
          'dailyLimit' => function_exists('zabilo_get_ai_settings') ? (int) (zabilo_get_ai_settings()['daily_limit'] ?? 15) : 15,
        ),
        'staticCatalogUrl'      => $static_catalog_url,
        'updatedAt'             => gmdate('c'),
      ));
      $config_resp->header('X-Zabilo-Unescaped-Json', '1');
      return $config_resp;
    },
  ));

  register_rest_route('zabilo/v1', '/app-version', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      $s = zabilo_get_settings();
      return rest_ensure_response(zabilo_build_app_update_payload($s));
    },
  ));

  register_rest_route('zabilo/v1', '/app-ota/manifest', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      $payload = function_exists('zabilo_build_ota_manifest_payload')
        ? zabilo_build_ota_manifest_payload()
        : array('ok' => true, 'enabled' => false);
      $resp = rest_ensure_response($payload);
      if ($resp instanceof WP_REST_Response) {
        $resp->header('Cache-Control', 'no-store, max-age=0');
      }
      return $resp;
    },
  ));

  $zabilo_bump_catalog_cache = function () {
    update_option('zabilo_catalog_cache_ver', (int) get_option('zabilo_catalog_cache_ver', 1) + 1, false);
  };
  add_action('woocommerce_update_product', $zabilo_bump_catalog_cache);
  add_action('woocommerce_new_product', $zabilo_bump_catalog_cache);
  add_action('save_post_product', $zabilo_bump_catalog_cache);
  add_action('edited_product_cat', $zabilo_bump_catalog_cache);
  add_action('created_product_cat', $zabilo_bump_catalog_cache);
  add_action('delete_product_cat', $zabilo_bump_catalog_cache);

  // Public read-only published WooCommerce catalog (NO secrets exposed)
  register_rest_route('zabilo/v1', '/catalog', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_products')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }

      $raw_category_param = trim((string) $req->get_param('category'));
      $category_param = $raw_category_param !== '' ? trim(sanitize_text_field(rawurldecode($raw_category_param))) : '';
      $search_param = trim(sanitize_text_field((string) $req->get_param('search')));
      $per_page_param = absint($req->get_param('per_page'));
      $page_param = max(1, absint($req->get_param('page')));
      $skip_cache = ($req->get_param('sync') === '1');
      $compact_mode = ($req->get_param('compact') === '1');

      $cache_ver = (int) get_option('zabilo_catalog_cache_ver', 1);
      $cache_key = 'zabilo_cat_' . $cache_ver . '_' . md5($category_param . '|' . $search_param . '|' . $per_page_param . '|' . $page_param . '|' . ($compact_mode ? 'c' : 'f'));
      if (!$skip_cache) {
        $cached_payload = get_transient($cache_key);
        if (is_array($cached_payload) && !empty($cached_payload['ok'])) {
          if ($compact_mode && $category_param === '' && $search_param === '' && $per_page_param === 0 && zabilo_get_static_catalog_url() === '') {
            zabilo_write_static_catalog_snapshot($cached_payload, $cache_ver);
          }
          $cached_resp = rest_ensure_response($cached_payload);
          $cached_resp->header('X-Zabilo-Unescaped-Json', '1');
          return $cached_resp;
        }
      }

      $query_args = array(
        'status'  => 'publish',
        'limit'   => $per_page_param > 0 ? min(1000, $per_page_param) : -1,
        'orderby' => 'date',
        'order'   => 'DESC',
      );
      if ($per_page_param > 0) {
        $query_args['page'] = $page_param;
      }

      $resolved_cat_term = null;
      if ($category_param !== '') {
        if (ctype_digit($category_param)) {
          $t = get_term((int) $category_param, 'product_cat');
          if ($t && !is_wp_error($t)) {
            $resolved_cat_term = $t;
          }
        }
        if (!$resolved_cat_term) {
          $t = get_term_by('slug', $category_param, 'product_cat');
          if (!$t || is_wp_error($t)) {
            $decoded_slug = rawurldecode($category_param);
            $t = get_term_by('slug', sanitize_title($decoded_slug), 'product_cat');
          }
          if (!$t || is_wp_error($t)) {
            $t = get_term_by('name', rawurldecode($category_param), 'product_cat');
          }
          if ($t && !is_wp_error($t)) {
            $resolved_cat_term = $t;
          }
        }
        if ($resolved_cat_term) {
          $query_args['category'] = array($resolved_cat_term->slug);
        }
      }

      if ($search_param !== '') {
        $query_args['s'] = $search_param;
      }

      $wc_products = ($category_param !== '' && !$resolved_cat_term)
        ? array()
        : wc_get_products($query_args);
      $weight_unit = (string) get_option('woocommerce_weight_unit', 'kg');
      $products = array();
      foreach ($wc_products as $p) {
        $serialized = zabilo_serialize_wc_product($p, $compact_mode, $weight_unit);
        if (is_array($serialized)) {
          $products[] = $serialized;
        }
      }

      $terms = get_terms(array(
        'taxonomy'   => 'product_cat',
        'hide_empty' => true,
        'number'     => 0,
      ));
      $categories = array();
      if (is_array($terms)) {
        foreach ($terms as $t) {
          $thumb_id = get_term_meta($t->term_id, 'thumbnail_id', true);
          $thumb_url = $thumb_id
            ? (wp_get_attachment_image_url($thumb_id, 'woocommerce_thumbnail') ?: wp_get_attachment_image_url($thumb_id, 'medium') ?: wp_get_attachment_image_url($thumb_id, 'full'))
            : '';
          $categories[] = array(
            'id'     => (int) $t->term_id,
            'name'   => $t->name,
            'slug'   => $t->slug,
            'count'  => (int) $t->count,
            'parent' => (int) $t->parent,
            'image'  => $thumb_url ? array('src' => $thumb_url) : null,
          );
        }
      }

      $response_payload = array(
        'ok'                 => true,
        'filteredByCategory' => ($category_param !== ''),
        'filteredBySearch'   => ($search_param !== ''),
        'cacheVer'           => $cache_ver,
        'products'           => $products,
        'categories'         => $categories,
      );
      set_transient($cache_key, $response_payload, 15 * MINUTE_IN_SECONDS);

      if ($compact_mode && $category_param === '' && $search_param === '' && $per_page_param === 0) {
        zabilo_write_static_catalog_snapshot($response_payload, $cache_ver);
      }

      $resp = rest_ensure_response($response_payload);
      $resp->header('X-Zabilo-Unescaped-Json', '1');
      return $resp;
    },
  ));

  // Output unescaped UTF-8 JSON for /zabilo/v1/catalog (saves ~1.66MB of \u06xx escapes on Persian catalogs)
  add_filter('rest_pre_serve_request', function ($served, $result, $request) {
    if ($served || !($result instanceof WP_REST_Response)) {
      return $served;
    }
    $headers = $result->get_headers();
    if (empty($headers['X-Zabilo-Unescaped-Json'])) {
      return $served;
    }
    $json = wp_json_encode($result->get_data(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (!is_string($json)) {
      return $served;
    }
    echo $json;
    return true;
  }, 10, 3);

  // Validate a single WooCommerce coupon safely without exposing all store coupons
  register_rest_route('zabilo/v1', '/coupons/validate', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      if (!class_exists('WC_Coupon')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }

      $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown';
      $rl_key = 'zabilo_cpn_rl_' . md5($ip);
      $attempts = (int) get_transient($rl_key);
      if ($attempts >= 20) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد تلاش بیش از حد مجاز است. لطفاً کمی صبر کنید.'), 429);
      }
      set_transient($rl_key, $attempts + 1, 300);

      $code = strtoupper(sanitize_text_field((string) $req->get_param('code')));
      if ($code === '') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'کد تخفیف را وارد کنید.'), 400);
      }

      $coupon_id = function_exists('wc_get_coupon_id_by_code') ? wc_get_coupon_id_by_code($code) : 0;
      if (!$coupon_id) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'کد تخفیف وارد شده معتبر نیست یا یافت نشد.'), 404);
      }

      $coupon = new WC_Coupon($coupon_id);
      if (is_callable(array($coupon, 'get_date_expires')) && $coupon->get_date_expires()) {
        if ($coupon->get_date_expires()->getTimestamp() < time()) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'مهلت استفاده از این کد تخفیف به پایان رسیده است.'), 400);
        }
      }
      $usage_limit = (int) $coupon->get_usage_limit();
      if ($usage_limit > 0 && (int) $coupon->get_usage_count() >= $usage_limit) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ظرفیت استفاده از این کد تخفیف تکمیل شده است.'), 400);
      }

      return rest_ensure_response(array(
        'ok'     => true,
        'coupon' => array(
          'code'          => strtoupper((string) $coupon->get_code()),
          'discount_type' => (string) $coupon->get_discount_type(),
          'amount'        => (string) $coupon->get_amount(),
          'free_shipping' => (bool) $coupon->get_free_shipping(),
          'description'   => (string) $coupon->get_description(),
        ),
      ));
    },
  ));

  // Send OTP via FarazSMS (IPPanel Pattern API)
  register_rest_route('zabilo/v1', '/otp/send', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $s = zabilo_get_settings();
      $phone = zabilo_normalize_iran_phone($req->get_param('phone'));
      if (!preg_match('/^09\d{9}$/', $phone)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'شماره موبایل معتبر نیست.'), 400);
      }

      if (empty($s['otp_enabled']) || empty($s['faraz_api_key']) || empty($s['faraz_pattern_code'])) {
        return new WP_REST_Response(array(
          'ok'      => false,
          'message' => 'ارسال پیامک فراز اس‌ام‌اس در تنظیمات افزونه وردپرس (اپلیکیشن زبیلو) فعال یا تکمیل نشده است.',
        ), 400);
      }

      $rate_key = 'zabilo_otp_rl_' . md5($phone);
      if (get_transient($rate_key)) {
        return new WP_REST_Response(array(
          'ok'      => false,
          'message' => 'لطفاً یک دقیقه تا ارسال مجدد کد صبر کنید.',
        ), 429);
      }

      $otp = (string) random_int(100000, 999999);
      $var_name = !empty($s['faraz_pattern_var']) ? sanitize_text_field($s['faraz_pattern_var']) : 'code';
      $api_key = trim((string) $s['faraz_api_key']);
      $line_number = trim((string) $s['faraz_originator']);
      $pattern_code = trim((string) $s['faraz_pattern_code']);

      $response = wp_remote_post('https://api.iranpayamak.com/ws/v1/sms/pattern', array(
        'timeout' => 15,
        'headers' => array(
          'Content-Type' => 'application/json',
          'Accept'       => 'application/json',
          'Api-Key'      => $api_key,
        ),
        'body' => wp_json_encode(array(
          'code'          => $pattern_code,
          'recipient'     => $phone,
          'attributes'    => array(
            $var_name => $otp,
          ),
          'line_number'   => $line_number,
          'number_format' => 'english',
        )),
      ));

      if (is_wp_error($response)) {
        return new WP_REST_Response(array(
          'ok'      => false,
          'message' => 'خطا در اتصال به فراز اس‌ام‌اس: ' . $response->get_error_message(),
        ), 502);
      }

      $code = (int) wp_remote_retrieve_response_code($response);
      $raw_body = wp_remote_retrieve_body($response);
      $parsed_body = json_decode((string) $raw_body, true);
      $api_status = is_array($parsed_body) && isset($parsed_body['status'])
        ? strtolower((string) $parsed_body['status'])
        : '';
      $is_status_failure = $api_status !== '' && !in_array($api_status, array('success', 'ok', 'true', '1'), true);

      if ($code < 200 || $code >= 300 || $is_status_failure) {
        $provider_msg = '';
        if (is_array($parsed_body)) {
          $provider_msg = (string) ($parsed_body['message'] ?? $parsed_body['error_message'] ?? ($parsed_body['meta']['message'] ?? ''));
        }
        return new WP_REST_Response(array(
          'ok'      => false,
          'message' => 'پاسخ نامعتبر از فراز اس‌ام‌اس (کد ' . $code . ')' . ($provider_msg ? ': ' . $provider_msg : '. کلید دسترسی (Api-Key)، کد پترن و شماره خط ارسال‌کننده را بررسی کنید.'),
        ), 502);
      }

      $otp_hmac = hash_hmac('sha256', $phone . '|' . $otp, zabilo_get_signing_secret());
      set_transient('zabilo_otp_' . md5($phone), $otp_hmac, 180);
      delete_transient('zabilo_otp_att_' . md5($phone));
      set_transient($rate_key, 1, 60);

      return rest_ensure_response(array(
        'ok'      => true,
        'message' => 'کد تایید ارسال شد.',
      ));
    },
  ));

  // Verify OTP code and issue signed customer Bearer session token
  register_rest_route('zabilo/v1', '/otp/verify', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $phone = zabilo_normalize_iran_phone($req->get_param('phone'));
      $otp = preg_replace('/\D+/', '', (string) $req->get_param('code'));
      if (!preg_match('/^09\d{9}$/', $phone) || strlen($otp) !== 6) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'شماره یا کد تایید معتبر نیست.'), 400);
      }

      $att_key = 'zabilo_otp_att_' . md5($phone);
      $attempts = (int) get_transient($att_key);
      if ($attempts >= 5) {
        delete_transient('zabilo_otp_' . md5($phone));
        return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد تلاش‌های اشتباه بیش از حد مجاز بود. لطفاً کد جدید دریافت کنید.'), 429);
      }

      $stored_hash = get_transient('zabilo_otp_' . md5($phone));
      $candidate_hash = hash_hmac('sha256', $phone . '|' . $otp, zabilo_get_signing_secret());
      if (!$stored_hash || !hash_equals((string) $stored_hash, $candidate_hash)) {
        set_transient($att_key, $attempts + 1, 180);
        return new WP_REST_Response(array('ok' => false, 'message' => 'کد تایید اشتباه یا منقضی شده است.'), 401);
      }

      delete_transient('zabilo_otp_' . md5($phone));
      delete_transient($att_key);

      $requested_name = sanitize_text_field((string) ($req->get_param('name') ?: ''));
      $existing_before = zabilo_find_user_by_phone($phone);
      $is_new_account = !($existing_before instanceof WP_User);
      $wp_user = zabilo_find_or_create_customer_by_phone($phone, $requested_name, true);
      zabilo_mark_referral_registered($phone);
      $profile = $wp_user instanceof WP_User
        ? zabilo_format_customer_profile($wp_user, $phone)
        : array(
            'name'          => $requested_name !== '' ? $requested_name : 'کاربر زبیلو',
            'phone'         => $phone,
            'email'         => '',
            'avatar'        => '',
            'walletBalance' => 0,
          );
      $needs_profile_name = ($profile['name'] === '' || $profile['name'] === 'کاربر زبیلو');

      $token = zabilo_issue_customer_token($phone);

      return rest_ensure_response(array(
        'ok'        => true,
        'isNewUser' => ($is_new_account || $needs_profile_name),
        'token'     => $token,
        'customer'  => $profile,
      ));
    },
  ));

  // Fetch authenticated customer profile synced with WordPress user
  register_rest_route('zabilo/v1', '/profile', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      if (!($wp_user instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری یافت نشد.'), 404);
      }
      return rest_ensure_response(array(
        'ok'       => true,
        'customer' => zabilo_format_customer_profile($wp_user, $verified_phone),
      ));
    },
  ));

  // Update authenticated customer profile (name, email, avatar, addresses) in WordPress
  register_rest_route('zabilo/v1', '/profile', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      if (!($wp_user instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری یافت نشد.'), 404);
      }

      $name = trim(preg_replace('/\s+/', ' ', sanitize_text_field((string) ($req->get_param('name') ?: ''))));
      $email = trim(sanitize_email((string) ($req->get_param('email') ?: '')));
      $avatar_raw = $req->get_param('avatar');
      $addresses_raw = $req->get_param('addresses');

      $update_args = array('ID' => $wp_user->ID);
      if ($name !== '') {
        $name_len = function_exists('mb_strlen') ? mb_strlen($name, 'UTF-8') : strlen($name);
        if ($name_len < 2 || $name_len > 80) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'نام و نام خانوادگی باید بین ۲ تا ۸۰ کاراکتر باشد.'), 400);
        }
        list($first_name, $last_name) = zabilo_split_full_name($name);
        $update_args['first_name'] = $first_name;
        $update_args['last_name'] = $last_name;
        $update_args['display_name'] = $name;
        update_user_meta($wp_user->ID, 'billing_first_name', $first_name);
        update_user_meta($wp_user->ID, 'billing_last_name', $last_name);
      }

      if ($email !== '') {
        if (!is_email($email)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'فرمت ایمیل واردشده معتبر نیست.'), 400);
        }
        $existing_owner = email_exists($email);
        if ($existing_owner && (int) $existing_owner !== (int) $wp_user->ID) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'این ایمیل قبلاً برای کاربر دیگری ثبت شده است.'), 409);
        }
        $update_args['user_email'] = $email;
        update_user_meta($wp_user->ID, 'billing_email', $email);
        delete_user_meta($wp_user->ID, '_zabilo_placeholder_email');
      }

      if ($avatar_raw !== null) {
        $clean_avatar = zabilo_sanitize_avatar_value((string) $avatar_raw);
        if ($clean_avatar !== '') {
          update_user_meta($wp_user->ID, '_zabilo_avatar', $clean_avatar);
        } else {
          delete_user_meta($wp_user->ID, '_zabilo_avatar');
        }
      }

      if (is_array($addresses_raw)) {
        $existing_addresses = zabilo_get_customer_addresses($wp_user);
        if (!zabilo_validate_addresses_have_coords($addresses_raw, $existing_addresses)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'برای ذخیره آدرس جدید یا ویرایش‌شده، ثبت موقعیت دقیق روی نقشه الزامی است.'), 400);
        }
        zabilo_save_customer_addresses($wp_user, $addresses_raw);
      }

      $res = wp_update_user($update_args);
      if (is_wp_error($res)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'خطا در بروزرسانی پروفایل کاربری.'), 500);
      }

      $fresh_user = get_userdata($wp_user->ID);
      return rest_ensure_response(array(
        'ok'       => true,
        'customer' => zabilo_format_customer_profile($fresh_user, $verified_phone),
      ));
    },
  ));

  // Fetch and sync authenticated customer's saved delivery addresses with WordPress user
  register_rest_route('zabilo/v1', '/addresses', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      if (!($wp_user instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری یافت نشد.'), 404);
      }
      return rest_ensure_response(array(
        'ok'        => true,
        'addresses' => zabilo_get_customer_addresses($wp_user),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/addresses', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      if (!($wp_user instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری یافت نشد.'), 404);
      }
      $raw_list = $req->get_param('addresses');
      if (!is_array($raw_list)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'لیست آدرس‌ها نامعتبر است.'), 400);
      }
      $existing_addresses = zabilo_get_customer_addresses($wp_user);
      if (!zabilo_validate_addresses_have_coords($raw_list, $existing_addresses)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'برای ذخیره آدرس جدید یا ویرایش‌شده، ثبت موقعیت دقیق روی نقشه الزامی است.'), 400);
      }
      $saved = zabilo_save_customer_addresses($wp_user, $raw_list);
      return rest_ensure_response(array(
        'ok'        => true,
        'addresses' => $saved,
      ));
    },
  ));

  // Fetch authenticated customer's own WooCommerce orders ONLY (HPOS + legacy postmeta safe)
  register_rest_route('zabilo/v1', '/orders', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_orders')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }

      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $alt_phone = '+98' . substr($verified_phone, 1);
      $no_zero = substr($verified_phone, 1);
      $phone_variants = array($verified_phone, $alt_phone, $no_zero);
      $wp_user = zabilo_find_user_by_phone($verified_phone);

      $orders_by_id = array();

      if ($wp_user instanceof WP_User) {
        $by_customer = wc_get_orders(array(
          'limit'       => 30,
          'customer_id' => (int) $wp_user->ID,
          'orderby'     => 'date',
          'order'       => 'DESC',
        ));
        foreach ((array) $by_customer as $ord) {
          if ($ord instanceof WC_Order) {
            $orders_by_id[(int) $ord->get_id()] = $ord;
          }
        }
      }

      foreach ($phone_variants as $candidate_phone) {
        $by_billing_phone = wc_get_orders(array(
          'limit'         => 25,
          'billing_phone' => $candidate_phone,
          'orderby'       => 'date',
          'order'         => 'DESC',
        ));
        foreach ((array) $by_billing_phone as $ord) {
          if ($ord instanceof WC_Order) {
            $orders_by_id[(int) $ord->get_id()] = $ord;
          }
        }
      }

      $by_legacy_meta = wc_get_orders(array(
        'limit'      => 25,
        'orderby'    => 'date',
        'order'      => 'DESC',
        'meta_query' => array(
          array(
            'key'     => '_billing_phone',
            'value'   => $phone_variants,
            'compare' => 'IN',
          ),
        ),
      ));
      foreach ((array) $by_legacy_meta as $ord) {
        if ($ord instanceof WC_Order) {
          $orders_by_id[(int) $ord->get_id()] = $ord;
        }
      }

      $merged = array_values($orders_by_id);
      usort($merged, function ($a, $b) {
        $da = $a->get_date_created();
        $db = $b->get_date_created();
        $ta = $da ? $da->getTimestamp() : 0;
        $tb = $db ? $db->getTimestamp() : 0;
        return $tb - $ta;
      });
      $merged = array_slice($merged, 0, 30);

      $formatted = array();
      foreach ($merged as $order) {
        $formatted[] = zabilo_format_wc_order_for_app($order);
      }

      return rest_ensure_response(array(
        'ok'     => true,
        'orders' => $formatted,
      ));
    },
  ));

  // Create a verified WooCommerce order with server-side prices, shipping fees, and coupons
  register_rest_route('zabilo/v1', '/orders', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_create_order') || !function_exists('wc_get_product')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }

      global $wpdb;
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $order_lock_name = 'zabilo_ord_' . md5($verified_phone);
      $got_order_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 2)', $order_lock_name));
      if ((string) $got_order_lock !== '1') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش قبلی شما در حال ثبت است. لطفاً چند لحظه صبر کنید.'), 429);
      }

      try {
        $rate_key = 'zabilo_ord_rl_' . md5($verified_phone);
        if (get_transient($rate_key)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'لطفاً چند لحظه پیش از ثبت سفارش جدید صبر کنید.'), 429);
        }

        $items_input = $req->get_param('items');
        if (!is_array($items_input) || count($items_input) === 0 || count($items_input) > 50) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'سبد خرید خالی یا نامعتبر است.'), 400);
        }

        $address_input = $req->get_param('address');
        if (!is_array($address_input) || empty($address_input['addressLine'])) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'آدرس تحویل الزامی است.'), 400);
        }
        $valid_coords = zabilo_extract_valid_coords($address_input['lat'] ?? null, $address_input['lng'] ?? null);
        if (!is_array($valid_coords)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'برای ثبت سفارش و مسیریابی پیک، ارسال موقعیت دقیق روی نقشه الزامی است.'), 400);
        }

        $idem_key = sanitize_text_field((string) ($req->get_param('idempotencyKey') ?: ''));
        $idem_transient_key = $idem_key !== '' ? ('zabilo_ord_idem_' . md5($verified_phone . '|' . $idem_key)) : '';
        if ($idem_transient_key !== '') {
          $existing_order_id = absint(get_transient($idem_transient_key));
          if ($existing_order_id > 0) {
            $existing_order = wc_get_order($existing_order_id);
            if ($existing_order instanceof WC_Order) {
              $existing_uid = (int) $existing_order->get_customer_id();
              return rest_ensure_response(array(
                'ok'            => true,
                'order'         => zabilo_format_wc_order_for_app($existing_order),
                'walletBalance' => $existing_uid > 0 ? zabilo_get_user_wallet_balance($existing_uid) : 0,
              ));
            }
          }
        }

        $slot_input = $req->get_param('deliverySlot');
        $shipping_method = sanitize_text_field((string) ($req->get_param('shippingMethod') ?: 'standard'));
        if (!in_array($shipping_method, array('standard', 'express', 'cold_chain'), true)) {
          $shipping_method = 'standard';
        }

        $s = zabilo_get_settings();
        $slot_id = is_array($slot_input) ? sanitize_key((string) ($slot_input['id'] ?? '')) : '';
        $matched_slot = null;
        if ($slot_id !== '') {
          foreach ((array) $s['slots'] as $cfg_slot) {
            if (is_array($cfg_slot) && ($cfg_slot['id'] ?? '') === $slot_id) {
              $matched_slot = $cfg_slot;
              break;
            }
          }
        }
        if (!is_array($matched_slot)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'بازه زمانی انتخاب‌شده معتبر نیست. لطفاً بازه تحویل را مجدداً انتخاب کنید.'), 400);
        }

        // Validate cart items and shipping rules before creating the WooCommerce order
        $resolved_items = array();
        $scheduled_only_cats = array_values(array_filter(array_map(function ($v) {
          return strtolower(trim((string) $v));
        }, explode(',', (string) ($s['scheduled_only_categories'] ?? '')))));
        $has_scheduled_only_items = false;

        foreach ($items_input as $entry) {
          if (!is_array($entry)) continue;
          $pid = isset($entry['productId']) ? absint($entry['productId']) : 0;
          $qty = isset($entry['quantity']) ? max(1, min(99, absint($entry['quantity']))) : 1;
          $product = $pid > 0 ? wc_get_product($pid) : null;
          if (!$product || $product->get_status() !== 'publish') {
            continue;
          }
          if (!$product->is_in_stock()) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'محصول «' . $product->get_name() . '» در حال حاضر ناموجود است.'), 409);
          }
          if (!empty($scheduled_only_cats) && !$has_scheduled_only_items) {
            $term_ids = $product->get_category_ids();
            foreach ((array) $term_ids as $tid) {
              $term = get_term((int) $tid, 'product_cat');
              if ($term && !is_wp_error($term)) {
                $t_slug = strtolower((string) $term->slug);
                $t_name = strtolower((string) $term->name);
                if (in_array($t_slug, $scheduled_only_cats, true) || in_array($t_name, $scheduled_only_cats, true)) {
                  $has_scheduled_only_items = true;
                  break;
                }
              }
            }
          }
          $resolved_items[] = array('product' => $product, 'qty' => $qty);
        }

        if (empty($resolved_items)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'محصول معتبری در سبد خرید یافت نشد.'), 400);
        }

        if ($shipping_method === 'express' && (empty($s['express_enabled']) || $has_scheduled_only_items)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'ارسال سریع برای اقلام سبد خرید یا در تنظیمات فروشگاه فعال نیست.'), 422);
        }

        $allowed_methods = !empty($matched_slot['allowedShippingMethods']) && is_array($matched_slot['allowedShippingMethods'])
          ? $matched_slot['allowedShippingMethods']
          : array('standard');
        if (!in_array($shipping_method, $allowed_methods, true)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'بازه انتخاب‌شده با روش ارسال هماهنگ نیست.'), 422);
        }
        if ($shipping_method === 'express' && empty($matched_slot['isExpress']) && empty($matched_slot['isSameDay'])) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'برای پیک سریع باید بازه ارسال سریع را انتخاب کنید.'), 422);
        }
        if ($shipping_method === 'standard' && !empty($matched_slot['isExpress'])) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'برای این بازه باید روش ارسال سریع را انتخاب کنید.'), 422);
        }

        $tehran_now = zabilo_tehran_today_info(0);
        $is_same_day = !empty($matched_slot['isSameDay']);
        $delivery_date_info = $is_same_day ? $tehran_now : zabilo_tehran_today_info(1);
        $cutoff_hour = (int) ($s['same_day_cutoff_hour'] ?? 20);
        $start_hour = (int) ($matched_slot['startHour'] ?? 0);
        $end_hour = (int) ($matched_slot['endHour'] ?? 0);

        if ($is_same_day) {
          if ($tehran_now['hour'] >= $cutoff_hour) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'مهلت ثبت سفارش برای تحویل امروز به پایان رسیده است. لطفاً بازه فردا را انتخاب کنید.'), 422);
          }
          if (!empty($matched_slot['isExpress']) && $end_hour > 0 && $tehran_now['hour'] >= $end_hour) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'بازه ارسال سریع برای امروز به پایان رسیده است.'), 422);
          }
          if (empty($matched_slot['isExpress']) && $start_hour > 0 && $tehran_now['hour'] >= $start_hour) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'زمان شروع بازه انتخابی گذشته است. لطفاً بازه دیگری را انتخاب کنید.'), 422);
          }
        }

        $payment_method = strtolower(trim(sanitize_text_field((string) ($req->get_param('paymentMethod') ?: 'online'))));
        if ($payment_method === 'cod') {
          return new WP_REST_Response(array('ok' => false, 'message' => 'پرداخت درب منزل غیرفعال شده است. لطفاً پرداخت آنلاین یا کیف پول را انتخاب کنید.'), 400);
        }
        if (!in_array($payment_method, array('online', 'wallet'), true)) {
          $payment_method = 'online';
        }
        $requested_gateway = strtolower(trim(sanitize_text_field((string) ($req->get_param('paymentGateway') ?: ''))));
        if (!in_array($requested_gateway, array('aqayepardakht', 'zarinpal', 'behpardakht'), true)) {
          $requested_gateway = '';
        }
        $use_wallet = !empty($req->get_param('useWallet')) || $payment_method === 'wallet';
        $requested_loyalty_points = max(0, (int) floor((float) $req->get_param('loyaltyPointsToRedeem')));

        $customer_name = sanitize_text_field((string) ($req->get_param('customerName') ?: 'کاربر زبیلو'));
        $customer_note = sanitize_textarea_field((string) ($req->get_param('customerNote') ?: ''));
        $is_other_recipient = !empty($req->get_param('isOtherRecipient'));
        $recipient_name = sanitize_text_field((string) ($req->get_param('recipientName') ?: ''));
        $recipient_phone = zabilo_normalize_iran_phone($req->get_param('recipientPhone'));
        if ($is_other_recipient && $recipient_name !== '' && preg_match('/^09\d{9}$/', $recipient_phone)) {
          $recipient_note_line = 'تحویل به شخص دیگر: ' . $recipient_name . ' — ' . $recipient_phone;
          $customer_note = $customer_note !== '' ? ($customer_note . "\n" . $recipient_note_line) : $recipient_note_line;
        } else {
          $is_other_recipient = false;
        }
        $coupon_code = strtoupper(sanitize_text_field((string) ($req->get_param('couponCode') ?: '')));

        $slot_lock_name = 'zabilo_slot_' . md5($slot_id . '|' . $delivery_date_info['ymd']);
        $got_slot_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 3)', $slot_lock_name));
        if ((string) $got_slot_lock !== '1') {
          return new WP_REST_Response(array('ok' => false, 'message' => 'ترافیک ثبت سفارش در این بازه بالاست. لطفاً چند لحظه دیگر تلاش کنید.'), 429);
        }

        $debited_wallet_uid = 0;
        $debited_wallet_amt = 0;
        $debited_loyalty_uid = 0;
        $debited_loyalty_pts = 0;
        $order = null;

        try {
          $max_orders = max(0, (int) ($matched_slot['maxOrders'] ?? 0));
          if ($max_orders > 0 && zabilo_count_slot_orders($slot_id, $delivery_date_info['ymd']) >= $max_orders) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'ظرفیت ثبت سفارش در این بازه زمانی تکمیل شده است. لطفاً بازه دیگری را انتخاب کنید.'), 409);
          }

          // Set rate-limit once order creation is actually starting
          set_transient($rate_key, 1, 8);

          $order = wc_create_order();
          if (is_wp_error($order)) {
            delete_transient($rate_key);
            return new WP_REST_Response(array('ok' => false, 'message' => 'خطا در ایجاد سفارش ووکامرس.'), 500);
          }

          $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone, $customer_name);
          if ($wp_user instanceof WP_User) {
            $order->set_customer_id((int) $wp_user->ID);
          }

          $subtotal = 0;
          foreach ($resolved_items as $entry) {
            $order->add_product($entry['product'], $entry['qty']);
            $subtotal += ((float) $entry['product']->get_price()) * $entry['qty'];
          }

          $name_parts = preg_split('/\s+/', trim($customer_name));
          $first_name = !empty($name_parts[0]) ? $name_parts[0] : 'کاربر';
          $last_name = count($name_parts) > 1 ? implode(' ', array_slice($name_parts, 1)) : 'زبیلو';

          $billing_email = ($wp_user instanceof WP_User && get_user_meta($wp_user->ID, '_zabilo_placeholder_email', true) !== '1' && is_email($wp_user->user_email))
            ? $wp_user->user_email
            : '';

          $order->set_address(array(
            'first_name' => $first_name,
            'last_name'  => $last_name,
            'phone'      => $verified_phone,
            'email'      => $billing_email,
            'address_1'  => sanitize_text_field((string) $address_input['addressLine']),
            'city'       => sanitize_text_field((string) ($address_input['city'] ?? '')),
            'postcode'   => sanitize_text_field((string) ($address_input['postalCode'] ?? '')),
            'country'    => 'IR',
          ), 'billing');

          $order->set_address(array(
            'first_name' => $first_name,
            'last_name'  => $last_name,
            'address_1'  => sanitize_text_field((string) $address_input['addressLine']),
            'city'       => sanitize_text_field((string) ($address_input['city'] ?? '')),
            'postcode'   => sanitize_text_field((string) ($address_input['postalCode'] ?? '')),
            'country'    => 'IR',
          ), 'shipping');

          $free_threshold = (int) $s['free_shipping_threshold'];
          $base_fee = ($free_threshold > 0 && $subtotal >= $free_threshold) ? 0 : (int) $s['standard_delivery_fee'];
          $express_fee = ($shipping_method === 'express' && !empty($s['express_enabled'])) ? (int) $s['express_delivery_fee'] : 0;

          $slot_extra = max(0, (int) ($matched_slot['extraFee'] ?? 0));
          $delivery_window_label = trim(($matched_slot['dayLabel'] ?? '') . ' · ' . $delivery_date_info['jalali_label'] . ' (' . ($matched_slot['timeLabel'] ?? '') . ')');

          if ($coupon_code !== '') {
            $coupon_result = $order->apply_coupon($coupon_code);
            if (!is_wp_error($coupon_result) && class_exists('WC_Coupon')) {
              $c = new WC_Coupon($coupon_code);
              if ($c->get_free_shipping()) {
                $base_fee = 0;
              }
            }
          }

          $total_shipping = max(0, $base_fee + $express_fee + $slot_extra);
          $shipping_item = new WC_Order_Item_Shipping();
          $shipping_item->set_method_title($shipping_method === 'express' ? 'پیک سریع زبیلو' : 'ارسال استاندارد زبیلو');
          $shipping_item->set_total($total_shipping);
          $order->add_item($shipping_item);

          $payment_titles = array(
            'online' => 'پرداخت آنلاین بانکی',
            'wallet' => 'کیف پول زبیلو',
          );
          $order->set_payment_method($payment_method);
          $order->set_payment_method_title($payment_titles[$payment_method] ?? 'پرداخت آنلاین');
          if ($customer_note !== '') {
            $order->set_customer_note($customer_note);
          }

          $order->update_meta_data('_zabilo_source', 'mobile_app');
          $order->update_meta_data('_zabilo_slot_id', $slot_id);
          $order->update_meta_data('_zabilo_delivery_date', $delivery_date_info['ymd']);
          $order->update_meta_data('_zabilo_delivery_date_jalali', $delivery_date_info['jalali']);
          $order->update_meta_data('_zabilo_delivery_date_jalali_label', $delivery_date_info['jalali_label']);
          $order->update_meta_data('_zabilo_delivery_start_hour', (string) $start_hour);
          $order->update_meta_data('_zabilo_delivery_end_hour', (string) $end_hour);
          $order->update_meta_data('_zabilo_delivery_window', $delivery_window_label);
          $order->update_meta_data('_zabilo_shipping_method', $shipping_method);
          $sub_policy = sanitize_key((string) ($req->get_param('substitutionPolicy') ?: 'call_first'));
          if (!in_array($sub_policy, array('call_first', 'replace_similar', 'refund_wallet'), true)) {
            $sub_policy = 'call_first';
          }
          $order->update_meta_data('_zabilo_substitution_policy', $sub_policy);
          if ($is_other_recipient) {
            $order->update_meta_data('_zabilo_is_other_recipient', '1');
            $order->update_meta_data('_zabilo_recipient_name', $recipient_name);
            $order->update_meta_data('_zabilo_recipient_phone', $recipient_phone);
          }
          zabilo_ensure_order_delivery_code($order);

          $lat_str = number_format($valid_coords['lat'], 6, '.', '');
          $lng_str = number_format($valid_coords['lng'], 6, '.', '');
          $order->update_meta_data('_zabilo_delivery_lat', $lat_str);
          $order->update_meta_data('_zabilo_delivery_lng', $lng_str);
          $order->update_meta_data('_zabilo_map_url', 'https://maps.google.com/?q=' . $lat_str . ',' . $lng_str);

          $bundle_eval = zabilo_evaluate_order_bundle_discount($resolved_items, $s);
          $bundle_discount = min((int) ($bundle_eval['discount'] ?? 0), max(0, (int) round($subtotal)));
          if ($bundle_discount > 0) {
            $bundle_fee = new WC_Order_Item_Fee();
            $bundle_fee->set_name('تخفیف پکیج: ' . ($bundle_eval['title'] ?: 'پکیج اقتصادی'));
            $bundle_fee->set_tax_status('none');
            $bundle_fee->set_amount(-$bundle_discount);
            $bundle_fee->set_total(-$bundle_discount);
            $order->add_item($bundle_fee);
            $order->update_meta_data('_zabilo_bundle_discount', (string) $bundle_discount);
            if (!empty($bundle_eval['id'])) {
              $order->update_meta_data('_zabilo_bundle_id', (string) $bundle_eval['id']);
            }
          }

          $order->calculate_totals();

          // Server-side Loyalty Club point redemption (strictly independent of wallet & cashback)
          if ($requested_loyalty_points > 0 && function_exists('zabilo_loyalty_evaluate_redemption')) {
            if (!($wp_user instanceof WP_User)) {
              $order->delete(true);
              return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری برای استفاده از امتیاز یافت نشد.'), 400);
            }
            $loyalty_subtotal_basis = max(0, (int) round($subtotal - $bundle_discount));
            $loyalty_bal = zabilo_loyalty_get_balance($wp_user->ID);
            $loyalty_eval = zabilo_loyalty_evaluate_redemption($requested_loyalty_points, $loyalty_bal, $loyalty_subtotal_basis);
            if (empty($loyalty_eval['ok']) || (int) ($loyalty_eval['points'] ?? 0) <= 0 || (int) ($loyalty_eval['discountToman'] ?? 0) <= 0) {
              $order->delete(true);
              return new WP_REST_Response(array(
                'ok'      => false,
                'message' => !empty($loyalty_eval['message']) ? $loyalty_eval['message'] : 'تعداد امتیاز انتخاب‌شده معتبر نیست.',
              ), 422);
            }
            $loy_pts = (int) $loyalty_eval['points'];
            $loy_discount = (int) $loyalty_eval['discountToman'];
            $loy_oid = (int) $order->get_id();
            $loy_idem = $idem_key !== ''
              ? ('loy_idem_' . md5($verified_phone . '|' . $idem_key))
              : ($loy_oid > 0 ? ('loyalty_redeem_order_' . $loy_oid) : ('loyalty_redeem_' . wp_generate_password(10, false, false)));

            $loy_debit_res = zabilo_loyalty_debit_points(
              $wp_user->ID,
              $loy_pts,
              'مصرف امتیاز باشگاه مشتریان در سفارش #' . $order->get_order_number(),
              array(
                'type'            => 'redeem',
                'source'          => 'order',
                'order_id'        => $loy_oid,
                'discount_toman'  => $loy_discount,
                'idempotency_key' => $loy_idem,
              )
            );
            if (is_wp_error($loy_debit_res)) {
              $order->delete(true);
              $err_data = $loy_debit_res->get_error_data();
              $err_status = (is_array($err_data) && !empty($err_data['status'])) ? (int) $err_data['status'] : 409;
              return new WP_REST_Response(array('ok' => false, 'message' => $loy_debit_res->get_error_message()), $err_status);
            }

            $debited_loyalty_uid = (int) $wp_user->ID;
            $debited_loyalty_pts = $loy_pts;

            $loyalty_fee = new WC_Order_Item_Fee();
            $loyalty_fee->set_name('تخفیف امتیاز باشگاه مشتریان (' . number_format($loy_pts) . ' امتیاز)');
            $loyalty_fee->set_tax_status('none');
            $loyalty_fee->set_amount(-$loy_discount);
            $loyalty_fee->set_total(-$loy_discount);
            $order->add_item($loyalty_fee);
            $order->update_meta_data('_zabilo_loyalty_redeemed_points', (string) $loy_pts);
            $order->update_meta_data('_zabilo_loyalty_redeemed_discount', (string) $loy_discount);
            $order->calculate_totals();
          }

          if (function_exists('zabilo_calculate_order_cashback')) {
            $cashback_eval = zabilo_calculate_order_cashback($subtotal);
            if (!empty($cashback_eval['eligible']) && (int) ($cashback_eval['amount'] ?? 0) > 0) {
              $order->update_meta_data('_zabilo_cashback_amount', (string) (int) $cashback_eval['amount']);
              $order->update_meta_data('_zabilo_cashback_percent', (string) $cashback_eval['percent']);
              $order->update_meta_data('_zabilo_cashback_expiry_days', (string) (int) $cashback_eval['expiryDays']);
            }
          }

          $payable_before_wallet = max(0, (int) round((float) $order->get_total()));
          $wallet_used = 0;

          if ($use_wallet && $payable_before_wallet > 0) {
            if (!($wp_user instanceof WP_User)) {
              $order->delete(true);
              return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری برای استفاده از کیف پول یافت نشد.'), 400);
            }

            $actual_wallet = zabilo_get_user_wallet_balance($wp_user->ID);
            $wallet_used = min($actual_wallet, $payable_before_wallet);

            if ($payment_method === 'wallet' && $wallet_used < $payable_before_wallet) {
              $order->delete(true);
              return new WP_REST_Response(array('ok' => false, 'message' => 'موجودی کیف پول شما برای پرداخت کامل این سفارش کافی نیست.'), 400);
            }
          }

          $remaining_after_wallet = max(0, $payable_before_wallet - $wallet_used);
          $needs_online_gateway = ($remaining_after_wallet > 0 && $payment_method === 'online');
          $selected_gateway = '';

          if ($needs_online_gateway) {
            $ap_ready = zabilo_aqayepardakht_is_ready($s);
            $zp_ready = zabilo_zarinpal_is_ready($s);
            $bp_ready = zabilo_behpardakht_is_ready($s);
            if ($requested_gateway === 'zarinpal') {
              if (!$zp_ready) {
                $order->delete(true);
                return new WP_REST_Response(array('ok' => false, 'message' => 'درگاه پرداخت آنلاین زرین‌پال در حال حاضر غیرفعال است.'), 422);
              }
              $selected_gateway = 'zarinpal';
            } elseif ($requested_gateway === 'behpardakht') {
              if (!$bp_ready) {
                $order->delete(true);
                return new WP_REST_Response(array('ok' => false, 'message' => 'درگاه پرداخت آنلاین به‌پرداخت ملت در حال حاضر غیرفعال است.'), 422);
              }
              $selected_gateway = 'behpardakht';
            } elseif ($requested_gateway === 'aqayepardakht') {
              if (!$ap_ready) {
                $order->delete(true);
                return new WP_REST_Response(array('ok' => false, 'message' => 'درگاه پرداخت آنلاین آقای پرداخت در حال حاضر غیرفعال است.'), 422);
              }
              $selected_gateway = 'aqayepardakht';
            } elseif ($ap_ready) {
              $selected_gateway = 'aqayepardakht';
            } elseif ($zp_ready) {
              $selected_gateway = 'zarinpal';
            } elseif ($bp_ready) {
              $selected_gateway = 'behpardakht';
            } else {
              $order->delete(true);
              return new WP_REST_Response(array('ok' => false, 'message' => 'درگاه پرداخت آنلاین در حال حاضر غیرفعال است.'), 422);
            }
            if ($remaining_after_wallet < 1000 || $remaining_after_wallet > 400000000) {
              $order->delete(true);
              return new WP_REST_Response(array('ok' => false, 'message' => 'مبلغ قابل پرداخت آنلاین باید بین ۱,۰۰۰ تا ۴۰۰,۰۰۰,۰۰۰ تومان باشد.'), 422);
            }
          }

          if ($wallet_used > 0 && $wp_user instanceof WP_User) {
            $wallet_fee = new WC_Order_Item_Fee();
            $wallet_fee->set_name('کسر از کیف پول زبیلو');
            $wallet_fee->set_tax_status('none');
            $wallet_fee->set_amount(-$wallet_used);
            $wallet_fee->set_total(-$wallet_used);
            $order->add_item($wallet_fee);
            $order->calculate_totals();

            $oid_int = (int) $order->get_id();
            $debit_idem = $idem_key !== ''
              ? ('ord_idem_' . md5($verified_phone . '|' . $idem_key))
              : ($oid_int > 0 ? ('order_debit_' . $oid_int) : ('order_debit_' . wp_generate_password(10, false, false)));

            $wallet_res = zabilo_debit_user_wallet(
              $wp_user->ID,
              $wallet_used,
              $wallet_used >= $payable_before_wallet
                ? ('پرداخت کامل سفارش #' . $order->get_order_number())
                : ('کسر بخشی از مبلغ سفارش #' . $order->get_order_number()),
              (int) $order->get_id(),
              $debit_idem
            );
            if (is_wp_error($wallet_res)) {
              $order->delete(true);
              $err_data = $wallet_res->get_error_data();
              $err_status = (is_array($err_data) && !empty($err_data['status'])) ? (int) $err_data['status'] : 400;
              return new WP_REST_Response(array('ok' => false, 'message' => $wallet_res->get_error_message()), $err_status);
            }

            $debited_wallet_uid = (int) $wp_user->ID;
            $debited_wallet_amt = (int) $wallet_used;

            $order->update_meta_data('_zabilo_wallet_used', (string) $wallet_used);

            if ($remaining_after_wallet === 0) {
              $order->set_payment_method('wallet');
              $order->set_payment_method_title('کیف پول زبیلو');
              $order->update_meta_data('_zabilo_payment_channel', 'wallet');
              $order->set_date_paid(time());
            } else {
              $order->set_payment_method('online');
              $order->set_payment_method_title('پرداخت آنلاین (مابقی پس از کسر کیف پول)');
              $order->update_meta_data('_zabilo_payment_channel', 'online');
            }
          } else {
            $order->update_meta_data('_zabilo_payment_channel', $payment_method);
            if ($payment_method === 'online') {
              if ($selected_gateway === 'zarinpal') {
                $zp_title = sanitize_text_field((string) ($s['zarinpal_title'] ?? 'درگاه پرداخت آنلاین زرین‌پال'));
                $order->set_payment_method('online');
                $order->set_payment_method_title($zp_title ?: 'درگاه پرداخت آنلاین زرین‌پال');
              } elseif ($selected_gateway === 'behpardakht') {
                $bp_title = sanitize_text_field((string) ($s['behpardakht_title'] ?? 'درگاه پرداخت آنلاین به‌پرداخت ملت'));
                $order->set_payment_method('online');
                $order->set_payment_method_title($bp_title ?: 'درگاه پرداخت آنلاین به‌پرداخت ملت');
              } else {
                $ap_title = sanitize_text_field((string) ($s['aqayepardakht_title'] ?? 'درگاه پرداخت آنلاین آقای پرداخت'));
                $order->set_payment_method('online');
                $order->set_payment_method_title($ap_title ?: 'درگاه پرداخت آنلاین آقای پرداخت');
              }
            }
          }

          $payment_session = null;
          if ($needs_online_gateway) {
            if ($selected_gateway === 'zarinpal') {
              $order->update_status('pending', 'در انتظار پرداخت آنلاین از طریق درگاه زرین‌پال');
              $order->save();

              $zp_create = zabilo_zarinpal_create_transaction(
                $order,
                $remaining_after_wallet,
                (string) ($req->get_param('paymentReturnUrl') ?: '')
              );
              if (is_wp_error($zp_create)) {
                throw new \RuntimeException($zp_create->get_error_message(), 422);
              }
              $payment_session = $zp_create;
            } elseif ($selected_gateway === 'behpardakht') {
              $order->update_status('pending', 'در انتظار پرداخت آنلاین از طریق درگاه به‌پرداخت ملت');
              $order->save();

              $bp_create = zabilo_behpardakht_create_transaction(
                $order,
                $remaining_after_wallet,
                (string) ($req->get_param('paymentReturnUrl') ?: '')
              );
              if (is_wp_error($bp_create)) {
                throw new \RuntimeException($bp_create->get_error_message(), 422);
              }
              $payment_session = $bp_create;
            } else {
              $order->update_status('pending', 'در انتظار پرداخت آنلاین از طریق درگاه آقای پرداخت');
              $order->save();

              $ap_create = zabilo_aqayepardakht_create_transaction(
                $order,
                $remaining_after_wallet,
                (string) ($req->get_param('paymentReturnUrl') ?: '')
              );
              if (is_wp_error($ap_create)) {
                throw new \RuntimeException($ap_create->get_error_message(), 422);
              }
              $payment_session = $ap_create;
            }
          } else {
            $order->update_status('processing', 'ثبت‌شده از طریق اپلیکیشن زبیلو');
            $order->save();
          }
        } catch (\Throwable $e) {
          $failed_oid = ($order instanceof WC_Order) ? (int) $order->get_id() : 0;
          if ($debited_wallet_uid > 0 && $debited_wallet_amt > 0) {
            zabilo_credit_user_wallet(
              $debited_wallet_uid,
              $debited_wallet_amt,
              'بازگشت خودکار وجه به دلیل خطا در ثبت نهایی سفارش',
              'refund',
              $failed_oid,
              'refund_ord_' . ($failed_oid > 0 ? $failed_oid : wp_generate_password(8, false, false))
            );
          }
          if ($debited_loyalty_uid > 0 && $debited_loyalty_pts > 0 && function_exists('zabilo_loyalty_credit_points')) {
            zabilo_loyalty_credit_points(
              $debited_loyalty_uid,
              $debited_loyalty_pts,
              'بازگشت خودکار امتیاز به دلیل خطا در ثبت نهایی سفارش',
              'restore',
              array(
                'source'          => 'refund',
                'order_id'        => $failed_oid,
                'idempotency_key' => 'loyalty_rollback_' . ($failed_oid > 0 ? $failed_oid : wp_generate_password(8, false, false)),
              )
            );
          }
          if ($order instanceof WC_Order) {
            $order->delete(true);
          }
          $code = (int) $e->getCode() === 422 ? 422 : 500;
          $msg = $code === 422 && $e->getMessage() !== ''
            ? $e->getMessage()
            : 'خطا در ثبت نهایی سفارش. مبلغی از کیف پول کسر نشده است.';
          return new WP_REST_Response(array('ok' => false, 'message' => $msg), $code);
        } finally {
          $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $slot_lock_name));
        }

        if (!$needs_online_gateway) {
          zabilo_maybe_reward_referral_on_first_order($order);
        }

        if ($wp_user instanceof WP_User && is_array($address_input)) {
          zabilo_upsert_order_address_for_user($wp_user, $address_input);
        }

        if ($idem_transient_key !== '') {
          set_transient($idem_transient_key, (int) $order->get_id(), 120);
        }

        $resp_payload = array(
          'ok'             => true,
          'order'          => zabilo_format_wc_order_for_app($order),
          'walletBalance'  => $wp_user instanceof WP_User ? zabilo_get_user_wallet_balance($wp_user->ID) : 0,
          'loyaltyBalance' => ($wp_user instanceof WP_User && function_exists('zabilo_loyalty_get_balance')) ? zabilo_loyalty_get_balance($wp_user->ID) : 0,
        );
        if (is_array($payment_session)) {
          $resp_payload['payment'] = $payment_session;
        }
        return rest_ensure_response($resp_payload);
      } finally {
        $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $order_lock_name));
      }
    },
  ));

  // Aqayepardakht REST callback alias + authenticated payment status, retry, and pending cancellation
  register_rest_route('zabilo/v1', '/payment/aqayepardakht/callback', array(
    'methods'             => 'GET, POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $oid = absint($req->get_param('oid'));
      $sig = sanitize_text_field((string) $req->get_param('sig'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_ap_nonce') : '';
      $expected = $nonce !== '' ? zabilo_aqayepardakht_sign($oid, $nonce, 'callback') : '';
      if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'امضای بازگشت پرداخت نامعتبر است.'), 403);
      }
      $res = zabilo_aqayepardakht_verify_order(
        $order,
        (string) $req->get_param('transid'),
        $req->get_param('status'),
        array(
          'tracking_number' => (string) $req->get_param('tracking_number'),
          'cardnumber'      => (string) $req->get_param('cardnumber'),
          'bank'            => (string) $req->get_param('bank'),
        )
      );
      if (is_wp_error($res)) {
        return new WP_REST_Response(array('ok' => false, 'message' => $res->get_error_message()), 400);
      }
      $verified_order = $res['order'] instanceof WC_Order ? $res['order'] : $order;
      return rest_ensure_response(array(
        'ok'      => !empty($res['ok']),
        'message' => (string) ($res['message'] ?? ''),
        'order'   => zabilo_format_wc_order_for_app($verified_order),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/payment/aqayepardakht/status', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $oid = absint($req->get_param('orderId'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      if (!($order instanceof WC_Order)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
      }
      $wp_user = zabilo_find_user_by_phone($verified_phone);
      $ord_phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
      $owns = ($wp_user instanceof WP_User && (int) $order->get_customer_id() === (int) $wp_user->ID)
        || ($ord_phone !== '' && $ord_phone === $verified_phone);
      if (!$owns) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'دسترسی به این سفارش مجاز نیست.'), 403);
      }

      // If still pending and has an active gateway transaction, perform a live verify check safely
      if ($order->get_status() === 'pending' && !$order->is_paid()) {
        $gw_provider = (string) $order->get_meta('_zabilo_gateway_provider');
        if ($gw_provider === 'zarinpal' && (string) $order->get_meta('_zabilo_zp_authority') !== '') {
          $v_res = zabilo_zarinpal_verify_order($order, '', 'OK');
          if (!is_wp_error($v_res) && ($v_res['order'] instanceof WC_Order)) {
            $order = $v_res['order'];
          }
        } elseif ($gw_provider === 'behpardakht' && (string) $order->get_meta('_zabilo_bp_sale_reference_id') !== '') {
          $v_res = zabilo_behpardakht_verify_order(
            $order,
            '0',
            (string) $order->get_meta('_zabilo_bp_ref_id'),
            (string) $order->get_meta('_zabilo_bp_sale_order_id'),
            (string) $order->get_meta('_zabilo_bp_sale_reference_id'),
            ''
          );
          if (!is_wp_error($v_res) && ($v_res['order'] instanceof WC_Order)) {
            $order = $v_res['order'];
          }
        } elseif ((string) $order->get_meta('_zabilo_ap_transid') !== '') {
          $v_res = zabilo_aqayepardakht_verify_order($order, '', '1', array());
          if (!is_wp_error($v_res) && ($v_res['order'] instanceof WC_Order)) {
            $order = $v_res['order'];
          }
        }
      }

      $uid = (int) $order->get_customer_id();
      $paid = $order->is_paid() || in_array($order->get_status(), array('processing', 'completed'), true);
      $cancelled = in_array($order->get_status(), array('cancelled', 'refunded', 'failed', 'trash'), true);
      return rest_ensure_response(array(
        'ok'            => true,
        'paid'          => $paid,
        'cancelled'     => $cancelled,
        'order'         => zabilo_format_wc_order_for_app($order),
        'walletBalance' => $uid > 0 ? zabilo_get_user_wallet_balance($uid) : 0,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/payment/zarinpal/callback', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $oid = absint($req->get_param('oid'));
      $sig = sanitize_text_field((string) $req->get_param('sig'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_zp_nonce') : '';
      $expected = $nonce !== '' ? zabilo_zarinpal_sign($oid, $nonce, 'callback') : '';
      if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'امضای بازگشت پرداخت نامعتبر است.'), 403);
      }
      $res = zabilo_zarinpal_verify_order(
        $order,
        (string) $req->get_param('Authority'),
        (string) $req->get_param('Status')
      );
      if (is_wp_error($res)) {
        return new WP_REST_Response(array('ok' => false, 'message' => $res->get_error_message()), 400);
      }
      $verified_order = $res['order'] instanceof WC_Order ? $res['order'] : $order;
      return rest_ensure_response(array(
        'ok'      => !empty($res['ok']),
        'message' => (string) ($res['message'] ?? ''),
        'order'   => zabilo_format_wc_order_for_app($verified_order),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/payment/behpardakht/callback', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $oid = absint($req->get_param('oid'));
      $sig = sanitize_text_field((string) $req->get_param('sig'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_bp_nonce') : '';
      $expected = $nonce !== '' ? zabilo_behpardakht_sign($oid, $nonce, 'callback') : '';
      if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'امضای بازگشت پرداخت نامعتبر است.'), 403);
      }
      $res = zabilo_behpardakht_verify_order(
        $order,
        (string) $req->get_param('ResCode'),
        (string) $req->get_param('RefId'),
        (string) $req->get_param('SaleOrderId'),
        (string) $req->get_param('SaleReferenceId'),
        (string) $req->get_param('CardHolderPan')
      );
      if (is_wp_error($res)) {
        return new WP_REST_Response(array('ok' => false, 'message' => $res->get_error_message()), 400);
      }
      $verified_order = $res['order'] instanceof WC_Order ? $res['order'] : $order;
      return rest_ensure_response(array(
        'ok'      => !empty($res['ok']),
        'message' => (string) ($res['message'] ?? ''),
        'order'   => zabilo_format_wc_order_for_app($verified_order),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/payment/aqayepardakht/retry', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $oid = absint($req->get_param('orderId'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      if (!($order instanceof WC_Order)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
      }
      $wp_user = zabilo_find_user_by_phone($verified_phone);
      $ord_phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
      $owns = ($wp_user instanceof WP_User && (int) $order->get_customer_id() === (int) $wp_user->ID)
        || ($ord_phone !== '' && $ord_phone === $verified_phone);
      if (!$owns) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'دسترسی به این سفارش مجاز نیست.'), 403);
      }
      if ($order->is_paid() || in_array($order->get_status(), array('processing', 'completed'), true)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'این سفارش قبلاً پرداخت شده است.'), 409);
      }
      if ($order->get_status() !== 'pending') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'امکان پرداخت مجدد برای وضعیت فعلی سفارش وجود ندارد.'), 409);
      }

      $amount = max(0, (int) round((float) $order->get_total()));
      $req_gw = strtolower(trim(sanitize_text_field((string) ($req->get_param('paymentGateway') ?: ''))));
      $order_gw = (string) $order->get_meta('_zabilo_gateway_provider');
      $target_gw = in_array($req_gw, array('aqayepardakht', 'zarinpal', 'behpardakht'), true)
        ? $req_gw
        : ($order_gw === 'zarinpal' ? 'zarinpal' : ($order_gw === 'behpardakht' ? 'behpardakht' : 'aqayepardakht'));

      $s = zabilo_get_settings();
      if ($target_gw === 'zarinpal' && zabilo_zarinpal_is_ready($s)) {
        $gw_create = zabilo_zarinpal_create_transaction(
          $order,
          $amount,
          (string) ($req->get_param('paymentReturnUrl') ?: '')
        );
      } elseif ($target_gw === 'behpardakht' && zabilo_behpardakht_is_ready($s)) {
        $gw_create = zabilo_behpardakht_create_transaction(
          $order,
          $amount,
          (string) ($req->get_param('paymentReturnUrl') ?: '')
        );
      } elseif (zabilo_aqayepardakht_is_ready($s)) {
        $gw_create = zabilo_aqayepardakht_create_transaction(
          $order,
          $amount,
          (string) ($req->get_param('paymentReturnUrl') ?: '')
        );
      } elseif (zabilo_zarinpal_is_ready($s)) {
        $gw_create = zabilo_zarinpal_create_transaction(
          $order,
          $amount,
          (string) ($req->get_param('paymentReturnUrl') ?: '')
        );
      } elseif (zabilo_behpardakht_is_ready($s)) {
        $gw_create = zabilo_behpardakht_create_transaction(
          $order,
          $amount,
          (string) ($req->get_param('paymentReturnUrl') ?: '')
        );
      } else {
        return new WP_REST_Response(array('ok' => false, 'message' => 'درگاه پرداخت آنلاین در حال حاضر غیرفعال است.'), 422);
      }
      if (is_wp_error($gw_create)) {
        return new WP_REST_Response(array('ok' => false, 'message' => $gw_create->get_error_message()), 422);
      }

      return rest_ensure_response(array(
        'ok'      => true,
        'order'   => zabilo_format_wc_order_for_app($order),
        'payment' => $gw_create,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/orders/(?P<id>\d+)/cancel-pending', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      global $wpdb;
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $oid = absint($req->get_param('id'));
      $lock_name = 'zabilo_ord_cancel_' . $oid;
      $got_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 3)', $lock_name));
      if ((string) $got_lock !== '1') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'درخواست در حال بررسی است.'), 409);
      }

      try {
        $order = $oid > 0 ? wc_get_order($oid) : null;
        if (!($order instanceof WC_Order)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
        }
        $wp_user = zabilo_find_user_by_phone($verified_phone);
        $ord_phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
        $owns = ($wp_user instanceof WP_User && (int) $order->get_customer_id() === (int) $wp_user->ID)
          || ($ord_phone !== '' && $ord_phone === $verified_phone);
        if (!$owns) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'دسترسی به این سفارش مجاز نیست.'), 403);
        }
        if ($order->is_paid() || in_array($order->get_status(), array('processing', 'completed'), true)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'این سفارش پرداخت شده و قابل لغو نیست.'), 409);
        }
        if ($order->get_status() !== 'pending') {
          return rest_ensure_response(array(
            'ok'            => true,
            'order'         => zabilo_format_wc_order_for_app($order),
            'walletBalance' => $wp_user instanceof WP_User ? zabilo_get_user_wallet_balance($wp_user->ID) : 0,
          ));
        }

        $cancel_res = zabilo_cancel_unpaid_order_and_refund_wallet(
          $order,
          'لغو سفارش در انتظار پرداخت توسط مشتری از اپلیکیشن زبیلو',
          'refund_cancel_'
        );
        if (is_wp_error($cancel_res)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'خطا در بازگشت مبلغ به کیف پول.'), 500);
        }
        $uid = (int) $order->get_customer_id();
        if ($uid <= 0 && $wp_user instanceof WP_User) {
          $uid = (int) $wp_user->ID;
        }

        return rest_ensure_response(array(
          'ok'            => true,
          'order'         => zabilo_format_wc_order_for_app($order),
          'walletBalance' => $uid > 0 ? zabilo_get_user_wallet_balance($uid) : 0,
        ));
      } finally {
        $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
      }
    },
  ));

  register_rest_route('zabilo/v1', '/orders/(?P<id>\d+)/add-items', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order') || !function_exists('wc_get_product')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $oid = absint($req->get_param('id'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      if (!($order instanceof WC_Order)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
      }
      $wp_user = zabilo_find_user_by_phone($verified_phone);
      $ord_phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
      $owns = ($wp_user instanceof WP_User && (int) $order->get_customer_id() === (int) $wp_user->ID)
        || ($ord_phone !== '' && $ord_phone === $verified_phone);
      if (!$owns) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'دسترسی به این سفارش مجاز نیست.'), 403);
      }
      if (!in_array((string) $order->get_status(), array('pending', 'on-hold', 'processing'), true)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'این سفارش وارد مرحله ارسال شده و امکان افزودن کالا ندارد.'), 409);
      }
      $raw_items = $req->get_param('items');
      if (!is_array($raw_items) || empty($raw_items)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'کالایی برای افزودن ارسال نشده است.'), 400);
      }
      $added_count = 0;
      foreach ($raw_items as $entry) {
        if (!is_array($entry)) continue;
        $pid = absint($entry['productId'] ?? 0);
        $qty = max(1, min(50, (int) ($entry['quantity'] ?? 1)));
        if ($pid <= 0) continue;
        $product = wc_get_product($pid);
        if (!$product || !$product->is_in_stock() || (float) $product->get_price() <= 0) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'یکی از کالاهای انتخابی ناموجود است.'), 422);
        }
        $order->add_product($product, $qty);
        $added_count += $qty;
      }
      if ($added_count === 0) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'کالای معتبری برای افزودن یافت نشد.'), 400);
      }
      $order->calculate_totals();
      $order->add_order_note('تعداد ' . $added_count . ' قلم کالای فراموش‌شده از اپلیکیشن زبیلو به این سفارش اضافه شد.');
      $order->save();

      return rest_ensure_response(array(
        'ok'      => true,
        'order'   => zabilo_format_wc_order_for_app($order),
        'message' => 'اقلام انتخاب‌شده با موفقیت به سفارش #' . $order->get_order_number() . ' اضافه شدند.',
      ));
    },
  ));

  // Save Product Request from mobile app (rate-limited + optional authenticated user enrichment)
  register_rest_route('zabilo/v1', '/product-request', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown';
      $rl_key = 'zabilo_req_rl_' . md5($ip);
      $count = (int) get_transient($rl_key);
      if ($count >= 15) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد درخواست بیش از حد مجاز است.'), 429);
      }
      set_transient($rl_key, $count + 1, 3600);

      $query = sanitize_text_field((string) $req->get_param('query'));
      if (!$query || mb_strlen($query) < 2) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'نام محصول باید حداقل ۲ حرف باشد.'), 400);
      }

      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $phone = $verified_phone ?: zabilo_normalize_iran_phone($req->get_param('phone'));
      $customer_name = sanitize_text_field((string) ($req->get_param('customerName') ?: ''));
      $wp_user = $phone ? zabilo_find_user_by_phone($phone) : null;
      if ($wp_user instanceof WP_User && $customer_name === '') {
        $customer_name = trim($wp_user->first_name . ' ' . $wp_user->last_name) ?: (string) $wp_user->display_name;
      }

      $list = get_option(ZABILO_REQUESTS_OPTION, array());
      if (!is_array($list)) {
        $list = array();
      }
      $entry_id = 'req_' . wp_generate_password(8, false, false);
      array_unshift($list, array(
        'id'           => $entry_id,
        'query'        => $query,
        'phone'        => $phone,
        'customerName' => $customer_name,
        'status'       => 'new',
        'createdAt'    => gmdate('c'),
      ));
      update_option(ZABILO_REQUESTS_OPTION, array_slice($list, 0, 200));

      return rest_ensure_response(array(
        'ok'      => true,
        'id'      => $entry_id,
        'message' => 'درخواست «' . $query . '» با موفقیت برای تیم تامین زبیلو ثبت شد.',
      ));
    },
  ));

  // Track out-of-stock product demand (watch clicks & out-of-stock views) with lightweight dedupe
  register_rest_route('zabilo/v1', '/demand/restock', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown';
      $wp_product_id = absint($req->get_param('wpProductId') ?? 0);
      $product_id = absint($req->get_param('productId') ?? 0);
      $canonical_id = $wp_product_id > 0 ? $wp_product_id : $product_id;
      $product_name = sanitize_text_field((string) ($req->get_param('productName') ?? ''));
      $source = sanitize_key((string) ($req->get_param('source') ?? 'view'));
      if ($source !== 'watch') {
        $source = 'view';
      }
      if ($canonical_id <= 0 || $product_name === '') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'اطلاعات کالا ناقص است.'), 400);
      }

      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $actor = $verified_phone !== '' ? $verified_phone : $ip;
      $dedupe_key = 'zabilo_rst_' . md5($actor . '|' . $canonical_id . '|' . $source);
      if (get_transient($dedupe_key)) {
        return rest_ensure_response(array('ok' => true, 'deduped' => true));
      }
      set_transient($dedupe_key, 1, 6 * HOUR_IN_SECONDS);

      $stats = get_option(ZABILO_RESTOCK_DEMAND_OPTION, array());
      if (!is_array($stats)) {
        $stats = array();
      }
      $key = (string) $canonical_id;
      $existing = isset($stats[$key]) && is_array($stats[$key]) ? $stats[$key] : array(
        'productId'   => $product_id,
        'wpProductId' => $wp_product_id,
        'productName' => $product_name,
        'watchCount'  => 0,
        'viewCount'   => 0,
        'lastAt'      => gmdate('c'),
      );
      $existing['productName'] = $product_name;
      if ($wp_product_id > 0) {
        $existing['wpProductId'] = $wp_product_id;
      }
      if ($source === 'watch') {
        $existing['watchCount'] = (int) ($existing['watchCount'] ?? 0) + 1;
      } else {
        $existing['viewCount'] = (int) ($existing['viewCount'] ?? 0) + 1;
      }
      $existing['lastAt'] = gmdate('c');
      $stats[$key] = $existing;

      uasort($stats, function ($a, $b) {
        $score_a = ((int) ($a['watchCount'] ?? 0)) * 3 + (int) ($a['viewCount'] ?? 0);
        $score_b = ((int) ($b['watchCount'] ?? 0)) * 3 + (int) ($b['viewCount'] ?? 0);
        if ($score_b !== $score_a) {
          return $score_b - $score_a;
        }
        return strcmp((string) ($b['lastAt'] ?? ''), (string) ($a['lastAt'] ?? ''));
      });
      if (count($stats) > 200) {
        $stats = array_slice($stats, 0, 200, true);
      }
      update_option(ZABILO_RESTOCK_DEMAND_OPTION, $stats, false);

      return rest_ensure_response(array('ok' => true));
    },
  ));

  // Authenticated customer cart heartbeat for abandoned-cart reminders
  register_rest_route('zabilo/v1', '/cart/heartbeat', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      if ($verified_phone === '') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'نیاز به ورود به حساب کاربری.'), 401);
      }

      $items_count = max(0, (int) $req->get_param('itemsCount'));
      $total_price = max(0, (int) $req->get_param('totalPrice'));
      $sample_item = sanitize_text_field((string) ($req->get_param('sampleItemName') ?? ''));

      if ($items_count <= 0) {
        zabilo_clear_abandoned_cart_for_phone($verified_phone);
        return rest_ensure_response(array('ok' => true, 'cleared' => true));
      }

      $carts = get_option(ZABILO_ABANDONED_CARTS_OPTION, array());
      if (!is_array($carts)) {
        $carts = array();
      }
      $wp_user = zabilo_find_user_by_phone($verified_phone);
      $carts[$verified_phone] = array(
        'phone'          => $verified_phone,
        'userId'         => $wp_user instanceof WP_User ? (int) $wp_user->ID : 0,
        'itemsCount'     => $items_count,
        'totalPrice'     => $total_price,
        'sampleItemName' => $sample_item,
        'updatedAt'      => time(),
        'reminded'       => false,
      );

      if (count($carts) > 300) {
        uasort($carts, function ($a, $b) {
          return ((int) ($b['updatedAt'] ?? 0)) - ((int) ($a['updatedAt'] ?? 0));
        });
        $carts = array_slice($carts, 0, 300, true);
      }
      update_option(ZABILO_ABANDONED_CARTS_OPTION, $carts, false);

      return rest_ensure_response(array('ok' => true));
    },
  ));

  // Public FAQs managed from WordPress Admin
  register_rest_route('zabilo/v1', '/faqs', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      return rest_ensure_response(array(
        'ok'   => true,
        'faqs' => zabilo_get_faqs(),
      ));
    },
  ));

  // Public product reviews + authenticated customer review submission
  register_rest_route('zabilo/v1', '/products/(?P<id>\d+)/reviews', array(
    array(
      'methods'             => 'GET',
      'permission_callback' => '__return_true',
      'callback'            => function (WP_REST_Request $req) {
        if (!function_exists('wc_get_product')) {
          return new WP_REST_Response(array('ok' => false, 'reviews' => array(), 'message' => 'ووکامرس فعال نیست.'), 404);
        }
        $pid = absint($req['id']);
        $product = $pid > 0 ? wc_get_product($pid) : null;
        if (!$product || $product->get_status() !== 'publish') {
          return new WP_REST_Response(array('ok' => false, 'reviews' => array(), 'message' => 'محصول یافت نشد.'), 404);
        }

        $comments = get_comments(array(
          'post_id' => $pid,
          'status'  => 'approve',
          'type'    => 'review',
          'orderby' => 'comment_date_gmt',
          'order'   => 'DESC',
          'number'  => 100,
        ));

        $reviews = array();
        if (is_array($comments)) {
          foreach ($comments as $comment) {
            if ($comment instanceof WP_Comment) {
              $reviews[] = zabilo_format_product_review_for_app($comment);
            }
          }
        }

        $summary = zabilo_build_product_review_summary($reviews, $product);
        return rest_ensure_response(array(
          'ok'      => true,
          'reviews' => $reviews,
          'summary' => $summary,
        ));
      },
    ),
    array(
      'methods'             => 'POST',
      'permission_callback' => 'zabilo_rest_require_customer_token',
      'callback'            => function (WP_REST_Request $req) {
        if (!function_exists('wc_get_product')) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
        }
        $verified_phone = zabilo_verify_customer_token_from_request($req);
        $rl_key = 'zabilo_rev_rl_' . md5($verified_phone);
        $attempts = (int) get_transient($rl_key);
        if ($attempts >= 5) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد نظرات ارسالی در این بازه به حد مجاز رسیده است. لطفاً کمی صبر کنید.'), 429);
        }

        $pid = absint($req['id']);
        $product = $pid > 0 ? wc_get_product($pid) : null;
        if (!$product || $product->get_status() !== 'publish') {
          return new WP_REST_Response(array('ok' => false, 'message' => 'محصول مورد نظر یافت نشد.'), 404);
        }

        $rating = (int) round((float) $req->get_param('rating'));
        if ($rating < 1 || $rating > 5) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'لطفاً امتیاز خود را بین ۱ تا ۵ ستاره انتخاب کنید.'), 400);
        }

        $comment_raw = (string) ($req->get_param('comment') ?: '');
        $comment_text = trim(preg_replace('/\s+/u', ' ', sanitize_textarea_field($comment_raw)));
        if (mb_strlen($comment_text) < 3) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'لطفاً متن نظر خود را با حداقل ۳ حرف بنویسید.'), 400);
        }
        if (mb_strlen($comment_text) > 1000) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'متن نظر نباید بیشتر از ۱۰۰۰ حرف باشد.'), 400);
        }

        $dup_key = 'zabilo_rev_dup_' . md5($verified_phone . '|' . $pid . '|' . $comment_text);
        if (get_transient($dup_key)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'این دیدگاه هم‌اکنون ثبت شده است.'), 409);
        }

        $wp_user = zabilo_find_user_by_phone($verified_phone);
        $author_name = 'کاربر زبیلو';
        $author_email = '';
        $user_id = 0;
        if ($wp_user instanceof WP_User) {
          $user_id = (int) $wp_user->ID;
          $full_name = trim($wp_user->first_name . ' ' . $wp_user->last_name);
          $author_name = $full_name !== '' ? $full_name : ((string) $wp_user->display_name ?: 'کاربر زبیلو');
          $author_email = is_email($wp_user->user_email) ? $wp_user->user_email : '';
        }

        $verified_buyer = false;
        if (function_exists('wc_customer_bought_product') && $user_id > 0) {
          $verified_buyer = (bool) wc_customer_bought_product($author_email, $user_id, $pid);
        }

        $comment_id = wp_insert_comment(wp_slash(array(
          'comment_post_ID'      => $pid,
          'comment_author'       => $author_name,
          'comment_author_email' => $author_email,
          'comment_content'      => $comment_text,
          'comment_type'         => 'review',
          'comment_parent'       => 0,
          'user_id'              => $user_id,
          'comment_approved'     => 1,
        )));

        if (!$comment_id || is_wp_error($comment_id)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'ثبت دیدگاه در فروشگاه ناموفق بود.'), 500);
        }

        update_comment_meta($comment_id, 'rating', $rating);
        update_comment_meta($comment_id, 'verified', $verified_buyer ? 1 : 0);

        if (class_exists('WC_Comments') && method_exists('WC_Comments', 'clear_transients')) {
          WC_Comments::clear_transients($pid);
        }

        set_transient($rl_key, $attempts + 1, 600);
        set_transient($dup_key, 1, 60);

        $created_comment = get_comment($comment_id);
        $formatted = $created_comment instanceof WP_Comment
          ? zabilo_format_product_review_for_app($created_comment)
          : array(
              'id'             => (int) $comment_id,
              'productId'      => $pid,
              'reviewerName'   => $author_name,
              'rating'         => $rating,
              'comment'        => $comment_text,
              'verified'       => $verified_buyer,
              'createdAtIso'   => gmdate('c'),
              'createdAtLabel' => zabilo_tehran_today_info(0)['jalali_label'],
            );

        $fresh_product = wc_get_product($pid);
        $comments = get_comments(array(
          'post_id' => $pid,
          'status'  => 'approve',
          'type'    => 'review',
          'orderby' => 'comment_date_gmt',
          'order'   => 'DESC',
          'number'  => 100,
        ));
        $reviews = array();
        if (is_array($comments)) {
          foreach ($comments as $c) {
            if ($c instanceof WP_Comment) {
              $reviews[] = zabilo_format_product_review_for_app($c);
            }
          }
        }
        $summary = zabilo_build_product_review_summary($reviews, $fresh_product ?: $product);

        return new WP_REST_Response(array(
          'ok'      => true,
          'review'  => $formatted,
          'summary' => $summary,
          'message' => 'نظر و امتیاز شما با موفقیت ثبت شد.',
        ), 201);
      },
    ),
  ));

  // Authenticated customer Support Tickets (list & create)
  register_rest_route('zabilo/v1', '/tickets', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $all = zabilo_get_tickets();
      $mine = array();
      foreach ($all as $t) {
        if (!is_array($t)) continue;
        $t_phone = zabilo_normalize_iran_phone((string) ($t['phone'] ?? ''));
        if ($t_phone === $verified_phone) {
          $mine[] = $t;
        }
      }
      return rest_ensure_response(array(
        'ok'      => true,
        'tickets' => $mine,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/tickets', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $rl_key = 'zabilo_tkt_rl_' . md5($verified_phone);
      $count = (int) get_transient($rl_key);
      if ($count >= 10) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد تیکت‌های ارسالی در این ساعت به حد مجاز رسیده است.'), 429);
      }

      $subject = sanitize_text_field((string) $req->get_param('subject'));
      $message = sanitize_textarea_field((string) $req->get_param('message'));
      if (mb_strlen($subject) < 2) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'موضوع تیکت باید حداقل ۲ حرف باشد.'), 400);
      }
      if (mb_strlen($message) < 5) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'متن پیام تیکت باید حداقل ۵ حرف باشد.'), 400);
      }

      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      $cname = $wp_user instanceof WP_User
        ? (trim($wp_user->first_name . ' ' . $wp_user->last_name) ?: (string) $wp_user->display_name)
        : 'کاربر زبیلو';

      $ticket = array(
        'id'           => 'tkt_' . wp_generate_password(8, false, false),
        'userId'       => $wp_user instanceof WP_User ? (int) $wp_user->ID : 0,
        'phone'        => $verified_phone,
        'customerName' => $cname,
        'subject'      => $subject,
        'message'      => $message,
        'status'       => 'open',
        'adminReply'   => '',
        'createdAt'    => gmdate('c'),
        'updatedAt'    => gmdate('c'),
      );

      $all = zabilo_get_tickets();
      array_unshift($all, $ticket);
      update_option(ZABILO_TICKETS_OPTION, array_slice($all, 0, 300));
      set_transient($rl_key, $count + 1, 3600);

      return rest_ensure_response(array(
        'ok'      => true,
        'ticket'  => $ticket,
        'message' => 'تیکت شما با موفقیت ثبت شد و پس از بررسی پاسخ داده می‌شود.',
      ));
    },
  ));

  // Authenticated customer Wallet balance + transactions + referral configuration
  register_rest_route('zabilo/v1', '/wallet', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      $uid = $wp_user instanceof WP_User ? (int) $wp_user->ID : 0;
      $cfg = zabilo_get_wallet_referral_settings();

      $all_refs = zabilo_get_referrals();
      $my_refs = array();
      foreach ($all_refs as $ref) {
        if (!is_array($ref)) continue;
        $r_phone = zabilo_normalize_iran_phone((string) ($ref['referrerPhone'] ?? ''));
        if (($uid > 0 && (int) ($ref['referrerUserId'] ?? 0) === $uid) || $r_phone === $verified_phone) {
          $my_refs[] = array(
            'id'           => (string) ($ref['id'] ?? ''),
            'friendPhone'  => (string) ($ref['friendPhone'] ?? ''),
            'status'       => (string) ($ref['status'] ?? 'invited'),
            'rewardAmount' => (int) ($ref['rewardAmount'] ?? $cfg['reward_amount']),
            'createdAt'    => (string) ($ref['createdAt'] ?? ''),
            'updatedAt'    => (string) ($ref['updatedAt'] ?? ''),
          );
        }
      }

      return rest_ensure_response(array(
        'ok'             => true,
        'balance'        => zabilo_get_user_wallet_balance($uid),
        'transactions'   => zabilo_get_user_wallet_transactions($uid),
        'referralConfig' => array(
          'rewardAmount'     => (int) $cfg['reward_amount'],
          'signupGiftAmount' => (int) ($cfg['signup_gift_amount'] ?? 25000),
          'downloadUrl'      => (string) $cfg['download_url'],
          'inviteTemplate'   => (string) $cfg['invite_template'],
        ),
        'referrals'      => $my_refs,
      ));
    },
  ));

  // Authenticated customer Referrals (list & invite friend by mobile number)
  register_rest_route('zabilo/v1', '/referrals', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      $uid = $wp_user instanceof WP_User ? (int) $wp_user->ID : 0;
      $cfg = zabilo_get_wallet_referral_settings();
      $all_refs = zabilo_get_referrals();
      $my_refs = array();
      foreach ($all_refs as $ref) {
        if (!is_array($ref)) continue;
        $r_phone = zabilo_normalize_iran_phone((string) ($ref['referrerPhone'] ?? ''));
        if (($uid > 0 && (int) ($ref['referrerUserId'] ?? 0) === $uid) || $r_phone === $verified_phone) {
          $my_refs[] = array(
            'id'           => (string) ($ref['id'] ?? ''),
            'friendPhone'  => (string) ($ref['friendPhone'] ?? ''),
            'status'       => (string) ($ref['status'] ?? 'invited'),
            'rewardAmount' => (int) ($ref['rewardAmount'] ?? $cfg['reward_amount']),
            'createdAt'    => (string) ($ref['createdAt'] ?? ''),
            'updatedAt'    => (string) ($ref['updatedAt'] ?? ''),
          );
        }
      }
      return rest_ensure_response(array(
        'ok'             => true,
        'balance'        => zabilo_get_user_wallet_balance($uid),
        'referralConfig' => array(
          'rewardAmount'     => (int) $cfg['reward_amount'],
          'signupGiftAmount' => (int) ($cfg['signup_gift_amount'] ?? 25000),
          'downloadUrl'      => (string) $cfg['download_url'],
          'inviteTemplate'   => (string) $cfg['invite_template'],
        ),
        'referrals'      => $my_refs,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/referrals', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $friend_phone = zabilo_normalize_iran_phone($req->get_param('friendPhone'));
      if (!preg_match('/^09\d{9}$/', $friend_phone)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'شماره موبایل دوست واردشده معتبر نیست.'), 400);
      }
      if ($friend_phone === $verified_phone) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'امکان دعوت شماره موبایل خودتان وجود ندارد.'), 400);
      }

      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      $uid = $wp_user instanceof WP_User ? (int) $wp_user->ID : 0;

      $friend_user = zabilo_find_user_by_phone($friend_phone);
      $friend_uid = $friend_user instanceof WP_User ? (int) $friend_user->ID : 0;
      if (zabilo_count_customer_qualifying_orders($friend_phone, $friend_uid) > 0) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'این شماره قبلاً در فروشگاه سفارش ثبت کرده و مشمول هدیه دعوت نیست.'), 400);
      }

      $cfg = zabilo_get_wallet_referral_settings();
      $all_refs = zabilo_get_referrals();
      foreach ($all_refs as $ref) {
        if (!is_array($ref)) continue;
        $fp = zabilo_normalize_iran_phone((string) ($ref['friendPhone'] ?? ''));
        if ($fp === $friend_phone) {
          $owner_phone = zabilo_normalize_iran_phone((string) ($ref['referrerPhone'] ?? ''));
          if ($owner_phone !== $verified_phone) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'این شماره قبلاً توسط کاربر دیگری دعوت شده است.'), 409);
          }
          // Already in this user's invite list; return success so they can re-copy/send SMS
          $invite_msg = str_replace('{link}', (string) $cfg['download_url'], (string) $cfg['invite_template']);
          if (strpos((string) $cfg['invite_template'], '{link}') === false) {
            $invite_msg = trim((string) $cfg['invite_template']) . "\n" . (string) $cfg['download_url'];
          }
          return rest_ensure_response(array(
            'ok'            => true,
            'alreadyAdded'  => true,
            'referral'      => $ref,
            'inviteMessage' => $invite_msg,
            'referralConfig'=> array(
              'rewardAmount'   => (int) $cfg['reward_amount'],
              'downloadUrl'    => (string) $cfg['download_url'],
              'inviteTemplate' => (string) $cfg['invite_template'],
            ),
          ));
        }
      }

      $new_ref = array(
        'id'             => 'ref_' . wp_generate_password(8, false, false),
        'referrerUserId' => $uid,
        'referrerPhone'  => $verified_phone,
        'friendPhone'    => $friend_phone,
        'status'         => $friend_user instanceof WP_User ? 'registered' : 'invited',
        'rewardAmount'   => (int) $cfg['reward_amount'],
        'firstOrderId'   => 0,
        'createdAt'      => gmdate('c'),
        'updatedAt'      => gmdate('c'),
      );
      array_unshift($all_refs, $new_ref);
      update_option(ZABILO_REFERRALS_OPTION, array_slice($all_refs, 0, 500));

      $invite_msg = str_replace('{link}', (string) $cfg['download_url'], (string) $cfg['invite_template']);
      if (strpos((string) $cfg['invite_template'], '{link}') === false) {
        $invite_msg = trim((string) $cfg['invite_template']) . "\n" . (string) $cfg['download_url'];
      }

      return rest_ensure_response(array(
        'ok'            => true,
        'referral'      => $new_ref,
        'inviteMessage' => $invite_msg,
        'referralConfig'=> array(
          'rewardAmount'   => (int) $cfg['reward_amount'],
          'downloadUrl'    => (string) $cfg['download_url'],
          'inviteTemplate' => (string) $cfg['invite_template'],
        ),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/ai/quota', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => 'zabilo_handle_ai_quota_request',
  ));

  register_rest_route('zabilo/v1', '/ai/assistant', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => 'zabilo_handle_ai_assistant_request',
  ));
});
