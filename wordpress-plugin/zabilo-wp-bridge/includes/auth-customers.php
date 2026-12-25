<?php
/**
 * Zabilo Customer Token Auth, Profile, Addresses & Support Helpers
 */

if (!defined('ABSPATH')) {
  exit;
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

function zabilo_find_or_create_customer_by_phone($phone, $requested_name = '', $grant_signup_gift = false) {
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

  if ($grant_signup_gift && !get_user_meta($user_id, '_zabilo_signup_gift_granted', true)) {
    update_user_meta($user_id, '_zabilo_signup_gift_granted', '1');
    $wallet_cfg = zabilo_get_wallet_referral_settings();
    $signup_gift = max(0, (int) ($wallet_cfg['signup_gift_amount'] ?? 0));
    if ($signup_gift > 0) {
      zabilo_credit_user_wallet(
        $user_id,
        $signup_gift,
        'هدیه خوش‌آمدگویی ثبت‌نام در زبیلو',
        'signup',
        0,
        'signup_gift_' . $user_id
      );
    }
  }

  return get_userdata($user_id);
}

function zabilo_extract_valid_coords($lat_raw, $lng_raw) {
  if ($lat_raw === null || $lng_raw === null || $lat_raw === '' || $lng_raw === '') {
    return null;
  }
  if (!is_numeric($lat_raw) || !is_numeric($lng_raw)) {
    return null;
  }
  $lat = (float) $lat_raw;
  $lng = (float) $lng_raw;
  if (!is_finite($lat) || !is_finite($lng)) {
    return null;
  }
  if ($lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
    return null;
  }
  if ($lat == 0.0 && $lng == 0.0) {
    return null;
  }
  return array(
    'lat' => round($lat, 6),
    'lng' => round($lng, 6),
  );
}

function zabilo_validate_addresses_have_coords(array $raw_list, array $existing_addresses = array()) {
  $existing_by_id = array();
  foreach ($existing_addresses as $idx => $prev) {
    if (!is_array($prev)) {
      continue;
    }
    $prev_id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($prev['id'] ?? ('addr-' . ($idx + 1))));
    if ($prev_id !== '') {
      $existing_by_id[$prev_id] = $prev;
    }
  }

  foreach ($raw_list as $idx => $item) {
    if (!is_array($item)) {
      continue;
    }
    $line = trim(sanitize_text_field((string) ($item['addressLine'] ?? $item['address_1'] ?? '')));
    if ($line === '') {
      continue;
    }
    $coords = zabilo_extract_valid_coords($item['lat'] ?? null, $item['lng'] ?? null);
    if (is_array($coords)) {
      continue;
    }

    // Legacy untouched addresses that were already saved without coordinates should not block saving other addresses
    $item_id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($item['id'] ?? ''));
    if ($item_id !== '' && isset($existing_by_id[$item_id])) {
      $prev = $existing_by_id[$item_id];
      $prev_coords = zabilo_extract_valid_coords($prev['lat'] ?? null, $prev['lng'] ?? null);
      $prev_line = trim(sanitize_text_field((string) ($prev['addressLine'] ?? $prev['address_1'] ?? '')));
      $prev_city = trim(sanitize_text_field((string) ($prev['city'] ?? '')));
      $prev_postal = trim(sanitize_text_field((string) ($prev['postalCode'] ?? '')));
      $prev_label = trim(sanitize_text_field((string) ($prev['label'] ?? 'آدرس من'))) ?: 'آدرس من';

      $cur_city = trim(sanitize_text_field((string) ($item['city'] ?? '')));
      $cur_postal = trim(sanitize_text_field((string) ($item['postalCode'] ?? '')));
      $cur_label = trim(sanitize_text_field((string) ($item['label'] ?? 'آدرس من'))) ?: 'آدرس من';

      if (
        !is_array($prev_coords)
        && $prev_line === $line
        && $prev_city === $cur_city
        && $prev_postal === $cur_postal
        && $prev_label === $cur_label
      ) {
        continue;
      }
    }

    return false;
  }
  return true;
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
    $coords = zabilo_extract_valid_coords($item['lat'] ?? null, $item['lng'] ?? null);
    if (is_array($coords)) {
      $entry['lat'] = $coords['lat'];
      $entry['lng'] = $coords['lng'];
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
  $wallet_balance = zabilo_get_user_wallet_balance($user->ID);

  return array(
    'id'            => (int) $user->ID,
    'name'          => $full_name,
    'phone'         => $phone,
    'email'         => $raw_email,
    'avatar'        => $avatar,
    'addresses'     => $addresses,
    'walletBalance' => $wallet_balance,
  );
}

function zabilo_default_faqs_seed() {
  return array(
    array(
      'id'        => 'faq-1',
      'question'  => 'سفارش‌ها در چه بازه زمانی ارسال می‌شوند؟',
      'answer'    => 'سفارش‌های فوری تا ۲ ساعت و سفارش‌های زمان‌بندی‌شده در بازه انتخابی شما تحویل داده می‌شوند.',
      'sortOrder' => 1,
    ),
    array(
      'id'        => 'faq-2',
      'question'  => 'چگونه می‌توانم از موجودی کیف پول زبیلو استفاده کنم؟',
      'answer'    => 'در مرحله تسویه حساب می‌توانید استفاده از موجودی کیف پول زبیلو را فعال کنید؛ کل موجودی شما از مبلغ سفارش کسر شده و در صورت باقی ماندن مبلغ، مابقی به‌صورت آنلاین قابل پرداخت است.',
      'sortOrder' => 2,
    ),
    array(
      'id'        => 'faq-3',
      'question'  => 'پاداش دعوت از دوستان چه زمانی واریز می‌شود؟',
      'answer'    => 'به محض اینکه دوست شما با شماره دعوت‌شده ثبت‌نام کرده و اولین خرید خود را نهایی کند، مبلغ پاداش به‌طور خودکار به کیف پول شما اضافه می‌شود.',
      'sortOrder' => 3,
    ),
  );
}

function zabilo_get_faqs() {
  $stored = get_option(ZABILO_FAQS_OPTION, null);
  if ($stored === null) {
    $seed = zabilo_default_faqs_seed();
    update_option(ZABILO_FAQS_OPTION, $seed);
    return $seed;
  }
  if (!is_array($stored)) {
    return array();
  }
  $clean = array();
  foreach ($stored as $item) {
    if (!is_array($item) || empty($item['question']) || empty($item['answer'])) {
      continue;
    }
    $clean[] = array(
      'id'        => sanitize_text_field((string) ($item['id'] ?? ('faq-' . wp_generate_password(6, false, false)))),
      'question'  => sanitize_text_field((string) $item['question']),
      'answer'    => sanitize_textarea_field((string) $item['answer']),
      'sortOrder' => (int) ($item['sortOrder'] ?? 0),
    );
  }
  usort($clean, function ($a, $b) {
    return ((int) ($a['sortOrder'] ?? 0)) - ((int) ($b['sortOrder'] ?? 0));
  });
  return $clean;
}

function zabilo_get_tickets() {
  $raw = get_option(ZABILO_TICKETS_OPTION, array());
  return is_array($raw) ? array_values($raw) : array();
}

function zabilo_get_wallet_referral_settings() {
  $defaults = array(
    'reward_amount'             => 50000,
    'signup_gift_amount'        => 25000,
    'download_url'              => home_url('/'),
    'invite_template'           => "سلام! من از اپلیکیشن زبیلو خرید می‌کنم و پیشنهاد می‌کنم تو هم نصبش کنی:\n{link}",
    'cashback_enabled'          => false,
    'cashback_percent'          => 3,
    'cashback_min_order_amount' => 250000,
    'cashback_max_per_order'    => 50000,
    'cashback_expiry_days'      => 14,
  );
  $saved = get_option(ZABILO_WALLET_SETTINGS_OPTION, array());
  if (!is_array($saved)) {
    $saved = array();
  }
  $merged = wp_parse_args($saved, $defaults);
  $merged['reward_amount'] = max(0, (int) $merged['reward_amount']);
  $merged['signup_gift_amount'] = max(0, (int) ($merged['signup_gift_amount'] ?? 25000));
  $merged['download_url'] = esc_url_raw((string) $merged['download_url'], array('http', 'https')) ?: home_url('/');
  $merged['cashback_enabled'] = !empty($merged['cashback_enabled']);
  $cb_pct = (float) ($merged['cashback_percent'] ?? 3);
  if (!is_finite($cb_pct)) {
    $cb_pct = 0;
  }
  $merged['cashback_percent'] = round(max(0, min(50, $cb_pct)), 2);
  $merged['cashback_min_order_amount'] = max(0, (int) ($merged['cashback_min_order_amount'] ?? 0));
  $merged['cashback_max_per_order'] = max(0, (int) ($merged['cashback_max_per_order'] ?? 0));
  $merged['cashback_expiry_days'] = max(1, min(365, (int) ($merged['cashback_expiry_days'] ?? 14)));
  return $merged;
}
