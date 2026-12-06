<?php
/**
 * Plugin Name: Zabilo App & FarazSMS Bridge
 * Plugin URI: https://zebilo.ir
 * Description: مدیریت بنرها، زمان تحویل هوشمند، اتصال ایمن و بدون نیاز به کلید ادمین و ارسال پیامک تایید (فراز اس‌ام‌اس) برای اپلیکیشن موبایل زبیلو.
 * Version: 1.5.0
 * Author: Zabilo
 * Text Domain: zabilo-wp-bridge
 */

if (!defined('ABSPATH')) {
  exit;
}

define('ZABILO_BRIDGE_OPTION', 'zabilo_bridge_settings_v1');
define('ZABILO_REQUESTS_OPTION', 'zabilo_product_requests_v1');
define('ZABILO_SECRET_OPTION', 'zabilo_bridge_secret_v1');

function zabilo_default_settings() {
  return array(
    'otp_enabled'              => false,
    'faraz_api_key'            => '',
    'faraz_originator'         => '3000505',
    'faraz_pattern_code'       => '',
    'faraz_pattern_var'        => 'code',
    'support_phone'            => '02100000000',
    'express_banner_title'     => 'ارسال سریع و مطمئن',
    'express_banner_subtitle'  => 'سفارش خود را در سریع‌ترین زمان و با بسته‌بندی مطمئن درب منزل دریافت کنید.',
    'free_shipping_threshold'  => 500000,
    'standard_delivery_fee'    => 29000,
    'express_delivery_fee'     => 15000,
    'express_enabled'          => true,
    'cold_chain_categories'    => '',
    'scheduled_only_categories'=> '',
    'same_day_cutoff_hour'     => 20,
    'banners' => array(
      array(
        'id'               => 'b1',
        'title'            => 'پیشنهاد ویژه فروشگاه زبیلو',
        'highlight'        => 'خرید آنلاین سریع',
        'subtitle'         => 'جدیدترین محصولات فروشگاه با ارسال مطمئن',
        'ctaText'          => 'مشاهده محصولات',
        'imageUrl'         => '',
        'targetCategoryId' => '',
      ),
    ),
    'slots' => array(
      array(
        'id'                     => 'express-2h',
        'dayLabel'               => 'ارسال سریع',
        'timeLabel'              => 'تا ۲ ساعت',
        'isExpress'              => true,
        'isSameDay'              => true,
        'allowedShippingMethods' => array('express', 'cold_chain'),
        'extraFee'               => 0,
      ),
      array(
        'id'                     => 'today-eve',
        'dayLabel'               => 'امروز',
        'timeLabel'              => '۱۸:۰۰ - ۲۰:۰۰',
        'isExpress'              => false,
        'isSameDay'              => true,
        'allowedShippingMethods' => array('standard', 'cold_chain'),
        'extraFee'               => 0,
      ),
      array(
        'id'                     => 'today-late',
        'dayLabel'               => 'امروز',
        'timeLabel'              => '۲۰:۰۰ - ۲۲:۰۰',
        'isExpress'              => false,
        'isSameDay'              => true,
        'allowedShippingMethods' => array('standard', 'cold_chain'),
        'extraFee'               => 0,
      ),
      array(
        'id'                     => 'tomorrow-am',
        'dayLabel'               => 'فردا',
        'timeLabel'              => '۱۰:۰۰ - ۱۲:۰۰',
        'isExpress'              => false,
        'isSameDay'              => false,
        'allowedShippingMethods' => array('standard', 'cold_chain'),
        'extraFee'               => 0,
      ),
    ),
  );
}

function zabilo_get_settings() {
  $saved = get_option(ZABILO_BRIDGE_OPTION, array());
  if (!is_array($saved)) {
    $saved = array();
  }
  return wp_parse_args($saved, zabilo_default_settings());
}

function zabilo_get_signing_secret() {
  $secret = get_option(ZABILO_SECRET_OPTION, '');
  if (!is_string($secret) || strlen($secret) < 32) {
    $secret = wp_generate_password(64, true, true);
    update_option(ZABILO_SECRET_OPTION, $secret, false);
  }
  return $secret;
}

function zabilo_base64url_encode($data) {
  return rtrim(strtr(base64_encode((string) $data), '+/', '-_'), '=');
}

function zabilo_base64url_decode($data) {
  $padded = strtr((string) $data, '-_', '+/');
  $pad_len = strlen($padded) % 4;
  if ($pad_len > 0) {
    $padded .= str_repeat('=', 4 - $pad_len);
  }
  return base64_decode($padded, true);
}

function zabilo_issue_customer_token($phone) {
  $payload = wp_json_encode(array(
    'phone' => zabilo_normalize_iran_phone($phone),
    'exp'   => time() + (30 * DAY_IN_SECONDS),
  ));
  $encoded = zabilo_base64url_encode($payload);
  $sig = hash_hmac('sha256', $encoded, zabilo_get_signing_secret());
  return 'zbl1.' . $encoded . '.' . $sig;
}

function zabilo_extract_token_from_request(WP_REST_Request $req) {
  $custom = $req->get_header('x_zabilo_token');
  if (!$custom && isset($_SERVER['HTTP_X_ZABILO_TOKEN'])) {
    $custom = sanitize_text_field(wp_unslash($_SERVER['HTTP_X_ZABILO_TOKEN']));
  }
  if (is_string($custom) && trim($custom) !== '') {
    return trim($custom);
  }

  $auth = $req->get_header('authorization');
  if (!$auth && isset($_SERVER['HTTP_AUTHORIZATION'])) {
    $auth = sanitize_text_field(wp_unslash($_SERVER['HTTP_AUTHORIZATION']));
  }
  if (!$auth && isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
    $auth = sanitize_text_field(wp_unslash($_SERVER['REDIRECT_HTTP_AUTHORIZATION']));
  }
  if (is_string($auth) && stripos($auth, 'Bearer ') === 0) {
    return trim(substr($auth, 7));
  }

  return '';
}

function zabilo_verify_customer_token_from_request(WP_REST_Request $req) {
  $token = zabilo_extract_token_from_request($req);
  if ($token === '') {
    return null;
  }

  $parts = explode('.', $token);
  if (count($parts) !== 3 || $parts[0] !== 'zbl1') {
    return null;
  }

  $encoded = $parts[1];
  $sig = $parts[2];
  $expected_sig = hash_hmac('sha256', $encoded, zabilo_get_signing_secret());
  if (!hash_equals($expected_sig, $sig)) {
    return null;
  }

  $json = zabilo_base64url_decode($encoded);
  if ($json === false) {
    return null;
  }
  $data = json_decode($json, true);
  if (!is_array($data) || empty($data['phone']) || empty($data['exp'])) {
    return null;
  }
  if ((int) $data['exp'] < time()) {
    return null;
  }

  $phone = zabilo_normalize_iran_phone($data['phone']);
  if (!preg_match('/^09\d{9}$/', $phone)) {
    return null;
  }
  return $phone;
}

function zabilo_rest_require_customer_token(WP_REST_Request $req) {
  $token = zabilo_extract_token_from_request($req);
  if ($token === '') {
    return new WP_Error(
      'zabilo_missing_token',
      'توکن احراز هویت ارسال نشده است.',
      array('status' => 401)
    );
  }
  $phone = zabilo_verify_customer_token_from_request($req);
  if ($phone === null) {
    return new WP_Error(
      'zabilo_invalid_token',
      'نشست کاربری نامعتبر یا منقضی شده است.',
      array('status' => 401)
    );
  }
  return true;
}

function zabilo_normalize_iran_phone($raw) {
  $persian = array('۰','۱','۲','۳','۴','۵','۶','۷','۸','۹','٠','١','٢','٣','٤','٥','٦','٧','٨','٩');
  $english = array('0','1','2','3','4','5','6','7','8','9','0','1','2','3','4','5','6','7','8','9');
  $digits = preg_replace('/\D+/', '', str_replace($persian, $english, (string) $raw));
  if (strpos($digits, '98') === 0 && strlen($digits) === 12) {
    return '0' . substr($digits, 2);
  }
  if (strpos($digits, '9') === 0 && strlen($digits) === 10) {
    return '0' . $digits;
  }
  return $digits;
}

function zabilo_split_full_name($full_name) {
  $clean = trim(preg_replace('/\s+/', ' ', sanitize_text_field((string) $full_name)));
  if ($clean === '') {
    return array('کاربر', 'زبیلو');
  }
  $parts = explode(' ', $clean);
  $first = $parts[0];
  $last = count($parts) > 1 ? implode(' ', array_slice($parts, 1)) : '';
  return array($first, $last);
}

function zabilo_sanitize_avatar_value($raw) {
  $val = trim((string) $raw);
  if ($val === '') {
    return '';
  }
  $allowed_presets = array(
    'preset:emerald',
    'preset:basket',
    'preset:farmer',
    'preset:chef',
    'preset:olive',
    'preset:leaf',
  );
  if (in_array($val, $allowed_presets, true)) {
    return $val;
  }
  if (strlen($val) <= 180000 && preg_match('#^data:image/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$#i', $val)) {
    return $val;
  }
  if (preg_match('#^https?://#i', $val)) {
    return esc_url_raw($val, array('http', 'https'));
  }
  return '';
}

function zabilo_find_user_by_phone($phone) {
  $normalized = zabilo_normalize_iran_phone($phone);
  if (!preg_match('/^09\d{9}$/', $normalized)) {
    return null;
  }
  $alt_plus98 = '+98' . substr($normalized, 1);
  $no_zero = substr($normalized, 1);
  $candidates = array($normalized, $alt_plus98, $no_zero);

  $users = get_users(array(
    'number'     => 1,
    'meta_query' => array(
      'relation' => 'OR',
      array(
        'key'     => 'billing_phone',
        'value'   => $candidates,
        'compare' => 'IN',
      ),
      array(
        'key'     => 'digits_phone',
        'value'   => $candidates,
        'compare' => 'IN',
      ),
    ),
  ));
  if (!empty($users[0]) && $users[0] instanceof WP_User) {
    return $users[0];
  }

  foreach (array($normalized, 'zabilo_' . $normalized) as $login) {
    $by_login = get_user_by('login', $login);
    if ($by_login instanceof WP_User) {
      return $by_login;
    }
  }
  return null;
}

function zabilo_find_or_create_customer_by_phone($phone, $requested_name = '') {
  $normalized = zabilo_normalize_iran_phone($phone);
  if (!preg_match('/^09\d{9}$/', $normalized)) {
    return null;
  }

  $clean_requested_name = trim(sanitize_text_field((string) $requested_name));
  $existing = zabilo_find_user_by_phone($normalized);
  if ($existing instanceof WP_User) {
    if ($clean_requested_name !== '') {
      $current_name = trim($existing->first_name . ' ' . $existing->last_name);
      if ($current_name === '' || $current_name === 'کاربر زبیلو' || $existing->display_name === $normalized) {
        list($first_name, $last_name) = zabilo_split_full_name($clean_requested_name);
        wp_update_user(array(
          'ID'           => $existing->ID,
          'first_name'   => $first_name,
          'last_name'    => $last_name,
          'display_name' => $clean_requested_name,
        ));
        update_user_meta($existing->ID, 'billing_first_name', $first_name);
        update_user_meta($existing->ID, 'billing_last_name', $last_name);
        $existing = get_userdata($existing->ID);
      }
    }
    if (!get_user_meta($existing->ID, 'billing_phone', true)) {
      update_user_meta($existing->ID, 'billing_phone', $normalized);
    }
    return $existing;
  }

  $username = $normalized;
  if (username_exists($username)) {
    $username = 'zabilo_' . $normalized;
  }
  if (username_exists($username)) {
    $username = 'zabilo_' . $normalized . '_' . wp_rand(10, 99);
  }

  $site_host = wp_parse_url(home_url(), PHP_URL_HOST);
  $email_domain = $site_host ? preg_replace('/^www\./i', '', $site_host) : 'zebilo.ir';
  $placeholder_email = $normalized . '@customer.' . $email_domain;
  if (email_exists($placeholder_email)) {
    $placeholder_email = $normalized . '.' . wp_rand(100, 999) . '@customer.' . $email_domain;
  }

  list($first_name, $last_name) = zabilo_split_full_name($clean_requested_name !== '' ? $clean_requested_name : 'کاربر زبیلو');
  $display_name = $clean_requested_name !== '' ? $clean_requested_name : 'کاربر زبیلو';
  $role = get_role('customer') ? 'customer' : get_option('default_role', 'subscriber');

  $user_id = wp_insert_user(array(
    'user_login'   => $username,
    'user_pass'    => wp_generate_password(24, true, true),
    'user_email'   => $placeholder_email,
    'display_name' => $display_name,
    'first_name'   => $first_name,
    'last_name'    => $last_name,
    'role'         => $role,
  ));

  if (is_wp_error($user_id)) {
    return null;
  }

  update_user_meta($user_id, 'billing_phone', $normalized);
  update_user_meta($user_id, 'billing_first_name', $first_name);
  update_user_meta($user_id, 'billing_last_name', $last_name);
  update_user_meta($user_id, 'show_admin_bar_front', 'false');
  update_user_meta($user_id, '_zabilo_placeholder_email', '1');
  update_user_meta($user_id, '_zabilo_source', 'mobile_app');

  return get_userdata($user_id);
}

function zabilo_sanitize_addresses_list($raw) {
  if (!is_array($raw)) {
    return array();
  }
  $clean = array();
  foreach ($raw as $idx => $item) {
    if (!is_array($item)) {
      continue;
    }
    $line = sanitize_text_field((string) ($item['addressLine'] ?? $item['address_1'] ?? ''));
    if ($line === '') {
      continue;
    }
    $id_raw = (string) ($item['id'] ?? ('addr-' . ($idx + 1)));
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', $id_raw);
    if ($id === '') {
      $id = 'addr-' . ($idx + 1);
    }
    $entry = array(
      'id'          => $id,
      'label'       => sanitize_text_field((string) ($item['label'] ?? 'آدرس من')) ?: 'آدرس من',
      'addressLine' => $line,
      'city'        => sanitize_text_field((string) ($item['city'] ?? '')),
      'postalCode'  => sanitize_text_field((string) ($item['postalCode'] ?? '')),
      'isDefault'   => !empty($item['isDefault']),
    );
    if (isset($item['lat'], $item['lng']) && is_numeric($item['lat']) && is_numeric($item['lng'])) {
      $lat_num = (float) $item['lat'];
      $lng_num = (float) $item['lng'];
      if ($lat_num >= -90 && $lat_num <= 90 && $lng_num >= -180 && $lng_num <= 180) {
        $entry['lat'] = round($lat_num, 6);
        $entry['lng'] = round($lng_num, 6);
      }
    }
    $clean[] = $entry;
    if (count($clean) >= 20) {
      break;
    }
  }
  if (!empty($clean)) {
    $has_default = false;
    foreach ($clean as $c) {
      if (!empty($c['isDefault'])) {
        $has_default = true;
        break;
      }
    }
    if (!$has_default) {
      $clean[0]['isDefault'] = true;
    }
  }
  return $clean;
}

function zabilo_get_customer_addresses(WP_User $user) {
  $stored = get_user_meta($user->ID, '_zabilo_saved_addresses', true);
  if (is_array($stored) && !empty($stored)) {
    return zabilo_sanitize_addresses_list($stored);
  }
  $wc_line = trim((string) get_user_meta($user->ID, 'billing_address_1', true));
  if ($wc_line !== '') {
    $wc_city = trim((string) get_user_meta($user->ID, 'billing_city', true));
    $wc_post = trim((string) get_user_meta($user->ID, 'billing_postcode', true));
    $initial = array(
      array(
        'id'          => 'wc-billing',
        'label'       => 'آدرس ثبت‌شده',
        'addressLine' => sanitize_text_field($wc_line),
        'city'        => sanitize_text_field($wc_city ?: 'ایران'),
        'postalCode'  => sanitize_text_field($wc_post),
        'isDefault'   => true,
      ),
    );
    update_user_meta($user->ID, '_zabilo_saved_addresses', $initial);
    return $initial;
  }
  return array();
}

function zabilo_sync_default_address_to_wc_user(WP_User $user, array $addresses) {
  if (empty($addresses)) {
    return;
  }
  $def = $addresses[0];
  foreach ($addresses as $addr) {
    if (!empty($addr['isDefault'])) {
      $def = $addr;
      break;
    }
  }
  update_user_meta($user->ID, 'billing_address_1', $def['addressLine']);
  update_user_meta($user->ID, 'billing_city', $def['city']);
  update_user_meta($user->ID, 'billing_postcode', $def['postalCode'] ?? '');
  update_user_meta($user->ID, 'shipping_address_1', $def['addressLine']);
  update_user_meta($user->ID, 'shipping_city', $def['city']);
  update_user_meta($user->ID, 'shipping_postcode', $def['postalCode'] ?? '');
}

function zabilo_save_customer_addresses(WP_User $user, $raw_addresses) {
  $clean = zabilo_sanitize_addresses_list($raw_addresses);
  update_user_meta($user->ID, '_zabilo_saved_addresses', $clean);
  zabilo_sync_default_address_to_wc_user($user, $clean);
  return $clean;
}

function zabilo_upsert_order_address_for_user(WP_User $user, array $address_input) {
  $sanitized_list = zabilo_sanitize_addresses_list(array($address_input));
  if (empty($sanitized_list)) {
    return;
  }
  $new_addr = $sanitized_list[0];
  $existing = zabilo_get_customer_addresses($user);
  $updated = array();
  $found = false;
  foreach ($existing as $item) {
    if ($item['id'] === $new_addr['id'] || $item['addressLine'] === $new_addr['addressLine']) {
      $updated[] = array_merge($item, $new_addr, array('isDefault' => !empty($item['isDefault']) || empty($existing)));
      $found = true;
    } else {
      $updated[] = $item;
    }
  }
  if (!$found) {
    $new_addr['isDefault'] = empty($existing);
    $updated[] = $new_addr;
  }
  zabilo_save_customer_addresses($user, $updated);
}

function zabilo_format_customer_profile(WP_User $user, $fallback_phone = '') {
  $full_name = trim($user->first_name . ' ' . $user->last_name);
  if ($full_name === '') {
    $full_name = trim((string) $user->display_name);
  }
  if ($full_name === '' || preg_match('/^09\d{9}$/', $full_name)) {
    $full_name = 'کاربر زبیلو';
  }
  $phone = zabilo_normalize_iran_phone(get_user_meta($user->ID, 'billing_phone', true) ?: $fallback_phone);
  $is_placeholder_email = get_user_meta($user->ID, '_zabilo_placeholder_email', true) === '1';
  $raw_email = (string) $user->user_email;
  if ($is_placeholder_email || strpos($raw_email, '@customer.') !== false) {
    $raw_email = '';
  }
  $avatar = zabilo_sanitize_avatar_value(get_user_meta($user->ID, '_zabilo_avatar', true));
  $addresses = zabilo_get_customer_addresses($user);

  return array(
    'id'        => (int) $user->ID,
    'name'      => $full_name,
    'phone'     => $phone,
    'email'     => $raw_email,
    'avatar'    => $avatar,
    'addresses' => $addresses,
  );
}

function zabilo_is_allowed_origin($origin) {
  if (!is_string($origin) || $origin === '') {
    return false;
  }
  $site_host = wp_parse_url(home_url(), PHP_URL_HOST);
  $origin_host = wp_parse_url($origin, PHP_URL_HOST);
  if ($site_host && $origin_host && strcasecmp($site_host, $origin_host) === 0) {
    return true;
  }
  if (preg_match('#^https?://(localhost|127\.0\.0\.1)(:\d+)?$#i', $origin)) {
    return true;
  }
  if (strcasecmp($origin, 'capacitor://localhost') === 0 || strcasecmp($origin, 'ionic://localhost') === 0) {
    return true;
  }
  if (preg_match('#^https://[a-z0-9-]+\.[a-z0-9-]+\.run\.app$#i', $origin)) {
    return true;
  }
  return false;
}

function zabilo_format_wc_order_for_app(WC_Order $order) {
  $items = array();
  foreach ($order->get_items() as $item) {
    $product = is_callable(array($item, 'get_product')) ? $item->get_product() : null;
    $img_url = '';
    if ($product && $product->get_image_id()) {
      $src = wp_get_attachment_image_url($product->get_image_id(), 'medium');
      if ($src) {
        $img_url = $src;
      }
    }
    $qty = max(1, (int) $item->get_quantity());
    $total = (float) $item->get_total();
    $items[] = array(
      'product_id' => (int) $item->get_product_id(),
      'name'       => $item->get_name(),
      'quantity'   => $qty,
      'price'      => $qty > 0 ? round($total / $qty) : 0,
      'image'      => $img_url ? array('src' => $img_url) : null,
    );
  }

  $meta_data = array();
  $window = $order->get_meta('_zabilo_delivery_window');
  $ship_method = $order->get_meta('_zabilo_shipping_method');
  $lat = $order->get_meta('_zabilo_delivery_lat');
  $lng = $order->get_meta('_zabilo_delivery_lng');
  $map_url = $order->get_meta('_zabilo_map_url');
  if ($window) {
    $meta_data[] = array('key' => '_zabilo_delivery_window', 'value' => (string) $window);
  }
  if ($ship_method) {
    $meta_data[] = array('key' => '_zabilo_shipping_method', 'value' => (string) $ship_method);
  }
  if ($lat !== '' && $lng !== '') {
    $meta_data[] = array('key' => '_zabilo_delivery_lat', 'value' => (string) $lat);
    $meta_data[] = array('key' => '_zabilo_delivery_lng', 'value' => (string) $lng);
    $meta_data[] = array(
      'key'   => '_zabilo_map_url',
      'value' => $map_url ? (string) $map_url : ('https://maps.google.com/?q=' . $lat . ',' . $lng),
    );
  }

  $created = $order->get_date_created();
  return array(
    'id'                   => (int) $order->get_id(),
    'number'               => (string) $order->get_order_number(),
    'status'               => (string) $order->get_status(),
    'date_created'         => $created ? $created->date('c') : gmdate('c'),
    'total'                => (string) $order->get_total(),
    'shipping_total'       => (string) $order->get_shipping_total(),
    'discount_total'       => (string) $order->get_discount_total(),
    'payment_method'       => (string) $order->get_payment_method(),
    'payment_method_title' => (string) $order->get_payment_method_title(),
    'customer_note'        => (string) $order->get_customer_note(),
    'billing'              => array(
      'first_name' => (string) $order->get_billing_first_name(),
      'last_name'  => (string) $order->get_billing_last_name(),
      'phone'      => (string) $order->get_billing_phone(),
      'address_1'  => (string) $order->get_billing_address_1(),
      'city'       => (string) $order->get_billing_city(),
    ),
    'line_items'           => $items,
    'meta_data'            => $meta_data,
  );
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
  // Public app configuration (Banners, Delivery Rules, OTP Enabled Flag - NO secrets!)
  register_rest_route('zabilo/v1', '/config', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      $s = zabilo_get_settings();
      $cold = array_values(array_filter(array_map('trim', explode(',', (string) $s['cold_chain_categories']))));
      $sched = array_values(array_filter(array_map('trim', explode(',', (string) $s['scheduled_only_categories']))));

      return rest_ensure_response(array(
        'pluginDetected'        => true,
        'otpEnabled'            => !empty($s['otp_enabled']) && !empty($s['faraz_api_key']) && !empty($s['faraz_pattern_code']),
        'supportPhone'          => (string) $s['support_phone'],
        'expressBannerTitle'    => (string) $s['express_banner_title'],
        'expressBannerSubtitle' => (string) $s['express_banner_subtitle'],
        'banners'               => is_array($s['banners']) ? array_values($s['banners']) : array(),
        'delivery'              => array(
          'freeShippingThreshold'   => (int) $s['free_shipping_threshold'],
          'standardDeliveryFee'     => (int) $s['standard_delivery_fee'],
          'expressDeliveryFee'      => (int) $s['express_delivery_fee'],
          'expressEnabled'          => !empty($s['express_enabled']),
          'coldChainCategories'     => $cold,
          'scheduledOnlyCategories' => $sched,
          'sameDayCutoffHour'       => (int) $s['same_day_cutoff_hour'],
          'slots'                   => is_array($s['slots']) ? array_values($s['slots']) : array(),
        ),
        'updatedAt'             => gmdate('c'),
      ));
    },
  ));

  // Public read-only published WooCommerce catalog (NO secrets exposed)
  register_rest_route('zabilo/v1', '/catalog', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      if (!function_exists('wc_get_products')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }

      $wc_products = wc_get_products(array(
        'status' => 'publish',
        'limit'  => 50,
      ));
      $products = array();
      foreach ($wc_products as $p) {
        $image_ids = array();
        if ($p->get_image_id()) {
          $image_ids[] = $p->get_image_id();
        }
        $gallery_ids = $p->get_gallery_image_ids();
        if (is_array($gallery_ids)) {
          $image_ids = array_values(array_unique(array_merge($image_ids, $gallery_ids)));
        }
        $images = array();
        foreach ($image_ids as $img_id) {
          $src = wp_get_attachment_image_url($img_id, 'full');
          if ($src) {
            $images[] = array('src' => $src);
          }
        }
        $cats = array();
        $terms = get_the_terms($p->get_id(), 'product_cat');
        if (is_array($terms)) {
          foreach ($terms as $term) {
            $cats[] = array(
              'id'   => (int) $term->term_id,
              'name' => $term->name,
              'slug' => $term->slug,
            );
          }
        }
        $products[] = array(
          'id'                => (int) $p->get_id(),
          'name'              => $p->get_name(),
          'slug'              => $p->get_slug(),
          'price'             => $p->get_price(),
          'regular_price'     => $p->get_regular_price(),
          'sale_price'        => $p->get_sale_price(),
          'short_description' => $p->get_short_description(),
          'description'       => $p->get_description(),
          'stock_status'      => $p->get_stock_status(),
          'stock_quantity'    => $p->get_stock_quantity(),
          'average_rating'    => $p->get_average_rating(),
          'rating_count'      => $p->get_rating_count(),
          'total_sales'       => $p->get_total_sales(),
          'images'            => $images,
          'categories'        => $cats,
        );
      }

      $terms = get_terms(array(
        'taxonomy'   => 'product_cat',
        'hide_empty' => false,
        'number'     => 30,
      ));
      $categories = array();
      if (is_array($terms)) {
        foreach ($terms as $t) {
          $thumb_id = get_term_meta($t->term_id, 'thumbnail_id', true);
          $thumb_url = $thumb_id ? wp_get_attachment_image_url($thumb_id, 'full') : '';
          $categories[] = array(
            'id'    => (int) $t->term_id,
            'name'  => $t->name,
            'slug'  => $t->slug,
            'count' => (int) $t->count,
            'image' => $thumb_url ? array('src' => $thumb_url) : null,
          );
        }
      }

      return rest_ensure_response(array(
        'ok'         => true,
        'products'   => $products,
        'categories' => $categories,
      ));
    },
  ));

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
        'message' => 'کد تایید ۶ رقمی از طریق سامانه پیامکی فراز اس‌ام‌اس ارسال شد.',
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
      $wp_user = zabilo_find_or_create_customer_by_phone($phone, $requested_name);
      $profile = $wp_user instanceof WP_User
        ? zabilo_format_customer_profile($wp_user, $phone)
        : array(
            'name'   => $requested_name !== '' ? $requested_name : 'کاربر زبیلو',
            'phone'  => $phone,
            'email'  => '',
            'avatar' => '',
          );

      $token = zabilo_issue_customer_token($phone);

      return rest_ensure_response(array(
        'ok'       => true,
        'token'    => $token,
        'customer' => $profile,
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

      $name = trim(sanitize_text_field((string) ($req->get_param('name') ?: '')));
      $email = trim(sanitize_email((string) ($req->get_param('email') ?: '')));
      $avatar_raw = $req->get_param('avatar');
      $addresses_raw = $req->get_param('addresses');

      $update_args = array('ID' => $wp_user->ID);
      if ($name !== '') {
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

      $verified_phone = zabilo_verify_customer_token_from_request($req);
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

      $slot_input = $req->get_param('deliverySlot');
      $shipping_method = sanitize_text_field((string) ($req->get_param('shippingMethod') ?: 'standard'));
      if (!in_array($shipping_method, array('standard', 'express', 'cold_chain'), true)) {
        $shipping_method = 'standard';
      }

      $payment_method = sanitize_text_field((string) ($req->get_param('paymentMethod') ?: 'online'));
      if (!in_array($payment_method, array('online', 'cod', 'wallet'), true)) {
        $payment_method = 'online';
      }

      $customer_name = sanitize_text_field((string) ($req->get_param('customerName') ?: 'کاربر زبیلو'));
      $customer_note = sanitize_textarea_field((string) ($req->get_param('customerNote') ?: ''));
      $coupon_code = strtoupper(sanitize_text_field((string) ($req->get_param('couponCode') ?: '')));

      $order = wc_create_order();
      if (is_wp_error($order)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'خطا در ایجاد سفارش ووکامرس.'), 500);
      }

      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone, $customer_name);
      if ($wp_user instanceof WP_User) {
        $order->set_customer_id((int) $wp_user->ID);
      }

      $added_count = 0;
      $subtotal = 0;
      foreach ($items_input as $entry) {
        if (!is_array($entry)) continue;
        $pid = isset($entry['productId']) ? absint($entry['productId']) : 0;
        $qty = isset($entry['quantity']) ? max(1, min(99, absint($entry['quantity']))) : 1;
        $product = $pid > 0 ? wc_get_product($pid) : null;
        if (!$product || $product->get_status() !== 'publish') {
          continue;
        }
        $order->add_product($product, $qty);
        $subtotal += ((float) $product->get_price()) * $qty;
        $added_count++;
      }

      if ($added_count === 0) {
        $order->delete(true);
        return new WP_REST_Response(array('ok' => false, 'message' => 'محصول معتبری در سبد خرید یافت نشد.'), 400);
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

      $s = zabilo_get_settings();
      $free_threshold = (int) $s['free_shipping_threshold'];
      $base_fee = ($free_threshold > 0 && $subtotal >= $free_threshold) ? 0 : (int) $s['standard_delivery_fee'];
      $express_fee = ($shipping_method === 'express' && !empty($s['express_enabled'])) ? (int) $s['express_delivery_fee'] : 0;

      $slot_extra = 0;
      $delivery_window_label = 'ارسال هماهنگ‌شده';
      if (is_array($slot_input)) {
        $slot_id = sanitize_key((string) ($slot_input['id'] ?? ''));
        foreach ((array) $s['slots'] as $cfg_slot) {
          if (isset($cfg_slot['id']) && $cfg_slot['id'] === $slot_id) {
            $slot_extra = max(0, (int) ($cfg_slot['extraFee'] ?? 0));
            $delivery_window_label = trim(($cfg_slot['dayLabel'] ?? '') . ' (' . ($cfg_slot['timeLabel'] ?? '') . ')');
            break;
          }
        }
        if ($delivery_window_label === 'ارسال هماهنگ‌شده' && !empty($slot_input['dayLabel'])) {
          $delivery_window_label = sanitize_text_field($slot_input['dayLabel'] . (!empty($slot_input['timeLabel']) ? ' (' . $slot_input['timeLabel'] . ')' : ''));
        }
      }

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
        'cod'    => 'پرداخت درب منزل',
        'wallet' => 'کیف پول زبیلو',
      );
      $order->set_payment_method($payment_method);
      $order->set_payment_method_title($payment_titles[$payment_method] ?? 'پرداخت آنلاین');
      if ($customer_note !== '') {
        $order->set_customer_note($customer_note);
      }

      $order->update_meta_data('_zabilo_source', 'mobile_app');
      $order->update_meta_data('_zabilo_delivery_window', $delivery_window_label);
      $order->update_meta_data('_zabilo_shipping_method', $shipping_method);

      if (isset($address_input['lat'], $address_input['lng']) && is_numeric($address_input['lat']) && is_numeric($address_input['lng'])) {
        $lat_num = (float) $address_input['lat'];
        $lng_num = (float) $address_input['lng'];
        if ($lat_num >= -90 && $lat_num <= 90 && $lng_num >= -180 && $lng_num <= 180) {
          $lat_str = number_format($lat_num, 6, '.', '');
          $lng_str = number_format($lng_num, 6, '.', '');
          $order->update_meta_data('_zabilo_delivery_lat', $lat_str);
          $order->update_meta_data('_zabilo_delivery_lng', $lng_str);
          $order->update_meta_data('_zabilo_map_url', 'https://maps.google.com/?q=' . $lat_str . ',' . $lng_str);
        }
      }

      $order->calculate_totals();
      $order->update_status('processing', 'ثبت‌شده از طریق اپلیکیشن زبیلو');
      $order->save();

      if ($wp_user instanceof WP_User && is_array($address_input)) {
        zabilo_upsert_order_address_for_user($wp_user, $address_input);
      }

      set_transient($rate_key, 1, 10);

      return rest_ensure_response(array(
        'ok'    => true,
        'order' => zabilo_format_wc_order_for_app($order),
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
});

// 3. Show Zabilo Delivery Slot, Shipping Method & Courier Map Coordinates inside WooCommerce Admin Orders
add_action('woocommerce_admin_order_data_after_shipping_address', function ($order) {
  $window = $order->get_meta('_zabilo_delivery_window');
  $method = $order->get_meta('_zabilo_shipping_method');
  $lat = $order->get_meta('_zabilo_delivery_lat');
  $lng = $order->get_meta('_zabilo_delivery_lng');
  $map_url = $order->get_meta('_zabilo_map_url');
  if ($lat !== '' && $lng !== '' && !$map_url) {
    $map_url = 'https://maps.google.com/?q=' . $lat . ',' . $lng;
  }

  if ($window || $method || ($lat !== '' && $lng !== '')) {
    echo '<div style="margin-top:10px;padding:10px 12px;background:#eef8f0;border:1px solid #cce7d2;border-radius:8px;">';
    if ($method) {
      echo '<p style="margin:0 0 4px;"><strong>روش ارسال زبیلو:</strong> ' . esc_html($method) . '</p>';
    }
    if ($window) {
      echo '<p style="margin:0 0 6px;"><strong>بازه زمانی تحویل:</strong> ' . esc_html($window) . '</p>';
    }
    if ($lat !== '' && $lng !== '' && $map_url) {
      $neshan_url = 'https://neshan.org/maps/places/' . rawurlencode($lat . ',' . $lng) . '#c' . rawurlencode($lat . '-' . $lng . '-17z');
      echo '<div style="margin-top:6px;padding-top:6px;border-top:1px dashed #b7dfc0;">';
      echo '<p style="margin:0 0 6px;"><strong>موقعیت مکانی پیک (لوکیشن):</strong> <code dir="ltr">' . esc_html($lat . ', ' . $lng) . '</code></p>';
      echo '<p style="margin:0 0 6px;display:flex;gap:6px;flex-wrap:wrap;">';
      echo '<a class="button button-primary" target="_blank" rel="noopener noreferrer" href="' . esc_url($map_url) . '">باز کردن در گوگل‌مپ (ارسال به پیک)</a>';
      echo '<a class="button" target="_blank" rel="noopener noreferrer" href="' . esc_url($neshan_url) . '">مشاهده در نقشه نشان</a>';
      echo '</p>';
      echo '<input type="text" readonly dir="ltr" onclick="this.select();" value="' . esc_attr($map_url) . '" style="width:100%;font-size:11px;background:#fff;" />';
      echo '</div>';
    }
    echo '</div>';
  }
});

// 4. WordPress Admin Menu & Submenu Pages for Zabilo App Management
add_action('admin_menu', function () {
  $requests = get_option(ZABILO_REQUESTS_OPTION, array());
  $new_count = 0;
  if (is_array($requests)) {
    foreach ($requests as $r) {
      if (is_array($r) && ($r['status'] ?? 'new') === 'new') {
        $new_count++;
      }
    }
  }
  $menu_badge = $new_count > 0 ? ' <span class="awaiting-mod">' . (int) $new_count . '</span>' : '';

  add_menu_page(
    'تنظیمات اپلیکیشن زبیلو',
    'اپلیکیشن زبیلو' . $menu_badge,
    'manage_options',
    'zabilo-app-bridge',
    'zabilo_render_admin_page',
    'dashicons-smartphone',
    56
  );

  add_submenu_page(
    'zabilo-app-bridge',
    'درخواست‌های محصول مشتریان',
    'درخواست‌های محصول' . $menu_badge,
    'manage_options',
    'zabilo-product-requests',
    'zabilo_render_product_requests_page'
  );
});

add_action('admin_enqueue_scripts', function ($hook) {
  if ($hook === 'toplevel_page_zabilo-app-bridge') {
    wp_enqueue_media();
  }
});

function zabilo_request_status_label($status) {
  $map = array(
    'new'      => 'جدید',
    'reviewed' => 'در حال بررسی',
    'stocked'  => 'موجود شده',
    'rejected' => 'ناممکن',
  );
  return $map[$status] ?? 'جدید';
}

function zabilo_render_product_requests_page() {
  if (!current_user_can('manage_options')) {
    return;
  }

  $requests = get_option(ZABILO_REQUESTS_OPTION, array());
  if (!is_array($requests)) {
    $requests = array();
  }

  $notice = '';
  if (isset($_POST['zabilo_req_action'], $_POST['zabilo_req_idx']) && check_admin_referer('zabilo_manage_requests')) {
    $idx = absint($_POST['zabilo_req_idx']);
    $action = sanitize_key((string) $_POST['zabilo_req_action']);
    if (isset($requests[$idx]) && is_array($requests[$idx])) {
      if ($action === 'delete') {
        array_splice($requests, $idx, 1);
        update_option(ZABILO_REQUESTS_OPTION, $requests);
        $notice = 'درخواست مورد نظر حذف شد.';
      } elseif (in_array($action, array('new', 'reviewed', 'stocked', 'rejected'), true)) {
        $requests[$idx]['status'] = $action;
        update_option(ZABILO_REQUESTS_OPTION, $requests);
        $notice = 'وضعیت درخواست بروزرسانی شد.';
      }
    }
  }
  ?>
  <div class="wrap" style="direction:rtl;text-align:right;font-family:tahoma,sans-serif;">
    <h1 style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <span>درخواست‌های محصول ارسال‌شده از اپلیکیشن زبیلو</span>
      <a class="button" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-app-bridge')); ?>">بازگشت به تنظیمات زبیلو</a>
    </h1>

    <?php if ($notice): ?>
      <div class="notice notice-success is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;margin-top:12px;">
      <?php if (empty($requests)): ?>
        <p style="margin:0;color:#646970;">هنوز درخواست محصولی از طرف مشتریان در اپلیکیشن ثبت نشده است.</p>
      <?php else: ?>
        <table class="widefat fixed striped">
          <thead>
            <tr>
              <th style="width:60px;">ردیف</th>
              <th>نام محصول درخواستی</th>
              <th>مشتری / شماره موبایل</th>
              <th style="width:170px;">تاریخ ثبت</th>
              <th style="width:130px;">وضعیت</th>
              <th style="width:260px;">مدیریت</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($requests as $idx => $item): ?>
              <?php
                $st = (string) ($item['status'] ?? 'new');
                $phone = (string) ($item['phone'] ?? '');
                $cname = (string) ($item['customerName'] ?? '');
                $created_raw = (string) ($item['createdAt'] ?? '');
                $ts = $created_raw ? strtotime($created_raw) : false;
                $created_fmt = $ts ? date_i18n('Y/m/d H:i', $ts) : $created_raw;
              ?>
              <tr>
                <td><?php echo (int) ($idx + 1); ?></td>
                <td><strong><?php echo esc_html($item['query'] ?? ''); ?></strong></td>
                <td>
                  <?php if ($cname): ?>
                    <span><?php echo esc_html($cname); ?></span><br />
                  <?php endif; ?>
                  <?php if ($phone): ?>
                    <code dir="ltr"><?php echo esc_html($phone); ?></code>
                  <?php elseif (!$cname): ?>
                    <span style="color:#888;">مهمان</span>
                  <?php endif; ?>
                </td>
                <td dir="ltr"><?php echo esc_html($created_fmt); ?></td>
                <td><strong><?php echo esc_html(zabilo_request_status_label($st)); ?></strong></td>
                <td>
                  <form method="post" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                    <?php wp_nonce_field('zabilo_manage_requests'); ?>
                    <input type="hidden" name="zabilo_req_idx" value="<?php echo (int) $idx; ?>" />
                    <select name="zabilo_req_action" onchange="this.form.submit()">
                      <option value="new" <?php selected($st, 'new'); ?>>جدید</option>
                      <option value="reviewed" <?php selected($st, 'reviewed'); ?>>در حال بررسی</option>
                      <option value="stocked" <?php selected($st, 'stocked'); ?>>موجود شده</option>
                      <option value="rejected" <?php selected($st, 'rejected'); ?>>ناممکن</option>
                    </select>
                    <button type="submit" name="zabilo_req_action" value="delete" class="button button-link-delete" onclick="return confirm('آیا از حذف این درخواست مطمئن هستید؟');">حذف</button>
                  </form>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      <?php endif; ?>
    </div>
  </div>
  <?php
}

function zabilo_render_admin_page() {
  if (!current_user_can('manage_options')) {
    return;
  }

  $saved_notice = '';
  if (isset($_POST['zabilo_save_btn']) && check_admin_referer('zabilo_save_settings')) {
    $current = zabilo_get_settings();

    $banners_raw = isset($_POST['banners']) && is_array($_POST['banners']) ? $_POST['banners'] : array();
    $clean_banners = array();
    foreach ($banners_raw as $idx => $b) {
      $title = sanitize_text_field($b['title'] ?? '');
      if (!$title) continue;
      $clean_banners[] = array(
        'id'               => 'b' . ($idx + 1),
        'title'            => $title,
        'highlight'        => sanitize_text_field($b['highlight'] ?? ''),
        'subtitle'         => sanitize_text_field($b['subtitle'] ?? ''),
        'ctaText'          => sanitize_text_field($b['ctaText'] ?? 'مشاهده'),
        'imageUrl'         => esc_url_raw($b['imageUrl'] ?? ''),
        'targetCategoryId' => sanitize_text_field($b['targetCategoryId'] ?? ''),
      );
    }

    $slots_raw = isset($_POST['slots']) && is_array($_POST['slots']) ? $_POST['slots'] : array();
    $clean_slots = array();
    foreach ($slots_raw as $idx => $sl) {
      $day = sanitize_text_field($sl['dayLabel'] ?? '');
      $time = sanitize_text_field($sl['timeLabel'] ?? '');
      if (!$day || !$time) continue;
      $methods_str = sanitize_text_field($sl['allowedMethods'] ?? 'standard,cold_chain');
      $methods = array_values(array_filter(array_map('trim', explode(',', $methods_str))));
      $clean_slots[] = array(
        'id'                     => sanitize_key($sl['id'] ?? ('slot-' . ($idx + 1))),
        'dayLabel'               => $day,
        'timeLabel'              => $time,
        'isExpress'              => !empty($sl['isExpress']),
        'isSameDay'              => !empty($sl['isSameDay']),
        'allowedShippingMethods' => !empty($methods) ? $methods : array('standard'),
        'extraFee'               => max(0, (int) ($sl['extraFee'] ?? 0)),
      );
    }

    $new_key = preg_replace('/[\r\n\t\x00-\x1F\x7F]/', '', trim(wp_unslash((string) ($_POST['faraz_api_key'] ?? ''))));
    $updated = array(
      'otp_enabled'               => !empty($_POST['otp_enabled']),
      'faraz_api_key'             => $new_key !== '' ? $new_key : $current['faraz_api_key'],
      'faraz_originator'          => sanitize_text_field(wp_unslash($_POST['faraz_originator'] ?? '')),
      'faraz_pattern_code'        => sanitize_text_field(wp_unslash($_POST['faraz_pattern_code'] ?? '')),
      'faraz_pattern_var'         => sanitize_text_field(wp_unslash($_POST['faraz_pattern_var'] ?? 'code')),
      'support_phone'             => sanitize_text_field($_POST['support_phone'] ?? ''),
      'express_banner_title'      => sanitize_text_field($_POST['express_banner_title'] ?? ''),
      'express_banner_subtitle'   => sanitize_text_field($_POST['express_banner_subtitle'] ?? ''),
      'free_shipping_threshold'   => max(0, (int) ($_POST['free_shipping_threshold'] ?? 500000)),
      'standard_delivery_fee'     => max(0, (int) ($_POST['standard_delivery_fee'] ?? 29000)),
      'express_delivery_fee'      => max(0, (int) ($_POST['express_delivery_fee'] ?? 15000)),
      'express_enabled'           => !empty($_POST['express_enabled']),
      'cold_chain_categories'     => sanitize_text_field($_POST['cold_chain_categories'] ?? ''),
      'scheduled_only_categories' => sanitize_text_field($_POST['scheduled_only_categories'] ?? ''),
      'same_day_cutoff_hour'      => min(23, max(0, (int) ($_POST['same_day_cutoff_hour'] ?? 20))),
      'banners'                   => !empty($clean_banners) ? $clean_banners : $current['banners'],
      'slots'                     => !empty($clean_slots) ? $clean_slots : $current['slots'],
    );
    update_option(ZABILO_BRIDGE_OPTION, $updated);
    $saved_notice = 'تنظیمات اپلیکیشن زبیلو با موفقیت ذخیره شد و بلافاصله روی اپ موبایل اعمال می‌شود.';
  }

  zabilo_get_signing_secret();
  $s = zabilo_get_settings();
  $requests = get_option(ZABILO_REQUESTS_OPTION, array());
  ?>
  <div class="wrap" style="direction:rtl;text-align:right;font-family:tahoma,sans-serif;">
    <h1>تنظیمات اپلیکیشن موبایل زبیلو + فراز اس‌ام‌اس</h1>
    <div style="background:#eef8f0;border:1px solid #b7dfc0;border-radius:8px;padding:12px 16px;margin:12px 0;">
      <strong>اتصال خودکار و امن اپلیکیشن فعال است (نسخه ۱.۵.۰):</strong>
      کاربران موبایل به‌صورت خودکار با پیشخوان وردپرس و مشتریان ووکامرس همگام می‌شوند (ثبت‌نام و ویرایش پروفایل دوطرفه، همگام‌سازی سفارش‌ها و آدرس‌ها، درخواست‌های محصول و کدهای پیامکی فراز اس‌ام‌اس).
      <br />
      آدرس وب‌سرویس پل ارتباطی: <code dir="ltr"><?php echo esc_html(rest_url('zabilo/v1/config')); ?></code>
    </div>

    <?php if ($saved_notice): ?>
      <div class="notice notice-success is-dismissible"><p><?php echo esc_html($saved_notice); ?></p></div>
    <?php endif; ?>

    <form method="post">
      <?php wp_nonce_field('zabilo_save_settings'); ?>

      <div style="background:#fff;padding:16px;border:1px solid #dcdcde;border-radius:8px;margin:16px 0;">
        <h2>۱. سامانه پیامکی فراز اس‌ام‌اس / ایران‌پیامک (OTP ورود به اپلیکیشن)</h2>
        <table class="form-table">
          <tr>
            <th>فعال‌سازی کد تایید واقعی با فراز اس‌ام‌اس</th>
            <td><label><input type="checkbox" name="otp_enabled" value="1" <?php checked(!empty($s['otp_enabled'])); ?> /> ارسال کد تایید پیامکی واقعی هنگام ورود در اپ</label></td>
          </tr>
          <tr>
            <th>کلید دسترسی (Api-Key)</th>
            <td>
              <input type="password" dir="ltr" class="regular-text" name="faraz_api_key" value="" placeholder="<?php echo !empty($s['faraz_api_key']) ? '•••••••• (ذخیره شده - برای تغییر وارد کنید)' : 'Api-Key از بخش خدمات و وب‌سرویس پنل'; ?>" />
            </td>
          </tr>
          <tr>
            <th>شماره خط ارسال‌کننده (line_number)</th>
            <td>
              <input type="text" dir="ltr" class="regular-text" name="faraz_originator" value="<?php echo esc_attr($s['faraz_originator']); ?>" placeholder="3000505" />
              <p class="description">شماره خط خدماتی بدون فاصله (مثلاً <code>3000505</code> یا <code>90008361</code> یا خط اختصاصی شما).</p>
            </td>
          </tr>
          <tr>
            <th>کد پترن (Pattern Code)</th>
            <td><input type="text" dir="ltr" class="regular-text" name="faraz_pattern_code" value="<?php echo esc_attr($s['faraz_pattern_code']); ?>" /></td>
          </tr>
          <tr>
            <th>نام متغیر کد در پترن</th>
            <td>
              <input type="text" dir="ltr" class="regular-text" name="faraz_pattern_var" value="<?php echo esc_attr($s['faraz_pattern_var']); ?>" placeholder="code" />
              <p class="description">نکته برای خواندن خودکار پیامک در گوشی: در انتهای متن پترن خود یک خط جدید با فرمت <code dir="ltr">@zebilo.ir #%code%</code> اضافه کنید تا کروم و صفحه کلید موبایل کد را خودکار پر کنند.</p>
            </td>
          </tr>
        </table>
      </div>

      <div style="background:#fff;padding:16px;border:1px solid #dcdcde;border-radius:8px;margin:16px 0;">
        <h2>۲. مدیریت بنرهای صفحه اصلی و تنظیمات عمومی اپلیکیشن</h2>
        <table class="form-table" style="margin-bottom:14px;">
          <tr>
            <th>عنوان بنر ارسال سریع (صفحه دسته‌بندی‌ها)</th>
            <td><input type="text" class="regular-text" name="express_banner_title" value="<?php echo esc_attr($s['express_banner_title']); ?>" /></td>
          </tr>
          <tr>
            <th>توضیح بنر ارسال سریع</th>
            <td><input type="text" class="large-text" name="express_banner_subtitle" value="<?php echo esc_attr($s['express_banner_subtitle']); ?>" /></td>
          </tr>
          <tr>
            <th>شماره تماس پشتیبانی</th>
            <td><input type="text" dir="ltr" class="regular-text" name="support_phone" value="<?php echo esc_attr($s['support_phone']); ?>" /></td>
          </tr>
        </table>
        <div id="zabilo-banners-wrap">
          <?php foreach ($s['banners'] as $i => $b): ?>
            <div class="zabilo-banner-row" style="border:1px solid #e5e7eb;padding:12px;border-radius:6px;margin-bottom:10px;background:#f9fafb;">
              <p style="display:flex;justify-content:space-between;align-items:center;">
                <strong>بنر شماره <?php echo (int) ($i + 1); ?> (نمایش زیر دسته‌بندی‌های خانه)</strong>
                <button type="button" class="button zabilo-remove-banner">حذف بنر</button>
              </p>
              <input type="text" name="banners[<?php echo (int) $i; ?>][title]" value="<?php echo esc_attr($b['title']); ?>" placeholder="عنوان بنر" style="width:22%;" />
              <input type="text" name="banners[<?php echo (int) $i; ?>][highlight]" value="<?php echo esc_attr($b['highlight']); ?>" placeholder="متن تخفیف (مثلاً ۳۰٪ تخفیف)" style="width:20%;" />
              <input type="text" name="banners[<?php echo (int) $i; ?>][subtitle]" value="<?php echo esc_attr($b['subtitle']); ?>" placeholder="توضیح بنر" style="width:28%;" />
              <input type="text" name="banners[<?php echo (int) $i; ?>][ctaText]" value="<?php echo esc_attr($b['ctaText'] ?? 'مشاهده'); ?>" placeholder="متن دکمه" style="width:12%;" />
              <input type="text" dir="ltr" name="banners[<?php echo (int) $i; ?>][targetCategoryId]" value="<?php echo esc_attr($b['targetCategoryId'] ?? ''); ?>" placeholder="اسلاگ دسته مقصد" style="width:15%;" />
              <div style="margin-top:8px;">
                <input type="url" dir="ltr" class="zabilo-img-input" name="banners[<?php echo (int) $i; ?>][imageUrl]" value="<?php echo esc_attr($b['imageUrl'] ?? ''); ?>" placeholder="لینک تصویر بنر (URL)" style="width:70%;" />
                <button type="button" class="button zabilo-pick-media">انتخاب از رسانه</button>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
        <button type="button" id="zabilo-add-banner" class="button">+ افزودن بنر جدید</button>
        <p class="description" style="margin-top:8px;">بنرها بلافاصله پس از ذخیره زیر بخش دسته‌بندی‌های صفحه اصلی اپلیکیشن نمایش داده می‌شوند.</p>
      </div>

      <div style="background:#fff;padding:16px;border:1px solid #dcdcde;border-radius:8px;margin:16px 0;">
        <h2>۳. مدیریت زمان تحویل کالا و قوانین ارسال</h2>
        <table class="form-table">
          <tr>
            <th>آستانه ارسال رایگان (تومان)</th>
            <td><input type="number" dir="ltr" name="free_shipping_threshold" value="<?php echo esc_attr($s['free_shipping_threshold']); ?>" /></td>
          </tr>
          <tr>
            <th>هزینه پایه ارسال عادی (تومان)</th>
            <td><input type="number" dir="ltr" name="standard_delivery_fee" value="<?php echo esc_attr($s['standard_delivery_fee']); ?>" /></td>
          </tr>
          <tr>
            <th>هزینه مازاد پیک سریع (تومان)</th>
            <td><input type="number" dir="ltr" name="express_delivery_fee" value="<?php echo esc_attr($s['express_delivery_fee']); ?>" /></td>
          </tr>
          <tr>
            <th>فعال بودن پیک سریع</th>
            <td><label><input type="checkbox" name="express_enabled" value="1" <?php checked(!empty($s['express_enabled'])); ?> /> امکان انتخاب پیک سریع در سبد خرید</label></td>
          </tr>
          <tr>
            <th>دسته‌بندی‌های نیازمند ارسال یخچالی (با کاما)</th>
            <td><input type="text" dir="ltr" class="regular-text" name="cold_chain_categories" value="<?php echo esc_attr($s['cold_chain_categories']); ?>" placeholder="dairy,protein" /></td>
          </tr>
          <tr>
            <th>دسته‌بندی‌های ارسال زمان‌بندی‌شده (با کاما)</th>
            <td><input type="text" dir="ltr" class="regular-text" name="scheduled_only_categories" value="<?php echo esc_attr($s['scheduled_only_categories']); ?>" placeholder="cleaning,canned" /></td>
          </tr>
          <tr>
            <th>ساعت قطع ارسال هم‌روز (۰ تا ۲۳)</th>
            <td><input type="number" dir="ltr" min="0" max="23" name="same_day_cutoff_hour" value="<?php echo esc_attr($s['same_day_cutoff_hour']); ?>" /></td>
          </tr>
        </table>

        <h3>بازه‌های زمانی تحویل</h3>
        <?php foreach ($s['slots'] as $i => $sl): ?>
          <div style="border:1px solid #e5e7eb;padding:10px;border-radius:6px;margin-bottom:8px;">
            <input type="hidden" name="slots[<?php echo (int) $i; ?>][id]" value="<?php echo esc_attr($sl['id']); ?>" />
            <input type="text" name="slots[<?php echo (int) $i; ?>][dayLabel]" value="<?php echo esc_attr($sl['dayLabel']); ?>" placeholder="روز (مثلاً امروز)" style="width:18%;" />
            <input type="text" name="slots[<?php echo (int) $i; ?>][timeLabel]" value="<?php echo esc_attr($sl['timeLabel']); ?>" placeholder="بازه ساعت" style="width:20%;" />
            <input type="text" dir="ltr" name="slots[<?php echo (int) $i; ?>][allowedMethods]" value="<?php echo esc_attr(implode(',', (array) ($sl['allowedShippingMethods'] ?? array('standard')))); ?>" placeholder="express,cold_chain,standard" style="width:28%;" />
            <input type="number" dir="ltr" name="slots[<?php echo (int) $i; ?>][extraFee]" value="<?php echo esc_attr($sl['extraFee'] ?? 0); ?>" placeholder="هزینه اضافه" style="width:12%;" />
            <label style="margin:0 6px;"><input type="checkbox" name="slots[<?php echo (int) $i; ?>][isExpress]" value="1" <?php checked(!empty($sl['isExpress'])); ?> /> سریع</label>
            <label><input type="checkbox" name="slots[<?php echo (int) $i; ?>][isSameDay]" value="1" <?php checked(!empty($sl['isSameDay'])); ?> /> هم‌روز</label>
          </div>
        <?php endforeach; ?>
      </div>

      <p><button type="submit" name="zabilo_save_btn" class="button button-primary button-large">ذخیره تنظیمات اپلیکیشن زبیلو</button></p>
    </form>

    <div style="background:#fff;padding:16px;border:1px solid #dcdcde;border-radius:8px;margin-top:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;">
        <h2 style="margin:0;">درخواست‌های محصول مشتریان</h2>
        <a class="button button-secondary" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-product-requests')); ?>">
          مدیریت کامل درخواست‌ها (<?php echo is_array($requests) ? (int) count($requests) : 0; ?>)
        </a>
      </div>
      <?php if (!empty($requests) && is_array($requests)): ?>
        <ul style="margin:8px 0 0 0;">
          <?php foreach (array_slice($requests, 0, 5) as $req): ?>
            <li>
              <strong><?php echo esc_html($req['query'] ?? ''); ?></strong>
              <?php if (!empty($req['phone'])): ?>
                — <code dir="ltr"><?php echo esc_html($req['phone']); ?></code>
              <?php endif; ?>
              — <?php echo esc_html(zabilo_request_status_label($req['status'] ?? 'new')); ?>
            </li>
          <?php endforeach; ?>
        </ul>
      <?php else: ?>
        <p style="margin:0;color:#646970;">هنوز درخواست محصولی ثبت نشده است. درخواست‌های ثبت‌شده از بخش جستجوی اپلیکیشن در این بخش و منوی «درخواست‌های محصول» نمایش داده می‌شوند.</p>
      <?php endif; ?>
    </div>
  </div>
  <script>
    jQuery(function($){
      $(document).on('click', '.zabilo-pick-media', function(e){
        e.preventDefault();
        var input = $(this).siblings('.zabilo-img-input');
        var frame = wp.media({ title: 'انتخاب تصویر بنر زبیلو', multiple: false });
        frame.on('select', function(){
          var att = frame.state().get('selection').first().toJSON();
          input.val(att.url);
        });
        frame.open();
      });

      $('#zabilo-add-banner').on('click', function(){
        var idx = $('#zabilo-banners-wrap .zabilo-banner-row').length;
        var html = '<div class="zabilo-banner-row" style="border:1px solid #e5e7eb;padding:12px;border-radius:6px;margin-bottom:10px;background:#f9fafb;">' +
          '<p style="display:flex;justify-content:space-between;align-items:center;"><strong>بنر جدید ' + (idx + 1) + '</strong>' +
          '<button type="button" class="button zabilo-remove-banner">حذف بنر</button></p>' +
          '<input type="text" name="banners[' + idx + '][title]" value="" placeholder="عنوان بنر" style="width:22%;" /> ' +
          '<input type="text" name="banners[' + idx + '][highlight]" value="" placeholder="متن تخفیف" style="width:20%;" /> ' +
          '<input type="text" name="banners[' + idx + '][subtitle]" value="" placeholder="توضیح بنر" style="width:28%;" /> ' +
          '<input type="text" name="banners[' + idx + '][ctaText]" value="مشاهده" placeholder="متن دکمه" style="width:12%;" /> ' +
          '<input type="text" dir="ltr" name="banners[' + idx + '][targetCategoryId]" value="" placeholder="اسلاگ دسته مقصد" style="width:15%;" />' +
          '<div style="margin-top:8px;">' +
          '<input type="url" dir="ltr" class="zabilo-img-input" name="banners[' + idx + '][imageUrl]" value="" placeholder="لینک تصویر بنر (URL)" style="width:70%;" /> ' +
          '<button type="button" class="button zabilo-pick-media">انتخاب از رسانه</button></div></div>';
        $('#zabilo-banners-wrap').append(html);
      });

      $(document).on('click', '.zabilo-remove-banner', function(){
        $(this).closest('.zabilo-banner-row').remove();
      });
    });
  </script>
  <?php
}
