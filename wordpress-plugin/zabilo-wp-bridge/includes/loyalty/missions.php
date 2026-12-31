<?php
/**
 * Zabilo Loyalty Club — Phase 2 Missions & Challenges Engine
 * Strictly server-side progress tracking & idempotent reward payouts.
 * NO client-side "complete mission" endpoint is exposed anywhere.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_format_mission_row($row) {
  $cond = json_decode((string) ($row['condition_json'] ?? '{}'), true);
  $tiers = json_decode((string) ($row['eligible_tiers_json'] ?? '[]'), true);
  $s_ts = !empty($row['starts_at']) ? strtotime((string) $row['starts_at'] . ' UTC') : false;
  $e_ts = !empty($row['ends_at']) ? strtotime((string) $row['ends_at'] . ' UTC') : false;

  return array(
    'id'            => (int) ($row['id'] ?? 0),
    'slug'          => (string) ($row['slug'] ?? ''),
    'title'         => (string) ($row['title'] ?? ''),
    'description'   => (string) ($row['description'] ?? ''),
    'icon'          => (string) ($row['icon'] ?? 'target'),
    'imageUrl'      => (string) ($row['image_url'] ?? ''),
    'category'      => (string) ($row['category'] ?? 'once'),
    'missionType'   => (string) ($row['mission_type'] ?? 'order_count'),
    'targetValue'   => max(1, (int) ($row['target_value'] ?? 1)),
    'rewardPoints'  => max(0, (int) ($row['reward_points'] ?? 0)),
    'maxCompletions'=> max(1, (int) ($row['max_completions'] ?? 1)),
    'condition'     => is_array($cond) ? $cond : array(),
    'eligibleTiers' => is_array($tiers) ? array_values(array_map('sanitize_key', $tiers)) : array(),
    'startsAt'      => $s_ts ? gmdate('c', $s_ts) : null,
    'endsAt'        => $e_ts ? gmdate('c', $e_ts) : null,
    'isActive'      => !empty($row['is_active']),
  );
}

function zabilo_loyalty_get_period_key($category, $timestamp = null) {
  $ts = $timestamp !== null ? (int) $timestamp : time();
  $fmt = function ($pattern) use ($ts) {
    return function_exists('wp_date') ? (string) wp_date($pattern, $ts) : gmdate($pattern, $ts);
  };
  switch ((string) $category) {
    case 'daily':
      return $fmt('Y-m-d');
    case 'weekly':
      return $fmt('o-\WW');
    case 'monthly':
      return $fmt('Y-m');
    case 'seasonal':
      $q = (int) ceil(((int) $fmt('n')) / 3);
      return $fmt('Y') . '-Q' . $q;
    case 'exclusive':
    case 'once':
    default:
      return 'once';
  }
}

function zabilo_loyalty_get_missions($only_active = false) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $now_mysql = current_time('mysql', true);

  if ($only_active) {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT * FROM {$tables['missions']}
       WHERE is_active = 1
         AND (starts_at IS NULL OR starts_at <= %s)
         AND (ends_at IS NULL OR ends_at >= %s)
       ORDER BY id DESC",
      $now_mysql,
      $now_mysql
    ), ARRAY_A);
  } else {
    $rows = $wpdb->get_results(
      "SELECT * FROM {$tables['missions']} ORDER BY id DESC",
      ARRAY_A
    );
  }

  $out = array();
  foreach ((array) $rows as $row) {
    if (is_array($row)) {
      $out[] = zabilo_loyalty_format_mission_row($row);
    }
  }
  return $out;
}

function zabilo_loyalty_save_mission($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $id = absint($raw['id'] ?? 0);
  $title = sanitize_text_field((string) ($raw['title'] ?? ''));
  $slug = sanitize_key((string) ($raw['slug'] ?? ''));
  if ($slug === '' && $title !== '') {
    $slug = 'mission_' . substr(md5($title . '_' . microtime(true)), 0, 10);
  }
  if ($title === '' || $slug === '') {
    return new WP_Error('invalid_mission', 'عنوان مأموریت الزامی است.');
  }

  $allowed_cats = array('once', 'daily', 'weekly', 'monthly', 'seasonal', 'exclusive');
  $cat = sanitize_key((string) ($raw['category'] ?? 'once'));
  if (!in_array($cat, $allowed_cats, true)) {
    $cat = 'once';
  }
  $allowed_types = array('first_order', 'second_order', 'order_count', 'order_amount', 'category_purchase', 'campaign_order', 'comeback', 'referral');
  $type = sanitize_key((string) ($raw['mission_type'] ?? 'order_count'));
  if (!in_array($type, $allowed_types, true)) {
    $type = 'order_count';
  }

  $cond = array();
  if (!empty($raw['category_ids'])) {
    $cond['category_ids'] = zabilo_loyalty_parse_id_list($raw['category_ids']);
  }
  if (!empty($raw['min_order_amount'])) {
    $cond['min_order_amount'] = max(0, (int) $raw['min_order_amount']);
  }
  if (!empty($raw['inactivity_days'])) {
    $cond['inactivity_days'] = max(0, (int) $raw['inactivity_days']);
  }
  if (!empty($raw['campaign_id'])) {
    $cond['campaign_id'] = absint($raw['campaign_id']);
  }

  $tiers_raw = is_array($raw['eligible_tiers'] ?? null)
    ? $raw['eligible_tiers']
    : preg_split('/[\s,،;|]+/', (string) ($raw['eligible_tiers'] ?? ''));
  $tiers = array();
  foreach ((array) $tiers_raw as $t) {
    $st = sanitize_key((string) $t);
    if ($st !== '') {
      $tiers[$st] = $st;
    }
  }

  $now_mysql = current_time('mysql', true);
  $data = array(
    'slug'                => mb_substr($slug, 0, 64),
    'title'               => mb_substr($title, 0, 120),
    'description'         => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'icon'                => sanitize_key((string) ($raw['icon'] ?? 'target')) ?: 'target',
    'image_url'           => esc_url_raw((string) ($raw['image_url'] ?? '')),
    'category'            => $cat,
    'mission_type'        => $type,
    'target_value'        => max(1, (int) ($raw['target_value'] ?? 1)),
    'reward_points'       => max(0, min(100000, (int) ($raw['reward_points'] ?? 0))),
    'max_completions'     => max(1, min(100, (int) ($raw['max_completions'] ?? 1))),
    'condition_json'      => wp_json_encode($cond, JSON_UNESCAPED_UNICODE),
    'eligible_tiers_json' => wp_json_encode(array_values($tiers)),
    'starts_at'           => zabilo_loyalty_normalize_datetime_input($raw['starts_at'] ?? ''),
    'ends_at'             => zabilo_loyalty_normalize_datetime_input($raw['ends_at'] ?? ''),
    'is_active'           => !empty($raw['is_active']) ? 1 : 0,
    'updated_at'          => $now_mysql,
  );
  $formats = array('%s', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%d', '%s', '%s', '%s', '%s', '%d', '%s');

  if ($id > 0) {
    $ok = $wpdb->update($tables['missions'], $data, array('id' => $id), $formats, array('%d'));
    if ($ok === false) {
      return new WP_Error('mission_update_failed', 'خطا در به‌روزرسانی مأموریت.');
    }
    return $id;
  }

  $data['created_at'] = $now_mysql;
  $formats[] = '%s';
  $ok = $wpdb->insert($tables['missions'], $data, $formats);
  if ($ok === false) {
    return new WP_Error('mission_insert_failed', 'خطا در ایجاد مأموریت.');
  }
  return (int) $wpdb->insert_id;
}

function zabilo_loyalty_delete_mission($mission_id) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $mid = absint($mission_id);
  if ($mid <= 0) {
    return new WP_Error('invalid_mission_id', 'شناسه مأموریت نامعتبر است.');
  }
  $wpdb->delete($tables['mission_progress'], array('mission_id' => $mid), array('%d'));
  $wpdb->delete($tables['missions'], array('id' => $mid), array('%d'));
  return true;
}

function zabilo_loyalty_get_user_missions($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  $settings = zabilo_get_loyalty_settings();
  if (empty($settings['missions_enabled'])) {
    return array();
  }
  $tables = zabilo_loyalty_tables();
  $account = zabilo_loyalty_get_account($uid);
  $tier_slug = (string) ($account['tierSlug'] ?? 'bronze');
  $missions = zabilo_loyalty_get_missions(true);
  if (empty($missions)) {
    return array();
  }

  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT mission_id, period_key, progress_value, completions_count, is_completed, reward_paid, completed_at
     FROM {$tables['mission_progress']} WHERE user_id = %d",
    $uid
  ), ARRAY_A);
  $prog_map = array();
  foreach ((array) $rows as $r) {
    if (!is_array($r)) continue;
    $k = ((int) $r['mission_id']) . ':' . ((string) $r['period_key']);
    $prog_map[$k] = $r;
  }

  $out = array();
  foreach ($missions as $m) {
    if (!empty($m['eligibleTiers']) && !in_array($tier_slug, $m['eligibleTiers'], true)) {
      continue;
    }
    $period_key = zabilo_loyalty_get_period_key($m['category']);
    $p = $prog_map[$m['id'] . ':' . $period_key] ?? null;
    $progress_val = $p ? max(0, (int) $p['progress_value']) : 0;
    $target_val = max(1, (int) $m['targetValue']);
    $completions = $p ? max(0, (int) $p['completions_count']) : 0;
    $is_completed = ($p && !empty($p['is_completed'])) || ($completions >= (int) $m['maxCompletions']);
    $pct = min(100, (int) round(($progress_val / $target_val) * 100));
    if ($is_completed) {
      $pct = 100;
    }

    $out[] = array_merge($m, array(
      'periodKey'        => $period_key,
      'progressValue'    => min($target_val, $progress_val),
      'progressPercent'  => $pct,
      'completionsCount' => $completions,
      'isCompleted'      => $is_completed,
      'rewardPaid'       => $p ? !empty($p['reward_paid']) : false,
      'completedAt'      => ($p && !empty($p['completed_at'])) ? gmdate('c', strtotime((string) $p['completed_at'] . ' UTC')) : null,
    ));
  }
  return $out;
}

/**
 * Atomically increment mission progress & award reward points ONCE per completion period.
 */
function zabilo_loyalty_advance_mission_progress($user_id, $mission, $increment, $order_id = 0, $settings = null) {
  global $wpdb;
  $uid = absint($user_id);
  $inc = max(0, (int) $increment);
  if ($uid <= 0 || $inc <= 0 || !is_array($mission)) {
    return false;
  }
  $s = is_array($settings) ? $settings : zabilo_get_loyalty_settings();
  $tables = zabilo_loyalty_tables();
  $mid = (int) $mission['id'];
  $period_key = zabilo_loyalty_get_period_key($mission['category']);
  $target = max(1, (int) $mission['targetValue']);
  $max_comp = max(1, (int) $mission['maxCompletions']);
  $reward_pts = max(0, (int) $mission['rewardPoints']);
  $now_mysql = current_time('mysql', true);

  $lock_name = zabilo_loyalty_acquire_lock($uid, 5);
  if ($lock_name === false) {
    return false;
  }

  try {
    $wpdb->query($wpdb->prepare(
      "INSERT IGNORE INTO {$tables['mission_progress']} (user_id, mission_id, period_key, progress_value, completions_count, is_completed, reward_paid, last_order_id, updated_at)
       VALUES (%d, %d, %s, 0, 0, 0, 0, NULL, %s)",
      $uid,
      $mid,
      $period_key,
      $now_mysql
    ));

    $row = $wpdb->get_row($wpdb->prepare(
      "SELECT * FROM {$tables['mission_progress']} WHERE user_id = %d AND mission_id = %d AND period_key = %s LIMIT 1",
      $uid,
      $mid,
      $period_key
    ), ARRAY_A);
    if (!is_array($row)) {
      return false;
    }

    // Prevent double-counting the same order
    if ($order_id > 0 && !empty($row['last_order_id']) && (int) $row['last_order_id'] === (int) $order_id) {
      return false;
    }
    $completions = (int) ($row['completions_count'] ?? 0);
    if ($completions >= $max_comp) {
      return false;
    }

    $next_val = (int) ($row['progress_value'] ?? 0) + $inc;
    $did_complete = false;
    $reward_paid = (int) ($row['reward_paid'] ?? 0);
    $completed_at = !empty($row['completed_at']) ? (string) $row['completed_at'] : null;

    if ($next_val >= $target) {
      $completions++;
      $did_complete = true;
      $completed_at = $now_mysql;
      $next_val = ($completions < $max_comp) ? ($next_val - $target) : $target;
    }

    $is_done = ($completions >= $max_comp) ? 1 : 0;
    $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['mission_progress']} SET
        progress_value = %d,
        completions_count = %d,
        is_completed = %d,
        last_order_id = %s,
        completed_at = %s,
        updated_at = %s
      WHERE id = %d",
      $next_val,
      $completions,
      $is_done,
      $order_id > 0 ? (string) $order_id : null,
      $completed_at,
      $now_mysql,
      (int) $row['id']
    ));

    if ($did_complete && $reward_pts > 0) {
      $idem_key = 'mission_' . $mid . '_' . $period_key . '_' . $completions;
      $credit = zabilo_loyalty_credit_points(
        $uid,
        $reward_pts,
        sprintf('پاداش تکمیل مأموریت: %s', $mission['title']),
        'mission',
        array(
          'source'          => 'mission',
          'order_id'        => $order_id > 0 ? $order_id : null,
          'reference_type'  => 'mission',
          'reference_id'    => $mid,
          'idempotency_key' => $idem_key,
          'expiry_days'     => (int) ($s['points_expiry_days'] ?? 0),
          'skip_lock'       => true,
        )
      );
      if (!is_wp_error($credit)) {
        $reward_paid = 1;
        $wpdb->query($wpdb->prepare(
          "UPDATE {$tables['mission_progress']} SET reward_paid = 1 WHERE id = %d",
          (int) $row['id']
        ));
      }
    }

    return $did_complete;
  } finally {
    zabilo_loyalty_release_lock($lock_name);
  }
}

/**
 * Triggered strictly server-side from completed WooCommerce orders.
 */
function zabilo_loyalty_process_order_missions(WC_Order $order, $user_id, $eligible_amount, $prev_last_order_at = null, $applied_campaign_ids = array()) {
  $settings = zabilo_get_loyalty_settings();
  if (empty($settings['missions_enabled'])) {
    return array();
  }
  $missions = zabilo_loyalty_get_missions(true);
  if (empty($missions)) {
    return array();
  }

  $uid = absint($user_id);
  $oid = (int) $order->get_id();
  $account = zabilo_loyalty_get_account($uid);
  $tier_slug = (string) ($account['tierSlug'] ?? 'bronze');
  $q_orders = max(0, (int) ($account['qualifyingOrders'] ?? 0));
  $catalog = zabilo_loyalty_extract_order_catalog_refs($order);
  $prev_ts = !empty($prev_last_order_at) ? strtotime((string) $prev_last_order_at) : false;

  $completed_ids = array();
  foreach ($missions as $m) {
    if (!empty($m['eligibleTiers']) && !in_array($tier_slug, $m['eligibleTiers'], true)) {
      continue;
    }
    $cond = is_array($m['condition']) ? $m['condition'] : array();
    $min_amt = max(0, (int) ($cond['min_order_amount'] ?? 0));
    if ($min_amt > 0 && (int) $eligible_amount < $min_amt) {
      continue;
    }

    $inc = 0;
    switch ($m['missionType']) {
      case 'first_order':
        if ($q_orders === 1) {
          $inc = 1;
        }
        break;
      case 'second_order':
        if ($q_orders === 2) {
          $inc = 1;
        }
        break;
      case 'order_count':
        $inc = 1;
        break;
      case 'order_amount':
        $inc = max(0, (int) $eligible_amount);
        break;
      case 'category_purchase':
        $req_cats = array_map('absint', (array) ($cond['category_ids'] ?? array()));
        if (!empty($req_cats) && !empty(array_intersect($req_cats, $catalog['categoryIds']))) {
          $inc = 1;
        }
        break;
      case 'campaign_order':
        $req_cid = absint($cond['campaign_id'] ?? 0);
        if ($req_cid > 0) {
          if (in_array($req_cid, (array) $applied_campaign_ids, true)) {
            $inc = 1;
          }
        } elseif (!empty($applied_campaign_ids)) {
          $inc = 1;
        }
        break;
      case 'comeback':
        $req_days = max(1, (int) ($cond['inactivity_days'] ?? 30));
        if ($prev_ts !== false) {
          $inactive_days = (int) floor((time() - $prev_ts) / DAY_IN_SECONDS);
          if ($inactive_days >= $req_days) {
            $inc = 1;
          }
        }
        break;
      default:
        break;
    }

    if ($inc > 0 && zabilo_loyalty_advance_mission_progress($uid, $m, $inc, $oid, $settings)) {
      $completed_ids[] = (int) $m['id'];
    }
  }
  return $completed_ids;
}

/**
 * Triggered strictly server-side when a referral friend completes their qualifying order.
 */
function zabilo_loyalty_process_referral_mission($referrer_uid, $referral_order_id = 0) {
  $settings = zabilo_get_loyalty_settings();
  if (empty($settings['missions_enabled'])) {
    return;
  }
  $uid = absint($referrer_uid);
  if ($uid <= 0) {
    return;
  }
  $missions = zabilo_loyalty_get_missions(true);
  $account = zabilo_loyalty_get_account($uid);
  $tier_slug = (string) ($account['tierSlug'] ?? 'bronze');

  foreach ($missions as $m) {
    if ($m['missionType'] !== 'referral') {
      continue;
    }
    if (!empty($m['eligibleTiers']) && !in_array($tier_slug, $m['eligibleTiers'], true)) {
      continue;
    }
    zabilo_loyalty_advance_mission_progress($uid, $m, 1, absint($referral_order_id), $settings);
  }
}
