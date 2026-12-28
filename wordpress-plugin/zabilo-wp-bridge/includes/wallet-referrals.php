<?php
/**
 * Zabilo Atomic Wallet Ledger, SQL Locking & Referral Rewards Module
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_wallet_tables() {
  global $wpdb;
  return array(
    'wallets' => $wpdb->prefix . 'zabilo_wallets',
    'txs'     => $wpdb->prefix . 'zabilo_wallet_transactions',
  );
}

function zabilo_ensure_wallet_tables($force = false) {
  static $verified = false;
  if ($verified && !$force) {
    return;
  }
  $installed = (string) get_option(ZABILO_WALLET_DB_VERSION_OPTION, '');
  if (!$force && $installed === ZABILO_WALLET_DB_VERSION) {
    $verified = true;
    return;
  }

  global $wpdb;
  $tables = zabilo_wallet_tables();
  $charset_collate = $wpdb->get_charset_collate();

  if (!function_exists('dbDelta')) {
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
  }

  $sql_wallets = "CREATE TABLE {$tables['wallets']} (
    user_id BIGINT(20) UNSIGNED NOT NULL,
    balance BIGINT(20) NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (user_id)
  ) {$charset_collate};";

  $sql_txs = "CREATE TABLE {$tables['txs']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    tx_uid VARCHAR(64) NOT NULL,
    user_id BIGINT(20) UNSIGNED NOT NULL,
    type VARCHAR(16) NOT NULL,
    amount BIGINT(20) UNSIGNED NOT NULL,
    balance_after BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    reason VARCHAR(255) NOT NULL,
    source VARCHAR(32) NOT NULL DEFAULT 'admin',
    order_id BIGINT(20) UNSIGNED NULL,
    idempotency_key VARCHAR(96) NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_tx_uid (tx_uid),
    UNIQUE KEY idx_idempotency (user_id, idempotency_key),
    KEY idx_user_created (user_id, id)
  ) {$charset_collate};";

  dbDelta($sql_wallets);
  dbDelta($sql_txs);
  update_option(ZABILO_WALLET_DB_VERSION_OPTION, ZABILO_WALLET_DB_VERSION, true);
  $verified = true;
}

function zabilo_acquire_wallet_lock($user_id, $timeout_sec = 5) {
  global $wpdb;
  $uid = absint($user_id);
  $lock_name = 'zabilo_wallet_' . $uid;
  $acquired = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, %d)', $lock_name, max(1, (int) $timeout_sec)));
  return (string) $acquired === '1' ? $lock_name : false;
}

function zabilo_release_wallet_lock($lock_name) {
  if (!$lock_name) {
    return;
  }
  global $wpdb;
  $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
}

function zabilo_maybe_migrate_user_wallet($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return;
  }
  zabilo_ensure_wallet_tables();
  $tables = zabilo_wallet_tables();

  $exists = $wpdb->get_var($wpdb->prepare("SELECT user_id FROM {$tables['wallets']} WHERE user_id = %d LIMIT 1", $uid));
  if ($exists) {
    return;
  }

  $lock_name = zabilo_acquire_wallet_lock($uid, 5);
  try {
    $exists_locked = $wpdb->get_var($wpdb->prepare("SELECT user_id FROM {$tables['wallets']} WHERE user_id = %d LIMIT 1", $uid));
    if ($exists_locked) {
      return;
    }

    $legacy_balance = max(0, (int) get_user_meta($uid, '_zabilo_wallet_balance', true));
    $legacy_txs = get_user_meta($uid, '_zabilo_wallet_transactions', true);
    $now_mysql = current_time('mysql', true);

    $wpdb->query($wpdb->prepare(
      "INSERT IGNORE INTO {$tables['wallets']} (user_id, balance, updated_at) VALUES (%d, %d, %s)",
      $uid,
      $legacy_balance,
      $now_mysql
    ));

    if (is_array($legacy_txs) && !empty($legacy_txs)) {
      $ordered = array_reverse($legacy_txs);
      foreach ($ordered as $entry) {
        if (!is_array($entry)) continue;
        $amt = max(0, (int) ($entry['amount'] ?? 0));
        if ($amt <= 0) continue;
        $tx_uid = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($entry['id'] ?? ''));
        if ($tx_uid === '') {
          $tx_uid = 'tx_mig_' . wp_generate_password(12, false, false);
        }
        $type = ($entry['type'] ?? '') === 'debit' ? 'debit' : 'credit';
        $source = sanitize_key((string) ($entry['source'] ?? 'admin')) ?: 'admin';
        $reason = mb_substr(sanitize_text_field((string) ($entry['reason'] ?? 'تراکنش کیف پول')), 0, 250);
        $order_id = !empty($entry['orderId']) ? absint($entry['orderId']) : null;
        $ts = !empty($entry['createdAt']) ? strtotime((string) $entry['createdAt']) : false;
        $created_mysql = $ts ? gmdate('Y-m-d H:i:s', $ts) : $now_mysql;

        $wpdb->query($wpdb->prepare(
          "INSERT IGNORE INTO {$tables['txs']} (tx_uid, user_id, type, amount, balance_after, reason, source, order_id, idempotency_key, created_at) VALUES (%s, %d, %s, %d, %d, %s, %s, %s, NULL, %s)",
          $tx_uid,
          $uid,
          $type,
          $amt,
          $legacy_balance,
          $reason,
          $source,
          $order_id ? (string) $order_id : null,
          $created_mysql
        ));
      }
    }

    update_user_meta($uid, '_zabilo_wallet_migrated', '1');
  } finally {
    zabilo_release_wallet_lock($lock_name);
  }
}

function zabilo_get_user_wallet_balance($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return 0;
  zabilo_maybe_migrate_user_wallet($uid);
  $tables = zabilo_wallet_tables();
  $bal = $wpdb->get_var($wpdb->prepare("SELECT balance FROM {$tables['wallets']} WHERE user_id = %d LIMIT 1", $uid));
  return $bal !== null ? max(0, (int) $bal) : 0;
}

function zabilo_get_user_wallet_transactions($user_id, $limit = 500, $offset = 0) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return array();
  zabilo_maybe_migrate_user_wallet($uid);
  $tables = zabilo_wallet_tables();
  $safe_limit = max(1, min(2000, (int) $limit));
  $safe_offset = max(0, (int) $offset);

  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT tx_uid, type, amount, balance_after, reason, source, order_id, created_at FROM {$tables['txs']} WHERE user_id = %d ORDER BY id DESC LIMIT %d OFFSET %d",
    $uid,
    $safe_limit,
    $safe_offset
  ), ARRAY_A);

  if (!is_array($rows)) {
    return array();
  }

  $out = array();
  foreach ($rows as $row) {
    $ts = !empty($row['created_at']) ? strtotime((string) $row['created_at'] . ' UTC') : false;
    $out[] = array(
      'id'           => (string) $row['tx_uid'],
      'type'         => ($row['type'] ?? '') === 'debit' ? 'debit' : 'credit',
      'amount'       => max(0, (int) ($row['amount'] ?? 0)),
      'balanceAfter' => max(0, (int) ($row['balance_after'] ?? 0)),
      'reason'       => (string) ($row['reason'] ?? ''),
      'source'       => (string) ($row['source'] ?? 'admin'),
      'orderId'      => !empty($row['order_id']) ? (int) $row['order_id'] : null,
      'createdAt'    => $ts ? gmdate('c', $ts) : gmdate('c'),
    );
  }
  return $out;
}

function zabilo_credit_user_wallet($user_id, $amount, $reason, $source = 'admin', $order_id = 0, $idempotency_key = '') {
  global $wpdb;
  $uid = absint($user_id);
  $amt = max(0, (int) round($amount));
  if ($uid <= 0 || $amt <= 0) {
    return zabilo_get_user_wallet_balance($uid);
  }

  zabilo_maybe_migrate_user_wallet($uid);
  $tables = zabilo_wallet_tables();
  $lock_name = zabilo_acquire_wallet_lock($uid, 5);
  if ($lock_name === false) {
    return new WP_Error('wallet_busy', 'سیستم کیف پول موقتاً مشغول است. لطفاً دوباره تلاش کنید.', array('status' => 429));
  }

  try {
    $wpdb->query('START TRANSACTION');

    $clean_idem = trim(sanitize_text_field((string) $idempotency_key));
    $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';
    if ($clean_idem !== '') {
      $dup_id = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM {$tables['txs']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ));
      if ($dup_id) {
        $existing_bal = max(0, (int) $wpdb->get_var($wpdb->prepare(
          "SELECT balance FROM {$tables['wallets']} WHERE user_id = %d FOR UPDATE",
          $uid
        )));
        $wpdb->query('COMMIT');
        return $existing_bal;
      }
    }

    $now_mysql = current_time('mysql', true);
    $updated = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['wallets']} SET balance = balance + %d, updated_at = %s WHERE user_id = %d",
      $amt,
      $now_mysql,
      $uid
    ));
    if ($updated === false || (int) $wpdb->rows_affected !== 1) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('wallet_credit_failed', 'خطا در به‌روزرسانی موجودی کیف پول.', array('status' => 500));
    }

    $next = max(0, (int) $wpdb->get_var($wpdb->prepare(
      "SELECT balance FROM {$tables['wallets']} WHERE user_id = %d LIMIT 1",
      $uid
    )));

    $tx_uid = 'tx_' . wp_generate_password(12, false, false);
    $clean_reason = mb_substr(sanitize_text_field((string) $reason) ?: 'افزایش موجودی کیف پول', 0, 250);
    $clean_source = sanitize_key((string) $source) ?: 'admin';
    $clean_order_id = $order_id > 0 ? absint($order_id) : null;

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['txs']} (tx_uid, user_id, type, amount, balance_after, reason, source, order_id, idempotency_key, created_at) VALUES (%s, %d, 'credit', %d, %d, %s, %s, %s, %s, %s)",
      $tx_uid,
      $uid,
      $amt,
      $next,
      $clean_reason,
      $clean_source,
      $clean_order_id ? (string) $clean_order_id : null,
      $clean_idem !== '' ? $clean_idem : null,
      $now_mysql
    ));

    if ($inserted === false) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('wallet_tx_failed', 'خطا در ثبت سند تراکنش کیف پول.', array('status' => 500));
    }

    $wpdb->query('COMMIT');
    update_user_meta($uid, '_zabilo_wallet_balance', $next);
    return $next;
  } finally {
    zabilo_release_wallet_lock($lock_name);
  }
}

function zabilo_debit_user_wallet($user_id, $amount, $reason, $order_id = 0, $idempotency_key = '') {
  global $wpdb;
  $uid = absint($user_id);
  $amt = max(0, (int) round($amount));
  if ($uid <= 0 || $amt <= 0) {
    return new WP_Error('invalid_wallet_debit', 'مبلغ کسر از کیف پول نامعتبر است.');
  }

  zabilo_maybe_migrate_user_wallet($uid);
  $tables = zabilo_wallet_tables();
  $lock_name = zabilo_acquire_wallet_lock($uid, 5);
  if ($lock_name === false) {
    return new WP_Error('wallet_busy', 'تراکنش دیگری روی کیف پول شما در حال انجام است. لطفاً چند لحظه صبر کنید.', array('status' => 429));
  }

  try {
    $wpdb->query('START TRANSACTION');

    $clean_idem = trim(sanitize_text_field((string) $idempotency_key));
    $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';
    if ($clean_idem !== '') {
      $dup_id = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM {$tables['txs']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ));
      if ($dup_id) {
        $wpdb->query('ROLLBACK');
        return new WP_Error('duplicate_wallet_debit', 'این تراکنش کسر کیف پول قبلاً ثبت شده است.', array('status' => 409));
      }
    }

    $now_mysql = current_time('mysql', true);
    $updated = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['wallets']} SET balance = balance - %d, updated_at = %s WHERE user_id = %d AND balance >= %d",
      $amt,
      $now_mysql,
      $uid,
      $amt
    ));

    if ($updated === false || (int) $wpdb->rows_affected !== 1) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('insufficient_wallet', 'موجودی کیف پول شما برای پرداخت این مبلغ کافی نیست.', array('status' => 409));
    }

    $next = max(0, (int) $wpdb->get_var($wpdb->prepare(
      "SELECT balance FROM {$tables['wallets']} WHERE user_id = %d LIMIT 1",
      $uid
    )));

    $tx_uid = 'tx_' . wp_generate_password(12, false, false);
    $clean_reason = mb_substr(sanitize_text_field((string) $reason) ?: 'خرید از فروشگاه با کیف پول', 0, 250);
    $clean_order_id = $order_id > 0 ? absint($order_id) : null;

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['txs']} (tx_uid, user_id, type, amount, balance_after, reason, source, order_id, idempotency_key, created_at) VALUES (%s, %d, 'debit', %d, %d, %s, 'order', %s, %s, %s)",
      $tx_uid,
      $uid,
      $amt,
      $next,
      $clean_reason,
      $clean_order_id ? (string) $clean_order_id : null,
      $clean_idem !== '' ? $clean_idem : null,
      $now_mysql
    ));

    if ($inserted === false) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('wallet_tx_failed', 'خطا در ثبت سند کسر کیف پول.', array('status' => 500));
    }

    $wpdb->query('COMMIT');
    update_user_meta($uid, '_zabilo_wallet_balance', $next);
    return $next;
  } finally {
    zabilo_release_wallet_lock($lock_name);
  }
}

function zabilo_get_referrals() {
  $raw = get_option(ZABILO_REFERRALS_OPTION, array());
  return is_array($raw) ? array_values($raw) : array();
}

function zabilo_count_customer_qualifying_orders($phone, $user_id = 0) {
  if (!function_exists('wc_get_orders')) {
    return 0;
  }
  $normalized = zabilo_normalize_iran_phone($phone);
  $ids = array();
  $bad_statuses = array('wc-pending', 'pending', 'wc-cancelled', 'cancelled', 'wc-refunded', 'refunded', 'wc-failed', 'failed', 'trash', 'auto-draft');

  if ($user_id > 0) {
    $by_cust = wc_get_orders(array(
      'limit'       => 10,
      'customer_id' => (int) $user_id,
      'return'      => 'objects',
    ));
    foreach ((array) $by_cust as $o) {
      if ($o instanceof WC_Order && !in_array($o->get_status(), $bad_statuses, true)) {
        $ids[(int) $o->get_id()] = true;
      }
    }
  }

  if (preg_match('/^09\d{9}$/', $normalized)) {
    $variants = array($normalized, '+98' . substr($normalized, 1), substr($normalized, 1));
    foreach ($variants as $v) {
      $by_phone = wc_get_orders(array(
        'limit'         => 10,
        'billing_phone' => $v,
        'return'        => 'objects',
      ));
      foreach ((array) $by_phone as $o) {
        if ($o instanceof WC_Order && !in_array($o->get_status(), $bad_statuses, true)) {
          $ids[(int) $o->get_id()] = true;
        }
      }
    }
  }
  return count($ids);
}

function zabilo_mark_referral_registered($phone) {
  $normalized = zabilo_normalize_iran_phone($phone);
  if (!preg_match('/^09\d{9}$/', $normalized)) {
    return;
  }
  $list = zabilo_get_referrals();
  $changed = false;
  foreach ($list as $idx => $entry) {
    if (!is_array($entry)) continue;
    $fp = zabilo_normalize_iran_phone((string) ($entry['friendPhone'] ?? ''));
    if ($fp === $normalized && ($entry['status'] ?? '') === 'invited') {
      $list[$idx]['status'] = 'registered';
      $list[$idx]['updatedAt'] = gmdate('c');
      $changed = true;
    }
  }
  if ($changed) {
    update_option(ZABILO_REFERRALS_OPTION, $list);
  }
}

function zabilo_maybe_reward_referral_on_first_order($order_or_id) {
  $order = $order_or_id instanceof WC_Order ? $order_or_id : (function_exists('wc_get_order') ? wc_get_order($order_or_id) : null);
  if (!($order instanceof WC_Order)) {
    return;
  }
  if ($order->get_meta('_zabilo_referral_processed') === '1') {
    return;
  }
  $status = (string) $order->get_status();
  if (in_array($status, array('cancelled', 'refunded', 'failed', 'trash', 'pending'), true)) {
    return;
  }

  $customer_id = (int) $order->get_customer_id();
  $phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
  if ($phone === '' && $customer_id > 0) {
    $phone = zabilo_normalize_iran_phone((string) get_user_meta($customer_id, 'billing_phone', true));
  }
  if (!preg_match('/^09\d{9}$/', $phone)) {
    return;
  }

  $list = zabilo_get_referrals();
  $match_idx = -1;
  foreach ($list as $idx => $entry) {
    if (!is_array($entry)) continue;
    $fp = zabilo_normalize_iran_phone((string) ($entry['friendPhone'] ?? ''));
    if ($fp === $phone && ($entry['status'] ?? '') !== 'rewarded') {
      $match_idx = $idx;
      break;
    }
  }
  if ($match_idx === -1) {
    return;
  }

  $qualifying_count = zabilo_count_customer_qualifying_orders($phone, $customer_id);
  if ($qualifying_count > 1) {
    // Customer already had earlier orders before this one; mark processed without rewarding
    $order->update_meta_data('_zabilo_referral_processed', '1');
    $order->save();
    return;
  }

  $ref = $list[$match_idx];
  $referrer_uid = absint($ref['referrerUserId'] ?? 0);
  if ($referrer_uid <= 0 && !empty($ref['referrerPhone'])) {
    $u = zabilo_find_user_by_phone((string) $ref['referrerPhone']);
    if ($u instanceof WP_User) {
      $referrer_uid = (int) $u->ID;
    }
  }
  if ($referrer_uid <= 0 || $referrer_uid === $customer_id) {
    return;
  }

  $wallet_cfg = zabilo_get_wallet_referral_settings();
  $reward = max(0, (int) $wallet_cfg['reward_amount']);

  $order->update_meta_data('_zabilo_referral_processed', '1');
  $order->save();

  $list[$match_idx]['status'] = 'rewarded';
  $list[$match_idx]['rewardAmount'] = $reward;
  $list[$match_idx]['firstOrderId'] = (int) $order->get_id();
  $list[$match_idx]['updatedAt'] = gmdate('c');
  update_option(ZABILO_REFERRALS_OPTION, $list);

  if ($reward > 0) {
    zabilo_credit_user_wallet(
      $referrer_uid,
      $reward,
      'پاداش اولین خرید دوست دعوت‌شده (' . $phone . ')',
      'referral',
      (int) $order->get_id()
    );
  }
  do_action('zabilo_referral_rewarded', $referrer_uid, (int) $order->get_id(), $phone);
}

add_action('woocommerce_order_status_processing', 'zabilo_maybe_reward_referral_on_first_order', 10, 1);
add_action('woocommerce_order_status_out-for-delivery', 'zabilo_maybe_reward_referral_on_first_order', 10, 1);
add_action('woocommerce_order_status_completed', 'zabilo_maybe_reward_referral_on_first_order', 10, 1);

function zabilo_build_cashback_config($wallet_cfg = null) {
  $cfg = is_array($wallet_cfg) ? $wallet_cfg : zabilo_get_wallet_referral_settings();
  $pct = max(0, min(50, (float) ($cfg['cashback_percent'] ?? 0)));
  $enabled = !empty($cfg['cashback_enabled']) && $pct > 0;
  return array(
    'enabled'        => $enabled,
    'percent'        => round($pct, 2),
    'minOrderAmount' => max(0, (int) ($cfg['cashback_min_order_amount'] ?? 0)),
    'maxPerOrder'    => max(0, (int) ($cfg['cashback_max_per_order'] ?? 0)),
    'expiryDays'     => max(1, min(365, (int) ($cfg['cashback_expiry_days'] ?? 14))),
  );
}

function zabilo_calculate_order_cashback($subtotal_toman, $wallet_cfg = null) {
  $cb = zabilo_build_cashback_config($wallet_cfg);
  $safe_subtotal = max(0, (int) round((float) $subtotal_toman));
  if (!$cb['enabled'] || $safe_subtotal <= 0 || $safe_subtotal < $cb['minOrderAmount']) {
    return array(
      'enabled'    => $cb['enabled'],
      'eligible'   => false,
      'amount'     => 0,
      'percent'    => $cb['percent'],
      'expiryDays' => $cb['expiryDays'],
    );
  }
  $raw_reward = (int) round(($safe_subtotal * $cb['percent']) / 100);
  $amount = $cb['maxPerOrder'] > 0 ? min($cb['maxPerOrder'], $raw_reward) : $raw_reward;
  return array(
    'enabled'    => true,
    'eligible'   => $amount > 0,
    'amount'     => max(0, $amount),
    'percent'    => $cb['percent'],
    'expiryDays' => $cb['expiryDays'],
  );
}

function zabilo_maybe_credit_cashback_on_completed_order($order_or_id) {
  $order = $order_or_id instanceof WC_Order ? $order_or_id : (function_exists('wc_get_order') ? wc_get_order($order_or_id) : null);
  if (!($order instanceof WC_Order)) {
    return;
  }
  if ($order->get_meta('_zabilo_cashback_credited') === '1') {
    return;
  }
  if ((string) $order->get_status() !== 'completed') {
    return;
  }

  $amount = max(0, (int) $order->get_meta('_zabilo_cashback_amount'));
  if ($amount <= 0) {
    return;
  }

  $user_id = (int) $order->get_customer_id();
  if ($user_id <= 0) {
    $phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
    if ($phone !== '' && preg_match('/^09\d{9}$/', $phone)) {
      $u = zabilo_find_user_by_phone($phone);
      if ($u instanceof WP_User) {
        $user_id = (int) $u->ID;
      }
    }
  }
  if ($user_id <= 0) {
    return;
  }

  $order_id = (int) $order->get_id();
  $idem_key = 'cashback_order_' . $order_id;
  $expiry_days = max(1, min(365, (int) ($order->get_meta('_zabilo_cashback_expiry_days') ?: 14)));

  $credit_res = zabilo_credit_user_wallet(
    $user_id,
    $amount,
    'کش‌بک پاداش خرید سفارش #' . $order->get_order_number(),
    'cashback',
    $order_id,
    $idem_key
  );

  if (is_wp_error($credit_res)) {
    return;
  }

  $order->update_meta_data('_zabilo_cashback_credited', '1');
  $order->update_meta_data('_zabilo_cashback_credited_at', gmdate('c'));
  $order->update_meta_data('_zabilo_cashback_expires_at', gmdate('c', time() + ($expiry_days * DAY_IN_SECONDS)));
  $order->add_order_note(sprintf('کش‌بک سفارش به مبلغ %s تومان به کیف پول مشتری واریز شد.', number_format($amount)));
  $order->save();
}

add_action('woocommerce_order_status_completed', 'zabilo_maybe_credit_cashback_on_completed_order', 12, 1);
