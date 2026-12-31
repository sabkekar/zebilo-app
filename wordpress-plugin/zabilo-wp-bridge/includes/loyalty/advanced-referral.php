<?php
/**
 * Zabilo Loyalty Club — Phase 3 Advanced Referral Rewards Engine
 * Enforces anti-fraud: blocks self-referral, duplicate referred user/phone hash,
 * per-user cap, and double payout via UNIQUE constraints + central ledger idempotency.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_get_user_referral_code($user_id) {
  $uid = absint($user_id);
  if ($uid <= 0) return '';
  $code = (string) get_user_meta($uid, '_zabilo_loyalty_ref_code', true);
  if ($code === '') {
    $code = 'ZBL' . strtoupper(base_convert((string) ($uid + 10000), 10, 36)) . strtoupper(substr(md5('zbl_' . $uid), 0, 3));
    update_user_meta($uid, '_zabilo_loyalty_ref_code', $code);
  }
  return $code;
}

function zabilo_loyalty_register_referral($referrer_user_id, $referred_user_id, $referred_phone, $code = '', $is_test = 0) {
  global $wpdb;
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['adv_referral_enabled']) && !$is_test) {
    return new WP_Error('referral_disabled', 'سیستم دعوت دوستان پیشرفته غیرفعال است.', array('status' => 403));
  }
  $ref_uid = absint($referrer_user_id);
  $new_uid = absint($referred_user_id);
  $norm_phone = preg_replace('/\D+/', '', (string) $referred_phone);
  if ($ref_uid <= 0 || $new_uid <= 0 || $norm_phone === '') {
    return new WP_Error('invalid_referral', 'اطلاعات معرفی ناقص است.', array('status' => 400));
  }
  // Anti-fraud 1: block self-referral
  if ($ref_uid === $new_uid) {
    return new WP_Error('self_referral', 'معرفی حساب کاربری خود مجاز نیست.', array('status' => 403));
  }
  $ref_phone = preg_replace('/\D+/', '', (string) get_user_meta($ref_uid, 'billing_phone', true));
  if ($ref_phone !== '' && $ref_phone === $norm_phone) {
    return new WP_Error('duplicate_phone_self', 'شماره موبایل دعوت‌شده با معرف یکسان است.', array('status' => 403));
  }

  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $phone_hash = hash('sha256', 'zbl_ref_' . $norm_phone);

  // Anti-fraud 2: unique referred user & unique referred phone hash
  $dup = $wpdb->get_var($wpdb->prepare(
    "SELECT id FROM {$t['referral_events']} WHERE referred_user_id = %d OR referred_phone_hash = %s LIMIT 1",
    $new_uid, $phone_hash
  ));
  if ($dup) {
    return new WP_Error('duplicate_referral', 'این کاربر یا شماره موبایل قبلاً با کد دعوت ثبت شده است.', array('status' => 409));
  }

  // Anti-fraud 3: max successful referrals cap
  $paid_cnt = (int) $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM {$t['referral_events']} WHERE referrer_user_id = %d AND status = 'rewarded'",
    $ref_uid
  ));
  if ($paid_cnt >= (int) ($settings['ref_max_successful_per_user'] ?? 20)) {
    return new WP_Error('referral_cap_reached', 'به سقف مجاز دریافت پاداش معرفی رسیده‌اید.', array('status' => 403));
  }

  $wpdb->query($wpdb->prepare(
    "INSERT IGNORE INTO {$t['referral_events']} (referrer_user_id, referred_user_id, referred_phone_hash, referral_code, stage, status, is_test, created_at)
     VALUES (%d, %d, %s, %s, 'registered', 'pending', %d, %s)",
    $ref_uid,
    $new_uid,
    $phone_hash,
    $code !== '' ? sanitize_text_field($code) : zabilo_loyalty_get_user_referral_code($ref_uid),
    $is_test ? 1 : 0,
    current_time('mysql', true)
  ));
  if ((int) $wpdb->rows_affected !== 1) {
    return new WP_Error('duplicate_referral', 'این کاربر یا شماره موبایل قبلاً با کد دعوت ثبت شده است.', array('status' => 409));
  }

  if (($settings['ref_trigger_stage'] ?? 'completed') === 'registered') {
    return zabilo_loyalty_settle_referral_reward($new_uid, 0, 0, 'registered');
  }
  return array('ok' => true, 'status' => 'pending');
}

function zabilo_loyalty_settle_referral_reward($referred_user_id, $order_id = 0, $order_amount = 0, $event_stage = 'completed') {
  global $wpdb;
  $settings = zabilo_get_loyalty_p3_settings();
  $new_uid = absint($referred_user_id);
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();

  $lock = zabilo_loyalty_acquire_named_lock('ref_' . $new_uid, 5);
  if ($lock === false) {
    return array('ok' => false, 'reason' => 'busy');
  }

  try {
    $row = $wpdb->get_row($wpdb->prepare(
      "SELECT * FROM {$t['referral_events']} WHERE referred_user_id = %d LIMIT 1",
      $new_uid
    ), ARRAY_A);
    if (!is_array($row)) return array('ok' => false, 'reason' => 'not_found');
    if ((string) $row['status'] === 'rewarded') {
      return array('ok' => true, 'duplicate' => true);
    }

    $req_stage = (string) ($settings['ref_trigger_stage'] ?? 'completed');
    if ($req_stage === 'min_amount' && (int) $order_amount < (int) ($settings['ref_min_order_amount'] ?? 0)) {
      return array('ok' => false, 'reason' => 'below_min_amount');
    }
    if ($req_stage === 'completed' && $event_stage !== 'completed') {
      return array('ok' => false, 'reason' => 'waiting_completion');
    }

    $ref_uid = (int) $row['referrer_user_id'];
    $referrer_pts = max(0, (int) ($settings['ref_referrer_points'] ?? 150));
    $referee_pts = max(0, (int) ($settings['ref_referee_points'] ?? 75));

    $wpdb->query($wpdb->prepare(
      "UPDATE {$t['referral_events']}
       SET stage = %s, qualifying_order_id = %s, referrer_points_paid = %d, referee_points_paid = %d, status = 'rewarded', rewarded_at = %s
       WHERE id = %d AND status <> 'rewarded'",
      $event_stage,
      $order_id > 0 ? (string) absint($order_id) : null,
      $referrer_pts,
      $referee_pts,
      current_time('mysql', true),
      (int) $row['id']
    ));
    if ((int) $wpdb->rows_affected !== 1) {
      return array('ok' => true, 'duplicate' => true);
    }

    if ($referrer_pts > 0) {
      zabilo_loyalty_credit_points($ref_uid, $referrer_pts, 'پاداش معرفی موفق دوست', 'campaign', array(
        'source'          => 'referral_v2',
        'reference_type'  => 'referral_event',
        'reference_id'    => (int) $row['id'],
        'idempotency_key' => 'ref_v2_owner_' . (int) $row['id'],
      ));
    }
    if ($referee_pts > 0) {
      zabilo_loyalty_credit_points($new_uid, $referee_pts, 'پاداش خوشامدگویی معرفی دوست', 'campaign', array(
        'source'          => 'referral_v2',
        'reference_type'  => 'referral_event',
        'reference_id'    => (int) $row['id'],
        'idempotency_key' => 'ref_v2_new_' . (int) $row['id'],
      ));
    }

    if (function_exists('zabilo_loyalty_advance_chain_missions')) {
      zabilo_loyalty_advance_chain_missions($ref_uid, 'refer_friends', 1);
    }
    return array('ok' => true, 'duplicate' => false, 'referrerPoints' => $referrer_pts, 'refereePoints' => $referee_pts);
  } finally {
    zabilo_loyalty_release_lock($lock);
  }
}

function zabilo_loyalty_get_user_referral_summary($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $code = zabilo_loyalty_get_user_referral_code($uid);
  $stats = $wpdb->get_row($wpdb->prepare(
    "SELECT COUNT(*) AS invited, SUM(CASE WHEN status = 'rewarded' THEN 1 ELSE 0 END) AS successful, COALESCE(SUM(referrer_points_paid), 0) AS earned_points
     FROM {$t['referral_events']} WHERE referrer_user_id = %d",
    $uid
  ), ARRAY_A);
  $history = $wpdb->get_results($wpdb->prepare(
    "SELECT id, stage, status, referrer_points_paid, created_at, rewarded_at FROM {$t['referral_events']} WHERE referrer_user_id = %d ORDER BY id DESC LIMIT 20",
    $uid
  ), ARRAY_A);
  return array(
    'code'         => $code,
    'shareUrl'     => home_url('/?ref=' . urlencode($code)),
    'invitedCount' => (int) ($stats['invited'] ?? 0),
    'successCount' => (int) ($stats['successful'] ?? 0),
    'earnedPoints' => (int) ($stats['earned_points'] ?? 0),
    'history'      => is_array($history) ? $history : array(),
  );
}
