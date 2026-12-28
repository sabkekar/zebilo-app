<?php
/**
 * Zabilo Loyalty Club — Phase 2 Membership Tiers Engine
 * Admin-configurable Bronze / Silver / Gold / Platinum tiers with server-side
 * auto-upgrade, expiry-based downgrade, renewal bonus, and extra earning multiplier.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_format_tier_row($row) {
  return array(
    'id'                       => (int) ($row['id'] ?? 0),
    'slug'                     => (string) ($row['slug'] ?? 'bronze'),
    'name'                     => (string) ($row['name'] ?? ''),
    'description'              => (string) ($row['description'] ?? ''),
    'icon'                     => (string) ($row['icon'] ?? 'award'),
    'colorHex'                 => (string) ($row['color_hex'] ?? '#059669'),
    'rankOrder'                => max(1, (int) ($row['rank_order'] ?? 1)),
    'minPoints'                => max(0, (int) ($row['min_points'] ?? 0)),
    'minSpent'                 => max(0, (int) ($row['min_spent'] ?? 0)),
    'minOrders'                => max(0, (int) ($row['min_orders'] ?? 0)),
    'earnBonusPercent'         => round(max(0.0, (float) ($row['earn_bonus_percent'] ?? 0)), 2),
    'exclusiveDiscountPercent' => round(max(0.0, (float) ($row['exclusive_discount_percent'] ?? 0)), 2),
    'minOrderForBenefits'      => max(0, (int) ($row['min_order_for_benefits'] ?? 0)),
    'occasionBonusPoints'      => max(0, (int) ($row['occasion_bonus_points'] ?? 0)),
    'renewalBonusPoints'       => max(0, (int) ($row['renewal_bonus_points'] ?? 0)),
    'hasExclusiveCampaigns'    => !empty($row['has_exclusive_campaigns']),
    'specialOffersNote'        => (string) ($row['special_offers_note'] ?? ''),
    'validityDays'             => max(0, (int) ($row['validity_days'] ?? 365)),
    'isActive'                 => !empty($row['is_active']),
  );
}

function zabilo_loyalty_get_tiers($only_active = false) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $sql = $only_active
    ? "SELECT * FROM {$tables['tiers']} WHERE is_active = 1 ORDER BY rank_order ASC, id ASC"
    : "SELECT * FROM {$tables['tiers']} ORDER BY rank_order ASC, id ASC";
  $rows = $wpdb->get_results($sql, ARRAY_A);
  $out = array();
  foreach ((array) $rows as $row) {
    if (is_array($row)) {
      $out[] = zabilo_loyalty_format_tier_row($row);
    }
  }
  return $out;
}

function zabilo_loyalty_get_tier_by_slug($slug) {
  $clean = sanitize_key((string) $slug);
  if ($clean === '' || $clean === 'member') {
    $clean = 'bronze';
  }
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT * FROM {$tables['tiers']} WHERE slug = %s LIMIT 1",
    $clean
  ), ARRAY_A);
  return is_array($row) ? zabilo_loyalty_format_tier_row($row) : null;
}

function zabilo_loyalty_get_tier_by_id($id) {
  $tid = absint($id);
  if ($tid <= 0) {
    return null;
  }
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT * FROM {$tables['tiers']} WHERE id = %d LIMIT 1",
    $tid
  ), ARRAY_A);
  return is_array($row) ? zabilo_loyalty_format_tier_row($row) : null;
}

function zabilo_loyalty_save_tier($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $id = absint($raw['id'] ?? 0);
  $slug = sanitize_key((string) ($raw['slug'] ?? ''));
  $name = sanitize_text_field((string) ($raw['name'] ?? ''));
  if ($slug === '' || $name === '') {
    return new WP_Error('invalid_tier', 'نام و شناسه یکتای سطح (slug) الزامی است.');
  }
  $color = trim((string) ($raw['color_hex'] ?? '#059669'));
  if (!preg_match('/^#[0-9a-fA-F]{3,8}$/', $color)) {
    $color = '#059669';
  }
  $now_mysql = current_time('mysql', true);
  $data = array(
    'slug'                       => mb_substr($slug, 0, 32),
    'name'                       => mb_substr($name, 0, 80),
    'description'                => mb_substr(sanitize_text_field((string) ($raw['description'] ?? '')), 0, 250),
    'icon'                       => sanitize_key((string) ($raw['icon'] ?? 'award')) ?: 'award',
    'color_hex'                  => $color,
    'rank_order'                 => max(1, min(999, (int) ($raw['rank_order'] ?? 1))),
    'min_points'                 => max(0, (int) ($raw['min_points'] ?? 0)),
    'min_spent'                  => max(0, (int) ($raw['min_spent'] ?? 0)),
    'min_orders'                 => max(0, (int) ($raw['min_orders'] ?? 0)),
    'earn_bonus_percent'         => round(max(0.0, min(500.0, (float) ($raw['earn_bonus_percent'] ?? 0))), 2),
    'exclusive_discount_percent' => round(max(0.0, min(100.0, (float) ($raw['exclusive_discount_percent'] ?? 0))), 2),
    'min_order_for_benefits'     => max(0, (int) ($raw['min_order_for_benefits'] ?? 0)),
    'occasion_bonus_points'      => max(0, (int) ($raw['occasion_bonus_points'] ?? 0)),
    'renewal_bonus_points'       => max(0, (int) ($raw['renewal_bonus_points'] ?? 0)),
    'has_exclusive_campaigns'    => !empty($raw['has_exclusive_campaigns']) ? 1 : 0,
    'special_offers_note'        => mb_substr(sanitize_text_field((string) ($raw['special_offers_note'] ?? '')), 0, 250),
    'validity_days'              => max(0, min(3650, (int) ($raw['validity_days'] ?? 365))),
    'is_active'                  => !empty($raw['is_active']) ? 1 : 0,
    'updated_at'                 => $now_mysql,
  );
  $formats = array('%s', '%s', '%s', '%s', '%s', '%d', '%d', '%d', '%d', '%f', '%f', '%d', '%d', '%d', '%d', '%s', '%d', '%d', '%s');

  if ($id > 0) {
    $ok = $wpdb->update($tables['tiers'], $data, array('id' => $id), $formats, array('%d'));
    if ($ok === false) {
      return new WP_Error('tier_update_failed', 'خطا در به‌روزرسانی سطح عضویت (ممکن است شناسه slug تکراری باشد).');
    }
    return $id;
  }

  $data['created_at'] = $now_mysql;
  $formats[] = '%s';
  $ok = $wpdb->insert($tables['tiers'], $data, $formats);
  if ($ok === false) {
    return new WP_Error('tier_insert_failed', 'خطا در ایجاد سطح عضویت (ممکن است شناسه slug تکراری باشد).');
  }
  return (int) $wpdb->insert_id;
}

function zabilo_loyalty_delete_tier($tier_id) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $tid = absint($tier_id);
  if ($tid <= 0) {
    return new WP_Error('invalid_tier_id', 'شناسه سطح نامعتبر است.');
  }
  $tier = zabilo_loyalty_get_tier_by_id($tid);
  if (!$tier) {
    return new WP_Error('tier_not_found', 'سطح موردنظر یافت نشد.');
  }
  if ($tier['slug'] === 'bronze') {
    return new WP_Error('cannot_delete_base_tier', 'سطح پایه (برنزی) قابل حذف نیست.');
  }
  $wpdb->update(
    $tables['accounts'],
    array('tier_slug' => 'bronze', 'tier_id' => null),
    array('tier_slug' => $tier['slug']),
    array('%s', '%s'),
    array('%s')
  );
  $wpdb->delete($tables['tiers'], array('id' => $tid), array('%d'));
  return true;
}

function zabilo_loyalty_get_tier_metric_value($account, $metric, $use_period = false) {
  if ($metric === 'lifetime_earned') {
    return $use_period ? max(0, (int) ($account['tierPeriodPoints'] ?? 0)) : max(0, (int) ($account['lifetimeEarned'] ?? 0));
  }
  if ($metric === 'qualifying_orders') {
    return $use_period ? max(0, (int) ($account['tierPeriodOrders'] ?? 0)) : max(0, (int) ($account['qualifyingOrders'] ?? 0));
  }
  return $use_period ? max(0, (int) ($account['tierPeriodSpent'] ?? 0)) : max(0, (int) ($account['qualifyingSpent'] ?? 0));
}

function zabilo_loyalty_get_tier_threshold($tier, $metric) {
  if ($metric === 'lifetime_earned') {
    return max(0, (int) ($tier['minPoints'] ?? 0));
  }
  if ($metric === 'qualifying_orders') {
    return max(0, (int) ($tier['minOrders'] ?? 0));
  }
  return max(0, (int) ($tier['minSpent'] ?? 0));
}

function zabilo_loyalty_tier_matches_account($tier, $account, $metric, $use_period = false) {
  $val = zabilo_loyalty_get_tier_metric_value($account, $metric, $use_period);
  $req = zabilo_loyalty_get_tier_threshold($tier, $metric);
  return $val >= $req;
}

function zabilo_loyalty_compute_best_tier($account, $tiers, $metric, $use_period = false) {
  $best = null;
  foreach ((array) $tiers as $tier) {
    if (empty($tier['isActive'])) {
      continue;
    }
    if (zabilo_loyalty_tier_matches_account($tier, $account, $metric, $use_period)) {
      if ($best === null || (int) $tier['rankOrder'] >= (int) $best['rankOrder']) {
        $best = $tier;
      }
    }
  }
  if ($best === null && !empty($tiers)) {
    $best = $tiers[0];
  }
  return $best;
}

/**
 * Compute extra earning points awarded by a customer's membership tier.
 * Honors minOrderForBenefits gate strictly on the server.
 */
function zabilo_loyalty_get_tier_earn_bonus($base_points, $tier_row, $eligible_amount) {
  $base = max(0, (int) $base_points);
  if ($base <= 0 || !is_array($tier_row)) {
    return 0;
  }
  $pct = max(0.0, (float) ($tier_row['earnBonusPercent'] ?? 0));
  if ($pct <= 0.0) {
    return 0;
  }
  $min_order = max(0, (int) ($tier_row['minOrderForBenefits'] ?? 0));
  if ($min_order > 0 && (int) $eligible_amount < $min_order) {
    return 0;
  }
  return max(0, (int) floor(($base * $pct) / 100));
}

/**
 * Server-side tier evaluation:
 * - Upgrades immediately when customer meets a higher tier threshold.
 * - Renews (and optionally grants renewal bonus) or downgrades when validity window expires.
 */
function zabilo_loyalty_evaluate_and_update_user_tier($user_id, $force_downgrade = false) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return null;
  }
  $settings = zabilo_get_loyalty_settings();
  $tiers = zabilo_loyalty_get_tiers(true);
  if (empty($tiers)) {
    return null;
  }

  $lock_name = zabilo_loyalty_acquire_lock($uid, 5);
  if ($lock_name === false) {
    return null;
  }

  try {
    zabilo_loyalty_ensure_account($uid);
    $tables = zabilo_loyalty_tables();
    $account = zabilo_loyalty_get_account($uid);
    $metric = (string) ($settings['tier_evaluation_metric'] ?? 'qualifying_spent');
    $global_validity = max(0, (int) ($settings['tier_validity_days'] ?? 365));

    $current_tier = null;
    foreach ($tiers as $t) {
      if ($t['slug'] === $account['tierSlug']) {
        $current_tier = $t;
        break;
      }
    }
    if ($current_tier === null) {
      $current_tier = $tiers[0];
    }

    $is_expired = false;
    if (!empty($account['tierExpiresAt'])) {
      $exp_ts = strtotime((string) $account['tierExpiresAt']);
      if ($exp_ts !== false && $exp_ts <= time()) {
        $is_expired = true;
      }
    }

    $now_mysql = current_time('mysql', true);
    $target_tier = $current_tier;
    $action = 'none';
    $best_lifetime = zabilo_loyalty_compute_best_tier($account, $tiers, $metric, false);

    if ($is_expired || $force_downgrade) {
      // Evaluate using period metrics for renewal/downgrade
      $best_period = zabilo_loyalty_compute_best_tier($account, $tiers, $metric, true);
      if ($best_period !== null) {
        $target_tier = $best_period;
      }
      if ((int) $target_tier['rankOrder'] < (int) $current_tier['rankOrder']) {
        $action = 'downgrade';
      } elseif ((int) $target_tier['rankOrder'] > (int) $current_tier['rankOrder']) {
        $action = 'upgrade';
      } else {
        $action = 'renew';
      }

      $v_days = (int) ($target_tier['validityDays'] ?? 0);
      if ($v_days <= 0) {
        $v_days = $global_validity;
      }
      $expires_mysql = ((int) $target_tier['rankOrder'] > 1 && $v_days > 0)
        ? gmdate('Y-m-d H:i:s', time() + ($v_days * DAY_IN_SECONDS))
        : null;

      $wpdb->query($wpdb->prepare(
        "UPDATE {$tables['accounts']} SET
          tier_id = %d,
          tier_slug = %s,
          tier_assigned_at = %s,
          tier_expires_at = %s,
          tier_period_spent = 0,
          tier_period_orders = 0,
          tier_period_points = 0,
          updated_at = %s
        WHERE user_id = %d",
        (int) $target_tier['id'],
        (string) $target_tier['slug'],
        $now_mysql,
        $expires_mysql,
        $now_mysql,
        $uid
      ));

      if ($action === 'renew' && !empty($target_tier['renewalBonusPoints']) && (int) $target_tier['rankOrder'] > 1) {
        $period_tag = gmdate('Y_m');
        zabilo_loyalty_credit_points(
          $uid,
          (int) $target_tier['renewalBonusPoints'],
          sprintf('پاداش تمدید سطح عضویت %s', $target_tier['name']),
          'tier_bonus',
          array(
            'source'          => 'tier',
            'reference_type'  => 'tier',
            'reference_id'    => (int) $target_tier['id'],
            'idempotency_key' => 'tier_renew_' . $target_tier['slug'] . '_' . $period_tag,
            'expiry_days'     => (int) ($settings['points_expiry_days'] ?? 0),
            'skip_lock'       => true,
          )
        );
      }
    } elseif ($best_lifetime !== null && (int) $best_lifetime['rankOrder'] > (int) $current_tier['rankOrder']) {
      $target_tier = $best_lifetime;
      $action = 'upgrade';
      $v_days = (int) ($target_tier['validityDays'] ?? 0);
      if ($v_days <= 0) {
        $v_days = $global_validity;
      }
      $expires_mysql = ((int) $target_tier['rankOrder'] > 1 && $v_days > 0)
        ? gmdate('Y-m-d H:i:s', time() + ($v_days * DAY_IN_SECONDS))
        : null;

      $wpdb->query($wpdb->prepare(
        "UPDATE {$tables['accounts']} SET
          tier_id = %d,
          tier_slug = %s,
          tier_assigned_at = %s,
          tier_expires_at = %s,
          updated_at = %s
        WHERE user_id = %d",
        (int) $target_tier['id'],
        (string) $target_tier['slug'],
        $now_mysql,
        $expires_mysql,
        $now_mysql,
        $uid
      ));

      if (!empty($target_tier['occasionBonusPoints'])) {
        zabilo_loyalty_credit_points(
          $uid,
          (int) $target_tier['occasionBonusPoints'],
          sprintf('هدیه ارتقا به سطح %s', $target_tier['name']),
          'tier_bonus',
          array(
            'source'          => 'tier',
            'reference_type'  => 'tier',
            'reference_id'    => (int) $target_tier['id'],
            'idempotency_key' => 'tier_upgrade_' . $target_tier['slug'],
            'expiry_days'     => (int) ($settings['points_expiry_days'] ?? 0),
            'skip_lock'       => true,
          )
        );
      }
    } elseif ($force_downgrade === false && empty($account['tierId']) && !empty($current_tier['id'])) {
      $wpdb->query($wpdb->prepare(
        "UPDATE {$tables['accounts']} SET tier_id = %d, tier_slug = %s WHERE user_id = %d",
        (int) $current_tier['id'],
        (string) $current_tier['slug'],
        $uid
      ));
    }

    return array(
      'action'       => $action,
      'previousTier' => $current_tier,
      'currentTier'  => $target_tier,
    );
  } finally {
    zabilo_loyalty_release_lock($lock_name);
  }
}

/**
 * Full customer-facing tier info with progress toward next tier and active benefits.
 */
function zabilo_loyalty_get_user_tier_info($user_id) {
  $settings = zabilo_get_loyalty_settings();
  $tiers = zabilo_loyalty_get_tiers(true);
  $account = zabilo_loyalty_get_account($user_id);
  $metric = (string) ($settings['tier_evaluation_metric'] ?? 'qualifying_spent');

  $current_tier = null;
  $next_tier = null;
  foreach ($tiers as $t) {
    if ($t['slug'] === $account['tierSlug']) {
      $current_tier = $t;
      break;
    }
  }
  if ($current_tier === null && !empty($tiers)) {
    $current_tier = $tiers[0];
  }
  if ($current_tier !== null) {
    foreach ($tiers as $t) {
      if ((int) $t['rankOrder'] > (int) $current_tier['rankOrder']) {
        $next_tier = $t;
        break;
      }
    }
  }

  $current_value = zabilo_loyalty_get_tier_metric_value($account, $metric, false);
  $next_threshold = $next_tier ? zabilo_loyalty_get_tier_threshold($next_tier, $metric) : $current_value;
  $curr_threshold = $current_tier ? zabilo_loyalty_get_tier_threshold($current_tier, $metric) : 0;

  $progress_percent = 100;
  $remaining_to_next = 0;
  if ($next_tier !== null) {
    $span = max(1, $next_threshold - $curr_threshold);
    $done = max(0, $current_value - $curr_threshold);
    $progress_percent = min(100, max(0, (int) round(($done / $span) * 100)));
    $remaining_to_next = max(0, $next_threshold - $current_value);
  }

  return array(
    'enabled'          => !empty($settings['tiers_enabled']),
    'evaluationMetric' => $metric,
    'currentValue'     => $current_value,
    'currentTier'      => $current_tier,
    'nextTier'         => $next_tier,
    'nextThreshold'    => $next_threshold,
    'remainingToNext'  => $remaining_to_next,
    'progressPercent'  => $progress_percent,
    'assignedAt'       => $account['tierAssignedAt'],
    'expiresAt'        => $account['tierExpiresAt'],
    'tiers'            => $tiers,
  );
}

/**
 * Daily cron: evaluate expired tiers and downgrade/renew as needed.
 */
function zabilo_loyalty_process_expired_tiers($limit = 100) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $settings = zabilo_get_loyalty_settings();
  if (empty($settings['tiers_enabled'])) {
    return 0;
  }
  $tables = zabilo_loyalty_tables();
  $now_mysql = current_time('mysql', true);
  $safe_limit = max(1, min(200, (int) $limit));

  $user_ids = $wpdb->get_col($wpdb->prepare(
    "SELECT user_id FROM {$tables['accounts']}
     WHERE tier_expires_at IS NOT NULL AND tier_expires_at <= %s AND tier_slug <> 'bronze'
     ORDER BY tier_expires_at ASC LIMIT %d",
    $now_mysql,
    $safe_limit
  ));
  $processed = 0;
  foreach ((array) $user_ids as $uid_raw) {
    $uid = absint($uid_raw);
    if ($uid <= 0) continue;
    zabilo_loyalty_evaluate_and_update_user_tier($uid, true);
    $processed++;
  }
  return $processed;
}
