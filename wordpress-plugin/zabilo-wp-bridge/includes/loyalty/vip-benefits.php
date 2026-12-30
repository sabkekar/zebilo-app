<?php
/**
 * Zabilo Loyalty Club — Phase 3 Extended VIP Benefits Module
 * Transparent, admin-configurable perks per tier (including exclusive wheel access,
 * visible spin-weight boost note, extra earn %, early campaign hours, special discounts).
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_get_all_vip_benefits() {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $rows = $wpdb->get_results("SELECT * FROM {$t['vip_benefits']} ORDER BY FIELD(tier_slug, 'bronze','silver','gold','platinum')", ARRAY_A);
  return is_array($rows) ? $rows : array();
}

function zabilo_loyalty_get_vip_benefits_for_tier($tier_slug) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $slug = sanitize_key((string) $tier_slug) ?: 'bronze';
  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT * FROM {$t['vip_benefits']} WHERE tier_slug = %s LIMIT 1",
    $slug
  ), ARRAY_A);
  return is_array($row) ? $row : array(
    'tier_slug'                    => $slug,
    'exclusive_wheel_access'       => 0,
    'spin_weight_boost_percent'    => 0,
    'spin_boost_transparency_note' => 'ضریب استاندارد گردونه',
    'extra_earn_percent'           => 0,
    'special_discount_percent'     => 0,
    'early_campaign_hours'         => 0,
    'exclusive_occasions'          => 0,
    'loyal_reward_note'            => '',
    'free_monthly_wheel_spins'     => 0,
  );
}

function zabilo_loyalty_save_vip_benefit($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $slug = sanitize_key((string) ($raw['tier_slug'] ?? ''));
  if ($slug === '') return false;
  $data = array(
    'tier_slug'                    => $slug,
    'exclusive_wheel_access'       => !empty($raw['exclusive_wheel_access']) ? 1 : 0,
    'spin_weight_boost_percent'    => max(0.0, min(100.0, (float) ($raw['spin_weight_boost_percent'] ?? 0))),
    'spin_boost_transparency_note' => mb_substr(sanitize_text_field((string) ($raw['spin_boost_transparency_note'] ?? '')), 0, 250),
    'extra_earn_percent'           => max(0.0, min(200.0, (float) ($raw['extra_earn_percent'] ?? 0))),
    'special_discount_percent'     => max(0.0, min(50.0, (float) ($raw['special_discount_percent'] ?? 0))),
    'early_campaign_hours'         => max(0, min(720, (int) ($raw['early_campaign_hours'] ?? 0))),
    'exclusive_occasions'          => !empty($raw['exclusive_occasions']) ? 1 : 0,
    'loyal_reward_note'            => mb_substr(sanitize_text_field((string) ($raw['loyal_reward_note'] ?? '')), 0, 250),
    'free_monthly_wheel_spins'     => max(0, min(30, (int) ($raw['free_monthly_wheel_spins'] ?? 0))),
    'updated_at'                   => current_time('mysql', true),
  );
  $wpdb->replace($t['vip_benefits'], $data);
  return true;
}
