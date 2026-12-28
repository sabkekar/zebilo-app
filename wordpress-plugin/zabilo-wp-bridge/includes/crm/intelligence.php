<?php
/**
 * Zabilo Phase 3 — Customer Intelligence, RFM Analysis & Rule-Based Churn Detection
 * Computes strictly from valid WooCommerce orders (excludes failed/cancelled/refunded/pending/trash).
 * Persists metrics in zabilo_crm_profiles so mobile app requests never run heavy calculations.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_score_recency($days_since_last, $thresholds = array(14, 30, 60, 120)) {
  $d = max(0, (int) $days_since_last);
  if ($d <= (int) $thresholds[0]) return 5;
  if ($d <= (int) $thresholds[1]) return 4;
  if ($d <= (int) $thresholds[2]) return 3;
  if ($d <= (int) $thresholds[3]) return 2;
  return 1;
}

function zabilo_crm_score_threshold_desc($value, $thresholds) {
  $v = (float) $value;
  if ($v >= (float) $thresholds[0]) return 5;
  if ($v >= (float) $thresholds[1]) return 4;
  if ($v >= (float) $thresholds[2]) return 3;
  if ($v >= (float) $thresholds[3]) return 2;
  return 1;
}

function zabilo_crm_classify_rfm_segment($r, $f, $m, $successful_orders = 0) {
  if ($successful_orders <= 0) {
    return 'new_customers';
  }
  if ($r >= 4 && $f >= 4 && $m >= 4) return 'champions';
  if ($r >= 3 && $f >= 4) return 'loyal_customers';
  if ($r >= 4 && $f >= 2 && $f <= 3) return 'potential_loyalists';
  if ($r >= 4 && $f === 1) return 'new_customers';
  if ($r === 3 && $f >= 1 && $f <= 2) return 'promising';
  if ($r <= 2 && $f >= 4 && $m >= 4) return 'cant_lose_them';
  if ($r <= 2 && $f >= 3) return 'at_risk';
  if ($r === 2 && $f <= 2) return 'hibernating';
  return 'lost_customers';
}

function zabilo_crm_rfm_segment_labels() {
  return array(
    'champions'           => 'قهرمانان (Champions)',
    'loyal_customers'     => 'مشتریان وفادار (Loyal)',
    'potential_loyalists' => 'وفادار بالقوه (Potential Loyalists)',
    'new_customers'       => 'مشتریان جدید (New Customers)',
    'promising'           => 'امیدوارکننده (Promising)',
    'at_risk'             => 'در معرض خطر (At Risk)',
    'cant_lose_them'      => 'غیرقابل از دست دادن (Can\'t Lose Them)',
    'hibernating'         => 'کم‌فعال / راکد (Hibernating)',
    'lost_customers'      => 'مشتریان ازدست‌رفته (Lost)',
  );
}

/**
 * Rule-based Churn Detection (transparent, configurable — NO fake AI prediction claims).
 */
function zabilo_crm_evaluate_churn($metrics, $settings = null) {
  $s = is_array($settings) ? $settings : zabilo_get_crm_settings();
  $succ = max(0, (int) ($metrics['successful_orders'] ?? 0));
  $days = max(0, (int) ($metrics['days_since_last_order'] ?? 0));
  $avg_interval = max(0.0, (float) ($metrics['avg_order_interval_days'] ?? 0));
  $missed_camps = max(0, (int) ($metrics['missed_campaigns_count'] ?? 0));

  $cooling = max(7, (int) ($s['churn_cooling_days'] ?? 30));
  $inactive = max($cooling + 1, (int) ($s['churn_inactive_days'] ?? 60));
  $critical = max($inactive + 1, (int) ($s['churn_critical_days'] ?? 120));
  $mult = max(1.2, (float) ($s['churn_interval_multiplier'] ?? 2.0));
  $reg_min = max(2, (int) ($s['churn_regular_min_orders'] ?? 3));
  $missed_min = max(1, (int) ($s['churn_missed_campaigns'] ?? 2));

  if ($succ === 0) {
    return array(
      'activity_status'    => 'new',
      'churn_risk_level'   => 'low',
      'churn_risk_score'   => 10,
      'churn_reason'       => 'هنوز خرید موفقی ثبت نشده است',
      'recommended_action' => 'ارسال اعلان خوشامدگویی و پیشنهاد اولین خرید',
    );
  }

  $score = 0;
  $reasons = array();

  if ($days >= $critical) {
    $score += 60;
    $reasons[] = sprintf('بیش از %d روز از آخرین خرید گذشته است', $days);
  } elseif ($days >= $inactive) {
    $score += 40;
    $reasons[] = sprintf('%d روز عدم خرید (فاز غیرفعال)', $days);
  } elseif ($days >= $cooling) {
    $score += 20;
    $reasons[] = sprintf('%d روز از آخرین خرید گذشته است', $days);
  }

  if ($succ >= $reg_min && $avg_interval > 0.0 && $days > ($avg_interval * $mult)) {
    $score += 25;
    $reasons[] = sprintf('فاصله فعلی (%d روز) بیش از %.1f برابر میانگین عادی خرید (%.1f روز)', $days, $mult, $avg_interval);
  }

  if ($succ >= $reg_min && $days >= $inactive) {
    $score += 15;
    $reasons[] = 'مشتری قبلاً خرید منظم داشته ولی اخیراً متوقف شده است';
  }

  if ($missed_camps >= $missed_min) {
    $score += 10;
    $reasons[] = sprintf('عدم مشارکت در %d کمپین اخیر', $missed_camps);
  }

  $score = min(100, $score);
  if ($score >= 70) {
    $risk_level = 'critical';
    $status = 'churn_risk';
    $action = 'ارسال کد تخفیف ویژه بازگشت و افزودن به کمپین Win-Back';
  } elseif ($score >= 45) {
    $risk_level = 'high';
    $status = 'churn_risk';
    $action = 'ارسال پیشنهاد شخصی‌سازی‌شده بر اساس دسته‌های موردعلاقه';
  } elseif ($score >= 25) {
    $risk_level = 'medium';
    $status = 'inactive';
    $action = 'ارسال یادآوری محصولات پرتکرار یا امتیاز تشویقی محدود';
  } else {
    $risk_level = 'low';
    $status = $days <= $cooling ? 'active' : 'cooling';
    $action = 'حفظ تعامل با مأموریت‌ها و پیشنهاد محصولات مکمل';
  }

  return array(
    'activity_status'    => $status,
    'churn_risk_level'   => $risk_level,
    'churn_risk_score'   => $score,
    'churn_reason'       => !empty($reasons) ? implode('؛ ', $reasons) : 'خرید منظم و فعالیت سالم',
    'recommended_action' => $action,
  );
}

/**
 * Recompute and persist a single customer's CRM profile from valid WooCommerce orders.
 * Never counts failed, cancelled, refunded, pending, or trashed orders as successful.
 */
function zabilo_crm_recompute_user_profile($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0 || !function_exists('wc_get_orders')) {
    return null;
  }
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $settings = zabilo_get_crm_settings();

  $is_test = get_user_meta($uid, '_zabilo_crm_is_test', true) === '1' ? 1 : 0;
  $opt_in_meta = get_user_meta($uid, '_zabilo_marketing_opt_in', true);
  $marketing_opt_in = ($opt_in_meta === '0') ? 0 : 1;

  $orders = wc_get_orders(array(
    'customer_id' => $uid,
    'limit'       => 200,
    'orderby'     => 'date',
    'order'       => 'ASC',
    'return'      => 'objects',
  ));

  $success_statuses = array('completed', 'processing', 'out-for-delivery', 'on-hold');
  $cancel_statuses = array('cancelled', 'failed', 'refunded');

  $total_orders = 0;
  $successful_orders = 0;
  $cancelled_orders = 0;
  $total_spent = 0;
  $first_ts = null;
  $last_ts = null;
  $order_dates = array();
  $orders_30d = 0;
  $orders_90d = 0;
  $orders_180d = 0;
  $cat_counts = array();
  $prod_counts = array();
  $discount_usage = 0;
  $discount_total = 0;
  $loyalty_used = 0;
  $campaign_interactions = 0;

  $now = time();
  foreach ((array) $orders as $order) {
    if (!($order instanceof WC_Order)) continue;
    $status = (string) $order->get_status();
    if (in_array($status, array('trash', 'auto-draft', 'checkout-draft'), true)) {
      continue;
    }
    $total_orders++;
    if (in_array($status, $cancel_statuses, true)) {
      $cancelled_orders++;
      continue;
    }
    if (!in_array($status, $success_statuses, true)) {
      continue;
    }

    $successful_orders++;
    $wallet_used = max(0.0, (float) $order->get_meta('_zabilo_wallet_used'));
    $ord_total = max(0.0, (float) $order->get_total()) + $wallet_used;
    $total_spent += (int) round($ord_total);

    $created_obj = $order->get_date_created();
    $ts = $created_obj ? (int) $created_obj->getTimestamp() : $now;
    $order_dates[] = $ts;
    if ($first_ts === null || $ts < $first_ts) $first_ts = $ts;
    if ($last_ts === null || $ts > $last_ts) $last_ts = $ts;

    $age_days = ($now - $ts) / DAY_IN_SECONDS;
    if ($age_days <= 30) $orders_30d++;
    if ($age_days <= 90) $orders_90d++;
    if ($age_days <= 180) $orders_180d++;

    $disc = max(0.0, (float) $order->get_discount_total());
    $coupons = method_exists($order, 'get_coupon_codes') ? (array) $order->get_coupon_codes() : array();
    if ($disc > 0 || !empty($coupons)) {
      $discount_usage++;
      $discount_total += (int) round($disc);
    }

    $loyalty_used += max(0, (int) $order->get_meta('_zabilo_loyalty_redeemed_points'));
    $applied_camps = json_decode((string) $order->get_meta('_zabilo_loyalty_applied_campaigns'), true);
    if (is_array($applied_camps) && !empty($applied_camps)) {
      $campaign_interactions += count($applied_camps);
    }

    foreach ($order->get_items() as $item) {
      if (!is_callable(array($item, 'get_product_id'))) continue;
      $pid = absint($item->get_product_id());
      $qty = max(1, (int) $item->get_quantity());
      if ($pid > 0) {
        $prod_counts[$pid] = ($prod_counts[$pid] ?? 0) + $qty;
      }
      $prod = is_callable(array($item, 'get_product')) ? $item->get_product() : null;
      if ($prod && is_callable(array($prod, 'get_category_ids'))) {
        foreach ((array) $prod->get_category_ids() as $cid) {
          $cid_i = absint($cid);
          if ($cid_i > 0) {
            $cat_counts[$cid_i] = ($cat_counts[$cid_i] ?? 0) + $qty;
          }
        }
      }
    }
  }

  arsort($cat_counts);
  arsort($prod_counts);
  $fav_cats = array_slice(array_keys($cat_counts), 0, 6);
  $freq_prods = array_slice(array_keys($prod_counts), 0, 10);

  $avg_order_value = $successful_orders > 0 ? (int) round($total_spent / $successful_orders) : 0;
  $days_since_last = $last_ts !== null ? max(0, (int) floor(($now - $last_ts) / DAY_IN_SECONDS)) : 999;

  $avg_interval = 0.0;
  if (count($order_dates) >= 2) {
    sort($order_dates);
    $diffs = 0.0;
    for ($i = 1; $i < count($order_dates); $i++) {
      $diffs += max(0.0, ($order_dates[$i] - $order_dates[$i - 1]) / DAY_IN_SECONDS);
    }
    $avg_interval = round($diffs / (count($order_dates) - 1), 2);
  }

  // Pull existing loyalty tier & points without mutating loyalty or wallet tables
  $tier_slug = 'bronze';
  $points_balance = 0;
  if (function_exists('zabilo_loyalty_get_account')) {
    $loy = zabilo_loyalty_get_account($uid);
    $tier_slug = (string) ($loy['tierSlug'] ?? 'bronze');
    $points_balance = max(0, (int) ($loy['pointsBalance'] ?? 0));
  }

  // Count missed recent campaigns (simple transparent count)
  $existing_missed = (int) $wpdb->get_var($wpdb->prepare(
    "SELECT missed_campaigns_count FROM {$tables['profiles']} WHERE user_id = %d LIMIT 1",
    $uid
  ));

  $rfm_r = $successful_orders > 0 ? zabilo_crm_score_recency($days_since_last, $settings['rfm_r_days']) : 1;
  $rfm_f = $successful_orders > 0 ? zabilo_crm_score_threshold_desc($successful_orders, $settings['rfm_f_orders']) : 1;
  $rfm_m = $successful_orders > 0 ? zabilo_crm_score_threshold_desc($total_spent, $settings['rfm_m_toman']) : 1;
  $rfm_score = $rfm_r . $rfm_f . $rfm_m;
  $rfm_segment = zabilo_crm_classify_rfm_segment($rfm_r, $rfm_f, $rfm_m, $successful_orders);

  $churn = zabilo_crm_evaluate_churn(array(
    'successful_orders'       => $successful_orders,
    'days_since_last_order'   => $days_since_last,
    'avg_order_interval_days' => $avg_interval,
    'missed_campaigns_count'  => $existing_missed,
  ), $settings);

  $now_mysql = current_time('mysql', true);
  $row = array(
    'user_id'                    => $uid,
    'total_orders'               => $total_orders,
    'successful_orders'          => $successful_orders,
    'cancelled_orders'           => $cancelled_orders,
    'total_spent'                => $total_spent,
    'avg_order_value'            => $avg_order_value,
    'first_order_at'             => $first_ts ? gmdate('Y-m-d H:i:s', $first_ts) : null,
    'last_order_at'              => $last_ts ? gmdate('Y-m-d H:i:s', $last_ts) : null,
    'days_since_last_order'      => $days_since_last,
    'avg_order_interval_days'    => $avg_interval,
    'orders_30d'                 => $orders_30d,
    'orders_90d'                 => $orders_90d,
    'orders_180d'                => $orders_180d,
    'favorite_category_ids_json' => wp_json_encode(array_values($fav_cats)),
    'frequent_product_ids_json'  => wp_json_encode(array_values($freq_prods)),
    'discount_usage_count'       => $discount_usage,
    'discount_total_toman'       => $discount_total,
    'loyalty_points_used'        => $loyalty_used,
    'campaign_interactions'      => $campaign_interactions,
    'missed_campaigns_count'     => $existing_missed,
    'rfm_r'                      => $rfm_r,
    'rfm_f'                      => $rfm_f,
    'rfm_m'                      => $rfm_m,
    'rfm_score'                  => $rfm_score,
    'rfm_segment'                => $rfm_segment,
    'activity_status'            => $churn['activity_status'],
    'churn_risk_level'           => $churn['churn_risk_level'],
    'churn_risk_score'           => (int) $churn['churn_risk_score'],
    'churn_reason'               => mb_substr($churn['churn_reason'], 0, 250),
    'recommended_action'         => mb_substr($churn['recommended_action'], 0, 250),
    'tier_slug'                  => $tier_slug,
    'points_balance'             => $points_balance,
    'marketing_opt_in'           => $marketing_opt_in,
    'is_test'                    => $is_test,
    'synced_at'                  => $now_mysql,
  );

  $exists = $wpdb->get_var($wpdb->prepare(
    "SELECT user_id FROM {$tables['profiles']} WHERE user_id = %d LIMIT 1",
    $uid
  ));
  if ($exists) {
    $wpdb->update($tables['profiles'], $row, array('user_id' => $uid));
  } else {
    $wpdb->insert($tables['profiles'], $row);
  }

  return $row;
}

/**
 * Batch sync customer intelligence profiles via Cron (never blocks checkout or mobile APIs).
 */
function zabilo_crm_sync_batch_profiles($limit = 100) {
  $settings = zabilo_get_crm_settings();
  if (empty($settings['enabled'])) {
    return 0;
  }
  $safe_limit = max(10, min(500, (int) $limit));
  $offset = (int) get_option('zabilo_crm_sync_offset', 0);

  $users = get_users(array(
    'fields'  => 'ID',
    'number'  => $safe_limit,
    'offset'  => $offset,
    'orderby' => 'ID',
    'order'   => 'ASC',
  ));
  if (empty($users)) {
    update_option('zabilo_crm_sync_offset', 0, false);
    return 0;
  }

  $count = 0;
  foreach ($users as $uid_raw) {
    $uid = absint($uid_raw);
    if ($uid <= 0) continue;
    zabilo_crm_recompute_user_profile($uid);
    $count++;
  }
  update_option('zabilo_crm_sync_offset', $offset + count($users), false);

  if (!empty($settings['segments_enabled']) && function_exists('zabilo_crm_refresh_all_segments')) {
    zabilo_crm_refresh_all_segments();
  }
  return $count;
}

function zabilo_crm_get_profile($user_id) {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT * FROM {$tables['profiles']} WHERE user_id = %d LIMIT 1",
    absint($user_id)
  ), ARRAY_A);
  return is_array($row) ? $row : null;
}

function zabilo_crm_get_rfm_distribution() {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $rows = $wpdb->get_results(
    "SELECT rfm_segment, COUNT(*) AS cnt FROM {$tables['profiles']} GROUP BY rfm_segment ORDER BY cnt DESC",
    ARRAY_A
  );
  $labels = zabilo_crm_rfm_segment_labels();
  $out = array();
  foreach ($labels as $slug => $label) {
    $out[$slug] = array('slug' => $slug, 'label' => $label, 'count' => 0);
  }
  foreach ((array) $rows as $r) {
    if (!is_array($r)) continue;
    $slug = (string) ($r['rfm_segment'] ?? '');
    if (!isset($out[$slug])) {
      $out[$slug] = array('slug' => $slug, 'label' => $slug, 'count' => 0);
    }
    $out[$slug]['count'] = (int) ($r['cnt'] ?? 0);
  }
  return array_values($out);
}

/**
 * Privacy / GDPR helper: anonymize or remove a customer's CRM analytics & logs
 * WITHOUT touching WooCommerce orders, wallet ledger, or loyalty points ledger.
 */
function zabilo_crm_anonymize_user_data($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return new WP_Error('invalid_user', 'شناسه کاربر نامعتبر است.', array('status' => 400));
  }
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();

  $wpdb->delete($tables['segment_members'], array('user_id' => $uid), array('%d'));
  $wpdb->delete($tables['automation_logs'], array('user_id' => $uid), array('%d'));
  $wpdb->delete($tables['winback_enrollments'], array('user_id' => $uid), array('%d'));
  $wpdb->delete($tables['notification_reads'], array('user_id' => $uid), array('%d'));
  $wpdb->delete($tables['notifications'], array('user_id' => $uid), array('%d'));
  $wpdb->delete($tables['profiles'], array('user_id' => $uid), array('%d'));
  delete_user_meta($uid, '_zabilo_marketing_opt_in');

  return array('ok' => true, 'userId' => $uid, 'anonymized' => true);
}
