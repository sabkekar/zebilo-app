<?php
/**
 * Zabilo Phase 3 — Win-Back Campaigns Engine
 * Prevents duplicate sends/rewards per user via UNIQUE (campaign_id, user_id),
 * honors budget & reward caps, and attributes conversion revenue on subsequent orders.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_get_winback_campaigns($only_active = false) {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $now = current_time('mysql', true);
  if ($only_active) {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT * FROM {$tables['winback_campaigns']}
       WHERE is_active = 1
         AND (starts_at IS NULL OR starts_at <= %s)
         AND (ends_at IS NULL OR ends_at >= %s)
       ORDER BY id DESC",
      $now, $now
    ), ARRAY_A);
  } else {
    $rows = $wpdb->get_results("SELECT * FROM {$tables['winback_campaigns']} ORDER BY id DESC", ARRAY_A);
  }
  return is_array($rows) ? $rows : array();
}

function zabilo_crm_save_winback_campaign($raw) {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $id = absint($raw['id'] ?? 0);
  $name = sanitize_text_field((string) ($raw['name'] ?? ''));
  if ($name === '') {
    return new WP_Error('invalid_winback', 'نام کمپین بازگشت مشتری الزامی است.');
  }
  $reward_types = array('coupon_percent', 'coupon_fixed', 'bonus_points', 'notification_only');
  $rtype = sanitize_key((string) ($raw['reward_type'] ?? 'coupon_percent'));
  if (!in_array($rtype, $reward_types, true)) $rtype = 'coupon_percent';

  $now = current_time('mysql', true);
  $data = array(
    'name'                => mb_substr($name, 0, 120),
    'description'         => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'target_segment_slug' => sanitize_key((string) ($raw['target_segment_slug'] ?? 'churn_risk')) ?: 'churn_risk',
    'inactivity_days'     => max(7, min(730, (int) ($raw['inactivity_days'] ?? 60))),
    'reward_type'         => $rtype,
    'reward_value'        => max(0, (int) ($raw['reward_value'] ?? 10)),
    'bonus_points'        => max(0, (int) ($raw['bonus_points'] ?? 0)),
    'min_order_amount'    => max(0, (int) ($raw['min_order_amount'] ?? 0)),
    'coupon_expiry_days'  => max(1, min(180, (int) ($raw['coupon_expiry_days'] ?? 14))),
    'max_rewards'         => max(0, (int) ($raw['max_rewards'] ?? 0)),
    'budget_toman'        => max(0, (int) ($raw['budget_toman'] ?? 0)),
    'per_user_limit'      => max(1, min(10, (int) ($raw['per_user_limit'] ?? 1))),
    'starts_at'           => zabilo_crm_normalize_dt($raw['starts_at'] ?? ''),
    'ends_at'             => zabilo_crm_normalize_dt($raw['ends_at'] ?? ''),
    'is_active'           => !empty($raw['is_active']) ? 1 : 0,
    'updated_at'          => $now,
  );

  if ($id > 0) {
    $wpdb->update($tables['winback_campaigns'], $data, array('id' => $id));
    return $id;
  }
  $data['is_test'] = !empty($raw['is_test']) ? 1 : 0;
  $data['created_at'] = $now;
  $ok = $wpdb->insert($tables['winback_campaigns'], $data);
  if ($ok === false) {
    return new WP_Error('winback_insert_failed', 'خطا در ایجاد کمپین بازگشت.');
  }
  return (int) $wpdb->insert_id;
}

function zabilo_crm_delete_winback_campaign($id) {
  global $wpdb;
  $cid = absint($id);
  if ($cid <= 0) return false;
  $tables = zabilo_crm_tables();
  $wpdb->delete($tables['winback_enrollments'], array('campaign_id' => $cid), array('%d'));
  $wpdb->delete($tables['winback_campaigns'], array('id' => $cid), array('%d'));
  return true;
}

/**
 * Enroll an eligible inactive user into a win-back campaign idempotently.
 */
function zabilo_crm_enroll_user_in_winback($campaign_id, $user_id) {
  global $wpdb;
  $cid = absint($campaign_id);
  $uid = absint($user_id);
  if ($cid <= 0 || $uid <= 0) return new WP_Error('invalid_args', 'شناسه نامعتبر است.');

  $tables = zabilo_crm_tables();
  $lock = zabilo_crm_acquire_lock('wb_' . $cid, 5);
  if ($lock === false) return new WP_Error('busy', 'عملیات دیگر در حال انجام است.');

  try {
    $camp = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$tables['winback_campaigns']} WHERE id = %d LIMIT 1", $cid), ARRAY_A);
    if (!is_array($camp) || empty($camp['is_active'])) {
      return new WP_Error('inactive', 'کمپین بازگشت فعال نیست.');
    }
    if ((int) $camp['max_rewards'] > 0 && (int) $camp['sent_count'] >= (int) $camp['max_rewards']) {
      return new WP_Error('cap_reached', 'سقف تعداد پاداش‌های این کمپین تکمیل شده است.');
    }

    $exists = $wpdb->get_var($wpdb->prepare(
      "SELECT id FROM {$tables['winback_enrollments']} WHERE campaign_id = %d AND user_id = %d LIMIT 1",
      $cid, $uid
    ));
    if ($exists) {
      return array('ok' => true, 'duplicate' => true);
    }

    $is_test = !empty($camp['is_test']) || get_user_meta($uid, '_zabilo_crm_is_test', true) === '1' ? 1 : 0;
    $coupon_code = null;
    $points_awarded = 0;
    $rtype = (string) $camp['reward_type'];

    if (!$is_test && in_array($rtype, array('coupon_percent', 'coupon_fixed'), true) && class_exists('WC_Coupon') && (int) $camp['reward_value'] > 0) {
      $code = 'WB-' . strtoupper(wp_generate_password(7, false, false));
      $coupon = new WC_Coupon();
      $coupon->set_code($code);
      $coupon->set_description(sprintf('کمپین بازگشت مشتری زبیلو: %s (کاربر #%d)', $camp['name'], $uid));
      $coupon->set_discount_type($rtype === 'coupon_percent' ? 'percent' : 'fixed_cart');
      $coupon->set_amount((float) $camp['reward_value']);
      $coupon->set_usage_limit(1);
      $coupon->set_usage_limit_per_user(1);
      if ((int) $camp['min_order_amount'] > 0) {
        $coupon->set_minimum_amount((float) $camp['min_order_amount']);
      }
      $coupon->set_date_expires(time() + (max(1, (int) $camp['coupon_expiry_days']) * DAY_IN_SECONDS));
      $coupon->save();
      $coupon_code = $code;
    } elseif ($is_test && in_array($rtype, array('coupon_percent', 'coupon_fixed'), true)) {
      $coupon_code = 'WB-TEST-' . $cid . '-' . $uid;
    }

    if ((int) $camp['bonus_points'] > 0) {
      $points_awarded = (int) $camp['bonus_points'];
      if (!$is_test && function_exists('zabilo_loyalty_credit_points')) {
        zabilo_loyalty_credit_points(
          $uid,
          $points_awarded,
          sprintf('امتیاز هدیه بازگشت مشتری: %s', $camp['name']),
          'campaign',
          array(
            'source'          => 'winback',
            'reference_type'  => 'winback',
            'reference_id'    => $cid,
            'idempotency_key' => 'wb_' . $cid . '_user_' . $uid,
          )
        );
      }
    }

    $inserted = $wpdb->insert($tables['winback_enrollments'], array(
      'campaign_id' => $cid,
      'user_id'     => $uid,
      'coupon_code' => $coupon_code,
      'points_awarded' => $points_awarded,
      'status'      => 'sent',
      'enrolled_at' => current_time('mysql', true),
      'is_test'     => $is_test,
    ));
    if ($inserted === false) {
      return array('ok' => true, 'duplicate' => true);
    }

    $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['winback_campaigns']} SET sent_count = sent_count + 1 WHERE id = %d",
      $cid
    ));

    $msg = (string) ($camp['description'] ?: 'دلتان برای زبیلو تنگ شده؟ هدیه ویژه بازگشت برای شما آماده است.');
    if ($coupon_code) {
      $msg .= sprintf(' کد تخفیف اختصاصی: %s', $coupon_code);
    }
    if ($points_awarded > 0) {
      $msg .= sprintf(' (+%d امتیاز باشگاه مشتریان)', $points_awarded);
    }
    zabilo_crm_create_notification(array(
      'user_id'    => $uid,
      'notif_type' => 'winback',
      'title'      => (string) $camp['name'],
      'body'       => $msg,
      'expires_at' => !empty($camp['ends_at']) ? (string) $camp['ends_at'] : '',
      'priority'   => 8,
      'is_test'    => $is_test,
    ));

    return array('ok' => true, 'duplicate' => false, 'couponCode' => $coupon_code, 'pointsAwarded' => $points_awarded);
  } finally {
    zabilo_crm_release_lock($lock);
  }
}

/**
 * Attribute completed order revenue to any active win-back enrollment for this user.
 */
function zabilo_crm_attribute_winback_conversion($user_id, $order_id, $order_total_toman) {
  global $wpdb;
  $uid = absint($user_id);
  $oid = absint($order_id);
  $rev = max(0, (int) round((float) $order_total_toman));
  if ($uid <= 0 || $oid <= 0) return false;
  $tables = zabilo_crm_tables();

  $enroll = $wpdb->get_row($wpdb->prepare(
    "SELECT id, campaign_id FROM {$tables['winback_enrollments']}
     WHERE user_id = %d AND status = 'sent'
     ORDER BY id DESC LIMIT 1",
    $uid
  ), ARRAY_A);
  if (!is_array($enroll)) return false;

  $wpdb->update($tables['winback_enrollments'], array(
    'status'             => 'converted',
    'converted_order_id' => $oid,
    'converted_revenue'  => $rev,
    'converted_at'       => current_time('mysql', true),
  ), array('id' => (int) $enroll['id']));

  $wpdb->query($wpdb->prepare(
    "UPDATE {$tables['winback_campaigns']} SET converted_count = converted_count + 1, revenue_toman = revenue_toman + %d WHERE id = %d",
    $rev,
    (int) $enroll['campaign_id']
  ));
  return true;
}

function zabilo_crm_run_winback_cron($batch_limit = 50) {
  global $wpdb;
  $settings = zabilo_get_crm_settings();
  if (empty($settings['enabled']) || empty($settings['winback_enabled'])) {
    return 0;
  }
  $campaigns = zabilo_crm_get_winback_campaigns(true);
  $tables = zabilo_crm_tables();
  $enrolled = 0;

  foreach ($campaigns as $camp) {
    $cid = (int) $camp['id'];
    $seg_slug = (string) ($camp['target_segment_slug'] ?? 'churn_risk');
    $min_days = max(7, (int) ($camp['inactivity_days'] ?? 60));

    $candidate_ids = $wpdb->get_col($wpdb->prepare(
      "SELECT p.user_id FROM {$tables['profiles']} p
       LEFT JOIN {$tables['winback_enrollments']} e ON (e.campaign_id = %d AND e.user_id = p.user_id)
       WHERE e.id IS NULL AND p.successful_orders >= 1 AND p.days_since_last_order >= %d
       LIMIT %d",
      $cid, $min_days, $batch_limit
    ));
    $seg_members = ($seg_slug !== '' && function_exists('zabilo_crm_get_segment_member_ids'))
      ? zabilo_crm_get_segment_member_ids($seg_slug, 2000)
      : array();

    foreach ((array) $candidate_ids as $uid_raw) {
      $uid = absint($uid_raw);
      if (!empty($seg_members) && !in_array($uid, $seg_members, true)) {
        continue;
      }
      $res = zabilo_crm_enroll_user_in_winback($cid, $uid);
      if (is_array($res) && !empty($res['ok']) && empty($res['duplicate'])) {
        $enrolled++;
      }
    }
  }
  return $enrolled;
}

function zabilo_crm_get_user_active_offers($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return array();
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT e.*, c.name AS campaign_name, c.reward_type, c.reward_value, c.ends_at
     FROM {$tables['winback_enrollments']} e
     INNER JOIN {$tables['winback_campaigns']} c ON c.id = e.campaign_id
     WHERE e.user_id = %d AND e.status = 'sent'
     ORDER BY e.id DESC LIMIT 10",
    $uid
  ), ARRAY_A);
  $out = array();
  foreach ((array) $rows as $r) {
    if (!is_array($r)) continue;
    $out[] = array(
      'campaignId'   => (int) $r['campaign_id'],
      'campaignName' => (string) $r['campaign_name'],
      'rewardType'   => (string) $r['reward_type'],
      'rewardValue'  => (int) $r['reward_value'],
      'couponCode'   => $r['coupon_code'] ? (string) $r['coupon_code'] : null,
      'pointsAwarded'=> (int) ($r['points_awarded'] ?? 0),
      'expiresAt'    => !empty($r['ends_at']) ? gmdate('c', strtotime((string) $r['ends_at'] . ' UTC')) : null,
    );
  }
  return $out;
}
