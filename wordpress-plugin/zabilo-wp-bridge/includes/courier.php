<?php
/**
 * Zabilo Courier Management Module
 * Handles the `zabilo_courier` WordPress role, courier token authentication,
 * delivery missions table, courier REST API endpoints, and WP Admin management UI.
 */

if (!defined('ABSPATH')) {
  exit;
}

if (!defined('ZABILO_COURIER_ROLE')) {
  define('ZABILO_COURIER_ROLE', 'zabilo_courier');
}
if (!defined('ZABILO_COURIER_CAP')) {
  define('ZABILO_COURIER_CAP', 'zabilo_courier_access');
}
if (!defined('ZABILO_COURIER_DB_VERSION')) {
  define('ZABILO_COURIER_DB_VERSION', '1');
}
if (!defined('ZABILO_COURIER_DB_VERSION_OPTION')) {
  define('ZABILO_COURIER_DB_VERSION_OPTION', 'zabilo_courier_db_version');
}

function zabilo_courier_to_english_digits($raw) {
  $persian = array('۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩');
  $english = array('0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9');
  return str_replace($persian, $english, (string) $raw);
}

function zabilo_register_courier_role() {
  $role = get_role(ZABILO_COURIER_ROLE);
  if (!$role) {
    add_role(ZABILO_COURIER_ROLE, 'پیک زبیلو', array(
      'read'              => true,
      ZABILO_COURIER_CAP  => true,
    ));
  } elseif (!$role->has_cap(ZABILO_COURIER_CAP)) {
    $role->add_cap(ZABILO_COURIER_CAP);
  }
}
add_action('init', 'zabilo_register_courier_role', 5);

function zabilo_courier_missions_table() {
  global $wpdb;
  return $wpdb->prefix . 'zabilo_courier_missions';
}

function zabilo_ensure_courier_table($force = false) {
  static $verified = false;
  if ($verified && !$force) {
    return;
  }

  $installed = (string) get_option(ZABILO_COURIER_DB_VERSION_OPTION, '');
  if (!$force && $installed === ZABILO_COURIER_DB_VERSION) {
    $verified = true;
    return;
  }

  global $wpdb;
  $table = zabilo_courier_missions_table();
  $charset_collate = $wpdb->get_charset_collate();

  if (!function_exists('dbDelta')) {
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
  }

  $sql = "CREATE TABLE {$table} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id BIGINT(20) UNSIGNED NOT NULL,
    courier_user_id BIGINT(20) UNSIGNED NOT NULL,
    assigned_by BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    delivery_date VARCHAR(10) NOT NULL DEFAULT '',
    delivery_date_jalali VARCHAR(16) NOT NULL DEFAULT '',
    slot_id VARCHAR(64) NOT NULL DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'assigned',
    started_at DATETIME NULL,
    delivered_at DATETIME NULL,
    collected_amount BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    payment_collected_method VARCHAR(32) NOT NULL DEFAULT '',
    notes TEXT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_order_id (order_id),
    KEY idx_courier_status (courier_user_id, status),
    KEY idx_delivery_date (delivery_date)
  ) {$charset_collate};";

  dbDelta($sql);
  update_option(ZABILO_COURIER_DB_VERSION_OPTION, ZABILO_COURIER_DB_VERSION, true);
  $verified = true;
}

function zabilo_is_active_courier_user($user) {
  if (!($user instanceof WP_User)) {
    return false;
  }
  if (!user_can($user, ZABILO_COURIER_CAP)) {
    return false;
  }
  if (get_user_meta($user->ID, '_zabilo_courier_disabled', true) === '1') {
    return false;
  }
  return true;
}

function zabilo_get_active_courier_users() {
  if (!function_exists('get_users') || !defined('ZABILO_COURIER_ROLE')) {
    return array();
  }
  $users = get_users(array(
    'role'    => ZABILO_COURIER_ROLE,
    'orderby' => 'ID',
    'order'   => 'ASC',
  ));
  $active = array();
  foreach ((array) $users as $u) {
    if (zabilo_is_active_courier_user($u)) {
      $active[] = $u;
    }
  }
  return $active;
}

function zabilo_get_courier_token_version($user_id) {
  $ver = (int) get_user_meta(absint($user_id), '_zabilo_courier_token_ver', true);
  return $ver > 0 ? $ver : 1;
}

function zabilo_issue_courier_token(WP_User $user) {
  $uid = (int) $user->ID;
  $ver = zabilo_get_courier_token_version($uid);
  $payload = wp_json_encode(array(
    'uid'  => $uid,
    'role' => 'courier',
    'ver'  => $ver,
    'exp'  => time() + (30 * DAY_IN_SECONDS),
  ));
  $encoded = zabilo_base64url_encode($payload);
  $sig = hash_hmac('sha256', 'courier|' . $encoded, zabilo_get_signing_secret());
  return 'zblc1.' . $encoded . '.' . $sig;
}

function zabilo_verify_courier_token_from_request(WP_REST_Request $req) {
  $token = zabilo_extract_token_from_request($req);
  if ($token === '') {
    return null;
  }

  $parts = explode('.', $token);
  if (count($parts) !== 3 || $parts[0] !== 'zblc1') {
    return null;
  }

  $encoded = $parts[1];
  $sig = $parts[2];
  $expected_sig = hash_hmac('sha256', 'courier|' . $encoded, zabilo_get_signing_secret());
  if (!hash_equals($expected_sig, $sig)) {
    return null;
  }

  $json = zabilo_base64url_decode($encoded);
  if ($json === false) {
    return null;
  }
  $data = json_decode($json, true);
  if (!is_array($data) || ($data['role'] ?? '') !== 'courier') {
    return null;
  }

  $uid = absint($data['uid'] ?? 0);
  $exp = (int) ($data['exp'] ?? 0);
  $ver = (int) ($data['ver'] ?? 0);
  if ($uid <= 0 || $exp < time()) {
    return null;
  }

  $user = get_userdata($uid);
  if (!zabilo_is_active_courier_user($user)) {
    return null;
  }
  if ($ver !== zabilo_get_courier_token_version($uid)) {
    return null;
  }

  return $user;
}

function zabilo_rest_require_courier_token(WP_REST_Request $req) {
  $token = zabilo_extract_token_from_request($req);
  if ($token === '') {
    return new WP_Error(
      'zabilo_courier_missing_token',
      'توکن احراز هویت پیک ارسال نشده است.',
      array('status' => 401)
    );
  }
  $courier = zabilo_verify_courier_token_from_request($req);
  if (!($courier instanceof WP_User)) {
    return new WP_Error(
      'zabilo_courier_invalid_token',
      'نشست کاربری پیک نامعتبر، منقضی یا غیرفعال شده است.',
      array('status' => 401)
    );
  }
  return true;
}

function zabilo_get_mission_by_order($order_id) {
  global $wpdb;
  zabilo_ensure_courier_table();
  $table = zabilo_courier_missions_table();
  $row = $wpdb->get_row(
    $wpdb->prepare("SELECT * FROM {$table} WHERE order_id = %d LIMIT 1", absint($order_id)),
    ARRAY_A
  );
  return is_array($row) ? $row : null;
}

function zabilo_assign_order_to_courier($order_id, $courier_user_id, $assigned_by = 0) {
  global $wpdb;
  if (!function_exists('wc_get_order')) {
    return new WP_Error('wc_missing', 'ووکامرس فعال نیست.');
  }

  $oid = absint($order_id);
  $cid = absint($courier_user_id);
  $order = $oid > 0 ? wc_get_order($oid) : null;
  if (!($order instanceof WC_Order)) {
    return new WP_Error('invalid_order', 'سفارش مورد نظر یافت نشد.');
  }

  $order_status = (string) $order->get_status();
  if (in_array($order_status, array('cancelled', 'refunded', 'failed', 'trash'), true)) {
    return new WP_Error('invalid_order_status', 'امکان تخصیص پیک برای سفارش لغوشده یا نامعتبر وجود ندارد.');
  }

  $existing = zabilo_get_mission_by_order($oid);
  if (($existing && ($existing['status'] ?? '') === 'delivered') || $order_status === 'completed') {
    return new WP_Error('already_delivered', 'این سفارش قبلاً تحویل داده شده است و وضعیت مأموریت آن قابل تغییر نیست.');
  }

  $courier = $cid > 0 ? get_userdata($cid) : null;
  if (!zabilo_is_active_courier_user($courier)) {
    return new WP_Error('invalid_courier', 'پیک انتخاب‌شده معتبر یا فعال نیست.');
  }

  zabilo_ensure_courier_table();
  if (function_exists('zabilo_ensure_order_delivery_code')) {
    zabilo_ensure_order_delivery_code($order);
  }

  $delivery_date = sanitize_text_field((string) $order->get_meta('_zabilo_delivery_date'));
  $delivery_jalali = sanitize_text_field((string) $order->get_meta('_zabilo_delivery_date_jalali'));
  $slot_id = sanitize_key((string) $order->get_meta('_zabilo_slot_id'));

  $table = zabilo_courier_missions_table();
  $now_mysql = current_time('mysql', true);

  if ($existing) {
    $is_active_mission = in_array($existing['status'], array('assigned', 'on_the_way'), true);
    if ($is_active_mission) {
      $updated = $wpdb->query($wpdb->prepare(
        "UPDATE {$table} SET courier_user_id = %d, assigned_by = %d, delivery_date = %s, delivery_date_jalali = %s, slot_id = %s, status = %s, updated_at = %s WHERE order_id = %d",
        $cid,
        absint($assigned_by),
        $delivery_date,
        $delivery_jalali,
        $slot_id,
        $existing['status'],
        $now_mysql,
        $oid
      ));
    } else {
      // Re-assigning a previously cancelled mission resets delivery timestamps safely
      $updated = $wpdb->query($wpdb->prepare(
        "UPDATE {$table} SET courier_user_id = %d, assigned_by = %d, delivery_date = %s, delivery_date_jalali = %s, slot_id = %s, status = 'assigned', started_at = NULL, delivered_at = NULL, collected_amount = 0, payment_collected_method = '', updated_at = %s WHERE order_id = %d",
        $cid,
        absint($assigned_by),
        $delivery_date,
        $delivery_jalali,
        $slot_id,
        $now_mysql,
        $oid
      ));
    }
    if ($updated === false) {
      return new WP_Error('mission_update_failed', 'خطا در به‌روزرسانی مأموریت پیک.');
    }
  } else {
    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$table} (order_id, courier_user_id, assigned_by, delivery_date, delivery_date_jalali, slot_id, status, created_at, updated_at) VALUES (%d, %d, %d, %s, %s, %s, 'assigned', %s, %s)",
      $oid,
      $cid,
      absint($assigned_by),
      $delivery_date,
      $delivery_jalali,
      $slot_id,
      $now_mysql,
      $now_mysql
    ));
    if ($inserted === false) {
      return new WP_Error('mission_insert_failed', 'خطا در ثبت مأموریت پیک.');
    }
  }

  $courier_phone = sanitize_text_field((string) (get_user_meta($cid, '_zabilo_courier_phone', true) ?: get_user_meta($cid, 'billing_phone', true)));
  $order->update_meta_data('_zabilo_assigned_courier_id', (string) $cid);
  $order->update_meta_data('_zabilo_assigned_courier_name', $courier->display_name);
  if ($courier_phone !== '') {
    $order->update_meta_data('_zabilo_assigned_courier_phone', $courier_phone);
  }
  $order->add_order_note('سفارش به پیک «' . $courier->display_name . '» محول شد.');
  $order->save();

  return zabilo_get_mission_by_order($oid);
}

function zabilo_unassign_order_courier($order_id) {
  global $wpdb;
  $oid = absint($order_id);
  if ($oid <= 0) {
    return;
  }
  zabilo_ensure_courier_table();
  $table = zabilo_courier_missions_table();
  $existing = zabilo_get_mission_by_order($oid);
  if ($existing && ($existing['status'] ?? '') !== 'delivered') {
    $wpdb->query($wpdb->prepare(
      "UPDATE {$table} SET status = 'cancelled', updated_at = %s WHERE order_id = %d",
      current_time('mysql', true),
      $oid
    ));
  }
  if (function_exists('wc_get_order')) {
    $order = wc_get_order($oid);
    if ($order instanceof WC_Order) {
      $order->delete_meta_data('_zabilo_assigned_courier_id');
      $order->delete_meta_data('_zabilo_assigned_courier_name');
      $order->delete_meta_data('_zabilo_assigned_courier_phone');
      $order->save();
    }
  }
  zabilo_clear_courier_order_location($oid);
}

function zabilo_courier_tracking_transient_key($order_id) {
  return 'zabilo_track_' . absint($order_id);
}

function zabilo_clear_courier_order_location($order_id) {
  $oid = absint($order_id);
  if ($oid > 0) {
    delete_transient(zabilo_courier_tracking_transient_key($oid));
  }
}

function zabilo_save_courier_order_location($order_id, $courier_id, $lat, $lng, $heading = null, $speed = null, $accuracy = null) {
  $oid = absint($order_id);
  $cid = absint($courier_id);
  if ($oid <= 0 || $cid <= 0) {
    return null;
  }
  $now_ts = time();
  $payload = array(
    'orderId'   => $oid,
    'courierId' => $cid,
    'lat'       => round((float) $lat, 6),
    'lng'       => round((float) $lng, 6),
    'heading'   => ($heading !== null && is_numeric($heading) && $heading >= 0 && $heading <= 360) ? round((float) $heading, 1) : null,
    'speed'     => ($speed !== null && is_numeric($speed) && $speed >= 0 && $speed <= 200) ? round((float) $speed, 1) : null,
    'accuracy'  => ($accuracy !== null && is_numeric($accuracy) && $accuracy >= 0 && $accuracy <= 5000) ? round((float) $accuracy, 1) : null,
    'updatedAt' => gmdate('c', $now_ts),
    'updatedTs' => $now_ts,
  );
  // 4-hour TTL with autoload=no keeps wp_options clean and self-expiring on shared hosts
  set_transient(zabilo_courier_tracking_transient_key($oid), $payload, 4 * HOUR_IN_SECONDS);
  return $payload;
}

function zabilo_get_courier_order_location($order_id) {
  $oid = absint($order_id);
  if ($oid <= 0) {
    return null;
  }
  $data = get_transient(zabilo_courier_tracking_transient_key($oid));
  if (!is_array($data) || !isset($data['lat'], $data['lng'], $data['updatedTs'])) {
    return null;
  }
  $age_sec = max(0, time() - (int) $data['updatedTs']);
  return array(
    'lat'        => (float) $data['lat'],
    'lng'        => (float) $data['lng'],
    'heading'    => isset($data['heading']) && is_numeric($data['heading']) ? (float) $data['heading'] : null,
    'speed'      => isset($data['speed']) && is_numeric($data['speed']) ? (float) $data['speed'] : null,
    'accuracy'   => isset($data['accuracy']) && is_numeric($data['accuracy']) ? (float) $data['accuracy'] : null,
    'updatedAt'  => (string) ($data['updatedAt'] ?? gmdate('c', (int) $data['updatedTs'])),
    'ageSeconds' => $age_sec,
    'stale'      => $age_sec > 90,
  );
}

function zabilo_format_mission_for_courier($mission, WC_Order $order) {
  $items = array();
  foreach ($order->get_items() as $item) {
    $product = is_callable(array($item, 'get_product')) ? $item->get_product() : null;
    $img_url = '';
    if ($product && $product->get_image_id()) {
      $src = wp_get_attachment_image_url($product->get_image_id(), 'thumbnail');
      if ($src) {
        $img_url = $src;
      }
    }
    $qty = max(1, (int) $item->get_quantity());
    $total = (float) $item->get_total();
    $items[] = array(
      'productId' => (int) $item->get_product_id(),
      'name'      => (string) $item->get_name(),
      'quantity'  => $qty,
      'unitPrice' => $qty > 0 ? round($total / $qty) : 0,
      'image'     => $img_url,
    );
  }

  $lat = trim((string) $order->get_meta('_zabilo_delivery_lat'));
  $lng = trim((string) $order->get_meta('_zabilo_delivery_lng'));
  $has_coords = ($lat !== '' && $lng !== '' && is_numeric($lat) && is_numeric($lng));
  $map_url = $has_coords ? ('https://maps.google.com/?q=' . $lat . ',' . $lng) : '';
  $neshan_url = $has_coords ? ('https://neshan.org/maps/places/' . rawurlencode($lat . ',' . $lng) . '#c' . rawurlencode($lat . '-' . $lng . '-17z')) : '';

  $pay_channel = (string) ($order->get_meta('_zabilo_payment_channel') ?: $order->get_payment_method());
  $is_cod = ($pay_channel === 'cod' || $order->get_payment_method() === 'cod');
  $order_total = max(0, (int) round((float) $order->get_total()));
  $amount_to_collect = $is_cod ? $order_total : 0;

  $delivery_date = (string) ($order->get_meta('_zabilo_delivery_date') ?: ($mission['delivery_date'] ?? ''));
  $delivery_date_jalali = (string) ($order->get_meta('_zabilo_delivery_date_jalali') ?: ($mission['delivery_date_jalali'] ?? ''));
  $delivery_date_label = (string) $order->get_meta('_zabilo_delivery_date_jalali_label');
  $delivery_window = (string) $order->get_meta('_zabilo_delivery_window');

  $customer_name = trim($order->get_billing_first_name() . ' ' . $order->get_billing_last_name());
  if ($customer_name === '') {
    $customer_name = 'مشتری زبیلو';
  }

  // SECURITY: Never expose `_zabilo_delivery_code` to courier responses.
  return array(
    'missionId'              => (int) ($mission['id'] ?? 0),
    'orderId'                => (int) $order->get_id(),
    'orderNumber'            => (string) $order->get_order_number(),
    'missionStatus'          => (string) ($mission['status'] ?? 'assigned'),
    'orderStatus'            => (string) $order->get_status(),
    'deliveryDate'           => $delivery_date,
    'deliveryDateJalali'     => $delivery_date_jalali,
    'deliveryDateLabel'      => $delivery_date_label !== '' ? $delivery_date_label : $delivery_date_jalali,
    'deliveryWindow'         => $delivery_window !== '' ? $delivery_window : 'ارسال هماهنگ‌شده',
    'slotId'                 => (string) ($order->get_meta('_zabilo_slot_id') ?: ($mission['slot_id'] ?? '')),
    'shippingMethod'         => (string) ($order->get_meta('_zabilo_shipping_method') ?: 'standard'),
    'customerName'           => $customer_name,
    'customerPhone'          => (string) $order->get_billing_phone(),
    'customerNote'           => (string) $order->get_customer_note(),
    'address'                => array(
      'city'        => (string) ($order->get_shipping_city() ?: $order->get_billing_city()),
      'addressLine' => (string) ($order->get_shipping_address_1() ?: $order->get_billing_address_1()),
      'postalCode'  => (string) ($order->get_shipping_postcode() ?: $order->get_billing_postcode()),
      'lat'         => $has_coords ? (float) $lat : null,
      'lng'         => $has_coords ? (float) $lng : null,
      'mapUrl'      => $map_url,
      'neshanUrl'   => $neshan_url,
    ),
    'paymentMethod'          => $pay_channel,
    'paymentMethodTitle'     => (string) $order->get_payment_method_title(),
    'isCod'                  => $is_cod,
    'orderTotal'             => $order_total,
    'amountToCollect'        => $amount_to_collect,
    'collectedAmount'        => (int) ($mission['collected_amount'] ?? 0),
    'paymentCollectedMethod' => (string) ($mission['payment_collected_method'] ?? ''),
    'startedAt'              => !empty($mission['started_at']) ? (string) $mission['started_at'] : null,
    'deliveredAt'            => !empty($mission['delivered_at']) ? (string) $mission['delivered_at'] : null,
    'createdAt'              => (string) ($mission['created_at'] ?? ''),
    'items'                  => $items,
  );
}

// Register Courier REST API Routes
add_action('rest_api_init', function () {
  // 1) Courier Login (Username or Phone + Password -> zblc1.* token)
  register_rest_route('zabilo/v1', '/courier/login', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $identifier = sanitize_text_field(trim((string) ($req->get_param('username') ?: $req->get_param('phone') ?: '')));
      $password = (string) ($req->get_param('password') ?: '');
      if ($identifier === '' || $password === '') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'نام کاربری (یا شماره موبایل) و رمز عبور الزامی است.'), 400);
      }

      $client_ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field((string) $_SERVER['REMOTE_ADDR']) : 'unknown';
      $rl_key = 'zabilo_cl_rl_' . md5($client_ip . '|' . strtolower($identifier));
      $fails = (int) get_transient($rl_key);
      if ($fails >= 5) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد تلاش‌های ناموفق بیش از حد مجاز است. لطفاً ۱۰ دقیقه دیگر تلاش کنید.'), 429);
      }

      $user = get_user_by('login', $identifier);
      if (!$user && function_exists('zabilo_normalize_iran_phone')) {
        $phone = zabilo_normalize_iran_phone($identifier);
        if (preg_match('/^09\d{9}$/', $phone) && function_exists('zabilo_find_user_by_phone')) {
          $user = zabilo_find_user_by_phone($phone);
        }
      }

      if (!($user instanceof WP_User) || !wp_check_password($password, $user->user_pass, $user->ID)) {
        set_transient($rl_key, $fails + 1, 10 * MINUTE_IN_SECONDS);
        return new WP_REST_Response(array('ok' => false, 'message' => 'نام کاربری یا رمز عبور اشتباه است.'), 401);
      }

      if (!zabilo_is_active_courier_user($user)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'این حساب کاربری دسترسی پیک فعال ندارد.'), 403);
      }

      delete_transient($rl_key);
      $token = zabilo_issue_courier_token($user);
      $courier_phone = (string) get_user_meta($user->ID, 'billing_phone', true);

      return rest_ensure_response(array(
        'ok'      => true,
        'token'   => $token,
        'courier' => array(
          'id'       => (int) $user->ID,
          'name'     => (string) $user->display_name,
          'username' => (string) $user->user_login,
          'phone'    => $courier_phone,
        ),
      ));
    },
  ));

  // 2) List Assigned Missions for Logged-in Courier
  register_rest_route('zabilo/v1', '/courier/orders', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_courier_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $courier = zabilo_verify_courier_token_from_request($req);
      if (!($courier instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'احراز هویت پیک نامعتبر است.'), 401);
      }

      global $wpdb;
      zabilo_ensure_courier_table();
      $table = zabilo_courier_missions_table();
      $status_filter = sanitize_key((string) ($req->get_param('status') ?: 'active'));
      $date_filter = sanitize_text_field((string) ($req->get_param('date') ?: ''));

      $where = array('courier_user_id = %d');
      $args = array((int) $courier->ID);

      if ($status_filter === 'active') {
        $where[] = "status IN ('assigned', 'on_the_way')";
      } elseif (in_array($status_filter, array('assigned', 'on_the_way', 'delivered', 'cancelled'), true)) {
        $where[] = 'status = %s';
        $args[] = $status_filter;
      }

      if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $date_filter)) {
        $where[] = 'delivery_date = %s';
        $args[] = $date_filter;
      }

      $sql = "SELECT * FROM {$table} WHERE " . implode(' AND ', $where) . ' ORDER BY delivery_date ASC, id DESC LIMIT 100';
      $rows = $wpdb->get_results($wpdb->prepare($sql, $args), ARRAY_A);

      $orders = array();
      foreach ((array) $rows as $row) {
        $order = wc_get_order(absint($row['order_id'] ?? 0));
        if (!($order instanceof WC_Order)) {
          continue;
        }
        $wc_status = (string) $order->get_status();
        if ($status_filter === 'active' && in_array($wc_status, array('cancelled', 'refunded', 'failed', 'trash'), true)) {
          continue;
        }
        $orders[] = zabilo_format_mission_for_courier($row, $order);
      }

      $today_info = function_exists('zabilo_tehran_today_info') ? zabilo_tehran_today_info(0) : array('ymd' => gmdate('Y-m-d'), 'jalali' => '');

      return rest_ensure_response(array(
        'ok'               => true,
        'orders'           => $orders,
        'serverDateTehran' => $today_info['ymd'],
        'serverDateJalali' => $today_info['jalali'],
      ));
    },
  ));

  // 3) Courier Depart Action ("حرکت کردم")
  register_rest_route('zabilo/v1', '/courier/orders/(?P<id>\d+)/depart', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_courier_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $courier = zabilo_verify_courier_token_from_request($req);
      if (!($courier instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'احراز هویت پیک نامعتبر است.'), 401);
      }

      global $wpdb;
      zabilo_ensure_courier_table();
      $table = zabilo_courier_missions_table();
      $oid = absint($req['id']);

      $mission = $wpdb->get_row(
        $wpdb->prepare("SELECT * FROM {$table} WHERE order_id = %d AND courier_user_id = %d LIMIT 1", $oid, (int) $courier->ID),
        ARRAY_A
      );
      if (!is_array($mission)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'این مأموریت به شما محول نشده یا وجود ندارد.'), 404);
      }

      $order = wc_get_order($oid);
      if (!($order instanceof WC_Order)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
      }

      $wc_status = (string) $order->get_status();
      $m_status = (string) ($mission['status'] ?? '');

      if ($wc_status === 'out-for-delivery' && $m_status === 'on_the_way') {
        return rest_ensure_response(array(
          'ok'      => true,
          'message' => 'وضعیت سفارش در حال حاضر «در حال ارسال» است.',
          'order'   => zabilo_format_mission_for_courier($mission, $order),
        ));
      }

      if ($wc_status !== 'processing' || $m_status !== 'assigned') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'شروع ارسال فقط برای سفارش‌های در حال آماده‌سازی مجاز است.'), 409);
      }

      $now_mysql = current_time('mysql', true);
      $wpdb->query($wpdb->prepare(
        "UPDATE {$table} SET status = 'on_the_way', started_at = COALESCE(started_at, %s), updated_at = %s WHERE id = %d AND courier_user_id = %d",
        $now_mysql,
        $now_mysql,
        (int) $mission['id'],
        (int) $courier->ID
      ));

      $order->update_status('out-for-delivery', 'پیک «' . $courier->display_name . '» حرکت برای تحویل سفارش را آغاز کرد.');
      $order->save();
      // Extension hook for targeted push/SMS integrations (order status transition above also triggers status-change push plugins)
      do_action('zabilo_courier_departed', $oid, (int) $courier->ID, (string) $courier->display_name, $order);

      $updated_mission = zabilo_get_mission_by_order($oid);
      return rest_ensure_response(array(
        'ok'      => true,
        'message' => 'وضعیت سفارش به «در حال ارسال» تغییر یافت.',
        'order'   => zabilo_format_mission_for_courier($updated_mission ?: $mission, $order),
      ));
    },
  ));

  // 4) Courier Deliver Action ("تحویل دادم") with 4-digit code verification
  register_rest_route('zabilo/v1', '/courier/orders/(?P<id>\d+)/deliver', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_courier_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $courier = zabilo_verify_courier_token_from_request($req);
      if (!($courier instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'احراز هویت پیک نامعتبر است.'), 401);
      }

      global $wpdb;
      zabilo_ensure_courier_table();
      $table = zabilo_courier_missions_table();
      $oid = absint($req['id']);

      $mission = $wpdb->get_row(
        $wpdb->prepare("SELECT * FROM {$table} WHERE order_id = %d AND courier_user_id = %d LIMIT 1", $oid, (int) $courier->ID),
        ARRAY_A
      );
      if (!is_array($mission)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'این مأموریت به شما محول نشده یا وجود ندارد.'), 404);
      }

      $order = wc_get_order($oid);
      if (!($order instanceof WC_Order)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
      }

      $wc_status = (string) $order->get_status();
      $m_status = (string) ($mission['status'] ?? '');

      if ($m_status === 'delivered' && $wc_status === 'completed') {
        return rest_ensure_response(array(
          'ok'               => true,
          'alreadyDelivered' => true,
          'message'          => 'این سفارش قبلاً تحویل داده شده است.',
          'order'            => zabilo_format_mission_for_courier($mission, $order),
        ));
      }

      if (!in_array($wc_status, array('processing', 'out-for-delivery'), true) || !in_array($m_status, array('assigned', 'on_the_way'), true)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'تحویل سفارش فقط برای سفارش‌های در حال آماده‌سازی یا در حال ارسال مجاز است.'), 409);
      }

      $fail_key = 'zabilo_dcode_fail_' . $oid . '_' . (int) $courier->ID;
      $fail_count = (int) get_transient($fail_key);
      if ($fail_count >= 5) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد کدهای اشتباه بیش از حد مجاز است. لطفاً ۱۵ دقیقه دیگر یا با پشتیبانی تماس بگیرید.'), 429);
      }

      $raw_code = $req->get_param('delivery_code');
      if ($raw_code === null) {
        $raw_code = $req->get_param('code');
      }
      $submitted_code = preg_replace('/\D+/', '', zabilo_courier_to_english_digits((string) $raw_code));
      if (strlen($submitted_code) !== 4) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'کد تحویل ۴ رقمی مشتری را وارد کنید.'), 400);
      }

      $expected_code = function_exists('zabilo_ensure_order_delivery_code')
        ? zabilo_ensure_order_delivery_code($order)
        : (string) $order->get_meta('_zabilo_delivery_code');

      if ($expected_code === '' || !hash_equals($expected_code, $submitted_code)) {
        set_transient($fail_key, $fail_count + 1, 15 * MINUTE_IN_SECONDS);
        return new WP_REST_Response(array('ok' => false, 'message' => 'کد تحویل ۴ رقمی مطابقت ندارد. لطفاً کد را از مشتری دریافت کنید.'), 422);
      }

      delete_transient($fail_key);

      $pay_channel = (string) ($order->get_meta('_zabilo_payment_channel') ?: $order->get_payment_method());
      $is_cod = ($pay_channel === 'cod' || $order->get_payment_method() === 'cod');
      $raw_collected = $req->get_param('collected_amount');
      if ($raw_collected === null) {
        $raw_collected = $req->get_param('collectedAmount');
      }
      if ($is_cod && ($raw_collected === null || $raw_collected === '' || !is_numeric($raw_collected))) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'برای سفارش پرداخت در محل، وارد کردن مبلغ دریافتی الزامی است.'), 400);
      }
      $collected_amount = is_numeric($raw_collected) ? max(0, (int) round((float) $raw_collected)) : 0;

      $collected_method = sanitize_key((string) ($req->get_param('payment_collected_method') ?: $req->get_param('paymentCollectedMethod') ?: ($is_cod ? 'cash' : 'prepaid')));
      if (!in_array($collected_method, array('prepaid', 'cash', 'pos', 'card_to_card', 'none'), true)) {
        $collected_method = $is_cod ? 'cash' : 'prepaid';
      }
      $notes = sanitize_textarea_field((string) ($req->get_param('notes') ?: ''));

      $now_mysql = current_time('mysql', true);
      $wpdb->query($wpdb->prepare(
        "UPDATE {$table} SET status = 'delivered', started_at = COALESCE(started_at, %s), delivered_at = %s, collected_amount = %d, payment_collected_method = %s, notes = %s, updated_at = %s WHERE id = %d AND courier_user_id = %d",
        $now_mysql,
        $now_mysql,
        $collected_amount,
        $collected_method,
        $notes,
        $now_mysql,
        (int) $mission['id'],
        (int) $courier->ID
      ));

      $order->update_meta_data('_zabilo_collected_amount', (string) $collected_amount);
      $order->update_meta_data('_zabilo_payment_collected_method', $collected_method);
      $order->update_meta_data('_zabilo_delivered_by_courier_id', (string) $courier->ID);
      if ($is_cod && !$order->is_paid()) {
        $order->set_date_paid(time());
      }
      $note_msg = 'سفارش با تایید کد تحویل ۴ رقمی توسط پیک «' . $courier->display_name . '» تحویل داده شد.';
      if ($collected_amount > 0) {
        $note_msg .= ' مبلغ دریافتی: ' . number_format($collected_amount) . ' تومان (' . $collected_method . ')';
      }
      $order->update_status('completed', $note_msg);
      $order->save();
      zabilo_clear_courier_order_location($oid);

      if (function_exists('zabilo_maybe_reward_referral_on_first_order')) {
        zabilo_maybe_reward_referral_on_first_order($order);
      }

      $updated_mission = zabilo_get_mission_by_order($oid);
      return rest_ensure_response(array(
        'ok'      => true,
        'message' => 'سفارش با موفقیت تحویل داده شد و تکمیل گردید.',
        'order'   => zabilo_format_mission_for_courier($updated_mission ?: $mission, $order),
      ));
    },
  ));

  // 5) Courier Live Location Push (supports single orderId or broadcasts to all active on_the_way orders of this courier)
  register_rest_route('zabilo/v1', '/courier/location', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_courier_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $courier = zabilo_verify_courier_token_from_request($req);
      if (!($courier instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'احراز هویت پیک نامعتبر است.'), 401);
      }

      $raw_lat = $req->get_param('lat');
      $raw_lng = $req->get_param('lng');
      if (!is_numeric($raw_lat) || !is_numeric($raw_lng)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'مختصات جغرافیایی نامعتبر است.'), 400);
      }
      $lat = (float) $raw_lat;
      $lng = (float) $raw_lng;
      if ($lat < -90 || $lat > 90 || $lng < -180 || $lng > 180 || ($lat == 0.0 && $lng == 0.0)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'مختصات جغرافیایی خارج از بازه مجاز است.'), 400);
      }

      // Light 2-second per-courier throttle so accidental bursts don't hammer wp_options
      $throttle_key = 'zabilo_c_loc_ts_' . (int) $courier->ID;
      $last_push = (int) get_transient($throttle_key);
      if ($last_push > 0 && (time() - $last_push) < 2) {
        return rest_ensure_response(array('ok' => true, 'throttled' => true, 'updatedOrderIds' => array()));
      }
      set_transient($throttle_key, time(), 30);

      $heading = $req->get_param('heading');
      $speed = $req->get_param('speed');
      $accuracy = $req->get_param('accuracy');
      $req_oid = absint($req->get_param('orderId') ?: $req->get_param('order_id'));

      global $wpdb;
      zabilo_ensure_courier_table();
      $table = zabilo_courier_missions_table();
      if ($req_oid > 0) {
        $rows = $wpdb->get_results(
          $wpdb->prepare(
            "SELECT order_id FROM {$table} WHERE courier_user_id = %d AND order_id = %d AND status = 'on_the_way' LIMIT 1",
            (int) $courier->ID,
            $req_oid
          ),
          ARRAY_A
        );
      } else {
        $rows = $wpdb->get_results(
          $wpdb->prepare(
            "SELECT order_id FROM {$table} WHERE courier_user_id = %d AND status = 'on_the_way' LIMIT 20",
            (int) $courier->ID
          ),
          ARRAY_A
        );
      }

      $updated_ids = array();
      if (is_array($rows)) {
        foreach ($rows as $row) {
          $oid = absint($row['order_id'] ?? 0);
          if ($oid <= 0) {
            continue;
          }
          $order = wc_get_order($oid);
          if (!($order instanceof WC_Order) || (string) $order->get_status() !== 'out-for-delivery') {
            zabilo_clear_courier_order_location($oid);
            continue;
          }
          zabilo_save_courier_order_location($oid, (int) $courier->ID, $lat, $lng, $heading, $speed, $accuracy);
          $updated_ids[] = $oid;
        }
      }

      return rest_ensure_response(array(
        'ok'              => true,
        'updatedOrderIds' => $updated_ids,
        'serverTime'      => gmdate('c'),
      ));
    },
  ));

  // 6) Customer Live Order Tracking Endpoint (strictly owner-verified & active-only)
  register_rest_route('zabilo/v1', '/orders/(?P<id>\d+)/tracking', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $oid = absint($req->get_param('id'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      if (!($order instanceof WC_Order)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
      }

      $wp_user = function_exists('zabilo_find_user_by_phone') ? zabilo_find_user_by_phone($verified_phone) : null;
      $ord_phone = function_exists('zabilo_normalize_iran_phone')
        ? zabilo_normalize_iran_phone((string) $order->get_billing_phone())
        : '';
      $owns = ($wp_user instanceof WP_User && (int) $order->get_customer_id() === (int) $wp_user->ID)
        || ($ord_phone !== '' && $ord_phone === $verified_phone);
      if (!$owns) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'دسترسی به این سفارش مجاز نیست.'), 403);
      }

      $wc_status = (string) $order->get_status();
      $is_active = ($wc_status === 'out-for-delivery');

      $dest_lat = trim((string) $order->get_meta('_zabilo_delivery_lat'));
      $dest_lng = trim((string) $order->get_meta('_zabilo_delivery_lng'));
      $has_dest = ($dest_lat !== '' && $dest_lng !== '' && is_numeric($dest_lat) && is_numeric($dest_lng));
      $destination = $has_dest ? array('lat' => (float) $dest_lat, 'lng' => (float) $dest_lng) : null;

      $location = $is_active ? zabilo_get_courier_order_location($oid) : null;
      $courier_info = null;
      if ($is_active) {
        $courier_name = sanitize_text_field((string) $order->get_meta('_zabilo_assigned_courier_name'));
        $courier_phone = sanitize_text_field((string) $order->get_meta('_zabilo_assigned_courier_phone'));
        if ($courier_name !== '' || $courier_phone !== '') {
          $courier_info = array(
            'name'  => $courier_name !== '' ? $courier_name : 'پیک زبیلو',
            'phone' => $courier_phone !== '' ? $courier_phone : null,
          );
        }
      }

      $resp = new WP_REST_Response(array(
        'ok'             => true,
        'orderId'        => $oid,
        'orderNumber'    => (string) $order->get_order_number(),
        'status'         => $wc_status,
        'active'         => $is_active,
        'courier'        => $courier_info,
        'destination'    => $destination,
        'location'       => $location,
        'pollIntervalMs' => 6000,
      ), 200);
      $resp->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      return $resp;
    },
  ));
});

// Admin Submenu for Managing Couriers & Assigning Delivery Missions
add_action('admin_menu', function () {
  add_submenu_page(
    'zabilo-app-bridge',
    'مدیریت پیک‌ها و مأموریت‌های ارسال',
    'پیک‌ها و مأموریت‌ها',
    'manage_options',
    'zabilo-couriers',
    'zabilo_render_couriers_admin_page'
  );
}, 20);

function zabilo_save_order_courier_assignment($order_id) {
  if (!current_user_can('manage_woocommerce') && !current_user_can('manage_options')) {
    return;
  }
  if (!isset($_POST['zabilo_courier_nonce']) || !wp_verify_nonce(sanitize_text_field(wp_unslash((string) $_POST['zabilo_courier_nonce'])), 'zabilo_assign_order_courier')) {
    return;
  }
  if (!isset($_POST['zabilo_assigned_courier_id'])) {
    return;
  }

  $existing = zabilo_get_mission_by_order($order_id);
  $order = function_exists('wc_get_order') ? wc_get_order($order_id) : null;
  if (($existing && ($existing['status'] ?? '') === 'delivered') || ($order instanceof WC_Order && $order->get_status() === 'completed')) {
    return;
  }

  $cid = absint($_POST['zabilo_assigned_courier_id']);
  $has_prev_field = isset($_POST['zabilo_prev_courier_user_id']);
  $prev_cid = $has_prev_field
    ? absint($_POST['zabilo_prev_courier_user_id'])
    : absint($existing['courier_user_id'] ?? 0);

  if ($cid > 0) {
    if ($cid !== $prev_cid || !$existing || ($existing['status'] ?? '') === 'cancelled') {
      zabilo_assign_order_to_courier($order_id, $cid, get_current_user_id());
    }
  } elseif ($has_prev_field && $prev_cid > 0) {
    zabilo_unassign_order_courier($order_id);
  }
}
add_action('woocommerce_process_shop_order_meta', 'zabilo_save_order_courier_assignment', 45, 1);

function zabilo_sync_mission_on_order_status_change($order_id, $old_status, $new_status, $order = null) {
  $oid = absint($order_id);
  if ($oid <= 0) {
    return;
  }
  $mission = zabilo_get_mission_by_order($oid);
  if (!is_array($mission)) {
    return;
  }
  $current_mission_status = (string) ($mission['status'] ?? '');
  if ($current_mission_status === 'delivered') {
    return;
  }

  $clean_status = preg_replace('/^wc-/', '', sanitize_key((string) $new_status));
  global $wpdb;
  $table = zabilo_courier_missions_table();
  $now_mysql = current_time('mysql', true);

  if ($clean_status === 'out-for-delivery') {
    if ($current_mission_status !== 'on_the_way') {
      $wpdb->query($wpdb->prepare(
        "UPDATE {$table} SET status = 'on_the_way', started_at = COALESCE(started_at, %s), updated_at = %s WHERE order_id = %d AND status <> 'delivered'",
        $now_mysql,
        $now_mysql,
        $oid
      ));
    }
  } elseif ($clean_status === 'completed') {
    $wpdb->query($wpdb->prepare(
      "UPDATE {$table} SET status = 'delivered', started_at = COALESCE(started_at, %s), delivered_at = COALESCE(delivered_at, %s), updated_at = %s WHERE order_id = %d",
      $now_mysql,
      $now_mysql,
      $now_mysql,
      $oid
    ));
  } elseif ($clean_status === 'processing') {
    if ($current_mission_status === 'on_the_way') {
      $wpdb->query($wpdb->prepare(
        "UPDATE {$table} SET status = 'assigned', updated_at = %s WHERE order_id = %d AND status = 'on_the_way'",
        $now_mysql,
        $oid
      ));
    }
  } elseif (in_array($clean_status, array('cancelled', 'refunded', 'failed', 'trash'), true)) {
    if ($current_mission_status !== 'cancelled') {
      $wpdb->query($wpdb->prepare(
        "UPDATE {$table} SET status = 'cancelled', updated_at = %s WHERE order_id = %d AND status <> 'delivered'",
        $now_mysql,
        $oid
      ));
    }
  }
}
add_action('woocommerce_order_status_changed', 'zabilo_sync_mission_on_order_status_change', 20, 4);

function zabilo_maybe_auto_assign_sole_courier($order_or_id) {
  if (!function_exists('zabilo_get_settings')) {
    return false;
  }
  $s = zabilo_get_settings();
  if (empty($s['auto_assign_single_courier'])) {
    return false;
  }
  $order = $order_or_id instanceof WC_Order ? $order_or_id : (function_exists('wc_get_order') ? wc_get_order($order_or_id) : null);
  if (!($order instanceof WC_Order)) {
    return false;
  }
  if ((string) $order->get_status() !== 'processing') {
    return false;
  }
  $oid = (int) $order->get_id();
  if ($oid <= 0 || $order->get_meta('_zabilo_assigned_courier_id')) {
    return false;
  }
  if (zabilo_get_mission_by_order($oid)) {
    return false;
  }
  $active_couriers = zabilo_get_active_courier_users();
  if (count($active_couriers) !== 1) {
    return false;
  }
  $res = zabilo_assign_order_to_courier($oid, (int) $active_couriers[0]->ID, 0);
  return !is_wp_error($res);
}
add_action('woocommerce_order_status_processing', 'zabilo_maybe_auto_assign_sole_courier', 15, 1);

function zabilo_render_couriers_admin_page() {
  if (!current_user_can('manage_options')) {
    return;
  }
  zabilo_register_courier_role();
  zabilo_ensure_courier_table();

  $notice = '';
  $err = '';

  if (isset($_POST['zabilo_create_courier_btn']) && check_admin_referer('zabilo_manage_couriers')) {
    $display_name = sanitize_text_field(wp_unslash((string) ($_POST['courier_name'] ?? '')));
    $username = sanitize_user(wp_unslash((string) ($_POST['courier_username'] ?? '')), true);
    $phone_raw = sanitize_text_field(wp_unslash((string) ($_POST['courier_phone'] ?? '')));
    $phone = function_exists('zabilo_normalize_iran_phone') ? zabilo_normalize_iran_phone($phone_raw) : $phone_raw;
    $password = (string) ($_POST['courier_password'] ?? '');

    if ($display_name === '' || $username === '' || strlen($password) < 6) {
      $err = 'نام پیک، نام کاربری معتبر و رمز عبور حداقل ۶ کاراکتری الزامی است.';
    } elseif (username_exists($username)) {
      $existing_user = get_user_by('login', $username);
      if ($existing_user instanceof WP_User) {
        $existing_user->add_role(ZABILO_COURIER_ROLE);
        if ($phone !== '') {
          update_user_meta($existing_user->ID, 'billing_phone', $phone);
        }
        delete_user_meta($existing_user->ID, '_zabilo_courier_disabled');
        $notice = 'نقش «پیک زبیلو» به کاربر موجود (' . $username . ') اضافه شد.';
      } else {
        $err = 'این نام کاربری قبلاً استفاده شده است.';
      }
    } else {
      $email = $username . '@courier.zabilo.local';
      $uid = wp_insert_user(array(
        'user_login'   => $username,
        'user_pass'    => $password,
        'user_email'   => $email,
        'display_name' => $display_name,
        'first_name'   => $display_name,
        'role'         => ZABILO_COURIER_ROLE,
      ));
      if (is_wp_error($uid)) {
        $err = $uid->get_error_message();
      } else {
        if ($phone !== '') {
          update_user_meta($uid, 'billing_phone', $phone);
        }
        update_user_meta($uid, '_zabilo_courier_token_ver', 1);
        $notice = 'پیک جدید «' . $display_name . '» با موفقیت ایجاد شد.';
      }
    }
  }

  if (isset($_POST['zabilo_toggle_courier_btn'], $_POST['courier_uid']) && check_admin_referer('zabilo_manage_couriers')) {
    $cid = absint($_POST['courier_uid']);
    $u = get_userdata($cid);
    if ($u instanceof WP_User) {
      $currently_disabled = get_user_meta($cid, '_zabilo_courier_disabled', true) === '1';
      if ($currently_disabled) {
        delete_user_meta($cid, '_zabilo_courier_disabled');
        $notice = 'دسترسی پیک «' . $u->display_name . '» مجدداً فعال شد.';
      } else {
        update_user_meta($cid, '_zabilo_courier_disabled', '1');
        $ver = zabilo_get_courier_token_version($cid);
        update_user_meta($cid, '_zabilo_courier_token_ver', $ver + 1);
        $notice = 'دسترسی پیک «' . $u->display_name . '» غیرفعال و توکن او باطل شد.';
      }
    }
  }

  if (isset($_POST['zabilo_assign_mission_btn']) && check_admin_referer('zabilo_manage_couriers')) {
    $oid = absint($_POST['mission_order_id'] ?? 0);
    $cid = absint($_POST['mission_courier_id'] ?? 0);
    $res = zabilo_assign_order_to_courier($oid, $cid, get_current_user_id());
    if (is_wp_error($res)) {
      $err = $res->get_error_message();
    } else {
      $notice = 'سفارش #' . $oid . ' با موفقیت به پیک محول شد.';
    }
  }

  if (isset($_POST['zabilo_save_auto_assign_btn']) && check_admin_referer('zabilo_manage_couriers') && defined('ZABILO_BRIDGE_OPTION')) {
    $saved_opt = get_option(ZABILO_BRIDGE_OPTION, array());
    if (!is_array($saved_opt)) {
      $saved_opt = array();
    }
    $saved_opt['auto_assign_single_courier'] = !empty($_POST['auto_assign_single_courier']);
    update_option(ZABILO_BRIDGE_OPTION, $saved_opt);
    $notice = !empty($saved_opt['auto_assign_single_courier'])
      ? 'تخصیص خودکار سفارش‌های در حال آماده‌سازی به تنها پیک فعال روشن شد.'
      : 'تخصیص خودکار به تنها پیک فعال غیرفعال شد.';
  }

  $couriers = get_users(array(
    'role'    => ZABILO_COURIER_ROLE,
    'orderby' => 'ID',
    'order'   => 'DESC',
  ));
  $active_courier_count = count(zabilo_get_active_courier_users());
  $zabilo_cfg = function_exists('zabilo_get_settings') ? zabilo_get_settings() : array();
  $auto_assign_enabled = !empty($zabilo_cfg['auto_assign_single_courier']);

  $assignable_orders = function_exists('wc_get_orders')
    ? wc_get_orders(array(
        'status'  => array('wc-processing', 'wc-out-for-delivery'),
        'limit'   => 60,
        'orderby' => 'date',
        'order'   => 'DESC',
      ))
    : array();

  global $wpdb;
  $table = zabilo_courier_missions_table();
  $missions = $wpdb->get_results("SELECT * FROM {$table} ORDER BY id DESC LIMIT 80", ARRAY_A);

  $mission_status_labels = array(
    'assigned'   => 'محول شده به پیک',
    'on_the_way' => 'در حال ارسال (حرکت کرده)',
    'delivered'  => 'تحویل داده شده',
    'cancelled'  => 'لغو شده',
  );
  ?>
  <div class="wrap" style="direction:rtl;text-align:right;font-family:tahoma,sans-serif;">
    <h1 style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <span>مدیریت پیک‌ها و مأموریت‌های تحویل زبیلو</span>
      <a class="button" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-app-bridge')); ?>">بازگشت به تنظیمات زبیلو</a>
    </h1>

    <?php if ($notice): ?>
      <div class="notice notice-success is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>
    <?php if ($err): ?>
      <div class="notice notice-error is-dismissible"><p><?php echo esc_html($err); ?></p></div>
    <?php endif; ?>

    <div style="background:#eef8f0;border:1px solid #b7dfc0;border-radius:8px;padding:12px 16px;margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
      <form method="post" style="margin:0;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <?php wp_nonce_field('zabilo_manage_couriers'); ?>
        <label style="font-weight:bold;">
          <input type="checkbox" name="auto_assign_single_courier" value="1" <?php checked($auto_assign_enabled); ?> />
          تخصیص خودکار سفارش‌های در حال آماده‌سازی (processing) وقتی دقیقاً ۱ پیک فعال وجود دارد
        </label>
        <button type="submit" name="zabilo_save_auto_assign_btn" class="button">ذخیره</button>
      </form>
      <span style="font-size:12px;color:#0f7b33;">پیک‌های فعال فعلی: <strong><?php echo (int) $active_courier_count; ?></strong></span>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:16px;margin-top:14px;">
      <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;">
        <h2 style="margin-top:0;">۱. تعریف کاربر پیک جدید</h2>
        <form method="post">
          <?php wp_nonce_field('zabilo_manage_couriers'); ?>
          <table class="form-table">
            <tr>
              <th>نام و نام خانوادگی پیک</th>
              <td><input type="text" required name="courier_name" class="regular-text" placeholder="مثلاً رضا محمدی" /></td>
            </tr>
            <tr>
              <th>نام کاربری ورود (لاتین)</th>
              <td><input type="text" dir="ltr" required name="courier_username" class="regular-text" placeholder="courier_reza" /></td>
            </tr>
            <tr>
              <th>شماره موبایل پیک</th>
              <td><input type="text" dir="ltr" name="courier_phone" class="regular-text" placeholder="09123456789" /></td>
            </tr>
            <tr>
              <th>رمز عبور اپ پیک (حداقل ۶ کاراکتر)</th>
              <td><input type="password" dir="ltr" required minlength="6" name="courier_password" class="regular-text" /></td>
            </tr>
          </table>
          <p><button type="submit" name="zabilo_create_courier_btn" class="button button-primary">ایجاد حساب پیک زبیلو</button></p>
        </form>
      </div>

      <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;">
        <h2 style="margin-top:0;">۲. تخصیص سفارش به پیک</h2>
        <form method="post">
          <?php wp_nonce_field('zabilo_manage_couriers'); ?>
          <table class="form-table">
            <tr>
              <th>انتخاب سفارش آماده ارسال</th>
              <td>
                <select name="mission_order_id" required style="width:100%;">
                  <option value="">— انتخاب سفارش —</option>
                  <?php foreach ((array) $assignable_orders as $ord): ?>
                    <?php
                      $j_date = (string) $ord->get_meta('_zabilo_delivery_date_jalali');
                      $win = (string) $ord->get_meta('_zabilo_delivery_window');
                    ?>
                    <option value="<?php echo (int) $ord->get_id(); ?>">
                      <?php echo esc_html('#' . $ord->get_order_number() . ' — ' . trim($ord->get_billing_first_name() . ' ' . $ord->get_billing_last_name()) . ($j_date ? ' (' . $j_date . ')' : '') . ($win ? ' · ' . $win : '')); ?>
                    </option>
                  <?php endforeach; ?>
                </select>
              </td>
            </tr>
            <tr>
              <th>انتخاب پیک</th>
              <td>
                <select name="mission_courier_id" required style="width:100%;">
                  <option value="">— انتخاب پیک —</option>
                  <?php foreach ($couriers as $cr): ?>
                    <?php if (get_user_meta($cr->ID, '_zabilo_courier_disabled', true) === '1') continue; ?>
                    <option value="<?php echo (int) $cr->ID; ?>">
                      <?php echo esc_html($cr->display_name . ' (' . $cr->user_login . ')'); ?>
                    </option>
                  <?php endforeach; ?>
                </select>
              </td>
            </tr>
          </table>
          <p><button type="submit" name="zabilo_assign_mission_btn" class="button button-primary">ثبت مأموریت و ارسال به اپ پیک</button></p>
        </form>
        <p class="description">مسیرهای وب‌سرویس اپ پیک: <code dir="ltr">/wp-json/zabilo/v1/courier/login</code> و <code dir="ltr">/courier/orders</code></p>
      </div>
    </div>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;margin-top:16px;">
      <h2 style="margin-top:0;">فهرست پیک‌های ثبت‌شده (<?php echo (int) count($couriers); ?>)</h2>
      <?php if (empty($couriers)): ?>
        <p style="color:#646970;">هنوز هیچ کاربری با نقش پیک زبیلو تعریف نشده است.</p>
      <?php else: ?>
        <table class="widefat fixed striped">
          <thead>
            <tr>
              <th>نام پیک</th>
              <th>نام کاربری</th>
              <th>موبایل</th>
              <th>وضعیت حساب</th>
              <th>مدیریت</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($couriers as $cr): ?>
              <?php
                $is_disabled = get_user_meta($cr->ID, '_zabilo_courier_disabled', true) === '1';
                $cr_phone = (string) get_user_meta($cr->ID, 'billing_phone', true);
              ?>
              <tr>
                <td><strong><?php echo esc_html($cr->display_name); ?></strong></td>
                <td><code dir="ltr"><?php echo esc_html($cr->user_login); ?></code></td>
                <td><code dir="ltr"><?php echo esc_html($cr_phone ?: '—'); ?></code></td>
                <td>
                  <strong style="color:<?php echo $is_disabled ? '#b91c1c' : '#0f7b33'; ?>">
                    <?php echo $is_disabled ? 'غیرفعال' : 'فعال'; ?>
                  </strong>
                </td>
                <td>
                  <form method="post" style="margin:0;">
                    <?php wp_nonce_field('zabilo_manage_couriers'); ?>
                    <input type="hidden" name="courier_uid" value="<?php echo (int) $cr->ID; ?>" />
                    <button type="submit" name="zabilo_toggle_courier_btn" value="1" class="button button-small">
                      <?php echo $is_disabled ? 'فعال‌سازی مجدد' : 'مسدودسازی و ابطال توکن'; ?>
                    </button>
                  </form>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      <?php endif; ?>
    </div>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;margin-top:16px;">
      <h2 style="margin-top:0;">جدول مأموریت‌های تحویل (<?php echo (int) count((array) $missions); ?>)</h2>
      <?php if (empty($missions)): ?>
        <p style="color:#646970;">هنوز مأموریتی برای پیک‌ها ثبت نشده است.</p>
      <?php else: ?>
        <table class="widefat fixed striped">
          <thead>
            <tr>
              <th>سفارش</th>
              <th>پیک</th>
              <th>تاریخ تحویل (شمسی)</th>
              <th>وضعیت مأموریت</th>
              <th>مبلغ دریافتی</th>
              <th>زمان تحویل</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($missions as $m): ?>
              <?php
                $cu = get_userdata((int) ($m['courier_user_id'] ?? 0));
                $m_status = (string) ($m['status'] ?? 'assigned');
                $ord_obj = function_exists('wc_get_order') ? wc_get_order((int) ($m['order_id'] ?? 0)) : null;
                $edit_url = $ord_obj ? $ord_obj->get_edit_order_url() : admin_url('post.php?post=' . (int) $m['order_id'] . '&action=edit');
              ?>
              <tr>
                <td>
                  <a href="<?php echo esc_url($edit_url); ?>"><strong>#<?php echo esc_html($ord_obj ? $ord_obj->get_order_number() : (string) $m['order_id']); ?></strong></a>
                </td>
                <td><?php echo esc_html($cu instanceof WP_User ? $cu->display_name : ('#' . (int) $m['courier_user_id'])); ?></td>
                <td><code dir="ltr"><?php echo esc_html(($m['delivery_date_jalali'] ?: $m['delivery_date']) ?: '—'); ?></code></td>
                <td><strong><?php echo esc_html($mission_status_labels[$m_status] ?? $m_status); ?></strong></td>
                <td><?php echo $m['collected_amount'] > 0 ? esc_html(number_format((int) $m['collected_amount']) . ' تومان') : '—'; ?></td>
                <td dir="ltr"><?php echo esc_html($m['delivered_at'] ?: ($m['started_at'] ?: '—')); ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      <?php endif; ?>
    </div>
  </div>
  <?php
}
