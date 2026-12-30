<?php
/**
 * Zabilo Loyalty Club — Phase 3 Honorary Badges Engine
 * Earned badges persist permanently on the user profile even if membership tier decreases later.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_badge_condition_labels() {
  return array(
    'orders_count'         => 'تعداد خرید موفق',
    'total_earned_points'  => 'مجموع امتیاز کسب‌شده',
    'reach_tier_rank'      => 'رسیدن به سطح عضویت',
    'missions_completed'   => 'تکمیل مأموریت‌ها',
    'successful_referrals' => 'دعوت موفق دوستان',
    'discounts_used'       => 'استفاده از تخفیف/جایزه',
    'manual'               => 'اعطای دستی توسط مدیریت',
  );
}

function zabilo_loyalty_save_badge($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();

  $title = sanitize_text_field((string) ($raw['title'] ?? ''));
  if ($title === '') {
    return new WP_Error('invalid_badge', 'عنوان نشان افتخار الزامی است.');
  }
  $slug = sanitize_key((string) ($raw['slug'] ?? ''));
  if ($slug === '') {
    $slug = 'badge_' . substr(md5($title . microtime(true)), 0, 8);
  }
  $conds = zabilo_loyalty_badge_condition_labels();
  $cond = sanitize_key((string) ($raw['condition_type'] ?? 'orders_count'));
  if (!isset($conds[$cond])) $cond = 'orders_count';

  $color = sanitize_hex_color((string) ($raw['color_hex'] ?? '#0F7B33'));
  if (!$color) $color = '#0F7B33';

  $data = array(
    'slug'           => $slug,
    'title'          => mb_substr($title, 0, 120),
    'description'    => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'icon_key'       => sanitize_key((string) ($raw['icon_key'] ?? 'award')) ?: 'award',
    'color_hex'      => $color,
    'condition_type' => $cond,
    'target_value'   => max(1, (int) ($raw['target_value'] ?? 1)),
    'is_active'      => !empty($raw['is_active']) ? 1 : 0,
    'is_test'        => !empty($raw['is_test']) ? 1 : 0,
    'updated_at'     => current_time('mysql', true),
  );

  $id = absint($raw['id'] ?? 0);
  if ($id > 0) {
    $wpdb->update($t['badges'], $data, array('id' => $id));
    return $id;
  }
  $data['created_at'] = current_time('mysql', true);
  $ok = $wpdb->insert($t['badges'], $data);
  if ($ok === false) {
    return new WP_Error('badge_save_failed', 'خطا در ذخیره نشان افتخار.');
  }
  return (int) $wpdb->insert_id;
}

function zabilo_loyalty_grant_badge($user_id, $badge_id, $source = 'auto', $is_test = 0) {
  global $wpdb;
  $uid = absint($user_id);
  $bid = absint($badge_id);
  if ($uid <= 0 || $bid <= 0) return false;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $wpdb->query($wpdb->prepare(
    "INSERT IGNORE INTO {$t['user_badges']} (badge_id, user_id, source, is_test, earned_at)
     VALUES (%d, %d, %s, %d, %s)",
    $bid, $uid, sanitize_key($source) ?: 'auto', $is_test ? 1 : 0, current_time('mysql', true)
  ));
  return (int) $wpdb->rows_affected === 1;
}

function zabilo_loyalty_evaluate_badges($user_id, $is_test = 0) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return 0;
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['badges_enabled']) && !$is_test) return 0;

  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $metrics = function_exists('zabilo_loyalty_compute_user_metrics')
    ? zabilo_loyalty_compute_user_metrics($uid)
    : array();

  $rows = $wpdb->get_results("SELECT * FROM {$t['badges']} WHERE is_active = 1 AND condition_type <> 'manual' ORDER BY id ASC", ARRAY_A);
  $granted = 0;
  foreach ((array) $rows as $b) {
    $cond = (string) ($b['condition_type'] ?? 'orders_count');
    $target = max(1, (int) ($b['target_value'] ?? 1));
    if ((int) ($metrics[$cond] ?? 0) >= $target) {
      if (zabilo_loyalty_grant_badge($uid, (int) $b['id'], 'auto', $is_test)) {
        $granted++;
      }
    }
  }
  return $granted;
}

function zabilo_loyalty_get_user_badges($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();

  // Earned badges remain visible permanently even if user's tier drops or badge becomes inactive later
  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT b.*, ub.earned_at, ub.source
     FROM {$t['badges']} b
     LEFT JOIN {$t['user_badges']} ub ON (ub.badge_id = b.id AND ub.user_id = %d)
     WHERE b.is_active = 1 OR ub.id IS NOT NULL
     ORDER BY (ub.earned_at IS NOT NULL) DESC, b.id ASC",
    $uid
  ), ARRAY_A);

  $out = array();
  foreach ((array) $rows as $r) {
    $earned = !empty($r['earned_at']);
    $out[] = array(
      'id'          => (int) $r['id'],
      'title'       => (string) $r['title'],
      'description' => (string) ($r['description'] ?? ''),
      'iconKey'     => (string) ($r['icon_key'] ?? 'award'),
      'colorHex'    => (string) ($r['color_hex'] ?? '#0F7B33'),
      'earned'      => $earned,
      'earnedAt'    => $earned ? gmdate('c', strtotime((string) $r['earned_at'] . ' UTC')) : null,
      'permanent'   => true,
    );
  }
  return $out;
}
