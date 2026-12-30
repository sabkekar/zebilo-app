<?php
/**
 * Zabilo Loyalty Club — Phase 3 Personalized Rewards Module
 * Supports targeted grants (user, users list, CRM segment, loyalty tier)
 * and milestone auto-rewards (5th order, 10th order, high first order, winback, tier upgrade).
 * Every point grant passes through the central Loyalty Ledger with idempotency.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_issue_personalized_reward($user_id, $reward_type, $amount, $reason, $args = array()) {
  global $wpdb;
  $uid = absint($user_id);
  $val = max(0, (int) $amount);
  if ($uid <= 0 || $val <= 0) {
    return new WP_Error('invalid_grant', 'شناسه کاربر یا مقدار پاداش نامعتبر است.');
  }
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $idem = mb_substr(sanitize_text_field((string) ($args['idempotency_key'] ?? ('pg_' . md5($uid . $reward_type . $val . $reason)))), 0, 96);
  $is_test = !empty($args['is_test']) ? 1 : 0;

  $dup = $wpdb->get_var($wpdb->prepare(
    "SELECT id FROM {$t['personalized_grants']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
    $uid, $idem
  ));
  if ($dup) {
    return array('ok' => true, 'duplicate' => true);
  }

  $rtype = in_array($reward_type, array('points', 'coupon_fixed', 'coupon_percent', 'free_spin'), true) ? $reward_type : 'points';
  $pts = 0; $coupon = null; $disc_est = 0;

  if ($rtype === 'points') {
    $pts = $val;
    zabilo_loyalty_credit_points($uid, $val, $reason, 'reward', array(
      'source'          => 'personalized',
      'idempotency_key' => $idem,
    ));
  } elseif ($rtype === 'coupon_fixed' || $rtype === 'coupon_percent') {
    $coupon = $is_test ? 'PR-TEST-' . strtoupper(wp_generate_password(5, false, false)) : zabilo_loyalty_p3_issue_wc_coupon('PR', $rtype, $val, 14, 0, $reason);
    if ($rtype === 'coupon_fixed') $disc_est = $val;
  } elseif ($rtype === 'free_spin') {
    $wid = (int) $wpdb->get_var("SELECT id FROM {$t['wheels']} WHERE is_active = 1 ORDER BY id ASC LIMIT 1");
    if ($wid > 0 && function_exists('zabilo_loyalty_grant_wheel_ticket')) {
      zabilo_loyalty_grant_wheel_ticket($uid, $wid, 'personalized', $idem, $val, $is_test);
    }
  }

  $wpdb->insert($t['personalized_grants'], array(
    'target_mode'             => sanitize_key((string) ($args['target_mode'] ?? 'user')),
    'target_ref'              => mb_substr(sanitize_text_field((string) ($args['target_ref'] ?? '')), 0, 64),
    'user_id'                 => $uid,
    'rule_slug'               => sanitize_key((string) ($args['rule_slug'] ?? 'manual')),
    'reward_type'             => $rtype,
    'points_awarded'          => $pts,
    'coupon_code'             => $coupon,
    'discount_estimate_toman' => $disc_est,
    'reason'                  => mb_substr(sanitize_text_field((string) $reason), 0, 250),
    'idempotency_key'         => $idem,
    'is_test'                 => $is_test,
    'created_at'              => current_time('mysql', true),
  ));

  return array('ok' => true, 'duplicate' => false, 'pointsAwarded' => $pts, 'couponCode' => $coupon);
}

function zabilo_loyalty_grant_personalized_bulk($target_mode, $target_value, $reward_type, $amount, $reason) {
  $uids = array();
  if ($target_mode === 'user') {
    $uid = absint($target_value);
    if ($uid > 0) $uids[] = $uid;
  } elseif ($target_mode === 'users_list') {
    foreach (preg_split('/[\s,،;|]+/', (string) $target_value) as $p) {
      $uid = absint($p);
      if ($uid > 0) $uids[$uid] = $uid;
    }
  } elseif ($target_mode === 'segment' && function_exists('zabilo_crm_get_segment_member_ids')) {
    $uids = zabilo_crm_get_segment_member_ids(sanitize_key((string) $target_value), 500);
  } elseif ($target_mode === 'tier') {
    global $wpdb;
    $lt = zabilo_loyalty_tables();
    $uids = $wpdb->get_col($wpdb->prepare(
      "SELECT user_id FROM {$lt['accounts']} WHERE tier_slug = %s LIMIT 500",
      sanitize_key((string) $target_value)
    ));
  }

  $tag = gmdate('YmdHi');
  $issued = 0;
  foreach (array_unique(array_map('absint', (array) $uids)) as $uid) {
    if ($uid <= 0) continue;
    $res = zabilo_loyalty_issue_personalized_reward($uid, $reward_type, $amount, $reason, array(
      'target_mode'     => $target_mode,
      'target_ref'      => (string) $target_value,
      'rule_slug'       => 'manual_bulk',
      'idempotency_key' => 'bulk_' . $target_mode . '_' . $tag . '_u' . $uid,
    ));
    if (is_array($res) && !empty($res['ok']) && empty($res['duplicate'])) {
      $issued++;
    }
  }
  return $issued;
}

function zabilo_loyalty_check_auto_milestones($user_id, $order_count, $order_total_toman) {
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['personalized_enabled'])) return;
  $uid = absint($user_id);
  if ((int) $order_count === 5) {
    zabilo_loyalty_issue_personalized_reward($uid, 'points', 100, 'پاداش اختصاصی پنجمین خرید موفق', array(
      'target_mode'     => 'auto',
      'rule_slug'       => 'milestone_5th_order',
      'idempotency_key' => 'ms_order_5_u' . $uid,
    ));
  } elseif ((int) $order_count === 10) {
    zabilo_loyalty_issue_personalized_reward($uid, 'points', 250, 'پاداش اختصاصی دهمین خرید موفق', array(
      'target_mode'     => 'auto',
      'rule_slug'       => 'milestone_10th_order',
      'idempotency_key' => 'ms_order_10_u' . $uid,
    ));
  }
}
