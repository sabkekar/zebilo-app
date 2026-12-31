<?php
/**
 * Zabilo Loyalty Club — Phase 3 Achievements Engine
 * Evaluates user milestones strictly server-side and awards points via the central Ledger.
 * Unique per (achievement_id, user_id) to guarantee zero duplicate awards.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_achievement_condition_labels() {
  return array(
    'orders_count'         => 'تعداد خرید موفق',
    'total_earned_points'  => 'مجموع امتیاز کسب‌شده',
    'reach_tier_rank'      => 'رسیدن به سطح عضویت',
    'missions_completed'   => 'تکمیل مأموریت‌ها',
    'successful_referrals' => 'دعوت موفق دوستان',
    'rewards_redeemed'     => 'دریافت جوایز فروشگاه',
    'wheel_spins'          => 'چرخش گردونه شانس',
    'campaigns_joined'     => 'مشارکت در کمپین‌ها',
  );
}

function zabilo_loyalty_save_achievement($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();

  $title = sanitize_text_field((string) ($raw['title'] ?? ''));
  if ($title === '') {
    return new WP_Error('invalid_achievement', 'عنوان دستاورد الزامی است.');
  }
  $slug = sanitize_key((string) ($raw['slug'] ?? ''));
  if ($slug === '') {
    $slug = 'ach_' . substr(md5($title . microtime(true)), 0, 8);
  }
  $conds = zabilo_loyalty_achievement_condition_labels();
  $cond = sanitize_key((string) ($raw['condition_type'] ?? 'orders_count'));
  if (!isset($conds[$cond])) $cond = 'orders_count';

  $rtype = sanitize_key((string) ($raw['reward_type'] ?? 'points'));
  if (!in_array($rtype, array('points', 'coupon_percent', 'coupon_fixed', 'free_shipping', 'free_spin', 'none'), true)) {
    $rtype = 'points';
  }

  $data = array(
    'slug'            => $slug,
    'title'           => mb_substr($title, 0, 140),
    'description'     => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'icon_key'        => sanitize_key((string) ($raw['icon_key'] ?? 'trophy')) ?: 'trophy',
    'image_url'       => esc_url_raw((string) ($raw['image_url'] ?? '')),
    'condition_type'  => $cond,
    'target_value'    => max(1, (int) ($raw['target_value'] ?? 1)),
    'reward_type'     => $rtype,
    'reward_value'    => max(0, (int) ($raw['reward_value'] ?? 0)),
    'is_active'       => !empty($raw['is_active']) ? 1 : 0,
    'is_test'         => !empty($raw['is_test']) ? 1 : 0,
    'updated_at'      => current_time('mysql', true),
  );

  $id = absint($raw['id'] ?? 0);
  if ($id > 0) {
    $wpdb->update($t['achievements'], $data, array('id' => $id));
    return $id;
  }
  $data['created_at'] = current_time('mysql', true);
  $ok = $wpdb->insert($t['achievements'], $data);
  if ($ok === false) {
    return new WP_Error('ach_save_failed', 'خطا در ذخیره دستاورد.');
  }
  return (int) $wpdb->insert_id;
}

function zabilo_loyalty_compute_user_metrics($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $acct = function_exists('zabilo_loyalty_get_account') ? zabilo_loyalty_get_account($uid) : array();
  $tier = function_exists('zabilo_loyalty_get_user_tier_info') ? zabilo_loyalty_get_user_tier_info($uid) : array();

  $spins = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$t['wheel_spins']} WHERE user_id = %d", $uid));
  $refs = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$t['referral_events']} WHERE referrer_user_id = %d AND status = 'rewarded'", $uid));
  $chains = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$t['chain_progress']} WHERE user_id = %d AND is_completed = 1", $uid));

  $redeems = 0;
  $missions_done = $chains;
  if (function_exists('zabilo_loyalty_tables')) {
    $pt = zabilo_loyalty_tables();
    if (!empty($pt['redemptions'])) {
      $redeems = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$pt['redemptions']} WHERE user_id = %d", $uid));
    }
    if (!empty($pt['mission_progress'])) {
      $missions_done += (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$pt['mission_progress']} WHERE user_id = %d AND is_completed = 1", $uid));
    }
  }

  return array(
    'orders_count'         => (int) ($acct['qualifyingOrders'] ?? 0),
    'total_earned_points'  => (int) ($acct['totalEarned'] ?? $acct['lifetimeEarned'] ?? $acct['pointsBalance'] ?? 0),
    'reach_tier_rank'      => (int) ($tier['currentTier']['rankOrder'] ?? 1),
    'missions_completed'   => $missions_done,
    'successful_referrals' => $refs,
    'rewards_redeemed'     => $redeems,
    'wheel_spins'          => $spins,
    'campaigns_joined'     => $spins + $chains,
    'discounts_used'       => $redeems,
  );
}

function zabilo_loyalty_evaluate_achievements($user_id, $is_test = 0) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return 0;
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['achievements_enabled']) && !$is_test) return 0;

  $lock = zabilo_loyalty_acquire_named_lock('ach_' . $uid, 5);
  if ($lock === false) return 0;

  try {
    zabilo_ensure_loyalty_phase3_tables();
    $t = zabilo_loyalty_p3_tables();
    $metrics = zabilo_loyalty_compute_user_metrics($uid);
    $rows = $wpdb->get_results("SELECT * FROM {$t['achievements']} WHERE is_active = 1 ORDER BY id ASC", ARRAY_A);
    $unlocked = 0;

    foreach ((array) $rows as $ach) {
      $aid = (int) $ach['id'];
      $cond = (string) ($ach['condition_type'] ?? 'orders_count');
      $target = max(1, (int) ($ach['target_value'] ?? 1));
      $cur = (int) ($metrics[$cond] ?? 0);
      if ($cur < $target) continue;

      $wpdb->query($wpdb->prepare(
        "INSERT IGNORE INTO {$t['user_achievements']} (achievement_id, user_id, points_awarded, coupon_code, is_test, unlocked_at)
         VALUES (%d, %d, 0, NULL, %d, %s)",
        $aid, $uid, $is_test ? 1 : 0, current_time('mysql', true)
      ));
      if ((int) $wpdb->rows_affected !== 1) continue;

      $ua_id = (int) $wpdb->insert_id;
      $pts = 0;
      $coupon = null;
      $rtype = (string) ($ach['reward_type'] ?? 'points');
      $rval = (int) ($ach['reward_value'] ?? 0);
      if ($rtype === 'points' && $rval > 0) {
        $c_res = zabilo_loyalty_credit_points($uid, $rval, 'دستاورد: ' . (string) $ach['title'], 'reward', array(
          'source'          => 'achievement',
          'idempotency_key' => 'ach_' . $aid . '_' . $uid,
        ));
        if (is_wp_error($c_res)) {
          $wpdb->delete($t['user_achievements'], array('id' => $ua_id));
          continue;
        }
        $pts = $rval;
      } elseif (in_array($rtype, array('coupon_percent', 'coupon_fixed', 'free_shipping'), true) && !$is_test) {
        $coupon = zabilo_loyalty_p3_issue_wc_coupon('ACH', $rtype, $rval, 21, 0, 'دستاورد: ' . (string) $ach['title']);
        if (!$coupon) {
          $wpdb->delete($t['user_achievements'], array('id' => $ua_id));
          continue;
        }
      } elseif ($rtype === 'free_spin' && $rval > 0 && function_exists('zabilo_loyalty_grant_wheel_ticket')) {
        $w = $wpdb->get_var("SELECT id FROM {$t['wheels']} WHERE is_active = 1 ORDER BY id ASC LIMIT 1");
        if ($w) zabilo_loyalty_grant_wheel_ticket($uid, (int) $w, 'achievement', 'ach_' . $aid . '_' . $uid, $rval, $is_test);
      }

      if ($pts > 0 || $coupon !== null) {
        $wpdb->update($t['user_achievements'], array(
          'points_awarded' => $pts,
          'coupon_code'    => $coupon,
        ), array('id' => $ua_id));
      }
      $unlocked++;
    }
    return $unlocked;
  } finally {
    zabilo_loyalty_release_lock($lock);
  }
}

function zabilo_loyalty_get_user_achievements($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $metrics = zabilo_loyalty_compute_user_metrics($uid);

  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT a.*, ua.unlocked_at, ua.points_awarded, ua.coupon_code
     FROM {$t['achievements']} a
     LEFT JOIN {$t['user_achievements']} ua ON (ua.achievement_id = a.id AND ua.user_id = %d)
     WHERE a.is_active = 1
     ORDER BY (ua.unlocked_at IS NOT NULL) DESC, a.id ASC",
    $uid
  ), ARRAY_A);

  $out = array();
  foreach ((array) $rows as $r) {
    $cond = (string) ($r['condition_type'] ?? 'orders_count');
    $target = max(1, (int) ($r['target_value'] ?? 1));
    $cur = (int) ($metrics[$cond] ?? 0);
    $unlocked = !empty($r['unlocked_at']);
    $out[] = array(
      'id'              => (int) $r['id'],
      'title'           => (string) $r['title'],
      'description'     => (string) ($r['description'] ?? ''),
      'iconKey'         => (string) ($r['icon_key'] ?? 'trophy'),
      'imageUrl'        => (string) ($r['image_url'] ?? ''),
      'conditionType'   => $cond,
      'targetValue'     => $target,
      'currentValue'    => min($target, $cur),
      'progressPercent' => $unlocked ? 100 : (int) min(99, round(($cur / $target) * 100)),
      'rewardType'      => (string) ($r['reward_type'] ?? 'points'),
      'rewardValue'     => (int) ($r['reward_value'] ?? 0),
      'unlocked'        => $unlocked,
      'unlockedAt'      => $unlocked ? gmdate('c', strtotime((string) $r['unlocked_at'] . ' UTC')) : null,
      'couponCode'      => $r['coupon_code'] ?? null,
    );
  }
  return $out;
}
