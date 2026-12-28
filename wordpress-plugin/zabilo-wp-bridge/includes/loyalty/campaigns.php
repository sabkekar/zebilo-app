<?php
/**
 * Zabilo Loyalty Club — Phase 2 Bonus Campaigns Engine
 * Supports multiplier & fixed bonus points, product/category filters, tier eligibility,
 * inactivity comeback targeting, usage limits, priority, and configurable stacking modes.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_format_campaign_row($row) {
  $prod_ids = json_decode((string) ($row['product_ids_json'] ?? '[]'), true);
  $cat_ids = json_decode((string) ($row['category_ids_json'] ?? '[]'), true);
  $tiers = json_decode((string) ($row['eligible_tiers_json'] ?? '[]'), true);
  $s_ts = !empty($row['starts_at']) ? strtotime((string) $row['starts_at'] . ' UTC') : false;
  $e_ts = !empty($row['ends_at']) ? strtotime((string) $row['ends_at'] . ' UTC') : false;

  return array(
    'id'               => (int) ($row['id'] ?? 0),
    'name'             => (string) ($row['name'] ?? ''),
    'description'      => (string) ($row['description'] ?? ''),
    'campaignType'     => (string) ($row['campaign_type'] ?? 'multiplier'),
    'bonusMultiplier'  => round(max(1.0, (float) ($row['bonus_multiplier'] ?? 1.0)), 2),
    'bonusFixedPoints' => max(0, (int) ($row['bonus_fixed_points'] ?? 0)),
    'productIds'       => is_array($prod_ids) ? array_values(array_map('absint', $prod_ids)) : array(),
    'categoryIds'      => is_array($cat_ids) ? array_values(array_map('absint', $cat_ids)) : array(),
    'eligibleTiers'    => is_array($tiers) ? array_values(array_map('sanitize_key', $tiers)) : array(),
    'minOrderAmount'   => max(0, (int) ($row['min_order_amount'] ?? 0)),
    'maxBonusPoints'   => max(0, (int) ($row['max_bonus_points'] ?? 0)),
    'inactivityDays'   => max(0, (int) ($row['inactivity_days'] ?? 0)),
    'usageLimit'       => max(0, (int) ($row['usage_limit'] ?? 0)),
    'usageCount'       => max(0, (int) ($row['usage_count'] ?? 0)),
    'priority'         => max(1, (int) ($row['priority'] ?? 10)),
    'isStackable'      => !empty($row['is_stackable']),
    'startsAt'         => $s_ts ? gmdate('c', $s_ts) : null,
    'endsAt'           => $e_ts ? gmdate('c', $e_ts) : null,
    'isActive'         => !empty($row['is_active']),
  );
}

function zabilo_loyalty_get_campaigns($only_active = false) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $now_mysql = current_time('mysql', true);

  if ($only_active) {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT * FROM {$tables['campaigns']}
       WHERE is_active = 1
         AND (starts_at IS NULL OR starts_at <= %s)
         AND (ends_at IS NULL OR ends_at >= %s)
         AND (usage_limit = 0 OR usage_count < usage_limit)
       ORDER BY priority ASC, id DESC",
      $now_mysql,
      $now_mysql
    ), ARRAY_A);
  } else {
    $rows = $wpdb->get_results(
      "SELECT * FROM {$tables['campaigns']} ORDER BY priority ASC, id DESC",
      ARRAY_A
    );
  }

  $out = array();
  foreach ((array) $rows as $row) {
    if (is_array($row)) {
      $out[] = zabilo_loyalty_format_campaign_row($row);
    }
  }
  return $out;
}

function zabilo_loyalty_get_active_campaigns_for_user($user_id) {
  $settings = zabilo_get_loyalty_settings();
  if (empty($settings['campaigns_enabled'])) {
    return array();
  }
  $account = zabilo_loyalty_get_account($user_id);
  $tier_slug = (string) ($account['tierSlug'] ?? 'bronze');
  $last_order_ts = !empty($account['lastOrderAt']) ? strtotime((string) $account['lastOrderAt']) : false;
  $campaigns = zabilo_loyalty_get_campaigns(true);

  $out = array();
  foreach ($campaigns as $c) {
    if (!empty($c['eligibleTiers']) && !in_array($tier_slug, $c['eligibleTiers'], true)) {
      continue;
    }
    if ((int) $c['inactivityDays'] > 0) {
      if ($last_order_ts === false) {
        continue;
      }
      $days_inactive = (int) floor((time() - $last_order_ts) / DAY_IN_SECONDS);
      if ($days_inactive < (int) $c['inactivityDays']) {
        continue;
      }
    }
    $out[] = $c;
  }
  return $out;
}

function zabilo_loyalty_normalize_datetime_input($raw) {
  $s = trim((string) $raw);
  if ($s === '') {
    return null;
  }
  $s = str_replace('T', ' ', $s);
  $ts = strtotime($s . ' UTC');
  if ($ts === false) {
    return null;
  }
  return gmdate('Y-m-d H:i:s', $ts);
}

function zabilo_loyalty_save_campaign($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $id = absint($raw['id'] ?? 0);
  $name = sanitize_text_field((string) ($raw['name'] ?? ''));
  if ($name === '') {
    return new WP_Error('invalid_campaign', 'نام کمپین الزامی است.');
  }

  $allowed_types = array('multiplier', 'fixed', 'hybrid', 'category', 'product', 'comeback', 'tier_exclusive');
  $type = sanitize_key((string) ($raw['campaign_type'] ?? 'multiplier'));
  if (!in_array($type, $allowed_types, true)) {
    $type = 'multiplier';
  }

  $prod_ids = zabilo_loyalty_parse_id_list($raw['product_ids'] ?? array());
  $cat_ids = zabilo_loyalty_parse_id_list($raw['category_ids'] ?? array());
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
    'name'                => mb_substr($name, 0, 120),
    'description'         => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'campaign_type'       => $type,
    'bonus_multiplier'    => round(max(1.0, min(20.0, (float) ($raw['bonus_multiplier'] ?? 1.0))), 2),
    'bonus_fixed_points'  => max(0, min(100000, (int) ($raw['bonus_fixed_points'] ?? 0))),
    'product_ids_json'    => wp_json_encode(array_values($prod_ids)),
    'category_ids_json'   => wp_json_encode(array_values($cat_ids)),
    'eligible_tiers_json' => wp_json_encode(array_values($tiers)),
    'min_order_amount'    => max(0, (int) ($raw['min_order_amount'] ?? 0)),
    'max_bonus_points'    => max(0, (int) ($raw['max_bonus_points'] ?? 0)),
    'inactivity_days'     => max(0, min(3650, (int) ($raw['inactivity_days'] ?? 0))),
    'usage_limit'         => max(0, (int) ($raw['usage_limit'] ?? 0)),
    'priority'            => max(1, min(999, (int) ($raw['priority'] ?? 10))),
    'is_stackable'        => !empty($raw['is_stackable']) ? 1 : 0,
    'starts_at'           => zabilo_loyalty_normalize_datetime_input($raw['starts_at'] ?? ''),
    'ends_at'             => zabilo_loyalty_normalize_datetime_input($raw['ends_at'] ?? ''),
    'is_active'           => !empty($raw['is_active']) ? 1 : 0,
    'updated_at'          => $now_mysql,
  );
  $formats = array('%s', '%s', '%s', '%f', '%d', '%s', '%s', '%s', '%d', '%d', '%d', '%d', '%d', '%d', '%s', '%s', '%d', '%s');

  if ($id > 0) {
    $ok = $wpdb->update($tables['campaigns'], $data, array('id' => $id), $formats, array('%d'));
    if ($ok === false) {
      return new WP_Error('campaign_update_failed', 'خطا در به‌روزرسانی کمپین.');
    }
    return $id;
  }

  $data['usage_count'] = 0;
  $data['created_at'] = $now_mysql;
  $formats[] = '%d';
  $formats[] = '%s';
  $ok = $wpdb->insert($tables['campaigns'], $data, $formats);
  if ($ok === false) {
    return new WP_Error('campaign_insert_failed', 'خطا در ایجاد کمپین.');
  }
  return (int) $wpdb->insert_id;
}

function zabilo_loyalty_delete_campaign($campaign_id) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $cid = absint($campaign_id);
  if ($cid <= 0) {
    return new WP_Error('invalid_campaign_id', 'شناسه کمپین نامعتبر است.');
  }
  $wpdb->delete($tables['campaigns'], array('id' => $cid), array('%d'));
  return true;
}

/**
 * Helper: extract unique product IDs, parent IDs, and category IDs from a WC_Order.
 */
function zabilo_loyalty_extract_order_catalog_refs(WC_Order $order) {
  $prod_ids = array();
  $cat_ids = array();
  foreach ($order->get_items() as $item) {
    if (!is_callable(array($item, 'get_product_id'))) {
      continue;
    }
    $pid = absint($item->get_product_id());
    if ($pid > 0) {
      $prod_ids[$pid] = $pid;
    }
    $product = is_callable(array($item, 'get_product')) ? $item->get_product() : null;
    if ($product && is_callable(array($product, 'is_type')) && $product->is_type('variation') && is_callable(array($product, 'get_parent_id'))) {
      $parent_id = absint($product->get_parent_id());
      if ($parent_id > 0) {
        $prod_ids[$parent_id] = $parent_id;
        $parent_prod = function_exists('wc_get_product') ? wc_get_product($parent_id) : null;
        if ($parent_prod && is_callable(array($parent_prod, 'get_category_ids'))) {
          foreach ((array) $parent_prod->get_category_ids() as $cid) {
            $cid_i = absint($cid);
            if ($cid_i > 0) $cat_ids[$cid_i] = $cid_i;
          }
        }
      }
    } elseif ($product && is_callable(array($product, 'get_category_ids'))) {
      foreach ((array) $product->get_category_ids() as $cid) {
        $cid_i = absint($cid);
        if ($cid_i > 0) $cat_ids[$cid_i] = $cid_i;
      }
    }
  }
  return array(
    'productIds'  => array_values($prod_ids),
    'categoryIds' => array_values($cat_ids),
  );
}

/**
 * Evaluate active bonus campaigns for a completed order respecting stacking rules.
 */
function zabilo_loyalty_evaluate_order_campaigns(WC_Order $order, $base_points, $eligible_amount, $user_tier_slug, $last_order_at_iso = null, $settings = null) {
  $s = is_array($settings) ? $settings : zabilo_get_loyalty_settings();
  $empty = array('bonusPoints' => 0, 'appliedCampaigns' => array(), 'campaignIds' => array());
  if (empty($s['campaigns_enabled'])) {
    return $empty;
  }

  $campaigns = zabilo_loyalty_get_campaigns(true);
  if (empty($campaigns)) {
    return $empty;
  }

  $catalog = zabilo_loyalty_extract_order_catalog_refs($order);
  $last_ts = !empty($last_order_at_iso) ? strtotime((string) $last_order_at_iso) : false;
  $stack_mode = (string) ($s['campaign_stacking_mode'] ?? 'best_only');

  $candidates = array();
  foreach ($campaigns as $c) {
    if ((int) $c['minOrderAmount'] > 0 && (int) $eligible_amount < (int) $c['minOrderAmount']) {
      continue;
    }
    if (!empty($c['eligibleTiers']) && !in_array($user_tier_slug, $c['eligibleTiers'], true)) {
      continue;
    }
    if ((int) $c['inactivityDays'] > 0) {
      if ($last_ts === false) {
        continue;
      }
      $days_inactive = (int) floor((time() - $last_ts) / DAY_IN_SECONDS);
      if ($days_inactive < (int) $c['inactivityDays']) {
        continue;
      }
    }
    if (!empty($c['productIds']) && empty(array_intersect($c['productIds'], $catalog['productIds']))) {
      continue;
    }
    if (!empty($c['categoryIds']) && empty(array_intersect($c['categoryIds'], $catalog['categoryIds']))) {
      continue;
    }

    $bonus = 0;
    if ((float) $c['bonusMultiplier'] > 1.0 && $base_points > 0) {
      $bonus += (int) floor($base_points * ((float) $c['bonusMultiplier'] - 1.0));
    }
    if ((int) $c['bonusFixedPoints'] > 0) {
      $bonus += (int) $c['bonusFixedPoints'];
    }
    if ((int) $c['maxBonusPoints'] > 0) {
      $bonus = min($bonus, (int) $c['maxBonusPoints']);
    }
    if ($bonus <= 0) {
      continue;
    }

    $candidates[] = array(
      'id'          => (int) $c['id'],
      'name'        => (string) $c['name'],
      'bonusPoints' => $bonus,
      'priority'    => (int) $c['priority'],
      'isStackable' => !empty($c['isStackable']),
    );
  }

  if (empty($candidates)) {
    return $empty;
  }

  $selected = array();
  if ($stack_mode === 'stack_all') {
    $selected = $candidates;
  } elseif ($stack_mode === 'stack_marked') {
    $stackable = array();
    $best_non = null;
    foreach ($candidates as $cand) {
      if ($cand['isStackable']) {
        $stackable[] = $cand;
      } elseif ($best_non === null || $cand['bonusPoints'] > $best_non['bonusPoints']) {
        $best_non = $cand;
      }
    }
    $selected = $stackable;
    if ($best_non !== null) {
      if (empty($selected) || $best_non['bonusPoints'] >= array_sum(array_column($selected, 'bonusPoints'))) {
        $selected = array($best_non);
      }
    }
  } else {
    // best_only: pick highest bonus; tie-break by lowest priority number
    usort($candidates, function ($a, $b) {
      if ($b['bonusPoints'] !== $a['bonusPoints']) {
        return $b['bonusPoints'] - $a['bonusPoints'];
      }
      return $a['priority'] - $b['priority'];
    });
    $selected = array($candidates[0]);
  }

  $total_bonus = 0;
  $applied_ids = array();
  foreach ($selected as $sel) {
    $total_bonus += (int) $sel['bonusPoints'];
    $applied_ids[] = (int) $sel['id'];
  }

  return array(
    'bonusPoints'      => max(0, $total_bonus),
    'appliedCampaigns' => $selected,
    'campaignIds'      => $applied_ids,
  );
}

function zabilo_loyalty_increment_campaign_usage($campaign_ids) {
  global $wpdb;
  if (empty($campaign_ids)) {
    return;
  }
  $tables = zabilo_loyalty_tables();
  foreach ((array) $campaign_ids as $cid_raw) {
    $cid = absint($cid_raw);
    if ($cid <= 0) continue;
    $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['campaigns']} SET usage_count = usage_count + 1 WHERE id = %d",
      $cid
    ));
  }
}
