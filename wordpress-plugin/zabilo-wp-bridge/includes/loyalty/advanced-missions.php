<?php
/**
 * Zabilo Loyalty Club — Phase 3 Advanced & Sequential Chain Missions
 * Supports ordered multi-step missions, server-side progression, final reward payout
 * through the central ledger, and safe rollback on order refund.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_chain_step_types() {
  return array(
    'order_count'        => 'تکمیل تعداد مشخص سفارش',
    'category_qty'       => 'خرید چند محصول از یک دسته‌بندی',
    'distinct_days'      => 'خرید در چند روز متفاوت',
    'limited_time_order' => 'خرید در بازه زمانی محدود',
    'spin_wheel'         => 'شرکت در گردونه شانس',
    'refer_friends'      => 'معرفی موفق دوست',
    'redeem_reward'      => 'استفاده از جایزه دریافتی',
    'tier_upgrade'       => 'رسیدن به سطح جدید',
    'complete_missions'  => 'تکمیل چند مأموریت مستقل',
  );
}

function zabilo_loyalty_save_chain_mission($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $title = sanitize_text_field((string) ($raw['title'] ?? ''));
  if ($title === '') return new WP_Error('invalid_chain', 'عنوان مأموریت زنجیره‌ای الزامی است.');
  $slug = sanitize_key((string) ($raw['slug'] ?? '')) ?: ('chain_' . substr(md5($title . microtime(true)), 0, 8));
  $data = array(
    'slug'               => mb_substr($slug, 0, 64),
    'title'              => mb_substr($title, 0, 120),
    'description'        => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'final_reward_type'  => in_array(($raw['final_reward_type'] ?? ''), array('points', 'free_spin', 'coupon_fixed'), true) ? (string) $raw['final_reward_type'] : 'points',
    'final_reward_value' => max(0, (int) ($raw['final_reward_value'] ?? 0)),
    'min_tier_rank'      => max(1, (int) ($raw['min_tier_rank'] ?? 1)),
    'max_completions'    => max(1, (int) ($raw['max_completions'] ?? 1)),
    'starts_at'          => zabilo_loyalty_p3_norm_dt($raw['starts_at'] ?? ''),
    'ends_at'            => zabilo_loyalty_p3_norm_dt($raw['ends_at'] ?? ''),
    'is_active'          => !empty($raw['is_active']) ? 1 : 0,
    'is_test'            => !empty($raw['is_test']) ? 1 : 0,
    'created_at'         => current_time('mysql', true),
  );
  $wpdb->insert($t['chain_missions'], $data);
  $cid = (int) $wpdb->insert_id;

  if ($cid > 0 && !empty($raw['steps_json'])) {
    $steps = json_decode(wp_unslash((string) $raw['steps_json']), true);
    if (is_array($steps)) {
      $allowed = array_keys(zabilo_loyalty_chain_step_types());
      $order = 1;
      foreach ($steps as $st) {
        if (!is_array($st)) continue;
        $stype = sanitize_key((string) ($st['step_type'] ?? 'order_count'));
        if (!in_array($stype, $allowed, true)) continue;
        $wpdb->insert($t['chain_steps'], array(
          'chain_id'       => $cid,
          'step_order'     => $order++,
          'title'          => mb_substr(sanitize_text_field((string) ($st['title'] ?? 'مرحله ' . ($order - 1))), 0, 120),
          'step_type'      => $stype,
          'target_value'   => max(1, (int) ($st['target_value'] ?? 1)),
          'step_points'    => max(0, (int) ($st['step_points'] ?? 0)),
          'condition_json' => wp_json_encode($st['condition'] ?? array()),
        ));
      }
    }
  }
  return $cid;
}

/**
 * Advance sequential chain missions server-side for an event type.
 * Strictly enforces step order — step N+1 cannot advance until step N completes.
 */
function zabilo_loyalty_advance_chain_missions($user_id, $event_type, $amount = 1, $context = array()) {
  global $wpdb;
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['chain_missions_enabled'])) return 0;
  $uid = absint($user_id);
  $delta = max(1, (int) $amount);
  if ($uid <= 0) return 0;

  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $now = current_time('mysql', true);

  $chains = $wpdb->get_results($wpdb->prepare(
    "SELECT * FROM {$t['chain_missions']}
     WHERE is_active = 1
       AND (starts_at IS NULL OR starts_at <= %s)
       AND (ends_at IS NULL OR ends_at >= %s)",
    $now, $now
  ), ARRAY_A);

  $advanced = 0;
  foreach ((array) $chains as $chain) {
    $cid = (int) $chain['id'];
    $lock = zabilo_loyalty_acquire_named_lock('chain_' . $cid . '_' . $uid, 5);
    if ($lock === false) continue;

    try {
      $prog = $wpdb->get_row($wpdb->prepare(
        "SELECT * FROM {$t['chain_progress']} WHERE chain_id = %d AND user_id = %d LIMIT 1",
        $cid, $uid
      ), ARRAY_A);
      if (is_array($prog) && !empty($prog['is_completed'])) continue;

      $curr_order = is_array($prog) ? max(1, (int) $prog['current_step_order']) : 1;
      $curr_val = is_array($prog) ? max(0, (int) $prog['step_progress_value']) : 0;
      $done_steps = is_array($prog) ? (json_decode((string) ($prog['completed_steps_json'] ?? '[]'), true) ?: array()) : array();

      $step = $wpdb->get_row($wpdb->prepare(
        "SELECT * FROM {$t['chain_steps']} WHERE chain_id = %d AND step_order = %d LIMIT 1",
        $cid, $curr_order
      ), ARRAY_A);
      if (!is_array($step) || (string) $step['step_type'] !== (string) $event_type) continue;

      $new_val = $curr_val + $delta;
      $is_done = 0;
      $reward_paid = 0;

      if ($new_val >= (int) $step['target_value']) {
        $done_steps[] = $curr_order;
        if ((int) $step['step_points'] > 0) {
          zabilo_loyalty_credit_points($uid, (int) $step['step_points'], sprintf('تکمیل مرحله %d مأموریت %s', $curr_order, $chain['title']), 'mission', array(
            'source'          => 'chain_mission',
            'reference_type'  => 'chain_step',
            'reference_id'    => (int) $step['id'],
            'idempotency_key' => 'chain_' . $cid . '_s' . $curr_order . '_u' . $uid,
          ));
        }
        $next_step = $wpdb->get_var($wpdb->prepare(
          "SELECT id FROM {$t['chain_steps']} WHERE chain_id = %d AND step_order = %d LIMIT 1",
          $cid, $curr_order + 1
        ));
        if ($next_step) {
          $curr_order++;
          $new_val = 0;
        } else {
          $is_done = 1;
          $reward_paid = 1;
          $fv = max(0, (int) $chain['final_reward_value']);
          if ($chain['final_reward_type'] === 'points' && $fv > 0) {
            zabilo_loyalty_credit_points($uid, $fv, 'پاداش نهایی مأموریت زنجیره‌ای: ' . $chain['title'], 'mission', array(
              'source'          => 'chain_mission',
              'reference_type'  => 'chain_final',
              'reference_id'    => $cid,
              'idempotency_key' => 'chain_final_' . $cid . '_u' . $uid,
            ));
          } elseif ($chain['final_reward_type'] === 'free_spin') {
            $wid = (int) $wpdb->get_var("SELECT id FROM {$t['wheels']} WHERE is_active = 1 ORDER BY id ASC LIMIT 1");
            if ($wid > 0 && function_exists('zabilo_loyalty_grant_wheel_ticket')) {
              zabilo_loyalty_grant_wheel_ticket($uid, $wid, 'mission', 'chain_final_' . $cid, 1);
            }
          } elseif ($chain['final_reward_type'] === 'coupon_fixed' && $fv > 0 && empty($chain['is_test'])) {
            zabilo_loyalty_p3_issue_wc_coupon('CHN', 'coupon_fixed', $fv, 21, 0, 'پاداش نهایی مأموریت: ' . $chain['title']);
          }
        }
      }

      if (is_array($prog)) {
        $wpdb->update($t['chain_progress'], array(
          'current_step_order'   => $curr_order,
          'step_progress_value'  => $new_val,
          'completed_steps_json' => wp_json_encode(array_values(array_unique($done_steps))),
          'is_completed'         => $is_done,
          'reward_paid'          => $reward_paid,
          'completed_at'         => $is_done ? $now : null,
          'updated_at'           => $now,
        ), array('id' => (int) $prog['id']));
      } else {
        $wpdb->query($wpdb->prepare(
          "INSERT IGNORE INTO {$t['chain_progress']} (chain_id, user_id, current_step_order, step_progress_value, completed_steps_json, is_completed, reward_paid, completed_at, is_test, updated_at)
           VALUES (%d, %d, %d, %d, %s, %d, %d, %s, %d, %s)",
          $cid,
          $uid,
          $curr_order,
          $new_val,
          wp_json_encode(array_values(array_unique($done_steps))),
          $is_done,
          $reward_paid,
          $is_done ? $now : null,
          !empty($chain['is_test']) ? 1 : 0,
          $now
        ));
      }
      $advanced++;
    } finally {
      zabilo_loyalty_release_lock($lock);
    }
  }
  return $advanced;
}

/**
 * Roll back progress on incomplete chain steps when an order is refunded/cancelled.
 */
function zabilo_loyalty_rollback_chain_progress($user_id, $amount = 1) {
  global $wpdb;
  $t = zabilo_loyalty_p3_tables();
  $wpdb->query($wpdb->prepare(
    "UPDATE {$t['chain_progress']}
     SET step_progress_value = GREATEST(0, CAST(step_progress_value AS SIGNED) - %d),
         updated_at = %s
     WHERE user_id = %d AND is_completed = 0",
    max(1, (int) $amount),
    current_time('mysql', true),
    absint($user_id)
  ));
}

function zabilo_loyalty_get_user_chain_missions($user_id) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $uid = absint($user_id);
  $chains = $wpdb->get_results("SELECT * FROM {$t['chain_missions']} WHERE is_active = 1 ORDER BY id DESC", ARRAY_A);
  $out = array();
  foreach ((array) $chains as $c) {
    $cid = (int) $c['id'];
    $steps = $wpdb->get_results($wpdb->prepare("SELECT * FROM {$t['chain_steps']} WHERE chain_id = %d ORDER BY step_order ASC", $cid), ARRAY_A);
    $prog = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$t['chain_progress']} WHERE chain_id = %d AND user_id = %d LIMIT 1", $cid, $uid), ARRAY_A);
    $out[] = array(
      'id'               => $cid,
      'title'            => (string) $c['title'],
      'description'      => (string) ($c['description'] ?? ''),
      'finalRewardType'  => (string) $c['final_reward_type'],
      'finalRewardValue' => (int) $c['final_reward_value'],
      'currentStepOrder' => is_array($prog) ? (int) $prog['current_step_order'] : 1,
      'stepProgress'     => is_array($prog) ? (int) $prog['step_progress_value'] : 0,
      'isCompleted'      => is_array($prog) && !empty($prog['is_completed']),
      'completedSteps'   => is_array($prog) ? (json_decode((string) ($prog['completed_steps_json'] ?? '[]'), true) ?: array()) : array(),
      'steps'            => array_map(function ($s) {
        return array(
          'stepOrder'   => (int) $s['step_order'],
          'title'       => (string) $s['title'],
          'stepType'    => (string) $s['step_type'],
          'targetValue' => (int) $s['target_value'],
          'stepPoints'  => (int) $s['step_points'],
        );
      }, (array) $steps),
    );
  }
  return $out;
}
