<?php
/**
 * Zabilo Loyalty Club — Phase 3 Unified History & Admin-Managed Rules Center
 * NOTE: Unified history is strictly a read-only aggregation view and NEVER replaces the central Ledger.
 */

if (!defined('ABSPATH')) {
  exit;
}

define('ZABILO_LOYALTY_RULES_CENTER_OPTION', 'zabilo_loyalty_rules_center_v1');

function zabilo_loyalty_default_rules_center() {
  return array(
    array('key' => 'earn', 'title' => 'نحوه کسب امتیاز', 'body' => 'امتیاز خرید فقط پس از تکمیل نهایی سفارش محاسبه و در حساب باشگاه مشتریان ثبت می‌شود.'),
    array('key' => 'spend', 'title' => 'نحوه مصرف امتیاز', 'body' => 'امتیازها کاملاً مستقل از کیف پول هستند و می‌توان آن‌ها را در سبد خرید یا فروشگاه جوایز استفاده کرد.'),
    array('key' => 'tiers', 'title' => 'شرایط سطح‌بندی', 'body' => 'ارتقای سطح عضویت بر اساس خرید واجد شرایط یا امتیاز کسب‌شده انجام می‌شود و مزایای هر سطح به‌صورت شفاف نمایش داده می‌شود.'),
    array('key' => 'rewards', 'title' => 'شرایط دریافت جوایز', 'body' => 'کدهای تخفیف صادرشده فقط برای یک‌بار مصرف و تا تاریخ انقضای اعلام‌شده معتبرند.'),
    array('key' => 'wheel', 'title' => 'قوانین گردونه شانس', 'body' => 'قرعه‌کشی کاملاً تصادفی و سمت سرور انجام می‌شود و شانس چرخش پس از تأیید نتیجه کسر خواهد شد.'),
    array('key' => 'missions', 'title' => 'مأموریت‌ها و دستاوردها', 'body' => 'پیشرفت مأموریت‌های زنجیره‌ای فقط از طریق سفارش‌های معتبر محاسبه می‌شود و در صورت بازپرداخت اصلاح می‌گردد.'),
    array('key' => 'referral', 'title' => 'دعوت از دوستان', 'body' => 'معرفی خود و حساب‌های تکراری مجاز نیست. پاداش دعوت پس از تکمیل شرط تعیین‌شده در سرور صادر می‌شود.'),
    array('key' => 'occasions', 'title' => 'جوایز تولد و مناسبت‌ها', 'body' => 'پاداش تولد سالی یک‌بار صادر می‌شود و تغییر مکرر تاریخ تولد دارای محدودیت زمانی است.'),
    array('key' => 'expiry', 'title' => 'شرایط انقضای امتیاز', 'body' => 'مدت اعتبار هر امتیاز مطابق تنظیمات فعال باشگاه مشتریان در تاریخچه تراکنش‌ها درج می‌شود.'),
  );
}

function zabilo_loyalty_get_rules_center() {
  $saved = get_option(ZABILO_LOYALTY_RULES_CENTER_OPTION, array());
  $defaults = zabilo_loyalty_default_rules_center();
  if (!is_array($saved) || empty($saved)) {
    return $defaults;
  }
  $map = array();
  foreach ($saved as $row) {
    if (is_array($row) && !empty($row['key'])) {
      $map[sanitize_key((string) $row['key'])] = array(
        'key'   => sanitize_key((string) $row['key']),
        'title' => sanitize_text_field((string) ($row['title'] ?? '')),
        'body'  => sanitize_textarea_field((string) ($row['body'] ?? '')),
      );
    }
  }
  $out = array();
  foreach ($defaults as $d) {
    $k = $d['key'];
    if (isset($map[$k]) && $map[$k]['body'] !== '') {
      $out[] = array(
        'key'   => $k,
        'title' => $map[$k]['title'] !== '' ? $map[$k]['title'] : $d['title'],
        'body'  => $map[$k]['body'],
      );
    } else {
      $out[] = $d;
    }
  }
  return $out;
}

function zabilo_loyalty_save_rules_center($raw_rules) {
  $defaults = zabilo_loyalty_default_rules_center();
  $clean = array();
  foreach ($defaults as $d) {
    $k = $d['key'];
    $body = sanitize_textarea_field((string) wp_unslash($raw_rules[$k] ?? $d['body']));
    $clean[] = array(
      'key'   => $k,
      'title' => $d['title'],
      'body'  => $body !== '' ? $body : $d['body'],
    );
  }
  update_option(ZABILO_LOYALTY_RULES_CENTER_OPTION, $clean, true);
  return $clean;
}

function zabilo_loyalty_get_unified_history($user_id, $category = 'all', $limit = 50) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return array();
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $cat = sanitize_key((string) $category);
  if ($cat === '') $cat = 'all';
  $safe_limit = max(1, min(100, (int) $limit));
  $items = array();

  // 1. Ledger transactions (earned/spent/rewards)
  if (function_exists('zabilo_loyalty_get_transactions')) {
    $txs = zabilo_loyalty_get_transactions($uid, 40, 0, '');
    foreach ((array) $txs as $tx) {
      $pts = (int) ($tx['points'] ?? 0);
      $tx_cat = $pts >= 0 ? 'earn' : 'spend';
      if (($tx['type'] ?? '') === 'redeem') $tx_cat = 'reward';
      $items[] = array(
        'id'        => 'tx_' . ($tx['id'] ?? md5(json_encode($tx))),
        'category'  => $tx_cat,
        'title'     => (string) ($tx['reason'] ?? 'تراکنش امتیاز'),
        'detail'    => ($pts >= 0 ? '+' : '') . $pts . ' امتیاز',
        'status'    => 'ثبت‌شده در دفتر کل',
        'createdAt' => (string) ($tx['createdAt'] ?? gmdate('c')),
      );
    }
  }

  // 2. Lucky wheel spins
  $spins = $wpdb->get_results($wpdb->prepare(
    "SELECT spin_uid, prize_label, coupon_code, created_at FROM {$t['wheel_spins']} WHERE user_id = %d ORDER BY id DESC LIMIT 20",
    $uid
  ), ARRAY_A);
  foreach ((array) $spins as $sp) {
    $items[] = array(
      'id'        => 'spin_' . $sp['spin_uid'],
      'category'  => 'wheel',
      'title'     => 'گردونه شانس: ' . (string) $sp['prize_label'],
      'detail'    => !empty($sp['coupon_code']) ? ('کد: ' . (string) $sp['coupon_code']) : '',
      'status'    => 'تأیید‌شده',
      'createdAt' => gmdate('c', strtotime((string) $sp['created_at'] . ' UTC')),
    );
  }

  // 3. Birthday grants
  $bdays = $wpdb->get_results($wpdb->prepare(
    "SELECT id, grant_year, points_awarded, coupon_code, created_at FROM {$t['birthday_grants']} WHERE user_id = %d ORDER BY id DESC LIMIT 5",
    $uid
  ), ARRAY_A);
  foreach ((array) $bdays as $bd) {
    $items[] = array(
      'id'        => 'bday_' . $bd['id'],
      'category'  => 'birthday',
      'title'     => 'پاداش تولد سال ' . (int) $bd['grant_year'],
      'detail'    => (int) $bd['points_awarded'] > 0 ? ('+' . (int) $bd['points_awarded'] . ' امتیاز') : (string) ($bd['coupon_code'] ?? ''),
      'status'    => 'دریافت‌شده',
      'createdAt' => gmdate('c', strtotime((string) $bd['created_at'] . ' UTC')),
    );
  }

  // 4. Occasion grants
  $occs = $wpdb->get_results($wpdb->prepare(
    "SELECT og.id, o.title, og.points_awarded, og.coupon_code, og.created_at
     FROM {$t['occasion_grants']} og
     LEFT JOIN {$t['occasions']} o ON o.id = og.occasion_id
     WHERE og.user_id = %d ORDER BY og.id DESC LIMIT 15",
    $uid
  ), ARRAY_A);
  foreach ((array) $occs as $oc) {
    $items[] = array(
      'id'        => 'occ_' . $oc['id'],
      'category'  => 'occasion',
      'title'     => 'مناسبت: ' . (string) ($oc['title'] ?: 'جایزه مناسبتی'),
      'detail'    => (int) $oc['points_awarded'] > 0 ? ('+' . (int) $oc['points_awarded'] . ' امتیاز') : (string) ($oc['coupon_code'] ?? ''),
      'status'    => 'دریافت‌شده',
      'createdAt' => gmdate('c', strtotime((string) $oc['created_at'] . ' UTC')),
    );
  }

  // 5. Achievements & Badges
  $achs = $wpdb->get_results($wpdb->prepare(
    "SELECT ua.id, a.title, ua.points_awarded, ua.unlocked_at
     FROM {$t['user_achievements']} ua
     LEFT JOIN {$t['achievements']} a ON a.id = ua.achievement_id
     WHERE ua.user_id = %d ORDER BY ua.id DESC LIMIT 20",
    $uid
  ), ARRAY_A);
  foreach ((array) $achs as $ac) {
    $items[] = array(
      'id'        => 'ach_' . $ac['id'],
      'category'  => 'achievement',
      'title'     => 'دستاورد: ' . (string) ($ac['title'] ?: ''),
      'detail'    => (int) $ac['points_awarded'] > 0 ? ('+' . (int) $ac['points_awarded'] . ' امتیاز') : 'باز شده',
      'status'    => 'تکمیل‌شده',
      'createdAt' => gmdate('c', strtotime((string) $ac['unlocked_at'] . ' UTC')),
    );
  }

  $badges = $wpdb->get_results($wpdb->prepare(
    "SELECT ub.id, b.title, ub.earned_at
     FROM {$t['user_badges']} ub
     LEFT JOIN {$t['badges']} b ON b.id = ub.badge_id
     WHERE ub.user_id = %d ORDER BY ub.id DESC LIMIT 20",
    $uid
  ), ARRAY_A);
  foreach ((array) $badges as $bg) {
    $items[] = array(
      'id'        => 'badge_' . $bg['id'],
      'category'  => 'achievement',
      'title'     => 'نشان افتخار: ' . (string) ($bg['title'] ?: ''),
      'detail'    => 'نشان ماندگار',
      'status'    => 'دریافت‌شده',
      'createdAt' => gmdate('c', strtotime((string) $bg['earned_at'] . ' UTC')),
    );
  }

  // 6. Referrals
  $refs = $wpdb->get_results($wpdb->prepare(
    "SELECT id, status, referrer_points_paid, created_at FROM {$t['referral_events']} WHERE referrer_user_id = %d ORDER BY id DESC LIMIT 15",
    $uid
  ), ARRAY_A);
  foreach ((array) $refs as $rf) {
    $items[] = array(
      'id'        => 'ref_' . $rf['id'],
      'category'  => 'referral',
      'title'     => 'دعوت از دوست',
      'detail'    => (int) $rf['referrer_points_paid'] > 0 ? ('+' . (int) $rf['referrer_points_paid'] . ' امتیاز') : '',
      'status'    => $rf['status'] === 'rewarded' ? 'موفق' : 'در انتظار تکمیل',
      'createdAt' => gmdate('c', strtotime((string) $rf['created_at'] . ' UTC')),
    );
  }

  // 7. Challenges
  $chms = $wpdb->get_results($wpdb->prepare(
    "SELECT cm.id, c.title, cm.reward_claimed, cm.joined_at
     FROM {$t['challenge_members']} cm
     LEFT JOIN {$t['challenges']} c ON c.id = cm.challenge_id
     WHERE cm.user_id = %d ORDER BY cm.id DESC LIMIT 15",
    $uid
  ), ARRAY_A);
  foreach ((array) $chms as $cm) {
    $items[] = array(
      'id'        => 'ch_' . $cm['id'],
      'category'  => 'challenge',
      'title'     => 'چالش گروهی: ' . (string) ($cm['title'] ?: ''),
      'detail'    => !empty($cm['reward_claimed']) ? 'پاداش دریافت شد' : 'در حال مشارکت',
      'status'    => !empty($cm['reward_claimed']) ? 'تکمیل‌شده' : 'فعال',
      'createdAt' => gmdate('c', strtotime((string) $cm['joined_at'] . ' UTC')),
    );
  }

  if ($cat !== 'all') {
    $items = array_values(array_filter($items, function ($it) use ($cat) {
      return ($it['category'] ?? '') === $cat;
    }));
  }

  usort($items, function ($a, $b) {
    $ta = strtotime((string) ($a['createdAt'] ?? '')) ?: 0;
    $tb = strtotime((string) ($b['createdAt'] ?? '')) ?: 0;
    return $tb <=> $ta;
  });

  return array_slice($items, 0, $safe_limit);
}
