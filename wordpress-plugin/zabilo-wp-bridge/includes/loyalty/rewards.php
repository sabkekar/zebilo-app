<?php
/**
 * Zabilo Loyalty Club — Phase 2 Rewards Store Engine
 * Atomic redemption with dual advisory locks (reward + user), SQL transaction,
 * conditional stock decrement, WooCommerce coupon issuance, and full rollback on error.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_format_reward_row($row) {
  $s_ts = !empty($row['starts_at']) ? strtotime((string) $row['starts_at'] . ' UTC') : false;
  $e_ts = !empty($row['ends_at']) ? strtotime((string) $row['ends_at'] . ' UTC') : false;
  $stock_total = (int) ($row['stock_total'] ?? -1);
  $stock_rem = (int) ($row['stock_remaining'] ?? -1);

  return array(
    'id'               => (int) ($row['id'] ?? 0),
    'title'            => (string) ($row['title'] ?? ''),
    'description'      => (string) ($row['description'] ?? ''),
    'imageUrl'         => (string) ($row['image_url'] ?? ''),
    'rewardType'       => (string) ($row['reward_type'] ?? 'coupon_fixed'),
    'pointsCost'       => max(1, (int) ($row['points_cost'] ?? 100)),
    'valueAmount'      => max(0, (int) ($row['value_amount'] ?? 0)),
    'valuePercent'     => round(max(0.0, (float) ($row['value_percent'] ?? 0)), 2),
    'giftProductId'    => !empty($row['gift_product_id']) ? (int) $row['gift_product_id'] : null,
    'stockTotal'       => $stock_total,
    'stockRemaining'   => $stock_rem,
    'isUnlimitedStock' => $stock_total < 0,
    'inStock'          => ($stock_total < 0 || $stock_rem > 0),
    'perUserLimit'     => max(0, (int) ($row['per_user_limit'] ?? 0)),
    'minTierRank'      => max(0, (int) ($row['min_tier_rank'] ?? 0)),
    'minOrderAmount'   => max(0, (int) ($row['min_order_amount'] ?? 0)),
    'couponExpiryDays' => max(1, (int) ($row['coupon_expiry_days'] ?? 30)),
    'startsAt'         => $s_ts ? gmdate('c', $s_ts) : null,
    'endsAt'           => $e_ts ? gmdate('c', $e_ts) : null,
    'isActive'         => !empty($row['is_active']),
  );
}

function zabilo_loyalty_get_rewards($only_active = false) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $now_mysql = current_time('mysql', true);

  if ($only_active) {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT * FROM {$tables['rewards']}
       WHERE is_active = 1
         AND (starts_at IS NULL OR starts_at <= %s)
         AND (ends_at IS NULL OR ends_at >= %s)
       ORDER BY points_cost ASC, id DESC",
      $now_mysql,
      $now_mysql
    ), ARRAY_A);
  } else {
    $rows = $wpdb->get_results(
      "SELECT * FROM {$tables['rewards']} ORDER BY id DESC",
      ARRAY_A
    );
  }

  $out = array();
  foreach ((array) $rows as $row) {
    if (is_array($row)) {
      $out[] = zabilo_loyalty_format_reward_row($row);
    }
  }
  return $out;
}

function zabilo_loyalty_get_reward($reward_id) {
  global $wpdb;
  $rid = absint($reward_id);
  if ($rid <= 0) {
    return null;
  }
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT * FROM {$tables['rewards']} WHERE id = %d LIMIT 1",
    $rid
  ), ARRAY_A);
  return is_array($row) ? zabilo_loyalty_format_reward_row($row) : null;
}

function zabilo_loyalty_save_reward($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $id = absint($raw['id'] ?? 0);
  $title = sanitize_text_field((string) ($raw['title'] ?? ''));
  if ($title === '') {
    return new WP_Error('invalid_reward', 'عنوان جایزه الزامی است.');
  }

  $allowed_types = array('coupon_fixed', 'coupon_percent', 'free_shipping', 'gift_product', 'bonus_points', 'vip_offer');
  $type = sanitize_key((string) ($raw['reward_type'] ?? 'coupon_fixed'));
  if (!in_array($type, $allowed_types, true)) {
    $type = 'coupon_fixed';
  }

  $stock_total = isset($raw['stock_total']) && $raw['stock_total'] !== '' ? (int) $raw['stock_total'] : -1;
  if ($stock_total < 0) {
    $stock_total = -1;
    $stock_rem = -1;
  } else {
    $stock_rem = isset($raw['stock_remaining']) && $raw['stock_remaining'] !== ''
      ? max(0, min($stock_total, (int) $raw['stock_remaining']))
      : $stock_total;
  }

  $now_mysql = current_time('mysql', true);
  $data = array(
    'title'              => mb_substr($title, 0, 120),
    'description'        => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'image_url'          => esc_url_raw((string) ($raw['image_url'] ?? '')),
    'reward_type'        => $type,
    'points_cost'        => max(1, (int) ($raw['points_cost'] ?? 100)),
    'value_amount'       => max(0, (int) ($raw['value_amount'] ?? 0)),
    'value_percent'      => round(max(0.0, min(100.0, (float) ($raw['value_percent'] ?? 0))), 2),
    'gift_product_id'    => !empty($raw['gift_product_id']) ? absint($raw['gift_product_id']) : null,
    'stock_total'        => $stock_total,
    'stock_remaining'    => $stock_rem,
    'per_user_limit'     => max(0, (int) ($raw['per_user_limit'] ?? 0)),
    'min_tier_rank'      => max(0, (int) ($raw['min_tier_rank'] ?? 0)),
    'min_order_amount'   => max(0, (int) ($raw['min_order_amount'] ?? 0)),
    'coupon_expiry_days' => max(1, min(365, (int) ($raw['coupon_expiry_days'] ?? 30))),
    'starts_at'          => zabilo_loyalty_normalize_datetime_input($raw['starts_at'] ?? ''),
    'ends_at'            => zabilo_loyalty_normalize_datetime_input($raw['ends_at'] ?? ''),
    'is_active'          => !empty($raw['is_active']) ? 1 : 0,
    'updated_at'         => $now_mysql,
  );
  $formats = array('%s', '%s', '%s', '%s', '%d', '%d', '%f', '%d', '%d', '%d', '%d', '%d', '%d', '%d', '%s', '%s', '%d', '%s');

  if ($id > 0) {
    $ok = $wpdb->update($tables['rewards'], $data, array('id' => $id), $formats, array('%d'));
    if ($ok === false) {
      return new WP_Error('reward_update_failed', 'خطا در به‌روزرسانی جایزه.');
    }
    return $id;
  }

  $data['created_at'] = $now_mysql;
  $formats[] = '%s';
  $ok = $wpdb->insert($tables['rewards'], $data, $formats);
  if ($ok === false) {
    return new WP_Error('reward_insert_failed', 'خطا در ایجاد جایزه.');
  }
  return (int) $wpdb->insert_id;
}

function zabilo_loyalty_delete_reward($reward_id) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $rid = absint($reward_id);
  if ($rid <= 0) {
    return new WP_Error('invalid_reward_id', 'شناسه جایزه نامعتبر است.');
  }
  $wpdb->delete($tables['rewards'], array('id' => $rid), array('%d'));
  return true;
}

function zabilo_loyalty_format_redemption_row($row) {
  $ts = !empty($row['created_at']) ? strtotime((string) $row['created_at'] . ' UTC') : false;
  $ex = !empty($row['expires_at']) ? strtotime((string) $row['expires_at'] . ' UTC') : false;
  return array(
    'id'            => (int) ($row['id'] ?? 0),
    'redemptionUid' => (string) ($row['redemption_uid'] ?? ''),
    'rewardId'      => (int) ($row['reward_id'] ?? 0),
    'pointsSpent'   => max(0, (int) ($row['points_spent'] ?? 0)),
    'rewardType'    => (string) ($row['reward_type'] ?? ''),
    'rewardTitle'   => (string) ($row['reward_title'] ?? ''),
    'couponCode'    => !empty($row['coupon_code']) ? (string) $row['coupon_code'] : null,
    'status'        => (string) ($row['status'] ?? 'issued'),
    'expiresAt'     => $ex ? gmdate('c', $ex) : null,
    'createdAt'     => $ts ? gmdate('c', $ts) : gmdate('c'),
  );
}

function zabilo_loyalty_get_user_redemptions($user_id, $limit = 60) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return array();
  }
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $safe_limit = max(1, min(200, (int) $limit));
  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT * FROM {$tables['redemptions']} WHERE user_id = %d ORDER BY id DESC LIMIT %d",
    $uid,
    $safe_limit
  ), ARRAY_A);
  $out = array();
  foreach ((array) $rows as $row) {
    if (is_array($row)) {
      $out[] = zabilo_loyalty_format_redemption_row($row);
    }
  }
  return $out;
}

/**
 * Create a single-use WooCommerce coupon scoped strictly to the redeeming customer.
 */
function zabilo_loyalty_issue_wc_coupon($user_id, $reward) {
  if (!class_exists('WC_Coupon')) {
    return new WP_Error('wc_missing', 'ووکامرس برای صدور کد تخفیف در دسترس نیست.', array('status' => 500));
  }
  $code = 'ZBL-' . strtoupper(wp_generate_password(8, false, false));
  $coupon = new WC_Coupon();
  $coupon->set_code($code);
  $coupon->set_description(sprintf('جایزه باشگاه مشتریان زبیلو: %s (کاربر #%d)', $reward['title'], $user_id));

  $type = (string) $reward['rewardType'];
  if ($type === 'coupon_percent') {
    $coupon->set_discount_type('percent');
    $coupon->set_amount(max(0.0, (float) $reward['valuePercent']));
  } elseif ($type === 'free_shipping') {
    $coupon->set_discount_type('fixed_cart');
    $coupon->set_amount(0);
    $coupon->set_free_shipping(true);
  } else {
    $coupon->set_discount_type('fixed_cart');
    $coupon->set_amount(max(0.0, (float) $reward['valueAmount']));
  }

  $coupon->set_usage_limit(1);
  $coupon->set_usage_limit_per_user(1);
  $coupon->set_individual_use(false);
  if (!empty($reward['minOrderAmount']) && (int) $reward['minOrderAmount'] > 0) {
    $coupon->set_minimum_amount((float) $reward['minOrderAmount']);
  }

  $expiry_days = max(1, (int) ($reward['couponExpiryDays'] ?? 30));
  $coupon->set_date_expires(time() + ($expiry_days * DAY_IN_SECONDS));

  $user = get_userdata($user_id);
  if ($user instanceof WP_User && !empty($user->user_email)) {
    $coupon->set_email_restrictions(array((string) $user->user_email));
  }

  $coupon_id = $coupon->save();
  if (!$coupon_id) {
    return new WP_Error('coupon_failed', 'خطا در صدور کد تخفیف جایزه.', array('status' => 500));
  }
  return array(
    'couponId'  => (int) $coupon_id,
    'code'      => $code,
    'expiresAt' => gmdate('Y-m-d H:i:s', time() + ($expiry_days * DAY_IN_SECONDS)),
  );
}

/**
 * Atomically redeem a reward for a user with dual advisory locks (reward + user),
 * single SQL transaction, conditional stock decrement, idempotency, and WC coupon cleanup on failure.
 */
function zabilo_loyalty_redeem_reward($user_id, $reward_id, $idempotency_key = '') {
  global $wpdb;
  $uid = absint($user_id);
  $rid = absint($reward_id);
  if ($uid <= 0 || $rid <= 0) {
    return new WP_Error('invalid_redeem', 'شناسه کاربر یا جایزه نامعتبر است.', array('status' => 400));
  }

  $settings = zabilo_get_loyalty_settings();
  if (empty($settings['enabled']) || empty($settings['rewards_enabled'])) {
    return new WP_Error('rewards_disabled', 'فروشگاه جوایز باشگاه مشتریان در حال حاضر غیرفعال است.', array('status' => 403));
  }

  zabilo_ensure_loyalty_tables();
  zabilo_loyalty_ensure_account($uid);
  $tables = zabilo_loyalty_tables();

  $clean_idem = trim(sanitize_text_field((string) $idempotency_key));
  $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';

  // Deterministic lock ordering (reward first, then user) prevents deadlocks under concurrency.
  $reward_lock = zabilo_loyalty_acquire_named_lock('reward_' . $rid, 5);
  if ($reward_lock === false) {
    return new WP_Error('reward_busy', 'درخواست دیگری برای این جایزه در حال پردازش است. لطفاً چند لحظه صبر کنید.', array('status' => 429));
  }
  $user_lock = zabilo_loyalty_acquire_lock($uid, 5);
  if ($user_lock === false) {
    zabilo_loyalty_release_lock($reward_lock);
    return new WP_Error('loyalty_busy', 'تراکنش دیگری روی حساب امتیاز شما در حال انجام است.', array('status' => 429));
  }

  $created_coupon_id = 0;
  try {
    // Check idempotency first
    if ($clean_idem !== '') {
      $dup = $wpdb->get_row($wpdb->prepare(
        "SELECT * FROM {$tables['redemptions']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ), ARRAY_A);
      if (is_array($dup)) {
        return array(
          'ok'            => true,
          'duplicate'     => true,
          'redemption'    => zabilo_loyalty_format_redemption_row($dup),
          'pointsBalance' => zabilo_loyalty_get_balance($uid),
        );
      }
    }

    $reward_row = $wpdb->get_row($wpdb->prepare(
      "SELECT * FROM {$tables['rewards']} WHERE id = %d LIMIT 1",
      $rid
    ), ARRAY_A);
    if (!is_array($reward_row)) {
      return new WP_Error('reward_not_found', 'جایزه موردنظر یافت نشد.', array('status' => 404));
    }
    $reward = zabilo_loyalty_format_reward_row($reward_row);
    if (empty($reward['isActive'])) {
      return new WP_Error('reward_inactive', 'این جایزه در حال حاضر غیرفعال است.', array('status' => 409));
    }

    $now_ts = time();
    if (!empty($reward['startsAt']) && strtotime($reward['startsAt']) > $now_ts) {
      return new WP_Error('reward_not_started', 'زمان دریافت این جایزه هنوز فرا نرسیده است.', array('status' => 409));
    }
    if (!empty($reward['endsAt']) && strtotime($reward['endsAt']) < $now_ts) {
      return new WP_Error('reward_expired', 'مهلت دریافت این جایزه به پایان رسیده است.', array('status' => 409));
    }

    // Check tier rank eligibility
    if ((int) $reward['minTierRank'] > 0) {
      $tier_info = zabilo_loyalty_get_user_tier_info($uid);
      $user_rank = (int) ($tier_info['currentTier']['rankOrder'] ?? 1);
      if ($user_rank < (int) $reward['minTierRank']) {
        return new WP_Error('tier_too_low', 'سطح عضویت شما برای دریافت این جایزه کافی نیست.', array('status' => 403));
      }
    }

    // Check per-user limit
    if ((int) $reward['perUserLimit'] > 0) {
      $used_by_user = (int) $wpdb->get_var($wpdb->prepare(
        "SELECT COUNT(*) FROM {$tables['redemptions']} WHERE user_id = %d AND reward_id = %d",
        $uid,
        $rid
      ));
      if ($used_by_user >= (int) $reward['perUserLimit']) {
        return new WP_Error('reward_limit_reached', 'سقف تعداد دریافت این جایزه برای حساب شما تکمیل شده است.', array('status' => 409));
      }
    }

    $cost = max(1, (int) $reward['pointsCost']);
    $wpdb->query('START TRANSACTION');

    // 1. Atomic conditional stock decrement
    $stock_ok = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['rewards']} SET
        stock_remaining = CASE WHEN stock_total < 0 THEN stock_remaining ELSE stock_remaining - 1 END,
        updated_at = %s
       WHERE id = %d AND is_active = 1 AND (stock_total < 0 OR stock_remaining > 0)",
      current_time('mysql', true),
      $rid
    ));
    if ($stock_ok === false || (int) $wpdb->rows_affected !== 1) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('reward_out_of_stock', 'موجودی این جایزه به پایان رسیده است.', array('status' => 409));
    }

    // 2. Atomic points debit inside the SAME transaction
    $tx_idem = $clean_idem !== '' ? ('rew_' . $clean_idem) : ('rew_' . $rid . '_' . wp_generate_password(10, false, false));
    $debit_res = zabilo_loyalty_debit_points(
      $uid,
      $cost,
      sprintf('دریافت جایزه: %s', $reward['title']),
      array(
        'type'             => 'reward',
        'source'           => 'reward_store',
        'reference_type'   => 'reward',
        'reference_id'     => $rid,
        'idempotency_key'  => $tx_idem,
        'skip_lock'        => true,
        'skip_transaction' => true,
      )
    );
    if (is_wp_error($debit_res)) {
      $wpdb->query('ROLLBACK');
      return $debit_res;
    }

    // 3. Fulfill reward (WC coupon or bonus points)
    $coupon_code = null;
    $expires_mysql = null;
    $status = 'issued';
    $meta = array();
    $rtype = (string) $reward['rewardType'];

    if (in_array($rtype, array('coupon_fixed', 'coupon_percent', 'free_shipping'), true)) {
      $c_res = zabilo_loyalty_issue_wc_coupon($uid, $reward);
      if (is_wp_error($c_res)) {
        $wpdb->query('ROLLBACK');
        return $c_res;
      }
      $created_coupon_id = (int) $c_res['couponId'];
      $coupon_code = (string) $c_res['code'];
      $expires_mysql = (string) $c_res['expiresAt'];
      $meta['couponId'] = $created_coupon_id;
    } elseif ($rtype === 'bonus_points' && (int) $reward['valueAmount'] > 0) {
      $bonus_res = zabilo_loyalty_credit_points(
        $uid,
        (int) $reward['valueAmount'],
        sprintf('امتیاز هدیه جایزه: %s', $reward['title']),
        'reward',
        array(
          'source'           => 'reward_store',
          'reference_type'   => 'reward',
          'reference_id'     => $rid,
          'idempotency_key'  => 'rew_bonus_' . $tx_idem,
          'skip_lock'        => true,
          'skip_transaction' => true,
        )
      );
      if (is_wp_error($bonus_res)) {
        $wpdb->query('ROLLBACK');
        return $bonus_res;
      }
      $debit_res = $bonus_res;
      $status = 'fulfilled';
    } else {
      // gift_product / vip_offer: pending manual/order fulfillment
      $status = 'pending_fulfillment';
      if (!empty($reward['giftProductId'])) {
        $meta['giftProductId'] = (int) $reward['giftProductId'];
      }
    }

    // 4. Insert redemption record
    $red_uid = 'red_' . wp_generate_password(12, false, false);
    $now_mysql = current_time('mysql', true);
    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['redemptions']} (redemption_uid, user_id, reward_id, points_spent, reward_type, reward_title, coupon_code, status, idempotency_key, expires_at, meta_json, created_at)
       VALUES (%s, %d, %d, %d, %s, %s, %s, %s, %s, %s, %s, %s)",
      $red_uid,
      $uid,
      $rid,
      $cost,
      $rtype,
      $reward['title'],
      $coupon_code,
      $status,
      $clean_idem !== '' ? $clean_idem : null,
      $expires_mysql,
      !empty($meta) ? wp_json_encode($meta, JSON_UNESCAPED_UNICODE) : null,
      $now_mysql
    ));

    if ($inserted === false) {
      $wpdb->query('ROLLBACK');
      if ($created_coupon_id > 0) {
        wp_delete_post($created_coupon_id, true);
      }
      return new WP_Error('redemption_save_failed', 'خطا در ثبت جایزه دریافت‌شده.', array('status' => 500));
    }

    $red_id = (int) $wpdb->insert_id;
    $wpdb->query('COMMIT');

    $saved_row = $wpdb->get_row($wpdb->prepare(
      "SELECT * FROM {$tables['redemptions']} WHERE id = %d LIMIT 1",
      $red_id
    ), ARRAY_A);

    return array(
      'ok'            => true,
      'duplicate'     => false,
      'redemption'    => is_array($saved_row) ? zabilo_loyalty_format_redemption_row($saved_row) : null,
      'pointsBalance' => max(0, (int) $debit_res),
    );
  } catch (Throwable $e) {
    $wpdb->query('ROLLBACK');
    if ($created_coupon_id > 0) {
      wp_delete_post($created_coupon_id, true);
    }
    return new WP_Error('redemption_exception', 'خطای غیرمنتظره در دریافت جایزه رخ داد.', array('status' => 500));
  } finally {
    zabilo_loyalty_release_lock($user_lock);
    zabilo_loyalty_release_lock($reward_lock);
  }
}
