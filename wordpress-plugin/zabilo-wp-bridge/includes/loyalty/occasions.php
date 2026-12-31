<?php
/**
 * Zabilo Loyalty Club — Phase 3 Special Occasion Rewards Module
 * Supports Nowruz, Yalda, Mother/Father Day, Customer Day, Anniversaries, and custom occasions.
 * Prevents duplicate claims via UNIQUE (occasion_id, user_id, grant_year) + budget/claim caps.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_occasion_kinds() {
  return array(
    'nowruz'          => 'نوروز',
    'yalda'           => 'شب یلدا',
    'mothers_day'     => 'روز مادر',
    'fathers_day'     => 'روز پدر',
    'customer_day'    => 'روز مشتری',
    'member_anniv'    => 'سالگرد عضویت',
    'first_buy_anniv' => 'سالگرد اولین خرید',
    'custom'          => 'مناسبت اختصاصی فروشگاه',
  );
}

function zabilo_loyalty_save_occasion($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $title = sanitize_text_field((string) ($raw['title'] ?? ''));
  if ($title === '') return new WP_Error('invalid_occasion', 'عنوان مناسبت الزامی است.');
  $slug = sanitize_key((string) ($raw['slug'] ?? '')) ?: ('occ_' . substr(md5($title . microtime(true)), 0, 8));
  $kinds = array_keys(zabilo_loyalty_occasion_kinds());
  $kind = sanitize_key((string) ($raw['occasion_kind'] ?? 'custom'));
  if (!in_array($kind, $kinds, true)) $kind = 'custom';
  $rtype = in_array(($raw['reward_type'] ?? ''), array('points', 'coupon_percent', 'coupon_fixed', 'free_shipping', 'free_spin'), true) ? (string) $raw['reward_type'] : 'points';

  $data = array(
    'slug'                => mb_substr($slug, 0, 64),
    'title'               => mb_substr($title, 0, 120),
    'description'         => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'image_url'           => esc_url_raw((string) ($raw['image_url'] ?? '')),
    'occasion_kind'       => $kind,
    'target_segment_slug' => sanitize_key((string) ($raw['target_segment_slug'] ?? '')),
    'min_tier_rank'       => max(1, (int) ($raw['min_tier_rank'] ?? 1)),
    'reward_type'         => $rtype,
    'reward_value'        => max(0, (int) ($raw['reward_value'] ?? 0)),
    'max_claims'          => max(0, (int) ($raw['max_claims'] ?? 0)),
    'budget_toman'        => max(0, (int) ($raw['budget_toman'] ?? 0)),
    'coupon_expiry_days'  => max(1, (int) ($raw['coupon_expiry_days'] ?? 14)),
    'starts_at'           => zabilo_loyalty_p3_norm_dt($raw['starts_at'] ?? ''),
    'ends_at'             => zabilo_loyalty_p3_norm_dt($raw['ends_at'] ?? ''),
    'is_active'           => !empty($raw['is_active']) ? 1 : 0,
  );
  $id = absint($raw['id'] ?? 0);
  if ($id > 0) {
    $wpdb->update($t['occasions'], $data, array('id' => $id));
    return $id;
  }
  $data['is_test'] = !empty($raw['is_test']) ? 1 : 0;
  $data['created_at'] = current_time('mysql', true);
  $wpdb->insert($t['occasions'], $data);
  return (int) $wpdb->insert_id;
}

function zabilo_loyalty_claim_occasion_reward($user_id, $occasion_id, $grant_year = 0) {
  global $wpdb;
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['occasions_enabled'])) {
    return new WP_Error('occasions_disabled', 'جوایز مناسبتی غیرفعال است.', array('status' => 403));
  }
  $uid = absint($user_id);
  $oid = absint($occasion_id);
  $year = $grant_year > 0 ? (int) $grant_year : (function_exists('wp_date') ? (int) wp_date('Y') : (int) gmdate('Y'));
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();

  $lock = zabilo_loyalty_acquire_named_lock('occ_' . $oid, 5);
  if ($lock === false) return new WP_Error('busy', 'در حال پردازش درخواست دیگر.', array('status' => 429));

  try {
    $occ = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$t['occasions']} WHERE id = %d AND is_active = 1 LIMIT 1", $oid), ARRAY_A);
    if (!is_array($occ)) return new WP_Error('not_found', 'مناسبت یافت نشد یا غیرفعال است.', array('status' => 404));
    $now = current_time('mysql', true);
    if ((!empty($occ['starts_at']) && $occ['starts_at'] > $now) || (!empty($occ['ends_at']) && $occ['ends_at'] < $now)) {
      return new WP_Error('out_of_window', 'این مناسبت خارج از بازه زمانی فعال است.', array('status' => 400));
    }
    $tier_info = function_exists('zabilo_loyalty_get_user_tier_info') ? zabilo_loyalty_get_user_tier_info($uid) : null;
    if ((int) ($tier_info['currentTier']['rankOrder'] ?? 1) < (int) $occ['min_tier_rank']) {
      return new WP_Error('tier_required', 'سطح عضویت شما مشمول این جایزه مناسبتی نیست.', array('status' => 403));
    }
    $target_seg = sanitize_key((string) ($occ['target_segment_slug'] ?? ''));
    if ($target_seg !== '' && function_exists('zabilo_crm_get_segment_member_ids')) {
      $seg_ids = array_map('absint', (array) zabilo_crm_get_segment_member_ids($target_seg, 5000));
      if (!in_array($uid, $seg_ids, true)) {
        return new WP_Error('segment_required', 'شما مشمول گروه هدف این مناسبت نیستید.', array('status' => 403));
      }
    }
    if ((int) $occ['max_claims'] > 0 && (int) $occ['claims_count'] >= (int) $occ['max_claims']) {
      return new WP_Error('cap_reached', 'سقف تعداد دریافت این مناسبت تکمیل شده است.', array('status' => 409));
    }

    $rtype = (string) $occ['reward_type'];
    $val = max(0, (int) $occ['reward_value']);
    $disc_est = ($rtype === 'coupon_fixed') ? $val : 0;
    if ((int) $occ['budget_toman'] > 0 && $disc_est > 0 && ((int) $occ['spent_toman'] + $disc_est) > (int) $occ['budget_toman']) {
      return new WP_Error('budget_exhausted', 'بودجه تخصیص‌یافته برای این مناسبت به پایان رسیده است.', array('status' => 409));
    }

    $is_test = !empty($occ['is_test']) ? 1 : 0;
    $wpdb->query($wpdb->prepare(
      "INSERT IGNORE INTO {$t['occasion_grants']} (occasion_id, user_id, grant_year, reward_type, points_awarded, coupon_code, discount_estimate_toman, is_test, created_at)
       VALUES (%d, %d, %d, %s, 0, NULL, 0, %d, %s)",
      $oid, $uid, $year, $rtype, $is_test, $now
    ));
    if ((int) $wpdb->rows_affected !== 1) {
      return array('ok' => true, 'duplicate' => true);
    }

    $grant_id = (int) $wpdb->insert_id;
    $pts = 0; $coupon = null;

    if ($rtype === 'points' && $val > 0) {
      $c_res = zabilo_loyalty_credit_points($uid, $val, 'جایزه مناسبتی: ' . $occ['title'], 'campaign', array(
        'source'          => 'occasion',
        'reference_type'  => 'occasion',
        'reference_id'    => $oid,
        'idempotency_key' => 'occ_' . $oid . '_' . $uid . '_' . $year,
      ));
      if (is_wp_error($c_res)) {
        $wpdb->delete($t['occasion_grants'], array('id' => $grant_id));
        return $c_res;
      }
      $pts = $val;
    } elseif (in_array($rtype, array('coupon_percent', 'coupon_fixed', 'free_shipping'), true)) {
      $coupon = $is_test ? ('OCC-TEST-' . $oid) : zabilo_loyalty_p3_issue_wc_coupon('OCC', $rtype, $val, (int) $occ['coupon_expiry_days'], 0, $occ['title']);
      if (!$coupon) {
        $wpdb->delete($t['occasion_grants'], array('id' => $grant_id));
        return new WP_Error('coupon_issue_failed', 'خطا در صدور کد تخفیف مناسبتی.', array('status' => 500));
      }
    } elseif ($rtype === 'free_spin') {
      $wid = (int) $wpdb->get_var("SELECT id FROM {$t['wheels']} WHERE is_active = 1 ORDER BY id ASC LIMIT 1");
      if ($wid > 0 && function_exists('zabilo_loyalty_grant_wheel_ticket')) {
        zabilo_loyalty_grant_wheel_ticket($uid, $wid, 'occasion', 'occ_' . $oid . '_' . $year, 1, $is_test);
      }
    }

    $wpdb->update($t['occasion_grants'], array(
      'points_awarded'          => $pts,
      'coupon_code'             => $coupon,
      'discount_estimate_toman' => $disc_est,
    ), array('id' => $grant_id));
    $wpdb->query($wpdb->prepare(
      "UPDATE {$t['occasions']} SET claims_count = claims_count + 1, spent_toman = spent_toman + %d WHERE id = %d",
      $disc_est, $oid
    ));
    return array('ok' => true, 'duplicate' => false, 'pointsAwarded' => $pts, 'couponCode' => $coupon);
  } finally {
    zabilo_loyalty_release_lock($lock);
  }
}

function zabilo_loyalty_get_active_occasions_for_user($user_id) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $now = current_time('mysql', true);
  $year = function_exists('wp_date') ? (int) wp_date('Y') : (int) gmdate('Y');
  $uid = absint($user_id);
  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT o.*, (CASE WHEN g.id IS NULL THEN 0 ELSE 1 END) AS claimed
     FROM {$t['occasions']} o
     LEFT JOIN {$t['occasion_grants']} g ON (g.occasion_id = o.id AND g.user_id = %d AND g.grant_year = %d)
     WHERE o.is_active = 1
       AND (o.starts_at IS NULL OR o.starts_at <= %s)
       AND (o.ends_at IS NULL OR o.ends_at >= %s)
     ORDER BY o.id DESC",
    $uid, $year, $now, $now
  ), ARRAY_A);
  if (!is_array($rows)) return array();
  $out = array();
  foreach ($rows as $row) {
    $seg = sanitize_key((string) ($row['target_segment_slug'] ?? ''));
    if ($seg !== '' && function_exists('zabilo_crm_get_segment_member_ids')) {
      $seg_ids = array_map('absint', (array) zabilo_crm_get_segment_member_ids($seg, 5000));
      if (!in_array($uid, $seg_ids, true)) continue;
    }
    $out[] = $row;
  }
  return $out;
}
