<?php
/**
 * Zabilo Loyalty Club — Phase 3 Birthday Rewards Engine
 * Server-side DOB validation, change-cooldown anti-abuse lock, tier-specific rewards,
 * and strict once-per-year issuance via UNIQUE (user_id, grant_year) + Cron.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_save_user_birthday($user_id, $year, $month, $day, $calendar_type = 'gregorian') {
  global $wpdb;
  $uid = absint($user_id);
  $y = (int) $year;
  $m = (int) $month;
  $d = (int) $day;
  $cal = $calendar_type === 'jalali' ? 'jalali' : 'gregorian';
  if ($uid <= 0) {
    return new WP_Error('invalid_user', 'کاربر نامعتبر است.', array('status' => 400));
  }
  if ($cal === 'jalali') {
    if ($y < 1300 || $y > 1404 || $m < 1 || $m > 12 || $d < 1 || $d > ($m <= 6 ? 31 : 30)) {
      return new WP_Error('invalid_dob', 'تاریخ تولد شمسی نامعتبر است.', array('status' => 400));
    }
  } else {
    if ($y < 1920 || $y > (int) gmdate('Y') - 5 || !checkdate($m, $d, $y)) {
      return new WP_Error('invalid_dob', 'تاریخ تولد میلادی نامعتبر است.', array('status' => 400));
    }
  }

  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $settings = zabilo_get_loyalty_p3_settings();
  $existing = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$t['birthdays']} WHERE user_id = %d LIMIT 1", $uid), ARRAY_A);
  $now = current_time('mysql', true);

  if (is_array($existing)) {
    if ((int) $existing['birth_year'] === $y && (int) $existing['birth_month'] === $m && (int) $existing['birth_day'] === $d) {
      return array('ok' => true, 'unchanged' => true);
    }
    $max_changes = (int) ($settings['birthday_max_changes'] ?? 1);
    if ((int) $existing['changes_count'] >= $max_changes) {
      return new WP_Error('dob_locked', 'تغییر مجدد تاریخ تولد مجاز نیست. در صورت نیاز با پشتیبانی تماس بگیرید.', array('status' => 403));
    }
    $cooldown_days = (int) ($settings['birthday_allow_change_days'] ?? 180);
    if (!empty($existing['last_changed_at']) && (time() - strtotime($existing['last_changed_at'] . ' UTC')) < ($cooldown_days * DAY_IN_SECONDS)) {
      return new WP_Error('dob_cooldown', sprintf('تغییر تاریخ تولد هر %d روز یک‌بار مجاز است.', $cooldown_days), array('status' => 403));
    }
    $wpdb->update($t['birthdays'], array(
      'birth_year'      => $y,
      'birth_month'     => $m,
      'birth_day'       => $d,
      'calendar_type'   => $cal,
      'changes_count'   => (int) $existing['changes_count'] + 1,
      'last_changed_at' => $now,
      'updated_at'      => $now,
    ), array('user_id' => $uid));
  } else {
    $wpdb->insert($t['birthdays'], array(
      'user_id'         => $uid,
      'birth_year'      => $y,
      'birth_month'     => $m,
      'birth_day'       => $d,
      'calendar_type'   => $cal,
      'changes_count'   => 0,
      'last_changed_at' => null,
      'updated_at'      => $now,
    ));
  }
  return array('ok' => true, 'year' => $y, 'month' => $m, 'day' => $d, 'calendarType' => $cal);
}

function zabilo_loyalty_grant_birthday_reward($user_id, $grant_year = 0, $is_test = 0) {
  global $wpdb;
  $uid = absint($user_id);
  $year = $grant_year > 0 ? (int) $grant_year : (int) gmdate('Y');
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['birthday_enabled']) && !$is_test) {
    return array('ok' => false, 'reason' => 'disabled');
  }
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();

  $tier_info = function_exists('zabilo_loyalty_get_user_tier_info') ? zabilo_loyalty_get_user_tier_info($uid) : null;
  $rank = (int) ($tier_info['currentTier']['rankOrder'] ?? 1);
  $slug = (string) ($tier_info['currentTier']['slug'] ?? 'bronze');
  if ($rank < (int) ($settings['birthday_min_tier_rank'] ?? 1)) {
    return array('ok' => false, 'reason' => 'tier_too_low');
  }

  $exists = $wpdb->get_var($wpdb->prepare(
    "SELECT id FROM {$t['birthday_grants']} WHERE user_id = %d AND grant_year = %d LIMIT 1",
    $uid, $year
  ));
  if ($exists) {
    return array('ok' => true, 'duplicate' => true);
  }

  $rtype = (string) ($settings['birthday_reward_type'] ?? 'points');
  $pts = 0;
  $coupon = null;
  $disc_est = 0;
  $tier_map = is_array($settings['birthday_tier_map'] ?? null) ? $settings['birthday_tier_map'] : array();

  if ($rtype === 'points' || $rtype === 'tier_special') {
    $pts = (int) ($tier_map[$slug] ?? ($settings['birthday_bonus_points'] ?? 100));
    if ($pts > 0) {
      zabilo_loyalty_credit_points($uid, $pts, sprintf('هدیه تولد باشگاه مشتریان (%d)', $year), 'tier_bonus', array(
        'source'          => 'birthday',
        'idempotency_key' => 'bday_' . $uid . '_' . $year,
      ));
    }
  } elseif (in_array($rtype, array('coupon_percent', 'coupon_fixed', 'free_shipping'), true)) {
    $val = (int) ($settings['birthday_coupon_value'] ?? 10);
    $coupon = $is_test
      ? 'BDAY-TEST-' . $year
      : zabilo_loyalty_p3_issue_wc_coupon('BDAY', $rtype, $val, (int) ($settings['birthday_expiry_days'] ?? 14), 0, 'کد هدیه تولد زبیلو');
    if ($rtype === 'coupon_fixed') $disc_est = $val;
  } elseif ($rtype === 'free_spin') {
    $w = $wpdb->get_var("SELECT id FROM {$t['wheels']} WHERE is_active = 1 ORDER BY id ASC LIMIT 1");
    if ($w && function_exists('zabilo_loyalty_grant_wheel_ticket')) {
      zabilo_loyalty_grant_wheel_ticket($uid, (int) $w, 'birthday', 'bday_' . $year, 1, $is_test);
    }
  }

  $wpdb->query($wpdb->prepare(
    "INSERT IGNORE INTO {$t['birthday_grants']} (user_id, grant_year, reward_type, points_awarded, coupon_code, discount_estimate_toman, is_test, created_at)
     VALUES (%d, %d, %s, %d, %s, %d, %d, %s)",
    $uid, $year, $rtype, $pts, $coupon, $disc_est, $is_test ? 1 : 0, current_time('mysql', true)
  ));
  if ((int) $wpdb->rows_affected !== 1) {
    return array('ok' => true, 'duplicate' => true);
  }
  return array('ok' => true, 'duplicate' => false, 'pointsAwarded' => $pts, 'couponCode' => $coupon);
}

function zabilo_loyalty_run_birthday_cron() {
  global $wpdb;
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['birthday_enabled'])) return 0;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $m = (int) gmdate('n');
  $d = (int) gmdate('j');
  $y = (int) gmdate('Y');
  $uids = $wpdb->get_col($wpdb->prepare(
    "SELECT user_id FROM {$t['birthdays']} WHERE calendar_type = 'gregorian' AND birth_month = %d AND birth_day = %d LIMIT 200",
    $m, $d
  ));
  $granted = 0;
  foreach ((array) $uids as $uid_raw) {
    $res = zabilo_loyalty_grant_birthday_reward(absint($uid_raw), $y, 0);
    if (is_array($res) && !empty($res['ok']) && empty($res['duplicate'])) {
      $granted++;
    }
  }
  return $granted;
}
