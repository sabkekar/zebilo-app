<?php
/**
 * Zabilo Loyalty Club — Phase 3 Event Hooks, Cron Workers & Isolated Test Sandbox
 */

if (!defined('ABSPATH')) {
  exit;
}

add_action('woocommerce_order_status_completed', function ($order_id) {
  if (!function_exists('wc_get_order')) return;
  $order = wc_get_order(absint($order_id));
  if (!($order instanceof WC_Order)) return;
  $uid = absint($order->get_customer_id());
  if ($uid <= 0) return;

  $settings = zabilo_get_loyalty_p3_settings();
  $wallet_used = max(0.0, (float) $order->get_meta('_zabilo_wallet_used'));
  $total = max(0.0, (float) $order->get_total()) + $wallet_used;
  $acct = zabilo_loyalty_get_account($uid);
  $orders_count = max(1, (int) ($acct['qualifyingOrders'] ?? 1));

  // Grant order-based lucky wheel tickets for active wheels that enable 'order'
  if (!empty($settings['wheel_enabled'])) {
    global $wpdb;
    $t = zabilo_loyalty_p3_tables();
    $wheels = $wpdb->get_results("SELECT id, ticket_sources_json, min_order_for_ticket FROM {$t['wheels']} WHERE is_active = 1", ARRAY_A);
    foreach ((array) $wheels as $w) {
      $srcs = json_decode((string) ($w['ticket_sources_json'] ?? '[]'), true);
      if (is_array($srcs) && in_array('order', $srcs, true) && $total >= (float) ($w['min_order_for_ticket'] ?? 0)) {
        zabilo_loyalty_grant_wheel_ticket($uid, (int) $w['id'], 'order', 'order_' . (int) $order->get_id(), 1);
      }
    }
  }

  if (!empty($settings['chain_missions_enabled'])) {
    zabilo_loyalty_advance_chain_missions($uid, 'order_count', 1, array('order_id' => (int) $order->get_id()));
    zabilo_loyalty_advance_chain_missions($uid, 'limited_time_order', 1, array('order_id' => (int) $order->get_id()));
  }
  if (!empty($settings['challenges_enabled'])) {
    zabilo_loyalty_record_challenge_contribution($uid, 'orders_count', 1);
  }
  if (!empty($settings['adv_referral_enabled'])) {
    zabilo_loyalty_settle_referral_reward($uid, (int) $order->get_id(), $total, 'completed');
  }
  if (!empty($settings['personalized_enabled'])) {
    zabilo_loyalty_check_auto_milestones($uid, $orders_count, $total);
  }
  if (!empty($settings['achievements_enabled']) && function_exists('zabilo_loyalty_evaluate_achievements')) {
    zabilo_loyalty_evaluate_achievements($uid, 0);
  }
  if (!empty($settings['badges_enabled']) && function_exists('zabilo_loyalty_evaluate_badges')) {
    zabilo_loyalty_evaluate_badges($uid, 0);
  }
}, 40);

add_action('woocommerce_order_status_refunded', function ($order_id) {
  if (!function_exists('wc_get_order')) return;
  $order = wc_get_order(absint($order_id));
  if (!($order instanceof WC_Order)) return;
  if ($order->get_meta('_zabilo_loyalty_p3_rolled_back') === '1') return;
  $uid = absint($order->get_customer_id());
  if ($uid > 0 && function_exists('zabilo_loyalty_rollback_chain_progress')) {
    zabilo_loyalty_rollback_chain_progress($uid, 1);
    $order->update_meta_data('_zabilo_loyalty_p3_rolled_back', '1');
    $order->save();
  }
}, 40);

add_action('user_register', function ($user_id) {
  $settings = zabilo_get_loyalty_p3_settings();
  $uid = absint($user_id);
  if ($uid <= 0 || empty($settings['wheel_enabled'])) return;
  global $wpdb;
  $t = zabilo_loyalty_p3_tables();
  $wheels = $wpdb->get_results("SELECT id, ticket_sources_json FROM {$t['wheels']} WHERE is_active = 1", ARRAY_A);
  foreach ((array) $wheels as $w) {
    $srcs = json_decode((string) ($w['ticket_sources_json'] ?? '[]'), true);
    if (is_array($srcs) && in_array('signup', $srcs, true)) {
      zabilo_loyalty_grant_wheel_ticket($uid, (int) $w['id'], 'signup', 'signup_' . $uid, 1);
    }
  }
}, 40);

add_action('zabilo_cron_loyalty_phase3', function () {
  $t0 = microtime(true);
  $ok = true;
  $processed = 0;
  $err = '';
  try {
    if (function_exists('zabilo_loyalty_run_birthday_cron')) {
      $processed = (int) zabilo_loyalty_run_birthday_cron();
    }
  } catch (Throwable $e) {
    $ok = false;
    $err = $e->getMessage();
  }
  $dur = (int) round((microtime(true) - $t0) * 1000);
  if (function_exists('zabilo_loyalty_record_cron_run')) {
    zabilo_loyalty_record_cron_run('zabilo_cron_loyalty_phase3', $ok, $processed, $err, $dur);
  }
});

function zabilo_loyalty_p3_generate_sandbox() {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $now = current_time('mysql', true);

  $wid = zabilo_loyalty_save_wheel(array(
    'slug'                 => 'sandbox_lucky_wheel',
    'title'                => 'گردونه شانس آزمایشی زبیلو',
    'description'          => 'داده مصنوعی برای تست ایزوله گردونه شانس',
    'segments_count'       => 6,
    'spin_cost_points'     => 25,
    'ticket_sources'       => array('signup', 'order', 'mission'),
    'is_active'            => 1,
    'is_test'              => 1,
  ));
  if (!is_wp_error($wid) && $wid > 0) {
    $prizes = array(
      array('label' => '۵۰ امتیاز هدیه', 'color_hex' => '#0F7B33', 'prize_type' => 'points', 'prize_value' => 50, 'probability_weight' => 30),
      array('label' => 'کد تخفیف ۱۰٪', 'color_hex' => '#2563eb', 'prize_type' => 'coupon_percent', 'prize_value' => 10, 'probability_weight' => 15),
      array('label' => 'ارسال رایگان', 'color_hex' => '#7c3aed', 'prize_type' => 'free_shipping', 'prize_value' => 0, 'probability_weight' => 10),
      array('label' => 'شانس مجدد', 'color_hex' => '#d97706', 'prize_type' => 'free_spin', 'prize_value' => 1, 'probability_weight' => 15),
      array('label' => '۱۰۰ امتیاز ویژه', 'color_hex' => '#059669', 'prize_type' => 'bonus_points', 'prize_value' => 100, 'probability_weight' => 10),
      array('label' => 'پوچ (دفعه بعد!)', 'color_hex' => '#64748b', 'prize_type' => 'no_win', 'prize_value' => 0, 'probability_weight' => 20),
    );
    foreach ($prizes as $idx => $p) {
      zabilo_loyalty_save_wheel_prize(array_merge($p, array(
        'wheel_id'       => $wid,
        'position_index' => $idx,
        'stock_total'    => 100,
        'is_active'      => 1,
        'is_test'        => 1,
      )));
    }
  }

  zabilo_loyalty_save_occasion(array(
    'slug'          => 'sandbox_nowruz',
    'title'         => 'جشنواره آزمایشی نوروز',
    'occasion_kind' => 'nowruz',
    'reward_type'   => 'points',
    'reward_value'  => 120,
    'is_active'     => 1,
    'is_test'       => 1,
  ));

  zabilo_loyalty_save_challenge(array(
    'slug'         => 'sandbox_1000_orders',
    'title'        => 'چالش گروهی آزمایشی ۱۰۰۰ سفارش',
    'metric_type'  => 'orders_count',
    'goal_value'   => 1000,
    'reward_type'  => 'points',
    'reward_value' => 80,
    'is_active'    => 1,
    'is_test'      => 1,
  ));

  if (function_exists('zabilo_loyalty_save_achievement')) {
    zabilo_loyalty_save_achievement(array(
      'slug'           => 'sandbox_first_order',
      'title'          => 'اولین خرید آزمایشی',
      'description'    => 'تکمیل حداقل یک سفارش موفق',
      'icon_key'       => 'trophy',
      'condition_type' => 'orders_count',
      'target_value'   => 1,
      'reward_type'    => 'points',
      'reward_value'   => 50,
      'is_active'      => 1,
      'is_test'        => 1,
    ));
  }
  if (function_exists('zabilo_loyalty_save_badge')) {
    zabilo_loyalty_save_badge(array(
      'slug'           => 'sandbox_loyal_member',
      'title'          => 'عضو همراه آزمایشی',
      'description'    => 'نشان افتخار ماندگار برای اعضای فعال',
      'icon_key'       => 'award',
      'color_hex'      => '#0F7B33',
      'condition_type' => 'orders_count',
      'target_value'   => 1,
      'is_active'      => 1,
      'is_test'        => 1,
    ));
  }

  return array('ok' => true, 'wheelId' => is_numeric($wid) ? (int) $wid : 0, 'createdAt' => $now);
}

function zabilo_loyalty_p3_purge_sandbox() {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $removed = 0;
  foreach (array('wheel_spins', 'wheel_tickets', 'wheel_prizes', 'wheels', 'birthday_grants', 'occasion_grants', 'occasions', 'chain_progress', 'chain_missions', 'challenge_members', 'challenges', 'referral_events', 'personalized_grants', 'user_achievements', 'achievements', 'user_badges', 'badges') as $k) {
    $res = $wpdb->query("DELETE FROM {$t[$k]} WHERE is_test = 1");
    if ($res !== false) $removed += (int) $res;
  }
  return $removed;
}
