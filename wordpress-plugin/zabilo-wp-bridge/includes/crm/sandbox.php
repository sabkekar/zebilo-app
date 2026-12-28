<?php
/**
 * Zabilo Phase 3 — Isolated Test Sandbox Data Generator & One-Click Cleanup
 * Generates synthetic CRM profiles (flagged is_test = 1) to safely verify RFM,
 * segmentation, churn detection, win-back, and automation WITHOUT touching real orders/wallet/loyalty.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_generate_test_sandbox($count = 30) {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $safe_count = max(5, min(200, (int) $count));
  $now = current_time('mysql', true);
  $settings = zabilo_get_crm_settings();

  // Deterministic synthetic user IDs in high reserved range (90000000+) — never collides with real wp_users!
  $base_uid = 90000000;
  $created = 0;

  for ($i = 1; $i <= $safe_count; $i++) {
    $uid = $base_uid + $i;
    $mod = $i % 5;
    if ($mod === 0) {
      // Champion / VIP
      $succ = 12 + ($i % 6); $spent = 14000000; $days = 5; $interval = 9.0; $disc = 1;
      $tier = 'platinum'; $pts = 1800; $missed = 0;
    } elseif ($mod === 1) {
      // New customer
      $succ = 1; $spent = 450000; $days = 6; $interval = 0.0; $disc = 0;
      $tier = 'bronze'; $pts = 45; $missed = 0;
    } elseif ($mod === 2) {
      // Churn risk / Cant lose them
      $succ = 7; $spent = 7500000; $days = 95; $interval = 18.0; $disc = 2;
      $tier = 'gold'; $pts = 620; $missed = 3;
    } elseif ($mod === 3) {
      // Critical inactive / Lost
      $succ = 4; $spent = 2100000; $days = 150; $interval = 25.0; $disc = 3;
      $tier = 'silver'; $pts = 120; $missed = 4;
    } else {
      // Active loyal
      $succ = 6; $spent = 4800000; $days = 16; $interval = 14.0; $disc = 2;
      $tier = 'silver'; $pts = 390; $missed = 0;
    }

    $r = zabilo_crm_score_recency($days, $settings['rfm_r_days']);
    $f = zabilo_crm_score_threshold_desc($succ, $settings['rfm_f_orders']);
    $m = zabilo_crm_score_threshold_desc($spent, $settings['rfm_m_toman']);
    $rfm_seg = zabilo_crm_classify_rfm_segment($r, $f, $m, $succ);
    $churn = zabilo_crm_evaluate_churn(array(
      'successful_orders'       => $succ,
      'days_since_last_order'   => $days,
      'avg_order_interval_days' => $interval,
      'missed_campaigns_count'  => $missed,
    ), $settings);

    $row = array(
      'user_id'                    => $uid,
      'total_orders'               => $succ + ($mod === 3 ? 1 : 0),
      'successful_orders'          => $succ,
      'cancelled_orders'           => ($mod === 3 ? 1 : 0),
      'total_spent'                => $spent,
      'avg_order_value'            => (int) round($spent / max(1, $succ)),
      'first_order_at'             => gmdate('Y-m-d H:i:s', time() - (($days + ($succ * 12)) * DAY_IN_SECONDS)),
      'last_order_at'              => gmdate('Y-m-d H:i:s', time() - ($days * DAY_IN_SECONDS)),
      'days_since_last_order'      => $days,
      'avg_order_interval_days'    => $interval,
      'orders_30d'                 => $days <= 30 ? 1 : 0,
      'orders_90d'                 => $days <= 90 ? min($succ, 3) : 0,
      'orders_180d'                => min($succ, 6),
      'favorite_category_ids_json' => wp_json_encode(array(15, 22)),
      'frequent_product_ids_json'  => wp_json_encode(array()),
      'discount_usage_count'       => $disc,
      'discount_total_toman'       => $disc * 50000,
      'loyalty_points_used'        => $mod === 0 ? 300 : 0,
      'campaign_interactions'      => $mod === 0 ? 4 : 1,
      'missed_campaigns_count'     => $missed,
      'rfm_r'                      => $r,
      'rfm_f'                      => $f,
      'rfm_m'                      => $m,
      'rfm_score'                  => $r . $f . $m,
      'rfm_segment'                => $rfm_seg,
      'activity_status'            => $churn['activity_status'],
      'churn_risk_level'           => $churn['churn_risk_level'],
      'churn_risk_score'           => $churn['churn_risk_score'],
      'churn_reason'               => $churn['churn_reason'],
      'recommended_action'         => $churn['recommended_action'],
      'tier_slug'                  => $tier,
      'points_balance'             => $pts,
      'marketing_opt_in'           => 1,
      'is_test'                    => 1,
      'synced_at'                  => $now,
    );

    $wpdb->replace($tables['profiles'], $row);
    $created++;
  }

  zabilo_crm_refresh_all_segments();
  return $created;
}

function zabilo_crm_purge_test_sandbox() {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();

  $removed = 0;
  foreach (array('segment_members', 'automation_logs', 'winback_enrollments', 'notifications', 'profiles', 'automations', 'winback_campaigns') as $tbl_key) {
    $res = $wpdb->query("DELETE FROM {$tables[$tbl_key]} WHERE is_test = 1");
    if ($res !== false) {
      $removed += (int) $res;
    }
  }
  $wpdb->query("DELETE FROM {$tables['segments']} WHERE is_test = 1");
  zabilo_crm_refresh_all_segments();
  return $removed;
}
