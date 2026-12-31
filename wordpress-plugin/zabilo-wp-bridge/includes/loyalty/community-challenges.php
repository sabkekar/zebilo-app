<?php
/**
 * Zabilo Loyalty Club — Phase 3 Community Challenges Module
 * Shared goals computed strictly from valid server-side events (never cancelled/refunded orders).
 * Each user can claim the final reward strictly once.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_save_challenge($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $title = sanitize_text_field((string) ($raw['title'] ?? ''));
  if ($title === '') return new WP_Error('invalid_challenge', 'عنوان چالش گروهی الزامی است.');
  $slug = sanitize_key((string) ($raw['slug'] ?? '')) ?: ('ch_' . substr(md5($title . microtime(true)), 0, 8));
  $metric = in_array(($raw['metric_type'] ?? ''), array('orders_count', 'category_qty', 'missions_completed'), true) ? (string) $raw['metric_type'] : 'orders_count';
  $rtype = in_array(($raw['reward_type'] ?? ''), array('points', 'free_spin', 'coupon_fixed'), true) ? (string) $raw['reward_type'] : 'points';
  $data = array(
    'slug'                => mb_substr($slug, 0, 64),
    'title'               => mb_substr($title, 0, 120),
    'description'         => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'image_url'           => esc_url_raw((string) ($raw['image_url'] ?? '')),
    'metric_type'         => $metric,
    'target_category_id'  => absint($raw['target_category_id'] ?? 0),
    'goal_value'          => max(1, (int) ($raw['goal_value'] ?? 100)),
    'target_segment_slug' => sanitize_key((string) ($raw['target_segment_slug'] ?? '')),
    'min_tier_rank'       => max(1, (int) ($raw['min_tier_rank'] ?? 1)),
    'max_participants'    => max(0, (int) ($raw['max_participants'] ?? 0)),
    'reward_type'         => $rtype,
    'reward_value'        => max(0, (int) ($raw['reward_value'] ?? 50)),
    'starts_at'           => zabilo_loyalty_p3_norm_dt($raw['starts_at'] ?? ''),
    'ends_at'             => zabilo_loyalty_p3_norm_dt($raw['ends_at'] ?? ''),
    'is_active'           => !empty($raw['is_active']) ? 1 : 0,
    'is_test'             => !empty($raw['is_test']) ? 1 : 0,
    'created_at'          => current_time('mysql', true),
  );
  $wpdb->insert($t['challenges'], $data);
  return (int) $wpdb->insert_id;
}

function zabilo_loyalty_record_challenge_contribution($user_id, $metric_type, $amount = 1) {
  global $wpdb;
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['challenges_enabled'])) return 0;
  $uid = absint($user_id);
  $delta = max(1, (int) $amount);
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $now = current_time('mysql', true);

  $challenges = $wpdb->get_results($wpdb->prepare(
    "SELECT * FROM {$t['challenges']}
     WHERE is_active = 1 AND metric_type = %s
       AND (starts_at IS NULL OR starts_at <= %s)
       AND (ends_at IS NULL OR ends_at >= %s)",
    sanitize_key((string) $metric_type), $now, $now
  ), ARRAY_A);

  $updated = 0;
  foreach ((array) $challenges as $ch) {
    $cid = (int) $ch['id'];
    $lock = zabilo_loyalty_acquire_named_lock('ch_c_' . $cid . '_' . $uid, 5);
    if ($lock === false) continue;

    try {
      $fresh_ch = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$t['challenges']} WHERE id = %d LIMIT 1", $cid), ARRAY_A);
      if (!is_array($fresh_ch)) continue;

      $member = $wpdb->get_row($wpdb->prepare(
        "SELECT * FROM {$t['challenge_members']} WHERE challenge_id = %d AND user_id = %d LIMIT 1",
        $cid, $uid
      ), ARRAY_A);
      if (!is_array($member)) {
        if ((int) $fresh_ch['max_participants'] > 0 && (int) $fresh_ch['participants_count'] >= (int) $fresh_ch['max_participants']) {
          continue;
        }
        $wpdb->query($wpdb->prepare(
          "INSERT IGNORE INTO {$t['challenge_members']} (challenge_id, user_id, contribution_value, reward_claimed, is_test, joined_at)
           VALUES (%d, %d, %d, 0, %d, %s)",
          $cid, $uid, $delta, !empty($fresh_ch['is_test']) ? 1 : 0, $now
        ));
        if ((int) $wpdb->rows_affected === 1) {
          $wpdb->query($wpdb->prepare(
            "UPDATE {$t['challenges']} SET participants_count = participants_count + 1 WHERE id = %d",
            $cid
          ));
        } else {
          $wpdb->query($wpdb->prepare(
            "UPDATE {$t['challenge_members']} SET contribution_value = contribution_value + %d WHERE challenge_id = %d AND user_id = %d",
            $delta, $cid, $uid
          ));
        }
      } else {
        $wpdb->query($wpdb->prepare(
          "UPDATE {$t['challenge_members']} SET contribution_value = contribution_value + %d WHERE id = %d",
          $delta, (int) $member['id']
        ));
      }

      $next_val = (int) $fresh_ch['current_value'] + $delta;
      $done = $next_val >= (int) $fresh_ch['goal_value'] ? 1 : 0;
      $wpdb->query($wpdb->prepare(
        "UPDATE {$t['challenges']} SET current_value = current_value + %d, is_completed = GREATEST(is_completed, %d) WHERE id = %d",
        $delta, $done, $cid
      ));
      $updated++;
    } finally {
      zabilo_loyalty_release_lock($lock);
    }
  }
  return $updated;
}

function zabilo_loyalty_claim_challenge_reward($user_id, $challenge_id) {
  global $wpdb;
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['challenges_enabled'])) {
    return new WP_Error('challenges_disabled', 'چالش‌های گروهی غیرفعال است.', array('status' => 403));
  }
  $uid = absint($user_id);
  $cid = absint($challenge_id);
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $lock = zabilo_loyalty_acquire_named_lock('ch_' . $cid . '_' . $uid, 5);
  if ($lock === false) return new WP_Error('busy', 'در حال پردازش درخواست دیگر.', array('status' => 429));

  try {
    $ch = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$t['challenges']} WHERE id = %d LIMIT 1", $cid), ARRAY_A);
    if (!is_array($ch) || empty($ch['is_completed'])) {
      return new WP_Error('not_completed', 'این چالش گروهی هنوز به هدف نهایی نرسیده است.', array('status' => 400));
    }
    $mem = $wpdb->get_row($wpdb->prepare(
      "SELECT * FROM {$t['challenge_members']} WHERE challenge_id = %d AND user_id = %d LIMIT 1",
      $cid, $uid
    ), ARRAY_A);
    if (!is_array($mem) || (int) $mem['contribution_value'] <= 0) {
      return new WP_Error('not_participant', 'برای دریافت جایزه باید در این چالش مشارکت داشته باشید.', array('status' => 403));
    }
    if (!empty($mem['reward_claimed'])) {
      return array('ok' => true, 'duplicate' => true);
    }

    $val = max(0, (int) $ch['reward_value']);
    $coupon = null;
    if ($ch['reward_type'] === 'points' && $val > 0) {
      $c_res = zabilo_loyalty_credit_points($uid, $val, 'پاداش چالش گروهی: ' . $ch['title'], 'campaign', array(
        'source'          => 'challenge',
        'reference_type'  => 'challenge',
        'reference_id'    => $cid,
        'idempotency_key' => 'ch_claim_' . $cid . '_u' . $uid,
      ));
      if (is_wp_error($c_res)) {
        return $c_res;
      }
    } elseif ($ch['reward_type'] === 'free_spin') {
      $wid = (int) $wpdb->get_var("SELECT id FROM {$t['wheels']} WHERE is_active = 1 ORDER BY id ASC LIMIT 1");
      if ($wid > 0 && function_exists('zabilo_loyalty_grant_wheel_ticket')) {
        zabilo_loyalty_grant_wheel_ticket($uid, $wid, 'mission', 'ch_claim_' . $cid, 1);
      }
    } elseif ($ch['reward_type'] === 'coupon_fixed' && $val > 0) {
      $coupon = !empty($ch['is_test'])
        ? ('CH-TEST-' . $cid)
        : zabilo_loyalty_p3_issue_wc_coupon('CHG', 'coupon_fixed', $val, 21, 0, 'پاداش چالش گروهی: ' . $ch['title']);
      if (!$coupon) {
        return new WP_Error('coupon_issue_failed', 'خطا در صدور کد تخفیف چالش گروهی.', array('status' => 500));
      }
    }
    $wpdb->update($t['challenge_members'], array(
      'reward_claimed' => 1,
      'claimed_at'     => current_time('mysql', true),
    ), array('id' => (int) $mem['id']));
    return array(
      'ok'            => true,
      'duplicate'     => false,
      'pointsAwarded' => $ch['reward_type'] === 'points' ? $val : 0,
      'couponCode'    => $coupon,
    );
  } finally {
    zabilo_loyalty_release_lock($lock);
  }
}

function zabilo_loyalty_get_challenges_for_user($user_id) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT c.*, COALESCE(m.contribution_value, 0) AS my_contribution, COALESCE(m.reward_claimed, 0) AS my_claimed
     FROM {$t['challenges']} c
     LEFT JOIN {$t['challenge_members']} m ON (m.challenge_id = c.id AND m.user_id = %d)
     WHERE c.is_active = 1
     ORDER BY c.is_completed ASC, c.id DESC",
    absint($user_id)
  ), ARRAY_A);
  $out = array();
  foreach ((array) $rows as $r) {
    $goal = max(1, (int) $r['goal_value']);
    $curr = max(0, (int) $r['current_value']);
    $out[] = array(
      'id'                => (int) $r['id'],
      'title'             => (string) $r['title'],
      'description'       => (string) ($r['description'] ?? ''),
      'metricType'        => (string) $r['metric_type'],
      'goalValue'         => $goal,
      'currentValue'      => $curr,
      'progressPercent'   => min(100, (int) round(($curr / $goal) * 100)),
      'participantsCount' => (int) $r['participants_count'],
      'rewardType'        => (string) $r['reward_type'],
      'rewardValue'       => (int) $r['reward_value'],
      'isCompleted'       => !empty($r['is_completed']),
      'myContribution'    => (int) $r['my_contribution'],
      'myClaimed'         => !empty($r['my_claimed']),
    );
  }
  return $out;
}
