<?php
/**
 * Zabilo Loyalty Club — Atomic Points Ledger, SQL Locking & Reporting Module
 * Dedicated tables strictly separated from wp_zabilo_wallets.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_tables() {
  global $wpdb;
  return array(
    'accounts' => $wpdb->prefix . 'zabilo_loyalty_accounts',
    'txs'      => $wpdb->prefix . 'zabilo_loyalty_transactions',
  );
}

function zabilo_ensure_loyalty_tables($force = false) {
  static $verified = false;
  if ($verified && !$force) {
    return;
  }
  $installed = (string) get_option(ZABILO_LOYALTY_DB_VERSION_OPTION, '');
  if (!$force && $installed === ZABILO_LOYALTY_DB_VERSION) {
    $verified = true;
    return;
  }

  global $wpdb;
  $tables = zabilo_loyalty_tables();
  $charset_collate = $wpdb->get_charset_collate();

  if (!function_exists('dbDelta')) {
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
  }

  $sql_accounts = "CREATE TABLE {$tables['accounts']} (
    user_id BIGINT(20) UNSIGNED NOT NULL,
    points_balance BIGINT(20) NOT NULL DEFAULT 0,
    lifetime_earned BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    lifetime_spent BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    qualifying_spent BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    qualifying_orders INT(10) UNSIGNED NOT NULL DEFAULT 0,
    tier_slug VARCHAR(32) NOT NULL DEFAULT 'member',
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (user_id)
  ) {$charset_collate};";

  $sql_txs = "CREATE TABLE {$tables['txs']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    tx_uid VARCHAR(64) NOT NULL,
    user_id BIGINT(20) UNSIGNED NOT NULL,
    type VARCHAR(16) NOT NULL,
    points BIGINT(20) NOT NULL DEFAULT 0,
    balance_after BIGINT(20) NOT NULL DEFAULT 0,
    discount_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    reason VARCHAR(255) NOT NULL,
    source VARCHAR(32) NOT NULL DEFAULT 'system',
    order_id BIGINT(20) UNSIGNED NULL,
    refund_id BIGINT(20) UNSIGNED NULL,
    idempotency_key VARCHAR(96) NULL,
    expires_at DATETIME NULL,
    expired_flag TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_loy_tx_uid (tx_uid),
    UNIQUE KEY idx_loy_idempotency (user_id, idempotency_key),
    KEY idx_loy_user_id (user_id, id),
    KEY idx_loy_type (type),
    KEY idx_loy_expiry (type, expired_flag, expires_at)
  ) {$charset_collate};";

  dbDelta($sql_accounts);
  dbDelta($sql_txs);
  update_option(ZABILO_LOYALTY_DB_VERSION_OPTION, ZABILO_LOYALTY_DB_VERSION, true);
  $verified = true;
}

function zabilo_loyalty_acquire_lock($user_id, $timeout_sec = 5) {
  global $wpdb;
  $uid = absint($user_id);
  $lock_name = 'zabilo_loyalty_' . $uid;
  $acquired = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, %d)', $lock_name, max(1, (int) $timeout_sec)));
  return (string) $acquired === '1' ? $lock_name : false;
}

function zabilo_loyalty_release_lock($lock_name) {
  if (!$lock_name) {
    return;
  }
  global $wpdb;
  $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
}

function zabilo_loyalty_ensure_account($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return false;
  }
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $now_mysql = current_time('mysql', true);
  $wpdb->query($wpdb->prepare(
    "INSERT IGNORE INTO {$tables['accounts']} (user_id, points_balance, lifetime_earned, lifetime_spent, qualifying_spent, qualifying_orders, tier_slug, updated_at) VALUES (%d, 0, 0, 0, 0, 0, 'member', %s)",
    $uid,
    $now_mysql
  ));
  return true;
}

function zabilo_loyalty_get_account($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return array(
      'userId'           => 0,
      'pointsBalance'    => 0,
      'lifetimeEarned'   => 0,
      'lifetimeSpent'    => 0,
      'qualifyingSpent'  => 0,
      'qualifyingOrders' => 0,
      'tierSlug'         => 'member',
      'updatedAt'        => gmdate('c'),
    );
  }
  zabilo_loyalty_ensure_account($uid);
  $tables = zabilo_loyalty_tables();
  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT user_id, points_balance, lifetime_earned, lifetime_spent, qualifying_spent, qualifying_orders, tier_slug, updated_at FROM {$tables['accounts']} WHERE user_id = %d LIMIT 1",
    $uid
  ), ARRAY_A);

  if (!is_array($row)) {
    return array(
      'userId'           => $uid,
      'pointsBalance'    => 0,
      'lifetimeEarned'   => 0,
      'lifetimeSpent'    => 0,
      'qualifyingSpent'  => 0,
      'qualifyingOrders' => 0,
      'tierSlug'         => 'member',
      'updatedAt'        => gmdate('c'),
    );
  }

  $ts = !empty($row['updated_at']) ? strtotime((string) $row['updated_at'] . ' UTC') : false;
  return array(
    'userId'           => (int) $row['user_id'],
    'pointsBalance'    => max(0, (int) ($row['points_balance'] ?? 0)),
    'lifetimeEarned'   => max(0, (int) ($row['lifetime_earned'] ?? 0)),
    'lifetimeSpent'    => max(0, (int) ($row['lifetime_spent'] ?? 0)),
    'qualifyingSpent'  => max(0, (int) ($row['qualifying_spent'] ?? 0)),
    'qualifyingOrders' => max(0, (int) ($row['qualifying_orders'] ?? 0)),
    'tierSlug'         => (string) ($row['tier_slug'] ?? 'member'),
    'updatedAt'        => $ts ? gmdate('c', $ts) : gmdate('c'),
  );
}

function zabilo_loyalty_get_balance($user_id) {
  $acct = zabilo_loyalty_get_account($user_id);
  return max(0, (int) $acct['pointsBalance']);
}

function zabilo_loyalty_format_tx_row($row) {
  $ts = !empty($row['created_at']) ? strtotime((string) $row['created_at'] . ' UTC') : false;
  $exp_ts = !empty($row['expires_at']) ? strtotime((string) $row['expires_at'] . ' UTC') : false;
  return array(
    'id'            => (string) ($row['tx_uid'] ?? ''),
    'userId'        => (int) ($row['user_id'] ?? 0),
    'type'          => (string) ($row['type'] ?? 'adjust'),
    'points'        => (int) ($row['points'] ?? 0),
    'balanceAfter'  => max(0, (int) ($row['balance_after'] ?? 0)),
    'discountToman' => max(0, (int) ($row['discount_toman'] ?? 0)),
    'reason'        => (string) ($row['reason'] ?? ''),
    'source'        => (string) ($row['source'] ?? 'system'),
    'orderId'       => !empty($row['order_id']) ? (int) $row['order_id'] : null,
    'refundId'      => !empty($row['refund_id']) ? (int) $row['refund_id'] : null,
    'expiresAt'     => $exp_ts ? gmdate('c', $exp_ts) : null,
    'createdAt'     => $ts ? gmdate('c', $ts) : gmdate('c'),
  );
}

function zabilo_loyalty_get_transactions($user_id, $limit = 100, $offset = 0, $type_filter = '') {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return array();
  }
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $safe_limit = max(1, min(500, (int) $limit));
  $safe_offset = max(0, (int) $offset);
  $clean_type = sanitize_key((string) $type_filter);
  $allowed_types = array('earn', 'redeem', 'revoke', 'restore', 'expire', 'adjust');

  if ($clean_type === 'earned') {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, expires_at, created_at FROM {$tables['txs']} WHERE user_id = %d AND points > 0 ORDER BY id DESC LIMIT %d OFFSET %d",
      $uid,
      $safe_limit,
      $safe_offset
    ), ARRAY_A);
  } elseif ($clean_type === 'spent') {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, expires_at, created_at FROM {$tables['txs']} WHERE user_id = %d AND type = 'redeem' ORDER BY id DESC LIMIT %d OFFSET %d",
      $uid,
      $safe_limit,
      $safe_offset
    ), ARRAY_A);
  } elseif ($clean_type === 'revoked') {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, expires_at, created_at FROM {$tables['txs']} WHERE user_id = %d AND type IN ('revoke','expire','adjust') ORDER BY id DESC LIMIT %d OFFSET %d",
      $uid,
      $safe_limit,
      $safe_offset
    ), ARRAY_A);
  } elseif ($clean_type !== '' && in_array($clean_type, $allowed_types, true)) {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, expires_at, created_at FROM {$tables['txs']} WHERE user_id = %d AND type = %s ORDER BY id DESC LIMIT %d OFFSET %d",
      $uid,
      $clean_type,
      $safe_limit,
      $safe_offset
    ), ARRAY_A);
  } else {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, expires_at, created_at FROM {$tables['txs']} WHERE user_id = %d ORDER BY id DESC LIMIT %d OFFSET %d",
      $uid,
      $safe_limit,
      $safe_offset
    ), ARRAY_A);
  }

  $out = array();
  foreach ((array) $rows as $row) {
    if (is_array($row)) {
      $out[] = zabilo_loyalty_format_tx_row($row);
    }
  }
  return $out;
}

/**
 * Atomically credit points (earn, restore, or positive adjust) with GET_LOCK + SQL transaction + idempotency.
 */
function zabilo_loyalty_credit_points($user_id, $points, $reason, $type = 'earn', $args = array()) {
  global $wpdb;
  $uid = absint($user_id);
  $pts = max(0, (int) $points);
  if ($uid <= 0 || $pts <= 0) {
    return zabilo_loyalty_get_balance($uid);
  }

  $clean_type = in_array($type, array('earn', 'restore', 'adjust'), true) ? $type : 'earn';
  $source = sanitize_key((string) ($args['source'] ?? ($clean_type === 'earn' ? 'order' : 'system'))) ?: 'system';
  $order_id = !empty($args['order_id']) ? absint($args['order_id']) : null;
  $refund_id = !empty($args['refund_id']) ? absint($args['refund_id']) : null;
  $clean_idem = trim(sanitize_text_field((string) ($args['idempotency_key'] ?? '')));
  $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';
  $expiry_days = isset($args['expiry_days']) ? max(0, (int) $args['expiry_days']) : 0;
  $add_qualifying_spent = max(0, (int) ($args['qualifying_spent'] ?? 0));
  $add_qualifying_orders = max(0, (int) ($args['qualifying_orders'] ?? 0));

  zabilo_loyalty_ensure_account($uid);
  $tables = zabilo_loyalty_tables();
  $lock_name = zabilo_loyalty_acquire_lock($uid, 5);
  if ($lock_name === false) {
    return new WP_Error('loyalty_busy', 'سیستم امتیازدهی موقتاً مشغول است. لطفاً دوباره تلاش کنید.', array('status' => 429));
  }

  try {
    $wpdb->query('START TRANSACTION');

    if ($clean_idem !== '') {
      $dup_id = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM {$tables['txs']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ));
      if ($dup_id) {
        $existing_bal = max(0, (int) $wpdb->get_var($wpdb->prepare(
          "SELECT points_balance FROM {$tables['accounts']} WHERE user_id = %d FOR UPDATE",
          $uid
        )));
        $wpdb->query('COMMIT');
        return $existing_bal;
      }
    }

    $now_mysql = current_time('mysql', true);
    $expires_mysql = ($clean_type === 'earn' && $expiry_days > 0)
      ? gmdate('Y-m-d H:i:s', time() + ($expiry_days * DAY_IN_SECONDS))
      : null;

    $add_lifetime_earned = ($clean_type === 'earn' || $clean_type === 'adjust') ? $pts : 0;
    $sub_lifetime_spent = ($clean_type === 'restore') ? $pts : 0;

    $updated = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['accounts']} SET
        points_balance = points_balance + %d,
        lifetime_earned = lifetime_earned + %d,
        lifetime_spent = GREATEST(0, CAST(lifetime_spent AS SIGNED) - %d),
        qualifying_spent = qualifying_spent + %d,
        qualifying_orders = qualifying_orders + %d,
        updated_at = %s
      WHERE user_id = %d",
      $pts,
      $add_lifetime_earned,
      $sub_lifetime_spent,
      $add_qualifying_spent,
      $add_qualifying_orders,
      $now_mysql,
      $uid
    ));
    if ($updated === false || (int) $wpdb->rows_affected !== 1) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('loyalty_credit_failed', 'خطا در به‌روزرسانی حساب امتیاز مشتری.', array('status' => 500));
    }

    $next = max(0, (int) $wpdb->get_var($wpdb->prepare(
      "SELECT points_balance FROM {$tables['accounts']} WHERE user_id = %d LIMIT 1",
      $uid
    )));

    $tx_uid = 'loy_' . wp_generate_password(12, false, false);
    $clean_reason = mb_substr(sanitize_text_field((string) $reason) ?: 'افزایش امتیاز باشگاه مشتریان', 0, 250);

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['txs']} (tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, idempotency_key, expires_at, expired_flag, created_at)
       VALUES (%s, %d, %s, %d, %d, 0, %s, %s, %s, %s, %s, %s, 0, %s)",
      $tx_uid,
      $uid,
      $clean_type,
      $pts,
      $next,
      $clean_reason,
      $source,
      $order_id ? (string) $order_id : null,
      $refund_id ? (string) $refund_id : null,
      $clean_idem !== '' ? $clean_idem : null,
      $expires_mysql,
      $now_mysql
    ));

    if ($inserted === false) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('loyalty_tx_failed', 'خطا در ثبت تراکنش امتیاز.', array('status' => 500));
    }

    $wpdb->query('COMMIT');
    return $next;
  } finally {
    zabilo_loyalty_release_lock($lock_name);
  }
}

/**
 * Atomically debit points strictly (fails if insufficient balance) for redemption.
 */
function zabilo_loyalty_debit_points($user_id, $points, $reason, $args = array()) {
  global $wpdb;
  $uid = absint($user_id);
  $pts = max(0, (int) $points);
  if ($uid <= 0 || $pts <= 0) {
    return new WP_Error('invalid_loyalty_debit', 'تعداد امتیاز برای کسر نامعتبر است.', array('status' => 400));
  }

  $clean_type = in_array($args['type'] ?? 'redeem', array('redeem', 'adjust'), true) ? (string) ($args['type'] ?? 'redeem') : 'redeem';
  $source = sanitize_key((string) ($args['source'] ?? 'order')) ?: 'order';
  $order_id = !empty($args['order_id']) ? absint($args['order_id']) : null;
  $discount_toman = max(0, (int) ($args['discount_toman'] ?? 0));
  $clean_idem = trim(sanitize_text_field((string) ($args['idempotency_key'] ?? '')));
  $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';

  zabilo_loyalty_ensure_account($uid);
  $tables = zabilo_loyalty_tables();
  $lock_name = zabilo_loyalty_acquire_lock($uid, 5);
  if ($lock_name === false) {
    return new WP_Error('loyalty_busy', 'تراکنش دیگری روی حساب امتیاز شما در حال انجام است.', array('status' => 429));
  }

  try {
    $wpdb->query('START TRANSACTION');

    if ($clean_idem !== '') {
      $dup_id = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM {$tables['txs']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ));
      if ($dup_id) {
        $wpdb->query('ROLLBACK');
        return new WP_Error('duplicate_loyalty_debit', 'این تراکنش کسر امتیاز قبلاً ثبت شده است.', array('status' => 409));
      }
    }

    $now_mysql = current_time('mysql', true);
    $add_lifetime_spent = $clean_type === 'redeem' ? $pts : 0;

    $updated = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['accounts']} SET
        points_balance = points_balance - %d,
        lifetime_spent = lifetime_spent + %d,
        updated_at = %s
      WHERE user_id = %d AND points_balance >= %d",
      $pts,
      $add_lifetime_spent,
      $now_mysql,
      $uid,
      $pts
    ));

    if ($updated === false || (int) $wpdb->rows_affected !== 1) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('insufficient_loyalty_points', 'موجودی امتیاز شما برای این مقدار کافی نیست.', array('status' => 409));
    }

    $next = max(0, (int) $wpdb->get_var($wpdb->prepare(
      "SELECT points_balance FROM {$tables['accounts']} WHERE user_id = %d LIMIT 1",
      $uid
    )));

    $tx_uid = 'loy_' . wp_generate_password(12, false, false);
    $clean_reason = mb_substr(sanitize_text_field((string) $reason) ?: 'مصرف امتیاز در سفارش', 0, 250);

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['txs']} (tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, idempotency_key, expires_at, expired_flag, created_at)
       VALUES (%s, %d, %s, %d, %d, %d, %s, %s, %s, NULL, %s, NULL, 0, %s)",
      $tx_uid,
      $uid,
      $clean_type,
      -$pts,
      $next,
      $discount_toman,
      $clean_reason,
      $source,
      $order_id ? (string) $order_id : null,
      $clean_idem !== '' ? $clean_idem : null,
      $now_mysql
    ));

    if ($inserted === false) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('loyalty_tx_failed', 'خطا در ثبت تراکنش کسر امتیاز.', array('status' => 500));
    }

    $wpdb->query('COMMIT');
    return $next;
  } finally {
    zabilo_loyalty_release_lock($lock_name);
  }
}

/**
 * Atomically revoke points on refund/cancel/expiry/admin negative adjustment.
 * Clamps balance to >= 0 so ledger remains non-negative while recording exact deducted amount.
 */
function zabilo_loyalty_revoke_points($user_id, $points, $reason, $type = 'revoke', $args = array()) {
  global $wpdb;
  $uid = absint($user_id);
  $requested = max(0, (int) $points);
  if ($uid <= 0 || $requested <= 0) {
    return array('ok' => true, 'revoked' => 0, 'balance' => zabilo_loyalty_get_balance($uid));
  }

  $clean_type = in_array($type, array('revoke', 'expire', 'adjust'), true) ? $type : 'revoke';
  $source = sanitize_key((string) ($args['source'] ?? 'refund')) ?: 'refund';
  $order_id = !empty($args['order_id']) ? absint($args['order_id']) : null;
  $refund_id = !empty($args['refund_id']) ? absint($args['refund_id']) : null;
  $clean_idem = trim(sanitize_text_field((string) ($args['idempotency_key'] ?? '')));
  $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';
  $sub_qualifying_spent = max(0, (int) ($args['qualifying_spent_sub'] ?? 0));
  $sub_qualifying_orders = max(0, (int) ($args['qualifying_orders_sub'] ?? 0));

  zabilo_loyalty_ensure_account($uid);
  $tables = zabilo_loyalty_tables();
  $lock_name = zabilo_loyalty_acquire_lock($uid, 5);
  if ($lock_name === false) {
    return new WP_Error('loyalty_busy', 'سیستم امتیازدهی موقتاً مشغول است.', array('status' => 429));
  }

  try {
    $wpdb->query('START TRANSACTION');

    if ($clean_idem !== '') {
      $dup_id = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM {$tables['txs']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ));
      if ($dup_id) {
        $existing_bal = max(0, (int) $wpdb->get_var($wpdb->prepare(
          "SELECT points_balance FROM {$tables['accounts']} WHERE user_id = %d FOR UPDATE",
          $uid
        )));
        $wpdb->query('COMMIT');
        return array('ok' => true, 'revoked' => 0, 'duplicate' => true, 'balance' => $existing_bal);
      }
    }

    $current_bal = max(0, (int) $wpdb->get_var($wpdb->prepare(
      "SELECT points_balance FROM {$tables['accounts']} WHERE user_id = %d FOR UPDATE",
      $uid
    )));
    $actual_deduct = min($current_bal, $requested);
    $next = max(0, $current_bal - $actual_deduct);
    $now_mysql = current_time('mysql', true);

    $updated = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['accounts']} SET
        points_balance = %d,
        qualifying_spent = GREATEST(0, CAST(qualifying_spent AS SIGNED) - %d),
        qualifying_orders = GREATEST(0, CAST(qualifying_orders AS SIGNED) - %d),
        updated_at = %s
      WHERE user_id = %d",
      $next,
      $sub_qualifying_spent,
      $sub_qualifying_orders,
      $now_mysql,
      $uid
    ));
    if ($updated === false) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('loyalty_revoke_failed', 'خطا در اصلاح حساب امتیاز مشتری.', array('status' => 500));
    }

    $tx_uid = 'loy_' . wp_generate_password(12, false, false);
    $final_reason = sanitize_text_field((string) $reason) ?: 'اصلاح/کسر امتیاز';
    if ($actual_deduct < $requested && $clean_type === 'revoke') {
      $final_reason .= sprintf(' (مقدار محاسبه‌شده %d امتیاز؛ به دلیل موجودی فعلی %d امتیاز کسر شد)', $requested, $actual_deduct);
    }
    $final_reason = mb_substr($final_reason, 0, 250);

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['txs']} (tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, idempotency_key, expires_at, expired_flag, created_at)
       VALUES (%s, %d, %s, %d, %d, 0, %s, %s, %s, %s, %s, NULL, 0, %s)",
      $tx_uid,
      $uid,
      $clean_type,
      -$actual_deduct,
      $next,
      $final_reason,
      $source,
      $order_id ? (string) $order_id : null,
      $refund_id ? (string) $refund_id : null,
      $clean_idem !== '' ? $clean_idem : null,
      $now_mysql
    ));

    if ($inserted === false) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('loyalty_tx_failed', 'خطا در ثبت تراکنش ابطال امتیاز.', array('status' => 500));
    }

    $wpdb->query('COMMIT');
    return array('ok' => true, 'revoked' => $actual_deduct, 'balance' => $next);
  } finally {
    zabilo_loyalty_release_lock($lock_name);
  }
}

/**
 * Expire overdue earned points conservatively: only expire up to current available balance.
 */
function zabilo_loyalty_expire_due_points($limit = 100) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $now_mysql = current_time('mysql', true);
  $safe_limit = max(1, min(200, (int) $limit));

  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT id, user_id, points, order_id FROM {$tables['txs']}
     WHERE type = 'earn' AND expired_flag = 0 AND expires_at IS NOT NULL AND expires_at <= %s AND points > 0
     ORDER BY id ASC LIMIT %d",
    $now_mysql,
    $safe_limit
  ), ARRAY_A);

  $processed = 0;
  foreach ((array) $rows as $row) {
    if (!is_array($row)) continue;
    $tx_id = absint($row['id'] ?? 0);
    $uid = absint($row['user_id'] ?? 0);
    $pts = max(0, (int) ($row['points'] ?? 0));
    $oid = !empty($row['order_id']) ? absint($row['order_id']) : 0;
    if ($tx_id <= 0 || $uid <= 0 || $pts <= 0) continue;

    // Mark batch row first so repeated runs remain safe and idempotent
    $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['txs']} SET expired_flag = 1 WHERE id = %d AND expired_flag = 0",
      $tx_id
    ));
    if ((int) $wpdb->rows_affected !== 1) {
      continue;
    }

    $acct = zabilo_loyalty_get_account($uid);
    // Estimate unspent portion conservatively: min(lot points, current balance)
    $to_expire = min($pts, max(0, (int) $acct['pointsBalance']));
    if ($to_expire > 0) {
      $reason = $oid > 0
        ? sprintf('انقضای مهلت اعتبار امتیاز سفارش #%d', $oid)
        : 'انقضای مهلت اعتبار امتیاز باشگاه مشتریان';
      zabilo_loyalty_revoke_points($uid, $to_expire, $reason, 'expire', array(
        'source'          => 'expiry',
        'order_id'        => $oid,
        'idempotency_key' => 'expire_tx_' . $tx_id,
      ));
    }
    $processed++;
  }
  return $processed;
}

function zabilo_loyalty_get_reports_summary() {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();

  $acct_stats = $wpdb->get_row(
    "SELECT
      COUNT(*) AS total_members,
      SUM(CASE WHEN points_balance > 0 THEN 1 ELSE 0 END) AS active_members,
      COALESCE(SUM(points_balance), 0) AS total_balance,
      COALESCE(SUM(lifetime_earned), 0) AS total_earned,
      COALESCE(SUM(lifetime_spent), 0) AS total_spent,
      COALESCE(SUM(qualifying_spent), 0) AS total_qualifying_spent,
      COALESCE(SUM(qualifying_orders), 0) AS total_qualifying_orders
    FROM {$tables['accounts']}",
    ARRAY_A
  );

  $revoked = (int) $wpdb->get_var(
    "SELECT COALESCE(SUM(ABS(points)), 0) FROM {$tables['txs']} WHERE type = 'revoke'"
  );
  $expired = (int) $wpdb->get_var(
    "SELECT COALESCE(SUM(ABS(points)), 0) FROM {$tables['txs']} WHERE type = 'expire'"
  );
  $discount_total = (int) $wpdb->get_var(
    "SELECT COALESCE(SUM(discount_toman), 0) FROM {$tables['txs']} WHERE type = 'redeem'"
  );

  return array(
    'totalMembers'          => (int) ($acct_stats['total_members'] ?? 0),
    'activeMembers'         => (int) ($acct_stats['active_members'] ?? 0),
    'totalBalance'          => (int) ($acct_stats['total_balance'] ?? 0),
    'totalEarned'           => (int) ($acct_stats['total_earned'] ?? 0),
    'totalSpent'            => (int) ($acct_stats['total_spent'] ?? 0),
    'totalRevoked'          => max(0, $revoked),
    'totalExpired'          => max(0, $expired),
    'totalDiscountToman'    => max(0, $discount_total),
    'totalQualifyingSpent'  => (int) ($acct_stats['total_qualifying_spent'] ?? 0),
    'totalQualifyingOrders' => (int) ($acct_stats['total_qualifying_orders'] ?? 0),
  );
}

function zabilo_loyalty_search_members($query = '', $limit = 40) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $safe_limit = max(1, min(100, (int) $limit));
  $clean_q = trim(sanitize_text_field((string) $query));

  if ($clean_q !== '') {
    $like = '%' . $wpdb->esc_like($clean_q) . '%';
    $user_ids = $wpdb->get_col($wpdb->prepare(
      "SELECT DISTINCT u.ID FROM {$wpdb->users} u
       LEFT JOIN {$wpdb->usermeta} m ON (m.user_id = u.ID AND m.meta_key IN ('billing_phone','first_name','last_name'))
       WHERE u.user_login LIKE %s OR u.display_name LIKE %s OR u.user_email LIKE %s OR m.meta_value LIKE %s
       ORDER BY u.ID DESC LIMIT %d",
      $like,
      $like,
      $like,
      $like,
      $safe_limit
    ));
    if (empty($user_ids)) {
      return array();
    }
    $results = array();
    foreach ($user_ids as $uid_raw) {
      $uid = absint($uid_raw);
      if ($uid <= 0) continue;
      $user = get_userdata($uid);
      if (!($user instanceof WP_User)) continue;
      $acct = zabilo_loyalty_get_account($uid);
      $phone = (string) get_user_meta($uid, 'billing_phone', true);
      $results[] = array_merge($acct, array(
        'displayName' => (string) ($user->display_name ?: $user->user_login),
        'phone'       => $phone,
        'email'       => (string) $user->user_email,
      ));
    }
    return $results;
  }

  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT user_id, points_balance, lifetime_earned, lifetime_spent, qualifying_spent, qualifying_orders, tier_slug, updated_at
     FROM {$tables['accounts']} ORDER BY updated_at DESC LIMIT %d",
    $safe_limit
  ), ARRAY_A);

  $results = array();
  foreach ((array) $rows as $row) {
    if (!is_array($row)) continue;
    $uid = absint($row['user_id'] ?? 0);
    if ($uid <= 0) continue;
    $user = get_userdata($uid);
    $phone = (string) get_user_meta($uid, 'billing_phone', true);
    $results[] = array(
      'userId'           => $uid,
      'displayName'      => ($user instanceof WP_User) ? (string) ($user->display_name ?: $user->user_login) : ('کاربر #' . $uid),
      'phone'            => $phone,
      'email'            => ($user instanceof WP_User) ? (string) $user->user_email : '',
      'pointsBalance'    => max(0, (int) ($row['points_balance'] ?? 0)),
      'lifetimeEarned'   => max(0, (int) ($row['lifetime_earned'] ?? 0)),
      'lifetimeSpent'    => max(0, (int) ($row['lifetime_spent'] ?? 0)),
      'qualifyingSpent'  => max(0, (int) ($row['qualifying_spent'] ?? 0)),
      'qualifyingOrders' => max(0, (int) ($row['qualifying_orders'] ?? 0)),
      'tierSlug'         => (string) ($row['tier_slug'] ?? 'member'),
    );
  }
  return $results;
}

function zabilo_loyalty_get_recent_transactions($limit = 60, $type_filter = '') {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $safe_limit = max(1, min(200, (int) $limit));
  $clean_type = sanitize_key((string) $type_filter);
  $allowed = array('earn', 'redeem', 'revoke', 'restore', 'expire', 'adjust');

  if ($clean_type !== '' && in_array($clean_type, $allowed, true)) {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, expires_at, created_at
       FROM {$tables['txs']} WHERE type = %s ORDER BY id DESC LIMIT %d",
      $clean_type,
      $safe_limit
    ), ARRAY_A);
  } else {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, expires_at, created_at
       FROM {$tables['txs']} ORDER BY id DESC LIMIT %d",
      $safe_limit
    ), ARRAY_A);
  }

  $out = array();
  foreach ((array) $rows as $row) {
    if (!is_array($row)) continue;
    $formatted = zabilo_loyalty_format_tx_row($row);
    $uid = $formatted['userId'];
    $u = $uid > 0 ? get_userdata($uid) : null;
    $formatted['customerName'] = ($u instanceof WP_User) ? (string) ($u->display_name ?: $u->user_login) : ('کاربر #' . $uid);
    $formatted['phone'] = $uid > 0 ? (string) get_user_meta($uid, 'billing_phone', true) : '';
    $out[] = $formatted;
  }
  return $out;
}
