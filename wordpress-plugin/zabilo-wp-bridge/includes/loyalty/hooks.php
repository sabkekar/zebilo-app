<?php
/**
 * Zabilo Loyalty Club — WooCommerce Order Lifecycle Hooks (Phase 1 Hardened + Phase 2 Gamification)
 *
 * Phase 1 Audit Fixes Included:
 * 1. Per-order advisory lock (GET_LOCK) + fresh wc_get_order() reload prevents concurrent partial-refund races.
 * 2. Wallet-paid partial refund denominator uses _zabilo_loyalty_eligible_amount (or total + wallet_used), never 0.
 * 3. Tracks _zabilo_loyalty_processed_refund_ids JSON array to guarantee each refund ID is processed once.
 * 4. Snapshots _zabilo_loyalty_rule_snapshot & component points so rule changes never alter historical orders.
 * 5. Restores redeemed points on order trash (woocommerce_before_trash_order / wp_trash_post) in addition to cancel/fail/refund.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_resolve_order_user_id(WC_Order $order) {
  $uid = (int) $order->get_customer_id();
  if ($uid > 0) {
    return $uid;
  }
  $phone = function_exists('zabilo_normalize_iran_phone')
    ? zabilo_normalize_iran_phone((string) $order->get_billing_phone())
    : '';
  if ($phone !== '' && preg_match('/^09\d{9}$/', $phone) && function_exists('zabilo_find_user_by_phone')) {
    $u = zabilo_find_user_by_phone($phone);
    if ($u instanceof WP_User) {
      return (int) $u->ID;
    }
  }
  return 0;
}

/**
 * Compute reliable denominator for partial refund ratio (safe for 100% wallet-paid orders).
 */
function zabilo_loyalty_get_order_refund_denominator(WC_Order $order) {
  $snap_eligible = (float) $order->get_meta('_zabilo_loyalty_eligible_amount');
  if ($snap_eligible > 0.0) {
    return $snap_eligible;
  }
  $total = max(0.0, (float) $order->get_total());
  $wallet_used = max(0.0, (float) $order->get_meta('_zabilo_wallet_used'));
  $loyalty_discount = max(0.0, (float) $order->get_meta('_zabilo_loyalty_redeemed_discount'));
  $combined = $total + $wallet_used + $loyalty_discount;
  if ($combined > 0.0) {
    return $combined;
  }
  return max(1.0, (float) $order->get_subtotal());
}

/**
 * Restore any redeemed points on an order (cancelled, failed, trashed, or fully refunded).
 * Strictly idempotent via advisory lock + _zabilo_loyalty_redeemed_restored meta + ledger idempotency_key.
 */
function zabilo_loyalty_restore_redeemed_points(WC_Order $order, $reason_suffix = '') {
  $oid = (int) $order->get_id();
  if ($oid <= 0) {
    return false;
  }
  $fresh = function_exists('wc_get_order') ? wc_get_order($oid) : $order;
  if (!($fresh instanceof WC_Order)) {
    return false;
  }
  $redeemed = max(0, (int) $fresh->get_meta('_zabilo_loyalty_redeemed_points'));
  if ($redeemed <= 0 || $fresh->get_meta('_zabilo_loyalty_redeemed_restored') === '1') {
    return false;
  }
  $uid = zabilo_loyalty_resolve_order_user_id($fresh);
  if ($uid <= 0) {
    return false;
  }
  $reason = 'بازگشت امتیاز مصرف‌شده سفارش #' . $fresh->get_order_number();
  if ($reason_suffix !== '') {
    $reason .= ' (' . $reason_suffix . ')';
  }
  $res = zabilo_loyalty_credit_points($uid, $redeemed, $reason, 'restore', array(
    'source'          => 'refund',
    'order_id'        => $oid,
    'idempotency_key' => 'loyalty_restore_order_' . $oid,
  ));
  if (is_wp_error($res)) {
    return $res;
  }
  $fresh->update_meta_data('_zabilo_loyalty_redeemed_restored', '1');
  $fresh->add_order_note(sprintf('تعداد %s امتیاز مصرف‌شده به حساب باشگاه مشتریان بازگردانده شد.', number_format($redeemed)));
  $fresh->save();
  return true;
}

/**
 * Award base + tier bonus + campaign bonus points strictly when WooCommerce order becomes COMPLETED.
 * Snapshots applied rules so future config changes never alter historical orders.
 */
function zabilo_loyalty_award_on_completed($order_or_id) {
  $order_init = $order_or_id instanceof WC_Order ? $order_or_id : (function_exists('wc_get_order') ? wc_get_order($order_or_id) : null);
  if (!($order_init instanceof WC_Order)) {
    return;
  }
  $oid = (int) $order_init->get_id();
  if ($oid <= 0) {
    return;
  }

  $ord_lock = zabilo_loyalty_acquire_named_lock('ord_' . $oid, 5);
  if ($ord_lock === false) {
    return;
  }

  try {
    $order = function_exists('wc_get_order') ? wc_get_order($oid) : $order_init;
    if (!($order instanceof WC_Order) || (string) $order->get_status() !== 'completed') {
      return;
    }
    if ($order->get_meta('_zabilo_loyalty_earn_processed') === '1') {
      return;
    }

    $settings = zabilo_get_loyalty_settings();
    if (empty($settings['enabled'])) {
      return;
    }

    $uid = zabilo_loyalty_resolve_order_user_id($order);
    if ($uid <= 0) {
      return;
    }

    $account_before = zabilo_loyalty_get_account($uid);
    $prev_last_order_at = $account_before['lastOrderAt'] ?? null;
    $eligible_amount = zabilo_loyalty_calculate_wc_order_eligible_amount($order, $settings);
    $base_points = zabilo_loyalty_calculate_earn_points($eligible_amount, $settings);

    // Tier bonus evaluation
    $tier_bonus = 0;
    $tier_slug = (string) ($account_before['tierSlug'] ?? 'bronze');
    $tier_row = null;
    if (!empty($settings['tiers_enabled']) && function_exists('zabilo_loyalty_get_tier_by_slug')) {
      $tier_row = zabilo_loyalty_get_tier_by_slug($tier_slug);
      if ($tier_row && function_exists('zabilo_loyalty_get_tier_earn_bonus')) {
        $tier_bonus = zabilo_loyalty_get_tier_earn_bonus($base_points, $tier_row, $eligible_amount);
      }
    }

    // Campaign bonus evaluation
    $camp_result = array('bonusPoints' => 0, 'appliedCampaigns' => array(), 'campaignIds' => array());
    if (!empty($settings['campaigns_enabled']) && function_exists('zabilo_loyalty_evaluate_order_campaigns')) {
      $camp_result = zabilo_loyalty_evaluate_order_campaigns($order, $base_points, $eligible_amount, $tier_slug, $prev_last_order_at, $settings);
    }
    $campaign_bonus = max(0, (int) ($camp_result['bonusPoints'] ?? 0));
    $applied_campaign_ids = (array) ($camp_result['campaignIds'] ?? array());
    $total_earned = $base_points + $tier_bonus + $campaign_bonus;
    $expiry_days = (int) ($settings['points_expiry_days'] ?? 0);

    // Update qualifying metrics & last_order_at even when base points == 0
    if ($base_points > 0) {
      $res = zabilo_loyalty_credit_points(
        $uid,
        $base_points,
        'امتیاز خرید تکمیل‌شده سفارش #' . $order->get_order_number(),
        'earn',
        array(
          'source'            => 'order',
          'order_id'          => $oid,
          'idempotency_key'   => 'earn_order_' . $oid,
          'expiry_days'       => $expiry_days,
          'qualifying_spent'  => $eligible_amount,
          'qualifying_orders' => 1,
          'touch_last_order'  => true,
        )
      );
      if (is_wp_error($res)) {
        return;
      }
    } else {
      global $wpdb;
      zabilo_loyalty_ensure_account($uid);
      $tables = zabilo_loyalty_tables();
      $now_mysql = current_time('mysql', true);
      $wpdb->query($wpdb->prepare(
        "UPDATE {$tables['accounts']} SET
          qualifying_spent = qualifying_spent + %d,
          qualifying_orders = qualifying_orders + 1,
          tier_period_spent = tier_period_spent + %d,
          tier_period_orders = tier_period_orders + 1,
          last_order_at = %s,
          updated_at = %s
        WHERE user_id = %d",
        $eligible_amount,
        $eligible_amount,
        $now_mysql,
        $now_mysql,
        $uid
      ));
    }

    // Credit tier bonus separately for transparent ledger history
    $credited_tier_bonus = 0;
    if ($tier_bonus > 0) {
      $tier_name = $tier_row ? (string) $tier_row['name'] : $tier_slug;
      $t_res = zabilo_loyalty_credit_points(
        $uid,
        $tier_bonus,
        sprintf('امتیاز ویژه سطح %s برای سفارش #%s', $tier_name, $order->get_order_number()),
        'tier_bonus',
        array(
          'source'          => 'tier',
          'order_id'        => $oid,
          'reference_type'  => 'tier',
          'reference_id'    => $tier_row ? (int) $tier_row['id'] : null,
          'idempotency_key' => 'tier_bonus_order_' . $oid,
          'expiry_days'     => $expiry_days,
        )
      );
      if (!is_wp_error($t_res)) {
        $credited_tier_bonus = $tier_bonus;
      }
    }
    $tier_bonus = $credited_tier_bonus;

    // Credit campaign bonus separately for transparent ledger & accurate reporting
    $credited_campaign_bonus = 0;
    if ($campaign_bonus > 0) {
      $camp_names = array();
      foreach ((array) ($camp_result['appliedCampaigns'] ?? array()) as $ac) {
        if (!empty($ac['name'])) {
          $camp_names[] = (string) $ac['name'];
        }
      }
      $camp_label = !empty($camp_names) ? implode('، ', $camp_names) : 'کمپین تشویقی';
      $c_res = zabilo_loyalty_credit_points(
        $uid,
        $campaign_bonus,
        sprintf('امتیاز کمپین (%s) سفارش #%s', $camp_label, $order->get_order_number()),
        'campaign',
        array(
          'source'          => 'campaign',
          'order_id'        => $oid,
          'reference_type'  => 'campaign',
          'reference_id'    => !empty($applied_campaign_ids) ? (int) $applied_campaign_ids[0] : null,
          'idempotency_key' => 'campaign_bonus_order_' . $oid,
          'expiry_days'     => $expiry_days,
          'meta'            => array('campaignIds' => $applied_campaign_ids),
        )
      );
      if (!is_wp_error($c_res)) {
        $credited_campaign_bonus = $campaign_bonus;
        if (function_exists('zabilo_loyalty_increment_campaign_usage')) {
          zabilo_loyalty_increment_campaign_usage($applied_campaign_ids);
        }
      }
    }
    $campaign_bonus = $credited_campaign_bonus;
    $total_earned = $base_points + $tier_bonus + $campaign_bonus;

    // Save rule snapshot so future rule changes never affect this historical order
    $snapshot = array(
      'earnAmountStepToman' => (int) ($settings['earn_amount_step_toman'] ?? 0),
      'earnPointsPerStep'   => (int) ($settings['earn_points_per_step'] ?? 0),
      'pointsExpiryDays'    => $expiry_days,
      'tierSlug'            => $tier_slug,
      'tierEarnBonusPct'    => $tier_row ? (float) ($tier_row['earnBonusPercent'] ?? 0) : 0.0,
      'campaignIds'         => $applied_campaign_ids,
      'stackingMode'        => (string) ($settings['campaign_stacking_mode'] ?? 'best_only'),
      'processedAt'         => gmdate('c'),
    );

    $order->update_meta_data('_zabilo_loyalty_earn_processed', '1');
    $order->update_meta_data('_zabilo_loyalty_base_points', (string) $base_points);
    $order->update_meta_data('_zabilo_loyalty_tier_bonus_points', (string) $tier_bonus);
    $order->update_meta_data('_zabilo_loyalty_campaign_bonus_points', (string) $campaign_bonus);
    $order->update_meta_data('_zabilo_loyalty_earned_points', (string) $total_earned);
    $order->update_meta_data('_zabilo_loyalty_eligible_amount', (string) $eligible_amount);
    $order->update_meta_data('_zabilo_loyalty_revoked_points', '0');
    $order->update_meta_data('_zabilo_loyalty_revoked_spent', '0');
    $order->update_meta_data('_zabilo_loyalty_processed_refund_ids', wp_json_encode(array()));
    $order->update_meta_data('_zabilo_loyalty_applied_campaigns', wp_json_encode($applied_campaign_ids));
    $order->update_meta_data('_zabilo_loyalty_rule_snapshot', wp_json_encode($snapshot, JSON_UNESCAPED_UNICODE));

    if ($total_earned > 0) {
      $order->add_order_note(sprintf(
        'باشگاه مشتریان: مجموعاً %s امتیاز ثبت شد (پایه: %s | سطح: %s | کمپین: %s).',
        number_format($total_earned),
        number_format($base_points),
        number_format($tier_bonus),
        number_format($campaign_bonus)
      ));
    }
    $order->save();

    // Server-side tier auto-upgrade after order points & spending are recorded
    if (!empty($settings['tiers_enabled']) && function_exists('zabilo_loyalty_evaluate_and_update_user_tier')) {
      zabilo_loyalty_evaluate_and_update_user_tier($uid, false);
    }

    // Server-side mission progress & idempotent reward payouts
    if (!empty($settings['missions_enabled']) && function_exists('zabilo_loyalty_process_order_missions')) {
      zabilo_loyalty_process_order_missions($order, $uid, $eligible_amount, $prev_last_order_at, $applied_campaign_ids);
    }
  } finally {
    zabilo_loyalty_release_lock($ord_lock);
  }
}
add_action('woocommerce_order_status_completed', 'zabilo_loyalty_award_on_completed', 15, 1);

/**
 * Revoke any remaining un-revoked earned points (base + tier bonus + campaign bonus)
 * when order is cancelled, failed, or fully refunded.
 */
function zabilo_loyalty_revoke_remaining_earned(WC_Order $order, $reason_label, $idem_suffix = 'full') {
  $oid = (int) $order->get_id();
  $earned = max(0, (int) $order->get_meta('_zabilo_loyalty_earned_points'));
  $already_revoked = max(0, (int) $order->get_meta('_zabilo_loyalty_revoked_points'));
  $remaining = max(0, $earned - $already_revoked);
  if ($earned <= 0 || $remaining <= 0) {
    return false;
  }
  $uid = zabilo_loyalty_resolve_order_user_id($order);
  if ($uid <= 0) {
    return false;
  }
  $eligible_amount = max(0, (int) $order->get_meta('_zabilo_loyalty_eligible_amount'));
  $already_spent_sub = max(0, (int) $order->get_meta('_zabilo_loyalty_revoked_spent'));
  $remaining_spent_sub = max(0, $eligible_amount - $already_spent_sub);
  $order_sub_flag = ($order->get_meta('_zabilo_loyalty_order_count_reverted') !== '1') ? 1 : 0;

  $res = zabilo_loyalty_revoke_points(
    $uid,
    $remaining,
    sprintf('ابطال امتیاز سفارش #%s (%s)', $order->get_order_number(), $reason_label),
    'revoke',
    array(
      'source'                => 'refund',
      'order_id'              => $oid,
      'idempotency_key'       => 'revoke_' . $idem_suffix . '_' . $oid,
      'qualifying_spent_sub'  => $remaining_spent_sub,
      'qualifying_orders_sub' => $order_sub_flag,
    )
  );
  if (is_wp_error($res)) {
    zabilo_loyalty_record_ops_event('failure', 'revoke_failed_order_' . $oid);
    return false;
  }
  if (!empty($res['duplicate'])) {
    zabilo_loyalty_record_ops_event('duplicate', 'revoke_dup_' . $idem_suffix . '_order_' . $oid);
    return false;
  }

  $order->update_meta_data('_zabilo_loyalty_revoked_points', (string) ($already_revoked + $remaining));
  $order->update_meta_data('_zabilo_loyalty_revoked_spent', (string) $eligible_amount);
  if ($order_sub_flag > 0) {
    $order->update_meta_data('_zabilo_loyalty_order_count_reverted', '1');
  }
  $order->add_order_note(sprintf('تعداد %s امتیاز سفارش به دلیل %s ابطال شد.', number_format($remaining), $reason_label));
  $order->save();
  return true;
}

function zabilo_loyalty_handle_order_cancelled($order_or_id) {
  $order_init = $order_or_id instanceof WC_Order ? $order_or_id : (function_exists('wc_get_order') ? wc_get_order($order_or_id) : null);
  if (!($order_init instanceof WC_Order)) {
    return;
  }
  $oid = (int) $order_init->get_id();
  $ord_lock = zabilo_loyalty_acquire_named_lock('ord_' . $oid, 5);
  if ($ord_lock === false) {
    return;
  }
  try {
    $order = function_exists('wc_get_order') ? wc_get_order($oid) : $order_init;
    if (!($order instanceof WC_Order)) return;
    zabilo_loyalty_restore_redeemed_points($order, 'لغو یا ناموفق بودن سفارش');
    zabilo_loyalty_revoke_remaining_earned($order, 'لغو سفارش', 'cancel');
  } finally {
    zabilo_loyalty_release_lock($ord_lock);
  }
}
add_action('woocommerce_order_status_cancelled', 'zabilo_loyalty_handle_order_cancelled', 15, 1);
add_action('woocommerce_order_status_failed', 'zabilo_loyalty_handle_order_cancelled', 15, 1);

function zabilo_loyalty_handle_full_refund($order_or_id) {
  $order_init = $order_or_id instanceof WC_Order ? $order_or_id : (function_exists('wc_get_order') ? wc_get_order($order_or_id) : null);
  if (!($order_init instanceof WC_Order)) {
    return;
  }
  $oid = (int) $order_init->get_id();
  $ord_lock = zabilo_loyalty_acquire_named_lock('ord_' . $oid, 5);
  if ($ord_lock === false) {
    return;
  }
  try {
    $order = function_exists('wc_get_order') ? wc_get_order($oid) : $order_init;
    if (!($order instanceof WC_Order)) return;
    zabilo_loyalty_restore_redeemed_points($order, 'بازپرداخت کامل');
    zabilo_loyalty_revoke_remaining_earned($order, 'بازپرداخت کامل', 'full_refund');
  } finally {
    zabilo_loyalty_release_lock($ord_lock);
  }
}
add_action('woocommerce_order_status_refunded', 'zabilo_loyalty_handle_full_refund', 15, 1);

/**
 * Restore redeemed points if an unpaid/pending order is moved to Trash.
 */
function zabilo_loyalty_handle_order_trash($order_id) {
  if (!function_exists('wc_get_order')) {
    return;
  }
  $oid = absint($order_id);
  if ($oid <= 0) {
    return;
  }
  $order = wc_get_order($oid);
  if (!($order instanceof WC_Order)) {
    return;
  }
  $ord_lock = zabilo_loyalty_acquire_named_lock('ord_' . $oid, 5);
  if ($ord_lock === false) {
    return;
  }
  try {
    $fresh = wc_get_order($oid);
    if ($fresh instanceof WC_Order) {
      zabilo_loyalty_restore_redeemed_points($fresh, 'انتقال سفارش به سطل زباله');
      zabilo_loyalty_revoke_remaining_earned($fresh, 'حذف سفارش', 'trash');
    }
  } finally {
    zabilo_loyalty_release_lock($ord_lock);
  }
}
add_action('woocommerce_before_trash_order', 'zabilo_loyalty_handle_order_trash', 15, 1);
add_action('wp_trash_post', function ($post_id) {
  if (function_exists('get_post_type') && get_post_type($post_id) === 'shop_order') {
    zabilo_loyalty_handle_order_trash($post_id);
  }
}, 15, 1);

/**
 * Proportional revocation on partial refund (woocommerce_order_refunded).
 * Hardened with per-order GET_LOCK, unique refund ID tracking, and wallet-safe denominator.
 */
function zabilo_loyalty_handle_partial_refund($order_id, $refund_id) {
  if (!function_exists('wc_get_order')) {
    return;
  }
  $oid = absint($order_id);
  $rid = absint($refund_id);
  if ($oid <= 0 || $rid <= 0) {
    return;
  }

  $ord_lock = zabilo_loyalty_acquire_named_lock('ord_' . $oid, 5);
  if ($ord_lock === false) {
    return;
  }

  try {
    $order = wc_get_order($oid);
    $refund = wc_get_order($rid);
    if (!($order instanceof WC_Order) || !($refund instanceof WC_Order)) {
      return;
    }

    $processed_raw = json_decode((string) $order->get_meta('_zabilo_loyalty_processed_refund_ids'), true);
    $processed_ids = is_array($processed_raw) ? array_map('absint', $processed_raw) : array();
    if (in_array($rid, $processed_ids, true)) {
      zabilo_loyalty_record_ops_event('duplicate', 'partial_refund_' . $rid . '_order_' . $oid);
      return;
    }

    $earned = max(0, (int) $order->get_meta('_zabilo_loyalty_earned_points'));
    if ($earned <= 0) {
      return;
    }
    $already_revoked = max(0, (int) $order->get_meta('_zabilo_loyalty_revoked_points'));
    $remaining_to_revoke = max(0, $earned - $already_revoked);
    if ($remaining_to_revoke <= 0) {
      return;
    }
    $uid = zabilo_loyalty_resolve_order_user_id($order);
    if ($uid <= 0) {
      return;
    }

    $refund_amount = abs((float) $refund->get_amount());
    $order_denominator = zabilo_loyalty_get_order_refund_denominator($order);
    $ratio = min(1.0, $refund_amount / max(1.0, $order_denominator));
    $proportional_pts = (int) round($earned * $ratio);
    $revoke_pts = min($remaining_to_revoke, max(0, $proportional_pts));
    if ($revoke_pts <= 0) {
      return;
    }

    $eligible_amount = max(0, (int) $order->get_meta('_zabilo_loyalty_eligible_amount'));
    $already_spent_sub = max(0, (int) $order->get_meta('_zabilo_loyalty_revoked_spent'));
    $spent_sub = min(max(0, $eligible_amount - $already_spent_sub), (int) round($eligible_amount * $ratio));

    $res = zabilo_loyalty_revoke_points(
      $uid,
      $revoke_pts,
      sprintf('اصلاح متناسب امتیاز بابت بازپرداخت جزئی #%d سفارش #%s (%s تومان)', $rid, $order->get_order_number(), number_format((int) round($refund_amount))),
      'revoke',
      array(
        'source'               => 'partial_refund',
        'order_id'             => $oid,
        'refund_id'            => $rid,
        'idempotency_key'      => 'revoke_partial_' . $rid,
        'qualifying_spent_sub' => $spent_sub,
      )
    );
    if (is_wp_error($res)) {
      zabilo_loyalty_record_ops_event('failure', 'partial_refund_failed_' . $rid);
      return;
    }
    if (!empty($res['duplicate'])) {
      zabilo_loyalty_record_ops_event('duplicate', 'partial_refund_dup_' . $rid);
      return;
    }

    $processed_ids[] = $rid;
    $order->update_meta_data('_zabilo_loyalty_processed_refund_ids', wp_json_encode(array_values(array_unique($processed_ids))));
    $order->update_meta_data('_zabilo_loyalty_revoked_points', (string) ($already_revoked + $revoke_pts));
    $order->update_meta_data('_zabilo_loyalty_revoked_spent', (string) ($already_spent_sub + $spent_sub));
    $order->add_order_note(sprintf('بابت بازپرداخت جزئی #%d، تعداد %s امتیاز به صورت متناسب اصلاح/ابطال شد.', $rid, number_format($revoke_pts)));
    $order->save();
  } finally {
    zabilo_loyalty_release_lock($ord_lock);
  }
}
add_action('woocommerce_order_refunded', 'zabilo_loyalty_handle_partial_refund', 15, 2);

// Trigger server-side referral mission when a referral friend's order is rewarded
add_action('zabilo_referral_rewarded', function ($referrer_uid, $referral_order_id) {
  if (function_exists('zabilo_loyalty_process_referral_mission')) {
    zabilo_loyalty_process_referral_mission($referrer_uid, $referral_order_id);
  }
}, 15, 2);

function zabilo_loyalty_get_ops_log_raw() {
  $default = array(
    'cron_runs'          => 0,
    'cron_errors'        => 0,
    'failed_operations'  => 0,
    'duplicate_requests' => 0,
    'recent_cron'        => array(),
    'recent_events'      => array(),
  );
  $raw = function_exists('get_option') ? get_option('zabilo_loyalty_ops_log_v1', array()) : array();
  if (!is_array($raw)) {
    return $default;
  }
  return array(
    'cron_runs'          => max(0, (int) ($raw['cron_runs'] ?? 0)),
    'cron_errors'        => max(0, (int) ($raw['cron_errors'] ?? 0)),
    'failed_operations'  => max(0, (int) ($raw['failed_operations'] ?? 0)),
    'duplicate_requests' => max(0, (int) ($raw['duplicate_requests'] ?? 0)),
    'recent_cron'        => is_array($raw['recent_cron'] ?? null) ? $raw['recent_cron'] : array(),
    'recent_events'      => is_array($raw['recent_events'] ?? null) ? $raw['recent_events'] : array(),
  );
}

function zabilo_loyalty_record_cron_run($hook, $ok, $processed = 0, $error_msg = '', $duration_ms = 0) {
  if (!function_exists('update_option')) {
    return;
  }
  $log = zabilo_loyalty_get_ops_log_raw();
  $now_local = function_exists('wp_date') ? wp_date('Y-m-d H:i:s') : gmdate('Y-m-d H:i:s');
  $log['cron_runs']++;
  if (!$ok) {
    $log['cron_errors']++;
    $log['failed_operations']++;
  }
  array_unshift($log['recent_cron'], array(
    'hook'       => sanitize_key((string) $hook),
    'ok'         => (bool) $ok,
    'processed'  => max(0, (int) $processed),
    'error'      => substr(sanitize_text_field((string) $error_msg), 0, 240),
    'durationMs' => max(0, (int) $duration_ms),
    'ranAt'      => $now_local,
  ));
  if (count($log['recent_cron']) > 30) {
    $log['recent_cron'] = array_slice($log['recent_cron'], 0, 30);
  }
  update_option('zabilo_loyalty_ops_log_v1', $log, false);
}

function zabilo_loyalty_record_ops_event($kind, $detail = '') {
  if (!function_exists('update_option')) {
    return;
  }
  $k = sanitize_key((string) $kind);
  $log = zabilo_loyalty_get_ops_log_raw();
  $now_local = function_exists('wp_date') ? wp_date('Y-m-d H:i:s') : gmdate('Y-m-d H:i:s');
  if ($k === 'duplicate') {
    $log['duplicate_requests']++;
  } elseif ($k === 'failure') {
    $log['failed_operations']++;
  } else {
    return;
  }
  array_unshift($log['recent_events'], array(
    'kind'   => $k,
    'detail' => substr(sanitize_text_field((string) $detail), 0, 140),
    'at'     => $now_local,
  ));
  if (count($log['recent_events']) > 25) {
    $log['recent_events'] = array_slice($log['recent_events'], 0, 25);
  }
  update_option('zabilo_loyalty_ops_log_v1', $log, false);
}

function zabilo_loyalty_get_ops_summary() {
  $log = zabilo_loyalty_get_ops_log_raw();
  $hooks = array('zabilo_cron_loyalty_expiry', 'zabilo_cron_loyalty_tiers', 'zabilo_cron_loyalty_phase3');
  $schedule = array();
  foreach ($hooks as $h) {
    $next_ts = function_exists('wp_next_scheduled') ? wp_next_scheduled($h) : false;
    $schedule[$h] = $next_ts
      ? (function_exists('wp_date') ? wp_date('Y-m-d H:i:s', (int) $next_ts) : gmdate('Y-m-d H:i:s', (int) $next_ts))
      : null;
  }
  $tz = function_exists('wp_timezone_string') ? wp_timezone_string() : 'UTC';
  return array(
    'cronRuns'          => $log['cron_runs'],
    'cronErrors'        => $log['cron_errors'],
    'failedOperations'  => $log['failed_operations'],
    'duplicateRequests' => $log['duplicate_requests'],
    'recentCron'        => $log['recent_cron'],
    'recentEvents'      => $log['recent_events'],
    'nextScheduled'     => $schedule,
    'wpTimezone'        => $tz !== '' ? $tz : 'UTC',
  );
}

add_action('zabilo_cron_loyalty_expiry', function () {
  $t0 = microtime(true);
  $ok = true;
  $processed = 0;
  $err = '';
  try {
    $processed = (int) zabilo_loyalty_expire_due_points(100);
  } catch (Throwable $e) {
    $ok = false;
    $err = $e->getMessage();
  }
  zabilo_loyalty_record_cron_run('zabilo_cron_loyalty_expiry', $ok, $processed, $err, (int) round((microtime(true) - $t0) * 1000));
});

add_action('zabilo_cron_loyalty_tiers', function () {
  $t0 = microtime(true);
  $ok = true;
  $processed = 0;
  $err = '';
  try {
    if (function_exists('zabilo_loyalty_process_expired_tiers')) {
      $processed = (int) zabilo_loyalty_process_expired_tiers(100);
    }
  } catch (Throwable $e) {
    $ok = false;
    $err = $e->getMessage();
  }
  zabilo_loyalty_record_cron_run('zabilo_cron_loyalty_tiers', $ok, $processed, $err, (int) round((microtime(true) - $t0) * 1000));
});
