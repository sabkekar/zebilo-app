<?php
/**
 * Zabilo Loyalty Club — Phase 3 Events Calendar Aggregator
 * Aggregates upcoming & active occasions, campaigns, missions, community challenges, wheels, and expiring rewards.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_get_calendar_events($user_id = 0) {
  global $wpdb;
  $uid = absint($user_id);
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $now = current_time('mysql', true);
  $events = array();

  // 1. Wheels
  $wheels = $wpdb->get_results("SELECT id, title, description, starts_at, ends_at FROM {$t['wheels']} WHERE is_active = 1 LIMIT 20", ARRAY_A);
  foreach ((array) $wheels as $w) {
    $events[] = array(
      'id'          => 'wheel_' . (int) $w['id'],
      'kind'        => 'wheel',
      'kindLabel'   => 'گردونه شانس',
      'title'       => (string) $w['title'],
      'description' => (string) ($w['description'] ?? ''),
      'startsAt'    => !empty($w['starts_at']) ? gmdate('c', strtotime((string) $w['starts_at'] . ' UTC')) : null,
      'endsAt'      => !empty($w['ends_at']) ? gmdate('c', strtotime((string) $w['ends_at'] . ' UTC')) : null,
      'status'      => (!empty($w['starts_at']) && $w['starts_at'] > $now) ? 'upcoming' : 'active',
    );
  }

  // 2. Occasions
  $occs = $wpdb->get_results("SELECT id, title, description, starts_at, ends_at FROM {$t['occasions']} WHERE is_active = 1 LIMIT 30", ARRAY_A);
  foreach ((array) $occs as $o) {
    $events[] = array(
      'id'          => 'occ_' . (int) $o['id'],
      'kind'        => 'occasion',
      'kindLabel'   => 'جایزه مناسبتی',
      'title'       => (string) $o['title'],
      'description' => (string) ($o['description'] ?? ''),
      'startsAt'    => !empty($o['starts_at']) ? gmdate('c', strtotime((string) $o['starts_at'] . ' UTC')) : null,
      'endsAt'      => !empty($o['ends_at']) ? gmdate('c', strtotime((string) $o['ends_at'] . ' UTC')) : null,
      'status'      => (!empty($o['starts_at']) && $o['starts_at'] > $now) ? 'upcoming' : 'active',
    );
  }

  // 3. Community Challenges
  $chs = $wpdb->get_results("SELECT id, title, description, starts_at, ends_at FROM {$t['challenges']} WHERE is_active = 1 LIMIT 20", ARRAY_A);
  foreach ((array) $chs as $c) {
    $events[] = array(
      'id'          => 'ch_' . (int) $c['id'],
      'kind'        => 'challenge',
      'kindLabel'   => 'چالش گروهی',
      'title'       => (string) $c['title'],
      'description' => (string) ($c['description'] ?? ''),
      'startsAt'    => !empty($c['starts_at']) ? gmdate('c', strtotime((string) $c['starts_at'] . ' UTC')) : null,
      'endsAt'      => !empty($c['ends_at']) ? gmdate('c', strtotime((string) $c['ends_at'] . ' UTC')) : null,
      'status'      => (!empty($c['starts_at']) && $c['starts_at'] > $now) ? 'upcoming' : 'active',
    );
  }

  // 4. Chain Missions
  $chains = $wpdb->get_results("SELECT id, title, description, starts_at, ends_at FROM {$t['chain_missions']} WHERE is_active = 1 LIMIT 20", ARRAY_A);
  foreach ((array) $chains as $m) {
    $events[] = array(
      'id'          => 'chain_' . (int) $m['id'],
      'kind'        => 'mission',
      'kindLabel'   => 'مأموریت زنجیره‌ای',
      'title'       => (string) $m['title'],
      'description' => (string) ($m['description'] ?? ''),
      'startsAt'    => !empty($m['starts_at']) ? gmdate('c', strtotime((string) $m['starts_at'] . ' UTC')) : null,
      'endsAt'      => !empty($m['ends_at']) ? gmdate('c', strtotime((string) $m['ends_at'] . ' UTC')) : null,
      'status'      => (!empty($m['starts_at']) && $m['starts_at'] > $now) ? 'upcoming' : 'active',
    );
  }

  // 5. Phase 2 Campaigns
  $camps = array();
  if ($uid > 0 && function_exists('zabilo_loyalty_get_active_campaigns_for_user')) {
    $camps = (array) zabilo_loyalty_get_active_campaigns_for_user($uid);
  } elseif (function_exists('zabilo_loyalty_get_campaigns')) {
    $camps = (array) zabilo_loyalty_get_campaigns(true);
  }
  foreach ($camps as $camp) {
    $events[] = array(
      'id'          => 'camp_' . (int) ($camp['id'] ?? 0),
      'kind'        => 'campaign',
      'kindLabel'   => 'کمپین تشویقی',
      'title'       => (string) ($camp['name'] ?? ''),
      'description' => (string) ($camp['description'] ?? ''),
      'startsAt'    => $camp['startsAt'] ?? null,
      'endsAt'      => $camp['endsAt'] ?? null,
      'status'      => 'active',
    );
  }

  // 6. Expiring reward redemptions for this user
  if ($uid > 0 && function_exists('zabilo_loyalty_tables')) {
    $pt = zabilo_loyalty_tables();
    if (!empty($pt['redemptions'])) {
      $reds = $wpdb->get_results($wpdb->prepare(
        "SELECT id, reward_title, coupon_code, expires_at FROM {$pt['redemptions']} WHERE user_id = %d AND expires_at IS NOT NULL AND expires_at >= %s ORDER BY expires_at ASC LIMIT 10",
        $uid, $now
      ), ARRAY_A);
      foreach ((array) $reds as $rd) {
        $events[] = array(
          'id'          => 'exp_' . (int) $rd['id'],
          'kind'        => 'expiry',
          'kindLabel'   => 'مهلت استفاده جایزه',
          'title'       => 'انقضای ' . (string) ($rd['reward_title'] ?? 'جایزه'),
          'description' => !empty($rd['coupon_code']) ? ('کد: ' . (string) $rd['coupon_code']) : '',
          'startsAt'    => null,
          'endsAt'      => gmdate('c', strtotime((string) $rd['expires_at'] . ' UTC')),
          'status'      => 'expiring',
        );
      }
    }
  }

  usort($events, function ($a, $b) {
    $ta = strtotime((string) ($a['endsAt'] ?: $a['startsAt'] ?: '2099-01-01')) ?: PHP_INT_MAX;
    $tb = strtotime((string) ($b['endsAt'] ?: $b['startsAt'] ?: '2099-01-01')) ?: PHP_INT_MAX;
    return $ta <=> $tb;
  });

  return $events;
}
