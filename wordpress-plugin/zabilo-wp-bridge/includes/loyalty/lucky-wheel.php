<?php
/**
 * Zabilo Loyalty Club — Phase 3 Lucky Wheel Engine
 * Strictly server-authoritative RNG (random_int), atomic GET_LOCK + stock check,
 * atomic central-ledger point deduction with automatic rollback/refund on failure,
 * idempotent spin tracking, and multi-wheel support.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_prize_types() {
  return array(
    'points'         => 'امتیاز باشگاه مشتریان',
    'bonus_points'   => 'امتیاز تشویقی',
    'coupon_percent' => 'کد تخفیف درصدی',
    'coupon_fixed'   => 'کد تخفیف مبلغی',
    'free_shipping'  => 'ارسال رایگان',
    'gift_product'   => 'محصول هدیه',
    'free_spin'      => 'شانس مجدد',
    'no_win'         => 'پوچ (بدون برد)',
  );
}

function zabilo_loyalty_save_wheel($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $id = absint($raw['id'] ?? 0);
  $title = sanitize_text_field((string) ($raw['title'] ?? ''));
  if ($title === '') {
    return new WP_Error('invalid_wheel', 'عنوان گردونه شانس الزامی است.');
  }
  $slug = sanitize_key((string) ($raw['slug'] ?? ''));
  if ($slug === '') {
    $slug = 'wheel_' . substr(md5($title . '_' . microtime(true)), 0, 8);
  }
  $sources = array();
  if (!empty($raw['ticket_sources']) && is_array($raw['ticket_sources'])) {
    $allowed_src = array('signup', 'order', 'mission', 'referral', 'tier_upgrade', 'points');
    foreach ($raw['ticket_sources'] as $src) {
      $sk = sanitize_key((string) $src);
      if (in_array($sk, $allowed_src, true)) $sources[] = $sk;
    }
  }
  $now = current_time('mysql', true);
  $data = array(
    'slug'                 => mb_substr($slug, 0, 64),
    'title'                => mb_substr($title, 0, 120),
    'description'          => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'bg_image_url'         => esc_url_raw((string) ($raw['bg_image_url'] ?? '')),
    'segments_count'       => max(2, min(12, (int) ($raw['segments_count'] ?? 6))),
    'spin_cost_points'     => max(0, (int) ($raw['spin_cost_points'] ?? 0)),
    'min_tier_rank'        => max(1, (int) ($raw['min_tier_rank'] ?? 1)),
    'min_points_required'  => max(0, (int) ($raw['min_points_required'] ?? 0)),
    'per_user_limit'       => max(0, (int) ($raw['per_user_limit'] ?? 0)),
    'ticket_sources_json'  => wp_json_encode(array_values(array_unique($sources))),
    'min_order_for_ticket' => max(0, (int) ($raw['min_order_for_ticket'] ?? 0)),
    'is_vip_only'          => !empty($raw['is_vip_only']) ? 1 : 0,
    'starts_at'            => zabilo_loyalty_p3_norm_dt($raw['starts_at'] ?? ''),
    'ends_at'              => zabilo_loyalty_p3_norm_dt($raw['ends_at'] ?? ''),
    'is_active'            => !empty($raw['is_active']) ? 1 : 0,
    'updated_at'           => $now,
  );
  if ($id > 0) {
    $wpdb->update($t['wheels'], $data, array('id' => $id));
    return $id;
  }
  $data['is_test'] = !empty($raw['is_test']) ? 1 : 0;
  $data['created_at'] = $now;
  $ok = $wpdb->insert($t['wheels'], $data);
  if ($ok === false) {
    return new WP_Error('wheel_insert_failed', 'خطا در ایجاد گردونه.');
  }
  return (int) $wpdb->insert_id;
}

function zabilo_loyalty_save_wheel_prize($raw) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $wheel_id = absint($raw['wheel_id'] ?? 0);
  $label = sanitize_text_field((string) ($raw['label'] ?? ''));
  if ($wheel_id <= 0 || $label === '') {
    return new WP_Error('invalid_prize', 'شناسه گردونه و عنوان جایزه الزامی است.');
  }
  $allowed_types = array_keys(zabilo_loyalty_prize_types());
  $ptype = sanitize_key((string) ($raw['prize_type'] ?? 'points'));
  if (!in_array($ptype, $allowed_types, true)) $ptype = 'points';
  $stock_total = isset($raw['stock_total']) ? (int) $raw['stock_total'] : -1;
  $data = array(
    'wheel_id'           => $wheel_id,
    'position_index'     => max(0, (int) ($raw['position_index'] ?? 0)),
    'label'              => mb_substr($label, 0, 80),
    'color_hex'          => preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($raw['color_hex'] ?? '')) ? (string) $raw['color_hex'] : '#0F7B33',
    'prize_type'         => $ptype,
    'prize_value'        => max(0, (int) ($raw['prize_value'] ?? 0)),
    'gift_product_id'    => !empty($raw['gift_product_id']) ? absint($raw['gift_product_id']) : null,
    'probability_weight' => max(0.0, (float) ($raw['probability_weight'] ?? 10)),
    'stock_total'        => $stock_total,
    'stock_remaining'    => $stock_total < 0 ? -1 : max(0, (int) ($raw['stock_remaining'] ?? $stock_total)),
    'per_user_limit'     => max(0, (int) ($raw['per_user_limit'] ?? 0)),
    'coupon_expiry_days' => max(1, (int) ($raw['coupon_expiry_days'] ?? 14)),
    'is_active'          => !empty($raw['is_active']) ? 1 : 0,
    'is_test'            => !empty($raw['is_test']) ? 1 : 0,
  );
  $id = absint($raw['id'] ?? 0);
  if ($id > 0) {
    $wpdb->update($t['wheel_prizes'], $data, array('id' => $id));
    return $id;
  }
  $wpdb->insert($t['wheel_prizes'], $data);
  return (int) $wpdb->insert_id;
}

function zabilo_loyalty_grant_wheel_ticket($user_id, $wheel_id, $source, $reference_key, $count = 1, $is_test = 0) {
  global $wpdb;
  $uid = absint($user_id);
  $wid = absint($wheel_id);
  $qty = max(1, min(50, (int) $count));
  $clean_ref = mb_substr(sanitize_text_field((string) $reference_key), 0, 96);
  if ($uid <= 0 || $wid <= 0 || $clean_ref === '') return false;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $now = current_time('mysql', true);
  $wpdb->query($wpdb->prepare(
    "INSERT IGNORE INTO {$t['wheel_tickets']} (wheel_id, user_id, source, reference_key, tickets_granted, tickets_remaining, is_test, created_at)
     VALUES (%d, %d, %s, %s, %d, %d, %d, %s)",
    $wid, $uid, sanitize_key((string) $source), $clean_ref, $qty, $qty, $is_test ? 1 : 0, $now
  ));
  return (int) $wpdb->rows_affected === 1;
}

function zabilo_loyalty_get_user_wheel_tickets($user_id, $wheel_id) {
  global $wpdb;
  $t = zabilo_loyalty_p3_tables();
  $now = current_time('mysql', true);
  return max(0, (int) $wpdb->get_var($wpdb->prepare(
    "SELECT COALESCE(SUM(tickets_remaining), 0) FROM {$t['wheel_tickets']}
     WHERE user_id = %d AND wheel_id = %d AND tickets_remaining > 0 AND (expires_at IS NULL OR expires_at >= %s)",
    absint($user_id), absint($wheel_id), $now
  )));
}

function zabilo_loyalty_get_wheels_for_user($user_id) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $now = current_time('mysql', true);
  $uid = absint($user_id);
  $tier_info = function_exists('zabilo_loyalty_get_user_tier_info') ? zabilo_loyalty_get_user_tier_info($uid) : null;
  $user_rank = (int) ($tier_info['currentTier']['rankOrder'] ?? 1);
  $user_tier_slug = (string) ($tier_info['currentTier']['slug'] ?? 'bronze');
  $vip = function_exists('zabilo_loyalty_get_vip_benefits_for_tier') ? zabilo_loyalty_get_vip_benefits_for_tier($user_tier_slug) : null;
  $boost_pct = (float) ($vip['spin_weight_boost_percent'] ?? 0);

  $wheels = $wpdb->get_results($wpdb->prepare(
    "SELECT * FROM {$t['wheels']}
     WHERE is_active = 1
       AND (starts_at IS NULL OR starts_at <= %s)
       AND (ends_at IS NULL OR ends_at >= %s)
     ORDER BY is_vip_only DESC, id ASC",
    $now, $now
  ), ARRAY_A);

  $out = array();
  foreach ((array) $wheels as $w) {
    $wid = (int) $w['id'];
    if (!empty($w['is_vip_only']) && empty($vip['exclusive_wheel_access'])) {
      continue;
    }
    $prizes = $wpdb->get_results($wpdb->prepare(
      "SELECT id, position_index, label, color_hex, prize_type, prize_value, stock_total, stock_remaining, probability_weight
       FROM {$t['wheel_prizes']}
       WHERE wheel_id = %d AND is_active = 1
       ORDER BY position_index ASC, id ASC",
      $wid
    ), ARRAY_A);
    $total_w = 0.0;
    foreach ((array) $prizes as $p) {
      if ((int) $p['stock_remaining'] === 0) continue;
      $wt = max(0.0, (float) $p['probability_weight']);
      if ($boost_pct > 0 && in_array($p['prize_type'], array('points', 'bonus_points'), true)) {
        $wt *= (1 + ($boost_pct / 100));
      }
      $total_w += $wt;
    }
    $formatted_prizes = array();
    foreach ((array) $prizes as $idx => $p) {
      $wt = ((int) $p['stock_remaining'] === 0) ? 0.0 : max(0.0, (float) $p['probability_weight']);
      if ($wt > 0 && $boost_pct > 0 && in_array($p['prize_type'], array('points', 'bonus_points'), true)) {
        $wt *= (1 + ($boost_pct / 100));
      }
      $formatted_prizes[] = array(
        'id'            => (int) $p['id'],
        'index'         => $idx,
        'label'         => (string) $p['label'],
        'colorHex'      => (string) $p['color_hex'],
        'prizeType'     => (string) $p['prize_type'],
        'prizeValue'    => (int) $p['prize_value'],
        'inStock'       => (int) $p['stock_remaining'] !== 0,
        'chancePercent' => $total_w > 0 ? round(($wt / $total_w) * 100, 1) : 0.0,
      );
    }

    $out[] = array(
      'id'                => $wid,
      'title'             => (string) $w['title'],
      'description'       => (string) ($w['description'] ?? ''),
      'bgImageUrl'        => (string) ($w['bg_image_url'] ?? ''),
      'spinCostPoints'    => (int) $w['spin_cost_points'],
      'minTierRank'       => (int) $w['min_tier_rank'],
      'minPointsRequired' => (int) $w['min_points_required'],
      'perUserLimit'      => (int) $w['per_user_limit'],
      'isVipOnly'         => !empty($w['is_vip_only']),
      'eligible'          => $user_rank >= (int) $w['min_tier_rank'],
      'ticketsRemaining'  => zabilo_loyalty_get_user_wheel_tickets($uid, $wid),
      'vipBoostPercent'   => $boost_pct,
      'vipBoostNote'      => (string) ($vip['spin_boost_transparency_note'] ?? ''),
      'prizes'            => $formatted_prizes,
    );
  }
  return $out;
}

/**
 * Server-authoritative atomic Lucky Wheel spin.
 * Client NEVER picks the winning prize or supplies probability/points.
 */
function zabilo_loyalty_spin_wheel($user_id, $wheel_id, $idempotency_key = '', $use_points = false) {
  global $wpdb;
  $settings = zabilo_get_loyalty_p3_settings();
  if (empty($settings['wheel_enabled'])) {
    return new WP_Error('wheel_disabled', 'گردونه شانس در حال حاضر غیرفعال است.', array('status' => 403));
  }
  $uid = absint($user_id);
  $wid = absint($wheel_id);
  if ($uid <= 0 || $wid <= 0) {
    return new WP_Error('invalid_wheel', 'شناسه گردونه نامعتبر است.', array('status' => 400));
  }

  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $clean_idem = mb_substr(sanitize_text_field((string) $idempotency_key), 0, 96);

  $user_lock = zabilo_loyalty_acquire_named_lock('wheel_u_' . $uid, 5);
  if ($user_lock === false) {
    return new WP_Error('wheel_busy', 'درخواست قبلی شما در حال پردازش است. لطفاً چند لحظه صبر کنید.', array('status' => 429));
  }
  $stock_lock = zabilo_loyalty_acquire_named_lock('wheel_s_' . $wid, 5);
  if ($stock_lock === false) {
    zabilo_loyalty_release_lock($user_lock);
    return new WP_Error('wheel_busy', 'گردونه شلوغ است. لطفاً دوباره تلاش کنید.', array('status' => 429));
  }

  $debited_points = 0;
  $consumed_ticket_id = 0;

  try {
    if ($clean_idem !== '') {
      $dup = $wpdb->get_row($wpdb->prepare(
        "SELECT * FROM {$t['wheel_spins']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid, $clean_idem
      ), ARRAY_A);
      if (is_array($dup)) {
        return array(
          'ok'            => true,
          'duplicate'     => true,
          'spinUid'       => (string) $dup['spin_uid'],
          'prizeIndex'    => (int) $dup['prize_index'],
          'prizeLabel'    => (string) $dup['prize_label'],
          'prizeType'     => (string) $dup['prize_type'],
          'prizeValue'    => (int) $dup['prize_value'],
          'couponCode'    => $dup['coupon_code'] ? (string) $dup['coupon_code'] : null,
          'pointsBalance' => zabilo_loyalty_get_balance($uid),
          'ticketsRemaining' => zabilo_loyalty_get_user_wheel_tickets($uid, $wid),
        );
      }
    }

    $now = current_time('mysql', true);
    $wheel = $wpdb->get_row($wpdb->prepare(
      "SELECT * FROM {$t['wheels']} WHERE id = %d AND is_active = 1 LIMIT 1",
      $wid
    ), ARRAY_A);
    if (!is_array($wheel)) {
      return new WP_Error('wheel_not_found', 'گردونه موردنظر یافت نشد یا غیرفعال است.', array('status' => 404));
    }
    if ((!empty($wheel['starts_at']) && $wheel['starts_at'] > $now) || (!empty($wheel['ends_at']) && $wheel['ends_at'] < $now)) {
      return new WP_Error('wheel_expired', 'زمان شرکت در این گردونه به پایان رسیده است.', array('status' => 400));
    }

    $tier_info = function_exists('zabilo_loyalty_get_user_tier_info') ? zabilo_loyalty_get_user_tier_info($uid) : null;
    $user_rank = (int) ($tier_info['currentTier']['rankOrder'] ?? 1);
    $user_tier_slug = (string) ($tier_info['currentTier']['slug'] ?? 'bronze');
    if ($user_rank < (int) $wheel['min_tier_rank']) {
      return new WP_Error('tier_required', 'سطح عضویت شما برای این گردونه کافی نیست.', array('status' => 403));
    }
    $vip = function_exists('zabilo_loyalty_get_vip_benefits_for_tier') ? zabilo_loyalty_get_vip_benefits_for_tier($user_tier_slug) : null;
    if (!empty($wheel['is_vip_only']) && empty($vip['exclusive_wheel_access'])) {
      return new WP_Error('vip_required', 'این گردونه مخصوص اعضای VIP است.', array('status' => 403));
    }
    $bal = zabilo_loyalty_get_balance($uid);
    if ((int) $wheel['min_points_required'] > 0 && $bal < (int) $wheel['min_points_required']) {
      return new WP_Error('min_points_required', 'حداقل امتیاز لازم برای شرکت در این گردونه را ندارید.', array('status' => 403));
    }
    if ((int) $wheel['per_user_limit'] > 0) {
      $used_cnt = (int) $wpdb->get_var($wpdb->prepare(
        "SELECT COUNT(*) FROM {$t['wheel_spins']} WHERE wheel_id = %d AND user_id = %d",
        $wid, $uid
      ));
      if ($used_cnt >= (int) $wheel['per_user_limit']) {
        return new WP_Error('user_limit_reached', 'به سقف مجاز چرخش در این گردونه رسیده‌اید.', array('status' => 403));
      }
    }

    // Consume ticket first, else charge spin_cost_points atomically through central ledger
    $ticket_row = $wpdb->get_row($wpdb->prepare(
      "SELECT id FROM {$t['wheel_tickets']}
       WHERE user_id = %d AND wheel_id = %d AND tickets_remaining > 0 AND (expires_at IS NULL OR expires_at >= %s)
       ORDER BY id ASC LIMIT 1",
      $uid, $wid, $now
    ), ARRAY_A);

    $cost_mode = 'ticket';
    if (is_array($ticket_row) && !empty($ticket_row['id'])) {
      $wpdb->query($wpdb->prepare(
        "UPDATE {$t['wheel_tickets']} SET tickets_remaining = tickets_remaining - 1 WHERE id = %d AND tickets_remaining > 0",
        (int) $ticket_row['id']
      ));
      if ((int) $wpdb->rows_affected !== 1) {
        return new WP_Error('no_tickets', 'شانس چرخش باقی‌مانده‌ای ندارید.', array('status' => 409));
      }
      $consumed_ticket_id = (int) $ticket_row['id'];
    } elseif ($use_points && (int) $wheel['spin_cost_points'] > 0) {
      $cost_pts = (int) $wheel['spin_cost_points'];
      $debit_res = zabilo_loyalty_debit_points($uid, $cost_pts, 'هزینه چرخش گردونه شانس: ' . $wheel['title'], array(
        'type'            => 'reward',
        'source'          => 'lucky_wheel',
        'reference_type'  => 'wheel',
        'reference_id'    => $wid,
        'idempotency_key' => $clean_idem !== '' ? 'wheel_cost_' . $clean_idem : ('wheel_cost_' . wp_generate_password(10, false, false)),
      ));
      if (is_wp_error($debit_res)) {
        return $debit_res;
      }
      $debited_points = $cost_pts;
      $cost_mode = 'points';
    } else {
      return new WP_Error('no_tickets', 'در حال حاضر شانس چرخش فعالی ندارید.', array('status' => 409));
    }

    // Load active prizes in deterministic position order
    $all_prizes = $wpdb->get_results($wpdb->prepare(
      "SELECT * FROM {$t['wheel_prizes']} WHERE wheel_id = %d AND is_active = 1 ORDER BY position_index ASC, id ASC",
      $wid
    ), ARRAY_A);
    $boost_pct = (float) ($vip['spin_weight_boost_percent'] ?? 0);

    $candidates = array();
    $total_weight = 0.0;
    foreach ((array) $all_prizes as $idx => $p) {
      $p['__idx'] = $idx;
      if ((int) $p['stock_remaining'] === 0) continue;
      if ((int) $p['per_user_limit'] > 0) {
        $won_cnt = (int) $wpdb->get_var($wpdb->prepare(
          "SELECT COUNT(*) FROM {$t['wheel_spins']} WHERE wheel_id = %d AND user_id = %d AND prize_id = %d",
          $wid, $uid, (int) $p['id']
        ));
        if ($won_cnt >= (int) $p['per_user_limit']) continue;
      }
      $wt = max(0.0, (float) $p['probability_weight']);
      if ($boost_pct > 0 && in_array($p['prize_type'], array('points', 'bonus_points'), true)) {
        $wt *= (1 + ($boost_pct / 100));
      }
      if ($wt <= 0) continue;
      $scaled = max(1, (int) round($wt * 100));
      $p['__scaled'] = $scaled;
      $total_weight += $scaled;
      $candidates[] = $p;
    }

    if (empty($candidates) || $total_weight <= 0) {
      // Refund ticket or points safely
      if ($consumed_ticket_id > 0) {
        $wpdb->query($wpdb->prepare("UPDATE {$t['wheel_tickets']} SET tickets_remaining = tickets_remaining + 1 WHERE id = %d", $consumed_ticket_id));
      }
      if ($debited_points > 0) {
        zabilo_loyalty_credit_points($uid, $debited_points, 'بازگشت امتیاز به دلیل اتمام موجودی جوایز گردونه', 'restore', array('source' => 'lucky_wheel', 'reference_type' => 'wheel', 'reference_id' => $wid));
      }
      return new WP_Error('prizes_exhausted', 'موجودی جوایز این گردونه به پایان رسیده است.', array('status' => 409));
    }

    $roll = function_exists('random_int') ? random_int(1, (int) $total_weight) : mt_rand(1, (int) $total_weight);
    $acc = 0;
    $winner = $candidates[0];
    foreach ($candidates as $cand) {
      $acc += $cand['__scaled'];
      if ($roll <= $acc) {
        $winner = $cand;
        break;
      }
    }

    // Decrement finite stock atomically
    if ((int) $winner['stock_remaining'] > 0) {
      $wpdb->query($wpdb->prepare(
        "UPDATE {$t['wheel_prizes']} SET stock_remaining = stock_remaining - 1 WHERE id = %d AND stock_remaining > 0",
        (int) $winner['id']
      ));
      if ((int) $wpdb->rows_affected !== 1) {
        if ($consumed_ticket_id > 0) {
          $wpdb->query($wpdb->prepare("UPDATE {$t['wheel_tickets']} SET tickets_remaining = tickets_remaining + 1 WHERE id = %d", $consumed_ticket_id));
        }
        if ($debited_points > 0) {
          zabilo_loyalty_credit_points($uid, $debited_points, 'بازگشت امتیاز به دلیل تغییر لحظه‌ای موجودی جایزه', 'restore', array('source' => 'lucky_wheel', 'reference_type' => 'wheel', 'reference_id' => $wid));
        }
        return new WP_Error('prize_race', 'موجودی این جایزه تمام شد. لطفاً دوباره امتحان کنید.', array('status' => 409));
      }
    }

    $spin_uid = 'spin_' . wp_generate_password(12, false, false);
    $ptype = (string) $winner['prize_type'];
    $pval = max(0, (int) $winner['prize_value']);
    $points_awarded = 0;
    $coupon_code = null;
    $discount_est = 0;
    $is_test = !empty($wheel['is_test']) ? 1 : 0;

    if (in_array($ptype, array('points', 'bonus_points'), true) && $pval > 0) {
      $points_awarded = $pval;
      zabilo_loyalty_credit_points($uid, $pval, 'جایزه گردونه شانس: ' . $winner['label'], 'reward', array(
        'source'          => 'lucky_wheel',
        'reference_type'  => 'wheel_spin',
        'reference_id'    => $wid,
        'idempotency_key' => 'spin_win_' . $spin_uid,
      ));
    } elseif (in_array($ptype, array('coupon_percent', 'coupon_fixed', 'free_shipping'), true)) {
      $coupon_code = $is_test
        ? 'LW-TEST-' . strtoupper(wp_generate_password(5, false, false))
        : zabilo_loyalty_p3_issue_wc_coupon('LW', $ptype, $pval, (int) ($winner['coupon_expiry_days'] ?? 14), 0, 'جایزه گردونه شانس زبیلو');
      if ($ptype === 'coupon_fixed') $discount_est = $pval;
    } elseif ($ptype === 'free_spin') {
      zabilo_loyalty_grant_wheel_ticket($uid, $wid, 'free_spin', 'respin_' . $spin_uid, 1, $is_test);
    }

    $spin_inserted = $wpdb->insert($t['wheel_spins'], array(
      'spin_uid'                => $spin_uid,
      'wheel_id'                => $wid,
      'user_id'                 => $uid,
      'prize_id'                => (int) $winner['id'],
      'prize_index'             => (int) $winner['__idx'],
      'prize_label'             => (string) $winner['label'],
      'prize_type'              => $ptype,
      'prize_value'             => $pval,
      'cost_mode'               => $cost_mode,
      'points_spent'            => $debited_points,
      'points_awarded'          => $points_awarded,
      'coupon_code'             => $coupon_code,
      'discount_estimate_toman' => $discount_est,
      'idempotency_key'         => $clean_idem !== '' ? $clean_idem : null,
      'status'                  => 'completed',
      'is_test'                 => $is_test,
      'created_at'              => $now,
    ));
    if ($spin_inserted === false) {
      if ($consumed_ticket_id > 0) {
        $wpdb->query($wpdb->prepare("UPDATE {$t['wheel_tickets']} SET tickets_remaining = tickets_remaining + 1 WHERE id = %d", $consumed_ticket_id));
      }
      if ($debited_points > 0) {
        zabilo_loyalty_credit_points($uid, $debited_points, 'بازگشت امتیاز به دلیل خطا در ثبت نتیجه گردونه', 'restore', array(
          'source'          => 'lucky_wheel',
          'reference_type'  => 'wheel',
          'reference_id'    => $wid,
          'idempotency_key' => 'wheel_refund_' . $spin_uid,
        ));
      }
      if ((int) $winner['stock_remaining'] > 0) {
        $wpdb->query($wpdb->prepare("UPDATE {$t['wheel_prizes']} SET stock_remaining = stock_remaining + 1 WHERE id = %d", (int) $winner['id']));
      }
      return new WP_Error('spin_record_failed', 'خطا در ثبت نتیجه گردونه. امتیاز یا شانس شما بازگردانده شد.', array('status' => 500));
    }

    if (function_exists('zabilo_loyalty_advance_chain_missions')) {
      zabilo_loyalty_advance_chain_missions($uid, 'spin_wheel', 1);
    }

    return array(
      'ok'               => true,
      'duplicate'        => false,
      'spinUid'          => $spin_uid,
      'prizeIndex'       => (int) $winner['__idx'],
      'prizeLabel'       => (string) $winner['label'],
      'prizeType'        => $ptype,
      'prizeValue'       => $pval,
      'pointsAwarded'    => $points_awarded,
      'couponCode'       => $coupon_code,
      'pointsBalance'    => zabilo_loyalty_get_balance($uid),
      'ticketsRemaining' => zabilo_loyalty_get_user_wheel_tickets($uid, $wid),
    );
  } finally {
    zabilo_loyalty_release_lock($stock_lock);
    zabilo_loyalty_release_lock($user_lock);
  }
}

function zabilo_loyalty_get_user_spin_history($user_id, $limit = 30) {
  global $wpdb;
  $t = zabilo_loyalty_p3_tables();
  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT spin_uid, wheel_id, prize_label, prize_type, prize_value, cost_mode, points_spent, points_awarded, coupon_code, created_at
     FROM {$t['wheel_spins']} WHERE user_id = %d ORDER BY id DESC LIMIT %d",
    absint($user_id), max(1, min(100, (int) $limit))
  ), ARRAY_A);
  return is_array($rows) ? $rows : array();
}
