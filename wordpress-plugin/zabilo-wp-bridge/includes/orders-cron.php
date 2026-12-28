<?php
/**
 * Zabilo Custom Order Status, Delivery Code, Slot Capacity & Cleanup/Abandoned-Cart Crons
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_register_out_for_delivery_status() {
  register_post_status('wc-out-for-delivery', array(
    'label'                     => 'در حال ارسال',
    'public'                    => true,
    'exclude_from_search'       => false,
    'show_in_admin_all_list'    => true,
    'show_in_admin_status_list' => true,
    'label_count'               => _n_noop('در حال ارسال <span class="count">(%s)</span>', 'در حال ارسال <span class="count">(%s)</span>'),
  ));
}
add_action('init', 'zabilo_register_out_for_delivery_status', 9);

function zabilo_add_out_for_delivery_to_wc_statuses($order_statuses) {
  $updated = array();
  foreach ((array) $order_statuses as $key => $label) {
    $updated[$key] = $label;
    if ($key === 'wc-processing') {
      $updated['wc-out-for-delivery'] = 'در حال ارسال';
    }
  }
  if (!isset($updated['wc-out-for-delivery'])) {
    $updated['wc-out-for-delivery'] = 'در حال ارسال';
  }
  return $updated;
}
add_filter('wc_order_statuses', 'zabilo_add_out_for_delivery_to_wc_statuses');

add_filter('woocommerce_reports_order_statuses', function ($statuses) {
  if (is_array($statuses) && !in_array('out-for-delivery', $statuses, true)) {
    $statuses[] = 'out-for-delivery';
  }
  return $statuses;
});

add_filter('woocommerce_order_is_paid_statuses', function ($statuses) {
  if (is_array($statuses) && !in_array('out-for-delivery', $statuses, true)) {
    $statuses[] = 'out-for-delivery';
  }
  return $statuses;
});

function zabilo_generate_delivery_code() {
  return str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
}

function zabilo_ensure_order_delivery_code(WC_Order $order) {
  $existing = trim((string) $order->get_meta('_zabilo_delivery_code'));
  if (preg_match('/^\d{4}$/', $existing)) {
    return $existing;
  }
  $code = zabilo_generate_delivery_code();
  $order->update_meta_data('_zabilo_delivery_code', $code);
  if ($order->get_id() > 0) {
    $order->save_meta_data();
  }
  return $code;
}

function zabilo_cancel_unpaid_order_and_refund_wallet(WC_Order $order, $reason, $idem_prefix = 'refund_cancel_') {
  $oid = (int) $order->get_id();
  $wallet_used = (int) $order->get_meta('_zabilo_wallet_used');
  $already_refunded = $order->get_meta('_zabilo_wallet_refunded') === '1';
  $uid = (int) $order->get_customer_id();
  if ($uid <= 0) {
    $ord_phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
    if ($ord_phone !== '') {
      $u = zabilo_find_user_by_phone($ord_phone);
      if ($u instanceof WP_User) {
        $uid = (int) $u->ID;
      }
    }
  }

  if ($wallet_used > 0 && !$already_refunded && $uid > 0) {
    $credit_res = zabilo_credit_user_wallet(
      $uid,
      $wallet_used,
      'بازگشت وجه کیف پول بابت لغو سفارش پرداخت‌نشده #' . $order->get_order_number(),
      'refund',
      $oid,
      $idem_prefix . $oid
    );
    if (is_wp_error($credit_res)) {
      return $credit_res;
    }
    $order->update_meta_data('_zabilo_wallet_refunded', '1');
  }

  if (function_exists('zabilo_loyalty_restore_redeemed_points')) {
    zabilo_loyalty_restore_redeemed_points($order, 'لغو سفارش پرداخت‌نشده');
  }

  $order->update_status('cancelled', $reason);
  $order->save();
  return true;
}

function zabilo_expire_abandoned_pending_orders($force = false) {
  if (!function_exists('wc_get_orders') || !function_exists('wc_get_order')) {
    return 0;
  }
  if (!$force && get_transient('zabilo_expire_pending_ran')) {
    return 0;
  }
  set_transient('zabilo_expire_pending_ran', 1, 60);

  global $wpdb;
  $s = zabilo_get_settings();
  $expire_minutes = max(5, min(120, (int) ($s['pending_expire_minutes'] ?? 15)));
  $cutoff_ts = time() - ($expire_minutes * 60);

  $pending_orders = wc_get_orders(array(
    'status'  => array('wc-pending'),
    'limit'   => 40,
    'orderby' => 'date',
    'order'   => 'ASC',
    'return'  => 'objects',
  ));

  $cancelled_count = 0;
  foreach ((array) $pending_orders as $ord) {
    if (!($ord instanceof WC_Order)) {
      continue;
    }
    $is_zabilo = ($ord->get_meta('_zabilo_source') === 'mobile_app') || ($ord->get_meta('_zabilo_slot_id') !== '');
    if (!$is_zabilo) {
      continue;
    }
    if ($ord->is_paid() || (string) $ord->get_status() !== 'pending') {
      continue;
    }
    $last_attempt_ts = (int) $ord->get_meta('_zabilo_ap_last_attempt_ts');
    $created = $ord->get_date_created();
    $ref_ts = $last_attempt_ts > 0 ? $last_attempt_ts : ($created ? (int) $created->getTimestamp() : 0);
    if ($ref_ts <= 0 || $ref_ts > $cutoff_ts) {
      continue;
    }

    $oid = (int) $ord->get_id();
    $lock_name = 'zabilo_ord_cancel_' . $oid;
    $got_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 1)', $lock_name));
    if ((string) $got_lock !== '1') {
      continue;
    }
    try {
      $fresh = wc_get_order($oid);
      if (!($fresh instanceof WC_Order) || $fresh->is_paid() || (string) $fresh->get_status() !== 'pending') {
        continue;
      }
      $fresh_last_ts = (int) $fresh->get_meta('_zabilo_ap_last_attempt_ts');
      $fresh_created = $fresh->get_date_created();
      $fresh_ref_ts = $fresh_last_ts > 0 ? $fresh_last_ts : ($fresh_created ? (int) $fresh_created->getTimestamp() : 0);
      if ($fresh_ref_ts <= 0 || $fresh_ref_ts > $cutoff_ts) {
        continue;
      }

      $fresh_provider = (string) $fresh->get_meta('_zabilo_gateway_provider');
      if ($fresh_provider === 'zarinpal' && (string) $fresh->get_meta('_zabilo_zp_authority') !== '') {
        $verify_res = zabilo_zarinpal_verify_order($fresh, '', 'OK');
        if (is_wp_error($verify_res) || !empty($verify_res['ok'])) {
          continue;
        }
        $fresh = wc_get_order($oid);
        if (!($fresh instanceof WC_Order) || $fresh->is_paid() || (string) $fresh->get_status() !== 'pending') {
          continue;
        }
      } elseif ($fresh_provider === 'behpardakht' && (string) $fresh->get_meta('_zabilo_bp_sale_reference_id') !== '') {
        $verify_res = zabilo_behpardakht_verify_order(
          $fresh,
          '0',
          (string) $fresh->get_meta('_zabilo_bp_ref_id'),
          (string) $fresh->get_meta('_zabilo_bp_sale_order_id'),
          (string) $fresh->get_meta('_zabilo_bp_sale_reference_id'),
          ''
        );
        if (is_wp_error($verify_res) || !empty($verify_res['ok'])) {
          continue;
        }
        $fresh = wc_get_order($oid);
        if (!($fresh instanceof WC_Order) || $fresh->is_paid() || (string) $fresh->get_status() !== 'pending') {
          continue;
        }
      } elseif ((string) $fresh->get_meta('_zabilo_ap_transid') !== '') {
        $verify_res = zabilo_aqayepardakht_verify_order($fresh, '', '1', array());
        if (is_wp_error($verify_res) || !empty($verify_res['ok'])) {
          continue;
        }
        $fresh = wc_get_order($oid);
        if (!($fresh instanceof WC_Order) || $fresh->is_paid() || (string) $fresh->get_status() !== 'pending') {
          continue;
        }
      }

      $res = zabilo_cancel_unpaid_order_and_refund_wallet(
        $fresh,
        'لغو خودکار سفارش پرداخت‌نشده پس از ' . $expire_minutes . ' دقیقه برای آزادسازی ظرفیت بازه تحویل',
        'refund_cancel_'
      );
      if (!is_wp_error($res)) {
        $cancelled_count++;
      }
    } finally {
      $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
    }
  }

  return $cancelled_count;
}
add_action('zabilo_cron_expire_pending_orders', function () {
  zabilo_expire_abandoned_pending_orders(true);
});

function zabilo_clear_abandoned_cart_for_phone($phone) {
  $clean_phone = zabilo_normalize_iran_phone($phone);
  if ($clean_phone === '') {
    return;
  }
  $carts = get_option(ZABILO_ABANDONED_CARTS_OPTION, array());
  if (!is_array($carts) || !isset($carts[$clean_phone])) {
    return;
  }
  unset($carts[$clean_phone]);
  update_option(ZABILO_ABANDONED_CARTS_OPTION, $carts, false);
}

function zabilo_customer_placed_order_since($phone, $since_ts) {
  if (!function_exists('wc_get_orders') || $phone === '') {
    return false;
  }
  $args = array(
    'limit'        => 1,
    'return'       => 'ids',
    'status'       => array('wc-pending', 'wc-processing', 'wc-on-hold', 'wc-out-for-delivery', 'wc-completed'),
    'date_created' => '>=' . (int) max(0, $since_ts),
    'meta_key'     => '_billing_phone',
    'meta_value'   => $phone,
  );
  $ids = wc_get_orders($args);
  if (!empty($ids)) {
    return true;
  }
  $wp_user = zabilo_find_user_by_phone($phone);
  if ($wp_user instanceof WP_User) {
    $user_ids = wc_get_orders(array(
      'limit'        => 1,
      'return'       => 'ids',
      'status'       => array('wc-pending', 'wc-processing', 'wc-on-hold', 'wc-out-for-delivery', 'wc-completed'),
      'date_created' => '>=' . (int) max(0, $since_ts),
      'customer_id'  => (int) $wp_user->ID,
    ));
    if (!empty($user_ids)) {
      return true;
    }
  }
  return false;
}

function zabilo_process_abandoned_carts_cron() {
  $s = zabilo_get_settings();
  if (empty($s['abandoned_cart_enabled'])) {
    return 0;
  }
  $delay_minutes = min(720, max(30, (int) ($s['abandoned_cart_delay_minutes'] ?? 90)));
  $delay_seconds = $delay_minutes * 60;
  $now = time();
  $prune_after = 48 * 3600;

  $carts = get_option(ZABILO_ABANDONED_CARTS_OPTION, array());
  if (!is_array($carts) || empty($carts)) {
    return 0;
  }

  $dirty = false;
  $sent_count = 0;
  $notices = get_option(ZABILO_ABANDONED_CART_NOTICES_OPTION, array());
  if (!is_array($notices)) {
    $notices = array();
  }

  foreach ($carts as $phone => $entry) {
    if (!is_array($entry)) {
      unset($carts[$phone]);
      $dirty = true;
      continue;
    }
    $updated_at = (int) ($entry['updatedAt'] ?? 0);
    $items_count = (int) ($entry['itemsCount'] ?? 0);
    if ($items_count <= 0 || $updated_at <= 0 || ($now - $updated_at) > $prune_after) {
      unset($carts[$phone]);
      $dirty = true;
      continue;
    }
    if (!empty($entry['reminded'])) {
      continue;
    }
    if (($now - $updated_at) < $delay_seconds) {
      continue;
    }

    if (zabilo_customer_placed_order_since((string) $phone, $updated_at)) {
      unset($carts[$phone]);
      $dirty = true;
      continue;
    }

    $user_id = (int) ($entry['userId'] ?? 0);
    $carts[$phone]['reminded'] = true;
    $carts[$phone]['remindedAt'] = $now;
    $dirty = true;
    $sent_count++;

    $sample_name = sanitize_text_field((string) ($entry['sampleItemName'] ?? ''));
    $total_price = (int) ($entry['totalPrice'] ?? 0);
    $title = 'سبد خرید شما هنوز منتظر است';
    $message = $sample_name !== ''
      ? '«' . $sample_name . '» و اقلام سبد خرید شما آماده ثبت سفارش هستند.'
      : 'اقلام انتخاب‌شده در سبد خرید شما هنوز ثبت نهایی نشده‌اند.';

    $notice_item = array(
      'phone'       => (string) $phone,
      'userId'      => $user_id,
      'title'       => $title,
      'message'     => $message,
      'itemsCount'  => $items_count,
      'totalPrice'  => $total_price,
      'createdAt'   => gmdate('c'),
    );
    array_unshift($notices, $notice_item);

    /**
     * Extension hook for companion push/SMS plugins to deliver abandoned cart reminders.
     */
    do_action('zabilo_abandoned_cart_reminder', $user_id, (string) $phone, $notice_item);
  }

  if ($dirty) {
    update_option(ZABILO_ABANDONED_CARTS_OPTION, $carts, false);
  }
  if ($sent_count > 0) {
    update_option(ZABILO_ABANDONED_CART_NOTICES_OPTION, array_slice($notices, 0, 100), false);
  }
  return $sent_count;
}
add_action('zabilo_cron_abandoned_carts', 'zabilo_process_abandoned_carts_cron');

function zabilo_on_order_clear_abandoned_cart($order_id) {
  if (!function_exists('wc_get_order')) {
    return;
  }
  $order = wc_get_order($order_id);
  if (!$order) {
    return;
  }
  $phone = (string) $order->get_billing_phone();
  if ($phone !== '') {
    zabilo_clear_abandoned_cart_for_phone($phone);
  }
}
add_action('woocommerce_new_order', 'zabilo_on_order_clear_abandoned_cart', 20);
add_action('woocommerce_checkout_order_processed', 'zabilo_on_order_clear_abandoned_cart', 20);

function zabilo_count_slot_orders($slot_id, $delivery_date_ymd) {
  $clean_slot = sanitize_key((string) $slot_id);
  $clean_date = sanitize_text_field((string) $delivery_date_ymd);
  if ($clean_slot === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $clean_date) || !function_exists('wc_get_orders')) {
    return 0;
  }

  zabilo_expire_abandoned_pending_orders(false);

  $order_ids = wc_get_orders(array(
    'status'     => array('wc-pending', 'wc-processing', 'wc-on-hold', 'wc-out-for-delivery', 'wc-completed'),
    'limit'      => -1,
    'return'     => 'ids',
    'meta_query' => array(
      'relation' => 'AND',
      array(
        'key'     => '_zabilo_slot_id',
        'value'   => $clean_slot,
        'compare' => '=',
      ),
      array(
        'key'     => '_zabilo_delivery_date',
        'value'   => $clean_date,
        'compare' => '=',
      ),
    ),
  ));

  return is_array($order_ids) ? count($order_ids) : 0;
}
