<?php
/**
 * Zabilo Phase 3 — Smart CRM Event Hooks & Cron Workers
 * Lightweight single-user updates on order/register events; heavy batch syncs run strictly via Cron.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_handle_order_completed($order_id) {
  $settings = zabilo_get_crm_settings();
  if (empty($settings['enabled']) || !function_exists('wc_get_order')) {
    return;
  }
  $order = wc_get_order(absint($order_id));
  if (!($order instanceof WC_Order)) {
    return;
  }
  $uid = absint($order->get_customer_id());
  if ($uid <= 0) {
    return;
  }

  $profile = null;
  if (!empty($settings['intelligence_enabled']) && function_exists('zabilo_crm_recompute_user_profile')) {
    $profile = zabilo_crm_recompute_user_profile($uid);
  }

  $wallet_used = max(0.0, (float) $order->get_meta('_zabilo_wallet_used'));
  $order_total = max(0.0, (float) $order->get_total()) + $wallet_used;

  if (!empty($settings['winback_enabled']) && function_exists('zabilo_crm_attribute_winback_conversion')) {
    zabilo_crm_attribute_winback_conversion($uid, (int) $order->get_id(), $order_total);
  }

  if (!empty($settings['automations_enabled']) && function_exists('zabilo_crm_trigger_event')) {
    $ctx = array('order_id' => (int) $order->get_id(), 'order_amount' => (int) round($order_total));
    if (is_array($profile) && (int) ($profile['successful_orders'] ?? 0) === 1) {
      zabilo_crm_trigger_event('first_order', $uid, 'first_order_' . (int) $order->get_id(), $ctx);
    } else {
      zabilo_crm_trigger_event('order_completed', $uid, 'order_' . (int) $order->get_id(), $ctx);
    }
  }
}

function zabilo_crm_handle_order_negative_status($order_id) {
  $settings = zabilo_get_crm_settings();
  if (empty($settings['enabled']) || empty($settings['intelligence_enabled']) || !function_exists('wc_get_order')) {
    return;
  }
  $order = wc_get_order(absint($order_id));
  if (!($order instanceof WC_Order)) {
    return;
  }
  $uid = absint($order->get_customer_id());
  if ($uid > 0 && function_exists('zabilo_crm_recompute_user_profile')) {
    zabilo_crm_recompute_user_profile($uid);
  }
}

function zabilo_crm_handle_user_register($user_id) {
  $settings = zabilo_get_crm_settings();
  if (empty($settings['enabled'])) {
    return;
  }
  $uid = absint($user_id);
  if ($uid <= 0) {
    return;
  }
  if (!empty($settings['intelligence_enabled']) && function_exists('zabilo_crm_recompute_user_profile')) {
    zabilo_crm_recompute_user_profile($uid);
  }
  if (!empty($settings['automations_enabled']) && function_exists('zabilo_crm_trigger_event')) {
    zabilo_crm_trigger_event('user_registered', $uid, 'user_reg_' . $uid);
  }
}

add_action('woocommerce_order_status_completed', 'zabilo_crm_handle_order_completed', 30);
add_action('woocommerce_order_status_cancelled', 'zabilo_crm_handle_order_negative_status', 30);
add_action('woocommerce_order_status_failed', 'zabilo_crm_handle_order_negative_status', 30);
add_action('woocommerce_order_status_refunded', 'zabilo_crm_handle_order_negative_status', 30);
add_action('user_register', 'zabilo_crm_handle_user_register', 30);

// Optional bridge hooks from Loyalty Phase 2 events (graceful no-op if automations disabled)
add_action('zabilo_loyalty_tier_upgraded', function ($user_id, $new_tier_slug) {
  $settings = zabilo_get_crm_settings();
  if (!empty($settings['enabled']) && !empty($settings['automations_enabled']) && function_exists('zabilo_crm_trigger_event')) {
    zabilo_crm_trigger_event('tier_upgrade', absint($user_id), 'tier_' . sanitize_key((string) $new_tier_slug) . '_' . gmdate('Y_m'));
  }
}, 20, 2);

add_action('zabilo_loyalty_mission_completed', function ($user_id, $mission_id) {
  $settings = zabilo_get_crm_settings();
  if (!empty($settings['enabled']) && !empty($settings['automations_enabled']) && function_exists('zabilo_crm_trigger_event')) {
    zabilo_crm_trigger_event('mission_completed', absint($user_id), 'mission_' . absint($mission_id));
  }
}, 20, 2);

add_action('zabilo_loyalty_reward_redeemed', function ($user_id, $redemption_id) {
  $settings = zabilo_get_crm_settings();
  if (!empty($settings['enabled']) && !empty($settings['automations_enabled']) && function_exists('zabilo_crm_trigger_event')) {
    zabilo_crm_trigger_event('reward_redeemed', absint($user_id), 'reward_' . absint($redemption_id));
  }
}, 20, 2);

// Scheduled batch CRM profile sync (hourly)
add_action('zabilo_cron_crm_sync', function () {
  $settings = zabilo_get_crm_settings();
  if (empty($settings['enabled']) || empty($settings['intelligence_enabled'])) {
    return;
  }
  $batch = max(10, min(500, (int) ($settings['sync_batch_size'] ?? 100)));
  if (function_exists('zabilo_crm_sync_batch_profiles')) {
    zabilo_crm_sync_batch_profiles($batch);
  }
});

// Scheduled automation delay queue + win-back enrollment (every 5 min)
add_action('zabilo_cron_crm_automations', function () {
  $settings = zabilo_get_crm_settings();
  if (empty($settings['enabled'])) {
    return;
  }
  if (!empty($settings['automations_enabled']) && function_exists('zabilo_crm_run_automation_cron')) {
    zabilo_crm_run_automation_cron();
  }
  if (!empty($settings['winback_enabled']) && function_exists('zabilo_crm_run_winback_cron')) {
    zabilo_crm_run_winback_cron(max(10, min(100, (int) ($settings['automation_batch_size'] ?? 50))));
  }
});
